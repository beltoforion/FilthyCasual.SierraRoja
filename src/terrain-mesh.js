// A geometry clipmap. Each square advances by pairs of cells, so the
// finer square always fits exactly into a hole on the next coarser grid.
// Only the two entering strips need new terrain samples on a normal move.
import {groundTint} from './world.js';
import {compileProgram,useProgram,uniformLocations} from './engine/gl.js';
import {bedDeclarations,bedUnit} from './tsunami-render.js';
import {tsunamiGrid} from './tsunami-flow.js';
import {terrainShadowGLSL,terrainShadowUnit} from './terrain-shadow.js';
import {impactFieldShader} from './meteor.js';
import {healShader} from './heal.js';
import {trackSamples,trackCell} from './tracks.js';
import {lavaUnit} from './lava-shader.js';
import {fireUnit} from './fire-shader.js';
import {fireCell} from './fire.js';

export const meshSteps=[.25,.5,1,2,4,8,16];
export const radius=48;
const side=2*radius+1,pitch=side+2,meshUnit=26;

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
    out[k+1]=near.d<10?route.pavementDistance(x,y):Math.min(32,near.d-near.half);
    const i=Math.floor(x/4),j=Math.floor(y/4),a=x/4-i,b=y/4-j;
    const p=colour(i,j),q=a?colour(i+1,j):p,r=b?colour(i,j+1):p,s=a&&b?colour(i+1,j+1):r;
    let bits=0;
    for(let n=2;n>=0;n--){
      const v=(p[n]*(1-a)+q[n]*a)*(1-b)+(r[n]*(1-a)+s[n]*a)*b;
      bits=256*bits+Math.round(255*Math.min(1,Math.max(0,v)));
    }
    out[k+2]=bits;
    out[k+3]=near.road?.lane?.dirt??0;
  };
}

const {x0,y0,dx,nx,ny}=tsunamiGrid;
const common=`
precision highp float;
precision highp int;
uniform highp sampler2DArray cloud;
uniform int cloudRows;
uniform vec3 eye,forwardDir;
`;
const vertex=`#version 300 es
${common}
uniform highp sampler2D terrain,lavaMap,fireMap;
uniform vec4 grid,lavaArea,fireArea;
uniform vec3 rightDir,upDir;
uniform vec2 zoom;
out vec3 where,soil,normal,changes;
out vec2 road;
${bedDeclarations}
${healShader}
${impactFieldShader}
vec4 readCell(ivec2 cell){return texelFetch(terrain,cell+ivec2(1,1+int(grid.w)),0);}
void main(){
  ivec2 ij=ivec2(gl_VertexID%${side},gl_VertexID/${side});
  vec2 xy=grid.xy+(vec2(ij)-${radius}.)*grid.z;
  // Collapse the odd rows and columns onto the coarser grid before
  // reaching the boundary. All shared vertices sample identical data.
  vec2 range=abs(xy-eye.xy)/grid.z;
  float blend=smoothstep(${radius-12}.,${radius-2}.,max(range.x,range.y));
  ivec2 parent=ij-(ij&ivec2(1));
  vec4 a=readCell(ij),b=readCell(parent);
  xy-=vec2(ij-parent)*grid.z*blend;
  float z=mix(a.x,b.x,blend);
  road=mix(a.yw,b.yw,blend);
  vec3 divs=vec3(1.,256.,65536.);
  soil=mix(mod(floor(a.z/divs),256.),mod(floor(b.z/divs),256.),blend)/255.;
  ivec2 e=ivec2(1,0);
  vec2 slope=vec2(readCell(ij+e).x-readCell(ij-e).x,readCell(ij+e.yx).x-readCell(ij-e.yx).x)/(2.*grid.z);
  vec2 uv=(xy-vec2(${x0}.,${y0}.))/${dx}.;
  float sediment=0.;
  if(bedMoved&&all(greaterThanEqual(uv,vec2(0)))&&all(lessThan(uv,vec2(${nx-1}.,${ny-1}.)))){
    vec4 patchInfo=bedPatch(uv);
    z+=bedOffset(uv,patchInfo);
    sediment=waterField(xy).r;
    if(patchInfo.y>0.)sediment*=1.-smoothstep(.0,.5,-road.x);
  }
  impactAt(xy,.35);
  z+=impactHeight;
  vec2 lava=vec2(0.);
  if(lavaArea.z>0.){
    vec2 p=(xy-lavaArea.xy)*lavaArea.z/vec2(textureSize(lavaMap,0));
    if(all(greaterThan(p,vec2(0)))&&all(lessThan(p,vec2(1))))lava=textureLod(lavaMap,p,0.).rg;
    z+=lava.x;
  }
  float burnt=impactScorch;
  if(fireArea.z>0.){
    ivec2 p=ivec2(floor((xy-fireArea.xy)*fireArea.z));
    if(all(greaterThanEqual(p,ivec2(0)))&&all(lessThan(p,textureSize(fireMap,0))))
      burnt=max(burnt,step(.001,texelFetch(fireMap,p,0).b));
  }
  changes=vec3(sediment,burnt,lava.y*smoothstep(.01,.12,lava.x));
  soil=mix(soil,vec3(.11,.09,.08),smoothstep(.01,.12,lava.x));
  if(lava.x>.03||impactCore>.4)road.x=8.;
  normal=normalize(vec3(-slope-impactSlope,1));
  where=vec3(xy,z);
  vec3 delta=where-eye;
  float d=dot(delta,forwardDir);
  gl_Position=vec4(vec2(dot(delta,rightDir),dot(delta,upDir))*zoom,d-.12,d);
}`;

