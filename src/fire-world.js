// The wildfire in the world of Splatdrive: what burns where, the weather the fire
// burns in, and the ways it starts (the Fire button, lightning, a meteor's crater).
// fire.js knows nothing of the world; this module asks the world for it.
import {inlandWater} from './waters.js';
import {makeFireMap,fuelIndex,fuels,fireCell,energies} from './fire.js';
import {makeFirePool} from './fire-pool.js';
import {mapBox} from './meteor.js';
import {zoneAt} from './zones.js';
import {fieldAt} from './farmland.js';
import {suppliedDepth} from './water-boundary.js';
import {townGravel} from './regions.js';
import {slopes} from './world.js';
import {townscapePaving} from './townscape.js';
import {cliffBare} from './cliffs.js';
import {duneCover} from './dunes.js';
import {windAt,bearing,bearingName} from './compass.js';
import {lightning} from './weather.js';
import {dryingTime} from './showers.js';
import {trackCell,trackTile} from './tracks.js';
import {volcanoFloorMoisture} from './volcano.js';

const F=fuelIndex;
// Fuel by zone (zones.js). Open fields are named by their crop below.
const zoneFuel={town:0,volcano:0,yosemite:F.conifer,shrine:F.wet,castle:F.brush,maples:F.broadleaf,cliffs:F.sparse,birchBog:F.wet,
  coast:F.sparse,wildCoast:F.sparse,farmland:F.grass,cortijo:F.grass,olives:F.brush,pinar:F.conifer,dunes:0,mesas:F.sparse,arch:F.sparse,tornado:F.grass,
  pines:F.conifer,badlands:F.sparse,savanna:F.grass,lavender:F.brush,blossom:F.broadleaf,autumn:F.broadleaf,snow:0,desert:F.sparse};
// Ripe grain, hay, sunflowers and maize burn fast; vines and lavender like brush; green cabbage hardly.
const cropFuel={sunflower:F.crop,corn:F.crop,lavender:F.brush,wheat:F.crop,vine:F.brush,cabbage:F.wet,hay:F.crop,barley:F.crop,rye:F.crop,rapeseed:F.crop};
// Sparse fuel stands in patches with bare ground between: the share of the ground that carries any.
const sparseCover={cliffs:.5,coast:.45,wildCoast:.45,mesas:.42,arch:.36,badlands:.26,desert:.40};
const hash=(a,b)=>{
  let h=Math.imul(a,374761393)^Math.imul(b+1,668265263);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
};
function patch(x,y,size){
  const u=x/size,v=y/size,a=Math.floor(u),b=Math.floor(v),fx=u-a,fy=v-b,sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);
  return (hash(a,b)*(1-sx)+hash(a+1,b)*sx)*(1-sy)+(hash(a,b+1)*(1-sx)+hash(a+1,b+1)*sx)*sy;
}

