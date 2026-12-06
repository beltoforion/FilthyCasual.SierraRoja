// The frame as a list of passes.
//
// A game declares the stages that prepare the opaque world (in drawing order)
// and hands over content per stage each frame; stages without content are
// skipped. After them the pipeline draws the "volume": all splats that are
// blended without sorting. It first finds a reference depth per pixel, then
// accumulates colour weighted by the distance to that depth, and composites
// the result over the stages' image. Without float colour buffers the volume
// is drawn once with stochastic coverage instead.
//
// Stage modes:
//   backdrop  blended over, no depth test
//   depth     depth only, colour masked
//   blend     blended over, depth-tested against the depth stages
import {compileProgram,uniformLocations,targetTexture,framebuffer} from './gl.js';
import {countBins} from './splat-shader.js';

// Shader pass numbers of the volume; a game picks its own numbers for stages.
export const passes={referenceDepth:1,accumulation:2,opaque:3};

const screenVertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const composite=`#version 300 es
precision highp float;
uniform sampler2D base, accumulation, opticalDepth;
out vec4 result;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 sum=texelFetch(accumulation,p,0);
  float transmission=exp(-texelFetch(opticalDepth,p,0).r);
  result=vec4(mix(sum.rgb/max(sum.a,.00001),texelFetch(base,p,0).rgb,transmission),1.);
}`;
const countInterval=850,timerInterval=700;

