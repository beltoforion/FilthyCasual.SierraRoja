// A geometry clipmap. Each square advances by pairs of cells, so the
// finer square always fits exactly into a hole on the next coarser grid.
// Only the two entering strips need new terrain samples on a normal move.
import {assemblePace,assembleScale,assembleTimes} from './assemble.js';
import {weatherMapShader,showerUnit} from './showers.js';
import {sampleRoad,roadVertex,roadFragment} from './road-surface.js';
import {groundTint} from './world.js';
import {compileProgram,useProgram,uniformLocations} from './engine/gl.js';
import {bedDeclarations,bedUnit} from './tsunami-render.js';
import {terrainShadowGLSL,terrainShadowUnit} from './terrain-shadow.js';
import {impactFieldShader} from './meteor.js';
import {healShader,healTimes} from './heal.js';
import {trackSamples,trackCell} from './tracks.js';
import {lavaUnit,riftUnit,lavaReliefShader,lavaPlateShader} from './lava-shader.js';
import {riftProfileShader} from './rift.js';
import {fireUnit} from './fire-shader.js';
import {fireCell} from './fire.js';
import {makeStones} from './stone-mesh.js';
import {prepareRocks,rockShader} from './rock-mesh.js';
import {surfaceDepthShader} from './surface-depth.js';
import {valleyCoverage} from './yosemite.js';
import {volcanoSite} from './volcano.js';
import {rangeHeight} from './granite-range.js';

export const meshSteps=[.25,.5,1,2,4,8,16,32,64,128,256,512];
export const radius=64;
const side=2*radius+1,pitch=side+2,meshUnit=26,roadUnit=29;

// Case zero is a full centre. The other four index buffers differ only
// in the position of the cutout (one coarse cell in either dimension).
export function terrainIndices(which){
  const indices=[];
  const left=radius/2+((which-1)&1),bottom=radius/2+((which-1)>>1);
  for(let y=0;y<side-1;y++)for(let x=0;x<side-1;x++){
    if(which&&x>=left&&x<left+radius&&y>=bottom&&y<bottom+radius)continue;
    const a=x+y*side;
    indices.push(a,a+1,a+side,a+side,a+1,a+side+1);
  }
  return new Uint16Array(indices);
}

export function terrainLevel(step){
  const data=new Float32Array(pitch*pitch*4);
  let cx=Infinity,cy=Infinity;
  function update(x,y,sample){
    const u=2*Math.floor(x/(2*step)),v=2*Math.floor(y/(2*step));
    const dx=u-cx,dy=v-cy;
    if(!dx&&!dy)return false;
    cx=u;cy=v;
    const start=Math.max(0,-dx),end=Math.min(pitch,pitch-dx);
    // One guard sample around the entire square for centred normals.
    const add=(i,j)=>sample((cx+i-radius-1)*step,(cy+j-radius-1)*step,data,4*(j*pitch+i));
    for(let n=0;n<pitch;n++){
      const j=dy<0?pitch-1-n:n;
      if(j+dy<0||j+dy>=pitch||end<=start){
        for(let i=0;i<pitch;i++)add(i,j);
      }else{
        const from=(j+dy)*pitch+dx;
        data.copyWithin(4*(j*pitch+start),4*(from+start),4*(from+end));
        for(let i=0;i<start;i++)add(i,j);
        for(let i=end;i<pitch;i++)add(i,j);
      }
    }
    return true;
  }
  return {data,step,update,get cx(){return cx},get cy(){return cy},
    pattern(inner){return inner?1+inner.cx/2-cx+2*(inner.cy/2-cy):0}};
}

