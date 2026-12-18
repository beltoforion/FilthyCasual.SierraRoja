import assert from 'node:assert/strict';
import {makeDisasters} from '../src/disasters.js';
import {makeDisasterView,disasterLimit,disasterHaze} from '../src/disaster-view.js';
import {makeImpactMap} from '../src/meteor.js';
import {makeWaterSystem} from '../src/tsunami.js';
import {makeHealWave} from '../src/heal.js';

const view={x:0,y:0,angle:0};
function scenario(){
  const route={roads:[{points:[[-1300,-500],[500,700]]}],nearest:()=>({d:80,half:4}),
    rainShelters:[[-6,36,6,48,100]],ground:(x,y)=>Math.max(3,60+.52*y)};
  route.impacts=makeImpactMap(route);
  const w=route.hydrology=route.tsunami=makeWaterSystem(route);
  while(!w.water)w.step(0,{snow:true});
  const d=makeDisasters(route);
  route.heal=makeHealWave([route.impacts,w,d]);
  return {d,w,route};
}
const run=(d,n,v)=>{for(let i=0;i<n;i++)d.step(.1,v)};
const total=a=>a.reduce((s,v)=>s+v,0);
function draw(d){
  const renderer=makeDisasterView(),cam={eye:[0,-80,70],forward:[0,1,0]};
  let rows=0;
  const store={uploadRows(first,n,data){
    assert.equal(first,1);rows=n;assert.ok(data.every(Number.isFinite));
    assert.ok(n*512<=disasterLimit);
  }};
  const batch=renderer.upload(store,2048,d,cam,true);
  assert.ok(rows&&batch.sky.count>0);
  assert.equal(batch.sky.runs.reduce((n,r)=>n+r.count,0),batch.sky.count);
  return batch;
}
{
  const {d,w,route}=scenario();
  assert.equal(d.active,false);
  run(d,200);assert.equal(d.time,0);
  assert.deepEqual(d.names,{sand:'Sandstorm',snow:'Avalanche'});
  w.cycle.restoreSnow(w.cycle.snow.slice().fill(.0002));
  const e=d.start('snow',view);
  assert.ok(e&&!e.seeded);
  assert.ok(d.start('sand',view));
  run(d,16);
  assert.ok(e.fronts[0].y<e.y-10);
  const second=d.start('snow',view);
  assert.ok(second&&Math.hypot(e.x-second.x,e.y-second.y)>=30);
  assert.ok(d.start('sand',{...view,angle:Math.PI/2}));
  run(d,4);
  assert.equal(e.t,2);
  assert.equal(second.t,.4);
  assert.ok(second.fronts[0].y<second.y);
  assert.equal(d.events.size,4);
  assert.ok(draw(d).world.count>0);
  const copy=makeDisasters(route),saved=structuredClone(d.save());
  // Ignore obsolete events in a save while resuming both supported ones.
  saved.events.push({kind:'obsolete'});
  copy.restore(saved);
  assert.deepEqual(copy.save(),d.save());
  assert.equal(copy.status(),'Avalanche ×2 · Sandstorm ×2');
  assert.ok(draw(copy).world.count>0);
  run(copy,511);
  assert.equal(copy.status(),'Sandstorm');
  assert.equal([...copy.events][0].t,51.5);
  run(copy,540);
  assert.ok(!copy.active);
  route.heal.start(0,0);
  assert.equal(d.active,false);
  assert.equal(d.start('snow',view),null);
  assert.equal(d.start('sand',view),null);
}
{
  const {d}=scenario(),car={...view,vx:0,vy:0,z:60};
  d.start('sand',view);
  d.start('sand',{...view,angle:Math.PI});
  run(d,140,car);
  assert.equal(d.sandAt(0,0,60),1);
  assert.equal(d.sandWind(0,0),null);
  assert.ok(Math.hypot(car.vx,car.vy)<1e-8);
  assert.ok(d.sandWind(0,240).to[1]<-20);
  assert.ok(d.sandWind(0,-240).to[1]>20);
}
{
  // More than 2,048 potential particles. Late events must still be visible.
  const {d}=scenario();
  for(let i=0;i<10;i++)d.start('sand',view);
  d.start('snow',view);
  run(d,12);
  const batch=draw(d);
  assert.ok(batch.world.count>0&&batch.world.count+batch.sky.count<=disasterLimit);
  run(d,135);
  assert.ok(Math.hypot(...d.sandWind(0,0).to)<=29.000001);
}
{
  const {d,w}=scenario();
  const e=d.start('snow',view);
  assert.ok(e.seeded);
  const pack=total(w.cycle.snow),cover=w.snowAt(e.x,e.y);
  assert.ok(pack>0&&cover>0);
  run(d,40);
  assert.ok(w.snowAt(e.x,e.y)<cover);
  assert.ok(Math.abs(total(w.cycle.snow)-pack)<1e-10);
}
{
  const {d}=scenario(),car={...view,vx:0,vy:0,z:60};
  d.start('sand',view);
  run(d,30,car);assert.equal(car.vy,0);draw(d);
  run(d,110,car);assert.ok(car.vy<0);
  assert.ok(d.sandWind(0,0).to[1]<-20);
  const air={skyZenith:[0,0,1],skyHorizon:[0,0,1],hazeMurk:[0,45,0,0],skyGlow:[],skyAnti:[],skyHalo:[]};
  disasterHaze(d,[0,0,60],{atmosphere:air},false);
  assert.ok(air.hazeMurk[0]>.2&&air.skyHorizon[0]>air.skyHorizon[2]);
  assert.equal(d.sandAt(1000,0,60),0);
  run(d,410,car);assert.equal(d.active,false);
}
console.log('Avalanche, sandstorm, recovery and air batches passed');
