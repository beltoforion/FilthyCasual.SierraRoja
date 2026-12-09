// Volcán Tizón: a young scoria cone on an older, forested volcano in the pine forest
// inside the great loop of the country road, west of Puerto Sol. It rises some 155 m
// over the hills around it, with a crater whose rim is breached to the south-south-west;
// a deep gully runs on from the breach down the flank. Lava that wells up in the crater
// (lava.js, eruption.js) leaves through the breach and runs down that flank into
// the forest, over the plain and, if there is enough of it, across the road.
//
// The cone is part of the terrain (elevation() in world.js): the young cone of bare
// scoria has straight flanks at the angle of repose of scoria (32 degrees) from the rim
// down to a break of slope 240 m from the centre; below it the older edifice, closed
// pine forest, flattens towards its foot (28 degrees at the break, 10 near the foot),
// merged into the rolling
// ground with a smooth maximum that has no effect where the natural ground lies
// higher or the cone has ended. Its foot ends 80 m before the nearest road, so no
// road is lifted or moved. Radial gullies (barrancos), lobes of old lava flows and
// the breach give the flanks their relief.
//
// The site was chosen as the point inside the loop farthest from every road
// (483 m to the edge of the Senda del Otoño, of the loop road at its south-west
// bend and of the loop road in the north-west). From the south-west bend the
// breach and its flows face the driver; the visitor centre on the plain in between, the
// pine grove round the road and the road itself are in the way of the lava.
import {smooth} from './regions.js';
import {rgb,shade,random,TAU} from './cloud.js';
import {M} from './materials.js';
import {landmarkLayer} from './suspension-bridge.js';
import {visitorCover,visitorClearing,addVisitorCentre} from './buildings/visitor-centre.js';
import {due} from './engine/steps.js';

export const volcanoSite={name:'Volcán Tizón',type:'Volcano',color:'#5b4a44',
  // Centre of the crater, radius of the crest of its rim and of the cone's foot [m].
  x:-840,y:240,rim:75,foot:400,
  // Height of the cone's profile at the rim and at its foot (absolute, the sea is 0); the
  // slope of the young cone (tan 32 degrees) and the radius of its break of slope; the
  // concavity of the old edifice below.
  top:170,base:6,flank:.625,brk:240,shape:1.4,
  // Depth of the crater floor under the rim, and the radius of the flat floor.
  depth:30,floor:24,
  // The fan of old flows in front of the breach: its height at its end, its fall per metre,
  // where it ends (distance from the centre along the breach) and its half width.
  fan:{z:11,slope:.045,end:466,width:70}};
const S=volcanoSite;
// The breach of the crater rim: its direction (towards the loop road's south-west bend at
// (-1026,-214)) and how wide it is at the rim.
export const breach={angle:Math.atan2(-214-S.y,-1026-S.x),width:16};
const bx=Math.cos(breach.angle),by=Math.sin(breach.angle);
// Where lava pours out of the mountain: the vent in the middle of the crater and the
// bocca on the sill of the breach, just outside the rim.
export const vents={crater:[S.x,S.y],breach:[S.x+bx*(S.rim+6),S.y+by*(S.rim+6)]};
// Where the lava lake in the crater spills over low points of the rim at the height of the
// eruption (eruption.js): their direction from the centre (radians from east), the share of
// the lava they take and when they run [s]. Thin, fast tongues down the young cone to the west
// and the south-east that come to rest as glowing rubble at its foot (Etna 2021, La Palma).
export const overflows=[{name:'W',angle:3.05,share:.09,from:40,to:290},{name:'SE',angle:-.62,share:.08,from:55,to:270}]
  .map(v=>({...v,x:S.x+(S.rim+5)*Math.cos(v.angle),y:S.y+(S.rim+5)*Math.sin(v.angle)}));
