// World cells: a streamed ring around the camera, and static groups with bounds.

// A square ring of side*side cells of the given size that follows the eye.
// Each cell keeps a fixed slot (its index modulo the side), so a cell that
// enters at one edge reuses the storage of the cell that left at the other.
export function makeCellRing(side,size){
  if(side%2!==1)throw Error(`Ein Zellring braucht eine ungerade Seitenlänge, nicht ${side}.`);
  const slots=new Array(side*side),half=(side-1)/2;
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
        const distance=Math.hypot(x-eye[0],y-eye[1]);
        if(distance>far+size*.71||distance+size*.71<near)continue;
        const slot=((ix%side+side)%side)+side*((iy%side+side)%side);
        const old=slots[slot],same=old&&old.ix===ix&&old.iy===iy;
        const z=same?old.z:height(x,y);
        if(!visible(x,y,z,size*.88+2))continue;
        if(!same)slots[slot]={ix,iy,z};
        visit({slot,ix,iy,x,y,z,distance,fresh:!same,reused:!same&&!!old});
      }
    },
  };
  return ring;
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
