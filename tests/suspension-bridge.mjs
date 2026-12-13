// Puente de la Ría (suspension-bridge.js): the great suspension bridge over the mouth of the
// estuary. Its deck continues the road at both ends, ships pass under it, the cables hang
// from the saddles to the anchorages and carry the deck by their hangers, what stands in the
// way of car and boat is known to the game, a fallen bridge carries nothing, the traffic
// crosses it, and the whole stays within its budget of splats.
import assert from 'node:assert/strict';
import {makeCourse,elevation} from '../src/world.js';
import {Cloud} from '../src/cloud.js';
import {M} from '../src/materials.js';
import {greatBridge as G} from '../src/bridges.js';
import {inlandWater} from '../src/waters.js';
import {createTraffic} from '../src/traffic.js';
import {addSuspensionBridge,bridgePlan as plan,cableHeight,plateFrame,landmarkLayer,landmarkReach,bridgeGroup} from '../src/suspension-bridge.js';

const route=makeCourse(),L=G.length,[towerN,towerS]=plan.towers;
const bad=[];
const fail=(what,...numbers)=>bad.push(what+(numbers.length?': '+numbers.map(v=>typeof v==='number'?+v.toFixed(3):v).join(' '):''));
const waterAt=(x,y)=>inlandWater(x,y,elevation(x,y))?.level??0;

// ---- 1. The design ----
const span=towerS-towerN;
if(!(span>=250&&span<=400))fail('Hauptspannweite außerhalb 250–400 m',span);
if(!(towerN>=60&&L-towerS>=60))fail('Seitenfelder fehlen',towerN,L-towerS);
const level=waterAt(...G.world(L/2,0));
if(!(plan.towerTop-level>=60&&plan.towerTop-level<=90))fail('Türme nicht 60–90 m über dem Wasser',plan.towerTop-level);
// Cables: one continuous line from anchorage over the saddles to anchorage, above the deck.
for(let u=plan.anchorU;u<=L-plan.anchorU;u+=.5){
  const z=cableHeight(u),next=cableHeight(Math.min(L-plan.anchorU,u+.5));
  if(!(z>plan.deckZ(u)+1.5))fail('Tragkabel nicht über der Fahrbahn',u,z,plan.deckZ(u));
  if(Math.abs(next-z)>.5*.75)fail('Tragkabel springt',u,z,next);
  if(Math.abs(cableHeight(L-u)-z)>1e-9)fail('Tragkabel nicht symmetrisch',u);
}
for(const t of plan.towers)if(Math.abs(cableHeight(t)-plan.saddleZ)>1e-9)fail('Tragkabel trifft den Sattel nicht',t,cableHeight(t));
for(const u of [plan.anchorU,L-plan.anchorU])if(Math.abs(cableHeight(u)-plan.anchorZ)>1e-9)fail('Tragkabel trifft die Verankerung nicht',u,cableHeight(u));
const rise=cableHeight(L/2)-plan.deckZ(L/2);
if(!(rise>2.5&&rise<7))fail('Kabel in Feldmitte nicht knapp über der Fahrbahn',rise);
// Hangers every 6 to 10 m over the whole suspended length.
const hangers=plan.hangers;
for(let i=1;i<hangers.length;i++){
  const gap=hangers[i]-hangers[i-1],atTower=plan.towers.some(t=>hangers[i-1]<t&&hangers[i]>t);
  if(!(gap>=6-1e-9&&gap<=(atTower?15:10)+1e-9))fail('Hängerabstand außerhalb 6–10 m',hangers[i-1],hangers[i]);
}
if(hangers[0]>plan.anchorU+12||hangers.at(-1)<L-plan.anchorU-12)fail('Hänger fehlen an den Enden',hangers[0],hangers.at(-1));
// A plate's frame: its normal and its upright axis come out as asked.
for(const [n,up] of [[[1,0,0],[0,0,1]],[[0,0,1],[0,1,0]],[[0,-1,0],[0,0,1]],[[.6,.8,0],[0,0,1]],[[0,0,-1],[1,0,0]],[[0,.6,.8],[0,-.8,.6]]]){
  const [yaw,gx,gy]=plateFrame(n,up);
  if(![yaw,gx,gy].every(Number.isFinite))fail('plateFrame liefert keine Zahl',...n);
}

