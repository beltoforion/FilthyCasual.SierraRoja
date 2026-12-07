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
// Optional passes, each only while it is switched on (frame.post, frame.sunMap):
//   sunView     the light maps of the sun shadows (shadow-map.js), before the stages
//   stage depth a second target of the stages: depth, coverage and the sun shadow
//               they leave to the composite (needed by the two below)
//   occlusion   ambient occlusion at half resolution, blurred across and down with
//               depth-aware weights (three small passes), upsampled in the composite
//   stage shadows  the composite darkens the stages per pixel by their shadow and
//               the light maps
import {compileProgram,uniformLocations,targetTexture,framebuffer} from './gl.js';
import {countBins} from './splat-shader.js';
import {sunMapGLSL} from './shadow-map.js';

// Shader pass numbers of the volume; a game picks its own numbers for stages.
export const passes={referenceDepth:1,accumulation:2,opaque:3};

const screenVertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
// Depth of the picture for the ambient occlusion and the stage shadows: linear depth along
// the view axis in metres, 2400 for the sky. The colour stages blend their unbiased depth with
// coverage into stageDepth (r depth*coverage, g coverage, b sun shadow*coverage).
const sceneDepthGLSL=`
// Whether the volume lies clearly in front of the stages. A splat lying on the ground (a leaf,
// a pebble, the base of a tuft) belongs to the ground here: the stages' depth comes from broad
// splats and is off by a few decimetres, which would sink such splats into it.
bool volumeAhead(float volume,float ground){return volume<ground-.25-.02*ground;}
float sceneDepth(ivec2 p){
  float volume=texelFetch(volumeDepth,p,0).r*2400.;
  vec2 stage=texelFetch(stageDepth,p,0).rg;
  float ground=stage.g>.5?stage.r/stage.g:2400.;
  float depth=volumeAhead(volume,ground)?volume:ground;
  // Beyond 550 m there is only sky and open sea.
  return depth<550.?depth:2400.;
}`;
// Half-resolution ambient occlusion: r occlusion (1 open), g depth of its pixel.
const occlusionPass=`#version 300 es
precision highp float;
uniform sampler2D stageDepth, volumeDepth;
// x focal length; yz full screen size.
uniform vec3 view;
out vec4 result;
${sceneDepthGLSL}
vec3 viewPoint(vec2 pixel,float depth){
  return vec3((pixel-.5*view.yz)/view.x*depth,depth);
}
void main(){
  ivec2 h=ivec2(gl_FragCoord.xy),p=2*h;
  float depth=sceneDepth(p);
  if(depth>549.){result=vec4(1.,2400.,0.,1.);return;}
  vec2 centre=vec2(p)+.5;
  vec3 point=viewPoint(centre,depth);
  // Normal from the nearer of the neighbouring depth differences, so edges do not smear.
  // Neighbours three pixels away average out the bumps of single splats.
  vec3 l=viewPoint(centre-vec2(3,0),sceneDepth(p-ivec2(3,0))),r=viewPoint(centre+vec2(3,0),sceneDepth(p+ivec2(3,0)));
  vec3 d=viewPoint(centre-vec2(0,3),sceneDepth(p-ivec2(0,3))),u=viewPoint(centre+vec2(0,3),sceneDepth(p+ivec2(0,3)));
  vec3 dx=abs(r.z-point.z)<abs(point.z-l.z)?r-point:point-l;
  vec3 dy=abs(u.z-point.z)<abs(point.z-d.z)?u-point:point-d;
  // Thin features before the sky (wires, twigs) have no surface to be occluded on.
  if(abs(dx.z)>.2*depth||abs(dy.z)>.2*depth){result=vec4(1.,depth,0.,1.);return;}
  vec3 normal=normalize(cross(dx,dy));
  if(normal.z>0.)normal=-normal;
  float radius=1.3+.025*depth,pixels=clamp(radius*view.x/depth,3.,140.);
  // A 4x4 ordered pattern of turns and radii: the blur after this pass averages it away completely.
  int cell=(h.x&3)+4*(h.y&3);
  const float order[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  float spin=6.2831853*(order[cell]+.5)/16.,shift=fract(order[(cell+5)&15]/16.+.03);
  float occlusion=0.;
  int solid=0;
  const int taps=16;
  for(int i=0;i<taps;i++){
    float f=fract((float(i)+shift)/float(taps)),angle=spin+float(i)*2.3999632;
    vec2 at=centre+vec2(cos(angle),sin(angle))*pixels*sqrt(mix(.06,1.,f));
    ivec2 q=clamp(ivec2(at),ivec2(0),ivec2(view.yz)-1);
    float sampleDepth=sceneDepth(q);
    if(sampleDepth>2399.)continue;
    solid++;
    vec3 v=viewPoint(vec2(q)+.5,sampleDepth)-point;
    float span=length(v);
    // Only occluders above an 11 degree horizon count; the bumps of single splats stay below it.
    float rise=dot(v,normal)-.20*span-.05-.006*depth;
    occlusion+=max(0.,rise)/(span+.01)*(1.-smoothstep(radius*.6,radius*1.4,span));
  }
  // A feature mostly surrounded by sky (a wire, a wisp, a distant twig) is not a surface.
  float open=solid<taps/2?1.:clamp(1.-4.2*occlusion/float(taps),.25,1.);
  result=vec4(open,depth,0.,1.);
}`;
// Separable depth-aware blur of the occlusion at half resolution (9 taps).
const occlusionBlur=`#version 300 es
precision highp float;
uniform sampler2D source;
uniform ivec2 axis;
out vec4 result;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),size=textureSize(source,0)-1;
  vec2 c=texelFetch(source,p,0).rg;
  if(c.g>2399.){result=vec4(c,0.,1.);return;}
  float sum=c.r,total=1.,tolerance=.04*c.g+.15;
  for(int i=1;i<=4;i++)for(int k=-1;k<=1;k+=2){
    vec2 s=texelFetch(source,clamp(p+axis*i*k,ivec2(0),size),0).rg;
    float w=exp(-float(i*i)/10.)*exp(-abs(s.g-c.g)/tolerance)*float(s.g<2399.);
    sum+=s.r*w;total+=w;
  }
  result=vec4(sum/total,c.g,0.,1.);
}`;
const composite=`#version 300 es
precision highp float;
uniform sampler2D base, accumulation, opticalDepth, stageDepth, volumeDepth, occlusionMap;
// post: x grade (filmic tone curve and grading), y screen-space ambient occlusion, z focal length,
// w sun shadows of the stages (0 off, else their strength).
uniform vec4 post;
uniform vec2 screen;
uniform vec3 eye, forwardDir, rightDir, upDir, shadowTint;
// The haze in front of a stage's shadow: x density per metre, y distance where it starts.
uniform vec2 shadowFade;
out vec4 result;
${sunMapGLSL}
${sceneDepthGLSL}
// The blurred half-resolution occlusion, brought up to this pixel by bilinear
// weights that drop neighbours at another depth.
float occlusionAt(ivec2 p,float depth){
  vec2 f=(vec2(p)+.5)*.5-.5;
  ivec2 h=ivec2(floor(f)),size=textureSize(occlusionMap,0)-1;
  vec2 w=fract(f);
  float sum=0.,total=0.,nearest=1.,closest=1e9;
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){
    vec2 s=texelFetch(occlusionMap,clamp(h+ivec2(i,j),ivec2(0),size),0).rg;
    float gap=abs(s.g-depth);
    float weight=(i==0?1.-w.x:w.x)*(j==0?1.-w.y:w.y)*exp(-gap/(.03*depth+.08));
    sum+=s.r*weight;total+=weight;
    if(gap<closest){closest=gap;nearest=s.r;}
  }
  return total>.001?sum/total:nearest;
}
// The two layers of a pixel: the volume in front, the stages behind, and how much of the
// stages shows through the volume.
void layers(ivec2 p,out vec3 front,out vec3 stage,out float transmission){
  vec4 sum=texelFetch(accumulation,p,0);
  front=sum.rgb/max(sum.a,.00001);
  transmission=exp(-texelFetch(opticalDepth,p,0).r);
  stage=texelFetch(base,p,0).rgb;
  if(post.w>0.){
    // Sun shadows on the ground, roads and everything drawn as a stage, per pixel: the
    // shadow the splats brought along (terrain, rocks) and the casters of the light maps.
    vec4 surface=texelFetch(stageDepth,p,0);
    if(surface.g>.02){
      float depth=surface.r/surface.g;
      vec3 ray=forwardDir+(rightDir*(gl_FragCoord.x-.5*screen.x)+upDir*(gl_FragCoord.y-.5*screen.y))/post.z;
      float thrown=depth<549.?post.w*(1.-sunMapVisibility(eye+depth*ray,.03,1.3))*exp(-shadowFade.x*max(0.,depth-shadowFade.y)):0.;
      float shadow=max(clamp(surface.b/surface.g,0.,1.),thrown);
      stage*=mix(vec3(1),shadowTint,shadow);
    }
  }
}
vec3 filmic(vec3 c){
  // The colours arrive display-referred and below 1, so this is a grade rather than a tone map:
  // an S-curve on luminance (deeper shade, a soft shoulder), a little more colour,
  // cool shade and warm light, and a gentle vignette.
  c=max(c,vec3(0));
  float luma=max(.0001,dot(c,vec3(.2126,.7152,.0722)));
  float l=clamp(luma,0.,1.),curved=mix(l,l*l*(3.-2.*l),.42)*(.96+.04*l);
  vec3 g=c*(curved/luma);
  float after=dot(g,vec3(.2126,.7152,.0722));
  g=mix(vec3(after),g,1.10);
  g*=mix(vec3(.97,.99,1.035),vec3(1.025,1.,.97),smoothstep(.12,.70,after));
  vec2 uv=gl_FragCoord.xy/screen-.5;
  g*=1.-.20*dot(uv,uv);
  return g;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec3 volumeColour,stageColour;float transmission;
  layers(p,volumeColour,stageColour,transmission);
  vec3 c=mix(volumeColour,stageColour,transmission);
  if(post.y>.5){
    // The occlusion belongs to the nearest surface of the pixel. A volume clearly in front takes
    // it by its coverage (a wisp or wire is not darkened, nor the ground behind it); a volume
    // lying on the ground shares the ground's.
    float volume=texelFetch(volumeDepth,p,0).r*2400.;vec2 stage=texelFetch(stageDepth,p,0).rg;
    bool front=volumeAhead(volume,stage.g>.5?stage.r/stage.g:2400.);
    float depth=sceneDepth(p);
    // Right in front of the lens the picture keeps its own shading: the ground closer than about
    // 3 m, and solid things closer than about 7 m (the player's car, whose splats are too coarse
    // there for the occlusion).
    float near=smoothstep(2.,4.,depth),occlusion=depth<549.?occlusionAt(p,depth):1.;
    float volumeWeight=front?smoothstep(.6,.95,1.-transmission)*smoothstep(5.,9.,depth):near;
    float stageWeight=near*smoothstep(.8,.98,stage.g)*(front?0.:1.);
    float volumeOpen=mix(1.,occlusion,volumeWeight),stageOpen=mix(1.,occlusion,stageWeight);
    c=post.y>1.5?vec3(mix(volumeOpen,stageOpen,transmission))
      :mix(volumeColour*volumeOpen,stageColour*stageOpen,transmission);
    if(post.y>2.5)c=vec3(fract(depth/50.),stage.g,front?1.:0.);
  }
  if(post.x>.5)c=filmic(c);
  result=vec4(c,1.);
}`;
const countInterval=850,timerInterval=700;

