import assert from 'node:assert/strict';
import {packSplat,sourceFloats,recordFloats} from '../src/engine/splat-format.js';
import {rankShadowCasters} from '../src/engine/shadow-casters.js';
import {detailCount,packInstance,instanceFloats} from '../src/engine/instances.js';

{ // A source splat becomes a 16-float record: centre+opacity, axes+type, rotation, colour+material.
  assert.equal(sourceFloats,15);assert.equal(recordFloats,16);
  const source=new Float32Array(30),records=new Float32Array(48);
  source.set([1,2,3, .5,.6,.7, .1,.2,.3, 0, .9, 4, 0,0, 12],15);
  packSplat(records,2,source,1,5);
  const r=[...records.subarray(32,48)].map(v=>+v.toFixed(5));
  assert.deepEqual(r.slice(0,8),[1,2,3,.9,.5,.6,.7,5]);
  assert.deepEqual(r.slice(8,12),[1,0,0,0],'ohne Drehung und Neigung die Einheitsdrehung');
  assert.deepEqual(r.slice(12,16),[.1,.2,.3,12]);
  assert.ok(records.subarray(0,32).every(v=>v===0),'andere Datensätze bleiben unberührt');
  // A yaw of 180° about the vertical axis.
  source[15+9]=Math.PI;packSplat(records,0,source,1,0);
  assert.ok(Math.abs(records[8])<1e-6&&Math.abs(records[11]-1)<1e-6);
  // The caller may override the material.
  packSplat(records,0,source,1,0,17);assert.equal(records[15],17);
}
{ // Shadow casters are ranked by their projected shadow near the view; the weakest kept one fades out.
  const cam={eye:[0,0,0],forward:[0,1,0]};
  const near={x:0,y:20,z:0,h:10,rx:5,ry:5},far={x:0,y:400,z:0,h:10,rx:5,ry:5},behind={x:0,y:-20,z:0,h:10,rx:5,ry:5};
  const casters=[far,behind,near];
  const count=rankShadowCasters(casters,cam,[0,0,1],2);
  assert.equal(count,2);
  assert.deepEqual(casters.slice(0,2),[near,behind],'nah vor fern, vorne vor hinten');
  assert.ok(near.score>behind.score&&behind.score>far.score);
  assert.equal(near.weight,1);
  assert.ok(behind.weight>0&&behind.weight<=1);
  // Fewer casters than the limit: all are kept at full weight.
  assert.equal(rankShadowCasters([near],cam,[0,0,1],4),1);assert.equal(near.weight,1);
}
{ // Detail: the first level whose range holds the distance, else the coarsest.
  const levels=[[42,900],[175,300]];
  assert.equal(detailCount(10,levels,40),900);
  assert.equal(detailCount(42,levels,40),300);
  assert.equal(detailCount(174.9,levels,40),300);
  assert.equal(detailCount(500,levels,40),40);
  // An instance record: position, scale, heading as cosine and sine, tint and one free value.
  assert.equal(instanceFloats,8);
  const target=new Float32Array(16);
  packInstance(target,8,{x:1,y:2,z:3,scale:4,c:.6,s:.8,tint:.5},7);
  assert.deepEqual([...target.subarray(8)].map(v=>+v.toFixed(5)),[1,2,3,4,.6,.8,.5,7]);
}
console.log('engine-content ok');
{ // Direct records and the rotation onto a direction.
  const {writeSplat,towards}=await import('../src/engine/splat-format.js');
  const rotate=(v,[w,x,y,z])=>{            // v + 2 q × (q × v + w v), as in the shader
    const c=[y*v[2]-z*v[1]+w*v[0],z*v[0]-x*v[2]+w*v[1],x*v[1]-y*v[0]+w*v[2]];
    return [v[0]+2*(y*c[2]-z*c[1]),v[1]+2*(z*c[0]-x*c[2]),v[2]+2*(x*c[1]-y*c[0])];
  };
  for(const n of [[1,0,0],[0,1,0],[0,0,1],[0,0,-1],[.6,0,.8],[-.48,.64,-.6]]){
    const turned=rotate([0,0,1],towards(n));
    assert.ok(turned.every((v,i)=>Math.abs(v-n[i])<1e-9),`Z wird auf ${n} gedreht`);
  }
  const records=new Float32Array(32);
  writeSplat(records,1,{position:[1,2,3],axes:[4,5,6],colour:[.5,.25,.125],opacity:.5,type:2,material:9});
  assert.deepEqual([...records.subarray(16)],[1,2,3,.5,4,5,6,2,1,0,0,0,.5,.25,.125,9]);
}
console.log('engine-content: direct records ok');
