import assert from 'node:assert/strict';
import {fakeGl} from './fake-gl.mjs';
import {makeSplatRenderer} from '../src/engine/renderer.js';
import {standardHooks,setEnvironment} from '../src/engine/standard.js';
import {lookAt} from '../src/engine/camera.js';

const gl=fakeGl();
const canvas={clientWidth:200,clientHeight:100,width:0,height:0,getContext:(kind,attributes)=>{canvas.asked=[kind,attributes];return gl}};
const renderer=makeSplatRenderer(canvas,{hooks:standardHooks,switches:{kind:'int'},capacity:1024,noTimer:true,
  context:{failIfMajorPerformanceCaveat:true}});
assert.equal(canvas.asked[0],'webgl2');
assert.equal(canvas.asked[1].failIfMajorPerformanceCaveat,true);
assert.equal(canvas.asked[1].antialias,false);
assert.equal(renderer.store.staging.length,1024*16,'1024 Splats zu je 16 Floats');
// Helper data (poses, instance records) starts right after the splats.
assert.equal(renderer.helperTexel,1024*4);
renderer.store.commit();
setEnvironment(renderer.shader,{sun:[0,0,1]});

// The camera frame is orthonormal with Z up.
const camera=lookAt([0,-10,0],[0,0,0],1);
assert.deepEqual(camera.forward,[0,1,0]);assert.deepEqual(camera.right,[1,-0,0]);assert.deepEqual(camera.up,[-0,-0,1]);

const grass={kind:4};
let bound=0;
renderer.render({camera,volume:[{first:0,count:10},{first:10,count:5,switches:grass,bind:()=>bound++}],now:0});
assert.deepEqual([canvas.width,canvas.height],[200,100]);
const draws=gl.calls.filter(c=>c[0]==='drawArraysInstanced').map(c=>c.slice(1));
// Reference depth and accumulation each draw both batches as quads.
assert.deepEqual(draws,[['TRIANGLE_STRIP',0,4,10],['TRIANGLE_STRIP',0,4,5],['TRIANGLE_STRIP',0,4,10],['TRIANGLE_STRIP',0,4,5]]);
assert.equal(bound,2);
// Two switch sets times two passes: four splat programs besides the composite.
const sources=gl.calls.filter(c=>c[0]==='shaderSource').map(c=>c[2]);
const splatVertex=sources.filter(s=>s.includes('fetchSplat(firstSplat+instance'));
assert.equal(splatVertex.length,4);
assert.ok(splatVertex.some(s=>s.includes('const int kind=4;')&&s.includes('const int pass=1;')));
assert.ok(splatVertex.some(s=>s.includes('uniform int kind;')&&s.includes('const int pass=2;')));
// The camera reaches the shader.
const uniforms=gl.calls.filter(c=>c[0].startsWith('uniform')).map(c=>[c[0],c[1],c.slice(2)]);
assert.ok(uniforms.some(([m,name,args])=>name==='focal'&&Math.abs(args[0]-100/(2*Math.tan(.5)))<1e-9));
assert.ok(uniforms.some(([m,name])=>name==='sunDirection'));
// A second frame compiles nothing new.
const compiled=gl.calls.filter(c=>c[0]==='linkProgram').length;
renderer.render({camera,volume:[{first:10,count:5,switches:grass}],now:16});
assert.equal(gl.calls.filter(c=>c[0]==='linkProgram').length,compiled);
// A batch with an undeclared switch is a programming error.
assert.throws(()=>renderer.render({camera,volume:[{first:0,count:1,switches:{colour:1}}],now:32}),/colour/);
// No WebGL 2: a clear error.
assert.throws(()=>makeSplatRenderer({getContext:()=>null},{capacity:1}),/WebGL 2/);
console.log('engine-renderer ok');
