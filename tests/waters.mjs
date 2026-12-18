// The inland waters (waters.js, bridges.js): water never runs uphill, lies in the lowest line
// of its valley and is held by banks; lakes are level and closed; the navigable river is wide
// and deep enough for the boat; every road that meets water has a bridge or a ford; the
// authored places are untouched; the interface the boat and the physics use answers.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,elevation} from '../src/world.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';
import {shoreline} from '../src/regions.js';
import {zones,zoneAt,zoneText} from '../src/zones.js';
import {atlasFrame} from '../src/atlas.js';
import {waterMapShapes,waterFrame} from '../src/water-map.js';
import {makeLocations} from '../src/locations.js';
import {waterPlan,waterNames,waterSpots,inlandWater,inlandLevel,shoreAt,watersCover,watersNearby,waterRegions} from '../src/waters.js';
import {bridges,decks,bridgeDeck,oldBridge,greatBridge} from '../src/bridges.js';
import {waterGrid} from '../src/water-grid.js';
import {boundaryField} from '../src/water-boundary.js';
import {makeWaterMaps} from '../src/water-surface.js';

const route=makeCourse();
const {river,stream,lake,bay,tarn}=waterPlan;
// Every finding is collected, so one run shows all of them.
const bad=[];
const fail=(what,...numbers)=>bad.push(what+(numbers.length?': '+numbers.map(v=>typeof v==='number'?+v.toFixed(2):v).join(' '):''));
const at=(c,i)=>`Station ${c.S[i].toFixed(0)} m (${c.X[i].toFixed(0)}, ${c.Y[i].toFixed(0)})`;
const wet=(x,y)=>inlandWater(x,y,elevation(x,y));
const inside=(c,x,y)=>{
  let hit=false;
  for(let i=0,j=c.X.length-1;i<c.X.length;j=i++)
    if((c.Y[i]>y)!==(c.Y[j]>y)&&x<(c.X[j]-c.X[i])*(y-c.Y[i])/(c.Y[j]-c.Y[i])+c.X[i])hit=!hit;
  return hit;
};
const nearSpot=(x,y,pad=0)=>waterSpots.find(s=>Math.hypot(x-s.x,y-s.y)<=s.r+pad);
const nearCourse=(c,x,y,r)=>{for(let i=0;i<c.X.length;i+=2)if((c.X[i]-x)**2+(c.Y[i]-y)**2<r*r)return true;return false};

// ---- 1. The courses: the surface never rises downstream, the bed lies under it ----
const profile={};
for(const [name,c] of [['river',river],['stream',stream]]){
  let previous=Infinity,drawnBefore=Infinity,shallow=Infinity,fall=0;
  for(let i=0;i<c.X.length;i++){
    const plan=c.value('L',i),x=c.X[i],y=c.Y[i],ground=elevation(x,y),w=inlandWater(x,y,ground),drawn=inlandLevel(x,y);
    if(plan>previous+1e-9)fail(`${name}: der geplante Spiegel steigt flussab`,at(c,i),previous,'→',plan);
    previous=plan;
    if(!w||drawn===null){fail(`${name}: trockene Lücke im Lauf`,at(c,i),'Grund',ground,'Spiegel',plan);continue}
    // The drawn surface (the level field the renderer and the physics read).
    if(drawn>drawnBefore+.01)fail(`${name}: der Wasserspiegel steigt flussab`,at(c,i),drawnBefore,'→',drawn);
    fall=Math.max(fall,drawnBefore-drawn);drawnBefore=drawn;
    if(Math.abs(drawn-plan)>.6)fail(`${name}: Spiegel weicht vom Plan ab`,at(c,i),'Plan',plan,'Feld',drawn);
    if(!(ground<drawn-.03))fail(`${name}: das Bett liegt nicht unter dem Spiegel`,at(c,i),'Grund',ground,'Spiegel',drawn);
    shallow=Math.min(shallow,w.depth);
  }
  profile[name]={from:c.value('L',0),to:c.value('L',c.X.length-1),length:c.length,shallow,fall};
}
assert.ok(Math.abs(profile.river.to)<.01,'der Fluss endet auf Meereshöhe');

