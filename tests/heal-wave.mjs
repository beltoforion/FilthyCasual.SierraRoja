// "Reset Environment" as a healing wave (heal.js): the wave's clock, the tracks and
// the impact map while it runs and after it, new damage during the wave, the
// physics, what goes to the GPU, and the store of the browser (emptied at once, so
// a reload during the wave brings nothing back).
import assert from 'node:assert/strict';
import {makeHealWave,healRadius,healArrival,healTimes,healKeep} from '../src/heal.js';
import {makeTracks,makeTrackWindow,trackTile,trackTexels} from '../src/tracks.js';
import {makeImpactMap,makeMeteors,settleAge} from '../src/meteor.js';
import {makeStormTrack,makeStormDamage} from '../src/storm-track.js';
import {rememberTracks} from '../src/world-memory.js';
import {makeCourse} from '../src/world.js';
import {makeWheelDust} from '../src/wheel-dust.js';
import {newCar,placeCar,stepCar,defaultCar} from '../src/vehicle-model.js';

const route=makeCourse();
const flat={height:()=>0,dirt:1};
// Drives a car over loose ground from (x,y) and presses its tracks.
function drive(tracks,x,y,angle=1,steps=120,snow=0){
  const car=newCar(defaultCar);
  placeCar(car,{x,y,angle},flat);car.dirt=1;tracks.clearPath();
  for(let k=0;k<steps;k++){stepCar(car,{gas:true,steer:.2},flat,1/60);tracks.roll(car,snow)}
  return car;
}
const pressed=tiles=>{let n=0;for(const t of tiles.values())for(const name of ['data','bend','snow'])for(const v of t[name])if(v)n++;return n};

// ---- The wave's clock: slow at the car, the whole world within about 15 s ----
{
  for(const d of [0,1,50,300,2000,6000])assert.ok(Math.abs(healRadius(healArrival(d))-d)<1e-6*(1+d),'Radius und Ankunftszeit passen zusammen');
  assert.ok(healRadius(1)>10&&healRadius(1)<30,'nach einer Sekunde ist die Front noch beim Auto');
  assert.ok(healArrival(300)>4&&healArrival(300)<8,`die ersten 300 m in ${healArrival(300).toFixed(1)} s`);
  const map=makeImpactMap(route),wave=makeHealWave([map],map.reach);
  for(const [x,y] of [[400,-70],[map.x0,map.y0],[map.x0+map.nx*map.cell,map.y0+map.ny*map.cell],[-1200,-1000]]){
    wave.start(x,y);
    assert.ok(wave.duration>8&&wave.duration<16.5,`die ganze Welt in ${wave.duration.toFixed(1)} s`);
    // When the wave ends, the front has passed every corner long enough for everything to stand again.
    for(const cx of [map.x0,map.x0+map.nx*map.cell])for(const cy of [map.y0,map.y0+map.ny*map.cell]){
      wave.time=wave.duration;
      assert.ok(wave.age(cx,cy)>=healTimes.delay+healTimes.settle,'am Ende ist auch die fernste Ecke geheilt');
    }
    wave.finish();
  }
  wave.start(0,0);
  assert.deepEqual(wave.uniform,[0,0,0]);
  assert.equal(wave.step(1),true);assert.equal(wave.time,1);
  assert.equal(wave.set(wave.duration+.01),false,'nach ihrer Dauer ist die Welle vorbei');
  assert.equal(wave.active,false);assert.equal(wave.uniform[2],-1,'ohne Welle liest der Shader nichts Altes');
  for(const k of ['ground','stand','build','tracks'])assert.ok(healTimes[k]<=healTimes.settle,'alles kehrt zurück, bevor die Zelle als leer gilt');
  assert.equal(healKeep(-1,1),1);assert.equal(healKeep(1,1),0);
  console.log('Heilungswelle: Tempo und Dauer ok');
}

