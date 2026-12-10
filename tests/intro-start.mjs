// The start as a showpiece and the playground's forces: the clock of the assembly wave
// (assemble.js), the camera of the intro (intro.js), the tornado that is brought to the
// car (tornado-here.js), the meteor shower (playground.js) and the paced compiling of
// the shader programs (engine/gl.js).
import assert from 'node:assert/strict';
import {makeAssembly,assembleRadius,assembleArrival,assembleDuration,assembleTimes,assembleReach,assembleShader} from '../src/assemble.js';
import {introPose,introRenderer,introTiming,makeIntro} from '../src/intro.js';
import {makeRoamingStorm,touchdown,liftTime} from '../src/tornado-here.js';
import {makeStormTrack,stormSpeed} from '../src/storm-track.js';
import {makeMeteorShower} from '../src/playground.js';
import {makeCourse} from '../src/world.js';
import {shoreline} from '../src/regions.js';
import {compileProgram,checkProgram,settlePrograms,paceCompiles,preferPrograms,batchLimit} from '../src/engine/gl.js';

// ---- The wave: slow at the car, the whole world within 2.5 to 3.5 s ----
{
  for(const d of [0,1,30,200,assembleReach])assert.ok(Math.abs(assembleRadius(assembleArrival(d))-d)<1e-6*(1+d),'Radius und Ankunftszeit passen zusammen');
  assert.ok(assembleDuration>=2.5&&assembleDuration<=3.5,`die Welt steht nach ${assembleDuration.toFixed(2)} s`);
  assert.ok(assembleRadius(.5)<12,'nach einer halben Sekunde ist die Front noch beim Auto');
  assert.ok(assembleArrival(15)+assembleTimes.ground+assembleTimes.road<=introTiming.release&&assembleRadius(introTiming.release)>50,'bei der Freigabe stehen Boden und Straße ums Auto, die Front ist über 50 m voraus');
  const wave=makeAssembly();
  assert.equal(wave.active,false);assert.equal(wave.stamp,-1);assert.equal(wave.sky,1);assert.ok(wave.stands(1e4));
  wave.start(10,20);
  assert.ok(wave.active&&wave.time===0&&wave.x===10&&wave.y===20);
  assert.ok(!wave.stands(5),'am Anfang steht nichts');
  const sky=[.5,.6,.7],a=wave.clear(sky),b=wave.clear(sky);
  assert.equal(a,b,'die Hintergrundfarbe wird nicht jedes Mal neu angelegt');
  assert.ok(a[0]<.05,'am Anfang ist der Hintergrund die Leere');
  let stamps=new Set();
  for(let t=0;wave.active&&t<10;t+=1/60){stamps.add(wave.stamp);wave.step(1/60)}
  assert.equal(wave.active,false,'die Welle endet von selbst');
  assert.ok(stamps.size>40&&stamps.size<80,'die Lichtkarten werden etwa 20-mal je Sekunde neu gezeichnet');
  assert.equal(wave.clear(sky)[1],.6,'danach ist der Hintergrund der gewöhnliche');
  wave.start(0,0);wave.set(1);wave.finish();
  assert.equal(wave.active,false);assert.equal(wave.radius,0);
  assert.match(assembleShader,/if\(assembleWave\.w<\.5\|\|batchKind==1\|\|batchKind==6\)return;/,'ohne Welle kehrt der Shader in der ersten Zeile zurück; das eigene Auto steht immer');
}

