// Wildfire: the fire map and its spread on synthetic fuel maps (fire.js), the world's
// fuels and weather (fire-world.js), the fixed pool (fire-pool.js), the shader text.
import assert from 'node:assert/strict';
import {makeFireMap,calm,fuels,fuelIndex,headRate,windShape,slopeFactor,fireCell,fireBlock,fireCurve,burnOf,burnCode,energies} from '../src/fire.js';
import {M} from '../src/materials.js';
import {makeFirePool,firePoolLimit,poolSlots} from '../src/fire-pool.js';
import {makeFireFeed} from '../src/fire-shader.js';
import {sceneEvents} from '../src/scene-shaders.js';
import {fakeGl} from './fake-gl.mjs';
import {makeWorldFire,igniters} from '../src/fire-world.js';
import {makeHealWave} from '../src/heal.js';
import {makeCourse} from '../src/world.js';
import {inlandWater} from '../src/waters.js';

const box={x0:0,y0:0,nx:400,ny:400};
const grass=()=>fuelIndex.grass;
const air=(extra={})=>({...calm,...extra});
// How far the burnt ground reaches from (x,y) to east, west, north and south.
function extent(map,x,y){
  const e={east:0,west:0,north:0,south:0};
  for(let c=0;c<map.nx*map.ny;c++){
    if(!map.burntAt(c))continue;
    const [px,py]=map.centre(c);
    e.east=Math.max(e.east,px-x);e.west=Math.max(e.west,x-px);e.north=Math.max(e.north,py-y);e.south=Math.max(e.south,y-py);
  }
  return e;
}

// The rules by fuel: grass and crops run fast and burn short, a wood burns slowly and long,
// conifers fiercer than broadleaf, wet bog reluctantly; without fuel nothing.
{
  assert.ok(headRate(fuelIndex.grass,3)>2*headRate(fuelIndex.conifer,3),'Gras läuft schneller als Wald');
  assert.ok(headRate(fuelIndex.crop,3)>=headRate(fuelIndex.grass,3));
  assert.ok(headRate(fuelIndex.conifer,3)>headRate(fuelIndex.broadleaf,3),'Nadelwald heftiger als Laubwald');
  assert.ok(headRate(fuelIndex.wet,3)<headRate(fuelIndex.broadleaf,3),'Moor brennt widerwillig');
  assert.ok(fuels[fuelIndex.conifer].burn>5*fuels[fuelIndex.grass].burn,'Wald brennt lange');
  assert.ok(fuels[fuelIndex.conifer].flame>fuels[fuelIndex.brush].flame&&fuels[fuelIndex.brush].flame>fuels[fuelIndex.grass].flame);
  assert.equal(headRate(0,5),0);
  assert.ok(windShape(4,1)>4*windShape(4,-1),'mit dem Wind viel schneller als gegen ihn');
  assert.ok(slopeFactor(.3)>1.5&&slopeFactor(-.3)<.7,'bergauf schneller, bergab langsamer');
  assert.ok(Math.abs(burnOf(burnCode(60))-60)<4);
  const c=fireCurve(8,20),late=fireCurve(400,20);
  assert.ok(c.flame>.9&&late.flame===0&&late.char===1&&late.ash>.9&&late.ember<.01);
}

// Calm air on the flat: a round burn that grows steadily; deterministic.
{
  const run=()=>{const m=makeFireMap(box,grass);m.ignite(400,400,3,air());m.advance(240,air());return m};
  const a=run(),b=run(),e=extent(a,400,400);
  assert.equal(a.burntCells,b.burntCells,'gleicher Ablauf bei gleichem Anfang');
  assert.ok(e.east>10&&Math.abs(e.east-e.west)<=4&&Math.abs(e.north-e.south)<=4&&Math.abs(e.east-e.north)<=6,'bei Windstille rund');
  assert.ok(a.burning>0);
}

