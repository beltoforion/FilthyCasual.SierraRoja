// One back-to-front queue for the air, in camera metres. Static weather stays in
// the GPU store. Group it once into local patches so the frame loop visits a
// few hundred bounds, not a hundred thousand individual cloud splats.
import {sphereVisible} from './engine/visibility.js';
import {M} from './materials.js';
import {cumulusWind,stormWind} from './godrays.js';
import {showerPeriod} from './showers.js';
import {cellWidth} from './weather.js';

export const cirrusWind=[4.3,1.52];
const wrap=(v,p)=>v-p*Math.floor(v/p+.5);
const depth=(f,x,y,z)=>x*f[0]+y*f[1]+z*f[2];

// Group only within the given range. The dome and the clear-weather selection
// keep their addresses. A patch crossing a periodic seam can have two images.
export function weatherPatches(records,first,end){
  const groups=new Map();
  for(let i=first;i<end;i++){
    const k=16*i,m=Math.floor(records[k+15]);
    const local=m===M.stormCloud||m===M.rainShaft;
    const wind=local?stormWind:m===M.cirrus?cirrusWind:cumulusWind;
    const period=local?cellWidth:showerPeriod,step=period/12;
    const special=m===M.rainbow||m===M.sunShaft||m>=M.lightningBolt;
    const key=special?m:[wind[0],Math.floor(records[k]/step),Math.floor(records[k+1]/step),Math.floor(records[k+2]/160)].join(',');
    let group=groups.get(key);
    if(!group){
      group={ids:[],wind,period,special,x:0,y:0,z:0,r:0,size:0};
      groups.set(key,group);
    }
    group.ids.push(k);
    group.x+=records[k];group.y+=records[k+1];group.z+=records[k+2];
  }
  const patches=[],copy=records.slice(16*first,16*end);
  let at=first;
  for(const {ids,...p} of groups.values()){
    p.first=at;p.count=ids.length;
    p.x/=p.count;p.y/=p.count;p.z/=p.count;
    for(const src of ids){
      const k=src-16*first;
      p.r=Math.max(p.r,Math.hypot(copy[k]-p.x,copy[k+1]-p.y,copy[k+2]-p.z));
      p.size=Math.max(p.size,copy[k+4],copy[k+5],copy[k+6]);
      for(let j=0;j<16;j++)records[16*at+j]=copy[k+j];
      at++;
    }
    patches.push(p);
  }
  return patches;
}

// Fire and eruption share the same eye-relative record layout. Retain the
// sort workspace, including for the mirror, and expose contiguous depth runs.
export function makeAirSort(capacity){
  const order=new Uint32Array(capacity),distance=new Float32Array(capacity);
  return (records,world,count,source,offset,forward)=>{
    if(!count)return [];
    for(let i=0;i<count;i++){
      const k=(i+offset)*16;
      order[i]=i;
      distance[i]=depth(forward,source[k],source[k+1],source[k+2]);
    }
    order.subarray(0,count).sort((a,b)=>distance[b]-distance[a]);
    const runs=[];
    for(let i=0;i<count;i++){
      const dst=(world+i)*16,src=(offset+order[i])*16,d=distance[order[i]];
      for(let j=0;j<16;j++)records[dst+j]=source[src+j];
      const last=runs.at(-1);
      if(!last||last.far-d>Math.max(30,.06*d))runs.push({first:i,count:1,far:d});
      else last.count++;
    }
    return runs;
  };
}

export function airBatches(cam,hf,vf,floor,seconds,lift,size,fields,storm,pools){
  const batches=[],eye=cam.eye,f=cam.forward;
  const add=(first,count,far)=>batches.push({first,count,far,kind:0,length:1,firstTree:0});
  for(const patches of fields)for(const p of patches){
    if(p.special){
      // Lightning, sun rays and the rainbow are rotated/anchored in the shader.
      add(p.first,p.count,p.z);
      continue;
    }
    const period=p.period,dx=wrap(p.x+p.wind[0]*seconds-eye[0],period),dy=wrap(p.y+p.wind[1]*seconds-eye[1],period);
    const seam=Math.max(Math.abs(dx),Math.abs(dy))+p.r>=period*.5;
    const x=eye[0]+dx,y=eye[1]+dy,z=floor.at(x,y)+lift*p.z;
    // Allow for changes of the cloud floor, shower swelling and lowered mist.
    const r=p.r*Math.max(1,lift)+90+2.8*p.size*size*(lift<.6?4:2);
    if(!seam&&!sphereVisible(cam,hf,vf,x,y,z,r))continue;
    add(p.first,p.count,depth(f,dx,dy,z-eye[2]));
  }
  for(const b of storm)batches.push(b);
  for(const pool of pools)if(pool?.sky.count){
    const {first,count,runs}=pool.sky;
    if(runs)for(const run of runs)add(first+run.first,run.count,run.far);
    else add(first,count,0);
  }
  return batches.sort((a,b)=>b.far-a.far);
}