// ---- 2. The navigable river, from the lake to the sea ----
const outlet=river.X.findIndex((x,i)=>!inside(lake,x,river.Y[i])),mouth=river.S.findIndex(s=>s>=waterPlan.riverMouth());
assert.ok(outlet>0&&mouth>outlet,'der Fluss beginnt im See und mündet in die Ría');
let narrow=Infinity,widest=0,least=Infinity,lowBank=Infinity,slimmest=Infinity;
// One side of a cross-section: the wet metres out to the outer bank (an island of up to
// 16 m does not end it), the distance of that bank and the depths met on the way.
function side(x,y,nx,ny){
  let dry=0,last=0,count=0;const depths=[];
  for(let r=1;r<=70&&dry<16;r++){
    const w=wet(x+nx*r,y+ny*r);
    depths.push(w?w.depth:0);
    if(w){count++;last=r;dry=0}else dry++;
  }
  depths.length=last;
  return {count,last,depths};
}
for(let i=0;i<river.X.length;i+=2){
  const x=river.X[i],y=river.Y[i],nx=-river.TY[i],ny=river.TX[i],w=wet(x,y),level=inlandLevel(x,y);
  if(level===null)continue;
  const left=side(x,y,nx,ny),right=side(x,y,-nx,-ny),across=[...right.depths.reverse(),w?w.depth:0,...left.depths];
  // The channel: the deepest water of the section, and the widest run at least 0.6 m deep.
  const deepest=Math.max(...across);
  let run=0,channel=0;
  for(const d of across){run=d>=.6?run+1:0;channel=Math.max(channel,run)}
  least=Math.min(least,deepest);
  if(deepest<1.2)fail('Fluss: Fahrrinne flacher als 1,2 m',at(river,i),'Tiefe',deepest);
  if(i<outlet+10||i>mouth-10)continue;
  slimmest=Math.min(slimmest,channel);
  if(channel<8)fail('Fluss: Rinne mit 0,6 m Tiefe schmaler als 8 m',at(river,i),'Breite',channel);
  const width=left.count+right.count+(w?1:0);
  narrow=Math.min(narrow,width);widest=Math.max(widest,width);
  if(width<20)fail('Fluss: schmaler als 20 m',at(river,i),'Breite',width);
  // Banks: within 12 m behind the outer water's edge the ground stands above the surface.
  for(const [reach,sign] of [[left.last,1],[right.last,-1]]){
    if(reach>=70)continue;
    const ex=x+sign*nx*(reach+1),ey=y+sign*ny*(reach+1);
    if(nearSpot(ex,ey,12)||bridgeDeck(ex,ey,14)!==null)continue;
    let top=-Infinity;
    for(let r=reach+1;r<=reach+12;r++)top=Math.max(top,elevation(x+sign*nx*r,y+sign*ny*r));
    lowBank=Math.min(lowBank,top-level);
    if(top<level+.3)fail('Fluss: kein Ufer über dem Spiegel',at(river,i),sign>0?'links':'rechts','Uferhöhe über Wasser',top-level);
  }
}

// ---- 3. The water lies in the lowest line of its valley ----
// Across the valley no dry ground lies lower than the bed, and none below the surface
// that is not parted from the channel by higher ground.
// Each point of a cross-section is compared with the station of the course nearest to it.
function nearestStation(c,x,y,i){
  let best=Infinity,at=i;
  for(let j=Math.max(0,i-70);j<=Math.min(c.X.length-1,i+70);j++){const d=(c.X[j]-x)**2+(c.Y[j]-y)**2;if(d<best){best=d;at=j}}
  return at;
}
for(const [name,c,reach,first,last] of [['Fluss',river,60,outlet+10,mouth-10],['Bach',stream,40,4,stream.X.length-1]]){
  const bed=Array.from(c.X,(x,i)=>elevation(x,c.Y[i])),level=Array.from(c.X,(x,i)=>inlandLevel(x,c.Y[i]));
  for(let i=first;i<last;i+=2){
    const x=c.X[i],y=c.Y[i],nx=-c.TY[i],ny=c.TX[i];
    if(level[i]===null)continue;
    for(const sign of [1,-1]){
      let ridge=-Infinity;
      for(let r=1;r<=reach;r++){
        const px=x+sign*nx*r,py=y+sign*ny*r,ground=elevation(px,py),j=nearestStation(c,px,py,i);
        if(wet(px,py)||level[j]===null)continue;
        // In the free fall the water is in the air: no bank holds a surface there.
        if(shoreAt(c.X[j],c.Y[j])?.foam>1.5)continue;
        if(ground<bed[j]-.2){fail(`${name}: trockener Talboden tiefer als das Bett`,at(c,j),`${Math.hypot(px-c.X[j],py-c.Y[j]).toFixed(0)} m daneben bei (${px.toFixed(0)}, ${py.toFixed(0)})`,'Boden',ground,'Bett',bed[j]);break}
        if(ground<level[j]-.1&&ridge<level[j]+.1){fail(`${name}: trockenes Land unter dem Spiegel ohne Ufer davor`,at(c,j),`bei (${px.toFixed(0)}, ${py.toFixed(0)})`,'Boden',ground,'Spiegel',level[j]);break}
        ridge=Math.max(ridge,ground-(level[j]-level[i]));
      }
    }
  }
}

