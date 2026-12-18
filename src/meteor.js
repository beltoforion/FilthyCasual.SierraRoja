// Meteor impacts. A meteor falls ahead of the car and leaves a crater: the ground
// sinks into a bowl with a raised rim and a blanket of light ejecta, plants and
// trees are blown flat and burnt, houses collapse into rubble heaps.
//
// Nothing is added to the world. Every impact is stamped into one world-wide
// impact map (3 m cells over the whole map, one texel of the splat store per
// cell), and every splat reads its cell with a single texel fetch in the shader
// and moves, turns and tints itself. The memory is fixed by the size of the map,
// not by the number of craters; any number of impacts adds up in it. The physics
// reads the same map on the CPU, so the car drives into the bowl it sees.
// Fireball, smoke and the dust of the blast are particles of the wheel-dust pool.
import {makeRebuilding} from './rebuilding.js';
import {shoreline} from './regions.js';
import {healTimes,healKeep} from './heal.js';
import {towards,writeSplat} from './engine/splat-format.js';
import {M} from './materials.js';

export const impactCell=3,recentLimit=4,felledLimit=2;
// Seconds the meteor falls, and the radius of a crater [m].
export const fallTime=1.3,craterRadius=12;
const smoothstep=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};

// The crater at u = distance / radius: height in radii (bowl, rim, ejecta), the
// strength of the blast (1 throws everything down, .5 still fells trees and
// houses), how burnt the ground is and how much light ejecta lies on it.
export function craterShape(u){
  const D=.2,H=.075;
  const height=u<1?-D+(D+H)*u*u:H/(u*u*u)*(1-smoothstep(1.7,2.7,u));
  return {height,blast:1-smoothstep(1.7,2.9,u),scorch:1-smoothstep(.45,1.05,u),ejecta:u<.9?0:1-smoothstep(1,2.7,u)};
}
export const craterReach=2.9;
// The crater of radius r centred at (cx,cy), seen from (x,y): a slightly
// irregular outline, and rays in the ejecta blanket (as impactShape in the shader).
const fract=v=>v-Math.floor(v);
export function craterAt(x,y,cx,cy,r){
  const seed=fract(cx*.0131+cy*.0173),p1=seed*6.2832,p2=fract(seed*7)*6.2832;
  const angle=Math.atan2(y-cy,x-cx);
  const u=Math.hypot(x-cx,y-cy)/(r*(1+.05*Math.sin(5*angle+p1)+.025*Math.sin(11*angle+p2)));
  const s=craterShape(u);
  s.ejecta*=.45+.55*(.5+.5*Math.sin(13*angle+p2)*Math.sin(7*angle+p1));
  return Object.assign(s,{u,angle});
}
// Offsets to the crater centre are stored in steps of this many metres (±47 m),
// an eighth of a cell; every crater centre lies on this grid, so a crater in
// the map is exactly the one that was worked out during its shock.
const centreStep=.375;
// Seconds after its impact when a crater is written into the map. Until then
// its shock is worked out on top of the map, in the shader and for the physics.
export const settleAge=2.6;
// Bits of the flags byte of a cell: the older of its two craters is the second;
// a building stands on it; it has collapsed; it falls to the impact in slot n
// (PENDING<<n) whose shock is still running; the tornado has passed it (STORM):
// its second crater slot then holds the storm's damage (storm-track.js).
const OLDER=1,COLLAPSED=2,STRUCTURE=4,PENDING=8,STORM=128;
// The storm's damage is stored in square blocks of this many cells a side.
export const stormBlock=64;
// The wind (0..255) at a building's centre that brings it down, and at a tree that fells it.
export const stormFells=190,stormFellsTree=170;

