import assert from 'node:assert/strict';
import {M} from '../src/materials.js';
import {makeEruption} from '../src/eruption.js';

let level=null;
const e=makeEruption({surface:()=>0,hydrology:{height:()=>0,waterAt:()=>level}});
const eye=[0,-200,45],frame=()=>e.frame(.2,{eye,wind:[2,1]});
e.map.pour(0,0,500,6);
frame();
assert.equal(e.map.water[e.map.liveCell(0)],0);
level=12;
frame();
assert.ok(e.map.water[e.map.liveCell(0)]>10);
for(const sign of [1,-1]){
  const {world,sky,records:r}=e.pool.pack(eye,undefined,[0,sign,0]);
  let last=Infinity,ash=0,steam=0;
  for(let i=world;i<world+sky;i++){
    const k=16*i,z=sign*r[k+1];
    assert.equal(r[k+7],2);
    assert.equal(r[k+15],M.smokeVeil);
    assert.ok(z<=last,'composite the farthest billows first');
    last=z;
    if(r[k+12]>.8)steam++;
    if(r[k+12]>.1&&r[k+12]<.36)ash++;
  }
  assert.ok(steam>=8&&ash>=6,'both ash and steam cross the near scene in the atmospheric layer');
}
level=null;frame();
assert.equal(e.map.water[e.map.liveCell(0)],0);
e.clear();
assert.equal(e.pool.alive,0);
console.log('Wave contact, near steam and ash, depth sorting, retreat and reset verified.');
