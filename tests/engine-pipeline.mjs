import assert from 'node:assert/strict';
import {fakeGl} from './fake-gl.mjs';
import {makePipeline} from '../src/engine/pipeline.js';
import {makeSplatStore} from '../src/engine/splat-store.js';
import {sphereVisible} from '../src/engine/visibility.js';

const stages=[{name:'sky',mode:'backdrop'},{name:'floor',mode:'depth'},{name:'paint',mode:'blend'}];
const family={release(){family.released=(family.released??0)+1}};
function frame(gl,content,volume,extra={}){
  const drawn=[];
  const names=()=>{
    // Stage order as seen through the timer queries is not available without a timer; use draw order.
    return drawn.map(d=>d.join(':'));
  };
  return {drawn,names,spec:{width:8,height:4,clear:[.1,.2,.3],content,volume,now:0,
    draw:(batch,pass,counting)=>drawn.push([batch.id,pass,counting?'count':'draw']),...extra}};
}

{ // With float buffers: stages in order, then reference depth, accumulation and the composite.
  const gl=fakeGl(),pipeline=makePipeline(gl,{stages,family,noTimer:true});
  assert.equal(pipeline.floating,true);
  const f=frame(gl,{sky:[{pass:0,batches:[{id:'s'}]}],floor:[{pass:4,batches:[{id:'g'}]},{pass:1,batches:[{id:'r'}]}],
    paint:[{pass:0,batches:[{id:'p'}]}]},[{id:'a'},{id:'b'}]);
  pipeline.render(f.spec);
  assert.deepEqual(f.names(),['s:0:draw','g:4:draw','r:1:draw','p:0:draw','a:1:draw','b:1:draw','a:2:draw','b:2:draw']);
  assert.equal(family.released,1,'vor dem Composite gibt die Familie ihr Programm ab');
  const masks=gl.calls.filter(c=>c[0]==='colorMask').map(c=>c[1]);
  assert.deepEqual(masks,[true,true,false,true,false,true],'Farbe aus in Tiefen-Durchgängen und der Referenztiefe');
  assert.deepEqual(gl.calls.filter(c=>c[0]==='drawArrays').length,1,'ein Composite-Dreieck');
}
{ // Stages without content are skipped; their state changes do not leak into the next stage.
  const gl=fakeGl(),pipeline=makePipeline(gl,{stages,family,noTimer:true});
  const f=frame(gl,{paint:[{pass:0,batches:[{id:'p'}]}]},[]);
  pipeline.render(f.spec);
  assert.deepEqual(f.names(),['p:0:draw']);
  const before=gl.calls.findIndex(c=>c[0]==='clear');
  const state=gl.calls.slice(before).filter(c=>['enable','disable','depthMask','colorMask'].includes(c[0])).slice(0,4);
  assert.deepEqual(state,[['enable','DEPTH_TEST'],['enable','BLEND'],['colorMask',true,true,true,true],['depthMask',false]]);
}
{ // Without float buffers the volume is drawn once, opaque, and there is no composite.
  const gl=fakeGl({extensions:new Set()}),pipeline=makePipeline(gl,{stages,family,noTimer:true});
  assert.equal(pipeline.floating,false);
  const f=frame(gl,{},[{id:'a'}]);
  pipeline.render(f.spec);
  assert.deepEqual(f.names(),['a:3:draw']);
  assert.equal(gl.calls.filter(c=>c[0]==='drawArrays').length,0);
}
{ // forceFallback ignores available float buffers.
  const pipeline=makePipeline(fakeGl(),{stages,family,forceFallback:true,noTimer:true});
  assert.equal(pipeline.floating,false);
}
{ // An unknown stage name in the content is a programming error.
  const gl=fakeGl(),pipeline=makePipeline(gl,{stages,family,noTimer:true});
  assert.throws(()=>pipeline.render(frame(gl,{road:[]},[]).spec),/road/);
}
{ // Counting draws every listed batch once as points, at most every 850 ms.
  const gl=fakeGl(),pipeline=makePipeline(gl,{stages,family,noTimer:true});
  const f=frame(gl,{},[],{count:[{id:'x'},{id:'y'}],now:1000});
  pipeline.render(f.spec);
  assert.deepEqual(f.names(),['x:2:count','y:2:count']);
}