const fragment=`#version 300 es
${common}
in vec3 where,soil,normal,changes;
in vec2 road;
uniform vec3 sunDirection,litSky,litSun,litGround,horizon,car,heading;
uniform vec4 weather;
uniform float lamps,storm;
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
void main(){
  vec3 ray=where-eye;
  float d=dot(ray,forwardDir);
  vec2 xy=where.xy;
  float grain=max(.0001,length(fwidth(xy)));
  float mask=1.-smoothstep(-.05-grain*.35,.05+grain*.35,road.x);
  float fine=noiseAt(xy*42.)*(1.-smoothstep(.016,.09,grain));
  float grit=noiseAt(xy*9.)*(1.-smoothstep(.08,.38,grain));
  float patches=noiseAt(xy*.54)+noiseAt(xy*.12);
  float asphalt=mask*(1.-road.y);
  vec3 lane=mix(vec3(.384,.365,.357),vec3(.58,.50,.40),road.y);
  vec3 tint=mix(soil,lane,mask)*(1.+(.085-.055*asphalt)*patches+.11*grit+.18*fine);
  tint=mix(tint,vec3(.39,.30,.21),.68*smoothstep(.015,.3,changes.x));
  tint*=1.-.32*smoothstep(.03,.6,-changes.x);
  tint*=1.-.69*changes.y;
  float snow=weather.z,wet=weather.y;
  if(trackOffset>=0&&d<74.){
    vec2 g=xy/${trackCell}-.5;
    ivec2 c=ivec2(floor(g));
    float rut=trackBlend(mod(trackQuad(c,0,trackOffset),256.),fract(g))/255.;
    tint*=1.-.29*smoothstep(.01,.12,rut)*(1.-asphalt);
    if(snow>0.)snow*=exp(-9.*trackBlend(trackQuad(c,1,trackOffset),fract(g))/255.);
  }
  vec3 face=normalize(cross(dFdx(where),dFdy(where)));
  if(face.z<0.)face=-face;
  vec3 n=normalize(mix(normal,face,.06+.66*mask));
  tint=mix(tint,vec3(.89,.92,.95),snow*smoothstep(.38,.88,n.z));
  float direct=max(0.,dot(n,sunDirection))*(1.-terrainShade(where));
  vec3 light=mix(litGround,litSky,.5+.5*n.z)+litSun*direct;
  tint*=weather.w>0.?vec3(.13,.17,.22)*(.65+.35*direct):pow(max(vec3(.001),light/max(.01,weather.x)),vec3(1./2.2));
  tint=mix(tint,mix(tint,vec3(dot(tint,vec3(.27,.58,.15))),.35)*vec3(.36,.405,.46),storm);
  float fresnel=pow(1.-clamp(dot(n,-normalize(ray)),0.,1.),4.);
  tint=mix(tint*(1.-.22*wet),horizon,wet*fresnel*(.09+.37*asphalt));
  vec3 front=where-car;
  float lamp=lamps*smoothstep(.78,.97,dot(normalize(front),heading))*(1.-smoothstep(5.,52.,length(front)));
  tint+=vec3(.54,.47,.36)*lamp*(weather.w>.5?.7:.08);
  tint+=vec3(1.7,.42,.045)*changes.z;
  float fade=1.-smoothstep(540.,716.,max(abs(ray.x),abs(ray.y)));
  if(fade<=0.)discard;
  pixel=vec4(tint*fade,fade);
  thickness=vec4(d*fade,fade,direct*fade,fade);
  // A small depth allowance keeps the painted lines and contact decals
  // on the triangles even at grazing angles. Water shares this depth scale.
  gl_FragDepth=min((d+.035+.002*d)/2400.,.99999);
}`;


