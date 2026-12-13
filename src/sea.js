// The sea: a swell that comes in from the open water, shoals, steepens and breaks
// on the beach, with a short wind sea on top; bigger and rougher in a thunderstorm.
// This is the incident wave forcing for the shared water surface and buoyancy.
//
// Distances are measured seaward of the shoreline (regions.js), so the swell's crests
// follow the coast as refraction turns them in reality. Over a sea floor that falls at
// `floorSlope`, a crest travels at the shallow-water speed sqrt(g h): its phase is
// K(d) = 2 omega sqrt(d/(g slope)) + omega t, and the waves bunch up towards the beach.
// A wave grows as it shoals (Green's law) until it is 0.78 times as high as the water
// is deep; there it breaks, and the white bore runs in and up the beach.
// The functions below mirror the GLSL for the tests and for the CPU.
import {reefShader} from './promenade-plan.js';
import {shoreline} from './regions.js';

export const sea={
  gravity:9.81,floorSlope:.03,
  period:[8.5,10.5],        // swell period, calm and in a thunderstorm (s)
  swell:[.40,1.2],          // swell amplitude far out (m)
  reach:[4,8],              // how far the biggest swash runs up the beach (m)
};
const mix=(a,b,t)=>a+(b-a)*t;
const step01=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const fract=x=>x-Math.floor(x);
export const swellOmega=rough=>2*Math.PI/mix(...sea.period,rough);
const alongPhase=y=>.011*y+1.3*Math.sin(y/97)+.6*Math.sin(y/41+1);
export function swellPhase(offshore,y,t,rough){
  const w=swellOmega(rough);
  return 2*w*Math.sqrt(Math.max(offshore,0)/(sea.gravity*sea.floorSlope))+w*t+alongPhase(y);
}
export const swellGroup=(phase,y)=>.74+.26*Math.sin(phase/7.3+y/230);
// The swell's amplitude at a distance offshore, and how much it breaks there (0..1).
export function swellAmplitude(offshore,group,rough){
  const shoal=mix(...sea.swell,rough)*group*Math.pow(200/Math.max(offshore,12),.25);
  const cap=.39*sea.floorSlope*Math.max(offshore,0);
  return {height:Math.min(shoal,cap),breaking:step01(.88,1,shoal/Math.max(cap,1e-4))};
}
// Where the n-th crest from the beach (1, 2, 3) is now, metres offshore.
export function crestOffshore(n,y,t,rough){
  const w=swellOmega(rough),K=2*Math.PI*(n-fract(swellPhase(0,y,t,rough)/(2*Math.PI)));
  return sea.gravity*sea.floorSlope*K*K/(4*w*w);
}
// The latest bore runs up the beach and drains back: how far inland it reaches now,
// the most this wave reaches, and the time within its cycle (0 when it arrives).
export function swash(y,t,rough){
  const cycle=swellPhase(0,y,t,rough)/(2*Math.PI),s=fract(cycle);
  const reach=mix(...sea.reach,rough)*swellGroup(2*Math.PI*Math.floor(cycle),y);
  const front=s<.24?1-(1-s/.24)**2:Math.max(0,1-((s-.24)/.4)**2);
  return {front:reach*front,reach,cycle:s};
}
// Displacement and slopes for floating objects. Sigma filters waves below
// the size of the object, and lee describes shelter from the incoming swell.
const windSea=[[-.958,.287,21,.070],[-.912,-.410,12.5,.045],[-.622,.783,7.3,.025]];
const parcel=[0,0,0,0,0];
function seaParcel(x,y,t,rough,sigma,lee){
  const offshore=x-shoreline(y),w=swellOmega(rough);
  const psi=swellPhase(offshore,y,t,rough),group=swellGroup(psi,y),swell=swellAmplitude(offshore,group,rough);
  const k=w/Math.sqrt(sea.gravity*sea.floorSlope*Math.max(offshore,.5));
  const coastTurn=26/129*Math.cos(y/129)+10/52*Math.cos(y/52),alongTurn=.011+1.3/97*Math.cos(y/97)+.6/41*Math.cos(y/41+1);
  const gx=k,gy=alongTurn-k*coastTurn,kk=Math.hypot(gx,gy);
  const a=swell.height*(1-.93*lee)*Math.exp(-.5*kk*kk*sigma*sigma),qa=Math.min(mix(.55,.92,swell.breaking*(1-lee))*a,.92/kk);
  const c=Math.cos(psi),sn=Math.sin(psi),steep=-a*sn/Math.max(.08,1-qa*kk*c);
  let height=a*c,sx=steep*gx,sy=steep*gy,shiftX=-qa*sn*gx/kk,shiftY=-qa*sn*gy/kk;
  const chop=mix(1,3.2,rough)*step01(2,26,offshore)*(1-.82*lee);
  for(let i=0;i<3;i++){
    const [dx,dy,length,amp]=windSea[i],kw=2*Math.PI/length,theta=kw*(dx*x+dy*y)-Math.sqrt(sea.gravity*kw)*t+2.1*i;
    const f=amp*chop*Math.exp(-.5*kw*kw*sigma*sigma),cw=Math.cos(theta),sw=Math.sin(theta);
    height+=f*cw;sx-=f*kw*sw*dx;sy-=f*kw*sw*dy;shiftX-=.6*f*sw*dx;shiftY-=.6*f*sw*dy;
  }
  parcel[0]=height;parcel[1]=sx;parcel[2]=sy;parcel[3]=shiftX;parcel[4]=shiftY;
  return parcel;
}
export function seaHeight(x,y,t,rough=0,sigma=2.25,out=null,lee=0){
  if(x<=shoreline(y)){if(out){out[0]=0;out[1]=0;out[2]=0}return 0}
  // The parcel that stands at (x, y) now rests a little towards the trough.
  let p=seaParcel(x,y,t,rough,sigma,lee);
  p=seaParcel(x-p[3],y-p[4],t,rough,sigma,lee);
  if(out){out[0]=p[0];out[1]=p[1];out[2]=p[2]}
  return p[0];
}

