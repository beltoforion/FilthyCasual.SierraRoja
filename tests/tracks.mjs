// Tyre tracks and flattened plants: a car driven off the road presses ruts and
// bends plants in a swath as wide as its body; snowfall refills only the tracks
// in the snow, never the ruts in the ground.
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
// Snow has its own layer: a drive in snow pushes it aside, falling snow fills
// those tracks again, and the ruts in the ground beneath are never erased.
const soil=cells('data');
assert.equal(cells('snow').n,0,'ohne Schnee keine Schneespuren');
placeCar(car,{x:0,y:0,angle:.4},ground);car.dirt=1;tracks.clearPath();
for(let k=0;k<120;k++){stepCar(car,{gas:true},ground,1/60);tracks.roll(car,.8)}
assert.ok(cells('snow').n>100,'im Schnee schieben die Räder den Schnee beiseite');
const soilAfter=cells('data');
for(let k=0;k<200;k++)tracks.fill(1);
assert.equal(cells('snow').n,0,'Neuschnee füllt die Schneespuren');
assert.deepEqual(cells('data'),soilAfter,'die Rillen im Boden bleiben unter dem Schnee erhalten');
assert.ok(soilAfter.n>=soil.n);
assert.equal(cells('bend').max,255,'umgefahrene Pflanzen bleiben liegen');
// Traffic on a snowy road pushes snow aside but leaves no rut in the ground.
{
  const t=makeTracks();
  t.rollTraffic([{x:0,y:0,sin:0,cos:1}],.8);t.rollTraffic([{x:0,y:3,sin:0,cos:1}],.8);
  let snow=0,ground=0;for(const u of t.tiles.values()){snow+=u.snow.filter(v=>v).length;ground+=u.data.filter(v=>v).length}
  assert.ok(snow>0&&ground===0,'Verkehr hinterlässt im Schnee Spuren, auf der Straße keine Rillen');
  t.melt();
  assert.equal([...t.tiles.values()].reduce((n,u)=>n+u.snow.filter(v=>v).length,0),0,'mit dem Schnee schmelzen seine Spuren');
}
// The player is on bare ground. Only traffic on the snowy side leaves snow tracks.
{
  const t=makeTracks();
  for(const y of [0,2])t.rollTraffic([-32,32].map(x=>({x,y,sin:0,cos:1})),0,x=>x>0?1:0);
  assert.ok(t.tiles.size>0);
  assert.ok([...t.tiles.values()].every(tile=>tile.tx>=0));
}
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

// Nothing is forgotten: thousands of changed tiles are all stored, far stored
// tiles leave memory and come back unchanged when the car returns.
{
  const t=makeTracks();
  for(let i=0;i<4000;i++)t.restore({key:i+',0',tx:i,ty:0,data:Uint8Array.from({length:4096},(_,j)=>j===i%4096?200:0),bend:new Uint8Array(4096),dir:new Uint8Array(4096)});
  t.takeChanges();
  for(let i=0;i<4000;i++)t.tiles.get(i+',0').touched=1;
  const kept=t.tiles.get('3999,0').data.slice();
  const car=newCar(defaultCar);
  placeCar(car,{x:5,y:-40,angle:1},ground);car.dirt=1;
  for(let k=0;k<120;k++){stepCar(car,{gas:true,steer:.4},ground,1/60);t.roll(car,0)}
  const stored=t.takeChanges();
  assert.ok(stored.length>0&&stored.every(r=>!r.gone),'auch nach 4000 Kacheln wird keine ältere vergessen');
  assert.ok(t.tiles.has('0,0')&&t.tiles.has('3999,0'));
  const gone=t.release(tx=>tx<10);
  assert.equal(gone.length,3990,'weit entfernte gespeicherte Kacheln verlassen den Speicher');
  assert.equal(t.takeChanges().length,0,'Entlassen löscht nichts aus dem Speicher des Browsers');
  t.restore({key:'3999,0',tx:3999,ty:0,data:kept,bend:new Uint8Array(4096),dir:new Uint8Array(4096)});
  assert.deepEqual(t.tiles.get('3999,0').data,kept,'zurückgeholte Kacheln sind unverändert');
  console.log('Die Welt vergisst keine Spur');
}
