import {noise} from './biomes.js';
import {shoreline,smooth} from './regions.js';

// Trace drainage backwards from the sea across the surveyed hill country.
// A face going uphill downstream costs excavation. The running sill also
// penalises long cuts through a ridge, even when each step is small.
export function traceStreams(height,roadEdge){
  const step=16,x0=-3120,y0=-736,nx=242,ny=152,n=nx*ny;
  const X=k=>x0+k%nx*step,Y=k=>y0+Math.floor(k/nx)*step;
  const index=(x,y)=>Math.round((x-x0)/step)+nx*Math.round((y-y0)/step);
  const z=new Float64Array(n),cost=new Float64Array(n).fill(Infinity);
  const next=new Int32Array(n).fill(-1),sill=new Float64Array(n),resistance=new Float32Array(n);
  const queue=[];
  function push(k,d){
    let i=queue.length;
    while(i>0){
      const p=(i-1)>>1;
      if(queue[p].d<=d)break;
      queue[i]=queue[p];i=p;
    }
    queue[i]={k,d};
  }
  function pop(){
    const a=queue[0],b=queue.pop();
    if(queue.length){
      let i=0;
      while(i*2+1<queue.length){
        let j=i*2+1;
        if(j+1<queue.length&&queue[j+1].d<queue[j].d)j++;
        if(queue[j].d>=b.d)break;
        queue[i]=queue[j];i=j;
      }
      queue[i]=b;
    }
    return a;
  }
  for(let k=0;k<n;k++){
    const x=X(k),y=Y(k);
    // Keep out of the surveyed lake, castle, volcano, bog, town and cliffs.
    if(Math.hypot(x+110,y-1880)<568||(x>-2280&&x< -1920&&y>1190&&y<1510)||Math.hypot(x+2418,y-52)<180||
      Math.hypot(x+840,y-240)<414||Math.hypot(x+225,y-600)<185||
      x> -383&&y>(x<374?-390:-165)&&y<(x>370?1320:1285)||x>125&&y< -554||
      x> -1540&&y>1580&&x< -585){z[k]=Infinity;continue}
    if(x>=shoreline(y)){
      cost[k]=0;push(k,0);continue;
    }
    z[k]=height(x,y);
    // Vary substrate resistance at 94 m scale to break ties on nearly flat plains.
    resistance[k]=.23+.4*Math.max(0,1-roadEdge(x,y)/9)+1.6*noise(x/94,y/94,50)**2;
  }
  while(queue.length){
    const {k,d}=pop();
    if(d!==cost[k])continue;
    for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){
      if(!a&&!b||k%nx+a<0||k%nx+a>=nx)continue;
      const i=k+a+b*nx;
      if(!Number.isFinite(z[i])||cost[i]<=d)continue;
      const run=step*(a&&b?Math.SQRT2:1);
      const up=Math.max(0,z[k]-z[i]),cut=Math.max(0,sill[k]-z[i]);
      const trial=d+run*(resistance[i]+.095*cut*cut)+65*up+4*up*up;
      if(trial>=cost[i])continue;
      cost[i]=trial;next[i]=k;sill[i]=Math.max(sill[k],z[i]);push(i,trial);
    }
  }
  const sources=[[-3008,1088],[-3024,-432],[-2896,1456],[-2992,432],[-2768,-672],[-2144,1104]];
  // Each spring contributes once below a junction. The shared reach is
  // drawn and carved once, with the combined discharge of its tributaries.
  const nodes=new Map(),lines=[];
  for(const [x,y] of sources){
    const line=[];
    for(let k=index(x,y);k!==-1;k=next[k]){
      if(nodes.has(k)){line.push(nodes.get(k));break}
      const p={x:X(k),y:Y(k),k,q:0,parents:[]};
      nodes.set(k,p);line.push(p);
    }
    line[0].q=1;
    for(let j=1;j<line.length;j++)line[j].parents.push(line[j-1]);
    lines.push(line);
  }
  // Round the grid corners while keeping confluences fixed. A small
  // lateral offset produces bends between the 16 m survey stations.
  for(const line of lines){
    for(let pass=0;pass<5;pass++){
      const before=line.map(p=>[p.x,p.y]);
      for(let j=1;j<line.length-1;j++){
        const p=line[j],a=before[j-1],b=before[j+1];
        if(p.parents.length!==1)continue;
        p.x+=(a[0]+b[0]-2*p.x)*.28;p.y+=(a[1]+b[1]-2*p.y)*.28;
      }
    }
    for(let j=1;j<line.length-1;j++){
      const p=line[j],a=line[j-1],b=line[j+1];
      if(p.parents.length!==1)continue;
      const offset=11*(noise(p.x/49,p.y/49,37)-.5)/Math.hypot(b.x-a.x,b.y-a.y);
      p.x+=(a.y-b.y)*offset;p.y+=(b.x-a.x)*offset;
    }
  }
  // Grade a shallow bed below the surveyed low points. At saddles cut
  // through the lip rather than let the free surface climb downstream.
  const order=[...nodes.values()].sort((a,b)=>cost[b.k]-cost[a.k]);
  for(const p of order){
    p.level=Math.max(0,height(p.x,p.y)-.55);
    for(const a of p.parents){
      p.q+=a.q;
      p.level=Math.min(p.level,a.level-.0009*Math.hypot(p.x-a.x,p.y-a.y));
    }
    if(next[p.k]<0)p.level=0;
    p.width=2.95*Math.sqrt(p.q);
    p.depth=.39*Math.pow(p.q,.38);
  }
  // Ease abrupt drops upstream over several stations, preserving the
  // strictly falling profile and the common stage at each confluence.
  for(const p of order.reverse()){
    const b=nodes.get(next[p.k]);
    if(!b)continue;
    p.level=Math.min(p.level,b.level+.16*Math.hypot(b.x-p.x,b.y-p.y));
  }
  return lines;
}

