// The open country. Away from the authored regions every 64 m cell grows the
// rocks, trees and small plants of its biome. A cell is a pure function of its
// coordinates: the renderer asks for the cells around the camera, the physics
// for the trunks around the car, and both always get the same answer.
import {rangeHeight,alpineCover} from './granite-range.js';
import {biomes,biomeAt,biomeIndex,noise} from './biomes.js';
import {clamp,TAU,random} from './cloud.js';
import {smooth,shoreline,inTown} from './regions.js';
import {growWild,wildSites,canSeed} from './plant-life.js';
import {laneEdges} from './side-roads.js';

export const wildCell=64;
// The most large elements (rocks, trees) and small plants one cell can hold.
export const wildLimits={big:40,small:88};

export {alpineCover};

// The western highlands extend into the backcountry. Use the same
// irregular stand edges for solid trees and the distant canopy.
export function highlandForest(x,y){
  const west=smooth((-x-1470+310*(noise(x/360,y/380,180)-.5))/480);
  const north=smooth((y-1.05*x-1490+370*(noise(x/640,y/580,214)-.5))/830);
  const lower=smooth(rangeHeight(x,y)/26);
  if(!lower&&(!west||!north))return 0;
  const gaps=noise(x/124,y/115,172)+.42*noise(x/46,y/44,169);
  return Math.max(lower,west*north)*(.41+.59*smooth((gaps-.21)/.39))*(1-alpineCover(x,y));
}

