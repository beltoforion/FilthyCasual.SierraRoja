#!/usr/bin/env node
// Benchmark run: renders every station of src/bench.html in a visible Chrome on
// the real GPU and stores GPU timings plus one PNG per station.
//
//   node tools/bench/run.mjs [--port 8174] [--out DIR] [--only id1,id2] [--fallback] [--no-lock] [--images] [--headless]
//
// --images renders every station once without timing: the picture check after a renderer change.
// --headless runs Chrome without a window (still on the GPU, timer queries included); it starts at
// about:blank and blocks every request that does not go to 127.0.0.1.
//
// Heavy jobs of other sessions on this machine share /tmp/rechnerlast.lock
// (flock -s) after passing /tmp/rechnerlast.gate. The run closes the gate and
// waits for the lock exclusively, so builds neither start nor run while it measures.
import {spawn} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {loadavg} from 'node:os';
import {createServer} from 'node:net';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const args=process.argv.slice(2);
const option=(name,fallback)=>{const i=args.indexOf(name);return i<0?fallback:args[i+1]};
const port=Number(option('--port','8174'));
const only=option('--only',null)?.split(',');
const fallback=args.includes('--fallback');
// --images renders every station once without any timing: a picture check, not a measurement.
const imagesOnly=args.includes('--images');
const headless=args.includes('--headless');
const WIDTH=1500,HEIGHT=700;

class Fatal extends Error{}
const GATE='/tmp/rechnerlast.gate',LOCK='/tmp/rechnerlast.lock';
const log=text=>process.stderr.write(text+'\n');

function portFree(p){
  return new Promise(done=>{
    const probe=createServer().once('error',()=>done(false))
      .once('listening',()=>probe.close(()=>done(true))).listen(p,'127.0.0.1');
  });
}
async function startServer(){
  if(!await portFree(port))throw new Fatal(`Port ${port} belegt`);
  const server=spawn('python3',['serve.py','--port',String(port)],{cwd:root,stdio:'ignore'});
  for(let i=0;i<100;i++){
    try{if((await fetch(`http://127.0.0.1:${port}/`)).ok)return server}catch{}
    await new Promise(r=>setTimeout(r,100));
  }
  server.kill();
  throw new Fatal('Spielserver antwortet nicht');
}
// Busy cores over one second, from /proc/stat.
async function busyCores(){
  const sample=()=>readFileSync('/proc/stat','utf8').split('\n')[0].split(/\s+/).slice(1).map(Number);
  const a=sample();await new Promise(r=>setTimeout(r,1000));const b=sample();
  const d=b.map((v,i)=>v-a[i]),total=d.reduce((x,y)=>x+y,0),idle=d[3]+d[4];
  return (total-idle)/total*(readFileSync('/proc/cpuinfo','utf8').match(/^processor/gm).length);
}
// Jobs that ignore the lock still disturb timings: wait up to ten seconds for a quiet machine.
async function waitQuiet(){
  let busy=0;
  for(let i=0;i<10;i++){
    busy=await busyCores();
    if(busy<1.5)return busy;
  }
  log(`Rechner bleibt beschäftigt (${busy.toFixed(1)} Kerne); messe trotzdem, Minimum je Station bleibt aussagekräftig.`);
  return busy;
}
const stamp=()=>new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');

