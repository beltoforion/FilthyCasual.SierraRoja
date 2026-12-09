// How the start really went, told to the development server (serve.py, /api/start-report):
// every step of the loading bar with its time, and at the first shown frame the whole
// account (time to the frame, the graphics driver, the link batches, how long the page was
// hidden meanwhile). Measurements in a headless browser say little about the browser the
// game is played in; this is the record from that browser itself. Only the development
// server on this machine takes it (serve.py writes screenshots/start-reports.jsonl); a
// page served from anywhere else, or opened as a file, sends nothing.
const local=()=>globalThis.location?.protocol==='http:'&&['127.0.0.1','localhost'].includes(location.hostname);
export function makeStartReport(version){
  const id=Math.random().toString(36).slice(2,10),steps=[];
  let hidden=0,since=globalThis.document?.visibilityState==='hidden'?performance.now():null;
  globalThis.document?.addEventListener('visibilitychange',()=>{
    const now=performance.now();
    if(document.visibilityState==='hidden')since=now;
    else if(since!=null){hidden+=now-since;since=null}
  });
  const hiddenMs=()=>Math.round(hidden+(since!=null?performance.now()-since:0));
  const post=body=>{
    if(!local())return;
    fetch('/api/start-report',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
      body:JSON.stringify({id,version,...body})}).catch(()=>{});
  };
  return {
    // A step of the bar begins.
    step(label){
      const at=Math.round(performance.now());
      steps.push([label,at]);post({step:label,at,hiddenMs:hiddenMs()});
    },
    // The first frame is shown. extra: what the caller knows (driver, link batches, the swarm).
    shown(extra={}){
      post({shown:Math.round(performance.now()),hiddenMs:hiddenMs(),steps,
        agent:navigator.userAgent,automated:!!navigator.webdriver,cores:navigator.hardwareConcurrency,
        view:[innerWidth,innerHeight,devicePixelRatio],query:location.search,...extra});
    },
  };
}
