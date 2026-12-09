// The player's car as an aeroplane: a two-seat bush plane of 10.2 m span and 7.2 m length,
// a strut-braced high-wing taildragger in the rally car's colours. Orange with the white
// stripe and its pin stripes down the spine and across the wings, the 7 in its roundel on
// the fuselage and on the wings, the registration under the left wing and on the sides.
// A flat-six under a cowling with louvres and exhaust stubs, a polished spinner and a
// two-blade propeller, a wrap-round windscreen, side windows and a skylight, the panel
// with its instruments, two sticks, two seats and the two people of the car, fabric wings
// with their rib tapes, corrugated ailerons and flaps, V struts with jury struts, a wire-
// braced tail, the car's front wheels as the main wheels, a tail wheel on a leaf spring,
// pitot tube, aerials, navigation lights, landing lights in the nose bowl and a beacon.
//
// It is no new model: every splat of the rally car gets a record here (a form of the car's
// morph set, engine/morph.js). The change is a cut that runs from the nose to the tail
// (planeChange): ahead of it stands the finished plane, behind it the car, and in the cut
// a glowing sheet closes both. The wings grow outward behind a seam of their own. The
// front wheels stay wheels and slide out to the plane's track, the headlamp beams become
// the landing lights' beams. Every splat of the plane is taken from a car splat that the
// cut has already released (makePlaneTargets: no shortfall, for the rally and the sports
// car); car splats without a part in the plane end in the cut.
//
// The plane is drawn in the car's frame as it stands on its three wheels (planeLines.rest
// is its ground angle): on the ground the car's frame is the plane's, in the air the
// flight model (plane-physics.js) turns it by that angle.
import {TAU,clamp,rgb} from './cloud.js';
import {morphWave,formFloats,pairByShares,modeStep} from './engine/morph.js';
import {wheelLayout,wheelRadius} from './wheels.js';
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
const hash=(a,b=0)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5453;return v-Math.floor(v)};
const deg=Math.PI/180;

// ---- the lines of the aeroplane ----------------------------------------------------
// Datum frame: x to the right, y forward, z up; the thrust line is level and the main
// wheels stand on z = 0 (the attitude of level flight).
const thrust=1.36,mainY=.62,track=1.08;
const tail={y:-4.60,hub:1.05,r:.105};
// Fuselage stations: y, half width, bottom, top, exponent of the section (2 round, 5 boxy).
const stations=[[1.70,.37,1.09,1.61,2.3],[1.42,.45,1.02,1.65,2.7],[.72,.53,.92,1.67,3.3],[.30,.56,.88,2.00,4.6],
  [-.60,.56,.88,2.00,4.6],[-1.45,.52,.92,1.94,4.2],[-2.40,.40,1.03,1.79,3.6],[-3.60,.23,1.17,1.63,3.0],[-4.70,.035,1.30,1.52,2.4]];
function section(y){
  let k=0;
  while(k<stations.length-2&&y<stations[k+1][0])k++;
  const a=stations[k],b=stations[k+1],t=clamp((y-a[0])/(b[0]-a[0]),0,1);
  return [mix(a[1],b[1],t),mix(a[2],b[2],t),mix(a[3],b[3],t),mix(a[4],b[4],t)];
}
const power=(v,e)=>Math.sign(v)*Math.abs(v)**e;
// A point of the skin: angle a runs from the top (0) over the right side to the bottom (pi).
function skin(y,a){
  const [w,zb,zt,n]=section(y);
  return [w*power(Math.sin(a),2/n),y,(zb+zt)/2+(zt-zb)/2*power(Math.cos(a),2/n)];
}
// The outline of a section by its length. Equal steps of the angle would crowd the splats
// into the corners of the boxy cabin and leave its flat sides to a few stretched rows.
const quarterSteps=48;
const easeIn=(t,m)=>{const a=t**m,b=(1-t)**m;return a/(a+b)};
const girths=new Map();
function girth(y){
  let g=girths.get(y);
  if(g)return g;
  const [w,zb,zt,n]=section(y),m=n/2,N=quarterSteps,L=new Float64Array(2*N+1);
  let px=0,pz=0;
  for(let k=0;k<=2*N;k++){
    const a=Math.PI/2*(k<N?easeIn(k/N,m):1+easeIn((k-N)/N,m));
    const x=w*power(Math.sin(a),2/n),z=(zt-zb)/2*power(Math.cos(a),2/n);
    if(k)L[k]=L[k-1]+Math.hypot(x-px,z-pz);
    px=x;pz=z;
  }
  if(girths.size>40000)girths.clear();
  girths.set(y,g={L,m});
  return g;
}
// A point of the skin by its share v of the girth: 0 at the top, over the right side, .5 at the bottom.
function skinEven(y,v){
  const {L,m}=girth(y),N=quarterSteps,right=v<=.5,l=(right?v:1-v)*2*L[2*N];
  let lo=0,hi=2*N;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(L[mid]<=l)lo=mid;else hi=mid}
  const k=lo+(L[hi]>L[lo]?clamp((l-L[lo])/(L[hi]-L[lo]),0,1):0);
  const a=Math.PI/2*(k<N?easeIn(k/N,m):1+easeIn(Math.min(1,(k-N)/N),m));
  return skin(y,right?a:TAU-a);
}
// The share of the girth at which a point of the skin lies (0 top, .5 bottom, either side).
function girthShare(y,x,z){
  const [w,zb,zt,n]=section(y),{L,m}=girth(y),N=quarterSteps;
  const c=clamp((z-(zb+zt)/2)/Math.max(1e-4,(zt-zb)/2),-1,1),sx=clamp(Math.abs(x)/Math.max(w,1e-4),0,1);
  const h=Math.atan2(sx**(n/2),Math.sign(c)*Math.abs(c)**(n/2))/(Math.PI/2),q=h>=1?1:0,f=clamp(h-q,0,1);
  const a=f**(1/m),b=(1-f)**(1/m),k=Math.min(2*N-1e-6,(q+a/(a+b))*N),lo=Math.floor(k);
  return .5*(L[lo]+(L[lo+1]-L[lo])*(k-lo))/L[2*N];
}
const girthLength=y=>2*girth(y).L[2*quarterSteps];
function halfWidth(y,z){
  const [w,zb,zt,n]=section(y),v=clamp(Math.abs((z-(zb+zt)/2)/((zt-zb)/2)),0,1);
  return w*(1-v**n)**(1/n);
}
// The wing: a 12 % section with a nearly flat underside, 1.5 m chord, rounded tips.
const W={le:.42,chord:1.50,root:.56,semi:5.10,z:1.99,incidence:1.5*deg,dihedral:1.2*deg,tip:4.72,flap:[.62,2.90,.745],aileron:[2.96,4.70,.76]};
function foil(c){
  const t=.12,yt=5*t*(.2969*Math.sqrt(c)-.1260*c-.3516*c*c+.2843*c**3-.1036*c**4);
  const m=.04,p=.40,yc=c<p?m/p**2*(2*p*c-c*c):m/(1-p)**2*(1-2*p+2*p*c-c*c);
  return [yc+yt,yc-yt];
}
const tipScale=x=>x<=W.tip?1:Math.max(.04,Math.sqrt(Math.max(0,1-((x-W.tip)/(W.semi-W.tip))**2)));
// x along the span, c along the chord (0 leading edge), face 1 upper, -1 lower, 0 the chord line.
function wingPoint(x,c,face){
  const ax=Math.abs(x),k=tipScale(ax),chord=W.chord*k,le=W.le-(1-k)*W.chord*.45;
  const [zu,zl]=foil(c),f=face>0?zu:face<0?zl:(zu+zl)/2;
  return [x,le-c*chord,W.z+Math.max(0,ax-W.root)*Math.tan(W.dihedral)+f*chord+(.3-c)*chord*Math.sin(W.incidence)];
}
// The tailplane: hinge at y = -4.62, rounded tips; fin and rudder in the plane x = 0.
const stab={semi:1.60,z:1.47,hinge:-4.62,break:1.15};
function stabEdges(x){
  const ax=Math.abs(x);
  if(ax<=stab.break)return [-3.92-.30*ax/stab.break,-5.02];
  const h=.40*Math.sqrt(Math.max(0,1-((ax-stab.break)/(stab.semi-stab.break))**2));
  return [stab.hinge+h,stab.hinge-h];
}
const fin={hinge:-4.70,low:1.30,base:1.52,horn:2.50,top:2.66};
function finEdges(z){
  const back=fin.hinge-.52*Math.sqrt(Math.max(0,1-((z-1.94)/.74)**2))-.02;
  const front=z<fin.base?fin.hinge:z<fin.horn?-3.72-.70*((z-fin.base)/(fin.horn-fin.base))**.75:-4.44-.12*((z-fin.horn)/(fin.top-fin.horn))**2;
  return [front,back];
}
const prop={y:1.80,radius:.965,hub:.15};
const lampAt=side=>[side*.205,1.725,1.165];

// The plane on its wheels: the datum turned nose up about the main axle until the tail
// wheel stands on the ground too, and moved so the main wheels lie on the car's front axle.
const rest=(()=>{
  const dy=mainY-tail.y,dz=tail.hub-wheelRadius;
  let lo=0,hi=.5;
  for(let k=0;k<40;k++){const m=(lo+hi)/2;if(wheelRadius-dy*Math.sin(m)+dz*Math.cos(m)>tail.r)lo=m;else hi=m}
  return (lo+hi)/2;
})();
const axleY=wheelLayout[0].pivot[1],cosR=Math.cos(rest),sinR=Math.sin(rest);
const turn=v=>[v[0],v[1]*cosR-v[2]*sinR,v[1]*sinR+v[2]*cosR];
const toCar=p=>{const r=turn([p[0],p[1]-mainY,p[2]-wheelRadius]);return [r[0],r[1]+axleY,r[2]+wheelRadius]};

// What the rest of the game needs to know, in the car's frame: the ground angle, the wheel
// hubs (the rear wheels are no wheels here), the tail wheel's foot, the centre of gravity,
// the propeller, the pilot's eye, the landing lights and the hinges of the moving parts.
const hingeOf=(a,b)=>{const A=toCar(a),B=toCar(b);return {at:A,axis:unit(sub(B,A))}};
export const planeLines=Object.freeze({
  rest,span:2*W.semi,length:2.02-(-5.22),
  hubs:[[-track,axleY,wheelRadius],[track,axleY,wheelRadius],wheelLayout[2].pivot,wheelLayout[3].pivot],
  tailWheel:toCar([0,tail.y,tail.hub-tail.r]),
  cg:toCar([0,.32,1.42]),
  nose:toCar([0,2.02,thrust])[1],tail:toCar([0,-5.22,1.9])[1],
  prop:{hub:toCar([0,prop.y,thrust]),axis:turn([0,1,0]),radius:prop.radius},
  // The eye of the first-person view: above the windscreen, before the wing. (From
  // the pilot's seat the frame tubes and the panel stand a forearm from the eye, where
  // splats are soft patches; from here the view is clear and the nose is in the picture.)
  eye:toCar([0,.52,2.10]),
  lamp:toCar(lampAt(1)),
  forward:turn([0,1,0]),up:turn([0,0,1]),
  aileron:hingeOf([W.aileron[0],...wingPoint(W.aileron[0],W.aileron[2],0).slice(1)],[W.aileron[1],...wingPoint(W.aileron[1],W.aileron[2],0).slice(1)]),
  flap:hingeOf([W.flap[0],...wingPoint(W.flap[0],W.flap[2],0).slice(1)],[W.flap[1],...wingPoint(W.flap[1],W.flap[2],0).slice(1)]),
  elevator:hingeOf([0,stab.hinge,stab.z],[1,stab.hinge,stab.z]),
  rudder:hingeOf([0,fin.hinge,fin.low],[0,fin.hinge,fin.horn]),
  stick:hingeOf([0,.22,.94],[1,.22,.94]),
});
// Numbers of the moving parts (they ride in the mode slot of the form's records, see planeShader).
export const planeParts=Object.freeze({fixed:0,propeller:1,aileron:2,flap:3,elevator:4,rudder:5,disc:6,beacon:7,strobe:8,stick:9,cabin:10});
const far=16;

