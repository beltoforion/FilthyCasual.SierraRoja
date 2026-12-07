import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,makeGround,elevation} from '../src/world.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';
import {M} from '../src/materials.js';
import {shoreline,coastRoad} from '../src/regions.js';
import {zoneAt} from '../src/zones.js';
import {makeCoverTile,coverLevels} from '../src/ground-cover.js';
import {makeLocations} from '../src/locations.js';
import {quayLevel,moleLevel,mole,molePath,facePath,pierPath,lighthouseAt,pierHead,moleHeight,jetties,slip,deckAt,partAt,basinInside,
  harbourShelter,harbourBoats,harbourBuoys,harbourFloats,harbourCode,harbourKinds,quayPoint,basinRim,mouth,harbourShader,harbourBasinShader,harbourLamps,hutLamp,harbourLighting} from '../src/harbour.js';

// Puerto del Faro: a mole from the shore out into the sea with the lighthouse
// on its head, a quay, a pier, jetties and boats. The stone carries a car; a car
// that leaves it for the water is put back on it.
const route=makeCourse(),land=makeLandscape(route),harbour=route.harbour;
const drive={gas:true,brake:false,steer:0,hand:false},idle={gas:false,brake:false,steer:0,hand:false};

// ---- The plan ----
assert.ok(molePath.len>120&&molePath.len<220,`die Mole ist ${molePath.len.toFixed(0)} m lang`);
const offshore=lighthouseAt.x-shoreline(lighthouseAt.y);
assert.ok(offshore>50,`der Leuchtturm steht ${offshore.toFixed(0)} m vor dem Strand im Meer`);
assert.ok(elevation(lighthouseAt.x+mole.head+12,lighthouseAt.y)< -1,'vor dem Molenkopf ist tiefes Wasser');
{
  // The mole bends: its first leg runs out from the shore, its last along it.
  const a=molePath.at(5),b=molePath.at(molePath.len-5),turn=Math.acos(a.tx*b.tx+a.ty*b.ty)*180/Math.PI;
  assert.ok(turn>40&&turn<110,`die Mole knickt um ${turn.toFixed(0)}°`);
  const gap=Math.hypot(basinRim.find(p=>Math.hypot(p[0]-lighthouseAt.x,p[1]-lighthouseAt.y)<mole.head+.1&&p[1]>lighthouseAt.y+5)[0]-pierHead.x,0);
  assert.ok(gap>8,'die Einfahrt ist offen');
  const width=2*Math.hypot(mouth[0]-pierHead.x,mouth[1]-pierHead.y)-2*4.6;
  assert.ok(width>10&&width<40,`die Einfahrt ist schmal (${width.toFixed(0)} m)`);
}
assert.ok(harbourBoats.length>=6&&harbourBoats.length<=12,'sechs bis zwölf Boote');
assert.ok(new Set(harbourBoats.map(b=>b.hull)).size>=6,'in vielen Farben');
assert.ok(harbourBoats.some(b=>b.kind==='sail')&&harbourBoats.some(b=>b.kind==='fisher'),'Fischerboote und Segelboote');
for(const b of harbourBoats){
  assert.equal(deckAt(b.x,b.y),null,'kein Boot steht auf dem Kai');
  assert.ok(basinInside(b.x,b.y)>-1,'alle Boote liegen im Becken');
  assert.ok(elevation(b.x,b.y)< -1.5,'und haben Wasser unter dem Kiel');
}
assert.ok(harbourBuoys.length>=4);
assert.ok(harbourShader.includes(`harbourFloats[${harbourFloats.length}]`)&&harbourBasinShader.includes(`harbourRim[${basinRim.length}]`));

// ---- Calm water behind the mole, the swell outside ----
assert.ok(harbourShelter(730,30)>.9,'im Becken ist das Wasser ruhig');
assert.equal(harbourShelter(lighthouseAt.x+25,lighthouseAt.y-30),0,'draußen läuft die Dünung');
assert.ok(harbourShelter(...mouth)<.3,'in der Einfahrt läuft sie ein Stück herein');
assert.equal(harbourShelter(690,-200),0);
assert.equal(basinInside(0,0),-99);

