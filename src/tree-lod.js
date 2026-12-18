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

// Project the packed ellipsoid onto the tree's axes. Strokes store their
// length along local X even for a near-vertical trunk. Averaging the raw radii
// would rotate these long strokes into horizontal bars at the next level.
function sample(d,i){
  const w=d[i+8],x=d[i+9],y=d[i+10],z=d[i+11];
  const a=d[i+4],b=d[i+5],c=d[i+6];
  const X=[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)];
  const Y=[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)];
  const Z=[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];
  const cov=(u,v)=>a*a*u[0]*v[0]+b*b*u[1]*v[1]+c*c*u[2]*v[2];
  return {i,weight:Math.max(.00001,d[i+3]*(a*b+b*c+a*c)/3),
    xx:cov(X,X),xy:cov(X,Y),yy:cov(Y,Y),zz:cov(Z,Z)};
}

function crowns(data,points,limit,wood=false){
  const out=[];
  function divide(list,n){
    if(n>1&&list.length>1){
      const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
      for(const {i} of list)for(let k=0;k<3;k++){
        lo[k]=Math.min(lo[k],data[i+k]);hi[k]=Math.max(hi[k],data[i+k]);
      }
      let axis=0;
      for(let k=1;k<3;k++)if(hi[k]-lo[k]>hi[axis]-lo[axis])axis=k;
      list.sort((a,b)=>data[a.i+axis]-data[b.i+axis]);
      // Split in space: sparse leaders and frond tips must keep their own
      // silhouette even when most of the sprays are low in the crown.
      const left=Math.floor(n/2),mid=lo[axis]+(hi[axis]-lo[axis])*left/n;
      let cut=left;
      while(cut<list.length-(n-left)&&data[list[cut].i+axis]<mid)cut++;
      cut=Math.round((cut+list.length*left/n)/2);
      divide(list.slice(0,cut),left);divide(list.slice(cut),n-left);
      return;
    }
    const position=[0,0,0],colour=[0,0,0];
    let coverage=0,xx=0,xy=0,yy=0,zz=0,dominant=list[0];
    for(const s of list){
      const {i,weight}=s;
      coverage+=weight;
      if(weight>dominant.weight)dominant=s;
      for(let k=0;k<3;k++){
        position[k]+=weight*data[i+k];
        colour[k]+=weight*data[i+12+k];
      }
      xx+=weight*(s.xx+data[i]**2);
      xy+=weight*(s.xy+data[i]*data[i+1]);
      yy+=weight*(s.yy+data[i+1]**2);
      zz+=weight*(s.zz+data[i+2]**2);
    }
    for(let k=0;k<3;k++){
      position[k]/=coverage;colour[k]/=coverage;
    }
    const [x,y,z]=position;
    xx=xx/coverage-x*x;xy=xy/coverage-x*y;yy=yy/coverage-y*y;zz=zz/coverage-z*z;
    // Keep the long horizontal direction of the bough and its narrow
    // transverse profile. A circular footprint fills the gaps between limbs.
    const delta=Math.hypot(xx-yy,2*xy),half=.25*Math.atan2(2*xy,xx-yy);
    const radius=v=>Math.sqrt(Math.max(.0004,v));
    const a=radius((xx+yy+delta)/2),b=radius((xx+yy-delta)/2),c=radius(zz);
    const opacity=Math.min(.99,3*coverage/(a*b+b*c+a*c));
    const axes=[a,b,c],rotation=[Math.cos(half),0,0,Math.sin(half)];
    const original=data[dominant.i+15],scan=original===M.farStandIn;
    // Sprays close towards the trunk and overlap in height. Preserve the
    // lighting model of the dominant bough, including pine and olive tints.
    if(!wood&&!scan){
      position[0]*=.9;position[1]*=.9;
      axes[0]*=1.07;axes[1]*=1.12;axes[2]*=1.2;
    }
    out.push({position,axes,rotation,colour,opacity,material:wood?M.plain:scan?M.leafSpray:original});
  }
  if(points.length)divide(points,Math.min(points.length,limit));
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
    let retained=0;
    for(let i=0;i<limit;i++){
      // Vary the pick inside each interval so regularly alternating
      // branch and leaf records cannot lose all their leaves at stride 2.
      const low=Math.floor((i-keep)*skip),high=Math.floor((i-keep+1)*skip);
      const index=i<keep?i:keep+low+Math.floor(((i*.618034)%1)*(high-low));
      if(index<coarse)retained++;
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
    return {first:start,count:limit,coarse:retained};
  }
  const mid=model.cloud.packed?thin(coarse,middle,0):thin(model.medium??count,middle,Math.min(coarse,480));
  const small=thin(coarse,silhouette,0);
  if(coarse<=horizon)return [full,mid,small,small,small];
  // Retain bark separately so a trunk never broadens into the crown.
  const leaves=[],wood=[];
  for(let n=0;n<coarse;n++){
    const i=16*(first+n),m=data[i+15];
    (m===M.plain||m===M.barkGrain?wood:leaves).push(sample(data,i));
  }
  // A canopy already represents its fine twigs. Fit the stem to upright
  // strokes so horizontal branches cannot widen it to the full crown.
  const upright=wood.filter(s=>s.zz>3*(s.xx+s.yy)&&Math.hypot(data[s.i],data[s.i+1])<.45+data[s.i+2]*.13);
  const stems=leaves.length&&upright.length?upright:wood;
  let base=Infinity,top=-Infinity;
  for(const {i} of leaves){
    base=Math.min(base,data[i+2]);top=Math.max(top,data[i+2]);
  }
  function cluster(limit){
    if(coarse<=limit)return small;
    const trunk=leaves.length?Math.min(stems.length,limit>8?2:1):limit;
    const start=at;
    const bark=crowns(data,stems,trunk,true);
    if(leaves.length&&bark.length&&top>0){
      // A trunk occupies the distance from the root to the lower canopy.
      // Its branches can end much lower on a forked oak.
      const height=(Math.max(0,base)+top)*.5;
      for(const [i,s] of bark.entries()){
        s.position[2]=height*(i+.5)/bark.length;
        s.axes[2]=height*.46/bark.length;
      }
    }
    for(const s of bark)writeSplat(data,at++,s);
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
