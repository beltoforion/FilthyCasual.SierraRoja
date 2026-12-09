// The player's vehicle as an aeroplane: an arcade flight model that keeps what makes flying
// feel like flying. The plane is a point mass with an attitude: lift, drag, thrust and
// weight move it; bank tilts the lift and turns it, the angle of attack sets the lift and
// stalls it, speed is traded for height and back. On the ground it rolls on its main
// wheels, the tail comes up with speed, and it leaves the ground when the wing carries it.
//
// The caller (physics.js) supplies the route (surface, obstacles, wind) and
//   input = {gas, brake, hand, steer} as for the car, plus {power: -1..1} (throttle keys);
// on the ground gas and brake are the throttle and the wheel brakes, in the air they push
// the nose down and pull it up (flipped with v.invertPitch), steer banks, hand sets flaps.
// The pose is read back as for the car: x, y, z, angle, pitch, roll, frame, speed, wheels;
// and airborne, agl (metres above the ground), airspeed, climb, throttle, stall (0..1),
// bank, alpha, flaps, and what the moving parts show (plane.js).
//
// The plane's form is drawn in the car's frame as it stands on its three wheels
// (plane-form.js): the model's own frame is the datum (thrust line level), and the car's
// frame follows from it by the ground angle planeLines.rest.
import {planeLines} from './plane-form.js';
import {bodyAxes,defaultCar} from './vehicle-model.js';
import {wheelRadius} from './wheels.js';
import {shoreline} from './regions.js';
import {tornadoWind,tornadoSite} from './supercell.js';
import {rainWind,snowWind} from './weather.js';
import {greatBridge} from './bridges.js';
import {bridgePlan} from './suspension-bridge.js';

const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
const deg=Math.PI/180,gravity=9.81,air=1.225;

export const planeSpec=Object.freeze({
  mass:760,wing:16.2,span:planeLines.span,
  // Lift: at zero angle of attack, per radian, the stall angle; flaps add lift and drag.
  lift0:.32,liftSlope:4.9,stall:15.5*deg,flapLift:.46,flapStall:-1.5*deg,
  // Drag: parasite, of the flaps, of a sideslip (per rad²); induced drag by aspect ratio and efficiency.
  drag0:.036,flapDrag:.03,slipDrag:.9,efficiency:.8,
  // Engine and propeller: static thrust (N) and the power the propeller turns into thrust (W).
  thrust:2300,power:130000,throttleRate:.75,
  // Controls: roll rate (rad/s), how fast the angle of attack follows (1/s), the hardest pull and push (rad).
  rollRate:1.55,rollIn:7,pitchIn:4.2,pull:11*deg,push:9*deg,bankLimit:60*deg,bankLimitFree:80*deg,steepest:38*deg,
  // The assist (auto-level): how fast the path returns to level and the wings come back (1/s).
  levelPath:1.1,levelBank:1.9,minSpeed:1.14,
  // With the assist: the path of the climb-out under power and the heights (m) between which it levels off;
  // the speed it glides at when the engine does not carry it (share of the stall speed); the bank
  // it uses to hold its line over the ground against the wind (rad).
  climbOut:.17,climbTo:[45,70],approach:1.3,lineBank:12*deg,
  // Undercarriage: static deflection of the main gear (m), damping ratio, friction.
  sag:.04,damping:.6,rolling:.035,rollingLoose:.07,brake:.42,sideGrip:.95,
  // Ground handling: tightest taxi turn (m), tail-up speeds (m/s), rotation with the assist (share of stall speed).
  taxiTurn:6.5,tailUp:[7,13],rotate:1.1,
  // Landing: sink rate (m/s) a touchdown takes smoothly / at most, slope of the ground (rad),
  // bank against the ground and drift (rad) it survives.
  sink:[2.6,5.5],slope:15*deg,wingStrike:24*deg,drift:16*deg,nose:-11*deg,
  // The air: ceiling (m above the ground or water below, which the plane follows slowly, so a
  // cliff's edge does not cut the engine) and the band below it in which the engine runs out of
  // breath. Set where the world still looks right from above (README, Fliegen).
  ceiling:280,ceilingBand:70,
  // The world's edges: from the first number on a wind turns the plane back, past the second it is fetched.
  west:[-3700,-4300],east:[1500,2300],south:[-2300,-2900],north:[3200,3800],
  // Seconds a crashed plane tumbles before it stands on the road again as the car.
  tumble:1.5,
});
const S=planeSpec,aspect=S.span*S.span/S.wing,induced=1/(Math.PI*aspect*S.efficiency);
// Stall speed (m/s) with the flaps at `flaps` (0 to 1).
export const stallSpeed=(flaps=0)=>Math.sqrt(2*S.mass*gravity/(air*S.wing*liftAt(S.stall+S.flapStall*flaps,flaps)));
// Lift coefficient at an angle of attack: linear up to the stall, then it breaks down.
export function liftAt(alpha,flaps=0){
  const stall=S.stall+S.flapStall*flaps,base=S.lift0+S.flapLift*flaps;
  if(alpha<=stall)return Math.max(-.6,base+S.liftSlope*alpha);
  const peak=base+S.liftSlope*stall;
  return peak*(1-.42*smooth(0,9*deg,alpha-stall));
}
// The plane's place in the car's frame: centre of gravity and the height of the main wheels' feet below it.
const cg=planeLines.cg,rest=planeLines.rest,cosR=Math.cos(rest),sinR=Math.sin(rest);
// Datum coordinates of the centre of gravity relative to the main wheels' contact line, and of the tail wheel's foot.
const cgAhead=(cg[1]-planeLines.hubs[0][1])*cosR+cg[2]*sinR,cgUp=-(cg[1]-planeLines.hubs[0][1])*sinR+cg[2]*cosR;
const tailBack=(planeLines.hubs[0][1]-planeLines.tailWheel[1])*cosR,tailArm=tailBack+cgAhead;
// The spec the game's wheel dust and tracks read: the main wheels and (twice) the tail wheel.
export const planeCarSpec=Object.freeze({...defaultCar,wheels:[{x:planeLines.hubs[0][0],y:planeLines.hubs[0][1]},{x:planeLines.hubs[1][0],y:planeLines.hubs[1][1]},
  {x:0,y:planeLines.tailWheel[1]},{x:0,y:planeLines.tailWheel[1]}],footprint:[2.4,1.3]});
