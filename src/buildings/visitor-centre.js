// The Centro de Visitantes of the Volcán Tizón: the interpretation centre of the volcano on
// the fan of old flows below its breach (volcano.js), where the finca stood. A low, long
// building of dark basalt and timber with a tall hall clad in weathering steel between its
// two wings; the hall and the wings are glazed full height towards the cone, and a timber
// terrace with a viewing prow runs along that side. In front, on the side of the road, a
// paved forecourt with the entrance under a canopy, flags, a garden of lava rock and the
// name on the wall; a retaining wall with steps and a ramp leads down to the car park, which
// a short paved road joins to the loop road (side-roads.js).
//
// Like the houses of the old town (README "Häuser bauen") it is built from boxes (kit.js):
// large ones for walls, slabs and roofs, small ones for what the eye reads (mullions, rails,
// letters, furniture); soft splats only for plants. Behind the glass stand the rooms: the
// exhibition with a section of the volcano, the hall with a model of the cone and the desk,
// the café with its tables and the shop; they carry the room material (house-shader.js), dim
// by day and lit in their lamps' colours at dusk. Lamps on posts and bollards light up then.
//
// The building stands in the way of the lava. All its parts are one structure of the rain
// shelters (route.rainShelters, sixth entry visitorCentre.group): the lava brings it down as a
// whole (eruption.js, meteor.js fell), a meteor or the tornado as well, and the healing wave
// raises it again; the lava store brings it down again after a reload. Walls, posts, cars and
// trees stop the car (obstacles); the car park is paved for the physics and grows no grass
// (visitorPaving, as route.yosemitePaved).
//
// The ground: visitorTerrace levels a rectangle of the fan in two terraces, the car park and,
// 0.96 m higher behind the retaining wall, the forecourt, the building and its terrace; its
// edges fade into the fan over 10 m and stay clear of every road (world.js naturalElevation).
// The frame of the site: u along the building from west-north-west to east-south-east, v
// across it towards the crater, in metres from the middle of the building.
import {rgb,shade,random,TAU} from '../cloud.js';
import {smooth} from '../regions.js';
import {isBox} from '../engine/splat-format.js';
import {M} from '../materials.js';
import {makeFrame,lettering,textWidth,FAR,NEAR,CLOSE,STONE,PLANKS,FLAGS,PLASTER} from './kit.js';
import {roomCode} from './house-shader.js';
import {makeTrafficModel,trafficHeights,trafficTypeNames} from '../traffic-cars.js';
import {due} from '../engine/steps.js';

// The middle of the building, and the crater it looks at (volcano.js volcanoSite).
const site={x:-975,y:-145},crater=[-840,240];
const angle=Math.atan2(crater[1]-site.y,crater[0]-site.x)-Math.PI/2;
const U=[Math.cos(angle),Math.sin(angle)],V=[-U[1],U[0]];
export const siteAt=(u,v)=>[site.x+U[0]*u+V[0]*v,site.y+U[1]*u+V[1]*v];
export const siteOf=(x,y)=>{const dx=x-site.x,dy=y-site.y;return [dx*U[0]+dy*U[1],dx*V[0]+dy*V[1]]};
export const visitorCentre={name:'Centro de Visitantes',type:'Visitor centre',color:'#9a5634',x:site.x,y:site.y,angle,group:2};

// The levelled ground: lower (the car park) south of the retaining wall at v = wall, upper
// north of it; fading into the fan over `fade` metres.
const pad={u0:-26,u1:19,v0:-38,v1:20,wall:-15.9,fade:10,ease:22};
// The two retaining wall faces, the car park's rows (v) and its asphalt (u).
const wallV=[-16.2,-15.6],foot=[-19.4,-16.2],north=[-24.4,-19.4],aisle=[-30.4,-24.4],south=[-35.4,-30.4],lotU=[-26,16];
// The access road comes up from the loop road along u = -5 and ends in the car park
// (side-roads.js; the first point is moved onto the loop road).
const laneU=-5;
export const visitorAccess=[siteAt(laneU+1,-88),siteAt(laneU,-60),siteAt(laneU,-29.5)];
export const visitorLane='Acceso al Centro de Visitantes';
const step=.96;

// The world rectangle round a rectangle of the frame.
function bounds(u0,u1,v0,v1,grow=0){
  const c=[siteAt(u0,v0),siteAt(u1,v0),siteAt(u0,v1),siteAt(u1,v1)];
  return [Math.min(...c.map(p=>p[0]))-grow,Math.min(...c.map(p=>p[1]))-grow,Math.max(...c.map(p=>p[0]))+grow,Math.max(...c.map(p=>p[1]))+grow];
}
const padBox=bounds(pad.u0,pad.u1,pad.v0,pad.v1,pad.ease+1);
const outside=(box,x,y)=>x<box[0]||x>box[2]||y<box[1]||y>box[3];
// Distance from (u,v) to a rectangle of the frame (0 inside).
const off=(u,v,u0,u1,v0,v1)=>Math.hypot(Math.max(u0-u,0,u-u1),Math.max(v0-v,0,v-v1));

// The heights of the two levels, from the natural ground: the car park a little below the
// middle height of its ground (the access road comes up from below), the upper level one
// flight of six steps higher.
let levels=null;
function levelsOf(ground){
  if(levels)return levels;
  const z=[];
  for(let v=-34;v<=-18;v+=2)for(let u=lotU[0]+1;u<=lotU[1]-1;u+=3)z.push(ground(...siteAt(u,v)));
  z.sort((a,b)=>a-b);
  const lot=Math.round(z[Math.floor(z.length*.3)]*20)/20;
  return levels={lot,upper:lot+step};
}
export const visitorLevels=()=>levels;
// The ground z at (x,y) with the site levelled into it, fading out over `fade` metres.
// ground(x,y): the natural ground without the site, to find the levels. The natural ground
// takes the site with the short fade; the graded ground takes it again with a long one, so
// that the access road eases onto the level of the car park.
export function visitorTerrace(x,y,z,ground,fade=pad.fade){
  if(outside(padBox,x,y))return z;
  const [u,v]=siteOf(x,y),out=off(u,v,pad.u0,pad.u1,pad.v0,pad.v1);
  if(out>=fade)return z;
  const {lot,upper}=levelsOf(ground);
  // Behind the retaining wall the step is sharp; beyond the ends of the wall it widens to a bank.
  const level=lot+(upper-lot)*smooth((v-pad.wall)/(.4+3*out)+.5);
  return z+(level-z)*(1-smooth(out/fade));
}
// Paved ground (1) and the rest (0): the car park, the forecourt, the building and its terrace.
const pavedBox=bounds(-27,20,-36,20,1);
export function visitorPaving(x,y){
  if(outside(pavedBox,x,y))return 0;
  const [u,v]=siteOf(x,y);
  const d=Math.min(off(u,v,lotU[0],lotU[1],south[0],foot[1]),off(u,v,lotU[0],19,foot[0],foot[1]),
    off(u,v,-21.5,19,wallV[0],14),off(u,v,-4,4,14,19.5));
  return 1-smooth(d/.6);
}
// The built ground, kept clear of the forest and the open country's plants (volcano.js).
const coverBox=bounds(-30,23,-42,24,9);
export function visitorCover(x,y){
  if(outside(coverBox,x,y))return 0;
  const [u,v]=siteOf(x,y);
  return 1-smooth(off(u,v,-30,23,-42,24)/8);
}
// Where no tree grows: the built ground and a fan of open ground from the terrace towards
// the crater, so that the cone shows over the lower flanks; its edges wander.
const viewBox=bounds(-60,60,-42,150,10);
export function visitorClearing(x,y){
  if(outside(viewBox,x,y))return 0;
  const [u,v]=siteOf(x,y),along=v-18;
  let view=0;
  if(along>-6&&along<140){
    const width=(10+.36*Math.max(0,along))*(1+.18*Math.sin(along*.09+1.3)+.1*Math.sin(u*.21));
    view=(1-smooth((Math.abs(u+.04*along)-width)/9))*(1-smooth((along-95)/40));
  }
  return Math.max(visitorCover(x,y),view);
}

