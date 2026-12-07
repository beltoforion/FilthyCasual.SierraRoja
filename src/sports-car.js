// The second shape of the player's car: a low mid-engine wedge in the
// Italian manner of around 1980, flat taut panels meeting in crisp creases.
//
// It is not a second model. Every splat of the rally car (rally.js) gets a
// partner here: a record with its own place, size, rotation, colour, opacity
// and material. The store keeps these records behind the other splats and the
// car shader blends between both with one number, carMorph (0 rally car,
// 1 sports car), so the car flows from one shape into the other.
//
// The sports car is built on its own (buildSportsBody, buildSportsWheel) and
// then paired like with like: paint with paint, glass with glass, lamps with
// lamps, trim with trim, tyre with tyre, rim with rim. Within a kind both cars
// are laid out on the same surface coordinates, u along the length and v
// around the cross-section, and split again and again at matching shares, so
// each splat keeps its neighbours. Blending matched points of two closed
// bodies gives a closed body at every moment of the change.
//
// Parts that one car has and the other has not (the rally car's roof lamps,
// seats and spoiler; the sports car's mirrors, cabin and exhausts) do not fly
// across: the rally part shrinks to nothing while it slides onto the body, the
// sports part grows out of the body once the change has passed.
//
// Body splats are flat discs whose third axis is the surface normal; the shader
// reads that normal for the clear coat. The colours carry a baked clear coat:
// darker towards the vertical, a pale band on the bonnet, deck and roof centre,
// a light line along the rounded deck edge and a dark horizon under the crease.
import {TAU,clamp,rgb} from './cloud.js';
import {packSplat,recordFloats} from './engine/splat-format.js';
import {wheelLayout,wheelRadius,wheelbase} from './wheels.js';
import {lampMount} from './headlights.js';
import {makeRallyCar} from './rally.js';
import {defaultCar} from './vehicle-model.js';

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
function table(rows,y){
  // rows sorted by descending y (nose first); linear in between, flat outside.
  if(y>=rows[0][0])return rows[0].slice(1);
  for(let i=1;i<rows.length;i++)if(y>=rows[i][0]){
    const a=rows[i-1],b=rows[i],t=(y-b[0])/(a[0]-b[0]);
    return b.slice(1).map((v,k)=>mix(v,a[k+1],t));
  }
  return rows[rows.length-1].slice(1);
}

// ---- dimensions ------------------------------------------------------------------
export const sportsWheelbase=2.50;
const frontAxle=1.22,rearAxle=-1.28,nose=2.12,tail=-1.98;
// Tyres flush with the arch lips; the rear ones 25 % wider.
export const sportsTrack={front:.84,rear:.835};
const tyreHalf={front:.132,rear:.165},rimRadius=.262,archRadius=wheelRadius+.03;
export const sportsWheelLayout=wheelLayout.map(w=>{
  const [x,,z]=w.pivot,front=w.pivot[1]>0;
  return {...w,pivot:[Math.sign(x)*(front?sportsTrack.front:sportsTrack.rear),front?frontAxle:rearAxle,z]};
});
// The front face: a thin painted blade, under it a black band leaning back
// 15 degrees with the two lamp units, then the bumper with its intakes.
const blade={low:.41,high:.47},band={low:.325,high:.41};
const faceY=z=>nose-.012-.05*(blade.high-z)/(blade.high-.13);
const bandY=z=>faceY(band.low)-.022-(z-band.low)*.268;
export const sportsLamp=[.52,bandY(.3675)+.004,.3675];

// Half sections: [y, centre top, deck edge z, crease x]. The crease is one
// straight wedge line rising from the nose to the tail; above it the side
// leans in by 8 degrees, below it the side tucks in at 0.40 m and 0.25 m.
const crease=y=>.47+(nose-y)*.061;
const sections=[
  [nose, .470,.472,.80],
  [2.02, .505,.54,.905],
  [1.80, .575,.67,.95],
  [1.45, .665,.785,.97],
  [1.00, .735,.78,.97],
  [0.62, .74,.728,.965],
  [-.30, .765,.745,.97],
  [-.75, .785,.77,.985],
  [-1.25,.80,.79,1.0],
  [-1.70,.805,.795,.995],
  [tail, .805,.80,.98]];
const sill=.13,skirt=.25,lowerBreak=.40,tumble=Math.tan(8*Math.PI/180);
const plan=.04,deckRound=.025;
// The deck edge (before rounding).
function edge(y){
  const [,ze,xc]=table(sections,y);
  return [xc-tumble*(ze-crease(y)),ze];
}
// Section points from the top centre round the side to the floor centre:
// 0 top centre, 1-3 the rounded deck edge, 4 crease, 5 lower break,
// 6 skirt top, 7 sill, 8 floor centre.
const sectionCache=new Map();
function section(y){
  const key=Math.round(y*2e4);
  const hit=sectionCache.get(key);if(hit)return hit;
  const [zt,ze,xc]=table(sections,y),zc=crease(y);
  const E=[xc-tumble*(ze-zc),ze],P0=[0,zt],C=[xc,zc];
  const dTop=[P0[0]-E[0],P0[1]-E[1]],dSide=[C[0]-E[0],C[1]-E[1]];
  const lt=Math.hypot(...dTop),ls=Math.hypot(...dSide),r=Math.min(.025,lt/2,ls/2);
  const e1=[E[0]+dTop[0]/lt*r,E[1]+dTop[1]/lt*r],e2=[E[0]+dSide[0]/(ls||1)*r,E[1]+dSide[1]/(ls||1)*r];
  const em=[E[0]+.29*(e1[0]-E[0]+e2[0]-E[0]),E[1]+.29*(e1[1]-E[1]+e2[1]-E[1])];
  const pts=[P0,e1,em,e2,C,[xc-.008,Math.min(lowerBreak,zc-.02)],[xc-.03,skirt],[xc-.065,sill],[0,sill]];
  // Rounded corners at the tail: in plan (4 cm) and from the deck down (2.5 cm).
  const dx=y<tail+plan?plan-Math.sqrt(Math.max(0,plan*plan-(tail+plan-y)**2)):0;
  const dz=y<tail+deckRound?deckRound-Math.sqrt(Math.max(0,deckRound**2-(tail+deckRound-y)**2)):0;
  const out=pts.map(([x,z],i)=>[x>0?Math.max(0,x-dx):0,i<=3?z-dz:z]);
  if(sectionCache.size>40000)sectionCache.clear();
  sectionCache.set(key,out);
  return out;
}
// The cabin: windscreen base, roof front, roof rear, rear window base.
const screenBase={y:.97,z:.755,x:.84},roofFront={y:.13,z:1.055,x:.62},roofRear={y:-.42,z:1.05,x:.60};
const backBase={y:-.64,z:section(-.64)[0][1]+.005};

// ---- colours ---------------------------------------------------------------------
const rosso=rgb('a8121a'),sky=rgb('e9b4b4'),steel=rgb('9fb4c8'),satin=rgb('222326');
const glassBase=rgb('10171c'),glassTop=rgb('5d6d7a'),rubber=rgb('0b0b0c'),void_=rgb('0a0a0a');
const gold=rgb('b8954a'),goldLight=rgb('d6bb78'),goldDark=rgb('7d6330');
// Baked clear coat: upright sides about #7a0f14, the lowest parts #5e0c10,
// the top surfaces #b9141d (the shader adds a broad, clamped gloss).
const paintFor=n=>scaleC(rosso,.73+.37*Math.max(n[2],0)+.57*Math.min(n[2],0));

