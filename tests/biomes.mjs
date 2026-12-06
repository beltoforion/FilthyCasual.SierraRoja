import assert from 'node:assert/strict';
import {biomes,biomeAt,noise} from '../src/biomes.js';

// The same place always has the same biome, and the weights form a blend.
const a=biomeAt(-434.6,1971.8),b=biomeAt(-434.6,1971.8);
assert.equal(a.index,b.index);
assert.deepEqual(Array.from(a.weights),Array.from(b.weights));
assert.ok(Math.abs(a.weights.reduce((s,v)=>s+v,0)-1)<1e-5);
for(let i=0;i<50;i++){const n=noise(i*.37-9,i*.91+4,3);assert.ok(n>=0&&n<=1)}

// Over a 14 km square every biome owns a real share of the land: none is a rarity
// a player would never find, none swallows the map.
const share=new Array(biomes.length).fill(0);
let same=0,pairs=0,total=0;
for(let y=-7000;y<7000;y+=100)for(let x=-7000;x<7000;x+=100){
  const here=biomeAt(x,y).index;share[here]++;total++;
  // Regions are far larger than 100 m: a step rarely crosses a border.
  if(x>-7000){pairs++;if(biomeAt(x-100,y).index===here)same++}
}
biomes.forEach((biome,i)=>{
  const part=share[i]/total;
  assert.ok(part>.05,`${biome.name} bedeckt nur ${(100*part).toFixed(1)} %`);
  assert.ok(part<.30,`${biome.name} bedeckt ${(100*part).toFixed(1)} %`);
});
assert.ok(same/pairs>.85,`nur ${(100*same/pairs).toFixed(0)} % gleiche Nachbarn`);
console.log('biomes ok: '+biomes.map((b,i)=>b.key+' '+(100*share[i]/total).toFixed(0)+'%').join(', '));
