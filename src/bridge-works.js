// The small works at the inland waters (waters.js, bridges.js), built once of splats:
//   - the Puente Viejo: three segmental arches of coursed rubble with dressed voussoirs,
//     cutwaters on the piers, a string course, parapets with coping and splayed wing walls;
//   - the Embarcadero del Lago: a timber jetty on pile bents with lamps and two skiffs, a
//     boathouse on piles with a wet dock, and the slipway of stone setts beside them;
//   - the Rampa del Río: the same kind of slipway into the lower river, with a landing stage;
//   - the Muelle de la Laguna: a rough pier at the tarn, and a cairn;
//   - the two fords of the Arroyo del Salto: setts in the wheel track, stepping stones, posts.
// The decks a car can stand on are those of bridges.js; what is drawn here lies on them.
// Stones, planks, boards and roof sheets are crisp rectangles (the castle's masonryStone);
// behind each face lies a bed of soft splats that seals it and is the face from afar.
import {clamp,random,rgb,shade,TAU} from './cloud.js';
import {M} from './materials.js';
import {inlandWater} from './waters.js';
import {oldBridge,lakeJetty,tarnJetty} from './bridges.js';
import {due} from './engine/steps.js';

// The edge of a masonryStone rectangle in authored sigma (castle.js).
const stoneEdge=.4375;
const sun=(()=>{const v=[-.32,.82,1.04],n=Math.hypot(...v);return v.map(c=>c/n)})();
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const n=Math.hypot(...v)||1;return v.map(c=>c/n)};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
// The baked light of a face with the outward normal n.
const lit=n=>.80+.24*dot(n,sun);
const up=[0,0,1];

function hash3(i,j,k){
  let h=Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(k,1103515245);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function noise3(x,y,z){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),f=x-i,g=y-j,h=z-k;
  const a=f*f*(3-2*f),b=g*g*(3-2*g),c=h*h*(3-2*h);
  const l=(di,dj,dk)=>hash3(i+di,j+dj,k+dk);
  const x00=l(0,0,0)+(l(1,0,0)-l(0,0,0))*a,x10=l(0,1,0)+(l(1,1,0)-l(0,1,0))*a;
  const x01=l(0,0,1)+(l(1,0,1)-l(0,0,1))*a,x11=l(0,1,1)+(l(1,1,1)-l(0,1,1))*a;
  return (x00+(x10-x00)*b)+((x01+(x11-x01)*b)-(x00+(x10-x00)*b))*c;
}

// A frame along a deck: u from a towards b, v to the left of that.
const frameOf=d=>({x:d.a[0],y:d.a[1],ux:d.tx,uy:d.ty,vx:-d.ty,vy:d.tx});
const frameAt=(x,y,tx,ty)=>({x,y,ux:tx,uy:ty,vx:-ty,vy:tx});
const at3=(f,u,v,z)=>[f.x+f.ux*u+f.vx*v,f.y+f.uy*u+f.vy*v,z];
const dir3=(f,du,dv,dz=0)=>[f.ux*du+f.vx*dv,f.uy*du+f.vy*dv,dz];

// Yaw and gradient of a splat whose local x points along X and whose local z along Z (unit,
// at right angles). The shader turns a splat by its yaw about z, then tilts z onto the
// normal of its gradient by the shortest arc; a level Z is taken as very steep.
function orient(X,Z){
  let n=Z[2]<0?Z.map(v=>-v):Z;
  if(n[2]<.004){const h=Math.hypot(n[0],n[1])||1;n=[n[0]/h,n[1]/h,.004]}
  const g=[-n[0]/n[2],-n[1]/n[2]],len=Math.hypot(g[0],g[1]);
  if(len<1e-7)return [Math.atan2(X[1],X[0]),0,0];
  const k=[g[1]/len,-g[0]/len,0],angle=Math.atan(len);
  // Undo the tilt on X: what remains is the yaw.
  const c=Math.cos(-angle),s=Math.sin(-angle),kd=dot(k,X),kx=cross(k,X);
  const flat=X.map((v,m)=>v*c+kx[m]*s+k[m]*kd*(1-c));
  return [Math.atan2(flat[1],flat[0]),g[0],g[1]];
}

// ---- Stone ---------------------------------------------------------------------------
// Warm sandstone of the red country: buff, ochre and rose rubble, paler dressed stone.
const rubble=['b89c7c','ad9274','c2a585','a58a70','b3957a','9f8468','bfa07c','a8917a','b6a388','a3937c','b48f72','ad9a80'].map(rgb);
const reddish=['a0705a','96695a','a67a62'].map(rgb);
const ashlarTone=rgb('c4ae8e'),bleached=rgb('d4c8b0');
const bedTone=rubble.reduce((a,c)=>a.map((v,i)=>v+c[i]/rubble.length),[0,0,0]);
const grimeTone=rgb('5f5648'),dampTone=rgb('66643f'),lichenGold=rgb('b8923e'),lichenGrey=rgb('8e977c');
const algae=rgb('3f4a22'),siltTone=rgb('a79a82');
// Weathering of a stone at (x,y,z) on a face from zg (its foot) to zt (its top); over
// water of the given level it is wet and green at the water line and silted by the floods.
function weather(c,x,y,z,zg,zt,water=null,grime=0){
  c=shade(c,.86+.18*noise3(x*.12,y*.12,z*.18)+.08*noise3(x*.5+7,y*.5,z*.6));
  c=mix(c,bleached,.2*smooth((z-zg-3)/4)*noise3(x*.08+3,y*.08,1));
  const streak=smooth((noise3(x*3.1,y*3.1,z*.05+5)-.55)/.18)*Math.exp(-Math.max(0,zt-z)/2.5);
  c=mix(c,grimeTone,Math.min(.7,.45*streak+grime));
  const low=1-smooth((z-zg)/1.6);
  if(low>0)c=mix(shade(c,1-.2*low),dampTone,low*(.12+.35*noise3(x*.7+9,y*.7,z*.7)));
  const lichen=noise3(x*.9+31,y*.9,z*.9),spot=noise3(x*1.7+31,y*1.7,z*1.7);
  if(lichen>.58&&spot>.6)c=mix(c,noise3(x*.2,y*.2,7)>.5?lichenGold:lichenGrey,Math.min(.4,(spot-.6)*2.2));
  if(water!==null){
    const h=z-water,patch=noise3(x*1.3+11,y*1.3,z*.4);
    c=mix(c,siltTone,.3*(1-smooth((h-.5)/.8))*(.5+.5*patch));
    c=mix(c,algae,.62*(1-smooth((h-.05)/.4))*(.45+.55*noise3(x*2.3,y*2.3,3)));
    c=shade(c,1-.4*(1-smooth((h-.1)/.3)));
  }
  return c;
}
// Courses lie at the same heights everywhere, so faces bond round a corner.
const courseBase=-8,courseTops=[courseBase];
{const r=random(7717);for(let k=0;k<420;k++)courseTops.push(courseTops[k]+(r(0,1)<.1?r(.34,.42):r(.19,.33)))}
const courseAt=z=>{let k=Math.max(0,Math.floor((z-courseBase)/.42)-2);while(k<courseTops.length-2&&courseTops[k+1]<=z)k++;return k};

