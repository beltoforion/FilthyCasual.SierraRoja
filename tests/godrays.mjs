// Light shafts: the passes run only when a frame asks for them, the switch turns
// them off, the cloud maps hold clouds and gaps, and every shader compiles in a
// real (headless) browser when one is installed.
import assert from 'node:assert/strict';
import {fakeGl} from './fake-gl.mjs';
import {makePipeline,composite} from '../src/engine/pipeline.js';
import {godrayShaders,godrayComposite} from '../src/engine/godrays.js';
import {bakeCloudShadows,makeGodrayFeed,godrayVisibility,airAt} from '../src/godrays.js';
import {makeSky} from '../src/world.js';

const stages=[{name:'sky',mode:'backdrop'}];
const family={release(){}};
const camera={eye:[0,0,2],forward:[0,1,0],right:[1,0,0],up:[0,0,1],fov:1};
const shafts={sun:[0,.94,.34],tint:[1,.8,.6,1],medium:[.002,100,0,1.2],phase:[.62,-.3,.12,.05],reach:[520,130,1400,0],
  shade:1,sky:.8,camera,focal:300};
function frame(extra={}){
  return {width:16,height:8,clear:[0,0,0],content:{},volume:[{id:'a'}],now:0,draw(){},...extra};
}
const draws=gl=>gl.calls.filter(c=>c[0]==='drawArrays').length;
const programs=gl=>gl.calls.filter(c=>c[0]==='linkProgram').length;
let base=0;

{ // Without the option nothing of the shafts is compiled or drawn.
  const gl=fakeGl(),pipeline=makePipeline(gl,{stages,family,noTimer:true});
  assert.equal(pipeline.godrays,null);
  base=programs(gl);
  assert.equal(base,5,'nur das Composite und die vier von post.js');
  pipeline.render(frame({godrays:shafts}));
  assert.equal(draws(gl),1);
  assert.ok(!composite().includes('godray'));
}
{ // With the option: four programs more, four passes when a frame asks, none when it does not.
  const gl=fakeGl(),pipeline=makePipeline(gl,{stages,family,noTimer:true,godrays:{visibility:godrayVisibility}});
  assert.ok(pipeline.godrays);
  assert.equal(programs(gl),base+3,'dazu Vorbereitung, Marsch, Weichzeichner');
  pipeline.render(frame());
  assert.equal(draws(gl),1,'ausgeschaltet: nur das Composite');
  const tint=gl.calls.filter(c=>c[0]==='uniform4fv'&&c[1]==='godrayTint').at(-1);
  assert.deepEqual(tint[2],[0,0,0,0],'ausgeschaltet: das Composite addiert nichts');
  gl.calls.length=0;
  pipeline.render(frame({godrays:shafts}));
  assert.equal(draws(gl),5,'Vorbereitung, Marsch, zweimal Weichzeichner, Composite');
  const viewports=gl.calls.filter(c=>c[0]==='viewport').map(c=>c.slice(1).join('x'));
  assert.ok(viewports.includes('0x0x8x4'),'halbe Auflösung');
  assert.equal(viewports.at(-1),'0x0x16x8','danach wieder volle Größe');
}
{ // A cheaper march (the quality setting) is compiled once, at its first use.
  const gl=fakeGl(),pipeline=makePipeline(gl,{stages,family,noTimer:true,godrays:{visibility:godrayVisibility}});
  const first=programs(gl);
  pipeline.render(frame({godrays:{...shafts,steps:10,taps:4}}));
  pipeline.render(frame({godrays:{...shafts,steps:10,taps:4}}));
  assert.equal(programs(gl),first+1,'eine Variante dazu');
  pipeline.render(frame({godrays:shafts}));
  assert.equal(programs(gl),first+1,'die gewohnte bleibt');
}
{ // Without float colour buffers there are no shafts at all.
  const gl=fakeGl({extensions:new Set()}),pipeline=makePipeline(gl,{stages,family,noTimer:true,godrays:{visibility:godrayVisibility}});
  assert.equal(pipeline.godrays,null);
  pipeline.render(frame({godrays:shafts}));
  assert.equal(draws(gl),0);
}

