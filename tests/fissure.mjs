import assert from 'node:assert/strict';
import {makeCourse} from '../src/world.js';
import {makeEruption} from '../src/eruption.js';
import {makeHealWave} from '../src/heal.js';
import {legacyRun,fissure,riftY,riftRoad} from '../src/rift.js';
import {volcanoSite} from '../src/volcano.js';
import {makeLocations} from '../src/locations.js';
import {makeTerrainMesh} from '../src/terrain-mesh.js';
import {fakeGl} from './fake-gl.mjs';
const route=makeCourse(),e=route.lava=makeEruption(route),m=e.map;
// The terrain is cached, but both the opening and the heat must change
// even when the camera stays still and after the last cell solidifies.
const gl=fakeGl(),draw=makeTerrainMesh(gl,route,{height:1},null,0);
function checkMesh(front,heat,active){
  gl.calls.length=0;
  const camera={eye:[-895,1731,82],fov:.86,forward:[-1,0,0],up:[0,0,1],right:[0,1,0]};
  const lit={levels:[1],switches:[0,0,0],sun:[0,0,1],horizon:[1,1,1],sunLight:[1,1,1],skyLight:[1,1,1],groundLight:[1,1,1]};
  draw(camera,1500,776,lit,{},false,{x:0,y:0,z:0,angle:0},{x:0,y:0,at:-1},0,56);
  const uniform=name=>gl.calls.find(c=>c[1]===name).slice(2);
  assert.deepEqual(uniform('rift'),[front,heat]);
  assert.equal(uniform('lavaArea')[2],active?1/m.cell:0);
}
const lane=route.roads.find(r=>r.lane?.name===riftRoad);
assert.ok(lane.length>750);
const spot=makeLocations(route).photoLocations.get('#spalte');
assert.ok(route.nearest(spot.x,spot.y).d<.1);
for(const [x,y] of [lane.points[0],lane.points.at(-1)])
  assert.ok(route.roads[0].segments.some(s=>Math.hypot(s.x-x,s.y-y)<s.len+.01));
assert.ok(Math.hypot(fissure.from[0]-fissure.to[0],fissure.from[1]-fissure.to[1])>=700);
assert.equal(e.startFissure(legacyRun),true);assert.equal(e.startFissure(),'erupting');
e.advance(8);assert.ok(e.front>0&&e.front<500);
e.advance(85);assert.equal(e.erupting,false);assert.equal(e.time,-1);
assert.equal(e.height(volcanoSite.x,volcanoSite.y),0);
assert.ok(e.front>750);
assert.ok(e.splitHeat>0);
checkMesh(e.front,e.splitHeat,true);
e.settle(3,{eye:[-1200,1680,85],night:false});
const pool=e.pool.pack([-1200,1680,85]);
assert.ok(pool.world>300&&pool.records.every(Number.isFinite));
const saved=e.takeChanges(),copy=makeEruption(route);
for(const r of saved)copy.restore(r);
copy.resume();assert.equal(copy.split,e.split);assert.equal(copy.front,e.front);
copy.start();copy.advance(12);assert.ok(copy.erupting&&copy.split>0);
e.advance(1300);
let north=0,south=0,nFar=0,sFar=0,open=0;
for(let i=0;i<m.cells;i++)if(m.rock[i]>.2){
  const [x,y]=m.centre(i),d=y-riftY(x);
  assert.ok(y>1200,'the fissure does not feed the volcano or the swamp');
  if(d>12){north++;nFar=Math.max(nFar,d)}
  if(d< -12){south++;sFar=Math.max(sFar,-d)}
}
for(let x=-1439;x< -690;x++)if(e.height(x,riftY(x))< -3)open++;
console.log({north,south,nFar,sFar,open,flow:m.flowing,spot});
assert.equal(e.split,-1);assert.equal(m.flowing,0);
assert.ok(north>500&&south>500&&nFar>35&&sFar>35);
assert.ok(open>=700);
checkMesh(e.front,0,true);
const stored=copy.takeChanges();
assert.ok(stored.length>0);
const wave=makeHealWave([e],e.reach);wave.start(-1100,1740);
assert.equal(e.startFissure(),'healing');wave.finish();
assert.equal(e.front,0);assert.equal(e.height(-1130,riftY(-1130)),0);
checkMesh(0,0,false);
