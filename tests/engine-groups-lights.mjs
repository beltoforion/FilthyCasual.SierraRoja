import assert from 'node:assert/strict';
import {fakeGl} from './fake-gl.mjs';
import {makeSplatStore} from '../src/engine/splat-store.js';
import {makePoseTable,poseFloats} from '../src/engine/groups.js';
import {nearestLights,setLights,maxLights} from '../src/engine/lights.js';
import {standardHooks,types} from '../src/engine/standard.js';

{ // Poses: group N has pose M, stored as two texels behind the splats.
  const gl=fakeGl(),store=makeSplatStore(gl,2048*2);
  store.commit();
  const poses=makePoseTable(store,2048+10,3);
  assert.equal(poseFloats,8);
  // A new table holds identity poses, so a group nobody moved stays where its splats are.
  assert.deepEqual([...poses.data.subarray(0,8)],[0,0,0,1,1,0,0,0]);
  poses.set(1,{position:[4,5,6],rotation:[0,0,0,1],scale:2});
  assert.deepEqual([...poses.data.subarray(8,16)],[4,5,6,2,0,0,0,1]);
  poses.set(2,{position:[7,8,9]});
  assert.deepEqual([...poses.data.subarray(16,24)],[7,8,9,1,1,0,0,0]);
  gl.calls.length=0;
  poses.upload();
  const sent=gl.calls.filter(c=>c[0]==='texSubImage3D');
  assert.equal(sent.length,1);
  assert.deepEqual(sent[0].slice(3,9),[10,1,0,6,1,1],'sechs Texel ab Spalte 10 der zweiten Zeile');
  assert.equal(sent[0].at(-1).length,24);
  assert.throws(()=>poses.set(3,{position:[0,0,0]}),/Gruppe 3/);
  // Pairs of texels must not be split across rows.
  assert.throws(()=>makePoseTable(store,2047,2),/gerade/);
  // The splat type that binds a splat to group n of its batch.
  assert.equal(types.group(0),16);assert.equal(types.group(5),21);
}
{ // Lights: the engine keeps the ones that reach closest to the eye.
  const lights=[];
  for(let i=0;i<12;i++)lights.push({position:[i*10,0,0],reach:5,colour:[1,1,1],id:i});
  lights.push({position:[500,0,0],reach:600,colour:[1,0,0],id:'far-but-huge'});
  const chosen=nearestLights(lights,[0,0,0],maxLights);
  assert.equal(maxLights,8);assert.equal(chosen.length,8);
  assert.equal(chosen[0].id,'far-but-huge','ein weit reichendes Licht zählt ab seinem Rand');
  assert.deepEqual(chosen.slice(1).map(l=>l.id),[0,1,2,3,4,5,6]);
  assert.equal(nearestLights(lights.slice(0,3),[0,0,0],maxLights).length,3);

  const sent={};
  const shader={uniform1i:(n,v)=>sent[n]=v,uniform4fv:(n,v)=>sent[n]=[...v],uniform3fv:(n,v)=>sent[n]=[...v]};
  setLights(shader,[{position:[1,2,3],reach:9,colour:[.5,.25,1]},
    {position:[4,5,6],reach:20,colour:[1,1,1],direction:[0,0,-2],angle:2*Math.PI/3}]);
  assert.equal(sent.lightCount,2);
  assert.deepEqual(sent['lightPosition[0]'].slice(0,8),[1,2,3,9,4,5,6,20]);
  assert.deepEqual(sent['lightColour[0]'].slice(0,6),[.5,.25,1,1,1,1]);
  // A point light shines everywhere (cosine limit -1); a spot stores its unit axis and half-angle cosine.
  assert.deepEqual(sent['lightCone[0]'].slice(0,4),[0,0,0,-1]);
  const spot=sent['lightCone[0]'].slice(4,8);
  assert.deepEqual(spot.slice(0,3),[0,0,-1]);assert.ok(Math.abs(spot[3]-.5)<1e-6);
  assert.equal(sent['lightPosition[0]'].length,maxLights*4);
  assert.throws(()=>setLights(shader,new Array(9).fill({position:[0,0,0],reach:1,colour:[1,1,1]})),/8/);
}
{ // The standard hooks declare what the helpers above set.
  const text=standardHooks.vertexDeclarations+standardHooks.source+standardHooks.shade;
  for(const name of ['lightCount','lightPosition[8]','lightColour[8]','lightCone[8]','firstPose','batchGroup'])
    assert.ok(text.includes(name),`${name} fehlt in den Standard-Bausteinen`);
}
console.log('engine-groups-lights ok');
