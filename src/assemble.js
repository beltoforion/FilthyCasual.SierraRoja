// The world assembles itself. When the game starts, the world does not appear at
// once: a wave runs out from the car, and behind its front the world builds itself
// from its own splats. The ground comes first, as dots that swell and close; then
// roads draw themselves, buildings and rocks settle out of the air, trees and
// plants grow from their roots, traffic gathers, and the far land and the sky
// come last, the sky as a dawn over everything. A thin glowing seam marks the front.
//
// Nothing is added and nothing is rewritten for it: every splat of the world scales
// and shifts itself by the time since the front passed its place: one centre and
// one clock for the whole world (the uniform assembleWave, like healWave in
// heal.js). The player's car stands from the start. A frame costs at most what it
// costs anyway (splats ahead of the front are dropped before they are projected),
// and once the wave is over the uniform is off and the shader returns at its first
// line: the picture is the normal one, pixel for pixel.
//
// The front starts slowly, so it is seen leaving the car, and speeds up: about
// 30 m after 0.9 s, 60 m after 1.2 s, the edge of what is drawn (550 m) after
// 2.2 s; everything stands after assembleDuration seconds.
export const assemblePace=.46,assembleScale=4.94,assembleReach=600;
// How far the front has run after t seconds, and when it reaches a place d metres out.
export const assembleRadius=t=>assembleScale*(Math.exp(Math.max(0,t)/assemblePace)-1);
export const assembleArrival=d=>assemblePace*Math.log(1+Math.min(d,assembleReach)/assembleScale);
// Seconds after the front: how long the ground takes to close, how late roads start,
// when the latest thing of a place has settled, and when the sky begins and ends to dawn.
export const assembleTimes={ground:.34,road:.10,settle:1.12,skyFrom:.75,skyTo:2.9};
// Everything stands: the front has passed the farthest splat and that has settled.
export const assembleDuration=Math.max(assembleArrival(assembleReach)+assembleTimes.settle,assembleTimes.skyTo)+.05;
// The colour of the void the world assembles in (linear, before the tone curve).
export const assembleVoid=[.012,.014,.016];
const smoothstep=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};

// The wave. start(x,y) begins it there; step(dt) or set(time) moves its clock; past
// its duration, or with finish(), it is over and the world is as ever.
export function makeAssembly(){
  const mixed=[0,0,0];
  const wave={active:false,x:0,y:0,time:0,duration:assembleDuration,
    get radius(){return wave.active?assembleRadius(wave.time):0},
    // How much of the sky has dawned (1 without a wave).
    get sky(){return wave.active?smoothstep(assembleTimes.skyFrom,assembleTimes.skyTo,wave.time):1},
    // Whether the world around a place d metres out stands (the latest thing there has settled).
    stands:d=>!wave.active||wave.time>=assembleArrival(d)+assembleTimes.settle,
    start(x,y){wave.active=true;wave.x=x;wave.y=y;wave.time=0},
    set(time){
      if(!wave.active)return false;
      wave.time=Math.max(0,time);
      if(wave.time>=wave.duration)wave.finish();
      return wave.active;
    },
    step:dt=>wave.set(wave.time+dt),
    finish(){wave.active=false;wave.time=0},
    // The background the frame is cleared to: the void, turning into the frame's own with the sky.
    // The same array every time: nothing is allocated per frame.
    clear(colour){
      const k=wave.sky;
      for(let i=0;i<3;i++)mixed[i]=assembleVoid[i]+(colour[i]-assembleVoid[i])*k;
      return mixed;
    },
    // Changes while the wave runs (20 times a second), for what is drawn only now and then
    // (the sun's light maps); -1 without a wave.
    get stamp(){return wave.active?Math.floor(wave.time*20):-1},
  };
  return wave;
}

