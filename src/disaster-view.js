// Reuse the fire/ash record layout and the common, depth-tested air pass.
// Allocate the sort buffers only on the first event.
import {makeAirSort} from './atmosphere.js';
import {M} from './materials.js';
import {smooth} from './regions.js';

export const disasterLimit=2048;
const colours={snow:[.86,.92,.99],sand:[.86,.59,.32]};
const {sin,cos,min,max,hypot}=Math;
function noise(i){
  let x=Math.imul(i^(i>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/4294967296;
}

export function makeDisasterView(){
  let records,air,sort;
  function upload(store,offset,effects,cam,layered){
    if(!effects?.active)return null;
    if(!records){
      records=new Float32Array(16*disasterLimit);air=records.slice();
      sort=makeAirSort(disasterLimit);
    }
    const {eye,forward}=cam,now=effects.time;
    let world=0,sky=0;
    function put(x,y,z,r,h,alpha,tint,value,cloud){
      if(world+sky>=disasterLimit||alpha<.004)return;
      const X=x-eye[0],Y=y-eye[1],Z=z-eye[2];
      if(X*forward[0]+Y*forward[1]+Z*forward[2]<-2*r)return;
      if(cloud)alpha*=smooth((hypot(X,Y,Z)-.65*r)/max(1,r));
      if(alpha<.004)return;
      const a=cloud?air:records,k=16*(cloud?sky++:world++);
      a[k]=cloud?X:x;a[k+1]=cloud?Y:y;a[k+2]=cloud?Z:z;a[k+3]=alpha;
      a[k+4]=r;a[k+5]=r*.91;a[k+6]=h;a[k+7]=cloud?2:0;
      a[k+8]=1;
      a[k+12]=tint[0]*value;a[k+13]=tint[1]*value;a[k+14]=tint[2]*value;
      a[k+15]=cloud?M.smokeVeil:M.airDebris;
    }
    // Share one upload across all fronts. Spread the retained samples over
    // the whole wall of dust, even when the particle buffer is saturated.
    let demand=0;
    for(const e of effects.events){
      if(e.kind==='sand')demand+=320;
      else for(const f of e.fronts)if(!f.stopped&&f.z!=null)demand+=52;
    }
    for(const p of effects.trail)demand+=now-p.born<=1.3?15:9;
    let remainder=0;
    function samples(n){
      if(demand<=disasterLimit)return n;
      remainder+=disasterLimit*n;
      const count=Math.floor(remainder/demand);
      remainder-=count*demand;
      return count;
    }
    for(const sand of effects.events)if(sand.kind==='sand'){
      const {ux,uy,seed=0}=sand,t=sand.t+now-effects.tickTime,n=samples(320);
      for(let j=0;j<n;j++){
        const i=(211*j+17*seed)%320;
        const side=(i%80-39.5)*22+12*sin(i*8.2);
        const height=noise(i+1+320*seed),r=18+18*noise(i+2+320*seed);
        const d=335-t*29+19*sin(.008*side+t*.32)+height*42+8*sin(i+t);
        const z=sand.z+18+height*97+13*sin(side*.013-t*.55);
        const fade=smooth(t/2)*smooth((53-t)/4)*smooth((910-Math.abs(side))/140);
        put(sand.x+d*ux-side*uy,sand.y+d*uy+side*ux,z,r,r*1.35,.49*fade,colours.sand,.66+.32*height,true);
      }
    }
    // Keep the leading snow on the slope, ahead of the powder cloud.
    for(const avalanche of effects.events)if(avalanche.kind==='snow')for(const f of avalanche.fronts){
      if(f.stopped||f.z==null)continue;
      const w=f.width;
      const u=cos(f.angle),v=sin(f.angle),lead=(now-effects.tickTime)*f.speed;
      for(let j=0,n=samples(52);j<n;j++){
        const side=(noise(j+288)-.5)*w*1.65;
        const d=lead+(noise(j+76)-.54)*w*.9-.34*Math.abs(side);
        const r=w*(.045+.108*noise(j+11));
        const z=f.z-d*min(.75,f.slope)+r*(.55+.45*sin(now*7+j));
        put(f.x+d*u-side*v,f.y+d*v+side*u,z,r*1.18,r,.96,colours.snow,.53+.47*noise(j+104),false);
      }
    }
    for(let i=effects.trail.length-1;i>=0;i--){
      const p=effects.trail[i],age=now-p.born,f=age/p.life;
      if(f>=1)continue;
      const w=p.width;
      const u=cos(p.angle),v=sin(p.angle),fade=1-smooth(f),seed=p.seed*97;
      for(let j=0,n=samples(9);j<n;j++){
        const k=seed+j*7+1,side=(noise(k)-.5)*w*1.9;
        const d=(noise(k+1)-.5)*w+p.speed*age*.14;
        const r=w*(.23+.26*noise(k+2))*(1+1.5*f);
        const z=p.z+r*(.65+noise(k+3))+age*1.8;
        put(p.x+u*d-v*side+age*1.4,p.y+v*d+u*side,z,r,r*.86,.24*fade,colours.snow,.7+.3*noise(k+4),true);
      }
      // Airborne snow clumps.
      if(age>1.3)continue;
      for(let j=0,n=samples(6);j<n;j++){
        const k=seed+j*11+57,side=w*(noise(k)-.5)*(1.3+age);
        const d=age*p.speed*(.6+.5*noise(k+1));
        const z=age*(3+noise(k+2)*5-4.905*age);
        if(z<0)continue;
        const r=.12+.55*noise(k+3);
        put(p.x+u*d-v*side,p.y+v*d+u*side,p.z+r+z,r,r*.79,.94*smooth((1.3-age)*3),
          colours.snow,.48+.5*noise(k+4),false);
      }
    }
    if(!world&&!sky)return null;
    const runs=layered?sort(records,world,sky,air,0,forward):null;
    if(!layered)records.set(air.subarray(0,sky*16),world*16);
    store.uploadRows(offset/2048,Math.ceil((world+sky)/512),records);
    return {world:{first:offset/4,count:world},sky:{first:offset/4+world,count:sky,runs}};
  }
  return {upload};
}

// Drive the existing extinction and horizon uniforms while inside a front.
export function disasterHaze(effects,eye,lit,night){
  const air=lit.atmosphere;
  if(!effects?.active||!air)return;
  const [x,y,z]=eye;
  let amount=effects.sandAt(x,y,z),tint=colours.sand;
  for(const p of effects.trail){
    const r=p.width*1.65;
    if(Math.abs(x-p.x)>r||Math.abs(y-p.y)>r)continue;
    const a=smooth(1-hypot(x-p.x,y-p.y,z-p.z)/r)*(1-smooth((effects.time-p.born)/p.life));
    if(a>amount){amount=a;tint=colours.snow}
  }
  if(!amount)return;
  const mix=c=>c.map((v,i)=>v+amount*(tint[i]*(night?.14:.88)-v));
  air.hazeMurk[0]+=.29*amount*amount;
  air.hazeMurk[1]+=170*amount;
  air.skyZenith=mix(air.skyZenith);air.skyHorizon=mix(air.skyHorizon);
  for(const key of ['skyGlow','skyAnti','skyHalo'])air[key]=[...air[key].slice(0,3),air[key][3]*(1-amount)];
}
