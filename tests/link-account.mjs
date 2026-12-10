// The paced line names its programs (engine/gl.js): linkBatches lists the names of each batch,
// linkPrograms each program with the length of its sources, its batch and its seconds until ready,
// for the start report.
import assert from 'node:assert/strict';
import {fakeGl} from './fake-gl.mjs';
import {paceCompiles,compileProgram,settlePrograms,linkBatches,linkPrograms,programName,programOutputs,whenReady} from '../src/engine/gl.js';
paceCompiles(true);
const gl=fakeGl();
const a=compileProgram(gl,'v'.repeat(100),'f'.repeat(20),'resolve batchKind=1');
const b=compileProgram(gl,'v'.repeat(30),'f'.repeat(10),'pass=6');
await settlePrograms(gl);
paceCompiles(false);
assert.equal(programName(a),'resolve batchKind=1');
const programs=linkPrograms(gl);
assert.deepEqual(programs.map(p=>p.slice(0,3)),[['resolve batchKind=1',120,0],['pass=6',40,1]]);
assert.ok(programs.every(p=>typeof p[3]==='number'&&p[3]>=0),'Sekunden bis bereit');
// When each was handed over and found ready, on the clock of the report's steps: what overlapped shows.
assert.ok(programs.every(p=>Number.isInteger(p[4])&&Number.isInteger(p[5])&&p[5]>=p[4]),'Zeitpunkte');
assert.ok(programs[1][4]>=programs[0][4],'in der Reihe übergeben');
const batches=linkBatches(gl);
assert.deepEqual(batches.map(([count,,names])=>[count,names]),[[1,['resolve batchKind=1']],[1,['pass=6']]]);
assert.equal(programName(b),'pass=6');
// The outputs of a program's fragment shader (for its first draw into a target of their kind), and
// whenReady: a first draw asked for runs once the program is ready in its turn.
{
  paceCompiles(true);
  const gl=fakeGl();
  const p=compileProgram(gl,'void main(){}','layout(location = 0) out vec4 pixel;\nlayout(location = 1) out vec4 thickness;\nvoid main(){}','two');
  const q=compileProgram(gl,'void main(){}','layout(location=0) out uvec4 record;void main(){}','records');
  assert.deepEqual(programOutputs(p),[[0,'float'],[1,'float']]);
  assert.deepEqual(programOutputs(q),[[0,'uint']]);
  const seen=[];whenReady(gl,p,()=>seen.push('p'));whenReady(gl,q,()=>seen.push('q'));
  assert.deepEqual(seen,[],'noch nicht bereit');
  await settlePrograms(gl);
  await new Promise(resolve=>setTimeout(resolve,10));
  paceCompiles(false);
  assert.deepEqual(seen,['p','q'],'erste Züge, sobald bereit, in der Reihe');
}
// A mark makes every source new to the browser's program cache (freshPrograms): a comment at
// the end, in every shader handed over from then on; without a mark the sources are untouched.
{
  const {freshPrograms}=await import('../src/engine/gl.js');
  const seen=[],g=fakeGl(),give=g.shaderSource.bind(g);
  g.shaderSource=(shader,source)=>{seen.push(source);give(shader,source)};
  paceCompiles(false);
  compileProgram(g,'void main(){}','void main(){}','plain');
  freshPrograms('abc-1 2;3');
  compileProgram(g,'void main(){}','void main(){}','marked');
  freshPrograms('');
  compileProgram(g,'void main(){}','void main(){}','plain again');
  assert.deepEqual(seen.slice(0,2),['void main(){}','void main(){}']);
  assert.ok(seen[2].startsWith('void main(){}')&&seen[2].endsWith('\n// abc-123\n')&&seen[3]===seen[2],'eine Marke als Kommentar am Ende: '+JSON.stringify(seen[2]));
  assert.deepEqual(seen.slice(4),['void main(){}','void main(){}']);
}
console.log('link-account ok');
