// Depth-averaged nonlinear shallow water, SI units, east and north positive.
// Grid coordinates denote cell centres. The bed stays writable for scour and
// deposition. Moving it lifts the free surface by the same amount at fixed h.
// Leave more than a kilometre of outflow beyond the westernmost road.
// Keep the incident boundary at x=1360 and the original cell alignment.
import {finishSteps} from './engine/steps.js';

export const tsunamiGrid=Object.freeze({x0:-4480,y0:-2912,dx:16,nx:366,ny:421});
export const floodDepth=.04;
const g=9.81,dry=.015;
export {g as gravity,dry};
const peakTime=23;
export const pulseEnd=70;

// Calibrated against the Costa Clara gauge at y=220 on the unmodified bed.
const offshore={5:2.142,15:9.21,30:21.65,40:31.37,50:42.72};
// Puerto Sol and the breakwaters reflect part of the wave back towards
// the gauge. Calibrate the offshore forcing separately for a built coast.
const builtCoast={5:2.31,15:9.1,30:20.02,40:28.58,50:38.65};
export function incident(t,crest=40,built=false){
  if(t<=0||t>=pulseEnd)return 0;
  const phase=t<peakTime?t/peakTime:(pulseEnd-t)/(pulseEnd-peakTime);
  const a=Math.sin(phase*Math.PI*.5);
  return (built?builtCoast:offshore)[crest]*a*a;
}

// Rusanov fluxes with hydrostatic reconstruction (Audusse et al., 2004).
// Normal and transverse axes swap on the north faces. Every internal flux
// is applied to both cells. Remove each cell's constant pressure on BOTH
// faces analytically, leaving only the pressure difference across the step.
export function fluxPair(i,r,bed,h,u,v,c,dh,du,dv,channel,crest){
  // Spring-fed rivers and lakes retain a base column. Reconstruct
  // over the shared sill so a sloping river at base flow stays put.
  const sill=Math.max(bed[i]+channel[i],bed[r]+channel[r],crest);
  const lH=Math.max(0,h[i]-(sill-bed[i])),rH=Math.max(0,h[r]-(sill-bed[r]));
  if(lH+rH===0)return;
  const ul=u[i],ur=u[r],a=Math.max(Math.abs(ul)+c[i],Math.abs(ur)+c[r]);
  const l=.5*lH*(ul+a),rFlux=.5*rH*(ur-a);
  const volume=l+rFlux,advect=l*ul+rFlux*ur,cross=l*v[i]+rFlux*v[r];
  const pressure=.25*g*(rH-lH)*(rH+lH);
  dh[i]-=volume;dh[r]+=volume;
  du[i]-=advect+pressure;du[r]+=advect-pressure;
  dv[i]-=cross;dv[r]+=cross;
}

function faces(nx,ny,stride,bed,h,u,v,c,dh,du,dv,channel,barrier,base){
  const cols=stride===1?nx-1:nx,rows=stride===1?ny:ny-1;
  for(let j=0;j<rows;j++){
    const end=j*nx+cols;
    for(let i=j*nx;i<end;i++){
      const r=i+stride;
      if(h[i]+h[r]<=1e-6)continue;
      if(base&&(base[i]>=0||base[r]>=0))continue;
      fluxPair(i,r,bed,h,u,v,c,dh,du,dv,channel,barrier?barrier[i]:-Infinity);
    }
  }
}

