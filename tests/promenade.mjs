import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,elevation} from '../src/world.js';
import {makeLocations} from '../src/locations.js';
import {coastRoad,shoreline} from '../src/regions.js';
import {pier,shops,shopAccess,reefs,walkHeight} from '../src/promenade-plan.js';
import {resetVehicle,resetBoat,stepVehicle} from '../src/physics.js';
import {waterLee,waterDepth} from '../src/boat-physics.js';

const route=makeCourse(),v={};
makeLandscape(route);
route.seaClock=0;route.seaRough=0;
function advance(done,check){
  for(let n=0;n<1200&&!done();n++){
    route.seaClock+=1/120;
    stepVehicle(v,{gas:true,steer:0},route,1/120);
    check();
  }
  assert.ok(done(),JSON.stringify([v.x,v.y,v.z]));
}
const obstacles=Array.from(route.obstacles.values()).flat();
for(const s of shops){
  const {door,start,end,z,foot}=shopAccess(s,elevation);
  assert.ok(start<end&&shoreline(s.y)-start>30);
  assert.ok(route.rainShelters.some(([x0,y0,x1,y1,h])=>
    x0===door-s.w&&x1===door+s.porch&&y0===s.y-s.d/2&&y1===s.y+s.d/2&&h>z+s.h),
    s.sign+' roof including porch');
  for(const o of obstacles){
    if(o.x<door+.5||o.x>end)continue;
    assert.ok(Math.abs(o.y-s.y)-o.r>=1.85,s.sign+' clear entrance at '+o.x+','+o.y);
  }
  if(s.porch)assert.ok(obstacles.some(o=>Math.abs(o.x-door-s.porch)<.3&&Math.abs(o.y-s.y)<s.d/2),
    s.sign+' porch posts');
  for(let i=0;i<=10;i++){
    const t=i*.1;
    assert.ok(Math.abs(route.surface(start+(end-start)*t,s.y)-(z+(foot-z)*t))<.04);
  }
}
for(const y of [145,157,200,220,267,300])
  assert.ok(Math.abs(route.surface(coastRoad(y)+9,y)-walkHeight(y,9,elevation))<.05);
const {photoLocations}=makeLocations(route);
resetVehicle(v,route,photoLocations.get('#promenade'));
advance(()=>v.y<254,()=>assert.ok(Math.abs(v.x-672.45)<.5,'freie Fahrt am Laubsaum'));
resetVehicle(v,route,{x:668,y:pier.y,angle:Math.PI/2});
advance(()=>v.x>pier.head+6,()=>{
  assert.ok(!v.afloat&&!v.recovered);
  if(v.x>pier.x+3)assert.ok(Math.abs(v.z-route.decks.height(v.x,v.y))<.24);
});
for(const r of reefs){
  assert.ok(waterLee(route,r.x-17,r.y)>.8);
  assert.equal(waterLee(route,r.x+10,r.y),0);
  assert.ok(route.waterSolid(r.x,r.y,.5,0));
}
assert.ok(route.waterSolid(720,216.4,.1,0));
assert.ok(route.waterSolid(723,216.08,.5,3.85));
assert.equal(waterLee(route,723,220),0);
assert.ok(waterDepth(route,723,220)>.6);
resetBoat(v,route,{x:723,y:205,angle:0});
advance(()=>v.y>232,()=>assert.ok(v.afloat&&!v.recovered&&Math.abs(v.x-723)<.5,'Durchfahrt unter der Seebrücke'));
console.log('Costa Clara, Ladenrampen, Steg, Durchfahrt und Wellenbrecher geprüft');