// ---- building blocks ---------------------------------------------------------------
// Each splat records what kind of thing it is (for the pairing) and whether it
// is a part without a partner in the other car (`orphan`).
function makeCollector(){
  const out=[];
  out.orphan=false;
  // One flat splat: centre, tangent axes a, b (with their half sizes) and the
  // normal as third axis, thickness t.
  out.disc=(p,ta,tb,sa,sb,c,material=0,opacity=.98,t=.0035)=>{
    const a=unit(ta);let b=sub(tb,a.map(v=>v*dot(tb,a)));b=unit(b);
    const n=cross(a,b);
    out.push({p,axes:[a.map(v=>v*sa),b.map(v=>v*sb),n.map(v=>v*t)],c,material,opacity,orphan:out.orphan,kind:out.kind});
  };
  return out;
}
// The outward direction of the body at p, for baked shading.
const outward=(p,n)=>dot(n,[p[0],p[1]-clamp(p[1],-1.3,1.5),p[2]-.48])<0?n.map(v=>-v):n;

// A patch P(u,v), u,v in [0,1], sampled at about `step` metres. colour(p,n,u,v)
// returns [colour,material,opacity] or null to leave a hole. Rows next to the
// edges get narrower splats so the creases stay sharp.
function patch(out,P,step,colour,{crisp=true,size=1.25,thick=.0035}={}){
  const span=(f)=>{let l=0,prev=f(0);for(let k=1;k<=8;k++){const q=f(k/8);l+=len(sub(q,prev));prev=q}return l};
  const lu=Math.max(span(u=>P(u,0)),span(u=>P(u,.5)),span(u=>P(u,1)));
  const lv=Math.max(span(v=>P(0,v)),span(v=>P(.5,v)),span(v=>P(1,v)));
  const nu=Math.max(1,Math.round(lu/step)),nv=Math.max(1,Math.round(lv/step));
  for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
    const u=(i+.5)/nu,v=(j+.5)/nv,p=P(u,v);
    const tu=sub(P(Math.min(1,u+.5/nu),v),P(Math.max(0,u-.5/nu),v));
    const tv=sub(P(u,Math.min(1,v+.5/nv)),P(u,Math.max(0,v-.5/nv)));
    if(len(tu)<1e-6||len(tv)<1e-6)continue;
    const n=outward(p,unit(cross(tu,tv)));
    const got=colour(p,n,u,v);
    if(!got)continue;
    const [c,material=12,opacity=.98]=got;
    const edgeU=crisp&&nu>1&&(i===0||i===nu-1)?.55:1,edgeV=crisp&&nv>1&&(j===0||j===nv-1)?.55:1;
    out.disc(p,tu,tv,len(tu)*size*edgeU,len(tv)*size*edgeV,c,material,opacity,thick);
  }
}
// A thin line on the surface: one row of splats stretched along it.
function line(out,points,width,c,material=0,normalAt=null){
  for(let k=0;k+1<points.length;k++){
    const a=points[k],b=points[k+1],d=sub(b,a),l=len(d),n=Math.max(1,Math.ceil(l/.012));
    for(let i=0;i<n;i++){
      const p=lerp3(a,b,(i+.5)/n),nn=normalAt?normalAt(p):[0,0,1];
      const across=unit(cross(nn,d));
      out.disc(p,d,across,Math.max(.008,l/n*1.6),width,c,material,.98,.002);
    }
  }
}
// A box of flat splats between two corners (for small solid parts).
function box(out,lo,hi,step,colour){
  const faces=[[0,1,2],[1,2,0],[2,0,1]];
  for(const [a,b,c] of faces)for(const at of [lo[c],hi[c]])
    patch(out,(u,v)=>{const p=[0,0,0];p[a]=mix(lo[a],hi[a],u);p[b]=mix(lo[b],hi[b],v);p[c]=at;return p},step,(p,n)=>colour(p,n,c,at===hi[c]),{crisp:false,thick:.002});
}

// ---- the body ----------------------------------------------------------------------
const arches=[frontAxle,rearAxle];
const inArch=(y,z)=>arches.some(a=>(y-a)**2+(z-wheelRadius)**2<archRadius**2);
const intake={front:-.56,back:-.88,low:.36,high:.58};
const inIntake=(y,z)=>z>intake.low&&z<intake.high&&y<intake.front-.25*(z-intake.low)&&y>intake.back;
// The body side at (y, z): its x and outward normal (right-hand side).
function sideFacet(y,z){
  const s=section(y);
  for(let k=3;k<7;k++){
    const [x0,z0]=s[k],[x1,z1]=s[k+1];
    if((z<=z0&&z>=z1)||(k===3&&z>z0)||(k===6&&z<z1))
      return {x:mix(x0,x1,clamp((z0-z)/Math.max(1e-6,z0-z1),0,1)),n:unit([z0-z1,0,x1-x0])};
  }
  return {x:s[3][0],n:[1,0,0]};
}
const sideAt=(y,z)=>sideFacet(y,z);
const sideNormal=(y,z)=>sideFacet(y,z).n;
const sidePoint=(side,y,z,lift=.002)=>{
  const {x,n}=sideFacet(y,z);
  return [side*(x+n[0]*lift),y,z+n[2]*lift];
};
const sideNormalOf=side=>p=>{const n=sideNormal(p[1],p[2]);return [side*n[0],0,n[2]]};
// The width of the section at height z (for the nose and tail faces).
function widthAt(s,z){
  if(z>=s[1][1])return s[1][0];
  for(let k=1;k<7;k++){const [x0,z0]=s[k],[x1,z1]=s[k+1];if(z<=z0&&z>=z1)return mix(x0,x1,(z0-z)/Math.max(1e-6,z0-z1))}
  return s[7][0];
}
// Height of the top surface (bonnet or deck, with its rounded edge) at x.
function topAt(y,x){
  const s=section(y);
  for(let k=0;k<4;k++){const [x0,z0]=s[k],[x1,z1]=s[k+1];if(x>=x0&&x<=x1)return mix(z0,z1,(x-x0)/Math.max(1e-6,x1-x0))}
  return s[4][1];
}

