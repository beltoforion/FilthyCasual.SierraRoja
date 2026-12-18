import assert from 'node:assert/strict';
import {quayLights} from '../src/night-scenery.js';
import {seaScenery} from '../src/scene-shaders.js';
import {makeCourse,makeLandscape,makeGround,elevation} from '../src/world.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';
import {M} from '../src/materials.js';
import {shoreline,coastRoad} from '../src/regions.js';
import {zoneAt} from '../src/zones.js';
import {makeCoverTile,coverLevels} from '../src/ground-cover.js';
import {makeLocations} from '../src/locations.js';
import {quayLevel,moleLevel,mole,molePath,facePath,pierPath,lighthouseAt,pierHead,moleHeight,jetties,slip,deckAt,partAt,basinInside,
  harbourShelter,harbourBoats,harbourBuoys,harbourFloats,harbourCode,harbourKinds,quayPoint,basinRim,mouth,harbourShader,harbourBasinShader,harbourLamps,lampShape,hutLamp,wallLamps,
  harbourBuildings,quayPlan,hauledBoat,harbourStores,harbourPlumes,harbourHazards,harbourArmour} from '../src/harbour.js';
import {waterFragmentShader} from '../src/water-surface.js';
import {stoneEdge} from '../src/castle.js';

// Puerto del Faro: a mole from the shore out into the sea with the lighthouse
// on its head, a quay, a pier, jetties and boats. The stone carries a car; a car
// that leaves it for the water is put back on it.
const route=makeCourse(),land=makeLandscape(route),harbour=route.harbour;
const drive={gas:true,brake:false,steer:0,hand:false},idle={gas:false,brake:false,steer:0,hand:false};

// ---- The plan ----
assert.ok(molePath.len>120&&molePath.len<220,`die Mole ist ${molePath.len.toFixed(0)} m lang`);
const offshore=lighthouseAt.x-shoreline(lighthouseAt.y);
assert.ok(offshore>50,`der Leuchtturm steht ${offshore.toFixed(0)} m vor dem Strand im Meer`);
assert.ok(elevation(lighthouseAt.x+mole.head+12,lighthouseAt.y)< -1,'vor dem Molenkopf ist tiefes Wasser');
{
  // The mole bends: its first leg runs out from the shore, its last along it.
  const a=molePath.at(5),b=molePath.at(molePath.len-5),turn=Math.acos(a.tx*b.tx+a.ty*b.ty)*180/Math.PI;
  assert.ok(turn>40&&turn<110,`die Mole knickt um ${turn.toFixed(0)}°`);
  const gap=Math.hypot(basinRim.find(p=>Math.hypot(p[0]-lighthouseAt.x,p[1]-lighthouseAt.y)<mole.head+.1&&p[1]>lighthouseAt.y+5)[0]-pierHead.x,0);
  assert.ok(gap>8,'die Einfahrt ist offen');
  const width=2*Math.hypot(mouth[0]-pierHead.x,mouth[1]-pierHead.y)-2*4.6;
  assert.ok(width>10&&width<40,`die Einfahrt ist schmal (${width.toFixed(0)} m)`);
}
assert.ok(harbourBoats.length>=20&&harbourBoats.length<=24,'zwanzig bis vierundzwanzig Boote');
assert.ok(new Set(harbourBoats.map(b=>b.hull)).size>=5,'in vielen Farben');
assert.ok(harbourBoats.some(b=>b.kind==='sail')&&harbourBoats.some(b=>b.kind==='fisher')&&harbourBoats.some(b=>b.kind==='row'),'Fischerboote, Segelboote, Ruderboote');
{
  // One larger boat lies at the mole; the others in clusters: at the quay, at the jetties, at buoys.
  const big=harbourBoats.filter(b=>b.len>=10);
  assert.ok(big.length===1&&big[0].len<=12.5&&molePath.locate(big[0].x,big[0].y).d<8,'ein großes Boot an der Mole');
  assert.ok(harbourBoats.filter(b=>!b.tie).length>=5,'Boote an Bojen');
  // No two hulls lie in one another (circles along each hull's length).
  const discs=b=>[-.35,0,.35].map(u=>[b.x+Math.cos(b.heading)*u*b.len,b.y+Math.sin(b.heading)*u*b.len,b.beam/2]);
  for(let i=0;i<harbourBoats.length;i++)for(let j=i+1;j<harbourBoats.length;j++)for(const p of discs(harbourBoats[i]))for(const q of discs(harbourBoats[j]))
    assert.ok(Math.hypot(p[0]-q[0],p[1]-q[1])>(p[2]+q[2])*.8,`Boot ${i} und Boot ${j} liegen ineinander`);
}
for(const b of harbourBoats){
  assert.equal(deckAt(b.x,b.y),null,'kein Boot steht auf dem Kai');
  assert.ok(basinInside(b.x,b.y)>-1,'alle Boote liegen im Becken');
  assert.ok(elevation(b.x,b.y)< -1.5,'und haben Wasser unter dem Kiel');
}
assert.ok(harbourBuoys.length>=4);
assert.ok(harbourBasinShader.includes(`harbourRim[${basinRim.length}]`));