// Beyond the inner rings a road can fall entirely between two vertices.
// Bake coverage once, with a clear border for sampling outside the map.
export function roadMask(roads=[]){
  const paths=roads.filter(r=>!r.lane?.deck&&r.segments?.length);
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const path of paths)for(const {x,y,dx,dy} of path.segments){
    x0=Math.min(x0,x,x+dx);x1=Math.max(x1,x,x+dx);
    y0=Math.min(y0,y,y+dy);y1=Math.max(y1,y,y+dy);
  }
  if(!paths.length)return {width:2,height:2,box:[0,0,1,1],data:new Uint8Array(8)};
  x0-=16;y0-=16;
  const step=Math.max(2,(x1+16-x0)/2048,(y1+16-y0)/2048);
  const width=2*Math.ceil((x1+16-x0)/(2*step)),height=Math.ceil((y1+16-y0)/step);
  const data=new Uint8Array(width*height*2);
  for(const path of paths){
    const half=path.lane?.half??path.halfWidth??4.42,pad=half+step,dirt=path.lane?.dirt??0;
    for(const {x,y,dx,dy} of path.segments){
      const inv=1/(dx*dx+dy*dy||1);
      const left=Math.floor((Math.min(x,x+dx)-pad-x0)/step),right=Math.floor((Math.max(x,x+dx)+pad-x0)/step);
      const bottom=Math.floor((Math.min(y,y+dy)-pad-y0)/step),top=Math.floor((Math.max(y,y+dy)+pad-y0)/step);
      for(let j=bottom;j<=top;j++)for(let i=left;i<=right;i++){
        const u=x0+(i+.5)*step-x,v=y0+(j+.5)*step-y;
        const t=Math.max(0,Math.min(1,(u*dx+v*dy)*inv));
        const coverage=.5+(half-Math.hypot(u-t*dx,v-t*dy))/step;
        const k=2*(j*width+i),value=Math.round(255*Math.min(1,coverage));
        if(value>data[k]){data[k]=value;data[k+1]=Math.round(dirt*value)}
      }
    }
  }
  return {width,height,box:[x0,y0,1/(step*width),1/(step*height)],data};
}

// Soil hues change on a broader scale than the height and road profile.
// Reuse four-metre pigment samples in the fine rings.
function sampler(route){
  const cache=new Map();
  function colour(i,j){
    const key=i+1048576*j;
    let c=cache.get(key);
    if(!c){
      c=groundTint(4*i,4*j,route);
      if(cache.size>=65536)cache.clear();
      cache.set(key,c);
    }
    return c;
  }
  return (x,y,out,k)=>{
    const near=route.nearest(x,y);
    out[k]=route.ground(x,y,near);
    const i=Math.floor(x/4),j=Math.floor(y/4),a=x/4-i,b=y/4-j;
    const p=colour(i,j),q=a?colour(i+1,j):p,r=b?colour(i,j+1):p,s=a&&b?colour(i+1,j+1):r;
    let bits=0;
    for(let n=2;n>=0;n--){
      const v=(p[n]*(1-a)+q[n]*a)*(1-b)+(r[n]*(1-a)+s[n]*a)*b;
      bits=256*bits+Math.round(255*Math.min(1,Math.max(0,v)));
    }
    out[k+2]=bits;
    const granite=Math.max(valleyCoverage(x,y),Math.min(1,(rangeHeight(x,y)-28)/64));
    sampleRoad(route,near,x,y,out,k,granite);
  };
}

