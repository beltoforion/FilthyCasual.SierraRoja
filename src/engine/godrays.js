// Light shafts: sunlight scattered towards the eye by the air, wherever that
// air itself sees the sun.
//
// Half the screen resolution in each direction, four passes of fixed size:
//   prepare  the depth targets of the frame, 2x2 to 1: nearest depth, its
//            opacity, the depth where the view ray ends, the nearest solid depth
//   march    each view ray in `steps` samples through the air; at each sample
//            the sun's visibility is the content's sunVisibility(world) times a
//            screen-space test: `taps` points towards the sun are projected into
//            the prepared depth, and what stands in front of them (a crown, a
//            wall, a hill) within a plausible thickness shades the sample
//   blur     twice, across and up, five taps each, weighted by depth
// The composite then reads four texels around each pixel, weighted by depth,
// and adds the light before the grade.
//
// The medium thins with height and may hold a few local blobs (dust). The phase
// function is Henyey-Greenstein: a forward lobe, a weak backward lobe and an
// isotropic share. The samples are jittered in a 4x4 pattern fixed to the
// screen, which the blur cancels; no history, so nothing smears or lags.
//
// The content supplies the GLSL of `float sunVisibility(vec3 world)` (1 lit,
// 0 in shadow): shadows that the screen cannot show, such as clouds or a sun
// shadow map. Its own uniforms and textures are set in frame.bind.
import {compileProgram,useProgram,uniformLocations,targetTexture,framebuffer} from './gl.js';

export const godraySteps=20,godrayTaps=7,godrayBlobs=4;

const screenVertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;

// One full-size pixel of the frame: x nearest depth along the view axis (2400 sky),
// y its opacity, z depth where the light along the view ray stops, w nearest solid depth.
// Reads the samplers stageDepth, volumeDepth and opticalDepth of the composite.
const pixelDepth=`
vec4 godrayPixel(ivec2 p){
  float volume=texelFetch(volumeDepth,p,0).r*2400.;
  vec2 stage=texelFetch(stageDepth,p,0).rg;
  float ground=stage.g>.5?stage.r/stage.g:2400.;
  float opacity=1.-exp(-texelFetch(opticalDepth,p,0).r);
  bool core=volume<2399.;
  float front=min(core?volume:2400.,ground);
  float frontOpacity=front>2399.?0.:core&&volume<ground?clamp(opacity,.35,1.):1.;
  float solid=ground<2399.?ground:core&&opacity>.9?volume:2400.;
  return vec4(front,frontOpacity,frontOpacity>.5?front:solid,solid);
}`;

const prepareShader=`#version 300 es
precision highp float;
uniform highp sampler2D stageDepth, volumeDepth, opticalDepth;
uniform vec2 screen;
out vec4 result;
${pixelDepth}
void main(){
  ivec2 q=ivec2(gl_FragCoord.xy),top=ivec2(screen)-1;
  vec4 a=godrayPixel(min(2*q,top)),b=godrayPixel(min(2*q+ivec2(1,0),top));
  vec4 c=godrayPixel(min(2*q+ivec2(0,1),top)),d=godrayPixel(min(2*q+1,top));
  // Alternate the nearest and the farthest end in a checkerboard, so both sides
  // of an edge keep texels of their own depth for the upsampling.
  bool near=((q.x+q.y)&1)==0;
  float end=near?min(min(a.z,b.z),min(c.z,d.z)):max(max(a.z,b.z),max(c.z,d.z));
  result=vec4(min(min(a.x,b.x),min(c.x,d.x)),.25*(a.y+b.y+c.y+d.y),end,min(min(a.w,b.w),min(c.w,d.w)));
}`;

