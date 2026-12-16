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
export function makeCircuitDriver(route){
  let metres=0;
  const parked={gas:false,brake:false,steer:0,hand:true};
  return {
    get progress(){return clamp(metres/route.length,0,1)},
    input(car){
      const p=route.at(metres);
      metres+=(car.y-p.y)*p.nx-(car.x-p.x)*p.ny;
      if(Math.hypot(car.x-p.x,car.y-p.y)>8||car.recovered||car.afloat)
        throw Error('Car left the circuit');
      if(metres>=route.length)return parked;
      const goal=route.at(metres+7+.36*car.speed);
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
export function makeLapTimer(){
  let last;
  const intervals=[];
  return (now,complete)=>{
    if(last!==undefined&&now>last)intervals.push(now-last);
    last=now;
    return complete?lapScore(intervals):null;
  };
}
