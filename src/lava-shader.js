// The scene samples the flow only inside the active rectangle. Terrain
// also uses the CPU-matched relief and a per-pixel crust on the mesh.
import {healTimes} from './heal.js';
import {riftProfileShader,fieldSize} from './rift.js';

export const lavaUnit=16,riftUnit=27;

export const lavaReliefShader=`
// The hummocks and ridges of a lava field [m], about half a metre up and down (xy in metres
// from the corner of the map). An integer hash, so that lava.js computes the same for the car.
float lavaReliefHash(ivec2 c,int salt){
  uint k=uint(c.x)*0x8da6b343u^uint(c.y)*0xd8163841u^uint(salt)*0x2c1b3c6du;
  k=(k^(k>>15))*0x2c1b3c6du;k=(k^(k>>12))*0x297a2d39u;k^=k>>15;
  return float(k&0xffffu)/65535.;
}
float lavaReliefNoise(vec2 x,int salt){
  vec2 i=floor(x),f=x-i;f=f*f*(3.-2.*f);ivec2 c=ivec2(i);
  float a=lavaReliefHash(c,salt),b=lavaReliefHash(c+ivec2(1,0),salt),d=lavaReliefHash(c+ivec2(0,1),salt),e=lavaReliefHash(c+ivec2(1,1),salt);
  return mix(mix(a,b,f.x),mix(d,e,f.x),f.y);
}
float lavaRelief(vec2 x){return .8*(lavaReliefNoise(x*.16,1)-.5)+.5*(lavaReliefNoise(x*.45+7.,2)-.5);}
`;

const lavaSurface=`
float lavaCover(float depth){return smoothstep(.01,.12,depth);}
vec3 lavaGlowColour(float t){
  vec3 c=mix(vec3(.30,.022,.006),vec3(.72,.075,.016),smoothstep(.12,.3,t));
  c=mix(c,vec3(1.45,.36,.045),smoothstep(.3,.6,t));
  return mix(c,vec3(1.6,.55,.1),smoothstep(.6,1.,t));
}
`;

export const lavaShader=`
uniform highp sampler2D lavaMap;
uniform vec3 lavaBox;
uniform vec2 rift;
${riftProfileShader}
uniform vec4 lavaRect;
uniform float lavaActive;
vec4 lavaRead(vec2 xy){return textureLod(lavaMap,(xy-lavaBox.xy)*lavaBox.z/vec2(textureSize(lavaMap,0)),0.);}
bool lavaNear(vec2 xy,float margin){
  return lavaActive>.5&&xy.x>lavaRect.x-margin&&xy.y>lavaRect.y-margin&&xy.x<lavaRect.z+margin&&xy.y<lavaRect.w+margin;
}
${lavaSurface}
// What the healing wave (heal.js) leaves of the lava at a place: it sinks into the ground.
float lavaKept(vec2 xy,float hot){
  if(healWave.z<0.)return 1.;
  float age=healAge(xy);
  if(age<=0.)return 1.;
  healHot=max(healHot,hot*healHeat(age));
  return healKeep(age,${healTimes.ground.toFixed(2)});
}
`;

export const lavaPlateShader=`
float lavaPixHash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
// Plates of crust about 1.8 m across: distance to the nearest edge between two plates [m]
// and a random number of the plate.
vec2 lavaPlates(vec2 xy){
  vec2 g=xy/1.8,c=floor(g),f=g-c;
  float d1=9.,d2=9.,id=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 o=vec2(i,j),r=o+vec2(lavaPixHash(c+o),lavaPixHash(c+o+17.31))*.85+.075-f;
    float d=dot(r,r);
    if(d<d1){d2=d1;d1=d;id=lavaPixHash(c+o+5.7);}else if(d<d2)d2=d;
  }
  return vec2((sqrt(d2)-sqrt(d1))*.9,id);
}
${lavaSurface}
vec3 lavaGlowTone(float t){return lavaGlowColour(t);}
`;

export function makeLavaFeed(gl,lava){
  const map=lava?.map??null;
  let fine=null,rift=null,version=-1;
  function make(width,height,format){
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texStorage2D(gl.TEXTURE_2D,1,format,width,height);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return t;
  }
  return {
    // GPU memory of the two maps, in bytes.
    bytes:(map?.bytesGPU??8)+(lava?.faults?fieldSize*fieldSize*4:4),
    // Binds the maps and brings them up to date: at most 16 tiles of 32 x 32 cells per frame,
    // the whole map once after it was emptied.
    bind(){
      gl.activeTexture(gl.TEXTURE0+riftUnit);
      const faults=lava?.faults;
      if(!rift)rift=make(faults?fieldSize:1,faults?fieldSize:1,gl.RGBA8);
      else gl.bindTexture(gl.TEXTURE_2D,rift);
      if(version!==(faults?.version??0)){
        const rect=faults?.changes();
        if(faults?.data){
          const {left,bottom,right,top}=rect??{left:0,bottom:0,right:fieldSize-1,top:fieldSize-1};
          gl.pixelStorei(gl.UNPACK_ROW_LENGTH,fieldSize);
          gl.texSubImage2D(gl.TEXTURE_2D,0,left,bottom,right-left+1,top-bottom+1,gl.RGBA,gl.UNSIGNED_BYTE,
            faults.data,4*(bottom*fieldSize+left));
          gl.pixelStorei(gl.UNPACK_ROW_LENGTH,0);
        }else if(version>=0){
          gl.deleteTexture(rift);
          rift=make(fieldSize,fieldSize,gl.RGBA8);
        }
        version=faults?.version??0;
      }
      gl.activeTexture(gl.TEXTURE0+lavaUnit);
      if(!fine){
        fine=make(map?.n??1,map?.rows??1,gl.RGBA16F);
        map?.allTiles();
      }else gl.bindTexture(gl.TEXTURE_2D,fine);
      if(map){
        if(map.flush){map.flush=false;map.takeTiles(()=>{},Infinity,true);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,map.n,map.rows,gl.RGBA,gl.FLOAT,map.texels)}
        let sent=false;
        map.takeTiles((i0,j0,w,h)=>{
          if(!sent){gl.pixelStorei(gl.UNPACK_ROW_LENGTH,map.n);sent=true}
          gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,i0);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,j0);
          gl.texSubImage2D(gl.TEXTURE_2D,0,i0,j0,w,h,gl.RGBA,gl.FLOAT,map.texels);
        },16);
        if(sent){gl.pixelStorei(gl.UNPACK_ROW_LENGTH,0);gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,0);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,0)}
      }
      gl.activeTexture(gl.TEXTURE0);
    },
    // Uploads the eruption's pool (eruption-pool.js) behind the store, from texel `offset` (a
    // row start). Returns {world,sky}: first splat and count drawn in the world and with the sky.
    // reach: where the pool's column passes from the world to the sky [m from the eye].
    upload(store,offset,eye,reach,forward){
      const pool=lava?.pool;
      if(!pool?.alive)return null;
      const packed=pool.pack(eye,reach,forward),total=packed.world+packed.sky;
      if(!total)return null;
      store.uploadRows(offset/2048,Math.ceil(total*4/2048),packed.records);
      return {world:{first:offset/4,count:packed.world},sky:{first:offset/4+packed.world,count:packed.sky,runs:packed.runs}};
    },
    uniforms(splats){
      splats.uniform1f('lavaActive',Number(!!map?.active));
      if(!map)return;
      splats.uniform2f('rift',lava.opened??0,lava.splitHeat??0);
      splats.uniform3f('lavaBox',map.x0,map.y0,1/map.cell);
      splats.uniform4fv('lavaRect',map.rect);
    }};
}
