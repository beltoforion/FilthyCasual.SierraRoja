import {clamp,random,rgb,shade,TAU} from './cloud.js';
import {rockGrid,rockSpan} from './rock-mesh.js';
import {smooth} from './regions.js';

// A regional stratigraphic column in metres. Bedding dips across the entire
// outcrop so adjoining buttresses expose the same bed at the same elevation.
const beds=[
  [2.4,'a96849'],[.60,'784731'],[1.65,'d19b69'],[.45,'ebbb81'],
  [2.75,'a66043'],[1.05,'814b38'],[.53,'d9a471'],[1.36,'bc7951'],
  [2.26,'c58a60'],[.51,'8e553f'],[1.58,'d9a679'],[.77,'a36347']
].map(([thick,col])=>[thick,rgb(col)]);
const period=beds.reduce((sum,b)=>sum+b[0],0);
export function bedding(x,y,z){
  const level=z+.050*x-.027*y+.48*Math.sin(.071*x+.038*y)+.20*Math.sin(.14*y-.063*x);
  let t=(level%period+period)%period;
  for(const [thick,col] of beds){
    if(t<thick)return {col,lip:smooth(t/.27)*(1-smooth((t-.32)/.46)),base:t};
    t-=thick;
  }
  return {col:beds[0][1],lip:0,base:0};
}

// Erosion follows two sets of joints. One vertical section per azimuth
// keeps even narrow fissures connected all the way up to the cap.
export function carveMesa(route,height,cx,cy,rx,ry,H,phase,obstacle){
  const base=height(cx,cy),size=Math.min(rx,ry),top=base+H;
  route.talus.add(cx,cy,base,rx,ry,H,phase[0]);
  const cols=8*Math.max(6,Math.ceil((rx+ry)*.42));
  const rows=8*Math.max(3,Math.ceil(H/3.6)),cap=8*Math.ceil(Math.max(rx,ry)/8);
  const taper=.13+.105*Math.sin(phase[4]),c=Math.cos(phase[1]),s=Math.sin(phase[1]);
  const rust=rgb('bb6845'),ochre=rgb('dfa474');
  // A tilted resistant bed, cut by faults in two directions. Sample its
  // height and colour in world space, including at the shared centre.
  function table(x,y){
    const u=x*c+y*s,v=y*c-x*s;
    const fault=Math.tanh(3*Math.sin(.18*u+.048*v+phase[2]+.32*Math.sin(.35*v)));
    const block=Math.tanh(4*Math.sin(.39*v+.07*u+phase[3]));
    return top-.05*(x-cx)+.027*(y-cy)+Math.min(1,H/14)*(.53*fault+.26*block+
      .18*Math.sin(.91*u+.24*v)+.12*Math.cos(1.34*v-.62*u));
  }
  let dx,dy,foot,rim,face,cut,stain,rimRadius;
  rockGrid(route,'mesa',cols,rows+cap,(i,j)=>{
    if(!j){
      const a=TAU*(i%cols)/cols,u=a+phase[1];
      dx=rx*Math.cos(a);dy=ry*Math.sin(a);
      const joint=.5+.5*Math.cos(.42*dx+.15*dy+phase[2]+.53*Math.sin(.39*dy));
      const seam=.5+.5*Math.sin(.65*dy-.23*dx+phase[3]+.71*Math.sin(.61*dx));
      cut=joint**11+.62*seam**8;
      stain=(.5+.5*Math.cos(1.32*dy+.85*dx+phase[5]))**4;
      const plane=1/Math.sqrt(Math.sqrt(Math.cos(u)**4+Math.sin(u)**4));
      face=plane*(.83+.072*Math.sin(3*a+phase[0])+.045*Math.cos(5*a+phase[3]));
      foot=height(cx+dx*face,cy+dy*face)-.7;
      const edge=face-taper-.04-.14*cut;
      rim=table(cx+dx*edge,cy+dy*edge);
    }
    const h=Math.min(1,j/rows),f=1-Math.max(0,j-rows)/cap;
    let z=foot+(rim-foot)*h;
    if(j<=rows){
      const retreat=taper*smooth((h-.24)/.11)+.064*smooth((h-.66)/.04);
      const brow=.056*smooth((z-rim+2.3)/1.1)-.047*smooth((z-rim+.65)/.65);
      const width=face+.29*Math.exp(-h*8)-retreat+brow-(.06+.09*h)*cut;
      const bed=bedding(cx+dx*width,cy+dy*width,z);
      rimRadius=width+(.22*bed.lip-.13*Math.exp(-bed.base*5))/size;
      // Contact along the exposed wall, inside the skirt of scree.
      if(i<cols&&j===Math.round(.32*rows)){
        const radius=Math.min(1.5,size*.24),r=rimRadius-radius/Math.hypot(dx,dy);
        obstacle(cx+dx*r,cy+dy*r,radius,rim,foot);
      }
    }
    const x=cx+dx*rimRadius*f,y=cy+dy*rimRadius*f;
    if(j>=rows)z=table(x,y);
    const bed=bedding(x,y,z),pale=.5+.5*Math.sin(.31*z+.018*x-.009*y);
    const dust=j>=rows?1:smooth((z-rim+1.1)/1.2);
    const shadeFactor=1.03+.08*bed.lip-.13*Math.exp(-bed.base*6)
      -smooth((f-.86)/.14)*(.25*cut+.18*stain*smooth(h))-.17*(1-smooth(h/.36));
    const col=bed.col.map((v,k)=>.5*v+.5*(rust[k]+(ochre[k]-rust[k])*(.42*pale+.58*dust)));
    return [x,y,z,shade(col,shadeFactor)];
  });
}

