// World cells: a streamed ring around the camera, and static groups with bounds.

// A square ring of side*side cells of the given size that follows the eye.
// Each cell keeps a fixed slot (its index modulo the side), so a cell that
// enters at one edge reuses the storage of the cell that left at the other.
export function makeCellRing(side,size){
  if(side%2!==1)throw Error(`Ein Zellring braucht eine ungerade Seitenlänge, nicht ${side}.`);
  const slots=new Array(side*side),half=(side-1)/2;
  // Heights of culled cells are useful on the next frame, too. Keep this
  // cache separate: a slot is resident only after the visitor has filled it.
  const heights=new Array(side*side);
  const ring={side,size,slots,
    // Visits every cell whose distance band [near,far] from the eye it may touch
    // and that passes visible(x,y,z,radius). The visitor receives
    //   {slot,ix,iy,x,y,z,distance,fresh,reused}
    // fresh: the slot held another cell (or none) and must be filled now;
    // reused: it held another cell before. height(x,y) supplies z for fresh cells.
    forEach(eye,{near,far,height,visible},visit){
      const tx=Math.floor(eye[0]/size),ty=Math.floor(eye[1]/size);
      for(let dy=-half;dy<=half;dy++)for(let dx=-half;dx<=half;dx++){
        const ix=tx+dx,iy=ty+dy,x=(ix+.5)*size,y=(iy+.5)*size;
        const distance=Math.sqrt((x-eye[0])**2+(y-eye[1])**2);
        if(distance>far+size*.71||distance+size*.71<near)continue;
        const slot=((ix%side+side)%side)+side*((iy%side+side)%side);
        const old=slots[slot],same=old&&old.ix===ix&&old.iy===iy;
        let sample=same?old:heights[slot];
        if(!sample||sample.ix!==ix||sample.iy!==iy||sample.height!==height)
          sample=heights[slot]={ix,iy,z:height(x,y),height};
        const z=sample.z;
        if(!visible(x,y,z,size*.88+2))continue;
        if(!same)slots[slot]=sample;
        visit({slot,ix,iy,x,y,z,distance,fresh:!same,reused:!same&&!!old});
      }
    },
  };
  return ring;
}

// Turns per-entry keep flags into contiguous runs [from,to), written as pairs
// into out; returns the number of runs. A gap of at most maxGap dropped
// entries between two kept ones is bridged, because a few wasted splats cost
// less than another draw call.
export function keptRuns(flags,count,maxGap,out){
  let runs=0,from=-1,last=-1;
  for(let i=0;i<count;i++){
    if(!flags[i])continue;
    if(from>=0&&i-last-1>maxGap){out[2*runs]=from;out[2*runs+1]=last+1;runs++;from=i}
    if(from<0)from=i;
    last=i;
  }
  if(from>=0){out[2*runs]=from;out[2*runs+1]=last+1;runs++}
  return runs;
}

// Sphere around balls given as x, y, z, r quadruples, centred on the middle of
// the box of their centres. Tighter than the sphere of a whole cell when the
// members fill only part of it.
export function sphereAround(balls){
  const lo=[1/0,1/0,1/0],hi=[-1/0,-1/0,-1/0];
  for(let i=0;i<balls.length;i+=4)for(let k=0;k<3;k++){
    lo[k]=Math.min(lo[k],balls[i+k]);hi[k]=Math.max(hi[k],balls[i+k]);
  }
  const x=(lo[0]+hi[0])*.5,y=(lo[1]+hi[1])*.5,z=(lo[2]+hi[2])*.5;
  let r=0;
  for(let i=0;i<balls.length;i+=4)r=Math.max(r,Math.hypot(balls[i]-x,balls[i+1]-y,balls[i+2]-z)+balls[i+3]);
  return {x,y,z,r};
}

// Collects members into named cells and tracks the vertical extent and the
// largest member radius of each, for a bounding sphere.
export function makeCellGroups(){
  const groups=new Map();
  return {
    // The group `key` centred at (x,y), widened to hold a member of radius r at height z.
    add(key,x,y,z,r){
      if(!groups.has(key))groups.set(key,{members:[],x,y,low:z,high:z,r:0});
      const g=groups.get(key);
      g.low=Math.min(g.low,z-r);g.high=Math.max(g.high,z+r);g.r=Math.max(g.r,r);
      return g;
    },
    values:()=>groups.values(),
    clear:()=>groups.clear(),
  };
}
// Bounding sphere of a group whose members lie in a square cell of the given size.
export function groupBounds(g,size){
  return {x:g.x,y:g.y,z:(g.low+g.high)*.5,r:Math.hypot(size*.71+g.r*1.6,(g.high-g.low)*.5+g.r*.6)};
}