// Incoming wave field for the surface grid, floating objects and spray.
export const waveForcingShader=`
float coastDistance(vec2 xy){return 682.+26.*sin(xy.y/129.)+10.*sin(xy.y/52.)-xy.x;}
${reefShader}
const float seaGravity=${sea.gravity},floorSlope=${sea.floorSlope};
float seaRough(){return clamp(storm.x,0.,1.);}
float swellOmega(){return 6.2831853/mix(${sea.period[0].toFixed(2)},${sea.period[1].toFixed(2)},seaRough());}
float swellPhase(float offshore,float y){
  float w=swellOmega();
  return 2.*w*sqrt(max(offshore,0.)/(seaGravity*floorSlope))+w*seconds+.011*y+1.3*sin(y/97.)+.6*sin(y/41.+1.);
}
float swellGroup(float phase,float y){return .74+.26*sin(phase/7.3+y/230.);}
// The swell's amplitude (x) and how much it breaks (y) at a distance offshore.
vec2 swellAmplitude(float offshore,float group){
  float shoal=mix(${sea.swell[0].toFixed(2)},${sea.swell[1].toFixed(2)},seaRough())*group*pow(200./max(offshore,12.),.25);
  float cap=.39*floorSlope*max(offshore,0.);
  return vec2(min(shoal,cap),smoothstep(.88,1.,shoal/max(cap,.0001)));
}
// The sea around a water parcel that rests at xy, for Gaussians of standard deviation
// sigma: waves shorter than the splat are filtered out. Returns height, slope (x, y)
// and the foam of breaking waves; shift is the parcel's horizontal move towards the
// crests (Gerstner waves: sharp crests, broad troughs), whitecap the wind sea's steepness.
vec4 waveParcel(vec2 xy,float sigma,out vec2 shift,out float whitecap){
  float offshore=-coastDistance(xy),rough=seaRough(),w=swellOmega();
  if(offshore<=0.){shift=vec2(0.);whitecap=0.;return vec4(0.);}
  float psi=swellPhase(offshore,xy.y),group=swellGroup(psi,xy.y);
  vec2 swell=swellAmplitude(offshore,group);
  // Behind the mole the harbour lies calm: a little of the swell gets in, and none of it breaks (harbour.js).
  float lee=max(harbourShelter(xy),reefLee(xy));
  swell*=vec2(1.-.93*lee,1.-lee);
  // The phase gradient across the coast and along it.
  float k=w/sqrt(seaGravity*floorSlope*max(offshore,.5));
  float coastTurn=26./129.*cos(xy.y/129.)+10./52.*cos(xy.y/52.);
  float alongTurn=.011+1.3/97.*cos(xy.y/97.)+.6/41.*cos(xy.y/41.+1.);
  vec2 gradient=vec2(k,alongTurn-k*coastTurn);
  float kk=length(gradient);
  float a=swell.x*exp(-.5*kk*kk*sigma*sigma);
  float qa=min(mix(.55,.92,swell.y)*a,.92/kk);
  float c=cos(psi),sn=sin(psi);
  float height=a*c;
  vec2 slope=-a*sn*gradient/max(.08,1.-qa*kk*c);
  shift=-qa*sn*gradient/kk;
  // A breaking wave is white on its crest and front face, and leaves foam behind it.
  float u=fract(psi/6.2831853);
  float foam=swell.y*(max(smoothstep(.90,.99,u),exp(-u/(.09+.10*rough)))*(.45+.55*group)+.05+.25*rough);
  // The wind sea: three short Gerstner waves from the open water, calmer in the shallows.
  float chop=mix(1.,3.2,rough)*smoothstep(2.,26.,offshore)*(1.-.82*lee);
  whitecap=0.;
  float lean=0.;
  for(int i=0;i<3;i++){
    vec4 wave=i==0?vec4(-.958,.287,21.,.070):i==1?vec4(-.912,-.410,12.5,.045):vec4(-.622,.783,7.3,.025);
    float kw=6.2831853/wave.z,theta=kw*dot(wave.xy,xy)-sqrt(seaGravity*kw)*seconds+2.1*float(i);
    float amp=wave.w*chop,filtered=amp*exp(-.5*kw*kw*sigma*sigma),cw=cos(theta),sw=sin(theta);
    height+=filtered*cw;
    slope-=filtered*kw*sw*wave.xy;
    shift-=.6*filtered*sw*wave.xy;
    whitecap+=amp*kw*cw;
    lean+=amp*kw*sw;
  }
  float steep=whitecap;
  whitecap=smoothstep(.035,.15,steep);
  if(rough>0.){
    // In a thunderstorm a steep place is no sheet of foam: the crest that breaks there is
    // a narrow line, sharp at its front (lean > 0 is the face ahead of the crest), broken
    // along its length, and behind it the wind draws what is left out into thin streaks.
    // Splats much wider than the line take its mean. The foam is grey under that sky,
    // as far as the swell does not break here as well (the surf keeps its white).
    float t=lean/.09,along=dot(xy,vec2(-.958,.287)),across=dot(xy,vec2(.287,.958));
    float line=t>0.?exp(-t*t):exp(.8*t);
    float tail=exp(.3*min(t,0.))*step(t,.3);
    float gaps=.5+.5*sin(.83*across+1.9*sin(.37*along+.11*across));
    float streak=.5+.5*sin(2.6*across+1.4*sin(.23*along)+2.2*sin(.61*across+.09*along));
    streak*=streak;
    float broken=max(1.25*line*smoothstep(.1,.5,gaps),tail*streak*streak);
    whitecap=mix(whitecap,smoothstep(0.,.13,steep)*mix(.16,broken,exp(-.35*sigma*sigma)),rough);
  }
  return vec4(height,slope,clamp(foam,0.,1.)*smoothstep(0.,2.,offshore));
}`;

