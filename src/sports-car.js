// The player's second shape: a compact, mid-engine Italian gran turismo.
// The hips sweep into a narrow waist beneath a single arch of roof and glass.
//
// It is not a second model. Every splat of the rally car (rally.js) gets a
// partner here: a record with its own place, size, rotation, colour, opacity
// and material. Both are forms of one morph set (engine/morph.js): the rally
// car is form 0, the sports car form 1, and the shader blends any form into
// any other, so the car flows from one shape into the next. Further forms
// (car.morph.add) need no change here.
//
// The sports car is built on its own (sportsBodySteps, buildSportsWheel) and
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
import {makeMorphSet,morphWave,morphShader,pairByShares as pairShares,formFloats,hintFloats,modeStep} from './engine/morph.js';
import {wheelLayout,wheelRadius,wheelbase} from './wheels.js';
import {lampMount} from './headlights.js';
import {makeRallyCar,rallyRoundel,rallyOrange} from './rally.js';
import {finishSteps,due} from './engine/steps.js';
import {defaultCar} from './vehicle-model.js';
import {addSwarmForm,swarmShader} from './fast-travel.js';
import {boatStowShader,boatSeam} from './boat-form.js';
import {planeShader} from './plane-form.js';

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
// A cubic in the longitudinal direction. At each station the two panels
// share a tangent; a reversal (e.g. at the waist) has a horizontal tangent.
function profile(rows){
  const slopes=rows.map((row,i)=>row.map((v,k)=>{
    const a=rows[i-1],b=rows[i+1];
    if(!a)return (b[k]-v)/(b[0]-row[0]);
    if(!b)return (v-a[k])/(row[0]-a[0]);
    const l=(v-a[k])/(row[0]-a[0]),r=(b[k]-v)/(b[0]-row[0]);
    return l*r>0?2*l*r/(l+r):0;
  }));
  return y=>{
    let i=1;
    while(i<rows.length-1&&y<rows[i][0])i++;
    const a=rows[i-1],b=rows[i],d=b[0]-a[0],t=clamp((y-a[0])/d,0,1);
    return b.slice(1).map((v,k)=>mix(a[k+1],v,t*t*(3-2*t))+
      d*t*(1-t)*((1-t)*slopes[i-1][k+1]-t*slopes[i][k+1]));
  };
}

// ---- dimensions ------------------------------------------------------------------
export const sportsWheelbase=2.50;
const frontAxle=1.22,rearAxle=-1.28,nose=2.12,tail=-1.98;
// The two posts slide up through the deck. The blade turns about their tips.
const spoilerY=-1.86,spoilerZ=.79,spoilerTravel=.215;
export function makeSpoiler(){
  let up=false,position=0;
  return (speed,sports,dt)=>{
    if(sports===0){up=false;position=0;return 0}
    if(sports===1&&speed>=100/3.6)up=true;
    else if(speed<=75/3.6||sports<1)up=false;
    position=clamp(position+(up?1:-1)*dt/.65,0,1);
    return smooth(0,1,position)*smooth(.6,1,sports);
  };
}
// Tyres tucked under the arch lips, 236 mm at the front and 310 mm aft.
export const sportsTrack={front:.84,rear:.835};
const tyreHalf={front:.118,rear:.155},rimRadius=.262,archRadius=wheelRadius+.03;
export const sportsWheelLayout=wheelLayout.map(w=>{
  const [x,,z]=w.pivot,front=w.pivot[1]>0;
  return {...w,pivot:[Math.sign(x)*(front?sportsTrack.front:sportsTrack.rear),front?frontAxle:rearAxle,z]};
});
// The front face: a thin painted blade, under it a black band leaning back
// 15 degrees with the two lamp units, then the bumper with one central intake.
const blade={low:.41,high:.47},band={low:.325,high:.41};
const faceY=z=>nose-.012-.05*(blade.high-z)/(blade.high-.13);
const bandY=z=>faceY(band.low)-.022-(z-band.low)*.268;
export const sportsLamp=[.52,bandY(.3675)+.004,.3675];
// The pop-up lamp pods in the bonnet. Each is a small box whose top is the
// body-colour lid; with the lights on it turns up 31 degrees about the rear
// edge of the lid (in the shader). The front face is cut so that it stands
// upright when the pod is up, its lamps aiming down the road 2 degrees low.
const lid={x0:.30,x1:.75,y0:1.56,y1:1.74},popupHinge=lid.y0;
export const popupAngle=.54;
// The lamp lens sits 5.4 cm down the 11 cm face (its middle).
const popupTilt=.035,podFace=.11,lensW=.054,lidCentre=(lid.x0+lid.x1)/2;
const inLid=p=>Math.abs(p[0])>lid.x0&&Math.abs(p[0])<lid.x1&&p[1]>lid.y0&&p[1]<lid.y1;

// Half sections [station, spine, shoulder height, half breadth]. The
// shoulder and the widest point peak over each wheel. A softer valley
// between them leaves a painted ledge below the side windows.
const crease=y=>.47+(nose-y)*.051;
const sections=profile([
  [nose, .470,.474,.757],
  [2.079,.500,.527,.856],
  [1.95, .542,.601,.926],
  [1.76, .602,.691,.959],
  [1.49, .665,.792,.977],
  [1.21, .716,.824,.985],
  [ .925,.744,.774,.970],
  [ .52, .747,.729,.935],
  [ .08, .742,.723,.900],
  [-.23, .745,.733,.905],
  [-.69, .765,.790,.964],
  [-1.25,.788,.855,1.016],
  [-1.52,.796,.844,1.007],
  [-1.81,.800,.815,.973],
  [-1.93,.797,.796,.931],
  [tail, .790,.785,.893]]);
const sill=.13,skirt=.212,lowerBreak=.40,tumble=.135;

const edge=y=>section(y)[2];
// Section points from the top centre round the side to the floor centre:
// 0 top centre, 1-3 the rounded deck edge, 4 crease, 5 lower break,
// 6 skirt top, 7 sill, 8 floor centre.
const sectionCache=new Map();
function section(y){
  // Nearby stations have different normals. Sharing a rounded key made
  // the shape depend on which sampling pass had populated the cache.
  const hit=sectionCache.get(y);if(hit)return hit;
  const [zt,ze,xc]=sections(y),zc=crease(y);
  const E=[xc-tumble*(ze-zc),ze],P0=[0,zt],C=[xc,zc];
  const dTop=[P0[0]-E[0],P0[1]-E[1]],dSide=[C[0]-E[0],C[1]-E[1]];
  const lt=Math.hypot(...dTop),ls=Math.hypot(...dSide),r=Math.min(.070,lt/2,ls*.62);
  const e1=[E[0]+dTop[0]/lt*r,E[1]+dTop[1]/lt*r],e2=[E[0]+dSide[0]/(ls||1)*r,E[1]+dSide[1]/(ls||1)*r];
  const em=[E[0]+.29*(e1[0]-E[0]+e2[0]-E[0]),E[1]+.29*(e1[1]-E[1]+e2[1]-E[1])];
  const out=[P0,e1,em,e2,C,[xc-.017,Math.min(lowerBreak,zc-.02)],[xc-.048,skirt],[xc-.085,sill],[0,sill]];
  if(sectionCache.size>40000)sectionCache.clear();
  sectionCache.set(y,out);
  return out;
}
// The glasshouse grows out of the bonnet and settles back into the deck.
// [station, centre height, half width of the crown].
const screenBase={y:.925},backBase={y:-1.415};
const roofLine=profile([
  [screenBase.y,section(screenBase.y)[0][1],.754],
  [.63,.875,.705],[.19,1.07,.625],[-.10,1.117,.60],
  [-.36,1.108,.590],[-.61,1.054,.577],[-1.11,.869,.550],
  [backBase.y,section(backBase.y)[0][1],.535]]);

// ---- colours ---------------------------------------------------------------------
const rosso=rgb('bd1820'),sky=rgb('e9b4b4'),steel=rgb('9fb4c8'),satin=rgb('222326');
const glassBase=rgb('1c2833'),glassTop=rgb('6f8597'),rubber=rgb('0b0b0c'),void_=rgb('0a0a0a');
// Burnished sides rising into a lighter shoulder. The lowest return of
// the rocker lies in shadow.
const paintFor=n=>scaleC(rosso,.81+.28*Math.max(n[2],0)+.56*Math.min(n[2],0));