// ---- The camera: an orbit that ends exactly in the game's view ----
{
  const view={t0:1000,turn0:-2.2,pace:2*Math.PI/56,still:false,hand:null},out={eye:[0,0,0],target:[0,0,0],fov:0};
  introPose(view,1000,out);
  const r0=Math.hypot(out.eye[0],out.eye[1]);
  introPose(view,15000,out);
  assert.ok(Math.abs(Math.hypot(out.eye[0],out.eye[1])-r0)<1e-9,'die Kamera kreist in festem Abstand');
  assert.ok(Math.abs(Math.atan2(out.eye[1],out.eye[0])-(-2.2+14*view.pace))<1e-9);
  view.hand={at:15000,seconds:introTiming.camera,angle:-1.09,radius:6.37,height:2,target:[0,1.25,1.1],fov:.86};
  let last=null,far=0;
  for(let t=15000;t<=15000+introTiming.camera*1000;t+=16){
    introPose(view,t,out);
    if(last)far=Math.max(far,Math.hypot(out.eye[0]-last[0],out.eye[1]-last[1],out.eye[2]-last[2]));
    last=[...out.eye];
  }
  assert.ok(far<.35,`die Kamera springt nicht (größter Schritt ${far.toFixed(3)} m je Bild)`);
  introPose(view,15000+introTiming.camera*1000+500,out);
  assert.ok(Math.abs(out.eye[0]-6.37*Math.cos(-1.09))<1e-9&&Math.abs(out.eye[2]-2)<1e-9&&out.target[1]===1.25&&out.fov===.86,'am Ende steht sie in der Sicht des Spiels');
  // The renderer and the pose run in a worker from their source alone: nothing from outside.
  const source=`(${introRenderer.toString()})({requestAnimationFrame(){},post(){}},${introPose.toString()})`;
  assert.equal(typeof new Function(`return ${source}`)(),'function','der Zeichner läuft aus seinem Quelltext allein');
  // Without a page there is no intro, and nothing waits for one.
  const none=makeIntro({stage:null,loading:null,search:''});
  assert.equal(none.on,false);assert.equal(none.released,true);assert.equal(none.warm(0),true);
  assert.equal(none.view([1,2,3],[0,0,0],.9,{x:0,y:0,z:0,angle:0}),.9);
  await none.begin();none.open({x:0,y:0});none.step(.1);
  assert.equal(none.wave.active,false);
}

// ---- Tornado here: brought to a place at no cost, wandering on from there ----
{
  const route=makeCourse(),base=makeStormTrack(route);
  const kept=new Map(),store={getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v),removeItem:k=>kept.delete(k)};
  const storm=makeRoamingStorm(base,{store});
  for(const t of [0,10,300])assert.deepEqual(storm.at(t),base.at(t),'ohne Umzug ist es die Bahn des Sturms');
  const car={x:417,y:-67},spot=storm.moveTo(car.x,car.y+350,120,{heading:Math.PI/2+1.1,from:car,shown:false});
  assert.ok(spot&&Math.abs(spot.x-car.x)<1&&Math.abs(spot.y-(car.y+350))<1,'der Tornado kommt 350 m vor das Auto');
  assert.deepEqual(storm.at(100),base.at(100),'vor dem Umzug gilt die alte Bahn');
  const first=storm.at(120);
  assert.ok(Math.hypot(first.x-spot.x,first.y-spot.y)<1e-6&&first.life===0,'er setzt dort auf, wo er hingeholt wurde');
  assert.ok(storm.at(120+touchdown).life>.95,'nach wenigen Sekunden steht er in voller Stärke');
  // It wanders on at the storm's speed, without a jump, and stays on the land of the map.
  let prev=first,box=base.box;
  for(let t=120.25;t<120+900;t+=.25){
    const p=storm.at(t),step=Math.hypot(p.x-prev.x,p.y-prev.y);
    assert.ok(step<stormSpeed(t)*.25*1.2+.5,`kein Sprung bei ${t} s (${step.toFixed(1)} m)`);
    assert.ok(p.x>box.x0&&p.x<box.x1&&p.y>box.y0&&p.y<box.y1&&p.x<shoreline(p.y),'er bleibt auf dem Land der Karte');
    prev=p;
  }
  assert.ok(Math.hypot(prev.x-spot.x,prev.y-spot.y)>1500,'in einer Viertelstunde ist er weit gewandert');
  // The move is kept, and a storm made anew goes the same way.
  const again=makeRoamingStorm(makeStormTrack(route),{store});
  for(const t of [100,121,400,900])assert.deepEqual(again.at(t),storm.at(t),'nach dem Neuladen dieselbe Bahn');
  // A storm in the sky sweeps across instead of jumping.
  const here=storm.at(1000),target=storm.moveTo(-800,300,1000,{heading:0,shown:true});
  assert.ok(target&&storm.moved.sweep>liftTime+1&&storm.moved.sweep<=6);
  assert.ok(Math.hypot(storm.at(1000).x-here.x,storm.at(1000).y-here.y)<1e-6,'er beginnt, wo er war');
  assert.ok(storm.at(1000+liftTime).life<.01,'der Rüssel hebt ab, bevor die Zelle zieht');
  const landed=storm.at(1000+storm.moved.sweep);
  assert.ok(Math.hypot(landed.x-target.x,landed.y-target.y)<1,'und kommt am neuen Ort an');
  // Out at sea there is no place: drawn back to land towards the car, or refused.
  const shore=shoreline(-67),coast=storm.moveTo(shore+200,-67,1100,{from:{x:shore-150,y:-67}});
  assert.ok(coast&&coast.x<shore-60,'ein Ort im Meer wird an Land zurückgezogen');
  assert.equal(storm.moveTo(shore+500,-67,1100),null,'ohne Land kein Tornado');
  // Reset Environment sends it home.
  storm.home();
  assert.equal(storm.moved,null);assert.equal(kept.size,0,'der Umzug ist auch im Speicher vergessen');
  assert.deepEqual(storm.at(500),base.at(500));
}

