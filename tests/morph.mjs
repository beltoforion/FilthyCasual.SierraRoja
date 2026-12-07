// The morph facility of the engine (src/engine/morph.js): form records, sets of N forms in
// the store, automatic pairing, padding, the swarm, the wave, the state of a chain of blends.
import assert from 'node:assert/strict';
import {formFloats,hintFloats,maxForms,modeStep,morphModes,writeForm,readForm,formPositions,morphWave,reverseWave,canonicalLeg,
  makeMorphSet,makeMorphState,pairByShares,pairClouds,pairingCost,padForm,arrangeForm,matchForm,scatterForm,morphShader} from '../src/engine/morph.js';
import {makeMorphDemo} from '../src/morph-demo.js';

const near=(a,b,eps=1e-6)=>Math.abs(a-b)<=eps;
// Test clouds: points on a sphere and on a cube's faces, as form records.
function ball(n,centre=[0,0,0],radius=1){
  const r=new Float32Array(n*formFloats);
  for(let i=0;i<n;i++){
    const z=1-2*(i+.5)/n,s=Math.sqrt(1-z*z),a=i*2.399963;
    writeForm(r,i,{position:[centre[0]+radius*s*Math.cos(a),centre[1]+radius*s*Math.sin(a),centre[2]+radius*z],axes:[.02,.02,.005],
      colour:[.2,.4,.8],opacity:.9,material:3,type:1});
  }
  return r;
}
function box(side,centre=[0,0,0],half=1){
  const r=new Float32Array(6*side*side*formFloats);
  let i=0;
  for(let face=0;face<6;face++)for(let u=0;u<side;u++)for(let v=0;v<side;v++){
    const axis=face>>1,p=[0,0,0];
    p[axis]=(face&1?1:-1)*half;p[(axis+1)%3]=((u+.5)/side*2-1)*half;p[(axis+2)%3]=((v+.5)/side*2-1)*half;
    writeForm(r,i++,{position:p.map((x,d)=>x+centre[d]),axes:[.03,.03,.004],colour:[.9,.5,.1],opacity:1,material:7});
  }
  return r;
}

{ // A form record: position, opacity, half axes, rotation, colour, material, type and mode.
  const r=new Float32Array(3*formFloats);
  const splat={position:[1,2,3],axes:[.125,.25,.5],rotation:[0,1,0,0],colour:[.5,.25,.125],opacity:.75,material:12,type:6,mode:morphModes.swapEarly};
  writeForm(r,1,splat);
  assert.deepEqual(readForm(r,1),splat);
  assert.equal(r[formFloats+7],2*modeStep+6,'Modus und Typ teilen sich einen Platz');
  assert.ok(r.subarray(0,formFloats).every(v=>v===0)&&r.subarray(2*formFloats).every(v=>v===0),'andere Datensätze bleiben unberührt');
  assert.deepEqual([...formPositions(r)].slice(3,6),[1,2,3]);
  assert.equal(formFloats,16);assert.equal(hintFloats,8);
}

