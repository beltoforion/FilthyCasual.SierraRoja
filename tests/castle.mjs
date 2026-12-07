import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,elevation} from '../src/world.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';
import {castleCentre,courtLevel,toLocal,toWorld,wallDistance,bridge,moat,gatehouse,inCastleGrounds} from '../src/castle.js';
import {wildCell} from '../src/wilds.js';
import {zoneAt} from '../src/zones.js';

// Castillo del Espliego on the hill of the Campos de Lavanda: off the road,
// reached by its own lane, its ground cleared, and a drawbridge that lowers
// for the car and blocks the gate when it is raised.
const route=makeCourse(),land=makeLandscape(route),castle=route.castle;
const lane=route.roads.find(r=>r.lane?.name==='Camino del Castillo');
assert.ok(lane,'Die Zufahrt zum Castillo gehört zum Straßennetz');
const pista=route.roads.find(r=>r.lane?.name==='Pista de Poniente'||r.name==='Pista de Poniente');
const start=lane.at(0),end=lane.at(lane.length);
if(pista){
  let best=Infinity;
  for(let s=0;s<=pista.length;s+=1){const p=pista.at(s);best=Math.min(best,Math.hypot(p.x-start.x,p.y-start.y))}
  assert.ok(best<3,'Die Zufahrt zweigt von der Pista de Poniente ab');
}
// The castle stands off every other road; the lane stops at the abutment of the bridge.
for(const r of route.roads){
  if(r===lane)continue;
  for(let s=0;s<=r.length;s+=2){
    const p=r.at(s),[u,v]=toLocal(p.x,p.y);
    assert.ok(wallDistance(u,v)>moat.top+6,`${r.lane?.name??r.name??'Straße'} führt durch die Burg`);
  }
}
{
  const [u,v]=toLocal(end.x,end.y);
  assert.ok(Math.abs(v)<1&&u>bridge.abutment&&u<bridge.abutment+12,'Die Zufahrt endet vor der Brücke, in der Achse des Tores');
}
for(let s=1;s<lane.length;s+=2){
  const a=lane.at(s-1),b=lane.at(s+1);
  assert.ok(Math.abs(route.surface(b.x,b.y)-route.surface(a.x,a.y))/2<.15,'Steigung der Zufahrt bei '+s.toFixed(0)+' m');
}
// A level court inside the walls; a moat several metres deep around them.
for(const [u,v] of [[0,0],[10,-10],[-15,15],[gatehouse.u0-2,0]]){
  const [x,y]=toWorld(u,v);
  assert.ok(Math.abs(elevation(x,y)-courtLevel)<.05,`Burghof eben bei ${u},${v}`);
}
for(const v of [-15,15]){
  const [x,y]=toWorld(30+(moat.foot+moat.outer)/2,v);
  assert.ok(elevation(x,y)<courtLevel-3,'Der Graben ist tief');
}
assert.equal(zoneAt(castleCentre.x,castleCentre.y,route.wilds)?.key,'castle','Zone Castillo');
assert.ok(inCastleGrounds(castleCentre.x,castleCentre.y)&&!inCastleGrounds(castleCentre.x+200,castleCentre.y),'Burggelände');
// No trees, understory or wild flora on the castle, in the moat or on the glacis.
const inside=(x,y)=>{const [u,v]=toLocal(x,y);return wallDistance(u,v)<moat.top};
assert.ok(land.forest.trees.every(t=>!inside(t.x,t.y)),'Baum auf dem Burggelände');
assert.ok((land.forest.understory??[]).every(t=>!inside(t.x,t.y)),'Unterholz auf dem Burggelände');
let wild=0,around=0;
for(let iy=Math.floor((castleCentre.y-140)/wildCell);iy<=Math.floor((castleCentre.y+140)/wildCell);iy++)
  for(let ix=Math.floor((castleCentre.x-140)/wildCell);ix<=Math.floor((castleCentre.x+140)/wildCell);ix++){
    const c=route.wilds.cell(ix,iy);
    for(const t of [...c.big,...c.small]){if(inside(t.x,t.y))wild++;else around++}
  }
