import {makePath,gridX,gridY} from './regions.js';

const lane=1.95;

// Split each road where another road ends on it, including T junctions.
// The city grid has explicit vertices at its through crossings. Merely
// passing over another road on a deck does not create an exit.
export function makeNetwork(roads,blocked,random=Math.random){
  const nodes=[],edges=[],cuts=roads.map(()=>[]);
  function anchor(x,y){
    let node=nodes.find(p=>Math.hypot(x-p.x,y-p.y)<8);
    if(!node)nodes.push(node={x,y,exits:[]});
    for(const [i,r] of roads.entries()){
      let nearest=4.5,s;
      for(const a of r.segments){
        const dx=node.x-a.x,dy=node.y-a.y;
        if(Math.abs(dx)>Math.abs(a.dx)+5||Math.abs(dy)>Math.abs(a.dy)+5)continue;
        const t=Math.max(0,Math.min(1,(a.dx*dx+a.dy*dy)/(a.len*a.len)));
        const d=Math.hypot(dx-t*a.dx,dy-t*a.dy);
        if(d<nearest){nearest=d;s=a.start+t*a.len}
      }
      if(s!=null&&!cuts[i].some(c=>c.node===node))cuts[i].push({s,node});
    }
  }
  for(const r of roads){
    if(r.closed)continue;
    anchor(...r.points[0]);anchor(...r.points.at(-1));
  }
  for(const x of gridX)for(const y of gridY)anchor(x,y);
  function connect(road,a,b){
    const steps=Math.round(b.s-a.s);
    if(steps<24)return;
    const points=Array.from({length:steps+1},(_,i)=>{
      const p=i===0?a.node:i===steps?b.node:road.at(a.s+(b.s-a.s)*i/steps);
      return [p.x,p.y];
    });
    // Fit the lane to the actual road width. Use the same offset for
    // probing obstacles and driving the curve.
    const offset=Math.min(lane,(road.lane?.half??road.halfWidth??4.42)-.95);
    const f={offset,from:a.node,to:b.node,road,points,length:steps},r={offset,from:b.node,to:a.node,road,points:points.slice().reverse(),length:steps};
    f.reverse=r;r.reverse=f;
    a.node.exits.push(f);b.node.exits.push(r);edges.push(f,r);
  }
  for(const [i,road] of roads.entries()){
    const list=cuts[i].sort((a,b)=>a.s-b.s);
    if(road.closed&&list.length)list.push({...list[0],s:list[0].s+road.length});
    for(let j=1;j<list.length;j++){
      let a=list[j-1];const b=list[j];
      // Intermediate destinations make long roads useful even without exits.
      const count=Math.ceil((b.s-a.s)/240),step=(b.s-a.s)/count;
      for(let m=1;m<count;m++){
        const s=a.s+step,{x,y}=road.at(s),node={x,y,exits:[]};
        nodes.push(node);connect(road,a,{s,node});a={s,node};
      }
      connect(road,a,b);
    }
  }
  let now=0;
  function passable(edge){
    if(now<edge.expires)return edge.open;
    edge.expires=now+.9;
    for(let i=0;;i=Math.min(edge.length,i+3)){
      if(blocked(...point(edge,i)))return edge.open=false;
      if(i===edge.length)break;
    }
    return edge.open=true;
  }
  // Intermediate destinations aren't escape routes. Check the road as
  // far as the next real choice before sending more cars down it.
  function open(first){
    let edge=first;
    for(let n=0;n<=edges.length;n++){
      if(!passable(edge))return false;
      const exits=edge.to.exits;
      if(exits.length!==2)return true;
      edge=exits[0]===edge.reverse?exits[1]:exits[0];
      if(edge===first)break;
    }
    return true;
  }
  // Search directed edges so the available turns depend on the approach.
  // Very acute forks need a different approach or a turnaround at the end.
  function trip(incoming,goal){
    const dist=new Map([[incoming,0]]),via=new Map(),pending=new Set([incoming]),reached=new Map();
    while(pending.size){
      let u;
      for(const p of pending)if(!u||dist.get(p)<dist.get(u))u=p;
      pending.delete(u);
      if(!reached.has(u.to))reached.set(u.to,u);
      if(u.to===goal)break;
      for(const e of u.to.exits){
        if(u.to.exits.length>1&&(e===u.reverse||alignment(u,e)<-.37))continue;
        const d=dist.get(u)+e.length;
        if(d>=(dist.get(e)??Infinity)||!open(e))continue;
        dist.set(e,d);via.set(e,u);pending.add(e);
      }
    }
    reached.delete(incoming.to);
    if(!reached.has(goal)){
      const choices=[...reached.keys()];
      goal=choices[Math.floor(random()*choices.length)];
    }
    const path=[];
    for(let e=reached.get(goal);e&&e!==incoming;e=via.get(e))path.push(e);
    return {path,goal};
  }
  function drive(first){
    let incoming=first,journey=trip(first),start=0,part,exit,closed=false,arrivals=0,arriving=null,retry=0;
    function planTurn(){
      if(journey.goal===incoming.to){
        arriving=journey.goal;
        journey=trip(incoming);
      }else if(!journey.path.length||!open(journey.path.at(-1)))journey=trip(incoming,journey.goal);
      if(!journey.path.length&&open(incoming.reverse)){
        journey={goal:incoming.from,path:[incoming.reverse]};
      }
      closed=!journey.path.length;retry=now+1;
      exit=journey.path.pop()??incoming.reverse;
      part=turn(incoming,exit);
    }
    planTurn();
    function plan(s){
      if(s>=start+part.length){
        start+=part.length;incoming=exit;planTurn();
      }
      if(arriving&&s-start>=part.via){
        arrivals++;arriving=null;
      }
      if(!part.returning&&(closed?now>=retry:s-start<part.via-18&&!open(exit)))planTurn();
    }
    // Water can cut the current edge after the car has entered it. Join
    // the opposite lane from the exact stopped position, then rejoin the
    // usual routing at the midpoint of the remaining dry road.
    function turnBack(s,clear){
      if(part.returning||part.tight&&Math.abs(s-start-part.via)<10)return false;
      const p=part.at(s-start);
      const edge=s-start<part.via?incoming:exit;
      let end=0,best=Infinity;
      for(const [i,[x,y]] of edge.points.entries()){
        const d=(p.x-x)**2+(p.y-y)**2;
        if(d<best){best=d;end=i}
      }
      let reverse=edge;
      const lane=edge.points.slice(0,end+1).reverse();
      // Just beyond a virtual waypoint we can still turn onto the
      // previous stretch of the same continuous road.
      if(end<12){
        if(edge!==exit||incoming.to.exits.length!==2||incoming.road!==exit.road||incoming.reverse===exit)return false;
        reverse=incoming;
        lane.push(...incoming.reverse.points.slice(1));
        end=lane.length-1;
      }
      const back={from:edge.to,to:reverse.from,reverse,road:edge.road,offset:edge.offset,length:end,points:lane};
      const [x,y]=point(back,0),points=[];
      for(let i=0;i<=12;i++){
        const a=i*Math.PI/12,t=(1-Math.cos(a))/2,d=edge.offset*Math.sin(a);
        const u=p.x+(x-p.x)*t-p.ny*d,v=p.y+(y-p.y)*t+p.nx*d;
        if(blocked(u,v)||!clear(u,v))return false;
        points.push([u,v]);
      }
      if(!open(back))return false;
      // Keep the remaining samples beyond the midpoint for wheelbase
      // and braking lookahead, including a step that crosses the join.
      for(let i=1;i<=end;i++)points.push(point(back,i));
      const curve=makePath(points);
      part={...curve,length:curve.segments[12+Math.floor(end/2)].start,
        via:curve.segments[6].start,returning:true,arc:curve.segments[12].start};
      start=s;exit=back;closed=false;arriving=null;journey.path=[];
      return true;
    }
    return {plan,turnBack,turning:s=>part.returning&&s-start<part.arc,onLane:true,at:s=>part.at(s-start),get length(){return part.length},get closedExit(){return closed},get stop(){return start+Math.max(0,part.via-18)},
      get goal(){return arriving??journey.goal},get arrivals(){return arrivals},
      crawl:(x,y)=>part.returning?Math.hypot(part.points[0][0]-x,part.points[0][1]-y)<6:
        part.tight&&Math.hypot(incoming.to.x-x,incoming.to.y-y)<8};
  }
  return {edges,nodes,drive,step(dt){now+=dt}};
}