function buildSportsBody(step){
  const out=makeCollector();
  const sides=[-1,1];
  // Lengthwise facets between neighbouring section points.
  const facet=(k,y0,y1,colour,skip,options)=>{
    for(const side of sides){
      patch(out,(u,v)=>{
        const y=mix(y0,y1,u),s=section(y),a=s[k],b=s[k+1];
        return [side*mix(a[0],b[0],v),y,mix(a[1],b[1],v)];
      },step,(p,n,u,v)=>skip&&skip(p,v)?null:colour(p,n,u,v),options);
    }
  };
  out.kind='paint';
  // Bonnet and engine deck (the cabin sits in between): a broad pale band
  // down the middle with a cool sky tint.
  const topColour=(p,n)=>{
    const band=Math.exp(-((p[0]/.26)**2));
    let c=mixC(paintFor(n),rgb('c43a42'),.40*band);
    return [mixC(c,steel,.15*band)];
  };
  for(const [y0,y1] of [[nose,screenBase.y],[backBase.y,tail]])patch(out,(u,v)=>{
    const y=mix(y0,y1,u),s=section(y),x=mix(-s[1][0],s[1][0],v);
    return [x,y,mix(s[0][1],s[1][1],Math.abs(x)/Math.max(1e-6,s[1][0]))];
  },step,(p,n)=>topColour(p,n));
  // Over the front tyres the bonnet is only a few centimetres above the
  // tread: a second layer of paint just under it keeps the tyre from showing.
  for(const side of sides)patch(out,(u,v)=>{
    const y=mix(frontAxle+.45,screenBase.y+.03,u),x=mix(.55,edge(y)[0]-.02,v);
    return [side*x,y,topAt(y,x)-.007];
  },step,(p,n)=>[paintFor([0,0,1])],{crisp:false});
  // The rounded deck edge catches a light line.
  for(const k of [1,2])facet(k,nose,tail,(p,n)=>[mixC(paintFor(n),sky,.22)],(p)=>inArch(p[1],p[2]),{crisp:false});
  // The shoulder above the crease, leaning in.
  facet(3,nose,tail,(p,n,u,v)=>[mixC(paintFor(n),sky,.14*smooth(.6,1,v))],(p)=>inArch(p[1],p[2]));
  // The upper flank: a dark horizon line right under the crease.
  facet(4,nose,tail,(p,n)=>{
    let c=paintFor(n);
    const below=crease(p[1])-p[2];
    if(below<.045)c=scaleC(c,.70+.30*smooth(.02,.045,below));
    return [c];
  },(p)=>inArch(p[1],p[2])||inIntake(p[1],p[2]));
  // The lower flank, tucked under.
  facet(5,nose,tail,(p,n)=>[scaleC(paintFor(n),.96)],(p)=>inArch(p[1],p[2])||inIntake(p[1],p[2]));
  // Satin black skirt all round, and the floor.
  out.kind='trim';
  facet(6,nose,tail,(p,n)=>[scaleC(satin,.8+.2*Math.max(0,n[2])),0],(p)=>inArch(p[1],p[2]));
  for(const side of sides)patch(out,(u,v)=>{
    const y=mix(nose-.06,tail+.04,u),s=section(y);
    return [side*mix(s[7][0]-.02,0,v),y,sill];
  },step*2.4,(p)=>Math.abs(p[0])>.55&&arches.some(a=>Math.abs(p[1]-a)<.42)?null:[scaleC(satin,.55),0],{crisp:false});
  // A thin gold pinstripe along the wedge crease: the car's signature.
  for(const side of sides){
    let run=[];
    const flush=()=>{if(run.length>1)line(out,run,.002,rgb('c9a557'),0,sideNormalOf(side));run=[]};
    for(let y=nose-.02;y>tail+.02;y-=.03){
      if(inArch(y,crease(y))||inIntake(y,crease(y)+.01)){flush();continue}
      run.push(sidePoint(side,y,crease(y)+.003,.002));
    }
    flush();
  }

  // ---- front: thin blade, black lamp band, bumper with intakes, splitter.
  const noseS=section(nose);
  out.kind='paint';
  patch(out,(u,v)=>{const z=mix(blade.low,noseS[4][1],v),w=widthAt(noseS,z);return [mix(-w,w,u),faceY(z),z]},step*.7,(p,n)=>[paintFor([0,.5,.5])]);
  out.kind='trim';
  // The blade's underside, a shadow line over the band.
  patch(out,(u,v)=>{const w=widthAt(noseS,blade.low);return [mix(-w,w,u),mix(faceY(blade.low),bandY(band.high),v),blade.low]},step*.7,()=>[void_,0],{crisp:false});
  patch(out,(u,v)=>{const z=mix(band.low,band.high,v),w=widthAt(noseS,z)-.004;return [mix(-w,w,u),bandY(z),z]},step*.7,()=>[rgb('17181a'),0]);
  out.kind='paint';
  patch(out,(u,v)=>{const z=mix(skirt,band.low,v),w=widthAt(noseS,z);return [mix(-w,w,u),faceY(z),z]},step*.7,(p,n)=>{
    const a=Math.abs(p[0]);
    if(a>.20&&a<.50&&p[2]>.262&&p[2]<.312)return null;
    return [paintFor([0,.4,0])];
  });
  out.kind='trim';
  patch(out,(u,v)=>{const z=mix(sill,skirt,v),w=widthAt(noseS,z);return [mix(-w,w,u),faceY(z),z]},step*.7,()=>[satin,0]);
  // Intake slots: walls and a dark back wall behind the bumper.
  for(const side of sides){
    patch(out,(u,v)=>[side*mix(.20,.50,u),faceY(.287)-.035,mix(.262,.312,v)],.01,(p,n,u,v)=>[scaleC(void_,1),0],{crisp:false});
    for(const z of [.262,.312])patch(out,(u,v)=>[side*mix(.20,.50,u),mix(faceY(z),faceY(z)-.035,v),z],.01,()=>[rgb('141416'),0],{crisp:false});
  }
  // The lamp units: 26 x 7 cm, a 1 cm chrome bezel, a lens running from white
  // at the top to grey-blue at the bottom, an amber indicator at the outer end.
  const onBand=(x,z,lift)=>[x,bandY(z)+lift,z];
  for(const side of sides){
    const [lx,,lz]=sportsLamp;
    out.kind='lamp';
    patch(out,(u,v)=>onBand(side*(lx+mix(-.12,.12,u)),lz+mix(-.025,.025,v),.004),.008,(p,n,u,v)=>{
      const row=Math.floor(u*6)%2;
      return [mixC(rgb(row?'eef2f6':'dfe6ee'),rgb('8fa2b8'),1-v),2];
    },{crisp:false,thick:.002});
    out.kind='trim';
    const bezel=[[-.13,-.035],[.13,-.035],[.13,.035],[-.13,.035],[-.13,-.035]].map(([dx,dz])=>onBand(side*(lx+dx),lz+dz,.005));
    line(out,bezel,.005,rgb('b8bcc2'),0,()=>[0,1,.27]);
    patch(out,(u,v)=>onBand(side*(lx+.14+mix(0,.10,u)),lz+mix(-.025,.025,v),.004),.008,()=>[rgb('e48a1e'),0],{crisp:false,thick:.002});
  }
  // Splitter: a 3 cm black lip 4 cm ahead of the bumper, 10 cm above the road.
  out.kind='trim';
  const lipY=faceY(.115)+.04;
  patch(out,(u,v)=>[mix(-.80,.80,u),mix(faceY(.115)-.04,lipY,v),.115],.014,()=>[rgb('1a1b1d'),0]);
  patch(out,(u,v)=>[mix(-.80,.80,u),lipY,mix(.10,.13,v)],.009,()=>[rgb('2a2b2e'),0]);
  // Closed pop-up lamp lids: flush, only a thin dark outline on the bonnet.
  for(const side of sides){
    const x0=.30,x1=.75,y0=1.56,y1=1.74,pt=(x,y)=>[side*x,y,topAt(y,x)+.002];
    const loop=[];
    for(const [xa,ya,xb,yb] of [[x0,y0,x1,y0],[x1,y0,x1,y1],[x1,y1,x0,y1],[x0,y1,x0,y0]])
      for(let k=0;k<6;k++)loop.push(pt(mix(xa,xb,k/6),mix(ya,yb,k/6)));
    loop.push(loop[0]);
    line(out,loop,.003,scaleC(rosso,.30),12);
  }
  // Soft halos in front of the lamps; only seen with the lights on.
  out.orphan=true;out.kind='beam';
  for(const side of sides){
    out.disc([side*sportsLamp[0],sportsLamp[1]+.06,sportsLamp[2]],[1,0,0],[0,0,1],.35,.22,rgb('fff1d8'),3,1,.10);
    out.disc([side*sportsLamp[0],sportsLamp[1]+.03,sportsLamp[2]],[1,0,0],[0,0,1],.15,.07,rgb('ffffff'),3,1,.04);
  }
  out.orphan=false;

  // ---- rear: Kamm tail, smoked panel with the light bar, plate recess,
  // bumper strip and a diffuser with its fins inside.
  const tailS=section(tail);
  const tailFace=(z0,z1,colour,inset=0)=>patch(out,(u,v)=>{const z=mix(z0,z1,v),w=widthAt(tailS,z)-inset;return [mix(-w,w,u),tail,z]},step*.75,colour);
  const plateHole=(p)=>Math.abs(p[0])<.26&&p[2]>.465&&p[2]<.585;
  out.kind='paint';
  tailFace(.735,tailS[0][1],(p)=>[scaleC(rosso,.74)]);
  out.kind='trim';
  tailFace(.60,.735,(p)=>{
    const a=Math.abs(p[0]),w=widthAt(tailS,p[2]);
    if(p[2]>.645&&p[2]<.695&&a<w-.06){out.kind='tail';return [scaleC(rgb('c81a14'),.92+.12*Math.cos(a*9)),1]}
    out.kind='trim';return [rgb('151618'),0];
  });
  out.kind='paint';
  tailFace(.36,.60,(p)=>plateHole(p)?null:[scaleC(rosso,.72)]);
  out.kind='trim';
  // Plate recess, 52 x 12 cm, 1.5 cm deep.
  patch(out,(u,v)=>[mix(-.26,.26,u),tail+.015,mix(.465,.585,v)],.01,()=>[rgb('0e0e10'),0]);
  for(const z of [.465,.585])patch(out,(u,v)=>[mix(-.26,.26,u),tail+.015*v,z],.008,()=>[rgb('1a1a1c'),0],{crisp:false});
  for(const x of [-.26,.26])patch(out,(u,v)=>[x,tail+.015*v,mix(.465,.585,u)],.008,()=>[rgb('1a1a1c'),0],{crisp:false});
  tailFace(.27,.36,()=>[satin,0]);
  // Diffuser: a dark panel rising from the floor to the tail, 14 cm tall.
  const diffuserZ=y=>mix(.27,sill,(y-tail)/.30);
  patch(out,(u,v)=>{const y=mix(tail,tail+.30,v),w=widthAt(tailS,.27)-.02;return [mix(-w,w,u),y,diffuserZ(y)]},step*.8,()=>[rgb('141517'),0]);
  for(const fx of [-.58,-.30,.30,.58])patch(out,(u,v)=>{const y=mix(tail+.005,tail+.28,u);return [fx,y,mix(sill+.005,diffuserZ(y),v)]},.01,()=>[rgb('1d1e20'),0],{crisp:false,thick:.002});
  // Twin round exhausts, 10 cm across, 28 cm apart: bright inner rim, dark core.
  out.orphan=true;out.kind='trim';
  for(const ex of [-.14,.14]){
    const cz=.205;
    for(let i=0;i<44;i++){
      const a=TAU*i/44,c=Math.cos(a),s=Math.sin(a);
      out.disc([ex+.05*c,tail-.012,cz+.05*s],[-s,0,c],[0,1,0],.0075,.014,rgb('6c6f74'),0,.98,.002);
      out.disc([ex+.043*c,tail-.008,cz+.043*s],[-s,0,c],[0,1,0],.0065,.010,rgb('d0d4d8'),0,.98,.002);
    }
    patch(out,(u,v)=>{const r=.038*Math.sqrt(v),a=TAU*u;return [ex+r*Math.cos(a),tail+.01,cz+r*Math.sin(a)]},.008,()=>[rgb('050506'),0],{crisp:false});
  }
  out.orphan=false;

  // ---- the cabin.
  // Windscreen: tinted, lighter at the top, one soft diagonal reflection.
  const glassColour=(v,streak)=>scaleC(mixC(glassBase,glassTop,smooth(.8,1,v)),1+.12*streak);
  out.kind='glass';
  patch(out,(u,v)=>{
    const y=mix(screenBase.y,roofFront.y,v),z=mix(screenBase.z,roofFront.z,v),w=mix(screenBase.x,roofFront.x,v);
    const x=mix(-w,w,u);
    return [x,y,z-.025*(x/w)**2];
  },step*.85,(p,n,u,v)=>{
    const w=mix(screenBase.x,roofFront.x,v),edgeIn=Math.min(w-Math.abs(p[0]),v*.92,(1-v)*.92);
    if(edgeIn<.02){out.kind='trim';return [rubber,0]}
    out.kind='glass';
    return [glassColour(v,Math.exp(-(((p[0]+.25-.5*v)/.125)**2))),13,.85];
  });
  // Roof, slightly crowned, peak at mid-wheelbase.
  out.kind='paint';
  patch(out,(u,v)=>{
    const y=mix(roofFront.y,roofRear.y,v),w=mix(roofFront.x,roofRear.x,v),x=mix(-w,w,u);
    return [x,y,mix(roofFront.z,roofRear.z,v)+.01*Math.sin(Math.PI*v)-.025*(x/w)**2];
  },step,(p,n)=>topColour(p,n));
  // Steep rear window between the buttresses.
  const backHalf=.47;
  patch(out,(u,v)=>{
    const y=mix(roofRear.y,backBase.y,v),z=mix(roofRear.z,backBase.z,v);
    return [mix(-backHalf,backHalf,u),y,z];
  },step*.85,(p,n,u,v)=>{
    const edgeIn=Math.min(backHalf-Math.abs(p[0]),v*.33,(1-v)*.33);
    if(edgeIn<.02){out.kind='trim';return [rubber,0]}
    out.kind='glass';
    return [glassColour(1-v,Math.exp(-(((p[0]-.15+.3*v)/.125)**2))),13,.85];
  });
  // Side windows from the beltline up to the roof edge, with the buttress
  // (body colour) behind them sweeping down to the engine deck.
  const yFront=h=>mix(screenBase.y-.01,roofFront.y,h),yRear=h=>mix(-.60,roofRear.y+.01,h);
  const yButt=h=>mix(-1.50,roofRear.y,h);
  const sideGlassPoint=(side,y,h)=>{const [xe,ze]=edge(y);return [side*mix(xe-.012,roofRear.x+(roofFront.x-roofRear.x)*smooth(roofRear.y,roofFront.y,y),h),y,mix(ze,1.05,h)]};
  for(const side of sides){
    patch(out,(u,v)=>sideGlassPoint(side,mix(yRear(v),yFront(v),u),v),step*.85,(p,n,u,v)=>{
      const yf=yFront(v),yr=yRear(v),edgeIn=Math.min((yf-p[1])*.8,(p[1]-yr)*.8,v*.30,(1-v)*.30);
      if(edgeIn<.02){out.kind='trim';return [rubber,0]}
      out.kind='glass';
      return [glassColour(v,Math.exp(-(((p[1]-.25-.45*v)/.125)**2))),14,.85];
    });
    // The pillar edges as lines of long splats, so they do not step.
    out.kind='trim';
    const pillar=[],rear=[];
    for(let k=0;k<=12;k++){const h=k/12;pillar.push(add(sideGlassPoint(side,yFront(h)-.006,h),[side*.002,0,0]));rear.push(add(sideGlassPoint(side,yRear(h)+.006,h),[side*.002,0,0]))}
    line(out,pillar,.009,rubber,0,()=>[side,0,.3]);
    line(out,rear,.009,rubber,0,()=>[side,0,.3]);
    out.kind='paint';
    // The buttress: outer face continuing the side glass plane.
    patch(out,(u,v)=>sideGlassPoint(side,mix(yButt(v),yRear(v),u),v),step,(p,n,u,v)=>[mixC(paintFor(n),sky,v>.8?.18:0)]);
    // Its inner face, down to the deck beside the rear window and engine cover.
    patch(out,(u,v)=>{
      const h=1-u,top=sideGlassPoint(side,yButt(h),h);
      const deckZ=section(top[1])[0][1];
      return [side*mix(Math.abs(top[0]),backHalf+.03,v),top[1],mix(top[2],deckZ+.002,v)];
    },step,(p,n)=>[scaleC(paintFor(n),.80)]);
  }
  // Engine cover louvres: seven crisp transverse slots, 3 cm wide.
  out.kind='trim';
  for(let k=0;k<7;k++){
    const y=-.76-.105*k,z=section(y)[0][1]+.003;
    for(const dy of [-.0075,.0075])line(out,[[-.44,y+dy,z],[.44,y+dy,z]],.0065,void_,0);
    line(out,[[-.44,y+.018,z+.001],[.44,y+.018,z+.001]],.004,mixC(rosso,sky,.35),12);
  }
  // A minimal interior seen through the glass: dash top, two headrests and
  // the steering wheel rim (driver on the left).
  out.orphan=true;out.kind='trim';
  patch(out,(u,v)=>[mix(-.74,.74,u),mix(.58,.92,v),mix(.735,.75,v)],.03,()=>[rgb('121314'),0],{crisp:false});
  for(const x of [-.36,.36]){
    box(out,[x-.125,-.40,.80],[x+.125,-.31,1.0],.03,(p,n,c,hi)=>[rgb(c===2&&hi?'2a2b2d':'161718'),0]);
    box(out,[x-.2,-.30,.42],[x+.2,-.20,.80],.05,()=>[rgb('141516'),0]);
  }
  {
    const centre=[-.36,.42,.80],tilt=.45;
    for(let i=0;i<40;i++){
      const a=TAU*i/40,c=Math.cos(a)*.18,s=Math.sin(a)*.18;
      const p=add(centre,[c,s*Math.sin(tilt),s*Math.cos(tilt)]);
      const t=[-Math.sin(a),Math.cos(a)*Math.sin(tilt),Math.cos(a)*Math.cos(tilt)];
      out.disc(p,t,[0,Math.cos(tilt),-Math.sin(tilt)],.016,.012,rgb('101011'),0,.98,.012);
    }
  }
  out.orphan=false;

  // ---- side details: door shut lines, handle slot, intake, mirror, arches.
  for(const side of sides){
    const sp=(y,z)=>sidePoint(side,y,z,.003),dark=scaleC(rosso,.30);
    const doorFront=.78,doorBack=-.50,doorLow=.275;
    const top=y=>edge(y)[1]-.03;
    const onSide=sideNormalOf(side);
    out.kind='paint';
    const pts=[];
    for(let k=0;k<=8;k++){const z=mix(doorLow,top(doorFront),k/8);pts.push(sp(doorFront+.02*(k/8),z))}
    line(out,pts,.003,dark,12,onSide);
    const back=[];
    for(let k=0;k<=8;k++){const z=mix(doorLow,top(doorBack),k/8);back.push(sp(doorBack,z))}
    line(out,back,.003,dark,12,onSide);
    const low=[];
    for(let k=0;k<=16;k++)low.push(sp(mix(doorBack,doorFront,k/16),doorLow));
    line(out,low,.003,dark,12,onSide);
    // Flush handle slot, 12 x 2 cm, at the rear of the door below the window.
    out.kind='trim';
    line(out,[sp(-.36,edge(-.36)[1]-.075),sp(-.48,edge(-.48)[1]-.075)],.01,rgb('0c0c0d'),0,onSide);
    // Intake recess: walls darkening towards a black back wall, four slats.
    const depth=.075,inner=(y,z,d)=>{const q=sidePoint(side,y,z,0),n=sideNormal(y,z);return [q[0]-side*n[0]*d,y,z]};
    const yAt=(z,t)=>mix(intake.back,intake.front-.25*(z-intake.low),t);
    patch(out,(u,v)=>{const z=mix(intake.low,intake.high,v);return inner(yAt(z,u),z,depth)},.012,()=>[void_,0],{crisp:false});
    for(const [z,flip] of [[intake.low,1],[intake.high,-1]])
      patch(out,(u,v)=>inner(yAt(z,u),z,v*depth),.010,(p,n,u,v)=>[scaleC(paintFor([0,0,flip>0?1:0]),.55*(1-v)+.05),0],{crisp:false});
    for(const t of [0,1])patch(out,(u,v)=>{const z=mix(intake.low,intake.high,u);return inner(yAt(z,t),z,v*depth)},.010,(p,n,u,v)=>[scaleC(rosso,.45*(1-v)+.05),0],{crisp:false});
    for(const z of [.405,.45,.495,.54])patch(out,(u,v)=>inner(yAt(z,u),z,mix(.010,depth,v)),.008,()=>[rgb('1b1c1e'),0],{thick:.002});
    // Mirror: a wedge housing 15 x 7 x 9 cm on the front top corner of the
    // door, body colour over a black base.
    out.orphan=true;
    {
      const [xe,ze]=edge(.70),x0=xe+.005;
      const wedge=(u,w,h)=>[side*(x0+.03+.15*u),.70-.09*w*(1-.25*h),ze+.05+.07*h];
      out.kind='paint';
      patch(out,(u,w)=>wedge(u,w,1),.012,(p,n)=>[paintFor([0,0,1])],{crisp:false});
      patch(out,(u,h)=>wedge(u,0,h),.012,(p,n)=>[paintFor([0,.8,.3])],{crisp:false});
      patch(out,(w,h)=>wedge(1,w,h),.012,(p,n)=>[paintFor([1,0,0])],{crisp:false});
      out.kind='trim';
      patch(out,(u,h)=>wedge(u,1,h),.012,()=>[rgb('2a3238'),0],{crisp:false});
      patch(out,(u,w)=>wedge(u,w,0),.012,()=>[rgb('151617'),0],{crisp:false});
      line(out,[[side*(xe-.005),.66,ze+.01],[side*(x0+.06),.655,ze+.055]],.012,rgb('151617'),0);
    }
    out.orphan=false;
    // Wheel arches: a crisp lip, then black inside.
    for(const a of arches){
      const bottom=Math.asin((sill-wheelRadius)/archRadius);
      const n=Math.ceil((Math.PI-2*bottom)*archRadius/.011);
      for(let i=0;i<=n;i++){
        const th=bottom+(Math.PI-2*bottom)*i/n,y=a+archRadius*Math.cos(th),z=wheelRadius+archRadius*Math.sin(th);
        const {x}=sideAt(y,z),tangent=[0,-Math.sin(th),Math.cos(th)],radial=[0,Math.cos(th),Math.sin(th)];
        const painted=z>skirt;
        out.kind=painted?'paint':'trim';
        out.disc([side*(x+.002),y,z],tangent,[1,0,0],.016,.006,painted?mixC(paintFor([0,0,.4]),sky,.10):satin,painted?12:0);
        out.kind='trim';
        out.disc([side*(x-.012),y-radial[1]*.004,z-radial[2]*.004],tangent,[1,0,0],.016,.012,void_,0);
      }
      const front=a>0,innerX=(front?sportsTrack.front-tyreHalf.front:sportsTrack.rear-tyreHalf.rear)-.02;
      out.kind='trim';
      patch(out,(u,v)=>{
        const th=mix(bottom,Math.PI-bottom,u),r=wheelRadius+.018,y=a+r*Math.cos(th),z=wheelRadius+r*Math.sin(th);
        const x=mix(sideAt(y,Math.max(z,sill)).x-.02,innerX,v);
        return [side*x,y,Math.min(z,topAt(y,x)-.015)];
      },.025,(p)=>p[2]>=topAt(p[1],Math.abs(p[0]))-.0151?null:[void_,0],{crisp:false});
    }
  }
  return out;
}

