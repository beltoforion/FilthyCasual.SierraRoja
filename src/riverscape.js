// Everything the inland waters put into the world while it is built: the drawn surface,
// the colour of beds and banks, the life of the banks, the bridges and landings, and what
// the game asks about them (route.waters, route.inlandWater, route.wading, route.waterSolids).
import {addPromenade} from './promenade.js';
import {noise} from './biomes.js';
import {clamp} from './cloud.js';
import {smooth} from './regions.js';
import {addWaterSurfaceSteps} from './water-surface.js';
import {inlandLevel,inlandWater,inlandFlow,shoreAt,waterRegions,watersBuildTime} from './waters.js';
import {addBridges} from './bridge-works.js';
import {bridges} from './bridges.js';
import {addBankLife} from './bank-life.js';
import {addSuspensionBridgeSteps} from './suspension-bridge.js';
import {carBottom} from './boat-physics.js';
import {due} from './engine/steps.js';

const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
// Deeper than this the car floats off: it is put back on the bank it came from.
export const wadeLimit=.78;

// The colour of the ground the waters shaped: beds, wet margins, bars, flood plains.
const silt=[.34,.33,.27],mud=[.36,.30,.23],gravel=[.60,.57,.52],sand=[.80,.72,.56],rock=[.47,.44,.41],meadow=[.40,.42,.26];
export function waterTint(x,y,c){
  const s=shoreAt(x,y);
  if(!s)return c;
  const patch=noise(x/7.3,y/7.3,57),fine=noise(x/1.9,y/1.9,58);
  // What the bank is made of.
  let bank=mix(mix(c,mud,.6),gravel,clamp(s.gravel*(.7+.6*patch),0,1)*.8);
  bank=mix(bank,sand,clamp(s.sand*(.8+.4*patch),0,1));
  bank=mix(bank,rock,clamp(s.rock*(.6+.8*patch),0,1)).map(v=>v*(.9+.2*fine));
  if(s.above<=0){
    // The bed: bank material in the shallows, silt in the deep, darker with depth.
    const depth=-s.above,deep=smooth((depth-.5)/2.2);
    // (The water darkens it; far away the ground is drawn coarsely, so the bed itself keeps
    // close to the colour of its banks.)
    const bed=mix(bank,mix(silt,sand,Math.min(1,s.sand*1.25)),deep).map(v=>v*(1-.18*smooth(depth/3)));
    return mix(c,bed,Math.min(1,s.weight*1.5));
  }
  // Just above the water line the bank is bare and wet; higher up the flood plain is green.
  const margin=1-smooth((s.above-.12)/.5),bare=Math.max(margin,smooth((Math.max(s.gravel,s.sand,s.rock)-.35)/.4)*(1-smooth((s.above-.9)/.9)));
  const green=s.weight*(1-smooth((s.above-1.6)/2.6))*(.6+.4*patch)*(1-s.sand*.7)*(1-s.rock*.6);
  let out=mix(c,meadow.map(v=>v*(.88+.24*fine)),.84*green);
  out=mix(out,bank,bare*Math.min(1,s.weight*1.5));
  // Wet: darker and a little cooler up to a hand above the water.
  const wet=(1-smooth((s.above-.04)/.22))*Math.min(1,s.weight*1.5);
  return out.map((v,i)=>v*(1-wet*[.36,.33,.29][i]));
}
// Share of the ground without grass there: 1 on beds, bars and rock, little on the flood plain.
function waterBare(x,y,wild){
  const s=shoreAt(x,y);
  if(!s)return wild;
  if(s.above<=.05)return 1;
  const open=Math.max(1-smooth((s.above-.1)/.35),smooth((Math.max(s.gravel,s.sand,s.rock)-.3)/.45)*(1-smooth((s.above-.8)/1)));
  return wild+(Math.max(open,.12)-wild)*Math.min(1,s.weight*1.4);
}

