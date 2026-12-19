// One shader source, many specialised programs.
//
// A source marks the place for its switches with a line `//@constants`. Each
// switch named in a key is compiled in as a constant, so the GLSL compiler
// drops every branch that key never takes; the others stay ordinary uniforms.
// A switch given a list of values (an int switch, as {batchKind:[3,8]}) stays a uniform too,
// but one program serves all of them: every comparison of the switch with a number in the
// source whose result is the same for all of them (narrow) becomes that result, so the
// compiler still drops every branch none of them takes.
// Uniform values are set on the family and reach each program when it is used.
import {compileProgram,checkProgram} from './gl.js';

const compare={'==':(a,b)=>a===b,'!=':(a,b)=>a!==b,'<':(a,b)=>a<b,'>':(a,b)=>a>b,'<=':(a,b)=>a<=b,'>=':(a,b)=>a>=b};
// The comparisons `name op number` (nothing else may bind to either side, which the look-behind
// and look-ahead ensure) whose result is the same for every value of the list are replaced by it.
export function narrow(source,name,values){
  return source.replace(new RegExp(`(?<![\\w.])${name}\\s*(==|!=|<=|>=|<|>)\\s*(-?\\d+)(?![\\w.])`,'g'),(all,op,number)=>{
    const results=values.map(value=>compare[op](value,Number(number)));
    return results.every(Boolean)?'true':results.some(Boolean)?all:'false';
  });
}

const methods=['uniform1i','uniform1f','uniform2f','uniform3f','uniform4f','uniform1iv','uniform1fv','uniform2fv',
  'uniform3fv','uniform4fv','uniformMatrix3fv','uniformMatrix4fv'];

export function makeShaderFamily(gl,vertex,fragment,types){
  const programs=new Map(),values=new Map();
  let clock=0,current=null;

  function specialise(source,key){
    if(typeof source==='function')source=source(key);
    const lines=Object.entries(types).map(([name,type])=>
      name in key&&!Array.isArray(key[name])?`const ${type} ${name}=${key[name]};`:`uniform ${type} ${name};`);
    source=source.replace('//@constants',lines.join('\n'));
    for(const name in key)if(Array.isArray(key[name]))source=narrow(source,name,key[name]);
    return source;
  }
  // A short name for the start report: the switches set to one value or narrowed
  // ("pass=2 batchKind=9 gaussOnly=true").
  const nameOf=key=>Object.keys(types).filter(name=>name in key&&key[name]!==false).map(name=>`${name}=${key[name]}`).join(' ');
  function build(key){
    for(const name of Object.keys(key))if(!(name in types))throw Error(`Unbekannter Shader-Schalter: ${name}`);
    // A switch whose value is undefined or null is not set: a uniform, as if it were missing
    // (never the text "undefined" in the GLSL).
    if(Object.values(key).some(value=>value==null))key=Object.fromEntries(Object.entries(key).filter(([,value])=>value!=null));
    const id=Object.keys(types).map(name=>name in key?key[name]:'').join('|');
    let entry=programs.get(id);
    if(entry)return entry;
    // The link result is read at first use (or by settlePrograms in gl.js), so the
    // driver may compile several programs in parallel.
    entry={program:compileProgram(gl,specialise(vertex,key),specialise(fragment,key),nameOf(key)),checked:false,synced:0,locations:new Map()};
    programs.set(id,entry);
    return entry;
  }
  function check(entry){
    checkProgram(gl,entry.program);entry.checked=true;
  }
  function send(entry,name,value){
    let location=entry.locations.get(name);
    if(location===undefined){
      location=gl.getUniformLocation(entry.program,name);entry.locations.set(name,location);
    }
    if(location===null)return;
    // Fixed argument slots keep the per-draw path free of allocations.
    switch(value.count){
      case 1:gl[value.method](location,value.a);break;
      case 2:gl[value.method](location,value.a,value.b);break;
      case 3:gl[value.method](location,value.a,value.b,value.c);break;
      default:gl[value.method](location,value.a,value.b,value.c,value.d);
    }
  }

  const family={
    // Compile programs ahead of their first use.
    prepare(keys){for(const key of keys)build(key)},
    // A handle for use(): look a key up once, not per draw call.
    variant(key){return build(key)},
    // While collecting (a frame rehearsed during loading to learn its programs), use()
    // only starts the compile of a program and returns false: nothing is drawn or waited for.
    // The programs so used are added to collected (a Set), if one is given.
    collect:false,collected:null,
    // Activate the program for this key or handle and bring its uniforms up to date.
    // Returns false when nothing may be drawn (collecting).
    use(key){
      const entry=key.locations?key:build(key);
      if(family.collect){family.collected?.add(entry.program);return false}
      if(entry===current)return true;
      if(!entry.checked)check(entry);
      gl.useProgram(entry.program);current=entry;
      if(entry.synced<clock){
        for(const [name,value] of values)if(value.version>entry.synced)send(entry,name,value);
        entry.synced=clock;
      }
      return true;
    },
    // Another program was activated behind the family's back.
    release(){current=null},
    // A program's uniforms were changed behind the family's back (renderer.js prime): it sends
    // all its values again at the program's next use. Returns whether the program was used before.
    resend(program){
      for(const entry of programs.values())if(entry.program===program){const used=entry.synced>0;entry.synced=0;if(current===entry)current=null;return used}
      return false;
    },
  };
  // A value equal to the last one set changes nothing: every program that took the last one
  // still has it, the others take it at their next use. Arrays (up to 16 numbers, so vectors
  // and matrices) are compared with a copy, as callers may refill the same array.
  const same=(value,method,count,a,b,c,d)=>{
    if(value.method!==method||value.count!==count)return false;
    const list=method.endsWith('v')?(method.startsWith('uniformMatrix')?b:a):null;
    if(!list)return value.a===a&&value.b===b&&value.c===c&&value.d===d;
    const copy=value.copy;
    if(!copy||copy.length!==list.length||count!==(list===b?2:1)||(list===b&&value.a!==a))return false;
    for(let i=0;i<copy.length;i++)if(copy[i]!==list[i])return false;
    return true;
  };
  const keep=(value,method,a,b)=>{
    const list=method.endsWith('v')?(method.startsWith('uniformMatrix')?b:a):null;
    if(!list||!(list.length<=16)){value.copy=null;return}
    if(!value.copy||value.copy.length!==list.length)value.copy=new Float64Array(list.length);
    value.copy.set(list);
  };
  for(const method of methods)family[method]=function(name,a,b,c,d){
    let value=values.get(name);
    const count=arguments.length-1;
    if(!value)values.set(name,value={});
    else if(same(value,method,count,a,b,c,d))return;
    value.method=method;value.count=count;value.a=a;value.b=b;value.c=c;value.d=d;
    keep(value,method,a,b);
    value.version=++clock;
    if(current){send(current,name,value);current.synced=clock}
  };
  return family;
}