// ---- 4. Lakes: level, deep, and closed by higher ground except at outlet, inflow and sea ----
const area=c=>{let a=0;for(let i=0,j=c.X.length-1;i<c.X.length;j=i++)a+=c.X[j]*c.Y[i]-c.X[i]*c.Y[j];return a/2};
const lakes=[
  {name:waterNames.lake,c:lake,level:5,deep:4,open:(x,y)=>nearCourse(river,x,y,34)||nearCourse(stream,x,y,22)||nearCourse(waterPlan.granite[0],x,y,16)},
  {name:waterNames.estuary,c:bay,level:0,deep:1.2,open:(x,y)=>nearCourse(river,x,y,40)||shoreline(y)-x<30},
  {name:waterNames.tarn,c:tarn,level:17.1,deep:1.5,open:()=>false}];
for(const {name,c,level,deep,open} of lakes){
  const turn=Math.sign(area(c));
  let deepest=0,lowest=Infinity,openings=0;
  for(let i=0;i<c.X.length;i+=2){
    // Outward normal of the shore line.
    const ox=c.TY[i]*turn,oy=-c.TX[i]*turn,x=c.X[i],y=c.Y[i];
    const inner=inlandWater(x-ox*8,y-oy*8);
    if(inner){
      if(Math.abs(inner.level-level)>.02&&!open(x,y))fail(`${name}: der Spiegel ist nicht eben`,`(${x.toFixed(0)}, ${y.toFixed(0)})`,inner.level,'statt',level);
    }
    if(open(x,y)){openings++;continue}
    // The real water's edge lies within 14 m of the planned shore line (shelves and
    // ragged banks move it); behind it the ground stands above the level.
    let dry=0;
    while(dry<=30&&wet(x+ox*dry,y+oy*dry))dry++;
    // A narrow headland: the line outward crosses it into the lake again.
    if(inside(c,x+ox*(dry+6),y+oy*(dry+6))||inside(c,x+ox*14,y+oy*14))continue;
    if(dry>14){fail(`${name}: Wasser außerhalb der Uferlinie`,`(${x.toFixed(0)}, ${y.toFixed(0)})`,dry>30?'über 30 m':dry+' m');continue}
    let rim=-Infinity;
    for(let r=dry;r<=dry+12;r++)rim=Math.max(rim,elevation(x+ox*r,y+oy*r));
    lowest=Math.min(lowest,rim-level);
    if(rim<level+.15)fail(`${name}: das Ufer hält den See nicht`,`(${x.toFixed(0)}, ${y.toFixed(0)})`,'Boden bis 12 m hinter dem Wasserrand',rim,'Spiegel',level);
  }
  const x0=Math.min(...c.X),x1=Math.max(...c.X),y0=Math.min(...c.Y),y1=Math.max(...c.Y);
  for(let y=y0;y<=y1;y+=6)for(let x=x0;x<=x1;x+=6){
    if(!inside(c,x,y))continue;
    const w=wet(x,y);
    if(!w)continue;
    deepest=Math.max(deepest,w.depth);
    if(Math.abs(w.level-level)>.02&&!open(x,y)&&!nearCourse(river,x,y,60)&&!nearCourse(stream,x,y,30))fail(`${name}: Spiegel im See nicht eben`,`(${x}, ${y})`,w.level);
  }
  if(deepest<deep)fail(`${name}: nirgends tiefer als ${deep} m`,deepest);
  profile[name]={deepest,lowest,openings,across:Math.max(x1-x0,y1-y0)};
}
assert.ok(profile[waterNames.lake].across>300,'der große See misst mehrere hundert Meter');

