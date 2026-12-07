// The car in the sea: the boat as a further form of the player's car (boat-form.js), where
// there is water and how the boat moves on it (boat-physics.js, physics.js), and how the
// shape follows (boat.js).
import assert from 'node:assert/strict';
import {makePlayerCar,sportsForm,carMorphShader} from '../src/sports-car.js';
import {makeMorphState,formFloats,canonicalLeg} from '../src/engine/morph.js';
import {addBoatForm,buildBoat,boatLines,boatLamp,boatWave,boatSeam} from '../src/boat-form.js';
import {boatHull,boatSpec,waterDepth,waterLevel,waterLee,noLanding,stepBoat,placeBoat} from '../src/boat-physics.js';
import {mouth,quayPoint,jetties,slip,partAt,facePath,molePath,harbourShelter} from '../src/harbour.js';
import {makeLocations} from '../src/locations.js';
import {makeBoatControl,boatSeconds} from '../src/boat.js';
import {seaHeight} from '../src/sea.js';
import {shoreline} from '../src/regions.js';
import {makeCourse} from '../src/world.js';
import {resetVehicle,resetBoat,stepVehicle} from '../src/physics.js';
import {cliffRescue} from '../src/cliffs.js';
import {makeWheelDust,dustLimit} from '../src/wheel-dust.js';
import {cameraTarget} from '../src/camera.js';
import {M} from '../src/materials.js';

// ---- the form -------------------------------------------------------------------------
const car=makePlayerCar(),set=car.morph,count=car.count;
const boatForm=addBoatForm(car),boat=set.forms[boatForm],base=set.forms[0].records;
assert.equal(boat.name,'boat');assert.equal(set.index('boat'),boatForm);
assert.ok(boatForm>sportsForm,'das Boot kommt nach dem Sportwagen');
// After the car's own forms (rally, sports and the swarm it travels as), found by name.
assert.deepEqual(set.forms.map(f=>f.name),['rally','sports','swarm','boat']);
assert.equal(boat.records.length,count*formFloats,'ein Datensatz je Splat des Rallyewagens');
assert.equal(set.formBytes(boatForm),count*64,'64 Byte je Splat, keine Hinweise');
// Every rally splat has one partner at most, and every splat of the boat exactly one.
const seen=new Uint8Array(boat.shown);
let paired=0,gone=0,cones=0;
for(let i=0;i<count;i++){
  const b=boat.partner[i],k=i*formFloats,r=boat.records;
  for(let j=0;j<formFloats;j++)assert.ok(Number.isFinite(r[k+j]),`Splat ${i} Feld ${j}`);
  assert.equal(r[k+7],1,'alle Splats des Boots liegen im Rumpf (Typ 1, Paarung)');
  if(b>=0){
    assert.ok(b<boat.shown&&!seen[b],`Partner ${b} doppelt`);seen[b]=1;paired++;
    assert.ok(r[k+3]>0&&r[k+4]>0&&r[k+5]>0&&r[k+6]>0,'sichtbar');
    assert.ok(Math.abs(Math.hypot(r[k+8],r[k+9],r[k+10],r[k+11])-1)<1e-4,'Drehung normiert');
    for(let j=12;j<15;j++)assert.ok(r[k+j]>=0&&r[k+j]<=1,'Farbe im Bereich');
    assert.ok(r[k+1]<=boatLines.bow+.02&&r[k+1]>=boatLines.stern-.4&&Math.abs(r[k])<1.25&&r[k+2]>-.12&&r[k+2]<1.75,'im Boot');
  }else if(b===-1){gone++;assert.equal(r[k+3],0,'ohne Partner unsichtbar');assert.equal(r[k+4],0)}
  else{cones++;assert.ok(base[k+15]===M.headlampBeam||base[k+15]===M.brakeGlow,'nur Lichtkegel und Bremsglühen bleiben, was sie sind')}
}
assert.equal(paired,boat.shown,'jeder Splat des Boots hat genau einen Partner');
assert.equal(paired+gone+cones,count);
assert.ok(boat.shown>.97*count&&boat.shown<=count,`das Boot zeigt ${boat.shown} von ${count} Splats`);
// The boat is built to the hull the physics floats: length, beam, waterline.
{
  const hull=buildBoat(.03);
  let lo=[9,9,9],hi=[-9,-9,-9];
  for(const s of hull)for(let d=0;d<3;d++){lo[d]=Math.min(lo[d],s.p[d]);hi[d]=Math.max(hi[d],s.p[d])}
  assert.ok(Math.abs(hi[1]-boatLines.bow)<.03&&hi[1]-lo[1]>5.5&&hi[1]-lo[1]<6.5,'5,5 bis 6,5 m lang');
  assert.ok(hi[0]-lo[0]>1.9&&hi[0]-lo[0]<2.4,'rund 2 m breit (mit Fendern)');
  assert.equal(boatLines.waterline,boatHull.waterline);
  assert.ok(boatLines.sole>boatHull.waterline+.1,'der Cockpitboden liegt über der Wasserlinie');
  const kinds=new Set(hull.map(s=>s.kind));
  for(const kind of ['hull','deck','stripe','cockpit','helm','seat','glass','frame','hatch','bow','top','tail','flag','roundel1','roundel-1','lamp1','lamp-1','wheel0','wheel1','wheel2','wheel3'])
    assert.ok(kinds.has(kind),`Teil ${kind} fehlt`);
}
// Car and boat are paired slab by slab along the length (4 cm): the seam of the change
// stands in one plane across the vehicle, the car before it and the boat behind it, so
// between the car's ends a splat changes where it is, and none is wanted by both bodies at
// once. The boat's bow and stern reach out past the car: they are made of the car's splats
// that are left over, the ones under water first (they are hidden while the car wades).
{
  let mid=0,near=0,bow=0,bowLow=0,stern=0;
  for(let i=0;i<count;i++){
    if(boat.partner[i]<0)continue;
    const cy=base[i*formFloats+1],cz=base[i*formFloats+2],by=boat.records[i*formFloats+1];
    if(by>boatSeam.nose){bow++;if(cz<.34)bowLow++}
    else if(by<boatSeam.tail)stern++;
    else{mid++;if(Math.abs(cy-by)<=.0401)near++}
  }
  assert.ok(near>.72*mid,`zwischen den Wagenenden bleiben ${near} von ${mid} Splats in ihrer Scheibe`);
  assert.ok(bow>5000&&stern>6000,`Bug (${bow}) und Heck (${stern}) wachsen aus dem Wagen heraus`);
  assert.ok(bowLow>2000,`der Bug nimmt die Splats, die im Wasser stehen (${bowLow})`);
  assert.ok(boatSeam.bow>boatLines.bow&&boatSeam.stern<boatLines.stern-.3&&boatSeam.nose<2.2&&boatSeam.tail>-2.2,'die Naht läuft von vor dem Bug bis hinter die Flagge');
  // The windscreen is glass, seen from both sides; the shell is seen from outside only
  // (the sign of the rotation says which, render.js).
  let glass=0,both=0;
  for(let i=0;i<count;i++){
    if(boat.partner[i]<0)continue;
    const k=i*formFloats;
    if(boat.records[k+15]===M.screenGlass){glass++;assert.ok(boat.records[k+8]<0,'Glas ist von beiden Seiten zu sehen')}
    if(boat.records[k+8]<0)both++;
  }
  assert.ok(glass>800,`die Windschutzscheibe hat ${glass} Splats`);
  assert.ok(both<.08*boat.shown,'nur Glas und Flagge sind zweiseitig');
}
// The shader: boat uniforms, and wheels that are none in the other form leave their hubs.
for(const text of ['uniform int boatForm;','uniform vec2 boatLook;','float boatLocal=0.;','uniform vec3 wheelHubs[8];',
  'bool wheelA=s.w>=5.,wheelB=typeB>=5.;','if(morphFormB==boatForm&&morphFormA!=swarmForm&&!cone){','boatStow(p.xyz,q,s.xyz,p2.w,boatStowed);','void boatStow('])
  assert.ok(carMorphShader.includes(text),`im Shader fehlt: ${text}`);