// ---- Meteor shower: six in about six seconds, never more than four at once ----
{
  const flying=[],dropped=[];
  const meteors={dropAt(x,y,now){
    for(let n=flying.length-1;n>=0;n--)if(now-flying[n]>=3.9)flying.splice(n,1);
    if(x>600)return 'water';
    if(flying.length>=4)return 'busy';
    flying.push(now);dropped.push([now,x,y]);return true;
  }};
  const shower=makeMeteorShower(meteors),car={x:0,y:0,angle:0,speed:20};
  assert.equal(shower.active,false);
  assert.equal(shower.start(10),true);assert.equal(shower.start(10.5),false,'ein zweiter Schauer wartet auf den ersten');
  for(let t=10;t<20;t+=1/60){shower.step(car,t);car.y+=20/60}
  assert.equal(dropped.length,6);assert.equal(shower.active,false);
  assert.ok(dropped[5][0]-dropped[0][0]>4.5&&dropped[5][0]-dropped[0][0]<7,'über etwa sechs Sekunden verteilt');
  for(const [t,x,y] of dropped)assert.ok(y-20*(t-10)>50+20&&Math.abs(x)<60,'jeder fällt vor das fahrende Auto');
  // Busy meteors of the single button delay the shower; none is lost.
  dropped.length=0;flying.length=0;flying.push(30,30,30,30);
  shower.start(30);
  for(let t=30;t<45;t+=1/60)shower.step(car,t);
  assert.equal(dropped.length,6);assert.ok(dropped[0][0]>=33.9);
}

