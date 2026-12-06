import assert from 'node:assert/strict';
import {makeCourse, elevation} from '../src/world.js';
import {resetVehicle, stepVehicle} from '../src/physics.js';

const route=makeCourse(),car={};
function advance(seconds,controls) {
  const input={gas:false,brake:false,steer:0,hand:false,...controls};
  for(let i=0;i<Math.round(120*seconds);i++) stepVehicle(car,input,route,1/120);
}

resetVehicle(car,route);
const startX=car.x;
advance(4,{gas:true});
assert.ok(car.speed>14);
assert.ok(Math.abs(car.x-startX)<.001,'Vollgas ohne Lenkeingabe muss die Spur halten');
assert.equal(car.angle,0);
advance(.25,{gas:true,steer:1});
assert.ok(car.angle>.03,'Rechtslenken muss die Fahrtrichtung unmittelbar ändern');
advance(.5,{gas:true});
const heading=car.angle;
advance(.4,{gas:true});
assert.ok(Math.abs(car.angle-heading)<.005&&Math.abs(car.yawRate)<.01,'Loslassen muss die Drehbewegung beenden');
advance(.1,{brake:true});
assert.equal(car.brakeLights,true);
advance(.1,{});
assert.equal(car.brakeLights,false);
advance(6,{hand:true});
assert.equal(car.speed,0);
assert.equal(car.brakeLights,true);
advance(1,{brake:true});
assert.ok(car.speed<0);
assert.equal(car.brakeLights,false);

resetVehicle(car,route);
advance(1.3,{steer:1,gas:true}); // about a quarter turn off the road
advance(8,{gas:true});
assert.ok(Math.abs(car.x)>75,`Das Fahrzeug muss die Fahrbahn frei verlassen können (x ${car.x.toFixed(0)})`);
assert.ok(Math.abs(car.z-elevation(car.x,car.y))<1);
// A level, obstacle-free straight measures power independently of grades or bends.
for(const [d,topRange,timeRange] of [[0,[208,212],[3.2,3.6]],[12,[145,150],[5.8,6.3]]]){
  const runway={surface:()=>0,nearest:()=>({d}),obstacles:new Map()};
  resetVehicle(car,runway,{x:0,y:0,angle:0});
  let time100=0;
  for(let n=1;n<=130*120;n++){
    stepVehicle(car,{gas:true,steer:0},runway,1/120);
    if(!time100&&car.speed*3.6>=100)time100=n/120;
  }
  assert.ok(time100>=timeRange[0]&&time100<=timeRange[1]);
  assert.ok(car.speed*3.6>=topRange[0]&&car.speed*3.6<=topRange[1]);
}
console.log('Geradeauslauf, Lenken, Bremslichter, Handbremse, Rückwärtsfahrt und freies Gelände geprüft.');
