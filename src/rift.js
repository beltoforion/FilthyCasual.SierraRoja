// La Grieta, an independent basaltic fissure on the northern heath. The road
// follows the southern foot of the ridge. The break propagates west to east.
import {smooth} from './regions.js';
import {random,shade,rgb} from './cloud.js';
import {M} from './materials.js';
import {fractures,tindars,station,ridgeHeight} from './fractures.js';
export {fractures,tindars};
export {chooseRun} from './fractures.js';
import {due} from './engine/steps.js';

export const fissure={name:'La Grieta',from:[-1440,1695],to:[-690,1785],opens:1,rise:18,peak:1120,hold:154,end:240};
export const riftRoad='Camino de la Grieta';
const start=fissure.from[0],end=fissure.to[0];
export const riftY=x=>1695+.12*Math.min(820,x-start)+4*Math.sin((x-start)*.042)+1.4*Math.sin((x-start)*.117);
const taper=x=>smooth((x-start+54)/64)*smooth((end+54-x)/64);
export function ridge(x,y){
  const relief=ridgeHeight(x,y);
  if(x<start-54||x>end+54||y<1570||y>1910)return relief;
  const d=y-riftY(x),broad=smooth(1-Math.abs(d)/110),crest=smooth(1-Math.abs(d)/37);
  return relief+taper(x)*(broad*(11+2.7*Math.sin(x*.035)+1.2*Math.sin(x*.115+d*.08))+crest*5.5);
}
export function riftTint(x,y,base,light){
  const k=smooth(ridge(x,y)/9);
  if(!k)return base;
  const moss=.5+.24*Math.cos(x*.17+y*.041)+.25*Math.sin(x*.08-y*.13);
  const c=[.21+.16*moss,.21+.19*moss,.23+.04*moss];
  return base.map((v,i)=>v+(c[i]*light-v)*k);
}

// Cross section through two staggered normal faults and a narrower parallel
// fracture. Use the same dimensions, opening front and relief in the shader.
const width=s=>5.3+1.35*Math.sin(s*.081)+.72*Math.sin(s*.27);
const branch=s=>21+4*Math.sin(s*.028)+1.2*Math.sin(s*.15);
// Historic saves used an eastward X coordinate on one of five lines.
// Only those saves use this parameterisation. New runs use arc length.
export const legacyRun={x:start,line:0,length:end-start};
export function vent(run,d){
  if(run.offset!=null)return station(fractures[run.line],run.offset+d);
  const x=run.x+d;
  return [x,riftY(x)-740*run.line,1,0];
}
export function runPath(run){
  const n=Math.ceil(run.length/6);
  return Array.from({length:n+1},(_,i)=>vent(run,i*run.length/n).slice(0,2));
}