// ---- colours -----------------------------------------------------------------------
const orange=rgb('de5218'),white=rgb('efe7d9'),black=rgb('201e21'),seam=rgb('7a422d');
const alloy=rgb('b9bcc0'),alloyLight=rgb('f1f4f6'),alloyDark=rgb('4a525b'),steel=rgb('7d8187'),rubber=rgb('1b1b1c');
const glassTint=rgb('18242a'),frame=rgb('d9d2c4'),interior=rgb('3b3d37'),panelGrey=rgb('2b2d2e'),leather=rgb('3a3431');
const soot=rgb('2a2623'),yellow=rgb('e2b21c'),khaki=rgb('a89a74'),navy=rgb('27344a'),tan=rgb('c58f6c'),tan2=rgb('b07a58');
// Paint with a baked gradient: lighter where it looks up, darker underneath.
const coat=(c,n,low=1.)=>scaleC(c,low+.07*Math.max(n[2],0)+.30*Math.min(n[2],0));
// Polished metal: bright towards the sky, a dark band below the middle, warm underneath.
const polish=n=>n[2]>.35?mixC(alloy,alloyLight,smooth(.35,.9,n[2])):n[2]>-.25?mixC(alloyDark,alloy,smooth(-.25,.35,n[2])):mixC(alloyDark,rgb('8a6a52'),smooth(-.25,-.9,n[2]));

// ---- building blocks ---------------------------------------------------------------
// Every splat is a thin disc: two tangent axes and its normal, which points out of the
// surface (the shader reads it for the gloss). `kind` names the part for the pairing,
// `part` the moving part it belongs to.
function makeCollector(){
  const out=[];
  out.kind='fuselage';out.part=0;
  out.disc=(p,ta,tb,sa,sb,c,material=0,opacity=.98,t=.0035,up=null,part=out.part)=>{
    const a=unit(ta);let b=unit(sub(tb,scale(a,dot(tb,a)))),n=cross(a,b);
    if(up&&dot(n,up)<0){b=scale(b,-1);n=scale(n,-1)}
    out.push({p,a,b,n,s:[sa,sb,t],c,material,opacity,kind:out.kind,part});
  };
  // A bead (a piece of tube): long along `dir`; r across (along `across` if given), r2 through.
  out.bead=(p,dir,half,r,c,material=0,opacity=.98,r2=r,across=null)=>{
    const a=unit(dir),side=across??(Math.abs(a[2])<.9?[0,0,1]:[1,0,0]);
    const b=unit(sub(side,scale(a,dot(side,a)))),n=cross(a,b);
    out.push({p,a,b,n,s:[half,r,r2],c,material,opacity,kind:out.kind,part:out.part});
  };
  return out;
}
// A patch P(u,v), u,v in [0,1], sampled at about `step` metres. colour(p,n,u,v) returns
// [colour,material,opacity,part,grow] or null for a hole (grow widens the splat: panes are sheets, not dots); `face` (a vector or p => vector) tells
// which way the surface looks. Rows next to the edges get narrower splats, so edges stay sharp.
function patch(out,P,step,colour,{face=null,crisp=true,size=.95,thick=.0035,rows=0}={}){
  const span=f=>{let l=0,prev=f(0);for(let k=1;k<=8;k++){const q=f(k/8);l+=len(sub(q,prev));prev=q}return l};
  const lu=Math.max(span(u=>P(u,0)),span(u=>P(u,.5)),span(u=>P(u,1)));
  const lv=Math.max(span(v=>P(0,v)),span(v=>P(.5,v)),span(v=>P(1,v)));
  const nu=Math.max(1,Math.round(lu/step)),nv=rows||Math.max(1,Math.round(lv/step));
  for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
    const u=(i+.5)/nu,v=(j+.5)/nv,p=P(u,v);
    const tu=sub(P(Math.min(1,u+.5/nu),v),P(Math.max(0,u-.5/nu),v));
    const tv=sub(P(u,Math.min(1,v+.5/nv)),P(u,Math.max(0,v-.5/nv)));
    if(len(tu)<1e-5||len(tv)<1e-5)continue;
    const towards=typeof face==='function'?face(p):face;
    let n=unit(cross(tu,tv));
    if(towards&&dot(n,towards)<0)n=scale(n,-1);
    const got=colour(p,n,u,v);
    if(!got)continue;
    const [c,material=0,opacity=.98,part=out.part,grow=1]=got;
    const edgeU=crisp&&nu>2&&(i===0||i===nu-1)?.6:1,edgeV=crisp&&nv>2&&(j===0||j===nv-1)?.6:1;
    out.disc(p,tu,tv,len(tu)*size*edgeU*grow,len(tv)*size*edgeV*grow,c,material,opacity,thick,n,part);
  }
}
// A thin line on a surface: one row of long splats, one every `spacing` metres.
function line(out,points,width,c,material=0,normalAt=null,spacing=.016,opacity=.98){
  for(let k=0;k+1<points.length;k++){
    const a=points[k],b=points[k+1],d=sub(b,a),l=len(d);
    if(l<1e-6)continue;
    const n=Math.max(1,Math.ceil(l/spacing));
    for(let i=0;i<n;i++){
      const p=lerp3(a,b,(i+.5)/n),nn=normalAt?normalAt(p):[0,0,1];
      let across=cross(nn,d);
      if(len(across)<1e-6)across=cross([1,0,0],d);
      out.disc(p,d,across,Math.max(spacing*.67,l/n*.8),width,c,material,opacity,.002,nn);
    }
  }
}
// A round tube: beads along a polyline; polished ones get a light line above and a dark one below.
function tube(out,points,r,c,spacing=.016,shine=false){
  for(let k=0;k+1<points.length;k++){
    const a=points[k],b=points[k+1],d=sub(b,a),l=len(d);
    if(l<1e-6)continue;
    const n=Math.max(1,Math.ceil(l/spacing));
    for(let i=0;i<n;i++)out.bead(lerp3(a,b,(i+.5)/n),d,Math.max(spacing*.7,l/n*.8),r,c);
  }
  if(shine){
    line(out,points.map(p=>[p[0],p[1],p[2]+r*.72]),r*.34,alloyLight,0,()=>[0,0,1],spacing*1.4);
    line(out,points.map(p=>[p[0],p[1],p[2]-r*.6]),r*.4,alloyDark,0,()=>[0,0,-1],spacing*1.6);
  }
}
// A streamlined strut: flat beads, `chord` wide along the flight direction.
function strut(out,a,b,chord,thick,c,spacing=.03){
  const d=sub(b,a),l=len(d),n=Math.max(1,Math.ceil(l/spacing));
  for(let i=0;i<n;i++){
    const p=lerp3(a,b,(i+.5)/n);
    out.bead(p,d,l/n*.85,chord,coat(c,[0,0,.4]),12,.98,thick,[0,1,0]);
  }
  // A light line along its upper face and a shaded one below make it read as a section.
  const up=unit(cross(d,[0,1,0])),top=up[2]>0?up:scale(up,-1);
  line(out,[add(a,scale(top,thick*.8)),add(b,scale(top,thick*.8))],chord*.45,scaleC(c,1.12),12,()=>top,spacing);
  line(out,[sub(a,scale(top,thick*.8)),sub(b,scale(top,thick*.8))],chord*.5,scaleC(c,.62),12,()=>scale(top,-1),spacing);
}
// A surface of revolution about the axis from A to B, radius(t) along it.
function revolve(out,A,B,radius,step,colour,{arc=1,start=0,crisp=false,inside=false,squash=1}={}){
  const axis=unit(sub(B,A)),side=Math.abs(axis[2])<.9?[0,0,1]:[1,0,0],e1=unit(cross(side,axis)),e2=cross(axis,e1);
  patch(out,(u,v)=>{
    const a=TAU*(start+arc*u),r=radius(v),c=lerp3(A,B,v);
    return add(c,add(scale(e1,r*Math.cos(a)*squash),scale(e2,r*Math.sin(a))));
  },step,colour,{crisp,face:p=>{const d=sub(p,A),o=sub(d,scale(axis,dot(d,axis)));return inside?scale(o,-1):o}});
}
// An ellipsoid with half axes r about `centre`; colour(p,n,local) with local in [-1,1]^3.
function ellipsoid(out,centre,r,step,colour){
  patch(out,(u,v)=>{
    const lon=TAU*u,lat=Math.PI*(v-.5);
    return [centre[0]+r[0]*Math.cos(lat)*Math.cos(lon),centre[1]+r[1]*Math.cos(lat)*Math.sin(lon),centre[2]+r[2]*Math.sin(lat)];
  },step,(p,n)=>colour(p,n,[(p[0]-centre[0])/r[0],(p[1]-centre[1])/r[1],(p[2]-centre[2])/r[2]]),{crisp:false,face:p=>sub(p,centre)});
}
// A limb: a tapering round shell from A (radius ra) to B (radius rb), closed by its neighbours.
function limb(out,A,B,ra,rb,step,colour){
  revolve(out,A,B,t=>mix(ra,rb,t),step,(p,n)=>[typeof colour==='function'?colour(p,n):scaleC(colour,.86+.2*Math.max(0,n[2])+.1*n[0])]);
}
// A flat round face at `centre`, looking along `normal`.
function roundFace(out,centre,normal,r,step,colour,inner=0){
  const n=unit(normal),side=Math.abs(n[2])<.9?[0,0,1]:[1,0,0],e1=unit(cross(side,n)),e2=cross(n,e1);
  patch(out,(u,v)=>{const a=TAU*u,q=Math.sqrt(mix(inner*inner,r*r,v));return add(centre,add(scale(e1,q*Math.cos(a)),scale(e2,q*Math.sin(a))))},
    step,colour,{crisp:false,face:n,thick:.002});
}
// A circle of line splats.
function ring(out,centre,normal,r,width,c,material=0,spacing=.012){
  const n=unit(normal),side=Math.abs(n[2])<.9?[0,0,1]:[1,0,0],e1=unit(cross(side,n)),e2=cross(n,e1),k=Math.max(10,Math.ceil(TAU*r/spacing));
  const points=Array.from({length:k+1},(_,i)=>add(centre,add(scale(e1,r*Math.cos(TAU*i/k)),scale(e2,r*Math.sin(TAU*i/k)))));
  line(out,points,width,c,material,()=>n,spacing);
}
// A box of flat splats between two corners; colour(p,n).
function box(out,lo,hi,step,colour){
  for(const [a,b,c] of [[0,1,2],[1,2,0],[2,0,1]])for(const at of [lo[c],hi[c]]){
    const n=[0,0,0];n[c]=at===hi[c]?1:-1;
    patch(out,(u,v)=>{const p=[0,0,0];p[a]=mix(lo[a],hi[a],u);p[b]=mix(lo[b],hi[b],v);p[c]=at;return p},step,
      p=>colour(p,n),{crisp:false,thick:.0025,face:n});
  }
}
// Letters as strokes on a unit box (0.6 wide), so they stay crisp at any size.
const arc=(cx,cy,rx,ry,a0,a1,k=7)=>Array.from({length:k+1},(_,i)=>{const a=mix(a0,a1,i/k)*deg;return [cx+rx*Math.cos(a),cy+ry*Math.sin(a)]});
const glyphs={
  '7':[[[.02,1],[.58,1],[.2,0]]],
  S:[[...arc(.3,.75,.27,.25,20,270,8),...arc(.3,.26,.28,.26,90,-160,8)]],
  R:[[[.04,0],[.04,1],[.34,1],...arc(.34,.74,.24,.26,90,-90,6),[.04,.48]],[[.32,.48],[.58,0]]],
  O:[arc(.3,.5,.27,.5,0,360,16)],
  J:[[[.5,1],[.5,.26],...arc(.26,.26,.24,.26,0,-170,7)]],
  '-':[[[.1,.5],[.5,.5]]]};