// ---- The lane: on the maps, from the coast road to the lighthouse ----
const lane=route.roads.find(r=>r.lane?.name==='Muelle del Faro');
assert.ok(lane&&lane.lane.kind==='paved'&&lane.lane.deck,'der Weg über die Mole gehört zum Straßennetz');
{
  const start=lane.at(0),end=lane.at(lane.length);
  assert.ok(Math.abs(start.x-coastRoad(start.y))<.6,'er zweigt von der Küstenstraße ab');
  const reach=Math.hypot(end.x-lighthouseAt.x,end.y-lighthouseAt.y);
  assert.ok(reach>6&&reach<16,'und endet auf dem Wendeplatz vor dem Leuchtturm');
  for(let s=1;s<lane.length;s+=1){
    const a=lane.at(s-1),b=lane.at(s+1);
    assert.ok(Math.abs(route.surface(b.x,b.y)-route.surface(a.x,a.y))/2<.12,'Steigung des Molenwegs bei '+s.toFixed(0)+' m');
    if(s>30)assert.ok(route.surface(a.x,a.y)>=quayLevel-.01,'der Weg liegt auf dem Stein bei '+s.toFixed(0)+' m');
  }
  // It is no road on the ground: the ground cover and the grades do not know it.
  const mid=lane.at(lane.length*.6);
  assert.ok(route.nearest(mid.x,mid.y).road!==lane);
}
// The turning space round the lighthouse is wider than the car's turning circle.
assert.ok(mole.head-mole.parapet-2.98>6);

// ---- Solid stone: decks, and the ground under them untouched ----
assert.equal(deckAt(lighthouseAt.x+5,lighthouseAt.y+4),moleLevel);
assert.equal(route.surface(lighthouseAt.x-6,lighthouseAt.y),moleLevel);
for(const j of jetties){
  const p=quayPoint(j.s);
  assert.equal(route.surface(p.x+p.nx*(j.len-1),p.y+p.ny*(j.len-1)),quayLevel,'die Stege tragen');
  assert.equal(deckAt(p.x+p.nx*(j.len+1),p.y+p.ny*(j.len+1)),null);
}
{
  const p=quayPoint(slip.s);
  assert.ok(route.surface(p.x-p.nx*5,p.y-p.ny*5)<quayLevel-.5&&route.surface(p.x-p.nx*5,p.y-p.ny*5)>.4,'die Slipanlage fällt zum Wasser ab');
  assert.ok(route.surface(p.x+p.nx*4,p.y+p.ny*4)<0,'und läuft unter Wasser weiter');
}
// The decks are in route.surface, not in the ground the cover is drawn on.
assert.ok(route.ground(lighthouseAt.x-6,lighthouseAt.y)< -1.5&&route.ground(lighthouseAt.x-6,lighthouseAt.y)===elevation(lighthouseAt.x-6,lighthouseAt.y));
// A car stands on the mole and on the head; the open sea's rule (back to the beach) leaves it alone.
for(const [x,y,z] of [[lighthouseAt.x-6,lighthouseAt.y,moleLevel],[molePath.at(110).x,molePath.at(110).y,moleLevel],[quayPoint(40,8).x,quayPoint(40,8).y,quayLevel]]){
  const car={};resetVehicle(car,route,{x,y,angle:0});
  for(let i=0;i<120*2;i++)stepVehicle(car,idle,route,1/120);
  assert.ok(!car.recovered,'das Auto bleibt stehen, wo es steht');
  assert.ok(Math.abs(car.z-z)<.12&&Math.hypot(car.x-x,car.y-y)<.5,`es steht auf dem Stein (${car.z.toFixed(2)} m)`);
  assert.equal(car.surface,'Pflaster');assert.equal(car.dirt,0);
}