// Rasterise the cross sections only near channel segments. The bed and
// current use the same local tangent and water level as the map.
export function carveStreams(r,lines,roadEdge){
  const {step,x0,y0,nx,ny}=r;
  // Point bars grow on the sheltered, inside bank of wide slow bends.
  // Leave the thalweg open. The higher tail blends back into the bank.
  const bars=r.sandbars=[];
  for(const line of lines)for(let l=2;l<line.length-2;l++){
    const a=line[l-2],p=line[l],b=line[l+2];
    const ax=p.x-a.x,ay=p.y-a.y,bx=b.x-p.x,by=b.y-p.y;
    const turn=(ax*by-ay*bx)/(Math.hypot(ax,ay)*Math.hypot(bx,by));
    const grade=(a.level-b.level)/(Math.hypot(ax,ay)+Math.hypot(bx,by));
    if(p.width<4||grade>.005||Math.abs(turn)<.17||roadEdge(p.x,p.y)<12||
      bars.some(bar=>Math.hypot(bar.x-p.x,bar.y-p.y)<62))continue;
    const len=Math.hypot(b.x-a.x,b.y-a.y),tx=(b.x-a.x)/len,ty=(b.y-a.y)/len;
    const off=Math.sign(turn)*p.width*.74;
    bars.push({x:p.x-ty*off,y:p.y+tx*off,tx,ty,grade,width:p.width,length:12+9*noise(p.x/74,p.y/74,28)});
  }
  for(const line of lines)for(let l=1;l<line.length;l++){
    const a=line[l-1],b=line[l],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    const fall=(a.level-b.level)/len;
    const i0=Math.max(0,Math.floor((Math.min(a.x,b.x)-x0-39)/step)),i1=Math.min(nx-1,Math.ceil((Math.max(a.x,b.x)-x0+39)/step));
    const j0=Math.max(0,Math.floor((Math.min(a.y,b.y)-y0-39)/step)),j1=Math.min(ny-1,Math.ceil((Math.max(a.y,b.y)-y0+39)/step));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const x=x0+i*step,y=y0+j*step,k=j*nx+i;
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(len*len)));
      const d=Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
      if(d>38)continue;
      const width=(a.width+(b.width-a.width)*t)*(.88+.24*noise(x/21,y/21,29));
      const bank=width-d;
      if(bank<=r.shore[k])continue;
      const h=a.level+(b.level-a.level)*t,depth=a.depth+(b.depth-a.depth)*t;
      const shape=Math.max(0,1-(d/width)**2);
      const speed=(.36+Math.min(1.95,6*Math.sqrt(fall)))*Math.sqrt(shape);
      r.shore[k]=bank;r.level[k]=h;
      r.target[k]=h-(bank>0?depth*shape:Math.max(-1.25,bank*.19));
      r.weight[k]=smooth((bank+29)/25)*smooth((shoreline(y)-x+16)/16);
      r.flowX[k]=speed*dx/len;r.flowY[k]=speed*dy/len;
      r.tone[k]=.16;r.gravel[k]=.34+.48*noise(x/22,y/22,12);
      r.rock[k]=smooth(fall/.09)*.65;r.foam[k]=smooth((fall-.026)/.1)*shape;
    }
  }
  for(const bar of bars){
    const {x,y,tx,ty,width,length}=bar;
    const cx=Math.round((x-x0)/step),cy=Math.round((y-y0)/step),reach=Math.ceil((length+5)/step);
    for(let j=cy-reach;j<=cy+reach;j++)for(let i=cx-reach;i<=cx+reach;i++){
      if(i<0||i>=nx||j<0||j>=ny)continue;
      const k=j*nx+i,dx=x0+i*step-x,dy=y0+j*step-y;
      const u=(dx*tx+dy*ty)/length,v=(dy*tx-dx*ty)/(width*.62);
      const q=u*u+v*v*(1+.35*u);
      if(q>1.6||r.shore[k]>.67*width||r.shore[k]< -3)continue;
      const deposit=smooth(1-q/1.6);
      r.sand[k]=Math.max(r.sand[k],smooth(1.6-q));
      r.gravel[k]*=1-deposit;
      r.target[k]=Math.max(r.target[k],r.level[k]+.32-.8*q);
      r.flowX[k]*=1-deposit;r.flowY[k]*=1-deposit;r.foam[k]*=1-deposit;
    }
  }
}

