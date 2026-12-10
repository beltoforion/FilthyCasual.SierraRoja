import {makeLocations} from './locations.js';
import {cameraTarget,cameraFrame} from './camera.js';
import {startThunder} from './weather.js';
import {makeWheelDust} from './wheel-dust.js';
import {makeTracks} from './tracks.js';
import {rememberTracks} from './world-memory.js';
import {setupScreenshots} from './screenshot.js';
import {programVersion} from './version.js';
import {createTraffic} from './traffic.js';
import {makeTrafficFleet} from './traffic-cars.js';
import {setupAtlas,drawZones,nearestRoadPoint} from './atlas.js';
import {zoneText} from './zones.js';
import {startRenderer,rendererSteps} from './render.js';
import {runSteps,nextFrame} from './engine/steps.js';
import {primitiveModes,primitiveSizes} from './primitive.js';
import {makeCourse,landscapeSteps,makeSky,groundTint} from './world.js';
import {playerCarSteps,morphSpec,sportsForm} from './sports-car.js';
import {makeMorphState} from './engine/morph.js';
import {boatFormSteps} from './boat-form.js';
import {makeBoatControl,knots} from './boat.js';
import {planeFormSteps} from './plane-form.js';
import {makePlaneControl,roofedAt,planeBody} from './plane.js';
import {placePlane} from './plane-physics.js';
import {makeFlightPanel} from './flight-hud.js';
import {paceCompiles,linkBatches,linkPrograms,freshPrograms} from './engine/gl.js';
import {makeStartReport,watchObjects} from './start-report.js';
import {makeTestDrive,driveSeconds,driveNext} from './test-drive.js';
import {makeFastTravel,travelView,swarmName} from './fast-travel.js';
import {resetVehicle,stepVehicle,lavaTyreSmoke,arriveFlying} from './physics.js';
import {attachCameraLook} from './camera-look.js';
import {makeFreeCamera,worldFloor,attachFreeCamera} from './free-camera.js';
import {makeImpactMap,makeMeteors} from './meteor.js';
import {makeStormTrack,makeStormDamage,stormView} from './storm-track.js';
import {makeCompass,windAt,bearing} from './compass.js';
import {makeHealWave} from './heal.js';
import {makeWorldFire} from './fire-world.js';
import {makeEruption} from './eruption.js';
import {volcanoSite} from './volcano.js';
import {makeIntro} from './intro.js';
import {makeRoamingStorm} from './tornado-here.js';
import {setupPlayground,makeMeteorShower} from './playground.js';