// ---- Building ----------------------------------------------------------------------------
const C={
  basalt:rgb('6a645e'),dark:rgb('4f4a46'),corten:rgb('a65d37'),timber:rgb('b08656'),steel:rgb('34383b'),
  concrete:rgb('b4aea3'),paving:rgb('aaa398'),deck:rgb('a07c55'),glass:rgb('2a2f33'),asphalt:rgb('5a5752'),
  line:rgb('e9e6dd'),kerb:rgb('aaa69d'),sedum:rgb('8d8a58'),roof:rgb('464a4c'),picon:rgb('4a3a33')
};
const hall={u0:-6,u1:6,v0:-7.5,v1:7.5,top:7.3},wing={v0:-6.5,v1:6.5,top:4.2},west=-19,east=17,floor=.15,T=.4;

// Builds the centre on the land (cloud). route: rainShelters, obstacles, roads (the access
// road for the sign at its end); height(x,y): the world's ground; obstacle(x,y,r,top,bottom); forest
// {trees,understory,index}; detail: the rock of the near ground (clast). Returns its record.
export function* addVisitorCentre(land,route,{height,obstacle,forest,detail}){
  const first=land.count,rand=random(52417);
  const {lot,upper}=visitorLevels()??{lot:height(...siteAt(-15,-27)),upper:height(...siteAt(-10,-10))};
  const g=makeFrame(land,siteAt(0,0),angle,upper),c=makeFrame(land,siteAt(0,0),angle,lot);
  const at=(u,v)=>siteAt(u,v),pin=(u,v,r,top)=>obstacle(...at(u,v),r,top);
  const lamps=[],code=(o={})=>roomCode(o),lampCode=(tone=1)=>roomCode({tone,lit:true,lamp:true});

  // Nothing of the forest stands on the site or in the view, nor its undergrowth on the site.
  // (The felled trees take their trunks with them, in the view as on the site.)
  const site=it=>visitorCover(it.x,it.y)>=.5;
  forest.fell(route.obstacles,t=>visitorClearing(t.x,t.y)>=.5,{under:site,solids:site});

  // ---- The car park (lower level) ----
  // Asphalt as the roads have it, flat splats in rows round the mouth of the access road: they
  // take the light of lamps and headlights one by one, and the lava lifts them as it does the
  // roads. The footway along the retaining wall a kerb higher, white lines between the bays,
  // two bays for the disabled.
  const tar=(u0,u1,v0,v1)=>{
    for(let v=v0+.31;v<v1;v+=.62)for(let u=u0+.45;u<u1;u+=.9)
      c.soft(Math.min(u1-.3,u+rand(-.04,.04)),v+rand(-.03,.03),.002,.86,.52,.021,shade(C.asphalt,(.98+.03*Math.sin(u*.19+v*.07))*rand(.95,1.05)),.98,4,M.asphalt);
  };
  tar(lotU[0],lotU[1],aisle[0],north[1]);
  tar(lotU[0],laneU-3.2,south[0],south[1]);tar(laneU+3.2,lotU[1],south[0],south[1]);
  c.slab(lotU[0],19,foot[0],foot[1],-.3,.14,C.concrete,{layer:8,material:FLAGS.material});
  c.slab(lotU[0]-.15,19,foot[0]-.15,foot[0]+.02,-.3,.16,C.kerb,NEAR);
  for(const [u0,u1] of [[lotU[0],laneU-3.2],[laneU+3.2,lotU[1]]]){if(due())yield;c.slab(u0,u1,south[0]-.15,south[0],-.3,.15,C.kerb,NEAR);}
  c.slab(lotU[0]-.15,lotU[0],south[0],north[1],-.3,.15,C.kerb,NEAR);c.slab(lotU[1],lotU[1]+.15,south[0],north[1],-.3,.15,C.kerb,NEAR);
  const line=(u,v0,v1)=>c.slab(u-.06,u+.06,v0,v1,.03,.042,C.line,NEAR);
  for(let k=0;k<=16;k++){if(due())yield;line(-25+2.5*k,north[0]+.25,north[1]-.2);}
  for(const u0 of [-25,0]){if(due())yield;for(let k=0;k<=6;k++){if(due())yield;line(u0+2.5*k,south[0]+.2,south[1]-.25);}}
  c.slab(10.08,14.92,north[0]+.25,north[1]-.2,.03,.038,rgb('3f6fa8'),NEAR);
  // The arrows on the aisle: in at the mouth, round to both sides.
  for(const s of [-1,1]){if(due())yield;
    c.slab(laneU+s*4-.8,laneU+s*4+.8,(aisle[0]+aisle[1])/2-.07,(aisle[0]+aisle[1])/2+.07,.03,.042,C.line,CLOSE);
    c.free([laneU+s*4+s*.85,(aisle[0]+aisle[1])/2+.22,.036],[.35,.06,.006],[s,1,0],[0,0,1],C.line,CLOSE);
    c.free([laneU+s*4+s*.85,(aisle[0]+aisle[1])/2-.22,.036],[.35,.06,.006],[s,-1,0],[0,0,1],C.line,CLOSE);
  }
  // Parked cars, in a few of the bays: the same vehicles as the traffic (traffic-cars.js).
  const paints=['e8e6e0','9aa0a3','a83a2e','2f4566','1f2124','c9b27a'].map(rgb);
  const kinds=['saloon','estate','mini','jeep','van','pickup'];
  const cars=[[-17.5,1,1],[-10,1,-1],[-7.5,1,1],[5,1,1],[-20,-1,-1],[7.5,-1,1]],carsFrom=land.count;
  cars.forEach(([u0,row,face],k)=>{
    const u=u0+1.25,v=row>0?(north[0]+north[1])/2+.15:(south[0]+south[1])/2-.15;
    const type=kinds[k%kinds.length];
    parkedCar(land,at(u,v),lot,face*row,type,paints[k%paints.length]);
    for(const dv of [-1.35,0,1.35])pin(u,v+dv,1,lot+trafficHeights[trafficTypeNames.indexOf(type)]);
  });
  const carSplats=land.count-carsFrom;
  // The verge south of the car park: lava rock and low plants between the bays and the fan.
  for(let u=lotU[0]+1;u<lotU[1];u+=1.7){if(due())yield;
    if(Math.abs(u-laneU)<6)continue;
    const v=south[0]-1.3+rand(-.5,.5),[x,y]=at(u,v);
    if(rand(0,1)<.5)detail?.clast(x,y,lot-.1,rand(.35,.7),rand(.3,.55),rand(.25,.45),rand(0,TAU),shade(C.dark,rand(.75,1.05)));
    else shrub(c,rand,u,v,0,rand(.5,.9));
  }

  // ---- Retaining wall, steps and ramp ----
  // The wall of basalt between the two levels, a seat high over the forecourt; it is open
  // for the steps in the middle and the top of the ramp.
  const wallTop=step+.45;
  const gaps=[[-2.6,2.6],[3.6,5.2]];
  const pieces=[];let from=pad.u0;
  for(const [a,b] of gaps){if(due())yield;pieces.push([from,a]);from=b}
  pieces.push([from,pad.u1]);
  // (In pieces of at most 3.5 m: lamps and headlights light a box as a whole.)
  for(const [a,b] of pieces){if(due())yield;
    const n=Math.ceil((b-a)/3.5);
    for(let k=0;k<n;k++){if(due())yield;c.slab(a+(b-a)*k/n,a+(b-a)*(k+1)/n,wallV[0],wallV[1],-.4,wallTop,shade(C.basalt,rand(.97,1.02)),STONE);}
    c.slab(a-.03,b+.03,wallV[0]-.04,wallV[1]+.04,wallTop,wallTop+.07,C.concrete,NEAR);
  }
  // Six steps from the footway up to the forecourt in the gap of the wall, each a block
  // running back under the next.
  for(let k=0;k<6;k++){if(due())yield;
    const z=.14+(step-.14)*(k+1)/6,w=2.6+.006*(k%2);
    c.slab(-w,w,wallV[1]-.33*(6-k),wallV[1],-.3,z,shade(C.concrete,1-.015*k),{layer:8,material:FLAGS.material});
  }
  // The ramp: from the footway at its east end up along the wall to the forecourt.
  {
    const u0=4.4,u1=17.4,v0=wallV[0]-1.6,v1=wallV[0],len=Math.hypot(u1-u0,step-.14),tilt=(step-.14)/(u1-u0);
    const n=[tilt/Math.hypot(1,tilt),0,1/Math.hypot(1,tilt)];
    c.free([(u0+u1)/2,(v0+v1)/2,(step+.14)/2-.45],[len/2,(v1-v0)/2,.45],[-(u1-u0),0,step-.14],n,C.concrete,{layer:8,material:FLAGS.material});
    c.slab(gaps[1][0],gaps[1][1],v0,wallV[1]+.4,-.3,step,C.concrete,{layer:8,material:FLAGS.material});
    // A kerb and a handrail on posts along its open side.
    c.beam([u0,v0+.06,step+.06],[u1,v0+.06,.2],.12,.12,C.concrete,NEAR);
    for(let u=u0+.3;u<u1;u+=1.6){if(due())yield;const z=step-(step-.14)*(u-u0)/(u1-u0);c.slab(u-.025,u+.025,v0+.04,v0+.09,z,z+.92,C.steel,NEAR)}
    c.beam([u0+.3,v0+.065,step+.92],[u1-.3,v0+.065,.14+.92+(step-.14)*.3/(u1-u0)],.05,.04,C.timber,NEAR);
    for(let u=u0;u<=u1;u+=.8){if(due())yield;pin(u,v0-.2,.35,upper+.15);}
  }
  for(let u=pad.u0;u<=pad.u1+.01;u+=.75){if(due())yield;if(!(u>-2.8&&u<2.8)&&!(u>4&&u<17.6))pin(u,wallV[0]-.3,.35,upper+.15);}
  for(let u=-2.6;u<=2.61;u+=.65){if(due())yield;pin(u,wallV[1]-2.25,.35,upper+.15);}

  // ---- Forecourt (upper level) ----
  const pave=(u0,u1,v0,v1)=>g.slab(u0,u1,v0,v1,-.3,.03,shade(C.paving,rand(.97,1.03)),{layer:8,material:FLAGS.material});
  pave(-21.5,19,wallV[1],hall.v0);pave(-21.5,west,hall.v0,wing.v1);pave(east,19,hall.v0,wing.v1);
  pave(west,hall.u0,hall.v0,wing.v0);pave(hall.u1,east,hall.v0,wing.v0);

  // ---- The building ----
  const R=code({tone:1,lit:true,open:true}),Rcafe=code({tone:0,lit:true,open:true});
  const room=(m,layer=15)=>({layer,material:m});
  // Floor slab under everything, a plinth of dark basalt round its foot.
  g.slab(west,east,wing.v0,wing.v1,-.35,floor,shade(C.dark,1),FAR);
  g.slab(hall.u0,hall.u1,hall.v0,hall.v1,-.35,floor,shade(C.dark,1.02),FAR);
  // The west wing: walls of basalt, glass to the crater.
  for(let k=0;k<4;k++){if(due())yield;g.slab(west+(hall.u0-west)*k/4,west+(hall.u0-west)*(k+1)/4,wing.v0,wing.v0+T,-.3,wing.top,C.basalt,STONE);}
  const windowWest={v0:-2.1,v1:2.1,z0:.9,z1:3.4};
  g.slab(west,west+T,wing.v0+T,windowWest.v0,-.3,wing.top,shade(C.basalt,.99),STONE);
  g.slab(west,west+T,windowWest.v1,wing.v1,-.3,wing.top,shade(C.basalt,.99),STONE);
  g.slab(west,west+T,windowWest.v0,windowWest.v1,-.3,windowWest.z0,shade(C.basalt,.99),STONE);
  g.slab(west,west+T,windowWest.v0,windowWest.v1,windowWest.z1,wing.top,shade(C.basalt,.99),STONE);
  // Its window to the west: a deep steel frame proud of the stone, one mullion.
  {
    const {v0,v1,z0,z1}=windowWest,u=west-.06;
    g.slab(u,west+.12,v0-.08,v0+.04,z0-.08,z1+.08,C.steel,NEAR);g.slab(u,west+.12,v1-.04,v1+.08,z0-.08,z1+.08,C.steel,NEAR);
    g.slab(u,west+.12,v0-.08,v1+.08,z1-.04,z1+.08,C.steel,NEAR);g.slab(u-.04,west+.12,v0-.08,v1+.08,z0-.1,z0+.02,C.steel,NEAR);
    g.slab(west+.1,west+.2,-.04,.04,z0,z1,C.glass,NEAR);
  }
  // The east wing: timber boards on the south with a band of windows into the café and shop,
  // basalt at the end.
  const band={u0:8,u1:15.6,z0:1,z1:2.7};
  g.slab(hall.u1,east,wing.v0,wing.v0+T,-.3,.45,C.dark,STONE);
  for(const [u0,u1,z0,z1] of [[hall.u1,band.u0,.45,wing.top],[band.u1,east,.45,wing.top],[band.u0,band.u1,.45,band.z0],[band.u0,band.u1,band.z1,wing.top]])
    {if(due())yield;g.slab(u0,u1,wing.v0,wing.v0+T,z0,z1,shade(C.timber,rand(.97,1.03)),PLANKS);}
  for(let k=0;k<=4;k++){if(due())yield;const u=band.u0+(band.u1-band.u0)*k/4;g.slab(u-.05,u+.05,wing.v0-.03,wing.v0+.12,band.z0,band.z1,C.steel,NEAR)}
  g.slab(band.u0-.05,band.u1+.05,wing.v0-.03,wing.v0+.12,band.z1-.05,band.z1+.04,C.steel,NEAR);
  g.slab(band.u0-.1,band.u1+.1,wing.v0-.12,wing.v0+.12,band.z0-.06,band.z0,C.steel,NEAR);
  g.slab(east-T,east,wing.v0+T,wing.v1,-.3,wing.top,shade(C.basalt,1.01),STONE);
  // The hall: weathering steel, its patina blotched and streaked (the plaster surface).
  const steelWall=(u0,u1,v0,v1,z0,z1)=>g.slab(u0,u1,v0,v1,z0,z1,shade(C.corten,rand(.97,1.03)),PLASTER);
  const door={u0:-3.6,u1:3.6,z1:3.3};
  steelWall(hall.u0,door.u0,hall.v0,hall.v0+T,-.3,hall.top);steelWall(door.u1,hall.u1,hall.v0,hall.v0+T,-.3,hall.top);
  steelWall(door.u0,door.u1,hall.v0,hall.v0+T,door.z1,hall.top);
  for(const [u0,u1] of [[hall.u0,hall.u0+T],[hall.u1-T,hall.u1]]){if(due())yield;
    steelWall(u0,u1,hall.v0+T,wing.v0+T,-.3,hall.top);steelWall(u0,u1,wing.v1-.2,hall.v1,-.3,hall.top);
    steelWall(u0,u1,wing.v0+T,wing.v1-.2,wing.top,hall.top);
  }
  // Standing seams on the steel, a metre apart.
  for(let u=hall.u0+.6;u<hall.u1-.3;u+=1.2){if(due())yield;if(u<door.u0-.1||u>door.u1+.1)g.slab(u-.02,u+.02,hall.v0-.03,hall.v0,-.2,hall.top,shade(C.corten,.85),NEAR);}
  for(let u=door.u0+.6;u<door.u1;u+=1.2){if(due())yield;g.slab(u-.02,u+.02,hall.v0-.03,hall.v0,door.z1+.15,hall.top,shade(C.corten,.85),NEAR);}
  for(const [uf,s] of [[hall.u0,-1],[hall.u1,1]]){if(due())yield;for(let v=hall.v0+.6;v<hall.v1;v+=1.2){if(due())yield;
    const z0=Math.abs(v)<wing.v1-.2?wing.top+.55:-.2;
    g.slab(uf+s*.03-.02,uf+s*.03+.02,v-.02,v+.02,z0,hall.top,shade(C.corten,.85),NEAR);
  }}
  // The entrance: a screen of glass with two pairs of sliding doors in the opening, under the canopy.
  {
    const v=hall.v0+.18;
    for(let k=0;k<=4;k++){if(due())yield;const u=door.u0+(door.u1-door.u0)*k/4;g.slab(u-.05,u+.05,v-.06,v+.06,floor,door.z1,C.steel,NEAR)}
    g.slab(door.u0,door.u1,v-.06,v+.06,door.z1-.12,door.z1,C.steel,NEAR);g.slab(door.u0,door.u1,v-.06,v+.06,2.4,2.48,C.steel,NEAR);
    for(const uc of [-1.8,1.8]){if(due())yield;
      g.slab(uc-.04,uc+.04,v-.09,v-.03,floor,2.4,C.steel,CLOSE);
      g.slab(uc-.5,uc+.5,v-.1,v-.06,1.0,1.04,rgb('9aa1a4'),CLOSE);
    }
    g.slab(door.u0-.2,door.u1+.2,hall.v0-1.2,hall.v0+.1,floor-.06,floor-.01,rgb('3a3d3f'),NEAR);
  }
  // Glass to the crater: mullions and transoms of dark steel, the rooms behind.
  const glazing=(u0,u1,v,z0,z1,bays,transoms)=>{
    for(let k=0;k<=bays;k++){const u=u0+(u1-u0)*k/bays;g.slab(u-.06,u+.06,v-.08,v+.12,z0,z1,C.steel,k===0||k===bays?FAR:NEAR)}
    g.slab(u0-.06,u1+.06,v-.1,v+.12,z0-.12,z0+.06,C.steel,FAR);g.slab(u0-.06,u1+.06,v-.1,v+.12,z1-.08,z1+.06,C.steel,FAR);
    for(const z of transoms)g.slab(u0,u1,v-.06,v+.1,z-.04,z+.04,C.steel,NEAR);
  };
  glazing(west+T,hall.u0,wing.v1-.15,floor,wing.top-.05,7,[]);
  glazing(hall.u1,east-T,wing.v1-.15,floor,wing.top-.05,6,[]);
  glazing(hall.u0+T,hall.u1-T,hall.v1-.15,floor,hall.top-.1,6,[3.3,5.6]);
  // Roofs. The wings: flat, planted with sedum, reaching 1.6 m out over the glass; a thin
  // fascia of steel round them. The hall: a slab with a steel parapet.
  for(const [u0,u1] of [[west-.2,hall.u0],[hall.u1,east+.2]]){if(due())yield;
    g.slab(u0,u1,wing.v0-.2,wing.v1+1.6,wing.top,wing.top+.3,C.roof,FAR);
    g.slab(u0+.3,u1-.3,wing.v0+.1,wing.v1+1.3,wing.top+.3,wing.top+.42,shade(C.sedum,rand(.95,1.05)),FAR);
    g.slab(u0-.03,u1+.03,wing.v1+1.6,wing.v1+1.66,wing.top-.08,wing.top+.5,C.steel,FAR);
    g.slab(u0-.03,u1+.03,wing.v0-.26,wing.v0-.2,wing.top-.04,wing.top+.5,C.steel,FAR);
    const end=u0<0?u0:u1;
    g.slab(end-(u0<0?.06:0),end+(u0<0?0:.06),wing.v0-.26,wing.v1+1.66,wing.top-.04,wing.top+.5,C.steel,FAR);
    // Tufts and the colours of the sedum.
    for(let k=0;k<70;k++){if(due())yield;
      const u=rand(u0+.5,u1-.5),v=rand(wing.v0+.3,wing.v1+1.1);
      g.soft(u,v,wing.top+.46,rand(.25,.5),rand(.25,.5),.06,shade(rgb(['8f8d4f','9b7f4f','767d47','a8925e'][k%4]),rand(.85,1.1)),.9,12);
    }
  }
  g.slab(hall.u0-.05,hall.u1+.05,hall.v0-.05,hall.v1+.05,hall.top,hall.top+.25,C.roof,FAR);
  for(const [u0,u1,v0,v1] of [[hall.u0-.08,hall.u1+.08,hall.v0-.08,hall.v0+.04],[hall.u0-.08,hall.u1+.08,hall.v1-.04,hall.v1+.08],
    [hall.u0-.08,hall.u0+.04,hall.v0+.04,hall.v1-.04],[hall.u1-.04,hall.u1+.08,hall.v0+.04,hall.v1-.04]])
    {if(due())yield;g.slab(u0,u1,v0,v1,hall.top-.1,hall.top+.45,shade(C.corten,.9),FAR);}
  // The canopy over the entrance on two posts, lit from below.
  {
    const v0=hall.v0-4.6,z0=3.45;
    g.slab(-5.2,5.2,v0,hall.v0,z0,z0+.28,C.steel,FAR);
    g.slab(-5.1,5.1,v0+.05,hall.v0-.02,z0-.03,z0,shade(C.timber,1.05),NEAR);
    for(const u of [-4.4,4.4]){if(due())yield;g.slab(u-.09,u+.09,v0+.5,v0+.68,0,z0-.03,C.steel,NEAR);pin(u,v0+.6,.3,upper+z0)}
    for(const u of [-3,-1,1,3]){if(due())yield;g.slab(u-.16,u+.16,v0+1.6,v0+1.92,z0-.06,z0-.03,rgb('efe6cf'),{layer:12,material:lampCode(1)})}
    lamps.push({at:at(0,v0+2),z:upper+z0});
  }
  // The name on the stone of the west wing, in letters of weathering steel: VOLCÁN TIZÓN
  // over CENTRO DE VISITANTES.
  {
    const u=(west+hall.u0)/2,ink=rgb('d88a52'),big=.72,small=.36;
    sign(g,'VOLCAN TIZON',u-textWidth('VOLCAN TIZON',big)/2,wing.v0-.035,2.55,big,ink,{accents:[4,10],stroke:.12});
    sign(g,'CENTRO DE VISITANTES',u-textWidth('CENTRO DE VISITANTES',small)/2,wing.v0-.035,1.85,small,ink,{stroke:.07});
  }

  // ---- Rooms behind the glass ----
  // The exhibition in the west wing: a section through the volcano on the back wall, panels
  // standing in the room, a case of rocks, a bench; a strip of light along the ceiling.
  {
    const u0=west+T,u1=hall.u0,v0=wing.v0+T,v1=wing.v1-.25,h=wing.top-.25;
    shell(g,R,u0,u1,v0,v1,floor,h,{wall:rgb('e9e5dc'),floor:rgb('8f8a82'),ceiling:rgb('d9cfbf'),left:windowWest});
    // The section: a dark panel with the strata of the cone, its conduit and the chamber.
    const su=(u0+u1)/2-.6,sv=v0+.07;
    g.slab(su-3.2,su+3.2,sv,sv+.03,.9,3.6,rgb('2c2c2f'),room(R,8));
    const strata=['6d5c4c','8a7563','5b4d44','7c6a58','4e4440','3d3735'].map(rgb);
    for(let k=0;k<6;k++){if(due())yield;const w=2.9-.48*k;g.slab(su-w,su+w,sv-.03,sv,1.1+.33*k,1.43+.33*k,strata[k],room(R,12))}
    g.slab(su-.7,su+.7,sv-.035,sv,.95,1.12,rgb('e0643a'),room(code({tone:0,lit:true,lamp:true}),12));
    g.slab(su-.07,su+.07,sv-.04,sv,1.1,3.15,rgb('e98a3e'),room(code({tone:0,lit:true,lamp:true}),12));
    g.free([su+1.15,sv-.045,2.4],[1.05,.008,.06],[1,0,-.75],[0,-1,0],rgb('e07a38'),room(code({tone:0,lit:true,lamp:true}),15));
    // Three panels standing in the room, each with its picture.
    for(const [u,tone] of [[u0+2.2,'5d7a8c'],[u0+5.6,'b5653a'],[u1-2.2,'6f7f58']]){if(due())yield;
      g.slab(u-.6,u+.6,1.2,1.28,floor,2.35,rgb('f1eee6'),room(R,12));
      g.slab(u-.5,u+.5,1.17,1.2,1.1,2.1,rgb(tone),room(R,15));
      g.slab(u-.5,u+.5,1.17,1.2,.75,.95,rgb('3a3a3a'),room(R,15));
    }
    // The case of rocks.
    g.slab(u0+3.2,u0+5.8,-1.6,-.9,floor,1.0,rgb('3b3936'),room(R,12));
    g.slab(u0+3.25,u0+5.75,-1.55,-.95,1.0,1.04,rgb('c9ccc8'),room(R,15));
    for(let k=0;k<5;k++){if(due())yield;g.slab(u0+3.5+k*.48,u0+3.72+k*.48,-1.4,-1.15,1.04,1.04+rand(.08,.16),rgb(['2f2b29','6b3a2a','4a4440','8b7d5a','262322'][k]),room(R,15));}
    g.slab(u0+7,u0+9,-2.3,-1.9,floor,.45,shade(C.timber,.9),room(R,12));
    g.slab(u0+.5,u1-.5,-.15,.15,h-.06,h,rgb('fff4dc'),room(lampCode(1),12));
  }
  // The hall: a model of the cone on a plinth under three pendant lamps, the desk by the
  // door, a great picture of a fountain of lava over the entrance.
  {
    const u0=hall.u0+T,u1=hall.u1-T,v0=hall.v0+T,v1=hall.v1-.25,h=hall.top-.3;
    shell(g,R,u0,u1,v0,v1,floor,h,{wall:rgb('ece8df'),floor:rgb('9a948a'),ceiling:rgb('cfc3ae'),door});
    g.slab(-1.9,1.9,-.1,3.7,floor,.95,shade(C.dark,1.1),room(R,8));
    const tiers=['5f6b45','56603f','6e6457','5d5550','4a4542'].map(rgb);
    for(let k=0;k<5;k++){if(due())yield;const w=1.7-.3*k;g.slab(-w,w,1.8-w,1.8+w,.95+.3*k,1.25+.3*k,tiers[k],room(R,k<2?8:12))}
    g.slab(-.24,.24,1.56,2.04,2.45,2.5,rgb('e0643a'),room(code({tone:0,lit:true,lamp:true}),12));
    g.free([-.25,1.05,1.9],[.75,.07,.02],[-.35,-1,-1.1],[0,.74,.67],rgb('d9622f'),room(code({tone:0,lit:true,lamp:true}),15));
    for(const [u,v] of [[-2.2,-1.4],[0,4.4],[2.2,-1.4]]){if(due())yield;
      g.slab(u-.006,u+.006,v-.006,v+.006,4.2,h,rgb('2a2a2a'),room(R,15));
      g.slab(u-.45,u+.45,v-.45,v+.45,4.05,4.2,rgb('f6ecd5'),room(lampCode(1),12));
    }
    // The desk: a front of timber, a dark top, a screen.
    g.slab(1.6,4.9,-5.8,-5.1,floor,1.1,shade(C.timber,1.02),room(R,12));g.slab(4.3,4.9,-5.1,-3.3,floor,1.1,shade(C.timber,.98),room(R,12));
    g.slab(1.55,4.95,-5.85,-3.25,1.1,1.15,rgb('2b2c2e'),room(R,15));
    g.slab(2.6,3.2,-5.45,-5.4,1.15,1.55,rgb('1d2124'),room(R,15));
    // The picture over the entrance: night, a fountain of lava over a black cone.
    g.slab(-3.2,3.2,v0+.02,v0+.05,3.9,6.3,rgb('1e1a1c'),room(R,8));
    g.slab(-2.4,2.4,v0+.05,v0+.07,3.95,4.6,rgb('2c2725'),room(R,12));
    g.slab(-.35,.35,v0+.05,v0+.075,4.6,5.9,rgb('ef8a3a'),room(code({tone:0,lit:true,lamp:true}),12));
    g.slab(-.9,.9,v0+.05,v0+.07,5.4,6.0,rgb('b8432a'),room(R,12));
  }
  // The café and shop in the east wing: the counter with its machine, tables by the glass,
  // shelves of books and souvenirs on the end wall, pendant lamps.
  {
    const u0=hall.u1,u1=east-T,v0=wing.v0+T,v1=wing.v1-.25,h=wing.top-.25;
    shell(g,Rcafe,u0,u1,v0,v1,floor,h,{wall:rgb('efe6d6'),floor:rgb('9b7a5a'),ceiling:rgb('d8c6a8'),band});
    g.slab(u0+.8,u0+4.6,-3.1,-2.4,floor,1.05,shade(C.timber,1.05),room(Rcafe,12));
    g.slab(u0+.75,u0+4.65,-3.15,-2.35,1.05,1.1,rgb('2f2b28'),room(Rcafe,15));
    g.slab(u0+1.1,u0+1.6,-2.95,-2.6,1.1,1.5,rgb('9ea4a6'),room(Rcafe,15));
    for(let k=0;k<4;k++){if(due())yield;g.slab(u0+2.2+k*.5,u0+2.55+k*.5,-2.9,-2.6,1.1,1.3,rgb(['d9b36a','c4573a','e9e2cf','7a5a3a'][k]),room(Rcafe,15));}
    // Shelves on the end wall.
    const su=u1-.35;
    g.slab(su,u1,-4.6,-.6,floor,2.2,shade(C.timber,.85),room(Rcafe,12));
    for(const z of [.5,1.05,1.6]){if(due())yield;g.slab(su-.05,u1,-4.6,-.6,z-.03,z,shade(C.timber,.9),room(Rcafe,15));}
    for(let k=0;k<12;k++){if(due())yield;const z=[.5,1.05,1.6][k%3],v=-4.4+(k>>2)*1.3+rand(0,.5);g.slab(su-.03,su+.25,v,v+rand(.25,.55),z,z+rand(.18,.4),shade(rgb(['c4573a','2f4d6b','d9b36a','3f6a52','e9e2cf'][k%5]),rand(.85,1.1)),room(Rcafe,15))}
    // Tables and chairs by the glass.
    for(const [u,v] of [[u0+1.6,3.6],[u0+4.4,3.6],[u0+7.2,3.6],[u0+6,.6]]){if(due())yield;
      g.slab(u-.4,u+.4,v-.4,v+.4,.72,.76,rgb('e8e2d6'),room(Rcafe,12));g.slab(u-.04,u+.04,v-.04,v+.04,floor,.72,rgb('2b2b2b'),room(Rcafe,15));
      for(const s of [-1,1]){if(due())yield;
        g.slab(u+s*.62-.2,u+s*.62+.2,v-.2,v+.2,.44,.48,shade(C.timber,.9),room(Rcafe,15));
        g.slab(u+s*.82-.03,u+s*.82+.03,v-.2,v+.2,.48,.9,shade(C.timber,.85),room(Rcafe,15));
        g.slab(u+s*.62-.02,u+s*.62+.02,v-.02,v+.02,floor,.44,rgb('2b2b2b'),room(Rcafe,15));
      }
    }
    for(const u of [u0+2,u0+5,u0+8]){if(due())yield;
      g.slab(u-.005,u+.005,2.1,2.11,h-.8,h,rgb('2a2a2a'),room(Rcafe,15));
      g.slab(u-.2,u+.2,1.9,2.3,h-1.05,h-.8,rgb('e9c98f'),room(lampCode(0),12));
    }
  }

  // ---- Terrace and prow towards the crater ----
  const deckTop=floor-.01,tv0=wing.v1,tv1=14,prow={u0:-4,u1:4,v1:19.5};
  // The deck: a dark frame, and on it the boards in strips of four, each strip a box a few
  // millimetres off its neighbours' height and tone (no pattern drawn on a floor seen this flat).
  g.slab(-21.5,19,tv0,tv1,-.35,deckTop-.03,shade(C.deck,.6),FAR);g.slab(prow.u0,prow.u1,tv1,prow.v1,-.35,deckTop-.03,shade(C.deck,.6),FAR);
  for(let v=tv0,k=0;v<tv1-.01;v+=.6,k++){if(due())yield;g.slab(-21.5,19,v+.008,Math.min(tv1,v+.6)-.008,deckTop-.06,deckTop+(k%2?.004:0),shade(C.deck,rand(.9,1.08)),NEAR);}
  for(let u=prow.u0,k=0;u<prow.u1-.01;u+=.6,k++){if(due())yield;g.slab(u+.008,Math.min(prow.u1,u+.6)-.008,tv1+.01,prow.v1,deckTop-.06,deckTop+(k%2?.004:.002),shade(C.deck,rand(.9,1.08)),NEAR);}
  // The railing: steel posts, a handrail of timber, four steel cables; obstacles along it.
  const rail=(a,b)=>{
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(len/1.6));
    for(let k=0;k<=n;k++){const u=a[0]+(b[0]-a[0])*k/n,v=a[1]+(b[1]-a[1])*k/n;g.slab(u-.035,u+.035,v-.035,v+.035,deckTop,deckTop+1.06,C.steel,NEAR)}
    g.beam([a[0],a[1],deckTop+1.1],[b[0],b[1],deckTop+1.1],.12,.05,C.timber,NEAR);
    for(const z of [.25,.47,.69,.91])g.beam([a[0],a[1],deckTop+z],[b[0],b[1],deckTop+z],.012,.012,rgb('8d9295'),CLOSE);
    for(let t=0;t<=len;t+=.8)pin(a[0]+(b[0]-a[0])*t/len,a[1]+(b[1]-a[1])*t/len,.3,upper+1.25);
  };
  rail([-21.4,tv0+.1],[-21.4,tv1-.1]);rail([-21.4,tv1-.1],[prow.u0,tv1-.1]);rail([prow.u0+.1,tv1-.1],[prow.u0+.1,prow.v1-.1]);
  rail([prow.u0+.1,prow.v1-.1],[prow.u1-.1,prow.v1-.1]);rail([prow.u1-.1,prow.v1-.1],[prow.u1-.1,tv1-.1]);
  rail([prow.u1,tv1-.1],[18.9,tv1-.1]);rail([18.9,tv1-.1],[18.9,tv0+.1]);
  // A telescope at the tip of the prow, a lectern with the panorama beside it, benches facing the crater.
  {
    // The coin telescope: a post, a yoke and the binocular head tilted up at the cone.
    const v=prow.v1-1,z=deckTop+1.32,up=[0,-.26,.97],dir=[0,.97,.26],head=rgb('55665c');
    g.slab(-.07,.07,v-.07,v+.07,deckTop,deckTop+1.08,C.steel,NEAR);g.slab(-.2,.2,v-.06,v+.06,deckTop+1.08,deckTop+1.14,C.steel,NEAR);
    for(const s of [-1,1]){if(due())yield;g.slab(s*.2-.025,s*.2+.025,v-.06,v+.06,deckTop+1.14,z+.04,C.steel,NEAR);}
    g.free([0,v,z],[.17,.24,.12],[1,0,0],up,head,NEAR);
    for(const s of [-1,1]){if(due())yield;
      g.free([s*.08,v+dir[1]*.29,z+dir[2]*.29],[.065,.06,.065],[1,0,0],up,rgb('2b2f31'),CLOSE);
      g.free([s*.06,v-dir[1]*.27,z-dir[2]*.27],[.03,.05,.03],[1,0,0],up,rgb('1f2224'),CLOSE);
    }
  }
  {
    const u=2.4,v=prow.v1-1.1;
    g.slab(u-.06,u+.06,v-.06,v+.06,deckTop,deckTop+.95,C.steel,NEAR);
    g.free([u,v,deckTop+1.02],[.55,.32,.025],[1,0,0],[0,-.5,.87],rgb('2f3336'),NEAR);
    // The panorama: the cone's outline over the forest in enamel.
    g.free([u,v-.012,deckTop+1.05],[.5,.24,.004],[1,0,0],[0,-.5,.87],rgb('d9d3c3'),CLOSE);
    g.free([u,v+.03,deckTop+1.08],[.3,.05,.006],[1,0,0],[0,-.5,.87],rgb('5a4c46'),CLOSE);
    g.free([u,v-.1,deckTop+1.012],[.48,.06,.006],[1,0,0],[0,-.5,.87],rgb('5d6b42'),CLOSE);
  }
  for(const u of [-17,-12.5,9,13.5]){if(due())yield;bench(g,u,tv1-1.6,deckTop,1,rand);}
  // The café's tables on the terrace under white parasols.
  for(const [u,v] of [[8.6,9.2],[12.2,9.4],[15.6,9.1]]){if(due())yield;
    g.slab(u-.4,u+.4,v-.4,v+.4,deckTop+.72,deckTop+.76,rgb('e8e2d6'),NEAR);g.slab(u-.04,u+.04,v-.04,v+.04,deckTop,deckTop+2.25,rgb('dad5c8'),NEAR);
    for(const s of [-1,1]){if(due())yield;
      g.slab(u+s*.62-.2,u+s*.62+.2,v-.2,v+.2,deckTop+.44,deckTop+.48,rgb('2f3336'),CLOSE);
      g.slab(u+s*.82-.03,u+s*.82+.03,v-.2,v+.2,deckTop+.48,deckTop+.9,rgb('2f3336'),CLOSE);
      g.slab(u+s*.62-.025,u+s*.62+.025,v-.025,v+.025,deckTop,deckTop+.44,rgb('2f3336'),CLOSE);
    }
    const t=.32,cl=rgb('ece6d6');
    for(const [du,dv] of [[1,0],[-1,0],[0,1],[0,-1]])
      {if(due())yield;g.free([u+du*.62,v+dv*.62,deckTop+2.12],[du?.62:1.25,du?1.25:.62,.02],du?[0,1,0]:[1,0,0],[du*Math.sin(t),dv*Math.sin(t),Math.cos(t)],shade(cl,rand(.96,1.03)),NEAR);}
  }
  // Planters of lava rock with low plants at the ends of the terrace.
  for(const u of [-19.8,17.3]){if(due())yield;
    g.slab(u-.9,u+.9,tv0+1,tv0+3,deckTop,deckTop+.5,C.dark,NEAR);
    g.slab(u-.8,u+.8,tv0+1.1,tv0+2.9,deckTop+.5,deckTop+.52,C.picon,NEAR);
    for(let k=0;k<3;k++){if(due())yield;shrub(g,rand,u+rand(-.5,.5),tv0+2+rand(-.6,.6),deckTop+.5,rand(.45,.7));}
  }

  // ---- Forecourt furniture ----
  // Three flags on their poles at the west end: Spain, Europe and the network of national parks.
  for(const [k,kind] of [[0,'es'],[1,'eu'],[2,'park']]){if(due())yield;
    const u=-20.2+1.4*k,v=-14.3;
    g.slab(u-.05,u+.05,v-.05,v+.05,0,8.6,rgb('d6d6d2'),NEAR);g.slab(u-.08,u+.08,v-.08,v+.08,8.6,8.72,rgb('c9a24a'),CLOSE);
    g.slab(u-.2,u+.2,v-.2,v+.2,-.05,.12,C.concrete,NEAR);
    flag(g,u,v,8.45,kind,k);
    pin(u,v,.25,upper+8.72);
  }
  // A bench of basalt and timber each side, the map of the trails and a lectern by the steps.
  for(const u of [-14.5,-9]){if(due())yield;bench(g,u,-13.6,.03,1,rand);}
  {
    const u=-5.5,v=-14.6;
    for(const s of [-1,1]){if(due())yield;g.slab(u+s*1.05-.05,u+s*1.05+.05,v-.05,v+.05,0,2.2,C.steel,NEAR);}
    g.slab(u-1.1,u+1.1,v-.04,v+.04,.85,2.0,rgb('2f3336'),NEAR);
    g.slab(u-1.0,u+1.0,v-.06,v-.04,.93,1.92,rgb('d7d1bf'),NEAR);
    // The trails over the map: the cone, the old flows, the paths.
    g.slab(u-.25,u+.25,v-.07,v-.06,1.5,1.75,rgb('4a4542'),CLOSE);
    g.slab(u-.85,u+.2,v-.07,v-.06,1.05,1.3,rgb('5f6b45'),CLOSE);
    g.free([u+.1,v-.072,1.42],[.6,.004,.012],[1,0,.6],[0,-1,0],rgb('b8432a'),CLOSE);
    g.free([u-.2,v-.072,1.3],[.7,.004,.012],[1,0,-.3],[0,-1,0],rgb('2f6a8c'),CLOSE);
    g.slab(u-1.25,u+1.25,v-.25,v+.25,2.2,2.28,C.steel,NEAR);
    pin(u-1,v,.3,upper+.9);pin(u+1,v,.3,upper+.9);
  }
  {
    const u=6.2,v=-14.7;
    g.slab(u-.08,u+.08,v-.08,v+.08,0,.95,C.steel,NEAR);
    g.free([u,v,1.0],[.4,.28,.02],[1,0,0],[0,-.5,.87],rgb('2f3336'),NEAR);
    g.free([u,v-.012,1.022],[.36,.24,.004],[1,0,0],[0,-.5,.87],rgb('c9b48a'),CLOSE);
  }
  // A garden of lava rock east of the entrance: a bed of red-brown picón edged in basalt, with
  // boulders, spurges, aeoniums and agaves, and two Canary palms.
  {
    const u0=7.5,u1=16.5,v0=-14.3,v1=-8.3;
    g.slab(u0,u1,v0,v1,-.2,.12,C.picon,NEAR);
    for(const [a,b,p,q] of [[u0-.2,u1+.2,v0-.2,v0],[u0-.2,u1+.2,v1,v1+.2],[u0-.2,u0,v0,v1],[u1,u1+.2,v0,v1]]){if(due())yield;g.slab(a,b,p,q,-.2,.3,C.dark,NEAR);}
    for(let k=0;k<9;k++){if(due())yield;
      const u=rand(u0+.6,u1-.6),v=rand(v0+.6,v1-.6),[x,y]=at(u,v),s=rand(.35,.85);
      detail?.clast(x,y,upper+.05,s*1.3,s,s*.75,rand(0,TAU),shade(rgb('2f2b29'),rand(.8,1.15)));
    }
    for(let k=0;k<14;k++){if(due())yield;shrub(g,rand,rand(u0+.5,u1-.5),rand(v0+.5,v1-.5),.12,rand(.4,.8),k%3);}
    for(const [u,v] of [[u0+2,v0+2.2],[u1-2.4,v1-1.8]]){if(due())yield;
      forest.trees.push({model:forest.index.palm[Math.floor(rand(0,2.99))],x:at(u,v)[0],y:at(u,v)[1],z:upper+.1,scale:rand(.75,.95),c:1,s:0,tint:rand(.92,1.05)});
      pin(u,v,.4,upper+.1+10*forest.trees.at(-1).scale);
    }
  }
  // Bollards that light the paths, and the lamps of the car park on their posts.
  for(const [u,v] of [[-21,-10],[-21,-1],[-21,6],[18.5,-10],[18.5,-1],[18.5,6],[-10,-8],[-14,-8]]){if(due())yield;
    g.slab(u-.09,u+.09,v-.09,v+.09,0,.72,C.steel,NEAR);
    g.slab(u-.08,u+.08,v-.08,v+.08,.72,.86,rgb('efe6cf'),{layer:12,material:lampCode(1)});
    g.slab(u-.1,u+.1,v-.1,v+.1,.86,.92,C.steel,NEAR);
    pin(u,v,.2,upper+.9);lamps.push({at:at(u,v),z:upper+.8,small:true});
  }
  for(const [u,v] of [[-20,foot[0]+.7],[-6,foot[0]+.7],[10,foot[0]+.7],[-17,south[0]-1.2],[9,south[0]-1.2]]){if(due())yield;
    c.slab(u-.07,u+.07,v-.07,v+.07,.14,6.4,C.steel,NEAR);
    const d=v>aisle[0]?-1:1;
    c.slab(u-.28,u+.28,v+d*.05-.14,v+d*.05+.14,6.3,6.42,C.steel,NEAR);
    c.slab(u-.24,u+.24,v+d*.05-.1,v+d*.05+.1,6.26,6.3,rgb('f5ecd2'),{layer:12,material:lampCode(1)});
    pin(u,v,.25,lot+6.45);lamps.push({at:at(u,v),z:lot+6.25});
  }
  // Their light on the ground at night: a faint warm pool under each lamp (shown only at night).
  for(const l of lamps){if(due())yield;
    const [x,y]=l.at,r=l.small?1.6:4.2,z=height(x,y)+.06;
    land.add(x,y,z,r,r,.05,rgb('ffd9a0'),0,l.small?.3:.28,8,0,0,M.streetlampGlow);
  }
  // Canary pines along the car park and the forecourt.
  for(const [u,v] of [[-24,south[0]-1.4,lot],[-23.8,3,upper],[21.5,-9,upper],[21,9,upper],[18.5,south[0]-1.6,lot]]){if(due())yield;
    const [x,y]=at(u,v),a=rand(0,TAU),tall=rand(9,13);
    forest.trees.push({model:forest.index.pine[Math.floor(rand(0,2.99))],x,y,z:height(x,y),scale:tall/10,c:Math.cos(a),s:Math.sin(a),tint:rand(.92,1.06)});
    obstacle(x,y,.034*tall,height(x,y)+tall);
  }

  // ---- The signs on the roads ----
  // A stone of basalt at the mouth of the car park with the name, and the brown sign of a
  // place to visit where the access road leaves the loop road.
  {
    const u=laneU-6.8,v=south[0]-1.6;
    c.slab(u-1.7,u+1.7,v-.3,v+.3,-.3,1.5,shade(C.dark,1.05),STONE);
    c.slab(u-1.6,u+1.6,v-.33,v-.3,1.0,1.26,shade(C.timber,1.05),NEAR);
    sign(c,'VOLCAN TIZON',u-textWidth('VOLCAN TIZON',.26)/2,v-.34,.56,.26,shade(C.corten,1.1),{accents:[4,10],stroke:.04});
    sign(c,'CENTRO DE VISITANTES',u-textWidth('CENTRO DE VISITANTES',.13)/2,v-.34,1.07,.13,rgb('2b2723'),{stroke:.022});
    for(let k=-1;k<=1;k++){if(due())yield;pin(u+k*1.2,v,.5,lot+1.5);}
  }
  const lane=route.roads?.find(r=>r.lane?.name===visitorLane);
  if(lane){
    const p=lane.at(Math.min(9,lane.length/3)),side=-1,off=lane.lane.half+1.9;
    const x=p.x+p.nx*side*off,y=p.y+p.ny*side*off,z=height(x,y);
    // Facing back down the access road, towards the loop road.
    const facing=Math.atan2(p.ny,p.nx),s=makeFrame(land,[x,y],facing,z);
    for(const k of [-1,1]){if(due())yield;s.slab(k*.85-.04,k*.85+.04,-.04,.04,-.3,2.45,rgb('a9aeb0'),NEAR);}
    s.slab(-1.3,1.3,-.08,-.04,1.55,2.35,rgb('6b4226'),FAR);
    s.slab(-1.24,1.24,-.085,-.08,1.59,2.31,rgb('ece6d8'),NEAR);s.slab(-1.2,1.2,-.09,-.085,1.63,2.27,rgb('6b4226'),NEAR);
    sign(s,'CENTRO DE',-.95,-.095,2.03,.15,rgb('f2ede2'),{stroke:.024});
    sign(s,'VISITANTES',-.95,-.095,1.78,.15,rgb('f2ede2'),{stroke:.024});
    // The arrow, pointing up the access road.
    s.slab(.78,.84,-.095,-.09,1.75,2.1,rgb('f2ede2'),CLOSE);
    s.free([.72,-.094,2.06],[.12,.004,.024],[1,0,1],[0,-1,0],rgb('f2ede2'),CLOSE);s.free([.9,-.094,2.06],[.12,.004,.024],[-1,0,1],[0,-1,0],rgb('f2ede2'),CLOSE);
    obstacle(...s.P(-.85,0,0).slice(0,2),.25,s.P(0,0,2.45)[2]);obstacle(...s.P(.85,0,0).slice(0,2),.25,s.P(0,0,2.45)[2]);
  }

  // ---- What the car meets, and the structure for rain, lava, meteor and storm ----
  const wallPins=(u0,v0,u1,v1)=>{const len=Math.hypot(u1-u0,v1-v0),n=Math.ceil(len/.8);for(let k=0;k<=n;k++)pin(u0+(u1-u0)*k/n,v0+(v1-v0)*k/n,.45,upper+(u0>=hall.u0&&u1<=hall.u1?hall.top+.45:wing.top+.5))};
  wallPins(west+.3,wing.v0+.3,hall.u0,wing.v0+.3);wallPins(hall.u0,hall.v0+.3,hall.u1,hall.v0+.3);wallPins(hall.u1,wing.v0+.3,east-.3,wing.v0+.3);
  wallPins(west+.3,wing.v0+.3,west+.3,wing.v1-.3);wallPins(east-.3,wing.v0+.3,east-.3,wing.v1-.3);
  wallPins(west+.3,wing.v1-.3,hall.u0,wing.v1-.3);wallPins(hall.u0,hall.v1-.3,hall.u1,hall.v1-.3);wallPins(hall.u1,wing.v1-.3,east-.3,wing.v1-.3);
  const group=visitorCentre.group,parts=[];
  const part=(u0,u1,v0,v1,top)=>{const b=bounds(u0,u1,v0,v1);const box=[b[0]-.3,b[1]-.3,b[2]+.3,b[3]+.3,upper+top,group];route.rainShelters.push(box);parts.push(box)};
  part(hall.u0,hall.u1,hall.v0-4.6,hall.v1,hall.top+.45);
  for(const [u0,u1] of [[west,-12.5],[-12.5,hall.u0],[hall.u1,11.5],[11.5,east]]){if(due())yield;part(u0,u1,wing.v0,wing.v1+1.6,wing.top+.5);}
  for(const [u0,u1] of [[-21.5,-12.5],[-12.5,-4],[4,10],[10,19]]){if(due())yield;part(u0,u1,wing.v1+1.6,tv1,1.3);}
  part(prow.u0,prow.u1,hall.v1,prow.v1,1.3);

  // Counts: boxes and soft splats by the distance they are drawn to.
  // (The parked cars are the traffic's own vehicles and are counted apart.)
  const counts={total:land.count-first-carSplats,boxes:0,soft:0,far:0,near:0,close:0,cars:carSplats};
  for(let i=first;i<land.count;i++){if(due())yield;
    if(i>=carsFrom&&i<carsFrom+carSplats)continue;
    const layer=land.data[15*i+11];
    if(isBox(land.data,i))counts.boxes++;else counts.soft++;
    if(layer===15)counts.close++;else if(layer===12)counts.near++;else counts.far++;
  }
  const record={...visitorCentre,levels:{lot,upper},parts,lamps,counts,cars:cars.length,
    lot:{u:lotU,v:[south[0],foot[1]]},terrace:{v:[tv0,tv1],prow},building:{u:[west,east],v:[hall.v0,hall.v1],top:hall.top}};
  route.visitorCentre=record;
  return record;
}

