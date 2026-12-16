// The game's own account of its start and of play (src/start-report.js): what it sends to the
// development server, and the frame statistics of the play account.
import assert from 'node:assert/strict';
const sent=[],listeners={};
globalThis.location={protocol:'http:',hostname:'127.0.0.1',search:'?q'};
globalThis.fetch=(url,options)=>{sent.push([url,JSON.parse(options.body)]);return Promise.resolve()};
Object.defineProperty(globalThis,'navigator',{value:{userAgent:'test',webdriver:false,hardwareConcurrency:4},configurable:true});
globalThis.innerWidth=800;globalThis.innerHeight=600;globalThis.devicePixelRatio=1;
globalThis.document={visibilityState:'visible',addEventListener(){}};
globalThis.addEventListener=(name,f)=>{(listeners[name]??=[]).push(f)};
const {makeStartReport,frameStats,makePlayAccount,watchObjects}=await import('../src/start-report.js');

// Statistics: median, 95th percentile, the longest, and the five longest with when they ended.
{
  const intervals=[...Array(98).fill(16.7),50,100],ends=intervals.map((v,i)=>(i+1)*1000);
  const s=frameStats(intervals,ends);
  assert.equal(s.frames,100);assert.equal(s.median,16.7);assert.equal(s.longest,100);
  assert.equal(s.p95,16.7);
  assert.deepEqual(s.worst.slice(0,2),[[100,100],[50,99]],'die längsten mit ihrer Zeit');
}
// A window of the play account: intervals between frames, the way the car moved; then the next window.
{
  const a=makePlayAccount();
  for(let i=0;i<=10;i++)a.frame(i*20,[i,0,0]);
  assert.equal(a.span(),.2);
  const w=a.take();
  assert.equal(w.stats.frames,10);assert.equal(w.stats.median,20);assert.equal(w.stats.moved,10);
  assert.equal(a.take(),null,'ohne neues Bild nichts');
  a.frame(240,[10,0,0]);
  assert.equal(a.take().stats.frames,1);
}
// The start report: steps, the shown frame with what the caller adds; then the play account
// every 30 s and at pagehide, with the same id and the automated flag.
{
  const report=makeStartReport(597);
  report.step('Compiling the shaders');
  report.shown({programs:[['resolve batchKind=1',1000,4,2.5]],warmUp:[['pass=6',.1]]});
  const play=report.play(()=>({quality:'hoch',objects:{}}));
  const base=performance.now();
  for(let t=0;t<=31000;t+=16)play.frame(base+t,[t/1000,0,0]);
  listeners.pagehide.forEach(f=>f());
  const [step,shown,...plays]=sent.map(s=>s[1]);
  assert.ok(sent.every(s=>s[0]==='/api/start-report'));
  assert.equal(step.step,'Compiling the shaders');
  assert.deepEqual(shown.programs,[['resolve batchKind=1',1000,4,2.5]]);
  assert.equal(shown.automated,false);
  assert.ok(plays.length===2&&plays.every(p=>p.kind==='play'&&p.id===shown.id&&p.version===597&&p.quality==='hoch'),'alle 30 s und beim Gehen');
  assert.equal(plays[0].median,16);assert.ok(plays[0].frames>=1870);assert.equal(plays[1].final,true);
  // Too long: the longest lists go, the post stays within what the server takes.
  report.shown({laps:Array(20000).fill(['wait',16])});
  const last=JSON.stringify(sent.at(-1)[1]);
  assert.ok(last.length<=65536&&sent.at(-1)[1].laps==='(zu lang)');
}
// Served from elsewhere: nothing is sent.
{
  const before=sent.length;
  globalThis.location={protocol:'https:',hostname:'example.org',search:''};
  makeStartReport(1).step('x');
  assert.equal(sent.length,before);
}
// The GL objects a context makes.
{
  const gl={createTexture:()=>({}),createBuffer:()=>({})};
  const made=watchObjects(gl);
  gl.createTexture();gl.createTexture();gl.createBuffer();
  assert.deepEqual(made,{Texture:2,Buffer:1});
}
// The account kept on the machine itself (any page, also a file or a website): the steps, the
// links so far, the shown frame and the play windows; text() gives it with the start before.
{
  const store=new Map();
  globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))};
  globalThis.location={protocol:'https:',hostname:'example.org',host:'example.org',search:''};
  const {storeKey,playKept}=await import('../src/start-report.js');
  const before=sent.length;
  const first=makeStartReport(601);
  first.step('Compiling the shaders');
  first.progress({driver:'ANGLE (Direct3D11)',programs:[['resolve batchKind=1',1000,4,2.5]]});
  first.progress({driver:'ANGLE (Direct3D11)',programs:[['resolve batchKind=1',1000,4,2.5],['pass=6',500,5,1]]});
  assert.equal(sent.length,before,'von einer fremden Seite wird nichts gesendet');
  const half=JSON.parse(store.get(storeKey));
  assert.equal(half.version,601);assert.equal(half.steps[0][0],'Compiling the shaders');
  assert.equal(half.progress.programs.length,2,'der letzte Zwischenstand ersetzt den davor');
  assert.equal(half.shown,null,'ein abgebrochener Start hat kein gezeigtes Bild');
  assert.equal(half.page,'https://example.org');
  // The next visit: the start before is handed out with the new one.
  const second=makeStartReport(602);
  second.step('Laying out the roads');second.shown({driver:'ANGLE (Direct3D11)',batches:[]});
  const play=second.play(()=>({quality:'mittel'}));
  const base=performance.now();
  for(let n=0;n<playKept+3;n++){for(let t=0;t<=31000;t+=500)play.frame(base+n*31500+t,[t/1000,0,0])}
  play.send();
  play.resume();
  play.frame(base+1e6,[0,0,0]);play.frame(base+1e6+25,[1,0,0]);play.send();
  second.benchmark({score:1000,quality:'mittel'});
  const out=JSON.parse(second.text());
  assert.equal(out.report.play.at(-1).longest,25,'die Benchmark-Pause zählt nicht als Ruckler');
  assert.equal(out.report.benchmark.score,1000);
  assert.equal(out.previous.version,601);assert.equal(out.previous.progress.driver,'ANGLE (Direct3D11)');
  assert.equal(out.report.version,602);assert.ok(out.report.shown.shown>=0);assert.equal(out.report.steps.length,1);
  assert.ok(out.report.play.length>0&&out.report.play.length<=playKept,'nur die letzten Fenster des Spiels bleiben');
  assert.equal(out.report.play.at(-1).quality,'mittel');
  assert.deepEqual(JSON.parse(store.get(storeKey)).shown,out.report.shown,'der Bericht liegt im Speicher des Browsers');
  // A store that refuses (private mode, full) must not break the start.
  globalThis.localStorage={getItem(){throw Error('zu')},setItem(){throw Error('voll')}};
  const third=makeStartReport(602);third.step('x');third.progress({});third.shown({});
  assert.equal(JSON.parse(third.text()).previous,null);
}
console.log('start-report ok');
