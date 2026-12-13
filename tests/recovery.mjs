import assert from 'node:assert/strict';
import {makeImpactMap} from '../src/meteor.js';
import {makeFireMap,calm} from '../src/fire.js';
import {makeTracks} from '../src/tracks.js';
import {makeWilds,wildLimits} from '../src/wilds.js';

function town(boxes=[[-4,-4,4,4,19]]){
  const route={surface:()=>10,roads:[{points:[[0,0]]}],rainShelters:boxes};
  route.impacts=makeImpactMap(route,{margin:96});
  route.impacts.syncStructures();
  return route;
}
function advance(m,seconds,vehicle){
  for(let t=0;t<seconds;t+=5)m.recover(Math.min(5,seconds-t),vehicle);
}
function packed(m,x=0,y=0){
  const c=Math.floor((x-m.x0)/m.cell)+m.nx*Math.floor((y-m.y0)/m.cell);
  return m.texels[4*c+3]%65536;
}

// Surge, clearance, rising walls, interrupted by another disaster, reload.
{
  const route=town(),m=route.impacts;
  m.surgeBuilding(0,0,42);m.finishSurge();
  assert.ok(m.collapsed(0,0)&&m.clears(0,0));
  route.tsunami={levelAt:()=>12,active:true};
  advance(m,1200);
  assert.equal(m.rebuilding.save().jobs[0][1],0);
  route.tsunami=null;
  advance(m,900,{x:1,y:1});
  assert.equal(m.rebuilding.save().jobs[0][1],0);
  advance(m,450);
  assert.ok(packed(m)>=8192&&packed(m)<32768&&m.collapsed(0,0));
  const saved=m.rebuilding.save(),storm=m.takeStorm();
  const back=town().impacts;
  back.rebuilding.restore(saved);
  for(const block of storm)back.restoreStorm(block);
  assert.equal(packed(back),packed(m));
  advance(back,900);
  assert.ok(packed(back)>32768&&!back.clears(0,0));
  assert.ok(back.clears(0,0,undefined,18)&&!back.clears(0,0,undefined,10));
  back.surgeBuilding(0,0,11);back.finishSurge();
  assert.ok(back.collapsed(0,0)&&packed(back)<8192);
  advance(back,3600);
  assert.equal(back.rebuilding.size,0);
  assert.ok(!back.collapsed(0,0)&&!back.clears(0,0));
  assert.equal(packed(back),2100);
  advance(back,4800);
  assert.equal(back.active,false);
}

// The outer blast destroys a house on sound ground. Stamping an old crater
// into a saved world must not destroy it again. A new blast can.
{
  const m=town().impacts;
  m.stamp(19,0,10);
  assert.ok(m.collapsed(0,0));
  advance(m,4500);
  assert.equal(m.rebuilding.size,0);
  const back=town().impacts;
  back.rebuilding.restore(m.rebuilding.save());
  back.stamp(19,0,10,-1e9,false);
  assert.ok(!back.collapsed(0,0));
  back.stamp(0,0,10);
  advance(back,6000);
  assert.ok(back.collapsed(0,0),'no construction in an open crater');
}

// Parts of one structure wait for one another.
{
  const route=town([[-4,-4,4,4,19,1],[16,-4,24,4,19,1]]),m=route.impacts;
  m.fell(route.rainShelters[0],0);
  route.lava={height:x=>x>10?1:0};
  advance(m,6000);
  assert.ok(m.collapsed(0,0)&&m.collapsed(20,0));
  route.lava=null;
  advance(m,6000);
  assert.ok(!m.collapsed(0,0)&&!m.collapsed(20,0));
  m.fell(route.rainShelters[0],0);
  advance(m,1500);
  m.beginHeal({age:()=>1});m.endHeal();
  assert.equal(m.rebuilding.time,0);
  assert.equal(packed(m),2100);
  assert.equal(m.active,false);
}

// Scour fades more quickly than windthrow. Recovering a block survives a reload.
{
  const m=town([]).impacts;
  m.storm(0,0,10,()=>({wind:255,dir:50,scour:255}));
  advance(m,3000);
  assert.equal(m.gustAt(0,0).scour,0);
  assert.ok(m.gustAt(0,0).wind>0&&m.gustAt(0,0).wind<1);
  const b=town([]).impacts;
  b.rebuilding.restore(m.rebuilding.save());
  for(const block of m.takeStorm())b.restoreStorm(block);
  advance(b,4900);
  assert.equal(b.stormCells,0);
  assert.equal(b.clears(0,0),false);
}

// Tyre impressions remain when blades straighten, even in unloaded tiles.
{
  const tracks=makeTracks();
  tracks.scour(5,5,1,()=>({bend:255,dir:10,press:100}));
  const [tile]=structuredClone(tracks.takeChanges());
  tracks.recover(150);
  const t=tracks.tileAt(0,0);
  assert.equal(Math.max(...t.bend),125);
  const back=makeTracks();
  back.recover(360);
  back.restore(tile);
  assert.equal(Math.max(...back.tileAt(0,0).bend),0);
  assert.equal(Math.max(...back.tileAt(0,0).data),100);
}

// Old fire records leave the GPU and storage. Regrown fuel can burn again.
{
  const m=makeFireMap({x0:0,y0:0,nx:8,ny:8},()=>2,{regrow:true});
  assert.ok(m.ignite(8,8,4,calm));
  m.advance(600);
  assert.ok(m.active&&m.charAt(8,8));
  m.takeChanges();
  m.step(9000);
  assert.equal(m.burntCells,0);
  assert.ok(m.takeChanges()[0].gone);
  assert.ok(m.ignite(8,8,4,calm));
}

// The same seed sources, time and location give the same saplings after eviction.
{
  const route=town([]),m=route.impacts;
  const make=()=>makeWilds({models:{pine:[1],fern:[2],deadTree:[3]},habitat:()=>'pines',
    route,surface:()=>2,slopes:()=>[0,0],roads:[],authored:()=>0});
  const w=make();
  m.recover(3000);
  let seeds=0,trees=0;
  for(let i=-20;i<0;i++){
    const c=w.cell(i,6);
    assert.deepEqual(c,make().cell(i,6));
    assert.ok(c.big.length<=wildLimits.big&&c.small.length<=wildLimits.small);
    assert.ok(c.big.length<=c.base.big+1&&c.small.length<=c.base.small+2);
    trees+=c.big.length-c.base.big;
    seeds+=c.small.length-c.base.small;
    assert.equal(c.obstacles.length,c.big.filter(t=>t.tint>0).length);
  }
  assert.ok(trees>0&&seeds>0);
  route.inlandWater=()=>({depth:1});m.recover(300);
  for(let i=-20;i<0;i++){
    const c=w.cell(i,6);
    assert.equal(c.big.length,c.base.big);
    assert.equal(c.small.length,c.base.small);
  }
}
console.log('Reconstruction, succession, seed dispersal and persistence passed');
