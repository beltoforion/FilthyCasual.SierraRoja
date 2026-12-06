import {inValley,tunnelView,valleyView,tunnelPanorama} from './yosemite.js';
import {startThunder} from './weather.js';
import {setupScreenshots} from './screenshot.js';
import {programVersion} from './version.js';
import {places,inTown,shoreline} from './regions.js';
import {createTraffic,makeTrafficCar} from './traffic.js';
import {setupAtlas} from './atlas.js';
import {makeRenderer} from './render.js';
import {makeCourse,makeLandscape,makeSky,woods} from './world.js';
import {makeRallyCar} from './rally.js';
import {forestHabitat} from './understory.js';
import {resetVehicle,stepVehicle} from './physics.js';
import {attachCameraLook} from './camera-look.js';

const el=id=>document.getElementById(id);
el('program-version').textContent='v'+programVersion;
const canvas=el('scene'), dialog=el('guide'), notice=el('notice');
const shots=setupScreenshots(canvas);
const thunder=startThunder();
const mouseLook=attachCameraLook(canvas);
const pressed=new Set();
const route=makeCourse(),vehicle={headlights:true};
const traffic=createTraffic(route);
route.traffic=traffic.cars;
const locations=[...places,tunnelView].map(p=>({...p}));
const forest=route.at(1150);
Object.assign(locations[3],{x:forest.x+1.75*forest.nx,y:forest.y+1.75*forest.ny,angle:Math.atan2(-forest.ny,forest.nx)});
const photoLocations=new Map([
  ['#gewitter',{...locations[1],weather:'storm'}],
  ['#kuestenpalmen',{x:682.6,y:-647.4,angle:48.25*Math.PI/180}],
  ['#leuchtturm-nacht',{x:539,y:-80.7,angle:71.85*Math.PI/180,weather:'night'}],
  ['#leuchtturm',{x:575.3,y:-38.4,angle:76.45*Math.PI/180}],
  ['#maisfeld',{x:298,y:4.6,angle:286.45*Math.PI/180}],
  ['#desierto-duenen',{x:407.7,y:-285.1,angle:203.15*Math.PI/180}],
  ['#desierto-mesatal',{x:90.3,y:13.5,angle:291.85*Math.PI/180}],
  ['#desierto-waldsaum',{x:305.6,y:129.7,angle:281.65*Math.PI/180}],
  ['#puerto-sol-fernlicht',{x:520.8,y:-19.4,angle:346.85*Math.PI/180,weather:'night'}],
  ['#puerto-sol-lichtprobe',{x:515.2,y:-2.7,angle:227.05*Math.PI/180,weather:'night'}],
  ['#puerto-sol-nacht',{x:423.2,y:-93.1,angle:75.55*Math.PI/180,weather:'night'}],
  ['#puerto-sol-baumdetails',{x:312,y:121.4,angle:313.05*Math.PI/180}],
  ['#puerto-sol-nord',{x:359.9,y:117.9,angle:-89.25*Math.PI/180}],
  ['#puerto-sol-asphalt',{x:417.8,y:-70.8,angle:360.05*Math.PI/180}],
  ['#puerto-sol-markt',{x:498.1,y:-113.3,angle:281.55*Math.PI/180}],
  ['#tunnel-view',tunnelView],['#yosemite-panorama',valleyView],
  ['#tunnel-panorama',tunnelPanorama],
  ['#tunnel-fahrbahn',{x:-1367.4,y:-1003.8,angle:107.25*Math.PI/180}],
  ['#tunnel-gegenfahrt',{x:-1390.9,y:-995.5,angle:281.95*Math.PI/180}],
  ['#wawona-westportal',{x:-1430.6,y:-988.6,angle:259.75*Math.PI/180}],
  ['#wawona-nachtfahrt',{x:-1533,y:-893.7,angle:365.25*Math.PI/180,weather:'night'}],
  ['#wawona-strassenbelag',{x:-1495,y:-1000.5,angle:367.95*Math.PI/180}],
  ['#wawona-waldhang',{x:-1563.3,y:-1024.8,angle:72.25*Math.PI/180}],
  ['#wawona-vorland',{x:-1492.2,y:-728.0,angle:162.85*Math.PI/180}],
  ['#wawona-einfahrt',{x:-1483.7,y:-969.7,angle:109.25*Math.PI/180}],
  ['#wawona-strassenende',{x:-1326.4,y:-1030.0,angle:116.35*Math.PI/180}],
  ['#wawona-ostportal',{x:-1335.4,y:-1025.6,angle:329.85*Math.PI/180}],
  ['#waldkurve',{x:154.9,y:541.6,angle:23.05*Math.PI/180}],
  ['#waldkreuzung',{x:160.7,y:927.1,angle:177.35*Math.PI/180}],
  ['#kiefernhang',{x:218.6,y:665.7,angle:145.25*Math.PI/180}],
  ['#baumstaemme',{x:59.1,y:254.2,angle:198.45*Math.PI/180}],
  ['#wuestenanstieg',{x:-84.5,y:-670.8,angle:286.85*Math.PI/180}],
  ['#wuestenboeschung',{x:-349.1,y:-576.5,angle:333.35*Math.PI/180}],
  ['#sandsteinbogen',{x:309.3,y:-660.9,angle:178.15*Math.PI/180}],
  ['#baumfarbe',{x:-3.6,y:37.8,angle:16.05*Math.PI/180}],
  ['#felsbogen-defekt',{x:133.5,y:25.7,angle:334.55*Math.PI/180}],
  ['#felsnah',{x:78.6,y:31.1,angle:31.55*Math.PI/180}],
  ['#felsstrasse',{x:9.8,y:-102.5,angle:338.75*Math.PI/180}],
  ['#wuestental',{x:61.7,y:-222.8,angle:222.75*Math.PI/180}],
  ['#desierto-anfahrt',{x:100.7,y:1.1,angle:90.45*Math.PI/180}]
]);
let spawn=photoLocations.get(window.location?.hash)??locations[0];
let weatherMode=spawn.weather??'day';
const weatherButtons=document.querySelectorAll('button[data-weather]');
function selectWeather(value){
  weatherMode=value;
  for(const button of weatherButtons)button.setAttribute('aria-pressed',String(button.dataset.weather===value));
}
for(const button of weatherButtons)button.onclick=()=>selectWeather(button.dataset.weather);
selectWeather(weatherMode);
resetVehicle(vehicle,route,spawn);
const numbers=new Intl.NumberFormat('en-US');
let mode=spawn.mode??0,radius=5.8,follow=spawn.angle,noticeTimer;
const modes=['Chase','Orbit','Hood'];
el('camera-label').textContent=modes[mode];
const controls=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'];
const down=(...keys)=>keys.some(key=>pressed.has(key));
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const km=m=>(m/1000).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' km';
function tell(msg){
  notice.textContent=msg;clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>{notice.textContent=''},1700);
}
function changeCamera(){
  mouseLook.reset();
  mode=(mode+1)%modes.length;
  el('camera-label').textContent=modes[mode];
}
function reset(){
  mouseLook.reset();
  resetVehicle(vehicle,route,spawn);
  follow=spawn.angle;pressed.clear();tell('Vehicle reset');
}
window.addEventListener('hashchange',()=>{
  const place=photoLocations.get(window.location.hash);
  if(!place)return;
  if(place.weather)selectWeather(place.weather);
  spawn=place;mode=place.mode??mode;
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
el('camera').onclick=changeCamera;el('reset').onclick=reset;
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
  if(e.target?.matches?.('#debug input, #shot-result input'))return;
  if(controls.includes(e.code)){
    if(e.code==='Space'&&document.activeElement?.tagName==='BUTTON')return;
    e.preventDefault();canvas.focus({preventScroll:true});pressed.add(e.code);
  }
  if(!e.repeat&&e.code==='KeyC')changeCamera();
  if(!e.repeat&&e.code==='KeyL')toggleLights();
  if(!e.repeat&&e.code==='KeyR')reset();
});
window.addEventListener('keyup',e=>pressed.delete(e.code));
window.addEventListener('blur',()=>pressed.clear());
document.addEventListener('visibilitychange',()=>pressed.clear());
for(const button of document.querySelectorAll('.touch button')){
  button.onpointerdown=e=>{e.preventDefault();button.setPointerCapture(e.pointerId);pressed.add(button.dataset.key)};
  button.onlostpointercapture=()=>pressed.delete(button.dataset.key);
}
canvas.addEventListener('wheel',e=>{if(mode===1){e.preventDefault();radius=clamp(radius*Math.exp(e.deltaY*.001),3.7,13)}},{passive:false});

