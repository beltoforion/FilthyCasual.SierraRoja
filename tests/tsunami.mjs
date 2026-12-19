import assert from 'node:assert/strict';
import {makeCourse,makeLandscape} from '../src/world.js';
import {makeImpactMap} from '../src/meteor.js';
import {makeTsunami} from '../src/tsunami.js';
import {tsunamiGrid} from '../src/tsunami-flow.js';
import {makeHealWave} from '../src/heal.js';
import {waterLevel,waterDepth,stillWater,stepBoat,placeBoat} from '../src/boat-physics.js';
import {shoreline} from '../src/regions.js';
import {restaurant} from '../src/promenade-plan.js';

const route=makeCourse(),impacts=route.impacts=makeImpactMap(route);
const wave=route.tsunami=makeTsunami(route);
makeLandscape(route);impacts.syncStructures();
const heal=route.heal=makeHealWave([impacts,wave],impacts.reach);
const x=shoreline(220),flow=[0,0],boat={};
assert.equal(wave.water,null);
assert.equal(wave.start(),true);
while(!wave.water)wave.step(0);
assert.equal(wave.levelAt(500,220),null);
// The weaker wave leaves the western meadows dry on its first pass.
// Check the bed separately so a truncated grid cannot pass as dry land.
const {x0,y0,dx,nx}=tsunamiGrid;
for(const x of [-2896,-2688,-2656,-2640,-2624]){
  assert.ok(x>=x0);
  const k=(x-x0)/dx+nx*((-224-y0)/dx);
  // At a stream edge the dry vertex is extrapolated from the adjacent
  // surface. Its signed depth gives the bed. -dx marks a dry interior.
  const h=wave.water[4*k+1];
  assert.ok(h<=0);
  assert.ok(Math.abs(wave.water[4*k]-(h===-dx?0:h)-route.ground(x,-224))<.01);
}
let peak=0,incoming=0,outgoing=0,cliffPeak=0;
for(let i=1;i<=1800;i++){
  wave.step(.1);
  assert.equal(wave.levelAt(-2663.9,-217.7),null);
  assert.equal(wave.levelAt(-2681,-310),null);
  assert.equal(wave.levelAt(-2900,-310),null);
  assert.equal(wave.levelAt(-3200,-310),null);
  assert.equal(wave.levelAt(-159,210),null);
  cliffPeak=Math.max(cliffPeak,wave.levelAt(654.2,1011.2)??0);
  peak=Math.max(peak,wave.levelAt(x,220)??0);
  if(wave.current(x,220,flow)){
    incoming=Math.min(incoming,flow[0]);outgoing=Math.max(outgoing,flow[0]);
  }
  if(i===400){
    const {x,y}=restaurant;
    assert.ok(wave.levelAt(x,y)>10,'the first surge has hit the pier');
    assert.ok(impacts.gustAt(x,y).scour>0,'the damage map records the passing current');
    assert.equal(impacts.collapsed(x,y),false,'the restaurant withstands the first impact');
  }
  if(i===640){
    assert.ok(waterDepth(route,500,220)>15);
    assert.equal(waterLevel(route,500,220),stillWater(route,500,220));
    placeBoat(boat,route,{x:500,y:220,angle:0});boat.boat=1;
    for(let j=0;j<90;j++)stepBoat(boat,{},route,1/90,()=>false);
    assert.ok(boat.x<499&&boat.z>30,'inland surge carries the hull west');
  }
  if(i===900)assert.ok(impacts.collapsed(restaurant.x,restaurant.y),'sustained current brings the restaurant down');
}
console.log({peak,incoming,outgoing,cliffPeak});
assert.ok(Math.abs(peak-40)<.35&&incoming< -15&&outgoing>4);
assert.ok(cliffPeak>57&&cliffPeak<65,'local runup at Cabo de los Farallones');
assert.ok(waterDepth(route,500,220)<.5,'the hillside drains again');
assert.ok(route.rainShelters.some(([a,b,c,d])=>impacts.collapsed((a+c)/2,(b+d)/2)));
// Vega Dorada: the vertical sandstone face at (140,-200) must not
// cut a triangular hole into deep water on its southeast side.
wave.step(55);
assert.ok(wave.levelAt(166.6,-200.4)>11);
assert.equal(wave.levelAt(140,-200),null,'the high rock itself stays dry');
for(const [x,y] of [[144,-208],[148,-212],[150,-210],[152,-212],[156,-211]]){
  assert.ok(wave.levelAt(x,y)>route.ground(x,y)+2,'continuous water up to the cliff at '+[x,y]);
}
const bed=wave.takeBed();
assert.ok(bed.every(Number.isFinite)&&bed.some(h=>h<-.3)&&bed.some(h=>h>.1));
const restored=makeTsunami(route);restored.restoreBed(bed);
assert.equal(restored.height(666,220),impacts.height(666,220));
heal.start(500,220);assert.equal(wave.start(),false);heal.finish();
assert.equal(wave.water,null);assert.equal(impacts.height(666,220),0);
assert.equal(impacts.stormCells,0);

// Extra-high preset uses the same gauge and must survive an in-flight save.
assert.equal(wave.start(100),false);
assert.equal(wave.start(50),true);
while(!wave.water)wave.step(0);
let extreme=0;
for(let i=0;i<850;i++){
  wave.step(.1);
  extreme=Math.max(extreme,wave.levelAt(x,220)??0);
}
assert.ok(Math.abs(extreme-50)<.5,'50 m preset at Costa Clara: '+extreme);
assert.ok(wave.water.every(Number.isFinite));
const resume=makeTsunami(route);
resume.restoreBed(wave.takeBed());
resume.restoreWater(structuredClone(wave.takeWater()));
while(!resume.water)resume.step(0);
assert.equal(resume.crest,50);
assert.equal(resume.active,true);
resume.step(.1);
assert.ok(resume.water.every(Number.isFinite));

// Start more waves on a running current, even during a sliced update.
// A click must leave the existing water, velocities and clock intact.
const first=resume.takeWater();
const velocity=first.vx.slice(),depth=first.depth.slice(),time=resume.time;
for(const crest of [15,30,15])assert.equal(resume.start(crest),true);
assert.equal(resume.time,time);
const stacked=resume.takeWater();
assert.equal(stacked.depth,first.depth);
assert.deepEqual(stacked.depth,depth);
assert.deepEqual(stacked.vx,velocity);
assert.deepEqual(stacked.pulses.map(p=>[p.crest,p.count]),[[15,2],[30,1]]);
resume.step(.1,null,0);
assert.ok(resume.updating);
assert.equal(resume.start(5),true);
assert.ok(resume.updating);
const next=makeTsunami(route);
next.restoreWater(structuredClone(resume.takeWater()));
next.restoreBed(resume.takeBed());
assert.equal(next.start(5),true);
while(!next.water)next.step(0);
assert.equal(next.crest,5);
assert.equal(next.time,resume.time);
assert.deepEqual(next.takeWater().pulses.map(p=>p.count),[2,1,2]);
next.step(23);
assert.ok(next.water.every(Number.isFinite));
// The outer 16 cells fade to calm sea for drawing. Probe the actual solver.
const gauge=nx-1+nx*Math.round((220-y0)/dx);
const rise=next.takeWater().depth[gauge]-next.reserve[gauge];
assert.ok(rise>25,'combined incoming wave above still water: '+rise);
next.beginHeal();next.endHeal();
assert.equal(next.active,false);
assert.equal(next.time,0);
