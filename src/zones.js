// The named zones of the world, for the HUD and the maps. One entry per zone:
// name and type as the HUD shows them ("name · type"), the map colour and a
// membership test. The first entry whose test holds names a place, so an
// authored region goes before the open-country biome around it. A new zone is
// one more entry here; the maps and their legend pick it up by themselves.
//
// test(x,y,open): open() returns route.wilds.place(x,y) (computed once, on demand),
// the biome of the open country there, or null near roads and in authored land.
// detail(x,y), optional: replaces the type in the HUD, for example the crop of a field.
import {biomes,biomeIndex} from './biomes.js';
import {inTown,shoreline} from './regions.js';
import {inValley} from './yosemite.js';
import {fieldAt,inFarmland} from './farmland.js';
import {duneField} from './dunes.js';
import {mesaValley} from './mesa-habitat.js';
import {groveDensity} from './mediterranean-grove.js';
import {pinarExtent} from './pinar-slope.js';
import {forestHabitat} from './understory.js';
import {woods} from './world.js';
import {autumnCover,autumnWood} from './indian-summer.js';
import {inShrineWoods} from './shrine.js';
import {cliffZone,inCliffs} from './cliffs.js';
import {inCastleGrounds} from './castle.js';
import {birchCover,birchWood} from './birch-swamp.js';
import {stormZone} from './supercell.js';
import {harbourZone,inHarbour} from './harbour.js';
import {waterZones} from './water-map.js';
import {volcanoZone} from './volcano.js';
import {fissure,riftY} from './rift.js';
import {cortijo,inCortijo} from './buildings/cortijo.js';

const pineHabitat=(x,y)=>forestHabitat(x,y,woods(x,y))>.45;
const olives=(x,y)=>groveDensity(x,y)>.3;
// The coast road runs from the desert road in the south to the forest road in the north.
const coastRoadSpan=y=>y>-780&&y<580;
// Name and type of an open-country biome, as the HUD reads them from biomes.js.
const biome=(key,color,also=()=>false)=>{
  const {name,type}=biomes[biomeIndex[key]];
  return {key,name,type,color,test:(x,y,open)=>also(x,y)||open()?.key===key};
};

export const zones=[
  {key:'town',name:'Puerto Sol',type:'City',color:'#e8ac81',test:inTown},
  {key:'yosemite',name:'Valle del Granito',type:'Glacial valley',color:'#bac7d0',test:inValley},
  {key:'shrine',name:'Santuario de los Cerezos',type:'Shrine',color:'#c8324a',test:inShrineWoods},
  {key:'castle',name:'Castillo del Espliego',type:'Castle',color:'#8c7b9e',test:inCastleGrounds},
  // The bare upper cone of the Volcán Tizón (volcano.js); its forested foot is open country.
  volcanoZone,
  {key:'rift',name:fissure.name,type:'Basalt rift',color:'#bf6938',
    test:(x,y)=>x>fissure.from[0]-100&&x<fissure.to[0]+100&&
      Math.hypot(Math.max(0,fissure.from[0]-x,x-fissure.to[0])*1.2,y-riftY(x))<120},
  {key:'maples',...autumnWood,color:'#d9472b',test:(x,y)=>autumnCover(x,y)>.15},
  {...cliffZone,test:inCliffs},
  {key:'birchBog',...birchWood,color:'#d6b84a',test:(x,y)=>birchCover(x,y)>.3},
  {...harbourZone,test:inHarbour},
  // The inland waters: the lake, the Ría, the mountain lake, the river and the stream (water-map.js).
  ...waterZones,
  {key:'coast',name:'Costa Clara',type:'Coast',color:'#7fd0d0',test:(x,y)=>shoreline(y)-x<118&&coastRoadSpan(y)},
  {key:'wildCoast',name:'Costa Brava',type:'Coast',color:'#5fa6b4',test:(x,y)=>shoreline(y)-x<118},
  // The farmstead in the heath with its walled fields and grove (buildings/cortijo.js).
  {key:'cortijo',name:cortijo.name,type:cortijo.type,color:cortijo.color,detail:(x,y)=>fieldAt(x,y)?.label,test:inCortijo},
  // The fields, and the open farm land around the farm road.
  {key:'farmland',name:'Vega Dorada',type:'Farmland',color:'#e3cf63',detail:(x,y)=>fieldAt(x,y)?.label,
    test:(x,y)=>inFarmland(x,y)||x>135&&x<299&&Math.abs(y)<290&&!olives(x,y)&&!pineHabitat(x,y)&&duneField(x,y)<.5&&mesaValley(x,y)<.5},
  {key:'olives',name:'Olivar Viejo',type:'Olive grove',color:'#a9ad5e',test:olives},
  {key:'pinar',name:'Pinar Alto',type:'Forest',color:'#93c07c',test:(x,y)=>x>-380&&pineHabitat(x,y)||pinarExtent(x,y)>.3},
  {key:'dunes',name:'Mar de Dunas',type:'Dunes',color:'#efd9a4',test:(x,y)=>duneField(x,y)>.5},
  {key:'mesas',name:'Valle de las Mesas',type:'Mesa basin',color:'#c88f6c',test:(x,y)=>mesaValley(x,y)>.5},
  {key:'arch',name:'Arco Rojo',type:'Desert',color:'#e27a52',test:(x,y)=>((x-330)/270)**2+((y+735)/150)**2<1},
  // The savanna under the supercell, round the tornado's foot.
  stormZone,
  // Away from the authored regions: the biomes of the climate map.
  biome('pines','#4f8f57',pineHabitat),
  biome('badlands','#a59a8a'),
  biome('savanna','#c79a45'),
  biome('lavender','#a88fd6'),
  biome('blossom','#f2a9c8'),
  biome('autumn','#e0912f'),
  biome('snow','#eef3f6'),
  // The red desert: the open country's desert biome and the land along the roads.
  {...biome('desert','#b8553a'),test:(x,y,open)=>{const p=open();return !p||p.key==='desert'}},
];

