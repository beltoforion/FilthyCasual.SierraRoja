import assert from 'node:assert/strict';
import {buildSplatShader,passes} from '../src/engine/splat-shader.js';

// Without hooks the core is still a complete pair of shaders.
const bare=buildSplatShader({});
for(const source of [bare.vertex,bare.fragment]){
  assert.ok(source.startsWith('#version 300 es'));
  assert.equal(source.split('//@constants').length,2,'genau eine Stelle für die Schalter');
  assert.ok(!source.includes('undefined'));
}
// Every hook lands in the shader it belongs to, in the documented order.
const names=['vertexDeclarations','source','visibility','category','shade','axes','medium','exactness','light'];
const hooks=Object.fromEntries([...names,'fragmentDeclarations','surfaceCheck','groundDepth'].map(n=>[n,`/*${n}*/`]));
const {vertex,fragment}=buildSplatShader(hooks);
const positions=names.map(n=>vertex.indexOf(`/*${n}*/`));
assert.ok(positions.every(i=>i>=0),'alle Vertex-Einhängepunkte vorhanden');
assert.deepEqual(positions,[...positions].sort((a,b)=>a-b),'in fester Reihenfolge');
assert.ok(vertex.indexOf('/*vertexDeclarations*/')<vertex.indexOf('void main()'));
for(const n of ['fragmentDeclarations','surfaceCheck','groundDepth'])assert.ok(fragment.includes(`/*${n}*/`),n);
assert.ok(!fragment.includes('/*source*/'));
// The pipeline and the shader agree on the volume passes.
const {passes:volume}=await import('../src/engine/pipeline.js');
for(const name of Object.keys(volume))assert.equal(volume[name],passes[name],name);
console.log('splat-shader ok');