// name, chance per point, smallest and largest size in metres.
// Large elements are tried every 8 m, small plants every 4 m.
const recipes={
  desert:{big:[['saguaro',.05,2.4,7.5],['cholla',.025,.9,2.2],['ocotillo',.014,3,5.5],['boulderRed',.087,.5,2.4],['outcropRed',.014,1.2,3.6],['deadTree',.008,3,6],['juniper',.012,2,4]],
    small:[['dryShrub',.16,.6,1.5],['pricklyPear',.062,.6,1.6],['barrel',.025,.35,1.0],['goldGrass',.03,.6,1.1],['daisies',.006,.8,1.3]]},
  badlands:{big:[['juniper',.084,3.3,7.2,{patch:[61,62,1.35]}],['acacia',.051,4.5,8.5,{patch:[61,62,1.45]}],
      ['garrigue',.094,1.7,3.9,{patch:[61,62,1.1]}],['outcropRed',.053,1.7,4.6],['boulderRed',.139,.55,2.4],['deadTree',.012,3,7]],
    small:[['dryShrub',.17,.6,1.5],['pricklyPear',.046,.6,1.3],['goldGrass',.03,.6,1.1]]},
  savanna:{big:[['acacia',.071,5,9.5],['termite',.014,1.4,3.6],['boulderRed',.012,.5,1.8]],
    small:[['goldGrass',.33,.8,1.5],['dryShrub',.04,.7,1.4]]},
  // The Mediterranean heath (garrigue): clumps of kermes oak, lentisk, gorse, rosemary and
  // rockrose close up in patches, thickest on the cooler slopes facing north; holm oaks and
  // cork oaks in groups and alone, a few stone pines, wild olives and cypresses; pale
  // limestone in blocks and outcrops, most where the slope is steep. Between them lavender,
  // thyme, rosemary, rockrose and dry grass (heath-flora.js).
  lavender:{big:[['garrigue',.27,2.5,6,{patch:[34,64,.55],north:.3,steep:.15}],
      ['holmOak',.03,5,10,{patch:[95,302,1.25],north:.5}],['corkOak',.012,6,11,{patch:[95,302,1.25],north:1}],
      ['umbrella',.007,8,14,{patch:[150,303,.9]}],['olive',.006,3.6,5.6],['cypress',.005,6,13],
      ['boulderGranite',.028,.5,1.8,{steep:1.2}],['outcropGranite',.01,1.2,3.4]],
    small:[['lavender',.085,.7,1.3,{patch:[23,304,.6]}],['thyme',.06,.6,1.1],['rosemary',.035,.7,1.2],['cistus',.03,.7,1.2],
      ['goldGrass',.05,.6,1.1],['poppies',.012,.9,1.5]]},
  pines:{big:[['pine',.32,7,18,{patch:[48,713,.60]}],['umbrella',.084,5,11],['juniper',.057,2.5,5],['oak',.044,6,11],['boulderGranite',.055,.6,2.6]],
    small:[['fern',.23,.8,1.6],['mushrooms',.012,.3,.5],['dryShrub',.03,.6,1.2]]},
  blossom:{big:[['cherry',.13,4,7.5],['oak',.012,6,10],['boulderGranite',.008,.5,1.5]],
    small:[['daisies',.13,.8,1.5],['bluebells',.09,.8,1.4],['fern',.03,.7,1.2]]},
  autumn:{big:[['birchGold',.129,7,14],['birchFlame',.079,7,13],['oak',.015,6,10],['deadTree',.005,3,6],['boulderBasalt',.014,.5,2.2]],
    small:[['mushrooms',.05,.35,.55],['fern',.09,.8,1.5]]},
  // Spruces and firs of every age, with weathered, dead and fallen ones between them (conifers.js).
  snow:{big:[['spruce',.030,7,16],['fir',.018,6,15],['spruceOld',.007,13,21],['spruceWorn',.006,7,14],['spruceYoung',.009,2.2,5],['snag',.003,5,12],['fallenSpruce',.002,6,10],
      ['boulderSnow',.04,.6,3],['outcropSnow',.014,1.2,3.6]],
    small:[['dryShrub',.02,.5,1]]},
  forest:{big:[['spruce',.19,13,26],['fir',.135,12,25],['spruceOld',.087,20,30],
      ['spruceWorn',.03,11,20],['spruceYoung',.045,3,9],['snag',.008,6,16],['fallenSpruce',.005,6,10],
      ['boulderGranite',.06,1.1,4.7,{patch:[56,196,.84]}],['boulderSnow',.041,1.2,3.8],['outcropGranite',.022,1.7,5.1]],
    small:[['fern',.10,.6,1.5],['mushrooms',.012,.3,.5],['dryShrub',.035,.5,1.2]]},
  pasture:{big:[['boulderGranite',.052,.5,1.7]],small:[['daisies',.113,.6,1.3],['bluebells',.084,.7,1.4],['fern',.054,.7,1.1]]},
  alpine:{big:[['outcropGranite',.085,2,6],['boulderGranite',.15,.85,4],['boulderSnow',.05,1,3.8]],
    small:[['dryShrub',.045,.4,.85],['goldGrass',.04,.5,.9]]},
  coast:{big:[['palm',.02,6,10],['palmFan',.02,3,6],['boulderGranite',.006,.5,1.4]],
    small:[['duneGrass',.16,.7,1.3]]},
};
// Templates modelled 10 m tall are scaled by their height.
const trees=['deadTree','acacia','birchGold','birchFlame','cherry','spruce','spruceOld','fir','spruceWorn','spruceYoung','snag','fallenSpruce','cypress',
  'pine','umbrella','olive','palm','palmFan','oak','juniper','holmOak','corkOak'];
const tall=new Set([...trees,'saguaro','ocotillo','termite']);
// The shrine and planted palm groups also use this template catalogue.
export const wildTrees=new Set([...trees,'palmClump','sugi','momiji','momijiRed']);
// Large elements a car drives through and bends over (where they are smaller than this).
const pliant={juniper:3.2,spruceYoung:3.2,garrigue:Infinity};
// Radius of the solid foot as a share of the size, for collisions.
const foot={saguaro:.055,cholla:.22,ocotillo:.02,termite:.2,outcropRed:1.05,outcropGranite:1.05,outcropSnow:1.05,boulderRed:.5,boulderGranite:.5,boulderBasalt:.5,boulderSnow:.5};

