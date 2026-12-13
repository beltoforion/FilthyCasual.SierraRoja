// The car afloat: where there is water, and how the boat moves on it.
//
// Water is asked of the sea itself (sea.js: the surface the shader draws, swell and wind sea
// at the frame's clock) and of the ground under it; nothing here knows a region by its
// coordinates. A further water body joins by pushing a function (x,y) => level or null onto
// route.waters: so the inland waters do (riverscape.js: the river with its falling level, the
// estuary, the lakes). Such a water lies calm; where it runs out into the sea its level
// goes over into the sea's across the shoreline.
//   route.seaClock     shader time of the frame (seconds), set by the game every frame
//   route.seaRough     0 calm, 1 thunderstorm
//   route.inlandFlow   (x,y,out) => whether there is water; out = its current [m/s, m/s]
//   route.waterSolids  what stands in the inland waters: circles {x,y,r,bottom,top}
//
// The boat is a rigid hull on that surface: it heaves, pitches and rolls after the water
// under bow, stern and both sides, with the lag of a spring; out of the water it falls. It
// is pushed by its propeller and steered by its rudder, so it has way to lose, drifts
// sideways through a turn, turns wider the faster it goes, lifts its bow as it climbs onto
// the plane and leans into a turn. Where the water is shallower than its draught the keel
// drags on the ground; it never climbs dry land. A current carries it: thrust, drag and
// rudder act on its way through the water, not over the ground.
import {overlapsHeight} from './collision.js';
import {seaHeight} from './sea.js';
import {reefLee} from './promenade-plan.js';
import {shoreline} from './regions.js';
import {harbourShelter,partAt} from './harbour.js';
import {bodyAxes} from './vehicle-model.js';
import {wheelRadius} from './wheels.js';

const gravity=9.81;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const approach=(value,target,step)=>value+clamp(target-value,-step,step);
const smoothstep=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};

// The hull in the car's body coordinates (z = 0 is the plane the wheels stand on): where
// its waterline lies, how deep keel, forefoot and stern reach, and where bow, stern and the
// sides are probed. boat-form.js builds the hull to these numbers.
export const boatHull=Object.freeze({waterline:.38,keel:.10,bowKeel:.20,sternKeel:.125,bow:2.1,stern:-2.2,half:.70,
  // The highest thing aboard (the stern light on its staff): 1.35 m above the water.
  height:1.73,
  // Deeper than this a car floats up and becomes the boat (about the height of its hubs).
  launchDepth:.38,
  // An inland water must carry the hull all round: the mean depth on a ring of this radius.
  room:3.6,
  // The open sea ends here: metres offshore and along the coast where a current sets in
  // that brings the boat back, and where it is fetched back at the latest.
  offshore:[1400,2400],south:[-2400,-2900],north:[3300,3800]});
export const boatSpec=Object.freeze({
  // Full ahead the engine holds 85 km/h (23.6 m/s, 46 knots) on the plane: thrust and drag balance there.
  thrust:4.5,thrustSpeed:86,astern:1.1,crashStop:2.2,throttleRate:1.7,
  drag:[.08,.0045],planeRelief:.45,asternDrag:3,sideDrag:[2.4,1.1],
  // Full helm: the minimum radius in metres grows with the square of forward speed.
  plane:[4.5,9],turnRadius:3.8,turnSpread:.09,propWalk:.43,yawRate:3.6,steerIn:3.2,steerOut:4.2,
  // The hull follows the water under it closely (a spring near its critical damping); in
  // a rough sea the bow answers later, so it digs into the waves.
  heave:150,heaveDamp:23,pitch:[100,26],pitchDamp:[19,8],roll:70,rollDamp:15,
  // Trim by speed: level when slow, bow up over the hump as it climbs out of its own wave,
  // then a steady few degrees on the plane with the hull lifted and the forefoot clear.
  hump:.088,humpSpeed:5.3,humpWidth:1.9,trim:.066,trimSpeed:[5.5,8.5],planeLift:.05,lean:.045,
  // Way above what the engine can hold (a car that drove in fast) is shed within a second.
  top:85/3.6,shed:4.5,
  groundGrip:.9,groundDepth:.22,climb:.40,landSpeed:1.2,landHold:.6});

