// One entry per damaged structure, including all spans of a bridge. Durations
// are in simulation seconds. No timers, scene objects or meshes per house.
const keyOf=b=>b[5]===undefined?b.slice(0,4).join(','):'group:'+b[5];

export function makeRebuilding(route,paint){
  const jobs=new Map(),finished=new Set(),groups=new Map();
  let time=0,queue=null;
  function sync(boxes){
    groups.clear();
    for(const box of boxes){
      const key=keyOf(box);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(box);
    }
    for(const [key,job] of jobs)show(key,job);
  }
  function show(key,job){
    for(const b of groups.get(key)??[]){
      const z=route.surface?.((b[0]+b[2])/2,(b[1]+b[3])/2)??0;
      // Ruin, three clearance passes, then build from the foot to the ridge.
      const ceiling=job.stage<4?null:z+.45+((b[4]??z+6)-z)*(job.stage-4)/24;
      paint(b,job.stage,ceiling);
    }
  }
  function damage(box,replay=false){
    const key=keyOf(box),old=jobs.get(key);
    if(replay&&(finished.has(key)||old))return;
    if(old&&old.elapsed===0)return;
    finished.delete(key);
    const job={elapsed:0,last:time,stage:0};
    jobs.set(key,job);
    show(key,job);
  }
  function blocked(b,vehicle){
    const [x0,y0,x1,y1]=b,cx=(x0+x1)/2,cy=(y0+y1)/2;
    if(vehicle&&vehicle.x>x0-5&&vehicle.x<x1+5&&vehicle.y>y0-5&&vehicle.y<y1+5)return true;
    const storm=route.stormFoot;
    if(storm&&Math.hypot(storm.x-cx,storm.y-cy)<150)return true;
    if(route.lava?.coversBuilding?.(b))return true;
    for(const [x,y] of [[cx,cy],[x0,y0],[x1,y1],[x1,y0],[x0,y1]]){
      if(route.tsunami?.levelAt(x,y)!=null||route.fire?.burning&&route.fire.stateAt(x,y).burning)return true;
      if(Math.abs(route.impacts.craterHeight(x,y))>.65||Math.abs(route.lava?.height(x,y)??0)>.2)return true;
    }
    return false;
  }
  function step(dt,vehicle){
    time+=dt;
    if(!jobs.size)return;
    // At most one site per frame. With many ruins, use actual elapsed time
    // since the previous visit, so the queue does not slow the work down.
    queue??=jobs.entries();
    const item=queue.next();
    if(item.done){queue=null;return}
    const [key,job]=item.value,parts=groups.get(key);
    if(time-job.last<2||!parts)return;
    const delta=time-job.last;job.last=time;
    if(parts.some(b=>blocked(b,vehicle)))return;
    job.elapsed+=delta;
    const b=parts[0],area=(b[2]-b[0])*(b[3]-b[1]);
    const minutes=job.elapsed/(60*Math.min(2,Math.max(.8,.72+Math.sqrt(area*parts.length)*.03)));
    const stage=minutes<5?0:minutes<15?1+Math.floor((minutes-5)*.3):
      minutes<55?4+Math.floor((minutes-15)*.6):28;
    if(stage===job.stage)return;
    job.stage=stage;
    show(key,job);
    if(stage===28){
      jobs.delete(key);finished.add(key);
      for(const box of parts)route.lava?.restoreWall?.(box);
    }
  }
  function clear(){jobs.clear();finished.clear();queue=null;time=0}
  function restore(data){
    time=data.time;
    for(const key of data.finished)finished.add(key);
    for(const [key,elapsed,stage] of data.jobs)jobs.set(key,{elapsed,stage,last:time});
    if(groups.size)for(const [key,job] of jobs)show(key,job);
  }
  function save(){
    return {time,finished:[...finished],jobs:Array.from(jobs,([key,j])=>[key,j.elapsed,j.stage])};
  }
  return {sync,damage,step,clear,save,restore,get time(){return time},get size(){return jobs.size}};
}