// The same templates occur in the open country and in authored roadside stands.
// Keep model units, yielding plants, ground alignment and solid feet consistent.
export const wildRadius=(name,size)=>size*(foot[name]??.03);
// Tree size is its height. Rock size scales the entire outcrop or boulder.
export const wildHeight=(name,size)=>size*(name.startsWith('boulder')?.7:name.startsWith('outcrop')?1.1:1);
export function wildInstance(made,name,x,y,z,size,isSmall,rand,slopes){
  let a=rand(0,TAU);
  const scale=tall.has(name)?size/10:size,log=name==='fallenSpruce';
  if(log){
    // A fallen trunk lies across the slope, so that both its ends rest on the ground.
    const [gx,gy]=slopes(x,y);
    if(Math.hypot(gx,gy)>.02)a=Math.atan2(gx,-gy)+(a>Math.PI?Math.PI:0);
  }
  // Small plants, young junipers and young spruces give way to a car: a negative tint
  // lets the shader bend them over where one has driven (see trackBend).
  const yielding=isSmall||size<(pliant[name]??0);
  const t={model:made[Math.floor(rand(0,made.length))],x,y,z,scale,c:Math.cos(a),s:Math.sin(a),tint:rand(.86,1.10)*(yielding?-1:1)};
  if(isSmall){
    const [gx,gy]=slopes(x,y);
    t.grade=Math.round(clamp(gx,-1.27,1.27)*100)+128+256*(Math.round(clamp(gy,-1.27,1.27)*100)+128);
  }
  return t;
}

// How much likelier an element of a recipe is at a place than its chance says (the fifth
// entry of a recipe line; without it, as likely everywhere): patch [size, seed, contrast]
// gathers it in patches of about that size, north favours slopes that face north (cooler and
// moister), steep favours steep ground. slope(): the ground's gradient there, asked once.
function preference(prefer,x,y,slope){
  let m=1;
  if(prefer.patch){const [size,seed,contrast]=prefer.patch;m*=clamp(1+contrast*3*(noise(x/size,y/size,seed)-.5),.08,2.2)}
  if(prefer.north||prefer.steep){
    const [gx,gy]=slope(),steep=Math.hypot(gx,gy);
    if(prefer.north)m*=1+prefer.north*clamp(-gy*7,-1,1)*Math.min(1,steep*12);
    if(prefer.steep)m*=1+prefer.steep*(clamp(steep/.22,0,1)-.35);
  }
  return Math.max(0,m);
}

function cellSeed(ix,iy){
  let h=Math.imul(ix,374761393)^Math.imul(iy,668265263);
  h=Math.imul(h^(h>>>13),1274126177);
  return (h^(h>>>16))>>>0;
}

