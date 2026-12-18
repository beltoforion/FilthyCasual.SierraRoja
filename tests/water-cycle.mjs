import assert from 'node:assert/strict';
import {snowCoverage} from '../src/water-air.js';
import {makeWaterCycle} from '../src/water-cycle.js';
import {makeWaterSystem,moveSediment} from '../src/tsunami.js';
import {makeWetland} from '../src/wetland.js';
import {waterStress} from '../src/plant-life.js';
import {tsunamiGrid} from '../src/tsunami-flow.js';

const nx=17,ny=19,n=nx*ny,field=()=>new Float32Array(n);
function basin(initial=0){
  const bed=field(),depth=new Float64Array(n),vx=field(),vy=field(),reserve=new Float64Array(n),marine=new Uint8Array(n);
  for(let i=0;i<n;i++)bed[i]=Math.max(Math.abs(i%nx-8),Math.abs(Math.floor(i/nx)-9))*.13;
  depth[centre]=initial;
  const flow={nx,ny,bed,depth,vx,vy,x0:0,y0:0,dx:16};
  const cycle=makeWaterCycle(flow,{reserve,marine,permeability:field().fill(.6)});
  const mass=()=>[depth,cycle.snow,cycle.soil,cycle.air.vapour,cycle.air.cloud].reduce((s,a)=>a.reduce((x,y)=>x+y,s),0);
  function run(t,weather){
    for(let i=0;i<t;i++){
      cycle.weather(1,weather);cycle.runoff();cycle.exposure(1);
    }
    const b=cycle.budget;
    assert.ok(Math.abs(mass()+b.groundwater+b.ocean-b.precipitation-initial)<1e-6,'liquid + pack + soil + air + outflows = inputs');
    assert.ok(depth.every(x=>x>=0));
  }
  return {cycle,flow,run};
}
const centre=9*nx+8;
{
  const {cycle,flow,run}=basin();
  run(30,{snow:true});
  assert.ok(snowCoverage(cycle.snow[centre])>.4);
  run(150,{snow:true});
  assert.ok(snowCoverage(cycle.snow[centre])>.999);
  assert.ok(Math.abs(cycle.snow[centre]-.00018)<1e-10&&flow.depth.every(x=>!x));
  run(60,{});
  assert.ok(snowCoverage(cycle.snow[centre])>.9&&snowCoverage(cycle.snow[centre])<1);
  run(590,{});
  assert.equal(snowCoverage(cycle.snow[centre]),0);
  assert.ok(cycle.soil[centre]>0&&cycle.snow.every(x=>!x));
  assert.ok(cycle.air.vapour.some(x=>x>0));
  assert.ok(cycle.air.cloud.every(x=>!x),'three minutes of snow cannot saturate dry air');
  // Give the atmosphere a humid starting state before testing condensation.
  const air=cycle.air;
  air.vapour.fill(64*.08);
  const initial=air.vapour.reduce((a,b)=>a+b);
  air.advance(1,{});
  assert.ok(air.cloud.some(x=>x>0)&&air.rain.some(x=>x>0));
  const held=air.cloud.reduce((a,b,k)=>a+b+air.vapour[k],0);
  assert.ok(Math.abs(initial-held-air.tiles.reduce((a,k)=>a+air.rain[k],0))<1e-9);
}
{
  const {cycle,flow,run}=basin();
  run(50,{showers:()=>.4});
  assert.equal(flow.depth[centre],0,'light showers soak in');
  run(200,{storm:true});
  const high=flow.depth[centre];
  assert.ok(high>.14&&flow.depth[0]<high);
  run(3600,{clear:true});
  assert.ok(flow.depth[centre]<high);
}
{
  const {flow,cycle}=basin();
  flow.depth[centre]=.55;
  cycle.exposure(70);
  const stress=()=>{const s={leaves:1,size:1,tint:1};waterStress({age:.25},s,cycle.wetTime[centre]);return s};
  assert.equal(stress().leaves,1);
  cycle.exposure(355);
  assert.equal(stress().leaves,0);
  assert.equal(stress().size,1);
  assert.ok(cycle.quietTime[centre]>400);
  flow.depth[centre]=0;
  cycle.exposure(500);cycle.exposure(1);
  assert.equal(stress().size,0);
  cycle.exposure(901);
  assert.equal(stress().size,1);
}
{
  const {nx,ny}=tsunamiGrid;
  const quietTime=new Float32Array(nx*ny);
  const water={airVersion:1,cycle:{quietTime},visible:true,levelAt:()=>1.2,height:()=>0};
  const route={hydrology:water,surface:()=>0,aquatics:{reeds:[1],cattail:[2],lilies:[3]}};
  const patch=makeWetland(route);
  assert.equal(patch.update([0,0]),0);
  quietTime.fill(500);water.airVersion++;
  assert.ok(patch.update([0,0])>0);
  assert.equal(patch.pool[0].model,3);
  assert.ok(patch.pool[0].z>1.2);
  water.levelAt=()=>.38;water.airVersion++;
  assert.ok(patch.update([0,0])>0&&patch.pool[0].model!==3);
}
// A rainfall flood in a graded catchment, including erosion and a restart.
// No surge button is needed, and a surge must inherit the existing water.
{
  const route={ground:(x,y)=>x>680?-3:1+Math.min(3,Math.hypot(x,y)*.012),nearest:()=>({d:20,half:2})};
  const w=makeWaterSystem(route);
  while(!w.water)w.step(0,{storm:true});
  w.step(250,{storm:true});
  assert.ok(!w.active&&w.levelAt(0,0)>1.3);
  assert.ok(w.change.every(h=>h===0),'thin sheet rain does not scour the basin');
  const snapshot=structuredClone(w.takeWater()),bed=w.takeBed().slice();
  const next=makeWaterSystem(route);
  next.restoreBed(bed);next.restoreWater(snapshot);
  while(!next.water)next.step(0);
  assert.ok(Math.abs(next.levelAt(0,0)-w.levelAt(0,0))<1e-5);
  assert.equal(next.stressAt(0,0),w.stressAt(0,0));
  for(const key of ['vapour','cloud','wetness'])assert.deepEqual(next.cycle.air[key],w.cycle.air[key]);
  assert.ok(next.start());
  assert.ok(Math.abs(next.levelAt(0,0)-w.levelAt(0,0))<1e-5);
  // Laguna regression: the two dry corners of a 16 m cell cannot
  // cut a step into a finer lake that spans part of the same triangle.
  const k=(-tsunamiGrid.x0-tsunamiGrid.y0*tsunamiGrid.nx)/tsunamiGrid.dx;
  route.waters=[(x,y)=>x<12&&y<12?17.1:null];
  for(const field of [next.last,next.water]){
    for(const n of [k,k+1,k+tsunamiGrid.nx]){
      field[4*n]=17.65;
      field[4*n+1]=n===k?.55:-2.3;
    }
  }
  assert.ok(Math.abs(next.levelAt(6,6)-17.65)<.001);
  assert.equal(next.levelAt(13,1),null);
  next.beginHeal();
  assert.equal(next.levelAt(0,0),null);
  assert.equal(next.stressAt(0,0),0);
}

