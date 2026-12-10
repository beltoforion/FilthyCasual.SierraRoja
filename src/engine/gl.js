// Small WebGL 2 helpers shared by the engine modules.
//
// Programs are compiled and linked without waiting for the result, and the page
// never waits for the driver while they are made: the link status is read only when
// a program is needed (checkProgram, or the first uniform location looked up), and
// while loading settlePrograms() waits for all of them without blocking the page.
// (Any question to the driver, even COMPLETION_STATUS_KHR, waits until the driver
// has worked through every command before it, all queued compiles included.)
const waiting=new WeakMap();
const pendingOf=gl=>{let m=waiting.get(gl);if(!m)waiting.set(gl,m=new Map());return m};
// Paced compiling (off unless paceCompiles(true) is called before the programs are made):
// the programs are handed to the driver a few at a time, each when one before it is
// finished, instead of all at once. A driver that links on the thread that also shows the
// frames (ANGLE on OpenGL) shows none while it works through a queue of programs: 46 s
// without a frame were measured for the game's programs. Handed over a few at a time, the
// driver compiles them on its own threads and only the last part of each link (a few tenths
// of a second, validateProgram below) holds the frames up, one program at a time. So
// something can move on the screen while the game loads, and the page's own work no longer
// waits behind the queue. A program needed before its turn is compiled at once
// (checkProgram), as without pacing.
let paced=false;
export function paceCompiles(on){paced=!!on}
// A mark at the end of every shader source handed to the driver from now on (a comment). With
// a mark of its own a start gets none of its programs from the browser's program cache: all
// are linked anew. For measuring a start without the cache (?fresh in the game's address).
let mark='';
export function freshPrograms(text){mark=text?`\n// ${String(text).replace(/[^\w.-]/g,'')}\n`:''}
// Moves the given programs, of those still waiting in the line, to its front (in the line's
// order): what the first frame needs is compiled before the rest (render.js prepare).
export function preferPrograms(gl,programs){
  const line=lines.get(gl);
  if(!line)return;
  const first=new Set(programs);
  line.queue=[...line.queue.filter(program=>first.has(program)),...line.queue.filter(program=>!first.has(program))];
}
// How many programs are with the driver at once. The driver compiles a batch side by side on
// its own threads, so a wide batch ends much sooner than its programs one by one (in the
// player's v590 start eight large programs took one batch 15.9 s, alone each 4 to 7 s, two
// together 6.5 to 8.7 s), but while it links, the thread of the browser's GPU process that
// also shows the frames answers nothing, and Chrome ends a GPU process that is silent for
// about 15 s (its watchdog; the page then loses its context and never starts). So the width
// is learned from the clock, by the length of the programs' sources (line.budget, characters):
// the first program goes alone; after a batch the next may take one program more of that
// batch's mean length if even a driver without any parallel gain would stay within batchLimit
// with it (the batch's seconds times (width+1)/width), and one less after a batch that came
// close (over 85 %); otherwise it keeps the width. A slow driver or a busy machine keeps narrow
// batches, a driver with a real parallel gain gets wide ones, and one without tries two at a
// time and goes back.
// A program more than four times as long as those of the batch before goes alone: the budget
// learned on small programs says nothing about large ones. The renderer queues its programs
// in the order prepare is given them, so like follows like.
export const batchLimit=12;
const paceMost=8;
const lines=new WeakMap();
// Hands a program's sources to the driver; a fence behind the link tells when it has come that far.
// Every program's account for the start report (linkPrograms): its name, the length of its
// sources, its batch, the seconds from hand-over to the driver until it was ready, and both
// moments (ms since the page began, the clock of the report's steps), so overlaps show.
const accounts=new WeakMap(),names=new WeakMap(),outputs=new WeakMap();
const accountOf=gl=>{let list=accounts.get(gl);if(!list)accounts.set(gl,list=[]);return list};
function begin(gl,program,record){
  record.handed=performance.now();
  record.account=[record.name||'?',record.size,lines.get(gl)?.batches.length??-1,null,Math.round(record.handed),null];
  accountOf(gl).push(record.account);
  for(const [type,source] of [[gl.VERTEX_SHADER,record.vertex],[gl.FRAGMENT_SHADER,record.fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source+mark);gl.compileShader(shader);
    gl.attachShader(program,shader);record.shaders.push(shader);
  }
  gl.linkProgram(program);
  record.begun=true;record.vertex=record.fragment=null;
  record.linked=gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE,0)??null;
}
// The line of programs waiting for their turn, in batches (see batchLimit). A batch is handed
// to the driver, which compiles it on its own threads; when all of it is linked (the
// fences pass) and complete (KHR_parallel_shader_compile), its programs are made ready
// for use one after the other (validateProgram, see settlePrograms): that part holds the
// frames up, and is shortest while the driver compiles nothing else. Then the next batch.
function advance(gl){
  const line=lines.get(gl),pending=pendingOf(gl);
  line.timer=0;
  const passed=sync=>!sync||gl.getSyncParameter(sync,gl.SYNC_STATUS)===gl.SIGNALED;
  const wait=()=>{line.timer=setTimeout(advance,4,gl)};
  // A program compiled out of turn meanwhile (checkProgram) has left the list of the pending.
  const flying=line.flying.filter(program=>pending.has(program));
  for(const program of flying){
    const record=pending.get(program);
    if(!passed(record.linked))return wait();
    // One question to the driver per turn: it answers when it has worked through its queue.
    if(!record.complete){
      if(line.parallel&&!gl.getProgramParameter(program,line.parallel.COMPLETION_STATUS_KHR))return wait();
      record.complete=true;
    }
  }
  for(const program of flying){
    const record=pending.get(program);
    if(record.settled)continue;
    if(!record.validated){
      gl.validateProgram(program);
      record.validated=gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE,0)??true;
      gl.flush();
      if(record.validated!==true)return wait();
    }
    if(record.validated!==true){
      if(!passed(record.validated))return wait();
      gl.deleteSync(record.validated);record.validated=true;
    }
    record.settled=true;ready(record.account,record.handed);
    // Its first draw, if asked for (whenReady), in a turn of its own.
    if(record.onReady){const run=record.onReady;record.onReady=null;setTimeout(run,0)}
    // The next one in the next turn: a frame can be shown in between.
    if(flying.some(other=>!pending.get(other).settled))return wait();
  }
  if(line.flying.length){
    const seconds=(performance.now()-line.began)/1000,size=line.flying.reduce((sum,program)=>sum+(pending.get(program)?.size??0),0);
    line.batches.push([line.flying.length,Math.round(seconds*100)/100,line.flying.map(program=>pending.get(program)?.name||'?')]);
    line.mean=size/line.flying.length;
    const width=line.flying.length;
    line.budget=seconds*(width+1)/width<=batchLimit?Math.max(line.budget,size)+line.mean
      :seconds>.85*batchLimit?Math.max(line.mean,size-line.mean):Math.max(line.budget,size);
  }
  line.done+=line.flying.length;line.flying.length=0;
  line.began=performance.now();
  let taken=0;
  while(line.flying.length<paceMost&&line.queue.length){
    const program=line.queue[0],record=pending.get(program);
    if(!record||record.begun){line.queue.shift();line.done++;continue}
    if(line.flying.length&&(taken+record.size>line.budget||record.size>4*line.mean))break;
    line.queue.shift();taken+=record.size;
    begin(gl,program,record);line.flying.push(program);
  }
  if(line.flying.length){gl.flush();wait()}
}
// The batches handed to the driver so far, each [programs, seconds until all were ready, their names].
export function linkBatches(gl){return lines.get(gl)?.batches.map(([count,seconds,names])=>[count,seconds,[...names]])??[]}
// Starts the compile and link of a program; its status is read later.
// name (optional): how the program is listed in the line's batches (linkBatches, the start report).
export function compileProgram(gl,vertex,fragment,name=''){
  const program=gl.createProgram(),record={vertex,fragment,size:vertex.length+fragment.length,shaders:[],linked:null,begun:false,name};
  names.set(program,name);
  const declared=[...fragment.matchAll(/(?:layout\s*\(\s*location\s*=\s*(\d+)\s*\)\s*)?\bout\s+(?:highp\s+|mediump\s+|lowp\s+)?([iu]?)vec4\s+\w+/g)];
  outputs.set(program,declared.length?declared.map(([,at,kind],i)=>[at!=null?+at:i,kind==='u'?'uint':kind==='i'?'int':'float']):[[0,'float']]);
  pendingOf(gl).set(program,record);
  if(!paced){begin(gl,program,record);return program}
  let line=lines.get(gl);
  if(!line)lines.set(gl,line={queue:[],flying:[],timer:0,done:0,total:0,budget:0,mean:0,began:0,batches:[],parallel:gl.getExtension?.('KHR_parallel_shader_compile')});
  line.queue.push(program);line.total++;
  if(!line.timer)line.timer=setTimeout(advance,0,gl);
  return program;
}
// Throws with the logs if the program failed; waits for the driver if it is still at work.
export function checkProgram(gl,program){
  const pending=waiting.get(gl),record=pending?.get(program);
  if(!record)return program;
  if(!record.begun)begin(gl,program,record);
  pending.delete(program);
  // (Out of turn, or not paced: ready once its status is known, which waits for the driver.)
  const account=record.account;
  if(record.validated&&record.validated!==true)gl.deleteSync(record.validated);
  if(record.linked)gl.deleteSync(record.linked);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    const logs=record.shaders.map(s=>gl.getShaderParameter(s,gl.COMPILE_STATUS)?'':gl.getShaderInfoLog(s));
    throw Error(logs.join('\n')+gl.getProgramInfoLog(program));
  }
  for(const shader of record.shaders)gl.deleteShader(shader);
  if(account&&account[3]==null)ready(account,record.handed);
  // Made ready out of turn: a first draw asked for (whenReady) still runs.
  if(record.onReady){const run=record.onReady;record.onReady=null;setTimeout(run,0)}
  return program;
}
const ready=(account,handed)=>{const now=performance.now();account[3]=Math.round(now-handed)/1000;account[5]=Math.round(now)};
// The programs made so far, each [name, length of its sources, its batch in linkBatches (-1:
// not paced), seconds from hand-over until ready (null: not yet), handed over at, ready at (ms
// since the page began)].
export function linkPrograms(gl){return accountOf(gl).map(a=>[...a])}
// The name a program was made with (compileProgram), and its fragment outputs [[location,
// 'float'|'int'|'uint']] (from the source).
export function programName(program){return names.get(program)??''}
export function programOutputs(program){return outputs.get(program)??[[0,'float']]}
// fn runs once the program is ready in its turn of the paced line, or at once (in a turn of its
// own) without pacing or when it is ready already.
export function whenReady(gl,program,fn){
  const record=waiting.get(gl)?.get(program);
  if(!record||!lines.get(gl)||record.settled){setTimeout(fn,0);return}
  record.onReady=fn;
}
// Waits until every program started on gl so far is linked, and checks each, in short
// turns of the event loop, so that the page never waits for the driver. Any question to
// the driver (COMPLETION_STATUS_KHR included) waits until it has worked through every
// command before it, queued compiles and uploads too; the status of a fence is answered
// at once. So the driver is only asked once a fence shows that it has caught up:
//   1. the fences behind the links, then one behind everything queued, show how far the
//      driver has come;
//   2. with KHR_parallel_shader_compile, COMPLETION_STATUS_KHR tells which links are
//      complete (without the extension, all count as complete);
//   3. validateProgram makes the driver finish those links: some drivers (ANGLE on
//      OpenGL) do the last part of a link only when a program is first used or asked
//      about. Once the fence behind each has passed, LINK_STATUS is read without waiting.
// progress(share) reports from 0 to 1. only: wait for these programs alone (render.js prepare).
export async function settlePrograms(gl,progress=null,only=null){
  const pending=pendingOf(gl),parallel=gl.getExtension?.('KHR_parallel_shader_compile');
  // only: the programs waited for (any iterable); the others go on compiling meanwhile.
  const wanted=only?new Set(only):null,mine=program=>!wanted||wanted.has(program);
  // Paced programs: the line is waited for, then each is checked (its status is known by then).
  const line=lines.get(gl);
  if(line){
    // With only, the wanted programs still in the line: waiting, or with the driver and not yet ready.
    const inLine=program=>line.queue.includes(program)||line.flying.includes(program)&&!pending.get(program)?.settled;
    for(;;){
      const left=wanted?[...wanted].filter(inLine).length:line.flying.length+line.queue.length;
      if(!left)break;
      progress?.(Math.min(1,wanted?1-left/wanted.size:line.done/Math.max(1,line.total)));
      await new Promise(resolve=>setTimeout(resolve,8));
    }
    for(const [program,record] of [...pending])if(record.settled&&mine(program))checkProgram(gl,program);
  }
  // Programs still waiting in the line (not wanted) are left to it.
  const ours=()=>[...pending].filter(([program,record])=>record.begun&&mine(program)).map(([program])=>program);
  const total=ours().length;
  if(!total){progress?.(1);return}
  const passed=sync=>!sync||gl.getSyncParameter(sync,gl.SYNC_STATUS)===gl.SIGNALED;
  const turn=()=>new Promise(resolve=>setTimeout(resolve,4));
  // Waits for the fences in order; share(i) gives the progress while fence i is open.
  async function through(fences,share){
    for(let i=0;i<fences.length;){
      if(!passed(fences[i])){progress?.(share(i));await turn();continue}
      i++;
    }
  }
  const caughtUp=async share=>{
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();await through([fence],share);gl.deleteSync(fence);
  };
  let left=ours(),finished=0;
  await through(left.map(program=>pending.get(program).linked),i=>.4*i/total);
  while(left.length){
    await caughtUp(()=>.4+.6*finished/total);
    const ready=left.filter(program=>!parallel||gl.getProgramParameter(program,parallel.COMPLETION_STATUS_KHR));
    const fences=ready.map(program=>{gl.validateProgram(program);return gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)});
    gl.flush();
    await through(fences,i=>.4+.6*(finished+i)/total);
    for(const fence of fences)gl.deleteSync(fence);
    for(const program of ready)if(pending.has(program))checkProgram(gl,program);
    finished+=ready.length;progress?.(Math.min(1,.4+.6*finished/total));
    left=left.filter(program=>pending.has(program));
    if(left.length)await turn();
  }
}
// Makes a program current, first making sure it is linked (checkProgram): a program made on
// its first use (the passes' own) may still wait in the paced line, and a program that is not
// linked yet is not valid for useProgram (WebGL logs an error and draws nothing).
export function useProgram(gl,program){checkProgram(gl,program);gl.useProgram(program)}
// The locations of a program's uniforms by name. They are looked up at the first
// access, so that a program still being linked is not waited for before it is needed.
export function uniformLocations(gl,program,names){
  const list=names.split(' '),at={};
  const resolve=()=>{
    checkProgram(gl,program);
    for(const name of list)Object.defineProperty(at,name,{value:gl.getUniformLocation(program,name),enumerable:true,writable:true});
  };
  for(const name of list)Object.defineProperty(at,name,{configurable:true,enumerable:true,get(){resolve();return at[name]}});
  return at;
}
export function targetTexture(gl,format,width,height){
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texStorage2D(gl.TEXTURE_2D,1,format,width,height);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  return texture;
}
export function framebuffer(gl,colors,depth){
  const fbo=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  const attachments=colors.map((texture,i)=>{
    const attachment=gl.COLOR_ATTACHMENT0+i;
    gl.framebufferTexture2D(gl.FRAMEBUFFER,attachment,gl.TEXTURE_2D,texture,0);
    return attachment;
  });
  gl.drawBuffers(attachments);
  if(depth)gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Could not initialize the graphics framebuffer.');
  return fbo;
}
