// Flying: the aeroplane as a further form of the player's car (plane-form.js), how it flies
// (plane-physics.js, physics.js), and how the shape follows (plane.js).
import assert from 'node:assert/strict';
import {makePlayerCar,sportsForm,carMorphShader} from '../src/sports-car.js';
import {makeMorphState,formFloats} from '../src/engine/morph.js';
import {addBoatForm} from '../src/boat-form.js';
import {addPlaneForm,planeLines,planeParts,planeSeconds,planeShader,planeChange,planeHubShare} from '../src/plane-form.js';
import {planeSpec,stallSpeed,liftAt,newPlaneState,launchPlane,placePlane,stepPlane,nearestRoad,planeStopped,bridgeHit,arrivalFlight,travelFlight} from '../src/plane-physics.js';
import {greatBridge,makeDecks} from '../src/bridges.js';
import {bridgePlan} from '../src/suspension-bridge.js';
import {makePlaneControl,roofedAt} from '../src/plane.js';
import {newCar,defaultCar,placeCar} from '../src/vehicle-model.js';
import {makeCourse} from '../src/world.js';
import {shoreline} from '../src/regions.js';
import {resetVehicle,stepVehicle,arriveFlying} from '../src/physics.js';
import {makeLocations} from '../src/locations.js';
import {waterLevel} from '../src/boat-physics.js';
import {makeWheelDust,dustLimit} from '../src/wheel-dust.js';
import {cameraTarget,cameraFrame} from '../src/camera.js';

const deg=Math.PI/180,kmh=3.6;

// ---- the form -------------------------------------------------------------------------
const car=makePlayerCar(),set=car.morph,count=car.count;
addBoatForm(car);
const planeForm=addPlaneForm(car),plane=set.forms[planeForm];
assert.deepEqual(set.forms.map(f=>f.name),['rally','sports','swarm','boat','plane']);
assert.equal(set.index('plane'),planeForm);
assert.equal(plane.records.length,count*formFloats,'ein Datensatz je Splat des Rallyewagens: keine neuen Splats');
assert.equal(set.formBytes(planeForm),count*64,'64 Byte je Splat, keine Hinweise');
assert.ok(plane.shown<=count&&plane.shown>.9*count,`das Flugzeug zeigt ${plane.shown} von ${count} Splats`);
// Pairing as a bijection: every splat of the plane is the partner of exactly one rally splat.
{
  const seen=new Uint8Array(plane.shown),r=plane.records;
  let paired=0,kept=0,gone=0;
  const parts=new Set();
  for(let i=0;i<count;i++){
    const b=plane.partner[i],k=i*formFloats;
    for(let j=0;j<formFloats;j++)assert.ok(Number.isFinite(r[k+j]),`Splat ${i} Feld ${j}`);
    if(b>=0){
      assert.ok(b<plane.shown&&!seen[b],`Partner ${b} doppelt`);seen[b]=1;paired++;
      assert.ok(r[k+3]>0&&r[k+4]>0&&r[k+5]>0&&r[k+6]>0,'sichtbar');
      assert.ok(Math.abs(Math.hypot(r[k+8],r[k+9],r[k+10],r[k+11])-1)<1e-4,'Drehung normiert');
      const slot=Math.floor(r[k+7]/256);
      assert.equal(r[k+7]-slot*256,1,'Flugzeugteile liegen im Rumpf (Typ 1)');
      parts.add(slot%16);
      // Inside the plane's bounds (the car's frame: nose up by the ground angle).
      assert.ok(Math.abs(r[k])<5.25&&r[k+1]<planeLines.nose+.1&&r[k+1]>planeLines.tail-.1&&r[k+2]>-.05&&r[k+2]<3.3,`Splat ${i} im Flugzeug`);
    }else if(b===-2)kept++;else{gone++;assert.equal(r[k+3],0,'ohne Partner unsichtbar')}
  }
  assert.equal(paired,plane.shown,'jeder Splat des Flugzeugs hat genau einen Partner');
  assert.ok(gone<.03*count,`${gone} Splats ohne Partner`);
  // The main wheels are the car's front wheels, splat for splat; the beams and the brake glow stay themselves.
  assert.equal(kept,2*car.wheels[0].count+car.parts.filter(p=>p.name==='beam'||p.name==='brakeGlow').reduce((n,p)=>n+p.count,0));
  for(const name of ['propeller','aileron','flap','elevator','rudder','disc','beacon','strobe','stick','cabin'])assert.ok(parts.has(planeParts[name]),`bewegliches Teil ${name}`);
}
// A small aeroplane that fits roads and fields; wheels on the ground.
assert.ok(planeLines.span>=9&&planeLines.span<=10.5&&planeLines.length>=6.5&&planeLines.length<=7.5);
assert.ok(Math.abs(planeLines.tailWheel[2])<.02&&planeLines.hubs[0][0]<-1&&planeLines.hubs[1][0]>1);
assert.ok(planeSeconds.out>=1.3&&planeSeconds.out<=1.7&&planeSeconds.back>=1.3&&planeSeconds.back<=1.7);
assert.ok(JSON.stringify(carMorphShader).includes('planeForm'),'der Wagen kennt die Flugzeugform');
// The change: a seam plane runs from the nose to the tail and every splat of the plane has a
// car splat that is released before it is needed (no shortfall), for the rally and the sports car.
assert.equal(plane.deficit,0,'kein Splat des Flugzeugs wartet auf einen des Wagens');
assert.ok(planeChange.from>planeChange.to&&planeChange.wing.to>planeChange.wing.from&&planeChange.wing.by<=1);
assert.ok(planeHubShare(0)===0&&planeHubShare(planeChange.hubsBy)===1&&planeHubShare(1)===1,'die Vorderräder stehen früh auf der Spur des Flugzeugs');
assert.ok(planeShader.special.includes('planeRest')&&planeShader.special.includes('morphGlow'));
assert.ok(planeShader.declarations.includes('planeSided')&&planeShader.declarations.includes('planeCabin')&&planeShader.declarations.includes('planeVeil'));

