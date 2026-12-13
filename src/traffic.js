import {makeRoadService} from './road-works.js';
import {clamp} from './cloud.js';
import {makeTrafficModel,trafficTypeNames,trafficHeights} from './traffic-cars.js';
import {coastRoad,makePath,desertToTown,townRoadPoints} from './regions.js';
import {townPath,makeJunctions} from './traffic-town.js';
import {bridgeDeck} from './bridges.js';

// Round each corner before offsetting traffic to the right-hand lane.
function circuit(vertices,shape=line=>line){
  const points=[];
  for(let i=0;i<vertices.length;i++){
    const p=vertices[i],prev=vertices[(i+vertices.length-1)%vertices.length],next=vertices[(i+1)%vertices.length];
    const l=Math.hypot(prev[0]-p[0],prev[1]-p[1]),r=Math.hypot(next[0]-p[0],next[1]-p[1]);
    // 8 m legs: about 5.7 m radius on the centre line, 3.7 m on the inner lane.
    const d=Math.min(8,l*.3,r*.3);
    const a=p.map((v,k)=>v+(prev[k]-v)*d/l),b=p.map((v,k)=>v+(next[k]-v)*d/r);
    for(let n=0;n<17;n++){
      const t=n/16;
      points.push(p.map((v,k)=>a[k]*(1-t)**2+v*2*t*(1-t)+b[k]*t*t));
    }
  }
  return makePath(shape(smoothLoop(points)),true);
}
// Resamples a closed line every metre and blurs it over about 5 m, so that no
// corner is tighter than a car can follow, however densely it was drawn.
function smoothLoop(points){
  // `next` is how far into the current piece the next sample lies.
  const out=[];
  let next=0;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    for(;next<len;next+=1)out.push([a[0]+(b[0]-a[0])*next/len,a[1]+(b[1]-a[1])*next/len]);
    next-=len;
  }
  let line=out;
  for(let k=0;k<40;k++){
    const n=line.length;
    line=line.map((p,i)=>{const a=line[(i+n-1)%n],b=line[(i+1)%n];return [(a[0]+2*p[0]+b[0])/4,(a[1]+2*p[1]+b[1])/4]});
  }
  return line;
}
// Puente de la Ría (suspension-bridge.js): a line that runs out and back on the centre of a
// road has a tip where it turns. This replaces the tip near `end` by a turning loop to the
// left, of radius r on the centre line (the cars keep right, so they turn on r + 1.95 m and
// stay within the width a car needs for a U-turn on the road).
function turningLoop(closedLine,end,r=2.1){
  const n=closedLine.length,far=p=>Math.hypot(p[0]-end[0],p[1]-end[1]);
  let nearest=0;
  for(let i=1;i<n;i++)if(far(closedLine[i])<far(closedLine[nearest]))nearest=i;
  // Turn the closed line so that the tip lies in the middle of the list and the cut does not wrap.
  const turn=(nearest-(n>>1)+n)%n,line=[...closedLine.slice(turn),...closedLine.slice(0,turn)],tip=n>>1;
  const a=line[tip-14],b=line[tip-5],len=Math.hypot(b[0]-a[0],b[1]-a[1]),e=[(b[0]-a[0])/len,(b[1]-a[1])/len],left=[-e[1],e[0]];
  const centre=[end[0]-e[0]*(r+2.25),end[1]-e[1]*(r+2.25)],lead=3*r,start=[centre[0]-e[0]*lead,centre[1]-e[1]*lead];
  const beyond=i=>(line[i][0]-start[0])*e[0]+(line[i][1]-start[1])*e[1]>0;
  let first=tip,last=tip;
  while(beyond(first-1)&&tip-first<60)first--;
  while(beyond(last+1)&&last-tip<60)last++;
  // From the road's centre out to the right, round the circle to the left and back to the centre.
  const touch=Math.PI-Math.acos(r/lead),on=t=>[centre[0]+r*(Math.cos(t)*e[0]+Math.sin(t)*left[0]),centre[1]+r*(Math.cos(t)*e[1]+Math.sin(t)*left[1])];
  const loop=[],legs=6,arcs=Math.ceil(2*touch*r/.5);
  for(let i=0;i<legs;i++)loop.push([start[0]+(on(-touch)[0]-start[0])*i/legs,start[1]+(on(-touch)[1]-start[1])*i/legs]);
  for(let i=0;i<=arcs;i++)loop.push(on(-touch+2*touch*i/arcs));
  for(let i=1;i<=legs;i++)loop.push([on(touch)[0]+(start[0]-on(touch)[0])*i/legs,on(touch)[1]+(start[1]-on(touch)[1])*i/legs]);
  let out=[...line.slice(0,first),...loop,...line.slice(last+1)];
  // Ease the two kinks where the loop leaves and joins the road.
  const from=first-4,to=first+loop.length+4;
  for(let k=0;k<3;k++)out=out.map((p,i)=>i<=from||i>=to?p:[(out[i-1][0]+2*p[0]+out[i+1][0])/4,(out[i-1][1]+2*p[1]+out[i+1][1])/4]);
  return out;
}
export function createTraffic(route){
  const cars=[],coastal=Array.from({length:66},(_,i)=>[coastRoad(-10*i),-10*i]);
  const road=(x,y)=>route.decks?.height(x,y)??((route.roadHeight??route.surface)(x,y)+(route.hydrology?.height?.(x,y)??0));
  function blocked(x,y){
    const z=route.hydrology?.levelAt(x,y);
    return (z!=null&&z-road(x,y)>.28)||(route.lava?.map.active&&route.lava.molten(x,y));
  }
  // The northern coast road joins the main loop in two places. Reuse
  // the surveyed alignment of the loop between those junctions.
  const main=route.roads[0].points,north=route.roads[16].points;
  function nearestIndex([x,y]){
    const distance=i=>Math.hypot(main[i][0]-x,main[i][1]-y);
    return main.reduce((best,p,i)=>distance(i)<distance(best)?i:best,0);
  }
  const join=north.at(-1),west=nearestIndex([0,0]),east=nearestIndex(join);
  const reserve=makeJunctions({x:join[0],y:join[1]});
  const paths=[
    ...Array.from({length:14},(_,i)=>[townPath(i,blocked),1,7+i%4]),
    [circuit([[416,0],...coastal,...desertToTown.slice(1),...townRoadPoints.slice(0,-1).reverse()]),10,14],
    [route.roads[0],12,16],
    [circuit([[0,0],...route.roads[13].points.filter(p=>p[1]>=0),...north.slice(1),
      ...main.slice(east+1),...main.slice(0,west)]),6,15]
  ];
  // Bridge traffic turns around clear of the coastal junction.
  const bridgeRoad=route.roads.find(road=>road.lane?.name==='Carretera del Puente');
  if(bridgeRoad){
    const all=bridgeRoad.points;
    let first=1;
    while(first<all.length-20&&Math.hypot(all[first][0]-all[0][0],all[first][1]-all[0][1])<45)first++;
    const out=all.slice(first);
    const path=circuit([...out,...out.slice(1,-1).reverse()],line=>turningLoop(turningLoop(line,out[0]),out.at(-1)));
    // A bridge that has fallen (meteor.js) is closed: where its deck was, nothing carries any more
    // (suspension-bridge.js). The cars stop before it, and those that fell with it stay where they lie.
    path.shut=(x,y)=>bridgeDeck(x,y)!==null&&route.decks?.height(x,y)===null;
    // Round the turning loops at walking pace, as a car turns on the road.
    path.crawl=(x,y)=>Math.min(Math.hypot(x-out[0][0],y-out[0][1]),Math.hypot(x-out.at(-1)[0],y-out.at(-1)[1]))<12;
    paths.push([path,6,12,true]);
  }
  for(const [path,count,cruise,forwards] of paths){
    for(let i=0;i<count;i++){
      const dir=i%2&&!forwards?-1:1;
      // Five is coprime to the number of types, so neighbours differ and every type drives somewhere.
      const car={path,dir,s:path.plan?0:(i+.32)*path.length/count,cruise:cruise+i%3,speed:cruise,braking:false,rolled:0,steer:0,type:cars.length*5%trafficTypeNames.length};
      car.height=trafficHeights[car.type];
      cars.push(car);
    }
  }
  // The lane follows the centre line at a fixed offset. Heading and offset come
  // from the direction over 2.4 m of path, not from the segment under the car:
  // a segment's normal jumps at every vertex and the car would hop sideways.
  function place(car){
    const p=car.path.at(car.s),back=car.path.at(car.s-1.2),front=car.path.at(car.s+1.2);
    const tx=front.x-back.x,ty=front.y-back.y,len=Math.hypot(tx,ty)||1,nx=ty/len,ny=-tx/len;
    car.angle=Math.atan2(car.dir*tx,car.dir*ty);
    const offset=car.service?Math.min(1.7,Math.max(0,(car.path.lane?.half??car.path.halfWidth??4.42)-1.2)):1.95;
    car.x=p.x+nx*car.dir*offset;car.y=p.y+ny*car.dir*offset;
    // On a bridge the road is its deck (bridges.js).
    const lava=route.lava?.map.active?route.lava:null;
    // Over a lava field the cars drive on the lava (eruption.js).
    const height=lava?(x,y)=>road(x,y)+lava.height(x,y):road;
    car.z=height(car.x,car.y);
    car.sin=Math.sin(car.angle);car.cos=Math.cos(car.angle);
    const dz=height(car.x+car.sin,car.y+car.cos)-car.z;
    car.cp=1/Math.hypot(1,dz);car.sp=car.cp*dz;
  }
  cars.forEach(place);
  const service=makeRoadService(route,cars,place,trafficTypeNames.length);
  function step(dt,player){
    service.update(dt,player);
    const agents=[...cars,player];
    for(const car of cars)car.path.plan?.(car.s);
    reserve(cars,player,dt);
    for(const [i,car] of cars.entries()){
      let target=car.working?2.8:car.cruise;
      const junction=car.junction;
      if(junction){
        target=Math.min(target,10);
        if(junction.owner!==car)target=Math.min(target,Math.sqrt(10*Math.max(0,car.range-11)));
      }
      // Look far enough ahead to slow down for a corner in time.
      const look=car.path.at(car.s+car.dir*(6+1.3*car.speed));
      if(car.path.crawl?.(look.x,look.y)||car.path.crawl?.(car.x,car.y))target=Math.min(target,3.2);
      if(car.path.shut?.(look.x,look.y)||car.path.shut?.(car.x,car.y))target=0;
      const water=route.hydrology?.levelAt(look.x,look.y);
      if(water!=null&&water-road(look.x,look.y)>.28){
        target=car.span?Math.min(target,Math.max(0,car.span.from-car.s-2)):0;
      }
      // Lava (eruption.js): the cars stop before molten lava (one that the lava has reached
      // drives on out of it) and crawl over the cooled field.
      const lava=route.lava?.map.active?route.lava:null;
      if(lava){
        if(lava.molten(look.x,look.y)&&!lava.molten(car.x,car.y))target=0;
        else if(lava.height(look.x,look.y)>.2||lava.height(car.x,car.y)>.2)target=Math.min(target,3.2);
      }
      if(Math.abs(Math.sin(car.angle)*look.nx-Math.cos(car.angle)*(-look.ny))>.24)target=Math.min(target,5);
      for(const [j,other] of agents.entries()){
        if(j===i)continue;
        const x=other.x-car.x,y=other.y-car.y,dist=Math.hypot(x,y);
        if(dist>29)continue;
        const ahead=x*car.sin+y*car.cos,side=x*car.cos-y*car.sin;
        // An oncoming or crossing vehicle must not become a queue leader.
        const follows=other===player||car.sin*other.sin+car.cos*other.cos>.65;
        if(follows&&ahead>0&&Math.abs(side)<2.1)target=Math.min(target,Math.max(0,(ahead-5.8)*.9));
        if(junction&&junction===other.junction)continue;
        // At crossings one approach yields when both would enter together.
        if(ahead>1&&(j<i||other===player)&&Math.abs(Math.sin(other.angle-car.angle))>.55){
          const wait=ahead/Math.max(2,car.speed);
          const future=side+Math.sin(other.angle-car.angle)*other.speed*wait;
          if(wait<2.1&&Math.abs(future)<4)target=Math.min(target,Math.max(0,(ahead-6)*.56));
        }
      }
      car.braking=target<car.speed-.25;
      car.speed+=clamp(target-car.speed,-8*dt,2.1*dt);
    }
    for(const car of cars){
      const before=car.angle,ds=car.speed*dt;
      car.s+=ds*car.dir;place(car);
      // The wheels roll with the distance and steer with the bend of the path.
      car.rolled+=ds;
      const turn=Math.atan2(Math.sin(car.angle-before),Math.cos(car.angle-before));
      const want=ds>1e-4?clamp(Math.atan(2.6*turn/ds),-.6,.6):car.steer;
      car.steer+=clamp(want-car.steer,-2.5*dt,2.5*dt);
    }
  }
  return {cars,step};
}

// One traffic vehicle in full detail, for cars parked in the landscape.
export function makeTrafficCar(name='saloon'){
  return makeTrafficModel(name);
}
