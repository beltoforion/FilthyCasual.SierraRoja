// Car and boat as one vehicle: the physics says whether it floats (vehicle.afloat,
// physics.js and boat-physics.js), and its shape follows (engine/morph.js): into the boat
// when it floats up, back into the car it was when the keel runs onto a beach.
//
//   const boat=makeBoatControl(shape,{sports:sportsForm});   // shape: makeMorphState
//   boat.attach(addBoatForm(car));                          // the number of the boat's form
//   every frame, before the physics:  boat.sea(route,seconds,weather)
//   every frame, after the physics:   vehicle.morphLeg=boat.step(vehicle).shape.step(dt).leg();
//                                     vehicle.morph=boat.sportsShare(); vehicle.boat=boat.share();
//
// On the water the car's own change of form (key T) has nothing to show; boat.choose()
// instead sets which car the boat turns back into.
import {reverseWave} from './engine/morph.js';
import {boatWave} from './boat-form.js';
import {waterLevel,waterDepth} from './boat-physics.js';

export const boatSeconds={launch:1.4,land:1.3};
export const knots=1.943844;

export function makeBoatControl(shape,{rally=0,sports=1}={}){
  let form=-1,land=shape.goal,wave=null;
  const landWave=reverseWave(boatWave);
  const control={
    shape,
    get form(){return form},
    // The car the boat becomes on land (a form number).
    get land(){return land},
    attach(number){form=number;if(shape.goal!==form)land=shape.goal},
    // Whether the vehicle is the boat or on its way to it.
    get boating(){return form>0&&shape.goal===form},
    // The boat's share in the shape, and the sports car's in the car that is left.
    share:()=>form>0?shape.weight(form):0,
    sportsShare(){
      if(form>0&&(shape.from===form||shape.to===form))return land===sports?1:0;
      return shape.weight(sports);
    },
    // Follows the physics. Both changes start at the bow: the car flows into the boat
    // from its nose, and the boat's bow, first on the sand, is first to be a car again.
    step(vehicle){
      if(form<1)return control;
      if(vehicle.placed){
        // Set down somewhere (a reset, a start on the sea): no blend.
        vehicle.placed=false;
        const involved=shape.from===form||shape.to===form||shape.goal===form;
        if(!involved)land=shape.goal;
        if(involved||vehicle.afloat){shape.set(vehicle.afloat?form:land);wave=null}
      }else if(vehicle.afloat&&shape.goal!==form){
        land=shape.goal;
        // A change of mind in the middle of a blend keeps its wave: the picture must not jump.
        wave=shape.moving&&wave&&(shape.from===form||shape.to===form)?wave:boatWave;
        shape.goTo(form,{seconds:boatSeconds.launch,wave});
      }else if(!vehicle.afloat&&shape.goal===form){
        wave=shape.moving&&wave?wave:landWave;
        shape.goTo(land,{seconds:boatSeconds.land,wave});
      }
      return control;
    },
    // Chooses the car for the land while afloat: the other one, or the given form.
    choose(next=land===sports?rally:sports){land=next;return land},
    // Tells the physics the sea of this frame: the shader's clock and how rough it is.
    sea(route,seconds,weather){route.seaClock=seconds;route.seaRough=weather==='storm'?1:0},
    // The water's surface at a place, for the wake (bound to a route once, no allocation later).
    // level.depth(x,y) is the depth of the water there: foam does not lie on wet sand.
    level(route){
      const level=(x,y)=>waterLevel(route,x,y);
      level.depth=(x,y)=>waterDepth(route,x,y);
      return level;
    },
  };
  return control;
}
