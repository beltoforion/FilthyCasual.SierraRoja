import {makeFloodWalls} from './flood-walls.js';
import {fluxPair,gravity,dry} from './tsunami-flow.js';

// Each marked parent is replaced by sixteen live columns. Outside the
// patches, only coarse neighbours sharing a face participate in substeps.
// Their area is sixteen times larger, even at a concave corner where one
// coarse column meets several patches.
export function makeFineFlow(flow,route,buildings,saved){
  const {nx,ny,x0,y0,dx,depth,vx,vy}=flow,step=dx/4;
  const base=new Int32Array(depth.length).fill(-1),parents=[],rocks=[],probes=new Map();
  function mark(a,b,c,d,pad=dx/2){
    const l=Math.max(1,Math.round((a-pad-x0)/dx)),r=Math.min(nx-2,Math.round((c+pad-x0)/dx));
    const s=Math.max(1,Math.round((b-pad-y0)/dx)),n=Math.min(ny-2,Math.round((d+pad-y0)/dx));
    for(let j=s;j<=n;j++)for(let i=l;i<=r;i++){
      const k=i+j*nx;
      if(base[k]>=0)continue;
      base[k]=parents.length*16;parents.push(k);
    }
  }
  for(const {box} of buildings){
    const [a,b,c,d,z]=box;
    if(!box.openBelow&&Number.isFinite(z)&&Math.min(c-a,d-b)>=3)mark(a,b,c,d);
  }
  if(route.harbour)mark(640,-55,790,119);
  for(const list of route.obstacles?.values()??[])for(const o of list){
    const {x,y,r,top,bottom}=o;
    if(r>=step&&Number.isFinite(r)&&Number.isFinite(top)&&top>bottom){
      rocks.push(o);mark(x-r,y-r,x+r,y+r,step);
    }
  }
  if(!parents.length)return null;
  const size=parents.length*16,keys=Int32Array.from(parents);
  const fineGrid={nx:nx*4,ny:ny*4,dx:step,x0:x0-1.5*step,y0:y0-1.5*step};
  function index(k){
    const i=k%fineGrid.nx,j=(k-i)/fineGrid.nx,b=base[(i>>2)+nx*(j>>2)];
    return b>=0?b+(i&3)+4*(j&3):-1;
  }
  const walls=makeFloodWalls(fineGrid,route,buildings,{index,size,rocks,probes});
  const guests=new Map();
  function neighbour(k,offset){
    if(base[k]>=0)return base[k]+offset;
    if(!guests.has(k))guests.set(k,size+guests.size);
    return guests.get(k);
  }
  function links(stride,offset){
    const left=[],right=[];
    for(const k of parents)for(let t=0;t<16;t++){
      const i=base[k]+t,lane=offset===1?t%4:t>>2;
      if(!lane&&base[k-stride]<0){
        left.push(neighbour(k-stride));right.push(i);
      }
      left.push(i);
      right.push(lane<3?i+offset:neighbour(k+stride,t-3*offset));
    }
    return {left:Int32Array.from(left),right:Int32Array.from(right)};
  }
  const east=links(1,1),north=links(nx,4);
  const length=size+guests.size,owner=new Int32Array(length);
  for(const k of parents)owner.fill(k,base[k],base[k]+16);
  for(const [k,i] of guests)owner[i]=k;
  const floats=()=>new Float32Array(length);
  const h=new Float64Array(length),u=floats(),v=floats(),c=floats(),bed=floats(),channel=floats();
  const dh=new Float64Array(length),du=floats(),dv=floats();
  if(saved?.keys?.length===keys.length&&keys.every((k,i)=>saved.keys[i]===k)
      &&[saved.h,saved.u,saved.v].every(a=>a?.length===size)){
    h.set(saved.h);u.set(saved.u);v.set(saved.v);
  }else for(let i=0;i<size;i++){
    const k=owner[i];h[i]=depth[k];u[i]=vx[k];v[i]=vy[k];
  }
  function cell(x,y){
    const i=Math.round((x-fineGrid.x0)/step),j=Math.round((y-fineGrid.y0)/step);
    return index(i+j*fineGrid.nx);
  }
  function save(){
    return {keys,h:h.slice(0,size),u:u.slice(0,size),v:v.slice(0,size)};
  }
  // Rain, evaporation, infiltration and channel exchange operate on the
  // parent inventory once a second. Avoid spreading a wet lane into dry
  // neighbours behind a wall when taking water out of the parent.
  function sync(){
    for(const k of parents){
      const start=base[k],end=start+16;
      let total=0;
      for(let i=start;i<end;i++)total+=h[i];
      if(total===16*depth[k])continue;
      const add=Math.max(0,depth[k]-total/16),scale=total?Math.min(1,16*depth[k]/total):1;
      for(let i=start;i<end;i++)h[i]=h[i]*scale+add;
    }
  }
  function faces({left,right},barrier,U,V,dU,dV,controls){
    for(let q=0;q<left.length;q++){
      const i=left[q],r=right[q];
      if(h[i]+h[r]<=1e-6)continue;
      // The four links across a stream control share its surveyed sill.
      let crest=barrier?.[i]??-Infinity;
      if(controls?.size&&owner[i]!==owner[r])crest=Math.max(crest,controls.get(owner[i])??-Infinity);
      fluxPair(i,r,bed,h,U,V,c,dh,dU,dV,channel,crest);
    }
  }
  function* advance(dt,drag,supply){
    let speed=0;
    for(let i=0;i<length;i++){
      const k=owner[i];
      if(i>=size){h[i]=depth[k];u[i]=vx[k];v[i]=vy[k]}
      bed[i]=flow.bed[k];channel[i]=supply[k];
      c[i]=Math.sqrt(gravity*h[i]);
      speed=Math.max(speed,Math.max(Math.abs(u[i]),Math.abs(v[i]))+c[i]);
    }
    while(dt>1e-10&&speed>0){
      const sub=Math.min(dt,.44*step/speed),ratio=sub/step;
      dh.fill(0);du.fill(0);dv.fill(0);
      faces(east,walls.barriers.east,u,v,du,dv,flow.barriers?.terrain?.east);
      faces(north,walls.barriers.north,v,u,dv,du,flow.barriers?.terrain?.north);
      speed=0;
      for(let i=0;i<length;i++){
        const old=h[i],r=i<size?ratio:ratio/16;
        if(!old&&!dh[i])continue;
        const H=h[i]=Math.max(0,old+r*dh[i]);
        c[i]=Math.sqrt(gravity*H);
        if(H<dry){u[i]=v[i]=0;speed=Math.max(speed,c[i]);continue}
        const U=(old*u[i]+r*du[i])/H,V=(old*v[i]+r*dv[i])/H;
        // Guest columns already paid Manning drag in their coarse update.
        const loss=i<size?1+sub*drag[owner[i]]*Math.sqrt(U*U+V*V)/(H*Math.cbrt(H)):1;
        u[i]=U/loss;v[i]=V/loss;
        speed=Math.max(speed,Math.max(Math.abs(u[i]),Math.abs(v[i]))+c[i]);
      }
      dt-=sub;
      if(dt>1e-10)yield;
    }
    for(let i=size;i<length;i++){
      const k=owner[i];depth[k]=h[i];vx[k]=u[i];vy[k]=v[i];
    }
    for(const k of parents){
      let H=0,X=0,Y=0;
      for(let i=base[k],end=i+16;i<end;i++){H+=h[i];X+=h[i]*u[i];Y+=h[i]*v[i]}
      depth[k]=H/16;vx[k]=H?X/H:0;vy[k]=H?Y/H:0;
    }
  }
  return {base,owner,size,h,u,v,probes,cell,save,sync,advance,refresh:walls.refresh};
}