// ---- 5. The stream meets the lake at its level; it falls only where the land drops ----
{
  const n=stream.X.length-1,end=inlandLevel(stream.X[n],stream.Y[n]);
  if(!(Math.abs(stream.value('L',n)-5)<1e-6&&end!==null&&Math.abs(end-5)<.02))fail('Bach: mündet nicht auf Seehöhe',stream.value('L',n),end);
  if(!inside(lake,stream.X[n],stream.Y[n]))fail('Bach: endet nicht im See');
  // The waterfall: the steepest 8 m of the course.
  let lip=0,drop=0;
  for(let i=0;i+8<=n;i++){const d=stream.value('L',i)-stream.value('L',i+8);if(d>drop){drop=d;lip=i}}
  const pool=lip+8,land=(i,side)=>elevation(stream.X[i]-stream.TY[i]*side,stream.Y[i]+stream.TX[i]*side);
  const above=Math.max(0,lip-8),below=Math.min(n,pool+8);
  const landDrop=(land(above,12)+land(above,-12)-land(below,12)-land(below,-12))/2;
  if(drop<2)fail('Bach: kein Wasserfall im Lauf',drop);
  if(landDrop<.5*drop)fail('Wasserfall: das Land fällt dort nicht',at(stream,lip),'Wasser fällt',drop,'Ufer fallen',landDrop);
  // Rapids elsewhere: wherever the surface falls faster than 6 % over 10 m, the banks fall with it.
  for(let i=0;i+10<=n;i+=2){
    if(i+10>lip&&i<pool)continue;
    const d=stream.value('L',i)-stream.value('L',i+10);
    if(d<.6)continue;
    const banks=(land(i,10)+land(i,-10)-land(i+10,10)-land(i+10,-10))/2;
    if(banks<.4*d)fail('Bach: Gefälle ohne fallendes Land',at(stream,i),'Wasser fällt',d,'Ufer fallen',banks);
  }
  profile.fall={drop,landDrop,at:[stream.X[lip],stream.Y[lip]]};
}

// ---- 6. What the boat and the physics ask ----
{
  for(const [x,y] of [[0,0],[412,0],[5,-1300],[-560,-940],[-2080,1250]]){
    assert.equal(inlandWater(x,y),null,`trockenes Land bei ${x}, ${y}`);assert.equal(inlandLevel(x,y),null);
  }
  const mid=inlandWater(-560,-1190);
  assert.ok(mid&&Math.abs(mid.level-5)<.02&&mid.depth>3&&Math.hypot(...mid.flow)<.3,'Seemitte: eben, tief, still');
  assert.equal(inlandWater(-560,-1190,5.4),null,'ein Grund über dem Spiegel ist trocken');
  assert.ok(Math.abs(inlandWater(-560,-1190,4.5).depth-.5)<.02,'die Tiefe zählt bis zum wirklichen Grund');
  assert.equal(inlandLevel(-560,-1190),mid.level);
  const cold=inlandWater(-2080,1350);
  assert.ok(cold&&Math.abs(cold.level-17.1)<.02&&cold.depth>1,'die Laguna steht auf 17,1 m');
  for(const [name,c,first,last] of [['Fluss',river,outlet+6,mouth-6],['Bach',stream,6,stream.X.length-12]]){
    let slow=Infinity,fast=0;
    for(let i=first;i<last;i+=4){
      const w=inlandWater(c.X[i],c.Y[i]);
      if(!w)continue;
      const along=w.flow[0]*c.TX[i]+w.flow[1]*c.TY[i],speed=Math.hypot(...w.flow);
      slow=Math.min(slow,along);fast=Math.max(fast,speed);
      if(!(along>0))fail(`${name}: die Strömung läuft nicht flussab`,at(c,i),'längs',along);
      if(!(speed<4))fail(`${name}: Strömung über 4 m/s`,at(c,i),speed);
    }
    profile[name+'Flow']=[slow,fast];
  }
  const s=shoreAt(-560,-1190);
  assert.ok(s&&s.shore>0&&s.above<0&&Math.abs(s.level-5)<.02,'shoreAt im See');
  assert.ok(waterRegions().length>=2);
}

