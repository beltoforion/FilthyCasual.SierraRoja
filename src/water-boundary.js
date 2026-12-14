import {tsunamiGrid} from './tsunami-flow.js';

// Four face neighbours, as in the flow solver. Only the open edge
// supplies water. Higher channels already carry their own base column.
export function connectedWater(target,nx,ny,channel=null,wet=new Uint8Array(nx*ny),queue=new Int32Array(nx*ny)){
  wet.fill(0);
  let end=0;
  function reach(k){
    if(target[k]<0&&!wet[k]&&!channel?.[k]){wet[k]=1;queue[end++]=k}
  }
  for(let j=0;j<ny;j++)reach(j*nx+nx-1);
  for(let a=0;a<end;a++){
    const k=queue[a];
    if(k%nx)reach(k-1);
    if(k%nx<nx-1)reach(k+1);
    if(k>=nx)reach(k-nx);
    if(k<wet.length-nx)reach(k+nx);
  }
  return wet;
}

// Initial water supplied through the open edge. Survey the actual bed and
// flood-fill from the edge so a low but disconnected hollow stays dry.
// The field uses the same level, target and current data as other reaches.
const surveys=new WeakMap();
export function boundaryField(ground){
  if(surveys.has(ground))return surveys.get(ground);
  // A continuous column of dry bed closes every path from the east.
  // Keep a margin for the detailed banks. Beyond it the flow grid
  // carries new inlets cut into the land after the initial survey.
  const {x0:west,nx:cols,dx}=tsunamiGrid,east=west+(cols-1)*dx;
  const y0=-4000,step=5,ny=1601,columns=[];
  let stop=west;
  for(let x=east;x>=stop;x-=step){
    const column=new Float32Array(ny);
    let open=false;
    for(let j=0;j<ny;j++){
      column[j]=ground(x,y0+j*step);
      if(column[j]<0)open=true;
    }
    columns.push(column);
    if(!open&&stop===west)stop=Math.max(west,x-10*dx);
  }
  const nx=columns.length,x0=east-(nx-1)*step,n=nx*ny;
  const bed=new Float32Array(n),still=new Float32Array(n),shore=new Float32Array(n);
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)bed[j*nx+i]=columns[nx-1-i][j];
  const wet=connectedWater(bed,nx,ny),target=bed.slice();
  for(let k=0;k<n;k++)if(!wet[k]&&target[k]<0)target[k]=1;
  // Continue the outermost profile past the surveyed world.
  const field={boundaryBed:bed,weight:new Uint8Array(n).fill(1),x0,y0,step,nx,ny,n,level:still,target,shore,flowX:still,flowY:still,foam:still,
    bounds:[x0,-Infinity,Infinity,Infinity]};
  surveys.set(ground,field);
  return field;
}

// Same bilinear depth and edge extension used by the surface atlas.
export function suppliedDepth(ground,x,y,banks=null){
  const initial=boundaryField(ground),r=banks?.fields.get(initial)??initial;
  if(x<r.x0)return 0;
  const u=Math.min((x-r.x0)/r.step,r.nx-1),v=Math.max(0,Math.min((y-r.y0)/r.step,r.ny-1));
  const i=Math.min(Math.floor(u),r.nx-2),j=Math.min(Math.floor(v),r.ny-2),a=u-i,b=v-j;
  const k=j*r.nx+i,l=k+r.nx,z=r.target;
  return -((1-b)*((1-a)*z[k]+a*z[k+1])+b*((1-a)*z[l]+a*z[l+1]));
}

// Infer the head of each original descending reach once. Repeating this
// search on the modified terrain would turn the first cell below a dam
// into a new spring. The heads are stable across save and restore.
export function makeWaterSupply(grid,stages,heads=[]){
  const {nx,ny}=grid,n=nx*ny;
  const queue=new Int32Array(n),fed=new Uint8Array(n),marine=new Uint8Array(n);
  const channel=new Float32Array(n),reserve=new Float64Array(n);
  const sources=new Set(heads.filter(k=>stages.has(k)));
  const ordered=[...stages.keys()].sort((a,b)=>stages.get(b)-stages.get(a));
  function trace(k,bed){
    if(fed[k]||bed&&bed[k]>=stages.get(k))return;
    let end=1;
    queue[0]=k;fed[k]=1;
    function reach(i,stage){
      const next=stages.get(i);
      if(fed[i]||next==null||next>stage+.001||bed&&bed[i]>=next)return;
      fed[i]=1;queue[end++]=i;
    }
    for(let a=0;a<end;a++){
      const i=queue[a],stage=stages.get(i);
      if(i%nx)reach(i-1,stage);
      if(i%nx<nx-1)reach(i+1,stage);
      if(i>=nx)reach(i-nx,stage);
      if(i<n-nx)reach(i+nx,stage);
    }
  }
  for(const k of ordered)if(!fed[k]){sources.add(k);trace(k)}
  function refresh(bed){
    fed.fill(0);
    for(const k of sources)trace(k,bed);
    for(const [k,stage] of stages)channel[k]=fed[k]?Math.max(0,stage-bed[k]):0;
    connectedWater(bed,nx,ny,channel,marine,queue);
    for(let k=0;k<n;k++)reserve[k]=marine[k]?-bed[k]:channel[k];
  }
  return {refresh,marine,channel,reserve};
}