// The impact map. The world rectangle comes from the road network with a margin.
// One texel of the splat store per 3 m cell, four floats of three exact bytes:
//   the height change in 5 cm steps and the slope, summed over all craters;
//   the two craters the cell lies nearest to, in radii (centre and radius), from
//     which blast, scorch and ejecta are worked out exactly at each splat;
//   flags, and either floors of blast and scorch left by any further crater
//   (worked out for the corner of the cell nearest to it, so they never fall
//   short) or, under a building, the height of the ground for its rubble.
// Blast and scorch keep the strongest crater. Storm tracks gradually fade
// and damaged structures are rebuilt in place where the terrain permits.
// A building (route.rainShelters: everything with a roof) collapses as a whole
// when the blast at its centre reaches one half, or stays standing as it is.
//
// The tornado (storm-track.js) writes into the same map: for every cell it has
// passed, the strongest wind so far, the direction it blew then and how bare it
// scoured the ground, in the place of the cell's second crater (a second crater
// there leaves its floors, as any further one does). A building whose centre
// takes the full wind collapses as a whole, as from a crater. The storm's
// changes are uploaded as runs of texels, never as the whole map.
//
// "Reset Environment" (heal.js) heals the map with a wave. While it runs the map
// keeps the damage from before, and every splat lets it fade as the front passes
// its place; nothing is rewritten for that. A cell written during the wave is new
// damage: it is emptied of the old first and marked (renewed), and it goes to the
// GPU with its four floats negated, by which the shader knows to leave it as it
// is. The physics scales the old damage the same way. When the wave is over, all
// cells that are not marked are emptied, and the marks are dropped.
// The rectangle of the world the map covers: the road network with a margin.
export function mapBox(route,{cell=impactCell,margin=260}={}){
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const road of route.roads){
    const pad=Math.min(margin,road.lane?.damageMargin??margin);
    for(const [x,y] of road.points){
      x0=Math.min(x0,x-pad);x1=Math.max(x1,x+pad);
      y0=Math.min(y0,y-pad);y1=Math.max(y1,y+pad);
    }
  }
  x0=Math.floor(x0/cell)*cell;y0=Math.floor(y0/cell)*cell;
  const nx=Math.ceil((x1-x0)/cell),ny=Math.ceil((y1-y0)/cell);
  return {x0,y0,nx,ny,x1:x0+nx*cell,y1:y0+ny*cell};
}
export function makeImpactMap(route,{cell=impactCell,margin=260}={}){
  const {x0,y0,nx,ny}=mapBox(route,{cell,margin});
  const cells=nx*ny,rowTexels=2048,rows=Math.ceil(cells/rowTexels);
  const h=new Int16Array(cells),floorBlast=new Uint8Array(cells),floorScorch=new Uint8Array(cells),flags=new Uint8Array(cells);
  // The storm: the strongest wind, its direction (256 steps from +X) and how bare the ground is.
  const gust=new Uint8Array(cells),gustDir=new Uint8Array(cells),bare=new Uint8Array(cells);
  const ground=new Map(),work=new Map();
  const rebuilding=makeRebuilding(route,paintSite);
  // One clock per storm block, not one per tree or 3 m cell.
  const windAge=new Map();
  let windSweep=null;
  // The healing wave while it runs, and the cells written since it began.
  const renewed=new Uint8Array(cells);
  let wave=null;
  const texels=new Float32Array(rows*rowTexels*4);
  // spans: per map row, the run of cells the storm changed since the last upload;
  // blocks: the storm's blocks changed since they were last stored.
  const dirty=new Set(),impacts=[],fresh=[],pending=[],incoming=[],spans=new Map(),blocks=new Set();
  const map={x0,y0,nx,ny,cell,rows,texels,impacts,pending,dirty,spans,time:0,bytes:texels.byteLength,stormCells:0,stormVersion:0,fallen:0};
  const index=(i,j)=>j*nx+i,corner=cell*Math.SQRT1_2;
  const touch=c=>dirty.add(Math.floor(c/rowTexels));
  // A cell the storm changed: its run for the upload, its block for storing, and now and
  // then a new version, which has the sun's still light maps drawn again.
  let stormChanged=0;
  function mark(c,damage=false){
    const i=c%nx,j=(c-i)/nx,run=spans.get(j);
    if(run){run[0]=Math.min(run[0],i);run[1]=Math.max(run[1],i)}else spans.set(j,[i,i]);
    const key=Math.floor(i/stormBlock)+','+Math.floor(j/stormBlock);
    blocks.add(key);
    if(damage)windAge.set(key,rebuilding.time);
    if(++stormChanged>=20000){stormChanged=0;map.stormVersion++}
  }
  function packHeight(i,j){
    const c=index(i,j),hl=h[Math.max(0,i-1)+j*nx],hr=h[Math.min(nx-1,i+1)+j*nx];
    const hd=h[i+Math.max(0,j-1)*nx],hu=h[i+Math.min(ny-1,j+1)*nx];
    const q=v=>Math.max(-127,Math.min(127,Math.round(v)));
    // Slope in 1/64 from the neighbours, metres per metre.
    const gx=q((hr-hl)*.05/(2*cell)*64),gy=q((hu-hd)*.05/(2*cell)*64),hq=q(h[c]);
    texels[4*c]=hq||gx||gy?(hq+128)+256*(gx+128)+65536*(gy+128):0;
    touch(c);
  }
  function packFlags(c,rows=true,damage=false){
    // Normal floors use the bottom 13 bits. During clearance the next
    // two bits count passes. Bit 15 switches from floor to building height.
    let low=floorBlast[c]+256*floorScorch[c];
    if(flags[c]&STRUCTURE){
      const code=work.get(c)??0;
      low=code>=32768?code:code+Math.max(0,Math.min(8191,Math.round((ground.get(c)+200)*10)));
    }
    texels[4*c+3]=low+65536*flags[c];
    if(rows)touch(c);else mark(c,damage);
  }
  // New damage reaches a cell that still holds damage from before the healing wave:
  // the old goes at once (in that cell) and the cell counts as new from now on.
  // A ruin that is struck again (struck) before the front has reached it stays down;
  // otherwise a building whose ruin loses a cell stands again as a whole.
  const PENDINGS=15*PENDING;
  function renew(c,struck=false){
    if(!wave||renewed[c])return;
    renewed[c]=1;
    const had=flags[c],i=c%nx,j=(c-i)/nx;
    const keep=struck&&had&COLLAPSED&&wave.age(x0+(i+.5)*cell,y0+(j+.5)*cell)<0?COLLAPSED:0;
    if(had&STORM){gust[c]=gustDir[c]=bare[c]=0;map.stormCells--}
    floorBlast[c]=floorScorch[c]=0;texels[4*c+1]=texels[4*c+2]=0;
    flags[c]=had&(STRUCTURE|PENDINGS|keep);
    if(h[c]){
      h[c]=0;
      for(const [a,b] of [[i,j],[i-1,j],[i+1,j],[i,j-1],[i,j+1]])if(a>=0&&b>=0&&a<nx&&b<ny)packHeight(a,b);
    }
    packFlags(c);
    if(had&COLLAPSED&&!keep)for(const box of shelters??[]){
      let inside=false;
      footprint(box,k=>{if(k===c)inside=true});
      if(inside)for(const other of shelters)if(other===box||box[5]!==undefined&&other[5]===box[5])
        footprint(other,k=>{if(!renewed[k]&&flags[k]&COLLAPSED){flags[k]&=~COLLAPSED;packFlags(k)}});
    }
  }
  // What is left of the damage from before the wave in cell c, seen from (x,y), if it heals in `seconds`.
  const left=(c,x,y,seconds)=>!wave||renewed[c]?1:healKeep(wave.age(x,y),seconds);
  // The wave starts. Impacts that have struck are old damage, their shock over or
  // not; meteors still falling are new and are stored again (the store is emptied).
  function beginHeal(w){
    endHeal();
    settle(map.time,0);
    for(const impact of impacts)impact.old=impact.settled;
    fresh.length=0;blocks.clear();
    for(const impact of recent())fresh.push(impact);
    for(const c of work.keys()){work.delete(c);packFlags(c)}
    rebuilding.clear();windAge.clear();windSweep=null;
    wave=w;
  }
  // The wave is over: what is left of the old damage is dropped from the map, and
  // the marks of the new go (their cells are uploaded again as they are).
  function endHeal(){
    if(!wave)return;
    wave=null;
    for(let c=0;c<cells;c++){
      if(renewed[c]){renewed[c]=0;touch(c);continue}
      if(!h[c]&&!texels[4*c+1]&&!texels[4*c+2]&&!floorBlast[c]&&!floorScorch[c]&&!(flags[c]&~(STRUCTURE|PENDINGS)))continue;
      if(flags[c]&STORM){gust[c]=gustDir[c]=bare[c]=0;map.stormCells--}
      h[c]=0;floorBlast[c]=floorScorch[c]=0;texels[4*c+1]=texels[4*c+2]=0;
      flags[c]&=STRUCTURE|PENDINGS;
      packFlags(c);
    }
    for(let j=0,c=0;j<ny;j++)for(let i=0;i<nx;i++,c++)if(texels[4*c])packHeight(i,j);
    for(let n=impacts.length-1;n>=0;n--)if(impacts[n].old)impacts.splice(n,1);
    // What the lava felled during the wave stays down.
    map.fallen=0;for(let c=0;c<cells;c++)if(flags[c]&COLLAPSED)map.fallen++;
    felled.length=0;
    map.stormVersion++;
  }
  // Crater slot k (0, 1) of a cell as the shader decodes it.
  function slot(c,k){
    if(k===1&&flags[c]&STORM)return null;
    const b=texels[4*c+1+k];
    if(!b)return null;
    const i=c%nx,j=(c-i)/nx;
    return {b,x:x0+(i+.5)*cell+(b%256-128)*centreStep,y:y0+(j+.5)*cell+(Math.floor(b/256)%256-128)*centreStep,r:Math.floor(b/65536)/10};
  }
  // Writes one crater whose shock is over into the cells around it.
  function settleCrater({x,y,r}){
    const reach=Math.min(craterReach*r*1.08,127*centreStep);
    const i0=Math.max(0,Math.floor((x-reach-x0)/cell)),i1=Math.min(nx-1,Math.floor((x+reach-x0)/cell));
    const j0=Math.max(0,Math.floor((y-reach-y0)/cell)),j1=Math.min(ny-1,Math.floor((y+reach-y0)/cell));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const px=x0+(i+.5)*cell,py=y0+(j+.5)*cell,s=craterAt(px,py,x,y,r);
      if(s.u>craterReach+.15)continue;
      const c=index(i,j);
      renew(c);
      h[c]=Math.max(-127,Math.min(127,h[c]+Math.round(s.height*r/.05)));
      // The two craters nearest in radii stay exact; any further one leaves its floors.
      const older=flags[c]&OLDER,list=[];
      for(const k of [0,1]){
        const o=slot(c,k);
        if(o)list.push({b:o.b,r:o.r,u:craterAt(px,py,o.x,o.y,o.r).u,age:k===1===!!older?0:1});
      }
      const dx=Math.round((x-px)/centreStep),dy=Math.round((y-py)/centreStep);
      list.push({b:(dx+128)+256*(dy+128)+65536*Math.round(r*10),r,u:s.u,age:2});
      list.sort((a,b)=>a.u-b.u);
      // Where the storm has passed, its damage holds the second slot: one crater stays exact.
      const kept=flags[c]&STORM?1:2;
      for(const k of list.slice(kept))floors(c,k.u,k.r);
      texels[4*c+1]=list[0].b;
      if(kept===2){
        texels[4*c+2]=list[1]?.b??0;
        flags[c]=flags[c]&~OLDER|(list[1]&&list[1].age<list[0].age?OLDER:0);
      }
      packFlags(c);
    }
    for(let j=Math.max(0,j0-1);j<=Math.min(ny-1,j1+1);j++)for(let i=Math.max(0,i0-1);i<=Math.min(nx-1,i1+1);i++)packHeight(i,j);
  }
  // A crater no longer kept exactly in a cell leaves its floors of blast and scorch
  // (worked out for the corner of the cell nearest to it, so they never fall short).
  function floors(c,u,r){
    const near=craterShape(Math.max(0,u-corner/(r*.92)));
    floorBlast[c]=Math.max(floorBlast[c],Math.ceil(255*near.blast));
    floorScorch[c]=Math.max(floorScorch[c],Math.ceil(255*near.scorch));
  }
  // Lays the storm's damage into cell c: the strongest wind (0..255) with the
  // direction it blew then (256 steps), and how bare the ground is scoured.
  // Only ever adds. The first time, the cell's second crater gives way to it.
  function stormCell(c,wind,dir,scour){
    if(wind||scour)renew(c);
    let changed=false;
    if(wind>gust[c]){gust[c]=wind;gustDir[c]=dir&255;changed=true}
    if(scour>bare[c]){bare[c]=scour;changed=true}
    if(!changed)return false;
    if(!(flags[c]&STORM)){
      const o=slot(c,1);
      if(o){const i=c%nx,j=(c-i)/nx;floors(c,craterAt(x0+(i+.5)*cell,y0+(j+.5)*cell,o.x,o.y,o.r).u,o.r)}
      flags[c]=flags[c]&~OLDER|STORM;map.stormCells++;
    }
    texels[4*c+2]=gust[c]+256*gustDir[c]+65536*bare[c];
    packFlags(c,false,true);
    return true;
  }
  // The storm's damage in a disc of radius `reach` around (x,y): shape(px,py) gives
  // {wind,dir,scour} (bytes) for a cell centre, or null. A building whose centre has
  // taken a wind of stormFells comes down. Returns the number of cells changed.
  function storm(x,y,reach,shape){
    const i0=Math.max(0,Math.floor((x-reach-x0)/cell)),i1=Math.min(nx-1,Math.floor((x+reach-x0)/cell));
    const j0=Math.max(0,Math.floor((y-reach-y0)/cell)),j1=Math.min(ny-1,Math.floor((y+reach-y0)/cell));
    let n=0;
    for(let j=j0;j<=j1;j++){
      const py=y0+(j+.5)*cell;
      for(let i=i0;i<=i1;i++){
        const px=x0+(i+.5)*cell;
        if((px-x)*(px-x)+(py-y)*(py-y)>reach*reach)continue;
        const d=shape(px,py);
        if(d&&stormCell(index(i,j),d.wind|0,d.dir|0,d.scour|0))n++;
      }
    }
    if(n)stormFalls(x,y,reach);
    return n;
  }
  // The ground can be scoured long before a house fails. Keep the high
  // vegetation load out of structure cells, including in saved damage.
  function surge(x,y,size,load,dir){
    const first=(p,o)=>Math.ceil((p-size*.5-o)/cell-.5);
    const i0=Math.max(0,first(x,x0)),i1=Math.min(nx,first(x+size,x0));
    const j0=Math.max(0,first(y,y0)),j1=Math.min(ny,first(y+size,y0));
    let changed=false;
    for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
      const c=index(i,j);
      if(stormCell(c,flags[c]&STRUCTURE?0:load,dir,load>>1))changed=true;
    }
    return changed;
  }
  // Store failure at the roof centre, just as stormFalls and restoreStorm
  // read it. Other disasters keep their own thresholds.
  function surgeBuilding(x,y,dir){
    const c=at(x,y);
    return c>=0&&stormCell(c,255,dir,0);
  }
  // Buildings near (x,y) whose centre the storm has hit hard enough collapse as a whole.
  function stormFalls(x,y,reach=Infinity,replay=false){
    // During the healing wave only the wind that has blown since counts.
    const blown=box=>{
      const cx=(box[0]+box[2])/2,cy=(box[1]+box[3])/2;
      if(Math.abs(cx-x)>reach+40||Math.abs(cy-y)>reach+40)return false;
      const c=at(cx,cy);
      return c>=0&&gust[c]>=stormFells&&!(wave&&!renewed[c]);
    };
    const hit=grouped(blown);
    for(const box of shelters??[]){
      if(!hit.has(box[5])&&!blown(box))continue;
      const c=at((box[0]+box[2])/2,(box[1]+box[3])/2);
      if(c<0||flags[c]&COLLAPSED)continue;
      rebuilding.damage(box,replay);
    }
  }
  // The storm's damage at (x,y): wind 0..1, the direction it blew [radians], scour 0..1.
  function gustAt(x,y){
    const c=at(x,y);
    return c<0?{wind:0,dir:0,scour:0}:{wind:gust[c]/255*left(c,x,y,healTimes.stand),dir:gustDir[c]*Math.PI/128,scour:bare[c]/255*left(c,x,y,healTimes.ground)};
  }
  // The storm's blocks changed since the last call, for storing.
  function takeStorm(){
    const out=[];
    for(const k of blocks){
      const [bi,bj]=k.split(',').map(Number),wind=new Uint8Array(stormBlock*stormBlock),dir=wind.slice(),scour=wind.slice();
      for(let v=0;v<stormBlock;v++)for(let u=0;u<stormBlock;u++){
        const i=bi*stormBlock+u,j=bj*stormBlock+v;
        if(i>=nx||j>=ny)continue;
        const c=index(i,j),n=v*stormBlock+u;
        // During the healing wave the old damage is no longer stored.
        if(wave&&!renewed[c])continue;
        wind[n]=gust[c];dir[n]=gustDir[c];scour[n]=bare[c];
      }
      out.push({key:k,bi,bj,wind,dir,scour,since:windAge.get(k)});
    }
    blocks.clear();
    return out;
  }
  // Brings back a stored block; whatever the storm has done since stays.
  function restoreStorm(r){
    for(let v=0;v<stormBlock;v++)for(let u=0;u<stormBlock;u++){
      const i=r.bi*stormBlock+u,j=r.bj*stormBlock+v,n=v*stormBlock+u;
      if(i<nx&&j<ny&&(r.wind[n]||r.scour[n]))stormCell(index(i,j),r.wind[n],r.dir[n],r.scour[n]);
    }
    if(r.since!=null)windAge.set(r.key,r.since);
    stormFalls(0,0,Infinity,true);
  }
  // Check one block a frame. Scoured soil greens first, then the
  // undergrowth and trees recover. Write only changed spans back to the GPU.
  function recoverWind(){
    if(!windAge.size)return;
    windSweep??=windAge.entries();
    const item=windSweep.next();
    if(item.done){windSweep=null;return}
    const [key,since]=item.value,n=Math.floor((rebuilding.time-since)/480);
    if(n<1)return;
    const [bi,bj]=key.split(',').map(Number);
    let left=false;
    for(let j=bj*stormBlock;j<Math.min(ny,(bj+1)*stormBlock);j++){
      let first=-1,last=-1;
      for(let i=bi*stormBlock;i<Math.min(nx,(bi+1)*stormBlock);i++){
        const c=index(i,j);
        if(!(flags[c]&STORM))continue;
        if(first<0)first=c;
        last=c;
        bare[c]=Math.max(0,bare[c]-48*n);gust[c]=Math.max(0,gust[c]-16*n);
        if(gust[c]||bare[c])left=true;
        else{
          flags[c]&=~STORM;gustDir[c]=0;map.stormCells--;
          texels[4*c+3]-=65536*STORM;
        }
        texels[4*c+2]=gust[c]+256*gustDir[c]+65536*bare[c];
      }
      // Mark the two ends of the run once instead of hashing every cell.
      if(first>=0){mark(first);if(last!==first)mark(last)}
    }
    if(left)windAge.set(key,since+480*n);else windAge.delete(key);
  }
  function recover(dt,vehicle){
    if(wave)return;
    rebuilding.step(dt,vehicle);
    if(!route.tsunami?.active)recoverWind();
  }
  // The buildings, with the cells under them.
  let shelters=null,shelterCount=0;
  function footprint(box,visit){
    const i0=Math.max(0,Math.floor((box[0]-1-x0)/cell)),i1=Math.min(nx-1,Math.floor((box[2]+1-x0)/cell));
    const j0=Math.max(0,Math.floor((box[1]-1-y0)/cell)),j1=Math.min(ny-1,Math.floor((box[3]+1-y0)/cell));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)visit(index(i,j),i,j);
  }
  function paintSite(box,stage,ceiling){
    const code=ceiling==null?stage*8192:32768+Math.min(32767,Math.max(0,Math.round((ceiling+200)*10)));
    footprint(box,c=>{
      if(!stage)renew(c,true);
      const was=!!(flags[c]&COLLAPSED)||work.has(c);
      if(stage<4)flags[c]|=COLLAPSED;else flags[c]&=~COLLAPSED;
      if(stage>0&&stage<28)work.set(c,code);else work.delete(c);
      map.fallen+=Number(stage<28)-Number(was);
      // A new gust can wreck the site, a previous one cannot.
      if(stage>=4&&gust[c]>=stormFells){
        gust[c]=stormFells-1;
        texels[4*c+2]=gust[c]+256*gustDir[c]+65536*bare[c];
        mark(c);
      }
      packFlags(c);
    });
    map.stormVersion++;
  }
  // A blast must reach the centre of a house or the nearest part of a grouped structure.
  const falls=(box,impact)=>{
    const part=box[5]!==undefined,x=part?Math.min(box[2],Math.max(box[0],impact.x)):(box[0]+box[2])/2,y=part?Math.min(box[3],Math.max(box[1],impact.y)):(box[1]+box[3])/2;
    return craterAt(x,y,impact.x,impact.y,impact.r).blast>=.5;
  };
  // Boxes with the same sixth entry are one structure (the great bridge): they fall together.
  const grouped=test=>{const hit=new Set();for(const box of shelters??[])if(box[5]!==undefined&&test(box))hit.add(box[5]);return hit};
  function strike(impact,set,clear=0,replay=false){
    const hit=grouped(box=>falls(box,impact));
    for(const box of shelters??[])if(hit.has(box[5])||falls(box,impact)){
      if(set===COLLAPSED)rebuilding.damage(box,replay);
      else footprint(box,c=>{renew(c,true);flags[c]=flags[c]&~clear|set;packFlags(c)});
    }
  }
  // Marks the cells under the buildings once they are there (and again when
  // more are built), with the lowest ground under each cell for the rubble.
  function syncStructures(){
    const list=route.rainShelters;
    if(!list||(list===shelters&&list.length===shelterCount))return;
    shelters=list;shelterCount=list.length;
    for(const box of list)footprint(box,(c,i,j)=>{
      const ax=Math.max(box[0]-1,x0+i*cell),bx=Math.min(box[2]+1,x0+(i+1)*cell);
      const ay=Math.max(box[1]-1,y0+j*cell),by=Math.min(box[3]+1,y0+(j+1)*cell);
      let low=route.surface?Math.min(...[[ax,ay],[bx,ay],[ax,by],[bx,by],[(ax+bx)/2,(ay+by)/2]].map(([x,y])=>route.surface(x,y))):0;
      if(flags[c]&STRUCTURE)low=Math.min(low,ground.get(c));
      ground.set(c,low);flags[c]|=STRUCTURE;packFlags(c);
    });
    rebuilding.sync(list);
    for(const impact of impacts)if(impact.settled&&!(wave&&impact.old))strike(impact,COLLAPSED,0,true);
    for(const p of pending)strike(p.impact,PENDING<<p.slot);
    if(map.stormCells)stormFalls(0,0,Infinity,true);
  }
  // Records one impact. t is its landing time on the renderer's clock.
  // Only the animated shocks need slots. Additional meteors can fly freely.
  function stamp(x,y,r=craterRadius,t=-1e9,remember=true){
    r=Math.min(25.5,Math.round(r*10)/10);
    const snap=(v,o)=>o+.5*cell+Math.round((v-o-.5*cell)/centreStep)*centreStep;
    const impact={x:snap(x,x0),y:snap(y,y0),r,t,settled:false};
    impacts.push(impact);if(remember)fresh.push(impact);
    syncStructures();
    if(map.time-t>=settleAge)settleOne(impact,!remember);
    else if(pending.length===recentLimit&&t>map.time)incoming.push(impact);
    else startShock(impact,map.time);
    return impact;
  }
  function startShock(impact,now){
    // Bake the oldest landed shock when the shader is full. Never advance
    // the damage of a meteor which is still in flight.
    if(pending.length===recentLimit){
      const oldest=pending.findIndex(p=>p.impact.t<=now);
      if(oldest<0){settleOne(impact);return}
      finishShock(oldest);
    }
    const slot=[0,1,2,3].find(n=>!pending.some(p=>p.slot===n));
    pending.push({impact,slot});strike(impact,PENDING<<slot);
  }
  function finishShock(n){
    const [{impact,slot}]=pending.splice(n,1);
    settleOne(impact);strike(impact,0,PENDING<<slot);
  }
  function settleOne(impact,replay=false){
    impact.settled=true;settleCrater(impact);strike(impact,COLLAPSED,0,replay);
  }
  function settle(now=map.time,age=settleAge){
    for(let n=pending.length-1;n>=0;n--)if(now-pending[n].impact.t>=age)finishShock(n);
    for(let n=0;n<incoming.length;){
      const impact=incoming[n];
      if(now<impact.t){n++;continue}
      incoming.splice(n,1);
      if(now-impact.t>=age)settleOne(impact);
      else startShock(impact,now);
    }
  }
  const at=(x,y)=>{
    const i=Math.floor((x-x0)/cell),j=Math.floor((y-y0)/cell);
    return i<0||j<0||i>=nx||j>=ny?-1:index(i,j);
  };
  // How far the shock of an impact still in its shock has got at (x,y).
  const shock=(p,x,y,now,lag)=>smoothstep(0,lag,now-p.t-.12*Math.hypot(x-p.x,y-p.y)/p.r);
  // Height change of the ground [m]: the map between cell centres, and the
  // craters still growing on top of it (as in the shader).
  function height(x,y,now=map.time){
    return craterHeight(x,y,now)+(route.tsunami?.height(x,y)??0);
  }
  function craterHeight(x,y,now=map.time){
    if(!impacts.length)return 0;
    let v=0;
    const gx=(x-x0)/cell-.5,gy=(y-y0)/cell-.5,i=Math.floor(gx),j=Math.floor(gy),fx=gx-i,fy=gy-j;
    if(i>=0&&j>=0&&i+1<nx&&j+1<ny){
      const c=index(i,j);
      if(wave){
        // Behind the front of the healing wave the old craters close.
        const keep=healKeep(wave.age(x,y),healTimes.ground),of=c=>h[c]*(renewed[c]?1:keep);
        v=.05*((of(c)*(1-fx)+of(c+1)*fx)*(1-fy)+(of(c+nx)*(1-fx)+of(c+nx+1)*fx)*fy);
      }else v=.05*((h[c]*(1-fx)+h[c+1]*fx)*(1-fy)+(h[c+nx]*(1-fx)+h[c+nx+1]*fx)*fy);
    }
    for(const {impact:p} of pending){
      const k=shock(p,x,y,now,.35);
      if(k>0)v+=k*craterAt(x,y,p.x,p.y,p.r).height*p.r;
    }
    return v||0;
  }
  // The crater slot k of the cell under (x,y), as the shader decodes it.
  const craterOf=(x,y,k=0)=>{const c=at(x,y);return c<0?null:slot(c,k)};
  // Blast 0..1 at a place from the craters in the map (as the shader works it out).
  function blastAt(x,y,healed=true){
    const c=at(x,y);
    if(c<0)return 0;
    let b=flags[c]&STRUCTURE?0:floorBlast[c]/255;
    for(const k of [0,1]){const o=slot(c,k);if(o)b=Math.max(b,craterAt(x,y,o.x,o.y,o.r).blast)}
    return healed?b*left(c,x,y,healTimes.stand):b;
  }
  // Whether what fell at (x,y) before the healing wave (cell c) is still down for the physics.
  const down=(c,x,y)=>left(c,x,y,healTimes.build)>.5;
  // Blast and how far a collapse has got at (x,y) at time `now`, with the
  // impacts in their shock, as the shader works them out for a building.
  function damage(x,y,now=map.time){
    const c=at(x,y),structure=c>=0&&flags[c]&STRUCTURE,settled=blastAt(x,y);
    let blast=settled,fall=(structure?flags[c]&COLLAPSED:blastAt(x,y,false)>=.5)?left(c,x,y,healTimes.build):0;
    for(const {impact:p,slot:k} of pending){
      const e=craterAt(x,y,p.x,p.y,p.r);
      blast=Math.max(blast,settled+shock(p,x,y,now,1.7)*Math.max(0,e.blast-settled));
      if(structure?flags[c]&(PENDING<<k):e.blast>=.5)fall=Math.max(fall,shock(p,x,y,now,1.7));
    }
    return {blast,fall};
  }
  // Whether the cell under (x,y) holds a building that has collapsed.
  // A low foundation stops a car but still permits flying over the site.
  function aboveSite(c,z){
    if(!work.size||z==null)return false;
    const code=work.get(c);
    return code>=32768&&z>(code-32768)*.1-200;
  }
  const collapsed=(x,y,z)=>{
    const c=at(x,y);
    return c>=0&&(!!(flags[c]&COLLAPSED)&&down(c,x,y)||aboveSite(c,z));
  };
  // Whether an obstacle at (x,y) has been knocked down: the walls of a collapsed
  // building, trees and posts in a blast of one half or more.
  function clears(x,y,now=map.time,z){
    if(!impacts.length&&!map.stormCells&&!map.fallen)return false;
    const c=at(x,y);
    if(c<0)return false;
    const structure=flags[c]&STRUCTURE;
    if(structure&&aboveSite(c,z))return true;
    if((structure?flags[c]&COLLAPSED:blastAt(x,y,false)>=.5||gust[c]>=stormFellsTree)&&down(c,x,y))return true;
    for(const {impact:p,slot:k} of pending){
      const down=structure?flags[c]&(PENDING<<k):craterAt(x,y,p.x,p.y,p.r).blast>=.5;
      if(down&&shock(p,x,y,now,1)>.3)return true;
    }
    return false;
  }
  // Writes the rows that changed into the splat store, from row `offset` (in texels).
  // During the healing wave the cells of new damage go up negated (the shader tells
  // them from the old by that); the map itself always holds them as they are.
  const signed=new Float32Array(rowTexels*4);
  function send(store,offset,c,n){
    if(!wave)return store.uploadTexels(offset+c,n,texels.subarray(4*c,4*(c+n)));
    for(let k=0;k<n;k++){
      const sign=renewed[c+k]?-1:1;
      for(let m=0;m<4;m++)signed[4*k+m]=sign*texels[4*(c+k)+m];
    }
    store.uploadTexels(offset+c,n,signed.subarray(0,4*n));
  }
  function upload(store,offset){
    // The storm's runs of cells, each split where a row of the store ends.
    for(const [j,[i0,i1]] of spans){
      for(let c=j*nx+i0,end=j*nx+i1+1;c<end;){
        const n=Math.min(end-c,rowTexels-(offset+c)%rowTexels);
        send(store,offset,c,n);
        c+=n;
      }
    }
    spans.clear();
    if(!dirty.size)return;
    const list=[...dirty].sort((a,b)=>a-b);dirty.clear();
    if(wave){for(const row of list)send(store,offset,row*rowTexels,rowTexels);return}
    for(let n=0;n<list.length;){
      let m=n;while(m+1<list.length&&list[m+1]===list[m]+1)m++;
      const first=list[n],count=list[m]-first+1;
      store.uploadRows(offset/rowTexels+first,count,texels.subarray(first*rowTexels*4,(first+count)*rowTexels*4));
      n=m+1;
    }
  }
  // Uniform values: the map rectangle and, by slot, the impacts in their shock
  // (x, y, radius, age); an empty slot lies far away. Call before upload():
  // impacts whose shock is over are written into the map here.
  const recentData=new Float32Array(4*recentLimit),felledData=new Float32Array(4*felledLimit);
  function uniforms(now){
    syncStructures();settle(now);
    for(let n=0;n<recentLimit;n++)recentData.set([1e7,1e7,1,-1e3],4*n);
    for(const {impact:r,slot:k} of pending)recentData.set([r.x,r.y,r.r,now-r.t],4*k);
    for(let n=0;n<felledLimit;n++){
      const f=felled[n];
      felledData.set(f&&now-f.t<3?[f.x,f.y,f.r,now-f.t]:[1e7,1e7,1,9],4*n);
    }
    return {box:[x0,y0,1/cell,nx],rows:ny,recent:recentData,felled:felledData};
  }
  // Lava (eruption.js) has brought down a building (box, one of route.rainShelters): it
  // collapses as a whole, with the other parts of its structure, as under a meteor. t: the
  // time on the renderer's clock when it falls (its fall is drawn over the next seconds;
  // long ago: it lies there already).
  const felled=[];
  function fell(box,t=-1e9){
    syncStructures();
    rebuilding.damage(box,t<=-1e8);
    if(map.time-t<3){
      felled.unshift({x:(box[0]+box[2])/2,y:(box[1]+box[3])/2,r:Math.hypot(box[2]-box[0],box[3]-box[1])/2+3,t});
      felled.length=Math.min(felled.length,felledLimit);
    }
  }
  // The impacts still falling or in their shock.
  const recent=()=>pending.map(p=>p.impact).concat(incoming);
  // How far the furthest corner of the map lies from (x,y).
  const reach=(x,y)=>Math.hypot(Math.max(x-x0,x0+nx*cell-x),Math.max(y-y0,y0+ny*cell-y));
  function clear(){
    wave=null;renewed.fill(0);rebuilding.clear();work.clear();windAge.clear();windSweep=null;
    h.fill(0);floorBlast.fill(0);floorScorch.fill(0);flags.fill(0);texels.fill(0);ground.clear();
    gust.fill(0);gustDir.fill(0);bare.fill(0);spans.clear();blocks.clear();map.stormCells=0;map.stormVersion++;
    impacts.length=0;fresh.length=0;pending.length=0;incoming.length=0;shelters=null;shelterCount=0;map.fallen=0;felled.length=0;
    for(let r=0;r<rows;r++)dirty.add(r);
  }
  // Impacts since the last call, for storing.
  const takeNew=()=>fresh.splice(0);
  Object.assign(map,{rebuilding,recover,stamp,settle,syncStructures,recent,fell,height,craterOf,blastAt,damage,collapsed,clears,upload,uniforms,clear,takeNew,
    storm,gustAt,takeStorm,restoreStorm,beginHeal,endHeal,reach,craterHeight,surge,surgeBuilding,finishSurge:()=>stormFalls(0,0)});
  Object.defineProperty(map,'healing',{get:()=>!!wave});
  // Whether the shader has anything to read: craters, the storm's track or what the lava felled.
  return Object.defineProperty(map,'active',{get:()=>impacts.length>0||map.stormCells>0||map.fallen>0});
}

