// Instances of splat templates: placement records and detail selection.

// Instance record (8 floats, two texels): position x,y,z; scale; heading as
// cosine and sine; tint; one value for the content's own use.
export const instanceFloats=8;
export function packInstance(target,offset,t,extra=1){
  target[offset]=t.x;target[offset+1]=t.y;target[offset+2]=t.z;target[offset+3]=t.scale;
  target[offset+4]=t.c;target[offset+5]=t.s;target[offset+6]=t.tint;target[offset+7]=extra;
}

// How many leading splats of a template to draw at this distance. A template
// keeps its detail levels as prefixes of one splat list.
// levels: [[within, count], ...] by rising distance; beyond the last: coarsest.
export function detailCount(distance,levels,coarsest){
  for(const [within,count] of levels)if(distance<within)return count;
  return coarsest;
}
