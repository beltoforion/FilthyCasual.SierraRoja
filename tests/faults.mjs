import assert from 'node:assert/strict';
import {makeEruption} from '../src/eruption.js';
import {chooseRun,fractures,tindars,vent,legacyRun,ridge,makeFaults} from '../src/rift.js';
import {random} from '../src/cloud.js';

const rng=random(247),pick=()=>rng(0,1),seen=new Set(),lengths=new Set();
for(let i=0;i<10000;i++){
  const run=chooseRun([],pick);
  assert.ok(run.offset>=0&&run.offset+run.length<=fractures[run.line].length);
  seen.add(run.line);lengths.add(run.length);
}
assert.equal(seen.size,fractures.length);assert.ok(lengths.size>60);

assert.ok(fractures.length>100&&tindars.length>4);
const field=makeFaults();
for(const t of tindars)assert.ok(ridge(...t.points[Math.floor(t.points.length/2)])>5);
for(const [line,t] of fractures.entries()){
  const run={line,offset:0,length:t.length};
  field.paint(run,Infinity,true);
  for(let d=15;d<t.length-15;d+=8){
    const [x,y]=vent(run,d);
    assert.ok(field.drop(x,y)>6&&field.heat(x,y)>.9);
  }
  field.paint(run,Infinity,false);
  assert.equal(field.heat(...vent(run,t.length/2)),0);
}
field.clear();
const world={surface:()=>10};
const draws=[.95,.01,.02, .87,.25,.93,.95, .15,.1];
const e=makeEruption(world,{random:()=>draws.shift()});
const xy=run=>vent(run,Math.min(60,run.length/2));
const hot=(run)=>Math.round(e.faults.heat(...xy(run))*255);
assert.ok(e.startFissure());
const a=e.segment;
e.advance(241);
const depth=e.displacement(...xy(a));
assert.ok(depth>6);assert.equal(hot(a),0);
assert.ok(e.map.covered>0);
assert.equal(e.startFissure(),true);
const b=e.segment;
assert.notEqual(a.line,b.line);assert.notDeepEqual(xy(a),xy(b));assert.notEqual(a.length,b.length);
e.advance(9);
assert.equal(hot(a),0);assert.equal(hot(b),255);
assert.equal(e.displacement(...xy(a)),depth);
e.advance(233);
const volume=e.map.erupted;
assert.equal(e.startFissure(),true);assert.deepEqual(e.segment,a);
e.advance(4);
assert.ok(e.map.erupted>volume);assert.equal(hot(a),255);assert.equal(hot(b),0);
assert.equal(e.displacement(...xy(a)),depth);
const saved=structuredClone(e.takeChanges()),copy=makeEruption(world);
for(const r of saved)copy.restore(r);
copy.resume();
assert.deepEqual(copy.segment,a);assert.equal(copy.faults.data.findIndex((v,i)=>v!==e.faults.data[i]),-1);
assert.equal(copy.map.covered,e.map.covered);
assert.equal(copy.displacement(...xy(b)),e.displacement(...xy(b)));
copy.clear();assert.equal(copy.displacement(...xy(a)),0);
copy.restore({key:'state',split:-1,front:762,t:-1});
assert.deepEqual(copy.segment,legacyRun);assert.ok(copy.displacement(...xy(legacyRun))>6);
console.log('Different faults, reactivation, local heat, save, reset and legacy save verified.');
