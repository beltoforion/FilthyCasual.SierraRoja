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
// Starts the compile and link of a program; its status is read later. A fence behind
// the link tells settlePrograms when the driver has come that far.
export function compileProgram(gl,vertex,fragment){
  const program=gl.createProgram(),shaders=[];
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    gl.attachShader(program,shader);shaders.push(shader);
  }
  gl.linkProgram(program);
  pendingOf(gl).set(program,{shaders,linked:gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE,0)??null});
  return program;
}
// Throws with the logs if the program failed; waits for the driver if it is still at work.
export function checkProgram(gl,program){
  const pending=waiting.get(gl),record=pending?.get(program);
  if(!record)return program;
  pending.delete(program);
  if(record.linked)gl.deleteSync(record.linked);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    const logs=record.shaders.map(s=>gl.getShaderParameter(s,gl.COMPILE_STATUS)?'':gl.getShaderInfoLog(s));
    throw Error(logs.join('\n')+gl.getProgramInfoLog(program));
  }
  for(const shader of record.shaders)gl.deleteShader(shader);
  return program;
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
// progress(share) reports from 0 to 1.
export async function settlePrograms(gl,progress=null){
  const pending=pendingOf(gl),parallel=gl.getExtension?.('KHR_parallel_shader_compile');
  const total=pending.size;
  if(!total)return;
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
  let left=[...pending.keys()],finished=0;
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