// The shell of a room behind glass: floor, ceiling, back and side walls, as thin liners in
// the room's material. o.door / o.band: the openings in its south wall.
function shell(g,m,u0,u1,v0,v1,floor,h,o){
  const L=(a,b,p,q,z0,z1,col,layer=8)=>g.slab(a,b,p,q,z0,z1,col,{layer,material:m});
  L(u0,u1,v0,v1,floor-.01,floor+.01,o.floor);
  L(u0,u1,v0,v1,h,h+.04,o.ceiling);
  const back=(a,b,z0,z1)=>L(a,b,v0,v0+.05,z0,z1,o.wall);
  if(o.door){back(u0,o.door.u0,floor,h);back(o.door.u1,u1,floor,h);back(o.door.u0,o.door.u1,o.door.z1,h)}
  else if(o.band){back(u0,o.band.u0,floor,h);back(o.band.u1,u1,floor,h);back(o.band.u0,o.band.u1,floor,o.band.z0);back(o.band.u0,o.band.u1,o.band.z1,h)}
  else back(u0,u1,floor,h);
  const side=(a,b,col)=>L(a,b,v0+.05,v1,floor,h,col,12);
  if(o.left){
    const {v0:p,v1:q,z0,z1}=o.left,col=shade(o.wall,.97);
    L(u0,u0+.05,v0+.05,p,floor,h,col,12);L(u0,u0+.05,q,v1,floor,h,col,12);L(u0,u0+.05,p,q,floor,z0,col,12);L(u0,u0+.05,p,q,z1,h,col,12);
  }else side(u0,u0+.05,shade(o.wall,.97));
  side(u1-.05,u1,shade(o.wall,.97));
}