function makeKit(land,rand){
  // A crisp rectangle: thin along N, half length hz along A, half width hy across.
  // A long one is laid in pieces: seen edge-on or from very near a rectangle is drawn as
  // the wide Gaussian it is cut from, and that must stay small.
  function rect(p,N,A,hy,hz,c,corners=.5,layer=12,opacity=.97,piece=.4){
    const [a,gx,gy]=orient(N,A),ny=Math.max(1,Math.ceil(hy/piece-.01)),nz=Math.max(1,Math.ceil(hz/piece-.01));
    if(ny===1&&nz===1){land.add(p[0],p[1],p[2],.02,hy/stoneEdge,hz/stoneEdge,c,a,opacity,layer,gx,gy,M.masonryStone+clamp(corners,.03,.97));return}
    const B=cross(A,N),square=M.masonryStone+.97,lap=.03;
    for(let i=0;i<ny;i++)for(let j=0;j<nz;j++){
      const oy=(2*i+1-ny)/ny*hy,oz=(2*j+1-nz)/nz*hz;
      land.add(p[0]+B[0]*oy+A[0]*oz,p[1]+B[1]*oy+A[1]*oz,p[2]+B[2]*oy+A[2]*oz,.02,(hy/ny+(ny>1?lap:0))/stoneEdge,(hz/nz+(nz>1?lap:0))/stoneEdge,c,a,opacity,layer,gx,gy,square);
    }
  }
  // A soft plate in the same position (sizes in sigma): the bed that seals a face.
  function plate(p,N,A,sy,sz,c,opacity=.99,layer=8,material=M.masonryBed,thick=.03){
    const [a,gx,gy]=orient(N,A);
    land.add(p[0],p[1],p[2],thick,sy,sz,c,a,opacity,layer,gx,gy,material);
  }
  // A beam from A to B in overlapping pieces; colour(t) may vary along it.
  function bar(A,B,width,c,thick=width,step=.3,opacity=.995,material=0){
    const n=Math.max(1,Math.ceil(Math.hypot(B[0]-A[0],B[1]-A[1],B[2]-A[2])/step)),tone=typeof c==='function'?c:()=>c;
    for(let i=0;i<n;i++){
      const a=mix(A,B,Math.max(0,i-.35)/n),b=mix(A,B,Math.min(n,i+1.35)/n);
      land.stroke(a,b,width,shade(tone((i+.5)/n),rand(.95,1.05)),opacity,material,thick);
    }
  }
  // Coursed rubble with dressed stones on a face of the frame f. at(s) gives the face point
  // and its outward normal [u,v,nu,nv] at station s (0..len); bottom(s), top(s) bound it;
  // holes(s,z) leaves openings, and no stone crosses a station listed in `cuts`.
  function masonry(f,{at,len,bottom,top,holes=null,cuts=[],jut=0,ground=bottom,water=null,light=1,quoins=false,ashlar=false,bedded=true,stones=true}){
    let lo=Infinity,hi=-Infinity;
    for(let s=0;s<=len+.01;s+=Math.min(1,len/2)){lo=Math.min(lo,bottom(s));hi=Math.max(hi,top(s))}
    const beside=(s,z)=>holes&&(holes(s,z+.3)||holes(s,z-.3)||holes(s-.4,z)||holes(s+.4,z));
    function stone(s0,s1,z0,z1,dressed){
      const sm=(s0+s1)/2,zm=(z0+z1)/2;
      if(holes?.(sm,zm))return;
      const [u,v,nu,nv]=at(sm),N=dir3(f,nu,nv),p=at3(f,u,v,zm);
      let c=dressed?shade(ashlarTone,rand(.94,1.04)):shade(rand(0,1)<.07?reddish[Math.floor(rand(0,3))]:rubble[Math.floor(rand(0,rubble.length))],rand(.9,1.08));
      c=weather(c,p[0],p[1],zm,ground(sm),top(sm),water);
      // Each face is tilted a little, so it catches the light a little differently.
      const t=rand(-.2,.2),tone=light*lit(unit([N[0]-N[1]*t,N[1]+N[0]*t,rand(-.14,.14)])),out=jut+.012+rand(-.006,dressed?.004:.01);
      const hs=(s1-s0)/2,hz=(z1-z0)/2,q=[p[0]+N[0]*out,p[1]+N[1]*out,zm];
      rect(q,N,up,hs,hz,shade(c,tone),dressed?rand(.8,.96):rand(.42,.8));
    }
    const corner=(k,end)=>((k>>1)+end)%2?.82:.46;
    const k0=courseAt(lo);
    if(stones)for(let k=k0;k<courseTops.length-1&&courseTops[k]<hi;k++){
      const zl=courseTops[k],zh=courseTops[k+1],first=k%2===0||k===k0;
      const pairTop=k%2===0?courseTops[Math.min(courseTops.length-1,k+2)]:zh;
      let s=0,end=len;
      if(quoins||ashlar){
        const a=corner(k,0),b=corner(k,1);
        if(first)for(const [q0,q1] of [[0,Math.min(a,len/2)],[Math.max(len-b,len/2),len]]){
          const z0=Math.max(zl,bottom((q0+q1)/2)),z1=Math.min(pairTop,top((q0+q1)/2));
          if(z1-z0>.06)stone(q0+.006,q1-.006,z0+.006,z1-.006,true);
        }
        s=Math.min(a,len/2)+.01;end=Math.max(len-b,len/2)-.01;
        if(len<1.4)continue;
      }else s=-rand(0,.45);
      if(ashlar&&!first)continue;
      const z1c=ashlar?pairTop:zh;
      while(s<end){
        const long=ashlar?rand(.55,1.05):rand(0,1)<.08?rand(.72,1.02):rand(.22,.66);
        const s0=Math.max(0,s);let s1=Math.min(end,s+long);
        // The edge of an opening ends a stone.
        const cut=cuts.find(e=>e>s0+.03&&e<s1+.07);
        if(cut!==undefined)s1=cut;
        s=cut!==undefined?cut:s+long;
        if(s1-s0<.07)continue;
        const sm=(s0+s1)/2,z0=Math.max(zl,bottom(sm)),z1=Math.min(z1c,top(sm));
        if(z1-z0<.06)continue;
        const dressed=ashlar||beside(sm,(z0+z1)/2);
        const j=dressed?.004:.008,lift=dressed?0:rand(-.008,.008);
        if(!dressed&&z1-z0>.24&&rand(0,1)<.09){
          const zc=z0+(z1-z0)*rand(.4,.6),part=s0+(s1-s0)*rand(.35,.65);
          stone(s0+j,s1-j,z0+j,zc-j,false);stone(s0+j,part-j,zc+j,z1-j,false);stone(part+j,s1-j,zc+j,z1-j,false);
        }else stone(s0+j,s1-j,z0+j+lift,z1-j+lift,dressed);
      }
    }
    if(!bedded)return;
    // The bed: a lattice of soft plates just behind the stones; smaller beside an opening.
    const ns=Math.max(1,Math.round(len/.8)),hs=len/ns/2;
    for(let i=0;i<ns;i++){
      const s=(i+.5)*len/ns,b=bottom(s),t=top(s);
      if(t-b<.05)continue;
      const nz=Math.max(1,Math.round((t-b)/.6)),hz=(t-b)/nz/2;
      for(let r=0;r<nz;r++){
        const z=b+(2*r+1)*hz;
        if(holes?.(s,z))continue;
        const tight=holes&&(holes(s-hs*1.5,z)||holes(s+hs*1.5,z)||holes(s,z-hz*1.5)||holes(s,z+hz*1.5))?.55:1;
        // At the ends and the top of a face the bed is smaller and drawn in: its soft edge
        // would stand out beyond the stones.
        const endS=i===0?1:i===ns-1?-1:0,topRow=r===nz-1,fs=endS||ns===1?.95:1.5,fz=topRow?.95:1.4;
        const sb=s+endS*hs*.3,zb=z-(topRow?hz*.3:0);
        const [u,v,nu,nv]=at(sb),N=dir3(f,nu,nv),p=at3(f,u+nu*(jut-.012),v+nv*(jut-.012),zb);
        const c=weather(shade(bedTone,rand(1.04,1.14)),p[0],p[1],zb,ground(sb),t,water);
        plate(p,N,up,hs*fs*tight,hz*fz*tight,shade(c,light*lit(N)));
      }
    }
  }
  // A straight face from (u0,v0) to (u1,v1) whose outward normal points away from `inside`.
  function line(u0,v0,u1,v1,inside){
    const len=Math.hypot(u1-u0,v1-v0),du=(u1-u0)/len,dv=(v1-v0)/len;
    let nu=dv,nv=-du;
    if(inside&&((u0+u1)/2-inside[0])*nu+((v0+v1)/2-inside[1])*nv<0){nu=-nu;nv=-nv}
    return {len,at:s=>[u0+du*s,v0+dv*s,nu,nv]};
  }
  return {rect,plate,bar,masonry,line};
}

