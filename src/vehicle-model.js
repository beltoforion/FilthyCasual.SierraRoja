// A standalone car model: a rigid body on four individually sprung wheels.
//
// The model knows nothing about the game world. The caller supplies
//   terrain = {height(x,y) -> ground height in metres, dirt: 0 (asphalt) .. 1 (loose ground)}
//   input   = {gas, brake, hand: booleans, steer: -1 (left) .. 1 (right)}
// and reads the pose back from the car: x, y, z, angle (0 = +Y, clockwise),
// pitch (nose up), roll (right side up), frame, speed, wheels {steering, rotation, travel,
// slip (sideways speed of each tyre, m/s), spin (how much faster each tyre turns than it rolls, m/s)}.
//
// Body coordinates in metres: +X right, +Y forward, +Z upward. Pairs like
// [asphalt, dirt] are blended by terrain.dirt.
import {wheelLayout,wheelRadius,wheelbase} from './wheels.js';

const gravity=9.81;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const mix=([a,b],t)=>a+(b-a)*t;
const approach=(value,target,step)=>value+clamp(target-value,-step,step);
const smoothstep=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};

export const defaultCar={
  mass:1100,yawInertia:1250,pitchInertia:1500,rollInertia:450,cgHeight:.46,
  wheels:wheelLayout.map(({pivot:[x,y],steers})=>({x,y,steers})),
  wheelRadius,wheelbase,
  // Suspension, per wheel: the body rests `ride` above the contact points.
  height:1.5,ride:.015,spring:30000,damper:2900,bump:.085,bumpSpring:160000,droop:.11,antiRoll:60000,
  // In the air the body turns back towards the ground below (per s² and per s),
  // and it never leans further from the ground than this (radians).
  airRight:16,airDamp:5.5,rollReach:.28,pitchReach:.33,airGravity:1.9,
  // How far ground between the wheels may rise above the contact plane before it carries the belly.
  clearance:.15,
  // Tyres: peak friction, rear bias for stability, share of rear grip left under the handbrake.
  grip:[2.1,1.55],rearGrip:1.07,slideGrip:.62,tyreStiffness:9.5,tyreShape:1.35,
  // A tyre that has just come down grips with at most landingGrip times its share of the
  // weight, and only after `bite` seconds on the ground with all the load on it: the blow
  // of a landing presses the springs far harder, but it does not wrench the car round.
  landingGrip:2,bite:.2,
  // Aerodynamic load per unit mass and (m/s)^2: more grip at speed.
  downforce:.0055,
  // Drive and resistance per unit mass.
  power:[11.0,8.2],powerSpeed:[94,85],rolling:[.68,1.55],drag:[.00103,.00160],
  driveRear:.70,brake:[15,9.5],
  // All four wheels are driven. Pulling away under full throttle they spin up by
  // this much surface speed (m/s), fading out as the car reaches launchFade (m/s).
  launchSpin:[4.6,10.5],launchFade:[7.5,15],
  // Handbrake: the front brakes help when driving straight and let go in a turn.
  handFront:[.75,.25],
  reverseSpeed:7.5,reversePower:4.3,reverseDelay:.28,
  // Steering: wheel lock, how fast the keyboard input and the wheels move, tightest turn.
  steerLock:.60,steerIn:7.5,steerOut:11,wheelRate:3.4,turnCircle:3.9,
  // Driver aid: the target yaw rate uses `share` of the available grip; the
  // front wheels steer towards it (feedback) and a yaw moment supports them.
  assistShare:.93,assistBraking:.72,assistFeedback:.34,assistYaw:6,
  agility:[1.6,1.6],assistSlide:[.22,.36],assistCatch:30,assistCounter:3,handTurn:1.25,handSlide:.38,
};

export function newCar(spec=defaultCar){
  const n=spec.wheels.length;
  return {spec,x:0,y:0,z:spec.ride,angle:0,vx:0,vy:0,vz:0,yawRate:0,
    pitch:0,roll:0,pitchRate:0,rollRate:0,steer:0,steerAngle:0,speed:0,groundSpeed:0,
    reverseDelay:0,brakeLights:false,airborne:false,
    frame:[1,0,0,0,1,0,0,0,1],ground:new Float64Array(n),load:new Float64Array(n),bite:new Float64Array(n).fill(1),
    wheels:{steering:new Float64Array(n),rotation:new Float64Array(n),travel:new Float64Array(n),
      slip:new Float64Array(n),spin:new Float64Array(n)}};
}

