// Keep the normal integration limits even at high playback rates. Yield
// to the renderer when a heavy wave or eruption eats the frame budget.
// No backlog: lowering the rate or closing a dialog takes effect at once.
export function makeTimeLapse(clock=()=>performance.now()){
  let rate=1,lastFast=10,elapsed=0,advanced=0,actual=1;
  function set(value){
    if(!Number.isFinite(value)||value<1||value>60)return;
    rate=value;
    if(rate>1)lastFast=rate;
    elapsed=advanced=0;actual=rate;
  }
  function frame(seconds,step,waiting=false){
    const start=clock();
    let remaining=Math.min(.1,seconds)*rate,total=0;
    // Finish a sliced update before accepting another accelerated tick.
    // A zero-time frame still polls the camera, draws and services water.
    if(waiting&&rate>1){step(0);remaining=0}
    while(remaining>1e-8){
      const dt=Math.min(.1,remaining);
      const busy=step(dt)===false;
      total+=dt;remaining-=dt;
      if(busy||remaining>1e-8&&clock()-start>=12)break;
    }
    elapsed+=seconds;advanced+=total;
    if(elapsed>=.85){
      actual=advanced/elapsed;
      elapsed=advanced=0;
    }
    return total;
  }
  return {frame,set,toggle:()=>set(rate===1?lastFast:1),get rate(){return rate},get actual(){return actual}};
}
