// The Cortijo del Romero: a farmstead in the heath of the Campos de Lavanda, west of the
// Wawona road, where a small valley opens between the heath, the savanna and the cherry
// valley. Round a yard of packed earth stand the house (whitewashed, two storeys, tiled
// roof, green shutters), the barn of rendered stone with its two cart gates and the stable;
// beside the yard the round threshing floor (era) of stone slabs in a kerb of upright
// stones, and the well with its two stone posts, beam and pulley. In the valley floor lie the
// lavender field and the wheat field (farmland.js, the fields of label 'Cortijo …'), on the
// slope behind the house the olive grove in rows; dry-stone walls enclose all three, with
// gaps for the gates. Sheep graze on the slope beside the threshing floor. A field track,
// the Camino del Cortijo (side-roads.js), comes down a dry valley from the Camino de los Cerezos.
//
// Built like the houses of the old town (README "Häuser bauen", house.js and kit.js): boxes
// for everything built, soft splats only for plants and the sheep; FAR (8) boxes are drawn at
// any distance, NEAR (12) within 150 m, CLOSE (15) within 60 m. The three buildings are rain
// shelters (route.rainShelters) as every house is: a meteor, the tornado or the lava bring
// each down as a whole, the healing wave raises it again, and the world remembers it
// (meteor.js, world-memory.js). Walls, buildings, the well, the trees and the bales stop
// the car (obstacles).
//
// The ground: cortijoTerrace levels the plot of yard, buildings and threshing floor into the
// slope (world.js naturalElevation), fading into it over 12 m; cortijoCover marks the built
// parts (the yard with its buildings, the threshing floor, the walled fields and grove) as
// authored land, where the open country grows nothing of its own (world.js authored); between
// them the heath grows on, and the sheep graze in it. cortijoPaving marks the yard and the
// threshing floor, where no grass grows.
import {rgb,shade,random,TAU} from '../cloud.js';
import {smooth} from '../regions.js';
import {makeFrame,pot,FAR,NEAR,CLOSE,STONE,PLANKS,FLAGS} from './kit.js';
import {buildHouse} from './house.js';
import {fields,fieldAt} from '../farmland.js';
import {due} from '../engine/steps.js';

export const cortijo={name:'Cortijo del Romero',type:'Farm',color:'#c9a86a',x:-1886,y:-981};
// The field track from the Camino de los Cerezos down the dry valley to the yard (side-roads.js;
// its first point is moved onto a corner of that lane).
export const cortijoLane='Camino del Cortijo';
export const cortijoAccess=[[-1778,-468],[-1745,-487],[-1714,-522],[-1700,-580],[-1690,-650],[-1692,-760],[-1700,-850],[-1730,-905],[-1785,-940],[-1818,-972],[-1836,-992],[-1872,-993]];

// The levelled plot: yard, buildings and threshing floor.
const plot={x0:-1918,x1:-1838,y0:-1013,y1:-950,fade:12};
const yard={x0:-1906,x1:-1868,y0:-1000,y1:-962};
const era={x:-1849,y:-1003,r:6.4};
const well={x:-1880,y:-989};
// The olive grove on the slope behind the house: rows across the slope, 7 m apart.
const grove={x0:-1866,x1:-1800,y0:-950,y1:-906,step:7.2};
// The farmstead without its fields, for the zone.
const farmBox={x0:-1926,x1:-1792,y0:-1021,y1:-898};
const boxDistance=(b,x,y)=>Math.hypot(Math.max(b.x0-x,0,x-b.x1),Math.max(b.y0-y,0,y-b.y1));
export const cortijoFields=()=>fields.filter(f=>f.farm===cortijo.name);
// The farm with its fields: the zone of the map (zones.js).
export function inCortijo(x,y){
  if(boxDistance(farmBox,x,y)<4)return true;
  return cortijoFields().some(f=>x>f.x0-6&&x<f.x1+6&&y>f.y0-6&&y<f.y1+6);
}

