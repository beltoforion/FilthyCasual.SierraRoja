// The shaders of the sun shadows and the ambient occlusion compile and link in a
// real WebGL 2: the game's splat shader in the colour, volume and sun-view
// passes, the composite with its occlusion passes, the terrain horizon and the
// interface for full-screen passes (sun-shadow.js). Compiled in headless Chrome
// on about:blank; every request is blocked. Without Chrome the test is skipped.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fakeGl} from './fake-gl.mjs';
import {buildSplatShader} from '../src/engine/splat-shader.js';
import {makeShaderFamily} from '../src/engine/shader-family.js';
import {makePipeline} from '../src/engine/pipeline.js';
import {makeTerrainShadow} from '../src/terrain-shadow.js';
import {sunShadowGLSL} from '../src/sun-shadow.js';
import {splatHooks,startRenderer} from '../src/render.js';

// Collect sources through the recording stand-in: [vertex, fragment] pairs.
function pairs(gl){
  const sources=gl.calls.filter(c=>c[0]==='shaderSource').map(c=>c[2]),out=[];
  for(let i=0;i+1<sources.length;i+=2)out.push([sources[i],sources[i+1]]);
  return out;
}
const programs=[];
{ // The game's splat shader: sky, terrain, car, trees and facades in the passes that shade or cast.
  const gl=fakeGl(),{vertex,fragment}=buildSplatShader(splatHooks);
  // As engine/renderer.js builds it: gaussOnly every program has, both ways (with and without the boxes' code).
  const family=makeShaderFamily(gl,vertex,fragment,{pass:'int',countOnly:'bool',gaussOnly:'bool',batchKind:'int'});
  for(const pass of [0,2,6])for(const batchKind of [-1,1,3,5])for(const gaussOnly of [true,false])family.variant({pass,countOnly:false,gaussOnly,batchKind});
  programs.push(...pairs(gl).map(p=>['splat',...p]));
}
{ // Compact programs share the passes, including the debug counter.
  const gl=fakeGl();
  startRenderer({getContext:()=>gl},{compact:true,noTimer:true});
  const compact=pairs(gl).filter(([vertex])=>vertex.includes('fetchSplat('));
  assert.equal(compact.length,7);
  programs.push(...compact.map((p,i)=>['compact '+i,...p]));
}
{ // Composite, occlusion and blur.
  const gl=fakeGl(),pipeline=makePipeline(gl,{stages:[{name:'s',mode:'blend'}],family:{release(){}},noTimer:true});
  pipeline.render({width:8,height:4,clear:[0,0,0],content:{},volume:[],now:0,draw(){},
    post:{occlusion:1,stageShadow:1,camera:{eye:[0,0,0],forward:[0,1,0],right:[1,0,0],up:[0,0,1]}},
    sunMap:{render(){},writeTo(){}}});
  programs.push(...pairs(gl).map(p=>['pipeline',...p]));
}
{ // The terrain horizon.
  const gl=fakeGl();makeTerrainShadow(gl,{bind(){},height:1});
  programs.push(...pairs(gl).map(p=>['terrain',...p]));
}
// A full-screen pass of its own that asks for the sun's visibility.
programs.push(['sunVisibility',`#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`,`#version 300 es
precision highp float;
${sunShadowGLSL}
out vec4 result;
void main(){result=vec4(sunVisibility(vec3(gl_FragCoord.xy,10.)));}`]);
assert.ok(programs.length>=12,'Programme gesammelt');
assert.ok(programs.some(([,v])=>v.includes('const int pass=6;')),'die Sonnensicht ist dabei');

let chromium;
try{chromium=createRequire(import.meta.url)('playwright-core').chromium}
catch{try{chromium=createRequire('/home/user/Dokumente/GitHub/FilthyCasual.SplatDrive/package.json')('playwright-core').chromium}catch{}}
if(!chromium){console.log('Schatten-Shader: übersprungen (kein playwright-core)');process.exit(0)}
let browser;
try{
  browser=await chromium.launch({channel:'chrome',headless:true,
    args:['--ignore-gpu-blocklist','--enable-gpu','--use-angle=default','--no-first-run','--no-default-browser-check',
      '--disable-background-networking','--disable-component-update','--disable-sync']});
}catch(error){console.log('Schatten-Shader: übersprungen (kein Chrome)',error.message.split('\n')[0]);process.exit(0)}
try{
  const context=await browser.newContext();
  await context.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1')?r.continue():r.abort());
  const page=await context.newPage();
  await page.goto('about:blank');
  const failures=await page.evaluate(programs=>{
    const gl=document.createElement('canvas').getContext('webgl2');
    if(!gl)return null;
    const out=[];
    for(const [name,vs,fs] of programs){
      const program=gl.createProgram();
      for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
        const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))out.push(`${name}: ${gl.getShaderInfoLog(shader).slice(0,600)}`);
        gl.attachShader(program,shader);
      }
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))out.push(`${name} (link): ${gl.getProgramInfoLog(program).slice(0,600)}`);
    }
    return out;
  },programs);
  if(failures===null)console.log('Schatten-Shader: übersprungen (kein WebGL 2)');
  else{
    assert.deepEqual(failures,[],'Shader übersetzen');
    console.log(`Schatten-Shader: ${programs.length} Programme übersetzt und gebunden`);
  }
}finally{await browser.close()}