{ // A set of N forms: packing into the store's staging array and reading back.
  const count=700,base=ball(count);
  const set=makeMorphSet({count,base,name:'kugel'});
  assert.equal(set.texels,0);assert.equal(set.bytes,0);
  const forms=[];
  for(let k=1;k<maxForms;k++){
    const records=ball(count,[k,0,0],1+k),hints=k%2?Float32Array.from({length:count*hintFloats},(_,i)=>i+k/8):undefined;
    forms.push({records,hints});
    assert.equal(set.add({name:'f'+k,records,hints,glow:k===3?1.5:undefined}),k);
  }
  assert.ok(maxForms>=4,'mindestens vier Formen');
  assert.equal(set.forms.length,maxForms);
  assert.throws(()=>set.add({records:ball(count)}),/höchstens/);
  assert.equal(set.index('f3'),3);assert.equal(set.index('kugel'),0);assert.equal(set.index('nichts'),-1);
  assert.equal(set.forms[3].glow,1.5);assert.equal(set.forms[2].glow,0);
  // 64 bytes per splat and form, 96 with hints.
  assert.equal(set.formBytes(0),0);assert.equal(set.formBytes(1),count*96);assert.equal(set.formBytes(2),count*64);
  const texels=[1,2,3,4,5,6,7].reduce((n,k)=>n+count*set.formTexels(k),0);
  assert.equal(set.texels,texels);assert.equal(set.bytes,texels*16);
  // Packed from a texel near the end of a row: records run over row ends.
  const first=2048*3-5,staging=new Float32Array((first+texels+40)*4).fill(-7);
  set.pack(staging,first);
  assert.equal(set.first,first);
  assert.ok(staging.subarray(0,first*4).every(v=>v===-7)&&staging.subarray((first+texels)*4).every(v=>v===-7),'nur der eigene Bereich wird beschrieben');
  for(let k=1;k<maxForms;k++){
    const back=set.unpack(staging,first,k);
    assert.deepEqual(back.records,forms[k-1].records,`Form ${k} kommt unverändert zurück`);
    if(forms[k-1].hints)assert.deepEqual(back.hints,forms[k-1].hints);else assert.equal(back.hints,null);
  }
  assert.throws(()=>set.add({records:ball(count)}),/schon im Speicher|höchstens/);
  assert.throws(()=>makeMorphSet({count:5,base}),/Datensätze/);
  const small=makeMorphSet({count,base});
  assert.throws(()=>small.add({records:ball(count-1)}),/Datensätze/);
  assert.throws(()=>small.add({records:ball(count),hints:new Float32Array(8)}),/Hinweise/);

  // The uniforms of a blend: form A (the base cloud: -1), form B, t; a > b is turned round.
  const sent={};
  const shader=Object.fromEntries(['uniform1i','uniform1f','uniform2f','uniform4f'].map(m=>[m,(name,...v)=>{sent[name]=v.length===1?v[0]:v}]));
  set.bind(shader,null);assert.equal(sent.morphCount,0,'Grundform: nichts zu überblenden');
  set.bind(shader,{a:0,b:2,t:.25});
  assert.equal(sent.morphCount,count);assert.equal(sent.morphFirstA,-1);assert.equal(sent.morphFirstB,first+count*6);
  assert.equal(sent.morphTexelsB,4);assert.equal(sent.morphFormB,2);assert.equal(sent.morphT,.25);
  set.bind(shader,{a:3,b:1,t:.25});
  assert.equal(sent.morphFirstA,first);assert.equal(sent.morphTexelsA,6);assert.equal(sent.morphFirstB,first+count*10);
  assert.equal(sent.morphTexelsB,6);assert.deepEqual([sent.morphFormA,sent.morphFormB,sent.morphT],[1,3,.75]);
  assert.deepEqual(sent.morphFormGlow,[0,1.5]);
  set.bind(shader,{a:3,b:3,t:0});
  assert.deepEqual([sent.morphFormA,sent.morphFormB,sent.morphT],[0,3,1],'in einer Form ruhen heißt: ganz aus der Grundform in sie überblendet');
  // A leg may bring its own wave.
  const own=morphWave({centre:[1,2,3],radius:4,stagger:.3});
  set.bind(shader,{a:0,b:1,t:.5,wave:own});
  assert.deepEqual(sent.morphWaveOrigin,[1,2,3,1]);assert.equal(sent.morphWaveAxis[3],4);assert.equal(sent.morphWaveBand[3],.3);
  set.bind(shader,{a:0,b:1,t:.5});
  assert.deepEqual(sent.morphWaveOrigin,[0,0,0,0]);
}

{ // The wave: a way, a band on it, a margin that covers wobble and stagger.
  const w=morphWave({from:[0,2.12,0],to:[0,-1.98,0],width:.5,margin:.05,wobble:.024,wobbleCell:.15});
  assert.deepEqual(w.direction,[0,-1,0]);assert.ok(near(w.length,4.1,1e-12));
  assert.equal(w.margin,.05);assert.equal(w.swell,1.15);assert.equal(w.radial,false);
  assert.ok(near(w.sparkShare*1023,15,1e-9));
  const wide=morphWave({from:[0,0,0],to:[0,0,2],stagger:.4,wobble:.1});
  assert.ok(wide.margin>=.25,'der Vorlauf deckt Zittern und Versatz');
  const back=reverseWave(w);
  assert.deepEqual(back.origin.map(v=>+v.toFixed(9)),[0,-1.98,0]);assert.deepEqual(back.direction,[-0,1,-0]);assert.equal(back.length,w.length);
  const round=morphWave({centre:[0,0,1],radius:3});
  assert.equal(round.radial,true);assert.equal(round.length,3);assert.equal(reverseWave(round),round);
  assert.throws(()=>morphWave({from:[0,0,0]}),/Welle/);
  assert.throws(()=>morphWave({from:[0,0,0],to:[0,0,0]}),/Weg/);
}

