// Terrain displacement and the state used by spray, floating objects and clouds.
import {tsunamiGrid} from './tsunami-flow.js';
import {pavingOffset} from './road-works.js';
import {airTileSide,rainStrength,snowCoverage} from './water-air.js';

const {nx,ny,dx,x0,y0}=tsunamiGrid;
export const bedUnit=22;
const atlasWidth=1536,atlasHeight=1792;
const side=dx+1,columns=Math.floor(atlasWidth/side);
const airWidth=Math.ceil(nx/airTileSide),airHeight=Math.ceil(ny/airTileSide);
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
// holds local snow. Rain and condensate share the air-column atlas.
vec4 bedPatch(vec2 uv){return texelFetch(bedChange,ivec2(uv)+ivec2(${nx},0),0);}
vec3 roadWork(vec2 uv,vec4 patchInfo){
  if(patchInfo.y<=0.)return vec3(0.);
  return textureLod(bedChange,(patchInfo.xy+fract(uv)*${dx}.+.5)/vec2(${atlasWidth}.,${atlasHeight}.),0.).gba;
}
vec3 bedSurface(vec2 uv,vec4 patchInfo){
  vec2 atlas=vec2(${atlasWidth}.,${atlasHeight}.);
  vec2 field=textureLod(bedChange,(uv+.5)/atlas,0.).ra;
  float dz=field.x;
  if(patchInfo.y>0.)dz+=textureLod(bedChange,(patchInfo.xy+fract(uv)*${dx}.+.5)/atlas,0.).r;
  return vec3(dz,field);
}
float bedSample(vec2 uv){
  uv=clamp(uv,vec2(0),vec2(${nx-1}.,${ny-1}.));
  return bedSurface(uv,bedPatch(uv)).x;
}
// Relative root height, in decimetres. A dry cell has no water stage.
float bankHeight(vec2 p,float z,float initial){
  if(!bedMoved)return initial;
  vec2 uv=(p-vec2(${x0}.,${y0}.))/${dx}.;
  if(any(lessThan(uv,vec2(0)))||any(greaterThanEqual(uv,vec2(${nx-1}.,${ny-1}.))))return initial;
  float level=bedPatch(uv+.5).w;
  return level< -50000.?80.:10.*(z+bedSample(uv)-level);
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
vec2 airColumn(vec2 p){
  if(!bedMoved)return vec2(0.);
  vec2 uv=(p-vec2(${x0}.,${y0}.))/${dx}.;
  if(any(lessThan(uv,vec2(0)))||any(greaterThanEqual(uv,vec2(${nx-1}.,${ny-1}.))))return vec2(0.);
  ivec2 tile=ivec2(floor(uv+.5))/${airTileSide};
  return texelFetch(bedChange,tile+ivec2(${2*nx},0),0).rg;
}
float fallingRain(vec2 p){return airColumn(p).r;}
`;
export const moveBed=`
  float localSnow=snow.x;
  if(bedMoved&&s.w!=2.&&(batchKind<=0||batchKind==3||batchKind==4||batchKind==5||batchKind==7||batchKind==8||batchKind==9)&&!noGround(int(surface.a))){
    bool rooted=batchKind==3||batchKind==5||batchKind==8;
    vec2 uv=((rooted?origin.xy:p.xy)-vec2(${x0}.,${y0}.))/${dx}.;
    if(all(greaterThanEqual(uv,vec2(0)))&&all(lessThan(uv,vec2(${nx-1}.,${ny-1}.)))){
      vec4 patchInfo=bedPatch(uv);
      vec3 land=bedSurface(uv,patchInfo);float dz=land.x;localSnow=land.z;
      bool oldRoad=batchKind==0&&(surface.a==float(M_asphalt)||surface.a==float(M_ground)
          ||surface.a==float(M_roadVerge)||surface.a==float(M_mountainRoadPaint));
      if(patchInfo.y>0.&&(oldRoad||batchKind==3||batchKind==8||batchKind==4||batchKind==7)){
        vec3 work=roadWork(uv,patchInfo);
        if(work.x>1.&&abs(work.y)<work.x+(oldRoad?.6:0.))p.w=0.;
      }
      // Grading changes the tangent plane as well as the centre. Otherwise
      // every overlapping row of paving still leans into the next one.
      if(patchInfo.y>0.&&oldRoad){
        vec2 d=vec2(.5/${dx}.,0.);
        vec2 gradient=vec2(bedSample(uv+d)-bedSample(uv-d),bedSample(uv+d.yx)-bedSample(uv-d.yx));
        vec3 n=rotateQ(vec3(0,0,1),q);
        vec3 target=normalize(n-vec3(gradient*n.z,0.));
        q=turnQ(normalize(vec4(1.+dot(n,target),cross(n,target))),q);
      }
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
  const rainData=new Float32Array(airWidth*airHeight*4);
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
        cycle=wave.cycle;airVersion=-1;pages.clear();info.fill(0);changed=true;
        if(earth)for(const k of earth.tiles.keys())earth.dirty.add(k);
      }
      if(earth?.dirty.size){
        for(const k of earth.dirty){
          if(!pages.has(k))pages.set(k,pages.size);
          const n=pages.get(k),x=n%columns*side,y=ny+Math.floor(n/columns)*side;
          if(y+side>atlasHeight)throw Error('Terrain atlas full');
          info[k*4]=x;info[k*4+1]=y;
          const tile=earth.tiles.get(k);
          // Insert RGB road data into GBA. Replace each stored lava height
          // with the next vertex's vertical correction in R.
          if(tile.length>pavingOffset)data.set(tile.subarray(pavingOffset,-1),1);
          else data.fill(0);
          for(let a=0;a<side*side;a++)data[4*a]=tile[2*a];
          gl.texSubImage2D(gl.TEXTURE_2D,0,x,y,side,side,gl.RGBA,gl.FLOAT,data);
        }
        earth.dirty.clear();changed=true;
      }
      if(cycle&&airVersion!==wave.airVersion){
        const {rainRate}=cycle.air;
        for(let i=0;i<rainRate.length;i++){
          rainData[4*i]=rainStrength(rainRate[i]);
          rainData[4*i+1]=cycle.air.tileCover(i);
        }
        gl.texSubImage2D(gl.TEXTURE_2D,0,2*nx,0,airWidth,airHeight,gl.RGBA,gl.FLOAT,rainData);
        for(let k=0;k<nx*ny;k++){
          info[k*4+2]=cycle.wetTime[k];
          info[k*4+3]=wave.water[k*4+1]>.025||wave.reserve?.[k]>.025?wave.water[k*4]:-60000;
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
          if(airVersion!==wave.airVersion)packed[at+3]=cycle?.snowPresent?snowCoverage(cycle.snow[k]):0;
          else if(wave.active&&!cycle.snow[k])packed[at+3]=0;
        }
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,nx,ny,gl.RGBA,gl.FLOAT,packed);
        version=wave.version;airVersion=wave.airVersion;
      }
    }
  };
}