{ // Splat store: 4 texels per splat, 2048 texels per row, pages when the texture may not be tall enough.
  const gl=fakeGl({maxTextureSize:4}),store=makeSplatStore(gl,2048*9);
  assert.equal(store.pages,3);assert.equal(store.height,3);
  assert.equal(store.staging.length,2048*3*3*4);
  store.commit();
  assert.equal(store.staging,null);
  const image=gl.calls.find(c=>c[0]==='texImage3D');
  assert.deepEqual(image.slice(3,7),['RGBA32F',2048,3,3]);
  // Rows 2..4 straddle the first two pages: one upload of 1 row, one of 2.
  const rows=new Float32Array(3*8192);
  store.uploadRows(2,3,rows);
  const uploads=gl.calls.filter(c=>c[0]==='texSubImage3D').map(c=>[c[3],c[4],c[5],c[6],c[7],c.at(-1).length]);
  assert.deepEqual(uploads,[[0,2,0,2048,1,8192],[0,0,1,2048,2,16384]]);
  // A run of texels inside one row.
  store.uploadTexels(2048*4+40,256,new Float32Array(1024));
  assert.deepEqual(gl.calls.at(-1).slice(3,8),[40,1,1,256,1]);
  assert.throws(()=>store.uploadTexels(2040,16,new Float32Array(64)),/Zeile/);
}

{ // Visibility of a bounding sphere against the view frustum and an optional range.
  const cam={eye:[0,0,0],forward:[0,1,0],right:[1,0,0],up:[0,0,1]};
  assert.equal(sphereVisible(cam,1,1,0,10,0,1),true);
  assert.equal(sphereVisible(cam,1,1,0,-10,0,1),false,'hinter der Kamera');
  assert.equal(sphereVisible(cam,1,1,30,10,0,1),false,'seitlich außerhalb');
  assert.equal(sphereVisible(cam,1,1,11,10,0,1),true,'Kugel ragt ins Bild');
  assert.equal(sphereVisible(cam,1,1,0,600,0,1,550),false,'jenseits der Reichweite');
  assert.equal(sphereVisible(cam,1,1,0,600,0,1),true);
}
{ // The splat counter must not saturate: a half-float bin counts to 2048 exactly,
  // so the bins have to hold the largest scene (about 5.4 million splats in one category).
  const {countBins,buildSplatShader}=await import('../src/engine/splat-shader.js');
  assert.ok(countBins*2048>=16e6,`${countBins} Fächer zählen nur bis ${countBins*2048}`);
  const {vertex}=buildSplatShader({});
  assert.ok(vertex.includes(`%${countBins};`)&&vertex.includes(`/${countBins/2}.-1.`),'der Shader verteilt auf dieselbe Zahl Fächer');
  const gl=fakeGl();
  makePipeline(gl,{stages:[],family:{use(){},release(){},uniform1i(){}},noTimer:true});
  assert.ok(gl.calls.some(c=>c[0]==='texStorage2D'&&c[3]==='RGBA16F'&&c[4]===countBins&&c[5]===1),'das Zählziel ist so breit wie die Fächerzahl');
}
{ // A half:true stage: drawn into a half-size target, then one triangle blends it over the frame.
  const gl=fakeGl(),fam={release(){fam.released=(fam.released??0)+1}};
  const pipeline=makePipeline(gl,{stages:[{name:'sky',mode:'backdrop'},{name:'storm',mode:'backdrop',occluding:false,half:true},{name:'paint',mode:'blend'}],family:fam,noTimer:true});
  const f=frame(gl,{sky:[{pass:0,batches:[{id:'s'}]}],storm:[{pass:0,batches:[{id:'c'}]}],paint:[{pass:0,batches:[{id:'p'}]}]},[]);
  pipeline.render(f.spec);
  assert.deepEqual(f.names(),['s:0:draw','c:0:draw','p:0:draw'],'Reihenfolge bleibt');
  assert.ok(gl.calls.some(c=>c[0]==='viewport'&&c[3]===4&&c[4]===2),'halbe Auflösung');
  assert.equal(gl.calls.filter(c=>c[0]==='drawArrays').length,2,'Überblenden und Composite');
  assert.ok(gl.calls.some(c=>c[0]==='texParameteri'&&c[3]==='LINEAR'),'bilinear hochgerechnet');
}
console.log('engine-pipeline ok');

{ // Smoke sees the completed background and never participates in surface weights.
  const gl=fakeGl(),toggles=[];
  const pipeline=makePipeline(gl,{stages,family:{release(){},uniform1i:(...args)=>toggles.push(args)},noTimer:true});
  const f=frame(gl,{},[{id:'tree'}],{foreground:[{id:'smoke'}]});
  pipeline.render(f.spec);
  assert.deepEqual(f.names(),['tree:1:draw','tree:2:draw','smoke:7:draw']);
  assert.deepEqual(pipeline.passNames.slice(-2),['composite','foreground']);
  assert.deepEqual(toggles,[['foregroundLayer',1],['foregroundLayer',0]]);
  assert.ok(pipeline.deep);
  assert.deepEqual(gl.calls.filter(c=>c[0]==='blendFunc').at(-1),['blendFunc',gl.ONE,gl.ONE_MINUS_SRC_ALPHA]);
  pipeline.render(frame(gl,{},[]).spec);
  assert.ok(!pipeline.deep&&!pipeline.passNames.includes('foreground'));
}
