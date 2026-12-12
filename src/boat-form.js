// The third shape of the player's car: an open motor launch of 5.6 m, a classic runabout
// in the rally car's colours. Orange topsides with the white stripes and the 7 in its
// roundel, a varnished mahogany deck with pale seams and the white rally stripe down its
// middle, a wrap-round windscreen, two bucket seats and a bench, the helm with its wheel
// and gauges, an engine hatch with louvres, cleats, a bow rail, a rub rail, fenders,
// navigation lights, a searchlight on the foredeck, the name on the transom and a small flag.
//
// It is no new model: every splat of the rally car gets a record here (a form of the
// car's morph set, engine/morph.js), so the car flows into the boat and back. Parts become
// parts: body panels the hull, the bonnet and tail stripes the deck stripe, the door
// roundels the roundels on the bow, glass the windscreen, the roof the seats, the lamps the
// lights and fittings, each wheel the fender that hangs where it was (the rear ones also
// rudder and propeller). Within a part, splats are paired by place; what is left over on
// either side is paired by place too, and a rally splat the boat has no use for shrinks to
// nothing inside the hull.
//
// The hull is built to boatHull (boat-physics.js): the waterline lies 0.38 m above the plane
// the wheels stand on, so the car floats up where the water reaches its hubs. Everything
// one looks at from above (sole, seats, dash) lies above the waterline.
import {TAU,clamp,rgb} from './cloud.js';
import {morphWave,formFloats} from './engine/morph.js';
import {boatHull} from './boat-physics.js';
import {lampMount} from './headlights.js';
import {finishSteps,due} from './engine/steps.js';

const mix=(a,b,t)=>a+(b-a)*t;
const lerp3=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const scale=(a,f)=>[a[0]*f,a[1]*f,a[2]*f];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const len=a=>Math.hypot(a[0],a[1],a[2]);
const unit=a=>{const l=len(a)||1;return [a[0]/l,a[1]/l,a[2]/l]};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const scaleC=(c,f)=>c.map(v=>clamp(v*f,.004,.996));
const mixC=(a,b,t)=>a.map((v,i)=>clamp(mix(v,b[i],t),.004,.996));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
// A number in [0,1) for a cell, the same every time.
const hash=(a,b=0)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5453;return v-Math.floor(v)};

// ---- the lines of the hull ---------------------------------------------------------
export const boatLines=Object.freeze({bow:3.0,stern:-2.6,waterline:boatHull.waterline,keel:boatHull.keel,sole:.54,
  cockpit:{aft:-1.40,fore:.60,half:.78,corner:.10}});
const L=boatLines,WL=L.waterline;
// Stations from the stem to the transom: y, half beam at the sheer, height of the sheer,
// half beam at the chine, height of the chine, height of the keel (the stem at the bow).
const stations=[
  [3.00,.012,1.200,.006,1.190,1.180],
  [2.94,.085,1.197,.035,1.040,.960],
  [2.82,.200,1.190,.085,.880,.700],
  [2.65,.345,1.178,.160,.740,.470],
  [2.40,.500,1.160,.270,.620,.290],
  [2.05,.680,1.135,.430,.515,.170],
  [1.60,.840,1.105,.600,.440,.120],
  [1.05,.945,1.070,.740,.395,.103],
  [0.40,1.000,1.040,.830,.370,.100],
  [-.40,1.000,1.008,.860,.360,.100],
  [-1.20,.980,.988,.860,.355,.106],
  [-1.90,.950,.992,.850,.350,.116],
  [-2.60,.910,1.004,.835,.350,.125]];
// A smooth curve through one column of the stations (Catmull-Rom over uneven steps).
function station(y,col){
  const S=stations,n=S.length;
  if(y>=S[0][0])return S[0][col];
  if(y<=S[n-1][0])return S[n-1][col];
  let i=1;while(S[i][0]>y)i++;
  const a=S[i-1],b=S[i],h=a[0]-b[0],t=(a[0]-y)/h;
  const slope=k=>k<=0?(S[1][col]-S[0][col])/(S[0][0]-S[1][0]):k>=n-1?(S[n-1][col]-S[n-2][col])/(S[n-2][0]-S[n-1][0])
    :(S[k+1][col]-S[k-1][col])/(S[k-1][0]-S[k+1][0]);
  const m0=slope(i-1)*h,m1=slope(i)*h,t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*a[col]+(t3-2*t2+t)*m0+(-2*t3+3*t2)*b[col]+(t3-t2)*m1;
}
const beam=y=>Math.max(.004,station(y,1)),sheer=y=>station(y,2),chineX=y=>Math.max(.002,Math.min(station(y,3),beam(y))),
  chineZ=y=>Math.min(station(y,4),sheer(y)-.004),keelZ=y=>Math.min(station(y,5),chineZ(y)-.003);
// The topside from the chine (v 0) up to the sheer (v 1): hollow and flaring at the bow,
// nearly upright with a slight roundness aft.
const flare=y=>mix(.85,1.6,smooth(.8,2.6,y));
// Aft the sides are fullest below the sheer and lean in to it (tumblehome, about 7 degrees).
const tumble=y=>.028*smooth(.6,-1.4,y);
const topside=(side,y,v)=>[side*(chineX(y)+(beam(y)-chineX(y))*Math.pow(v,flare(y))+tumble(y)*Math.sin(Math.PI*v)),y,mix(chineZ(y),sheer(y),v)];
// The bottom from the keel (u 0) out to the chine (u 1).
const bottom=(side,y,u)=>[side*chineX(y)*u,y,keelZ(y)+(chineZ(y)-keelZ(y))*Math.pow(u,1.15)];
// Half width of the hull at a height (for the transom and the waterline).
function halfWidth(y,z){
  const zk=keelZ(y),zc=chineZ(y),zs=sheer(y);
  if(z<=zk)return 0;
  if(z<zc)return chineX(y)*Math.pow((z-zk)/(zc-zk),1/1.15);
  const v=clamp((z-zc)/(zs-zc),0,1);
  return chineX(y)+(beam(y)-chineX(y))*Math.pow(v,flare(y))+tumble(y)*Math.sin(Math.PI*v);
}
// The deck: crowned, highest along the middle.
const crown=y=>mix(.030,.050,smooth(.4,1.4,y));
const deckZ=(x,y)=>sheer(y)+crown(y)*(1-Math.min(1,(x/beam(y))**2));
const C=L.cockpit;
// Distance into the cockpit opening (a rounded rectangle), negative outside it.
function inCockpit(x,y){
  const cy=(C.aft+C.fore)/2,hy=(C.fore-C.aft)/2,qx=Math.abs(x)-(C.half-C.corner),qy=Math.abs(y-cy)-(hy-C.corner);
  return C.corner-(Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0));
}
// The windscreen: its foot curves round on the deck, the glass leans back 30 degrees.
const screen={half:.80,nose:.70,sweep:.40,height:.37,rake:.21,post:.34};
const screenFoot=x=>screen.nose-screen.sweep*Math.pow(Math.abs(x)/screen.half,2.4);
function screenPoint(u,v){
  const x=screen.half*u,yf=screenFoot(x),top=screen.height*(1-.22*Math.pow(Math.abs(u),2.2));
  return [x*(1-.035*v),yf-screen.rake*v*top/screen.height,deckZ(x,yf)+top*v];
}
// The searchlight on the foredeck, its lens, and the side lights (port red, starboard green).
const searchAt=[0,1.70];
export const boatLamp=[0,searchAt[1]+.075,deckZ(0,searchAt[1])+.185];
const sideLight=side=>[side*.565,1.98,deckZ(.565,1.98)+.045];

// ---- fenders ---------------------------------------------------------------------
// They hang from the sheer where the wheels were; under way they are taken in and lie
// inside the cockpit along the coaming, on the sole beside the seats (the shader moves them,
// see boatStowShader). Their splats are marked by their opacity.
const fenderMark=.97,lanyardMark=.96;
const fenderAt=(side,y)=>({x:side*(beam(y)+.105),top:sheer(y)-.04,low:sheer(y)-.51,r:.078});
// Where a stowed fender lies: its foot (the forward end; it lies aft from there), three
// quarters of its size.
const fenderSmall=.74;
const fenderStowed=(side,y)=>[side*(L.cockpit.half-.095),y>0?.36:-.52,L.sole+.078];
const glsl=v=>`vec3(${v.map(c=>c.toFixed(4)).join(',')})`;
// GLSL for the hook of the car's morph: p is a splat of the boat (boat coordinates), q its
// rotation, s its size, opacity its stored opacity, stow 0 (hanging) to 1 (in the cockpit).
// The fender is first turned to lie along the hull, then lifted over the gunwale lying
// down and set on the cockpit sole; it never stands upright.
export const boatStowShader=`
void boatStow(inout vec3 p,inout vec4 q,inout vec3 s,float opacity,float stow){
  if(stow<=0.||opacity>${(fenderMark+.005).toFixed(3)}||opacity<${(lanyardMark-.005).toFixed(3)})return;
  // The lanyard is drawn in.
  if(opacity<${((fenderMark+lanyardMark)/2).toFixed(3)}){s*=1.-smoothstep(0.,.2,stow);return;}
  float side=sign(p.x);
  vec3 foot=p.y>0.?${glsl([fenderAt(1,1.27).x,1.27,fenderAt(1,1.27).low])}:${glsl([fenderAt(1,-1.27).x,-1.27,fenderAt(1,-1.27).low])};
  vec3 rest=p.y>0.?${glsl(fenderStowed(1,1.27))}:${glsl(fenderStowed(1,-1.27))};
  foot.x*=side;rest.x*=side;
  float turn=smoothstep(0.,.3,stow),go=smoothstep(.2,1.,stow),a=1.5708*turn,small=mix(1.,${fenderSmall.toFixed(2)},go);
  vec3 d=(p-foot)*small;
  d=vec3(d.x,d.y*cos(a)-d.z*sin(a),d.y*sin(a)+d.z*cos(a));
  vec3 base=mix(foot,rest,go);
  base.z+=(1.24-.5*(foot.z+rest.z))*sin(3.14159*go);
  p=base+d;s*=small;
  vec4 r=vec4(cos(.5*a),sin(.5*a),0.,0.);
  q=vec4(r.x*q.x-dot(r.yzw,q.yzw),r.x*q.yzw+q.x*r.yzw+cross(r.yzw,q.yzw));
}`;

