import {Cloud,clamp,rgb} from './cloud.js';
import {M} from './materials.js';

// A crossing follows the surveyed alignment. Launch short steel deck
// sections from dry ground, keeping the channel and water volume intact.
export const spanCapacity=16384;
const steel=rgb('465762'),paving=rgb('575a58'),stripe=rgb('f2cd84'),rail=rgb('c5c7bf');
const section=2;

export function makeCrossings(route){
  const built=[],work=new Set(),cloud=new Cloud(spanCapacity);
  let stamp=0,last=-1,ox=Infinity,oy=Infinity;
  function height(x,y){
    for(const span of built){
      if(x<span.left||x>span.right||y<span.bottom||y>span.top)continue;
      for(const b of span.parts){
        const dx=x-b.x,dy=y-b.y,u=dx*b.tx+dy*b.ty;
        if(Math.abs(u)<=b.length*.5+.2&&Math.abs(dx*b.ty-dy*b.tx)<=span.half)
          return b.z+u*b.slope;
      }
    }
    return null;
  }
  function dry(road,s,half){
    const p=road.at(s);
    for(let i=-Math.ceil(half);i<=Math.ceil(half);i++){
      const a=clamp(i,-half,half);
      const x=p.x+a*p.nx,y=p.y+a*p.ny;
      if(route.hydrology.wetAt(x,y)||route.lava?.molten?.(x,y))return false;
    }
    return true;
  }
  function plan(road,s){
    const w=route.hydrology,index=route.roads.indexOf(road);
    if(index<0||road.lane?.deck||w.active)return null;
    const half=road.lane?.half??road.halfWidth??4.42;
    // Build the lowest clearance envelope that reaches dry pavement at
    // both ends. Follow the longitudinal grade, including on rising roads.
    const samples=[];
    for(const dir of [-1,1]){
      let clear=0;
      for(let d=dir<0?0:section;d<=160;d+=section){
        const t=s+dir*d;
        if(t<0||t>road.length)break;
        const q=road.at(t),z=w.bedAt(q.x,q.y);
        if(route.decks.height(q.x,q.y)!=null||route.harbour?.deck(q.x,q.y)!=null)break;
        // A pool on just one side of the road can stop the whole blade.
        // Survey the same width, including any remaining lava on the bank.
        let water=-Infinity,solid=true,high=z,flooded=false;
        for(let i=-Math.ceil(half);i<=Math.ceil(half);i++){
          const a=clamp(i,-half,half),x=q.x+a*q.nx,y=q.y+a*q.ny;
          if(route.lava?.molten?.(x,y))return null;
          const bed=w.bedAt(x,y),level=w.waterAt(x,y);
          if(w.wetAt(x,y))solid=false;
          high=Math.max(high,bed);
          if(level!=null&&level>bed){
            water=Math.max(water,level);
            if(level>bed+.04&&w.stressAt(x,y)>=60)flooded=true;
          }
        }
        const point={s:t,x:q.x,y:q.y,z,water,solid,high,flooded};
        if(dir<0)samples.unshift(point);else samples.push(point);
        clear=solid?clear+section:0;
        if(clear>=48)break;
      }
    }
    const first=samples.findIndex(q=>!q.solid),last=samples.findLastIndex(q=>!q.solid);
    if(first<3||last>=samples.length-3||!samples.some(q=>q.flooded))return null;
    const rise=.18*section;
    let a,b,points;
    for(const freeboard of [2.7,1.5,.75,.45]){
      const z=samples.map((q,i)=>Math.max(i>=first&&i<=last?q.high:q.z,q.water+freeboard));
      for(let i=1;i<z.length;i++)z[i]=Math.max(z[i],z[i-1]-rise);
      for(let i=z.length-2;i>=0;i--)z[i]=Math.max(z[i],z[i+1]-rise);
      let start=first-3,end=last+3;
      while(start>=0&&z[start]>samples[start].z+.01)start--;
      while(end<z.length&&z[end]>samples[end].z+.01)end++;
      if(start<0||end>=z.length)continue;
      a=samples[start];b=samples[end];
      points=samples.slice(start,end+1).map((q,i)=>[q.x,q.y,z[start+i]]);
      break;
    }
    if(!points)return null;
    const parts=[];
    for(let i=1;i<points.length;i++){
      const [x,y,z]=points[i-1],[u,v,h]=points[i],l=Math.hypot(u-x,v-y);
      if(l<.01)return null;
      parts.push({x:(x+u)/2,y:(y+v)/2,z:(z+h)/2,length:l,tx:(u-x)/l,ty:(v-y)/l,slope:(h-z)/l});
    }
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    return {index,from:a.s,to:b.s,half,parts,progress:0,left:Math.min(...xs)-half,right:Math.max(...xs)+half,
      bottom:Math.min(...ys)-half,top:Math.max(...ys)+half};
  }
  function ready(span){
    const road=route.roads[span.index];
    if(!dry(road,span.from,span.half)||!dry(road,span.to,span.half))return false;
    for(const part of span.parts){
      if(height(part.x,part.y)!=null)return false;
      for(const a of [-span.half,0,span.half]){
        const x=part.x+a*part.ty,y=part.y-a*part.tx,water=route.hydrology.waterAt(x,y);
        if(water!=null&&water>=part.z-.34||route.lava?.molten?.(x,y))return false;
      }
    }
    return true;
  }
  function advance(span,dt){
    if(!ready(span))return false;
    work.add(span);
    const count=Math.floor(span.progress);
    span.progress=Math.min(span.parts.length,span.progress+dt*1.6);
    if(count!==Math.floor(span.progress))stamp++;
    if(span.progress<span.parts.length)return false;
    work.delete(span);built.push(span);stamp++;
    route.hydrology.markWaterDirty?.();
    return true;
  }
  function geometry(eye){
    if(last===stamp&&Math.hypot(eye[0]-ox,eye[1]-oy)<80)return null;
    last=stamp;ox=eye[0];oy=eye[1];cloud.count=0;
    for(const span of [...built,...work]){
      if(ox<span.left-600||ox>span.right+600||oy<span.bottom-600||oy>span.top+600)continue;
      const half=span.half;
      for(let i=0;i<Math.floor(span.progress);i++){
        const {x,y,z,length,tx,ty,slope}=span.parts[span.reverseBuild?span.parts.length-1-i:i];
        const turn={x:[tx,ty,slope],z:[-slope*tx,-slope*ty,1]};
        const box=(d,h,l,r,t,c)=>cloud.box([x+d*ty,y-d*tx,z+h],[l,r,t],turn,c,{material:M.roadSpan});
        box(0,-.17,length/2+.12,half,.17,paving);
        if(i%4<2)box(0,.015,length/2,.055,.014,stripe);
        for(const sign of [-1,1]){
          const d=sign*(half-.13);
          box(d,-.36,length/2+.12,.14,.24,steel);
          box(d,.39,.07,.07,.4,steel);
          box(d,.76,length/2+.12,.09,.08,rail);
          box(sign*(half-.4),.012,length/2+.12,.055,.012,rail);
        }
      }
    }
    return cloud;
  }
  return {built,plan,ready,advance,height,geometry,cancel(span){work.delete(span);stamp++},
    save:()=>built,restore(saved){built.length=0;work.clear();built.push(...(saved??[]));stamp++}};
}
