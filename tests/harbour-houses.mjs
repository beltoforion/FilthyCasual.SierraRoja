// The buildings of Puerto del Faro (README "Quader"): the lighthouse (lighthouse.js), the
// harbour master's hut, the five stores, the fish hall and the keeper's store at the foot of
// the tower (harbour-quay.js) are boxes. Only the glass of the lantern and the light of the
// beacon stay soft in the tower; the sheds hold nothing soft. They keep their contact points,
// rain shelters and the beacon.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape} from '../src/world.js';
import {harbourBuildings,lighthouseAt,moleLevel} from '../src/harbour.js';

const route=makeCourse();makeLandscape(route);
const houses=route.harbourHouses??[];
const names=houses.map(h=>h.name);
assert.deepEqual(names.slice().sort(),['hall','hut','keeper','lighthouse','store0','store1','store2','store3','store4'],`die Gebäude des Hafens (${names})`);
for(const h of houses){
  if(h.name==='lighthouse'){
    assert.equal(h.soft,h.glassAndLight,`Leuchtturm: ${h.soft-h.glassAndLight} weiche Splats außer Glas und Licht`);
    assert.ok(h.boxes>1000,`Leuchtturm: nur ${h.boxes} Quader`);
    continue;
  }
  assert.equal(h.soft,0,`${h.name}: ${h.soft} weiche Splats statt Quader`);
  assert.ok(h.boxes>(h.name==='keeper'?80:120),`${h.name}: nur ${h.boxes} Quader`);
}
// The car stops at each shed's walls, and the rain under each roof.
for(const b of harbourBuildings){
  const near=[...route.obstacles.values()].flat().filter(o=>Math.hypot(o.x-b.x,o.y-b.y)<Math.hypot(b.halfAlong,b.halfDeep)+.5);
  assert.ok(near.length>=8,`${b.name}: Kontaktpunkte an den Wänden (${near.length})`);
  assert.ok(route.rainShelters.some(r=>b.x>r[0]&&b.x<r[2]&&b.y>r[1]&&b.y<r[3]),`${b.name}: Regendach`);
}
assert.ok(route.rainShelters.some(r=>Math.abs((r[0]+r[2])/2-lighthouseAt.x)<.01&&Math.abs((r[1]+r[3])/2-lighthouseAt.y)<.01&&r[4]>moleLevel+20),'Regendach unter dem Leuchtturm');
const sum=houses.reduce((n,h)=>n+h.boxes,0),lh=houses.find(h=>h.name==='lighthouse');
console.log(`Gebäude des Hafens: ${houses.length}, ${sum} Quader; weich nur Glas und Licht des Leuchtturms (${lh.glassAndLight})`);