// ---- 7. Roads: a bridge or a ford wherever a road meets water; none ends in it ----
let crossings=0,fords=0;
for(const road of route.roads){
  const name=road.lane?.name??'Straße';
  let was=false,before=null;
  for(let s=0;s<=road.length;s+=2){
    const p=road.at(s),ground=elevation(p.x,p.y),deck=bridgeDeck(p.x,p.y),w=inlandWater(p.x,p.y,ground);
    // (The harbour's lane runs on the stone of its quay and mole.)
    const quay=route.harbour?.deck(p.x,p.y),height=deck??(quay!=null&&quay>ground?quay:ground);
    // The road is continuous: no step between the ground and a deck or anywhere else.
    if(before!==null&&Math.abs(height-before)>.5)fail(`${name}: Stufe in der Fahrbahn`,`bei ${s} m (${p.x.toFixed(0)}, ${p.y.toFixed(0)})`,before,'→',height);
    before=height;
    const inWater=!!w&&w.depth>.05&&deck===null;
    if(inWater){
      const spot=nearSpot(p.x,p.y,2);
      if(!spot)fail(`${name}: im Wasser ohne Brücke oder Furt`,`bei ${s} m (${p.x.toFixed(0)}, ${p.y.toFixed(0)})`,'Tiefe',w.depth);
      else if(w.depth>.35)fail(`${name}: ${spot.name} tiefer als 0,35 m`,`bei ${s} m (${p.x.toFixed(0)}, ${p.y.toFixed(0)})`,w.depth);
      if(!was&&spot?.kind==='ford')fords++;
    }
    if(deck!==null&&!was&&w)crossings++;
    was=inWater||(deck!==null&&!!w);
  }
  for(const end of [road.at(0),road.at(road.length)]){
    const w=wet(end.x,end.y);
    if(w&&w.depth>.35&&bridgeDeck(end.x,end.y)===null)fail(`${name}: endet im Wasser`,`(${end.x.toFixed(0)}, ${end.y.toFixed(0)})`,w.depth);
  }
}
assert.ok(fords>=2,'zwei Furten im Bach');
// Bridges: the deck meets the graded road at both ends and stands clear of the water.
for(const b of bridges){
  for(const u of [0,b.length]){
    const [x,y]=b.world(u+(u?1.5:-1.5)),gap=elevation(x,y)-b.z(u);
    if(Math.abs(gap)>.25)fail(`${b.name}: die Fahrbahn schließt nicht an`,`Ende bei ${u} m`,'Gelände',elevation(x,y),'Fahrbahn',b.z(u));
  }
  let over=0,low=Infinity;
  for(let u=0;u<=b.length;u+=1){
    const [x,y]=b.world(u),w=wet(x,y);
    if(!w)continue;
    over++;low=Math.min(low,b.z(u)-w.level);
  }
  assert.ok(over>10,`${b.name} führt über Wasser`);
  profile[b.name]={over,low};
}
{
  // The boat (about 1.9 m high) passes under the Puente Viejo: 3.2 m clear in every arch.
  const b=oldBridge,stops=[b.abutments[0],...b.piers,b.abutments[1]];
  for(let k=0;k+1<stops.length;k++){
    const u=(stops[k]+stops[k+1])/2,[x,y]=b.world(u),w=wet(x,y);
    if(!w)continue;
    // The real underside once bridges.js gives it; until then 0.9 m of stone under the roadway at the crown.
    const soffit=b.soffit?b.soffit(u):b.z(u)-.9,clear=soffit-w.level;
    if(clear<3.2)fail('Puente Viejo: lichte Höhe unter 3,2 m',`Bogen ${k+1}`,clear);
    profile['arch'+k]=clear;
  }
  if(!b.soffit)console.log('waters: Hinweis – oldBridge.soffit(u) fehlt noch, lichte Höhe mit 0,9 m Bogenstärke am Scheitel gerechnet');
  const [mx,my]=greatBridge.world(greatBridge.length/2);
  assert.ok(greatBridge.z(greatBridge.length/2)-(inlandLevel(mx,my)??0)>=14,'Puente de la Ría: Fahrbahn 14 m über dem Wasser (12 m lichte Höhe unter dem Träger)');
}

