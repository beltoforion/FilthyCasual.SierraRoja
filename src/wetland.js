import {tsunamiGrid} from './tsunami-flow.js';
import {bankGrowth,nearbyWater,withering} from './bank-habitat.js';
import {smooth} from './regions.js';

// Residence and drought clocks belong to the simulation. Only materialise
// the individual tussocks inside the understory draw distance.
export const wetlandLimit=2048;
const {x0,y0,dx,nx,ny}=tsunamiGrid;
const offsets=[];
for(let j=-11;j<=11;j++)for(let i=-11;i<=11;i++)if(i*i+j*j<=121)offsets.push([i,j]);
offsets.sort(([i,j],[u,v])=>i*i+j*j-u*u-v*v);
function noise(k){
  k=Math.imul(k^(k>>>16),0x45d9f3b);
  k=Math.imul(k^(k>>>16),0x45d9f3b);
  return ((k^(k>>>16))>>>0)/4294967296;
}

// Sample across cell boundaries. A dry cell can contain most of the bank
// when its neighbour's centre is already several metres under water.
const neighbours=[0,-1,1,-nx,nx,-nx-1,-nx+1,nx-1,nx+1];
export function makeWetland(route){
  const pool=Array.from({length:wetlandLimit},()=>({grade:32896})),tiles=new Map();
  let last=-1,centre=-1,count=0,previous;
  function candidates(i,j,k){
    if(tiles.has(k))return tiles.get(k);
    const points=[];
    for(let n=0;n<64;n++){
      const seed=Math.imul(64*k+n,379);
      const x=x0+i*dx+2*(n%8+noise(seed+2)-4),y=y0+j*dx+2*((n>>3)+noise(seed+3)-4);
      if(route.plantable&&!route.plantable(x,y))continue;
      const ground=(route.ground??route.surface)(x,y);
      points.push({x,y,ground,seed});
    }
    if(tiles.size>=640)tiles.delete(tiles.keys().next().value);
    tiles.set(k,points);
    return points;
  }
  return {pool,update(eye){
    const w=route.hydrology,cycle=w?.cycle;
    if(!cycle)return 0;
    const ix=Math.round((eye[0]-x0)/dx),iy=Math.round((eye[1]-y0)/dx);
    if(previous===cycle&&last===w.airVersion&&centre===ix+iy*nx)return count;
    previous=cycle;
    last=w.airVersion;centre=ix+iy*nx;count=0;
    for(const [a,b] of offsets){
      const i=ix+a,j=iy+b,k=i+j*nx;
      if(i<1||j<1||i>=nx-1||j>=ny-1)continue;
      let donor=-1;
      for(const d of neighbours){
        const q=k+d;
        if(cycle.quietTime[q]>=150){donor=q;break}
      }
      if(donor<0)continue;
      for(const {x,y,ground,seed} of candidates(i,j,k)){
        const bottom=ground+(w.displacement?.(x,y)??route.impacts?.height(x,y)??w.height(x,y));
        const level=(w.waterAt??w.levelAt)(x,y);
        const depth=level==null?-Infinity:level-bottom;
        if(depth>2.2)continue;
        let age=cycle.marshAge?.[donor]??0;
        const former=cycle.marshStage?.[donor]-bottom;
        const afloat=depth>.55;
        if(afloat&&noise(seed+10)>.024)continue;
        if(depth<.012){
          if(!age&&w.waterAt){
            if(nearbyWater(w,x,y,bottom,3.4,.62)==null)continue;
          }else if(!age||former<-.55||former>2.2)continue;
        }else age=0;
        const growth=smooth((cycle.quietTime[donor]-150-95*noise(seed+1))/185);
        const dry=age>=150,scale=bankGrowth(age,dry)*growth;
        if(scale<.01)continue;
        const pick=noise(seed+4),species=route.aquatics;
        const ids=dry?(pick<.23?species.dryShrub:species.goldGrass)
          :afloat?species.lilies:depth<.04&&pick<.55?species.sedge
          :pick<.74?species.cattail:species.reeds;
        if(!ids?.length)continue;
        const t=pool[count++],angle=6.283185*noise(seed+5);
        t.model=ids[Math.floor(ids.length*noise(seed+6))];
        t.x=x;t.y=y;t.c=Math.cos(angle);t.s=Math.sin(angle);
        t.z=ground+(afloat?depth+.008:0);
        t.scale=(.83+.47*noise(seed+7))*scale;
        const wilt=dry?0:withering(age);
        t.tint=(wilt>0?2+wilt:.86+.22*noise(seed+8))*(afloat?1:-1);
        if(count===pool.length)return count;
      }
    }
    return count;
  }};
}