// ---- Calm water behind the mole, the swell outside ----
assert.ok(harbourShelter(730,30)>.9,'im Becken ist das Wasser ruhig');
assert.equal(harbourShelter(lighthouseAt.x+25,lighthouseAt.y-30),0,'draußen läuft die Dünung');
assert.ok(harbourShelter(...mouth)<.3,'in der Einfahrt läuft sie ein Stück herein');
assert.equal(harbourShelter(690,-200),0);
assert.equal(basinInside(0,0),-99);

// ---- The lane: on the maps, from the coast road to the lighthouse ----
const lane=route.roads.find(r=>r.lane?.name==='Muelle del Faro');
assert.ok(lane&&lane.lane.kind==='paved'&&lane.lane.deck,'der Weg über die Mole gehört zum Straßennetz');
{
  const start=lane.at(0),end=lane.at(lane.length);
  assert.ok(Math.abs(start.x-coastRoad(start.y))<.6,'er zweigt von der Küstenstraße ab');
  const reach=Math.hypot(end.x-lighthouseAt.x,end.y-lighthouseAt.y);
  assert.ok(reach>6&&reach<16,'und endet auf dem Wendeplatz vor dem Leuchtturm');
  for(let s=1;s<lane.length;s+=1){
    const a=lane.at(s-1),b=lane.at(s+1);
    assert.ok(Math.abs(route.surface(b.x,b.y)-route.surface(a.x,a.y))/2<.12,'Steigung des Molenwegs bei '+s.toFixed(0)+' m');
    if(s>30)assert.ok(route.surface(a.x,a.y)>=quayLevel-.01,'der Weg liegt auf dem Stein bei '+s.toFixed(0)+' m');
  }
  // It is no road on the ground: the ground cover and the grades do not know it.
  const mid=lane.at(lane.length*.6);
  assert.ok(route.nearest(mid.x,mid.y).road!==lane);
}
// The turning space round the lighthouse is wider than the car's turning circle.
assert.ok(mole.head-mole.parapet-2.98>6);

// ---- Solid stone: decks, and the ground under them untouched ----
assert.equal(deckAt(lighthouseAt.x+5,lighthouseAt.y+4),moleLevel);
assert.equal(route.surface(lighthouseAt.x-6,lighthouseAt.y),moleLevel);
for(const j of jetties){
  const p=quayPoint(j.s);
  assert.equal(route.surface(p.x+p.nx*(j.len-1),p.y+p.ny*(j.len-1)),quayLevel,'die Stege tragen');
  assert.equal(deckAt(p.x+p.nx*(j.len+1),p.y+p.ny*(j.len+1)),null);
}
{
  const p=quayPoint(slip.s);
  assert.ok(route.surface(p.x-p.nx*5,p.y-p.ny*5)<quayLevel-.5&&route.surface(p.x-p.nx*5,p.y-p.ny*5)>.4,'die Slipanlage fällt zum Wasser ab');
  assert.ok(route.surface(p.x+p.nx*4,p.y+p.ny*4)<0,'und läuft unter Wasser weiter');
}
// The decks are in route.surface, not in the ground the cover is drawn on.
assert.ok(route.ground(lighthouseAt.x-6,lighthouseAt.y)< -1.5&&route.ground(lighthouseAt.x-6,lighthouseAt.y)===elevation(lighthouseAt.x-6,lighthouseAt.y));
// A car stands on the mole and on the head; the open sea's rule (back to the beach) leaves it alone.
for(const [x,y,z] of [[lighthouseAt.x-6,lighthouseAt.y,moleLevel],[molePath.at(110).x,molePath.at(110).y,moleLevel],[quayPoint(40,8).x,quayPoint(40,8).y,quayLevel]]){
  const car={};resetVehicle(car,route,{x,y,angle:0});
  for(let i=0;i<120*2;i++)stepVehicle(car,idle,route,1/120);
  assert.ok(!car.recovered,'das Auto bleibt stehen, wo es steht');
  assert.ok(Math.abs(car.z-z)<.12&&Math.hypot(car.x-x,car.y-y)<.5,`es steht auf dem Stein (${car.z.toFixed(2)} m)`);
  assert.equal(car.surface,'Pflaster');assert.equal(car.dirt,0);
}