// Column-major body axes (right, forward, up) in world coordinates.
export function bodyAxes(heading,pitch,roll){
  const c=Math.cos(heading),s=Math.sin(heading),p=Math.cos(pitch),q=Math.sin(pitch);
  const u=Math.cos(roll),v=Math.sin(roll);
  return [c*u-s*q*v,-s*u-c*q*v,p*v,s*p,c*p,q,-c*v-s*q*u,s*v-c*q*u,p*u];
}

// The vertical speed of the ground under a point moving at (vx, vy) over it: the slope of the
// terrain along that way (a central difference over slopeReach metres) times the speed.
const slopeReach=.05;
function groundRise(terrain,x,y,vx,vy){
  const speed=Math.hypot(vx,vy);
  if(speed<1e-6)return 0;
  const ux=vx/speed*slopeReach,uy=vy/speed*slopeReach;
  return (terrain.height(x+ux,y+uy)-terrain.height(x-ux,y-uy))/(2*slopeReach)*speed;
}
function contacts(car,terrain){
  const s=Math.sin(car.angle),c=Math.cos(car.angle),{wheels}=car.spec;
  for(let i=0;i<wheels.length;i++){
    const {x,y}=wheels[i];
    car.ground[i]=terrain.height(car.x+c*x+s*y,car.y-s*x+c*y);
  }
  return car.ground;
}

// Puts the car at rest onto the ground at spawn = {x,y,angle}.
export function placeCar(car,spawn,terrain){
  const {spec}=car,{wheels}=spec;
  Object.assign(car,{x:spawn.x,y:spawn.y,angle:spawn.angle,vx:0,vy:0,vz:0,yawRate:0,pitchRate:0,rollRate:0,
    steer:0,steerAngle:0,speed:0,groundSpeed:0,reverseDelay:0,brakeLights:false,airborne:false});
  const g=contacts(car,terrain);
  // Least-squares plane through the four contact points.
  let mean=0,sy=0,sx=0,yy=0,xx=0;
  for(let i=0;i<wheels.length;i++)mean+=g[i]/wheels.length;
  const cy=wheels.reduce((n,w)=>n+w.y,0)/wheels.length;
  for(let i=0;i<wheels.length;i++){
    const {x,y}=wheels[i];
    sy+=(g[i]-mean)*(y-cy);yy+=(y-cy)*(y-cy);sx+=(g[i]-mean)*x;xx+=x*x;
  }
  car.pitch=Math.atan(sy/yy);car.roll=Math.atan(sx/xx);
  car.z=mean-cy*Math.sin(car.pitch)+spec.ride;
  car.wheels.steering.fill(0);car.wheels.rotation.fill(0);car.wheels.travel.fill(0);car.load.fill(0);car.bite.fill(1);
  car.frame=bodyAxes(car.angle,car.pitch,car.roll);
  return car;
}