// ---- the flight model on level ground -----------------------------------------------
const flat={surface:()=>0,obstacles:new Map()};
const fresh=(route=flat)=>{const v=Object.assign(newCar(defaultCar),newPlaneState());placeCar(v,{x:0,y:0,angle:0},{height:route.surface,dirt:0});return v};
const run=(v,input,seconds,each=null,route=flat)=>{
  for(let i=0;i<Math.round(seconds*120);i++){
    const end=stepPlane(v,typeof input==='function'?input(i/120,v):input,route,1/120);
    if(each)each(i/120,v,end);
    if(end)return end;
  }
  return null;
};
assert.ok(stallSpeed(0)*kmh>70&&stallSpeed(0)*kmh<82&&stallSpeed(1)<stallSpeed(0),'Überziehgeschwindigkeit');
assert.ok(liftAt(planeSpec.stall+8*deg)<liftAt(planeSpec.stall),'jenseits des Abrisswinkels bricht der Auftrieb ein');
// A held driving key must not move the throttle on the runway or in flight.
for(const airborne of [false,true])for(const input of [{gas:true},{brake:true}]){
  const v=fresh();
  if(airborne)placePlane(v,flat,{x:0,y:0,agl:100,speed:45,throttle:.6});
  else{launchPlane(v,flat);v.throttle=.6}
  run(v,input,.4);
  assert.equal(v.throttle,.6);
  run(v,{...input,power:-1},.2);assert.ok(v.throttle<.5);
  run(v,{...input,power:1},.4);assert.ok(v.throttle>.6);
}
// Take-off: where the car stands, on its three wheels; throttle, the tail comes up, it lifts off.
{
  const v=fresh();launchPlane(v,flat);
  assert.ok(v.flying&&!v.airborne);
  run(v,{},2);
  assert.ok(Math.abs(v.z)<.02&&Math.abs(v.speed)<.05&&Math.abs(v.pitch)<.01,`steht ruhig auf den Rädern (z ${v.z}, Nicken ${v.pitch})`);
  let off=null,tailUp=null,top=0;
  run(v,{power:1},45,(t,v)=>{
    if(tailUp===null&&v.attitude<planeLines.rest*.5)tailUp=v.airspeed;
    if(off===null&&v.airborne)off=[v.cgy,v.airspeed*kmh,t];
    top=Math.max(top,v.agl);
  });
  assert.ok(tailUp*kmh>20&&tailUp*kmh<60,`das Heck kommt bei ${tailUp*kmh} km/h hoch`);
  assert.ok(off&&off[1]>=75&&off[1]<=95,`hebt bei ${off?.[1]} km/h ab`);
  assert.ok(off[0]>=110&&off[0]<=250,`Startstrecke ${off[0]} m`);
  assert.ok(v.airborne&&v.agl>20&&v.stall<.3,`steigt nach dem Abheben weg (${v.agl} m)`);
  // A clean lift-off: daylight under the wheels within a second, 12 m and more after four, never down
  // again, on the line of the run against the day's side wind, and without a warning.
  {
    const w=fresh();launchPlane(w,flat);
    let at=null,one=0,four=0,low=9,side=0,warned='';
    run(w,{power:1},30,(t,w)=>{
      if(at===null&&w.airborne)at=t;
      if(at===null)return;
      if(t-at<=1)one=w.agl;
      if(t-at<=4)four=w.agl;
      if(t-at>.5&&t-at<6)low=Math.min(low,w.agl);
      side=Math.max(side,Math.abs(w.cgx));warned||=w.warn;
    });
    assert.ok(one>.6&&four>12&&low>.25,`Abheben: ${one} m nach 1 s, ${four} m nach 4 s, tiefster Punkt danach ${low} m`);
    assert.ok(side<1.5,`hält die Linie des Startlaufs (${side} m daneben)`);
    assert.equal(warned,'','keine Warnung beim Start');
    assert.ok(w.agl>planeSpec.climbTo[0]-5&&w.agl<planeSpec.climbTo[1]+25,`steigt von selbst auf sichere Höhe und bleibt dort (${w.agl} m)`);
  }
  // Level top speed and the climb with the stick held back.
  run(v,{},60);
  assert.ok(v.airspeed*kmh>225&&v.airspeed*kmh<265,`Höchstgeschwindigkeit ${v.airspeed*kmh} km/h`);
  const c=fresh();placePlane(c,flat,{x:0,y:0,agl:40,speed:30,throttle:1});
  run(c,{brake:true},6);const z0=c.cgz;run(c,{brake:true},10);
  assert.ok((c.cgz-z0)/10>3&&(c.cgz-z0)/10<9,`Steigen ${(c.cgz-z0)/10} m/s`);
}
// A level turn: the bank turns the plane at g·tan(bank)/v, and the assist holds the height.
{
  const v=fresh();placePlane(v,flat,{x:0,y:0,agl:200,speed:45,throttle:.8});
  run(v,{steer:1},5);
  assert.ok(v.bank>50*deg&&v.bank<=planeSpec.bankLimit+3*deg,`Schräglage ${v.bank/deg}°`);
  let turned=0,last=v.angle;
  run(v,{steer:1},10,(t,v)=>{turned+=v.angle-last;last=v.angle});
  const rate=turned/10,expected=9.81*Math.tan(v.bank)/v.airspeed;
  assert.ok(rate>0&&Math.abs(rate-expected)<.2*expected,`Drehrate ${rate/deg}°/s, erwartet ${expected/deg}°/s`);
  assert.ok(Math.abs(v.agl-200)<25,`hält die Höhe in der Kurve (${v.agl} m)`);
  run(v,{},6);
  assert.ok(Math.abs(v.bank)<4*deg,'ohne Taste richten sich die Flügel auf');
  // To the left the same the other way.
  run(v,{steer:-1},5);assert.ok(v.bank<-50*deg);
}
// The stall without the assist: the nose drops by itself, no spin, and it flies again.
{
  const v=fresh();placePlane(v,flat,{x:0,y:0,agl:400,speed:35,throttle:.2});v.autoLevel=false;
  let stalled=false,peak=-9,low=9,bank=0,least=1e9;
  run(v,{brake:true},14,(t,v)=>{
    if(v.stall>.99)stalled=true;
    if(!stalled)peak=Math.max(peak,v.attitude);else low=Math.min(low,v.attitude);
    bank=Math.max(bank,Math.abs(v.bank));least=Math.min(least,v.cgz);
  });
  assert.ok(stalled,'überzogen');
  assert.ok(low<peak-20*deg&&low<5*deg,`die Nase fällt (${peak/deg}° auf ${low/deg}°)`);
  assert.ok(bank<45*deg,`kein Trudeln (Schräglage bis ${bank/deg}°)`);
  v.autoLevel=true;run(v,{},8);
  assert.ok(v.stall<.2&&v.airspeed>stallSpeed()&&v.cgz>300,`fängt sich wieder (${v.cgz} m, ${v.airspeed*kmh} km/h)`);
}
// Gliding with the throttle closed, and the landing by itself: on the wheels, rolling out.
{
  const v=fresh();placePlane(v,flat,{x:0,y:-2000,agl:150,speed:40,throttle:0});
  run(v,{},32);
  const ratio=Math.hypot(v.vx,v.vy)/-v.vz;
  assert.ok(v.vz<-1&&ratio>6&&ratio<14,`gleitet 1:${ratio}`);
  const end=run(v,{},120);
  assert.equal(end,null);
  assert.ok(!v.airborne&&v.touchdown?.ok,'setzt auf den Rädern auf');
  assert.ok(v.touchdown.sink<planeSpec.sink[1],`Sinkrate ${v.touchdown.sink} m/s`);
  assert.ok(v.load[0]>0&&v.load[1]>0,'die Räder tragen: Spuren und Staub wieder möglich');
  run(v,{brake:true},40);
  assert.ok(planeStopped(v)&&Math.abs(v.attitude-planeLines.rest)<2*deg,'rollt aus und steht auf dem Spornrad');
}
// An approach with a little power and the flaps out: a steady descent at approach speed without
// a warning, one flare, down on the line it came in on, and it stays down.
{
  const v=fresh();placePlane(v,flat,{x:0,y:-600,agl:45,speed:26,throttle:.2,flaps:1});
  let warned='',sinkMax=0,slow=1e9,fast=0,down=null,hops=0,side=0,was=true;
  const end=run(v,(t,v)=>({hand:v.airborne,brake:!v.airborne,power:v.airborne?0:-1}),60,(t,v)=>{
    warned||=v.warn;side=Math.max(side,Math.abs(v.cgx));
    if(v.airborne&&v.agl>6&&t>3){sinkMax=Math.max(sinkMax,-v.vz);slow=Math.min(slow,v.airspeed);fast=Math.max(fast,v.airspeed)}
    if(!v.airborne&&down===null)down=t;
    if(down!==null&&v.airborne&&!was)hops++;
    was=v.airborne;
  });
  assert.equal(end,null);assert.equal(warned,'',`keine Warnung im Anflug (${warned})`);
  assert.ok(sinkMax<3.6&&slow*kmh>80&&fast*kmh<100,`Anflug mit ${slow*kmh} bis ${fast*kmh} km/h, Sinken bis ${sinkMax} m/s`);
  assert.ok(v.touchdown?.ok&&!v.touchdown.hard&&v.touchdown.sink<1.6&&v.touchdown.drift<3*deg,`setzt weich und gerade auf (${JSON.stringify(v.touchdown)})`);
  assert.equal(hops,0,'bleibt nach dem Aufsetzen am Boden');
  assert.ok(side<1.5&&planeStopped(v),`auf der Linie ausgerollt (${side} m daneben)`);
}
// Touchdown by sink rate: soft, hard (a bounce), too hard (a crash).
const touch=(sink,{slope=0,bank=0}={})=>{
  const route={surface:(x,y)=>x*Math.tan(slope),obstacles:new Map()};
  const v=fresh(route),speed=27;
  placePlane(v,route,{x:0,y:0,agl:1.2,speed,throttle:0,path:-Math.asin(sink/speed),bank});
  v.autoLevel=false;
  const end=run(v,{},2.5,null,route);
  return {v,end};
};
{
  const soft=touch(1.5);
  assert.ok(soft.end===null&&soft.v.touchdown?.ok&&!soft.v.touchdown.hard,'weiche Landung angenommen');
  const hard=touch(4.2);
  assert.ok(hard.end===null&&!hard.v.crash&&hard.v.touchdown?.hard,'harte Landung springt');
  const {v}=touch(9);
  assert.ok(v.crash>0&&v.crashWhy==='sink','zu hartes Aufsetzen ist ein Absturz');
  // A wing on the ground, and ground too steep to land across.
  assert.ok(touch(1.5,{bank:35*deg}).v.crash>0,'Flügel am Boden');
  assert.ok(touch(1.5,{slope:5*deg}).v.touchdown?.ok,'leichte Querneigung geht');
  assert.ok(touch(1.5,{slope:24*deg}).v.crash>0,'steiler Hang nicht');
}
// A crash tumbles for a moment and then ends.
{
  const v=fresh();placePlane(v,flat,{x:0,y:0,agl:60,speed:50,throttle:.5,path:-.5});
  let frames=0;
  const end=run(v,{gas:true},20,()=>{if(v.crash>0)frames++});
  assert.equal(end,'crash');
  assert.ok(frames/120>=planeSpec.tumble-.05&&frames/120<planeSpec.tumble+.1,`taumelt ${frames/120} s`);
}
// The ceiling: the engine runs out of breath below it, however long the pull. It is a height
// above the ground below, which the plane's measure follows slowly where the land falls away.
{
  const v=fresh();placePlane(v,flat,{x:0,y:0,agl:planeSpec.ceiling-120,speed:40,throttle:1});
  let top=0,warned=false;
  run(v,{brake:true,power:1},150,(t,v)=>{top=Math.max(top,v.agl);if(v.warn==='CEILING')warned=true});
  assert.ok(planeSpec.ceiling>=200&&planeSpec.ceiling<=320,'Gipfelhöhe dort, wo die Welt von oben noch stimmt');
  assert.ok(top<planeSpec.ceiling+25&&top>planeSpec.ceiling-planeSpec.ceilingBand,`Gipfelhöhe ${top} m über Grund`);
  assert.ok(warned,'Warnung an der Gipfelhöhe');
  run(v,{},40);
  assert.ok(v.agl>planeSpec.ceiling-planeSpec.ceilingBand&&v.agl<planeSpec.ceiling,`ohne Taste bleibt es knapp darunter (${v.agl} m)`);
  // Over a tableland 150 m high the ceiling lies 150 m higher; off its edge the engine keeps running.
  const mesa={surface:(x,y)=>y<3000?150:0,obstacles:new Map()};
  const m=fresh(mesa);placePlane(m,mesa,{x:0,y:0,agl:planeSpec.ceiling-110,speed:38,throttle:1});
  let high=0,weakest=1;
  run(m,{brake:true,power:1},60,(t,m)=>{high=Math.max(high,m.cgz)},mesa);
  assert.ok(high>150+planeSpec.ceiling-planeSpec.ceilingBand&&high<150+planeSpec.ceiling+25,`über der Hochfläche ${high} m`);
  // Off the edge the engine does not cut out at once; within a minute the plane has come down
  // to the ceiling over the lower land.
  run(m,{power:1},8,null,mesa);
  m.cgy=2990;const before=1-m.ceiling;
  run(m,{power:1},.6,(t,m)=>{weakest=Math.min(weakest,1-m.ceiling)},mesa);
  assert.ok(m.cgy>3000&&weakest>before-.15,`über der Kante bleibt die Leistung zunächst (${before} auf ${weakest})`);
  run(m,{power:1},70,null,mesa);
  assert.ok(m.cgz<planeSpec.ceiling+25&&m.cgz>planeSpec.ceiling-planeSpec.ceilingBand-20,`sinkt auf die Gipfelhöhe über dem tieferen Land (${m.cgz} m)`);
}
// The world's edge: a wind turns the plane back; far outside it is fetched.
{
  const v=fresh();placePlane(v,flat,{x:planeSpec.west[0]+100,y:0,agl:150,speed:50,throttle:.8,angle:-Math.PI/2});
  let west=0,warned=false;
  const end=run(v,{},60,(t,v)=>{west=Math.min(west,v.cgx);if(v.warn==='TURN BACK')warned=true});
  assert.equal(end,null);
  assert.ok(warned&&west>planeSpec.west[1]&&v.cgx>planeSpec.west[0]&&v.vx>0,`dreht bei ${west} m um und fliegt zurück`);
  const far=fresh();placePlane(far,flat,{x:planeSpec.west[1]-50,y:0,agl:150,speed:50,angle:-Math.PI/2});
  assert.equal(run(far,{},1),'lost');
}
// No tracks and no dust in the air; on loose ground the wheels raise plumes that grow with the
// speed and are paler than the ground; none on tarmac; a puff at touchdown; nothing beyond the pool.
{
  const tint=[.6,.4,.3];
  const dust=makeWheelDust(()=>tint);
  const v=fresh();placePlane(v,flat,{x:0,y:0,agl:80,speed:45});
  for(let i=0;i<120;i++){stepPlane(v,{},flat,1/120);if(i%2){dust.emitPlane(v,1/60);dust.step(1/60)}}
  assert.ok(v.load.every(l=>l===0),'in der Luft trägt kein Rad');
  assert.equal(dust.pack().count,0,'kein Staub in der Luft');
  const counts=[];
  for(const dirt of [1,0]){
    const d=makeWheelDust(()=>tint),g=fresh();launchPlane(g,flat);
    let slow=0,fast=0,most=0;
    for(let i=0;i<120*9;i++){
      stepPlane(g,{power:1},flat,1/120);g.dirt=dirt;
      if(i%2){d.emitPlane(g,1/60);d.step(1/60);const n=d.pack().count;most=Math.max(most,n);if(i===120*4+1)slow=n;if(i===120*8+1)fast=n}
    }
    counts.push([slow,fast,most]);
    if(dirt){
      assert.ok(g.load[0]>0&&slow>10&&fast>1.5*slow,`Staub beim Startlauf, mehr mit der Fahrt (${slow} → ${fast} Teilchen)`);
      assert.ok(most<dustLimit-300,`der Vorrat reicht (${most} von ${dustLimit})`);
      const {count,records}=d.pack();
      let pale=0;
      for(let k=0;k<count;k++)if(records[16*k+12]>tint[0]&&records[16*k+13]>tint[1]&&records[16*k+14]>tint[2])pale++;
      assert.ok(pale>.9*count,'der Staub ist heller als der Boden, von dem er kommt');
      assert.ok(g.wheels.spin.every(x=>x===0),'die Räder rollen frei: keine tieferen Spuren');
    }else assert.equal(most,0,'auf Asphalt staubt es nicht');
  }
  console.log('dust on the run (4 s, 8 s, most)',counts[0].join(' '));
  // Touchdown on loose ground: a puff at once.
  const d=makeWheelDust(()=>tint),t=fresh();placePlane(t,flat,{x:0,y:0,agl:1.2,speed:26,throttle:0,flaps:1});
  let before=-1,after=-1,seen=0;
  for(let i=0;i<120*6&&after<0;i++){
    stepPlane(t,{hand:true},flat,1/120);t.dirt=1;
    if(i%2){const was=d.pack().count;d.emitPlane(t,1/60);d.step(1/60);if(!t.airborne&&before<0)before=was;else if(before>=0&&++seen===3)after=d.pack().count}
  }
  assert.ok(before===0&&after>=14,`eine Staubwolke beim Aufsetzen (${before} → ${after})`);
}

