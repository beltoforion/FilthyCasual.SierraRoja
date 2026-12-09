// Sun shadows and ambient occlusion: their passes and targets exist only while
// they are switched on, and the light maps keep to their fixed sizes and budgets.
import assert from 'node:assert/strict';
import {fakeGl} from './fake-gl.mjs';
import {makePipeline} from '../src/engine/pipeline.js';
import {makeSunMap,sunCascades} from '../src/engine/shadow-map.js';
import {makeTerrainShadow} from '../src/terrain-shadow.js';
import {sunShadowGLSL,bindSunShadow} from '../src/sun-shadow.js';

const stages=[{name:'sky',mode:'backdrop',occluding:false},{name:'floor',mode:'depth'},{name:'paint',mode:'blend'}];
const family={release(){}};
const camera={eye:[0,0,2],forward:[0,1,0],right:[1,0,0],up:[0,0,1]};
function frame(extra={}){
  const drawn=[];
  return {drawn,spec:{width:8,height:4,clear:[0,0,0],content:{sky:[{pass:0,batches:[{id:'s'}]}],paint:[{pass:0,batches:[{id:'p'}]}]},
    volume:[{id:'a'}],now:0,draw:(b,pass)=>drawn.push(`${b.id}:${pass}`),...extra}};
}
const screenDraws=gl=>gl.calls.filter(c=>c[0]==='drawArrays').length;