const groundOf=route=>route.impacts?(x,y)=>route.surface(x,y)+route.impacts.height(x,y):(x,y)=>route.surface(x,y);
// Behind the harbour's mole the sea lies calm (route.harbour, harbour.js): how much of the
// swell the mole keeps off a place, 0 to 1. The shelter changes slowly from place to place
// and is asked for every fleck of foam, so it is read from a grid that fills as it is used.
const leeBox=[636,-66,800,128],leeStep=2,leeWide=Math.ceil((leeBox[2]-leeBox[0])/leeStep)+2,leeHigh=Math.ceil((leeBox[3]-leeBox[1])/leeStep)+2;
let leeGrid=null;
function leeAt(i,j){
  const k=j*leeWide+i;
  if(leeGrid[k]<0)leeGrid[k]=harbourShelter(leeBox[0]+i*leeStep,leeBox[1]+j*leeStep);
  return leeGrid[k];
}
const inHarbourBox=(route,x,y)=>!!route.harbour&&x>=leeBox[0]&&x<=leeBox[2]&&y>=leeBox[1]&&y<=leeBox[3];
export function waterLee(route,x,y){
  if(!inHarbourBox(route,x,y))return route.harbour?reefLee(x,y):0;
  leeGrid??=new Float32Array(leeWide*leeHigh).fill(-1);
  const gx=(x-leeBox[0])/leeStep,gy=(y-leeBox[1])/leeStep,i=Math.floor(gx),j=Math.floor(gy),fx=gx-i,fy=gy-j;
  return (leeAt(i,j)*(1-fx)+leeAt(i+1,j)*fx)*(1-fy)+(leeAt(i,j+1)*(1-fx)+leeAt(i+1,j+1)*fx)*fy;
}
// The level of a water body that is not the sea (a river, a lake), or null.
function bodyLevel(route,x,y){
  if(route.waters)for(const body of route.waters){const level=body(x,y);if(level!=null)return level}
  return null;
}
// Where an inland water meets the sea (the mouth of the estuary), the sea is drawn from the
// shoreline outward: over these metres about it the still level goes over into the sea's.
const mouthBlend=[-3,5];
const seaAt=(route,x,y,sigma)=>seaHeight(x,y,route.seaClock??0,route.seaRough??0,sigma,null,waterLee(route,x,y));
// The height of the water's surface at a place, wherever that is (0 inland of the sea).
// sigma: the width of what rides on it (short waves pass under a wide thing).
export function waterLevel(route,x,y,sigma=2.25){
  const still=bodyLevel(route,x,y),flood=route.tsunami?.levelAt(x,y);
  if(flood!=null&&flood>(still??0))return flood;
  if(still==null)return seaAt(route,x,y,sigma);
  const out=x-shoreline(y);
  if(out<=mouthBlend[0])return still;
  return still+(seaAt(route,x,y,sigma)-still)*smoothstep(mouthBlend[0],mouthBlend[1],out);
}
// The level of the still inland water at a place, or null on land and in the sea: there the
// water has no swell (the renderer cuts the hull by this plane instead of the sea's surface).
export function stillWater(route,x,y){
  const still=bodyLevel(route,x,y),flood=route.tsunami?.levelAt(x,y);
  if(flood!=null&&flood>(still??0))return flood;
  return still!=null&&x-shoreline(y)<.5*(mouthBlend[0]+mouthBlend[1])?still:null;
}
// Metres of water over the ground at a place; 0 or less on dry land. With `bottom`, the
// height of a thing's underside (the plane the car's wheels stand on), it is how deep that
// thing is in the water: the water over the higher of the two, so 0 or less for a car up on
// a bridge, a jetty or a quay, or still in the air over the water.
export function waterDepth(route,x,y,bottom=-Infinity){
  // The sea reaches as far as its shoreline; a hollow further inland is no water.
  // (The harbour's basin is dredged into the old shore: there the ground lies under water.)
  if(x<shoreline(y)-2&&route.tsunami?.levelAt(x,y)==null&&bodyLevel(route,x,y)==null&&!(inHarbourBox(route,x,y)&&route.surface(x,y)<-.3))return 0;
  return waterLevel(route,x,y)-Math.max(groundOf(route)(x,y),bottom);
}
// The plane a car's wheels stand on: its underside for the water (waterDepth, route.wading).
export const carBottom=v=>v.z-(v.spec?.ride??0);
// Whether a car floats up at a place where the water is `depth` deep. In the sea it does in
// any water deeper than its hubs. An inland water must also have room for the hull: the pool
// of a brook, deep enough but two strides wide, is waded through.
export function floatsAt(route,x,y,depth=waterDepth(route,x,y)){
  const H=boatHull;
  if(!(depth>H.launchDepth))return false;
  if(stillWater(route,x,y)==null)return true;
  let sum=0;
  for(let k=0;k<8;k++)sum+=Math.max(0,waterDepth(route,x+H.room*ring[k][0],y+H.room*ring[k][1]));
  return sum>8*H.launchDepth;
}
// The current at a place (route.inlandFlow), none in the sea: into `flow`, which is returned.
const flow=[0,0];
function currentAt(route,x,y){
  if(route.tsunami?.current(x,y,flow))return flow;
  if(!route.inlandFlow||!route.inlandFlow(x,y,flow)){flow[0]=0;flow[1]=0;return flow}
  const out=x-shoreline(y);
  if(out>mouthBlend[0]){const k=1-smoothstep(mouthBlend[0],mouthBlend[1],out);flow[0]*=k;flow[1]*=k}
  return flow;
}

