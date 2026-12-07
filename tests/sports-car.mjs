// The sports car is a second record for every splat of the rally car: same
// count, valid records, wheels around their hubs, body clear of the tyres.
import assert from 'node:assert/strict';
import {makePlayerCar,sportsWheelLayout,sportsWheelbase,morphPivots,morphSpec,sportsLamp,sportsPopupLamp,popupAngle,morphTexels,carMorphShader} from '../src/sports-car.js';
import {makeRallyCar} from '../src/rally.js';
import {wheelLayout,wheelbase,wheelRadius,writeWheelPoses} from '../src/wheels.js';
import {defaultCar} from '../src/vehicle-model.js';
import {packSplat} from '../src/engine/splat-format.js';

const car=makePlayerCar(),m=car.morph,F=morphTexels*4;
assert.equal(m.length,car.count*F,'one target record per rally splat');
assert.equal(car.count,makeRallyCar().count,'the rally car keeps its splats');
const parts=car.parts.reduce((n,p)=>n+p.count,0);
assert.equal(parts,car.body.count,'the named parts cover the body');

// Every record is valid: finite, positive axes, unit rotation, opacity and colour in range.
const materials=new Map();
for(let i=0;i<car.count;i++){
  const k=i*F;
  for(let j=0;j<F;j++)assert.ok(Number.isFinite(m[k+j]),`splat ${i} field ${j}`);
  assert.ok(m[k+3]>=0&&m[k+3]<=1,`opacity of ${i}`);
  for(let j=4;j<7;j++)assert.ok(m[k+j]>0&&m[k+j]<25,`axis of ${i}`);
  assert.ok(Math.abs(Math.hypot(m[k+8],m[k+9],m[k+10],m[k+11])-1)<1e-4,`rotation of ${i}`);
  for(let j=12;j<15;j++)assert.ok(m[k+j]>=0&&m[k+j]<=1,`colour of ${i}`);
  if(m[k+3]>.05)materials.set(m[k+15],(materials.get(m[k+15])??0)+1);
}
// The lamps keep working in the sports car: lenses, reflectors, beams and brake glow.
for(const [material,name] of [[1,'tail lamp lens'],[2,'headlamp reflector'],[3,'headlamp beam'],[4,'brake glow'],[12,'paint'],[13,'screen'],[14,'side glass']])
  assert.ok(materials.get(material)>0,`sports car has ${name}`);
assert.ok(Math.abs(sportsLamp[0]-.55)<.05&&sportsLamp[1]>2&&sportsLamp[2]<.5,'the lamps sit in the black band under the nose');

// Wheelbases and pivots of both cars.
const span=layout=>layout[0].pivot[1]-layout[2].pivot[1];
assert.ok(Math.abs(span(wheelLayout)-wheelbase)<1e-9,'rally wheelbase');
assert.ok(Math.abs(span(sportsWheelLayout)-sportsWheelbase)<1e-9,'sports wheelbase');
assert.ok(Math.abs(sportsWheelbase-2.50)<1e-9&&Math.abs(wheelbase-2.60)<1e-9);
const half=morphPivots(.5);
morphPivots(0).forEach((p,i)=>assert.deepEqual(p,wheelLayout[i].pivot));
morphPivots(1).forEach((p,i)=>p.forEach((v,k)=>assert.ok(Math.abs(v-sportsWheelLayout[i].pivot[k])<1e-12)));
half.forEach((p,i)=>p.forEach((v,k)=>assert.ok(Math.abs(v-(wheelLayout[i].pivot[k]+sportsWheelLayout[i].pivot[k])/2)<1e-12)));
const pose=new Float32Array(64);writeWheelPoses(pose,null,morphPivots(1));
sportsWheelLayout.forEach((w,i)=>assert.ok(Math.abs(pose[16*i+13]-w.pivot[1])<1e-6,'wheel pose at the sports hub'));

// Wheel splats stay on their wheel: within the tyre around the sports hub.
const rally=new Float32Array(car.count*16);
for(let i=0;i<car.count;i++)packSplat(rally,i,car.data,i,1);
car.wheels.forEach((w,i)=>{
  const to=sportsWheelLayout[i].pivot;
  for(let n=w.first;n<w.first+w.count;n++){
    const k=n*F;
    assert.ok(Math.hypot(m[k+1]-to[1],m[k+2]-to[2])<wheelRadius+.01,'wheel splat inside the tyre');
    assert.ok(Math.abs(m[k]-to[0])<.2,'wheel splat within the tyre width');
  }
});

// The rally arches fit the tyres; no visible sports body splat reaches into a tyre.
for(const p of car.parts.filter(p=>p.name==='arches'))for(let i=p.first;i<p.first+p.count;i++){
  const k=i*16,y=rally[k+1],z=rally[k+2];
  const hub=wheelLayout.reduce((a,b)=>Math.abs(b.pivot[1]-y)<Math.abs(a.pivot[1]-y)?b:a);
  assert.ok(Math.hypot(y-hub.pivot[1],z-hub.pivot[2])>wheelRadius+.02,'rally arch clear of the tyre');
}
for(let i=0;i<car.body.count;i++){
  const k=i*F;
  if(m[k+3]<.05||m[k+15]===3||m[k+15]===4)continue;
  for(const w of sportsWheelLayout){
    const [x,y,z]=w.pivot;
    if(Math.sign(m[k])!==Math.sign(x)||Math.abs(Math.abs(m[k])-Math.abs(x))>.16)continue;
    assert.ok(Math.hypot(m[k+1]-y,m[k+2]-z)>wheelRadius+.015,`sports body splat ${i} clear of the tyre`);
  }
}

