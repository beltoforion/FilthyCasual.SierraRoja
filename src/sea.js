// The sea: a swell that comes in from the open water, shoals, steepens and breaks
// on the beach, with a short wind sea on top; bigger and rougher in a thunderstorm.
// The shader moves and tints the existing sea splats from their place and the time,
// so the sea is animated without adding a splat or any per-frame work on the CPU.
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
  surfRest:24,              // the surf splats rest this far seaward of the shoreline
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
// How far a surf splat may move from its resting place: out to the third crest in a
// storm, or up to the top of the swash.
const stormCrest=sea.gravity*sea.floorSlope*(3*Math.PI/swellOmega(1))**2;
export const surfTravel=Math.ceil(Math.max(stormCrest-sea.surfRest,sea.surfRest+sea.reach[1]))+2;

// The sea's surface on the CPU, for what floats on it: the height of the water at the
// world place (x, y) at shader time t, as the shader draws it with splats of standard
// deviation sigma (seaSurface below; a parcel is first followed back to where it rests).
// 0 inland of the shoreline. With `out` ([height, slope x, slope y]) the slope is given too.
// lee (0..1) is the shelter of a harbour mole at the place (harbourShelter), as in the shader.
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

// Shared by the vertex and fragment stages; needs the uniforms seconds and storm and
// coastDistance(). Sizes are standard deviations.
export const seaSurfaceShader=`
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
// seaStormCap is set as well: how much the foam at this place is that of a thunderstorm's
// wind sea (0 in calm weather and where the swell breaks), which is grey and lies in streaks.
float seaStormCap=0.;
vec4 seaSurface(vec2 xy,float sigma,out vec2 shift,out float whitecap){
  float offshore=-coastDistance(xy),rough=seaRough(),w=swellOmega();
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
  seaStormCap=0.;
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
    seaStormCap=rough*(1.-swell.y);
  }
  return vec4(height,slope,clamp(foam,0.,1.));
}`;

