// Meteor impacts. A meteor falls ahead of the car and leaves a crater: the ground
// sinks into a bowl with a raised rim and a blanket of light ejecta, plants and
// trees are blown flat and burnt, houses collapse into rubble heaps.
//
// Nothing is added to the world. Every impact is stamped into one world-wide
// impact map (3 m cells over the whole map, two cells per texel of the splat
// store), and every splat reads its cell with a single texel fetch in the shader
// and moves, turns and tints itself. The memory is fixed by the size of the map,
// not by the number of craters; any number of impacts adds up in it. The physics
// reads the same map on the CPU, so the car drives into the bowl it sees.
// Fireball, smoke and the dust of the blast are particles of the wheel-dust pool.
import {shoreline} from './regions.js';

export const impactCell=3,recentLimit=4;
// Seconds the meteor falls, and the radius of a crater [m].
export const fallTime=1.3,craterRadius=12;
const smoothstep=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};

// The crater at u = distance / radius: height in radii (bowl, rim, ejecta), the
// strength of the blast (1 throws everything down, .5 still fells trees and
// houses), how burnt the ground is and how much light ejecta lies on it.
export function craterShape(u){
  const D=.2,H=.075;
  const height=u<1?-D+(D+H)*u*u:H/(u*u*u)*(1-smoothstep(1.7,2.7,u));
  return {height,blast:1-smoothstep(1.7,2.9,u),scorch:1-smoothstep(.45,1.05,u),ejecta:u<.9?0:1-smoothstep(1,2.7,u)};
}
export const craterReach=2.9;
// The crater of radius r centred at (cx,cy), seen from (x,y): a slightly
// irregular outline, and rays in the ejecta blanket (as impactShape in the shader).
const fract=v=>v-Math.floor(v);
export function craterAt(x,y,cx,cy,r){
  const seed=fract(cx*.0131+cy*.0173),p1=seed*6.2832,p2=fract(seed*7)*6.2832;
  const angle=Math.atan2(y-cy,x-cx);
  const u=Math.hypot(x-cx,y-cy)/(r*(1+.05*Math.sin(5*angle+p1)+.025*Math.sin(11*angle+p2)));
  const s=craterShape(u);
  s.ejecta*=.45+.55*(.5+.5*Math.sin(13*angle+p2)*Math.sin(7*angle+p1));
  return Object.assign(s,{u,angle});
}
// Offsets to the crater centre are stored in steps of this many metres (±44 m).
const centreStep=.35;

