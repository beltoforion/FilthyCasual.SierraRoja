// Morphing: one set of splats in several forms, blended on the GPU.
//
// A morph set keeps N forms (2 to maxForms) of the same splats. Form 0 is the base cloud,
// which lies among the other splats of the store; every further form is a block of records
// in the store's helper area, one record per splat. The shader blends any form A into any
// form B with one number t (0 form A, 1 form B), as a wave that runs over the object. No
// splat is made or dropped while it runs: a frame costs the same in every state, and a
// further form costs store memory only (64 bytes per splat, 96 with hints).
//
// A form record (formFloats, four texels) is laid out like a stored splat (splat-format.js):
//   centre.xyz, opacity | half axes.xyz, mode*256+type | rotation (w,x,y,z) | colour.rgb, material
// type is the splat's type while it shows this form; mode says how the splat relates to
// its namesake in the base cloud (morphModes):
//   pair       the same part of the object: it travels and blends
//   swap       another part: nothing flies across; the old part shrinks away where it is,
//              the new one grows in its own place once the wave has passed
//   swapEarly  as swap, the old part being gone early (by local progress 0.3)
// Between two forms a splat blends when both give it the same mode and swaps otherwise (the
// base cloud has mode pair throughout; a form derived from another, like its swarm, copies
// that form's modes and so blends with it). A splat a form does not have at all is a record
// of opacity 0 (padForm): its partner shrinks to nothing on the way there and grows from
// nothing on the way back.
//
// A form may carry hints (hintFloats, two more texels per record) for its blend with the base:
//   pair:  mean travel of the splat's neighbours at the base end |
//          the same at this form's end; w >= 1: stay within 2 cm of the surface the neighbours form
//   swap:  the point the base part sinks to | how that point travels meanwhile
// The w of the first hint texel and values above 1 in the second belong to the content
// (shader hooks, see morphShader).
//
// Pairing decides which splat of one form meets which of the other:
//   same blueprint     both forms come from one generator with other parameters: splat i
//                      meets splat i, nothing to do
//   automatic pairing  pairClouds() for unrelated shapes of the same count (padForm fills the
//                      smaller one); matchForm() does all of it for a new form of a given base

export const formFloats=16,hintFloats=8,maxForms=8,modeStep=256;
export const morphModes=Object.freeze({pair:0,swap:1,swapEarly:2});

// Writes record i of a form. rotation is a unit quaternion (w,x,y,z).
export function writeForm(records,i,{position,axes,rotation=[1,0,0,0],colour,opacity=1,material=0,type=0,mode=0}){
  records.set([...position,opacity,...axes,mode*modeStep+type,...rotation,...colour,material],formFloats*i);
}
export function readForm(records,i){
  const k=formFloats*i,r=records,mode=Math.floor(r[k+7]/modeStep);
  return {position:[r[k],r[k+1],r[k+2]],opacity:r[k+3],axes:[r[k+4],r[k+5],r[k+6]],mode,type:r[k+7]-mode*modeStep,
    rotation:[r[k+8],r[k+9],r[k+10],r[k+11]],colour:[r[k+12],r[k+13],r[k+14]],material:r[k+15]};
}
// The centres of a form's splats, three floats each.
export function formPositions(records){
  const n=records.length/formFloats,out=new Float32Array(n*3);
  for(let i=0;i<n;i++){out[3*i]=records[formFloats*i];out[3*i+1]=records[formFloats*i+1];out[3*i+2]=records[formFloats*i+2]}
  return out;
}