const common=`
precision highp float;
precision highp int;
uniform highp sampler2DArray cloud;
uniform int cloudRows;
uniform vec3 eye,forwardDir;
uniform int rockMode;
uniform vec4 weather;
uniform highp sampler2D terrain;
uniform highp sampler2D lavaMap;
uniform vec4 lavaArea,lavaRect;
uniform vec2 rift;
${riftProfileShader}
bool overLava(vec2 xy){
  return lavaArea.z>0.&&all(greaterThan(xy,lavaRect.xy))&&all(lessThan(xy,lavaRect.zw));
}
vec2 lavaUV(vec2 xy){return (xy-lavaArea.xy)*lavaArea.z/vec2(textureSize(lavaMap,0));}
`;
const vertex=`#version 300 es
${common}
uniform highp sampler2D fireMap;
layout(location=0) in vec3 position;
layout(location=1) in vec3 pigment;
layout(location=2) in vec3 rockNormal;
layout(location=3) in vec4 root;
layout(location=4) in vec4 pose;
layout(location=5) in vec4 albedo;
out float geology;
uniform vec4 grid,fireArea;
uniform vec3 rightDir,upDir;
uniform vec2 zoom,gridEye;
out vec3 where,soil,normal;
out vec4 changes;
out vec4 road;
out float dirtRoad;
out vec2 wheelOffsets;
${roadVertex}
${bedDeclarations}
${healShader}
${lavaReliefShader}
${impactFieldShader}
vec4 readCell(ivec2 cell){return texelFetch(terrain,cell+ivec2(1,1+int(grid.w)),0);}
vec4 project(vec3 p){
  vec3 delta=p-eye;
  float d=dot(delta,forwardDir);
  return vec4(vec2(dot(delta,rightDir),dot(delta,upDir))*zoom,d-.12,d);
}
void main(){
  if(rockMode!=0){
    where=position;soil=pigment;normal=rockNormal;road=vec4(32.,0.,-3.,0.);dirtRoad=0.;wheelOffsets=vec2(5.);
    changes=vec4(0,0,1,bedMoved?waterField(position.xy).a:weather.z);geology=0.;
    if(rockMode==2){
      mat2 turn=mat2(pose.xy,-pose.y,pose.x);
      where=root.xyz+root.w*vec3(turn*position.xy,position.z*pose.z);
      normal=normalize(vec3(turn*rockNormal.xy,rockNormal.z/pose.z));
      soil*=albedo.rgb;
      impactAt(root.xy,.35);
      where.z+=impactHeight;
      vec4 field=waterField(root.xy);
      where.z+=field.r;
      changes=vec4(0.,impactScorch,1.,max(pose.w,bedMoved?field.a:weather.z));
    }
    gl_Position=project(where);
    return;
  }
  ivec2 ij=ivec2(gl_VertexID%${side},gl_VertexID/${side});
  vec2 xy=grid.xy+(vec2(ij)-${radius}.)*grid.z;
  // Collapse the odd rows and columns onto the coarser grid before
  // reaching the boundary. All shared vertices sample identical data.
  vec2 range=abs(xy-gridEye)/grid.z;
  float blend=smoothstep(${radius-12}.,${radius-2}.,max(range.x,range.y));
  ivec2 parent=ij-(ij&ivec2(1));
  vec4 a=readCell(ij),b=readCell(parent);
  xy-=vec2(ij-parent)*grid.z*blend;
  float z=mix(a.x,b.x,blend);
  vec4 ra=roadDistances(a),rb=roadDistances(b);
  road=mix(ra,rb,blend);
  // Fold left/right before interpolation where the nearest axis changes.
  wheelOffsets=mix(vec2(abs(ra.y),floor(a.w/524288.)/6.),vec2(abs(rb.y),floor(b.w/524288.)/6.),blend);
  dirtRoad=mix(mod(a.w,2.),mod(b.w,2.),blend);
  geology=mix(mod(floor(a.w*.5),256.),mod(floor(b.w*.5),256.),blend)/255.;
  vec3 divs=vec3(1.,256.,65536.);
  soil=mix(mod(floor(a.z/divs),256.),mod(floor(b.z/divs),256.),blend)/255.;
  ivec2 e=ivec2(1,0);
  vec2 slope=vec2(readCell(ij+e).x-readCell(ij-e).x,readCell(ij+e.yx).x-readCell(ij-e.yx).x)/(2.*grid.z);
  vec4 water=waterField(xy);
  float sediment=water.r,pack=bedMoved?water.a:weather.z;
  z+=sediment;
  impactAt(xy,.35);
  z+=impactHeight;
  float keep=healWave.z<0.?1.:healKeep(healAge(xy),${healTimes.ground.toFixed(2)});
  // Match eruption.height, including the nearest cell's heat for crust relief.
  float depth=0.;
  if(overLava(xy)){
    vec2 cell=(xy-lavaArea.xy)*lavaArea.z;
    if(all(greaterThanEqual(cell,vec2(.5)))&&all(lessThan(cell,vec2(textureSize(lavaMap,0))-.5))){
      depth=textureLod(lavaMap,lavaUV(xy),0.).r;
      if(depth>.4){
        float hot=texelFetch(lavaMap,ivec2(cell),0).g;
        float deep=smoothstep(.4,3.,depth)*(1.-smoothstep(.2,.4,hot));
        if(deep>.01)depth=max(depth+lavaRelief(xy-lavaArea.xy)*deep,.6*depth);
      }
    }
  }
  z+=keep*(depth-riftProfile(xy,rift.x).z);
  float burnt=impactScorch;
  if(fireArea.z>0.){
    ivec2 p=ivec2(floor((xy-fireArea.xy)*fireArea.z));
    if(all(greaterThanEqual(p,ivec2(0)))&&all(lessThan(p,textureSize(fireMap,0))))
      burnt=max(burnt,step(.001,texelFetch(fireMap,p,0).b));
  }
  changes=vec4(sediment,burnt,keep,pack);
  if(impactCore>.4)road.x=8.;
  normal=normalize(vec3(-slope-impactSlope,1));
  where=vec3(xy,z);
  gl_Position=project(where);
}`;

