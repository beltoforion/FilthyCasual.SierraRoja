import {clamp,random,rgb,shade} from './cloud.js';
import {smooth} from './regions.js';
import {grid,decimetres,coverage} from './assets/yosemite-elevation.js';
import {valleyTreeCover} from './yosemite-forest.js';
import {approachHeight,approachWeight} from './wawona-relief.js';
import {portalRockWeight,graniteColour,addApproachRocks} from './wawona-granite.js';
import {boreXY,boreLength,tunnelHeading,terrace,createRoadGrade} from './yosemite-road.js';
import {due} from './engine/steps.js';

export const mouth=[-1350,-1010];
function borePose(s,u,angle){
  const [x,y]=boreXY(s,u);return {x,y,angle};
}
export const tunnelView={name:'Tunnel View',type:'Yosemite',...borePose(boreLength-10.9,0,tunnelHeading),color:'#bac7d0'};
export const tunnelPanorama={...borePose(boreLength-8.05,0,tunnelHeading),mode:2,framedView:true};
export const valleyView={...borePose(terrace.end-1.0,terrace.edge-6.1,91*Math.PI/180)};
export const inValley=(x,y)=>x> -1510&&x< -838&&Math.abs(y+1010)<228;

const n=grid.width*grid.height,raw=atob(decimetres),weights=atob(coverage);
const dem=new Float32Array(n),blend=new Float32Array(n);
for(let i=0;i<n;i++){
  const h=.1*(raw.charCodeAt(2*i)+256*raw.charCodeAt(2*i+1));
  const x=grid.x+(i%grid.width)*grid.step,y=grid.y+Math.floor(i/grid.width)*grid.step;
  const r=Math.hypot(x-mouth[0],y-mouth[1]),real=4092.83808*Math.expm1(r/276.33568);
  // Preserve angular relief under radial compression, then exaggerate relief by 1.65.
  dem[i]=24+(h-grid.originElevation)*(r>0?r/real:276.33568/4092.83808)*1.65;
  blend[i]=smooth(weights.charCodeAt(i)/255);
}

function sample(data,x,y){
  const u=(x-grid.x)/grid.step,v=(y-grid.y)/grid.step;
  if(u<0||v<0||u>=grid.width-1||v>=grid.height-1)return 0;
  const i=Math.floor(u),j=Math.floor(v),t=u-i,s=v-j,k=i+j*grid.width;
  const a=data[k]+t*(data[k+1]-data[k]),b=data[k+grid.width]+t*(data[k+grid.width+1]-data[k+grid.width]);
  return a+(b-a)*s;
}
export function valleyCoverage(x,y){return sample(blend,x,y)}
function westernTerrain(x,y,terrain){
  const w=approachWeight(x,y);
  return w>0?terrain+w*(approachHeight(x,y)-terrain):terrain;
}
const roadGrade=createRoadGrade((x,y)=>westernTerrain(x,y,sample(dem,x,y)));
export function valleyTerrain(x,y,original){
  const w=valleyCoverage(x,y);
  const terrain=w>0?original+w*(sample(dem,x,y)-original):original;
  return roadGrade(x,y,westernTerrain(x,y,terrain));
}
export function graniteHeight(x,y,base){return base(x,y)}

