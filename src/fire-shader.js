// The scene and terrain share one RGBA8 fire map, one texel per 2 m cell.
// Flames, sparks and smoke come from the particle pool behind the splat store.
import {fireCell,fireTick} from './fire.js';
import {healTimes} from './heal.js';
import {sunVector} from './fire-pool.js';

export const fireUnit=14;

export const fireShader=`
uniform highp sampler2D fireMap;
uniform vec3 fireBox; // Origin and cells per metre.
uniform vec2 fireNow; // Clock in ticks (modulo 65536), active flag.
// The colour of a flame from its white-yellow bed (0) over orange to the dark red of a tip (1).
vec3 fireColour(float t){
  vec3 c=mix(vec3(1.8,1.08,.32),vec3(1.45,.62,.11),smoothstep(0.,.28,t));
  c=mix(c,vec3(1.15,.36,.05),smoothstep(.25,.62,t));
  return mix(c,vec3(.45,.08,.02),smoothstep(.62,1.,t));
}
// The life of a burnt place, 'since' seconds after the front reached it, flaming for
// 'burn' seconds (fireCurve in fire.js): x flames, y char, z embers, w ash.
vec4 fireCurve(float since,float burn){
  if(since<0.)return vec4(0);
  float ramp=clamp(.3*burn,1.5,6.),fade=max(.35*burn,3.);
  float flame=smoothstep(0.,ramp,since)*(1.-smoothstep(burn-fade,burn,since));
  float ember=since<burn-fade?smoothstep(.5*ramp,1.5*ramp,since):exp(-max(0.,since-burn)/(15.+1.2*burn));
  return vec4(flame,smoothstep(.2*ramp,1.2*ramp,since),ember,smoothstep(.6*burn,burn+10.,since));
}
// Reads the record of the cell under xy. since: seconds since the front reached xy
// itself (negative: still to come; it crosses the cell in the direction it travels);
// burn: seconds of flames; sev: 1 ground fire, 2 hot ground fire, 3 crown fire.
bool fireRead(vec2 xy,out float since,out float burn,out int sev,out bool renewed){
  vec2 g=(xy-fireBox.xy)*fireBox.z;
  ivec2 c=ivec2(floor(g));
  since=-1.;burn=1.;sev=0;renewed=false;
  if(any(lessThan(c,ivec2(0)))||any(greaterThanEqual(c,textureSize(fireMap,0))))return false;
  ivec4 b=ivec4(texelFetch(fireMap,c,0)*255.+.5);
  int code=b.z&63,flags=b.w;
  if(code==0)return false;
  sev=flags&3;renewed=(flags&8)!=0;
  burn=4.*pow(1.085,float(code-1));
  if((flags&4)!=0){since=1e6;return true;}
  float ticks=mod(fireNow.x-float(b.x+256*b.y),65536.);
  if(ticks>61440.)ticks-=65536.;
  float cross=pow(1.8,float((b.z>>6)|((flags>>7)<<2))),a=float((flags>>4)&7)*.7853982;
  vec2 d=vec2(cos(a),sin(a));
  float along=clamp(dot(fract(g)-.5,d)/(abs(d.x)+abs(d.y))+.5,0.,1.);
  since=ticks*${fireTick}-cross*along;
  return true;
}
// Ground cover greens first. A scorched crown can refoliate, while a
// severe fire leaves a snag which decays before a young tree takes over.
float fireRecovery(float age,int severity,inout vec4 p,inout vec4 s){
  if(age<600.)return 1.;
  if(batchKind==3&&severity>=2){
    float young=smoothstep(2700.,severity==3?8900.:7200.,age);
    float size=1.-.91*smoothstep(1800.,2700.,age)*(1.-young);
    p.xyz*=size;s.xyz*=size;
    return 1.-smoothstep(2700.,3700.,age);
  }
  return 1.-smoothstep(600.,batchKind==3?5400.:batchKind==8?3600.:2700.,age);
}
// How much of the old burn is left at a place while the healing wave runs (heal.js).
float fireHealed(vec2 at,bool renewed,float delay,float burntNow){
  if(renewed||healWave.z<0.)return 1.;
  float age=healAge(at)-delay;
  if(age<=0.)return 1.;
  healHot=max(healHot,burntNow*healHeat(age));
  return healKeep(age,${healTimes.ground.toFixed(2)});
}
`;

export function makeFireFeed(gl,fire,pool=null){
  let fine=null;
  const sun=[0,0,1];
  function make(width,height){
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,width,height);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return t;
  }
  return {
    bytes:fire?.bytesGPU??4,
    // At most 96 tiles of 32 x 32 cells per frame.
    bind(){
      gl.activeTexture(gl.TEXTURE0+fireUnit);
      if(!fine){
        fine=make(fire?.nx??1,fire?.ny??1);
        if(fire?.active)fire.allTiles();
      }else gl.bindTexture(gl.TEXTURE_2D,fine);
      if(fire){
        let sent=false;
        fire.takeTiles((i0,j0,w,h)=>{
          if(!sent){gl.pixelStorei(gl.UNPACK_ROW_LENGTH,fire.nx);sent=true}
          gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,i0);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,j0);
          gl.texSubImage2D(gl.TEXTURE_2D,0,i0,j0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,fire.bytes);
        },96);
        if(sent){gl.pixelStorei(gl.UNPACK_ROW_LENGTH,0);gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,0);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,0)}
      }
      gl.activeTexture(gl.TEXTURE0);
    },
    uniforms(splats,settings){
      if(!fire){splats.uniform2f('fireNow',0,0);return}
      if(pool&&settings){sunVector(settings,sun);pool.sun(sun)}
      splats.uniform3f('fireBox',fire.x0,fire.y0,1/fireCell);
      splats.uniform2f('fireNow',(fire.clock/fireTick)%65536,Number(fire.active));
    },
    // Uploads the pool's splats behind the store, from texel `offset` (a row start).
    // Returns {world,sky}: first splat and count of the splats drawn in the world and with the sky.
    upload(store,offset,eye,layered=false,forward=null){
      if(!pool)return null;
      const packed=pool.pack(eye,layered,forward);
      const total=packed.world+packed.sky;
      if(!total)return null;
      store.uploadRows(offset/2048,Math.ceil(total*4/2048),packed.records);
      return {world:{first:offset/4,count:packed.world},sky:{first:offset/4+packed.world,count:packed.sky,runs:packed.runs}};
    }
  };
}
