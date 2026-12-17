// The sea cliffs of the northern Costa Brava and the Carretera del Cabo along
// their top: the road is part of the network at both ends, graded, free of
// plants and obstacles, railed where the rim is close, the cliffs are 30–60 m
// high and steep, and a car that leaves the road where there is no rail falls
// and is put back on the road.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,elevation} from '../src/world.js';
import {shoreline} from '../src/regions.js';
import {cliffAt,cliffRoadName,cliffView,cliffRescue} from '../src/cliffs.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';
import {zoneAt} from '../src/zones.js';
import {M} from '../src/materials.js';

const route=makeCourse(),land=makeLandscape(route);
const road=route.roads.find(r=>r.lane?.name===cliffRoadName);
assert.ok(road,'Die Carretera del Cabo gehört zum Straßennetz');
const lanes=route.roads.filter(r=>r.lane&&(r===road||r.lane.name.startsWith('Mirador')));
assert.equal(lanes.length,3,'Straße und zwei Aussichtsbuchten');

// Both ends are joined to the network: the coast road in the south, the Costa Brava track in the north.
const start=road.at(0),end=road.at(road.length);
const gap=(r,x,y)=>{let best=1e9;for(let s=0;s<=r.length;s+=.5){const p=r.at(s);best=Math.min(best,Math.hypot(p.x-x,p.y-y))}return best};
assert.ok(route.roads.filter(r=>!r.lane).some(r=>gap(r,start.x,start.y)<.5),'Südende an der Küstenstraße');
const track=route.roads.find(r=>r.lane?.name==='Senda de la Costa Brava');
assert.ok(track&&gap(track,end.x,end.y)<.5,'Nordende am Weg der Costa Brava');
assert.ok(road.length>700,'Länge '+road.length.toFixed(0)+' m');

// Graded: no grade above 13 %, and it climbs to the headland.
let high=0;
for(let s=2;s<road.length-2;s+=2){
  const a=road.at(s-2),b=road.at(s+2);
  const grade=Math.abs(route.surface(b.x,b.y)-route.surface(a.x,a.y))/Math.hypot(b.x-a.x,b.y-a.y);
  assert.ok(grade<.13,`Steigung ${(grade*100).toFixed(1)} % bei ${s} m`);
  high=Math.max(high,route.surface(a.x,a.y));
}
assert.ok(high>44,'Scheitel '+high.toFixed(1)+' m');

// Nothing on the carriageways: no trees, no understory, no obstacles.
const onLane=(x,y,margin)=>lanes.some(l=>{
  for(let s=0;s<=l.length;s+=1){const p=l.at(s);if(Math.hypot(p.x-x,p.y-y)<l.lane.half+margin)return true}
  return false;
});
const near=(x,y)=>x>560&&x<760&&y>440&&y<1230;
for(const t of land.forest.trees)if(near(t.x,t.y))assert.ok(!onLane(t.x,t.y,.3),`Baum auf der Fahrbahn bei ${t.x.toFixed(1)}, ${t.y.toFixed(1)}`);
for(const t of land.forest.understory)if(near(t.x,t.y))assert.ok(!onLane(t.x,t.y,0),`Busch auf der Fahrbahn bei ${t.x.toFixed(1)}, ${t.y.toFixed(1)}`);
const obstacles=[...route.obstacles.values()].flat().filter(o=>near(o.x,o.y));
for(const l of lanes)for(let s=0;s<=l.length;s+=1){
  const p=l.at(s);
  for(const o of obstacles)assert.ok(Math.hypot(o.x-p.x,o.y-p.y)>o.r+l.lane.half-.9,`Hindernis auf ${l.lane.name} bei ${s} m`);
}

// The cliffs: 30–60 m high along most of their length, and steep.
let tall=0,highest=0;
for(let y=600;y<=1240;y+=10){
  const c=cliffAt(y),x=shoreline(y);
  const top=elevation(x-c.edge-1,y),foot=elevation(x-Math.max(0,c.foot-.5),y);
  highest=Math.max(highest,top-foot);
  if(top-foot>=30)tall++;
  if(y>=780&&y<=1180){
    assert.ok(top-foot>=30&&top-foot<=60,`Klippe bei ${y}: ${(top-foot).toFixed(1)} m`);
    assert.ok((top-foot)/(c.edge+1-c.foot)>1.8,`Klippe bei ${y} zu flach`);
  }
}
assert.ok(tall>=40&&highest<=60,`hohe Klippen: ${tall} Schnitte, höchste ${highest.toFixed(1)} m`);
// The rock reaches the top of the walls, and the sea stacks stand offshore.
let rockTop=0,stacks=0,surf=0;
let previous=null;
for(const mesh of route.rockMeshes){
  const {kind,data,cols,rows}=mesh;
  if(kind==='coast'){
    if(previous)for(let j=0;j<=rows;j++){
      const left=6*j*(cols+1),right=left+6*cols;
      assert.deepEqual(data.subarray(left,left+6),previous.subarray(right,right+6),'Naht zwischen den Felswänden');
    }
    previous=data;
  }
  for(let k=0;k<data.length;k+=6){
    const x=data[k],y=data[k+1],z=data[k+2];
    if(kind==='coast'&&y>=990&&y<=1010)rockTop=Math.max(rockTop,z);
    if(kind==='stack'&&y>=1000&&y<=1100&&shoreline(y)-x<-8&&z>15)stacks++;
  }
}
assert.ok(route.rockMeshes.some(m=>m.kind==='arch'),'Felsbogen als Mesh');
for(let i=0;i<land.count;i++){
  const k=15*i,d=land.data,y=d[k+1];
  if(y<1000||y>1100)continue;
  if(Math.floor(d[k+14])===M.mesaFar)assert.ok(d[k+2]<10,'Keine Fernkopie der Steilwand');
  if(Math.floor(d[k+14])===M.cliffSurf)surf++;
}
assert.ok(rockTop>45,'Fels bis '+rockTop.toFixed(1)+' m');
assert.ok(stacks>200,'Felsnadeln vor der Küste');
assert.ok(surf>300,'Brandung am Fuß der Klippen');