// The Puente de la Ría: towers, cables with their hangers and the deck from below are in the
// way; under the main span and over the deck between the cables the way is free, and the deck
// carries wheels that are up on it.
{
  const G=greatBridge,B=bridgePlan,world=(u,v)=>G.world(u,v);
  const route={surface:()=>-3,obstacles:new Map(),decks:makeDecks()};
  const hit=(u,v,z)=>bridgeHit(route,...world(u,v),z);
  assert.ok(B.towerTop>60&&B.trussBottom(250)>12,'Brücke wie beschrieben');
  assert.ok(hit(B.towers[0],0,40)&&hit(B.towers[1],B.cableV,B.towerTop-1)&&!hit(B.towers[0],0,B.towerTop+3),'die Türme stehen im Weg, bis zu ihrer Spitze');
  assert.ok(!hit(B.towers[0],0,B.deckZ(B.towers[0])+2)&&hit(B.towers[0],B.cableV,B.deckZ(B.towers[0])+2)&&hit(B.towers[0],0,3),'durch das Turmtor führt die Fahrbahn; Beine und Pfeiler stehen');
  assert.ok(hit(250,B.cableV,B.deckZ(250)+2)&&hit(150,-B.cableV,30)&&!hit(250,B.cableV,B.cableHeight(250)+3),'Kabel und Hänger als Vorhang bis zum Kabel');
  assert.ok(hit(250,0,B.deckZ(250)-1.5)&&hit(250,5.3,B.deckZ(250)+.6),'Fahrbahn von unten und Geländer');
  assert.ok(!hit(250,0,6)&&!hit(250,3,B.trussBottom(250)-1.5)&&!hit(250,0,B.deckZ(250)+2.5),'frei unter der Hauptöffnung und über der Fahrbahn');
  assert.ok(!bridgeHit(flat,...world(250,0),B.deckZ(250)-1),'ohne Brücke nichts im Weg');
  // Under the main span, 6 m over the water: through.
  const [x0,y0]=world(250,-150);
  const under=fresh(route);placePlane(under,route,{x:x0,y:y0,agl:9,speed:45,throttle:.7,angle:Math.atan2(-G.ty,G.tx)});
  let end=run(under,{},7,null,route);
  assert.ok(end===null&&!under.crash&&G.local(under.cgx,under.cgy)[1]>60,`unter der Brücke durch (${under.crashWhy})`);
  // Into the cables from the side at deck height plus ten: a crash.
  const [x2,y2]=world(150,-150);
  const into=fresh(route);placePlane(into,route,{x:x2,y:y2,agl:B.deckZ(150)+3+10,speed:45,throttle:.7,angle:Math.atan2(-G.ty,G.tx)});
  run(into,{},7,null,route);
  assert.ok(into.crash>0&&into.crashWhy==='obstacle','in die Hänger: Absturz');
  // Landing on the deck: the wheels stand on it, not on the water below.
  const [x1,y1]=world(130,0);
  const on=fresh(route);placePlane(on,route,{x:x1,y:y1,agl:2.5,speed:26,throttle:0,flaps:1,angle:Math.atan2(G.tx,G.ty)});
  end=run(on,(t,v)=>({brake:!v.airborne,power:-1}),14,null,route);
  assert.ok(end===null&&!on.crash&&!on.airborne&&Math.abs(on.cgz-on.agl-B.deckZ(G.local(on.cgx,on.cgy)[0])-1.3)<.6,`landet auf der Fahrbahn (${on.crashWhy}, z ${on.cgz})`);
}