// ---- No holes: under every deck there is ground, and every deck is closed ----
{
  // The ground cover's cells round the harbour are all there, sea and beach as before.
  const level=0,step=coverLevels[level].step,span=8*step;
  for(const [x,y] of [[lighthouseAt.x,lighthouseAt.y],[quayPoint(60,8).x,quayPoint(60,8).y],[molePath.at(60).x,molePath.at(60).y]]){
    const tile=makeCoverTile(Math.floor(x/span),Math.floor(y/span),level,route);
    for(let k=0;k<64;k++){
      const cx=tile[16*k],cy=tile[16*k+1],cz=tile[16*k+2];
      assert.ok(Number.isFinite(cz)&&Math.abs(cz-elevation(cx,cy))<.6,'der Boden unter dem Hafen ist der alte');
    }
  }
  // The coarse lattice is as opaque as anywhere on the coast.
  const coarse=makeGround(720,20,route);
  let thin=0,n=0;
  for(let i=0;i<coarse.count;i++){const k=15*i;if(Math.hypot(coarse.data[k]-720,coarse.data[k+1]-20)<140){n++;if(coarse.data[k+10]<.9)thin++}}
  assert.ok(n>300&&thin===0,'das grobe Bodengitter hat kein Loch');
  // Beds of stone (layer 8) under all the setts, timber under the planks; the concrete of the
  // apron is one slab in the ground's own stage (paved: it owns its depth, and shadows fall on
  // it per pixel).
  const cell=.5,beds=new Set(),key=(x,y)=>Math.floor(x/cell)+','+Math.floor(y/cell);
  const d=land.data;
  let stones=0,beacons=[],lamps=0,afloat=new Set(),mirrors=0,surf=0,swash=0,seals=0,soft=0,streaks=0,slab=0,plumes=0,litPanes=0,underlays=0;
  const plumeSites=harbourPlumes.map(()=>0);
  // The renderer's frame of a splat (tilt in render.js): a quaternion from the gradient
  // and the angle; its first axis and its third.
  const G=300,tiltOf=(gx,gy,angle)=>{
    const len=Math.hypot(gx,gy,1),w=Math.sqrt((1+1/len)*.5),qx=gy/(len*2*w),qy=-gx/(len*2*w),c=Math.cos(angle/2),sn=Math.sin(angle/2);
    const q=[w*c,qx*c+qy*sn,qy*c-qx*sn,w*sn],u=q.slice(1);
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const turn=v=>{const t=cross(u,v),tt=cross(u,t);return v.map((c,i)=>c+2*q[0]*t[i]+2*tt[i])};
    return {x:turn([1,0,0]),z:turn([0,0,1])};
  };
  for(let i=0;i<land.count;i++){
    const k=15*i,x=d[k],y=d[k+1],m=Math.floor(d[k+14]);
    if(m===M.beaconLamp&&d[k+3]>.5&&d[k+3]<.7)beacons.push([x,y,d[k+2]]);
    if(x<636||x>800||y< -70||y>130)continue;
    if(d[k+11]===8&&(m===M.masonryBed||m===M.plain)&&d[k+5]<.06&&d[k+12]===0&&d[k+13]===0)beds.add(key(x,y));
    if(d[k+11]===4&&m===M.asphalt&&d[k+5]<.06&&d[k+10]>.95&&partAt(x,y)==='apron'){
      beds.add(key(x,y));slab++;
      // It ends under the row of kerb stones between the setts and the concrete, and lies a
      // little below the paving: flat stones at the paving's own height show on it.
      assert.ok(-facePath.locate(x,y).off>quayPlan.strip-.2,'die Betonplatte liegt hinter dem Pflasterstreifen');
      assert.ok(d[k+2]<Math.max(quayLevel,elevation(x,y)+.04)-.02,'die Betonplatte liegt knapp unter der Pflasterhöhe');
    }
    if(m===M.masonryStone){
      stones++;
      if(d[k+14]-m>.98)seals++;else if(d[k+14]-m>.965)underlays++;
      // A hard stone is a thin plate: its frame is finite and its plane well defined.
      assert.ok(d[k+3]<.03&&Math.abs(d[k+12])<=G+1&&Math.abs(d[k+13])<=G+1,'ein Stein ist eine dünne Platte');
    }
    // Soft, round Gaussians near the ground are what the quay must not be made of.
    if(d[k+11]>=8&&(m===M.plain||m===M.masonryBed)&&d[k+10]>.9&&Math.min(d[k+3],d[k+4],d[k+5])>.25&&deckAt(x,y)!=null&&d[k+2]<deckAt(x,y)+1.2&&d[k+2]>deckAt(x,y)+.05)soft++;
    if(m===M.harbour){
      const code=(d[k+14]-m)*512,kind=Math.floor(code/64+1e-3),payload=code-64*kind;
      // (A plank that carries others and a lit window pane are marked by 32 on the boat's number.)
      if(kind===harbourKinds.afloat||kind===harbourKinds.plank||kind===harbourKinds.lampAfloat||kind===harbourKinds.flash||kind===harbourKinds.disc){
        afloat.add(Math.floor(payload+.01)%32);
        if(kind===harbourKinds.lampAfloat&&payload>=31.5)litPanes++;
      }
      else if(kind===harbourKinds.mirror){mirrors++;if(payload>=15.5)streaks++}
      else if(kind===harbourKinds.lamp)lamps++;
      else{surf++;if(payload>=48){plumes++;plumeSites[Math.floor(payload-48)]++}}
      if(kind===harbourKinds.surf||kind===harbourKinds.lamp)assert.ok(d[k+2]>-.6,'nichts Festes liegt tief unter Wasser');
    }
    if(m===M.surfFoam||m===M.seaFoam||m===M.seaWater||m===M.inlandWater)swash++;
    // Nothing solid of the harbour is built below the waterline (the sea would not hide it).
    if(d[k+11]>=8&&m!==M.harbour&&basinInside(x,y)>1&&deckAt(x,y)==null)assert.ok(d[k+2]>-.3,`unter Wasser gebaut bei ${x.toFixed(1)}/${y.toFixed(1)}/${d[k+2].toFixed(2)}`);
  }
  let open=0,checked=0;const where=[];
  for(let x=640;x<784;x+=.5)for(let y=-58;y<116;y+=.5){
    const part=partAt(x,y);
    if(!part||deckAt(x,y)< -.15)continue;
    checked++;
    let found=false;
    for(let i=-1;i<=1&&!found;i++)for(let j=-1;j<=1&&!found;j++)found=beds.has(key(x+i*cell,y+j*cell));
    if(!found){open++;where.push(`${x}/${y} ${part}`)}
  }
  assert.ok(checked>15000&&open===0,`${open} von ${checked} Stellen des Hafens haben kein geschlossenes Bett (${where.slice(0,4).join(', ')})`);
  assert.ok(stones>70000,`Pflaster, Mauern, Schüttung und Boote aus harten Steinen und Brettern (${stones})`);
  assert.ok(seals>4000,'hinter den Fugen liegt das Dunkel, das nur aus der Nähe zu sehen ist');
  assert.ok(slab>8000,`die Betonplatte des Kais liegt in der Bodenstufe (${slab})`);
  // (The buildings are boxes, tests/harbour-houses.mjs: what lies on them has depth of its own.)
  assert.ok(underlays>1200,`Rümpfe und Schildgründe tragen, was auf ihnen liegt (${underlays})`);
  // A thunderstorm's plumes stand at a few places only, each with its own rhythm (two or
  // three at a time), the strongest at the outer bend and at the head.
  assert.ok(harbourPlumes.length>=8&&harbourPlumes.length<=16,'wenige Stellen für Gischtfahnen');
  assert.ok(plumeSites.every(n=>n>=60&&n<=140),`jede Stelle hat ihre Fahne (${plumeSites})`);
  assert.equal(plumes,plumeSites.reduce((a,b)=>a+b,0));
  {
    let most=0,sum=0,steps=0;
    for(let t=0;t<600;t+=.25){
      const up=harbourPlumes.filter(q=>((t+q.phase)%q.period)<1.5+q.strength).length;
      most=Math.max(most,up);sum+=up;steps++;
    }
    assert.ok(sum/steps>1.5&&sum/steps<3.5,`im Mittel stehen zwei bis drei Fahnen (${(sum/steps).toFixed(2)})`);
    assert.ok(new Set(harbourPlumes.map(q=>q.period.toFixed(2))).size>=6,'jede Fahne hat ihren eigenen Takt');
    const strong=harbourPlumes.filter(q=>q.strength>=.85);
    assert.ok(strong.length>=3&&strong.every(q=>q.on==='head'||(q.s+9>80&&q.s+9<155)),'die größten am äußeren Knick und am Kopf');
  }
  assert.ok(litPanes>=8,`warme Fensterscheiben an den Booten (${litPanes})`);
  assert.ok(soft<400,`${soft} weiche Kissen auf dem Pflaster`);
  assert.ok(streaks>=5*harbourLamps.length,'jede Laterne zieht einen Lichtstreifen über das Becken');
  {
    // plate() lays a hard plate by its normal and its long direction: the renderer's tilt gives them back.
    const X=[.36,-.48,.8],Z=[.096,.872,.48];
    const zc=Math.max(Z[2],1/G),gx=-Z[0]/zc,gy=-Z[1]/zc,gl=Math.hypot(gx,gy),len=Math.hypot(gl,1),cos=1/len,sin=gl/len,ax=gy/gl,ay=-gx/gl,kv=ax*X[0]+ay*X[1];
    const angle=Math.atan2(X[1]*cos+ax*X[2]*sin+ay*kv*(1-cos),X[0]*cos-ay*X[2]*sin+ax*kv*(1-cos));
    const f=tiltOf(gx,gy,angle);
    assert.ok(Math.abs(f.z[0]-Z[0])+Math.abs(f.z[1]-Z[1])+Math.abs(f.z[2]-Z[2])<1e-6,'die lange Richtung einer Platte');
    assert.ok(Math.abs(f.x[0]-X[0])+Math.abs(f.x[1]-X[1])+Math.abs(f.x[2]-X[2])<1e-6,'die Flächennormale einer Platte');
    assert.ok(stoneEdge>.3&&stoneEdge<.6);
  }
  assert.equal(afloat.size,harbourFloats.length,'jedes Boot und jede Boje ist gebaut');
  assert.ok(mirrors>300&&surf>2000&&lamps>40,`Spiegelbilder (${mirrors}), Brandung an der Schüttung (${surf}) und Lampen (${lamps})`);
  assert.equal(swash,0,'kein separates Wasser oder Schaumraster in der Landschaft');

  // ---- The lighthouse moved ----
  assert.equal(beacons.length,1,'ein Leuchtfeuer');
  assert.ok(Math.hypot(beacons[0][0]-lighthouseAt.x,beacons[0][1]-lighthouseAt.y)<.01&&Math.abs(beacons[0][2]-moleLevel-20.67)<.01,'auf dem Molenkopf');
}
function blockedAt(x,y){
  for(const list of route.obstacles.values())for(const o of list)if(Math.hypot(o.x-x,o.y-y)<o.r)return true;
  return false;
}
{
  const old=[shoreline(-29)-12,-29];
  assert.ok(!route.rainShelters.some(b=>old[0]>b[0]&&old[0]<b[2]&&old[1]>b[1]&&old[1]<b[3]),'am alten Platz steht kein Gebäude mehr');
  assert.ok(route.rainShelters.some(b=>lighthouseAt.x>b[0]&&lighthouseAt.x<b[2]&&lighthouseAt.y>b[1]&&lighthouseAt.y<b[3]&&b[4]>moleLevel+20),'der Leuchtturm ist ein Gebäude auf dem Molenkopf');
  // The hut, the five stores and the fish hall stand on the apron and are buildings too; so is the keeper's store.
  assert.equal(harbourBuildings.length,7);
  for(const b of harbourBuildings){
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]])assert.equal(partAt(b.x+b.tx*u*b.halfAlong-b.nx*v*b.halfDeep,b.y+b.ty*u*b.halfAlong-b.ny*v*b.halfDeep),'apron',b.name+' steht auf dem Kai');
    assert.ok(route.rainShelters.some(s=>b.x>s[0]&&b.x<s[2]&&b.y>s[1]&&b.y<s[3]&&s[4]>quayLevel+3),b.name+' ist ein Gebäude');
  }
  assert.ok(route.rainShelters.filter(s=>Math.hypot((s[0]+s[2])/2-lighthouseAt.x,(s[1]+s[3])/2-lighthouseAt.y)<8).length>=2,'der Schuppen des Leuchtturmwärters am Turm');
  // The lane along the quay is free: nothing stands in it, from the way in to the slipway.
  // (it passes behind the slipway, which is cut into the quay)
  for(let s=6;s<facePath.len-8;s+=.5)for(let b=quayPlan.lane[0]+.9;b<=quayPlan.lane[1]-.9;b+=.8){
    const p=quayPoint(s,Math.abs(s-slip.s)<slip.half+3.5?slip.back+1.2+(b-quayPlan.lane[0]-.9)*.5:b);
    assert.ok(!blockedAt(p.x,p.y),`die Fahrgasse ist frei bei ${s.toFixed(1)}/${b.toFixed(1)}`);
  }
  // What stands about is within the working strip or at the back, in clusters.
  let strip=0,back=0;
  for(const list of route.obstacles.values())for(const o of list){
    if(partAt(o.x,o.y)!=='apron')continue;
    const f=facePath.locate(o.x,o.y);
    if(f.end)continue;
    if(-f.off<quayPlan.lane[0])strip++;else if(-f.off>quayPlan.lane[1])back++;
  }
  assert.ok(strip>80&&back>120,`Gerät am Wasser (${strip}) und Bauten hinten (${back})`);
  assert.equal(partAt(quayPoint(hauledBoat.s,hauledBoat.back).x,quayPoint(hauledBoat.s,hauledBoat.back).y),'apron','ein Boot steht aufgebockt an der Slipanlage');
  const blocked=blockedAt;
  assert.ok(blocked(lighthouseAt.x,lighthouseAt.y)&&!blocked(...old),'der Turm ist ein Hindernis auf der Mole, der alte Platz ist frei');
  // The old place is paved quay now, level and closed.
  assert.equal(partAt(...old),'apron');
  assert.ok(Math.abs(route.surface(...old)-quayLevel)<.01);
  // No tree, plant or loose thing of the old beach is left on the quay.
  assert.ok(!land.forest.trees.some(t=>partAt(t.x,t.y)&&t.z<deckAt(t.x,t.y)-.2),'kein Strandgewächs steckt im Kai');
  const palms=land.forest.trees.filter(t=>partAt(t.x,t.y)==='apron');
  assert.ok(palms.length>=4&&palms.every(t=>Math.abs(t.z-quayLevel)<.6),'Palmen stehen auf dem Kai');
}

