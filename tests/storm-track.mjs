// The tornado's way through the world and its trail of devastation (storm-track.js):
// the track keeps to the land inside the map and is the same at every storm time
// however it is asked; the damage in the impact map only adds up, is the same
// however the frames fall, brings buildings down, is stored and restored with the
// storm's clock, and "Reset Environment" clears it; with the storm off nothing runs.
import assert from 'node:assert/strict';
import {makeCourse} from '../src/world.js';
import {shoreline,inTown} from '../src/regions.js';
import {inValley} from '../src/yosemite.js';
import {makeImpactMap,stormFells} from '../src/meteor.js';
import {makeStormTrack,makeStormDamage,stormView,stormSpeed,stormDistance,stormLife,stormReach,stormCore,nearValley} from '../src/storm-track.js';
import {tornadoSite,tornadoWind} from '../src/supercell.js';
import {windAt} from '../src/compass.js';
import {makeTracks} from '../src/tracks.js';
import {rememberTracks} from '../src/world-memory.js';
import {stepVehicle,resetVehicle} from '../src/physics.js';

const route=makeCourse();
const track=makeStormTrack(route),box=track.box;

// ---- The track: born at the tornado's site, 6 to 12 m/s, on land and inside the map ----
{
  const start=track.at(0);
  assert.ok(Math.hypot(start.x-tornadoSite.x,start.y-tornadoSite.y)<1e-6,'der Tornado beginnt, wo er geboren wird');
  assert.equal(start.life,1,'und steht zu Beginn in voller Stärke');
  for(let t=0;t<2000;t+=.5){const v=stormSpeed(t);assert.ok(v>=6&&v<=12,`Tempo ${v.toFixed(2)} m/s`)}
  // The distance is the integral of the speed.
  let s=0;for(let k=0;k<60000;k++)s+=stormSpeed(k*.01+.005)*.01;
  assert.ok(Math.abs(s-stormDistance(600))<.05,'Weg und Tempo passen zusammen');
  assert.ok(nearValley(-1200,-1000)&&nearValley(-1200,-1000,0)===inValley(-1200,-1000)&&!nearValley(-700,-1000),'das Yosemite-Tal wie in yosemite.js');
  let last=start,lifted=0,far=0,seaGap=Infinity,edge=Infinity;
  const hours=12,step=2;
  for(let t=step;t<=hours*3600;t+=step){
    const p=track.at(t);
    const jump=Math.hypot(p.x-last.x,p.y-last.y);
    assert.ok(jump<=12*step+.5&&jump>=5*step,`der Tornado zieht stetig weiter (${jump.toFixed(1)} m in ${step} s bei ${t} s)`);
    assert.ok(p.x>box.x0&&p.x<box.x1&&p.y>box.y0&&p.y<box.y1,`in der Welt (${p.x.toFixed(0)}/${p.y.toFixed(0)} bei ${t} s)`);
    seaGap=Math.min(seaGap,shoreline(p.y)-p.x);
    edge=Math.min(edge,p.x-box.x0,box.x1-p.x,p.y-box.y0,box.y1-p.y);
    assert.ok(!inValley(p.x,p.y),`nicht ins Yosemite-Tal (${p.x.toFixed(0)}/${p.y.toFixed(0)})`);
    assert.ok(!(p.x>360&&p.x<500&&Math.abs(p.y)<80),`nicht mitten durch Puerto Sol (${p.x.toFixed(0)}/${p.y.toFixed(0)})`);
    assert.ok(p.life>=0&&p.life<=1);
    if(p.life<.06)lifted+=step;
    far=Math.max(far,Math.hypot(p.x-tornadoSite.x,p.y-tornadoSite.y));
    last=p;
  }
  assert.ok(seaGap>100,`nie aufs Meer hinaus (am nächsten ${seaGap.toFixed(0)} m vor der Küste)`);
  assert.ok(far>2500,`der Tornado zieht durch die ganze Welt (bis ${far.toFixed(0)} m weit)`);
  assert.ok(lifted>0&&lifted<.1*hours*3600,`er hebt ab und zu ab (${lifted} s in ${hours} h)`);
  console.log(`Spur: ${(stormDistance(hours*3600)/1000).toFixed(0)} km in ${hours} h, ${seaGap.toFixed(0)} m vor der Küste, ${edge.toFixed(0)} m vom Kartenrand, ${lifted} s abgehoben`);
  // The opening crosses the Camino de la Sabana, the shrine's valley and the western edge of Puerto Sol.
  const opening=track.points(0,600,5);
  const near=(x,y,d)=>opening.some(([a,b])=>Math.hypot(a-x,b-y)<d);
  const sabana=route.roads.find(r=>r.lane?.name==='Camino de la Sabana');
  const cross=(a,b,c,d)=>{const o=(p,q,r)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]));return o(a,b,c)!==o(a,b,d)&&o(c,d,a)!==o(c,d,b)};
  const crossing=(line)=>opening.some((p,i)=>i&&line.some((q,j)=>j&&cross(opening[i-1],p,line[j-1],q)));
  assert.ok(crossing(sabana.points),'über den Camino de la Sabana');
  assert.ok(near(330,990,45),'durch das Tal des Schreins');
  assert.ok(opening.some(([x,y])=>inTown(x,y)),'über den Westrand von Puerto Sol');
}

