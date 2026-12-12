import assert from 'node:assert/strict';
import {makeCourse,makeLandscape} from '../src/world.js';
import {visitorClearing} from '../src/buildings/visitor-centre.js';
import {watersWet} from '../src/waters.js';
import {duneField} from '../src/dunes.js';
import {volcanoBare} from '../src/volcano.js';
import {inFarmland} from '../src/farmland.js';

const route=makeCourse(),{forest}=makeLandscape(route);
const {firstTree,firstPlant,trees,plants}=route.roadside;
const big=forest.trees.slice(firstTree,firstTree+trees);
const small=forest.understory.slice(firstPlant,firstPlant+plants);
const species=new Map();
for(const [name,models] of Object.entries(route.wilds.models))for(const model of models)species.set(model,name);

for(const t of big.concat(small)){
  const {x,y,z,model,tint}=t,near=route.nearest(x,y);
  const at=[species.get(model),x.toFixed(1),y.toFixed(1)].join(' ');
  assert.ok(forest.models[model]&&Number.isFinite(t.scale)&&t.scale>0,at);
  assert.equal(z,route.surface(x,y),at);
  assert.ok(!watersWet(x,y)&&!route.yosemitePaved(x,y)&&!visitorClearing(x,y)&&!volcanoBare(x,y),at);
  assert.ok(!duneField(x,y)&&!inFarmland(x,y)&&!route.sandstone.solidAt(x,y),at);
  assert.ok(!route.rainShelters.some(([l,b,r,u])=>x>=l&&x<=r&&y>=b&&y<=u),at);
  const solids=route.obstacles.get(Math.floor(x/20)+','+Math.floor(y/20));
  const foot=solids?.find(o=>o.x===x&&o.y===y);
  assert.equal(!!foot,tint>0,at);
  assert.ok(near.d-near.half>(foot?foot.r+1.6:1),at);
  if(route.wilds.wildness(x,y)>0){
    assert.ok(x>460&&y< -800,'Only the coastal track overlaps generated country');
    route.wilds.obstaclesNear(x,y,10,o=>assert.ok(Math.hypot(x-o.x,y-o.y)>o.r+(foot?.r??0),at));
  }
}
assert.ok(small.every(t=>t.tint<0&&Number.isInteger(t.grade)));
assert.ok(trees<1800&&plants<6200,'Keep local additions modest');

// Each formerly empty view has its own rock type and plant community.
function expectGroup(x,y,r,...names){
  const found=new Set(big.concat(small).filter(t=>Math.hypot(t.x-x,t.y-y)<r).map(t=>species.get(t.model)));
  for(const name of names)assert.ok(found.has(name),name+' near '+[x,y]);
}
expectGroup(-1190,-390,83,'outcropGranite','fir','spruce','fern');
expectGroup(-1170,-535,78,'boulderGranite','pine','spruceYoung');
expectGroup(-201,1260,75,'cherry','lavender','holmOak');
expectGroup(-291,1190,65,'lavender','garrigue');
expectGroup(-200,-572,74,'outcropRed','pricklyPear','dryShrub');
expectGroup(-36,-690,68,'boulderRed','ocotillo');
expectGroup(-1260,-191,65,'boulderBasalt','juniper','pine');
expectGroup(556,-850,36,'boulderRed','pricklyPear');
assert.ok(!forest.trees.some(t=>t.x> -400&&t.x< -100&&t.y>1150&&t.y<1450&&species.get(t.model)==='saguaro'));
assert.ok(!big.some(t=>t.x>450&&t.scale>3),'Low silhouettes by the strait');
console.log('Roadside landscape checked:',trees,'large instances,',plants,'small plants');
