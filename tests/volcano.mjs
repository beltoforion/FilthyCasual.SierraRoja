// The Volcán Tizón (volcano.js), its lava flows (lava.js) and eruptions (eruption.js): the
// cone in the terrain, the flow on synthetic ground (downhill, spreading, ponding, splitting,
// slowing, setting), an eruption in the world (it reaches the road, burns, brings the visitor centre
// down, stops), the car at molten lava, the store of the browser and the healing wave,
// and the shader text and the button.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {volcanoSite as S,vents,volcanoNear,coneHeight,volcanoBare,volcanoWoods,volcanoFloorMoisture,fissure} from '../src/volcano.js';
import {makeLavaMap,lavaCell,lavaRheology} from '../src/lava.js';
import {makeEruption,effusionRate,fissureRate,eruptionCourse} from '../src/eruption.js';
import {woods} from '../src/world.js';
import {pondAt} from '../src/birch-swamp.js';
import {makeEruptionPool,eruptionPoolLimit} from '../src/eruption-pool.js';
import {lavaShader,lavaPlateShader,makeLavaFeed} from '../src/lava-shader.js';
import {sceneEvents} from '../src/scene-shaders.js';
import {fakeGl} from './fake-gl.mjs';
import {makeCourse,makeLandscape} from '../src/world.js';
import {makeImpactMap} from '../src/meteor.js';
import {makeWorldFire} from '../src/fire-world.js';
import {makeHealWave} from '../src/heal.js';
import {makeTracks} from '../src/tracks.js';
import {rememberTracks} from '../src/world-memory.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';