// ---- the wave -------------------------------------------------------------------------------
// How a blend runs over the object, in the object's own coordinates (those of the forms).
//   from, to       a plane wave: it starts at `from` and ends at `to`
//   centre, radius instead: a wave that spreads from `centre` out to `radius`
//   width          length of the band in which a splat changes, as a share of the wave's way
//   wobble         how far the front wanders (share of the way), in noise cells of wobbleCell metres
//   stagger        each splat starts up to this share of the way earlier or later than its place says
//   margin         share of the way the wave starts before and ends behind the object; raised to
//                  cover wobble and stagger, so that t=0 and t=1 leave every splat at rest
//   swell          a travelling splat grows to this multiple of its larger size (0: sizes blend plainly)
//   seam           {core,edge,strength,width}: the glowing line where splats change their look:
//                  white-hot `core` fading to `edge`; width 1 is 5 cm of core and 20 cm in all
//   sparks         {share,colour}: this share of the splats on the seam flies off as sparks
export function morphWave({from=null,to=null,centre=null,radius=1,width=.5,margin=.05,wobble=.024,wobbleCell=.15,stagger=0,
    swell=1.15,seam={},sparks={}}={}){
  const radial=!!centre,origin=radial?centre:from;
  if(!origin||(!radial&&!to))throw Error('Eine Welle braucht from und to oder centre und radius.');
  const way=radial?[0,0,1]:[to[0]-from[0],to[1]-from[1],to[2]-from[2]],length=radial?radius:Math.hypot(...way);
  if(!(length>0)||!(width>0))throw Error('Weg und Breite der Welle müssen größer als null sein.');
  const reach=Math.max(margin,.5*(wobble+stagger)+.005);
  return Object.freeze({radial,origin:[...origin],direction:radial?way:way.map(v=>v/length),length,width,margin:reach,
    wobble,wobbleCell,stagger,swell,
    seamCore:seam.core??[1,.949,.8],seamEdge:seam.edge??[1,.416,.102],seamStrength:seam.strength??1,seamWidth:seam.width??1,
    sparkShare:sparks.share??15/1023,sparkColour:sparks.colour??[1,.816,.502]});
}
// The same wave running the other way (a plane wave from `to` back to `from`).
export function reverseWave(wave){
  if(wave.radial)return wave;
  const {origin:o,direction:d,length:l}=wave;
  return Object.freeze({...wave,origin:[o[0]+d[0]*l,o[1]+d[1]*l,o[2]+d[2]*l],direction:d.map(v=>-v)});
}
function sendWave(shader,w){
  shader.uniform4f('morphWaveOrigin',w.origin[0],w.origin[1],w.origin[2],w.radial?1:0);
  shader.uniform4f('morphWaveAxis',w.direction[0],w.direction[1],w.direction[2],w.length);
  shader.uniform4f('morphWaveBand',1+w.width+2*w.margin,w.margin,w.width,w.stagger);
  shader.uniform4f('morphWaveShape',w.wobble,w.wobbleCell,w.width*w.length,w.swell);
  shader.uniform4f('morphSeamCore',w.seamCore[0],w.seamCore[1],w.seamCore[2],w.seamStrength);
  shader.uniform4f('morphSeamEdge',w.seamEdge[0],w.seamEdge[1],w.seamEdge[2],w.seamWidth);
  shader.uniform4f('morphSpark',w.sparkColour[0],w.sparkColour[1],w.sparkColour[2],w.sparkShare*1023);
}

// ---- the set of forms -----------------------------------------------------------------------
// A leg is what the shader draws: forms a < b and t (0 form a, 1 form b). Any {a,b,t} or a
// settled form is brought into that order; null means the base cloud.
export function canonicalLeg(leg,out={a:0,b:0,t:0}){
  let a=leg?.a??0,b=leg?.b??0,t=Math.min(1,Math.max(0,leg?.t??0));
  if(a>b){const c=a;a=b;b=c;t=1-t}
  if(a===b){b=a;a=0;t=b?1:0}
  out.a=a;out.b=b;out.t=t;
  return out;
}

//   count  splats of the object
//   base   records of form 0 as they lie in the store (formFloats each; the type slot holds the type)
//   wave   the wave of a blend unless a leg brings its own
// Forms are added before the set is packed into the store. A form is an object
// {name, records, hints?, glow?}; glow lets its splats shine with this multiple of their own
// colour, whatever the light (a swarm of sparks). The content may keep further fields on it.
export function makeMorphSet({count,base,wave=morphWave({from:[0,0,0],to:[0,0,1]}),name='base'}){
  if(base.length!==count*formFloats)throw Error(`Die Grundform braucht ${count} Datensätze.`);
  const forms=[{name,records:base,hints:null,glow:0}],canonical={a:0,b:0,t:0};
  let first=-1;
  const texelsOf=k=>forms[k].hints?6:4;
  const offsetOf=k=>{let at=0;for(let i=1;i<k;i++)at+=count*texelsOf(i);return at};
  const set={
    count,forms,wave,
    add(form){
      if(first>=0)throw Error('Der Formensatz liegt schon im Speicher; weitere Formen müssen vorher dazukommen.');
      if(forms.length>=maxForms)throw Error(`Ein Formensatz fasst höchstens ${maxForms} Formen.`);
      if(form.records?.length!==count*formFloats)throw Error(`Eine Form braucht ${count} Datensätze, je Splat der Grundform einen.`);
      if(form.hints&&form.hints.length!==count*hintFloats)throw Error(`Die Hinweise einer Form brauchen ${count} Einträge.`);
      form.name??=`form${forms.length}`;form.hints??=null;form.glow??=0;
      forms.push(form);
      return forms.length-1;
    },
    // Number of the form with this name, -1 if there is none.
    index:name=>forms.findIndex(f=>f.name===name),
    // Texels of one record of form k, and the texels and bytes all further forms take in the store.
    formTexels:texelsOf,
    formBytes:k=>k?count*texelsOf(k)*16:0,
    get texels(){return offsetOf(forms.length)},
    get bytes(){return offsetOf(forms.length)*16},
    get first(){return first},
    // Writes forms 1.. into the store's staging array from texel firstTexel on. Records may
    // run over the end of a row: the shader fetches every texel on its own.
    pack(target,firstTexel){
      for(let k=1;k<forms.length;k++){
        const {records,hints}=forms[k],step=texelsOf(k)*4,at=(firstTexel+offsetOf(k))*4;
        for(let i=0;i<count;i++){
          target.set(records.subarray(i*formFloats,(i+1)*formFloats),at+i*step);
          if(hints)target.set(hints.subarray(i*hintFloats,(i+1)*hintFloats),at+i*step+formFloats);
        }
      }
      first=firstTexel;
    },
    // Reads form k back from packed data (for tests and tools).
    unpack(source,firstTexel,k){
      const step=texelsOf(k)*4,at=(firstTexel+offsetOf(k))*4,records=new Float32Array(count*formFloats);
      const hints=forms[k].hints?new Float32Array(count*hintFloats):null;
      for(let i=0;i<count;i++){
        records.set(source.subarray(at+i*step,at+i*step+formFloats),i*formFloats);
        if(hints)hints.set(source.subarray(at+i*step+formFloats,at+(i+1)*step),i*hintFloats);
      }
      return {records,hints};
    },
    // Sets the shader's uniforms for a leg ({a,b,t,wave?}, see makeMorphState; null: the base cloud).
    bind(shader,leg=null,wave=leg?.wave??set.wave){
      const {a,b,t}=canonicalLeg(leg,canonical);
      if(first<0||!b||b>=forms.length){shader.uniform1i('morphCount',0);return}
      shader.uniform1i('morphCount',count);
      shader.uniform1i('morphFirstA',a?first+offsetOf(a):-1);shader.uniform1i('morphTexelsA',texelsOf(a));
      shader.uniform1i('morphFirstB',first+offsetOf(b));shader.uniform1i('morphTexelsB',texelsOf(b));
      shader.uniform1i('morphFormA',a);shader.uniform1i('morphFormB',b);
      shader.uniform1f('morphT',t);
      shader.uniform2f('morphFormGlow',forms[a].glow,forms[b].glow);
      sendWave(shader,wave);
    },
  };
  return set;
}

