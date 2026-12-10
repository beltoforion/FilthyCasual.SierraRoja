// A drive without a driver, for measuring in the browser the game is played in
// (start-report.js): the address ?drive=<seconds> lets the car stand for a moment, follow
// the road it stands on for that many seconds, stop and stand again. Every such drive takes
// the same way, so the frame times of two versions can be compared without anybody at the keys.
//
// makeTestDrive(route,{seconds,wait,rest,cruise}) gives drive(vehicle,t): the input of the
// frame at t seconds after the game showed ({gas,brake,hand,steer}), with phase
// ('wait','drive','stop','rest','done'). The road is the nearest one that is not a lane,
// taken in the direction the car faces; a closed road is driven round, an open one to its
// end, where the drive goes on along the nearest other road within reach, if there is one.
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function makeTestDrive(route,{seconds=90,wait=12,rest=12,cruise=17}={}){
  let line=null,closed=false,at=0,phase='wait',stopped=null,current=null;
  // The road and the direction along it, from where the car stands; not the road `but`, and
  // none farther off than `reach` metres.
  function choose(v,but=null,reach=Infinity){
    let best=reach*reach,road=null,index=0;
    for(const r of route.roads??[]){
      if(r.lane||r===but)continue;
      const pts=r.points,n=pts.length;
      for(let i=0;i<(r.closed?n:n-1);i++){
        const a=pts[i],b=pts[(i+1)%n],dx=b[0]-a[0],dy=b[1]-a[1],len2=dx*dx+dy*dy||1;
        const t=clamp(((v.x-a[0])*dx+(v.y-a[1])*dy)/len2,0,1),d=(v.x-a[0]-t*dx)**2+(v.y-a[1]-t*dy)**2;
        if(d<best){best=d;road=r;index=i}
      }
    }
    if(!road)return false;
    const pts=road.points,n=pts.length,a=pts[index],b=pts[(index+1)%n];
    const along=(b[0]-a[0])*Math.sin(v.angle)+(b[1]-a[1])*Math.cos(v.angle);
    closed=!!road.closed;current=road;
    // The points in driving order, beginning with the segment the car stands on.
    if(along>=0)line=closed?[...pts.slice(index),...pts.slice(0,index)]:pts.slice(index);
    else{
      const back=[...pts].reverse(),j=n-2-index;
      line=closed?[...back.slice((j+n)%n),...back.slice(0,(j+n)%n)]:back.slice(Math.max(0,j));
    }
    at=0;
    return line.length>1;
  }
  const point=i=>closed?line[((i%line.length)+line.length)%line.length]:line[clamp(i,0,line.length-1)];
  // The point of the road `ahead` metres beyond the car's place on it; null at the end of an open road.
  function target(v,ahead){
    // The segment the car is on: forwards from the last one, never back.
    for(let step=0;step<40;step++){
      const a=point(at),b=point(at+1),dx=b[0]-a[0],dy=b[1]-a[1],len2=dx*dx+dy*dy||1;
      const t=((v.x-a[0])*dx+(v.y-a[1])*dy)/len2;
      if(t<=1||(!closed&&at>=line.length-2))break;
      at++;
    }
    const a=point(at),b=point(at+1),dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
    let left=ahead+clamp(((v.x-a[0])*dx+(v.y-a[1])*dy)/len,0,len),i=at;
    for(let guard=0;guard<400;guard++){
      const p=point(i),q=point(i+1),l=Math.hypot(q[0]-p[0],q[1]-p[1]);
      if(left<=l||(!closed&&i>=line.length-2)){
        if(left>l&&!closed)return {x:q[0],y:q[1],end:true};
        const s=l?left/l:0;
        return {x:p[0]+(q[0]-p[0])*s,y:p[1]+(q[1]-p[1])*s,end:false};
      }
      left-=l;i++;
    }
    return null;
  }
  return function drive(v,t){
    const idle={gas:false,brake:false,hand:false,steer:0,phase};
    if(phase==='done')return idle;
    if(t<wait)return idle;
    if(phase==='wait'){phase=choose(v)?'drive':'rest';stopped=t}
    if(phase==='drive'){
      const speed=v.speed??0,goal=target(v,7+Math.abs(speed)*.7);
      const gone=!closed&&goal?.end&&Math.hypot(goal.x-v.x,goal.y-v.y)<10;
      if(!goal||t>=wait+seconds||(gone&&!choose(v,current,45)))phase='stop';
      else if(gone)return {gas:false,brake:speed>6,hand:false,steer:0,phase};
      else{
        const turn=wrap(Math.atan2(goal.x-v.x,goal.y-v.y)-v.angle);
        const pace=cruise/(1+2.2*Math.abs(turn));
        return {gas:speed<pace,brake:speed>pace+3,hand:false,steer:clamp(turn*2.4,-1,1),phase};
      }
    }
    if(phase==='stop'){
      if(Math.abs(v.speed??0)>.4)return {gas:false,brake:true,hand:false,steer:0,phase};
      phase='rest';stopped=t;
    }
    if(phase==='rest'&&t-stopped>=rest)phase='done';
    return {...idle,hand:phase!=='done',phase};
  };
}
// The seconds of ?drive=…, or null: a number from 10 to 900.
export function driveSeconds(search){
  const value=new URLSearchParams(search??'').get('drive');
  if(value==null)return null;
  const n=Number(value||90);
  return Number.isFinite(n)?clamp(n,10,900):null;
}
// A series of drives: ?then=<address> names the page to open when this drive is done (each
// page of the series carries the rest in its own then). Only pages of this machine are taken.
export function driveNext(search){
  const next=new URLSearchParams(search??'').get('then');
  if(!next)return null;
  try{
    const url=new URL(next);
    return url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)?url.href:null;
  }catch{return null}
}
