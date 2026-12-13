import assert from 'node:assert/strict';
import {boundaryField,suppliedDepth} from '../src/water-boundary.js';
import {makeRiverBed} from '../src/river-bed.js';
import {makeCourse} from '../src/world.js';
import {waterRegions,inlandWater,inlandLevel} from '../src/waters.js';
import {makeWaterSystem} from '../src/tsunami.js';
import {tsunamiGrid} from '../src/tsunami-flow.js';

// A sandbank closing the straight route, a new branch, and a disconnected hollow.
const nx=11,ny=9,n=nx*ny;
const field=v=>new Float32Array(n).fill(v);
const r={x0:0,y0:0,step:1,nx,ny,n,level:field(1),target:field(1.3),weight:field(1),shore:field(-1),flowX:field(0),flowY:field(0)};
for(let i=1;i<10;i++){
  const k=3*nx+i;
  r.target[k]=.75;r.shore[k]=1;r.flowX[k]=1;
}
const banks=makeRiverBed([r],{x0:0,y0:0,dx:1,nx,ny});
const bed=banks.fields.get(r),change=field(0),terrain=field(0),bar=3*nx+5,side=bar+nx,hole=bar+4*nx;
change[bar]=.4;change[hole]=-.7;
for(let i=-1;i<=1;i++)change[side+i]=-.7;
banks.update(change,terrain);
assert.ok(bed.target[bar]>1&&bed.flowX[bar]===0);
assert.ok(bed.target[side]<1&&bed.flowX[side]>0);
assert.ok(bed.flowY[bar-1]>0,'flow turns around the deposit');
assert.ok(bed.target[hole]>1,'no spring supply across a dry ridge');
assert.equal(r.target[bar],.75,'survey stays immutable');
change.fill(0);banks.update(change,terrain);
assert.deepEqual(bed.target,r.target);

// The same bed update moves the open shore. A cut connected to the
// water floods, a deposit emerges, and samples beyond the grid stay put.
{
  const ground=x=>x>=700?-1:1,edge=boundaryField(ground);
  const grid={x0:680,y0:-10,dx:5,nx:10,ny:5};
  const banks=makeRiverBed([edge],grid);
  const change=new Float32Array(50),terrain=change.slice();
  change[23]=-2;change[27]=2;
  banks.update(change,terrain);
  assert.equal(suppliedDepth(ground,695,0,banks),1);
  assert.equal(suppliedDepth(ground,715,0,banks),-1);
  assert.equal(suppliedDepth(ground,715,50,banks),1);
  assert.equal(suppliedDepth(ground,695,0),-1);
  change.fill(0);banks.update(change,terrain);
  assert.equal(suppliedDepth(ground,695,0,banks),-1);
  assert.equal(suppliedDepth(ground,715,0,banks),1);
}

// Reproduce a cut from a save without applying it twice when the world reloads.
const route=makeCourse();
route.waterRegions=waterRegions();
route.inlandWater=inlandWater;
route.waters=[(x,y)=>inlandLevel(x,y,route.hydrology?.banks)];
const {x0,y0,nx:cols,ny:rows,dx}=tsunamiGrid;
const delta=new Float32Array(cols*rows);
for(let k=0;k<delta.length;k++){
  const x=x0+(k%cols)*dx,y=y0+Math.floor(k/cols)*dx;
  if(Math.hypot(x-512,y-1640)<60)delta[k]=-.68;
}
function restore(){
  const wave=route.hydrology=route.tsunami=makeWaterSystem(route);
  wave.restoreBed(delta);wave.start();while(!wave.water)wave.step(0);
  return wave;
}
const first=restore(),base=route.waterRegions.at(-1),live=first.banks.fields.get(base);
const k=live.cells.find(i=>base.level[i]<base.target[i]&&live.target[i]<base.level[i]-.05);
assert.notEqual(k,undefined);
const x=base.x0+k%base.nx*base.step,y=base.y0+Math.floor(k/base.nx)*base.step;
const depth=route.inlandWater(x,y).depth;
assert.ok(depth>0&&first.baseLevel(x,y)>0);
assert.equal(inlandWater(x,y),null);
const second=restore();
assert.equal(route.inlandWater(x,y).depth,depth);
assert.deepEqual(first.reserve,second.reserve);
second.beginHeal();
assert.equal(route.inlandWater(x,y),null);
console.log('Changing shoreline, redirected current, restoration and reset passed');