// ---- The Puente Viejo ----------------------------------------------------------------
function buildOldBridge(land,route,works,kit,rand){
  const d=oldBridge,f=frameOf(d),L=d.length,level=d.level,{rect,plate,masonry,line}=kit;
  const ground=(u,v)=>works.elevation(...at3(f,u,v,0));
  const W=2.7,inner=2.32,parapet=.95,from=-1.5,to=L+1.5;
  const zd=u=>d.z(u),slope=u=>(d.z(u+.05)-d.z(u-.05))/.1;
  const arches=d.arches.map(([a,b])=>({...d.arch((a+b)/2),from:a,to:b,depth:b-a>14?.52:.44}));
  for(const a of arches)a.alpha=Math.asin(a.half/a.R);
  const piers=[[arches[0].to,arches[1].from],[arches[1].to,arches[2].from]];
  // Openings of a face along the bridge, s = u - from.
  const holes=(s,z)=>{
    const u=s+from;
    for(const a of arches){
      const x=u-a.c;
      if(Math.abs(x)<a.half&&z<a.z0+Math.sqrt(a.R*a.R-x*x)+.02)return true;
      if(z>=a.spring-.02&&Math.abs(x)<a.half+a.depth&&x*x+(z-a.z0)**2<(a.R+a.depth-.03)**2)return true;
    }
    return false;
  };
  const cuts=arches.flatMap(a=>[a.from-from,a.to-from]);
  // The foot of a face: the ground a little outside it, the bed under the arches.
  const footAt=(u,v)=>Math.min(ground(u,v),ground(u,v+Math.sign(v)*.5))-.4;
  for(const side of [-1,1]){
    // Spandrel and parapet in one face, from the ground to the coping.
    masonry(f,{at:s=>[s+from,side*W,0,side],len:to-from,bottom:s=>footAt(s+from,side*W),top:s=>zd(s+from)+parapet,
      ground:s=>Math.max(level,ground(s+from,side*(W+.4))),holes,cuts,water:level,quoins:true});
    // The parapet's face towards the road.
    masonry(f,{at:s=>[s+from,side*inner,0,-side],len:to-from,bottom:s=>zd(s+from)-.03,top:s=>zd(s+from)+parapet,ground:s=>zd(s+from),quoins:true,light:.96});
    // Its two ends.
    for(const u of [from,to]){
      const face=line(u,side*inner,u,side*W,[L/2,side*(inner+W)/2]);
      masonry(f,{...face,bottom:()=>ground(u,side*2.5)-.2,top:()=>zd(u)+parapet,ashlar:true});
    }
    // Voussoirs: dressed stones set radially round each arch, a taller keystone at the crown.
    for(const a of arches){
      let n=Math.round(a.R*2*a.alpha/.33);if(n%2===0)n++;
      const N=dir3(f,0,side),tone=lit(N);
      for(let k=0;k<n;k++){
        const phi=-a.alpha+(k+.5)*2*a.alpha/n,key=k===(n-1)/2,depth=a.depth+(key?.09:rand(-.015,.025)),Rm=a.R+depth/2;
        const u=a.c+Rm*Math.sin(phi),z=a.z0+Rm*Math.cos(phi),p=at3(f,u,side*(W+.035+(key?.02:0)),z);
        const c=weather(shade(ashlarTone,rand(.9,1.05)),p[0],p[1],z,Math.max(level,a.spring-.4),zd(u),level);
        const radial=unit(dir3(f,Math.sin(phi),0,Math.cos(phi)));
        rect(p,N,radial,Rm*a.alpha/n*.97-.006,depth/2-.006,shade(c,tone*rand(.96,1.04)),rand(.75,.95));
        if(k%2===0)plate(at3(f,u,side*(W+.012),z),N,radial,Rm*a.alpha/n*2.3,depth*.44,shade(c,tone*.9));
      }
    }
    // The string course under the parapet: a band of dressed stone that stands a hand proud.
    for(let u=from;u<to;u+=.62){
      const um=Math.min(to,u+.31),z=zd(um)+.005,p=at3(f,um,side*(W+.07),z),N=dir3(f,0,side);
      const c=weather(shade(ashlarTone,rand(.9,1.03)),p[0],p[1],z,z-3,z+1,null);
      rect(p,N,unit(dir3(f,-slope(um),0,1)),.3,.085,shade(c,lit(N)*rand(.97,1.04)),.85);
      rect(at3(f,um,side*(W+.035),z+.086),unit(dir3(f,-slope(um),side*.5,1)),dir3(f,0,side*.894,-.447),.3,.04,shade(c,1.04),.85);
    }
    // Coping: long flat stones across the parapet, their two edges below.
    for(let u=from;u<to;){
      const long=rand(.55,.85),um=u+long/2,z=zd(um)+parapet,sl=slope(um),T=unit(dir3(f,1,0,sl)),N=unit(dir3(f,-sl,0,1)),mid=side*(inner+W)/2;
      const p=at3(f,um,mid,z+.1),c=weather(shade(ashlarTone,rand(.92,1.06)),p[0],p[1],z+2,z,z+3,null);
      rect(p,N,dir3(f,0,1),long/2-.008,(W-inner)/2+.045,shade(c,lit(N)*rand(.97,1.03)),.8);
      for(const e of [-1,1]){
        const Ne=dir3(f,0,e*side);
        rect(at3(f,um,mid+e*side*((W-inner)/2+.047),z+.05),Ne,unit(cross(Ne,T)),long/2-.008,.05,shade(c,lit(Ne)*rand(.94,1)),.8);
      }
      plate(at3(f,um,mid,z+.06),N,dir3(f,0,1),long*.6,(W-inner)*.62,shade(c,.9));
      u+=long;
    }
  }
  // The barrels: courses of long stones across the bridge, on a bed.
  for(const a of arches){
    const n=Math.round(a.R*2*a.alpha/.3),half=a.R*a.alpha/n;
    for(let k=0;k<n;k++){
      const phi=-a.alpha+(k+.5)*2*a.alpha/n,out=dir3(f,Math.sin(phi),0,Math.cos(phi)),inward=out.map(v=>-v);
      const u=a.c+a.R*Math.sin(phi),z=a.z0+a.R*Math.cos(phi),tone=(.62+.1*Math.abs(Math.sin(phi)))*rand(.97,1.03);
      for(let v=-W-rand(0,.5);v<W;){
        const long=rand(.5,1.15),v0=Math.max(-W,v),v1=Math.min(W,v+long);v+=long;
        if(v1-v0<.08)continue;
        const p=at3(f,u-Math.sin(phi)*.014,(v0+v1)/2,z-Math.cos(phi)*.014);
        const c=weather(shade(rand(0,1)<.3?ashlarTone:rubble[Math.floor(rand(0,rubble.length))],rand(.9,1.06)),p[0],p[1],z,level,z+1.5,level);
        rect(p,inward,dir3(f,0,1),half-.008,(v1-v0)/2-.008,shade(c,tone),rand(.5,.85));
      }
      if(k%2===0)for(let v=-W+.7;v<W;v+=1.35){
        const p=at3(f,u+Math.sin(phi)*.02,v,z+Math.cos(phi)*.02);
        plate(p,inward,dir3(f,0,1),half*3,.95,shade(weather(bedTone,p[0],p[1],z,level,z+1.5,level),.66));
      }
    }
  }
  // The piers under the springing, with their cutwaters: pointed against the stream, blunter behind.
  const upstream=inlandWater(...at3(f,L/2,0,0).slice(0,2))?.flow??[1,0],against=upstream[0]*f.vx+upstream[1]*f.vy<0?1:-1;
  const spring=arches[0].spring,capFrom=level+2.25;
  for(const [u0,u1] of piers){
    const uc=(u0+u1)/2,foot=Math.min(...[-4.5,-2.7,0,2.7,4.5].map(v=>ground(uc,v)))-.5;
    for(const [ua,normal] of [[u0,-1],[u1,1]])
      masonry(f,{at:s=>[ua,-W+s,normal,0],len:2*W,bottom:()=>foot,top:()=>spring+.04,ground:()=>level,water:level,light:.8});
    for(const side of [-1,1]){
      const tip=side*(W+(side===against?2.05:1.45)),inside=[uc,side*W];
      for(const [a,b] of [[u0,uc],[uc,u1]]){
        const face=line(a,a===u0?side*W:tip,b,b===uc?tip:side*W,inside);
        masonry(f,{...face,bottom:()=>foot,top:()=>capFrom,ground:()=>level,water:level,quoins:true});
        // The cap: a sloping face from the cutwater's edge up to the spandrel.
        const apex=at3(f,uc,side*W,capFrom+1.05),P0=at3(f,a,a===u0?side*W:tip,capFrom),P1=at3(f,b,b===uc?tip:side*W,capFrom);
        const base=mix(P0,P1,.5),rise=[apex[0]-base[0],apex[1]-base[1],apex[2]-base[2]],along=unit([P1[0]-P0[0],P1[1]-P0[1],0]);
        let N=unit(cross(along,rise));if(N[2]<0)N=N.map(v=>-v);
        const A=unit(rise),rows=5,run=Math.hypot(...rise);
        for(let r=0;r<rows;r++){
          const t=(r+.5)/rows,q0=mix(P0,apex,t),q1=mix(P1,apex,t),wide=Math.hypot(q1[0]-q0[0],q1[1]-q0[1],q1[2]-q0[2]),m=Math.max(1,Math.round(wide/.5));
          for(let i=0;i<m;i++){
            const p=mix(q0,q1,(i+.5)/m),c=weather(shade(mix(ashlarTone,bedTone,.55),rand(.88,1.02)),p[0],p[1],p[2],level,p[2]+1.2,level,.12);
            rect([p[0]+N[0]*.012,p[1]+N[1]*.012,p[2]+N[2]*.012],N,A,wide/m/2-.004,run/rows/2-.004,shade(c,lit(N)*rand(.84,.92)),.93);
          }
          plate(mix(q0,q1,.5),N,A,wide*.36,run/rows*.6,shade(bedTone,lit(N)*.86));
        }
      }
    }
    // Solid for car and boat up to under the deck; the car on the deck passes over.
    const top=zd(uc)-.8;
    for(const v of [-2,-.7,.7,2])works.solid(...at3(f,uc,v,0).slice(0,2),1.25,foot,top);
    for(const side of [-1,1]){
      works.solid(...at3(f,uc,side*3.35,0).slice(0,2),.8,foot,top);
      works.solid(...at3(f,uc,side*(side===against?4.3:3.9),0).slice(0,2),.35,foot,capFrom+.5);
    }
  }
  // The abutments' faces in the banks and the splayed wing walls that hold the fill beside them.
  for(const [ua,way] of [[d.arches[0][0],-1],[d.arches[2][1],1]]){
    masonry(f,{at:s=>[ua,-W+s,-way,0],len:2*W,bottom:()=>Math.min(ground(ua-way*.6,0),level)-.5,top:()=>spring+.04,ground:()=>level,water:level,light:.8});
    for(const side of [-1,1]){
      // Splayed 55 degrees from the axis; the top falls from under the string course to the
      // ground at the far end and never stands higher than the fill behind it needs.
      const du=way*.574,dv=side*.819,len=8.4,nu=-way*.819,nv=side*.574,thick=.44;
      const outer=s=>ground(ua+du*s+nu*.5,side*W+dv*s+nv*.5),behind=s=>Math.max(ground(ua+du*s-nu*1.1,side*W+dv*s-nv*1.1),ground(ua+du*s-nu*2,side*W+dv*s-nv*2)-.5);
      const head=zd(ua)-.16,toe=outer(len)+.3;
      const top=s=>Math.max(outer(s)+.25,Math.min(zd(ua+du*s)-.16,behind(s)+.3,head+(toe-head)*Math.pow(s/len,1.25)));
      const bottom=s=>outer(s)-.4;
      masonry(f,{at:s=>[ua+du*s,side*W+dv*s,nu,nv],len,bottom,top,ground:s=>bottom(s)+.4,water:level});
      // Its back, where it stands clear of the fill.
      masonry(f,{at:s=>[ua+du*s-nu*thick,side*W+dv*s-nv*thick,-nu,-nv],len,bottom:s=>Math.min(top(s)-.05,behind(s)-.5),top,ground:s=>behind(s)-.1,light:.92});
      // Its coping follows the top down to the ground.
      for(let s=.3;s<len+.2;s+=.6){
        const z0=top(Math.max(0,s-.3)),z1=top(Math.min(len,s+.3)),z=(z0+z1)/2;
        const T=unit(dir3(f,du*.6,dv*.6,z1-z0)),No=dir3(f,nu,nv);
        let Nn=unit(cross(No,T));if(Nn[2]<0)Nn=Nn.map(v=>-v);
        const p=at3(f,ua+du*s-nu*thick/2,side*W+dv*s-nv*thick/2,z+.07);
        const c=weather(shade(ashlarTone,rand(.9,1.04)),p[0],p[1],z+2,z,z+3,null);
        rect(p,Nn,unit(cross(T,Nn)),.3,thick/2+.04,shade(c,lit(Nn)*rand(.95,1.02)),.85);
        for(const e of [-1,1]){
          const Ne=No.map(v=>v*e),q=at3(f,ua+du*s-nu*thick/2+nu*e*(thick/2+.042),side*W+dv*s-nv*thick/2+nv*e*(thick/2+.042),z+.025);
          rect(q,Ne,unit(cross(Ne,T)),.3,.05,shade(c,lit(Ne)*.95),.85);
        }
        plate(at3(f,ua+du*s-nu*thick/2,side*W+dv*s-nv*thick/2,z+.02),Nn,unit(cross(T,Nn)),.4,thick*.55,shade(c,.9));
        if(Math.round(s/.6)%2)works.solid(...at3(f,ua+du*s-nu*.22,side*W+dv*s-nv*.22,0).slice(0,2),.55,-50,z+.1);
      }
    }
  }
  // The roadway: worn setts in rows across, paler and dusty in the two wheel tracks, on a
  // bed that is the road from afar. Its top is the deck of bridges.js.
  const cobble=['8f8778','a0988a','857d70','9a9080','7d766b','a69c8c'].map(rgb),dust=rgb('b9a88c');
  for(let u=.25;u<L;u+=.5){
    const z=zd(u),N=unit(dir3(f,-slope(u),0,1));
    for(const v of [-1.8,-1.2,-.6,0,.6,1.2,1.8])plate(at3(f,u,v,z-.035),N,dir3(f,0,1),.4,.46,shade(mix(cobble[0],dust,.3+.3*Math.max(0,1-Math.abs(Math.abs(v)-.9)/.5)),rand(.9,1)),.99,8,M.masonryBed,.035);
  }
  for(let u=0;u<L;){
    const deep=rand(.2,.27),um=Math.min(L,u+deep/2),z=zd(um),sl=slope(um),N=unit(dir3(f,-sl,0,1));
    for(let v=-inner-rand(0,.3);v<inner;){
      const wide=rand(.24,.38),v0=Math.max(-inner,v),v1=Math.min(inner,v+wide);v+=wide;
      if(v1-v0<.06)continue;
      const vm=(v0+v1)/2,track=Math.max(0,1-Math.abs(Math.abs(vm)-.9)/.42),p=at3(f,um,vm,z-.004+rand(-.006,.004));
      const c=mix(cobble[Math.floor(rand(0,cobble.length))],dust,.2+.45*track+.25*smooth((Math.abs(vm)-1.9)/.4));
      rect(p,N,dir3(f,0,1),deep/2-.007,(v1-v0)/2-.007,shade(c,rand(.9,1.06)*(.95+.1*noise3(p[0]*.6,p[1]*.6,1))),rand(.3,.6));
    }
    u+=deep;
  }
  // Parapets stop a car on the deck; a boat or a car below passes under them.
  for(const side of [-1,1])for(let u=from;u<=to;u+=.4)works.solid(...at3(f,u,side*(inner+.19),0).slice(0,2),.2,zd(u)-.3,zd(u)+1.4);
  // The water mirrors the bridge; rain does not fall under it.
  for(let u=0;u<=L;u+=2.5)works.shade(...at3(f,u,0,0).slice(0,2),3,zd(u)+parapet,0);
  const corners=[at3(f,from,-W-2.2,0),at3(f,from,W+2.2,0),at3(f,to,-W-2.2,0),at3(f,to,W+2.2,0)];
  route.rainShelters?.push(Object.assign([Math.min(...corners.map(c=>c[0])),Math.min(...corners.map(c=>c[1])),Math.max(...corners.map(c=>c[0])),Math.max(...corners.map(c=>c[1])),zd(L/2)],{openBelow:true}));
}

