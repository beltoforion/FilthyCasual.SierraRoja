// The yard of the industrial quarter: every wheel, landing leg, pallet and post
// stands on the ground under it, vehicles are obstacles and shelters from rain,
// and nothing in the yard sheds window light at night.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape} from '../src/world.js';
import {industrialGround} from '../src/townscape.js';
import {bakeWindowLight} from '../src/window-light.js';
import {M} from '../src/materials.js';
import {plateEdge} from '../src/plates.js';

const route=makeCourse(),land=makeLandscape(route);
const {contacts,vehicles,stacks}=route.townscape,{models,instances}=land.facades;
const count=kind=>contacts.filter(c=>c.kind===kind).length;

// Two trailers: three axles with a wheel on each side, two landing legs.
assert.ok(vehicles.length>=2,'Fahrzeuge im Hof');
assert.equal(count('wheel'),6*vehicles.length,'sechs Räder je Auflieger');
assert.equal(count('leg'),2*vehicles.length,'zwei Stützen je Auflieger');
assert.ok(count('foot')>=20,'Fässer, Paletten und Waren');

// What is recorded as standing on the ground is at the height of the ground there.
for(const c of contacts){
  const off=c.z-route.surface(c.x,c.y);
  // Sleepers under containers reach into the ground where it rises; nothing floats.
  if(c.kind==='sleeper')assert.ok(off<.02,`Schwelle bei ${c.x.toFixed(1)},${c.y.toFixed(1)} schwebt ${off.toFixed(3)} m`);
  else assert.ok(Math.abs(off)<.02,`${c.kind} bei ${c.x.toFixed(1)},${c.y.toFixed(1)} steht ${off.toFixed(3)} m neben dem Boden`);
}

// And the splats are really there: the lowest splat of a template near each such point
// lies at the ground, not above it (the old trailer's wheels hung half a metre up).
const yard=instances.filter(i=>i.unlit&&i.c===1&&i.s===0&&i.width===1&&i.scale===1);
// How far a splat reaches below its middle. A plate (plates.js) is a rectangle of
// plateEdge sigma: its long axis Z leans with the gradient, its other axis is the
// turned y axis carried along by the same tilt.
function reachDown(d,k){
  const sy=d[k+4],sz=d[k+5],a=d[k+9],gx=d[k+12],gy=d[k+13];
  if(Math.floor(d[k+14])!==M.masonryStone)return sz;
  const n=Math.hypot(gx,gy,1),zx=-gx/n,zy=-gy/n,zz=1/n;
  return plateEdge*(sz*zz+sy*Math.abs(Math.sin(a)*zx-Math.cos(a)*zy));
}
function lowest(c,radius){
  let low=Infinity;
  for(const i of yard){
    if(Math.hypot(i.x-c.x,i.y-c.y)>i.reach+radius)continue;
    const m=models[i.model],d=m.cloud.data;
    // The far level is a few broad stand-ins; the parts themselves follow it.
    for(let n=m.coarse;n<m.cloud.count;n++){
      const k=n*15;
      if(Math.hypot(i.x+d[k]-c.x,i.y+d[k+1]-c.y)<radius)low=Math.min(low,i.z+d[k+2]-reachDown(d,k));
    }
  }
  return low;
}
for(const c of contacts){
  if(c.kind==='sleeper')continue;
  const wide=c.kind==='foot',low=lowest(c,wide?.8:.3)-c.z,slack=wide?.1:.06;
  // Posts are set into the ground; wheels, legs and goods rest on it.
  assert.ok(low>(c.kind==='post'?-.35:-slack)&&low<slack,`${c.kind} bei ${c.x.toFixed(1)},${c.y.toFixed(1)}: unterster Splat ${low.toFixed(3)} m über dem Boden`);
}
// Wheels are tyres, not rings: splats lie all the way from the tread to the hub.
for(const c of contacts.filter(c=>c.kind==='wheel')){
  const bands=new Set();
  for(const i of yard){
    if(Math.hypot(i.x-c.x,i.y-c.y)>i.reach+1)continue;
    const d=models[i.model].cloud.data;
    for(let n=models[i.model].coarse;n<models[i.model].cloud.count;n++){
      const k=n*15,h=i.z+d[k+2]-c.z;
      if(Math.hypot(i.x+d[k]-c.x,i.y+d[k+1]-c.y)<.25&&h>=0&&h<1.1)bands.add(Math.floor(h/.14));
    }
  }
  assert.ok(bands.size>=7,`Rad bei ${c.x.toFixed(1)},${c.y.toFixed(1)} ist geschlossen`);
}

// Containers stand level on the highest ground under them; sleepers carry the rest.
assert.ok(stacks.length>=10,'Containerstapel');
for(const k of stacks){
  const lx=k.along?3.03:1.22,ly=k.along?1.22:3.03;
  const under=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([a,b])=>route.surface(k.x+a*lx,k.y+b*ly));
  assert.ok(k.z-Math.max(...under)<.05&&k.z-Math.max(...under)>-.01,'Container steht auf dem höchsten Punkt');
  if(k.z-Math.min(...under)>.08)
    assert.ok(contacts.some(c=>c.kind==='sleeper'&&Math.abs(c.x-k.x)<lx+.2&&Math.abs(c.y-k.y)<ly+.2),'Schwellen unter dem Container');
}

// The car collides with each vehicle along both sides, and rain stops under it.
const obstacleNear=(x,y)=>{
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
    for(const o of route.obstacles.get((Math.floor(x/20)+i)+','+(Math.floor(y/20)+j))??[])
      if(Math.hypot(o.x-x,o.y-y)<o.r+.8)return true;
  return false;
};
for(const v of vehicles){
  for(let t=0;t<=1;t+=.1)for(const [x,y] of [[v.x+(v.x1-v.x)*t,v.y],[v.x+(v.x1-v.x)*t,v.y1],[v.x,v.y+(v.y1-v.y)*t],[v.x1,v.y+(v.y1-v.y)*t]])
    assert.ok(obstacleNear(x,y),`${v.kind} bei ${x.toFixed(1)},${y.toFixed(1)} ist kein Hindernis`);
  assert.ok(route.rainShelters.some(r=>r[0]<=v.x+.01&&r[1]<=v.y+.01&&r[2]>=v.x1-.01&&r[3]>=v.y1-.01),`${v.kind} ohne Regendach`);
  assert.ok(v.top-route.surface((v.x+v.x1)/2,(v.y+v.y1)/2)>3.5,'Auflieger ist ein Kofferaufbau');
}

// Nothing in the yard is a window: goods, vehicles, fence, containers and silos shed no
// light on the ground at night.
const g=industrialGround;
const lit=bakeWindowLight(instances.filter(i=>i.x>348&&i.x<408&&i.y>-199&&i.y<-147));
assert.ok(!lit||lit.values.every(v=>v===0),'im Hof leuchtet kein Fensterlicht');
assert.ok(instances.some(i=>!i.unlit&&i.x>g.x0&&i.x<g.x1&&i.y>g.y0&&i.y<g.y1),'die Hallen behalten ihre Fenster');

// The yard is built once and stays small: marks and joints are few, templates modest.
let marks=0;
for(let i=0;i<land.count;i++){
  const k=i*15,x=land.data[k],y=land.data[k+1];
  if(land.data[k+11]===6&&x>g.x0&&x<g.x1&&y>g.y0&&y<g.y1)marks++;
}
assert.ok(marks>600&&marks<4000,`Markierungen und Fugen: ${marks}`);
console.log(`Industriehof: ${vehicles.length} Auflieger, ${contacts.length} Aufstandspunkte, ${marks} Markierungen`);