assert.ok(boatLamp[1]>1&&boatLamp[2]>1,'der Suchscheinwerfer steht auf dem Vordeck');
assert.ok(boatWave.direction[1]<0,'die Welle läuft vom Bug zum Heck');

// ---- the sea on the CPU -----------------------------------------------------------------
{
  let calm=0,rough=0,n=0;
  for(let y=-400;y<=900;y+=130)for(let t=0;t<30;t+=1.7){
    const shore=shoreline(y);
    assert.equal(seaHeight(shore-5,y,t,0),0,'an Land steht kein Wasser');
    assert.ok(Math.abs(seaHeight(shore+.5,y,t,1))<.05,'am Ufer läuft die See aus');
    const a=seaHeight(shore+200,y,t,0),b=seaHeight(shore+200,y,t,1);
    assert.ok(Number.isFinite(a)&&Math.abs(a)<.9&&Math.abs(b)<2.2,'Wellenhöhe im Rahmen');
    calm+=a*a;rough+=b*b;n++;
  }
  assert.ok(Math.sqrt(rough/n)>1.6*Math.sqrt(calm/n),'im Gewitter geht die See höher');
  // The slope given with the height is the slope of the height.
  const out=[0,0,0],x=shoreline(100)+180;
  seaHeight(x,100,7,0,2.25,out);
  const dx=(seaHeight(x+.05,100,7,0)-seaHeight(x-.05,100,7,0))/.1;
  assert.ok(Math.abs(dx-out[1])<.03,`Neigung ${out[1]} gegen ${dx}`);
}