// How far (in letter heights) a point of the text box lies from the strokes of `text`.
function inkDistance(text,u,v){
  let best=9;
  [...text].forEach((ch,k)=>{
    const lu=u-k*.78;
    if(lu<-.5||lu>1.1)return;
    for(const path of glyphs[ch]??[])for(let i=0;i+1<path.length;i++){
      const a=path[i],b=path[i+1],dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;
      const f=l>0?clamp(((lu-a[0])*dx+(v-a[1])*dy)/l,0,1):0;
      best=Math.min(best,Math.hypot(lu-a[0]-f*dx,v-a[1]-f*dy));
    }
  });
  return best;
}
// Writes `text` with strokes: place(u,v) maps the text box (u along it in letter heights, v up) to [point, normal].
function write(out,text,place,stroke,c,material=0,spacing=.012){
  [...text].forEach((ch,k)=>{
    for(const path of glyphs[ch]??[]){
      const points=[];
      for(let i=0;i+1<path.length;i++){
        const a=path[i],b=path[i+1],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.12));
        for(let j=i?1:0;j<=n;j++)points.push([k*.78+mix(a[0],b[0],j/n),mix(a[1],b[1],j/n)]);
      }
      const mapped=points.map(([u,v])=>place(u,v));
      line(out,mapped.map(m=>m[0]),stroke,c,material,p=>{let best=mapped[0],d=Infinity;for(const m of mapped){const e=len(sub(m[0],p));if(e<d){d=e;best=m}}return best[1]},spacing);
    }
  });
}