// ---- the wheels ---------------------------------------------------------------------
// Low-profile tyre with a smooth sidewall and a gold "telephone dial" rim: a
// flat face with nine round holes, a recessed dark centre and a dark brake
// disc behind. Local frame: x outwards, (y,z)=r(cos a, sin a).
const dialHoles=9,dialRing=.165,dialHole=.042;
function buildSportsWheel(front,step){
  const out=makeCollector(),w=front?tyreHalf.front:tyreHalf.rear,R=wheelRadius;
  const tyre=rgb('1b1b1d'),wall=rgb('1f1f21');
  const at=(x,r,a)=>[x,r*Math.cos(a),r*Math.sin(a)];
  out.kind='tyre';
  // Tread with rounded shoulders, then smooth, slightly bulged sidewalls.
  patch(out,(u,v)=>{const x=mix(-w,w,v),e=Math.max(0,Math.abs(x)-(w-.03))/.03;return at(x,R-.02*e*e,TAU*u)},step,()=>[tyre,0],{crisp:false});
  for(const s of [1,-1])patch(out,(u,v)=>{const r=mix(rimRadius+.006,R-.02,v);return at(s*(w+.006*Math.sin(Math.PI*v)),r,TAU*u)},s>0?step:step*1.6,(p,n,u,v)=>[scaleC(wall,.85+.3*v),0],{crisp:false});
  patch(out,(u,v)=>at(mix(w-.05,-w+.02,v),rimRadius-.012,TAU*u),step*1.8,()=>[rgb('0c0c0d'),0],{crisp:false});
  out.kind='rim';
  // Rim lip and the short dish down to the dial face.
  patch(out,(u,v)=>at(w-.004-.010*v,rimRadius-.004*v,TAU*u),step*.6,()=>[goldLight,0],{crisp:false});
  patch(out,(u,v)=>at(w-.014-.020*v,mix(rimRadius-.006,.245,v),TAU*u),step*.7,(p,n,u,v)=>[mixC(goldLight,gold,v),0],{crisp:false});
  // The dial face with its holes (black through to the disc).
  const faceX=w-.036;
  patch(out,(u,v)=>at(faceX,mix(.045,.247,v),TAU*u),step*.55,(p,n,u,v)=>{
    const r=Math.hypot(p[1],p[2]),a=Math.atan2(p[2],p[1]);
    for(let k=0;k<dialHoles;k++){
      const ha=TAU*k/dialHoles+.2,dy=p[1]-dialRing*Math.cos(ha),dz=p[2]-dialRing*Math.sin(ha);
      if(dy*dy+dz*dz<dialHole*dialHole)return null;
    }
    return [mixC(goldDark,gold,smooth(.05,.22,r)),0];
  },{crisp:false});
  for(let k=0;k<dialHoles;k++){
    const ha=TAU*k/dialHoles+.2;
    for(let i=0;i<14;i++){
      const a=TAU*i/14,c=[faceX-.004,dialRing*Math.cos(ha)+dialHole*Math.cos(a),dialRing*Math.sin(ha)+dialHole*Math.sin(a)];
      out.disc(c,[0,-Math.sin(a),Math.cos(a)],[1,0,0],.011,.006,goldDark,0,.98,.002);
    }
  }
  // Recessed dark centre with a gold nut ring.
  patch(out,(u,v)=>at(faceX-.015,.042*Math.sqrt(v),TAU*u),step*.5,(p,n,u,v)=>[v>.55&&v<.8?gold:rgb('161617'),0],{crisp:false});
  // Dark brake disc behind the face.
  patch(out,(u,v)=>at(w-.11,mix(.07,.205,v),TAU*u),step,(p,n,u,v)=>[rgb(v>.15&&v<.9?'2b2c2e':'1c1d1f'),0],{crisp:false});
  return {out,w};
}

