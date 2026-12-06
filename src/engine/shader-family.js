// One shader source, many specialised programs.
//
// A source marks the place for its switches with a line `//@constants`. Each
// switch named in a key is compiled in as a constant, so the GLSL compiler
// drops every branch that key never takes; the others stay ordinary uniforms.
// Uniform values are set on the family and reach each program when it is used.
const methods=['uniform1i','uniform1f','uniform2f','uniform3f','uniform4f','uniform1iv','uniform1fv','uniform2fv',
  'uniform3fv','uniform4fv','uniformMatrix3fv','uniformMatrix4fv'];

export function makeShaderFamily(gl,vertex,fragment,types){
  const programs=new Map(),values=new Map();
  let clock=0,current=null;

  function specialise(source,key){
    const lines=Object.entries(types).map(([name,type])=>
      name in key?`const ${type} ${name}=${key[name]};`:`uniform ${type} ${name};`);
    return source.replace('//@constants',lines.join('\n'));
  }
  function build(key){
    for(const name of Object.keys(key))if(!(name in types))throw Error(`Unbekannter Shader-Schalter: ${name}`);
    const id=Object.keys(types).map(name=>name in key?key[name]:'').join('|');
    let entry=programs.get(id);
    if(entry)return entry;
    const program=gl.createProgram(),shaders=[];
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,specialise(source,key));gl.compileShader(shader);
      gl.attachShader(program,shader);shaders.push(shader);
    }
    gl.linkProgram(program);
    // The link result is read at first use, so the driver may compile several programs in parallel.
    entry={program,shaders,checked:false,synced:0,locations:new Map()};
    programs.set(id,entry);
    return entry;
  }
  function check(entry){
    if(!gl.getProgramParameter(entry.program,gl.LINK_STATUS)){
      const logs=entry.shaders.map(s=>gl.getShaderParameter(s,gl.COMPILE_STATUS)?'':gl.getShaderInfoLog(s));
      throw Error(logs.join('\n')+gl.getProgramInfoLog(entry.program));
    }
    for(const shader of entry.shaders)gl.deleteShader(shader);
    entry.shaders=null;entry.checked=true;
  }
  function send(entry,name,value){
    let location=entry.locations.get(name);
    if(location===undefined){
      location=gl.getUniformLocation(entry.program,name);entry.locations.set(name,location);
    }
    if(location!==null)gl[value.method](location,...value.args);
  }

  const family={
    // Compile programs ahead of their first use.
    prepare(keys){for(const key of keys)build(key)},
    // Activate the program for this key and bring its uniforms up to date.
    use(key){
      const entry=build(key);
      if(entry===current)return;
      if(!entry.checked)check(entry);
      gl.useProgram(entry.program);current=entry;
      if(entry.synced<clock){
        for(const [name,value] of values)if(value.version>entry.synced)send(entry,name,value);
        entry.synced=clock;
      }
    },
    // Another program was activated behind the family's back.
    release(){current=null},
  };
  for(const method of methods)family[method]=(name,...args)=>{
    const value={method,args,version:++clock};
    values.set(name,value);
    if(current){send(current,name,value);current.synced=clock}
  };
  return family;
}