// The wind drives it: far downwind, little upwind, the flanks between.
{
  const m=makeFireMap(box,grass),w=air({wind:()=>[4,0]});
  m.ignite(300,400,3,w);m.advance(180,w);
  const e=extent(m,300,400);
  assert.ok(e.east>60,'die Front läuft mit dem Wind: '+e.east);
  assert.ok(e.east>4*e.west,'gegen den Wind kaum');
  assert.ok(e.north<.5*e.east&&Math.abs(e.north-e.south)<=6,'die Flanken sind schmal und gleich');
  assert.ok(m.drift[0]>0&&Math.abs(m.drift[1])<.3*m.drift[0],'die Laufrichtung wird gemeldet');
}

// Uphill faster than downhill.
{
  const m=makeFireMap(box,grass),w=air({slope:()=>[.3,0]});
  m.ignite(400,400,3,w);m.advance(200,w);
  const e=extent(m,400,400);
  assert.ok(e.east>1.8*e.west,'bergauf schneller: '+e.east+' / '+e.west);
}

// Firebreaks: a road (no fuel, 10 m), a river running diagonally, and a strip the car has
// driven flat while the fire was already burning (refuel asks the fuel again).
{
  const road=(x,y)=>x>=380&&x<390?0:fuelIndex.grass,w=air({wind:()=>[2,0]});
  const m=makeFireMap(box,road);
  m.ignite(300,400,3,w);m.advance(900,w);
  const e=extent(m,300,400);
  assert.ok(e.east>=76&&e.east<80,'die Straße hält das Feuer auf: '+e.east);
  assert.ok(e.north>60,'davor brennt es breit ab');
  const river=(x,y)=>Math.abs(x-y-60)<9?0:fuelIndex.brush;
  const r=makeFireMap(box,river);
  r.ignite(400,400,3,w);r.advance(1500,w);
  let across=0;
  for(let c=0;c<r.nx*r.ny;c++)if(r.burntAt(c)){const [x,y]=r.centre(c);if(x-y-60>9)across++}
  assert.equal(across,0,'kein Feuer jenseits des Flusses');
  assert.ok(r.burntCells>2000);
  const flat=new Set(),strip=(x,y,c)=>flat.has(c)?0:fuelIndex.grass;
  const t=makeFireMap(box,strip);
  t.ignite(300,400,3,w);t.advance(40,w);
  // The car drives north at x = 360..366, well ahead of the front.
  for(let y=0;y<800;y+=1)for(let x=360;x<366;x+=1){flat.add(t.at(x,y));t.refuel(x,y,1)}
  t.advance(900,w);
  assert.ok(extent(t,300,400).east<61,'der gefahrene Streifen hält das Feuer auf');
  // Burnt ground does not burn again.
  const before=m.burntCells;
  assert.equal(m.ignite(320,400,3,w),0);assert.equal(m.burntCells,before);
}

// A strong wind carries embers over a break that stops the fire in a light wind.
{
  const road=(x,y)=>x>=380&&x<390?0:fuelIndex.conifer,w=air({wind:()=>[9,0]});
  const m=makeFireMap(box,road);
  m.ignite(300,400,6,w);m.advance(900,w);
  assert.ok(m.embers>0,'Funkenflug bei starkem Wind');
  assert.ok(extent(m,300,400).east>95,'Funken tragen das Feuer über die Straße');
}

// Every ignition brings an energy: the moisture it still overcomes. A cell catches where it is
// drier; ground under snow counts as soaked. One rule for every source, no weather of its own.
{
  const at=m=>air({moist:()=>m}),lit=(m,energy,snow=0)=>makeFireMap(box,grass).ignite(300,400,1,{...at(m),snow},.2,energy)>0;
  assert.ok(lit(.69,energies.flame)&&!lit(.72,energies.flame),'eine Flamme zündet bis 0,7 Feuchte');
  assert.ok(lit(.44,energies.ember)&&!lit(.46,energies.ember),'ein Funke nur unter 0,45');
  assert.ok(lit(1,igniters.lightning)&&lit(0,igniters.lightning,1),'der Blitz zündet auch nass und im Schnee');
  assert.ok(lit(1,igniters.lava)&&lit(1,igniters.lava,1),'die Lava zündet, was sie bedeckt');
  assert.ok(!lit(0,energies.flame,1),'im Schnee zündet keine Flamme');
  assert.ok(lit(.55,igniters.bomb)&&!lit(.65,igniters.bomb),'eine Bombe zündet, wo der Boden nicht zu feucht ist');
  // What it catches burns by its own moisture: a fire lit by lightning in the rain does not run.
  const m=makeFireMap(box,grass);
  m.ignite(300,400,1,at(1),.2,igniters.lightning);m.advance(120,at(1));
  assert.ok(m.burntCells<=4,'was der Blitz im Regen entzündet, läuft nicht');
}