// ---- The flow on synthetic ground ----
// A slope of `fall` (rise over run) down towards -y, flat below y=0.
const slope=(fall=.25)=>(x,y)=>y>0?y*fall:0;
const sum=a=>a.reduce((s,v)=>s+v,0);
{
  // Lava poured on a slope runs down it, fast near the vent, and comes to rest on the flat.
  const map=makeLavaMap({x0:-300,y0:-300,n:256},slope());
  let fastest=0;
  map.advance(120,dt=>{map.pour(0,400,60*dt,5)});
  for(let y=380;y>300;y-=6)fastest=Math.max(fastest,map.stateAt(0,y).speed);
  assert.ok(fastest>.5&&fastest<15,`nahe dem Schlot fließt die Lava mit ${fastest.toFixed(2)} m/s`);
  let front=Infinity;
  for(let c=0;c<map.cells;c++)if(map.h[c]+map.rock[c]>.05)front=Math.min(front,map.centre(c)[1]);
  assert.ok(front<340,`die Lava läuft den Hang hinunter (${(400-front).toFixed(0)} m in zwei Minuten)`);
  const before=front;
  map.advance(1800);
  assert.equal(map.flowing,0,'die Lava kommt zur Ruhe');
  let end=Infinity,up=-Infinity;
  for(let c=0;c<map.cells;c++)if(map.rock[c]>.05){const [,y]=map.centre(c);end=Math.min(end,y);up=Math.max(up,y)}
  assert.ok(end<=before&&end>-150,`die Front endet bei y=${end.toFixed(0)} m, auf der Ebene`);
  assert.ok(up<430,'nichts fließt bergauf');
  // All of it is rock now, and the volume is kept.
  let volume=0;for(let c=0;c<map.cells;c++)volume+=(map.rock[c]+map.h[c])*lavaCell*lavaCell;
  assert.ok(Math.abs(volume-60*120)/(60*120)<.01,`das Volumen bleibt erhalten (${volume.toFixed(0)} m³)`);
  assert.ok(map.molten(0,350)===false,'erkaltete Lava ist fest');
  assert.ok(map.height(0,350)>.05,'das Lavafeld bleibt liegen');
}
{
  // In a hollow the lava ponds: it fills the hollow to a level surface before it runs on.
  const bowl=(x,y)=>Math.min(30,Math.hypot(x,y)**2/400);
  const map=makeLavaMap({x0:-150,y0:-150,n:100},bowl);
  map.advance(240,dt=>{map.pour(0,0,40*dt,4)});
  map.advance(60);
  const levels=[];
  for(const [x,y] of [[0,0],[15,0],[-15,0],[0,15],[0,-15]])levels.push(bowl(x,y)+map.height(x,y));
  assert.ok(Math.max(...levels)-Math.min(...levels)<1,'im Becken steht die Lava eben');
  assert.ok(map.height(0,0)>2,'das Becken füllt sich');
}
{
  // A wall in the way splits the flow; it runs round it on both sides and leaves it standing.
  const map=makeLavaMap({x0:-300,y0:-300,n:256},slope(.2));
  map.setWall(-12,240,12,252,20);
  map.advance(300,dt=>{map.pour(0,330,50*dt,5)});
  assert.ok(map.height(0,246)<.2,'hinter der Wand liegt keine Lava auf dem Gebäude');
  assert.ok(map.height(-18,230)>.3&&map.height(18,230)>.3,'die Lava fließt links und rechts vorbei');
}
{
  // The rate of an eruption: it rises, holds and dies away; half a million m3 and more in all.
  const C=eruptionCourse;
  assert.equal(effusionRate(0),0);assert.equal(effusionRate(C.end+1),0);
  assert.equal(effusionRate((C.rise+C.hold)/2),C.peak);
  let total=0,side=0;for(let t=0;t<C.end;t+=.1){total+=effusionRate(t)*.1;side+=fissureRate(t)*.1}
  assert.ok(total>450000&&total<800000,`gefördert ${Math.round(total)} m³`);
  assert.ok(side>175000&&side<210000&&fissureRate(fissure.opens-1)===0,`die Spalte von La Grieta fördert ${Math.round(side)} m³`);
}
{
  // The fountain stands 120 to 240 m over the vent (60 % of the 200 to 400 m it had: it stood
  // too tall over the cone): the glowing clots over the vent, half of them below some 120 m,
  // nine in ten below some 220 m.
  const pool=makeEruptionPool({surface:()=>0}),hs=[];
  for(let k=0;k<1200;k++){
    pool.step(1/30,{vent:[0,0,100],radius:70,fountain:1,plume:0,wind:[3,1],fumes:[],night:false});
    if(k>600&&k%15===0){
      const {records,world}=pool.pack([0,-200,20]);
      for(let i=0;i<world;i++){const r=records.subarray(16*i,16*i+16);if(Math.hypot(r[0],r[1])<30&&r[12]>1.01)hs.push(r[2]-100)}
    }
  }
  hs.sort((a,b)=>a-b);
  const median=hs[hs.length>>1],high=hs[Math.floor(.9*hs.length)];
  assert.ok(median>80&&median<150&&high>160&&high<270,`die Fontäne: Hälfte unter ${median.toFixed(0)} m, neun Zehntel unter ${high.toFixed(0)} m`);
}
{
  // The pool of the eruption is fixed: it never holds more than its slots.
  const pool=makeEruptionPool({surface:()=>0});
  for(let k=0;k<600;k++)pool.step(1/30,{vent:[0,0,100],radius:70,fountain:1,plume:1,wind:[3,1],fumes:[[10,10,0,1]],night:true});
  const packed=pool.pack([0,-600,20]);
  assert.ok(packed.world+packed.sky<=eruptionPoolLimit&&pool.alive>500,'der Pool ist fest und voll');
  assert.ok(packed.sky>0,'aus der Ferne kommt die Säule mit dem Himmel');
  pool.clear();assert.equal(pool.alive,0);
  // The column climbs to kilometres and nothing of its ash hovers low; bombs are small and
  // most come down within 300 m; where they land they are told (eruption.js lights fuel there).
  const cone={x:0,y:0,rim:75,rimZ:130,flank:.625};
  const e={vent:[0,0,100],radius:75,cone,fountain:1,plume:1,top:3000,wind:[3,1],fumes:[],steam:[],blasts:[],night:false};
  for(let k=0;k<200*15;k++)pool.step(1/15,e);
  const out=pool.pack([2000,0,300]);
  let top=0;
  for(let k=0;k<out.world+out.sky;k++){const o=16*k,sky=out.records[o+7]===2;top=Math.max(top,sky?out.records[o+2]+300:out.records[o+2])}
  assert.ok(top>2000,`die Aschesäule steigt auf ${Math.round(top)} m`);
  const fell=pool.takeLandings();
  assert.ok(fell.length>20,'Bomben schlagen auf');
  const far=fell.filter(([x,y])=>Math.hypot(x,y)>300).length;
  assert.ok(fell.every(b=>b[2]<=1.2001)&&fell.filter(b=>b[2]<.6).length>.8*fell.length,'die Bomben sind meist kleiner als 60 cm');
  assert.ok(far<.15*fell.length,`die meisten Bomben landen innerhalb von 300 m (${far} von ${fell.length} weiter)`);
  pool.clear();
  // The fissure erupts in a curtain of fire, 10 to 40 m high, with black jets as it opens;
  // steam where lava meets water climbs some hundred metres and is gone, it does not lie flat.
  const mouths=[[1000,0,50],[1010,8,50],[1020,16,50]];
  const quiet={...e,fountain:0,plume:0,fissures:[{mouths,strength:1,jets:true}],steam:[[1000,-350,20,1]]};
  let curtain=0,jet=0,steamTop=0,upright=0;
  for(let k=0;k<20*15;k++){
    pool.step(1/15,quiet);
    if(k%15)continue;
    const o2=pool.pack([1000,-400,60]);
    for(let r=0;r<o2.world;r++){
      const o=16*r,x=o2.records[o],y=o2.records[o+1],z=o2.records[o+2];
      if(Math.hypot(x-1010,y-8)<40){if(z>60&&z<100)curtain++;if(z>110)jet++}
      // (A glowing jet over a mouth: a splat 2 to 4 m wide, drawn out upright.)
      if(Math.hypot(x-1010,y-8)<20&&o2.records[o+12]>1.01&&o2.records[o+6]>1.2*o2.records[o+4]&&o2.records[o+4]>=1&&o2.records[o+4]<=2.4)upright++;
      if(y<-150&&Math.hypot(x-1000,y+350)<300)steamTop=Math.max(steamTop,z-20);
    }
  }
  assert.ok(curtain>50,`über der Spalte steht ein Vorhang aus Feuer (${curtain})`);
  assert.ok(jet>5,`die Spalte stößt beim Aufreißen schwarze Strahlen aus (${jet})`);
  assert.ok(upright>=20*3*3,`über jedem Schlot steht ein glühender, senkrechter Strahl (${upright})`);
  assert.ok(steamTop>100&&steamTop<600,`der Dampf steigt auf ${Math.round(steamTop)} m und vergeht`);
  pool.clear();
  // The eruption does not end like a switch: the column lifts off and drifts away over some
  // minutes, and the vent sends up weakening pulses of ash for a minute and a half or more.
  for(let k=0;k<150*15;k++)pool.step(1/15,e);
  const ashAt=(o2,from)=>{let n=0,low=0;for(let r=0;r<o2.world+o2.sky;r++){const o=16*r,sky=o2.records[o+7]===2,z=sky?o2.records[o+2]+from:o2.records[o+2];if(o2.records[o+12]<.6&&o2.records[o+12]>.04&&o2.records[o+3]>.02){n++;if(z<400)low++}}return [n,low]};
  let pulses=0;
  for(let k=0;k<180*15;k++){
    pool.step(1/15,{...e,fountain:0,plume:0,quiet:{gas:(1-k/15/600)**1.5,glow:0,after:k/15}});
    if(k===60*15)assert.ok(ashAt(pool.pack([0,-2000,100]),100)[1]>5,'eine Minute nach dem Ende stößt der Schlot noch Asche aus');
    if(k===150*15){
      const [n]=ashAt(pool.pack([0,-2000,100]),100);
      assert.ok(n>100,`zweieinhalb Minuten nach dem Ende treibt die abgehobene Säule noch ab (${n})`);
    }
  }
  pool.clear();
  // After the eruption the vent degasses: one pale plume of gas some hundreds of metres high,
  // narrow over the vent and wide up high; puffs of grey-brown ash; when it has stopped,
  // nothing of it is left after some minutes.
  const after={...e,fountain:0,plume:0,quiet:{gas:1,glow:0,after:300}};
  let gasTop=0,dark=0,narrow=1e9,wide=0,lean=0,leanN=0;
  for(let k=0;k<200*15;k++){
    pool.step(1/15,after);
    if(k%75)continue;
    const o2=pool.pack([0,-600,100]);
    for(let r=0;r<o2.world+o2.sky;r++){
      const o=16*r,sky=o2.records[o+7]===2,z=sky?o2.records[o+2]+100:o2.records[o+2];
      if(o2.records[o+12]>.7){
        gasTop=Math.max(gasTop,z-100);
        if(z-100<30)narrow=Math.min(narrow,o2.records[o+4]);
        if(z-100>330&&z-100<450)wide=Math.max(wide,o2.records[o+4]);
        // (Bent over downwind: at 150 to 200 m its billows lie far out from over the vent.)
        if(z-100>150&&z-100<200){lean+=Math.hypot(o2.records[o],o2.records[o+1]-(sky?600:0))/(z-100);leanN++}
      }else if(o2.records[o+12]>.27&&o2.records[o+12]<.46&&z>120)dark++;
    }
  }
  assert.ok(gasTop>300&&gasTop<1200,`nach dem Ausbruch steigt Gas ${Math.round(gasTop)} m über den Krater`);
  assert.ok(narrow>=10&&narrow<=22&&wide>=40&&wide<=90,`die Gasfahne ist über dem Schlot schmal und oben breit (${narrow.toFixed(0)} / ${wide.toFixed(0)} m)`);
  // (tan 30° to tan 60°: the mean billow of that height lies 0.6 to 1.7 times as far out as it is high.)
  assert.ok(leanN>0&&lean/leanN>.55&&lean/leanN<1.8,`die Gasfahne biegt im Wind ab (${(lean/Math.max(1,leanN)).toFixed(2)})`);
  assert.ok(dark>0,'der Krater stößt danach graubraune Aschewolken aus');
  for(let k=0;k<400*5;k++)pool.step(1/5,{...e,fountain:0,plume:0,quiet:null});
  assert.equal(pool.alive,0,'einige Minuten nach dem Entgasen ist nichts mehr davon übrig');
  pool.clear();
}