// Spray, moored boats and hulls sample the same incoming wave train.
export const seaSurfaceShader=waveForcingShader+`
vec4 seaSurface(vec2 xy,float sigma,out vec2 shift,out float cap){
  vec4 waves=waveParcel(xy,sigma,shift,cap);
  float level=seaStage(xy);
  return vec4(level,0,0,0)+waves*(1.-smoothstep(.035,.65,abs(level)));
}`;

// Only beach run-up and detached spray. All water, including the dusk
// reflection in the harbour, is shaded by water-surface.js.
export const seaLightShader=`
// The latest bore runs up the beach and drains back again. x: how far inland of the
// shoreline the water reaches now, y: the most this wave reaches, z: the time within
// the wave's cycle (0 when the bore arrives).
vec3 swash(float y){
  float cycle=swellPhase(0.,y)/6.2831853,s=fract(cycle);
  float reach=mix(${sea.reach[0].toFixed(1)},${sea.reach[1].toFixed(1)},seaRough())*swellGroup(6.2831853*floor(cycle),y);
  float front=s<.24?1.-(1.-s/.24)*(1.-s/.24):max(0.,1.-(s-.24)*(s-.24)/.16);
  return vec3(reach*front,reach,s);
}
// Run-up leaves damp sand. Reflection and white water belong to the
// common surface material, including along the advancing front.
vec3 beachTint(vec3 sand,float inland,vec3 wash){
  float top=mix(${sea.reach[0].toFixed(1)},${sea.reach[1].toFixed(1)},seaRough());
  float wet=max(1.-smoothstep(.62*top,1.12*top,inland),1.-smoothstep(wash.y-.4,wash.y+.7,inland));
  vec3 soaked=mix(sand,vec3(dot(sand,vec3(.3,.59,.11))),.35)*vec3(.60,.61,.64);
  return mix(sand,soaked,wet);
}`;
