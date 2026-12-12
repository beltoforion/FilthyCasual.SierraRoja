import assert from 'node:assert/strict';
import {makeCourse,makeLandscape} from '../src/world.js';
import {makeImpactMap} from '../src/meteor.js';
import {makeTsunami} from '../src/tsunami.js';
import {makeHealWave} from '../src/heal.js';
import {waterLevel,waterDepth,stillWater,stepBoat,placeBoat} from '../src/boat-physics.js';
import {shoreline} from '../src/regions.js';

const route=makeCourse(),impacts=route.impacts=makeImpactMap(route);
const wave=route.tsunami=makeTsunami(route);
makeLandscape(route);impacts.syncStructures();
const heal=route.heal=makeHealWave([impacts,wave],impacts.reach);
const x=shoreline(220),flow=[0,0],boat={};
assert.equal(wave.water,null);
assert.equal(wave.start(),true);
assert.equal(wave.start(),false);
while(!wave.water)wave.step(0);
assert.equal(wave.levelAt(500,220),null);
let peak=0,incoming=0,outgoing=0;
for(let i=1;i<=1800;i++){
  wave.step(.1);
  peak=Math.max(peak,wave.levelAt(x,220)??0);
  if(wave.current(x,220,flow)){
    incoming=Math.min(incoming,flow[0]);outgoing=Math.max(outgoing,flow[0]);
  }
  if(i===640){
    assert.ok(waterDepth(route,500,220)>15);
    assert.equal(waterLevel(route,500,220),stillWater(route,500,220));
    placeBoat(boat,route,{x:500,y:220,angle:0});boat.boat=1;
    for(let j=0;j<90;j++)stepBoat(boat,{},route,1/90,()=>false);
    assert.ok(boat.x<499&&boat.z>30,'inland surge carries the hull west');
  }
}
assert.ok(Math.abs(peak-50)<.35&&incoming< -15&&outgoing>4);
assert.ok(waterDepth(route,500,220)<.5,'the hillside drains again');
assert.ok(route.rainShelters.some(([a,b,c,d])=>impacts.collapsed((a+c)/2,(b+d)/2)));
const bed=wave.takeBed();
assert.ok(bed.every(Number.isFinite)&&bed.some(h=>h<-.3)&&bed.some(h=>h>.1));
const restored=makeTsunami(route);restored.restoreBed(bed);
assert.equal(restored.height(666,220),impacts.height(666,220));
heal.start(500,220);assert.equal(wave.start(),false);heal.finish();
assert.equal(wave.water,null);assert.equal(impacts.height(666,220),0);
assert.equal(impacts.stormCells,0);
console.log({peak,incoming,outgoing});
