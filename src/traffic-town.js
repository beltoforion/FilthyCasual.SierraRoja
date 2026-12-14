// A junction grants one car passage until its rear has left the crossing.
// Waiting drivers retain their place in the queue when an exit is full.
export function makeJunctions(nodes){
  const points=nodes.map(p=>({...p,queue:[]}));
  let time=0;
  function freeExit(c,cars,player){
    if(c.path.closedExit)return false;
    const p=c.path.at(c.s+c.dir*(c.range+10));
    const offset=c.path.onLane?0:c.dir*1.95;
    const x=p.x+p.nx*offset,y=p.y+p.ny*offset;
    const full=v=>v!==c&&Math.abs(v.speed)<1&&Math.hypot(x-v.x,y-v.y)<5.8&&
      (v===player||c.dir*(v.cos*p.nx-v.sin*p.ny)>.6);
    return !full(player)&&!cars.some(full);
  }
  return function reserve(cars,player,dt){
    time+=dt;
    for(const j of points)j.queue.length=0;
    for(const c of cars){
      const prev=c.junction;
      c.junction=null;
      for(const j of points){
        const x=j.x-c.x,y=j.y-c.y;
        if(Math.abs(x)>29||Math.abs(y)>29)continue;
        const r=Math.hypot(x,y);
        if(r>29||(r>8.5&&x*c.sin+y*c.cos<0&&!(j.owner===c&&r<10)))continue;
        if(r>22&&c.speed<11&&j!==prev)continue;
        c.junction=j;c.range=r;
        if(j!==prev)c.arrived=time;
        j.queue.push(c);
        break;
      }
    }
    for(const j of points){
      if(j.owner?.junction===j&&(j.owner.range<10||freeExit(j.owner,cars,player)))continue;
      j.queue.sort((a,b)=>a.arrived-b.arrived||a.range-b.range);
      j.owner=j.queue.find(c=>c.range<9)||j.queue.find(c=>freeExit(c,cars,player));
    }
  };
}