function marchShader(visibility,steps,taps,blobs){
  return `#version 300 es
precision highp float;
uniform highp sampler2D occluders;
uniform vec2 screen;
uniform vec3 eye, rightDir, upDir, forwardDir, sunDir;
uniform float focal;
// x scattering per metre at the reference height, y height scale (m), z reference height, w extinction per scattering.
uniform vec4 medium;
// x forward g, y backward g, z share of the backward lobe, w isotropic share.
uniform vec4 phase;
// x longest ray (m), y height of the cloud base, which no rising ray passes, z longest ray into the sky:
// beyond it the sky's own colour holds the haze.
uniform vec4 reach;
// Local media (dust): xyz centre, w radius; blobDensity adds scattering per metre at the centre.
uniform vec4 blobs[${blobs}];
uniform vec4 blobDensity;
out vec4 result;
${visibility}
float henyeyGreenstein(float cosine,float g){
  float d=1.+g*g-2.*g*cosine;
  return (1.-g*g)/(d*sqrt(d));
}
float density(vec3 world){
  float rho=exp(-max(0.,world.z-medium.z)/medium.y);
  for(int i=0;i<${blobs};i++){
    vec3 d=(world-blobs[i].xyz)/max(.001,blobs[i].w);
    rho+=blobDensity[i]*exp(-2.*dot(d,d));
  }
  return rho;
}
// Light reaching a point after what the screen shows between it and the sun.
// Off the screen or behind the eye nothing more is known: the rest counts as lit.
float screenLight(vec3 world,float jitter){
  float light=1.,s=pow(2.3,jitter);
  for(int k=0;k<${taps};k++){
    vec3 v=world+sunDir*s-eye;
    s*=2.3;
    float z=dot(v,forwardDir);
    if(z<.6)break;
    vec2 px=.5*screen+focal*vec2(dot(v,rightDir),dot(v,upDir))/z;
    if(any(lessThan(px,vec2(0)))||any(greaterThanEqual(px,screen)))break;
    vec4 o=texelFetch(occluders,ivec2(px*.5),0);
    // A crown or a pole is thin, a wall or a hill thick: in front of the point and
    // within that thickness, it shades it.
    float hit=0.,gap=z-o.x,solid=z-o.w;
    if(gap>.3)hit=o.y*(1.-smoothstep(.6,1.,gap/(3.5+.28*o.x)));
    if(solid>.3)hit=max(hit,1.-smoothstep(.6,1.,solid/(18.+.55*o.w)));
    light*=1.-hit;
    if(light<.01)break;
  }
  return light;
}
void main(){
  ivec2 q=ivec2(gl_FragCoord.xy);
  const int pattern[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
  float jitter=(float(pattern[(q.y&3)*4+(q.x&3)])+.5)/16.;
  float tapJitter=(float(pattern[(q.x&3)*4+((q.y+2)&3)])+.5)/16.;
  vec4 o=texelFetch(occluders,q,0);
  vec2 pixel=vec2(2*q+1);
  vec3 dir=normalize(forwardDir*focal+rightDir*(pixel.x-.5*screen.x)+upDir*(pixel.y-.5*screen.y));
  float end=o.z>2399.?reach.z:min(reach.x,o.z/max(.05,dot(dir,forwardDir)));
  if(dir.z>.001)end=min(end,max(0.,(reach.y-eye.z)/dir.z));
  float cosine=dot(dir,sunDir);
  // Normalised so that isotropic scattering is 1.
  float scatter=mix(mix(henyeyGreenstein(cosine,phase.x),henyeyGreenstein(cosine,phase.y),phase.z),1.,phase.w);
  float lit=0.,open=0.,unseen=0.,transmittance=1.;
  for(int i=0;i<${steps};i++){
    // Denser near the eye, where shafts pass close by and parallax shows them.
    float f=(float(i)+jitter)/${steps}.,t=end*f*f,dt=end*2.*f/${steps}.;
    vec3 at=eye+dir*t;
    float sigma=medium.x*density(at)*dt;
    float far=sunVisibility(at),seen=far*screenLight(at,fract(tapJitter+.37*float(i)));
    lit+=transmittance*sigma*seen;open+=transmittance*sigma;unseen+=transmittance*sigma*far;
    transmittance*=exp(-medium.w*sigma);
  }
  // r in-scattered light (times the sun's colour in the composite), g the light if all air saw
  // the sun, b the light if only the screen's occluders were missing, a the phase function of
  // this sight line (1 isotropic). r/g is the lit share of the air along the ray.
  result=vec4(vec3(lit,open,unseen)*scatter,scatter);
}`;
}

// Five taps along one axis; a texel at another depth counts less, so near
// trunks and far sky do not bleed into each other.
const blurShader=`#version 300 es
precision highp float;
uniform highp sampler2D light, occluders;
uniform ivec2 axis;
uniform vec2 size;
out vec4 result;
void main(){
  ivec2 q=ivec2(gl_FragCoord.xy),top=ivec2(size)-1;
  float depth=texelFetch(occluders,q,0).z;
  vec4 sum=vec4(0);float total=0.;
  const float kernel[5]=float[5](1.,2.,2.,2.,1.);
  for(int i=0;i<5;i++){
    ivec2 at=clamp(q+axis*(i-2),ivec2(0),top);
    float d=texelFetch(occluders,at,0).z;
    float w=kernel[i]*exp(-abs(d-depth)/(.08*min(d,depth)+.6));
    sum+=w*texelFetch(light,at,0);total+=w;
  }
  result=sum/total;
}`;

