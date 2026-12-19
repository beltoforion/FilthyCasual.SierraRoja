import assert from 'node:assert/strict';
import {makeWilds,wildCell,wildLimits} from '../src/wilds.js';
import {addWildFlora} from '../src/wild-flora.js';

const list=[],models=addWildFlora(list);
for(const name of ['pine','umbrella','olive','palm','palmFan','oak','juniper'])models[name]=[list.push({})-1];
const road={length:1000,at:s=>({x:s,y:0})};
const world=(authored=()=>0)=>makeWilds({models,surface:(x,y)=>.01*x,slopes:()=>[.01,0],authored,roads:[road]});
const wilds=world();

// A cell is a pure function of its coordinates.
const strip=c=>JSON.stringify([c.big,c.small,c.obstacles]);
assert.equal(strip(wilds.cell(40,-33)),strip(world().cell(40,-33)));
assert.equal(wilds.cell(40,-33),wilds.cell(40,-33),'aus dem Zwischenspeicher');

const used=new Set(),byModel=new Map();
Object.entries(models).forEach(([name,made])=>made.forEach(i=>byModel.set(i,name)));
let big=0,small=0,empty=0,cells=0;
for(let iy=-40;iy<40;iy+=3)for(let ix=-40;ix<40;ix+=3){
  // Far to the south-west: open country, away from road, sea and the warm core.
  const c=wilds.cell(ix-80,iy-80);cells++;
  for(const o of c.obstacles)assert.ok(Number.isFinite(o.top-o.bottom)&&o.top>o.bottom);
  assert.ok(c.big.length<=wildLimits.big&&c.small.length<=wildLimits.small);
  // Young junipers and young spruces give way to a car (negative tint); every other large element is solid.
  // A fallen spruce blocks along its whole trunk: six circles.
  assert.equal(c.obstacles.length,c.big.filter(t=>t.tint>0).reduce((n,t)=>n+(byModel.get(t.model)==='fallenSpruce'?6:1),0),'jedes feste große Element hat einen festen Fuß');
  if(c.big.length+c.small.length===0)empty++;
  for(const t of [...c.big,...c.small]){
    used.add(byModel.get(t.model));
    assert.ok(t.x>=c.ix*wildCell&&t.x<(c.ix+1)*wildCell&&t.y>=c.iy*wildCell&&t.y<(c.iy+1)*wildCell,'liegt in seiner Zelle');
    assert.ok(Math.abs(t.z-.01*t.x)<1e-9&&t.scale>0&&Math.abs(Math.hypot(t.c,t.s)-1)<1e-9);
  }
  for(const t of c.small)assert.ok(Number.isInteger(t.grade));
  big+=c.big.length;small+=c.small.length;
}
// No empty land: every cell of open country holds something.
assert.equal(empty,0,`${empty} von ${cells} Zellen sind leer`);
assert.ok(big/cells>3&&small/cells>4,`im Mittel ${(big/cells).toFixed(1)} große und ${(small/cells).toFixed(1)} kleine Elemente je Zelle`);
const rocks=wilds.cell(7,20).obstacles.filter(o=>/^(boulder|outcrop)/.test(o.name));
assert.ok(rocks.length>=9&&rocks.some(o=>o.size>3)&&rocks.some(o=>o.size<1));
assert.equal(new Set(rocks.map(o=>o.name.replace(/^(boulder|outcrop)/,''))).size,1);
for(const name of ['saguaro','outcropRed','acacia','termite','cypress','lavender','pine','fern','cherry','birchGold','birchFlame','mushrooms','spruce','fir','spruceOld','spruceYoung','outcropSnow','goldGrass','boulderRed'])
  assert.ok(used.has(name),name+' kommt nirgends vor');

// Only the road footprint is unavailable to roots.
for(let ix=-2;ix<18;ix++)for(const iy of [-2,-1,0,1]){
  for(const t of [...wilds.cell(ix,iy).big,...wilds.cell(ix,iy).small])
    assert.ok(wilds.roadDistance(t.x,t.y)>4.42,`Element ${wilds.roadDistance(t.x,t.y).toFixed(0)} m neben der Straße`);
}
assert.equal(wilds.wildness(500,30),0);
assert.equal(wilds.wildness(500,-400),1);
assert.equal(wilds.place(500,30),null);
assert.ok(wilds.place(-5000,-5000).name);
const closed=world(()=>1);
assert.equal(closed.cell(-70,-70).big.length+closed.cell(-70,-70).small.length,0);
// Ground colour changes only in open country.
assert.deepEqual(wilds.soil(500,30,[.5,.4,.3]),[.5,.4,.3]);
assert.notDeepEqual(wilds.soil(-5000,-5000,[.5,.4,.3]),[.5,.4,.3]);
// Snow stays away from the warm core but exists far out.
assert.ok(used.has('spruce')&&used.has('fir'));
for(let x=-200;x<1200;x+=40)for(let y=-300;y<300;y+=40)assert.notEqual(wilds.place(x,y)?.key,'snow',`Schnee bei ${x},${y}`);

// Physics finds exactly the solid feet near the car.
const c=wilds.cell(-70,-70),o=c.obstacles[0],found=[];
wilds.obstaclesNear(o.x+1,o.y-1,20,f=>found.push(f));
assert.ok(found.includes(o));
for(const f of found)assert.ok(Math.abs(f.x-o.x-1)<20+f.r+1e-9&&Math.abs(f.y-o.y+1)<20+f.r+1e-9);
console.log(`wilds ok: ${(big/cells).toFixed(1)} große, ${(small/cells).toFixed(1)} kleine Elemente je Zelle in ${cells} Zellen`);