export function makeTsunamiFlow({ground,roughness,initialDepth,channel,barriers,grid=tsunamiGrid,wave=incident}){
  const {x0,y0,dx,nx,ny}=grid,N=nx*ny;
  const floats=()=>new Float32Array(N);
  // At metre depths a one-second evaporation loss can be smaller than
  // a Float32 step. Keep the accumulated column in double precision.
  const bed=floats(),depth=new Float64Array(N),vx=floats(),vy=floats(),drag=floats(),c=floats();
  const dh=floats(),du=floats(),dv=floats();
  const from=(field,x,y,k)=>typeof field==='function'?field(x,y):field[k];
  channel??=floats();
  let maxSpeed=24;
  for(let j=0;j<ny;j++){
    const y=y0+j*dx;
    for(let i=0;i<nx;i++){
      const x=x0+i*dx,k=j*nx+i;
      bed[k]=from(ground,x,y,k);
      depth[k]=Math.max(0,initialDepth?.[k]??-bed[k]);c[k]=Math.sqrt(g*depth[k]);
      maxSpeed=Math.max(maxSpeed,c[k]);
      const n=roughness==null ? .025 : from(roughness,x,y,k);
      drag[k]=g*n*n;
    }
  }

  const state={...grid,fine:null,barriers,bed,depth,vx,vy,time:0,step,steps,syncDepth};
  // Resynchronise wave speed after precipitation or a quiet runoff step.
  function syncDepth(){
    state.fine?.sync();
    maxSpeed=24;
    for(let k=0;k<N;k++){
      c[k]=Math.sqrt(g*depth[k]);
      maxSpeed=Math.max(maxSpeed,Math.max(Math.abs(vx[k]),Math.abs(vy[k]))+c[k]);
    }
  }
  function* advance(dt,snow,reserve){
    const fine=state.fine,base=fine?.base;
    dh.fill(0);du.fill(0);dv.fill(0);
    faces(nx,ny,1,bed,depth,vx,vy,c,dh,du,dv,channel,barriers?.east,base);
    yield;
    faces(nx,ny,nx,bed,depth,vy,vx,c,dh,dv,du,channel,barriers?.north,base);
    yield;
    const pulse=wave(state.time+.5*dt);
    for(let k=nx-1;k<N;k+=nx){
      // Prescribe the incoming Riemann invariant only. The outgoing one
      // carries the reflected wave and the return flow back out to sea.
      const D=Math.max(0,-bed[k]),incoming=2*Math.sqrt(g*D)-4*Math.sqrt(g*Math.max(0,D+pulse));
      const outgoing=vx[k]+2*c[k],u=.5*(incoming+outgoing),a=.25*(outgoing-incoming);
      const h=a*a/g,q=h*u;
      dh[k]-=q;du[k]-=q*u+.5*g*(h-depth[k])*(h+depth[k]);
      if(q>0)dv[k]-=q*vy[k];
      const west=k-nx+1;
      if(vx[west]<0){
        const q=depth[west]*vx[west];
        dh[west]+=q;du[west]+=q*vx[west];dv[west]+=q*vy[west];
      }
    }
    for(let i=0;i<nx;i++){
      const north=N-nx+i;
      if(vy[i]<0){
        const q=depth[i]*vy[i];dh[i]+=q;du[i]+=q*vx[i];dv[i]+=q*vy[i];
      }
      if(vy[north]>0){
        const q=depth[north]*vy[north];dh[north]-=q;du[north]-=q*vx[north];dv[north]-=q*vy[north];
      }
    }
    maxSpeed=24;
    const r=dt/dx;
    for(let k=0;k<N;k++){
      const old=depth[k];
      if(old===0&&dh[k]===0)continue;
      if(base&&base[k]>=0)continue;
      let h=Math.max(0,old+r*dh[k]);
      // Entrain the snow water equivalent at the advancing front, before
      // computing wave speed. A short surge may recede between weather ticks.
      if(snow&&snow[k]>0&&h-reserve[k]>floodDepth){
        h+=snow[k];snow[k]=0;
      }
      depth[k]=h;c[k]=Math.sqrt(g*h);
      if(h<dry){vx[k]=0;vy[k]=0;continue}
      const u=(old*vx[k]+r*du[k])/h,v=(old*vy[k]+r*dv[k])/h;
      // Semi-implicit Manning drag, gamma = g n^2 |v| / h^(4/3).
      const loss=1+dt*drag[k]*Math.sqrt(u*u+v*v)/(h*Math.cbrt(h));
      vx[k]=u/loss;vy[k]=v/loss;
      maxSpeed=Math.max(maxSpeed,Math.max(Math.abs(vx[k]),Math.abs(vy[k]))+c[k]);
    }
    if(fine){
      yield;
      yield* fine.advance(dt,drag,channel);
      // Restrict after the substeps, including coarse interface cells.
      let melt=false;
      for(let i=0;i<fine.owner.length;i+=i<fine.size?16:1){
        const k=fine.owner[i];
        if(snow&&snow[k]>0&&depth[k]-reserve[k]>floodDepth){
          depth[k]+=snow[k];snow[k]=0;melt=true;
        }
        c[k]=Math.sqrt(g*depth[k]);
        maxSpeed=Math.max(maxSpeed,Math.max(Math.abs(vx[k]),Math.abs(vy[k]))+c[k]);
      }
      if(melt)fine.sync();
    }
    state.time+=dt;
  }
  function step(seconds,snow,reserve){
    finishSteps(steps(seconds,snow,reserve));
  }
  // Strong overlapping surges can require several Courant steps. Give the
  // renderer a chance to run between flux passes, keeping the same solution.
  function* steps(seconds,snow,reserve){
    // Both dimensions advance together. The maximum outward flux per cell
    // is bounded by 2*h*maxSpeed, so keep the Courant number below 1/2.
    const until=state.time+seconds;
    while(until-state.time>1e-10)yield* advance(Math.min(until-state.time,.44*dx/maxSpeed),snow,reserve);
  }
  return state;
}