// The zone at a place. wilds: route.wilds, or nothing before the open country exists.
// areas: only zones wide enough for the raster of the maps (a river is a line there).
export function zoneAt(x,y,wilds,areas=false){
  let place;
  const open=()=>place===undefined?(place=wilds?.place(x,y)??null):place;
  for(const zone of zones)if(!(areas&&zone.line)&&zone.test(x,y,open))return zone;
  return zones.at(-1);
}
// What the HUD shows for a place.
export function zoneText(x,y,wilds){
  const zone=zoneAt(x,y,wilds);
  return zone.name+' · '+(zone.detail?.(x,y)??zone.type);
}

// ---- The zone map: a coarse raster, its outlines and room for labels ----

const SEA=255;
// A raster of zone indices over a rectangle, north row first. Cells are filled
// a few rows at a time by fill(), so the work can run in idle time.
export function zoneRaster({x0,y0,x1,y1,cell=16},wilds){
  const nx=Math.ceil((x1-x0)/cell),ny=Math.ceil((y1-y0)/cell),ids=new Uint8Array(nx*ny);
  const index=new Map(zones.map((z,i)=>[z,i]));
  let row=0;
  const centre=(i,j)=>[x0+(i+.5)*cell,y1-(j+.5)*cell];
  function fill(rows=ny){
    for(const end=Math.min(ny,row+rows);row<end;row++)for(let i=0;i<nx;i++){
      const [x,y]=centre(i,row);
      ids[row*nx+i]=shoreline(y)-x<0?SEA:index.get(zoneAt(x,y,wilds,true));
    }
    return row>=ny;
  }
  return {x0,y1,cell,nx,ny,ids,fill,centre,get done(){return row>=ny}};
}

// Each land cell takes the zone most of its neighbours have, which removes
// single-cell specks; the sea takes the zone of the nearest coast, so a zone
// reaches under the sea's edge and the map shows no seam there.
function settle(raster){
  const {nx,ny}=raster;
  let ids=raster.ids.slice();
  const counts=new Uint16Array(zones.length);
  const next=ids.slice();
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const k=j*nx+i;
    if(ids[k]===SEA)continue;
    counts.fill(0);
    let best=ids[k];
    for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){
      const a=i+di,b=j+dj;
      if(a<0||b<0||a>=nx||b>=ny)continue;
      const z=ids[b*nx+a];
      if(z!==SEA&&++counts[z]>counts[best])best=z;
    }
    if(counts[best]>=5)next[k]=best;
  }
  ids=next;
  for(let pass=0;pass<3;pass++){
    const grown=ids.slice();
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const k=j*nx+i;
      if(ids[k]!==SEA)continue;
      for(const [a,b] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]])
        if(a>=0&&b>=0&&a<nx&&b<ny&&ids[b*nx+a]!==SEA){grown[k]=ids[b*nx+a];break}
    }
    ids=grown;
  }
  return ids;
}