// The fuel of the 2 m cell around (x,y): an index into fuels (fire.js), 0 where nothing burns.
// Roads, paving, buildings, water, steep rock, crater bowls, the tornado's bare
// track, ground the player's car has flattened and cooled lava carry none: they are firebreaks.
function submerged(w,x,y){
  const level=w.waterAt(x,y);
  return level!=null&&level>w.bedAt(x,y)+.005;
}
export function worldFuel(route,tracks=null){
  let shelters=null,shelterGrid=null;
  // Roofs by 32 m cell, built when the first fire needs them (the town exists by then).
  function underRoof(x,y){
    const list=route.rainShelters;
    if(!list)return false;
    if(list!==shelters||!shelterGrid){
      shelters=list;shelterGrid=new Map();
      for(const box of list)for(let j=Math.floor(box[1]/32);j<=Math.floor(box[3]/32);j++)for(let i=Math.floor(box[0]/32);i<=Math.floor(box[2]/32);i++){
        const k=i+','+j;
        if(!shelterGrid.has(k))shelterGrid.set(k,[]);
        shelterGrid.get(k).push(box);
      }
    }
    const here=shelterGrid.get(Math.floor(x/32)+','+Math.floor(y/32));
    return !!here&&here.some(b=>x>b[0]-1&&x<b[2]+1&&y>b[1]-1&&y<b[3]+1);
  }
  // The share of the cell the car has driven flat or worn into ruts (tracks.js, 25 cm cells).
  function flattened(x,y){
    if(!tracks?.tiles.size)return 0;
    const half=fireCell/2,i0=Math.floor((x-half)/trackCell),j0=Math.floor((y-half)/trackCell),n=Math.round(fireCell/trackCell);
    let flat=0;
    for(let j=j0;j<j0+n;j++)for(let i=i0;i<i0+n;i++){
      const tx=Math.floor(i/trackTile),ty=Math.floor(j/trackTile),t=tracks.tileAt(tx,ty);
      if(!t)continue;
      const k=(j-ty*trackTile)*trackTile+(i-tx*trackTile);
      if(t.bend[k]>110||t.data[k]>70)flat++;
    }
    return flat/(n*n);
  }
  return function fuelOf(x,y){
    if(route.pavementDistance(x,y)<=0)return 0;
    if(Math.max(townGravel(x,y),townscapePaving(x,y),route.yosemitePaved?.(x,y)??0,route.shrine?.gravel(x,y)??0,cliffBare(x,y),
      route.castle?.paving(x,y)??0,route.rockBare?.(x,y)??0)>.5)return 0;
    if(underRoof(x,y))return 0;
    const w=route.hydrology;
    let reeds=false;
    if(w?.waterAt){
      if(submerged(w,x,y))return 0;
      reeds=w.dampAt?.(x,y)>.4;
    }else{
      // Before the solver is attached, sample the initial water bodies.
      const water=route.inlandWater??inlandWater;
      if(route.water?.(x,y)||route.waters?.some(body=>body(x,y)!=null)||
          route.ground&&suppliedDepth(route.ground,x,y)>0)return 0;
      if(water(x,y)||water(x+3,y)||water(x-3,y)||water(x,y+3)||water(x,y-3))return 0;
      reeds=!!(water(x+8,y)||water(x-8,y)||water(x,y+8)||water(x,y-8));
    }
    const [gx,gy]=slopes(x,y);
    if(Math.hypot(gx,gy)>1.1)return 0;
    const impacts=route.impacts;
    if(impacts?.active&&(impacts.height(x,y)<-.25||impacts.blastAt(x,y)>.93||impacts.gustAt(x,y).scour>.55))return 0;
    if(flattened(x,y)>.55)return 0;
    // On a cooled lava field nothing grows (eruption.js); molten lava sets alight what it covers.
    const lava=route.lava;
    if(lava?.map.active&&lava.height(x,y)>.3&&!lava.molten(x,y))return 0;
    const zone=zoneAt(x,y,route.wilds);
    let fuel=zoneFuel[zone.key]??F.sparse;
    // A field burns as its crop, in whatever zone it lies.
    {const field=fieldAt(x,y);if(field)fuel=cropFuel[field.crop]??F.crop}
    if(zone.key==='dunes')fuel=duneCover(x,y)>.55?F.sparse:0;
    if(zone.key==='yosemite'&&patch(x,y,38)<.36)fuel=F.grass;
    if(fuel===F.sparse&&patch(x,y,5)*.7+hash(Math.floor(x/2),Math.floor(y/2))*.3>(sparseCover[zone.key]??.4))return 0;
    if(reeds&&fuel)fuel=F.wet;
    // Bare and grazed spots some metres across carry nothing: the fire runs round them and leaves green islands.
    if((fuel===F.grass||fuel===F.brush)&&patch(x+91,y-37,7)*.6+patch(x-13,y+55,19)*.4>.76)return 0;
    return fuel;
  };
}

// The ground's own moisture, whatever the weather: the damp floor of the volcano's forest.
export const soilMoisture=(x,y)=>volcanoFloorMoisture(x,y);
// What the world's sources of fire bring (as fire.js, energies): a flame of the Fire button or a
// meteor's hot rim .7; lightning lights a tree even soaked; lava sets alight whatever it covers;
// a volcano's bomb, a clot of hot lava in the litter, does where the ground is not too damp.
export const igniters={...energies,lightning:1.2,lava:Infinity,bomb:.6};