// ---- Tracks: the old tiles go aside, new tracks stay, the store sees the old as deleted ----
{
  const tracks=makeTracks(),wave=makeHealWave([tracks],()=>3000);
  drive(tracks,5,5);drive(tracks,5,5,2,120,.8);
  const before=pressed(tracks.tiles),keys=[...tracks.tiles.keys()];
  assert.ok(before>300&&keys.length>0);
  tracks.takeChanges();
  wave.start(5,5);
  assert.equal(tracks.tiles.size,0,'mit dem Knopf ist die Spurkarte leer');
  assert.equal(pressed(tracks.old),before,'die alten Kacheln bleiben für den Shader, bis die Welle durch ist');
  const gone=tracks.takeChanges();
  assert.ok(gone.length===keys.length&&gone.every(r=>r.gone),'für den Speicher sind die alten Kacheln gelöscht');
  // The GPU window: the old tiles are written once to their own window, the new ones as ever.
  const calls=[],store={uploadTexels:(at,n,data)=>calls.push({at,n,any:data.some(v=>v)})};
  const win=makeTrackWindow(store,0,10*trackTexels);
  win.update(tracks,5,5);
  const old=calls.filter(c=>c.at>=10*trackTexels);
  assert.equal(old.filter(c=>c.any).length,keys.length,'jede alte Kachel einmal im alten Fenster');
  assert.ok(calls.filter(c=>c.at<10*trackTexels).every(c=>!c.any),'das neue Fenster ist leer');
  calls.length=0;win.update(tracks,5,5);
  assert.equal(calls.length,0,'kein weiterer Upload, solange sich nichts ändert');
  // Driving during the wave: new tiles, which are stored; the old ones stay untouched.
  wave.set(1);
  drive(tracks,5,5,1,60);
  const fresh=pressed(tracks.tiles);
  assert.ok(fresh>100&&pressed(tracks.old)===before,'neue Spuren liegen in neuen Kacheln');
  const stored=tracks.takeChanges();
  assert.ok(stored.length>0&&stored.every(r=>!r.gone&&r.data.some(v=>v)),'und werden gespeichert');
  for(const r of stored){
    const o=tracks.old.get(r.key);
    if(o)assert.ok(r.data.some((v,i)=>v!==o.data[i])||r.bend.some((v,i)=>v!==o.bend[i]),'ohne die alten Spuren');
  }
  calls.length=0;win.update(tracks,5,5);
  assert.ok(calls.length>0&&calls.every(c=>c.at<10*trackTexels&&c.any),'nur das neue Fenster wird nachgeladen');
  wave.set(wave.duration+1);
  assert.equal(tracks.old.size,0,'nach der Welle sind die alten Kacheln fort');
  assert.equal(pressed(tracks.tiles),fresh,'die neuen Spuren bleiben');
  // The next wave heals those too, and its old tiles are uploaded anew.
  wave.start(0,0);calls.length=0;win.update(tracks,5,5);
  assert.ok(calls.some(c=>c.at>=10*trackTexels&&c.any));
  wave.finish();
  assert.equal(tracks.tiles.size+tracks.old.size,0,'nach der zweiten Welle ist alles fort');
  console.log('Heilungswelle: Spurkarte ok');
}