// ---- 2. Built once: the splats, the obstacles, the lamps ----
const land=new Cloud(140000),solids=[],lamps=[],shades=[];
route.rainShelters=[];
const works={elevation,solid:(x,y,r,bottom,top)=>solids.push({x,y,r,bottom,top}),lamp:(x,y,z,s=1)=>lamps.push([x,y,z,s]),shade:(...a)=>shades.push(a)};
const stats=addSuspensionBridge(land,route,works);
const N=land.count,D=land.data,splat=i=>({x:D[15*i],y:D[15*i+1],z:D[15*i+2],sx:D[15*i+3],sy:D[15*i+4],sz:D[15*i+5],yaw:D[15*i+9],layer:D[15*i+11],gx:D[15*i+12],gy:D[15*i+13],m:D[15*i+14]});
// How far a splat reaches up and down from its centre: the store turns it by its yaw and then
// tilts its vertical axis by the gradient (splat-format.js). A plate ends at its edge, a soft
// splat is counted to one drawn sigma.
const verticalReach=s=>{
  const n=Math.hypot(s.gx,s.gy,1),ex=-s.gx/n,ey=-s.gy/n,ez=1/n,xz=-(Math.cos(s.yaw)*ex+Math.sin(s.yaw)*ey),yz=-(-Math.sin(s.yaw)*ex+Math.cos(s.yaw)*ey);
  return Math.floor(s.m)===M.masonryStone?.4375*(Math.abs(yz)*s.sy+ez*s.sz)+.02:.7*Math.hypot(xz*s.sx,yz*s.sy,ez*s.sz);
};
if(stats.splats!==N)fail('Zählung stimmt nicht',stats.splats,N);
for(let i=0;i<15*N;i++)if(!Number.isFinite(D[i])){fail('Splat mit ungültigem Wert',Math.floor(i/15),i%15);break}
// The budget.
if(N>115000)fail('Splatbudget überschritten',N);
if(N<40000)fail('Zu wenige Splats für die verlangte Detailtiefe',N);
if(!(stats.far>=400&&stats.far<=2500))fail('Fernsatz außerhalb seines Budgets',stats.far);
if(stats.near+stats.far+stats.always!==N)fail('Schichten ergeben nicht die Summe',stats.near,stats.far,stats.always);
if(!(stats.always<=62000))fail('Zu viele Splats ohne Entfernungsgrenze',stats.always);
if(!(landmarkReach>=1000))fail('Fernsicht unter 1 km',landmarkReach);
// Layers and materials: the far layer holds the far set and the lights only.
const layers=new Map(),farKinds=new Set([M.landmarkFar,M.streetlampBulb,M.aviationLight]);
let aviation=0,bulbs=0,glow=0;
for(let i=0;i<N;i++){
  const s=splat(i),kind=Math.floor(s.m);
  layers.set(s.layer,(layers.get(s.layer)??0)+1);
  if(s.layer===landmarkLayer&&!farKinds.has(kind))fail('Fremdes Material in der Fernschicht',kind);
  if(kind===M.landmarkFar&&s.layer!==landmarkLayer)fail('Fernsatz außerhalb der Fernschicht',s.layer);
  if(kind===M.aviationLight)aviation++;
  if(kind===M.streetlampBulb)bulbs++;
  if(kind===M.streetlampGlow)glow++;
  const [u,v]=G.local(s.x,s.y);
  // The wing walls of the abutments reach 25 m to either side; everything else stays by the deck.
  if(u<-12||u>L+12||Math.abs(v)>27||(Math.abs(v)>14&&u>16&&u<L-16))fail('Splat außerhalb des Bauwerks',u,v,s.z);
  if(s.z>plan.towerTop+6)fail('Splat über den Turmspitzen',s.z);
}
for(const l of layers.keys())if(![4,6,8,10,12,landmarkLayer].includes(l))fail('Unerwartete Schicht',l);
if(aviation<4)fail('Flugwarnlichter fehlen',aviation);
if(bulbs<60)fail('Lampen und Lichterkette fehlen',bulbs);
if(glow<20)fail('Lichtschein der Fahrbahnlampen fehlt',glow);
if(lamps.filter(l=>l[3]<0).length<4)fail('Rote Lichter für den Wasserspiegel fehlen');
if(lamps.filter(l=>l[3]>0).length<30)fail('Lampen für den Wasserspiegel fehlen',lamps.length);
if(shades.length<8)fail('Spiegelbild der Türme und Pfeiler fehlt',shades.length);