// The weather as the fire feels it. update() takes the state of the game each frame;
// the fire asks wind, moisture and slope where and when it needs them.
export function makeFireWeather(route){
  // wind: a wind given from outside ([x,y] m/s) in place of the weather's (bench, tests).
  const state={weather:'day',supercell:false,foot:null,seconds:0,showers:null,showersOn:true,wind:null};
  // How wet the land is after a thunderstorm (dries like the roads, showers.js).
  let soaked=0;
  // The fire asks wind and slope for every burning cell. Both are kept per patch of land
  // (16 m for the wind, for a second; 4 m for the slope, for good) in tables of fixed
  // size, and handed out in one array each: nothing is built per cell.
  const slots=4096,windKey=new Int32Array(slots).fill(0x7FFFFFFF),windAge=new Float32Array(slots),windXY=new Float32Array(2*slots),windOut=[0,0];
  const slopeKey=new Int32Array(slots).fill(0x7FFFFFFF),slopeXY=new Float32Array(2*slots),slopeOut=[0,0];
  let now=0;
  const weather={snow:0,dry:1,rain:0,
    snowAt(x,y){return route.hydrology?.cycle?route.hydrology.snowAt(x,y):weather.snow},
    // What the game's wind is in m/s: the drift of the clouds, the slant of the rain, the tornado's pull.
    wind(x,y){
      if(state.wind)return state.wind;
      const i=Math.floor(x/16),j=Math.floor(y/16),key=(i&0xFFFF)<<16|j&0xFFFF,slot=(Math.imul(i,73856093)^Math.imul(j,19349663))&(slots-1);
      if(windKey[slot]!==key||now-windAge[slot]>1||now<windAge[slot]){
        const w=route.disasters?.sandWind(x,y)??windAt(state.weather,state.supercell,(i+.5)*16,(j+.5)*16,state.foot??undefined),k=w.source==='tornado'?3.2:1;
        windKey[slot]=key;windAge[slot]=now;windXY[2*slot]=w.to[0]*k;windXY[2*slot+1]=w.to[1]*k;
      }
      windOut[0]=windXY[2*slot];windOut[1]=windXY[2*slot+1];
      return windOut;
    },
    // 0 dry .. 1 soaked: rain falling now, ground still wet from a shower or the last storm,
    // or a soil damp of its own (soilMoisture). Every ignition is measured against it by its
    // energy (fire.js, energies; igniters below).
    moist(x,y){
      if(state.weather==='storm')return 1;
      if(route.hydrology?.waterAt?submerged(route.hydrology,x,y):route.hydrology?.levelAt(x,y)!=null)return 1;
      let m=Math.max(.8*soaked,soilMoisture(x,y),route.hydrology?.dampAt(x,y)??0);
      const map=state.showers;
      if(map&&state.showersOn&&(state.weather==='day'||state.weather==='night'))
        m=Math.max(m,map.rain(x,y,state.seconds),.75*map.wetness(x,y,state.seconds));
      return Math.min(1,m);
    },
    rainAt(x,y){
      if(route.hydrology?.snowingAt?.(x,y))return 0;
      if(state.weather==='storm')return 1;
      const map=state.showers;
      const local=map&&state.showersOn&&(state.weather==='day'||state.weather==='night')?map.rain(x,y,state.seconds):0;
      return Math.max(local,route.hydrology?.rainAt(x,y)??0);
    },
    slope(x,y){
      const i=Math.floor(x/4),j=Math.floor(y/4),key=(i&0xFFFF)<<16|j&0xFFFF,slot=(Math.imul(i,73856093)^Math.imul(j,19349663))&(slots-1);
      if(slopeKey[slot]!==key){const g=slopes((i+.5)*4,(j+.5)*4);slopeKey[slot]=key;slopeXY[2*slot]=g[0];slopeXY[2*slot+1]=g[1]}
      slopeOut[0]=slopeXY[2*slot];slopeOut[1]=slopeXY[2*slot+1];
      return slopeOut;
    },
    // game: {weather, supercell, foot, seconds (the shader's clock, for the showers), showers
    // (the renderer's shower map), showersOn, snowCover, sunElevation [degrees]}.
    update(dt,game){
      // Another weather, the tornado coming or going: the wind kept from before is old at once.
      now+=game.weather!==state.weather||!!game.supercell!==!!state.supercell||game.wind!==undefined&&game.wind!==state.wind?2+dt:dt;
      Object.assign(state,game);
      const storm=state.weather==='storm';
      soaked=storm?Math.min(1,soaked+dt/25):soaked*Math.exp(-dt/dryingTime);
      weather.rain=storm?1:0;
      weather.snow=game.snowCover??0;
      // A dry sunny afternoon burns best; the night air is damp, a thunderstorm's more so.
      const sun=Math.min(1,Math.max(0,((game.sunElevation??45)-8)/32));
      weather.dry=storm||state.weather==='snow'?.5:game.night||state.weather==='night'?.6:.72+.28*sun;
      return weather;
    },
    get soaked(){return soaked},set soaked(v){soaked=v},state};
  return weather;
}

