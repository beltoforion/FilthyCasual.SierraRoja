import assert from 'node:assert/strict';
import {makeShaderFamily,narrow} from '../src/engine/shader-family.js';

// A minimal stand-in for WebGL2 that records what a shader family does.
function fakeGl(){
  const calls=[],programs=[];
  const gl={VERTEX_SHADER:1,FRAGMENT_SHADER:2,COMPILE_STATUS:3,LINK_STATUS:4,calls,programs,current:null,
    createProgram(){const p={id:programs.length,sources:[]};programs.push(p);return p},
    createShader:type=>({type}),
    shaderSource(shader,source){shader.source=source},
    compileShader(){},attachShader(p,shader){p.sources.push(shader.source)},deleteShader(){},linkProgram(){},
    getShaderParameter:()=>true,getProgramParameter:()=>true,getShaderInfoLog:()=>'',getProgramInfoLog:()=>'',
    getUniformLocation:(p,name)=>p.sources[0].includes(`uniform int ${name};`)||name==='eye'?`${p.id}:${name}`:null,
    useProgram(p){gl.current=p;calls.push(['use',p.id])},
    uniform1i(location,value){calls.push(['1i',location,value])},
    uniform3fv(location,value){calls.push(['3fv',location,[...value]])},
  };
  return gl;
}
const vertex='#version 300 es\n//@constants\nuniform vec3 eye;\nvoid main(){}';
const fragment='#version 300 es\n//@constants\nvoid main(){}';
const types={pass:'int',kind:'int'};

