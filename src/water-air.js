// A coarse air column shares the water of 8 x 8 terrain samples. Store
// vapour and condensate as sums of liquid-equivalent metres, including in
// partial edge tiles. Horizontal transport is conservative and periodic,
// like the moving shower field. Preset fronts bring water from outside.
export const airTileSide=8;
// Weather presets supply metres per simulated second. The renderer uses
// the storm rate as its unit of visual intensity, independent of playback.
export const mmPerHour=1/3600000,stormRain=36*mmPerHour;
const showerRain=12*mmPerHour,snowfall=3.6*mmPerHour;
// The stored pack is liquid-equivalent metres. A dusting already covers
// exposed surfaces. Three minutes at the preset rate fills the gaps.
export const snowCoverage=pack=>Math.sqrt(Math.min(1,Math.max(0,pack)/(180*snowfall)));
export const rainStrength=rate=>Math.min(1,rate/stormRain);
export function makeWaterAir({nx,ny,dx,x0,y0}){
  const side=airTileSide,width=Math.ceil(nx/side),height=Math.ceil(ny/side),n=width*height;
  const field=()=>new Float64Array(n);
  const vapour=field(),cloud=field(),scratch=field(),rain=field(),external=field(),rainRate=field();
  const tiles=new Uint16Array(nx*ny),area=field();
  for(let j=0,k=0;j<ny;j++)for(let i=0;i<nx;i++,k++){
    tiles[k]=Math.floor(j/side)*width+Math.floor(i/side);
    area[tiles[k]]++;
  }
  function drift(values,dt){
    const east=2.85*dt/(side*dx),north=.88*dt/(side*dx);
    for(let k=0;k<n;k++){
      const left=k%width?k-1:k+width-1,below=k<width?k+n-width:k-width;
      scratch[k]=values[k]*(1-east-north)+east*values[left]+north*values[below];
    }
    values.set(scratch);
  }
  function advance(dt,{storm,snow,night,showers,clear}){
    let precipitating=false;
    drift(vapour,dt);drift(cloud,dt);
    const saturation=snow ? .009 : night ? .015 : .023;
    for(let k=0;k<n;k++){
      const a=area[k],excess=vapour[k]-saturation*a;
      // Under a dry high, cloud water returns to vapour. Keep that
      // moisture in the cycle so a change of preset conserves mass.
      if(clear){
        vapour[k]+=cloud[k];cloud[k]=rain[k]=external[k]=rainRate[k]=0;
        continue;
      }
      const change=excess>0?excess*.22:Math.max(-cloud[k],excess*.025);
      vapour[k]-=change;cloud[k]+=change;
      // Condensed droplets grow before precipitation begins.
      const fall=Math.min(cloud[k],Math.max(0,cloud[k]-.010*a)*dt/1800);
      cloud[k]-=fall;rain[k]=fall/a;
      const x=x0+((k%width)*side+4)*dx,y=y0+(Math.floor(k/width)*side+4)*dx;
      external[k]=dt*(snow?snowfall:storm?stormRain:(showers?.(x,y)??0)*showerRain);
      if(external[k]+rain[k]>0)precipitating=true;
      // Liquid equivalent for the rain and shower presets. The ground and
      // the eye determine the phase at their own elevation.
      rainRate[k]=snow||dt<=0?0:(rain[k]+external[k])/dt;
    }
    return precipitating;
  }
  const tileCover=t=>Math.min(1,cloud[t]/(area[t]*.012));
  const cover=k=>tileCover(tiles[k]);
  return {advance,vapour,cloud,rain,external,rainRate,tiles,cover,tileCover};
}
