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

// A lap with the real suspension, engine, tyres, collisions and moving traffic.
// Only the test groups the 120 Hz steps into frames at a chosen cadence.
const route=makeCourse(),start=circuitStart(route);
const a=benchmarkRandom(),b=benchmarkRandom();
for(let i=0;i<100;i++)assert.equal(a(),b());
for(const hz of [30,60]){
  const traffic=createTraffic(route,{random:benchmarkRandom()});
  route.traffic=traffic.cars;
  const driver=makeCircuitDriver(route),car={};
  resetVehicle(car,route,start);
  assert.equal(driver.progress,0);
  assert.throws(()=>driver.input({...car,x:car.x+100}),/left the circuit/);
  const lap=makeCircuitDriver(route);
  let steps=0;
  while(lap.progress<1&&steps<120*220){
    traffic.step(1/hz,car);
    for(let i=0;i<120/hz;i++){
      const before=[car.x,car.y,car.angle,car.speed];
      const input=steps<360?{hand:true}:lap.input(car);
      assert.deepEqual([car.x,car.y,car.angle,car.speed],before);
      stepVehicle(car,input,route,1/120);
      steps++;
    }
  }
  assert.ok(traffic.cars.some(c=>c.rolled>1000));
  assert.equal(lap.progress,1);
  assert.ok(Math.hypot(car.x-start.x,car.y-start.y)<5);
  assert.ok(Math.abs(car.distance-route.length)<50);
  console.log(hz+' Hz, '+steps+' physics steps, '+Math.round(car.distance)+' m');
}