// ---- current form, goal form, progress ------------------------------------------------------
// Chains blends and lets a caller change its mind mid-way without a jump.
//   const shape=makeMorphState({form:0,seconds:1.2});
//   shape.goTo(2,{via:[1]});      // 0 -> 1 -> 2
//   shape.step(dt);               // every frame
//   set.bind(shader,shape.leg()); // what to draw
// A new goal during a blend: the blend's own two forms are reached by going on or turning
// round in place; for any other form the blend first runs to its nearer end, then on from there.
export function makeMorphState({form=0,seconds=1.2}={}){
  let from=form,to=form,t=0,rate=1/seconds,wave=null;
  const queue=[],leg={a:0,b:0,t:0,wave:null,forward:true};
  const start=()=>{
    while(from===to&&queue.length){
      const next=queue.shift();
      if(next.form===from)continue;
      to=next.form;t=0;rate=1/next.seconds;wave=next.wave;
    }
  };
  const state={
    get from(){return from},get to(){return to},get t(){return t},
    get moving(){return from!==to},
    // The form shown at rest, -1 during a blend.
    get form(){return from===to?from:-1},
    // Where the chain ends.
    get goal(){return queue.length?queue.at(-1).form:to},
    // Jumps to a form without a blend (a saved choice, a reset), or into the middle of a
    // blend: on the way from `next` towards `toward`, at share `at`.
    set(next,toward=next,at=0){
      from=next;to=toward;t=toward===next?0:Math.min(1,Math.max(0,at));
      queue.length=0;wave=null;rate=1/seconds;
    },
    // Heads for `target`, by way of the forms in `via`. seconds: duration of each blend;
    // wave: the wave of each blend (else the set's own), described for the blend from the
    // lower to the higher form number (the way back plays it in reverse).
    goTo(target,{via=[],seconds:each=seconds,wave:own=null}={}){
      const plan=[...via,target].map(f=>({form:f,seconds:each,wave:own}));
      queue.length=0;
      if(from!==to){
        if(plan[0].form===to)plan.shift();
        else if(plan[0].form===from||t<.5){
          // Turn round in place: the same picture, read from the other end.
          const back=from;from=to;to=back;t=1-t;
          if(plan[0].form===to)plan.shift();
        }
      }
      queue.push(...plan);
      start();
      return state;
    },
    step(dt){
      if(from!==to){
        t+=dt*rate;
        if(t>=1){from=to;t=0;wave=null}
      }
      start();
      return state;
    },
    // How much of a form the object shows (1 at rest in it, the blend's share on the way).
    weight(k){return from===to?(k===from?1:0):k===to?t:k===from?1-t:0},
    // The blend in the shader's order: forms a < b and t, with the leg's wave (null: the set's);
    // forward says whether t rises. At rest: the base cloud or (0, form, 1).
    // The same object every time: nothing is allocated per frame.
    leg(){
      leg.a=from;leg.b=to;leg.t=t;
      canonicalLeg(leg,leg);
      leg.wave=wave;leg.forward=from<=to;
      return leg;
    },
  };
  return state;
}