function point(edge,i){
  const p=edge.points,[x,y]=p[i],[u,v]=p[Math.max(0,i-3)],[r,s]=p[Math.min(i+3,edge.length)];
  const scale=edge.offset/(Math.hypot(s-v,r-u)||1);
  return [x+scale*(s-v),y-scale*(r-u)];
}

function alignment(a,b){
  const [x,y]=a.points.at(-1),[u,v]=a.points.at(-12),[r,s]=b.points[11];
  return ((x-u)*(r-x)+(y-v)*(s-y))/(Math.hypot(x-u,y-v)*Math.hypot(r-x,s-y)||1);
}

// Build the actual driving line between the midpoints of two edges.
// Smooth the lane before sampling heading. Offsetting a centreline after
// a sharp turn can fold the inside lane back over itself.
function turn(a,b){
  a.turns??=new Map();
  if(a.turns.has(b))return a.turns.get(b);
  const dot=alignment(a,b),tight=dot<.35;
  const half=Math.min(b===a.reverse?10:6,Math.floor(Math.min(a.length,b.length)/3));
  const p=[];
  for(let i=0;i<=a.length-half;i++)p.push(point(a,i));
  const mid=p.length+half-1;
  if(b===a.reverse){
    const [x,y]=a.points.at(-1),[u,v]=a.points.at(-1-half);
    const heading=Math.atan2(y-v,x-u),cs=Math.cos(heading),sn=Math.sin(heading);
    const radius=Math.min(3.1,a.offset+1.25);
    for(let i=1;i<half*2;i++){
      const t=i/half-1,theta=Math.min(1,Math.abs(t)*2)*Math.PI/2;
      const along=-radius-1+radius*Math.cos(theta)-Math.max(0,2*Math.abs(t)-1)*(half-radius-1);
      const side=Math.sign(t)*Math.sin(theta)*(radius+(a.offset-radius)*Math.max(0,2*Math.abs(t)-1));
      p.push([x+cs*along-sn*side,y+sn*along+cs*side]);
    }
  }else{
    // Round the corner through the actual junction, retaining enough
    // radius on the inside lane to keep the direction continuous.
    const left=p.at(-1),right=point(b,half),l=p.at(-4),h=point(b,half+3);
    const reach=half*(dot<.5 ? .59 : .36);
    const control=(p,q)=>{
      const d=reach/(Math.hypot(p[0]-q[0],p[1]-q[1])||1);
      return p.map((v,k)=>v+(v-q[k])*d);
    };
    const c=control(left,l),d=control(right,h);
    for(let i=1;i<half*2;i++){
      const t=i/(half*2),w=1-t;
      p.push(left.map((z,k)=>w*w*w*z+3*w*w*t*c[k]+3*w*t*t*d[k]+t*t*t*right[k]));
    }
  }
  for(let i=half;i<=b.length;i++)p.push(point(b,i));
  for(let k=0;k<12;k++){
    const old=p.slice();
    for(let i=1;i<p.length-1;i++){
      const l=old[i-1],m=old[i],r=old[i+1];
      p[i]=[(l[0]+2*m[0]+r[0])/4,(l[1]+2*m[1]+r[1])/4];
    }
  }
  const from=Math.floor(a.length/2),to=a.length+Math.floor(b.length/2);
  const curve=makePath(p),offset=curve.segments[from].start;
  const result={tight,at:s=>curve.at(offset+s),via:curve.segments[mid].start-offset,length:curve.segments[to].start-offset};
  a.turns.set(b,result);return result;
}