// ---- Timber --------------------------------------------------------------------------
const planks=['9a948a','8e877c','a39d92','857e74','aaa397','7b756c','968b7a'].map(rgb),freshPlank=rgb('b39c78');
const pileTone=rgb('6f6557'),wetTone=rgb('3a342b'),iron=rgb('2f2c29'),rope=rgb('b4a47c'),tyre=rgb('1d1d1c');
// A timber standing in water of the given level: dark and wet at the water line, green with
// algae just above it, bleached higher up.
const pileColour=(z,level)=>{
  const h=z-level;
  let c=mix(wetTone,pileTone,smooth((h-.05)/.35));
  c=mix(c,algae,.55*(1-smooth((h-.08)/.3))*smooth((h+.5)/.4));
  return mix(c,planks[0],.5*smooth((h-.5)/1.2));
};

// A pier of planks on pile bents along the frame f: from u=0 to L, half wide, deck top at zd.
// Options: bent (spacing), posts (stations with a mooring post on side `postSide`), rough.
function buildPier(land,works,kit,rand,f,L,half,zd,level,{bent=3,posts=[],postSide=1,rough=false,rail=true,blockBoat=true}={}){
  const {rect,plate,bar}=kit,ground=(u,v)=>works.elevation(...at3(f,u,v,0)),wide=rough?.24:.19;
  const top=dir3(f,0,0,1);
  // Planks across, each a little longer or shorter, grey with a few newer boards.
  for(let u=0,i=0;u<L-.02;i++){
    const w=Math.min(L-u,wide*rand(.9,1.1)),um=u+w/2,over=rand(-.03,.05),skew=rough?rand(-.03,.03):0;
    const c=rand(0,1)<.06?freshPlank:planks[Math.floor(rand(0,planks.length))];
    const p=at3(f,um,skew,zd-.004);
    rect(p,top,dir3(f,rough?rand(-.02,.02):0,1),w/2-(rough?.012:.006),half+over,shade(c,rand(.9,1.06)*lit(up)),rough?.5:.9);
    // Nail heads over the stringers and a streak of grain.
    for(const v of [-half+.22,0,half-.22])land.add(...at3(f,um,v+rand(-.02,.02),zd+.004),.012,.012,.004,iron,0,.9,12);
    land.add(...at3(f,um+rand(-.04,.04),rand(-half*.7,half*.7),zd+.003),rand(.25,.6),.014,.003,shade(c,.72),Math.atan2(f.vy,f.vx),.5,12);
    u+=w+(rough?.02:.012);
  }
  for(let u=.3;u<L;u+=.6)for(const v of [-half*.6,0,half*.6])plate(at3(f,Math.min(u,L-.3),v,zd-.04),top,dir3(f,0,1),.42,half*.37,shade(planks[3],.9),.99,8,M.masonryBed,.035);
  // Stringers under the planks and a toe rail along both edges.
  for(const v of [-half+.22,0,half-.22])bar(at3(f,.1,v,zd-.13),at3(f,L-.1,v,zd-.13),.055,shade(planks[5],.8),.085,.6);
  if(rail)for(const side of [-1,1]){
    bar(at3(f,.3,side*(half-.08),zd+.11),at3(f,L-.1,side*(half-.08),zd+.11),.045,shade(planks[1],.95),.045,.5);
    for(let u=.6;u<L;u+=1.5)land.add(...at3(f,u,side*(half-.08),zd+.04),.09,.05,.04,shade(planks[5],.85),Math.atan2(f.uy,f.ux),.98);
  }
  // Pile bents: two piles, a cap beam, and cross braces where the water is deep enough.
  const stations=[];
  for(let u=bent*.5;u<L-.3;u+=bent)stations.push(u);
  stations.push(L-.22);
  for(const u of stations){
    let standing=0;
    for(const side of [-1,1]){
      const v=side*(half-.1),bed=ground(u,v);
      if(bed>zd-.3)continue;
      standing++;
      const post=side===postSide&&posts.some(s=>Math.abs(s-u)<bent*.5)||u>L-.3&&posts.length>0,head=post?zd+.82:zd-.06;
      const lean=rough?[rand(-.05,.05),rand(-.05,.05)]:[0,0],r=rough?.11:.095;
      bar(at3(f,u+lean[0],v+lean[1],bed-.6),at3(f,u,v,head),r,t=>pileColour(bed-.6+t*(head-bed+.6),level),r,.28);
      if(post){
        // The post's head: a cap of sheet iron and a turn of rope.
        land.add(...at3(f,u,v,head+.03),.11,.11,.025,shade(iron,1.4),0,.98);
        for(let k=0;k<10;k++){const a=k*TAU/10;land.add(...at3(f,u+Math.cos(a)*.11,v+Math.sin(a)*.11,zd+.42+.012*k),.05,.028,.022,shade(rope,rand(.85,1.05)),a+Math.atan2(f.uy,f.ux)+TAU/4,.97,12)}
        works.solid(...at3(f,u,v,0).slice(0,2),.14,zd-.1,head+.3);
      }
      works.solid(...at3(f,u,v,0).slice(0,2),.16,bed-.6,zd-.06);
    }
    if(!standing)continue;
    bar(at3(f,u,-half-.1,zd-.24),at3(f,u,half+.1,zd-.24),.06,shade(planks[5],.78),.09,.5);
    const depth=level-Math.max(ground(u,-half+.1),ground(u,half-.1));
    if(depth>.45&&standing===2)for(const side of [-1,1])
      bar(at3(f,u+.05*side,-side*(half-.1),level+.22),at3(f,u+.05*side,side*(half-.1),zd-.34),.04,t=>pileColour(level+.22+t*(zd-.56-level),level),.03,.4);
  }
  // A boat does not pass under the planks, a car in the water does not drive through them.
  if(blockBoat)for(let u=half;u<L;u+=half*1.2)if(ground(u,0)<zd-.5)works.solid(...at3(f,u,0,0).slice(0,2),half,ground(u,0)-.5,zd-.25);
  for(let u=1;u<L;u+=2.5)works.shade(...at3(f,u,0,0).slice(0,2),half+.3,zd,0);
}

// A lamp on a post beside a pier.
function lampPost(land,works,kit,rand,f,u,v,z0,height){
  const {bar}=kit,side=Math.sign(v)||1;
  bar(at3(f,u,v,z0-.6),at3(f,u,v,z0+height),.05,shade(planks[5],.9),.05,.35);
  bar(at3(f,u,v,z0+height-.05),at3(f,u,v-side*.42,z0+height+.08),.022,iron,.022,.2);
  const p=at3(f,u,v-side*.42,z0+height-.1);
  // The lantern: an iron hood, four bars, the bulb and its glow.
  land.add(p[0],p[1],p[2]+.2,.13,.13,.035,iron,0,.98);
  land.add(p[0],p[1],p[2]+.25,.05,.05,.04,iron,0,.98);
  for(let k=0;k<4;k++){const a=k*TAU/4+.6;land.add(p[0]+Math.cos(a)*.085,p[1]+Math.sin(a)*.085,p[2]+.08,.008,.008,.1,iron,0,.95)}
  land.add(p[0],p[1],p[2]-.03,.1,.1,.02,iron,0,.98);
  land.add(p[0],p[1],p[2]+.08,.055,.055,.075,rgb('fff0cf'),0,.98,8,0,0,M.streetlampBulb);
  land.add(p[0],p[1],p[2]+.05,1.5,1.5,.9,rgb('ffdeb3'),0,.16,8,0,0,M.streetlampGlow);
  works.lamp(p[0],p[1],p[2]+.08,1);
  works.solid(...at3(f,u,v,0).slice(0,2),.1,z0-.6,p[2]+.29);
}

