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
//   A backdrop stage with half:true is drawn at half resolution into a target of its own,
//   cleared transparent, and then blended over the frame with bilinear upsampling: for
//   large, soft splats whose fill costs much and whose detail needs no full resolution.
//   It adds nothing to the depth target either.
//   layer     things that hang in the air before the world (clouds, rain, distant smoke):
//             drawn after the volume, in their own order (painted over each other), into a
//             target of their own (premultiplied colour, and their depth weighted as they
//             cover each other). Splat pass 7 (passes.layer of splat-shader.js) fades each
//             splat out where it reaches the nearest surface of the stages or the volume
//             (layerDepth, the scene's depth per pixel of the layer) instead of cutting it.
//             The composite lays the layer over the hazed frame, hazed itself by its own depth,
//             so that a cloud in front of distant land is hazed as far as the cloud and not as
//             the land. With half:true the layer is drawn at half resolution; the composite
//             then keeps it off the pixels whose own surface lies in front of it.
//             Only with float colour buffers; without them a game draws such things as backdrop.
//
// options.atmosphere: GLSL with its uniforms that defines
//   void aerialPerspective(vec3 eye,vec3 ray,float distance,out vec3 transmittance,out vec3 inscatter)
// The composite applies it per pixel from the frame's depth when frame.post.atmosphere
// holds its uniform values ({name:[numbers]}, an Int32Array for the texture unit of a
// sampler the game has bound itself); null leaves the frame clear.
//
// Optional passes, each only while it is switched on (frame.post, frame.sunMap):
//   sunView     the light maps of the sun shadows (shadow-map.js), before the stages
//   stage depth a second target of the stages: depth, coverage and the sun shadow
//               they leave to the composite (needed by the aerial perspective and the
//               two below)
//   occlusion   ambient occlusion at half resolution, blurred across and down with
//               depth-aware weights (three small passes), upsampled in the composite
//   stage shadows  the composite darkens the stages per pixel by their shadow and
//               the light maps
// The composite works in this order: ambient occlusion of both layers, the sun shadows of
// the stages, the aerial perspective (c*transmittance+inscatter*sunlitSight); post.js
// then adds bloom and applies the tone curve. A shadow is darkened before the haze lies
// over it, so distant shadows fade into the haze by themselves.
//
// With options.godrays ({visibility}, see godrays.js) the light shafts are made
// between the volume and the composite whenever frame.godrays is given; without
// it no pass of theirs runs. With the aerial perspective on, the shafts' lit share
// of the air along each sight line (r/g of their light) is the haze's sunlitSight,
// so haze in shadowed air is darker, and godrays.js adds only the forward-scattered
// light beyond the haze's own (no light counted twice). All of it lies before post.js,
// so bloom and the tone curve see the shafts.
import {compileProgram,useProgram,uniformLocations,targetTexture,framebuffer} from './gl.js';
import {countBins,layerDepthUnit,passes as splatPasses} from './splat-shader.js';
import {makePost} from './post.js';
import {sunMapGLSL} from './shadow-map.js';
import {makeGodrays,godrayComposite} from './godrays.js';

// Shader pass numbers of the volume; a game picks its own numbers for stages.
export const passes={referenceDepth:1,accumulation:2,opaque:3};
// Texture units of the layer's colour, cover and scene depth in the composite (beyond those of the game).
export const layerUnits=[18,19,layerDepthUnit];

const screenVertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const clearAir=`void aerialPerspective(vec3 eye,vec3 ray,float distance,out vec3 transmittance,out vec3 inscatter){
  transmittance=vec3(1);inscatter=vec3(0);
}`;
// Depth of the picture for the ambient occlusion, the stage shadows and the aerial perspective:
// linear depth along the view axis in metres to the nearest surface, 60000 where nothing is drawn
// (the sky). The colour stages blend their unbiased depth with coverage into stageDepth (r
// depth*coverage, g coverage, b sun shadow*coverage); the land reaches the horizon, beyond the
// 2400 m of the volume's depth. A pixel the stages cover only in part (the soft rim of a far
// ridge before the sky) still has their depth.
const sceneDepthGLSL=`
// Whether the volume lies clearly in front of the stages. A splat lying on the ground (a leaf,
// a pebble, the base of a tuft) belongs to the ground here: the stages' depth comes from broad
// splats and is off by a few decimetres, which would sink such splats into it.
bool volumeAhead(float volume,float ground){return volume<ground-.25-.02*ground;}
float sceneDepth(ivec2 p){
  float volume=texelFetch(volumeDepth,p,0).r*2400.;
  vec2 stage=texelFetch(stageDepth,p,0).rg;
  float ground=stage.g>.03?stage.r/stage.g:60000.;
  return volume<2399.&&volumeAhead(volume,ground)?volume:ground;
}`;
// The scene's depth for a layer stage, per pixel of the layer: the nearest surface of the stages
// (where they cover the pixel by half) or the volume, along the view axis in metres; 60000 open.
// A half-resolution layer takes the farthest of its four pixels: it is kept wherever it shows in
// one of them, and the composite takes it off the others.
const layerDepthPass=`#version 300 es
precision highp float;
uniform sampler2D stageDepth, volumeDepth;
uniform int scale;
out vec4 result;
float surface(ivec2 p){
  float volume=texelFetch(volumeDepth,p,0).r*2400.;
  vec2 stage=texelFetch(stageDepth,p,0).rg;
  float ground=stage.g>.5?stage.r/stage.g:60000.;
  return min(volume<2399.?volume:60000.,ground);
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy)*scale,size=textureSize(volumeDepth,0)-1;
  float far=surface(p);
  if(scale>1)for(int i=1;i<4;i++)far=max(far,surface(min(p+ivec2(i&1,i>>1),size)));
  result=vec4(far,0.,0.,1.);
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
  if(depth>59999.){result=vec4(1.,60000.,0.,1.);return;}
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
    if(sampleDepth>59999.)continue;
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
  if(c.g>59999.){result=vec4(c,0.,1.);return;}
  float sum=c.r,total=1.,tolerance=.04*c.g+.15;
  for(int i=1;i<=4;i++)for(int k=-1;k<=1;k+=2){
    vec2 s=texelFetch(source,clamp(p+axis*i*k,ivec2(0),size),0).rg;
    float w=exp(-float(i*i)/10.)*exp(-abs(s.g-c.g)/tolerance)*float(s.g<59999.);
    sum+=s.r*w;total+=w;
  }
  result=vec4(sum/total,c.g,0.,1.);
}`;
// The composite; shafts adds the light shafts of godrays.js (exported for the shader tests).
export const composite=({atmosphere=clearAir,shafts=false}={})=>`#version 300 es
precision highp float;
uniform sampler2D base, accumulation, opticalDepth, stageDepth, volumeDepth, occlusionMap;
// The layer stage (clouds): premultiplied colour, and r its depth times its cover, g its cover.
// layerOn: x 1 while a layer is drawn, y its scale (2 at half resolution).
uniform sampler2D layerColour, layerCover;
uniform highp sampler2D layerScene;
uniform vec2 layerOn;
// post: y screen-space ambient occlusion, z focal length, w aerial perspective (the grade follows in post.js).
uniform vec4 post;
uniform vec2 screen;
// The camera in the world (eye, right, up, forward).
uniform vec3 cameraEye,cameraRight,cameraUp,cameraForward;
// Sun shadows of the stages: x strength (0 off), y 1 when a light model lights the stages
// (their third channel then carries the direct sun they still receive), z haze density per
// metre in front of a shadow and w the distance where that haze starts (only without the
// aerial perspective, which hazes a shadow by itself).
uniform vec4 stageShadowing;
// Colour factor of full shade without a light model.
uniform vec3 shadowTint;
// With a light model: the sky's and the sun's light on level ground (linear, lighting.js).
uniform vec3 shadowSky,shadowSun;
out vec4 result;
${atmosphere}
${sunMapGLSL}
${sceneDepthGLSL}
${shafts?godrayComposite:''}
// Linear depth along the view axis to the nearest surface, for the aerial perspective; 60000
// where nothing is drawn. The thin rim of a ridge before the sky is hazed as the ridge.
float viewDepth(ivec2 p){
  float volume=texelFetch(volumeDepth,p,0).r*2400.;
  vec2 stage=texelFetch(stageDepth,p,0).rg;
  return min(volume<2399.?volume:60000.,stage.g>.03?stage.r/stage.g:60000.);
}
// The nearest surface of the pixel as the layer's depth pass takes it (60000 open).
float layerSurface(ivec2 p){
  float volume=texelFetch(volumeDepth,p,0).r*2400.;
  vec2 stage=texelFetch(stageDepth,p,0).rg;
  return min(volume<2399.?volume:60000.,stage.g>.5?stage.r/stage.g:60000.);
}
// The sight line through this pixel, one metre deep along the view axis.
vec3 sightRay(){
  vec2 offset=(gl_FragCoord.xy-.5*screen)/post.z;
  return cameraForward+cameraRight*offset.x+cameraUp*offset.y;
}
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
}
// Sun shadows on the ground, roads and everything drawn as a stage, per pixel: the casters
// of the light maps, and without a light model also the shadow the splats brought along
// (terrain, rocks; with one, the splats took that out of their own sun light already).
vec3 stageShadow(ivec2 p){
  vec4 surface=texelFetch(stageDepth,p,0);
  if(surface.g<=.02)return vec3(1);
  float depth=surface.r/surface.g,own=surface.b/surface.g;
  float thrown=depth<59999.?stageShadowing.x*(1.-sunMapVisibility(cameraEye+depth*sightRay(),.03,1.3))
    *exp(-stageShadowing.z*max(0.,depth-stageShadowing.w)):0.;
  if(stageShadowing.y>.5){
    // The light model: own is the direct sun the surface still receives (1 on a face turned
    // to the sun). Only that share goes, in display colour like litColour, so a slope already
    // turned away from the sun is not darkened twice.
    vec3 full=shadowSky+shadowSun*own;
    return pow(max(full-shadowSun*own*thrown,vec3(0))/max(full,vec3(.0001)),vec3(1./2.2));
  }
  return mix(vec3(1),shadowTint,max(clamp(own,0.,1.),thrown));
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec3 volumeColour,stageColour;float transmission;
  layers(p,volumeColour,stageColour,transmission);
  vec3 c=mix(volumeColour,stageColour,transmission);
  // 1. Ambient occlusion of each layer.
  if(post.y>.5){
    // The occlusion belongs to the nearest surface of the pixel. A volume clearly in front takes
    // it by its coverage (a wisp or wire is not darkened, nor the ground behind it); a volume
    // lying on the ground shares the ground's.
    float volume=texelFetch(volumeDepth,p,0).r*2400.;vec2 stage=texelFetch(stageDepth,p,0).rg;
    bool front=volume<2399.&&volumeAhead(volume,stage.g>.5?stage.r/stage.g:60000.);
    float depth=sceneDepth(p);
    // Right in front of the lens the picture keeps its own shading: the ground closer than about
    // 3 m, and solid things closer than about 7 m (the player's car, whose splats are too coarse
    // there for the occlusion).
    float near=smoothstep(2.,4.,depth),occlusion=depth<59999.?occlusionAt(p,depth):1.;
    float volumeWeight=front?smoothstep(.6,.95,1.-transmission)*smoothstep(5.,9.,depth):near;
    float stageWeight=near*smoothstep(.8,.98,stage.g)*(front?0.:1.);
    float volumeOpen=mix(1.,occlusion,volumeWeight),stageOpen=mix(1.,occlusion,stageWeight);
    volumeColour*=volumeOpen;stageColour*=stageOpen;
    c=post.y>1.5?vec3(mix(volumeOpen,stageOpen,transmission)):mix(volumeColour,stageColour,transmission);
    if(post.y>2.5)c=vec3(fract(depth/50.),stage.g,front?1.:0.);
  }
  // 2. Sun shadows of the stages (the volume's splats took theirs in the splat shader).
  if(stageShadowing.x>0.&&post.y<1.5&&transmission>.002){
    stageColour*=stageShadow(p);
    c=mix(volumeColour,stageColour,transmission);
  }
  // 3. Aerial perspective over all of it, each layer by its own depth: the volume by its nearest
  // surface, or, where it owns none (a shape faded or smaller than a pixel, smoke), by the depth of
  // the colour it drew; the stages by theirs. Whatever is drawn is hazed by its distance.
  float depth=viewDepth(p);
  // Where nothing is drawn the atmosphere decides what the sky keeps (lighting.js).
  bool open=depth>59999.,hazed=post.w>.5&&post.y<1.5;
  ${shafts?`bool shafted=godrayTint.w>0.;
  vec4 shaft=shafted?godraySample(p):vec4(0);`:''}
  if(hazed){
    vec3 sight=sightRay(),ray=normalize(sight);
    float along=length(sight),owned=texelFetch(volumeDepth,p,0).r*2400.,drawn=texelFetch(accumulation,p,0).a;
    vec2 surface=texelFetch(stageDepth,p,0).rg;
    float front=owned<2399.?owned:drawn>.00001?100.*texelFetch(opticalDepth,p,0).b/drawn:60000.;
    float back=surface.g>.03?surface.r/surface.g:60000.;
    // The light lost on the way to the eye and the light scattered in, kept apart so that
    // light shafts can scale the second. The share of the sight line the sun reaches (1 all of
    // it): from the light shafts, which march the air within their reach through
    // sunVisibility(world) of src/sun-shadow.js and the screen; the air beyond counts as lit.
    // Shadowed air still scatters the sky's light, which is about half the haze's own: only the
    // sun's half goes.
    vec3 frontT=vec3(1),frontIn=vec3(0),backT=vec3(1),backIn=vec3(0);
    if(transmission<.998){
      aerialPerspective(cameraEye,ray,front*along,frontT,frontIn);
      ${shafts?'if(shafted)frontIn*=1.-.55*(1.-godrayLitShare(shaft))*min(1.,godrayReach/max(front*along,1.));':''}
    }
    if(transmission>.002){
      if(transmission<.998&&abs(back-front)<.001*front){backT=frontT;backIn=frontIn;}
      else{
        aerialPerspective(cameraEye,ray,back*along,backT,backIn);
        ${shafts?'if(shafted)backIn*=1.-.55*(1.-godrayLitShare(shaft))*min(1.,godrayReach/max(back*along,1.));':''}
      }
    }
    c=mix(volumeColour*frontT+frontIn,stageColour*backT+backIn,transmission);
    // A veil (smoke, flames) before a surface of the volume hangs in the air this side of it:
    // the haze of the surface's distance is not laid over the veil.
    float veil=1.-exp(-texelFetch(opticalDepth,p,0).g);
    if(veil>.002&&owned<2399.)c+=veil*(1.-transmission)*(volumeColour*(1.-frontT)-frontIn);
  }
  // Light shafts use the terrain depth. Apply them before the air covers
  // the terrain, or even an opaque cloud inherits the silhouette behind it.
  ${shafts?'if(shafted)c=godrayTint.w>1.5?godrayApply(vec3(0),shaft,open,false):godrayApply(c,shaft,open,hazed);':''}
  // 4. The layer (clouds, rain, distant smoke) over all of it, hazed by its own depth: a cloud in
  // front of far land is as hazy as the air between it and the eye, not as the land behind it.
  if(layerOn.x>0.&&post.y<1.5${shafts?'&&godrayTint.w<1.5':''}){
    vec4 cloud;vec2 cover;
    if(layerOn.y>1.5){
      // At half resolution each layer texel was tested against the farthest surface of its four
      // pixels. The pixel takes the four texels round it by their bilinear weights, each as far as
      // the surface it was tested against is this pixel's own: along the outline of a ridge or a
      // tree before the sky the cloud then follows the outline at full resolution, not in steps
      // of two pixels.
      float own=layerSurface(p);
      vec2 f=gl_FragCoord.xy*.5-.5;
      ivec2 h=ivec2(floor(f)),size=textureSize(layerScene,0)-1;
      vec2 w=fract(f);
      vec4 sum=vec4(0);vec2 sumCover=vec2(0);float total=0.,closest=1e9,block=60000.;ivec2 best=h;
      for(int j=0;j<2;j++)for(int i=0;i<2;i++){
        ivec2 q=clamp(h+ivec2(i,j),ivec2(0),size);
        float b=texelFetch(layerScene,q,0).r,gap=abs(b-own)/(.02*min(b,own)+1.);
        float weight=(i==0?1.-w.x:w.x)*(j==0?1.-w.y:w.y)*exp(-gap);
        sum+=texelFetch(layerColour,q,0)*weight;sumCover+=texelFetch(layerCover,q,0).rg*weight;total+=weight;
        if(gap<closest){closest=gap;best=q;block=b;}
      }
      if(total>.002){cloud=sum/total;cover=sumCover/total;block=own;}
      else{cloud=texelFetch(layerColour,best,0);cover=texelFetch(layerCover,best,0).rg;}
      // A pixel whose own surface lies nearer than the surface its texel was tested against (a thin
      // twig before the sky) keeps the cloud only as far as the cloud lies in front of it.
      float far=cover.r/max(cover.g,.00001);
      if(own<.97*block){float soft=.08*far+6.;cloud*=smoothstep(-soft,0.,own-far);}
    }else{
      cloud=texelFetch(layerColour,p,0);cover=texelFetch(layerCover,p,0).rg;
    }
    if(cloud.a>.0004){
      float far=cover.r/max(cover.g,.00001);
      vec3 colour=cloud.rgb;
      if(post.w>.5){
        vec3 sight=sightRay(),transmittance,inscatter;
        aerialPerspective(cameraEye,normalize(sight),far*length(sight),transmittance,inscatter);
        colour=colour*transmittance+inscatter*cloud.a;
      }
      c=c*(1.-cloud.a)+colour;
    }
  }
  // The frame is written in half-float when post.js finishes it: further light may be added
  // there before the tone curve.
  result=vec4(c,1.);
}`;
// A half-resolution stage over the frame: premultiplied colour, bilinear.
const halfStageBlend=`#version 300 es
precision highp float;
uniform sampler2D source;
uniform vec2 screen;
out vec4 result;
void main(){result=texture(source,gl_FragCoord.xy/screen);}`;
const countInterval=850,timerInterval=700;

