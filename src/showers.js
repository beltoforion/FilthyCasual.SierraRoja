// Rain showers in the "Sun & clouds" weather (and at night).
//
// A handful of showers lie in the cumulus field and drift with it: the field repeats every
// 2.64 km and moves with cumulusWind, and so do they. In the field's own frame nothing ever
// changes, so one small map, baked once, holds all of it:
//   r  how hard it rains (0 dry .. 1 the core of a shower), with soft, irregular edges
//   g  how wet the ground is: 1 under the rain, then the trail the shower leaves behind
//      it along its track, drying like the roads do after a thunderstorm (dryingTime)
//   b  the shower's dark cloud deck, a little wider than its rain
// A point of the world reads the map at (xy - wind*seconds) / period: the position of every
// shower, the rain and the wet trail are pure functions of the shader time. Nothing is
// updated per frame and no splat is ever added: the splat shader reads the map once or
// twice per splat (showerShader), darkens and lowers the cumulus over a shower, shades
// the sun under it, wets the ground, and gates the near rain of weather.js by the rain
// where each drop falls. The rain shafts under the showers and the rainbow are fixed sets
// of sky splats, built once (addShowerSky).
import {random,rgb,shade,TAU} from './cloud.js';
import {cumulusWind} from './godrays.js';
import {M} from './materials.js';

// The period of the cumulus field (world.js makeSky), the map's size in texels, and the
// time constant with which the ground dries (as lighting.js dries the roads after rain).
export const showerPeriod=2640,showerMapSize=256,dryingTime=150;
// The showers' cloud base in world metres: below it the rain falls and the deck shades the sun.
export const showerDeck=118;
// The rainbow's angle from the point opposite the sun, in degrees.
export const rainbowAngle=42;
const speed=Math.hypot(...cumulusWind),along=cumulusWind.map(v=>v/speed);
// A trail is followed until exp(-2.7) of its wetness is left (about seven minutes, 1.2 km behind
// the shower); that rest is taken off, so it ends dry.
const dryRest=Math.exp(-2.7);
// The wetness left `age` seconds after the rain has passed a place.
export const trailWetness=age=>Math.max(0,(Math.exp(-Math.max(0,age)/dryingTime)-dryRest)/(1-dryRest));

// The showers in the frame of the cloud field at time 0: centre and radius of the rain [m], and
// the lobes that make the outline irregular. The first one starts west-south-west of Puerto
// Sol, upwind of it, and crosses the town a few minutes into a new game. The others were
// chosen (a seeded search, once) so that they lie well apart and no two follow each other on
// the same track within the length of a trail: between two showers a place dries again.
const layout=[[739,-788,159],[-992,480,150],[1171,-166,133],[906,856,250],[220,1253,175]];
export const showers=(()=>{
  const rand=random(77031);
  const cells=[{x:417.75-816*along[0],y:-67-816*along[1],radius:210},...layout.map(([x,y,radius])=>({x,y,radius}))];
  for(const c of cells){
    // One lobe in the middle and three or four round it; the largest reach sets the radius.
    c.lobes=[{x:c.x,y:c.y,r:c.radius*.72}];
    const n=3+Math.floor(rand(0,2)),turn=rand(0,TAU);
    for(let i=0;i<n;i++){
      const a=turn+TAU*(i+rand(-.25,.25))/n,r=c.radius*rand(.42,.62);
      c.lobes.push({x:c.x+Math.cos(a)*(c.radius-r),y:c.y+Math.sin(a)*(c.radius-r),r});
    }
  }
  return cells;
})();

// The showers at shader time `seconds`: [{x,y,radius}], each centre wrapped into the copy of
// the field that lies round `around` (the field repeats every showerPeriod metres).
export function showerCells(seconds,around=[0,0]){
  const wrap=(v,c)=>c+((v-c+showerPeriod/2)%showerPeriod+showerPeriod)%showerPeriod-showerPeriod/2;
  return showers.map(c=>({x:wrap(c.x+cumulusWind[0]*seconds,around[0]),y:wrap(c.y+cumulusWind[1]*seconds,around[1]),radius:c.radius}));
}
// Showers belong to the fair weather and the night: a thunderstorm rains everywhere, and
// snow knows no rain. settings.showers switches them off (bench page, tests).
export const showersOn=(weather,enabled=true)=>enabled!==false&&(weather==='day'||weather==='night')?1:0;

