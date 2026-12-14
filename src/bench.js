// Reproducible renders for the benchmark: fixed places, cameras, weather and
// shader time, no simulation. Driven by tools/bench/run.mjs through window.splatBench.
import {programVersion} from './version.js';
import {makeTsunami} from './tsunami.js';
import {makeCourse,makeLandscape,makeSky,groundTint} from './world.js';
import {makeRallyCar} from './rally.js';
import {makePlayerCar,morphSpec} from './sports-car.js';
import {addBoatForm} from './boat-form.js';
import {addPlaneForm,planeLines} from './plane-form.js';
import {makePlaneControl,planeBody} from './plane.js';
import {placePlane} from './plane-physics.js';
import {makeBoatControl} from './boat.js';
import {waterPlan} from './waters.js';
import {makeMorphDemo} from './morph-demo.js';
import {morphWave,makeMorphState} from './engine/morph.js';
import {makeFastTravel,travelView} from './fast-travel.js';
import {random} from './cloud.js';
import {createTraffic} from './traffic.js';
import {makeTrafficFleet} from './traffic-cars.js';
import {resetVehicle,resetBoat,stepVehicle,lavaTyreSmoke,arriveFlying} from './physics.js';
import {makeWheelDust} from './wheel-dust.js';
import {makeTracks} from './tracks.js';
// Tracks stay between drives, so repeated passes over the same ground can be checked.
const benchTracks=makeTracks();
import {makeRenderer} from './render.js';
import {primitiveModes} from './primitive.js';
import {boxDemoPlace,demoCounts} from './box-demo.js';
import {makeLocations} from './locations.js';
import {cameraTarget,cameraFrame} from './camera.js';
import {makeImpactMap,makeMeteors} from './meteor.js';
import {makeStormTrack,makeStormDamage,stormView} from './storm-track.js';
import {showerCells} from './showers.js';
import {makeHealWave} from './heal.js';
import {makeWorldFire} from './fire-world.js';
import {makeEruption} from './eruption.js';
import {sunVector} from './fire-pool.js';
import {makeAssembly} from './assemble.js';

const params=new URLSearchParams(location.search);
// How long the eruption's pool runs before a picture [s] (?psettle=, or splatBench.poolSettle(s)):
// long enough for a grown column and its plume.
let poolSettle=Number(params.get('psettle')??150);
const canvas=document.getElementById('scene');
const route=makeCourse();
const journeyRandom=random(719);
const traffic=createTraffic(route,{random:()=>journeyRandom(0,1)});
route.traffic=traffic.cars;
route.impacts=makeImpactMap(route);
const tsunami=route.hydrology=route.tsunami=makeTsunami(route);
// The tornado's way and its damage (storm-track.js); the bench sets the storm's clock itself.
route.storm=makeStormTrack(route);
const stormDamage=makeStormDamage(route.impacts,route.storm);
// The healing wave of "Reset Environment" (heal.js); the bench sets its clock itself.
// Wildfire (fire.js); the bench runs its clock itself (splatBench.fire, fireAdvance).
const fire=route.fire=makeWorldFire(route,{tracks:benchTracks});
// The volcano (eruption.js); the bench runs its clock itself (splatBench.erupt, lavaAdvance).
const eruption=route.lava=makeEruption(route,{fire});
// What the fire is told about the game besides the weather of a picture (wind: a wind of the
// bench's own, [x,y] in m/s), and how long its pool of flames and smoke runs before a picture
// (null: it is left as it is, for sequences).
const fireGame={supercell:false,sunElevation:50,snowCover:0,wind:null};
let fireSettle=24,fireEye=[0,0,0];
const fireWeather=(weather,seconds=12)=>({...fireGame,weather,seconds,showers:renderer?.showers,showersOn:renderer?.settings.showers,
  supercell:!!route.supercell,foot:route.stormFoot,snowCover:renderer?.settings.snowCover??0,night:weather==='night'});
// Before a picture: the fire's weather, its light settled, its pool run in.
function showFire(eye,weather,seconds){
  fireEye=eye;
  if(renderer)fire.pool.sun(sunVector(renderer.settings));
  const air=fire.air.update(0,fireWeather(weather,seconds));
  for(let k=0;k<80;k++)fire.light(.1);
  if(fireSettle===null)return;
  fire.pool.clear();
  if(fire.burning||fire.clock<fire.warmUntil){
    const state={wind:air.wind(eye[0],eye[1]),rain:air.rainAt(eye[0],eye[1]),night:weather==='night'};
    // The far smoke columns take minutes to rise: they are run in coarsely first.
    fire.pool.settle(240,eye,state,.5);
    fire.pool.settle(fireSettle,eye,state);
  }
}
const healWave=route.heal=makeHealWave([benchTracks,route.impacts,fire,eruption,tsunami],route.impacts.reach);
// The wave the world assembles with at the start of a game (assemble.js); off until assemble() starts it.
const assembly=route.assemble=makeAssembly();
// Particles of the last meteor() call, shown by the next look() only.
let meteorDust=null,meteorFlash=null;
const {locations,photoLocations}=makeLocations(route);
const slug=name=>name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-');
const places=new Map([...photoLocations.entries()].map(([hash,place])=>[hash.slice(1),place]));
for(const place of locations)places.set('karte-'+slug(place.name),place);

function station(place,mode,weather,seconds){
  return {id:`${place}-${mode}-${weather}-${seconds}`,place,mode,weather,seconds};
}
const list=[];
for(const [name,place] of places)for(const seconds of [0,40])list.push(station(name,0,place.weather??'day',seconds));
for(const name of ['puerto-sol-nord','valle-del-granito','leuchtturm'])
  for(const mode of [1,2])list.push(station(name,mode,places.get(name).weather??'day',0));
for(const name of ['puerto-sol-nacht','leuchtturm-nacht','granito-noche'])
  for(const seconds of [13])list.push(station(name,0,'night',seconds));
for(const name of ['gewitter','waldkurve'])
  for(const seconds of [0,5.85])list.push(station(name,0,'storm',seconds));
const stations=[...new Map(list.map(s=>[s.id,s])).values()];

// The supercell as the game's Supercell button: stations at the tornado switch it on, as
// travelling there does; switched on, the tornado has laid its damage up to the storm's clock.
function showSupercell(on){
  renderer.settings.supercell=on;route.supercell=on;
  const t=renderer.settings.stormTime??0;
  route.stormFoot=on?route.storm.at(t):null;
  if(on)stormDamage.advance(t);
}
const frameReady=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve()));
// The player's car of this page: the rally car; with ?morph (or ?swarm) the game's car with
// its forms (sports-car.js: rally, sports and the swarm it travels as); with ?morphdemo the
// test clouds of morph-demo.js stand in its place.
function benchCar(){
  if(params.has('morphdemo'))return makeMorphDemo();
  if(!params.has('morph')&&!params.has('swarm'))return makeRallyCar();
  const car=makePlayerCar();
  // The boat the car becomes in the sea (boat-form.js), for sail().
  addBoatForm(car);
  // The plane it becomes to fly (plane-form.js), for fly().
  addPlaneForm(car);
  return car;
}
// The blend look() shows instead of ?morph=: a leg {a,b,t,wave} of the car's forms (see morph()).
let model=null,benchLeg=null;
const formNumber=f=>{
  const k=typeof f==='number'?f:model.morph?.index(f)??-1;
  if(!(k>=0&&k<(model.morph?.forms.length??0)))throw Error('Unbekannte Form '+f);
  return k;
};
let renderer,vehicle;
// Camera and shader time of the last look(), for fragments().
let lastLook=null;
const solidMaps=new Map();
function view(s){
  const spawn=places.get(s.place);
  if(!spawn)throw Error('Unbekannter Standort '+s.place);
  vehicle={headlights:true};
  resetVehicle(vehicle,route,spawn);
  renderer.settings.weather=s.weather;showSupercell(!!spawn.supercell);
  const target=cameraTarget({vehicle,mode:s.mode,follow:spawn.angle,radius:5.8,spawn,route});
  return cameraFrame(target.eye,target.target,target.fov,false);
}
function draw(cam,s,profile=false){renderer.draw(cam,vehicle,false,{seconds:s.seconds,profile})}
// Keep drawing while the timer result is pending: an idle GPU lowers its clock
// and the next sample would measure the ramp instead of the scene.
async function profiled(cam,s){
  draw(cam,s,true);
  for(let frames=0;;frames++){
    await frameReady();
    const result=renderer.readProfile();
    if(result)return result.available?result.passMs:null;
    if(frames>240)throw Error('GPU-Zeitmessung für '+s.id+' kommt nicht zurück');
    draw(cam,s);
  }
}
const median=values=>{
  const sorted=[...values].sort((a,b)=>a-b),mid=sorted.length>>1;
  return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
};