// A narrow channel can fall between two 16 m solver samples. Trace every
// crossed cell and connect diagonal steps through the lower of the two
// saddles. Represent the wetted section as an equivalent depth over dx,
// including at culverts underneath the unchanged road surface.
export function streamCells(lines,{x0,y0,dx,nx,ny},bed,paths=null){
  const cells=new Map();
  let path;
  function put(k,level,depth){
    if(path&&path.at(-1)!==k)path.push(k);
    const old=cells.get(k);
    if(!old||old.level>level)cells.set(k,{level,depth});
  }
  for(const line of lines){
    if(paths){path=[];paths.push(path)}
    let prev=-1;
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i];
      const steps=Math.ceil(4*Math.hypot(b.x-a.x,b.y-a.y)/dx);
      for(let j=0;j<=steps;j++){
        const t=j/steps,x=Math.round((a.x+(b.x-a.x)*t-x0)/dx),y=Math.round((a.y+(b.y-a.y)*t-y0)/dx);
        if(x<0||y<0||x>=nx||y>=ny){prev=-1;continue}
        const k=y*nx+x,level=a.level+(b.level-a.level)*t;
        const depth=(a.depth+(b.depth-a.depth)*t)*Math.min(1,4*(a.width+(b.width-a.width)*t)/(3*dx));
        if(prev>=0&&prev%nx!==x&&Math.floor(prev/nx)!==y){
          const u=prev-prev%nx+x,v=y*nx+prev%nx;
          put(bed[u]<bed[v]?u:v,(cells.get(prev).level+level)/2,depth);
        }
        put(k,level,depth);prev=k;
      }
    }
  }
  return cells;
}
