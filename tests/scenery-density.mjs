import assert from 'node:assert/strict';
import {makeCourse,makeLandscape} from '../src/world.js';
import {biomes} from '../src/biomes.js';
import {inTown,shoreline} from '../src/regions.js';
import {volcanoBare} from '../src/volcano.js';
import {makeGroundScatter,scatterTile} from '../src/ground-scatter.js';
import {officeLights,quayLights} from '../src/night-scenery.js';
import {trafficBeams,trafficTypeNames} from '../src/traffic-cars.js';
import {M} from '../src/materials.js';

const route=makeCourse(),land=makeLandscape(route);
const data=new Float32Array(16*256);
let total=0,stones=0,bushes=0,tiles=0;
const zones=new Set();
function inspect(ix,iy){
  const n=scatterTile(route,ix,iy,data);
  assert.ok(n<=256);
  tiles++;total+=n;
  for(let i=0;i<16*n;i+=16){
    const x=data[i],y=data[i+1],rock=data[i+7]===0;
    assert.ok(x<shoreline(y)&&!inTown(x,y)&&route.plantable(x,y),[x,y]);
    assert.ok(!(route.inlandWater(x,y)?.depth>0));
    if(volcanoBare(x,y)>.3){
      assert.ok(rock&&data[i+4]<.4&&data[i+6]<.28,'dark volcanic rock');
    }
    if(rock)stones++;else bushes++;
  }
  if(n>50)zones.add(route.wilds.place(ix*48+24,iy*48+24)?.key);
  return n;
}
// Stratified sample across the backcountry, the authored map and the sea.
for(let iy=-90;iy<=90;iy+=6)for(let ix=-100;ix<=20;ix+=6)inspect(ix,iy);
for(const {key} of biomes)assert.ok(zones.has(key),key);
assert.equal(inspect(8,-1),0);
assert.equal(inspect(18,0),0);
for(const [x,y] of [[-840,395],[-1742,-411],[-937,-592],[34,-50],[-80,-423]]){
  const ix=Math.floor(x/48),iy=Math.floor(y/48),n=inspect(ix,iy);
  assert.ok(n>60,[x,y,n]);
  const replay=new Float32Array(data.length);
  assert.equal(scatterTile(route,ix,iy,replay),n);
  assert.deepEqual(replay.subarray(0,16*n),data.slice(0,16*n));
}
console.log({tiles,total,stones,bushes,biomes:biomes.length});
const original=land.facades,lit=officeLights(original);
assert.equal(lit.instances.length,original.instances.length);
let lights=0,dark=0;
for(let i=0;i<lit.instances.length;i++){
  const m=original.instances[i].model,src=original.models[m].cloud;
  const dst=lit.models[lit.instances[i].model].cloud;
  assert.equal(dst.count,src.count);
  for(let k=14;k<15*src.count;k+=15){
    const code=src.data[k];
    if(Math.floor(code)!==M.officeGlass||code-M.officeGlass>=.5)assert.equal(dst.data[k],code);
    else{
      assert.equal(Math.floor(dst.data[k]),M.officeGlass);
      assert.equal(Math.floor(dst.data[k]*16),Math.floor(code*16),'pane keeps its tint');
      const tone=(dst.data[k]-code)*64;
      assert.ok([0,1,2].includes(tone));
      if(tone)lights++;
      else dark++;
    }
  }
}
assert.ok(lights>100&&dark>100);
assert.ok(quayLights().count>=45);
const beams=trafficBeams(trafficTypeNames.map(name=>({name})));
for(const b of beams.spans){
  assert.ok(b.count>0&&b.count<=32);
  for(let i=b.first;i<b.first+b.count;i++){
    assert.ok(beams.cloud.data[i*15+1]>0);
    assert.equal(beams.cloud.data[i*15+14],M.streetlampGlow);
  }
}
console.log({lights,dark,beams:beams.spans.length});

// A tile's three bands occupy distinct rows. Revisiting a tile after
// wrapping the ring must reproduce the same records, including the seed.
const scatter=makeGroundScatter(route,512),uploads=new Map();
const store={uploadRows(row,n,buffer){
  assert.ok(Number.isInteger(row)&&row>=1&&512*(row+n)<=scatter.end);
  uploads.set(row*512,buffer.slice(0,n*512*16));
}};
function loadTile(ix,iy){
  const x=ix*48+24,y=iy*48+24,eye=[x,y,route.surface(x,y)+2];
  const visible=(u,v)=>u===x&&v===y;
  const count=scatterTile(route,ix,iy,data);
  let bushes=0;
  for(let i=7;i<count*16;i+=16)bushes+=data[i];
  const meshes=[];
  const stones={scatter(model,groups,index,width){
    assert.ok(land.forest.models[model].stone&&width>0);
    meshes.push([model,groups[index],groups[index+1],width]);
  }};
  const draw=()=>{const out=[];meshes.length=0;scatter.draw(eye,visible,1,store,out,0,stones);return out};
  for(let i=0;i<3;i++)draw();
  const batches=draw();
  assert.ok(meshes.length>0&&meshes.length<=count-bushes);
  if(!bushes){
    assert.equal(batches.length,0,'a rock-only tile emits no splats');
    uploads.clear();
    return [[],[],[],meshes.slice()];
  }
  assert.deepEqual(batches.map(b=>b.count),[4,6,12].map(n=>n*bushes));
  assert.equal(new Set(batches.map(b=>b.first)).size,3);
  const records=batches.map(b=>{
    const data=uploads.get(b.first).slice(0,b.count*16);
    assert.ok(data.every(Number.isFinite));
    for(let i=7;i<data.length;i+=16)assert.equal(data[i],4);
    return data;
  });
  uploads.clear();
  draw();
  assert.equal(uploads.size,0);
  return [...records,meshes.slice()];
}
const originalTile=loadTile(-18,8);
for(const width of [17,6,4])loadTile(-18-width,8);
assert.deepEqual(loadTile(-18,8),originalTile);

// The close and middle bands must use real shoots in every biome with shrubs.
let planted=0;
for(const [ix,iy] of [[-18,8],[5,7],[-37,-9],[0,-2],[-2,-9]]){
  const [far,middle,near]=ix===-18?originalTile:loadTile(ix,iy);
  const count=(d,m)=>{let n=0;for(let i=15;i<d.length;i+=16)n+=Number(d[i]===m);return n};
  const roots=count(far,M.foliageMass)/4;
  if(roots)planted++;
  assert.equal(count(middle,M.shrubBranch),roots*6);
  assert.equal(count(near,M.shrubBranch),roots*12);
  assert.equal(count(near,M.foliageMass),0);
}
assert.ok(planted>=3);