// ---- No holes: under every deck there is ground, and every deck is closed ----
{
  // The ground cover's cells round the harbour are all there, sea and beach as before.
  const level=0,step=coverLevels[level].step,span=8*step;
  for(const [x,y] of [[lighthouseAt.x,lighthouseAt.y],[quayPoint(60,8).x,quayPoint(60,8).y],[molePath.at(60).x,molePath.at(60).y]]){
    const tile=makeCoverTile(Math.floor(x/span),Math.floor(y/span),level,route);
    for(let k=0;k<64;k++){
      const cx=tile[16*k],cy=tile[16*k+1],cz=tile[16*k+2];
      assert.ok(Number.isFinite(cz)&&Math.abs(cz-elevation(cx,cy))<.6,'der Boden unter dem Hafen ist der alte');
    }
  }
  // The coarse lattice is as opaque as anywhere on the coast.
  const coarse=makeGround(720,20,route);
  let thin=0,n=0;
  for(let i=0;i<coarse.count;i++){const k=15*i;if(Math.hypot(coarse.data[k]-720,coarse.data[k+1]-20)<140){n++;if(coarse.data[k+10]<.9)thin++}}
  assert.ok(n>300&&thin===0,'das grobe Bodengitter hat kein Loch');
  // Beds of stone (layer 8) under all the paving; timber under the planks.
  const cell=.5,beds=new Set(),key=(x,y)=>Math.floor(x/cell)+','+Math.floor(y/cell);
  const d=land.data;
  let stones=0,beacons=[],lamps=0,afloat=new Set(),mirrors=0,surf=0,swash=0;
  for(let i=0;i<land.count;i++){
    const k=15*i,x=d[k],y=d[k+1],m=Math.floor(d[k+14]);
    if(m===M.beaconLamp&&d[k+3]>.5&&d[k+3]<.7)beacons.push([x,y,d[k+2]]);
    if(x<636||x>800||y< -70||y>130)continue;
    if(d[k+11]===8&&(m===M.masonryBed||m===M.plain)&&d[k+5]<.06&&d[k+12]===0&&d[k+13]===0)beds.add(key(x,y));
    if(m===M.masonryStone)stones++;
    if(m===M.streetlampBulb)lamps++;
    if(m===M.harbour){
      const code=(d[k+14]-m)*128,kind=Math.floor(code/32+1e-6);
      if(kind===harbourKinds.afloat)afloat.add(Math.round(code));
      else if(kind===harbourKinds.mirror)mirrors++;
      else surf++;
      if(kind!==harbourKinds.mirror)assert.ok(d[k+2]>-.6,'nichts Festes liegt tief unter Wasser');
    }
    if(m===M.surfFoam&&d[k+14]-m<.4&&y>-30&&y<95)swash++;
    // Nothing solid of the harbour is built below the waterline (the sea would not hide it).
    if(d[k+11]>=8&&m!==M.harbour&&basinInside(x,y)>1&&deckAt(x,y)==null)assert.ok(d[k+2]>-.3,`unter Wasser gebaut bei ${x.toFixed(1)}/${y.toFixed(1)}/${d[k+2].toFixed(2)}`);
  }
  let open=0,checked=0;
  for(let x=640;x<784;x+=.5)for(let y=-58;y<116;y+=.5){
    const part=partAt(x,y);
    if(!part||deckAt(x,y)< -.15)continue;
    checked++;
    let found=false;
    for(let i=-1;i<=1&&!found;i++)for(let j=-1;j<=1&&!found;j++)found=beds.has(key(x+i*cell,y+j*cell));
    if(!found)open++;
  }
  assert.ok(checked>15000&&open===0,`${open} von ${checked} Stellen des Hafens haben kein geschlossenes Bett`);
  assert.ok(stones>20000,'Pflaster und Mauern aus einzelnen Steinen');
  assert.equal(afloat.size,harbourFloats.length,'jedes Boot und jede Boje ist gebaut');
  assert.ok(mirrors>300&&surf>500&&lamps>40,'Spiegelbilder, Brandung an der Schüttung und Lampen');
  assert.equal(swash,0,'unter dem Kai läuft keine Brandung auf den Strand');

  // ---- The lighthouse moved ----
  assert.equal(beacons.length,1,'ein Leuchtfeuer');
  assert.ok(Math.hypot(beacons[0][0]-lighthouseAt.x,beacons[0][1]-lighthouseAt.y)<.01&&Math.abs(beacons[0][2]-moleLevel-20.67)<.01,'auf dem Molenkopf');
}
{
  const old=[shoreline(-29)-12,-29];
  assert.ok(!route.rainShelters.some(b=>old[0]>b[0]&&old[0]<b[2]&&old[1]>b[1]&&old[1]<b[3]),'am alten Platz steht kein Gebäude mehr');
  assert.ok(route.rainShelters.some(b=>lighthouseAt.x>b[0]&&lighthouseAt.x<b[2]&&lighthouseAt.y>b[1]&&lighthouseAt.y<b[3]&&b[4]>moleLevel+20),'der Leuchtturm ist ein Gebäude auf dem Molenkopf');
  assert.ok(route.rainShelters.filter(b=>b[0]>640&&b[2]<720&&b[1]>-60&&b[3]<120).length>=1,'die Hafenmeisterei auch');
  const blocked=(x,y)=>{
    for(const list of route.obstacles.values())for(const o of list)if(Math.hypot(o.x-x,o.y-y)<o.r)return true;
    return false;
  };
  assert.ok(blocked(lighthouseAt.x,lighthouseAt.y)&&!blocked(...old),'der Turm ist ein Hindernis auf der Mole, der alte Platz ist frei');
  // The old place is paved quay now, level and closed.
  assert.equal(partAt(...old),'apron');
  assert.ok(Math.abs(route.surface(...old)-quayLevel)<.01);
  // No tree, plant or loose thing of the old beach is left on the quay.
  assert.ok(!land.forest.trees.some(t=>partAt(t.x,t.y)&&t.z<deckAt(t.x,t.y)-.2),'kein Strandgewächs steckt im Kai');
  const palms=land.forest.trees.filter(t=>partAt(t.x,t.y)==='apron');
  assert.ok(palms.length>=4&&palms.every(t=>Math.abs(t.z-quayLevel)<.6),'Palmen stehen auf dem Kai');
}

