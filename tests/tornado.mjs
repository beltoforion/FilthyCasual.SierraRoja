// The supercell with its tornado (supercell.js): where it stands, that a road
// reaches it, its wind, its zone and destination, the ground it scours and how
// many splats it costs.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,elevation} from '../src/world.js';
import {makeSupercell,makeHorizon,tornadoSite,tornadoWind,windReach,windPush,gloomAt,stormFlash,boltCount,scarGround,tornadoAxis,parts} from '../src/supercell.js';
import {zones,zoneAt} from '../src/zones.js';
import {makeLocations} from '../src/locations.js';
import {inTown} from '../src/regions.js';
import {inValley} from '../src/yosemite.js';
import {makeTracks,trackCell,trackTile} from '../src/tracks.js';
import {stepVehicle,resetVehicle} from '../src/physics.js';

const route=makeCourse();makeLandscape(route);
const {x:tx,y:ty}=tornadoSite;

// The storm exists and its splats stay within a budget.
const cell=makeSupercell(route.surface);
console.log(`Superzelle: ${cell.count} Splats in ${cell.segments.length} Abschnitten`,JSON.stringify(cell.pieces));
assert.ok(cell.count>8000,'die Superzelle besteht aus Splats');
assert.ok(cell.count<=25000,'die Superzelle bleibt unter 25.000 Splats');
assert.equal(cell.records.length,16*cell.count);
assert.ok(cell.records.every(Number.isFinite),'alle Werte sind endlich');
for(const name of ['anvil','tower','mesocyclone','base','wallCloud','rain','funnel','funnelFine','debrisCloud','debris'])
  assert.ok(cell.pieces[name]>0,`Teil ${name} fehlt`);
assert.equal(cell.segments.reduce((n,s)=>n+s.count,0),cell.count,'die Abschnitte decken alle Splats');
// Fine detail is drawn only near the storm; from afar only the coarse parts count.
const coarse=cell.segments.filter(s=>s.reach===Infinity).reduce((n,s)=>n+s.count,0);
assert.ok(coarse<12000,`aus der Ferne höchstens 12.000 Splats (${coarse})`);
assert.ok(cell.segments.find(s=>s.name==='funnelFine').reach<=2000,'der feine Trichter nur in der Nähe');
for(const s of cell.segments)assert.ok(s.radius>0&&s.radius<6000,`Abschnitt ${s.name} hat eine Hüllkugel`);

// Coarse stand-ins and fine detail overlap, so the funnel and its dust never vanish on the way.
for(const [coarse,fine] of [['funnel','funnelFine'],['dust','debrisCloud']]){
  const c=cell.segments.find(s=>s.name===coarse),f=cell.segments.find(s=>s.name===fine);
  assert.ok(c.beyond>0&&c.beyond<f.reach,`${coarse} übernimmt, bevor ${fine} verschwindet`);
}
// From afar the land in between hides the foot of the storm only where it rises above the sightline.
{
  const horizon=makeHorizon(route.surface);
  assert.equal(horizon([tx+300,ty-500,10]).span[2],0,'in der Nähe kein Horizonttest');
  const eye=[-444,-564,route.surface(-444,-564)+2.5],far=horizon(eye);
  assert.equal(far.span[2],1,'aus der Ferne mit Horizonttest');
  assert.ok(far.values.every(v=>Number.isFinite(v)&&v<.05),'der Horizont liegt flach');
  const foot=(route.surface(tx,ty)+60-eye[2])/Math.hypot(tx-eye[0],ty-eye[1]);
  // The ridge in the tornado's bearing, read as the shader reads it.
  const bearing=Math.atan2(ty-eye[1],tx-eye[0]),da=Math.atan2(Math.sin(bearing-far.span[0]),Math.cos(bearing-far.span[0]));
  const i=Math.min(15,Math.max(0,(da/far.span[1]*.5+.5)*15)),k=Math.min(14,Math.floor(i));
  const ridge=far.values[k]+(far.values[k+1]-far.values[k])*(i-k);
  assert.ok(foot>ridge,'von der Hauptstraße 2,5 km entfernt ist der Trichter bis 60 m über dem Boden zu sehen');
}