// Vertex stage only: shading of the water, the swash on the beach and the surf lines.
export const seaLightShader=`
// Foam. Under the dark sky of a thunderstorm it must still stand out from the water.
#define seaWhite (vec3(.90,.94,.93)*(1.+.9*storm.x)*(1.-.42*seaStormCap))
// How much the still water of the harbour basin mirrors the glow of the evening sky here (set by seaBody).
float seaDusk=0.;
// The colour of the water itself: turquoise over the sand, deep blue further out.
vec3 seaBody(vec2 xy){
  float depth=max(0.,-coastDistance(xy));
  vec3 shallows=mix(vec3(.38,.66,.63),vec3(.105,.47,.51),smoothstep(0.,25.,depth));
  vec3 body=mix(shallows,vec3(.074,.332,.419),smoothstep(20.,125.,depth));
  // The dredged basin of the harbour is deep, still and dark; at dusk it mirrors the glow of the sky.
  float lee=harbourShelter(xy),glow=smoothstep(.34,.1,normalize(sunDirection).z)*float(!night)*(1.-storm.x);
  seaDusk=glow*lee;
  return mix(body,mix(vec3(.040,.150,.172),vec3(.075,.235,.30),.75*glow),.82*lee);
}
// The face of a steepening swell wave, between the trough and its crest: it mirrors
// little sky and shows the dark body of the water, and the light shining through its
// thin top turns green. x: the dark face, y: the bright band under the crest.
vec2 swellFace(vec2 xy){
  float offshore=-coastDistance(xy),psi=swellPhase(offshore,xy.y),u=fract(psi/6.2831853);
  float group=swellGroup(psi,xy.y);
  float shoal=mix(${sea.swell[0].toFixed(2)},${sea.swell[1].toFixed(2)},seaRough())*group*pow(200./max(offshore,12.),.25);
  float steep=smoothstep(.45,1.,shoal/max(.39*floorSlope*offshore,.0001))*smoothstep(1.,6.,offshore)*(1.-max(harbourShelter(xy),reefLee(xy)));
  float face=smoothstep(.62,.90,u)*(1.-smoothstep(.95,.99,u));
  float top=smoothstep(.86,.94,u)*(1.-smoothstep(.96,.995,u));
  return steep*vec2(face,top);
}
// Open water seen from the eye: the body colour, the sky mirrored more strongly at a
// grazing angle, light through the thin top of a wave, its dark face (swellFace), the
// sun's glint and foam.
vec3 seaShade(vec3 at,vec3 normal,vec3 body,float crest,float sharpness,float foam,vec2 face){
  vec3 view=normalize(eye-at),sun=normalize(sunDirection);
  float facing=clamp(dot(normal,view),0.,1.),lit=clamp(dot(normal,sun),0.,1.);
  float fresnel=.02+.98*pow(1.-facing,5.);
  vec3 mirror=reflect(-view,normal);
  vec3 skyTone=mix(vec3(.70,.79,.86),vec3(.36,.55,.79),smoothstep(0.,.55,mirror.z));
  if(seaDusk>0.){
    // The still basin at dusk: dark blue-green where one looks down into it, pale silver and
    // lilac where the sightline grazes it, and towards the sun the warm sky in broken streaks.
    vec3 silver=mix(vec3(.80,.78,.87),vec3(.50,.54,.70),smoothstep(0.,.5,mirror.z));
    vec2 v2=normalize(at.xy-eye.xy);
    float a=dot(at.xy,v2),b=dot(at.xy,vec2(-v2.y,v2.x));
    float ripple=.5+.5*sin(a*2.6+1.9*sin(b*.37+.4*seconds)+.7*seconds);
    float streak=smoothstep(.62,.9,ripple*(.75+.25*sin(a*.83-b*.21)))*smoothstep(-.2,.7,dot(v2,normalize(sun.xy)));
    skyTone=mix(skyTone,mix(silver,vec3(1.02,.86,.72),.7*streak),seaDusk);
  }
  vec3 water=body*(.66+.38*lit)+vec3(.06,.26,.19)*crest;
  water=mix(water,body*.48,.7*face.x)+vec3(.09,.30,.21)*face.y;
  vec3 colour=mix(water,skyTone,.72*fresnel*(1.-.75*face.x));
  float clear=(1.-storm.x)*(1.-snow.y)*float(!night);
  colour+=vec3(1.,.95,.84)*pow(max(dot(mirror,sun),0.),sharpness)*.8*clear;
  return mix(colour,seaWhite*(.82+.18*lit),foam);
}
// The latest bore runs up the beach and drains back again. x: how far inland of the
// shoreline the water reaches now, y: the most this wave reaches, z: the time within
// the wave's cycle (0 when the bore arrives).
vec3 swash(float y){
  float cycle=swellPhase(0.,y)/6.2831853,s=fract(cycle);
  float reach=mix(${sea.reach[0].toFixed(1)},${sea.reach[1].toFixed(1)},seaRough())*swellGroup(6.2831853*floor(cycle),y);
  float front=s<.24?1.-(1.-s/.24)*(1.-s/.24):max(0.,1.-(s-.24)*(s-.24)/.16);
  return vec3(reach*front,reach,s);
}
// The beach rises from the shoreline (world.js, naturalElevation).
float beachHeight(float inland,float y){
  return .085*inland+.23*sin(y*.048+inland*.11)*smoothstep(0.,1.,inland/15.);
}
// Sand a distance inland of the shoreline: dark where the swash runs or this wave has
// reached, under a thin sheet of water where it is now, white along its front.
vec3 beachTint(vec3 sand,float inland,vec3 wash){
  float top=mix(${sea.reach[0].toFixed(1)},${sea.reach[1].toFixed(1)},seaRough());
  float wet=max(1.-smoothstep(.62*top,1.12*top,inland),1.-smoothstep(wash.y-.4,wash.y+.7,inland));
  vec3 soaked=mix(sand,vec3(dot(sand,vec3(.3,.59,.11))),.35)*vec3(.60,.61,.64);
  vec3 colour=mix(sand,soaked,wet);
  // The thin sheet of water mirrors the sky.
  float under=1.-smoothstep(-.5,.5,inland-wash.x);
  float edge=under*(1.-smoothstep(0.,1.8,wash.x-inland))*smoothstep(.2,1.,wash.x);
  colour=mix(colour,vec3(.47,.68,.67),.6*under);
  return mix(colour,vec3(.90,.94,.92),.75*edge*(wash.z<.24?1.:.55));
}
// A surf splat (material surfFoam; its fraction holds row and seed). Row 0 is the
// swash front and row 1 the foam lace it leaves at its top; rows 2 to 4 are the white
// bores of the three crests nearest the beach, shown once they have broken.
void placeSurf(inout vec4 p,inout vec4 s,float code){
  float row=floor(code*5.),seed=fract(code*5.)/.9,y=p.y,coast=coastDistance(vec2(0.,y));
  if(row<2.){
    vec3 wash=swash(y);
    float inland=row<1.?wash.x+.25*(seed-.5):wash.y*(.78+.2*seed);
    p.xyz=vec3(coast-inland,y,beachHeight(max(inland,0.),y)+.035);
    if(row<1.){p.w*=smoothstep(.15,.8,wash.x)*(wash.z<.24?1.:.7);s.x*=1.25;}
    else{
      // The lace stays where the wave turned and soaks away before the next one comes.
      p.w*=.75*smoothstep(.22,.34,wash.z)*(1.-smoothstep(.45,.95,wash.z))*smoothstep(.2,.5,seed);
      s.xy*=vec2(.5,.75);
    }
  }else{
    float w=swellOmega(),K=6.2831853*(row-1.-fract(swellPhase(0.,y)/6.2831853));
    float offshore=seaGravity*floorSlope*K*K/(4.*w*w);
    vec2 shift,xy=vec2(coast+offshore,y);float whitecap;
    vec4 surf=seaSurface(xy,.4,shift,whitecap);
    float breaking=swellAmplitude(offshore,swellGroup(swellPhase(offshore,y),y)).y;
    // The white water rides on the front face of the crest and widens as it runs in.
    p.xyz=vec3(xy+shift-vec2(.3,0.),max(surf.x,0.)+.07);
    p.w*=breaking*(.72+.28*seed)*(1.-max(harbourShelter(xy),reefLee(xy)));
    s.y*=1.+.5*seaRough();
    s.x*=1.2+1.6*breaking*smoothstep(4.,25.,offshore);
  }
}`;
