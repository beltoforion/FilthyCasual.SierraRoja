import {clamp} from './cloud.js';
import {smooth} from './regions.js';

// The two envelopes are the lowest cuts and smallest fills compatible with a
// 12% grade on every connected alignment. Shared vertices bind the elevation
// at a junction before smoothing the vertical curves on either side.
// pinned(x,y): true where a node must keep the terrain's height, as where a side road meets a graded road;
// a number where it must have that height instead, as on a bridge and its approaches (bridges.js).
export function makeRoadGrade(paths,terrain,{pinned=()=>false}={}){
  const step=4,limit=.12,nodes=[],vertices=new Map(),edges=[],walks=[];
  const id=(x,y)=>Math.round(x*1000)+','+Math.round(y*1000);
  function node(x,y){
    const key=id(x,y);let p=vertices.get(key);if(p)return p;
    const z=terrain(x,y),urban=x>=312&&x<=520,exit=Math.abs(y)-96,pin=pinned(x,y),held=typeof pin==='number'?pin:z,fixed=urban&&exit<=0||!!pin||pin===0;
    // Leave the surveyed flat city grid at its original 0.8% grade. The
    // allowable cut or fill opens quadratically outside its last cross street.
    const transition=urban&&exit>0&&exit<68,city=7+.008*y,rise=.00145*exit*exit;
    p={x,y,z,lo:held,hi:held,floor:fixed?held:transition?city-rise:-Infinity,
      ceiling:fixed?held:transition?city+rise:Infinity,fixed,links:[]};vertices.set(key,p);nodes.push(p);return p;
  }
  const joins=new Set(paths.flatMap(path=>[id(...path.points[0]),id(...path.points.at(-1))]));
  for(const path of paths){
    const stops=[0,...path.segments.filter(s=>s.start>0&&joins.has(id(s.x,s.y))).map(s=>s.start),path.length];
    const walk=[];
    for(let i=1;i<stops.length;i++){
      const span=stops[i]-stops[i-1],parts=Math.max(1,Math.round(span/step));
      for(let j=0;j<parts;j++){
        const p=path.at(stops[i-1]+span*j/parts);walk.push(node(p.x,p.y));
      }
    }
    const last=path.at(path.length);walk.push(node(last.x,last.y));
    for(let i=1;i<walk.length;i++){
      const a=walk[i-1],b=walk[i],len=Math.hypot(a.x-b.x,a.y-b.y);
      if(len<.001)continue;
      edges.push({a,b,len,road:walks.length});a.links.push({p:b,len});b.links.push({p:a,len});
    }
    walks.push(walk);
  }
  function fit(){
    for(let pass=0;pass<nodes.length;pass++){
      let changed=false;
      for(let j=0;j<edges.length;j++){
        const {a,b,len}=edges[pass%2?edges.length-j-1:j],rise=limit*len;
        if(a.floor<b.floor-rise-.000001){a.floor=b.floor-rise;changed=true}
        if(b.floor<a.floor-rise-.000001){b.floor=a.floor-rise;changed=true}
        if(a.ceiling>b.ceiling+rise+.000001){a.ceiling=b.ceiling+rise;changed=true}
        if(b.ceiling>a.ceiling+rise+.000001){b.ceiling=a.ceiling+rise;changed=true}
        if(a.lo>b.lo+rise+.000001){a.lo=b.lo+rise;changed=true}
        if(b.lo>a.lo+rise+.000001){b.lo=a.lo+rise;changed=true}
        if(a.hi<b.hi-rise-.000001){a.hi=b.hi-rise;changed=true}
        if(b.hi<a.hi-rise-.000001){b.hi=a.hi-rise;changed=true}
      }
      if(!changed)break;
    }
    for(const p of nodes)p.h=clamp((p.lo+p.hi)*.5,p.floor,p.ceiling);
    // Diffusion along the road, in physical distance. Endpoints of dead ends
    // keep their grade. At junctions the connected roads share the same height.
    for(let i=0;i<32;i++){
      for(const n of nodes){
        let sum=0,w=0;
        for(const {p,len} of n.links){sum+=p.h/len;w+=1/len}
        n.next=n.fixed||n.links.length<2?n.h:clamp(.5*(n.h+sum/w),n.floor,n.ceiling);
      }
      for(const n of nodes)n.h=n.next;
    }
  }
  fit();
  // Restrict earthworks to places where the ungraded road actually needs
  // them. Extend each such corridor in station before fading back to grade.
  for(const walk of walks){
    for(let i=0;i<walk.length;i++){
      const p=walk[i];if(Math.abs(p.h-p.z)<.32)continue;
      for(let j=Math.max(0,i-18);j<Math.min(walk.length,i+19);j++)
        walk[j].active=Math.max(walk[j].active||0,smooth((18-Math.abs(j-i))/9));
    }
  }
  const cell=24,cells=new Map(),key=(x,y)=>x*16384+y;
  const junctions=new Map();
  for(const n of nodes){
    if(n.links.length<3||!n.active||n.fixed)continue;
    let xx=0,yy=0,xy=0,bx=0,by=0;
    for(const {p,len} of n.links){
      const vx=(p.x-n.x)/len,vy=(p.y-n.y)/len,slope=(p.h-n.h)/len;
      xx+=vx*vx;yy+=vy*vy;xy+=vx*vy;bx+=vx*slope;by+=vy*slope;
    }
    const det=xx*yy-xy*xy;
    if(det<.02)continue;
    const gx=(yy*bx-xy*by)/det,gy=(xx*by-xy*bx)/det,k=Math.min(1,limit/Math.hypot(gx,gy));
    const patch={x:n.x,y:n.y,h:n.h,gx:gx*k,gy:gy*k};
    for(let i=Math.floor((n.x-27)/cell);i<=Math.floor((n.x+27)/cell);i++)
      for(let j=Math.floor((n.y-27)/cell);j<=Math.floor((n.y+27)/cell);j++){
        const keyIJ=key(i,j);if(!junctions.has(keyIJ))junctions.set(keyIJ,[]);
        junctions.get(keyIJ).push(patch);
      }
  }
  // Continue the shared junction surface into each approach before fitting its
  // grade again. At an acute fork, this gives the diverging arms enough road
  // to reach their respective levels without a short hump at the pavement rim.
  const rim=[];
  for(const n of nodes){
    n.lo=n.hi=n.h;
    const patches=junctions.get(key(Math.floor(n.x/cell),Math.floor(n.y/cell)));
    for(const patch of patches||[]){
      const dx=n.x-patch.x,dy=n.y-patch.y;
      if(dx*dx+dy*dy<=23*23&&!n.fixed){
        const z=patch.h+patch.gx*dx+patch.gy*dy;
        n.floor=n.ceiling=z;n.fixed=true;rim.push([n,patch,0]);
      }
    }
  }
  // A vertical curve leads into every junction: along the first 40 m of each arm the road may
  // leave the plane of the junction only by a height that grows with the square of the distance.
  // Without it an arm that climbs at the limit meets the junction in a kink.
  for(let i=0;i<rim.length;i++){
    const [n,patch,run]=rim[i];
    for(const {p,len} of n.links){
      const far=run+len;
      if(p.fixed||far>40||p.runIn<=far)continue;
      p.runIn=far;
      const z=patch.h+patch.gx*(p.x-patch.x)+patch.gy*(p.y-patch.y),room=.0015*far*far;
      p.floor=Math.max(p.floor,z-room);p.ceiling=Math.min(p.ceiling,Math.max(p.floor,z+room));
      rim.push([p,patch,far]);
    }
  }
  fit();
  for(const {a,b,len,road} of edges){
    if(!a.active&&!b.active)continue;
    const dx=b.x-a.x,dy=b.y-a.y,inv=1/(len*len),w0=a.active||0,w1=b.active||0;
    const corridor={road,x:a.x,y:a.y,dx,dy,inv,z:a.h,dz:b.h-a.h,w:w0,dw:w1-w0};
    // A broad embankment joins road elevation to the surrounding natural grade.
    const reach=52;
    for(let x=Math.floor((Math.min(a.x,b.x)-reach)/cell);x<=Math.floor((Math.max(a.x,b.x)+reach)/cell);x++)
      for(let y=Math.floor((Math.min(a.y,b.y)-reach)/cell);y<=Math.floor((Math.max(a.y,b.y)+reach)/cell);y++){
        const k=key(x,y);let list=cells.get(k);if(!list){list=[];cells.set(k,list)}
        list.push(corridor);
      }
  }
  function nearby(x,y){return cells.get(key(Math.floor(x/cell),Math.floor(y/cell)))}
  function bed(edge,t,d,original){
    const delta=edge.z+t*edge.dz-original,skirt=13+Math.min(32,Math.abs(delta)*2.1);
    return original+delta*(edge.w+t*edge.dw)*smooth((6.3+skirt-d)/skirt);
  }
  function height(x,y,original,list=nearby(x,y)){
    if(!list)return original;
    const cityFade=smooth(Math.max(312-x,x-520,Math.abs(y)-96)/12);
    if(!cityFade)return original;
    let d1=52**2,d2=d1,first,second,t1,t2;
    for(const e of list){
      const vx=x-e.x,vy=y-e.y,u=clamp((vx*e.dx+vy*e.dy)*e.inv,0,1);
      const ox=vx-u*e.dx,oy=vy-u*e.dy,d=ox*ox+oy*oy;
      if(d<d1){
        if(first&&first.road!==e.road){d2=d1;second=first;t2=t1}
        d1=d;first=e;t1=u;
      }else if(d<d2&&e.road!==first?.road){d2=d;second=e;t2=u}
    }
    if(!first)return original;
    const distance=Math.sqrt(d1);
    let z=bed(first,t1,distance,original);
    if(second&&d2<(distance+9)**2){
      const other=Math.sqrt(d2);
      z+=.5*smooth(1-(other-distance)/9)*(bed(second,t2,other,original)-z);
    }
    const patches=junctions.get(key(Math.floor(x/cell),Math.floor(y/cell)));
    for(const n of patches||[]){
      const dx=x-n.x,dy=y-n.y,r=Math.hypot(dx,dy);
      if(r<27)z+=smooth((27-r)/14)*(n.h+dx*n.gx+dy*n.gy-z);
    }
    return original+cityFade*(z-original);
  }
  return {nearby,height};
}