// tools: {forest, models, obstacle, floor, slopes, elevation, tint}
export function* addInlandWaters(land,route,tools){
  const began=performance.now(),before=land.count;
  const carriers=yield* addWaterSurfaceSteps(land);
  yield;
  // The boat floats on every water registered here: (x, y) -> level or null.
  (route.waters??=[]).push(inlandLevel);
  // Water at a place for the physics: {level, depth, flow} or null; ground is the real ground there.
  route.inlandWater=inlandWater;
  // The current alone, written into out [vx, vy] (the boat is carried by it: boat-physics.js).
  route.inlandFlow=inlandFlow;
  // Ground cover: nothing grows in a cell that stands in water (its middle, or two of its
  // corners: a cell that only dips one corner in keeps its grains and tufts on the bank). Nor
  // on the face of a bridge's abutment, where the cell's slope would lift its tufts into the air.
  route.waterCell=(x,y,size)=>{
    const h=.5*size,deep=(px,py)=>inlandWater(px,py)?.depth>.12?1:0;
    if(inlandWater(x,y)?.depth>.12||deep(x-h,y-h)+deep(x+h,y-h)+deep(x-h,y+h)+deep(x+h,y+h)>=2)return true;
    for(const d of bridges){
      const [u,v]=d.local(x,y);
      if(u< -h-14||u>d.length+h+14||Math.abs(v)>d.half+70)continue;
      const z=[tools.elevation(x,y),tools.elevation(x-h,y-h),tools.elevation(x+h,y-h),tools.elevation(x-h,y+h),tools.elevation(x+h,y+h)];
      const e=tools.elevation,steep=Math.hypot(e(x+.25,y)-e(x-.25,y),e(x,y+.25)-e(x,y-.25))*2;
      if(steep>1.2||Math.max(...z)-Math.min(...z)>.9*size)return true;
    }
    return false;
  };
  // Beds and banks take their own colour and cover instead of the open country's.
  if(route.wilds){
    const {soil,bare}=route.wilds;
    route.wilds.soil=(x,y,c)=>waterTint(x,y,soil(x,y,c));
    route.wilds.bare=(x,y)=>waterBare(x,y,bare(x,y));
  }
  // Solid things in and over the water: bridge piers, piles, boulders, railings. Circles
  // {x, y, r}, with {bottom, top} where a thing stands only between two heights (a railing on
  // a deck). The car meets them through route.obstacles, the boat through route.waterSolids.
  route.waterSolids=[];
  const solid=(x,y,r,bottom,top)=>{
    const thing=bottom===undefined?{x,y,r}:{x,y,r,bottom,top},key=Math.floor(x/20)+','+Math.floor(y/20);
    route.waterSolids.push(thing);
    if(!route.obstacles.has(key))route.obstacles.set(key,[]);
    route.obstacles.get(key).push(thing);
  };
  // Whether something solid stands at (x, y) within r, at height z if given.
  route.waterSolid=(x,y,r=0,z)=>route.waterSolids.some(o=>(o.x-x)**2+(o.y-y)**2<(o.r+r)**2&&(z===undefined||o.top===undefined||(z<=o.top&&z+1.5>=o.bottom)));
  // Lamps the water mirrors at night: [x, y, z, strength] (negative: red).
  route.waterLamps=[];
  // What stands by the water, for the mirror: trees and structures as discs with a height.
  const skyline=[];
  const works={...tools,solid,lamp:(x,y,z,strength=1)=>route.waterLamps.push([x,y,z,strength]),
    shade:(x,y,r,top,green=1)=>skyline.push([x,y,r,top,green])};
  // What was planted before the waters were known and now stands in them goes.
  // (Felled with their trunks: forest.fell, trees.js.)
  const wet=t=>inlandWater(t.x,t.y)?.depth>.05;
  const {forest}=tools,gone=forest.trees.length+(forest.understory?.length??0);
  forest.fell(route.obstacles,wet);
  yield;
  const cleared=gone-forest.trees.length-(forest.understory?.length??0);
  const bridgeSplats=yield* addBridges(land,route,works);
  yield;
  const great=yield* addSuspensionBridgeSteps(land,route,works);
  yield;
  yield* addPromenade(land,route,works);
  const life=yield* addBankLife(land,route,works);
  yield;
  // Wakes: behind everything that stands in running water (a pier, a pile, a boulder) the
  // surface is torn into white water for a few lengths downstream. Written into the field
  // of white water before the renderer makes its maps of it.
  let wakes=0;
  for(const o of route.waterSolids){
    if(due())yield;
    if(o.bottom!==undefined&&o.top!==undefined&&o.bottom>(inlandLevel(o.x,o.y)??1e9)+.3)continue;
    const w=inlandWater(o.x,o.y);
    if(!w)continue;
    const speed=Math.hypot(w.flow[0],w.flow[1]);
    if(speed<.3)continue;
    const fx=w.flow[0]/speed,fy=w.flow[1]/speed,length=3+5*Math.min(o.r,2.5)+2*Math.min(speed,2);
    const r=waterRegions().find(r=>o.x>=r.x0&&o.x<=r.x1&&o.y>=r.y0&&o.y<=r.y1);
    if(!r)continue;
    wakes++;
    for(let s=-.5*o.r;s<=length;s+=r.step*.5){if(due())yield;
      const i=Math.round((o.x+fx*s-r.x0)/r.step),j=Math.round((o.y+fy*s-r.y0)/r.step);
      if(i<0||j<0||i>=r.nx||j>=r.ny)continue;
      const k=j*r.nx+i;
      if(r.foam[k]>1.5||!(r.level[k]>r.target[k]))continue;
      r.foam[k]=Math.max(r.foam[k],(.62+.14*Math.min(speed,2))*(1-.8*Math.max(0,s)/length));
    }
  }
  const cell=24,buckets=new Map();
  for(const s of skyline){if(due())yield;for(let i=Math.floor((s[0]-s[2])/cell);i<=Math.floor((s[0]+s[2])/cell);i++){if(due())yield;for(let j=Math.floor((s[1]-s[2])/cell);j<=Math.floor((s[1]+s[2])/cell);j++){
    if(due())yield;
    const k=i*65536+j;let list=buckets.get(k);if(!list)buckets.set(k,list=[]);list.push(s);
  }}}
  // The sky line the water mirrors: the ground, and what stands on it.
  route.waterSkyline=(x,y)=>{
    let top=tools.elevation(x,y),green=0;
    const list=buckets.get(Math.floor(x/cell)*65536+Math.floor(y/cell));
    if(list)for(const s of list)if((s[0]-x)**2+(s[1]-y)**2<s[2]*s[2]&&s[3]>top){top=s[3];green=s[4]}
    return [top,green];
  };
  // The car in the water: drag and the pull of the current in the shallows; where the water
  // is too deep it is put back on the bank it came from (physics.js keeps that place).
  route.wading=(v,dt)=>{
    v.wading=0;
    // The car's own depth: the water over its wheels (boat-physics.js, waterDepth), so up on
    // a bridge or a landing, or in the air over the water, it is dry.
    const w=inlandWater(v.x,v.y,Math.max(route.surface(v.x,v.y)+(route.impacts?.height(v.x,v.y)??0),carBottom(v)));
    if(!w)return null;
    v.wading=w.depth;
    // With the boat (boat-physics.js: the car carries `afloat`) the car floats up in deep water
    // and that model drags at the wheels; here the water only counts as not dry.
    if('afloat' in v)return w.depth>.14?w:null;
    const k=Math.min(1.4,w.depth/.55),drag=Math.exp(-dt*(.5+3.4*k*k));
    v.vx=v.vx*drag+w.flow[0]*(1-drag)*.6;v.vy=v.vy*drag+w.flow[1]*(1-drag)*.6;
    if(w.depth>wadeLimit){
      const dx=v.dryX-v.x,dy=v.dryY-v.y;
      return {rescue:{x:v.dryX,y:v.dryY,angle:Math.atan2(dx,dy)},message:'Vehicle recovered from the water'};
    }
    // A puddle's depth of water does not count as leaving dry land.
    return w.depth>.14?w:null;
  };
  route.waterStats={carriers,bridgeSplats,great,cleared,wakes,...life,splats:land.count-before,fieldMs:watersBuildTime(),buildMs:performance.now()-began,
    cells:waterRegions().reduce((n,r)=>n+r.n,0),solids:route.waterSolids.length,lamps:route.waterLamps.length};
}