const fragment=`#version 300 es
${common}
in vec3 where,soil,normal;
in vec4 changes;
in vec4 road;
in float dirtRoad;
in vec2 wheelOffsets;
in float geology;
uniform float distantOnly;
uniform vec3 roadWave;
uniform highp sampler2D roadMap;
uniform vec4 roadBox;
uniform bool hasCliff;
${surfaceDepthShader}
${rockShader}
${roadFragment}
// The coast strip supplies both the apron and the rim inside this opening.
// The height field's collision ramp must never protrude through the rock.
vec2 coastBounds(int i){
  return texelFetch(terrain,ivec2(i%${pitch},${pitch*meshSteps.length}+i/${pitch}),0).xy;
}
uniform vec3 sunDirection,litSky,litSun,litGround,horizon,car,heading;
uniform float lamps,storm,wetGain;
${weatherMapShader}
uniform vec2 trackWindow;
uniform int trackOffset;
layout(location=0) out vec4 pixel;
layout(location=1) out vec4 thickness;
${terrainShadowGLSL}
${trackSamples}
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noiseAt(vec2 xy){
  vec2 i=floor(xy),f=fract(xy);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y)-.5;
}
${lavaPlateShader}
// Resolve the field in world space even where the outer mesh rings have
// coarser triangles than the flow. Keep the two scales of rubble distinct.
vec3 basalt(vec3 at,vec3 face,float grain,inout vec3 tint,inout vec3 n,inout float asphalt,inout float snow){
  vec2 xy=at.xy;
  vec4 fault=riftProfile(xy,rift.x);
  vec4 flow=overLava(xy)?textureLod(lavaMap,lavaUV(xy),0.):vec4(0);
  if(max(flow.r,fault.z)<=.01)return vec3(0);
  float cover=changes.z*max(lavaCover(flow.r),smoothstep(.15,1.,fault.z));
  float heat=changes.z*max(flow.g,rift.y*fault.w*fault.y);
  vec2 p=xy;
  if(face.z<.55)p=vec2(abs(face.x)>abs(face.y)?xy.y:xy.x,at.z);
  vec2 warp=vec2(noiseAt(p*.21),noiseAt(p*.23+42.));
  float nearRock=1.-smoothstep(.18,.95,grain);
  float fineRock=1.-smoothstep(.035,.23,grain);
  p+=warp*2.35+nearRock*.38*vec2(noiseAt(p*1.5),noiseAt(p*1.37+7.));
  vec2 block=lavaPlates(p*.39);
  vec2 chip=nearRock>0.?lavaPlates(p*1.8+9.):vec2(.5);
  float grit=noiseAt(p*3.2)*nearRock+noiseAt(p*12.)*fineRock;
  float fracture=smoothstep(-.4,.28,noiseAt(p*.62)+warp.x*.6);
  float seam=(1.-smoothstep(.012,.07+.08*heat+.1*min(grain,1.),block.x))*(.2+.8*fracture);
  float split=nearRock*(1.-smoothstep(.01,.08+.08*heat,chip.x));
  float rust=smoothstep(-.1,.5,noiseAt(xy*.055)+.32*warp.x);
  vec3 rock=mix(vec3(.185,.19,.207),vec3(.255,.165,.124),rust);
  rock*=.78+.48*block.y+.58*warp.y+.65*(chip.y-.5)*nearRock+.75*grit;
  rock*=1.-.56*seam-.25*split;
  rock+=vec3(.08,.082,.09)*fracture*nearRock*(1.-smoothstep(.0,.052,abs(block.x-.09)));
  rock*=1.-.56*fault.x*fault.y;
  vec2 tilt=fract(vec2(13.71,7.37)*block.y)-.5;
  tilt+=nearRock*(fract(vec2(17.23,9.43)*chip.y)-.5);
  vec3 facets=normalize(mix(normal,face,.72)+vec3(tilt+grit*.38,0.));
  n=normalize(mix(n,facets,cover));
  tint=mix(tint,rock,cover);
  asphalt*=1.-cover;
  snow*=1.-cover*smoothstep(.01,.13,heat);
  if(heat<.02)return vec3(0);
  float channel=smoothstep(.42,.85,heat)*smoothstep(.8,2.6,length(flow.ba));
  float melt=channel*(.55+.65*noiseAt(xy*.45+vec2(.17,.24)*lavaArea.w));
  float cracks=max(seam,split*.8)*(.7+.6*warp.x);
  float glow=max(max(melt,cracks),.62*rift.y*fault.w*fault.y);
  return lavaGlowTone(min(1.,heat*1.55))*cover*glow*smoothstep(.02,.26,heat);
}
void main(){
  vec3 ray=where-eye;
  float d=dot(ray,forwardDir);
  vec2 xy=where.xy;
  vec3 footprint=fwidth(where);
  vec3 face=normalize(cross(dFdx(where),dFdy(where)));
  if(rockMode==0&&hasCliff&&xy.y>518.&&xy.y<1278.&&xy.x>550.&&xy.x<730.&&d<1600.){
    float t=(xy.y-518.)*2.;
    vec2 ends=mix(coastBounds(int(t)),coastBounds(int(t)+1),fract(t));
    if(xy.x>ends.x&&xy.x<ends.y)discard;
  }
  float grain=max(.0001,length(footprint.xy));
  float mask=0.,dirt=dirtRoad;
  vec4 spans=max(fwidth(road),vec4(.006));
  float fine=0.,grit=0.,patches=0.;
  if(rockMode==0){
    vec2 paved=texture(roadMap,(xy-roadBox.xy)*roadBox.zw).rg;
    float outer=smoothstep(165.,320.,length(ray.xy));
    mask=mix(1.-smoothstep(-.05-grain*.35,.05+grain*.35,road.x),paved.r,outer);
    dirt=mix(dirt,paved.g/max(.001,paved.r),outer);
    if(grain<.09)fine=noiseAt(xy*42.)*(1.-smoothstep(.016,.09,grain));
    if(grain<.38)grit=noiseAt(xy*9.)*(1.-smoothstep(.08,.38,grain));
    patches=noiseAt(xy*.54)*(1.-smoothstep(.7,2.,grain))+noiseAt(xy*.12)*(1.-smoothstep(3.,9.,grain));
  }
  float asphalt=mask*(1.-dirt);
  vec3 tint=mix(soil,vec3(.58,.50,.40),mask*dirt)*(1.+.085*patches+.11*grit+.18*fine);
  if(asphalt>0.)tint=mix(tint,roadSurface(xy,road,grain,fine,grit,patches,spans),asphalt);
  tint=mix(tint,vec3(.39,.30,.21),.68*smoothstep(.015,.3,changes.x));
  tint*=1.-.32*smoothstep(.03,.6,-changes.x);
  tint*=1.-.69*changes.y;
  float snow=changes.w;
  if(trackOffset>=0&&d<74.){
    vec2 g=xy/${trackCell}-.5;
    ivec2 c=ivec2(floor(g));
    float rut=trackBlend(mod(trackQuad(c,0,trackOffset),256.),fract(g))/255.;
    tint*=1.-.29*smoothstep(.01,.12,rut)*(1.-asphalt);
    if(snow>0.)snow*=exp(-9.*trackBlend(trackQuad(c,1,trackOffset),fract(g))/255.);
  }
  if(rockMode==0&&face.z<0.)face=-face;
  vec3 smoothNormal=dot(normal,face)<0.?-normal:normal;
  vec3 n=rockMode==0?normalize(mix(normal,face,.06+.66*mask)):normalize(mix(smoothNormal,face,.24));
  if(rockMode==0){
    // Filter the soil at the pixel footprint. The same patches remain visible
    // when the camera moves from the ground to the outer terrain rings.
    float span=length(footprint);
    vec4 bed=mineral(where,.033,span);
    vec4 rubble=mineral(where+5.*bed.xyz,.29,span);
    float openLand=(1.-mask)*smoothstep(12.,110.,length(ray));
    tint*=1.+openLand*(.29*bed.x+.35*rubble.y+vec3(.10,.03,-.08)*bed.y);
    n=normalize(n+openLand*.26*rubble.xyz);
    // Scoria gullies fan out from the crater. Sampling along the radial
    // direction keeps the streaks continuous across the entire cone.
    vec2 delta=xy-vec2(${volcanoSite.x}.,${volcanoSite.y}.);
    float radius=length(delta);
    float cone=1.-smoothstep(${volcanoSite.brk-50}.,${volcanoSite.brk+20}.,radius);
    if(cone>0.){
      vec2 radial=delta/max(1.,radius);
      vec3 channel=vec3(155.*radial,radius*.14)+bed.xyz*3.;
      vec4 run=mineral(channel,.18,span*155./max(40.,radius));
      float ridge=run.x+.34*rubble.z+.22*bed.y;
      tint*=1.+cone*(.85*ridge+.26*rubble.x);
      tint+=cone*smoothstep(-.19,.24,run.y+bed.w)*vec3(.108,.047,.015);
      n=normalize(n+cone*(.54*run.z*vec3(-radial.y,radial.x,0)+.38*rubble.yzx));
    }
  }
  // Snow collects on shelves and in couloirs, leaving the steep faces bare.
  float up=normalize(normal).z;
  float rock=rockMode!=0?1.:geology*max(1.-smoothstep(.65,.91,up),smoothstep(191.,246.,where.z))*(1.-mask);
  if(rock>.001)rockSurface(where,max(.001,length(footprint)),rock,tint,n);
  if(geology>0.&&where.z>176.){
    vec4 ice=mineral(where,.16,grain);
    float altitude=smoothstep(193.,386.,where.z+32.*normal.y+22.*ice.x);
    float retention=up+.055*ice.y+.08*(n.z-up)+.034*ice.w;
    float line=1.055-.31*altitude;
    float cover=geology*smoothstep(line-.032,line+.028,retention)*smoothstep(176.,244.,where.z);
    vec3 snowLight=mix(vec3(.56,.675,.858),vec3(.95,.965,.972),smoothstep(-.42,.51,dot(normal,sunDirection)));
    tint=mix(tint,snowLight*(.98+.044*ice.z),cover);
    n=normalize(mix(n,normal,.91*cover));
  }
  vec3 emission=vec3(0);
  if(lavaArea.z>0.||rift.x>0.)emission=basalt(where,face,grain,tint,n,asphalt,snow);
  tint=mix(tint,vec3(.93,.96,.99),snow*smoothstep(.08,.58,n.z)*(1.-.19*asphalt));
  float direct=max(0.,dot(n,sunDirection))*(1.-terrainShade(where));
  vec3 light=mix(litGround,litSky,.5+.5*n.z)+litSun*direct;
  tint*=weather.w>0.?vec3(.13,.17,.22)*(.65+.35*direct):pow(max(vec3(.001),light/max(.01,weather.x)),vec3(1./2.2));
  tint=mix(tint,mix(tint,vec3(dot(tint,vec3(.27,.58,.15))),.35)*vec3(.36,.405,.46),storm);
  float fresnel=pow(1.-clamp(dot(n,-normalize(ray)),0.,1.),4.);
  float wet=surfaceWetness(showerAt(xy),snow,weather.y,wetGain);
  tint=mix(tint*(1.-.22*wet),horizon,wet*fresnel*(.09+.37*asphalt));
  vec3 front=where-car;
  float lamp=lamps*smoothstep(.78,.97,dot(normalize(front),heading))*(1.-smoothstep(5.,52.,length(front)));
  tint+=vec3(.54,.47,.36)*lamp*(weather.w>.5?.7:.08);
  tint+=emission;
  float fade=distantOnly<0.?1.:distantOnly*smoothstep(430.,520.,length(ray.xy));
  if(distantOnly>=0.&&asphalt>0.){
    float age=roadWave.z-${assemblePace}*log(1.+distance(xy,roadWave.xy)/${assembleScale});
    fade=max(fade,asphalt*smoothstep(0.,.3,age-${assembleTimes.road}));
  }
  if(fade<=0.)discard;
  pixel=vec4(tint*fade,fade);
  thickness=vec4(d*fade,fade,direct*fade,fade);
  // A small depth allowance keeps the contact decals
  // on the triangles even at grazing angles. Water shares this depth scale.
  gl_FragDepth=surfaceDepth(rockMode==0?d+.035+.002*min(120.,d):d);
}`;