// The valley is itself a watershed. Every tributary reaches the trunk
// on the same water surface. Measure the final drivable bed, including grades.
assert.equal(waterPlan.granite.length,5);
for(const c of waterPlan.granite){
  let last=Infinity;
  for(let i=0;i<c.X.length;i++){
    const x=c.X[i],y=c.Y[i],w=inlandWater(x,y,route.surface(x,y));
    assert.ok(w&&w.depth>.10,`Flussbett trocken bei ${x},${y}`);
    assert.ok(w.level<=last+.002,`Pegel steigt bei ${x},${y}`);
    last=w.level;
  }
  if(c===waterPlan.granite[0])assert.ok(inside(lake,c.X.at(-1),c.Y.at(-1))&&Math.abs(last-5)<.001,'Mündung in den Lago Espejo');
  else{
    const main=waterPlan.granite[0],j=main.X.findIndex((x,i)=>x===c.X.at(-1)&&main.Y[i]===c.Y.at(-1));
    assert.ok(j>=0&&main.value('L',j)===c.value('L',c.X.length-1),'gleicher Pegel am Zusammenfluss');
  }
}
// ---- 8. No unrelated authored place is cut ----
{
  const keys=['town','shrine','castle','maples','cliffs','birchBog','farmland','olives','pinar','dunes','mesas','tornado'];
  const authored=zones.filter(z=>keys.includes(z.key));
  assert.equal(authored.length,keys.length,'die Zonen der gestalteten Orte sind bekannt');
  // The red rock round the Arco Rojo (its zone is a wide ellipse of desert; the rock itself
  // stands north of y = -800), the harbour site of the coast and the cliff coast.
  const boxes=[['Arco Rojo',150,-800,520,-600],['Hafen',640,-50,780,80],['Steilküste',640,550,760,1250]];
  const cut=new Map();
  for(const r of waterRegions()){
    for(let y=r.y0;y<=r.y0+(r.ny-1)*r.step;y+=8)for(let x=r.x0;x<=r.x0+(r.nx-1)*r.step;x+=8){
      if(!(watersNearby(x,y)||watersCover(x,y)>0))continue;
      const place=authored.find(z=>z.test(x,y,()=>null))?.name??boxes.find(([,x0,y0,x1,y1])=>x>=x0&&x<=x1&&y>=y0&&y<=y1)?.[0];
      if(place)cut.set(place,[...(cut.get(place)??[]),[x,y]]);
    }
  }
  for(const [place,points] of cut)fail(`Gewässer greifen in ${place}`,`${points.length} Punkte, z. B. (${points[0]})`);
  for(const [place,x,y] of [['Puerto Sol',416,0],['Castillo',-2540,-9],['Santuario',330,975],['Hafen',700,10]])
    assert.ok(!watersNearby(x,y)&&watersCover(x,y)===0,place);
}

