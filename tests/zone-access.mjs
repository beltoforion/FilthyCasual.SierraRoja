// Every zone can be reached: each connected area of a zone of 0.03 km² or more
// inside the world map has a road or a track within 20 m of it.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape} from '../src/world.js';
import {zones,zoneRaster} from '../src/zones.js';
import {trackPoints,branchPoints} from '../src/indian-summer.js';
import {laneKinds} from '../src/side-roads.js';
import {atlasFrame} from '../src/atlas.js';
import {decks} from '../src/bridges.js';

const route=makeCourse();makeLandscape(route);
// The rectangle of the world map, as setupAtlas() frames it (atlas.js).
const {scale,cx:mx,cy:my}=atlasFrame(route);
const cell=16,raster=zoneRaster({x0:mx-95/scale,x1:mx+95/scale,y0:my-52/scale,y1:my+52/scale,cell},route.wilds);
raster.fill();
const {nx,ny,ids}=raster,reach=20;
// Cells whose centre lies within reach of a road or a track. The forest tracks of
// the Indian Summer wood are drawn by indian-summer.js and count as well.
const near=new Uint8Array(nx*ny);
// A car drives on the bridges and the landings of the waters as well (bridges.js).
const lines=[...route.roads.map(r=>r.points),trackPoints,branchPoints,...decks.map(d=>[d.a,d.b])];
for(const pts of lines)for(let i=0;i+1<pts.length;i++){
  const [ax,ay]=pts[i],[bx,by]=pts[i+1],n=Math.ceil(Math.hypot(bx-ax,by-ay)/4);
  for(let k=0;k<=n;k++){
    const x=ax+(bx-ax)*k/n,y=ay+(by-ay)*k/n,ci=Math.floor((x-raster.x0)/cell),cj=Math.floor((raster.y1-y)/cell);
    for(let dj=-2;dj<=2;dj++)for(let di=-2;di<=2;di++){
      const a=ci+di,b=cj+dj;
      if(a<0||b<0||a>=nx||b>=ny)continue;
      const [cx,cy]=raster.centre(a,b);
      if(Math.hypot(cx-x,cy-y)<=reach)near[b*nx+a]=1;
    }
  }
}
const seen=new Uint8Array(nx*ny),cut=[];
let areas=0;
for(let s=0;s<nx*ny;s++){
  if(seen[s]||ids[s]===255)continue;
  const zone=ids[s],stack=[s];seen[s]=1;
  let count=0,touched=false,sx=0,sy=0;
  while(stack.length){
    const k=stack.pop(),i=k%nx,j=(k-i)/nx,[x,y]=raster.centre(i,j);
    count++;sx+=x;sy+=y;touched||=near[k]===1;
    for(const [a,b] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]]){
      if(a<0||b<0||a>=nx||b>=ny)continue;
      const q=b*nx+a;
      if(!seen[q]&&ids[q]===zone){seen[q]=1;stack.push(q)}
    }
  }
  const km2=count*cell*cell/1e6;
  if(km2<.03)continue;
  // The bare cone of the Volcán Tizón (volcano.js) has no road on purpose (the lava would bury it): it is climbed across country.
  if(zones[zone].key==='volcano')continue;
  areas++;
  if(!touched)cut.push(`${zones[zone].name} ${km2.toFixed(2)} km² um ${Math.round(sx/count)}, ${Math.round(sy/count)}`);
}
assert.deepEqual(cut,[],'Zonenflächen ohne Straße oder Weg');
// The side roads are of the three kinds and join the network.
const lanes=route.roads.filter(r=>r.lane);
assert.ok(lanes.length>=8&&lanes.every(l=>laneKinds[l.lane.kind]));
const km=kind=>(lanes.filter(l=>l.lane.kind===kind).reduce((a,l)=>a+l.length,0)/1000).toFixed(1);
console.log(`zone-access ok: ${areas} Zonenflächen ab 0.03 km² erreichbar; Nebenstraßen ${km('paved')} km, Schotterwege ${km('gravel')} km, Feld- und Waldwege ${km('track')} km`);