// A tyre hung on a pile as a fender: a ring in the plane along the pier.
function fender(land,rand,f,u,v,z){
  for(let k=0;k<14;k++){
    const a=k*TAU/14,p=at3(f,u+Math.cos(a)*.24,v,z+Math.sin(a)*.24);
    land.stroke(p,at3(f,u+Math.cos(a+.5)*.24,v,z+Math.sin(a+.5)*.24),.062,shade(tyre,rand(.8,1.3)),.98,0,.07);
  }
  land.stroke(at3(f,u,v-.03*Math.sign(v),z+.24),at3(f,u,v-.1*Math.sign(v),z+.7),.012,rope,.95);
}

// A clinker skiff afloat at (x,y), bow towards (hx,hy): strakes of boards from keel to
// sheer, a transom, floor boards, thwarts, gunwales, a stem post and two oars laid inside.
function skiff(land,works,kit,rand,x,y,hx,hy,level,{length=3.8,beam=.68,paint=rgb('d9d5c8'),sheer=rgb('2f5d6b'),solid=true}={}){
  const {rect,plate}=kit,f=frameAt(x,y,hx,hy),n=12,J=5,wood=rgb('8a7558'),inside=rgb('8f8068'),bottom=rgb('3d4a3a');
  const breadth=t=>beam*Math.pow(Math.max(0,1-Math.pow(t,2.3)),.6)*(.72+.28*smooth(t/.3));
  const gunwale=t=>.36+.13*t*t+.03*(1-t),keel=t=>-.13+.3*Math.pow(t,3.2);
  const point=(t,q,side)=>{
    const b=breadth(t),zk=keel(t),zg=gunwale(t);
    return at3(f,(t-.5)*length,side*b*(1-Math.pow(1-q,1.9)),level+zk+(zg-zk)*Math.pow(q,1.55));
  };
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  for(const side of [-1,1])for(let j=0;j<J;j++)for(let i=0;i<n;i++){
    const a=point(i/n,j/J,side),b=point((i+1)/n,j/J,side),c=point(i/n,(j+1)/J,side),e=point((i+1)/n,(j+1)/J,side);
    const mid=[0,1,2].map(k=>(a[k]+b[k]+c[k]+e[k])/4),along=mix(sub(b,a),sub(e,c),.5),girth=mix(sub(c,a),sub(e,b),.5);
    if(Math.hypot(...girth)<.012)continue;
    let N=unit(cross(along,girth));
    if(dot(N,dir3(f,0,side,-.25))<0)N=N.map(v=>-v);
    const A=unit(along),G=unit(cross(N,A)),tone=j===J-1?sheer:mid[2]<level+.05?mix(bottom,paint,.3):paint;
    // Each strake laps over the one below it.
    const out=.004+.006*j;
    rect([mid[0]+N[0]*out,mid[1]+N[1]*out,mid[2]+N[2]*out],N,A,Math.abs(dot(girth,G))/2+.012,Math.hypot(...along)/2+.01,shade(tone,rand(.93,1.04)*(.9+.14*N[2])*lit(N)),.9);
  }
  // The transom, the stem, and a soft body that is the boat from afar.
  const stern=dir3(f,-1,0);
  for(let j=0;j<J;j++){
    const a=point(0,j/J,1),b=point(0,(j+1)/J,1),half=(breadth(0)*(1-Math.pow(1-(j+.5)/J,1.9)));
    rect(at3(f,-.5*length-.01,0,(a[2]+b[2])/2),stern,up,half,(b[2]-a[2])/2+.006,shade(j===J-1?sheer:paint,rand(.86,.96)*lit(stern)),j?.9:.4);
  }
  land.stroke(point(.96,0,1),at3(f,.5*length+.02,0,level+gunwale(1)+.07),.028,wood,.985);
  plate(at3(f,-.05*length,0,level+.12),up,dir3(f,1,0),beam*.5,length*.26,shade(paint,.8),.97,8,M.masonryBed,.1);
  // Gunwales, floor boards, thwarts, a breast hook in the bow, and the oars.
  for(const side of [-1,1])for(let i=0;i<n;i++)land.stroke(point(i/n,1,side),point((i+1.2)/n,1,side),.024,shade(wood,rand(.9,1.08)),.985,0,.018);
  const floor=level+.05;
  for(let i=1;i<n-2;i++){
    const t=(i+.5)/n,b=breadth(t)*.74;
    for(const k of [-1,0,1])rect(at3(f,(t-.5)*length,k*b*.66,floor),up,dir3(f,1,0),b*.32,length/n/2+.006,shade(inside,rand(.62,.78)),.9);
  }
  for(const t of [.2,.48,.74]){
    const b=breadth(t)*.97,z=level+gunwale(t)-.12;
    rect(at3(f,(t-.5)*length,0,z),up,dir3(f,0,1),.085,b,shade(inside,rand(.92,1.06)),.9);
  }
  rect(at3(f,.43*length,0,level+gunwale(.93)-.05),up,dir3(f,0,1),.11,breadth(.93)*.9,shade(wood,.95),.5);
  for(const side of [-1,1]){
    const a=at3(f,-.32*length,side*.17,level+.26),b=at3(f,.26*length,side*.24,level+.3);
    land.stroke(a,b,.018,shade(wood,1.15),.985);
    land.stroke(b,at3(f,.4*length,side*.22,level+.31),.05,shade(wood,1.2),.985,0,.012);
  }
  if(solid)for(const t of [-.3,0,.3])works.solid(...at3(f,t*length,0,0).slice(0,2),.6,level-.45,level+.7);
}

// A worn stone of flat faces at (x,y) from z0 up to its flat top z1: eight sides round a
// dark heart. Wet where it stands in water of the given level.
function stoneBlock(land,kit,rand,x,y,z0,z1,rx,ry,turn,tones,level=null){
  const {rect}=kit,n=6+Math.floor(rand(0,3)),h=z1-z0,ct=Math.cos(turn),st=Math.sin(turn),tone=tones[Math.floor(rand(0,tones.length))];
  const wet=z=>level===null?1:.8+.2*smooth((z-level-.03)/.12);
  land.add(x,y,z0+h*.46,rx*.78,ry*.78,h*.5,shade(tone,.8),turn,.98);
  for(let k=0;k<n;k++){
    const a=(k+rand(-.22,.22))*TAU/n,lx=Math.cos(a),ly=Math.sin(a),px=rx*.9*lx,py=ry*.9*ly,ex=lx/rx,ey=ly/ry;
    const N=unit([ex*ct-ey*st,ex*st+ey*ct,rand(.12,.32)]),T=unit([-N[1],N[0],0]),A=unit(cross(T,N));
    const zm=z0+h/2,p=[x+px*ct-py*st,y+px*st+py*ct,zm];
    rect(p,N,A,Math.hypot(px,py)*Math.tan(Math.PI/n)*1.08,h/2*1.04,shade(tones[Math.floor(rand(0,tones.length))],rand(.86,1.02)*lit(N)*wet(zm+h*.2)),rand(.35,.6));
  }
  const N=unit([rand(-.09,.09),rand(-.09,.09),1]),A=unit(cross(N,[-st,ct,0]));
  rect([x,y,z1],N,A,ry*.87,rx*.87,shade(tone,rand(.98,1.08)*lit(N)),rand(.1,.3));
  // Lichen on the top.
  for(let k=0;k<3;k++){const a=rand(0,TAU),r=rand(.1,.6);land.add(x+Math.cos(a)*rx*r,y+Math.sin(a)*ry*r,z1+.006,rand(.03,.07),rand(.03,.06),.004,shade(rgb(rand(0,1)<.5?'a9b090':'b49a48'),rand(.85,1.05)),rand(0,TAU),.8,12)}
}

