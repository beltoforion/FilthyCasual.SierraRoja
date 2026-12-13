import assert from 'node:assert/strict';
import {makeCourse} from '../src/world.js';
import {makeWaterSystem} from '../src/tsunami.js';
import {createTraffic} from '../src/traffic.js';
import {gradeSection,harbourLanes} from '../src/road-works.js';

const route=makeCourse(),w=route.hydrology=makeWaterSystem(route);
while(!w.water)w.step(0,{storm:true});
const road=route.nearest(671.2,233.8).road,s=901.44,p=road.at(s);
const spread=()=>{
  const z=[-4,0,4].map(a=>w.bedAt(p.x+p.nx*a,p.y+p.ny*a));
  return Math.max(...z)-Math.min(...z);
};
const wetAt=w.wetAt;
w.wetAt=(x,y)=>(x-p.x)*p.nx+(y-p.y)*p.ny>3;
assert.equal(gradeSection(route,road,s),false);
assert.equal(w.earth.tiles.size,0,'Nasser Rand sperrt den gesamten Arbeitsgang');
w.wetAt=wetAt;
assert.ok(spread()>.5);
const traffic=createTraffic(route);
function run(seconds,x,y){
  for(let i=0;i<20*seconds;i++)traffic.step(.05,{x,y,speed:0,angle:0});
}
run(20,671.2,248);
assert.ok(spread()<.01,'Fahrbahnränder in Costa Clara');
assert.ok(traffic.cars.some(c=>c.service));

w.change.fill(-.24);
const x=663,y=-35.3;
assert.ok(route.harbour.deck(x,y)!=null);
for(const lane of harbourLanes())for(let d=0;d<lane.length;d+=.75){
  const q=lane.at(d);
  if(Math.hypot(q.x-x,q.y-y)<8)gradeSection(route,lane,d);
}
assert.ok(Math.abs(w.height(x,y))<.01,'Kai in Puerto del Faro');
w.change.fill(0);

// A controlled crossing on the actual coastal alignment, with dry approaches.
const path=route.nearest(640,490.6).road,centre=path.at(41);
const wet=(x,y)=>Math.abs(y-centre.y)<13&&Math.abs(x-centre.x)<60;
const test=route.hydrology=Object.create(w);
test.wetAt=wet;
test.waterAt=test.levelAt=(x,y)=>wet(x,y)?w.bedAt(x,y)+.5:null;
test.stressAt=()=>30;
assert.equal(route.crossings.plan(path,41),null);
test.stressAt=()=>500;
const plan=route.crossings.plan(path,41);
assert.ok(plan);
test.wetAt=()=>true;
assert.equal(route.crossings.advance(plan,60),false);
assert.equal(plan.progress,0);
test.wetAt=wet;
const bed=w.bedAt(centre.x,centre.y);
run(90,centre.x,centre.y);
assert.equal(route.crossings.built.length,1);
const height=route.decks.height(centre.x,centre.y);
assert.ok(height>bed+.5);
assert.equal(w.bedAt(centre.x,centre.y),bed);
assert.ok(route.crossings.geometry([centre.x,centre.y]).count>0);
const state=structuredClone(w.takeWater());
route.hydrology=w;
w.beginHeal();
assert.equal(route.decks.height(centre.x,centre.y),null);
assert.equal(w.earth.tiles.size,0);
w.restoreWater(state);
while(!w.water)w.step(0,{storm:true});
assert.equal(route.decks.height(centre.x,centre.y),height);
assert.ok(spread()<.01);