// ---- The cone in the world ----
const route=makeCourse();
{
  const rim=Math.max(...Array.from({length:36},(_,k)=>route.surface(S.x+S.rim*Math.cos(k/36*2*Math.PI),S.y+S.rim*Math.sin(k/36*2*Math.PI))));
  const floor=route.surface(S.x,S.y),foot=route.surface(S.x+S.foot*1.05,S.y);
  assert.ok(rim>foot+140,`der Kegel ragt ${Math.round(rim-foot)} m über seinen Fuß`);
  assert.ok(floor<rim-20,'oben liegt ein Krater');
  const [bx,by]=vents.breach;
  assert.ok(route.surface(bx,by)<rim-20,'die Bresche öffnet den Krater nach Südsüdwest');
  // From the breach the ground falls all the way to the road below (old lobes on the fan
  // rise no more than two metres out of the hollows between them).
  let low=route.surface(bx,by),rising=0;const top=low;
  for(let k=1;k<=80;k++){
    const t=k/80,x=bx+t*(-1026-bx),y=by+t*(-214-by),z=route.surface(x,y);
    rising=Math.max(rising,z-low);low=Math.min(low,z);
  }
  assert.ok(rising<=2&&low<top-100,`unter der Bresche fällt das Gelände bis zur Straße (Gegenanstieg ${rising.toFixed(1)} m)`);
  assert.ok(route.nearest(S.x,S.y).d>400,'keine Straße führt über den Kegel');
  // A young cone at the angle of repose of scoria (at most 34 degrees under the rim) on an
  // older edifice that flattens to its foot.
  const fall=(r0,r1)=>Math.atan((route.surface(S.x,S.y+r0)-route.surface(S.x,S.y+r1))/(r1-r0))*180/Math.PI;
  assert.ok(fall(95,200)<34&&fall(95,200)>28,`der junge Kegel ist ${fall(95,200).toFixed(0)}° steil`);
  assert.ok(fall(300,380)<22,`der alte Sockel flacht zum Fuß hin ab (${fall(300,380).toFixed(0)}°)`);
  // The lower cone is forest up to a ragged edge below the bare young cone; no ring.
  assert.ok(woods(S.x+330,S.y)>.8&&woods(S.x-300,S.y+100)>.8,'der untere Kegel ist bewaldet');
  assert.ok(volcanoBare(S.x+120,S.y)>.9&&volcanoWoods(S.x+120,S.y)===0,'der obere Kegel ist kahl');
  const edge=[];
  for(let k=0;k<72;k++){const a=k/72*2*Math.PI;let r=150;while(r<400&&volcanoBare(S.x+r*Math.cos(a),S.y+r*Math.sin(a))>.5)r+=2;edge.push(r)}
  assert.ok(Math.max(...edge)-Math.min(...edge)>50,`die Waldgrenze ist unregelmäßig (${Math.min(...edge)} bis ${Math.max(...edge)} m)`);
  assert.ok(!volcanoNear(0,0)&&Math.hypot(S.x,S.y)>800,'weit weg vom Start');
  assert.equal(typeof coneHeight,'function');
}
console.log('Vulkan: Kegel und Fließen ok');

