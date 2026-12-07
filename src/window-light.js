// Light that falls from lit windows onto the pavement in front of them at night.
// Which windows are lit is decided in the shader by a hash of each facade bay's
// origin (see the window glass in render.js); the same hash runs here, once,
// while the world is built, and the light of every lit lower window is summed
// into a ground light map. The map lives in the splat store; at night the
// shader looks it up with four texel reads, so its cost never changes.

export const windowCell=.5;

function scramble(n){
  n=(n^(n>>>16))>>>0;n=Math.imul(n,0x7feb352d)>>>0;
  n=(n^(n>>>15))>>>0;n=Math.imul(n,0x846ca68b)>>>0;
  return (n^(n>>>16))>>>0;
}
const noise=(seed,salt)=>(scramble((seed+salt)>>>0)>>>8)/16777216;
// floor(v*k) of a float32 value, as the shader's uint(int(floor(...))) sees it.
const cell=(v,k)=>(Math.floor(Math.fround(Math.fround(v)*k))|0)>>>0;
export function windowRoom(x,y,z){
  return scramble((Math.imul(cell(x,5),19349663)^Math.imul(cell(y,5),73856093)^cell(z,2))>>>0);
}
// Whether a facade bay's window is lit, its brightness and its colour (0 warm .. 1 cool).
export function windowLamp(x,y,z){
  const room=windowRoom(x,y,z);
  if(noise(room,11)<=.44)return null;
  return {brightness:.47+.40*noise(room,5),cool:noise(room,2)};
}

// Bakes the ground light map from the facade bays and from the lit windows of the houses
// (buildings/kit.js), which say themselves what shines: lamps is a list of
// {x,y: the middle of the opening on the wall; nx,ny: the wall's outward normal; ground: the
// pavement's height; source: the opening's middle above it; half: half its width;
// brightness (about .5 to 1.2); cool: 0 warm .. 1 cool}. Returns null without either.
export function bakeWindowLight(instances=[],lamps=[]){
  instances??=[];lamps??=[];
  if(!instances.length&&!lamps.length)return null;
  // The pavement height under each bay: the lowest bay at the same place on the wall.
  const floor=new Map();
  const at=i=>Math.round(i.x*4)+','+Math.round(i.y*4);
  for(const i of instances)floor.set(at(i),Math.min(floor.get(at(i))??Infinity,i.z));
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const i of [...instances,...lamps]){x0=Math.min(x0,i.x);y0=Math.min(y0,i.y);x1=Math.max(x1,i.x);y1=Math.max(y1,i.y)}
  const reach=10;x0=Math.floor(x0-reach);y0=Math.floor(y0-reach);
  const nx=Math.ceil((x1+reach-x0)/windowCell),ny=Math.ceil((y1+reach-y0)/windowCell);
  const light=new Float32Array(nx*ny),cool=new Float32Array(nx*ny),ground=new Float32Array(nx*ny).fill(-1e9);
  // A window radiating outwards: on the ground it peaks about source/√3 out,
  // with ground-floor windows brightest; the peak of one window is about 1.
  function pool(px,py,nX,nY,base,source,half,brightness,coolness){
    const tX=-nY,tY=nX,strength=brightness*1.6*1.6/.325;
    for(let d=0;d<=8;d+=windowCell*.5)for(let u=-half-3;u<=half+3;u+=windowCell*.5){
      const r2=d*d+source*source;
      const along=Math.max(0,Math.abs(u)-half),spread=.35+.32*d;
      const v=strength*d*source/(r2*r2)*Math.exp(-((along/spread)**2))*.25;
      if(v<.004)continue;
      const x=px+nX*d+tX*u,y=py+nY*d+tY*u;
      const cx=Math.floor((x-x0)/windowCell),cy=Math.floor((y-y0)/windowCell);
      if(cx<0||cy<0||cx>=nx||cy>=ny)continue;
      const k=cy*nx+cx;
      light[k]+=v;cool[k]+=v*coolness;ground[k]=Math.max(ground[k],base);
    }
  }
  for(const i of instances){
    // Bays without a window and things that stand in a yard (unlit) shed no light.
    if(i.unlit)continue;
    const base=floor.get(at(i)),level=Math.round((i.z-base)/3.3);
    if(level>1)continue;
    const lamp=windowLamp(i.x,i.y,i.z);
    if(!lamp)continue;
    // Outward normal of the wall (the direction along it is c, s).
    const shop=i.model>=6&&level===0;
    pool(i.x,i.y,i.s,-i.c,base,level*3.3+(shop?1.45:1.65),i.width*3.3*(shop?.42:.24),lamp.brightness*(shop?1.35:1),lamp.cool);
  }
  for(const l of lamps)pool(l.x,l.y,l.nx,l.ny,l.ground,l.source,l.half,l.brightness,l.cool);
  // One exactly stored float per cell: light (8 bits), colour (4 bits), pavement height in decimetres.
  const values=new Float32Array(nx*ny);
  for(let k=0;k<values.length;k++){
    if(light[k]<=0)continue;
    const level=Math.min(255,Math.round(255*Math.min(1,light[k]))),tone=Math.min(15,Math.round(15*cool[k]/light[k]));
    const z=Math.max(0,Math.min(2047,Math.round(ground[k]*10)));
    values[k]=level+256*tone+4096*z;
  }
  return {x0,y0,nx,ny,values,texels:Math.ceil(nx*ny/4)};
}

export const windowLightShader=`
uniform vec4 windowLightBox;
uniform int windowLightOffset;
vec3 windowLightCell(ivec2 c){
  ivec2 n=ivec2(windowLightBox.zw);
  if(any(lessThan(c,ivec2(0)))||any(greaterThanEqual(c,n)))return vec3(0);
  int index=c.y*n.x+c.x,texel=windowLightOffset+index/4;
  float v=texelFetch(cloud,ivec3(texel%2048,(texel/2048)%cloudRows,texel/2048/cloudRows),0)[index%4];
  return vec3(mod(v,256.)/255.,mod(floor(v/256.),16.)/15.,floor(v/4096.)*.1);
}
vec3 windowIllumination(vec3 at){
  if(windowLightBox.z<1.)return vec3(0);
  vec2 g=(at.xy-windowLightBox.xy)/${windowCell}-.5;
  if(any(lessThan(g,vec2(-1)))||any(greaterThan(g,windowLightBox.zw)))return vec3(0);
  ivec2 c=ivec2(floor(g));vec2 f=fract(g);
  vec3 a=windowLightCell(c),b=windowLightCell(c+ivec2(1,0)),d=windowLightCell(c+ivec2(0,1)),e=windowLightCell(c+ivec2(1,1));
  float light=mix(mix(a.x,b.x,f.x),mix(d.x,e.x,f.x),f.y);
  if(light<.002)return vec3(0);
  float tone=(a.x*a.y+b.x*b.y+d.x*d.y+e.x*e.y)/max(.0001,a.x+b.x+d.x+e.x);
  float pavement=max(max(a.z,b.z),max(d.z,e.z));
  // The pool lies on the ground and the lowest few metres of what stands on it.
  float above=at.z-pavement;
  light*=1.-smoothstep(1.6,3.4,above);
  return mix(vec3(1.,.69,.34),vec3(.86,.90,.80),tone)*light;
}
`;