// ---- where there is water ---------------------------------------------------------------
const route=makeCourse();
route.seaClock=12;route.seaRough=0;
const Y=170,shore=shoreline(Y);   // the open beach north of the harbour
assert.ok(waterDepth(route,shore-10,Y)<=0,'am Strand ist kein Wasser');
assert.ok(waterDepth(route,300,-200)<=0&&waterDepth(route,-500,400)<=0,'im Land ist kein Wasser');
assert.ok(waterDepth(route,shore+3,Y)>.1&&waterDepth(route,shore+3,Y)<boatHull.launchDepth,'flaches Wasser am Ufer');
assert.ok(waterDepth(route,shore+12,Y)>boatHull.launchDepth,'12 m draußen trägt es');
assert.ok(waterDepth(route,shore+200,Y)>2.5,'draußen ist es tief');
// A further water body joins by a function, not by coordinates in the physics.
{
  const basin=(x,y)=>Math.hypot(x-300,y+200)<30?route.surface(x,y)+2:null;
  route.waters=[basin];
  assert.ok(Math.abs(waterDepth(route,300,-200)-2)<1e-9,'ein Becken zählt als Wasser');
  assert.equal(waterLevel(route,300,-200),route.surface(300,-200)+2);
  assert.ok(waterDepth(route,shore+200,Y)>2.5,'das Meer bleibt');
  delete route.waters;
}

// ---- driving: into the sea, on it, and back onto the beach --------------------------------
const hz=120;
function drive(v,seconds,input,each=null){
  for(let k=0;k<Math.round(seconds*hz);k++){
    route.seaClock+=1/hz;
    stepVehicle(v,typeof input==='function'?input(v):input,route,1/hz);
    each?.(v,k/hz);
  }
}
const floatLevel=v=>{
  const s=Math.sin(v.angle),c=Math.cos(v.angle),H=boatHull;
  return (waterLevel(route,v.x+s*H.bow,v.y+c*H.bow)+waterLevel(route,v.x+s*H.stern,v.y+c*H.stern)+waterLevel(route,v.x-c*H.half,v.y+s*H.half)
    +waterLevel(route,v.x+c*H.half,v.y-s*H.half)+2*waterLevel(route,v.x,v.y))/6-H.waterline;
};
// The car drives down the beach into the sea: it floats up where the water reaches its hubs
// and is not fetched back.
const v={headlights:false};
resetVehicle(v,route,{x:shore-20,y:Y,angle:Math.PI/2});
assert.equal(v.afloat,false);
let launchedAt=null;
drive(v,6,{gas:true,steer:0},(v)=>{if(v.afloat&&launchedAt==null)launchedAt={x:v.x,depth:waterDepth(route,v.x,v.y),z:v.z,level:floatLevel(v)}});
assert.ok(v.afloat,'im Meer schwimmt der Wagen');
assert.equal(v.recovered,false,'niemand holt ihn zurück');
assert.ok(launchedAt.depth>boatHull.launchDepth&&launchedAt.depth<boatHull.launchDepth+.6,`er schwimmt bei ${launchedAt.depth.toFixed(2)} m Wassertiefe auf`);
assert.ok(Math.abs(launchedAt.z-launchedAt.level)<.45,'ohne Sprung in der Höhe');
assert.ok(v.x>shore+30,'und fährt weiter hinaus');
assert.equal(v.surface,'Water');
assert.ok(v.load.every(l=>l===0),'die Räder tragen nicht mehr');

// The boat floats at the surface: it follows the water under it, in calm and rough sea.
for(const rough of [0,1]){
  const b={};
  route.seaRough=rough;
  resetBoat(b,route,{x:shore+220,y:Y+40*rough,angle:.4});
  assert.ok(b.afloat&&b.placed);
  let worst=0,tilt=0;
  drive(b,25,{},(b)=>{worst=Math.max(worst,Math.abs(b.z-floatLevel(b)));tilt=Math.max(tilt,Math.abs(b.pitch),Math.abs(b.roll))});
  assert.ok(worst<(rough?.5:.2),`bei Seegang ${rough} bleibt der Rumpf an der Oberfläche (größter Abstand ${worst.toFixed(2)} m)`);
  assert.ok(tilt>(rough?.06:.01)&&tilt<(rough?.6:.25),`er stampft und rollt mit den Wellen (${tilt.toFixed(3)} rad)`);
  assert.ok(Math.hypot(b.x-shore-220,b.y-Y-40*rough)<3,'ohne Gas bleibt er, wo er ist');
}
route.seaRough=0;