{ // Automatic pairing: a bijection, the same every time, short and coherent ways.
  const n=2400,A=formPositions(ball(n,[5,0,0],.7)),B=formPositions(box(20,[-3,2,1],1.2));
  assert.equal(A.length,B.length);
  const partner=pairClouds(A,B);
  assert.equal(partner.length,n);
  const seen=new Uint8Array(n);
  for(const j of partner){assert.ok(j>=0&&j<n);seen[j]++}
  assert.ok(seen.every(v=>v===1),'jeder Splat der zweiten Form hat genau einen Partner');
  assert.deepEqual(pairClouds(A,B),partner,'gleiche Eingabe, gleiche Paare');
  // The inputs stay as they were.
  assert.deepEqual(A,formPositions(ball(n,[5,0,0],.7)));
  // Judged in the common frame (both boxes on the unit cube): far shorter than any-to-any,
  // and untangling never lengthens the ways.
  const unitBox=P=>{const lo=[1/0,1/0,1/0],hi=[-1/0,-1/0,-1/0];for(let i=0;i<P.length;i++){lo[i%3]=Math.min(lo[i%3],P[i]);hi[i%3]=Math.max(hi[i%3],P[i])}
    return P.map((v,i)=>(v-lo[i%3])/(hi[i%3]-lo[i%3]))};
  const a=unitBox(A),b=unitBox(B),plain=pairClouds(A,B,{refine:0});
  const identity=Int32Array.from({length:n},(_,i)=>i),shuffled=Int32Array.from({length:n},(_,i)=>(i*977+13)%n);
  const cost=pairingCost(a,b,partner),raw=pairingCost(a,b,plain);
  assert.ok(cost<=raw+1e-12,`Entwirren verlängert nichts: ${cost} gegen ${raw}`);
  assert.ok(cost<.25*pairingCost(a,b,shuffled),'viel kürzer als beliebige Paare');
  assert.ok(cost<pairingCost(a,b,identity),'kürzer als Splat i zu Splat i bei fremden Formen');
  // Coherent: the nearest neighbour of a point on the sphere lands near the point's partner on the cube.
  let spreadNear=0,spreadFar=0;
  for(let i=0;i<n;i+=8){
    let best=-1,bestD=Infinity;
    for(let o=0;o<n;o++){
      if(o===i)continue;
      const d=Math.hypot(a[3*i]-a[3*o],a[3*i+1]-a[3*o+1],a[3*i+2]-a[3*o+2]);
      if(d<bestD){bestD=d;best=o}
    }
    const j=partner[i],k=partner[best],m=partner[(i*131+977)%n];
    spreadNear+=Math.hypot(b[3*j]-b[3*k],b[3*j+1]-b[3*k+1],b[3*j+2]-b[3*k+2]);
    spreadFar+=Math.hypot(b[3*j]-b[3*m],b[3*j+1]-b[3*m+1],b[3*j+2]-b[3*m+2]);
  }
  if(process.argv.includes('-v'))console.log({cost,raw,shuffled:pairingCost(a,b,shuffled),identity:pairingCost(a,b,identity),spreadNear,spreadFar});
  assert.ok(spreadNear<.25*spreadFar,'Nachbarn bleiben Nachbarn');
  assert.throws(()=>pairClouds(A,B.subarray(3)),/gleich viele/);
  // Unequal sets by shares: everything of the smaller one is paired, the rest is left over.
  const ia=Int32Array.from({length:10},(_,i)=>i),ib=Int32Array.from({length:4},(_,i)=>i);
  const [pairs,leftA,leftB]=pairByShares(A,ia,B,ib);
  assert.equal(pairs.size,4);assert.equal(leftA.length,6);assert.equal(leftB.length,0);
  assert.equal(new Set(pairs.values()).size,4);
}

