// Four face neighbours, as in the flow solver. Only the open edge
// supplies water. Higher channels already carry their own base column.
export function connectedWater(target,nx,ny,channel=null){
  const n=nx*ny;
  const queue=new Int32Array(n),wet=new Uint8Array(n);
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
    if(k<n-nx)reach(k+nx);
  }
  return wet;
}

// Initial water supplied through the open edge. Survey the actual bed and
// flood-fill from the edge so a low but disconnected hollow stays dry.
// The field uses the same level, target and current data as other reaches.
const surveys=new WeakMap(),west=550;
export function boundaryField(ground){
  if(surveys.has(ground))return surveys.get(ground);
  const x0=west,y0=-4000,step=5,nx=71,ny=1601,n=nx*ny;
  const target=new Float32Array(n),still=new Float32Array(n),shore=new Float32Array(n);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)target[j*nx+i]=ground(x0+i*step,y0+j*step);
  const wet=connectedWater(target,nx,ny);
  for(let k=0;k<n;k++)if(!wet[k]&&target[k]<0)target[k]=1;
  // Continue the outermost profile past the surveyed world.
  const field={weight:new Uint8Array(n).fill(1),x0,y0,step,nx,ny,n,level:still,target,shore,flowX:still,flowY:still,foam:still,
    bounds:[x0,-Infinity,Infinity,Infinity]};
  surveys.set(ground,field);
  return field;
}

// Same bilinear depth and edge extension used by the surface atlas.
export function suppliedDepth(ground,x,y,banks=null){
  if(x<west)return 0;
  const initial=boundaryField(ground),r=banks?.fields.get(initial)??initial;
  const u=Math.min((x-r.x0)/r.step,r.nx-1),v=Math.max(0,Math.min((y-r.y0)/r.step,r.ny-1));
  const i=Math.min(Math.floor(u),r.nx-2),j=Math.min(Math.floor(v),r.ny-2),a=u-i,b=v-j;
  const k=j*r.nx+i,l=k+r.nx,z=r.target;
  return -((1-b)*((1-a)*z[k]+a*z[k+1])+b*((1-a)*z[l]+a*z[l+1]));
}