// The falling meteors and their blast, drawn with the particles of the wheel dust.
// Offset along the wake, radius, length, opacity and radiance.
const streak=[
  [0,1.55,2.1,.99,[3.5,2.9,1.6]],[0,2.9,3.8,.29,[2.8,1.25,.25]],
  [4,1.42,3.6,.89,[3.2,1.8,.43]],[11,1.23,5.6,.82,[3.1,1.15,.22]],
  [21,.98,8,.69,[2.9,.75,.14]],[35,.73,10,.42,[2.1,.44,.10]]
];
export function makeMeteors(route,dust,map=route.impacts){
  const flying=[];
  let flash=0,shake=0,seed=7,flashAt=[0,0,0];
  const rand=(a=0,b=1)=>{seed=(seed*1103515245+12345)>>>0;return a+(b-a)*seed/4294967296};
  // Drops a meteor about 50 m ahead of the car unless it would land in water.
  function drop(vehicle,now,distance=50){
    const fx=Math.sin(vehicle.angle),fy=Math.cos(vehicle.angle);
    const x=vehicle.x+fx*distance,y=vehicle.y+fy*distance;
    return dropAt(x,y,now,fx,fy,undefined,vehicle.eyeHeight);
  }
  function dropAt(x,y,now,fx=0,fy=1,r=craterRadius*(.9+.2*rand()),eyeHeight=0){
    // Nor into a lake or river (riverscape.js).
    if(shoreline(y)-x<r+6||route.inlandWater?.(x,y)?.depth>.3)return 'water';
    map.settle(now);
    const z=route.surface(x,y);
    // It comes in from far ahead and a little to the right, low enough that the
    // chase camera sees it streak down.
    const from=[x+fx*250+fy*60,y+fy*250-fx*60,Math.max(z+95,eyeHeight+68)];
    const impact=map.stamp(x,y,r,now+fallTime);
    const to=[x,y,z],distance=Math.hypot(from[0]-x,from[1]-y,from[2]-z);
    const axis=from.map((v,i)=>(v-to[i])/distance);
    flying.push({impact,from,to,axis,rotation:towards(axis),last:null});
    return true;
  }
  function burst(m){
    const [x,y,z]=m.to,r=m.impact.r;
    flash=1;shake=1;flashAt=[x,y,z+6];
    const soil=[.62,.55,.46];
    for(let k=0;k<70;k++){
      const a=rand(0,6.2832),v=rand(2,9);
      dust.burst('fire',x+rand(-2,2),y+rand(-2,2),z+rand(0,3),Math.cos(a)*v,Math.sin(a)*v,rand(2,12),[2.6,1.3,.45],1,rand(2.2,3.6));
    }
    for(let k=0;k<420;k++){
      const a=rand(0,6.2832),v=rand(4,22),d=rand(0,.8*r);
      const b=rand(.75,1.15);
      dust.burst('dust',x+Math.cos(a)*d,y+Math.sin(a)*d,z+rand(0,2),Math.cos(a)*v,Math.sin(a)*v,rand(1,9),soil.map(c=>c*b),2,rand(1.6,3.2));
    }
    for(let k=0;k<260;k++){
      const a=rand(0,6.2832),v=rand(5,20);
      dust.burst('clod',x+rand(-3,3),y+rand(-3,3),z+.5,Math.cos(a)*v,Math.sin(a)*v,rand(6,18),[.24,.20,.17].map(c=>c*rand(.7,1.4)),1,rand(3,8));
    }
  }
  // Moves the meteors in flight, lays their trail, and lets them strike.
  function step(dt,now){
    map.time=now;map.settle(now);
    flash*=Math.exp(-dt*5);shake*=Math.exp(-dt*2.6);
    map.flash=flash>.003?[...flashAt,flash]:null;
    for(let n=flying.length-1;n>=0;n--){
      const m=flying[n],s=Math.min(1,1-(m.impact.t-now)/fallTime);
      if(s<0)continue;
      const p=m.from.map((a,i)=>a+(m.to[i]-a)*s*s*(3-s)/2);
      const last=m.last??p;
      const len=Math.hypot(p[0]-last[0],p[1]-last[1],p[2]-last[2]),steps=Math.min(12,Math.ceil(len/2.5));
      for(let k=0;k<steps;k++){
        const f=(k+rand())/steps,q=last.map((a,i)=>a+(p[i]-a)*f);
        dust.burst('fire',q[0],q[1],q[2],rand(-1,1),rand(-1,1),rand(-1,1),[2.8,1.6,.6],1,rand(1.2,2));
        if(k%2===0)dust.burst('smoke',q[0]+rand(-.5,.5),q[1]+rand(-.5,.5),q[2],rand(-.5,.5),rand(-.5,.5),rand(0,.6),[.42,.40,.38],.55,rand(.65,1.15));
      }
      m.last=p;
      if(s>=1){burst(m);flying.splice(n,1)}
    }
  }
  // Keep the head and its tapering hot wake together even at low frame
  // rates. A fresh particle fades in over 90 ms, by which time the head
  // has travelled up to 28 m. Reserve the last records in the dust upload
  // for the instantaneous streak, even during overlapping impact bursts.
  function pack(particles){
    if(!flying.length)return particles;
    const records=particles.records;
    const capacity=records.length/16,visible=Math.min(flying.length,Math.floor(capacity/streak.length));
    let count=Math.min(particles.count,capacity-streak.length*visible);
    for(let i=flying.length-visible;i<flying.length;i++){
      const {last,axis,rotation}=flying[i];
      if(!last)continue;
      for(const [offset,width,length,opacity,colour] of streak){
        const position=last.map((v,i)=>v+axis[i]*offset);
        writeSplat(records,count++,{position,axes:[width,width,length],rotation,colour,opacity,material:M.meteorFire});
      }
    }
    particles.count=count;
    return particles;
  }
  // Camera shake [m] for a camera at (x,y): strongest close to the blast.
  function shakeAt(x,y,now){
    if(shake<.01)return [0,0,0];
    let near=Infinity;
    for(const r of map.recent(now))if(now>=r.t)near=Math.min(near,Math.hypot(x-r.x,y-r.y));
    const k=shake*.55*Math.exp(-Math.max(0,near-20)/90);
    return [k*Math.sin(now*71),k*Math.sin(now*53+1),k*.7*Math.sin(now*89+2)];
  }
  return {drop,dropAt,step,pack,shakeAt,get flash(){return flash},clear(){flying.length=0;flash=0;shake=0}};
}


