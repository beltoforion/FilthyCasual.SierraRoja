import assert from 'node:assert/strict';
import {makeChannelFlow} from '../src/channel-flow.js';
import {makeWaterCycle} from '../src/water-cycle.js';

const nx=9,ny=7,n=nx*ny,dx=16,grid={x0:0,y0:0,nx,ny,dx};
const field=()=>new Float64Array(n);
const bed=field().fill(6),depth=field(),marine=new Uint8Array(n);
const path=Array.from({length:7},(_,i)=>nx*3+i+1),stages=new Map();
for(const [i,k] of path.entries()){
  bed[k]=.04*(6-i);
  stages.set(k,bed[k]+.2);
}
const q=1.5,channels=makeChannelFlow(grid,[[{discharge:q}]],[path],stages,bed,marine);
const flow={...grid,bed,depth,vx:field(),vy:field(),barriers:channels.barriers};
const cycle=makeWaterCycle(flow,{reserve:field(),marine,permeability:field()});
const mass=()=>depth.reduce((a,b)=>a+b)*dx*dx;
let time=0;
function advance(t){
  while(t--){
    channels.step(depth,1,cycle.budget,bed);
    cycle.runoff();
    time++;
    assert.ok(depth.every(x=>x>=0));
    assert.ok(Math.abs(mass()-q*time)<1e-5);
  }
}
// A sill just between two coarse samples. With both channel and sheet
// flow enabled no water may pass through it before overtopping.
channels.refine(x=>x===32,x=>x===40?.45:0);
assert.ok(channels.barriers.east[path[1]]>.6);
advance(90);
assert.ok(depth[path[1]]>.1);
assert.equal(depth[path[2]],0);
advance(150);
assert.ok(depth[path[2]]>.05);
channels.refine(()=>false,()=>0);
assert.equal(channels.barriers.east[path[1]],-Infinity);
const held=depth[path[1]];
advance(50);
assert.ok(depth[path[1]]<held);
assert.ok(Math.abs(cycle.budget.springs*dx*dx-q*time)<1e-5);
depth[path[3]]=2;
channels.step(depth,1,cycle.budget,bed);
assert.ok(channels.current[path[2]]<0);
console.log('Subcell obstruction, impoundment, overtopping, removal, reverse flow and mass balance verified.');
