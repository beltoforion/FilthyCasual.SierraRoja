// Every batch sets the same uniforms, whatever its kind and whichever of its fields are missing:
// no value is left over from the batch drawn before it (render.js batchUniforms).
import assert from 'node:assert/strict';
import {batchUniforms} from '../src/render.js';

const record=b=>{
  const calls=new Map();
  const shader=new Proxy({},{get:(t,method)=>(name,value)=>calls.set(name,[method,Array.isArray(value)?[...value]:value])});
  batchUniforms(shader,b);
  return calls;
};
const batches=[
  {first:0,count:10,kind:0,length:1,firstTree:0},
  {first:0,count:10,kind:0,length:1,firstTree:0,fade:[520,550,900,1150],coarse:0,air:8},
  {first:0,count:10,kind:3,length:40,firstTree:2,fade:null,coarse:7},
  {first:0,count:10,kind:4,length:64,firstTree:0,fade:[0,0,40,60],coarse:0,stride:3},
  {first:0,count:10,kind:-1,length:1,firstTree:0,phase:2},
];
const names=batches.map(b=>[...record(b).keys()].sort().join(' '));
assert.ok(names.every(n=>n===names[0]),'alle Stapel setzen dieselben Uniforms: '+names.join(' | '));
for(const name of ['modelLength','firstTree','treeCoarse','coverFade','farBatch','coverStride','primitivePhase'])
  assert.ok(names[0].split(' ').includes(name),name+' fehlt');
// A batch without its own fade or stride gets the neutral one, not the last batch's.
const plain=record(batches[0]),cover=record(batches[3]);
assert.deepEqual(plain.get('coverFade')[1],[0,0,1e9,2e9]);
assert.equal(plain.get('coverStride')[1],1);
assert.equal(cover.get('coverStride')[1],3);
assert.equal(plain.get('treeCoarse')[1],0);
console.log('batch-uniforms ok');