// ---- the shape follows the flight (plane.js) -------------------------------------------
for(const home of [0,sportsForm]){
  const shape=makeMorphState({form:home,seconds:1.2}),control=makePlaneControl(shape,{sports:sportsForm});
  control.attach(planeForm);
  const v=fresh();v.placed=false;
  assert.equal(control.toggle(v,flat,{afloat:true}),'afloat','kein Start vom Wasser');
  assert.equal(control.toggle(v,flat,{roofed:true}),'roof','kein Start unter einem Dach');
  assert.equal(control.toggle(v,flat,{busy:true}),'busy');
  assert.ok(!v.flying);
  assert.equal(control.toggle(v,flat),null);
  assert.ok(v.flying&&!v.airborne,'das Auto wird, wo es steht, zum Flugzeug');
  assert.equal(v.throttle,1,'beim Wechsel aus beiden Autos voller Schub');
  control.step(v);
  assert.equal(shape.goal,planeForm);assert.equal(control.land,home);assert.ok(control.flying&&control.involved);
  for(let i=0;i<Math.ceil(planeSeconds.out*60)+2;i++){control.step(v);shape.step(1/60)}
  assert.equal(shape.form,planeForm,`nach ${planeSeconds.out} s ist es das Flugzeug`);
  assert.equal(control.share(),1);assert.equal(control.sportsShare(),home===sportsForm?1:0);
  // The plane becomes the car wherever it is, the one it was: in the air (it falls) and rolling,
  // keeping its way along the nose.
  placePlane(v,flat,{x:0,y:0,agl:50,speed:40});
  assert.equal(control.toggle(v,flat),null,'auch in der Luft wird das Flugzeug zum Auto');assert.ok(!v.flying);
  assert.ok(Math.abs(v.speed-40)<1e-6&&v.pitchRate===0&&v.rollRate===0,'das Auto übernimmt die Fahrt des Flugzeugs');
  placePlane(v,flat,{x:0,y:0,agl:0,speed:20});
  assert.equal(control.toggle(v,flat),null,'auch rollend');assert.ok(!v.flying);
  placePlane(v,flat,{x:0,y:0,agl:0,speed:0});
  assert.equal(control.toggle(v,flat),null);assert.ok(!v.flying);
  control.step(v);
  assert.equal(shape.goal,home,'zurück in die Form von vorher');
  for(let i=0;i<Math.ceil(planeSeconds.back*60)+2;i++){control.step(v);shape.step(1/60)}
  assert.equal(shape.form,home);assert.ok(!control.involved);
  // Key T as the plane chooses the car it becomes.
  v.vy=12;v.speed=12;
  control.toggle(v,flat);control.step(v);
  assert.equal(v.throttle,1,'auch beim erneuten Wechsel aus der Fahrt voller Schub');
  stepPlane(v,{power:-1},flat,1/120);
  assert.ok(v.throttle<1,'nach dem Wechsel lässt sich der Schub reduzieren');
  const other=home===sportsForm?0:sportsForm;
  assert.equal(control.choose(),other);
  placePlane(v,flat,{x:0,y:0,agl:0,speed:0});control.toggle(v,flat);control.step(v);
  assert.equal(shape.goal,other);
  // Set down as the car (a rescue, a reset): at once, without a blend.
  shape.set(planeForm);v.flying=false;v.placed=true;control.step(v);
  assert.equal(shape.form,other);
}

