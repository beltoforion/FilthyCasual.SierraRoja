import {clamp,random} from './cloud.js';

export const warmupSeconds=3,trafficSeed=719;
export function benchmarkRandom(){
  const rng=random(trafficSeed);
  return ()=>rng(0,1);
}

export function circuitStart(route){
  const {x,y,nx,ny}=route.at(0);
  return {x,y,angle:Math.atan2(-ny,nx),mode:0,weather:'day'};
}

// Control only the pedals and steering. The game's 120 Hz physics moves the car.
// Project each short step onto the circuit tangent so crossings and the seam at
// the finish line cannot snap progress to a different road or back to zero.
export function makeCircuitDriver(route,traffic){
  let metres=0,steps=0,failure=null;
  const warmup=warmupSeconds*120;
  const parked={gas:false,brake:false,steer:0,hand:true};
  return {
    get progress(){return clamp(metres/route.length,0,1)},
    get failure(){return failure},
    get warmup(){return Math.max(0,Math.ceil((warmup-steps)/120))},
    get physicsSteps(){return Math.max(0,steps-warmup)},
    input(car){
      if(failure||metres>=route.length)return parked;
      // Keep traffic in phase with the car, even when a frame covers several
      // physics steps. Use the same traffic interval as a 60 FPS game.
      if(steps%2===0)traffic.step(1/60,car);
      if(steps++<warmup)return parked;
      const p=route.at(metres);
      const gap=Math.hypot(car.x-p.x,car.y-p.y);
      if(gap>8||car.recovered||car.afloat){
        const reason=car.recovered?'Vehicle recovered':car.afloat?'Vehicle afloat':'Car left the circuit';
        failure=reason+' at '+Math.floor(100*this.progress)+'% ('+Math.round(metres)+' m)';
        return parked;
      }
      metres+=(car.y-p.y)*p.nx-(car.x-p.x)*p.ny;
      if(metres>=route.length)return parked;
      // A longer sight line cuts across the grader's lane on the opening bend.
      const goal=route.at(metres+6+.32*car.speed);
      const turn=Math.atan2(goal.x-car.x,goal.y-car.y)-car.angle;
      // Brake before the tight bends. Allow 12 m/s² lateral acceleration and
      // 9 m/s² braking, leaving 12 m for steering and suspension response.
      let pace=50;
      for(let d=0;d<=140;d+=6){
        const curvature=Math.abs(route.at(metres+d).curvature);
        pace=Math.min(pace,Math.sqrt(12/Math.max(.0001,curvature)+18*Math.max(0,d-12)));
      }
      return {gas:car.speed<pace,brake:car.speed>pace+2,hand:false,
        steer:clamp(2.4*Math.atan2(Math.sin(turn),Math.cos(turn)),-1,1)};
    }
  };
}

// A steady 60 FPS scores 1000. Include the slower frames as well as throughput.
// Use unrounded intervals for the score, rounding only for display.
export function lapScore(intervals){
  const sorted=intervals.slice().sort((a,b)=>a-b);
  const frames=sorted.length,duration=intervals.reduce((sum,ms)=>sum+ms,0);
  const mean=duration/frames,p95=sorted[Math.ceil(.95*frames)-1];
  const score=Math.round(1000*(1000/60)/(.8*mean+.2*p95));
  return {score,frames,duration,fps:1000/mean,p95,longest:sorted.at(-1)};
}

// Include the interval after the frame that crossed the finish line. Count
// actual displayed-frame intervals even when the game caps a simulation step.
export function makeLapTimer(route,zoneName){
  let last;
  const intervals=[],samples=[];
  return (now,complete,metres,car)=>{
    if(last!==undefined&&now>last){
      intervals.push(now-last);
      // At the next animation callback the car is still at the position drawn
      // in the preceding frame. Keep the full wall time, even after a stall.
      if(route)samples.push([now-last,metres,car.x,car.y]);
    }
    last=now;
    if(!complete)return null;
    const result=lapScore(intervals);
    if(route)Object.assign(result,lapProfile(samples,route.length,zoneName));
    return result;
  };
}

// Work out names, percentiles and export precision only after the timed lap.
// Merge a short tail into the last section so it cannot dominate the ranking.
export function lapProfile(samples,length,zoneName){
  const count=Math.max(1,Math.round(length/100)),groups=Array.from({length:count},()=>[]);
  const round=n=>Math.round(n*100)/100;
  let elapsed=0;
  const trace=samples.map(([ms,s,x,y],i)=>{
    const index=clamp(Math.floor(s/100),0,count-1);
    groups[index].push(i);
    elapsed+=ms;
    return [round(elapsed),round(ms),round(s),round(x),round(y)];
  });
  const sections=[];
  for(const [index,indices] of groups.entries()){
    if(!indices.length)continue;
    const from=index*100,to=index===count-1?round(length):from+100;
    const {fps,p95,longest,frames,duration}=lapScore(indices.map(i=>samples[i][0]));
    const worst=indices.find(i=>samples[i][0]===longest);
    const distanceToMiddle=i=>Math.abs(samples[i][1]-(from+to)/2);
    const middle=indices.reduce((a,b)=>distanceToMiddle(a)<distanceToMiddle(b)?a:b);
    const [,,x,y]=samples[middle];
    sections.push({from,to,zone:zoneName(x,y),frames,firstFrame:indices[0]+1,startMs:trace[indices[0]-1]?.[0]??0,
      duration:round(duration),fps:round(fps),p95:round(p95),longest:round(longest),worstFrame:worst+1,
      x:round(samples[worst][2]),y:round(samples[worst][3])});
  }
  return {sections,frameColumns:['elapsedMs','frameMs','metres','x','y'],frameSamples:trace};
}