// Handling: it gathers way slowly, planes, keeps its way, turns wider the faster it goes,
// leans into the turn, lifts its bow over the hump, and goes astern.
{
  const b={};
  resetBoat(b,route,{x:shore+150,y:Y,angle:Math.PI/2});
  drive(b,1.5,{gas:true});
  assert.ok(b.speed>1&&b.speed<7,`nach 1,5 s erst ${b.speed.toFixed(1)} m/s: das Boot hat Masse`);
  let hump=0;
  drive(b,16,{gas:true},(b)=>{if(b.speed>4&&b.speed<7)hump=Math.max(hump,b.pitch)});
  const top=b.speed;
  assert.ok(top>14&&top<19,`Höchstfahrt ${top.toFixed(1)} m/s`);
  assert.ok(b.plane>.95,'es gleitet');
  assert.ok(hump>.06,'beim Angleiten hebt sich der Bug');
  const from={x:b.x,y:b.y};
  drive(b,6,{});
  assert.ok(b.speed>4&&b.speed<top-3,`ohne Gas läuft es aus (${b.speed.toFixed(1)} m/s nach 6 s)`);
  assert.ok(Math.hypot(b.x-from.x,b.y-from.y)>40,'und gleitet weit');
  // Turning circles at slow and at full speed.
  const circle=(speed,power)=>{
    const c={};
    resetBoat(c,route,{x:shore+400,y:Y,angle:Math.PI/2});
    c.vx=speed;
    drive(c,8,{power,steer:0});
    drive(c,5,{power,steer:1});
    let roll=0,slide=0;
    drive(c,4,{power,steer:1},(c)=>{roll+=c.roll;slide+=(c.vx*Math.cos(c.angle)-c.vy*Math.sin(c.angle))});
    return {radius:Math.abs(c.speed/c.yawRate),yaw:c.yawRate,roll:roll/480,slide:slide/480,speed:c.speed};
  };
  const slow=circle(3,.12),fast=circle(14,1);
  assert.ok(slow.yaw>0&&fast.yaw>0,'Ruder nach Steuerbord dreht nach Steuerbord');
  assert.ok(slow.radius>4&&slow.radius<25,`langsam dreht es eng (${slow.radius.toFixed(1)} m)`);
  assert.ok(fast.radius>1.8*slow.radius,`schnell weiter (${fast.radius.toFixed(1)} m)`);
  assert.ok(fast.roll<-.1,'es legt sich in die Kurve');
  assert.ok(fast.slide<-.2,'und driftet nach außen');
  // Astern.
  const a={};
  resetBoat(a,route,{x:shore+150,y:Y,angle:Math.PI/2});
  drive(a,8,{brake:true});
  assert.ok(a.speed<-1.5&&a.speed>-6,`rückwärts ${a.speed.toFixed(1)} m/s`);
}

// The beach. Drifting onto it, the boat grounds softly and stays a boat; it never climbs dry land.
{
  const b={};
  resetBoat(b,route,{x:shore+9,y:Y,angle:-Math.PI/2});
  b.vx=-.9;
  let highest=-9,west=1e9;
  drive(b,12,{},(b)=>{highest=Math.max(highest,b.z-floatLevel(b));west=Math.min(west,b.x)});
  assert.ok(b.afloat,'ohne Fahrt bleibt es ein Boot');
  assert.ok(b.aground>0||b.groundSpeed<.5,'es sitzt auf oder liegt still');
  assert.ok(west>shore-1,'es kommt nicht aufs Trockene');
  assert.ok(highest<boatSpec.climb+.1,'und wird nicht den Strand hinaufgehoben');
  // With the throttle held it runs up and the car takes over.
  drive(b,3,{gas:true});
  assert.equal(b.afloat,false,'mit Gas wird es am Strand wieder zum Wagen');
}
// With way on, the keel runs onto the sand and the car drives on up the beach.
{
  const b={};
  resetBoat(b,route,{x:shore+30,y:Y,angle:-Math.PI/2});
  b.vx=-6;
  let landed=null;
  drive(b,9,{gas:true},(b,t)=>{if(!b.afloat&&landed==null)landed={t,x:b.x,speed:b.groundSpeed,z:b.z,ground:route.surface(b.x,b.y)}});
  assert.ok(landed,'das Boot läuft auf');
  assert.ok(landed.x>shore-3&&landed.x<shore+8,`in der Brandungszone (${(landed.x-shore).toFixed(1)} m vor der Uferlinie)`);
  assert.ok(landed.z-landed.ground<.5,'die Räder stehen fast auf dem Grund');
  assert.equal(b.afloat,false);assert.equal(b.recovered,false);
  assert.ok(b.x<shore-15,'der Wagen fährt den Strand hinauf');
  assert.ok(b.load.some(l=>l>0),'auf seinen Rädern');
}
// Far out the boat is brought back; a car that falls from the sea cliffs into deep water floats.
{
  const b={};
  resetBoat(b,route,{x:shoreline(Y)+boatHull.offshore[1]+5,y:Y,angle:Math.PI/2});
  drive(b,.1,{});
  assert.equal(b.afloat,false);assert.equal(b.recovered,'Boat brought back to shore');
  let spot=null;
  for(let y=540;y<1260&&!spot;y+=20)for(let off=6;off<60&&!spot;off+=3){
    const x=shoreline(y)+off;
    if(cliffRescue(x,y,0)&&waterDepth(route,x,y)>1)spot={x,y};
  }
  assert.ok(spot,'vor den Klippen gibt es tiefes Wasser');
  const c={};
  resetVehicle(c,route,{x:spot.x,y:spot.y,angle:Math.PI/2});
  c.z=3;c.vz=-2;c.recovered=false;
  drive(c,3,{});
  assert.ok(c.afloat,'wer von der Klippe ins tiefe Wasser fällt, schwimmt');
  assert.equal(c.recovered,false);
  // The foot of a cliff is no beach: the boat stays a boat there.
  drive(c,6,{gas:true,steer:0},(c)=>{c.angle=-Math.PI/2});
  assert.ok(c.afloat,'am Klippenfuß landet das Boot nicht');
}

