import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,makeSky,elevation} from '../src/world.js';
import {createTraffic} from '../src/traffic.js';
import {shoreline,places,coastRoad} from '../src/regions.js';
import {wawonaMain,wawonaAccess,wawonaBranches,westPortal,eastPortal,boreXY,boreLength,boreX,boreY,tunnelHeading} from '../src/yosemite-road.js';
import {valleyView} from '../src/yosemite.js';
import {makeCoverTile,coverLevels} from '../src/ground-cover.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';

const route=makeCourse(),traffic=createTraffic(route);
assert.ok(route.roads.reduce((n,r)=>n+r.length,0)>12000);
for(const road of route.roads){
  for(let s=0;s<road.length;s+=7){
    const p=road.at(s);
    // The lane over the harbour mole runs on stone out in the sea (tests/harbour.mjs).
    if(road.lane?.deck){assert.ok(s<30||route.harbour.deck(p.x,p.y)!=null,'der Molenweg liegt auf dem Hafen');continue}
    // Where a side road meets a wider road, the point lies on that road's carriageway.
    const near=route.nearest(p.x,p.y);
    assert.ok(near.d<.01||road.lane&&near.road!==road&&near.d+near.pad<4.42);
    assert.ok(elevation(p.x,p.y)>-100&&shoreline(p.y)-p.x>8);
  }
}
// The banked asphalt and its painted edges meet across every sampling station.
for(const section of route.roads[0].segments){
  const before=route.at(section.start-.001),after=route.at(section.start+.001);
  for(const off of [-4.18,4.18]){
    const dx=after.x+off*after.nx-before.x-off*before.nx,dy=after.y+off*after.ny-before.y-off*before.ny;
    assert.ok(Math.hypot(dx,dy,off*(after.bank-before.bank))<.003,'Lücke am Fahrbahnrand');
  }
}
for(let s=115;s<192;s+=.5){
  const p=route.at(s);
  for(const off of [-4.18,4.18]){
    const x=p.x+p.nx*off,y=p.y+p.ny*off;
    assert.ok(Math.abs(route.surface(x,y)-elevation(x,y)-off*p.bank)<.005,'Überhöhung der Fahrphysik');
  }
}
// Every added road must be reachable over shared junctions from the original circuit.
const reached=new Set([route.roads[0]]);
for(let n=0;n<route.roads.length;n++)for(const road of route.roads){
  if(reached.has(road))continue;
  const joined=[...reached].some(other=>road.points.some(([x,y])=>other.segments.some(seg=>{
    const t=Math.max(0,Math.min(1,((x-seg.x)*seg.dx+(y-seg.y)*seg.dy)/(seg.len**2)));
    return Math.hypot(x-seg.x-t*seg.dx,y-seg.y-t*seg.dy)<.1;
  })));
  if(joined)reached.add(road);
}
assert.equal(reached.size,route.roads.length);
const coast=route.roads.find(road=>road.points.some(([x,y])=>y===10&&x===coastRoad(10)));
assert.ok(route.clearance(coast,coastRoad(0)-4,0)<-2,'Offene Seite der T-Einmündung');
assert.ok(route.clearance(coast,coastRoad(0)+4,0)>3,'Durchgehender Straßenrand gegenüber der T-Einmündung');
const land=makeLandscape(route),mats=new Set();
// The measured portal positions share a traversable surface with the roads
// and parking on both sides. Cross the complete bore with normal driving input.
assert.ok(route.roads.includes(wawonaMain)&&wawonaBranches.every(b=>route.roads.includes(b)));
assert.deepEqual(wawonaBranches.map(b=>b.npsId),[36,39]);
const terminal=wawonaMain.at(wawonaMain.length),terminalCar={};
assert.ok(Math.hypot(terminal.x+1326.8364,terminal.y+1032.2139)<.02);
resetVehicle(terminalCar,route,{x:terminal.x+2*terminal.ny,y:terminal.y-2*terminal.nx,angle:Math.atan2(-terminal.ny,terminal.nx)});
let leftPavement=false;
for(let i=0;i<240;i++){stepVehicle(terminalCar,{gas:true,steer:0},route,1/120);leftPavement||=terminalCar.surface==='Gelände'}
assert.ok(leftPavement&&terminalCar.groundSpeed>8,'Offroad am Straßenende frei weiterfahren');
assert.ok(route.nearest(-1232.914,-1031.028).d>60,'Abgebauter Ostabschnitt noch im Fahrnetz');
const access=route.roads[route.roads.indexOf(wawonaMain)-1];
assert.deepEqual(access.points.at(-1),wawonaMain.points[0]);
for(const road of [access,wawonaMain]){
  for(let s=0;s<road.length-.5;s+=.5){
    const a=road.at(s),b=road.at(s+.5);
    assert.ok(Math.abs(route.surface(a.x,a.y)-route.surface(b.x,b.y))<.125,'Befahrbare Steigung am DEM-Übergang');
  }
}
for(const distance of [0,wawonaMain.length]){
  const p=wawonaMain.at(distance),seg=wawonaMain.segments.at(distance===0?0:-1);
  assert.ok(Math.hypot(p.nx-seg.dy/seg.len,p.ny+seg.dx/seg.len)<1e-8);
  if(distance===wawonaMain.length)assert.ok(Math.abs(p.bank)<1e-8,'The terminal shoulder must run out level.');
}
const approachEnd=wawonaAccess.at(wawonaAccess.length),surveyStart=wawonaMain.at(0);
assert.ok(Math.abs(approachEnd.bank-surveyStart.bank)<1e-8,'The through road must share a crossfall at the data seam.');
assert.ok(Math.abs(approachEnd.bankSlope-surveyStart.bankSlope)<.002,'Crossfall must change gradually through the seam.');
for(let s=.5;s<wawonaMain.length;s+=.5){
  const before=wawonaMain.at(s-.5),after=wawonaMain.at(s);
  assert.ok(Math.abs(after.bank-before.bank)<.0035,'An abrupt bank reversal introduces a step in the road edge.');
}
assert.ok(Math.abs(Math.hypot(eastPortal[0]-westPortal[0],eastPortal[1]-westPortal[1])-boreLength)<.001);
const tunnelCar={},[approachX,approachY]=boreXY(-1.5);
resetVehicle(tunnelCar,route,{x:approachX,y:approachY,angle:tunnelHeading});
let station=-1.5;
for(let n=0;n<1200&&station<boreLength+4;n++){
  stepVehicle(tunnelCar,{gas:true,steer:0},route,1/120);
  const x=tunnelCar.x-westPortal[0],y=tunnelCar.y-westPortal[1];
  assert.ok(Math.abs(-x*boreY+y*boreX)<.1,'Freie Fahrgasse durch beide Tunnelportale');
  assert.equal(tunnelCar.surface,'Asphalt');
  station=x*boreX+y*boreY;
}
assert.ok(station>=boreLength+4,'Tunnelausfahrt im Fahrversuch erreicht');
resetVehicle(tunnelCar,route,valleyView);
stepVehicle(tunnelCar,{gas:true,steer:0},route,1/120);
assert.equal(tunnelCar.surface,'Asphalt','Befestigter nördlicher Parkplatz');
// Run the actual suspension across the desert terraces and into the merge.
// Both front wheels must meet the same rounded vertical curve at the junction.
const desertRoad=route.roads.find(road=>road.points.some(([x,y])=>Math.hypot(x-180,y+765)<12));
const runIn=desertRoad.length-437,desertStart=desertRoad.at(runIn),desertCar={};
resetVehicle(desertCar,route,{x:desertStart.x,y:desertStart.y,angle:Math.atan2(-desertStart.ny,desertStart.nx)});
let distance=0,peakPitchRate=0;
for(let n=0;n<9600&&runIn+distance<desertRoad.length-3;n++){
  const pitch=desertCar.pitch;
  stepVehicle(desertCar,{steer:0,gas:desertCar.speed<17,brake:desertCar.speed>18},route,1/120);
  distance=-(desertCar.x-desertStart.x)*desertStart.ny+(desertCar.y-desertStart.y)*desertStart.nx;
  peakPitchRate=Math.max(peakPitchRate,Math.abs(desertCar.pitch-pitch)*120);
  assert.equal(desertCar.surface,'Asphalt');
}
assert.ok(distance>434&&desertCar.speed>15,'Wüstenanstieg und Einmündung in normaler Fahrt erreicht');
assert.ok(peakPitchRate<.35,'Sprung des Straßenprofils unter der Vorderachse');
// Three independent sightlines constrain the orientation, vertical scale and summit relief.
// The valley lies 1.9 km inland and rose with the land around it; its relief is what counts.
const valleyFloor=elevation(-1220,-1011);
assert.ok(elevation(-1168.26,-958.13)>valleyFloor+77,'El Capitan muss den Talboden deutlich überragen');
assert.ok(elevation(-952.77,-1009.68)>valleyFloor+68,'Half Dome muss im hinteren Tal liegen');
assert.ok(valleyFloor>10&&valleyFloor<40,'Sohle des Yosemite Valley');
const loop=route.roads[0],intersection=loop.points[112*4];
const branch=route.roads.find(road=>road.points.at(-1)===intersection),approach=branch.at(branch.length);
let surveySplats=0,paintedEdges=0,paintedDashes=0;
for(let i=0;i<land.count;i++){
  const k=15*i,d=land.data;
  if(d[k+11]===6&&Math.abs(d[k+4]-.70)<.001&&Math.hypot(d[k]-intersection[0],d[k+1]-intersection[1])<28){
    const align=Math.abs(Math.cos(d[k+9])*approach.nx+Math.sin(d[k+9])*approach.ny);
    const owner=align>.995?branch:loop,gap=route.clearance(owner,d[k],d[k+1]);
    assert.ok(gap>.79,'Straßenmarkierung quert die fremde Fahrfläche');
    if(gap<8)assert.ok(Math.abs(d[k+2]-.054-route.surface(d[k],d[k+1]))<.003,'Straßenmarkierung schwebt am Übergang');
    if(Math.abs(d[k+3]-.062)<.001)paintedEdges++;
    if(Math.abs(d[k+3]-.077)<.001)paintedDashes++;
  }
  if(d[k+14]!==49)continue;
  surveySplats++;
  const x=d[k],y=d[k+1];
  if(i%257===0&&x> -1300&&x< -940&&y> -1160&&y< -850)
    assert.ok(Math.abs(d[k+2]+.11-elevation(x,y))<.20,'Höhe der Gelände-Gaussians weicht von der Fahrphysik ab');
}
assert.ok(paintedEdges>36&&paintedDashes>8,'Rand- und Mittelmarkierungen jenseits der Einmündung fehlen');
assert.ok(surveySplats>150000,'Das LiDAR-Gelände muss im regulären Spiel vorhanden sein');