// ---- The Embarcadero del Lago: jetty, lamps, skiffs, boathouse ------------------------
function buildLakeLanding(land,route,works,kit,rand){
  const d=lakeJetty,f=frameOf(d),L=d.length,zd=d.z(0),{rect,plate,bar}=kit;
  const water=inlandWater(...at3(f,L,0,0).slice(0,2)),level=water?.level??5;
  const ground=(u,v)=>works.elevation(...at3(f,u,v,0));
  const posts=[15,21,27,33,39];
  buildPier(land,works,kit,rand,f,L,d.half,zd,level,{posts,postSide:1});
  lampPost(land,works,kit,rand,f,13.5,-d.half-.12,zd,3.1);
  lampPost(land,works,kit,rand,f,L-1.5,-d.half-.12,zd,3.1);
  for(const u of [21,27,33])fender(land,rand,f,u,d.half+.07,level+.42);
  // A ladder at the head, down into the water.
  for(const du of [-.22,.22])bar(at3(f,L-3.4+du,d.half+.1,level-1.1),at3(f,L-3.4+du,d.half+.1,zd+.75),.022,shade(iron,1.3),.022,.4);
  for(let z=level-.9;z<zd+.5;z+=.3)land.stroke(at3(f,L-3.62,d.half+.1,z),at3(f,L-3.18,d.half+.1,z),.016,shade(iron,1.3),.98);
  // Two skiffs made fast alongside.
  for(const [u,paint,sheer,bow] of [[24,rgb('d9d5c8'),rgb('2f5d6b'),1],[30.4,rgb('c9c2a8'),rgb('7a3328'),-1]]){
    const p=at3(f,u,d.half+.95,0);
    skiff(land,works,kit,rand,p[0],p[1],f.ux*bow,f.uy*bow,level,{paint,sheer});
    const post=posts.reduce((a,s)=>Math.abs(s-u-1.2*bow)<Math.abs(a-u-1.2*bow)?s:a);
    land.stroke(at3(f,u+1.75*bow,d.half+.95,level+.5),at3(f,post,d.half-.1,zd+.45),.012,rope,.95);
  }
  route.rainShelters?.push(Object.assign(boxOf([at3(f,0,-d.half,0),at3(f,0,d.half,0),at3(f,L,-d.half,0),at3(f,L,d.half,0)],zd),{openBelow:true}));

  // The boathouse beside it: boards on a timber frame over a wet dock, a roof of corrugated
  // iron, the water side open. A plank walk leads to its side door from the jetty.
  const u0=6.2,u1=15.6,v1=-5.3,v0=v1-6,vc=(v0+v1)/2,zf=zd,eaves=zf+2.45,ridge=eaves+1.5,door=1.7;
  const board=rgb('7d6a55'),boardDark=rgb('5e4f40'),trim=rgb('d8d2c0'),lining=rgb('241d17');
  const wallColour=(p,z)=>{
    let c=mix(board,boardDark,.6*noise3(p[0]*.9,p[1]*.9,z*.3)+.25*rand(0,1));
    c=mix(c,planks[2],.35*noise3(p[0]*.3+5,p[1]*.3,z*.8));
    c=mix(c,algae,.35*(1-smooth((z-level-.25)/.5)));
    return shade(c,1-.22*(1-smooth((z-level-.15)/.45)));
  };
  // Vertical boards on a wall from (ua,va) to (ub,vb); top(s) is the wall's height there and
  // open(s,z) its openings.
  function boards(ua,va,ub,vb,top,open=()=>false,foot=zf-.4){
    const face=kit.line(ua,va,ub,vb,[(u0+u1)/2,vc]),N=dir3(f,...face.at(0).slice(2)),n=Math.round(face.len/.2),w=face.len/n;
    for(let i=0;i<n;i++){
      const s=(i+.5)*w,[u,v,nu,nv]=face.at(s),zt=top(s),proud=i%2?.03:.012;
      // A board is cut where an opening crosses it.
      let z=foot+rand(-.05,.03);
      while(z<zt-.02){
        let end=z;
        if(open(s,z+.05)){while(end<zt&&open(s,end+.05))end+=.05;z=end;continue}
        while(end<zt-.001&&!open(s,end+.05))end=Math.min(zt,end+.05);
        if(end-z>.06){
          const p=at3(f,u+nu*proud,v+nv*proud,(z+end)/2);
          rect(p,N,up,w/2+.003,(end-z)/2,shade(wallColour(p,(z+end)/2),lit(N)*rand(.93,1.05)),.93);
        }
        z=end+.001;
      }
    }
    // The bed, and the dark lining a hand inside: both drawn in from the wall's edges and
    // its openings, where their soft rims would show.
    const cells=Math.max(1,Math.round(face.len/.5)),hs=face.len/cells/2;
    const clear=(s,z,m)=>!(open(s,z)||open(s-m,z)||open(s+m,z)||open(s,z-m)||open(s,z+m)||open(s-m*.7,z-m*.7)||open(s+m*.7,z-m*.7)||open(s-m*.7,z+m*.7)||open(s+m*.7,z+m*.7));
    for(let i=0;i<cells;i++){
      const s0=(2*i+1)*hs,s=clamp(s0,.3,face.len-.3),[u,v,nu,nv]=face.at(s),zt=top(s)-.12,rows=Math.max(1,Math.round((zt-foot)/.5)),hz=(zt-foot)/rows/2;
      for(let r=0;r<rows;r++){
        const z=foot+(2*r+1)*hz;
        if(clear(s,z,.3)){const p=at3(f,u-nu*.01,v-nv*.01,z);plate(p,N,up,hs*1.3,hz*1.3,shade(wallColour(p,z),lit(N)))}
        const si=clamp(s0,.5,face.len-.5),[ui,vi]=face.at(si);
        if(z<top(si)-.5&&clear(si,z,.5))plate(at3(f,ui-nu*.1,vi-nv*.1,z),N,up,hs*1.25,hz*1.25,lining,.99,8,0);
      }
    }
    return face;
  }
  const gable=s=>eaves+(ridge-eaves)*(1-Math.abs(s-3)/3);
  const frameOpening=(ua,va,ub,vb,sa,sb,za,zb,c=trim)=>{
    const face=kit.line(ua,va,ub,vb,[(u0+u1)/2,vc]),P=(s,z)=>{const [u,v,nu,nv]=face.at(s);return at3(f,u+nu*.045,v+nv*.045,z)};
    bar(P(sa,za),P(sa,zb),.035,c,.02,.3);bar(P(sb,za),P(sb,zb),.035,c,.02,.3);bar(P(sa-.04,zb),P(sb+.04,zb),.035,c,.02,.3);
    return P;
  };
  // The water side: open over the dock, boards beside and above it.
  boards(u1,v0,u1,v1,gable,(s,z)=>Math.abs(s-3)<door&&z<zf+2.15,level-.15);
  frameOpening(u1,v0,u1,v1,3-door,3+door,level+.1,zf+2.15,shade(board,.7));
  // The shore side: a plank door and a window.
  const shore=boards(u0,v0,u0,v1,gable,(s,z)=>Math.abs(s-4.2)<.5&&z<zf+2.02||Math.abs(s-1.6)<.42&&Math.abs(z-zf-1.5)<.36,Math.min(zf-.4,ground(u0,vc)-.1));
  const N0=dir3(f,-1,0);
  for(let k=0;k<5;k++){const s=3.8+k*.2,[u,v]=shore.at(s);rect(at3(f,u-.02,v,zf+1.0),N0,up,.096,1.01,shade(mix(boardDark,rgb('4a5a4c'),.5),rand(.85,1.05)*lit(N0)),.9)}
  const PS=frameOpening(u0,v0,u0,v1,3.7,4.7,zf-.02,zf+2.04);
  for(const z of [zf+.35,zf+1.65])bar(PS(3.72,z),PS(4.4,z),.03,iron,.012,.3);
  land.add(...PS(4.56,zf+1.02),.03,.03,.03,shade(iron,1.6),0,.98);
  const pane=(P,s,z,hw,hh,N)=>{
    rect(P(s,z),N,up,hw,hh,rgb('1c2630'),.9,8,.985);
    rect((p=>[p[0]+N[0]*.004,p[1]+N[1]*.004,p[2]])(P(s-hw*.3,z+hh*.25)),N,unit([N[1]*.3,-N[0]*.3,1]),hw*.22,hh*.5,rgb('5a6c78'),.6,12,.5);
    bar(P(s,z-hh),P(s,z+hh),.014,trim,.01,.4);bar(P(s-hw,z),P(s+hw,z),.014,trim,.01,.4);
  };
  pane(PS,1.6,zf+1.5,.4,.34,N0);
  bar(PS(1.15,zf+1.13),PS(2.05,zf+1.13),.035,trim,.02,.3);
  bar(PS(1.18,zf+1.14),PS(1.18,zf+1.86),.03,trim,.02,.3);bar(PS(2.02,zf+1.14),PS(2.02,zf+1.86),.03,trim,.02,.3);bar(PS(1.15,zf+1.87),PS(2.05,zf+1.87),.035,trim,.02,.3);
  // The long sides: two windows towards the lake side on the west, the door to the plank walk on the east.
  const len=u1-u0;
  boards(u0,v0,u1,v0,()=>eaves,(s,z)=>(Math.abs(s-2.6)<.42||Math.abs(s-6.4)<.42)&&Math.abs(z-zf-1.5)<.36,Math.min(zf-.4,level-.15));
  const PW=frameOpening(u0,v0,u1,v0,2.15,3.05,zf+1.12,zf+1.88);frameOpening(u0,v0,u1,v0,5.95,6.85,zf+1.12,zf+1.88);
  for(const s of [2.6,6.4]){pane(PW,s,zf+1.5,.4,.34,dir3(f,0,-1));bar(PW(s-.45,zf+1.13),PW(s+.45,zf+1.13),.035,trim,.02,.3)}
  const walkAt=5.4,east=boards(u0,v1,u1,v1,()=>eaves,(s,z)=>Math.abs(s-walkAt)<.46&&z<zf+2.0&&z>zf-.02,Math.min(zf-.4,level-.15));
  const NE=dir3(f,0,1);
  for(let k=0;k<5;k++){const s=walkAt-.4+k*.2,[u,v]=east.at(s);rect(at3(f,u,v+.02,zf+1.0),NE,up,.096,1.0,shade(mix(boardDark,rgb('4a5a4c'),.5),rand(.85,1.05)*lit(NE)),.9)}
  const PE=frameOpening(u0,v1,u1,v1,walkAt-.5,walkAt+.5,zf-.02,zf+2.02);
  for(const z of [zf+.35,zf+1.65])bar(PE(walkAt-.46,z),PE(walkAt+.2,z),.03,iron,.012,.3);
  // Corner posts and the plate under the eaves.
  for(const [u,v] of [[u0,v0],[u0,v1],[u1,v0],[u1,v1]])bar(at3(f,u+(u===u0?-.03:.03),v+(v===v0?-.03:.03),zf-.4),at3(f,u+(u===u0?-.03:.03),v+(v===v0?-.03:.03),eaves),.06,shade(boardDark,.9),.06,.4);
  // The roof: corrugated iron in sheets, rusting from the laps; ridge capping; barge boards.
  const overhang=.4,run=3+overhang,rise=ridge-eaves,slopeLen=Math.hypot(run,rise*run/3),zinc=rgb('8d9391'),rust=rgb('7a4a30'),rustDark=rgb('5a3424');
  for(const side of [-1,1]){
    const down=unit(dir3(f,0,side*3,-rise)),N=unit(dir3(f,0,side*rise,3)),mid=v=>at3(f,0,vc+side*run/2,ridge-rise*run/3/2)[2];
    for(let u=u0-overhang,i=0;u<u1+overhang;u+=.172,i++){
      const p=at3(f,u+.086,vc+side*run/2,mid()),sheet=Math.floor((u-u0+overhang)/.86),r=noise3(p[0]*.35+sheet*3.1,p[1]*.35,side*5+sheet);
      const c=mix(mix(zinc,rust,smooth((r-.38)/.3)),rustDark,.5*smooth((r-.62)/.25));
      rect([p[0]+N[0]*(i%2?.03:.045),p[1]+N[1]*(i%2?.03:.045),p[2]+N[2]*(i%2?.03:.045)],N,down,.089,slopeLen/2,shade(c,(i%2?.86:1.08)*lit(N)*rand(.96,1.03)*((u-u0+overhang)%.86<.172?.82:1)),.93,12,.97,.25);
    }
    const span=u1-u0+2*overhang,nu=Math.round(span/.55),nt=Math.round(slopeLen/.55);
    for(let i=0;i<nu;i++)for(let k=0;k<nt;k++){
      const u=u0-overhang+clamp((i+.5)*span/nu,.36,span-.36),t=clamp((k+.5)/nt,.36/slopeLen,1-.36/slopeLen),p=at3(f,u,vc+side*run*t,ridge-rise*run/3*t);
      const r=noise3(p[0]*.35+Math.floor((u-u0+overhang)/.86)*3.1,p[1]*.35,side*5+Math.floor((u-u0+overhang)/.86));
      plate(p,N,down,span/nu*.72,slopeLen/nt*.72,shade(mix(zinc,rust,smooth((r-.38)/.3)),lit(N)*.95));
      if(u>u0+.25&&u<u1-.25&&t>.12&&t<.8)plate([p[0]-N[0]*.12,p[1]-N[1]*.12,p[2]-N[2]*.12],N,down,span/nu*.68,slopeLen/nt*.68,lining,.99,8,0);
    }
    // Barge boards on the two gables and the eaves board.
    for(const u of [u0-overhang,u1+overhang])bar(at3(f,u,vc,ridge+.02),at3(f,u,vc+side*run,ridge-rise*run/3+.02),.07,shade(trim,.92),.02,.4);
    bar(at3(f,u0-overhang,vc+side*run,ridge-rise*run/3),at3(f,u1+overhang,vc+side*run,ridge-rise*run/3),.045,shade(boardDark,.8),.03,.5);
  }
  bar(at3(f,u0-overhang,vc,ridge+.05),at3(f,u1+overhang,vc,ridge+.05),.09,shade(zinc,.85),.035,.5);
  // Floor: planks ashore and along both sides of the dock; piles under it.
  const dock=u0+3.2;
  for(let u=u0+.1;u<u1-.02;u+=.2){
    const wet=u>dock;
    for(const [va,vb] of wet?[[v0,vc-door],[vc+door,v1]]:[[v0,v1]]){
      const p=at3(f,u,(va+vb)/2,zf-.01);
      rect(p,up,dir3(f,0,1),.094,(vb-va)/2-.02,shade(planks[Math.floor(rand(0,planks.length))],rand(.55,.7)),.9);
    }
  }
  for(let u=u0+.5;u<u1;u+=.9)for(const v of u>dock?[v0+.65,v1-.65]:[v0+.8,vc-.75,vc+.75,v1-.8])plate(at3(f,u,v,zf-.05),up,dir3(f,0,1),.55,u>dock?.6:.75,shade(planks[5],.6),.99,8,0,.04);
  for(let u=u0+.15;u<=u1;u+=(len-.3)/4)for(const v of [v0+.12,vc-door-.1,vc+door+.1,v1-.12]){
    const bed=ground(u,v);
    if(bed<zf-.5)bar(at3(f,u,v,bed-.5),at3(f,u,v,zf-.05),.085,t=>pileColour(bed-.5+t*(zf-bed+.45),level),.085,.28);
  }
  // The skiff in the dock, its bow in the doorway.
  const berth=at3(f,u1-2.1,vc,0);
  skiff(land,works,kit,rand,berth[0],berth[1],f.ux,f.uy,level,{paint:rgb('b9c2b4'),sheer:rgb('3a4a3a'),solid:false});
  // The plank walk from the jetty to the side door.
  const walk=frameAt(...at3(f,u0+walkAt,v1,0).slice(0,2),f.vx,f.vy);
  buildPier(land,works,kit,rand,walk,-d.half-v1,.55,zf,level,{bent:1.9,rail:false,blockBoat:false});
  // Walls stop car and boat; the water mirrors the house; rain stays out.
  const wall=(ua,va,ub,vb)=>{const n=Math.ceil(Math.hypot(ub-ua,vb-va)/.8);for(let i=0;i<=n;i++)works.solid(...at3(f,ua+(ub-ua)*i/n,va+(vb-va)*i/n,0).slice(0,2),.45,level-5,ridge)};
  wall(u0,v0,u1,v0);wall(u0,v1,u1,v1);wall(u0,v0,u0,v1);wall(u1,v0,u1,vc-door-.3);wall(u1,vc+door+.3,u1,v1);
  for(const [u,v] of [[u0+2,vc],[u0+4.7,vc],[u0+7.4,vc]])works.shade(...at3(f,u,v,0).slice(0,2),3.5,ridge-.5,0);
  route.rainShelters?.push(Object.assign(boxOf([at3(f,u0,v0,0),at3(f,u0,v1,0),at3(f,u1,v0,0),at3(f,u1,v1,0)],ridge),{openBelow:true}));
  return {level};
}
const boxOf=(points,top)=>[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1])),top];