// ---- 9. Maps, names and travel ----
{
  const none={place:()=>null};
  for(const [x,y,name] of [[-560,-1190,waterNames.lake],[480,-1200,waterNames.estuary],[-2080,1350,waterNames.tarn],[60,-1182,waterNames.river],[-1010,-1297,waterNames.stream]])
    assert.equal(zoneAt(x,y,none).name,name,`Zone bei ${x}, ${y}`);
  assert.equal(zoneText(-560,-1190,none),'Lago Espejo · Lake');
  // The river and the stream name the HUD only: on the maps they are drawn from the plan.
  assert.notEqual(zoneAt(60,-1182,none,true).name,waterNames.river);
  assert.notEqual(zoneAt(416,0,none).name,waterNames.estuary);
  // Everything the maps draw lies inside their frame.
  const {scale,cx,cy}=atlasFrame(route),shapes=waterMapShapes();
  const onMap=([x,y])=>Math.abs(x-cx)*scale<94&&Math.abs(y-cy)*scale<51;
  assert.equal(shapes.areas.length,4);
  assert.ok(shapes.tributaries.length===5&&shapes.tributaries.every(line=>line.every(onMap)));
  for(const ring of shapes.areas)assert.ok(ring.length>20&&ring.every(onMap),'Wasserfläche auf der Karte');
  assert.ok(shapes.stream.length>100&&shapes.stream.every(onMap));
  assert.deepEqual(shapes.bridges.map(b=>b.name),['Puente de la Ría','Puente Viejo']);
  assert.ok(shapes.bridges.every(b=>onMap(b.a)&&onMap(b.b))&&shapes.fords.length===3&&shapes.islands.length>=2);
  assert.ok(cy-52/scale<waterFrame.south-40,'die Karte reicht südlich bis hinter die Ría');
  // The band of the river joins the lake and the bay: its ends lie in or at them.
  const band=shapes.areas[3],first=band[0],half=band[band.length/2-1];
  assert.ok(inside(lake,first[0]+12,first[1])||Math.min(...Array.from(lake.X,(x,i)=>Math.hypot(x-first[0],lake.Y[i]-first[1])))<25,'das Flussband beginnt am See');
  assert.ok(Math.min(...Array.from(bay.X,(x,i)=>Math.hypot(x-half[0],bay.Y[i]-half[1])))<40,'das Flussband endet an der Ría');
  // Destinations and photo places stand dry on a lane.
  const {locations,photoLocations}=makeLocations(route);
  const spots=[...locations.filter(l=>[waterNames.lake,'Puente de la Ría'].includes(l.name)),
    ...['#lago-espejo','#puente-de-la-ria','#puente-de-la-ria-noche','#ria-del-bermejo','#puente-viejo','#salto-del-cerro','#laguna-de-las-nieves'].map(k=>photoLocations.get(k))];
  assert.equal(spots.length,9,'zwei Reiseziele und sieben Fotoplätze');
  for(const p of spots){
    assert.ok(Number.isFinite(p.x+p.y+p.angle));
    assert.ok(!wet(p.x,p.y)&&bridgeDeck(p.x,p.y)===null,`${p.name??'Fotoplatz'} steht trocken und nicht auf einer Brücke`);
    assert.ok(route.nearest(p.x,p.y).d<2.2,`${p.name??'Fotoplatz'} steht auf einem Weg`);
  }
}

// ---- 10. What the built world registers for the boat and the physics (riverscape.js) ----
{
  const built=makeCourse();makeLandscape(built);
  assert.ok(Array.isArray(built.waters)&&built.waters.length>=1,'route.waters ist angelegt');
  // One of the registered waters answers with the level on the lake and null on land.
  assert.ok(built.waters.some(f=>Math.abs(f(-560,-1190)-5)<.02),'route.waters kennt den Seespiegel');
  assert.ok(built.waters.every(f=>f(416,0)===null||f(416,0)===undefined),'kein Wasser in Puerto Sol');
  assert.equal(built.inlandWater,inlandWater);
  // Solid things in the water: the piers of the Puente Viejo stand in the river.
  assert.ok(built.waterSolids.length>20&&built.waterSolids.every(o=>Number.isFinite(o.x+o.y+o.r)&&o.r>0));
  for(const u of oldBridge.piers){const [x,y]=oldBridge.world(u);assert.ok(built.waterSolid(x,y,1.5),`Pfeiler des Puente Viejo bei ${u} m ist ein Hindernis`)}
  assert.ok(!built.waterSolid(-560,-1190,1),'die Seemitte ist frei');
  // The decks carry the car: over the water the road's height is the deck's.
  const [mx,my]=greatBridge.world(greatBridge.length/2);
  assert.equal(built.roadHeight(mx,my),greatBridge.z(greatBridge.length/2));
  assert.equal(built.decks.ground(mx,my,-3,greatBridge.z(250)+.2),greatBridge.z(250),'oben auf der Brücke trägt die Fahrbahn');
  assert.equal(built.decks.ground(mx,my,-3,0),-3,'unter der Brücke gilt der Grund');
  // The playable car wades in the ford and floats on the lake.
  const ford=waterSpots.find(s=>s.kind==='ford'),car={};
  resetVehicle(car,built,{x:ford.x,y:ford.y,angle:Math.PI/2});
  car.vx=4;car.dryY=ford.y+20;
  stepVehicle(car,{steer:0},built,1/120);
  assert.ok(!car.afloat&&!car.recovered&&car.wade>.14&&car.wade<.4&&car.groundSpeed<4,'in der Furt bremst das Wasser, das Auto bleibt');
  assert.equal(car.dryY,ford.y+20,'der Grund der Furt ist kein Rückkehrpunkt');
  resetVehicle(car,built,{x:-560,y:-1190,angle:0});
  stepVehicle(car,{steer:0},built,1/120);
  assert.ok(car.afloat&&!car.recovered,'im tiefen See schwimmt das Fahrzeug als Boot auf');
  resetVehicle(car,built,{x:416,y:0,angle:0});
  stepVehicle(car,{steer:0},built,1/120);
  assert.ok(!car.afloat&&!car.recovered&&car.wade===0,'an Land geschieht nichts');
}