// The impact map. The world rectangle comes from the road network with a margin.
// Per cell: the height change in 5 cm steps and the slope (for tilting splats
// between cell centres), summed over all craters; and the centre and radius of
// the crater nearest in radii, from which blast, scorch and ejecta are worked out
// exactly at each splat. Two floats per cell, each holding three bytes exactly.
export function makeImpactMap(route,{cell=impactCell,margin=260}={}){
  const pts=route.roads.flatMap(r=>r.points);
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const [x,y] of pts){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  x0=Math.floor((x0-margin)/cell)*cell;y0=Math.floor((y0-margin)/cell)*cell;
  const nx=2*Math.ceil((x1+margin-x0)/cell/2),ny=Math.ceil((y1+margin-y0)/cell);
  const cells=nx*ny,rowTexels=2048;
  const rows=Math.ceil(cells/2/rowTexels);
  const h=new Int16Array(cells),nearest=new Uint8Array(cells).fill(255);
  const texels=new Float32Array(rows*rowTexels*4);
  const dirty=new Set(),impacts=[],fresh=[];
  const map={x0,y0,nx,ny,cell,rows,texels,impacts,dirty,time:0,bytes:texels.byteLength};
  const index=(i,j)=>j*nx+i;
  function pack(i,j){
    const c=index(i,j),hl=h[Math.max(0,i-1)+j*nx],hr=h[Math.min(nx-1,i+1)+j*nx];
    const hd=h[i+Math.max(0,j-1)*nx],hu=h[i+Math.min(ny-1,j+1)*nx];
    const q=v=>Math.max(-127,Math.min(127,Math.round(v)));
    // Slope in 1/64 from the neighbours, metres per metre.
    const gx=q((hr-hl)*.05/(2*cell)*64),gy=q((hu-hd)*.05/(2*cell)*64),hq=q(h[c]);
    const a=hq||gx||gy?(hq+128)+256*(gx+128)+65536*(gy+128):0;
    texels[2*c+0]=a;
    dirty.add(Math.floor(c/2/rowTexels));
  }
  // Stamps one crater into the map. t: the time of impact in seconds (the clock
  // of the renderer); before it the shader and the physics leave the ground as it was.
  function stamp(x,y,r=craterRadius,t=-1e9,remember=true){
    r=Math.min(25.5,Math.round(r*10)/10);
    const impact={x,y,r,t};
    impacts.push(impact);if(remember)fresh.push(impact);
    const reach=Math.min(craterReach*r*1.08,127*centreStep);
    const i0=Math.max(0,Math.floor((x-reach-x0)/cell)),i1=Math.min(nx-1,Math.floor((x+reach-x0)/cell));
    const j0=Math.max(0,Math.floor((y-reach-y0)/cell)),j1=Math.min(ny-1,Math.floor((y+reach-y0)/cell));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const px=x0+(i+.5)*cell,py=y0+(j+.5)*cell,s=craterAt(px,py,x,y,r);
      if(s.u>craterReach+.15)continue;
      const c=index(i,j);
      h[c]=Math.max(-127,Math.min(127,h[c]+Math.round(s.height*r/.05)));
      // The cell keeps the crater it lies nearest to, in radii.
      const near=Math.round(s.u*80);
      if(near<=nearest[c]){
        nearest[c]=near;
        const dx=Math.round((x-px)/centreStep),dy=Math.round((y-py)/centreStep);
        texels[2*c+1]=(dx+128)+256*(dy+128)+65536*Math.round(r*10);
      }
    }
    for(let j=Math.max(0,j0-1);j<=Math.min(ny-1,j1+1);j++)for(let i=Math.max(0,i0-1);i<=Math.min(nx-1,i1+1);i++)pack(i,j);
    return impact;
  }
  // How far the change at (x,y) has happened at time `now` (0 before the shock
  // front arrives, 1 after `lag` seconds); the same as impactShock in the shader.
  function progress(x,y,now=map.time,lag=.35){
    let k=1;
    for(const r of recent(now)){
      const d=Math.hypot(x-r.x,y-r.y)/r.r;
      if(d>craterReach+.1)continue;
      k=Math.min(k,smoothstep(0,lag,now-r.t-.12*d));
    }
    return k;
  }
  // The few newest impacts that still change: in flight or less than four seconds old.
  function recent(now=map.time){
    const list=[];
    for(let n=impacts.length-1;n>=0&&list.length<recentLimit;n--)if(now-impacts[n].t<4)list.push(impacts[n]);
    return list;
  }
  const at=(x,y)=>{
    const i=Math.floor((x-x0)/cell),j=Math.floor((y-y0)/cell);
    return i<0||j<0||i>=nx||j>=ny?-1:index(i,j);
  };
  // Height change of the ground [m], interpolated between cell centres.
  function height(x,y,now=map.time){
    if(!impacts.length)return 0;
    const gx=(x-x0)/cell-.5,gy=(y-y0)/cell-.5,i=Math.floor(gx),j=Math.floor(gy),fx=gx-i,fy=gy-j;
    if(i<0||j<0||i+1>=nx||j+1>=ny)return 0;
    const c=index(i,j);
    const v=(h[c]*(1-fx)+h[c+1]*fx)*(1-fy)+(h[c+nx]*(1-fx)+h[c+nx+1]*fx)*fy;
    return v?v*.05*progress(x,y,now)||0:0;
  }
  // The crater a cell remembers, as the shader decodes it: centre and radius.
  function craterOf(x,y){
    const c=at(x,y),b=c<0?0:texels[2*c+1];
    if(!b)return null;
    const i=c%nx,j=(c-i)/nx;
    return {x:x0+(i+.5)*cell+((b%256)-128)*centreStep,y:y0+(j+.5)*cell+((Math.floor(b/256)%256)-128)*centreStep,r:Math.floor(b/65536)/10};
  }
  // Blast strength 0..1 at a place.
  const blastAt=(x,y)=>{const k=craterOf(x,y);return k?craterAt(x,y,k.x,k.y,k.r).blast:0};
  // Whether an obstacle at (x,y) has been knocked down (trees felled, walls collapsed).
  const clears=(x,y,now=map.time)=>impacts.length>0&&blastAt(x,y)>=.5&&progress(x,y,now,1)>.3;
  // Writes the rows that changed into the splat store, from row `offset` (in texels).
  function upload(store,offset){
    if(!dirty.size)return;
    const list=[...dirty].sort((a,b)=>a-b);dirty.clear();
    for(let n=0;n<list.length;){
      let m=n;while(m+1<list.length&&list[m+1]===list[m]+1)m++;
      const first=list[n],count=list[m]-first+1;
      store.uploadRows(offset/rowTexels+first,count,texels.subarray(first*rowTexels*4,(first+count)*rowTexels*4));
      n=m+1;
    }
  }
  // Uniform values: the map rectangle and the newest impacts (x, y, radius, age).
  const recentData=new Float32Array(4*recentLimit);
  function uniforms(now){
    recentData.fill(0);
    for(let n=0;n<recentLimit;n++)recentData.set([1e7,1e7,1,1e3],4*n);
    recent(now).forEach((r,n)=>recentData.set([r.x,r.y,r.r,now-r.t],4*n));
    return {box:[x0,y0,1/cell,nx],rows:ny,recent:recentData};
  }
  function clear(){
    h.fill(0);nearest.fill(255);texels.fill(0);
    impacts.length=0;fresh.length=0;
    for(let r=0;r<rows;r++)dirty.add(r);
  }
  // Impacts since the last call, for storing.
  const takeNew=()=>fresh.splice(0);
  return Object.assign(map,{stamp,progress,recent,height,blastAt,craterOf,clears,upload,uniforms,clear,takeNew});
}