// ---- in the world (physics.js) -----------------------------------------------------------
const route=makeCourse();
{
  const v={};
  resetVehicle(v,route,{x:100.7,y:1.1,angle:90.45*deg});
  assert.equal(v.flying,false);
  launchPlane(v,route);
  let off=null;
  for(let i=0;i<120*30&&v.flying&&!(off!==null&&i/120>off+3);i++){stepVehicle(v,{power:1},route,1/120);if(off===null&&v.airborne)off=i/120}
  assert.ok(v.flying&&v.airborne&&off>6&&off<20,`hebt auf der Wüstenstraße nach ${off} s ab`);
  assert.equal(v.surface,'Air');
  // Into the ground: a tumble, then the car stands on the nearest road with a notice.
  let ended=null;
  placePlane(v,route,{x:v.cgx,y:v.cgy,agl:60,speed:45,path:-.6,angle:v.angle,throttle:.5});v.autoLevel=false;
  for(let i=0;i<120*40&&v.flying;i++)stepVehicle(v,{},route,1/120);
  assert.ok(!v.flying&&typeof v.recovered==='string'&&v.recovered.startsWith('Crashed'),'Absturz endet mit einer Meldung: '+v.recovered);
  assert.ok(v.placed&&route.nearest(v.x,v.y).d<1.5&&Math.abs(v.z-route.surface(v.x,v.y))<1,'das Auto steht auf der nächsten Straße');
  assert.ok(v.distance>100,'die gefahrene Strecke bleibt');
  void ended;
}
{
  // The plane turned into the car high over the desert: the car falls, lands and comes to rest
  // on the ground, without gaining speed and without a rescue.
  const v={},shape=makeMorphState({form:0,seconds:1.2}),control=makePlaneControl(shape,{sports:sportsForm});
  control.attach(addPlaneForm(makePlayerCar()));
  resetVehicle(v,route,{x:100.7,y:1.1,angle:90.45*deg});v.placed=false;
  placePlane(v,route,{x:v.x,y:v.y,agl:120,speed:45,angle:v.angle,bank:.4});
  assert.equal(control.toggle(v,route),null);assert.ok(!v.flying);
  const start=Math.hypot(v.vx,v.vy);let most=0,hit=null;
  for(let i=0;i<120*9;i++){
    stepVehicle(v,{},route,1/120);
    assert.ok([v.x,v.y,v.z,v.vx,v.vy,v.vz].every(Number.isFinite),'der Fall rechnet ohne Fehler');
    if(hit===null&&!v.airborne)hit=i/120;
    if(hit!==null)most=Math.max(most,Math.hypot(v.vx,v.vy));
  }
  assert.ok(hit!==null&&hit>3&&hit<8,`das Auto fällt aus 120 m und schlägt nach ${hit?.toFixed(1)} s auf`);
  assert.ok(most<=start+.5,`beim Aufschlag wird es nicht schneller (${start.toFixed(1)} → höchstens ${most.toFixed(1)} m/s)`);
  assert.ok(!v.flying&&!v.recovered&&Math.abs(v.z-route.surface(v.x,v.y))<2,'es rollt danach auf dem Boden weiter');
}
{
  // Ditching: down in the sea, the car is put back on the road by the shore.
  const v={};resetVehicle(v,route,{x:100.7,y:1.1,angle:0});
  const x=shoreline(0)+400;
  placePlane(v,route,{x,y:0,agl:30,speed:35,throttle:0,angle:Math.PI/2});
  for(let i=0;i<120*60&&v.flying;i++)stepVehicle(v,{},route,1/120);
  assert.ok(!v.flying&&String(v.recovered).startsWith('Ditched'),'Notwasserung: '+v.recovered);
  assert.ok(v.x<shoreline(v.y)&&route.nearest(v.x,v.y).d<1.5,'zurück an Land auf der Straße');
  // Far outside the world: fetched back.
  const far={};resetVehicle(far,route,{x:100.7,y:1.1,angle:0});
  placePlane(far,route,{x:planeSpec.west[1]-20,y:0,agl:200,speed:45,angle:-Math.PI/2});
  stepVehicle(far,{},route,1/120);
  assert.ok(!far.flying&&String(far.recovered).startsWith('Too far'));
  const spot=nearestRoad(route,-9999,0);
  assert.ok(route.nearest(spot.x,spot.y).d<1,'nächste Straße auch von weit draußen');
}
// Buildings: a roof over the car refuses the change, and a plane flown into a house crashes.
{
  // (The landscape puts its buildings into route.rainShelters; here one stands in for them.)
  const g=route.surface(400,300),box=[390,290,410,310,g+14];
  route.rainShelters=[box];
  const cx=(box[0]+box[2])/2,cy=(box[1]+box[3])/2;
  assert.ok(roofedAt(route,cx,cy,route.surface(cx,cy)+1));
  assert.ok(!roofedAt(route,100.7,1.1,route.surface(100.7,1.1)));
  const v={};resetVehicle(v,route,{x:100.7,y:1.1,angle:0});
  placePlane(v,route,{x:cx,y:box[1]-60,agl:Math.max(3,box[4]-route.surface(cx,box[1]-60)-4),speed:40,throttle:.6,angle:0});v.autoLevel=false;   // (without the assist, which would climb over the roof)
  let hit=false;
  for(let i=0;i<120*4&&v.flying;i++){stepVehicle(v,{},route,1/120);if(v.crash>0)hit=true}
  assert.ok(hit,'ins Haus geflogen: Absturz');
}

