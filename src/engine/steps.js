// Long work on the page in short slices, so that the page keeps drawing and answering
// while it runs (the start-up of a game above all).
//
// A piece of work is a generator. It yields wherever it may pause: a string when a new
// part of the work begins (the loading bar shows it), nothing at any other point. A
// generator that calls another passes its pauses on (yield*). Every loop of the work
// begins with the checkpoint `if(due())yield;`: due() asks the clock (cheaply, see there),
// so a loop of a million short rounds yields as seldom as one of ten long ones. Whether the
// work pauses at a yield is decided by the clock alone, here, never by the generator:
// runSteps lets the browser draw and handle input as soon as a slice of work has run for
// `budget` milliseconds; finishSteps runs the same work through at once (tests, node, the
// benchmark page). So no piece of work decides how long it holds the page, and the work,
// the order of its random numbers included, is the same either way.

// Milliseconds of work in one slice.
export const sliceBudget=30;

// Whether a loop's checkpoint should yield: once at least `dueMs` milliseconds have passed
// since the last time it said so. It reads the clock every `stride` calls, and fits the
// stride to how fast the calls come (a clock reading per quarter millisecond or so, at most
// every 64 calls): a cheap call for loops with tiny rounds, the clock at every call for
// loops with long ones.
export const dueMs=2;
let stride=1,left=1,lastRead=0,lastDue=0;
export function due(){
  if(--left>0)return false;
  const now=performance.now(),each=(now-lastRead)/stride;
  stride=each>0?Math.max(1,Math.min(64,Math.floor(.25/each))):64;
  left=stride;lastRead=now;
  if(now-lastDue<dueMs)return false;
  lastDue=now;
  return true;
}

// A step may also yield a condition, {until: () => boolean, drop?: () => void}: runSteps goes
// on with the work only once it holds (asking again every few milliseconds, the page free
// meanwhile), finishSteps goes on at once and drops it. For work that would otherwise wait
// inside a call for the graphics driver (gpuDone).

// Runs steps through at once; returns what the generator returns.
export function finishSteps(steps){
  for(;;){const r=steps.next();if(r.done)return r.value;r.value?.drop?.()}
}

// Runs steps in slices of about `budget` ms; label(text) for every part that begins.
// Between two slices the task ends (pause): the browser handles input and draws a frame
// when one is due, and the work goes on at once after that, without waiting for a frame,
// which may not come for seconds while the graphics driver links a shader program.
// A condition (above) is asked again every `wait` ms. Resolves with what the generator returns.
export async function runSteps(steps,{budget=sliceBudget,label=null,pause=nextTask,wait=pauseFor(4)}={}){
  let since=performance.now();
  for(;;){
    const r=steps.next();
    if(r.done)return r.value;
    if(typeof r.value==='string')label?.(r.value);
    else if(r.value?.until)while(!r.value.until()){await wait();since=performance.now()}
    if(performance.now()-since>=budget){await pause();since=performance.now()}
  }
}

// The next task: everything the browser has queued meanwhile comes first, drawing included.
// (A message, not a timer: timers that follow one another are held back to 4 ms.)
export function nextTask(){
  return new Promise(resolve=>{
    const channel=new MessageChannel();
    channel.port1.onmessage=()=>{channel.port1.close();resolve()};
    channel.port2.postMessage(0);
  });
}

// A pause of `ms` milliseconds, as a function for runSteps.
export function pauseFor(ms){return ()=>new Promise(resolve=>setTimeout(resolve,ms))}

// A condition (above): whether the graphics driver has carried out every command given so
// far. The browser hands large data (an upload) to the driver through a buffer of limited
// size; while the driver is busy (it links a shader program for seconds) a call that finds
// the buffer full holds the page until there is room. Waiting for this instead keeps the
// page free. Without fences (a stand-in for WebGL) it holds at once.
export function gpuDone(gl){
  const fence=gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(!fence)return {until:()=>true};
  gl.flush();
  let done=false;
  const drop=()=>{if(!done){done=true;gl.deleteSync(fence)}};
  return {drop,until(){
    if(!done&&gl.getSyncParameter(fence,gl.SYNC_STATUS)===gl.SIGNALED)drop();
    return done;
  }};
}

// The next turn after a frame has been drawn: a task queued from the frame's callback runs
// once the frame is painted. At most 50 ms when no frame comes.
export function nextFrame(){
  return new Promise(resolve=>{
    let done=false;
    const go=()=>{if(!done){done=true;resolve()}};
    const timer=setTimeout(go,50);
    if(globalThis.requestAnimationFrame)requestAnimationFrame(()=>{clearTimeout(timer);setTimeout(go,0)});
  });
}