// Sets the boat afloat at spawn = {x,y,angle}, at rest on the water as it is now.
export function placeBoat(v,route,spawn){
  Object.assign(v,{x:spawn.x,y:spawn.y,angle:spawn.angle,vx:0,vy:0,vz:0,yawRate:0,pitchRate:0,rollRate:0,
    steer:0,steerAngle:0,speed:0,groundSpeed:0,reverseDelay:0,brakeLights:false,airborne:false});
  launchBoat(v);
  const s=Math.sin(v.angle),c=Math.cos(v.angle),H=boatHull;
  const hb=waterLevel(route,v.x+s*H.bow,v.y+c*H.bow),hs=waterLevel(route,v.x+s*H.stern,v.y+c*H.stern);
  const hp=waterLevel(route,v.x-c*H.half,v.y+s*H.half),hr=waterLevel(route,v.x+c*H.half,v.y-s*H.half);
  v.z=(hb+hs+hp+hr+2*waterLevel(route,v.x,v.y))/6-H.waterline;
  v.pitch=Math.atan((hb-hs)/(H.bow-H.stern));v.roll=Math.atan((hr-hp)/(2*H.half));
  v.frame=bodyAxes(v.angle,v.pitch,v.roll);
  v.slam=0;
  return v;
}
// The car floats up: from now on stepBoat moves it. Its speed and pose carry over.
export function launchBoat(v,splash=0){
  v.afloat=true;v.stow=Math.hypot(v.vx??0,v.vy??0)>2.2?1:0;v.throttle=0;v.aground=0;v.landHold=0;v.wet=true;v.plane=0;v.bowDip=0;
  v.slam=Math.max(v.slam??0,splash);
  v.load?.fill(0);
  if(v.wheels){v.wheels.slip.fill(0);v.wheels.spin.fill(0)}
}