// ---- An eruption in the world: it reaches the road, burns, brings the visitor centre down ----
makeLandscape(route);
route.impacts=makeImpactMap(route);
const fire=route.fire=makeWorldFire(route);
fire.air.update(0,{weather:'day',supercell:false,seconds:0,snowCover:0,sunElevation:45,night:false,eye:[0,0,0]});
const centre=route.visitorCentre.parts;
assert.ok(centre.length>=3&&centre.every(b=>Math.hypot((b[0]+b[2])/2+975,(b[1]+b[3])/2+145)<40&&route.rainShelters.includes(b)),'das Besucherzentrum am Fuß des Vulkans steht im Weg der Lava');
let eruption=route.lava=makeEruption(route,{fire});
assert.equal(eruption.buildings.length>=3,true,'die Gebäude im Bereich der Lava halten sie auf');
assert.equal(eruption.start(),true);
eruption.advance(200);
assert.ok(eruption.map.flowing>500,'die Lava fließt');
{
  // The car does not drive into molten lava, and one the lava reaches is brought out of it.
  let spot=null;
  for(let k=0;k<eruption.map.cells&&!spot;k+=7)if(eruption.map.h[k]>.5&&eruption.map.heat[k]>.5){const [x,y]=eruption.map.centre(k);if(eruption.molten(x,y))spot=[x,y]}
  assert.ok(spot,'es gibt flüssige Lava');
  const car={};
  resetVehicle(car,route,{x:spot[0],y:spot[1],angle:0});
  for(let k=0;k<120*2;k++)stepVehicle(car,{},route,1/120);
  assert.match(car.recovered||'',/lava/i,'das Auto in der Lava wird zur Straße gebracht');
  assert.ok(route.nearest(car.x,car.y).d<1&&!eruption.molten(car.x,car.y),'es steht auf einer Straße ohne Lava');
}
eruption.advance(1700);
assert.equal(eruption.erupting,false,'der Ausbruch ist vorbei');
assert.equal(eruption.map.flowing,0,'die Ströme sind zum Stehen gekommen');
assert.ok(eruption.longest>300,`die Lava ist ${Math.round(eruption.longest)} m weit geflossen`);
let roadCovered=0;
for(const road of route.roads)for(const [x,y] of road.points)if(eruption.height(x,y)>.5){
  if(!roadCovered){
    const car={};
    resetVehicle(car,route,{x,y,angle:0});
    stepVehicle(car,{},route,1/120);
    assert.equal(car.surface,'Basalt');
    assert.equal(car.dirt,1,'no asphalt grip on buried roads');
  }
  roadCovered++;
}
assert.ok(roadCovered>5,`die Lava begräbt die Straße (${roadCovered} Punkte)`);
assert.ok(eruption.buildings.filter(b=>b.down).length>=3,'das Besucherzentrum ist eingestürzt');
for(const b of centre)assert.ok(route.impacts.collapsed((b[0]+b[2])/2,(b[1]+b[3])/2)&&route.impacts.clears((b[0]+b[2])/2,(b[1]+b[3])/2),'das Gebäude ist eingestürzt, seine Mauern halten nichts mehr auf');
assert.ok(fire.burntCells+fire.burning>20,'die Lava hat die Vegetation entzündet');
assert.ok(eruption.molten((vents.breach[0]-1026)/2,(vents.breach[1]-214)/2)===false,'alles ist erkaltet');
{
  // Outside the crater all of the lava lies on ground below the breach (a flow some metres
  // deep may wash a little up the sides of its channel).
  let higher=0;
  for(let c=0;c<eruption.map.cells;c++)if(eruption.map.rock[c]>.3){
    const [x,y]=eruption.map.centre(c);
    if(Math.hypot(x-S.x,y-S.y)>S.rim+20&&route.surface(x,y)>S.top+2)higher++;
  }
  assert.equal(higher,0,'keine Lava liegt außerhalb des Kraters höher als der Kraterrand');
  // The cone never sets off the separate fissure or pours lava in the birch swamp.
  assert.equal(eruption.front,0);
  let inPond=0;
  for(let c=0;c<eruption.map.cells;c++)if(eruption.map.water[c]>0&&eruption.map.rock[c]>.3)inPond++;
  assert.equal(inPond,0);
}
// The traffic waits before molten lava and crawls over cooled lava (traffic.js reads it).
assert.match(readFileSync('src/traffic.js','utf8'),/lava\.molten\(look\.x,look\.y\)/);
{
  // The cooled field drives like rough rocky ground: no invisible walls, nothing buried stops the car.
  let tries=0,stuck=0,walls=0;
  for(let c=0;c<eruption.map.cells&&tries<12;c+=997){
    if(eruption.map.rock[c]<1.5)continue;
    const [x,y]=eruption.map.centre(c);
    if(Math.hypot(x-S.x,y-S.y)<S.foot-60)continue;
    tries++;
    const car={};
    resetVehicle(car,route,{x,y,angle:tries*.9});
    let moved=0,px=car.x,py=car.y;
    for(let k=0;k<120*4;k++){stepVehicle(car,{gas:true,brake:false,steer:0,hand:false},route,1/120);if(car.lavaWall)walls++;moved+=Math.hypot(car.x-px,car.y-py);px=car.x;py=car.y}
    if(moved<8)stuck++;
  }
  assert.ok(tries>=6,'es gibt erkaltetes Feld zum Befahren');
  assert.equal(walls,0,'auf erkalteter Lava hält keine unsichtbare Wand das Auto');
  assert.ok(stuck<=1,`das Auto fährt über das erkaltete Feld (${stuck} von ${tries} Fahrten steckten fest)`);
}
console.log('Vulkan: Ausbruch, Zerstörung und Auto ok');