// ---- lights ----------------------------------------------------------------------
// At night the boat's lamps light the boat (render.js adds this to what the lamps' own
// splats show). boatWash: the light a splat of the boat at p (boat coordinates) receives.
const sternLight=[0,-2.47-.16*.66,deckZ(0,-2.47)+.985*.66+.02];
export const boatLightShader=`
vec3 boatWash(vec3 p){
  vec3 d=p-vec3(sign(p.x)*${sideLight(1)[0].toFixed(3)},${sideLight(1)[1].toFixed(3)},${sideLight(1)[2].toFixed(3)});
  vec3 wash=(p.x<0.?vec3(1.,.10,.05):vec3(.06,1.,.36))*.9*exp(-dot(d,d)/.05);
  d=p-${glsl(sternLight)};
  wash+=vec3(1.,.93,.80)*.42*exp(-dot(d,d)/.55);
  d=p-${glsl(boatLamp)};
  wash+=vec3(1.,.945,.84)*.5*smoothstep(-.02,.12,d.y)*exp(-dot(d.xz,d.xz)/.30-d.y*.8);
  d=p-vec3(-.30,.50,.98);
  wash+=vec3(.91,.66,.31)*.36*exp(-dot(d,d)/.10);
  return wash;
}`;

// ---- the change -------------------------------------------------------------------
// The seam of the change runs from `bow` to `stern`; the car reaches from `nose` to `tail`.
// While the seam is ahead of the car's nose the boat's bow slides out of the bumper (and
// back into it on landing), behind its tail the stern with the flag slides out of the tail
// (sports-car.js): so car and boat are one piece all the way.
// (cap: what lies aft of it, the transom and a hand's breadth of the hull, is the end face
// the hull keeps while the boat turns back into the car.)
export const boatSeam=Object.freeze({bow:L.bow+.03,stern:L.stern-.36,nose:2.08,tail:-2.05,cap:L.stern+.20});

// ---- colours -----------------------------------------------------------------------
const orange=rgb('e85a1a'),white=rgb('f3ecde'),antifoul=rgb('1d2733'),black=rgb('1b1a1c');
const mahogany=rgb('7a3518'),mahoganyDark=rgb('54210f'),holly=rgb('e2c98f'),teak=rgb('d2a06a'),caulk=rgb('1c1612');
const cream=rgb('e9dfc8'),creamDark=rgb('bcae92'),chrome=rgb('c9ced3'),chromeLight=rgb('f2f5f7'),chromeDark=rgb('596069');
const chromeTop=rgb('f4f8fb'),chromeBand=rgb('2f3a44'),chromeLow=rgb('7a4a30'),chromeBody=rgb('5b6672');
const chromed=n=>{const z=n[2];return z>.3?mixC(rgb('aab6c0'),chromeTop,smooth(.3,.75,z)):z>-.05?mixC(chromeBand,rgb('aab6c0'),smooth(.1,.3,z)):mixC(chromeLow,chromeBand,smooth(-.4,-.05,z))};
const bronze=rgb('9a7a3c'),rope=rgb('d8cfb6'),navy=rgb('22344e'),gold=rgb('f2d98c'),rubber=rgb('141415');
// Baked light of a glossy coat: brighter on what faces the sky, darker on what leans over the water.
const coat=(c,n,low=1.04)=>scaleC(c,low+.10*Math.max(n[2],0)+.36*Math.min(n[2],0));
// Varnished mahogany: every plank its own tone, a long grain running along it.
function wood(base,plank,along,across){
  const tone=.88+.24*hash(plank,3),grain=.94+.10*hash(Math.floor(across*260),plank)+.05*Math.sin(along*9+7*hash(plank,5));
  return scaleC(base,tone*grain);
}

// ---- building blocks ---------------------------------------------------------------
// Every splat is a thin disc: two tangent axes and its normal, which points out of the
// surface (the shader reads it for the gloss). `kind` names the part for the pairing.
function makeCollector(){
  const out=[];
  out.kind='hull';
  out.disc=(p,ta,tb,sa,sb,c,material=0,opacity=.98,t=.0035,up=null)=>{
    const a=unit(ta);let b=unit(sub(tb,scale(a,dot(tb,a)))),n=cross(a,b);
    if(up&&dot(n,up)<0){b=scale(b,-1);n=scale(n,-1)}
    out.push({p,a,b,n,s:[sa,sb,t],c,material,opacity,kind:out.kind});
  };
  // A round bead (a piece of tube or rope): long along `dir`, round across.
  out.bead=(p,dir,half,r,c,material=0,opacity=.98)=>{
    const a=unit(dir),side=Math.abs(a[2])<.9?[0,0,1]:[1,0,0],b=unit(cross(side,a)),n=cross(a,b);
    out.push({p,a,b,n,s:[half,r,r],c,material,opacity,kind:out.kind});
  };
  return out;
}
// A patch P(u,v), u,v in [0,1], sampled at about `step` metres. colour(p,n,u,v) returns
// [colour,material,opacity] or null for a hole; `face` (a vector or p => vector) tells which
// way the surface looks. Rows next to the edges get narrower splats, so edges stay sharp.
function patch(out,P,step,colour,{face=null,crisp=true,size=1.25,thick=.0035,across=1,sizeV=size,bricks=false,cap=9}={}){
  const span=f=>{let l=0,prev=f(0);for(let k=1;k<=8;k++){const q=f(k/8);l+=len(sub(q,prev));prev=q}return l};
  const lu=Math.max(span(u=>P(u,0)),span(u=>P(u,.5)),span(u=>P(u,1)));
  const lv=Math.max(span(v=>P(0,v)),span(v=>P(.5,v)),span(v=>P(1,v)));
  const nu=Math.max(1,Math.round(lu/step)),nv=Math.max(1,Math.round(lv/(step*across)));
  for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
    const u=(i+(bricks&&(j&1)?.75:bricks?.25:.5))/nu,v=(j+.5)/nv,p=P(u,v);
    const tu=sub(P(Math.min(1,u+.5/nu),v),P(Math.max(0,u-.5/nu),v));
    const tv=sub(P(u,Math.min(1,v+.5/nv)),P(u,Math.max(0,v-.5/nv)));
    if(len(tu)<1e-5||len(tv)<1e-5)continue;
    const towards=typeof face==='function'?face(p):face;
    let n=unit(cross(tu,tv));
    if(towards&&dot(n,towards)<0)n=scale(n,-1);
    const got=colour(p,n,u,v);
    if(!got)continue;
    const [c,material=0,opacity=.98]=got;
    const edgeU=crisp&&nu>2&&(i===0||i===nu-1)?.75/size:1,edgeV=crisp&&nv>2&&(j===0||j===nv-1)?.75/sizeV:1;
    out.disc(p,tu,tv,Math.min(cap,len(tu)*size*edgeU),Math.min(cap,len(tv)*sizeV*edgeV),c,material,opacity,thick,n);
  }
}
// A thin line on a surface: one row of long splats, one every `spacing` metres.
function line(out,points,width,c,material=0,normalAt=null,spacing=.014){
  for(let k=0;k+1<points.length;k++){
    const a=points[k],b=points[k+1],d=sub(b,a),l=len(d);
    if(l<1e-6)continue;
    const n=Math.max(1,Math.ceil(l/spacing));
    for(let i=0;i<n;i++){
      const p=lerp3(a,b,(i+.5)/n),nn=normalAt?normalAt(p):[0,0,1];
      let across=cross(nn,d);
      if(len(across)<1e-6)across=cross([1,0,0],d);
      out.disc(p,d,across,Math.max(spacing*.67,l/n*.8),width,c,material,.98,.002,nn);
    }
  }
}
// A tube: beads along a polyline with a light line along its top and a dark one below,
// which is how polished metal reads.
function tube(out,points,r,c=chrome,spacing=.012){
  for(let k=0;k+1<points.length;k++){
    const a=points[k],b=points[k+1],d=sub(b,a),l=len(d);
    if(l<1e-6)continue;
    const n=Math.max(1,Math.ceil(l/spacing));
    for(let i=0;i<n;i++)out.bead(lerp3(a,b,(i+.5)/n),d,Math.max(spacing*.7,l/n*.8),r,c===chrome?chromeBody:c);
  }
  if(c===chrome){
    const up=p=>[p[0],p[1],p[2]+r*.62],down=p=>[p[0],p[1],p[2]-r*.62];
    line(out,points.map(up),r*.5,chromeTop,0,()=>[0,0,1],spacing*1.2);
    line(out,points.map(down),r*.42,chromeLow,0,()=>[0,0,-1],spacing*1.6);
  }
}
// A surface of revolution about the axis from A to B, radius(t) along it. `arc` limits the
// turn (0 to 1 of a full one), `turn` starts it elsewhere.
function revolve(out,A,B,radius,step,colour,{arc=1,turn=0,crisp=false,face=null,...more}={}){
  const axis=unit(sub(B,A)),side=Math.abs(axis[2])<.9?[0,0,1]:[1,0,0],e1=unit(cross(side,axis)),e2=cross(axis,e1);
  patch(out,(u,v)=>{
    const a=TAU*(turn+arc*u),r=radius(v),c=lerp3(A,B,v);
    return add(c,add(scale(e1,r*Math.cos(a)),scale(e2,r*Math.sin(a))));
  },step,colour,{...more,crisp,face:face??(p=>{const d=sub(p,A);return sub(d,scale(axis,dot(d,axis)))})});
}
// A flat round face at `centre`, looking along `normal`.
function roundFace(out,centre,normal,r,step,colour){
  const n=unit(normal),side=Math.abs(n[2])<.9?[0,0,1]:[1,0,0],e1=unit(cross(side,n)),e2=cross(n,e1);
  patch(out,(u,v)=>{const a=TAU*u,q=r*Math.sqrt(v);return add(centre,add(scale(e1,q*Math.cos(a)),scale(e2,q*Math.sin(a))))},
    step,colour,{crisp:false,face:n,thick:.002});
}
// A box of flat splats between two corners; colour(p,n,axis,high).
function box(out,lo,hi,step,colour){
  for(const [a,b,c] of [[0,1,2],[1,2,0],[2,0,1]])for(const at of [lo[c],hi[c]]){
    const n=[0,0,0];n[c]=at===hi[c]?1:-1;
    patch(out,(u,v)=>{const p=[0,0,0];p[a]=mix(lo[a],hi[a],u);p[b]=mix(lo[b],hi[b],v);p[c]=at;return p},step,
      (p,nn)=>colour(p,n,c,at===hi[c]),{crisp:false,thick:.0025,face:n});
  }
}