// options.stages: [{name,mode}]; options.family: the splat shader family;
// options.forceFallback renders as if float colour buffers were missing;
// options.noTimer hides GPU timer queries.
export function makePipeline(gl,{stages,family,forceFallback=false,noTimer=false}){
  const floating=!forceFallback&&!!gl.getExtension('EXT_color_buffer_float');
  const compositeProgram=floating?compileProgram(gl,screenVertex,composite):null;
  const samplers=floating?uniformLocations(gl,compositeProgram,'base accumulation opticalDepth'):null;
  const vao=gl.createVertexArray();
  const timer=noTimer?null:gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const stageNames=new Set(stages.map(s=>s.name));
  const stats={gpuMs:null,counted:null};
  let targets=null,width=0,height=0;
  let query=null,nextTimer=0;
  let profileQueries=null,profileResult=null;
  let counterFbo,counterBuffer,counterFence,lastCount=-Infinity;
  const counts=new Float32Array(countBins*4);
  if(floating){
    counterFbo=framebuffer(gl,[targetTexture(gl,gl.RGBA16F,countBins,1)]);
    counterBuffer=gl.createBuffer();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,counterBuffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER,counts.byteLength,gl.STREAM_READ);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
  }

  function resize(w,h){
    width=w;height=h;
    if(!floating)return;
    if(targets){
      targets.textures.forEach(t=>gl.deleteTexture(t));
      gl.deleteFramebuffer(targets.base);gl.deleteFramebuffer(targets.soft);gl.deleteFramebuffer(targets.nearestFbo);
      gl.deleteTexture(targets.nearest);gl.deleteRenderbuffer(targets.depth);
    }
    const depth=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
    const textures=[gl.RGBA8,gl.RGBA16F,gl.R16F].map(f=>targetTexture(gl,f,w,h));
    const nearest=targetTexture(gl,gl.DEPTH_COMPONENT24,w,h);
    const nearestFbo=framebuffer(gl,[textures[0]]);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,nearest,0);
    targets={depth,textures,nearest,nearestFbo,base:framebuffer(gl,[textures[0]],depth),soft:framebuffer(gl,textures.slice(1),depth)};
  }

  // Pending per-pass timings of the last profiled frame: null while the GPU is busy.
  function readProfile(){
    if(profileResult)return profileResult;
    if(!profileQueries)return null;
    if(gl.getParameter(timer.GPU_DISJOINT_EXT)){
      for(const q of profileQueries)gl.deleteQuery(q.query);
      profileQueries=null;return profileResult={available:false};
    }
    if(!profileQueries.every(q=>gl.getQueryParameter(q.query,gl.QUERY_RESULT_AVAILABLE)))return null;
    const passMs={};
    for(const q of profileQueries){
      passMs[q.name]=(passMs[q.name]??0)+gl.getQueryParameter(q.query,gl.QUERY_RESULT)/1e6;
      gl.deleteQuery(q.query);
    }
    profileQueries=null;
    return profileResult={available:true,passMs};
  }

  function applyMode(mode){
    if(mode==='backdrop')gl.disable(gl.DEPTH_TEST);
    else{gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)}
    if(mode==='depth')gl.disable(gl.BLEND);
    else{gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)}
    gl.colorMask(...Array(4).fill(mode!=='depth'));
    gl.depthMask(mode==='depth');
  }

  // frame: {width,height,clear:[r,g,b],content:{stage:[{pass,batches}]},volume:[batch],
  //   draw(batch,pass,counting), now (ms), profile (time every stage), count ([batch] or null)}
  function render(frame){
    const {content,volume,draw,now}=frame;
    for(const name of Object.keys(content))if(!stageNames.has(name))throw Error(`Unbekannter Durchgang: ${name}`);
    if(frame.width!==width||frame.height!==height||(!targets&&floating))resize(frame.width,frame.height);
    const profiling=!!frame.profile;
    let active=null;
    if(profiling){
      if(profileQueries)for(const q of profileQueries)gl.deleteQuery(q.query);
      profileQueries=timer?[]:null;profileResult=timer?null:{available:false};
    }
    // Time each stage separately; only one TIME_ELAPSED query may run at once.
    // Only a profiled frame opens queries, so frames drawn while results are pending add none.
    const phase=name=>{
      if(!profiling||!profileQueries)return;
      if(active)gl.endQuery(timer.TIME_ELAPSED_EXT);
      active=null;
      if(!name)return;
      const q=gl.createQuery();gl.beginQuery(timer.TIME_ELAPSED_EXT,q);
      active=q;profileQueries.push({name,query:q});
    };
    if(timer&&query){
      const disjoint=gl.getParameter(timer.GPU_DISJOINT_EXT);
      if(disjoint||gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)){
        stats.gpuMs=disjoint?null:gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
        gl.deleteQuery(query);query=null;
      }
    }
    let sample=null;
    if(timer&&!query&&!profiling&&now>=nextTimer){
      sample=gl.createQuery();gl.beginQuery(timer.TIME_ELAPSED_EXT,sample);nextTimer=now+timerInterval;
    }
    gl.bindVertexArray(vao);gl.viewport(0,0,width,height);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);

    gl.bindFramebuffer(gl.FRAMEBUFFER,floating?targets.base:null);
    gl.clearColor(...frame.clear,1);
    gl.colorMask(true,true,true,true);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    for(const stage of stages){
      const groups=content[stage.name];
      if(!groups?.some(g=>g.batches.length))continue;
      phase(stage.name);
      applyMode(stage.mode);
      for(const group of groups)for(const b of group.batches)draw(b,group.pass,false);
    }
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
    if(floating){
      // Find a local reference depth for each pixel, then blend neighbouring
      // Gaussians of that surface without a hard edge at the opacity threshold.
      phase('referenceDepth');
      gl.bindFramebuffer(gl.FRAMEBUFFER,targets.nearestFbo);
      gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.BLEND);gl.colorMask(false,false,false,false);
      for(const b of volume)draw(b,passes.referenceDepth,false);
      phase('accumulation');
      gl.colorMask(true,true,true,true);gl.bindFramebuffer(gl.FRAMEBUFFER,targets.soft);
      gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,targets.nearest);
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      for(const b of volume)draw(b,passes.accumulation,false);
      phase('composite');
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
      family.release();gl.useProgram(compositeProgram);
      for(const [i,name] of ['base','accumulation','opticalDepth'].entries()){
        gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,targets.textures[i]);gl.uniform1i(samplers[name],i);
      }
      gl.drawArrays(gl.TRIANGLES,0,3);
    }else{
      phase('opaque');
      gl.colorMask(true,true,true,true);gl.depthMask(true);gl.disable(gl.BLEND);
      for(const b of volume)draw(b,passes.opaque,false);
    }
    phase(null);
    if(sample){gl.endQuery(timer.TIME_ELAPSED_EXT);query=sample}

    // Count visible splats: each one adds to a bin; reading the bin totals
    // avoids pulling millions of points back to the CPU.
    if(counterFence){
      const status=gl.clientWaitSync(counterFence,0,0);
      if(status!==gl.TIMEOUT_EXPIRED){
        gl.deleteSync(counterFence);counterFence=null;
        if(status!==gl.WAIT_FAILED){
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER,counterBuffer);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,counts);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
          const totals=[0,0,0,0];
          for(let i=0;i<counts.length;i++)totals[i%4]+=counts[i];
          stats.counted=totals;
        }
      }
    }
    if(floating&&frame.count&&!counterFence&&now-lastCount>countInterval){
      gl.bindFramebuffer(gl.FRAMEBUFFER,counterFbo);
      gl.viewport(0,0,countBins,1);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      for(const b of frame.count)draw(b,passes.accumulation,true);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,counterBuffer);
      gl.readPixels(0,0,countBins,1,gl.RGBA,gl.FLOAT,0);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
      counterFence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);lastCount=now;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE0);
  }
  return {floating,timer:!!timer,render,readProfile,stats};
}
