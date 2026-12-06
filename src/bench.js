// Reproducible renders for the benchmark: fixed places, cameras, weather and
// shader time, no simulation. Driven by tools/bench/run.mjs through window.splatBench.
import {programVersion} from './version.js';
import {makeCourse,makeLandscape,makeSky} from './world.js';
import {makeRallyCar} from './rally.js';
import {createTraffic,makeTrafficCar} from './traffic.js';
import {resetVehicle} from './physics.js';
import {makeRenderer} from './render.js';
import {makeLocations} from './locations.js';
import {cameraTarget,cameraFrame} from './camera.js';

const params=new URLSearchParams(location.search);
const canvas=document.getElementById('scene');
const route=makeCourse();
const traffic=createTraffic(route);
route.traffic=traffic.cars;
const {locations,photoLocations}=makeLocations(route);
const slug=name=>name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-');
const places=new Map([...photoLocations.entries()].map(([hash,place])=>[hash.slice(1),place]));
for(const place of locations)places.set('karte-'+slug(place.name),place);

function station(place,mode,weather,seconds){
  return {id:`${place}-${mode}-${weather}-${seconds}`,place,mode,weather,seconds};
}
const list=[];
for(const [name,place] of places)for(const seconds of [0,40])list.push(station(name,0,place.weather??'day',seconds));
for(const name of ['puerto-sol-nord','tunnel-view','leuchtturm'])
  for(const mode of [1,2])list.push(station(name,mode,places.get(name).weather??'day',0));
for(const name of ['puerto-sol-nacht','leuchtturm-nacht','wawona-nachtfahrt'])
  for(const seconds of [13])list.push(station(name,0,'night',seconds));
for(const name of ['gewitter','waldkurve'])
  for(const seconds of [0,5.85])list.push(station(name,0,'storm',seconds));
const stations=[...new Map(list.map(s=>[s.id,s])).values()];

const frameReady=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve()));
let renderer,vehicle;
function view(s){
  const spawn=places.get(s.place);
  if(!spawn)throw Error('Unbekannter Standort '+s.place);
  vehicle={headlights:true};
  resetVehicle(vehicle,route,spawn);
  renderer.settings.weather=s.weather;
  const target=cameraTarget({vehicle,mode:s.mode,follow:spawn.angle,radius:5.8,spawn,route});
  return cameraFrame(target.eye,target.target,target.fov,false);
}
function draw(cam,s,profile=false){renderer.draw(cam,vehicle,false,{seconds:s.seconds,profile})}
async function profiled(cam,s){
  draw(cam,s,true);
  for(;;){
    const result=renderer.readProfile();
    if(result)return result.available?result.passMs:null;
    await frameReady();
  }
}
const median=values=>{
  const sorted=[...values].sort((a,b)=>a-b),mid=sorted.length>>1;
  return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
};

async function render(s,{warmup=4,samples=7}={}){
  const cam=view(s);
  for(let i=0;i<warmup;i++){draw(cam,s);await frameReady()}
  const runs=[];
  for(let i=0;i<samples;i++){
    const passMs=await profiled(cam,s);
    if(!passMs)break;
    runs.push(passMs);
  }
  let passMs=null,gpuMs=null;
  if(runs.length){
    passMs={};
    for(const name of Object.keys(runs[0]))passMs[name]=median(runs.map(r=>r[name]??0));
    gpuMs=median(runs.map(r=>Object.values(r).reduce((a,b)=>a+b,0)));
  }
  draw(cam,s);
  const png=canvas.toDataURL('image/png');
  return {id:s.id,passMs,gpuMs,cpuMs:renderer.meta.cpuMs,submitted:renderer.meta.submitted,png};
}

function gpuName(){
  const gl=document.createElement('canvas').getContext('webgl2');
  const debug=gl?.getExtension('WEBGL_debug_renderer_info');
  return debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'unbekannt';
}

const ready=(async()=>{
  await frameReady();
  renderer=makeRenderer(canvas,makeSky(),makeLandscape(route),makeRallyCar(),traffic,makeTrafficCar(),route,
    {forceFallback:params.get('fallback')==='1',noTimer:params.get('notimer')==='1'});
  draw(view(stations[0]),stations[0]);
})();

window.splatBench={
  ready,
  info:()=>({version:programVersion,renderer:gpuName(),floating:renderer.floating,timer:renderer.timer,
    width:canvas.width,height:canvas.height}),
  stations:()=>stations.map(s=>({...s})),
  render
};