// options.stages: [{name,mode}]; options.family: the splat shader family;
// options.forceFallback renders as if float colour buffers were missing;
// options.noTimer hides GPU timer queries.
// options.godrays: {visibility} for the light shafts (godrays.js), or null.
export function makePipeline(gl,{stages,family,forceFallback=false,noTimer=false,atmosphere=clearAir,godrays=null}){
  const floating=!forceFallback&&!!gl.getExtension('EXT_color_buffer_float');
  const shafts=floating&&godrays?makeGodrays(gl,godrays):null;
  const compositeProgram=floating?compileProgram(gl,screenVertex,composite({atmosphere,shafts:!!shafts})):null;
  const samplers=floating?uniformLocations(gl,compositeProgram,
    'base accumulation opticalDepth stageDepth volumeDepth occlusionMap post screen cameraEye cameraRight cameraUp cameraForward '+
    'stageShadowing shadowTint shadowSky shadowSun sunMap0 sunMap1 sunMapAxes[0] sunMapScale[0] layerColour layerCover layerScene layerOn'+
    (shafts?' godrayLight godrayDepth godrayTint godrayShade godraySky godrayReach':'')):null;
  // Locations of the atmosphere's own uniforms, looked up on first use.
  const airUniforms=new Map();
  function setAir(values){
    for(const [name,value] of Object.entries(values)){
      if(!airUniforms.has(name))airUniforms.set(name,gl.getUniformLocation(compositeProgram,name));
      const at=airUniforms.get(name);if(!at)continue;
      // An Int32Array names the texture unit of a sampler.
      if(value instanceof Int32Array)gl.uniform1iv(at,value);
      else [,gl.uniform1fv,gl.uniform2fv,gl.uniform3fv,gl.uniform4fv][value.length].call(gl,at,value);
    }
  }
  // Bloom, tone curve and grade after the composite (post.js), when frame.post asks for them.
  const post=floating?makePost(gl):null;
  // The occlusion programs are built at their first use (or by prepare).
  let occlusionProgram=null,blurProgram=null,occlusionUniforms=null,blurUniforms=null;
  // Target and program of the half-resolution stages, made at their first use (the program also by prepare).
  let half=null,halfProgram=null,halfUniforms=null;
  // Targets of the layer stage (colour, cover, the scene's depth) at its scale, and the program of
  // that depth, made at their first use (the program also by prepare).
  let layer=null,layerProgram=null,layerUniforms=null;
  const layerStage=stages.find(s=>s.mode==='layer')??null;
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
  // Keep the small secondary view resident. Do not resize or discard
  // the main depth, colour and post-processing buffers twice per pass.
  let rear=false,other={targets:null,deep:null,half:null,layer:null,width:0,height:0};
  function resize(w,h){
    width=w;height=h;
    if(!floating)return;
    release();
    if(half){gl.deleteTexture(half.texture);gl.deleteFramebuffer(half.fbo);half=null}
    if(layer){layer.textures.forEach(t=>gl.deleteTexture(t));gl.deleteFramebuffer(layer.fbo);gl.deleteFramebuffer(layer.depthFbo);layer=null}
    if(targets){
      targets.textures.forEach(t=>gl.deleteTexture(t));
      gl.deleteFramebuffer(targets.base);gl.deleteFramebuffer(targets.soft);gl.deleteFramebuffer(targets.nearestFbo);
      gl.deleteTexture(targets.nearest);gl.deleteRenderbuffer(targets.depth);
    }
    const depth=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
    // The stages' colour is half-float: the sky and the lamps may be brighter than white.
    // Their depth target is optional (deepen).
    // The third: r the optical depth of the volume, g that of its veils (smoke, flames) alone.
    const textures=[gl.RGBA16F,gl.RGBA16F,gl.RGBA16F].map(f=>targetTexture(gl,f,w,h));
    const nearest=targetTexture(gl,gl.DEPTH_COMPONENT24,w,h);
    const nearestFbo=framebuffer(gl,[textures[0]]);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,nearest,0);
    targets={depth,textures,nearest,nearestFbo,base:framebuffer(gl,[textures[0]],depth),soft:framebuffer(gl,textures.slice(1,3),depth)};
    if(!rear)post.resize(w,h);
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
  // Draws a half:true stage into its own half-size target and blends that over the frame.
  function drawHalf(stage,groups,draw,target){
    if(!half){
      const hw=Math.max(1,Math.ceil(width/2)),hh=Math.max(1,Math.ceil(height/2)),texture=targetTexture(gl,gl.RGBA16F,hw,hh);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      half={texture,fbo:framebuffer(gl,[texture]),hw,hh};
    }
    buildHalf();
    gl.bindFramebuffer(gl.FRAMEBUFFER,half.fbo);gl.viewport(0,0,half.hw,half.hh);
    gl.clearColor(0,0,0,0);gl.colorMask(true,true,true,true);gl.clear(gl.COLOR_BUFFER_BIT);
    applyMode(stage.mode);
    for(const group of groups)for(const b of group.batches)draw(b,group.pass,false);
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.viewport(0,0,width,height);
    if(deep)gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.NONE]);
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    useProgram(gl,halfProgram);family.release();
    gl.activeTexture(gl.TEXTURE9);gl.bindTexture(gl.TEXTURE_2D,half.texture);gl.uniform1i(halfUniforms.source,9);
    gl.uniform2f(halfUniforms.screen,width,height);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
  }
  function buildLayer(){
    if(!layerProgram){layerProgram=compileProgram(gl,screenVertex,layerDepthPass);layerUniforms=uniformLocations(gl,layerProgram,'stageDepth volumeDepth scale')}
  }
  // The layer stage: the scene's depth at its scale, then its splats (pass 7) into its own target,
  // all sources share the same scene depth and arrive in back-to-front order.
  function drawLayer(stage,groups,draw){
    const scale=stage.half?2:1;
    if(!layer){
      const lw=Math.max(1,Math.ceil(width/scale)),lh=Math.max(1,Math.ceil(height/scale));
      const textures=[gl.RGBA16F,gl.RGBA16F,gl.R16F].map(f=>targetTexture(gl,f,lw,lh));
      for(const t of textures.slice(0,2)){
        gl.bindTexture(gl.TEXTURE_2D,t);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      }
      gl.bindTexture(gl.TEXTURE_2D,null);
      layer={textures,lw,lh,scale,fbo:framebuffer(gl,textures.slice(0,2)),depthFbo:framebuffer(gl,[textures[2]])};
    }
    buildLayer();
    const sceneDepth=()=>{
      gl.activeTexture(gl.TEXTURE0+layerDepthUnit);gl.bindTexture(gl.TEXTURE_2D,null);
      screenPass(layerProgram,layer.depthFbo,layer.lw,layer.lh);
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthMask(false);gl.colorMask(true,true,true,true);
      gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,deep.stage);gl.uniform1i(layerUniforms.stageDepth,3);
      gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,targets.nearest);gl.uniform1i(layerUniforms.volumeDepth,4);
      gl.uniform1i(layerUniforms.scale,layer.scale);
      gl.drawArrays(gl.TRIANGLES,0,3);
      for(const unit of [4,3]){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,null)}
      // The splats read the scene's depth on the unit of layerDepth (splat-shader.js).
      gl.activeTexture(gl.TEXTURE0+layerDepthUnit);gl.bindTexture(gl.TEXTURE_2D,layer.textures[2]);gl.activeTexture(gl.TEXTURE0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,layer.fbo);gl.viewport(0,0,layer.lw,layer.lh);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER,layer.fbo);gl.viewport(0,0,layer.lw,layer.lh);
    gl.clearColor(0,0,0,0);gl.colorMask(true,true,true,true);gl.clear(gl.COLOR_BUFFER_BIT);
    family.release();sceneDepth();
    for(const group of groups)for(const b of group.batches)draw(b,group.pass,false);
    gl.disable(gl.BLEND);family.release();
    gl.activeTexture(gl.TEXTURE0+layerDepthUnit);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
    gl.viewport(0,0,width,height);
  }
  function buildHalf(){
    if(!halfProgram){halfProgram=compileProgram(gl,screenVertex,halfStageBlend);halfUniforms=uniformLocations(gl,halfProgram,'source screen')}
  }
  function screenPass(program,target,w,h){
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.viewport(0,0,w,h);useProgram(gl,program);
  }
  function buildOcclusion(){
    if(occlusionProgram)return;
    occlusionProgram=compileProgram(gl,screenVertex,occlusionPass);
    occlusionUniforms=uniformLocations(gl,occlusionProgram,'stageDepth volumeDepth view');
    blurProgram=compileProgram(gl,screenVertex,occlusionBlur);
    blurUniforms=uniformLocations(gl,blurProgram,'source axis');
  }
  // Ambient occlusion at half resolution, then blurred across and down.
  function occlude(){
    buildOcclusion();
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
    gl.depthMask(mode==='depth'||mode==='surface');
    // A surface (the inland waters) is blended and owns its depth: of the overlapping splats
    // that carry it only the first fills a pixel, and the volume behind it is hidden.
    if(mode==='surface')gl.depthFunc(gl.LESS);
  }

  // A measurement for comparing primitives (frame.census): counts the fragments of the frame
  // just drawn. Every pass of the splats is drawn once more into a counter, each fragment
  // adding one: `all` are the fragments of the footprints (each runs the fragment shader),
  // `kept` those it does not discard. solid is each pixel's coverage by the stages that own
  // depth (so without the sky) and the volume, rows from the bottom. census.only(batch)
  // may restrict the count to some batches.
  function takeCensus(frame){
    const texture=targetTexture(gl,gl.R32F,width,height),fbo=framebuffer(gl,[texture]),data=new Float32Array(width*height*4);
    const read=()=>{gl.readPixels(0,0,width,height,gl.RGBA,gl.FLOAT,data);let n=0;for(let i=0;i<data.length;i+=4)n+=data[i];return n};
    const lists=[];
    for(const stage of stages)for(const group of frame.content[stage.name]??[])if(group.batches.length)lists.push([stage.name,group.batches,group.pass]);
    lists.push(['referenceDepth',frame.volume,passes.referenceDepth],['accumulation',frame.volume,passes.accumulation]);
    const result={width,height,passes:{},solid:new Float32Array(width*height)};
    gl.viewport(0,0,width,height);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    gl.colorMask(true,true,true,true);gl.clearColor(0,0,0,0);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,targets.nearest);gl.activeTexture(gl.TEXTURE0);
    for(const [name,batches,pass] of lists){
      const entry=result.passes[name]??={all:0,kept:0};
      for(const [mode,key] of [[1,'all'],[2,'kept']]){
        gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.clear(gl.COLOR_BUFFER_BIT);
        family.uniform1i('census',mode);
        for(const b of batches)if(!frame.census.only||frame.census.only(b))frame.draw(b,pass,false);
        entry[key]+=read();
      }
    }
    family.uniform1i('census',0);family.release();
    if(deep){
      gl.bindFramebuffer(gl.FRAMEBUFFER,deep.base);gl.readBuffer(gl.COLOR_ATTACHMENT1);
      gl.readPixels(0,0,width,height,gl.RGBA,gl.FLOAT,data);gl.readBuffer(gl.COLOR_ATTACHMENT0);
      for(let i=0;i<result.solid.length;i++)result.solid[i]=Math.min(1,data[4*i+1]);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,targets.soft);gl.readBuffer(gl.COLOR_ATTACHMENT1);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.FLOAT,data);gl.readBuffer(gl.COLOR_ATTACHMENT0);
    for(let i=0;i<result.solid.length;i++)result.solid[i]=1-(1-result.solid[i])*Math.exp(-data[4*i]);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fbo);gl.deleteTexture(texture);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
    return result;
  }

  // frame: {width,height,clear:[r,g,b],content:{stage:[{pass,batches}]},volume:[batch],
  //   draw(batch,pass,counting), now (ms), profile (time every stage), count ([batch] or null),
  //   post:{grade,bloom,exposure,grading,occlusion,focal,camera,atmosphere,
  //     stageShadow (strength), shadowTint ([r,g,b] of full shade without a light model),
  //     shadowLight ({sky,sun}: a light model lights the stages, see the composite),
  //     shadowFade ([density,start] of the haze in front of a shadow without atmosphere)},
  //   sunMap (shadow-map.js, or null),
  //   godrays (see godrays.js render; tint [r,g,b,strength], strength 2 shows the shafts alone) or null,
  //   census ({}: receives .result, see takeCensus) or null}
  function render(frame){
    if(rear!==!!frame.rear){
      const current={targets,deep,half,layer,width,height};
      ({targets,deep,half,layer,width,height}=other);
      other=current;rear=!!frame.rear;
    }
    const {content,volume,draw,now}=frame;
    for(const name of Object.keys(content))if(!stageNames.has(name))throw Error(`Unbekannter Durchgang: ${name}`);
    if(frame.width!==width||frame.height!==height||(!targets&&floating))resize(frame.width,frame.height);
    const look=frame.post??{};
    focalLength=look.focal??1;
    const air=floating&&look.atmosphere&&look.camera?look.atmosphere:null;
    const occluding=floating&&(look.occlusion??0)>.5,stageShadow=floating&&frame.sunMap&&look.camera?(look.stageShadow??0):0;
    // The stages' depth target exists only while a pass reads it.
    const shafted=!!(shafts&&frame.godrays);
    const layerGroups=floating&&layerStage?content[layerStage.name]:null,layered=!!layerGroups?.some(g=>g.batches.length);
    const foreground=floating&&frame.foreground?.length;
    const deepFrame=occluding||stageShadow>0||!!air||shafted||layered||!!foreground;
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

    const stageTarget=floating?(deepFrame?deep.base:targets.base):null;
    gl.bindFramebuffer(gl.FRAMEBUFFER,stageTarget);
    gl.clearColor(...frame.clear,1);
    gl.colorMask(true,true,true,true);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    // The last stage of the previous frame may have switched the depth target off; clear it as well.
    if(deepFrame){gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);gl.clearBufferfv(gl.COLOR,1,[0,0,0,0])}
    for(const stage of stages){
      const groups=content[stage.name];
      if(!groups?.some(g=>g.batches.length))continue;
      // A layer comes after the volume (below); without float buffers there is none.
      if(stage.mode==='layer')continue;
      phase(stage.name);passNames.push(stage.name);
      if(stage.half&&floating){drawHalf(stage,groups,draw,stageTarget);continue}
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
      if(layered){phase(layerStage.name);passNames.push(layerStage.name);drawLayer(layerStage,layerGroups,draw)}
      if(occluding){phase('occlusion');passNames.push('occlusion');occlude()}
      const light=shafted?(phase('godrays'),passNames.push('godrays'),shafts.render({stageDepth:deep.stage,volumeDepth:targets.nearest,
        opticalDepth:targets.textures[2],width,height},frame.godrays)):null;
      phase('composite');passNames.push('composite');
      const finished=look.grade>0||look.bloom>0;
      gl.bindFramebuffer(gl.FRAMEBUFFER,finished?post.framebuffer:null);useProgram(gl,compositeProgram);
      for(const [i,name] of ['base','accumulation','opticalDepth'].entries()){
        gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,targets.textures[i]);gl.uniform1i(samplers[name],i);
      }
      // Without the optional targets their samplers read a target that is never sampled then.
      gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,deepFrame?deep.stage:targets.textures[2]);gl.uniform1i(samplers.stageDepth,3);
      gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,targets.nearest);gl.uniform1i(samplers.volumeDepth,4);
      gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D,occluding?deep.occlusion[0]:targets.textures[2]);gl.uniform1i(samplers.occlusionMap,8);
      gl.uniform4f(samplers.post,0,occluding?look.occlusion:0,focalLength,air?1:0);gl.uniform2f(samplers.screen,width,height);
      if(look.camera){
        const cam=look.camera;
        gl.uniform3fv(samplers.cameraEye,cam.eye);gl.uniform3fv(samplers.cameraRight,cam.right);
        gl.uniform3fv(samplers.cameraUp,cam.up);gl.uniform3fv(samplers.cameraForward,cam.forward);
      }
      if(air)setAir(air);
      gl.uniform2f(samplers.layerOn,layered?1:0,layered?layer.scale:1);
      gl.uniform1i(samplers.layerColour,layerUnits[0]);gl.uniform1i(samplers.layerCover,layerUnits[1]);gl.uniform1i(samplers.layerScene,layerUnits[2]);
      for(let i=0;i<3;i++){gl.activeTexture(gl.TEXTURE0+layerUnits[i]);gl.bindTexture(gl.TEXTURE_2D,layered?layer.textures[i]:null)}
      if(stageShadow>0){
        // The aerial perspective hazes a shadow by itself; without it the haze in front is faded here.
        const lit=look.shadowLight,fade=air?[0,0]:look.shadowFade??[0,0];
        gl.uniform4f(samplers.stageShadowing,stageShadow,lit?1:0,...fade);
        gl.uniform3fv(samplers.shadowTint,look.shadowTint??[.5,.55,.63]);
        if(lit){gl.uniform3fv(samplers.shadowSky,lit.sky);gl.uniform3fv(samplers.shadowSun,lit.sun)}
        frame.sunMap.writeTo({axes:samplers['sunMapAxes[0]'],scales:samplers['sunMapScale[0]'],map0:samplers.sunMap0,map1:samplers.sunMap1});
      }else gl.uniform4f(samplers.stageShadowing,0,0,0,0);
      if(shafts){
        // Units 9 and 10: 5-7 hold the sun's light maps and the terrain horizon, 8 the occlusion.
        gl.activeTexture(gl.TEXTURE9);gl.bindTexture(gl.TEXTURE_2D,light?.light??null);gl.uniform1i(samplers.godrayLight,9);
        gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D,light?.depth??null);gl.uniform1i(samplers.godrayDepth,10);
        gl.uniform4fv(samplers.godrayTint,light?frame.godrays.tint:[0,0,0,0]);gl.uniform1f(samplers.godrayShade,frame.godrays?.shade??0);
        gl.uniform1f(samplers.godraySky,frame.godrays?.sky??1);gl.uniform1f(samplers.godrayReach,frame.godrays?.reach?.[0]??520);
      }
      gl.drawArrays(gl.TRIANGLES,0,3);
      // Near translucent puffs attenuate the completed scene, including the
      // sky. Reuse the layer shader at full resolution and both depth maps.
      if(foreground){
        phase('foreground');passNames.push('foreground');
        gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,targets.nearest);
        gl.activeTexture(gl.TEXTURE0+layerDepthUnit);gl.bindTexture(gl.TEXTURE_2D,deep.stage);
        gl.activeTexture(gl.TEXTURE0);
        gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        family.uniform1i('foregroundLayer',1);
        for(const b of frame.foreground)draw(b,splatPasses.layer,false);
        family.uniform1i('foregroundLayer',0);
        family.release();gl.disable(gl.BLEND);
      }
      if(finished){phase('post');passNames.push('post');post.finish(look)}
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
    if(floating&&frame.census)frame.census.result=takeCensus(frame);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if(shafts){gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE9);gl.bindTexture(gl.TEXTURE_2D,null)}
    if(floating){
      for(const unit of layerUnits){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,null)}
      gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D,null);
      gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,null);
    }
    gl.activeTexture(gl.TEXTURE0);
  }
  // passNames: the passes of the last frame, in order (stages without content are left out).
  // Builds now the programs otherwise made at their first use: the occlusion, the blend of the
  // half-resolution stages and further marches of the light shafts (marches: [{steps,taps}]),
  // so that they compile while the game loads (gl.js compiles without waiting).
  function prepare({marches=[]}={}){
    if(!floating)return;
    buildOcclusion();
    if(stages.some(s=>s.half&&s.mode!=='layer'))buildHalf();
    if(layerStage)buildLayer();
    for(const m of marches)shafts?.prepare(m.steps,m.taps);
  }
  return {floating,timer:!!timer,render,readProfile,prepare,stats,passNames,get deep(){return !!deep},godrays:shafts};
}