// Outlines of one zone: iso-line 0.5 of its softened cell mask (marching
// squares). Rings run with the zone on their left; holes run the other way.
function outline(ids,nx,ny,zone){
  // Padded by two cells so every ring closes inside the grid.
  const w=nx+4,h=ny+4,mask=new Float32Array(w*h),tmp=new Float32Array(w*h);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)if(ids[j*nx+i]===zone)mask[(j+2)*w+i+2]=1;
  // Two 3×3 box passes: a soft edge that rounds the staircase of the cells.
  for(let pass=0;pass<2;pass++){
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      let s=0;for(let d=-1;d<=1;d++){const a=i+d;if(a>=0&&a<w)s+=mask[j*w+a]}
      tmp[j*w+i]=s/3;
    }
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      let s=0;for(let d=-1;d<=1;d++){const b=j+d;if(b>=0&&b<h)s+=tmp[b*w+i]}
      mask[j*w+i]=s/3;
    }
  }
  // Edge keys: 2k for the edge from corner k to its east neighbour, 2k+1 to its south neighbour.
  const point=new Map(),next=new Map();
  const cross=(k,dir)=>{
    const key=2*k+dir;
    if(!point.has(key)){
      const a=mask[k],b=mask[dir?k+w:k+1],t=(.5-a)/(b-a),i=k%w,j=(k-i)/w;
      point.set(key,dir?[i,j+t]:[i+t,j]);
    }
    return key;
  };
  const link=(from,to)=>next.set(from,to);
  for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++){
    // Corners: a top-left, b top-right, c bottom-right, d bottom-left (rows run south).
    const ka=j*w+i,kb=ka+1,kd=ka+w;
    const a=mask[ka]>=.5,b=mask[kb]>=.5,c=mask[kd+1]>=.5,d=mask[kd]>=.5;
    const code=(a?1:0)|(b?2:0)|(c?4:0)|(d?8:0);
    if(code===0||code===15)continue;
    const T=()=>cross(ka,0),R=()=>cross(kb,1),B=()=>cross(kd,0),L=()=>cross(ka,1);
    switch(code){
      case 1:link(L(),T());break;      case 14:link(T(),L());break;
      case 2:link(T(),R());break;      case 13:link(R(),T());break;
      case 4:link(R(),B());break;      case 11:link(B(),R());break;
      case 8:link(B(),L());break;      case 7:link(L(),B());break;
      case 3:link(L(),R());break;      case 12:link(R(),L());break;
      case 6:link(T(),B());break;      case 9:link(B(),T());break;
      case 5:case 10:{
        const centre=(mask[ka]+mask[kb]+mask[kd]+mask[kd+1])/4>=.5;
        if(code===5){if(centre){link(L(),B());link(R(),T())}else{link(L(),T());link(R(),B())}}
        else{if(centre){link(T(),L());link(B(),R())}else{link(T(),R());link(B(),L())}}
      }
    }
  }
  const rings=[];
  for(const start of next.keys()){
    if(!next.has(start))continue;
    const ring=[];
    let key=start;
    while(next.has(key)){
      const [u,v]=point.get(key);ring.push([u-2,v-2]);
      const to=next.get(key);next.delete(key);key=to;
    }
    if(ring.length>2)rings.push(ring);
  }
  return rings;
}
// One round of corner cutting, for outlines that read as drawn rather than computed.
function chaikin(ring){
  const out=[];
  for(let i=0;i<ring.length;i++){
    const [x0,y0]=ring[i],[x1,y1]=ring[(i+1)%ring.length];
    out.push([.75*x0+.25*x1,.75*y0+.25*y1],[.25*x0+.75*x1,.25*y0+.75*y1]);
  }
  return out;
}

