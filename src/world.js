import {noise} from './biomes.js';
import {ridge,riftTint,addRift} from './rift.js';
import {duneField,duneRise,duneSoil} from './dunes.js';
import {addMesaHabitat,mesaErosion,mesaValley} from './mesa-habitat.js';
import {addValleyForest} from './yosemite-forest.js';
import {graniteTint,rangeHeight} from './granite-range.js';
import {addGraniteValley,valleyCoverage,valleyTerrain,westernTerrain} from './yosemite.js';
import {makeCrossings} from './road-crossings.js';
import {makeRoadGrade} from './road-grade.js';
import {bedding,makeTalus,makeRockDetail} from './geology.js';
import {circuitToWorld,connections,makePath,inTown,townGravel,shoreline,smooth} from './regions.js';
import {wawonaAccess,wawonaMain} from './yosemite-road.js';
import {makeForest} from './trees.js';
import {addUnderstory,forestHabitat} from './understory.js';
import {addWildFloraSteps} from './wild-flora.js';
import {refineTemplates} from './foliage.js';
import {makeWilds} from './wilds.js';
import {addRoadsideLandscape,coolRoadside} from './roadside-landscape.js';
import {addHeathFloraSteps} from './heath-flora.js';
import {addShrine,makeShrine,shrineTerrace} from './shrine.js';
import {addCastle,castleCentre,castleMound,castleMoat,makeCastle} from './castle.js';
import {makeHarbour,harbourSeabed} from './harbour.js';
import {addHarbour} from './harbour-build.js';
import {inFarmland} from './farmland.js';
import {groveDensity} from './mediterranean-grove.js';
import {addCoastalPlants} from './coastal-plants.js';
import {addPinarSlope,pinarCover,pinarRelief} from './pinar-slope.js';
import {addIndianSummer,autumnCover,litterTint} from './indian-summer.js';
import {addBirchSwamp,birchCover,birchTint,swampRelief} from './birch-swamp.js';
import {populateZones,addMistAndFields} from './scenery.js';
import {townscapeAt,townscapePaving} from './townscape.js';
import {makeSideRoads,clearSideRoads,paintSideRoads,edgeDistance} from './side-roads.js';
import {cliffTerrain,cliffKeep,cliffShore,cliffTint,cliffSand,cliffAuthored,addCliffRock,addCliffLife} from './cliffs.js';
import {Cloud, TAU, rgb, shade, clamp, random} from './cloud.js';
import {addSandstone} from './sandstone.js';
import {addNightStars,addWeatherSky} from './weather.js';
import {catchmentChannels,surveyStreams,streamRelief,watersRelief,watersCover,watersWet,watersDry,watersBank} from './waters.js';
import {addInlandWaters} from './riverscape.js';
import {paseoHeight,paseoPaving} from './promenade-plan.js';
import {bridgeGrade,bridgeKeep,makeDecks} from './bridges.js';
import {volcanoCone,volcanoTint,volcanoAuthored,volcanoWoods,addVolcano} from './volcano.js';
import {visitorTerrace,visitorPaving} from './buildings/visitor-centre.js';
import {cortijoTerrace,cortijoCover,cortijoPaving,addCortijo} from './buildings/cortijo.js';
import {due} from './engine/steps.js';

export const sunlight=[-.32,.82,1.04];
// Broad, continuous hills support driving in any direction, including off the course.
function basinRelief(x,y){
  const region=.66*smooth((-280-y)/190)*smooth((Math.abs(x+25)-57)/65)*smooth((y+830)/130)*smooth((x+420)/80)*(1-smooth((x-130)/110));
  if(!region)return 0;
  const wash=x+58+66*Math.sin(y*.014)+21*Math.sin(.033*y);
  const bench=Math.abs(wash)+10*Math.sin(x*.068-y*.026);
  return region*(-4.5*Math.exp(-wash*wash/280)+5.7*smooth((bench-48)/15)+8.4*smooth((bench-94)/17)
    +8*smooth((bench-152)/21)+1.4*Math.cos(x*.054+y*.031));
}
// 0 in the region with roads and authored places, 1 far away from it.
function backcountry(x,y){
  const dx=Math.max(-1900-x,x-700,0),dy=Math.max(-1000-y,y-1900,0);
  return smooth((Math.hypot(dx,dy)-300)/1700);
}
// Mountain ranges of the backcountry: winding ridges on broad massifs. They keep away from the coast.
function mountains(x,y){
  const far=backcountry(x,y)*smooth((shoreline(y)-x-250)/1600);
  if(!far)return 0;
  const wave=Math.sin(x/830+1.3*Math.sin(y/1270))*Math.cos(y/1010+.9*Math.sin(x/1490)),ridge=1.02-Math.sqrt(wave*wave+.0004);
  const massif=.5+.5*Math.sin(x/2900-y/3700+1.1);
  return far*(95*ridge*ridge*ridge*(.35+.65*massif)+40*massif+16*Math.sin(x/317+y/411)*Math.sin(y/283-x/523));
}
// The sea lies at height 0. The plains rise gently inland, while local
// depressions between the hills can retain rain and floodwater.
const plainSoftness=5;
const inlandRise=h=>.012*h*h/(h+200),plainLevel=d=>1.8+.0055*Math.max(0,d);
function reshape(raw,x,y){
  const d=shoreline(y)-x,plain=plainLevel(d),t=(raw+inlandRise(Math.max(0,d-150))-plain)/plainSoftness;
  return t>30?plain+t*plainSoftness:plain+plainSoftness*Math.log1p(Math.exp(t));
}
// Retain the original grades around the town, mesa and authored waterways.
// Preserve the castle and shrine approaches, the bog banks and the
// coastal slope that shapes the run-up at Costa Clara.
function rollingHills(x,y){
  const town=Math.hypot(Math.max(-250-x,0),Math.max(Math.abs(y)-300,0));
  const river=Math.hypot(Math.max(-1480-x,x-760,0),Math.max(Math.abs(y+1183)-387,0));
  const tarn=Math.hypot(x+2080,y-1350)-140;
  const castle=Math.hypot(x-castleCentre.x,y-castleCentre.y)-150;
  const bog=Math.hypot(x+215,y-605)-80;
  const coast=Math.hypot(Math.max(455-x,0),Math.max(Math.abs(y)-515,0));
  const approach=Math.hypot(x-260,y-930)-80;
  const keep=1-smooth((Math.min(town,river,tarn,castle,bog,coast,approach)-35)/310);
  const local=keep?19*Math.sin(y/145)+12*Math.cos(x/128+y/190)+8*Math.sin(x/79-y/101):0;
  if(keep===1)return local;

  // Bend the divides on a larger scale than the hills. Each band has its
  // own orientation so that adjacent valleys do not share one direction.
  const u=x+310*(noise((x+.41*y)/665,(y-.41*x)/665,228)-.5);
  const v=y+355*(noise((x-.53*y)/580,(y+.53*x)/580,229)-.5);
  const hills=64*(noise((.81*u+.59*v)/455,(.81*v-.59*u)/378,230)-.5)
    +34*(noise((.95*u-.31*v)/217,(.95*v+.31*u)/183,231)-.5)
    +12*(noise((.43*x+.90*y)/96,(.43*y-.90*x)/107,232)-.5)
    +4*(noise((.76*x-.65*y)/49,(.76*y+.65*x)/49,233)-.5);
  return local*keep+hills*(1-keep);
}
// The pools of the birch bog are dug into the open ground (birch-swamp.js).
// The valleys of the inland waters are carved into it as well (waters.js).
// The site of the volcano's visitor centre is levelled into the fan (buildings/visitor-centre.js).
// The yard of the Cortijo del Romero is levelled into the heath (buildings/cortijo.js).
function naturalElevation(x,y){return cortijoTerrace(x,y,visitorTerrace(x,y,watersRelief(x,y,swampRelief(x,y,openElevation(x,y),openElevation)),openElevation),openElevation)}
function openElevation(x,y) {
  const rolling=rollingHills(x,y)
    +34*Math.exp(-((x+830)**2+(y-870)**2)/97000)+basinRelief(x,y)+mesaErosion(x,y)+mountains(x,y);
  // The valley floor and the streams use absolute elevations in metres.
  // The cone of the Volcán Tizón rises from the forest inside the loop (volcano.js).
  if(x<=185)return ridge(x,y)+volcanoCone(x,y,castleMound(x,y,valleyTerrain(x,y,reshape(westernTerrain(x,y,rolling+rangeHeight(x,y)),x,y))));
  const original=reshape(rolling,x,y);
  const flat=smooth((x-185)/110)*smooth((200-Math.abs(y))/64);
  const inland=original+(7+.008*y-original)*flat+pinarRelief(x,y);
  const d=shoreline(y)-x,t=smooth((195-d)/130);
  // Extend the beach to the 45 m shelf here so drawdown, contact and
  // the flow solver all use the same bed.
  const beach=clamp(d*.085,-3.6,13)-41.4*smooth((-d-48)/525)+Math.sin(y*.048+d*.11)*.23*smooth(d/15);
  // North of the coast road the headland of the Cabo de los Farallones rises (cliffs.js).
  // The harbour basin is dredged (harbour.js).
  return harbourSeabed(x,y,cliffTerrain(x,y,shrineTerrace(x,y,inland+(beach-inland)*t+duneRise(x,y))));
}
// The visitor centre's site stays level where its access road comes up to it.
export function elevation(x,y){return streamRelief(x,y,visitorTerrace(x,y,gradedElevation(x,y),openElevation,22))}
function gradedElevation(x,y){
  const ground=naturalElevation(x,y);
  let z=roadGrade.height(x,y,ground);
  // A road above the river must not fill the bed with its embankment.
  if(x< -1150&&y< -950&&z!==ground)z=ground+(z-ground)*watersDry(x,y);
  if(!sideGrade.nearby(x,y))return castleMoat(x,y,z);
  // The grade of a side road never lifts or lowers a built road: it fades out before its edge,
  // and it stops at the rim of the sea cliffs.
  // Between the abutments of a bridge it stays the river bed (bridges.js).
  return castleMoat(x,y,watersBank(x,y,z+(sideGrade.height(x,y,z)-z)*smooth((builtEdge(x,y)-.6)/7)*cliffKeep(x,y)*bridgeKeep(x,y)*watersDry(x,y)));
}
export function slopes(x,y) {
  return [(elevation(x+.25,y)-elevation(x-.25,y))*2,(elevation(x,y+.25)-elevation(x,y-.25))*2];
}
const groves=[[18,284,174,180],[80,889,220,320],[-810,1480,370,240],[-1210,954,265,280],[-1450,190,228,270],[-770,-410,250,180]];
export function woods(x,y) {
  let nearest=Infinity;
  for(const [cx,cy,rx,ry] of groves)nearest=Math.min(nearest,((x-cx)/rx)**2+((y-cy)/ry)**2);
  // (The old edifice of the volcano is forested up to its young cone.)
  return Math.max(clamp((1.45-nearest)*1.8,0,1),volcanoWoods(x,y));
}

