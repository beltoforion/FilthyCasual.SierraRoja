// Landings take energy, they never add it: the car is dropped and launched onto
// slopes at several speeds and headings. After touchdown it is no faster across the
// ground than before (apart from what the slope itself adds while it rolls), the blow
// does not spin it round, and it ends up on its wheels.
import assert from 'node:assert/strict';
import {defaultCar,newCar,placeCar,stepCar} from '../src/vehicle-model.js';

const g=9.81,dt=1/120;
const finite=car=>['x','y','z','vx','vy','vz','angle','pitch','roll','yawRate'].every(k=>Number.isFinite(car[k]));
// A plane that falls away by `grade` towards `dir` (radians from the car's heading, clockwise).
const slope=(grade,dir)=>{
  const gx=-grade*Math.sin(dir),gy=-grade*Math.cos(dir);
  return {height:(x,y)=>gx*x+gy*y,dirt:1};
};
// The car `drop` metres above the ground, moving `speed` m/s straight ahead and `vz` m/s upwards.
function airborne(terrain,speed,drop,vz){
  const car=placeCar(newCar(defaultCar),{x:0,y:0,angle:0},terrain);
  Object.assign(car,{z:car.z+drop,vy:speed,speed,vz,pitch:0,roll:0});
  return car;
}
// Flies until the first wheel touches, then watches `after` seconds of the landing.
function land(car,terrain,input,after,watch){
  let touched=null;
  for(let i=0;i<120*4;i++){
    const before={hv:Math.hypot(car.vx,car.vy),yaw:car.yawRate,t:i*dt};
    stepCar(car,input,terrain,dt);
    if(!touched&&!car.airborne&&i>0)touched=before;
    if(touched){
      watch(car,touched,i*dt-touched.t);
      if(i*dt-touched.t>after)return touched;
    }
  }
  return touched;
}

const idle={gas:false,brake:false,steer:0,hand:false};
const deg=Math.PI/180;
let runs=0,worstGain=-Infinity,worstYaw=0;
for(const grade of [0,.2,.45,.7])
for(let k=0;k<8;k++)
for(const speed of [0,12,25,35])
for(const [drop,vz] of [[1.5,-2],[5,-2],[.5,5]]){
  const dir=k*45*deg,terrain=slope(grade,dir);
  const label=`Gefälle ${grade}, Richtung ${k*45}°, ${speed} m/s, aus ${drop} m mit ${vz} m/s`;
  const car=airborne(terrain,speed,drop,vz);
  // Gravity pulls along the slope while the car rolls: that much it may gain in .3 s.
  const pull=g*grade/Math.hypot(1,grade)*.3;
  let gain=-Infinity,yaw=0;
  const touched=land(car,terrain,idle,.5,(c,t0,since)=>{
    assert.ok(finite(c),`${label}: Zustand entgleist`);
    assert.ok(Math.abs(c.roll)<.9&&Math.abs(c.pitch)<1.1,`${label}: Wanken ${c.roll.toFixed(2)}, Nicken ${c.pitch.toFixed(2)}`);
    if(since<=.3)gain=Math.max(gain,Math.hypot(c.vx,c.vy)-t0.hv-pull);
    yaw=Math.max(yaw,Math.abs(c.yawRate-t0.yaw));
  });
  assert.ok(touched,`${label}: landet nicht`);
  assert.ok(gain<.3,`${label}: nach dem Aufsetzen ${gain.toFixed(2)} m/s schneller über Grund als vorher`);
  // Without steering the landing does not turn the car (a steep face struck obliquely
  // may swing it a little).
  assert.ok(yaw<(grade>.5?1:.6),`${label}: Landung reißt das Auto mit ${yaw.toFixed(2)} rad/s herum`);
  // Braked, it comes to rest on its wheels on the slope.
  for(let i=0;i<120*10&&!(car.groundSpeed<.05&&!car.airborne);i++)stepCar(car,{...idle,brake:true},terrain,dt);
  for(let i=0;i<60;i++)stepCar(car,idle,terrain,dt);
  assert.ok(finite(car)&&!car.airborne&&Math.abs(car.roll)<.9&&Math.abs(car.pitch)<1.1,`${label}: steht danach nicht auf den Rädern`);
  const ground=terrain.height(car.x,car.y);
  assert.ok(car.z>ground-.4&&car.z<ground+.5,`${label}: Höhe ${(car.z-ground).toFixed(2)} m über Grund`);
  runs++;worstGain=Math.max(worstGain,gain);worstYaw=Math.max(worstYaw,yaw);
}

// With the wheel turned the car turns after landing on level ground, but not much
// harder than the same steering turns it there: the blow of the landing presses the
// tyres hard, it does not wrench the car round. (On a slope the ground itself turns
// the car as well; there only the checks above apply.)
let worstRatio=0;
const level=slope(0,0),steer={...idle,gas:true,steer:1};
for(const speed of [12,21,30]){
  const grounded=airborne(level,speed,0,0);
  let onGround=0;
  for(let i=0;i<60;i++){stepCar(grounded,steer,level,dt);onGround=Math.max(onGround,Math.abs(grounded.yawRate))}
  for(const drop of [1.5,3,5]){
    const car=airborne(level,speed,drop,-2);
    let peak=0;
    land(car,level,steer,.5,c=>{assert.ok(finite(c));peak=Math.max(peak,Math.abs(c.yawRate))});
    const label=`gelenkt, ${speed} m/s, aus ${drop} m`;
    assert.ok(peak<1.7*onGround,`${label}: dreht nach der Landung mit ${peak.toFixed(2)} rad/s, am Boden mit ${onGround.toFixed(2)} rad/s`);
    worstRatio=Math.max(worstRatio,peak/onGround);
  }
}
console.log(`Landungen: ${runs} Würfe auf Hänge bis 35°, höchstens ${Math.max(0,worstGain).toFixed(2)} m/s Zugewinn über den Hangabtrieb hinaus, `+
  `Drehung ungelenkt höchstens ${worstYaw.toFixed(2)} rad/s, gelenkt höchstens das ${worstRatio.toFixed(2)}fache der Drehung am Boden`);