// ---- The store: the field and the ruins come back after a reload; the wave heals them ----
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
  try{
    const first=eruption,covered=first.map.covered;
    const memory=rememberTracks(makeTracks(),{impacts:route.impacts,lava:first});
    await memory.ready;
    // The first visit found nothing, so the field that is there is new: it is stored.
    await memory.save();
    const stored=dbs.get('splatdrive-world').stores.get('lava').size;
    assert.ok(stored>1,`das Lavafeld ist gespeichert (${stored} Blöcke)`);
    // The next visit: a new world of the same course finds the field and the ruins again.
    route.impacts=makeImpactMap(route);
    const second=route.lava=makeEruption(route,{fire:null});
    const again=rememberTracks(makeTracks(),{impacts:route.impacts,lava:second});
    await again.ready;
    assert.equal(second.map.covered,covered,'nach dem Neuladen liegt dasselbe Feld da');
    assert.ok(Math.abs(second.height(-1000,-150)-first.height(-1000,-150))<.01);
    assert.ok(second.buildings.filter(b=>b.down).length>=3,'das Besucherzentrum liegt wieder in Trümmern');
    assert.equal(second.count,1,'der Ausbruch ist gezählt');
    assert.ok(second.uniform.ash[2]>.3,`die Ascheschicht unter der Fahne ist gespeichert (${second.uniform.ash[2].toFixed(2)})`);
    // A second eruption adds to the field.
    second.start();second.advance(400);
    assert.ok(second.map.covered>=covered,'ein zweiter Ausbruch legt sich auf das alte Feld');
    second.advance(1500);
    // "Reset Environment": the wave heals it, and the store is emptied at once.
    const wave=makeHealWave([route.impacts,second],route.impacts.reach);
    wave.start(-1000,-200);again.empty();
    assert.equal(second.start(),'healing','während der Welle ruht der Vulkan');
    wave.set(3);
    assert.ok(second.height(-1000,-200)<first.height(-1000,-200)+1e-6,'die Welle lässt das Feld einsinken');
    wave.set(wave.duration+1);
    assert.equal(second.map.covered,0,'nach der Welle ist keine Lava mehr da');
    assert.equal(second.height(-1000,-150),0);
    assert.ok(second.buildings.every(b=>!b.down),'die Gebäude stehen wieder');
    assert.equal(second.uniform.ash[2],0,'und die Asche ist fort');
    await again.save();
    assert.equal(dbs.get('splatdrive-world').stores.get('lava').size,0,'der Speicher ist leer');
    const third=makeEruption(route,{fire:null}),last=rememberTracks(makeTracks(),{impacts:makeImpactMap(route),lava:third});
    await last.ready;
    assert.equal(third.map.covered,0,'und bleibt es nach dem Neuladen');
    eruption=second;
  }finally{
    globalThis.setInterval=timers;delete globalThis.indexedDB;delete globalThis.addEventListener;delete globalThis.document;
  }
}
console.log('Vulkan: Speicher und Heilungswelle ok');