// ---- the shape follows -------------------------------------------------------------------
for(const land of [0,sportsForm]){
  const shape=makeMorphState({form:land,seconds:1.2}),control=makeBoatControl(shape,{sports:sportsForm});
  control.attach(boatForm);
  const w={};
  resetVehicle(w,route,{x:shore-20,y:Y,angle:Math.PI/2});
  const frame=(input)=>{
    for(let k=0;k<2;k++){route.seaClock+=1/hz;stepVehicle(w,input,route,1/hz)}
    control.step(w).shape.step(1/60);
    w.morph=control.sportsShare();w.boat=control.share();
  };
  frame({});
  assert.equal(shape.form,land,'an Land bleibt der Wagen, was er war');
  let started=null,ended=null,t=0;
  for(;t<8;t+=1/60){
    frame({gas:true});
    if(w.afloat&&started==null){
      started=t;
      const leg=canonicalLeg(shape.leg());
      assert.deepEqual([leg.a,leg.b],[land,boatForm],'der Wagen fließt aus seiner Form ins Boot');
      assert.equal(shape.leg().wave,boatWave);
    }
    if(started!=null&&ended==null){
      assert.equal(w.morph,land===sportsForm?1:0,'der Anteil des Sportwagens springt nicht');
      if(shape.form===boatForm)ended=t;
    }
  }
  assert.ok(Math.abs(ended-started-boatSeconds.launch)<.06,`die Verwandlung dauert ${(ended-started).toFixed(2)} s`);
  assert.ok(boatSeconds.launch>=1.2&&boatSeconds.launch<=1.6&&boatSeconds.land>=1.2&&boatSeconds.land<=1.6);
  assert.equal(control.land,land);assert.ok(control.boating);assert.equal(w.boat,1);
  // Back to the beach: the car it was returns.
  const home=()=>{let e=-Math.PI/2-w.angle;e=Math.atan2(Math.sin(e),Math.cos(e));return {gas:true,steer:Math.max(-1,Math.min(1,2*e))}};
  for(t=0;t<40&&w.afloat;t+=1/60)frame(home());
  assert.equal(w.afloat,false,'zurück am Strand');
  assert.equal(shape.goal,land,'wird das Boot wieder der Wagen, der es war');
  for(t=0;t<2;t+=1/60)frame({});
  assert.equal(shape.form,land);assert.equal(w.boat,0);
  assert.equal(w.morph,land===sportsForm?1:0);
}
// Afloat, the choice of the car for the land can be changed; a reset sets the car down as a car.
{
  const shape=makeMorphState({form:0}),control=makeBoatControl(shape,{sports:sportsForm});
  control.attach(boatForm);
  const w={};
  resetBoat(w,route,{x:shore+100,y:Y,angle:0});
  control.step(w);
  assert.equal(shape.form,boatForm,'ein Start auf dem Wasser zeigt gleich das Boot');
  assert.equal(control.choose(),sportsForm);assert.equal(control.land,sportsForm);
  assert.equal(control.sportsShare(),1);
  resetVehicle(w,route,{x:shore-30,y:Y,angle:0});
  control.step(w);
  assert.equal(shape.form,sportsForm,'nach dem Zurücksetzen steht der gewählte Wagen da');
  assert.equal(w.afloat,false);
}

