// The engine in one object: context, splat memory, shader programs and pipeline.
//
//   const renderer=makeSplatRenderer(canvas,{hooks,capacity});
//   packSplat(renderer.store.staging,...); renderer.store.commit();
//   renderer.render({camera,volume:[{first:0,count}]});
//
// options:
//   hooks        content hooks of the splat shader (see splat-shader.js)
//   switches     further compile-time switches {name:'int'|'bool'|...}; a batch
//                names its values in batch.switches. gaussOnly (bool, splat-shader.js) every
//                program has: a batch that sets it true is drawn without the hard shapes' code
//   stages       stages of the opaque world before the volume (see pipeline.js)
//   capacity     number of splats the store holds; extraTexels adds helper data;
//                `texels` instead sets the store's total size directly; without any
//                size the store is made later by allocate(texels), so that the
//                programs can compile while the content is still being made
//   context      attributes merged into the WebGL context request
//   forceFallback, noTimer, atmosphere   see pipeline.js
//   godrays      {visibility}: light shafts (godrays.js), drawn in frames that give frame.godrays
import {buildSplatShader} from './splat-shader.js';
import {makeShaderFamily} from './shader-family.js';
import {makeSplatStore,splatTexels} from './splat-store.js';
import {makePipeline} from './pipeline.js';
import {settlePrograms} from './gl.js';

export function makeSplatRenderer(canvas,{hooks={},switches={},stages=[],capacity=0,extraTexels=0,texels=capacity*splatTexels+extraTexels,context={},
    forceFallback=false,noTimer=false,atmosphere,godrays=null}){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',...context});
  if(!gl)throw Error('WebGL 2 with hardware acceleration is required.');
  const {vertex,fragment}=buildSplatShader(hooks);
  const shader=makeShaderFamily(gl,vertex,fragment,{pass:'int',countOnly:'bool',gaussOnly:'bool',...switches});
  let store=texels>0?makeSplatStore(gl,texels):null;
  const pipeline=makePipeline(gl,{stages,family:shader,forceFallback,noTimer,godrays,...(atmosphere?{atmosphere}:{})});
  // Program handles per switch set and pass. Reuse a batch's `switches` object
  // across frames so its programs are looked up once.
  const handlesBySwitches=new WeakMap(),plain=[];
  function handlesFor(switchValues){
    if(!switchValues)return plain;
    let handles=handlesBySwitches.get(switchValues);
    if(!handles)handlesBySwitches.set(switchValues,handles=[]);
    return handles;
  }
  // A batch is {first,count,switches?,bind?}: a run of instances drawn with one
  // program. bind(shader) may set uniforms for this batch.
  // Counting uses one program for all batches; there the switches are plain uniforms.
  let counter=null;
  function draw(batch,pass,counting){
    if(counting){
      if(!shader.use(counter??=shader.variant({pass,countOnly:true})))return;
      for(const name in batch.switches)shader.uniform1i(name,batch.switches[name]);
    }else{
      const handles=handlesFor(batch.switches);
      if(!shader.use(handles[pass]??=shader.variant({...batch.switches,pass,countOnly:false})))return;
    }
    shader.uniform1i('firstSplat',batch.first);
    batch.bind?.(shader);
    gl.drawArraysInstanced(counting?gl.POINTS:gl.TRIANGLE_STRIP,0,counting?1:4,batch.count);
  }

  // frame: {camera:{eye,forward,right,up,fov}, width?, height?, clear?, content?, volume?,
  //   style?:{opacity,size}, now?, profile?, count?,
  //   post?:{grade,bloom,exposure,occlusion,atmosphere,stageShadow,shadowTint},
  //   sunMap? (shadow-map.js: drawn before the stages),
  //   godrays? (see godrays.js; camera and focal are added)}
  function render(frame){
    const {camera,style={opacity:1,size:1}}=frame;
    const scale=Math.min(globalThis.devicePixelRatio??1,1.5),focal=height=>height/(2*Math.tan(camera.fov/2));
    const width=frame.width??Math.max(1,Math.round(canvas.clientWidth*scale));
    const height=frame.height??Math.max(1,Math.round(canvas.clientHeight*scale));
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    gl.activeTexture(gl.TEXTURE0);store.bind();
    shader.uniform3fv('eye',camera.eye);shader.uniform3fv('forwardDir',camera.forward);
    shader.uniform3fv('rightDir',camera.right);shader.uniform3fv('upDir',camera.up);
    shader.uniform2f('viewport',width,height);shader.uniform1f('focal',height/(2*Math.tan(camera.fov/2)));
    shader.uniform1i('cloudRows',store.height);shader.uniform1i('nearestSurface',3);
    shader.uniform2f('splatStyle',style.opacity,style.size);
    pipeline.render({width,height,clear:frame.clear??[0,0,0],content:frame.content??{},volume:frame.volume??[],
      now:frame.now??performance.now(),profile:frame.profile,count:frame.count??null,draw,sunMap:frame.sunMap??null,census:frame.census??null,
      post:frame.post&&{...frame.post,camera,focal:focal(height)},godrays:frame.godrays&&{...frame.godrays,camera,focal:focal(height)}});
  }
  // helperTexel: first texel behind the splats, the start of the extraTexels area.
  // rehearse(frame): learns the programs a frame needs (it runs whole, without a splat
  // drawn) and starts their compile. settle(progress): waits, in turns of the event loop,
  // until every program is ready (see settlePrograms in gl.js).
  function rehearse(drawFrame){
    shader.collect=true;
    try{drawFrame()}finally{shader.collect=false}
  }
  return {gl,shader,get store(){return store},pipeline,render,helperTexel:capacity*splatTexels,
    allocate(size){return store=makeSplatStore(gl,size)},rehearse,settle:progress=>settlePrograms(gl,progress)};
}