// ---- Slipways --------------------------------------------------------------------------
// Stone setts on the ground from (x,y) along (tx,ty), `half` wide, until the water is `deep`:
// kerb stones along both edges, wet and green at the water line, a pair of mooring posts.
function buildSlip(land,works,kit,rand,x,y,tx,ty,half,{deep=.7,back=2.4,reach=30}={}){
  const {rect,plate,bar}=kit,f=frameAt(x,y,tx,ty),sett=['8d8577','9c9486','827a6e','a59b8a','787166'].map(rgb);
  const ground=(u,v)=>works.elevation(...at3(f,u,v,0));
  let end=reach,level=null,edge=null;
  for(let u=0;u<=reach;u+=.25){
    const w=inlandWater(...at3(f,u,0,0).slice(0,2),ground(u,0));
    if(w){level??=w.level;edge??=u;if(w.depth>=deep){end=u;break}}
  }
  level??=ground(reach,0);edge??=reach;
  const tone=(c,z)=>{
    const h=z-level;
    c=mix(c,algae,.6*(1-smooth((h-.02)/.3))*smooth((h+.75)/.5));
    return shade(c,1-.38*(1-smooth((h-.06)/.25)));
  };
  const normalAt=(u,v)=>{const [gx,gy]=works.slopes(...at3(f,u,v,0).slice(0,2));return unit([-gx,-gy,1])};
  for(let u=-back;u<end;){
    const deepRow=rand(.2,.26),um=u+deepRow/2;
    for(let v=-half+rand(0,.12);v<half;){
      const wide=rand(.26,.4),v0=v,v1=Math.min(half,v+wide);v+=wide;
      // The top of the ramp frays out into the gravel of the lane.
      if(v1-v0<.08||rand(0,1)<.8*(1-(um+back)/1.2))continue;
      const vm=(v0+v1)/2,z=ground(um,vm),N=normalAt(um,vm),A=unit(cross(N,dir3(f,1,0))),p=at3(f,um,vm,z+.035+rand(-.006,.006));
      rect(p,N,A,deepRow/2-.008,(v1-v0)/2-.008,shade(tone(sett[Math.floor(rand(0,sett.length))],z),rand(.9,1.07)*lit(N)),rand(.3,.6));
    }
    // Every fourth row stands a finger proud: ribs for the tyres.
    if(Math.round(u*4)%4===0&&u>-back+1.2)for(let v=-half+.3;v<half;v+=.6){
      const z=ground(um,v),N=normalAt(um,v);
      rect(at3(f,um,v,z+.055),N,unit(cross(N,dir3(f,1,0))),.05,.29,shade(tone(sett[1],z),1.02*lit(N)),.6);
    }
    u+=deepRow;
  }
  for(let u=-back+1.3;u<end;u+=.8)for(let v=-half+.5;v<half;v+=1){
    const z=ground(u,v),N=normalAt(u,v);
    plate(at3(f,u,v,z+.012),N,unit(cross(N,dir3(f,1,0))),.5,.6,shade(tone(sett[0],z),.95*lit(N)),.99,8,M.masonryBed,.03);
  }
  // Kerbs: long dressed stones, a hand higher than the setts.
  for(const side of [-1,1])for(let u=-back+1;u<end;){
    const long=rand(.6,.95),um=u+long/2,v=side*(half+.14),z=ground(um,v),N=normalAt(um,v),T=unit(cross(dir3(f,0,1),N)),p=at3(f,um,v,z+.075);
    const c=tone(shade(mix(ashlarTone,sett[0],.6),rand(.88,1.02)),z);
    rect(p,N,T,.135,long/2-.004,shade(c,lit(N)),.85);
    for(const e of [-1,1]){const Ne=dir3(f,0,e);rect(at3(f,um,v+e*.137,z+.035),Ne,T,.045,long/2-.004,shade(c,lit(Ne)*.92),.85)}
    plate(at3(f,um,v,z+.03),N,T,.17,long*.55,shade(c,.9),.99,8,M.masonryBed,.04);
    u+=long;
  }
  // Mooring posts at the water's edge, clear of the ramp.
  for(const side of [-1,1]){
    const u=edge-.8,v=side*(half+.75),z=ground(u,v);
    bar(at3(f,u,v,z-.5),at3(f,u,v,z+.95),.085,t=>pileColour(z-.5+t*1.45,level),.085,.28);
    land.add(...at3(f,u,v,z+.98),.1,.1,.025,shade(iron,1.4),0,.98);
    works.solid(...at3(f,u,v,0).slice(0,2),.16,z-.5,z+1);
  }
  return {f,end,edge,level,depth:level-ground(end,0),length:end+back};
}

