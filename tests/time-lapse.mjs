import assert from 'node:assert/strict';
import {makeTimeLapse} from '../src/time-lapse.js';

let now=0;
const clock=makeTimeLapse(()=>now);
clock.toggle();
assert.equal(clock.rate,10);
clock.set(60);
let ticks=0;
const advanced=clock.frame(.05,dt=>{assert.ok(dt>0&&dt<=.1);ticks++});
assert.equal(ticks,30);
assert.ok(Math.abs(advanced-3)<1e-8);
clock.set(60); // measure a separate interval under sustained load
for(let i=0;i<20;i++)clock.frame(.05,()=>{now+=10});
assert.ok(Math.abs(clock.actual-4)<1e-8);
clock.toggle();
assert.equal(clock.rate,1);
assert.equal(clock.frame(.02,()=>{}),.02,'no backlog when returning to normal speed');
clock.toggle();
assert.equal(clock.rate,60);
clock.set(NaN);
assert.equal(clock.rate,60);
assert.equal(clock.frame(0,()=>assert.fail()),0);

// A solver which yields must be able to finish the current work without
// accruing more accelerated time. Returning to 1x restores real time at once.
let calls=0;
assert.equal(clock.frame(.05,dt=>{calls++;return false}),.1);
assert.equal(calls,1);
assert.equal(clock.frame(.05,dt=>assert.equal(dt,0),true),0);
clock.toggle();
assert.equal(clock.frame(.016,dt=>assert.equal(dt,.016),true),.016);
