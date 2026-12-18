// Prescribed rain fronts drift with the cumulus. They supply the water
// cycle and fixed-time preview scenes. In play, the renderer samples the
// resulting local weather, including condensation from evaporated water.
import {tsunamiGrid} from './tsunami-flow.js';
import {random,rgb,shade,TAU} from './cloud.js';
import {airTileSide,cumulusWind,dryingTime,showerRain,stormRain} from './water-air.js';
import {cloudFloorGLSL} from './cloud-floor.js';
import {M} from './materials.js';

// The period of the cumulus field (world.js makeSky) and the map's size in texels.
export const showerPeriod=2640,showerMapSize=256;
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
  const bytes=new Uint8Array(n*n*4);
  for(let k=0;k<n*n;k++)bytes.set([Math.round(255*rain[k]),Math.round(255*wet[k]),Math.round(255*deck[k]),0],4*k);
  const read=field=>(x,y,seconds=0)=>{
    const u=((x-cumulusWind[0]*seconds)/showerPeriod+.5)*n-.5,v=((y-cumulusWind[1]*seconds)/showerPeriod+.5)*n-.5;
    const i=Math.floor(u),j=Math.floor(v),fx=u-i,fy=v-j,at=(a,b)=>field[((b%n)+n)%n*n+((a%n)+n)%n];
    return (at(i,j)*(1-fx)+at(i+1,j)*fx)*(1-fy)+(at(i,j+1)*(1-fx)+at(i+1,j+1)*fx)*fy;
  };
  const rainAt=read(rain);
  return {size:n,bytes,rain:rainAt,wetness:read(wet),deck:read(deck),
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

// The mesh, splats and shafts read the same world coordinates. Disabling
// shower clouds (showers.w) does not erase the film left on the ground.
export const weatherMapShader=`
// R precipitation in shower units, G wet trail, B cloud cover, A local fog.
uniform highp sampler2D showerMap;
uniform vec4 showers;
vec4 showerAt(vec2 xy){return textureLod(showerMap,xy*showers.z-showers.xy,0.);}
float surfaceWetness(vec4 column,float snowPack,float fixedWet,float localGain){
  return (fixedWet+localGain*column.g)*(1.-clamp(snowPack,0.,1.));
}
`;

// One world-space base for the cloud underside, curtains, drops and shadows.
// Lowering the clouds into mist settles them onto the plain valley floor.
export const rainDeckShader=`
${weatherMapShader}
${cloudFloorGLSL}
uniform float cloudLift;
float cloudAltitude(vec2 xy,float built){
  vec2 floorZ=textureLod(cloudFloor,(xy-cloudFloorBox.xy)*cloudFloorBox.z,0.).rg;
  return mix(floorZ.y,floorZ.x,smoothstep(0.,.6,cloudLift))+built*cloudLift;
}
float rainBase(vec2 xy,vec4 column,float stormAmount){
  float deck=mix(${showerDeck}.-26.*column.b,60.,stormAmount);
  return cloudAltitude(xy,deck*(1.-column.a));
}
// Only fair-weather showers have direct sunlight to shade.
float showerShadeAt(vec3 at,vec3 sun){
  float height=rainBase(at.xy,showerAt(at.xy),0.)-at.z;
  if(height<=-60.)return 0.;
  vec2 xy=at.xy+sun.xy/max(sun.z,.12)*max(0.,height);
  return showerAt(xy).b*clamp(1.+height/60.,0.,1.);
}
`;

export const showerShader=`
${rainDeckShader}
// Drops use the exact column that received the water. Light and mist sample
// the same texture with linear filtering so column edges stay invisible.
float fallingRain(vec2 xy){
  ivec2 size=textureSize(showerMap,0);
  ivec2 tile=ivec2(floor((xy*showers.z-showers.xy)*vec2(size)));
  if(any(lessThan(tile,ivec2(0)))||any(greaterThanEqual(tile,size)))return 0.;
  return min(1.,texelFetch(showerMap,tile,0).r*${showerRain/stormRain});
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
  float reach=min(650.,max(0.,rainBase(eye.xy,showerAt(eye.xy),storm.x)-eye.z)/max(dir.z,.03)),path=0.;
  for(int i=0;i<3;i++)path+=showerAt(eye.xy+dir.xy*reach*(float(i)+.5)/3.).r;
  // A low sun makes the bow; above ${rainbowAngle} degrees it lies below the horizon anyway.
  float low=smoothstep(.0,.07,sun.z)*(1.-smoothstep(.60,.67,sun.z));
  p.w*=showers.w*(dark?0.:1.)*low*(1.-exp(-path*reach*.0045))*(1.-.9*showerShadeAt(eye,sun))*step(-.02,dir.z);
}
`;

// A reusable distribution of cloud bases and hanging rain in the moving
// cumulus frame. Only precipitating columns give them opacity. This also
// covers showers formed by condensation away from any prescribed front.
export function addShowerSky(sky){
  const rand=random(40977),veil=rgb('77808c'),streak=rgb('8d97a3'),base=rgb('89919d');
  const side=55,step=showerPeriod/side;
  for(let j=0;j<side;j++)for(let i=0;i<side;i++){
    const x=(i+rand(.08,.92))*step-showerPeriod/2,y=(j+rand(.08,.92))*step-showerPeriod/2;
    const a=rand(0,TAU),lean=rand(.14,.28);
    sky.add(x,y,showerDeck,rand(32,56),rand(28,48),rand(10,21),shade(base,rand(.85,1.16)),a,rand(.28,.57),1,0,0,M.rainCloud);
    sky.add(x,y,rand(48,63),rand(27,39),rand(25,36),rand(35,46),shade(veil,rand(.88,1.08)),a,
      rand(.17,.33),1,-lean*along[0],-lean*along[1],M.showerShaft);
    sky.add(x+rand(-18,18),y+rand(-18,18),rand(44,68),rand(5,11),rand(5,9),rand(32,45),
      shade(streak,rand(.85,1.1)),a,rand(.16,.33),1,-lean*along[0],-lean*along[1],M.showerShaft);
  }
  // Red outside, violet inside; each band about 0.38 degrees wide, on a sphere of 1000 m.
  const bands=['ff3b30','ff8a1f','ffe14a','58d35a','3a8dff','8a5cf0'].map(rgb),segments=96,span=200*Math.PI/180;
  bands.forEach((colour,b)=>{
    const polar=(rainbowAngle+.4-.38*b)*Math.PI/180,ring=1000*Math.sin(polar);
    for(let k=0;k<segments;k++){
      const a=-span/2+span*(k+.5)/segments;
      sky.add(ring*Math.cos(a),ring*Math.sin(a),1000*Math.cos(polar),ring*span/segments*.62,3.6,3.6,colour,a+Math.PI/2,.16,1,0,0,M.rainbow);
    }
  });
  return {shafts:2*side*side,bases:side*side,rainbow:bands.length*segments};
}

// One per renderer: the map as a texture on its own unit, and the frame's uniforms.
export const showerUnit=11;
// A square with a dry border lets all shader passes use the same world
// coordinates. The first column begins half a terrain cell before x0.
const {nx,ny,dx,x0,y0}=tsunamiGrid;
const size=Math.ceil(Math.max(nx,ny)/airTileSide)+2,span=size*airTileSide*dx;
const offset=p=>(p-dx*.5)/span-1/size;
export function makeShowerFeed(){
  const map=makeShowerMap(),pixels=new Float32Array(size*size*4);
  let texture,source,version;
  return {map,
    bind(gl,wave){
      const air=wave?.cycle?.air;
      gl.activeTexture(gl.TEXTURE0+showerUnit);
      texture??=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,texture);
      if(source!==(air??map)){
        source=air??map;version=-1;
        const wrap=air?gl.CLAMP_TO_EDGE:gl.REPEAT;
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap);
        if(air)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,size,size,0,gl.RGBA,gl.FLOAT,null);
        else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,map.size,map.size,0,gl.RGBA,gl.UNSIGNED_BYTE,map.bytes);
      }
      if(air&&version!==wave.airVersion){
        for(let i=0;i<air.rainRate.length;i++){
          const k=4*(1+i%air.width+(1+Math.floor(i/air.width))*size);
          pixels[k]=air.rainRate[i]/showerRain;
          pixels[k+1]=air.wetness[i];pixels[k+2]=air.cover[i];pixels[k+3]=air.fog[i];
        }
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,size,size,gl.RGBA,gl.FLOAT,pixels);
        version=wave.airVersion;
      }
      gl.activeTexture(gl.TEXTURE0);
    },
    place(seconds,strength){
      if(source&&source!==map)return [offset(x0),offset(y0),1/span,strength];
      const part=v=>{const t=v*seconds/showerPeriod;return t-Math.floor(t)};
      return [part(cumulusWind[0])-.5,part(cumulusWind[1])-.5,1/showerPeriod,strength];
    }};
}
