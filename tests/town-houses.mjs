// The houses of Puerto Sol's street grid and the kiosks on the beach (scenery.js building):
// everything they are made of is a box (README "Quader"); only the flowers in the balcony
// pots stay soft, as the plants of the kit's houses do. Nothing soft is left on or round a
// house in the land, and the houses keep their contact points and rain shelters.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape} from '../src/world.js';
import {isBox} from '../src/engine/splat-format.js';

const route=makeCourse(),land=makeLandscape(route);
const houses=route.townGrid;
assert.equal(houses.length,22,'14 Häuser im Straßenraster und 8 Kioske am Strand');
for(const h of houses){
  const where=`Haus bei (${h.cx.toFixed(1)}, ${h.cy.toFixed(1)})`;
  assert.equal(h.soft,0,`${where}: ${h.soft} weiche Splats statt Quader`);
  assert.ok(h.boxes>200,`${where}: nur ${h.boxes} Quader`);
}
// What the land holds over each house's ground, from a metre up (below that the grass of the
// roadsides grows to the walls) to over the chimney, with balconies, awnings and eaves round
// it: boxes, and the flowers in the pots.
const flower=['566c43','b95d55'].map(hex=>[0,8,16].map(s=>((parseInt(hex,16)>>(16-s))&255)/255));
const d=land.data;let soft=0,boxes=0;const strays=[];
for(let n=0;n<land.count;n++){
  const x=d[15*n],y=d[15*n+1],z=d[15*n+2];
  for(const h of houses){
    if(Math.abs(x-h.cx)>h.w/2+1.25||Math.abs(y-h.cy)>h.d/2+1.25||z<h.ground+1||z>h.top+h.w*.19+4)continue;
    if(isBox(d,n)){boxes++;break}
    if(flower.some(c=>c.every((v,k)=>Math.abs(v-d[15*n+6+k])<1e-6)))break;
    soft++;if(strays.length<5)strays.push([x,y,z].map(v=>v.toFixed(2)).join(','));
    break;
  }
}
assert.equal(soft,0,`weiche Splats an den Häusern: ${soft} (etwa bei ${strays.join(' / ')})`);
// The car still collides with every wall, and the rain stops under every roof.
for(const h of houses){
  const near=route.obstacles.get(Math.floor((h.cx-h.w/2)/20)+','+Math.floor(h.cy/20))??[];
  assert.ok(near.some(o=>Math.abs(o.x-(h.cx-h.w/2))<.05&&Math.abs(o.y-h.cy)<h.d/2+.1),`Kontaktpunkte an der Westwand von (${h.cx.toFixed(1)}, ${h.cy.toFixed(1)})`);
  assert.ok(route.rainShelters.some(b=>Math.abs((b[0]+b[2])/2-h.cx)<.01&&Math.abs((b[1]+b[3])/2-h.cy)<.01),'Regendach');
}
const total=houses.reduce((n,h)=>n+h.boxes,0),pots=houses.reduce((n,h)=>n+h.flowers,0);
console.log(`Häuser im Raster und Kioske: ${houses.length}, ${total} Quader (${boxes} über ihren Grundstücken), ${pots} Blüten in Töpfen, 0 weiche Splats`);
