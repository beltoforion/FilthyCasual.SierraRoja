// One 128 m air column per 8 × 8 terrain samples. Store water as the
// sum of liquid-equivalent metres, including in the partial edge columns.
import {noonElevation} from './lighting.js';
import {gloomAt,tornadoSite} from './supercell.js';

export const airTileSide=8,cumulusWind=[2.85,.88],stormWind=[.80,.31];
export const dryingTime=150;
export const mmPerHour=1/3600000,stormRain=36*mmPerHour,showerRain=12*mmPerHour;
const snowfall=3.6*mmPerHour;
export const snowCoverage=pack=>Math.sqrt(Math.min(1,Math.max(0,pack)/(180*snowfall)));
export const rainStrength=rate=>Math.min(1,rate/stormRain);
const unit=v=>Math.min(1,Math.max(0,v));

// Compressed mountain climate, degrees Celsius. The same lapse rate and
// cloud cooling determine air saturation, the HUD and precipitation phase.
export const lapse=.035;
export function seaLevel({snow,night,storm,clear,sunElevation=noonElevation}){
  if(snow)return night?-7:-3;
  if(storm)return night?7:10;
  return night?5:10+12*Math.max(0,Math.sin(sunElevation*Math.PI/180))+(clear?2:0);
}
export function cloudShade(x,y,foot){
  return foot?gloomAt(x-foot.x+tornadoSite.x,y-foot.y+tornadoSite.y)*(foot.life??1):0;
}
const noon=seaLevel({});
// The reference column holds 23 mm at noon. Its capacity falls with
// temperature. Rising air therefore sheds water on windward slopes.
const capacity=t=>.023*Math.exp(.061*(t-noon));

export function makeWaterAir({nx,ny,dx,x0,y0,bed,depth}){
  const side=airTileSide,width=Math.ceil(nx/side),height=Math.ceil(ny/side),n=width*height;
  const field=()=>new Float64Array(n);
  const vapour=field(),cloud=field(),scratch=field(),rain=field(),external=field(),rainRate=field();
  const tiles=new Uint16Array(nx*ny),area=field(),altitude=field(),wetCells=field(),hollow=field();
  const cover=field(),fog=field(),shade=field(),cooling=field(),wetness=field();
  for(let j=0,k=0;j<ny;j++)for(let i=0;i<nx;i++,k++){
    const t=tiles[k]=Math.floor(j/side)*width+Math.floor(i/side);
    area[t]++;
    altitude[t]+=Math.max(0,(bed?.[k]??0)+(depth?.[k]??0));
    if(depth?.[k]>.025)wetCells[t]++;
  }
  const water=t=>Math.sqrt(wetCells[t]/area[t]);
  for(let t=0;t<n;t++)altitude[t]/=area[t];
  for(let t=0;t<n;t++){
    const z=altitude[t],i=t%width;
    const around=((i?altitude[t-1]:z)+(i<width-1?altitude[t+1]:z)
      +(altitude[t-width]??z)+(altitude[t+width]??z))/4;
    hollow[t]=unit((around-z)/14);
  }
  // Start new worlds with humid air over open water and in valleys.
  function initialise(){
    for(let t=0;t<n;t++)vapour[t]=area[t]*(.009+.007*water(t)+.0045*hollow[t]);
  }
  // Move a fraction of each column across its east and north faces.
  // Using the actual edge widths preserves uniform humidity and total mass.
  function drift(values,dt){
    const east=cumulusWind[0]*dt/dx,north=cumulusWind[1]*dt/dx;
    scratch.fill(0);
    for(let t=0;t<n;t++){
      const i=t%width,j=Math.floor(t/width);
      const x=values[t]*east/Math.min(side,nx-i*side),y=values[t]*north/Math.min(side,ny-j*side);
      scratch[t]+=values[t]-x-y;
      scratch[i===width-1?t+1-width:t+1]+=x;
      scratch[j===height-1?i:t+width]+=y;
    }
    values.set(scratch);
  }
  function advance(dt,weather){
    const {storm,snow,showers,clear,foot,seconds}=weather,base=seaLevel(weather);
    const cool=unit((16-base)/4),dry=Math.exp(-dt/dryingTime);
    drift(vapour,dt);drift(cloud,dt);
    for(let t=0;t<n;t++){
      const a=area[t],x=x0+((t%width)*side+4)*dx,y=y0+(Math.floor(t/width)*side+4)*dx;
      const front=clear?0:snow?snowfall:storm?stormRain:(showers?.(x,y,seconds)??0)*showerRain;
      const shadow=cloudShade(x,y,foot);
      // A front brings precipitation from outside the local water budget.
      // Cold air collects in hollows. Sunlight evaporates suspended droplets.
      const shelter=Math.max(hollow[t],water(t));
      const humid=unit(((vapour[t]+cloud[t])/a-.004)/.005);
      const pool=clear||storm||snow?0:cool*4*shelter*humid;
      const temp=base-lapse*altitude[t]-5*Math.max(shadow,rainStrength(front))-pool;
      const excess=vapour[t]-capacity(temp)*a;
      const change=clear?-cloud[t]:Math.max(-cloud[t],excess*(excess>0?.22:.025)*dt);
      vapour[t]-=change;cloud[t]+=change;
      const fall=Math.min(cloud[t],Math.max(0,cloud[t]-.010*a)*dt/1800);
      cloud[t]-=fall;rain[t]=fall/a;external[t]=front*dt;
      rainRate[t]=snow||dt<=0?0:front+rain[t]/dt;
      const liquid=cloud[t]/a;
      cover[t]=Math.max(unit(front/showerRain),unit(liquid/.004));
      fog[t]=storm||snow?0:unit(liquid/.0018)*shelter;
      shade[t]=Math.max(shadow,rainStrength(rainRate[t]),.45*cover[t]);
      cooling[t]=5*shade[t]+pool;
      wetness[t]=Math.max(wetness[t]*dry,unit(4*rainRate[t]/showerRain));
    }
  }
  return {advance,initialise,vapour,cloud,rain,external,rainRate,tiles,cover,fog,shade,cooling,wetness,wetCells,width,height};
}
