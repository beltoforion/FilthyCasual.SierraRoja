// Terrain shadows everywhere: hills, mesas' talus, dunes and mountains shade
// the land behind them when the sun is low.
//
// One small pass walks from every texel of a square around the ground lattice
// towards the sun through the lattice heights (the 12 m grid that is already
// in GPU memory) and keeps the height a point there must reach to see the sun
// (r, relative to a base height) and the distance to the ridge that decides it
// (g, for the width of the penumbra). It runs only when the lattice moves on
// (every 96 m) or the sun changes, so its cost per frame is nil. Any splat,
// on the ground or above it, then needs one filtered lookup.
import {compileProgram,useProgram,uniformLocations} from './engine/gl.js';
import {groundLattice} from './world.js';

export const terrainShadowUnit=7;
const size=512;

// Receiver side for the splat shader: 0 lit, 1 in the terrain's shadow.
export const terrainShadowGLSL=`
uniform highp sampler2D terrainHorizon;
// x0, y0 of the square, its side in metres; w on (0/1).
uniform vec4 terrainHorizonArea;
uniform float terrainHorizonBase;
float terrainShade(vec3 world){
  if(terrainHorizonArea.w<.5)return 0.;
  vec2 uv=(world.xy-terrainHorizonArea.xy)/terrainHorizonArea.z;
  float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
  if(edge<=0.)return 0.;
  vec2 horizon=textureLod(terrainHorizon,uv,0.).rg;
  float above=horizon.r+terrainHorizonBase-world.z;
  return smoothstep(.35,1.5+.012*horizon.g,above)*smoothstep(0.,.04,edge);
}`;

const vertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2DArray cloud;
uniform int cloudRows;
// xy world place of lattice cell (0,0) (unused, for inspection); z metres per texel; w base height.
uniform vec4 frame;
uniform vec3 sun;
out vec4 result;
const int side=${groundLattice.side};
const float spacing=${groundLattice.step.toFixed(1)};
float cellHeight(ivec2 c){
  c=clamp(c,ivec2(0),ivec2(side-1));
  int i=c.x+side*c.y,row=i/512;
  return texelFetch(cloud,ivec3(4*(i%512),row%cloudRows,row/cloudRows),0).z;
}
float heightAt(vec2 grid){
  ivec2 c=ivec2(floor(grid));vec2 f=grid-vec2(c);
  return mix(mix(cellHeight(c),cellHeight(c+ivec2(1,0)),f.x),mix(cellHeight(c+ivec2(0,1)),cellHeight(c+ivec2(1)),f.x),f.y);
}
void main(){
  vec2 grid=(gl_FragCoord.xy*frame.z)/spacing;
  float flat2=max(.0001,length(sun.xy));
  vec2 dir=sun.xy/flat2/spacing;
  float rise=sun.z/flat2,need=-9000.,ridge=0.,t=3.;
  for(int i=0;i<80;i++){
    vec2 at=grid+dir*t;
    if(any(lessThan(at,vec2(0)))||any(greaterThan(at,vec2(side-1))))break;
    float h=heightAt(at)-t*rise;
    if(h>need){need=h;ridge=t;}
    t+=max(2.,t*.07);
  }
  result=vec4(need-frame.w,ridge,0.,1.);
}`;

export function makeTerrainShadow(gl,store){
  const program=compileProgram(gl,vertex,fragment);
  const u=uniformLocations(gl,program,'cloud cloudRows frame sun');
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RG16F,size,size);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const fbo=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  const vao=gl.createVertexArray();
  let key='',area=[0,0,1,0],base=0,passes=0,shown=false;
  return {
    // cx, cy: centre of the resident ground lattice; sun: unit vector to the sun; eyeZ for the base.
    // Recomputes the horizon when either changed. Returns whether it ran.
    update(cx,cy,sun,eyeZ){
      const next=[cx,cy,...sun.map(v=>v.toFixed(4))].join();
      if(next===key)return false;
      key=next;passes++;
      const half=groundLattice.side/2*groundLattice.step,x0=cx-half,y0=cy-half,span=groundLattice.side*groundLattice.step;
      base=Math.round(eyeZ/25)*25;area=[x0,y0,span,1];
      gl.activeTexture(gl.TEXTURE0+terrainShadowUnit);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,size,size);
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.colorMask(true,true,true,true);
      useProgram(gl,program);gl.bindVertexArray(vao);
      store.bind();gl.uniform1i(u.cloud,0);gl.uniform1i(u.cloudRows,store.height);
      // The square starts at lattice cell (0,0); texel centres sit half a texel inside.
      gl.uniform4f(u.frame,x0,y0,span/size,base);
      gl.uniform3f(u.sun,...sun);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE0+terrainShadowUnit);gl.bindTexture(gl.TEXTURE_2D,texture);gl.activeTexture(gl.TEXTURE0);
      return true;
    },
    // Uniforms of the receivers; on=false hides the terrain shadow.
    uniforms(shader,on){
      shown=!!(on&&key);
      shader.uniform1i('terrainHorizon',terrainShadowUnit);
      shader.uniform4f('terrainHorizonArea',area[0],area[1],area[2],on&&key?1:0);
      shader.uniform1f('terrainHorizonBase',base);
    },
    // The same values for a program outside the splat family; locations by name.
    writeTo(locations){
      gl.activeTexture(gl.TEXTURE0+terrainShadowUnit);gl.bindTexture(gl.TEXTURE_2D,texture);gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(locations.terrainHorizon,terrainShadowUnit);
      gl.uniform4f(locations.terrainHorizonArea,area[0],area[1],area[2],shown?1:0);
      gl.uniform1f(locations.terrainHorizonBase,base);
    },
    get passes(){return passes},
  };
}