// options.stages: [{name,mode}]; options.family: the splat shader family;
// options.forceFallback renders as if float colour buffers were missing;
// options.noTimer hides GPU timer queries.
export function makePipeline(gl,{stages,family,forceFallback=false,noTimer=false}){
  const floating=!forceFallback&&!!gl.getExtension('EXT_color_buffer_float');
  const compositeProgram=floating?compileProgram(gl,screenVertex,composite):null;
  const samplers=floating?uniformLocations(gl,compositeProgram,
    'base accumulation opticalDepth stageDepth volumeDepth occlusionMap post screen eye forwardDir rightDir upDir shadowTint shadowFade sunMap0 sunMap1 sunMapAxes[0] sunMapScale[0]'):null;
  // The occlusion programs are built at their first use.
  let occlusionProgram=null,blurProgram=null,occlusionUniforms=null,blurUniforms=null;
  const vao=gl.createVertexArray();
  const timer=noTimer?null:gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const stageNames=new Set(stages.map(s=>s.name));
  const stats={gpuMs:null,counted:null};
  let targets=null,deep=null,width=0,height=0;
  const passNames=[];
  let query=null,nextTimer=0;
  let profileQueries=null,profileResult=null;
  let counterFbo,counterBuffer,counterFence,lastCount=-Infinity;
  const counts=new Float32Array(countBins*4);
  if(floating){
    counterFbo=framebuffer(gl,[targetTexture(gl,gl.RGBA16F,countBins,1)]);
    counterBuffer=gl.createBuffer();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,counterBuffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER,counts.byteLength,gl.STREAM_READ);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
  }

  function release(){
    if(deep){
      [deep.stage,...deep.occlusion].forEach(t=>gl.deleteTexture(t));
      [deep.base,...deep.occlusionFbo].forEach(f=>gl.deleteFramebuffer(f));
      deep=null;
    }
  }
  function resize(w,h){
    width=w;height=h;
    if(!floating)return;
    release();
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
    targets={depth,textures,nearest,nearestFbo,base:framebuffer(gl,[textures[0]],depth),soft:framebuffer(gl,textures.slice(1,3),depth)};
  }
  // Targets of the optional passes, made when one of them is first switched on: the
  // stages' depth (depth*coverage, coverage, shadow*coverage) and two half-size occlusion buffers.
  function deepen(){
    if(deep)return;
    const stage=targetTexture(gl,gl.RGBA16F,width,height);
    const hw=Math.max(1,Math.ceil(width/2)),hh=Math.max(1,Math.ceil(height/2));
    const occlusion=[0,1].map(()=>targetTexture(gl,gl.RG16F,hw,hh));
    deep={stage,occlusion,hw,hh,base:framebuffer(gl,[targets.textures[0],stage],targets.depth),
      occlusionFbo:occlusion.map(t=>framebuffer(gl,[t]))};
  }
  function screenPass(program,target,w,h){
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.viewport(0,0,w,h);gl.useProgram(program);
  }
  // Ambient occlusion at half resolution, then blurred across and down.
  function occlude(){
    if(!occlusionProgram){
      occlusionProgram=compileProgram(gl,screenVertex,occlusionPass);
      occlusionUniforms=uniformLocations(gl,occlusionProgram,'stageDepth volumeDepth view');
      blurProgram=compileProgram(gl,screenVertex,occlusionBlur);
      blurUniforms=uniformLocations(gl,blurProgram,'source axis');
    }
    screenPass(occlusionProgram,deep.occlusionFbo[0],deep.hw,deep.hh);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,deep.stage);gl.uniform1i(occlusionUniforms.stageDepth,3);
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,targets.nearest);gl.uniform1i(occlusionUniforms.volumeDepth,4);
    gl.uniform3f(occlusionUniforms.view,focalLength,width,height);
    gl.drawArrays(gl.TRIANGLES,0,3);
    for(const [from,to,axis] of [[0,1,[1,0]],[1,0,[0,1]]]){
      screenPass(blurProgram,deep.occlusionFbo[to],deep.hw,deep.hh);
      gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D,deep.occlusion[from]);gl.uniform1i(blurUniforms.source,8);
      gl.uniform2i(blurUniforms.axis,...axis);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
    gl.viewport(0,0,width,height);
  }
  let focalLength=1;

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
  //   draw(batch,pass,counting), now (ms), profile (time every stage), count ([batch] or null),
  //   post:{grade,occlusion,focal,stageShadow,shadowTint,shadowFade,camera}, sunMap (shadow-map.js, or null)}
  function render(frame){
    const {content,volume,draw,now}=frame;
    for(const name of Object.keys(content))if(!stageNames.has(name))throw Error(`Unbekannter Durchgang: ${name}`);
    if(frame.width!==width||frame.height!==height||(!targets&&floating))resize(frame.width,frame.height);
    const post=frame.post??{};
    focalLength=post.focal??1;
    const occluding=floating&&(post.occlusion??0)>.5,stageShadow=floating&&frame.sunMap?(post.stageShadow??0):0;
    // The stages' depth target exists only while a pass reads it.
    const deepFrame=occluding||stageShadow>0;
    if(deepFrame)deepen();else release();
    passNames.length=0;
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
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
    if(frame.sunMap){
      // The light maps of the sun shadows, read by the colour passes that follow.
      phase('sunView');passNames.push('sunView');
      frame.sunMap.render(draw);
    }
    gl.viewport(0,0,width,height);

    gl.bindFramebuffer(gl.FRAMEBUFFER,floating?(deepFrame?deep.base:targets.base):null);
    gl.clearColor(...frame.clear,1);
    gl.colorMask(true,true,true,true);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    // The last stage of the previous frame may have switched the depth target off; clear it as well.
    if(deepFrame){gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);gl.clearBufferfv(gl.COLOR,1,[0,0,0,0])}
    for(const stage of stages){
      const groups=content[stage.name];
      if(!groups?.some(g=>g.batches.length))continue;
      phase(stage.name);passNames.push(stage.name);
      applyMode(stage.mode);
      // Small details (grains, markings) stay out of the depth the occlusion reads.
      if(deepFrame)gl.drawBuffers([gl.COLOR_ATTACHMENT0,stage.occluding===false?gl.NONE:gl.COLOR_ATTACHMENT1]);
      for(const group of groups)for(const b of group.batches)draw(b,group.pass,false);
    }
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
    if(floating){
      // Find a local reference depth for each pixel, then blend neighbouring
      // Gaussians of that surface without a hard edge at the opacity threshold.
      phase('referenceDepth');passNames.push('referenceDepth');
      gl.bindFramebuffer(gl.FRAMEBUFFER,targets.nearestFbo);
      gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.BLEND);gl.colorMask(false,false,false,false);
      for(const b of volume)draw(b,passes.referenceDepth,false);
      phase('accumulation');passNames.push('accumulation');
      gl.colorMask(true,true,true,true);gl.bindFramebuffer(gl.FRAMEBUFFER,targets.soft);
      gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,targets.nearest);
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      for(const b of volume)draw(b,passes.accumulation,false);
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
      family.release();
      if(occluding){phase('occlusion');passNames.push('occlusion');occlude()}
      phase('composite');passNames.push('composite');
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.useProgram(compositeProgram);
      for(const [i,name] of ['base','accumulation','opticalDepth'].entries()){
        gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,targets.textures[i]);gl.uniform1i(samplers[name],i);
      }
      // Without the optional targets their samplers read a target that is never sampled then.
      gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,deepFrame?deep.stage:targets.textures[2]);gl.uniform1i(samplers.stageDepth,3);
      gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,targets.nearest);gl.uniform1i(samplers.volumeDepth,4);
      gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D,occluding?deep.occlusion[0]:targets.textures[2]);gl.uniform1i(samplers.occlusionMap,8);
      gl.uniform4f(samplers.post,post.grade??0,occluding?post.occlusion:0,focalLength,stageShadow);gl.uniform2f(samplers.screen,width,height);
      if(stageShadow>0){
        const cam=post.camera;
        gl.uniform3fv(samplers.eye,cam.eye);gl.uniform3fv(samplers.forwardDir,cam.forward);
        gl.uniform3fv(samplers.rightDir,cam.right);gl.uniform3fv(samplers.upDir,cam.up);
        gl.uniform3fv(samplers.shadowTint,post.shadowTint??[.5,.55,.63]);gl.uniform2fv(samplers.shadowFade,post.shadowFade??[0,0]);
        frame.sunMap.writeTo({axes:samplers['sunMapAxes[0]'],scales:samplers['sunMapScale[0]'],map0:samplers.sunMap0,map1:samplers.sunMap1});
      }
      gl.drawArrays(gl.TRIANGLES,0,3);
    }else{
      phase('opaque');passNames.push('opaque');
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
    if(floating){
      gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D,null);
      gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,null);
    }
    gl.activeTexture(gl.TEXTURE0);
  }
  // passNames: the passes of the last frame, in order (stages without content are left out).
  return {floating,timer:!!timer,render,readProfile,stats,passNames,get deep(){return !!deep}};
}
