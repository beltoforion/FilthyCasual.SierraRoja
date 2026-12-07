import {clamp} from './cloud.js';
import {shoreline} from './regions.js';
import {cliffRescue} from './cliffs.js';
import {wheelRadius} from './wheels.js';
import {defaultCar,newCar,placeCar,stepCar} from './vehicle-model.js';
import {tornadoWind} from './supercell.js';
import {boatHull,waterDepth,waterLevel,stillWater,floatsAt,launchBoat,placeBoat,stepBoat,boatLost,noLanding} from './boat-physics.js';
import {newPlaneState,stepPlane,nearestRoad,planeSpec} from './plane-physics.js';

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
    dryX:spawn.x,dryY:spawn.y,recovered:false,
    // Afloat (boat-physics.js): whether the boat's model moves it, how deep the car wades,
    // the pause before it may float up again, and that it was just set down somewhere.
    afloat:false,wade:0,throttle:0,aground:0,slam:0,bowDip:0,plane:0,boatPause:0,placed:true},
    // Flying (plane-physics.js): whether the plane's model moves it (flying) and all it keeps.
    newPlaneState());
  route.castle?.settle(spawn);
  placeCar(v,spawn,terrainOf(route));
}
// The player's vehicle as a boat at rest on the water at spawn (for a start on the sea).
export function resetBoat(v,route,spawn){
  resetVehicle(v,route,spawn);
  placeBoat(v,route,spawn);
  // Where it is brought back to if it is lost at sea: the shore abreast of the start.
  v.dryX=shoreline(spawn.y)-8;v.dryY=spawn.y;
}
// The boat's step of the game: the hull on the water (boat-physics.js), wind, obstacles,
// the edge of the sea and the beach, where the car takes over again.
function stepAfloat(v,input,road,dt){
  const oldX=v.x,oldY=v.y,oldZ=v.z;
  // The foot of a sea cliff is no beach: a car there would only be fetched back up.
  // (Nor is a quay wall, a jetty or the rock of the mole: boat-physics.js, noLanding.)
  const landed=stepBoat(v,input,road,dt,b=>!cliffRescue(b.x,b.y,b.z)&&!noLanding(road,b.x,b.y)
    &&!noLanding(road,b.x+boatHull.bow*Math.sin(b.angle),b.y+boatHull.bow*Math.cos(b.angle)));
  const [windX,windY]=road.supercell?tornadoWind(v.x,v.y,road.stormFoot??undefined):[0,0];
  v.vx+=windX*dt;v.vy+=windY*dt;
  collideWithTrunks(v,road);
  v.surface='Water';v.dirt=0;v.wade=0;
  v.gear=1;v.rpm=900+4300*Math.abs(v.throttle);
  v.distance+=Math.hypot(v.x-oldX,v.y-oldY,v.z-oldZ);
  if(boatLost(v)){
    resetVehicle(v,road,{x:v.dryX,y:v.dryY,angle:-Math.PI/2});
    v.recovered='Boat brought back to shore';
  }else if(landed){
    // The wheels take over where they are; the car may float up again after a moment.
    v.afloat=false;v.boatPause=.6;v.throttle=0;
  }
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
// The plane's step of the game: the flight (plane-physics.js) and what ends it. A crash
// puts the car back on the nearest road; a plane that comes down in water or leaves the
// world is put on the road nearest the shore abreast of it. (The hook for the boat: a
// ditched plane could float there instead, placeBoat(v,road,{x:v.x,y:v.y,angle:v.angle}).)
let seaRoad=null,seaAt=null;
function stepAloft(v,input,road,dt){
  const oldX=v.x,oldY=v.y,oldZ=v.z;
  if(seaRoad!==road){seaRoad=road;seaAt=(x,y)=>waterDepth(road,x,y)>.35?waterLevel(road,x,y):null}
  if(v.airborne){v.surface='Air';v.dirt=0}
  else{
    // On its wheels the plane rolls on the ground the car would drive on.
    const near=road.nearest(v.x,v.y),lane=near.road?.lane;
    const shoulder=clamp(Math.max((near.d+(near.pad||0)-4.1)/1.8,(near.pastEnd||0)/1.4),0,1);
    v.dirt=Math.max(shoulder,lane?.dirt??0)*(1-(road.yosemitePaved?.(v.x,v.y)??0));
    v.surface=v.dirt>.5?(lane&&shoulder<.5?lane.label:'Gelände'):'Asphalt';
  }
  const end=stepPlane(v,input,road,dt,seaAt);
  v.gear=1;v.wade=0;
  v.distance+=Math.hypot(v.x-oldX,v.y-oldY,v.z-oldZ);
  if(!end)return;
  const distance=v.distance,S=planeSpec;
  const y=clamp(v.y,S.south[0],S.north[0]);
  const spot=end==='crash'?nearestRoad(road,v.x,v.y):nearestRoad(road,Math.min(v.x,shoreline(y)-8),y);
  resetVehicle(v,road,spot);
  v.distance=distance;
  v.recovered=end==='crash'?'Crashed: the car is back on the nearest road':end==='ditch'?'Ditched: the car is back on the road by the shore':'Too far out: the car is back on the road';
}

export function stepVehicle(v,input,road,dt){
  if(v.flying)return stepAloft(v,input,road,dt);
  if(v.afloat)return stepAfloat(v,input,road,dt);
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
  // In water deeper than its hubs the car floats up and becomes the boat (boat-physics.js):
  // in the sea, the harbour, the river, the lakes; shallower water only drags at the wheels
  // (and so does a brook too narrow for the hull). A car that falls into water floats up too.
  // Up on a bridge, a jetty or a quay above the water the car is dry (as in riverscape.js, wading).
  let depth=waterDepth(road,v.x,v.y);
  if(depth>0&&v.z>waterLevel(road,v.x,v.y)+.4)depth=0;
  v.wade=Math.max(0,depth);v.boatPause=Math.max(0,(v.boatPause??0)-dt);
  v.still=depth>0?stillWater(road,v.x,v.y):null;
  if(v.boatPause<=0&&floatsAt(road,v.x,v.y,depth)&&v.z<waterLevel(road,v.x,v.y)-boatHull.waterline+.7){
    launchBoat(v,Math.min(1,(Math.hypot(v.vx,v.vy)+2*Math.abs(v.vz))/14));
    return;
  }
  if(depth>.04){
    const drag=Math.min(.5,1.1*Math.min(1,depth/boatHull.launchDepth)**2*dt);
    v.vx*=1-drag;v.vy*=1-drag;
  }
  // A car that went over a sea cliff is put back on the cliff road once it is down,
  // unless it comes down in water deep enough to float in: there it becomes the boat.
  const rescue=cliffRescue(v.x,v.y,v.z);
  if(rescue&&depth<=boatHull.launchDepth&&(v.z<road.surface(v.x,v.y)+1.5||inland< -6)){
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
  // Inland waters (riverscape.js): drag and the current in the shallows. The car floats up
  // as the boat in the deep (above), so nothing is fetched back from there.
  const wet=road.wading?.(v,dt);
  if(wet?.rescue){v.z=1e6;placeCar(v,wet.rescue,terrain);v.recovered=wet.message;return}
  if(inland>3&&!rescue&&!wet){v.dryX=v.x;v.dryY=v.y}
  v.speed=v.vx*forwardX+v.vy*forwardY+0;
  v.groundSpeed=Math.hypot(v.vx,v.vy);
  const engineRPM=()=>Math.abs(v.speed)*60/(2*Math.PI*wheelRadius)*3.95*ratios[v.gear-1];
  if(engineRPM()>5700&&v.gear<5)v.gear++;
  if(engineRPM()<2600&&v.gear>1)v.gear--;
  v.rpm=Math.max(900,engineRPM());
  v.distance+=Math.hypot(v.x-oldX,v.y-oldY,v.z-oldZ);
}