function substep(car,control,terrain,h){
  const {spec}=car,{wheels,mass}=spec,n=wheels.length,dirt=terrain.dirt;
  const s=Math.sin(car.angle),c=Math.cos(car.angle);
  const vf=car.vx*s+car.vy*c,vr=car.vx*c-car.vy*s,r=car.yawRate;
  const sp=Math.sin(car.pitch),cp=Math.cos(car.pitch),sr=Math.sin(car.roll),cr=Math.cos(car.roll);
  const speed2=car.vx*car.vx+car.vy*car.vy;
  const front=Math.max(...wheels.map(w=>w.y)),rear=Math.min(...wheels.map(w=>w.y)),length=front-rear;

  // Springs: every wheel follows its own piece of ground.
  let lift=0,pitchMoment=0,rollMoment=0,grounded=0;
  let gFront=0,gRear=0,gLeft=0,gRight=0;
  for(let i=0;i<n;i++){
    const {x,y}=wheels[i],px=car.x+c*x+s*y,py=car.y-s*x+c*y;
    const g=terrain.height(px,py);
    car.ground[i]=g;
    const weight=mass*gravity*(y>0?-rear:front)/length/2;
    const u=g+spec.ride-(car.z+y*sp+x*cp*sr);
    // How fast the ground under the wheel rises: its slope along the wheel's way times its
    // speed over the ground (a jump of the height function between two steps is no speed).
    const rate=groundRise(terrain,px,py,car.vx+r*(c*y-s*x),car.vy-r*(c*x+s*y))-(car.vz+y*cp*car.pitchRate+x*cp*cr*car.rollRate);
    let force=weight+spec.spring*u+spec.damper*rate;
    if(u>spec.bump)force+=spec.bumpSpring*(u-spec.bump);
    force=clamp(force,0,9*weight);
    if(u<-spec.droop)force=0;
    car.load[i]=force;
    car.wheels.travel[i]=clamp(u,-spec.droop,spec.bump+.03);
    lift+=force;pitchMoment+=force*y;rollMoment+=force*x;
    if(force>0)grounded++;
    car.bite[i]=force>0?Math.min(1,car.bite[i]+h/spec.bite):0;
    if(y>0)gFront+=g/2;else gRear+=g/2;
    if(x>0)gRight+=g/2;else gLeft+=g/2;
  }
  const hold=grounded/n;
  car.airborne=grounded===0;

  // Steering: the keyboard asks for a yaw rate, the front wheels steer towards it.
  const mu=mix(spec.grip,dirt),aero=spec.downforce*speed2;
  const lateralLimit=mu*(gravity+aero)*spec.assistShare*(control.brake>0?spec.assistBraking:1);
  // The car may turn in faster than its tyres can bend the course: at speed the
  // nose swings into the corner and the tail steps out by the allowed slide.
  const yawLimit=Math.min(Math.abs(vf)/spec.turnCircle,Math.max(lateralLimit/Math.max(Math.abs(vf),.5),mix(spec.agility,dirt)));
  const yawGoal=car.steer*yawLimit*(control.hand?spec.handTurn:1);
  const aided=vf>0?smoothstep(2,7,Math.hypot(vf,vr)):0;
  // The aid turns the car in, but stops pushing once the tail slides further
  // than allowed and then steers and yaws against the slide.
  const slide=vf>0?Math.atan2(vr,Math.max(vf,3)):0,allowed=control.hand?spec.handSlide:mix(spec.assistSlide,dirt);
  const excess=Math.sign(slide)*Math.max(0,Math.abs(slide)-allowed);
  const push=spec.assistYaw*(yawGoal-r);
  const fade=push*slide<0?1-smoothstep(.6*allowed,1.6*allowed,Math.abs(slide)):1;
  const yawAid=(push*fade+spec.assistCatch*excess)*aided*hold;
  const direct=car.steer*spec.steerLock*(vf<-.3?.75:1);
  const feedForward=1.5*Math.atan(spec.wheelbase*yawGoal/Math.max(vf,1));
  const assisted=clamp((feedForward+spec.assistFeedback*(yawGoal-r))*fade+spec.assistCounter*excess,-spec.steerLock,spec.steerLock);
  car.steerAngle=approach(car.steerAngle,direct+(assisted-direct)*aided,spec.wheelRate*h);
  const curvature=Math.tan(car.steerAngle)/spec.wheelbase;

  // Tyres.
  let forward=0,sideways=0,torque=0;
  const quarter=mass/n/h;
  for(let i=0;i<n;i++){
    const {x,y,steers}=wheels[i];
    const angle=steers?Math.atan2(spec.wheelbase*curvature,1-x*curvature):0;
    car.wheels.steering[i]=angle;
    const sd=Math.sin(angle),cd=Math.cos(angle);
    const wf=vf-r*x,wr=vr+r*y;
    const along=wr*sd+wf*cd,across=wr*cd-wf*sd;
    const locked=control.hand&&!steers;
    if(!locked)car.wheels.rotation[i]=(car.wheels.rotation[i]+(along+car.wheels.spin[i])*h/spec.wheelRadius)%(2*Math.PI);
    car.wheels.slip[i]=car.load[i]>0?Math.abs(across):0;
    if(!(car.load[i]>0))continue;
    // A pulled handbrake leaves the rear tyres a fraction of their grip.
    const carried=Math.min(car.load[i],mix([spec.landingGrip,9],car.bite[i])*mass*gravity*(y>0?-rear:front)/length/2);
    const limit=mu*(steers?1:spec.rearGrip)*(locked?spec.slideGrip:1)*(carried+mass*aero/n);
    const slipAngle=Math.atan2(across,Math.max(Math.abs(along),2));
    let fy=-limit*Math.sin(spec.tyreShape*Math.atan(spec.tyreStiffness*slipAngle));
    fy=clamp(fy,-quarter*Math.abs(across),quarter*Math.abs(across));
    // Brakes share the work by wheel load, so every tyre keeps the same reserve.
    const braking=locked?.5*limit:mass*(control.brake+(control.hand?control.handBrake:0))*car.load[i]/lift;
    let fx=locked?0:mass*control.drive*(steers?1-spec.driveRear:spec.driveRear)/2;
    if(braking>0)fx-=Math.sign(along)*Math.min(braking,quarter*Math.abs(along));
    // A cornering tyre keeps most of its grip for the turn.
    const room=Math.sqrt(Math.max(0,limit*limit-.64*fy*fy));
    fx=clamp(fx,-room,room);
    const total=Math.hypot(fx,fy);
    if(total>limit){fx*=limit/total;fy*=limit/total}
    const f=fx*cd-fy*sd,side=fx*sd+fy*cd;
    forward+=f;sideways+=side;torque+=y*side-x*f;
  }

  // The plane of motion.
  let af=forward/mass,ar=sideways/mass;
  const along=(gFront-gRear)/length,across=(gRight-gLeft)/(2*Math.abs(wheels[0].x));
  // The ground pushes along its own normal, not straight up: whatever the springs
  // carry beyond the car's weight also pushes it back out of a bank.
  const shove=Math.max(0,lift/mass-gravity);
  // Road camber and gentle rises leave the line alone; banks do not.
  const pushF=-shove*clamp(along,-1.2,1.2)*smoothstep(.12,.30,Math.abs(along));
  const pushR=-shove*clamp(across,-1.2,1.2)*smoothstep(.12,.30,Math.abs(across));
  if(control.moving){
    af-=gravity*along*hold;
    // A gentle camber does not pull the car aside; a hillside does.
    ar-=gravity*across*hold*smoothstep(.08,.25,Math.abs(across));
  }
  car.vx+=(af*s+ar*c)*h;car.vy+=(af*c-ar*s)*h;
  // That push turns the car out of a bank and slows it, but it never speeds it up:
  // a hard landing on a downslope does not throw the car on.
  const before=Math.hypot(car.vx,car.vy);
  car.vx+=(pushF*s+pushR*c)*h;car.vy+=(pushF*c-pushR*s)*h;
  const after=Math.hypot(car.vx,car.vy);
  if(after>before){car.vx*=before/after;car.vy*=before/after}
  const v=Math.hypot(car.vx,car.vy);
  if(v>0){
    const loss=Math.min(v,(mix(spec.rolling,dirt)*hold+mix(spec.drag,dirt)*v*v)*h);
    car.vx*=1-loss/v;car.vy*=1-loss/v;
  }
  car.yawRate+=(torque/spec.yawInertia+yawAid)*h;
  if(control.park&&grounded===n&&Math.hypot(car.vx,car.vy)<.25){car.vx=0;car.vy=0;car.yawRate=0}

  // Heave, pitch and roll of the body on its springs.
  // In the air the car falls faster than it would: jumps stay short and low.
  car.vz+=(lift/mass-gravity*(1+(spec.airGravity-1)*(1-hold)))*h;
  // Tyre forces act below the centre of gravity and lean the body, but never
  // by more than the springs can hold: this car does not tip over.
  const half=Math.abs(wheels[0].x),stay=.8*lift;
  const dive=clamp(spec.cgHeight*forward,-stay*front,-stay*rear);
  const lean=clamp(spec.cgHeight*sideways,-stay*half,stay*half);
  // The lie of the ground under the wheels, as far as a car can follow it.
  const camber=clamp(Math.atan((gRight-gLeft)/(2*half)),-.6,.6),slope=clamp(Math.atan((gFront-gRear)/length),-.75,.75);
  car.pitchRate+=(pitchMoment+dive)/spec.pitchInertia*h;
  car.rollRate+=(rollMoment+lean-spec.antiRoll*hold*(car.roll-camber))/spec.rollInertia*h;
  // Wheels in the air cannot hold the body: it turns back towards the ground
  // below, so the car lands on its wheels instead of its side or roof.
  const free=1-hold;
  car.rollRate+=free*(spec.airRight*(camber-car.roll)-spec.airDamp*car.rollRate)*h;
  car.pitchRate+=free*(spec.airRight*(slope-car.pitch)-spec.airDamp*car.pitchRate)*h;

  car.x+=car.vx*h;car.y+=car.vy*h;car.angle+=car.yawRate*h;
  car.z+=car.vz*h;car.pitch+=car.pitchRate*h;car.roll+=car.rollRate*h;
  // The body stays within reach of its suspension.
  const roll=clamp(car.roll,camber-spec.rollReach,camber+spec.rollReach);
  if(roll!==car.roll){if((car.roll-roll)*car.rollRate>0)car.rollRate*=-.2;car.roll=roll}
  const pitch=clamp(car.pitch,slope-spec.pitchReach,slope+spec.pitchReach);
  if(pitch!==car.pitch){if((car.pitch-pitch)*car.pitchRate>0)car.pitchRate*=-.2;car.pitch=pitch}
  // The belly rests on ground that rises between the wheels.
  const floor=Math.max(Math.min(...car.ground)-.30,terrain.height(car.x,car.y)-spec.clearance);
  if(car.z<floor){
    // On a downslope the ground sinks away under a car moving down it (m/s): the body
    // stops falling faster than that, but it is not thrown off the slope either.
    const fx=clamp(along,-1.2,1.2),fy=clamp(across,-1.2,1.2);
    const sink=Math.min(0,fx*(car.vx*s+car.vy*c)+fy*(car.vx*c-car.vy*s));
    // Ground that lifts the body takes the matching share of its speed: a face that
    // rises ahead brakes the car. The blow only takes speed, it never adds any, so a
    // belly landing on a downslope does not turn the fall into a shove forwards.
    const kick=Math.max(0,sink-car.vz),pace=Math.hypot(car.vx,car.vy);
    if(pace>0){
      const brake=clamp(-kick*((fx*s+fy*c)*car.vx+(fx*c-fy*s)*car.vy)/pace,-pace,0);
      car.vx+=brake*car.vx/pace;car.vy+=brake*car.vy/pace;
    }
    car.z=floor;car.vz=Math.max(sink,car.vz);
  }
}

