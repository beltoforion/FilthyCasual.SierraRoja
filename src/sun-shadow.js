// The sun's shadow for a full-screen pass of its own (light shafts, fog), apart
// from the splat shader: the light maps of the splats (engine/shadow-map.js)
// and the terrain's horizon (terrain-shadow.js) behind one function.
//
//   import {sunShadowGLSL,bindSunShadow} from './sun-shadow.js';
//   fragment source: `${sunShadowGLSL}` ... float lit=sunVisibility(worldPoint);
//   each frame, after gl.useProgram(program): bindSunShadow(gl,program);
//
// sunVisibility is 1 in sunlight and 0 in full shadow. It is 1 everywhere at
// night, in storms and snowfall and with both shadow switches off. The maps
// cover about 120 m (sharp) and 500 m (soft) around the camera, the terrain
// horizon the resident ground lattice (about 1.5 km); outside them it is 1.
// bindSunShadow occupies texture units 5, 6 and 7: the calling pass must not
// use them for anything else. Call it after the renderer drew the frame.
import {sunMapGLSL,sunMapUnits} from './engine/shadow-map.js';
import {terrainShadowGLSL} from './terrain-shadow.js';

export const sunShadowGLSL=`${sunMapGLSL}${terrainShadowGLSL}
// 1 lit, 0 in full shadow.
float sunVisibility(vec3 world){
  return sunMapVisibility(world,0.,0.)*(1.-terrainShade(world));
}`;

// The renderer registers its live shadow sources here (render.js).
let source=null;
export function connectSunShadow(sunMap,terrainShadow){source={sunMap,terrainShadow}}

const names=['sunMap0','sunMap1','sunMapAxes[0]','sunMapScale[0]','terrainHorizon','terrainHorizonArea','terrainHorizonBase'];
const located=new WeakMap();
// Binds the maps and sets the uniforms of sunShadowGLSL on the current program.
export function bindSunShadow(gl,program){
  let at=located.get(program);
  if(!at){at=Object.fromEntries(names.map(n=>[n,gl.getUniformLocation(program,n)]));located.set(program,at)}
  if(!source){
    // No renderer with shadows: everything lit.
    gl.uniform4fv(at['sunMapScale[0]'],new Float32Array(8));
    gl.uniform4f(at.terrainHorizonArea,0,0,1,0);
    return;
  }
  const {sunMap,terrainShadow}=source;
  sunMap.textures().forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+sunMapUnits[i]);gl.bindTexture(gl.TEXTURE_2D,t)});
  gl.activeTexture(gl.TEXTURE0);
  sunMap.writeTo({axes:at['sunMapAxes[0]'],scales:at['sunMapScale[0]'],map0:at.sunMap0,map1:at.sunMap1});
  if(terrainShadow)terrainShadow.writeTo(at);
  else gl.uniform4f(at.terrainHorizonArea,0,0,1,0);
}
