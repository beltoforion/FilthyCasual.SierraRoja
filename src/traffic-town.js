import {gridX,gridY,coastRoad} from './regions.js';
import {random} from './cloud.js';

const nodes=gridY.flatMap(y=>gridX.map(x=>({x,y})));
const half=(gridX[1]-gridX[0])/2,radius=8,leg=half-radius,arc=radius*Math.PI/2;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const neighbours=nodes.map(p=>nodes.filter(q=>distance(p,q)===2*half));

// Each journey is made of half-block to half-block pieces. Their tails
// are straight, so changing the next turn never moves a car sideways.
export function townPath(index,blocked){
  const rand=random(719+index*1367);
  let from=nodes[index*7%nodes.length],via=neighbours[nodes.indexOf(from)][index%2];
  let to,start=0,length,ix,iy,ox,oy,turn,closed;
  function obstructed(q){
    const dx=(q.x-via.x)/(2*half),dy=(q.y-via.y)/(2*half);
    for(let d=8;d<=2*half;d+=8)if(blocked(via.x+dx*d+dy*1.95,via.y+dy*d-dx*1.95))return true;
    return false;
  }
  function choose(){
    const options=neighbours[nodes.indexOf(via)].filter(p=>p!==from);
    const open=options.filter(p=>!obstructed(p));
    closed=!open.length;
    const pool=closed?options:open;
    to=pool[Math.floor(rand(0,pool.length))];
    ix=(via.x-from.x)/(2*half);iy=(via.y-from.y)/(2*half);
    ox=(to.x-via.x)/(2*half);oy=(to.y-via.y)/(2*half);
    turn=ix*oy-iy*ox;
    length=turn?2*leg+arc:2*half;
  }
  choose();
  function plan(s){
    if(s>=start+length){
      start+=length;from=via;via=to;choose();
    }else if(s-start<leg-1.2&&(closed||obstructed(to)))choose();
  }
  function at(s){
    const d=s-start;
    if(!turn||d<=leg)return {x:via.x+(d-half)*ix,y:via.y+(d-half)*iy,nx:iy,ny:-ix};
    if(d>=leg+arc)return {x:via.x+(d-length+half)*ox,y:via.y+(d-length+half)*oy,nx:oy,ny:-ox};
    const a=(d-leg)/radius,c=Math.cos(a),b=Math.sin(a);
    return {x:via.x+radius*((b-1)*ix+(1-c)*ox),y:via.y+radius*((b-1)*iy+(1-c)*oy),
      nx:c*iy+b*oy,ny:-c*ix-b*ox};
  }
  return {at,plan,get length(){return length},get closedExit(){return closed}};
}

// A junction grants one car passage until its rear has left the crossing.
// Waiting drivers retain their place in the queue when an exit is full.
export function makeJunctions(north){
  const points=[...nodes,{x:coastRoad(0),y:0},{x:0,y:0},north].map(p=>({...p,queue:[]}));
  let time=0;
  function freeExit(c,cars,player){
    if(c.path.closedExit)return false;
    const p=c.path.at(c.s+c.dir*(c.range+10));
    const x=p.x+p.nx*c.dir*1.95,y=p.y+p.ny*c.dir*1.95;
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
        if(Math.abs(x)>22||Math.abs(y)>22)continue;
        const r=Math.hypot(x,y);
        if(r>22||(r>8.5&&x*c.sin+y*c.cos<0))continue;
        c.junction=j;c.range=r;
        if(j!==prev)c.arrived=time;
        j.queue.push(c);
        break;
      }
    }
    for(const j of points){
      if(j.owner?.junction===j&&(j.owner.range<9||freeExit(j.owner,cars,player)))continue;
      j.queue.sort((a,b)=>a.arrived-b.arrived||a.range-b.range);
      j.owner=j.queue.find(c=>c.range<9)||j.queue.find(c=>freeExit(c,cars,player));
    }
  };
}