// ---- 11. One indexed surface, including the open boundary ----
const mesh=waterGrid();
assert.ok(mesh.side**2<=512**2);
assert.equal(mesh.indices.length,6*(mesh.side-1)**2);
assert.ok(mesh.indices.every(i=>i<mesh.side**2));
assert.deepEqual([...mesh.indices.slice(0,6)],[0,1,mesh.side,mesh.side,1,mesh.side+1]);
{
  const ground=(x,y)=>x>760||Math.hypot(x-620,y)<12?-3:2;
  const edge=boundaryField(ground),maps=makeWaterMaps(null,ground);
  const at=(x,y)=>4*((maps.boxes.at(-1)+(y-edge.y0)/edge.step)*maps.width+maps.sizes.at(-1)+(x-edge.x0)/edge.step);
  assert.equal(maps.a[at(850,0)+1],3,'am offenen Rand wird die gemessene Tiefe verwendet');
  assert.ok(maps.a[at(620,0)+1]<0,'eine abgetrennte Senke bleibt trocken');
  assert.equal(maps.a[at(850,0)],0,'Ruhepegel des offenen Randes');
  assert.equal(maps.boxes.length,4*(waterRegions().length+1));
}

if(bad.length){
  console.error(`waters: ${bad.length} Befunde`);
  // Findings of one kind in a row are one stretch: the first and the last are shown.
  const groups=new Map();
  for(const b of bad){const key=b.split(':').slice(0,2).join(':');groups.set(key,[...(groups.get(key)??[]),b])}
  for(const [key,list] of groups){
    console.error(`  ${key} (${list.length}×)`);
    // WATERS_ALL=1 lists every finding.
    for(const line of list.length>6&&!process.env.WATERS_ALL?[...list.slice(0,3),'…',...list.slice(-3)]:list)console.error('    '+line);
  }
}
const f=v=>v.toFixed(2);
console.log(`waters${bad.length?'':' ok'}: ${waterNames.river} ${profile.river.length.toFixed(0)} m von ${f(profile.river.from)} auf ${f(profile.river.to)} m, `
  +`Rinne ≥ ${f(least)} m tief und ≥ ${slimmest} m breit, Wasser ${narrow.toFixed(0)}–${widest.toFixed(0)} m breit, Ufer ≥ ${f(lowBank)} m über Wasser; `
  +`${waterNames.stream} ${profile.stream.length.toFixed(0)} m von ${f(profile.stream.from)} auf ${f(profile.stream.to)} m, Fall ${f(profile.fall.drop)} m (Land ${f(profile.fall.landDrop)} m); `
  +`${waterNames.lake} ${profile[waterNames.lake].across.toFixed(0)} m, bis ${f(profile[waterNames.lake].deepest)} m tief; `
  +`${waterNames.tarn} bis ${f(profile[waterNames.tarn].deepest)} m; ${crossings} Wasserquerungen auf Brücken, ${fords} Furten; ${mesh.side**2} Wasserknoten`);
assert.equal(bad.length,0,'Befunde an den Gewässern');