// ---- pairing --------------------------------------------------------------------------------
// Pairs the points ia of A with the points ib of B (three floats per point, the lists are
// reordered in place) by splitting both sets again and again across their longest side, the
// larger one in half and the other at the same share. Each point keeps its neighbours.
// Returns [pairs (Map a -> b), points of A left over, points of B left over]; with equal
// counts nothing is left over.
export function pairByShares(A,ia,B,ib){
  const pairs=new Map(),leftA=[],leftB=[];
  const select=(idx,keys,lo,hi,k,axis)=>{
    // Hoare selection: afterwards idx[lo..k) <= idx[k] <= idx(k..hi).
    while(hi-lo>1){
      const pivot=keys[3*idx[(lo+hi)>>1]+axis];
      let i=lo,j=hi-1;
      while(i<=j){
        while(keys[3*idx[i]+axis]<pivot)i++;
        while(keys[3*idx[j]+axis]>pivot)j--;
        if(i<=j){const t=idx[i];idx[i]=idx[j];idx[j]=t;i++;j--}
      }
      if(k<=j)hi=j+1;else if(k>=i)lo=i;else return;
    }
  };
  const stack=[[0,ia.length,0,ib.length]];
  while(stack.length){
    const [a0,a1,b0,b1]=stack.pop(),na=a1-a0,nb=b1-b0;
    if(!na||!nb){for(let i=a0;i<a1;i++)leftA.push(ia[i]);for(let i=b0;i<b1;i++)leftB.push(ib[i]);continue}
    if(na===1&&nb===1){pairs.set(ia[a0],ib[b0]);continue}
    let best=0,extent=-1;
    for(let axis=0;axis<3;axis++){
      let min=Infinity,max=-Infinity;
      for(let i=a0;i<a1;i++){const v=A[3*ia[i]+axis];if(v<min)min=v;if(v>max)max=v}
      for(let i=b0;i<b1;i++){const v=B[3*ib[i]+axis];if(v<min)min=v;if(v>max)max=v}
      if(max-min>extent){extent=max-min;best=axis}
    }
    // Split the larger set in half and the other at the same share.
    let ka,kb;
    if(na>=nb){ka=na>>1;kb=Math.round(nb*ka/na)}else{kb=nb>>1;ka=Math.round(na*kb/nb)}
    if(ka>0&&ka<na)select(ia,A,a0,a1,a0+ka,best);
    if(kb>0&&kb<nb)select(ib,B,b0,b1,b0+kb,best);
    stack.push([a0,a0+ka,b0,b0+kb],[a0+ka,a1,b0+kb,b1]);
  }
  return [pairs,leftA,leftB];
}
// Points brought into a common frame: 'box' maps each cloud's bounding box onto the unit
// cube (top meets top, however unlike the shapes), 'size' moves the centres together and
// scales to the same mean radius, false leaves the points where they are.
function normalised(P,how){
  if(!how)return P;
  const n=P.length/3,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],mean=[0,0,0];
  for(let i=0;i<n;i++)for(let d=0;d<3;d++){const v=P[3*i+d];if(v<lo[d])lo[d]=v;if(v>hi[d])hi[d]=v;mean[d]+=v/n}
  const out=new Float32Array(P.length);
  if(how==='box'){
    for(let i=0;i<n;i++)for(let d=0;d<3;d++)out[3*i+d]=hi[d]-lo[d]>1e-9?(P[3*i+d]-lo[d])/(hi[d]-lo[d]):.5;
    return out;
  }
  let radius=0;
  for(let i=0;i<n;i++)radius+=Math.hypot(P[3*i]-mean[0],P[3*i+1]-mean[1],P[3*i+2]-mean[2])/n;
  for(let i=0;i<n;i++)for(let d=0;d<3;d++)out[3*i+d]=(P[3*i+d]-mean[d])/Math.max(radius,1e-9);
  return out;
}
// One pass over the pairs: two splats that lie close together exchange their partners when
// that shortens both ways taken together (squared lengths). Returns the number of exchanges.
function untangle(a,b,partner,reach=12){
  const n=partner.length,keys=new Float64Array(n);
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<n;i++)for(let d=0;d<3;d++){const v=a[3*i+d];if(v<lo[d])lo[d]=v;if(v>hi[d])hi[d]=v}
  const spread=bits=>{let v=bits&1023;v=(v|v<<16)&0x30000ff;v=(v|v<<8)&0x300f00f;v=(v|v<<4)&0x30c30c3;v=(v|v<<2)&0x9249249;return v};
  // Neighbours along a space-filling curve (Morton order) are mostly neighbours in space.
  for(let i=0;i<n;i++){
    let code=0;
    for(let d=0;d<3;d++){
      const share=hi[d]>lo[d]?(a[3*i+d]-lo[d])/(hi[d]-lo[d]):0;
      code+=spread(Math.min(1023,Math.floor(share*1024)))*(1<<d);
    }
    keys[i]=code*n+i;
  }
  keys.sort();
  const d2=(i,j)=>(a[3*i]-b[3*j])**2+(a[3*i+1]-b[3*j+1])**2+(a[3*i+2]-b[3*j+2])**2;
  let swaps=0;
  for(let r=0;r<n;r++){
    const i=keys[r]%n;
    for(let s=r+1;s<Math.min(n,r+1+reach);s++){
      const j=keys[s]%n,pi=partner[i],pj=partner[j];
      if(d2(i,pj)+d2(j,pi)<d2(i,pi)+d2(j,pj)-1e-12){partner[i]=pj;partner[j]=pi;swaps++}
    }
  }
  return swaps;
}
// Automatic pairing of two clouds with the same number of points (three floats each):
// partner[i] is the point of B that point i of A turns into. Every point of B is taken
// exactly once; the same input gives the same pairs. Ways are short and neighbours stay
// neighbours: recursive median splits (pairByShares), then `refine` passes that untangle
// crossing ways.
export function pairClouds(A,B,{normalise='box',refine=2}={}){
  if(A.length!==B.length||A.length%3)throw Error('Beide Wolken brauchen gleich viele Punkte (padForm füllt die kleinere auf).');
  const n=A.length/3,a=normalised(A,normalise),b=normalised(B,normalise);
  const ia=Int32Array.from({length:n},(_,i)=>i),ib=ia.slice();
  const partner=new Int32Array(n).fill(-1);
  pairByShares(a,ia,b,ib)[0].forEach((to,from)=>{partner[from]=to});
  for(let pass=0;pass<refine;pass++)if(!untangle(a,b,partner))break;
  return partner;
}
// The mean squared length of the ways a pairing makes, in the coordinates of A and B.
export function pairingCost(A,B,partner){
  let sum=0;
  for(let i=0;i<partner.length;i++){const j=partner[i];sum+=(A[3*i]-B[3*j])**2+(A[3*i+1]-B[3*j+1])**2+(A[3*i+2]-B[3*j+2])**2}
  return sum/partner.length;
}
// Fills a form up to `count` splats. The added records are absent splats (opacity and size
// 0): copies of splats spread evenly through the form, drawn `inward` of the way towards its
// centre so that they lie hidden inside the shape. A partner shrinks into them and grows out of them.
export function padForm(records,count,{inward=.5}={}){
  const n=records.length/formFloats,extra=count-n;
  if(extra<0)throw Error(`Die Form hat ${n} Splats und passt nicht in ${count}.`);
  if(!n)throw Error('Eine leere Form lässt sich nicht auffüllen.');
  const out=new Float32Array(count*formFloats),centre=[0,0,0];
  out.set(records);
  for(let i=0;i<n;i++)for(let d=0;d<3;d++)centre[d]+=records[i*formFloats+d]/n;
  for(let j=0;j<extra;j++){
    const from=Math.min(n-1,Math.floor((j+.5)*n/extra))*formFloats,to=(n+j)*formFloats;
    out.set(records.subarray(from,from+formFloats),to);
    for(let d=0;d<3;d++)out[to+d]=centre[d]+(records[from+d]-centre[d])*(1-inward);
    out[to+3]=out[to+4]=out[to+5]=out[to+6]=0;
  }
  return out;
}
// The records of a form in a new order: splat i takes record partner[i].
export function arrangeForm(records,partner){
  const out=new Float32Array(partner.length*formFloats);
  for(let i=0;i<partner.length;i++)out.set(records.subarray(partner[i]*formFloats,(partner[i]+1)*formFloats),i*formFloats);
  return out;
}
// A new form for a given base, from records of any shape with at most as many splats: filled
// up, paired with the base by place and laid out in the base's order. Options as for
// padForm and pairClouds, and
//   skip   i => true for base splats that take no part (light cones, say, which would
//          stretch the shape that is paired): the new form has them as absent splats at
//          their own place, so they shrink to nothing where they are.
export function matchForm(base,records,options={}){
  const n=base.length/formFloats,ids=[];
  for(let i=0;i<n;i++)if(!options.skip?.(i))ids.push(i);
  if(records.length>ids.length*formFloats)throw Error('Die neue Form hat mehr Splats, als die Grundform Partner bietet; diese zuerst mit padForm auffüllen.');
  const padded=records.length<ids.length*formFloats?padForm(records,ids.length,options):records;
  const places=new Float32Array(ids.length*3);
  ids.forEach((i,m)=>{for(let d=0;d<3;d++)places[3*m+d]=base[i*formFloats+d]});
  const partner=pairClouds(places,formPositions(padded),options),out=Float32Array.from(base);
  for(let i=0;i<n;i++){
    // Without a partner unless one follows: absent, in the base's place and look, mode pair.
    const k=i*formFloats,slot=out[k+7];
    out[k+3]=out[k+4]=out[k+5]=out[k+6]=0;out[k+7]=slot-Math.floor(slot/modeStep)*modeStep;
  }
  ids.forEach((i,m)=>out.set(padded.subarray(partner[m]*formFloats,(partner[m]+1)*formFloats),i*formFloats));
  return out;
}