// Lettering (kit.js) with acute accents over the letters at the given places.
function sign(g,text,u,v,z,h,ink,{accents=[],stroke=h*.13,options=NEAR}={}){
  lettering(g,text,u,v,z,h,ink,stroke,options);
  for(const i of accents){
    const x=u+(i?textWidth(text.slice(0,i),h)+.17*h:0)+.33*h;
    g.free([x+.05*h,v,z+1.2*h],[.13*h,stroke/2,.004],[1,0,.9],[0,-1,0],ink,options);
  }
}

// A car standing in a bay at (x,y) on the car park at height z, its nose towards +v (face 1)
// or -v: one of the traffic's vehicles (traffic-cars.js, +Y forward) in the given paint,
// drawn in full detail to 150 m
// (the traffic shows its full detail to 36 m and a lighter one to 125 m).
function parkedCar(land,[x,y],z,face,kind,paintwork){
  const model=makeTrafficModel(kind),d=model.data;
  const heading=Math.atan2(V[0]*face,V[1]*face),cc=Math.cos(heading),ss=Math.sin(heading);
  for(let i=0;i<model.count;i++){
    const k=i*15,c=d[k+14]===5?paintwork.map(q=>q*d[k+6]*1.25):[d[k+6],d[k+7],d[k+8]];
    land.add(x+cc*d[k]+ss*d[k+1],y-ss*d[k]+cc*d[k+1],z+.087+d[k+2],d[k+3],d[k+4],d[k+5],c,
      d[k+9]-heading,d[k+10],12,cc*d[k+12]+ss*d[k+13],-ss*d[k+12]+cc*d[k+13]);
  }
}

