// The drawn surface of the inland waters (waters.js).
//
// The surface is carried by flat splats on its own layer, laid once on a 6 m grid over
// every water. Each carrier draws the water of its own square of that grid, so exactly one
// of the overlapping carriers fills a pixel. They are drawn after the ground in a stage of
// their own that tests and writes depth: the bed shows through and whatever stands in the
// water is cut at the water line. What a pixel shows is
// worked out per pixel from the same fields that carve the valleys and float the boat,
// read as a texture (level, depth, current; sky line, white water, kind of water):
//   - the sight line meets the water level of that place; no water where the bed is dry
//   - depth colour: the bed through clear shallows, the body of the water in the deep
//   - ripples that run with the wind and its gusts; streaks, eddies and foam that drift
//     with the current; standing white water where the map says the river falls
//   - the sky mirrored by Fresnel, with the banks, trees and bridges standing dark in it
//     (the sky line around the water is baked into the texture), the sun's glitter path,
//     the moon and the lamps of the bridges at night, rain rings, ice along the shores
//     when snow lies
// Nothing is added over time; the cost of a frame is the pixels the water covers.
import {waterRegions} from './waters.js';
import {M} from './materials.js';
import {skyDomeShader} from './lighting.js';
import {finishSteps} from './engine/steps.js';

export const waterLayer=13,waterUnit=12,waterLampLimit=12;
// (The pitch is a whole number of cells of the fields, which are 2 m.)
const pitch=6,skylineLevels=4;

// The carriers. Returns how many were laid.
export function addWaterSurface(...args){return finishSteps(addWaterSurfaceSteps(...args))}
export function* addWaterSurfaceSteps(land){
  let count=0;
  waterRegions().forEach((r,index)=>{
    const cells=Math.max(1,Math.round(pitch/r.step)),reach=Math.ceil(cells*.75);
    for(let j=0;j<r.ny;j+=cells)for(let i=0;i<r.nx;i+=cells){
      let wet=false,lo=Infinity,hi=-Infinity;
      for(let b=Math.max(0,j-reach);b<=Math.min(r.ny-1,j+reach);b++)for(let a=Math.max(0,i-reach);a<=Math.min(r.nx-1,i+reach);a++){
        const k=b*r.nx+a;
        if(r.level[k]>r.target[k]){wet=true;lo=Math.min(lo,r.level[k]);hi=Math.max(hi,r.level[k])}
      }
      if(!wet)continue;
      // Where the surface falls (a weir, the waterfall) the carrier is as thick as the fall.
      land.add(r.x0+i*r.step,r.y0+j*r.step,(lo+hi)*.5,pitch*.68,pitch*.68,Math.max(hi-lo>.02?.3:.06,(hi-lo)*.7),[.2,.3,.3],0,.98,waterLayer,0,0,
        M.inlandWater+(index+.5)/8);
      count++;
    }
  });
  return count;
}