// Capitals for the name, drawn with a round brush: runs of points in a box one unit high
// (x to the right, z up), and each letter's width with its share of the gap.
const arc=(cx,cz,rx,rz,from,to,n=8)=>Array.from({length:n+1},(_,k)=>{const a=(from+(to-from)*k/n)*Math.PI/180;return [cx+rx*Math.cos(a),cz+rz*Math.sin(a)]});
const letters={
  S:{w:.80,runs:[[...arc(.34,.75,.25,.25,35,270,9),...arc(.34,.25,.27,.25,90,-145,9)]]},
  I:{w:.44,runs:[[[.2,0],[.2,1]],[[.08,0],[.32,0]],[[.08,1],[.32,1]]]},
  E:{w:.76,runs:[[[.60,1],[.10,1],[.10,0],[.62,0]],[[.10,.52],[.50,.52]]]},
  R:{w:.82,runs:[[[.10,0],[.10,1],[.38,1],...arc(.38,.76,.24,.24,90,-90,7),[.10,.52]],[[.36,.52],[.66,0]]]},
  A:{w:.84,runs:[[[.04,0],[.36,1],[.68,0]],[[.16,.36],[.56,.36]]]},
  O:{w:.88,runs:[arc(.38,.5,.31,.5,0,360,18)]},
  J:{w:.70,runs:[[[.50,1],[.50,.24],...arc(.29,.24,.21,.24,0,-170,7)],[[.34,1],[.62,1]]]},
  P:{w:.78,runs:[[[.10,0],[.10,1],[.38,1],...arc(.38,.75,.24,.25,90,-90,7),[.10,.50]]]},
  U:{w:.86,runs:[[[.10,1],[.10,.30],...arc(.38,.30,.28,.30,180,360,8),[.66,1]]]},
  T:{w:.76,runs:[[[.36,0],[.36,1]],[[.04,1],[.68,1]]]},
  L:{w:.72,runs:[[[.10,1],[.10,0],[.60,0]]]},
  ' ':{w:.42,runs:[]}};
export const boatName='SIERRA ROJA',boatPort='PUERTO SOL';

