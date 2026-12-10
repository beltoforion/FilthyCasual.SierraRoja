// A recording stand-in for WebGL2: every call is logged as [name, ...args].
// Constants resolve to their own name, objects to small tagged records.
export function fakeGl(overrides={}){
  const calls=[];
  let ids=0;
  const target={calls,extensions:new Set(['EXT_color_buffer_float']),maxTextureSize:16384,...overrides};
  return new Proxy(target,{get(t,name){
    if(name in t)return t[name];
    if(typeof name!=='string')return undefined;
    if(/^[A-Z0-9_]+$/.test(name))return name;
    return (...args)=>{
      calls.push([name,...args]);
      if(name==='getExtension')return t.extensions.has(args[0])?{TIME_ELAPSED_EXT:'TIME_ELAPSED_EXT',GPU_DISJOINT_EXT:'GPU_DISJOINT_EXT'}:null;
      if(name==='getParameter')return args[0]==='MAX_TEXTURE_SIZE'?t.maxTextureSize:args[0]==='VIEWPORT'?[0,0,1,1]
        :args[0]==='COLOR_WRITEMASK'?[true,true,true,true]:args[0]==='MAX_COMBINED_TEXTURE_IMAGE_UNITS'?32:args[0]==='FRAMEBUFFER_BINDING'?null:0;
      if(name==='checkFramebufferStatus')return 'FRAMEBUFFER_COMPLETE';
      if(name.startsWith('create'))return {kind:name.slice(6),id:++ids};
      if(name==='getShaderParameter'||name==='getProgramParameter')return true;
      if(name==='getUniformLocation')return args[1];
      return undefined;
    };
  }});
}
