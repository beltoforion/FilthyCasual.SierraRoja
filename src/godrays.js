// Splatdrive's light shafts (the engine pass is src/engine/godrays.js).
//
// What the screen cannot show comes in through sunVisibility(world):
//   clouds   the cumulus field and the storm field are baked once into maps of
//            their optical depth seen from above (cumulus in three height bands);
//            a sample looks up each band where its ray to the sun crosses it,
//            drifted with the same wind as the cloud splats; the deck of a rain
//            shower (showers.js) shades the air under it down to the ground
//   rocks    the ranked mesa casters of the ground shadows (render.js), as
//            columns with a narrower cap
// Everything in view (crowns, trunks, walls, cliffs, hills, the castle, dust)
// shades the air through the screen-space test of the engine pass.
//
// The air: denser and lower in forests (humidity), dusty in the desert, salty
// at the sea; the storm thickens it and lets the sun through gaps only, snow
// leaves a faint cold glow, the night a faint moon glow. Wheel and meteor dust
// add local blobs. The sun's light maps and the terrain horizon (sun-shadow.js) shade
// the air as well: sunVisibility multiplies them in.
import {zoneAt} from './zones.js';
import {godrayBlobs} from './engine/godrays.js';
import {M} from './materials.js';
import {sunMapGLSL} from './engine/shadow-map.js';
import {terrainShadowGLSL} from './terrain-shadow.js';
import {bindSunShadow} from './sun-shadow.js';

const cumulusPeriod=2640,stormPeriod=490,cumulusSize=256,stormSize=128;
// Mean heights of the three cumulus bands (shallow streets, low cumulus, high cumulus)
// and of the storm deck, in metres above the floor of the clouds (cloud-floor.js), as the
// cloud splats stand.
export const cloudBands=[100,170,300],stormDeck=82;
export const cumulusWind=[2.85,.88],stormWind=[.80,.31];
export const rockLimit=14;

// Optical depth of the clouds seen from above, as coverage 1-exp(-depth) in bytes.
// Cumulus: r, g, b the three bands; storm: r. Both maps repeat like the cloud fields.
export function bakeCloudShadows(sky,clear=false){
  const cumulus=new Float32Array(cumulusSize*cumulusSize*3),storm=new Float32Array(stormSize*stormSize);
  const d=sky.data;
  const splat=(map,size,period,channels,channel,x,y,sx,sy,angle,depth)=>{
    const texel=period/size,c=Math.cos(angle),s=Math.sin(angle);
    const reach=2.6*Math.max(sx,sy),u0=(x/period+.5)*size,v0=(y/period+.5)*size,r=Math.ceil(reach/texel);
    for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
      const px=Math.floor(u0)+i,py=Math.floor(v0)+j;
      const dx=(px+.5-u0)*texel,dy=(py+.5-v0)*texel;
      const a=(c*dx+s*dy)/sx,b=(-s*dx+c*dy)/sy,e=a*a+b*b;
      if(e>6.8)continue;
      const wx=((px%size)+size)%size,wy=((py%size)+size)%size;
      map[(wy*size+wx)*channels+channel]+=depth*Math.exp(-.5*e);
    }
  };
  for(let n=0;n<sky.count;n++){
    if((n>=sky.clearStart&&n<sky.clearEnd)!==clear)continue;
    const k=n*15,material=d[k+14];
    if(material!==M.cumulus&&material!==M.stormCloud)continue;
    const [x,y,z,sx,sy,sz]=d.subarray(k,k+6),angle=d[k+9],alpha=Math.min(.98,d[k+10]);
    // Opacity through the splat's centre, scaled by how thick it is against the light.
    const depth=-Math.log(1-alpha)*Math.min(2.4,.35+sz/9);
    if(material===M.cumulus){
      const band=z<128&&sz<14?0:z<230?1:2;
      splat(cumulus,cumulusSize,cumulusPeriod,3,band,x,y,sx,sy,angle,depth);
    }else splat(storm,stormSize,stormPeriod,1,0,x,y,sx,sy,angle,depth);
  }
  const bytes=(map,channels,out)=>{for(let i=0,j=0;i<map.length;i++){out[j++]=Math.round(255*(1-Math.exp(-map[i])));if(channels===3&&i%3===2)out[j++]=255}return out};
  return {cumulus:bytes(cumulus,3,new Uint8Array(cumulusSize*cumulusSize*4)),storm:bytes(storm,1,new Uint8Array(stormSize*stormSize)),
    cumulusSize,stormSize};
}