assert.equal(wild,0,'Wildpflanzen auf dem Burggelände');
assert.ok(around>100,`Die Heide um den Hügel bleibt (${around} Pflanzen)`);
// Walls and towers are solid.
const solid=(x,y)=>(route.obstacles.get(Math.floor(x/20)+','+Math.floor(y/20))||[]).some(o=>o.r>0&&Math.hypot(o.x-x,o.y-y)<o.r);
for(const [u,v,what] of [[30,12,'Kurtine'],[-29,0,'Kurtine'],[-15,3,'Bergfried'],[gatehouse.flank.u,gatehouse.flank.v,'Torturm']])
  assert.ok(solid(...toWorld(u,v)),what+' ist ein Hindernis');
// The drawbridge: lowered, the car drives across it into the court; raised,
// it blocks the gate and the car ends up in the moat.
function drive(raised){
  const p=lane.at(lane.length-35),car={};
  resetVehicle(car,route,{x:p.x,y:p.y,angle:Math.atan2(-p.ny,p.nx)});
  if(raised)castle.set(1);
  let low=Infinity;
  for(let t=0;t<16;t+=1/120){
    const [u]=toLocal(car.x,car.y),[tx,ty]=toWorld(Math.min(u-6,20),0);
    let d=Math.atan2(tx-car.x,ty-car.y)-car.angle;
    while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;
    if(raised)castle.set(1);
    stepVehicle(car,{gas:car.groundSpeed<7,brake:false,hand:false,steer:Math.max(-1,Math.min(1,d*3))},route,1/120);
    if(u<bridge.abutment+2)low=Math.min(low,car.z-courtLevel);
  }
  return {u:toLocal(car.x,car.y)[0],low};
}
const down=drive(false);
assert.equal(castle.lift,0,'Die Zugbrücke ist unten, wenn das Auto davor steht');
assert.ok(down.u<gatehouse.u0-2,`Über die Zugbrücke in den Burghof (u ${down.u.toFixed(1)})`);
assert.ok(down.low>-.5,`Das Auto fällt nicht in den Graben (${down.low.toFixed(2)} m)`);
const up=drive(true);
assert.ok(up.u>bridge.hinge-.5,`Die hochgezogene Brücke versperrt das Tor (u ${up.u.toFixed(1)})`);
assert.ok(castle.blockers.length>0&&castle.blockers.every(b=>b.r>0),'Die Brücke ist oben ein Hindernis');
// Far away the bridge rises; near the gate it lowers within its travel time.
const far={x:castleCentre.x+400,y:castleCentre.y,z:0};
castle.settle(far);
assert.equal(castle.lift,1,'Weit weg ist die Brücke oben');
assert.ok(castle.blockers.every(b=>b.r>0)&&castle.angle>1.4,'Oben steht die Brücke fast senkrecht');
const [gx,gy]=toWorld(bridge.abutment+20,0),near={x:gx,y:gy,z:courtLevel};
for(let t=0;t<bridge.travel+.1;t+=.05)castle.step(near,.05);
assert.equal(castle.lift,0,'Die Brücke senkt sich, wenn das Auto kommt');
assert.ok(castle.blockers.every(b=>b.r<0)&&castle.angle===0,'Unten ist der Weg frei');
const [hx,hy]=toWorld(bridge.hinge+bridge.length/2,0);
assert.ok(Math.abs(castle.ground(hx,hy,courtLevel-4,courtLevel)-bridge.top)<1e-6,'Die Brücke trägt das Auto');
castle.step(far,.5);
assert.ok(castle.lift>0&&castle.ground(hx,hy,courtLevel-4,courtLevel)<courtLevel-3,'Die Brücke hebt sich wieder, das Auto fällt in den Graben');
console.log(`castle ok: Zufahrt ${lane.length.toFixed(0)} m, Land ${land.count} Splats, Hof bei u ${down.u.toFixed(1)}`);
