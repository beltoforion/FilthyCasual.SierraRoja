// Turbera de los Abedules: a dense birch wood with a bog in the low ground,
// around the forest track Senda del Otoño where it leaves the plain and climbs
// the hill to the west. Silver and downy birches of every age, from saplings to
// 24 m, leaning and fallen ones, stumps, clumps of spruce on the hill and black
// alders at the water; under them bracken, bilberry, heather, moor grass, moss,
// fallen leaves, fly agarics and lichen-covered stones. In the bog, dark still
// pools that mirror the trees and the sky (pond-water.js), mud margins, sedge
// tussocks, reeds, cotton grass, peat moss, bulrushes, water lilies, sunken
// trunks and dead birches standing in the water.
import {TAU,clamp,random,rgb,shade} from './cloud.js';
import {smooth} from './regions.js';
import {birch,birchLeaves,alder,brackenFern,bilberry,heather,moorGrass,mossCushion,birchLitter,flyAgarics,boletes,
  lichenStone,birchSapling,fallenBirch,birchStump,sedgeTussock,reeds,cottonGrass,sphagnum,cattails,lilyPads} from './birch-flora.js';
import {swampSpruce,youngSpruce} from './conifers.js';
import {due} from './engine/steps.js';

export const birchWood={name:'Turbera de los Abedules',type:'Birch bog'};
// The destination: on the track in the birches above the bog, heading uphill to the west.
export const birchView={x:-358.2,y:461.7,angle:205.8*Math.PI/180};
// A photo position beside the first pool, looking over its water.
export const pondView={x:-224,y:522,angle:80*Math.PI/180};

// 0 outside the wood, 1 deep inside: ragged lobes over the hill, the slope and the bog.
// The pine woods to the east keep their ground.
export function birchCover(x,y){
  if(x< -510||x> -118||y<392||y>722)return 0;
  const lobe=(cx,cy,rx,ry)=>1-((x-cx)/rx)**2-((y-cy)/ry)**2;
  const outline=Math.max(lobe(-405,500,94,106),lobe(-300,562,86,116),lobe(-205,612,84,102),lobe(-250,455,78,44));
  const ragged=.10*Math.sin(x*.067+y*.041)+.07*Math.sin(x*.029-y*.079)+.05*Math.cos(x*.12+y*.10);
  const c=smooth((outline+ragged)*3);
  return c*smooth((-126-x)/16);
}

