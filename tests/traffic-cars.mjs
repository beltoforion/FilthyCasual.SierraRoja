import assert from 'node:assert/strict';
import {makeTrafficFleet,trafficReach} from '../src/traffic-cars.js';
import {createTraffic,makeTrafficCar} from '../src/traffic.js';
import {makeCourse} from '../src/world.js';
import {M} from '../src/materials.js';

const fleet=makeTrafficFleet(),{types}=fleet;
// Several kinds of vehicle, each in three levels of detail stored one after another.
assert.ok(types.length>=5,'Fahrzeugtypen: '+types.length);
assert.equal(new Set(types.map(t=>t.name)).size,types.length);
let end=0;
const stat=(first,count)=>{
  const d=fleet.data,s={top:0,front:-9,rear:9,wide:0,mats:new Set(),low:9};
  for(let i=first;i<first+count;i++){
    const k=i*15;
    for(let j=0;j<15;j++)assert.ok(Number.isFinite(d[k+j]));
    assert.ok(d[k+3]>0&&d[k+4]>0&&d[k+5]>0);
    if(d[k+11]===7)continue; // the shadow under the car
    s.top=Math.max(s.top,d[k+2]);s.low=Math.min(s.low,d[k+2]);s.front=Math.max(s.front,d[k+1]);s.rear=Math.min(s.rear,d[k+1]);
    s.wide=Math.max(s.wide,Math.abs(d[k]));s.mats.add(d[k+14]);
  }
  return s;
};
const shapes={};
for(const type of types){
  assert.equal(type.levels.length,3,type.name);
  const [near,mid,far]=type.levels;
  for(const level of type.levels){assert.equal(level.first,end,type.name+': Stufen liegen lückenlos hintereinander');end+=level.count}
  // Clearly more detail than the single old model (3,967 splats), and cheap far away.
  assert.ok(near.count>=14000&&near.count<=32000,`${type.name}: ${near.count} Splats in der Nähe`);
  assert.ok(mid.count>=1800&&mid.count<=6500,`${type.name}: ${mid.count} Splats auf mittlere Entfernung`);
  assert.ok(far.count>=250&&far.count<=1300,`${type.name}: ${far.count} Splats in der Ferne`);
  for(const level of type.levels){
    const s=stat(level.first,level.count);
    for(const m of [M.trafficPaint,M.trafficTailLamp,M.trafficHeadlamp])assert.ok(s.mats.has(m),`${type.name}: Material ${m} fehlt`);
    assert.ok(s.low>-.01&&s.top<2.3&&s.wide<1.15&&s.front<2.6&&s.rear>-2.6,`${type.name}: Maße ${JSON.stringify(s)}`);
    // Every level shows the same vehicle.
    const n=stat(near.first,near.count);
    assert.ok(Math.abs(s.top-n.top)<.12&&Math.abs(s.front-n.front)<.12&&Math.abs(s.rear-n.rear)<.12,`${type.name}: Stufen gleich groß (${[s.top,n.top,s.front,n.front,s.rear,n.rear].map(v=>v.toFixed(2))})`);
  }
  // Four wheels stand on the ground: dark rubber close to the road at each corner.
  const d=fleet.data;
  for(const sx of [-1,1])for(const wy of type.wheels){
    let rubber=0;
    for(let i=near.first;i<near.first+near.count;i++){
      const k=i*15;
      if(Math.sign(d[k])===sx&&Math.abs(d[k+1]-wy)<.12&&d[k+2]<.08&&d[k+6]<.25)rubber++;
    }
    assert.ok(rubber>=6,`${type.name}: Rad bei y ${wy} steht nicht auf dem Boden`);
  }
  shapes[type.name]=stat(near.first,near.count);
}
assert.equal(end,fleet.count);
// The types differ in silhouette, not only in paint.
const tops=Object.values(shapes).map(s=>s.top),lengths=Object.values(shapes).map(s=>s.front-s.rear);
assert.ok(Math.max(...tops)-Math.min(...tops)>.45,'Höhen unterscheiden sich');
assert.ok(Math.max(...lengths)-Math.min(...lengths)>.9,'Längen unterscheiden sich');
// The pickup has an open bed behind its cab.
{
  const type=types.find(t=>t.name==='pickup'),{first,count}=type.levels[0],d=fleet.data;
  let above=0;
  for(let i=first;i<first+count;i++)if(d[i*15+1]<-.9&&d[i*15+1]>-2.2&&d[i*15+2]>1.45)above++;
  assert.equal(above,0,'über der Ladefläche ist kein Dach');
}
assert.ok(trafficReach[0]>20&&trafficReach[1]>trafficReach[0]);