// sunVisibility for the engine pass: clouds, mesas, the terrain's horizon and the sun's
// light maps of the splats (sun-shadow.js binds the last two, texture units 5 to 7). The
// mesa columns count only where no light map covers the point, as the maps hold the mesas.
// The screen-space test of the engine pass stays for what is finer than the maps.
export const godrayVisibility=`
${sunMapGLSL}
${terrainShadowGLSL}
uniform highp sampler2D godrayCumulus, godrayStorm;
// xy cumulus drift (wind times time), zw storm drift, in metres.
uniform vec4 godrayDrift;
// x share of the cumulus shadow, y of the storm shadow, z the clouds' height as a share of the
// built one (the cloud-height slider; 1 as built), w the floor of the clouds at the eye
// (cloud-floor.js; it changes slowly over the land, so the eye's stands for the shadows').
uniform vec4 godrayClouds;
// Rain showers (showers.js): their map (b the cloud deck), xy its offset, z one over its
// period, w their strength (0 none); godrayShowerDeck the height of their cloud base.
uniform highp sampler2D godrayShowerMap;
uniform vec4 godrayShowers;
uniform float godrayShowerDeck;
float cloudHeight(float built){return godrayClouds.w+built*godrayClouds.z;}
uniform int godrayRockCount;
uniform vec4 godrayRockBounds[${rockLimit}], godrayRockScale[${rockLimit}];
// Only the dense middle of a cloud casts a full shadow: the gaps stay open.
float cloudDepth(float coverage){return -log(1.-.996*smoothstep(.3,.85,coverage));}
float cloudLight(vec3 world){
  float rise=max(sunDir.z,.035),depth=0.;
  const vec3 bands=vec3(${cloudBands.map(h=>h.toFixed(1)).join(',')});
  if(godrayClouds.x>0.){
    for(int b=0;b<3;b++){
      float band=cloudHeight(bands[b]),s=(band-world.z)/rise;
      if(s<0.)continue;
      vec2 at=(world.xy+sunDir.xy/rise*(band-world.z)-godrayDrift.xy)/${cumulusPeriod}.+.5;
      depth+=godrayClouds.x*cloudDepth(texture(godrayCumulus,at)[b]);
    }
  }
  if(godrayClouds.y>0.){
    float deck=cloudHeight(${stormDeck}.);
    vec2 at=(world.xy+sunDir.xy/rise*max(0.,deck-world.z)-godrayDrift.zw)/${stormPeriod}.+.5;
    // The deck lets light through only where it is thin.
    depth+=godrayClouds.y*3.*cloudDepth(texture(godrayStorm,at).r);
  }
  // The ground keeps its sunlight under the clouds (the splats know no cloud shadow), so the
  // shadows thin out towards it: shafts hang from the clouds into the air above the land.
  float light=exp(-1.4*depth*mix(.3,1.,smoothstep(12.,70.,world.z-medium.z)));
  if(godrayShowers.w>0.){
    // A shower's deck is closed and shades the ground as well: no light below it.
    float deck=cloudHeight(godrayShowerDeck);
    vec2 at=world.xy+sunDir.xy/max(sunDir.z,.12)*max(0.,deck-world.z);
    light*=1.-.92*godrayShowers.w*textureLod(godrayShowerMap,at*godrayShowers.z-godrayShowers.xy,0.).b*step(world.z,deck+60.);
  }
  return light;
}
// Mesas and fins of the desert: columns with a narrower cap. Arches are left to the screen.
float rockLight(vec3 world){
  float light=1.;
  for(int i=0;i<godrayRockCount;i++){
    vec4 b=godrayRockBounds[i],k=godrayRockScale[i];
    if(b.w<0.)continue;
    vec3 o=(world-b.xyz)*k.xyz,r=sunDir*k.xyz;
    float flat2=dot(r.xy,r.xy);
    if(flat2<1e-6)continue;
    float t=-dot(o.xy,r.xy)/flat2;
    if(t<=0.)continue;
    float z=o.z+r.z*t,width=mix(1.,.74,smoothstep(-1.,1.,z));
    float miss=length(o.xy+r.xy*t)/width;
    light*=1.-k.w*(1.-smoothstep(.82,1.12,miss))*(1.-smoothstep(.85,1.15,z))*smoothstep(-1.5,-1.,z);
  }
  return light;
}
float sunVisibility(vec3 world){
  float rocks=mix(rockLight(world),1.,sunMapCoverage(world));
  return cloudLight(world)*rocks*(1.-terrainShade(world))*sunMapVisibility(world,0.,0.);
}
`;