{ // Padding: the smaller cloud gets absent splats hidden inside its shape.
  const small=box(10),count=1000,padded=padForm(small,count);
  assert.equal(padded.length,count*formFloats);
  assert.deepEqual(padded.subarray(0,small.length),small,'die eigenen Splats bleiben');
  for(let i=600;i<count;i++){
    const s=readForm(padded,i);
    assert.equal(s.opacity,0);assert.deepEqual(s.axes,[0,0,0]);
    assert.ok(Math.max(...s.position.map(Math.abs))<=.5+1e-6,'innen versteckt');
    assert.equal(s.material,7);
  }
  // The added splats are spread through the shape, not heaped in one place.
  const xs=new Set();for(let i=600;i<count;i++)xs.add(Math.round(padded[i*formFloats]*50));
  assert.ok(xs.size>10);
  assert.deepEqual(padForm(small,600),small,'nichts aufzufüllen: dieselben Datensätze');
  assert.throws(()=>padForm(small,599),/passt nicht/);
  // More to add than there are splats works as well.
  assert.equal(padForm(box(2),500).length,500*formFloats);

  // A new form for a given base: filled up, paired, in the base's order.
  const base=ball(count,[0,0,1]),form=matchForm(base,small);
  assert.equal(form.length,base.length);
  const key=(r,i)=>Array.from(r.subarray(i*formFloats,(i+1)*formFloats)).join(',');
  const want=new Map();for(let i=0;i<count;i++)want.set(key(padded,i),(want.get(key(padded,i))??0)+1);
  for(let i=0;i<count;i++){const k=key(form,i);assert.ok(want.get(k)>0,'jeder Datensatz kommt genau einmal vor');want.set(k,want.get(k)-1)}
  assert.deepEqual(matchForm(base,small),form);
  assert.throws(()=>matchForm(small,base),/mehr Splats/);
  // Base splats that take no part stay where they are and are absent in the new form.
  const partly=matchForm(base,small,{skip:i=>i%4===0});
  let absent=0,taken=0;
  for(let i=0;i<count;i++){
    const s=readForm(partly,i);
    if(i%4===0){assert.equal(s.opacity,0);assert.deepEqual(s.axes,[0,0,0]);assert.deepEqual(s.position,readForm(base,i).position);absent++}
    else if(s.opacity>0){taken++;assert.equal(s.material,7)}
  }
  assert.equal(absent,250);assert.equal(taken,600,'alle Splats der neuen Form sind untergekommen');
  assert.throws(()=>matchForm(base,small,{skip:i=>i>=500}),/mehr Splats/);
  const order=Int32Array.from({length:count},(_,i)=>count-1-i),turned=arrangeForm(padded,order);
  assert.deepEqual(readForm(turned,0),readForm(padded,count-1));
}

{ // The swarm of a form: small glowing dots around the object, the same every time.
  const base=padForm(ball(900,[0,0,1],1),1000);
  writeForm(base,5,{...readForm(base,5),type:6,mode:morphModes.swap});
  const swarm=scatterForm(base,{seed:4});
  assert.equal(swarm.records.length,base.length);assert.ok(swarm.glow>0);
  assert.deepEqual(scatterForm(base,{seed:4}).records,swarm.records);
  assert.notDeepEqual(scatterForm(base,{seed:5}).records,swarm.records);
  let far=0,mean=[0,0,0];
  for(let i=0;i<1000;i++){
    const s=readForm(swarm.records,i),b=readForm(base,i);
    if(i>=900){assert.equal(s.opacity,0);assert.deepEqual(s.axes,[0,0,0]);continue}
    assert.equal(s.opacity,1);
    assert.ok(s.axes[0]>.005&&s.axes[0]<.03&&s.axes[0]===s.axes[1]&&s.axes[1]===s.axes[2],'kleine runde Punkte');
    assert.deepEqual(s.rotation,[1,0,0,0]);
    const d=Math.hypot(s.position[0],s.position[1],s.position[2]-1);
    assert.ok(d<1.5+.45+1e-6,'der Schwarm bleibt in seinem Raum um das Objekt');
    if(d>1)far++;
    for(let k=0;k<3;k++)mean[k]+=s.position[k]/900;
    assert.equal(s.material,b.material);
    assert.equal(s.mode,b.mode,'der Schwarm übernimmt die Modi seiner Form');
    assert.equal(s.type,b.type);
  }
  assert.ok(far>600,'die Punkte stehen locker um das Objekt');
  assert.ok(Math.hypot(mean[0],mean[1],mean[2]-1)<.1,'der Schwarm sitzt um die Mitte des Objekts');
  const plain=scatterForm(base,{material:0,type:1,colour:[1,0,0],tint:1,gain:1,size:.05,glow:2});
  const dot=readForm(plain.records,5);
  assert.equal(dot.material,0);assert.equal(dot.type,1);assert.deepEqual(dot.colour,[1,0,0]);assert.equal(plain.glow,2);
  assert.equal(dot.mode,morphModes.swap);
  // Splats left out of the swarm are absent in it and stay where they are.
  const without=scatterForm(base,{skip:i=>i<100});
  for(let i=0;i<100;i++){
    const s=readForm(without.records,i),b=readForm(base,i);
    assert.equal(s.opacity,0);assert.deepEqual(s.axes,[0,0,0]);assert.deepEqual(s.position,b.position);assert.equal(s.type,b.type);assert.equal(s.mode,b.mode);
  }
  assert.equal(readForm(without.records,100).opacity,1);
  // A looser swarm: only a share of the splats stay as dots, the rest is absent there.
  const loose=scatterForm(base,{share:.25});
  let dots=0;
  for(let i=0;i<1000;i++)if(readForm(loose.records,i).opacity>0){dots++;assert.ok(readForm(loose.records,i).axes[0]>0)}else assert.deepEqual(readForm(loose.records,i).axes,[0,0,0]);
  assert.ok(dots>150&&dots<300,`ein Viertel der Splats bleibt als Punkt: ${dots}`);
}