let level=null;
function levelOf(ground){
  if(level!==null)return level;
  const z=[];
  for(let y=plot.y0+2;y<=plot.y1-2;y+=4)for(let x=plot.x0+2;x<=plot.x1-2;x+=4)z.push(ground(x,y));
  z.sort((a,b)=>a-b);
  return level=Math.round(z[Math.floor(z.length*.5)]*20)/20;
}
export const cortijoLevel=()=>level;
// The ground z at (x,y) with the plot levelled into it. ground(x,y): the natural ground, to find the level.
export function cortijoTerrace(x,y,z,ground){
  const out=boxDistance(plot,x,y);
  if(out>=plot.fade)return z;
  return z+(levelOf(ground)-z)*(1-smooth(out/plot.fade));
}
// Authored land: 1 on the built parts, fading out over 5 m round them.
const built=[{x0:-1918,x1:-1858,y0:-1002,y1:-951},{x0:grove.x0-3.5,x1:grove.x1+3.5,y0:grove.y0-3.5,y1:grove.y1+3.5}];
export function cortijoCover(x,y){
  if(x<-2000||x>-1782||y<-1076||y>-888)return 0;
  let out=Math.max(0,Math.hypot(x-era.x,y-era.y)-era.r-.8);
  for(const b of built)out=Math.min(out,boxDistance(b,x,y));
  for(const f of cortijoFields())out=Math.min(out,boxDistance({x0:f.x0-2.5,x1:f.x1+2.5,y0:f.y0-2.5,y1:f.y1+2.5},x,y));
  return out>=5?0:1-smooth(out/5);
}
// Bare, trodden ground without grass: the yard and the threshing floor.
export function cortijoPaving(x,y){
  if(boxDistance(plot,x,y)>2)return 0;
  const inYard=1-smooth(boxDistance(yard,x,y)/1.2),onEra=1-smooth((Math.hypot(x-era.x,y-era.y)-era.r)/.8);
  return Math.max(inYard,onEra);
}

const C={
  lime:['b9b1a0','a99f8d','c4bcaa','9d9482'].map(rgb),cap:rgb('cfc7b5'),slab:['b7ae9b','a8a08e','c2b9a6'].map(rgb),
  wood:rgb('6b5238'),iron:rgb('2f3132'),rope:rgb('9a8a68'),straw:rgb('d4b560'),water:rgb('1e2a2c'),
  wool:['e9e1cf','ded5c1','f0ead9','cfc5b0'].map(rgb),face:rgb('2e2925')
};

