import assert from 'node:assert/strict';
import {makeCourse} from '../src/world.js';
import {bareGround,sweptGround} from '../src/land-surface.js';
import {makeCoverTile,coverLevels} from '../src/ground-cover.js';
import {worldFuel} from '../src/fire-world.js';

const route=makeCourse(),fuel=worldFuel(route);
for(const [x,y] of [[-1886,-980],[553,44],[345,-168],[685,220],[668,0]]){
  assert.equal(bareGround(route,x,y),1,[x,y]);
  assert.equal(route.plantable(x,y),false);
  assert.equal(fuel(x,y),0);
}
// Planted street trees survive on the swept gravel of the old town.
assert.ok(route.plantable(406.2,-56.1)&&sweptGround(406.2,-56.1));
assert.equal(bareGround(route,406.2,-56.1),1);

// Isolate the paving rule on a dry wheat field, away from roads and
// shelters. Fuel and grass must see the same surface as planted trees.
const x=226.25,y=-53.75,step=coverLevels[0].step;
const ix=Math.floor(x/step),iy=Math.floor(y/step);
function cover(){
  const data=makeCoverTile(Math.floor(ix/8),Math.floor(iy/8),0,route);
  const k=16*((ix&7)+8*(iy&7));
  assert.equal(data[k],x);assert.equal(data[k+1],y);
  return data[k+12];
}
assert.ok(route.plantable(x,y)&&fuel(x,y)>0);
assert.equal(cover(),0);
route.harbour.paving=()=>.75;
assert.equal(cover(),.75);
assert.equal(route.plantable(x,y),false);
assert.equal(fuel(x,y),0);
route.harbour.paving=()=>.25;
assert.equal(cover(),.25);
assert.ok(route.plantable(x,y)&&fuel(x,y)>0);

// The sandstone layer is populated after course creation.
route.rockBare=()=>1;
assert.equal(cover(),1);
assert.equal(fuel(x,y),0);
