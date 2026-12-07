import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,elevation} from '../src/world.js';
import {torii,pagodaAt,hallAt,courtDistance} from '../src/shrine.js';
import {wildCell} from '../src/wilds.js';

// The shrine above the Valle de los Cerezos: a lane from the coast road
// through the torii to the forecourt, solid buildings, a cleared forecourt
// and a dense forest around it.
const route=makeCourse(),land=makeLandscape(route),{road}=route.shrine;
assert.ok(route.roads.includes(road),'Die Zufahrt gehört zum Straßennetz');
const north=route.roads[16],start=road.at(0),end=road.at(road.length);
assert.ok(route.nearest(start.x,start.y).d<.01&&north.segments.some(s=>{
  const t=Math.max(0,Math.min(1,((start.x-s.x)*s.dx+(start.y-s.y)*s.dy)/(s.len*s.len)));
  return Math.hypot(start.x-s.x-t*s.dx,start.y-s.y-t*s.dy)<.1;
}),'Die Zufahrt zweigt von der nördlichen Küstenstraße ab');
assert.ok(courtDistance(end.x,end.y)<-5,'Die Zufahrt endet auf dem Vorplatz');
assert.ok(route.nearest(torii.x,torii.y).d<.05&&route.nearest(torii.x,torii.y).half<3,'Die schmale Zufahrt führt durch das Torii');
// The lane climbs gently, and the forecourt is level.
for(let s=1;s<road.length;s+=2){
  const a=road.at(s-1),b=road.at(s+1);
  assert.ok(Math.abs(route.surface(b.x,b.y)-route.surface(a.x,a.y))/2<.13,'Steigung der Zufahrt bei '+s.toFixed(0)+' m');
}
for(const [x,y] of [[pagodaAt.x,pagodaAt.y],[hallAt.x,hallAt.y],[torii.x+20,torii.y],[360,1000]])
  assert.ok(Math.abs(elevation(x,y)-elevation(pagodaAt.x,pagodaAt.y))<.01,'Vorplatz eben');
// Pagoda, hall, torii pillars and lanterns are solid; the gate stays open.
const solid=(x,y)=>(route.obstacles.get(Math.floor(x/20)+','+Math.floor(y/20))||[]).some(o=>Math.hypot(o.x-x,o.y-y)<o.r);
for(const [x,y,what] of [[pagodaAt.x,pagodaAt.y,'Pagode'],[pagodaAt.x+4,pagodaAt.y+4,'Pagodenecke'],[hallAt.x,hallAt.y+4,'Halle'],
  [torii.x,torii.y+3.35,'Torii-Pfeiler'],[torii.x,torii.y-3.35,'Torii-Pfeiler'],[torii.x+8,torii.y+4.4,'Steinlaterne']])
  assert.ok(solid(x,y),what+' ist ein Hindernis');
for(let s=0;s<road.length;s+=1){const p=road.at(s);assert.ok(!solid(p.x,p.y),'Hindernis auf der Zufahrt bei '+s+' m')}
// The pagoda is about 25 m tall.
let top=0;
for(let i=0;i<land.count;i++){
  const k=15*i;
  if(Math.hypot(land.data[k]-pagodaAt.x,land.data[k+1]-pagodaAt.y)<1)top=Math.max(top,land.data[k+2]);
}
const height=top-elevation(pagodaAt.x,pagodaAt.y);
assert.ok(height>23&&height<27,'Pagode '+height.toFixed(1)+' m hoch');
// No wild flora on the forecourt or the lane; no older trees there either.
let wild=0;
for(let iy=Math.floor(940/wildCell);iy<=Math.floor(1020/wildCell);iy++)for(let ix=Math.floor(180/wildCell);ix<=Math.floor(380/wildCell);ix++){
  const c=route.wilds.cell(ix,iy);
  for(const t of [...c.big,...c.small])if(courtDistance(t.x,t.y)<3||route.shrine.lane(t.x,t.y)<6)wild++;
}
assert.equal(wild,0,'Wildpflanzen auf Vorplatz oder Zufahrt');
assert.ok(land.forest.trees.every(t=>route.shrine.lane(t.x,t.y)>5.5),'Baum auf der Zufahrt');
assert.ok(land.forest.understory.every(t=>route.shrine.lane(t.x,t.y)>3.5&&courtDistance(t.x,t.y)>1),'Unterholz auf Zufahrt oder Vorplatz');
// Cherries line the lane, and a dense forest closes around the clearing.
const cherries=new Set(land.forest.trees.filter(t=>route.shrine.lane(t.x,t.y)<8&&courtDistance(t.x,t.y)>0).map(t=>t.model));
const forest=land.forest.trees.filter(t=>route.shrine.inWoodland(t.x,t.y)<.8&&courtDistance(t.x,t.y)>5);
assert.ok(cherries.size>=2&&forest.length>500,`Kirschallee ${cherries.size} Sorten, Wald ${forest.length} Bäume`);
const tallest=Math.max(...forest.map(t=>t.scale*10));
assert.ok(tallest>25,'Hohe Zedern im Wald');
console.log(`shrine ok: Zufahrt ${road.length.toFixed(0)} m, Pagode ${height.toFixed(1)} m, ${forest.length} Waldbäume`);