// End the dynamic simulation after the backwash. A priority flood inward
// from the open edges finds the lowest spill saddle of each depression.
// Only water still in that basin can remain, up to its spill height. Water
// connected to the ocean returns to sea level. Four neighbours, as in faces.
// To launch another surge use the resulting depth as initialDepth with the
// eroded physical ground.
export function settleTsunami(flow){
  const {bed,depth,vx,vy,nx,ny}=flow,N=nx*ny;
  const seen=new Uint8Array(N),heap=new Int32Array(N),pool=new Int32Array(N);
  let length=0,count=0;
  function push(k){
    let i=length++;
    while(i>0){
      const p=(i-1)>>1;
      if(bed[heap[p]]<=bed[k])break;
      heap[i]=heap[p];i=p;
    }
    heap[i]=k;
  }
  function pop(){
    const first=heap[0],last=heap[--length];
    let i=0;
    while(i*2+1<length){
      let a=i*2+1;
      if(a+1<length&&bed[heap[a+1]]<bed[heap[a]])a++;
      if(bed[last]<=bed[heap[a]])break;
      heap[i]=heap[a];i=a;
    }
    heap[i]=last;
    return first;
  }
  function add(k,spill){
    if(seen[k])return;
    seen[k]=1;
    if(bed[k]<spill)pool[count++]=k;
    else push(k);
  }
  function neighbours(k,spill){
    if(k%nx>0)add(k-1,spill);
    if(k%nx<nx-1)add(k+1,spill);
    if(k>=nx)add(k-nx,spill);
    if(k<N-nx)add(k+nx,spill);
  }
  function fill(spill){
    let volume=0,bottom=0;
    for(let i=0;i<count;i++){
      const k=pool[i];
      neighbours(k,spill);
      volume+=depth[k];bottom+=bed[k];
    }
    // Solve sum(max(0,level-bed)) = volume. Remove the dry shelves
    // from the assumed flooded area until the level stops falling.
    while(count){
      const level=spill===0?0:Math.min(spill,(bottom+volume)/count);
      const before=count;
      for(let i=0;i<count;){
        const k=pool[i];
        if(bed[k]>=level){
          depth[k]=0;bottom-=bed[k];pool[i]=pool[--count];
        }else{depth[k]=level-bed[k];i++}
      }
      if(before===count)break;
    }
    count=0;
  }
  for(let i=0;i<nx;i++){add(i,-Infinity);add(N-nx+i,-Infinity)}
  for(let j=1;j<ny-1;j++){add(j*nx,-Infinity);add((j+1)*nx-1,-Infinity)}
  while(length){
    const k=pop(),spill=Math.max(0,bed[k]);
    depth[k]=spill-bed[k];
    if(k%nx>0){add(k-1,spill);if(count)fill(spill)}
    if(k%nx<nx-1){add(k+1,spill);if(count)fill(spill)}
    if(k>=nx){add(k-nx,spill);if(count)fill(spill)}
    if(k<N-nx){add(k+nx,spill);if(count)fill(spill)}
  }
  vx.fill(0);vy.fill(0);
  return flow;
}