// ---- pairing ---------------------------------------------------------------------------
// Pairs points of A with points of B (flat xyz arrays, comparable coordinates)
// by splitting both again and again at matching shares along the longest axis.
// Where the counts differ, the extra points of the larger set are spread evenly
// and left over. Returns [pairs (index into A -> index into B, -1), leftA, leftB].
function pairShares(A,ia,B,ib){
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

// Surface coordinates of a body cloud: u along the length, v the angle round
// the section (scaled to metres), r the distance from the section centre.
// The section bounds are measured per slice of the car itself.
function surfaceCoordinates(points,ids,slices=48){
  let y0=Infinity,y1=-Infinity;
  for(const i of ids){const y=points(i)[1];y0=Math.min(y0,y);y1=Math.max(y1,y)}
  const lo=new Float64Array(slices).fill(Infinity),hi=new Float64Array(slices).fill(-Infinity),wide=new Float64Array(slices);
  const slice=y=>Math.min(slices-1,Math.max(0,Math.floor((y-y0)/(y1-y0)*slices)));
  for(const i of ids){const p=points(i),k=slice(p[1]);lo[k]=Math.min(lo[k],p[2]);hi[k]=Math.max(hi[k],p[2]);wide[k]=Math.max(wide[k],Math.abs(p[0]))}
  // Smooth the slice bounds a little so a single splat does not dent them.
  const soft=a=>a.map((v,k)=>{let s=0,n=0;for(let d=-1;d<=1;d++){const w=a[k+d];if(Number.isFinite(w)){s+=w;n++}}return n?s/n:v});
  const zLo=soft(lo),zHi=soft(hi),xW=soft(wide);
  const out=new Float32Array(ids.length*3);
  ids.forEach((i,n)=>{
    const p=points(i),k=slice(p[1]);
    const zc=(zLo[k]+zHi[k])/2,hz=Math.max(.05,(zHi[k]-zLo[k])/2),hx=Math.max(.05,xW[k]);
    const sx=p[0]/hx,sz=(p[2]-zc)/hz;
    out[3*n]=(p[1]-y0)/(y1-y0)*4.1;
    out[3*n+1]=Math.atan2(sx,sz)*.55;
    out[3*n+2]=Math.hypot(sx,sz)*.15;
  });
  return out;
}

// Builds splats with `build(step)`, choosing the step so the shape uses about
// `share` of `count`.
const lastStep=new Map();
function fitted(build,count,step0,key,share=.97){
  let step=lastStep.get(key)??step0,shape=build(step);
  for(let k=0;k<6&&(shape.length>count||shape.length<(share-.04)*count);k++){
    step*=Math.sqrt(shape.length/(share*count));
    shape=build(step);
  }
  lastStep.set(key,step);
  while(shape.length>count)shape.pop();
  return shape;
}

// ---- small 3D helpers for records ------------------------------------------------------
function axesToSplat(a){
  const s=a.map(len);
  const e0=a[0].map(v=>v/(s[0]||1));
  let e1=a[1].map((v,i)=>v-dot(a[1],e0)*e0[i]);
  const l1=len(e1)||1;e1=e1.map(v=>v/l1);
  const e2=cross(e0,e1);
  const m00=e0[0],m10=e0[1],m20=e0[2],m01=e1[0],m11=e1[1],m21=e1[2],m02=e2[0],m12=e2[1],m22=e2[2];
  const trace=m00+m11+m22;
  let q;
  if(trace>0){const r=Math.sqrt(1+trace)*2;q=[.25*r,(m21-m12)/r,(m02-m20)/r,(m10-m01)/r]}
  else if(m00>m11&&m00>m22){const r=Math.sqrt(1+m00-m11-m22)*2;q=[(m21-m12)/r,.25*r,(m01+m10)/r,(m02+m20)/r]}
  else if(m11>m22){const r=Math.sqrt(1+m11-m00-m22)*2;q=[(m02-m20)/r,(m01+m10)/r,.25*r,(m12+m21)/r]}
  else{const r=Math.sqrt(1+m22-m00-m11)*2;q=[(m10-m01)/r,(m02+m20)/r,(m12+m21)/r,.25*r]}
  const n=Math.hypot(...q);
  return {axes:s.map(v=>Math.max(v,.0015)),rotation:q.map(v=>v/n)};
}

// ---- the targets ------------------------------------------------------------------------
// Each morph record: the sports splat (16 floats as in splat-format.js, with
// the type slot holding 1 for a part without partner), then the point on the
// rally body such a part slides onto and how far that point travels.
export const morphTexels=6;
const morphFloats=morphTexels*4;
const rallyOrphans=new Set(['roofLamps','seats','floor','spoiler','plate','exhaust','mirror','shut']);
const rallyKind=(material,lum)=>material===12?'paint':material===13||material===14?'glass':material===2?'lamp':material===1?'tail':'trim';

export function makeSportsTargets(car){
  const count=car.count,out=new Float32Array(count*morphFloats);
  const rally=new Float32Array(count*recordFloats);
  for(let i=0;i<count;i++)packSplat(rally,i,car.data,i,1);
  const rp=i=>[rally[i*16],rally[i*16+1],rally[i*16+2]];
  const write=(i,s,flag=0,carrier=null)=>{
    const {axes,rotation}=axesToSplat(s.axes);
    out.set([...s.p,s.opacity,...axes,flag,...rotation,...s.c,s.material],i*morphFloats);
    if(carrier)out.set([...carrier[0],0,...carrier[1],0],i*morphFloats+16);
  };
  const copy=(i,shift)=>{
    out.set(rally.subarray(i*16,i*16+16),i*morphFloats);
    out[i*morphFloats+7]=0;
    for(let d=0;d<3;d++)out[i*morphFloats+d]+=shift[d];
  };
  // Lamp beams and brake glow keep their own partners.
  const fixed=new Set(),orphanX=[];
  for(const part of car.parts){
    const range=[];for(let i=part.first;i<part.first+part.count;i++)range.push(i);
    if(part.name==='beam'){
      const shift=[part.side*(sportsLamp[0]-lampMount.x),sportsLamp[1]-lampMount.y,sportsLamp[2]-lampMount.z];
      for(const i of range){copy(i,shift);fixed.add(i)}
    }else if(part.name==='brakeGlow'){
      for(const i of range){write(i,{p:[part.side*.45,tail-.03,.67],axes:[[.34,0,0],[0,.03,0],[0,0,.028]],c:rgb('ff2d14'),material:4,opacity:.58});fixed.add(i)}
    }else if(rallyOrphans.has(part.name))for(const i of range){orphanX.push(i);fixed.add(i)}
  }
  // The rally body by kind.
  const lum=i=>.3*rally[i*16+12]+.59*rally[i*16+13]+.11*rally[i*16+14];
  const rallyIds=[];
  for(let i=0;i<car.body.count;i++)if(!fixed.has(i))rallyIds.push(i);
  // The sports body, built to use most of the splats.
  const body=fitted(buildSportsBody,rallyIds.length+orphanX.length,.0218,'body',.95);
  const sportsIds=[],orphanY=[];
  body.forEach((s,i)=>(s.orphan?orphanY:sportsIds).push(i));
  // Surface coordinates of both bodies, then pairs within each kind.
  const ru=surfaceCoordinates(rp,rallyIds),su=surfaceCoordinates(i=>body[i].p,sportsIds);
  const rIndex=new Map(rallyIds.map((id,n)=>[id,n])),sIndex=new Map(sportsIds.map((id,n)=>[id,n]));
  const R=new Float32Array(count*3),S=new Float32Array(body.length*3);
  rallyIds.forEach((id,n)=>R.set(ru.subarray(3*n,3*n+3),3*id));
  sportsIds.forEach((id,n)=>S.set(su.subarray(3*n,3*n+3),3*id));
  const byKind=(ids,kindOf)=>{const m=new Map();for(const i of ids){const k=kindOf(i);if(!m.has(k))m.set(k,[]);m.get(k).push(i)}return m};
  const rKinds=byKind(rallyIds,i=>rallyKind(rally[i*16+15],lum(i))),sKinds=byKind(sportsIds,i=>body[i].kind??'trim');
  const pairs=new Map();let restR=[],restS=[];
  for(const [kind,ids] of rKinds){
    const [p,la,lb]=pairShares(R,Int32Array.from(ids),S,Int32Array.from(sKinds.get(kind)??[]));
    p.forEach((b,a)=>pairs.set(a,b));restR.push(...la);restS.push(...lb);
  }
  for(const [kind,ids] of sKinds)if(!rKinds.has(kind))restS.push(...ids);
  // What is left of each kind pairs across kinds, still by surface position.
  {
    const [p,la,lb]=pairShares(R,Int32Array.from(restR),S,Int32Array.from(restS));
    p.forEach((b,a)=>pairs.set(a,b));restR=la;restS=lb;
  }
  pairs.forEach((b,a)=>write(a,body[b]));
  // Parts without a partner: the rally part slides onto the nearest paired
  // rally splat (and travels with it) while it shrinks; the sports part grows
  // in its place once the change has passed. Matched by place, so a splat
  // disappears and appears in the same corner of the car.
  const grid=new Map(),cell=.06,keyOf=(x,y,z)=>`${Math.floor(x/cell)},${Math.floor(y/cell)},${Math.floor(z/cell)}`;
  pairs.forEach((b,a)=>{const k=keyOf(...rp(a));if(!grid.has(k))grid.set(k,[]);grid.get(k).push(a)});
  const nearestPaired=p=>{
    const cx=Math.floor(p[0]/cell),cy=Math.floor(p[1]/cell),cz=Math.floor(p[2]/cell);
    for(let r=0;r<40;r++){
      let best=-1,bestD=Infinity;
      for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++)for(let dz=-r;dz<=r;dz++){
        if(Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dz))!==r)continue;
        const list=grid.get(`${cx+dx},${cy+dy},${cz+dz}`);
        if(list)for(const a of list){const d=len(sub(rp(a),p));if(d<bestD){bestD=d;best=a}}
      }
      if(best>=0)return best;
    }
    return pairs.keys().next().value;
  };
  const X=[...orphanX,...restR],Y=[...orphanY,...restS];
  const XP=new Float32Array(count*3),YP=new Float32Array(body.length*3);
  for(const i of X)XP.set(rp(i),3*i);
  for(const i of Y)YP.set(body[i].p,3*i);
  const [op,lx,ly]=pairShares(XP,Int32Array.from(X),YP,Int32Array.from(Y));
  // Any sports part still without a rally splat takes one of the rest.
  ly.forEach((b,n)=>{if(n<lx.length)op.set(lx[n],b)});
  for(const i of X){
    const a=nearestPaired(rp(i)),carrier=[rp(a),sub(body[pairs.get(a)].p,rp(a))];
    const b=op.get(i);
    const target=b===undefined?{p:add(carrier[0],carrier[1]),axes:[[.002,0,0],[0,.002,0],[0,0,.002]],c:[0,0,0],material:0,opacity:0}:body[b];
    write(i,target,1,carrier);
  }
  // Wheels: built per axle, paired tyre with tyre and rim with rim in the
  // wheel's own frame, radius measured within each kind.
  car.wheels.forEach((wheel,wi)=>{
    const front=wheelLayout[wi].pivot[1]>0,side=Math.sign(wheelLayout[wi].pivot[0]);
    const from=wheelLayout[wi].pivot,to=sportsWheelLayout[wi].pivot;
    const built=fitted(step=>buildSportsWheel(front,step).out,wheel.count,front?.024:.025,front?'front':'rear',.99);
    const n=wheel.count;
    const local=i=>{const k=(wheel.first+i)*16;return [side*(rally[k]-from[0]),rally[k+1]-from[1],rally[k+2]-from[2]]};
    const rimOf=i=>{const k=(wheel.first+i)*16;return .3*rally[k+12]+.59*rally[k+13]+.11*rally[k+14]>.3?'rim':'tyre'};
    const polar=(get,ids)=>{
      let r0=Infinity,r1=-Infinity,x0=Infinity,x1=-Infinity;
      for(const i of ids){const p=get(i),r=Math.hypot(p[1],p[2]);r0=Math.min(r0,r);r1=Math.max(r1,r);x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0])}
      const outP=new Float32Array(ids.length*3);
      ids.forEach((i,m)=>{const p=get(i),r=Math.hypot(p[1],p[2]),rr=.05+.3*(r-r0)/Math.max(1e-6,r1-r0),a=Math.atan2(p[2],p[1]);
        outP.set([rr*Math.cos(a),rr*Math.sin(a),.25*(p[0]-x0)/Math.max(1e-6,x1-x0)],3*m)});
      return outP;
    };
    const Aw=new Float32Array(n*3),Bw=new Float32Array(Math.max(built.length,1)*3);
    const aK=new Map(),bK=new Map();
    for(let i=0;i<n;i++){const k=rimOf(i);if(!aK.has(k))aK.set(k,[]);aK.get(k).push(i)}
    built.forEach((s,i)=>{const k=s.kind;if(!bK.has(k))bK.set(k,[]);bK.get(k).push(i)});
    for(const [k,ids] of aK){const P=polar(local,ids);ids.forEach((i,m)=>Aw.set(P.subarray(3*m,3*m+3),3*i))}
    for(const [k,ids] of bK){const P=polar(i=>built[i].p,ids);ids.forEach((i,m)=>Bw.set(P.subarray(3*m,3*m+3),3*i))}
    const wp=new Map();let la=[],lb=[];
    for(const [k,ids] of aK){const [p,a,b]=pairShares(Aw,Int32Array.from(ids),Bw,Int32Array.from(bK.get(k)??[]));p.forEach((b2,a2)=>wp.set(a2,b2));la.push(...a);lb.push(...b)}
    for(const [k,ids] of bK)if(!aK.has(k))lb.push(...ids);
    {const [p,a]=pairShares(Aw,Int32Array.from(la),Bw,Int32Array.from(lb));p.forEach((b2,a2)=>wp.set(a2,b2));la=a}
    for(let i=0;i<n;i++){
      const b=wp.get(i);
      // Into body space around the sports hub, mirrored for the left wheels.
      const s=b===undefined?{p:[0,0,0],axes:[[.002,0,0],[0,.002,0],[0,0,.002]],c:[0,0,0],material:0,opacity:0}:built[b];
      const p=[to[0]+side*s.p[0],to[1]+s.p[1],to[2]+s.p[2]];
      write(wheel.first+i,{...s,p,axes:s.axes.map(a=>[side*a[0],a[1],a[2]])});
    }
  });
  return out;
}