// ---- the aeroplane -----------------------------------------------------------------
// `step` is the spacing of the splats on the broad surfaces; fine parts scale with it.
// Built in the datum frame and set on its wheels at the end.
export function buildPlane(step=.03){return finishSteps(planeSteps(step))}
function* planeSteps(step){
  const out=makeCollector(),fine=Math.min(.016,step*.55),detail=Math.min(.011,step*.38);
  // What sits behind the panes is seen through them and from the pilot's seat: coarser.
  const inner=Math.min(.03,step*.8),innerDetail=Math.min(.016,step*.5);
  // Where the fuselage skin is glass: windscreen, door windows, rear side windows.
  const sill=y=>y>.30?mix(1.50,1.67,smooth(.30,.72,y)):1.50;
  const windowAt=(p,n)=>{
    const [x,y,z]=p;
    if(y>.72||y<-1.40)return 0;
    if(y>.30)return z>sill(y)+.012&&z<mix(1.97,1.68,(y-.30)/.42)+.03?(Math.abs(x)<.03&&n[2]>.5?0:1):0;
    if(Math.abs(n[0])<.6)return 0;
    if(y>-.50)return z>1.52&&z<1.925&&y<.265?2:0;
    const t=(-.58-y)/.80;
    return y<-.58&&y>-1.38&&z>mix(1.53,1.62,t)&&z<mix(1.92,1.86,t)?2:0;
  };
  // The paint of the fuselage: orange, the white stripe with its pin stripes down the
  // spine, a white flash along the sides, a soiled belly and soot behind the exhausts.
  // The fuselage skin is laid in rows of equal shares of the girth; the stripes are whole
  // rows, so their edges are straight and they narrow with the fuselage. The spine stripe,
  // and along each side a flash below the windows with a pin stripe under it. The tail cone
  // has a third of the rows; every edge of a stripe lies on a row of both.
  const hullRows=12*Math.max(1,Math.round(girthLength(-.3)/step/12)),coneFrom=-3.60;
  const spineRows=3*Math.round(girthShare(-.6,.287,2.0)*hullRows/3),flashRow=3*Math.round((.25*hullRows-2)/3);
  // The 7 in its disc on either side, and the registration behind it: laid as plates of
  // their own in place of the skin, so nothing of the orange shows through them.
  const sideDisc={y:-2.02,z:1.43,r:.235,size:.30,stroke:.030};
  const mark={height:.15,from:-3.19,z:1.165,stroke:.115,length:5*.78+.6};
  const markAt=(s,y,z)=>[(s>0?y-mark.from:mark.from+mark.length*mark.height-y)/mark.height,(z-mark.z)/mark.height];
  const inPlate=(p,n)=>{
    if(Math.abs(n[0])<.5)return false;
    if(Math.hypot(p[1]-sideDisc.y,p[2]-sideDisc.z)<sideDisc.r-.008)return true;
    const [u,v]=markAt(p[0],p[1],p[2]);
    return u>-.12&&u<mark.length+.12&&v>-.16&&v<1.16;
  };
  const fuselagePaint=(p,n,share=girthShare(p[1],p[0],p[2]))=>{
    const [x,y,z]=p,ax=Math.abs(x),r=share*hullRows;
    let c=orange;
    if(r<spineRows)c=white;
    if(Math.abs(n[0])>.6&&y<.70&&y>-4.3&&(r>=flashRow&&r<flashRow+3||r>=flashRow+4&&r<flashRow+5&&y>coneFrom))c=white;
    c=coat(c,n,.97+.035*hash(Math.floor(y*9),Math.floor(z*7+ax*5)));
    if(n[2]<-.2){
      // Belly: road dust, oil mist and the soot of the two exhaust stubs.
      const streak=smooth(.2,.02,Math.abs(ax-.22))*smooth(.8,.3,y)*smooth(-3.2,-.2,y);
      c=mixC(c,soot,clamp(.18+.62*streak+.12*hash(x*31,y*17),0,.85));
    }
    return c;
  };

  // --- cowling ---
  out.kind='cowl';
  const louvre={y0:.85,y1:1.35,z0:1.10,z1:1.30};
  patch(out,(u,v)=>skinEven(mix(.72,1.70,u),v),step,(p,n,u,v)=>{
    const [x,y,z]=p,ax=Math.abs(x);
    // The louvres are a plate of their own, below.
    if(ax>.30&&z>louvre.z0&&z<louvre.z1&&y>louvre.y0&&y<louvre.y1)return null;
    return [fuselagePaint(p,n,v<=.5?v:1-v),12];
  },{crisp:false,face:p=>[p[0],0,p[2]-thrust]});
  // Louvres in the side panels: five slanted slots, dark inside, with a bright lip behind each.
  for(const s of [-1,1]){if(due())yield;patch(out,(u,v)=>{const y=mix(louvre.y0,louvre.y1,u),z=mix(louvre.z0,louvre.z1,v);return [s*halfWidth(y,z),y,z]},step*.3,(p,n)=>{
    const [,y,z]=p;
    if(y>.875&&y<1.325&&z>1.125&&z<1.275){
      const q=((y-.86)+.45*(z-1.11))/.092,f=q-Math.floor(q);
      if(f<.34)return [f<.22?rgb('0d0c0c'):scaleC(orange,1.22),0];
    }
    return [fuselagePaint(p,n),12];
  },{crisp:false,face:[s,0,0]});}
  // Panel joints: the nose bowl, the firewall and the split of the side panels.
  {
    const radial=q=>unit([q[0],0,q[2]-thrust]),raised=q=>add(q,scale(radial(q),.002));
    for(const y of [1.42,.735]){if(due())yield;line(out,Array.from({length:121},(_,k)=>raised(skinEven(y,k/120))),.0035,scaleC(seam,.55),0,radial,fine);}
    for(const s of [-1,1]){if(due())yield;line(out,Array.from({length:24},(_,k)=>{const y=mix(.735,1.42,k/23);return raised([s*halfWidth(y,1.335),y,1.335])}),.003,scaleC(seam,.55),0,radial,fine);}
  }
  // Fasteners along the panel joints.
  for(const s of [-1,1]){if(due())yield;
    for(let k=0;k<9;k++){if(due())yield;roundFace(out,skin(.80+k*.068,s*(Math.PI/2-.05)),[s,0,.1],.009,detail,()=>[alloyLight,0]);}
    for(let k=0;k<7;k++){if(due())yield;const a=s*(.25+k*.2);roundFace(out,skin(1.395,a),[Math.sin(a),0,Math.cos(a)],.008,detail,()=>[alloyLight,0])}
  }
  // The nose bowl: it rounds forward to the spinner; two air inlets show the cylinders'
  // fins, the landing lights sit low on either side, the carburettor scoop below.
  patch(out,(u,v)=>{
    const a=TAU*u,rim=skin(1.70,a),t=v,r=mix(1,.19/Math.hypot(rim[0],rim[2]-thrust),t);
    return [rim[0]*r,1.70+.075*Math.sin(t*Math.PI/2),thrust+(rim[2]-thrust)*r];
  },fine*1.3,(p,n)=>{
    const [x,y,z]=p,ax=Math.abs(x);
    const inlet=((ax-.215)/.118)**2+((z-1.435)/.058)**2;
    if(inlet<1)return [Math.abs(((z-1.38)/.024)%1)<.42?rgb('0c0c0d'):rgb('3b3d40'),0];
    if(inlet<1.25)return [scaleC(orange,.6),0];
    const [lx,,lz]=lampAt(1),lamp=Math.hypot(ax-lx,z-lz);
    if(lamp<.066)return null;
    return [fuselagePaint([x,y,z],[n[0],0,Math.max(n[2],-.1)]),12];
  },{crisp:false,face:[0,1,0]});
  for(const s of [-1,1]){if(due())yield;
    const c=lampAt(s);
    out.kind='lamp'+s;
    roundFace(out,c,[0,1,0],.058,detail,(p)=>{const r=Math.hypot(p[0]-c[0],p[2]-c[2]);return [r<.016?rgb('fff6e0'):mixC(rgb('aeb8c2'),rgb('e8eef2'),r/.058),2]});
    ring(out,add(c,[0,.004,0]),[0,1,0],.063,.007,alloyLight);
    ring(out,add(c,[0,.002,0]),[0,1,0],.07,.006,alloyDark);
  }
  out.kind='cowl';
  box(out,[-.115,1.36,.985],[.115,1.72,1.10],fine*1.4,(p,n)=>n[1]>.5?[Math.abs(((p[0]+.115)/.02)%1)<.5?rgb('131313'):rgb('4a4b4d'),0]:[coat(orange,n,.9),12]);
  // Exhaust stubs: two short pipes out of the cowl's bottom, blued and sooty at the mouth.
  out.kind='engine';
  for(const s of [-1,1]){if(due())yield;
    const a=[s*.22,.86,.95],b=[s*.235,.74,.84];
    tube(out,[a,b],.03,rgb('6b5a4c'),fine);
    ring(out,b,sub(b,a),.03,.007,rgb('8d7b68'));
    roundFace(out,b,sub(b,a),.024,detail,()=>[rgb('070707'),0]);
  }
  // The spinner and the propeller: two blades with twist, polished faces, black backs,
  // yellow tips; and the disc they blur into when they turn fast.
  out.kind='prop';out.part=planeParts.propeller;
  const hub=[0,prop.y,thrust];
  revolve(out,[0,1.745,thrust],[0,2.02,thrust],t=>.158*(1-t*t)**.62+.004,fine,(p,n)=>[polish(n),0]);
  ring(out,[0,1.748,thrust],[0,1,0],.158,.008,alloyDark);
  for(const s of [-1,1]){if(due())yield;for(const face of [1,-1]){if(due())yield;
    patch(out,(u,v)=>{
      const r=mix(.13,prop.radius,u),t=(r-.13)/(prop.radius-.13);
      const chord=(.062+.098*Math.sin(Math.PI*t**.72))*(t>.9?Math.sqrt(1-((t-.9)/.1)**2*.8):1),beta=Math.atan2(.34,r)+.05;
      const w=(v-.5)*chord;
      // The blade lies along x; its section is turned by beta out of the disc.
      return [s*r,prop.y+w*Math.sin(beta)+face*.006,thrust-w*Math.cos(beta)*s];
    },fine*1.5,(p,n,u)=>{
      const r=mix(.13,prop.radius,u);
      if(r>prop.radius-.11)return [yellow,0];
      if(face<0)return [rgb('17181a'),0];
      if(Math.abs(r-.46)<.045&&Math.abs(p[2]-thrust)<.03)return [rgb('d9d4c6'),0];
      return [mixC(alloyDark,alloyLight,.45+.4*Math.sin(r*23)*.5+.25*n[2]),0];
    },{face:[0,face,0],thick:.003});
  }}
  out.part=planeParts.disc;
  // The blur of the turning blades: a few rings of wide, soft splats that run into one
  // another, so it is one faint sheet without a grain and without a drawn rim. It is darker
  // where the blades are broad, takes the yellow of the tips at its edge and fades out there;
  // two broad sectors are a little denser and turn slowly, as the eye catches the blades.
  {
    const rings=9,r0=.20,dr=(prop.radius-.02-r0)/(rings-1);
    for(let k=0;k<rings;k++){if(due())yield;
      const r=r0+k*dr,count=Math.max(6,Math.round(TAU*r/(dr*1.05))),t=k/(rings-1);
      const c=t>.86?mixC(rgb('7d7f80'),yellow,.55):mixC(rgb('4f5256'),rgb('8f9295'),smooth(.15,.8,t));
      const density=(.10+.07*Math.sin(Math.PI*smooth(.05,.95,t)))*(k===rings-1?.7:1);
      for(let i=0;i<count;i++){if(due())yield;
        const a=TAU*(i+.5*(k%2))/count,sector=.75+.5*Math.cos(a)**4;
        out.disc([r*Math.sin(a),prop.y+.004,thrust+r*Math.cos(a)],[Math.cos(a),0,-Math.sin(a)],[Math.sin(a),0,Math.cos(a)],dr*1.25,dr*1.15,c,0,density*sector,.003,[0,1,0]);
      }
    }
  }
  out.part=0;

  // --- cabin and rear fuselage ---
  const hull=(y0,y1,rows)=>{
    patch(out,(u,v)=>skinEven(mix(y0,y1,u),v),step,(p,n,u,v)=>{
      const [x,y,z]=p,ax=Math.abs(x);
      out.kind=y>-1.45?'fuselage':'tail';
      if(windowAt(p,n)||inPlate(p,n))return null;
      // Under the wing the cabin's top is the wing's centre section.
      if(z>1.955&&y<.44&&y>-1.08&&n[2]>.3)return null;
      return [fuselagePaint(p,n,v<=.5?v:1-v),12];
    },{crisp:false,rows,face:p=>[p[0],0,p[2]-(section(p[1])[1]+section(p[1])[2])/2]});
  };
  hull(coneFrom,.72,hullRows);
  hull(-4.70,coneFrom,hullRows/3);
  // The doors: a dark shut line round each, hinged at the front post, with two hinges and a handle.
  out.kind='fuselage';
  for(const s of [-1,1]){if(due())yield;
    const on=(y,z)=>[s*(halfWidth(y,z)+.002),y,z];
    const round=[[.285,1.52],[.285,1.012],[-.545,1.012],[-.545,1.52]].map(([y,z])=>on(y,z));
    line(out,round,.0035,scaleC(seam,.5),0,()=>[s,0,0],fine);
    for(const z of [1.10,1.42]){if(due())yield;line(out,[on(.305,z-.03),on(.305,z+.03)],.007,scaleC(orange,.8),0,()=>[s,0,0],fine);}
    line(out,[on(-.47,1.36),on(-.40,1.36)],.008,alloyLight,0,()=>[s,0,0],fine);
  }
  // Stringers show through the fabric of the rear fuselage: a light line with a shade below.
  out.kind='tail';
  for(const s of [-1,1]){if(due())yield;for(const a of [.42,.95,1.55,2.2,2.75]){if(due())yield;
    const points=Array.from({length:24},(_,k)=>skin(mix(-1.5,-4.55,k/23),s*a));
    const normal=p=>unit([p[0],0,p[2]-(section(p[1])[1]+section(p[1])[2])/2]);
    line(out,points.map(p=>add(p,scale(normal(p),.003))),.006,scaleC(orange,1.1),12,normal,step*.9);
  }}
  // The glass: a faint tint, thin enough to see the cabin through it.
  out.kind='glass';
  patch(out,(u,v)=>skinEven(mix(-1.40,.72,u),v),step*.9,(p,n)=>{
    const w=windowAt(p,n);
    if(!w)return null;
    // A pane is a sheet of wide splats; the row along its edge keeps to the opening, so no
    // veil of glass lies on the paint round it.
    const d=step*1.1,[x,y,z]=p;
    const inner=windowAt([x,y+d,z],n)&&windowAt([x,y-d,z],n)&&windowAt([x,y,z+d],n)&&windowAt([x,y,z-d],n);
    return [mixC(glassTint,rgb('6f8894'),smooth(1.5,2.0,p[2])*.3),w===1?13:14,w===1?.19:.27,0,inner?2.05:1.05];
  },{crisp:false,face:p=>[p[0],0,p[2]-1.4]});
  // Frames: the windscreen's edge, its centre strip and the two bracing tubes behind it,
  // the door posts and the sills.
  out.kind='fuselage';
  for(const s of [-1,1]){if(due())yield;
    const post=(y,z0,z1)=>tube(out,[[s*(halfWidth(y,z0)+.004),y,z0],[s*(halfWidth(y,z1)+.004),y,z1]],.014,frame,fine);
    post(.285,1.50,1.95);post(-.54,1.50,1.95);
    line(out,Array.from({length:14},(_,k)=>{const y=mix(.72,-1.40,k/13),z=sill(y)-.006;return [s*(halfWidth(y,z)+.004),y,z]}),.012,frame,12,()=>[s,0,.2],fine);
    tube(out,[[s*.02,.30,1.955],[s*.33,.70,1.665]],.011,rgb('c9c2b3'),fine);
    // Windscreen edge along the cowl.
    line(out,Array.from({length:16},(_,k)=>{const a=s*k/15*1.25;const q=skin(.722,a);return [q[0],q[1],q[2]+.004]}),.011,rubber,0,p=>[p[0],.5,1],fine);
  }
  line(out,[[0,.72,1.675],[0,.30,2.005]],.012,frame,12,()=>[0,.6,.8],fine);

  // --- wing ---
  const wingTint=(ax,top)=>{
    if(ax<W.root+.005)return white;
    if(ax>2.34&&ax<2.74)return white;
    if((ax>2.235&&ax<2.275)||(ax>2.805&&ax<2.845))return white;
    return orange;
  };
  const roundel={x:3.86,c:.40,r:.33};
  const wingPart=(ax,c)=>ax>W.aileron[0]&&ax<W.aileron[1]&&c>W.aileron[2]?planeParts.aileron:ax>W.flap[0]&&ax<W.flap[1]&&c>W.flap[2]?planeParts.flap:0;
  const wingSkin=(s,top)=>{
    out.kind='wing';
    patch(out,(u,v)=>wingPoint(s*mix(W.root,W.semi,u),v**1.45,top?1:-1),top?step:step*1.3,(p,n,u,v)=>{
      const ax=Math.abs(p[0]),c=v**1.45,part=wingPart(ax,c);
      // The roundel is laid on finer, below.
      if(top&&Math.hypot(ax-roundel.x,(c-roundel.c)*W.chord)<roundel.r-.012)return null;
      // Gaps at the hinges and at the ends of the control surfaces.
      const hinge=ax>W.flap[0]&&ax<W.aileron[1]?(ax<W.flap[1]?W.flap[2]:ax>W.aileron[0]?W.aileron[2]:2):2;
      if(Math.abs(c-hinge)<.006)return [rgb('120f0e'),0,.98,0];
      if(c>.745&&(Math.abs(ax-2.93)<.012||Math.abs(ax-W.flap[0])<.008||Math.abs(ax-W.aileron[1])<.008))return [rgb('120f0e'),0,.98,0];
      let col=coat(wingTint(ax,top),n,top?.97:1.02);
      // Fabric sags a little between the ribs; the metal leading edge is chipped by grit.
      if(!part&&c>.16)col=scaleC(col,1-.035*Math.cos(TAU*(ax-W.root)/.31));
      if(c<.035&&hash(Math.floor(ax*60),Math.floor(c*400))>.8)col=mixC(col,alloy,.16);
      if(!top&&c>.5)col=mixC(col,soot,.10*smooth(1.6,.6,ax));
      return [col,12,.98,part];
    },{face:[0,0,top?1:-1],thick:.003});
  };
  for(const s of [-1,1]){if(due())yield;wingSkin(s,true);wingSkin(s,false)}
  // Tip lights sit in the rounded tips; the tip's edge is closed by the two skins.
  // Rib tapes on the fabric, the joint of the metal leading edge, corrugations on the
  // metal flaps and ailerons.
  for(const s of [-1,1]){if(due())yield;for(const top of [1,-1]){if(due())yield;
    out.kind='wing';
    const nTop=()=>[0,0,top];
    for(let x=W.root+.31;x<W.tip;x+=.31){if(due())yield;
      const until=wingPart(x,.9)?(x<W.flap[1]?W.flap[2]:W.aileron[2])-.012:.985;
      if(top>0&&Math.abs(x-roundel.x)<roundel.r)continue;
      const pts=Array.from({length:15},(_,k)=>{const q=wingPoint(s*x,mix(.03,until,k/14),top);return [q[0],q[1],q[2]+top*.0025]});
      line(out,pts,.011,scaleC(wingTint(x,top>0),top>0?1.07:.80),12,nTop,step*.95);
    }
    line(out,Array.from({length:40},(_,k)=>{const q=wingPoint(s*mix(W.root,W.tip,k/39),.17,top);return [q[0],q[1],q[2]+top*.002]}),.005,scaleC(seam,top>0?.9:.6),0,nTop,step);
    for(const [x0,x1,h,part] of [[W.flap[0]+.03,W.flap[1]-.03,W.flap[2],planeParts.flap],[W.aileron[0]+.03,W.aileron[1]-.03,W.aileron[2],planeParts.aileron]]){if(due())yield;
      out.part=part;
      for(let x=x0;x<x1;x+=top>0?.075:.15){
        const pts=[.03,.5,.97].map(t=>{const q=wingPoint(s*x,mix(h+.012,.99,t),top);return [q[0],q[1],q[2]+top*.0025]});
        line(out,pts,.007,scaleC(wingTint(x,top>0),top>0?1.13:.72),12,nTop,step*1.1);
      }
      out.part=0;
    }
  }}
  // The centre section over the cabin: white like the car's roof, with the skylight.
  out.kind='roof';
  patch(out,(u,v)=>wingPoint(mix(-W.root,W.root,u),v**1.45,1),step,(p,n,u,v)=>{
    const c=v**1.45,ax=Math.abs(p[0]);
    if(c>.12&&c<.70&&ax<.43)return ax<.018||Math.abs(c-.41)<.012?[coat(frame,n),12]:null;
    return [coat(white,n,.97),12];
  },{face:[0,0,1],crisp:false,thick:.003});
  out.kind='glass';
  patch(out,(u,v)=>wingPoint(mix(-.43,.43,u),mix(.12,.70,v),1),step*.9,(p,n,u,v)=>Math.abs(p[0])<.018||Math.abs(v-.5)<.02?null:[mixC(glassTint,rgb('6f8894'),.3),13,.55,0,2.],{face:[0,0,1],thick:.003});
  // The roundels with the 7 on the wings (to be read from behind) and on the fuselage sides.
  const seven=(place,size,stroke)=>write(out,'7',(u,v)=>place((u-.3)*size,(v-.5)*size),stroke,black,0,detail);
  for(const s of [-1,1]){if(due())yield;
    out.kind='roundel'+s;
    const at=(a,b)=>{const q=wingPoint(s*roundel.x+a,roundel.c-b/W.chord,1);return [[q[0],q[1],q[2]+.002],[0,0,1]]};
    patch(out,(u,v)=>at(mix(-roundel.r,roundel.r,u),mix(-roundel.r,roundel.r,v))[0],step*.5,(p,n,u,v)=>{
      const a=mix(-roundel.r,roundel.r,u),b=mix(-roundel.r,roundel.r,v);
      if(Math.hypot(a,b)>roundel.r)return null;
      return inkDistance('7',a/.44+.3,b/.44+.5)*.44<.042?[black,0]:[coat(white,n,.99),12];
    },{face:[0,0,1],crisp:false,thick:.003});
    ring(out,at(0,0)[0],[0,0,1],roundel.r,.006,scaleC(white,.8),12,fine);
    seven((a,b)=>{const m=at(a,b);return [[m[0][0],m[0][1],m[0][2]+.002],m[1]]},.44,.026);
  }
  for(const s of [-1,1]){if(due())yield;
    out.kind='roundel'+s;
    const at=(a,b)=>{const y=sideDisc.y+s*a,z=sideDisc.z+b,x=halfWidth(y,z);return [[s*x,y,z],unit([s,0,.12])]};
    const ink=(a,b)=>inkDistance('7',a/sideDisc.size+.3,b/sideDisc.size+.5)*sideDisc.size;
    patch(out,(u,v)=>at(mix(-sideDisc.r,sideDisc.r,u),mix(-sideDisc.r,sideDisc.r,v))[0],step*.42,(p)=>{
      const a=(p[1]-sideDisc.y)*s,b=p[2]-sideDisc.z;
      if(Math.hypot(a,b)>sideDisc.r)return null;
      return ink(a,b)<sideDisc.stroke?[black,0]:[coat(white,[0,0,.5],.97),12];
    },{face:[s,0,0],crisp:false,thick:.003});
    ring(out,at(0,0)[0],[s,0,0],sideDisc.r,.005,scaleC(white,.8),12,fine);
    seven((a,b)=>{const m=at(a,b);return [[m[0][0]+s*.002,m[0][1],m[0][2]],m[1]]},sideDisc.size,sideDisc.stroke*.62);
    // The registration behind the roundel: white letters in a plate of the fuselage's orange.
    out.kind='tail';
    const yAt=u=>s>0?mark.from+u*mark.height:mark.from+(mark.length-u)*mark.height;
    patch(out,(u,v)=>{const y=yAt(mix(-.12,mark.length+.12,u)),z=mark.z+mix(-.16,1.16,v)*mark.height;return [s*halfWidth(y,z),y,z]},step*.36,(p,n)=>{
      const [u,v]=markAt(s,p[1],p[2]);
      return [inkDistance('SR-ROJ',u,v)<mark.stroke?coat(white,n,.99):fuselagePaint(p,n),12];
    },{face:[s,0,0],crisp:false,thick:.003});
  }
  // The registration under the left wing, to be read from below with the nose up.
  out.kind='wing';
  write(out,'SR-ROJ',(u,v)=>{const q=wingPoint(-(1.75+u*.56),.80-v*.56/W.chord,-1);return [[q[0],q[1],q[2]-.003],[0,0,-1]]},.04,white,12,fine);

  // Struts: a V from the lower longeron to the two spars, with jury struts.
  out.kind='strut';
  for(const s of [-1,1]){if(due())yield;
    const foot=[s*.555,.10,.93];
    for(const c of [.27,.66]){if(due())yield;
      const top=wingPoint(s*2.78,c,-1),mid=lerp3(foot,top,.56);
      strut(out,foot,top,.048,.017,orange,step);
      tube(out,[mid,wingPoint(s*(mid[0]*s),c,-1)],.009,rgb('c9c2b3'),fine);
    }
    box(out,[s*.555-.03,.05,.90],[s*.555+.03,.16,.96],fine,(p,n)=>[coat(orange,n,.85),12]);
    // Aileron and flap hinge brackets under the wing.
    for(const x of [.9,1.75,2.6,3.3,4.0,4.6]){if(due())yield;const q=wingPoint(s*x,x<2.93?W.flap[2]:W.aileron[2],-1);box(out,[q[0]-.012,q[1]-.05,q[2]-.035],[q[0]+.012,q[1]+.03,q[2]],detail*1.5,()=>[rgb('40403e'),0])}
  }
  // Pitot tube under the left wing, fuel caps, tie-down rings.
  out.kind='wing';
  {
    const q=wingPoint(-3.25,.22,-1);
    tube(out,[q,[q[0],q[1],q[2]-.11],[q[0],q[1]+.30,q[2]-.11]],.009,alloy,fine,true);
    for(const s of [-1,1]){if(due())yield;
      const cap=wingPoint(s*1.05,.30,1);
      roundFace(out,[cap[0],cap[1],cap[2]+.004],[0,0,1],.038,detail,(p)=>[Math.hypot(p[0]-cap[0],p[1]-cap[1])<.012?alloyDark:rgb('a8261c'),0]);
      const tie=wingPoint(s*2.78,.27,-1);
      ring(out,[tie[0]+s*.05,tie[1],tie[2]-.022],[0,1,0],.018,.004,steel);
    }
  }

  // --- tail ---
  out.kind='tail';
  for(const s of [-1,1]){if(due())yield;for(const top of [1,-1]){if(due())yield;
    patch(out,(u,v)=>{
      const x=s*mix(.03,stab.semi,u),[le,te]=stabEdges(x),y=mix(le,te,v);
      return [x,y,stab.z+top*(.006+.02*Math.sqrt(Math.max(0,1-(2*v-1)**2)))];
    },step,(p,n,u,v)=>{
      const part=p[1]<stab.hinge?planeParts.elevator:0;
      if(Math.abs(p[1]-stab.hinge)<.007)return [rgb('120f0e'),0,.98,0];
      const ax=Math.abs(p[0]);
      return [scaleC(coat(orange,n,top>0?.97:1.),1-.03*Math.cos(TAU*ax/.2)),12,.98,part];
    },{face:[0,0,top],thick:.003});
    for(let x=.2;x<1.5;x+=.2){if(due())yield;
      const [le,te]=stabEdges(x);
      for(const [a,b,part] of [[le-.03,stab.hinge+.012,0],[stab.hinge-.012,te+.02,planeParts.elevator]]){
        out.part=part;
        line(out,[[s*x,a,stab.z+top*.026],[s*x,b,stab.z+top*.02]],.009,scaleC(orange,top>0?1.07:.8),12,()=>[0,0,top],step);
      }
      out.part=0;
    }
  }}
  for(const s of [-1,1]){if(due())yield;
    patch(out,(u,v)=>{
      const z=mix(fin.low,fin.top,u),[front,back]=finEdges(z),y=mix(front,back,v);
      return [s*(.004+.018*Math.sqrt(Math.max(0,1-(2*v-1)**2))),y,z];
    },step,(p,n)=>{
      const [,y,z]=p,part=y<fin.hinge||z>fin.horn?planeParts.rudder:0;
      if((Math.abs(y-fin.hinge)<.007&&z<fin.horn)||(Math.abs(z-fin.horn)<.006&&y>fin.hinge))return [rgb('120f0e'),0,.98,0];
      const band=z>2.16&&z<2.31||Math.abs(z-2.115)<.014||Math.abs(z-2.355)<.014;
      return [scaleC(coat(band?white:orange,[n[0],0,.25],.98),1-.03*Math.cos(TAU*z/.21)),12,.98,part];
    },{face:[s,0,0],thick:.003});
    out.part=planeParts.rudder;
    for(let z=1.42;z<2.5;z+=.21){if(due())yield;const [,back]=finEdges(z);line(out,[[s*.022,fin.hinge-.02,z],[s*.012,back+.03,z]],.008,scaleC(orange,1.07),12,()=>[s,0,0],step)}
    out.part=0;
    // Bracing wires: fin to tailplane, tailplane to the fuselage's bottom.
    line(out,[[s*.02,-4.52,2.12],[s*.98,-4.48,stab.z+.03]],.004,steel,0,()=>[0,-1,0],fine);
    line(out,[[s*.98,-4.48,stab.z-.03],[s*.05,-4.50,1.30]],.004,steel,0,()=>[0,-1,0],fine);
    // Elevator and rudder horns.
    box(out,[s*.10,stab.hinge-.07,stab.z-.09],[s*.115,stab.hinge-.02,stab.z],detail*1.6,()=>[rgb('3c3c3a'),0]);
  }
  // Tail wheel: a leaf spring, a fork and a small solid tyre.
  out.kind='tailwheel';
  {
    const axle=[0,tail.y,tail.hub];
    for(const dz of [0,.012,.024]){if(due())yield;line(out,[[0,-4.32,1.262+dz],[0,-4.52,1.14+dz*.6]],.022-dz*.3,rgb('2d2f31'),0,()=>[0,-.5,-1],fine);}
    for(const s of [-1,1]){if(due())yield;tube(out,[[s*.035,-4.52,1.15],[s*.035,tail.y,tail.hub]],.008,steel,fine);}
    revolve(out,[-.03,tail.y,tail.hub],[.03,tail.y,tail.hub],t=>tail.r*(1-.5*(2*t-1)**4),detail*1.6,()=>[rubber,0]);
    for(const s of [-1,1]){if(due())yield;roundFace(out,[s*.031,tail.y,tail.hub],[s,0,0],tail.r*.62,detail*1.5,(p)=>[Math.hypot(p[1]-tail.y,p[2]-tail.hub)<.02?alloyDark:alloy,0]);}
  }
  // --- lights and aerials ---
  out.kind='light';
  for(const s of [-1,1]){if(due())yield;
    const tipAt=wingPoint(s*(W.semi-.035),.42,0),c=s<0?rgb('b4261c'):rgb('1e8a4a');
    ellipsoid(out,add(tipAt,[s*.03,0,0]),[.035,.06,.03],detail*1.3,()=>[c,1]);
    box(out,[tipAt[0]-.02,tipAt[1]-.075,tipAt[2]-.012],[tipAt[0]+.02,tipAt[1]+.075,tipAt[2]+.012],detail*1.6,(p,n)=>[polish(n),0]);
    out.push({p:add(tipAt,[s*.05,0,0]),a:[1,0,0],b:[0,1,0],n:[0,0,1],s:[.075,.075,.075],c:s<0?[1,.2,.12]:[.16,.95,.46],material:4,opacity:.9,kind:'glow',part:0});
    // The light the lamp throws on its own wing tip.
    out.push({p:add(wingPoint(s*(W.semi-.38),.42,1),[0,0,.004]),a:[1,0,0],b:[0,1,0],n:[0,0,1],s:[.24,.24,.004],c:s<0?[1,.2,.12]:[.16,.95,.46],material:4,opacity:.12,kind:'glow',part:0});
    // Strobe beside it.
    ellipsoid(out,add(tipAt,[s*.02,-.10,0]),[.022,.03,.022],detail*1.3,()=>[rgb('e9edf0'),0]);
    out.push({p:add(tipAt,[s*.03,-.10,0]),a:[1,0,0],b:[0,1,0],n:[0,0,1],s:[.2,.2,.2],c:[1,1,1],material:4,opacity:1,kind:'glow',part:planeParts.strobe});
  }
  // White tail light under the rudder, red beacon on the fin.
  ellipsoid(out,[0,-4.745,1.40],[.022,.035,.022],detail*1.3,()=>[rgb('d8dde0'),1]);
  out.push({p:[0,-4.78,1.40],a:[1,0,0],b:[0,1,0],n:[0,0,1],s:[.1,.1,.1],c:[1,.96,.86],material:4,opacity:.9,kind:'glow',part:0});
  ellipsoid(out,[0,-4.62,fin.top+.02],[.03,.035,.035],detail*1.3,()=>[rgb('b4261c'),1]);
  out.push({p:[0,-4.62,fin.top+.035],a:[1,0,0],b:[0,1,0],n:[0,0,1],s:[.13,.13,.13],c:[1,.16,.1],material:4,opacity:1,kind:'glow',part:planeParts.beacon});
  // Aerials: a blade on the roof, a whip on the spine, a wire from the roof to the fin.
  out.kind='aerial';
  box(out,[-.006,-.86,2.07],[.006,-.72,2.30],detail*1.6,(p,n)=>[rgb('e6e2d8'),0]);
  tube(out,[[0,-2.05,section(-2.05)[2]],[0,-2.36,section(-2.05)[2]+.52]],.005,rgb('2a2a2a'),fine);
  line(out,[[0,-.80,2.30],[0,-4.40,2.50]],.003,steel,0,()=>[1,0,0],fine*1.5);
  // Venturi on the right side of the cowl.
  tube(out,[[.50,.98,1.22],[.515,.86,1.22]],.016,alloy,fine,true);

  // --- undercarriage ---
  out.kind='gear';
  for(const s of [-1,1]){if(due())yield;
    const axle=[s*.90,mainY,.40],front=[s*.50,.98,.935],rear=[s*.50,.22,.905],belly=[s*.10,.56,.90];
    strut(out,front,axle,.04,.016,orange,step*.9);
    strut(out,rear,axle,.04,.016,orange,step*.9);
    // Shock strut with its bungee cover, axle stub, brake disc and caliper, brake line.
    tube(out,[axle,belly],.013,steel,fine);
    tube(out,[lerp3(axle,belly,.38),lerp3(axle,belly,.72)],.03,rgb('26272a'),fine);
    tube(out,[[s*.86,mainY,wheelRadius],[s*.97,mainY,wheelRadius]],.022,steel,fine);
    roundFace(out,[s*.935,mainY,wheelRadius],[s,0,0],.135,detail*1.6,(p)=>{const r=Math.hypot(p[1]-mainY,p[2]-wheelRadius);return [r<.05?alloyDark:mixC(rgb('5a5d61'),rgb('8b8e92'),Math.abs(Math.sin(r*160))),0]});
    box(out,[s*.93-.02,mainY-.045,wheelRadius+.09],[s*.93+.02,mainY+.045,wheelRadius+.15],detail*1.6,()=>[rgb('8e2a1f'),0]);
    line(out,[[s*.925,mainY+.02,wheelRadius+.15],lerp3(axle,front,.2),lerp3(axle,front,.95)].map((p,i)=>i?[p[0]-s*.012,p[1]+.03,p[2]+.01]:p),.004,rubber,0,()=>[s,.5,0],fine);
    // A step on the front leg.
    box(out,[Math.min(s*.62,s*.74),.80,.60],[Math.max(s*.62,s*.74),.90,.612],detail*1.8,()=>[rgb('2f3032'),0]);
  }

  // --- cabin ---
  out.kind='interior';out.part=planeParts.cabin;
  // Floor, firewall, side panels and the baggage shelf.
  patch(out,(u,v)=>[mix(-.53,.53,u),mix(-1.42,.70,v),.935],step*1.2,(p)=>[scaleC(interior,.55+.1*hash(Math.floor(p[1]*14),0)),0],{face:[0,0,1],crisp:false});
  patch(out,(u,v)=>[mix(-.50,.50,u),.70,mix(.95,1.50,v)],step*1.2,()=>[scaleC(interior,.5),0],{face:[0,-1,0],crisp:false});
  patch(out,(u,v)=>[mix(-.50,.50,u),mix(-1.40,-.62,v),1.34],step*1.2,()=>[scaleC(interior,.75),0],{face:[0,0,1],crisp:false});
  patch(out,(u,v)=>[mix(-.52,.52,u),-.60,mix(.95,1.34,v)],step*1.2,()=>[scaleC(interior,.6),0],{face:[0,1,0],crisp:false});
  for(const s of [-1,1]){if(due())yield;patch(out,(u,v)=>{const y=mix(-.56,.66,u),z=mix(.96,1.47,v);return [s*(halfWidth(y,z)-.012),y,z]},step*1.2,(p)=>[scaleC(interior,.85+.08*Math.sin(p[1]*40)),0],{face:[-s,0,0],crisp:false});}
  // The panel: glare shield, six flight instruments before the pilot, engine gauges,
  // a radio and a row of switches.
  const panelY=.50;
  patch(out,(u,v)=>[mix(-.50,.50,u),panelY,mix(1.27,1.62,v)],inner*1.2,()=>[panelGrey,0],{face:[0,-1,0],crisp:false,thick:.003});
  patch(out,(u,v)=>[mix(-.52,.52,u),mix(panelY-.10,.70,v),1.628+.02*(1-v)],inner*1.6,()=>[rgb('1a1a1b'),0],{face:[0,0,1],crisp:false});
  const dial=(x,z,r,needle,glow=true)=>{
    const c=[x,panelY-.004,z];
    roundFace(out,c,[0,-1,0],r,innerDetail,(p)=>[Math.hypot(p[0]-x,p[2]-z)>r*.8&&hash(Math.round(Math.atan2(p[2]-z,p[0]-x)*6),r)>.45?rgb('d8d5cc'):rgb('0c0c0d'),0]);
    ring(out,[x,panelY-.006,z],[0,-1,0],r,.004,rgb('6a6c6e'),0,innerDetail);
    line(out,[[x,panelY-.008,z],[x+r*.72*Math.cos(needle),panelY-.008,z+r*.72*Math.sin(needle)]],.003,rgb('f1ede2'),0,()=>[0,-1,0],innerDetail);
    if(glow)out.push({p:[x,panelY-.012,z],a:[1,0,0],b:[0,0,1],n:[0,-1,0],s:[r*.9,r*.9,.004],c:[.91,.66,.31],material:4,opacity:.3,kind:'interior',part:0});
  };
  [[-.385,1.535,2.2],[-.27,1.535,1.2],[-.155,1.535,.4],[-.385,1.415,2.9],[-.27,1.415,1.57],[-.155,1.415,3.4]].forEach(([x,z,a])=>dial(x,z,.046,a));
  [[.10,1.55,1],[.185,1.55,2.4],[.27,1.55,.7],[.355,1.55,2.0],[.44,1.55,1.3]].forEach(([x,z,a])=>dial(x,z,.03,a,false));
  box(out,[-.085,panelY-.012,1.37],[.045,panelY,1.59],innerDetail*1.5,(p,n)=>n[1]<-.5?[p[2]>1.50&&p[2]<1.57&&Math.abs(p[0]+.02)<.05?rgb('3fb07a'):rgb('161718'),p[2]>1.50&&p[2]<1.57&&Math.abs(p[0]+.02)<.05?4:0]:[rgb('161718'),0]);
  for(let k=0;k<9;k++){if(due())yield;box(out,[.09+k*.045,panelY-.022,1.335],[.105+k*.045,panelY,1.365],innerDetail*1.6,()=>[k%3?rgb('c9c6bd'):rgb('b4261c'),0]);}
  // Compass on the glare shield.
  ellipsoid(out,[0,panelY-.02,1.675],[.04,.035,.035],innerDetail*1.5,(p,n)=>[n[1]<-.3?rgb('e8e2cf'):rgb('151516'),0]);
  // Rudder pedals, sticks (they move with the controls), the throttle on the left wall.
  for(const x of [-.27,.27]){if(due())yield;
    for(const dx of [-.11,.11]){if(due())yield;box(out,[x+dx-.04,.56,.98],[x+dx+.04,.585,1.09],innerDetail*1.8,()=>[rgb('8b8d8f'),0]);}
    out.part=planeParts.stick;
    tube(out,[[x,.22,.94],[x,.20,1.30]],.011,rgb('1d1e20'),inner);
    tube(out,[[x,.20,1.30],[x,.185,1.42]],.019,rgb('101011'),inner);
    out.part=planeParts.cabin;
  }
  box(out,[-.535,.20,1.40],[-.50,.36,1.46],innerDetail*1.6,()=>[rgb('2b2c2e'),0]);
  tube(out,[[-.515,.28,1.44],[-.50,.24,1.53]],.008,alloy,inner,true);
  ellipsoid(out,[-.50,.235,1.545],[.02,.02,.02],innerDetail,()=>[rgb('16171a'),0]);
  // Seats: leather with an orange stripe, harness.
  out.kind='seat';
  for(const x of [-.27,.27]){if(due())yield;
    box(out,[x-.215,-.36,1.075],[x+.215,.06,1.13],inner*1.3,(p,n)=>[scaleC(Math.abs(p[0]-x)<.05?scaleC(orange,.8):leather,.8+.25*Math.max(0,n[2])),0]);
    patch(out,(u,v)=>[x+mix(-.21,.21,u),-.36-.11*v-.012,1.10+.60*v],inner*1.3,(p,n,u,v)=>[scaleC(Math.abs(p[0]-x)<.05?scaleC(orange,.8):leather,.7+.2*Math.sin(v*38)**2),0],{face:[0,-1,.2],crisp:false});
    patch(out,(u,v)=>[x+mix(-.21,.21,u),-.36-.11*v+.03,1.10+.60*v],inner*1.3,(p,n,u,v)=>[scaleC(Math.abs(p[0]-x)<.05?scaleC(orange,.85):leather,.9+.2*Math.sin(v*38)**2),0],{face:[0,1,-.2],crisp:false});
  }
  // --- the two people of the car: caps, headsets, sunglasses; the pilot's right hand
  // on the stick, the left on the throttle ---
  out.kind='crew';
  const person=(x,jacket,trousers,face,pilot)=>{
    const hip=[x,-.22,1.19],chest=[x,-.36,1.66],head=[x,-.325,1.815];
    // Torso: wider at the shoulders, a zip and a collar.
    patch(out,(u,v)=>{
      const a=TAU*u,c=lerp3(hip,chest,v),rx=mix(.165,.205,v**.7)*(v>.93?1-(v-.93)*5:1),ry=mix(.115,.105,v);
      return [c[0]+rx*Math.cos(a),c[1]+ry*Math.sin(a),c[2]];
    },inner,(p,n,u,v)=>{
      const front=n[1]>.5;
      if(front&&Math.abs(p[0]-x)<.008)return [rgb('c8c4b8'),0];
      // Harness straps over the shoulders.
      if(front&&Math.abs(Math.abs(p[0]-x)-.085)<.02)return [rgb('1a1a1c'),0];
      if(v>.9)return [scaleC(jacket,1.25),0];
      return [scaleC(jacket,.8+.22*Math.max(0,n[2])+.12*n[1]+.06*Math.sin(p[2]*90)),0];
    },{crisp:false,face:p=>[p[0]-x,p[1]+.3,0]});
    // Neck and head: face, sunglasses, a cap with its peak, the headset.
    limb(out,[x,-.35,1.66],[x,-.335,1.75],.05,.047,inner,face);
    ellipsoid(out,head,[.082,.098,.108],innerDetail*1.25,(p,n,l)=>{
      if(l[2]>.34||(l[2]>.1&&l[1]<-.2))return [scaleC(pilot?white:rgb('3b3f46'),.8+.25*Math.max(0,n[2])),0];
      if(l[1]>.45&&l[2]>-.02&&l[2]<.26&&Math.abs(l[0])<.85)return [rgb('0e0f11'),0];
      if(l[1]<-.1&&l[2]>-.5)return [scaleC(rgb('2b2018'),.8+.3*hash(p[0]*90,p[2]*70)),0];
      if(l[1]>.5&&l[2]<-.38&&l[2]>-.5&&Math.abs(l[0])<.3)return [scaleC(face,.62),0];
      return [scaleC(face,.82+.2*Math.max(0,n[2])+.1*n[1]),0];
    });
    patch(out,(u,v)=>[head[0]+mix(-.075,.075,u),head[1]+.07+.10*v,head[2]+.045-.02*v],innerDetail*1.4,()=>[scaleC(pilot?white:rgb('3b3f46'),.7),0],{face:[0,0,1],thick:.004});
    for(const s of [-1,1])ellipsoid(out,[head[0]+s*.088,head[1]-.005,head[2]-.012],[.026,.042,.05],innerDetail*1.3,(p,n)=>[scaleC(rgb('2f4a37'),.75+.3*Math.max(0,n[2])),0]);
    tube(out,Array.from({length:9},(_,k)=>{const a=Math.PI*k/8;return [head[0]+.094*Math.cos(a),head[1]-.01,head[2]+.118*Math.sin(a)+.01]}),.008,rgb('1c1c1e'),innerDetail*1.5);
    tube(out,[[head[0]-.088,head[1]+.02,head[2]-.04],[head[0]-.045,head[1]+.10,head[2]-.06]],.004,rgb('1c1c1e'),innerDetail*1.5);
    // Arms and legs.
    const arm=(s,elbow,hand)=>{
      const shoulder=[x+s*.185,-.355,1.615];
      limb(out,shoulder,elbow,.055,.045,inner,jacket);
      limb(out,elbow,hand,.044,.036,inner,jacket);
      ellipsoid(out,hand,[.04,.045,.035],innerDetail*1.3,(p,n)=>[scaleC(face,.8+.25*Math.max(0,n[2])),0]);
    };
    if(pilot){arm(1,[x+.20,-.10,1.40],[x+.03,.165,1.43]);arm(-1,[x-.22,-.06,1.42],[-.485,.22,1.53])}
    else{arm(1,[x+.22,-.12,1.38],[x+.10,.10,1.30]);arm(-1,[x-.22,-.12,1.38],[x-.10,.10,1.30])}
    for(const s of [-1,1]){
      const knee=[x+s*.115,.19,1.245],foot=[x+s*.115,.52,1.02];
      limb(out,[x+s*.085,-.20,1.185],knee,.075,.058,inner,trousers);
      limb(out,knee,foot,.055,.045,inner,trousers);
      box(out,[foot[0]-.045,foot[1]-.04,foot[2]-.05],[foot[0]+.045,foot[1]+.10,foot[2]+.03],innerDetail*1.8,(p,n)=>[scaleC(rgb('2a2420'),.8+.3*Math.max(0,n[2])),0]);
    }
  };
  person(-.27,navy,rgb('3b3d42'),tan,true);
  person(.27,khaki,rgb('4a4338'),tan2,false);
  out.part=0;

  // On its wheels, in the car's frame.
  for(const s of out){if(due())yield;s.p=toCar(s.p);s.a=turn(s.a);s.b=turn(s.b);s.n=turn(s.n)}
  return out;
}