// ---- wake and spray come from the fixed pool ---------------------------------------------
{
  const dust=makeWheelDust(()=>[.5,.4,.3]),b={};
  resetBoat(b,route,{x:shore+150,y:Y,angle:Math.PI/2});
  const level=(x,y)=>waterLevel(route,x,y);
  let most=0;
  for(let i=0;i<60*14;i++){
    for(let k=0;k<2;k++){route.seaClock+=1/hz;stepVehicle(b,{gas:true},route,1/hz)}
    dust.emitWake(b,1/60,level);dust.step(1/60,level);
    const packed=dust.pack();
    most=Math.max(most,packed.count);
    assert.ok(packed.count<=dustLimit);
  }
  assert.ok(most>300,`bei voller Fahrt zieht das Boot Kielwasser (${most} Teilchen)`);
  console.log('wake pieces at full speed',most);
  assert.ok(most<dustLimit-100,'und lässt im Vorrat Platz');
  const {count:n,records}=dust.pack();
  let foam=0,broad=0,streaks=0,sheet=0;
  for(let i=0;i<n;i++){
    assert.equal(Math.floor(records[16*i+15]),M.wheelDust,'alles aus dem Teilchenvorrat');
    assert.ok(records[16*i+15]>M.wheelDust,'afloat, alles ist Wasser');
    const over=records[16*i+2]-level(records[16*i],records[16*i+1]);
    // Foam is flat and lies on the water (the ridge of the bow wave a hand above it); drops fly.
    const flat=records[16*i+6]===Math.fround(.012);
    if(flat){foam++;assert.ok(over>.02&&over<.20,`Schaum liegt auf dem Wasser (${over.toFixed(3)})`)}
    else assert.ok(over>-.2&&over<2.5,'Gischt fliegt über dem Wasser');
    // Foam lies in soft pieces of up to a metre, never in plates; water in the air is small,
    // and what is nearly opaque of it is a thin streak.
    assert.ok(records[16*i+4]<=(flat?.5501:.2201)&&records[16*i+5]<=(flat?.3401:.2001),`Stück ${records[16*i+4].toFixed(3)} x ${records[16*i+5].toFixed(3)}`);
    if(flat){if(records[16*i+4]>.3){broad++;assert.ok(records[16*i+3]<=.63,'breiter Schaum bleibt durchscheinend')}}
    else{if(records[16*i+3]>.63){assert.ok(records[16*i+5]<=.03,'deckende Gischt ist ein dünner Strich');streaks++}else if(records[16*i+3]>.2)sheet++}
    // (Water in the air is marked apart from foam: the renderer gives it more say, render.js.)
    assert.equal(records[16*i+15],M.wheelDust+(flat?.5:.75));
  }
  assert.ok(foam>200,'Schaum im Kielwasser');
  assert.ok(broad>60,`breite Schaumstücke bilden Rücken und Bahn (${broad})`);
  assert.ok(streaks>10&&sheet>60,`die Gischtfahne an der Kimm: ${sheet} Stücke, ${streaks} Striche`);
  // At rest nearly nothing.
  const still=makeWheelDust(()=>[.5,.4,.3]),r={};
  resetBoat(r,route,{x:shore+150,y:Y,angle:0});
  for(let i=0;i<300;i++){still.emitWake(r,1/60,level);still.step(1/60,level)}
  assert.ok(still.pack().count<40,'in Ruhe schwappt es nur');
}

