import assert from 'node:assert/strict';
import {resetVehicle,resetBoat,stepVehicle} from '../src/physics.js';
import {morphSpec} from '../src/sports-car.js';
import {overlapsHeight} from '../src/collision.js';

// A straight run on the same road, dry and flooded. Heights are absolute.
const roadZ=8,spawn={x:0,y:-4,angle:0};
function cross(source,{bottom=0,top=.75,jump=false,flood=0,sport=false}={}){
  const route={surface:()=>roadZ,nearest:()=>({d:0}),obstacles:new Map()};
  const o={x:0,y:0,r:.45,bottom:roadZ+bottom,top:roadZ+top};
  if(source==='fixed')route.obstacles.set('0,0',[o]);
  if(source==='wild')route.wilds={obstaclesNear:(x,y,r,visit)=>visit(o)};
  if(source==='inland'){
    route.waterSolids=[o];
    route.obstacles.set('0,0',[o]);
  }
  if(source==='traffic')route.traffic=[{x:0,y:0,z:o.bottom,height:top-bottom,sin:0,cos:1}];
  const v={};
  if(flood){
    route.tsunami={levelAt:()=>roadZ+flood,current:()=>false};
    resetBoat(v,route,spawn);
  }else{
    resetVehicle(v,route,spawn);
    if(sport)v.spec=morphSpec(1);
    if(jump){v.z+=2;v.vz=2;v.airborne=true}
  }
  v.vy=22;
  for(let i=0;i<48;i++)stepVehicle(v,{steer:0},route,1/120);
  assert.equal(v.afloat,!!flood);
  assert.ok(!v.recovered);
  return v.y;
}
for(const source of ['fixed','wild']){
  assert.ok(cross(source)<0,source+' stops a grounded car');
  assert.ok(cross(source,{jump:true})>3,source+' can be jumped');
  assert.ok(cross(source,{jump:true,top:5})<0,source+' still stops the car above ground');
}
for(const source of ['fixed','wild','inland']){
  assert.ok(cross(source,{flood:2})>3,source+' is submerged');
  assert.ok(cross(source,{flood:2,top:1.9})<0,source+' catches the keel below the waterline');
  assert.ok(cross(source,{flood:2,bottom:4,top:5})>3,source+' clears the boat overhead');
}
assert.ok(cross('fixed',{bottom:1.3,top:2})<0);
assert.ok(cross('fixed',{bottom:1.3,top:2,sport:true})>3);
assert.ok(cross('traffic',{top:1.4})<0);
assert.ok(cross('traffic',{top:1.4,jump:true})>3);
assert.ok(cross('traffic',{bottom:6,top:8})>3);
assert.equal(overlapsHeight({bottom:1,top:2},2,3),false);
assert.equal(overlapsHeight({bottom:1,top:2},0,1),false);
console.log('Collision heights checked on the road, in the air and afloat.');