// The air by zone: scattering relative to the default, height scale in metres,
// and a tint of the scattered light (dust is warm, sea air pale).
const air={
  forest:{density:2.1,height:55,tint:[1,1,.97]},
  humid:{density:2.3,height:50,tint:[1,1,.98]},
  desert:{density:1.35,height:110,tint:[1.04,.96,.86]},
  sea:{density:1.15,height:150,tint:[.97,.99,1.02]},
  town:{density:1.05,height:120,tint:[1.02,.98,.94]},
  valley:{density:1.3,height:120,tint:[1,.99,.97]},
  open:{density:1,height:130,tint:[1,1,1]},
  cold:{density:1.1,height:90,tint:[.96,.99,1.04]},
};
const zoneAir={town:'town',yosemite:'valley',shrine:'forest',castle:'open',maples:'forest',birchBog:'humid',coast:'sea',wildCoast:'sea',
  farmland:'open',olives:'open',pinar:'forest',dunes:'desert',mesas:'desert',arch:'desert',pines:'forest',badlands:'desert',
  savanna:'desert',lavender:'open',blossom:'humid',autumn:'forest',snow:'cold',desert:'desert'};
export function airAt(x,y,wilds){
  const zone=zoneAt(x,y,wilds);
  return air[zoneAir[zone.key]??(/coast/i.test(zone.key)?'sea':'open')];
}

// Scattering per metre of the default air. With the phase function normalised to 1 for
// isotropic scattering, 100 m of lit air seen towards a low sun add about a fifth of white.
const baseDensity=.002;

// Local blobs of dust from the wheel and meteor particles: one around the car, one for the rest.
function dustBlobs(dust,car,blobs,density){
  blobs.fill(0);density.fill(0);
  if(!dust?.count)return;
  const r=dust.records,sums=[[0,0,0,0,0],[0,0,0,0,0]];
  for(let i=0;i<dust.count;i++){
    const o=16*i,w=r[o+3]*r[o+4]*r[o+4];
    if(!(w>0))continue;
    const near=Math.hypot(r[o]-car[0],r[o+1]-car[1])<25?0:1,s=sums[near];
    s[0]+=w;s[1]+=w*r[o];s[2]+=w*r[o+1];s[3]+=w*r[o+2];
  }
  for(let b=0;b<2;b++){
    const s=sums[b];
    if(s[0]<.05)continue;
    const cx=s[1]/s[0],cy=s[2]/s[0],cz=s[3]/s[0];
    let spread=0;
    for(let i=0;i<dust.count;i++){
      const o=16*i,w=r[o+3]*r[o+4]*r[o+4];
      if(!(w>0)||(Math.hypot(r[o]-car[0],r[o+1]-car[1])<25?0:1)!==b)continue;
      spread+=w*((r[o]-cx)**2+(r[o+1]-cy)**2+(r[o+2]-cz)**2);
    }
    const radius=Math.sqrt(spread/s[0])+1;
    blobs.set([cx,cy,cz,radius],4*b);
    // Dust is far denser than haze: its blob may scatter up to twenty times as much.
    density[b]=Math.min(20,25*s[0]/(radius*radius));
  }
}

