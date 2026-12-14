import assert from 'node:assert/strict';
import {createTraffic} from '../src/traffic.js';
import {makeNetwork} from '../src/traffic-routes.js';
import {random} from '../src/cloud.js';
import {makeCourse} from '../src/world.js';
import {gridX,gridY} from '../src/regions.js';

const rng=random(88781),options={random:()=>rng(0,1)};
const route=makeCourse(),traffic=createTraffic(route,options),empty={x:1e6,y:1e6,speed:0,angle:0};
const goals=traffic.cars.map(c=>c.destination);
assert.ok(new Set(goals).size>30);
assert.ok(goals.some(p=>p.x< -2000)&&goals.some(p=>p.y>1000)&&goals.some(p=>p.y< -700));
const stopped=new Float64Array(traffic.cars.length),visited=new Set();
let longest=0;
for(let tick=0;tick<12000;tick++){
  traffic.step(.1,empty);
  for(const [i,c] of traffic.cars.entries()){
    stopped[i]=c.speed<.18?stopped[i]+.1:0;
    longest=Math.max(longest,stopped[i]);
    assert.ok(stopped[i]<30,'Stau bei '+[c.x,c.y]);
    if(c.path.plan&&c.range<7&&c.junction)visited.add(c.junction.x+','+c.junction.y);
  }
}
for(const x of gridX)for(const y of gridY)assert.ok(visited.has(x+','+y));
assert.ok(traffic.cars.every(c=>c.rolled>2000&&c.arrivals>0&&c.destination));
assert.ok(traffic.cars.some((c,i)=>c.destination!==goals[i]));
// The road originally chosen is flooded after planning. Rerouting has
// to leave the approach unchanged. At a complete closure cars wait.
let blocked=false,all=false,goal;
const network=makeNetwork(route.roads,(x,y)=>all||blocked&&Math.hypot(x-goal.x,y-goal.y)<4,()=>.15);
const edge=network.edges.find(e=>e.from.x===368&&e.from.y===0&&e.to.x===416&&e.to.y===0);
const path=network.drive(edge);
goal=path.at(path.length);
const start=path.at(2);
blocked=true;network.step(1);path.plan(2);
assert.deepEqual(path.at(2),start);
assert.ok(Math.hypot(path.at(path.length).x-goal.x,path.at(path.length).y-goal.y)>15);
all=true;network.step(1);path.plan(2);assert.ok(path.closedExit);
all=false;network.step(1);path.plan(2);assert.ok(!path.closedExit);
// The player can hold up traffic. The queue must move when they leave.
const t=createTraffic(route,options),c=t.cars[0],player={x:c.x+c.sin*14,y:c.y+c.cos*14,angle:c.angle,speed:0};
for(let i=0;i<200;i++)t.step(.1,player);
assert.ok(c.speed<.1&&Math.hypot(c.x-player.x,c.y-player.y)>5);
const before=c.s;
for(let i=0;i<300;i++)t.step(.1,empty);
assert.ok(c.s>before+30);
console.log(traffic.cars.length,'Fahrzeuge,',visited.size,'Kreuzungen, längster Halt',longest.toFixed(1),'s');
