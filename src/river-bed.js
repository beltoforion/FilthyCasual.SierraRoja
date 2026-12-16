// The surveyed fields describe the initial valley. Keep a separate bed per
// world so erosion never changes the source terrain or another saved game.
// Only process the strip in which the detailed river surface can be drawn.
// Beyond this the shared flood grid carries overflow and cuts new channels.
import {finishSteps} from './engine/steps.js';
import {connectedWater} from './water-boundary.js';
export const bankReach=10;
const tileSize=32;
export function makeRiverBed(regions,grid){
  const fields=new Map();
  for(const r of regions){
    const {nx,ny,n,step}=r,indices=[],tiles=new Set();
    for(let k=0;k<n;k++){
      if(r.shore[k]<-bankReach||!r.weight[k])continue;
      const i=k%nx,j=Math.floor(k/nx);
      // A field may extend beyond the simulated area. Leave its outer
      // cells at their surveyed height instead of extrapolating sediment.
      const u=(r.x0+i*step-grid.x0)/grid.dx,v=(r.y0+j*step-grid.y0)/grid.dx;
      if(u<0||v<0||u>grid.nx-1||v>grid.ny-1)continue;
      indices.push(k);
      tiles.add(Math.floor(i/tileSize)+Math.floor(j/tileSize)*nx);
    }
    const cells=Int32Array.from(indices),coarse=new Int32Array(cells.length);
    const fx=new Float32Array(cells.length),fy=fx.slice();
    for(let a=0;a<cells.length;a++){
      const k=cells[a],u=(r.x0+k%nx*step-grid.x0)/grid.dx,v=(r.y0+Math.floor(k/nx)*step-grid.y0)/grid.dx;
      const i=Math.min(grid.nx-2,Math.floor(u)),j=Math.min(grid.ny-2,Math.floor(v));
      coarse[a]=i+grid.nx*j;
      fx[a]=u-i;fy[a]=v-j;
    }
    const blocks=Array.from(tiles,t=>{
      const x=t%nx*tileSize,y=Math.floor(t/nx)*tileSize;
      return {x,y,w:Math.min(nx-x,tileSize),h:Math.min(ny-y,tileSize)};
    });
    fields.set(r,{...r,version:0,level:r.boundaryBed?r.level:r.level.slice(),
      speed:r.boundaryBed?null:new Float32Array(cells.length).fill(1),target:r.target.slice(),flowX:r.flowX.slice(),flowY:r.flowY.slice(),
      cells,coarse,fx,fy,blocks,raw:(r.boundaryBed??r.target).slice(),wet:new Uint8Array(n),queue:new Int32Array(n)});
  }
  // Share the work buffers across rivers. Physics and the water textures
  // keep reading the last complete field while its replacement is computed.
  const length=Math.max(0,...Array.from(fields.values(),f=>f.n));
  const work=Array.from({length:4},()=>new Float32Array(length));
  const banks={fields,version:0,updateSteps,update(...args){finishSteps(updateSteps(...args))}};
  function* updateSteps(change,terrain,closed,channels,depth){
    for(const [r,f] of fields){
      const {cells,coarse,fx,fy,nx,wet,queue,raw}=f;
      const [target,level,flowX,flowY]=work.map(a=>a.subarray(0,f.n));
      level.set(f.level);
      let dirty=false;
      for(let a=0;a<cells.length;a++){
        if((a&16383)===0)yield;
        const i=coarse[a],j=i+grid.nx,k=cells[a],u=fx[a],v=fy[a];
        const dz=((1-u)*(change[i]+terrain[i])+u*(change[i+1]+terrain[i+1]))*(1-v)
          +((1-u)*(change[j]+terrain[j])+u*(change[j+1]+terrain[j+1]))*v;
        const bottom=(r.boundaryBed??r.target)[k]+dz;
        const nearest=i+(u>=.5?1:0)+(v>=.5?grid.nx:0);
        if(f.speed&&channels?.directed[nearest]){
          // Positive excess is already drawn by the flood surface. Lower
          // the fine ribbon as the parent column drains below base flow.
          const ref=channels.reference[nearest],loss=Math.max(0,1-depth[nearest]/ref);
          const stage=r.level[k]-loss*Math.max(0,r.level[k]-r.target[k]+.01);
          const speed=Math.max(-2,Math.min(2,channels.current[nearest]));
          if(Math.abs(stage-level[k])>.004||(stage>bottom)!==(level[k]>bottom)){
            level[k]=stage;dirty=true;
          }
          if(Math.abs(speed-f.speed[a])>.07){f.speed[a]=speed;dirty=true}
        }
        const z=closed?.[nearest]?Math.max(bottom,level[k]+.1):bottom;
        if(Math.abs(z-raw[k])>.002||(z<level[k])!==(raw[k]<level[k])){
          dirty=true;raw[k]=z;
        }
      }
      if(!dirty)continue;
      yield;
      target.set(raw);
      if(r.boundaryBed){
        connectedWater(raw,nx,f.ny,null,wet,queue);
        for(let k=0;k<raw.length;k++)if(!wet[k]&&raw[k]<0)target[k]=1;
        f.target.set(target);f.version=++banks.version;
        continue;
      }
      flowX.set(r.flowX);flowY.set(r.flowY);
      // Grow sideways only across a submerged saddle. An isolated crater
      // does not acquire spring water merely by being below river stage.
      let tail=0,shifted=false;
      for(let a=0;a<cells.length;a++){
        if((a&16383)===0)yield;
        const k=cells[a];
        wet[k]=0;
        if(level[k]<=target[k])continue;
        if(target[k]!==r.target[k])shifted=true;
        if(level[k]>r.target[k]){wet[k]=1;queue[tail++]=k}
        else wet[k]=2;
      }
      function reach(k,p){
        if(wet[k]!==2||target[k]>=level[p]||target[p]>=level[k])return;
        wet[k]=1;queue[tail++]=k;
        flowX[k]=flowX[p];flowY[k]=flowY[p];
      }
      for(let a=0;a<tail;a++){
        if((a&8191)===0)yield;
        const k=queue[a];
        if(k%nx)reach(k-1,k);
        if(k%nx!==nx-1)reach(k+1,k);
        reach(k-nx,k);reach(k+nx,k);
      }
      for(let a=0;a<cells.length;a++){
        if((a&16383)===0)yield;
        const k=cells[a];
        if(wet[k]===1)continue;
        if(wet[k]===2)target[k]=r.target[k];
        flowX[k]=flowY[k]=0;
      }
      // Distribute the supplied current toward deeper downstream faces.
      // A bar splits the current, scour moves the fast thread sideways.
      // Flood momentum is computed separately by the shallow-water solver.
      const offsets=[-nx-1,-nx,-nx+1,-1,1,nx-1,nx,nx+1];
      // A stage or current change alone cannot redirect any flow.
      for(let a=0;shifted&&a<tail;a++){
        if((a&2047)===0)yield;
        const k=queue[a],u=flowX[k],v=flowY[k],speed=Math.sqrt(u*u+v*v);
        if(!speed)continue;
        let x=0,y=0,shift=Math.abs(target[k]-r.target[k]);
        for(const d of offsets){
          const q=k+d;
          if(wet[q]!==1||level[q]>level[k]+.002)continue;
          const dy=Math.round(d/nx),dx=d-dy*nx;
          if(Math.abs(q%nx-k%nx)>1)continue;
          const along=(u*dx+v*dy)/(dx*dx+dy*dy);
          if(along<=0)continue;
          const flux=along*along*(level[q]-target[q]);
          x+=dx*flux;y+=dy*flux;
          shift=Math.max(shift,Math.abs(target[q]-r.target[q]));
        }
        if(!shift)continue;
        const weight=Math.min(1,shift/.18),len=Math.sqrt(x*x+y*y)||1;
        const scale=Math.min(1.6,Math.sqrt((level[k]-target[k])/Math.max(.15,level[k]-r.target[k])));
        flowX[k]=scale*(u*(1-weight)+speed*x/len*weight);
        flowY[k]=scale*(v*(1-weight)+speed*y/len*weight);
      }
      for(let a=0;a<cells.length;a++){
        if((a&16383)===0)yield;
        const k=cells[a];
        flowX[k]*=f.speed[a];flowY[k]*=f.speed[a];
      }
      // Keep track of which texture tiles actually changed. Many rivers
      // vary only at a few tributaries even though their levels are coupled.
      let checked=0;
      for(const block of f.blocks){
        if(++checked%64===0)yield;
        const {x,y,w,h}=block;
        rows:for(let j=y;j<y+h;j++)for(let k=j*nx+x;k<j*nx+x+w;k++){
          if(target[k]!==f.target[k]||level[k]!==f.level[k]||flowX[k]!==f.flowX[k]||flowY[k]!==f.flowY[k]){
            block.version=banks.version+1;
            break rows;
          }
        }
        block.version??=0;
      }
      yield;
      f.level.set(level);f.target.set(target);f.flowX.set(flowX);f.flowY.set(flowY);
      f.version=++banks.version;
    }
  }
  return banks;
}