const atlas=el('world-atlas');
function toggleAtlas(){
  pressed.clear();mouseLook.reset();
  if(atlas.open)atlas.close();else atlas.showModal();
}
el('open-atlas').onclick=toggleAtlas;el('map').onclick=toggleAtlas;el('close-atlas').onclick=()=>atlas.close();
atlas.addEventListener('close',()=>canvas.focus({preventScroll:true}));
const map=setupAtlas(route,locations,p=>{
  const distance=vehicle.distance;
  mouseLook.reset();
  if(p.mode!==undefined){mode=p.mode;el('camera-label').textContent=modes[mode]}
  spawn=p;resetVehicle(vehicle,route,p);
  vehicle.distance=distance;follow=p.angle;pressed.clear();atlas.close();tell(p.name);
});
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
  const azimuth=el('sun-azimuth'),altitude=el('sun-elevation');
  azimuth.value=azimuth.defaultValue=settings.sunAzimuth.toFixed(1);
  altitude.value=altitude.defaultValue=settings.sunElevation.toFixed(1);
  function apply(){
    settings.opacity=1-opacity.valueAsNumber/100;settings.size=size.valueAsNumber/100;
    settings.sunAzimuth=azimuth.valueAsNumber;settings.sunElevation=altitude.valueAsNumber;
    el('transparency-value').value=opacity.value+'%';el('size-value').value=size.value+'%';
    el('sun-azimuth-value').value=pos(settings.sunAzimuth)+'°';el('sun-elevation-value').value=pos(settings.sunElevation)+'°';
  }
  const controls=[opacity,size,azimuth,altitude];
  for(const control of controls)control.oninput=apply;
  el('reset-render').onclick=()=>{for(const control of controls)control.value=control.defaultValue;apply()};
  apply();
}
function camera(now){
  const v=vehicle;
  let eye,target,fov=.86;
  if(mode===1){
    const a=.87+v.angle,r=Math.cos(.26)*radius;
    eye=[v.x+Math.sin(a)*r,v.y-Math.cos(a)*r,.78+Math.sin(.26)*radius];
    target=[v.x,v.y,.83];
  }else if(mode===2){
    const s=Math.sin(v.angle),c=Math.cos(v.angle);
    const frame=spawn.framedView?clamp(1-Math.hypot(v.x-spawn.x,v.y-spawn.y)/10,0,1):0;
    const eyeHeight=1.43+.57*frame,lookHeight=1.09+frame*(2+19.12*Math.tan(6*Math.PI/180)-1.09);
    eye=[v.x+s*.88,v.y+c*.88,eyeHeight];target=[v.x+s*20,v.y+c*20,lookHeight];
    fov=1.04+(47*Math.PI/180-1.04)*frame;
  }else{
    const c=Math.cos(follow),s=Math.sin(follow),motion=Math.min(Math.abs(v.speed)/12,1);
    const side=2.95*(1-.82*motion),back=5.65+motion*1.35;
    eye=[v.x+c*side-s*back,v.y-s*side-c*back,2.0+motion*.84];
    target=[v.x+s*1.25,v.y+c*1.25,1.10+motion*.08];
  }
  eye[2]+=v.z;
  target[2]+=v.z;
  if(mode!==1){
    const along=(x,y)=>(x-v.x)*Math.sin(v.angle)+(y-v.y)*Math.cos(v.angle);
    eye[2]+=along(eye[0],eye[1])*Math.tan(v.pitch);
    target[2]+=along(target[0],target[1])*Math.tan(v.pitch);
  }
  eye[2]=Math.max(eye[2],route.surface(eye[0],eye[1])+.25);
  if(mouseLook.apply(eye,target,mode===2,now)&&mode!==2)eye[2]=Math.max(eye[2],route.surface(eye[0],eye[1])+.25);
  if(canvas.clientWidth<canvas.clientHeight)fov+=.28;
  const dir=target.map((n,i)=>n-eye[i]),len=Math.hypot(...dir),forward=dir.map(n=>n/len);
  const horiz=Math.hypot(forward[0],forward[1]);
  const right=[forward[1]/horiz,-forward[0]/horiz,0];
  const up=[-forward[0]*forward[2]/horiz,-forward[1]*forward[2]/horiz,horiz];
  return {eye,forward,right,up,fov};
}
const revs=Array.from({length:22},()=>el('revbar').appendChild(document.createElement('i')));
const degrees=r=>r*180/Math.PI;
const pos=n=>n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1,useGrouping:false});
function locationText(cam){
  const [dx,dy,dz]=cam.forward;
  const yaw=(degrees(Math.atan2(dx,dy))+360)%360,pitch=degrees(Math.asin(clamp(dz,-1,1)));
  const compass=['N','NE','E','SE','S','SW','W','NW'][Math.round(yaw/45)%8];
  return ['X '+pos(vehicle.x)+' · Y '+pos(vehicle.y)+' · Z '+pos(vehicle.z)+' m',
    'Heading '+pos(yaw)+'° '+compass+' · Pitch '+pos(pitch)+'°'];
}
function telemetry(){
  const speed=Math.round(vehicle.groundSpeed*3.6),gear=speed<1?'N':vehicle.speed<0?'R':vehicle.gear;
  el('speed').textContent=String(speed).padStart(3,'0');el('gear').textContent=gear;
  el('distance').textContent=km(vehicle.distance);
  const n=speed>0?Math.round(vehicle.rpm/6550*22):3;
  revs.forEach((v,i)=>v.classList.toggle('on',i<n));
  const [x,y]=map(vehicle.x,vehicle.y);
  for(const id of ['map-dot','map-halo','atlas-dot']){el(id).setAttribute('cx',x);el(id).setAttribute('cy',y)}
}
async function start(){
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const renderer=makeRenderer(canvas,makeSky(),makeLandscape(route),makeRallyCar(),traffic,makeTrafficCar(),route);
  bindRenderControls(renderer.settings);shots.ready();
  el('splats').textContent=numbers.format(renderer.modelCount);
  let prev=performance.now(),frames=0,since=prev,uiTime=0,accumulator=0,frameMs=16.7;
  notice.textContent='';el('render-state').textContent='LIVE';
  const loop=now=>{
    const dt=Math.min(.10,(now-prev)/1000);prev=now;
    if(!dialog.open&&!atlas.open){
      const input={gas:down('KeyW','ArrowUp'),brake:down('KeyS','ArrowDown'),hand:down('Space'),
        steer:Number(down('KeyD','ArrowRight'))-Number(down('KeyA','ArrowLeft'))};
      traffic.step(dt,vehicle);
      accumulator+=dt;
      while(accumulator>=1/120){stepVehicle(vehicle,input,route,1/120);accumulator-=1/120}
      if(vehicle.recovered){tell('Vehicle recovered to shore');vehicle.recovered=false}
      follow+=(vehicle.angle-follow)*(1-Math.exp(-5*dt));
    }
    const cam=camera(now);
    renderer.settings.weather=weatherMode;
    thunder(now*.001,cam.eye[0],cam.eye[1],weatherMode==='storm');
    renderer.draw(cam,vehicle,!el('debug').hidden);frames++;
    if(now-uiTime>70||shots.pending){
      const [coords,look]=locationText(cam);
      el('coordinates').textContent=coords;el('view-angle').textContent=look;
      if(shots.pending)shots.capture([el('biome').textContent+'   '+modes[mode]+'   '+coords,
        look+'   Camera XYZ '+cam.eye.map(pos).join(' / ')+' m   Field of view '+pos(degrees(cam.fov))+'°',
        'Transparency '+el('transparency').value+'%   Splat size '+el('splat-size').value+'%   FPS '+el('fps').textContent]);
    }
    if(now-uiTime>70){telemetry();el('biome').textContent=inValley(vehicle.x,vehicle.y)?'Tunnel View · Yosemite':inTown(vehicle.x,vehicle.y)?'Puerto Sol · City':shoreline(vehicle.y)-vehicle.x<98?'Costa Clara · Coast':forestHabitat(vehicle.x,vehicle.y,woods(vehicle.x,vehicle.y))>.45?'Pine forest':vehicle.x>135&&vehicle.x<299&&Math.abs(vehicle.y)<290?'Farmland':'Desierto Rojo · Desert';uiTime=now}
    if(now-since>800){el('splats').textContent=numbers.format(renderer.meta.total);frameMs=(now-since)/frames;if(!el('debug').hidden)updateMetrics(renderer.meta,frameMs);el('fps').textContent=Math.round(1000*frames/(now-since));frames=0;since=now}
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
start().catch(e=>{notice.textContent=e.message;el('render-state').textContent='ERROR';console.error(e)});