const earth=rgb('bb916c'),pineSoil=rgb('78805a'),meadow=rgb('92965f');
function soilColor(x,y,w){
  const fertile=(1-smooth((Math.abs(y+30)-250)/210))*smooth((x-83)/91)*(1-smooth((x-303)/76));
  const pasture=.5+.24*Math.cos(x*.033-y*.021)+.21*Math.sin(y*.048+x*.016);
  const grass=fertile*(.46+.47*pasture);
  return duneSoil(x,y,earth.map((v,i)=>(v+(pineSoil[i]-v)*w)*(1-grass)+meadow[i]*grass));
}

const samples=112;
function makeLoopPoints(){
  const knots=[[0,-32],[0,0],[1,26],[14,58],[14,90],[-10,120],[-36,135],[-56,159],
    [-99,152],[-128,125],[-113,91],[-125,55],[-149,41],[-151,6],[-128,-21],[-106,-22],[-77,-41],[-40,-59],[-14,-57]];
  const points=[];
  for(let i=0;i<knots.length;i++){
    const [a,b,c,d]=[-1,0,1,2].map(j=>knots[(i+j+knots.length)%knots.length]);
    for(let k=0;k<samples;k++){
      const t=k/samples;
      points.push(b.map((v,j)=>.5*(2*v+(-a[j]+c[j])*t+(2*a[j]-5*v+4*c[j]-d[j])*t*t+
        (-a[j]+3*v-3*c[j]+d[j])*t*t*t)));
    }
  }
  return points.map(([x,y])=>circuitToWorld(x,y));
}
const points=makeLoopPoints(),loop=makePath(points,true,16);
const connectingRoads=connections(points[samples*4],points[samples*17]);
// The narrow lane to the shrine leaves the northern coast road.
const shrine=makeShrine(connectingRoads.at(-1)),shrineRoad=shrine.road;
const roadGrade=makeRoadGrade([loop,...connectingRoads,wawonaAccess,wawonaMain,shrineRoad],naturalElevation);
// Side roads and tracks into every zone (side-roads.js), graded on top of the roads they join.
const side=makeSideRoads([loop,...connectingRoads]);
// Next to a built road a side road keeps to the ground that road was graded into.
const builtEdge=edgeDistance([loop,...connectingRoads,wawonaAccess,wawonaMain,shrineRoad],r=>r.halfWidth??4.42,8);
// On a bridge the lane has the height of the deck (bridges.js).
// and its approaches climb to the deck's ends at an even grade. In a ford and on a slipway
// the lane lies on the bed (waters.js).
const gradedGround=(x,y)=>roadGrade.height(x,y,naturalElevation(x,y));
const sideGrade=makeRoadGrade(side.lanes,gradedGround,
  {pinned:(x,y)=>side.pinned(x,y)||builtEdge(x,y)<7.6||(bridgeGrade(x,y,gradedGround(x,y))??watersWet(x,y))});

const streams=surveyStreams(elevation,edgeDistance([loop,...connectingRoads,wawonaAccess,wawonaMain,shrineRoad,...side.lanes],
  r=>r.lane?.half??r.halfWidth??4.42,16));