// Open, flat savanna, far from the towns, the shrine, the castle and Yosemite.
assert.equal(route.wilds.place(tx,ty)?.key,'savanna','der Tornado steht in der Sabana Dorada');
assert.ok(!inTown(tx,ty)&&!inValley(tx,ty));
assert.ok(Math.hypot(tx-420,ty)>1500,'weit weg von Puerto Sol');
assert.ok(Math.hypot(tx-262,ty-975)>800,'weit weg vom Schrein');
assert.ok(Math.hypot(tx+2418,ty-52)>2000,'weit weg von der Burg');
let low=Infinity,high=-Infinity;
for(let a=0;a<16;a++)for(const r of [20,50,100]){const e=elevation(tx+r*Math.cos(a*Math.PI/8),ty+r*Math.sin(a*Math.PI/8));low=Math.min(low,e);high=Math.max(high,e)}
assert.ok(high-low<8,`ebener Boden um den Fuß (${(high-low).toFixed(1)} m)`);

// A road leads there: the tornado touches down 300 to 600 m off the nearest road.
function roadDistance(x,y){
  let best=Infinity;
  for(const r of route.roads)for(let i=0;i+1<r.points.length;i++){
    const [ax,ay]=r.points[i],[bx,by]=r.points[i+1],dx=bx-ax,dy=by-ay;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));
    best=Math.min(best,Math.hypot(x-ax-t*dx,y-ay-t*dy));
  }
  return best;
}
const road={d:roadDistance(tx,ty)};
assert.ok(road.d>300&&road.d<600,`nächste Straße ${road.d.toFixed(0)} m entfernt`);

// Zone and destination.
const zone=zones.find(z=>z.key==='tornado');
assert.ok(zone,'die Zone des Sturms gibt es');
assert.equal(zoneAt(tx,ty,route.wilds),zone,'am Fuß des Tornados zeigt das HUD die Zone');
assert.notEqual(zoneAt(420,0,route.wilds),zone);
const {locations,photoLocations}=makeLocations(route);
const goal=locations.find(l=>l.name===zone.name);
assert.ok(goal,'die Weltkarte hat ein Reiseziel am Sturm');
assert.ok(roadDistance(goal.x,goal.y)<3,'das Reiseziel liegt auf der Straße');
const away=Math.hypot(tx-goal.x,ty-goal.y);
assert.ok(away>300&&away<600,`vom Reiseziel ${away.toFixed(0)} m bis zum Tornado`);
assert.ok(Math.abs(Math.atan2(tx-goal.x,ty-goal.y)-goal.angle)<.01,'das Auto blickt zum Tornado');
assert.ok(photoLocations.has('#tornado'),'Fotoplatz #tornado');
assert.ok(zone.test(goal.x,goal.y),'das Reiseziel liegt in der Zone');

// The dark: full under the storm, gone in the town and far away.
assert.ok(gloomAt(tx,ty)>.99,'unter der Zelle ist es dunkel');
assert.ok(gloomAt(420,0)<.05,'in Puerto Sol ist normales Wetter');
assert.ok(gloomAt(tx+6000,ty)<1e-6);

// The wind: nothing far away, bounded near the core, turning anticlockwise.
for(const [x,y] of [[tx+windReach+.01,ty],[tx,ty-200],[420,0],[tx+5000,ty+5000]])
  assert.deepEqual(tornadoWind(x,y),[0,0],'weit weg weht kein Wind');
let strongest=0;
for(let dx=-70;dx<=70;dx+=.5)for(let dy=-70;dy<=70;dy+=.5)strongest=Math.max(strongest,Math.hypot(...tornadoWind(tx+dx,ty+dy)));
assert.ok(strongest>3&&strongest<=windPush+1e-9,`stärkster Schub ${strongest.toFixed(2)} m/s²`);
const [ax,ay]=tornadoWind(tx+12,ty);
assert.ok(ay>0&&ax<0,'der Wind dreht gegen den Uhrzeigersinn und zieht nach innen');

