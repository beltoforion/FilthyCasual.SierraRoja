// Where a vehicle can return to land. The car gets first chance to float
// before these rules are checked, including in the moat and harbour.
import {boatHull,noLanding} from './boat-physics.js';
import {cliffRescue} from './cliffs.js';
import {shoreline} from './regions.js';

// No beach below a cliff. On a flooded quay the keel must clear the stone.
export function canLand(v,route){
  const keel=v.z+boatHull.keel;
  return !cliffRescue(v.x,v.y,v.z)&&!noLanding(route,v.x,v.y,keel)
    &&!noLanding(route,v.x+boatHull.bow*Math.sin(v.angle),v.y+boatHull.bow*Math.cos(v.angle),keel);
}

// Return a recovery destination, or remember a safe place for a boat lost at sea.
export function checkRecovery(v,route){
  const cliff=cliffRescue(v.x,v.y,v.z);
  if(cliff&&!v.airborne&&v.wade<=boatHull.launchDepth)
    return {...cliff,message:'Vehicle recovered to the cliff road'};
  const lane=route.castle?.rescue(v);
  if(lane)return {...lane,message:'Vehicle recovered from the castle moat'};
  const quay=route.harbour?.rescue(v);
  if(quay)return {...quay,message:'Vehicle recovered to the quay'};
  // Puddles are safe. Never record the river bed or a point in mid-air.
  if(!v.airborne&&!cliff&&v.wade<=.14&&shoreline(v.y)-v.x>3){v.dryX=v.x;v.dryY=v.y}
  return null;
}

// The nearest point of a road that no lava covers, facing along the road.
export function lavaRefuge(road,x,y){
  let best=Infinity,spot={x,y,angle:0};
  for(const r of road.roads??[]){
    const pts=r.points;
    for(let i=0;i+1<pts.length;i++){
      const [ax,ay]=pts[i],d=(x-ax)**2+(y-ay)**2;
      if(d>=best||road.lava.height(ax,ay)>.05||road.lava.height(pts[i+1][0],pts[i+1][1])>.05)continue;
      best=d;spot={x:ax,y:ay,angle:Math.atan2(pts[i+1][0]-ax,pts[i+1][1]-ay)};
    }
  }
  return {...spot,message:'Engulfed by lava: the car is back on the road'};
}