// A number in [0,1) for splat i, the same every time.
function chance(i,salt){
  let h=Math.imul(i+1,0x9E3779B1)^Math.imul(salt+1,0x85EBCA6B);
  h^=h>>>16;h=Math.imul(h,0x7FEB352D);h^=h>>>15;h=Math.imul(h,0x846CA68B);h^=h>>>16;
  return (h>>>0)/4294967296;
}
// The swarm of a form: every splat becomes a small dot in a loose cloud around the object,
// each roughly in the direction it lies in from the centre. Returns {records, glow}, ready
// for set.add (with a name). Absent splats stay absent.
//   share     the share of the splats that become dots; the others shrink to nothing on their
//             way out and grow from nothing on their way back (a looser swarm)
//   skip      i => true for splats that take no part (light cones, say: large, faint splats
//             that would cross the picture as they shrink): absent in the swarm, at their own place
//   spread    how far the object is blown up from its centre (1: dots start where the splats are)
//   jitter    random offset of each dot, as a share of the object's mean radius
//   size      half axis of a dot in metres (0.6 to 1.4 times this)
//   colour    tint of the dots; tint is its share against the splat's own colour; gain brightens
//   material, type   of the dots (default: each splat's own)
//   glow      the dots shine with this multiple of their colour, whatever the light
export function scatterForm(records,{seed=1,share=1,skip=null,centre=null,spread=1.5,jitter=.45,size=.014,colour=null,tint=.6,gain=1.3,
    opacity=1,material=null,type=null,glow=1.2}={}){
  const n=records.length/formFloats,out=new Float32Array(records.length),c=centre?[...centre]:[0,0,0];
  let shown=0,radius=0;
  // Centre and mean radius of what the object shows and the swarm takes.
  const part=i=>records[i*formFloats+3]>0&&!skip?.(i);
  for(let i=0;i<n;i++)if(part(i))shown++;
  if(!centre)for(let i=0;i<n;i++)if(part(i))for(let d=0;d<3;d++)c[d]+=records[i*formFloats+d]/shown;
  for(let i=0;i<n;i++){
    const k=i*formFloats;
    if(part(i))radius+=Math.hypot(records[k]-c[0],records[k+1]-c[1],records[k+2]-c[2])/shown;
  }
  for(let i=0;i<n;i++){
    const k=i*formFloats,slot=records[k+7],mode=Math.floor(slot/modeStep);
    if(skip?.(i)){
      // Left out: the splat as it is, absent.
      out.set(records.subarray(k,k+formFloats),k);
      out[k+3]=out[k+4]=out[k+5]=out[k+6]=0;
      continue;
    }
    const present=records[k+3]>0&&chance(i,seed+4)<share;
    // A point in a ball: even direction, denser towards the middle.
    const z=2*chance(i,seed)-1,angle=2*Math.PI*chance(i,seed+1),flat=Math.sqrt(1-z*z),far=jitter*radius*Math.cbrt(chance(i,seed+2));
    const dot=present?size*(.6+.8*chance(i,seed+3)):0;
    const own=[records[k+12],records[k+13],records[k+14]];
    const shade=own.map((v,d)=>Math.min(4,(colour?v+(colour[d]-v)*tint:v)*gain));
    writeForm(out,i,{
      position:[c[0]+(records[k]-c[0])*spread+far*flat*Math.cos(angle),c[1]+(records[k+1]-c[1])*spread+far*flat*Math.sin(angle),
        c[2]+(records[k+2]-c[2])*spread+far*z],
      axes:[dot,dot,dot],colour:shade,opacity:present?opacity:0,material:material??records[k+15],
      type:type??slot-mode*modeStep,mode});
  }
  return {records:out,glow};
}