// ---- Into the water and back ----
{
  // Off the mole's open side into the basin.
  const p=molePath.at(100),left=Math.atan2(-p.nx,-p.ny),car={};
  resetVehicle(car,route,{x:p.x,y:p.y,angle:left});
  let message=null,lowest=Infinity;
  for(let i=0;i<120*8&&!message;i++){
    stepVehicle(car,drive,route,1/120);
    lowest=Math.min(lowest,car.z);
    if(car.recovered){message=car.recovered;car.recovered=false}
  }
  assert.equal(message,'Vehicle recovered to the quay',`kein Sturz ins Becken (tiefster Punkt ${lowest.toFixed(1)} m)`);
  assert.ok(lowest< -.4,'es ging unter');
  assert.equal(partAt(car.x,car.y),'mole','es steht wieder auf der Mole');
  assert.ok(Math.abs(car.z-moleHeight(molePath.locate(car.x,car.y).s))<.12&&Math.hypot(car.x-p.x,car.y-p.y)<8);
  for(let i=0;i<120;i++)stepVehicle(car,idle,route,1/120);
  assert.ok(!car.recovered,'und bleibt dort');
}
{
  // Off the quay's edge.
  const p=quayPoint(34,5),car={};
  resetVehicle(car,route,{x:p.x,y:p.y,angle:Math.atan2(p.nx,p.ny)});
  let message=null;
  for(let i=0;i<120*8&&!message;i++){stepVehicle(car,drive,route,1/120);if(car.recovered){message=car.recovered;car.recovered=false}}
  assert.equal(message,'Vehicle recovered to the quay');
  assert.equal(partAt(car.x,car.y),'apron');
}
{
  // Off the end of a jetty.
  const j=jetties[0],p=quayPoint(j.s,-2),car={};
  resetVehicle(car,route,{x:p.x,y:p.y,angle:Math.atan2(p.nx,p.ny)});
  let message=null,far=0;
  for(let i=0;i<120*10&&!message;i++){
    stepVehicle(car,{...drive,gas:car.groundSpeed<6},route,1/120);
    far=Math.max(far,facePath.locate(car.x,car.y).off);
    if(car.recovered){message=car.recovered;car.recovered=false}
  }
  assert.ok(far>j.len-1,`der Steg trägt bis zu seinem Ende (${far.toFixed(1)} m)`);
  assert.equal(message,'Vehicle recovered to the quay');
}
{
  // The parapet on the seaward side holds the car.
  const p=molePath.at(120),right=Math.atan2(p.nx,p.ny),car={};
  resetVehicle(car,route,{x:p.x,y:p.y,angle:right});
  for(let i=0;i<120*5;i++)stepVehicle(car,drive,route,1/120);
  assert.ok(!car.recovered&&partAt(car.x,car.y)==='mole'&&car.z>moleLevel-.2,'die Brüstung hält das Auto');
}
{
  // Beside the harbour the beach is as it was: into the sea, back to the shore.
  const y=-140,car={};
  resetVehicle(car,route,{x:shoreline(y)-8,y,angle:Math.PI/2});
  let message=null;
  for(let i=0;i<120*10&&!message;i++){stepVehicle(car,drive,route,1/120);if(car.recovered){message=car.recovered;car.recovered=false}}
  assert.equal(message,true,'am offenen Strand gilt die alte Regel');
}

