import {stands} from './biomes.js';

// Direct sunlight on the hydrology grid, independent of the camera and
// render quality. No GPU readback. A ridge shadows even flat land behind it.
export function makeSnowLight({nx,ny,dx,x0,y0,bed},route={}){
  const light=new Float32Array(bed.length);
  let canopy,height,roofs,dirty=true,lastX,lastY,lastZ,lastDamage;
  function* survey(){
    canopy=new Uint8Array(bed.length);
    height=new Uint8Array(bed.length);
    roofs=new Float32Array(bed.length).fill(-Infinity);
    // Aggregate the projected crown area of planted trees. The open
    // country has no persistent instances, so use its distant stands.
    let count=0;
    for(const tree of route.canopyTrees??[]){
      if(++count%8192===0)yield;
      if(tree.living===false||tree.cleared||tree.tint<0)continue;
      const i=Math.round((tree.x-x0)/dx),j=Math.round((tree.y-y0)/dx);
      if(i<0||j<0||i>=nx||j>=ny)continue;
      const k=i+j*nx,h=Math.min(40,tree.scale*10);
      canopy[k]=Math.min(255,canopy[k]+255*Math.PI*(.28*h/dx)**2);
      height[k]=Math.max(height[k],Math.round(.7*h));
    }
    if(route.wilds?.place)for(let j=0;j<ny;j+=4){
      if(j%8===0)yield;
      for(let i=0;i<nx;i+=4){
        const stand=stands[route.wilds.place(x0+(i+1.5)*dx,y0+(j+1.5)*dx)?.key];
        if(!stand)continue;
        const [density,r,h]=stand;
        for(let v=j;v<Math.min(ny,j+4);v++)for(let u=i;u<Math.min(nx,i+4);u++){
          const k=u+v*nx;
          if(canopy[k]||bed[k]<=0)continue;
          const seed=Math.imul(k^(k>>>7),0x9e3779b1)>>>0;
          const trees=Math.floor(density*dx*dx/10000+seed/4294967296);
          canopy[k]=Math.min(255,255*trees*Math.PI*(r/dx)**2);
          height[k]=Math.round(.7*h);
        }
      }
    }
  }
  function updateRoofs(){
    roofs.fill(-Infinity);
    for(const [a,b,c,d,top] of route.rainShelters??[]){
      if(route.impacts?.collapsed?.((a+c)/2,(b+d)/2))continue;
      if(!Number.isFinite(top)||Math.min(c-a,d-b)<dx*.5)continue;
      for(let j=Math.max(0,Math.round((b-y0)/dx));j<=Math.min(ny-1,Math.round((d-y0)/dx));j++)
        for(let i=Math.max(0,Math.round((a-x0)/dx));i<=Math.min(nx-1,Math.round((c-x0)/dx));i++)
          roofs[i+nx*j]=Math.max(roofs[i+nx*j],top);
    }
  }

  // Sweep from the sun-facing edge. Each line inherits the upstream
  // horizon lowered by the sun's rise over one grid step. Rounding the
  // cumulative sideways offset keeps diagonal rays from diffusing.
  function* scan(sx,sy,sz){
    const across=Math.abs(sx)>Math.abs(sy),major=across?sx:sy,minor=across?sy:sx;
    const rows=across?nx:ny,cols=across?ny:nx;
    const rise=dx*sz/Math.max(.00001,Math.abs(major)),drift=minor/Math.max(.00001,Math.abs(major));
    let prev=new Float32Array(cols).fill(-Infinity),next=new Float32Array(cols);
    for(let row=0;row<rows;row++){
      if(row&&row%64===0)yield;
      const line=major>0?rows-1-row:row;
      const shift=Math.round(row*drift)-Math.round((row-1)*drift);
      for(let c=0;c<cols;c++){
        const i=across?line:c,j=across?c:line,k=i+j*nx;
        const horizon=c+shift<0||c+shift>=cols?-Infinity:prev[c+shift]-rise;
        next[c]=Math.max(bed[k],roofs[k],horizon);
        const x=(bed[i?k-1:k]-bed[i<nx-1?k+1:k])/(2*dx);
        const y=(bed[j?k-nx:k]-bed[j<ny-1?k+nx:k])/(2*dx);
        const incidence=Math.max(0,sx*x+sy*y+sz)/Math.sqrt(1+x*x+y*y);
        light[k]=incidence*Math.max(0,Math.min(1,1-(horizon-bed[k])/2));
      }
      const swap=prev;prev=next;next=swap;
    }
  }
  function shade(i,j,amount){
    if(i>=0&&j>=0&&i<nx&&j<ny)light[i+j*nx]*=1-amount;
  }
  function crowns(sx,sy,sz,start,end){
    const reach=1/(dx*Math.max(.08,sz));
    for(let k=start;k<end;k++){
      if(!canopy[k])continue;
      const i=k%nx,j=(k-i)/nx,x=x0+i*dx,y=y0+j*dx;
      if(route.fire?.charAt?.(x,y)||route.impacts?.clears?.(x,y))continue;
      const u=i-sx*height[k]*reach,v=j-sy*height[k]*reach;
      const a=Math.floor(u),b=Math.floor(v),fx=u-a,fy=v-b;
      const cover=.93*canopy[k]/255;
      shade(a,b,cover*(1-fx)*(1-fy));shade(a+1,b,cover*fx*(1-fy));
      shade(a,b+1,cover*(1-fx)*fy);shade(a+1,b+1,cover*fx*fy);
    }
  }
  function* update(sx,sy,sz){
    const damage=route.fire?.burntCells??0;
    if(!dirty&&sx===lastX&&sy===lastY&&sz===lastZ&&lastDamage===damage)return;
    if(!canopy)yield* survey();
    dirty=false;lastX=sx;lastY=sy;lastZ=sz;lastDamage=damage;
    updateRoofs();
    yield* scan(sx,sy,sz);
    for(let start=0;start<bed.length;start+=32768){
      yield;
      crowns(sx,sy,sz,start,Math.min(start+32768,bed.length));
    }
  }
  return {light,update,invalidate(){dirty=true}};
}