// ---- The shader reads the map only where there is lava; the button ----
{
  const gl=fakeGl(),map=makeLavaMap({x0:-300,y0:-300,n:256},slope()),feed=makeLavaFeed(gl,{map});
  feed.bind();feed.uniforms(gl);
  assert.equal(feed.bytes,map.cells*8+4,'one half-float RGBA map and an empty rift texture');
  assert.equal(gl.calls.filter(c=>c[0]==='texStorage2D').length,2,'flow and rift maps');
  assert.ok(gl.calls.some(c=>c[1]==='lavaActive'&&c[2]===0));
  assert.match(lavaShader,/return lavaActive>\.5&&xy\.x>lavaRect/);
  const guard=sceneEvents.indexOf('lavaNear(at,');
  assert.ok(guard>=0&&sceneEvents.indexOf('lavaRead(at)')>guard);
  assert.match(lavaPlateShader,/vec2 lavaPlates\(vec2 xy\)/);
  assert.match(readFileSync('src/eruption.js','utf8'),/fire\.ignite\(x,y,1\+1\.5\*Math\.min\(1,s\),fire\.air,\.15,fire\.igniters\?\.bomb\)/,'Bomben entzünden, worauf sie fallen, mit ihrer Energie');
  assert.match(readFileSync('src/eruption.js','utf8'),/s<\.2\|\|flight>15/,'nur große, kurz geflogene Bomben zünden');
  assert.doesNotMatch(readFileSync('src/eruption.js','utf8'),/moist:/,'keine eigene Feuchte für Lava und Bomben');
  const html=readFileSync('index.html','utf8'),main=readFileSync('src/main.js','utf8');
  assert.match(html,/<button id="volcano" data-key="KeyK"/,'der Knopf mit der Taste K');
  assert.match(html,/Volcanic eruption<\/dt><dd><kbd>K<\/kbd>/);
  assert.match(main,/el\('volcano'\)\.onclick=erupt/);
  assert.equal((html.match(/data-key="KeyK"/g)??[]).length,1,'die Taste K ist nur einmal vergeben');
  assert.ok(lavaRheology.solidus>0);
}