// The supercell is off unless switched on (the Supercell button): then its wind does not blow.
// The same drive past the core ends elsewhere with the wind than without it.
{
  const drive=on=>{
    route.supercell=on;
    const car={headlights:false};
    resetVehicle(car,route,{x:tx+8,y:ty-90,angle:0});
    let windy=0;
    for(let i=0;i<120*6;i++){
      stepVehicle(car,{gas:true,brake:false,hand:false,steer:0},route,1/120);
      if(on&&Math.hypot(...tornadoWind(car.x,car.y))>0)windy++;
    }
    return {x:car.x,y:car.y,windy};
  };
  const calm=drive(false),windy=drive(true);
  assert.ok(windy.windy>0&&Math.hypot(calm.x-windy.x,calm.y-windy.y)>1,
    `ohne Superzelle kein Wind (${Math.hypot(calm.x-windy.x,calm.y-windy.y).toFixed(1)} m Unterschied)`);
}
assert.ok(locations.find(l=>l.name===zone.name).supercell&&photoLocations.get('#tornado').supercell&&photoLocations.get('#tornado-noche').supercell,
  'Reiseziel und Fotoplätze schalten die Superzelle ein');
route.supercell=true;
// A car driven past the core is thrown off its line but keeps going and stays on its wheels.
for(const side of [8,-8,20]){
  const car={headlights:false};
  resetVehicle(car,route,{x:tx+side,y:ty-90,angle:0});
  let pushed=0,maxSide=0;
  for(let i=0;i<120*11;i++){
    stepVehicle(car,{gas:true,brake:false,hand:false,steer:0},route,1/120);
    maxSide=Math.max(maxSide,Math.abs(car.x-tx-side));
    if(Math.hypot(car.x-tx,car.y-ty)<windReach)pushed++;
  }
  const speed=Math.hypot(car.vx,car.vy);
  assert.ok(pushed>0,'das Auto fuhr durch den Wind');
  assert.ok(Math.hypot(car.x-tx,car.y-ty)>windReach&&car.y>ty,`das Auto kommt durch (${side} m neben dem Fuß)`);
  assert.ok(maxSide>2&&maxSide<160,`seitlich versetzt um ${maxSide.toFixed(1)} m`);
  assert.ok(speed>10&&Number.isFinite(car.z),`und fährt weiter (${speed.toFixed(1)} m/s)`);
}
// Lightning: flashes come and go; the ground strokes use the bolts that exist.
let flashes=0,strokes=0;
for(let t=0;t<120;t+=.02){const f=stormFlash(t);if(f.pulse>.5)flashes++;if(f.bolt>=0){assert.ok(f.bolt<boltCount);if(f.pulse>.5)strokes++}}
assert.ok(flashes>20&&strokes>0,'es blitzt, auch bis zum Boden');
// The funnel's foot wanders only a few metres; its top stays under the wall cloud.
for(let t=0;t<600;t+=7){const foot=tornadoAxis(0,t);assert.ok(Math.hypot(foot[0]-tx,foot[1]-ty)<10)}
assert.equal(parts.funnel,5);

// The scoured ground lies in the track map; laying it again adds nothing.
{
  const tracks=makeTracks();
  const cells=scarGround(tracks);
  assert.ok(cells>40000,'der Boden um den Fuß ist gezeichnet');
  assert.equal(scarGround(tracks),0,'ein zweites Mal ändert nichts');
  const ix=Math.floor(tx/trackCell),iy=Math.floor(ty/trackCell);
  const tile=tracks.tileAt(Math.floor(ix/trackTile),Math.floor(iy/trackTile));
  assert.equal(tile.bend[(iy-Math.floor(iy/trackTile)*trackTile)*trackTile+ix-Math.floor(ix/trackTile)*trackTile],255,'am Fuß liegt alles flach');
  const stored=tracks.takeChanges();
  assert.ok(stored.length>0&&stored.every(t=>!t.gone),'die Welt merkt sich den Boden');
}
console.log(`tornado ok: Fuß ${tx}/${ty}, Straße ${road.d.toFixed(0)} m, Reiseziel ${away.toFixed(0)} m, Schub höchstens ${strongest.toFixed(1)} m/s², ${cell.count} Splats (fern ${coarse})`);