// GLSL: reading the impact map. impactAt() decodes the cell under a place and
// adds the impacts still in their shock on top of it.
export const impactFieldShader=`
uniform vec4 impactBox;
uniform int impactOffset, impactRows;
uniform vec4 impactRecent[${recentLimit}];
// Buildings the lava has just brought down (eruption.js): x, y, radius, seconds since.
uniform vec4 impactFelled[${felledLimit}];
// The displaced bed, structural damage and storm track share one record.
float impactHeight=0.,impactBlast=0.,impactScorch=0.,impactCore=0.,impactGlow=0.,
  impactFall=0.,impactFloor=-1e4,siteCode=0.,stormWind=0.,stormScour=0.;
vec2 impactSlope=vec2(0);
float impactProfile(float u){return u<1.?-.2+.275*u*u:.075/(u*u*u)*(1.-smoothstep(1.7,2.7,u));}
// One crater of radius r at centre, seen from xy (craterAt in meteor.js): its
// height [m], blast and scorch; u is the distance in radii.
vec3 impactCrater(vec2 xy,vec2 centre,float r,inout float u,inout float dir){
  float seed=fract(dot(centre,vec2(.0131,.0173))),p1=seed*6.2832,p2=fract(seed*7.)*6.2832;
  vec2 d=xy-centre;
  dir=atan(d.y,d.x);
  u=length(d)/(r*(1.+.05*sin(5.*dir+p1)+.025*sin(11.*dir+p2)));
  return vec3(impactProfile(u)*r,1.-smoothstep(1.7,2.9,u),1.-smoothstep(.45,1.05,u));
}
// lag: seconds a change takes once the shock front has passed.
bool impactAt(vec2 xy,float lag){
  if(impactOffset<0)return false;
  bool found=false,renewed=false;
  int flags=0;
  vec2 g=(xy-impactBox.xy)*impactBox.z;
  ivec2 c=ivec2(floor(g));
  int nx=int(impactBox.w);
  if(c.x>=0&&c.y>=0&&c.x<nx&&c.y<impactRows){
    int texel=impactOffset+c.y*nx+c.x;
    vec4 v=texelFetch(cloud,ivec3(texel%2048,(texel/2048)%cloudRows,texel/2048/cloudRows),0);
    // A cell written during the healing wave comes negated: new damage, which stays.
    renewed=any(lessThan(v,vec4(0)));
    v=abs(v);
    if(v!=vec4(0)){
      found=true;
      vec2 centre=(vec2(c)+.5)/impactBox.z+impactBox.xy;
      if(v.x>0.){
        impactSlope=vec2(mod(floor(v.x/256.),256.),floor(v.x/65536.))/64.-2.;
        impactHeight=(mod(v.x,256.)-128.)*.05+dot(impactSlope,xy-centre);
      }
      flags=int(v.w/65536.);
      float low=mod(v.w,65536.);
      if((flags&4)!=0){
        siteCode=low>=8192.?low:0.;
        impactFloor=mod(low,8192.)*.1-200.;
      }
      else{impactBlast=mod(low,256.)/255.;impactScorch=floor(low/256.)/255.;}
      // Where the tornado has passed, the second slot holds its damage.
      bool stormed=(flags&128)!=0;
      if(stormed){stormWind=mod(v.z,256.)/255.;stormScour=floor(v.z/65536.)/255.;}
      // The two craters the cell keeps, the older first.
      for(int k=0;k<2;k++){
        float b=(k==0)==((flags&1)!=0)?v.z:v.y;
        if(b<=0.||stormed&&k==1)continue;
        vec2 crater=centre+(vec2(mod(b,256.),mod(floor(b/256.),256.))-128.)*${centreStep};
        float u=0.,dir=0.;
        vec3 e=impactCrater(xy,crater,floor(b/65536.)*.1,u,dir);
        impactBlast=max(impactBlast,e.y);impactScorch=max(impactScorch,e.z);
        impactCore=max(impactCore,1.-smoothstep(1.,1.4,u));
      }
    }
  }
  bool structure=(flags&4)!=0;
  // A building falls as a whole (its cells say so), anything else where the blast reaches one half.
  impactFall=(structure?(flags&2)!=0:impactBlast>=.5)?1.:0.;
  // A building the lava has just brought down falls over the next seconds.
  if(structure&&impactFall>0.)for(int i=0;i<${felledLimit};i++){
    vec4 f=impactFelled[i];
    if(f.w<3.&&distance(xy,f.xy)<f.z)impactFall=min(impactFall,smoothstep(0.,1.7,f.w));
  }
  // Behind the front of the healing wave the damage from before goes: the ground
  // closes, plants and trees stand up, and what fell runs its collapse backwards.
  // Once everything is back the cell counts as empty.
  if(found&&!renewed&&healWave.z>=0.){
    float age=healAge(xy);
    if(age>0.){
      float ground=healKeep(age,${healTimes.ground.toFixed(2)}),stand=healKeep(age,${healTimes.stand.toFixed(2)});
      float was=max(max(impactBlast,stormWind),impactScorch);
      healHot=max(healHot,max(impactFall,min(1.,was+abs(impactHeight)))*healHeat(age));
      impactHeight*=ground;impactSlope*=ground;impactScorch*=ground;impactCore*=ground;
      stormScour*=ground;impactBlast*=stand;stormWind*=stand;
      impactFall*=healKeep(age,${healTimes.build.toFixed(2)});
      if(age>=${healTimes.settle.toFixed(2)})found=false;
    }
  }
  // The impacts in their shock: the ground sinks with them, and every kind of
  // damage only grows from what the map already holds.
  float blast=impactBlast,scorch=impactScorch,core=impactCore;
  for(int i=0;i<${recentLimit};i++){
    vec4 r=impactRecent[i];
    float d=distance(xy,r.xy)/r.z;
    if(d>${(craterReach+.15).toFixed(2)})continue;
    if(r.w>0.&&d<1.1)impactGlow=max(impactGlow,exp(-.55*r.w)*(1.-smoothstep(1.6,2.6,r.w)));
    float k=smoothstep(0.,lag,r.w-.12*d);
    if(k<=0.)continue;
    found=true;
    float u=0.,dir=0.;
    vec3 e=impactCrater(xy,r.xy,r.z,u,dir);
    float rise=(impactProfile(u+.01)*r.z-e.x)*100.*u/max(distance(xy,r.xy),.01);
    impactHeight+=k*e.x;
    impactSlope+=k*rise*vec2(cos(dir),sin(dir));
    impactBlast=max(impactBlast,blast+k*max(0.,e.y-blast));
    impactScorch=max(impactScorch,scorch+k*max(0.,e.z-scorch));
    impactCore=max(impactCore,core+k*max(0.,1.-smoothstep(1.,1.4,u)-core));
    if(structure?(flags&(8<<i))!=0:e.y>=.5)impactFall=max(impactFall,smoothstep(0.,1.7,r.w-.12*d));
  }
  return found;
}`;
export const impactShader=impactFieldShader+`
// Height and slope for the ground-depth test. The mesh reads the field directly.
flat out vec3 impactPlane;
float impactRuin=0.;
// Buildings rise with a band of unfinished masonry at the working height.
void buildSite(inout vec4 p,inout vec3 color,float z){
  if(siteCode<32768.)p.w*=1.-.3*floor(siteCode/8192.);
  else{
    float gap=(siteCode-32768.)*.1-200.-z;
    p.w*=smoothstep(-.12,.08,gap);
    color=mix(color,vec3(.62,.44,.28),.65*(1.-smoothstep(.15,.55,gap)));
    impactRuin=1.;
  }
}
`;