// ---- the boat ----------------------------------------------------------------------
// `step` is the spacing of the splats on the broad surfaces; fine parts scale with it.
export function buildBoat(step=.021){return finishSteps(boatSteps(step))}
function* boatSteps(step){
  const out=makeCollector(),sides=[-1,1],f=step/.021;
  const outboard=side=>p=>[side,0,.15];

  // ---- hull: topsides, bottom, transom.
  out.kind='hull';
  // The paint is one skin: every colour has its own rows of splats, and where two colours
  // meet, both end in a narrow row. Nothing is drawn on top of anything (the renderer mixes
  // what lies in one plane, so a line laid on the paint would come out torn).
  const roundel={y:.15,z:.700,r:.200,ring:.030};
  const fromRoundel=p=>Math.hypot(p[1]-roundel.y,p[2]-roundel.z);
  // Heights of the edges of the paint at a station: the boot stripe rises to the stem.
  const rise=y=>.09*smooth(1.5,3.0,y);
  const boot0=y=>WL+.035+rise(y),boot1=y=>WL+.100+rise(y);
  const pin0=y=>sheer(y)-.130,pin1=y=>sheer(y)-.116,coach0=y=>sheer(y)-.104,coach1=y=>sheer(y)-.078,top=y=>sheer(y)-.012;
  const skin=(side,y,z)=>[side*halfWidth(y,z),y,z];
  // The transom leans aft (its foot 11 cm ahead of its head) and is crowned in plan, so
  // its corners stand back; skin and deck end at it.
  const tr=(z,x=0)=>L.stern+.17*Math.max(0,sheer(L.stern)-z)+.06*(x/beam(L.stern))**2;
  const bands=[[L.stern,1.2],[1.2,2.05],[2.05,2.55],[2.55,2.85],[2.85,2.968]];
  // One colour of the skin between two heights, from the stern to the stem; it is laid in
  // two parts, below the chine and above it, so the knuckle stays a knuckle.
  const zone=function*(lo,hi,paint,{across=1,sizeV=1.45,fine=1}={}){
    for(const side of sides)for(const [y0,y1] of bands)for(const below of [true,false]){
      if(due())yield;
      const range=y=>{
        const c=chineZ(y),a=clamp(lo(y),keelZ(y),sheer(y)),b=clamp(hi(y),keelZ(y),sheer(y));
        return below?[Math.min(a,c),Math.min(b,c)]:[Math.max(a,c),Math.max(b,c)];
      };
      const [m0,m1]=range((y0+y1)/2),[e0,e1]=range(y0),[f0,f1]=range(y1);
      if(m1-m0<1e-4&&e1-e0<1e-4&&f1-f0<1e-4)continue;
      // Under water the bottom is seen little: coarser aft, finer at the forefoot that lifts on the plane.
      // (At the stem the splats are small, so that none reaches out past it into the air.)
      const atStem=y1>2.9,coarse=(below?(y0<1?2.0:y0<2?1.5:1.1):(y0>2?.8:1)*fine)*(atStem?.62:1);
      patch(out,(u,v)=>{const y=mix(y0,y1,u),[a,b]=range(y);return skin(side,y,mix(a,b,v))},atStem?Math.min(step*coarse,(y1-y0)/5):step*coarse,
        (p,n)=>p[1]<tr(p[2],p[0])?null:paint(p,n,side),{face:below?(()=>[side*.2,0,-1]):outboard(side),crisp:true,across:below?1:across,sizeV:below?1.4:sizeV,size:atStem?1.05:1.45,bricks:true,cap:atStem?.032:9});
    }
  };
  const water=[.30,.50,.55],skyline=[.98,.86,.74];
  (yield* zone(keelZ,boot0,(p,n,side)=>[scaleC(antifoul,p[2]<chineZ(p[1])?.62+.3*Math.max(0,n[0]*side):.85+.3*Math.max(0,n[2]+.4)),0]));
  (yield* zone(boot0,boot1,(p,n)=>[coat(white,n,.98),12],{across:.6}));
  // The orange topsides: five strakes, each a shade of its own, a hairline of shadow in
  // every seam. The lacquer mirrors the water low down, the sky high up, and the far shore
  // as a pale line between them.
  const strakes=5,seam=.0045;
  const lacquer=(p,n,k)=>{
    const y=p[1],h=clamp((p[2]-boot1(y))/Math.max(.05,pin0(y)-boot1(y)),0,1);
    let c=scaleC(orange,(.975+.05*hash(k,9))*(1+.13*smooth(.55,1,h)));
    c=mixC(c,water,.22*smooth(.42,0,h));
    c=mixC(c,skyline,.16*Math.exp(-(((h-.5)/.045)**2)));
    return coat(c,n);
  };
  for(let k=0;k<strakes;k++){if(due())yield;
    const lo=y=>mix(boot1(y),pin0(y),k/strakes)+(k?seam:0),hi=y=>mix(boot1(y),pin0(y),(k+1)/strakes);
    (yield* zone(lo,hi,(p,n)=>fromRoundel(p)<roundel.r+roundel.ring?null:[lacquer(p,n,k),12]));
    if(k)(yield* zone(y=>mix(boot1(y),pin0(y),k/strakes),lo,(p,n)=>fromRoundel(p)<roundel.r+roundel.ring?null:[scaleC(orange,.52),12],{sizeV:.7}));
  }
  // Two white coach lines under the sheer, the paint between and above them.
  const high=(p,n)=>[coat(scaleC(orange,1.12),n),12],line0=(p,n)=>[coat(white,n,.97),12];
  (yield* zone(pin0,pin1,line0,{sizeV:.7}));
  (yield* zone(pin1,coach0,high,{sizeV:.7}));
  (yield* zone(coach0,coach1,line0,{across:.6,sizeV:.8}));
  (yield* zone(coach1,top,high,{across:.7}));
  // The chine: a narrow light edge where the bottom turns up into the side.
  for(const side of sides){if(due())yield;
    const chine=[];
    for(let k=0;k<=90;k++){if(due())yield;const y=mix(L.stern,2.3,k/90);if(chineZ(y)<boot0(y)-.012)chine.push([side*(chineX(y)+.003),y,chineZ(y)])}
    line(out,chine,.006,scaleC(antifoul,1.45),0,()=>[side*.7,0,-.7],.024*f);
  }
  // The roundel with the rally car's 7, where the door carried it: a ring of the paint
  // round it, the disc, and the two strokes of the numeral, each with rows of its own.
  const disc=rgb('f4f1e8'),ink=rgb('1a1a1a');
  for(const side of sides){if(due())yield;
    out.kind='roundel'+side;
    const on=(h,v)=>skin(side,roundel.y+side*h,roundel.z+v);
    const bar=[[-.086,.090],[.092,.090]],slant=[[.074,.100],[-.036,-.112]],half=.025;
    // Distance of a point of the disc from a stroke with square ends (negative inside).
    const outside=(h,v,[[ax,ay],[bx,by]])=>{
      const l=Math.hypot(bx-ax,by-ay),dx=(bx-ax)/l,dy=(by-ay)/l,along=(h-ax)*dx+(v-ay)*dy,across=(v-ay)*dx-(h-ax)*dy;
      return Math.max(Math.abs(along-l/2)-l/2,Math.abs(across)-half);
    };
    const polar=(r0,r1)=>(u,v)=>{const r=Math.sqrt(mix(r0*r0,r1*r1,v)),a=TAU*u;return on(r*Math.cos(a),r*Math.sin(a))};
    patch(out,polar(roundel.r,roundel.r+roundel.ring),.012,(p,n)=>{
      const y=p[1],k=Math.floor(clamp((p[2]-boot1(y))/(pin0(y)-boot1(y)),0,.999)*strakes);
      return [lacquer(p,n,k),12];
    },{face:outboard(side),crisp:true,size:1.45,bricks:true});
    patch(out,polar(.035,roundel.r),.0105,(p,n)=>{
      const h=side*(p[1]-roundel.y),v=p[2]-roundel.z;
      return Math.min(outside(h,v,bar),outside(h,v,slant))<.003?null:[coat(disc,[side,0,.4],.97),12];
    },{face:outboard(side),crisp:true,size:1.45,bricks:true});
    patch(out,(u,v)=>on(.07*(u-.5),.07*(v-.5)),.0105,(p,n)=>{
      const h=side*(p[1]-roundel.y),v=p[2]-roundel.z;
      return Math.min(outside(h,v,bar),outside(h,v,slant))<.003?null:[coat(disc,[side,0,.4],.97),12];
    },{face:outboard(side),crisp:false,size:1.45});
    for(const [a,b] of [bar,slant]){if(due())yield;
      const d=unit([b[0]-a[0],b[1]-a[1],0]),nx=-d[1]*half,ny=d[0]*half;
      patch(out,(u,v)=>on(mix(a[0],b[0],u)+nx*(2*v-1),mix(a[1],b[1],u)+ny*(2*v-1)),.0085,()=>[ink,0],{face:outboard(side),crisp:true,size:1.4,bricks:true});
    }
  }
  out.kind='hull';
  // Transom: varnished mahogany boards over the antifouling.
  {
    const w=z=>halfWidth(L.stern+.06,Math.min(z,sheer(L.stern)));
    // The painted name: capitals drawn with a round brush, the wood left out under them.
    const strokes=[];
    for(const [text,z0,high,half] of [[boatName,.722,.105,.0085],[boatPort,.628,.046,.0042]]){if(due())yield;
      let wide=0;
      for(const ch of text){if(due())yield;wide+=letters[ch].w;}
      let x=-wide*high/2;
      for(const ch of text){if(due())yield;
        for(const run of letters[ch].runs){if(due())yield;for(let k=0;k+1<run.length;k++)
          strokes.push([x+run[k][0]*high,z0+run[k][1]*high,x+run[k+1][0]*high,z0+run[k+1][1]*high,half]);}
        x+=letters[ch].w*high;
      }
    }
    const lettered=(x,z)=>{
      for(const [ax,az,bx,bz,half] of strokes){
        if(Math.abs(x-(ax+bx)/2)>.12||Math.abs(z-(az+bz)/2)>.12)continue;
        const dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1),0,1);
        if(Math.hypot(x-ax-t*dx,z-az-t*dz)<half+.0035)return true;
      }
      return false;
    };
    patch(out,(u,v)=>{
      const z=mix(keelZ(L.stern),sheer(L.stern)+crown(L.stern),v),x=mix(-w(z),w(z),u),zz=Math.min(z,deckZ(x,L.stern));
      return [x,tr(zz,x),zz];
    },step*.8,(p,n)=>{
      if(p[2]<boot0(L.stern))return [scaleC(antifoul,.7),0];
      if(p[2]<boot1(L.stern))return [coat(white,[0,-1,.2],.98),12];
      if(lettered(p[0],p[2]))return null;
      const board=Math.floor((p[2]-boot1(L.stern))/.13);
      return [wood(mahogany,40+board,p[0],p[2]),12];
    },{face:[0,-1,0],bricks:true,size:1.4});
    out.kind='tail';
    for(const [ax,az,bx,bz,half] of strokes)
      {if(due())yield;line(out,[[ax,tr(az,ax)-.002,az],[bx,tr(bz,bx)-.002,bz]],half,rgb('d9b45a'),0,()=>[0,-1,.17],.007);}
    // Two exhaust tips above the waterline.
    for(const x of [-.52,.52]){if(due())yield;
      const c=[x,tr(.475,x)-.012,.475];
      revolve(out,add(c,[0,.05,0]),add(c,[0,-.03,0]),()=>.034,.009*f,(p,n)=>[chromed(n),0]);
      roundFace(out,add(c,[0,-.012,0]),[0,-1,0],.029,.009*f,()=>[rgb('060607'),0]);
    }
  }

  // ---- the rub rail round the sheer: black rubber with a bright steel strip.
  out.kind='hull';
  for(const side of sides){if(due())yield;
    const rail=[];
    for(let k=0;k<=150;k++){if(due())yield;const y=mix(tr(sheer(L.stern)-.012,beam(L.stern)),L.bow-.004,k/150);rail.push([side*(beam(y)+.012),y,sheer(y)-.012])}
    tube(out,rail,.017,rubber,.016*f);
    line(out,rail.map(p=>[p[0]+side*.016,p[1],p[2]+.002]),.0045,chromeTop,0,()=>[side,0,.2],.02*f);
  }
  {
    const z=sheer(L.stern)-.012,wide=beam(L.stern),rail=[];
    for(let k=0;k<=14;k++){if(due())yield;const x=mix(-wide,wide,k/14);rail.push([x,tr(z,x)-.012,z])}
    tube(out,rail,.017,rubber,.016*f);
  }

  // ---- deck: mahogany planks with pale seams, a darker covering board that follows the
  // sheer round the bow, and the white rally stripe (one broad band, a fine line each side)
  // down the middle, which ends in a point short of the stem. Every colour has its own rows.
  const plankW=.078,stripeHalf=.125,pinIn=.165,pinOut=.181,board=.085,seamW=.0055;
  {
    const taper=y=>smooth(2.72,2.25,y);
    const strip=(xa,xb,colour,kind,opts={})=>{
      for(const [y0,y1] of [[L.stern,C.aft],[C.aft,C.fore],[C.fore,2.05],[2.05,2.55],[2.55,2.85],[2.85,2.995]]){
        const at=y=>{const b=beam(y)-.004;return [clamp(xa(y),-b,b),clamp(xb(y),-b,b)]};
        if([y0,(y0+y1)/2,y1].every(y=>{const [a,b]=at(y);return b-a<1e-4}))continue;
        out.kind=kind;
        patch(out,(u,v)=>{const y=mix(y0,y1,u),[a,b]=at(y),x=mix(a,b,v);return [x,y,deckZ(x,y)]},step*(y0>2?.85:1),
          (p,n)=>inCockpit(p[0],p[1])>-.004||p[1]<tr(p[2],p[0])?null:colour(p,n),{face:[0,0,1],bricks:true,size:1.4,sizeV:1.4,...opts});
      }
    };
    const paint=(p,n)=>[coat(white,n,.8),12],edge=y=>beam(y)-board;
    strip(y=>-stripeHalf*taper(y),y=>stripeHalf*taper(y),paint,'stripe',{across:.7});
    for(const side of sides){if(due())yield;
      const span=(a,b)=>side>0?[a,b]:[y=>-b(y),y=>-a(y)];
      const inner=y=>Math.min(pinOut,edge(y));
      strip(...span(y=>stripeHalf*taper(y),y=>Math.min(pinIn*taper(y),edge(y))),(p,n)=>[wood(mahogany,side,p[1],p[0]),12],'stripe',{sizeV:1.1});
      strip(...span(y=>Math.min(pinIn*taper(y),edge(y)),y=>Math.min(pinOut*taper(y),edge(y))),paint,'stripe',{sizeV:.8});
      strip(...span(y=>Math.min(pinOut*taper(y),edge(y)),inner),(p,n)=>[wood(mahogany,2*side,p[1],p[0]),12],'deck');
      for(let k=0;pinOut+k*plankW<.93;k++){if(due())yield;
        const x0=pinOut+k*plankW;
        strip(...span(y=>Math.min(x0,edge(y)),y=>Math.min(x0+seamW,edge(y))),()=>[holly,12],'deck',{sizeV:.8});
        strip(...span(y=>Math.min(x0+seamW,edge(y)),y=>Math.min(x0+plankW,edge(y))),(p,n)=>[wood(mahogany,side*(k+3),p[1],p[0]),12],'deck',{across:.8});
      }
      // The covering board, a dark seam along its inner edge.
      strip(...span(y=>Math.max(0,edge(y)),y=>Math.max(0,edge(y))+.005),()=>[scaleC(mahoganyDark,.5),12],'deck',{sizeV:.8});
      strip(...span(y=>Math.max(0,edge(y))+.005,y=>beam(y)),(p,n)=>[wood(mahoganyDark,90+side,p[1],beam(p[1])-Math.abs(p[0])),12],'deck',{across:.8});
    }
    out.kind='deck';
  }

  // ---- cockpit: sole, lined sides, the dash, the bulkhead behind the bench.
  out.kind='cockpit';
  const sole=L.sole,ch=C.half-.012;
  for(let k=0;-ch+k*.066<ch;k++){if(due())yield;
    const x0=-ch+k*.066,x1=Math.min(ch,x0+.059),x2=Math.min(ch,x0+.066);
    patch(out,(u,v)=>[mix(x0,x1,v),mix(C.aft+.01,C.fore-.01,u),sole],step*1.5,(p)=>
      [scaleC(rgb('a9793f'),1.12*(.90+.16*hash(k,9))*(.96+.07*hash(Math.floor(p[1]*40),k))),0],{face:[0,0,1],across:.5,bricks:true});
    if(x2>x1)patch(out,(u,v)=>[mix(x1,x2,v),mix(C.aft+.01,C.fore-.01,u),sole],step*1.5,()=>[rgb('e3d3a6'),0],{face:[0,0,1],sizeV:.8});
  }
  const lining=(p,n,v)=>v>.9?[wood(mahogany,70,p[1],p[2]),12]:[scaleC(cream,(.80+.14*v)*(.96+.06*Math.cos(p[1]*TAU/.09+p[0]*TAU/.09))),0];
  for(const side of sides)
    {if(due())yield;patch(out,(u,v)=>{const y=mix(C.aft+.02,C.fore-.02,u);return [side*(ch+.002),y,mix(sole,deckZ(C.half,y)+.012,v)]},step*1.25,
      (p,n,u,v)=>lining(p,n,v),{face:[-side,0,0]});}
  // Behind the bench.
  patch(out,(u,v)=>{const x=mix(-ch,ch,u);return [x,C.aft+.012,mix(sole,deckZ(x,C.aft)+.012,v)]},step*1.4,(p,n,u,v)=>lining(p,n,v),{face:[0,1,0]});
  // The dash: a dark footwell under a mahogany fascia that leans towards the helmsman.
  const dashZ=.87,dashPoint=(x,v)=>[x,C.fore-.012-.05*v,mix(dashZ,deckZ(x,C.fore)+.008,v)];
  patch(out,(u,v)=>[mix(-ch,ch,u),C.fore-.012,mix(sole,dashZ,v)],step*1.8,(p,n,u,v)=>[scaleC(rgb('26282b'),.7+.4*v),0],{face:[0,-1,0],crisp:false});
  const gauges=[[-.515,.50,.052],[-.265,.50,.052],[-.06,.56,.030],[.03,.56,.030],[.12,.56,.030]];
  const gaugeAt=(x,v)=>gauges.find(([gx,gv,r])=>Math.hypot(x-gx,(v-gv)*.2)<r+.004);
  patch(out,(u,v)=>dashPoint(mix(-ch,ch,u),v),step*.85,(p,n,u,v)=>gaugeAt(p[0],v)?null:[wood(mahogany,60,p[0],p[2]),12],{face:[0,-1,.2]});
  // The shelf under the screen, on top of the fascia.
  patch(out,(u,v)=>{const x=mix(-ch,ch,u);return [x,mix(C.fore-.065,C.fore+.0,v),deckZ(x,C.fore)+.010]},step,(p)=>[wood(mahoganyDark,61,p[0],p[1]),12],{face:[0,0,1]});
  out.kind='helm';
  const dashNormal=unit([0,-1,.25]);
  for(const [gx,gv,r] of gauges){if(due())yield;
    const c=add(dashPoint(gx,gv),scale(dashNormal,.004));
    roundFace(out,c,dashNormal,r,.0065*f,(p,n,u,v)=>{
      // A pale dial with dark ticks round its rim and a red needle.
      const a=TAU*u,tick=v>.62&&v<.9&&Math.abs(((a*8/TAU)%1)-.5)>.38;
      const needle=v<.7&&Math.abs(Math.atan2(Math.sin(a-2.2-gx*3),Math.cos(a-2.2-gx*3)))<.10/Math.max(.2,Math.sqrt(v));
      return [needle?rgb('c2271b'):tick?rgb('1a1a1b'):scaleC(rgb('ece6d4'),.9+.1*v),0];
    });
    const ring=[];
    for(let k=0;k<=40;k++){if(due())yield;const a=TAU*k/40;ring.push(add(dashPoint(gx+r*Math.cos(a),gv+r*Math.sin(a)/.2),scale(dashNormal,.006)))}
    line(out,ring,.0045,chromeLight,0,()=>dashNormal,.008*f);
  }
  // The steering wheel on its column: a dark wooden rim, three bright spokes, a chrome hub.
  let helm=null;
  {
    const hub=[-.39,.385,1.035],foot=dashPoint(-.39,.42),axis=unit(sub(hub,foot));
    const e1=[1,0,0],e2=cross(axis,e1),R=.178;
    tube(out,[add(foot,scale(axis,.0)),hub],.016,chrome,.012*f);
    for(let k=0;k<64;k++){if(due())yield;
      const a=TAU*k/64,p=add(hub,add(scale(e1,R*Math.cos(a)),scale(e2,R*Math.sin(a))));
      const t=add(scale(e1,-Math.sin(a)),scale(e2,Math.cos(a)));
      out.bead(p,t,R*TAU/64*.8,.016,scaleC(rgb('5a3418'),.85+.75*Math.max(0,Math.sin(a))),12);
    }
    for(const a of [Math.PI/2,Math.PI*7/6,Math.PI*11/6]){if(due())yield;
      const tip=add(hub,add(scale(e1,(R-.012)*Math.cos(a)),scale(e2,(R-.012)*Math.sin(a))));
      tube(out,[add(hub,scale(axis,.004)),add(tip,scale(axis,.004))],.0065,chrome,.011*f);
    }
    roundFace(out,add(hub,scale(axis,.012)),axis,.030,.008*f,(p,n,u,v)=>[v<.3?chromeBand:chromeBody,0]);
    helm={hub,axis,e1,e2:e2[2]<0?scale(e2,-1):e2,R};
    // The throttle: a chrome lever with a black ball on a small quadrant beside the wheel.
    const q=dashPoint(-.105,.30);
    box(out,[q[0]-.03,q[1]-.05,q[2]-.03],[q[0]+.03,q[1]+.005,q[2]+.03],.012*f,(p,n,c,hi)=>[scaleC(chromeBody,c===2&&hi?1.3:.8),0]);
    tube(out,[[q[0],q[1]-.03,q[2]+.02],[q[0],q[1]-.075,q[2]+.115]],.006,chrome,.011*f);
    out.bead([q[0],q[1]-.079,q[2]+.125],[0,0,1],.016,.016,rgb('161617'));
  }

  // ---- seats: two bucket seats and a bench, cream with an orange panel down the middle
  // of each, sewn in rolls.
  out.kind='seat';
  // A seat from x0 to x1: the cushion reaches from `back` forward to `front`, its top at
  // `top`; the squab leans back from the cushion up to `high`.
  function seat(x0,x1,back,front,top,high,lean=.11){
    const xm=(x0+x1)/2,wide=x1-x0,third=wide*.19,piping=.009;
    const hide=rgb('efe6d2'),panel=rgb('d8571a');
    // Across the seat: cream, a line of white piping, the orange panel, piping, cream.
    const lanes=[[x0,xm-third-piping,hide],[xm-third-piping,xm-third,white],[xm-third,xm+third,panel],[xm+third,xm+third+piping,white],[xm+third+piping,x1,hide]];
    const round=.035,thick=.085,at=(v,depth)=>[back+.02-lean*v+depth,mix(top-.02,high,v)];
    for(const [a,b,c] of lanes){
      const thin=b-a<.02,opts={across:thin?1:.9,sizeV:thin?.8:1.25,bricks:!thin};
      const cloth=(roll,light)=>scaleC(c,light*(thin?1:.93+.07*Math.cos(roll*TAU/.112)));
      // Cushion: top with a rounded front edge, then the front.
      patch(out,(u,v)=>{
        const y=mix(back,front,u),drop=u>.88?round*(1-Math.sqrt(Math.max(0,1-((u-.88)/.12)**2))):0,x=mix(a,b,v),w=(x-x0)/wide;
        return [x,y,top-drop-.012*Math.cos(Math.PI*(w-.5))**8+.012];
      },step*1.1,(p,n)=>[cloth(p[0]-xm,.96),0],{face:[0,0,1],...opts});
      patch(out,(u,v)=>[mix(a,b,v),front,mix(sole+.02,top-round,u)],step*1.3,(p,n,u)=>[cloth(p[0]-xm,.70+.12*u),0],{face:[0,1,0],...opts});
      // Squab: front face, the roll over its top, and its back.
      patch(out,(u,v)=>{const [y,z]=at(u,thick),x=mix(a,b,v),w=(x-x0)/wide;return [x,y+.012*Math.cos(Math.PI*(w-.5))**6-.012,z]},step*1.05,
        (p,n,u)=>[cloth(p[2]-top,.92+.06*u),0],{face:[0,1,.2],...opts});
      patch(out,(u,v)=>{const t=Math.PI*u,[y,z]=at(1,thick/2);return [mix(a,b,v),y+thick/2*Math.cos(t),z+thick/2*Math.sin(t)*.8]},step*.95,
        (p,n,u)=>[cloth(0,1.02-.1*u),0],{face:[0,0,1],...opts});
      patch(out,(u,v)=>{const [y,z]=at(u,0);return [mix(a,b,v),y,z]},step*1.1,(p,n,u)=>[cloth(0,.80+.12*u),0],{face:[0,-1,-.1],...opts});
    }
    // The base is closed all round; the squab has sides.
    patch(out,(u,v)=>[mix(x0,x1,u),back,mix(sole+.02,top-.02,v)],step*1.4,(p,n,u,v)=>[scaleC(hide,.62+.12*v),0],{face:[0,-1,0]});
    for(const [x,s] of [[x0,-1],[x1,1]]){
      patch(out,(u,v)=>[x,mix(back,front,u),mix(sole+.02,top,v)],step*1.4,(p,n,u,v)=>[scaleC(hide,.66+.14*v),0],{face:[s,0,0]});
      patch(out,(u,v)=>{const [y,z]=at(v,thick*u);return [x,y,z]},step*1.3,(p,n,u,v)=>[scaleC(hide,.70+.14*v),0],{face:[s,0,0]});
    }
  }
  seat(-.67,-.11,-.50,.02,.84,1.135);seat(.11,.67,-.50,.02,.84,1.135);
  seat(-.74,.74,-1.385,-.86,.82,1.115,.03);

  // ---- crew: the helmsman with both hands on the wheel, and a passenger beside him.
  out.kind='crew';
  {
    const skin=rgb('c79a7a'),jacket=rgb('5a7696'),shirt=rgb('e8e2d4'),khaki=rgb('8f7d5d'),denim=rgb('3a4a62'),shoe=rgb('2b231e'),shades=rgb('141518');
    // Baked light: the sky from above, a little from ahead.
    const lit=(c,n,low=.60)=>scaleC(c,low+.32*Math.max(0,n[2])+.10*Math.max(0,n[1])+.05*n[0]);
    const g=.017*f;
    // A limb from A to B, round at both ends. Round the limb the splats are narrow (a flat
    // splat reaches past the outline of a thin limb by the square of its width), along it long.
    const limb=(A,B,ra,rb,c,open=false)=>{
      // (open: no round end at A, which then lies inside another part.)
      const axis=unit(sub(B,A)),paint=(p,n)=>[lit(c,n),0];
      revolve(out,A,B,v=>mix(ra,rb,v),g*.7,paint,{size:.78,sizeV:1.3});
      // The round ends are made of small splats: a flat splat on a small ball must be
      // small, or it stands out of it as a tuft.
      const end=(P,r,way)=>revolve(out,P,add(P,scale(axis,way*r)),v=>Math.sqrt(Math.max(1e-5,r*r*(1-v*v))),g*.6,paint,{size:.9,sizeV:.9,cap:.012});
      if(!open)end(A,ra,-1);
      end(B,rb,1);
    };
    const ball=(centre,r,c)=>patch(out,(u,v)=>{const a=TAU*u,b=Math.PI*(v-.5);
      return [centre[0]+r[0]*Math.cos(b)*Math.cos(a),centre[1]+r[1]*Math.cos(b)*Math.sin(a),centre[2]+r[2]*Math.sin(b)]},g*.8,
      (p,n)=>{const got=c(p,n);return got&&[got,0]},{crisp:false,face:p=>sub(p,centre)});
    // A figure sits upright in its seat, the back a little against the seat back; it is a
    // part of the boat's form and does not move by itself. The helmsman wears a light blue
    // jacket and a white cap, so that he reads as a man sitting upright from astern and from
    // above too, where a dark jacket and cap made one dark shape with his arms and the dash.
    // Every part is one skin: the renderer mixes what lies within a few centimetres of the
    // surface in front, so nothing lies under anything (the neck ends where the collar and
    // the skull begin, the face is left out under the glasses).
    const person=(x0,atHelm)=>{
      const hip=[x0,-.27,.905],chest=[x0,-.375,1.335],head=[x0,-.345,1.545];
      const top=atHelm?jacket:shirt,legs=atHelm?khaki:denim,hair=atHelm?rgb('35271d'):rgb('7a5c3c');
      // Trunk and shoulders: one skin from the hips over the round of the shoulders to the neck.
      patch(out,(u,v)=>{
        const a=TAU*u;
        if(v<.8){
          const t=v/.8,c=lerp3(hip,chest,t);
          return [c[0]+mix(.165,.200,smooth(0,.7,t))*Math.cos(a),c[1]+mix(.118,.105,t)*Math.sin(a),c[2]];
        }
        const w=(v-.8)/.2,k=Math.cos(w*Math.PI/2);
        return [x0+mix(.064,.200,k)*Math.cos(a),chest[1]+.008*w+mix(.062,.105,k)*Math.sin(a),chest[2]+.058*Math.sin(w*Math.PI/2)];
      },g*.82,(p,n)=>[lit(top,n),0],
      {face:p=>[p[0]-x0,p[1]-mix(hip[1],chest[1],clamp((p[2]-hip[2])/(chest[2]-hip[2]),0,1)),.25+5*Math.max(0,p[2]-chest[2])],crisp:false,size:.8,sizeV:1.3});
      // The neck: its foot is the collar, standing up from the shoulders; above it skin
      // (the passenger's hair falls over the nape), up to where the skull begins.
      const neck0=[x0,chest[1]+.008,chest[2]+.052],neck1=[x0,chest[1]+.024,head[2]-.094];
      revolve(out,neck0,neck1,v=>mix(.064,.045,smooth(0,.42,v)),g*.6,(p,n,u,v)=>
        [lit(v<.36?scaleC(top,atHelm?.84:.93):!atHelm&&n[1]<-.1?hair:skin,n,.7),0],{size:.85,sizeV:1.2});
      // Head: the face looks ahead; hair over the crown and all of the back; the helmsman
      // wears a white cap with a dark band and peak. Under the glasses and inside the neck
      // the skull is left out.
      const capWhite=rgb('eeeae0'),eyes=head[2]+.022;
      ball(head,[.084,.100,.112],(p,n)=>{
        if(p[2]<head[2]-.094)return null;
        if(n[1]>.42&&Math.abs(p[2]-eyes)<.017)return null;
        if(atHelm&&n[2]>.24)return n[2]<.34?lit(navy,n,.7):lit(capWhite,n,.76);
        return lit(n[2]>.38-.55*n[1]||n[1]<-.15?hair:skin,n,.72);
      });
      if(atHelm)patch(out,(u,v)=>{const w=.078*(1-.35*v*v);return [x0+w*(2*u-1),head[1]+.075+.105*v,head[2]+.045-.02*v]},g*.8,
        (p,n,u,v)=>[scaleC(navy,.9+.3*v),0],{face:[0,0,1],crisp:false});
      // Dark glasses: a band round the front of the face from temple to temple; the nose
      // under their bridge, and its shadow on the lip.
      const round=z=>Math.sqrt(Math.max(.2,1-((z-head[2])/.112)**2));
      patch(out,(u,v)=>{const a=mix(-1.15,1.15,u),z=eyes+mix(-.021,.021,v),r=round(z);
        return [x0+(.084*r+.003)*Math.sin(a),head[1]+(.100*r+.004)*Math.cos(a),z]},g*.5,
        (p,n,u,v)=>[scaleC(shades,1+1.4*v*v),0],{face:p=>[p[0]-x0,p[1]-head[1],0],crisp:true,size:1.15});
      limb([x0,head[1]+.100,head[2]+.006],[x0,head[1]+.119,head[2]-.024],.010,.0135,skin);
      ball([x0,head[1]+.097,head[2]-.043],[.019,.006,.008],()=>scaleC(skin,.58));
      for(const side of sides){
        const sh=[x0+side*.150,chest[1],chest[2]-.004];
        let elbow,hand;
        if(atHelm&&helm){
          // Both hands on the rim, a little below its middle; the elbows hang by the body.
          const a=side<0?Math.PI*1.07:-Math.PI*.07;
          hand=add(add(helm.hub,scale(helm.axis,.02)),add(scale(helm.e1,helm.R*Math.cos(a)),scale(helm.e2,helm.R*Math.sin(a))));
          elbow=[x0+side*.262,-.170,1.045];
        }else{elbow=[x0+side*.245,-.20,1.02];hand=[x0+side*.115,.03,.985]}
        limb(sh,elbow,.054,.046,top,true);limb(elbow,hand,.044,.034,top,true);
        ball(hand,[.036,.046,.036],(p,n)=>lit(skin,n,.72));
        const knee=[x0+side*.115,.085,.94],ankle=[x0+side*.115,.31,.625];
        limb([x0+side*.085,hip[1],.918],knee,.088,.066,legs);
        limb(knee,ankle,.062,.046,legs);
        ball([x0+side*.115,.37,.595],[.046,.105,.042],(p,n)=>lit(shoe,n));
      }
    };
    person(-.39,true);person(.39,false);
  }

  // ---- windscreen: three panes in a bright frame.
  out.kind='glass';
  patch(out,(u,v)=>screenPoint(mix(-1,1,u),v),step*.78,(p,n,u,v)=>{
    const x=Math.abs(mix(-1,1,u));
    if(Math.abs(x*screen.half-screen.post)<.012)return null;
    // Clear glass with a pale band of sky across its top and one soft streak.
    const streak=Math.exp(-(((u-.36-.25*v)/.07)**2));
    return [mixC(rgb('7fa0aa'),rgb('dcebf0'),.25*v+.5*streak),13,.17];
  },{face:[0,1,.6],crisp:false,size:1.3,thick:.0025});
  out.kind='frame';
  {
    const edge=(v,lift)=>{const pts=[];for(let k=0;k<=64;k++){const q=screenPoint(mix(-1,1,k/64),v);pts.push([q[0],q[1],q[2]+lift])}return pts};
    tube(out,edge(1,.006),.010,chrome,.011*f);
    tube(out,edge(0,.008),.011,chrome,.011*f);
    for(const u of [-1,-screen.post/screen.half,screen.post/screen.half,1]){if(due())yield;tube(out,[screenPoint(u,0),screenPoint(u,1)],.009,chrome,.011*f);}
  }
  // Coaming: a rounded wooden lip round the cockpit opening.
  out.kind='deck';
  {
    const loop=[],cy=(C.aft+C.fore)/2,hy=(C.fore-C.aft)/2;
    for(let k=0;k<=160;k++){if(due())yield;
      const a=TAU*k/160,cx=Math.cos(a),sy=Math.sin(a),e=6;
      const x=(C.half+.012)*Math.sign(cx)*Math.pow(Math.abs(cx),2/e),y=cy+(hy+.012)*Math.sign(sy)*Math.pow(Math.abs(sy),2/e);
      loop.push([x,y,deckZ(x,y)+.014]);
    }
    tube(out,loop,.016,scaleC(mahogany,1.25),.015*f);
    line(out,loop.map(p=>[p[0],p[1],p[2]+.013]),.004,scaleC(holly,.95),12,()=>[0,0,1],.02*f);
  }

  // ---- engine hatch on the aft deck: its outline, hinges, a handle, louvres each side of the stripe.
  out.kind='hatch';
  {
    const hx=.60,y0=-2.36,y1=-1.56,z=(x,y)=>deckZ(x,y)+.003;
    const rect=[[-hx,y0],[hx,y0],[hx,y1],[-hx,y1],[-hx,y0]].flatMap(([x,y],i,a)=>i+1<a.length?Array.from({length:12},(_,k)=>{
      const t=k/12,q=a[i+1];return [mix(x,q[0],t),mix(y,q[1],t)]}):[[x,y]]).map(([x,y])=>[x,y,z(x,y)]);
    line(out,rect,.004,scaleC(mahoganyDark,.35),12,()=>[0,0,1],.018*f);
    for(const side of sides){if(due())yield;
      for(let k=0;k<9;k++){if(due())yield;
        const y=-2.24+k*.062;
        line(out,[[side*.335,y,z(.335,y)+.002],[side*.545,y,z(.545,y)+.002]],.011,rgb('0d0d0e'),0,()=>[0,0,1],.02*f);
        line(out,[[side*.335,y+.017,z(.335,y)+.004],[side*.545,y+.017,z(.545,y)+.004]],.004,scaleC(chrome,.9),0,()=>[0,0,1],.02*f);
      }
      // Hinges at the forward edge.
      tube(out,[[side*.40,y1-.03,z(.4,y1)+.008],[side*.40,y1+.05,z(.4,y1)+.008]],.008,chrome,.011*f);
    }
    tube(out,[[-.07,y0+.06,z(0,y0)+.02],[.07,y0+.06,z(0,y0)+.02]],.007,chrome,.011*f);
    for(const x of [-.07,.07]){if(due())yield;tube(out,[[x,y0+.06,z(0,y0)],[x,y0+.06,z(0,y0)+.02]],.006,chrome,.011*f);}
    // Fuel filler.
    roundFace(out,[.74,-2.12,deckZ(.74,-2.12)+.006],[0,0,1],.036,.008*f,(p,n,u,v)=>[v>.7?chromeDark:chromeLight,0]);
  }

  // ---- fittings.
  // A cleat: two horns on two feet.
  const cleat=(x,y,alongX=false)=>{
    const z=deckZ(x,y),d=alongX?[1,0,0]:[0,1,0],at=(t,h)=>[x+d[0]*t,y+d[1]*t,z+h];
    tube(out,[at(-.10,.033),at(-.035,.04),at(.035,.04),at(.10,.033)],.0085,chrome,.008*f);
    for(const t of [-.035,.035])tube(out,[at(t,.004),at(t,.038)],.008,chrome,.008*f);
    roundFace(out,at(0,.004),[0,0,1],.03,.01*f,()=>[chromeDark,0]);
  };
  // The stem: a chrome band down the cutwater, a chock and a cleat on the foredeck.
  out.kind='bow';
  {
    const band=[];
    for(let k=0;k<=40;k++){if(due())yield;const y=mix(2.995,2.42,k/40);band.push([0,y+.004,keelZ(y)-.002])}
    line(out,band,.019,rgb('c9ced2'),0,p=>[0,.8,-.6],.012*f);
    line(out,band.map(p=>[p[0],p[1]+.002,p[2]]),.004,chromeLight,0,p=>[0,.8,-.6],.014*f);
    cleat(0,2.56);
    patch(out,(u,v)=>{const y=mix(2.88,2.995,u),w=(beam(y)+.004)*(2*v-1);return [w,y,deckZ(w,y)+.006]},.009*f,(p,n,u,v)=>[mixC(rgb('b4bec6'),rgb('7f8a94'),Math.abs(2*v-1)),0],{face:[0,0,1],crisp:false});
    for(const side of sides){if(due())yield;tube(out,[[side*.05,2.86,deckZ(.05,2.86)+.012],[side*.11,2.80,deckZ(.11,2.8)+.02],[side*.07,2.73,deckZ(.07,2.73)+.012]],.008,chrome,.008*f);}
  }
  // Bow rail: a low steel rail from the stem back to abreast of the windscreen.
  for(const side of sides){if(due())yield;
    out.kind='lamp'+side;
    const railAt=y=>{const x=Math.max(0,beam(y)-.075);return [side*x,y,deckZ(x,y)]};
    const top=[];
    for(let k=0;k<=70;k++){if(due())yield;
      const y=mix(.92,2.9,k/70),q=railAt(y),rise=.135*smooth(.92,1.12,y);
      top.push([q[0],q[1],q[2]+rise]);
    }
    if(side>0)top.push([0,2.93,deckZ(0,2.93)+.135]);
    tube(out,top,.0105,chrome,.011*f);
    for(const y of [1.12,1.62,2.1,2.5,2.8]){if(due())yield;
      const q=railAt(y);
      tube(out,[[q[0],q[1],q[2]],[q[0],q[1],q[2]+.135]],.008,chrome,.011*f);
      roundFace(out,[q[0],q[1],q[2]+.004],[0,0,1],.02,.01*f,()=>[chromeDark,0]);
    }
    // Side light: a chrome teardrop with a coloured lens looking forward and outboard.
    const c=sideLight(side),nose=add(c,[side*.012,.06,0]),tail=add(c,[-side*.01,-.085,-.012]);
    revolve(out,tail,nose,t=>.004+.034*Math.sin(Math.PI*Math.min(1,t*1.15))**.7,.0075*f,(p,n,u,v)=>{
      const lens=v>.52&&v<.93&&n[0]*side>-.15&&n[2]>-.5;
      if(lens)return [side<0?rgb('8f2019'):rgb('1f6f40'),1];
      return [chromed(n),0];
    });
    cleat(side*(beam(-.55)-.105),-.55);
    cleat(side*(beam(-2.3)-.12),-2.3);
  }
  // Searchlight: a chrome drum on a stalk, its lens looking ahead.
  out.kind='top';
  {
    const [sx,sy]=searchAt,z0=deckZ(sx,sy),head=[boatLamp[0],boatLamp[1]-.075,boatLamp[2]];
    roundFace(out,[sx,sy,z0+.005],[0,0,1],.05,.009*f,(p,n,u,v)=>[v>.75?chromeDark:chrome,0]);
    tube(out,[[sx,sy,z0],[sx,sy,head[2]-.07]],.014,chrome,.010*f);
    for(const s of sides){if(due())yield;tube(out,[[s*.085,sy,head[2]-.075],[s*.085,sy,head[2]]],.007,chrome,.010*f);}
    tube(out,[[-.085,sy,head[2]-.075],[.085,sy,head[2]-.075]],.007,chrome,.010*f);
    revolve(out,add(head,[0,-.07,0]),add(head,[0,.07,0]),t=>.044+.022*Math.sin(Math.PI*clamp(t*1.4,0,.5)),.0075*f,
      (p,n)=>[scaleC(chromed(n),.72),0]);
    roundFace(out,add(head,[0,-.07,0]),[0,-1,0],.044,.008*f,(p,n,u,v)=>[scaleC(chrome,.6+.3*v),0]);
    roundFace(out,boatLamp,[0,1,0],.062,.006*f,(p,n,u,v)=>[scaleC(rgb('7d8d96'),.92+.16*Math.cos(v*30)+.5*Math.max(0,.25-v)),2]);
    const rim=[];
    for(let k=0;k<=48;k++){if(due())yield;const a=TAU*k/48;rim.push([boatLamp[0]+.066*Math.cos(a),boatLamp[1]+.004,boatLamp[2]+.066*Math.sin(a)])}
    line(out,rim,.006,chromeLight,0,()=>[0,1,0],.008*f);
    // Two horns beside it.
    for(const s of sides){if(due())yield;
      const a=[s*.20,1.30,deckZ(.2,1.3)+.05],b=[s*.20,1.56,deckZ(.2,1.56)+.062];
      revolve(out,a,b,t=>.011+.030*t*t,.008*f,(p,n)=>[chromed(n),0]);
      roundFace(out,b,[0,1,0],.038,.008*f,(p,n,u,v)=>[scaleC(rgb('17181a'),1+v),0]);
      tube(out,[[a[0],1.36,deckZ(.2,1.36)],[a[0],1.36,a[2]]],.007,chrome,.010*f);
    }
  }
  // Stern: a pole with the white light on top and the flag below it.
  out.kind='tail';
  {
    const base=[0,-2.47,deckZ(0,-2.47)],lean=[0,-.16,.985],top=add(base,scale(lean,.66));
    roundFace(out,[base[0],base[1],base[2]+.005],[0,0,1],.03,.009*f,()=>[chromeDark,0]);
    tube(out,[base,top],.0085,chrome,.010*f);
    revolve(out,add(top,[0,0,-.012]),add(top,[0,0,.05]),t=>.024*Math.sin(Math.PI*clamp(.12+.88*t,0,1))**.6,.006*f,
      (p,n,u,v)=>[v<.2?chromeDark:scaleC(rgb('f4f1e6'),.9+.1*n[2]),v<.2?0:2]);
    out.kind='flag';
    const hoist=add(base,scale(lean,.50)),fly=.34,drop=.21;
    patch(out,(u,v)=>{
      const wave=.028*Math.sin(u*7.5+1)*u+.012*Math.sin(u*15+v*3)*u;
      return [hoist[0]+wave,hoist[1]-.012-fly*u-.03*u*u,hoist[2]-drop*v-.07*u*u+.012*Math.sin(u*9)*u];
    },.0105*f,(p,n,u,v)=>{
      const fold=.84+.2*Math.cos(u*7.5+1);
      return [scaleC(v>.36&&v<.64?orange:white,fold),0];
    },{face:[1,0,0],crisp:false,thick:.002,size:1.3});
  }
  // Vents on the aft deck: two chrome clam shells opening aft.
  out.kind='hatch';
  for(const side of sides){if(due())yield;
    const x=side*.76,y=-1.62,z=deckZ(.76,y);
    revolve(out,[x,y+.07,z],[x,y-.07,z],t=>.012+.036*Math.sin(Math.PI*clamp(.5*t+.5,0,1))**1.2*(.4+.6*t),.008*f,
      (p,n)=>p[2]<z+.002?null:[chromed(n),0]);
    roundFace(out,[x,y-.071,z+.016],[0,-1,0],.026,.008*f,()=>[rgb('0b0b0c'),0]);
  }

  // ---- fenders: where the wheels were, hanging from the sheer on their lanyards.
  [[-1,1.27],[1,1.27],[-1,-1.27],[1,-1.27]].forEach(([side,y],n)=>{
    out.kind='wheel'+n;
    const {x,top,low,r}=fenderAt(side,y),first=out.length;
    const body=t=>r*Math.pow(Math.sin(Math.PI*clamp(.04+.92*t,0,1)),.38);
    revolve(out,[x,y,low],[x,y,top],body,.014*f,(p,n,u,v)=>{
      const cap=v<.13||v>.87,rib=Math.abs(((v*9)%1)-.5)<.07;
      return [scaleC(cap?navy:rgb('eeeadf'),(rib?.86:1)*(.74+.20*Math.max(0,n[2])+.16*Math.max(0,side*n[0]))),0];
    });
    // The shader knows the fender and its lanyard by their opacity (sports-car.js).
    for(let k=first;k<out.length;k++)out[k].opacity=fenderMark;
    const rope0=out.length,eye=[x,y,top+.012],made=[side*(beam(y)-.11),y,deckZ(beam(y)-.11,y)+.03];
    tube(out,[eye,[side*(beam(y)+.03),y,sheer(y)+.012],made],.0065,rope,.009*f);
    for(let k=rope0;k<out.length;k++)out[k].opacity=lanyardMark;
  });
  // ---- under the hull: shaft, strut, propeller and rudder (the rear wheels).
  out.kind='wheel2';
  {
    const hub=[0,-2.18,.035];
    tube(out,[[0,-1.55,keelZ(-1.55)+.01],hub],.011,bronze,.012*f);
    tube(out,[[0,-2.02,keelZ(-2.02)],[0,-2.06,.05]],.012,bronze,.012*f);
    revolve(out,add(hub,[0,.04,0]),add(hub,[0,-.06,0]),t=>.028*(1-.6*t*t),.008*f,(p,n)=>[scaleC(bronze,.7+.4*Math.max(0,n[2])),0]);
    out.kind='wheel3';
    for(let b=0;b<3;b++){if(due())yield;
      const a0=TAU*b/3+.4;
      patch(out,(u,v)=>{
        const r=.03+.085*v,a=a0+(u-.5)*(.95-.35*v);
        return [hub[0]+r*Math.cos(a),hub[1]-.01+(u-.5)*.055,hub[2]+r*Math.sin(a)];
      },.009*f,(p,n,u,v)=>[scaleC(bronze,.75+.45*u),0],{crisp:false,face:[0,-1,0]});
    }
    // Rudder.
    patch(out,(u,v)=>[0,mix(-2.34,-2.52,u)-.03*v,mix(keelZ(-2.4)+.01,-.075,v)],.012*f,(p,n,u,v)=>[scaleC(bronze,.55+.3*u),0],{face:[1,0,0]});
  }
  return out;
}

