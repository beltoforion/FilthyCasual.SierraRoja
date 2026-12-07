// The open country of the real world: wild cells fill the land between the
// authored regions and never grow into them.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,elevation} from '../src/world.js';
import {wildCell} from '../src/wilds.js';
import {inFarmland} from '../src/farmland.js';
import {mesaValley} from '../src/mesa-habitat.js';
import {inValley} from '../src/yosemite.js';
import {inTown} from '../src/regions.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';
import {laneEdges} from '../src/side-roads.js';

const route=makeCourse(),land=makeLandscape(route),wilds=route.wilds;
assert.ok(wilds,'die Welt hat eine Wildnis');
const models=land.forest.models;
// Side roads and tracks lead into the open country: it keeps clear of their carriageway only.
const laneEdge=laneEdges(route.roads.filter(r=>r.lane));
let elements=0,cells=0,filled=0;
const names=new Set();
for(let iy=-40;iy<=40;iy+=2)for(let ix=-40;ix<=40;ix+=2){
  const c=wilds.cell(ix,iy);cells++;
  const cx=(ix+.5)*wildCell,cy=(iy+.5)*wildCell;
  if(wilds.wildness(cx,cy)>.99&&c.big.length+c.small.length>0)filled++;
  for(const t of [...c.big,...c.small]){
    elements++;
    assert.ok(models[t.model]?.cloud.count>0,'Vorlage fehlt');
    assert.ok(!inTown(t.x,t.y)&&!inFarmland(t.x,t.y)&&!inValley(t.x,t.y)&&!(mesaValley(t.x,t.y)>.05),
      `Wildnis in einer gestalteten Region bei ${t.x.toFixed(0)}, ${t.y.toFixed(0)}`);
    route.hideLanes(true);
    assert.ok(route.nearest(t.x,t.y).d>90,'Wildnis an der Straße');
    route.hideLanes(false);
    assert.ok(laneEdge(t.x,t.y)>.2,'Wildnis auf einem Weg');
    // Elements stand on the drawn ground, debris fans included.
    assert.ok(Math.abs(t.z-route.surface(t.x,t.y))<.05,`schwebt bei ${t.x.toFixed(0)}, ${t.y.toFixed(0)}`);
  }
  const place=wilds.place(cx,cy);
  if(place)names.add(place.name);
}
assert.ok(elements>20000,`${elements} Elemente in ${cells} Zellen`);
assert.ok(names.size>=5,`Biome in Reichweite der Straßen: ${[...names].join(', ')}`);
// The authored pine forest stays a pine forest, however dry the climate map is there.
assert.equal(wilds.place(-200,300)?.key??'pines','pines');

// The car is stopped by a wild trunk.
let hit=null;
for(let iy=-12;iy<-4&&!hit;iy++)for(let ix=-12;ix<12&&!hit;ix++)hit=wilds.cell(ix,iy).obstacles.find(o=>o.r>.25&&o.r<1.2)??null;
assert.ok(hit,'ein festes Wildnis-Element');
const car={};resetVehicle(car,route,{x:hit.x,y:hit.y-14,angle:0});
let closest=Infinity;
for(let i=0;i<480;i++){stepVehicle(car,{gas:true,steer:0},route,1/120);closest=Math.min(closest,Math.hypot(car.x-hit.x,car.y-hit.y))}
assert.ok(closest>hit.r+.3,`Auto fährt durch ein Wildnis-Element (Abstand ${closest.toFixed(2)} m, Fuß ${hit.r.toFixed(2)} m)`);
console.log(`wild-world ok: ${elements} Elemente in ${cells} Zellen, ${filled} gefüllte Wildniszellen, Biome: ${[...names].join(', ')}`);
