// Traffic drives smoothly through town corners: no sideways hops where the
// lane offset changes direction, and no turn tighter than a car can make.
import assert from 'node:assert/strict';
import {makeCourse} from '../src/world.js';
import {createTraffic} from '../src/traffic.js';

const route=makeCourse(),traffic=createTraffic(route),player={x:1e5,y:1e5,angle:0,speed:0};
const dt=1/60;
let last=traffic.cars.map(c=>({x:c.x,y:c.y,a:c.angle})),side=0,yaw=0;
for(let k=0;k<3600;k++){
  traffic.step(dt,player);
  traffic.cars.forEach((c,i)=>{
    const l=last[i],vx=(c.x-l.x)/dt,vy=(c.y-l.y)/dt;
    if(k>2){
      side=Math.max(side,Math.abs(vx*Math.cos(c.angle)-vy*Math.sin(c.angle)));
      if(c.speed>1)yaw=Math.max(yaw,Math.abs(Math.atan2(Math.sin(c.angle-l.a),Math.cos(c.angle-l.a)))/dt);
    }
    last[i]={x:c.x,y:c.y,a:c.angle};
  });
}
assert.ok(side<1.2,`Verkehr springt seitlich mit ${side.toFixed(2)} m/s`);
assert.ok(yaw<2.5,`Verkehr dreht mit ${yaw.toFixed(2)} rad/s`);
console.log(`Verkehr fährt ruhig: seitlich ${side.toFixed(2)} m/s, Drehrate ${yaw.toFixed(2)} rad/s`);
