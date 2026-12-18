import assert from 'node:assert/strict';
import {makeCourse,elevation} from '../src/world.js';
import {inlandWater,inlandLevel,waterRegions,shoreAt} from '../src/waters.js';
import {shoreline} from '../src/regions.js';
import {streamCells} from '../src/streams.js';
import {tsunamiGrid} from '../src/tsunami-flow.js';
import {resetBoat,stepVehicle,settleBoat} from '../src/physics.js';
import {makeWaterSystem} from '../src/tsunami.js';
import {makeHealWave} from '../src/heal.js';

const route=makeCourse(),mouths=new Set(),down=new Map();
let length=0;
for(const line of route.streams){
  assert.ok(line[0].x< -2000&&line[0].level>0);
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i];
    assert.ok(a.level>b.level&&b.q>=a.q);
    down.set(a,b);
    length+=Math.hypot(b.x-a.x,b.y-a.y);
    for(let j=0;j<12;j++){
      const x=a.x+(b.x-a.x)*j/12,y=a.y+(b.y-a.y)*j/12;
      const w=inlandWater(x,y),near=route.nearest(x,y);
      assert.ok(w&&w.flow[0]*(b.x-a.x)+w.flow[1]*(b.y-a.y)>0,'continuous downstream current');
      if(near.d>near.half+7)assert.ok(elevation(x,y)<w.level,'open stream bed under the water');
    }
  }
}
for(const [head] of route.streams){
  let p=head;
  while(down.has(p))p=down.get(p);
  assert.ok(p.x>=shoreline(p.y)&&p.level===0);
  mouths.add(p);
}
assert.equal(mouths.size,1);
assert.ok(length>10000);
const {nx,ny}=tsunamiGrid;
const channels=streamCells(route.streams,tsunamiGrid,new Float32Array(nx*ny));
const todo=[channels.keys().next().value],seen=new Set(todo);
for(const k of todo)for(const j of [k-1,k+1,k-nx,k+nx]){
  if(channels.has(j)&&!seen.has(j)){seen.add(j);todo.push(j)}
}
assert.equal(seen.size,channels.size,'no gaps on the four-neighbour water grid');
const bars=waterRegions().at(-1).sandbars;
assert.ok(bars.length>0);
for(const {x,y,grade} of bars){
  assert.ok(grade<=.005&&shoreAt(x,y).sand>.5);
}
assert.ok(bars.some(({x,y})=>elevation(x,y)>shoreAt(x,y).level+.1));

// A resting boat must survive a reset on a lake but become a car on
// land, including after a saved flood loads and subsequently drains.
route.waters=[inlandLevel];
const water=route.hydrology=route.tsunami=makeWaterSystem(route);
const heal=route.heal=makeHealWave([water]);
const v={},spot={x:416,y:0,angle:.5};
const depth=new Float32Array(nx*ny).fill(3),zero=new Float32Array(nx*ny);
const air=new Float32Array(Math.ceil(nx/8)*Math.ceil(ny/8));
water.restoreWater({depth,soil:zero,snow:zero,wetTime:zero,quietTime:zero,vapour:air,cloud:air,wetness:air});
while(!water.water)water.step(0);
resetBoat(v,route,spot);
assert.equal(settleBoat(v,route),false);
heal.start(v.x,v.y);
assert.equal(settleBoat(v,route,true),true);
assert.ok(!v.afloat&&v.placed&&Math.abs(v.z-route.surface(v.x,v.y)-v.spec.ride)<.02);
assert.equal(v.angle,spot.angle);
heal.finish();
for(const spawn of [{x:-600,y:-1200,angle:0},{x:835,y:160,angle:1}]){
  resetBoat(v,route,spawn);heal.start(v.x,v.y);
  assert.equal(settleBoat(v,route,true),false);
  assert.ok(v.afloat);heal.finish();
}
let stage=12;
route.tsunami={levelAt:()=>stage,current:()=>false};
resetBoat(v,route,spot);
stage=null;
stepVehicle(v,{},route,1/120);
assert.ok(!v.afloat&&v.throttle===0);
console.log(route.streams.length,'springs,',Math.round(length),'m,',bars.length,'bars, reset and dry landing passed');