// The falling meteors and their blast, drawn with the particles of the wheel dust.
export function makeMeteors(route,dust,map=route.impacts){
  const flying=[];
  let flash=0,shake=0,seed=7,flashAt=[0,0,0];
  const rand=(a=0,b=1)=>{seed=(seed*1103515245+12345)>>>0;return a+(b-a)*seed/4294967296};
  // Drops a meteor about 50 m ahead of the car. Returns true, or why not: 'water'
  // (none falls into the sea) or 'busy' (as many in the air as can be animated).
  function drop(vehicle,now,distance=50){
    const fx=Math.sin(vehicle.angle),fy=Math.cos(vehicle.angle);
    const x=vehicle.x+fx*distance,y=vehicle.y+fy*distance;
    return dropAt(x,y,now,fx,fy);
  }
  function dropAt(x,y,now,fx=0,fy=1,r=craterRadius*(.9+.2*rand())){
    if(shoreline(y)-x<r+6)return 'water';
    if(map.recent(now).filter(m=>m.t>now).length>=recentLimit)return 'busy';
    const z=route.surface(x,y);
    // It comes in from far ahead and a little to the right, low enough that the
    // chase camera sees it streak down.
    const from=[x+fx*250+fy*60,y+fy*250-fx*60,z+95];
    const impact=map.stamp(x,y,r,now+fallTime);
    flying.push({impact,from,to:[x,y,z],last:null,hit:false});
    return true;
  }
  function burst(m){
    const [x,y,z]=m.to,r=m.impact.r;
    flash=1;shake=1;flashAt=[x,y,z+6];
    const soil=[.62,.55,.46];
    for(let k=0;k<70;k++){
      const a=rand(0,6.2832),v=rand(2,9);
      dust.burst('fire',x+rand(-2,2),y+rand(-2,2),z+rand(0,3),Math.cos(a)*v,Math.sin(a)*v,rand(2,12),[2.6,1.3,.45],1,rand(2.2,3.6));
    }
    for(let k=0;k<420;k++){
      const a=rand(0,6.2832),v=rand(4,22),d=rand(0,.8*r);
      const b=rand(.75,1.15);
      dust.burst('dust',x+Math.cos(a)*d,y+Math.sin(a)*d,z+rand(0,2),Math.cos(a)*v,Math.sin(a)*v,rand(1,9),soil.map(c=>c*b),2,rand(1.6,3.2));
    }
    for(let k=0;k<260;k++){
      const a=rand(0,6.2832),v=rand(5,20);
      dust.burst('clod',x+rand(-3,3),y+rand(-3,3),z+.5,Math.cos(a)*v,Math.sin(a)*v,rand(6,18),[.24,.20,.17].map(c=>c*rand(.7,1.4)),1,rand(3,8));
    }
  }
  // Moves the meteors in flight, lays their trail, and lets them strike.
  function step(dt,now){
    map.time=now;
    flash*=Math.exp(-dt*5);shake*=Math.exp(-dt*2.6);
    map.flash=flash>.003?[...flashAt,flash]:null;
    for(let n=flying.length-1;n>=0;n--){
      const m=flying[n],s=Math.min(1,1-(m.impact.t-now)/fallTime);
      if(s<0)continue;
      const p=m.from.map((a,i)=>a+(m.to[i]-a)*s*s*(3-s)/2);
      const last=m.last??p;
      const len=Math.hypot(p[0]-last[0],p[1]-last[1],p[2]-last[2]),steps=Math.min(12,Math.ceil(len/2.5));
      for(let k=0;k<steps;k++){
        const f=(k+rand())/steps,q=last.map((a,i)=>a+(p[i]-a)*f);
        dust.burst('fire',q[0],q[1],q[2],rand(-1,1),rand(-1,1),rand(-1,1),[2.8,1.6,.6],1,rand(1.2,2));
        if(k%2===0)dust.burst('smoke',q[0]+rand(-.5,.5),q[1]+rand(-.5,.5),q[2],rand(-.5,.5),rand(-.5,.5),rand(0,.6),[.42,.40,.38],2,rand(1.2,2));
      }
      m.last=p;
      if(s>=1){burst(m);flying.splice(n,1)}
    }
  }
  // Camera shake [m] for a camera at (x,y): strongest close to the blast.
  function shakeAt(x,y,now){
    if(shake<.01)return [0,0,0];
    let near=Infinity;
    for(const r of map.recent(now))if(now>=r.t)near=Math.min(near,Math.hypot(x-r.x,y-r.y));
    const k=shake*.55*Math.exp(-Math.max(0,near-20)/90);
    return [k*Math.sin(now*71),k*Math.sin(now*53+1),k*.7*Math.sin(now*89+2)];
  }
  return {drop,dropAt,step,shakeAt,get flash(){return flash},clear(){flying.length=0;flash=0;shake=0}};
}