// ---- Into the water: the car floats up as the boat (boat-physics.js) ----
// Until the boat came, a car in the basin was fetched back onto the stone; now it floats up
// where the water is deep enough, and no boat ever stands on stone or timber.
const intoWater=(car,input,seconds)=>{
  let message=null,lowest=Infinity,onStone=0;
  for(let i=0;i<120*seconds;i++){
    stepVehicle(car,typeof input==='function'?input(car):input,route,1/120);
    lowest=Math.min(lowest,car.z);
    if(car.recovered){message=car.recovered;car.recovered=false}
    const part=partAt(car.x,car.y);
    if(car.afloat&&part&&part!=='slip')onStone++;
  }
  return {message,lowest,onStone};
};
{
  // Off the mole's open side into the basin.
  const p=molePath.at(100),left=Math.atan2(-p.nx,-p.ny),car={};
  resetVehicle(car,route,{x:p.x,y:p.y,angle:left});
  const r=intoWater(car,drive,6);
  assert.ok(car.afloat&&r.message===null,`von der Mole ins Becken: das Auto schwimmt als Boot auf (${r.message})`);
  assert.ok(r.lowest<.2&&r.lowest>-1.2,`es taucht ein, geht aber nicht unter (${r.lowest.toFixed(2)} m)`);
  assert.equal(r.onStone,0,'kein Boot auf dem Stein');
  assert.ok(harbour.water(car.x,car.y,route.ground(car.x,car.y)),'es liegt im Wasser');
}
{
  // Off the quay's edge.
  const p=quayPoint(34,5),car={};
  resetVehicle(car,route,{x:p.x,y:p.y,angle:Math.atan2(p.nx,p.ny)});
  const r=intoWater(car,drive,6);
  assert.ok(car.afloat&&r.message===null&&r.onStone===0,'von der Kaikante ins Becken: Boot');
}
{
  // Off the end of a jetty.
  const j=jetties[0],p=quayPoint(j.s,-2),car={};
  resetVehicle(car,route,{x:p.x,y:p.y,angle:Math.atan2(p.nx,p.ny)});
  let far=0,dry=0;
  const r=intoWater(car,c=>{
    const off=facePath.locate(c.x,c.y).off;
    if(!c.afloat)far=Math.max(far,off);
    if(!c.afloat&&partAt(c.x,c.y)==='jetty')dry++;
    return {...drive,gas:c.groundSpeed<6};
  },10);
  assert.ok(far>j.len-1,`der Steg trägt bis zu seinem Ende (${far.toFixed(1)} m)`);
  assert.ok(dry>120,'auf dem Steg bleibt das Auto ein Auto');
  assert.ok(car.afloat&&r.message===null&&r.onStone===0,'hinter dem Stegende: Boot');
}
{
  // The parapet on the seaward side holds the car.
  const p=molePath.at(120),right=Math.atan2(p.nx,p.ny),car={};
  resetVehicle(car,route,{x:p.x,y:p.y,angle:right});
  for(let i=0;i<120*5;i++)stepVehicle(car,drive,route,1/120);
  assert.ok(!car.recovered&&!car.afloat&&partAt(car.x,car.y)==='mole'&&car.z>moleLevel-.2,'die Brüstung hält das Auto');
}
{
  // Beside the harbour the beach is a beach: into the sea, and the car is the boat.
  const y=-140,car={};
  resetVehicle(car,route,{x:shoreline(y)-8,y,angle:Math.PI/2});
  const r=intoWater(car,drive,6);
  assert.ok(car.afloat&&r.message===null,'am offenen Strand schwimmt das Auto auf');
}
{
  // What cannot float is still fetched back onto the stone it left: a car on the bed of the basin.
  const p=quayPoint(34,-6),spot=harbour.rescue({x:p.x,y:p.y,z:-2,angle:0});
  assert.ok(spot&&partAt(spot.x,spot.y),'rescue() setzt zurück auf den Stein');
  assert.equal(harbour.rescue({x:p.x,y:p.y,z:-.2,angle:0}),null,'wer schwimmt, wird nicht geholt');
  const car={};
  resetVehicle(car,route,{x:p.x,y:p.y,angle:0});
  car.boatPause=.6;car.distance=123;
  stepVehicle(car,idle,route,1/120);
  assert.equal(car.recovered,'Vehicle recovered to the quay');
  assert.ok(partAt(car.x,car.y)&&car.z>1&&!car.afloat,'auf dem Kai');
  assert.deepEqual([car.dryX,car.dryY],[car.x,car.y]);
  assert.deepEqual([car.wade,car.still,car.groundSpeed,car.distance],[0,null,0,123]);
}

