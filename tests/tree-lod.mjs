import assert from 'node:assert/strict';
import {writeSplat} from '../src/engine/splat-format.js';
import {M} from '../src/materials.js';
import {makeKanaTree} from '../src/kana-tree.js';
import {makeTreeLevels,treeStorage,treeModels,treeRanges,treeBucket} from '../src/tree-lod.js';
import {terrainOcclusion,terrainLevel} from '../src/terrain-mesh.js';

const templates=treeModels({models:[{},{},{},{},{},{},{},{tree:false}],trees:[{model:0},{model:2},{model:3},{model:7}]},
  {models:{pine:[0],spruceOld:[1],boulderRed:[2],palmFan:[4],cherry:[5],menhir:[6]}});
assert.deepEqual([...templates].sort(),[0,1,3,4,5]);
const first=7,count=1240,at=first+count;
const data=new Float32Array(16*(at+treeStorage+1));
for(let i=0;i<count;i++){
  const trunk=i%11===0;
  writeSplat(data,first+i,{position:trunk?[0,0,i%5]:[Math.sin(i),Math.cos(i),4+i%6],
    axes:[.16,.22,.33],colour:trunk?[.25,.16,.12]:[.21,.49,.10],material:trunk?M.plain:M.leafSpray});
}
const old=data.slice();
const levels=makeTreeLevels(data,first,{cloud:{count},medium:1000,coarse:190},at);
assert.deepEqual(levels.map(x=>x.count),[1240,960,180,16,7]);
assert.deepEqual(data.subarray(0,at*16),old.subarray(0,at*16));
assert.ok(data.slice(-16).every(x=>x===0));
for(const level of levels){
  assert.ok(level.count>=level.coarse&&level.coarse>0);
  const records=data.slice(level.first*16,(level.first+level.count)*16);
  assert.ok(records.every(Number.isFinite));
  for(let i=0;i<records.length;i+=16){
    assert.ok(records[i+3]>0&&records[i+3]<=1);
    assert.ok(records[i+4]>0&&records[i+5]>0&&records[i+6]>0);
  }
}
const scan=makeKanaTree(),packed=new Float32Array(16*(scan.cloud.count+treeStorage));
packed.set(scan.cloud.packed);
const scanLevels=makeTreeLevels(packed,0,scan,scan.cloud.count);
assert.equal(packed[15],M.farStandIn);
for(const level of scanLevels.slice(1)){
  for(let i=level.first;i<level.first+level.count;i++)assert.notEqual(packed[16*i+15],M.farStandIn);
}
for(const fades of Object.values(treeRanges)){
  for(let i=0;i<4;i++){
    const [a,b]=fades[i].slice(2);
    assert.deepEqual(fades[i+1].slice(0,2),[a,b]);
    assert.equal(treeBucket(fades,a-1,0),2*i);
    assert.equal(treeBucket(fades,(a+b)/2,0),2*i+1);
    assert.equal(treeBucket(fades,b+1,0),2*i+2);
  }
}

// A wall crossing the entire line of sight can cover a short tree. A tall
// tree, a nearby tree, or a gap anywhere across its silhouette must survive.
for(const axis of [0,1])for(const sign of [-1,1]){
  const eye=[0,0,2],tree=axis?[0,sign*100]:[sign*100,0];
  const wall=gap=>{
    const ring=terrainLevel(1);
    ring.update(0,0,(x,y,data,k)=>{data[k]=(axis?y:x)===sign*28&&(!gap||(axis?x:y)!==1)?12:0});
    return ring;
  };
  const hidden=terrainOcclusion([wall(false)],eye,eye,0);
  assert.ok(hidden(...tree,9,5));
  assert.ok(!hidden(...tree,48,5));
  assert.ok(!hidden(tree[0]/5,tree[1]/5,3,2));
  assert.ok(!terrainOcclusion([wall(true)],eye,eye,0)(...tree,9,5));
  const cut={sample:(x,y)=>(axis?y:x)===sign*28&&(axis?x:y)===1?-10:0};
  assert.ok(!terrainOcclusion([wall(false)],eye,eye,0,cut)(...tree,9,5));
  assert.ok(terrainOcclusion([wall(false)],eye,eye,0,cut)(...tree,9,0));
  assert.ok(!terrainOcclusion([wall(false)],eye,[25,0,2],0)(...tree,9,5));
}
console.log('Tree silhouettes, transition ranges and hill occlusion OK');
