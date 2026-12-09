// Car and aeroplane as one vehicle: the player asks for the plane (key T, in turn with the cars), the physics
// flies it (vehicle.flying, physics.js and plane-physics.js), and its shape follows
// (engine/morph.js): into the plane where the car stands or rolls, and back into the car
// wherever the plane is: on the ground it rolls on, in the air it falls. Or when the game sets
// it down as the car.
//
//   const plane=makePlaneControl(carShape,{sports:sportsForm});   // carShape: makeMorphState
//   plane.attach(addPlaneForm(car));                               // the number of the plane's form
//   plane.toggle(vehicle,route,{afloat,busy})                      // key T: null, or why not
//   every frame, after the physics and before the boat's step:
//     plane.step(vehicle); … vehicle.morphLeg=carShape.step(dt).leg();
//     if(plane.involved){vehicle.morph=plane.sportsShare()} vehicle.planeShare=plane.share();
//
// plane.choose() sets which car the plane turns back into.
import {planeWave,planeSeconds,planeName,planeLines} from './plane-form.js';
import {launchPlane} from './plane-physics.js';
import {westPortal,boreX,boreY,boreLength} from './yosemite-road.js';

export {planeName};
// The plane's box in the car's frame (centre, half span and half length): the swarm of a
// fast travel takes it apart and builds it again with a wave across all of it (fast-travel.js).
export const planeBody=Object.freeze({centre:[0,(planeLines.nose+planeLines.tail)/2,1.2],half:[planeLines.span/2,(planeLines.nose-planeLines.tail)/2]});

export function makePlaneControl(shape,{rally=0,sports=1}={}){
  let form=-1,land=shape.goal;
  const isCar=f=>f===rally||f===sports;
  const control={
    shape,
    get form(){return form},
    // The car the plane becomes again (a form number).
    get land(){return land},
    attach(number){form=number;if(isCar(shape.goal))land=shape.goal},
    // Whether the vehicle is the plane or on its way to it.
    get flying(){return form>0&&shape.goal===form},
    // Whether the plane has a part in the shape shown.
    get involved(){return form>0&&(shape.from===form||shape.to===form||shape.goal===form)},
    // The plane's share in the shape, and the sports car's in the car that is left.
    share:()=>form>0?shape.weight(form):0,
    sportsShare:()=>land===sports?1:0,
    // On the ground the car becomes the plane where it is. The plane becomes the car wherever it
    // is: the car keeps its way, rolls on, or falls from the air (physics.js, vehicle-model.js).
    // Returns null when the change starts, else why not: 'afloat', 'busy' (a fast travel), 'roof'.
    toggle(vehicle,route,{afloat=false,busy=false,roofed=false}={}){
      if(form<1||busy)return 'busy';
      if(vehicle.flying){
        // The car takes over the plane's motion: its speed along the nose, no spin of its own.
        vehicle.flying=false;
        vehicle.speed=vehicle.vx*Math.sin(vehicle.angle)+vehicle.vy*Math.cos(vehicle.angle);
        vehicle.pitchRate=0;vehicle.rollRate=0;
        return null;
      }
      if(afloat)return 'afloat';
      if(roofed)return 'roof';
      launchPlane(vehicle,route);
      return null;
    },
    // Follows the physics. The wave runs from the nose to the tail and out along the wings
    // on the way to the plane, and back the same way on the way to the car.
    step(vehicle){
      if(form<1)return control;
      if(vehicle.placed){
        // Set down somewhere (a reset, a rescue, the bench): no blend.
        if(control.involved||vehicle.flying){
          if(isCar(shape.goal))land=shape.goal;
          shape.set(vehicle.flying?form:land);
        }
        // A plane set down is no business of the boat's.
        if(vehicle.flying)vehicle.placed=false;
      }else if(vehicle.flying&&shape.goal!==form){
        if(isCar(shape.goal))land=shape.goal;
        shape.goTo(form,{seconds:planeSeconds.out,wave:planeWave});
      }else if(!vehicle.flying&&shape.goal===form){
        shape.goTo(land,{seconds:planeSeconds.back,wave:planeWave});
      }
      return control;
    },
    // Chooses the car the plane becomes again: the other one, or the given form.
    choose(next=land===sports?rally:sports){land=next;return land},
  };
  return control;
}

// Whether there is a roof over a place (a building or the tunnel): no room to unfold wings.
export function roofedAt(route,x,y,z){
  const dx=x-westPortal[0],dy=y-westPortal[1],s=dx*boreX+dy*boreY,u=-dx*boreY+dy*boreX;
  if(s>-6&&s<boreLength+6&&Math.abs(u)<9)return true;
  for(const box of route.rainShelters??[]){
    if(x>box[0]-4&&x<box[2]+4&&y>box[1]-4&&y<box[3]+4&&z<box[4])return true;
  }
  return false;
}

// What the plane's moving parts show (plane-form.js planeShader), from the flight's state:
// the propeller's angle and how far it has blurred into a disc, the control surfaces, the
// flaps and the clock of the beacon and strobes. Returns the plane's share in the shape.
export function bindPlane(shader,set,leg,vehicle,clock){
  const at=set?set.index(planeName):-1,v=vehicle;
  const share=at<1?0:leg.b===at?leg.t:leg.a===at?1-leg.t:0;
  shader.uniform1i('planeForm',at);shader.uniform1f('planeMorph',share);
  shader.uniform2f('planeLook',at>0&&leg.a===at?1:0,at<1?0:leg.b===at?1:leg.a===at?-1:0);
  const spin=v.propSpeed??0,blur=Math.min(1,Math.max(0,(spin-16)/34));
  const c=v.controls;
  shader.uniform4f('planeAnim',v.propAngle??0,blur*blur*(3-2*blur),c?c[0]:0,c?c[1]:0);
  shader.uniform4f('planeAnim2',c?c[2]:0,.62*(v.flaps??0),clock%1000,v.agl??0);
  // Rain and snow streak past the flying plane (weather.js).
  const air=v.flying&&v.airborne?share:0;
  shader.uniform3f('planeAir',air*(v.vx??0),air*(v.vy??0),air*(v.vz??0));
  return share;
}