// Like pairs with like: rally glass becomes sports glass, rally paint sports
// paint; the roof lamps have no partner and only shrink away.
const share=(from,to)=>{let n=0,hit=0;for(let i=0;i<car.body.count;i++){const k=i*F;
  if(m[k+7]>.5||!from.includes(rally[i*16+15]))continue;n++;if(to.includes(m[k+15]))hit++}return hit/n};
assert.ok(share([13,14],[13,14])>.75,'glass pairs with glass');
assert.ok(share([12],[12])>.6,'paint pairs with paint as far as the sports car has paint');
const roof=car.parts.find(p=>p.name==='roofLamps');
for(let i=roof.first;i<roof.first+roof.count;i++)assert.ok(m[i*F+7]>.5,'roof lamps have no partner');

// Round 3: paired body splats carry the mean travel of their neighbours at
// both ends (flag 1, or 2 for the door roundel that fades into the paint);
// rally decals and roof lamps sink early (type 2); the roof lamps sink straight
// down the normal onto the painted body, not across the glass.
let paired=0,flows=0,sinking=0;
for(let i=0;i<car.body.count;i++){
  const k=i*F;
  if(m[k+7]===0&&m[k+23]>.5){paired++;if(m[k+23]===1||m[k+23]===2)flows++}
  if(m[k+7]===2)sinking++;
}
assert.ok(paired>car.body.count*.4,'most of the body travels with its neighbours');
assert.equal(flows,paired);
let straight=0;
for(let i=roof.first;i<roof.first+roof.count;i++){
  const k=i*F;
  assert.equal(m[k+7],2,'roof lamps sink early');
  // The point it sinks to lies below it, not off to the side.
  const d=[m[k+16]-rally[i*16],m[k+17]-rally[i*16+1],m[k+18]-rally[i*16+2]];
  if(d[2]<=1e-6&&Math.hypot(d[0],d[1])<Math.abs(d[2])+.05)straight++;
}
assert.ok(straight>.99*roof.count,'roof lamps sink straight into the roof');
assert.ok(sinking>=roof.count);
// The pop-up lids: some sports splats turn about a hinge on the bonnet; the
// lamp faces and wells under them are marked to show only with the lights.
let lids=0,faces=0,wells=0;
for(let i=0;i<car.body.count;i++){const h=m[i*F+19];if(h>9)faces++;else if(h>0)lids++;else if(h<0)wells++}
assert.ok(lids>100&&faces>50&&wells>20,`pop-up lamps ${lids} ${faces} ${wells}`);
// Raised, the lamps of the pods look down the road, not into the sky, and the
// beams start at them, above the bonnet.
let lamps=0;
for(let i=0;i<car.body.count;i++){
  const k=i*F;
  if(!(m[k+19]>9&&m[k+15]===2&&m[k+3]>.05))continue;
  const [w,x,y,z]=[m[k+8],m[k+9],m[k+10],m[k+11]],n=[2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)];
  const c=Math.cos(popupAngle),s=Math.sin(popupAngle),ny=c*n[1]-s*n[2],nz=s*n[1]+c*n[2];
  assert.ok(Math.abs(ny)>.99&&Math.abs(nz)<.1,`raised pop-up lamp ${i} faces forward`);
  lamps++;
}
assert.ok(lamps>100,`pop-up lamps ${lamps}`);
assert.ok(sportsPopupLamp[2]>.65&&Math.abs(sportsPopupLamp[1]-1.74)<.05,'the light comes from the raised lenses');
const beam=car.parts.filter(p=>p.name==='beam');
for(const p of beam){
  let near=Infinity;
  for(let i=p.first;i<p.first+p.count;i++)near=Math.min(near,Math.hypot(m[i*F]-p.side*sportsPopupLamp[0],m[i*F+1]-sportsPopupLamp[1],m[i*F+2]-sportsPopupLamp[2]));
  assert.ok(near<.05,'the beam starts at the raised lens');
}
// Records run over texture rows: the shader fetches every texel on its own.
assert.ok(carMorphShader.includes('morphTexel(k+5)')&&!carMorphShader.includes('uv+ivec3(5'));

// The driving model follows the shape.
assert.equal(morphSpec(0),defaultCar);
assert.equal(morphSpec(1).wheelbase,sportsWheelbase);
assert.deepEqual(morphSpec(1).wheels.map(w=>w.y),sportsWheelLayout.map(w=>w.pivot[1]));
assert.ok(Math.abs(morphSpec(.5).wheelbase-(wheelbase+sportsWheelbase)/2)<1e-9);
assert.ok(morphSpec(1).footprint[0]>1.17);
console.log(`Sportwagen: ${car.count} Splats mit je einem Ziel, Radstand ${wheelbase} → ${sportsWheelbase} m, Räder frei, Lampen vorhanden.`);
