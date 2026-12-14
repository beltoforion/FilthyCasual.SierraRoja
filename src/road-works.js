// Centimetre-scale corrections on metre-spaced terrain samples, stored only
// where a grader has worked. Adjacent patches share their edge samples.
import {tsunamiGrid} from './tsunami-flow.js';
import {clamp} from './cloud.js';
import {facePath,quayPoint,molePath,pierPath,mole,pier} from './harbour.js';
import {smooth} from './regions.js';
const {nx,ny,x0,y0,dx}=tsunamiGrid,side=dx+1;
const width=road=>road.lane?.half??road.halfWidth??4.42;

// Keep the original pairs (height correction, swept) for existing saves.
// Only resurfaced tiles append (half width, signed offset, dash phase, lava height).
export const pavingOffset=side*side*2;
export function makeEarthworks(onNode){
  const tiles=new Map(),dirty=new Set(),sealed=new Set();
  function write(x,y,z,clean,paving){
    const u=(x-x0)/dx,v=(y-y0)/dx;
    for(let i=Math.ceil(u)-1;i<=u;i++)for(let j=Math.ceil(v)-1;j<=v;j++){
      if(i<0||j<0||i>=nx||j>=ny)continue;
      const k=i+j*nx;
      let tile=tiles.get(k);
      if(!tile||paving&&tile.length===pavingOffset){
        const next=new Float32Array(paving?pavingOffset*3:pavingOffset);
        if(tile)next.set(tile);
        tiles.set(k,tile=next);
      }
      const at=2*((x-x0-i*dx)+side*(y-y0-j*dx));
      if(paving){
        tile.set(paving,pavingOffset+2*at);
        sealed.add(k);
      }
      tile[at]=z;
      if(clean)tile[at+1]=1;
      dirty.add(k);
    }
    if(Number.isInteger(u)&&Number.isInteger(v))onNode(u,v);
  }
  function sample(x,y,channel=0){
    if(!tiles.size)return 0;
    const u=(x-x0)/dx,v=(y-y0)/dx,i=Math.floor(u),j=Math.floor(v);
    const tile=tiles.get(i+j*nx);
    if(!tile||i<0||i>=nx||j<0||j>=ny)return 0;
    const a=x-x0-i*dx,b=y-y0-j*dx,s=Math.floor(a),t=Math.floor(b);
    const k=2*(s+t*side)+channel,l=k+2*side;
    return (1-b+t)*((1-a+s)*tile[k]+(a-s)*tile[k+2])+(b-t)*((1-a+s)*tile[l]+(a-s)*tile[l+2]);
  }
  function paved(x,y){
    if(!sealed.size)return false;
    const i=Math.floor((x-x0)/dx),j=Math.floor((y-y0)/dx),key=i+j*nx;
    if(i<0||i>=nx||j<0||j>=ny||!sealed.has(key))return false;
    const tile=tiles.get(key),u=x-x0-i*dx,v=y-y0-j*dx;
    const a=Math.floor(u),b=Math.floor(v),fx=u-a,fy=v-b;
    const k=pavingOffset+4*(a+b*side),l=k+4*side;
    const read=n=>(1-fy)*((1-fx)*tile[k+n]+fx*tile[k+n+4])+fy*((1-fx)*tile[l+n]+fx*tile[l+n+4]);
    const half=read(0);
    return half>1&&Math.abs(read(1))<=half;
  }
  function bury(lava){
    let changed=false;
    for(const key of sealed){
      const tile=tiles.get(key),left=x0+key%nx*dx,bottom=y0+Math.floor(key/nx)*dx;
      let remains=false;
      for(let k=pavingOffset;k<tile.length;k+=4){
        if(!tile[k])continue;
        const a=(k-pavingOffset)/4,x=left+a%side,y=bottom+Math.floor(a/side);
        if(lava.molten(x,y)||lava.map.height(x,y)>tile[k+3]+.12){
          tile.fill(0,k,k+4);
          dirty.add(key);changed=true;
        }else remains=true;
      }
      if(!remains)sealed.delete(key);
    }
    return changed;
  }
  function restore(saved){
    tiles.clear();dirty.clear();sealed.clear();
    for(const [k,t] of saved??[]){
      tiles.set(k,t);dirty.add(k);
      if(t.length>pavingOffset)sealed.add(k);
    }
  }
  return {sample,tiles,dirty,restore,write,paved,bury};
}