// ---- The damp floor of the forest: every fire by its energy against the same ground ----
// The floor's moisture is the soil's, whatever lights it (fire-world.js, igniters): the Fire
// button's flame and most bombs do not catch on its dampest patches, lava does; of the bombs
// that land in the forest most spot fires die out, and the lava's long margin runs into it.
{
  const woodsFire=makeWorldFire(route),game={weather:'day',supercell:false,seconds:0,snowCover:0,sunElevation:45,night:false,eye:[0,0,0],wind:[2.5,1]};
  woodsFire.frame(1/60,game);
  let damp=null,dry=null,seed=11;
  const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,spots=[];
  for(let k=0;k<4000&&(spots.length<16||!damp||!dry);k++){
    const a=rnd()*2*Math.PI,r=S.foot-120+rnd()*200,x=S.x+Math.cos(a)*r,y=S.y+Math.sin(a)*r;
    if(!(volcanoWoods(x,y)>.6)||!woodsFire.fuelNear(x,y,1))continue;
    const m=volcanoFloorMoisture(x,y);
    assert.equal(woodsFire.air.moist(x,y),m,'an einem trockenen Tag ist der Waldboden so feucht wie sein Boden');
    if(m>.75&&!damp)damp=[x,y];
    if(m<.5&&!dry)dry=[x,y];
    if(spots.length<16)spots.push([x,y]);
  }
  assert.ok(damp&&dry&&spots.length===16,'der Waldboden ist fleckig feucht');
  const {igniters}=woodsFire;
  assert.ok(igniters.bomb<igniters.flame&&igniters.flame<igniters.lightning&&igniters.lava===Infinity);
  assert.equal(woodsFire.ignite(...damp,1,woodsFire.air,.2),0,'die Flamme zündet den nassesten Boden nicht');
  assert.equal(woodsFire.ignite(...damp,1,woodsFire.air,.2,igniters.bomb),0,'die Bombe auch nicht');
  assert.ok(woodsFire.ignite(...dry,1,woodsFire.air,.2,igniters.bomb)>0,'auf trockenerem Boden zündet die Bombe');
  assert.ok(woodsFire.ignite(...damp,1,woodsFire.air,.2,igniters.lava)>0,'die Lava zündet ihn doch');
  // Bomb spot fires: most stay small or never catch.
  let small=0;
  for(const [x,y] of spots){
    woodsFire.clear();woodsFire.frame(1/60,game);
    woodsFire.ignite(x,y,1.6,woodsFire.air,.15,igniters.bomb);
    woodsFire.advance(900,woodsFire.air);
    if(woodsFire.burntCells*4<400)small++;
  }
  assert.ok(small>spots.length/2,`die meisten Spotfeuer der Bomben erlöschen (${small} von ${spots.length} bleiben unter 400 m²)`);
  // The lava's margin: a line of 160 m lit at once runs on into the forest.
  const [x0,y0]=spots[0],a=Math.atan2(y0-S.y,x0-S.x)+Math.PI/2;
  woodsFire.clear();woodsFire.frame(1/60,game);
  for(let s=-80;s<=80;s+=2)woodsFire.ignite(x0+Math.cos(a)*s,y0+Math.sin(a)*s,2.6,woodsFire.air,.2,igniters.lava);
  const line=woodsFire.burntCells;
  woodsFire.advance(1800,woodsFire.air);
  assert.ok((woodsFire.burntCells-line)*4>5000,`vom Rand der Lava läuft das Feuer in den Wald (${(woodsFire.burntCells-line)*4} m² in 30 Minuten)`);
}
console.log('volcano ok');