// The dike that feeds the eruption runs on to the north-east under the ground: a minute
// into the eruption it reaches the surface 600 m from the crater on the knoll of the birch
// swamp and opens a fissure there (a curtain of fire), whose lava runs into its ponds.
// Its ends, when it opens [s], its peak rate [m3/s] and when it closes.
// (Most of it pours from its lower, eastern end, nearest the ponds; it keeps off the road.)
export const fissure={from:[-410,580],to:[-370,610],share:[.1,.3,.6],opens:50,rise:20,peak:300,hold:300,end:380};
const reach=S.foot+45;
// Whether (x,y) lies within the cone's reach (its relief may be there).
export const volcanoNear=(x,y)=>Math.abs(x-S.x)<reach&&Math.abs(y-S.y)<reach;
// Polynomial smooth maximum: no effect where a and b differ by more than k.
function smax(a,b,k){
  const h=Math.max(k-Math.abs(a-b),0)/k;
  return Math.max(a,b)+h*h*k*.25;
}
const smin=(a,b,k)=>-smax(-a,-b,k);
// Share of the way from the rim to the foot (0 at the rim, 1 at the foot; below 0 inside).
export const coneShare=r=>(r-S.rim)/(S.foot-S.rim);
// The angle between two directions, -PI..PI.
const turn=a=>Math.atan2(Math.sin(a),Math.cos(a));

// The old mounds below the breach: [m along the breach from the centre, m to its left, height, radius].
const oldMounds=[[330,0,7,20],[395,-22,5,18],[420,20,4.5,16],[442,-34,4,15]];
// The cone alone at (x,y): absolute height of its surface.
export function coneHeight(x,y){
  const dx=x-S.x,dy=y-S.y,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx);
  const s=coneShare(r);
  // The outer profile: concave, and falling away below the plain beyond the foot.
  // The young cone: straight flanks from the rim to the break; the old edifice: concave below.
  const breakZ=S.top-S.flank*(S.brk-S.rim);
  let outer=r<S.brk?S.top-S.flank*(r-S.rim):r<=S.foot?S.base+(breakZ-S.base)*Math.pow(1-(r-S.brk)/(S.foot-S.brk),S.shape):S.base-.5*(r-S.foot);
  // In front of the breach the flows of earlier eruptions have built a fan that falls gently
  // from the foot of the cone towards the road (it ends 20 m before it): a lava that leaves
  // through the breach runs on over it instead of coming to rest at the foot.
  const along=dx*bx+dy*by,across=Math.abs(dy*bx-dx*by);
  if(along>0){
    const {z:z0,slope,end,width}=S.fan;
    // A shallow trough along its middle keeps a flow on its way; its edges fall away to the plain.
    // Its end is not a straight line: it draws back to the sides and in bays of old lobes.
    const side=across/width,last=end-30*Math.min(1,side*side)-9*(1+Math.sin(across*.09+1.3));
    // Old lobes and pressure ridges lie on it, two or three metres high and 15 to 40 m across: a
    // new flow splits round them. They die out at its end, 20 m before the road.
    const sa=dy*bx-dx*by,knobs=1.8*(1.1*Math.sin(along*.13+1.7*Math.sin(sa*.05))*Math.sin(sa*.16+.8*Math.sin(along*.06))
      +.5*Math.sin(along*.27+sa*.21+1.1))*smooth((along-S.foot+60)/40)*(1-smooth((along-last+25)/25));
    outer=Math.max(outer,z0+slope*(last-Math.min(along,last))-.16*Math.max(0,along-last)+1.6*Math.min(1,side*side)-.12*width*Math.max(0,side-1)+knobs*(1-smooth(side-.8)));
  }
  // The rim is not round: it rises and falls a little, highest to the north-east.
  outer+=4*Math.cos(a-.9)*smooth(1-Math.abs(s)*3)+2.2*Math.sin(3*a+1.3)*smooth(1-Math.abs(s)*4);
  // The crater: steep inner walls down to a flat floor.
  const u=r/S.rim,rimZ=S.top+4*Math.cos(a-.9)+2.2*Math.sin(3*a+1.3);
  const floorZ=S.top-S.depth,inner=floorZ+(rimZ-floorZ)*smooth((r-S.floor)/(S.rim-S.floor))-1.5*smooth(1-u*1.4);
  let z=smin(outer,inner+(u>1?(u-1)*S.rim*.9:0),7);
  // The breach: a channel cut through the rim at the level of the crater floor, falling
  // gently outwards until it meets the flank, and the gully it opens down the flank.
  const off=turn(a-breach.angle),side=Math.abs(off)*Math.max(r,20);
  const width=breach.width+.07*Math.max(0,r-S.rim),w=Math.exp(-(side*side)/(width*width));
  const gully=(9-6*smooth(s))*smooth(s*6)*(1-smooth((s-.8)/.2));
  z-=gully*w;
  const sill=S.top-S.depth+1.5-.12*Math.max(0,r-S.rim*.6);
  z+=(Math.min(z,sill)-z)*w*smooth((r-S.floor)/(S.rim*.25))*(1-smooth((s-.3)/.2));
  if(s>-.6&&s<1.05){
    // Barrancos: narrow radial gullies with broad ridges between, deeper down the flank.
    const deep=smooth((s-.06)/.3)*(1-smooth((s-.78)/.2));
    const wave=Math.abs(Math.sin(5.5*a+.35*Math.sin(r*.021)+.7));
    z-=4.2*deep*(Math.pow(1-wave,3)-.18);
    // Lobes of old lava flows: low tongues running down the fall line.
    const lobe=Math.sin(13*a+2.1*Math.sin(r*.012+a*3))*Math.sin(r*.031+4*a);
    z+=1.6*smooth((s-.12)/.3)*(1-smooth((s-.9)/.12))*Math.max(0,lobe);
  }
  // Old mounds in the path below the breach, the remains of earlier lobes and a small
  // cone on the lower flank: a new flow parts round them and leaves islands of old ground.
  if(along>260&&along<500){
    const side=dy*bx-dx*by;
    for(const [a0,c0,h,w] of oldMounds){const u=along-a0,v=side-c0;z+=h*Math.exp(-(u*u+v*v)/(w*w))}
  }
  return z;
}
// The natural ground h at (x,y) with the cone on it.
export function volcanoCone(x,y,h){
  if(!volcanoNear(x,y))return h;
  return smax(h,coneHeight(x,y),5);
}