// Building twice gives the same fleet.
const again=makeTrafficFleet();
assert.equal(again.count,fleet.count);
assert.deepEqual(Array.from(again.data.subarray(0,300)),Array.from(fleet.data.subarray(0,300)));

// Every car on the road has a type, and the roads carry a mix.
const traffic=createTraffic(makeCourse());
const seen=new Set(traffic.cars.map(c=>c.type));
assert.ok(traffic.cars.every(c=>Number.isInteger(c.type)&&c.type>=0&&c.type<types.length));
assert.equal(seen.size,types.length,'jeder Typ fährt irgendwo');
// Wheels are groups of their own, so they can turn and steer: four per level,
// front left, front right, rear left, rear right, each gathered around its hub.
assert.equal(fleet.wheelSpans.length,types.length*3*4);
for(const [n,span] of fleet.wheelSpans.entries()){
  const type=types[Math.floor(n/12)],level=type.levels[Math.floor(n/4)%3],d=fleet.data;
  assert.equal(span.index,n%4);
  assert.ok(span.first>=level.first&&span.first+span.count<=level.first+level.count&&span.count>=5,type.name);
  const hub=[(span.index%2?1:-1)*type.hub.x,span.index<2?type.hub.front:type.hub.rear,type.hub.R];
  for(let i=span.first;i<span.first+span.count;i++){
    const k=i*15;
    assert.ok(Math.hypot(d[k+1]-hub[1],d[k+2]-hub[2])<type.hub.R+.02&&Math.abs(d[k]-hub[0])<.14,`${type.name}: Radsplat abseits der Nabe`);
    // Round samples turn without changing shape.
    assert.ok(d[k+3]===d[k+4]&&d[k+4]===d[k+5]);
  }
}
// On the road the wheels roll with the distance driven and steer into bends.
{
  const town=createTraffic(makeCourse()),player={x:3000,y:3000,angle:0,speed:0};
  let steered=0,straight=0;
  const start=town.cars.map(c=>c.s);
  for(let i=0;i<600;i++){
    town.step(.05,player);
    for(const c of town.cars){
      assert.ok(Math.abs(c.steer)<=.6001&&Number.isFinite(c.rolled));
      if(Math.abs(c.steer)>.08)steered++;
      if(Math.abs(c.steer)<.01)straight++;
    }
  }
  for(const [i,c] of town.cars.entries())assert.ok(Math.abs(c.rolled-Math.abs(c.s-start[i]))<.5,'die Räder rollen so weit, wie das Auto fährt');
  assert.ok(steered>200&&straight>2000,`Lenkeinschlag in Kurven (${steered}) und Geradeauslauf (${straight})`);
  // A right-hand bend steers to the right: the heading grows while the wheels point that way.
  const c=town.cars[0];let agree=0,turns=0;
  for(let i=0;i<2000;i++){
    const before=c.angle;town.step(.05,player);
    const turn=Math.atan2(Math.sin(c.angle-before),Math.cos(c.angle-before));
    if(Math.abs(turn)>.004){turns++;if(Math.sign(turn)===Math.sign(c.steer))agree++}
  }
  assert.ok(turns>20&&agree>turns*.8,`Lenkrichtung folgt der Kurve (${agree} von ${turns})`);
}
// Parked cars are still built from a single cloud.
assert.ok(makeTrafficCar().count>=14000);
console.log(`traffic-cars ok: ${types.map(t=>`${t.name} ${t.levels.map(l=>l.count).join('/')}`).join(', ')}`);