async function render(s,{warmup=8,samples=7}={}){
  const cam=view(s);
  for(let i=0;i<warmup;i++){draw(cam,s);await frameReady()}
  const runs=[];
  for(let i=0;i<samples;i++){
    const passMs=await profiled(cam,s);
    if(!passMs)break;
    runs.push(passMs);
  }
  // The minimum is robust against other load on the machine; the median shows the typical frame.
  let passMs=null,gpuMs=null,gpuMinMs=null;
  if(runs.length){
    passMs={};
    for(const name of Object.keys(runs[0]))passMs[name]=Math.min(...runs.map(r=>r[name]??0));
    const totals=runs.map(r=>Object.values(r).reduce((a,b)=>a+b,0));
    gpuMs=median(totals);gpuMinMs=Math.min(...totals);
  }
  draw(cam,s);
  const png=canvas.toDataURL('image/png');
  return {id:s.id,passMs,gpuMs,gpuMinMs,cpuMs:renderer.meta.cpuMs,submitted:renderer.meta.submitted,png};
}

function gpuName(){
  const gl=document.createElement('canvas').getContext('webgl2');
  const debug=gl?.getExtension('WEBGL_debug_renderer_info');
  return debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'unbekannt';
}

const ready=(async()=>{
  await frameReady();
  model=benchCar();
  renderer=makeRenderer(canvas,makeSky(),makeLandscape(route),model,traffic,makeTrafficFleet(),route,
    {forceFallback:params.get('fallback')==='1',noTimer:params.get('notimer')==='1'});
  // The fixed stations keep their fair weather without rain showers; showers(true) brings them in.
  renderer.settings.showers=false;
  // ?prim=box|hard|hybrid|allbox draws the world with another primitive (primitive.js).
  if(primitiveModes.includes(params.get('prim')))renderer.settings.primitive=params.get('prim');
  // Bring the GPU to its working clock before the first measured station.
  const first=view(stations[0]),started=performance.now();
  while(performance.now()-started<3000){draw(first,stations[0]);await frameReady()}
})();

// Frame time while driving: the car of a station rolls straight ahead at `speed` m/s for
// `frames` frames (1/60 s each) under the chase camera, as in the game. Returns the time per
// frame from the first to the last measured frame, including the wait until the GPU finished
// the last one (with vsync off in the browser this is the real frame time: animation frames
// alone may run ahead of the GPU), the median CPU time of a draw call and the GPU times sampled
// meanwhile; with picture, the last frame as PNG.
async function sweep(id,{speed=25,frames=180,turn=0,picture=false}={}){
  await ready;
  const s=stations.find(x=>x.id===id),spawn=places.get(s.place);
  renderer.settings.weather=s.weather;showSupercell(!!spawn.supercell);
  let angle=spawn.angle,x=spawn.x,y=spawn.y;
  const cpu=[],gpu=[],gl=canvas.getContext('webgl2'),pixel=new Uint8Array(4);
  let started=0,cam=null,seconds=0;
  for(let i=0;i<frames+10;i++){
    vehicle={headlights:true};
    resetVehicle(vehicle,route,{x,y,angle});
    vehicle.speed=speed;
    const target=cameraTarget({vehicle,mode:s.mode,follow:angle,radius:5.8,spawn:{x,y,angle},route});
    cam=cameraFrame(target.eye,target.target,target.fov,false);seconds=s.seconds+i/60;
    renderer.draw(cam,vehicle,false,{seconds});
    await frameReady();
    if(i===9){gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);started=performance.now()}
    if(i>=10){cpu.push(renderer.meta.cpuMs);if(renderer.meta.gpuMs!=null)gpu.push(renderer.meta.gpuMs)}
    x+=Math.sin(angle)*speed/60;y+=Math.cos(angle)*speed/60;angle+=turn/60;
  }
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
  return {frameMs:(performance.now()-started)/frames,cpuMs:median(cpu),gpuMs:gpu.length?median(gpu):null,
    png:picture?(renderer.draw(cam,vehicle,false,{seconds}),canvas.toDataURL('image/png')):null};
}

// Submitted and visible splats of one station by splat kind (see batchKind in render.js).
async function census(id,only=[-3,-2,-1,0,1,2,3,4,5,6,7,8,9,10]){
  await ready;
  const s=stations.find(x=>x.id===id),cam=view(s),kinds={};
  for(const kind of only){
    const started=performance.now();
    while(performance.now()-started<1900){renderer.draw(cam,vehicle,true,{seconds:s.seconds,countKind:kind});await frameReady()}
    if(renderer.meta.kindSubmitted)kinds[kind]={submitted:renderer.meta.kindSubmitted,visible:renderer.meta.visible,batches:renderer.meta.kindBatches,of:renderer.meta.batches};
  }
  return kinds;
}

// Places the car anywhere in the world and leaves that view on the canvas, for inspection.
// `view` ({eye,target}) replaces the chase camera, to look at something other than the player's car;
// `seconds` is the shader time of the picture (waves, clouds and rain move with it).
async function look(x,y,angle=0,weather='day',frames=45,boxes=[],lift=0,view=null,seconds=12){
  await ready;
  const spawn={x,y,angle};
  // ?morph=0..1 shows the player's car part or all the way to the sports car.
  // The test clouds have no lamps. morph() sets any other blend of the forms.
  vehicle={headlights:!params.has('morphdemo'),tracks:benchTracks,morph:Number(params.get('morph')??0),dust:meteorDust};
  if(benchLeg)vehicle.morphLeg=benchLeg;
  route.impacts.flash=meteorFlash;meteorDust=meteorFlash=null;
  resetVehicle(vehicle,route,spawn);
  renderer.settings.weather=weather;
  const target=cameraTarget({vehicle,mode:stations[0].mode,follow:angle,radius:5.8,spawn,route});
  target.eye[2]+=lift;
  if(view){target.eye=view.eye;target.target=view.target}
  const cam=cameraFrame(target.eye,target.target,target.fov,false);
  showFire(cam.eye,weather,seconds);
  eruption.settle(poolSettle,{eye:cam.eye,night:weather==='night',wind:fireGame.wind??[3,1.5]});
  for(let i=0;i<frames;i++){renderer.draw(cam,vehicle,false,{seconds});await frameReady()}
  renderer.draw(cam,vehicle,false,{seconds});
  lastLook={cam,seconds};
  const probe=document.createElement('canvas');probe.width=canvas.width;probe.height=canvas.height;
  const ink=probe.getContext('2d');ink.drawImage(canvas,0,0);
  // Mean colour of each requested rectangle [x,y,w,h], in canvas pixels of the finished frame.
  const means=boxes.map(([bx,by,bw,bh])=>{
    const d=ink.getImageData(bx,by,bw,bh).data,m=[0,0,0];
    for(let i=0;i<d.length;i+=4){m[0]+=d[i];m[1]+=d[i+1];m[2]+=d[i+2]}
    return m.map(v=>Math.round(v*4/d.length));
  });
  return {z:vehicle.z,eye:target.eye,submitted:renderer.meta.submitted,size:[canvas.width,canvas.height],means,cam};
}

