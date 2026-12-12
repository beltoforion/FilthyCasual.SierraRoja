// The free camera (src/free-camera.js): moving, turning, speed, the world's bounds and the
// clearance over land and water; and how the game wires it up (main.js).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeFreeCamera,freeSpec,worldFloor} from '../src/free-camera.js';
import {makeCourse} from '../src/world.js';
import {shoreline} from '../src/regions.js';
import {waterLevel} from '../src/boat-physics.js';

const near=(a,b,eps,what)=>assert.ok(Math.abs(a-b)<=eps,`${what}: ${a} ≠ ${b}`);
const run=(free,input,seconds,dt=1/60)=>{for(let t=0;t<seconds-1e-9;t+=dt)free.step(dt,input);return free};
const hill={floor:(x,y)=>x>500?(x-500)*.5:0};

{ // Entering at a camera pose: the same eye, the same direction.
  const free=makeFreeCamera(hill);
  assert.equal(free.active,false);
  const forward=[.6,.6,-.3];
  free.enter([10,20,30],forward);
  assert.equal(free.active,true);
  const {eye,target}=free.view(),d=target.map((v,i)=>v-eye[i]),l=Math.hypot(...d),f=Math.hypot(...forward);
  assert.deepEqual(eye,[10,20,30]);
  for(let i=0;i<3;i++)near(d[i]/l,forward[i]/f,1e-9,'Blickrichtung');
  // Without a key the eye stays where it is.
  run(free,{},2);
  assert.deepEqual(free.eye,[10,20,30]);
  free.leave();assert.equal(free.active,false);
  // Inactive it does not move.
  free.step(1,{forward:1});assert.deepEqual(free.eye,[10,20,30]);
}

{ // Forward along the view (climbing with it), to the side level, up and down straight.
  const free=makeFreeCamera(hill).enter([0,0,50],[0,1,0]);
  free.step(1/60,{forward:1});
  assert.ok(free.moving>0&&free.moving<.2*freeSpec.speed,'es fährt sanft an');
  run(free,{forward:1},3);
  near(free.moving,freeSpec.speed,.01,'dann mit der eingestellten Geschwindigkeit');
  assert.ok(free.eye[1]>45&&Math.abs(free.eye[0])<1e-9&&Math.abs(free.eye[2]-50)<1e-9,'nach Norden, auf gleicher Höhe');
  run(free,{},2);
  assert.ok(free.moving<.01,'und hält sanft an');
  const y=free.eye[1];
  run(free,{right:1},2);
  assert.ok(free.eye[0]>25&&Math.abs(free.eye[1]-y)<.05,'seitwärts nach Osten');
  run(free,{up:1},2);
  assert.ok(free.eye[2]>75,'nach oben');
  // Looking 30° down, forward sinks.
  free.enter([0,0,100],[0,Math.cos(Math.PI/6),-Math.sin(Math.PI/6)]);
  run(free,{forward:1},3);
  const moved=Math.hypot(free.eye[1],100-free.eye[2]);
  near((100-free.eye[2])/moved,.5,1e-6,'entlang der Blickrichtung');
  // Diagonal is no faster; the boost is four times as fast.
  free.enter([0,0,100],[0,1,0]);run(free,{forward:1,right:1},3);near(free.moving,freeSpec.speed,.01,'schräg');
  run(free,{forward:1,boost:true},3);near(free.moving,freeSpec.speed*freeSpec.boost,.05,'mit Umschalt');
}

{ // Turning: a drag right turns right, down looks down; the view stops short of straight down.
  const free=makeFreeCamera(hill).enter([0,0,50],[0,1,0]);
  free.turn(Math.PI/2/freeSpec.turn,0);
  near(free.yaw,Math.PI/2,1e-9,'nach rechts');
  free.turn(0,1e5);
  near(free.pitch,-freeSpec.pitch,1e-12,'steil nach unten');
  free.turn(0,-1e6);
  near(free.pitch,freeSpec.pitch,1e-12,'steil nach oben');
  const {eye,target}=free.view();
  assert.ok(Math.hypot(target[0]-eye[0],target[1]-eye[1])>.1,'die Blickrichtung hat immer eine Richtung auf der Karte');
}