// Height of the centre of gravity over the main wheels' feet at a pitch attitude of the datum.
const drop=attitude=>cgAhead*Math.sin(attitude)+cgUp*Math.cos(attitude);

// The ground the plane meets: the land with its craters and, for wheels that are up on them,
// the decks of bridges and landings (route.decks); below a deck it is the land or water under it.
// One function per route, made once; deckFrom is the height the wheels are asked for.
let groundRoute=null,groundFn=null,deckFrom=0;
function groundOf(route,wheels=1e6){
  deckFrom=wheels;
  if(route!==groundRoute){
    groundRoute=route;
    // The lava of the volcano lies on the land (eruption.js): the plane rolls and lands on it.
    const crust=route.impacts?(x,y)=>route.surface(x,y)+route.impacts.height(x,y):route.surface,decks=route.decks;
    const land=(x,y)=>crust(x,y)+(route.lava?.map.active?route.lava.height(x,y):0);
    groundFn=decks?(x,y)=>decks.ground(x,y,land(x,y),deckFrom):land;
  }
  return groundFn;
}
// Smooth noise in time for gusts: a few sines that never repeat within a flight.
const gust=(t,k)=>Math.sin(t*1.31+k*2.1)*.5+Math.sin(t*.73+k*5.3)*.3+Math.sin(t*2.9+k*.7)*.2;

// The wind at a place (m/s, world): the weather's own, gusts, and near the tornado its
// whirl and updraught. `out` is filled and returned: [x, y, z, roughness 0..1].
export function planeWind(route,x,y,z,time,out=[0,0,0,0]){
  const weather=route.weather??'day';
  const base=weather==='storm'?rainWind:weather==='snow'?snowWind:[2.4,.9];
  let rough=weather==='storm'?.55:weather==='snow'?.25:.1;
  out[0]=base[0];out[1]=base[1];out[2]=0;
  if(route.supercell){
    const foot=route.stormFoot??tornadoSite,dx=x-foot.x,dy=y-foot.y,d=Math.hypot(dx,dy);
    // Under the storm the air is rough for a kilometre round; at the funnel it whirls and lifts.
    rough=Math.max(rough,.85*smooth(1400,300,d));
    const whirl=smooth(260,40,d)*smooth(700,250,z-(foot.z??0));
    if(whirl>0&&d>1){out[0]+=-dy/d*34*whirl-dx/d*9*whirl;out[1]+=dx/d*34*whirl-dy/d*9*whirl;out[2]+=14*whirl;rough=Math.max(rough,whirl)}
    const push=tornadoWind(x,y,route.stormFoot??undefined);
    out[0]+=push[0]*2;out[1]+=push[1]*2;
  }
  const g=.5+8*rough;
  out[0]+=g*gust(time,1+x*.002);out[1]+=g*gust(time,2+y*.002);out[2]+=.6*g*gust(time*1.3,3);
  out[3]=rough;
  return out;
}

// Fresh flight state on a vehicle (physics.js calls it in resetVehicle).
export function newPlaneState(){
  return {flying:false,agl:0,throttle:0,alpha:0,bank:0,bankRate:0,slip:0,flaps:0,airspeed:0,climb:0,stall:0,gearPress:0,
    yawRate:0,pathHold:0,pitchArmed:true,crash:0,planeTime:0,buffet:0,propAngle:0,propSpeed:0,ditched:false,edge:0,ceiling:0,
    // The ground the ceiling is measured from, and the line over the ground the assist holds: [held, x, y, dx, dy].
    floorRef:0,floorSet:false,line:new Float64Array(5),
    touchdown:null,wind:[0,0,0,0],attitude:0,invertPitch:false,autoLevel:true,warn:'',wheelSpin:0,cgx:0,cgy:0,cgz:0,slow:0,rising:false,
    // What the control surfaces show (rad): ailerons (roll to the right), elevator (nose down), rudder (nose right).
    controls:new Float32Array(3)};
}
// The plane takes over where the car stands or rolls (the form changes meanwhile, plane.js).
export function launchPlane(v,route){
  const f=v.frame;
  v.line[0]=0;
  Object.assign(v,{flying:true,airborne:false,throttle:0,alpha:rest,bank:-(v.roll??0),bankRate:0,slip:0,flaps:0,stall:0,crash:0,floorSet:false,
    pitchArmed:false,yawRate:0,attitude:rest+(v.pitch??0),ditched:false,touchdown:null,warn:'',wheelSpin:(v.speed??0)/wheelRadius,
    cgx:v.x+f[0]*cg[0]+f[3]*cg[1]+f[6]*cg[2],cgy:v.y+f[1]*cg[0]+f[4]*cg[1]+f[7]*cg[2],cgz:v.z+f[2]*cg[0]+f[5]*cg[1]+f[8]*cg[2]});
  pose(v,route);
}
// Sets the plane into the air (bench, tests): at `agl` metres above the ground at (x,y),
// heading `angle`, with bank (right wing down), climb angle and airspeed (m/s).
export function placePlane(v,route,{x,y,agl=120,angle=0,bank=0,path=0,speed=42,throttle=.6,flaps=0}){
  const ground=groundOf(route);
  v.line[0]=0;
  Object.assign(v,{flying:true,airborne:agl>.05,throttle,bank,bankRate:0,slip:0,flaps,stall:0,crash:0,pitchArmed:true,yawRate:0,floorSet:false,
    ditched:false,touchdown:null,warn:'',angle,pathHold:path,cgx:x,cgy:y,cgz:ground(x,y)+(agl>.05?cgUp:drop(rest))+agl,wheelSpin:0,airspeed:speed,
    vx:Math.sin(angle)*Math.cos(path)*speed,vy:Math.cos(angle)*Math.cos(path)*speed,vz:Math.sin(path)*speed});
  // The angle of attack that carries the plane at this speed.
  const q=.5*air*Math.max(speed,1)**2*S.wing,need=S.mass*gravity*Math.cos(path)/Math.max(.2,Math.cos(bank))/q;
  v.alpha=agl>.05?clamp((need-S.lift0-S.flapLift*flaps)/S.liftSlope,-4*deg,S.stall-1*deg):rest;
  v.attitude=agl>.05?path+v.alpha:rest;
  pose(v,route);
  return v;
}