// ---- The impact map: old damage fades behind the front, new damage stays ----
const hx=418,hy=-17,hz=route.surface(hx,hy);
const houses=()=>[[hx-5,hy-4,hx+5,hy+4,hz+9],[hx+160,hy-4,hx+170,hy+4,hz+9],[hx-1500,hy-4,hx-1490,hy+4,hz+9]];
const town=()=>({roads:route.roads,surface:route.surface,rainShelters:houses()});
// A stand-in for the splat store that keeps what was uploaded.
function gpu(map){
  const texels=new Float32Array(map.texels.length);
  return {texels,uploadTexels(at,n,data){texels.set(data.subarray(0,4*n),4*at)},uploadRows(row,n,data){texels.set(data.subarray(0,n*2048*4),row*2048*4)}};
}
{
  const m=makeImpactMap(town()),store=gpu(m),wave=makeHealWave([m],m.reach);
  const track=makeStormTrack(route),storm=makeStormDamage(m,track);
  m.uniforms(0);
  // Old damage: a crater that fells the first house, one far away that fells the third, one in open land, and the storm's trail.
  m.time=0;
  m.stamp(hx-15,hy,12,-1e9);m.stamp(hx-1510,hy,12,-1e9);m.stamp(hx+600,hy+900,10,-1e9);
  storm.advance(40);
  m.uniforms(0);m.upload(store,0);
  assert.ok(m.collapsed(hx,hy)&&m.collapsed(hx-1495,hy)&&!m.collapsed(hx+165,hy));
  const oldCells=m.stormCells,trail=track.at(20);
  assert.ok(oldCells>1000&&m.gustAt(trail.x,trail.y).wind>.5);
  m.takeNew();m.takeStorm();
  const depth=m.height(hx-15,hy),far=m.height(hx-1510,hy);
  assert.ok(depth< -1.5&&far< -1.5);

  // The wave starts at the first house. Nothing in the map changes for that.
  const snapshot=m.texels.slice();
  wave.start(hx,hy);
  assert.deepEqual(m.texels,snapshot,'der Knopf schreibt die Karte nicht um');
  assert.equal(m.healing,true);assert.equal(m.active,true);
  assert.equal(m.height(hx-15,hy),depth,'vor der Front ist der Krater noch da');
  wave.set(.3);
  assert.ok(m.collapsed(hx,hy)&&m.damage(hx,hy).fall>.9,'das Haus liegt kurz nach der Front noch');
  // One second on: the front is past the near crater (it closes), not past the far one.
  wave.set(healArrival(15)+.4);
  const closing=m.height(hx-15,hy);
  assert.ok(closing<0&&closing>depth+.2,`der Krater schließt sich (${closing.toFixed(2)} m von ${depth.toFixed(2)} m)`);
  wave.set(healArrival(15)+healTimes.settle);
  assert.equal(m.height(hx-15,hy),0,'der Krater ist zu');
  assert.ok(!m.collapsed(hx,hy)&&!m.clears(hx+5,hy)&&m.damage(hx,hy).fall===0&&m.blastAt(hx-15,hy)===0,'das Haus steht wieder, auch für die Physik');
  assert.equal(m.height(hx-1510,hy),far,'der ferne Krater wartet auf die Front');
  assert.ok(m.collapsed(hx-1495,hy)&&m.clears(hx-1495,hy),'das ferne Haus liegt noch');
  assert.ok(m.gustAt(trail.x,trail.y).wind>.5,'die Schneise des Tornados ebenso');

  // New damage during the wave. Behind the front: a crater right where the old one
  // was; it fells the rebuilt house again.
  const now=100;m.time=now;
  m.stamp(hx-12,hy+2,11,now-settleAge-1);
  assert.ok(m.height(hx-12,hy+2)< -1.5&&m.collapsed(hx,hy),'ein neuer Krater hinter der Front wirft das Haus wieder um');
  // Ahead of the front: a crater next to the far ruin that would not fell the house by
  // itself; what it reaches of the old is new now. And one that strikes the far ruin again.
  m.stamp(hx+600+14,hy+900,10,now-settleAge-1);
  m.stamp(hx-1500,hy+12,12,now-settleAge-1);
  assert.ok(m.collapsed(hx-1495,hy),'eine Ruine, die vor der Front noch einmal getroffen wird, bleibt liegen');
  // The storm starts again from its birthplace (as the button does) and lays new damage over the old trail.
  const storm2=makeStormDamage(m,track);
  storm2.advance(8);
  const early=track.at(4);
  assert.ok(m.gustAt(early.x,early.y).wind>.5,'neuer Sturmschaden vor der Front zählt voll');
  const added=m.takeNew(),blocks=m.takeStorm();
  assert.equal(added.length,3,'nur die neuen Einschläge gehen in den Speicher');
  // Stored blocks hold only what the storm has done since the button.
  let storedCells=0;for(const b of blocks)for(const v of b.wind)if(v)storedCells++;
  const only=makeImpactMap(town()),stormOnly=makeStormDamage(only,track);
  only.uniforms(0);stormOnly.advance(8);
  let newCells=0;for(const b of only.takeStorm())for(const v of b.wind)if(v)newCells++;
  assert.equal(storedCells,newCells,'nur der neue Sturmschaden wird gespeichert');
  assert.ok(newCells>100&&newCells<oldCells);

  // On the GPU the cells of new damage are negated, the old are as they were.
  m.uniforms(now);m.upload(store,0);
  let negative=0,wrong=0;
  for(let c=0;c<m.texels.length;c+=4){
    const fresh=[0,1,2,3].some(k=>store.texels[c+k]<0);
    if(fresh)negative++;
    for(let k=0;k<4;k++)if(Math.abs(store.texels[c+k])!==m.texels[c+k])wrong++;
    if(fresh&&[0,1,2,3].some(k=>store.texels[c+k]>0))wrong++;
  }
  assert.ok(negative>newCells&&wrong===0,`${negative} neue Zellen gehen negiert zur GPU, alles andere unverändert`);

  // The wave passes everything. What is left is exactly the new damage: the map
  // equals one that has only ever seen the new craters and the new storm.
  only.time=now;
  only.stamp(hx-12,hy+2,11,now-settleAge-1);only.stamp(hx+600+14,hy+900,10,now-settleAge-1);only.stamp(hx-1500,hy+12,12,now-settleAge-1);
  wave.set(wave.duration-.01);
  assert.equal(m.height(hx-1510,hy),only.height(hx-1510,hy),'vom fernen alten Krater bleibt nichts als der neue daneben');
  assert.ok(m.height(hx-1510,hy)>0);
  assert.ok(m.height(hx-12,hy+2)< -1.5&&m.collapsed(hx,hy)&&m.collapsed(hx-1495,hy),'der neue Schaden bleibt während der Welle');
  assert.equal(m.height(hx+600-10,hy+900),only.height(hx+600-10,hy+900));
  wave.set(wave.duration+.01);
  assert.equal(m.healing,false);
  let differs=0;
  for(let c=0;c<m.texels.length;c++)if(m.texels[c]!==only.texels[c])differs++;
  assert.equal(m.impacts.length,3);assert.equal(m.stormCells,only.stormCells,'so viele Sturmzellen wie der neue Sturm allein');
  assert.equal(differs,0,'nach der Welle steht nur der neue Schaden in der Karte');
  for(const [x,y] of [[hx-15,hy],[hx-1510,hy],[hx+600,hy+900],[trail.x,trail.y],[early.x,early.y],[hx,hy],[hx-1495,hy]]){
    assert.equal(m.height(x,y),only.height(x,y));assert.equal(m.blastAt(x,y),only.blastAt(x,y));
    assert.equal(m.collapsed(x,y),only.collapsed(x,y));assert.deepEqual(m.gustAt(x,y),only.gustAt(x,y));
  }
  // And the GPU holds the map as it is, nothing negated any more.
  m.uniforms(now);m.upload(store,0);
  assert.ok(store.texels.every((v,i)=>v===m.texels[i]),'nach der Welle ist die Karte unverändert auf der GPU');

  // A second wave with nothing new: the map is as empty as one that was never touched.
  wave.start(0,0);wave.set(wave.duration+1);
  const untouched=makeImpactMap(town());untouched.uniforms(0);m.uniforms(now);
  assert.ok(m.texels.every((v,i)=>v===untouched.texels[i]),'nach einer Welle ohne neuen Schaden ist die Karte leer');
  assert.equal(m.active,false);assert.equal(m.impacts.length,0);assert.equal(m.stormCells,0);
  m.upload(store,0);
  assert.ok(store.texels.every((v,i)=>v===untouched.texels[i]));
  console.log('Heilungswelle: Einschlagkarte, neuer Schaden und GPU-Stand ok');
}

