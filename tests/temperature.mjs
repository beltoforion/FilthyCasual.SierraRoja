import assert from 'node:assert/strict';
import {outsideTemperature} from '../src/temperature.js';
import {makeWaterCycle} from '../src/water-cycle.js';
import {makeLavaMap} from '../src/lava.js';
import {makeTsunamiFlow} from '../src/tsunami-flow.js';
import {makeWaterSystem} from '../src/tsunami.js';

const air=(z,weather={},rain=0)=>outsideTemperature(0,0,z,weather,rain);
assert.ok(air(200)<air(10));
assert.ok(air(0,{snow:true})<0);
assert.ok(air(0,{storm:true})<air(0));
assert.ok(air(0,{night:true})<air(0));
assert.ok(air(0,{},.3)<air(0));
assert.ok(air(0,{foot:{x:0,y:0}})<air(0));
assert.ok(air(0,{sunElevation:12})<air(0,{sunElevation:70}));

const grid={x0:0,y0:0,nx:17,ny:17,dx:16},n=grid.nx*grid.ny;
const field=()=>new Float64Array(n),at=(x,y)=>x+y*grid.nx;
function basin(ground,lava,route){
  const flow=makeTsunamiFlow({grid,ground,wave:()=>0});
  const cycle=makeWaterCycle(flow,{reserve:field(),permeability:field(),marine:field(),lava,route});
  cycle.restoreSnow(field().fill(.00018));
  return {flow,cycle};
}
{
  // Same elevation on opposite faces of a ridge. Swapping the sun swaps
  // the faster thaw. At night both faces stay frozen at this height.
  const west=at(5,8),east=at(11,8);
  const {cycle}=basin(x=>220-Math.abs(x-128));
  cycle.weather(1,{night:true});
  assert.equal(cycle.snow[west],.00018);
  assert.equal(cycle.snow[east],.00018);
  cycle.weather(1,{sunAzimuth:90,sunElevation:30});
  assert.ok(cycle.snow[east]<cycle.snow[west]);
  cycle.weather(1,{sunAzimuth:270,sunElevation:30});
  assert.ok(Math.abs(cycle.snow[east]-cycle.snow[west])<1e-14);
}
{
  // Same flat ground and 20 °C air, in the open, under a canopy and in
  // the shadow of a ridge. Direct light is cached between weather ticks.
  const level=(12+12*Math.sin(50*Math.PI/180)-20)/.035;
  const route={canopyTrees:Array.from({length:6},()=>({x:128,y:128,scale:1.6}))};
  const {cycle}=basin(x=>x===192?level+80:level,null,route);
  const open=at(2,8),trees=at(7,8),shadow=at(10,8);
  const weather={clear:true,sunAzimuth:90,sunElevation:50};
  const gone=[];
  for(let second=1;second<=780;second++){
    cycle.weather(1,weather);
    for(const k of [open,trees,shadow])if(!cycle.snow[k]&&!gone[k])gone[k]=second;
  }
  assert.equal(gone[open],402);
  assert.equal(gone[shadow],772);
  assert.ok(gone[open]<gone[trees]&&gone[trees]<gone[shadow]);
  console.log('Snow-free after seconds',{sun:gone[open],trees:gone[trees],shade:gone[shadow]});
  cycle.restoreSnow(field().fill(.00018));
  cycle.weather(1,{...weather,sunAzimuth:270});
  assert.ok(cycle.snow[at(9,8)]>cycle.snow[trees],'crown shadow follows the sun');
  assert.equal(cycle.snow[shadow],cycle.snow[open],'ridge no longer shades the western plain');
}
{
  const map=makeLavaMap({n:128,cell:2,x0:0,y0:0},()=>160);
  const lava={uniform:{vent:[64,64,160]},radius:50,map,erupting:false};
  const {cycle,flow}=basin(()=>160,lava);
  const cold=at(12,12),vent=at(4,4),molten=at(12,4),rock=at(4,12);
  const snow={snow:true,night:true};
  cycle.weather(1,snow);
  const dormant=cycle.temperature.groundTemperature(vent);
  assert.ok(dormant>0&&cycle.snow[vent]<cycle.snow[cold]);
  lava.erupting=true;
  map.pour(192,64,32);
  map.heap(64,192,32);
  cycle.weather(1,snow);
  assert.ok(cycle.temperature.groundTemperature(vent)>dormant);
  assert.equal(cycle.snow[molten],0);
  assert.equal(cycle.snow[rock],0);
  assert.equal(cycle.snow[cold],.000182);
  for(const k of [vent,cold,rock,molten])assert.ok(Math.abs(flow.depth[k]+cycle.snow[k]-.000182)<1e-12);
  map.heat.fill(0);
  cycle.weather(1,snow);
  assert.ok(cycle.snow[rock]>0&&cycle.snow[molten]>0);
}
{
  // The same column rains at the foot of the mountain and snows above
  // the freezing level. An existing pack only washes away in liquid rain.
  const {cycle,flow}=basin(x=>x<64?10:230);
  const wet=at(2,2),high=at(5,2),dry=at(10,2);
  for(let i=0;i<10;i++)cycle.weather(1,{night:true,showers:x=>x<128?1:0});
  assert.ok(cycle.snow[wet]<.00016);
  assert.ok(cycle.snow[high]>.00021);
  assert.equal(cycle.snow[dry],.00018);
  assert.ok(cycle.snowingAt(high)&&!cycle.snowingAt(wet)&&!cycle.snowingAt(dry));
  for(let i=0;i<31;i++)cycle.weather(1,{storm:true});
  assert.equal(cycle.snow[wet],0);
  assert.ok(cycle.snow[high]>.00052&&cycle.snow[dry]>.00048);
  const sum=a=>a.reduce((s,v)=>s+v,0);
  const mass=sum(flow.depth)+sum(cycle.snow)+sum(cycle.air.vapour)+sum(cycle.air.cloud);
  assert.ok(Math.abs(mass-n*.00018-cycle.budget.precipitation)<1e-10);
}
{
  // Exactly zero is rain, a fraction below zero is snow.
  const flow=makeTsunamiFlow({grid,ground:()=>1});
  flow.bed=Float64Array.from(flow.bed);
  const cycle=makeWaterCycle(flow,{reserve:field(),permeability:field(),marine:field()});
  flow.bed[0]=5/.035;flow.bed[1]=flow.bed[0]+.01;
  cycle.weather(1,{storm:true});
  assert.equal(cycle.temperature.airAt(0),0);
  assert.ok(!cycle.snowingAt(0)&&cycle.snowingAt(1));
}
{
  // One short wave step reaches a snowy neighbour between two weather
  // ticks. Only the inundated cells lose snow. All its water is retained.
  const {cycle,flow}=basin(()=>1);
  const centre=at(8,8),edge=centre+1;
  flow.depth[centre]=6;flow.syncDepth();
  const sum=()=>flow.depth.reduce((a,b,i)=>a+b+cycle.snow[i],0);
  const before=sum();
  flow.step(.1,cycle.snow,field());
  assert.equal(cycle.snow[edge],0);
  assert.equal(cycle.snow[edge+1],.00018);
  assert.ok(Math.abs(sum()-before)<1e-7);
  cycle.weather(1,{snow:true});
  assert.equal(cycle.snow[edge],0,'no fresh pack under floodwater');
  flow.depth.fill(0);
  cycle.weather(1,{snow:true});
  assert.ok(cycle.snow[edge]>0,'snow returns after the water recedes');
}
{
  const coast={ground:x=>x>1320?-6:x>1200?1:80,nearest:()=>({d:20,half:2})};
  const wave=makeWaterSystem(coast);
  while(!wave.water)wave.step(0,{snow:true});
  wave.step(2,{snow:true});
  assert.ok(wave.snowAt(1312,0)>0);
  assert.ok(wave.start(40));
  wave.step(12,{snow:true});
  assert.ok(wave.levelAt(1312,0)>1);
  assert.equal(wave.snowAt(1312,0),0);
  assert.ok(wave.snowAt(1184,0)>0);
  const restored=makeWaterSystem(coast);
  restored.restoreWater(structuredClone(wave.takeWater()));
  while(!restored.water)restored.step(0);
  assert.equal(restored.snowAt(1312,0),0);
  assert.equal(restored.snowAt(1184,0),wave.snowAt(1184,0));
  assert.ok(restored.cycle.snowPresent);
}
console.log('Air temperature, aspect, geothermal thaw, rain and surge snow removal passed');
