import {warmupSeconds,trafficSeed,makeCircuitDriver,makeLapTimer} from './benchmark.js';

const el=id=>document.getElementById(id);
const levels={hoch:'High',mittel:'Medium',niedrig:'Low'};
const match=window!==parent&&/^splatdrive-benchmark:(hoch|mittel|niedrig):(full|compact|drive):(0|1):(gauss|off):(\d+):(\d+)$/.exec(window.name);
export const benchmarkWorld=match&&{quality:match[1],shaders:match[2],mirror:match[3]==='1',
  primitive:match[4],size:Number(match[5])/100,opacity:1-Number(match[6])/100};
export const benchmarkMessage=message=>parent.postMessage(message,location.protocol==='file:'?'*':location.origin);

// The benchmark runs in the regular game loop. This adapter supplies driver
// inputs and collects timings without owning a simulation or a renderer.
export function makeGameplayBenchmark(route,canvas){
  const driver=makeCircuitDriver(route),tick=makeLapTimer();
  let measuring=false,lastUpdate=-Infinity,physicsSteps=0;
  canvas.addEventListener('webglcontextlost',()=>benchmarkMessage({error:'Graphics context lost'}));
  window.addEventListener('error',e=>benchmarkMessage({error:e.message}));
  return {
    input(vehicle){
      if(!measuring)return {hand:true,steer:0,gas:false,brake:false};
      physicsSteps++;
      return driver.input(vehicle);
    },
    frame(now,seconds,vehicle){
      if(seconds>=warmupSeconds)measuring=true;
      const result=measuring&&tick(now,driver.progress===1);
      if(result){
        benchmarkMessage({result:{...result,...benchmarkWorld,kind:'gameplay',width:canvas.width,height:canvas.height,
          metres:route.length,driven:vehicle.distance,physicsSteps,trafficSeed,traffic:route.traffic.length,weather:route.weather}});
        return true;
      }
      if(seconds>360)throw Error('Lap did not finish');
      if(now-lastUpdate>=200){
        benchmarkMessage({progress:driver.progress,warmup:Math.max(0,Math.ceil(warmupSeconds-seconds))});
        lastUpdate=now;
      }
      return false;
    }
  };
}

// The parent keeps its own scene paused. A fresh document also resets the
// renderer's caches and any module-level world generators between runs.
export function bindBenchmark({start,finish}){
  const button=el('benchmark'),dialog=el('benchmark-run'),time=el('benchmark-time'),progress=el('benchmark-progress');
  const summary=el('benchmark-result'),score=el('benchmark-score'),times=el('benchmark-times'),options=el('benchmark-options');
  let frame,began,timeout;
  function stop(result,error){
    if(!frame)return;
    clearTimeout(timeout);
    frame.remove();frame=null;
    dialog.close();
    finish(result,performance.now()-began);
    if(result){
      score.textContent='Gameplay score '+result.score;
      times.textContent=result.fps.toFixed(1)+' FPS avg · '+result.p95.toFixed(1)+' ms P95';
      options.textContent=levels[result.quality]+' · '+result.width+' × '+result.height+' · '+(result.metres/1000).toFixed(2)+' km'
        +' · Mirror '+(result.mirror?'on':'off')+(result.primitive==='off'?' · Splats off':'');
      summary.hidden=false;
    }else if(error){
      score.textContent='Benchmark interrupted';times.textContent=error;options.textContent='';
      summary.hidden=false;
    }
    button.focus();
    (summary.hidden?button:summary).scrollIntoView({block:'nearest'});
  }
  button.onclick=()=>{
    if(frame)return;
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
  window.addEventListener('resize',()=>stop(null,'Window size changed'));
  return dialog;
}
