// Terrain displacement and the state used by spray and floating objects.
import {tsunamiGrid} from './tsunami-flow.js';
import {airTileSide,rainStrength,snowCoverage} from './water-air.js';

const {nx,ny,dx,x0,y0}=tsunamiGrid;
export const bedUnit=22;
// Side-by-side terrain and bank fields at the full grid resolution.
const atlasWidth=2*nx,airWidth=Math.ceil(nx/airTileSide),airHeight=Math.ceil(ny/airTileSide);
// The solver assigns each terrain cell to one air column. Include nearby
// columns for the particle batch, then check each drop at its actual point.
export function rainNear(air,x,y,radius=0){
  if(!air||x+radius<x0||y+radius<y0||x-radius>=x0+(nx-1)*dx||y-radius>=y0+(ny-1)*dx)return 0;
  const tile=d=>Math.floor(Math.round(d/dx)/airTileSide);
  const right=Math.min(airWidth-1,tile(x-x0+radius)),top=Math.min(airHeight-1,tile(y-y0+radius));
  let rate=0;
  for(let j=Math.max(0,tile(y-y0-radius));j<=top;j++)
    for(let i=Math.max(0,tile(x-x0-radius));i<=right;i++)rate=Math.max(rate,air.rainRate[i+j*airWidth]);
  return rainStrength(rate);
}
export const bedDeclarations=`
uniform highp sampler2D bedChange;
uniform bool bedMoved;
uniform float waterPhase;
// Red holds sediment. Green/blue are consecutive marine levels, alpha
// holds local snow.
vec2 bankState(vec2 uv){return texelFetch(bedChange,ivec2(uv)+ivec2(${nx},0),0).ba;}
vec4 bedSurface(vec2 uv){return textureLod(bedChange,(uv+.5)/vec2(${atlasWidth}.,${ny}.),0.);}
// Relative root height, in decimetres. A dry cell has no water stage.
float bankHeight(vec2 p,float z,float initial){
  if(!bedMoved)return initial;
  vec2 uv=(p-vec2(${x0}.,${y0}.))/${dx}.;
  if(any(lessThan(uv,vec2(0)))||any(greaterThanEqual(uv,vec2(${nx-1}.,${ny-1}.))))return initial;
  float level=bankState(uv+.5).y;
  return level< -50000.?80.:10.*(z+bedSurface(uv).r-level);
}
vec4 waterField(vec2 p){
  if(!bedMoved)return vec4(0.);
  vec2 uv=(p-vec2(${x0}.,${y0}.))/${dx}.;
  if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(${nx-1}.,${ny-1}.))))return vec4(0.);
  return bedSurface(uv);
}
float seaStage(vec2 p){
  vec4 h=waterField(p);
  return mix(h.g,h.b,waterPhase);
}
`;
export const moveBed=`
  float localSnow=snow.x;
  if(bedMoved&&s.w!=2.&&(batchKind<=0||batchKind==3||batchKind==4||batchKind==5||batchKind==7||batchKind==8||batchKind==9)&&!noGround(int(surface.a))){
    bool rooted=batchKind==3||batchKind==5||batchKind==8;
    vec2 uv=((rooted?origin.xy:p.xy)-vec2(${x0}.,${y0}.))/${dx}.;
    if(all(greaterThanEqual(uv,vec2(0)))&&all(lessThan(uv,vec2(${nx-1}.,${ny-1}.)))){
      vec4 land=bedSurface(uv);
      float dz=land.r;localSnow=land.a;
      if(batchKind==4&&surface.a==float(M_grass)){
        vec2 bank=bankState(uv);
        if(p.z+dz<bank.y)p.w*=1.-smoothstep(45.,280.,bank.x);
      }
      if(rooted)origin.z+=dz;
      else p.z+=dz;
      if(s.w==3.){
        impactPlane.x+=dz;
        color=mix(color,vec3(.39,.30,.21),smoothstep(.015,.3,dz)*.68);
        color*=1.-.32*smoothstep(.03,.6,-dz);
      }
    }
  }`;

export function makeFloodFeed(gl,splats,wave){
  let bed,packed,info,version=-1,airVersion=-1,cycle;
  splats.uniform1i('bedChange',bedUnit);
  return {
    bind(){
      splats.uniform1i('bedMoved',wave?.change?1:0);
      if(!wave?.change)return;
      splats.uniform1f('waterPhase',wave.mix);
      gl.activeTexture(gl.TEXTURE0+bedUnit);
      if(!bed){
        bed=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,bed);
        gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,atlasWidth,ny);
        packed=new Float32Array(nx*ny*4);info=packed.slice();
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      }
      gl.bindTexture(gl.TEXTURE_2D,bed);
      if(cycle!==wave.cycle){
        cycle=wave.cycle;airVersion=-1;info.fill(0);
      }
      if(airVersion!==wave.airVersion){
        if(cycle){
          const {wetTime}=cycle;
          for(let k=0;k<nx*ny;k++){
            info[k*4+2]=wetTime[k];
            info[k*4+3]=wave.water[k*4+1]>.025||wave.reserve[k]>.025?wave.water[k*4]:-60000;
          }
        }
        gl.texSubImage2D(gl.TEXTURE_2D,0,nx,0,nx,ny,gl.RGBA,gl.FLOAT,info);
      }
      if(wave.version!==version||airVersion!==wave.airVersion){
        for(let k=0;k<nx*ny;k++){
          const at=4*k;
          packed[at]=wave.change[k];
          if(wave.marine?.[k]){
            packed[at+1]=wave.last[at];
            packed[at+2]=wave.water[at];
          }else packed[at+1]=packed[at+2]=0;
          if(airVersion!==wave.airVersion)packed[at+3]=cycle?.snowPresent?snowCoverage(cycle.snow[k]):0;
          else if(wave.active&&!cycle.snow[k])packed[at+3]=0;
        }
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,nx,ny,gl.RGBA,gl.FLOAT,packed);
        version=wave.version;airVersion=wave.airVersion;
      }
    }
  };
}
