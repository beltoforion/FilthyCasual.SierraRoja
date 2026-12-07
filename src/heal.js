// "Reset Environment" as a healing wave. The button no longer makes every change
// to the world vanish at once: a wave runs out from the car, and as its front
// passes, the rubble of fallen buildings flies back up, craters close, plants
// stand up again, ruts fill and pushed-away snow returns. A glowing seam marks
// the front.
//
// Nothing is added to the world and nothing is rewritten while the wave runs:
// the maps of the damage (tracks.js, meteor.js) stay as they were on the GPU,
// and every splat scales what it reads from them by the time since the front
// passed its place: one centre and one clock for the whole world. The cost per
// frame is the same wherever the wave is and however much it heals.
//
// What is damaged while the wave runs is new damage and stays: the tracks keep
// the old tiles apart from the new ones, and the impact map marks every cell
// written since the wave began. The store of the browser is emptied the moment
// the button is pressed (world-memory.js), so a reload during the wave finds a
// healed world with only the new damage. When the front has passed everything,
// the old damage is dropped from the maps for good.
//
// The front starts slowly, so the wave is seen leaving the car, and speeds up:
// about 95 m after three seconds, 250 m after five, 850 m after eight and the
// far end of the map after thirteen.
export const healPace=2.7,healScale=46.5;
// How far the front has run after t seconds, and when it reaches a place d metres out.
export const healRadius=t=>healScale*(Math.exp(Math.max(0,t)/healPace)-1);
export const healArrival=d=>healPace*Math.log(1+d/healScale);
// Seconds after the front until the ground is whole again, plants and trees
// stand, buildings are rebuilt and tyre tracks are gone; plants start up to
// `delay` late, each at its own moment; after `settle` nothing moves any more.
export const healTimes={ground:1.2,stand:.9,build:2,tracks:.9,delay:.35,settle:2.2};
const smoothstep=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
// What is left of old damage `age` seconds after the front, healing in `seconds`.
export const healKeep=(age,seconds)=>1-smoothstep(0,seconds,age);

// The wave. targets: the maps it heals, each with beginHeal(wave) and endHeal();
// reach(x,y): how far the furthest place of the world lies from there.
export function makeHealWave(targets=[],reach=()=>6000){
  const wave={active:false,x:0,y:0,time:-1,duration:0,count:0,
    // Seconds since the front passed (x,y); negative ahead of it.
    age:(x,y)=>wave.time-healArrival(Math.hypot(x-wave.x,y-wave.y)),
    get radius(){return wave.active?healRadius(wave.time):0},
    // Starts the wave at (x,y). A wave still running is finished first: what it
    // had not reached is healed at once.
    start(x,y){
      if(wave.active)wave.finish();
      Object.assign(wave,{active:true,x,y,time:0,count:wave.count+1});
      wave.duration=healArrival(reach(x,y))+healTimes.delay+healTimes.settle+.1;
      for(const t of targets)t.beginHeal(wave);
    },
    // Sets the wave's clock; past its end, the old damage is dropped. Returns whether it still runs.
    set(time){
      if(!wave.active)return false;
      wave.time=Math.max(0,time);
      if(wave.time>=wave.duration)wave.finish();
      return wave.active;
    },
    step:dt=>wave.set(wave.time+dt),
    finish(){
      if(!wave.active)return;
      wave.active=false;wave.time=-1;
      for(const t of targets)t.endHeal();
    },
    // For the shader: centre and clock (below 0: no wave).
    get uniform(){return [wave.x,wave.y,wave.active?wave.time:-1]}
  };
  return wave;
}

// GLSL: the age of the wave at a place, what is left of old damage, the swing
// of plants past upright, and the light of the seam.
export const healShader=`
// Centre of the healing wave and seconds since it started (below 0: none).
uniform vec3 healWave;
// Seconds since the front passed a place (negative ahead of it).
float healAge(vec2 xy){return healWave.z-${healPace.toFixed(3)}*log(1.+distance(xy,healWave.xy)/${healScale.toFixed(3)});}
// What is left of old damage, healing in the given seconds.
float healKeep(float age,float seconds){return 1.-smoothstep(0.,seconds,age);}
// A plant that comes back up swings past upright and settles (in shares of its bend).
float healSwing(float age){
  float t=age-${(.8*healTimes.stand).toFixed(2)};
  return t<=0.?0.:-exp(-2.4*t)*sin(7.5*t)*(1.-smoothstep(.9,${(healTimes.settle-.8*healTimes.stand-.05).toFixed(2)},t));
}
// What heals glows for a moment after the front has passed and cools.
float healHeat(float age){return age<=0.?0.:exp(-3.2*age)*smoothstep(0.,.08,age)*(1.-smoothstep(1.2,1.9,age));}
// How strongly the current splat glows as it heals (set where the maps are read).
float healHot=0.;
// The seam at the front: a white-hot core fading to orange on either side, with a
// short ragged tail of embers behind it. Its core is a quarter of a metre wide
// where the wave starts and grows with the distance from there (3 m at 250 m),
// so it shows as a fine line near the car and still as a line far away.
vec3 healSeam(vec3 world){
  if(healWave.z<0.)return vec3(0);
  float d=distance(world.xy,healWave.xy),width=.12+.006*d;
  // Metres behind the front, in widths of the core.
  float u=(healWave.z-${healPace.toFixed(3)}*log(1.+d/${healScale.toFixed(3)}))*(${healScale.toFixed(3)}+d)/(${healPace.toFixed(3)}*width);
  u+=.7*sin(world.x*2.3+1.7*sin(world.y*1.9))*sin(world.y*2.1+world.z*3.1);
  float m=u<0.?-3.*u:u;
  if(m>24.)return vec3(0);
  // It starts at the car as a small ring and is fully lit after half a second.
  float lit=smoothstep(0.,.5,healWave.z);
  vec3 seam=mix(vec3(1.,.949,.8),vec3(1.,.416,.102),smoothstep(1.,4.,m))
    *mix(1.5,.35,smoothstep(.8,3.5,m))*(1.-smoothstep(4.,9.,m));
  float ember=fract(sin(dot(floor(world.xy*3.),vec2(12.9898,78.233)))*43758.5453);
  if(u>0.&&ember<.12)seam+=vec3(1.,.55,.2)*.4*(1.-smoothstep(5.,24.,u));
  return lit*seam;
}`;