export function harbourLanes(){
  const strip=(path,halfWidth,at=path.at)=>({deck:true,length:path.len,halfWidth,at});
  return [strip(molePath,mole.half),strip(pierPath,pier.half),
    ...[3.1,9.7,16.3,22.9].map(back=>strip(facePath,3.3,s=>quayPoint(s,back)))];
}
function usable(route,x,y){
  const w=route.hydrology;
  return !w.wetAt(x,y)&&!route.lava?.molten?.(x,y)&&route.decks?.height(x,y)==null;
}

// A flow can split around a short stretch of undamaged gravel. Join the
// two cuts along this road, using the original deposit as the endpoint
// so successive passes cannot extend the asphalt indefinitely.
function inFlow(lava,p,margin){
  const box=lava?.rect;
  return lava?.active&&(!box||p.x>=box[0]-margin&&p.x<=box[2]+margin&&p.y>=box[1]-margin&&p.y<=box[3]+margin);
}
function connectCuts(lava,road,s,p,half){
  if(road.deck||!inFlow(lava,p,half+2))return false;
  const maxGap=24;
  let remaining=maxGap;
  for(const dir of [-1,1]){
    let d=1;
    for(;d<=remaining;d++){
      const t=s+dir*d;
      if(t<0||t>road.length)return false;
      const q=road.at(t);
      if(lava.height(q.x,q.y)>.025||lava.height(q.x+q.nx*half,q.y+q.ny*half)>.025||
          lava.height(q.x-q.nx*half,q.y-q.ny*half)>.025)break;
    }
    if(d>remaining)return false;
    remaining-=d;
  }
  return true;
}

// Check the whole tool footprint before making any change. Never lower
// a dry road into a water column or grade the bed below a bridge.
export function gradeSection(route,road,s){
  const w=route.hydrology,p=road.at(s),half=width(road),reach=half+3;
  const cuts=[],lava=route.lava?.map;
  let resurface=false;
  for(let n=-Math.ceil(half);n<=Math.ceil(half);n++){
    const d=clamp(n,-half,half);
    const x=p.x+p.nx*d,y=p.y+p.ny*d;
    if(road.deck&&route.harbour.deck(x,y)==null)continue;
    if(!usable(route,x,y))return false;
    if(!road.deck&&lava?.active&&lava.height(x,y)>.025)resurface=true;
  }
  const z=route.ground(p.x,p.y),q=road.at(Math.min(road.length,s+1)),r=road.at(Math.max(0,s-1));
  const slope=(route.ground(q.x,q.y)-route.ground(r.x,r.y))/Math.max(.5,Math.hypot(q.x-r.x,q.y-r.y));
  for(let y=Math.floor(p.y-reach);y<=p.y+reach;y++)for(let x=Math.floor(p.x-reach);x<=p.x+reach;x++){
    const along=(y-p.y)*p.nx-(x-p.x)*p.ny,across=Math.abs((x-p.x)*p.nx+(y-p.y)*p.ny);
    // A quay strip includes the apron at its ends, up to the stone edge.
    const endCap=road.deck&&(s<=1||s>=road.length-1);
    if(Math.abs(along)>(endCap?half:1.05)||across>=reach)continue;
    const deck=route.harbour?.deck(x,y);
    if(road.deck&&deck==null)continue;
    if(!usable(route,x,y)){
      if(across<=half+1)return false;
      continue;
    }
    const now=w.earth.sample(x,y),bed=deck==null?w.bedAt(x,y):route.surface(x,y)+w.displacement(x,y);
    const target=deck==null?z+slope*along:route.surface(x,y);
    const correction=(target-bed)*(deck!=null?1:smooth((reach-across)/2));
    if(w.wetAt(x,y,bed+correction)){
      if(across<=half+1)return false;
      continue;
    }
    cuts.push([x,y,now+correction,across<=half]);
  }
  if(!cuts.length)return false;
  // Paint in road coordinates. Both directions and successive crews pick
  // up the same nine-metre dash cycle, even at terrain tile boundaries.
  if(resurface||connectCuts(lava,road,s,p,half))for(const cut of cuts){
    const [x,y]=cut,lateral=(x-p.x)*p.nx+(y-p.y)*p.ny;
    if(Math.abs(lateral)>half+1.5)continue;
    const station=s+(y-p.y)*p.nx-(x-p.x)*p.ny;
    cut.push([half,lateral,Math.cos(2*Math.PI*(station-2.05)/9),lava.height(x,y)]);
  }
  w.grade(cuts);
  route.tracks?.sweepRoad(p,half);
  return true;
}

