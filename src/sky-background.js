import {compileProgram,useProgram,uniformLocations} from './engine/gl.js';
import {skyDomeShader} from './lighting.js';

// An infinite background with no sampling lattice. The sun, stars and
// cloud layers still draw over it, in the same directions as before.
const vertex=`#version 300 es
uniform vec3 forwardDir,rightDir,upDir;
uniform vec2 extent;
out vec3 ray;
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
  ray=forwardDir+rightDir*p.x*extent.x+upDir*p.y*extent.y;
  gl_Position=vec4(p,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 ray;
uniform vec3 sunDirection;
layout(location=0) out vec4 pixel;
layout(location=1) out vec4 thickness;
${skyDomeShader}
void main(){
  vec3 colour=skyDome(normalize(ray),normalize(sunDirection),1.);
  // Sub-LSB dither prevents colour steps in the display's blue gradient.
  float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  pixel=vec4(colour+(noise-.5)/255.,1.);
  thickness=vec4(0);
}`;

export function makeSkyBackground(gl){
  const program=compileProgram(gl,vertex,fragment,'Sky background');
  const u=uniformLocations(gl,program,'forwardDir rightDir upDir extent sunDirection skyZenith skyHorizon skyGlow skyAnti skyHalo');
  return (cam,hf,vf,lit)=>{
    useProgram(gl,program);
    gl.uniform3fv(u.forwardDir,cam.forward);gl.uniform3fv(u.rightDir,cam.right);gl.uniform3fv(u.upDir,cam.up);
    gl.uniform2f(u.extent,hf,vf);
    gl.uniform3fv(u.sunDirection,lit.sun);gl.uniform3fv(u.skyZenith,lit.zenith);gl.uniform3fv(u.skyHorizon,lit.horizon);
    gl.uniform4fv(u.skyGlow,lit.glow);gl.uniform4fv(u.skyAnti,lit.anti);gl.uniform4fv(u.skyHalo,lit.halo);
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
}