// ---- Deterministic: the same place at the same storm time, however it is asked ----
{
  const other=makeStormTrack(route),times=[];
  for(let k=0;k<400;k++)times.push(((k*7919)%400)*37.3);
  for(const t of times){
    const a=other.at(t),b=track.at(t);
    assert.deepEqual([a.x,a.y,a.heading,a.speed,a.life],[b.x,b.y,b.heading,b.speed,b.life],`gleich bei ${t} s`);
  }
  assert.ok(stormLife(0)===1&&stormLife(1e5)>=0);
}

// ---- The damage: only adds, the same however the frames fall ----
const map=makeImpactMap(route),damage=makeStormDamage(map,track);
const snapshot=m=>{const out=new Float32Array(m.texels.length/4);for(let c=0;c<out.length;c++)out[c]=m.texels[4*c+2]*(m.texels[4*c+3]>=128*65536?1:0);return out};
{
  assert.equal(map.active,false,'ohne Schaden liest der Shader die Karte nicht');
  assert.ok(damage.advance(0)>1000,'schon am Geburtsort reißt er den Boden auf');
  assert.equal(map.active,true);
  // In the ring of the strongest wind round the foot, on the side where the swirl runs with
  // the storm, full force at once; in the calm eye little until the ring has passed.
  const p=track.at(0),rx=Math.sin(p.heading),ry=-Math.cos(p.heading);
  const ring=map.gustAt(p.x+rx*stormCore,p.y+ry*stormCore).wind;
  assert.ok(ring>.95,`im Ring volle Wucht (${ring.toFixed(2)})`);
  assert.equal(map.gustAt(p.x+stormReach+10,p.y).wind,0,'außerhalb seiner Reichweite nichts');
  damage.advance(30);
  let core=0,bare=0;
  for(let t=10;t<=25;t++){const q=track.at(t),g=map.gustAt(q.x,q.y);core=Math.max(core,g.wind);bare+=g.scour>.3}
  assert.ok(core>.95&&bare>3,`über die Spur hinweg volle Wucht und blanker Boden (${core.toFixed(2)}, ${bare})`);
  damage.advance(90);
  const before=snapshot(map),gusts=[];
  for(let t=0;t<=90;t+=5){const q=track.at(t);gusts.push(map.gustAt(q.x,q.y).wind)}
  damage.advance(200);
  const after=snapshot(map);
  for(let c=0;c<before.length;c++)if(before[c]){
    const [w0,w1]=[before[c]%256,after[c]%256],[s0,s1]=[Math.floor(before[c]/65536),Math.floor(after[c]/65536)];
    assert.ok(w1>=w0&&s1>=s0,'der Schaden wächst nur');
  }
  let t=0;
  for(const g of gusts){const q=track.at(t);assert.ok(map.gustAt(q.x,q.y).wind>=g);t+=5}
  // Laying the same stretch again changes nothing.
  const again=makeStormDamage(map,track);
  assert.equal(again.advance(200),0,'ein zweites Mal ändert nichts');
  assert.equal(damage.advance(200),0,'ohne neue Sturmzeit wird nichts geschrieben');
  // Written in 1/60 s frames or at once: the same map.
  const frames=makeImpactMap(route),byFrame=makeStormDamage(frames,track);
  for(let k=1;k<=60*200;k++)byFrame.advance(k/60);
  const a=snapshot(frames),b=after;
  let same=true;for(let c=0;c<a.length;c++)if(a[c]!==b[c]){same=false;break}
  assert.ok(same,'Bild für Bild geschrieben ergibt dieselbe Karte');
  assert.equal(damage.written,200);
  // The bytes are exact, and the cell's crater slot and flags stay readable.
  for(let c=0;c<map.texels.length;c+=4*997){const v=map.texels[c+2];assert.ok(Number.isInteger(v)&&v>=0&&v<2**24)}
  // The way it laid things down turns with the swirl: the directions along the track differ.
  const dirs=new Set();
  for(let tt=20;tt<200;tt+=3){const q=track.at(tt);for(const d of [-30,0,30]){const g=map.gustAt(q.x-d*Math.sin(q.heading),q.y+d*Math.cos(q.heading));if(g.wind>.2)dirs.add(Math.round(g.dir*8/Math.PI))}}
  assert.ok(dirs.size>=6,`gewundene Muster (${dirs.size} Richtungen)`);
  console.log(`Schaden nach 200 s: ${map.stormCells} Zellen`);
}