// The world from the air: as look(), but the vehicle itself hangs `agl` metres above the
// surface at (x,y), level, so that everything that follows the vehicle or the eye is judged
// from up there. The camera sits 12 m behind and 3 m above it and looks ahead and a little
// down; view:{eye,target} (world coordinates) replaces it, view:'down' looks straight down
// from just below the vehicle (view.fov: its vertical field of view, default .86). supercell:
// true or false switches the supercell.
async function aerial({x,y,agl=100,angle=0,weather='day',seconds=12,frames=30,view=null,supercell}={}){
  await ready;
  vehicle={headlights:false,tracks:benchTracks,morph:Number(params.get('morph')??0)};
  resetVehicle(vehicle,route,{x,y,angle});
  const ground=route.surface(x,y),s=Math.sin(angle),c=Math.cos(angle);
  Object.assign(vehicle,{z:ground+agl,agl,airborne:agl>0,pitch:0,roll:0,frame:[c,-s,0,s,c,0,0,0,1]});
  renderer.settings.weather=weather;
  if(supercell!==undefined)showSupercell(!!supercell);
  const z=vehicle.z;
  const eye=view==='down'?[x,y,z-3]:view?view.eye:[x-s*12,y-c*12,z+3];
  const target=view==='down'?[x+s*.02,y+c*.02,z-13]:view?view.target:[x+s*40,y+c*40,z-4];
  const cam=cameraFrame(eye,target,view?.fov??.86,false);
  showFire(cam.eye,weather,seconds);
  eruption.settle(poolSettle,{eye:cam.eye,night:weather==='night',wind:fireGame.wind??[3,1.5]});
  for(let i=0;i<frames;i++){renderer.draw(cam,vehicle,false,{seconds});await frameReady()}
  renderer.draw(cam,vehicle,false,{seconds});
  // kinds: submitted splats by splat kind (index kind+3, see batchKind in render.js).
  return {x,y,z,ground,submitted:renderer.meta.submitted,total:renderer.meta.total,eye,kinds:[...(renderer.meta.kinds??[])]};
}

// Drives the car from a place for `seconds` with the given input (or input(t)), with
// the dust its wheels throw up, and leaves the chase view of the last moment on the canvas.
async function drive(x,y,angle,seconds,input,weather='day',view=null){
  await ready;
  vehicle={headlights:true,tracks:benchTracks};
  resetVehicle(vehicle,route,{x,y,angle});
  benchTracks.clearPath();
  renderer.settings.weather=weather;
  const dust=makeWheelDust((x,y)=>fire.ashTint(x,y,groundTint(x,y,route)));
  let follow=angle;
  for(let k=0;k<Math.round(seconds*120);k++){
    stepVehicle(vehicle,typeof input==='function'?input(k/120):input,route,1/120);
    if(k%2){dust.emit(vehicle,1/60,renderer.settings.snowCover);lavaTyreSmoke(dust,vehicle,1/60);dust.step(1/60);benchTracks.roll(vehicle,renderer.settings.snowCover);fire.refuel(vehicle.x,vehicle.y,3.5);follow+=(vehicle.angle-follow)*(1-Math.exp(-5/60))}
  }
  vehicle.dust=dust.pack();
  const target=cameraTarget({vehicle,mode:stations[0].mode,follow,radius:5.8,spawn:{x,y,angle},route});
  if(view){target.eye=view(vehicle).eye;target.target=view(vehicle).target}
  const cam=cameraFrame(target.eye,target.target,target.fov,false);
  showFire(cam.eye,weather,12);
  for(let i=0;i<30;i++){renderer.draw(cam,vehicle,false,{seconds:12});await frameReady()}
  renderer.draw(cam,vehicle,false,{seconds:12});
  eruption.settle(poolSettle,{eye:cam.eye,night:weather==='night',wind:fireGame.wind??[3,1.5]});
  renderer.draw(cam,vehicle,false,{seconds:12});
  lastLook={cam,seconds:12};
  return {x:vehicle.x,y:vehicle.y,z:vehicle.z,wading:vehicle.wading??0,recovered:vehicle.recovered,lavaWall:!!vehicle.lavaWall,lavaHeat:vehicle.lavaHeat??0,speed:vehicle.speed,surface:vehicle.surface,particles:vehicle.dust.count,spin:[...vehicle.wheels.spin].map(v=>+v.toFixed(2))};
}

// Films a drive with a fixed clock, frame by frame, so the clip never stutters
// however long a frame takes to render. `plan` is a list of phases
// {until (s), speed (m/s) to cruise along the nearest road, lane (m right of
// its centre), or input ({gas,brake,hand,steer}) held as given}. Traffic, dust,
// tracks and the chase camera run as in the game. filmFrame() returns a JPEG.
let film=null;
async function filmStart({x,y,angle,weather='day',plan,fps=30,seconds=12,mode=stations[0].mode,radius=5.8}){
  await ready;
  vehicle={headlights:true,tracks:benchTracks};
  resetVehicle(vehicle,route,{x,y,angle});
  benchTracks.clearPath();
  renderer.settings.weather=weather;
  film={t:0,fps,seconds,plan,mode,radius,follow:angle,spawn:{x,y,angle},dust:makeWheelDust((x,y)=>groundTint(x,y,route))};
  return true;
}
function autopilot(phase){
  const v=vehicle,near=route.nearest(v.x,v.y),s=near.segment;
  const fx=Math.sin(v.angle),fy=Math.cos(v.angle);
  let tx=s.dx/s.len,ty=s.dy/s.len;
  if(tx*fx+ty*fy<0){tx=-tx;ty=-ty}
  // Right of the driving direction, and how far right of the centre line the car is.
  const rx=ty,ry=-tx,off=(v.x-s.x)*rx+(v.y-s.y)*ry;
  // Aim at a point on the chosen lane some way ahead along the road.
  const ahead=9+.5*Math.abs(v.speed??0),lane=phase.lane??2.1;
  const want=Math.atan2(tx*ahead+rx*(lane-off),ty*ahead+ry*(lane-off));
  let err=want-v.angle;err=Math.atan2(Math.sin(err),Math.cos(err));
  const speed=v.speed??0;
  return {gas:speed<phase.speed,brake:speed>phase.speed+4,hand:false,steer:Math.max(-1,Math.min(1,err*2.2))};
}
async function filmFrame(){
  const f=film,dt=1/f.fps;
  for(let k=0;k<120/f.fps;k++){
    const t=f.t+k/120,phase=f.plan.find(p=>t<p.until)??f.plan.at(-1);
    stepVehicle(vehicle,phase.input??autopilot(phase),route,1/120);
  }
  traffic.step(dt,vehicle);
  f.dust.emit(vehicle,dt,renderer.settings.snowCover);f.dust.step(dt);
  benchTracks.roll(vehicle,renderer.settings.snowCover);benchTracks.rollTraffic(traffic.cars,renderer.settings.snowCover);
  vehicle.dust=f.dust.pack();
  f.follow+=(vehicle.angle-f.follow)*(1-Math.exp(-5*dt));
  f.t+=dt;
  const target=cameraTarget({vehicle,mode:f.mode,follow:f.follow,radius:f.radius,spawn:f.spawn,route});
  const cam=cameraFrame(target.eye,target.target,target.fov,false);
  renderer.draw(cam,vehicle,false,{seconds:f.seconds+f.t});
  await frameReady();
  renderer.draw(cam,vehicle,false,{seconds:f.seconds+f.t});
  return {jpeg:canvas.toDataURL('image/jpeg',.93),x:vehicle.x,y:vehicle.y,speed:vehicle.speed,angle:vehicle.angle};
}