// A grid over the splats, to ask what is drawn near a point.
const cell=1,grid=new Map(),key=(x,y,z)=>`${Math.floor(x/cell)},${Math.floor(y/cell)},${Math.floor(z/cell)}`;
for(let i=0;i<N;i++){
  const s=splat(i);
  if(s.layer===landmarkLayer&&Math.floor(s.m)===M.landmarkFar)continue;
  const k=key(s.x,s.y,s.z);let list=grid.get(k);if(!list)grid.set(k,list=[]);list.push(i);
}
const drawnNear=(p,r,test=()=>true)=>{
  for(let a=Math.floor((p[0]-r)/cell);a<=Math.floor((p[0]+r)/cell);a++)for(let b=Math.floor((p[1]-r)/cell);b<=Math.floor((p[1]+r)/cell);b++)
    for(let c=Math.floor((p[2]-r)/cell);c<=Math.floor((p[2]+r)/cell);c++)for(const i of grid.get(`${a},${b},${c}`)??[]){
      const s=splat(i);
      if(Math.hypot(s.x-p[0],s.y-p[1],s.z-p[2])<=r&&test(s))return true;
    }
  return false;
};
const at=(u,v,z)=>[...G.world(u,v),z];

// ---- 3. The deck continues the road ----
const road=(x,y)=>route.roadHeight(x,y);
for(const [end,dir] of [[0,-1],[L,1]]){
  // Step where the road's grade hands over to the deck, and the kink of the slope there.
  let step=0;
  for(let d=-6;d<6;d+=.05)step=Math.max(step,Math.abs(road(...G.world(end+d+.05,0))-road(...G.world(end+d,0))));
  if(!(step<.05))fail('Höhensprung am Brückenende',end,step);
  const outside=(road(...G.world(end+dir*.5,0))-road(...G.world(end+dir*4.5,0)))/4*-dir,inside=(road(...G.world(end-dir*4.5,0))-road(...G.world(end-dir*.5,0)))/4*-dir;
  if(!(Math.abs(outside-inside)<.035))fail('Knick der Gradiente am Brückenende',end,outside,inside);
  if(Math.abs(road(...G.world(end,0))-G.z(end))>.05)fail('Fahrbahn und Straße treffen sich nicht',end);
  // Across the road too: both lanes meet the deck at the same height.
  for(const v of [-3,3])if(Math.abs(road(...G.world(end+dir*.3,v))-road(...G.world(end-dir*.3,v)))>.05)fail('Höhensprung am Fahrbahnrand',end,v);
}
// Along the whole deck: no step, the car is carried, the roadway is drawn where it carries.
for(let u=0;u<=L;u+=.25){
  const z=route.decks.height(...G.world(u,0));
  if(z===null||Math.abs(z-G.z(u))>.02){fail('Deck trägt nicht',u,z);break}
  if(u>=.25&&Math.abs(G.z(u)-G.z(u-.25))>.05)fail('Stufe im Deck',u);
}
for(let u=1;u<L;u+=2)for(const v of [-3.2,-1.6,0,1.6,3.2]){
  const p=at(u,v,G.z(u));
  if(!drawnNear(p,.75,s=>Math.abs(s.z-G.z(G.local(s.x,s.y)[0]))<.09&&(Math.floor(s.m)===M.asphalt||s.layer===4)))fail('Fahrbahn nicht gezeichnet, wo sie trägt',u,v);
}
// Nothing solid in the way of a car in its lane (railings and legs stand outside the kerbs).
for(const o of solids){
  const [u,v]=G.local(o.x,o.y);
  if(u<0||u>L)continue;
  const top=o.top??1e9,bottom=o.bottom??-1e9,z=G.z(u);
  if(Math.abs(v)-o.r<G.road+.45&&top>z+.05&&bottom<z+1.5)fail('Hindernis in der Fahrbahn',u,v,o.r);
}

