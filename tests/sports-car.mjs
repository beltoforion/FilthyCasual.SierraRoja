// The sports car is a second record for every splat of the rally car: same
// count, valid records, wheels carried with their hubs, arches clear of the tyres.
import assert from 'node:assert/strict';
import {makePlayerCar,sportsWheelLayout,sportsWheelbase,morphPivots,morphSpec,sportsLamp} from '../src/sports-car.js';
import {makeRallyCar} from '../src/rally.js';
import {wheelLayout,wheelbase,wheelRadius,writeWheelPoses} from '../src/wheels.js';
import {defaultCar} from '../src/vehicle-model.js';
import {packSplat} from '../src/engine/splat-format.js';

const car=makePlayerCar(),m=car.morph;
assert.equal(m.length,car.count*16,'one target record per rally splat');
assert.equal(car.count,makeRallyCar().count,'the rally car keeps its splats');
const parts=car.parts.reduce((n,p)=>n+p.count,0);
assert.equal(parts,car.body.count,'the named parts cover the body');

// Every record is valid: finite, positive axes, unit rotation, opacity and colour in range.
const materials=new Map();
for(let i=0;i<car.count;i++){
  const k=i*16;
  for(let j=0;j<16;j++)assert.ok(Number.isFinite(m[k+j]),`splat ${i} field ${j}`);
  assert.ok(m[k+3]>=0&&m[k+3]<=1,`opacity of ${i}`);
  for(let j=4;j<7;j++)assert.ok(m[k+j]>0&&m[k+j]<25,`axis of ${i}`);
  assert.ok(Math.abs(Math.hypot(m[k+8],m[k+9],m[k+10],m[k+11])-1)<1e-4,`rotation of ${i}`);
  for(let j=12;j<15;j++)assert.ok(m[k+j]>=0&&m[k+j]<=1,`colour of ${i}`);
  if(m[k+3]>.05)materials.set(m[k+15],(materials.get(m[k+15])??0)+1);
}
// The lamps keep working in the sports car: lenses, reflectors, beams and brake glow.
for(const [material,name] of [[1,'tail lamp lens'],[2,'headlamp reflector'],[3,'headlamp beam'],[4,'brake glow'],[12,'paint'],[13,'screen'],[14,'side glass']])
  assert.ok(materials.get(material)>0,`sports car has ${name}`);
assert.ok(Math.abs(sportsLamp[0]-.696)<.05&&sportsLamp[1]>2&&sportsLamp[2]<.7,'the main lamps sit low in the long nose');

// Wheelbases and pivots of both cars.
const span=layout=>layout[0].pivot[1]-layout[2].pivot[1];
assert.ok(Math.abs(span(wheelLayout)-wheelbase)<1e-9,'rally wheelbase');
assert.ok(Math.abs(span(sportsWheelLayout)-sportsWheelbase)<1e-9,'sports wheelbase');
assert.ok(Math.abs(sportsWheelbase-2.75)<1e-9&&Math.abs(wheelbase-2.60)<1e-9);
const half=morphPivots(.5);
morphPivots(0).forEach((p,i)=>assert.deepEqual(p,wheelLayout[i].pivot));
morphPivots(1).forEach((p,i)=>p.forEach((v,k)=>assert.ok(Math.abs(v-sportsWheelLayout[i].pivot[k])<1e-12)));
half.forEach((p,i)=>p.forEach((v,k)=>assert.ok(Math.abs(v-(wheelLayout[i].pivot[k]+sportsWheelLayout[i].pivot[k])/2)<1e-12)));
const pose=new Float32Array(64);writeWheelPoses(pose,null,morphPivots(1));
sportsWheelLayout.forEach((w,i)=>assert.ok(Math.abs(pose[16*i+13]-w.pivot[1])<1e-6,'wheel pose at the sports hub'));

// Wheel splats move rigidly with their hubs.
const rally=new Float32Array(car.count*16);
for(let i=0;i<car.count;i++)packSplat(rally,i,car.data,i,1);
car.wheels.forEach((w,i)=>{
  const from=wheelLayout[i].pivot,to=sportsWheelLayout[i].pivot;
  for(let n=w.first;n<w.first+w.count;n+=7)for(let k=0;k<3;k++)
    assert.ok(Math.abs((m[n*16+k]-to[k])-(rally[n*16+k]-from[k]))<1e-5,'wheel splat keeps its place on the hub');
});

// The arches fit the unchanged tyres in both cars.
for(const [records,layout] of [[rally,wheelLayout],[m,sportsWheelLayout]]){
  for(const p of car.parts.filter(p=>p.name==='arches'))for(let i=p.first;i<p.first+p.count;i++){
    const k=i*16,y=records[k+1],z=records[k+2];
    const hub=layout.reduce((a,b)=>Math.abs(b.pivot[1]-y)<Math.abs(a.pivot[1]-y)?b:a);
    assert.ok(Math.hypot(y-hub.pivot[1],z-hub.pivot[2])>wheelRadius+.02,'arch clear of the tyre');
  }
}

// The driving model follows the shape.
assert.equal(morphSpec(0),defaultCar);
assert.equal(morphSpec(1).wheelbase,sportsWheelbase);
assert.deepEqual(morphSpec(1).wheels.map(w=>w.y),sportsWheelLayout.map(w=>w.pivot[1]));
assert.ok(morphSpec(.5).wheelbase>wheelbase&&morphSpec(.5).wheelbase<sportsWheelbase);
assert.ok(morphSpec(1).footprint[0]>1.17);
console.log(`Sportwagen: ${car.count} Splats mit je einem Ziel, Radstand ${wheelbase} → ${sportsWheelbase} m, Radkästen frei, Lampen vorhanden.`);
