#!/usr/bin/env node
// Benchmark run: renders every station of src/bench.html in a visible Chrome on
// the real GPU and stores GPU timings plus one PNG per station.
//
//   node tools/bench/run.mjs [--port 8174] [--out DIR] [--only id1,id2] [--fallback] [--no-lock]
//
// Heavy jobs of other sessions on this machine share /tmp/rechnerlast.lock
// (flock -s) after passing /tmp/rechnerlast.gate. The run closes the gate and
// waits for the lock exclusively, so builds neither start nor run while it measures.
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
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
const stamp=()=>new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');

async function main(){
  let server,browser;
  try{
    server=await startServer();
    browser=await chromium.launch({channel:'chrome',headless:false,args:['--ignore-gpu-blocklist']});
    const page=await browser.newPage({viewport:{width:WIDTH,height:HEIGHT},deviceScaleFactor:1});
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
      const r=await page.evaluate(async s=>{
        const r=await window.splatBench.render(s);
        // A uniform image means nothing was drawn.
        const image=await createImageBitmap(await (await fetch(r.png)).blob());
        const probe=new OffscreenCanvas(64,32).getContext('2d');
        probe.drawImage(image,0,0,64,32);
        const px=probe.getImageData(0,0,64,32).data;
        let uniform=true;
        for(let i=4;i<px.length;i+=4)if(Math.abs(px[i]-px[0])+Math.abs(px[i+1]-px[1])+Math.abs(px[i+2]-px[2])>6){uniform=false;break}
        return {...r,uniform};
      },station);
      const file=`${station.id}.png`;
      writeFileSync(join(out,file),Buffer.from(r.png.split(',')[1],'base64'));
      results.push({id:r.id,passMs:r.passMs,gpuMs:r.gpuMs,cpuMs:r.cpuMs,submitted:r.submitted,uniform:r.uniform,file});
      log(`${n+1}/${stations.length} ${station.id} ${r.gpuMs===null?'–':r.gpuMs.toFixed(2)+' ms'}`);
    }
    const summary={load:loadavg()[0],version:info.version,renderer:info.renderer,floating:info.floating,timer:info.timer,
      width:info.width,height:info.height,started,finished:new Date().toISOString(),errors,stations:results};
    if(fallback){
      const checks=results.map(r=>({id:r.id,passed:!r.uniform}));
      writeFileSync(join(out,'fallback.json'),JSON.stringify({...summary,checks},null,1));
      if(errors.length||checks.some(c=>!c.passed))throw new Error('Fallback-Prüfung fehlgeschlagen: '+JSON.stringify({errors,checks}));
    }else writeFileSync(join(out,'results.json'),JSON.stringify(summary,null,1));
    if(errors.length)log('Konsolenfehler: '+errors.join(' | '));
    console.log(out);
  }finally{
    await browser?.close();
    server?.kill();
  }
}

function underLock(){
  process.stderr.write('Warte auf Rechnerlast-Sperre …\n');
  const child=spawn('flock',['-x',GATE,'flock','-x',LOCK,process.execPath,...process.argv.slice(1)],
    {stdio:'inherit',env:{...process.env,SPLAT_BENCH_LOCKED:'1'}});
  child.on('exit',code=>process.exit(code??1));
}

if(!process.env.SPLAT_BENCH_LOCKED&&!args.includes('--no-lock'))underLock();
else main().catch(e=>{
  log(e instanceof Fatal?'Abbruch: '+e.message:e.stack);
  process.exit(e instanceof Fatal?2:1);
});