// ---- the shader -----------------------------------------------------------------------------
// GLSL for the vertexDeclarations hook of the splat shader. In the source hook, once the
// base record of splat `index` of the object is in p, s, q and surface:
//   if(morphOn(index))morphSplat(index,p,s,q,surface);
// morphSplat replaces position, opacity, half axes, type, rotation, colour and material by
// the blend and leaves two globals for the content's shading:
//   morphLocal  the splat's own progress, 0 while it shows form A's look, 1 form B's
//   morphTravel the same for its place and size: 0 where form A has it, 1 where form B has
//               it; a part only one form has counts as that form's throughout
//   morphGlow   light to add to the splat's colour after shading: the seam, sparks and
//               the forms' glow
// The uniforms are set by set.bind(). The blend eases t, runs the wave over the object and,
// per splat: travels between the two places (held to its neighbours' surface with hints),
// swells and settles in size, turns, and changes colour, opacity, material and type on the
// seam in the middle of its band, so no mixed tones appear.
// Hooks (GLSL statements, all optional) for what only the content knows:
//   declarations  uniforms and functions
//   special   first thing: form A is in p, s, q, surface (modeA), form B in p2, s2, q2, c2
//             (modeB, typeB), the hints in e4, e5 (zero unless `hinted`), `ease` is the eased
//             t, `index` the splat. May handle the splat itself and return.
//   grown     a swapped-in part has just taken form B's record; `ty` is its progress
//   paired    a paired splat is placed (p, s, q), before it takes its colour; sees t and
//             look (0 to 1 across the seam)
export function morphShader({declarations='',special='',grown='',paired=''}={}){
  return `
uniform int morphCount,morphFirstA,morphTexelsA,morphFirstB,morphTexelsB,morphFormA,morphFormB;
uniform float morphT;
uniform vec2 morphFormGlow;
// Origin (w 1: a wave from a centre), direction and length, band (run, margin, width,
// stagger), shape (wobble, wobble cell, metres of the band, swell), seam and sparks.
uniform vec4 morphWaveOrigin,morphWaveAxis,morphWaveBand,morphWaveShape,morphSeamCore,morphSeamEdge,morphSpark;
vec3 morphGlow=vec3(0);
float morphLocal=0.,morphTravel=0.,morphStagger=0.;
float morphCell(vec3 c){
  uvec3 h=uvec3(ivec3(c)+4096);
  uint n=h.x*73856093u^h.y*19349663u^h.z*83492791u;
  n^=n>>13;n*=1274126177u;n^=n>>16;
  return float(n&1023u)/1023.;
}
float morphNoise(vec3 x){
  vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(morphCell(i),morphCell(i+vec3(1,0,0)),f.x),mix(morphCell(i+vec3(0,1,0)),morphCell(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(morphCell(i+vec3(0,0,1)),morphCell(i+vec3(1,0,1)),f.x),mix(morphCell(i+vec3(0,1,1)),morphCell(i+vec3(1,1,1)),f.x),f.y),f.z);
}
// How far along the wave's way a point lies: 0 where the wave starts, 1 where it ends.
float morphAlong(vec3 at){
  vec3 d=at-morphWaveOrigin.xyz;
  return clamp((morphWaveOrigin.w>.5?length(d):dot(d,morphWaveAxis.xyz))/morphWaveAxis.w,0.,1.);
}
// Where the change stands at a point: 0 before the band, 1 after it, 0.5 on the seam.
// The seam wobbles, and each splat may run a little early or late (morphStagger).
float morphArg(vec3 at,float ease){
  float along=morphAlong(at)+morphWaveShape.x*(morphNoise(at/morphWaveShape.y)-.5)+morphStagger;
  return (ease*morphWaveBand.x-morphWaveBand.y-along)/morphWaveBand.z;
}
vec4 morphTurn(vec4 a,vec4 b){return vec4(a.x*b.x-dot(a.yzw,b.yzw),a.x*b.yzw+b.x*a.yzw+cross(a.yzw,b.yzw));}
// One texel of a record; a record may run over the end of a row.
vec4 morphTexel(int k){return texelFetch(cloud,ivec3(k%2048,(k/2048)%cloudRows,k/2048/cloudRows),0);}
// Whether splat index of the object is anywhere but in its base form.
bool morphOn(int index){return index<morphCount&&(morphT>0.||morphFirstA>=0);}
${declarations}
void morphSplat(int index,inout vec4 p,inout vec4 s,inout vec4 q,inout vec4 surface){
  float modeA=0.;
  if(morphFirstA>=0){
    int a=morphFirstA+index*morphTexelsA;
    vec4 sa=morphTexel(a+1);
    modeA=floor(sa.w/${modeStep}.);
    p=morphTexel(a);s=vec4(sa.xyz,sa.w-${modeStep}.*modeA);q=morphTexel(a+2);surface=morphTexel(a+3);
  }
  int k=morphFirstB+index*morphTexelsB;
  vec4 p2=morphTexel(k),s2=morphTexel(k+1),q2=morphTexel(k+2),c2=morphTexel(k+3),e4=vec4(0),e5=vec4(0);
  float modeB=floor(s2.w/${modeStep}.),typeB=s2.w-${modeStep}.*modeB;
  bool hinted=morphFirstA<0&&morphTexelsB>4;
  if(hinted){e4=morphTexel(k+4);e5=morphTexel(k+5);}
  float ease=smoothstep(0.,1.,morphT);
  uint h=uint(index)*2654435761u;h^=h>>15;h*=2246822519u;h^=h>>13;
  morphStagger=morphWaveBand.w*(float((h>>18)&1023u)/1023.-.5);
${special}
  if(modeA!=modeB){
    // Another part in each form. The old one sinks onto the point its hint names (and
    // travels with it) while it shrinks: gone by local t 0.3 (early) or by the seam. The
    // new one grows in its own place from the seam on.
    bool early=max(modeA,modeB)>1.5;
    if(!hinted)e4.xyz=p.xyz;
    float tx=smoothstep(0.,1.,clamp(morphArg(p.xyz,ease),0.,1.)),ty=smoothstep(0.,1.,clamp(morphArg(p2.xyz,ease),0.,1.));
    float gone=early?.3:.5;
    if(tx<gone){
      float sink=smoothstep(early?0.:.3,gone,tx);
      p.xyz=mix(p.xyz,e4.xyz,sink)+e5.xyz*tx;s.xyz*=1.-sink;
      morphLocal=0.;
      morphGlow=surface.rgb*morphFormGlow.x;
    }else if(ty>.5){
      p=p2;s=vec4(s2.xyz*smoothstep(.5,.7,ty),typeB);q=q2;surface=c2;
      morphLocal=1.;morphTravel=1.;
      morphGlow=surface.rgb*morphFormGlow.y;
${grown}
    }else{p.w=0.;s.xyz*=0.;}
    return;
  }
  // Shape moves across the broad band; colour, opacity, material and type switch on the
  // seam (local t 0.45 to 0.55). The seam is placed by the middle of each splat's way, so
  // every splat switches right where the seam runs over the object at that moment.
  float arg=morphArg(.5*(p.xyz+p2.xyz),ease),t=smoothstep(0.,1.,clamp(arg,0.,1.));
  float look=smoothstep(.45,.55,t),transit=sin(3.14159265*t);
  morphTravel=t;
  vec3 grown=max(s.xyz,s2.xyz)*morphWaveShape.w,travel=p2.xyz-p.xyz,n=vec3(0,0,1),at=p.xyz+t*travel;
  float w0=p.w,w1=p2.w;
  if(min(w0,w1)<=0.){
    // One form does not have this splat: the other's shrinks to nothing on the way to
    // its place, or grows from nothing on the way from it, in its own look throughout.
    bool grows=w0<=0.;
    p=vec4(at,max(w0,w1));
    if(grows){s=vec4(s2.xyz*t,typeB);q=q2;surface=c2;}else s.xyz*=1.-t;
    morphLocal=morphTravel=grows?1.:0.;
    morphGlow=surface.rgb*(grows?morphFormGlow.y:morphFormGlow.x);
    return;
  }
  if(e5.w>.5){
    // e4 and e5: how the splat's neighbours travel on average, at form A's end and at
    // form B's. Before the seam the splat keeps within 2 cm of the surface its neighbours
    // of form A make, after it within 2 cm of that of its neighbours of form B (along the
    // blended normal); it changes over under the hot line.
    vec3 axis=s.x<=s.y&&s.x<=s.z?vec3(1,0,0):s.y<=s.z?vec3(0,1,0):vec3(0,0,1);
    vec3 nA=rotateQ(axis,q),nB=rotateQ(vec3(0,0,1),q2);
    if(dot(nB,nA)<0.)nB=-nB;
    n=normalize(mix(nA,nB,t)+vec3(0,0,1e-4));
    float offA=t*dot(travel-e4.xyz,n),offB=(1.-t)*dot(travel-e5.xyz,n);
    at+=n*mix(clamp(offA,-.02,.02)-offA,offB-clamp(offB,-.02,.02),look);
  }
  p.xyz=at;
  p.w=mix(w0,w1,look);
  if(min(w0,w1)>.5)p.w=max(p.w,.9*smoothstep(0.,.3,transit));
  if(morphWaveShape.w>0.)s.xyz=min(max(mix(s.xyz,s2.xyz,t),grown*smoothstep(0.,.35,transit)),grown);
  else s.xyz=mix(s.xyz,s2.xyz,t);
  q=normalize(mix(q,dot(q,q2)<0.?-q2:q2,t));
${paired}
  surface.rgb=mix(surface.rgb,c2.rgb,look);
  if(look>=.5){surface.a=c2.a;s.w=typeB;}
  morphLocal=look;
  // The seam: a white-hot core 5 cm wide, fading over 15 cm each side to the edge
  // colour, nothing beyond 20 cm (times the seam's width).
  float metres=abs(arg-.5)*morphWaveShape.z/morphSeamEdge.a;
  morphGlow=mix(morphSeamCore.rgb,morphSeamEdge.rgb,smoothstep(.025,.12,metres))
    *mix(1.5,.4,smoothstep(.025,.09,metres))*(1.-smoothstep(.12,.2,metres))*morphSeamCore.a;
  // A share of the seam splats flies off as sparks, 5 to 20 cm out along the normal and
  // up, and burns out within the next half band.
  if(float(h&1023u)<morphSpark.a&&arg>.5&&arg<1.05&&min(w0,w1)>.5){
    float life=(arg-.5)/.55,lift=.05+.15*float((h>>10)&255u)/255.;
    p.xyz+=normalize(n+vec3(0,0,.8))*lift*sqrt(life);p.w=1.;
    s.xyz=vec3(.008)*(1.-life);
    surface.rgb=morphSpark.rgb;surface.a=0.;
    morphGlow=morphSpark.rgb*1.2*(1.-life);
  }else morphGlow+=surface.rgb*mix(morphFormGlow.x,morphFormGlow.y,look);
}
`;
}