// Smooth value noise in three dimensions. Neighbouring terrain splats share
// their tone, so the dense survey reads as one surface instead of scales.
function lattice(i,j,k){
  let h=Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(k,1103515245);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function valueNoise(x,y,z){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
  const f=x-i,g=y-j,e=z-k,u=f*f*(3-2*f),v=g*g*(3-2*g),w=e*e*(3-2*e);
  const mix=(a,b,t)=>a+(b-a)*t,layer=c=>mix(mix(lattice(i,j,c),lattice(i+1,j,c),u),
    mix(lattice(i,j+1,c),lattice(i+1,j+1,c),u),v);
  return mix(layer(k),layer(k+1),w);
}
export const graniteTone=(x,y,z)=>.62*valueNoise(x*.21,y*.21,z*.21)+.38*valueNoise(x*.67+17.3,y*.67,z*.67);

const pale=rgb('bcb6a6'),blue=rgb('687075'),lichen=rgb('9f986b'),floor=rgb('999267'),
  woods=rgb('515c44'),snow=rgb('dae2e3');

export function* addGraniteValley(land,base,route,detail){
  const rnd=random(583022),pitch=grid.step;
  const hs=new Float32Array(n);
  for(let j=0;j<grid.height;j++){if(due())yield;for(let i=0;i<grid.width;i++){
    if(due())yield;
    const k=j*grid.width+i;hs[k]=base(grid.x+i*pitch,grid.y+j*pitch);
  }}
  land.valleyHeights=hs;
  // Gradients at the grid points from central differences. Interpolated across
  // each cell they turn the splats smoothly; the per-cell planes alone left a
  // facet with its own light on every cell, which read as scales on the cliffs.
  const W=grid.width,GX=new Float32Array(n),GY=new Float32Array(n);
  for(let j=0;j<grid.height;j++){if(due())yield;for(let i=0;i<W;i++){
    if(due())yield;
    const k=j*W+i,l=Math.max(0,i-1),r=Math.min(W-1,i+1),d=Math.max(0,j-1),t=Math.min(grid.height-1,j+1);
    GX[k]=(hs[j*W+r]-hs[j*W+l])/((r-l)*pitch);GY[k]=(hs[t*W+i]-hs[d*W+i])/((t-d)*pitch);
  }}
  const corner=(A,k,u,v)=>(1-v)*(A[k]+(A[k+1]-A[k])*u)+v*(A[k+W]+(A[k+W+1]-A[k+W])*u);
  for(let j=1;j<grid.height-1;j++){if(due())yield;for(let i=1;i<grid.width-1;i++){
    if(due())yield;
    const k=j*grid.width+i,w=blend[k];
    if(w<.002)continue;
    const x=grid.x+i*pitch,y=grid.y+j*pitch;
    const za=hs[k],zb=hs[k+1],zc=hs[k+grid.width],zd=hs[k+grid.width+1];
    const portal=portalRockWeight(x,y),near=route.nearest(x,y);
    const closeRoad=near.d<7.5;
    const spacing=1.28-.65*portal,target=closeRoad?3:1;
    // Split only across directions where the surveyed surface actually drops.
    // Neighbouring Gaussian tips then end at the crest, including grazing views.
    const nx=Math.min(20,Math.max(target,Math.ceil(Math.max(Math.abs(za-zb),Math.abs(zc-zd))/spacing)));
    const ny=Math.min(20,Math.max(target,Math.ceil(Math.max(Math.abs(za-zc),Math.abs(zb-zd))/spacing)));
    const dx=pitch/nx,dy=pitch/ny,canopy=valleyTreeCover(x,y);
    for(let b=0;b<ny;b++)for(let a=0;a<nx;a++){
      const u=(a+.5+.32*portal*Math.sin(1.71*k+2.7*a+4.1*b))/nx;
      const v=(b+.5+.32*portal*Math.sin(2.53*k+4.2*a+2.3*b))/ny,px=x+u*pitch,py=y+v*pitch;
      const lo=za+(zb-za)*u,hi=zc+(zd-zc)*u,z=lo+(hi-lo)*v;
      const fx=((1-v)*(zb-za)+v*(zd-zc))/pitch,fy=(hi-lo)/pitch;
      const gx=.35*fx+.65*corner(GX,k,u,v),gy=.35*fy+.65*corner(GY,k,u,v);
      const slope=Math.hypot(gx,gy),rock=smooth((slope-.25)/1.50)*(1-.28*canopy);
      const tone=graniteTone(px,py,z);
      const plates=.50+.24*Math.cos(px*.17-py*.15+z*.051)+.17*Math.sin(z*.26+py*.19)+.30*(tone-.5);
      const varnish=(.5+.5*Math.cos(px*.74+py*.35+.12*Math.sin(z*.4)))**7;
      const quartz=(.5+.5*Math.sin(z*.58-px*.32+.35*Math.cos(py*.55)))**14;
      const grain=(.98+.16*(valueNoise(px*1.7,py*1.7,z*1.7)-.5)+rnd(-.012,.012))*(1-.19*rock*varnish+.12*rock*quartz);
      const cold=smooth((z-76)/24)*(1-.57*smooth((slope-.6)/1.2));
      const col=pale.map((p,c)=>{
        const mineral=blue[c]+(p-blue[c])*plates+.13*(lichen[c]-p)*Math.sin(.19*px+py*.12);
        const soil=floor[c]+(woods[c]-floor[c])*canopy;
        const crag=soil+(mineral-soil)*rock;
        return crag+(snow[c]-crag)*cold;
      });
      // SVD of the two tangent vectors (dx,0,gx*dx) and (0,dy,gy*dy).
      // Isotropic expansion in the steepest direction would enlarge the smaller footprint.
      const aa=dx*dx*(1+gx*gx),bb=dx*dy*gx*gy,cc=dy*dy*(1+gy*gy);
      const theta=.5*Math.atan2(2*bb,aa-cc),long2=.5*(aa+cc+Math.hypot(aa-cc,2*bb));
      const short2=dx*dx*dy*dy*(1+slope*slope)/long2;
      const lx=dx*Math.cos(theta),ly=dy*Math.sin(theta);
      const angle=slope>.0001?Math.atan2(gy,gx)+Math.atan2(ly*gx-lx*gy,(lx*gx+ly*gy)*Math.hypot(1,slope)):theta;
      const verge=closeRoad?smooth((route.nearest(px,py).d-3.68)/.80):1;
      // The dense interior remains optically solid along the data feather:
      // its actual height is already smoothly joined to the neighbouring terrain.
      const density=.997*smooth(w/.24);
      const rockFace=portal*smooth((slope-.16)/.68);
      let pigment=shade(col,grain);
      if(rockFace>.03){
        const c=graniteColour(px,py,z);
        pigment=pigment.map((p,i)=>p+rockFace*(c[i]-p));
        if(near.d>6.5&&rockFace>.22&&detail){
          const n=Math.hypot(gx,gy,1),lip=.055/n;
          detail.patch([px-gx*lip,py-gy*lip,z+lip],[dx,0,fx*dx],[0,dy,fy*dy],c,0,48);
        }
      }
      land.add(px,py,z-.11-(1-verge)*.14,.96*Math.sqrt(long2),.96*Math.sqrt(short2),.075,pigment,
        angle,density,2,gx,gy,49);
    }
  }}
  if(detail)addApproachRocks(land,route,detail);
  // Ground and lip on a transect through the USGS Bridalveil Fall coordinate.
  // Intersect each intermediate stream height with the same interpolated cliff.
  const bottom=[-1216.45,-1037.48],top=[-1213.02,-1038.86];
  const low=base(...bottom),high=base(...top);
  return t=>{
    const z=low+t*(high-low);
    let a=0,b=1;
    for(let i=0;i<13;i++){
      const m=(a+b)*.5;
      if(base(bottom[0]+m*(top[0]-bottom[0]),bottom[1]+m*(top[1]-bottom[1]))<z)a=m;else b=m;
    }
    const f=(a+b)*.5;
    return [bottom[0]+f*(top[0]-bottom[0]),bottom[1]+f*(top[1]-bottom[1]),z];
  };
}