// ---- Paced compiling: a few programs at a time, the same result ----
{
  const fake=()=>{
    const log=[],gl={VERTEX_SHADER:1,FRAGMENT_SHADER:2,SYNC_GPU_COMMANDS_COMPLETE:3,SYNC_STATUS:4,SIGNALED:5,LINK_STATUS:6,COMPILE_STATUS:7,log,
      createProgram:()=>({linked:false,valid:false}),createShader:()=>({}),shaderSource(){},compileShader(){},attachShader(){},deleteShader(){},
      linkProgram(p){p.linked=true;log.push('link')},validateProgram(p){p.valid=true;log.push('validate')},
      fenceSync:()=>({}),deleteSync(){},flush(){},getSyncParameter:()=>5,getExtension:()=>null,
      getProgramParameter:(p,what)=>what===6?p.linked:true,getShaderParameter:()=>true,getShaderInfoLog:()=>'',getProgramInfoLog:()=>''};
    return gl;
  };
  // Unpaced, as ever: every program is with the driver at once.
  let gl=fake(),programs=Array.from({length:6},()=>compileProgram(gl,'v','f'));
  assert.equal(gl.log.filter(l=>l==='link').length,6);
  await settlePrograms(gl);
  assert.ok(programs.every(p=>p.linked&&p.valid));
  // Paced: nothing at once, then one alone, then each batch one program wider while the clock
  // allows it (gl.js batchLimit; tests/link-pacing.mjs has the rule in detail), each batch
  // made ready before the next starts.
  paceCompiles(true);
  gl=fake();programs=Array.from({length:20},()=>compileProgram(gl,'v','f'));
  assert.equal(gl.log.length,0,'beim Anlegen geht noch nichts an den Treiber');
  checkProgram(gl,programs[7]);
  assert.ok(programs[7].linked,'ein Programm, das sofort gebraucht wird, wird sofort übersetzt');
  let share=0;
  await settlePrograms(gl,s=>{assert.ok(s>=share-1e-9);share=s});
  assert.equal(share,1);
  assert.ok(programs.every(p=>p.linked),'am Ende sind alle übersetzt');
  assert.equal(programs.filter(p=>p.valid).length,19,'alle aus der Reihe sind einsatzbereit gemacht');
  const order=gl.log.slice(1).join(' ');
  const batch=n=>Array(n).fill('link').join(' ')+' '+Array(n).fill('validate').join(' ');
  assert.ok(order.startsWith([1,2,3,4].map(batch).join(' ')+' link'),'erst eines allein, dann je eines mehr: '+order);
  // A driver without any parallel gain (the batch takes its programs' seconds one after the
  // other): no batch is with it for longer than the limit, whatever a program costs.
  for(const [seconds,least] of [[3,2],[1,4]]){
    const real=performance.now;let clock=0;
    performance.now=()=>clock;
    try{
      gl=fake();
      const link=gl.linkProgram;
      gl.linkProgram=p=>{clock+=seconds*1000;link(p)};
      programs=Array.from({length:10},()=>compileProgram(gl,'v','f'));
      await settlePrograms(gl);
    }finally{performance.now=real}
    const runs=gl.log.join(' ').split('validate').map(r=>r.trim().split(' ').filter(Boolean).length).filter(Boolean);
    assert.ok(programs.every(p=>p.linked&&p.valid)&&runs[0]===1&&Math.max(...runs)>=least&&Math.max(...runs)*seconds<=batchLimit,`${seconds} s je Programm: kein Stapel über ${batchLimit} s (${runs})`);
  }
  paceCompiles(false);
  gl=fake();compileProgram(gl,'v','f');
  assert.equal(gl.log.length,1,'ohne Takt wie zuvor');
}
// ---- The first frame first (?shaders=first): its programs go to the front of the line and only they are waited for ----
{
  const fake=()=>{
    const order=[],gl={VERTEX_SHADER:1,FRAGMENT_SHADER:2,SYNC_GPU_COMMANDS_COMPLETE:3,SYNC_STATUS:4,SIGNALED:5,LINK_STATUS:6,COMPILE_STATUS:7,order,
      createProgram:()=>({linked:false,valid:false,checked:0}),createShader:()=>({}),shaderSource(){},compileShader(){},attachShader(){},deleteShader(){},
      linkProgram(p){p.linked=true;order.push(p)},validateProgram(p){p.valid=true},
      fenceSync:()=>({}),deleteSync(){},flush(){},getSyncParameter:()=>5,getExtension:()=>null,
      getProgramParameter:(p,what)=>{if(what===6)p.checked++;return what===6?p.linked:true},getShaderParameter:()=>true,getShaderInfoLog:()=>'',getProgramInfoLog:()=>''};
    return gl;
  };
  paceCompiles(true);
  const gl=fake(),programs=Array.from({length:60},()=>compileProgram(gl,'v','f'));
  const first=[programs[55],programs[56]];
  preferPrograms(gl,first);
  let share=0;
  await settlePrograms(gl,s=>{assert.ok(s>=share-1e-9);share=s},first);
  assert.equal(share,1,'der Fortschritt reicht bis 1');
  assert.deepEqual(gl.order.slice(0,2),first,'die bevorzugten zuerst an den Treiber');
  assert.ok(first.every(p=>p.linked&&p.valid&&p.checked===1),'die gewarteten sind einsatzbereit und geprüft');
  assert.ok(!programs[59].linked,'die übrigen warten noch in der Reihe');
  // The others go on compiling by themselves; a later settle waits for all.
  await settlePrograms(gl);
  assert.ok(programs.every(p=>p.linked&&p.valid&&p.checked===1),'am Ende alle fertig, jedes einmal geprüft');
  paceCompiles(false);
  // Unpaced, only those asked for are waited for and checked; the others are checked at their first use.
  const plain=fake(),a=compileProgram(plain,'v','f'),b=compileProgram(plain,'v','f');
  preferPrograms(plain,[b]);
  await settlePrograms(plain,null,[b]);
  assert.ok(b.valid&&b.checked===1&&!a.valid&&a.checked===0,'nur das gewünschte');
  checkProgram(plain,a);assert.equal(a.checked,1);
}
console.log('intro-start: ok');