// Each record is one local surface sample with its two measured tangent vectors.
// The GPU places a denser set of independent Gaussians around nearby samples.
export function makeRockDetail(){
  const tiles=new Map(),size=24;
  function patch(p,u,v,c,rubble=0,material=44){
    const ix=Math.floor(p[0]/size),iy=Math.floor(p[1]/size);
    const small=rubble>0&&Math.max(Math.hypot(...u),Math.hypot(...v))<1.6,key=ix+','+iy+','+Number(small);
    let tile=tiles.get(key);
    if(!tile){tile={x:(ix+.5)*size,y:(iy+.5)*size,lo:p[2],hi:p[2],small,records:[]};tiles.set(key,tile)}
    tile.lo=Math.min(tile.lo,p[2]);tile.hi=Math.max(tile.hi,p[2]);
    tile.records.push(...p,1,...u,rubble,...v,0,...c,material);
  }
  function clast(x,y,z,rx,ry,rz,a,col,material=44){
    const c=Math.cos(a),s=Math.sin(a);
    const phase=x*.71+y*.37,top=[x+.14*c*rx,y+.14*s*rx,z+1.02*rz];
    const foot=[],rim=[];
    // Corners at irregular angles and distances, and a top that slopes its own way:
    // no two blocks alike.
    const hash=k=>{const h=Math.sin(phase*12.9898+k*78.233)*43758.5453;return h-Math.floor(h)};
    const slope=TAU*hash(9),tip=.18+.22*hash(10);
    for(let i=0;i<6;i++){
      const b=TAU*(i+.13*Math.sin(phase+2*i)+.22*(hash(i)-.5))/6,shape=.84+.28*hash(i+20);
      const u=Math.cos(b)*rx*shape,v=Math.sin(b)*ry*shape,dx=c*u-s*v,dy=s*u+c*v;
      const inward=.62+.26*hash(i+40);
      foot.push([x+dx,y+dy,z-.17*rz]);rim.push([top[0]+dx*inward,top[1]+dy*inward,top[2]+(tip*Math.cos(b-slope)-.10*Math.sin(b))*rz]);
    }
    for(let i=0;i<6;i++){
      const j=(i+1)%6,A=foot[i],B=foot[j],C=rim[i],D=rim[j];
      const mid=C.map((v,k)=>(v+D[k])*.5),edge=D.map((v,k)=>v-C[k]);
      patch(A.map((v,k)=>(v+B[k]+C[k]+D[k])*.25),A.map((v,k)=>(B[k]-v+edge[k])*.5),
        mid.map((v,k)=>v-(A[k]+B[k])*.5),shade(col,.82+.16*Math.cos(a+i*TAU/6+1.1)),1,material);
      patch(top.map((v,k)=>(v+mid[k])*.5),edge,mid.map((v,k)=>v-top[k]),shade(col,1.06+.05*Math.sin(i+phase)),2,material);
    }
  }
  return {patch,clast,tiles};
}

// Project solid cliff and cap samples onto a coarser height field. Ignore
// loose rubble and keep the footprint local to the centre of each cell.
export function* surveyRock(tiles,{x0,y0,dx,nx,ny},top,meshes=[]){
  for(const {data} of meshes){
    for(let k=0;k<data.length;k+=6){
      const u=(data[k]-x0)/dx,v=(data[k+1]-y0)/dx;
      const i=Math.round(u),j=Math.round(v);
      if(i<0||i>=nx||j<0||j>=ny||Math.abs(i-u)>.2||Math.abs(j-v)>.2)continue;
      top[i+j*nx]=Math.max(top[i+j*nx],data[k+2]);
    }
    yield;
  }
  let batch=0;
  for(const {records,small} of tiles?.values()??[]){
    if(small)continue;
    for(let k=0;k<records.length;k+=16){
      if(records[k+7])continue;
      const u=(records[k]-x0)/dx,v=(records[k+1]-y0)/dx;
      const i=Math.round(u),j=Math.round(v);
      if(i<0||i>=nx||j<0||j>=ny||Math.abs(i-u)>.2||Math.abs(j-v)>.2)continue;
      const index=i+j*nx;
      top[index]=Math.max(top[index],records[k+2]);
    }
    batch+=records.length/16;
    if(batch>12000){yield;batch=0}
  }
}

