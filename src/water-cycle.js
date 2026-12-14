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
export function makeWaterCycle(flow,{reserve,marine,permeability}){
  const {bed,depth,vx,vy,nx,ny,dx}=flow,n=depth.length;
  const field=()=>new Float32Array(n);
  const wetTime=field(),quietTime=field(),soil=new Float64Array(n),delta=field(),snow=new Float64Array(n);
  const marshAge=field(),marshStage=field();
  const air=makeWaterAir(flow);
  // Fluxes across the model boundary, in cell-metres. Multiplying by
  // dx² gives cubic metres. Phase changes are internal transfers.
  const budget={precipitation:0,groundwater:0,ocean:0,springs:0};
  function weather(dt,forcing={}){
    const {storm,snow:freezing,night}=forcing;
    air.advance(dt,forcing);
    const demand=freezing?0:evaporation*dt*(night ? .4 : 1)*(storm ? .08 : 1);
    const thaw=freezing?0:dt*mmPerHour*(storm?2:night ? .2 : 1);
    let wet=false,precipitation=0,groundwater=0,ocean=0;
    for(let k=0;k<n;k++){
      const tile=air.tiles[k],input=air.external[tile]+air.rain[tile];
      precipitation+=air.external[tile];
      if(marine[k]){
        // In the open sea the reservoir replenishes evaporation and
        // absorbs precipitation without changing the mean boundary level.
        const moisture=Math.min(depth[k],demand);
        air.vapour[tile]+=moisture;ocean+=input-moisture;
        continue;
      }
      let h=depth[k];
      if(h===0&&!input&&!soil[k]&&!snow[k]&&!wetTime[k]&&!quietTime[k]&&!reserve[k])continue;
      if(freezing)snow[k]+=input;
      else h+=input;
      // The pack stores water equivalent, not visual snow thickness.
      // Rain on snow and warm daylight release meltwater more rapidly.
      const melt=Math.min(snow[k],thaw);
      snow[k]-=melt;h+=melt;
      const p=permeability[k],capacity=.018+.035*p;
      const infiltration=Math.min(h,Math.max(0,capacity-soil[k]),dt*uptake*p);
      soil[k]+=infiltration;h-=infiltration;
      const drainage=Math.min(soil[k],dt*percolation*p*p);
      soil[k]-=drainage;groundwater+=drainage;
      const surfaceLoss=Math.min(h,demand);
      const soilLoss=Math.min(soil[k],(demand-surfaceLoss)*.22);
      h-=surfaceLoss;soil[k]-=soilLoss;
      air.vapour[tile]+=surfaceLoss+soilLoss;
      // The in-bank reserve only limits lateral runoff. It cannot
      // replenish evaporated water or water absorbed by the bed.
      depth[k]=h;
      if(reserve[k]>h)reserve[k]=h;
      if(h-reserve[k]>.001)wet=true;
    }
    budget.precipitation+=precipitation;budget.groundwater+=groundwater;budget.ocean+=ocean;
    return wet;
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
  return {weather,runoff,exposure,soil,wetTime,quietTime,marshAge,marshStage,snow,air,budget};
}
