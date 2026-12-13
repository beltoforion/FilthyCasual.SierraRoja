// The birch bog around Senda del Otoño: a dense birch wood, pools that keep off
// the track and lie in hollows of their own, and a mirror that stays bounded.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,elevation} from '../src/world.js';
import {edgeDistance,laneEdges} from '../src/side-roads.js';
import {makeLocations} from '../src/locations.js';
import {zoneAt} from '../src/zones.js';
import {birchCover,birchTemplates,birchView,birchWood,pondInside,pondReach,ponds} from '../src/birch-swamp.js';
import {makePondMirror,pondLimit} from '../src/pond-water.js';

// Templates: trees modelled 10 m tall with a small far silhouette, plants at natural size.
const tallKinds=new Set(['birch','birchSlim','birchLeaning','birchClump','birchDead','spruce','alder']);
for(const [name,list] of Object.entries(birchTemplates()))for(const m of list){
  const tall=tallKinds.has(name),c=m.cloud;
  assert.ok(m.coarse>=1&&m.coarse<=(tall?70:20),`${name}: ${m.coarse} Splats in der Ferne`);
  // The spruces (conifers.js) carry twigs with needle shoots as near detail; a young one is a whole small tree.
  assert.ok(c.count>m.coarse&&c.count<=(name==='spruce'?6400:tall?6000:name==='youngSpruce'?1000:400),`${name}: ${c.count} Splats`);
  let top=0;
  for(let n=0;n<c.count*15;n++)assert.ok(Number.isFinite(c.data[n]),`${name}: ungültiger Wert`);
  for(let n=0;n<c.count;n++)top=Math.max(top,c.data[n*15+2]);
  if(tall&&name!=='birchDead')assert.ok(top>8.5&&top<11.5,`${name}: ${top.toFixed(1)} m hoch`);
  // Mushrooms keep their natural size.
  if(name==='agaric'||name==='bolete')assert.ok(top<.3,`${name}: ${top.toFixed(2)} m hoch`);
}

const route=makeCourse(),land=makeLandscape(route),forest=land.forest;
const lanes=route.roads.filter(r=>r.lane),edge=laneEdges(lanes),senda=lanes.find(l=>l.lane.name==='Senda del Otoño');
assert.ok(senda,'Senda del Otoño');
const fromTrack=edgeDistance(lanes,lane=>lane.lane.half,60);
// The wood stands where the user stood, under its own name.
assert.ok(birchCover(-360.8,467.1)>.9);
assert.equal(zoneAt(-360.8,467.1,route.wilds).name,birchWood.name);
assert.ok(makeLocations(route).photoLocations.has('#turbera'));
assert.ok(edge(birchView.x,birchView.y)<1,'der Zielort liegt auf dem Weg');

// Dense birches of every age.
const inside=t=>birchCover(t.x,t.y)>.5;
const trees=forest.trees.filter(inside),plants=forest.understory.filter(inside);
let area=0;
for(let x=-510;x<-118;x+=4)for(let y=392;y<722;y+=4)if(birchCover(x,y)>.5)area+=16;
assert.ok(trees.length/area*1e4>250,`${(trees.length/area*1e4).toFixed(0)} Bäume je Hektar`);
const heights=trees.map(t=>10*t.scale);
for(const [lo,hi] of [[3,6],[6,12],[12,18],[18,26]])
  assert.ok(heights.filter(h=>h>=lo&&h<hi).length>=40,`zu wenige Bäume zwischen ${lo} und ${hi} m`);
assert.ok(plants.length>=4*trees.length,`${plants.length} Pflanzen im Unterholz`);
assert.ok(plants.filter(t=>t.tint<0).length>plants.length*.5,'kleine Pflanzen lassen sich umfahren');

// The track stays open: no trunk, stone or log on it.
for(const list of route.obstacles.values())for(const o of list)
  if(birchCover(o.x,o.y)>.1)assert.ok(edge(o.x,o.y)>o.r,`Hindernis bei ${o.x.toFixed(1)}/${o.y.toFixed(1)} auf dem Weg`);
for(const t of trees)if(t.tint>0)assert.ok(route.pavementDistance(t.x,t.y)>0,`Stamm bei ${t.x.toFixed(1)}/${t.y.toFixed(1)} am Weg`);

// The pools keep off the track and lie in hollows: the bottom under the water,
// the shore above it; they are shallow enough to wade through.
assert.equal(route.ponds.length,ponds.length);
for(const p of route.ponds){
  for(let i=0;i<96;i++){
    const a=i*Math.PI*2/96,R=Math.max(p.rx,p.ry)*pondReach;
    for(let r=0;r<=R;r+=.5){
      const x=p.x+Math.cos(a)*r,y=p.y+Math.sin(a)*r,s=pondInside(p,x,y);
      if(s>-.01)assert.ok(fromTrack(x,y)>20,`Teich bei ${p.x}/${p.y} reicht an den Weg`);
      if(s>.5){
        const depth=p.level-elevation(x,y);
        assert.ok(depth>0&&depth<1.2,`Teich bei ${p.x}/${p.y}: Wassertiefe ${depth.toFixed(2)} m bei ${x.toFixed(1)}/${y.toFixed(1)}`);
      }
    }
  }
  // The rim (outside every other pool) stands above the water.
  for(let i=0;i<64;i++){
    const a=i*Math.PI*2/64;
    let r=0;
    while(pondInside(p,p.x+Math.cos(a)*r,p.y+Math.sin(a)*r)>-.6)r+=.1;
    const x=p.x+Math.cos(a)*r,y=p.y+Math.sin(a)*r;
    if(route.ponds.some(q=>q!==p&&pondInside(q,x,y)>-3))continue;
    assert.ok(elevation(x,y)>p.level-.02,`Ufer bei ${x.toFixed(1)}/${y.toFixed(1)} unter dem Wasserspiegel`);
  }
}
// Away from the track's lower ground the pools are far from the ends of the wood.
for(const p of route.ponds)assert.ok(birchCover(p.x,p.y)>.5);

// The mirror: a bounded set of copies, all near a pool, made once.
assert.ok(route.ponds.length<=pondLimit);
const extent=new Map();
const extentOf=model=>{
  if(!extent.has(model)){
    const c=forest.models[model].cloud;let top=0,far=0;
    for(let n=0;n<c.count;n++){const d=c.data.subarray(n*15,n*15+3);top=Math.max(top,d[2]);far=Math.max(far,Math.hypot(d[0],d[1],d[2]))}
    extent.set(model,{centre:top/2,fromCentre:top/2+1,fromOrigin:far});
  }
  return extent.get(model);
};
const mirror=makePondMirror(route.ponds,{instances:[{list:forest.trees,kind:3},{list:forest.understory,kind:8}],
  modelCount:forest.models.length,extentOf,spanOf:()=>({first:0,coarse:1,medium:1,fine:1})});
assert.ok(mirror.copies>200&&mirror.copies<12000,`${mirror.copies} gespiegelte Kopien`);
assert.ok(mirror.rows<=12,`${mirror.rows} Zeilen für die Spiegelung`);
console.log(`birch-swamp ok: ${trees.length} Bäume, ${plants.length} Pflanzen auf ${(area/1e4).toFixed(1)} ha, ${route.ponds.length} Teiche, ${mirror.copies} Spiegelkopien`);