// ---- Ground, cover and zone ----
const scoria=rgb('3d3532'),ash=rgb('5a514b'),rust=rgb('7a4430'),sulphur=rgb('a79a52'),oldFlow=rgb('2b2827');
// How bare the cone is (0 on the forested old edifice, 1 on the young cone): nothing grows there.
export function volcanoBare(x,y){
  if(!volcanoNear(x,y))return 0;
  const r=Math.hypot(x-S.x,y-S.y),s=coneShare(r);
  // The edge of the bare scoria lies about the break of slope and wanders up and down the
  // flank: the forest climbs the ridges between the barrancos in tongues, the scoria runs
  // down the gullies, and a fine wobble breaks every line.
  const a=Math.atan2(y-S.y,x-S.x),ridge=Math.abs(Math.sin(5.5*a+.35*Math.sin(r*.021)+.7));
  const edge=.5+.05*Math.sin(4*a+1.1)+.035*Math.sin(9*a+.4)-.11*(ridge-.6)+.03*Math.sin(x*.083+2*Math.sin(y*.061))*Math.sin(y*.077+1.7*Math.sin(x*.052));
  return 1-smooth((s-edge+.06)/.16);
}
// How closed the forest of the old edifice is at (x,y), 0..1: closed on the lower flanks,
// thinning to single pines and scrub up to the bare young cone; beyond the foot it runs on
// into the land round about with a ragged edge (the world's woods(), world.js).
// Its outer edge is no circle: it reaches out in lobes down the old gullies and fans (the same
// waves as the barrancos of the bare cone) and thins out over some 50 to 150 m, in patches,
// into the open country and the pine woods round about.
const woodsReach=S.foot+170;
export function volcanoWoods(x,y){
  if(Math.abs(x-S.x)>=woodsReach||Math.abs(y-S.y)>=woodsReach)return 0;
  const dx=x-S.x,dy=y-S.y,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx);
  const gully=Math.abs(Math.sin(5.5*a+.35*Math.sin(r*.021)+.7));
  const out=S.foot-45+26*Math.sin(3*a+.4)+14*Math.sin(7*a+1.9)+8*Math.sin(x*.031+y*.027)+40*(gully-.6);
  const width=60+45*(.5+.5*Math.sin(2*a+1.1)),patch=.5+.5*Math.sin(x*.047+1.4*Math.sin(y*.039))*Math.sin(y*.043+1.1*Math.sin(x*.035));
  const edge=1-smooth((r-out)/width);
  return (1-volcanoBare(x,y))*edge*(1-(1-edge)*.8*patch)*(1-visitorClearing(x,y));
}
// The ground's own moisture under that forest, 0 dry .. 1 soaked: a floor of moss and needles
// over ash soil, damp all year, in patches damper still. It is a property of the soil, the same
// for every fire whatever lights it (fire-world.js): a small fire creeps there and mostly goes
// out, as do most spot fires of the volcano's bombs; a fire with more heat than the floor is
// wet, such as the lava's, burns it all the same.
export function volcanoFloorMoisture(x,y){
  const wood=volcanoWoods(x,y);
  return wood>0?wood*(.6+.09*Math.sin(x*.071+1.3*Math.sin(y*.053))+.09*Math.sin(y*.083-.9*Math.sin(x*.047))):0;
}
// The Centro de Visitantes stands on the fan in front of the breach, in the way of the lava
// (buildings/visitor-centre.js); its site, and a fan of open ground from its terrace towards
// the crater, are kept free of the forest.
// The upper cone and the visitor centre's site are authored land: the open country grows its
// forest on the lower flanks only, and round the centre.
export const volcanoAuthored=(x,y)=>Math.max(volcanoNear(x,y)?volcanoBare(x,y):0,visitorCover(x,y));
// The bare cone for the zone map and the HUD.
export const inVolcano=(x,y)=>volcanoBare(x,y)>.5;
// The colour of the ground c at (x,y) on the cone: dark scoria and ash, rust-red
// scoria round the rim, sulphur stains in the crater, dark tongues of old flows.
export function volcanoTint(x,y,c,light=1){
  const bare=volcanoBare(x,y);
  if(bare<=0)return c;
  const dx=x-S.x,dy=y-S.y,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx),s=coneShare(r);
  // Streaks down the fall line: scoria slides and ash washes.
  const streak=.5+.5*Math.sin(41*a+2.3*Math.sin(r*.05))*Math.sin(17*a+r*.011);
  let t=ash.map((v,k)=>v+(scoria[k]-v)*(.35+.65*streak));
  const red=smooth(1-Math.abs(s)*5)*(.5+.5*Math.sin(7*a+.4));
  t=t.map((v,k)=>v+(rust[k]-v)*.7*red);
  if(s<0){
    // The crater: yellow-grey sulphur where the fumaroles were.
    const sul=Math.max(0,Math.sin(x*.11+1.7*Math.sin(y*.09))*Math.sin(y*.13+1.3*Math.sin(x*.07)));
    t=t.map((v,k)=>v+(sulphur[k]-v)*.55*sul*smooth(-s*3));
  }
  const lobe=Math.sin(13*a+2.1*Math.sin(r*.012+a*3))*Math.sin(r*.031+4*a);
  if(s>.1)t=t.map((v,k)=>v+(oldFlow[k]-v)*.6*smooth(lobe*3));
  const grain=.92+.1*Math.sin(x*.37+2*Math.sin(y*.29))*Math.sin(y*.41+1.5*Math.sin(x*.23));
  return c.map((v,k)=>v+(t[k]*grain*light-v)*bare);
}
export const volcanoZone={key:'volcano',name:S.name,type:S.type,color:S.color,test:inVolcano};