export function makeCourse() {
  const {length,at}=loop;
  // The harbour's lane runs on stone over the water (side.decks): the maps and fast travel know
  // it, but it has no ground of its own, so nearest() and the grades leave it out.
  const roads=[loop,...connectingRoads,wawonaAccess,wawonaMain,shrineRoad,...side.lanes];
  const cells=new Map(),owners=new Map(),roadOrder=new Map(roads.map((r,i)=>[r,i])),cellSize=60;
  const cellKey=(ix,iy)=>ix+','+iy;
  const cellAt=(x,y)=>cells.get(cellKey(Math.floor(x/cellSize),Math.floor(y/cellSize)));
  for(const road of roads)for(const s of road.segments){
    owners.set(s,road);
    for(let ix=Math.floor((Math.min(s.x,s.x+s.dx)-24)/cellSize);ix<=Math.floor((Math.max(s.x,s.x+s.dx)+24)/cellSize);ix++)
      for(let iy=Math.floor((Math.min(s.y,s.y+s.dy)-24)/cellSize);iy<=Math.floor((Math.max(s.y,s.y+s.dy)+24)/cellSize);iy++){
        const key=cellKey(ix,iy);
        if(!cells.has(key))cells.set(key,{segments:[],first:road,mixed:false});
        const cell=cells.get(key);
        cell.segments.push(s);if(road!==cell.first)cell.mixed=true;
      }
  }
  // Signed distance to another road's pavement. Flat end caps preserve the
  // unbroken outer verge opposite a T-junction, including shallow-angle joins.
  function clearance(road,x,y,earlierOnly=false){
    const cell=cellAt(x,y);
    if(!cell||road&&!cell.mixed)return Infinity;
    let best=Infinity;
    for(const p of cell.segments){
      const other=owners.get(p);
      // The connector and the survey form one through lane at their shared
      // endpoint. Treating it as a T junction erases both edge stripes there.
      if((road===wawonaAccess&&other===wawonaMain&&p.start<26)||
         (road===wawonaMain&&other===wawonaAccess&&p.start>other.length-26))continue;
      if(other===road||(earlierOnly&&roadOrder.get(other)>=roadOrder.get(road)))continue;
      const dx=x-p.x,dy=y-p.y,along=(dx*p.dx+dy*p.dy)/p.len,t=clamp(along/p.len,0,1);
      const halfWidth=other.lane?.half??other.halfWidth??4.42;
      let edge=Math.hypot(dx-t*p.dx,dy-t*p.dy)-halfWidth;
      if(!other.closed){
        if(p===other.segments[0])edge=Math.max(edge,-along);
        if(p===other.segments.at(-1))edge=Math.max(edge,along-p.len);
      }
      best=Math.min(best,edge);
    }
    return best;
  }
  // Union of all carriageways, including narrow lanes during scenery generation.
  // Signed metres from the edge. A plant can root immediately outside it.
  const pavementDistance=(x,y)=>clearance(null,x,y);
  function plantable(x,y){
    return pavementDistance(x,y)>0&&harbour.deck(x,y)==null&&decks.height(x,y)==null&&
      Math.max(visitorPaving(x,y),cortijoPaving(x,y),paseoPaving(x,y),townscapePaving(x,y),
        shrine.gravel(x,y),harbour.paving(x,y),castle.paving(x,y))<.5;
  }
  // While the world is built, the side roads are hidden from nearest(): the scenery
  // grows as before, and clearSideRoads() then takes it off the lanes.
  let lanesHidden=false;
  // A narrower lane counts by its edge: pad is what its centre line lies further from
  // its edge than a full road's (true distance d, ranked by d+pad).
  // `original` also leaves out the shrine lane, which was added after the scenery
  // was seeded: what grows away from the lane keeps its place that way.
  function nearest(x,y,original=false){
    const cell=cellAt(x,y);
    let best=Infinity,segment=null,offset=0,bank=0,pad=0,rank=Infinity;
    for(const s of cell?.segments||[]){
      if(original&&owners.get(s)===shrineRoad)continue;
      if(s.lane&&lanesHidden)continue;
      const t=clamp(((x-s.x)*s.dx+(y-s.y)*s.dy)/(s.len*s.len),0,1);
      const dx=x-s.x-t*s.dx,dy=y-s.y-t*s.dy,d=dx*dx+dy*dy,p=s.lane?owners.get(s).lane.pad:0;
      const r=p?(Math.sqrt(d)+p)**2:d;
      if(r<rank){rank=r;best=d;pad=p;segment=s;offset=(dx*s.dy-dy*s.dx)/s.len;bank=s.bank+t*s.dBank}
    }
    if(bank&&cell.mixed)bank*=smooth(clearance(owners.get(segment),x,y)/9);
    let pastEnd=0;
    if(segment===wawonaMain.segments.at(-1)){
      const s=segment;
      pastEnd=Math.max(0,((x-s.x)*s.dx+(y-s.y)*s.dy)/s.len-s.len);
    }
    // The shrine lane is ranked by its centre line, but reports its edge like a side road.
    const owner=owners.get(segment);
    if(!pad&&owner?.halfWidth)pad=4.42-owner.halfWidth;
    return {d:Math.sqrt(best),segment,offset,bank,pastEnd,pad,road:owner,half:owner?.lane?.half??owner?.halfWidth??4.42};
  }
  const talus=makeTalus();
  function surface(x,y,near=nearest(x,y)){
    const fade=clamp((12-near.d)/5,0,1);
    return elevation(x,y)+near.offset*near.bank*fade+talus.rise(x,y)*smooth((near.d-8)/11);
  }
  // The quay, the mole and the jetties of the harbour carry a car: they are part of the
  // surface. `ground` is the land and the sea floor without them, for the ground cover.
  const harbour=makeHarbour(),castle=makeCastle();
  // Bridge decks and landings above the ground (bridges.js); the height a road user stands on.
  const decks=makeDecks();
  const decked=(x,y,near)=>{const z=surface(x,y,near),deck=harbour.deck(x,y)??paseoHeight(x,y,elevation);return deck!=null&&deck>z?deck:z};
  // yosemitePaved: paved ground off the roads, for the physics, the grass and the fire: the
  // car park and forecourt of the visitor centre, and the
  // yard and threshing floor of the Cortijo del Romero.
  const route={points,length,streams,tributaries:catchmentChannels(),roads:[...roads,...side.decks],nearest,at,surface:decked,ground:surface,clearance,pavementDistance,plantable,talus,obstacles:new Map(),yosemitePaved:(x,y)=>Math.max(visitorPaving(x,y),cortijoPaving(x,y),paseoPaving(x,y)),shrine,castle,harbour,
    decks,roadHeight:(x,y)=>decks.height(x,y)??decked(x,y),
    hideLanes:hidden=>{lanesHidden=hidden}};
  route.crossings=makeCrossings(route);
  const original=decks.height;
  decks.height=(x,y)=>route.crossings.height(x,y)??original(x,y);
  return route;

}