// The fields as two float textures, one region under the other: A = level, depth, current
// x, y; B = sky line [absolute height of ground, trees and structures], white water,
// kind of water (0 lake .. 1 tarn), share of green in the sky line.
// skyline(x, y) -> [height, green] is sampled on every second cell around the water.
export function makeWaterMaps(skyline=null){
  const regions=waterRegions(),width=Math.max(...regions.map(r=>r.nx)),gap=2;
  let rows=0;const first=regions.map(r=>{const at=rows;rows+=r.ny+gap;return at});
  const a=new Float32Array(width*rows*4),b=new Float32Array(width*rows*4);
  regions.forEach((r,index)=>{
    const tone=index?1:null;
    for(let j=0;j<r.ny;j++)for(let i=0;i<r.nx;i++){
      const k=j*r.nx+i,o=4*((first[index]+j)*width+i);
      a[o]=r.level[k];a[o+1]=r.level[k]-r.target[k];a[o+2]=r.flowX[k];a[o+3]=r.flowY[k];
      b[o]=r.target[k];b[o+1]=r.foam[k];b[o+2]=tone??r.tone[k];b[o+3]=0;
    }
    // The texture repeats its last column and row into the gap, so the filter finds no hole.
    for(let j=0;j<r.ny;j++)for(let i=r.nx;i<Math.min(width,r.nx+2);i++)for(let c=0;c<4;c++){
      const o=4*((first[index]+j)*width+i);a[o+c]=a[o-4+c];b[o+c]=b[o-4+c];
    }
    if(skyline)for(let j=0;j<r.ny;j+=2)for(let i=0;i<r.nx;i+=2){
      // Only where the water can mirror it: within 70 m of a shore.
      const k=j*r.nx+i;
      if(r.shore[k]<-70||r.shore[k]>90)continue;
      const [height,green]=skyline(r.x0+i*r.step,r.y0+j*r.step);
      for(let dj=0;dj<2&&j+dj<r.ny;dj++)for(let di=0;di<2&&i+di<r.nx;di++){
        const o=4*((first[index]+j+dj)*width+i+di);b[o]=Math.max(b[o],height);b[o+3]=green;
      }
    }
  });
  // Coarser levels of B hold the mean sky line of the cells they cover: a sight line's mirror
  // image that is followed in long steps finds a row of trees as a lower, softer band.
  const levels=[b];let w=width,h=rows;
  for(let l=1;l<=skylineLevels;l++){
    const src=levels[l-1],sw=w,sh=h;w=Math.max(1,sw>>1);h=Math.max(1,sh>>1);
    const dst=new Float32Array(w*h*4);
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const o=4*(j*w+i);
      for(let dj=0;dj<2;dj++)for(let di=0;di<2;di++){
        const q=4*(Math.min(sh-1,2*j+dj)*sw+Math.min(sw-1,2*i+di));
        for(let c=0;c<4;c++)dst[o+c]+=src[q+c]*.25;
      }
    }
    levels.push(dst);
  }
  return {width,rows,a,b,levels,boxes:regions.flatMap((r,i)=>[r.x0,r.y0,1/r.step,first[i]]),sizes:regions.flatMap(r=>[r.nx,r.ny])};
}
// Binds the maps to their units; made at the first use.
export function makeWaterFeed(skyline=null){
  let textures=null,maps=null;
  const data=()=>maps??=makeWaterMaps(skyline);
  return {
    get boxes(){return data().boxes},get sizes(){return data().sizes},get texel(){return [1/data().width,1/data().rows]},
    bind(gl){
      if(!textures){
        const m=data();
        const whole=!!gl.getExtension?.('OES_texture_float_linear');
        textures=[m.a,m.b].map((pixels,i)=>{
          const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+waterUnit+i);gl.bindTexture(gl.TEXTURE_2D,t);
          // The levels need the whole float: a half float steps by 16 mm at 20 m of height, and a
          // falling stream would show its level as stairs. (Without filtered float textures the
          // half float stays, stairs and all.)
          gl.texImage2D(gl.TEXTURE_2D,0,!i&&whole?gl.RGBA32F:gl.RGBA16F,m.width,m.rows,0,gl.RGBA,gl.FLOAT,pixels);
          if(i)for(let l=1;l<m.levels.length;l++)gl.texImage2D(gl.TEXTURE_2D,l,gl.RGBA16F,Math.max(1,m.width>>l),Math.max(1,m.rows>>l),0,gl.RGBA,gl.FLOAT,m.levels[l]);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,i?m.levels.length-1:0);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,i?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
          return t;
        });
        maps.a=maps.b=maps.levels=null;
      }else textures.forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+waterUnit+i);gl.bindTexture(gl.TEXTURE_2D,t)});
      gl.activeTexture(gl.TEXTURE0);
    }};
}
// The lamps the water mirrors at night: the nearest of a fixed list, written into `out`
// (x, y, z, strength; a negative strength is a red lamp). Returns their number.
export function nearestLamps(lamps,eye,out){
  let n=0;
  for(const lamp of lamps){
    const d=(lamp[0]-eye[0])**2+(lamp[1]-eye[1])**2;
    if(d>420*420)continue;
    // Keep the nearest: replace the farthest kept lamp once the list is full.
    let slot=n;
    if(n===waterLampLimit){
      let far=-1;slot=-1;
      for(let i=0;i<n;i++){const e=(out[4*i]-eye[0])**2+(out[4*i+1]-eye[1])**2;if(e>d&&e>far){far=e;slot=i}}
      if(slot<0)continue;
    }else n++;
    out[4*slot]=lamp[0];out[4*slot+1]=lamp[1];out[4*slot+2]=lamp[2];out[4*slot+3]=lamp[3];
  }
  return n;
}

// Vertex stage: marks the carriers (their material's fraction names the region).
export const waterVertexDeclarations=`
flat out int waterKind;
flat out vec2 waterNode;`;
export const waterVertexSource=`
  waterKind=int(surface.a)==M_inlandWater?1+int(fract(surface.a)*8.):0;
  waterNode=p.xy;`;

