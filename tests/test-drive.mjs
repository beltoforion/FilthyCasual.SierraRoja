// The drive without a driver (src/test-drive.js), with the real car model on flat ground.
import assert from 'node:assert/strict';
import {defaultCar,newCar,placeCar,stepCar} from '../src/vehicle-model.js';
import {makeTestDrive,driveSeconds} from '../src/test-drive.js';

const flat={height:()=>0,dirt:0};
// A road with a bend to the right and one to the left, and a lane that must not be taken.
const bend=[];
for(let i=0;i<=20;i++)bend.push([0,i*10]);
for(let i=1;i<=18;i++){const a=i*5*Math.PI/180;bend.push([60-60*Math.cos(a),200+60*Math.sin(a)])}
for(let i=1;i<=18;i++){const a=(90-i*5)*Math.PI/180,c=[60,320];bend.push([c[0]+60*Math.cos(a)-0,c[1]-60*Math.sin(a)])}
const last=bend.at(-1);for(let i=1;i<=10;i++)bend.push([last[0],last[1]+i*10]);
const route={roads:[{points:[[2,-50],[2,50]],lane:true},{points:bend}]};
const offRoad=(x,y)=>{
  let best=Infinity;
  for(let i=0;i+1<bend.length;i++){
    const a=bend[i],b=bend[i+1],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.min(1,Math.max(0,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));
    best=Math.min(best,Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy));
  }
  return best;
};
function run(spawn,options){
  const car=placeCar(newCar(defaultCar),spawn,flat),drive=makeTestDrive(route,options);
  const seen={phases:[],worst:0,moved:0};
  let px=car.x,py=car.y;
  for(let i=0;i<120*400;i++){
    const t=i/120,input=drive(car,t);
    if(seen.phases.at(-1)!==input.phase)seen.phases.push(input.phase);
    if(input.phase==='done')break;
    stepCar(car,input,flat,1/120);
    seen.moved+=Math.hypot(car.x-px,car.y-py);px=car.x;py=car.y;
    if(input.phase==='drive')seen.worst=Math.max(seen.worst,offRoad(car.x,car.y));
    seen.t=t;
  }
  return {car,...seen};
}
// It waits, follows the road through both bends to its end, stops and rests.
{
  const r=run({x:.5,y:5,angle:.05},{seconds:300,wait:3,rest:2});
  assert.deepEqual(r.phases,['wait','drive','stop','rest','done']);
  assert.ok(r.worst<2.5,`bleibt auf der Straße, größter Abstand ${r.worst.toFixed(2)} m`);
  const end=bend.at(-1);
  assert.ok(Math.hypot(r.car.x-end[0],r.car.y-end[1])<25,`steht am Ende der Straße (${r.car.x.toFixed(0)}, ${r.car.y.toFixed(0)})`);
  assert.ok(Math.abs(r.car.speed)<.5,'steht');
  assert.ok(r.moved>440&&r.moved<520,`gefahrene Strecke ${r.moved.toFixed(0)} m`);
}
// The seconds end the drive before the road does; the same drive twice goes the same way.
{
  const a=run({x:.5,y:5,angle:0},{seconds:12,wait:1,rest:1}),b=run({x:.5,y:5,angle:0},{seconds:12,wait:1,rest:1});
  assert.ok(a.moved>60&&a.moved<260,`kurze Fahrt ${a.moved.toFixed(0)} m`);
  assert.equal(a.car.x,b.car.x);assert.equal(a.car.y,b.car.y);
}
// Facing the other way it drives the road the other way, to its beginning.
{
  const r=run({x:0,y:150,angle:Math.PI},{seconds:300,wait:1,rest:1});
  assert.ok(Math.hypot(r.car.x-bend[0][0],r.car.y-bend[0][1])<25,`steht am Anfang (${r.car.x.toFixed(0)}, ${r.car.y.toFixed(0)})`);
  assert.ok(r.worst<2.5);
}
// A closed road is driven round until the seconds are over.
{
  const ring={roads:[{closed:true,points:Array.from({length:72},(_,i)=>[80*Math.sin(i*5*Math.PI/180),80-80*Math.cos(i*5*Math.PI/180)])}]};
  const car=placeCar(newCar(defaultCar),{x:0,y:0,angle:Math.PI/2},flat),drive=makeTestDrive(ring,{seconds:60,wait:1,rest:1});
  let worst=0,phase='';
  for(let i=0;i<120*80&&phase!=='done';i++){const input=drive(car,i/120);phase=input.phase;stepCar(car,input,flat,1/120);if(phase==='drive')worst=Math.max(worst,Math.abs(Math.hypot(car.x,car.y-80)-80))}
  assert.equal(phase,'done');assert.ok(worst<2.5,`auf dem Ring, Abstand ${worst.toFixed(2)} m`);
}
// At the end of an open road the drive goes on along the nearest other road within reach.
{
  const first=Array.from({length:11},(_,i)=>[0,i*10]),cross=Array.from({length:31},(_,i)=>[-100+i*10,112]);
  const far={points:[[400,0],[400,100]]};
  const net={roads:[{points:first},{points:cross},far]};
  const car=placeCar(newCar(defaultCar),{x:0,y:2,angle:0},flat),drive=makeTestDrive(net,{seconds:300,wait:1,rest:1});
  let phase='',moved=0,px=car.x,py=car.y;
  for(let i=0;i<120*400&&phase!=='done';i++){const input=drive(car,i/120);phase=input.phase;stepCar(car,input,flat,1/120);moved+=Math.hypot(car.x-px,car.y-py);px=car.x;py=car.y}
  assert.equal(phase,'done');
  assert.ok(Math.abs(car.y-112)<4&&Math.abs(Math.abs(car.x)-150)<60,`steht am Ende der Querstraße (${car.x.toFixed(0)}, ${car.y.toFixed(0)})`);
  assert.ok(moved>200,`weitergefahren, ${moved.toFixed(0)} m`);
}
// Without a road it only waits and rests.
{
  const drive=makeTestDrive({roads:[]},{wait:1,rest:1}),car=placeCar(newCar(defaultCar),{x:0,y:0,angle:0},flat);
  assert.equal(drive(car,0).phase,'wait');assert.equal(drive(car,1.5).gas,false);assert.equal(drive(car,3).phase,'done');
}
assert.equal(driveSeconds('?drive=45'),45);assert.equal(driveSeconds('?drive'),90);assert.equal(driveSeconds('?x=1'),null);
assert.equal(driveSeconds('?drive=5'),10);assert.equal(driveSeconds('?drive=abc'),null);
// A series: the next address, only on this machine.
{
  const {driveNext}=await import('../src/test-drive.js');
  assert.equal(driveNext('?drive=60&then='+encodeURIComponent('http://127.0.0.1:8173/?drive=60')),'http://127.0.0.1:8173/?drive=60');
  assert.equal(driveNext('?drive=60'),null);
  assert.equal(driveNext('?then='+encodeURIComponent('https://example.org/')),null,'keine fremde Seite');
  assert.equal(driveNext('?then=nonsense'),null);
}
console.log('test-drive ok');
