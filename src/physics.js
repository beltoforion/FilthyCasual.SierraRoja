import {clamp} from './cloud.js';
import {shoreline} from './regions.js';
import {cliffRescue} from './cliffs.js';
import {wheelRadius} from './wheels.js';
import {defaultCar,newCar,placeCar,stepCar} from './vehicle-model.js';
import {tornadoWind} from './supercell.js';

// The game side of driving: it tells the car model (vehicle-model.js) what
// ground it stands on, and adds obstacles, traffic, the shore and the gearbox.
const ratios=[3.20,2.13,1.58,1.23,.99];
// Meteor craters (meteor.js) change the ground and knock down what stood there;
// the castle's lowered drawbridge carries a car that is up on its level (castle.js).
const terrainOf=(route,dirt=0,car)=>{
  const ground=route.impacts?(x,y)=>route.surface(x,y)+route.impacts.height(x,y):(x,y)=>route.surface(x,y);
  const land=route.castle?(x,y)=>route.castle.ground(x,y,ground(x,y),car?.z):ground;
  // Bridge decks and landings carry a car that is up on them (bridges.js).
  return {height:route.decks?(x,y)=>route.decks.ground(x,y,land(x,y),car?.z):land,dirt};
};
export function resetVehicle(v,route,spawn={x:1.75,y:0,angle:0}){
  Object.assign(v,newCar(defaultCar),{distance:0,gear:1,rpm:900,surface:'Asphalt',
    dryX:spawn.x,dryY:spawn.y,recovered:false});
  route.castle?.settle(spawn);
  placeCar(v,spawn,terrainOf(route));
}
function collideWithTrunks(v,route){
  // The sports car (sports-car.js) is longer and a little wider.
  const [reach,radius]=v.spec.footprint??[1.17,.81];
  const ix=Math.floor(v.x/20),iy=Math.floor(v.y/20);
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
    const trees=route.obstacles.get((ix+dx)+','+(iy+dy));
    if(!trees)continue;
    for(const tree of trees){
      if(route.impacts?.clears(tree.x,tree.y))continue;
      // Parts of a bridge stand only between two heights (riverscape.js): the car passes under or over.
      if(tree.top!==undefined&&(v.z>tree.top||v.z+1.5<tree.bottom))continue;
      // Three overlapping contact circles approximate the footprint of the car.
      for(const longitudinal of [-reach,0,reach]){
        const x=v.x+Math.sin(v.angle)*longitudinal-tree.x,y=v.y+Math.cos(v.angle)*longitudinal-tree.y;
        const d=Math.hypot(x,y),limit=tree.r+radius;
        if(d>=limit||d<1e-6)continue;
        const nx=x/d,ny=y/d;
        v.x+=nx*(limit-d);v.y+=ny*(limit-d);
        const inward=v.vx*nx+v.vy*ny;
        if(inward<0){v.vx-=1.12*inward*nx;v.vy-=1.12*inward*ny}
      }
    }
  }
  // Rocks and trunks of the open country, where the car is away from the roads.
  route.wilds?.obstaclesNear(v.x,v.y,3,tree=>{
    if(route.impacts?.clears(tree.x,tree.y))return;
    for(const longitudinal of [-reach,0,reach]){
      const x=v.x+Math.sin(v.angle)*longitudinal-tree.x,y=v.y+Math.cos(v.angle)*longitudinal-tree.y;
      const d=Math.hypot(x,y),limit=tree.r+radius;
      if(d>=limit||d<1e-6)continue;
      const nx=x/d,ny=y/d;
      v.x+=nx*(limit-d);v.y+=ny*(limit-d);
      const inward=v.vx*nx+v.vy*ny;
      if(inward<0){v.vx-=1.12*inward*nx;v.vy-=1.12*inward*ny}
    }
  });
}

