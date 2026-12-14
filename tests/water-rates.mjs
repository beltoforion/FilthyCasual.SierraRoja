import assert from 'node:assert/strict';
import {makeWaterCycle} from '../src/water-cycle.js';
import {makeTsunamiFlow} from '../src/tsunami-flow.js';
import {makeTimeLapse} from '../src/time-lapse.js';

const day=86400,grid={nx:1,ny:1,x0:0,y0:0,dx:16};
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' vs '+expected);
function column(p,initial=10,waterline=0,marine=false){
  const flow=makeTsunamiFlow({grid,ground:()=>0,initialDepth:[initial]});
  const cycle=makeWaterCycle(flow,{reserve:Float64Array.of(waterline),marine:Uint8Array.of(marine),permeability:[p]});
  function run(seconds,weather={clear:true}){
    for(let i=0;i<seconds;i++){cycle.weather(1,weather);cycle.runoff()}
    const b=cycle.budget;
    near(flow.depth[0]+cycle.soil[0]+cycle.snow[0]+cycle.air.vapour[0]+cycle.air.cloud[0]
      +b.groundwater+b.ocean,initial+b.precipitation);
  }
  return {flow,cycle,run};
}

// Even at ten metres, losses below a single-precision step accumulate.
for(const [weather,mm] of [[{clear:true},5.2],[{clear:true,night:true},2.08]]){
  const {flow,run}=column(0,10,10);
  run(day,weather);
  near(flow.depth[0],10-mm/1000);
}
{
  const {cycle,run}=column(0,10,10,true);
  run(day);
  near(cycle.air.vapour[0],.0052);
  near(cycle.budget.ocean,-.0052);
}
{
  const {flow,run}=column(.64);
  run(3600);
  near(10-flow.depth[0],(.64*24+5.2/24)/1000);
  run(3*3600);
  const saturated=flow.depth[0];
  run(day);
  near(saturated-flow.depth[0],(34*.64**2+5.2)/1000);
}
{
  const {cycle,run}=column(0,0);
  run(3600,{storm:true});
  near(cycle.budget.precipitation,.036);
}
{
  const fast=column(.64),normal=column(.64),clock=makeTimeLapse(()=>0);
  clock.set(60);
  let elapsed=0;
  for(let i=0;i<600;i++)clock.frame(.1,dt=>{
    elapsed+=dt;
    if(elapsed>=1-1e-8){elapsed-=1;fast.run(1)}
  });
  normal.run(3600);
  assert.equal(fast.flow.depth[0],normal.flow.depth[0]);
}
console.log('Daily evaporation, dry and saturated soils, marine exchange, rainfall and 60× playback verified.');