// A run that hangs must never keep the shared lock: stop everything after the limit.
const LIMIT_MS=240000;
async function main(){
  let server,browser;
  const watchdog=setTimeout(async()=>{
    log(`Abbruch: Zeitlimit von ${LIMIT_MS/1000} s überschritten`);
    // Never wait here: a hung browser must not keep the run, the port or the lock alive.
    server?.kill();browser?.close().catch(()=>{});process.exit(3);
  },LIMIT_MS);
  try{
    const quietCores=args.includes('--no-lock')||imagesOnly?null:await waitQuiet();
    server=await startServer();
    browser=await chromium.launch(headless?{channel:'chrome',headless:true,
      args:['--ignore-gpu-blocklist','--enable-gpu','--use-angle=default','--no-first-run','--disable-background-networking','--no-default-browser-check']}
      :{channel:'chrome',headless:false,args:['--ignore-gpu-blocklist']});
    const context=await browser.newContext({viewport:{width:WIDTH,height:HEIGHT},deviceScaleFactor:1});
    // Nothing leaves the machine: only the local game server answers.
    if(headless)await context.route('**/*',r=>/^(http:\/\/127\.0\.0\.1[:/]|data:|blob:)/.test(r.request().url())?r.continue():r.abort());
    const page=await context.newPage();
    if(headless)await page.goto('about:blank');
    const errors=[];
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/src/bench.html${fallback?'?fallback=1':''}`);
    await page.evaluate(()=>window.splatBench.ready);
    const info=await page.evaluate(()=>window.splatBench.info());
    if(!/NVIDIA/.test(info.renderer))throw new Fatal(`Keine NVIDIA-GPU: ${info.renderer}`);
    if(info.width!==WIDTH||info.height!==HEIGHT)throw new Fatal(`Renderauflösung ${info.width} × ${info.height} statt ${WIDTH} × ${HEIGHT}`);
    let stations=await page.evaluate(()=>window.splatBench.stations());
    if(only){
      const unknown=only.filter(id=>!stations.some(s=>s.id===id));
      if(unknown.length)throw new Fatal('Unbekannte Station: '+unknown.join(', '));
      stations=stations.filter(s=>only.includes(s.id));
    }
    if(fallback)stations=stations.slice(0,3);
    const out=option('--out',`/tmp/splat-bench/v${info.version}-${stamp()}${fallback?'-fallback':''}`);
    mkdirSync(out,{recursive:true});
    const started=new Date().toISOString(),results=[];
    for(const [n,station] of stations.entries()){
      const r=await page.evaluate(async ([s,options])=>{
        const r=await window.splatBench.render(s,options);
        // A uniform image means nothing was drawn.
        const image=await createImageBitmap(await (await fetch(r.png)).blob());
        const probe=new OffscreenCanvas(64,32).getContext('2d');
        probe.drawImage(image,0,0,64,32);
        const px=probe.getImageData(0,0,64,32).data;
        let uniform=true;
        for(let i=4;i<px.length;i+=4)if(Math.abs(px[i]-px[0])+Math.abs(px[i+1]-px[1])+Math.abs(px[i+2]-px[2])>6){uniform=false;break}
        return {...r,uniform};
      },[station,imagesOnly?{warmup:1,samples:0}:{}]);
      const file=`${station.id}.png`;
      writeFileSync(join(out,file),Buffer.from(r.png.split(',')[1],'base64'));
      results.push({id:r.id,passMs:r.passMs,gpuMs:r.gpuMs,gpuMinMs:r.gpuMinMs,cpuMs:r.cpuMs,submitted:r.submitted,uniform:r.uniform,file});
      if(!imagesOnly)log(`${n+1}/${stations.length} ${station.id} ${r.gpuMs===null?'–':r.gpuMs.toFixed(2)+' ms'}`);
    }
    const summary={load:loadavg()[0],quietCores,locked:!!process.env.SPLAT_BENCH_LOCKED,version:info.version,renderer:info.renderer,floating:info.floating,timer:info.timer,
      width:info.width,height:info.height,started,finished:new Date().toISOString(),errors,stations:results};
    if(fallback){
      const checks=results.map(r=>({id:r.id,passed:!r.uniform}));
      writeFileSync(join(out,'fallback.json'),JSON.stringify({...summary,checks},null,1));
      if(errors.length||checks.some(c=>!c.passed))throw new Error('Fallback-Prüfung fehlgeschlagen: '+JSON.stringify({errors,checks}));
    }else writeFileSync(join(out,'results.json'),JSON.stringify(summary,null,1));
    if(errors.length)log('Konsolenfehler: '+errors.join(' | '));
    console.log(out);
  }finally{
    // The server first, and the watchdog stays armed until the browser is gone.
    server?.kill();
    try{await browser?.close()}catch{}
    clearTimeout(watchdog);
  }
}

const fail=e=>{
  log(e instanceof Fatal?'Abbruch: '+e.message:e.stack);
  process.exit(e instanceof Fatal?2:1);
};
// Wait at most LOCK_WAIT seconds per file; without the lock the run measures anyway.
const LOCK_WAIT='120',NO_LOCK=75;
function underLock(){
  log('Warte auf Rechnerlast-Sperre …');
  const child=spawn('flock',['-w',LOCK_WAIT,'-E',String(NO_LOCK),'-x',GATE,
    'flock','-w',LOCK_WAIT,'-E',String(NO_LOCK),'-x',LOCK,process.execPath,...process.argv.slice(1)],
    {stdio:'inherit',env:{...process.env,SPLAT_BENCH_LOCKED:'1'}});
  child.on('exit',code=>{
    if(code!==NO_LOCK)process.exit(code??1);
    log('Sperre nicht bekommen; messe ohne Sperre.');
    main().catch(fail);
  });
}

if(!process.env.SPLAT_BENCH_LOCKED&&!args.includes('--no-lock')&&!imagesOnly)underLock();
else main().catch(e=>{
  log(e instanceof Fatal?'Abbruch: '+e.message:e.stack);
  process.exit(e instanceof Fatal?2:1);
});