// ---- pairing with the rally car ------------------------------------------------------
// The rotation (w,x,y,z) of a splat whose axes are the unit vectors a, b and n.
function rotationOf(a,b,n){
  const m00=a[0],m10=a[1],m20=a[2],m01=b[0],m11=b[1],m21=b[2],m02=n[0],m12=n[1],m22=n[2],trace=m00+m11+m22;
  let q;
  if(trace>0){const r=Math.sqrt(1+trace)*2;q=[.25*r,(m21-m12)/r,(m02-m20)/r,(m10-m01)/r]}
  else if(m00>m11&&m00>m22){const r=Math.sqrt(1+m00-m11-m22)*2;q=[(m21-m12)/r,.25*r,(m01+m10)/r,(m02+m20)/r]}
  else if(m11>m22){const r=Math.sqrt(1+m11-m00-m22)*2;q=[(m02-m20)/r,(m01+m10)/r,.25*r,(m12+m21)/r]}
  else{const r=Math.sqrt(1+m22-m00-m11)*2;q=[(m10-m01)/r,(m02+m20)/r,(m12+m21)/r,.25*r]}
  const l=Math.hypot(...q);
  return q.map(v=>v/l);
}

// Builds the boat with a spacing that uses about `share` of `count` splats.
let lastStep=.021;
function* fittedBoat(count,share=.985){
  let step=lastStep,boat=yield* boatSteps(step);
  for(let k=0;k<7&&(boat.length>count||boat.length<(share-.02)*count);k++){
    if(due())yield;
    step*=Math.pow(boat.length/(share*count),.62);
    boat=yield* boatSteps(step);
  }
  lastStep=step;
  if(boat.length>count)throw Error(`Das Boot braucht ${boat.length} Splats, das Auto hat nur ${count}.`);
  return boat;
}