// Rain: wet fuel slows the fire, soaked fuel stops it, and it cannot be lit; snow blocks it.
{
  const dry=air({wind:()=>[3,0]}),damp=air({wind:()=>[3,0],moist:()=>.5}),rain=air({wind:()=>[3,0],moist:()=>1});
  const a=makeFireMap(box,grass),b=makeFireMap(box,grass);
  a.ignite(300,400,3,dry);a.advance(120,dry);
  b.ignite(300,400,3,dry);b.advance(30,dry);b.advance(90,damp);
  assert.ok(b.burntCells<.6*a.burntCells,'feuchter Boden bremst');
  const before=a.burntCells;
  a.advance(120,rain);
  assert.equal(a.burning,0,'der Regen löscht');
  assert.ok(a.burntCells<=before+8,'im Regen breitet es sich nicht mehr aus');
  a.advance(600,dry);
  assert.ok(a.burntCells<=before+8,'und flammt danach nicht wieder auf');
  assert.equal(a.ignite(100,100,3,rain),0,'nasses Gras lässt sich nicht anzünden');
  assert.equal(a.ignite(100,100,3,air({snow:1})),0,'unter Schnee brennt nichts');
  const local=air({snow:1,snowAt:x=>x>200?1:0});
  assert.equal(a.ignite(300,100,3,local),0);
  assert.ok(a.ignite(100,100,3,local)>0);
  const night=makeFireMap(box,grass),cool=air({wind:()=>[3,0],dry:.6});
  night.ignite(300,400,3,cool);night.advance(120,cool);
  assert.ok(night.burntCells<.8*a.burntCells,'ein trockener Nachmittag brennt am besten');
}

// The budget: however big the fire, a step handles at most `budget` cells; the rest wait
// their turn and nothing is lost; the map's memory never grows.
{
  const big={x0:0,y0:0,nx:1200,ny:1200},w=air({wind:()=>[5,2]});
  const m=makeFireMap(big,()=>fuelIndex.brush);
  const bytes=[m.bytesGPU,m.bytesCPU];
  assert.equal(m.bytesGPU,1200*1200*4,'vier Bytes je Zelle');
  for(let y=100;y<2300;y+=12)m.ignite(200,y,5,w);
  m.advance(120,w);
  assert.ok(m.burning>10000,'ein riesiges Feuer: '+m.burning+' Zellen brennen');
  let most=0,total=0,grown=m.burntCells;
  for(let k=0;k<600;k++){const h=m.step(1/60,w,20);most=Math.max(most,h);total+=h}
  assert.ok(most<=20,'nie mehr als das Budget je Bild: '+most);
  assert.ok(total>.9*600*20,'das Budget wird ausgeschöpft: '+total);
  assert.ok(m.burntCells>grown,'das Feuer läuft weiter, in Scheiben');
  assert.deepEqual([m.bytesGPU,m.bytesCPU],bytes,'der Speicher der Karte ist fest');
  // A small budget only makes a big fire slower, never wrong: nothing burns twice, all ends.
  const s=makeFireMap(box,grass);
  s.ignite(400,400,3,calm);
  for(let k=0;k<200000&&(s.burning||s.waiting);k++)s.step(.25,calm,40);
  assert.equal(s.burning,0);assert.equal(s.burntCells,box.nx*box.ny,'alles Gras ist am Ende abgebrannt');
}

