import assert from 'node:assert/strict';
import {fakeGl} from './fake-gl.mjs';
import {sceneGroups,sceneKey} from '../src/scene-shaders.js';
import {startRenderer} from '../src/render.js';
import {makeSplatRenderer} from '../src/engine/renderer.js';
import {standardHooks} from '../src/engine/standard.js';
import {lookAt} from '../src/engine/camera.js';

const sources=gl=>gl.calls.filter(c=>c[0]==='shaderSource'&&c[2].includes('fetchSplat(')).map(c=>c[2]);
{
  const gl=fakeGl();
  const engine=startRenderer({getContext:()=>gl},{noTimer:true});
  assert.equal(sources(gl).length,7);
  // Check what actually reaches the driver, including the absence of unrelated
  // generators and per-pixel work in each of the prepared programs.
  const vertices=sources(gl);
  const fragments=gl.calls.filter(c=>c[0]==='shaderSource'&&c[2].includes('flat in vec4 shapeExtent;')).map(c=>c[2]);
  assert.equal(fragments.length,sceneGroups.length);
  for(const [i,kinds] of sceneGroups.entries()){
    const has=kind=>kinds.includes(kind);
    const vertex=vertices[i],fragment=fragments[i];
    for(const [name,kind] of [['growCover',4],['growGravel',7],['growRock',9]])
      assert.equal(vertex.includes(name+'('),has(kind),name+' in '+kinds);
    assert.equal(vertex.includes('surveyProfile('),has(4)||has(7));
    assert.equal(fragment.includes('sunMapVisibility('),has(0));
    assert.equal(fragment.includes('groundOcclusion('),has(-1)||has(-2));
    assert.equal(fragment.includes('clipStone('),has(0)||has(5));
    assert.equal(fragment.includes('textureLod(surfaceMaps,'),has(0)||has(5));
    if(has(3)||has(8))assert.ok(!fragment.includes('surfaceMaps'));
    assert.equal(vertex.includes('surfaceType==M_officeGlass'),has(0)||has(5));
    assert.equal(fragment.includes('shrubLeaves'),has(0)||has(3)||has(8));
    assert.equal(fragment.includes('pondClip(depth)'),has(1)||has(3)||has(8));
  }
  for(const text of sources(gl)){
    assert.doesNotMatch(text,/fireSplats|(?:surface|albedo)\.r[><=]+1\.01/);
    assert.ok(text.includes('surfaceType==M_wakeSpray?7.'));
    assert.ok(text.includes('surfaceType==M_smokeVeil)blendWeight=-3.25;'));
    assert.ok(text.includes('surfaceType==M_flameVeil)blendWeight=-4.;'));
  }
  for(const text of sources(gl))for(const name of ['int pass','bool countOnly','bool gaussOnly','int batchKind'])
    assert.ok(text.includes('uniform '+name+';'));
  // All kinds, even a new combination of pass and shape, reuse the prepared programs.
  engine.prepare(Array.from({length:15},(_,i)=>({batchKind:i-3,pass:6,countOnly:false,gaussOnly:true})));
  assert.equal(sources(gl).length,7);
}

// Two batches draw reference depth, colour and counter with one program. The
// next frame must turn the counter back off even when it starts on that program.
{
  const gl=fakeGl(),canvas={clientWidth:100,clientHeight:50,getContext:()=>gl};
  const r=makeSplatRenderer(canvas,{hooks:standardHooks,switches:{batchKind:'int'},capacity:16,noTimer:true,
    programKey:sceneKey,shareCount:true});
  r.store.commit();
  const camera=lookAt([0,-10,0],[0,0,0],1);
  const volume=[3,8].map((batchKind,i)=>({first:2*i,count:2,switches:{batchKind,gaussOnly:i===0}}));
  r.render({camera,volume,count:volume,now:0});
  r.render({camera,volume,now:20});
  assert.equal(sources(gl).length,1);
  const values=name=>gl.calls.filter(c=>c[0]==='uniform1i'&&c[1]===name).map(c=>c[2]);
  assert.deepEqual(values('countOnly'),[0,1,0]);
  assert.deepEqual(values('pass'),[1,2,1,2]);
  assert.deepEqual(values('batchKind'),[3,8,3,8,3,8,3,8,3,8]);
  assert.deepEqual(values('gaussOnly'),[1,0,1,0,1,0,1,0,1,0]);
}

console.log('Szenen-Shader und gemeinsame Durchgänge geprüft');