// ---- A new crater ahead of the front that reaches an old ruin without felling it: the house stands again as a whole ----
{
  const m=makeImpactMap(town()),wave=makeHealWave([m],m.reach),ox=hx+165;
  m.uniforms(0);m.time=0;m.stamp(ox-14,hy,12,-1e9);
  const cells=[];for(let x=ox-5;x<=ox+5;x+=2.5)for(let y=hy-4;y<=hy+4;y+=2)cells.push([x,y]);
  assert.ok(cells.every(([x,y])=>m.collapsed(x,y)));
  wave.start(ox-3000,hy);wave.set(1);
  m.stamp(ox+30,hy,12,-1e9);
  assert.ok(m.blastAt(ox,hy)<.5&&m.blastAt(ox+5,hy)>0,'der neue Krater reicht an das Haus, wirft es aber nicht um');
  assert.ok(cells.every(([x,y])=>!m.collapsed(x,y)),'es steht als Ganzes wieder, nicht halb');
  wave.set(wave.duration+1);
  assert.ok(cells.every(([x,y])=>!m.collapsed(x,y))&&m.height(ox+30,hy)< -1.5&&m.height(ox-14,hy)>=0);
  console.log('Heilungswelle: Ruine neben neuem Krater ok');
}

// ---- Meteors: one that has struck is old damage, one still falling is new ----
{
  const m=makeImpactMap(town()),wave=makeHealWave([m],m.reach),dust=makeWheelDust(()=>[.6,.5,.4]);
  const world={...town(),impacts:m},meteors=makeMeteors(world,dust,m);
  assert.equal(meteors.dropAt(hx+40,hy+60,0),true);
  for(let t=0;t<2;t+=1/60)meteors.step(1/60,t);            // struck at 1.3 s, its shock still running
  assert.equal(meteors.dropAt(hx-60,hy+60,2),true);         // still falling when the button is pressed
  meteors.step(1/60,2.1);m.takeNew();
  wave.start(hx,hy);
  assert.equal(m.pending.length,1,'der Schock des eingeschlagenen Meteors gilt als vorbei');
  assert.equal(m.takeNew().length,1,'der fallende Meteor wird (wieder) gespeichert');
  for(let t=2.1;t<12;t+=1/60){meteors.step(1/60,t);m.uniforms(t);wave.step(1/60)}
  assert.equal(m.height(hx+40,hy+60,12),0,'der eingeschlagene ist geheilt');
  assert.ok(m.height(hx-60,hy+60,12)< -1.5,'der danach eingeschlagene bleibt');
  wave.set(wave.duration+1);
  assert.equal(m.impacts.length,1);assert.ok(m.height(hx-60,hy+60,20)< -1.5);assert.equal(m.height(hx+40,hy+60,20),0);
  console.log('Heilungswelle: fallende Meteore ok');
}

