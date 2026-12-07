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
import {morphWave,formFloats,pairByShares} from './engine/morph.js';
import {boatHull} from './boat-physics.js';
import {lampMount} from './headlights.js';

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
export const boatLines=Object.freeze({bow:3.0,stern:-2.6,waterline:boatHull.waterline,sole:.54,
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
  [-.40,1.000,1.012,.860,.360,.100],
  [-1.20,.980,.993,.860,.355,.106],
  [-1.90,.950,.981,.850,.350,.116],
  [-2.60,.910,.975,.835,.350,.125]];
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
const topside=(side,y,v)=>[side*(chineX(y)+(beam(y)-chineX(y))*Math.pow(v,flare(y))),y,mix(chineZ(y),sheer(y),v)];
// The bottom from the keel (u 0) out to the chine (u 1).
const bottom=(side,y,u)=>[side*chineX(y)*u,y,keelZ(y)+(chineZ(y)-keelZ(y))*Math.pow(u,1.15)];
// Half width of the hull at a height (for the transom and the waterline).
function halfWidth(y,z){
  const zk=keelZ(y),zc=chineZ(y),zs=sheer(y);
  if(z<=zk)return 0;
  if(z<zc)return chineX(y)*Math.pow((z-zk)/(zc-zk),1/1.15);
  return chineX(y)+(beam(y)-chineX(y))*Math.pow(clamp((z-zc)/(zs-zc),0,1),flare(y));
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
export const boatLamp=[0,searchAt[1]+.075,deckZ(0,searchAt[1])+.255];
const sideLight=side=>[side*.565,1.98,deckZ(.565,1.98)+.045];

// ---- colours -----------------------------------------------------------------------
const orange=rgb('e85a1a'),white=rgb('f3ecde'),antifoul=rgb('1d2733'),black=rgb('1b1a1c');
const mahogany=rgb('7a3518'),mahoganyDark=rgb('54210f'),holly=rgb('e2c98f'),teak=rgb('d2a06a'),caulk=rgb('1c1612');
const cream=rgb('e9dfc8'),creamDark=rgb('bcae92'),chrome=rgb('c9ced3'),chromeLight=rgb('f2f5f7'),chromeDark=rgb('596069');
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
function patch(out,P,step,colour,{face=null,crisp=true,size=1.25,thick=.0035}={}){
  const span=f=>{let l=0,prev=f(0);for(let k=1;k<=8;k++){const q=f(k/8);l+=len(sub(q,prev));prev=q}return l};
  const lu=Math.max(span(u=>P(u,0)),span(u=>P(u,.5)),span(u=>P(u,1)));
  const lv=Math.max(span(v=>P(0,v)),span(v=>P(.5,v)),span(v=>P(1,v)));
  const nu=Math.max(1,Math.round(lu/step)),nv=Math.max(1,Math.round(lv/step));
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
    const [c,material=0,opacity=.98]=got;
    const edgeU=crisp&&nu>2&&(i===0||i===nu-1)?.6:1,edgeV=crisp&&nv>2&&(j===0||j===nv-1)?.6:1;
    out.disc(p,tu,tv,len(tu)*size*edgeU,len(tv)*size*edgeV,c,material,opacity,thick,n);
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
    for(let i=0;i<n;i++)out.bead(lerp3(a,b,(i+.5)/n),d,Math.max(spacing*.7,l/n*.8),r,c);
  }
  if(c===chrome){
    const up=p=>[p[0],p[1],p[2]+r*.72],down=p=>[p[0],p[1],p[2]-r*.6];
    line(out,points.map(up),r*.34,chromeLight,0,()=>[0,0,1],spacing*1.4);
    line(out,points.map(down),r*.4,chromeDark,0,()=>[0,0,-1],spacing*1.6);
  }
}
// A surface of revolution about the axis from A to B, radius(t) along it. `arc` limits the
// turn (0 to 1 of a full one), `turn` starts it elsewhere.
function revolve(out,A,B,radius,step,colour,{arc=1,turn=0,crisp=false,face=null}={}){
  const axis=unit(sub(B,A)),side=Math.abs(axis[2])<.9?[0,0,1]:[1,0,0],e1=unit(cross(side,axis)),e2=cross(axis,e1);
  patch(out,(u,v)=>{
    const a=TAU*(turn+arc*u),r=radius(v),c=lerp3(A,B,v);
    return add(c,add(scale(e1,r*Math.cos(a)),scale(e2,r*Math.sin(a))));
  },step,colour,{crisp,face:face??(p=>{const d=sub(p,A);return sub(d,scale(axis,dot(d,axis)))})});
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

// Letters of the name on a 5 x 7 grid.
const glyphs={S:['01111','10000','10000','01110','00001','00001','11110'],I:['11111','00100','00100','00100','00100','00100','11111'],
  E:['11111','10000','10000','11110','10000','10000','11111'],R:['11110','10001','10001','11110','10100','10010','10001'],
  A:['01110','10001','10001','11111','10001','10001','10001'],O:['01110','10001','10001','10001','10001','10001','01110'],
  J:['00111','00010','00010','00010','00010','10010','01100'],P:['11110','10001','10001','11110','10000','10000','10000'],
  U:['10001','10001','10001','10001','10001','10001','01110'],T:['11111','00100','00100','00100','00100','00100','00100'],
  L:['10000','10000','10000','10000','10000','10000','11111'],' ':Array(7).fill('00000')};
function inked(text,u,v){
  const cells=text.length*6-1,x=u*cells,row=Math.floor((1-v)*7);
  if(row<0||row>6||x<0||x>=cells)return false;
  const ch=Math.floor(x/6),col=Math.floor(x%6);
  return col<5&&glyphs[text[ch]][row][col]==='1';
}
export const boatName='SIERRA ROJA',boatPort='PUERTO SOL';

// ---- the boat ----------------------------------------------------------------------
// `step` is the spacing of the splats on the broad surfaces; fine parts scale with it.
export function buildBoat(step=.021){
  const out=makeCollector(),sides=[-1,1],f=step/.021;
  const outboard=side=>p=>[side,0,.15];

  // ---- hull: topsides, bottom, transom.
  out.kind='hull';
  const roundel={y:.15,z:.715,r:.18};
  const inRoundel=p=>Math.hypot(p[1]-roundel.y,p[2]-roundel.z)<roundel.r-.004;
  const bands=[[L.stern,1.2],[1.2,2.05],[2.05,2.55],[2.55,2.85],[2.85,2.985]];
  const hullPaint=(p,n)=>{
    if(p[2]<WL+.035)return [scaleC(antifoul,.85+.3*Math.max(0,n[2]+.4)),0];
    if(p[2]<WL+.115)return [coat(white,n,.98),12];
    return [coat(orange,n),12];
  };
  for(const side of sides)for(const [y0,y1] of bands){
    patch(out,(u,v)=>topside(side,mix(y0,y1,u),v),step*(y0>2?.8:1),(p,n)=>inRoundel(p)?null:hullPaint(p,n),{face:outboard(side),crisp:false});
    // Under water the bottom is seen little: coarser aft, finer at the forefoot that lifts on the plane.
    patch(out,(u,v)=>bottom(side,mix(y0,y1,u),v),step*(y0<1?2.0:y0<2?1.5:1.1),(p,n)=>[scaleC(antifoul,.62+.3*Math.max(0,n[0]*side)),0],
      {face:p=>[side*.2,0,-1],crisp:false,size:1.35});
  }
  // Crisp edges for the boot stripe, the chine and the two white coach lines under the sheer.
  for(const side of sides){
    const along=(fz,y0=L.stern,y1=2.9)=>{
      const pts=[];
      for(let k=0;k<=110;k++){const y=mix(y0,y1,k/110),z=fz(y);if(z>chineZ(y)+.004&&z<sheer(y)-.01)pts.push([side*(halfWidth(y,z)+.0025),y,z])}
      return pts;
    };
    const normalAt=()=>[side,0,.1];
    line(out,along(()=>WL+.115),.004,scaleC(white,.97),12,normalAt,.02*f);
    line(out,along(()=>WL+.037),.004,scaleC(white,.94),12,normalAt,.02*f);
    // The seams of the planking under the paint: fine darker lines along the hull.
    for(const share of [.2,.4,.6,.8])
      line(out,along(y=>mix(WL+.115,sheer(y)-.147,share),L.stern,2.8),.0022,scaleC(orange,.74),12,normalAt,.026*f);
    line(out,along(y=>sheer(y)-.105),.016,scaleC(white,.95),12,normalAt,.02*f);
    line(out,along(y=>sheer(y)-.147),.0055,scaleC(white,.93),12,normalAt,.02*f);
    const chine=[];
    for(let k=0;k<=90;k++){const y=mix(L.stern,2.6,k/90);chine.push([side*(chineX(y)+.003),y,chineZ(y)])}
    line(out,chine,.007,scaleC(antifoul,1.5),0,()=>[side*.7,0,-.7],.024*f);
  }
  // The roundel with the rally car's 7, where the door carried it.
  for(const side of sides){
    out.kind='roundel'+side;
    patch(out,(u,v)=>{
      const r=roundel.r*Math.sqrt(v),a=TAU*u,y=roundel.y+r*Math.cos(a),z=roundel.z+r*Math.sin(a);
      return [side*(halfWidth(y,z)+.003),y,z];
    },.0105*f,(p,n)=>{
      // The 7: a bar and a slanted stroke.
      const h=side*(p[1]-roundel.y),v=p[2]-roundel.z;
      const near=(ax,ay,bx,by)=>{const dx=bx-ax,dy=by-ay,t=clamp(((h-ax)*dx+(v-ay)*dy)/(dx*dx+dy*dy),0,1);return Math.hypot(h-ax-t*dx,v-ay-t*dy)};
      const seven=near(-.078,.078,.082,.078)<.019||near(.070,.078,-.030,-.100)<.020;
      return seven?[black,0]:[coat(white,[side,0,.4],.96),12];
    },{face:outboard(side),crisp:false,thick:.0025});
    // Drawn once more on top in close rows, so its edges stay sharp.
    {
      const on=(h,v)=>{const y=roundel.y+side*h,z=roundel.z+v;return [side*(halfWidth(y,z)+.0055),y,z]};
      const stroke=(a,b,half)=>{
        for(const off of [-.5,.5]){
          const d=unit([b[0]-a[0],b[1]-a[1],0]),nx=-d[1]*off*half,ny=d[0]*off*half,pts=[];
          for(let k=0;k<=24;k++)pts.push(on(mix(a[0],b[0],k/24)+nx,mix(a[1],b[1],k/24)+ny));
          line(out,pts,half*.56,black,0,()=>[side,0,.1],.007*f);
        }
      };
      stroke([-.078,.078],[.082,.078],.034);
      stroke([.070,.078],[-.030,-.100],.036);
    }
    const ring=[];
    for(let k=0;k<=72;k++){const a=TAU*k/72,y=roundel.y+roundel.r*Math.cos(a),z=roundel.z+roundel.r*Math.sin(a);ring.push([side*(halfWidth(y,z)+.004),y,z])}
    line(out,ring,.004,scaleC(white,.94),12,()=>[side,0,.1],.012*f);
  }
  out.kind='hull';
  // Transom: varnished mahogany boards over the antifouling, raked a little.
  const tr=z=>L.stern-.045*(z-.35);
  patch(out,(u,v)=>{
    const z=mix(keelZ(L.stern),sheer(L.stern)+crown(L.stern),v),w=halfWidth(L.stern,Math.min(z,sheer(L.stern)));
    const x=mix(-w,w,u);
    return [x,tr(z),Math.min(z,deckZ(x,L.stern))];
  },step*.9,(p,n)=>{
    if(p[2]<WL+.035)return [scaleC(antifoul,.7),0];
    if(p[2]<WL+.115)return [coat(white,[0,-1,.2],.98),12];
    const board=Math.floor((p[2]-WL-.115)/.155);
    return [wood(mahogany,40+board,p[0],p[2]),12];
  },{face:[0,-1,0]});
  for(const z of [WL+.115+.079,WL+.115+.234])line(out,[[-halfWidth(L.stern,z)+.02,tr(z)-.003,z],[halfWidth(L.stern,z)-.02,tr(z)-.003,z]],.0025,mahoganyDark,12,()=>[0,-1,0],.022*f);
  // The name in gold leaf, the home port below it.
  out.kind='tail';
  for(const [text,z0,high,wide] of [[boatName,.735,.085,.98],[boatPort,.635,.045,.50]])
    patch(out,(u,v)=>[mix(-wide/2,wide/2,u),tr(mix(z0,z0+high,v))-.004,mix(z0,z0+high,v)],high/7*.62,
      (p,n,u,v)=>inked(text,u,v)?[scaleC(gold,1.0+.12*v),0]:null,{face:[0,-1,0],crisp:false,size:1.05,thick:.002});
  // Two exhaust tips above the waterline.
  for(const x of [-.52,.52]){
    const c=[x,tr(.475)-.012,.475];
    revolve(out,add(c,[0,.05,0]),add(c,[0,-.03,0]),()=>.034,.009*f,(p,n)=>[scaleC(chrome,.75+.35*Math.max(0,n[2])),0]);
    roundFace(out,add(c,[0,-.012,0]),[0,-1,0],.029,.009*f,()=>[rgb('060607'),0]);
  }

  // ---- the rub rail round the sheer: black rubber with a bright steel strip.
  out.kind='hull';
  for(const side of sides){
    const rail=[];
    for(let k=0;k<=150;k++){const y=mix(L.stern,L.bow-.004,k/150);rail.push([side*(beam(y)+.012),y,sheer(y)-.012])}
    tube(out,rail,.017,rubber,.016*f);
    line(out,rail.map(p=>[p[0]+side*.016,p[1],p[2]+.002]),.0045,chromeLight,0,()=>[side,0,.2],.02*f);
  }
  {
    const z=sheer(L.stern)-.012,w=beam(L.stern);
    tube(out,[[-w,tr(z)-.012,z],[w,tr(z)-.012,z]],.017,rubber,.016*f);
  }

  // ---- deck: mahogany planks with pale seams, a darker covering board along the edge,
  // and the white rally stripe (one broad band, a fine line each side) down the middle.
  const plankW=.078,stripeHalf=.125,pinIn=.165,pinOut=.19,board=.085;
  const deckColour=(p,n)=>{
    const x=Math.abs(p[0]),edge=beam(p[1])-x;
    if(inCockpit(p[0],p[1])>-.004)return null;
    if(x<stripeHalf||(x>pinIn&&x<pinOut)){out.kind='stripe';return [coat(white,n,.8),12]}
    out.kind=x<.24?'stripe':p[1]<C.aft?'hatch':'deck';
    if(edge<board)return [wood(mahoganyDark,90+Math.sign(p[0]),p[1],edge),12];
    const plank=Math.floor(x/plankW)*Math.sign(p[0]||1);
    return [wood(mahogany,plank,p[1],x),12];
  };
  for(const [y0,y1] of [[L.stern,C.aft],[C.aft,C.fore],[C.fore,2.05],[2.05,2.55],[2.55,2.85],[2.85,2.99]])
    patch(out,(u,v)=>{const y=mix(y0,y1,u),b=beam(y)-.004,x=mix(-b,b,v);return [x,y,deckZ(x,y)]},step*(y0>2?.85:1),deckColour,{face:[0,0,1]});
  // Seams between the planks, each running until it meets the covering board.
  out.kind='deck';
  for(const side of sides)for(let k=3;k*plankW<.92;k++){
    const x=k*plankW;
    let run=[];
    const flush=()=>{if(run.length>1)line(out,run,.0026,holly,12,()=>[0,0,1],.03*f);run=[]};
    for(let y=L.stern+.03;y<2.9;y+=.05){
      const free=beam(y)-board-.01>x&&inCockpit(side*x,y)<-.03;
      if(free){out.kind=y<C.aft?'hatch':'deck';run.push([side*x,y,deckZ(x,y)+.0025])}else flush();
    }
    flush();
  }
  out.kind='deck';
  for(const side of sides){
    // The inner edge of the covering board, a dark seam following the sheer.
    const edge=[];
    for(let k=0;k<=120;k++){const y=mix(L.stern+.02,2.86,k/120),x=beam(y)-board;if(x>.02)edge.push([side*x,y,deckZ(x,y)+.0025])}
    line(out,edge,.003,scaleC(mahoganyDark,.5),12,()=>[0,0,1],.024*f);
    // Crisp edges of the stripe.
    for(const x of [stripeHalf,pinIn,pinOut])for(const [y0,y1] of [[L.stern+.01,C.aft-.02],[C.fore+.02,2.93]]){
      out.kind='stripe';
      const pts=[];
      for(let k=0;k<=60;k++){const y=mix(y0,y1,k/60);if(beam(y)>x+.02)pts.push([side*x,y,deckZ(x,y)+.003])}
      line(out,pts,.003,scaleC(white,.96),12,()=>[0,0,1],.022*f);
    }
  }

  // ---- cockpit: sole, lined sides, the dash, the bulkhead behind the bench.
  out.kind='cockpit';
  const sole=L.sole,ch=C.half-.012;
  patch(out,(u,v)=>[mix(-ch,ch,u),mix(C.aft+.01,C.fore-.01,v),sole],step*1.25,(p)=>{
    const plank=Math.floor((p[0]+2)/.066);
    return [scaleC(teak,1.25*(.84+.22*hash(plank,9))*(.95+.08*hash(Math.floor(p[1]*40),plank))),0];
  },{face:[0,0,1],crisp:false});
  for(let k=1;k*.066<2*ch;k++){
    const x=-ch+k*.066-.008;
    if(Math.abs(Math.abs(x)-.39)<.27)continue;      // under the seats
    line(out,[[x,C.aft+.02,sole+.003],[x,C.fore-.02,sole+.003]],.0028,caulk,0,()=>[0,0,1],.035*f);
  }
  const lining=(p,n,v)=>v>.9?[wood(mahogany,70,p[1],p[2]),12]:[scaleC(cream,(.80+.14*v)*(.96+.06*Math.cos(p[1]*TAU/.09+p[0]*TAU/.09))),0];
  for(const side of sides)
    patch(out,(u,v)=>{const y=mix(C.aft+.02,C.fore-.02,u);return [side*(ch+.002),y,mix(sole,deckZ(C.half,y)+.012,v)]},step*1.05,
      (p,n,u,v)=>lining(p,n,v),{face:[-side,0,0]});
  // Behind the bench.
  patch(out,(u,v)=>{const x=mix(-ch,ch,u);return [x,C.aft+.012,mix(sole,deckZ(x,C.aft)+.012,v)]},step*1.2,(p,n,u,v)=>lining(p,n,v),{face:[0,1,0]});
  // The dash: a dark footwell under a mahogany fascia that leans towards the helmsman.
  const dashZ=.87,dashPoint=(x,v)=>[x,C.fore-.012-.05*v,mix(dashZ,deckZ(x,C.fore)+.008,v)];
  patch(out,(u,v)=>[mix(-ch,ch,u),C.fore-.012,mix(sole,dashZ,v)],step*1.3,(p,n,u,v)=>[scaleC(rgb('26282b'),.7+.4*v),0],{face:[0,-1,0],crisp:false});
  const gauges=[[-.515,.50,.052],[-.265,.50,.052],[-.06,.56,.030],[.03,.56,.030],[.12,.56,.030]];
  const gaugeAt=(x,v)=>gauges.find(([gx,gv,r])=>Math.hypot(x-gx,(v-gv)*.2)<r+.004);
  patch(out,(u,v)=>dashPoint(mix(-ch,ch,u),v),step*.85,(p,n,u,v)=>gaugeAt(p[0],v)?null:[wood(mahogany,60,p[0],p[2]),12],{face:[0,-1,.2]});
  // The shelf under the screen, on top of the fascia.
  patch(out,(u,v)=>{const x=mix(-ch,ch,u);return [x,mix(C.fore-.065,C.fore+.0,v),deckZ(x,C.fore)+.010]},step,(p)=>[wood(mahoganyDark,61,p[0],p[1]),12],{face:[0,0,1]});
  out.kind='helm';
  const dashNormal=unit([0,-1,.25]);
  for(const [gx,gv,r] of gauges){
    const c=add(dashPoint(gx,gv),scale(dashNormal,.004));
    roundFace(out,c,dashNormal,r,.0065*f,(p,n,u,v)=>{
      // A pale dial with dark ticks round its rim and a red needle.
      const a=TAU*u,tick=v>.62&&v<.9&&Math.abs(((a*8/TAU)%1)-.5)>.38;
      const needle=v<.7&&Math.abs(Math.atan2(Math.sin(a-2.2-gx*3),Math.cos(a-2.2-gx*3)))<.10/Math.max(.2,Math.sqrt(v));
      return [needle?rgb('c2271b'):tick?rgb('1a1a1b'):scaleC(rgb('ece6d4'),.9+.1*v),0];
    });
    const ring=[];
    for(let k=0;k<=40;k++){const a=TAU*k/40;ring.push(add(dashPoint(gx+r*Math.cos(a),gv+r*Math.sin(a)/.2),scale(dashNormal,.006)))}
    line(out,ring,.0045,chromeLight,0,()=>dashNormal,.008*f);
  }
  // The steering wheel on its column: a dark wooden rim, three bright spokes, a chrome hub
  // with an orange boss.
  {
    const hub=[-.39,.385,1.035],foot=dashPoint(-.39,.42),axis=unit(sub(hub,foot));
    const e1=[1,0,0],e2=cross(axis,e1),R=.178;
    tube(out,[add(foot,scale(axis,.0)),hub],.016,chrome,.012*f);
    for(let k=0;k<64;k++){
      const a=TAU*k/64,p=add(hub,add(scale(e1,R*Math.cos(a)),scale(e2,R*Math.sin(a))));
      const t=add(scale(e1,-Math.sin(a)),scale(e2,Math.cos(a)));
      out.bead(p,t,R*TAU/64*.8,.0125,scaleC(mahoganyDark,.8+.5*Math.max(0,Math.sin(a))),12);
    }
    for(const a of [Math.PI/2,Math.PI*7/6,Math.PI*11/6]){
      const tip=add(hub,add(scale(e1,(R-.012)*Math.cos(a)),scale(e2,(R-.012)*Math.sin(a))));
      tube(out,[add(hub,scale(axis,.004)),add(tip,scale(axis,.004))],.0065,chrome,.011*f);
    }
    roundFace(out,add(hub,scale(axis,.012)),axis,.034,.008*f,(p,n,u,v)=>[v<.35?orange:chrome,0]);
    // The throttle: a chrome lever with a black ball on a small quadrant beside the wheel.
    const q=dashPoint(-.105,.30);
    box(out,[q[0]-.03,q[1]-.05,q[2]-.03],[q[0]+.03,q[1]+.005,q[2]+.03],.012*f,(p,n,c,hi)=>[scaleC(chrome,c===2&&hi?1.1:.75),0]);
    tube(out,[[q[0],q[1]-.03,q[2]+.02],[q[0],q[1]-.075,q[2]+.115]],.006,chrome,.011*f);
    out.bead([q[0],q[1]-.079,q[2]+.125],[0,0,1],.016,.016,rgb('161617'));
  }

  // ---- seats: two bucket seats and a bench, cream with an orange panel down the middle
  // of each, sewn in rolls.
  out.kind='seat';
  // A seat from x0 to x1: the cushion reaches from `back` forward to `front`, its top at
  // `top`; the squab leans back from the cushion up to `high`.
  function seat(x0,x1,back,front,top,high,lean=.11){
    const xm=(x0+x1)/2,wide=x1-x0,third=wide*.19;
    const cloth=(x,roll,light)=>{
      const insert=Math.abs(x-xm)<third,c=insert?orange:cream;
      return scaleC(c,light*(.93+.07*Math.cos(roll*TAU/.112)));
    };
    const round=.035;
    // Cushion: top with a rounded front edge, then the front and the sides.
    patch(out,(u,v)=>{
      const y=mix(back,front,v),drop=v>.88?round*(1-Math.sqrt(Math.max(0,1-((v-.88)/.12)**2))):0;
      return [mix(x0,x1,u),y,top-drop-.012*Math.cos(Math.PI*(u-.5))**8+.012];
    },step*.9,(p,n)=>[cloth(p[0],p[0]-xm,.96),0],{face:[0,0,1]});
    patch(out,(u,v)=>[mix(x0,x1,u),front,mix(sole+.02,top-round,v)],step,(p,n,u,v)=>[cloth(p[0],p[0]-xm,.70+.12*v),0],{face:[0,1,0]});
    for(const [x,s] of [[x0,-1],[x1,1]])
      patch(out,(u,v)=>[x,mix(back,front,u),mix(sole+.02,top,v)],step*1.1,(p,n,u,v)=>[scaleC(cream,.66+.14*v),0],{face:[s,0,0]});
    // Squab: front face, the roll over its top, its back and sides.
    const thick=.085,at=(v,depth)=>[back+.02-lean*v+depth,mix(top-.02,high,v)];
    patch(out,(u,v)=>{const [y,z]=at(v,thick);return [mix(x0,x1,u),y+.012*Math.cos(Math.PI*(u-.5))**6-.012,z]},step*.9,
      (p,n,u,v)=>[cloth(p[0],p[2]-top,.92+.06*v),0],{face:[0,1,.2]});
    patch(out,(u,v)=>{const a=Math.PI*v,[y,z]=at(1,thick/2);return [mix(x0,x1,u),y+thick/2*Math.cos(a),z+thick/2*Math.sin(a)*.8]},step*.8,
      (p,n,u,v)=>[cloth(p[0],0,1.02-.1*v),0],{face:[0,0,1],crisp:false});
    patch(out,(u,v)=>{const [y,z]=at(v,0);return [mix(x0,x1,u),y,z]},step,(p,n,u,v)=>[scaleC(cream,.62+.16*v),0],{face:[0,-1,-.1]});
    for(const [x,s] of [[x0,-1],[x1,1]])
      patch(out,(u,v)=>{const [y,z]=at(v,thick*u);return [x,y,z]},step,(p,n,u,v)=>[scaleC(cream,.68+.14*v),0],{face:[s,0,0]});
    // White piping along the orange panel.
    for(const x of [xm-third,xm+third]){
      const pipe=[];
      for(let k=0;k<=10;k++)pipe.push([x,mix(back+.03,front-.02,k/10),top+.004]);
      line(out,pipe,.004,scaleC(white,1.02),0,()=>[0,0,1],.02*f);
      const up=[];
      for(let k=0;k<=10;k++){const [y,z]=at(k/10,thick);up.push([x,y+.004,z])}
      line(out,up,.004,scaleC(white,1.02),0,()=>[0,1,.2],.02*f);
    }
  }
  seat(-.67,-.11,-.50,.02,.84,1.24);seat(.11,.67,-.50,.02,.84,1.24);
  seat(-.74,.74,-1.385,-.86,.82,1.115,.03);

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
    for(const u of [-1,-screen.post/screen.half,screen.post/screen.half,1])tube(out,[screenPoint(u,0),screenPoint(u,1)],.009,chrome,.011*f);
  }
  // Coaming: a rounded wooden lip round the cockpit opening.
  out.kind='deck';
  {
    const loop=[],cy=(C.aft+C.fore)/2,hy=(C.fore-C.aft)/2;
    for(let k=0;k<=160;k++){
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
    for(const side of sides){
      for(let k=0;k<9;k++){
        const y=-2.24+k*.062;
        line(out,[[side*.335,y,z(.335,y)+.002],[side*.545,y,z(.545,y)+.002]],.011,rgb('0d0d0e'),0,()=>[0,0,1],.02*f);
        line(out,[[side*.335,y+.017,z(.335,y)+.004],[side*.545,y+.017,z(.545,y)+.004]],.004,scaleC(chrome,.9),0,()=>[0,0,1],.02*f);
      }
      // Hinges at the forward edge.
      tube(out,[[side*.40,y1-.03,z(.4,y1)+.008],[side*.40,y1+.05,z(.4,y1)+.008]],.008,chrome,.011*f);
    }
    tube(out,[[-.07,y0+.06,z(0,y0)+.02],[.07,y0+.06,z(0,y0)+.02]],.007,chrome,.011*f);
    for(const x of [-.07,.07])tube(out,[[x,y0+.06,z(0,y0)],[x,y0+.06,z(0,y0)+.02]],.006,chrome,.011*f);
    // Fuel filler.
    roundFace(out,[.74,-2.12,deckZ(.74,-2.12)+.006],[0,0,1],.036,.008*f,(p,n,u,v)=>[v>.7?chromeDark:chromeLight,0]);
  }

  // ---- fittings.
  // A cleat: two horns on two feet.
  const cleat=(x,y,alongX=false)=>{
    const z=deckZ(x,y),d=alongX?[1,0,0]:[0,1,0],at=(t,h)=>[x+d[0]*t,y+d[1]*t,z+h];
    tube(out,[at(-.085,.034),at(-.03,.04),at(.03,.04),at(.085,.034)],.0085,chrome,.008*f);
    for(const t of [-.035,.035])tube(out,[at(t,.004),at(t,.038)],.008,chrome,.008*f);
    roundFace(out,at(0,.004),[0,0,1],.03,.01*f,()=>[chromeDark,0]);
  };
  // The stem: a chrome band down the cutwater, a chock and a cleat on the foredeck.
  out.kind='bow';
  {
    const band=[];
    for(let k=0;k<=40;k++){const y=mix(2.995,2.42,k/40);band.push([0,y+.004,keelZ(y)-.002])}
    line(out,band,.011,chrome,0,p=>[0,.8,-.6],.012*f);
    line(out,band.map(p=>[p[0],p[1]+.002,p[2]]),.004,chromeLight,0,p=>[0,.8,-.6],.014*f);
    cleat(0,2.56);
    for(const side of sides)tube(out,[[side*.05,2.86,deckZ(.05,2.86)+.012],[side*.11,2.80,deckZ(.11,2.8)+.02],[side*.07,2.73,deckZ(.07,2.73)+.012]],.008,chrome,.008*f);
  }
  // Bow rail: a low steel rail from the stem back to abreast of the windscreen.
  for(const side of sides){
    out.kind='lamp'+side;
    const railAt=y=>{const x=Math.max(0,beam(y)-.075);return [side*x,y,deckZ(x,y)]};
    const top=[];
    for(let k=0;k<=70;k++){
      const y=mix(.92,2.9,k/70),q=railAt(y),rise=.135*smooth(.92,1.12,y);
      top.push([q[0],q[1],q[2]+rise]);
    }
    if(side>0)top.push([0,2.93,deckZ(0,2.93)+.135]);
    tube(out,top,.0105,chrome,.011*f);
    for(const y of [1.12,1.62,2.1,2.5,2.8]){
      const q=railAt(y);
      tube(out,[[q[0],q[1],q[2]],[q[0],q[1],q[2]+.135]],.008,chrome,.011*f);
      roundFace(out,[q[0],q[1],q[2]+.004],[0,0,1],.02,.01*f,()=>[chromeDark,0]);
    }
    // Side light: a chrome teardrop with a coloured lens looking forward and outboard.
    const c=sideLight(side),nose=add(c,[side*.012,.06,0]),tail=add(c,[-side*.01,-.085,-.012]);
    revolve(out,tail,nose,t=>.004+.034*Math.sin(Math.PI*Math.min(1,t*1.15))**.7,.0075*f,(p,n,u,v)=>{
      const lens=v>.52&&v<.93&&n[0]*side>-.15&&n[2]>-.5;
      if(lens)return [side<0?rgb('b3241c'):rgb('1f8a4a'),1];
      return [scaleC(chrome,.68+.42*Math.max(0,n[2])),0];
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
    for(const s of sides)tube(out,[[s*.085,sy,head[2]-.075],[s*.085,sy,head[2]]],.007,chrome,.010*f);
    tube(out,[[-.085,sy,head[2]-.075],[.085,sy,head[2]-.075]],.007,chrome,.010*f);
    revolve(out,add(head,[0,-.07,0]),add(head,[0,.07,0]),t=>.044+.022*Math.sin(Math.PI*clamp(t*1.4,0,.5)),.0075*f,
      (p,n)=>[scaleC(chrome,.62+.5*Math.max(0,n[2])-.15*Math.max(0,-n[2])),0]);
    roundFace(out,add(head,[0,-.07,0]),[0,-1,0],.044,.008*f,(p,n,u,v)=>[scaleC(chrome,.6+.3*v),0]);
    roundFace(out,boatLamp,[0,1,0],.062,.006*f,(p,n,u,v)=>[scaleC(rgb('eef2f6'),.86+.14*Math.cos(v*30)),2]);
    const rim=[];
    for(let k=0;k<=48;k++){const a=TAU*k/48;rim.push([boatLamp[0]+.066*Math.cos(a),boatLamp[1]+.004,boatLamp[2]+.066*Math.sin(a)])}
    line(out,rim,.006,chromeLight,0,()=>[0,1,0],.008*f);
    // Two horns beside it.
    for(const s of sides){
      const a=[s*.20,1.30,deckZ(.2,1.3)+.05],b=[s*.20,1.56,deckZ(.2,1.56)+.062];
      revolve(out,a,b,t=>.011+.030*t*t,.008*f,(p,n)=>[scaleC(chrome,.66+.44*Math.max(0,n[2])),0]);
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
  for(const side of sides){
    const x=side*.76,y=-1.62,z=deckZ(.76,y);
    revolve(out,[x,y+.07,z],[x,y-.07,z],t=>.012+.036*Math.sin(Math.PI*clamp(.5*t+.5,0,1))**1.2*(.4+.6*t),.008*f,
      (p,n)=>p[2]<z+.002?null:[scaleC(chrome,.64+.46*Math.max(0,n[2])),0]);
    roundFace(out,[x,y-.071,z+.016],[0,-1,0],.026,.008*f,()=>[rgb('0b0b0c'),0]);
  }

  // ---- fenders: where the wheels were, hanging from the sheer on their lanyards.
  [[-1,1.27],[1,1.27],[-1,-1.27],[1,-1.27]].forEach(([side,y],n)=>{
    out.kind='wheel'+n;
    const x=side*(beam(y)+.105),top=sheer(y)-.04,low=top-.47,r=.078;
    const body=t=>r*Math.pow(Math.sin(Math.PI*clamp(.04+.92*t,0,1)),.38);
    revolve(out,[x,y,low],[x,y,top],body,.0105*f,(p,n,u,v)=>{
      const cap=v<.13||v>.87,rib=Math.abs(((v*9)%1)-.5)<.07;
      return [scaleC(cap?navy:rgb('eeeadf'),(rib?.86:1)*(.74+.20*Math.max(0,n[2])+.16*Math.max(0,side*n[0]))),0];
    });
    const eye=[x,y,top+.012],made=[side*(beam(y)-.11),y,deckZ(beam(y)-.11,y)+.03];
    tube(out,[eye,[side*(beam(y)+.03),y,sheer(y)+.012],made],.0065,rope,.009*f);
  });
  // ---- under the hull: shaft, strut, propeller and rudder (the rear wheels).
  out.kind='wheel2';
  {
    const hub=[0,-2.18,.035];
    tube(out,[[0,-1.55,keelZ(-1.55)+.01],hub],.011,bronze,.012*f);
    tube(out,[[0,-2.02,keelZ(-2.02)],[0,-2.06,.05]],.012,bronze,.012*f);
    revolve(out,add(hub,[0,.04,0]),add(hub,[0,-.06,0]),t=>.028*(1-.6*t*t),.008*f,(p,n)=>[scaleC(bronze,.7+.4*Math.max(0,n[2])),0]);
    out.kind='wheel3';
    for(let b=0;b<3;b++){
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
// The part of the boat each rally splat belongs to by its name; null for the light cones
// and the brake glow, which keep partners of their own.
const partKinds={shell:'hull',ends:'hull',valance:'hull',arches:'hull',sill:'hull',door:'hull',livery:'stripe',cabin:'seat',
  headlamp:'lamp',roofLamps:'top',tailPanel:'tail',plate:'tail',lid:'hatch',nose:'bow',spoiler:'flag',
  bumpers:'misc',shut:'misc',mirror:'misc',seats:'seat',floor:'misc',exhaust:'tail',brakeGlow:null,beam:null};
function rallyKinds(car,base){
  const kinds=new Array(car.count).fill('misc');
  for(const part of car.parts){
    let kind=partKinds[part.name];
    if(kind==='lamp')kind+=part.side;
    for(let i=part.first;i<part.first+part.count;i++){
      const k=i*formFloats,material=base[k+15];
      kinds[i]=kind;
      // Glass becomes the windscreen; the number roundel stays a roundel.
      if(part.name==='cabin'&&(material===13||material===14))kinds[i]='glass';
      if(part.name==='door'&&(base[k+1]-.11)**2+(base[k+2]-.714)**2<.176**2)kinds[i]='roundel'+part.side;
    }
  }
  car.wheels.forEach((wheel,n)=>{for(let i=wheel.first;i<wheel.first+wheel.count;i++)kinds[i]='wheel'+n});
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

// Builds the boat with a spacing that uses about `share` of `count` splats.
let lastStep=.021;
function fittedBoat(count,share=.985){
  let step=lastStep,boat=buildBoat(step);
  for(let k=0;k<7&&(boat.length>count||boat.length<(share-.02)*count);k++){
    step*=Math.pow(boat.length/(share*count),.62);
    boat=buildBoat(step);
  }
  lastStep=step;
  if(boat.length>count)throw Error(`Das Boot braucht ${boat.length} Splats, das Auto hat nur ${count}.`);
  return boat;
}

// The records of the boat for the splats of the rally car (`base`: its records as they lie
// in the store). Returns {records, partner, count}: partner[i] is the boat splat rally
// splat i becomes (-1: none, it shrinks away; -2: a light cone or glow), count the
// number of splats the boat shows.
export function makeBoatTargets(car,base){
  const count=car.count,records=new Float32Array(count*formFloats),partner=new Int32Array(count).fill(-1);
  const kinds=rallyKinds(car,base);
  let free=0;
  for(let i=0;i<count;i++)if(kinds[i]!==null)free++;
  const boat=fittedBoat(free);
  const A=new Float32Array(count*3),B=new Float32Array(boat.length*3);
  for(let i=0;i<count;i++)A.set(base.subarray(i*formFloats,i*formFloats+3),3*i);
  boat.forEach((s,i)=>B.set(s.p,3*i));
  const group=(list,kindOf)=>{const m=new Map();list.forEach((_,i)=>{const k=kindOf(i);if(k==null)return;if(!m.has(k))m.set(k,[]);m.get(k).push(i)});return m};
  const from=group(kinds,i=>kinds[i]),to=group(boat,i=>boat[i].kind);
  // Like with like, by place within each part; then what is left over, by place.
  let restA=[],restB=[];
  for(const [kind,ids] of from){
    const [pairs,la,lb]=pairByShares(A,Int32Array.from(ids),B,Int32Array.from(to.get(kind)??[]));
    pairs.forEach((b,a)=>{partner[a]=b});
    restA.push(...la);restB.push(...lb);
  }
  for(const [kind,ids] of to)if(!from.has(kind))restB.push(...ids);
  {
    const [pairs,la]=pairByShares(A,Int32Array.from(restA),B,Int32Array.from(restB));
    pairs.forEach((b,a)=>{partner[a]=b});
    restA=la;
  }
  for(let i=0;i<count;i++){
    const k=i*formFloats,b=partner[i];
    if(b>=0){
      const s=boat[b];
      records.set([...s.p,s.opacity,Math.max(s.s[0],.0015),Math.max(s.s[1],.0015),Math.max(s.s[2],.0015),1,
        ...rotationOf(s.a,s.b,s.n),...s.c,s.material],k);
    }else if(kinds[i]!==null){
      // No part of the boat: the splat shrinks to nothing on its way into the hull.
      records.set(base.subarray(k,k+formFloats),k);
      records[k]=base[k]*.7;records[k+1]=base[k+1]*1.15;records[k+2]=clamp(.25+.5*base[k+2],.3,.85);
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
// than the car): a band of about two fifths of the way, a white-hot seam in its middle.
export const boatWave=morphWave({from:[0,L.bow+.05,0],to:[0,L.stern-.15,0],width:.42,margin:.05,wobble:.022,wobbleCell:.18});

// Adds the boat to the forms of the player's car (makePlayerCar in sports-car.js), before
// the renderer is made. Returns the number of the form.
export function addBoatForm(car){
  const base=car.morph.forms[0].records,{records,partner,count}=makeBoatTargets(car,base);
  return car.morph.add({name:'boat',records,partner,shown:count,wave:boatWave,lamp:boatLamp});
}
