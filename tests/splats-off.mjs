import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fakeGl} from './fake-gl.mjs';
import {Cloud} from '../src/cloud.js';
import {lookAt} from '../src/engine/camera.js';
import {makeRenderer} from '../src/render.js';
import {primitiveModes} from '../src/primitive.js';

globalThis.devicePixelRatio=1;
assert.deepEqual(primitiveModes,['gauss','off']);
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const selector=html.match(/<select id="primitive"[^>]*>([\s\S]*?)<\/select>/)[1];
assert.deepEqual([...selector.matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]),primitiveModes);
for(const forceFallback of [false,true]){
  const gl=fakeGl(),canvas={clientWidth:320,clientHeight:180,getContext:()=>gl};
  const sky=new Cloud(4),land=new Cloud(4),car=new Cloud(4);
  for(const cloud of [sky,land,car])cloud.add(0,0,0,1,1,1,[1,1,1]);
  sky.background=1;
  land.forest={trees:[],models:[]};
  const renderer=makeRenderer(canvas,sky,land,car,{cars:[]},new Cloud(1),null,{forceFallback,noTimer:true});
  const camera=lookAt([0,-10,0],[0,0,0],1),vehicle={x:0,y:0,z:0,frame:[1,0,0,0,1,0,0,0,1]};
  function draw(primitive,rear=false){
    gl.calls.length=0;
    renderer.settings.primitive=primitive;
    renderer.draw(camera,vehicle,true,{rear});
    return gl.calls.filter(c=>c[0]==='drawArraysInstanced').length;
  }
  assert.ok(draw('gauss')>0);
  for(const rear of [false,true]){
    assert.equal(draw('off',rear),0);
    assert.ok(renderer.passNames.includes('sky'),'the separate sky surface still renders');
    assert.equal(renderer.meta.submitted,0);
    assert.equal(renderer.meta.visible,0);
    assert.ok(renderer.meta.total>0);
  }
  assert.ok(draw('gauss')>0);
  assert.ok(renderer.meta.submitted>0);
}
console.log('splats-off ok');