// For the composite: the light shafts of a full-size pixel, taken from the four
// texels around it with the weight of their depth. godrayTint: rgb colour times
// strength of the sun light, w 1 on, 2 the shafts alone (for inspection).
// godrayShade: how much of the scattered sunlight the frame's haze already holds;
// that share is taken away again where the air turns out to lie in shadow.
// godraySky: share of the scattered light added over the sky, whose colour
// already holds the average haze; the shadows still darken it.
// godrayReach: metres of air the march covers (frame.reach.x).
// A composite with an aerial perspective of its own scales that haze's in-scatter by
// godrayLitShare and calls godrayApply with hazed=true: then only the forward-scattered light
// beyond the isotropic share the haze already holds is added, and the air's shadow is not
// darkened a second time. Without it (and over the sky, which the haze leaves alone)
// godrayApply works as on its own (godrayAdd).
export const godrayComposite=`
uniform highp sampler2D godrayLight, godrayDepth;
uniform vec4 godrayTint;
uniform float godrayShade, godraySky, godrayReach;
${pixelDepth}
vec4 godrayAt(ivec2 p,float depth){
  ivec2 size=textureSize(godrayLight,0);
  vec2 at=(vec2(p)+.5)*.5-.5;
  ivec2 base=ivec2(floor(at));vec2 f=at-vec2(base);
  vec4 sum=vec4(0);float total=0.,best=1e9;vec4 nearest=vec4(0);
  for(int i=0;i<4;i++){
    ivec2 o=ivec2(i&1,i>>1),t=clamp(base+o,ivec2(0),size-1);
    float d=texelFetch(godrayDepth,t,0).z,gap=abs(d-depth)/(.06*min(d,depth)+.5);
    vec4 l=texelFetch(godrayLight,t,0);
    float w=(o.x==1?f.x:1.-f.x)*(o.y==1?f.y:1.-f.y)*exp(-gap)+.0001;
    sum+=w*l;total+=w;
    if(gap<best){best=gap;nearest=l;}
  }
  // No texel at this depth (a thin twig before the sky): take the closest one.
  return best>3.?nearest:sum/total;
}
// The shafts' light at a full-size pixel.
vec4 godraySample(ivec2 p){return godrayAt(p,godrayPixel(p).z);}
// The lit share of the air along the sight line (1 all of it sees the sun).
float godrayLitShare(vec4 g){return g.g>1e-6?clamp(g.r/g.g,0.,1.):1.;}
// Light and shadow of the air, before the grade. Shadow darkens without changing the hue;
// light fades towards white, so neither clips. hazed: see above.
vec3 godrayApply(vec3 c,vec4 g,bool sky,bool hazed){
  bool alone=sky||!hazed;
  // Over the sky only what the screen shows (crowns, walls, cliffs) casts dark rays; cloud
  // shadows there would read as smudges on the sky's own colour.
  float shadow=alone?godrayShade*dot(godrayTint.rgb,vec3(.2126,.7152,.0722))*max(0.,(sky?g.b:g.g)-g.r)*(sky?.5:1.):0.;
  c*=1.-min(.45,shadow/(1.+shadow));
  // g.a is the phase function (1 isotropic): the haze holds the isotropic part.
  float forward=alone?1.:max(0.,1.-1./max(g.a,.001));
  vec3 light=godrayTint.rgb*g.r*forward*(sky?godraySky:1.);
  light=.9*(1.-exp(-light));
  return c+light*(1.-clamp(c,0.,1.));
}
vec3 godrayAdd(vec3 c,ivec2 p){
  float depth=godrayPixel(p).z;
  return godrayApply(c,godrayAt(p,depth),depth>2399.,false);
}`;

