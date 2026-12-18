// Business district, industrial quarter and water tower of Puerto Sol: they
// stand off the roads, the car collides with them, and nothing in them grows
// over time.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape} from '../src/world.js';
import {M} from '../src/materials.js';
import {collectLandBatches} from '../src/far-land.js';
import {officeStorey} from '../src/town-templates.js';

const route=makeCourse(),land=makeLandscape(route);
const {buildings,waterTower}=route.townscape;
const kinds=new Set(buildings.map(b=>b.kind));
for(const kind of ['office','factory','warehouse','workshop','depot','silo','chimney'])assert.ok(kinds.has(kind),kind);

// Office towers of 8 to 20 storeys form a skyline.
const towers=buildings.filter(b=>b.kind==='office');
assert.ok(towers.length>=6,'Hochhäuser');
const ground=b=>route.surface((b.x0+b.x1)/2,(b.y0+b.y1)/2);
assert.ok(towers.some(b=>b.top-ground(b)>20*officeStorey),'ein Turm mit 20 Geschossen');
assert.ok(towers.every(b=>b.top-ground(b)>8*officeStorey),'jeder Turm hat mindestens 8 Geschosse');

// A roof used to be replaced by every eighth box, scaled up by sqrt(8).
// It must stay complete, including where both scenery ranges overlap.
{
  const cam={eye:[0,0,70],forward:[1,0,0],right:[0,1,0],up:[0,0,1]};
  const view={cam,hf:1,vf:.5,lift:51,lod:1,farFade:[520,550,900,1150]};
  for(const x of [100,515,535,550,575,950]){
    const roof={x,y:0,z:58,r:12,layer:8,first:105,count:37,boxes:true};
    const volume=[];
    const fade=collectLandBatches([roof,{...roof,layer:12},{...roof,layer:15}],view,[],volume);
    const shell=volume.filter(b=>b.fade===fade);
    assert.equal(shell.length,1);
    assert.equal(shell[0].first,roof.first);
    assert.equal(shell[0].count,roof.count);
    assert.equal(shell[0].air,1,'no skipping or scaling of roof boxes');
    assert.ok(fade[1]<=0);
    assert.deepEqual(fade.slice(2),view.farFade.slice(2));
    assert.equal(volume.length,x===100?2:1,'interiors and fine details stay local');
  }
  const group={x:690,y:0,z:58,r:12,layer:8,first:1,count:37};
  const volume=[];
  collectLandBatches([group],view,[],volume);
  assert.equal(volume[0].air,8,'soft scenery still uses the cheaper far view');
  const nearOnly=[];
  collectLandBatches([{...group,boxes:true}],{...view,farFade:null},[],nearOnly);
  assert.equal(nearOnly.length,0);
}

// Nothing stands on a road: the outline keeps clear of every carriageway.
const obstacleNear=(x,y)=>{
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
    for(const o of route.obstacles.get((Math.floor(x/20)+i)+','+(Math.floor(y/20)+j))??[])
      if(Math.hypot(o.x-x,o.y-y)<o.r+.8)return true;
  return false;
};
for(const b of buildings){
  const w=b.x1-b.x0,d=b.y1-b.y0;
  // Silos and the chimney are round: their outline is a circle in the box.
  const round=b.kind==='silo'||b.kind==='chimney',outline=[];
  for(let t=0;t<1;t+=.02){
    if(round){const a=2*Math.PI*t;outline.push([(b.x0+b.x1)/2+w/2*Math.cos(a),(b.y0+b.y1)/2+d/2*Math.sin(a)])}
    else outline.push([b.x0+w*t,b.y0],[b.x0+w*t,b.y1],[b.x0,b.y0+d*t],[b.x1,b.y0+d*t]);
  }
  for(const [x,y] of outline){
    assert.ok(route.nearest(x,y).d>4.42+1.5,`${b.kind} bei ${x.toFixed(1)},${y.toFixed(1)} steht auf der Straße`);
    assert.ok(obstacleNear(x,y),`${b.kind} bei ${x.toFixed(1)},${y.toFixed(1)} ist kein Hindernis`);
  }
  // Rain stops under every roof.
  assert.ok(route.rainShelters.some(r=>r[0]<=b.x0&&r[1]<=b.y0&&r[2]>=b.x1&&r[3]>=b.y1),`${b.kind} ohne Regendach`);
}
// No two buildings overlap.
for(let i=0;i<buildings.length;i++)for(let j=i+1;j<buildings.length;j++){
  const a=buildings[i],b=buildings[j];
  assert.ok(a.x1<=b.x0||b.x1<=a.x0||a.y1<=b.y0||b.y1<=a.y0,`${a.kind} und ${b.kind} überlappen`);
}
// Not in the autumn forest, not at the shrine.
for(const b of buildings){
  const inside=(x0,x1,y0,y1)=>b.x1>x0&&b.x0<x1&&b.y1>y0&&b.y0<y1;
  assert.ok(!inside(450,600,130,220)&&!inside(330,480,880,1050),`${b.kind} im Herbstwald oder am Schrein`);
}

// The water tower: a landmark over 30 m high on legs that the car hits.
assert.ok(waterTower,'Wasserturm');
assert.ok(waterTower.top-waterTower.z>30,'Wasserturm über 30 m');
assert.ok(route.nearest(waterTower.x,waterTower.y).d>waterTower.legs+4.42,'Wasserturm neben der Straße');
let legs=0;
for(const o of route.obstacles.get(Math.floor(waterTower.x/20)+','+Math.floor(waterTower.y/20))??[])
  if(Math.abs(Math.hypot(o.x-waterTower.x,o.y-waterTower.y)-waterTower.legs)<.3)legs++;
assert.ok(legs>=3,'Beine des Wasserturms sind Hindernisse');
let lamps=0;
for(let i=0;i<land.count;i++)if(Math.floor(land.data[i*15+14])===M.aviationLight)lamps++;
assert.ok(lamps>=2*(towers.length+1),'Flugwarnlampen auf Türmen und Wasserturm');

// The new templates draw their far level first and stay small.
const models=land.facades.models.slice(12);
assert.ok(models.length>=20,'neue Vorlagen');
const uses=new Map();
for(const i of land.facades.instances)uses.set(i.model,(uses.get(i.model)??0)+1);
models.forEach((m,k)=>{
  assert.ok(m.coarse>0&&m.coarse<m.cloud.count,'Fernstufe vor dem Detail');
  // A template placed over and over stays small; a vehicle or a stack of goods of the
  // yard (industry-yard.js) stands once or twice and may take a few thousand splats.
  assert.ok(m.cloud.count<=((uses.get(12+k)??0)>4?1000:3600),'Vorlage bleibt sparsam');
});
console.log(`Stadt: ${towers.length} Hochhäuser, ${buildings.length} Bauten, Wasserturm ${(waterTower.top-waterTower.z).toFixed(1)} m`);