export function makeSky() {
  const sky=new Cloud(6000),horizon=rgb('ced8dc'),zenith=rgb('6594ba'),sun=rgb('fff4dc');
  // A camera-centred vault of broad overlapping Gaussians supplies all sky colour.
  for(let row=-3;row<=39;row++){
    const a=row*.04,h=Math.sin(a),w=Math.cos(a);
    const t=clamp((h+.045)/.47,0,1);
    const mix=(t*t*(3-2*t))**.65;
    const c=horizon.map((v,i)=>v+(zenith[i]-v)*mix);
    const n=Math.max(1,Math.round(TAU*w/.041));
    for(let j=0;j<n;j++){
      const b=TAU*(j+.5*(row&1))/n;
      sky.add(1200*w*Math.sin(b),1200*w*Math.cos(b),1200*h,42,42,42,c,0,.96,0);
    }
  }
  sky.background=sky.count;
  // The disc is built at the north pole. Its splats rotate into the current solar direction.
  sky.add(0,0,850,66,66,50,sun,0,.18,1,0,0,34);
  for(let j=-10;j<=10;j++)for(let k=-10;k<=10;k++){
    if(j*j+k*k<=100)sky.add(j*.61,k*.61,850,.74,.74,.74,sun,0,.98,1,0,0,34);
  }
  addNightStars(sky);
  // Up to here the dome at infinity (the sky stage); what follows hangs in the air at a place
  // of the world, its height above the floor of the clouds (cloud-floor.js): the cloud layer.
  sky.dome=sky.count;
  const rand=random(138),cirrus=rgb('e9e9df'),warmAir=rgb('fff1cc');
  // A seamless 2.64 km weather field passes over the terrain. Higher cirrus rides a faster wind.
  for(let bank=0;bank<36;bank++){
    const x=rand(-1320,1320),y=rand(-1320,1320),z=rand(370,650),width=rand(104,224);
    for(let k=0;k<48;k++){
      const t=rand(-1,1),v=rand(-23,23);
      sky.add(x+t*width,y+t*width*.32+v,z+9*Math.sin(t*2.7)+v*.18,
        rand(25,49),rand(5,12),rand(2,5),cirrus,.30,rand(.06,.17)*(1-.65*Math.abs(t)),1,0,0,37);
    }
  }
  const banks=[];
  for(let j=0;j<10;j++)for(let i=0;i<11;i++){
    const x=(i+.5+rand(-.34,.34))*240-1320,y=(j+.5+rand(-.37,.37))*264-1320;
    const high=rand(0,1)<.27;
    banks.push({x,y,z:high?rand(235,335):rand(115,188),wide:rand(73,154)*(high?1.12:1),
      tall:rand(26,65),deep:rand(27,53),angle:rand(-.68,.64),phase:rand(0,TAU),
      // A few banks split into two clumps with a narrow opening between their inner walls.
      gap:(i+2*j)%5===0?rand(7,15):0});
  }
  // Shallow cloud streets lie below the taller cumulus and remain visible
  // through a windscreen. Gaps between streets keep their separate contours.
  const lowRand=random(53591);
  for(let row=0;row<8;row++)for(let col=0;col<10;col++){
    const x=(col+lowRand(.07,.93))*264-1320;
    const y=(row+lowRand(.23,.77))*330-1320+65*Math.sin(x*.0041+row*.67);
    banks.push({x,y,z:lowRand(75,119)+9*Math.sin(x*.003+row),
      wide:lowRand(94,187),deep:lowRand(25,55),tall:lowRand(18,45),
      angle:.28+.25*Math.sin(x*.002+row*.92)+lowRand(-.24,.24),phase:lowRand(0,TAU),
      gap:(3*row+col)%9===0?lowRand(9,17):0,shallow:true});
  }
  banks.sort((a,b)=>b.z-a.z);
  for(const bank of banks){
    if(!bank.gap)continue;
    const {x,y,z,wide,angle,gap}=bank,c=Math.cos(angle),s=Math.sin(angle);
    const slit=wide*.12;
    for(let k=0;k<3;k++){
      const u=slit+(k-1)*gap*.71,v=rand(-5,5),width=gap*rand(.32,.62),length=Math.min(z*.81,rand(78,128));
      for(let j=0;j<11;j++){
        const t=(j+.45)/11,drop=length*t,w=width*(.88+.77*t);
        sky.add(x+c*u-s*v,y+s*u+c*v,z,w,w*.82,length*.105,warmAir,0,
          (.065+.12*Math.sin(Math.PI*t))*(1-.96*t*t),1,0,0,35+drop/512);
      }
    }
  }
  // A separate fair-weather field. Reuse the lobes and lighting of the
  // bigger cumulus clouds, without the low streets, cirrus or rain shafts.
  const fair=random(7429),ordinary=banks.length;
  for(let i=0;i<24;i++){
    banks.push({x:fair(-1320,1320),y:fair(-1320,1320),z:fair(154,276),
      wide:fair(40,84),deep:fair(19,38),tall:fair(19,42),angle:fair(-.5,.67),phase:fair(0,TAU),
      gap:0,shallow:true,fair:true});
  }
  const pearl=rgb('fff9ec');
  for(const bank of banks){
    if(bank===banks[ordinary])sky.clearStart=sky.count;
    const {x,y,z,wide,deep,tall,angle,phase,gap}=bank,c=Math.cos(angle),s=Math.sin(angle);
    const lobes=[],lobeCount=bank.shallow?8:12,puffs=bank.shallow?13:25;
    for(let l=0;l<lobeCount;l++){
      const t=-1+2*(l+rand(.10,.90))/lobeCount;
      const envelope=Math.sqrt(1-t*t);
      const h=tall*envelope*rand(.49,1.07)*(.88+.16*Math.cos(4*t+phase));
      lobes.push({u:t*wide,v:rand(-.43,.43)*deep,h,
        rx:wide*rand(.15,.32),ry:deep*rand(.48,1.02),lift:tall*rand(-.035,.10)});
    }
    // A broad, darker condensation base supports overlapping sunlit cauliflower lobes.
    for(const l of lobes){
      if(!gap||Math.abs(l.u-.12*wide)>gap+l.rx*.58)
        sky.add(x+c*l.u-s*l.v,y+s*l.u+c*l.v,z+l.lift+1.6,l.rx*1.16,l.ry,Math.max(4,l.h*.23),
          rgb(bank.fair?'c3d1dc':'a2afbf'),angle,.53,1,0,0,36);
    }
    for(const l of lobes){
      for(let j=0;j<puffs;j++){
        const a=rand(0,TAU),r=Math.sqrt(rand(0,1)),nx=r*Math.cos(a),ny=r*Math.sin(a);
        const nz=Math.sqrt(1-r*r),u=l.u+nx*l.rx,v=l.v+ny*l.ry;
        const h=l.lift+nz*l.h,scale=l.h*rand(.18,.37)+2.4;
        if(gap&&Math.abs(u-.12*wide)<gap+scale*.85)continue;
        const wx=x+c*u-s*v,wy=y+s*u+c*v;
        const gx=-(c*nx-s*ny)*.82/Math.max(.26,nz),gy=-(s*nx+c*ny)*.82/Math.max(.26,nz);
        let neighbours=0;
        for(const other of lobes){
          if(other===l)continue;
          const du=(u-other.u)/other.rx,dv=(v-other.v)/other.ry,dh=(h-other.lift)/other.h;
          neighbours+=Math.max(0,1.18-du*du-dv*dv-dh*dh);
        }
        const bounce=.76+.23*nz-.10*Math.min(1,neighbours)+.027*Math.cos(ny*3+phase);
        sky.add(wx,wy,z+h,scale*1.35,scale,scale*.86,shade(pearl,bounce),
          angle,rand(.53,.79),1,gx,gy,36);
        if(j%(bank.shallow?5:2)===0){
          for(let k=0;k<3;k++){
            const small=scale*rand(.21,.48),edge=scale*rand(.72,1.24);
            sky.add(wx+(c*nx-s*ny)*edge+rand(-.28,.28)*scale,wy+(s*nx+c*ny)*edge+rand(-.28,.28)*scale,
              z+h+nz*edge+rand(-.18,.18)*scale,small*1.20,small,small*.93,
              shade(pearl,bounce*rand(.94,1.06)),angle,rand(.46,.76),1,gx,gy,36);
          }
        }
      }

    }
  }
  sky.clearEnd=sky.count;
  addWeatherSky(sky);
  return sky;
}