// ---- The far copy and the rock of the crater ----
// The mountain is drawn in full only within 550 m, as all land is. Beyond that a coarse
// copy of its cone stands in (material landmarkFar, the renderer fades it in from 430 m
// and keeps it to 1600 m), so that it is seen from the roads all round and from the town.
// height: the world's elevation; tint(x,y): the colour of the ground there.
export function* addVolcano(land,route,{height,tint,detail,obstacle,forest}){
  const rand=random(90211);
  // The far copy: rings of broad flat splats over the whole mountain down to the plain.
  // Beyond 550 m the world draws no land from the ground, so without them the forested
  // old edifice would be missing and the bare cone would float over the treeline.
  // Rings every 5 m of splats 5.5 m apart, staggered: so dense that they cover the cone
  // fully (between sparser rings what stands behind the summit, the column or its glow,
  // showed through as bands). On the forested edifice, where nothing glows behind, rings
  // every 7 m of splats 7.5 m apart, lifted to the height of the canopy and in its colours.
  for(let r=6;r<S.foot+40;){
    if(due())yield;
    const forested=r>S.brk-40,step=forested?7:5,n=Math.max(6,Math.round(TAU*r/(forested?7.5:5.5)));
    for(let k=0;k<n;k++){if(due())yield;
      // (Each a little off its ring, so that the rings do not show as lines.)
      const a=(k+.5*(Math.round(r/step)%2)+rand(-.25,.25))/n*TAU,rr=r+rand(-1.5,1.5),x=S.x+rr*Math.cos(a),y=S.y+rr*Math.sin(a);
      const bare=volcanoBare(x,y),wood=volcanoWoods(x,y);
      // The copy ends in the land round about: towards the foot ever fewer splats, sunk into it.
      const fade=1-smooth((rr-S.foot+30)/60);
      if(rand(0,1)>fade)continue;
      const z=height(x,y),g=[(height(x+2,y)-height(x-2,y))/4,(height(x,y+2)-height(x,y-2))/4];
      const size=(forested?7.4:5.6)+.008*r;
      // Gullies a little darker, ridges a little lighter: from afar their shading reads.
      const hollow=(height(x+6,y)+height(x-6,y)+height(x,y+6)+height(x,y-6)-4*z)/36;
      const shade=(1-Math.max(-.25,Math.min(.25,hollow*2.2)))*(1-.25*wood*rand(0,1));
      // The forest: dark pine green over the ground's colour, standing as high as the crowns.
      const col=tint(x,y).map((c,i)=>(c+(canopy[i]-c)*Math.min(1,wood*1.3))*shade);
      // (Flat where the forest is thin, thick only where it closes: render.js draws the flat ones
      // exactly, so that smoke in front of the cone does not show their rings as scales.)
      land.add(x,y,z-.3+9*wood*(1-bare)-1.5*(1-fade),size*Math.hypot(1,g[0],g[1]),size,.5+2.5*wood**3,col,Math.atan2(g[1],g[0]),.98,landmarkLayer,g[0],g[1],M.landmarkFar);
    }
    r+=step;
  }
  // A skirt of the land round the mountain, out to 260 m beyond its foot, in the colours of
  // the ground and its forest, ever thinner outwards: seen from the ground beyond 550 m the
  // world draws no land, and without it the mountain stood on a band of haze over the treeline.
  // (Sunk a little into the ground: where the world's land is drawn too, that wins.)
  for(let r=S.foot+40;r<S.foot+260;r+=10){
    if(due())yield;
    const n=Math.round(TAU*r/10),thin=(r-S.foot-40)/220;
    for(let k=0;k<n;k++){if(due())yield;
      if(rand(0,1)<thin*thin)continue;
      const a=(k+rand(-.3,.3))/n*TAU,rr=r+rand(-3,3),x=S.x+rr*Math.cos(a),y=S.y+rr*Math.sin(a);
      const z=height(x,y),g=[(height(x+4,y)-height(x-4,y))/8,(height(x,y+4)-height(x,y-4))/8];
      const col=tint(x,y).map((c,i)=>(c+(canopy[i]-c)*.55)*rand(.85,1.05));
      land.add(x,y,z-.6,9.5*Math.hypot(1,g[0],g[1]),9.5,.4,col,Math.atan2(g[1],g[0]),.98*(1-.5*thin),landmarkLayer,g[0],g[1],M.landmarkFar);
    }
  }
  plantEdifice(route,{height,obstacle,forest});
  // Rock of the crater walls: banks of dark lava and red scoria, in layers.
  const basalt=rgb('2e2a29'),redScoria=rgb('6b3a2a'),grey=rgb('4a4440');
  for(let i=0;i<2600;i++){
    if(due())yield;
    const a=rand(0,TAU),r=S.floor+rand(0,1)*(S.rim+6-S.floor),x=S.x+r*Math.cos(a),y=S.y+r*Math.sin(a);
    const off=Math.abs(turn(a-breach.angle));
    const z=height(x,y),g=[(height(x+.5,y)-height(x-.5,y)),(height(x,y+.5)-height(x,y-.5))],steep=Math.hypot(...g);
    if(steep<.45&&r<S.rim-4)continue;
    const band=Math.sin(z*.55+.6*Math.sin(a*5));
    const col=shade(band>.35?redScoria:band<-.5?grey:basalt,rand(.8,1.15));
    const s=rand(.5,1.9);
    detail.clast(x,y,z-.2*s,s*1.6,s*1.2,s*(off<.3?.6:.9),a+Math.PI/2,col);
  }
  // The undergrowth of the pine wood (litter, ferns, stones) does not grow on the bare scoria of the cone.
  if(forest.understory){let n=0;for(const t of forest.understory){if(due())yield;if(volcanoBare(t.x,t.y)<.4)forest.understory[n++]=t;}forest.understory.length=n}
  yield* addVisitorCentre(land,route,{height,obstacle,forest,detail});
  // Blocks and bombs thrown out in eruptions long ago, strewn over the upper cone.
  for(let i=0;i<520;i++){
    if(due())yield;
    const a=rand(0,TAU),r=S.rim+Math.pow(rand(0,1),1.6)*(S.foot*.55),x=S.x+r*Math.cos(a),y=S.y+r*Math.sin(a);
    if(volcanoBare(x,y)<.5)continue;
    const s=rand(.25,1.4)*(1-.5*coneShare(r));
    detail.clast(x,y,height(x,y)-.1*s,s*1.3,s,s*.8,rand(0,TAU),shade(rand(0,1)<.2?redScoria:basalt,rand(.75,1.2)));
  }
}

