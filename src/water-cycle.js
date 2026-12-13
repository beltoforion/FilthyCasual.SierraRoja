import {advanceDrought} from './bank-habitat.js';
import {makeWaterAir} from './water-air.js';

// The same depths and velocities serve both fast gravity waves and slow
// runoff. In quiet weather the inertia-free limit needs only one step/s.
// Perennial channels have a supplied base flow. Only excess storage can
// drain out of them. The sea is an open boundary in the slow regime.
export function makeWaterCycle(flow,{reserve,marine,permeability}){
  const {bed,depth,vx,vy,nx,ny,dx}=flow,n=depth.length;
  const field=()=>new Float32Array(n);
  const wetTime=field(),quietTime=field(),soil=field(),delta=field(),snow=field();
  const marshAge=field(),marshStage=field();
  const air=makeWaterAir(flow);
  // Fluxes across the model boundary, in cell-metres. Multiplying by
  // dx² gives cubic metres. Phase changes are internal transfers.
  const budget={precipitation:0,groundwater:0,ocean:0,springs:0};
  // Compressed weather time for gameplay. All rates in metres per game
  // second. A prolonged thunderstorm can saturate even permeable soil.
  function weather(dt,forcing={}){
    const {storm,snow:freezing,night}=forcing;
    air.advance(dt,forcing);
    const evap=freezing ? 0 : night ? .00014 : .00035;
    let wet=false,precipitation=0,groundwater=0,ocean=0;
    for(let k=0;k<n;k++){
      const tile=air.tiles[k],input=air.external[tile]+air.rain[tile];
      precipitation+=air.external[tile];
      if(marine[k]){
        // In the open sea the reservoir replenishes evaporation and
        // absorbs precipitation without changing the mean boundary level.
        const moisture=depth[k]>.04?evap*dt*.36:0;
        air.vapour[tile]+=moisture;ocean+=input-moisture;
        continue;
      }
      let h=Math.max(0,depth[k]-reserve[k]);
      if(h===0&&!input&&!soil[k]&&!snow[k]&&!wetTime[k]&&!quietTime[k]&&!reserve[k])continue;
      if(freezing)snow[k]+=input;
      else h+=input;
      // The pack stores water equivalent, not visual snow thickness.
      // Rain on snow and warm daylight release meltwater more rapidly.
      const melt=freezing?0:Math.min(snow[k],dt*(storm ? .0014 : night ? .00026 : .00094));
      snow[k]-=melt;h+=melt;
      const capacity=.018+.035*permeability[k];
      const infiltration=Math.min(h,Math.max(0,capacity-soil[k]),dt*(.00035+.00165*permeability[k]));
      soil[k]+=infiltration;h-=infiltration;
      const drainage=Math.min(soil[k],dt*.00012);
      soil[k]-=drainage;groundwater+=drainage;
      const demand=evap*dt*(storm ? .08 : 1);
      const surfaceLoss=Math.min(h,demand);
      const soilLoss=Math.min(soil[k],(demand-surfaceLoss)*.22);
      h-=surfaceLoss;soil[k]-=soilLoss;
      air.vapour[tile]+=surfaceLoss+soilLoss;
      depth[k]=reserve[k]+h;
      if(h>.001)wet=true;
    }
    budget.precipitation+=precipitation;budget.groundwater+=groundwater;budget.ocean+=ocean;
    return wet;
  }

  // At most a fifth of the donor's available column per face. Equal
  // opposite transfers cannot make even a four-way outlet go negative.
  function face(i,j,velocity){
    const slope=bed[i]+depth[i]-bed[j]-depth[j];
    const a=slope>0?i:j,b=slope>0?j:i;
    const available=depth[a]-reserve[a];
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
      if(i+1<nx)face(k,k+1,vx);
      if(j+1<ny)face(k,k+nx,vy);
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