// Where a plane that arrives by fast travel flies on (fast-travel.js, main.js): over the
// place, kept inside the world's edges; at least `agl` above the ground, the water and the
// roofs there and `clear` above them round about; heading `angle`, higher where the land
// rises ahead: `clear` above it for `look` metres, less a gentle climb (the assist holds
// its height until the land ahead warns it). Where that would take it above `most` over the
// ground or water below (under the ceiling's band), the nearest way that is free, in steps
// of 30°. At a cruising speed the throttle holds. water(x,y): the level of water there, or
// null. Returns the arguments for placePlane and the height of the floor below (z, world).
export const travelFlight=Object.freeze({agl:90,clear:45,most:175,speed:50,throttle:.5,look:700,step:50,climb:.03,edge:150});
export function arrivalFlight(route,{x,y,angle=0},water=null,T=travelFlight){
  const ground=groundOf(route),boxes=route.rainShelters;
  x=clamp(x,S.west[0]+T.edge,shoreline(clamp(y,S.south[0],S.north[0]))+S.east[0]-T.edge);
  y=clamp(y,S.south[0]+T.edge,S.north[0]-T.edge);
  // What the plane must stay above at a place: the land, water and roofs (with a wing's width).
  const floor=(px,py)=>{
    let z=ground(px,py);
    const w=water?water(px,py):null;
    if(w!=null&&w>z)z=w;
    if(boxes)for(let k=0;k<boxes.length;k++){
      const b=boxes[k];
      if(px>b[0]-8&&px<b[2]+8&&py>b[1]-8&&py<b[3]+8&&b[4]>z&&!route.impacts?.collapsed?.(px,py))z=b[4];
    }
    return z;
  };
  const under=floor(x,y),w=water?water(x,y):null,base=Math.max(ground(x,y),w??-Infinity);
  let z=under+T.agl;
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    for(const r of [25,50])z=Math.max(z,floor(x+r*Math.sin(a),y+r*Math.cos(a))+T.clear);
  }
  // The height needed to fly a way: the land ahead, less what the plane climbs meanwhile.
  const need=h=>{
    const s=Math.sin(h),c=Math.cos(h);
    let high=-Infinity;
    for(let d=T.step;d<=T.look;d+=T.step)high=Math.max(high,floor(x+d*s,y+d*c)+T.clear-T.climb*d);
    return high;
  };
  const top=base+T.most;
  let heading=angle,best=Infinity;
  for(let i=0;i<=6&&best>top;i++){
    for(const side of i===0||i===6?[1]:[1,-1]){
      const h=angle+side*i*Math.PI/6,n=need(h);
      if(n<best){best=n;heading=h}
      if(best<=top)break;
    }
  }
  z=Math.min(Math.max(z,best),top);
  heading=Math.atan2(Math.sin(heading),Math.cos(heading));
  return {x,y,angle:heading,agl:z-ground(x,y),speed:T.speed,throttle:T.throttle,floor:base};
}

// The plane's axes in the air (world, unit): A along the airflow it meets, L the lift's
// direction, N its nose, U its up, R its right wing. Filled by airAxes().
const A=new Float64Array(3),L=new Float64Array(3),N=new Float64Array(3),U=new Float64Array(3),R=new Float64Array(3);
function airAxes(v){
  const w=v.wind,ax=v.vx-w[0],ay=v.vy-w[1],az=v.vz-w[2],V=Math.hypot(ax,ay,az)||1,h=Math.hypot(ax,ay);
  A[0]=ax/V;A[1]=ay/V;A[2]=az/V;
  // Level right of the airflow, and up across it.
  const rx=h>1e-3?ay/h:Math.cos(v.angle),ry=h>1e-3?-ax/h:-Math.sin(v.angle);
  const ux=ry*A[2],uy=-rx*A[2],uz=rx*A[1]-ry*A[0];
  const cb=Math.cos(v.bank),sb=Math.sin(v.bank),ca=Math.cos(v.alpha),sa=Math.sin(v.alpha);
  L[0]=ux*cb+rx*sb;L[1]=uy*cb+ry*sb;L[2]=uz*cb;
  for(let k=0;k<3;k++){N[k]=A[k]*ca+L[k]*sa;U[k]=L[k]*ca-A[k]*sa}
  R[0]=N[1]*U[2]-N[2]*U[1];R[1]=N[2]*U[0]-N[0]*U[2];R[2]=N[0]*U[1]-N[1]*U[0];
}
// Writes the pose the renderer and the camera read, from the centre of gravity and the datum's axes.
function pose(v,route){
  const ground=groundOf(route,v.cgz-cgUp+.9),frame=v.frame;
  if(v.airborne){
    // In the air: the nose stands at the angle of attack to the airflow, in the plane of the lift,
    // and a little across it while the plane slips.
    airAxes(v);
    const cs=Math.cos(v.slip),ss=Math.sin(v.slip);
    for(let k=0;k<3;k++){const n=N[k],r=R[k];N[k]=n*cs+r*ss;R[k]=r*cs-n*ss}
    // (The heading runs on without a jump at south, as the car's does.)
    const turn=Math.atan2(N[0],N[1])-v.angle;
    v.angle+=Math.atan2(Math.sin(turn),Math.cos(turn));
    v.attitude=Math.asin(clamp(N[2],-1,1));
  }else{
    const f=bodyAxes(v.angle,v.attitude,-v.bank);
    for(let k=0;k<3;k++){R[k]=f[k];N[k]=f[3+k];U[k]=f[6+k]}
  }
  // The car's frame: the datum turned back by the ground angle about its right axis.
  for(let k=0;k<3;k++){
    frame[k]=R[k];
    frame[3+k]=N[k]*cosR-U[k]*sinR;
    frame[6+k]=N[k]*sinR+U[k]*cosR;
  }
  v.x=v.cgx-(frame[0]*cg[0]+frame[3]*cg[1]+frame[6]*cg[2]);
  v.y=v.cgy-(frame[1]*cg[0]+frame[4]*cg[1]+frame[7]*cg[2]);
  v.z=v.cgz-(frame[2]*cg[0]+frame[5]*cg[1]+frame[8]*cg[2]);
  v.pitch=Math.asin(clamp(frame[5],-1,1));
  v.roll=Math.atan2(frame[2],frame[8]);
  // Height above the ground, or above the water where there is water below.
  const sea=v.waterAt?v.waterAt(v.cgx,v.cgy):null,below=ground(v.cgx,v.cgy);
  v.agl=Math.max(0,v.cgz-drop(v.attitude)-(sea!=null&&sea>below?sea:below));
  v.groundSpeed=Math.hypot(v.vx,v.vy);
  v.speed=v.airborne?v.airspeed:v.vx*Math.sin(v.angle)+v.vy*Math.cos(v.angle);
  v.climb=v.vz;
}