{ // Legs: the shader's order of two forms.
  assert.deepEqual(canonicalLeg(null),{a:0,b:0,t:0});
  assert.deepEqual(canonicalLeg({a:0,b:1,t:.3}),{a:0,b:1,t:.3});
  assert.deepEqual(canonicalLeg({a:2,b:1,t:.25}),{a:1,b:2,t:.75});
  assert.deepEqual(canonicalLeg({a:2,b:2,t:.4}),{a:0,b:2,t:1});
  assert.deepEqual(canonicalLeg({a:0,b:0,t:.4}),{a:0,b:0,t:0});
  assert.deepEqual(canonicalLeg({a:0,b:1,t:7}),{a:0,b:1,t:1});
}

{ // Current form, goal, progress: chains, and a change of mind without a jump.
  const picture=s=>{const {a,b,t}=s.leg();return [a,b,+t.toFixed(9)]};
  const shape=makeMorphState({form:0,seconds:2});
  assert.equal(shape.form,0);assert.equal(shape.moving,false);assert.deepEqual(picture(shape),[0,0,0]);
  assert.equal(shape.weight(0),1);assert.equal(shape.weight(1),0);
  // A chain 0 -> 1 -> 2.
  shape.goTo(2,{via:[1]});
  assert.equal(shape.goal,2);assert.equal(shape.moving,true);assert.equal(shape.form,-1);
  shape.step(.5);assert.deepEqual(picture(shape),[0,1,.25]);
  assert.ok(near(shape.weight(1),.25)&&near(shape.weight(0),.75)&&shape.weight(2)===0);
  shape.step(1.5);assert.equal(shape.from,1);assert.equal(shape.to,2);assert.deepEqual(picture(shape),[1,2,0]);
  shape.step(1);assert.deepEqual(picture(shape),[1,2,.5]);
  shape.step(1);assert.equal(shape.form,2);assert.equal(shape.moving,false);assert.deepEqual(picture(shape),[0,2,1]);
  shape.step(5);assert.deepEqual(picture(shape),[0,2,1]);
  // Back down: the same pictures, read from the other end.
  shape.goTo(1);shape.step(.5);
  assert.deepEqual(picture(shape),[1,2,.75]);assert.equal(shape.leg().forward,false);
  // Turning round mid-way changes nothing in the picture of that moment.
  let before=picture(shape);
  shape.goTo(2);assert.deepEqual(picture(shape),before);assert.equal(shape.to,2);
  shape.step(.25);assert.deepEqual(picture(shape),[1,2,.875]);
  before=picture(shape);shape.goTo(2);assert.deepEqual(picture(shape),before,'dasselbe Ziel noch einmal: es geht einfach weiter');
  // A third form mid-way: first to the nearer end of the running blend, then on from there.
  shape.goTo(0);assert.deepEqual(picture(shape),before);
  assert.equal(shape.to,2);assert.equal(shape.goal,0);
  shape.step(.25);assert.equal(shape.from,2);assert.equal(shape.to,0);assert.deepEqual(picture(shape),[0,2,1]);
  shape.step(.5);assert.deepEqual(picture(shape),[0,2,.75]);
  // ... and from the first half of a blend back to its start.
  shape.set(0);shape.goTo(1);shape.step(.5);
  before=picture(shape);shape.goTo(3);
  assert.deepEqual(picture(shape),before);assert.equal(shape.to,0);assert.equal(shape.goal,3);
  shape.step(.5);assert.equal(shape.from,0);assert.equal(shape.to,3);
  shape.step(2);assert.equal(shape.form,3);
  // No picture of a whole run jumps: t moves by one step at most, forms change only at rest in one.
  const run=makeMorphState({form:1,seconds:1});
  run.goTo(0,{via:[3,2]});
  let last=picture(run),ends=0;
  for(let i=0;i<400;i++){
    if(i===37)run.goTo(1);if(i===90)run.goTo(3,{via:[0]});if(i===111)run.goTo(2);
    run.step(.02);
    const now=picture(run);
    if(now[0]===last[0]&&now[1]===last[1])assert.ok(Math.abs(now[2]-last[2])<=.02+1e-9,'kein Sprung im Verlauf');
    else{ends++;assert.ok((last[2]<=.03||last[2]>=.97)&&(now[2]<=.03||now[2]>=.97),'Formen wechseln nur an den Enden einer Überblendung')}
    last=now;
  }
  assert.equal(run.form,2);assert.ok(ends>=2);
  // Durations and waves per goTo; a jump into the middle of a blend.
  const timed=makeMorphState({form:0,seconds:1});
  const wave=morphWave({centre:[0,0,0],radius:2});
  timed.goTo(1,{seconds:4,wave});timed.step(1);
  assert.ok(near(timed.t,.25));assert.equal(timed.leg().wave,wave);
  timed.step(3.5);assert.equal(timed.form,1);assert.equal(timed.leg().wave,null);
  timed.set(0,1,.4);assert.deepEqual(picture(timed),[0,1,.4]);assert.equal(timed.moving,true);
  timed.goTo(0);timed.step(.2);assert.deepEqual(picture(timed),[0,1,.2]);
  timed.set(2);assert.equal(timed.form,2);assert.equal(timed.goal,2);
}

