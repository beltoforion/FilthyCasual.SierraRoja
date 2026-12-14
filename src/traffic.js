import {makeRoadService} from './road-works.js';
import {clamp} from './cloud.js';
import {makeTrafficModel,trafficTypeNames,trafficHeights,graderAxles} from './traffic-cars.js';
import {makeNetwork} from './traffic-routes.js';
import {makeJunctions} from './traffic-town.js';
import {bridgeDeck} from './bridges.js';

export function createTraffic(route,{random=Math.random}={}){
  const cars=[];
  // A finished deck already has an absolute height. Add deposit thickness
  // only to the terrain carrying the approaches.
  const road=(x,y)=>route.decks?.height(x,y)??((route.roadHeight??route.surface)(x,y)
    +(route.hydrology?.height?.(x,y)??0)+(route.lava?.map.active?route.lava.height(x,y):0));
  function depth(x,y){
    const w=route.hydrology,z=w?.waterAt?w.waterAt(x,y):w?.levelAt(x,y);
    return z==null?0:Math.max(0,z-road(x,y));
  }
  function blocked(x,y){
    return depth(x,y)>.12||(route.lava?.map.active&&route.lava.molten(x,y));
  }
  const rough=(x,y)=>route.lava.height(x,y)>.2&&!route.hydrology?.earth?.paved(x,y);
  const shut=(x,y)=>bridgeDeck(x,y)!==null&&route.decks?.height(x,y)===null||
    route.lava?.opened&&route.lava.displacement(x,y)>.6&&route.lava.height(x,y)<-.6;
  const network=makeNetwork(route.roads,(x,y)=>blocked(x,y)||shut(x,y),random);
  const reserve=makeJunctions(network.nodes.filter(n=>n.exits.length>=3||n.exits.length===2&&n.exits[0].road!==n.exits[1].road));
  // Distribute starting positions across roads; the first destination and
  // every subsequent journey are independent of this initial distribution.
  const available=network.edges.filter(e=>e.to.exits.length&&e.length>=36);
  const starts=[];
  function seed(pool,count){
    for(let i=0;i<count&&pool.length;i++){
      const e=pool[Math.floor((i+.32)*pool.length/count)];
      if(!starts.includes(e)&&!starts.includes(e.reverse))starts.push(e);
    }
  }
  const town=route.roads.slice(1,11);
  seed(available.filter(e=>town.includes(e.road)),14);
  seed(available.filter(e=>!town.includes(e.road)),34);
  for(const [i,e] of starts.entries()){
    const path=network.drive(e),cruise=town.includes(e.road)?7+i%4:12+i%5;
    path.shut=shut;
    const car={path,dir:1,s:0,cruise,speed:cruise,braking:false,rolled:0,steer:0,type:i*5%trafficTypeNames.length,
      get destination(){return path.goal},get arrivals(){return path.arrivals}};
    car.height=trafficHeights[car.type];cars.push(car);
  }
  // Sample heading across the wheelbase. Ordinary routes already follow
  // the driving lane. Only work vehicles need a lateral offset.
  function place(car){
    const h=1.2;
    const p=car.path.at(car.s),back=car.path.at(car.s-h),front=car.path.at(car.s+h);
    const tx=front.x-back.x,ty=front.y-back.y,len=Math.hypot(tx,ty)||1,nx=ty/len,ny=-tx/len;
    car.angle=Math.atan2(car.dir*tx,car.dir*ty);
    const offset=car.service?Math.min(1.7,Math.max(0,(car.path.lane?.half??car.path.halfWidth??4.42)-1.2)):0;
    car.x=p.x+nx*car.dir*offset;car.y=p.y+ny*car.dir*offset;
    // On a bridge the road is its deck (bridges.js).
    car.sin=Math.sin(car.angle);car.cos=Math.cos(car.angle);
    // The grader straddles the work face. Fit its chassis to both axles.
    const [frontY,rearY]=car.service?graderAxles:[1,0];
    const rearZ=road(car.x+rearY*car.sin,car.y+rearY*car.cos);
    const dz=(road(car.x+frontY*car.sin,car.y+frontY*car.cos)-rearZ)/(frontY-rearY);
    car.z=rearZ-rearY*dz;
    car.cp=1/Math.hypot(1,dz);car.sp=car.cp*dz;
  }
  cars.forEach(place);
  const service=makeRoadService(route,cars,place,trafficTypeNames.length);
  // A queue can be overtaken by a flood from either direction. Check
  // under the car every step and survey the braking distance in slices.
  function floodLimit(car,dt,agents){
    if(!route.hydrology)return Infinity;
    if(depth(car.x,car.y)>.28){
      car.speed=0;car.survey=0;
      return 0;
    }
    if(!car.survey||car.survey<=dt){
      car.survey=.25;
      car.flood=Infinity;
      const horizon=Math.max(15,10+car.speed*.3+car.speed**2/14);
      for(let d=2;d<=horizon;d+=3){
        const p=car.path.at(car.s+d);
        if(depth(p.x,p.y)>.12){car.flood=car.s+d;break}
      }
      if(car.speed<.2&&car.flood-car.s<=15){
        const clear=(x,y)=>depth(x,y)<.03&&agents.every(v=>{
          if(v===car)return true;
          const dx=x-v.x,dy=y-v.y;
          if(Math.hypot(dx,dy)<4.1)return false;
          const u=Math.sin(v.angle),w=Math.cos(v.angle);
          return v.speed<.5||dx*u+dy*w<0||dx*u+dy*w>v.speed*3+5||Math.abs(dx*w-dy*u)>2.1;
        });
        if(car.path.turnBack(car.s,clear)){
          car.flood=Infinity;
          return 2.4;
        }
      }
    }else car.survey-=dt;
    return Math.sqrt(12*Math.max(0,car.flood-car.s-9));
  }
  function step(dt,player,observer=player){
    network.step(dt);service.update(dt,observer);
    const agents=[...cars,player];
    for(const car of cars)car.path.plan?.(car.s);
    reserve(cars,player,dt);
    for(const [i,car] of cars.entries()){
      let target=car.working?2.8:car.cruise;
      const junction=car.junction;
      if(junction){
        target=Math.min(target,10);
        if(junction.owner!==car&&car.range>8.5)target=Math.min(target,Math.sqrt(10*Math.max(0,car.range-11)));
      }
      // Look far enough ahead to slow down for a corner in time.
      const look=car.path.at(car.s+car.dir*(6+1.3*car.speed));
      if(car.path.crawl?.(car.x,car.y))target=Math.min(target,2.4);
      else if(car.path.crawl?.(look.x,look.y))target=Math.min(target,5);
      if(car.path.closedExit)target=Math.min(target,Math.sqrt(10*Math.max(0,car.path.stop-car.s)));
      if(car.path.shut?.(look.x,look.y)||car.path.shut?.(car.x,car.y))target=0;
      if(!car.service)target=Math.min(target,floodLimit(car,dt,agents));
      else if(depth(look.x,look.y)>.28){
        target=car.span?Math.min(target,Math.max(0,(car.landing-car.s)*car.dir-2)):0;
      }
      // Lava (eruption.js): the cars stop before molten lava (one that the lava has reached
      // drives on out of it) and crawl over the cooled field.
      const lava=route.lava?.map.active?route.lava:null;
      if(lava){
        if(lava.molten(look.x,look.y)&&!lava.molten(car.x,car.y))target=0;
        else if(rough(look.x,look.y)||rough(car.x,car.y))target=Math.min(target,3.2);
      }
      if(Math.abs(Math.sin(car.angle)*look.nx-Math.cos(car.angle)*(-look.ny))>.24)target=Math.min(target,5);
      const turning=car.path.turning?.(car.s);
      for(const [j,other] of agents.entries()){
        if(j===i)continue;
        const x=other.x-car.x,y=other.y-car.y,dist=Math.hypot(x,y);
        if(dist>29)continue;
        // A straight-line prediction points into the stopped queue
        // halfway through a U-turn. Check the actual arc instead.
        if(turning){
          const p=car.path.at(car.s+1);
          if(Math.hypot(other.x-p.x,other.y-p.y)<2.4)target=0;
          continue;
        }
        const ahead=x*car.sin+y*car.cos,side=x*car.cos-y*car.sin;
        // An oncoming or crossing vehicle must not become a queue leader.
        const follows=other===player||car.sin*other.sin+car.cos*other.cos>.65;
        if(follows&&ahead>0&&Math.abs(side)<2.1)target=Math.min(target,Math.max(0,(ahead-5.8)*.9));
        if(junction&&junction===other.junction)continue;
        if(other.junction&&other.junction.owner!==other)continue;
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