// Rails where the rim is close, gaps where the clifftop is wide.
const rails=route.cliffRails??[];
const railed=rails.reduce((sum,[a,b])=>sum+Math.hypot(b.x-a.x,b.y-a.y),0);
assert.ok(rails.length>=2&&railed>150,'Leitplanke auf '+railed.toFixed(0)+' m');

// The zone and the fast-travel stop.
assert.equal(zoneAt(start.x+5,950,{place:()=>null}).name,'Cabo de los Farallones');
assert.ok(lanes.some(l=>gap(l,cliffView.x,cliffView.y)<1),'Schnellreiseziel auf der Aussichtsbucht');

// Off the road where there is no rail: the car goes over the edge and is put back on the road.
const solid=(x,y)=>obstacles.some(o=>Math.hypot(o.x-x,o.y-y)<o.r+1.2);
let fall=null;
for(let s=120;s<road.length-80&&!fall;s+=3){
  const p=road.at(s),side=p.nx>0?1:-1,c=cliffAt(p.y);
  if(c.c<.95||p.y>1000)continue;
  let clear=true;
  for(let off=2;off<shoreline(p.y)-p.x-c.edge+2&&clear;off+=1)if(solid(p.x+side*off,p.y))clear=false;
  if(clear)fall={x:p.x,y:p.y};
}
assert.ok(fall,'eine Stelle ohne Leitplanke');
const car={};resetVehicle(car,route,{x:fall.x,y:fall.y,angle:Math.PI/2});
let message=null,lowest=Infinity;
for(let i=0;i<120*20&&!message&&!car.afloat;i++){
  stepVehicle(car,{gas:true,brake:false,steer:0,hand:false},route,1/120);
  lowest=Math.min(lowest,car.z);
  if(car.recovered){message=car.recovered;car.recovered=false}
}
// With full throttle the car flies out over the rocks into the sea: there it floats as
// a boat (boat-physics.js, tests/boat.mjs) and nobody fetches it back.
assert.ok(car.afloat||message==='Vehicle recovered to the cliff road',`kein Sturz (tiefster Punkt ${lowest.toFixed(1)} m)`);
if(car.afloat){
  assert.ok(car.x>shoreline(car.y)+3&&lowest<1,'es landet im Wasser vor dem Klippenfuß');
  assert.equal(message,null,'und wird nicht zurückgesetzt');
}else assert.ok(onLane(car.x,car.y,0),'zurück auf der Straße');
// A car that comes down on the rocks at the foot is put back on the cliff road.
{
  let foot=null;
  for(let off=3;off<16&&!foot;off+=1){
    const x=shoreline(fall.y)-off,z=route.surface(x,fall.y);
    if(z>.4&&cliffRescue(x,fall.y,z+.6))foot={x,y:fall.y};
  }
  assert.ok(foot,'der Klippenfuß liegt trocken');
  const down={};resetVehicle(down,route,{...foot,angle:Math.PI/2});
  stepVehicle(down,{gas:false,brake:false,steer:0,hand:false},route,1/120);
  assert.equal(down.recovered,'Vehicle recovered to the cliff road');
  assert.ok(!down.afloat&&onLane(down.x,down.y,0),'zurück auf der Straße');
}
// Behind a rail the car stays on top.
const [a,b]=rails[0];
let railS=0,best=1e9;
for(let s=0;s<road.length;s+=1){const p=road.at(s),d=Math.hypot(p.x-(a.x+b.x)/2,p.y-(a.y+b.y)/2);if(d<best){best=d;railS=s}}
const r=road.at(railS),stay={};resetVehicle(stay,route,{x:r.x,y:r.y,angle:r.nx>0?Math.PI/2:-Math.PI/2});
for(let i=0;i<120*6;i++)stepVehicle(stay,{gas:true,brake:false,steer:0,hand:false},route,1/120);
assert.ok(!stay.recovered&&stay.z>route.surface(r.x,r.y)-3,'die Leitplanke hält das Auto');
console.log(`cliffs ok: ${road.length.toFixed(0)} m Klippenstraße, Klippen bis ${highest.toFixed(1)} m, ${railed.toFixed(0)} m Leitplanke`);
