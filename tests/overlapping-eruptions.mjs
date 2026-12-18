import assert from 'node:assert/strict';
import {makeEruption,effusionRate,effusionPulse} from '../src/eruption.js';
import {eruptionPoolLimit} from '../src/eruption-pool.js';
import {lavaStep} from '../src/lava.js';
import {vent} from '../src/rift.js';
import {makeHealWave} from '../src/heal.js';

const route={surface:()=>10};
const e=makeEruption(route),{map,pool}=e;
const a={line:0,offset:0,length:65},b={line:7,offset:0,length:75};
const xy=run=>vent(run,32).slice(0,2);
assert.ok(Math.hypot(...xy(a).map((v,i)=>v-xy(b)[i]))>120);

// A pulse has its own rumble. The older pulse continues to feed the same lake.
e.start();e.advance(21);
const previous=map.erupted;
assert.equal(e.start(),true);
assert.equal(e.activeEruptions,2);
assert.equal(e.time,0);
e.advance(15);
let expected=0;
for(let i=0;i<15/lavaStep;i++)for(const age of [21,0]){
  const t=age+i*lavaStep;
  expected+=effusionRate(t)*effusionPulse(t)*lavaStep;
}
assert.ok(Math.abs(map.erupted-previous-expected)<1e-5);
assert.equal(e.count,2);
e.clear();

// Reopen the first cut just before its original source runs out. The
// crossing must stay hot while either source still supplies it.
e.startFissure(a);e.advance(234);
const depth=e.displacement(...xy(a)),volume=map.erupted;
assert.ok(depth>6&&volume>0);
assert.equal(e.startFissure(b),true);
assert.equal(e.startFissure({...a}),true);
assert.equal(e.activeFissures,3);
assert.equal(e.displacement(...xy(a)),depth);
assert.equal(map.erupted,volume);
e.start();e.advance(3);e.start();e.advance(1);
assert.equal(e.map,map);assert.equal(e.pool,pool);
assert.ok(e.faults.heat(...xy(a))>.9&&e.faults.heat(...xy(b))>.9);
const copy=makeEruption(route);
for(const record of structuredClone(e.takeChanges()))if(!record.gone)copy.restore(record);
copy.resume();
assert.deepEqual(copy.activeRuns,e.activeRuns);
assert.equal(copy.activeEruptions,2);
assert.equal(copy.front,e.front);
assert.equal(copy.time,e.time);
assert.equal(copy.map.covered,map.covered);
assert.deepEqual(copy.map.h,map.h);
assert.deepEqual(copy.map.rock,map.rock);
const before=map.erupted;
for(const world of [e,copy]){
  world.advance(8);
  assert.equal(world.activeFissures,2);
  assert.deepEqual(world.activeRuns,[b,a]);
  assert.ok(world.faults.heat(...xy(a))>.9&&world.faults.heat(...xy(b))>.9);
  assert.equal(world.displacement(...xy(a)),depth);
}
assert.ok(Math.abs(map.erupted-before-copy.map.erupted)<1e-5);
const eye=[...xy(a),70];
copy.settle(1,{eye});
const {records,world,sky}=copy.pool.pack(eye);
assert.ok(world+sky<=eruptionPoolLimit&&records.every(Number.isFinite));
for(const run of [a,b]){
  const [x,y]=xy(run);
  let jets=0;
  for(let i=0;i<world+sky;i++){
    const k=16*i;
    const dx=records[k]+(i<world?0:eye[0])-x,dy=records[k+1]+(i<world?0:eye[1])-y;
    if(Math.hypot(dx,dy)<20&&records[k+12]>1)jets++;
  }
  assert.ok(jets>10,'each opening has its own fountain');
}
const wave=makeHealWave([copy],copy.reach);
wave.start(...xy(a));
assert.equal(copy.activeEruptions+copy.activeFissures,0);
assert.equal(copy.start(),'healing');assert.equal(copy.startFissure(a),'healing');
wave.finish();
assert.equal(copy.map.covered,0);assert.equal(copy.opened,0);
console.log('Overlapping eruptions and fissures share the lava map and particle pool, resume and reset together.');
