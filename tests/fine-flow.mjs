import assert from 'node:assert/strict';
import {makeFineFlow} from '../src/fine-flow.js';
import {makeTsunamiFlow} from '../src/tsunami-flow.js';

const grid={nx:21,ny:21,x0:-160,y0:-160,dx:16};
const at=(x,y)=>(x+160)/16+(y+160)/16*21;
const house=box=>({box,x:(box[0]+box[2])/2,y:(box[1]+box[3])/2});
const total=f=>f.depth.reduce((a,b)=>a+b,0);
function basin(buildings,route={},ground=(x,y)=>Math.max(Math.abs(x),Math.abs(y))>100?100:-2){
  const f=makeTsunamiFlow({grid,ground,wave:()=>0});
  f.fine=makeFineFlow(f,route,buildings);
  return f;
}
function column(f,x,y){
  const X=Math.round(x/16)*16,Y=Math.round(y/16)*16;
  const start=f.fine.base[at(X,Y)];
  assert.ok(start>=0);
  return start+(x-X+6)/4+(y-Y+6);
}
// Both sides of a coarse/fine interface, at rest and in motion.
for(const x of [0,32]){
  const buildings=[house([-5,-5,5,5,12])];
  const f=basin(buildings);
  assert.equal(f.fine.base[at(32,0)],-1);
  const before=total(f);
  f.step(1);
  assert.equal(total(f),before);
  assert.ok(f.vx.every(v=>v===0)&&f.vy.every(v=>v===0));
  f.depth[at(x,0)]+=6;f.syncDepth();
  f.step(3);
  assert.ok(f.depth[at(x?0:32,0)]>2);
  assert.ok(Math.abs(total(f)-before-6)<1e-5);
  assert.ok(f.fine.h.every(v=>v>=0&&Number.isFinite(v)));
  const copy=basin(buildings);
  for(const key of ['depth','vx','vy'])copy[key].set(f[key]);
  copy.fine=makeFineFlow(copy,{},buildings,structuredClone(f.fine.save()));
  copy.time=f.time;copy.syncDepth();f.syncDepth();
  f.step(.2);copy.step(.2);
  assert.deepEqual(copy.fine.h,f.fine.h);
  assert.deepEqual(copy.depth,f.depth);
}
// An eight-metre lane carries a pulse through the centre of one parent.
// The two four-metre lanes to either side are indoors and remain dry.
{
  let down=false;
  const buildings=[house([-21,-20,21,-4,12]),house([-21,4,21,20,12])];
  const f=basin(buildings,{impacts:{collapsed:()=>down}},()=>0);
  f.depth[at(32,0)]=5;f.syncDepth();f.step(2);
  const lane=column(f,2,2),room=column(f,2,6);
  assert.equal(f.fine.cell(2,2),lane);
  assert.equal(f.fine.cell(2,6),room);
  assert.ok(f.fine.h[lane]>.01);
  assert.equal(f.fine.h[room],0);
  assert.equal(f.fine.h[column(f,2,-6)],0);
  down=true;assert.ok(f.fine.refresh());
  f.step(.5);
  assert.ok(f.fine.h[room]>0);
  assert.ok(Math.abs(total(f)-5)<1e-5);
}
{
  const rock={x:0,y:0,r:6,bottom:-2,top:2};
  for(const pulse of [1,10]){
    const f=basin([],{obstacles:new Map([['rock',[rock]]])});
    f.depth[at(16,0)]+=pulse;f.syncDepth();f.step(.7);
    const inside=f.fine.h[column(f,2,2)];
    if(pulse===1)assert.equal(inside,2);
    else assert.ok(inside>2);
  }
}
// Only once, even when a snowy fine cell is also a parent inventory.
{
  const f=basin([house([-4,-4,4,4,6])]);
  const snow=new Float32Array(f.depth.length),k=at(0,0);
  snow[k]=.125;
  const before=total(f);
  f.step(.1,snow,new Float64Array(snow.length));
  assert.equal(snow[k],0);
  f.step(.1);
  assert.ok(Math.abs(total(f)-before-.125)<1e-6);
}
// Actual harbour wall between two fine samples in one coarse column.
{
  const grid={nx:25,ny:25,x0:528,y0:-160,dx:16};
  const f=makeTsunamiFlow({grid,ground:()=>-2,wave:()=>0});
  f.fine=makeFineFlow(f,{harbour:true},[]);
  const k=15+12*25,b=f.fine.base[k];
  assert.ok(b>=0);
  f.depth[k+1]+=3;f.syncDepth();f.step(.5);
  assert.equal(f.fine.h[b+5],2);
  assert.ok(f.fine.h[b+7]>2);
}
console.log('Fine flow passes interface balance, restart, narrow lanes, collapse, rocks and harbour');