// Advances the car by dt seconds (integrated at 240 Hz or finer).
export function stepCar(car,input,terrain,dt){
  const {spec}=car,dirt=terrain.dirt;
  const speed=car.speed,abs=Math.abs(speed);
  const opposing=(input.brake&&speed>.05)||(input.gas&&speed<-.05);
  const both=Boolean(input.brake&&input.gas);
  car.brakeLights=Boolean(opposing||both||input.hand||(input.brake&&car.reverseDelay>0));
  const control={drive:0,brake:0,hand:Boolean(input.hand),handBrake:0,moving:false,park:false};
  if(opposing||both){
    control.brake=mix(spec.brake,dirt);
    if(input.brake)car.reverseDelay=spec.reverseDelay;
  }else if(input.gas){
    control.drive=mix(spec.power,dirt)*clamp(1-abs/mix(spec.powerSpeed,dirt),.20,1);
    car.reverseDelay=0;
  }else if(input.brake){
    if(car.reverseDelay<=0&&speed>-spec.reverseSpeed)control.drive=-spec.reversePower;
    car.reverseDelay=Math.max(0,car.reverseDelay-dt);
  }else car.reverseDelay=0;
  const reversing=Boolean(input.brake)&&!opposing&&!both&&car.reverseDelay<=0;
  control.moving=abs>.12||Boolean(input.gas)||reversing;
  control.park=!input.gas&&!reversing;
  const steer=clamp(input.steer||0,-1,1);
  car.steer=approach(car.steer,steer,(steer===0?spec.steerOut:spec.steerIn)*dt);
  control.handBrake=mix(spec.handFront,Math.abs(car.steer))*mix(spec.brake,dirt);

  // Wheel spin when pulling away: the tyres turn faster than the car rolls. It only
  // turns the wheels and throws dirt; the drive force itself is unchanged.
  const launching=Boolean(input.gas)&&!opposing&&!both;
  const spinGoal=launching?mix(spec.launchSpin,dirt)*clamp(1-abs/mix(spec.launchFade,dirt),0,1):0;
  for(let i=0;i<spec.wheels.length;i++){
    const locked=control.hand&&!spec.wheels[i].steers;
    const goal=locked||!(car.load[i]>0)&&!launching?0:spinGoal*(spec.wheels[i].steers?1-spec.driveRear+.45:1);
    car.wheels.spin[i]=approach(car.wheels.spin[i],goal,(goal>car.wheels.spin[i]?16:7)*dt);
  }
  const steps=Math.max(1,Math.round(dt*240)),h=dt/steps;
  for(let k=0;k<steps;k++)substep(car,control,terrain,h);

  car.speed=car.vx*Math.sin(car.angle)+car.vy*Math.cos(car.angle)+0;
  car.groundSpeed=Math.hypot(car.vx,car.vy);
  car.frame=bodyAxes(car.angle,car.pitch,car.roll);
  return car;
}