// options.visibility: GLSL defining float sunVisibility(vec3 world) and its uniforms.
export function makeGodrays(gl,{visibility='float sunVisibility(vec3 world){return 1.;}',steps=godraySteps,taps=godrayTaps}={}){
  const prepare=compileProgram(gl,screenVertex,prepareShader);
  const marchNames='occluders screen eye rightDir upDir forwardDir sunDir focal medium phase reach blobs[0] blobDensity';
  // The march for the default steps and taps now, others (frame.steps, frame.taps) at their first use.
  const marches=new Map();
  const marchFor=(n,k)=>{
    const key=n+','+k;
    let m=marches.get(key);
    if(!m){const program=compileProgram(gl,screenVertex,marchShader(visibility,n,k,godrayBlobs));marches.set(key,m={program,at:uniformLocations(gl,program,marchNames)})}
    return m;
  };
  const march=marchFor(steps,taps).program;
  const blur=compileProgram(gl,screenVertex,blurShader);
  const at={
    prepare:uniformLocations(gl,prepare,'stageDepth volumeDepth opticalDepth screen'),
    blur:uniformLocations(gl,blur,'light occluders axis size'),
  };
  let targets=null,width=0,height=0;
  function resize(w,h){
    if(targets){targets.textures.forEach(t=>gl.deleteTexture(t));targets.fbos.forEach(f=>gl.deleteFramebuffer(f))}
    width=Math.ceil(w/2);height=Math.ceil(h/2);
    const textures=[0,1,2].map(()=>targetTexture(gl,gl.RGBA16F,width,height));
    targets={textures,fbos:textures.map(t=>framebuffer(gl,[t]))};
  }
  const pass=(fbo,program)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);useProgram(gl,program);gl.drawArrays(gl.TRIANGLES,0,3)};
  const bindTexture=(unit,texture,location)=>{gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(location,unit)};

  // input: {stageDepth, volumeDepth, opticalDepth} textures and the full size;
  // frame: {camera:{eye,forward,right,up}, focal, sun:[x,y,z] towards the sun, medium, phase, reach,
  //   blobs (4 vec4), blobDensity (4), bind(gl,program,firstUnit), steps?, taps? (a cheaper march)}
  function render(input,frame){
    if(!targets||Math.ceil(input.width/2)!==width||Math.ceil(input.height/2)!==height)resize(input.width,input.height);
    const [occluders,light,spare]=targets.textures,[occluderFbo,lightFbo,spareFbo]=targets.fbos;
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthMask(false);gl.colorMask(true,true,true,true);
    gl.viewport(0,0,width,height);
    useProgram(gl,prepare);
    bindTexture(0,input.stageDepth,at.prepare.stageDepth);bindTexture(1,input.volumeDepth,at.prepare.volumeDepth);
    bindTexture(2,input.opticalDepth,at.prepare.opticalDepth);
    gl.uniform2f(at.prepare.screen,input.width,input.height);
    pass(occluderFbo,prepare);

    const chosen=marchFor(frame.steps??steps,frame.taps??taps),m=chosen.at,c=frame.camera;
    useProgram(gl,chosen.program);
    bindTexture(0,occluders,m.occluders);
    gl.uniform2f(m.screen,input.width,input.height);
    gl.uniform3fv(m.eye,c.eye);gl.uniform3fv(m.rightDir,c.right);gl.uniform3fv(m.upDir,c.up);gl.uniform3fv(m.forwardDir,c.forward);
    gl.uniform3fv(m.sunDir,frame.sun);gl.uniform1f(m.focal,frame.focal);
    gl.uniform4fv(m.medium,frame.medium);gl.uniform4fv(m.phase,frame.phase);gl.uniform4fv(m.reach,frame.reach);
    gl.uniform4fv(m['blobs[0]'],frame.blobs??new Float32Array(4*godrayBlobs));
    gl.uniform4fv(m.blobDensity,frame.blobDensity??[0,0,0,0]);
    frame.bind?.(gl,chosen.program,1);
    pass(lightFbo,chosen.program);

    useProgram(gl,blur);
    gl.uniform2f(at.blur.size,width,height);
    bindTexture(1,occluders,at.blur.occluders);
    bindTexture(0,light,at.blur.light);gl.uniform2i(at.blur.axis,1,0);pass(spareFbo,blur);
    bindTexture(0,spare,at.blur.light);gl.uniform2i(at.blur.axis,0,1);pass(lightFbo,blur);
    gl.viewport(0,0,input.width,input.height);
    return {light,depth:occluders};
  }
  // prepare(steps,taps): starts the compile of another march now instead of at its first use.
  return {render,prepare:(n=steps,k=taps)=>{marchFor(n,k)},programs:{prepare,march,blur},size:()=>[width,height]};
}
export const godrayShaders=(visibility,steps=godraySteps,taps=godrayTaps)=>({vertex:screenVertex,prepare:prepareShader,
  march:marchShader(visibility??'float sunVisibility(vec3 world){return 1.;}',steps,taps,godrayBlobs),blur:blurShader});
