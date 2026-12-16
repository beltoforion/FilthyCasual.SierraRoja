import assert from 'node:assert/strict';
import {makeCellRing,makeCellGroups,groupBounds} from '../src/engine/cells.js';

{ // A ring visits the cells within its distance band, each in a stable slot.
  const ring=makeCellRing(5,10);
  const seen=[];
  const walk=(eye,options={})=>ring.forEach(eye,{near:0,far:12,height:()=>7,visible:()=>true,...options},c=>seen.push(c));
  walk([5,5,0]);
  const centre=seen.find(c=>c.ix===0&&c.iy===0);
  assert.deepEqual([centre.x,centre.y,centre.z,centre.distance],[5,5,7,0]);
  assert.equal(centre.fresh,true);assert.equal(centre.reused,false);
  assert.ok(seen.every(c=>c.distance<=12+7.1),'nur Zellen in Reichweite');
  assert.equal(new Set(seen.map(c=>c.slot)).size,seen.length,'jede Zelle hat ihren eigenen Platz');
  const count=seen.length;
  // The same position again: nothing is fresh.
  seen.length=0;walk([5,5,0]);
  assert.equal(seen.length,count);assert.ok(seen.every(c=>!c.fresh));
  // One cell further: cells that left make room; their slots are reused by the cells that entered.
  seen.length=0;walk([15,5,0]);
  const fresh=seen.filter(c=>c.fresh);
  assert.ok(fresh.length>0&&fresh.every(c=>!c.reused),'diese Plätze waren noch leer');
  assert.ok(fresh.every(c=>c.ix>=2),'neu sind nur Zellen am vorderen Rand');
  assert.ok(seen.find(c=>c.ix===1&&c.iy===0&&!c.fresh),'bekannte Zellen bleiben');
  // Two cells further the ring wraps: entering cells take over the slots of cells that left.
  seen.length=0;walk([35,5,0]);
  const wrapped=seen.filter(c=>c.fresh&&c.reused);
  assert.ok(wrapped.length>0&&wrapped.every(c=>c.ix===4),'eintretende Zellen übernehmen frei gewordene Plätze');
}
{ // Cells outside the band or failing the visibility test are skipped and not loaded.
  const ring=makeCellRing(5,10);
  let loaded=0;
  ring.forEach([5,5,0],{near:15,far:40,height:()=>{loaded++;return 0},visible:()=>true},c=>{
    assert.ok(c.distance+7.1>=15);
  });
  const all=loaded;
  const hidden=makeCellRing(5,10);let visits=0;
  hidden.forEach([5,5,0],{near:0,far:40,height:()=>0,visible:()=>false},()=>visits++);
  assert.equal(visits,0);assert.ok(all>0);
  assert.ok(hidden.slots.every(s=>s===undefined),'unsichtbare Zellen belegen keinen Platz');
}
{ // Negative coordinates wrap into valid slots.
  const ring=makeCellRing(3,10);const slots=[];
  ring.forEach([-25,-25,0],{near:0,far:100,height:()=>0,visible:()=>true},c=>slots.push(c.slot));
  assert.ok(slots.every(s=>Number.isInteger(s)&&s>=0&&s<9));assert.equal(new Set(slots).size,9);
}
{ // Groups collect members per cell and grow a bounding sphere around them.
  const groups=makeCellGroups();
  groups.add('a',5,5,10,1).members.push('one');
  groups.add('a',5,5,20,2).members.push('two');
  groups.add('b',15,5,0,1).members.push('three');
  const [a,b]=[...groups.values()];
  assert.deepEqual(a.members,['one','two']);
  assert.deepEqual([a.low,a.high,a.r],[9,22,2]);
  const box=groupBounds(a,10);
  assert.deepEqual([box.x,box.y,box.z],[5,5,15.5]);
  assert.ok(Math.abs(box.r-Math.hypot(10*.71+2*1.6,6.5+2*.6))<1e-12);
  assert.equal(b.members.length,1);
  groups.clear();assert.equal([...groups.values()].length,0);
}
// A ring needs a centre cell: an even side would address slots outside its storage.
assert.throws(()=>makeCellRing(4,10),/ungerade/);
{ // Kept cells of a tile go to the GPU as few contiguous runs.
  const {keptRuns}=await import('../src/engine/cells.js');
  const out=new Uint8Array(16),runs=(text,gap)=>{
    const n=keptRuns(Uint8Array.from(text,c=>+(c==='x')),text.length,gap,out);
    return Array.from(out.subarray(0,2*n));
  };
  assert.deepEqual(runs('........',0),[]);
  assert.deepEqual(runs('xxxxxxxx',0),[0,8]);
  assert.deepEqual(runs('.xx..x.x',0),[1,3,5,6,7,8]);
  // A short gap costs fewer splats than another draw call: bridge it.
  assert.deepEqual(runs('.xx..x.x',1),[1,3,5,8]);
  assert.deepEqual(runs('.xx..x.x',2),[1,8]);
  // Leading and trailing dropped cells are never bridged.
  assert.deepEqual(runs('...x....',8),[3,4]);
  // Only the first count flags are read.
  assert.equal(keptRuns(Uint8Array.of(0,0,1,1),2,0,out),0);
}
{ // A group is culled by a sphere around what it really holds, not around its whole cell.
  const {sphereAround}=await import('../src/engine/cells.js');
  assert.deepEqual(sphereAround([3,4,5,2]),{x:3,y:4,z:5,r:2});
  assert.deepEqual(sphereAround([0,0,0,1, 10,0,0,1]),{x:5,y:0,z:0,r:6});
  // The largest ball decides, wherever it lies.
  assert.deepEqual(sphereAround([0,0,0,1, 10,0,0,4, 5,0,8,0]),{x:5,y:0,z:4,r:Math.hypot(5,4)+4});
  // Every ball lies inside.
  const balls=Array.from({length:400},(_,i)=>Math.abs(Math.sin(i*12.9898)*43758.5453%1)*(i%4===3?2:40));
  const s=sphereAround(balls);
  for(let i=0;i<balls.length;i+=4)
    assert.ok(Math.hypot(balls[i]-s.x,balls[i+1]-s.y,balls[i+2]-s.z)+balls[i+3]<=s.r+1e-9);
}

// A culled tile has a cached height, but its splats still need loading
// when the camera turns. Wrapping the slot must invalidate that height.
{
  const ring=makeCellRing(1,10);
  let queries=0;
  const height=x=>{queries++;return x};
  for(const x of [5,15,5]){
    const visit=visible=>ring.forEach([x,5,0],{near:0,far:1,height,visible:()=>visible},
      tile=>{assert.equal(tile.z,x);assert.ok(tile.fresh)});
    visit(false);visit(false);visit(true);
  }
  assert.equal(queries,3);
}
console.log('engine-cells ok');