{ // The wheel: logarithmic steps between 2 and 400 m/s.
  const free=makeFreeCamera(hill);
  const start=free.speed;
  free.wheel(-100);near(free.speed,start*freeSpec.wheelStep,1e-9,'schneller');
  free.wheel(100);near(free.speed,start,1e-9,'zurück');
  free.wheel(-1e5);assert.equal(free.speed,freeSpec.fastest);
  free.wheel(1e5);assert.equal(free.speed,freeSpec.slowest);
}

{ // The floor: never below land plus the clearance, also where the land rises under the eye.
  const free=makeFreeCamera(hill).enter([0,0,20],[0,0,-1]);
  run(free,{up:-1},5);
  near(free.eye[2],freeSpec.clearance,1e-9,'über dem Boden');
  free.enter([400,0,10],[1,0,0]);
  run(free,{forward:1,boost:true},10);
  assert.ok(free.eye[0]>800);
  near(free.eye[2],hill.floor(free.eye[0],0)+freeSpec.clearance,1e-9,'am Hang hinauf');
  // The top.
  free.enter([0,0,freeSpec.top-10],[0,0,1]);free.wheel(-1e5);run(free,{forward:1},2);
  near(free.eye[2],freeSpec.top,1e-9,'nicht höher als die Obergrenze');
}

{ // The world's bounds: the plane's outer edges, the east one from the shore.
  const free=makeFreeCamera(hill).enter([0,0,50],[-1,0,0]);
  free.wheel(-1e5);run(free,{forward:1,boost:true},10);
  near(free.eye[0],freeSpec.west,1e-9,'Westrand');
  free.enter([0,0,50],[0,-1,0]);run(free,{forward:1,boost:true},10);near(free.eye[1],freeSpec.south,1e-9,'Südrand');
  free.enter([0,0,50],[0,1,0]);run(free,{forward:1,boost:true},20);near(free.eye[1],freeSpec.north,1e-9,'Nordrand');
  free.enter([0,0,50],[1,0,0]);run(free,{forward:1,boost:true},20);
  near(free.eye[0],shoreline(0)+freeSpec.east,1e-9,'Ostrand über dem Meer');
  // Put in from outside it is brought in at once.
  free.enter([-1e5,0,50],[1,0,0]);assert.equal(free.eye[0],freeSpec.west);
}

{ // In the world: land with its craters, and the water on the sea and the lakes.
  const route=makeCourse(),floor=worldFloor(route);
  near(floor(100.7,1.1),route.surface(100.7,1.1),1e-9,'an Land das Gelände');
  const x=shoreline(300)+600,sea=floor(x,300);
  assert.ok(sea>route.surface(x,300)+2,'auf dem Meer die Wasseroberfläche, nicht der Grund');
  near(sea,waterLevel(route,x,300),1e-9,'die Wasseroberfläche');
  const free=makeFreeCamera({floor}).enter([x,300,5],[0,0,-1]);
  run(free,{forward:1},3);
  near(free.eye[2],sea+freeSpec.clearance,.5,'über dem Wasser');
}

{ // The game: the key G and the button, the vehicle parked, the keys move the eye, the camera
  // and the world's memory follow the eye, C and G return to the driving camera chosen before.
  const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  for(const part of ["e.code==='KeyG')toggleFree();","if(view==='free'){if(!freeCam.active)toggleFree();return}",'const driving=!travel.active&&!freeCam.active;',
    "if(freeCam.active){const v=freeCam.view();return lastView=cameraFrame(v.eye,v.target,",'if(freeCam.active){toggleFree();return}',
    "freeCam.leave();","const at=freeCam.active?freeCam.eye:[vehicle.x,vehicle.y];worldMemory.page(at[0],at[1]);",
    "e.code==='Enter'&&freeCam.active&&!e.target.closest?.('button')){e.preventDefault();bringVehicleHere()}",'if(freeCam.active)toggleFree();','canvas.addEventListener(\'wheel\',e=>{if(mode===1&&!freeCam.active)'])
    assert.ok(main.includes(part),part);
  // (The driving camera's number is not touched by the free camera.)
  assert.ok(!/mode=3|modes\.push|'Free'\]/.test(main),'die Fahrkameras bleiben drei');
  const page=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.match(page,/id="camera-panel"[^]*?data-camera="free"/);
  assert.doesNotMatch(page,/id="free-cam"|class="keys free-keys"/);
}
console.log('free-camera ok: Bewegung, Drehung, Geschwindigkeit, Weltgrenzen, Abstand über Land und Wasser, Einbindung ins Spiel');