// The rally car with its sports car targets attached (car.morph).
export function makePlayerCar(){
  const car=makeRallyCar();
  car.morph=makeSportsTargets(car);
  return car;
}

// Wheel hubs for a morph state t (0 rally, 1 sports), written into `out`.
export function morphPivots(t,out=wheelLayout.map(()=>[0,0,0])){
  for(let i=0;i<4;i++)for(let k=0;k<3;k++)out[i][k]=mix(wheelLayout[i].pivot[k],sportsWheelLayout[i].pivot[k],t);
  return out;
}

// The driving model for a morph state t: wheel positions, wheelbase, a lower
// centre of mass and the footprint for collisions.
const sportsSpec=specAt(1);
function specAt(t){
  return {...defaultCar,
    wheels:defaultCar.wheels.map((w,i)=>({...w,x:mix(w.x,sportsWheelLayout[i].pivot[0],t),y:mix(w.y,sportsWheelLayout[i].pivot[1],t)})),
    wheelbase:mix(wheelbase,sportsWheelbase,t),cgHeight:mix(defaultCar.cgHeight,.40,t),
    footprint:[mix(1.17,1.22,t),mix(.81,.86,t)]};
}
export function morphSpec(t){
  return t<=0?defaultCar:t>=1?sportsSpec:specAt(t);
}