// GLSL: reading the impact map. impactAt() decodes the cell under a place;
// impactShock() says how far the newest impacts have got there.
export const impactShader=`
uniform vec4 impactBox;
uniform int impactOffset, impactRows;
uniform vec4 impactRecent[${recentLimit}];
uniform vec4 impactFlash;
float impactHeight=0.,impactBlast=0.,impactDir=0.,impactScorch=0.,impactEjecta=0.,impactGlow=0.,impactRuin=0.;
vec2 impactSlope=vec2(0);
// Height change and slope at the centre of a ground splat, for the ground-depth test.
flat out vec3 impactPlane;
bool impactAt(vec2 xy){
  if(impactOffset<0)return false;
  vec2 g=(xy-impactBox.xy)*impactBox.z;
  ivec2 c=ivec2(floor(g));
  int nx=int(impactBox.w);
  if(c.x<0||c.y<0||c.x>=nx||c.y>=impactRows)return false;
  int texel=impactOffset+c.y*(nx/2)+c.x/2;
  vec4 v=texelFetch(cloud,ivec3(texel%2048,(texel/2048)%cloudRows,texel/2048/cloudRows),0);
  vec2 pair=c.x%2==0?v.xy:v.zw;
  if(pair.x==0.&&pair.y==0.)return false;
  float a=pair.x,b=pair.y;
  impactSlope=a>0.?vec2(mod(floor(a/256.),256.),floor(a/65536.))/64.-2.:vec2(0);
  vec2 centre=(vec2(c)+.5)/impactBox.z+impactBox.xy;
  impactHeight=a>0.?(mod(a,256.)-128.)*.05+dot(impactSlope,xy-centre):0.;
  if(b>0.){
    // The crater this cell remembers, worked out exactly at this place.
    vec2 crater=centre+(vec2(mod(b,256.),mod(floor(b/256.),256.))-128.)*${centreStep};
    float r=floor(b/65536.)*.1,seed=fract(dot(crater,vec2(.0131,.0173)));
    float p1=seed*6.2832,p2=fract(seed*7.)*6.2832;
    vec2 d=xy-crater;
    impactDir=atan(d.y,d.x);
    float u=length(d)/(r*(1.+.05*sin(5.*impactDir+p1)+.025*sin(11.*impactDir+p2)));
    impactBlast=1.-smoothstep(1.7,2.9,u);
    impactScorch=1.-smoothstep(.45,1.05,u);
    impactEjecta=u<.9?0.:(1.-smoothstep(1.,2.7,u))*(.45+.55*(.5+.5*sin(13.*impactDir+p2)*sin(7.*impactDir+p1)));
  }
  return true;
}
float impactShock(vec2 xy,float lag){
  float k=1.;
  for(int i=0;i<${recentLimit};i++){
    vec4 r=impactRecent[i];
    float d=distance(xy,r.xy)/r.z;
    if(d>${(craterReach+.1).toFixed(1)})continue;
    k=min(k,smoothstep(0.,lag,r.w-.12*d));
    if(r.w>0.&&d<1.1)impactGlow=max(impactGlow,exp(-.55*r.w));
  }
  return k;
}
vec4 impactTurn(float angle,vec3 axis,vec4 q){
  vec4 turn=vec4(cos(angle*.5),sin(angle*.5)*axis);
  return vec4(turn.x*q.x-dot(turn.yzw,q.yzw),turn.x*q.yzw+q.x*turn.yzw+cross(turn.yzw,q.yzw));
}
float impactHash(vec3 v){return fract(sin(dot(v,vec3(12.9898,78.233,37.719)))*43758.5453);}
// The ground under a place, from the terrain samples of the ground cover near the eye.
float impactGround(vec2 xy,float fallback){
  vec3 profile;
  float d=distance(xy,eye.xy);
  if(d<119.&&coverProfile(xy,0,profile))return profile.x;
  if(d<204.&&coverProfile(xy,1,profile))return profile.x;
  return fallback;
}
// Brings a standing splat down onto a rubble heap on the ground at floorZ: each
// splat drops a little after the last and faster as it falls, spread outward
// and away from the blast, tumbled, darkened and dusty. Returns how far it fell.
float impactCollapse(inout vec4 p,inout vec4 q,inout vec4 s,inout vec3 color,float floorZ,vec2 away,float k){
  float fall=smoothstep(.42,.58,impactBlast);
  float h=p.z-floorZ;
  if(fall<=0.||h<.3)return 0.;
  vec4 r=vec4(impactHash(p.xyz),impactHash(p.zxy),impactHash(p.yzx),impactHash(p.xzy));
  float t=clamp(k*1.35-.35*r.x,0.,1.),e=t*t*fall;
  float heap=(.2+2.3*r.y*r.y)*min(1.,h/5.);
  vec2 spread=p.xy+away*h*.35*r.z+(r.wz-.5)*h*.25;
  p.xyz=mix(p.xyz,vec3(spread,floorZ+heap),e);
  float spin=6.2831853*r.w;
  q=impactTurn(e*(.6+1.4*r.x),vec3(cos(spin),sin(spin),0.),q);
  // Thin wall and roof splats break into chunks.
  s.xyz=mix(s.xyz,vec3(min(.5,.27*(s.x+s.y+s.z))*(.6+.6*r.z)),e);
  color=mix(color*(1.-.35*e),vec3(.50,.46,.41)*(.8+.4*r.y),.45*e);
  impactRuin=max(impactRuin,e);
  return e;
}
// Moves, turns and tints one splat by the impact map. Ground and loose splats
// follow the new ground; trees and plants fall away from the blast; houses
// (batch kind 5) collapse into a heap, the whole house read at its origin.
void impactSplat(inout vec4 p,inout vec4 s,inout vec4 q,vec4 surface,inout vec3 color,inout vec3 origin){
  impactPlane=vec3(0);
  if(impactOffset<0||s.w==2.||batchKind==1||batchKind==2||batchKind==6||batchKind==10||batchKind==-3)return;
  int m=int(surface.a);
  if(m==M_seaWater||m==M_seaFoam||m==M_surfFoam||m==M_wheelDust||m==M_mistBank||m==M_rainDrop)return;
  bool placed=batchKind==3||batchKind==5||batchKind==8;
  vec3 foot=batchKind==8?vec3(p.xy,0.):vec3(0);
  vec2 at=placed?origin.xy+(orientation*foot).xy:p.xy;
  if(!impactAt(at))return;
  if(!placed){
    // Roofs, cornices, balconies and other built splats above the ground come
    // down with the houses; rock and terrain stay.
    bool built=batchKind==0&&s.w!=3.&&(m==M_plain||m==M_streetlampBulb||m==M_streetlampGlow||m==M_windowGlass||m==M_windowGlassFar);
    float ground=built&&impactBlast>.42?impactGround(p.xy,p.z):p.z;
    if(p.z-ground>.3){
      float k=impactShock(at,1.7);
      impactCollapse(p,q,s,color,ground,vec2(cos(impactDir),sin(impactDir)),k);
      p.z+=impactHeight*min(1.,k*3.);
      color=mix(color,vec3(.09,.07,.06),.8*impactScorch*k);
      return;
    }
    float k=impactShock(at,.35);
    vec2 g=impactSlope*k;float lean=length(g);
    p.z+=impactHeight*k;
    if(lean>.002){
      q=impactTurn(atan(lean),vec3(g.y,-g.x,0.)/lean,q);
      s.xy*=sqrt(1.+lean*lean);
    }
    if(s.w==3.)impactPlane=vec3(impactHeight*k,g);
    float burn=impactScorch*k,dusty=impactEjecta*k;
    color=mix(color,vec3(.76,.68,.57)*(.86+.28*impactHash(p.xyz)),.62*dusty);
    color=mix(color,vec3(.12,.10,.09)*(.8+.4*impactHash(p.yzx)),.88*burn);
    impactGlow*=burn*burn;
    // Broad splats laid over the ground (field strips, road surface) would move
    // as rigid terraces down the bowl: they are blasted away and the fine ground shows.
    if(batchKind==0&&max(s.x,s.y)>1.3)p.w*=1.-smoothstep(.15,.45,max(abs(impactHeight),impactScorch))*k;
    // Grass and moss are blown away near the bowl and burnt in it.
    if(batchKind==4||m==M_grass)p.w*=1.-smoothstep(.25,.65,max(impactScorch,.75*impactBlast))*k;
    return;
  }
  float k=impactShock(at,batchKind==5?1.7:batchKind==3?1.1:.5),dz=impactHeight*min(1.,k*3.);
  origin.z+=dz;
  float hash=impactHash(p.xyz),blast=impactBlast;
  vec3 away=vec3(cos(impactDir),sin(impactDir),0.);
  impactGlow=0.;
  if(batchKind==5){
    // A storey of wall: down to the ground under it (its origin is the storey's floor).
    float ground=impactGround(origin.xy,origin.z-dz)+dz;
    impactCollapse(p,q,s,color,ground-origin.z,(inverse(orientation)*away).xy,k);
    color=mix(color,vec3(.09,.07,.06),.8*impactScorch*k);
    return;
  }
  // Trees fall as a whole about the root; soft plants each about their own stalk.
  float angle=batchKind==3?1.48*smoothstep(.30,.65,blast)+.22*smoothstep(.12,.30,blast)*(1.-smoothstep(.30,.65,blast))
    :1.35*smoothstep(.08,.45,blast)*smoothstep(.04,.22,p.z);
  angle*=batchKind==3?k*k:k;
  if(angle>.001){
    mat3 lay=inverse(orientation)*bendOver(angle,impactDir)*orientation;
    p.xyz=foot+lay*(p.xyz-foot);
    q=impactTurn(angle,normalize(inverse(orientation)*vec3(-sin(impactDir),cos(impactDir),0.)),q);
  }
  // Burnt close to the bowl, powdered with light ejecta further out.
  float burn=(batchKind==3?max(impactScorch,.75*smoothstep(.8,1.,blast)):min(1.,1.6*impactScorch))*k;
  bool leaves=m==M_foliageMass||m==M_nearFoliage||m==M_leafSpray||m==M_coniferMass||(m>=M_pineCrown&&m<=M_oliveCrown);
  if(leaves)p.w*=1.-.85*burn;
  color=mix(color,vec3(.72,.65,.55)*(.85+.3*hash),.55*impactEjecta*k);
  color=mix(color,vec3(.09,.07,.06),.85*burn);
  // In the bowl itself nothing stands any more.
  p.w*=1.-smoothstep(.55,.85,impactScorch)*k;
}
// Light of the impact: the flash, and the glowing floor of a fresh crater.
vec3 impactLight(vec3 pigment,vec3 world,bool sky){
  if(impactFlash.w>.001)pigment+=vec3(1.,.78,.52)*impactFlash.w*(sky?.3:exp(-distance(world,impactFlash.xyz)*.011));
  pigment+=vec3(1.4,.45,.08)*impactGlow;
  if(night&&impactRuin>0.)pigment*=1.-.85*impactRuin;
  return pigment;
}`;