// Rasterise the actual polyline once per rupture. A cell belongs to the
// nearest segment even at a bend. Crossings keep the deeper cut, and a
// reactivation only adds heat. All consumers sample the same 2 m field.
export const fieldSize=2048;
const x0=-3328,y0=-1856;
function footprint(run){
  const points=runPath(run),cells=new Map(),legacy=run.offset==null,r=legacy?30:14;
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1],[u,v]=points[i],dx=u-x,dy=v-y,len=Math.hypot(dx,dy);
    const left=Math.ceil((Math.min(x,u)-r-x0)/2),bottom=Math.ceil((Math.min(y,v)-r-y0)/2);
    for(let b=bottom;b<=(Math.max(y,v)+r-y0)/2;b++)for(let a=left;a<=(Math.max(x,u)+r-x0)/2;a++){
      const ax=x0+2*a-x,by=y0+2*b-y,t=Math.max(0,Math.min(1,(ax*dx+by*dy)/(len*len)));
      const dist=(ax-t*dx)**2+(by-t*dy)**2,k=4*(b*fieldSize+a);
      if(dist>r*r||cells.get(k)?.dist<=dist)continue;
      const along=(i-1+t)*run.length/(points.length-1);
      const s=legacy?run.x+along-start:run.offset+along+run.line*71;
      const d=Math.sign(dx*by-dy*ax)*Math.sqrt(dist),w=width(s);
      const core=smooth((w+.7-Math.abs(d))/1.4);
      const shoulder=smooth((w+5.4-Math.abs(d))/1.8);
      const split=legacy?smooth((3-Math.abs(d-branch(s)))/1.6)*smooth(.6+Math.sin(.034*s)):0;
      const depth=core*(7.8+1.6*Math.sin(.033*s))+shoulder*(d<0?1.5:3.2)+split*4.2;
      cells.set(k,{k,along,dist,depth,core});
    }
  }
  return [...cells.values()].filter(c=>c.depth>0).sort((a,b)=>a.along-b.along);
}
export function makeFaults(){
  let data=null,version=0,dirty=null;
  // Concurrent opening fronts each scan their own footprint just once.
  const opening=new Map();
  function paint(run,front,hot){
    data??=new Uint8Array(fieldSize*fieldSize*4);
    const cursor=opening.get(run)??{cells:footprint(run),first:0};
    const cells=cursor.cells;
    let first=hot?cursor.first:0;
    let left=fieldSize,bottom=fieldSize,right=-1,top=-1;
    for(let i=first;i<cells.length;i++){
      const {along,k,depth,core}=cells[i];
      if(along>front)break;
      const f=smooth(Math.min(along,run.length-along,front-along)/12);
      if(along+12<=front)first=i+1;
      const cut=Math.round(f*depth*255/16);
      if(cut>data[k+2]||(cut===data[k+2]&&cut&&Math.round(255*f)>data[k])){
        data[k]=Math.round(255*f);data[k+1]=Math.round(255*core);data[k+2]=cut;
      }
      data[k+3]=hot?Math.max(data[k+3],Math.round(f*255)):0;
      const a=k/4%fieldSize,b=Math.floor(k/4/fieldSize);
      left=Math.min(left,a);bottom=Math.min(bottom,b);right=Math.max(right,a);top=Math.max(top,b);
    }
    if(!hot)opening.clear(); // Surviving fronts will repaint any intersections.
    else if(front>=run.length+12)opening.delete(run);
    else{cursor.first=first;opening.set(run,cursor)}
    if(right<left)return;
    version++;
    if(dirty){left=Math.min(left,dirty.left);bottom=Math.min(bottom,dirty.bottom);right=Math.max(right,dirty.right);top=Math.max(top,dirty.top)}
    dirty={left,bottom,right,top};
  }
  function sample(x,y,channel){
    const u=(x-x0)/2,v=(y-y0)/2;
    if(!data||u<0||v<0||u>=fieldSize-1||v>=fieldSize-1)return 0;
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=4*(j*fieldSize+i)+channel,l=k+4*fieldSize;
    return ((1-b)*((1-a)*data[k]+a*data[k+4])+b*((1-a)*data[l]+a*data[l+4]))/255;
  }
  return {paint,drop:(x,y)=>16*sample(x,y,2),heat:(x,y)=>sample(x,y,3),
    get version(){return version},get data(){return data},
    changes(){const r=dirty;dirty=null;return r},
    clear(){data=dirty=null;opening.clear();version++}};
}
export const riftProfileShader=`
uniform highp sampler2D riftMap;
vec4 riftProfile(vec2 xy,float front){
  if(front<=0.)return vec4(0);
  vec2 uv=((xy-vec2(${x0}.,${y0}.))*.5+.5)/${fieldSize}.;
  return textureLod(riftMap,uv,0.)*vec4(1.,1.,16.,1.);
}
`;
export const riftShader=`
  if(batchKind<=0||batchKind==3||batchKind==4||batchKind==7||batchKind==8){
    bool rooted=batchKind==3||batchKind==8;
    vec2 xy=rooted?origin.xy:p.xy;
    bool wall=surface.a==float(M_riftWall);
    float along=xy.x+1440.;
    if(rift.x>0.&&s.w!=2.){
      vec4 profile=riftProfile(xy,rift.x);
      float kept=lavaKept(xy,0.),split=profile.x*kept,core=profile.y,dz=profile.z*kept;
      if(wall){
        p.w*=split;
        color=mix(color,vec3(.35,.34,.32),.25);
        color+=vec3(.62,.094,.008)*rift.y*profile.w*(.6+.4*sin(3.*seconds+along));
      }else{
        if(rooted)origin.z-=dz;
        else p.z-=dz;
        if(s.w==3.)impactPlane.x-=dz;
        color=mix(color,vec3(.073,.071,.082)+vec3(2.,.32,.014)*rift.y*profile.w*core,smoothstep(.6,5.,dz));
      }
    }else if(wall)p.w=0.;
  }`;