// ---- The store: emptied with the button; a reload during the wave brings nothing back ----
{
  const dbs=new Map(),later=f=>setTimeout(f,0);
  const request=make=>{const r={};later(()=>{r.result=make();r.onsuccess?.()});return r};
  globalThis.indexedDB={open(name,version){
    const r={};
    later(()=>{
      let db=dbs.get(name);
      const fresh=!db||db.version<version;
      if(!db){
        const stores=new Map();
        db={version,stores,objectStoreNames:{contains:n=>stores.has(n)},createObjectStore:n=>stores.set(n,new Map()),
          transaction:()=>({objectStore:n=>{const s=stores.get(n);return {
            getAll:()=>request(()=>[...s.values()].map(v=>structuredClone(v))),
            getAllKeys:()=>request(()=>[...s.keys()]),
            get:k=>request(()=>structuredClone(s.get(k))),
            put:v=>s.set(v.key,structuredClone(v)),delete:k=>s.delete(k),clear:()=>s.clear()}}})};
        dbs.set(name,db);
      }
      r.result=db;
      if(fresh){db.version=version;r.onupgradeneeded?.()}
      r.onsuccess?.();
    });
    return r;
  }};
  const timers=globalThis.setInterval;
  globalThis.setInterval=()=>0;globalThis.addEventListener=()=>{};globalThis.document={addEventListener(){}};
  const settle=()=>new Promise(r=>setTimeout(r,20));
  const track=makeStormTrack(route);
  // One visit: tracks, map, storm, the wave and the memory, as main.js sets them up.
  async function visit(){
    const tracks=makeTracks(),map=makeImpactMap(town()),storm=makeStormDamage(map,track),clock={time:0};
    const memory=rememberTracks(tracks,{impacts:map,storm:clock}),wave=makeHealWave([tracks,map],map.reach);
    await memory.ready;
    clock.time=memory.stormTime;storm.resume(clock.time);
    memory.page(5,5);await settle();
    return {tracks,map,storm,clock,memory,wave};
  }
  const stores=()=>Object.fromEntries([...dbs.get('splatdrive-world').stores].map(([n,s])=>[n,s.size]));
  try{
    const a=await visit();
    drive(a.tracks,5,5);a.map.stamp(hx-15,hy,12,-1e9);a.map.stamp(hx-1510,hy,12,-1e9);
    a.clock.time=30;a.storm.advance(30);
    await a.memory.save();
    const filled=stores();
    assert.ok(filled.tracks>0&&filled.impacts===2&&filled.storm>1,'die Welt ist gespeichert');
    // The next visit finds it, and presses the button.
    const b=await visit();
    assert.ok(b.tracks.tiles.size>0&&b.map.impacts.length===2&&b.map.stormCells>1000&&b.memory.stormTime===30,'der nächste Besuch findet alles vor');
    b.wave.start(5,5);b.memory.empty();b.clock.time=0;b.storm.reset();
    await b.memory.save();
    assert.deepEqual(stores(),{tracks:0,impacts:0,storm:0,fire:0,lava:0},'mit dem Knopf ist der Speicher leer');
    assert.ok(b.tracks.old.size>0&&b.map.impacts.length===2&&b.map.stormCells>1000,'die Karten halten den alten Schaden noch für die Welle');
    // A reload now, in the middle of the wave: nothing comes back.
    const c=await visit();
    assert.equal(c.tracks.tiles.size,0,'Neuladen während der Welle: keine Spuren');
    assert.equal(c.map.impacts.length,0,'keine Krater');
    assert.equal(c.map.stormCells,0,'keine Schneise');
    assert.equal(c.memory.stormTime,0,'der Sturm ist wieder am Anfang');
    assert.equal(c.map.active,false);
    // Paging and saving during the wave bring nothing old back either.
    b.wave.set(2);b.memory.page(5,5);await settle();await b.memory.save();
    assert.equal(b.tracks.tiles.size,0);assert.deepEqual(stores(),{tracks:0,impacts:0,storm:0,fire:0,lava:0});
    // New damage during the wave: stored, and found after a reload during the wave.
    drive(b.tracks,40,5,1,60);b.map.time=50;b.map.stamp(hx+200,hy,10,-1e9);
    b.clock.time=6;b.storm.advance(6);
    await b.memory.save();
    const during=stores();
    assert.ok(during.tracks>0&&during.impacts===1&&during.storm>1,'neuer Schaden während der Welle wird gespeichert');
    const d=await visit();
    assert.equal(d.map.impacts.length,1,'nach dem Neuladen: nur der neue Krater');
    assert.ok(d.map.height(hx+200,hy)< -1.5&&d.map.height(hx-15,hy)===0&&d.map.height(hx-1510,hy)===0);
    assert.equal(pressed(d.tracks.tiles),pressed(b.tracks.tiles),'nur die neuen Spuren');
    assert.equal(d.memory.stormTime,6);
    const alone=makeImpactMap(town()),stormAlone=makeStormDamage(alone,track);
    alone.uniforms(0);stormAlone.advance(6);
    assert.equal(d.map.stormCells,alone.stormCells,'nur die neue Schneise');
    // The first session runs its wave to the end: the same world as the reloaded one.
    b.wave.set(b.wave.duration+1);
    assert.equal(b.tracks.old.size,0);assert.equal(b.map.impacts.length,1);assert.equal(b.map.stormCells,alone.stormCells);
    await b.memory.save();
    assert.deepEqual(stores(),during,'das Ende der Welle ändert am Speicher nichts');
    // A wave with nothing new after it: maps and stores are empty.
    b.wave.start(0,0);b.memory.empty();b.clock.time=0;b.storm.reset();
    b.wave.set(b.wave.duration+1);await b.memory.save();
    assert.deepEqual(stores(),{tracks:0,impacts:0,storm:0,fire:0,lava:0});
    assert.equal(b.tracks.tiles.size+b.tracks.old.size,0);assert.equal(b.map.active,false);
    const e=await visit();
    assert.ok(e.tracks.tiles.size===0&&!e.map.active&&e.memory.stormTime===0,'danach ist die Welt leer und bleibt es');
  }finally{
    globalThis.setInterval=timers;delete globalThis.indexedDB;delete globalThis.addEventListener;delete globalThis.document;
  }
  console.log('Heilungswelle: Speicher und Neuladen während der Welle ok');
}
console.log('heal-wave ok');