// ---- Craters and the storm share a cell: the nearer crater stays exact, the other leaves its floors ----
{
  const m=makeImpactMap(route),d=makeStormDamage(m,track),q=track.at(30);
  m.stamp(q.x-8,q.y,10,-1e9,false);m.stamp(q.x+8,q.y,10,-1e9,false);
  const blast=m.blastAt(q.x+14,q.y);
  d.advance(30);
  assert.ok(m.blastAt(q.x+14,q.y)>=blast-1e-9,'die Druckwelle bleibt');
  assert.ok(m.craterOf(q.x,q.y,0),'ein Krater bleibt genau');
  assert.equal(m.craterOf(q.x,q.y,1),null,'der zweite Platz trägt den Sturm');
  assert.ok(m.gustAt(q.x,q.y).wind>.8);
  m.stamp(q.x,q.y+5,10,-1e9,false);
  assert.ok(m.gustAt(q.x,q.y).wind>.8&&m.craterOf(q.x,q.y,1)===null,'ein späterer Krater lässt den Sturm stehen');
}

// ---- Buildings in the core collapse as a whole; posts and trees there are down ----
{
  const m=makeImpactMap(route),d=makeStormDamage(m,track);
  const q=track.at(40),side=track.at(40);
  const hx=Math.cos(q.heading),hy=Math.sin(q.heading);
  const inCore=[q.x-4,q.y-4,q.x+4,q.y+5],outside=[q.x-hy*130-4,q.y+hx*130-4,q.x-hy*130+4,q.y+hx*130+4];
  const surface=route.surface;
  route.rainShelters=[inCore,outside];route.surface=()=>0;
  m.syncStructures();route.surface=surface;
  d.advance(60);
  assert.ok(m.collapsed(q.x,q.y)&&m.collapsed(inCore[2]-.5,inCore[3]-.5),'das Haus im Kern stürzt ganz ein');
  assert.ok(!m.collapsed(outside[0]+4,outside[1]+4),'das Haus weit daneben steht');
  assert.ok(m.clears(side.x+20*hy,side.y-20*hx),'Bäume im Kern liegen am Boden');
  assert.ok(!m.clears(q.x-hy*130,q.y+hx*130),'weit daneben stehen sie');
  delete route.rainShelters;
  assert.ok(stormFells>150);
}

// ---- Uploads: only the runs of cells the storm changed, never the whole map; none when nothing changes ----
{
  const m=makeImpactMap(route),d=makeStormDamage(m,track);
  const calls=[];
  const store={uploadTexels:(first,count)=>calls.push(count),uploadRows:(first,count)=>calls.push(count*2048)};
  m.upload(store,2048*10);calls.length=0;
  d.advance(1);m.upload(store,2048*10);
  const texels=calls.reduce((a,b)=>a+b,0);
  assert.ok(calls.length>0&&texels<120*60,`ein kleiner Ausschnitt (${texels} Texel in ${calls.length} Stücken)`);
  assert.ok(Math.max(...calls)<=2048,'nie mehr als eine Zeile auf einmal');
  calls.length=0;m.upload(store,2048*10);
  assert.equal(calls.length,0,'ohne Änderung nichts hochzuladen');
}

