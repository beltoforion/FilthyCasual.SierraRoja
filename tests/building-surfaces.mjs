import assert from 'node:assert/strict';
import {surfaceMaps} from '../src/buildings/surfaces.js';
import {SURFACE} from '../src/buildings/house-shader.js';

// All authored finishes have their own mip layer. Their average luminance
// should stay close to the base colour when a distant face covers a pixel.
const maps=surfaceMaps(),indices=Object.values(SURFACE).map(code=>16*code-1);
assert.deepEqual(maps,surfaceMaps());
assert.deepEqual(indices.sort((a,b)=>a-b),Array.from(indices.keys()));
const size=maps.length/indices.length;
assert.ok(Number.isInteger(Math.sqrt(size)));
for(const layer of indices){
  const values=maps.subarray(layer*size,(layer+1)*size);
  const mean=values.reduce((sum,value)=>sum+value,0)/size;
  assert.ok(Math.abs(mean-128)<5,'brightness of layer '+layer);
  assert.ok(values.some(v=>v>mean+8)&&values.some(v=>v<mean-8),'detail in layer '+layer);
}
console.log('Oberflächentexturen geprüft');
