import assert from 'node:assert/strict';
import {rockIndices,rockSpan,prepareRocks} from '../src/rock-mesh.js';
import {alpineCover} from '../src/wilds.js';
import {makeFarCanopy} from '../src/far-land.js';
import {M} from '../src/materials.js';
import {fakeGl} from './fake-gl.mjs';

// Each coarse strip must cover the entire parameter rectangle once, with
// unit segments on both sides for an adjoining strip at any resolution.
for(const step of [1,2,4,8]){
  const cols=128,rows=192,stride=cols+1;
  const ids=rockIndices(cols,rows,step,true);
  let area=0;
  const seams=[new Set(),new Set()];
  for(let k=0;k<ids.length;k+=3){
    const a=ids[k],b=ids[k+1],c=ids[k+2];
    const x=i=>i%stride,y=i=>Math.floor(i/stride);
    const twice=(x(b)-x(a))*(y(c)-y(a))-(y(b)-y(a))*(x(c)-x(a));
    assert.ok(twice>0&&Math.max(a,b,c)<stride*(rows+1));
    area+=twice*.5;
    if(x(a)===0&&x(c)===0)seams[0].add(y(a));
    if(x(b)===cols&&x(c)===cols)seams[1].add(y(b));
  }
  assert.equal(area,cols*rows);
  for(const seam of seams)assert.equal(seam.size,rows);
  if(step===8)assert.ok(ids.length<cols*rows*6/32);
}

// The roof and underside meet both flanks, even on the last LOD.
const route={};
rockSpan(route,'arch',24,16,8,(t,side,h)=>[t*24,side*2,h*6,[.5,.4,.3]]);
const [{data,cols,rows}]=route.rockMeshes;
const width=(cols+1)*6;
assert.deepEqual(data.slice(0,width),data.slice(-width));
const gl=fakeGl(),rocks=prepareRocks(gl,route);
// Both volumes are built once. Wrapping must not introduce a stronger
// change in shade or normal than moving by a texel within the rock.
const volumes=gl.calls.filter(c=>c[0]==='texImage3D');
assert.equal(volumes.length,2);
assert.equal(gl.calls.filter(c=>c[0]==='generateMipmap').length,2);
const joints=volumes[1].at(-1);
assert.equal(joints.length,4*64**3);
for(const stride of [4,4*64,4*64*64]){
  let seam=0,inside=0;
  for(let i=0;i<joints.length;i++){
    if((Math.floor(i/stride)%64)===63)seam+=Math.abs(joints[i]-joints[i-63*stride]);
    else inside+=Math.abs(joints[i]-joints[i+stride]);
  }
  assert.ok(inside>0&&seam<1.3*inside/63);
}
function count(x,forward){
  gl.calls.length=0;
  rocks.draw({rockMode:'mode'},{eye:[x,0,3],forward:[forward,0,0],right:[0,1,0],up:[0,0,1]},1,2,700);
  const calls=gl.calls.filter(c=>c[0]==='drawElements');
  assert.ok(calls.length<=1,'one draw at most per visible outcrop');
  assert.ok(!gl.calls.some(c=>c[0]==='texImage3D'));
  return calls[0]?.[2]??0;
}
assert.equal(count(-40,-1),0);
assert.equal(count(-40,1),6*rows*cols);
assert.ok(count(-900,1)>0&&count(-900,1)<count(-40,1)/24);

// A forest can have distant crowns. Without vegetation every far slot is empty.
const far=makeFarCanopy({ground:()=>42,wilds:{wildness:()=>1,biome:()=>({weights:[1]})}});
let crowns=0;
far.advance(-1000,-100,(_slot,_row,_rows,records)=>{
  for(let k=0;k<records.length;k+=16)if(records[k+3]){
    assert.equal(records[k+15],M.foliageMass);
    assert.ok(records[k+2]>42);
    assert.ok(alpineCover(records[k],records[k+1])<1);
    crowns++;
  }
});
assert.ok(crowns>0);
makeFarCanopy({}).advance(0,0,(_slot,_row,_rows,records)=>{
  for(let k=3;k<records.length;k+=16)assert.equal(records[k],0);
});