// The pools of the bog: centre, half axes, heading and the phases of their ragged
// shore. Their water level is found from the ground they lie in (pondLevels).
export const ponds=[
  {x:-226,y:536,rx:15,ry:9,angle:.25,pa:.4,pb:2.1},
  {x:-186,y:561,rx:20,ry:12,angle:-.35,pa:1.7,pb:.3},
  {x:-252,y:581,rx:11,ry:8,angle:.9,pa:2.9,pb:1.1},
  {x:-207,y:604,rx:26,ry:14,angle:.15,pa:.9,pb:3.6},
  {x:-161,y:628,rx:15,ry:10,angle:.6,pa:3.3,pb:.7},
  {x:-248,y:646,rx:14,ry:10,angle:-.5,pa:5.1,pb:2.6},
  {x:-197,y:672,rx:18,ry:11,angle:.3,pa:4.2,pb:5.3},
  {x:-272,y:612,rx:7,ry:5.5,angle:1.2,pa:.2,pb:4.4}
];
// Metres inside the shore of a pond (negative outside). The shader has the same formula (pond-water.js).
export function pondInside(p,x,y){
  const dx=x-p.x,dy=y-p.y,c=Math.cos(p.angle),s=Math.sin(p.angle);
  const u=(c*dx+s*dy)/p.rx+1e-6,v=(-s*dx+c*dy)/p.ry,a=Math.atan2(v,u);
  const edge=1+.13*Math.sin(3*a+p.pa)+.08*Math.sin(5*a+p.pb)+.04*Math.sin(8*a+p.pa+p.pb);
  return (edge-Math.hypot(u,v))*Math.min(p.rx,p.ry);
}
// The farthest a shore reaches from the centre, as a share of the larger half axis.
export const pondReach=1.25;
const swampBox={x0:-305,x1:-125,y0:505,y1:705};
// The pond with the most water at a place, and how far inside its shore it lies.
export function pondAt(x,y){
  if(x<swampBox.x0||x>swampBox.x1||y<swampBox.y0||y>swampBox.y1)return null;
  let best=null,inside=-Infinity;
  for(const p of ponds){
    if(Math.abs(x-p.x)>p.rx*pondReach+12||Math.abs(y-p.y)>p.rx*pondReach+12)continue;
    const d=pondInside(p,x,y);
    if(d>inside){inside=d;best=p}
  }
  return best&&{pond:best,inside};
}
// raw(x,y): the ground before the ponds are dug. Each pond lies a little below the
// lowest point of its shore.
let levelsFrom=null;
export function pondLevels(raw){
  if(levelsFrom===raw)return ponds;
  for(const p of ponds){
    let low=Infinity;
    for(let i=0;i<64;i++){
      const a=i*TAU/64,c=Math.cos(p.angle),s=Math.sin(p.angle);
      const edge=1+.13*Math.sin(3*a+p.pa)+.08*Math.sin(5*a+p.pb)+.04*Math.sin(8*a+p.pa+p.pb);
      const u=Math.cos(a)*p.rx*edge,v=Math.sin(a)*p.ry*edge;
      low=Math.min(low,raw(p.x+c*u-s*v,p.y+s*u+c*v));
    }
    p.level=low-.12;
    p.depth=.45+.012*Math.min(p.rx,p.ry)*2;
  }
  levelsFrom=raw;
  return ponds;
}
// The ground with the ponds dug into it: a shelving bottom inside the shore and a
// low muddy bank outside it that rises until it meets the land.
export function swampRelief(x,y,z,raw){
  const at=pondAt(x,y);
  if(!at||at.inside< -14)return z;
  pondLevels(raw);
  let ground=z;
  for(const p of ponds){
    if(Math.abs(x-p.x)>p.rx*pondReach+14||Math.abs(y-p.y)>p.rx*pondReach+14)continue;
    const s=pondInside(p,x,y);
    const target=s>0?p.level-p.depth*smooth(s/3.2)-.06*smooth(s/.6):p.level-s*.14;
    ground=Math.min(ground,target);
  }
  return ground;
}
export const swampNearby=(x,y)=>x>=swampBox.x0-14&&x<=swampBox.x1+14&&y>=swampBox.y0-14&&y<=swampBox.y1+14;

// How wet the ground is: 1 at the water, fading over the bog meadow around the pools.
export function bogness(x,y){
  const at=pondAt(x,y);
  if(!at)return 0;
  return smooth((at.inside+22)/18);
}

// Colour of the forest floor: yellow birch leaves, moss and grass; dark peat and
// mud in the bog.
export function birchTint(x,y,colour,light){
  const c=birchCover(x,y);
  if(c<=0)return colour;
  const p=.5+.5*Math.sin(x*.081+1.3*Math.sin(y*.057))*Math.cos(y*.069-x*.031);
  const leaf=[.46+.14*p,.36+.08*p,.16],moss=[.30,.36,.18];
  let target=leaf.map((v,k)=>v+(moss[k]-v)*.4*(1-p));
  const wet=bogness(x,y);
  if(wet>0){
    const peat=[.25,.22,.14],at=pondAt(x,y),mud=[.17,.14,.10];
    target=target.map((v,k)=>v+(peat[k]-v)*wet);
    if(at&&at.inside> -2.5)target=target.map((v,k)=>v+(mud[k]-v)*smooth((at.inside+2.5)/2.5));
  }
  const w=c*.85;
  return colour.map((v,k)=>v+(target[k]*light-v)*w);
}