// ---- Night: lamps on the mole, the head, the quay and the pier light the stone under them ----
assert.ok(harbourLamps.length>=14&&wallLamps.length>=5);
assert.equal(quayLights().count,3*(harbourLamps.length+wallLamps.length),'jede Laterne hat einen Lichtschein und zwei Lichtflecken');
assert.ok(harbourShader.includes('harbourDark')&&/storm\.x/.test(harbourShader.slice(harbourShader.indexOf('float harbourDark'),harbourShader.indexOf('float harbourDark')+140)),'die Lampen brennen auch im Gewitter und ab der Dämmerung');
for(const l of harbourLamps){
  assert.ok(partAt(l.x,l.y),'jede Laterne steht auf dem Hafen');
  // The lantern stands on its post: the light is in the glass, over the foot.
  assert.ok(l.lz>deckAt(l.x,l.y)+4&&Math.hypot(l.lx-l.x,l.ly-l.y)<.01,'ihre Leuchte sitzt über dem Pflaster auf dem Mast');
}
assert.ok(lampShape.head>3.5&&lampShape.light>lampShape.head+.15&&lampShape.light<lampShape.head+.4&&lampShape.bar<lampShape.head-.4,'das Licht sitzt im Glas des Laternenkopfs, die Leitersprosse darunter');
{
  // Each lantern is built of hard plates: a plinth, foot and pedestal broad enough to read
  // from the car, a glazed head on top; its flame, the lit glass and the halo sit at its
  // light point (none beside the lamp), and nothing soft and thick stands in for the post.
  const d=land.data,found=harbourLamps.map(()=>({plates:0,head:0,foot:0,widest:0,glows:0,soft:0}));
  for(let i=0;i<land.count;i++){
    const k=15*i,x=d[k],y=d[k+1];
    if(x<650||x>790||y< -55||y>110)continue;
    const j=harbourLamps.findIndex(l=>Math.hypot(x-l.x,y-l.y)<.5);
    if(j<0)continue;
    const l=harbourLamps[j],f=found[j],m=Math.floor(d[k+14]),up=d[k+2]-l.z;
    if(m===M.masonryStone&&up>.02&&up<5){
      f.plates++;
      if(up>lampShape.head){f.head++;f.widest=Math.max(f.widest,Math.hypot(x-l.x,y-l.y))}
      if(up<1.2)f.foot++;
    }
    if(m===M.plain&&up>.3&&up<lampShape.head&&d[k+10]>.9&&Math.hypot(x-l.x,y-l.y)<.12&&Math.max(d[k+3],d[k+4],d[k+5])>.2)f.soft++;
    if(m===M.harbour&&Math.floor((d[k+14]-m)*512/64+1e-3)===harbourKinds.lamp){
      assert.ok(Math.hypot(x-l.lx,y-l.ly)<.01&&Math.abs(d[k+2]-l.lz)<.15,'das Licht einer Laterne sitzt in ihrem Glas');
      f.glows++;
    }
  }
  for(const f of found){
    assert.ok(f.plates>150&&f.foot>40&&f.head>50,`eine Laterne aus harten Platten: ${f.plates}, Fuß ${f.foot}, Kopf ${f.head}`);
    assert.ok(f.widest>.2&&f.widest<.4,`der Laternenkopf ist ${(200*f.widest).toFixed(0)} cm breit`);
    assert.ok(f.glows>=3&&f.soft===0,'Flamme, leuchtendes Glas und Hof; kein weicher Mast');
  }
}
assert.ok(partAt(hutLamp.lx,hutLamp.ly)==='apron');