// Builds the farm on the land. route: rainShelters, obstacles; height(x,y): the world's ground;
// obstacle(x,y,r,top,bottom); forest {trees,understory,index,fell}. Returns its record.
export function* addCortijo(land,route,{height,obstacle,forest}){
  const rand=random(0xc0471),first=land.count,z0=levelOf(height);
  // Nothing of the forest stands on the farm; the crops in its fields stay.
  const site=t=>cortijoCover(t.x,t.y)>=.5;
  forest.fell(route.obstacles,site,{under:t=>site(t)&&!fieldAt(t.x,t.y),solids:site});
  const env={height,obstacle,shelters:route.rainShelters,lamps:[]},houses=[];
  // ---- The buildings -------------------------------------------------------------------
  // The house on the north side of the yard, its front to the south.
  houses.push(buildHouse(land,{id:'cortijo-casa',at:[-1902,-962],angle:0,width:17,depth:8.2,bays:5,seed:4101,
    colours:{wall:'f2ede1',base:'efe8da',plinth:'c9b48f',shutter:'3f6652',door:'5a3e28',tile:'b5653f',stone:'b3a996',trim:'f6f2e8'},
    style:{plinth:.75,plinthKind:'render',surround:'band',bandWidth:.16,cornice:'rafters',band:false,flowers:.6,groundShutters:true,grilles:.8,utilities:false},
    floors:[{h:3.2,bays:['window','window','door','window','window']},{h:2.8,bays:['small','window','window','window','small']}],
    roof:{type:'gable',pitch:.42,chimneys:[[.2,.62],[.78,.4]],aerial:0},left:{open:true},right:{open:true},
    lamps:[{u:10.4,z:2.75}]},env));
  if(due())yield;
  // The barn on the west side, its front to the yard: two cart gates and a loft hatch.
  houses.push(buildHouse(land,{id:'cortijo-granero',at:[-1907,-995],angle:Math.PI/2,width:15,depth:8,bays:3,seed:4102,
    colours:{wall:'d8c9a8',plinth:'a99b80',shutter:'6b4a30',door:'6b4a30',tile:'a95a3c',stone:'a89f8e',trim:'e6dcc6'},
    style:{plinth:.5,quoins:true,cornice:'rafters',band:false,shutters:false,grilles:0,utilities:false},
    floors:[{h:4.4,bays:['gate','window','gate']}],
    roof:{type:'gable',pitch:.45,chimneys:[],aerial:0},left:{open:true},right:{open:true}},env));
  if(due())yield;
  // The stable on the east side, its front to the yard.
  houses.push(buildHouse(land,{id:'cortijo-cuadra',at:[-1868,-971],angle:-Math.PI/2,width:12,depth:6.2,bays:4,seed:4103,
    colours:{wall:'ece5d5',plinth:'b8a98b',shutter:'5b4330',door:'5b4330',tile:'b0613f',stone:'aba290',trim:'f0e9da'},
    style:{plinth:.6,plinthKind:'render',cornice:'rafters',band:false,flowers:0,grilles:0,utilities:false},
    floors:[{h:3,bays:['door','small','gate','small']}],
    roof:{type:'gable',pitch:.38,chimneys:[],aerial:0},left:{open:true},right:{open:true}},env));
  if(due())yield;
  // Pots by the door of the house, a bench under the windows.
  const house=houses[0],front=makeFrame(land,[-1902,-962],0,house.base);
  for(const [u,k] of [[6.6,2],[7.1,0],[10.0,1],[10.6,2],[13.4,0]])pot(front,rand,u,-.45,-.1,1.2+rand(0,.4),k);
  front.slab(1.6,3.6,-.62,-.22,.38,.45,C.wood,NEAR);
  for(const u of [1.75,3.45])front.slab(u-.05,u+.05,-.6,-.24,-.12,.38,C.wood,CLOSE);
  obstacle(...front.P(2.6,-.45,0).slice(0,2),.5,house.base+1.4,house.base);

  // ---- The yard: bales of straw by the barn, a cart ---------------------------------------
  const yardFrame=makeFrame(land,[0,0],0,z0);
  for(let k=0;k<7;k++){
    const row=k<4?0:1,u=-1903.2+(row?(k-4)*1.25+.6:k*1.25),v=-975.5+(row?.05:0),z=row*.48;
    yardFrame.box([u,v,z+.24],[.58,.4,.24],shade(C.straw,rand(.85,1.05)),FAR,rand(-.05,.05));
  }
  obstacle(-1901,-975.5,1.6,z0+.96,z0);obstacle(-1898.5,-975.5,1.2,z0+.96,z0);
  // A two-wheeled cart, its shafts on the ground.
  {
    const g=makeFrame(land,[-1895,-994],.35,z0),w=C.wood;
    g.slab(-1.1,1.1,-.7,.7,.62,.7,shade(w,1.08),NEAR);
    for(const v of [-.7,.7])g.slab(-1.1,1.1,v-.04,v+.04,.7,1.05,w,NEAR);
    g.slab(1.06,1.14,-.7,.7,.7,1.05,w,NEAR);
    // The wheels: a rim of twelve felloes and two spokes across.
    for(const v of [-.82,.82]){
      for(let k=0;k<12;k++){const a=k*TAU/12;g.free([.55*Math.cos(a),v,.56+.55*Math.sin(a)],[.15,.04,.035],[-Math.sin(a),0,Math.cos(a)],[0,1,0],shade(w,.8),NEAR)}
      g.slab(-.55,.55,v-.025,v+.025,.53,.59,shade(w,.75),NEAR);g.slab(-.03,.03,v-.025,v+.025,.02,1.1,shade(w,.75),NEAR);
    }
    for(const v of [-.45,.45])g.free([-2,v,.3],[.95,.04,.04],[1,0,.3],[0,1,0],w,NEAR);
    obstacle(...g.P(0,0,0).slice(0,2),1.2,z0+1.05,z0);
  }
  if(due())yield;

  // ---- The threshing floor: slabs in rings inside a kerb of upright stones ------------------
  {
    const zf=height(era.x,era.y);
    const g=makeFrame(land,[era.x,era.y],0,zf);
    g.box([0,0,.02],[.75,.75,.1],shade(C.slab[0],rand(.9,1.05)),{layer:8,material:FLAGS.material},rand(0,1));
    for(const [r0,r1,n] of [[.7,2.2,8],[2.2,3.7,14],[3.7,5.1,20],[5.1,6.1,26]]){
      for(let k=0;k<n;k++){
        const a=(k+.5*(n%2))*TAU/n+rand(-.04,.04),r=(r0+r1)/2,half=[(r1-r0)/2+.02,r*Math.PI/n+.02,.1];
        g.box([Math.cos(a)*r,Math.sin(a)*r,.02+rand(-.012,.012)],half,shade(C.slab[k%3],rand(.86,1.06)),{layer:8,material:FLAGS.material},a);
      }
    }
    const kerb=44;
    for(let k=0;k<kerb;k++){
      const a=k*TAU/kerb+rand(-.02,.02),r=era.r-.12,h=rand(.22,.38);
      g.box([Math.cos(a)*r,Math.sin(a)*r,h/2-.06],[.13,era.r*Math.PI/kerb+.01,h/2+.06],shade(C.lime[k%4],rand(.86,1.04)),{layer:k%2?12:8,material:STONE.material},a);
    }
    // The threshing sledge (trillo) leaning on the kerb.
    g.box([era.r+.25,1.2,.25],[.06,.6,.35],C.wood,{layer:12,material:PLANKS.material},.2);
  }
  if(due())yield;

  // ---- The well: a round parapet, two stone posts, a beam with a pulley and a bucket ---------
  {
    const zw=height(well.x,well.y),g=makeFrame(land,[well.x,well.y],.4,zw),n=12;
    for(let k=0;k<n;k++){
      const a=k*TAU/n;
      g.box([Math.cos(a)*.86,Math.sin(a)*.86,.38],[.16,.25,.44],shade(C.lime[k%4],rand(.88,1.05)),{layer:8,material:STONE.material},a);
      g.box([Math.cos(a)*.86,Math.sin(a)*.86,.86],[.22,.27,.05],shade(C.cap,rand(.92,1.04)),{layer:12},a);
    }
    g.soft(0,0,.25,.62,.62,.02,C.water,.98,8);
    for(const s of [-1,1])g.slab(s*1.02-.16,s*1.02+.16,-.16,.16,-.1,2.25,shade(C.lime[2],.95),{layer:8,material:STONE.material});
    g.slab(-1.2,1.2,-.09,.09,2.25,2.42,C.wood,NEAR);
    g.slab(-.12,.12,-.05,.05,1.95,2.25,C.iron,CLOSE);
    g.slab(-.012,.012,-.012,.012,1.2,1.95,C.rope,CLOSE);
    g.slab(-.14,.14,-.14,.14,.95,1.2,shade(C.wood,.85),NEAR);
    obstacle(well.x,well.y,1.25,zw+2.42,zw);
  }

  // ---- Dry-stone walls round the fields and the grove --------------------------------------
  // Each wall is a row of blocks of laid stone (the shader draws the courses), each a little
  // different in height and line, with a coping of flat stones on edge in the near layer.
  function wall(ax,ay,bx,by,gaps=[]){
    const len=Math.hypot(bx-ax,by-ay),ux=(bx-ax)/len,uy=(by-ay)/len,angle=Math.atan2(uy,ux);
    let s=0;
    while(s<len-.2){
      const l=Math.min(len-s,rand(1.5,2.5)),m=s+l/2;
      if(!gaps.some(([g0,g1])=>m>g0&&m<g1)){
        const x=ax+ux*m,y=ay+uy*m,lo=Math.min(height(ax+ux*s,ay+uy*s),height(ax+ux*(s+l),ay+uy*(s+l))),h=rand(.82,1.02),off=rand(-.05,.05);
        const zt=height(x,y)+h;
        land.box([x-uy*off,y+ux*off,(lo-.25+zt)/2],[l/2+.02,rand(.28,.33),(zt-lo+.25)/2],angle,shade(C.lime[Math.floor(rand(0,4))],rand(.86,1.04)),{layer:8,material:STONE.material});
        for(let c=-l/2+.2;c<l/2-.1;c+=rand(.32,.46)){
          const cx=x+ux*c,cy=y+uy*c;
          land.box([cx,cy,zt+.1],[rand(.1,.16),rand(.27,.32),.12],angle+rand(-.12,.12),shade(C.cap,rand(.8,1.02)),{layer:12,material:STONE.material});
        }
        for(let c=-l/2;c<=l/2;c+=.9)obstacle(x+ux*c,y+uy*c,.45,zt);
      }
      s+=l;
    }
  }
  // A wall round a rectangle; gates: [side, from, to] in metres along that side.
  function enclose({x0,x1,y0,y1},gates=[]){
    const g=side=>gates.filter(q=>q[0]===side).map(q=>[q[1],q[2]]);
    wall(x0,y0,x1,y0,g('s'));wall(x1,y0,x1,y1,g('e'));wall(x1,y1,x0,y1,g('n'));wall(x0,y1,x0,y0,g('w'));
  }
  const [lavender,wheat]=['lavender','wheat'].map(crop=>cortijoFields().find(f=>f.crop===crop));
  enclose({x0:lavender.x0-1.5,x1:lavender.x1+1.5,y0:lavender.y0-1.5,y1:lavender.y1+1.5},[['e',20,24.5]]);
  if(due())yield;
  enclose({x0:wheat.x0-1.5,x1:wheat.x1+1.5,y0:wheat.y0-1.5,y1:wheat.y1+1.5},[['e',40,44.5]]);
  if(due())yield;
  enclose({x0:grove.x0-3,x1:grove.x1+3,y0:grove.y0-3,y1:grove.y1+3},[['s',2,6.5],['w',4,8]]);
  if(due())yield;

  // ---- The olive grove: old trees in rows ---------------------------------------------------
  const olives=forest.index.olive,trees=[];
  for(let y=grove.y0+2;y<=grove.y1-1;y+=grove.step)for(let x=grove.x0+2;x<=grove.x1-1;x+=grove.step){
    if(rand(0,1)<.05)continue;
    const px=x+rand(-.5,.5),py=y+rand(-.5,.5),tall=rand(4.2,5.8),a=rand(0,TAU);
    const t={model:olives[Math.floor(rand(0,olives.length-.01))],x:px,y:py,z:height(px,py),scale:tall/10,c:Math.cos(a),s:Math.sin(a),tint:rand(.9,1.06)};
    forest.trees.push(t);trees.push(t);
    obstacle(px,py,.034*tall*1.4,t.z+tall,t.z);
  }
  if(due())yield;

  // ---- Sheep grazing between the grove and the threshing floor --------------------------------
  const flock=[];
  for(let k=0;k<16;k++){
    const a=rand(0,TAU),d=Math.sqrt(rand(0,1))*14,x=-1818+Math.cos(a)*d*1.3,y=-1019+Math.sin(a)*d*.65,turn=rand(0,TAU);
    const g=makeFrame(land,[x,y],turn,height(x,y)),wool=C.wool[k%4],lamb=k%5===4?.72:1,graze=rand(0,1)<.6;
    // Far: one woolly body; near: belly, rump, neck, head, ears, legs.
    g.soft(0,0,.62*lamb,.55*lamb,.32*lamb,.3*lamb,shade(wool,.92),.96,8);
    g.soft(-.25*lamb,0,.66*lamb,.3*lamb,.29*lamb,.28*lamb,shade(wool,rand(.95,1.05)),.95,12);
    g.soft(.2*lamb,0,.68*lamb,.28*lamb,.27*lamb,.27*lamb,shade(wool,rand(.95,1.05)),.95,12);
    const hx=.6*lamb,hz=(graze?.3:.78)*lamb;
    g.soft(hx-.08*lamb,0,(hz+.62*lamb)/2,.14*lamb,.11*lamb,.12*lamb,shade(wool,.9),.95,12);
    g.soft(hx,0,hz,.13*lamb,.08*lamb,.09*lamb,C.face,.97,12);
    for(const s of [-1,1])g.soft(hx-.06*lamb,s*.1*lamb,hz+.06*lamb,.06*lamb,.03*lamb,.02*lamb,C.face,.95,15);
    for(const [u,v] of [[.3,.13],[.3,-.13],[-.32,.13],[-.32,-.13]])g.soft(u*lamb,v*lamb,.2*lamb,.035,.035,.2*lamb,C.face,.97,15);
    flock.push([x,y]);
  }

  // ---- The structure for rain, lava, meteor and storm is each house's own (house.js). ------
  const record={...cortijo,level:z0,houses:houses.map(h=>({id:h.id,x0:h.x0,y0:h.y0,x1:h.x1,y1:h.y1,top:h.top,counts:h.counts})),
    era,well,grove,olives:trees.length,flock:flock.length,fields:cortijoFields().map(f=>f.label),splats:land.count-first};
  route.cortijo=record;
  return record;
}