// ---- pairing with the rally car ------------------------------------------------------
// The part of the plane each rally splat belongs to by its name; null for the light cones
// and the brake glow, which keep partners of their own.
const partKinds={shell:'fuselage',ends:'fuselage',valance:'fuselage',arches:'gear',sill:'fuselage',door:'fuselage',livery:'fuselage',cabin:'roof',
  headlamp:'lamp',roofLamps:'wing',tailPanel:'tail',plate:'tail',lid:'tail',nose:'cowl',spoiler:'tail',
  bumpers:'cowl',shut:'strut',mirror:'strut',seats:'seat',floor:'interior',exhaust:'engine',brakeGlow:null,beam:null};
function rallyKinds(car,base){
  const kinds=new Array(car.count).fill('strut');
  for(const part of car.parts){
    let kind=partKinds[part.name];
    if(kind==='lamp')kind+=part.side;
    for(let i=part.first;i<part.first+part.count;i++){
      const k=i*formFloats,material=base[k+15];
      kinds[i]=kind;
      if(part.name==='cabin'&&(material===13||material===14))kinds[i]='glass';
      if(part.name==='door'&&(base[k+1]-.11)**2+(base[k+2]-.714)**2<.176**2)kinds[i]='roundel'+part.side;
    }
  }
  car.wheels.forEach((wheel,n)=>{for(let i=wheel.first;i<wheel.first+wheel.count;i++)kinds[i]=n<2?'wheel'+n:n===2?'tailwheel':'gear'});
  return kinds;
}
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
// Builds the plane with a spacing that uses about `share` of `count` splats.
let lastStep=.0325;
function* fittedPlane(count,share=.985){
  let step=lastStep,plane=yield* planeSteps(step);
  for(let k=0;k<8&&(plane.length>count||plane.length<(share-.02)*count);k++){
    if(due())yield;
    step*=Math.pow(plane.length/(share*count),.6);
    plane=yield* planeSteps(step);
  }
  lastStep=step;
  if(plane.length>count)throw Error(`Das Flugzeug braucht ${plane.length} Splats, das Auto hat nur ${count}.`);
  return plane;
}
// ---- the change ---------------------------------------------------------------------------
// Car and plane are too unlike for parts to slide into one another: every splat is the car
// at its place there behind a seam, and the plane at its place there in front of it
// (planeShader). The seam is a plane across the vehicle that runs aft at one speed, from
// the car's nose (`from`, y in the car's frame) to the plane's tail (`to`):
//   - the plane's nose, which reaches further forward than the car's, is pushed out of the
//     seam while it eats into the car: the plane is drawn `nose` metres aft at first and
//     slides to its place within the share `noseBy` of the change;
//   - through the car the seam leaves the fuselage in front of it and the car behind it;
//   - behind the car's tail it prints the rear fuselage and the tail surfaces;
//   - wings and struts (wing: further out than `side`, between `behind` and `ahead`) need
//     the seam past their station and a second seam that runs out along the span, from
//     `from` at the share `start` (the seam at the wing's leading edge) to `to` at `by`;
//   - the front wheels slide out to the main gear's track within the share `hubsBy`.
// The way back is the same played backwards.
const wingLead=toCar(wingPoint(W.root,0,0))[1];
const changeWay={from:2.13,to:-4.78};
export const planeChange=Object.freeze({...changeWay,nose:.44,noseBy:.14,hubsBy:.14,
  wing:Object.freeze({from:.50,to:5.17,start:(changeWay.from-wingLead-.03)/(changeWay.from-changeWay.to),by:.96,side:.62,ahead:.95,behind:-1.6}),
  // The middle of the fuselage's section and the wing's chord line: z = [0] + [1]*y.
  axis:(()=>{const a=toCar([0,1.2,1.36]),b=toCar([0,-4.2,1.42]),k=(b[2]-a[2])/(b[1]-a[1]);return Object.freeze([a[2]-k*a[1],k])})(),
  chord:(()=>{const a=toCar(wingPoint(2,.1,0)),b=toCar(wingPoint(2,.9,0)),k=(b[2]-a[2])/(b[1]-a[1]);return Object.freeze([a[2]-k*a[1],k])})()});