// A concentrated pulse on the same grid still entrains sediment.
{
  const {nx,ny}=tsunamiGrid,field=()=>new Float32Array(nx*ny);
  const flow={bed:field(),vx:field(),vy:field(),depth:field()};
  const soil={load:field(),next:field(),change:field(),limit:field().fill(1)};
  const k=nx+1;
  flow.depth[k]=.2;flow.vx[k]=3;
  for(let i=0;i<4;i++)moveSediment(flow,soil,1,true);
  assert.ok(soil.change[k]<-.001&&soil.change[k+1]>0);
}

// A 10 cm pool on loam should last several days. Even the last film
// below the 4 cm draw threshold participates in the water balance.
{
  const {flow,cycle,run}=basin(.1);
  run(240,{clear:true});
  assert.ok(flow.depth[centre]>.098&&flow.depth[centre]<.1);
  assert.ok(cycle.soil[centre]>0&&cycle.air.vapour.some(v=>v>0));
  flow.depth[centre]=.00001;
  for(let i=0;i<4;i++)cycle.weather(1,{clear:true});
  assert.equal(flow.depth[centre],0);
}

// A budgeted tick uses the original weather even when the next frame
// switches presets. Saving and starting a surge both finish pending work.
{
  const route={ground:()=>1,nearest:()=>({d:20,half:2})};
  const direct=makeWaterSystem(route),sliced=makeWaterSystem(route);
  for(const w of [direct,sliced])while(!w.water)w.step(0,{storm:true});
  const weather={storm:true};
  direct.step(1,weather);
  const version=sliced.airVersion;
  sliced.step(1,weather,0);
  assert.equal(sliced.airVersion,version);
  weather.storm=false;
  for(let i=0;i<20;i++)sliced.step(0,weather,0);
  assert.equal(sliced.airVersion,version+1);
  assert.deepEqual(sliced.cycle.soil,direct.cycle.soil);
  direct.step(1,weather);sliced.step(1,weather,0);
  assert.deepEqual(sliced.takeWater().depth,direct.takeWater().depth);
  sliced.step(1,{storm:true},0);
  assert.ok(sliced.start());
  assert.equal(sliced.airVersion,version+3);
}
console.log('Rain, melt, runoff, storage, vapour, wetlands, erosion and restoration passed');

// Active waves used to force the entire weather/erosion tick synchronously.
// A switch to a small frame budget must publish the same final state and
// must never interpolate back towards the previous surface during a slice.
{
  const route={ground:x=>x>760?-10:1,nearest:()=>({d:20,half:2})};
  const direct=makeWaterSystem(route),sliced=makeWaterSystem(route);
  for(const w of [direct,sliced]){
    w.start(15);while(!w.water)w.step(0);
    w.step(.99,{storm:true});
  }
  direct.step(.01,{storm:true});
  const old=sliced.version;
  sliced.step(.01,{storm:true},0);
  assert.ok(sliced.updating);
  assert.equal(sliced.version,old);
  assert.equal(sliced.mix,1);
  let count=0;
  while(sliced.updating&&++count<80)sliced.step(0,{storm:false},0);
  assert.ok(count>4&&count<80);
  assert.equal(sliced.version,direct.version);
  assert.deepEqual(sliced.water,direct.water);
  assert.deepEqual(sliced.takeWater().depth,direct.takeWater().depth);
}