const hillside=land.forest.trees.filter(t=>t.x>325&&t.x<512&&t.y>355&&t.y<655);
assert.ok(hillside.length>240&&new Set(hillside.map(t=>t.model)).size>=4,
  'Am Gegenhang von Pinar Alto fehlen die gemischten Gehölzgruppen');
assert.ok(hillside.every(t=>route.nearest(t.x,t.y).d>6&&Math.abs(t.z-route.surface(t.x,t.y))<.04),
  'Die Gehölze am Gegenhang müssen auf dem Hang und außerhalb der Straße stehen');

const floor=land.forest.understory,nearBend=floor.filter(t=>Math.hypot(t.x-154.9,t.y-541.6)<50);
const coastalPatch=floor.filter(t=>Math.hypot(t.x-682.6,t.y+647.4)<80);
const nearbyPalms=land.forest.trees.filter(t=>Math.hypot(t.x-682.6,t.y+647.4)<100);
assert.ok(coastalPatch.length>150&&new Set(coastalPatch.map(t=>t.model)).size>=8,'Die Küstendüne braucht mehrere Pflanzengesellschaften');
assert.ok(nearbyPalms.length>=10&&new Set(nearbyPalms.map(t=>t.model)).size>=5,'Die Palmensilhouetten der Küste sind zu ähnlich');
assert.ok([...coastalPatch,...nearbyPalms].every(t=>route.nearest(t.x,t.y).d>5.1&&shoreline(t.y)-t.x>4.2));
assert.ok(new Set(nearBend.map(t=>t.model)).size>=8,'Der Unterwuchs der Waldkurve fehlt');
assert.ok(nearBend.every(t=>route.nearest(t.x,t.y).d>5.3),'Unterwuchs auf der Fahrbahn');
// Desert plants between the sandstone of the Arco Rojo (sandstone.js) are no forest undergrowth.
assert.ok(!floor.some(t=>!route.sandstone.flora.has(t)&&Math.hypot(t.x-310,t.y+660)<100),'Waldunterwuchs am Wüstenstandort');
for(const t of nearBend){
  const m=land.forest.models[t.model];
  assert.ok(m.coarse>0&&m.coarse<m.cloud.count);
}
const scan=land.forest.models.find(m=>m.cloud.packed);
assert.ok(scan&&scan.coarse>0&&scan.coarse<scan.cloud.count,'Beide Detailstufen des Baumscans fehlen');
assert.equal(scan.cloud.packed.length,16*scan.cloud.count);
const scannedTrees=land.forest.trees.filter(t=>land.forest.models[t.model]===scan);
assert.equal(scannedTrees.length,2);
const tree=scannedTrees.find(t=>Math.hypot(t.x-406.2,t.y+56.1)<.1),spawn=places[0];
assert.ok(scannedTrees.some(t=>Math.hypot(t.x-327.6,t.y-87.2)<.1),'Baumscan am nördlichen Kiesplatz fehlt');
assert.ok(tree.x<spawn.x&&tree.y>spawn.y&&Math.hypot(tree.x-spawn.x,tree.y-spawn.y)<20);
assert.ok(route.nearest(tree.x,tree.y).d>5&&Math.abs(tree.z-route.surface(tree.x,tree.y))<.001);
for(let i=0;i<land.count;i++)mats.add(land.data[i*15+14]);
assert.ok(mats.has(7)&&mats.has(8),'Nebel und bewegte Halme fehlen');
assert.ok(makeSky().count>6000);
for(let level=0;level<coverLevels.length;level++){
  const first=makeCoverTile(3,2,level,route);
  assert.equal(first.length,64*16);
  assert.ok(first.every(Number.isFinite));
  assert.deepEqual(first,makeCoverTile(3,2,level,route),'Bewuchs muss beim Zurückfahren stabil bleiben');
}
const starts=traffic.cars.map(c=>c.s);
for(let k=0;k<1800;k++){
  traffic.step(.1,{x:3000,y:3000,angle:0,speed:0});
  for(const c of traffic.cars)assert.ok(route.nearest(c.x,c.y).d<4.4);
}
assert.ok(traffic.cars.every((v,i)=>Math.abs(v.s-starts[i])>50));
// At the open beach south of the harbour (at y = 0 the quay of Puerto del Faro lies now, tests/harbour.mjs).
const player={};resetVehicle(player,route,{x:shoreline(-140)-4,y:-140,angle:Math.PI/2});
for(let i=0;i<600&&!player.recovered;i++)stepVehicle(player,{gas:true,steer:0},route,1/120);
// In the sea the car is no longer fetched back: it floats up as a boat (tests/boat.mjs).
assert.ok(!player.recovered&&player.afloat&&player.x>shoreline(player.y));
console.log('Straßennetz, Übergänge, Vegetation, Nebel, Aufschwimmen im Meer und drei Minuten Verkehr geprüft.');