const C=planeChange;
const seamAt=e=>mix(C.from,C.to,e),noseShift=e=>C.nose*(1-smooth(0,C.noseBy,e));
const isWing=p=>Math.abs(p[0])>C.wing.side&&p[1]<C.wing.ahead&&p[1]>C.wing.behind;
// The share of the change at which the car lets go of a splat at y, and at which the
// plane needs its splat at p.
const releaseAt=y=>clamp((C.from-y)/(C.from-C.to),0,1);
function needAt(p){
  let lo=0,hi=1;
  for(let k=0;k<26;k++){const m=(lo+hi)/2;if(p[1]-noseShift(m)-seamAt(m)>0)hi=m;else lo=m}
  return isWing(p)?Math.max(hi,C.wing.start+(C.wing.by-C.wing.start)*clamp((Math.abs(p[0])-C.wing.from)/(C.wing.to-C.wing.from),0,1)):hi;
}
// The front wheels' share of their way out to the main gear's track at share t of the change.
export const planeHubShare=t=>smooth(0,C.hubsBy,t);

// The records of the plane for the splats of the rally car (`base`: its records as they lie
// in the store; `sports`: those of the sports car, which changes into the plane too).
// Returns {records, partner, count, deficit}: partner[i] is the plane splat rally splat i
// becomes (-1: none, it is gone behind the seam; -2: a light cone, a glow or a main wheel's
// splat, which stays what it is), count the number of splats the plane shows. No splat may be
// wanted by car and plane at once, or one of them would show a hole: a plane splat takes
// the car splat the seam let go last before it is needed itself (so stations correspond).
// deficit counts the plane splats for which the car had none to give in time (0).
export function makePlaneTargets(car,base,sports=null){return finishSteps(planeTargetSteps(car,base,sports))}
// makePlaneTargets in steps (steps.js).
function* planeTargetSteps(car,base,sports=null){
  const count=car.count,records=new Float32Array(count*formFloats),partner=new Int32Array(count).fill(-1);
  const kinds=rallyKinds(car,base),free=[];
  for(let i=0;i<count;i++)if(kinds[i]!==null&&!kinds[i].startsWith('wheel'))free.push(i);
  const plane=yield* fittedPlane(free.length);yield;
  const let_go=new Float32Array(count);
  for(const i of free){
    const k=i*formFloats;
    let_go[i]=releaseAt(base[k+1]);
    if(sports&&sports[k+3]>0&&sports[k+4]>0)let_go[i]=Math.max(let_go[i],releaseAt(sports[k+1]));
  }
  free.sort((a,b)=>let_go[a]-let_go[b]);
  yield;
  const need=plane.map(s=>needAt(s.p)),wanted=plane.map((_,j)=>j).sort((a,b)=>need[a]-need[b]);
  const stack=[],short=[];
  let next=0;
  for(const j of wanted){
    while(next<free.length&&let_go[free[next]]<=need[j])stack.push(free[next++]);
    if(stack.length)partner[stack.pop()]=j;else short.push(j);
  }
  // What the car could not give in time is taken from its underside.
  if(short.length){
    const rest=[...stack,...free.slice(next)].sort((a,b)=>base[a*formFloats+2]-base[b*formFloats+2]);
    short.forEach((j,m)=>{partner[rest[m]]=j});
  }
  for(let i=0;i<count;i++){
    const k=i*formFloats,b=partner[i];
    if(b>=0){
      const s=plane[b];
      records.set([...s.p,s.opacity,Math.max(s.s[0],.0015),Math.max(s.s[1],.0015),Math.max(s.s[2],.0015),
        (far+s.part)*modeStep+1,...rotationOf(s.a,s.b,s.n),...s.c,s.material],k);
    }else if(kinds[i]!==null&&!kinds[i].startsWith('wheel')){
      // No part of the plane: the splat stays where it is and is gone behind the seam.
      records.set(base.subarray(k,k+formFloats),k);
      records[k+3]=records[k+4]=records[k+5]=records[k+6]=0;records[k+7]=far*modeStep+1;
    }
  }
  // The front wheels are the main wheels as they are, on the plane's wider track.
  car.wheels.forEach((wheel,n)=>{
    if(n>1)return;
    for(let i=wheel.first;i<wheel.first+wheel.count;i++){
      const k=i*formFloats;
      records.set(base.subarray(k,k+formFloats),k);
      for(let d=0;d<3;d++)records[k+d]+=planeLines.hubs[n][d]-wheelLayout[n].pivot[d];
      partner[i]=-2;
    }
  });
  // The headlamps' light cones start at the landing lights; the brake glow is not needed.
  for(const part of car.parts){
    if(part.name==='beam')for(let i=part.first;i<part.first+part.count;i++){
      const k=i*formFloats;
      records.set(base.subarray(k,k+formFloats),k);
      records[k]+=part.side*(planeLines.lamp[0]-lampMount.x);records[k+1]+=planeLines.lamp[1]-lampMount.y;records[k+2]+=planeLines.lamp[2]-lampMount.z;
      records[k+7]=far*modeStep+1;partner[i]=-2;
    }else if(part.name==='brakeGlow')for(let i=part.first;i<part.first+part.count;i++){
      const k=i*formFloats;
      records.set(base.subarray(k,k+formFloats),k);
      records[k+3]=records[k+4]=records[k+5]=records[k+6]=0;records[k+7]=far*modeStep+1;partner[i]=-2;
    }
  }
  return {records,partner,count:plane.length,deficit:short.length};
}