// The car in the sea (boat.js): sets the vehicle down at (x,y,angle), on land as the car
// `form` or afloat as the boat, and runs the game's loop (physics, shape, wake and spray)
// for `seconds` by a fixed clock that starts at shader time `clock`, with `input`
// ({gas,brake,hand,steer}) or a list of phases [{until,gas,...}]. `speed` is the speed it
// starts with. The picture left on the canvas is taken by the game's camera `mode`
// (0 chase, 1 orbit, 2 hood) or from `view` {from:[right,ahead,up],to:[right,ahead,up]},
// metres from the vehicle in its own heading (or {eye,target} in the world). Needs ?morph. Returns where the vehicle
// is, whether it floats, the times it floated up and landed, and its shape.
// pilot: {way:-1|1,power}: instead of `input`, a helmsman steers along the line of the Río
// Bermejo, up it (-1, from the sea to the lake) or down it (1), and stops at its end.
async function sail({x,y,angle=Math.PI/2,afloat=true,form='rally',seconds=0,input={},weather='day',clock=12,
    mode=0,view=null,speed=0,lights=true,frames=24,pilot=null}={}){
  await ready;
  const boatAt=model.morph?.index('boat')??-1,sports=model.morph?.index('sports')??-1;
  if(boatAt<1)throw Error('sail() braucht ?morph');
  const shape=makeMorphState({form:formNumber(form),seconds:1.2}),control=makeBoatControl(shape,{sports});
  control.attach(boatAt);
  vehicle={headlights:lights,tracks:benchTracks};
  control.sea(route,clock,weather);
  // (pilot.at: start on the river's line at this point of it, heading the pilot's way.)
  if(pilot?.at!=null){
    const l=waterPlan.river,i=pilot.at,j=i+4*pilot.way;
    x=l.X[i];y=l.Y[i];angle=Math.atan2(l.X[j]-x,l.Y[j]-y);
  }
  const spawn={x,y,angle};
  if(afloat)resetBoat(vehicle,route,spawn);else resetVehicle(vehicle,route,spawn);
  vehicle.vx=Math.sin(angle)*speed;vehicle.vy=Math.cos(angle)*speed;vehicle.speed=speed;
  benchTracks.clearPath();
  renderer.settings.weather=weather;
  const dust=makeWheelDust((x,y)=>groundTint(x,y,route)),level=control.level(route);
  const line=waterPlan.river,end=line.X.length-1,helm={gas:true,steer:0,power:0};
  let mark=0;
  if(pilot){
    for(let i=1;i<=end;i++)if(Math.hypot(line.X[i]-x,line.Y[i]-y)<Math.hypot(line.X[mark]-x,line.Y[mark]-y))mark=i;
    mark=Math.max(0,Math.min(end,mark+3*pilot.way));
  }
  const steerAlong=()=>{
    while(mark>0&&mark<end&&Math.hypot(line.X[mark]-vehicle.x,line.Y[mark]-vehicle.y)<14)mark+=pilot.way;
    let d=Math.atan2(line.X[mark]-vehicle.x,line.Y[mark]-vehicle.y)-vehicle.angle;
    d-=2*Math.PI*Math.round(d/(2*Math.PI));
    const there=(mark===0||mark===end)&&Math.hypot(line.X[mark]-vehicle.x,line.Y[mark]-vehicle.y)<20;
    helm.steer=Math.max(-1,Math.min(1,d*2.5));helm.power=there?0:Math.abs(d)>.6?.35:pilot.power??.8;
    return helm;
  };
  const phase=t=>pilot?steerAlong():Array.isArray(input)?input.find(p=>t<p.until)??input.at(-1):input;
  let follow=angle,launched=null,landed=null,time=clock;
  const frame=()=>{
    vehicle.morphLeg=control.step(vehicle).shape.step(1/60).leg();
    vehicle.morph=control.sportsShare();vehicle.boat=control.share();
    vehicle.spec=morphSpec(vehicle.morph);
  };
  frame();
  for(let i=0;i<Math.round(seconds*60);i++){
    time=clock+i/60;
    control.sea(route,time,weather);
    const was=vehicle.afloat;
    for(let k=0;k<2;k++)stepVehicle(vehicle,phase(i/60+k/120),route,1/120);
    if(vehicle.afloat&&!was)launched??=i/60;
    if(!vehicle.afloat&&was)landed??=i/60;
    frame();
    dust.emit(vehicle,1/60,renderer.settings.snowCover);dust.emitWake(vehicle,1/60,level);dust.step(1/60,level);
    follow+=(vehicle.angle-follow)*(1-Math.exp(-5/60));
  }
  vehicle.dust=dust.pack();
  const target=cameraTarget({vehicle,mode,follow,radius:5.8,spawn,route});
  if(view){
    const s=Math.sin(vehicle.angle),c=Math.cos(vehicle.angle);
    const at=([r,a,u])=>[vehicle.x+c*r+s*a,vehicle.y-s*r+c*a,vehicle.z+u];
    // (eye and target instead: a fixed place in the world, [x,y,z].)
    target.eye=view.eye??at(view.from);target.target=view.target??at(view.to);
    if(view.fov)target.fov=view.fov;
  }
  const cam=cameraFrame(target.eye,target.target,target.fov,false);
  for(let i=0;i<frames;i++){renderer.draw(cam,vehicle,false,{seconds:time});await frameReady()}
  renderer.draw(cam,vehicle,false,{seconds:time});
  const leg=vehicle.morphLeg;
  return {x:vehicle.x,y:vehicle.y,z:vehicle.z,angle:vehicle.angle,afloat:vehicle.afloat,speed:vehicle.speed,pitch:vehicle.pitch,roll:vehicle.roll,
    aground:vehicle.aground,launched,landed,boat:vehicle.boat,leg:{a:leg.a,b:leg.b,t:leg.t},land:model.morph.forms[control.land].name,
    particles:vehicle.dust.count,recovered:vehicle.recovered,eye:target.eye,still:vehicle.still,flow:Math.hypot(vehicle.flowX??0,vehicle.flowY??0)};
}

