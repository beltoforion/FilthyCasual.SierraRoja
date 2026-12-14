import {overlapsHeight} from './collision.js';
import {clamp} from './cloud.js';
import {shoreline} from './regions.js';
import {volcanoBare} from './volcano.js';
import {cliffRescue} from './cliffs.js';
import {wheelRadius} from './wheels.js';
import {defaultCar,newCar,placeCar,stepCar} from './vehicle-model.js';
import {tornadoWind} from './supercell.js';
import {boatHull,waterDepth,waterLevel,carBottom,stillWater,floatsAt,launchBoat,placeBoat,stepBoat,boatLost,noLanding} from './boat-physics.js';
import {newPlaneState,stepPlane,nearestRoad,planeSpec,placePlane,arrivalFlight} from './plane-physics.js';

// The game side of driving: it tells the car model (vehicle-model.js) what
// ground it stands on, and adds obstacles, traffic, the shore and the gearbox.
const ratios=[3.20,2.13,1.58,1.23,.99];
// Meteor craters (meteor.js) change the ground and knock down what stood there;
// the castle's lowered drawbridge carries a car that is up on its level (castle.js).
// Lava (eruption.js) lies on the ground: the car drives on the cooled field as on rough ground.
const terrainOf=(route,dirt=0,car)=>{
  const lava=route.lava?.map.active?route.lava:null;
  const crust=route.impacts?(x,y)=>route.surface(x,y)+route.impacts.height(x,y):(x,y)=>route.surface(x,y);
  const ground=lava?(x,y)=>crust(x,y)+lava.height(x,y):crust;
  const land=route.castle?(x,y)=>route.castle.ground(x,y,ground(x,y),car?.z):ground;
  // Bridge decks and landings carry a car that is up on them (bridges.js).
  return {height:route.decks?(x,y)=>route.decks.ground(x,y,land(x,y),car?.z):land,dirt};
};
export function resetVehicle(v,route,spawn={x:1.75,y:0,angle:0}){
  Object.assign(v,newCar(defaultCar),{distance:0,gear:1,rpm:900,surface:'Asphalt',
    dryX:spawn.x,dryY:spawn.y,recovered:false,
    // Afloat (boat-physics.js): whether the boat's model moves it, how deep the car wades,
    // the pause before it may float up again, and that it was just set down somewhere.
    afloat:false,wade:0,throttle:0,aground:0,slam:0,bowDip:0,plane:0,boatPause:0,placed:true,
    // Set down on its wheels: it feels the ground (groundContact, below).
    contact:1},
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
// A reset removes the surge in one frame. Set the hull back on permanent
// water or put all four wheels on the restored ground, even at zero throttle.
export function settleBoat(v,route,reset=false){
  if(!v.afloat)return false;
  const {x,y,angle}=v,depth=waterDepth(route,x,y);
  if(reset&&floatsAt(route,x,y,depth)){
    placeBoat(v,route,{x,y,angle});
    return false;
  }
  if(!reset){
    // Keep ordinary beaching and backing off a bank possible. Only
    // convert automatically once the entire keel has lost its water.
    if(depth>.1)return false;
    const s=Math.sin(angle),c=Math.cos(angle);
    for(const d of [boatHull.bow,boatHull.stern]){
      if(waterDepth(route,x+s*d,y+c*d)>.1)return false;
    }
  }
  placeCar(v,{x,y,angle},terrainOf(route,0,v));
  Object.assign(v,{afloat:false,placed:reset,throttle:0,aground:0,landHold:0,boatPause:.6,
    wade:Math.max(0,depth),still:null,wet:false,slam:0,bowDip:0,plane:0,flowX:0,flowY:0,
    dryX:x,dryY:y,contact:1,surface:'Gelände'});
  return true;
}
// The boat's step of the game: the hull on the water (boat-physics.js), wind, obstacles,
// the edge of the sea and the beach, where the car takes over again.
function stepAfloat(v,input,road,dt){
  if(road.hydrology&&settleBoat(v,road))return;
  const oldX=v.x,oldY=v.y,oldZ=v.z;
  // The foot of a sea cliff is no beach: a car there would only be fetched back up.
  // Harbour walls block landing until floodwater has lifted the keel over them.
  const landed=stepBoat(v,input,road,dt,b=>!cliffRescue(b.x,b.y,b.z)&&!noLanding(road,b.x,b.y,b.z+boatHull.keel)
    &&!noLanding(road,b.x+boatHull.bow*Math.sin(b.angle),b.y+boatHull.bow*Math.cos(b.angle),b.z+boatHull.keel));
  const [windX,windY]=road.supercell?tornadoWind(v.x,v.y,road.stormFoot??undefined):[0,0];
  v.vx+=windX*dt;v.vy+=windY*dt;
  collideWithScenery(v,road);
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
function collideWithScenery(v,route){
  // The sports car (sports-car.js) is longer and a little wider.
  const [reach,radius]=v.spec.footprint??[1.17,.81];
  const ix=Math.floor(v.x/20),iy=Math.floor(v.y/20);
  // What lava has buried (walls, rocks, the stumps of trees under a flow a metre deep and more)
  // stops nothing: the car drives over the flow's surface.
  const lava=route.lava?.map.active?route.lava:null,buried=o=>lava&&lava.height(o.x,o.y)>1;
  const low=v.afloat?v.z+boatHull.keel:carBottom(v);
  const high=v.afloat?v.z+boatHull.height:low+v.spec.height;
  const s=Math.sin(v.angle),c=Math.cos(v.angle);
  // All three contact circles share the vehicle's height interval. Use the
  // same test for authored objects and those grown on demand in open country.
  function hit(o){
    if(!overlapsHeight(o,low,high)||route.impacts?.clears(o.x,o.y,undefined,low)||buried(o))return;
    const limit=o.r+radius;
    for(let i=-1;i<=1;i++){
      const x=v.x+s*i*reach-o.x,y=v.y+c*i*reach-o.y;
      const d=Math.hypot(x,y);
      if(d>=limit||d<1e-6)continue;
      const nx=x/d,ny=y/d;
      v.x+=nx*(limit-d);v.y+=ny*(limit-d);
      const inward=v.vx*nx+v.vy*ny;
      if(inward<0){v.vx-=1.12*inward*nx;v.vy-=1.12*inward*ny}
    }
  }
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
    const list=route.obstacles.get((ix+dx)+','+(iy+dy));
    if(list)for(const o of list)hit(o);
  }
  route.wilds?.obstaclesNear(v.x,v.y,3,hit);
}

// Molten lava (eruption.js, lava.js) is no ground to drive on, and the car does not go
// into it: a wheel that would run into the melt stops the car where it was and throws it
// back a little, with smoke from the tyres (v.lavaHeat tells the game how hot it is under
// the car). Where the lava reaches the car itself (a flow runs over it) the car is lost in
// it: after a moment it stands again on the nearest road the lava has not covered. Hot
// crust and the cooled field carry the car; on the crust its tyres smoke.
// Returns whether the car was brought out of the lava.
const lavaProbe={molten:0,heat:0,rock:0,speed:0,total:0};
function lavaStep(v,road,dt,oldX,oldY,terrain,fx,fy){
  const lava=road.lava;
  v.lavaHeat=0;v.lavaWall=false;v.onLava=false;
  if(!lava?.map.active)return false;
  const s=lava.stateAt(v.x,v.y,lavaProbe);
  // On lava, molten or cold, the wheels raise no dust (wheel-dust.js): basalt is no soil.
  v.onLava=s.total>.05&&(!road.hydrology?.earth?.paved(v.x,v.y)||lava.molten(v.x,v.y));
  v.lavaHeat=v.onLava?Math.max(s.heat,s.molten>0?1:0):0;
  if(lava.molten(v.x,v.y)){
    v.lavaTime=(v.lavaTime??0)+dt;
    if(v.lavaTime<1.2)return false;
    const spot=lavaRefuge(road,v.x,v.y);
    placeCar(v,spot,terrain);
    v.lavaTime=0;v.dryX=spot.x;v.dryY=spot.y;
    v.recovered='Engulfed by lava: the car is back on the road';
    return true;
  }
  v.lavaTime=0;
  // The bumper that leads (forwards or in reverse), 2.3 m from the middle.
  const way=Math.sign(v.vx*fx+v.vy*fy)||1,x=v.x+way*fx*2.3,y=v.y+way*fy*2.3;
  if(lava.molten(x,y)){
    v.x=oldX;v.y=oldY;
    const into=(v.vx*fx+v.vy*fy)*way;
    if(into>0){v.vx-=fx*way*into*1.25;v.vy-=fy*way*into*1.25}
    v.lavaHeat=1;v.lavaWall=true;
  }else{
    v.lavaWall=false;
    // Standing close before the front, the car still smokes in its heat.
    if(lava.molten(x+way*fx*1.5,y+way*fy*1.5))v.lavaHeat=Math.max(v.lavaHeat,.4);
  }
  return false;
}
// The tyres smoke on hot lava and at the front of molten lava (v.lavaHeat, set above): puffs
// of smoke from round the car into the wheel dust (wheel-dust.js burst), dt seconds' worth.
export function lavaTyreSmoke(dust,v,dt){
  if(!((v.lavaHeat??0)>.02)){v.lavaSmoke=0;return}
  v.lavaSmoke=(v.lavaSmoke??0)+dt*(3+9*v.lavaHeat);
  for(;v.lavaSmoke>=1;v.lavaSmoke--){
    const a=Math.random()*6.283,r=.6+Math.random()*1.2;
    dust.burst('smoke',v.x+Math.cos(a)*r,v.y+Math.sin(a)*r,v.z+.1,0,0,1.5+Math.random(),[.5,.48,.46],.7,1);
  }
}
// The nearest point of a road that no lava covers, facing along the road.
function lavaRefuge(road,x,y){
  let best=Infinity,spot={x,y,angle:0};
  for(const r of road.roads??[]){
    const pts=r.points;
    for(let i=0;i+1<pts.length;i++){
      const [ax,ay]=pts[i],d=(x-ax)**2+(y-ay)**2;
      if(d>=best||road.lava.height(ax,ay)>.05||road.lava.height(pts[i+1][0],pts[i+1][1])>.05)continue;
      best=d;spot={x:ax,y:ay,angle:Math.atan2(pts[i+1][0]-ax,pts[i+1][1]-ay)};
    }
  }
  return spot;
}
// Advances the player's car by dt seconds on the given road network.
// The plane's step of the game: the flight (plane-physics.js) and what ends it. A crash
// puts the car back on the nearest road; a plane that comes down in water or leaves the
// world is put on the road nearest the shore abreast of it. (The hook for the boat: a
// ditched plane could float there instead, placeBoat(v,road,{x:v.x,y:v.y,angle:v.angle}).)
let seaRoad=null,seaAt=null;
// The level of water deep enough to count at a place, or null (one function per road).
function seaOf(road){
  if(seaRoad!==road){seaRoad=road;seaAt=(x,y)=>waterDepth(road,x,y)>.35?waterLevel(road,x,y):null}
  return seaAt;
}
// The plane arriving by fast travel: fresh, in the air over spot, clear of the ground, the
// water and the roofs, flying on at a cruising speed (arrivalFlight in plane-physics.js).
// Returns where it flies: {x,y,angle,agl,...}.
export function arriveFlying(v,route,spot){
  const air=arrivalFlight(route,spot,seaOf(route));
  resetVehicle(v,route,{x:air.x,y:air.y,angle:air.angle});
  placePlane(v,route,air);
  // The engine runs: the propeller turns at once.
  v.propSpeed=55+185*air.throttle+air.speed*.9;
  return air;
}
function stepAloft(v,input,road,dt){
  const oldX=v.x,oldY=v.y,oldZ=v.z;
  seaOf(road);
  if(v.airborne){v.surface='Air';v.dirt=0}
  else{
    // On its wheels the plane rolls on the ground the car would drive on.
    const near=road.nearest(v.x,v.y),lane=near.road?.lane;
    const shoulder=clamp(Math.max((near.d+(near.pad||0)-4.1)/1.8,(near.pastEnd||0)/1.4),0,1);
    v.dirt=road.hydrology?.earth?.paved(v.x,v.y)?0:Math.max(shoulder,lane?.dirt??0)*(1-(road.yosemitePaved?.(v.x,v.y)??0));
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

// How much of the ground's shaking (an eruption, a meteor's blast) reaches the vehicle, and
// the camera that rides with it: the share of its wheels that bear on the ground; the boat
// feels a little of it through the water, the plane in the air nothing.
const afloatContact=.15;
export function groundContact(v){
  if(v.afloat)return afloatContact;
  const load=v.load;
  if(!load?.length)return v.airborne?0:1;
  let bearing=0;
  for(const l of load)if(l>0)bearing++;
  return bearing/load.length;
}
// Smoothed over this many seconds (v.contact), so that a bump or a hop does not switch it.
const contactLag=.3;
export function stepVehicle(v,input,road,dt){
  const contact=groundContact(v);
  v.contact=(v.contact??contact)+(contact-(v.contact??contact))*(1-Math.exp(-dt/contactLag));
  if(v.flying)return stepAloft(v,input,road,dt);
  if(v.afloat)return stepAfloat(v,input,road,dt);
  // A narrow road counts from its own edge (pad); gravel and tracks are loose ground.
  const near=road.nearest(v.x,v.y),lane=near.road?.lane;
  const shoulder=clamp(Math.max((near.d+(near.pad||0)-4.1)/1.8,(near.pastEnd||0)/1.4),0,1);
  // The quay and the mole of the harbour are paved wherever the car stands on them (harbour.js).
  const quay=road.harbour?.paved(v.x,v.y);
  const dirt=quay||road.hydrology?.earth?.paved(v.x,v.y)?0:Math.max(shoulder,lane?.dirt??0)*(1-(road.yosemitePaved?.(v.x,v.y)??0));
  v.surface=quay?'Pflaster':dirt>.5?(lane&&shoulder<.5?lane.label:'Gelände'):'Asphalt';v.dirt=dirt;
  // The scoria of the volcano's bare cone is coarse: a spinning wheel throws a little dark
  // grit, not a cloud (wheel-dust.js).
  v.grit=volcanoBare(v.x,v.y);
  road.castle?.step(v,dt);
  const terrain=terrainOf(road,dirt,v);
  const oldX=v.x,oldY=v.y,oldZ=v.z;
  stepCar(v,input,terrain,dt);
  // Near the tornado its wind pushes the car round its foot (supercell.js), while the supercell is on;
  // the foot moves with the storm (road.stormFoot, storm-track.js).
  const [windX,windY]=road.supercell?tornadoWind(v.x,v.y,road.stormFoot??undefined):[0,0];
  v.vx+=windX*dt;v.vy+=windY*dt;
  collideWithScenery(v,road);
  const forwardX=Math.sin(v.angle),forwardY=Math.cos(v.angle);
  for(const other of road.traffic||[]){
    if(Math.abs(v.x-other.x)>5||Math.abs(v.y-other.y)>5)continue;
    const bottom=carBottom(v);
    if(bottom>=other.z+other.height||bottom+v.spec.height<=other.z)continue;
    for(const front of [-1.12,1.12])for(const rear of [-1.10,1.10]){
      const dx=v.x+forwardX*front-other.x-other.sin*rear,dy=v.y+forwardY*front-other.y-other.cos*rear;
      const d=Math.hypot(dx,dy);
      if(d<1.6&&d>.001){
        const nx=dx/d,ny=dy/d;v.x+=nx*(1.6-d);v.y+=ny*(1.6-d);
        const inward=v.vx*nx+v.vy*ny;if(inward<0){v.vx-=nx*inward;v.vy-=ny*inward}
      }
    }
  }
  if(lavaStep(v,road,dt,oldX,oldY,terrain,forwardX,forwardY))return;
  const inland=shoreline(v.y)-v.x;
  // In water deeper than its hubs the car floats up and becomes the boat (boat-physics.js):
  // in the sea, the harbour, the river, the lakes; shallower water only drags at the wheels
  // (and so does a brook too narrow for the hull). A car that falls into water floats up too.
  // The depth is the car's own: the water over its wheels, none up on a bridge, a jetty or a
  // quay, nor in the air over the water (boat-physics.js, waterDepth; so riverscape.js, wading).
  const depth=waterDepth(road,v.x,v.y,carBottom(v));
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
  // A car that went over a sea cliff is put back on the cliff road once its wheels are down
  // on the ground; one that comes down into water deep enough to float in becomes the boat
  // there before it touches the bottom (above).
  const rescue=cliffRescue(v.x,v.y,v.z);
  if(rescue&&!v.airborne&&depth<=boatHull.launchDepth){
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