const el=id=>document.getElementById(id);
el('program-version').textContent='v'+programVersion;
const canvas=el('scene'), dialog=el('guide'), notice=el('notice');
const shots=setupScreenshots(canvas);
const thunder=startThunder();
const mouseLook=attachCameraLook(canvas);
const pressed=new Set();
const route=makeCourse(),vehicle={headlights:true};
// The start (intro.js): the car gathers while the world loads, then the world assembles around it.
const intro=makeIntro({stage:el('stage'),loading:el('loading'),ground:(x,y)=>route.surface(x,y)+route.impacts.height(x,y)});
route.assemble=intro.wave;
const traffic=createTraffic(route),wheelDust=makeWheelDust((x,y)=>route.fire?route.fire.ashTint(x,y,groundTint(x,y,route)):groundTint(x,y,route)),tracks=makeTracks();
vehicle.tracks=tracks;
// Meteor craters: one impact map for the whole world, read by shader and physics.
route.impacts=makeImpactMap(route);
const meteors=makeMeteors(route,wheelDust);
// Wildfire: one fire map for the whole world, its spread, and its flames and smoke (fire.js).
const fire=route.fire=makeWorldFire(route,{tracks});
// What the fire is told about the game each frame (fire-world.js).
const fireGame={weather:'day',supercell:false,foot:null,seconds:0,showers:null,showersOn:true,snowCover:0,sunElevation:45,night:false,eye:[0,0,0]};
// The Volcán Tizón: its eruptions and the lava they leave, read by shader, physics and traffic (eruption.js).
const eruption=route.lava=makeEruption(route,{fire});
const lavaGame={seconds:0,night:false,eye:[0,0,0],wind:[0,0]};
// The tornado travels through the world while the supercell is on, by its own clock
// (storm time, seconds), and leaves its trail of devastation in the impact map (storm-track.js).
route.storm=makeRoamingStorm(makeStormTrack(route));
const stormDamage=makeStormDamage(route.impacts,route.storm);
let stormTime=0,stormReady=false;
// Tracks and flattened plants outlast the visit, and so do the storm's place and its
// track. "Reset Environment" undoes everything driving and the storm have changed in
// the splats: ruts, pushed snow, bent plants, meteor craters and the storm's damage.
// It heals them with a wave that runs out from the car through the whole world
// (heal.js): what the front passes re-forms. The store is emptied at once, and the
// storm goes back to where it was born. What is damaged during the wave stays.
const worldMemory=rememberTracks(tracks,{impacts:route.impacts,storm:{get time(){return stormTime}},fire,lava:eruption});
let pageTime=0,snowMelted=true;
worldMemory.ready.then(()=>{
  stormTime=worldMemory.stormTime??0;stormDamage.resume(stormTime);stormReady=true;
  // A visit that starts at the tornado watches it where it is now.
  if(spawn.storm&&stormTime>0){spawn=atStorm(spawn);resetVehicle(vehicle,route,spawn);follow=spawn.angle}
  worldMemory.page(vehicle.x,vehicle.y);
});
const healWave=route.heal=makeHealWave([tracks,route.impacts,fire,eruption],route.impacts.reach);
// Pressed again while the wave runs: another wave follows it, for what has been damaged since.
let healAgain=false;
function healWorld(){
  if(!stormReady)return;
  if(healWave.active){healAgain=true;tell('Another wave follows this one');return}
  healWave.start(vehicle.x,vehicle.y);worldMemory.empty();
  stormTime=0;stormDamage.reset();route.storm.home();
  tell('The world heals');
}
document.getElementById('reset-environment')?.addEventListener('click',healWorld);
route.traffic=traffic.cars;
const {locations,photoLocations}=makeLocations(route);
let spawn=photoLocations.get(window.location?.hash)??locations[0];
let weatherMode=spawn.weather??'day',snowCover=0;
const weatherButtons=document.querySelectorAll('button[data-weather]');
function selectWeather(value){
  weatherMode=value;
  for(const button of weatherButtons)button.setAttribute('aria-pressed',String(button.dataset.weather===value));
}
for(const button of weatherButtons)button.onclick=()=>selectWeather(button.dataset.weather);
selectWeather(weatherMode);
// The supercell with its tornado (supercell.js): on or off whatever the weather, off at the start.
// Off, it is not drawn, darkens nothing, its wind does not blow and it scours no ground.
let supercellOn=false;
function showSupercell(on){
  supercellOn=on;route.supercell=on;
  el('supercell').setAttribute('aria-pressed',String(on));
}
el('supercell').onclick=()=>showSupercell(!supercellOn);
// Places at the tornado (storm: true) are where it can be watched now: on a road about
// 600 m in front of it, facing it (storm-track.js).
const atStorm=p=>p.storm?{...p,...stormView(route,route.storm,stormTime)}:p;
showSupercell(!!spawn.supercell);
resetVehicle(vehicle,route,spawn);
const numbers=new Intl.NumberFormat('en-US');
let mode=spawn.mode??0,radius=5.8,follow=spawn.angle,noticeTimer;
const modes=['Chase','Orbit','Hood'];
el('camera-label').textContent=modes[mode];
const controls=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyE','KeyQ','ShiftLeft','ShiftRight'];
const down=(...keys)=>keys.some(key=>pressed.has(key));
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const km=m=>(m/1000).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' km';
function tell(msg){
  notice.textContent=msg;clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>{notice.textContent=''},1700);
}
function changeCamera(){
  mouseLook.reset();
  // From the free camera C goes back to the driving camera it left.
  if(freeCam.active){toggleFree();return}
  mode=(mode+1)%modes.length;
  el('camera-label').textContent=modes[mode];
}
// The free camera (free-camera.js; key G or its button): the eye leaves the vehicle, which
// stays parked just as it is, and flies through the world to inspect it. The driving keys
// move it, a drag turns it, the wheel sets its speed; the world draws around the eye as it
// does for any camera. G (or C) returns to the driving camera chosen before; Enter instead
// brings the vehicle here by fast travel (bringVehicleHere).
const freeFloor=worldFloor(route),freeCam=makeFreeCamera({floor:freeFloor});
attachFreeCamera(canvas,freeCam);
// The camera pose shown last: where the free camera starts.
let lastView=null;
function toggleFree(pose=null){
  mouseLook.reset();pressed.clear();
  if(freeCam.active&&!pose){freeCam.leave();el('camera-label').textContent=modes[mode];tell(modes[mode]+' camera')}
  else{
    if(!pose&&!intro.released)return;
    const from=pose??lastView;
    if(!from)return;
    freeCam.enter(from.eye,from.forward);el('camera-label').textContent='Free';
    tell('Free camera · W A S D move · E Q up, down · SHIFT fast · wheel: speed · ENTER: bring the vehicle here');
  }
  el('free-cam').setAttribute('aria-pressed',String(freeCam.active));
  document.body.classList.toggle('free',freeCam.active);
}
// Enter in the free camera: back to the vehicle, which comes here by fast travel: the car to
// the nearest road below the eye, the plane to the very point, flying (travelTo).
function bringVehicleHere(){
  const [x,y]=freeCam.eye,spot=nearestRoadPoint(route,x,y);
  toggleFree();
  travelTo({...spot,name:zoneText(spot.x,spot.y,route.wilds),free:{x,y,name:zoneText(x,y,route.wilds)}});
}
function reset(){
  // During a fast travel: the journey ends at once, the car stands at its destination; a
  // plane flies on there.
  const flown=planeTrip();
  travel.finish();
  mouseLook.reset();
  if(!flown){resetVehicle(vehicle,route,spawn);wheelDust.clear();tracks.clearPath();follow=spawn.angle}
  pressed.clear();tell(flown?'Arrived':'Vehicle reset');showModel();
}
// The plane in the air from the address, for pictures of the flight and its warnings:
// #aloft=x,y,angle,agl,speed[,throttle] (metres, radians, metres above the ground, m/s);
// #aloft=x,y,angle alone puts the car there.
function aloftFromAddress(){
  const m=/^#aloft=([-\d.,e]+)$/.exec(window.location.hash),a=m?m[1].split(',').map(Number):[];
  if(a.length<3||!a.every(Number.isFinite))return false;
  if(a[3]>0)placePlane(vehicle,route,{x:a[0],y:a[1],angle:a[2],agl:a[3],speed:a[4]??40,throttle:a[5]??.6});
  else resetVehicle(vehicle,route,{x:a[0],y:a[1],angle:a[2]});
  vehicle.placed=true;follow=a[2];pressed.clear();
  return true;
}
// The free camera from the address: #free=x,y,z[,yaw,pitch] (metres above the sea, radians;
// yaw 0 looks north, pitch below 0 down). The vehicle stays where it is.
function freeFromAddress(){
  const m=/^#free=([-\d.,e]+)$/.exec(window.location.hash),a=m?m[1].split(',').map(Number):[];
  if(a.length<3||!a.every(Number.isFinite))return false;
  const yaw=a[3]??0,pitch=a[4]??-.3;
  toggleFree({eye:a.slice(0,3),forward:[Math.sin(yaw)*Math.cos(pitch),Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch)]});
  return true;
}
window.addEventListener('hashchange',()=>{
  if(aloftFromAddress()){travel.finish();wheelDust.clear();tracks.clearPath();return}
  if(freeFromAddress())return;
  const place=photoLocations.get(window.location.hash);
  if(!place)return;
  travel.finish();
  if(freeCam.active)toggleFree();
  if(place.weather)selectWeather(place.weather);
  if(place.supercell)showSupercell(true);
  spawn=atStorm(place);mode=place.mode??mode;
  el('camera-label').textContent=modes[mode];
  if(atlas.open)atlas.close();
  if(dialog.open)dialog.close();
  reset();
});
function toggleLights(){
  vehicle.headlights=!vehicle.headlights;
  el('lights').setAttribute('aria-pressed',String(vehicle.headlights));
  tell(vehicle.headlights?'Headlights and roof lamps on':'Headlights and roof lamps off');
}
el('lights').onclick=toggleLights;
// The rally car flows into the sports car and back (sports-car.js); the choice is kept.
const savedModel=(()=>{try{return localStorage.getItem('splatdrive-vehicle')}catch{return null}})();
// Which form the car has, is heading for, and how far it has come (engine/morph.js);
// about 1.2 seconds per change.
const carShape=makeMorphState({form:savedModel==='sports'&&(!intro.on||intro.still)?sportsForm:0,seconds:1.2});
vehicle.morph=carShape.weight(sportsForm);
// In the sea the car becomes a boat and on a beach a car again (boat.js). Afloat, the
// button and key T choose the car it turns back into.
const boat=makeBoatControl(carShape,{sports:sportsForm});
// The car becomes an aeroplane where it stands or rolls and flies (plane.js, key F); landed
// and stopped it becomes the car again. As the plane, the button and key T choose that car.
const plane=makePlaneControl(carShape,{sports:sportsForm});
const flightPanel=makeFlightPanel(el('flight'));
// The pilot's choices, kept: the assist that levels the plane when no key is held, and the pitch keys the other way round.
const pilot={autoLevel:true,invertPitch:false};
try{Object.assign(pilot,JSON.parse(localStorage.getItem('splatdrive-pilot')??'{}'))}catch{}
function pilotChoice(key,on,off){
  pilot[key]=!pilot[key];tell(pilot[key]?on:off);
  try{localStorage.setItem('splatdrive-pilot',JSON.stringify(pilot))}catch{}
}
// The one button and key T for every form of the vehicle, in turn: rally car, sports car,
// plane, and the rally car again. The plane becomes the car wherever it is: on the ground it
// rolls on, in the air it falls. Where the plane cannot be (afloat, under a roof) the turn
// goes on to the rally car. Afloat, and during a fast travel, T chooses the car the boat or
// the journey ends as; on the plane's journey, the car the plane becomes.
const formName=f=>f==='plane'?'plane':f===sportsForm?'sports car':'rally car';
// The form the vehicle has (or is on its way to), and the one T gives next.
function formNow(){
  if(planeTrip())return 'plane';
  if(travel.active)return travel.home;
  if(boat.boating)return boat.land;
  return vehicle.flying?'plane':carShape.goal===sportsForm?sportsForm:0;
}
function formNext(){
  const now=formNow();
  if(travel.active||boat.boating)return planeTrip()?(plane.land===sportsForm?0:sportsForm):now===sportsForm?0:sportsForm;
  return now==='plane'?0:now===sportsForm?'plane':sportsForm;
}
function keepCar(form){try{localStorage.setItem('splatdrive-vehicle',form===sportsForm?'sports':'rally')}catch{}}
function showModel(){
  const next=formNext(),label=next==='plane'?'Plane':next===sportsForm?'Sports car':'Rally car';
  el('transform').setAttribute('aria-pressed','false');
  el('transform-label').textContent=label;
}
function transform(){
  const next=formNext();
  if(planeTrip()){plane.choose(next);showModel();tell(`Landed the plane becomes the ${formName(next)}`);return}
  if(travel.active){travel.home=next;showModel();keepCar(next);tell(`Arriving as the ${formName(next)}`);return}
  if(boat.boating){boat.choose(next);showModel();keepCar(next);tell(`Ashore the boat becomes the ${formName(next)}`);return}
  if(next==='plane'){
    if(freeCam.active){carShape.goTo(0);keepCar(0);showModel();tell('Transforming into the rally car (the plane waits until you leave the free camera, G)');return}
    const why=plane.toggle(vehicle,route,{afloat:vehicle.afloat,roofed:roofedAt(route,vehicle.x,vehicle.y,vehicle.z)});
    if(why===null){showModel();tell('Transforming into the aeroplane · hold W for take-off');return}
    // No plane here: on to the rally car.
    carShape.goTo(0);keepCar(0);showModel();
    tell('Transforming into the rally car · '+(why==='afloat'?'no plane on the water':why==='roof'?'no room for the wings here':'no plane now'));
    return;
  }
  if(vehicle.flying){
    plane.choose(next);plane.toggle(vehicle,route);keepCar(next);showModel();
    tell(vehicle.airborne?`The plane becomes the ${formName(next)} – and falls`:`Transforming into the ${formName(next)}`);
    return;
  }
  carShape.goTo(next);keepCar(next);showModel();
  tell(`Transforming into the ${formName(next)}`);
}
// Fast travel (fast-travel.js): the car comes apart into its swarm, which runs off towards
// the destination; there it streams in and builds the car again, in the form it had. The
// car is put at the destination in between (arriveAt), behind the veil of the swarm. While
// it runs the car is not driven, leaves no track and no dust; other cars ignore the place
// it has left once it is all swarm, and heed the place it arrives at. A new destination
// meanwhile redirects it; reset ends it at once.
// The plane travels as the plane, from the ground or from the air (planeTrip): its swarm
// builds the plane again, which arrives flying (arriveFlying, physics.js) high over the
// destination, or over the very point clicked on the map (the map's choice of road for a
// car is p.road then: where a reset puts the car).
function arriveAt(p){
  const distance=vehicle.distance;
  mouseLook.reset();
  if(p.mode!==undefined){mode=p.mode;el('camera-label').textContent=modes[mode]}
  if(p.supercell)showSupercell(true);
  spawn=atStorm(p.road??p);
  const spot=planeTrip()?arriveFlying(vehicle,route,p.road?p:spawn):(resetVehicle(vehicle,route,spawn),spawn);
  wheelDust.clear();tracks.clearPath();
  vehicle.distance=distance;follow=spot.angle;accumulator=0;showModel();
  return spot;
}
// Whether the journey under way is the plane's: it arrives as the plane.
const planeTrip=()=>travel.active&&plane.form>0&&travel.home===plane.form;
const travel=makeFastTravel({shape:carShape,place:arriveAt,body:form=>form===plane.form?planeBody:null});
const nobody={x:1e9,y:1e9,angle:0,speed:0};
let accumulator=0;
showModel();
el('transform').onclick=transform;
function dropMeteor(){
  if(travel.active)return;
  const done=meteors.drop(vehicle,performance.now()/1000);
  if(done==='water')tell('No meteor: the place ahead is water');
  else if(done==='busy')tell('Wait for the meteors in the air to land');
}
el('meteor').onclick=dropMeteor;
// The forces of the playground bar (playground.js tells how to add one): a button in
// index.html, its handler here.
setupPlayground();
const shower=makeMeteorShower(meteors);
el('meteor-shower').onclick=()=>{
  if(travel.active)return;
  tell(shower.start(performance.now()/1000)?'Meteor shower':'The shower is still falling');
};
// The tornado comes to a point 350 m ahead and wanders on from there, across the car's way.
el('tornado-here').onclick=()=>{
  if(!stormReady||travel.active)return;
  const fx=Math.sin(vehicle.angle),fy=Math.cos(vehicle.angle);
  const spot=route.storm.moveTo(vehicle.x+350*fx,vehicle.y+350*fy,stormTime,{heading:Math.atan2(fy,fx)+1.1,from:vehicle,shown:supercellOn});
  if(!spot){tell('No tornado: there is only sea ahead');return}
  showSupercell(true);tell('The tornado touches down ahead');
};
// The Fire button: sets the vegetation ahead of the car alight (fire-world.js).
function lightFire(){
  if(travel.active)return;
  const lit=fire.lightAhead(vehicle);
  if(lit==='snow')tell('No fire: snow covers everything');
  else if(lit==='wet')tell('No fire: everything here is soaked');
  else if(lit==='none')tell('Nothing to burn here');
  else tell('Fire in the '+lit.name+' ahead');
}
el('fire').onclick=lightFire;
// The Eruption button: the Volcán Tizón erupts, wherever the car is (eruption.js).
function erupt(){
  const done=eruption.start();
  if(done==='healing'){tell('The volcano rests while the world heals');return}
  if(done==='erupting'){tell(volcanoSite.name+' is erupting');return}
  const dx=volcanoSite.x-vehicle.x,dy=volcanoSite.y-vehicle.y,d=Math.hypot(dx,dy);
  tell(volcanoSite.name+' erupts'+(d>600?' · '+km(d)+' '+['N','NE','E','SE','S','SW','W','NW'][Math.round(bearing(dx,dy)/45)%8]:''));
}
el('volcano').onclick=erupt;
el('camera').onclick=changeCamera;el('free-cam').onclick=()=>toggleFree();el('reset').onclick=reset;
el('help').onclick=()=>{pressed.clear();mouseLook.reset();dialog.showModal()};
el('close').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
el('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{tell('Fullscreen is unavailable here')}
};
window.addEventListener('keydown',e=>{
  if(e.code==='F2'){e.preventDefault();if(!e.repeat)toggleDebug();return}
  if(e.code==='KeyM'&&!dialog.open&&!e.repeat){e.preventDefault();toggleAtlas();return}
  if(atlas.open||dialog.open||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.target?.matches?.('#debug input, #debug select, #shot-result input'))return;
  if(controls.includes(e.code)){
    if(e.code==='Space'&&document.activeElement?.tagName==='BUTTON')return;
    e.preventDefault();canvas.focus({preventScroll:true});pressed.add(e.code);
  }
  if(!e.repeat&&e.code==='KeyC')changeCamera();
  if(!e.repeat&&e.code==='KeyG')toggleFree();
  if(!e.repeat&&e.code==='Enter'&&freeCam.active){e.preventDefault();bringVehicleHere()}
  if(!e.repeat&&e.code==='KeyL')toggleLights();
  if(!e.repeat&&e.code==='KeyT')transform();
  if(!e.repeat&&e.code==='KeyH')pilotChoice('autoLevel','Auto-level on: the plane levels itself when no key is held','Auto-level off: the plane keeps its bank and its path');
  if(!e.repeat&&e.code==='KeyI')pilotChoice('invertPitch','Pitch keys inverted: W pulls up, S pushes down','Pitch keys: S pulls up, W pushes down');
  if(!e.repeat&&e.code==='KeyR')reset();
  if(!e.repeat&&e.code==='KeyX')dropMeteor();
});
window.addEventListener('keyup',e=>pressed.delete(e.code));
window.addEventListener('blur',()=>pressed.clear());
document.addEventListener('visibilitychange',()=>pressed.clear());
for(const button of document.querySelectorAll('.touch button')){
  button.onpointerdown=e=>{e.preventDefault();button.setPointerCapture(e.pointerId);pressed.add(button.dataset.key)};
  button.onlostpointercapture=()=>pressed.delete(button.dataset.key);
}
canvas.addEventListener('wheel',e=>{if(mode===1&&!freeCam.active){e.preventDefault();radius=clamp(radius*Math.exp(e.deltaY*.001),3.7,13)}},{passive:false});