// Fast travel by the clock (fast-travel.js, the game's own sequence; page with ?morph): the
// car of form `form` stands at `from` ({x,y,angle} or the name of a place), is sent to `to`,
// and the canvas shows the picture `time` seconds after the request, under the game's camera
// (mode: 0 chase, 1 orbit, 2 hood) or `view` ({eye,target}, relative to where the car then
// stands if `relative`). turn: [time, place] sends it somewhere else mid-way; finish: seconds
// after which the journey is ended at once (the game's reset key); flight: numbers of the
// flight to replace for this picture (fly, veil, ...), for tuning. With form 'plane' the
// plane leaves flying (aloft: {agl,speed}, placePlane) and arrives flying as in the game
// (arriveFlying). Returns the state then.
async function travel(from,to,time,{form='rally',weather='day',frames=12,mode=0,view=null,relative=false,turn=null,finish=null,
    headlights=true,seconds=12,flight=null,aloft={agl:80,speed:50,throttle:.5}}={}){
  await ready;
  const spot=p=>{const q=typeof p==='string'?places.get(p):p;if(!q)throw Error('Unbekannter Standort '+p);return q};
  const shape=makeMorphState({form:formNumber(form),seconds:1.2});
  let spawn=spot(from),follow=spawn.angle,cuts=0;
  vehicle={headlights,tracks:benchTracks};
  resetVehicle(vehicle,route,spawn);
  const flying=form==='plane';
  if(flying)placePlane(vehicle,route,{...spawn,...aloft});
  const trip=makeFastTravel({shape,swarm:formNumber('swarm'),body:f=>f===model.morph?.index('plane')?planeBody:null,place:p=>{
    spawn=p;const at=flying?arriveFlying(vehicle,route,p):(resetVehicle(vehicle,route,p),p);
    benchTracks.clearPath();follow=at.angle;cuts++;return at}});
  trip.go(spot(to),vehicle);
  for(let now=0,turned=false;now<time-1e-9;now+=1/120){
    if(turn&&!turned&&now>=turn[0]){trip.go(spot(turn[1]),vehicle);turned=true}
    if(finish!==null&&now>=finish)trip.finish();
    shape.step(1/120);trip.step(1/120);
  }
  vehicle.morphLeg={...trip.leg(shape.leg())};vehicle.swarm=trip.flight;
  if(flight&&vehicle.swarm)Object.assign(vehicle.swarm,flight);
  vehicle.morph=shape.weight(model.morph.index('sports'));vehicle.planeShare=flying?1:0;
  renderer.settings.weather=weather;
  const target=cameraTarget({vehicle,mode,follow,radius:5.8,spawn,route});
  travelView(target.eye,target.target,vehicle.swarm);
  if(view){
    const lift=relative?[vehicle.x,vehicle.y,vehicle.z]:[0,0,0];
    target.eye=view.eye.map((v,i)=>v+lift[i]);target.target=view.target.map((v,i)=>v+lift[i]);
  }
  const cam=cameraFrame(target.eye,target.target,target.fov,false);
  for(let i=0;i<frames;i++){renderer.draw(cam,vehicle,false,{seconds});await frameReady()}
  renderer.draw(cam,vehicle,false,{seconds});
  return {phase:trip.phase,active:trip.active,solid:trip.solid,cuts,x:vehicle.x,y:vehicle.y,z:vehicle.z,form:shape.form,goal:shape.goal,
    flying:!!vehicle.flying,airborne:!!vehicle.airborne,agl:vehicle.agl,angle:vehicle.angle,airspeed:vehicle.airspeed,
    leg:{a:vehicle.morphLeg.a,b:vehicle.morphLeg.b,t:vehicle.morphLeg.t},flight:trip.flight&&{...trip.flight,aim:[...trip.flight.aim],motion:[...trip.flight.motion]}};
}

// Flying by the clock (plane.js, plane-physics.js; page with ?morph). The car of form `form`
// stands at (x,y) heading `angle` with `speed` (m/s); with aloft ({agl, bank, path, speed,
// throttle, flaps}) the plane hangs in the air there instead. press: the times (s) at which
// key F is pressed; input: {gas,brake,hand,steer,power} or a list of phases {until, ...};
// time: the seconds flown. The canvas then shows the picture under the game's camera
// (mode: 0 chase, 1 orbit, 2 cockpit) or from view: {from,to} in metres right of, ahead of
// and above the plane's centre of gravity along its heading, or {eye,target} in the world
// (+fov, roll). state: fields of the vehicle to overwrite for the picture (propSpeed, ...).
// assist:false flies without the auto-level. Returns the state of the flight.
async function fly({x,y,angle=0,form='rally',speed=0,aloft=null,press=[],input={},time=0,weather='day',clock=12,
    mode=0,view=null,lights=true,frames=20,supercell,state=null,assist=true}={}){
  await ready;
  const planeAt=model.morph?.index('plane')??-1,sports=model.morph?.index('sports')??-1;
  if(planeAt<1)throw Error('fly() braucht ?morph');
  const shape=makeMorphState({form:formNumber(form),seconds:1.2}),control=makePlaneControl(shape,{sports});
  control.attach(planeAt);
  vehicle={headlights:lights,tracks:benchTracks};
  const spawn={x,y,angle};
  resetVehicle(vehicle,route,spawn);
  vehicle.vx=Math.sin(angle)*speed;vehicle.vy=Math.cos(angle)*speed;vehicle.speed=speed;
  if(supercell!==undefined)showSupercell(!!supercell);
  route.weather=weather;
  if(aloft){placePlane(vehicle,route,{x,y,angle,...aloft});vehicle.placed=true;vehicle.propSpeed=60+185*(aloft.throttle??.6)}
  benchTracks.clearPath();
  renderer.settings.weather=weather;
  const dust=makeWheelDust((x,y)=>groundTint(x,y,route));
  const phase=t=>Array.isArray(input)?input.find(p=>t<p.until)??input.at(-1):input;
  const events=[],keys=[...press];
  let follow=angle,liftOff=null,touchDown=null,ended=null,runStart=null,run=null,crashed=null,warned='';
  const warns=[];
  const frame=dt=>{
    vehicle.morphLeg=control.step(vehicle).shape.step(dt).leg();
    vehicle.morph=control.involved?control.sportsShare():shape.weight(sports);vehicle.planeShare=control.share();
    vehicle.spec=morphSpec(vehicle.morph);
  };
  frame(0);vehicle.placed=false;
  for(let i=0;i<Math.round(time*60);i++){
    const t=i/60;
    vehicle.autoLevel=assist;
    while(keys.length&&t>=keys[0]){keys.shift();events.push([t,control.toggle(vehicle,route)])}
    const was=vehicle.flying&&vehicle.airborne,flew=vehicle.flying;
    // (A phase may carry `down`: the input while the plane is on its wheels, for the roll-out.)
    for(let k=0;k<2;k++){const p=phase(t+k/120);stepVehicle(vehicle,p.down&&vehicle.flying&&!vehicle.airborne?p.down:p,route,1/120)}
    if((vehicle.warn??'')!==warned){warned=vehicle.warn??'';if(warned)warns.push([t,warned])}
    if(vehicle.crash>0)crashed??=[t,vehicle.crashWhy,Math.round(vehicle.cgx),Math.round(vehicle.cgy),Math.round(vehicle.agl*10)/10];
    if(flew&&!vehicle.flying&&vehicle.recovered)ended??=[t,vehicle.recovered];
    const now=vehicle.flying&&vehicle.airborne;
    if(vehicle.flying&&!now&&runStart===null&&vehicle.throttle>.5)runStart=[vehicle.cgx,vehicle.cgy];
    if(now&&!was&&liftOff===null){liftOff=[t,vehicle.airspeed*3.6];if(runStart)run=Math.hypot(vehicle.cgx-runStart[0],vehicle.cgy-runStart[1])}
    if(!now&&was&&vehicle.flying)touchDown=[t,{...vehicle.touchdown}];
    frame(1/60);
    if(vehicle.flying)dust.emitPlane(vehicle,1/60,renderer.settings.snowCover);else dust.emit(vehicle,1/60,renderer.settings.snowCover);
    dust.step(1/60);
    benchTracks.roll(vehicle,renderer.settings.snowCover);
    follow+=(vehicle.angle-follow)*(1-Math.exp(-5/60));
  }
  vehicle.dust=dust.pack();
  if(state)Object.assign(vehicle,state);
  const target=cameraTarget({vehicle,mode,follow,radius:5.8,spawn,route});
  if(view){
    const s=Math.sin(vehicle.angle),c=Math.cos(vehicle.angle),f=vehicle.frame,g=planeLines.cg,fl=vehicle.flying;
    const centre=fl?[vehicle.cgx,vehicle.cgy,vehicle.cgz]:[vehicle.x,vehicle.y,vehicle.z+1];
    const at=([r,a,u])=>[centre[0]+c*r+s*a,centre[1]-s*r+c*a,centre[2]+u];
    if(view.from){target.eye=at(view.from);target.target=at(view.to)}
    else{target.eye=view.eye;target.target=view.target}
    if(view.fov)target.fov=view.fov;
    target.roll=view.roll??0;
  }
  const cam=cameraFrame(target.eye,target.target,target.fov,false,target.roll);
  const seconds=clock+time;
  for(let i=0;i<frames;i++){renderer.draw(cam,vehicle,false,{seconds});await frameReady()}
  renderer.draw(cam,vehicle,false,{seconds});
  const leg=vehicle.morphLeg,v=vehicle,r=n=>Math.round(n*100)/100;
  return {x:r(v.x),y:r(v.y),z:r(v.z),angle:r(v.angle),flying:!!v.flying,airborne:!!v.airborne,agl:r(v.agl??0),airspeed:r((v.airspeed??0)*3.6),
    groundSpeed:r(v.groundSpeed*3.6),climb:r(v.climb??0),bank:r((v.bank??0)*180/Math.PI),attitude:r((v.attitude??0)*180/Math.PI),throttle:r(v.throttle??0),
    stall:r(v.stall??0),warn:v.warn,warns,crashed,dirt:r(v.dirt??0),liftOff,run,touchDown,ended,events,leg:{a:leg.a,b:leg.b,t:r(leg.t)},land:model.morph.forms[control.land].name,
    particles:v.dust?.count??0,submitted:renderer.meta.submitted,kinds:[...(renderer.meta.kinds??[])],eye:target.eye};
}