// Value noise that repeats with the field, for the ragged outline.
function fieldNoise(x,y,cellsAcross,seed){
  const u=(x/showerPeriod+.5)*cellsAcross,v=(y/showerPeriod+.5)*cellsAcross,i=Math.floor(u),j=Math.floor(v);
  const at=(a,b)=>{
    a=((a%cellsAcross)+cellsAcross)%cellsAcross;b=((b%cellsAcross)+cellsAcross)%cellsAcross;
    let h=Math.imul(a*374761393+b*668265263+seed*69069|0,1274126177);h^=h>>>13;h=Math.imul(h,1274126177);
    return ((h^(h>>>16))>>>0)/4294967296;
  };
  let fx=u-i,fy=v-j;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);
  return (at(i,j)*(1-fx)+at(i+1,j)*fx)*(1-fy)+(at(i,j+1)*(1-fx)+at(i+1,j+1)*fx)*fy;
}
const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)};

// The map, baked once. Returns the three fields as floats (for the game's own questions and
// the tests), the bytes for the GPU and samplers by world position and shader time.
export function makeShowerMap(){
  const n=showerMapSize,texel=showerPeriod/n,rain=new Float32Array(n*n),wet=new Float32Array(n*n),deck=new Float32Array(n*n);
  const wrap=v=>((v+showerPeriod/2)%showerPeriod+showerPeriod)%showerPeriod-showerPeriod/2;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=(i+.5)*texel-showerPeriod/2,y=(j+.5)*texel-showerPeriod/2;
    // Metres inside the nearest shower's outline (negative outside), made ragged by noise.
    let inside=-1e9;
    for(const c of showers){
      if(Math.hypot(wrap(x-c.x),wrap(y-c.y))>c.radius+260)continue;
      for(const l of c.lobes)inside=Math.max(inside,l.r-Math.hypot(wrap(x-l.x),wrap(y-l.y)));
    }
    if(inside<-250)continue;
    inside+=58*(fieldNoise(x,y,22,3)-.5)+26*(fieldNoise(x,y,61,7)-.5);
    const k=j*n+i;
    rain[k]=smooth(-38,42,inside);
    // Even the light rain at the edge soaks the ground.
    wet[k]=smooth(-48,-12,inside);
    deck[k]=smooth(-150,-30,inside);
  }
  // The wet trail: wet(u) = max over the time a since the rain of soaked(u + wind*a) * exp(-a/dryingTime).
  // One step up the wind is one column of the map; twice round the field reaches every trail.
  if(!(Math.abs(cumulusWind[0])>Math.abs(cumulusWind[1])))throw Error('Die Schauerkarte erwartet Wind vor allem in x.');
  const step=Math.sign(cumulusWind[0]),rise=cumulusWind[1]/Math.abs(cumulusWind[0]);
  const fade=Math.exp(-texel/Math.abs(cumulusWind[0])/dryingTime),j0=Math.floor(rise),f=rise-j0;
  for(let lap=0;lap<2;lap++)for(let c=0;c<n;c++){
    const i=step>0?n-1-c:c,from=((i+step)%n+n)%n;
    for(let j=0;j<n;j++){
      const a=wet[((j+j0)%n+n)%n*n+from],b=wet[((j+j0+1)%n+n)%n*n+from];
      wet[j*n+i]=Math.max(wet[j*n+i],fade*(a+(b-a)*f));
    }
  }
  for(let k=0;k<wet.length;k++)wet[k]=Math.max(0,(wet[k]-dryRest)/(1-dryRest));
  // Rain within about 60 m: whether the drops round the camera have to be drawn at all.
  const near=new Float32Array(n*n),reach=Math.ceil(60/texel);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    if(!rain[j*n+i])continue;
    for(let b=-reach;b<=reach;b++)for(let a=-reach;a<=reach;a++){
      const k=((j+b)%n+n)%n*n+((i+a)%n+n)%n;
      if(near[k]<rain[j*n+i])near[k]=rain[j*n+i];
    }
  }
  const bytes=new Uint8Array(n*n*4);
  for(let k=0;k<n*n;k++)bytes.set([Math.round(255*rain[k]),Math.round(255*wet[k]),Math.round(255*deck[k]),255],4*k);
  const read=field=>(x,y,seconds=0)=>{
    const u=((x-cumulusWind[0]*seconds)/showerPeriod+.5)*n-.5,v=((y-cumulusWind[1]*seconds)/showerPeriod+.5)*n-.5;
    const i=Math.floor(u),j=Math.floor(v),fx=u-i,fy=v-j,at=(a,b)=>field[((b%n)+n)%n*n+((a%n)+n)%n];
    return (at(i,j)*(1-fx)+at(i+1,j)*fx)*(1-fy)+(at(i,j+1)*(1-fx)+at(i+1,j+1)*fx)*fy;
  };
  const rainAt=read(rain);
  return {size:n,bytes,rain:rainAt,wetness:read(wet),deck:read(deck),near:read(near),
    // When the next shower crosses (x,y) after `from`: {enter,leave,middle} in shader seconds,
    // for a crossing of at least `least` seconds of solid rain; null if none comes within `span`.
    passage(x,y,from=0,least=40,span=5400){
      let enter=null;
      for(let t=from;t<from+span;t+=1){
        const raining=rainAt(x,y,t)>.5;
        if(raining&&enter===null)enter=t;
        if(!raining&&enter!==null){
          if(t-enter>=least&&enter>from)return {enter,leave:t,middle:(enter+t)/2};
          enter=null;
        }
      }
      return null;
    }};
}