// The world remembers: changed blocks are stored and brought back; a fire that was
// burning burns on from where it stood.
{
  const w=air({wind:()=>[3,1]});
  const a=makeFireMap(box,grass);
  a.ignite(300,300,3,w);a.advance(150,w);
  const blocks=a.takeChanges();
  assert.ok(blocks.length>0&&blocks.every(b=>b.data instanceof Uint32Array&&b.data.length===fireBlock*fireBlock));
  assert.equal(a.takeChanges().length,0,'nur Geändertes wird gespeichert');
  const b=makeFireMap(box,grass);
  b.clock=a.clock;
  for(const r of JSON.parse(JSON.stringify(blocks.map(r=>({...r,data:[...r.data]}))))) b.restore({...r,data:Uint32Array.from(r.data)});
  b.resume(a.clock);
  assert.equal(b.burntCells,a.burntCells,'der Brand ist wieder da');
  assert.ok(b.burning>0,'was brannte, brennt weiter');
  for(const [x,y] of [[300,300],[330,310],[352,318]])assert.equal(b.stateAt(x,y).burnt>0,a.stateAt(x,y).burnt>0);
  a.advance(120,w);b.advance(120,w);
  assert.ok(b.burntCells>.85*a.burntCells&&b.burntCells<1.15*a.burntCells,'und breitet sich aus wie zuvor: '+b.burntCells+' / '+a.burntCells);
  // A cold burn comes back as it was and stays out.
  const cold=makeFireMap(box,grass),rain=air({moist:()=>1});
  cold.ignite(300,300,3,w);cold.advance(60,w);cold.advance(3000,rain);
  const c2=makeFireMap(box,grass);
  for(const r of cold.takeChanges())c2.restore(r);
  c2.resume(cold.clock);
  assert.equal(c2.burntCells,cold.burntCells);assert.equal(c2.burning,0);
  assert.ok(c2.stateAt(300,300).burnt>.99&&c2.stateAt(300,300).flame===0);
}

// "Reset Environment": the wave puts the fire out at once, the burn fades as it passes,
// and at the end nothing is left; what is lit during the wave stays.
{
  const w=air({wind:()=>[3,1]});
  const m=makeFireMap(box,grass);
  const wave=makeHealWave([m],()=>1200);
  m.ignite(300,300,3,w);m.advance(150,w);
  const burnt=m.burntCells;
  wave.start(300,300);
  assert.equal(m.burning,0,'die Welle löscht das Feuer');
  assert.equal(m.burntCells,burnt,'der Brand bleibt, bis die Welle ihn erreicht');
  m.advance(60,w);
  assert.equal(m.burntCells,burnt,'ein gelöschtes Feuer läuft nicht weiter');
  // A new fire during the wave.
  m.ignite(700,700,3,w);m.advance(20,w);
  const fresh=m.burntCells-burnt;
  assert.ok(fresh>0);
  assert.ok(m.takeChanges().every(b=>b.gone||b.bi>=5),'gespeichert wird während der Welle nur das Neue');
  wave.finish();
  assert.equal(m.burntCells,fresh,'nach der Welle ist der alte Brand fort, der neue bleibt');
  assert.equal(m.stateAt(300,300).burnt,0);
  assert.ok(m.stateAt(700,700).burnt>0);
  assert.ok(m.fuelAt(m.at(300,300))>0,'und es kann dort wieder brennen');
  assert.ok(m.ignite(300,300,3,w)>0);
}