// ---- Night: lamps on the mole, the head, the quay and the pier light the stone under them ----
assert.ok(harbourLamps.length>=14&&harbourLighting.includes(`harbourLamps[${harbourLamps.length+1}]`),'jede Laterne leuchtet im Shader');
for(const l of harbourLamps){
  assert.ok(partAt(l.x,l.y),'jede Laterne steht auf dem Hafen');
  assert.ok(l.lz>deckAt(l.x,l.y)+4&&Math.hypot(l.lx-l.x,l.ly-l.y)<1,'ihre Leuchte hängt über dem Pflaster');
}
assert.ok(partAt(hutLamp.lx,hutLamp.ly)==='apron');

// ---- Zone, destination and photo places ----
assert.equal(zoneAt(quayPoint(50,8).x,quayPoint(50,8).y,route.wilds).name,'Puerto del Faro');
assert.equal(zoneAt(lighthouseAt.x-6,lighthouseAt.y,route.wilds).name,'Puerto del Faro');
assert.equal(zoneAt(coastRoad(400),400,route.wilds).name,'Costa Clara');
{
  const {locations,photoLocations}=makeLocations(route);
  const place=locations.find(l=>l.name==='Puerto del Faro');
  assert.ok(place&&partAt(place.x,place.y)==='apron','das Reiseziel liegt auf dem Kai');
  for(const name of ['#puerto-del-faro','#puerto-del-faro-noche','#leuchtturm','#leuchtturm-nacht'])assert.ok(photoLocations.has(name),name);
  const m=photoLocations.get('#leuchtturm');
  assert.equal(partAt(m.x,m.y),'mole','der Fotostandort Leuchtturm liegt auf der Mole');
  const n=photoLocations.get('#leuchtturm-nacht'),to=Math.atan2(lighthouseAt.x-n.x,lighthouseAt.y-n.y);
  assert.ok(Math.abs(n.angle-to)<.02,'der Nachtstandort blickt zum Leuchtturm');
}

// ---- The budget ----
const count=route.harbourCount;
assert.ok(count.total<170000,`der Hafen hat ${count.total} Splats`);
assert.ok(count.nearOnly>count.total*.55,'das meiste davon nur in der Nähe');
console.log(`harbour ok: Mole ${molePath.len.toFixed(0)} m, Leuchtturm ${offshore.toFixed(0)} m vor dem Strand, ${harbourBoats.length} Boote, ${harbourBuoys.length} Bojen; `+
  `${count.total} Splats, davon ${count.nearOnly} nur in der Nähe (Schicht 12) und ${count.always} immer; ${count.cleared} alte entfernt`);