// ---- the camera keeps above the water ------------------------------------------------------
{
  const b={};
  resetBoat(b,route,{x:shore+150,y:Y,angle:1});
  b.boat=1;
  for(const mode of [0,1,2]){
    const {eye,target}=cameraTarget({vehicle:b,mode,follow:b.angle,radius:5.8,spawn:{x:0,y:0,angle:0},route});
    assert.ok(eye.every(Number.isFinite)&&target.every(Number.isFinite));
    assert.ok(eye[2]>waterLevel(route,eye[0],eye[1])+.5,`Kamera ${mode} über dem Wasser`);
  }
}
// ---- fast travel from the water (fast-travel.js, as main.js drives it) ---------------------
// The boat dissolves into the swarm; the destination is on land, so the car the boat was
// arrives there, never the boat; while the swarm is under way neither the launch nor the
// landing runs.
{
  const {makeFastTravel,swarmName}=await import('../src/fast-travel.js');
  const swarm=car.morph.index(swarmName);
  assert.ok(swarm>=0&&swarm!==boatForm);
  for(const land of [0,sportsForm]){
    const shape=makeMorphState({form:land,seconds:1.2}),control=makeBoatControl(shape,{sports:sportsForm});
    control.attach(boatForm);
    const w={};
    resetVehicle(w,route,{x:shore-20,y:Y,angle:Math.PI/2});
    const frame=(input)=>{
      for(let k=0;k<2;k++){route.seaClock+=1/hz;stepVehicle(w,input,route,1/hz)}
      control.step(w).shape.step(1/60);
    };
    for(let t=0;t<8;t+=1/60)frame({gas:true});
    assert.ok(w.afloat&&control.boating&&shape.form===boatForm,'das Boot fährt');
    assert.equal(control.land,land);
    const dest={x:shore-80,y:Y,angle:0};
    const travel=makeFastTravel({shape,swarm,place(p){resetVehicle(w,route,p);return p}});
    // main.js: the car the boat becomes ashore is what arrives.
    const home=control.boating?control.land:-1;
    travel.go(dest,w);
    assert.ok(travel.active,'die Reise beginnt auf dem Wasser');
    if(home>=0)travel.home=home;
    assert.equal(shape.goal,swarm,'das Boot löst sich in den Schwarm auf');
    assert.equal(canonicalLeg(shape.leg()).a,Math.min(boatForm,swarm));
    assert.equal(control.boating,false,'unterwegs gilt es nicht als Boot');
    let steps=0;
    for(;travel.active&&steps<60*40;steps++){
      shape.step(1/60);travel.step(1/60);
      assert.notEqual(shape.goal,boatForm,'unterwegs wird nichts wieder zum Boot');
    }
    assert.equal(travel.active,false,'die Reise endet');
    assert.equal(shape.form,land,'am Ziel steht der Wagen, der das Boot an Land wäre');
    assert.equal(w.afloat,false,'und er steht an Land');
    assert.ok(Math.hypot(w.x-dest.x,w.y-dest.y)<1);
    // Driving on: it stays that car.
    for(let t=0;t<2;t+=1/60){frame({});assert.equal(shape.goal,land);assert.equal(w.afloat,false)}
    assert.equal(control.boating,false);
  }
}
// ---- the harbour Puerto del Faro (harbour.js, route.harbour) -------------------------------
{
  const harbour=route.harbour,run=(b,input,seconds,each)=>{for(let i=0;i<hz*seconds;i++){route.seaClock+=1/hz;stepVehicle(b,input,route,1/hz);each?.(b)}};
  route.seaRough=0;
  const inward=[mouth[0]-.8*25,mouth[1]-.6*25],outside=[mouth[0]+.8*60,mouth[1]+.6*60];
  // Water: the dredged basin behind the old shoreline is water to float in, the stone is not.
  assert.ok(waterDepth(route,...inward)>1.5,'im Becken ist tiefes Wasser');
  {const q=quayPoint(30,3);assert.ok(waterDepth(route,q.x,q.y)<0,'der Kai ist kein Wasser')}
  {const j=jetties[0],q=quayPoint(j.s,-10);assert.ok(waterDepth(route,q.x,q.y)<0,'ein Steg ist kein Wasser')}
  // Behind the mole the sea lies calm: the same lee as the shader's (harbourShelter).
  assert.ok(Math.abs(waterLee(route,...inward)-harbourShelter(...inward))<.03&&waterLee(route,...inward)>.6&&waterLee(route,...outside)<.05,'der Schutz der Mole');
  assert.equal(waterLee({},...inward),0,'ohne Hafen kein Schutz');
  const heave=at=>{
    const b={};resetBoat(b,route,{x:at[0],y:at[1],angle:0});
    let lo=9,hi=-9,roll=0;
    run(b,{},12,b=>{lo=Math.min(lo,b.z);hi=Math.max(hi,b.z);roll=Math.max(roll,Math.abs(b.roll))});
    assert.ok(b.afloat);
    return [hi-lo,roll];
  };
  const [calm,calmRoll]=heave(inward),[open,openRoll]=heave(outside);
  assert.ok(calm<.25&&calm<.4*open&&calmRoll<.5*openRoll,`im Becken liegt das Boot ruhig (${calm.toFixed(2)} m gegen ${open.toFixed(2)} m draußen)`);
  // Collisions: at 17 m/s at stone, timber, a moored hull, a buoy and a pile. No part of the
  // hull is ever inside any of them, the way is lost, the boat stays a boat and on the water,
  // and it backs off again.
  const hull=[2.25,1.35,.4,-.6,-1.65];
  const ram=(name,from,to,slowest=6)=>{
    const angle=Math.atan2(to[0]-from[0],to[1]-from[1]),b={};
    resetBoat(b,route,{x:from[0],y:from[1],angle});
    b.vx=Math.sin(angle)*17;b.vy=Math.cos(angle)*17;
    let inside=0,least=99,closest=1e9;
    run(b,{gas:true},5,b=>{
      const s=Math.sin(b.angle),c=Math.cos(b.angle);
      for(const o of hull){const k=harbour.solid(b.x+s*o,b.y+c*o,0);if(k&&k!=='slip')inside++}
      least=Math.min(least,Math.hypot(b.vx,b.vy));closest=Math.min(closest,Math.hypot(b.x-to[0],b.y-to[1]));
      assert.ok(b.afloat,`${name}: das Boot bleibt ein Boot`);
      assert.ok(b.z<.1&&Math.abs(b.pitch)<.2&&Math.abs(b.roll)<.35,`${name}: es bleibt auf dem Wasser`);
    });
    assert.equal(inside,0,`${name}: nichts vom Rumpf steckt im Hindernis`);
    assert.ok(least<slowest,`${name}: der Stoß nimmt die Fahrt (${least.toFixed(1)} m/s)`);
    assert.ok(closest>.3,`${name}: nicht hindurch`);
    const x=b.x,y=b.y;
    run(b,{brake:true},4);
    assert.ok(Math.hypot(b.x-x,b.y-y)>1,`${name}: es kommt wieder frei`);
    return b;
  };
  const q=quayPoint(30,0),j=jetties[0],jq=quayPoint(j.s);
  ram('Kaimauer',[q.x+q.nx*30+q.tx*25,q.y+q.ny*30+q.ty*25],[q.x,q.y]);
  ram('Steg von der Seite',[jq.x+jq.nx*12+jq.tx*22,jq.y+jq.ny*12+jq.ty*22],[jq.x+jq.nx*12,jq.y+jq.ny*12]);
  ram('Stegkopf',[jq.x+jq.nx*(j.len+30),jq.y+jq.ny*(j.len+30)],[jq.x+jq.nx*j.len,jq.y+jq.ny*j.len]);
  {const m=molePath.at(100);ram('Mole',[m.x-m.nx*30,m.y-m.ny*30],[m.x,m.y])}
  for(const kind of ['hull','buoy','pile']){
    // One with free water on some side.
    let done=false;
    for(const h of harbour.hazards){
      if(h.kind!==kind||done)continue;
      const mx=(h.x0+h.x1)/2,my=(h.y0+h.y1)/2;
      for(let a=0;a<8&&!done;a++){
        const dx=Math.cos(a*Math.PI/4),dy=Math.sin(a*Math.PI/4);
        let free=true;
        for(let d=h.r+1.2;d<=26&&free;d+=.5)free=!harbour.solid(mx+dx*d,my+dy*d,1)&&!!harbour.water(mx+dx*d,my+dy*d,route.ground(mx+dx*d,my+dy*d));
        if(free){ram(kind,[mx+dx*24,my+dy*24],[mx,my],kind==='hull'?9:6);done=true}
      }
    }
    assert.ok(done,`kein freies ${kind} gefunden`);
  }
  // Out through the entrance at full throttle without touching anything.
  {
    const b={};resetBoat(b,route,{x:inward[0],y:inward[1],angle:Math.atan2(.8,.6)});
    let touched=0;
    run(b,{gas:true},8,b=>{if(harbour.solid(b.x,b.y,.8))touched++});
    assert.ok(touched===0&&b.speed>10,'durch die Einfahrt hinaus');
    assert.ok(Math.hypot(b.x-mouth[0],b.y-mouth[1])>40,'und ein Stück hinaus auf die See');
  }
  // The slipway: down it the car floats up, up it the boat grounds and is the car again.
  {
    const p=quayPoint(slip.s,6),car={};
    resetVehicle(car,route,{x:p.x,y:p.y,angle:Math.atan2(p.nx,p.ny)});
    let at=null,message=null;
    run(car,{gas:true},5,c=>{if(c.afloat&&at==null)at=facePath.locate(c.x,c.y).off;if(c.recovered)message=c.recovered});
    assert.ok(car.afloat&&message===null,'die Slipanlage hinunter schwimmt das Auto auf');
    assert.ok(at>1&&at<slip.out+2,`am Fuß der Slipanlage (${at?.toFixed(1)} m vor der Kante)`);
    const o=quayPoint(slip.s,-22),b={};
    resetBoat(b,route,{x:o.x,y:o.y,angle:Math.atan2(-o.nx,-o.ny)});
    let landed=null;
    run(b,{gas:true},6,c=>{if(!c.afloat&&!landed)landed={part:partAt(c.x,c.y),off:facePath.locate(c.x,c.y).off}});
    assert.ok(landed&&landed.part==='slip'&&landed.off>-1&&landed.off<slip.out,`das Boot läuft auf die Slipanlage auf (${JSON.stringify(landed)})`);
    assert.ok(!b.afloat&&!b.recovered&&b.z>1,'und fährt als Auto auf den Kai');
  }
  // No car stands up out of the boat on stone or timber, however long the throttle is held against it.
  {
    const q=quayPoint(80,0),b={};
    resetBoat(b,route,{x:q.x+q.nx*14,y:q.y+q.ny*14,angle:Math.atan2(-q.nx,-q.ny)});
    run(b,{gas:true},12,b=>assert.ok(b.afloat&&b.z<.1,'an der Kaimauer wird das Boot kein Auto'));
    assert.ok(noLanding(route,q.x-q.nx*3,q.y-q.ny*3)&&noLanding(route,jq.x+jq.nx*10,jq.y+jq.ny*10),'Kai und Steg sind kein Landeplatz');
    const sp=quayPoint(slip.s,-2);
    assert.ok(!noLanding(route,sp.x,sp.y)&&!noLanding(route,shoreline(170)-1,170)&&!noLanding({},q.x,q.y),'Slipanlage und Strand sind es');
  }
  // Fast travel to the harbour sets a car on the quay, also from the water.
  {
    const place=makeLocations(route).locations.find(l=>l.name==='Puerto del Faro'),b={};
    resetBoat(b,route,{x:inward[0],y:inward[1],angle:0});
    resetVehicle(b,route,place);
    run(b,{},2);
    assert.ok(!b.afloat&&partAt(b.x,b.y)==='apron'&&b.z>1.5&&!b.recovered,'Schnellreise nach Puerto del Faro: ein Auto auf dem Kai');
  }
}
console.log('boat ok');
