import assert from 'node:assert/strict';
import {bankGrowth,makeBankHabitat,withering} from '../src/bank-habitat.js';
import {makePlot,tick} from '../src/ufer-simulation.js';
import {waterRegions} from '../src/waters.js';

const habitat=makeBankHabitat();
const source=waterRegions()[0];
for(const [x,y,kind,ground] of [[74,-1191.8,'reeds',1.4],[74.7,-1141.2,'cattail',1.36],[71.8,-1144.3,'sedge',1.69],[72.2,-1129.4,'willow',2.81]]){
  assert.ok(habitat.register({x,y},kind,source,ground,.5));
}
const initial=source.level.slice(),plot=makePlot(habitat.sites);
const frames=plot.simulate(),again=plot.simulate(true);
assert.ok(frames[65/tick].flooded>frames[0].flooded);
assert.ok(frames.at(-1).flooded<frames[0].flooded);
assert.ok(frames.at(-1).counts[3]>0);
assert.ok(again.at(-1).counts[0]>frames.at(-1).counts[0]);
for(const frame of frames){
  assert.equal(frame.counts.reduce((a,b)=>a+b),habitat.sites.length);
  for(const age of frame.ages)assert.equal(bankGrowth(age,true)*bankGrowth(age,false),0);
}
assert.deepEqual(source.level,initial);
plot.apply(frames,1200);
const dry=habitat.save();
plot.apply(frames,0);
assert.ok(habitat.sites.every(p=>!p.age));
habitat.restore(dry);
assert.ok(habitat.sites.some(p=>withering(p.age)===1));
habitat.restore();
const water={levelAt:()=>null,dampAt:()=>1,height:()=>5};
habitat.step(water,60);
assert.ok(habitat.sites.every(p=>p.age===0));
water.dampAt=()=>0;
habitat.step(water,60);
assert.ok(habitat.sites[0].age>habitat.sites[3].age);
water.levelAt=()=>10;
habitat.step(water,120);
assert.ok(habitat.sites.every(p=>!p.age));
console.log('Uferwechsel, Feuchtepuffer, Speicherstand und Wiederbesiedlung geprüft');
