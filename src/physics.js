import {clamp} from './cloud.js';
import {shoreline} from './regions.js';
import {newWheelState,advanceWheels,wheelRadius} from './wheels.js';

const frontArm=1.22, rearArm=1.38, wheelbase=frontArm+rearArm;
const ratios=[3.20,2.13,1.58,1.23,.99];
const smooth=(a,b,t)=>a+(b-a)*t;
const bodyAxes=(heading,pitch,roll)=>{
  const c=Math.cos(heading),s=Math.sin(heading),p=Math.cos(pitch),q=Math.sin(pitch);
  const u=Math.cos(roll),v=Math.sin(roll);
  return [c*u-s*q*v,-s*u-c*q*v,p*v,s*p,c*p,q,-c*v-s*q*u,s*v-c*q*u,p*u];
};
export function resetVehicle(v,route,spawn={x:1.75,y:0,angle:0}){
  Object.assign(v,{x:1.75,y:0,angle:0,vx:0,vy:0,speed:0,groundSpeed:0,steer:0,yawRate:0,
    distance:0,pitch:0,roll:0,load:0,gear:1,rpm:900,travelPitch:0,travelRoll:0,reverseDelay:0,surface:'Asphalt',brakeLights:false});
  Object.assign(v,{x:spawn.x,y:spawn.y,angle:spawn.angle,dryX:spawn.x,dryY:spawn.y,recovered:false});
  v.wheels=newWheelState();
  updatePose(v,route,1);
}
function updatePose(v,route,dt){
  const c=Math.cos(v.angle),s=Math.sin(v.angle);
  const contact=(x,y)=>route.surface(v.x+c*x+s*y,v.y-s*x+c*y);
  const fl=contact(-.87,frontArm),fr=contact(.87,frontArm);
  const rl=contact(-.87,-rearArm),rr=contact(.87,-rearArm);
  v.groundGrade=(fl+fr-rl-rr)/(2*wheelbase);
  const groundPitch=Math.atan(v.groundGrade);
  const groundRoll=Math.atan2(fr+rr-fl-rl,3.48);
  v.pitch=smooth(v.pitch,groundPitch+v.travelPitch,1-Math.exp(-14*dt));
  v.roll=smooth(v.roll,groundRoll+v.travelRoll,1-Math.exp(-12*dt));
  v.z=(fl+fr+rl+rr)/4+.015;
  v.frame=bodyAxes(v.angle,v.pitch,v.roll);
}
function collideWithTrunks(v,route){
  const ix=Math.floor(v.x/20),iy=Math.floor(v.y/20);
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
    const trees=route.obstacles.get((ix+dx)+','+(iy+dy));
    if(!trees)continue;
    for(const tree of trees){
      // Three overlapping contact circles approximate the footprint of the car.
      for(const longitudinal of [-1.17,0,1.17]){
        const x=v.x+Math.sin(v.angle)*longitudinal-tree.x,y=v.y+Math.cos(v.angle)*longitudinal-tree.y;
        const d=Math.hypot(x,y),limit=tree.r+.81;
        if(d>=limit||d<1e-6)continue;
        const nx=x/d,ny=y/d;
        v.x+=nx*(limit-d);v.y+=ny*(limit-d);
        const inward=v.vx*nx+v.vy*ny;
        if(inward<0){v.vx-=1.12*inward*nx;v.vy-=1.12*inward*ny}
      }
    }
  }
}

const approach=(value,target,step)=>value+clamp(target-value,-step,step);