// Prismatic jointing in the newly exposed cliffs. The height of the cut
// varies along the strike. A stepped cap, deep faces and fallen blocks
// break up the skyline without a mesh following the car.
export function* addRift(land,route,obstacle,detail){
  // Broken basalt: tilted dark cores at distance, individual weathered
  // facets, spalls and sharp rubble in the nearby rock tiles.
  const chip=random(0xd5128);
  function block(x,y,z,rx,ry,h,c,yaw){
    const scale=Math.min(1,1.05/Math.max(rx,ry));
    rx*=scale;ry*=scale;h*=scale;
    land.box([x,y,z+h*.23],[rx*.69,ry*.68,h*.49],tilted(yaw,chip(-.42,.42)),shade(c,.77),{material:M.solidRock});
    detail?.clast(x,y,z-.18*h,rx,ry,h,yaw,c,M.graniteDetail);
    if(h<.38)return;
    for(let i=0;i<5;i++){
      const a=chip(0,6.28),d=chip(.58,1.54),r=h*chip(.09,.48);
      const u=x+Math.cos(a)*rx*d,v=y+Math.sin(a)*ry*d;
      detail?.clast(u,v,route.ground(u,v)-r*.21,r,r*chip(.5,.91),r*chip(.6,1.18),a,shade(c,chip(.62,1.28)),M.graniteDetail);
    }
  }
  // Remnants of previous flows. A cap of oxidised stone and turf
  // follows the irregular tops of fluted, jointed basalt faces.
  const rock=random(0xf593);
  for(const [cx,offset,length,high] of [[-1398,-49,48,5],[-1327,55,90,8],[-1270,-55,46,5.5],
      [-1140,48,79,6],[-1049,-57,61,6.7],[-946,45,56,4.2],[-862,-53,51,5.1],[-740,62,81,8]]){
    if(due())yield;
    for(let d=-length/2;d<length/2;d+=rock(.89,1.64)){
      const x=cx+d,y=riftY(cx)+offset+d*.18+Math.sin(d*.22)*1.25+rock(-.4,.4);
      if(route.nearest(x,y).d<14)continue;
      const z=route.ground(x,y),h=high*smooth((length/2-Math.abs(d))/14)*rock(.82,1.11);
      const yaw=rock(-.16,.5),w=rock(.65,1.14),r=rock(1.38,2.38);
      const tone=shade(rgb('686668'),rock(.78,1.29));
      if(h>.65)obstacle(x,y,w,z+h,z-2);
      land.boxUpright(x,y,z-2,z+h,yaw,w,r,tone,{material:M.solidRock});
      const cap=shade(rgb('636144'),rock(.8,1.2));
      const sn=Math.sin(yaw),cs=Math.cos(yaw);
      // The joints break the face into courses. Lichen stays in patches
      // on the exposed upper edges, well below the size of the column.
      for(const side of [-1,1]){
        for(let top=h;top>-.2;){
          const thickness=chip(.32,1.25),inset=r+chip(-.18,.24);
          const u=x-side*inset*sn,v=y+side*inset*cs;
          detail?.clast(u,v,z+top-thickness,w*chip(.8,1.24),chip(.26,.64),thickness,yaw,shade(tone,chip(.62,1.16)),M.graniteDetail);
          top-=thickness*.86;
        }
      }
      for(let j=0;j<6;j++){
        const d=(j-2.5)*r/3;
        detail?.clast(x-d*sn,y+d*cs,z+h-.14,w*chip(.78,1.15),r*.29,chip(.18,.51),yaw,
          chip(0,1)<.27?cap:shade(tone,chip(.8,1.2)),M.graniteDetail);
      }
      for(let j=0;j<3;j++){
        const a=x+rock(-.8,.8),b=y+rock(-6,6),scale=rock(.31,1.21);
        block(a,b,route.ground(a,b),scale*.76,scale,.86*scale,tone,rock(-1,1));
      }
    }
  }
  const rand=random(0x714fd36),breaks=random(0x3da66),basalt=rgb('656771'),rust=rgb('674338');
  function tilted(yaw,k){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    return {x:[c,s,k],z:[-k*c,-k*s,1]};
  }
  for(let x=start;x<=end;x+=rand(1.3,2.1)){
    if(due())yield;
    const s=x-start,y=riftY(x),w=width(s);
    for(const dir of [-1,1]){
      const edge=y+dir*(w+.55),z=route.ground(x,edge);
      const h=dir<0?1.5:3.2,cap=z-h+rand(-1.25,.25);
      const tint=shade(rand(0,1)<.12?rust:basalt,rand(.65,1.15));
      land.box([x,edge,cap-5.7],[rand(.86,1.22),rand(.72,1.34),5.7],rand(-.22,.31),tint,{material:M.riftWall});
      const ledge=cap-breaks(.3,4.);
      land.box([x,edge-dir*.93,ledge-4.],[rand(.45,.88),.51,4.],tilted(breaks(-.45,.45),breaks(-.08,.08)),shade(tint,1.24),{material:M.riftWall});
      // Fragments at the foot of the cut follow the uneven trench floor.
      // They use the walls' opening mask and disappear with them on reset.
      for(let j=0;j<3;j++){
        const a=x+breaks(-.75,.75),b=edge-dir*breaks(1.7,Math.min(w,3.8));
        const r=breaks(.17,.8),floor=route.ground(a,b)-(9.9+1.6*Math.sin(.033*s));
        land.box([a,b,floor+r*.17],[r,r*breaks(.5,.94),r*breaks(.38,.93)],
          tilted(breaks(-3.14,3.14),breaks(-1,1)),shade(tint,breaks(.8,1.55)),{material:M.riftWall,layer:12});
      }
      const u=x+rand(-1,1),v=y+dir*rand(7,11);
      block(u,v,route.ground(u,v)+rand(-.24,.04),rand(.6,1.4),rand(.4,1.2),rand(.35,1.25),shade(tint,1.22),rand(-.7,.7));
    }
    // Old, lichen-covered outcrops and talus on the two outer slopes.
    if(rand(0,1)<.15){
      const offset=rand(38,76)*(rand(0,1)<.5?1:-1);
      for(let j=0;j<22;j++){
        const u=x+rand(-10,10),v=y+offset+rand(-4,4);
        if(route.nearest(u,v).d<12)continue;
        const h=rand(.24,2.6),z=route.ground(u,v);
        block(u,v,z,.7*h,.49*h,.63*h,shade(rand(0,1)<.18?rgb('615e49'):basalt,rand(.57,1.12)),rand(-1.3,1.5));
      }
    }
  }
  // Broken joints follow the local strike of each mapped fracture.
  for(const [line,t] of fractures.entries()){
    for(let l=1;l<t.length;l+=breaks(1.8,2.6)){
      if(due())yield;
      const [x,y,dx,dy]=station(t,l),s=l+line*71,w=width(s),yaw=Math.atan2(dy,dx);
      for(const side of [-1,1]){
        const u=x-side*dy*(w+.45),v=y+side*dx*(w+.45);
        const top=route.ground(u,v)-(side<0?1.5:3.2)+breaks(-1.3,.14);
        const tone=shade(basalt,breaks(.5,1.08));
        land.box([u,v,top-5.7],[breaks(1.13,1.58),breaks(.75,1.26),5.7],yaw+breaks(-.18,.18),tone,{material:M.riftWall});
        const r=breaks(.26,.96),offset=side*breaks(1.4,3.8);
        land.box([u+dy*offset,v-dx*offset,top-7.5+r],[r,r*.71,r*.85],
          tilted(yaw+breaks(-1,1),breaks(-.8,.8)),shade(tone,1.31),{material:M.riftWall,layer:12});
      }
    }
  }
}
