// One repeating, single-channel brightness map per box finish. Each texel stores
// a multiplier around 128. Mipmaps average small details back to their base tone.
import {random} from '../cloud.js';
import {SURFACE} from './house-shader.js';

const side=128,span=2.08,unit=31,layers=Object.keys(SURFACE).length;
const fract=x=>x-Math.floor(x);
const wave=x=>Math.cos(2*Math.PI*x);
const line=(x,width)=>Math.max(0,1-Math.abs(fract(x+.5)-.5)/width);

// Wrap the lattice on both axes to keep the surface continuous at the seams.
function mottling(rand,n){
  const grid=Array.from({length:n*n},()=>rand(-1,1));
  const at=(x,y)=>grid[x%n+n*(y%n)];
  return (u,v)=>{
    const x=Math.floor(u*n),y=Math.floor(v*n),fx=u*n-x,fy=v*n-y;
    return (at(x,y)*(1-fx)+at(x+1,y)*fx)*(1-fy)+(at(x,y+1)*(1-fx)+at(x+1,y+1)*fx)*fy;
  };
}

export function surfaceMaps(){
  const rand=random(719),data=new Uint8Array(side*side*layers);
  // A repeat spans eight pantiles (26 cm each), aligned with their modelled ends.
  const tileTone=Array.from({length:48},()=>rand(-.09,.09));
  const broad=mottling(rand,6),fine=mottling(rand,31);
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const u=(x+.5)/side,v=(y+.5)/side,i=y*side+x;
    const grain=rand(-1,1),patch=broad(u,v),chips=fine(u,v);
    const set=(material,value)=>data[(material*16-1)*side*side+i]=Math.min(255,Math.round(128*value));
    set(SURFACE.plaster,1+.062*patch+.075*chips+.095*grain);
    const pan=8*u,row=6*v;
    set(SURFACE.tiles,.99+tileTone[Math.floor(pan)+8*Math.floor(row)]+.055*grain
      -.19*wave(pan-.12)+.13*line(pan-.5,.2)-.34*line(row,.13)+.09*line(row-.14,.13));
    set(SURFACE.stone,1.025+.09*patch+.08*chips+.19*grain-.24*Math.max(line(v*6,.06),line(u*3+.5*Math.floor(v*6),.04)));
    set(SURFACE.planks,1.04+.08*grain+.08*wave(34*v+.26*wave(2*u+v))-.36*line(v*10,.13));
    set(SURFACE.flags,1.04+.05*chips+.16*grain-.36*Math.max(line(u*4,.055),line(v*4,.055)));
    set(SURFACE.louvre,1.08+.055*grain+.29*wave(v*26)-.38*line(v*26-.4,.22));
    set(SURFACE.cloth,1+.05*grain+.07*wave(u*14+wave(v)*.15));
  }
  return data;
}

export function bindSurfaces(gl,splats){
  const target=gl.TEXTURE_2D_ARRAY;
  gl.activeTexture(gl.TEXTURE0+unit);
  gl.bindTexture(target,gl.createTexture());
  gl.texImage3D(target,0,gl.R8,side,side,layers,0,gl.RED,gl.UNSIGNED_BYTE,surfaceMaps());
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(target);
  gl.activeTexture(gl.TEXTURE0);
  splats.uniform1i('surfaceMaps',unit);
}

// Only the static and instanced scenery programs draw these materials.
// Negative shape codes index the maps. The three face values select the UV plane.
export const surfaceLight=`
  if(box&&surfaceType==M_plain&&surface.a>0.&&surface.a<=${layers/16}){
    shapeExtent.w=-surface.a*16.;
    shapeFrame.xyz=vec3(0,1,2);
    pigment.rgb/=1.+.17*pigment.rgb*pigment.rgb;
  }
  if(box&&(surfaceType==M_officeGlass||surfaceType==M_windowGlass)){
    vec3 n=boxFacing;
    float height=reflect(view,n).z;
    float sky=smoothstep(-.17,.16,height);
    vec3 env=mix(skyHorizon*vec3(.20,.22,.21),mix(skyHorizon,skyZenith,clamp(height*1.7,0.,1.)),sky);
    float grazing=1.-abs(dot(view,n));
    float reflectance=.19+.21*sky+.46*grazing*grazing*grazing;
    float pane=detailHash(detailSeed);
    vec3 body=pigment.rgb*(.76+.16*pane);
    float intact=1.-max(impactRuin,impactFall);
    // Tint and spandrel occupy the upper four bits. The two low bits
    // carry the lamp tone without replacing the pane's material at dusk.
    int tone=int(fract(surface.a)*64.)&3;
    if(tone>0)body=mix(body,houseTone(tone)*(.6+.25*pane),houseDusk()*intact);
    vec3 glass=mix(body,env,reflectance);
    if(fract(surface.a)>=.5)glass*=.64;
    pigment.rgb=mix(pigment.rgb,glass,intact);
    shapeExtent.w=5.;
    shapeFrame.xyz=vec3(pane);
  }`;

export const surfaceTint=`
      if(shapeExtent.w<0.){
        vec2 uv=faceValue>1.5?shapeHit.xy:vec2(faceValue>.5?shapeHit.x:shapeHit.y,shapeHit.z);
        float pixel=max(depth/focal,length(depthSlope));
        float lod=log2(max(1.,pixel*${side}./${span}));
        float grain=textureLod(surfaceMaps,vec3(uv/${span},-shapeExtent.w-1.),lod).r;
        tint*=grain*(255./128.);
      }else if(shapeExtent.w==5.){
        vec2 border=shapeExtent.xz-abs(shapeHit.xz);
        float rim=min(border.x,border.y);
        float px=depth/focal;
        float blind=shapeHit.z-shapeExtent.z*(.25+1.6*faceValue);
        float shade=1.-.19*smoothstep(-px,px,blind);
        tint*=shade*(.73+.27*smoothstep(.01,.08+px,rim))*(.9+.15*smoothstep(0.,1.5,shapeHit.z+shapeExtent.z));
      }`;