// ---- Zone, destination and photo places ----
assert.equal(zoneAt(quayPoint(50,8).x,quayPoint(50,8).y,route.wilds).name,'Puerto del Faro');
assert.equal(zoneAt(lighthouseAt.x-6,lighthouseAt.y,route.wilds).name,'Puerto del Faro');
assert.equal(zoneAt(coastRoad(400),400,route.wilds).name,'Costa Clara');
{
  const {locations,photoLocations}=makeLocations(route);
  const place=locations.find(l=>l.name==='Puerto del Faro');
  assert.ok(place&&partAt(place.x,place.y)==='apron','das Reiseziel liegt auf dem Kai');
  for(const name of ['#puerto-del-faro','#puerto-del-faro-noche','#leuchtturm','#leuchtturm-nacht'])assert.ok(photoLocations.has(name),name);
  const m=photoLocations.get('#leuchtturm');
  assert.equal(partAt(m.x,m.y),'mole','der Fotostandort Leuchtturm liegt auf der Mole');
  const n=photoLocations.get('#leuchtturm-nacht'),to=Math.atan2(lighthouseAt.x-n.x,lighthouseAt.y-n.y);
  assert.ok(Math.abs(n.angle-to)<.02,'der Nachtstandort blickt zum Leuchtturm');
}

