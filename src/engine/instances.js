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

// Per-frame choice of instances. The caller keeps each instance that is in
// view under a bucket (for example template and detail level); finish() lays
// the kept records out as one contiguous run per bucket, ready for upload, so
// each bucket is one draw. Nothing is allocated per frame.
//   capacity  the most instances one frame can keep
//   buckets   number of buckets
export function makeInstanceSelector(capacity,buckets){
  const bucketOf=new Uint16Array(capacity),source=new Uint32Array(capacity);
  const counts=new Uint32Array(buckets),starts=new Uint32Array(buckets),cursor=new Uint32Array(buckets);
  let kept=0;
  return {
    begin(){kept=0;counts.fill(0)},
    // record: index of the instance's record in the array given to finish().
    keep(bucket,record){
      if(kept===capacity)throw Error(`Die Auswahl fasst höchstens ${capacity} Instanzen.`);
      bucketOf[kept]=bucket;source[kept++]=record;counts[bucket]++;
    },
    // Copies the kept records from `records` to `out`, sorted by bucket and
    // otherwise in the order kept. Returns how many records were written.
    finish(records,out){
      for(let b=0,at=0;b<buckets;b++){starts[b]=cursor[b]=at;at+=counts[b]}
      for(let i=0;i<kept;i++){
        const from=source[i]*instanceFloats,to=cursor[bucketOf[i]]++*instanceFloats;
        for(let k=0;k<instanceFloats;k++)out[to+k]=records[from+k];
      }
      return kept;
    },
    first:bucket=>starts[bucket],
    count:bucket=>counts[bucket],
  };
}