// The boat is a thin shell, and what looks away from the eye is not drawn (render.js): a
// rotation says the same with either sign, so its sign tells the shader which splats are
// seen from both sides (w < 0: glass, the flag).
function sided(q,both){
  if(both?q[0]>=0:q[0]<0)for(let k=0;k<4;k++)q[k]=-q[k];
  if(both&&q[0]>-1e-6)q[0]=-1e-6;
  return q;
}
// The records of the boat for the splats of the rally car (`base`: its records as they lie
// in the store). Returns {records, partner, count}: partner[i] is the boat splat rally
// splat i becomes (-1: none, it only shrinks away; -2: a light cone or glow), count the
// number of splats the boat shows.
//
// Car and boat are paired by their place along the length: the change is a seam that runs
// from the bow to the stern with the car on one side and the boat on the other
// (sports-car.js), and a splat that had to be in both at once would leave a hole in one.
// So a splat changes in the slab of the length it is in.
export function makeBoatTargets(car,base){return finishSteps(boatTargetSteps(car,base))}
// makeBoatTargets in steps (steps.js).
function* boatTargetSteps(car,base){
  const count=car.count,records=new Float32Array(count*formFloats),partner=new Int32Array(count).fill(-1);
  const cone=new Uint8Array(count);
  for(const part of car.parts)if(part.name==='beam'||part.name==='brakeGlow')cone.fill(1,part.first,part.first+part.count);
  const free=[];
  for(let i=0;i<count;i++)if(!cone[i])free.push(i);
  const boat=yield* fittedBoat(free.length);yield;
  // Slab by slab along the length a car splat becomes the boat splat of the same slab,
  // high ones high and low ones low. The car has more in every slab: the ones left over
  // become the boat's bow and stern, which reach beyond the car, and what the boat has more
  // of amidships. Left over are, first, the low parts of the body (under water when the car
  // wades), then every few splats of the wheels, evenly: a wheel turns, so no half of it is
  // "the low one", and it must stay whole and round until the seam cuts it.
  const slab=.04,low=-3.4,slabOf=y=>clamp(Math.floor((y-low)/slab),0,169);
  const carIn=Array.from({length:170},()=>[]),boatIn=Array.from({length:170},()=>[]);
  const carY=i=>base[i*formFloats+1],carZ=i=>base[i*formFloats+2],wheel=i=>base[i*formFloats+7]>=5;
  for(const i of free)carIn[slabOf(carY(i))].push(i);
  boat.forEach((s,j)=>boatIn[slabOf(s.p[1])].push(j));
  const spare=[],wanting=[];
  for(let k=0;k<170;k++){
    if(due())yield;
    const c=carIn[k],b=boatIn[k],n=Math.min(c.length,b.length);
    // Use all submerged bodywork, including the skirts of the flared
    // arches, before taking splats from a rotating wheel.
    const keep=i=>wheel(i)?hash(i,7):carZ(i)<WL?carZ(i)-10:2+hash(i,7);
    c.sort((p,q)=>keep(q)-keep(p));
    const kept=c.slice(0,n).sort((p,q)=>carZ(q)-carZ(p));
    b.sort((p,q)=>boat[q].p[2]-boat[p].p[2]);
    for(let m=0;m<n;m++)partner[kept[m]]=b[m];
    for(let m=n;m<c.length;m++)spare.push(c[m]);
    for(let m=n;m<b.length;m++)wanting.push(b[m]);
  }
  // The bow comes out of the wading car's nose before the seam enters the car: its splats
  // leave the car at once. It takes what is under water there, the low parts of the body.
  wanting.sort((p,q)=>boat[q].p[1]-boat[p].p[1]);
  const ahead=wanting.filter(j=>boat[j].p[1]>boatSeam.nose).length;
  const body=spare.filter(i=>!wheel(i)).sort((p,q)=>carZ(p)-carZ(q));
  const wheels=spare.filter(wheel).sort((p,q)=>hash(p,13)-hash(q,13));
  const pool=[...body,...wheels],taken=new Uint8Array(boat.length);
  for(let m=0;m<ahead;m++){partner[pool[m]]=wanting[m];taken[wanting[m]]=1}
  // A left-over splat of a wheel must not leave it before the seam is there, nor come late
  // when the boat turns back. So it becomes a part of the boat that shows after the seam has
  // passed the wheel and goes before it comes back: a place in its own stretch of the length,
  // or one in the stern between the car's tail and the end face (which slides out last and
  // in first, sports-car.js).
  const places=wanting.slice(ahead),bySlab=Array.from({length:170},()=>[]),quiet=[];
  for(const j of places){
    const y=boat[j].p[1];
    if(y<boatSeam.tail){if(y>=boatSeam.cap)quiet.push(j)}
    else bySlab[slabOf(y)].push(j);
  }
  const late=[],idle=[];
  for(const i of pool.slice(ahead)){
    if(!wheel(i)){late.push(i);continue}
    const at=slabOf(carY(i));
    let j=-1;
    // Four neighbouring slabs plus the width of the wheel splat's own
    // slab keep the longitudinal displacement within 20 cm.
    for(let d=0;d<=4&&j<0;d++)for(const k of d?[at-d,at+d]:[at]){
      const list=bySlab[k];
      if(j<0&&list&&list.length)j=list.pop();
    }
    if(j<0&&quiet.length)j=quiet.pop();
    if(j<0){idle.push(i);continue}
    partner[i]=j;taken[j]=1;
  }
  // Everything else takes what is left of the body, every few splats evenly; the wheel
  // splats that found no such place come last (the car has more splats than the boat
  // shows: those without a part in the boat are gone behind the seam and that is all).
  late.sort((p,q)=>hash(p,13)-hash(q,13));
  late.push(...idle);
  let m=0;
  for(const j of places)if(!taken[j])partner[late[m++]]=j;
  yield;
  for(let i=0;i<count;i++){
    const k=i*formFloats,b=partner[i];
    if(b>=0){
      const s=boat[b];
      records.set([...s.p,s.opacity,Math.max(s.s[0],.0015),Math.max(s.s[1],.0015),Math.max(s.s[2],.0015),1,
        ...sided(rotationOf(s.a,s.b,s.n),s.kind==='glass'||s.kind==='flag'||s.kind==='crew'),...s.c,s.material],k);
    }else if(!cone[i]){
      // No part of the boat: the splat stays where it is and is gone behind the seam.
      records.set(base.subarray(k,k+formFloats),k);
      records[k+3]=records[k+4]=records[k+5]=records[k+6]=0;records[k+7]=1;
    }
  }
  // The light cones of the headlamps start at the searchlight; the brake glow becomes the
  // glow of the side lights, red to port and green to starboard.
  for(const part of car.parts){
    if(part.name==='beam')for(let i=part.first;i<part.first+part.count;i++){
      const k=i*formFloats;
      records.set(base.subarray(k,k+formFloats),k);
      records[k]+=part.side*(.05-lampMount.x);records[k+1]+=boatLamp[1]+.02-lampMount.y;records[k+2]+=boatLamp[2]-lampMount.z;
      records[k+7]=1;partner[i]=-2;
    }else if(part.name==='brakeGlow')for(let i=part.first;i<part.first+part.count;i++){
      const p=sideLight(part.side);
      records.set([p[0]+part.side*.02,p[1]+.03,p[2],.4,.045,.045,.04,1,1,0,0,0,...(part.side<0?[1,.2,.12]:[.16,.9,.46]),4],i*formFloats);
      partner[i]=-2;
    }
  }
  return {records,partner,count:boat.length};
}

// The change runs from the bow to the stern, over the boat's whole length (it is longer
// than the car): a white-hot seam with a warm halo; a share of the splats (sparks.share)
// closes the cut as a glowing membrane while the seam is near them.
export const boatWave=morphWave({from:[0,boatSeam.bow,0],to:[0,boatSeam.stern,0],width:.12,margin:.03,wobble:.006,wobbleCell:.25,
  seam:{core:[1,.965,.88],edge:[1,.69,.376],strength:1.,width:1},sparks:{share:.08,colour:[1,.69,.376]}});

// Adds the boat to the forms of the player's car (makePlayerCar in sports-car.js), before
// the renderer is made. Returns the number of the form.
export function addBoatForm(car){return finishSteps(boatFormSteps(car))}
// addBoatForm in steps (steps.js), for the loading screen.
export function* boatFormSteps(car){
  const base=car.morph.forms[0].records,{records,partner,count}=yield* boatTargetSteps(car,base);
  return car.morph.add({name:'boat',records,partner,shown:count,wave:boatWave,lamp:boatLamp});
}
