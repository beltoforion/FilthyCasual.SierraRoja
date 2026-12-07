import {clamp} from './cloud.js';
import {makePlayerCar,sportsWheelbase,sportsForm} from './sports-car.js';
import {makeMorphState,reverseWave} from './engine/morph.js';
import {addBoatForm,boatWave} from './boat-form.js';
import {addPlaneForm,planeWave,planeSeconds} from './plane-form.js';
import {newWheelState,advanceWheels,wheelRadius,wheelbase} from './wheels.js';
import {exportRallyPly} from './rally-ply.js';
import {makeVehicleRenderer} from './render.js';
import {programVersion} from './version.js';

const el=id=>document.getElementById(id);
el('program-version').textContent='v'+programVersion;
const canvas=el('model'),turn=el('steering'),spin=el('spin');
const model=makePlayerCar(),wheels=newWheelState();
// The boat the car becomes in the sea (boat-form.js): a further form, by its own button
// or with ?form=boat in the address.
const boatForm=addBoatForm(model);
// The aeroplane it becomes to fly (plane-form.js): by its own button or with ?form=plane.
const planeForm=addPlaneForm(model);
let landForm=0;
const vehicle={x:0,y:0,z:0,frame:[1,0,0,0,1,0,0,0,1],wheels,headlights:false,brakeLights:false,morph:0};
// The rally car flows into the sports car and back (sports-car.js).
// Its shape: the form it has, the one it heads for and the way between (engine/morph.js).
// While `held`, the blend stands still where setMorph has put it (picture checks).
const shape=makeMorphState({form:0,seconds:1.2});
let held=false,formWave=null;
function showMorphGoal(){
  const sports=held?shape.t>=.5:shape.goal===sportsForm;
  el('transform').setAttribute('aria-pressed',String(sports));
  el('transform').textContent=sports?'Rally car':'Sports car';
  const boat=shape.goal===boatForm;
  el('boat').setAttribute('aria-pressed',String(boat));
  el('boat').textContent=boat?'Back to the car':'Boat';
  // The boat has no wheels to turn: the two sliders move the car's, which it becomes again.
  el('steering-label').textContent=boat?'Steering angle (car)':'Steering angle';
  el('spin-label').textContent=boat?'Wheel speed (car)':'Wheel speed';
  const plane=shape.goal===planeForm;
  el('plane').setAttribute('aria-pressed',String(plane));
  el('plane').textContent=plane?'Car':'Plane';
}
el('transform').onclick=()=>{
  const sports=held?shape.t>=.5:shape.goal===sportsForm;
  held=false;shape.goTo(sports?0:sportsForm);showMorphGoal();
};
// Into the boat from whichever car is shown, and back into that car; both from the bow.
el('boat').onclick=()=>{
  const boat=shape.goal===boatForm;
  held=false;
  if(boat)shape.goTo(landForm,{seconds:1.3,wave:reverseWave(boatWave)});
  else{landForm=shape.goal;shape.goTo(boatForm,{seconds:1.4,wave:boatWave})}
  showMorphGoal();
};
// Into the plane from whichever car is shown, and back into that car: the wave runs from the
// nose to the tail and out along the wings, and back the same way.
el('plane').onclick=()=>{
  const plane=shape.goal===planeForm;
  held=false;
  if(plane)shape.goTo(landForm,{seconds:planeSeconds.back,wave:planeWave});
  else{if(shape.goal===boatForm)shape.set(landForm);landForm=shape.goal;shape.goTo(planeForm,{seconds:planeSeconds.out,wave:planeWave});distance=Math.max(distance,13)}
  showMorphGoal();
};
{
  const wanted=model.morph.index(new URLSearchParams(location.search).get('form')??'');
  if(wanted>0){shape.set(wanted);showMorphGoal()}
}
let azimuth=.98,elevation=.24,distance=5.5,drag=null;
function orbit(dx,dy){
  azimuth+=dx;elevation=clamp(elevation+dy,-1.15,1.43);
}
function zoom(factor){distance=clamp(distance*factor,3.30,24)}
canvas.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  canvas.focus();canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};
};
canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  orbit(-(e.clientX-drag.x)*.009,(e.clientY-drag.y)*.009);
  drag.x=e.clientX;drag.y=e.clientY;
};
canvas.onlostpointercapture=()=>{drag=null};
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(.001*e.deltaY))},{passive:false});
canvas.onkeydown=e=>{
  switch(e.key){
    case 'ArrowLeft': orbit(-.12,0);break;
    case 'ArrowRight': orbit(.12,0);break;
    case 'ArrowUp': orbit(0,.08);break;
    case 'ArrowDown': orbit(0,-.08);break;
    case '+': case '=': zoom(.90);break;
    case '-': zoom(1.11);break;
    default:return;
  }
  e.preventDefault();
};
function readouts(){
  el('angle').value=turn.value+'°';el('rpm').value=spin.value+' rpm';
}
turn.oninput=spin.oninput=readouts;
el('still').onclick=()=>{spin.value=0;readouts()};
el('headlights').onclick=()=>{
  vehicle.headlights=!vehicle.headlights;
  el('headlights').setAttribute('aria-pressed',String(vehicle.headlights));
  el('headlights').textContent=vehicle.headlights?'Headlights on':'Headlights off';
};
el('export').onclick=()=>{
  const url=URL.createObjectURL(exportRallyPly(model)),link=document.createElement('a');
  link.href=url;link.download='rallye-07.ply';document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
};
try{
  const renderer=makeVehicleRenderer(canvas,model);
  el('status').hidden=true;
  // For headless picture checks: set the view, the shape and the lamps directly.
  window.vehicleViewer={
    view(a,e,d){azimuth=a;elevation=e;distance=d},
    setMorph(t){held=true;shape.set(0,sportsForm,t);showMorphGoal();spin.value=0;readouts()},
    // The same between any two forms by name ('rally', 'sports', 'boat'), with the boat's wave where it takes part.
    setForm(from,to=from,t=0){
      const a=model.morph.index(from),b=model.morph.index(to);
      held=true;shape.set(a,b,t);formWave=a===planeForm||b===planeForm?planeWave:a===boatForm||b===boatForm?(a===boatForm?reverseWave(boatWave):boatWave):null;
      showMorphGoal();spin.value=0;readouts();
    },
    forms:()=>model.morph.forms.map(f=>f.name),
    lights(on){vehicle.headlights=on;el('headlights').setAttribute('aria-pressed',String(on));el('headlights').textContent=on?'Headlights on':'Headlights off'},
  };
  let previous=performance.now();
  function draw(now){
    const dt=Math.max(0,Math.min(.1,(now-previous)/1000));previous=now;
    if(!held)shape.step(dt);
    vehicle.morphLeg=shape.leg();
    if(held&&formWave)vehicle.morphLeg.wave=formWave;
    vehicle.morph=shape.weight(sportsForm);
    const curvature=Math.tan(turn.valueAsNumber*Math.PI/180)/(wheelbase+(sportsWheelbase-wheelbase)*vehicle.morph);
    const travel=spin.valueAsNumber*(2*Math.PI/60)*wheelRadius*dt;
    advanceWheels(wheels,travel,0,travel*curvature,curvature);
    const c=Math.cos(azimuth),s=Math.sin(azimuth),p=Math.cos(elevation),q=Math.sin(elevation);
    const forward=[-s*p,-c*p,-q],right=[-c,s,0],up=[-s*q,-c*q,p];
    const eye=[distance*s*p,distance*c*p,.75+distance*q];
    const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
    const fov=2*Math.atan(Math.tan(.33)/Math.min(1,aspect));
    renderer.draw({eye,forward,right,up,fov},vehicle);
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}catch(error){
  console.error(error);
  el('status').textContent='The vehicle viewer could not start. Enable WebGL 2 and hardware acceleration, then reload the page.';
}