// models: name -> template indices. surface(x,y): ground height. slopes(x,y).
// authored(x,y): 1 where a hand-made region already fills the land, 0 where not.
// roads: paths with length and at(s), kept clear of everything.
// woodland(x,y): share of the adjoining woodland in the local climate mix.
// lanes: side roads and tracks (side-roads.js). They leave the biome as it is and only keep
// their carriageway free: plants up to its edge, rocks and trunks a little further off.
export function makeWilds({models,surface,slopes,authored,roads,lanes=[],woodland=()=>0,route=null}){
  const laneEdge=lanes.length?laneEdges(lanes):null;
  // Distance to the nearest road, rasterised once.
  const step=16,reach=176,samples=[];
  for(const road of roads)for(let s=0;s<=road.length;s+=8){const p=road.at(s);samples.push(p.x,p.y)}
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(let i=0;i<samples.length;i+=2){
    x0=Math.min(x0,samples[i]);x1=Math.max(x1,samples[i]);y0=Math.min(y0,samples[i+1]);y1=Math.max(y1,samples[i+1]);
  }
  const core=samples.length?{x0,y0,x1,y1}:{x0:0,y0:0,x1:0,y1:0};
  x0-=reach+step;y0-=reach+step;
  const nx=samples.length?Math.ceil((x1+reach+step-x0)/step)+1:0,ny=samples.length?Math.ceil((y1+reach+step-y0)/step)+1:0;
  const field=new Float32Array(nx*ny).fill(reach);
  const span=Math.ceil(reach/step);
  for(let i=0;i<samples.length;i+=2){
    const cx=Math.round((samples[i]-x0)/step),cy=Math.round((samples[i+1]-y0)/step);
    for(let j=Math.max(0,cy-span);j<=Math.min(ny-1,cy+span);j++)for(let k=Math.max(0,cx-span);k<=Math.min(nx-1,cx+span);k++){
      const d=Math.hypot(x0+k*step-samples[i],y0+j*step-samples[i+1]);
      if(d<field[j*nx+k])field[j*nx+k]=d;
    }
  }
  function roadDistance(x,y){
    const u=(x-x0)/step,v=(y-y0)/step,i=Math.floor(u),j=Math.floor(v);
    if(i<0||j<0||i>=nx-1||j>=ny-1)return reach;
    const fu=u-i,fv=v-j,a=field[j*nx+i],b=field[j*nx+i+1],c=field[(j+1)*nx+i],d=field[(j+1)*nx+i+1];
    return a+(b-a)*fu+(c-a)*fv+(a-b-c+d)*fu*fv;
  }
  // Climate and biome density are independent of road proximity.
  const roadEdge=route?.pavementDistance??((x,y)=>Math.min(roadDistance(x,y)-4.42,laneEdge?.(x,y)??Infinity));
  function wildness(x,y){
    if(inTown(x,y))return 0;
    return 1-authored(x,y);
  }
  // Snow keeps its distance from the warm, authored heart of the map: the
  // climate is milder there, and what snow remains is handed to its neighbours.
  const outside=(x,y)=>Math.hypot(Math.max(core.x0-x,0,x-core.x1),Math.max(core.y0-y,0,y-core.y1));
  const scratch=new Float32Array(biomes.length),snow=biomeIndex.snow;
  function biome(x,y,weights=scratch){
    const far=outside(x,y),found=biomeAt(x,y,weights,.30*(1-smooth((far-250)/650)));
    const rest=1-weights[snow]*(1-smooth((far-450)/500));
    const forest=woodland(x,y);
    if(rest>=1&&!forest)return found;
    weights[snow]-=1-rest;
    let best=0;
    for(let i=0;i<weights.length;i++){weights[i]=weights[i]*(1-forest)/Math.max(rest,1e-6)+(i===biomeIndex.pines?forest:0);if(weights[i]>weights[best])best=i}
    return {index:best,weights};
  }
  // The biome a visitor is told about: the coast strip has its own.
  function place(x,y){
    if(wildness(x,y)<.5)return null;
    if(shoreline(y)-x<118)return {name:'Costa Brava',type:'Coast'};
    return biomes[highlandForest(x,y)>.4?biomeIndex.pines:biome(x,y).index];
  }
  // Ground colour: the authored colour, turned towards the biome's soil in open country.
  function soil(x,y,colour){
    const w=wildness(x,y);
    const coast=smooth((shoreline(y)-x-75)/72);
    if(w<=0||!coast)return colour;
    const {weights}=biome(x,y);
    let r=0,g=0,b=0;
    for(let i=0;i<biomes.length;i++){r+=weights[i]*biomes[i].soil[0];g+=weights[i]*biomes[i].soil[1];b+=weights[i]*biomes[i].soil[2]}
    // Biomes with a mottled ground lay their patches over it (where they hold any share).
    for(let i=0;i<biomes.length;i++){
      const m=biomes[i].mottle;
      if(!m||weights[i]<.001)continue;
      const patch=smooth((noise(x/m.size,y/m.size,61+i)+.45*noise(x/(m.size*.37),y/(m.size*.37),67+i)-.58)/.26)*m.share*weights[i];
      r+=(m.colour[0]-biomes[i].soil[0])*patch;g+=(m.colour[1]-biomes[i].soil[1])*patch;b+=(m.colour[2]-biomes[i].soil[2])*patch;
    }
    const grain=(.93+.12*noise(x/23,y/23,91))*(1-.27*highlandForest(x,y));
    return [colour[0]+(r*grain-colour[0])*w*coast,colour[1]+(g*grain-colour[1])*w*coast,colour[2]+(b*grain-colour[2])*w*coast];
  }

  // Share of the ground without grass: snow, sand and stone stay open.
  function bare(x,y){
    const w=wildness(x,y);
    if(w<=0||shoreline(y)-x<118)return 0;
    const high=alpineCover(x,y);
    const {weights}=biome(x,y);
    let sum=0;
    for(let i=0;i<biomes.length;i++)sum+=weights[i]*biomes[i].bare;
    return w*(sum+(smooth((rangeHeight(x,y)-137)/66)-sum)*high);
  }
  const names=biomes.map(b=>b.key);
  function recipeAt(x,y,rand){
    if(shoreline(y)-x<118)return recipes.coast;
    const alpine=alpineCover(x,y);
    if(alpine>0&&rand(0,1)<alpine)
      return rangeHeight(x,y)<179?recipes.pasture:recipes.alpine;
    const cover=highlandForest(x,y);
    if(cover>0&&rand(0,1)<cover)return recipes.forest;
    if(rangeHeight(x,y)>55)return recipes.pasture;
    const {weights}=biome(x,y);
    // Pick by weight, so neighbouring biomes interleave along their border.
    let pick=rand(0,1),i=0;
    while(i<weights.length-1&&(pick-=weights[i])>0)i++;
    return recipes[names[i]];
  }
  // Bedrock follows the dominant regional formation. Plants can mingle
  // freely across the same boundary without randomising the local rock.
  function bedrock(x,y){
    if(rangeHeight(x,y)>0||highlandForest(x,y)>.4)return 'Granite';
    if(route?.sandstone?.rockDistance(x,y)<48||route?.talus?.nearby(x,y).length)return 'Red';
    const {index}=biome(x,y);
    return index===biomeIndex.badlands||index===biomeIndex.desert||index===biomeIndex.savanna?'Red':'Granite';
  }
  function submerged(x,y){
    const w=route?.hydrology;
    if(!w?.waterAt)return false;
    const level=w.waterAt(x,y);
    return level!=null&&level>w.bedAt(x,y);
  }
  function generate(ix,iy){
    const rand=random(cellSeed(ix,iy)),big=[],small=[],obstacles=[],ox=ix*wildCell,oy=iy*wildCell;
    const cx=ox+wildCell/2,cy=oy+wildCell/2;
    function put(list,name,x,y,size,isSmall,rock){
      if(name==='outcropRed'||name==='outcropGranite')name='outcrop'+(rock??bedrock(x,y));
      if(name==='boulderRed'||name==='boulderGranite')name='boulder'+(rock??bedrock(x,y));
      const made=models[name];
      if(!made||route?.plantable&&!route.plantable(x,y)||submerged(x,y)||roadEdge(x,y)<=(isSmall?0:wildRadius(name,size)))return;
      const t=wildInstance(made,name,x,y,surface(x,y),size,isSmall,rand,slopes);
      if(name==='fallenSpruce'){
        // Solid along its whole length: the root plate and the trunk (modelled 10 m, lying along its own x).
        for(const d of [.03,.2,.34,.48,.62,.76])obstacles.push({x:x+t.c*d*size,y:y+t.s*d*size,r:(d<.1?.55:.3)*t.scale,bottom:t.z,top:t.z+(d<.1?1.5:.6)*t.scale});
      }else if(t.tint>0)obstacles.push({x,y,r:wildRadius(name,size),name,size,bottom:t.z,top:t.z+wildHeight(name,size)});
      list.push(t);
    }
    // Fragments fan out downhill from a common exposure of bedrock.
    if(rand(0,1)<.035&&wildness(cx,cy)>.95&&shoreline(cy)-cx>150){
      const rock=bedrock(cx,cy),[gx,gy]=slopes(cx,cy);
      const a=Math.hypot(gx,gy)>.02?Math.atan2(-gy,-gx):rand(0,TAU);
      const c=Math.cos(a),s=Math.sin(a),x=cx-4*c,y=cy-4*s;
      const place=(type,d,w,size)=>put(big,type+rock,x+c*d-s*w,y+s*d+c*w,size,false,rock);
      place('outcrop',0,0,rand(3.3,4.7));
      place('outcrop',rand(2,5),rand(3,5)*(rand(0,1)<.5?-1:1),rand(1.7,2.8));
      const count=Math.floor(rand(7,14));
      for(let i=0;i<count;i++){
        const d=rand(3,18);
        place('boulder',d,rand(-1,1)*(2+.38*d),rand(.58,1.14)*(2.6-.11*d));
      }
    }
    const fragments=obstacles.length;
    for(const [list,points,isSmall,limit] of [[big,8,false,wildLimits.big],[small,16,true,wildLimits.small]]){
      const pitch=wildCell/points;
      // Interleave rows so reaching the instance limit in dense stands
      // does not leave a bare strip along one edge of every cell.
      const dense=highlandForest(cx,cy)>0||woodland(cx,cy)>.3;
      for(let row=0;row<points;row++)for(let i=0;i<points;i++){
        const j=dense?(row*5+i*3)%points:row;
        const jx=rand(.08,.92),jy=rand(.08,.92),dice=rand(0,1),size=rand(0,1),keep=rand(0,1);
        const recipe=recipeAt(ox+(i+.5)*pitch,oy+(j+.5)*pitch,rand);
        const x=ox+(i+jx)*pitch,y=oy+(j+jy)*pitch;
        if(list.length>=limit||keep>wildness(x,y))continue;
        if(fragments&&obstacles.some((o,k)=>k<fragments&&(x-o.x)**2+(y-o.y)**2<o.r*o.r))continue;
        // Bedrock shows in places, with open ground between.
        const grouped=.25+2.6*smooth((noise(x/85,y/85,5)-.52)/.16);
        let chance=dice,gradient=null;
        const slope=()=>gradient??=slopes(x,y);
        for(const [name,odds,low,high,prefer] of isSmall?recipe.small:recipe.big){
          chance-=odds*(name.startsWith('outcrop')?grouped:1)*(prefer?preference(prefer,x,y,slope):1);
          if(chance<0){put(list,name,x,y,low+(high-low)*size*size,isSmall);break}
        }
      }
    }
    const made={ix,iy,big,small,obstacles};
    if(route?.impacts?.rebuilding){
      made.base={big:big.length,small:small.length};
      made.sites=wildSites(made,species,slopes,bare(cx,cy));
      made.base.solid=made.obstacles.length;
      grow(made);
    }
    return made;
  }
  // Reconstruct successive generations from a clock and the local seed
  // sources. Unvisited country costs nothing. New plants use spare slots
  // only, never displacing the original biome or enlarging its GPU buffers.
  const species=new Map();
  for(const [name,ids] of Object.entries(models))for(const id of ids)species.set(id,name);
  function unsuitable(x,y){
    const wet=route.hydrology?.waterAt?submerged(x,y):
      route.tsunami?.levelAt(x,y)!=null||route.inlandWater?.(x,y)?.depth>0;
    return route.fire?.active&&route.fire.charAt(x,y)||wet||Math.abs(route.lava?.height(x,y)??0)>.05||
      route.impacts.active&&route.impacts.clears(x,y);
  }
  function seed(c,slot,small,now){
    const kind=small?'small':'big',list=c[kind],count=c.base[kind];
    if(!count||list.length>=wildLimits[kind])return;
    const h=cellSeed(c.ix,c.iy)^Math.imul(slot+1,174763);
    const cycle=small?3600:14400,age=now-random(h)(30,small?600:1800);
    if(age<0)return;
    const phase=age%cycle/cycle;
    if(phase>.98)return;
    const rand=random(h^Math.imul(1+Math.floor(age/cycle),0x9e3779b9));
    const index=Math.floor(rand(0,count)),parent=list[index],name=species.get(parent.model);
    const site=c.sites[index+(small?c.base.big:0)];
    // Maturity is checked at seed release, not each time the offspring
    // are streamed. A parent ageing later cannot shrink its offspring.
    if(!site||!name||!small&&!tall.has(name)||!canSeed(site,now-phase*cycle)||unsuitable(parent.x,parent.y))return;
    const size=site.scale*(small?1:10)*rand(.72,1.08);
    for(let i=0;i<4;i++){
      const a=rand(0,TAU),r=small?rand(1.3,6):rand(4,14);
      const x=parent.x+r*Math.cos(a),y=parent.y+r*Math.sin(a);
      const u=x-c.ix*wildCell,v=y-c.iy*wildCell;
      if(Math.min(u,v,wildCell-u,wildCell-v)<(small?.6:2)||wildness(x,y)<.85)continue;
      if(route?.plantable&&!route.plantable(x,y)||roadEdge(x,y)<=(small?0:wildRadius(name,size)))continue;
      if(c.big.some(t=>Math.hypot(t.x-x,t.y-y)<(small?1.4:4))||
         small&&list.some(t=>Math.hypot(t.x-x,t.y-y)<1.2))continue;
      if(Math.hypot(...slopes(x,y))>.65||unsuitable(x,y))continue;
      const grown=.06+.94*smooth(phase/(small?.25:.45));
      const decay=smooth((phase-.84)/.14),height=size*grown*(1-.96*decay);
      const type=!small&&phase>.84&&models.deadTree?'deadTree':name;
      const t=wildInstance(models[type],type,x,y,surface(x,y),height,small,rand,slopes);
      t.tint*=1-.35*smooth((phase-.72)/.18);
      if(!small){
        if(height<2)t.tint=-Math.abs(t.tint);
        else if(t.tint>0)c.obstacles.push({x,y,r:wildRadius(type,height),name:type,size:height,bottom:t.z,top:t.z+height});
      }
      list.push(t);
      return;
    }
  }
  function grow(c){
    if(!c.base)return;
    const now=route.impacts.rebuilding.time;
    // Stagger the updates. Physics and graphics ask for the same generation.
    const tick=Math.floor((now+(cellSeed(c.ix,c.iy)%30))/30);
    if(c.tick===tick&&c.habitat===route.hydrology?.cycle)return;
    c.habitat=route.hydrology?.cycle;c.packedTick=null;
    c.tick=tick;
    c.big.length=c.base.big;c.small.length=c.base.small;c.obstacles.length=c.base.solid;
    const t=Math.max(0,30*tick-cellSeed(c.ix,c.iy)%30);
    growWild(c,t,route.fire,route.hydrology);
    seed(c,0,false,t);seed(c,1,true,t);seed(c,2,true,t);
  }
  // Recently used cells, so the renderer and the physics share their work.
  const cache=new Map();
  function cell(ix,iy){
    const key=ix+','+iy;
    let made=cache.get(key);
    if(made){cache.delete(key);cache.set(key,made);grow(made);return made}
    made=generate(ix,iy);
    cache.set(key,made);
    if(cache.size>700)cache.delete(cache.keys().next().value);
    return made;
  }
  // Calls visit(obstacle) for every solid foot within `reach` metres of (x,y).
  function obstaclesNear(x,y,reach,visit){
    for(let iy=Math.floor((y-reach)/wildCell);iy<=Math.floor((y+reach)/wildCell);iy++)
      for(let ix=Math.floor((x-reach)/wildCell);ix<=Math.floor((x+reach)/wildCell);ix++)
        for(const o of cell(ix,iy).obstacles)if(Math.abs(o.x-x)<reach+o.r&&Math.abs(o.y-y)<reach+o.r)visit(o);
  }
  return {cell,grow,bedrock,wildness,place,soil,bare,obstaclesNear,roadDistance,biome,models};
}
export {biomeIndex};