// The seam's colours and the share of the splats near it that close the cut as a glowing
// membrane (sparks.share); the way of the wave itself is only used by legs to other forms.
export const planeWave=morphWave({from:[0,C.from,0],to:[0,C.to,0],width:.075,margin:.03,wobble:.006,wobbleCell:.18,
  seam:{core:[1,.957,.84],edge:[1,.50,.16],strength:1,width:1},sparks:{share:.2,colour:[1,.69,.376]}});
export const planeSeconds={out:1.5,back:1.5};
export const planeName='plane';

// Adds the plane to the forms of the player's car (makePlayerCar in sports-car.js), before
// the renderer is made. Returns the number of the form.
export function addPlaneForm(car){return finishSteps(planeFormSteps(car))}
// addPlaneForm in steps (steps.js), for the loading screen.
export function* planeFormSteps(car){
  const base=car.morph.forms[0].records,sports=car.morph.forms.find(f=>f.name==='sports')?.records??null;
  const {records,partner,count,deficit}=yield* planeTargetSteps(car,base,sports);
  const number=car.morph.add({name:planeName,records,partner,shown:count,wave:planeWave,hubs:planeLines.hubs});
  car.morph.forms[number].deficit=deficit;
  return number;
}

// ---- the shader -----------------------------------------------------------------------------
// GLSL for the car's morph hooks (sports-car.js):
//   declarations  the uniforms, the poses of the moving parts and the plane's own blend
//   special       first thing in morphSplat
// Between a car and the plane a splat shows the car until the cut has passed its place on
// the car, and the plane once the cut (for the wings: the spanwise seam too) has passed
// its place on the plane; a share of the splats near the cut lie flat in it as the glowing
// sheet. planeSided, planeCabin and planeVeil tell render.js which splats are one-sided
// skins, contents of the cabin (seen through the openings only) and the propeller's blur.
const v3=a=>`vec3(${a.map(v=>v.toFixed(4)).join(',')})`;
const g=v=>v.toFixed(4);
const H=planeLines;
export const planeShader={
declarations:`
// The plane (plane-form.js): the number of its form (-1: none), its share in the car's
// shape and in a splat's look: planeLook.x+planeLook.y*morphLocal.
// planeAnim: propeller angle, share of the blurred disc, aileron (roll to the right), elevator (nose down);
// planeAnim2: rudder (nose right), flaps, seconds for the beacon, spare.
uniform int planeForm;
uniform float planeMorph;
uniform vec2 planeLook;
uniform vec4 planeAnim,planeAnim2;
float planeLocal=0.;
// Whether a splat of the plane is a skin that is seen from its outer side only (render.js).
float planeSided=0.;
// Whether it belongs to the cabin's contents, which are seen through the openings only.
float planeCabin=0.;
// Whether it belongs to the blur of the propeller, a thin veil (render.js).
float planeVeil=0.;
void planeHinge(inout vec3 p,inout vec4 q,vec3 at,vec3 axis,float angle){
  vec3 r=p-at;
  p=at+r*cos(angle)+cross(axis,r)*sin(angle)+axis*dot(axis,r)*(1.-cos(angle));
  q=morphTurn(vec4(cos(angle*.5),axis*sin(angle*.5)),q);
}
// Sets a splat of the plane's record as its moving part stands.
void planePose(float part,inout vec4 p,inout vec4 s,inout vec4 q,inout vec4 c){
  if(part<.5)return;
  float side=p.x<0.?-1.:1.;
  if(part<1.5){
    planeHinge(p.xyz,q,${v3(H.prop.hub)},${v3(H.prop.axis)},planeAnim.x);
    // The blades thin out as they blur; the spinner stays.
    if(length(cross(p.xyz-${v3(H.prop.hub)},${v3(H.prop.axis)}))>.17)p.w*=1.-.93*planeAnim.y;
  }else if(part<2.5)planeHinge(p.xyz,q,vec3(side,1,1)*${v3(H.aileron.at)},vec3(side,1,1)*${v3(H.aileron.axis)},-planeAnim.z);
  else if(part<3.5)planeHinge(p.xyz,q,vec3(side,1,1)*${v3(H.flap.at)},vec3(side,1,1)*${v3(H.flap.axis)},planeAnim2.y*side);
  else if(part<4.5)planeHinge(p.xyz,q,${v3(H.elevator.at)},vec3(1,0,0),planeAnim.w);
  else if(part<5.5)planeHinge(p.xyz,q,${v3(H.rudder.at)},${v3(H.rudder.axis)},planeAnim2.x);
  else if(part<6.5){planeHinge(p.xyz,q,${v3(H.prop.hub)},${v3(H.prop.axis)},planeAnim2.z*2.3);p.w*=planeAnim.y;}
  else if(part<7.5)p.w*=smoothstep(.86,.9,fract(planeAnim2.z*.8))*(1.-smoothstep(.96,1.,fract(planeAnim2.z*.8)));
  else if(part<8.5){float f=fract(planeAnim2.z*.9);p.w*=step(.0,f)*(step(f,.035)+step(.11,f)*step(f,.145));}
  else if(part<9.5){
    planeHinge(p.xyz,q,vec3(p.x,${H.stick.at[1].toFixed(4)},${H.stick.at[2].toFixed(4)}),vec3(1,0,0),-planeAnim.w*.5);
    planeHinge(p.xyz,q,vec3(p.x,${H.stick.at[1].toFixed(4)},${H.stick.at[2].toFixed(4)}),${v3(H.forward)},planeAnim.z*.6);
  }
}
`,
special:`  // The plane (plane-form.js): its moving parts as they stand; then, with a car at the
  // other end, its own blend.
  if(planeForm>0&&(morphFormA==planeForm||morphFormB==planeForm)){
    bool planeB=morphFormB==planeForm;
    float slot=planeB?modeB:modeA,part=mod(slot,${far}.);
    vec3 planeRest=planeB?p2.xyz:p.xyz;
    // Everything but the propeller's disc and the glows of beacon and strobes has an outer side.
    planeSided=part>5.5&&part<8.5?0.:1.;
    planeCabin=part>8.5&&part<10.5?1.:0.;
    planeVeil=part>5.5&&part<6.5?1.:0.;
    if(planeB)planePose(part,p2,s2,q2,c2);else planePose(part,p,s,q,surface);
    modeA=0.;modeB=0.;
    int other=planeB?morphFormA:morphFormB;
    if(other<2){
      // Car and plane (planeChange): a seam across the vehicle runs aft; behind it stands
      // the car, in front of it the plane, whose nose is pushed out of the seam at first.
      // Wings and struts wait for a second seam that runs out along the span. The cut is
      // closed by a glowing membrane: a share of the splats lies flat in the seam's plane
      // while it is near them, between the section's middle and their place on the skin.
      float e=morphT,ys=mix(${g(C.from)},${g(C.to)},e),shift=${g(C.nose)}*(1.-smoothstep(0.,${g(C.noseBy)},e));
      float alive=smoothstep(0.,.03,e)*(1.-smoothstep(.97,1.,e));
      if(surface.a==float(M_headlampBeam)||surface.a==float(M_brakeGlow)){
        // The light cones move to the landing lights, the brake glow goes out.
        float tc=smoothstep(0.,.3,e);
        p=mix(p,p2,tc);s.xyz=mix(s.xyz,s2.xyz,tc);
        morphLocal=tc;morphTravel=tc;
        return;
      }
      bool wheelA=s.w>=5.,wheelB=typeB>=5.;
      if(wheelA&&wheelB){
        // A front wheel is a main wheel: it slides out with its hub (render.js sets the pivots alike).
        int w=int(s.w)-5;
        vec3 hubA=wheelHubs[w],hubB=wheelHubs[4+w];
        float tw=smoothstep(0.,${g(C.hubsBy)},e);
        p.xyz=mix(hubA,hubB,tw)+mix(p.xyz-hubA,p2.xyz-hubB,tw);p.w=mix(p.w,p2.w,tw);
        s.xyz=mix(s.xyz,s2.xyz,tw);
        q=normalize(mix(q,dot(q,q2)<0.?-q2:q2,tw));
        morphLocal=smoothstep(.45,.55,tw);morphTravel=tw;
        surface.rgb=mix(surface.rgb,c2.rgb,morphLocal);
        return;
      }
      if(wheelA!=wheelB){
        // A rear wheel leaves its hub as it stands (steered, turned, sprung).
        int w=int(wheelA?s.w:typeB)-5;
        mat4 pose=wheelPose[w];
        float steer=atan(-pose[0][1],pose[0][0]),roll=atan(-pose[1][2],pose[2][2]);
        vec4 turned=morphTurn(vec4(cos(steer*.5),0,0,-sin(steer*.5)),vec4(cos(roll*.5),-sin(roll*.5),0,0));
        vec3 hub=wheelHubs[wheelA?w:4+w],spring=vec3(0,0,pose[3].w);
        if(wheelA){p.xyz=hub+spring+mat3(pose)*(p.xyz-hub);q=morphTurn(turned,q);s.w=1.;}
        else{p2.xyz=hub+spring+mat3(pose)*(p2.xyz-hub);q2=morphTurn(turned,q2);typeB=1.;}
      }
      bool wing=abs(planeRest.x)>${g(C.wing.side)}&&planeRest.y<${g(C.wing.ahead)}&&planeRest.y>${g(C.wing.behind)};
      float xs=mix(${g(C.wing.from)},${g(C.wing.to)},clamp((e-${g(C.wing.start)})/${g(C.wing.by-C.wing.start)},0.,1.));
      float spanLeft=xs-abs(planeRest.x),past=planeRest.y-shift-ys;
      float shown=p2.w>0.?(wing?min(past,spanLeft):past):-1.,carShown=p.w>0.?ys-p.y:-1.;
      vec3 pb=p2.xyz-vec3(0,shift,0);
      uint dice=h&1023u;
      float f=sqrt(float((h>>10)&1023u)/1023.);
      float nearPlane=p2.w>0.&&!wing?abs(past):9.,nearCar=p.w>0.?abs(carShown):9.;
      if(float(dice)<morphSpark.a&&min(nearPlane,nearCar)<.26&&alive>0.){
        // The membrane across the body.
        float d=min(nearPlane,nearCar);
        bool mine=nearPlane<nearCar;
        vec2 at=mine?pb.xz:p.xz;
        // One middle for both sections while the car has one here, so the membrane bridges them.
        float axis=${g(C.axis[0])}+${g(C.axis[1])}*ys,mid=mix(axis,.5*(.66+axis),smoothstep(-2.3,-2.,ys)),fade=(1.-smoothstep(.12,.26,d))*alive;
        float wide=(abs(at.x)>1.15?.045:.095)*(1.-.3*f);
        p=vec4(at.x*f*.97,ys,mix(mid,at.y,f*.97),.9);
        s=vec4(vec3(wide,.004,wide)*fade,1.);q=vec4(1.,0.,0.,0.);
        surface=vec4(morphSeamEdge.rgb*.55,0.);
        morphLocal=1.;morphTravel=1.;
        morphGlow=mix(morphSeamEdge.rgb*.95,morphSeamCore.rgb*1.35,f*f)*morphSeamCore.a*fade;
        return;
      }
      float zc=${g(C.chord[0])}+${g(C.chord[1])}*planeRest.y;
      if(wing&&p2.w>0.&&float(dice)<1.6*morphSpark.a&&abs(spanLeft)<.2&&past>0.&&abs(pb.z-zc)<.16&&alive>0.&&xs<${g(C.wing.to-.02)}){
        // The membrane across the wing's open end.
        float fade=(1.-smoothstep(.1,.2,abs(spanLeft)))*alive;
        p=vec4(sign(planeRest.x)*xs,pb.y,mix(zc,pb.z,f),.30);
        s=vec4(vec3(.004,.06,.05)*fade,1.);q=vec4(1.,0.,0.,0.);
        surface=vec4(morphSeamEdge.rgb*.55,0.);
        morphLocal=1.;morphTravel=1.;
        morphGlow=mix(morphSeamEdge.rgb*.9,morphSeamCore.rgb*2.2,f*f*f)*morphSeamCore.a*fade;
        return;
      }
      float near;
      if(shown>0.){
        near=shown;
        p=vec4(pb,p2.w);s=vec4(s2.xyz*smoothstep(0.,.03,shown),typeB);q=q2;surface=c2;
        morphLocal=1.;morphTravel=1.;
      }else if(carShown>0.){
        near=carShown;
        s.xyz*=smoothstep(0.,.03,carShown);
        morphLocal=0.;morphTravel=0.;
      }else{near=1.;p.w=0.;s.xyz*=0.;}
      near/=morphSeamEdge.a;
      // The glow is a line a hand wide; big round splats take little of it, or they would
      // stand as white balls beside the seam.
      float big=max(max(s.x,s.y),s.z),fine=clamp(.055/max(big,.001),.3,1.);
      morphGlow=mix(morphSeamCore.rgb,morphSeamEdge.rgb,smoothstep(.015,.07,near))*mix(2.1,.6,smoothstep(.015,.07,near))
        *(1.-smoothstep(.06,.19,near))*fine*morphSeamCore.a*alive;
      return;
    }
  }
`};
