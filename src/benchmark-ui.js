import {trafficSeed,warmupSeconds,makeCircuitDriver,makeLapTimer} from './benchmark.js';
import {programVersion} from './version.js';
import {showLapMap} from './benchmark-map.js';

const el=id=>document.getElementById(id);
const levels={hoch:'High',mittel:'Medium',niedrig:'Low'};
const match=window!==parent&&/^splatdrive-benchmark:(hoch|mittel|niedrig):(full|compact|drive):(0|1):(gauss|off):(\d+):(\d+)$/.exec(window.name);
export const benchmarkWorld=match&&{quality:match[1],shaders:match[2],mirror:match[3]==='1',
  primitive:match[4],size:Number(match[5])/100,opacity:1-Number(match[6])/100};
export const benchmarkMessage=message=>parent.postMessage(message,location.protocol==='file:'?'*':location.origin);

export function downloadJSON(name,text){
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),link=document.createElement('a');
  link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

const settingsText=r=>levels[r.quality]+' · '+r.width+' × '+r.height
  +' · '+(r.displayMode==='fullscreen'?'Fullscreen':r.displayMode==='windowed'?'Windowed':'Mode unknown')
  +' · Mirror '+(r.mirror?'on':'off')
  +(r.primitive==='off'?' · Splats off':'');
const timingText=r=>r.fps.toFixed(1)+' FPS avg · '+r.p95.toFixed(1)+' ms P95';
function systemText(run){
  const seconds=load=>Number.isFinite(load?.totalMs)?(load.totalMs/1000).toFixed(1)+' s':'–';
  const shaders=run.compiledShaders==='compact'?(run.shaders==='drive'?'Compact (drive)':'Compact')
    :run.compiledShaders==='full'?'Full':'Unknown';
  return 'Load · Game '+seconds(run.load?.game)+' · Benchmark '+seconds(run.load?.benchmark)
    +'\nShaders · '+shaders
    +'\nCPU · '+(run.cpu?.model||'Unknown')+' · '+(run.cpu?.logicalProcessors??'–')+' threads'
    +'\nGPU · '+(run.gpu?.renderer||'Unknown');
}

async function archiveBenchmark(run,status){
  status.textContent='Saving to benchmark/…';
  try{
    const response=await fetch('/api/benchmark',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(run)});
    if(!response.ok)throw Error();
    const {path}=await response.json();
    status.textContent='Saved · '+path;
  }catch{status.textContent='Could not save to benchmark/. Use Save lap JSON.'}
}

function benchmarkHistory(openMap){
  const key='splatdrive-benchmarks',panel=el('benchmark-history'),list=el('benchmark-list');
  let runs=[];
  try{
    const saved=JSON.parse(localStorage.getItem(key)??'[]');
    if(Array.isArray(saved))runs=saved.filter(r=>Number.isFinite(r?.score)&&Number.isFinite(r.fps)&&Number.isFinite(r.p95));
  }catch{}
  function show(){
    panel.hidden=!runs.length;
    el('benchmark-count').textContent=runs.length;
    list.replaceChildren();
    for(const run of runs){
      const item=document.createElement('li'),date=document.createElement('small');
      const stats=document.createElement('strong'),options=document.createElement('small');
      date.textContent=new Date(run.date).toLocaleString()+' · v'+run.version;
      stats.textContent=run.score+' · '+timingText(run);
      options.textContent=settingsText(run)+'\n'+systemText(run);
      item.append(date,stats,options);
      if(run.sections?.length){
        const view=document.createElement('button');
        view.textContent='View performance map';
        view.onclick=()=>openMap(run);
        item.append(view);
      }
      list.append(item);
    }
    list.scrollTop=0;
  }
  show();
  el('benchmark-export').onclick=()=>downloadJSON('splatdrive-benchmarks.json',JSON.stringify(runs,null,2));
  return run=>{
    runs.unshift(run);
    runs.length=Math.min(100,runs.length);
    try{localStorage.setItem(key,JSON.stringify(runs));el('benchmark-storage').hidden=true}
    catch{el('benchmark-storage').hidden=false}
    show();
  };
}