{ // The shader text: the blend with the content's hooks in place; every texel fetched on its own.
  const glsl=morphShader({declarations:'float mine;',special:'//S',grown:'//G',paired:'//P'});
  for(const part of ['void morphSplat(int index,inout vec4 p,inout vec4 s,inout vec4 q,inout vec4 surface)','bool morphOn(int index)',
    'vec3 morphGlow','float morphLocal','float mine;','//S','//G','//P','morphTexel(k+5)','uniform float morphT;'])
    assert.ok(glsl.includes(part),part);
  assert.ok(glsl.indexOf('//S')<glsl.indexOf('//G')&&glsl.indexOf('//G')<glsl.indexOf('//P'));
  assert.ok(!glsl.includes('uv+ivec3('));
  assert.ok(!morphShader().includes('undefined'));
}

{ // The test clouds of the bench page: three unlike shapes and a swarm on one set of splats.
  const demo=makeMorphDemo(),{morph}=demo;
  assert.deepEqual(morph.forms.map(f=>f.name),['sphere','cube','tree','swarm']);
  assert.equal(demo.count,6000);assert.equal(demo.packed,morph.forms[0].records);
  const shown=k=>{let n=0;for(let i=0;i<demo.count;i++)if(morph.forms[k].records[i*formFloats+3]>0)n++;return n};
  assert.equal(shown(0),6000);assert.equal(shown(1),5400);assert.equal(shown(2),4200);assert.equal(shown(3),6000);
  assert.equal(morph.bytes,3*6000*64);
  for(let k=1;k<4;k++)for(let i=0;i<demo.count;i++){
    const s=readForm(morph.forms[k].records,i);
    assert.ok(near(Math.hypot(...s.rotation),1,1e-4)&&s.position.every(Number.isFinite));
    assert.equal(s.mode,0);assert.equal(s.type,1);
  }
}
console.log(`morph ok: ${maxForms} Formen je Satz, Paarung eindeutig und wiederholbar, Auffüllen, Schwarm, Zustand ohne Sprung`);
