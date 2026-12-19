import {noise} from './biomes.js';
import {smooth} from './regions.js';

import {heights} from './alpine-heights.js';

// The folded ridges of the Bernese Alps, in the same height field used by
// the suspension, water and clipmap. Blend the foothills into the local DEM.
const west=-5280,south=-3104,step=6,nx=769,ny=397;
function buildRange(){
  const data=new Float32Array(nx*ny),raw=atob(heights);
  let byte=0;
  for(let j=0;j<ny;j++){
    const v=-south-step*j-1030;
    let h=raw.charCodeAt(byte++)+256*raw.charCodeAt(byte++);
    for(let i=0;i<nx;i++){
      if(i)h+=raw.charCodeAt(byte++)<<24>>24;
      const u=-west-step*i-1230;
      const w=smooth((u+380)/820)*smooth((v+45-.19*u)/380)
        *smooth((4040-u)/810)*smooth((2020-v)/460);
      const z=h*.5*w;
      const bench=smooth((z-91)/36)*(1-smooth((z-142)/36))*smooth((noise(u/266,v/193,366)-.34)/.29);
      data[j*nx+i]=z+(134-z)*bench*.91;
    }
  }
  return data;
}
let samples;
export function rangeHeight(x,y){
  const u=(x-west)/step,v=(y-south)/step;
  if(u<0||v<0||u>=nx-1||v>=ny-1)return 0;
  const h=samples??=buildRange();
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=i+j*nx;
  return (1-b)*((1-a)*h[k]+a*h[k+1])+b*((1-a)*h[k+nx]+a*h[k+nx+1]);
}

// The timberline meanders around sheltered hollows. The near trees and
// the far canopy use the same height and the same breaks in the forest.
export function alpineCover(x,y){
  const z=rangeHeight(x,y);
  return z<65?0:smooth((z-96+67*(noise(x/131,y/118,384)-.5))/45);
}
export function graniteTint(x,y,colour){
  const z=rangeHeight(x,y);
  if(z<=0)return colour;
  const band=noise(x/73,y/62,380),meadow=alpineCover(x,y);
  const treeLine=smooth((z+18*band-9)/49);
  const pasture=[.404,.465,.225],forest=[.135,.207,.142];
  const rock=smooth((z+36*band-160)/65),stone=.33+.16*band+.07*noise(x/14,y/11,381);
  return colour.map((c,i)=>{
    const turf=(forest[i]+(pasture[i]-forest[i])*meadow)*(.88+.25*band);
    return c+((turf+(stone+.012*i-turf)*rock)-c)*treeLine;
  });
}

// Candidate meadow sites for the mountain settlements.
export function* meadowSites(){
  for(let i=nx-5;i>4;i-=4)for(let j=5;j<ny-4;j+=4){
    const x=west+i*step+22*(noise(i,j,395)-.5);
    const y=south+j*step+22*(noise(i,j,396)-.5);
    if(rangeHeight(x,y)<155&&alpineCover(x,y)>.75)yield [x,y];
  }
}