// What stands in the harbour's water (route.harbour, harbour.js): quay walls, the mole and
// its rock, jetties and their piles, moored hulls and buoys. The hull is five circles along
// the keel; one that touches something is pushed out of it, the boat loses the way it had
// towards it and a part of the rest, and is turned off by a push at bow or stern. The
// slipway is no wall: there the keel grounds as on a beach.
const hullCircles=[[2.25,.42],[1.35,.78],[.4,.92],[-.6,.92],[-1.65,.88]];
const ring=Array.from({length:8},(_,k)=>[Math.cos(k*Math.PI/4),Math.sin(k*Math.PI/4)]);
const stone=kind=>kind!=null&&kind!=='slip'&&kind!=='hull'&&kind!=='buoy'&&kind!=='pile';
export function collideHarbour(v,route,dt){
  const harbour=route.harbour;
  if(!harbour||v.x<leeBox[0]-4||v.x>leeBox[2]+4||v.y<leeBox[1]-4||v.y>leeBox[3]+4)return;
  const hazards=harbour.hazards,keel=v.z+boatHull.keel;
  for(let pass=0;pass<2;pass++)for(let k=0;k<hullCircles.length;k++){
    const s=Math.sin(v.angle),c=Math.cos(v.angle),o=hullCircles[k][0],r=hullCircles[k][1],cx=v.x+s*o,cy=v.y+c*o;
    let nx=0,ny=0,deep=0,slim=false;
    for(let i=0;i<hazards.length;i++){
      const h=hazards[i];
      if(!overlapsHeight(h,keel,v.z+boatHull.height))continue;
      const ex=h.x1-h.x0,ey=h.y1-h.y0,l=ex*ex+ey*ey,t=l?clamp(((cx-h.x0)*ex+(cy-h.y0)*ey)/l,0,1):0;
      const dx=cx-h.x0-ex*t,dy=cy-h.y0-ey*t,d=Math.hypot(dx,dy),over=h.r+r-d;
      if(over>deep){deep=over;slim=h.kind!=='hull';if(d>1e-6){nx=dx/d;ny=dy/d}else{nx=-s;ny=-c}}
    }
    if(deep>0&&slim){normal[0]=nx;normal[1]=ny;glance(normal,s,c);nx=normal[0];ny=normal[1]}
    if(deep<=0&&stone(harbour.solid(cx,cy,r,keel))){
      // Stone, timber or rock: away from where it stands round the circle.
      let bx=0,by=0;
      for(let a=0;a<8;a++)if(stone(harbour.solid(cx+r*ring[a][0],cy+r*ring[a][1],0,keel))){bx+=ring[a][0];by+=ring[a][1]}
      if(stone(harbour.solid(cx,cy,0,keel))){bx-=s*Math.sign(o||1);by-=c*Math.sign(o||1)}
      const l=Math.hypot(bx,by),speed=Math.hypot(v.vx,v.vy);
      if(l>1e-6){nx=-bx/l;ny=-by/l}else if(speed>1e-6){nx=-v.vx/speed;ny=-v.vy/speed}else{nx=-s*Math.sign(o||1);ny=-c*Math.sign(o||1)}
      deep=.07;
    }
    if(deep>0)strike(v,nx,ny,deep,o,s,c);
  }
}
// The hull has run `deep` metres into something that stands at normal (nx, ny) from the
// circle `o` metres ahead of the middle: it is pushed out of it, loses the way it had towards
// it (a little is thrown back) and a part of the rest, and is turned off by the push.
function strike(v,nx,ny,deep,o,s,c){
  const out=Math.min(deep,.5);
  v.x+=nx*out;v.y+=ny*out;
  const into=v.vx*nx+v.vy*ny;
  if(into<0){
    const keep=clamp(1+into/14,.45,1);
    v.vx=(v.vx-1.15*into*nx)*keep;v.vy=(v.vy-1.15*into*ny)*keep;
    v.slam=Math.max(v.slam??0,Math.min(.35,-into/20));
    v.yawRate+=clamp((nx*c-ny*s)*o*-into*.35,-1.2,1.2);
    v.yawRate=clamp(v.yawRate,-2.5,2.5);
  }
}
// A slim thing (a buoy, a pile, a post) met stem on: the bow glances off to one side of it.
function glance(n,s,c){
  const side=n[0]*c-n[1]*s,lean=.45-Math.abs(side);
  if(lean>0){n[0]+=(side<0?-1:1)*lean*c;n[1]-=(side<0?-1:1)*lean*s;const l=Math.hypot(n[0],n[1]);n[0]/=l;n[1]/=l}
}
const normal=[0,0];

// What stands in the inland waters (route.waterSolids, riverscape.js): the piers of the
// bridges, the piles and decks of the landings, boulders, moored skiffs, trunks on the
// banks. Circles between two heights (the boat passes under a bridge's railing,
// not through its pier). They are sorted once into a grid, each into every cell its circle
// can reach a hull circle from, so that a step looks into one cell per hull circle.
const solidCell=6,solidReach=1.5;
let solidList=null,solidCount=-1,solidGrid=null;
const cellKey=(i,j)=>(i+8192)*16384+j+8192;
function solidsNear(route,x,y){
  const list=route.waterSolids;
  if(list!==solidList||list.length!==solidCount){
    solidList=list;solidCount=list.length;solidGrid=new Map();
    for(const o of list){
      const reach=o.r+solidReach;
      for(let i=Math.floor((o.x-reach)/solidCell);i<=Math.floor((o.x+reach)/solidCell);i++)
        for(let j=Math.floor((o.y-reach)/solidCell);j<=Math.floor((o.y+reach)/solidCell);j++){
          let cell=solidGrid.get(cellKey(i,j));
          if(!cell)solidGrid.set(cellKey(i,j),cell=[]);
          cell.push(o);
        }
    }
  }
  return solidGrid.get(cellKey(Math.floor(x/solidCell),Math.floor(y/solidCell)));
}
export function collideSolids(v,route){
  if(!route.waterSolids?.length)return;
  const H=boatHull,low=v.z+H.keel,high=v.z+H.height;
  for(let pass=0;pass<2;pass++)for(let k=0;k<hullCircles.length;k++){
    const s=Math.sin(v.angle),c=Math.cos(v.angle),o=hullCircles[k][0],r=hullCircles[k][1],cx=v.x+s*o,cy=v.y+c*o;
    const near=solidsNear(route,cx,cy);
    if(!near)continue;
    let deep=0,slim=false;
    for(let i=0;i<near.length;i++){
      const t=near[i];
      if(!overlapsHeight(t,low,high))continue;
      const dx=cx-t.x,dy=cy-t.y,d=Math.hypot(dx,dy),over=t.r+r-d;
      if(over>deep&&!route.impacts?.clears(t.x,t.y)){
        deep=over;slim=t.r<.45;
        if(d>1e-6){normal[0]=dx/d;normal[1]=dy/d}else{normal[0]=-s;normal[1]=-c}
      }
    }
    if(deep<=0)continue;
    if(slim)glance(normal,s,c);
    strike(v,normal[0],normal[1],deep,o,s,c);
  }
}

