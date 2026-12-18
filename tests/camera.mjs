import assert from 'node:assert/strict';
import {makeCourse} from '../src/world.js';
import {resetVehicle} from '../src/physics.js';
import {makeLocations} from '../src/locations.js';
import {cameraTarget,cameraFrame} from '../src/camera.js';

const route=makeCourse();
const {locations,photoLocations}=makeLocations(route);
assert.equal(locations.length,19,'Reiseziele auf der Weltkarte');
assert.equal(photoLocations.size,67,'Fotostationen');
for(const key of ['#promenade','#helados','#cafe-clara','#surf','#seebruecke','#cortijo','#cortijo-noche'])
  assert.ok(photoLocations.has(key),key);
const {x,y,angle}=locations.find(p=>p.name==='La Grieta');
assert.deepEqual(photoLocations.get('#spalte'),{x,y,angle},'La Grieta hat denselben Blickwinkel bei Reise und Foto');
for(const place of [...locations,...photoLocations.values()])
  for(const key of ['x','y','angle'])assert.ok(Number.isFinite(place[key]),key);
assert.equal(photoLocations.get('#gewitter').weather,'storm');
assert.equal(locations[5].name,'Valle del Granito');

const near=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<=eps,`${a} ≠ ${b}`);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function view(spawn,mode,move=0){
  const vehicle={headlights:true};
  resetVehicle(vehicle,route,spawn);
  vehicle.x+=move;
  const target=cameraTarget({vehicle,mode,follow:spawn.angle,radius:5.8,spawn,route});
  return {vehicle,target,frame:cameraFrame(target.eye,target.target,target.fov,false)};
}

const nord=photoLocations.get('#puerto-sol-nord');
for(const mode of [0,1,2]){
  const {frame}=view(nord,mode);
  near(Math.hypot(...frame.forward),1);
  near(dot(frame.right,frame.forward),0);
  near(dot(frame.up,frame.forward),0);
  assert.ok(frame.eye[2]>=route.surface(frame.eye[0],frame.eye[1])+.25-1e-9);
}
{
  const {vehicle,frame}=view(nord,0);
  near(Math.hypot(frame.eye[0]-vehicle.x,frame.eye[1]-vehicle.y),Math.hypot(2.95,5.65));
}
{
  const framed={...locations[5],framedView:true};
  assert.ok(!photoLocations.has('#tunnel-view'));
  assert.equal(view(framed,2,20).target.fov,1.04);
  assert.ok(view(framed,2,0).target.fov<1.04);
}
{
  const {target}=view(nord,1);
  assert.equal(cameraFrame(target.eye,target.target,target.fov,true).fov,target.fov+.28);
}
console.log('Fotostandorte, Weltkarten-Orte und alle drei Kameras geprüft.');