// The fire of a world: the map over the same rectangle as the impact map, its fuel from
// the world, its weather and its pool of flames and smoke.
export function makeWorldFire(route,{tracks=null}={}){
  const box=mapBox(route,{cell:fireCell});
  const map=makeFireMap(box,worldFuel(route,tracks),{regrow:true,fuelVersion:()=>route.hydrology?.airVersion??0});
  const weather=makeFireWeather(route);
  const pool=makeFirePool(map,{surface:(x,y)=>route.surface(x,y)+(route.impacts?.height(x,y)??0)+(route.lava?.height(x,y)??0)});
  map.weather=weather;
  let lastStrike=-1,wasBurning=false;
  const seenImpacts=new WeakSet(),sootProbe={flame:0,fuel:0,sev:0,since:0,burn:0};
  const nowhere=[0,0,0],poolState={wind:null,rain:0,night:false},ash=[0,0,0];
  const fire=Object.assign(map,{pool,air:weather,igniters,
    // The Fire button: lights the vegetation 30 to 50 m ahead of the car, or the nearest
    // fuel around that place. Returns {x,y,fuel,cells} or a reason: 'snow', 'wet', 'none'.
    lightAhead(vehicle,distance=40){
      const x=vehicle.x+Math.sin(vehicle.angle)*distance,y=vehicle.y+Math.cos(vehicle.angle)*distance;
      if(weather.snowAt(x,y)>=.25)return 'snow';
      const spot=map.fuelNear(x,y,60);
      if(!spot)return 'none';
      if(weather.moist(spot.x,spot.y)>igniters.flame)return 'wet';
      // It starts in one place and grows from there: the cells round it catch some seconds later.
      const cells=map.ignite(spot.x,spot.y,3.2,weather,1.5);
      return cells?{...spot,cells,name:fuels[spot.fuel].name}:'wet';
    },
    // One frame: the weather, the spread (at most `budget` cells), the glow, the pool.
    // game: as for makeFireWeather().update, and eye (the camera) and night.
    frame(dt,game,budget=600){
      weather.update(dt,game);
      // The same clock ages the scars. With an empty wheel step only checks one block.
      if(map.active||map.waiting||map.clock<map.warmUntil)map.step(dt,weather,budget);
      map.light(dt);
      const eye=game.eye??nowhere;
      poolState.wind=weather.wind(eye[0],eye[1]);poolState.rain=weather.rainAt(eye[0],eye[1]);poolState.night=!!game.night;
      // The player must see it catch at once: the pool looks at the fire again in the frame it was lit.
      if(map.burning&&!wasBurning)pool.look();
      wasBurning=map.burning>0;
      pool.step(dt,eye,poolState);
      // Lightning in a thunderstorm now and then sets a tree alight; the rain keeps it from running.
      if(game.weather==='storm'){
        const strike=lightning(game.seconds,eye[0],eye[1]);
        if(strike.cycle!==lastStrike&&game.seconds>=strike.start){
          lastStrike=strike.cycle;
          if(hash(strike.cycle,91)<.4)fire.strike(strike.position[0],strike.position[1]);
        }
      }
      if(route.impacts)fire.craters(route.impacts,game.seconds);
    },
    // Lightning strikes at (x,y): the nearest fuel within 12 m catches fire even in the rain
    // (a single tree burns: its energy); whether it spreads is up to the weather.
    strike(x,y){
      const spot=map.fuelNear(x,y,12);
      return spot?map.ignite(spot.x,spot.y,2.4,weather,1.5,igniters.lightning):0;
    },
    // A meteor has struck: the hot rim of its crater sets the vegetation round it alight.
    // Craters brought back from the store (their time lies far in the past) light nothing.
    craters(impacts,now){
      for(const impact of impacts.impacts){
        if(seenImpacts.has(impact))continue;
        if(now<impact.t+.6)continue;
        seenImpacts.add(impact);
        if(now-impact.t>30)continue;
        fire.blast(impact.x,impact.y,impact.r);
      }
    },
    blast(x,y,r){
      let lit=0;
      map.refuel(x,y,3*r);
      for(let k=0;k<14;k++){
        const a=k/14*2*Math.PI+hash(k,Math.round(x)),d=r*(1.5+.9*hash(k+7,Math.round(y)));
        lit+=map.ignite(x+Math.cos(a)*d,y+Math.sin(a)*d,2.2,weather);
      }
      return lit;
    },
    // What the status line says: null, or e.g. "Fire spreading NE · 1.2 ha".
    status(){
      if(!map.burning)return null;
      const [dx,dy]=map.drift,ha=map.burntCells*fireCell*fireCell/10000;
      const size=ha<.1?Math.round(ha*10000)+' m²':ha.toFixed(ha<10?1:0)+' ha';
      // In the rain it only burns down.
      if(weather.rain>.5)return 'Fire dying in the rain · '+size;
      return (Math.hypot(dx,dy)>4?'Fire spreading '+bearingName(bearing(dx,dy)):'Fire burning')+' · '+size;
    },
    // Hook for soot on the car: it gathers while the car is in the flames (vehicle.soot
    // 0..1). The car is not harmed; nothing draws the soot yet.
    soot(vehicle,dt){
      map.probe(vehicle.x,vehicle.y,sootProbe);
      if(sootProbe.flame>.2)vehicle.soot=Math.min(1,(vehicle.soot??0)+.2*dt*sootProbe.flame);
      return vehicle.soot??0;
    },
    // The colour of the dust the wheels raise: grey ash on burnt ground.
    ashTint(x,y,ground){
      if(!map.charAt(x,y))return ground;
      // Ash dust is pale grey (dark it would stand as a black lump behind the car).
      for(let k=0;k<3;k++)ash[k]=ground[k]+(.46-ground[k])*.85;
      return ash;
    }});
  return fire;
}
