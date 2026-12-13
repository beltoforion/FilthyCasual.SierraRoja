// Terrain displacement and the state used by spray, floating objects and clouds.
import {tsunamiGrid} from './tsunami-flow.js';

const {nx,ny,dx,x0,y0}=tsunamiGrid;
export const bedUnit=22;
const atlasWidth=1536,atlasHeight=1792;
const side=dx+1,columns=Math.floor(atlasWidth/side);
export const bedDeclarations=`
uniform highp sampler2D bedChange;
uniform bool bedMoved;
uniform float waterPhase;
// Red holds sediment. Green/blue are consecutive marine levels, alpha
// is the liquid water in the local air column.
vec4 bedPatch(vec2 uv){return texelFetch(bedChange,ivec2(uv)+ivec2(${nx},0),0);}
float bedOffset(vec2 uv,vec4 patchInfo){
  vec2 atlas=vec2(${atlasWidth}.,${atlasHeight}.);
  float dz=textureLod(bedChange,(uv+.5)/atlas,0.).r;
  if(patchInfo.y>0.)dz+=textureLod(bedChange,(patchInfo.xy+fract(uv)*${dx}.+.5)/atlas,0.).r;
  return dz;
}
vec4 waterField(vec2 p){
  if(!bedMoved)return vec4(0.);
  vec2 uv=(p-vec2(${x0}.,${y0}.))/${dx}.;
  if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(${nx-1}.,${ny-1}.))))return vec4(0.);
  return textureLod(bedChange,(uv+.5)/vec2(${atlasWidth}.,${atlasHeight}.),0.);
}
float seaStage(vec2 p){
  vec4 h=waterField(p);
  return mix(h.g,h.b,waterPhase);
}
`;
export const moveBed=`
  if(bedMoved&&s.w!=2.&&(batchKind<=0||batchKind==3||batchKind==4||batchKind==5||batchKind==7||batchKind==8)&&!noGround(int(surface.a))){
    bool rooted=batchKind==3||batchKind==5||batchKind==8;
    vec2 uv=((rooted?origin.xy:p.xy)-vec2(${x0}.,${y0}.))/${dx}.;
    if(all(greaterThanEqual(uv,vec2(0)))&&all(lessThan(uv,vec2(${nx-1}.,${ny-1}.)))){
      vec4 patchInfo=bedPatch(uv);float dz=bedOffset(uv,patchInfo);
      if(batchKind==4&&surface.a==float(M_grass)&&p.z+dz<patchInfo.w)
        p.w*=1.-smoothstep(45.,280.,patchInfo.z);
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
  const pages=new Map(),data=new Float32Array(side*side*4);
  splats.uniform1i('bedChange',bedUnit);
  return {
    bind(){
      splats.uniform1i('bedMoved',wave?.change?1:0);
      if(!wave?.change)return;
      splats.uniform1f('waterPhase',wave.mix);
      gl.activeTexture(gl.TEXTURE0+bedUnit);
      if(!bed){
        bed=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,bed);
        gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,atlasWidth,atlasHeight);
        packed=new Float32Array(nx*ny*4);info=packed.slice();
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      }
      gl.bindTexture(gl.TEXTURE_2D,bed);
      const earth=wave.earth;
      let changed=false;
      if(cycle!==wave.cycle){
        cycle=wave.cycle;pages.clear();info.fill(0);changed=true;
        if(earth)for(const k of earth.tiles.keys())earth.dirty.add(k);
      }
      if(earth?.dirty.size){
        for(const k of earth.dirty){
          if(!pages.has(k))pages.set(k,pages.size);
          const n=pages.get(k),x=n%columns*side,y=ny+Math.floor(n/columns)*side;
          if(y+side>atlasHeight)throw Error('Terrain atlas full');
          info[k*4]=x;info[k*4+1]=y;
          const tile=earth.tiles.get(k);
          for(let a=0;a<side*side;a++)data[4*a]=tile[2*a];
          gl.texSubImage2D(gl.TEXTURE_2D,0,x,y,side,side,gl.RGBA,gl.FLOAT,data);
        }
        earth.dirty.clear();changed=true;
      }
      if(cycle&&airVersion!==wave.airVersion){
        for(let k=0;k<nx*ny;k++){
          info[k*4+2]=cycle.wetTime[k];info[k*4+3]=wave.water[k*4];
        }
        changed=true;
      }
      if(changed)gl.texSubImage2D(gl.TEXTURE_2D,0,nx,0,nx,ny,gl.RGBA,gl.FLOAT,info);
      if(wave.version!==version||airVersion!==wave.airVersion){
        for(let k=0;k<nx*ny;k++){
          const at=4*k;
          packed[at]=wave.change[k];
          if(wave.marine?.[k]){
            packed[at+1]=wave.last[at];
            packed[at+2]=wave.water[at];
          }else packed[at+1]=packed[at+2]=0;
          if(airVersion!==wave.airVersion)packed[at+3]=wave.cycle?.air.cover(k)??0;
        }
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,nx,ny,gl.RGBA,gl.FLOAT,packed);
        version=wave.version;airVersion=wave.airVersion;
      }
    }
  };
}
