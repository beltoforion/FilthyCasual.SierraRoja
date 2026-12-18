import {finishSteps} from './engine/steps.js';
import {floodDepth} from './tsunami-flow.js';
import {makeTemperature} from './temperature.js';
import {advanceDrought} from './bank-habitat.js';
import {makeWaterAir,mmPerHour} from './water-air.js';

// All fluxes use simulation time. A warm, clear open-water reference
// of 5.2 mm/day (Lake Mead), with lower demand at night or in a storm.
// At permeability .64, initially dry soil admits ~15 mm/h. Once filled,
// the deeper layer limits seepage to ~14 mm/day (FAO loam ranges).
const mmPerDay=mmPerHour/24;
const evaporation=5.2*mmPerDay,uptake=24*mmPerHour,percolation=34*mmPerDay;

// The same depths and velocities serve both fast gravity waves and slow
// runoff. In quiet weather the inertia-free limit needs only one step/s.
// The channel solver moves in-bank storage. Overbank water can leave
// across any submerged saddle. The sea is an open boundary in the slow regime.
export function makeWaterCycle(flow,{reserve,marine,permeability,lava,route}){
  const {bed,depth,vx,vy,nx,ny,dx}=flow,n=depth.length;
  const field=()=>new Float32Array(n);
  const wetTime=field(),quietTime=field(),soil=new Float64Array(n),delta=field(),snow=new Float64Array(n);
  const marshAge=field(),marshStage=field();
  const air=makeWaterAir(flow),temperature=makeTemperature(flow,air,lava,route);
  let snowPresent=false,snowFalling=false;
  // Fluxes across the model boundary, in cell-metres. Multiplying by
  // dx² gives cubic metres. Phase changes are internal transfers.
  const budget={precipitation:0,groundwater:0,ocean:0,springs:0};
  function weather(dt,forcing){return finishSteps(weatherSteps(dt,forcing))}
  function* weatherSteps(dt,forcing={}){
    const {storm,night}=forcing;
    air.advance(dt,forcing);
    const demand=evaporation*dt*(night ? .4 : 1)*(storm ? .08 : 1);
    yield* temperature.update(forcing,snowPresent);
    // Refresh the open-water fraction during the existing terrain pass.
    // Flooded valleys cool the next air column even after a channel moves.
    air.wetCells.fill(0);
    const state={wet:false,packLeft:false,flakes:false};
    // Keep the numeric loop outside the generator. A full-island thaw
    // can pause between strips when the normal frame budget runs out.
    const strip=32768;
    for(let start=0;start<n;start+=strip){
      if(start)yield;
      applyWeather(start,Math.min(n,start+strip),dt,demand,state);
    }
    snowPresent=state.packLeft;snowFalling=state.flakes;
    return state.wet;
  }
  function applyWeather(start,end,dt,demand,state){
    let packLeft=false,flakes=false,wet=false,precipitation=0,groundwater=0,ocean=0;
    for(let k=start;k<end;k++){
      const tile=air.tiles[k],input=air.external[tile]+air.rain[tile];
      precipitation+=air.external[tile];
      if(depth[k]>.025)air.wetCells[tile]++;
      const frozen=input>0&&temperature.airAt(k)<0;
      const loss=frozen?0:demand;
      if(marine[k]){
        // In the open sea the reservoir replenishes evaporation and
        // absorbs precipitation without changing the mean boundary level.
        const moisture=Math.min(depth[k],loss);
        air.vapour[tile]+=moisture;ocean+=input+snow[k]-moisture;snow[k]=0;
        continue;
      }
      let h=depth[k];
      if(h===0&&!input&&!soil[k]&&!snow[k]&&!wetTime[k]&&!quietTime[k]&&!reserve[k])continue;
      if(frozen){snow[k]+=input;flakes=true}
      else h+=input;
      if(snow[k]>0){
        // Rain washes away 0.6 mm of snow water equivalent per mm of rain,
        // even on frozen ground. Overbank water carries off the entire pack.
        const wash=frozen?0:.6*input;
        const released=h-reserve[k]>floodDepth?snow[k]:Math.min(snow[k],wash+dt*temperature.thaw(k));
        snow[k]-=released;h+=released;
        if(snow[k]>0)packLeft=true;
      }
      const p=permeability[k],capacity=.018+.035*p;
      const infiltration=Math.min(h,Math.max(0,capacity-soil[k]),dt*uptake*p);
      soil[k]+=infiltration;h-=infiltration;
      const drainage=Math.min(soil[k],dt*percolation*p*p);
      soil[k]-=drainage;groundwater+=drainage;
      const surfaceLoss=Math.min(h,loss);
      const soilLoss=Math.min(soil[k],(loss-surfaceLoss)*.22);
      h-=surfaceLoss;soil[k]-=soilLoss;
      air.vapour[tile]+=surfaceLoss+soilLoss;
      // The in-bank reserve only limits lateral runoff. It cannot
      // replenish evaporated water or water absorbed by the bed.
      depth[k]=h;
      if(reserve[k]>h)reserve[k]=h;
      if(h-reserve[k]>.001)wet=true;
    }
    state.packLeft||=packLeft;state.wet||=wet;state.flakes||=flakes;
    budget.precipitation+=precipitation;budget.groundwater+=groundwater;budget.ocean+=ocean;
  }

  // At most a fifth of the donor's available column per face. Equal
  // opposite transfers cannot make even a four-way outlet go negative.
  function face(i,j,velocity,barrier){
    const slope=bed[i]+depth[i]-bed[j]-depth[j];
    const a=slope>0?i:j,b=slope>0?j:i;
    const available=barrier?Math.min(depth[a]-reserve[a],bed[a]+depth[a]-barrier[i]):depth[a]-reserve[a];
    if(available<=0||marine[a])return;
    const drop=Math.abs(slope);
    const q=Math.min(.2*available,.18*drop);
    delta[a]-=q;delta[b]+=q;
    const speed=Math.min(3,dx*q/Math.max(.17,2*depth[a]))*(slope>0?1:-1);
    velocity[a]+=speed;velocity[b]+=speed;
  }
  function runoff(){
    delta.fill(0);vx.fill(0);vy.fill(0);
    for(let j=0,k=0;j<ny;j++)for(let i=0;i<nx;i++,k++){
      if(i+1<nx)face(k,k+1,vx,flow.barriers?.east);
      if(j+1<ny)face(k,k+nx,vy,flow.barriers?.north);
    }
    let wet=false;
    for(let k=0;k<n;k++){
      const remaining=depth[k]+delta[k]-reserve[k];
      // The coast exchanges water with the open sea. Retain the last
      // backwash and let its level relax instead of snapping it to zero.
      const h=marine[k]?remaining*.82:Math.max(0,remaining);
      if(marine[k])budget.ocean+=remaining-h;
      depth[k]=reserve[k]+h;
      if(Math.abs(h)>.001)wet=true;
    }
    return wet;
  }
  function exposure(dt){
    for(let k=0;k<n;k++){
      const h=depth[k];
      if(!wetTime[k]&&!quietTime[k]&&h<=.04)continue;
      // Short floods are survivable. Prolonged root anoxia first removes
      // foliage, then the trunk. Dry soil gradually admits new seedlings.
      const age=wetTime[k];
      // Once dead, a trunk decays even if the pool drains. A negative
      // clock marks recolonisation, so the old tree cannot revive.
      if(age<0)wetTime[k]=h>.08?900:Math.min(0,age+dt);
      else if(age>=900)wetTime[k]=h>.08?900:-900;
      else if(age>=420)wetTime[k]=Math.min(900,age+dt);
      else wetTime[k]=Math.max(0,age+dt*(h>.18?1:h>.08 ? .35 : -.5));
      const sheltered=h>.04&&vx[k]*vx[k]+vy[k]*vy[k]<.12;
      // Remember the occupied band even after the flood drains. A brief
      // puddle never establishes a stand, and swift deep water scours it.
      if(sheltered||quietTime[k]<150||h>.04){
        quietTime[k]=Math.min(900,Math.max(0,quietTime[k]+dt*(sheltered?1:-3)));
      }
      if(quietTime[k]>=150){
        if(sheltered)marshStage[k]=bed[k]+h;
        marshAge[k]=advanceDrought(marshAge[k],dt,h>.04,soil[k]/.045);
      }else marshStage[k]=marshAge[k]=0;
    }
  }
  return {weather,weatherSteps,runoff,exposure,soil,wetTime,quietTime,marshAge,marshStage,snow,air,budget,temperature,
    get snowFalling(){return snowFalling},
    snowingAt(k){
      const t=air.tiles[k];
      return air.external[t]+air.rain[t]>0&&temperature.airAt(k)<0;
    },
    addSnow(k,h){snow[k]+=h;snowPresent=true},
    get snowPresent(){return snowPresent},
    restoreSnow(pack){snow.set(pack);snowPresent=snow.some(h=>h>0)}};
}