// The splat shader's share (render.js binds the map and sets the uniforms per frame).
export const showerShader=`
// Rain showers (showers.js): r rain, g wetness of the ground with its drying trail,
// b the shower's cloud deck. The map repeats with the cumulus field and drifts with it.
uniform highp sampler2D showerMap;
// xy the map's place (the drift of the field, in periods), z one over the period,
// w the strength of the showers (0 without them: thunderstorm, snow, switched off).
uniform vec4 showers;
// At the eye: x the rain, y how much the showers' deck hides the sun, z the deck overhead, w flakes.
uniform vec4 showerEye;
// The floor of the clouds at the eye (cloud-floor.js): the deck hangs ${showerDeck} m above it.
uniform float showerFloor;
vec4 showerAt(vec2 xy){return textureLod(showerMap,xy*showers.z-showers.xy,0.);}
// The deck's shade of the sun at a point: where its ray to the sun meets the cloud base.
float showerShadeAt(vec3 at,vec3 sun){
  return showerAt(at.xy+sun.xy/max(sun.z,.12)*max(0.,showerFloor+${showerDeck}.-at.z)).b;
}
vec4 turnQ(vec4 a,vec4 b){return vec4(a.x*b.x-dot(a.yzw,b.yzw),a.x*b.yzw+b.x*a.yzw+cross(a.yzw,b.yzw));}
// The rainbow (addShowerSky): turns its arc, built round +z with its top towards +x, onto the
// point opposite the sun and shows it only against rain in the sun: the rain on the sight
// line below the cloud base, read at three places.
void placeRainbow(inout vec4 p,inout vec4 q,vec3 sun,bool dark){
  vec3 anti=-sun;
  float w=sqrt((1.+anti.z)*.5),turn=.5*atan(sun.y,sun.x+.000001);
  vec4 toAnti=vec4(w,-anti.y/(2.*w),anti.x/(2.*w),0.),about=vec4(cos(turn),0.,0.,sin(turn));
  vec4 both=turnQ(toAnti,about);
  p.xyz=p.xyz+2.*cross(both.yzw,cross(both.yzw,p.xyz)+both.x*p.xyz);
  q=turnQ(both,q);
  vec3 dir=normalize(p.xyz);
  float reach=min(650.,max(0.,showerFloor+${showerDeck}.-eye.z)/max(dir.z,.03)),path=0.;
  for(int i=0;i<3;i++)path+=showerAt(eye.xy+dir.xy*reach*(float(i)+.5)/3.).r;
  // A low sun makes the bow; above ${rainbowAngle} degrees it lies below the horizon anyway.
  float low=smoothstep(.0,.07,sun.z)*(1.-smoothstep(.60,.67,sun.z));
  p.w*=showers.w*(dark?0.:1.)*low*(1.-exp(-path*reach*.0045))*(1.-.9*showerEye.y)*step(-.02,dir.z);
}
`;