// A crash: the plane tumbles for a moment, then the game puts the car back on a road.
function crash(v,why){
  if(v.crash>0)return;
  v.crash=1e-6;v.crashWhy=why;v.throttle=0;v.airborne=true;
  v.tumble=[(Math.sin(v.cgx*12.9)>0?1:-1)*(2.5+Math.abs(v.bankRate)),1.6];
}

// Advances the plane by dt seconds. Returns 'crash' once a crashed plane has come to rest,
// 'ditch' when it has come down in water, 'lost' far outside the world; else null.
export function stepPlane(v,input,route,dt,water=null){
  const ground=groundOf(route,v.cgz-cgUp+.9);
  v.waterAt=water;
  v.planeTime+=dt;
  v.spec=planeCarSpec;
  const wind=planeWind(route,v.cgx,v.cgy,v.cgz,v.planeTime,v.wind);
  // Height of the main wheels' feet over the ground below them.
  const sinH=Math.sin(v.angle),cosH=Math.cos(v.angle);
  const g0=ground(v.cgx,v.cgy),gAhead=ground(v.cgx+sinH*3,v.cgy+cosH*3),gBack=ground(v.cgx-sinH*3,v.cgy-cosH*3);
  const gRight=ground(v.cgx+cosH*2.5,v.cgy-sinH*2.5),gLeft=ground(v.cgx-cosH*2.5,v.cgy+sinH*2.5);
  const slopeAhead=Math.atan2(gAhead-gBack,6),slopeSide=Math.atan2(gLeft-gRight,5);
  if(v.crash>0){
    // Tumbling: it slides and spins to rest on the ground.
    v.crash+=dt;
    v.vz-=gravity*dt;
    v.cgx+=v.vx*dt;v.cgy+=v.vy*dt;v.cgz+=v.vz*dt;
    const floor=g0+.9;
    if(v.cgz<floor){v.cgz=floor;v.vz=Math.abs(v.vz)*.3;const drag=Math.exp(-3.2*dt);v.vx*=drag;v.vy*=drag}
    v.bank+=v.tumble[0]*dt;v.slip+=v.tumble[1]*dt;v.alpha=clamp(v.alpha-.6*dt,-.5,.5);
    v.tumble[0]*=Math.exp(-1.1*dt);v.tumble[1]*=Math.exp(-1.1*dt);
    v.airspeed=Math.hypot(v.vx,v.vy,v.vz);v.stall=1;v.gearPress=0;
    pose(v,route);
    v.load.fill(0);
    return v.crash>S.tumble?'crash':null;
  }
  const ax=v.vx-wind[0],ay=v.vy-wind[1],az=v.vz-wind[2],V=Math.max(.01,Math.hypot(ax,ay,az));
  v.airspeed=V;
  const q=.5*air*V*V*S.wing,authority=clamp(V/27,0,1)**2;
  // Throttle: its own keys anywhere; on the ground gas opens it and brake closes it.
  const onGround=!v.airborne;
  let power=input.power??0;
  if(onGround)power=clamp(power+(input.gas?1:0)-(input.brake?1:0),-1,1);
  v.throttle=clamp(v.throttle+power*S.throttleRate*dt,0,1);
  // Pitch keys: armed only once they have been let go after leaving the ground (gas held
  // for the take-off run must not push the nose down) and after touching down.
  const up=input.brake?1:0,down=input.gas?1:0;
  if(!v.airborne)v.pitchArmed=false;else if(!up&&!down)v.pitchArmed=true;
  let pitchKey=v.airborne&&v.pitchArmed?(up-down)*(v.invertPitch?-1:1):0;
  // Braking on the roll-out the stick comes back once the plane is too slow to fly: the tail settles.
  if(!v.airborne&&input.brake&&v.throttle<=0&&V>S.tailUp[0]&&V<.8*stallSpeed(v.flaps))pitchKey=1;
  let rollKey=clamp(input.steer??0,-1,1);
  v.flaps=clamp(v.flaps+(input.hand&&v.airborne?1:-1)*dt/1.4,0,1);
  // At the world's edges a wind takes hold of the wings and turns the plane back inland.
  const out=edgeWind(v);
  if(v.edge>0&&v.airborne){
    let err=Math.atan2(out[0],out[1])-v.angle;err=Math.atan2(Math.sin(err),Math.cos(err));
    rollKey=mix(rollKey,clamp(err*1.6,-1,1),clamp(v.edge/2.5,0,1)*smooth(4,30,v.agl));
  }
  const stallAngle=S.stall+S.flapStall*v.flaps,vs=stallSpeed(v.flaps);
  // Ceiling: the engine runs out of breath in the band below it. It is measured from the ground
  // or water below, which the plane's measure follows fast where it rises and slowly where it falls.
  {
    const wet=water?water(v.cgx,v.cgy):null,under=wet!=null&&wet>g0?wet:g0;
    if(!v.floorSet){v.floorRef=under;v.floorSet=true}
    else v.floorRef+=(under-v.floorRef)*Math.min(1,(under>v.floorRef?1.5:.12)*dt);
  }
  const over=v.cgz-cgUp-v.floorRef,thin=1-smooth(S.ceiling-S.ceilingBand,S.ceiling+20,over);
  v.ceiling=1-thin;
  const thrust=v.throttle*Math.min(S.thrust,S.power/V)*(.25+.75*thin);
  // The propeller turns with the engine and windmills in the airflow.
  v.propSpeed+=(55+185*v.throttle+V*.9-v.propSpeed)*Math.min(1,2.5*dt);
  v.propAngle=(v.propAngle+v.propSpeed*dt)%(2*Math.PI);
  v.rpm=v.propSpeed*60/(2*Math.PI);

  if(v.airborne){
    // --- in the air ---
    const horizontal=Math.hypot(ax,ay),path=Math.atan2(az,horizontal);
    // Roll: the keys bank; let go, the assist brings the wings back.
    const limit=v.autoLevel?S.bankLimit:S.bankLimitFree;
    let rollWant=rollKey*S.rollRate*authority;
    if(!rollKey&&v.autoLevel)rollWant=clamp(-S.levelBank*v.bank,-.9,.9)*authority;
    // With the assist and no key the plane holds the line over the ground it flew when its wings
    // came level: the wind does not carry it off the runway's line.
    const line=v.line;
    if(v.autoLevel&&!rollKey&&v.edge<=0){
      const gs=Math.hypot(v.vx,v.vy);
      if(!line[0]&&Math.abs(v.bank)<6*deg&&gs>8){line[0]=1;line[1]=v.cgx;line[2]=v.cgy;line[3]=v.vx/gs;line[4]=v.vy/gs}
      if(line[0]){
        // To the right of the line and drifting right: bank left.
        const off=(v.cgx-line[1])*line[4]-(v.cgy-line[2])*line[3],drift=v.vx*line[4]-v.vy*line[3];
        rollWant=clamp(2.2*(clamp(-(.25*off+.9*drift)/gravity,-S.lineBank,S.lineBank)-v.bank),-.9,.9)*authority;
      }
    }else line[0]=0;
    // Towards the steepest bank the roll runs out; beyond it the wings come back.
    if(v.bank*rollWant>0)rollWant*=smooth(limit,limit-14*deg,Math.abs(v.bank));
    if(Math.abs(v.bank)>limit)rollWant-=Math.sign(v.bank)*1.2*(Math.abs(v.bank)-limit)*authority;
    // Rough air and the stall shake the wings.
    // Close to the ground the air is calmer (and a wing tip is near it).
    const rough=wind[3],shake=(rough*.5+v.buffet*.45)*(.35+.65*smooth(1,12,v.agl));
    rollWant+=shake*gust(v.planeTime*5.1,7)*1.1;
    v.bankRate+=(rollWant-v.bankRate)*Math.min(1,S.rollIn*dt);
    v.bank=clamp(v.bank+v.bankRate*dt,-limit-.12,limit+.12);
    // Pitch: the angle of attack that holds the path wanted, plus what the keys ask for.
    const cosBank=Math.max(.25,Math.cos(v.bank));
    // Climbing out: under power the plane goes up to a safe height by itself; near the ceiling it noses over.
    let wanted=v.autoLevel?(v.throttle>.7?S.climbOut*smooth(S.climbTo[1],S.climbTo[0],v.agl):0)-.06*smooth(S.ceiling-.4*S.ceilingBand,S.ceiling,over)-.1*smooth(S.ceiling+10,S.ceiling+90,over):v.pathHold;
    // With the assist the plane climbs over ground that rises ahead of it, as far as its engine can.
    if(v.autoLevel&&!pitchKey&&v.rising&&v.throttle>.3)wanted=Math.max(wanted,.2);
    // Too slow to hold the path: the nose goes down to keep flying speed.
    // (Followed slowly, so that a gust does not nod the nose.)
    v.slow+=(clamp(((pitchKey>0&&v.throttle>.5?1.42:S.minSpeed)*vs-V)*.075,0,.3)-v.slow)*Math.min(1,dt/1.1);
    // Close to the ground the nose stays level instead: the plane gathers speed over the
    // runway after lifting off, and flares by itself when it glides in.
    const floorPath=Math.max(S.climbOut+.03-1.5*v.slow,-.3*smooth(1.5,14,v.agl));
    if(v.autoLevel||!pitchKey)wanted=Math.min(wanted,floorPath);
    if(v.autoLevel){
      // What the engine does not carry at the approach speed is glided: the path the plane holds
      // there with this throttle and these flaps, a little steeper while it is slower.
      const vt=S.approach*vs,qt=.5*air*vt*vt*S.wing,clt=S.mass*gravity/qt;
      const holds=Math.asin(clamp((v.throttle*Math.min(S.thrust,S.power/vt)*(.25+.75*thin)-qt*(S.drag0+S.flapDrag*v.flaps+induced*clt*clt))/(S.mass*gravity),-.5,.5));
      wanted=mix(wanted,Math.min(wanted,holds+clamp((V-vt)*.015,-.08,.04)),smooth(1.12*vt,vt,V));
      // The flare: the lower, the less it may sink (0.5 m/s on the wheels).
      if(!pitchKey)wanted=Math.max(wanted,-(.5+.42*v.agl)/Math.max(V,12));
    }
    if(pitchKey)v.pathHold=clamp(path,-.6,.6);
    const lift1=S.mass*(gravity*Math.cos(path)+V*S.levelPath*(wanted-path))/cosBank;
    // (Ground effect: within half a span of the ground the wing carries more and drags less.)
    const height=Math.max(0,v.agl),near=Math.exp(-3.2*height/S.span);
    let alphaWant=(lift1/(Math.max(q,1)*(1+.12*near))-S.lift0-S.flapLift*v.flaps)/S.liftSlope;
    // Climbing out: with the assist a plane that has just left the ground under power goes on up.
    alphaWant=clamp(alphaWant,-5*deg,stallAngle-2.2*deg);
    // The steeper the path, the less a pull or push adds: no loops.
    const room=pitchKey>0?smooth(S.steepest,S.steepest-16*deg,path):smooth(-S.steepest,-S.steepest+16*deg,path);
    if(pitchKey>0)alphaWant=Math.min(v.autoLevel?stallAngle-.8*deg:stallAngle+4*deg,alphaWant+(S.pull*authority*pitchKey+(1-authority)*4*deg)*room);
    else if(pitchKey<0)alphaWant=Math.max(-7*deg,alphaWant+S.push*authority*pitchKey*room);
    // Past the stall the nose drops by itself, however hard the pull.
    const stalled=smooth(stallAngle,stallAngle+4*deg,v.alpha);
    alphaWant=mix(alphaWant,stallAngle-6*deg,stalled*.85);
    alphaWant+=shake*gust(v.planeTime*6.3,11)*2.2*deg;
    v.alpha+=(alphaWant-v.alpha)*Math.min(1,S.pitchIn*dt);
    v.stall=clamp(Math.max(smooth(stallAngle-3.5*deg,stallAngle+.5*deg,v.alpha),smooth(1.12*vs,1.0*vs,V)),0,1);
    v.buffet=smooth(stallAngle-2.5*deg,stallAngle+1*deg,v.alpha);
    // Slip: adverse yaw as the plane rolls, damped by the fin.
    // Just above the ground the assist turns the nose from the wind into the way over the ground,
    // so the wheels touch down rolling straight.
    let across=0;
    if(v.autoLevel&&v.agl<5){across=Math.atan2(v.vx,v.vy)-Math.atan2(ax,ay);across=clamp(Math.atan2(Math.sin(across),Math.cos(across)),-.3,.3)*smooth(5,1.5,v.agl)}
    v.slip+=(across-.06*v.bankRate-v.slip)*Math.min(1,3.5*dt);
    // Forces.
    const cl=liftAt(v.alpha,v.flaps)*(1+.12*near);
    const cd=S.drag0+S.flapDrag*v.flaps+S.slipDrag*v.slip*v.slip+induced*cl*cl*(1-.45*near)+1.1*Math.sin(Math.max(0,v.alpha-stallAngle))**2;
    airAxes(v);
    const ca=Math.cos(v.alpha),sa=Math.sin(v.alpha);
    const lift=q*cl,drag=q*cd;
    let fx=lift*L[0]-drag*A[0]+thrust*(A[0]*ca+L[0]*sa);
    let fy=lift*L[1]-drag*A[1]+thrust*(A[1]*ca+L[1]*sa);
    let fz=lift*L[2]-drag*A[2]+thrust*(A[2]*ca+L[2]*sa)-S.mass*gravity;
    fx+=out[0]*S.mass;fy+=out[1]*S.mass;
    v.vx+=fx/S.mass*dt;v.vy+=fy/S.mass*dt;v.vz+=fz/S.mass*dt;
    v.cgx+=v.vx*dt;v.cgy+=v.vy*dt;v.cgz+=v.vz*dt;
    v.gearPress=0;v.load.fill(0);
    for(let i=0;i<2;i++){v.wheels.rotation[i]=(v.wheels.rotation[i]+v.wheelSpin*dt)%(2*Math.PI);v.wheels.travel[i]+=(-.04-v.wheels.travel[i])*Math.min(1,6*dt)}
    v.wheelSpin*=Math.exp(-.5*dt);
    // Touching the ground: the wheels' feet reach it.
    const gw=ground(v.cgx-sinH*cgAhead,v.cgy-cosH*cgAhead),feet=v.cgz-drop(path+v.alpha)-gw;
    if(feet<S.sag){
      const sink=-(v.vz-(v.vx*sinH+v.vy*cosH)*Math.tan(slopeAhead)),groundSpeed=Math.hypot(v.vx,v.vy);
      const drift=Math.abs(Math.atan2(v.vx*cosH-v.vy*sinH,Math.max(1,v.vx*sinH+v.vy*cosH)));
      const noseAngle=path+v.alpha-slopeAhead,lean=Math.abs(v.bank-slopeSide),steep=Math.max(Math.abs(slopeAhead),Math.abs(slopeSide));
      v.touchdown={sink,drift,nose:noseAngle,lean,slope:steep,speed:groundSpeed,ok:false,hard:!!v.bounced};
      if(sink>S.sink[1])crash(v,'sink');
      else if(noseAngle<S.nose)crash(v,'nose');
      else if(lean>S.wingStrike)crash(v,'wing');
      else if(steep>S.slope&&groundSpeed>9)crash(v,'slope');
      else{
        // Down on the wheels. A hard one bounces; drifting it swings round (a ground loop).
        v.airborne=false;v.pitchArmed=false;v.touchdown.ok=true;
        v.attitude=clamp(path+v.alpha,slopeAhead-2*deg,slopeAhead+rest);
        v.wheelSpin=groundSpeed/wheelRadius;
        if(sink>S.sink[0]){v.touchdown.hard=v.bounced=true;v.vz=Math.abs(v.vz)*.45+.4;v.cgz=gw+drop(path+v.alpha)+S.sag+.01;v.airborne=true}
        if(!v.airborne)v.bounced=false;
        if(drift>S.drift&&groundSpeed>12){v.touchdown.hard=true;v.yawRate=Math.sign(v.vx*cosH-v.vy*sinH)*-2.4}
      }
    }else{
      // A wing tip, the nose or the tail against rising ground, a trunk, a rock.
      if(strikes(v,route,ground))crash(v,'obstacle');
    }
  }else{
    // --- on the wheels ---
    const forward=v.vx*sinH+v.vy*cosH,sideways=v.vx*cosH-v.vy*sinH;
    // Steering: the tail wheel at a walk, the rudder at speed; a swing dies out.
    const speed=Math.abs(forward);
    let yawWant=rollKey*Math.min(speed/S.taxiTurn,.95)/(1+(speed/24)**2)*Math.sign(forward||1);
    // With the assist and no key the rolling plane keeps the line it runs on: the take-off run
    // against a side wind, the roll-out along the line it came down on.
    const line=v.line;
    if(v.autoLevel&&!rollKey&&forward>5){
      if(!line[0]){line[0]=1;line[1]=v.cgx;line[2]=v.cgy;line[3]=sinH;line[4]=cosH}
      const off=(v.cgx-line[1])*line[4]-(v.cgy-line[2])*line[3];
      let err=Math.atan2(line[3],line[4])-Math.atan(off/30)-v.angle;err=Math.atan2(Math.sin(err),Math.cos(err));
      yawWant=clamp(1.6*err,-.6,.6);
    }else line[0]=0;
    v.yawRate+=(yawWant-v.yawRate)*Math.min(1,(Math.abs(v.yawRate)>1.2?1.6:5.5)*dt);
    v.angle+=v.yawRate*dt;
    // The tail comes up with speed (the elevator needs air), and stays down when the stick is held back;
    // with the assist the plane rotates by itself at flying speed.
    const lifted=smooth(S.tailUp[0],S.tailUp[1],Math.max(speed,V-2.5))*(pitchKey>0?0:1);
    let attitude=slopeAhead+mix(rest,1.5*deg,lifted);
    if((v.autoLevel&&v.throttle>.5&&V>S.rotate*vs)||(pitchKey>0&&V>.8*vs))attitude=slopeAhead+rest+1*deg;
    v.attitude+=clamp(attitude-v.attitude,-22*deg*dt,22*deg*dt);
    v.bank+=clamp(slopeSide-v.bank,-1.2*dt,1.2*dt);v.bankRate=0;v.slip=0;
    const pathAngle=Math.atan2(az,Math.max(1,Math.hypot(ax,ay)));
    v.alpha=clamp(v.attitude-pathAngle,-6*deg,rest+2*deg);
    v.stall=0;v.buffet=0;
    const cl=liftAt(v.alpha,v.flaps)*1.12,lift=q*cl;
    const cd=S.drag0+S.flapDrag*v.flaps+induced*cl*cl*.55,drag=q*cd;
    // The main gear: a damped spring; it carries what the wing does not.
    const k=S.mass*gravity/S.sag,c=2*S.damping*Math.sqrt(k*S.mass);
    const gw=ground(v.cgx-sinH*cgAhead,v.cgy-cosH*cgAhead),feet=v.cgz-drop(v.attitude)-gw,climbGround=forward*Math.tan(slopeAhead);
    const press=Math.max(0,k*(S.sag-feet)-c*(v.vz-climbGround));
    v.gearPress=press/(S.mass*gravity);
    const loose=v.dirt??0,mu=mix(S.rolling,S.rollingLoose,loose)+(input.hand||(input.brake&&v.throttle<=0)||(v.throttle<.03&&Math.abs(forward)<1.5)?S.brake:0);   // parked: the brakes hold
    const along=thrust-drag*Math.sign(forward||1)-Math.sign(forward)*Math.min(Math.abs(forward)*S.mass/dt,mu*press)-S.mass*gravity*Math.sin(slopeAhead);
    const across=-clamp(sideways*S.mass*9,-S.sideGrip*press,S.sideGrip*press);
    v.vx+=((along*sinH+across*cosH)/S.mass+out[0])*dt;
    v.vy+=((along*cosH-across*sinH)/S.mass+out[1])*dt;
    v.vz+=((lift*Math.cos(slopeAhead)+press)/S.mass-gravity)*dt;
    v.cgx+=v.vx*dt;v.cgy+=v.vy*dt;v.cgz+=v.vz*dt;
    // Never through the ground: the tyres give no more than their travel.
    const under=ground(v.cgx-sinH*cgAhead,v.cgy-cosH*cgAhead),floor=under+drop(v.attitude)-.11;
    if(v.cgz<floor){v.cgz=floor;v.vz=Math.max(v.vz,climbGround)}
    v.wheelSpin=forward/wheelRadius;
    for(let i=0;i<2;i++){
      v.wheels.rotation[i]=(v.wheels.rotation[i]+v.wheelSpin*dt)%(2*Math.PI);
      v.wheels.steering[i]=0;v.wheels.travel[i]=clamp(-feet,-.045,.09);
      // (The wheels roll free: no spin that would dig the tracks deeper; the dust is emitPlane's.)
      v.wheels.slip[i]=Math.abs(sideways);
      v.wheels.spin[i]=0;
      v.load[i]=press/2;v.ground[i]=gw;
    }
    // The tail wheel throws dust only while it is down.
    v.load[2]=v.load[3]=lifted<.5?press*.08:0;v.ground[2]=v.ground[3]=gBack;
    v.wheels.slip[2]=v.wheels.slip[3]=Math.abs(sideways);v.wheels.spin[2]=v.wheels.spin[3]=0;
    // Off the ground once the wheels' feet hang clear of it.
    // (At a walk the wheels only leave the ground over a real drop: a car that becomes the
    // plane on a slope stands, it does not fly for a moment and turn into the wind.)
    const clear=v.cgz-drop(v.attitude)-under-S.sag;
    if(clear>.035&&(V>.75*stallSpeed(v.flaps)||clear>.3)){
      v.airborne=true;v.pathHold=0;
      v.alpha=clamp(v.attitude-Math.atan2(v.vz-wind[2],Math.max(1,Math.hypot(ax,ay))),-4*deg,stallAngle);
      v.slip=clamp(Math.atan2(sideways,Math.max(1,forward)),-.3,.3)*-1;
    }
    // Rolling into something: at a walk the plane is only stopped, faster it is a crash.
    if(strikes(v,route,ground)){
      if(Math.hypot(v.vx,v.vy)>11)crash(v,'obstacle');
      else{v.cgx-=v.vx*dt;v.cgy-=v.vy*dt;v.vx*=-.2;v.vy*=-.2;v.yawRate=0;v.blocked=.5}
    }
    v.blocked=Math.max(0,(v.blocked??0)-dt);
  }
  pose(v,route);
  // Water: a plane that comes down in it is fetched back (the hook for the boat).
  const sea=water?water(v.cgx,v.cgy):null;
  if(sea!=null&&v.cgz-drop(v.attitude)<sea+.15){v.ditched=true;return 'ditch'}
  if(v.cgx<S.west[1]||v.cgx-shoreline(v.cgy)>S.east[1]||v.cgy<S.south[1]||v.cgy>S.north[1])return 'lost';
  // The control surfaces follow the keys and what the plane does.
  const k=Math.min(1,9*dt),show=v.controls;
  show[0]+=(clamp(v.airborne?v.bankRate/S.rollRate:rollKey*.5,-1,1)*.33-show[0])*k;
  show[1]+=(clamp(-pitchKey*.3-(v.alpha-4*deg)*(v.airborne?.9:-.6),-.42,.42)-show[1])*k;
  show[2]+=(clamp(v.airborne?rollKey*.16-v.slip*2.5:rollKey*.45,-.45,.45)-show[2])*k;
  // Warnings for the HUD.
  const sinkRate=-v.vz,toGround=v.agl/Math.max(.5,sinkRate);
  v.rising=v.airborne&&terrainAhead(v,ground,route);
  v.warn=v.airborne&&v.stall>.9?'STALL':v.ceiling>.5?'CEILING':v.airborne&&v.stall>.55?'STALL':v.airborne&&((sinkRate>4&&toGround<5)||v.rising)?'TERRAIN':v.edge>0?'TURN BACK':v.blocked>0?'TERRAIN':'';
  return null;
}

