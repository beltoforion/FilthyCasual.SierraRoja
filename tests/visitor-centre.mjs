import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,elevation} from '../src/world.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';
import {makeImpactMap} from '../src/meteor.js';
import {makeEruption} from '../src/eruption.js';
import {makeHealWave} from '../src/heal.js';
import {makeLocations} from '../src/locations.js';
import {visitorCentre,visitorLane,visitorAccess,siteAt,siteOf,visitorLevels,visitorCover,visitorClearing} from '../src/buildings/visitor-centre.js';

// The Centro de Visitantes at the foot of the Volcán Tizón: built of boxes on a terrace of
// its own, reached by its access road, solid for the car, brought down by the lava and set
// up again by the healing wave.
const route=makeCourse(),land=makeLandscape(route),centre=route.visitorCentre;

// ---- It is there, of few primitives ----
assert.ok(centre,'das Besucherzentrum ist gebaut');
assert.equal(centre.name,'Centro de Visitantes');
const {counts}=centre;
assert.ok(counts.boxes>500&&counts.total<4000,`das Zentrum besteht aus ${counts.boxes} Quadern und ${counts.soft} weichen Splats`);
// (The parked cars are the traffic's vehicles and are counted apart; the asphalt of the car park is drawn far.)
assert.ok(counts.far<counts.total*.55,`nur ein Teil wird bis in die Ferne gezeichnet (${counts.far} von ${counts.total})`);
assert.ok(centre.lamps.length>=5,'Lampen leuchten nachts');
assert.ok(centre.cars>=4,'auf dem Parkplatz stehen Autos');
const {locations,photoLocations}=makeLocations(route);
const place=locations.find(l=>l.name==='Centro de Visitantes');
assert.ok(place,'das Besucherzentrum ist ein Ziel auf der Karte');
assert.ok(Math.hypot(place.x-visitorCentre.x,place.y-visitorCentre.y)<40,'das Ziel liegt beim Zentrum');
assert.ok(photoLocations.has('#centro-de-visitantes')&&photoLocations.has('#centro-de-visitantes-noche'),'Fotostationen bei Tag und Nacht');
console.log('Besucherzentrum: gebaut ok',counts);

// ---- Felled trees take their trunks with them ----
// The forest of the volcano is cleared from the site and from the view towards the crater:
// no tree stands there, and no invisible trunk either (forest.fell, trees.js).
{
  const fan=(x,y)=>visitorClearing(x,y)>=.5&&visitorCover(x,y)<.5;
  assert.ok(!land.forest.trees.some(t=>fan(t.x,t.y)),'im Blick zum Krater steht kein Baum');
  let trunks=0;
  for(const list of route.obstacles.values())for(const o of list)if(fan(o.x,o.y))trunks++;
  assert.equal(trunks,0,'und kein unsichtbarer Stamm');
  // The mechanism itself: a felled tree's trunk goes, a standing tree's and a rock stay.
  const forest=land.forest,obstacles=new Map([['k',[{x:1e5,y:1e5,r:.3},{x:1e5+9,y:1e5,r:.3},{x:1e5+20,y:1e5,r:1}]]]);
  const gone={x:1e5,y:1e5,model:0,scale:1},stays={x:1e5+9,y:1e5,model:0,scale:1};
  forest.trees.push(gone,stays);
  assert.equal(forest.fell(obstacles,t=>t===gone),1,'ein Baum gefällt');
  assert.ok(!forest.trees.includes(gone)&&forest.trees.includes(stays),'nur der eine');
  assert.deepEqual(obstacles.get('k').map(o=>o.x-1e5),[9,20],'sein Stamm geht mit, der andere Stamm und der Fels bleiben');
  forest.fell(obstacles,t=>t===stays);
}

// ---- It sits on the ground: a level car park and a level terrace for the building ----
const {lot,upper}=visitorLevels();
assert.ok(Math.abs(upper-lot-.96)<1e-6,'die Terrasse liegt eine Stützmauer höher als der Parkplatz');
for(let u=-25;u<=15;u+=2.5)for(const v of [-35,-30,-25,-20]){
  const [x,y]=siteAt(u,v);
  assert.ok(Math.abs(elevation(x,y)-lot)<.03,`der Parkplatz ist eben (u ${u}, v ${v}: ${elevation(x,y).toFixed(2)} statt ${lot})`);
}
for(let u=-19;u<=17;u+=2)for(let v=-7;v<=13;v+=2){
  const [x,y]=siteAt(u,v);
  assert.ok(Math.abs(elevation(x,y)-upper)<.03,`das Gebäude steht eben (u ${u}, v ${v}: ${elevation(x,y).toFixed(2)} statt ${upper})`);
}
{
  // Round the pad the ground meets the land again without a cliff.
  let steep=0;
  for(let a=0;a<2*Math.PI;a+=.05)for(let r=34;r<70;r+=2){
    const [x,y]=siteAt(Math.cos(a)*r,Math.sin(a)*r-8),[x1,y1]=siteAt(Math.cos(a)*(r+2),Math.sin(a)*(r+2)-8);
    steep=Math.max(steep,Math.abs(elevation(x1,y1)-elevation(x,y))/2);
  }
  assert.ok(steep<.75,`die Böschungen um das Gelände sind flach genug (${steep.toFixed(2)})`);
}
assert.ok(route.yosemitePaved(...siteAt(-5,-27))>.9&&route.yosemitePaved(...siteAt(0,-5))>.9,'Parkplatz und Vorplatz sind befestigt');
console.log('Besucherzentrum: Gelände ok',{lot,upper});

