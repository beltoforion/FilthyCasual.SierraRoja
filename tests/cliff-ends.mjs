// Both ends of the sea cliffs: where the wall gives way to beach, the headland
// comes down as a slope without a step, and every height source agrees there:
// the physics surface, the terrain, the distant ground lattice, the ground
// cover tiles, trees, undergrowth and the plants of the open country.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,makeGround,elevation} from '../src/world.js';
import {makeCoverTile,coverLevels} from '../src/ground-cover.js';
import {shoreline} from '../src/regions.js';
import {cliffAt} from '../src/cliffs.js';
import {wildCell} from '../src/wilds.js';

const route=makeCourse(),land=makeLandscape(route);
const ends=[['Nordende',1240,1390],['Südende',440,580]];
const inEnd=(x,y)=>ends.some(([,y0,y1])=>y>=y0&&y<=y1)&&shoreline(y)-x>-3&&shoreline(y)-x<160;
// Inside the rock face (foot to rim) the ground is steep on purpose and drawn as sea.
const inFace=(x,y)=>{const c=cliffAt(y),d=shoreline(y)-x;return c.face>.05&&d>c.foot-1&&d<c.edge+1};

for(const [name,y0,y1] of ends){
  // No step: the ground rises at most 2.5 m per metre outside the face.
  let worst=0,at='';
  for(let y=y0;y<=y1;y+=2)for(let d=-2;d<160;d+=1){
    const x=shoreline(y)-d;
    if(inFace(x,y)||inFace(x-1,y)||inFace(x,y+1))continue;
    const z=elevation(x,y),step=Math.max(Math.abs(z-elevation(x-1,y)),Math.abs(z-elevation(x,y+1)));
    if(step>worst){worst=step;at=`${x.toFixed(1)}, ${y}`}
  }
  assert.ok(worst<2.5,`${name}: Stufe von ${worst.toFixed(1)} m je Meter bei ${at}`);
  // The terrain is the physics surface away from the roads.
  for(let y=y0;y<=y1;y+=5)for(let d=0;d<160;d+=5){
    const x=shoreline(y)-d;
    if(route.nearest(x,y).d<12)continue;
    assert.ok(Math.abs(route.surface(x,y)-elevation(x,y))<.05,`${name}: Physik weicht bei ${x.toFixed(1)}, ${y} ab`);
  }
}
// Where the user found a ceiling of ground over the car: the ground stays low and
// rises gently towards the headland behind.
assert.ok(route.surface(650,1340.8)<4,'Strand am Fundort');
for(let x=650;x>600;x-=2)assert.ok(route.surface(x,1340.8)-route.surface(x+2,1340.8)<2,`Wand bei ${x}, 1340.8`);

// The distant ground lattice sits on the terrain (its splats lie 0.2 m below).
for(const [,y0,y1] of ends){
  const ground=makeGround(shoreline((y0+y1)/2)-60,(y0+y1)/2,null);
  for(let i=0;i<ground.count;i++){
    const k=15*i,x=ground.data[k],y=ground.data[k+1],z=ground.data[k+2];
    if(!inEnd(x,y)||z===0)continue;
    assert.ok(Math.abs(z+.2-route.surface(x,y))<.3,`Geländeraster bei ${x}, ${y}: ${(z+.2).toFixed(1)} statt ${route.surface(x,y).toFixed(1)}`);
  }
}
// Ground cover tiles at every level.
for(const [,y0,y1] of ends)for(let level=0;level<coverLevels.length;level++){
  const step=coverLevels[level].step;
  for(let ty=Math.floor(y0/step/8);ty<=Math.floor(y1/step/8);ty++){
    const tx=Math.floor((shoreline(ty*8*step)-40)/step/8),records=makeCoverTile(tx,ty,level,route);
    for(let r=0;r<64;r++){
      const x=records[16*r],y=records[16*r+1],z=records[16*r+2];
      if(inEnd(x,y))assert.ok(Math.abs(z-route.surface(x,y))<.05,`Bodenbewuchs bei ${x}, ${y}`);
    }
  }
}
// Trees, undergrowth and the plants of the open country stand on the ground.
const planted=[...land.forest.trees,...land.forest.understory].filter(t=>inEnd(t.x,t.y));
for(const t of planted)assert.ok(Math.abs(t.z-route.surface(t.x,t.y))<.3,`Pflanze schwebt bei ${t.x.toFixed(1)}, ${t.y.toFixed(1)}: ${t.z.toFixed(1)} statt ${route.surface(t.x,t.y).toFixed(1)}`);
let wild=0;
for(const [,y0,y1] of ends)for(let iy=Math.floor(y0/wildCell);iy<=Math.floor(y1/wildCell);iy++)
  for(let ix=Math.floor(520/wildCell);ix<=Math.floor(720/wildCell);ix++){
    const c=route.wilds.cell(ix,iy);
    for(const t of [...c.big,...c.small])if(inEnd(t.x,t.y)){
      wild++;
      assert.ok(Math.abs(t.z-route.surface(t.x,t.y))<.3,`Wildpflanze schwebt bei ${t.x.toFixed(1)}, ${t.y.toFixed(1)}`);
    }
  }
console.log(`cliff-ends ok: keine Stufe an den Enden der Steilküste, ${planted.length} Pflanzen und ${wild} Wildpflanzen auf dem Boden`);