// A row across a hill is an occluder only when the entire projected
// bounding box lies below it. Use the unmorphed part of each resident
// ring (outside the hole at 24, before the edge morph at 36 cells).
export function terrainOcclusion(rings,eye,gridEye,lift){
  const active=rings.filter(r=>r.step>=1&&r.step<=8&&lift<=120*r.step&&
    r.cx===2*Math.floor(gridEye[0]/(2*r.step))&&r.cy===2*Math.floor(gridEye[1]/(2*r.step)));
  return (x,y,top,width)=>{
    const dx=x-eye[0],dy=y-eye[1],acrossX=Math.abs(dx)>Math.abs(dy);
    const along=acrossX?dx:dy,side=acrossX?dy:dx,d=Math.abs(along),dz=top-eye[2];
    if(d<width+25)return false;
    const sign=along<0?-1:1;
    for(let i=active.length-1;i>=0;i--){
      const r=active[i],step=r.step;
      const plane=((acrossX?r.cx:r.cy)+sign*28)*step;
      const distance=sign*(plane-eye[acrossX?0:1]);
      if(distance<2||distance>=d-width)continue;
      const near=distance/(d-width),far=distance/(d+width);
      // Even at rest the water simulation owns a bed texture. Natural
      // erosion can lower it by up to 1.6 m (tsunami.js).
      const z=eye[2]+dz*(dz>0?near:far)+2;
      const offset=eye[acrossX?1:0]/step-(acrossX?r.cy:r.cx);
      const a=Math.floor(offset+(side-width)*(side<width?near:far)/step);
      const b=Math.ceil(offset+(side+width)*(side>-width?near:far)/step);
      if(a< -33||b>33)continue;
      const row=radius+1+sign*28,first=radius+1+a;
      let k=4*(acrossX?first*pitch+row:row*pitch+first);
      const stride=acrossX?4*pitch:4;
      let j=a;
      while(j<=b&&r.data[k]>z){j++;k+=stride}
      if(j>b)return true;
    }
    return false;
  };
}

