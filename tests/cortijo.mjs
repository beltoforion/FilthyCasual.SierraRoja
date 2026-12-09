import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,elevation} from '../src/world.js';
import {makeImpactMap} from '../src/meteor.js';
import {makeHealWave} from '../src/heal.js';
import {makeLocations} from '../src/locations.js';
import {zoneAt} from '../src/zones.js';
import {fieldAt} from '../src/farmland.js';
import {biomeIndex} from '../src/biomes.js';
import {wildLimits} from '../src/wilds.js';
import {cortijo,cortijoLane,cortijoFields,cortijoCover,inCortijo} from '../src/buildings/cortijo.js';

// The Campos de Lavanda: a dense, patchy garrigue of the open country (wilds.js, heath-flora.js),
// and in it the Cortijo del Romero, a farmstead of boxes with its walled fields, its olive
// grove, its sheep and its field track (buildings/cortijo.js).
const route=makeCourse(),land=makeLandscape(route),farm=route.cortijo,forest=land.forest;

// ---- The heath is dense and varied ----
{
  const w=route.wilds,L=biomeIndex.lavender,name=new Map();
  for(const [k,list] of Object.entries(w.models))for(const i of list??[])if(!name.has(i))name.set(i,k);
  let cells=0,big=0,small=0,full=0;const seen=new Map();
  for(let iy=-40;iy<=40;iy+=2)for(let ix=-55;ix<=-20;ix+=2){
    const x=(ix+.5)*64,y=(iy+.5)*64;
    if(w.biome(x,y).weights[L]<.95||w.wildness(x,y)<.99||w.place(x,y)?.key!=='lavender')continue;
    const c=w.cell(ix,iy);cells++;big+=c.big.length;small+=c.small.length;
    if(c.big.length>=wildLimits.big)full++;
    for(const t of [...c.big,...c.small])seen.set(name.get(t.model),(seen.get(name.get(t.model))??0)+1);
  }
  assert.ok(cells>=40,`genug Zellen offener Heide geprüft (${cells})`);
  assert.ok(big/cells>=18,`die Heide trägt dichtes Gebüsch und Bäume (${(big/cells).toFixed(1)} große Elemente je Zelle)`);
  assert.ok(small/cells>=50,`und viele kleine Pflanzen (${(small/cells).toFixed(1)} je Zelle)`);
  assert.ok(full/cells<.1,`kaum eine Zelle stößt an ihre Grenze (${full} von ${cells})`);
  for(const plant of ['garrigue','holmOak','corkOak','umbrella','boulderGranite','lavender','thyme','rosemary','cistus'])
    assert.ok(seen.get(plant)>0,`in der Heide wächst ${plant}`);
  assert.ok(seen.get('garrigue')>seen.get('holmOak')*3,'das Buschwerk überwiegt, die Eichen stehen in Gruppen und einzeln');
  console.log('Heide: dicht ok',{cells,big:+(big/cells).toFixed(1),small:+(small/cells).toFixed(1),full});
}

// ---- The farmstead is there, of few primitives ----
assert.ok(farm,'der Cortijo ist gebaut');
assert.equal(farm.houses.length,3,'Wohnhaus, Scheune und Stall');
for(const h of farm.houses)assert.ok(h.counts.boxes>300&&h.counts.total<2000,`${h.id} besteht aus ${h.counts.boxes} Quadern`);
assert.ok(farm.olives>=40,`im Olivenhain stehen ${farm.olives} Bäume in Reihen`);
assert.equal(farm.flock,16,'auf der Weide grasen Schafe');
assert.ok(farm.splats<8000,`der Hof kostet wenige Splats (${farm.splats})`);
{
  const fields=cortijoFields();
  assert.deepEqual(fields.map(f=>f.crop).sort(),['lavender','wheat'],'ein Lavendel- und ein Weizenfeld');
  for(const f of fields){
    const crops=forest.understory.filter(t=>fieldAt(t.x,t.y)===f).length;
    assert.ok(crops>200,`auf ${f.label} wächst etwas (${crops} Gruppen)`);
  }
}
const {locations,photoLocations}=makeLocations(route);
const place=locations.find(l=>l.name===cortijo.name);
assert.ok(place,'der Cortijo ist ein Ziel auf der Karte');
assert.ok(Math.hypot(place.x-cortijo.x,place.y-cortijo.y)<60,'das Ziel liegt beim Hof');
assert.ok(photoLocations.has('#cortijo')&&photoLocations.has('#cortijo-noche'),'Fotostationen bei Tag und Nacht');
assert.equal(zoneAt(cortijo.x,cortijo.y,route.wilds).key,'cortijo','die Karte nennt den Hof');
assert.ok(inCortijo(-1960,-990)&&zoneAt(-1960,-990,route.wilds).key==='cortijo','und seine Felder');
console.log('Cortijo: gebaut ok',{splats:farm.splats,olives:farm.olives});