// One feed per renderer: the cloud maps (made on the first frame), the air of the
// zone the camera is in (followed smoothly) and the frame's parameters.
export function makeGodrayFeed(sky,route){
  const maps=bakeCloudShadows(sky),fair=bakeCloudShadows(sky,true);
  let textures=null,uniforms=null,zoneKey='',zoneAir=air.open,last=null,lastTime=0;
  const smooth={density:1,height:130,tint:[1,1,1]};
  const blobs=new Float32Array(4*godrayBlobs),blobDensity=new Float32Array(4);
  const rocks={count:0,bounds:new Float32Array(rockLimit*4),scale:new Float32Array(rockLimit*4)};
  function upload(gl){
    const make=(size,format,type,data,wrap)=>{
      const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
      gl.texImage2D(gl.TEXTURE_2D,0,format,size,size,0,type,gl.UNSIGNED_BYTE,data);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);
      return t;
    };
    textures={fair:make(fair.cumulusSize,gl.RGBA8,gl.RGBA,fair.cumulus,gl.REPEAT),cumulus:make(maps.cumulusSize,gl.RGBA8,gl.RGBA,maps.cumulus,gl.REPEAT),storm:make(maps.stormSize,gl.R8,gl.RED,maps.storm,gl.REPEAT)};
  }
  // ({settings,cam,sun,seconds,vehicle,now,showers,cloudBase}) -> frame.godrays for the renderer, or null when off.
  // showers: {unit, place:[x,y,1/period,strength], deck} of the rain showers (showers.js), whose map
  // the renderer keeps bound to its unit; without it no shower shades the air. cloudBase: the
  // floor of the clouds at the eye (cloud-floor.js).
  function frame({settings,cam,sun,seconds,vehicle,now,showers=null,cloudBase=0}){
    const mode=settings.godrays===true?1:Number(settings.godrays)||0;
    if(!mode)return null;
    const weather=settings.night?'night':settings.weather,elevation=sun[2];
    const eye=cam.eye;
    // The air of the zone, followed over a second or two; a jump (travel) takes it at once.
    const key=Math.round(eye[0]/24)+','+Math.round(eye[1]/24);
    if(key!==zoneKey){zoneKey=key;zoneAir=route?airAt(eye[0],eye[1],route.wilds):air.open}
    const jumped=!last||Math.hypot(eye[0]-last[0],eye[1]-last[1])>60;
    const follow=jumped?1:1-Math.exp(-Math.max(0,now-lastTime)/1500);
    last=eye;lastTime=now;
    smooth.density+=(zoneAir.density-smooth.density)*follow;smooth.height+=(zoneAir.height-smooth.height)*follow;
    smooth.tint=smooth.tint.map((v,i)=>v+(zoneAir.tint[i]-v)*follow);

    // Sun colour and strength: warm and strongest when low, gone below the horizon.
    const t=Math.min(1,Math.max(0,(elevation-.04)/.46)),soft=t*t*(3-2*t);
    let colour=[1,.52+.41*soft,.26+.54*soft];
    const up=Math.min(1,Math.max(0,(elevation+.03)/.09));
    const lowness=1-Math.min(1,Math.max(0,(elevation-.15)/.6));
    let strength=up*up*(3-2*up)*(.42+.58*lowness);
    let density=smooth.density,height=smooth.height,clouds=[1,0];
    if(weather==='storm'){strength*=1.1;density*=2.6;height*=.8;clouds=[.5,1];colour=colour.map((c,i)=>.45*c+.55*[.86,.89,.93][i])}
    else if(weather==='snow'){strength=.22*up;density*=1.7;height=70;clouds=[0,0];colour=[.80,.87,1]}
    else if(weather==='night'){strength=.04*up;density*=2.4;height=60;clouds=[1,0];colour=[.45,.55,.78]}
    const tint=colour.map((c,i)=>c*smooth.tint[i]*strength);
    if(strength<.002)return null;

    dustBlobs(vehicle?.dust,[vehicle?.x??eye[0],vehicle?.y??eye[1]],blobs,blobDensity);
    const ceiling=Math.max(cloudBase+cloudBands[0]+30,eye[2]+40);
    return {
      sun,tint:[...tint,mode],
      medium:[baseDensity*density,height,eye[2]-3,1.2],
      phase:[.62,-.3,.12,.05],
      reach:[520,ceiling,1400,0],shade:1.2,sky:.8,
      blobs,blobDensity,
      bind(gl,program,unit){
        if(!textures){gl.activeTexture(gl.TEXTURE0+unit);upload(gl)}
        if(!uniforms)uniforms=Object.fromEntries('godrayCumulus godrayStorm godrayDrift godrayClouds godrayShowerMap godrayShowers godrayShowerDeck godrayRockCount godrayRockBounds[0] godrayRockScale[0]'
          .split(' ').map(n=>[n,gl.getUniformLocation(program,n)]));
        gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,settings.weather==='clear'?textures.fair:textures.cumulus);gl.uniform1i(uniforms.godrayCumulus,unit);
        gl.activeTexture(gl.TEXTURE0+unit+1);gl.bindTexture(gl.TEXTURE_2D,textures.storm);gl.uniform1i(uniforms.godrayStorm,unit+1);
        gl.uniform4f(uniforms.godrayDrift,cumulusWind[0]*seconds,cumulusWind[1]*seconds,stormWind[0]*seconds,stormWind[1]*seconds);
        gl.uniform4f(uniforms.godrayClouds,...clouds,settings.cloudHeight??1,cloudBase);
        // Without showers the sampler reads the cumulus map, which is never sampled then.
        gl.uniform1i(uniforms.godrayShowerMap,showers?showers.unit:unit);
        gl.uniform4fv(uniforms.godrayShowers,showers?showers.place:[0,0,0,0]);gl.uniform1f(uniforms.godrayShowerDeck,showers?.deck??0);
        gl.uniform1i(uniforms.godrayRockCount,rocks.count);
        if(rocks.count){gl.uniform4fv(uniforms['godrayRockBounds[0]'],rocks.bounds);gl.uniform4fv(uniforms['godrayRockScale[0]'],rocks.scale)}
        // The sun's light maps and the terrain horizon (units 5 to 7).
        bindSunShadow(gl,program);
      },
    };
  }
  return {frame,rocks,maps};
}
