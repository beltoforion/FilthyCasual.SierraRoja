// The clock is saved with the world. Age and subsequent generations are
// functions of the site and this clock, including after a wild cell is evicted.
import {bankGrowth,withering} from './bank-habitat.js';
import {moistureAt} from './biomes.js';
import {smooth} from './regions.js';

const inert=/^(?:boulder|outcrop|deadTree|snag|fallenSpruce|termite)/;
export const livingSpecies=name=>!inert.test(name);
const hash=(x,y)=>{
  let n=Math.imul(Math.floor(x*16),374761393)^Math.imul(Math.floor(y*16),668265263);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967296;
};
const fraction=x=>x-Math.floor(x);
const ripe=age=>age>=.24&&age<.85;

// One reusable site per original plant. The placement generator already
// chose the habitat and mature dimensions. Competition and drainage affect
// time to maturity, never enlarge a plant beyond its original clearance.
export function plantSite(t,small,stem,neighbours,slope,bare=0){
  if(t.sowing)return {...t.sowing,scale:t.scale,tint:t.tint,small,grade:t.grade,donor:-1};
  const age=hash(t.x,t.y),variation=hash(t.y+37,t.x-19);
  const moisture=moistureAt(t.x,t.y);
  const stress=Math.min(1,.34*(1-moisture)+.36*slope+.2*bare+.32*Math.min(1,neighbours/(small?22:9)));
  const period=(small?3600:14400)*(.85+.3*variation)*(1-.18*stress);
  return {scale:t.scale,tint:t.tint,small,age,period,maturity:.13+.1*stress,
    radius:stem?.r??0,height:stem?stem.top-stem.bottom:0,stem,donor:-1};
}

export function canSeed(site,time){
  return ripe(fraction(site.age+time/site.period));
}

// Reuse the same result object for the whole stand. A neighbour which
// shed seed as a gap opened shortens the wait for germination. Isolated
// sites can still regenerate from dormant seed in their own soil.
export function lifeAt(site,time,out,sites){
  const phase=fraction(site.age+time/site.period);
  const source=sites?.[site.donor];
  const delay=phase<site.maturity&&(!source||!canSeed(source,time-phase*site.period)) ? .035 : 0;
  const growth=smooth((phase-delay)/(site.maturity-delay));
  const old=smooth((phase-.82)/.10),decay=smooth((phase-.93)/.07);
  const size=growth*(1-decay);
  out.size=size;
  out.leaves=1-old;
  out.tint=site.tint*(1-.38*old+.045*(1-growth));
  return out;
}

export function waterStress(site,state,age){
  if(!age||site.aquatic)return;
  if(age<0){
    state.size*=smooth((900+age)/(site.small?300:900));
    return;
  }
  const rate=site.small?2:1;
  const loss=smooth((age*rate-120-80*site.age)/220);
  state.tint*=1-.43*loss;
  state.leaves*=1-loss;
  state.size*=1-smooth((age*rate-470)/430);
}

function updateStem(site,state,fire){
  const stem=site.stem;
  if(!stem)return false;
  let size=state.size;
  // Match fireRecovery in the shader. Probe only stems, reusing scratch.
  if(fire?.active&&fire.probe){
    const {since,sev}=fire.probe(stem.x,stem.y,state);
    if(sev>=2&&since>1800)size*=1-.91*smooth((since-1800)/900)*(1-smooth((since-2700)/(sev===3?6200:4500)));
  }
  const solid=size*site.height>=Math.min(1.9,.65*site.height);
  stem.r=solid?site.radius*size:0;
  stem.top=stem.bottom+site.height*size;
  if(stem.size!==undefined)stem.size=site.height*size;
  return solid;
}

function gradeOf(t){
  if(t.grade==null)return 0;
  return Math.hypot((t.grade&255)-128,(t.grade>>8)-128)*.01;
}

// Dispersal within a patch of the same species. A pair of synchronously
// updated clocks is sufficient, no per-frame search or stored family tree.
function link(sites,i,donors,key){
  const previous=donors.get(key);
  if(previous!==undefined){
    sites[i].donor=previous;
    if(sites[previous].donor<0)sites[previous].donor=i;
  }
  donors.set(key,i);
}