// The car shader's blend. The rally record is already in p, s, q, surface.
// A band about half the car long runs from the nose to the tail (its
// edge wobbles with smooth 15 cm noise); inside it each splat moves from its
// rally place to its sports place, a little enlarged so the surface stays
// closed, and glows like metal being re-formed. Wheels change with their hubs.
export const carMorphShader=`
uniform float carMorph;
uniform int morphOffset,morphCount;
float morphGlow=0.,morphLocal=0.;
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
float morphWave(vec3 at,float ease){
  float along=clamp((${nose.toFixed(2)}-at.y)/${(nose-tail).toFixed(2)},0.,1.)+.10*(morphNoise(at/.15)-.5);
  return smoothstep(0.,1.,clamp((ease*1.6-.05-along)/.5,0.,1.));
}
void morphCar(int index,inout vec4 p,inout vec4 s,inout vec4 q,inout vec4 surface){
  int k=morphOffset+index*${morphTexels};
  ivec3 uv=ivec3(k%2048,(k/2048)%cloudRows,k/2048/cloudRows);
  vec4 p2=texelFetch(cloud,uv,0),s2=texelFetch(cloud,uv+ivec3(1,0,0),0);
  vec4 q2=texelFetch(cloud,uv+ivec3(2,0,0),0),c2=texelFetch(cloud,uv+ivec3(3,0,0),0);
  float ease=smoothstep(0.,1.,carMorph);
  if(s.w>=5.){
    // Wheel splats: the rim and tyre change shape as the hubs move.
    p=mix(p,p2,ease);s.xyz=mix(s.xyz,s2.xyz,ease);
    q=normalize(mix(q,dot(q,q2)<0.?-q2:q2,ease));
    surface.rgb=mix(surface.rgb,c2.rgb,ease);
    morphLocal=ease;
    return;
  }
  if(s2.w>.5){
    // A part without partner: the rally part shrinks onto the body and
    // travels with it, then the sports part grows in its own place.
    vec4 a=texelFetch(cloud,uv+ivec3(4,0,0),0),d=texelFetch(cloud,uv+ivec3(5,0,0),0);
    float tx=morphWave(p.xyz,ease),ty=morphWave(p2.xyz,ease);
    if(tx<.4){
      float k2=smoothstep(0.,.4,tx);
      p.xyz=mix(p.xyz,a.xyz,k2)+d.xyz*tx;s.xyz*=1.-k2;
      morphLocal=0.;
    }else if(ty>.6){
      p=p2;s.xyz=s2.xyz*smoothstep(.6,1.,ty);q=q2;surface=c2;
      morphLocal=1.;
    }else{p.w=0.;s.xyz*=0.;}
    return;
  }
  float t=morphWave(p.xyz,ease);
  vec3 grown=max(s.xyz,s2.xyz)*1.15;
  p=mix(p,p2,t);
  s.xyz=max(mix(s.xyz,s2.xyz,t),grown*smoothstep(0.,.35,sin(3.14159265*t)));
  q=normalize(mix(q,dot(q,q2)<0.?-q2:q2,t));
  surface.rgb=mix(surface.rgb,c2.rgb,t);
  if(t>=.5)surface.a=c2.a;
  morphGlow=.5*clamp(1.-abs(t-.5)*4.,0.,1.);
  morphLocal=t;
}
`;