export function makeTerrainMesh(gl,route,store,shadow,impactOffset,models=[]){
  const program=compileProgram(gl,vertex,fragment,'Terrain mesh');
  const u=uniformLocations(gl,program,'terrain roadMap roadBox rockMode rockNoise rockJoints hasCliff distantOnly roadWave grid gridEye eye forwardDir upDir rightDir zoom litSun litSky litGround horizon sunDirection car heading lamps storm weather wetGain showerMap showers trackWindow trackOffset cloud cloudRows bedChange bedMoved terrainHorizon terrainHorizonArea terrainHorizonBase impactBox impactRows impactOffset impactRecent[0] impactFelled[0] healWave lavaMap lavaArea lavaRect rift riftMap fireMap fireArea');
  const rocks=prepareRocks(gl,route),stones=makeStones(gl,models);
  const rings=meshSteps.map(terrainLevel),sample=sampler(route);
  const patterns=Array.from({length:5},(_,which)=>{
    const vao=gl.createVertexArray(),indices=terrainIndices(which);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    return {vao,count:indices.length};
  });
  gl.bindVertexArray(null);
  const roads=roadMask(route.roads),roadMap=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0+roadUnit);
  gl.bindTexture(gl.TEXTURE_2D,roadMap);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,roads.width,roads.height,0,gl.RG,gl.UNSIGNED_BYTE,roads.data);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  const roadBox=roads.box;
  const texture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0+meshUnit);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  const coastRows=Math.ceil((route.coastBounds?.length??0)/(4*pitch));
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,pitch,pitch*rings.length+coastRows);
  if(coastRows){
    const bounds=new Float32Array(4*pitch*coastRows);
    bounds.set(route.coastBounds);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,pitch*rings.length,pitch,coastRows,gl.RGBA,gl.FLOAT,bounds);
  }
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
  gl.activeTexture(gl.TEXTURE0);
  // Both views use the same clipmap. Its seams must morph around the
  // sampling centre even when the mirror projects from a different eye.
  const draw=(cam,w,h,lit,settings,night,vehicle,tracks,seconds,lift,gridEye=cam.eye,showerPlace)=>{
    const distantOnly=route.assemble?.active?route.assemble.sky:settings.terrain==='splats'?1:-1;
    const wave=route.assemble;
    if(wave?.active&&wave.time<=assembleTimes.road)return;
    useProgram(gl,program);
    rocks.bind(u);
    gl.activeTexture(gl.TEXTURE0+roadUnit);
    gl.bindTexture(gl.TEXTURE_2D,roadMap);
    gl.uniform1i(u.roadMap,roadUnit);
    gl.uniform4fv(u.roadBox,roadBox);
    gl.uniform1i(u.hasCliff,coastRows?1:0);
    gl.uniform1i(u.rockMode,0);
    gl.uniform1f(u.distantOnly,distantOnly);
    if(distantOnly>=0)gl.uniform3f(u.roadWave,wave?.x??0,wave?.y??0,wave?.active?wave.time:100);
    gl.activeTexture(gl.TEXTURE0+meshUnit);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.uniform1i(u.terrain,meshUnit);
    const scale=1/Math.tan(cam.fov*.5);
    gl.uniform2f(u.zoom,scale*h/w,scale);
    gl.uniform2f(u.gridEye,gridEye[0],gridEye[1]);
    gl.uniform3fv(u.eye,cam.eye);gl.uniform3fv(u.forwardDir,cam.forward);
    gl.uniform3fv(u.rightDir,cam.right);gl.uniform3fv(u.upDir,cam.up);
    gl.uniform3fv(u.sunDirection,lit.sun);gl.uniform3fv(u.horizon,lit.horizon);
    gl.uniform3fv(u.litSun,lit.sunLight);gl.uniform3fv(u.litSky,lit.skyLight);gl.uniform3fv(u.litGround,lit.groundLight);
    gl.uniform1i(u.showerMap,showerUnit);
    gl.uniform4fv(u.showers,showerPlace);
    gl.uniform1f(u.wetGain,lit.levels[3]);
    gl.uniform4f(u.weather,lit.levels[0],lit.switches[2],settings.snowCover??0,Number(night));
    gl.uniform3f(u.car,vehicle.x,vehicle.y,vehicle.z);
    gl.uniform3f(u.heading,Math.sin(vehicle.angle),Math.cos(vehicle.angle),0);
    gl.uniform1f(u.lamps,vehicle.headlights?1:0);
    gl.uniform1f(u.storm,settings.weather==='storm'?1:0);
    gl.uniform1i(u.cloud,0);gl.uniform1i(u.cloudRows,store.height);
    gl.uniform2f(u.trackWindow,tracks.x,tracks.y);gl.uniform1i(u.trackOffset,tracks.at);
    gl.uniform1i(u.bedChange,bedUnit);gl.uniform1i(u.bedMoved,route.tsunami?.change?1:0);
    gl.uniform3fv(u.healWave,route.heal?.uniform??[0,0,-1]);
    const impact=route.impacts;
    gl.uniform1i(u.impactOffset,impact?.active?impactOffset:-1);
    if(impact?.active){
      const m=impact.uniforms(seconds);
      gl.uniform4fv(u.impactBox,m.box);gl.uniform1i(u.impactRows,m.rows);
      gl.uniform4fv(u['impactRecent[0]'],m.recent);gl.uniform4fv(u['impactFelled[0]'],m.felled);
    }
    const lava=route.lava?.map,fire=route.fire;
    gl.uniform1i(u.riftMap,riftUnit);gl.uniform1i(u.lavaMap,lavaUnit);gl.uniform1i(u.fireMap,fireUnit);
    gl.uniform4f(u.lavaArea,lava?.x0??0,lava?.y0??0,lava?.active?1/lava.cell:0,(lava?.clock??0)%4096);
    if(lava?.active){
      const [x,y,x1,y1]=lava.rect;
      gl.uniform4f(u.lavaRect,x-lava.cell,y-lava.cell,x1+lava.cell,y1+lava.cell);
    }
    gl.uniform2f(u.rift,route.lava?.opened??0,route.lava?.splitHeat??0);
    gl.uniform4f(u.fireArea,fire?.x0??0,fire?.y0??0,fire?.active?1/fireCell:0,0);
    if(shadow)shadow.writeTo(u);else gl.uniform1i(u.terrainHorizon,terrainShadowUnit);
    gl.activeTexture(gl.TEXTURE0+meshUnit);
    let inner=null;
    for(let i=0;i<rings.length;i++){
      const ring=rings[i];
      if(i<rings.length-1&&lift>120*ring.step)continue;
      if(ring.update(gridEye[0],gridEye[1],sample))
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,i*pitch,pitch,pitch,gl.RGBA,gl.FLOAT,ring.data);
      const pattern=patterns[ring.pattern(inner)];
      gl.uniform4f(u.grid,ring.cx*ring.step,ring.cy*ring.step,ring.step,i*pitch);
      gl.bindVertexArray(pattern.vao);
      gl.drawElements(gl.TRIANGLES,pattern.count,gl.UNSIGNED_SHORT,0);
      inner=ring;
    }
    rocks.draw(u,cam,scale*h/w,scale,h);
    stones.draw(u);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
  };
  // The CPU samples do not contain the displacements applied in the vertex shader.
  draw.stones=stones;
  draw.occlusion=(eye,gridEye,lift)=>{
    if(route.impacts?.impacts?.length||route.lava?.opened||route.heal?.active)return null;
    return terrainOcclusion(rings,eye,gridEye,lift);
  };
  return draw;
}