{ // Constants named in the key are compiled in; the others stay uniforms.
  const gl=fakeGl(),family=makeShaderFamily(gl,vertex,fragment,types);
  family.use({pass:2});
  const [vs,fs]=gl.programs[0].sources;
  assert.match(vs,/const int pass=2;/);assert.match(vs,/uniform int kind;/);
  assert.match(fs,/const int pass=2;/);
  assert.ok(!vs.includes('//@constants'));
  assert.ok(vs.startsWith('#version 300 es'),'Versionszeile bleibt die erste Zeile');
}
{ // The same key reuses its program.
  const gl=fakeGl(),family=makeShaderFamily(gl,vertex,fragment,types);
  family.use({pass:1,kind:4});family.use({pass:2,kind:4});family.use({kind:4,pass:1});
  assert.equal(gl.programs.length,2);
  assert.deepEqual(gl.calls.filter(c=>c[0]==='use').map(c=>c[1]),[0,1,0]);
}
{ // A value set before a program is used reaches it when it is used.
  const gl=fakeGl(),family=makeShaderFamily(gl,vertex,fragment,types);
  family.uniform3fv('eye',[1,2,3]);
  assert.equal(gl.calls.length,0,'ohne aktives Programm wird nichts gesendet');
  family.use({pass:1});
  assert.deepEqual(gl.calls.at(-1),['3fv','0:eye',[1,2,3]]);
}
{ // A value set while a program is active reaches it at once and the others later, once each.
  const gl=fakeGl(),family=makeShaderFamily(gl,vertex,fragment,types);
  family.use({pass:1});family.use({pass:2});
  family.uniform3fv('eye',[4,5,6]);
  assert.deepEqual(gl.calls.at(-1),['3fv','1:eye',[4,5,6]]);
  family.use({pass:1});
  assert.deepEqual(gl.calls.at(-1),['3fv','0:eye',[4,5,6]]);
  const sent=gl.calls.length;
  family.use({pass:2});family.use({pass:1});
  assert.equal(gl.calls.length,sent+2,'unveränderte Werte werden nicht erneut gesendet');
}
{ // A uniform that became a constant is skipped; one that stayed a uniform is set.
  const gl=fakeGl(),family=makeShaderFamily(gl,vertex,fragment,types);
  family.use({pass:1});
  family.uniform1i('pass',5);family.uniform1i('kind',7);
  assert.deepEqual(gl.calls.filter(c=>c[0]==='1i'),[['1i','0:kind',7]]);
}
{ // An unknown constant is a programming error.
  const gl=fakeGl(),family=makeShaderFamily(gl,vertex,fragment,types);
  assert.throws(()=>family.use({colour:1}),/colour/);
}
{ // prepare() builds programs ahead of use without activating them.
  const gl=fakeGl(),family=makeShaderFamily(gl,vertex,fragment,types);
  family.prepare([{pass:1},{pass:2}]);
  assert.equal(gl.programs.length,2);assert.equal(gl.current,null);
  family.use({pass:2});assert.equal(gl.programs.length,2);
}
{ // A handle from variant() activates the same program as its key.
  const gl=fakeGl(),family=makeShaderFamily(gl,vertex,fragment,types);
  const handle=family.variant({pass:1,kind:4});
  assert.equal(gl.current,null);
  family.use(handle);family.use({pass:1,kind:4});
  assert.equal(gl.programs.length,1);
  assert.deepEqual(gl.calls.filter(c=>c[0]==='use').map(c=>c[1]),[0]);
}
{ // Matrix uniforms keep their transpose flag and data.
  const gl=fakeGl();gl.uniformMatrix3fv=(location,transpose,data)=>gl.calls.push(['m3',location,transpose,data.length]);
  const family=makeShaderFamily(gl,vertex,fragment,types);
  family.use({pass:1});family.uniformMatrix3fv('eye',false,new Float32Array(9));
  assert.deepEqual(gl.calls.at(-1),['m3','0:eye',false,9]);
}
{ // Setting the value a uniform already has sends nothing; a refilled array is compared by content.
  const gl=fakeGl(),family=makeShaderFamily(gl,vertex,fragment,types);
  family.use({pass:1});
  family.uniform1i('kind',3);
  const sent=gl.calls.length;
  family.uniform1i('kind',3);
  assert.equal(gl.calls.length,sent,'gleicher Wert');
  const eye=[1,2,3];
  family.uniform3fv('eye',eye);family.uniform3fv('eye',eye);
  assert.equal(gl.calls.length,sent+1,'gleicher Inhalt');
  eye[1]=9;family.uniform3fv('eye',eye);
  assert.deepEqual(gl.calls.at(-1),['3fv','0:eye',[1,9,3]],'neu befüllt');
  family.use({pass:2});
  assert.ok(gl.calls.some(c=>c[0]==='3fv'&&c[1]==='1:eye'),'das andere Programm holt den Wert nach');
  const now=gl.calls.length;
  family.uniform1i('kind',3);family.uniform3fv('eye',[1,9,3]);
  assert.equal(gl.calls.length,now,'beide Programme haben ihn schon');
  family.uniform1i('kind',4);
  assert.deepEqual(gl.calls.at(-1),['1i','1:kind',4]);
  family.use({pass:1});
  assert.deepEqual(gl.calls.at(-1),['1i','0:kind',4],'geänderter Wert erreicht auch das erste Programm');
}
{ // A list of values: the switch stays a uniform, and comparisons that come out the same for every value are folded.
  const source='#version 300 es\n//@constants\nvoid main(){if(kind==3||kind>=2&&kind<0)a();b(kind==8?1:2);c(kind);d(kind==30,xkind==3,kind==3.5);}';
  const gl=fakeGl(),family=makeShaderFamily(gl,source,fragment,types);
  family.use({pass:1,kind:[3,8]});
  const [vs]=gl.programs[0].sources;
  assert.match(vs,/uniform int kind;/);assert.doesNotMatch(vs,/const int kind/);
  assert.ok(vs.includes('if(kind==3||true&&false)a();b(kind==8?1:2);c(kind);d(false,xkind==3,kind==3.5);'),vs);
  family.use({pass:1,kind:[3,8]});family.use({pass:1,kind:[3,9]});
  assert.equal(gl.programs.length,2,'eine Liste, ein Programm');
  assert.equal(narrow('k<0||k!=-1||k>=-2||k>3','k',[-1,-2]),'true||k!=-1||true||false');
}
{ // A switch without a value (undefined, null) is not set: a uniform, never "undefined" in the GLSL.
  const source='#version 300 es\n//@constants\nvoid main(){c(kind);}';
  const gl=fakeGl(),family=makeShaderFamily(gl,source,fragment,types);
  family.use({pass:1,kind:undefined});
  const [vs]=gl.programs[0].sources;
  assert.match(vs,/uniform int kind;/);assert.doesNotMatch(vs,/undefined/);
  family.use({pass:1});
  assert.equal(gl.programs.length,1,'dasselbe Programm wie ohne den Schalter');
}
{ // resend: uniforms changed behind the family's back are sent again at the program's next use.
  const gl=fakeGl(),family=makeShaderFamily(gl,vertex,fragment,types);
  family.uniform1i('kind',4);family.use({pass:1});
  const program=gl.programs[0];
  const sent=()=>gl.calls.filter(c=>c[0]==='1i'&&c[1].endsWith(':kind')).length;
  const before=sent();
  assert.equal(family.resend(program),true,'war schon benutzt');
  family.use({pass:1});
  assert.equal(sent(),before+1,'der Wert geht noch einmal hinaus');
}
console.log('shader-family ok');