// ---- Off: no wind, nothing written; the track stays visible. On: the wind moves with the foot ----
{
  const p=track.at(200);
  assert.deepEqual(tornadoWind(p.x+15,p.y),[0,0],'am Geburtsort weht sein Wind nicht mehr');
  const w=tornadoWind(p.x+15,p.y,p);
  assert.ok(Math.hypot(...w)>1,'der Wind weht um den Fuß, wo er jetzt ist');
  assert.equal(windAt('day',true,p.x+15,p.y,p).source,'tornado','der Kompass zeigt seinen Wind');
  assert.notEqual(windAt('day',false,p.x+15,p.y,p).source,'tornado');
  const r={...route,supercell:false,stormFoot:p},car={headlights:false};
  resetVehicle(car,r,{x:p.x+15,y:p.y,angle:0});
  const x=car.x;for(let k=0;k<60;k++)stepVehicle(car,{gas:false,brake:true,hand:false,steer:0},r,1/120);
  assert.ok(Math.abs(car.x-x)<.05,'ausgeschaltet schiebt er nicht');
  // With the supercell off the game does not advance the storm's clock: nothing more is written.
  const cells=map.stormCells;
  assert.equal(damage.advance(damage.written),0);
  assert.equal(map.stormCells,cells);
  assert.ok(map.active,'die Spur bleibt sichtbar');
}

// ---- The place to watch it from: a road about 600 m ahead, facing the tornado ----
for(const t of [0,300,1200,5000]){
  const v=stormView(route,track,t),p=track.at(t),d=Math.hypot(v.x-p.x,v.y-p.y);
  assert.ok(d>400&&d<1000,`Abstand ${d.toFixed(0)} m bei ${t} s`);
  assert.ok(Math.abs(Math.atan2(p.x-v.x,p.y-v.y)-v.angle)<1e-9,'das Auto blickt zum Tornado');
  const ahead=((v.x-p.x)*Math.cos(p.heading)+(v.y-p.y)*Math.sin(p.heading))/d;
  assert.ok(ahead>.45,`vor dem Tornado (${ahead.toFixed(2)})`);
}

// ---- World memory: storm time and damage are stored, restored after a reload, and cleared ----
{
  // A small stand-in for IndexedDB with the calls world-memory.js makes.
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
  try{
    let time=0;
    const m1=makeImpactMap(route),d1=makeStormDamage(m1,track),clock={get time(){return time}};
    const memory=rememberTracks(makeTracks(),{impacts:m1,storm:clock});
    await memory.ready;
    assert.equal(memory.stormTime,0);
    time=150;d1.advance(time);
    await memory.save();
    // The next visit.
    const m2=makeImpactMap(route),d2=makeStormDamage(m2,track),second=rememberTracks(makeTracks(),{impacts:m2,storm:clock});
    await second.ready;
    assert.equal(second.stormTime,150,'die Sturmzeit kommt wieder');
    d2.resume(second.stormTime);
    const a=snapshot(m1),b=snapshot(m2);
    let same=true;for(let c=0;c<a.length;c++)if(a[c]!==b[c]){same=false;break}
    assert.ok(same,'der Schaden kommt genau wieder');
    assert.equal(m2.stormCells,m1.stormCells);
    // Going on after the reload gives the same as never having left.
    d1.advance(220);d2.advance(220);
    const c1=snapshot(m1),c2=snapshot(m2);
    same=true;for(let c=0;c<c1.length;c++)if(c1[c]!==c2[c]){same=false;break}
    assert.ok(same,'nach dem Neuladen zieht er weiter wie zuvor');
    // Reset Environment: the map and the store are emptied, the storm goes back to where it was born.
    await second.clear();
    assert.equal(m2.stormCells,0);assert.equal(m2.active,false);
    assert.ok(m2.texels.every(v=>v===0),'die Karte ist leer');
    assert.equal(second.stormTime,0);
    const m3=makeImpactMap(route),third=rememberTracks(makeTracks(),{impacts:m3,storm:clock});
    await third.ready;
    assert.equal(third.stormTime,0,'die gespeicherte Sturmzeit ist fort');
    assert.equal(m3.stormCells,0,'der gespeicherte Schaden ist fort');
  }finally{
    globalThis.setInterval=timers;delete globalThis.indexedDB;delete globalThis.addEventListener;delete globalThis.document;
  }
}
console.log('storm-track ok');
