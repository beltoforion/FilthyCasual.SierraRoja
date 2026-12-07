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
//   A stage with occluding:false adds no depth to the ambient occlusion of the composite.
//
// options.atmosphere: GLSL with its uniforms that defines
//   void aerialPerspective(vec3 eye,vec3 ray,float distance,out vec3 transmittance,out vec3 inscatter)
// The composite applies it per pixel from the frame's depth when frame.post.atmosphere
// holds its uniform values ({name:[numbers]}); null leaves the frame clear.
import {compileProgram,uniformLocations,targetTexture,framebuffer} from './gl.js';
import {countBins} from './splat-shader.js';
import {makePost} from './post.js';

// Shader pass numbers of the volume; a game picks its own numbers for stages.
export const passes={referenceDepth:1,accumulation:2,opaque:3};

const screenVertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const clearAir=`void aerialPerspective(vec3 eye,vec3 ray,float distance,out vec3 transmittance,out vec3 inscatter){
  transmittance=vec3(1);inscatter=vec3(0);
}`;
const composite=atmosphere=>`#version 300 es
precision highp float;
uniform sampler2D base, accumulation, opticalDepth, stageDepth, volumeDepth;
// post: y screen-space ambient occlusion, z focal length, w aerial perspective (the grade follows in post.js).
uniform vec4 post;
uniform vec2 screen;
// The camera in the world (eye, right, up, forward).
uniform vec3 cameraEye,cameraRight,cameraUp,cameraForward;
out vec4 result;
${atmosphere}
vec3 colourAt(ivec2 p){
  vec4 sum=texelFetch(accumulation,p,0);
  float transmission=exp(-texelFetch(opticalDepth,p,0).r);
  return mix(sum.rgb/max(sum.a,.00001),texelFetch(base,p,0).rgb,transmission);
}
// Linear depth along the view axis in metres; 2400 marks the sky. The colour stages
// blend their unbiased depth with coverage into stageDepth (r depth*coverage, g coverage).
float viewDepth(ivec2 p){
  float volume=texelFetch(volumeDepth,p,0).r*2400.;
  vec2 stage=texelFetch(stageDepth,p,0).rg;
  float ground=stage.g>.5?stage.r/stage.g:2400.;
  return min(volume<2399.?volume:2400.,ground);
}
float sceneDepth(ivec2 p){
  // Beyond 550 m there is only sky and open sea.
  float depth=viewDepth(p);
  return depth<550.?depth:2400.;
}
vec3 viewPoint(vec2 pixel,float depth){
  return vec3((pixel-.5*screen)/post.z*depth,depth);
}
float ambientOcclusion(ivec2 p){
  float depth=sceneDepth(p);
  if(depth>549.)return 1.;
  vec2 centre=vec2(p)+.5;
  vec3 point=viewPoint(centre,depth);
  // Normal from the nearer of the neighbouring depth differences, so edges do not smear.
  // Neighbours three pixels away average out the bumps of single splats.
  vec3 l=viewPoint(centre-vec2(3,0),sceneDepth(p-ivec2(3,0))),r=viewPoint(centre+vec2(3,0),sceneDepth(p+ivec2(3,0)));
  vec3 d=viewPoint(centre-vec2(0,3),sceneDepth(p-ivec2(0,3))),u=viewPoint(centre+vec2(0,3),sceneDepth(p+ivec2(0,3)));
  vec3 dx=abs(r.z-point.z)<abs(point.z-l.z)?r-point:point-l;
  vec3 dy=abs(u.z-point.z)<abs(point.z-d.z)?u-point:point-d;
  // Thin features before the sky (wires, twigs) have no surface to be occluded on.
  if(abs(dx.z)>.2*depth||abs(dy.z)>.2*depth)return 1.;
  vec3 normal=normalize(cross(dx,dy));
  if(normal.z>0.)normal=-normal;
  float radius=1.3+.025*depth,pixels=clamp(radius*post.z/depth,3.,140.);
  float spin=6.2831853*fract(52.9829189*fract(dot(centre,vec2(.06711056,.00583715))));
  float occlusion=0.;
  int solid=0;
  const int taps=14;
  for(int i=0;i<taps;i++){
    float f=(float(i)+.5)/float(taps),angle=spin+float(i)*2.3999632;
    vec2 at=centre+vec2(cos(angle),sin(angle))*pixels*sqrt(mix(.12,1.,f));
    ivec2 q=clamp(ivec2(at),ivec2(0),ivec2(screen)-1);
    float sampleDepth=sceneDepth(q);
    if(sampleDepth>2399.)continue;
    solid++;
    vec3 v=viewPoint(vec2(q)+.5,sampleDepth)-point;
    float span=length(v);
    // Only occluders above a 14 degree horizon count; the bumps of single splats stay below it.
    float rise=dot(v,normal)-.25*span-.05-.006*depth;
    occlusion+=max(0.,rise)/(span+.01)*(1.-smoothstep(radius*.6,radius*1.4,span));
  }
  // A feature mostly surrounded by sky (a wire, a wisp, a distant twig) is not a surface.
  if(solid<taps/2)return 1.;
  return clamp(1.-3.2*occlusion/float(taps),0.,1.);
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec3 c=colourAt(p);
  if(post.y>.5){
    // Only the covered part of a pixel is occluded: a thin wire must not darken the sky behind it.
    // The player's car right in front of the camera keeps its own shading.
    float volume=texelFetch(volumeDepth,p,0).r*2400.;vec2 stage=texelFetch(stageDepth,p,0).rg;
    bool front=stage.g<.5||volume<stage.r/stage.g;
    float weight=(front?smoothstep(.6,.95,1.-exp(-texelFetch(opticalDepth,p,0).r)):smoothstep(.8,.98,stage.g))*smoothstep(5.,9.,sceneDepth(p));
    float occlusion=mix(1.,ambientOcclusion(p),weight);
    c=post.y>1.5?vec3(occlusion):c*occlusion;
    if(post.y>2.5)c=vec3(fract(sceneDepth(p)/50.),stage.g,front?1.:0.);
  }
  float depth=viewDepth(p);
  if(post.w>.5&&post.y<1.5&&depth<2399.){
    // Aerial perspective: the light lost on the way to the eye and the light scattered in,
    // kept apart so that light shafts can scale the second.
    vec2 offset=(gl_FragCoord.xy-.5*screen)/post.z;
    vec3 sight=cameraForward+cameraRight*offset.x+cameraUp*offset.y;
    vec3 transmittance,inscatter;
    aerialPerspective(cameraEye,normalize(sight),depth*length(sight),transmittance,inscatter);
    // Hook for light shafts: the share of the sight line the sun reaches (1 all of it).
    float sunlitSight=1.;
    c=c*transmittance+inscatter*sunlitSight;
  }
  // The frame is written in half-float when post.js finishes it: further light may be added
  // there before the tone curve.
  result=vec4(c,1.);
}`;
const countInterval=850,timerInterval=700;