// The showers' fixed sky splats, added once to the sky (world.js makeSky):
//   rain shafts  grey veils and slanted streaks hanging from the cloud base to the ground under
//                every shower, in the frame of the cumulus field (they drift and repeat with it)
//   rainbow      an arc of small splats in six colours, 42 degrees round the point
//                opposite the sun (placeRainbow turns it there and gates it by the rain)
export function addShowerSky(sky,map=makeShowerMap()){
  const rand=random(40977),veil=rgb('77808c'),streak=rgb('8d97a3');
  // The rain lags behind its cloud: a shaft leans back against the wind towards the ground.
  const lean=g=>[-g*along[0],-g*along[1]];
  let shafts=0;
  const scatter=(spacing,add)=>{
    const n=Math.round(showerPeriod/spacing);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const x=(i+rand(.1,.9))*spacing-showerPeriod/2,y=(j+rand(.1,.9))*spacing-showerPeriod/2,r=map.rain(x,y);
      const dice=rand(0,1);
      if(r>.18&&dice<.35+.65*r){add(x,y,r);shafts++}
    }
  };
  scatter(46,(x,y,r)=>{
    const [gx,gy]=lean(rand(.22,.34));
    sky.add(x,y,rand(50,60),rand(34,52),rand(28,44),rand(40,48),shade(veil,rand(.9,1.08)),rand(0,TAU),.10+.17*r,1,gx,gy,M.showerShaft);
  });
  scatter(19,(x,y,r)=>{
    const [gx,gy]=lean(rand(.20,.40)),tall=rand(30,46);
    sky.add(x,y,rand(46,64),rand(4.5,9),rand(4,7.5),tall,shade(streak,rand(.82,1.12)),rand(0,TAU),(.10+.20*r)*rand(.6,1),1,gx,gy,M.showerShaft);
  });
  // Red outside, violet inside; each band about 0.38 degrees wide, on a sphere of 1000 m.
  const bands=['ff3b30','ff8a1f','ffe14a','58d35a','3a8dff','8a5cf0'].map(rgb),segments=96,span=200*Math.PI/180;
  bands.forEach((colour,b)=>{
    const polar=(rainbowAngle+.4-.38*b)*Math.PI/180,ring=1000*Math.sin(polar);
    for(let k=0;k<segments;k++){
      const a=-span/2+span*(k+.5)/segments;
      sky.add(ring*Math.cos(a),ring*Math.sin(a),1000*Math.cos(polar),ring*span/segments*.62,3.6,3.6,colour,a+Math.PI/2,.16,1,0,0,M.rainbow);
    }
  });
  return {shafts,rainbow:bands.length*segments};
}

// One per renderer: the map as a texture on its own unit, and the frame's uniforms.
export const showerUnit=11;
export function makeShowerFeed(){
  const map=makeShowerMap();
  let texture=null;
  return {map,
    // Binds the map to its unit; every shader that reads it samples that unit.
    bind(gl){
      gl.activeTexture(gl.TEXTURE0+showerUnit);
      if(!texture){
        texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,map.size,map.size,0,gl.RGBA,gl.UNSIGNED_BYTE,map.bytes);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
      }else gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.activeTexture(gl.TEXTURE0);
    },
    // [offset x, offset y, 1/period, strength]: a shader reads the map at xy*z - offset.
    place(seconds,strength){
      const part=v=>{const t=v*seconds/showerPeriod;return t-Math.floor(t)};
      return [part(cumulusWind[0])-.5,part(cumulusWind[1])-.5,1/showerPeriod,strength];
    },
    // The showers at the eye: rain, the deck's shade of the sun, the deck overhead, rain near by.
    // floor: the floor of the clouds there (cloud-floor.js), above which the deck hangs at
    // showerDeck; an eye that has climbed over the deck is out of its rain and shade.
    at(eye,sun,seconds,strength,floor=0){
      if(!strength)return [0,0,0,0];
      const deck=floor+showerDeck,reach=Math.max(0,deck-eye[2])/Math.max(sun[2],.12);
      const below=1-Math.min(1,Math.max(0,(eye[2]-deck)/60));
      if(!(below>0))return [0,0,0,0];
      return [map.rain(eye[0],eye[1],seconds),map.deck(eye[0]+sun[0]*reach,eye[1]+sun[1]*reach,seconds),
        map.deck(eye[0],eye[1],seconds),map.near(eye[0],eye[1],seconds)].map(v=>v*strength*below);
    }};
}