// The pool: a fixed number of splats, none without fire, never more than its limit.
{
  const m=makeFireMap(box,()=>fuelIndex.conifer),w=air({wind:()=>[5,1]});
  const pool=makeFirePool(m);
  assert.equal(pool.slots,poolSlots.flame+poolSlots.spark+poolSlots.smoke+poolSlots.plume+poolSlots.glow);
  assert.ok(pool.slots+poolSlots.plume+poolSlots.glow<=firePoolLimit);
  pool.settle(5,[400,400,2],{wind:[5,1]});
  assert.equal(pool.alive,0,'ohne Feuer kein einziger Splat');
  m.ignite(400,400,8,w);m.advance(200,w);
  for(let k=0;k<50;k++)m.light(.1);
  const records=pool.pack([380,380,2]).records;
  pool.settle(40,[380,380,2],{wind:[5,1]});
  const packed=pool.pack([380,380,2]);
  const layered=pool.pack([380,380,2],true);
  assert.ok(layered.sky>0&&layered.world<packed.world,'Rauch vor Gelände und Wald zusammen einblenden');
  assert.ok(layered.world+layered.sky<=firePoolLimit);
  for(let i=0;i<layered.world+layered.sky;i++)
    assert.equal(layered.records[16*i+15],i<layered.world?M.flameVeil:M.smokeVeil,'Flammen und Rauch haben eigene Materialien');
  assert.ok(packed.world>800,'Flammen, Funken und Rauch am Feuer: '+packed.world);
  assert.ok(packed.world+packed.sky<=firePoolLimit);
  assert.equal(packed.records,records,'immer derselbe Puffer');
  // Far from the fire the columns are handed to the sky.
  const far=pool.pack([400,-2600,2]);
  assert.ok(far.sky>0&&far.sky<=poolSlots.plume+poolSlots.glow&&far.world<=packed.world,'aus der Ferne stehen die Rauchsäulen am Himmel');
  for(let i=0;i<(packed.world+packed.sky)*16;i++)assert.ok(Number.isFinite(packed.records[i]));
  // Nothing is built per call: the list of the columns and its entries are the same ones each time.
  const p1=m.plumes(12),first=p1[0],p2=m.plumes(12);
  assert.ok(p1.length>0&&p1.length<=12);
  assert.equal(p1,p2);assert.equal(p2[0],first);
  assert.equal(m.centre(5),m.centre(900),'ein Feld für alle Zellmitten');
  // The far columns climb some hundred metres above their fire.
  pool.settle(200,[400,-2600,2],{wind:[5,1]},.5);
  const tall=pool.pack([400,-2600,2]);
  let top=0;
  for(let k=tall.world;k<tall.world+tall.sky;k++)top=Math.max(top,tall.records[16*k+2]+2);
  assert.ok(top>250,'die Rauchsäule steigt hoch: '+top.toFixed(0)+' m');
}

