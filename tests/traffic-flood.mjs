import assert from 'node:assert/strict';
import {makeCourse} from '../src/world.js';
import {makeNetwork} from '../src/traffic-routes.js';
import {createTraffic} from '../src/traffic.js';

const route=makeCourse(),road=route.nearest(205,1314).road;
assert.equal(road.lane.name,'Camino de la Sabana');
// The branch beyond the last junction has an intermediate destination.
// A flood beyond that destination must close the entire branch to entry.
let flooded=false;
const network=makeNetwork(route.roads,(x,y)=>flooded&&y>1480&&x>100&&x<200,()=>0);
const spur=network.edges.find(e=>e.road===road&&e.from.exits.length===3&&e.to.y>1400);
const incoming=spur.from.exits.find(e=>e.road===road&&e!==spur).reverse;
const path=network.drive(incoming);
assert.ok(path.at(path.length).y>1300);
flooded=true;
network.step(1);path.plan(0);
assert.ok(path.at(path.length).y<1300);
assert.ok(!path.closedExit);
flooded=false;
network.step(1);
const reopened=network.drive(incoming);
assert.ok(reopened.at(reopened.length).y>1300);

// Stop a line of cars on the actual narrow road, then raise the water
// under the leading car. The dry cars must leave via the opposite lane.
let shore=Infinity,rear=-Infinity;
const local={roads:[road],surface:()=>0,hydrology:{waterAt:(x,y)=>y>=shore||y<rear?1:null}};
const spawn=()=>createTraffic(local,{random:()=>.55});
const traffic=spawn(),cars=traffic.cars,lead=cars[2];
cars.splice(0,cars.length,lead);
for(let i=1;i<=6;i++){
  const car=spawn().cars[2];
  car.s=-8*i;car.speed=0;cars.push(car);
}
const p=road.at(490),player={x:p.x+p.nx*1.3,y:p.y+p.ny*1.3,speed:0,angle:Math.atan2(-p.ny,p.nx)};
const empty={x:1e5,y:1e5,speed:0,angle:0};
traffic.step(0,player);
for(let i=0;i<400;i++)traffic.step(.05,player);
assert.ok(cars.every(c=>c.speed<.2));
const stopped=lead.s;
shore=lead.y-1;
rear=cars.at(-1).y-10;
const positions=cars.map(c=>c.s);
for(let i=0;i<120;i++)traffic.step(.05,empty);
assert.ok(cars.every((c,j)=>Math.abs(c.s-positions[j])<.3),'no escape across a flooded return lane');
rear=-Infinity;
for(let i=0;i<740;i++){
  const prev=cars.map(c=>[c.x,c.y]);
  traffic.step(.05,empty);
  assert.equal(lead.s,stopped);
  for(const [j,c] of cars.entries()){
    if(c!==lead)assert.ok(c.y<shore);
    assert.ok(Math.hypot(c.x-prev[j][0],c.y-prev[j][1])<.81,'continuous movement');
    for(let k=0;k<j;k++)assert.ok(Math.hypot(c.x-cars[k].x,c.y-cars[k].y)>2.4);
  }
}
assert.ok(cars.slice(1).every(c=>c.y<1350&&c.cos<0));
shore=Infinity;
for(let i=0;i<120;i++)traffic.step(.05,empty);
assert.ok(lead.s>stopped+20,'stranded car leaves when water recedes');
console.log('Camino de la Sabana: six cars turned back, stranded car resumed after recession');
