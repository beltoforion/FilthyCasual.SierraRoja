import assert from 'node:assert/strict';
import {makeLapTimer,lapScore,makeCircuitDriver,circuitStart,benchmarkRandom} from '../src/benchmark.js';
import {makeCourse} from '../src/world.js';
import {createTraffic} from '../src/traffic.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';

for(const fps of [30,60,120]){
  const tick=makeLapTimer(),start=3217;
  const frames=fps*10;
  for(let i=0;i<frames;i++)assert.equal(tick(start+i*1000/fps,false),null);
  const result=tick(start+10000,true);
  assert.equal(result.frames,frames);
  assert.equal(result.duration,10000);
  assert.equal(result.score,Math.round(1000*fps/60));
}
const smooth=lapScore(Array(100).fill(20));
const uneven=lapScore([...Array(90).fill(18),...Array(10).fill(38)]);
assert.equal(uneven.fps,smooth.fps);
assert.equal(uneven.p95,38);
assert.ok(uneven.score<smooth.score);

// Position belongs to the displayed frame. A single stall and a sustained
// slowdown can therefore be distinguished, including the finish interval.
{
  const tick=makeLapTimer({length:316},x=>x<100?'Forest':'Desert');
  let time=0;
  tick(time,false);
  const samples=[[10,5],[90,99],[30,100],[30,166],[16,250],[18,316]];
  let result;
  for(const [ms,x] of samples)result=tick(time+=ms,x===316,x,{x,y:-x});
  assert.equal(result.sections.length,3);
  const [first,second,tail]=result.sections;
  assert.equal(first.fps,20);
  assert.equal(first.worstFrame,2);
  assert.equal(first.p95,90);
  assert.equal(first.zone,'Forest');
  assert.equal(second.firstFrame,3);
  assert.equal(second.startMs,100);
  assert.equal(second.zone,'Desert');
  assert.equal(tail.to,316);
  assert.equal(tail.frames,2);
  assert.equal(result.sections.reduce((n,s)=>n+s.frames,0),result.frames);
  assert.deepEqual(result.frameSamples.at(-1),[194,18,316,316,-316]);
}

// A lap with the real suspension, engine, tyres, collisions and moving traffic.
// Only the test groups the 120 Hz steps into frames at a chosen cadence.
const route=makeCourse(),start=circuitStart(route);
const a=benchmarkRandom(),b=benchmarkRandom();
for(let i=0;i<100;i++)assert.equal(a(),b());
let reference;
for(const cadence of [[2],[1,1,12,4,3,7,2]]){
  const traffic=createTraffic(route,{random:benchmarkRandom()});
  route.traffic=traffic.cars;
  const lap=makeCircuitDriver(route,traffic),car={};
  resetVehicle(car,route,start);
  assert.equal(lap.progress,0);
  assert.equal(lap.warmup,3);
  let steps=0,frames=0;
  while(lap.progress<1&&steps<120*220){
    const count=cadence[frames++%cadence.length];
    for(let i=0;i<count&&lap.progress<1;i++){
      const before=[car.x,car.y,car.angle,car.speed];
      const input=lap.input(car);
      assert.equal(lap.failure,null);
      assert.equal(input.hand,steps<360||lap.progress===1);
      assert.deepEqual([car.x,car.y,car.angle,car.speed],before);
      stepVehicle(car,input,route,1/120);
      steps++;
    }
  }
  assert.ok(traffic.cars.some(c=>c.rolled>1000));
  assert.equal(lap.progress,1);
  assert.equal(lap.physicsSteps,steps-360);
  assert.ok(Math.hypot(car.x-start.x,car.y-start.y)<5);
  assert.ok(Math.abs(car.distance-route.length)<50);
  const state=[steps,car.distance,...traffic.cars.map(c=>c.rolled)];
  if(reference)assert.deepEqual(state,reference);
  reference=state;
  console.log(frames+' frames, '+steps+' physics steps, '+Math.round(car.distance)+' m');
}

// An oncoming vehicle meets the car in the bend, 1.7 m from the centre line.
// Cutting inside nudges the car across the opposite lane.
{
  const p=route.at(88),car={};
  resetVehicle(car,route,start);
  route.traffic=[{x:p.x-1.7*p.nx,y:p.y-1.7*p.ny,z:route.surface(p.x,p.y),height:2.1,sin:p.ny,cos:-p.nx}];
  let ticks=0;
  const lap=makeCircuitDriver(route,{step(dt){assert.equal(dt,1/60);ticks++}});
  for(let n=0;n<120*10;n++){
    stepVehicle(car,lap.input(car),route,1/120);
    const centre=route.at(lap.progress*route.length);
    assert.ok(Math.hypot(car.x-centre.x,car.y-centre.y)<1);
  }
  assert.equal(ticks,600);
  assert.ok(lap.progress*route.length>110);
  const before=lap.progress;
  assert.ok(lap.input({...car,x:car.x+100}).hand);
  assert.match(lap.failure,/left the circuit at \d+%/);
  assert.equal(lap.progress,before);
}
