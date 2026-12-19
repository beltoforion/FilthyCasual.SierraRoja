// Surface data and one material shared by all water. The terrain and
// hydrology supply height, depth and current. No colour is assigned by
// location, water body or distance from a coastline.
import {surfaceDepthShader} from './surface-depth.js';
import {tsunamiGrid} from './tsunami-flow.js';
import {bankReach} from './river-bed.js';
import {boundaryField} from './water-boundary.js';
import {waterRegions} from './waters.js';
import {skyDomeShader} from './lighting.js';

const skylineLevels=4;
export const waterUnit=12,waterLampLimit=12;

// Each field occupies a rectangle in the same pair of textures.
// A = level, signed depth, current. B = skyline, foam, spare, foliage.
// Pack the tall, narrow edge alongside the more horizontal valleys.
export function makeWaterMaps(skyline=null,ground=null){
  const regions=[...waterRegions()],gap=2;
  let width=Math.max(...regions.map(r=>r.nx)),rows=0;
  const origins=regions.map(r=>{const at=rows;rows+=r.ny+gap;return [0,at]});
  if(ground){
    const edge=boundaryField(ground);
    regions.push(edge);origins.push([width+gap,0]);
    width+=gap+edge.nx;rows=Math.max(rows,edge.ny);
  }
  const a=new Float32Array(width*rows*4),b=new Float32Array(width*rows*4);
  regions.forEach((r,index)=>{
    const [left,top]=origins[index];
    for(let j=0;j<r.ny;j++)for(let i=0;i<r.nx;i++){
      const k=j*r.nx+i,o=4*((top+j)*width+left+i);
      a[o]=r.level[k];a[o+1]=r.shore[k]<-bankReach?-16:r.level[k]-r.target[k];a[o+2]=r.flowX[k];a[o+3]=r.flowY[k];
      b[o]=r.target[k];b[o+1]=r.foam[k];
    }
    if(skyline)for(let j=0;j<r.ny;j+=2)for(let i=0;i<r.nx;i+=2){
      // Only where the water can mirror it: within 70 m of a shore.
      const k=j*r.nx+i;
      if(r.shore[k]<-70||r.shore[k]>90)continue;
      const [height,green]=skyline(r.x0+i*r.step,r.y0+j*r.step);
      for(let dj=0;dj<2&&j+dj<r.ny;dj++)for(let di=0;di<2&&i+di<r.nx;di++){
        const o=4*((top+j+dj)*width+left+i+di);b[o]=Math.max(b[o],height);b[o+3]=green;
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
  return {width,rows,a,b,levels,origins:new Map(regions.map((r,i)=>[r,origins[i]])),
    boxes:regions.flatMap((r,i)=>[r.x0,r.y0,1/r.step,origins[i][1]]),
    sizes:regions.flatMap((r,i)=>[r.nx,r.ny,origins[i][0]]),
    bounds:regions.flatMap(r=>r.bounds??[r.x0,r.y0,r.x1,r.y1])};
}
// Binds the maps to their units; made at the first use.
export function makeWaterFeed(skyline=null,ground=null){
  let textures=null,maps=null,last=null,version=0;
  // Upload the changed bed and current in small river tiles. Replaying
  // the source tiles on a world reset also removes exposed side arms.
  const tile=new Float32Array(32*32*4);
  function refresh(gl,banks){
    const active=banks?.version?banks:null;
    if(active===last&&version===(active?.version??0))return;
    gl.activeTexture(gl.TEXTURE0+waterUnit);
    for(const [initial,live] of (active??last).fields){
      if(active&&last===active&&live.version<=version)continue;
      const f=active?live:initial,[left,top]=maps.origins.get(initial);
      for(const {x,y,w,h,version:updated} of live.blocks){
        if(active&&last===active&&updated<=version)continue;
        let at=0;
        for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
          const k=j*f.nx+i;
          tile[at++]=f.level[k];tile[at++]=initial.shore[k]<-bankReach?-16:f.level[k]-f.target[k];
          tile[at++]=f.flowX[k];tile[at++]=f.flowY[k];
        }
        gl.texSubImage2D(gl.TEXTURE_2D,0,left+x,top+y,w,h,gl.RGBA,gl.FLOAT,tile);
      }
    }
    last=active;version=active?.version??0;
  }
  const data=()=>maps??=makeWaterMaps(skyline,ground);
  return {
    get bounds(){return data().bounds},get boxes(){return data().boxes},get sizes(){return data().sizes},get texel(){return [1/data().width,1/data().rows]},
    bind(gl,banks){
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
      refresh(gl,banks);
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

// The same footprint and texel centres for geometry and reflections.
export const waterAtlasShader=`
uniform vec4 waterBox[4],waterBounds[4];
uniform vec3 waterSize[4];
uniform vec2 waterTexel;
uniform highp int waterFields;
bool covers(int i,vec2 p){
  return all(greaterThanEqual(p,waterBounds[i].xy))&&all(lessThanEqual(p,waterBounds[i].zw));
}
vec2 waterUV(int i,vec2 p){
  vec4 box=waterBox[i];
  vec2 cell=clamp((p-box.xy)*box.z,vec2(0),waterSize[i].xy-1.);
  return (cell+vec2(waterSize[i].z,box.w)+.5)*waterTexel;
}`;

const {nx,ny,dx,x0,y0}=tsunamiGrid;
export const waterStateShader=`
uniform highp sampler2D previousState,nextState;
uniform highp float phase;
uniform bool evolving;
vec4 readState(ivec2 cell){
  return mix(texelFetch(previousState,cell,0),texelFetch(nextState,cell,0),phase);
}
// Match the two triangles used by the CPU surface and buoyancy queries.
// Do not let a high, dry corner cancel the rise in an adjacent
// channel. A submerged floodplain can also supply the same surface.
float bankDonor(vec4 v,float z){
  return float(v.y>.04&&abs(v.x-z)<.55+.025*v.y);
}
vec4 sampleState(vec2 p,float ref,out float lift){
  lift=0.;
  vec2 grid=(p-vec2(${x0}.,${y0}.))/${dx}.;
  if(!evolving||any(lessThan(grid,vec2(0)))||any(greaterThanEqual(grid,vec2(${nx-1}.,${ny-1}.))))return vec4(0,-16,0,0);
  ivec2 i=ivec2(grid);vec2 f=fract(grid);
  vec4 a=readState(i+ivec2(1,0)),b=readState(i+ivec2(0,1));
  float t=1.-f.x-f.y;
  vec4 c=readState(t>=0.?i:i+ivec2(1));
  vec3 w=t>=0.?vec3(f, t):vec3(1.-f.y,1.-f.x,-t);
  vec4 state=c*w.z+a*w.x+b*w.y;
  if(ref>0.&&state.y<.1&&state.x>ref+.035){
    float share=dot(w,vec3(bankDonor(a,state.x),bankDonor(b,state.x),bankDonor(c,state.x)));
    lift=(state.x-ref)*smoothstep(0.,.04,share);
  }
  return state;
}
vec4 sampleState(vec2 p){
  float unused;
  return sampleState(p,0.,unused);
}
`;

export const waterFragmentShader=`#version 300 es
precision highp float;
${surfaceDepthShader}
in vec3 where;
in float mobileShare;
${waterStateShader}
in vec4 water;
in vec4 details;
uniform vec3 eye,forwardDir,storm,litSun;
uniform float seconds,focal;
uniform bool night,aerial,fair;
uniform highp sampler2D waterMapB;
layout(location=0) out vec4 pixel;
layout(location=1) out vec4 thickness;
${waterAtlasShader}
uniform vec4 waterLamps[${waterLampLimit}];
uniform int waterLampCount;
uniform vec3 sunDirection;
uniform vec2 snow;
uniform vec4 litLevel;
${skyDomeShader}
float waterHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float waterNoise(vec2 p){
  // (Quintic, so that slopes taken from it show no creases along its lattice.)
  vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(waterHash(i),waterHash(i+vec2(1,0)),f.x),mix(waterHash(i+vec2(0,1)),waterHash(i+vec2(1,1)),f.x),f.y);
}
void main(){
  vec3 P=where,ray=P-eye;
  float t=dot(ray,forwardDir),range=length(ray),depth=water.x;
  vec3 surface=normalize(cross(dFdx(P),dFdy(P)));
  if(surface.z<0.)surface=-surface;
  if(depth<=.001||details.z>1.5||t<.06)discard;
  // Check the wet footprint even inside the aligned mesh. Only mixed banks
  // and outer triangles can bridge separate pools. Within one flooded cell,
  // unequal X and Y steps can cross its diagonal: a height difference there
  // is interpolation error, and discarding it cuts holes in steep waves.
  if(mobileShare>.001&&range>105.){
    vec4 local=sampleState(P.xy);
    bool checkLevel=mobileShare<.999||details.w>0.;
    if(local.y<.04||(checkLevel&&abs(P.z-local.x)>.55+.025*local.y))discard;
    depth=local.y;
  }
  bool below=dot(ray,surface)>0.;
  // The resolved wave slopes smooth out facets on the expanding grid.
  surface=normalize(mix(surface,normalize(vec3(-details.xy,1.)),smoothstep(.0001,.01,length(details.xy))));
  vec3 V=ray/range;
  vec2 flow=water.yz;
  float speed=length(flow);
  bool raining=storm.x>.5,overcast=raining||snow.y>.5;
  float exposure=smoothstep(.15,3.5,depth);
  float shear=speed/sqrt(9.81*max(.35,depth));
  float breaking=clamp(smoothstep(.012,.22,1.-surface.z)+smoothstep(.72,1.8,shear),0.,1.);

  // Ripples of the wind: five trains of short waves around the wind's direction, stronger
  // inside the gusts that wander over the water, fading with distance (the far water shows
  // their sum as roughness instead).
  vec2 wind=raining?vec2(.942,-.336):vec2(.955,.295);
  float gust=smoothstep(.28,.74,.7*waterNoise(P.xy*.031-wind*seconds*.045)+.3*waterNoise(P.xy*.097-wind*seconds*.11+7.3));
  float still=1.-smoothstep(.05,.5,speed);
  float breeze=(raining?1.25:.42+.3*exposure)*(.22+.78*gust)*smoothstep(.02,.4,depth);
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
  // The mesh supplies long waves and the slope of the local bed.
  vec3 N=normalize(surface+vec3(-slope,0.));
  if(below)N=-N;
  float cosine=clamp(dot(-V,N),0.,1.);
  vec3 R=reflect(V,N);R.z=abs(R.z)+.015;R=normalize(R);
  // Far away the ripples blur into a rough sheen: the mirror is weaker and brighter there.
  float rough=clamp(unresolved*.2,0.,1.)*breeze;
  float fresnel=min(.02+.98*pow(1.-cosine,5.),.92)*(1.-.35*rough);

  // The mirror: the sky by its dome, drifting cloud banks, and the banks, trees and bridges
  // that stand above the sight line's mirror image (six steps out along it).
  vec3 sun=normalize(sunDirection);
  float day=night?.075:clamp(litLevel.x,.2,1.15);
  vec3 sky=night?mix(vec3(.105,.130,.185),vec3(.030,.045,.085),smoothstep(.02,.7,R.z)):skyDome(R,sun,.4);
  if(!night&&!overcast&&!fair){
    vec2 over=R.xy/max(R.z,.09)*140.+vec2(2.85,.88)*seconds;
    float bank=smoothstep(.5,.78,.62*waterNoise(over*.0042)+.38*waterNoise(over*.0113+4.));
    sky=mix(sky,vec3(.93,.93,.90)*min(1.,.55+.5*litLevel.x),.6*bank*smoothstep(.05,.3,R.z));
  }
  vec2 out2=normalize(R.xy+vec2(.00001,0));float climb=R.z/max(length(R.xy),.0001),hidden=0.,green=0.;
  const float stride[9]=float[9](2.5,6.,11.,19.,31.,50.,80.,130.,220.),coarse[9]=float[9](0.,.4,1.,1.7,2.3,3.,3.6,4.,4.);
  for(int i=0;i<9;i++){
    vec2 sampleAt=P.xy+out2*stride[i];
    int region=-1;
    for(int j=0;j<waterFields;j++)if(covers(j,sampleAt)){region=j;break;}
    if(region<0)continue;
    vec4 m=textureLod(waterMapB,waterUV(region,sampleAt),coarse[i]);
    float above=smoothstep(-.25,.9+.05*stride[i],m.r-(P.z+climb*stride[i]))*(i>6?.8:1.);
    if(above>hidden){hidden=above;green=m.a;}
  }
  // Leaves in the mirror: lighter and darker patches, drawn out along the sight line by the ripples.
  float foliage=.75+.5*waterNoise(vec2(dot(P.xy,vec2(-out2.y,out2.x))*.9,dot(P.xy,out2)*.22));
  vec3 land=night?vec3(.012,.015,.018):mix(vec3(.42,.37,.29),vec3(.21,.29,.13)*foliage,green)*day*(1.-.25*rough);
  vec3 mirror=mix(sky,land,.93*hidden);

  // The body of the water and the bed through it.
  float suspended=smoothstep(.35,4.,speed)*(.25+.75*breaking);
  float murk=.52+1.15*suspended;
  vec3 body=mix(vec3(.055,.285,.32),vec3(.033,.15,.205),smoothstep(.7,7.,depth));
  body=mix(body,vec3(.32,.255,.16),.78*suspended);
  body*=day*mix(vec3(1),sky/max(.5,max(sky.r,max(sky.g,sky.b))),.25);
  float refracted=sqrt(1.-(1.-cosine*cosine)/1.77);
  float veil=1.-exp(-murk*depth/max(refracted,.35));
  // Fast water over a shallow bed and the flow lines carry light streaks.
  body*=1.+.35*smoothstep(.35,1.4,speed)*(streak/1.5-.5);
  // Under even a finger of water the bed is wet and darker: the water line shows as an edge.
  // Within a hand's depth the ground itself shows through; deeper, the bed of its kind.
  float film=.25*smoothstep(.0,.07,depth),opaque=1.-exp(-3.2*depth);
  vec3 through=mix(vec3(.21,.195,.145)*day,body,veil);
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
  float white=clamp(max(water.w,breaking),0.,1.),tear=mix(1.0,.3,white);
  float froth=smoothstep(tear,tear+.22,torn)*smoothstep(.0,.1,white);
  froth=max(froth,.5*smoothstep(.5,1.6,speed)*smoothstep(.14,.02,depth)*smoothstep(.75,1.2,churn));
  if(white>.001){
    // Warp the noise lattice and drift it with the current. A broad fast
    // front should carry streaks of air, with clear water between them.
    float bubbles=0.;
    for(int i=0;i<2;i++){
      float age=fract(seconds/1.6+.5*float(i));
      vec2 q=P.xy-flow*(age-.5)*1.6+wind*seconds*.21;
      vec2 warp=vec2(waterNoise(q*.23),waterNoise(q*.19+27.));
      bubbles+=(1.-abs(2.*age-1.))*(.46*waterNoise(q*.54+warp)+.34*waterNoise(q*1.43+2.*warp)+.20*waterNoise(q*3.71));
    }
    froth=max(froth,white*smoothstep(.56,.81,bubbles+.055*white)*.84);
  }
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
  if(!aerial){
    float mist=1.-exp(-.00175*max(0.,t-12.));
    colour=mix(colour,(night?vec3(.039,.058,.086):vec3(.75,.78,.80))*alpha,mist);
  }
  if(below){colour=body*.55+foam*froth*.14;alpha=.97;}
  float edge=smoothstep(.001,.055,depth);
  pixel=vec4(colour*edge,alpha*edge);
  thickness=vec4(t*alpha*edge,alpha*edge,.5*alpha*edge,alpha*edge);
  gl_FragDepth=surfaceDepth(t);
}`;
