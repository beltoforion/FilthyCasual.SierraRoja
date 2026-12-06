// Moving splat groups: "group N has pose M". A splat of type types.group(n)
// (see standard.js) follows pose batchGroup+n of the table; the game changes
// poses per frame and uploads them. Wheels, doors, limbs: any number per template.
import {rowTexels} from './splat-store.js';

// Pose record (8 floats, two texels): position x,y,z; scale; rotation
// quaternion w,x,y,z (unit length).
export const poseFloats=8;

// firstTexel: where the table starts in the store's helper area (an even
// texel index, so a pose never straddles two rows).
export function makePoseTable(store,firstTexel,capacity){
  if(firstTexel%2)throw Error('Die Posentabelle muss an einem geraden Texel beginnen.');
  const data=new Float32Array(capacity*poseFloats);
  for(let i=0;i<capacity;i++){data[i*poseFloats+3]=1;data[i*poseFloats+4]=1}
  return {
    firstTexel,capacity,data,
    set(index,{position,rotation=[1,0,0,0],scale=1}){
      if(!(index>=0&&index<capacity))throw Error(`Gruppe ${index} liegt außerhalb der Posentabelle (${capacity}).`);
      data.set([position[0],position[1],position[2],scale,rotation[0],rotation[1],rotation[2],rotation[3]],index*poseFloats);
    },
    // Send poses first..first+count-1 to the GPU, row by row.
    upload(first=0,count=capacity-first){
      let texel=firstTexel+first*2,left=count*2,offset=first*poseFloats;
      while(left>0){
        const run=Math.min(left,rowTexels-texel%rowTexels);
        store.uploadTexels(texel,run,data.subarray(offset,offset+run*4));
        texel+=run;left-=run;offset+=run*4;
      }
    },
    // Tells the standard hooks where the table lies.
    bind(shader){shader.uniform1i('firstPose',firstTexel)},
  };
}