// Dispatch mobile crews along the affected alignment. Survey the whole
// network in slices, with nearby damage and flood deposits first.
export function makeRoadService(route,cars,place,type){
  const ports=route.harbour?harbourLanes():[],network=[...ports,...route.roads.filter(r=>!r.lane?.deck)],queue=[],last=new Map();
  let time=0,scan=0,station=0,next=0,cycle=null;
  const litter=new Map();
  const tile=(x,y)=>Math.floor(x/16)+nx*Math.floor(y/16);
  function needsSweep(p,half,w){
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const group=litter.get(tile(p.x,p.y)+i+j*nx);
      if(!group)continue;
      for(const {x,y} of group){
        const u=x-p.x,v=y-p.y;
        if(Math.abs(u*p.nx+v*p.ny)<=half&&Math.abs(v*p.nx-u*p.ny)<5&&w.earth.sample(x,y,1)<=.5)return true;
      }
    }
    return false;
  }
  function requestCrossing(road,s,eye,x,y){
    const w=route.hydrology;
    if(road.deck||!route.crossings||w.waterAt(x,y)==null||route.decks.height(x,y)!=null||w.stressAt(x,y)<60)return;
    const id='crossing-'+network.indexOf(road)+','+Math.floor(s/30);
    if(time<(last.get(id)??0)||queue.some(j=>j.id===id))return;
    const span=route.crossings.plan(road,s);
    if(span){
      last.set(id,time+10);
      queue.push({road,s:span.from,id,span,priority:200-Math.hypot(x-eye.x,y-eye.y)*.001});
    }
  }
  function inspect(road,s,eye,p=road.at(s)){
    const w=route.hydrology,half=width(road);
    if(!usable(route,p.x,p.y))return requestCrossing(road,s,eye,p.x,p.y);
    const z=route.ground(p.x,p.y);
    let error=0,unsealed=false;
    for(const a of [-.9,0,.9]){
      const x=p.x+p.nx*half*a,y=p.y+p.ny*half*a;
      const deck=route.harbour?.deck(x,y);
      if(road.deck&&deck==null)continue;
      if(!usable(route,x,y))return requestCrossing(road,s,eye,x,y);
      const lava=route.lava?.map;
      if(!road.deck&&lava?.active&&lava.height(x,y)>.025&&!w.earth.paved(x,y))unsealed=true;
      error=Math.max(error,Math.abs(deck!=null?w.displacement(x,y):w.bedAt(x,y)-z));
    }
    if(!unsealed&&route.lava?.map.active&&!w.earth.paved(p.x,p.y))unsealed=connectCuts(route.lava?.map,road,s,p,half);
    if(!unsealed&&error<.035&&!needsSweep(p,half,w))return;
    const id=network.indexOf(road)+','+Math.floor(s/60);
    if(time<(last.get(id)??0)||queue.some(j=>j.id===id))return;
    const distance=Math.hypot(p.x-eye.x,p.y-eye.y);
    queue.push({road,s,id,priority:(distance<140?100:0)+(unsealed?10:0)+Math.min(error,2)-distance*.0002,time});
  }
  function gradeToBlade(c){
    // The blade is 2.7 m ahead of the chassis. Keep the step between
    // the old and new profiles in front of the wheels, in either direction.
    const blade=clamp(c.s+2.7*c.dir,0,c.path.length);
    while((blade-c.tool)*c.dir>=.75){
      c.tool+=.75*c.dir;
      c.working=gradeSection(route,c.path,c.tool);
    }
  }
  function dispatch(job){
    const {road,s}=job;
    const preferred=s>=road.length/2?1:-1;
    if(job.span&&(!route.crossings.ready(job.span)||route.decks.height(job.span.parts[0].x,job.span.parts[0].y)!=null))return;
    if(job.span&&cars.some(c=>c.span&&c.path===road&&c.span.from<job.span.to&&c.span.to>job.span.from))return;
    // A flooded or blocked approach must not strand the job forever.
    // Try shorter approaches, stopping on the dry side of the repair.
    let start,dir,landing;
    for(dir of job.span?[1,-1]:[preferred]){
      landing=job.span&&dir<0?job.span.to:s;
      // Check the whole approach. A queue may leave room to spawn a
      // truck behind it while blocking access to the first deck section.
      for(const distance of [44,28,14,6]){
        const t=clamp(landing-dir*distance,0,road.length),p=road.at(t);
        if(!usable(route,p.x,p.y)||cars.some(v=>Math.hypot(v.x-p.x,v.y-p.y)<9))continue;
        if(job.span){
          let clear=true;
          for(let d=3;d<(landing-t)*dir;d+=3){
            const q=road.at(landing-dir*d);
            if(!usable(route,q.x,q.y)||cars.some(v=>Math.hypot(v.x-q.x,v.y-q.y)<5)){
              clear=false;break;
            }
          }
          if(!clear)continue;
        }
        start=t;break;
      }
      if(start!=null)break;
    }
    if(start==null)return;
    if(job.span)job.span.reverseBuild=dir<0;
    const end=job.span?(dir<0?job.span.from:job.span.to):clamp(s+dir*60,0,road.length);
    const truck={path:road,s:start,dir,service:true,type,height:2.1,speed:5,cruise:6,rolled:0,steer:0,
      end,landing,span:job.span,until:time+(job.span?200:100),tool:clamp(start-3*dir,0,road.length),braking:false};
    if(!truck.span)gradeToBlade(truck);
    place(truck);cars.push(truck);last.set(job.id,time+120);
  }
  function update(dt,eye){
    const w=route.hydrology;
    if(cycle!==w?.cycle){
      for(let i=cars.length-1;i>=0;i--)if(cars[i].service)cars.splice(i,1);
      queue.length=0;last.clear();cycle=w?.cycle;next=0;
      litter.clear();
      for(const point of route.roadLitter??[]){
        const key=tile(point.x,point.y);
        if(!litter.has(key))litter.set(key,[]);
        litter.get(key).push(point);
      }
    }
    if(!cycle||!network.length)return;
    time+=dt;
    for(let i=cars.length-1;i>=0;i--){
      const c=cars[i];
      if(!c.service)continue;
      if((c.s-c.end)*c.dir>=0||time>c.until){
        if(c.span)route.crossings.cancel(c.span);
        if(c.junction?.owner===c)c.junction.owner=null;
        cars.splice(i,1);continue;
      }
      if(c.span){
        if((c.s-c.landing)*c.dir>=-3.5){
          c.speed=c.cruise=0;c.braking=true;
          if(usable(route,c.x,c.y)&&route.crossings.advance(c.span,dt)){
            c.span=null;c.tool=c.s;c.cruise=5;
          }
        }
        continue;
      }
      gradeToBlade(c);
    }
    if(time<next)return;
    next=time+.25;
    const {segment:t,road}=route.nearest(eye.x,eye.y);
    if(route.harbour?.deck(eye.x,eye.y)!=null){
      for(const path of ports)for(let s=0;s<path.length;s+=6){
        const p=path.at(s);
        if(Math.hypot(p.x-eye.x,p.y-eye.y)<18)inspect(path,s,eye);
      }
    }
    if(t){
      const s=t.start+clamp(((eye.x-t.x)*t.dx+(eye.y-t.y)*t.dy)/t.len,0,t.len);
      inspect(road,s,eye);
      if(inFlow(route.lava?.map,eye,80)){
        for(let d=-60;d<=60;d+=2)if(d&&s+d>=0&&s+d<=road.length)inspect(road,s+d,eye);
      }
    }
    for(let n=0;n<28;n++){
      const path=network[scan],p=path.at(station);
      inspect(path,station,eye,p);
      // A missed strip between two grader passes can be shorter than
      // the normal survey pitch. Rescan the repaired corridor at 1 m.
      station+=inFlow(route.lava?.map,p,10)?1:9;
      if(station>=path.length){station=0;scan=(scan+1)%network.length}
    }
    queue.sort((a,b)=>b.priority-a.priority);
    if(queue.length>192)queue.length=192;
    while(queue.length&&cars.length<52){
      const job=queue.shift(),p=job.road.at(job.s);
      if(!usable(route,p.x,p.y)||cars.some(c=>c.service&&Math.hypot(c.x-p.x,c.y-p.y)<95))continue;
      dispatch(job);
    }
  }
  return {update};
}