// Ground-cover code for the grass shader (ground-cover.js): 3..4 is the birch floor
// (fallen leaves with grass), 4 open water (nothing grows), null elsewhere.
export function birchFloor(x,y){
  const at=pondAt(x,y);
  if(at&&at.inside>.15)return 4;
  const c=birchCover(x,y);
  return c>.02?3+Math.min(c,.999):null;
}

const palettes=[birchLeaves.gold,birchLeaves.amber,birchLeaves.turning,birchLeaves.late];
// Tree templates: shape variants of the birch in four autumn palettes.
const treeKinds={
  birch:{n:8,make:i=>birch(9101+i*17,{palette:palettes[i%4],crownBase:.42+.05*(i%3),radius:1.4+.25*(i%3),weep:i%2?1.15:.85,lean:.12+.08*(i%2)})},
  birchSlim:{n:4,make:i=>birch(9201+i*17,{palette:palettes[(i+1)%4],crownBase:.55,radius:1.0,weep:.8,girth:.11,lean:.2})},
  birchLeaning:{n:2,make:i=>birch(9301+i*17,{palette:palettes[i*2],crownBase:.48,radius:1.5,weep:1.2,lean:1.6+.5*i})},
  birchClump:{n:2,make:i=>birch(9401+i*17,{palette:palettes[i+1],crownBase:.45,radius:1.6,weep:1,stems:2+i})},
  birchDead:{n:2,make:i=>birch(9501+i*17,{snag:.55+.2*i,girth:.15,lean:.1})},
  spruce:{n:2,make:i=>swampSpruce(9601+i*17,i)},
  alder:{n:2,make:i=>alder(9701+i*17,i+1)}
};
// Small plants, logs and stones (natural size); yielding ones bend under a car.
const plantKinds={
  bracken:{yielding:true,n:3,make:i=>brackenFern(9801+i)},
  bilberry:{yielding:true,n:2,make:i=>bilberry(9811+i)},
  heather:{yielding:true,n:2,make:i=>heather(9821+i)},
  moorGrass:{yielding:true,n:2,make:i=>moorGrass(9831+i)},
  moss:{yielding:true,n:2,make:i=>mossCushion(9841+i)},
  litter:{yielding:false,n:2,make:i=>birchLitter(9851+i)},
  agaric:{yielding:true,n:2,make:i=>flyAgarics(9861+i)},
  bolete:{yielding:true,n:1,make:i=>boletes(9871+i)},
  stone:{yielding:false,n:3,make:i=>lichenStone(9881+i)},
  sapling:{yielding:true,n:3,make:i=>birchSapling(9891+i,palettes[i])},
  youngSpruce:{yielding:true,n:2,make:i=>youngSpruce(9901+i)},
  fallen:{yielding:false,n:3,make:i=>fallenBirch(9911+i,i===2)},
  stump:{yielding:false,n:2,make:i=>birchStump(9921+i)},
  sedge:{yielding:true,n:3,make:i=>sedgeTussock(9931+i)},
  reeds:{yielding:true,n:2,make:i=>reeds(9941+i)},
  cotton:{yielding:true,n:2,make:i=>cottonGrass(9951+i)},
  sphagnum:{yielding:false,n:3,make:i=>sphagnum(9961+i)},
  cattail:{yielding:true,n:2,make:i=>cattails(9971+i)},
  lilies:{yielding:false,n:2,make:i=>lilyPads(9981+i),mirror:false}
};
// Templates by name, for tests and the bench.
export function birchTemplates(){
  const out={};
  for(const [name,k] of Object.entries({...treeKinds,...plantKinds}))out[name]=Array.from({length:k.n},(_,i)=>k.make(i));
  return out;
}