// Fast travel as the plane (physics.js arriveFlying, plane-physics.js arrivalFlight): the plane
// arrives flying high over every place of the world map, over the sea and over the very point
// clicked, inside the world, heading the place's way, and flies on without a hand on the keys.
{
  const {locations}=makeLocations(route);
  const sea={name:'sea',x:shoreline(300)+600,y:300,angle:1},outside={name:'outside',x:planeSpec.west[1]-500,y:0,angle:0};
  const level=x=>waterLevel(route,x,300);
  for(const p of [...locations,sea,outside]){
    const v={};resetVehicle(v,route,{x:100.7,y:1.1,angle:0});
    // From the ground too: a plane that stands on its wheels arrives flying as well.
    launchPlane(v,route);
    const air=arriveFlying(v,route,p);
    assert.ok(v.flying&&v.airborne&&!v.crash&&v.placed,`${p.name}: in der Luft`);
    assert.ok(air.x>planeSpec.west[0]&&air.y>planeSpec.south[0]&&air.y<planeSpec.north[0]&&air.x<shoreline(air.y)+planeSpec.east[0],`${p.name}: innerhalb der Welt`);
    if(p!==outside)assert.ok(Math.hypot(air.x-p.x,air.y-p.y)<1e-6,`${p.name}: genau über dem Ort`);
    const floor=p===sea?level(air.x):route.surface(air.x,air.y);
    assert.ok(v.z-floor>=travelFlight.agl-1&&v.agl<=travelFlight.most+1,`${p.name}: ${Math.round(v.z-floor)} m hoch`);
    const turn=Math.abs(Math.atan2(Math.sin(air.angle-p.angle),Math.cos(air.angle-p.angle)));
    assert.ok(turn<1e-6||p.name==='Volcán Tizón'&&turn<=Math.PI/3+1e-6,`${p.name}: in Blickrichtung (${Math.round(turn/deg)}°)`);
    assert.ok(Math.abs(v.angle-air.angle)<1e-6&&Math.abs(v.airspeed-travelFlight.speed)<1.5&&v.throttle===travelFlight.throttle&&v.propSpeed>150,`${p.name}: Fahrt und Gas`);
    let low=Infinity,slow=Infinity;
    for(let i=0;i<120*12;i++){stepVehicle(v,{},route,1/120);low=Math.min(low,v.agl);slow=Math.min(slow,v.airspeed)}
    assert.ok(v.flying&&v.airborne&&!v.crash&&low>20&&slow>1.3*stallSpeed(0),`${p.name}: fliegt weiter (tiefste Höhe ${Math.round(low)} m, langsamste Fahrt ${Math.round(slow*kmh)} km/h)`);
  }
  // Over a roof: as high above the roof as elsewhere above the ground.
  const box=route.rainShelters[0],cx=(box[0]+box[2])/2,cy=(box[1]+box[3])/2;
  const v={};resetVehicle(v,route,{x:100.7,y:1.1,angle:0});
  arriveFlying(v,route,{x:cx,y:cy,angle:0});
  assert.ok(v.z-box[4]>=travelFlight.agl-1,'über dem Dach');
  // Land rising ahead: higher, or turned away from it.
  const wall={surface:(x,y)=>y>300?(y-300)*.8:0,obstacles:new Map()};
  const up=arrivalFlight(wall,{x:0,y:0,angle:0});
  assert.ok(Math.abs(up.angle)>=Math.PI/6-1e-9||up.agl>=(700-300)*.8+travelFlight.clear-travelFlight.climb*700-1,'steigendes Land voraus: höher oder abgedreht');
  const cliff={surface:(x,y)=>y>200?400:0,obstacles:new Map()};
  const away=arrivalFlight(cliff,{x:0,y:0,angle:0});
  assert.ok(Math.abs(away.angle)>Math.PI/2-1e-9&&away.agl>=travelFlight.agl,'vor einer Wand: abgedreht');
}