// The hull cannot climb a quay from below, but it can settle on a flooded deck.
export function noLanding(route,x,y,keel=-Infinity){
  if(!inHarbourBox(route,x,y))return false;
  return stone(route.harbour.solid(x,y,0,keel));
}

// Advances the boat by dt seconds. Returns 'land' when the keel has run onto a beach with
// way on (or the helmsman keeps the throttle open aground): the caller lets the car drive on.
export function stepBoat(v,input,route,dt,canLand=()=>true){
  const H=boatHull,B=boatSpec,open=groundOf(route);
  // At sea level a quay is a wall above the dredged bed. A flood can lift
  // the hull over it, in which case the deck supports it as the water recedes.
  const ground=inHarbourBox(route,v.x,v.y)?(x,y)=>{
    const part=partAt(x,y);
    if(!part||part==='slip')return open(x,y);
    const deck=route.harbour.deck(x,y);
    return v.z+H.keel>=deck?deck:-2.2;
  }:open;
  const s=Math.sin(v.angle),c=Math.cos(v.angle);
  // In a storm the hull is thrown about by the short steep seas too, which a calm day does not have.
  const wide=2.25-1.2*clamp(route.seaRough??0,0,1);
  const hb=waterLevel(route,v.x+s*H.bow,v.y+c*H.bow,wide),hs=waterLevel(route,v.x+s*H.stern,v.y+c*H.stern,wide);
  const hp=waterLevel(route,v.x-c*H.half,v.y+s*H.half,wide),hr=waterLevel(route,v.x+c*H.half,v.y-s*H.half,wide);
  const sea=(hb+hs+hp+hr+2*waterLevel(route,v.x,v.y,wide))/6;
  // The boat's way through the water: an inland water runs, and carries it along.
  const stream=currentAt(route,v.x,v.y),flowX=stream[0],flowY=stream[1];
  v.flowX=flowX;v.flowY=flowY;v.still=stillWater(route,v.x,v.y);
  const vf=(v.vx-flowX)*s+(v.vy-flowY)*c,vr=(v.vx-flowX)*c-(v.vy-flowY)*s;
  // While the car is still turning into the boat it stays as deep as it waded: lift and
  // trim come with the finished hull (v.boat: the boat's share in the shape, set by the game).
  const formed=smoothstep(.55,1,v.boat??1);
  const plane=smoothstep(B.plane[0],B.plane[1],vf),lift=B.planeLift*plane*formed,float=sea-H.waterline+lift;
  v.plane=plane;
  // Under way the fenders are taken in (render.js lays them on the side decks); at rest
  // and aground they hang out again.
  v.stow=Math.max(0,Math.min(1,(v.stow??0)+(Math.abs(vf)>2.2&&!(v.aground>.3)?dt/.9:-dt/1.2)));

  // The ground under forefoot, keel and stern: how far it carries the hull above where it floats.
  const gb=ground(v.x+s*H.bow,v.y+c*H.bow),g0=ground(v.x,v.y),gs=ground(v.x+s*H.stern,v.y+c*H.stern),sp=Math.sin(v.pitch);
  const support=Math.max(g0-H.keel,gb-H.bowKeel-H.bow*sp,gs-H.sternKeel-H.stern*sp);
  const lifted=support-float,aground=clamp(lifted/B.groundDepth,0,1);
  v.aground=aground;
  // Where each end of the hull comes to rest: on the water, or on the sand under its keel.
  const restBow=Math.max(hb-H.waterline+lift,gb-H.bowKeel),restStern=Math.max(hs-H.waterline+lift,gs-H.sternKeel);
  const rest=Math.max(float,g0-H.keel,(restStern*H.bow-restBow*H.stern)/(H.bow-H.stern)-.02);
  const wet=v.z-float<.30;
  if(wet&&!v.wet&&v.vz<-1.2)v.slam=Math.max(v.slam??0,Math.min(1,-v.vz/5));
  v.wet=wet;v.airborne=!wet;

  // Helm and throttle. Braking is the engine going astern; the space bar closes the throttle.
  // input.power (-1 to 1) sets the lever anywhere between (a gamepad, the bench).
  const want=input.hand?0:input.power!=null?clamp(input.power,-1,1):input.gas&&!input.brake?1:input.brake&&!input.gas?-1:0;
  v.throttle=approach(v.throttle??0,want,(want===0?1.5:1)*B.throttleRate*dt);
  const steer=clamp(input.steer||0,-1,1);
  v.steer=approach(v.steer,steer,(steer===0?B.steerOut:B.steerIn)*dt);
  let af=0,ar=0;
  if(wet){
    const t=v.throttle,bite=1-aground;
    af=bite*(t>0?B.thrust*t*clamp(1-vf/B.thrustSpeed,.2,1):t*(vf>.5?B.crashStop:B.astern));
    const speed=Math.abs(vf),resist=(B.drag[0]*speed+B.drag[1]*speed*speed*(1-B.planeRelief*plane))*(vf<0?B.asternDrag:1)*(input.hand?2.2:1);
    af-=Math.sign(vf)*resist;
    if(vf>B.top)af-=B.shed*(vf-B.top);
    ar=-(B.sideDrag[0]*vr+B.sideDrag[1]*vr*Math.abs(vr))*(1-.3*plane);
    // The rudder turns the boat by its way through the water, and a little by the propeller's wash.
    const slow=1-smoothstep(0,3,Math.abs(vf));
    const yawGoal=v.steer*(vf/(B.turnRadius+B.turnSpread*vf*vf)+B.propWalk*slow*(t>0?t:.45*t)*bite);
    v.yawRate+=(yawGoal-v.yawRate)*(1-Math.exp(-B.yawRate*dt));
  }
  v.vx+=(af*s+ar*c)*dt;v.vy+=(af*c-ar*s)*dt;

  // Heave, pitch and roll after the water, with the lag and overshoot of a floating body.
  let az=-gravity;
  if(wet)az=-B.heave*(v.z-rest)-B.heaveDamp*v.vz;
  v.vz+=az*dt;v.z+=v.vz*dt;
  // The keel stays in the water: never more than a hand's breadth out of it or under it.
  if(wet&&v.z>rest+.05){v.z=rest+.05;if(v.vz>0)v.vz*=.5}
  if(wet&&v.z<rest-.12){v.z=rest-.12;if(v.vz<0)v.vz*=.5}
  const hump=vf>0?B.hump*Math.exp(-(((vf-B.humpSpeed)/B.humpWidth)**2)):0;
  const trim=hump+B.trim*smoothstep(B.trimSpeed[0],B.trimSpeed[1],vf)+.006*clamp(af,-3,3);
  const pitchGoal=Math.atan((restBow-restStern)/(H.bow-H.stern))+trim*(1-.6*aground)*formed;
  // High and dry on its keel the hull lies over on one bilge (five degrees, to the side it leant).
  const list=.087*smoothstep(.55,1,aground)*(v.roll<0?-1:1);
  const rollGoal=Math.atan((hr-hp)/(2*H.half))-clamp(B.lean*v.yawRate*vf,-.4,.4)*(.4+.6*plane)+list;
  const hold=wet?1:.15,rough=clamp(route.seaRough??0,0,1);
  const pitchK=B.pitch[0]+(B.pitch[1]-B.pitch[0])*rough,pitchC=B.pitchDamp[0]+(B.pitchDamp[1]-B.pitchDamp[0])*rough;
  v.pitchRate+=(hold*pitchK*(pitchGoal-v.pitch)-pitchC*v.pitchRate)*dt;
  v.rollRate+=(hold*B.roll*(rollGoal-v.roll)-B.rollDamp*v.rollRate)*dt;
  v.pitch+=v.pitchRate*dt;v.roll+=v.rollRate*dt;
  v.x+=v.vx*dt;v.y+=v.vy*dt;v.angle+=v.yawRate*dt;
  // Resolve support first so the falling hull cannot dip into a deck and
  // get pushed sideways by its walls on every step of the backwash.
  if(aground>0&&v.z<support){v.z=support;if(v.vz<0)v.vz=0}
  collideHarbour(v,route,dt);
  collideSolids(v,route);
  // How deep the bow digs into the water ahead: spray in waves.
  v.bowDip=clamp(hb-H.waterline-(v.z+H.bow*Math.sin(v.pitch))-.05,0,.5);

  // Aground: the keel rests on the sand, which takes the boat's way softly, the more the
  // higher the hull is carried.
  let landed=false;
  if(aground>0){
    const gx=(ground(v.x+.6,v.y)-ground(v.x-.6,v.y))/1.2,gy=(ground(v.x,v.y+.6)-ground(v.x,v.y-.6))/1.2,slope=Math.hypot(gx,gy);
    const speed=Math.hypot(v.vx,v.vy);
    if(speed>0){
      // The ground holds what runs up it; a hull that backs off towards deeper water slides
      // down the bank and comes free (a steep river bank is no trap).
      const off=slope>1e-4&&v.vx*gx+v.vy*gy<0?.25:1;
      const loss=Math.min(speed,(B.groundGrip*gravity*aground+1.5*aground*speed)*dt*off);
      v.vx*=1-loss/speed;v.vy*=1-loss/speed;
    }
    v.yawRate*=Math.exp(-5*aground*dt);
    const uphill=slope>1e-4?(v.vx*gx+v.vy*gy)/slope:0;
    const beach=slope<.45&&canLand(v);
    // With way on, the hull runs up the beach and the wheels take over; so they do when
    // the throttle stays open aground.
    v.landHold=aground>.25&&want>0?(v.landHold??0)+dt:0;
    if(beach&&((aground>.3&&v.vx*s+v.vy*c>B.landSpeed&&uphill>0)||v.landHold>B.landHold))landed=true;
    else if(slope>1e-4){
      // No boat climbs dry land: what would lift it further stops it and sets it back.
      if(lifted>B.climb){
        if(uphill>0){v.vx-=uphill*gx/slope;v.vy-=uphill*gy/slope}
        const back=Math.min(.06,(lifted-B.climb)/Math.max(slope,.05));
        v.x-=gx/slope*back;v.y-=gy/slope*back;
      }
      // Where it cannot land, any throttle works it free towards deeper water.
      if(!beach&&aground>.25&&v.throttle!==0){v.vx-=1.5*gx/slope*dt;v.vy-=1.5*gy/slope*dt}
    }
  }else v.landHold=0;
  // Far out a current sets back towards the coast.
  const out=v.x-shoreline(v.y);
  if(out>H.offshore[0])v.vx-=Math.min(3,(out-H.offshore[0])/100)*dt;
  if(v.y>H.north[0])v.vy-=Math.min(3,(v.y-H.north[0])/100)*dt;
  if(v.y<H.south[0])v.vy+=Math.min(3,(H.south[0]-v.y)/100)*dt;

  // The wheels hang free under the hull while they are still there.
  const w=v.wheels;
  if(w)for(let i=0;i<w.rotation.length;i++){
    w.rotation[i]=(w.rotation[i]+vf*dt/wheelRadius)%(2*Math.PI);
    w.steering[i]=v.spec?.wheels[i]?.steers?approach(w.steering[i],.35*v.steer,2*dt):0;
    w.travel[i]=approach(w.travel[i],-.07,.5*dt);w.slip[i]=0;w.spin[i]=0;
    v.load[i]=0;v.ground[i]=sea;
  }
  v.steerAngle=.35*v.steer;v.brakeLights=false;
  v.speed=v.vx*Math.sin(v.angle)+v.vy*Math.cos(v.angle)+0;
  v.groundSpeed=Math.hypot(v.vx,v.vy);
  v.frame=bodyAxes(v.angle,v.pitch,v.roll);
  return landed?'land':null;
}
// Whether the boat has left the sea for good and must be fetched back.
export function boatLost(v){
  const H=boatHull;
  return v.x-shoreline(v.y)>H.offshore[1]||v.y>H.north[1]||v.y<H.south[1];
}