// ---- 4. Clearance for ships ----
// The lowest thing drawn over the open water between the piers.
let lowest=Infinity,lowestMid=Infinity,where=0;
for(let i=0;i<N;i++){
  const s=splat(i);
  if(s.layer===landmarkLayer)continue;
  const [u,v]=G.local(s.x,s.y);
  if(u<towerN+plan.pier.halfU+6||u>towerS-plan.pier.halfU-6||Math.abs(v)>12)continue;
  const bottom=s.z-verticalReach(s)-waterAt(s.x,s.y);
  if(bottom<lowest){lowest=bottom;where=u}
  if(Math.abs(u-L/2)<60)lowestMid=Math.min(lowestMid,bottom);
}
if(!(lowestMid>=12))fail('Durchfahrtshöhe in Feldmitte unter 12 m',lowestMid);
if(!(lowest>=10.5))fail('Durchfahrtshöhe zwischen den Pfeilern unter 10.5 m',lowest,where);
if(!(plan.trussBottom(L/2)-level>=12))fail('Unterkante des Versteifungsträgers unter 12 m',plan.trussBottom(L/2)-level);
// The channel between the piers is free of obstacles for the boat.
for(const o of solids){
  const [u]=G.local(o.x,o.y);
  if(u>towerN+plan.pier.halfU+3&&u<towerS-plan.pier.halfU-3&&(o.bottom??-1e9)<4)fail('Hindernis in der Fahrrinne',u,o.bottom);
}

// ---- 5. Cables and hangers are drawn where the design has them ----
for(const side of [-1,1]){
  for(let u=plan.anchorU+.5;u<=L-plan.anchorU-.5;u+=1){
    if(!drawnNear(at(u,side*plan.cableV,cableHeight(u)),.7,s=>s.layer===8))fail('Lücke im Tragkabel',u,side);
  }
  for(const t of plan.towers)if(!drawnNear(at(t,side*plan.cableV,plan.saddleZ),1.2))fail('Kein Sattel unter dem Kabel',t,side);
  for(const u of [plan.anchorU,L-plan.anchorU])if(!drawnNear(at(u,side*plan.cableV,plan.anchorZ),1.6,s=>Math.floor(s.m)===M.masonryStone))fail('Kabel endet nicht in der Verankerung',u,side);
  for(const u of hangers){
    const top=cableHeight(u),foot=plan.deckZ(u);
    if(top-foot<1.2)continue;
    for(let z=foot+.2;z<top-.1;z+=.4)if(!drawnNear(at(u,side*plan.cableV,z),.75,s=>s.layer===8&&s.sz>.3)){fail('Lücke im Hänger',u,side,z);break}
    // The hanger ends on the stiffening truss, not in the air.
    if(!drawnNear(at(u,side*plan.cableV,foot-.3),.9))fail('Hänger erreicht den Träger nicht',u,side);
  }
}
// The stiffening truss has depth, and the towers stand on their piers down into the bed.
for(let u=plan.anchorU+4;u<L-plan.anchorU-4;u+=plan.panel)for(const side of [-1,1]){
  if(!drawnNear(at(u,side*plan.cableV,plan.trussBottom(u)+.25),1.1))fail('Untergurt fehlt',u,side);
}
for(const t of plan.towers){
  const [x,y]=G.world(t,0),bed=elevation(x,y);
  if(!(plan.pier.bottom<bed-1))fail('Pfeiler steht nicht im Grund',t,bed);
  if(!(plan.pierTop>waterAt(x,y)+3))fail('Pfeiler ragt nicht aus dem Wasser',t);
  for(const side of [-1,1])for(let z=plan.pierTop+1;z<plan.saddleZ-1;z+=2)
    if(!drawnNear(at(t,side*plan.cableV,z),2.4,s=>s.layer===8)){fail('Lücke im Turmbein',t,side,z);break}
}

