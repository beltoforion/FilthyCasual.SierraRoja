// Build the distant silhouettes once, in the same packed format as the
// source trees. Never change the authored models used by gameplay and ponds.
import {wildTrees} from './wilds.js';
import {M} from './materials.js';
import {writeSplat} from './engine/splat-format.js';

// Large wild instances share the tree draw path with rocks and cacti.
export function treeModels(forest,wilds){
  const indices=new Set();
  for(const t of forest.trees)if(forest.models[t.model].tree!==false)indices.add(t.model);
  for(const [name,ids] of Object.entries(wilds?.models??{})){
    for(const id of ids){
      if(wildTrees.has(name))indices.add(id);
      else indices.delete(id);
    }
  }
  return indices;
}

// Split a crown along its widest axis. Use projected area as weight so
// the trunk and individual needles do not dominate the silhouette.
function crowns(data,points,limit){
  const out=[];
  function divide(list,n){
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(const i of list)for(let k=0;k<3;k++){
      lo[k]=Math.min(lo[k],data[i+k]);hi[k]=Math.max(hi[k],data[i+k]);
    }
    if(n>1&&list.length>1){
      let axis=0;
      for(let k=1;k<3;k++)if(hi[k]-lo[k]>hi[axis]-lo[axis])axis=k;
      list.sort((a,b)=>data[a+axis]-data[b+axis]);
      const cut=Math.floor(list.length/2),left=Math.floor(n/2);
      divide(list.slice(0,cut),left);divide(list.slice(cut),n-left);
      return;
    }
    const position=[0,0,0],axes=[0,0,0],colour=[0,0,0];
    let coverage=0;
    for(const i of list){
      const x=data[i+4],y=data[i+5],z=data[i+6];
      const area=Math.max(.00001,data[i+3]*(x*y+y*z+x*z)/3);
      coverage+=area;
      for(let k=0;k<3;k++){
        position[k]+=area*data[i+k];
        colour[k]+=area*data[i+12+k];
        axes[k]+=area*(data[i+4+k]**2+data[i+k]**2);
      }
    }
    for(let k=0;k<3;k++){
      position[k]/=coverage;colour[k]/=coverage;
      axes[k]=Math.sqrt(Math.max(.0004,axes[k]/coverage-position[k]**2));
    }
    const area=(axes[0]*axes[1]+axes[1]*axes[2]+axes[2]*axes[0])/3;
    out.push({position,axes,colour,opacity:Math.min(.96,coverage/area),material:M.leafSpray});
  }
  if(points.length)divide(points,limit);
  return out;
}

// Additional levels fit in this fixed maximum per template. The two
// nearest levels refer to the unmodified model and a thinned copy.
const middle=960,silhouette=180,distant=16,horizon=7;
export const treeStorage=middle+silhouette+distant+horizon;

export function makeTreeLevels(data,first,model,at){
  const count=model.cloud.count,coarse=model.coarse;
  const full={first,count,coarse};
  if(!coarse)return null;
  // Keep the coarse core and space the remaining samples evenly over the
  // authored branches. Broaden retained sprays to conserve projected area.
  function thin(n,limit,keep){
    if(n<=limit)return {first,count:n,coarse};
    const start=at,skip=(n-keep)/(limit-keep);
    for(let i=0;i<limit;i++){
      const index=i<keep?i:keep+Math.floor((i-keep)*skip);
      const k=16*(first+index),to=16*at++;
      data.copyWithin(to,k,k+16);
      // The scanned tree's separate stand-in would otherwise stay fully
      // transparent until 100 m, leaving a gap after the close level.
      if(data[to+15]===M.farStandIn)data[to+15]=M.plain;
      if(i>=keep){
        // Never lengthen an already long branch, or turn the larger
        // crown masses and autumn leaves into conspicuous disks.
        const scale=Math.min(2,Math.sqrt(skip));
        for(let j=4;j<=6;j++){
          const r=data[to+j];
          data[to+j]=Math.max(r,Math.min(.20,r*scale));
        }
      }
    }
    return {first:start,count:limit,coarse:keep+Math.ceil((coarse-keep)/skip)};
  }
  const mid=model.cloud.packed?thin(coarse,middle,0):thin(model.medium??count,middle,Math.min(coarse,480));
  const small=thin(coarse,silhouette,0);
  // Retain bark separately so a trunk never broadens into the crown.
  const leaves=[],wood=[];
  for(let n=0;n<coarse;n++){
    const i=16*(first+n),m=data[i+15];
    (m===M.plain||m===M.barkGrain?wood:leaves).push(i);
  }
  function cluster(limit){
    if(coarse<=limit)return small;
    const trunk=leaves.length?Math.min(wood.length,limit>8?4:2):limit;
    const start=at;
    for(const s of crowns(data,wood,trunk))writeSplat(data,at++,{...s,material:M.plain});
    for(const s of crowns(data,leaves,limit-trunk))writeSplat(data,at++,s);
    return {first:start,count:at-start,coarse:at-start};
  }
  return [full,mid,small,cluster(distant),cluster(horizon)];
}

// The same cross-fade is used by both adjacent batches in the existing
// distance shader. The CPU buckets include the overlap, in draw order.
export function treeFades(a,b,c,d){
  const edges=[[-2,-1],[a,a+6],[b-6,b+6],[c-12,c+12],[d-20,d+20],[520,550]];
  return edges.slice(1).map((out,i)=>[...edges[i],...out]);
}

export const treeRanges={
  hoch:treeFades(48,115,200,380),
  mittel:treeFades(30,80,150,300),
  niedrig:treeFades(18,54,102,220),
  // The full level ends behind the mirror. Even a close tree starts at mid.
  mirror:treeFades(-8,24,64,145)
};

// Nine buckets per model: 0 is full, 1 full and mid, 2 mid, etc.
// An instance in a transition is uploaded once and drawn by both levels.
export function treeBucket(fades,d,pad){
  for(let i=0;i<4;i++){
    if(d+pad<fades[i][2])return 2*i;
    if(d-pad<fades[i][3])return 2*i+1;
  }
  return 8;
}