// A bench: two blocks of basalt and a seat of timber; facing +v (1) or -v.
function bench(g,u,v,z,face,rand){
  for(const s of [-1,1])g.slab(u+s*.75-.12,u+s*.75+.12,v-.22,v+.22,z,z+.42,shade(rgb('5a5550'),rand(.95,1.05)),NEAR);
  g.slab(u-1,u+1,v-.24,v+.24,z+.42,z+.48,shade(rgb('a8804f'),rand(.95,1.05)),NEAR);
  g.slab(u-1,u+1,v-face*.22-.03,v-face*.22+.03,z+.5,z+.86,shade(rgb('a8804f'),rand(.92,1.02)),NEAR);
  for(const s of [-1,1])g.slab(u+s*.75-.02,u+s*.75+.02,v-face*.22-.02,v-face*.22+.02,z+.48,z+.86,rgb('34383b'),CLOSE);
}

// A plant of the lava garden at (u,v) on the ground at z, size s: 0 a cushion of spurge, 1 a
// rosette of aeonium on its stems, 2 an agave of long grey leaves.
function shrub(g,rand,u,v,z,s,kind=Math.floor(rand(0,2.99))){
  if(kind===0){
    const green=rgb('7d8a5e');
    for(let k=0;k<7;k++){const a=rand(0,TAU),d=rand(0,.35)*s;g.soft(u+Math.cos(a)*d,v+Math.sin(a)*d,z+s*rand(.2,.42),s*.3,s*.3,s*.24,shade(green,rand(.85,1.12)),.92,12)}
  }else if(kind===1){
    for(let k=0;k<4;k++){const a=rand(0,TAU),d=rand(.05,.3)*s;g.soft(u+Math.cos(a)*d,v+Math.sin(a)*d,z+s*rand(.35,.6),s*.17,s*.17,s*.06,shade(rgb(k%2?'4f6a32':'6b7a3a'),rand(.9,1.1)),.94,12)}
    g.soft(u,v,z+s*.2,s*.06,s*.06,s*.2,rgb('7a6a52'),.9,12);
  }else{
    const grey=rgb('8a9a86');
    for(let k=0;k<8;k++){
      const a=k/8*TAU+rand(-.2,.2),d=.28*s;
      g.cloud.add(...g.P(u+Math.cos(a)*d,v+Math.sin(a)*d,z+.25*s),.4*s,.07*s,.06*s,shade(grey,rand(.85,1.1)),g.angle+a,.94,12,
        -Math.cos(a)*.9,-Math.sin(a)*.9,0);
    }
  }
}

