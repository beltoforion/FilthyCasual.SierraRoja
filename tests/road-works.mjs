import assert from 'node:assert/strict';
import {makeCourse} from '../src/world.js';
import {makeWaterSystem} from '../src/tsunami.js';
import {createTraffic} from '../src/traffic.js';
import {makeCrossings} from '../src/road-crossings.js';
import {gradeSection,harbourLanes,makeEarthworks,pavingOffset,makeRoadService} from '../src/road-works.js';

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

// A grader used to pitch down at every tool step on the banked coastal road.
const coastTraffic=createTraffic(route);
let observed=0;
for(let i=0;i<500;i++){
  coastTraffic.step(.05,{x:672.7,y:55,speed:0,angle:0});
  for(const car of coastTraffic.cars)if(car.service&&car.working&&Math.hypot(car.x-672.7,car.y-55)<25){
    observed++;
    assert.ok(Math.abs(car.sp)<.04,'Vorderachse fährt auf der planierten Fahrbahn');
  }
}
assert.ok(observed>100,'Bautrupp fährt durch Costa Clara');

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

// A cooled flow across a gravel road. Work in both directions across a
// tile seam, load an existing save, and bury the pavement under fresh lava.
{
  const earth=makeEarthworks(()=>{}),road={length:90,lane:{half:3,dirt:1},at:s=>({x:0,y:s,nx:1,ny:0})};
  let wet=false,hot=true,h=2;
  const lava={map:{active:true,height:()=>h},molten:x=>hot&&x>2};
  const r={ground:()=>4,lava,hydrology:{earth,wetAt:()=>wet,bedAt:(x,y)=>4+h+earth.sample(x,y),
    grade:cuts=>cuts.forEach(c=>earth.write(...c))}};
  assert.equal(gradeSection(r,road,16),false);
  wet=true;hot=false;
  assert.equal(gradeSection(r,road,16),false);
  assert.equal(earth.tiles.size,0);
  wet=false;
  for(let s=5;s<31;s+=.75)gradeSection(r,road,s);
  const state=structuredClone(earth.tiles);
  for(let s=30.5;s>=5;s-=.75)gradeSection(r,road,s);
  for(const [k,t] of state)assert.deepEqual(earth.tiles.get(k).subarray(pavingOffset),t.subarray(pavingOffset),'identical paint in both directions');
  assert.equal(earth.paved(2.98,16),true);
  assert.equal(earth.paved(3.1,16),false);
  assert.equal(earth.paved(0,41),false);
  assert.equal(earth.sample(0,16),-2);
  earth.restore();
  assert.equal(earth.paved(0,16),false);
  earth.restore(state);
  assert.equal(earth.paved(0,16),true);
  assert.equal(earth.bury(lava),false);
  h+=.5;
  assert.equal(earth.bury(lava),true);
  assert.equal(earth.paved(0,16),false);
  assert.equal(earth.sample(0,16),-2);
  h=0;
  earth.restore();
  gradeSection(r,road,16);
  assert.ok([...earth.tiles.values()].every(t=>t.length===pavingOffset),'ordinary maintenance preserves the old layout');
}

// Camino de la Sabana: a narrow gravel island is level and falls between
// the old 9 m survey points. A returning crew should join both pavements.
{
  const path=route.nearest(205,1314).road,earth=makeEarthworks(()=>{});
  assert.equal(path.lane.name,'Camino de la Sabana');
  const p=path.at(365),station=(x,y)=>365+(y-p.y)*p.nx-(x-p.x)*p.ny;
  const thickness=(x,y)=>{
    const s=station(x,y);
    return s>340&&s<390&&(s<362||s>368)?2:0;
  };
  const lava={map:{active:true,height:thickness},height:thickness,molten:()=>false};
  const r={roads:[path],ground:()=>5,surface:()=>5,lava,nearest:()=>({}),decks:{height:()=>null}};
  const w=r.hydrology={cycle:{},earth,wetAt:()=>false,waterAt:()=>null,
    bedAt:(x,y)=>5+thickness(x,y)+earth.sample(x,y),grade:cuts=>cuts.forEach(c=>earth.write(...c))};
  for(let s=340;s<=390;s+=.75)if(s<362||s>368)gradeSection(r,path,s);
  assert.equal(earth.paved(p.x,p.y),false);
  const vehicles=[],place=c=>Object.assign(c,c.path.at(c.s));
  const service=makeRoadService(r,vehicles,place,1);
  for(let i=0;i<600;i++){
    service.update(.05,{x:0,y:0});
    for(const c of vehicles){c.s+=c.dir*.15;place(c)}
  }
  for(let s=358;s<=372;s+=.25){
    const q=path.at(s);
    assert.ok(earth.paved(q.x,q.y),'continuous asphalt at '+s);
  }
  const outside=path.at(325);
  assert.equal(earth.paved(outside.x,outside.y),false,'leave the rest of the gravel route alone');

  // A persistent pool covers only the edge. Leave its bed untouched,
  // span it from dry ground, and refuse construction on a hot approach.
  const wet=(x,y)=>Math.abs(station(x,y)-365)<3&&(x-p.x)*p.nx+(y-p.y)*p.ny>1;
  w.wetAt=wet;w.waterAt=(x,y)=>wet(x,y)?5.6:null;w.stressAt=(x,y)=>wet(x,y)?90:0;
  r.crossings=makeCrossings(r);
  r.decks.height=r.crossings.height;
  assert.equal(gradeSection(r,path,365),false);
  const span=r.crossings.plan(path,365);
  assert.ok(span);
  lava.molten=()=>true;
  assert.equal(r.crossings.ready(span),false);
  lava.molten=()=>false;
  const bedBefore=structuredClone(earth.tiles);
  // Park a queue on the normal launch side. The other bank is clear.
  const crew=Array.from({length:10},(_,i)=>path.at(span.from-3-6*i));
  const bridgeService=makeRoadService(r,crew,place,1);
  for(let i=0;i<800&&!r.crossings.built.length;i++){
    bridgeService.update(.05,{x:196,y:1288});
    for(const c of crew)if(c.span)assert.equal(c.dir,-1,'approach from the free bank');
    for(const c of crew)if(c.speed>0){c.s+=c.dir*.15;place(c)}
  }
  assert.ok(r.decks.height(p.x,p.y)>5.6);
  assert.deepEqual(earth.tiles,bedBefore,'a crossing leaves the wet bed untouched');
}