// The real world: what burns where, the Fire button, lightning, craters, the status line.
{
  const route=makeCourse(),fire=makeWorldFire(route);
  const game={weather:'day',seconds:12,sunElevation:50,eye:[226,-54,8]};
  const cells=fire.nx*fire.ny;
  assert.equal(fire.bytesGPU,cells*4);
  assert.ok(fire.bytesGPU<16*2**20,'unter 16 MiB auf der Grafikkarte');
  const fuelAt=(x,y)=>fuels[fire.fuelAt(fire.at(x,y))]?.name??'none';
  assert.equal(fuelAt(226,-54),'crop','das Weizenfeld');
  assert.equal(fuelAt(-100,1650),'grass','die Savanne');
  assert.equal(fuelAt(250,690),'conifer','der Kiefernwald');
  assert.equal(fuelAt(536,185),'broadleaf','der Herbstwald');
  const road=route.at(1200);
  assert.equal(fuelAt(road.x,road.y),'none','Asphalt brennt nicht');
  assert.equal(fuelAt(road.x+3*road.nx,road.y+3*road.ny),'none');
  assert.equal(fuelAt(900,-1300),'none','das Meer brennt nicht');
  // The button: 40 m ahead of the car; from the road it finds the nearest fuel.
  fire.frame(1/60,game);
  const lit=fire.lightAhead({x:road.x,y:road.y,angle:Math.atan2(-road.ny,road.nx)});
  assert.ok(lit&&lit.cells>0&&lit.name,'der Knopf zündet: '+JSON.stringify(lit));
  assert.ok(Math.hypot(lit.x-road.x,lit.y-road.y)<110);
  for(let k=0;k<1800;k++)fire.frame(1/60,game);
  assert.ok(fire.burning>0&&fire.burntCells>lit.cells,'das Feuer breitet sich im Spiel aus');
  assert.ok(fire.glowAt(lit.x,lit.y,0)>.05,'die grobe Karte trägt das Licht des Feuers');
  assert.ok(fire.glowAt(lit.x,lit.y,1)>0,'und den Anteil des verbrannten Bodens');
  assert.match(fire.status(),/^Fire (spreading [NESW]+|burning) · /,'die Statuszeile: '+fire.status());
  assert.ok(fire.pool.alive>0);
  // Snow: the button says so.
  fire.frame(1/60,{...game,weather:'snow',snowCover:1});
  assert.equal(fire.lightAhead({x:-100,y:1650,angle:0}),'snow');
  // A thunderstorm soaks everything.
  fire.frame(1/60,{...game,weather:'storm'});
  assert.equal(fire.lightAhead({x:-100,y:1650,angle:0}),'wet');
  // (A tree that caught just before the rain burns down for its two and a half minutes.)
  for(let k=0;k<6000;k++)fire.frame(1/30,{...game,weather:'storm'});
  assert.equal(fire.burning,0,'das Gewitter löscht');
  // Bare places: nothing to burn.
  fire.frame(1/60,game);
  assert.equal(fire.lightAhead({x:900,y:-1300,angle:0}),'none');
  // A meteor's rim and a lightning strike light dry vegetation.
  fire.clear();fire.frame(1/60,game);
  // After the storm the ground stays wet for a while and resists; then it has dried.
  // The same published film is sampled by the renderer and the fuel.
  let film=.8;
  route.hydrology={cycle:{},wetnessAt:x=>x<0?film:0,dampAt:()=>0,rainAt:()=>0,snowAt:()=>0};
  assert.equal(fire.air.moist(-100,1650),film);
  assert.ok(fire.air.moist(100,1650)<film);
  assert.equal(fire.lightAhead({x:-100,y:1650,angle:0}),'wet','nach dem Regen ist der Boden noch nass');
  film=0;
  assert.ok(fire.air.moist(-100,1650)<.1);
  route.hydrology=null;
  assert.ok(fire.blast(-100,1650,8)>0,'der Kraterrand zündet');
  assert.ok(fire.strike(100,1700)>0,'ein Blitz zündet');
  // Ash dust: on burnt ground the wheels throw grey.
  fire.advance(600,fire.air);
  const tint=fire.ashTint(-100,1650,[.6,.5,.3]);
  assert.ok(Math.abs(tint[0]-tint[2])<.08&&tint[0]<.6,'graue Asche statt Sand: '+tint);
  assert.deepEqual(fire.ashTint(-900,-300,[.6,.5,.3]),[.6,.5,.3]);
  assert.equal(fire.charAt(-100,1650),1);assert.equal(fire.charAt(-900,-300),0);
  // Wind and slope are handed out in one array each (nothing is built per burning cell).
  assert.equal(fire.air.wind(0,0),fire.air.wind(500,500));
  assert.equal(fire.air.slope(0,0),fire.air.slope(500,500));
  const here=[...fire.air.slope(250,690)];
  assert.deepEqual([...fire.air.slope(250,690)],here);
}

// A single cell map supplies both the terrain and the scene. The
// particle pool supplies the flames and smoke independently.
{
  const gl=fakeGl(),map=makeFireMap(box,grass),feed=makeFireFeed(gl,map);
  feed.bind();
  assert.equal(feed.bytes,box.nx*box.ny*4);
  assert.equal(gl.calls.filter(c=>c[0]==='texStorage2D').length,1);
  map.ignite(401,401,3.2,air());
  feed.bind();feed.uniforms(gl);
  assert.ok(gl.calls.some(c=>c[0]==='texSubImage2D'));
  assert.ok(gl.calls.some(c=>c[1]==='fireNow'&&c[3]===1));
  assert.equal(fireCell,2);
  assert.match(sceneEvents,/fireRead\(at,since,burn,severity,renewed\)/);
  assert.match(sceneEvents,/fireRecovery\(since,severity,p,s\)/);
}

