// Tyre tracks and flattened plants: a car driven off the road presses ruts and
// bends plants in a swath as wide as its body; snowfall refills only the ruts.
import assert from 'node:assert/strict';
import {makeTracks,trackCell,trackTile} from '../src/tracks.js';
import {newCar,placeCar,stepCar,defaultCar} from '../src/vehicle-model.js';

const tracks=makeTracks(),car=newCar(defaultCar),ground={height:()=>0,dirt:1};
placeCar(car,{x:0,y:0,angle:0},ground);car.dirt=1;
for(let k=0;k<180;k++){stepCar(car,{gas:true},ground,1/60);tracks.roll(car,0)}
const cells=(name)=>{let n=0,max=0;for(const t of tracks.tiles.values())for(const v of t[name])if(v){n++;max=Math.max(max,v)}return {n,max}};
const ruts=cells('data'),bent=cells('bend');
assert.ok(ruts.n>100,'die Räder drücken Spuren ein');
assert.equal(bent.max,255,'unter der Karosserie liegen die Pflanzen flach');
// The swath across the direction of travel is about as wide as the car.
const across=new Set();
for(const t of tracks.tiles.values())for(let i=0;i<t.bend.length;i++)if(t.bend[i]===255)across.add(t.tx*trackTile+i%trackTile);
const width=across.size*trackCell;
assert.ok(width>1.6&&width<2.6,`Schneise ${width} m breit`);
// Press, bend and direction share one float exactly.
for(const t of tracks.tiles.values())for(let i=0;i<t.bend.length;i++){
  const v=t.data[i]+256*t.bend[i]+65536*t.dir[i];
  assert.equal(Math.fround(v),v);
}
// Snow fills the ruts but does not raise the plants again.
for(let k=0;k<200;k++)tracks.fill(1);
assert.equal(cells('data').n,0,'Neuschnee füllt die Spuren');
assert.equal(cells('bend').max,255,'umgefahrene Pflanzen bleiben liegen');
console.log('Reifenspuren und umgefahrene Pflanzen ok');

// Stored changes come back: a fresh map restored from the changes looks the same.
{
  const a=makeTracks(),b=makeTracks(),car=newCar(defaultCar);
  placeCar(car,{x:5,y:5,angle:1},ground);car.dirt=1;
  for(let k=0;k<120;k++){stepCar(car,{gas:true,steer:.4},ground,1/60);a.roll(car,0)}
  const stored=a.takeChanges();
  assert.ok(stored.length>0&&stored.every(r=>!r.gone));
  assert.equal(a.takeChanges().length,0,'nur Geändertes wird erneut gespeichert');
  for(const r of stored)b.restore(r);
  for(const [k,t] of a.tiles){
    const u=b.tiles.get(k);
    assert.deepEqual([u.data,u.bend,u.dir],[t.data,t.bend,t.dir]);
  }
  a.clearAll();
  assert.ok(a.takeChanges().every(r=>r.gone),'Löschen entfernt alle gespeicherten Kacheln');
  console.log('Spurkarte lässt sich speichern und wiederherstellen');
}