const f=v=>v.toFixed(3);
// GLSL for the splat shader's vertex declarations (render.js): assembleSplat() at the end of
// the source hook, when the splat stands as the world has it; assembleGlow is added to its
// colour in the light hook.
export const assembleShader=`
// Centre of the assembling wave, seconds since it started, and 1 while it runs (0: none).
uniform vec4 assembleWave;
// The light of the seam on the current splat.
vec3 assembleGlow=vec3(0);
// p, s: the splat as the world has it (for the instances of a template in the template's
// frame, with origin where it stands). Splats ahead of the front are dropped; behind
// it each kind comes in its own way; after ${f(assembleTimes.settle)} s nothing moves any more.
void assembleSplat(inout vec4 p,inout vec4 s,vec4 surface,vec3 origin,bool pavedGrain){
  // The player's car and its contact shadow stand from the start.
  if(assembleWave.w<.5||batchKind==1||batchKind==6)return;
  // Sky, sun and clouds dawn over everything, last: the light rises from the horizon to
  // the zenith. Rain and the supercell come with it.
  if(s.w==2.||batchKind==10||batchKind==11){
    float dawn=smoothstep(${f(assembleTimes.skyFrom)},${f(assembleTimes.skyTo)},assembleWave.z);
    p.w*=s.w==2.?smoothstep(0.,.35,1.35*dawn-max(0.,p.z/max(.001,length(p.xyz)))):dawn;
    return;
  }
  bool placed=batchKind==2||batchKind==3||batchKind==5||batchKind==8;
  float d=min(distance(placed?origin.xy:p.xy,assembleWave.xy),${f(assembleReach)});
  float age=assembleWave.z-${f(assemblePace)}*log(1.+d/${f(assembleScale)});
  if(age<=0.){p.w=0.;return;}
  if(age>=${f(assembleTimes.settle)})return;
  // Three numbers of its own for every splat, the same in every frame (detailSeed: where it lies at rest).
  float h1=fract(sin(dot(detailSeed,vec3(12.9898,78.233,37.719)))*43758.5453),h2=fract(h1*61.73+.37),h3=fract(h1*157.31+.71);
  int m=int(surface.a);
  bool paved=m==M_asphalt||m==M_mountainRoadPaint||pavedGrain;
  if(paved||batchKind<0||batchKind==7||s.w==3.||m==M_ground||m==M_roadVerge||m==M_valleyTerrain||m==M_duneSand||m==M_seaWater){
    // The ground: dots that appear at the front and swell until they close. A road draws
    // itself over it a moment later.
    if(paved)p.w*=smoothstep(0.,.3,age-${f(assembleTimes.road)}-.07*h1);
    else{
      // Fine splats swell and carry the seam; the large ones under them only clear, without
      // a glow: a glowing splat of metres would be a blob, not a line.
      float fine=1.-smoothstep(.25,.8,max(s.x,max(s.y,s.z)));
      s.xyz*=mix(1.,mix(.42,1.,smoothstep(0.,${f(assembleTimes.ground)},age-.07*h1)),fine);
      p.w*=smoothstep(0.,mix(.22,.03,fine),age);
      // The seam: a white-hot core at the front fading to amber behind it, a third of a
      // metre wide at the car and wider with the distance, so it stays a fine line.
      float u=age*(${f(assembleScale)}+d)/${f(assemblePace)}/(.3+.014*d);
      assembleGlow=mix(vec3(1.,.949,.8),vec3(1.,.56,.27),smoothstep(1.,4.,u))*mix(1.05,.22,smoothstep(.8,3.5,u))
        *(1.-smoothstep(4.,9.,u))*smoothstep(0.,.25,assembleWave.z)*fine;
    }
    return;
  }
  if(s.w==4.){
    // Grass and leaves on the ground grow out of it.
    float k=smoothstep(0.,.4,age-.12-.1*h1);
    s.xyz*=k;p.w*=smoothstep(0.,.3,k);
    return;
  }
  if(batchKind==3||batchKind==8){
    // Trees and plants grow from their roots, the trunk before the crown, and sway into place.
    float tree=fract(sin(dot(origin.xy,vec2(12.9898,78.233)))*43758.5453);
    float k=smoothstep(0.,.55,age-.2-.3*tree-.012*p.z);
    float grown=k*(1.+.1*sin(3.14159265*k));
    p.xyz*=grown;s.xyz*=grown;p.w*=smoothstep(0.,.2,k);
    return;
  }
  // Everything built or laid: houses, walls, lamps, rocks, cars. Its splats settle out of
  // the air, each from its own place above; a house rises storey by storey.
  // (The height counts less and less, so that the top of a tower has settled in time too.)
  float a=age-(batchKind==5?.16+.06*h1+.385*(1.-exp(-max(0.,p.z)/11.)):.2+.3*h1);
  float k=smoothstep(0.,.5,a),left=(1.-k)*(1.-k);
  p.xyz+=vec3((h2-.5)*1.4,(h3-.5)*1.4,1.5+3.*h2)*left*(1.+.012*d);
  // The fine splats come first, as dust; the large ones under them clear only near their
  // place: a large splat in flight would be a blob.
  float big=smoothstep(.07,.3,max(s.x,max(s.y,s.z)));
  s.xyz*=mix(.14,1.,k*k);p.w*=smoothstep(.72*big,.3+.7*big,k);
}`;
