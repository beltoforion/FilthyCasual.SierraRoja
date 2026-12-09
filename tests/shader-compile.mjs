import assert from 'node:assert/strict';
import {compileProgram,checkProgram,settlePrograms,uniformLocations} from '../src/engine/gl.js';
import {makeShaderFamily} from '../src/engine/shader-family.js';
import {makeSplatStore} from '../src/engine/splat-store.js';
import {fakeGl} from './fake-gl.mjs';

// A driver that works through its queue slowly: a fence passes after a few polls, and any
// question to the driver (a program parameter, a uniform location) while a fence is still
// open would have to wait for it. That must never happen while settling.
function slowDriver({parallel=true,failing=null,polls=3}={}){
  const calls=[],fences=[],programs=[];
  let waited=0;
  const open=()=>fences.some(f=>!f.deleted&&f.left>0);
  const gl={VERTEX_SHADER:1,FRAGMENT_SHADER:2,COMPILE_STATUS:3,LINK_STATUS:4,SYNC_GPU_COMMANDS_COMPLETE:5,SYNC_STATUS:6,SIGNALED:7,
    CURRENT_PROGRAM:8,calls,fences,programs,get waited(){return waited},
    createProgram(){const p={id:programs.length,validated:false,checked:0};programs.push(p);return p},
    createShader:type=>({type}),shaderSource(){},compileShader(){},attachShader(){},deleteShader(){},linkProgram(p){calls.push(['link',p.id])},
    fenceSync(){const f={left:polls};fences.push(f);return f},
    getSyncParameter(f){f.left--;return f.left<=0?gl.SIGNALED:0},
    deleteSync(f){f.deleted=true},flush(){},
    getExtension:name=>parallel&&name==='KHR_parallel_shader_compile'?{COMPLETION_STATUS_KHR:9}:null,
    getProgramParameter(p,name){
      if(open())waited++;
      if(name===9)return true;
      calls.push(['status',p.id]);p.checked++;
      return p.id!==failing;
    },
    validateProgram(p){p.validated=true;calls.push(['validate',p.id])},
    getShaderParameter:()=>false,getShaderInfoLog:()=>'ERROR: kaputt',getProgramInfoLog:()=>'',
    getUniformLocation(p,name){if(open())waited++;calls.push(['location',p.id,name]);return name},
    getParameter:()=>null,useProgram(p){calls.push(['use',p?.id])},
  };
  return gl;
}

{ // Compiling asks the driver nothing; the status is read when the program is needed.
  const gl=slowDriver(),program=compileProgram(gl,'v','f');
  assert.equal(gl.calls.filter(c=>c[0]==='status').length,0);
  const at=uniformLocations(gl,program,'source screen');
  assert.equal(gl.calls.filter(c=>c[0]==='location').length,0,'Orte erst beim ersten Zugriff');
  assert.equal(at.screen,'screen');
  assert.deepEqual(gl.calls.filter(c=>c[0]!=='link').map(c=>c[0]),['status','location','location'],'erst der Status, dann alle Orte');
  assert.equal(at.source,'source');assert.equal(gl.calls.length,4,'danach nichts mehr');
  assert.deepEqual(Object.keys(at),['source','screen']);
  checkProgram(gl,program);assert.equal(program.checked,1,'einmal geprüft');
}
{ // A failed program reports the compiler's log when it is checked.
  const gl=slowDriver({failing:0}),program=compileProgram(gl,'v','f');
  assert.throws(()=>checkProgram(gl,program),/kaputt/);
}
for(const parallel of [true,false]){ // Settling never waits for the driver, with and without the extension.
  const gl=slowDriver({parallel}),family=makeShaderFamily(gl,'#version 300 es\n//@constants\n','#version 300 es\n//@constants\n',{pass:'int'});
  family.prepare([{pass:0},{pass:1},{pass:2}]);
  compileProgram(gl,'v','f');
  const shares=[];
  await settlePrograms(gl,share=>shares.push(share));
  assert.equal(gl.waited,0,'keine Frage an den Treiber, solange er arbeitet');
  assert.ok(gl.programs.every(p=>p.validated&&p.checked===1),'alle fertig gebunden und einmal geprüft');
  assert.ok(shares.length>1&&shares.at(-1)===1,'Fortschritt bis 1');
  assert.ok(shares.every((s,i)=>!i||s>=shares[i-1]),'der Fortschritt läuft nur vorwärts');
  // The family uses its programs without asking again.
  const asked=gl.calls.filter(c=>c[0]==='status').length;
  family.use({pass:1});
  assert.equal(gl.calls.filter(c=>c[0]==='status').length,asked);
  await settlePrograms(gl);
}
{ // A failure found while settling is reported.
  const gl=slowDriver({failing:1});
  compileProgram(gl,'v','f');compileProgram(gl,'v','f');
  await assert.rejects(settlePrograms(gl),/kaputt/);
}
{ // Collecting: use() builds the program but draws nothing and asks nothing.
  const gl=slowDriver(),family=makeShaderFamily(gl,'#version 300 es\n//@constants\n','#version 300 es\n//@constants\n',{pass:'int'});
  family.collect=true;
  assert.equal(family.use({pass:3}),false);
  assert.equal(gl.programs.length,1);
  assert.equal(gl.calls.filter(c=>c[0]==='use'||c[0]==='status').length,0);
  family.collect=false;
  assert.equal(family.use({pass:3}),true);assert.equal(gl.programs.length,1,'derselbe Schlüssel, dasselbe Programm');
  // The programs a rehearsed frame would use are collected, so that only they need be waited for.
  family.collected=new Set();family.collect=true;
  family.use({pass:3});family.use({pass:4});family.use({pass:3});
  family.collect=false;
  assert.deepEqual([...family.collected],[gl.programs[0],gl.programs[1]],'jedes gebrauchte Programm einmal');
  family.collected=null;
}
{ // The store uploaded in parts holds the same rows as one upload.
  const gl=fakeGl({maxTextureSize:4}),store=makeSplatStore(gl,2048*9);
  store.staging.forEach((_,i,a)=>{a[i]=i});
  const staging=store.staging,parts=[...store.commitParts(2)];
  assert.equal(parts.length,5,'neun Zeilen in Teilen zu zwei');
  assert.equal(store.staging,null);
  assert.ok(gl.calls.some(c=>c[0]==='texStorage3D'&&c[3]==='RGBA32F'&&c[4]===2048&&c[5]===3&&c[6]===3));
  const rows=[];
  for(const c of gl.calls.filter(c=>c[0]==='texSubImage3D')){
    const [,,,x,y,page,w,h,,,,data]=c;
    assert.equal(x,0);assert.equal(w,2048);
    for(let r=0;r<h;r++)rows[page*3+y+r]=data[r*8192];
  }
  assert.deepEqual(rows,Array.from({length:9},(_,r)=>staging[r*8192]));
}
console.log('shader-compile ok');
