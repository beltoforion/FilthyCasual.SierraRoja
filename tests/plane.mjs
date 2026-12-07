// Flying: the aeroplane as a further form of the player's car (plane-form.js), how it flies
// (plane-physics.js, physics.js), and how the shape follows (plane.js).
import assert from 'node:assert/strict';
import {makePlayerCar,sportsForm,carMorphShader} from '../src/sports-car.js';
import {makeMorphState,formFloats} from '../src/engine/morph.js';
import {addBoatForm} from '../src/boat-form.js';
import {addPlaneForm,planeLines,planeParts,planeSeconds,planeShader,planeChange,planeHubShare} from '../src/plane-form.js';
import {planeSpec,stallSpeed,liftAt,newPlaneState,launchPlane,placePlane,stepPlane,nearestRoad,planeStopped} from '../src/plane-physics.js';
import {makePlaneControl,roofedAt} from '../src/plane.js';
import {newCar,defaultCar,placeCar} from '../src/vehicle-model.js';
import {makeCourse} from '../src/world.js';
import {shoreline} from '../src/regions.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';
import {makeWheelDust} from '../src/wheel-dust.js';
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
// Take-off: where the car stands, on its three wheels; throttle, the tail comes up, it lifts off.
{
  const v=fresh();launchPlane(v,flat);
  assert.ok(v.flying&&!v.airborne);
  run(v,{},2);
  assert.ok(Math.abs(v.z)<.02&&Math.abs(v.speed)<.05&&Math.abs(v.pitch)<.01,`steht ruhig auf den Rädern (z ${v.z}, Nicken ${v.pitch})`);
  let off=null,tailUp=null,top=0;
  run(v,{gas:true},45,(t,v)=>{
    if(tailUp===null&&v.attitude<planeLines.rest*.5)tailUp=v.airspeed;
    if(off===null&&v.airborne)off=[v.cgy,v.airspeed*kmh,t];
    top=Math.max(top,v.agl);
  });
  assert.ok(tailUp*kmh>20&&tailUp*kmh<60,`das Heck kommt bei ${tailUp*kmh} km/h hoch`);
  assert.ok(off&&off[1]>=75&&off[1]<=95,`hebt bei ${off?.[1]} km/h ab`);
  assert.ok(off[0]>=110&&off[0]<=250,`Startstrecke ${off[0]} m`);
  assert.ok(v.airborne&&v.agl>20&&v.stall<.3,`steigt nach dem Abheben weg (${v.agl} m)`);
  // Level top speed and the climb with the stick held back.
  run(v,{},60);
  assert.ok(v.airspeed*kmh>225&&v.airspeed*kmh<265,`Höchstgeschwindigkeit ${v.airspeed*kmh} km/h`);
  run(v,{brake:true},15);const z0=v.cgz;run(v,{brake:true},15);
  assert.ok((v.cgz-z0)/15>3&&(v.cgz-z0)/15<12,`Steigen ${(v.cgz-z0)/15} m/s`);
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
  run(v,{},20);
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
// The ceiling: the engine runs out of breath below it, however long the pull.
{
  const v=fresh();placePlane(v,flat,{x:0,y:0,agl:planeSpec.ceiling-120,speed:40,throttle:1});
  let top=0,warned=false;
  run(v,{brake:true,power:1},150,(t,v)=>{top=Math.max(top,v.cgz);if(v.warn==='CEILING')warned=true});
  assert.ok(top<planeSpec.ceiling+25&&top>planeSpec.ceiling-planeSpec.ceilingBand,`Gipfelhöhe ${top} m`);
  assert.ok(warned,'Warnung an der Gipfelhöhe');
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
// No tracks and no dust in the air; dust on the take-off run on loose ground.
{
  const dust=makeWheelDust(()=>[.6,.5,.4]);
  const v=fresh();placePlane(v,flat,{x:0,y:0,agl:80,speed:45});
  for(let i=0;i<120;i++){stepPlane(v,{},flat,1/120);if(i%2)dust.emit(v,1/60)}
  assert.ok(v.load.every(l=>l===0),'in der Luft trägt kein Rad');
  assert.equal(dust.pack().count,0,'kein Staub in der Luft');
  const g=fresh();launchPlane(g,flat);g.dirt=1;
  for(let i=0;i<120*6;i++){stepPlane(g,{gas:true},flat,1/120);g.dirt=1;if(i%2){dust.emit(g,1/60);dust.step(1/60)}}
  assert.ok(g.load[0]>0&&dust.pack().count>10,`Staub beim Startlauf (${dust.pack().count} Teilchen)`);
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
  control.step(v);
  assert.equal(shape.goal,planeForm);assert.equal(control.land,home);assert.ok(control.flying&&control.involved);
  for(let i=0;i<Math.ceil(planeSeconds.out*60)+2;i++){control.step(v);shape.step(1/60)}
  assert.equal(shape.form,planeForm,`nach ${planeSeconds.out} s ist es das Flugzeug`);
  assert.equal(control.share(),1);assert.equal(control.sportsShare(),home===sportsForm?1:0);
  // In the air key F does nothing; landed and stopped it gives the car back, the one it was.
  placePlane(v,flat,{x:0,y:0,agl:50,speed:40});
  assert.equal(control.toggle(v,flat),'airborne');assert.ok(v.flying);
  placePlane(v,flat,{x:0,y:0,agl:0,speed:20});
  assert.equal(control.toggle(v,flat),'rolling');
  placePlane(v,flat,{x:0,y:0,agl:0,speed:0});
  assert.equal(control.toggle(v,flat),null);assert.ok(!v.flying);
  control.step(v);
  assert.equal(shape.goal,home,'zurück in die Form von vorher');
  for(let i=0;i<Math.ceil(planeSeconds.back*60)+2;i++){control.step(v);shape.step(1/60)}
  assert.equal(shape.form,home);assert.ok(!control.involved);
  // Key T as the plane chooses the car it becomes.
  control.toggle(v,flat);control.step(v);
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
  for(let i=0;i<120*30&&v.flying&&!(off!==null&&i/120>off+3);i++){stepVehicle(v,{gas:true},route,1/120);if(off===null&&v.airborne)off=i/120}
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
  placePlane(v,route,{x:cx,y:box[1]-60,agl:Math.max(3,box[4]-route.surface(cx,box[1]-60)-4),speed:40,throttle:.6,angle:0});
  let hit=false;
  for(let i=0;i<120*4&&v.flying;i++){stepVehicle(v,{},route,1/120);if(v.crash>0)hit=true}
  assert.ok(hit,'ins Haus geflogen: Absturz');
}

// Trunks stop the plane below their crowns only; a broad rock or butte stands the higher the broader it is.
{
  const withObstacle=(r,agl)=>{
    const world={surface:()=>0,obstacles:new Map([['0,2',[{x:0,y:50,r}]],['0,1',[]],['0,3',[]]])};
    const v=fresh(world);placePlane(v,world,{x:0,y:0,agl,speed:40,throttle:.6});
    run(v,{},2.2,null,world);
    return v.crash>0;
  };
  assert.ok(withObstacle(.4,4),'ein Stamm in 4 m Höhe');
  assert.ok(!withObstacle(.4,15),'über der Krone frei');
  assert.ok(withObstacle(5,30),'ein Fels von 5 m Halbmesser reicht bis 40 m');
  assert.ok(!withObstacle(5,48),'darüber frei');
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