// ---- building blocks ---------------------------------------------------------------
// Each splat records what kind of thing it is (for the pairing) and whether it
// is a part without a partner in the other car (`orphan`).
function makeCollector(){
  const out=[];
  out.orphan=false;out.popup=0;
  // One flat splat: centre, tangent axes a, b (with their half sizes) and the
  // normal as third axis, thickness t.
  out.disc=(p,ta,tb,sa,sb,c,material=0,opacity=.98,t=.0035)=>{
    const a=unit(ta);let b=sub(tb,a.map(v=>v*dot(tb,a)));b=unit(b);
    const n=cross(a,b);
    out.push({p,axes:[a.map(v=>v*sa),b.map(v=>v*sb),n.map(v=>v*t)],c,material,opacity,orphan:out.orphan,kind:out.kind,popup:out.popup,spoiler:out.spoiler});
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
// A thin line on the surface: one row of splats stretched along it, one
// every `spacing` metres. Lines are drawn over surfaces; they have no partner
// and grow in place.
function line(out,points,width,c,material=0,normalAt=null,spacing=.012){
  const was=out.orphan;out.orphan=true;
  for(let k=0;k+1<points.length;k++){
    const a=points[k],b=points[k+1],d=sub(b,a),l=len(d),n=Math.max(1,Math.ceil(l/spacing));
    for(let i=0;i<n;i++){
      const p=lerp3(a,b,(i+.5)/n),nn=normalAt?normalAt(p):[0,0,1];
      const across=unit(cross(nn,d));
      out.disc(p,d,across,Math.max(spacing*.67,l/n*1.6),width,c,material,.98,.002);
    }
  }
  out.orphan=was;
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
const intake={front:-.489,back:-.837,low:.40,high:.514};
// Round the aft corners, sweeping the front edge up into a painted lip.
function intakeY(z,t){
  const {front,back,low,high}=intake,r=.026;
  const d=Math.max(0,r-Math.min(z-low,high-z));
  const h=(z-low)/(high-low);
  return mix(back+r-Math.sqrt(Math.max(0,r*r-d*d)),front-.165*h*h*(1.9-.9*h),t);
}
const inIntake=(y,z)=>z>intake.low&&z<intake.high&&y<intakeY(z,1)&&y>intakeY(z,0);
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

// The pod with the lid closed (x is the distance from the centre line). Its
// face runs from the front edge of the lid `w` metres down and back; `lift`
// moves off the face along its normal (forward and down while closed).
const faceSlope=popupAngle+popupTilt;
const podFacePoint=(x,w,lift=0)=>[x,lid.y1-Math.sin(faceSlope)*w+Math.cos(faceSlope)*lift,topAt(lid.y1,x)-Math.cos(faceSlope)*w-Math.sin(faceSlope)*lift];
const podFaceNormal=[0,Math.cos(faceSlope),-Math.sin(faceSlope)];
// A closed-pod point turned up about the hinge, as the shader does.
function raisePod(p,angle=popupAngle){
  const z=topAt(popupHinge,Math.abs(p[0])),dy=p[1]-popupHinge,dz=p[2]-z;
  return [p[0],popupHinge+Math.cos(angle)*dy-Math.sin(angle)*dz,z+Math.sin(angle)*dy+Math.cos(angle)*dz];
}
// The middle of the raised lamp lens (right-hand pod): the headlight beams and
// their glow start here.
export const sportsPopupLamp=raisePod(podFacePoint(lidCentre,lensW));

// Characters of the rear plate on a 5 x 7 grid, read from left to right as
// seen from behind (the car's +x is on the right then).
const glyphs={S:['01111','10000','10000','01110','00001','00001','11110'],R:['11110','10001','10001','11110','10100','10010','10001'],
  8:['01110','10001','10001','01110','10001','10001','01110'],0:['01110','10011','10101','10101','10101','11001','01110'],' ':Array(7).fill('00000')};
function plateInk(u,v){
  const text='SR 80',cell=1/(text.length*6+1),x=u/cell-1,row=Math.floor((.88-v)/.76*7);
  if(row<0||row>6||x<0)return false;
  const ch=Math.floor(x/6),col=Math.floor(x%6);
  if(ch>=text.length||col>4)return false;
  return glyphs[text[ch]][row][col]==='1';
}

function* sportsBodySteps(step){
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
    return [mixC(c,steel,.08*band),12,1];
  };
  for(const [y0,y1] of [[nose,screenBase.y],[backBase.y,tail]]){if(due())yield;patch(out,(u,v)=>{
    const y=mix(y0,y1,u),s=section(y),x=mix(-s[1][0],s[1][0],v);
    return [x,y,mix(s[0][1],s[1][1],Math.abs(x)/Math.max(1e-6,s[1][0]))];
  },step,(p,n)=>inLid(p)?null:topColour(p,n),{size:1.55});}
  // Back the thin wing skins over the wheel wells. Wide, staggered discs
  // hide the tyre through the small gaps between primary splat samples.
  for(const side of sides)for(const axle of arches){
    if(due())yield;
    patch(out,(u,v)=>{
      const y=mix(axle-.395,axle+.415,u),x=mix(.56,section(y)[1][0]+.018,v);
      return [side*x,y,topAt(y,x)-.007];
    },step*1.14,(p,n)=>inLid(p)?null:topColour(p,n),{crisp:false,size:1.9});
  }
  // The rounded deck edge catches a light line.
  for(const k of [1,2]){if(due())yield;facet(k,nose,tail,(p,n)=>[mixC(paintFor(n),sky,k===1?.096:.05)],(p)=>inArch(p[1],p[2]),{crisp:false});}
  // The shoulder above the crease, leaning in.
  facet(3,nose,tail,(p,n,u,v)=>[mixC(paintFor(n),sky,.062*(1-smooth(.05,.87,v)))],(p)=>inArch(p[1],p[2]));
  // The upper flank: a dark horizon line right under the crease.
  facet(4,nose,tail,(p,n)=>{
    let c=paintFor(n);
    const below=crease(p[1])-p[2];
    if(below<.045)c=scaleC(c,.89+.11*smooth(.02,.045,below));
    return [c];
  },(p)=>inArch(p[1],p[2])||inIntake(p[1],p[2]));
  // The lower flank, tucked under.
  facet(5,nose,tail,(p,n)=>[scaleC(paintFor(n),.96)],(p)=>inArch(p[1],p[2])||inIntake(p[1],p[2]));
  // The painted rocker rolls under towards a dark floor.
  facet(6,nose,tail,(p,n)=>[scaleC(paintFor(n),.82)],p=>inArch(p[1],p[2]));
  out.kind='trim';
  for(const side of sides){if(due())yield;patch(out,(u,v)=>{
    const y=mix(nose-.06,tail+.04,u),s=section(y);
    return [side*mix(s[7][0]-.02,0,v),y,sill];
  },step*2.4,(p)=>Math.abs(p[0])>.55&&arches.some(a=>Math.abs(p[1]-a)<.42)?null:[scaleC(satin,.55),0],{crisp:false});}

  // ---- front: thin blade, black lamp band, bumper with central intake, splitter.
  const noseS=section(nose);
  out.kind='paint';
  patch(out,(u,v)=>{const z=mix(blade.low,noseS[4][1],v),w=widthAt(noseS,z);return [mix(-w,w,u),faceY(z),z]},step*.7,(p,n)=>[paintFor([0,.5,.5])]);
  out.kind='trim';
  // The blade's underside, a shadow line over the band.
  patch(out,(u,v)=>{const w=widthAt(noseS,blade.low);return [mix(-w,w,u),mix(faceY(blade.low),bandY(band.high),v),blade.low]},step*.7,()=>[void_,0],{crisp:false});
  patch(out,(u,v)=>{const z=mix(band.low,band.high,v),w=widthAt(noseS,z)-.004;return [mix(-w,w,u),bandY(z),z]},step*.7,()=>[rgb('17181a'),0]);
  out.kind='paint';
  // One slim, recessed cooling slot, with semicircular ends.
  const slotZ=.244,slotHalf=.416,slotR=.037;
  patch(out,(u,v)=>{const z=mix(sill+.035,band.low,v),w=widthAt(noseS,z);return [mix(-w,w,u),faceY(z),z]},step*.56,p=>{
    if(Math.hypot(Math.max(0,Math.abs(p[0])-slotHalf),p[2]-slotZ)<slotR)return null;
    return [paintFor([0,.4,0])];
  });
  out.kind='trim';
  patch(out,(u,v)=>{const z=mix(sill,sill+.035,v),w=widthAt(noseS,z);return [mix(-w,w,u),faceY(z),z]},step*.7,()=>[satin,0]);
  const slotPoint=(u,v,d)=>{
    const z=slotZ+slotR*v,x=u*(slotHalf+slotR*Math.sqrt(1-v*v));
    return [x,faceY(z)-d,z];
  };
  patch(out,(u,v)=>slotPoint(2*u-1,2*v-1,.04),.012,()=>[void_,0],{crisp:false});
  for(const sign of sides){
    patch(out,(u,v)=>slotPoint(2*u-1,sign,v*.04),.013,()=>[rgb('242427'),0],{crisp:false});
    patch(out,(u,v)=>slotPoint(sign,2*u-1,v*.04),.01,()=>[rgb('17181b'),0],{crisp:false});
  }
  // The lamp units: 26 x 7 cm, a 1 cm chrome bezel, a lens running from white
  // at the top to grey-blue at the bottom, an amber indicator at the outer end.
  const onBand=(x,z,lift)=>[x,bandY(z)+lift,z];
  for(const side of sides){if(due())yield;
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
  // A small turned-under lip, following the lower corners of the nose.
  const lipY=faceY(.115)+.024,lipHalf=widthAt(noseS,sill)-.004;
  const lip=(u,d,z)=>[u*lipHalf,lipY-.062*Math.pow(u,6)-d,z];
  patch(out,(u,v)=>lip(2*u-1,.068*v,.115),.014,()=>[rgb('1a1b1d'),0]);
  patch(out,(u,v)=>lip(2*u-1,0,mix(.108,.138,v)),.010,()=>[rgb('2a2b2e'),0]);
  // The pop-up lamp pods. Closed, only the lid shows: flush with the bonnet,
  // a thin dark shut line round it. The pod under the lid (its face, the two
  // side walls and a dark well below) only shows while the lid is up; the
  // shut line stays on the bonnet round the opening.
  for(const side of sides){if(due())yield;
    const {x0,x1,y0,y1}=lid,pt=(x,y)=>[side*x,y,topAt(y,x)+.002];
    const loop=[];
    for(const [xa,ya,xb,yb] of [[x0,y0,x1,y0],[x1,y0,x1,y1],[x1,y1,x0,y1],[x0,y1,x0,y0]])
      {if(due())yield;for(let k=0;k<6;k++)loop.push(pt(mix(xa,xb,k/6),mix(ya,yb,k/6)));}
    loop.push(loop[0]);
    line(out,loop,.003,scaleC(rosso,.30),12,null,.006);
    // Sample the top of each lid on its own grid so the raised edges
    // are straight even where the bonnet's grid follows the tapering wings.
    out.popup=1;
    patch(out,(u,v)=>{
      const x=mix(x0,x1,u),y=mix(y0,y1,v);
      return [side*x,y,topAt(y,x)];
    },step,topColour);
    out.orphan=true;
    // The lid is three layers of paint, so nothing below shows through, not
    // even the lamps of the raised pod seen from behind.
    for(const depth of [.005,.010]){if(due())yield;patch(out,(u,v)=>{const x=mix(x0+.004,x1-.004,u),y=mix(y0+.004,y1-.004,v);return [side*x,y,topAt(y,x)-depth]},.02,()=>[paintFor([0,0,1])]);}
    out.popup=2;
    const sx=p=>[side*p[0],p[1],p[2]],faceN=[0,podFaceNormal[1],podFaceNormal[2]];
    // The face: a body-colour lip under the lid, then a black surround round
    // a clear lens 39 x 6 cm over a pale reflector with two round lamps.
    const lens=(x,w)=>{
      const dx=Math.max(Math.abs(x-lidCentre)-(.195-.015),0),dw=Math.max(Math.abs(w-lensW)-(.031-.015),0);
      return Math.hypot(dx,dw)-.015;
    };
    out.kind='paint';
    patch(out,(u,v)=>sx(podFacePoint(mix(x0+.003,x1-.003,u),.011*v,-.001)),.008,()=>[scaleC(paintFor([0,1,0]),.95)],{thick:.002});
    out.kind='trim';
    patch(out,(u,v)=>sx(podFacePoint(mix(x0+.003,x1-.003,u),mix(.011,podFace,v))),.008,(p,n,u,v)=>{
      const w=mix(.011,podFace,v),d=lens(Math.abs(p[0]),w);
      if(d<-.004)return [mixC(rgb('9ea8b3'),rgb('4f5a66'),smooth(lensW-.031,lensW+.031,w)),0];
      return [rgb(d<.002?'5c6066':'121214'),0];
    },{thick:.002});
    for(const lamp of [-.098,.098]){if(due())yield;
      const c=[lidCentre+lamp,lensW];
      // A chrome ring and the lamp itself, white in the middle.
      const ring=[];
      for(let k=0;k<=36;k++){const a=TAU*k/36;ring.push(sx(podFacePoint(c[0]+.0305*Math.cos(a),c[1]+.0305*Math.sin(a),.002)))}
      line(out,ring,.0035,rgb('c2c7cd'),0,()=>faceN,.006);
      out.orphan=true;out.popup=2;
      out.kind='lamp';
      patch(out,(u,v)=>{const r=.028*Math.sqrt(v),a=TAU*u;return sx(podFacePoint(c[0]+r*Math.cos(a),c[1]+r*Math.sin(a),.0025))},.006,(p,n,u,v)=>
        [mixC(rgb('fbf8ee'),rgb('d9dfe6'),smooth(.3,1,v)),2],{crisp:false,thick:.002});
      out.kind='trim';
    }
    // The side walls in body colour, from the lid down to below the bonnet
    // line, so no light shows between the raised pod and the bonnet.
    out.kind='paint';
    for(const x of [x0+.004,x1-.004]){if(due())yield;
      const hinge=[x,y0,topAt(y0,x)],low=[x,y0-.02*Math.sin(popupAngle),topAt(y0,x)-.02*Math.cos(popupAngle)];
      patch(out,(u,v)=>{
        const base=lerp3(hinge,low,v),front=podFacePoint(x,podFace*v,-.004);
        const p=lerp3(base,front,u);
        return sx([p[0],p[1],p[2]-.005*(1-v)]);
      },.011,(p,n)=>[scaleC(paintFor([1,0,0]),x<lidCentre?.8:1)],{thick:.002});
    }
    // A dark well under the lid.
    out.kind='trim';out.popup=3;
    patch(out,(u,v)=>{const x=mix(x0+.01,x1-.01,u),y=mix(y0+.01,y1-.01,v);return [side*x,y,topAt(y,x)-.03]},.02,()=>[rgb('0e0e0f'),0],{crisp:false});
    out.popup=0;out.orphan=false;
  }
  // Soft halos in front of the raised lenses; only seen with the lights on
  // and the pods up.
  out.orphan=true;out.kind='beam';out.popup=4;
  for(const side of sides){if(due())yield;
    const [lx,ly,lz]=sportsPopupLamp;
    for(const dy of [.05,.07]){if(due())yield;out.disc([side*lx,ly+dy,lz],[1,0,0],[0,0,1],.20,.20,rgb('fff6e0'),3,.75,.10);}
    out.disc([side*lx,ly+.03,lz],[1,0,0],[0,0,1],.15,.07,rgb('ffffff'),3,1,.04);
  }
  out.orphan=false;out.popup=0;

  // ---- rear. The inset band holds two pairs of round lamps.
  const tailS=section(tail);
  const tailFace=(z0,z1,colour,inset=0)=>patch(out,(u,v)=>{const z=mix(z0,z1,v),w=widthAt(tailS,z)-inset;return [mix(-w,w,u),tail,z]},step*.75,colour);
  const plateHole=(p)=>Math.abs(p[0])<.26&&p[2]>.43&&p[2]<.55;
  out.kind='paint';
  tailFace(.747,tailS[0][1],()=>[scaleC(rosso,.81)]);
  out.kind='trim';
  tailFace(.595,.747,p=>Math.hypot(Math.abs(Math.abs(p[0])-.6415)-.0845,p[2]-.67)<.063?null:[rgb('18171a'),0]);
  for(const side of sides)for(const centre of [.557,.726]){
    if(due())yield;
    out.kind='tail';
    patch(out,(u,v)=>{
      const r=.069*v,a=u*TAU;
      return [side*centre+r*Math.cos(a),tail-.007-.010*(1-v*v),.67+r*Math.sin(a)];
    },.009,(p,n,u,v)=>{
      if(v>.925)return [mixC(rgb('502525'),rgb('bda49d'),smooth(.635,.736,p[2])),0];
      if(v<.255)return [rgb('ff7951'),1];
      if(v<.39)return [rgb('ae1016'),1];
      if(v>.72&&p[2]>.675)return [rgb('ff735b'),1];
      return [rgb('f8171d'),1];
    },{crisp:false,thick:.002});
  }
  out.kind='paint';
  tailFace(.36,.595,(p)=>plateHole(p)?null:[scaleC(rosso,.72)]);
  out.kind='trim';
  // Plate recess, 52 x 12 cm, 1.5 cm deep.
  patch(out,(u,v)=>[mix(-.26,.26,u),tail+.015,mix(.43,.55,v)],.01,()=>[rgb('0e0e10'),0]);
  for(const z of [.43,.55]){if(due())yield;patch(out,(u,v)=>[mix(-.26,.26,u),tail+.015*v,z],.008,()=>[rgb('1a1a1c'),0],{crisp:false});}
  for(const x of [-.26,.26]){if(due())yield;patch(out,(u,v)=>[x,tail+.015*v,mix(.43,.55,u)],.008,()=>[rgb('1a1a1c'),0],{crisp:false});}
  // The plate, 52 x 11 cm, cream with dark characters "SR 80".
  out.orphan=true;
  patch(out,(u,v)=>[mix(-.255,.255,u),tail+.011,mix(.435,.545,v)],.009,(p,n,u,v)=>{
    const ink=plateInk(u,v);
    return [ink?rgb('17181a'):rgb('e8e2cc'),0];
  },{crisp:false,thick:.0015});
  out.orphan=false;
  tailFace(.27,.36,()=>[scaleC(rosso,.56)]);
  // Diffuser: a dark panel rising from the floor to the tail, 14 cm tall.
  const diffuserZ=y=>mix(.27,sill,(y-tail)/.30);
  patch(out,(u,v)=>{const y=mix(tail,tail+.30,v),w=widthAt(tailS,.27)-.02;return [mix(-w,w,u),y,diffuserZ(y)]},step*.8,()=>[rgb('141517'),0]);
  for(const fx of [-.58,-.30,.30,.58]){if(due())yield;patch(out,(u,v)=>{const y=mix(tail+.005,tail+.28,u);return [fx,y,mix(sill+.005,diffuserZ(y),v)]},.01,()=>[rgb('1d1e20'),0],{crisp:false,thick:.002});}
  // Twin round exhausts, 10 cm across, 28 cm apart: bright inner rim, dark core.
  out.orphan=true;out.kind='trim';
  for(const ex of [-.14,.14]){if(due())yield;
    const cz=.205;
    for(let i=0;i<44;i++){if(due())yield;
      const a=TAU*i/44,c=Math.cos(a),s=Math.sin(a);
      out.disc([ex+.05*c,tail-.012,cz+.05*s],[-s,0,c],[0,1,0],.0075,.014,rgb('6c6f74'),0,.98,.002);
      out.disc([ex+.043*c,tail-.008,cz+.043*s],[-s,0,c],[0,1,0],.0065,.010,rgb('d0d4d8'),0,.98,.002);
    }
    patch(out,(u,v)=>{const r=.038*Math.sqrt(v),a=TAU*u;return [ex+r*Math.cos(a),tail+.01,cz+r*Math.sin(a)]},.008,()=>[rgb('050506'),0],{crisp:false});
  }
  out.orphan=false;

  // ---- the cabin. The roof, windscreen and backlight share a crowned
  // surface. Their outer rail is also the top of the side glass. At both ends
  // the glasshouse runs out exactly on the bonnet and engine cover.
  const glassColour=(v,streak)=>scaleC(mixC(glassBase,glassTop,.36*smooth(.42,1,v)),1+.19*streak);
  const cabinPoint=(y,f)=>{
    const [z,w]=roofLine(y),x=f*w,above=z-section(y)[0][1];
    return [x,y,topAt(y,Math.abs(x))+above*(1-.108*f*f)];
  };
  const sillWidth=profile([[screenBase.y,.767],[.60,.79],[.09,.764],[-.41,.778],[-.91,.83],[backBase.y,.555]]);
  const lowerRail=y=>sillWidth(y)[0];
  const cheek=(side,y,h)=>{
    const crown=cabinPoint(y,side),w=lowerRail(y);
    return [side*(mix(w,Math.abs(crown[0]),h)+.012*Math.sin(Math.PI*h)),y,
      mix(topAt(y,w),crown[2],h)];
  };
  const screenTop=f=>.21-.071*f*f,rearTop=f=>-.465+.052*f*f;
  const screenFoot=f=>screenBase.y-.026-.096*f*f,rearFoot=f=>-1.28+.085*f*f;
  const panes=[[screenFoot,screenTop],[rearFoot,rearTop]];
  for(const [foot,rim] of panes){
    if(due())yield;
    patch(out,(u,v)=>{
      const f=u*2-1;
      return cabinPoint(mix(foot(f),rim(f),v),f);
    },step*.86,(p,n,u,v)=>{
      const border=Math.min(u*1.35,(1-u)*1.35,v*.78,(1-v)*.78);
      out.kind=border<.019?'trim':'glass';
      return border<.019?[rubber,0]:[glassColour(v,Math.exp(-(((p[0]+.25-.5*v)/.19)**2))),13,.82];
    });
  }
  out.kind='roof';
  patch(out,(u,v)=>{
    const f=u*2-1;
    return cabinPoint(mix(screenTop(f),rearTop(f),v),f);
  },step,topColour,{size:1.6});
  out.kind='paint';
  for(const [end,foot] of [[screenBase.y,screenFoot],[backBase.y,rearFoot]]){
    if(due())yield;
    patch(out,(u,v)=>{const f=2*u-1;return cabinPoint(mix(end,foot(f),v),f)},step,topColour,{crisp:false,size:1.62});
  }
  for(const side of sides){
    if(due())yield;
    // A slim painted ledge between the window sill and the shoulder.
    out.kind='paint';
    patch(out,(u,v)=>{
      const y=mix(screenBase.y,backBase.y,u),x=mix(lowerRail(y),section(y)[1][0],v);
      return [side*x,y,topAt(y,x)];
    },step,topColour,{crisp:false});
    // The side window tapers into the curved sail panel.
    const front=h=>mix(.775,.11,h)+.09*Math.sin(Math.PI*h),rear=h=>mix(-.995,-.396,h);
    patch(out,(u,v)=>cheek(side,mix(rear(v),front(v),u),v),step*.78,(p,n,u,v)=>{
      const d=Math.min(u,(1-u),v*.355,(1-v)*.355);
      out.kind=d<.018?'trim':'glass';
      return d<.018?[rubber,0]:[glassColour(v,Math.exp(-(((p[1]-.25-.45*v)/.15)**2))),14,.83];
    });
    out.kind='paint';
    for(const [end,frame] of [[screenBase.y,front],[backBase.y,rear]]){
      if(due())yield;
      // The long axes of the edge splats follow the rake of the pillar.
      patch(out,(u,v)=>cheek(side,mix(frame(u),end,v),u),step,(p,n)=>[paintFor(n)]);
    }
    // A narrow rubber seal masks the joint along the raked A-pillar.
    out.kind='trim';
    const seal=Array.from({length:29},(_,i)=>{
      const h=i/28,p=cheek(side,front(h),h);
      return [p[0]+side*.006,p[1],p[2]+.003];
    });
    line(out,seal,.009,rubber,0,()=>[side,0,.4],.009);
  }
  // Vents follow the curvature of the short deck.
  out.kind='trim';
  for(let k=0;k<4;k++){
    const y=-1.49-.078*k;
    for(const dy of [-.006,.006]){
      const row=[];
      for(let j=0;j<=16;j++){
        const x=(j/8-1)*(.49-.012*k);
        row.push([x,y+dy,topAt(y+dy,Math.abs(x))+.004]);
      }
      line(out,row,.007,void_,0);
    }
  }
  // Taper the blade towards the hips and follow the crown of the engine cover.
  // Stowed, only the painted upper skin sits proud of the deck.
  out.orphan=true;out.spoiler=-1;
  const spoilerPoint=(u,v,h)=>{
    const f=2*u-1,x=.776*f,y=spoilerY+(v-.5)*(.196-.056*f**4)+.022*f*f;
    return [x,y,topAt(y,Math.abs(x))+.009+.004*Math.sin(Math.PI*v)-h*(.027+.009*v)];
  };
  patch(out,(u,v)=>spoilerPoint(u,v,0),step,topColour,{size:1.55});
  patch(out,(u,v)=>spoilerPoint(u,v,1),step*1.25,()=>[rgb('2a2226'),0],{size:1.55});
  for(const end of [0,1]){
    patch(out,(u,h)=>spoilerPoint(u,end,h),step*.78,()=>[scaleC(rosso,.77)]);
    patch(out,(v,h)=>spoilerPoint(end,v,h),step*.78,()=>[rosso]);
  }
  out.spoiler=-2;
  for(const x of [-.47,.47]){
    box(out,[x-.024,spoilerY-.037,spoilerZ-spoilerTravel-.012],[x+.024,spoilerY+.037,spoilerZ],step*.8,
      (p,n,axis)=>[rgb(axis===0?'46434a':'211f24'),0]);
  }
  out.spoiler=0;
  // A minimal interior seen through the glass: dash top, two headrests and
  // the steering wheel rim (driver on the left).
  out.orphan=true;out.kind='trim';
  const leather=rgb('593b2e');
  patch(out,(u,v)=>[mix(-.74,.74,u),mix(.55,.82,v),mix(.69,.7,v)],.025,()=>[rgb('2a2a2a'),0],{crisp:false});
  for(const x of [-.36,.36]){if(due())yield;
    box(out,[x-.125,-.40,.80],[x+.125,-.31,.966],.025,(p,n,c,hi)=>[scaleC(leather,c===2&&hi?1.15:.85),0]);
    box(out,[x-.2,-.30,.42],[x+.2,-.20,.80],.035,(p,n,c,hi)=>[scaleC(leather,c===1&&hi?1:.75),0]);
    patch(out,(u,v)=>[x+mix(-.2,.2,u),mix(-.20,.25,v),.43],.04,()=>[scaleC(leather,.8),0],{crisp:false});
  }
  {
    const centre=[-.36,.42,.80],tilt=.45;
    for(let i=0;i<40;i++){if(due())yield;
      const a=TAU*i/40,c=Math.cos(a)*.18,s=Math.sin(a)*.18;
      const p=add(centre,[c,s*Math.sin(tilt),s*Math.cos(tilt)]);
      const t=[-Math.sin(a),Math.cos(a)*Math.sin(tilt),Math.cos(a)*Math.cos(tilt)];
      out.disc(p,t,[0,Math.cos(tilt),-Math.sin(tilt)],.016,.012,rgb('2a2a2a'),0,.98,.012);
    }
  }
  out.orphan=false;

  // ---- side details: door shut lines, handle slot, intake, mirror, arches.
  for(const side of sides){if(due())yield;
    const sp=(y,z)=>sidePoint(side,y,z,.003),dark=scaleC(rosso,.30);
    const doorFront=.78,doorBack=-.448,doorLow=.255;
    const top=y=>edge(y)[1]-.03;
    const onSide=sideNormalOf(side);
    out.kind='paint';
    const pts=[];
    for(let k=0;k<=8;k++){if(due())yield;const z=mix(doorLow,top(doorFront),k/8);pts.push(sp(doorFront+.02*(k/8),z))}
    line(out,pts,.003,dark,12,onSide);
    const back=[];
    for(let k=0;k<=8;k++){if(due())yield;const z=mix(doorLow,top(doorBack),k/8);back.push(sp(doorBack,z))}
    line(out,back,.003,dark,12,onSide);
    const low=[];
    for(let k=0;k<=16;k++){if(due())yield;low.push(sp(mix(doorBack,doorFront,k/16),doorLow));}
    line(out,low,.003,dark,12,onSide);
    // Flush handle slot, 12 x 2 cm, at the rear of the door below the window.
    out.kind='trim';
    line(out,[sp(-.265,edge(-.265)[1]-.075),sp(-.385,edge(-.385)[1]-.075)],.01,rgb('0c0c0d'),0,onSide);
    // The intake returns around a slender red lip and two inset blades.
    const depth=.075,inner=(y,z,d)=>{const q=sidePoint(side,y,z,0),n=sideNormal(y,z);return [q[0]-side*n[0]*d,y,z]};
    const lip=[];
    for(let i=0;i<16;i++)lip.push(sp(intakeY(intake.high,i/15),intake.high+.002));
    for(let i=1;i<=16;i++){
      const z=mix(intake.high,intake.low,i/16);
      lip.push(sp(intakeY(z,1),z));
    }
    line(out,lip,.006,mixC(rosso,sky,.13),12,onSide,.007);
    patch(out,(u,v)=>{const z=mix(intake.low,intake.high,v);return inner(intakeY(z,u),z,depth)},.012,()=>[void_,0],{crisp:false});
    for(const [z,flip] of [[intake.low,1],[intake.high,-1]])
      {if(due())yield;patch(out,(u,v)=>inner(intakeY(z,u),z,v*depth),.010,(p,n,u,v)=>[scaleC(paintFor([0,0,flip>0?1:0]),.55*(1-v)+.05),0],{crisp:false});}
    for(const t of [0,1]){if(due())yield;patch(out,(u,v)=>{const z=mix(intake.low,intake.high,u);return inner(intakeY(z,t),z,v*depth)},.010,(p,n,u,v)=>[scaleC(rosso,.45*(1-v)+.05),0],{crisp:false});}
    for(const z of [.438,.476]){if(due())yield;patch(out,(u,v)=>inner(intakeY(z,u),z,mix(.010,depth,v)),.008,()=>[rgb('242528'),0],{thick:.002});}
    // A soft fairing grows from a narrow stalk into a rear-facing oval.
    out.orphan=true;
    {
      const y=.635,[xe,ze]=edge(y),base=ze+.073;
      const mirror=(u,v)=>{
        const ang=TAU*u,t=v*Math.PI/2,r=Math.sin(t),x=Math.cos(ang)*r;
        return [side*(xe+.092+.022*v+.091*x),y+.116*Math.cos(t)-.062-.021*x,
          base+.050*Math.sin(ang)*r+.011*x];
      };
      out.kind='paint';
      patch(out,mirror,.011,(p,n,u,v)=>v>.95?[satin,0]:[paintFor(n)],{crisp:false});
      out.kind='trim';
      patch(out,(u,v)=>lerp3([side*(xe+.114),y-.062,base],mirror(u,1),v),.010,
        (p,n,u,v)=>[v>.82?satin:mixC(glassBase,steel,.22+.17*Math.sin(TAU*u)),0],{crisp:false});
      line(out,[[side*(xe-.023),y,ze-.015],[side*(xe+.075),y-.012,base-.009]],.014,satin,0,()=>[0,1,0]);
    }
    out.orphan=false;
    // Wheel arches: a crisp lip, then black inside.
    for(const a of arches){if(due())yield;
      const bottom=Math.asin((sill-wheelRadius)/archRadius);
      const n=Math.ceil((Math.PI-2*bottom)*archRadius/.011);
      for(let i=0;i<=n;i++){
        const th=bottom+(Math.PI-2*bottom)*i/n,y=a+archRadius*Math.cos(th),z=wheelRadius+archRadius*Math.sin(th);
        const {x}=sideAt(y,z),tangent=[0,-Math.sin(th),Math.cos(th)],radial=[0,Math.cos(th),Math.sin(th)];
        const painted=z>sill;
        out.kind=painted?'paint':'trim';
        out.disc([side*(x+.002),y,z],tangent,[1,0,0],.016,.006,painted?mixC(paintFor([0,0,.4]),sky,.10):satin,painted?12:0);
        out.kind='trim';
        // Turn the dark lining over the lip and face its outer edge
        // sideways, covering the ends of the flank's horizontal rows.
        out.disc([side*(x-.012),y-radial[1]*.004,z-radial[2]*.004],tangent,[1,0,0],.016,.014,void_,0);
        out.disc([side*(x+.004),y-radial[1]*.007,z-radial[2]*.007],tangent,radial,.017,.008,satin,0);
      }
      const front=a>0,innerX=(front?sportsTrack.front-tyreHalf.front:sportsTrack.rear-tyreHalf.rear)-.02;
      out.kind='trim';
      patch(out,(u,v)=>{
        const th=mix(bottom,Math.PI-bottom,u),r=wheelRadius+.018,y=a+r*Math.cos(th),z=wheelRadius+r*Math.sin(th);
        const x=mix(sideAt(y,Math.max(z,sill)).x-.02,innerX,v);
        return [side*x,y,z];
      },.025,(p)=>p[2]>.60?null:[void_,0],{crisp:false});
    }
  }
  return out;
}

// ---- the wheels ---------------------------------------------------------------------
// Wheels in their own frame, x out and (y,z) measured from the hub.
// Each port uses concentric rings of splats, with the rim of the hole at a
// constant radius even when the rest of the dial is sampled more sparsely.
function buildSportsWheel(front,step){
  const out=makeCollector(),w=front?tyreHalf.front:tyreHalf.rear,R=wheelRadius;
  const at=(x,r,a)=>[x,r*Math.cos(a),r*Math.sin(a)];
  const ring=(x,r,width,col,n,cy=0,cz=0,omit=null)=>{
    const count=Math.max(6,Math.round(n*.024/step));
    for(let i=0;i<count;i++){
      const a=TAU*i/count,c=Math.cos(a),s=Math.sin(a);
      if(omit&&omit(r,a))continue;
      out.disc([x,cy+r*c,cz+r*s],[0,-s,c],[0,c,s],TAU*r/count*1.12,width,col,0,1);
    }
  };
  out.kind='tyre';
  // Broad tread and round shoulders.
  patch(out,(u,v)=>{const x=mix(-w,w,v),e=Math.max(0,Math.abs(x)-(w-.03))/.03;return at(x,R-.02*e*e,TAU*u)},step*1.58,()=>[rgb('1d1c1c'),0],{crisp:false});
  for(const side of [1,-1])for(let i=0;i<3;i++){
    ring(side*(w+(i===1?.006:0)),mix(rimRadius+.012,R-.032,i/2),.031,rgb(i===1?'29292a':'202022'),side===1?68:40);
  }
  patch(out,(u,v)=>at(mix(w-.05,-w+.02,v),rimRadius-.012,TAU*u),step*2.7,()=>[rgb('0c0c0d'),0],{crisp:false});
  out.kind='rim';
  // A turned lip, dark inner step, and six evenly machined openings.
  const faceX=w-.041,face=rgb('a5a9ae'),ports=6,spacing=TAU/ports,centre=.157;
  ring(w-.002,.255,.007,rgb('f6f5f0'),88);
  ring(w-.012,.244,.010,rgb('7d8187'),88);
  ring(w-.034,.231,.011,rgb('464a51'),84);
  // Sample the dial on concentric rings, leaving the cut-outs clear. The
  // cosine rule measures distance to the closest port in the repeating arc.
  const insidePort=(r,a)=>r*r+centre*centre-2*r*centre*Math.cos((a-.2+spacing*1.5)%spacing-spacing*.5)<.055**2;
  const rows=Math.round(.14/(step*.51));
  for(let j=0;j<rows;j++){
    const r=.084+.14*(j+.5)/rows;
    ring(faceX,r,.15/rows,face,TAU*r/.012,0,0,insidePort);
  }
  for(let k=0;k<ports;k++){
    const a=spacing*k+.2,cy=centre*Math.cos(a),cz=centre*Math.sin(a);
    ring(faceX+.001,.053,.005,rgb('d8d9d5'),29,cy,cz);
    ring(faceX-.005,.045,.006,rgb('555963'),24,cy,cz);
    ring(faceX-.019,.034,.011,rgb('1b1c21'),16,cy,cz);
    ring(faceX-.032,.016,.018,rgb('0e0e10'),8,cy,cz);
  }
  // The boss steps up from the dial, with a red enamel cap and six bolts.
  ring(faceX+.001,.084,.013,rgb('83878f'),44);
  ring(faceX+.006,.067,.013,rgb('8e9298'),44);
  ring(faceX+.014,.049,.008,rgb('e3e1da'),40);
  ring(faceX+.018,.037,.008,rgb('292a2c'),32);
  ring(faceX+.023,.020,.014,rgb('af2223'),20);
  out.disc([faceX+.023,0,0],[0,1,0],[0,0,1],.015,.015,rgb('bf2423'));
  for(let i=0;i<6;i++){
    const a=TAU*i/6+.2;
    out.disc(at(faceX+.012,.068,a),[0,1,0],[0,0,1],.010,.010,rgb('25282d'));
    out.disc(at(faceX+.017,.068,a),[0,1,0],[0,0,1],.005,.005,rgb('c7c7c8'));
  }
  return {out,w};
}

// ---- pairing ---------------------------------------------------------------------------
// Points are paired by splitting both sets again and again at matching shares
// along the longest axis (pairByShares in engine/morph.js).

// Moves the points ia of A so they spread like the points ib of B: first the
// distribution along u is matched (quantile to quantile), then, slice by
// slice along u, the distribution round the section (v). The map is smooth
// and keeps neighbours together, so the pairs that follow travel alike.
function rearrange(A,ia,B,ib,slices=64){
  const M=Float32Array.from(A),na=ia.length,nb=ib.length;
  if(!na||!nb)return M;
  const ua=Array.from(ia).sort((x,y)=>A[3*x]-A[3*y]),ub=Float64Array.from(ib,i=>B[3*i]).sort();
  ua.forEach((i,r)=>{M[3*i]=ub[Math.min(nb-1,Math.floor((r+.5)/na*nb))]});
  const lo=ub[0],hi=ub[nb-1],bin=u=>Math.min(slices-1,Math.max(0,Math.floor((u-lo)/Math.max(1e-6,hi-lo)*slices)));
  const aBins=Array.from({length:slices},()=>[]),bBins=Array.from({length:slices},()=>[]);
  for(const i of ia)aBins[bin(M[3*i])].push(i);
  for(const i of ib)bBins[bin(B[3*i])].push(B[3*i+1]);
  for(let k=0;k<slices;k++){
    const own=aBins[k];if(!own.length)continue;
    const near=[],vs=[];
    for(let d=-1;d<=1;d++){if(aBins[k+d])near.push(...aBins[k+d]);if(bBins[k+d])vs.push(...bBins[k+d])}
    if(!vs.length)continue;
    vs.sort((x,y)=>x-y);
    const av=Float64Array.from(near,i=>A[3*i+1]).sort();
    for(const i of own){
      // rank of this point among the A points of the window (binary search)
      let l=0,h=av.length;const v=A[3*i+1];
      while(l<h){const m=(l+h)>>1;if(av[m]<v)l=m+1;else h=m}
      M[3*i+1]=vs[Math.min(vs.length-1,Math.floor((l+.5)/av.length*vs.length))];
    }
  }
  return M;
}
const pairSurface=(A,ia,B,ib)=>pairShares(rearrange(A,ia,B,ib),ia,B,ib);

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

// What a builder made: its value, or, for a builder that works in steps, what they return.
function* made(work){return work?.next?yield* work:work}
// Start at the measured spacing for this model so the first build fits in
// one pass. Refit if a geometry or budget change makes it necessary.
function* fitted(build,count,step,share=.97){
  let shape=yield* made(build(step));
  for(let k=0;k<6&&(shape.length>count||shape.length<(share-.04)*count);k++){
    if(due())yield;
    step*=Math.sqrt(shape.length/(share*count));
    shape=yield* made(build(step));
  }
  // Rounding whole rows can jump past the budget. Thin evenly so details
  // built last (the wheel caps in particular) cannot be cut off wholesale.
  if(shape.length>count)return Array.from({length:count},(_,i)=>shape[Math.floor((i+.5)*shape.length/count)]);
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
// The sports car as a form of the morph set (engine/morph.js): per rally splat
// a record (16 floats as in splat-format.js; the type slot holds the splat's
// type plus 256 times its mode: 1 for a part without partner, 2 for a rally
// decal, lamp or seat that sinks away early) and two texels of hints:
//   paired splat:    how its rally neighbours travel  | how its sports neighbours travel
//                    (w 1, or 2 for the door roundel, which fades into the paint by local t 0.3)
//   without partner: the point on the body it sinks to | how that point travels
//                    (w -1 for the spoiler blade, -2 for its sliding posts)
//   wheel splat:     the rally hub                     | the sports hub
// The w of the fifth texel is the height of the hinge for the pop-up lamp
// lids (0 elsewhere).
const morphFloats=formFloats+hintFloats;
// Rally parts without a partner: they sink into the body. The livery (the
// stripes lie on top of the paint) goes too.
const rallyOrphans=new Set(['roofLamps','seats','floor','spoiler','plate','exhaust','mirror','shut','livery']);
const rallyKind=(material,lum)=>material===12?'paint':material===13||material===14?'glass':material===2?'lamp':material===1?'tail':'trim';
// The thinnest axis of a rally splat, turned into the body: its normal.
function rallyNormal(rally,i){
  const k=i*16,a=[rally[k+4],rally[k+5],rally[k+6]],m=a[0]<=a[1]&&a[0]<=a[2]?0:a[1]<=a[2]?1:2;
  const v=[0,0,0];v[m]=1;
  const w=rally[k+8],u=[rally[k+9],rally[k+10],rally[k+11]];
  const c1=add(cross(u,v),scale(v,w)),r=add(v,scale(cross(u,c1),2));
  return outward([rally[k],rally[k+1],rally[k+2]],unit(r));
}

// The rally car's records as they lie in the store: type 1, wheels 5 to 8.
export function rallyRecords(car){
  const rally=new Float32Array(car.count*recordFloats);
  for(let i=0;i<car.count;i++)packSplat(rally,i,car.data,i,1);
  car.wheels.forEach(({first,count},w)=>{for(let n=first;n<first+count;n++)rally[n*recordFloats+7]=5+w});
  return rally;
}
// Returns {records, hints} of the sports car for the rally car's splats.
export function makeSportsTargets(car,base=rallyRecords(car)){return finishSteps(sportsTargetSteps(car,base))}
// makeSportsTargets in steps (steps.js).
function* sportsTargetSteps(car,base){
  const count=car.count,out=new Float32Array(count*morphFloats);
  const rally=Float32Array.from(base);
  for(let i=0;i<count;i++)rally[i*recordFloats+7]=1;
  const rp=i=>[rally[i*16],rally[i*16+1],rally[i*16+2]];
  const write=(i,s,flag=0,extra=null)=>{
    const {axes,rotation}=axesToSplat(s.axes);
    out.set([...s.p,s.opacity,...axes,flag,...rotation,...s.c,s.material],i*morphFloats);
    // 1 lid (turns), 2 the rest of the pod (turns, only there while the lid
    // is up), 3 lamp well and 4 lamp halo (only there while the lid is up).
    const h=topAt(popupHinge,Math.abs(s.p[0])),hinge=s.popup===1?h:s.popup===2?h+10:s.popup===3?-1:s.popup===4?-2:0;
    if(extra)out.set([...extra[0],hinge,...extra[1],s.spoiler||extra[2]||0],i*morphFloats+16);
  };
  const copy=(i,shift)=>{
    out.set(rally.subarray(i*16,i*16+16),i*morphFloats);
    out[i*morphFloats+7]=0;
    for(let d=0;d<3;d++)out[i*morphFloats+d]+=shift[d];
  };
  // Lamp beams and brake glow keep their own partners.
  // The number roundel is part of the door skin: it stays and fades into
  // the paint by local t 0.3 instead of leaving a hole.
  const fixed=new Set(),orphanX=[],sinking=new Set(),decal=new Set();
  const lum=i=>.3*rally[i*16+12]+.59*rally[i*16+13]+.11*rally[i*16+14];
  const cabin=car.parts.filter(p=>p.name==='cabin');
  const inCabin=i=>cabin.some(p=>i>=p.first&&i<p.first+p.count);
  for(const part of car.parts){
    const range=[];for(let i=part.first;i<part.first+part.count;i++)range.push(i);
    if(part.name==='beam'){
      // The beams start at the raised pop-up lenses and fade in as the pods
      // come up (-2 in the hinge slot).
      const shift=[part.side*(sportsPopupLamp[0]-lampMount.x),sportsPopupLamp[1]-lampMount.y,sportsPopupLamp[2]-lampMount.z];
      for(const i of range){copy(i,shift);out[i*morphFloats+19]=-2;fixed.add(i)}
    }else if(part.name==='brakeGlow'){
      for(const i of range){write(i,{p:[part.side*.64,tail-.03,.67],axes:[[.14,0,0],[0,.03,0],[0,0,.05]],c:rgb('ff2d14'),material:4,opacity:.58});fixed.add(i)}
    }else if(rallyOrphans.has(part.name))for(const i of range){orphanX.push(i);fixed.add(i);sinking.add(i)}
    else if(part.name==='door')for(const i of range)if((rally[i*16+1]-rallyRoundel.y)**2+(rally[i*16+2]-rallyRoundel.z)**2<(rallyRoundel.radius+.008)**2)decal.add(i);
  }
  // The rally body by kind. Its white roof pairs with the sports roof only,
  // so it never slides across the glass.
  const rallyIds=[];
  for(let i=0;i<car.body.count;i++)if(!fixed.has(i))rallyIds.push(i);
  const kindOfRally=i=>{
    const k=rallyKind(rally[i*16+15],lum(i));
    return k==='paint'&&inCabin(i)&&rally[i*16+2]>1.05&&lum(i)>.6?'roof':k;
  };
  // The sports body, built to use most of the splats.
  const body=yield* fitted(sportsBodySteps,rallyIds.length+orphanX.length,.02597,.95);yield;
  const sportsIds=[],orphanY=[];
  body.forEach((s,i)=>(s.orphan?orphanY:sportsIds).push(i));
  // Surface coordinates of both bodies, then pairs within each kind.
  const ru=surfaceCoordinates(rp,rallyIds),su=surfaceCoordinates(i=>body[i].p,sportsIds);
  const R=new Float32Array(count*3),S=new Float32Array(body.length*3);
  rallyIds.forEach((id,n)=>R.set(ru.subarray(3*n,3*n+3),3*id));
  sportsIds.forEach((id,n)=>S.set(su.subarray(3*n,3*n+3),3*id));yield;
  const byKind=(ids,kindOf)=>{const m=new Map();for(const i of ids){const k=kindOf(i);if(!m.has(k))m.set(k,[]);m.get(k).push(i)}return m};
  const rKinds=byKind(rallyIds,kindOfRally),sKinds=byKind(sportsIds,i=>body[i].kind??'trim');
  const pairs=new Map(),kindOf=new Map();let restR=[],restS=[];
  for(const [kind,ids] of rKinds){
    const [p,la,lb]=pairSurface(R,Int32Array.from(ids),S,Int32Array.from(sKinds.get(kind)??[]));
    p.forEach((b,a)=>{pairs.set(a,b);kindOf.set(a,kind)});restR.push(...la);restS.push(...lb);yield;
  }
  for(const [kind,ids] of sKinds)if(!rKinds.has(kind))restS.push(...ids);
  // What is left of each kind has no partner: it sinks or grows in place.
  // A pair that travels very unlike its neighbours (over 60 cm off their
  // mean) would cut through the car: it has no partner either.
  const kinds=[...rKinds.keys()],cellF=.1;
  const flowKey=(p,kind,dx=0,dy=0,dz=0)=>(((Math.floor(p[0]/cellF)+dx+64)*128+(Math.floor(p[1]/cellF)+dy+64))*128+(Math.floor(p[2]/cellF)+dz+64))*8+kinds.indexOf(kind);
  // The mean travel of the neighbours (within 15 cm) at the rally end or at
  // the sports end of each pair.
  const flowOf=at=>{
    const sum=new Map();
    pairs.forEach((b,a)=>{const k=flowKey(at(a,b),kindOf.get(a)),d=sub(body[b].p,rp(a)),e=sum.get(k)??[0,0,0,0];sum.set(k,[e[0]+d[0],e[1]+d[1],e[2]+d[2],e[3]+1])});
    const flow=new Map();
    pairs.forEach((b,a)=>{
      const e=[0,0,0,0];
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
        const c=sum.get(flowKey(at(a,b),kindOf.get(a),dx,dy,dz));
        if(c)for(let j=0;j<4;j++)e[j]+=c[j];
      }
      flow.set(a,scale(e,1/e[3]));
    });
    return flow;
  };
  const atRally=a=>rp(a),atSports=(a,b)=>body[b].p;
  let flow=flowOf(atRally);yield;
  for(const [a,b] of [...pairs])if(len(sub(sub(body[b].p,rp(a)),flow.get(a)))>.6){pairs.delete(a);restR.push(a);restS.push(b)}
  flow=flowOf(atRally);yield;
  const flowS=flowOf(atSports);yield;
  if(globalThis.DEV){
    let clamped=0;
    pairs.forEach((b,a)=>{const off=Math.abs(dot(sub(sub(body[b].p,rp(a)),flow.get(a)),rallyNormal(rally,a)));if(off>.02)clamped++;globalThis.DEV.push(off)});
    console.log('pairs',pairs.size,'left',restR.length,restS.length,'named',orphanX.length,'normal offset over 2 cm',clamped);
  }
  pairs.forEach((b,a)=>write(a,body[b],0,[flow.get(a),flowS.get(a),decal.has(a)?2:1]));
  // Parts without a partner: the rally part sinks along the body normal onto
  // the nearest paired rally splat (painted, for decals and lamps) and travels
  // with it while it shrinks; the sports part grows in its place once the
  // seam has passed. Matched by place, so a splat disappears and appears in
  // the same corner of the car.
  const cell=.06,keyOf=(x,y,z)=>`${Math.floor(x/cell)},${Math.floor(y/cell)},${Math.floor(z/cell)}`;
  const gridOf=accept=>{const g=new Map();pairs.forEach((b,a)=>{if(!accept(a))return;const k=keyOf(...rp(a));if(!g.has(k))g.set(k,[]);g.get(k).push(a)});return g};
  const anyGrid=gridOf(()=>true),paintGrid=gridOf(a=>kindOf.get(a)==='paint'||kindOf.get(a)==='roof');
  const nearestPaired=(p,grid)=>{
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
  const [op,lx,ly]=pairShares(XP,Int32Array.from(X),YP,Int32Array.from(Y));yield;
  // Any sports part still without a rally splat takes one of the rest.
  ly.forEach((b,n)=>{if(n<lx.length)op.set(lx[n],b)});
  for(const i of X){
    if(due())yield;
    const p=rp(i),a=nearestPaired(p,sinking.has(i)?paintGrid:anyGrid),n=rallyNormal(rally,a);
    // Straight down the normal: the foot of p on the body at the carrier.
    const foot=add(p,scale(n,dot(sub(rp(a),p),n))),travel=sub(body[pairs.get(a)].p,rp(a));
    const b=op.get(i);
    const target=b===undefined?{p:add(foot,travel),axes:[[.002,0,0],[0,.002,0],[0,0,.002]],c:[0,0,0],material:0,opacity:0}:body[b];
    write(i,target,sinking.has(i)?2:1,[foot,travel]);
  }
  // Wheels: built per axle, paired tyre with tyre and rim with rim in the
  // wheel's own frame, radius measured within each kind.
  for(const [wi,wheel] of car.wheels.entries()){
    if(due())yield;
    const front=wheelLayout[wi].pivot[1]>0,side=Math.sign(wheelLayout[wi].pivot[0]);
    const from=wheelLayout[wi].pivot,to=sportsWheelLayout[wi].pivot;
    const built=yield* fitted(step=>buildSportsWheel(front,step).out,wheel.count,front?.02294:.02377);
    const n=wheel.count;
    const local=i=>{const k=(wheel.first+i)*16;return [side*(rally[k]-from[0]),rally[k+1]-from[1],rally[k+2]-from[2]]};
    const rimOf=i=>{const k=(wheel.first+i)*16;return .3*rally[k+12]+.59*rally[k+13]+.11*rally[k+14]>.3?'rim':'tyre'};
    // Both rims and tyres are rings: rims pair by radius and angle, tyres by
    // angle and place across the tread.
    const polar=(get,ids,kind)=>{
      let r0=Infinity,r1=-Infinity,x0=Infinity,x1=-Infinity;
      for(const i of ids){const p=get(i),r=Math.hypot(p[1],p[2]);r0=Math.min(r0,r);r1=Math.max(r1,r);x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0])}
      const outP=new Float32Array(ids.length*3);
      ids.forEach((i,m)=>{const p=get(i),r=Math.hypot(p[1],p[2]),rr=.05+.3*(r-r0)/Math.max(1e-6,r1-r0),a=Math.atan2(p[2],p[1]);
        const across=(p[0]-x0)/Math.max(1e-6,x1-x0);
        outP.set(kind==='rim'?[rr*Math.cos(a),rr*Math.sin(a),0]:[.3*Math.cos(a),.3*Math.sin(a),.25*across],3*m)});
      return outP;
    };
    const Aw=new Float32Array(n*3),Bw=new Float32Array(Math.max(built.length,1)*3);
    const aK=new Map(),bK=new Map();
    for(let i=0;i<n;i++){const k=rimOf(i);if(!aK.has(k))aK.set(k,[]);aK.get(k).push(i)}
    built.forEach((s,i)=>{const k=s.kind;if(!bK.has(k))bK.set(k,[]);bK.get(k).push(i)});
    for(const [k,ids] of aK){const P=polar(local,ids,k);ids.forEach((i,m)=>Aw.set(P.subarray(3*m,3*m+3),3*i))}
    for(const [k,ids] of bK){const P=polar(i=>built[i].p,ids,k);ids.forEach((i,m)=>Bw.set(P.subarray(3*m,3*m+3),3*i))}
    const wp=new Map();let la=[],lb=[];
    for(const [k,ids] of aK){const [p,a,b]=pairShares(Aw,Int32Array.from(ids),Bw,Int32Array.from(bK.get(k)??[]));p.forEach((b2,a2)=>wp.set(a2,b2));la.push(...a);lb.push(...b)}
    for(const [k,ids] of bK)if(!aK.has(k))lb.push(...ids);
    {const [p,a]=pairShares(Aw,Int32Array.from(la),Bw,Int32Array.from(lb));p.forEach((b2,a2)=>wp.set(a2,b2));la=a}
    for(let i=0;i<n;i++){
      const b=wp.get(i);
      // Into body space around the sports hub, mirrored for the left wheels.
      const s=b===undefined?{p:[0,0,0],axes:[[.002,0,0],[0,.002,0],[0,0,.002]],c:[0,0,0],material:0,opacity:0}:built[b];
      const p=[to[0]+side*s.p[0],to[1]+s.p[1],to[2]+s.p[2]];
      // The extra texels carry both hubs: the shader blends around them.
      write(wheel.first+i,{...s,p,axes:s.axes.map(a=>[side*a[0],a[1],a[2]])},0,[from,to]);
    }
  }
  // Records and hints apart; each splat keeps the type it has in the rally car.
  const records=new Float32Array(count*formFloats),hints=new Float32Array(count*hintFloats);
  for(let i=0;i<count;i++){
    records.set(out.subarray(i*morphFloats,i*morphFloats+formFloats),i*formFloats);
    records[i*formFloats+7]=out[i*morphFloats+7]*modeStep+base[i*recordFloats+7];
    hints.set(out.subarray(i*morphFloats+formFloats,(i+1)*morphFloats),i*hintFloats);
  }
  return {records,hints};
}

// The change runs from the nose to the tail: a band about half the car long,
// its edge wobbling a few centimetres, a white-hot seam in its middle.
export const carWave=morphWave({from:[0,nose,0],to:[0,tail,0],width:.5,margin:.05,wobble:.024,wobbleCell:.15});
// Number of the sports car among the car's forms.
export const sportsForm=1;
const rallyHubs=wheelLayout.map(w=>w.pivot),sportsHubs=sportsWheelLayout.map(w=>w.pivot);

// The rally car with its forms (car.morph, a morph set): 0 the rally car itself,
// 1 the sports car, and 'swarm', the dots it travels as (fast-travel.js). Each
// form may name its wheel hubs (`hubs`, else those of the form it is blended
// with); add further forms with car.morph.add({name,records,...}) before the
// renderer is made, and find them by name (car.morph.index).
export function makePlayerCar(){return finishSteps(playerCarSteps())}
// makePlayerCar in steps (steps.js), for the loading screen.
export function* playerCarSteps(){
  const car=makeRallyCar();yield;
  const base=rallyRecords(car);
  car.morph=makeMorphSet({count:car.count,base,name:'rally',wave:carWave});
  car.morph.forms[0].hubs=rallyHubs;yield;
  car.morph.add({name:'sports',...(yield* sportsTargetSteps(car,base)),hubs:sportsHubs});yield;
  addSwarmForm(car);
  return car;
}

// Wheel hubs for a morph state t between two sets of hubs (0 rally, 1 sports
// unless given), written into `out`.
export function morphPivots(t,out=wheelLayout.map(()=>[0,0,0]),from=rallyHubs,to=sportsHubs){
  for(let i=0;i<4;i++)for(let k=0;k<3;k++)out[i][k]=mix(from[i][k],to[i][k],t);
  return out;
}

// The driving model for a morph state t: wheel positions, wheelbase, a lower
// centre of mass and the footprint for collisions.
const sportsSpec=specAt(1);
function specAt(t){
  return {...defaultCar,
    wheels:defaultCar.wheels.map((w,i)=>({...w,x:mix(w.x,sportsWheelLayout[i].pivot[0],t),y:mix(w.y,sportsWheelLayout[i].pivot[1],t)})),
    wheelbase:mix(wheelbase,sportsWheelbase,t),cgHeight:mix(defaultCar.cgHeight,.40,t),
    height:mix(defaultCar.height,1.12,t),footprint:[mix(1.17,1.22,t),mix(.81,.86,t)]};
}
export function morphSpec(t){
  return t<=0?defaultCar:t>=1?sportsSpec:specAt(t);
}

// The car shader's blend: the engine's morphSplat (engine/morph.js) with what
// only the car knows, hooked in. Between the rally car and the sports car a
// band about half the car long runs from the nose to the tail (carWave).
// Inside it each splat moves from its rally place to its sports place, keeping
// within 2 cm of the surface its neighbours form; colour, opacity and kind
// switch on the seam in the middle of the band, where a thin white-hot line
// runs over the body. Wheels change in their own short window as the seam
// crosses their axle. Any other pair of forms takes the engine's blend as it is.
// carMorph is the share of the sports car in the car's shape (0 to 1), and
// sportsLocal the same for the current splat: both steer the shading in render.js.
const doorOrange=rallyOrange.map(v=>v*.92);
const carHooks={
declarations:`
void turnPanel(inout vec3 p,inout vec4 q,vec2 pivot,float angle){
  vec2 r=p.yz-pivot;
  p.yz=pivot+vec2(cos(angle)*r.x-sin(angle)*r.y,sin(angle)*r.x+cos(angle)*r.y);
  q=morphTurn(vec4(cos(angle*.5),sin(angle*.5),0,0),q);
}
void morphHinge(inout vec3 p,inout vec4 q,float z,float angle){
  turnPanel(p,q,vec2(${popupHinge.toFixed(3)},z),angle);
}
void raiseSpoiler(inout vec3 p,inout vec4 q,float part){
  if(part<0.){
    if(part> -1.5)turnPanel(p,q,vec2(${spoilerY},${spoilerZ}),-.22*spoilerLift);
    p.z+=${spoilerTravel}*spoilerLift;
  }
}${swarmShader.declarations}${planeShader.declarations}`,
special:`${swarmShader.special}  bool sportsLeg=hinted&&morphFormA==0&&morphFormB==${sportsForm};
  if(sportsLeg&&s.w>=5.){
    // A wheel changes in about a quarter second as the seam passes its axle
    // (there the seam crosses about 0.9 of its band in that time), turning an
    // extra half turn so the spokes become the dial in a spin. Rim pairs with
    // rim by radius and angle, tyre with tyre by angle and place on the tread.
    // Its hints are the rally hub and the sports hub.
    float axle=(ease*morphWaveBand.x-morphWaveBand.y-morphAlong(e4.xyz))/morphWaveBand.z;
    float tw=smoothstep(.05,.95,axle),turn=3.14159265*tw;
    vec3 local=mix(p.xyz-e4.xyz,p2.xyz-e5.xyz,tw);
    local.yz=vec2(cos(turn)*local.y-sin(turn)*local.z,sin(turn)*local.y+cos(turn)*local.z);
    p.xyz=mix(e4.xyz,e5.xyz,morphT)+local;p.w=mix(p.w,p2.w,tw);
    s.xyz=min(max(mix(s.xyz,s2.xyz,tw),max(s.xyz,s2.xyz)*1.15*sin(3.14159265*tw)),max(s.xyz,s2.xyz)*1.15);
    q=morphTurn(vec4(cos(turn*.5),sin(turn*.5),0,0),normalize(mix(q,dot(q,q2)<0.?-q2:q2,tw)));
    morphLocal=smoothstep(.45,.55,tw);
    surface.rgb=mix(surface.rgb,c2.rgb,morphLocal);
    return;
  }
  // The pop-up lamps: e4.w is the hinge height of a lid (plus 10 for the rest
  // of the pod under it, -1 for the dark well, both only there while the lid
  // is up; -2 for the beams and halos at the raised lenses, which come on as
  // the pods come up).
  float hingeZ=0.,popup=0.,beamUp=smoothstep(.3,1.,lampLift);
  if(sportsLeg){hingeZ=e4.w>9.?e4.w-10.:e4.w;popup=e4.w>0.?${popupAngle.toFixed(4)}*lampLift:0.;}
  if(morphFormA==${sportsForm}&&morphTexelsA>4){
    // The sports car on its way into a further form starts as it stands: its
    // wheels half a turn on from their records (the spin of the change above),
    // pods up or down, wells and beams as the lamps have them.
    int own=morphFirstA+index*morphTexelsA;
    if(s.w>=5.){
      p.yz=2.*morphTexel(own+5).yz-p.yz;
      q=morphTurn(vec4(0,1,0,0),q);
    }else{
      float mark=morphTexel(own+4).w;
      if(spoilerLift>0.)raiseSpoiler(p.xyz,q,morphTexel(own+5).w);
      if(modeA>.5)s.xyz*=mark<-1.5?beamUp:mark>9.||mark<0.?smoothstep(0.,.25,lampLift):1.;
      else if(mark<-1.5)p.w*=beamUp;
      if(mark>0.)morphHinge(p.xyz,q,mark>9.?mark-10.:mark,${popupAngle.toFixed(4)}*lampLift);
    }
  }
${planeShader.special}  if(!sportsLeg){
    // A wheel that is no wheel in the other form leaves its hub: it is set into the body's
    // frame as it stands (steered, turned, sprung), so nothing jumps where the seam
    // changes its kind. wheelHubs: the hubs of form A (0 to 3) and of form B (4 to 7).
    bool wheelA=s.w>=5.,wheelB=typeB>=5.;
    // Towards the boat a wheel stays a wheel for as long as it belongs to the car (the seam
    // has not reached it): render.js turns it about its hub as on the road, so it is whole
    // and round up to the cut. Only where it stands in the body is needed here (carAt).
    bool boatLeg=morphFormB==boatForm&&morphFormA!=swarmForm;
    vec3 carAt=p.xyz;
    if(wheelA!=wheelB){
      int w=int(wheelA?s.w:typeB)-5;
      mat4 pose=wheelPose[w];
      float steer=atan(-pose[0][1],pose[0][0]),roll=atan(-pose[1][2],pose[2][2]);
      vec4 turn=morphTurn(vec4(cos(steer*.5),0,0,-sin(steer*.5)),vec4(cos(roll*.5),-sin(roll*.5),0,0));
      vec3 hub=wheelHubs[wheelA?w:4+w],spring=vec3(0,0,pose[3].w);
      if(wheelA&&boatLeg)carAt=hub+spring+mat3(pose)*(p.xyz-hub);
      else if(wheelA){p.xyz=hub+spring+mat3(pose)*(p.xyz-hub);q=morphTurn(turn,q);s.w=1.;}
      else{p2.xyz=hub+spring+mat3(pose)*(p2.xyz-hub);q2=morphTurn(turn,q2);typeB=1.;}
    }
    if(morphFormA==boatForm||morphFormB==boatForm){
      modeA=0.;modeB=0.;
      // Car and boat (boat-form.js) are too unlike for parts to slide into one another:
      // every splat is the car at its place there on one side of a seam that runs from the
      // bow to the stern, and the boat at its place there on the other. The boat is longer
      // than the car. Launching, the seam stands at the car's bumper while the bow slides out
      // of it, then runs through the car, and at last the stern slides out of where the
      // tail was, with the flag. Landing, bow and stern first slide into the hull, which is
      // then as long as the car, and the seam runs through it from the nose to the tail.
      // So there is one connected vehicle in every frame, and no splat is wanted by car and
      // boat at once (boat-form.js pairs them slab by slab along the length).
      // The cut is closed by a glowing membrane (a share of the splats lies flat in the
      // seam's plane while it is near them), and both bodies glow next to it. Landing, the
      // last hand's breadth of the stern (the transom with its name) does not slide into the
      // hull: it stops at the car's tail and stays there as the end face of the hull until
      // the seam arrives.
      bool cone=surface.a==float(M_headlampBeam)||surface.a==float(M_brakeGlow);
      if(morphFormB==boatForm&&morphFormA!=swarmForm&&!cone){
        const float nose=${boatSeam.nose.toFixed(3)},tail=${boatSeam.tail.toFixed(3)},bowEnd=${boatSeam.bow.toFixed(3)},sternEnd=${boatSeam.stern.toFixed(3)},capEnd=${boatSeam.cap.toFixed(3)};
        bool landing=morphWaveAxis.y>0.;
        float ys=landing?mix(tail-.04,bowEnd,ease):mix(bowEnd,sternEnd,ease),cut=clamp(ys,tail,nose);
        vec3 pb=p2.xyz;
        float shown=-1.,carShown=p.w>0.?(landing?carAt.y-ys:ys-carAt.y):-1.;
        if(p2.w>0.){
          if(!landing){
            if(ys>nose){shown=pb.y-ys;pb.y-=ys-nose;}
            else if(ys>=tail||pb.y>=tail)shown=pb.y-cut;
            else{pb.y+=ys-sternEnd;shown=tail-pb.y;}
          }else{
            float ends=clamp((bowEnd-ys)/(bowEnd-nose),0.,1.);
            if(pb.y>=nose){pb.y-=(bowEnd-nose)*ends;shown=pb.y-nose;}
            else if(pb.y<capEnd){pb.y+=min((tail-sternEnd)*ends,tail-capEnd);shown=min(tail+.02-pb.y,(ys-tail+.04)*.6);}
            else if(pb.y<tail){pb.y+=(tail-sternEnd)*ends;shown=tail-pb.y;}
            else shown=cut-pb.y;
          }
        }
        // Where the membrane stands for this splat: at the seam, or (landing, while the ends
        // slide in) at the end of the hull it is nearer to.
        float gate=landing&&ys>nose&&(p2.w>0.?p2.y:carAt.y)<0.?tail:cut;
        float nearBoat=p2.w>0.?abs(pb.y-gate):9.,nearCar=p.w>0.?abs(carAt.y-gate):9.,near;
        bool sliding=!landing&&(ys>nose||ys<tail);
      if(float(h&1023u)<morphSpark.a&&min(nearBoat,nearCar)<.36&&!sliding&&ease>.002&&ease<.998){
          // The membrane: the splat lies flat in the seam's plane, somewhere between the
          // middle of the section and where it belongs on the skin.
          float d=min(nearBoat,nearCar),f=sqrt(float((h>>10)&1023u)/1023.);
          vec2 at=nearBoat<nearCar?pb.xz:carAt.xz;
          float fade=(1.-smoothstep(.2,.36,d))*smoothstep(0.,.04,ease)*(1.-smoothstep(.96,1.,ease));
          p=vec4(at.x*f,gate,mix(.66,clamp(at.y,.24,1.14),f),.30);
          s=vec4(vec3(.12,.004,.12)*fade,1.);q=vec4(1.,0.,0.,0.);
          surface=vec4(morphSeamEdge.rgb*.55,0.);
          morphLocal=1.;morphTravel=1.;
          morphGlow=mix(morphSeamEdge.rgb*.9,morphSeamCore.rgb*2.2,f*f*f)*morphSeamCore.a*fade;
          return;
        }
        if(shown>0.){
          near=nearBoat;
          p=vec4(pb,p2.w);s=vec4(s2.xyz*smoothstep(0.,.03,shown),typeB);q=q2;surface=c2;
          // Under way the fenders are taken in and lie in the cockpit.
          boatStow(p.xyz,q,s.xyz,p2.w,boatStowed);
          morphLocal=1.;morphTravel=1.;
        }else if(carShown>0.){
          near=nearCar;
          s.xyz*=smoothstep(0.,.03,carShown);
          morphLocal=0.;morphTravel=0.;
        }else{near=1.;p.w=0.;s.xyz*=0.;}
        near/=morphSeamEdge.a;
      // The glow is a line a hand wide; big round splats (lamps, cushions, the crew) take
      // little of it, or they would stand as white balls beside the seam.
      float big=max(max(s.x,s.y),s.z),fine=clamp(.055/max(big,.001),.3,1.);
      morphGlow=mix(morphSeamCore.rgb,morphSeamEdge.rgb,smoothstep(.015,.07,near))*mix(2.1,.6,smoothstep(.015,.07,near))
        *(1.-smoothstep(.06,.19,near))*fine*morphSeamCore.a*smoothstep(0.,.03,ease)*(1.-smoothstep(.97,1.,ease));
      return;
      }
    }
  }`,
grown:`      if(sportsLeg){
        if(spoilerLift>0.)raiseSpoiler(p.xyz,q,e5.w);
        s.xyz*=e4.w<-1.5?beamUp:e4.w>9.||e4.w<0.?smoothstep(0.,.25,lampLift):1.;
        if(popup>0.)morphHinge(p.xyz,q,hingeZ,popup*smoothstep(.8,1.,ty));
      }`,
paired:`  if(sportsLeg){
    if(e4.w<-1.5)p.w*=mix(1.,beamUp,look);
    // The door roundel fades into the paint by local t 0.3.
    if(e5.w>1.5)surface.rgb=mix(surface.rgb,vec3(${doorOrange.map(v=>v.toFixed(3))}),smoothstep(0.,.3,t));
    if(popup>0.)morphHinge(p.xyz,q,hingeZ,popup*smoothstep(.9,1.,t));
  }`};
export const carMorphShader=`
uniform float carMorph,lampLift,spoilerLift;
// The sports car's share in a splat's look is sportsLook.x+sportsLook.y*morphLocal.
uniform vec2 sportsLook;
float sportsLocal=0.;
// The boat (boat-form.js): the number of its form (-1: none), its share in the car's
// shape and, as for the sports car, in a splat's look: boatLook.x+boatLook.y*morphLocal.
uniform int boatForm;
uniform float boatMorph;
uniform vec2 boatLook;
float boatLocal=0.;
uniform vec3 wheelHubs[8];
uniform float boatStowed;
${boatStowShader}
${morphShader(carHooks)}${swarmShader.flight}`;