// The cloud maps: shadows and gaps in each band, the storm deck nearly closed.
const sky=makeSky(),maps=bakeCloudShadows(sky);
for(let band=0;band<3;band++){
  let sum=0,open=0;const n=maps.cumulusSize**2;
  for(let i=0;i<n;i++){const v=maps.cumulus[4*i+band]/255;sum+=v;if(v<.1)open++}
  assert.ok(sum/n>.05&&sum/n<.6,`Band ${band}: mittlere Deckung ${(sum/n).toFixed(2)}`);
  assert.ok(open/n>.3,`Band ${band}: Lücken`);
}
assert.ok(maps.storm.reduce((a,v)=>a+v,0)/maps.storm.length/255>.6,'Gewitterdecke');

// The switch and the sun: off, below the horizon or at night without fog no frame is made.
const feed=makeGodrayFeed(sky,null),cam={eye:[0,0,5]};
const ask=(settings,sun)=>feed.frame({settings:{weather:'day',...settings},cam,sun,seconds:0,vehicle:null,now:0});
assert.equal(ask({godrays:0},[0,.95,.3]),null,'ausgeschaltet');
assert.equal(ask({godrays:false},[0,.95,.3]),null,'ausgeschaltet');
assert.equal(ask({godrays:1},[0,.99,-.12]),null,'Sonne unter dem Horizont');
const low=ask({godrays:1},[0,.98,.17]),high=ask({godrays:1},[0,.5,.87]);
assert.ok(low&&high);
assert.ok(low.tint[0]>high.tint[0],'tiefe Sonne kräftiger');
assert.ok(low.tint[2]/low.tint[0]<high.tint[2]/high.tint[0],'tiefe Sonne wärmer');
const storm=ask({godrays:1,weather:'storm'},[0,.9,.4]),snow=ask({godrays:1,weather:'snow'},[0,.9,.4]);
assert.ok(storm.medium[0]>high.medium[0],'Gewitter: dichtere Luft');
assert.ok(snow.tint[2]>snow.tint[0],'Schnee: kalt');
assert.equal(ask({godrays:2},[0,.98,.17]).tint[3],2,'2 zeigt die Strahlen allein');
assert.ok(airAt(330,-735,null).density>1,'Wüstenstaub am Arco Rojo');

// The shaders compile and link in a headless browser (skipped when none is installed).
let chromium=null;
try{({chromium}=await import('playwright-core'))}catch{}
if(!chromium){console.log('godrays ok (ohne Browser: Shader nicht übersetzt)');process.exit(0)}
let browser;
try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--ignore-gpu-blocklist','--enable-gpu','--use-angle=default',
    '--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync']});
}catch(error){console.log('godrays ok (kein Chrome: Shader nicht übersetzt)');process.exit(0)}
try{
  const context=await browser.newContext();
  await context.route('**/*',r=>/^(http:\/\/127\.0\.0\.1|about:|data:)/.test(r.request().url())?r.continue():r.abort());
  const page=await context.newPage();
  await page.goto('about:blank');
  const s=godrayShaders(godrayVisibility);
  const pairs={prepare:[s.vertex,s.prepare],march:[s.vertex,s.march],blur:[s.vertex,s.blur],
    composite:[s.vertex,composite({shafts:true})],plain:[s.vertex,composite()]};
  const result=await page.evaluate(pairs=>{
    const gl=document.createElement('canvas').getContext('webgl2');
    if(!gl)return null;
    const out={};
    for(const [name,[vertex,fragment]] of Object.entries(pairs)){
      const program=gl.createProgram();let log='';
      for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
        const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))log+=gl.getShaderInfoLog(shader);
        gl.attachShader(program,shader);
      }
      gl.linkProgram(program);
      if(!log&&!gl.getProgramParameter(program,gl.LINK_STATUS))log=gl.getProgramInfoLog(program);
      out[name]=log;
    }
    return out;
  },pairs);
  if(!result){console.log('godrays ok (kein WebGL 2 im Browser: Shader nicht übersetzt)');process.exit(0)}
  for(const [name,log] of Object.entries(result))assert.equal(log,'',`${name}: ${log}`);
  assert.ok(composite({shafts:true}).includes(godrayComposite.trim().slice(0,40)));
  console.log('godrays ok (Shader übersetzt: '+Object.keys(result).join(', ')+')');
}finally{await browser.close()}
