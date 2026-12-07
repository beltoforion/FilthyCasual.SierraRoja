// The red rock around the Arco Rojo (sandstone.js): the arch stands in its fin
// among fins, butte, spire, hoodoos and slickrock; the rock keeps off the roads,
// the walls stop the car, the slickrock and the way through the arch can be driven.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,elevation} from '../src/world.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';
import {M} from '../src/materials.js';

const route=makeCourse(),land=makeLandscape(route),rock=route.sandstone;
assert.ok(rock,'Der Sandstein des Arco Rojo fehlt');
const kinds=rock.bodies.reduce((n,b)=>(n[b.kind]=(n[b.kind]??0)+1,n),{});
assert.ok(kinds.fin>=6&&kinds.butte>=2&&kinds.spire>=1&&kinds.hoodoo>=8&&kinds.beehive>=3&&kinds.pedestal===1&&kinds.ledge>=3,
  'Formationen: '+JSON.stringify(kinds));
assert.ok(rock.bodies.some(b=>b.window),'Ein Fenster in einer Finne');
assert.ok(rock.bodies.some(b=>b.alcoves?.length),'Nischen in den Wänden');

// Off the roads: every footprint keeps clear of carriageways, side roads and tracks.
const edge=(x,y)=>{const n=route.nearest(x,y);return n.d+(n.pad||0)-4.42};
for(const b of rock.bodies)for(const [x,y] of b.outline)
  assert.ok(edge(x,y)>6,`${b.name} reicht bei ${x.toFixed(0)}, ${y.toFixed(0)} an die Straße (${edge(x,y).toFixed(1)} m)`);
for(const o of rock.obstacles)assert.ok(edge(o.x,o.y)>o.r+1.5,`Hindernis bei ${o.x.toFixed(0)}, ${o.y.toFixed(0)} auf der Straße`);
// The road surface itself is not raised by slickrock, drifts or debris.
for(const road of route.roads)for(let s=0;s<=road.length;s+=4){
  const p=road.at(s);
  if(p.x<120||p.x>550||p.y<-915||p.y>-575)continue;
  assert.ok(rock.ownRise(p.x,p.y)<.01,`Fels hebt die Fahrbahn bei ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`);
}

// Obstacles: every wall, tower and block has contact points in its footprint.
const obstacles=[...route.obstacles.values()].flat();
for(const b of rock.bodies){
  const inside=obstacles.filter(o=>rock.solidAt(o.x,o.y)&&b.outline.some(([x,y])=>Math.hypot(x-o.x,y-o.y)<12));
  assert.ok(inside.length>0,`${b.name} hat keine Hindernisse`);
}
assert.ok(rock.blocks.length>60,'Abgebrochene Blöcke');

// The arch is still there: its striped rock spans the opening above the ground.
const archRock=[];
for(let i=0;i<land.count;i++){
  const k=15*i;
  if(land.data[k+14]===M.solidRock&&Math.abs(land.data[k]-322)<40&&Math.abs(land.data[k+1]+756)<20)archRock.push(i);
}
assert.ok(archRock.length>20000,'Der Bogen ist da ('+archRock.length+' Splats)');
const roof=archRock.filter(i=>{const k=15*i,x=land.data[k];return Math.abs(x-321.4)<5&&land.data[k+2]>elevation(x,land.data[k+1])+14});
assert.ok(roof.length>300,'Der Bogen überspannt die Öffnung');

// The car stops at the wall of a fin, climbs a slickrock dome and drives through the arch.
const solidHits=[];
for(const [x,y,angle] of [[330,-787,Math.PI],[371,-783,Math.PI],[455,-800,Math.PI],[300,-745,Math.PI/2]]){
  const car={};resetVehicle(car,route,{x,y,angle});
  for(let i=0;i<120*5;i++){
    stepVehicle(car,{gas:true,brake:false,steer:0,hand:false},route,1/120);
    if(rock.solidAt(car.x,car.y))solidHits.push([x,y,car.x.toFixed(1),car.y.toFixed(1)]);
  }
}
assert.equal(solidHits.length,0,'Das Auto fährt in den Fels: '+JSON.stringify(solidHits.slice(0,3)));
const dome=[278,-850];
assert.ok(route.surface(...dome)>elevation(...dome)+4,'Die Slickrock-Kuppel hebt den Boden');
{
  const car={};resetVehicle(car,route,{x:dome[0]-26,y:dome[1],angle:Math.PI/2});
  let top=-Infinity;
  for(let i=0;i<120*6;i++){stepVehicle(car,{gas:true,brake:false,steer:0,hand:false},route,1/120);top=Math.max(top,car.z-elevation(car.x,car.y))}
  assert.ok(top>3&&Math.abs(car.roll)<.9,'Über die Kuppel fahren (höchstens '+top.toFixed(1)+' m)');
}
{
  const car={};resetVehicle(car,route,{x:321.4,y:-734,angle:Math.PI});
  for(let i=0;i<120*6;i++)stepVehicle(car,{gas:true,brake:false,steer:0,hand:false},route,1/120);
  assert.ok(car.y< -775,'Durch den Bogen fahren: endet bei '+car.x.toFixed(0)+', '+car.y.toFixed(0));
}
// No ground cover grows on the bare rock; the open country leaves the rock alone.
assert.equal(route.rockBare(330,-797.2),1);
assert.ok(rock.authored(330,-797.2)===1&&rock.authored(150,-900)<1);
// Desert plants grow between the rocks, never inside them.
assert.ok(rock.flora.size>200,'Wüstenpflanzen zwischen den Felsen: '+rock.flora.size);
for(const t of rock.flora)assert.ok(!rock.solidAt(t.x,t.y),'Pflanze im Fels');
console.log(`sandstone ok: ${rock.bodies.length} Formationen, ${rock.blocks.length} Blöcke, ${rock.patches} Felsproben, `+
  `${rock.splats} Splats, ${rock.obstacles.length} Hindernisse, ${rock.flora.size} Pflanzen`);