export function makeTerrainMesh(gl,route,store,shadow,impactOffset){
  const program=compileProgram(gl,vertex,fragment,'Terrain mesh');
  const u=uniformLocations(gl,program,'terrain grid eye forwardDir upDir rightDir zoom litSun litSky litGround horizon sunDirection car heading lamps storm weather trackWindow trackOffset cloud cloudRows bedChange bedMoved terrainHorizon terrainHorizonArea terrainHorizonBase impactBox impactRows impactOffset impactRecent[0] impactFelled[0] healWave lavaMap lavaArea fireMap fireArea');
  const rings=meshSteps.map(terrainLevel),sample=sampler(route);
  const patterns=Array.from({length:5},(_,which)=>{
    const vao=gl.createVertexArray(),indices=terrainIndices(which);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    return {vao,count:indices.length};
  });
  gl.bindVertexArray(null);
  const texture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0+meshUnit);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,pitch,pitch*rings.length);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
  gl.activeTexture(gl.TEXTURE0);
  return (cam,w,h,lit,settings,night,vehicle,tracks,seconds,lift)=>{
    useProgram(gl,program);
    gl.activeTexture(gl.TEXTURE0+meshUnit);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.uniform1i(u.terrain,meshUnit);
    const scale=1/Math.tan(cam.fov*.5);
    gl.uniform2f(u.zoom,scale*h/w,scale);
    gl.uniform3fv(u.eye,cam.eye);gl.uniform3fv(u.forwardDir,cam.forward);
    gl.uniform3fv(u.rightDir,cam.right);gl.uniform3fv(u.upDir,cam.up);
    gl.uniform3fv(u.sunDirection,lit.sun);gl.uniform3fv(u.horizon,lit.horizon);
    gl.uniform3fv(u.litSun,lit.sunLight);gl.uniform3fv(u.litSky,lit.skyLight);gl.uniform3fv(u.litGround,lit.groundLight);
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
    gl.uniform1i(u.lavaMap,lavaUnit);gl.uniform1i(u.fireMap,fireUnit);
    gl.uniform4f(u.lavaArea,lava?.x0??0,lava?.y0??0,lava?.active?1/lava.cell:0,0);
    gl.uniform4f(u.fireArea,fire?.x0??0,fire?.y0??0,fire?.active?1/fireCell:0,0);
    if(shadow)shadow.writeTo(u);else gl.uniform1i(u.terrainHorizon,terrainShadowUnit);
    gl.activeTexture(gl.TEXTURE0+meshUnit);
    let inner=null;
    for(let i=0;i<rings.length;i++){
      const ring=rings[i];
      if(i<rings.length-1&&lift>120*ring.step)continue;
      if(ring.update(cam.eye[0],cam.eye[1],sample))
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,i*pitch,pitch,pitch,gl.RGBA,gl.FLOAT,ring.data);
      const pattern=patterns[ring.pattern(inner)];
      gl.uniform4f(u.grid,ring.cx*ring.step,ring.cy*ring.step,ring.step,i*pitch);
      gl.bindVertexArray(pattern.vao);
      gl.drawElements(gl.TRIANGLES,pattern.count,gl.UNSIGNED_SHORT,0);
      inner=ring;
    }
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
  };
}
