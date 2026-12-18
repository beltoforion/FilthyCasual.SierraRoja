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
// Local X is vertical on a near-upright stroke. It must not turn into
// a horizontal crossbar when the distant crown replaces those strokes.
{
  const n=360,tree=new Float32Array(16*(n+treeStorage)),q=Math.SQRT1_2;
  for(let i=0;i<n;i++){
    const layer=i%2,angle=i*2.4,r=2*(1-i/n);
    writeSplat(tree,i,layer
      ?{position:[r*Math.cos(angle),r*Math.sin(angle),3+7*i/n],axes:[.35,.20,.25],
        material:M.pineCrown,colour:[.14,.36,.15]}
      :{position:[0,0,9*i/n],axes:[1.25,.10,.10],rotation:[q,0,-q,0],
        material:M.plain,colour:[.24,.15,.13]});
  }
  const lod=makeTreeLevels(tree,0,{cloud:{count:n},coarse:n},n);
  const parts=level=>Array.from({length:level.count},(_,i)=>tree.subarray(16*(level.first+i),16*(level.first+i+1)));
  const green=parts(lod[2]).filter(s=>s[15]===M.pineCrown);
  assert.ok(green.length>70&&green.length<110,'stride two keeps both leaves and wood');
  for(const level of lod.slice(3)){
    const bark=parts(level).filter(s=>s[15]===M.plain),crown=parts(level).filter(s=>s[15]===M.pineCrown);
    assert.ok(bark.length&&bark.every(s=>s[6]>5*Math.max(s[4],s[5])),'trunk stays narrow and vertical');
    assert.ok(crown.length>4&&crown.some(s=>s[2]>8),'the leader and its pine material survive');
    assert.ok(crown.every(s=>Math.abs(Math.hypot(...s.subarray(8,12))-1)<1e-5),'unit rotations');
  }
}

// An oblique spray of a broadleaf tree should remain long along the limb
// and narrow across it even though its X and Y extents are equal.
{
  const n=48,tree=new Float32Array(16*(n+treeStorage));
  for(let i=0;i<n;i++)writeSplat(tree,i,{position:[i/12,i/12,4],axes:[.18,.18,.18],
    material:M.oliveCrown,colour:[.35,.4,.25]});
  const far=makeTreeLevels(tree,0,{cloud:{count:n},coarse:n},n)[4];
  for(let i=far.first;i<far.first+far.count;i++){
    const k=16*i;
    assert.equal(tree[k+15],M.oliveCrown);
    assert.ok(tree[k+4]>tree[k+5]&&Math.abs(tree[k+11]-Math.sin(Math.PI/8))<.001);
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
  assert.ok(terrainOcclusion([wall(true)],eye,eye,0)(...tree,9,0));
  assert.ok(!terrainOcclusion([wall(false)],eye,[25,0,2],0)(...tree,9,5));
}
console.log('Tree silhouettes, transition ranges and hill occlusion OK');