// ---- Fords -----------------------------------------------------------------------------
function buildFord(land,route,works,kit,rand,x0,y0){
  const lane=route.roads.find(r=>r.lane?.name==='Senda del Arroyo');
  if(!lane)return;
  const {rect,bar}=kit;
  let at=0,best=Infinity;
  for(let s=0;s<=lane.length;s+=.5){const p=lane.at(s),q=Math.hypot(p.x-x0,p.y-y0);if(q<best){best=q;at=s}}
  const wetAt=(s,off)=>{const p=lane.at(s),x=p.x+p.nx*off,y=p.y+p.ny*off;return inlandWater(x,y,works.elevation(x,y))};
  let first=at,last=at;
  while(first>at-14&&wetAt(first-.25,0))first-=.25;
  while(last<at+14&&wetAt(last+.25,0))last+=.25;
  const mid=lane.at(at),flow=inlandWater(mid.x,mid.y)?.flow??[1,0],down=flow[0]*mid.nx+flow[1]*mid.ny>0?1:-1;
  const cobble=['8a8478','9a9488','7c766c','a39c8e','8f8676','76706a'].map(rgb);
  // Flat river stones laid in the wheel track, under a hand of water.
  for(let s=first-1.2;s<last+1.2;){
    const deepRow=rand(.3,.42),p=lane.at(s+deepRow/2);
    for(let off=-1.55+rand(0,.2);off<1.55;){
      const wide=rand(.3,.5),o=off+wide/2;off+=wide;
      const x=p.x+p.nx*o,y=p.y+p.ny*o,z=works.elevation(x,y),[gx,gy]=works.slopes(x,y),N=unit([-gx,-gy,1]),T=unit(cross(N,[p.nx,p.ny,0]));
      rect([x,y,z+.03+rand(-.008,.008)],N,T,wide/2-.02,deepRow/2-.02,shade(cobble[Math.floor(rand(0,cobble.length))],rand(.75,.95)),rand(.15,.4));
    }
    s+=deepRow;
  }
  // Stepping stones on the downstream side, their flat tops a hand above the water.
  const granite=['9d968a','aaa296','8d877c','b4ac9e'].map(rgb);
  for(let s=first-1;s<=last+1;s+=.78){
    const p=lane.at(s),o=down*(3.1+rand(-.12,.12)),x=p.x+p.nx*o,y=p.y+p.ny*o,bed=works.elevation(x,y),w=inlandWater(x,y,bed);
    const level=w?w.level:bed-.02,r=rand(.27,.42);
    stoneBlock(land,kit,rand,x,y,bed-.25,level+.12+rand(-.03,.04),r,r*rand(.62,.92),rand(0,TAU),granite,level);
    works.solid(x,y,r*.8,bed-.25,level+.2);
  }
  // Posts at both banks mark the way through: tarred, with a white head and a red band.
  for(const s of [first-1.8,last+1.8])for(const side of [-1,1]){
    const p=lane.at(s),x=p.x+p.nx*side*2.25,y=p.y+p.ny*side*2.25,z=works.elevation(x,y);
    bar([x,y,z-.4],[x,y,z+1.25],.055,t=>t>.86?rgb('d9d4c6'):t>.78?rgb('a3352b'):rgb('3b3128'),.055,.2);
    works.solid(x,y,.12,z-.4,z+1.25);
  }
}

// ---- The tarn's pier and cairn -----------------------------------------------------------
function buildTarnPier(land,route,works,kit,rand){
  const d=tarnJetty,f=frameOf(d),zd=d.z(0),level=inlandWater(...at3(f,d.length,0,0).slice(0,2))?.level??17.1;
  buildPier(land,works,kit,rand,f,d.length,d.half,zd,level,{bent:2.4,posts:[d.length-2.6,d.length],postSide:-1,rough:true,rail:false});
  const p=at3(f,d.length-4.2,-d.half-.85,0);
  skiff(land,works,kit,rand,p[0],p[1],f.ux,f.uy,level,{length:3.4,beam:.62,paint:rgb('6b7f86'),sheer:rgb('d7d2c2')});
  land.stroke(at3(f,d.length-2.6,-d.half-.85,level+.48),at3(f,d.length-2.6,-d.half+.1,zd+.45),.012,rope,.95);
  route.rainShelters?.push(Object.assign(boxOf([at3(f,0,-d.half,0),at3(f,0,d.half,0),at3(f,d.length,-d.half,0),at3(f,d.length,d.half,0)],zd),{openBelow:true}));
  // A cairn where the path comes down to the water.
  const c=at3(f,-4.5,3.4,0),granite=['a39e94','b3aea3','928d84','c0bbb0'].map(rgb);
  // A heap of field stones, layer on layer, each ring drawn in and bedded on the gaps below.
  const g0=works.elevation(c[0],c[1]),layers=5;
  for(let k=0,z=g0-.08;k<layers;k++){
    const R=.56*(1-k/(layers-.4)),m=k===layers-1?1:Math.max(3,Math.round(TAU*R/.36)),h=rand(.17,.22);
    for(let i=0;i<m;i++){
      const a=(i+(k%2)*.5+rand(-.15,.15))*TAU/m,q=m===1?0:R*rand(.82,1),x=c[0]+Math.cos(a)*q,y=c[1]+Math.sin(a)*q,r=m===1?.17:rand(.16,.23);
      stoneBlock(land,kit,rand,x,y,z+rand(-.02,.02),z+h*rand(.85,1.1),r,r*rand(.68,.9),a+rand(-.5,.5),granite);
    }
    if(k<layers-2)stoneBlock(land,kit,rand,c[0]+rand(-.04,.04),c[1]+rand(-.04,.04),z,z+h,R*.5,R*.42,rand(0,TAU),granite);
    z+=h-.02;
  }
  // A few stones fallen beside it.
  for(let k=0;k<4;k++){
    const a=rand(0,TAU),q=rand(.85,1.2),x=c[0]+Math.cos(a)*q,y=c[1]+Math.sin(a)*q,g=works.elevation(x,y);
    stoneBlock(land,kit,rand,x,y,g-.1,g+rand(.07,.14),rand(.12,.2),rand(.1,.16),rand(0,TAU),granite);
  }
  works.solid(c[0],c[1],.65,g0-.08,g0+1);
}

// Builds all the works; returns what was laid.
export function* addBridges(land,route,works){
  const began=performance.now(),before=land.count,rand=random(0x9b1d6e),kit=makeKit(land,rand),parts={},slips={};
  const part=(name,build)=>{const n=land.count;build();parts[name]=land.count-n};
  part('puenteViejo',()=>buildOldBridge(land,route,works,kit,rand));
  part('embarcadero',()=>buildLakeLanding(land,route,works,kit,rand));
  // The slipway of the lake at the end of the Camino del Lago, and the river's with its stage.
  const end=name=>{const lane=route.roads.find(r=>r.lane?.name===name);if(!lane)return null;const a=lane.at(lane.length-2.5),b=lane.at(lane.length);return {x:b.x,y:b.y,tx:(b.x-a.x)/2.5,ty:(b.y-a.y)/2.5}};
  part('rampaLago',()=>{
    const e=end('Camino del Lago');
    if(e){const slip=buildSlip(land,works,kit,rand,e.x,e.y,...unit([-.172,-.985,0]).slice(0,2),2.1);slips.lago=[slip.length,slip.depth]}
  });
  part('rampaRio',()=>{
    const e=end('Rampa del Río');
    if(!e)return;
    const t=unit([e.tx,e.ty,0]),slip=buildSlip(land,works,kit,rand,e.x,e.y,t[0],t[1],1.9,{deep:.75});
    slips.rio=[slip.length,slip.depth];
    // The landing stage on the downstream side, along the ramp out into the stream.
    const flow=inlandWater(...at3(slip.f,slip.end,0,0).slice(0,2))?.flow??[0,-1],side=flow[0]*slip.f.vx+flow[1]*slip.f.vy>0?1:-1;
    const stage=frameAt(...at3(slip.f,slip.edge-2.2,side*3.4,0).slice(0,2),t[0],t[1]),zd=slip.level+.6,length=slip.end-slip.edge+4.4;
    buildPier(land,works,kit,rand,stage,length,.8,zd,slip.level,{bent:2.2,posts:[length-2.2,length],postSide:side,rail:false});
    // The stage carries no car: posts close its landward end, piles line its sides.
    for(const v of [-.7,0,.7])works.solid(...at3(stage,-.15,v,0).slice(0,2),.3,slip.level-5,zd+.5);
    for(let u=.6;u<length;u+=.9)for(const v of [-.8,.8])works.solid(...at3(stage,u,v,0).slice(0,2),.3,slip.level-5,zd+.5);
    for(const v of [-.7,.7]){const p=at3(stage,-.1,v,works.elevation(...at3(stage,-.1,v,0)));kit.bar([p[0],p[1],p[2]-.4],[p[0],p[1],zd+.75],.085,c=>pileColour(p[2]+c,slip.level),.085,.28)}
  });
  part('muelleLaguna',()=>buildTarnPier(land,route,works,kit,rand));
  part('vados',()=>{buildFord(land,route,works,kit,rand,-766,-1296);buildFord(land,route,works,kit,rand,-1164,-1283)});
  let near=0,night=0;
  for(let i=before;i<land.count;i++){if(due())yield;const layer=land.data[15*i+11];if(layer===12)near++;else if(layer===10)night++}
  return {splats:land.count-before,near,night,always:land.count-before-near-night,parts,slips,ms:performance.now()-began};
}