{ // All switched off: no sun view, no occlusion, no stage-depth target, one composite triangle.
  const gl=fakeGl(),pipeline=makePipeline(gl,{stages,family,noTimer:true});
  const built=gl.calls.filter(c=>c[0]==='createProgram').length;
  pipeline.render(frame({post:{grade:0,occlusion:0}}).spec);
  assert.deepEqual(pipeline.passNames,['sky','paint','referenceDepth','accumulation','composite']);
  assert.equal(pipeline.deep,false,'kein Tiefenziel der Bühnen ohne Verdeckung, Schatten und Dunst');
  assert.equal(screenDraws(gl),1);
  assert.equal(gl.calls.filter(c=>c[0]==='createProgram').length,built,'keine Programme für Verdeckung');
  // The full-size targets of the picture (post.js adds its own frame after them). The optical
  // depth has four channels: the volume writes its own depth beside it, by which the composite
  // hazes it (pipeline.js).
  const formats=gl.calls.filter(c=>c[0]==='texStorage2D'&&c[4]===8).map(c=>c[3]).slice(0,4);
  assert.deepEqual(formats,['RGBA16F','RGBA16F','RGBA16F','DEPTH_COMPONENT24'],'nur die Ziele des Grundbilds');
}
{ // Occlusion on: one half-resolution pass and two blur passes before the composite.
  const gl=fakeGl(),pipeline=makePipeline(gl,{stages,family,noTimer:true});
  pipeline.render(frame({post:{occlusion:1,focal:4}}).spec);
  assert.deepEqual(pipeline.passNames,['sky','paint','referenceDepth','accumulation','occlusion','composite']);
  assert.equal(pipeline.deep,true);
  assert.equal(screenDraws(gl),4);
  assert.ok(gl.calls.some(c=>c[0]==='viewport'&&c[3]===4&&c[4]===2),'halbe Auflösung');
  // Switched off again, the targets go.
  const before=gl.calls.filter(c=>c[0]==='deleteTexture').length;
  pipeline.render(frame({post:{occlusion:0}}).spec);
  assert.equal(pipeline.deep,false);
  assert.ok(gl.calls.filter(c=>c[0]==='deleteTexture').length>before,'Ziele freigegeben');
  assert.ok(!pipeline.passNames.includes('occlusion'));
}
{ // A sun map in the frame is drawn first; without it there is no sun view.
  const gl=fakeGl(),pipeline=makePipeline(gl,{stages,family,noTimer:true});
  const sunMap={rendered:0,render(){this.rendered++},writeTo(){this.written=true}};
  pipeline.render(frame({sunMap,post:{stageShadow:1,camera}}).spec);
  assert.equal(pipeline.passNames[0],'sunView');
  assert.equal(sunMap.rendered,1);assert.equal(sunMap.written,true);
  assert.equal(pipeline.deep,true,'Bühnen reichen ihren Schatten weiter');
  pipeline.render(frame({sunMap:null,post:{stageShadow:1,camera}}).spec);
  assert.ok(!pipeline.passNames.includes('sunView'));
  assert.equal(pipeline.deep,false);
}
{ // The light maps: fixed sizes, the far cascade spread over its frames, still casters drawn
  // only when the map moves on, the cars of the near cascade every frame over a copy.
  const gl=fakeGl(),uniforms=[];
  const shader={uniform3f:(...a)=>uniforms.push(a),uniform2f:(...a)=>uniforms.push(a),uniform1f:(...a)=>uniforms.push(a),
    uniform4fv:(...a)=>uniforms.push(a)};
  const map=makeSunMap(gl,shader);
  const sizes=gl.calls.filter(c=>c[0]==='texStorage2D').map(c=>c[4]);
  assert.deepEqual(sizes,[sunCascades[0].size,sunCascades[0].size,sunCascades[1].size,sunCascades[1].size],'nahe Karte mit Kopie für die Autos');
  for(const c of sunCascades)assert.ok(c.budget>0&&c.frames>=1&&c.detail>0&&c.maxAge>0&&c.slack>0);
  const drawn=[];
  const far=sunCascades[1].frames,sun=[.3,.4,.8];
  let time=0;
  const frame=(eye,cars=[])=>{
    const plan=map.plan(eye,[0,1,0],sun,time+=1/60);
    plan.forEach((view,k)=>{if(view)map.setCasters(k,Array.from({length:12},(_,i)=>({id:`${k}.${i}`,count:10})))});
    map.setMoving(0,cars);
    map.render((b,pass)=>drawn.push([b.id,pass]));
    return plan;
  };
  const car={id:'car',count:5,bounds:[0,20,1,7]};
  for(let f=0;f<far;f++){
    const plan=frame([0,0,2],[car]);
    assert.equal(!!plan[0],f===0,'die nahe Kaskade nur, wenn sie sich bewegen muss');
    assert.equal(!!plan[1],f===0,'die ferne Kaskade nur zu Beginn ihrer Runde');
  }
  assert.ok(drawn.every(([,pass])=>pass===6),'nur die Sonnensicht');
  assert.equal(drawn.filter(([id])=>id.startsWith('1.')).length,12,'jeder ferne Werfer genau einmal je Runde');
  assert.equal(drawn.filter(([id])=>id.startsWith('0.')).length,12,'ruhende Werfer der nahen Karte einmal');
  assert.equal(drawn.filter(([id])=>id==='car').length,far,'die Autos jedes Bild');
  const blits=gl.calls.filter(c=>c[0]==='blitFramebuffer');
  assert.deepEqual(blits[0].slice(1,5),[0,0,sunCascades[0].size,sunCascades[0].size],'nach dem Zeichnen ganz kopiert');
  assert.ok(blits.slice(1).every(c=>c[3]-c[1]<300&&c[4]-c[2]<300),'danach nur die Felder der Autos');
  // A small move keeps the maps; a move beyond the slack or a turn of the sun redraws them.
  assert.equal(!!frame([1,0,2])[0],false);
  assert.equal(!!frame([sunCascades[0].slack+2,0,2])[0],true);
  const turned=map.plan([sunCascades[0].slack+2,0,2],[0,1,0],[.4,.3,.8],time+=1/60);
  assert.ok(turned[0]&&turned[1],'die Sonne hat sich gedreht');
  map.setCasters(0,[]);map.setCasters(1,[]);map.render(()=>{});
  // Without any move the map is drawn again after maxAge seconds at the latest, and at once
  // when the clock jumps.
  let redrawn=0;
  for(let f=0;f<Math.round(60*sunCascades[0].maxAge);f++)if(map.plan([sunCascades[0].slack+2,0,2],[0,1,0],[.4,.3,.8],time+=1/60)[0]){redrawn++;map.setCasters(0,[])}
  assert.equal(redrawn,1);
  assert.ok(map.plan([sunCascades[0].slack+2,0,2],[0,1,0],[.4,.3,.8],time-5)[0],'Uhr zurückgestellt');
  map.setCasters(0,[]);map.setCasters(1,[]);map.render(()=>{});
  assert.ok(map.plan([sunCascades[0].slack+2,0,2],[0,1,0],[.4,.3,.8],time-5,'Zugbrücke 0.3')[0],'die Welt hat sich bewegt');
  // The quality setting: the near map at another size is made anew and drawn again.
  map.setCasters(0,[]);map.setCasters(1,[]);map.render(()=>{});
  const before=gl.calls.length;
  map.resize(0,1024);map.resize(0,1024);
  assert.deepEqual(gl.calls.slice(before).filter(c=>c[0]==='texStorage2D').map(c=>c[4]),[1024,1024],'Karte und Kopie, einmal');
  assert.ok(map.plan([sunCascades[0].slack+2,0,2],[0,1,0],[.4,.3,.8],time-5,'Zugbrücke 0.3')[0],'neu gezeichnet');
  map.resize(0,sunCascades[0].size);
  assert.equal(map.active,true);
  map.reset();
  assert.equal(map.active,false);
}
{ // The terrain horizon is computed again only when the lattice or the sun moved.
  const gl=fakeGl(),store={bind(){},height:4};
  const terrain=makeTerrainShadow(gl,store);
  assert.equal(terrain.update(0,0,[0,.5,.5],10),true);
  assert.equal(terrain.update(0,0,[0,.5,.5],12),false);
  assert.equal(terrain.update(96,0,[0,.5,.5],12),true);
  assert.equal(terrain.passes,2);
}
{ // The interface for full-screen passes of their own.
  assert.match(sunShadowGLSL,/float sunVisibility\(vec3 world\)/);
  const gl=fakeGl();
  bindSunShadow(gl,{id:1});
  assert.ok(gl.calls.some(c=>c[0]==='uniform4f'&&c[1]==='terrainHorizonArea'&&c[5]===0),'ohne Renderer alles beleuchtet');
}
console.log('Schattenpässe ok');