// Grouped scene records keep their mature bounds for culling. Only size,
// tint and the fraction of surviving foliage change in the selected draws.
export function* prepareForestLife(route,groups,records,mirror){
  const names=new Map();
  for(const [name,ids] of Object.entries(route.wilds?.models??{}))for(const id of ids)names.set(id,name);
  const preview=[],sites=[],offsets=[],density=new Map(),donors=new Map();
  const patch=t=>Math.floor(t.x/16)*65536+Math.floor(t.y/16);
  for(const g of groups)if(g.kind===3)for(const t of g.members){
    if(t.living===false||!livingSpecies(names.get(t.model)))continue;
    const key=patch(t);
    let stand=density.get(key);
    if(!stand){
      stand={count:0,low:t.z,high:t.z,bare:route.wilds?.bare?.(t.x,t.y)??0};
      density.set(key,stand);
    }
    stand.count++;
    stand.low=Math.min(stand.low,t.z);stand.high=Math.max(stand.high,t.z);
  }
  const state={};
  function update(i,time){
    const site=sites[i],at=offsets[i];
    lifeAt(site,time,state,sites);
    if(!site.bank&&route.hydrology?.cycle)waterStress(site,state,route.hydrology.stressAt(records[at],records[at+1],records[at+2]));
    if(site.bank){
      const age=site.bank.age;
      state.size*=bankGrowth(age,site.successor);
      if(site.successor&&site.bank.submerged)state.size=0;
      if(!site.successor&&site.bank.kind==='lilies'){
        records[at+2]=site.bank.floatZ??(age?site.bank.ground:site.initialZ);
      }
      const wilt=site.successor?0:withering(age);
      if(site.small){
        // The fractional part above two encodes senescence. Keep the
        // sign, which marks plants that bend beneath passing wheels.
        if(wilt>0)state.tint=Math.sign(state.tint)*(2+wilt);
      }else{
        state.leaves*=1-wilt;
        state.tint*=1-.32*wilt;
      }
    }
    const solid=updateStem(site,state,route.fire);
    // Retain a tiny nonzero scale for the shader's local coordinate frame.
    if(site.grade!=null){
      // A crop patch has fixed row spacing. Pack vertical compression into
      // the unused fraction of its two integer slope bytes (0 = full height).
      records[at+3]=site.scale;
      records[at+7]=site.grade+.5*(1-state.size);
    }else records[at+3]=site.scale*Math.max(.001,state.size);
    records[at+6]=site.stem&&!solid?-Math.abs(state.tint):state.tint;
    if(!site.small)records[at+7]=state.leaves;
  }
  let clock=route.impacts.rebuilding.time;
  for(const g of groups){
    if(g.kind!==3&&g.kind!==8)continue;
    const small=g.kind===8;
    for(let n=0;n<g.members.length;n++){
      const t=g.members[n],name=names.get(t.model);
      if(t.living===false||!livingSpecies(name)||small&&t.tint>0&&!t.living)continue;
      const key=patch(t);
      const stem=!small&&t.tint>0?route.obstacles?.get(Math.floor(t.x/20)+','+Math.floor(t.y/20))
        ?.find(o=>o.x===t.x&&o.y===t.y):null;
      const stand=density.get(key);
      const slope=t.grade==null&&stand?(stand.high-stand.low)/16:gradeOf(t);
      const site=plantSite(t,small,stem,stand?.count??0,slope,stand?.bare);
      site.bank=t.bank;
      if(t.bank?.kind==='lilies')site.initialZ=t.z;
      site.successor=!!t.successor;
      site.aquatic=!!t.aquatic||!!t.bank&&!t.successor&&small;
      const i=sites.length,offset=8*(g.firstTree+n);
      if(t.bank&&route.bankPreview?.has(t.bank))preview.push(i);
      sites.push(site);offsets.push(offset);
      mirror?.bindPlant(t,offset);
      if(!t.sowing)link(sites,i,donors,key*65536+t.model);
      if((i&4095)===4095)yield;
    }
  }
  density.clear();donors.clear();
  for(let i=0;i<sites.length;i++){
    update(i,clock);
    if((i&8191)===8191)yield;
  }
  // Sweep in small slices. Even an off-camera tree gets its collision
  // cylinder updated. Stopping the game also stops the vegetation clock.
  let cursor=0,refresh=false;
  return {count:sites.length,step(time){
    // A timeline seek must update both generations in the same frame.
    if(preview.length){for(const i of preview)update(i,time);return}
    if(!sites.length||clock===time&&!refresh)return;
    // A restore or world reset can move the clock backwards and pause it.
    if(time<clock||time-clock>30){cursor=0;refresh=true}
    clock=time;
    const end=Math.min(sites.length,cursor+(refresh?2048:256));
    for(;cursor<end;cursor++)update(cursor,time);
    if(cursor===sites.length){cursor=0;refresh=false}
  }};
}

// Streamed plants retain their original dimensions in the site. Rocks
// and logs keep their feet. Saplings acquire a solid trunk as they grow.
export function growWild(c,time,fire,water){
  const state={};
  for(let i=0;i<c.sites.length;i++){
    const site=c.sites[i];
    if(!site)continue;
    const t=i<c.base.big?c.big[i]:c.small[i-c.base.big];
    lifeAt(site,time,state,c.sites);
    if(water?.cycle)waterStress(site,state,water.stressAt(t.x,t.y,t.z));
    const solid=updateStem(site,state,fire);
    t.scale=site.scale*Math.max(.001,state.size);
    t.tint=site.stem&&!solid?-Math.abs(state.tint):state.tint;
    if(!site.small)t.crown=state.leaves;
    if(solid)c.obstacles.push(site.stem);
  }
}

export function wildSites(c,names,slopes,bare){
  const sites=[],donors=new Map();
  const density=c.big.reduce((n,t)=>n+Number(livingSpecies(names.get(t.model))),0)/4;
  const feet=c.obstacles.filter(o=>o.name&&livingSpecies(o.name));
  c.obstacles=c.obstacles.filter(o=>!o.name||!livingSpecies(o.name));
  for(const list of [c.big,c.small])for(const t of list){
    const name=names.get(t.model);
    if(!livingSpecies(name)){sites.push(null);continue}
    const small=list===c.small;
    const slope=small?gradeOf(t):Math.hypot(...slopes(t.x,t.y));
    const i=sites.length;
    sites.push(plantSite(t,small,small?null:feet.find(o=>o.x===t.x&&o.y===t.y),density,slope,bare));
    link(sites,i,donors,name);
  }
  return sites;
}
