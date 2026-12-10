// The paced line learns how many programs the driver may link at once (engine/gl.js): on a
// simulated clock, a driver that compiles a batch side by side gets wide batches, one that
// compiles one after the other stays at one or two; no batch comes near the GPU watchdog
// (about 15 s), whatever the driver.
import assert from 'node:assert/strict';
import {fakeGl} from './fake-gl.mjs';
let now=0;
globalThis.performance={now:()=>now};
const realTimeout=globalThis.setTimeout;
// Every turn of the event loop is 200 ms of the simulated clock.
globalThis.setTimeout=(fn,ms,...args)=>realTimeout(()=>{now+=200;fn(...args)},0);
const {paceCompiles,compileProgram,settlePrograms,linkBatches,batchLimit}=await import('../src/engine/gl.js');
assert.ok(batchLimit<15,'unter dem Watchdog');
// A driver: a batch of programs (handed over in one turn) is ready after duration(sizes) seconds.
function driver(duration){
  let batch=null;
  const gl=fakeGl({extensions:new Set(['KHR_parallel_shader_compile'])});
  const fake=new Proxy(gl,{get(t,name){
    if(name==='linkProgram')return program=>{if(!batch||batch.at!==now)batch={at:now,sizes:[],end:null};batch.sizes.push(program.size);program.batch=batch;t.calls.push(['linkProgram'])};
    if(name==='getProgramParameter')return (program,p)=>{const b=program.batch;if(!b)return true;b.end??=b.at+1000*duration(b.sizes);return now>=b.end};
    if(name==='fenceSync')return ()=>({});
    if(name==='getSyncParameter')return ()=>'SIGNALED';
    return t[name];
  }});
  return fake;
}
// The game's order: some small screen programs, then large splat programs (300 KB each, 5 s alone).
const k=5/300000;
const sizes=[...Array(10).fill(0).map((_,i)=>2000+1000*i),...Array(22).fill(300000)];
async function run(duration){
  paceCompiles(true);
  const gl=driver(duration);
  for(const size of sizes){const program=compileProgram(gl,'v'.repeat(size-10),'f'.repeat(10),'p'+size);program.size=size}
  await settlePrograms(gl);
  paceCompiles(false);
  return linkBatches(gl);
}
const sum=s=>s.reduce((a,b)=>a+b,0);
const parallel=await run(s=>k*(Math.max(...s)+.15*(sum(s)-Math.max(...s))));
const serial=await run(s=>k*sum(s));
const big=batches=>batches.filter(([,,names])=>names.every(n=>n==='p300000'));
assert.ok(parallel.every(([,seconds])=>seconds<=batchLimit+.5)&&serial.every(([,seconds])=>seconds<=batchLimit+.5),'keine Ladung über der Grenze');
assert.ok(Math.max(...big(parallel).map(([count])=>count))>=3,'mit Parallelgewinn breite Ladungen: '+JSON.stringify(big(parallel).map(b=>b[0])));
assert.ok(Math.max(...big(serial).map(([count])=>count))<=2,'ohne bleibt es bei eins oder zwei: '+JSON.stringify(big(serial).map(b=>b[0])));
assert.ok(big(parallel).length<big(serial).length,'mit Parallelgewinn weniger Ladungen');
assert.equal(sum(parallel.map(b=>b[0])),sizes.length);assert.equal(sum(serial.map(b=>b[0])),sizes.length);
globalThis.setTimeout=realTimeout;
console.log('link-pacing ok:',JSON.stringify(big(parallel).map(b=>b[0])),JSON.stringify(big(serial).map(b=>b[0])));
