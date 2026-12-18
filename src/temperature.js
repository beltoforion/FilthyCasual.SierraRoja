import {makeSnowLight} from './snow-light.js';
import {noonElevation,sunVector} from './lighting.js';
import {mmPerHour,lapse,seaLevel,cloudShade} from './water-air.js';

export function outsideTemperature(x,y,z,weather={},cooling=0){
  return seaLevel(weather)-lapse*z-Math.max(cooling,weather.storm?5:5*cloudShade(x,y,weather.foot));
}

// Only the vent and the existing lists of moving and cooling lava supply
// heat. Project each source onto the four surrounding hydrology samples.
// Taking the maximum keeps the temperature independent of lava resolution.
function makeGroundHeat({nx,ny,x0,y0,dx},lava){
  const heat=new Float32Array(nx*ny),vent=lava?.uniform?.vent;
  const crater=[];
  if(vent){
    const radius=1.6*lava.radius;
    const u=(vent[0]-x0)/dx,v=(vent[1]-y0)/dx,r=radius/dx;
    for(let j=Math.max(0,Math.ceil(v-r));j<=Math.min(ny-1,v+r);j++)
      for(let i=Math.max(0,Math.ceil(u-r));i<=Math.min(nx-1,u+r);i++){
        const f=1-((u-i)**2+(v-j)**2)/(r*r);
        if(f>0)crater.push([i+j*nx,f*f]);
      }
  }
  const map=lava?.map;
  function deposit(c){
    const u=(map.x0+(c%map.n+.5)*map.cell-x0)/dx;
    const v=(map.y0+(Math.floor(c/map.n)+.5)*map.cell-y0)/dx;
    const i=Math.floor(u),j=Math.floor(v);
    if(i<0||j<0||i+1>=nx||j+1>=ny)return;
    const k=j*nx+i,a=u-i,b=v-j,t=map.heat[c]*800;
    heat[k]=Math.max(heat[k],t*(1-a)*(1-b));
    heat[k+1]=Math.max(heat[k+1],t*a*(1-b));
    heat[k+nx]=Math.max(heat[k+nx],t*(1-a)*b);
    heat[k+nx+1]=Math.max(heat[k+nx+1],t*a*b);
  }
  let hot=false;
  function update(){
    if(hot)heat.fill(0);
    hot=!!map?.glowing;
    for(const [k,f] of crater)heat[k]=(lava.erupting?140:32)*f;
    if(!hot)return;
    for(let i=0;i<map.flowing;i++)deposit(map.liveCell(i));
    for(let i=0;i<map.cooling;i++)deposit(map.coolCell(i));
  }
  return {heat,update};
}

export function makeTemperature(flow,air,lava,route){
  const {bed}=flow;
  const direct=makeSnowLight(flow,route);
  const ground=makeGroundHeat(flow,lava),{heat}=ground;
  const {shade}=air;
  let base=0,sunlight=0,sx=0,sy=0,sz=0,heatReady=false;
  function* update(weather,pack){
    [sx,sy,sz]=sunVector(weather.sunAzimuth??340,weather.sunElevation??noonElevation);
    base=seaLevel(weather);
    sunlight=weather.night||weather.snow||weather.storm||sz<=0?0:Math.min(1,4*sz);
    heatReady=false;
    if(sunlight&&pack)yield* direct.update(sx,sy,sz);
    else sunlight=0;
  }
  // Phase depends on the air alone. Snow can fall onto a hot lava flow.
  const airAt=k=>base-lapse*bed[k]-air.cooling[air.tiles[k]];
  function groundTemperature(k){
    if(!heatReady){ground.update();heatReady=true}
    const cloud=shade[air.tiles[k]];
    return airAt(k)+heat[k]+24*sunlight*(1-cloud)*direct.light[k];
  }
  function thaw(k){
    const t=groundTemperature(k);
    if(t<=0)return 0;
    // Meltwater in metres per second. Hot rock conducts heat directly into
    // the pack, including during fresh snowfall and after a flow solidifies.
    return mmPerHour*t*(.042+.022*heat[k]);
  }
  return {update,airAt,groundTemperature,thaw,invalidate:direct.invalidate};
}