const atlas=el('world-atlas');
function toggleAtlas(){
  pressed.clear();mouseLook.reset();
  if(atlas.open)atlas.close();else atlas.showModal();
}
el('open-atlas').onclick=toggleAtlas;el('map').onclick=toggleAtlas;el('close-atlas').onclick=()=>atlas.close();
atlas.addEventListener('close',()=>canvas.focus({preventScroll:true}));
const map=setupAtlas(route,locations,travelTo);
// Fast travel to a place of the map, a point clicked on it or the free camera's (bringVehicleHere).
// The free camera gives way: the journey is watched from the vehicle.
function travelTo(p){
  if(freeCam.active)toggleFree();
  mouseLook.reset();pressed.clear();atlas.close();
  // A boat that travels arrives as the car it was (boat.js): the destination decides, and
  // a car set down in water floats up there by itself.
  // A plane travels as the plane (arriveAt): a click on the map takes it to the very point
  // (p.free), over land or sea, heading the way it travelled.
  const flying=travel.active?planeTrip():plane.flying,land=!flying&&boat.boating?boat.land:-1;
  if(flying&&p.free){
    const dx=p.free.x-vehicle.x,dy=p.free.y-vehicle.y;
    p={...p.free,angle:Math.hypot(dx,dy)>1?Math.atan2(dx,dy):vehicle.angle,road:p};
  }
  tell(p.name);
  travel.go(atStorm(p),vehicle);
  if(land>=0&&travel.active)travel.home=land;
}
el('track-length').textContent=km(route.roads.reduce((sum,r)=>sum+r.length,0))+' of roads';
function toggleDebug(){
  el('debug').hidden=!el('debug').hidden;
  el('show-debug').setAttribute('aria-expanded',String(!el('debug').hidden));
  if(el('debug').hidden&&el('debug').contains(document.activeElement))canvas.focus({preventScroll:true});
}
el('show-debug').onclick=el('close-debug').onclick=toggleDebug;
const counters=new Map();
function metric(label,value){
  let cell=counters.get(label);
  if(!cell){
    const row=document.createElement('div'),name=document.createElement('dt');cell=document.createElement('dd');
    name.textContent=label;row.append(name,cell);el('metrics').append(row);counters.set(label,cell);
  }
  cell.textContent=value;
}
function updateMetrics(m,ms){
  const num=n=>n===null?'–':numbers.format(n);
  metric('World splats',num(m.total));metric('Stored splats',num(m.unique));
  metric('Submitted to GPU',num(m.submitted));metric('In view¹',num(m.visible));
  metric('Scenery / sky¹',m.visible===null?'–':num(m.visible-m.carVisible-m.trafficVisible-m.skyVisible)+' / '+num(m.skyVisible));
  metric('Player / traffic¹',num(m.carVisible)+' / '+num(m.trafficVisible));
  metric('World trees',num(m.trees));metric('Average frame time',ms.toFixed(1)+' ms');
  metric('CPU · scene submission',m.cpuMs.toFixed(1)+' ms');metric('GPU · render time',m.gpuMs===null?'–':m.gpuMs.toFixed(1)+' ms');
  metric('Splat data texture',(m.textureBytes/1048576).toFixed(1)+' MiB');
}
function bindRenderControls(settings){
  const opacity=el('transparency'),size=el('splat-size');
  const azimuth=el('sun-azimuth'),altitude=el('sun-elevation'),realistic=el('realistic-light'),clouds=el('cloud-height');
  // Quality (render.js qualityLevels): Hoch is the full look, Mittel (the default) cheaper shadows,
  // occlusion and shafts, Niedrig also without shafts and surface variation. Only a choice of the
  // player is kept, under a key of its own: the old key held whatever was shown at every start.
  const quality=el('quality'),qualityKey='splatdrive-quality-choice',qualityDefault=quality.querySelector('option[selected]')?.value??'mittel';
  try{const saved=localStorage.getItem(qualityKey);if(['hoch','mittel','niedrig'].includes(saved))quality.value=saved}catch{}
  // For a measurement the address may name the level (?quality=mittel); it is not kept.
  {const asked=new URLSearchParams(location.search).get('quality');if(['hoch','mittel','niedrig'].includes(asked))quality.value=asked}
  // The light model, haze, wet roads and tone curve (lighting.js) switch together, for before and after.
  const lightSwitches=['grade','bloom','skylight','aerial','wet'],lightDefaults=lightSwitches.map(k=>settings.realism[k]);
  azimuth.value=azimuth.defaultValue=settings.sunAzimuth.toFixed(1);
  altitude.value=altitude.defaultValue=settings.sunElevation.toFixed(1);
  function apply(){
    settings.opacity=1-opacity.valueAsNumber/100;settings.size=size.valueAsNumber/100;
    settings.sunAzimuth=azimuth.valueAsNumber;settings.sunElevation=altitude.valueAsNumber;
    settings.cloudHeight=clouds.valueAsNumber/100;el('cloud-height-value').value=clouds.value+'%';
    lightSwitches.forEach((k,i)=>{settings.realism[k]=realistic.checked?lightDefaults[i]:0});
    settings.quality=quality.value;
    el('transparency-value').value=opacity.value+'%';el('size-value').value=size.value+'%';
    el('sun-azimuth-value').value=pos(settings.sunAzimuth)+'°';el('sun-elevation-value').value=pos(settings.sunElevation)+'°';
  }
  // Another primitive for the same splats, for comparison (primitive.js). Not kept between
  // visits; ?prim= in the address starts with one. Each has its own usual size.
  const primitive=el('primitive'),boxSize=el('box-size');
  const usualSize=()=>{boxSize.value=Math.round(primitiveSizes[primitive.value]*100);settings.boxSize=null;el('box-size-value').value=boxSize.value+'%'};
  if(primitiveModes.includes(settings.primitive))primitive.value=settings.primitive;
  usualSize();
  primitive.onchange=()=>{settings.primitive=primitive.value;usualSize();primitive.blur()};
  boxSize.oninput=()=>{settings.boxSize=boxSize.valueAsNumber/100;el('box-size-value').value=boxSize.value+'%'};
  const controls=[opacity,size,azimuth,altitude,clouds];
  for(const control of controls)control.oninput=apply;
  // Give the keys back to driving: a focused checkbox would take the space bar (handbrake).
  realistic.onchange=()=>{apply();realistic.blur()};
  quality.onchange=()=>{try{localStorage.setItem(qualityKey,quality.value)}catch{}apply();quality.blur()};
  el('reset-render').onclick=()=>{
    for(const control of controls)control.value=control.defaultValue;realistic.checked=true;quality.value=qualityDefault;
    try{localStorage.removeItem(qualityKey)}catch{}
    primitive.value=settings.primitive='gauss';usualSize();apply();
  };
  apply();
}
function camera(now){
  if(freeCam.active){const v=freeCam.view();return lastView=cameraFrame(v.eye,v.target,.86,canvas.clientWidth<canvas.clientHeight)}
  let {eye,target,fov,roll,pivot}=cameraTarget({vehicle,mode,follow,radius,spawn,route});
  travelView(eye,target,travel.flight);
  // The quakes of the eruption and of a meteor's blast shake the ground: they reach the camera
  // through the vehicle's contact with it (physics.js, groundContact), little afloat, none in flight.
  const shake=meteors.shakeAt(eye[0],eye[1],now/1000),rumble=eruption.shakeAt(eye[0],eye[1],now/1000),felt=vehicle.contact??1;
  for(let i=0;i<3;i++){const d=felt*(shake[i]+rumble[i]);eye[i]+=d;target[i]+=.4*d}
  if(mouseLook.apply(eye,target,mode===2,now,mode===1,pivot)&&mode!==2)eye[2]=Math.max(eye[2],route.surface(eye[0],eye[1])+route.impacts.height(eye[0],eye[1])+.25);
  fov=intro.view(eye,target,fov,vehicle);
  return lastView=cameraFrame(eye,target,fov,canvas.clientWidth<canvas.clientHeight,roll);
}
let gaugeAfloat=false,gaugeAloft=false,gaugeAirborne=false,lavaWarned=false;
// The compass rose turns with the camera every frame; its wind arrow follows the weather.
const compass=makeCompass(el('compass'));
const revs=Array.from({length:22},()=>el('revbar').appendChild(document.createElement('i')));
const degrees=r=>r*180/Math.PI;
const pos=n=>n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1,useGrouping:false});
function locationText(cam){
  const [dx,dy,dz]=cam.forward;
  const yaw=(degrees(Math.atan2(dx,dy))+360)%360,pitch=degrees(Math.asin(clamp(dz,-1,1)));
  const compass=['N','NE','E','SE','S','SW','W','NW'][Math.round(yaw/45)%8];
  // The free camera tells where the eye is, how high above land or water, and its speed.
  if(freeCam.active){
    const [x,y,z]=freeCam.eye;
    return ['Free · X '+pos(x)+' · Y '+pos(y)+' · Z '+pos(z)+' m · '+Math.round(z-freeFloor(x,y))+' m up',
      'Heading '+pos(yaw)+'° '+compass+' · Pitch '+pos(pitch)+'° · '+Math.round(freeCam.speed)+' m/s'];
  }
  return ['X '+pos(vehicle.x)+' · Y '+pos(vehicle.y)+' · Z '+pos(vehicle.z)+' m',
    // (Afloat the second number is the boat's trim, bow up; ashore how the camera looks down.)
    'Heading '+pos(yaw)+'° '+compass+(vehicle.afloat?' · Trim '+pos(degrees(vehicle.pitch??0))+'°':' · Pitch '+pos(pitch)+'°')];
}
function telemetry(){
  // Afloat the gauge reads knots and ahead (F), neutral or astern (R).
  // As the plane it reads the airspeed, and the flight instruments show (flight-hud.js).
  const aloft=!!vehicle.flying;
  if(aloft!==gaugeAloft){gaugeAloft=aloft;el('flight').hidden=!aloft;document.body.classList.toggle('aloft',aloft)}
  // (On its wheels the plane's keys do other things than in the air: its own row of hints.)
  const airborne=aloft&&!!vehicle.airborne;
  if(airborne!==gaugeAirborne){gaugeAirborne=airborne;document.body.classList.toggle('airborne',airborne)}
  if(aloft)flightPanel.update(vehicle);
  const afloat=vehicle.afloat,speed=Math.round(aloft?(vehicle.airborne?vehicle.airspeed:Math.abs(vehicle.speed))*3.6:vehicle.groundSpeed*(afloat?knots:3.6));
  const gear=afloat?(vehicle.throttle>.05?'F':vehicle.throttle<-.05?'R':'N'):speed<1?'N':vehicle.speed<0?'R':vehicle.gear;
  // Afloat the transform button only chooses the car for the shore: it is dimmed.
  if(afloat!==gaugeAfloat){
    gaugeAfloat=afloat;el('speed').nextElementSibling.textContent=afloat?'KN':'KM/H';el('transform').style.opacity=afloat?'.55':'';
    // The key hints speak of the boat too: the helm, and the space bar that stops her.
    const hints=document.querySelectorAll('.keys span');
    if(hints.length>1){hints[0].lastChild.textContent=afloat?' Helm':' Drive';hints[1].lastChild.textContent=afloat?' Crash stop':' Handbrake'}
  }
  el('speed').textContent=String(speed).padStart(3,'0');el('gear').textContent=gear;
  el('distance').textContent=km(vehicle.distance);
  const n=aloft?Math.round(vehicle.rpm/2600*22):speed>0?Math.round(vehicle.rpm/6550*22):3;
  revs.forEach((v,i)=>v.classList.toggle('on',i<n));
  const [x,y]=map(vehicle.x,vehicle.y);
  for(const id of ['map-dot','map-halo','atlas-dot']){el(id).setAttribute('cx',x);el(id).setAttribute('cy',y)}
}
// Rough share of the start-up time of each step (milliseconds measured on a
// desktop), so the bar moves at an even pace; unknown steps count 150.
const loadingWeights={'Laying out the roads':40,'Paving the roads':1200,'Paving the Wawona road':100,
  'Scattering sand and gravel':280,'Carving rocks and mesas':1100,'Distant outcrops':720,'Debris fans':50,
  'Growing the forests':220,'Raising Yosemite Valley':1300,'Building Puerto Sol and the fields':250,
  'Planting the undergrowth':160,'Pine slope and autumn wood':150,'Fields and morning mist':310,
  'Carving the sea cliffs':120,'Red rock around the Arco Rojo':1000,'Cacti, cherries and wild flowers':40,'The shrine in the cherry valley':100,'Open country':350,'Castillo del Espliego':500,
  'Pines and rails on the clifftop':40,
  'Sky, car and traffic':700,'Uploading the splats to the GPU':700,'Compiling the shaders':8000,'Drawing the first frame':100};