// The landscape is built in named steps, so a page can show its progress and
// draw in between; makeLandscape runs all of them at once.
export function* landscapeSteps(route){
  const land=new Cloud(1100000),pavingRandom=random(42),asphalt=rgb('625d5b');
  route.hideLanes(true);
  const sin=Math.sin,cos=Math.cos,pi=Math.PI;
  // The older scenery leaves the shrine's forecourt and lane free (see makeShrine).
  const located=(x,y,z,sx,sy,sz,c,a=0,opacity=.98,layer=8)=>{if(!route.shrine.clear(x,y))land.add(x,y,elevation(x,y)+z,sx,sy,sz,c,a,opacity,layer)};
  const groundColor=(x,y)=>soilColor(x,y,woods(x,y));
  function floor(x,y,z,sx,sy,sz,c,a,opacity,layer){
    land.add(x,y,elevation(x,y)+z,sx,sy,sz,c,a,opacity,layer,...slopes(x,y));
  }
  function pave(road,p,off,z,sx,sy,sz,c,a,opacity,layer,material=0){
    const x=p.x+p.nx*off,y=p.y+p.ny*off;
    const gap=route.clearance(road,x,y);
    // Use the physical contact surface at every stamp of the compressed
    // mountain road. Its crossfall and cut banks change within a single metre.
    const mountain=x< -1210&&y< -732;
    if(layer===6)opacity*=smooth((gap-.8)/1.25);
    if(material===10&&gap<Math.max(sx,sy)*1.8)return;
    if(layer===5&&Math.abs(off)>4.4&&gap<.5)return;
    if(material===11&&gap<0)opacity*=smooth((route.clearance(road,x,y,true)+1.55)/1.15);
    if(opacity<.012)return;
    // At a tight hairpin an offset shoulder can fold across another station.
    // Fit its splat to the drivable union just as at a separate approaching road.
    if(mountain||gap<10||1+off*p.curvature<.55){
      const gx=(route.surface(x+.25,y)-route.surface(x-.25,y))*2;
      const gy=(route.surface(x,y+.25)-route.surface(x,y-.25))*2;
      land.add(x,y,route.surface(x,y)+z,sx,sy,sz,c,a,opacity,layer,gx,gy,material);
      return;
    }
    const edge=Math.abs(off),fade=clamp((12-edge)/5,0,1);
    const across=p.bank*(fade-(edge>7&&edge<12?edge/5:0));
    // At the outer edge a changing bank also tilts the asphalt along the curve.
    const along=off*p.bankSlope*fade/(1+off*p.curvature);
    const g=slopes(x,y);
    land.add(x,y,elevation(x,y)+off*p.bank*fade+z,sx,sy,sz,c,a,opacity,layer,
      g[0]+across*p.nx-along*p.ny,g[1]+across*p.ny+along*p.nx,material);
  }
  function wawonaEdge(road,station,off){
    function point(s){
      let trace=road;
      if(s<0&&road===wawonaMain){trace=wawonaAccess;s+=trace.length}
      else if(s>road.length&&road===wawonaAccess){trace=wawonaMain;s-=road.length}
      const p=trace.at(s);
      // An inside-radius offset can fold backwards at the tightly compressed
      // survey bends. Only the painted edge eases inward by up to 54 cm.
      const distance=off*Math.min(1,1-.13*smooth((.92-(1+off*p.curvature))/.77));
      return [p.x+p.nx*distance,p.y+p.ny*distance];
    }
    const a=point(station-1.6),b=point(station),c=point(station+1.6);
    const dx=c[0]-a[0],dy=c[1]-a[1],norm=Math.hypot(dx,dy)||1;
    return {x:(a[0]+2*b[0]+c[0])*.25,y:(a[1]+2*b[1]+c[1])*.25,nx:dy/norm,ny:-dx/norm,curvature:0};
  }
  // A narrow lane has its own random stream, so the older roads keep their grain.
  // Side roads and tracks are painted by side-roads.js.
  const laneRandom=random(5541);
  yield 'Paving the roads';
  for(const road of route.roads.filter(r=>!r.lane))for(let s=0;s<road.length;s+=.9){
    if(due())yield;
    const p=road.at(s),a=Math.atan2(p.ny,p.nx),narrow=road.halfWidth,grain=narrow?laneRandom:pavingRandom;
    const left=road===wawonaMain?road.length-s:Infinity,half=narrow??4.4;
    const capWidth=left>=2.4?half+.8:5.2*Math.sqrt(Math.max(0,1-(1-left/2.4)**2));
    for(let j=-7;j<=7;j++){
      const off=j*.67,x=p.x+p.nx*off,y=p.y+p.ny*off;
      if(Math.abs(off)>capWidth)continue;
      const gravel=smooth((22-left+.9*Math.sin(off*4+s))/16);
      const col=Math.abs(off)>half?shade(groundColor(x,y),.86):shade(asphalt,.99+.018*sin(s*.23)+grain(-.034,.034));
      const stone=gravel?shade(rgb('a99777'),grain(.76,1.05)):null;
      pave(road,p,off,.002,.52,.86,.021,gravel?col.map((v,k)=>v+gravel*(stone[k]-v)):col,a,
        .98*smooth(left/5),4,Math.abs(off)>half||gravel>.55?10:11);
    }
    if(narrow){
      for(const off of [-4.6,4.6]){
        const x=p.x+p.nx*off,y=p.y+p.ny*off;
        if(Math.round(s/.9)%3===0)pave(road,p,off,-.10,1.6,2.0,.06,groundColor(x,y),a,.98,3,10);
      }
      continue;
    }
    const mountainMark=road===wawonaMain||road===wawonaAccess&&p.y< -732;
    if(!mountainMark)for(const off of [-4.18,4.18,0]){
      if(!off&&s%9>4.1)continue;
      pave(road,p,off,.054,off?.062:.077,.70,.012,
        shade(rgb(off?'d8c6a9':'dfb96e'),pavingRandom(.90,1.05)),a,.92,6);
    }
    if(left>3&&Math.round(s/.9)%3===0)for(const off of [-10.5,-6,6,10.5]){
      const x=p.x+p.nx*off,y=p.y+p.ny*off;
      pave(road,p,off,-.10,2.1,2.3,.06,groundColor(x,y),a,.98,3,10);
    }
  }
  // Paint is sampled at its own physical pitch: a centreline station on an
  // outside bend may cover twice as much distance as one on the inside.
  yield 'Paving the valley road';
  for(const road of [wawonaAccess,wawonaMain])for(let s=0;s<road.length;s+=.24){
    if(due())yield;
    const p=road.at(s);
    if(p.y>=-732)continue;
    const left=road===wawonaMain?road.length-s:Infinity;
    if(left<=18)continue;
    const distance=s+(road===wawonaMain?wawonaAccess.length:0);
    for(const off of [-4.18,4.18,0]){
      if(!off&&distance%9>4.1)continue;
      const edge=off?wawonaEdge(road,s,off):p;
      const yaw=Math.atan2(edge.ny,edge.nx);
      pave(road,edge,0,.057,off?.061:.073,.25,.012,rgb(off?'d8c6a9':'dfb96e'),
        yaw,.94*smooth((left-18)/6),6,67);
    }
  }
  yield 'Scattering sand and gravel';
  for(let i=0;i<85000;i++){
    if(due())yield;
    const p=route.at(pavingRandom(0,route.length)),off=pavingRandom(-15,15),r=pavingRandom(.018,.11);
    const x=p.x+p.nx*off,y=p.y+p.ny*off;
    const col=Math.abs(off)<4.4?shade(asphalt,pavingRandom(.62,1.28)):shade(groundColor(x,y),pavingRandom(.62,1.18));
    pave(route.roads[0],p,off,.031,r*1.35,r,r*.18,col,pavingRandom(0,pi),pavingRandom(.24,.57),5);
  }
  // Keep the existing scenery seed independent of the number of paving splats.
  const rand=random(3702546593);
  yield 'Carving rocks and mesas';
  const detail=makeRockDetail();land.rockTiles=route.rockTiles=detail.tiles;
  const strata=['ad6849','bc7853','955941','c3865e','b67550','c48b63','a56549','cb8c61'].map(rgb);
  function* mesa(cx,cy,rx,ry,H){
    const phase=Array.from({length:6},()=>rand(0,TAU)),rings=Math.max(20,Math.floor(H/.49));
    const count=Math.max(70,Math.floor((rx+ry)*3.3));
    route.talus.add(cx,cy,elevation(cx,cy),rx,ry,H,phase[0]);
    const chips=random(Math.round(18015+cx*31+cy*73));
    const cliff=(a,r,h,sx,sy,sz,c)=>land.add(cx+rx*r*cos(a),cy+ry*r*sin(a),
      elevation(cx+rx*r*cos(a),cy+ry*r*sin(a))+h,sx,sy,sz,c,a+pi/2,.99,8,0,0,43);
    // Bedding planes erode in benches. Vertical joints split those benches into
    // buttresses and narrow columns. The cap uses the same rim as the cliff.
    function summit(a){
      const battlement=Math.tanh(2.2*(sin(3*a+phase[2])+.38*cos(5*a+phase[3])));
      return H*(.97+.052*battlement+.031*cos(3*a+phase[4])+.018*sin(7*a+phase[1]));
    }
    const wallHeight=(a,h)=>H*h+(summit(a)-H)*smooth((h-.67)/.33);
    function profile(a,h){
      const angular=1/Math.sqrt(Math.sqrt(cos(a)**4+sin(a)**4));
      const groove=(.5+.5*cos(12*a+phase[2]+.38*sin(4*a+h)))**9;
      const buttress=.088*sin(3*a+phase[0])+.081*sin(7*a+phase[1])+.048*cos(17*a+phase[3]);
      const step=.065*smooth((h-.28)/.032)+.055*smooth((h-.63)/.026)+.077*smooth((h-.84)/.038);
      return (.82+.32*Math.exp(-h*8)-step)*angular+buttress-groove*(.03+.095*h);
    }
    function wallPoint(a,h){
      const r=profile(a,h),ca=cos(a),sa=sin(a),z=wallHeight(a,h),x=cx+rx*r*ca,y=cy+ry*r*sa;
      const ledge=bedding(x,y,elevation(x,y)+z).lip*.47/Math.min(rx,ry);
      const wx=x+rx*ledge*ca,wy=y+ry*ledge*sa;
      return [wx,wy,elevation(wx,wy)+z-.42];
    }
    // Sample one shared, continuous outcrop. Neighbouring coarse centres have
    // the same rim cross section, even when a bedding plane steps backwards.
    let lower=Array.from({length:count},(_,j)=>wallPoint(TAU*j/count,0));
    for(let k=0;k<rings;k++){
      if(due())yield;
      const h=k/(rings-1);
      const upper=k+1<rings?Array.from({length:count},(_,j)=>wallPoint(TAU*j/count,(k+1)/(rings-1))):null;
      for(let j=0;j<count;j++){
        const a=TAU*(j+.41*(k%2))/count,r=profile(a,h);
        const z=wallHeight(a,h),x=cx+rx*r*cos(a),y=cy+ry*r*sin(a);
        const bed=bedding(x,y,elevation(x,y)+z);
        const split=(.5+.5*cos(14*a+phase[2]+.22*sin(z*.24)))**15;
        const slope=(profile(a+.006,h)-profile(a-.006,h))/.012;
        const gx=(cos(a)+slope/r*sin(a))/rx,gy=(sin(a)-slope/r*cos(a))/ry;
        const incidence=(-.32*gx+.82*gy)/Math.hypot(gx,gy);
        const varnish=.12*(.5+.5*cos(9*a+phase[2]+.16*sin(z*.28)))**3;
        const light=.88+.20*incidence+.10*bed.lip-.26*split-varnish-(bed.base<.23?.125:0)
          +.045*cos(3.41*z+8.2*a)*sin(2.15*z-11.7*a);
        if(upper){
          const n=(j+1)%count,A=lower[j],B=lower[n],C=upper[j],D=upper[n];
          const center=A.map((v,q)=>(v+B[q]+C[q]+D[q])*.25);
          const u=A.map((v,q)=>(B[q]-v+D[q]-C[q])*.5),v=A.map((t,q)=>(C[q]-t+D[q]-B[q])*.5);
          detail.patch(center,u,v,shade(bedding(...center).col,light));
        }
        const width=Math.max(.56,pi*(rx+ry)/count*.96);
        const ledge=bed.lip*.47/Math.min(rx,ry);
        cliff(a,r+ledge,z-.42,width,width*.64,Math.max(.31,H/rings*.70),
          shade(bed.col,light*rand(.94,1.05)));
        if(chips(0,1)<.40){
          const rad=chips(.11,.35);
          cliff(a+chips(-.35,.35)*TAU/count,r+ledge+width*.49/Math.min(rx,ry),z-.37+chips(-.20,.20),
            rad*1.65,rad,rad*chips(.48,1.25),shade(bed.col,light*chips(.63,1.22)));
        }
      }
      if(upper)lower=upper;
    }
    yield;
    for(let i=0;i<rx*ry*.7;i++){
      const a=rand(0,TAU),r=rand(.96,1.37),s=rand(.22,1.42);
      const col=shade(strata[2+i%4],rand(.76,1.12)),x=cx+rx*r*cos(a),y=cy+ry*r*sin(a);
      cliff(a,r,0,s*1.27,s,s*.84,col);detail.clast(x,y,elevation(x,y),1.46*s,1.17*s,s,a,col);
    }
    yield;
    for(let i=0;i<rx*ry*.8;i++){
      const a=rand(0,TAU),fraction=Math.sqrt(rand(0,1)),r=fraction*profile(a,1);
      const h=H+(summit(a)-H)*smooth(fraction);
      const col=shade(strata[5],rand(.98,1.07));
      // The top ring meets the wall at its measured elevation.
      cliff(a,r,h-.54,1.35,1.28,.46,col);
    }
    function cap(a,f){
      const r=f*profile(a,1),x=cx+rx*r*cos(a),y=cy+ry*r*sin(a);
      return [x,y,elevation(x,y)+H+(summit(a)-H)*smooth(f)-.48];
    }
    const topRings=Math.max(4,Math.ceil(Math.max(rx,ry)/1.12));
    for(let k=0;k<topRings;k++){
      if(due())yield;
      const f=(k+.5)/topRings,n=Math.max(8,Math.ceil(count*f*1.35));
      for(let j=0;j<n;j++){
        const a=TAU*(j+.5)/n;
        const p=cap(a,f),l=cap(a-pi/n,f),r=cap(a+pi/n,f),inner=cap(a,f-.5/topRings),outer=cap(a,f+.5/topRings);
        detail.patch(p,r.map((v,q)=>v-l[q]),outer.map((v,q)=>v-inner[q]),shade(bedding(...p).col,1.06));
      }
    }
  }
  const formations=[[48,67,16,13,28],[57,75,10,9,36],[38,86,8,7,17],[-42,73,18,16,22],
    [-55,83,10,9,32],[-61,86,7,8,39],[-85,69,11,12,16],[-18,183,25,16,24],
    [17,206,16,13,35],[28,207,8,7,46],[79,151,28,21,24],[96,155,15,12,34],
    [-100,248,53,28,28],[-159,210,35,23,37],[-47,280,50,24,18],[92,290,51,32,28],
    [176,200,53,27,41],[-218,102,25,30,35],[-204,28,26,21,20],[-156,-90,26,20,27],
    [-80,-125,29,25,35],[30,-130,34,21,23],[95,-43,26,25,30],[137,36,32,24,24]];
  function fitsOutcrop(x,y,rx,ry){
    // Check the whole irregular footprint against the centre line before placing it.
    if(route.nearest(x,y).d<Math.max(rx,ry)*1.6+10)return false;
    return route.points.every(p=>((p[0]-x)/(1.65*rx+21))**2+((p[1]-y)/(1.65*ry+21))**2>1);
  }
  for(const m of formations)if(fitsOutcrop(...m))yield* mesa(...m);
  // Distant outcrops punctuate the open sections of the long route.
  yield 'Distant outcrops';
  for(let s=120;s<route.length;s+=148){
    const p=route.at(s),off=rand(65,118)*(rand(0,1)>.5?1:-1),x=p.x+p.nx*off,y=p.y+p.ny*off;
    if(woods(x,y)>.4||route.nearest(x,y).d<30)continue;
    const rx=rand(8,19),ry=rand(7,14),height=rand(12,33);
    if(fitsOutcrop(x,y,rx,ry))yield* mesa(x,y,rx,ry,height);
  }
  // Weathered fragments get smaller and less red towards the toes of the debris fans.
  const rubble=random(73418),sage=rgb('777650'),straw=rgb('b49d68');
  for(const f of route.talus.formations){
    if(due())yield;
    const count=Math.floor(f.rx*f.ry*.95);
    for(let i=0;i<count;i++){
      const a=rubble(0,TAU),r=.89+2.10*Math.sqrt(rubble(0,1));
      const x=f.x+cos(a)*r*f.rx,y=f.y+sin(a)*r*f.ry,near=route.nearest(x,y);
      if(near.d<7.5)continue;
      const z=route.surface(x,y,near),mix=smooth((r-1)/1.9),base=bedding(x,y,z).col,soil=groundColor(x,y);
      const c=base.map((v,k)=>v+(soil[k]-v)*mix*.80);
      const b=rubble(.09,.78)*(1.32-.57*mix);
      const h=b*rubble(.40,.92),col=shade(c,rubble(.72,1.09));
      land.add(x,y,z+b*.04,b*1.38,b,h,col,a,.99,8,0,0,43);
      detail.clast(x,y,z,b*1.53,b*1.15,h*1.38,a,col);
    }
  }
  yield 'Debris fans';
  for(let i=0;i<16500;i++){
    if(due())yield;
    const x=rubble(-465,249),y=rubble(-800,-140);
    const patch=sin(x*.058-y*.026)+.65*cos(y*.074+x*.018);
    if(patch<.05||route.pavementDistance(x,y)<=0)continue;
    const z=route.surface(x,y),size=rubble(.28,1.08)*(1+.20*patch);
    for(let j=0;j<7;j++){
      const a=rubble(0,TAU),r=rubble(.08,.72)*size;
      land.add(x+cos(a)*r,y+sin(a)*r,z+size*.28,size*.35,size*.29,size*rubble(.21,.41),
        shade(j===3?straw:sage,rubble(.75,1.12)),a,.97);
    }
  }
  const shadow=rgb('554936');
  function obstacle(x,y,r,top,bottom=route.surface(x,y)){
    const key=Math.floor(x/20)+','+Math.floor(y/20);
    if(!route.obstacles.has(key))route.obstacles.set(key,[]);
    route.obstacles.get(key).push({x,y,r,bottom,top});
  }
  // Roadside cacti are drawn from the desert templates of the open country
  // (ribbed saguaros, chollas, prickly pears), placed once those exist.
  const roadsideCacti=[],cactusRandom=random(6203);
  function cactus(x,y,h){
    rand(.37,.59);rand(.37,.59); // keeps the shared random stream as it was
    const pick=cactusRandom(0,1),a=cactusRandom(0,TAU);
    const [type,scale]=pick<.55?['saguaro',cactusRandom(2.6,6.8)/10]:pick<.78?['cholla',cactusRandom(1.0,2.0)]:['pricklyPear',cactusRandom(.8,1.5)];
    const variant=cactusRandom(0,1);
    if(!route.plantable(x,y)||coolRoadside(x,y))return;
    const z=elevation(x,y);
    roadsideCacti.push({type,x,y,z,scale,c:Math.cos(a),s:Math.sin(a),pick:variant});
    // A saguaro stops the car; low chollas and prickly pears are driven over.
    if(type==='saguaro')obstacle(x,y,Math.max(.25,5.2*scale*.1),z+10*scale,z);
    const r=h*.066;
    floor(x+.15*h,y-.26*h,-.07,r*1.4,h*.36,.02,shadow,.5,.56,3);
  }
  yield 'Growing the forests';
  const forest=makeForest();
  land.forest=forest;
  function plant(type,x,y,h){
    const base=route.surface(x,y);
    forest.plant(type,x,y,base,h);
    // Trees on the shrine's lane and forecourt are taken out once the
    // understory has grown around them, so every other tree keeps its draw.
    if(!route.plantable(x,y)){forest.trees.at(-1).cleared=true;return}
    obstacle(x,y,h*(type.startsWith('palm')?.023:.034),base+h,base);
    const spread=type.startsWith('palm')?.15:type==='pine'?.19:.25;
    floor(x+h*.14,y-h*.36,.026,h*spread,h*.39,.046,shade(shadow,.72),.31,.68,7);
    for(let i=0;i<5;i++){
      const a=i*2.40,r=h*spread*.81;
      floor(x+h*.21+cos(a)*r,y-h*.65+sin(a)*r,.030,h*spread*.58,h*spread*.77,.035,
        shade(shadow,.78),a,.49,7);
    }
  }
  for(let s=0;s<route.length;s+=2.2){
    if(due())yield;
    const p=route.at(s);
    for(const side of [-1,1]){
      const off=side*rand(4.42,105),x=p.x+p.nx*off,y=p.y+p.ny*off,w=woods(x,y);
      if(route.pavementDistance(x,y)<=0)continue;
      if(rand(0,1)<w*.87){
        plant(rand(0,1)<.27?'umbrella':'pine',x,y,rand(6,16));
        continue;
      }
      const r=rand(.22,.96);
      if(w<.18&&rand(0,1)<.08)cactus(x,y,rand(1.7,3.8));
      else if(rand(0,1)<.36)located(x,y,.02,r,r*.75,r*.46,shade(rgb('a67a5e'),rand(.77,1.14)),rand(0,pi));
      else for(let j=0;j<7;j++){
        const a=rand(0,TAU);
        located(x+r*.71*cos(a),y+r*.71*sin(a),r*.3,r*.48,r*.36,r*rand(.32,.68),shade(rgb('777c55'),rand(.77,1.16)));
      }
    }
  }
  for(let s=0;s<route.length;s+=20){
    const p=route.at(s);
    for(const off of [-5.45,5.45]){
      const x=p.x+p.nx*off,y=p.y+p.ny*off,z0=route.surface(x,y);
      if(route.clearance(route.roads[0],x,y)<1.9)continue;
      for(let z=.03;z<.81;z+=.083)land.add(x,y,z0+z,.076,.067,.083,rgb(z<.54||z>.74?'e2d2b2':'454142'));
      land.add(x,y-.05,z0+.65,.051,.035,.038,rgb('e4914d'));
    }
  }
  // Ragged forest edges, mature stands and pockets of young growth between roads.
  for(const [cx,cy,rx,ry] of groves){
    for(let i=0;i<630;i++){
      if(due())yield;
      const a=rand(0,TAU),r=Math.sqrt(rand(0,1));
      const x=cx+rx*r*cos(a),y=cy+ry*r*sin(a);
      const clearing=.55+.23*sin(x*.047+y*.032)+.19*cos(y*.074-x*.015);
      if(rand(0,1)>clearing||route.pavementDistance(x,y)<=0||inTown(x,y))continue;
      plant(i%7===0?'olive':i%4===0?'umbrella':'pine',x,y,rand(3.2,15.4));
    }
  }
  yield 'Raising Valle del Granito';
  yield* addGraniteValley(land,route.surface,route,detail,groundColor);
  yield* addValleyForest(land,route,elevation);

  yield 'Building Puerto Sol and the fields';
  yield* populateZones(land,route,elevation,plant);
  yield 'Planting the undergrowth';
  yield* addUnderstory(forest,route,woods,slopes);
  yield* addMesaHabitat(forest,route,slopes);
  yield* addCoastalPlants(forest,route,slopes,plant);
  yield 'Pine slope and autumn wood';
  yield* addPinarSlope(land,route,slopes,obstacle);
  yield* addIndianSummer(land,route,slopes,obstacle);
  yield* addBirchSwamp(land,route,slopes,obstacle,side.lanes);
  yield 'Fields and morning mist';
  yield* addMistAndFields(land,route,elevation);
  yield 'Carving the sea cliffs';
  const cliffTops=yield* addCliffRock(land,route,{height:elevation,detail});
  yield 'Red rock around the Arco Rojo';
  const sandstone=yield* addSandstone(land,route,{height:elevation,detail});
  yield 'La Grieta';
  yield* addRift(land,route,obstacle,detail);
  yield 'Volcán Tizón';
  yield* addVolcano(land,route,{height:elevation,tint:(x,y)=>groundTint(x,y,route),detail,obstacle,forest});
  for(const tile of detail.tiles.values())tile.records=new Float32Array(tile.records);
  // Everything between the authored regions is open country, grown cell by cell.
  yield 'Cacti, cherries and wild flowers';
  const wildModels=Object.assign(yield* addWildFloraSteps(forest.models),forest.index),fans=route.talus.formations;
  for(const {type,pick,...t} of roadsideCacti){
    const made=wildModels[type];
    forest.trees.push({...t,model:made[Math.floor(pick*made.length)],tint:(.88+.2*pick)*(type==='saguaro'?1:-1)});
  }
  forest.fell(route.obstacles,t=>t.cleared,{under:()=>false});
  yield;
  sandstone.plant(forest,wildModels);
  yield 'The shrine in the cherry valley';
  yield* addShrine(land,route,{forest,models:wildModels,obstacle,floor,slopes});
  yield 'Open country';
  const authored=(x,y)=>{
    if(ridge(x,y)>4||valleyCoverage(x,y)>.57||inFarmland(x,y)||townscapeAt(x,y))return 1;
    const shrineWoods=route.shrine.cover(x,y);
    if(shrineWoods>.999)return 1;
    if(mesaValley(x,y)>.05||groveDensity(x,y)>.1||duneField(x,y)>.05||pinarCover(x,y)>.05||autumnCover(x,y)>.02||birchCover(x,y)>.02)return 1;
    // Mesas and the debris fans around them.
    for(const f of fans)if(((x-f.x)/f.rx)**2+((y-f.y)/f.ry)**2<10.5)return 1;
    return Math.max(smooth(valleyCoverage(x,y)/.57),shrineWoods,volcanoAuthored(x,y),cliffAuthored(x,y),route.castle.cover(x,y),route.harbour.cover(x,y),sandstone.authored(x,y),watersCover(x,y),cortijoCover(x,y));
  };
  // The original road bounds set the climate transition in the backcountry.
  route.wilds=makeWilds({route,models:wildModels,surface:route.surface,slopes,authored,
    roads:route.roads.filter(r=>!r.lane&&r!==shrineRoad),lanes:side.lanes,
    habitat:(x,y)=>forestHabitat(x,y,woods(x,y))>.45?'pines':null});
  yield 'Pines and rails on the clifftop';
  yield* addCliffLife(land,route,{forest,models:wildModels,obstacle,floor,slopes,tops:cliffTops});
  yield* clearSideRoads(land,route,side.lanes);
  yield* paintSideRoads(land,route,side.lanes,{elevation,slopes,tint:(x,y)=>groundTint(x,y,route)});
  yield 'Castillo del Espliego';
  yield* addCastle(land,route,{forest,obstacle,floor,slopes,elevation,tint:(x,y)=>groundTint(x,y,route)});
  yield 'Puerto del Faro';
  yield* addHarbour(land,route,{forest,obstacle,elevation});
  yield 'Rivers and lakes';
  yield* addInlandWaters(land,route,{forest,models:wildModels,obstacle,floor,slopes,elevation,tint:(x,y)=>groundTint(x,y,route)});
  // The shrubs, oaks and small plants of the heath (heath-flora.js) come after every other
  // template, so that no other template's number moves; the open country grows them.
  yield* addHeathFloraSteps(forest.models,wildModels);
  yield 'Cortijo del Romero';
  yield* addCortijo(land,route,{height:elevation,obstacle,forest});
  // Every crown gets clumps, inner shade and fine near leaves (foliage.js).
  // Palms, cherries, maples and the conifers of the shrine keep their fronds, clouds and tiers.
  const keepShape=new Set(['palm','palmFan','palmClump','cherry','momiji','momijiRed','sugi','cypress','snowFir']
    .flatMap(name=>wildModels[name]??[]));
  forest.nearLeaves=yield* refineTemplates(forest.models,{keepShape});
  route.hideLanes(false);
  yield* addRoadsideLandscape(forest,route,{slopes,obstacle});
  return land;
}
export function makeLandscape(route){
  const steps=landscapeSteps(route);
  for(;;){const r=steps.next();if(r.done)return r.value}
}


