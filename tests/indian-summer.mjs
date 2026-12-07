import assert from 'node:assert/strict';
import {makeCourse,makeLandscape} from '../src/world.js';
import {makeLocations} from '../src/locations.js';
import {wildCell} from '../src/wilds.js';
import {autumnCover,autumnTemplates,autumnWood,autumnView,trackDistance} from '../src/indian-summer.js';

// Templates: trees modelled 10 m tall with a small far silhouette, plants at natural size.
const templates=autumnTemplates();
for(const [name,list] of Object.entries(templates))for(const m of list){
  const tree=['sugar','red','oak','birch','hemlock'].includes(name),c=m.cloud;
  assert.ok(m.coarse>=2&&m.coarse<=(tree?60:20),`${name}: ${m.coarse} Splats in der Ferne`);
  // The hemlock (conifers.js) carries twigs with needle shoots as near detail, drawn within 42 m only.
  assert.ok(c.count>m.coarse&&c.count<=(name==='hemlock'?7200:tree?3500:400),`${name}: ${c.count} Splats`);
  // The middle level is what most trees in a view are drawn with: it stays small.
  if(tree)assert.ok(m.medium<=1050,`${name}: ${m.medium} Splats auf mittlere Entfernung`);
  let top=0;
  for(let n=0;n<c.count;n++){
    const d=c.data.subarray(n*15,n*15+15);
    assert.ok(d[3]>0&&d[4]>0&&d[5]>0,`${name}: Splat ${n} ohne Ausdehnung`);
    for(let k=6;k<9;k++)assert.ok(d[k]>=0&&d[k]<=1,`${name}: Farbe`);
    top=Math.max(top,d[2]);
  }
  if(tree)assert.ok(top>8.5&&top<11.5,`${name}: ${top.toFixed(1)} m hoch`);
}

// The wood stands where the user asked for it, under its own name.
assert.ok(autumnCover(autumnView.x,autumnView.y)>.9);
assert.ok(autumnCover(510,168.7)>.9);
assert.notEqual(autumnWood.name,'Bosque de Otoño');
assert.ok(!/desert|desierto/i.test(autumnWood.name+autumnWood.type));
// It keeps clear of the town and the sunflower field.
for(const [x,y] of [[520,100],[450,180],[400,160]])assert.equal(autumnCover(x,y),0,`${x}/${y}`);

const route=makeCourse(),land=makeLandscape(route),forest=land.forest;
assert.ok(makeLocations(route).photoLocations.has('#indian-summer'));
const inside=t=>autumnCover(t.x,t.y)>.3;
const trees=forest.trees.filter(inside),plants=forest.understory.filter(inside);
// Dense, with every height from saplings to 25 m.
assert.ok(trees.length>=500,`${trees.length} Bäume`);
const heights=trees.map(t=>10*t.scale).sort((a,b)=>a-b);
assert.ok(heights[0]<6&&heights.at(-1)>22,`Höhen ${heights[0].toFixed(1)} bis ${heights.at(-1).toFixed(1)} m`);
for(const [lo,hi] of [[4,8],[8,14],[14,20],[20,26]])
  assert.ok(heights.filter(h=>h>=lo&&h<hi).length>=25,`zu wenige Bäume zwischen ${lo} und ${hi} m`);
assert.ok(new Set(trees.map(t=>t.model)).size>=10,'Vielfalt der Bäume');
// Understory, and the small plants give way to the car.
assert.ok(plants.length>=2*trees.length,`${plants.length} Pflanzen im Unterholz`);
assert.ok(plants.filter(t=>t.tint<0).length>plants.length*.4,'kleine Pflanzen lassen sich umfahren');
// The tracks stay open: no solid trunk on them.
for(const list of route.obstacles.values())for(const o of list)
  if(autumnCover(o.x,o.y)>.3)assert.ok(trackDistance(o.x,o.y)>3.5,`Stamm bei ${o.x.toFixed(1)}/${o.y.toFixed(1)} auf dem Weg`);
// No open-country flora grows inside the wood, and it is no desert there.
const wilds=route.wilds;
let checked=0;
for(let iy=Math.floor(120/wildCell);iy<=Math.floor(330/wildCell);iy++)
  for(let ix=Math.floor(450/wildCell);ix<=Math.floor(690/wildCell);ix++){
    const c=wilds.cell(ix,iy);
    for(const t of [...c.big,...c.small]){checked++;assert.ok(autumnCover(t.x,t.y)<=.02,`Wildpflanze bei ${t.x.toFixed(1)}/${t.y.toFixed(1)}`)}
  }
assert.ok(wilds.place(autumnView.x,autumnView.y)?.type!=='Desert');
console.log(`indian-summer ok: ${trees.length} Bäume (${heights[0].toFixed(1)}–${heights.at(-1).toFixed(1)} m), ${plants.length} Pflanzen, ${checked} Wildpflanzen außerhalb`);
