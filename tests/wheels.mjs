import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeRallyCar} from '../src/rally.js';
import {exportRallyPly} from '../src/rally-ply.js';
import {newWheelState,advanceWheels,writeWheelPoses,wheelRadius,wheelbase,wheelLayout} from '../src/wheels.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';
import {makeCourse} from '../src/world.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} ≠ ${b}`);
const car=makeRallyCar();
assert.equal(car.body.count,car.wheels[0].first);
let end=car.body.count;
for(const wheel of car.wheels){
  assert.equal(wheel.first,end);end+=wheel.count;
  for(let i=wheel.first;i<end;i++){
    const k=15*i;
    assert.ok(Math.abs(car.data[k]-wheel.pivot[0])<.17);
    assert.ok(Math.hypot(car.data[k+1]-wheel.pivot[1],car.data[k+2]-wheel.pivot[2])<wheelRadius);
  }
}
assert.equal(end,car.count);
// The black diagonal of a seven climbs towards the viewer's right on both
// exterior doors. Sample its painted splats in the coordinate frame of each side.
for(const side of [-1,1]){
  let low=0,high=0,nLow=0,nHigh=0,pillar=0;
  for(let i=0;i<car.body.count;i++){
    const k=15*i,d=car.data,x=d[k],y=d[k+1],z=d[k+2];
    if(Math.sign(x)!==side)continue;
    if(Math.abs(d[k+3]-.014)<.00001&&Math.abs(d[k+4]-.019)<.00001&&z>=.939&&z<1.46){
      assert.ok(Math.abs(y-(-.565-.145*(z-.53)))<.003);
      pillar++;
    }
    if(Math.abs(d[k+3]-.011)>.00001||Math.abs(d[k+4]-.012)>.00001||d[k+6]>.20)continue;
    if(z>.625&&z<.67){low+=side*(y-.11);nLow++}
    if(z>.735&&z<.768){high+=side*(y-.11);nHigh++}
  }
  assert.ok(pillar>24&&nLow>2&&nHigh>2&&high/nHigh>low/nLow+.025,'Türkante, B-Säule und lesbare Sieben');
}
const state=newWheelState(),m=new Float32Array(64);
advanceWheels(state,wheelRadius*Math.PI/2,0,0,0);
writeWheelPoses(m,state);
for(let i=0;i<4;i++){
  close(state.rotation[i],Math.PI/2);
  close(m[i*16+9],1); // The top of the tyre advances towards +Y.
}
// A sprung wheel moves straight up into its arch and keeps turning about its
// own hub: the pose keeps the hub of the wheel model as the centre of rotation
// and carries the spring travel beside it (the shader reads both).
{
  const sprung=newWheelState(),pose=new Float32Array(64);
  sprung.travel=new Float64Array([.08,-.05,.03,0]);
  for(const turn of [0,.7,Math.PI/2,2.9]){
    sprung.rotation.fill(turn);
    writeWheelPoses(pose,sprung);
    for(let i=0;i<4;i++){
      const [x,y,z]=wheelLayout[i].pivot,o=16*i;
      // The hub of the wheel model, as the shader places it: R*(p-pivot)+pivot+travel.
      const d=[x-pose[o+12],y-pose[o+13],z-pose[o+14]];
      const hub=[0,1,2].map(k=>pose[o+k]*d[0]+pose[o+4+k]*d[1]+pose[o+8+k]*d[2]+pose[o+12+k]+(k===2?pose[o+15]:0));
      close(hub[0],x);close(hub[1],y);close(hub[2],z+sprung.travel[i]);
    }
  }
}
advanceWheels(state,-wheelRadius*Math.PI/2,0,0,0);
for(const a of state.rotation)close(a,0);
advanceWheels(state,0,0,0,1/4.5);
assert.ok(state.steering[1]>state.steering[0]&&state.steering[0]>0);
close(wheelbase/Math.tan(state.steering[0])+wheelLayout[0].pivot[0],4.5);
close(wheelbase/Math.tan(state.steering[1])+wheelLayout[1].pivot[0],4.5);
close(state.steering[2],0);close(state.steering[3],0);
advanceWheels(state,.1,0,.1/4.5,1/4.5);
assert.ok(state.rotation[0]>state.rotation[1]&&state.rotation[2]>state.rotation[3]);
const rear=[state.rotation[2],state.rotation[3]];
advanceWheels(state,.1,0,0,0,true);
close(state.rotation[2],rear[0]);close(state.rotation[3],rear[1]);

const route=makeCourse(),v={};resetVehicle(v,route);
for(let i=0;i<120;i++)stepVehicle(v,{steer:1},route,1/120);
assert.ok(v.wheels.steering[1]>.5);close(v.wheels.rotation[1],0);
for(let i=0;i<30;i++)stepVehicle(v,{gas:true,steer:0},route,1/120);
assert.ok(v.wheels.rotation.every(a=>a>0));
resetVehicle(v,route);
for(let i=0;i<60;i++)stepVehicle(v,{brake:true,steer:0},route,1/120);
assert.ok(v.wheels.rotation.every(a=>a<0));

const bytes=new Uint8Array(await exportRallyPly(car).arrayBuffer());
assert.deepEqual(bytes,new Uint8Array(await readFile(new URL('../models/rallye-07.ply',import.meta.url))));
const prefix=new TextDecoder().decode(bytes.subarray(0,2000));
const bodyOffset=prefix.indexOf('end_header\n')+'end_header\n'.length;
const vertices=Number(prefix.match(/element vertex (\d+)/)[1]);
assert.equal(bytes.length-bodyOffset,vertices*57);
const parts=new Set();
for(let at=bodyOffset+56;at<bytes.length;at+=57)parts.add(bytes[at]);
assert.deepEqual([...parts],[0,1,2,3,4]);
console.log('Vier Radgruppen, Abrollrichtung, Ackermann-Lenkung, Stillstand, Handbremse, Rückwärtsfahrt und PLY-Export geprüft.');

{ // Keep close tyre smoke separate from solid debris and other effects using the same pool.
  const {makeWheelDust,dustLimit}=await import('../src/wheel-dust.js');
  const dust=makeWheelDust(()=>[.5,.4,.3]);
  const car={x:0,y:0,vx:0,vy:0,frame:[1,0,0,0,1,0],spec:{wheels:[{x:0,y:0}]},
    ground:[0],load:[1],wheels:{slip:[0],spin:[11]}};
  dust.burst('clod',20,0,1,0,0,0,[.4,.3,.2]);
  dust.emit(car,.125);
  dust.step(.1);
  const {clouds,count,records}=dust.pack();
  assert.ok(clouds>0&&count===clouds+1);
  assert.ok(records[0]<1&&records[clouds*16]>19);
  for(let i=0;i<dustLimit;i++)dust.burst('smoke',0,0,0,0,0,0,[.4,.4,.4]);
  assert.equal(dust.pack().clouds,0,'recycled slots must lose their old foreground flag');
}