// Connected areas of one zone with the place deepest inside each, for labels.
function areas(ids,nx,ny){
  const seen=new Int32Array(nx*ny).fill(-1),found=[];
  const depth=new Float32Array(nx*ny);
  // Chamfer distance to the nearest cell of another zone, in cells.
  for(let k=0;k<nx*ny;k++)depth[k]=1e6;
  // The border of the raster counts as an edge, so labels keep inside the map.
  const edge=(i,j,z)=>i<0||j<0||i>=nx||j>=ny||ids[j*nx+i]!==z;
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const z=ids[j*nx+i];
    if(edge(i-1,j,z)||edge(i+1,j,z)||edge(i,j-1,z)||edge(i,j+1,z))depth[j*nx+i]=1;
  }
  const relax=(k,o,cost)=>{if(depth[o]+cost<depth[k])depth[k]=depth[o]+cost};
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const k=j*nx+i;
    if(i>0)relax(k,k-1,1);if(j>0)relax(k,k-nx,1);
    if(i>0&&j>0)relax(k,k-nx-1,1.414);if(i<nx-1&&j>0)relax(k,k-nx+1,1.414);
  }
  for(let j=ny-1;j>=0;j--)for(let i=nx-1;i>=0;i--){
    const k=j*nx+i;
    if(i<nx-1)relax(k,k+1,1);if(j<ny-1)relax(k,k+nx,1);
    if(i<nx-1&&j<ny-1)relax(k,k+nx+1,1.414);if(i>0&&j<ny-1)relax(k,k+nx-1,1.414);
  }
  for(let s=0;s<nx*ny;s++){
    if(seen[s]>=0||ids[s]===SEA)continue;
    const z=ids[s],stack=[s],id=found.length;
    let cells=0,best=s,i0=nx,i1=0,j0=ny,j1=0;
    seen[s]=id;
    while(stack.length){
      const k=stack.pop(),i=k%nx,j=(k-i)/nx;
      cells++;if(depth[k]>depth[best])best=k;
      i0=Math.min(i0,i);i1=Math.max(i1,i);j0=Math.min(j0,j);j1=Math.max(j1,j);
      for(const [a,b] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]]){
        if(a<0||b<0||a>=nx||b>=ny)continue;
        const o=b*nx+a;
        if(seen[o]<0&&ids[o]===z){seen[o]=id;stack.push(o)}
      }
    }
    const bi=best%nx;
    found.push({zone:z,cells,i:bi+.5,j:(best-bi)/nx+.5,depth:depth[best],box:[i0,j0,i1+1,j1+1]});
  }
  return found;
}

// Everything a map needs from a finished raster, in world coordinates:
// shapes [{zone,rings}] and areas [{zone,cells,area,x,y,depth,box}], biggest first.
// A generator that pauses after each zone, so a page can spread it over idle time.
export function* zoneShapeSteps(raster){
  const {nx,ny,cell,x0,y1}=raster,ids=settle(raster);
  const world=([u,v])=>[x0+(u+.5)*cell,y1-(v+.5)*cell];
  const present=[...new Set(ids)].filter(z=>z!==SEA).sort((a,b)=>a-b),shapes=[];
  for(const z of present){
    yield;
    // A zone cut by the edge of the raster can leave no closed outline.
    const rings=outline(ids,nx,ny,z).map(r=>chaikin(r).map(world));
    if(rings.length)shapes.push({zone:zones[z],rings});
  }
  yield;
  // Areas are counted on land only.
  const land=ids.map((z,k)=>raster.ids[k]===SEA?SEA:z);
  const found=areas(land,nx,ny).map(a=>{
    const [x,y]=world([a.i-.5,a.j-.5]),[bx0,by1]=world([a.box[0]-.5,a.box[1]-.5]),[bx1,by0]=world([a.box[2]-.5,a.box[3]-.5]);
    return {zone:zones[a.zone],cells:a.cells,area:a.cells*cell*cell,x,y,depth:a.depth*cell,box:[bx0,by0,bx1,by1]};
  }).sort((a,b)=>b.area-a.area);
  return {shapes,areas:found};
}
export function zoneShapes(raster){
  const steps=zoneShapeSteps(raster);
  for(;;){const r=steps.next();if(r.done)return r.value}
}