// Rebuild a camera-near patch on an absolute lattice. The same coordinates always
// produce the same ground, even kilometres beyond the authored forest sections.
export const groundLattice={side:96,step:12,sigma:9.3,snap:96};
// The colour of the bare ground at a place: soil, forest floor, biome, beach and town gravel.
export function groundTint(x,y,route){
  const w=Math.max(woods(x,y),pinarCover(x,y));
  const light=.94+.045*Math.sin(x*.053+y*.019)+.032*Math.cos(y*.069-x*.036);
  let c=shade(soilColor(x,y,w),light);
  const humus=route?.forestFloor?.(x,y)??0;
  if(humus)c=c.map((v,k)=>v+([.40,.34,.25][k]*light-v)*humus*.76);
  // Open country takes the soil of its biome: red sand, pale stone, snow.
  if(route?.wilds)c=route.wilds.soil(x,y,c);
  c=graniteTint(x,y,c);
  // The autumn wood lies on a floor of fallen leaves.
  c=litterTint(x,y,c,light);
  c=birchTint(x,y,c,light);
  // The bare cone of the volcano: scoria, ash, rust-red rim, sulphur in the crater.
  c=riftTint(x,y,volcanoTint(x,y,c,light),light);
  const shore=shoreline(y)-x,sea=shore<0;
  if(shore<75){
    const water=[.45,.39,.28];
    const target=sea?water:[.85,.75,.56];
    const blend=(1-smooth((shore-40)/35))*(sea?1:cliffSand(y));
    c=c.map((v,k)=>v+(target[k]*light-v)*blend);
  }
  c=cliffTint(x,y,c,light);
  const gravel=Math.max(townGravel(x,y),townscapePaving(x,y));
  if(gravel>0)c=c.map((v,k)=>v+([.59,.53,.46][k]*light-v)*gravel);
  const raked=route?.shrine?.gravel(x,y)??0;
  if(raked>0)c=c.map((v,k)=>v+([.74,.72,.67][k]*light-v)*raked);
  return c;
}
export function makeGround(cx,cy,route){
  const {side,step,sigma}=groundLattice,half=side/2,cloud=new Cloud(side*side);
  // A sample depends only on its place, so a lattice that has moved on keeps
  // the samples it shares with the one before and computes the new strip.
  const last=route?.lastGround,di=last?(cx-last.cx)/step:0,dj=last?(cy-last.cy)/step:0;
  const shared=last&&Number.isInteger(di)&&Number.isInteger(dj);
  for(let j=-half;j<half;j++)for(let i=-half;i<half;i++){
    const pi=i+di,pj=j+dj;
    if(shared&&pi>=-half&&pi<half&&pj>=-half&&pj<half){
      const from=15*((pj+half)*side+pi+half);
      cloud.data.set(last.data.subarray(from,from+15),15*cloud.count++);
      continue;
    }
    const x=cx+i*step,y=cy+j*step;
    let c=groundTint(x,y,route);
    // The ground lattice continues below the water down to the bed.
    const shore=cliffShore(x,y,shoreline(y)-x),sea=shore<0;
    const uplift=route?.talus.rise(x,y)??0;
    let z=elevation(x,y),g=slopes(x,y);
    if(!sea&&uplift>.005){
      z=route.surface(x,y);
      g=[(route.surface(x+.5,y)-route.surface(x-.5,y)),(route.surface(x,y+.5)-route.surface(x,y-.5))];
      const warmth=smooth((z-elevation(x,y))/4)*.69;
      c=c.map((v,k)=>v+(bedding(x,y,z).col[k]-v)*warmth);
    }
    const coarseOpacity=.99*(1-smooth(valleyCoverage(x,y)))*(1-(route?.castle?.skin(x,y)??0));
    // A steep face (the slip face of a dune) is narrower than the lattice is wide: its sample takes the
    // fall across its own cell and a disc long enough along the fall line to cover the cell on the map,
    // or the face stands open from the air and from the far side of a hollow.
    let long=sigma,turn=0;
    const steep=Math.hypot(g[0],g[1]);
    if(steep>.6){
      const ux=g[0]/steep*step/2,uy=g[1]/steep*step/2,height=uplift>.005?route.surface:elevation;
      const k=Math.max(.6,(height(x+ux,y+uy)-height(x-ux,y-uy))/step)/steep;
      g=[g[0]*k,g[1]*k];long=sigma*Math.hypot(1,g[0],g[1]);turn=Math.atan2(g[1],g[0]);
    }
    cloud.add(x,y,z-.20,long,sigma,.105,c,turn,coarseOpacity,2,...g,duneField(x,y)>.01?104:shore>65?10:17);
  }
  if(route)route.lastGround={cx,cy,data:cloud.data};
  return cloud;
}
