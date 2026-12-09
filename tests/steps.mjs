import assert from 'node:assert/strict';
import {runSteps,finishSteps,due,dueMs,sliceBudget,nextTask,gpuDone} from '../src/engine/steps.js';

// Work in steps (src/engine/steps.js): the same result run through at once or in slices,
// pauses decided by the clock alone, labels for the loading bar, conditions to wait for.
const busy=ms=>{const end=performance.now()+ms;while(performance.now()<end);};

// A piece of work with labels, a nested generator (yield*) and a result.
function* inner(log){for(let i=0;i<5;i++){if(due())yield;log.push(i);busy(1)}return 'inner'}
function* work(log){
  yield 'first';
  log.push(yield* inner(log));
  yield 'second';
  for(let i=0;i<40;i++){if(due())yield;busy(1);log.push('b'+i)}
  return log.length;
}

{ // finishSteps and runSteps do the same work in the same order and return the same.
  const a=[],b=[];
  const sync=finishSteps(work(a));
  const pauses=[],labels=[];
  const async=await runSteps(work(b),{budget:8,label:t=>labels.push(t),pause:async()=>{pauses.push(performance.now())}});
  assert.equal(sync,async);
  assert.deepEqual(a,b);
  assert.deepEqual(labels,['first','second']);
  // About 45 ms of work in slices of 8 ms: it paused in between, but not at every yield.
  assert.ok(pauses.length>=3&&pauses.length<=12,`Pausen: ${pauses.length}`);
}

{ // The slices are cut by the clock: none runs much longer than the budget.
  const slices=[];let since=performance.now();
  await runSteps(work([]),{budget:6,pause:async()=>{const now=performance.now();slices.push(now-since);since=now}});
  assert.ok(Math.max(...slices)<6+dueMs+3,`längster Abschnitt ${Math.max(...slices).toFixed(1)} ms`);
}

{ // due() says yes at most once per dueMs, and reads the clock seldom for tiny rounds.
  let yes=0;const start=performance.now();
  for(let i=0;i<2e6;i++)if(due())yes++;
  const took=performance.now()-start;
  assert.ok(yes<=took/dueMs+2,`${yes} Mal in ${took.toFixed(0)} ms`);
  // For long rounds it answers at once: ten rounds of 3 ms give a yes nearly every round.
  yes=0;for(let i=0;i<10;i++){busy(3);if(due())yes++}
  assert.ok(yes>=8,`lange Runden: ${yes} von 10`);
}

{ // A condition: runSteps waits (the page free) until it holds, finishSteps goes on and drops it.
  let checks=0,dropped=0;
  const until={until:()=>++checks>=3,drop:()=>dropped++};
  function* waiting(){yield until;return 'weiter'}
  let waits=0;
  assert.equal(await runSteps(waiting(),{wait:async()=>{waits++}}),'weiter');
  assert.equal(checks,3);assert.equal(waits,2);
  assert.equal(finishSteps(waiting()),'weiter');
  assert.equal(dropped,1);
}

{ // gpuDone: a fence the driver signals; without fences it holds at once.
  const fences=[];
  const gl={SYNC_GPU_COMMANDS_COMPLETE:1,SYNC_STATUS:2,SIGNALED:3,
    fenceSync(){const f={state:4,deleted:false};fences.push(f);return f},flush(){},
    getSyncParameter:f=>f.state,deleteSync(f){f.deleted=true}};
  const c=gpuDone(gl);
  assert.equal(c.until(),false);
  fences[0].state=3;
  assert.equal(c.until(),true);assert.equal(fences[0].deleted,true);
  assert.equal(gpuDone({}).until(),true);
}

{ // The default pause ends the task and goes on at once.
  const t=performance.now();for(let i=0;i<50;i++)await nextTask();
  assert.ok(performance.now()-t<100);
}

assert.ok(sliceBudget>=20&&sliceBudget<=50);
console.log('steps ok');