// The push of the wind at the world's edges (m/s², world), stronger the further out.
const edge=[0,0];
function edgeWind(v){
  const far=(d,band)=>clamp(d/Math.abs(band[1]-band[0]),0,1.5)*3;
  edge[0]=edge[1]=0;
  if(v.cgx<S.west[0])edge[0]+=far(S.west[0]-v.cgx,S.west);
  const off=v.cgx-shoreline(v.cgy);
  if(off>S.east[0])edge[0]-=far(off-S.east[0],S.east);
  if(v.cgy<S.south[0])edge[1]+=far(S.south[0]-v.cgy,S.south);
  if(v.cgy>S.north[0])edge[1]-=far(v.cgy-S.north[0],S.north);
  v.edge=Math.hypot(edge[0],edge[1]);
  return edge;
}
// Whether the ground rises into the flight path within the next four seconds.
const lookAhead=[1.5,3,4.5,7];
function terrainAhead(v,ground,route){
  if(v.agl>260||v.agl<4||(v.agl<25&&v.vz>-2.5&&v.throttle<.3))return false;
  const boxes=v.agl<90?route.rainShelters:null;
  for(let i=0;i<lookAhead.length;i++){
    const t=lookAhead[i],x=v.cgx+v.vx*t,y=v.cgy+v.vy*t,z=v.cgz-cgUp+v.vz*t;
    // (Coming in to land over level ground is no warning: throttle back or flaps out, sinking gently.)
    if(i<3&&ground(x,y)+2.5>z&&!((v.throttle<.35||v.flaps>.5)&&v.vz>-4.5&&ground(x,y)<v.cgz-cgUp-v.agl+2.5))return true;
    // Roofs in the way (route.rainShelters), with a wing's width to spare.
    if(boxes)for(let k=0;k<boxes.length;k++){
      const box=boxes[k];
      if(x>box[0]-6&&x<box[2]+6&&y>box[1]-6&&y<box[3]+6&&z<box[4]+4&&!route.impacts?.collapsed?.(x,y))return true;
    }
  }
  return false;
}
// The Puente de la Ría (suspension-bridge.js) in the plane's way: its towers and their piers,
// the deck with truss and railings from the side and from below, and the cables with their
// hangers as a curtain from the deck up to the cable. Under the main span and over the deck
// between the cables the way is free (the deck is ground for wheels above it, groundOf).
export function bridgeHit(route,x,y,z){
  const G=greatBridge,B=bridgePlan;
  if(!route.decks||Math.abs(x-G.a[0])>40||y>G.a[1]+20||y<G.b[1]-20)return false;
  const at=G.local(x,y),u=at[0],side=Math.abs(at[1]);
  if(u<-6||u>B.length+6||side>B.pier.straightV+B.pier.radius+1||route.impacts?.collapsed?.(x,y))return false;
  for(let i=0;i<2;i++){
    const d=Math.abs(u-B.towers[i]);
    // (Between the legs the road runs through the tower, under its first cross girder.)
    if(d<2.4&&side<B.cableV+1.8&&z<B.towerTop+.5&&(side>B.cableV-1.3||z>B.deckZ(u)+8.5||z<B.deckZ(u)-.25))return true;
    if(d<B.pier.halfU+.5&&z<B.pierTop+.3)return true;
  }
  if(u<0||u>B.length)return false;
  const road=B.deckZ(u),under=B.trussBottom(u)-.3;
  if(side<G.half+.5&&z>under&&z<road-.25)return true;
  if(side>B.railV-.3&&side<G.half+.5&&z>under&&z<road+1.3)return true;
  return Math.abs(side-B.cableV)<.7&&u>B.anchorU&&u<B.length-B.anchorU&&z>under&&z<B.cableHeight(u)+.6;
}
// Whether the plane hits something: the ground with its nose, a wing tip or its tail;
// a building; a trunk or a rock near the ground.
const reach=o=>o.r<1.5?9:5+7*o.r;
const probes=[[0,2.3,1.2],[-5,.3,2.],[5,.3,2.],[0,-4.4,1.4]];
function strikes(v,route,ground){
  const f=v.frame;
  for(let i=0;i<probes.length;i++){
    const p=probes[i];
    const x=v.x+f[0]*p[0]+f[3]*p[1]+f[6]*p[2],y=v.y+f[1]*p[0]+f[4]*p[1]+f[7]*p[2],z=v.z+f[2]*p[0]+f[5]*p[1]+f[8]*p[2];
    if(z<ground(x,y)+(v.airborne?.05:-.35)||bridgeHit(route,x,y,z))return true;
    // Buildings (route.rainShelters: everything with a roof, as boxes with their top), unless a meteor has brought them down.
    const boxes=v.agl<90?route.rainShelters:null;
    if(boxes)for(let k=0;k<boxes.length;k++){
      const box=boxes[k];
      if(x>box[0]&&x<box[2]&&y>box[1]&&y<box[3]&&z<box[4]&&!route.impacts?.collapsed?.(x,y))return true;
    }
  }
  if(v.agl>50||!route.obstacles)return false;
  // Trunks and rocks: only what stands in the way of the fuselage and the inner wings. The world
  // knows them as circles on the ground: a thin one is a trunk (its crown gives way above 9 m),
  // a broad one a rock, tower or butte, taken to stand the higher the broader it is.
  const ix=Math.floor(v.cgx/20),iy=Math.floor(v.cgy/20),speed=Math.hypot(v.vx,v.vy);
  if(speed<6)return false;
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
    const list=route.obstacles.get((ix+dx)+','+(iy+dy));
    if(!list)continue;
    for(const o of list){
      if(v.agl>reach(o)||route.impacts?.clears(o.x,o.y))continue;
      const rx=o.x-v.cgx,ry=o.y-v.cgy,side=rx*f[0]+ry*f[1],ahead=rx*f[3]+ry*f[4];
      if(Math.abs(side)<2.6+o.r&&ahead>-1.5&&ahead<2.6+o.r)return true;
    }
  }
  return false;
}
// The point of any road closest to (x,y), with the heading along the road: where a crashed
// plane stands again as the car. Without roads: the place itself.
export function nearestRoad(route,x,y){
  let best=Infinity,spot={x,y,angle:0};
  for(const road of route.roads??[]){
    const pts=road.points;
    for(let i=0;i+1<pts.length;i++){
      const ax=pts[i][0],ay=pts[i][1],dx=pts[i+1][0]-ax,dy=pts[i+1][1]-ay,len2=dx*dx+dy*dy||1;
      const t=clamp(((x-ax)*dx+(y-ay)*dy)/len2,0,1),px=ax+t*dx,py=ay+t*dy,d=(x-px)**2+(y-py)**2;
      if(d<best){best=d;spot={x:px,y:py,angle:Math.atan2(dx,dy)}}
    }
  }
  return spot;
}
// Whether the plane may be changed back into the car here: on its wheels and slow.
export const planeStopped=v=>!v.airborne&&Math.hypot(v.vx,v.vy)<4.5;
