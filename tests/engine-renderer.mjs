import assert from 'node:assert/strict';
import {fakeGl} from './fake-gl.mjs';
import {makeSplatRenderer} from '../src/engine/renderer.js';
import {paceCompiles,settlePrograms} from '../src/engine/gl.js';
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
// programKey: kinds 4 and 5 share one program, in which kind is a uniform set per draw.
{
  const gl=fakeGl();
  const canvas={clientWidth:200,clientHeight:100,width:0,height:0,getContext:()=>gl};
  const shared=makeSplatRenderer(canvas,{hooks:standardHooks,switches:{kind:'int'},capacity:64,noTimer:true,
    programKey:key=>key.kind===4||key.kind===5?{...key,kind:[4,5]}:key});
  shared.store.commit();
  shared.prepare([{pass:2,countOnly:false,kind:4},{pass:2,countOnly:false,kind:5}]);
  const links=()=>gl.calls.filter(c=>c[0]==='linkProgram').length;
  const prepared=links();
  shared.render({camera,volume:[{first:0,count:3,switches:{kind:4}},{first:3,count:3,switches:{kind:5}},{first:6,count:3,switches:{kind:6}}],now:0});
  const sources=gl.calls.filter(c=>c[0]==='shaderSource').map(c=>c[2]).filter(s=>s.includes('fetchSplat(firstSplat+instance'));
  assert.equal(sources.filter(s=>s.includes('const int pass=2;')&&s.includes('uniform int kind;')&&s.includes('const bool countOnly=false;')).length,1,'eine gemeinsame Akkumulation für 4 und 5');
  assert.ok(sources.some(s=>s.includes('const int pass=2;')&&s.includes('const int kind=6;')));
  assert.equal(links(),prepared+3,'Referenztiefe 4/5 und beide Pässe für 6 kommen dazu');
  const kinds=gl.calls.filter(c=>c[0]==='uniform1i'&&c[1]==='kind').map(c=>c[2]);
  assert.ok(kinds.includes(4)&&kinds.includes(5),'die Art je Zeichnung als Uniform');
}
// First draws (prime): every program given to prepare, and the counter's, is drawn once as soon as
// it is ready in its turn: one instance, scissored to one pixel of a 1 × 1 target with as many
// attachments as its fragment shader has outputs; each with an account [name, seconds, began, ended].
{
  paceCompiles(true);
  const gl=fakeGl();
  const canvas={clientWidth:200,clientHeight:100,width:0,height:0,getContext:()=>gl};
  const r=makeSplatRenderer(canvas,{hooks:standardHooks,switches:{kind:'int'},capacity:64,noTimer:true});
  const before=gl.calls.length;
  r.prepare([{pass:2,countOnly:false,kind:4},{pass:1,countOnly:false,kind:4}]);
  await settlePrograms(gl);
  await new Promise(resolve=>setTimeout(resolve,30));
  paceCompiles(false);
  const calls=gl.calls.slice(before);
  const primes=calls.map((c,i)=>[c,i]).filter(([c])=>c[0]==='drawArraysInstanced');
  assert.equal(primes.length,3,'zwei Programme und das des Zählers');
  for(const [c,i] of primes){
    assert.deepEqual(c.slice(1),['TRIANGLE_STRIP',0,4,1],'eine Instanz');
    const state=calls.slice(Math.max(0,i-40),i).map(x=>x[0]);
    assert.ok(state.includes('scissor')&&state.includes('bindFramebuffer'),'ein Pixel eines kleinen Ziels');
    assert.ok(!calls.slice(Math.max(0,i-40),i).some(x=>x[0]==='enable'&&x[1]==='RASTERIZER_DISCARD'),'keine abgeschaltete Rasterung');
  }
  assert.equal(r.primeFrames.length,3);
  assert.ok(r.primeFrames.every(([name,seconds,began,ended])=>typeof name==='string'&&seconds>=0&&ended>=began));
  assert.ok(r.primeFrames.some(([name])=>name.includes('countOnly=true')),'der Zähler');
  assert.ok(calls.some(c=>c[0]==='texStorage2D'&&c[3]==='RGBA16F'&&c[4]===1&&c[5]===1),'Ziel 1 × 1');
}
console.log('engine-renderer ok');
