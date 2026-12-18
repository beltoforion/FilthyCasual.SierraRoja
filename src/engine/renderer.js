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
//   programKey   key=>key of the program that draws a batch ({...batch.switches,pass,countOnly}).
//                By default each such key has its own program. A switch the returned key leaves
//                out, or gives as a list of values (shader-family.js), stays a uniform of a
//                program several keys share, and is set per draw; prepare(keys) maps keys alike
//   shareCount   use the same per-batch programs for the debug counter. programKey
//                must then leave countOnly as a uniform.
import {buildSplatShader,layerDepthUnit} from './splat-shader.js';
import {makeShaderFamily} from './shader-family.js';
import {makeSplatStore,splatTexels} from './splat-store.js';
import {makePipeline} from './pipeline.js';
import {settlePrograms,preferPrograms,whenReady,programName,programOutputs} from './gl.js';

export function makeSplatRenderer(canvas,{hooks={},switches={},stages=[],capacity=0,extraTexels=0,texels=capacity*splatTexels+extraTexels,context={},
    forceFallback=false,noTimer=false,atmosphere,godrays=null,programKey=key=>key,shareCount=false}){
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
  // By default counting uses one program for all batches; there the switches are plain uniforms.
  let counter=null;
  // A handle: the program of a key, and the switches its program takes as uniforms, as name, value, …
  function handleOf(key){
    const compiled=programKey(key),uniforms=[];
    for(const name in key)if(!(name in compiled)||Array.isArray(compiled[name]))uniforms.push(name,+key[name]);
    return {program:shader.variant(compiled),uniforms};
  }
  function draw(batch,pass,counting){
    // A connected surface may share the depth and colour targets of a stage.
    if(batch.drawSurface){
      if(!counting&&!shader.collect&&!pass){batch.drawSurface();shader.release()}
      return;
    }
    if(counting&&!shareCount){
      if(!shader.use(counter??=shader.variant({pass,countOnly:true})))return;
      for(const name in batch.switches)shader.uniform1i(name,batch.switches[name]);
    }else{
      const handles=handlesFor(batch.switches);
      const handle=handles[counting?'count':pass]??=handleOf({...batch.switches,pass,countOnly:counting});
      if(!shader.use(handle.program))return;
      for(let i=0;i<handle.uniforms.length;i+=2)shader.uniform1i(handle.uniforms[i],handle.uniforms[i+1]);
    }
    shader.uniform1i('firstSplat',batch.first);
    batch.bind?.(shader);
    gl.drawArraysInstanced(counting?gl.POINTS:gl.TRIANGLE_STRIP,0,counting?1:4,batch.count);
  }

  // frame: {camera:{eye,forward,right,up,fov}, width?, height?, clear?, content?, volume?, foreground?,
  //   style?:{opacity,size}, now?, profile?, count?,
  //   post?:{grade,bloom,exposure,occlusion,atmosphere,stageShadow,shadowTint},
  //   sunMap? (shadow-map.js: drawn before the stages),
  //   godrays? (see godrays.js; camera and focal are added)}
  function render(frame){
    const {camera,style={opacity:1,size:1}}=frame;
    const scale=Math.min(globalThis.devicePixelRatio??1,1.5),focal=height=>height/(2*Math.tan(camera.fov/2));
    const width=frame.width??Math.max(1,Math.round(canvas.clientWidth*scale));
    const height=frame.height??Math.max(1,Math.round(canvas.clientHeight*scale));
    if(!frame.rear&&(canvas.width!==width||canvas.height!==height)){canvas.width=width;canvas.height=height}
    gl.activeTexture(gl.TEXTURE0);store.bind();
    shader.uniform3fv('eye',camera.eye);shader.uniform3fv('forwardDir',camera.forward);
    shader.uniform3fv('rightDir',camera.right);shader.uniform3fv('upDir',camera.up);
    shader.uniform2f('viewport',width,height);shader.uniform1f('focal',height/(2*Math.tan(camera.fov/2)));
    shader.uniform1i('cloudRows',store.height);shader.uniform1i('nearestSurface',3);shader.uniform1i('layerDepth',layerDepthUnit);
    shader.uniform2f('splatStyle',style.opacity,style.size);
    pipeline.render({width,height,rear:frame.rear,clear:frame.clear??[0,0,0],content:frame.content??{},volume:frame.volume??[],foreground:frame.foreground,
      now:frame.now??performance.now(),profile:frame.profile,count:frame.count??null,draw,sunMap:frame.sunMap??null,census:frame.census??null,
      post:frame.post&&{...frame.post,camera,focal:focal(height)},godrays:frame.godrays&&{...frame.godrays,camera,focal:focal(height)}});
  }
  // helperTexel: first texel behind the splats, the start of the extraTexels area.
  // prepare(keys): starts the compile of the programs of these keys (as draw would choose them).
  // rehearse(frame): learns the programs a frame needs (it runs whole, without a splat
  // drawn) and starts their compile; returns the splat programs it would have used (a Set).
  // settle(progress,only): waits, in turns of the event loop, until every program is ready,
  // or only those of `only` (see settlePrograms in gl.js). prefer(programs): those are
  // compiled first (preferPrograms).
  // First draws (prime): the driver compiles a program it got as a binary (Chrome's own program
  // cache) only when the program is first drawn (NVIDIA: nothing at glProgramBinary, its machine
  // code at the first draw, whatever the float targets and blending; found by the growth of its
  // disk cache). Drawn first in the first frame, every program from the cache held that frame
  // (up to 38 s in the player's starts), and one first used later held a frame then (driving off).
  // So every program given to prepare is drawn once as soon as its turn of the paced line has made
  // it ready (whenReady, gl.js), while the world is still being built: one instance, scissored to
  // one pixel of a 1 × 1 target of the kind its fragment outputs are, every sampler on a unit of
  // its own with a 1 × 1 placeholder of its type (the world's textures may not exist yet). Its
  // sampler uniforms go back to 0, and the family sends all its own values again at the program's
  // next use (resend, shader-family.js; the program may have been drawn already). primeFrames: [name, seconds until the GPU process was through
  // the draw, began at, ended at] (ms since the page began, the clock of the start report's steps).
  const primeFrames=[],placeholders=new Map(),targets=new Map();
  const samplerKinds=(()=>{
    const k={};
    const add=(type,target,format,ext)=>{if(type!=null)k[type]={target,format,ext}};
    add(gl.SAMPLER_2D,gl.TEXTURE_2D,'rgba8');add(gl.SAMPLER_2D_ARRAY,gl.TEXTURE_2D_ARRAY,'rgba8');add(gl.SAMPLER_3D,gl.TEXTURE_3D,'rgba8');
    add(gl.SAMPLER_CUBE,gl.TEXTURE_CUBE_MAP,'rgba8');add(gl.UNSIGNED_INT_SAMPLER_2D,gl.TEXTURE_2D,'rgba32ui');add(gl.INT_SAMPLER_2D,gl.TEXTURE_2D,'rgba32i');
    add(gl.UNSIGNED_INT_SAMPLER_2D_ARRAY,gl.TEXTURE_2D_ARRAY,'rgba32ui');add(gl.INT_SAMPLER_2D_ARRAY,gl.TEXTURE_2D_ARRAY,'rgba32i');
    add(gl.SAMPLER_2D_SHADOW,gl.TEXTURE_2D,'depth');add(gl.SAMPLER_2D_ARRAY_SHADOW,gl.TEXTURE_2D_ARRAY,'depth');
    return k;
  })();
  function placeholder(type){
    let texture=placeholders.get(type);
    if(texture)return texture;
    const {target,format}=samplerKinds[type];
    texture=gl.createTexture();gl.bindTexture(target,texture);
    const internal=format==='rgba32ui'?gl.RGBA32UI:format==='rgba32i'?gl.RGBA32I:format==='depth'?gl.DEPTH_COMPONENT24:gl.RGBA8;
    if(target===gl.TEXTURE_2D_ARRAY||target===gl.TEXTURE_3D)gl.texStorage3D(target,1,internal,1,1,1);else gl.texStorage2D(target,1,internal,1,1);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    if(format==='depth')gl.texParameteri(target,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
    gl.bindTexture(target,null);
    placeholders.set(type,texture);
    return texture;
  }
  function target(kinds){
    const id=kinds.join(',');
    let t=targets.get(id);
    if(t)return t;
    const framebuffer=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
    // (Made on the last texture unit, which nothing else binds, so no binding of the page changes.)
    gl.activeTexture(gl.TEXTURE0+gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS)-1);
    const buffers=[];
    kinds.forEach((kind,at)=>{
      if(kind==null){buffers.push(gl.NONE);return}
      const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texStorage2D(gl.TEXTURE_2D,1,kind==='uint'?gl.RGBA32UI:kind==='int'?gl.RGBA32I:gl.RGBA16F,1,1);gl.bindTexture(gl.TEXTURE_2D,null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+at,gl.TEXTURE_2D,texture,0);buffers.push(gl.COLOR_ATTACHMENT0+at);
    });
    gl.drawBuffers(buffers);gl.activeTexture(gl.TEXTURE0);
    targets.set(id,t={framebuffer});
    return t;
  }
  async function prime(program){
    const began=performance.now();
    const outs=programOutputs(program),kinds=[];
    for(const [at,kind] of outs)kinds[at]=kind;
    for(let i=0;i<kinds.length;i++)if(kinds[i]===undefined)kinds[i]=null;
    const {framebuffer}=target(kinds);
    gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
    gl.viewport(0,0,1,1);gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,1,1);gl.disable(gl.RASTERIZER_DISCARD);
    gl.useProgram(program);shader.release();
    const samplers=[];let unit=gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS)-1;
    const count=gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);
    for(let i=0;i<count;i++){
      const info=gl.getActiveUniform(program,i);
      if(!info||!samplerKinds[info.type])continue;
      const base=info.name.replace(/\[0\]$/,'');
      for(let k=0;k<info.size;k++){
        const location=gl.getUniformLocation(program,info.size>1?`${base}[${k}]`:info.name);
        if(!location)continue;
        gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(samplerKinds[info.type].target,placeholder(info.type));
        gl.uniform1i(location,unit);samplers.push([location,unit,samplerKinds[info.type].target]);unit--;
      }
    }
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,1);
    for(const [location,at,kind] of samplers){gl.uniform1i(location,0);gl.activeTexture(gl.TEXTURE0+at);gl.bindTexture(kind,null)}
    gl.activeTexture(gl.TEXTURE0);gl.useProgram(null);shader.release();
    // Whatever the family had sent this program before, it sends again at its next use.
    shader.resend(program);
    gl.disable(gl.SCISSOR_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    const fence=gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    if(fence){
      gl.flush();
      while(gl.getSyncParameter(fence,gl.SYNC_STATUS)!==gl.SIGNALED)await new Promise(resolve=>setTimeout(resolve,4));
      gl.deleteSync(fence);
    }
    const ended=performance.now();
    primeFrames.push([programName(program)||'?',Math.round(ended-began)/1000,Math.round(began),Math.round(ended)]);
  }
  const primed=new WeakSet();
  function prepare(keys){
    const handles=keys.map(key=>shader.variant(programKey(key)));
    if(!shareCount)handles.push(counter??=shader.variant({pass:2,countOnly:true}));
    for(const {program} of handles)if(!primed.has(program)){primed.add(program);whenReady(gl,program,()=>prime(program))}
  }
  function rehearse(drawFrame){
    const used=shader.collected=new Set();
    shader.collect=true;
    try{drawFrame()}finally{shader.collect=false;shader.collected=null}
    return used;
  }
  return {gl,shader,get store(){return store},pipeline,render,prepare,primeFrames,helperTexel:capacity*splatTexels,
    allocate(size){return store=makeSplatStore(gl,size)},rehearse,settle:(progress,only)=>settlePrograms(gl,progress,only),
    prefer:programs=>preferPrograms(gl,programs)};
}
