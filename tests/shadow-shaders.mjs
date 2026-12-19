// The shaders of the sun shadows and the ambient occlusion compile and link in a
// real WebGL 2: the game's splat shader in the colour, volume and sun-view
// passes, the water grid, the composite with its occlusion passes, the terrain horizon and the
// interface for full-screen passes (sun-shadow.js). Compiled in headless Chrome
// on about:blank; every request is blocked. Without Chrome the test is skipped.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fakeGl} from './fake-gl.mjs';
import {makePipeline} from '../src/engine/pipeline.js';
import {makeTerrainShadow} from '../src/terrain-shadow.js';
import {sunShadowGLSL} from '../src/sun-shadow.js';
import {makeSurface,waterGrid,waterGridSkip} from '../src/water-grid.js';
import {tsunamiGrid} from '../src/tsunami-flow.js';
import {startRenderer} from '../src/render.js';

// Collect sources through the recording stand-in: [vertex, fragment] pairs.
function pairs(gl){
  const sources=gl.calls.filter(c=>c[0]==='shaderSource').map(c=>c[2]),out=[];
  for(let i=0;i+1<sources.length;i+=2)out.push([sources[i],sources[i+1]]);
  return out;
}
const programs=[];
{ // The production programs share colour, depth, sun view and debug passes.
  const gl=fakeGl();
  startRenderer({getContext:()=>gl},{noTimer:true});
  const splats=pairs(gl).filter(([vertex])=>vertex.includes('fetchSplat('));
  assert.equal(splats.length,7);
  programs.push(...splats.map((p,i)=>['splat '+i,...p]));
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
{
  const gl=fakeGl();makeSurface(gl,{});
  const [water]=pairs(gl);
  programs.push(['water',...water]);
}
// A full-screen pass of its own that asks for the sun's visibility.
programs.push(['sunVisibility',`#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`,`#version 300 es
precision highp float;
${sunShadowGLSL}
out vec4 result;
void main(){result=vec4(sunVisibility(vec3(gl_FragCoord.xy,10.)));}`]);
assert.ok(programs.length>=12,'Programme gesammelt');
assert.ok(programs.some(([,v])=>v.includes('uniform int pass;')&&v.includes('if(pass==6)')),'die Sonnensicht ist dabei');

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
  const failures=await page.evaluate(({programs,side,dx,skips})=>{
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
      if(name==='water')gl.transformFeedbackVaryings(program,['where'],gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))out.push(`${name} (link): ${gl.getProgramInfoLog(program).slice(0,600)}`);
      else if(name==='water'){
        // Read a row from the actual vertex shader on both sides of a
        // camera snap. Each solver line must survive, even at negative X.
        gl.useProgram(program);
        gl.enable(gl.RASTERIZER_DISCARD);
        const row=new Float32Array(3*side),target=gl.TRANSFORM_FEEDBACK_BUFFER;
        gl.bindBufferBase(target,0,gl.createBuffer());
        gl.bufferData(target,row.byteLength,gl.STREAM_READ);
        for(const skip of skips)for(const x of [-1987.1,-493.9,-336.001,-335.999,15.999,16.001]){
          gl.uniform1f(gl.getUniformLocation(program,'gridSkip'),skip);
          gl.uniform3f(gl.getUniformLocation(program,'eye'),x,0,95);
          gl.beginTransformFeedback(gl.POINTS);
          gl.drawArrays(gl.POINTS,side*(side-1)/2,side);
          gl.endTransformFeedback();
          gl.getBufferSubData(target,0,row);
          const xs=row.filter((_,i)=>i%3===0);
          if(xs.some((v,i)=>!Number.isFinite(v)||i>0&&v<=xs[i-1]))out.push('water: folded grid');
          const reach=skip>=142?3000:960;
          for(let u=Math.ceil((x-reach)/dx)*dx;u<x+reach;u+=dx){
            if(!xs.includes(u)){out.push('water: missing flow line '+u+' at '+x);break}
          }
        }
        gl.disable(gl.RASTERIZER_DISCARD);
      }
    }
    return out;
  },{programs,side:waterGrid().side,dx:tsunamiGrid.dx,skips:[2,20,48,95,205,351].map(waterGridSkip)});
  if(failures===null)console.log('Schatten-Shader: übersprungen (kein WebGL 2)');
  else{
    assert.deepEqual(failures,[],'Shader übersetzen');
    console.log(`Schatten-Shader: ${programs.length} Programme übersetzt und gebunden`);
  }
}finally{await browser.close()}