// Fragment stage. Needs eye, forwardDir, rightDir, upDir, viewport, focal, seconds, storm.
export const waterFragmentShader=`
flat in int waterKind;
flat in vec2 waterNode;
uniform highp sampler2D waterMap,waterMapB;
// Per region: x0, y0, 1/step, first row of the region in the maps; its width and height in cells.
uniform vec4 waterBox[2];
uniform vec2 waterSize[2];
uniform vec2 waterTexel;
uniform vec4 waterLamps[${waterLampLimit}];
uniform int waterLampCount;
uniform vec3 sunDirection;
uniform vec2 snow;
// (night, litSun, litSky and litSwitch are declared before this by primitive.js.)
uniform vec4 litLevel;
${skyDomeShader}
float waterHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float waterNoise(vec2 p){
  // (Quintic, so that slopes taken from it show no creases along its lattice.)
  vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(waterHash(i),waterHash(i+vec2(1,0)),f.x),mix(waterHash(i+vec2(0,1)),waterHash(i+vec2(1,1)),f.x),f.y);
}
vec2 waterUV(int region,vec2 xy){
  vec4 box=waterBox[region];
  vec2 cell=clamp((xy-box.xy)*box.z,vec2(0),waterSize[region]-1.);
  return (cell+vec2(.5,.5+box.w))*waterTexel;
}
// The colour of the water's body and how fast it hides the bed [1/m], by its kind:
// 0 the lake, .15 the stream, .33 the river, .66 the estuary, 1 the tarn.
vec3 waterBody(float tone,out float murk){
  vec3 c=mix(vec3(.052,.172,.200),vec3(.135,.200,.140),smoothstep(0.,.33,tone));
  c=mix(c,vec3(.105,.400,.430),smoothstep(.33,.66,tone));
  c=mix(c,vec3(.040,.165,.205),smoothstep(.66,1.,tone));
  murk=mix(mix(mix(.50,.85,smoothstep(0.,.33,tone)),.75,smoothstep(.33,.66,tone)),.42,smoothstep(.66,1.,tone));
  return c;
}
// The wet bed under the water by its kind: mud in the lake, gravel in the stream, silt in the
// river, sand in the estuary, rock in the tarn. Deeper than a hand it stands for the ground
// behind, which the country far from the car draws too coarsely to show through.
vec3 waterBed(float tone){
  vec3 c=mix(vec3(.20,.18,.13),vec3(.34,.31,.26),smoothstep(0.,.15,tone));
  c=mix(c,vec3(.25,.22,.16),smoothstep(.15,.33,tone));
  c=mix(c,vec3(.60,.53,.38),smoothstep(.33,.66,tone));
  return mix(c,vec3(.33,.33,.32),smoothstep(.66,1.,tone))*.7;
}
// Fills pixel, thickness and depth with the water seen through this pixel, or discards it.
void waterPixel(float start){
  vec3 ray=forwardDir+(rightDir*(gl_FragCoord.x-viewport.x*.5)+upDir*(gl_FragCoord.y-viewport.y*.5))/focal;
  int region=waterKind-1;
  if(abs(ray.z)<.00002)discard;
  // The sight line meets the surface where its height equals the level of the place it has
  // reached. The level falls along a stream, steeply in a cascade: the meeting point is found
  // by the secant of the line's height above the water, and a line that finds none shows none.
  float t=start;vec4 w=textureLod(waterMap,waterUV(region,eye.xy+t*ray.xy),0.);
  float before=t,gap=eye.z+t*ray.z-w.x;
  t=(w.x-eye.z)/ray.z;
  if(t<=0.)discard;
  for(int i=0;i<6;i++){
    w=textureLod(waterMap,waterUV(region,eye.xy+t*ray.xy),0.);
    float now=eye.z+t*ray.z-w.x;
    if(abs(now)<.00002||abs(t-before)<.00002||abs(now-gap)<.000001)break;
    float next=t-now*(t-before)/(now-gap);
    before=t;gap=now;t=next;
    if(t<=0.)discard;
  }
  vec3 P=eye+t*ray;
  // Every carrier that covers this pixel finds the same place; the one whose square of the
  // grid it lies in draws it. (The depth test alone would let two of them through wherever
  // their distances differ in the last digit, and the water would be laid on twice.)
  vec2 own=abs(P.xy-waterNode);
  if(max(own.x,own.y)>${(pitch/2+.001).toFixed(3)})discard;
  w=textureLod(waterMap,waterUV(region,P.xy),0.);
  vec4 box=waterBox[region];
  vec2 cell=(P.xy-box.xy)*box.z;
  // (Nor is a surface seen from below its own level: the ground is in the way.)
  if(abs(P.z-w.x)>.05+.004*t||eye.z<w.x||w.y<=0.||cell.x<0.||cell.y<0.||cell.x>waterSize[region].x-1.||cell.y>waterSize[region].y-1.)discard;
  float depth=w.y,range=t*length(ray),flat_=length(P.xy-eye.xy);
  vec4 around=textureLod(waterMapB,waterUV(region,P.xy),0.);
  // Where the water drops over a ledge the fall's own splats show it (bank-life.js).
  if(around.g>1.5)discard;
  vec3 V=ray/length(ray);
  vec2 flow=w.zw;float speed=length(flow);
  bool raining=storm.x>.5,overcast=raining||snow.y>.5;

  // Ripples of the wind: five trains of short waves around the wind's direction, stronger
  // inside the gusts that wander over the water, fading with distance (the far water shows
  // their sum as roughness instead).
  vec2 wind=raining?vec2(.942,-.336):vec2(.955,.295);
  float gust=smoothstep(.28,.74,.7*waterNoise(P.xy*.031-wind*seconds*.045)+.3*waterNoise(P.xy*.097-wind*seconds*.11+7.3));
  float still=1.-smoothstep(.05,.5,speed);
  float breeze=(raining?1.25:.42+.3*around.b*around.b)*(.22+.78*gust)*smoothstep(.02,.4,depth);
  vec2 slope=vec2(0);
  // A wave is drawn only where a pixel resolves it: seen flat, a pixel covers metres of water
  // along the sight line, and a train of waves across it would only flicker.
  float across_=range/focal,along_=across_/max(abs(V.z),.03);
  vec2 sight=normalize(ray.xy+vec2(.00001,0));
  const float waveLength[5]=float[5](3.4,2.1,1.25,.74,.43),waveTurn[5]=float[5](.22,-.62,1.0,-1.35,.05);
  float unresolved=0.;
  for(int i=0;i<5;i++){
    vec2 dir=vec2(cos(waveTurn[i])*wind.x-sin(waveTurn[i])*wind.y,sin(waveTurn[i])*wind.x+cos(waveTurn[i])*wind.y);
    float k=6.2832/waveLength[i],covered=mix(across_,along_,abs(dot(dir,sight)));
    float near=clamp(1.5-6.5*covered/waveLength[i],0.,1.);
    unresolved+=1.-near;
    if(near<=0.)continue;
    // The trains come in groups: each has its own patches that drift with it.
    // (short along the crest, so no crest runs on like a ruled line).
    vec2 crest=vec2(-dir.y,dir.x);
    float group=.15+1.7*waterNoise(vec2(dot(P.xy,dir)/(waveLength[i]*4.2)-seconds*.31,dot(P.xy,crest)/(waveLength[i]*1.7))+float(i)*13.1);
    float phase=dot(dir,P.xy)*k-sqrt(9.81*k)*seconds+7.*waterNoise(P.xy*.23/sqrt(waveLength[i])+float(i)*9.7);
    slope+=dir*(.030*near*breeze*group)*cos(phase);
  }
  // Small cat's paws without direction, between the trains.
  if(across_<.05){
    vec2 q=P.xy*3.1+wind*seconds*.9;
    float n0=waterNoise(q);
    vec2 q2=P.xy*7.3-wind*seconds*1.3+5.1;float n1=waterNoise(q2);
    slope+=(vec2(waterNoise(q+vec2(.35,0))-n0,waterNoise(q+vec2(0,.35))-n0)*.05
      +vec2(waterNoise(q2+vec2(.35,0))-n1,waterNoise(q2+vec2(0,.35))-n1)*.02)*breeze*clamp(1.-across_/.05,0.,1.);
  }
  // The current: streaks and boils that drift downstream. Two copies of the pattern, half
  // a cycle apart, are cross-faded so it flows on without ever jumping back.
  float streak=0.,churn=0.;
  if(speed>.03){
    vec2 along=flow/speed,across=vec2(-along.y,along.x);
    for(int i=0;i<2;i++){
      float cycle=fract(seconds*.22+.5*float(i)),share=1.-abs(2.*cycle-1.);
      vec2 q=P.xy-flow*(cycle-.5)*4.5;
      vec2 c=vec2(dot(q,along)*.33,dot(q,across)*1.45)+float(i)*17.;
      float n=waterNoise(c)+.5*waterNoise(c*2.7+3.1),side=waterNoise(c+vec2(0,.2))+.5*waterNoise((c+vec2(0,.2))*2.7+3.1);
      slope+=across*share*(side-n)*(.07+.08*min(speed,2.))*clamp(1.-range/160.,0.,1.);
      streak+=share*n;
      churn+=share*(waterNoise(q*2.1+float(i)*5.)+.6*waterNoise(q*5.3));
    }
  }
  // Rain: rings that widen and fade, each in its own cell of the surface.
  float ring=0.;
  if(raining&&range<70.){
    vec2 at=P.xy/.62,id=floor(at);
    float seed=waterHash(id),age=fract(seconds*(.9+.7*seed)+seed*7.);
    vec2 rel=fract(at)-.5-(vec2(waterHash(id+3.7),waterHash(id+9.1))-.5)*.34;
    float dr=length(rel)-.33*age,band=exp(-dr*dr*900.)*(1.-age)*clamp(1.-range/70.,0.,1.);
    slope+=normalize(rel+.0001)*band*.9*sign(dr);ring=band;
  }
  vec3 N=normalize(vec3(-slope,1.));
  float cosine=max(dot(-V,N),0.);
  vec3 R=reflect(V,N);R.z=abs(R.z)+.015;R=normalize(R);
  // Far away the ripples blur into a rough sheen: the mirror is weaker and brighter there.
  float rough=clamp(unresolved*.2,0.,1.)*breeze;
  float fresnel=min(.02+.98*pow(1.-cosine,5.),.92)*(1.-.35*rough);

  // The mirror: the sky by its dome, drifting cloud banks, and the banks, trees and bridges
  // that stand above the sight line's mirror image (six steps out along it).
  vec3 sun=normalize(sunDirection);
  float day=night?.075:clamp(litLevel.x,.2,1.15);
  vec3 sky=night?mix(vec3(.105,.130,.185),vec3(.030,.045,.085),smoothstep(.02,.7,R.z)):skyDome(R,sun,.4);
  if(!night&&!overcast){
    vec2 over=R.xy/max(R.z,.09)*140.+vec2(2.85,.88)*seconds;
    float bank=smoothstep(.5,.78,.62*waterNoise(over*.0042)+.38*waterNoise(over*.0113+4.));
    sky=mix(sky,vec3(.93,.93,.90)*min(1.,.55+.5*litLevel.x),.6*bank*smoothstep(.05,.3,R.z));
  }
  vec2 out2=normalize(R.xy+vec2(.00001,0));float climb=R.z/max(length(R.xy),.0001),hidden=0.,green=0.;
  const float stride[9]=float[9](2.5,6.,11.,19.,31.,50.,80.,130.,220.),coarse[9]=float[9](0.,.4,1.,1.7,2.3,3.,3.6,4.,4.);
  for(int i=0;i<9;i++){
    vec4 m=textureLod(waterMapB,waterUV(region,P.xy+out2*stride[i]),coarse[i]);
    float above=smoothstep(-.25,.9+.05*stride[i],m.r-(P.z+climb*stride[i]))*(i>6?.8:1.);
    if(above>hidden){hidden=above;green=m.a;}
  }
  // Leaves in the mirror: lighter and darker patches, drawn out along the sight line by the ripples.
  float foliage=.75+.5*waterNoise(vec2(dot(P.xy,vec2(-out2.y,out2.x))*.9,dot(P.xy,out2)*.22));
  vec3 land=night?vec3(.012,.015,.018):mix(vec3(.42,.37,.29),vec3(.21,.29,.13)*foliage,green)*day*(1.-.25*rough);
  vec3 mirror=mix(sky,land,.93*hidden);

  // The body of the water and the bed through it.
  float murk;vec3 body=waterBody(around.b,murk)*day*mix(vec3(1),sky/max(.5,max(sky.r,max(sky.g,sky.b))),.25);
  float refracted=sqrt(1.-(1.-cosine*cosine)/1.77);
  float veil=1.-exp(-murk*depth/max(refracted,.35));
  // Fast water over a shallow bed and the flow lines carry light streaks.
  body*=1.+.35*smoothstep(.35,1.4,speed)*(streak/1.5-.5);
  // Under even a finger of water the bed is wet and darker: the water line shows as an edge.
  // Within a hand's depth the ground itself shows through; deeper, the bed of its kind.
  float film=.25*smoothstep(.0,.07,depth),opaque=1.-exp(-3.2*depth);
  vec3 through=mix(waterBed(around.b)*day,body,veil);
  float cover=1.-(1.-opaque)*(1.-film);
  vec3 colour=through*cover*(1.-fresnel)+mirror*fresnel;
  float alpha=1.-(1.-cover)*(1.-fresnel);

  // The sun's glitter (the moon's at night) and the lamps over the water.
  // Near, single ripples flash; far away the unresolved ripples spread the glitter over a
  // wide path of sparkles, each much dimmer than the sun's image.
  float wide=clamp(rough*1.6+range/700.,0.,1.),gloss=mix(380.,74.,wide);
  float sparkle=mix(.55+.9*waterNoise(P.xy*1.7+seconds*.7),1.,clamp(max(wide,across_/.09),0.,1.));
  float glint=pow(max(dot(R,sun),0.),gloss)*(.35+.65*smoothstep(0.,.2,sun.z))*mix(1.,.2,wide)*sparkle;
  vec3 shine=night?vec3(.50,.56,.68)*.55*glint:pow(max(litSun,vec3(0)),vec3(1./2.2))*2.4*glint;
  if(night)for(int i=0;i<waterLampCount;i++){
    vec4 lamp=waterLamps[i];vec3 to=lamp.xyz-P;float far=length(to);
    float spot=pow(max(dot(R,to/far),0.),70.)*abs(lamp.w)/(1.+.0011*far*far);
    shine+=(lamp.w<0.?vec3(1.,.13,.09):vec3(1.,.80,.52))*spot;
  }
  colour+=shine;alpha=max(alpha,min(1.,max(shine.r,max(shine.g,shine.b))));

  // White water: where the river falls and over fast shallows, torn by the drifting pattern;
  // a thin line of froth where the current meets the bank; rain rings.
  // Where a pixel no longer resolves the torn pattern it shows its average.
  // The foam is torn into streaks that run with the current, never a closed white sheet.
  float torn=mix(.55*churn/1.6+.45*streak/1.5,.4,clamp(max(along_/.7,across_/.11),0.,1.));
  float white=min(around.g,1.),tear=mix(1.0,.3,white);
  float froth=smoothstep(tear,tear+.22,torn)*smoothstep(.0,.1,white);
  froth=max(froth,.5*smoothstep(.5,1.6,speed)*smoothstep(.14,.02,depth)*smoothstep(.75,1.2,churn));
  vec3 foam=vec3(.86,.89,.90)*min(1.,.25+.8*day);
  colour=mix(colour,foam,froth);alpha=mix(alpha,1.,froth);
  colour+=vec3(.5,.54,.58)*ring*day*.6;

  // Ice along the shores of still water when snow lies: thin and glassy at its edge.
  float ice=smoothstep(.05,.3,snow.x)*still*smoothstep(.75,.25,depth)*smoothstep(.3,.6,waterNoise(P.xy*.37)+.6*smoothstep(.5,.1,depth));
  if(ice>0.){
    vec3 frost=mix(vec3(.60,.67,.72),vec3(.86,.89,.92),waterNoise(P.xy*1.9))*min(1.,.3+.75*day);
    colour=mix(colour,mix(frost,mirror,.25*fresnel),ice);alpha=mix(alpha,.97,ice);
  }
  // Mist of the old kind, where the composite does not haze the frame.
  if(litSwitch.y<.5){
    float mist=1.-exp(-.00175*max(0.,t-12.));
    colour=mix(colour,(night?vec3(.039,.058,.086):vec3(.75,.78,.80))*alpha,mist);
  }
  // The water line is soft, and the water ends with the land at the edge of sight.
  float edge=smoothstep(0.,.035,depth)*(1.-smoothstep(525.,548.,flat_));
  // Towards the open sea the estuary hands over to the sea's own surface.
  if(region==0)edge*=1.-smoothstep(-34.,14.,P.x-(682.+26.*sin(P.y/129.)+10.*sin(P.y/52.)));
  if(edge<=.002)discard;
  pixel=vec4(colour*edge,alpha*edge);
  thickness=vec4(t*alpha*edge,alpha*edge,.5*alpha*edge,alpha*edge);
  gl_FragDepth=clamp(t/2400.,0.,1.);
}`;
export const waterFragmentClip=`
  if(waterKind>0){waterPixel(depth);return;}`;