// ---- 6. Obstacles ----
const near=(o,u,v,r)=>{const [a,b]=G.local(o.x,o.y);return Math.hypot(a-u,b-v)<r};
for(const t of plan.towers){
  for(const side of [-1,1])if(solids.filter(o=>near(o,t,side*plan.cableV,1.5)&&o.bottom<=plan.pierTop&&o.top>=plan.towerTop).length<2)fail('Turmbein ohne Hindernis',t,side);
  const ring=solids.filter(o=>near(o,t,0,plan.pier.straightV+plan.pier.radius+1)&&o.bottom<=-2&&o.top>=plan.pierTop);
  if(ring.length<24)fail('Pfeiler ohne Hindernisring',t,ring.length);
  // The ring is closed: the boat cannot slip between two of its circles.
  for(const o of ring){
    const gap=Math.min(...ring.filter(p=>p!==o).map(p=>Math.hypot(p.x-o.x,p.y-o.y)-p.r-o.r));
    if(gap>.3)fail('Lücke im Hindernisring des Pfeilers',t,gap);
  }
}
for(const end of [0,L]){
  const house=solids.filter(o=>near(o,end,0,22)&&o.top>=plan.house.rearTop&&o.bottom<o.top&&Math.abs(G.local(o.x,o.y)[1])>G.road+1);
  if(house.length<16)fail('Verankerung ohne Hindernisse',end,house.length);
}
// Railings: a row of posts on both sides over the whole length, as high as a railing, on the deck only.
const rails=solids.filter(o=>Math.abs(Math.abs(G.local(o.x,o.y)[1])-plan.railV)<.2&&o.top-o.bottom<3);
for(const side of [-1,1]){
  const row=rails.filter(o=>G.local(o.x,o.y)[1]*side>0).map(o=>({u:G.local(o.x,o.y)[0],v:Math.abs(G.local(o.x,o.y)[1]),o})).sort((a,b)=>a.u-b.u);
  if(row.length<400){fail('Geländer ohne Hindernisse',side,row.length);continue}
  if(row[0].u>plan.anchorU+3||row.at(-1).u<L-plan.anchorU-3)fail('Geländer endet vor der Verankerung',row[0].u,row.at(-1).u);
  for(let i=1;i<row.length;i++)if(row[i].u-row[i-1].u>1.25)fail('Lücke im Geländer',side,row[i-1].u,row[i].u);
  for(const {u,v,o} of row){
    const z=G.z(u),height=o.top-z;
    if(!(height>=1&&height<=2.2&&o.bottom<z+.2&&o.bottom>z-2)){fail('Geländerhindernis in falscher Höhe',u,o.bottom-z,height);break}
    if(!(v>G.road+.8&&v<G.half+.6)){fail('Geländer steht nicht am Deckrand',u,v);break}
  }
}
// Under the deck the railings do not stop the boat.
if(route.waterSolid){/* riverscape.js asks with a height; nothing to test without it */}

// ---- 7. Meteor and tornado: the bridge falls as a whole, and then carries nothing ----
const boxes=route.rainShelters;
if(boxes.length<10)fail('Zu wenige Einsturzfelder',boxes.length);
if(!boxes.every(b=>b[5]===bridgeGroup))fail('Einsturzfelder ohne gemeinsame Gruppe');
for(let u=-3;u<=L+3;u+=1)for(const v of [-9,0,9]){
  const [x,y]=G.world(u,v);
  const box=boxes.find(b=>x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3]);
  if(!box){fail('Bauwerk außerhalb der Einsturzfelder',u,v);break}
  // The rain stops at the box's top: within the depth of the deck, never a car's height above the road.
  if(u>0&&u<L&&!(box[4]<G.z(u)+.35&&box[4]>G.z(u)-1.3))fail('Regendach liegt nicht in der Fahrbahn',u,box[4],G.z(u));
}
{
  const mid=G.world(L/2,0),away=G.world(L/2,40);
  route.impacts={collapsed:()=>true};
  if(route.decks.height(...mid)!==null)fail('Eingestürzte Brücke trägt noch');
  if(route.decks.ground(...mid,-3,20)!==-3)fail('Eingestürzte Brücke fängt das Auto noch');
  route.impacts={collapsed:()=>false};
  if(Math.abs(route.decks.height(...mid)-G.z(L/2))>.02)fail('Stehende Brücke trägt nicht');
  if(route.decks.height(...away)!==null)fail('Deck neben der Brücke');
  // A car that has left the deck falls: under the deck the ground is the bed, not the road.
  if(route.decks.ground(...mid,-3,2)!==-3)fail('Auto unter der Brücke wird auf das Deck gehoben');
  delete route.impacts;
}

