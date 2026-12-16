// How the start really went, told to the development server (serve.py, /api/start-report):
// every step of the loading bar with its time, and at the first shown frame the whole
// account (time to the frame, the graphics driver, the link batches, how long the page was
// hidden meanwhile). Measurements in a headless browser say little about the browser the
// game is played in; this is the record from that browser itself. Only the development
// server on this machine takes it (serve.py writes screenshots/start-reports.jsonl); a
// page served from anywhere else, or opened as a file, sends nothing.
//
// On every machine the same account is kept in the browser's own store as well (storeKey): the
// steps as they begin, the links so far (progress), the shown frame and the last windows of
// play. text() hands it out as a file's content, together with the account of the start
// before this one on the same machine — so a start somebody gave up on can still be read at
// the next visit, wherever the page came from.
//
// After the start the same page keeps a play account (play): every frame interval, sent every
// 30 s and when the page goes (pagehide), as median, 95th percentile, the longest intervals
// with the time they ended (seconds since the first frame), whether the car moved, and the GL
// objects the page created meanwhile (watchObjects) — so frame time and stutter come from
// the player's browser too, standing and driving. Same id as the start, kind 'play'.
const local=()=>globalThis.location?.protocol==='http:'&&['127.0.0.1','localhost'].includes(location.hostname);
export const storeKey='splatdrive-load-report',playKept=40;
const stored=()=>{try{return JSON.parse(globalThis.localStorage?.getItem(storeKey)??'null')}catch{return null}};
export function makeStartReport(version){
  const id=Math.random().toString(36).slice(2,10),steps=[];
  // The account kept on this machine, and the one of the start before.
  const previous=stored();
  const kept={id,version,began:new Date().toISOString(),page:globalThis.location?location.protocol+'//'+location.host:null,
    agent:globalThis.navigator?.userAgent??null,cores:globalThis.navigator?.hardwareConcurrency??null,
    steps,progress:null,shown:null,play:[]};
  const keep=()=>{try{globalThis.localStorage?.setItem(storeKey,JSON.stringify(kept))}catch{}};
  let hidden=0,since=globalThis.document?.visibilityState==='hidden'?performance.now():null;
  globalThis.document?.addEventListener('visibilitychange',()=>{
    const now=performance.now();
    if(document.visibilityState==='hidden')since=now;
    else if(since!=null){hidden+=now-since;since=null}
  });
  const hiddenMs=()=>Math.round(hidden+(since!=null?performance.now()-since:0));
  // (The server takes up to 64 KB: what does not fit goes, the longest lists first.)
  const post=body=>{
    if(!local())return;
    let text=JSON.stringify({id,version,...body});
    for(const name of ['laps','batches','programs','steps'])if(text.length>60000&&body[name]){body={...body,[name]:'(zu lang)'};text=JSON.stringify({id,version,...body})}
    fetch('/api/start-report',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,body:text}).catch(()=>{});
  };
  let shownAt=null;
  return {
    // A step of the bar begins.
    step(label){
      const at=Math.round(performance.now());
      steps.push([label,at]);keep();post({step:label,at,hiddenMs:hiddenMs()});
    },
    // What is known while the start still runs (the driver, the links so far): kept only, the
    // latest replaces the one before.
    progress(extra={}){
      kept.progress={at:Math.round(performance.now()),hiddenMs:hiddenMs(),...extra};keep();
    },
    // The account of this start and of the one before on this machine, as a file's content.
    text(){return JSON.stringify({report:kept,previous},null,1)},
    benchmark(result){kept.benchmark=result;keep()},
    // The first frame is shown. extra: what the caller knows (driver, link batches and programs,
    // warm-up frames, the swarm).
    shown(extra={}){
      shownAt=performance.now();
      const body={shown:Math.round(shownAt),hiddenMs:hiddenMs(),automated:!!navigator.webdriver,
        view:[innerWidth,innerHeight,devicePixelRatio],query:location.search,...extra};
      kept.shown=body;keep();
      post({...body,steps,agent:navigator.userAgent,cores:navigator.hardwareConcurrency});
    },
    // The play account: frame(now, place, extra) once per frame after the first; extra() gives
    // what is sent along (quality, recordMB, the count of GL objects made). Sends every 30 s and at pagehide.
    play(extra=()=>({})){
      let account=makePlayAccount();
      const send=(final=false)=>{
        const summary=account.take();
        if(!summary)return;
        const body={kind:'play',final,since:Math.round(summary.from),automated:!!globalThis.navigator?.webdriver,
          view:globalThis.innerWidth?[innerWidth,innerHeight,devicePixelRatio]:null,hiddenMs:hiddenMs(),...summary.stats,...extra()};
        kept.play.push(body);if(kept.play.length>playKept)kept.play.shift();
        keep();post(body);
      };
      globalThis.addEventListener?.('pagehide',()=>send(true));
      return {
        frame(now,place){
          account.frame(now-(shownAt??now),place);
          if(account.span()>=30)send();
        },
        resume(){account=makePlayAccount()},
        send,
      };
    },
  };
}
// Frame intervals in a window: frame(t, [x,y,z]) with t in ms since the first frame; take() gives
// {from, stats} of the window so far and starts the next (null without an interval).
export function makePlayAccount(){
  let last=null,from=null,intervals=[],ends=[],first=null,place=null;
  return {
    frame(t,at){
      if(last!=null){intervals.push(t-last);ends.push(t)}
      else from=t;
      last=t;place=at??place;if(first==null&&at)first=at;
    },
    span(){return last!=null&&from!=null?(last-from)/1000:0},
    take(){
      if(!intervals.length)return null;
      const stats=frameStats(intervals,ends);
      stats.moved=first&&place?Math.round(Math.hypot(place[0]-first[0],place[1]-first[1],(place[2]??0)-(first[2]??0))):null;
      const out={from:from??0,stats};
      intervals=[];ends=[];from=last;first=place;
      return out;
    },
  };
}
// Median, 95th percentile and the longest of the intervals (ms), the five longest with the
// second they ended, the number of frames and the seconds they cover.
export function frameStats(intervals,ends=[]){
  const sorted=[...intervals].sort((a,b)=>a-b),at=q=>sorted[Math.min(sorted.length-1,Math.floor(q*sorted.length))];
  const order=intervals.map((v,i)=>i).sort((a,b)=>intervals[b]-intervals[a]).slice(0,5);
  const r=x=>Math.round(x*10)/10;
  return {frames:intervals.length,seconds:r(intervals.reduce((a,b)=>a+b,0)/1000),median:r(at(.5)),p95:r(at(.95)),longest:r(sorted.at(-1)),
    worst:order.map(i=>[r(intervals[i]),ends[i]!=null?r(ends[i]/1000):null])};
}
// Counts the GL objects a context creates (create… of this context, not of the prototype).
export function watchObjects(gl){
  const made={};
  if(!gl)return made;
  for(const name of ['createBuffer','createFramebuffer','createProgram','createQuery','createRenderbuffer','createSampler',
    'createShader','createTexture','createTransformFeedback','createVertexArray']){
    const f=gl[name]?.bind(gl);if(!f)continue;
    gl[name]=(...args)=>{const kind=name.slice(6);made[kind]=(made[kind]??0)+1;return f(...args)};
  }
  return made;
}
