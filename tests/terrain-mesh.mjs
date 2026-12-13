import assert from 'node:assert/strict';
import {meshSteps,terrainLevel,terrainIndices,radius} from '../src/terrain-mesh.js';

const side=2*radius+1;
function sample(x,y,data,k){
  data[k]=x;data[k+1]=y;data[k+2]=x*y;data[k+3]=x-y;
}
const grids=meshSteps.map(terrainLevel);
for(const [x,y] of [[0,0],[.6,0],[-1.2,.7],[1,1],[-13.8,-7.2],[600,-131],[-2000,777]]){
  for(const [i,grid] of grids.entries()){
    grid.update(x,y,sample);
    const fresh=terrainLevel(grid.step);
    fresh.update(x,y,sample);
    assert.deepEqual(grid.data,fresh.data,'Position after scrolling must match a fresh survey');
    assert.equal(grid.update(x,y,()=>assert.fail('Unchanged grid sampled again')),false);
    const inner=grids[i-1];
    const index=grid.pattern(inner);
    assert.ok(i?index>=1&&index<=4:index===0);
    if(!inner)continue;
    const left=radius/2+((index-1)&1),bottom=radius/2+((index-1)>>1);
    // Compare every surviving vertex of all four seams in world space.
    for(let n=0;n<=radius;n++)for(const [u,v] of [[n,0],[n,radius],[0,n],[radius,n]]){
      const offset=(g,x,y)=>4*((side+2)*(y+1)+x+1);
      const a=offset(grid,left+u,bottom+v),b=offset(inner,2*u,2*v);
      assert.deepEqual(grid.data.subarray(a,a+4),inner.data.subarray(b,b+4));
    }
  }
}
for(let i=0;i<5;i++){
  const mesh=terrainIndices(i);
  assert.equal(mesh.length,6*radius*radius*(i?3:4));
  assert.ok(mesh.every(index=>index<side*side));
}
const centre=terrainLevel(.25);
centre.update(0,0,sample);
let calls=0;
centre.update(.5,0,()=>calls++);
assert.equal(calls,2*(side+2),'Only two new columns needed');