// ---- Reachable by its access road from road 0 ----
const lane=route.roads.find(r=>r.lane?.name===visitorLane);
assert.ok(lane,'die Zufahrt ist eine Straße des Netzes');
assert.equal(lane.lane.kind,'paved','die Zufahrt ist asphaltiert');
{
  const start=lane.at(0),end=lane.at(lane.length);
  const main=route.roads.filter(r=>!r.lane);
  let gap=Infinity;
  for(const r of main)for(const [x,y] of r.points)gap=Math.min(gap,Math.hypot(x-start.x,y-start.y));
  assert.ok(gap<6,`die Zufahrt beginnt an der Hauptstraße (${gap.toFixed(1)} m)`);
  const [u,v]=siteOf(end.x,end.y);
  assert.ok(u>centre.lot.u[0]&&u<centre.lot.u[1]&&v>centre.lot.v[0]&&v<centre.lot.v[1],'die Zufahrt endet im Parkplatz');
  let grade=0;
  for(let s=0;s+5<=lane.length;s+=5){const a=lane.at(s),b=lane.at(s+5);grade=Math.max(grade,Math.abs(route.surface(b.x,b.y)-route.surface(a.x,a.y))/5)}
  assert.ok(grade<.12,`die Zufahrt ist nicht zu steil (${(grade*100).toFixed(1)} %)`);
}
assert.equal(visitorAccess.length,3);
console.log('Besucherzentrum: Zufahrt ok',Math.round(lane.length)+' m');

// ---- Solid for the car; the car drives up the access road into the car park ----
const solid=(x,y)=>{for(const list of route.obstacles.values())for(const o of list)if(o.r>0&&Math.hypot(o.x-x,o.y-y)<o.r)return true;return false};
for(const [u,v,what] of [[-12,-6.2,'die Basaltwand des Westflügels'],[0,-7.2,'die Halle'],[12,-6.2,'der Ostflügel'],[-10,-16.5,'die Stützmauer'],[-19,0,'die Westwand']])
  assert.ok(solid(...siteAt(u,v)),what+' ist ein Hindernis');
assert.ok(!solid(...siteAt(-13.75,-27))&&!solid(...siteAt(-5,-27)),'die Fahrgasse ist frei');
{
  const car={},a=lane.at(2),b=lane.at(8);
  resetVehicle(car,route,{x:a.x,y:a.y,angle:Math.atan2(b.x-a.x,b.y-a.y)});
  const targets=[...visitorAccess.slice(1).map(p=>[p[0],p[1]]),siteAt(-13.75,-27),siteAt(-13.75,-8)];
  let k=0,inLot=false;
  for(let t=0;t<40;t+=1/120){
    const [tx,ty]=targets[k];
    if(k<targets.length-1&&Math.hypot(tx-car.x,ty-car.y)<4)k++;
    let d=Math.atan2(tx-car.x,ty-car.y)-car.angle;
    while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;
    stepVehicle(car,{gas:car.groundSpeed<6,brake:false,hand:false,steer:Math.max(-1,Math.min(1,d*3))},route,1/120);
    const [u,v]=siteOf(car.x,car.y);
    if(u>-24&&u<14&&v>-34&&v<-19&&Math.abs(car.z-lot)<.3)inLot=true;
  }
  const [u,v]=siteOf(car.x,car.y);
  assert.ok(inLot,'das Auto fährt die Zufahrt hinauf auf den Parkplatz');
  assert.ok(v<-15.3,`die Stützmauer hält das Auto auf (v ${v.toFixed(1)})`);
  assert.ok(Math.abs(car.z-lot)<.3,`es steht auf dem Parkplatz (${car.z.toFixed(2)} m)`);
}
console.log('Besucherzentrum: Hindernisse und Zufahrt mit dem Auto ok');

// ---- The lava brings it down; the healing wave sets it up again ----
route.impacts=makeImpactMap(route);
const parts=centre.parts;
assert.ok(parts.length>=5&&parts.every(b=>b[5]===visitorCentre.group&&route.rainShelters.includes(b)),'alle Teile sind ein Bauwerk der Unterstände');
const eruption=route.lava=makeEruption(route,{fire:null});
eruption.advance(0);
assert.ok(parts.every(p=>eruption.buildings.some(b=>b.box===p&&!b.down)),'das Zentrum hält die Lava auf');
{
  // A flow from the slope above runs against the terrace.
  const [x,y]=siteAt(0,27);
  eruption.map.advance(90,dt=>{eruption.map.pour(x,y,40*dt,6)});
  eruption.advance(1);
}
assert.ok(parts.every(p=>eruption.buildings.find(b=>b.box===p).down),'die Lava bringt das ganze Zentrum zum Einsturz');
for(const b of parts)assert.ok(route.impacts.collapsed((b[0]+b[2])/2,(b[1]+b[3])/2)&&route.impacts.clears((b[0]+b[2])/2,(b[1]+b[3])/2),'seine Mauern halten nichts mehr auf');
{
  const wave=makeHealWave([route.impacts,eruption],route.impacts.reach);
  wave.start(...siteAt(0,-40));
  wave.set(wave.duration+1);
  assert.equal(eruption.map.covered,0,'nach der Welle ist keine Lava mehr da');
  assert.ok(parts.every(p=>!eruption.buildings.find(b=>b.box===p).down),'das Zentrum steht wieder');
  for(const b of parts)assert.ok(!route.impacts.collapsed((b[0]+b[2])/2,(b[1]+b[3])/2),'kein Teil liegt mehr in Trümmern');
}
console.log('Besucherzentrum: Einsturz und Heilung ok');
console.log('visitor-centre ok');