// The benchmark runs in the regular game loop. This adapter supplies driver
// inputs and collects timings without owning a simulation or a renderer.
export function makeGameplayBenchmark(route,canvas,traffic,{load,gpu,compact,zoneName}){
  const driver=makeCircuitDriver(route,traffic),tick=makeLapTimer(route,zoneName);
  let lastUpdate=-Infinity;
  canvas.addEventListener('webglcontextlost',()=>benchmarkMessage({error:'Graphics context lost'}));
  window.addEventListener('error',e=>benchmarkMessage({error:e.message}));
  return {
    input:vehicle=>driver.input(vehicle),
    frame(now,seconds,vehicle){
      if(driver.failure||seconds>360){
        benchmarkMessage({error:driver.failure??'Lap did not finish'});
        return true;
      }
      const result=!driver.warmup&&tick(now,driver.progress===1,driver.progress*route.length,vehicle);
      if(result){
        benchmarkMessage({result:{...result,...benchmarkWorld,kind:'gameplay',width:canvas.width,height:canvas.height,
          load:{benchmark:load},gpu,compiledShaders:compact?'compact':'full',warmupSeconds,
          metres:route.length,driven:vehicle.distance,physicsSteps:driver.physicsSteps,trafficSeed,traffic:route.traffic.length,weather:route.weather}});
        return true;
      }
      if(now-lastUpdate>=200){
        benchmarkMessage({progress:driver.progress,warmup:driver.warmup});
        lastUpdate=now;
      }
      return false;
    }
  };
}