// An input-driven bicycle model controls heading. Momentum is separate from
// heading so the handbrake can release rear grip without steering the car by itself.
export function stepVehicle(v,input,road,dt){
  const near=road.nearest(v.x,v.y),shoulder=clamp(Math.max((near.d-4.1)/1.8,(near.pastEnd||0)/1.4),0,1);
  const dirt=shoulder*(1-(road.yosemitePaved?.(v.x,v.y)??0));
  v.surface=dirt>.5?'Gelände':'Asphalt';
  const oldSpeed=v.speed,abs=Math.abs(oldSpeed);
  const opposing=(input.brake&&oldSpeed>.05)||(input.gas&&oldSpeed<-.05);
  const both=input.brake&&input.gas;
  v.brakeLights=Boolean(opposing||both||input.hand||(input.brake&&v.reverseDelay>0));
  let speed=oldSpeed;
  if(opposing||both){
    speed=approach(speed,0,smooth(13,8,dirt)*dt);
    if(input.brake)v.reverseDelay=.28;
  }else if(input.gas){
    speed+=smooth(11.0,8.2,dirt)*clamp(1-abs/smooth(94,85,dirt),.20,1)*dt;
    v.reverseDelay=0;
  }else if(input.brake){
    if(v.reverseDelay<=0)speed=Math.max(-7.5,speed-4.3*dt);
    v.reverseDelay=Math.max(0,v.reverseDelay-dt);
  }else v.reverseDelay=0;
  if(Math.abs(speed)>.12||input.gas||(input.brake&&v.reverseDelay<=0)){
    speed-=9.81*v.groundGrade*dt;
  }
  const resistance=smooth(.68,1.55,dirt)+smooth(.00103,.00160,dirt)*speed*speed;
  speed=approach(speed,0,(resistance+(input.hand?16:0))*dt);
  if((opposing||input.hand)&&speed*oldSpeed<=0)speed=0;
  if(Math.abs(speed)<.12&&!input.gas&&!input.brake)speed=0;
  speed=clamp(speed,-8,62);

  // The keyboard requests a turn radius. Releasing it immediately stops the yaw
  // command; visual steering and body roll still settle progressively.
  const steerGoal=input.steer;
  v.steer=approach(v.steer,steerGoal,(steerGoal===0?10:4.8)*dt);
  const response=steerGoal===0?0:v.steer;
  const radius=4.5+.22*abs+.047*abs*abs+.055*Math.max(0,abs-32)**2;
  const yaw=response*speed/radius*smooth(1,.84,dirt)*(input.hand?1.40:1);
  v.angle+=yaw*dt;
  const forwardX=Math.sin(v.angle),forwardY=Math.cos(v.angle);
  const previousSide=v.vx*forwardY-v.vy*forwardX;
  const grip=input.hand?1.45:smooth(14,7,dirt);
  const lateral=previousSide*Math.exp(-dt*grip);
  v.vx=forwardX*speed+forwardY*lateral;
  v.vy=forwardY*speed-forwardX*lateral;
  if(speed===0&&Math.abs(lateral)<.12){v.vx=0;v.vy=0}
  const oldX=v.x,oldY=v.y,oldZ=v.z;
  v.x+=v.vx*dt;v.y+=v.vy*dt;
  collideWithTrunks(v,road);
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
  if(inland>3){v.dryX=v.x;v.dryY=v.y}
  if(inland< -6){
    v.x=v.dryX;v.y=v.dryY;v.angle=-Math.PI/2;v.vx=0;v.vy=0;v.recovered=true;
  }
  v.speed=v.vx*forwardX+v.vy*forwardY;
  v.groundSpeed=Math.hypot(v.vx,v.vy);
  const engineRPM=()=>Math.abs(v.speed)*60/(2*Math.PI*wheelRadius)*3.95*ratios[v.gear-1];
  if(engineRPM()>5700&&v.gear<5)v.gear++;
  if(engineRPM()<2600&&v.gear>1)v.gear--;
  v.rpm=Math.max(900,engineRPM());v.yawRate=yaw;
  v.load=smooth(v.load,clamp((v.speed-oldSpeed)/dt,-15,9),1-Math.exp(-7*dt));
  v.travelPitch=clamp(v.load*.0031,-.036,.025);
  v.travelRoll=clamp(-yaw*speed*.005,-.065,.065);
  updatePose(v,road,dt);
  const dx=v.x-oldX,dy=v.y-oldY,dz=v.z-oldZ;
  const forward=(dx*forwardX+dy*forwardY)*Math.cos(v.pitch)+dz*Math.sin(v.pitch);
  const sideways=dx*forwardY-dy*forwardX;
  if(inland>=-6)advanceWheels(v.wheels,forward,sideways,yaw*dt,v.steer/radius,input.hand);
  v.distance+=Math.hypot(dx,dy,dz);
}
