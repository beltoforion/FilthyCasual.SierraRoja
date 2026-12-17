import assert from 'node:assert/strict';
import {fakeGl} from './fake-gl.mjs';
import {compactKey,shaderMode} from '../src/compact-shaders.js';
import {startRenderer} from '../src/render.js';
import {makeSplatRenderer} from '../src/engine/renderer.js';
import {standardHooks} from '../src/engine/standard.js';
import {lookAt} from '../src/engine/camera.js';

for(const platform of ['Windows','Win32','Win64']){
  assert.equal(shaderMode(null,platform),'compact');
  assert.equal(shaderMode('first',platform),'compact');
  assert.equal(shaderMode('drive',platform),'drive');
  assert.equal(shaderMode('full',platform),'full');
}
assert.equal(shaderMode(null,'Linux'),'drive');
assert.equal(shaderMode('compact','Linux'),'compact');

const sources=gl=>gl.calls.filter(c=>c[0]==='shaderSource'&&c[2].includes('fetchSplat(')).map(c=>c[2]);
for(const [options,expected] of [[{},true],[{compact:false},false],[{compact:true},true]]){
  const gl=fakeGl();
  const engine=startRenderer({getContext:()=>gl},{noTimer:true,...options});
  assert.equal(engine.compact,expected);
  assert.equal(sources(gl).length,expected?7:22);
  if(expected){
    for(const text of sources(gl))for(const name of ['int pass','bool countOnly','bool gaussOnly','int batchKind'])
      assert.ok(text.includes('uniform '+name+';'));
    // All kinds, even a new combination of pass and shape, reuse the prepared programs.
    engine.prepare(Array.from({length:15},(_,i)=>({batchKind:i-3,pass:6,countOnly:false,gaussOnly:true})));
    assert.equal(sources(gl).length,7);
  }
}

// Two batches draw reference depth, colour and counter with one program. The
// next frame must turn the counter back off even when it starts on that program.
{
  const gl=fakeGl(),canvas={clientWidth:100,clientHeight:50,getContext:()=>gl};
  const r=makeSplatRenderer(canvas,{hooks:standardHooks,switches:{batchKind:'int'},capacity:16,noTimer:true,
    programKey:compactKey,shareCount:true});
  r.store.commit();
  const camera=lookAt([0,-10,0],[0,0,0],1);
  const volume=[3,5].map((batchKind,i)=>({first:2*i,count:2,switches:{batchKind,gaussOnly:i===0}}));
  r.render({camera,volume,count:volume,now:0});
  r.render({camera,volume,now:20});
  assert.equal(sources(gl).length,1);
  const values=name=>gl.calls.filter(c=>c[0]==='uniform1i'&&c[1]===name).map(c=>c[2]);
  assert.deepEqual(values('countOnly'),[0,1,0]);
  assert.deepEqual(values('pass'),[1,2,1,2]);
  assert.deepEqual(values('batchKind'),[3,5,3,5,3,5,3,5,3,5]);
  assert.deepEqual(values('gaussOnly'),[1,0,1,0,1,0,1,0,1,0]);
}

// Normal play specialises the largest Gaussian batches. The same compact
// programs remain available for modeled boxes and for the debug counter.
{
  const gl=fakeGl();
  const engine=startRenderer({getContext:()=>gl},{specialize:true,noTimer:true});
  const programs=sources(gl);
  assert.equal(programs.length,12);
  assert.equal(programs.filter(s=>s.includes('const int pass=1;')&&s.includes('const bool gaussOnly=true;')).length,3);
  assert.ok(programs.every(s=>s.includes('uniform bool countOnly;')));
  engine.prepare([0,2,3,4,5,8].flatMap(batchKind=>[1,2,6].map(pass=>({pass,batchKind,countOnly:false,gaussOnly:true}))));
  assert.equal(sources(gl).length,programs.length);
}
console.log('Kompakte Shader und gemeinsame Durchgänge geprüft');