// A flag on its pole at (u,v), its top at z: three panels in a slight wave, flying to -u.
// kind: 'es' red and yellow, 'eu' blue with a ring of stars, 'park' green with a white band.
function flag(g,pu,pv,top,kind,seed){
  const len=1.5,high=1,lateral=[0,.14,-.05,.12].map(d=>d*(1+.2*seed));
  const pt=t=>{const i=Math.min(2,Math.floor(t*3)),f=t*3-i;return [pu-.06-len*t,pv+lateral[i]+(lateral[i+1]-lateral[i])*f]};
  const bands=kind==='es'?[[0,.25,'aa151b'],[.25,.75,'f1bf00'],[.75,1,'aa151b']]:kind==='eu'?[[0,1,'003399']]:[[0,.4,'3f6a3a'],[.4,.6,'efece2'],[.6,1,'3f6a3a']];
  for(let i=0;i<3;i++){
    const a=pt(i/3),b=pt((i+1)/3),d=[b[0]-a[0],b[1]-a[1],0],l=Math.hypot(d[0],d[1]);
    for(const [h0,h1,col] of bands){
      const zc=top-high*(h0+h1)/2;
      g.free([(a[0]+b[0])/2,(a[1]+b[1])/2,zc],[l/2+.004,.008,high*(h1-h0)/2],d,[0,0,1],rgb(col),NEAR);
    }
  }
  if(kind==='eu'){
    for(let k=0;k<12;k++){
      const t=.5+.22*Math.cos(k/12*TAU)*high/len,h=.5+.22*Math.sin(k/12*TAU),[x,y]=pt(t);
      for(const s of [-1,1])g.slab(x-.025,x+.025,y+s*.012-.025,y+s*.012+.025,top-high*h-.025,top-high*h+.025,rgb('ffcc00'),CLOSE);
    }
  }
}