// Which tree grows where: spruce in clumps on the hill, alder at the water,
// dead birches in the bog, the rest birch of the four shapes.
function treeKindAt(x,y,pick,wet,shore){
  const conifer=.5+.5*Math.sin(x*.043+y*.029+1.1)*Math.cos(y*.051-x*.017);
  if(shore< -1.5&&shore> -9&&pick<.33)return 'alder';
  if(wet>.6&&pick<.12)return 'birchDead';
  if(wet<.3&&x< -300&&pick<.32*smooth((conifer-.45)/.3))return 'spruce';
  if(pick>.93)return 'birchClump';
  if(pick>.88)return 'birchLeaning';
  if(pick>.62)return 'birchSlim';
  return 'birch';
}

// Builds the wood and the bog: trees, understory, mud, the water surface and its
// rain rings. route.ponds tells the renderer where the water lies.
export function* addBirchSwamp(land,route,slopes,obstacle,lanes){
  const forest=land.forest,models=forest.models,rand=random(0xb1c4),edge=route.pavementDistance;
  const index={};
  for(const [name,k] of Object.entries({...treeKinds,...plantKinds})){if(due())yield;index[name]=Array.from({length:k.n},(_,i)=>models.push(k.make(i))-1);}
  const noMirror=new Set(index.lilies);
  const surface=(x,y)=>route.surface(x,y);
  const shadow=rgb('3a2e1e');
  const grade=(x,y)=>{const [gx,gy]=slopes(x,y);return Math.round(clamp(gx,-1.27,1.27)*100)+128+256*(Math.round(clamp(gy,-1.27,1.27)*100)+128)};
  // Trees: darts whose spacing grows with the height of the tree.
  const placed=new Map(),cell=8,trees=[];
  const key=(ix,iy)=>ix+','+iy;
  function crowded(x,y,gap){
    const ix=Math.floor(x/cell),iy=Math.floor(y/cell);
    for(let j=iy-2;j<=iy+2;j++)for(let i=ix-2;i<=ix+2;i++)
      for(const t of placed.get(key(i,j))||[])if(Math.hypot(t.x-x,t.y-y)<Math.max(gap,t.gap)*.5+Math.min(gap,t.gap)*.5)return true;
    return false;
  }
  function mark(x,y,gap){
    const k=key(Math.floor(x/cell),Math.floor(y/cell));
    if(!placed.has(k))placed.set(k,[]);
    placed.get(k).push({x,y,gap});
  }
  const shoreAt=(x,y)=>pondAt(x,y)?.inside??-99;
  for(let i=0;i<30000;i++){
    if(due())yield;
    const x=rand(-510,-118),y=rand(392,722),dice=rand(0,1),age=rand(0,1),pick=rand(0,1),turn=rand(0,TAU),tone=rand(.86,1.1),v=rand(0,1),grow=rand(0,1);
    const cover=birchCover(x,y);
    if(dice>cover*.97)continue;
    const wet=bogness(x,y),shore=shoreAt(x,y);
    // Open water and the sedge meadow around it carry few trees.
    if(shore> -1&&!(shore>.8&&pick>.985))continue;
    if(dice>cover*(1-.72*wet))continue;
    let h=age<.12?19+5*grow:age<.5?12.5+6*grow:age<.8?7.5+5*grow:3.8+3.2*grow;
    h=Math.max(3.8,h*(.62+.38*smooth(cover*1.4))*(1-.35*wet));
    let kind=treeKindAt(x,y,pick,wet,shore);
    if(shore>.8)kind='birchDead';
    if(edge(x,y)<=0)continue;
    const gap=1.15+.19*h;
    if(crowded(x,y,gap))continue;
    if(kind==='birchDead')h=Math.min(h,12)*.9;
    const ids=index[kind],model=ids[Math.floor(v*ids.length)];
    const young=h<5.4&&kind!=='birchDead';
    // A dead birch standing in a pool rises from the water level.
    const z=shore>0?pondAt(x,y).pond.level-.05:surface(x,y);
    const t={model,x,y,z,bankKind:kind,living:kind!=='birchDead',scale:h/10,c:Math.cos(turn),s:Math.sin(turn),tint:tone*(young?-1:1)};
    forest.trees.push(t);trees.push(t);mark(x,y,gap);
    if(!young)obstacle(x,y,(kind==='spruce'?.17:kind==='alder'?.15:.14)*t.scale+.05,z+h,z);
    if(!young&&shore< -1){
      const sx=x+h*.12,sy=y-h*.3,[gx,gy]=slopes(sx,sy);
      land.add(sx,sy,surface(sx,sy)+.026,h*.16,h*.26,.04,shadow,.31,.32,7,gx,gy);
    }
  }
  // Understory.
  const under=forest.understory??(forest.understory=[]);
  function put(name,x,y,scale,z=null){
    if(edge(x,y)<=0)return;
    const ids=index[name],a=rand(0,TAU),tone=rand(.85,1.1),model=ids[Math.floor(rand(0,ids.length))];
    const t={model,x,y,z:z??surface(x,y),bankKind:name,aquatic:name==='lilies'||name==='reeds'||name==='cattail',living:name==='lilies'||name==='sphagnum'||plantKinds[name].yielding,scale,c:Math.cos(a),s:Math.sin(a),tint:tone*(plantKinds[name].yielding?-1:1),grade:z==null?grade(x,y):32896};
    if(noMirror.has(model))t.mirror=false;
    under.push(t);
    if(name==='stone'&&scale>.8)obstacle(x,y,.45*scale,t.z+.7*scale,t.z);
    if(name==='fallen')for(const s of [-1.6,0,1.6])obstacle(x+t.c*s*scale,y+t.s*scale*s,.18,t.z+.4*scale,t.z);
  }
  const pickOf=(list,r)=>{let left=r;for(const [name,w] of list)if((left-=w)<0)return name;return list[0][0]};
  // The dry wood, the wet margin and the bog meadow have their own mixtures.
  const dry=[['bracken',.22],['bilberry',.17],['litter',.14],['moorGrass',.1],['moss',.1],['heather',.06],['sapling',.05],
    ['agaric',.04],['bolete',.02],['stone',.03],['fallen',.025],['stump',.025],['youngSpruce',.02]];
  const damp=[['moorGrass',.2],['sedge',.16],['moss',.16],['bilberry',.1],['sphagnum',.1],['litter',.08],['bracken',.06],
    ['cotton',.05],['sapling',.04],['fallen',.03],['stump',.02]];
  const margin=[['sedge',.28],['sphagnum',.2],['cotton',.14],['reeds',.12],['cattail',.1],['moorGrass',.1],['fallen',.03],['stump',.03]];
  for(const t of trees){
    if(due())yield;
    const n=Math.floor(rand(0,3.5));
    for(let j=0;j<n;j++){if(due())yield;
      const a=rand(0,TAU),r=rand(.8,3)*Math.max(.6,t.scale),x=t.x+Math.cos(a)*r,y=t.y+Math.sin(a)*r;
      if(shoreAt(x,y)> -.8||edge(x,y)<=0)continue;
      put(pickOf(bogness(x,y)>.4?damp:dry,rand(0,1)),x,y,rand(.75,1.3));
    }
  }
  for(let i=0;i<36000;i++){
    if(due())yield;
    const x=rand(-510,-118),y=rand(392,722),dice=rand(0,1),choice=rand(0,1),size=rand(.7,1.35);
    const cover=birchCover(x,y);
    if(dice>cover*.92)continue;
    const shore=shoreAt(x,y),wet=bogness(x,y);
    if(shore> -.6)continue;
    put(pickOf(shore> -6?margin:wet>.35?damp:dry,choice),x,y,size);
  }
  // The pools: water lilies, sunken trunks, reeds and bulrushes in the shallows,
  // and a ring of sedge, cotton grass and peat moss on the shore.
  for(const p of ponds){
    if(due())yield;
    const area=Math.PI*p.rx*p.ry;
    for(let i=0;i<area*.35;i++){if(due())yield;
      const a=rand(0,TAU),r=Math.sqrt(rand(0,1))*Math.max(p.rx,p.ry)*pondReach,x=p.x+Math.cos(a)*r,y=p.y+Math.sin(a)*r;
      const s=pondInside(p,x,y),pick=rand(0,1),size=rand(.75,1.25);
      if(s< -4)continue;
      if(s> -4&&s< -.4)put(pickOf(margin,pick),x,y,size);
      else if(s>=-.4&&s<1.4)put(pick<.5?'reeds':pick<.8?'cattail':'sedge',x,y,size,p.level-.04);
      else if(s>=1.8&&pick<.12)put('lilies',x,y,size,p.level+.005);
      else if(s>=1.4&&pick>.985)put('fallen',x,y,size,p.level-.11);
    }
  }
  // Mud on the shore: dark, wet and trampled, between the water and the peat.
  const mud=rgb('2e261c'),peat=rgb('3e3422');
  for(const p of ponds){
    if(due())yield;
    const R=Math.max(p.rx,p.ry)*pondReach+3;
    for(let i=0;i<R*R*1.2;i++){if(due())yield;
      const x=p.x+rand(-R,R),y=p.y+rand(-R,R),s=pondInside(p,x,y);
      if(s>.6||s< -2.6)continue;
      const [gx,gy]=slopes(x,y),r=rand(.4,.9);
      land.add(x,y,surface(x,y)+.01,r*1.3,r,.03,shade(s> -1.2?mud:peat,rand(.8,1.15)),rand(0,TAU),.8,3,gx,gy);
    }
  }
  // The water: flat discs at the level of each pool (layer 4, over the mud), and
  // small rings that only show while it rains (layer 9, in the volume).
  const waterMaterial=62,rippleMaterial=63;
  ponds.forEach((p,k)=>{
    const R=Math.max(p.rx,p.ry)*pondReach,step=.85;
    for(let y=-R;y<=R;y+=step)for(let x=-R;x<=R;x+=step){
      const wx=p.x+x+rand(-.15,.15),wy=p.y+y+rand(-.15,.15),s=pondInside(p,wx,wy);
      if(s< -.15)continue;
      land.add(wx,wy,p.level,.62,.62,.02,[.04,.05,.045],rand(0,TAU),.97,4,0,0,waterMaterial+k/16);
      if(s>1&&rand(0,1)<.5)land.add(wx,wy,p.level+.012,.1,.1,.004,[.62,.66,.70],0,.6,9,0,0,rippleMaterial+rand(0,.999));
    }
  });
  // The track runs muddy through the low ground: puddles in its ruts.
  for(const lane of lanes.filter(l=>l.lane.name==='Senda del Otoño')){if(due())yield;for(let s=0;s<lane.length;s+=.8){
    if(due())yield;
    const q=lane.at(s);
    if(birchCover(q.x,q.y)<.3||surface(q.x,q.y)>13.5||rand(0,1)>.32)continue;
    const off=(rand(0,1)<.5?-.85:.85)+rand(-.12,.12),x=q.x+q.nx*off,y=q.y+q.ny*off,[gx,gy]=slopes(x,y);
    const r=rand(.25,.6);
    land.add(x,y,surface(x,y)+.02,r*1.8,r,.012,shade(rgb('2a2418'),rand(.8,1.1)),Math.atan2(q.ny,q.nx)+Math.PI/2,.85,5,gx,gy);
  }}
  route.ponds=ponds.map(p=>({...p}));
  (route.waters??=[]).push((x,y)=>{
    const at=pondAt(x,y);
    return at?.inside>0?at.pond.level:null;
  });
  return {trees:trees.length,understory:under.length};
}