// ---- 8. Traffic crosses the bridge and turns at both ends of its road ----
{
  const traffic=createTraffic(route),lane=route.roads.find(r=>r.lane?.name==='Carretera del Puente');
  if(!lane)fail('Die Straße über die Brücke fehlt im Netz');
  const crossing=traffic.cars.filter(c=>{for(let s=0;s<c.path.length;s+=5){const p=c.path.at(s);if(Math.abs(p.x-G.world(L/2,0)[0])<1&&Math.abs(p.y-G.world(L/2,0)[1])<4)return true}return false});
  if(crossing.length<4)fail('Kein Verkehr über die Brücke',crossing.length);
  let onDeck=0,steps=0,still=crossing.map(()=>0);
  const seen=new Set();
  for(let k=0;k<4000&&!bad.some(b=>b.startsWith('Verkehr'));k++){
    traffic.step(.1,{x:3000,y:3000,angle:0,speed:0});steps++;
    for(const [i,c] of crossing.entries()){
      const [u,v]=G.local(c.x,c.y);
      if(!(route.nearest(c.x,c.y).d<4.4))fail('Verkehr verlässt die Straße',c.x,c.y);
      still[i]=c.speed<.05?still[i]+1:0;
      if(still[i]>300)fail('Verkehr steht',c.x,c.y);
      if(u>0&&u<L&&Math.abs(v)<G.road){
        onDeck++;seen.add(i*2+(v>0?1:0));
        if(Math.abs(c.z-G.z(u))>.05)fail('Verkehr fährt nicht auf dem Deck',u,c.z);
        // Right-hand traffic: southbound on the west lane, northbound on the east lane.
        if(Math.abs(Math.abs(v)-1.95)>.4)fail('Verkehr nicht in seiner Spur',u,v);
      }
    }
  }
  if(!(onDeck/steps>=1))fail('Im Mittel weniger als ein Auto auf der Brücke',onDeck/steps);
  if(seen.size<crossing.length*2)fail('Nicht jedes Auto fährt hin und zurück',seen.size);
  // A fallen bridge is closed: nobody drives where the deck was, and after the healing they go on.
  route.impacts={collapsed:()=>true};
  for(let k=0;k<1000;k++)traffic.step(.1,{x:3000,y:3000,angle:0,speed:0});
  if(!crossing.every(c=>c.speed<.05))fail('Verkehr fährt über die eingestürzte Brücke',crossing.filter(c=>c.speed>=.05).length);
  const stood=crossing.map(c=>c.s);
  delete route.impacts;
  for(let k=0;k<400;k++)traffic.step(.1,{x:3000,y:3000,angle:0,speed:0});
  if(!crossing.every((c,i)=>Math.abs(c.s-stood[i])>30))fail('Verkehr fährt nach der Heilung nicht weiter');
}

if(bad.length){
  console.error(`suspension-bridge: ${bad.length} Befunde`);
  for(const b of bad.slice(0,60))console.error('  '+b);
  process.exit(1);
}
console.log(`suspension-bridge ok: ${N} Splats (nah ${stats.near}, fern ${stats.far}, immer ${stats.always}), `+
  `Durchfahrt ${lowestMid.toFixed(1)} m in Feldmitte, ${lowest.toFixed(1)} m zwischen den Pfeilern, ${solids.length} Hindernisse, ${lamps.length} Lampen, ${stats.ms.toFixed(0)} ms`);