window.splatBench={
  fissure(seconds,segment){
    if(eruption.split<0)eruption.startFissure(segment);
    eruption.advance(seconds);
    return {segment:eruption.segment,front:eruption.front,split:eruption.split,lava:eruption.map.covered};
  },
  tsunami(seconds,x=698.9,y=220){
    if(!tsunami.active&&!tsunami.water){
      if(!tsunami.start())return null;
      while(!tsunami.water)tsunami.step(0);
    }
    tsunami.step(seconds);
    return {time:tsunami.time,level:tsunami.levelAt(x,y),bed:tsunami.height(x,y)};
  },
  filmStart,filmFrame,travel,sail,fly,
  // The forms of the player's car (?morph: rally, sports, swarm) or of the
  // test clouds (?morphdemo: sphere, cube, tree, swarm), in the order of their numbers.
  forms:()=>model.morph?.forms.map(f=>f.name)??[],
  // The blend the next look() shows: from form a to form b (numbers or names) at share t
  // (0 form a, 1 form b), with its own wave if given (the options of morphWave in
  // engine/morph.js, e.g. {centre:[0,0,.6],radius:2.6,stagger:.3}). morph() returns to ?morph=.
  //   ?morph:     morph('rally','swarm',.5), morph('sports','swarm',.3)   the car into its swarm and back
  //   ?morphdemo: morph('sphere','cube',.5), morph('cube','tree',.5)      unrelated clouds, paired automatically
  morph(a,b,t=0,wave=null){
    benchLeg=a==null?null:{a:formNumber(a),b:formNumber(b),t,wave:wave&&morphWave(wave)};
    return benchLeg&&{a:benchLeg.a,b:benchLeg.b,t};
  },
  // The same by the clock, as a game would run it: a chain of forms (the first is where it
  // starts) `time` seconds after its start, each blend taking `seconds`; `turn` ([time, form])
  // changes the goal mid-way. Returns the blend then shown.
  morphChain(chain,time,{seconds=1.2,turn=null,wave=null}={}){
    const forms=chain.map(formNumber),shape=makeMorphState({form:forms[0],seconds});
    shape.goTo(forms.at(-1),{via:forms.slice(1,-1),wave:wave&&morphWave(wave)});
    for(let now=0,turned=false;now<time-1e-9;now+=1/120){
      if(turn&&!turned&&now>=turn[0]){shape.goTo(formNumber(turn[1]));turned=true}
      shape.step(1/120);
    }
    const {a,b,t,wave:own}=shape.leg();
    benchLeg={a,b,t,wave:own};
    return {a,b,t,from:shape.from,to:shape.to,goal:shape.goal};
  },
  drive,
  aerial,
  ready,census,look,
  // The view of the last look() drawn again, as a PNG data URL.
  shot(){renderer.draw(lastLook.cam,vehicle,false,{seconds:lastLook.seconds});return canvas.toDataURL('image/png')},cars:()=>traffic.cars.map(c=>({x:c.x,y:c.y,z:c.z,angle:c.angle,type:c.type,goal:c.destination?[c.destination.x,c.destination.y]:null,arrivals:c.arrivals})),
  // Turns and steers the wheels of all traffic cars, to check them in a still picture.
  // How much snow lies on the land in the next pictures (0 to 1).
  snow:cover=>{renderer.settings.snowCover=cover},
  // Position of a photo or map place by its name (without '#'), for look().
  place:name=>{const p=places.get(name);return p&&{x:p.x,y:p.y,angle:p.angle,weather:p.weather??'day',supercell:!!p.supercell}},
  // Switches of the realism prototypes (render.js, settings.realism).
  realism:switches=>Object.assign(renderer.settings.realism,switches),
  // Cloud height as a share of the built height above the ground (1 = as built, 0 = on the ground).
  clouds:share=>{renderer.settings.cloudHeight=share??1},
  // The far view from the air (far-land.js): a share 0 to 1 holds it, null leaves it to the eye's height.
  farView:share=>{renderer.settings.farView=share??null},
  // Passes of the last frame and the splats each sun light map drew in its last refresh.
  frameInfo:()=>({passes:[...renderer.passNames],casters:[...renderer.meta.casters],kinds:renderer.meta.casterKinds,submitted:renderer.meta.submitted}),
  // The supercell with its tornado for the next pictures, off by default as in the game.
  supercell:on=>showSupercell(!!on),
  // Light shafts: true or 1 on (default), false or 0 off, 2 the shafts alone.
  godrays:on=>{renderer.settings.godrays=on===true?1:Number(on)||0},
  // Sun azimuth and elevation in degrees for the next pictures; no arguments restore the default sun.
  sun:(azimuth,elevation)=>{
    const s=renderer.settings;s.defaultSun??=[s.sunAzimuth,s.sunElevation];
    [s.sunAzimuth,s.sunElevation]=azimuth==null?s.defaultSun:[azimuth,elevation];
  },
  // How wet the roads are in the next pictures (0 to 1), or null to follow the weather.
  wet:value=>{renderer.settings.wetness=value},
  // Rain showers in the weather 'day' and at night (showers.js): off on this page until switched on.
  showers:on=>{renderer.settings.showers=!!on},
  // The showers at shader time `seconds`, each in the copy of the cloud field nearest to (x,y).
  showerCells:(seconds=0,x=0,y=0)=>showerCells(seconds,[x,y]),
  // When the next shower crosses (x,y) after shader time `from`: {enter,leave,middle} in seconds,
  // to hand to look(...,seconds): middle is in the rain, leave+30 on the wet road just behind it,
  // enter-60 with the shower close ahead (it comes with the wind, from the west-south-west).
  showerTime:(x,y,from=0)=>renderer.showers.passage(x,y,from),
  // Rain (0..1), wetness of the ground (0..1) and the shower's deck at a place and shader time.
  showerAt:(x,y,seconds=0)=>({rain:renderer.showers.rain(x,y,seconds),wetness:renderer.showers.wetness(x,y,seconds),deck:renderer.showers.deck(x,y,seconds)}),
  // The primitive of the next pictures (primitive.js): 'gauss' (default), 'box', 'hard', 'hybrid'
  // or 'allbox'; size is the shapes' size in half axes (null: the mode's own).
  primitive(name='gauss',size=null){
    if(!primitiveModes.includes(name))throw Error('Unbekanntes Primitiv '+name);
    renderer.settings.primitive=name;renderer.settings.boxSize=size;
    return {primitive:name,size};
  },
  // Fragment work and holes of the view the last look() left (engine/pipeline.js takeCensus):
  // fragments per pass (all: every fragment of a footprint, kept: those not discarded), their
  // sum per pixel, and how much of the picture is not covered by anything solid (the sky
  // shows): open counts pixels covered less than half, leak is the mean uncovered share.
  // keep stores the coverage under a name; against compares with a stored one: of the
  // pixels solid there (covered 99 %), how many are open here.
  fragments({keep=null,against=null,kind=null}={}){
    // kind: count only the batches of one splat kind (batchKind in render.js).
    const census=kind==null?{}:{only:b=>b.kind===kind};
    renderer.draw(lastLook.cam,vehicle,false,{seconds:lastLook.seconds,census});
    const r=census.result,pixels=r.width*r.height,solid=r.solid;
    let all=0,kept=0,open=0,leak=0;
    for(const p of Object.values(r.passes)){all+=p.all;kept+=p.kept}
    for(let i=0;i<pixels;i++){if(solid[i]<.5)open++;leak+=1-solid[i]}
    const out={passes:r.passes,all,kept,perPixel:all/pixels,keptPerPixel:kept/pixels,open:open/pixels,leak:leak/pixels,submitted:renderer.meta.submitted};
    if(keep)solidMaps.set(keep,solid);
    const base=against&&solidMaps.get(against);
    if(base){
      let was=0,holes=0,thin=0;
      for(let i=0;i<pixels;i++)if(base[i]>=.99){was++;if(solid[i]<.5)holes++;thin+=1-solid[i]}
      out.against={solidThere:was/pixels,openHere:was?holes/was:0,leakHere:was?thin/was:0};
    }
    return out;
  },
  // The demonstration of the box primitive (box-demo.js, with ?boxdemo): where it stands and its splat counts.
  boxDemo:()=>({...boxDemoPlace,at:null,counts:{...demoCounts}}),
  // Quality setting: 'hoch' (the bench's default; the game starts at 'mittel'), 'mittel' or 'niedrig' (render.js, qualityLevels).
  quality:level=>{renderer.settings.quality=level},
  // Switches of the content detail (realism-detail.js, settings.content): backlight, variety.
  content:switches=>Object.assign(renderer.settings.content,switches),
  // Wipes the tracks at once, without the healing wave.
  clearTracks:()=>{healWave.finish();benchTracks.clearAll()},
  // The game's "Reset Environment" button: starts the healing wave at (x,y) (heal.js).
  // It stands still at its start until healAt(seconds) sets its clock: the next
  // pictures show the world that many seconds into the wave. Past `duration` the wave
  // is over and the old damage is gone from the maps. Tracks, craters and the storm's
  // trail made after heal() are new damage and stay. The storm's clock is not touched.
  heal(x,y){healWave.start(x,y);return {duration:healWave.duration}},
  healAt(seconds){const running=healWave.set(seconds);return {running,time:healWave.time,radius:healWave.radius}},
  // The start of a game (assemble.js): the world builds itself around (x,y), where the car
  // stands. The next pictures show it `seconds` into the wave; past its duration, or
  // without seconds, the wave is over and the world is as ever. Returns the state then.
  assemble(x,y,seconds=null){
    if(seconds===null)assembly.finish();else{assembly.start(x,y);assembly.set(seconds)}
    return {running:assembly.active,time:assembly.time,radius:assembly.radius,sky:assembly.sky,duration:assembly.duration};
  },
  // What the maps hold: tiles of tracks (new, and old ones still healing), craters, cells of the storm's trail.
  damage:()=>({tiles:benchTracks.tiles.size,oldTiles:benchTracks.old.size,impacts:route.impacts.impacts.length,
    stormCells:route.impacts.stormCells,healing:route.impacts.healing}),
  // Drops a meteor at (x,y) at shader time 0; it strikes at 1.3 s. The fireball,
  // dust and flash `after` seconds from the drop are shown by the next look(),
  // which should then be given seconds=after. Craters stay until clearImpacts().
  meteor(x,y,{r,after=0,from=[0,1]}={}){
    // Earlier bench craters count as old and are settled: only this one strikes now.
    const map=route.impacts;
    map.time=0;for(const old of map.impacts)old.t=-1e9;map.settle(0);
    const dust=makeWheelDust((x,y)=>groundTint(x,y,route)),meteors=makeMeteors(route,dust);
    const done=meteors.dropAt(x,y,0,from[0],from[1],r);
    if(done!==true)return done;
    for(let t=0;t<after;t+=1/60){meteors.step(1/60,t);dust.step(1/60)}
    meteorFlash=route.impacts.flash;route.impacts.flash=null;
    meteorDust=dust.pack();
    return {impact:route.impacts.impacts.at(-1),height:route.impacts.height(x,y,after),particles:meteorDust.count};
  },
  clearImpacts:()=>{healWave.finish();route.impacts.clear();route.impacts.flash=null;stormDamage.reset()},
  // Wildfire (fire.js, fire-world.js). fire(x,y) sets the vegetation within `radius` of a
  // place alight (the nearest fuel within 60 m if there is none) and runs the fire on for
  // `advance` seconds of its clock, as fast as it computes; weather and wind as fireAdvance.
  // Returns what caught and fireStats().
  fire(x,y,{radius=3.2,pace=1.5,advance=0,weather='day',wind,sunElevation,snowCover}={}){
    const air=fire.air.update(0,{...fireWeather(weather),...(wind!==undefined?{wind}:{}),...(sunElevation!==undefined?{sunElevation}:{}),...(snowCover!==undefined?{snowCover}:{})});
    const spot=fire.fuelNear(x,y,60);
    const cells=spot&&air.snow<.25?fire.ignite(spot.x,spot.y,radius,air,pace):0;
    if(advance>0)fire.advance(advance,air);
    return {spot,cells,...splatBench.fireStats()};
  },
  // Fast forward: runs the fire on by `seconds` of its clock without a budget per frame.
  // weather: 'day', 'storm' (it rains: the fire dies down), 'night', 'snow'; wind: [x,y] in m/s
  // in place of the weather's own (null: the weather's again); it stays for later calls and pictures.
  fireAdvance(seconds,{weather='day',wind,sunElevation,snowCover,step=.25}={}){
    if(wind!==undefined)fireGame.wind=wind;
    if(sunElevation!==undefined)fireGame.sunElevation=sunElevation;
    const game=fireWeather(weather);
    if(snowCover!==undefined)game.snowCover=snowCover;
    // The weather's clock runs with the fire's, so a shower or a storm wets the ground as it would.
    let handled=0;
    for(let t=0;t<seconds;t+=5){const dt=Math.min(5,seconds-t);handled+=fire.advance(dt,fire.air.update(dt,game),step)}
    return {handled,...splatBench.fireStats()};
  },
  // One frame of the game's fire (spread within its budget, light, pool) of dt seconds, seen
  // from the eye of the last look(); for sequences, with fireSettle(null).
  fireFrame(dt=1/30,weather='day',seconds=12,budget=600){
    fire.frame(dt,{...fireWeather(weather,seconds),eye:fireEye},budget);
    return splatBench.fireStats();
  },
  // The volcano (eruption.js). erupt() sets it off; with `advance` seconds the eruption and
  // its flows run on at once (as lavaAdvance). Returns lavaStats().
  erupt({advance=0}={}){const started=eruption.start();if(advance>0)eruption.advance(advance);return {started,...splatBench.lavaStats()}},
  // Runs the eruption and the flows on by `seconds` of the lava clock, as fast as it computes.
  poolSettle(seconds){poolSettle=seconds;return poolSettle},
  lavaAdvance(seconds){eruption.advance(seconds);return splatBench.lavaStats()},
  // One frame of the game's eruption of dt seconds (budget as in the game), for sequences.
  lavaFrame(dt=1/30,seconds=12){eruption.frame(dt,{eye:fireEye,seconds,night:false,wind:fireGame.wind??[3,1.5]});return splatBench.lavaStats()},
  // Wipes the lava at once, without the healing wave.
  clearLava:()=>{healWave.finish();eruption.clear()},
  // What the lava map holds: cells covered and molten, the eruption's state, buildings down.
  lavaStats:()=>({covered:eruption.map.covered,flowing:eruption.map.flowing,clock:eruption.map.clock,erupting:eruption.erupting,time:eruption.time,
    count:eruption.count,longest:Math.round(eruption.longest),down:eruption.buildings.filter(b=>b.down).length,buildings:eruption.buildings.length,
    status:eruption.status(),rect:[...eruption.map.rect]}),
  // The lava at a place: molten and solid thickness [m], heat 0..1, speed [m/s].
  lavaAt:(x,y)=>({...eruption.stateAt(x,y,{}),height:eruption.height(x,y)}),
  // Seconds the pool of flames and smoke runs before each picture (null: left as it is).
  fireSettle(seconds=24){fireSettle=seconds},
  // The wind of the bench's own for fire and smoke ([x,y] m/s; null: the weather's).
  fireWind(wind=null){fireGame.wind=wind},
  // Burnt and burning ground [m²], cells, the fire's clock, where it is running to, memory.
  fireStats:()=>({...fire.area(),cells:fire.burntCells,burningCells:fire.burning,waiting:fire.waiting,embers:fire.embers,clock:fire.clock,
    status:fire.status(),drift:[...fire.drift],bytesGPU:fire.bytesGPU,bytesCPU:fire.bytesCPU,pool:fire.pool.alive}),
  // The fire map at a place: fuel, burning, burnt 0..1, severity, age, flame, ember.
  fireAt:(x,y)=>fire.stateAt(x,y),
  // The coarse map at a place as the shader reads it: [light, burnt share, smoke near the ground], each 0..1.
  fireGlow:(x,y)=>[0,1,2].map(channel=>fire.glowAt(x,y,channel)),
  // A place for a camera near (x,y) that looks at (tx,ty): no trunk or rock within `free`
  // metres of it and none within `aside` metres of the first `ahead` metres of its sight line
  // (so that it stands neither in a crown nor behind a branch). The nearest such place, or null.
  // The trunks of the trees within `reach` metres of (x,y), nearest first: [{x,y,high}] (high: the
  // tree's height in metres). The forests' trees (world.js) and the wild ones (wilds.js).
  trunksNear(x,y,reach=40){
    const found=[];
    for(const list of route.obstacles?.values()??[])for(const o of list)if(Math.hypot(o.x-x,o.y-y)<reach)found.push({x:o.x,y:o.y,high:o.r/.034});
    route.wilds?.obstaclesNear(x,y,reach,o=>{if(o.name&&!/^(boulder|outcrop|menhir|termite|fallen|snag|saguaro)/.test(o.name)&&Math.hypot(o.x-x,o.y-y)<reach)found.push({x:o.x,y:o.y,high:o.size})});
    return found.sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y));
  },
  clearEye(x,y,tx,ty,{free=6.5,aside=4.5,ahead=18,reach=40}={}){
    const feet=[],add=o=>feet.push(o);
    route.wilds?.obstaclesNear(x,y,reach+ahead+8,add);
    for(const list of route.obstacles?.values()??[])for(const o of list)if(Math.hypot(o.x-x,o.y-y)<reach+ahead+8)add(o);
    for(let ring=0;ring<=reach;ring+=2)for(let k=0;k<Math.max(1,Math.round(ring*1.6));k++){
      const a=k/Math.max(1,Math.round(ring*1.6))*2*Math.PI,ex=x+ring*Math.cos(a),ey=y+ring*Math.sin(a);
      const l=Math.hypot(tx-ex,ty-ey)||1,ux=(tx-ex)/l,uy=(ty-ey)/l;
      let ok=true;
      for(const o of feet){
        const dx=o.x-ex,dy=o.y-ey,along=dx*ux+dy*uy,off=Math.abs(dx*uy-dy*ux);
        if(Math.hypot(dx,dy)<free+o.r||(along>0&&along<ahead&&off<aside+o.r)){ok=false;break}
      }
      if(ok)return [ex,ey,feet.length];
    }
    return null;
  },
  // The nearest fuel to a place within `reach` metres, or null.
  fuelNear:(x,y,reach=60)=>fire.fuelNear(x,y,reach),
  // The game's Fire button for a car at (x,y) facing `angle`.
  fireButton:(x,y,angle)=>fire.lightAhead({x,y,angle}),
  // A meteor's hot crater rim sets its surroundings alight (as the game does after an impact).
  fireBlast:(x,y,r)=>fire.blast(x,y,r),
  // Lightning strikes a place.
  fireStrike:(x,y)=>fire.strike(x,y),
  clearFire:()=>{healWave.finish();fire.clear();fire.pool.clear();fire.air.soaked=0},
  // How wet the last thunderstorm has left the land, 0..1 (it dries by itself; here it can be set).
  fireSoaked(v){if(v!==undefined)fire.air.soaked=v;return fire.air.soaked},
  // The storm's clock for the next pictures (storm-track.js): where the tornado is then and,
  // with damage (default), the trail it has laid up to then. Returns its place and the
  // place to watch it from.
  storm(t,{damage=true}={}){
    renderer.settings.stormTime=t;
    const p=route.storm.at(t);
    if(route.supercell)route.stormFoot=p;
    const cells=damage?stormDamage.advance(t):0;
    return {...p,cells,view:stormView(route,route.storm,t),written:stormDamage.written};
  },
  // The storm's damage at a place: wind 0..1, direction, scour, and whether a building there collapsed.
  stormState:(x,y)=>({...route.impacts.gustAt(x,y),collapsed:route.impacts.collapsed(x,y)}),
  stormPoints:(t0,t1,step=20)=>route.storm.points(t0,t1,step),
  impactHeight:(x,y,at=1e3)=>route.impacts.height(x,y,at),
  // Blast and collapse at a place, and the buildings (rain shelters) near it.
  impactState:(x,y)=>({blast:route.impacts.blastAt(x,y),collapsed:route.impacts.collapsed(x,y),
    buildings:route.rainShelters.filter(b=>Math.hypot((b[0]+b[2])/2-x,(b[1]+b[3])/2-y)<60)}),
  surface:(x,y)=>route.surface(x,y),
  // Inland waters (waters.js): the water level at a place (null on dry land) and what was built.
  waterLevel:(x,y)=>route.inlandWater?.(x,y,route.surface(x,y))?.level??null,
  waterStats:()=>route.waterStats,
  wheels:(steer,rolled)=>traffic.cars.forEach(c=>{c.steer=steer;c.rolled=rolled}),
  info:()=>({version:programVersion,renderer:gpuName(),floating:renderer.floating,timer:renderer.timer,
    width:canvas.width,height:canvas.height}),
  stations:()=>stations.map(s=>({...s})),
  render,sweep
};