// Advances the player's car by dt seconds on the given road network.
export function stepVehicle(v,input,road,dt){
  // A narrow road counts from its own edge (pad); gravel and tracks are loose ground.
  const near=road.nearest(v.x,v.y),lane=near.road?.lane;
  const shoulder=clamp(Math.max((near.d+(near.pad||0)-4.1)/1.8,(near.pastEnd||0)/1.4),0,1);
  // The quay and the mole of the harbour are paved wherever the car stands on them (harbour.js).
  const quay=road.harbour?.paved(v.x,v.y);
  const dirt=quay?0:Math.max(shoulder,lane?.dirt??0)*(1-(road.yosemitePaved?.(v.x,v.y)??0));
  v.surface=quay?'Pflaster':dirt>.5?(lane&&shoulder<.5?lane.label:'Gelände'):'Asphalt';v.dirt=dirt;
  road.castle?.step(v,dt);
  const terrain=terrainOf(road,dirt,v);
  const oldX=v.x,oldY=v.y,oldZ=v.z;
  stepCar(v,input,terrain,dt);
  // Near the tornado its wind pushes the car round its foot (supercell.js), while the supercell is on;
  // the foot moves with the storm (road.stormFoot, storm-track.js).
  const [windX,windY]=road.supercell?tornadoWind(v.x,v.y,road.stormFoot??undefined):[0,0];
  v.vx+=windX*dt;v.vy+=windY*dt;
  collideWithTrunks(v,road);
  const forwardX=Math.sin(v.angle),forwardY=Math.cos(v.angle);
  for(const other of road.traffic||[]){
    if(Math.abs(v.x-other.x)>5||Math.abs(v.y-other.y)>5)continue;
    for(const front of [-1.12,1.12])for(const rear of [-1.10,1.10]){
      const dx=v.x+forwardX*front-other.x-other.sin*rear,dy=v.y+forwardY*front-other.y-other.cos*rear;
      const d=Math.hypot(dx,dy);
      if(d<1.6&&d>.001){
        const nx=dx/d,ny=dy/d;v.x+=nx*(1.6-d);v.y+=ny*(1.6-d);
        const inward=v.vx*nx+v.vy*ny;if(inward<0){v.vx-=nx*inward;v.vy-=ny*inward}
      }
    }
  }
  const inland=shoreline(v.y)-v.x;
  // A car that went over a sea cliff is put back on the cliff road once it is down.
  const rescue=cliffRescue(v.x,v.y,v.z);
  if(rescue&&(v.z<road.surface(v.x,v.y)+1.5||inland< -6)){
    placeCar(v,rescue,terrain);
    v.dryX=rescue.x;v.dryY=rescue.y;
    v.recovered='Vehicle recovered to the cliff road';
    return;
  }
  // A car that went into the castle moat is pulled out onto the lane before the bridge.
  const pulled=road.castle?.rescue(v);
  if(pulled){
    placeCar(v,pulled,terrain);
    v.dryX=pulled.x;v.dryY=pulled.y;
    v.recovered='Vehicle recovered from the castle moat';
    return;
  }
  // A car that left the quay, the mole or a jetty for the water is put back on the stone.
  const fished=road.harbour?.rescue(v);
  if(fished){
    placeCar(v,fished,terrain);
    v.dryX=fished.x;v.dryY=fished.y;
    v.recovered='Vehicle recovered to the quay';
    return;
  }
  // Inland waters (riverscape.js): drag and the current in the shallows; out of the deep the
  // car is put back on the bank it came from.
  const wet=road.wading?.(v,dt);
  if(wet?.rescue){v.z=1e6;placeCar(v,wet.rescue,terrain);v.recovered=wet.message;return}
  if(inland>3&&!rescue&&!wet){v.dryX=v.x;v.dryY=v.y}
  // Out on the mole the car is far from the beach, and dry.
  if(inland< -6&&!road.harbour?.claims(v.x,v.y)){
    placeCar(v,{x:v.dryX,y:v.dryY,angle:-Math.PI/2},terrain);
    v.recovered=true;
    return;
  }
  v.speed=v.vx*forwardX+v.vy*forwardY+0;
  v.groundSpeed=Math.hypot(v.vx,v.vy);
  const engineRPM=()=>Math.abs(v.speed)*60/(2*Math.PI*wheelRadius)*3.95*ratios[v.gear-1];
  if(engineRPM()>5700&&v.gear<5)v.gear++;
  if(engineRPM()<2600&&v.gear>1)v.gear--;
  v.rpm=Math.max(900,engineRPM());
  v.distance+=Math.hypot(v.x-oldX,v.y-oldY,v.z-oldZ);
}
