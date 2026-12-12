import assert from 'node:assert/strict';
import {makeCourse,makeLandscape} from '../src/world.js';
import {wawonaAccess,wawonaMain} from '../src/yosemite-road.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';

const route=makeCourse();makeLandscape(route);
const total=wawonaAccess.length+wawonaMain.length;
const at=s=>s<wawonaAccess.length?wawonaAccess.at(s):wawonaMain.at(s-wawonaAccess.length);
for(const direction of [1,-1]){
  let progress=1,maxDeviation=0,peakGrade=0;
  const pose=distance=>at(direction===1?distance:total-distance);
  const start=pose(progress),car={};
  resetVehicle(car,route,{x:start.x,y:start.y,angle:Math.atan2(-start.ny*direction,start.nx*direction)});
  for(let n=0;n<60*410&&progress<total-1.6;n++){
    let best=Infinity,station=progress;
    for(let d=Math.max(0,progress-1);d<Math.min(total,progress+1.5);d+=.125){
      const p=pose(d),offset=Math.hypot(car.x-p.x,car.y-p.y);
      if(offset<best){best=offset;station=d}
    }
    progress=station;maxDeviation=Math.max(maxDeviation,best);
    const target=pose(Math.min(total,progress+3.8+.28*car.groundSpeed));
    const heading=Math.atan2(target.x-car.x,target.y-car.y);
    const radius=4.5+.22*car.speed+.047*car.speed**2;
    const steer=2*radius*Math.sin(heading-car.angle)/Math.max(1,Math.hypot(target.x-car.x,target.y-car.y));
    const curve=Math.max(Math.abs(pose(progress+2).curvature),Math.abs(pose(progress+9).curvature));
    const goal=Math.min(13,Math.sqrt(1.9/Math.max(.001,curve)));
    stepVehicle(car,{steer:Math.max(-1,Math.min(1,steer)),gas:car.speed<goal,brake:car.speed>goal+1},route,1/60);
    const dx=Math.sin(car.angle),dy=Math.cos(car.angle);
    const rise=route.surface(car.x+dx,car.y+dy)-route.surface(car.x-dx,car.y-dy);
    peakGrade=Math.max(peakGrade,Math.abs(rise)/2);
  }
  assert.ok(progress>total-2,`Route unterbrochen bei ${progress.toFixed(1)} m, Richtung ${direction}`);
  assert.ok(maxDeviation<4.2,`Fahrspur verlassen bei Richtung ${direction} (${maxDeviation.toFixed(2)} m)`);
  console.log(`Wawona ${direction===1?'Hinfahrt':'Rückfahrt'}: ${progress.toFixed(1)} m, maximale Achsabweichung ${maxDeviation.toFixed(2)} m, Kontaktsteigung ${(peakGrade*100).toFixed(1)} %.`);
}