// options.stages: [{name,mode}]; options.family: the splat shader family;
// options.forceFallback renders as if float colour buffers were missing;
// options.noTimer hides GPU timer queries.
export function makePipeline(gl,{stages,family,forceFallback=false,noTimer=false,atmosphere=clearAir}){
  const floating=!forceFallback&&!!gl.getExtension('EXT_color_buffer_float');
  const compositeProgram=floating?compileProgram(gl,screenVertex,composite(atmosphere)):null;
  const samplers=floating?uniformLocations(gl,compositeProgram,'base accumulation opticalDepth stageDepth volumeDepth post screen cameraEye cameraRight cameraUp cameraForward'):null;
  // Locations of the atmosphere's own uniforms, looked up on first use.
  const airUniforms=new Map();
  function setAir(values){
    for(const [name,value] of Object.entries(values)){
      if(!airUniforms.has(name))airUniforms.set(name,gl.getUniformLocation(compositeProgram,name));
      const at=airUniforms.get(name);if(!at)continue;
      [,gl.uniform1fv,gl.uniform2fv,gl.uniform3fv,gl.uniform4fv][value.length].call(gl,at,value);
    }
  }
  // Bloom, tone curve and grade after the composite (post.js), when frame.post asks for them.
  const post=floating?makePost(gl):null;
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
    // The fourth target receives the coverage-weighted depth of the colour stages (ambient occlusion).
    // The stages' colour is half-float: the sky and the lamps may be brighter than white.
    const textures=[gl.RGBA16F,gl.RGBA16F,gl.R16F,gl.RG16F].map(f=>targetTexture(gl,f,w,h));
    const nearest=targetTexture(gl,gl.DEPTH_COMPONENT24,w,h);
    const nearestFbo=framebuffer(gl,[textures[0]]);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,nearest,0);
    targets={depth,textures,nearest,nearestFbo,base:framebuffer(gl,[textures[0],textures[3]],depth),soft:framebuffer(gl,textures.slice(1,3),depth)};
    post.resize(w,h);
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
    // The last stage of the previous frame may have switched the depth target off; clear it as well.
    if(floating){gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);gl.clearBufferfv(gl.COLOR,1,[0,0,0,0])}
    for(const stage of stages){
      const groups=content[stage.name];
      if(!groups?.some(g=>g.batches.length))continue;
      phase(stage.name);
      applyMode(stage.mode);
      // Small details (grains, markings) stay out of the depth the occlusion reads.
      if(floating)gl.drawBuffers([gl.COLOR_ATTACHMENT0,stage.occluding===false?gl.NONE:gl.COLOR_ATTACHMENT1]);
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
      const finished=frame.post&&(frame.post.grade>0||frame.post.bloom>0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,finished?post.framebuffer:null);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
      family.release();gl.useProgram(compositeProgram);
      for(const [i,name] of ['base','accumulation','opticalDepth'].entries()){
        gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,targets.textures[i]);gl.uniform1i(samplers[name],i);
      }
      gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,targets.textures[3]);gl.uniform1i(samplers.stageDepth,3);
      gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,targets.nearest);gl.uniform1i(samplers.volumeDepth,4);
      const look=frame.post??{};
      const air=look.atmosphere&&look.camera?look.atmosphere:null;
      gl.uniform4f(samplers.post,0,look.occlusion??0,look.focal??1,air?1:0);gl.uniform2f(samplers.screen,width,height);
      if(air){
        const cam=look.camera;
        gl.uniform3fv(samplers.cameraEye,cam.eye);gl.uniform3fv(samplers.cameraRight,cam.right);
        gl.uniform3fv(samplers.cameraUp,cam.up);gl.uniform3fv(samplers.cameraForward,cam.forward);
        setAir(air);
      }
      gl.drawArrays(gl.TRIANGLES,0,3);
      if(finished){phase('post');post.finish(look)}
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
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if(floating){gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,null)}
    gl.activeTexture(gl.TEXTURE0);
  }
  return {floating,timer:!!timer,render,readProfile,stats};
}