// Explicit heights override the radius estimate used by footprint-only courses.
{
  const withObstacle=(r,agl,bottom,top)=>{
    const world={surface:()=>0,obstacles:new Map([['0,2',[{x:0,y:50,r,bottom,top}]],['0,1',[]],['0,3',[]]])};
    const v=fresh(world);placePlane(v,world,{x:0,y:0,agl,speed:40,throttle:.6});
    run(v,{},2.2,null,world);
    return v.crash>0;
  };
  assert.ok(withObstacle(.4,4),'ein Stamm in 4 m Höhe');
  assert.ok(!withObstacle(.4,15),'über der Krone frei');
  assert.ok(withObstacle(5,30),'ein Fels von 5 m Halbmesser reicht bis 40 m');
  assert.ok(!withObstacle(5,48),'darüber frei');
  assert.ok(withObstacle(.4,15,0,22),'a narrow tower reaches the aircraft');
  assert.ok(!withObstacle(5,15,0,2),'a wide low rock is clear');
  assert.ok(!withObstacle(5,15,25,40),'the aircraft passes underneath');
}

// ---- the camera ---------------------------------------------------------------------------
{
  const v=fresh();placePlane(v,flat,{x:0,y:0,agl:120,speed:45,bank:30*deg});v.planeShare=1;
  for(const mode of [0,1,2]){
    const t=cameraTarget({vehicle:v,mode,follow:0,radius:5.8,spawn:{x:0,y:0,angle:0},route:flat});
    assert.ok([...t.eye,...t.target,t.fov,t.roll].every(Number.isFinite),`Kamera ${mode}`);
    const frame=cameraFrame(t.eye,t.target,t.fov,false,t.roll);
    assert.ok(Math.abs(Math.hypot(...frame.right)-1)<1e-6&&Math.abs(frame.right.reduce((s,r,i)=>s+r*frame.up[i],0))<1e-6);
    if(mode===0){assert.ok(t.eye[1]<v.cgy-8&&t.eye[2]>v.cgz+1,'Verfolger hinter und über dem Flugzeug');assert.ok(t.roll>5*deg&&t.roll<15*deg,'neigt sich ein wenig mit')}
    if(mode===2){assert.ok(Math.hypot(t.eye[0]-v.cgx,t.eye[1]-v.cgy,t.eye[2]-v.cgz)<1.5,'im Cockpit');assert.ok(Math.abs(t.roll-30*deg)<3*deg,`der Horizont kippt mit (${t.roll/deg}°)`)}
  }
  // The car's cameras are untouched without the plane.
  const c=fresh();
  const t=cameraTarget({vehicle:c,mode:0,follow:0,radius:5.8,spawn:{x:0,y:0,angle:0},route:flat});
  assert.equal(t.roll,0);
}
console.log('plane ok');