// The parent keeps its own scene paused. A fresh document also resets the
// renderer's caches and any module-level world generators between runs.
export function bindBenchmark({start,finish,load,route,map}){
  const openMap=run=>showLapMap(run,route,map,settingsText(run));
  const picker=el('benchmark-import'),invalid=el('benchmark-import-error');
  el('benchmark-open').onclick=()=>picker.click();
  picker.onchange=async()=>{
    const file=picker.files[0];
    if(!file)return;
    picker.value='';invalid.hidden=true;
    try{
      const run=JSON.parse(await file.text());
      if(!Number.isFinite(run.fps)||!Number.isFinite(run.metres)||Math.abs(run.metres-route.length)>1||
        !Array.isArray(run.sections)||!run.sections.length||run.sections.length>Math.ceil(route.length/100)||
        !run.sections.every(s=>s.from>=0&&s.to<=route.length+1&&s.from<s.to&&
          [s.from,s.to,s.fps,s.p95,s.longest,s.x,s.y,s.startMs,s.duration].every(Number.isFinite)))throw Error();
      openMap(run);
    }catch{invalid.hidden=false}
  };
  const save=benchmarkHistory(openMap);
  const button=el('benchmark'),dialog=el('benchmark-run'),time=el('benchmark-time'),progress=el('benchmark-progress');
  const summary=el('benchmark-result'),score=el('benchmark-score'),times=el('benchmark-times'),options=el('benchmark-options');
  const system=el('benchmark-system'),file=el('benchmark-file');
  const localCPU=document.querySelector('meta[name="splatdrive-cpu"]');
  // The host window owns fullscreen. The lap iframe always fills its viewport.
  const fullscreen=matchMedia('(display-mode: fullscreen)');
  const currentMode=()=>document.fullscreenElement||fullscreen.matches||window.fullScreen===true||
    document.documentElement.dataset.nativeFullscreen==='true'?'fullscreen':'windowed';
  let frame,began,timeout,displayMode;
  function stop(result,error){
    if(!frame)return;
    if(result&&currentMode()!==displayMode){result=null;error='Display mode changed'}
    clearTimeout(timeout);
    frame.remove();frame=null;
    dialog.close();
    if(result)result={...result,displayMode,version:programVersion,date:new Date().toISOString(),agent:navigator.userAgent,
      platform:navigator.userAgentData?.platform??navigator.platform,automated:!!navigator.webdriver,
      cpu:{model:localCPU?.content||document.documentElement.dataset.cpu||null,logicalProcessors:navigator.hardwareConcurrency??null},
      load:{game:load,...result.load}};
    // Keep the 100-run history and load report small. Full frame samples go
    // to the per-lap file and are available for direct download after a run.
    const {frameColumns,frameSamples,...report}=result??{};
    finish(result?report:result,performance.now()-began);
    if(result){
      el('benchmark-analysis').hidden=!result.sections?.length;
      save(report);
      if(result.sections?.length){
        const slow=result.sections.reduce((a,b)=>a.fps<=b.fps?a:b);
        el('benchmark-worst').textContent='Slowest · '+slow.zone+' · '+slow.from+'–'+Math.round(slow.to)+' m · '+slow.fps.toFixed(1)+' FPS';
        el('benchmark-show-map').onclick=()=>openMap(report);
        el('benchmark-download').onclick=()=>downloadJSON('splatdrive-lap-v'+result.version+'.json',JSON.stringify(result,null,2));
      }
      score.textContent='Gameplay score '+result.score;
      times.textContent=timingText(result);
      options.textContent=settingsText(result)+' · '+(result.metres/1000).toFixed(2)+' km';
      system.textContent=systemText(result);
      if(localCPU)archiveBenchmark(result,file);
      summary.hidden=false;
    }else if(error){
      el('benchmark-analysis').hidden=true;
      score.textContent='Benchmark interrupted';times.textContent=error;options.textContent=system.textContent=file.textContent='';
      summary.hidden=false;
    }
    button.focus();
    (summary.hidden?button:summary).scrollIntoView({block:'nearest'});
  }
  button.onclick=()=>{
    if(frame)return;
    displayMode=currentMode();
    began=performance.now();
    start();
    frame=document.createElement('iframe');
    const mode=new URLSearchParams(location.search).get('shaders');
    frame.name=['splatdrive-benchmark',el('quality').value,['full','compact'].includes(mode)?mode:'drive',
      Number(el('mirror-toggle').getAttribute('aria-pressed')==='true'),el('primitive').value,el('splat-size').value,el('transparency').value].join(':');
    frame.id='benchmark-world';frame.title='Circuit benchmark';
    frame.src='index.html';
    frame.onerror=()=>stop(null,'Could not load the circuit');
    timeout=setTimeout(()=>stop(null,'Could not load the circuit'),60000);
    document.body.append(frame);
    time.textContent='Loading world';progress.removeAttribute('value');
    dialog.showModal();
  };
  window.addEventListener('message',event=>{
    if(!frame||event.source!==frame.contentWindow||event.origin!==window.origin)return;
    clearTimeout(timeout);
    const {result,error,label,progress:share,warmup}=event.data;
    if(result||error){stop(result,error);return}
    if(label){time.textContent=label;return}
    if(!Number.isFinite(share))return;
    progress.value=share;
    time.textContent=warmup?'Warm-up · '+warmup+' s':Math.floor(share*100)+'%';
  });
  el('benchmark-stop').onclick=()=>stop();
  dialog.oncancel=e=>{e.preventDefault();stop()};
  window.addEventListener('keydown',e=>{
    if(!frame)return;
    e.stopImmediatePropagation();
    if(e.code==='Escape'){e.preventDefault();stop()}
  },true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop(null,'Tab hidden')});
  const checkMode=()=>{if(frame&&currentMode()!==displayMode)stop(null,'Display mode changed')};
  document.addEventListener('fullscreenchange',checkMode);
  fullscreen.addEventListener('change',checkMode);
  window.addEventListener('nativefullscreenchange',checkMode);
  window.addEventListener('resize',()=>stop(null,'Window size changed'));
  return dialog;
}