// Round 2: a fire starts in one place and grows; water, wet banks and bare islands; the flames
// are licks that rise, the far smoke is painted in the order of its light; the key.
{
  // The button's fire: the middle cell at once, the cells round it seconds later.
  const m=makeFireMap(box,grass),w=air();
  const lit=m.ignite(401,401,3.2,w,1.5);
  assert.ok(lit>=5,'die Zellen um die Mitte fangen mit: '+lit);
  m.advance(2.5,w);
  assert.ok(m.stateAt(401,401).flame>0,'die Mitte brennt nach zwei Sekunden');
  assert.ok(m.stateAt(403.5,403.5).age<0,'die Zellen daneben noch nicht');
  m.advance(6,w);
  assert.ok(m.stateAt(403.5,403.5).age>0,'ein paar Sekunden später schon');

  // Rivers and lakes: water and the wet bank carry no fire, the reeds beyond burn poorly.
  const route=makeCourse(),fire=makeWorldFire(route);
  const fuelAt=(x,y)=>fuels[fire.fuelAt(fire.at(x,y))]?.name??'none';
  let wet=0,water=0,reeds=0,bank=0;
  for(let y=-2000;y<=2000&&water<400;y+=7)for(let x=-2000;x<=2000;x+=7){
    if(!inlandWater(x,y))continue;
    water++;
    assert.equal(fuelAt(x,y),'none','Wasser brennt nicht ('+x+','+y+')');
    for(const [dx,dy] of [[2,0],[-2,0],[0,2],[0,-2]])if(!inlandWater(x+dx,y+dy)){bank++;assert.equal(fuelAt(x+dx,y+dy),'none','das nasse Ufer brennt nicht')}
    for(const [dx,dy] of [[7,0],[-7,0],[0,7],[0,-7]])if(!inlandWater(x+dx,y+dy)&&!inlandWater(x+dx/2,y+dy/2)){
      const f=fuelAt(x+dx,y+dy);
      if(f!=='none'){reeds++;if(f==='wet')wet++}
    }
  }
  assert.ok(water>50&&bank>0,'Flüsse und Seen gefunden: '+water);
  assert.ok(reeds>0&&wet===reeds,'am Ufer steht nur schwer brennbares Schilf: '+wet+'/'+reeds);
  // Bare islands in the savanna: some cells of the grassland carry nothing.
  let bare=0,all=0;
  for(let y=1500;y<1800;y+=2)for(let x=-250;x<50;x+=2){all++;if(fuelAt(x,y)==='none')bare++}
  assert.ok(bare>all*.01&&bare<all*.2,'kahle Inseln im Grasland: '+bare+'/'+all);

  // The far smoke: with the sun behind the viewer the lit lobes are painted last.
  const wood=makeFireMap(box,()=>fuelIndex.conifer),wind=air({wind:()=>[5,1]});
  const pool=makeFirePool(wood);
  pool.sun([0,-.7,.7]);
  wood.ignite(400,400,8,wind);wood.advance(300,wind);
  for(let k=0;k<50;k++)wood.light(.1);
  const eye=[400,-2600,2];
  pool.settle(240,eye,{wind:[5,1]},.5);
  const far=pool.pack(eye);
  assert.ok(far.sky>60,'Rauchsäule am Himmel: '+far.sky);
  const mean=(a,b)=>{let sum=0;for(let k=a;k<b;k++)sum+=far.records[16*k+12];return sum/(b-a)};
  assert.ok(mean(far.world+far.sky-20,far.world+far.sky)>mean(far.world,far.world+20)+.05,'die besonnten Ballen liegen obenauf');
  for(let k=far.world;k<far.world+far.sky;k++)assert.equal(far.records[16*k+15],M.smokeVeil,'jeder Rauchballen ist als Schleier markiert');

  // The key: B (F flies the aeroplane).
  const {readFileSync}=await import('node:fs');
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8'),main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  assert.doesNotMatch(html,/<button id="fire"/);
  assert.ok(main.includes("e.code==='KeyB')lightFire()"));
  assert.match(html,/Wildfire<\/dt><dd><kbd>B<\/kbd>/);
  assert.doesNotMatch(main,/KeyF'[^\n]*lightFire/);
}
console.log('fire ok');
