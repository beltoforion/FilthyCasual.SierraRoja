import assert from 'node:assert/strict';
import {makeFloodWalls} from '../src/flood-walls.js';
import {makeTsunamiFlow} from '../src/tsunami-flow.js';
import {makeChannelFlow} from '../src/channel-flow.js';
import {mole,moleLevel,quayLevel,pier} from '../src/harbour.js';

const grid={nx:21,ny:21,x0:560,y0:-128,dx:16};
const at=(x,y)=>(x-grid.x0)/16+(y-grid.y0)/16*grid.nx;
const crest=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const {barriers}=makeFloodWalls(grid,{harbour:true},[]);
crest(barriers.east[at(768,32)],moleLevel+mole.wall);
crest(barriers.north[at(720,96)],quayLevel+pier.wall);
assert.equal(barriers.north[at(752,80)],-Infinity,'harbour mouth stays open');
function pulse(walls,k,h){
  const f=makeTsunamiFlow({grid,ground:()=>-2,barriers:walls,wave:()=>0});
  f.depth[k]+=h;
  f.syncDepth();f.step(.1);
  return f.depth;
}
const outside=at(784,32),inside=at(768,32);
assert.equal(pulse(barriers,outside,3)[inside],2);
assert.ok(pulse(null,outside,3)[inside]>2);
assert.ok(pulse(barriers,outside,4)[inside]>2,'the parapet overtops');
assert.ok(pulse(barriers,at(752,96),1)[at(752,80)]>2);
assert.equal(pulse(barriers,inside,3)[outside],2,'also blocks backwash');

// Check for diagonal leaks along the curved mole. Seal only the mouth,
// then flood-fill the surrounding ocean below the height of the quay.
{
  const seen=new Set([outside]);
  for(const k of seen){
    const x=k%grid.nx,y=Math.floor(k/grid.nx);
    const visit=(q,h)=>{if(!(h>0))seen.add(q)};
    if(x>0)visit(k-1,barriers.east[k-1]);
    if(x+1<grid.nx)visit(k+1,barriers.east[k]);
    const north=q=>q>=at(720,80)&&q<=at(768,80)?1:barriers.north[q];
    if(y>0)visit(k-grid.nx,north(k-grid.nx));
    if(y+1<grid.ny)visit(k+grid.nx,north(k));
  }
  assert.ok(!seen.has(at(736,32)),'no paths through the mole or the quay');
}
{
  let down=false;
  const k=at(720,32),house={box:[707,20,733,44,12],x:720,y:32,k};
  const route={impacts:{collapsed:()=>down}};
  const walls=makeFloodWalls(grid,route,[house]);
  const bed=new Float32Array(441),channels=makeChannelFlow(grid,[],[],new Map(),bed,bed,walls);
  const front=k+1;
  assert.equal(pulse(channels.barriers,front,6)[k],2);
  assert.ok(pulse(channels.barriers,front,6)[front+grid.nx]>2,'water can turn along the facade');
  assert.ok(house.probes.includes(front),'damage is measured outside the wall');
  down=true;
  assert.ok(channels.refreshWalls());
  assert.ok(pulse(channels.barriers,front,6)[k]>2,'a collapsed wall releases the flow');
  down=false;
  channels.refreshWalls();
  assert.equal(pulse(channels.barriers,front,6)[k],2);
  house.box.openBelow=true;
  assert.ok(pulse(makeFloodWalls(grid,route,[house]).barriers,front,6)[k]>2,'flow below a bridge deck');
}

// On the four-metre grid even the small joins under the pier and the
// southern end of the quay must be sealed. Close only the actual entrance.
{
  const grid={nx:100,ny:100,x0:562,y0:-126,dx:4};
  const {nx,ny,x0,y0,dx}=grid;
  const {barriers:b}=makeFloodWalls(grid,{harbour:true},[]);
  const at=(x,y)=>(x-x0)/dx+nx*((y-y0)/dx);
  function connected(seal){
    const seen=new Set([at(738,34)]);
    for(const i of seen){
      const x=x0+(i%nx)*dx,y=y0+Math.floor(i/nx)*dx;
      const visit=(j,h)=>{if(!(h>0))seen.add(j)};
      const east=X=>seal&&X===750&&y>=78&&y<=102?1:b.east[i+(X-x)/dx];
      const north=Y=>seal&&Y===74&&x>=750&&x<=782?1:b.north[i+nx*((Y-y)/dx)];
      if(i%nx)visit(i-1,east(x-dx));
      if(i%nx<nx-1)visit(i+1,east(x));
      if(i>=nx)visit(i-nx,north(y-dx));
      if(i+nx<nx*ny)visit(i+nx,north(y));
    }
    return seen.has(at(802,34));
  }
  assert.ok(connected(false),'the four-metre harbour entrance admits water');
  assert.ok(!connected(true),'no other path through the pier, mole or quay');
}
console.log('Mole, pier, entrance, backwash, overtopping and building barriers passed');