// ---- It sits on level ground in the heath ----
for(let x=-1904;x<=-1870;x+=4)for(let y=-998;y<=-964;y+=4)
  // (where the field track comes in, its grade may lift the yard by a few centimetres)
  assert.ok(Math.abs(elevation(x,y)-farm.level)<.12,`der Hof ist eben (${x}, ${y}: ${elevation(x,y).toFixed(2)} statt ${farm.level})`);
assert.ok(route.yosemitePaved(-1886,-980)>.9&&route.yosemitePaved(farm.era.x,farm.era.y)>.9,'Hof und Tenne sind festgetreten');
assert.ok(!forest.trees.some(t=>cortijoCover(t.x,t.y)>=.5&&!(t.x>farm.grove.x0-1&&t.x<farm.grove.x1+1&&t.y>farm.grove.y0-1&&t.y<farm.grove.y1+1)),'auf dem Hof steht kein Baum außer den Oliven des Hains');
console.log('Cortijo: Gelände ok');

// ---- The track: from the Camino de los Cerezos into the yard, not too steep ----
{
  const lane=route.roads.find(r=>r.lane?.name===cortijoLane),parent=route.roads.find(r=>r.lane?.name==='Camino de los Cerezos');
  assert.ok(lane&&parent,'der Feldweg ist eine Straße des Netzes');
  assert.equal(lane.lane.kind,'track','ein Feldweg');
  const a=lane.at(0),b=lane.at(lane.length);
  let gap=Infinity;
  for(let s=0;s<=parent.length;s+=.5){const p=parent.at(s);gap=Math.min(gap,Math.hypot(p.x-a.x,p.y-a.y))}
  assert.ok(gap<.5,`er zweigt vom Camino de los Cerezos ab (${gap.toFixed(2)} m)`);
  assert.ok(Math.hypot(b.x+1872,b.y+993)<3,'und endet im Hof');
  let grade=0;
  for(let s=0;s+5<=lane.length;s+=5){const p=lane.at(s),q=lane.at(s+5);grade=Math.max(grade,Math.abs(route.surface(q.x,q.y)-route.surface(p.x,p.y))/5)}
  assert.ok(grade<.12,`er ist nicht zu steil (${(grade*100).toFixed(1)} %)`);
  assert.ok(Math.abs(route.surface(a.x,a.y)-elevation(a.x,a.y))<.05,'er trifft den Camino ohne Stufe');
  console.log('Cortijo: Feldweg ok',Math.round(lane.length)+' m');
}

// ---- Solid for the car ----
const solid=(x,y)=>{for(const list of route.obstacles.values())for(const o of list)if(o.r>0&&Math.hypot(o.x-x,o.y-y)<o.r)return true;return false};
const near=(x,y,reach=.6)=>{for(const list of route.obstacles.values())for(const o of list)if(o.r>0&&Math.hypot(o.x-x,o.y-y)<o.r+reach)return true;return false};
const [house]=farm.houses;
for(const h of farm.houses){
  // The walls of each building stop the car all round.
  let n=0,held=0;
  for(let x=h.x0+.5;x<h.x1-.4;x+=1)for(const y of [h.y0,h.y1]){n++;if(near(x,y))held++}
  for(let y=h.y0+.5;y<h.y1-.4;y+=1)for(const x of [h.x0,h.x1]){n++;if(near(x,y))held++}
  assert.ok(held>n*.85,`die Mauern von ${h.id} sind Hindernisse (${held} von ${n})`);
}
assert.ok(solid(farm.well.x,farm.well.y),'der Brunnen ist ein Hindernis');
{
  // The dry-stone wall along the south side of the wheat field.
  const wheat=cortijoFields().find(f=>f.crop==='wheat');
  let hits=0;
  for(let x=wheat.x0+2;x<wheat.x1-2;x+=1)if(solid(x,wheat.y0-1.5))hits++;
  assert.ok(hits>(wheat.x1-wheat.x0-4)*.8,`die Trockenmauer hält das Auto auf (${hits})`);
}
assert.ok(!solid(-1886,-985),'die Mitte des Hofs ist frei');
console.log('Cortijo: Hindernisse ok');

// ---- A meteor brings a house down; the healing wave sets it up again ----
{
  route.impacts=makeImpactMap(route);
  const boxes=route.rainShelters.filter(b=>farm.houses.some(h=>Math.abs((b[0]+b[2])/2-(h.x0+h.x1)/2)<.01&&Math.abs((b[1]+b[3])/2-(h.y0+h.y1)/2)<.01));
  assert.equal(boxes.length,3,'jedes Gebäude ist ein Unterstand');
  const cx=(house.x0+house.x1)/2,cy=(house.y0+house.y1)/2;
  route.impacts.stamp(cx,cy+4,12);
  assert.ok(route.impacts.collapsed(cx,cy),'der Meteor bringt das Wohnhaus zum Einsturz');
  const wave=makeHealWave([route.impacts],route.impacts.reach);
  wave.start(cx,cy-30);
  wave.set(wave.duration+1);
  assert.ok(!route.impacts.collapsed(cx,cy),'die Welle stellt es wieder auf');
  console.log('Cortijo: Einsturz und Heilung ok');
}