const loadingTotal=Object.values(loadingWeights).reduce((a,b)=>a+b,0);
let loadingDone=0,loadingLabel=null;
const startReport=makeStartReport(programVersion);
// The account as a file (start-report.js text): from the loading screen and from the metrics panel.
function saveReport(){
  const url=URL.createObjectURL(new Blob([startReport.text()],{type:'application/json'})),link=document.createElement('a');
  link.href=url;link.download=`splatdrive-report-v${programVersion}.json`;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
el('loading-report').onclick=el('save-report').onclick=saveReport;
// Marks the previous step done and shows the next one.
function showStep(label){
  startReport.step(label);
  if(loadingLabel)loadingDone+=loadingWeights[loadingLabel]??150;
  loadingLabel=label;
  const percent=Math.min(99,Math.round(100*loadingDone/loadingTotal));
  el('loading-fill').style.transform=`scaleX(${percent/100})`;el('loading-percent').textContent=percent+' %';
  el('loading-step').textContent=label;el('loading').setAttribute('aria-valuenow',percent);
}
// The same, and lets the browser draw a frame.
function loadingStep(label){showStep(label);return nextFrame()}
// Moves the bar within the current step (share 0 to 1).
function loadingShare(share){
  const percent=Math.min(99,Math.round(100*(loadingDone+share*(loadingWeights[loadingLabel]??150))/loadingTotal));
  el('loading-fill').style.transform=`scaleX(${percent/100})`;el('loading-percent').textContent=percent+' %';
  el('loading').setAttribute('aria-valuenow',percent);
}
// The start-up's work in steps (steps.js): the world, the sky, the car with its forms, the
// splats packed and uploaded. runSteps (in start) cuts it into slices of about 30 ms with a
// pause in between, so that the bar and the page keep moving while it runs.
function* startup(engine){
  const land=yield* landscapeSteps(route);
  yield 'Sky, car and traffic';
  const sky=makeSky();yield;
  const car=yield* playerCarSteps();
  boat.attach(yield* boatFormSteps(car));
  plane.attach(yield* planeFormSteps(car));
  travel.swarm=car.morph.index(swarmName);
  const fleet=makeTrafficFleet();
  yield 'Uploading the splats to the GPU';
  return yield* rendererSteps(canvas,sky,land,car,traffic,fleet,route,{engine});
}
async function start(){
  await intro.begin();
  await loadingStep('Laying out the roads');
  // The graphics first: the driver compiles the shader programs in the background
  // while the world is generated (render.js startRenderer), a few at a time, with or without
  // the intro: all at once they silence the browser's GPU process for longer than it survives.
  paceCompiles(true);
  // For a measurement: ?fresh links every program anew, past the browser's program cache.
  if(new URLSearchParams(location.search).has('fresh'))freshPrograms(Date.now().toString(36)+Math.random().toString(36).slice(2,8));
  const engine=startRenderer(canvas);
  // The GL objects the page makes, for the play account (start-report.js).
  const objectsMade=watchObjects(canvas.getContext('webgl2'));
  // While the start runs, what is known so far goes into the account kept on this machine
  // (start-report.js progress), so that a start somebody gives up on still tells its driver
  // and which programs were ready when.
  const driverName=gl=>{const names=gl?.getExtension('WEBGL_debug_renderer_info');return names?gl.getParameter(names.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER)};
  {
    const gl=canvas.getContext('webgl2'),driver=driverName(gl);
    const note=()=>startReport.progress({driver,batches:gl?linkBatches(gl):[],programs:gl?linkPrograms(gl):[]});
    note();
    const timer=setInterval(()=>{if(el('loading').hidden)clearInterval(timer);else note()},2000);
  }
  await nextFrame();
  const renderer=await runSteps(startup(engine),{label:showStep});
  const waterAt=boat.level(route);
  // Realism switches from the address, for before and after: ?realism=sunShadows:0,terrainShadows:0,occlusion:0
  for(const pair of (new URLSearchParams(location.search).get('realism')??'').split(',').filter(Boolean)){
    const [key,value]=pair.split(':');
    if(key in renderer.settings.realism)renderer.settings.realism[key]=Number(value??1);
  }
  {const prim=new URLSearchParams(location.search).get('prim');if(primitiveModes.includes(prim))renderer.settings.primitive=prim}
  bindRenderControls(renderer.settings);
  aloftFromAddress();freeFromAddress();
  // The shader programs of the first frame, ready before it is drawn: nothing in it waits
  // for the driver, and the bar shows how far the compile has come. ?shaders=first waits only
  // for the programs of the first frame and compiles the others while the game runs
  // (render.js prepare).
  await loadingStep('Compiling the shaders');
  renderer.settings.weather=weatherMode;renderer.settings.supercell=supercellOn;
  await renderer.prepare(camera(performance.now()),vehicle,loadingShare,{firstFrame:new URLSearchParams(location.search).get('shaders')==='first'});
  await loadingStep('Drawing the first frame');
  // The bar goes when the first frame has been drawn and shown, at the start of the next one.
  let drawn=false,shown=false,playReport=null;
  // A drive without a driver (test-drive.js, ?drive=<seconds>): for measuring in this browser.
  const driveFor=driveSeconds(location.search),testDrive=driveFor==null?null:makeTestDrive(route,{seconds:driveFor});
  let shownAt=0,drivePhase=testDrive?'wait':null;
  function finishLoading(){
    shown=true;shownAt=performance.now();el('loading').hidden=true;shots.ready();
    intro.open(vehicle);
    {
      // The account of this start for the development server (start-report.js).
      const gl=canvas.getContext('webgl2');
      let swarm=null;try{swarm=JSON.parse(el('stage').dataset.intro??'null')}catch{}
      startReport.shown({driver:driverName(gl),
        batches:gl?linkBatches(gl):[],programs:gl?linkPrograms(gl):[],warmUp:renderer.primeFrames??[],swarm:swarm&&{frames:swarm.frames,longest:swarm.longest,worker:swarm.worker},
        splats:renderer.modelCount,quality:renderer.settings.quality,laps,
        weather:weatherMode,supercell:supercellOn,stormTime:Math.round(stormTime),form:formName?.(formNow?.())??null});
      // From now on the play account: frame intervals, sent every 30 s and when the page goes.
      let objectsBefore={...objectsMade},programsBefore=gl?linkPrograms(gl).length:0;
      playReport=startReport.play(()=>{
        const made=Object.fromEntries(Object.entries(objectsMade).map(([kind,n])=>[kind,n-(objectsBefore[kind]??0)]).filter(([,n])=>n>0));
        objectsBefore={...objectsMade};
        // The programs made since the last window (linkPrograms: name, length, batch, seconds, handed, ready).
        const all=gl?linkPrograms(gl):[],programs=all.slice(programsBefore).map(([name,size,,seconds])=>[name,size,seconds]);
        programsBefore=all.length;
        return {quality:renderer.settings.quality,objects:made,weather:weatherMode,drive:drivePhase,
          ...(programs.length?{programs}:{})};
      });
    }
    if(intro.on&&!intro.still&&savedModel==='sports'){carShape.goTo(sportsForm);showModel()}
    // Zones on the maps, worked out in idle time now that the open country exists.
    drawZones(route,map,locations).catch(e=>console.error(e));
    notice.textContent='';el('render-state').textContent='LIVE';
  }
  el('splats').textContent=numbers.format(renderer.modelCount);
  let prev=performance.now(),frames=0,since=prev,uiTime=0,frameMs=16.7;
  // Until the world shows, where the time of each frame goes (for the start report).
  const laps=[];let lapAt=performance.now();
  const lap=name=>{if(shown||laps.length>240)return;const t=performance.now();laps.push([name,Math.round(t-lapAt)]);lapAt=t};
  const loop=now=>{
    lap('wait');
    playReport?.frame(now,[vehicle.x,vehicle.y,vehicle.z]);
    if(drawn&&!shown&&intro.warm(now))finishLoading();
    const dt=Math.min(.10,(now-prev)/1000);prev=now;
    if(!dialog.open&&!atlas.open){
      const input={gas:down('KeyW','ArrowUp'),brake:down('KeyS','ArrowDown'),hand:down('Space'),
        steer:Number(down('KeyD','ArrowRight'))-Number(down('KeyA','ArrowLeft')),
        // The plane's throttle (plane-physics.js). Only for the plane: the boat would take it
        // for its lever (boat-physics.js) and stay idle.
        power:vehicle.flying?Number(down('KeyE','ShiftLeft','ShiftRight'))-Number(down('KeyQ')):undefined};
      if(testDrive&&shown&&drivePhase!=='done'){
        const auto=testDrive(vehicle,(now-shownAt)/1000);
        input.gas=auto.gas;input.brake=auto.brake;input.hand=auto.hand;input.steer=auto.steer;
        // At its end the last window of the play account is sent, so the drive is on record at
        // once; a series of drives goes on to the next address (driveNext).
        if(auto.phase==='done'&&drivePhase!=='done'){
          drivePhase='done';playReport?.send(true);el('stage').dataset.drive='done';
          const next=driveNext(location.search);
          if(next)setTimeout(()=>{location.href=next},2500);
        }else drivePhase=auto.phase;
      }
      if(!intro.released)input.gas=input.brake=input.hand=false,input.steer=input.power=0;
      vehicle.autoLevel=pilot.autoLevel;vehicle.invertPitch=pilot.invertPitch;route.weather=weatherMode;
      // Other cars heed the plane on the ground and ignore it in the air.
      const wasAloft=vehicle.flying&&vehicle.airborne,wasFlying=vehicle.flying;
      if(wasAloft)traffic.step(dt,nobody);
      else traffic.step(dt,travel.claims?vehicle:nobody);
      // The change runs on; the driving model follows the shape (vehicle.morph: the share of
      // the sports car), the renderer draws the blend (vehicle.morphLeg).
      boat.sea(route,now*.001,weatherMode);
      const wasAfloat=vehicle.afloat;
      vehicle.spec=morphSpec(vehicle.morph);
      // During a fast travel the car stands as it is: no driving, no dust, no track. With the
      // free camera it stays parked just as it was (a plane hangs where it flew) and the keys
      // move the eye.
      if(freeCam.active)freeCam.step(dt,{forward:Number(down('KeyW','ArrowUp'))-Number(down('KeyS','ArrowDown')),
        right:Number(down('KeyD','ArrowRight'))-Number(down('KeyA','ArrowLeft')),up:Number(down('KeyE','Space'))-Number(down('KeyQ')),boost:down('ShiftLeft','ShiftRight')});
      const driving=!travel.active&&!freeCam.active;
      accumulator=driving?accumulator+dt:0;
      while(accumulator>=1/120){stepVehicle(vehicle,input,route,1/120);accumulator-=1/120}
      if(vehicle.recovered){tell(vehicle.recovered===true?'Vehicle recovered to shore':vehicle.recovered);vehicle.recovered=false;wheelDust.clear()}
      // The shape follows the water: the boat afloat, the car on land (boat.js); during a
      // fast travel it belongs to the journey.
      if(driving){
        if(vehicle.afloat!==wasAfloat&&!vehicle.placed){tell(vehicle.afloat?'Afloat · W S throttle · A D rudder':'Ashore: the boat becomes the car again');showModel()}
        // The shape follows the flight (plane.js); a plane that was set down as the car again changes without a blend.
        const aloft=vehicle.flying&&vehicle.airborne;
        if(aloft!==wasAloft&&vehicle.flying&&wasFlying&&!vehicle.crash&&(aloft||vehicle.throttle<.6))tell(aloft?'Airborne':vehicle.touchdown?.hard?'Hard landing':'Touchdown');
        plane.step(vehicle);
        if(vehicle.flying!==wasFlying)showModel();
        boat.step(vehicle);
      }
      carShape.step(dt);travel.step(dt);
      vehicle.morphLeg=travel.leg(carShape.leg());vehicle.swarm=travel.flight;
      // (On the plane's journey the camera stays the plane's while it is a swarm.)
      vehicle.morph=plane.involved||planeTrip()?plane.sportsShare():boat.sportsShare();vehicle.boat=boat.share();vehicle.planeShare=planeTrip()?1:plane.share();
      if(driving){if(vehicle.flying)wheelDust.emitPlane(vehicle,dt,snowCover);else wheelDust.emit(vehicle,dt,snowCover)}
      if(driving)wheelDust.emitWake(vehicle,dt,waterAt);
      // On hot lava the tyres smoke; molten lava stops the car (physics.js).
      if(driving)lavaTyreSmoke(wheelDust,vehicle,dt);
      if(vehicle.lavaWall&&!lavaWarned)tell('Molten lava: no way through');
      lavaWarned=!!vehicle.lavaWall;
      shower.step(vehicle,now/1000);
      meteors.step(dt,now/1000);
      wheelDust.step(dt,waterAt);
      vehicle.dust=wheelDust.pack();
      if(driving)tracks.roll(vehicle,snowCover);
      // Where the car has just flattened the plants the fire finds less to burn (a firebreak).
      if(driving&&(vehicle.dirt??0)>.5)fire.refuel(vehicle.x,vehicle.y,3.5);
      tracks.rollTraffic(traffic.cars,snowCover);
      // While the supercell is on, the storm's clock runs: the tornado moves on and lays
      // its damage into the impact map a few times a second (storm-track.js).
      if(supercellOn&&stormReady){stormTime+=dt;stormDamage.advance(stormTime)}
      // The healing wave runs on; when it is over, the one asked for meanwhile starts.
      if(healWave.active&&!healWave.step(dt)&&healAgain){healAgain=false;healWorld()}
      route.stormFoot=supercellOn?route.storm.at(stormTime):null;
      if(weatherMode==='snow')tracks.fill(dt);
      else if(snowCover<.01&&!snowMelted){tracks.melt();snowMelted=true}
      if(snowCover>=.04)snowMelted=false;
      follow+=(vehicle.angle-follow)*(1-Math.exp(-5*dt));
    }
    intro.step(dt);
    const cam=camera(now);
    lap('drive');
    // The fire burns on, here or far away: spread, light, flames and smoke (fire-world.js).
    if(!dialog.open&&!atlas.open){
      fireGame.weather=weatherMode;fireGame.supercell=supercellOn;fireGame.foot=route.stormFoot;fireGame.seconds=now/1000;
      fireGame.showers=renderer.showers;fireGame.showersOn=renderer.settings.showers;fireGame.snowCover=snowCover;
      fireGame.sunElevation=renderer.settings.sunElevation;fireGame.night=weatherMode==='night';fireGame.eye=cam.eye;
      fire.frame(dt,fireGame);
      // Hook: soot gathers on a car that stands in the flames (vehicle.soot 0..1; nothing draws it yet).
      fire.soot(vehicle,dt);
      lap('fire');
      // The volcano: the eruption, the flows, the buildings they bring down, the fountain and the column.
      lavaGame.seconds=now/1000;lavaGame.night=fireGame.night;lavaGame.eye=cam.eye;
      const w=fire.air.wind(volcanoSite.x,volcanoSite.y);lavaGame.wind[0]=w[0];lavaGame.wind[1]=w[1];
      eruption.frame(dt,lavaGame);
      lap('eruption');
    }
    renderer.settings.weather=weatherMode;renderer.settings.supercell=supercellOn;renderer.settings.stormTime=stormTime;
    // Snow builds up over about two and a half minutes and thaws in one and a half once it stops.
    snowCover=Math.min(1,Math.max(0,snowCover+dt*(weatherMode==='snow'?1/150:-1/90)));
    renderer.settings.snowCover=snowCover;
    thunder(now*.001,cam.eye[0],cam.eye[1],weatherMode==='storm');
    lap('weather');
    renderer.draw(cam,vehicle,!el('debug').hidden);frames++;drawn=true;
    lap('draw');
    compass.update(bearing(cam.forward[0],cam.forward[1]));
    if(now-uiTime>70||shots.pending){
      const [coords,look]=locationText(cam);
      el('coordinates').textContent=coords;el('view-angle').textContent=look;
      if(shots.pending)shots.capture([el('biome').textContent+'   '+(freeCam.active?'Free':modes[mode])+'   '+coords,
        look+'   Camera XYZ '+cam.eye.map(pos).join(' / ')+' m   Field of view '+pos(degrees(cam.fov))+'°',
        'Transparency '+el('transparency').value+'%   Splat size '+el('splat-size').value+'%   FPS '+el('fps').textContent]);
    }
    if(now-uiTime>70){telemetry();compass.wind(windAt(weatherMode,supercellOn,vehicle.x,vehicle.y,route.stormFoot??undefined));el('biome').textContent=freeCam.active?'Free camera · '+zoneText(freeCam.eye[0],freeCam.eye[1],route.wilds):(vehicle.flying?(vehicle.airborne?'Airborne · ':'Aeroplane · '):vehicle.afloat?'Afloat · ':'')+zoneText(vehicle.x,vehicle.y,route.wilds)
      const burning=eruption.status()??fire.status();el('fire-status').hidden=!burning;if(burning)el('fire-status').textContent=burning.replace(/^[^·]+/,words=>words.toUpperCase());uiTime=now}
    // The stored changes of the world are paged in around the eye of the free camera too.
    if(now-pageTime>1000){const at=freeCam.active?freeCam.eye:[vehicle.x,vehicle.y];worldMemory.page(at[0],at[1]);pageTime=now}
    if(now-since>800){el('splats').textContent=numbers.format(renderer.meta.total);frameMs=(now-since)/frames;if(!el('debug').hidden)updateMetrics(renderer.meta,frameMs);el('fps').textContent=Math.round(1000*frames/(now-since));frames=0;since=now}
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
start().catch(e=>{el('loading').hidden=true;notice.textContent=e.message;el('render-state').textContent='ERROR';console.error(e)});