// Broad debris fans use the same height field for the terrain, vegetation and suspension.
export function makeTalus(){
  const cell=80,tiles=new Map(),formations=[];
  function add(x,y,z,rx,ry,h,phase){
    const f={x,y,z,rx,ry,h,phase};formations.push(f);
    for(let i=Math.floor((x-3.4*rx)/cell);i<=Math.floor((x+3.4*rx)/cell);i++)
      for(let j=Math.floor((y-3.4*ry)/cell);j<=Math.floor((y+3.4*ry)/cell);j++){
        const key=i+','+j;
        if(!tiles.has(key))tiles.set(key,[]);
        tiles.get(key).push(f);
      }
  }
  const empty=[];
  const nearby=(x,y)=>tiles.get(Math.floor(x/cell)+','+Math.floor(y/cell))??empty;
  function rise(x,y){
    let high=0;
    for(const f of nearby(x,y)){
      const u=(x-f.x)/f.rx,v=(y-f.y)/f.ry,r=Math.hypot(u,v);
      if(r>3.4)continue;
      const a=Math.atan2(v,u),toe=2.65+.35*Math.sin(3*a+f.phase)+.25*Math.cos(5*a-f.phase);
      const t=clamp((toe-r)/(toe-.78),0,1);
      high=Math.max(high,f.h*.31*t*t*(1+.11*Math.cos(6*a+f.phase)));
    }
    return high;
  }
  return {add,rise,formations,nearby};
}

export function addArch(cloud,route,height){
  const ax=322,ay=-756,az=height(ax,ay),rnd=random(21467);
  // The leaning joint-bounded pier sits opposite a long, stepped abutment.
  const relief=(u,h)=>.61*Math.sin(u*.71+h*.17)+.25*Math.cos(1.7*u-.31*h)
    -1.32*Math.pow(.5+.5*Math.sin(1.36*u+.33*Math.sin(h*.46)),7);
  function profile(u){
    const stack=1.55*smooth((u-6)/1.2)-1.12*smooth((u-17)/1.6)+.82*smooth((u+12)/.65);
    const roof=18.6+stack+.28*Math.sin(u*.60)+.22*Math.sin(u*1.72)
      -Math.max(0,-u-14.6)*4.3-Math.max(0,u-15)*.71;
    const opening=Math.max(0,1-Math.pow(Math.abs((u+.6)/11.45),3.7));
    const soffit=opening**.52*(14.6+.55*Math.sin(u*.58)-.12*u);
    return [roof,soffit];
  }
  function section(u,h){
    const depth=2.25+1.35*Math.sin(.18*u+.5)**2+3.1*Math.exp(-h*.17);
    return [depth+relief(u,h),1.1*Math.sin(u*.21)+u*.14];
  }
  rockSpan(route,'redArch',224,72,32,(t,side,f)=>{
    const u=-20+62*t,x=ax+u,[roof,soffit]=profile(u);
    const bottom=soffit>0?soffit:height(x,ay)-az-1;
    const h=bottom+f*Math.max(0,roof-bottom),z=az+h;
    const [depth,skew]=section(u,h);
    const y=ay+skew+side*(depth+.31*bedding(x,ay,z).lip);
    const bed=bedding(x,y,z);
    const cracks=(.5+.5*Math.cos(u*1.26+.43*Math.sin(h*.36)))**14;
    const varnish=.11*cracks+.105*(.5+.5*Math.sin(u*.62+h*.11))*Math.exp(-((h-11)**2)/45);
    return [x,y,z,shade(bed.col,(1-varnish)*(bed.base<.19?.83:1))];
  });
  route.archShadows=[
    {x:ax-13,y:ay,z:az,rx:4.7,ry:3.3,h:18},{x:ax+15,y:ay+1,z:az,rx:8,ry:4,h:19},
    {x:ax,y:ay,z:az+14,rx:11.5,ry:3,h:5}
  ];
  for(const side of [-1,1]){
    const x=ax+side*(side>0?21:15);
    for(let i=0;i<1750;i++){
      const a=rnd(0,TAU),r=Math.sqrt(rnd(0,1)),dx=r*(side>0?21:10)*Math.cos(a),dy=r*15*Math.sin(a);
      const px=x+dx,py=ay+dy,t=(1-r)**1.6,s=rnd(.16,1.05)*(.45+t);
      if(route.nearest(px,py).d<6.4)continue;
      const z=height(px,py)+(side>0?5.8:4.2)*t+s*.15;
      cloud.add(px,py,z,s*1.36+.07,s*.92+.06,s*.62+.04,
        shade(bedding(px,py,z).col,rnd(.68,1.11)),a,.98,8,0,0,32);
    }
  }
}