// ---- The budget ----
const count=route.harbourCount;
// (148,000 until the lanterns became cast-iron posts with glazed heads: fifteen of them and
// four on walls cost 3,150 more than the bare poles before them: 149,563 after 146,409.)
assert.ok(count.total<150000,`der Hafen hat ${count.total} Splats`);
assert.ok(count.gulls>=80&&count.gulls<200,`Möwen auf Brüstung, Lampen und Pfählen (${count.gulls})`);

// ---- For a vehicle that floats: water, solids and what stands in the water ----
{
  const bed=(x,y)=>route.ground(x,y);
  // The basin and the sea outside are water at level 0; stone, timber and rock are not.
  const inward=[mouth[0]-.8*25,mouth[1]-.6*25],w=harbour.water(...inward,bed(...inward));
  assert.ok(w&&w.level===0&&w.basin&&w.depth>1.5&&w.shelter>.5,'ruhiges, tiefes Wasser im Becken');
  const outside=[mouth[0]+.8*40,mouth[1]+.6*40],o=harbour.water(...outside,bed(...outside));
  assert.ok(o&&o.level===0&&!o.basin&&o.shelter<.3,'offenes Wasser vor der Einfahrt');
  assert.ok(harbour.water(...mouth,bed(...mouth)),'die Einfahrt ist Wasser');
  {const q=quayPoint(30,3);assert.equal(harbour.water(q.x,q.y),null,'der Kai ist kein Wasser');assert.equal(harbour.solid(q.x,q.y),'wall')}
  {const q=molePath.at(100);assert.equal(harbour.solid(q.x,q.y),'wall');
    const r=[q.x+q.nx*(mole.half+mole.parapet+3),q.y+q.ny*(mole.half+mole.parapet+3)];
    assert.ok(harbourArmour(...r)&&harbour.water(...r)===null&&harbour.solid(...r)==='rock','die Schüttung ist fest');
    const b=[q.x-q.nx*(mole.half+3),q.y-q.ny*(mole.half+3)];
    assert.ok(!harbourArmour(...b)&&harbour.water(...b,bed(...b)),'an der Beckenseite der Mole liegt Wasser')}
  {const j=jetties[0],q=quayPoint(j.s);assert.equal(harbour.solid(q.x+q.nx*10,q.y+q.ny*10),'jetty');assert.equal(harbour.water(q.x+q.nx*10,q.y+q.ny*10),null)}
  {const q=quayPoint(slip.s);assert.equal(harbour.solid(q.x-q.nx*3,q.y-q.ny*3),'slip');
    assert.ok(harbour.water(q.x+q.nx*(slip.out-.3),q.y+q.ny*(slip.out-.3)),'über dem Fuß der Slipanlage schwimmt ein Boot')}
  {const y=60,x=shoreline(y)-1;if(basinInside(x,y)>-20&&partAt(x,y)===null)assert.equal(harbour.water(x,y,bed(x,y)),null,'der Strand ist kein Wasser')}
  // Hulls, buoys and piles are in the way, and are among the world's obstacles too.
  assert.equal(harbour.hazards,harbourHazards);
  const kinds={hull:0,buoy:0,pile:0};
  const listed=(x,y)=>{
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)
      for(const t of route.obstacles.get((Math.floor(x/20)+dx)+','+(Math.floor(y/20)+dy))??[])if(Math.hypot(t.x-x,t.y-y)<.25)return true;
    return false;
  };
  for(const h of harbourHazards){
    kinds[h.kind]++;
    const x=(h.x0+h.x1)/2,y=(h.y0+h.y1)/2;
    assert.equal(harbour.solid(x,y),h.kind,`${h.kind} bei ${x.toFixed(0)}/${y.toFixed(0)}`);
    assert.ok(harbour.solid(x+h.r+.5,y,1)!==null,'ein Rumpf von 1 m Halbmesser stößt daran an');
    assert.ok(listed(h.x0,h.y0)&&listed(h.x1,h.y1),`${h.kind} bei ${x.toFixed(0)}/${y.toFixed(0)} ist ein Hindernis der Welt`);
  }
  assert.equal(kinds.hull,harbourBoats.length);assert.equal(kinds.buoy,harbourBuoys.length);assert.ok(kinds.pile>=28);
  // A boat of 1.2 m half beam gets from the middle of the basin out through the mouth to the open sea.
  const free=(x,y)=>harbour.water(x,y,bed(x,y))!==null&&harbour.solid(x,y,1.2)===null;
  const start=[Math.round(inward[0]),Math.round(inward[1])];
  assert.ok(free(...start),'der Startpunkt im Becken ist frei');
  const seen=new Set([start.join()]),queue=[start];
  let out=false,reached=0;
  while(queue.length&&!out){
    const [x,y]=queue.shift();reached++;
    if(basinInside(x,y)< -15){out=true;break}
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const n=[x+dx,y+dy],id=n.join();
      if(seen.has(id)||!free(...n))continue;
      seen.add(id);queue.push(n);
    }
  }
  assert.ok(out,`aus dem Becken führt Wasser durch die Einfahrt hinaus (${reached} Felder)`);
  // And to every berth's neighbourhood: the water beside the quay at the crane and the jetties' heads.
  for(const q of [quayPoint(75,-9),quayPoint(60,-30),quayPoint(94,-30),quayPoint(20,-14)])
    assert.ok(seen.has([Math.round(q.x),Math.round(q.y)].join())||out&&free(Math.round(q.x),Math.round(q.y)),'freies Wasser vor Kai und Stegen');
}
assert.ok(count.parked>600,'ein Pritschenwagen und ein Boot auf dem Hänger vor den Schuppen');
{
  // The pickup stands in front of the stores, behind the lane; a dinghy on its cradle on the ramp.
  const blocked=(x,y)=>{for(const list of route.obstacles.values())for(const o of list)if(Math.hypot(o.x-x,o.y-y)<o.r)return true;return false};
  const pickup=quayPoint(harbourStores.s[0]+.5,harbourStores.back-harbourStores.halfDepth-1.28),cradle=quayPoint(slip.s+2.35,6.4);
  assert.ok(blocked(pickup.x,pickup.y)&&harbourStores.back-harbourStores.halfDepth-1.28-.9>quayPlan.lane[1],'der Pritschenwagen steht hinter der Fahrgasse');
  assert.ok(blocked(cradle.x,cradle.y)&&!blocked(quayPoint(slip.s-1.5,6.4).x,quayPoint(slip.s-1.5,6.4).y),'die Slipanlage bleibt neben dem Slipwagen frei');
}
// Reflections are part of the shared water surface.
assert.ok(seaScenery.includes('if(kind==2||kind==3)p.w=0.'),'alte Spiegelbilder und Gischt werden ausgeblendet');
assert.ok(waterFragmentShader.includes('skyDome(R,sun,')&&waterFragmentShader.includes('mirror*fresnel'),'das stille Hafenwasser spiegelt den Abendhimmel');
assert.ok(count.nearOnly>count.total*.55,'das meiste davon nur in der Nähe');
console.log(`harbour ok: Mole ${molePath.len.toFixed(0)} m, Leuchtturm ${offshore.toFixed(0)} m vor dem Strand, ${harbourBoats.length} Boote, ${harbourBuoys.length} Bojen; `+
  `${count.total} Splats, davon ${count.nearOnly} nur in der Nähe (Schicht 12) und ${count.always} immer; ${count.cleared} alte entfernt`);