// The forest of the old edifice: Canary pines, 9 to 20 m high, in loose clusters, closed on
// the lower flanks and thinning to single pioneer pines and junipers up to the bare cone
// (volcanoWoods). Pines are woodland trees: the fire burns them (fire-world.js) and the
// lava buries them like any other tree.
const canopy=rgb('2f3d28');
function plantEdifice(route,{height,obstacle,forest}){
  const rand=random(77031),idx=forest.index;
  for(let gy=S.y-woodsReach;gy<S.y+woodsReach;gy+=9)for(let gx=S.x-woodsReach;gx<S.x+woodsReach;gx+=9){
    const x=gx+rand(-4,4),y=gy+rand(-4,4),w=volcanoWoods(x,y),pick=rand(0,1),h=rand(0,1),a=rand(0,TAU),variant=Math.floor(rand(0,3));
    // Clusters and glades: a slow pattern takes out a share of the places.
    const glade=.5+.3*Math.sin(x*.043+1.7*Math.sin(y*.031))*Math.sin(y*.051+1.3*Math.sin(x*.027));
    if(pick>w*(.55+.6*glade)||route.nearest(x,y).d<9)continue;
    // Up at the edge of the bare cone fewer and smaller trees, and junipers among them.
    const high=1-smooth((w-.2)/.6),type=high>.5&&rand(0,1)<.4?'juniper':rand(0,1)<.2?'umbrella':'pine';
    const tall=(type==='juniper'?rand(3,6):9+11*h)*(1-.45*high);
    forest.trees.push({model:idx[type][variant],x,y,z:height(x,y),scale:tall/10,c:Math.cos(a),s:Math.sin(a),tint:rand(.86,1.08)});
    if(type!=='juniper')obstacle(x,y,.034*tall);
  }
}
