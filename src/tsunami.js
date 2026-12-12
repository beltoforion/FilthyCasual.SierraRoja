// One inundation field serves the water mesh, the hull and the bed. The expensive
// arrays and the terrain survey are needed only when a wave is called.
import {makeTsunamiFlow,tsunamiGrid,settleTsunami} from './tsunami-flow.js';
import {shoreline,smooth} from './regions.js';
import {surveyRock} from './geology.js';

const {nx,ny,x0,y0,dx}=tsunamiGrid,count=nx*ny;
const field=()=>new Float32Array(count);
const cell=(x,y)=>Math.round((x-x0)/dx)+nx*Math.round((y-y0)/dx);
function inside(x,y){return x>=x0&&y>=y0&&x<x0+(nx-1)*dx&&y<y0+(ny-1)*dx}
function sample(values,x,y){
  const u=(x-x0)/dx,v=(y-y0)/dx,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=i+j*nx;
  return (1-b)*((1-a)*values[k]+a*values[k+1])+b*((1-a)*values[k+nx]+a*values[k+nx+1]);
}

// Mobile load is a volume of sediment per unit bed area. Exchange with the
// bed and conservative upwind transport are separate from water mass. The
// erodible thickness and rate are game parameters, not a local soil survey.
export function moveSediment(flow,soil,dt){
  const {bed,depth,vx,vy}=flow,{load,next,change,limit}=soil;
  next.fill(0);
  for(let k=0;k<count;k++){
    const h=depth[k],u=vx[k],v=vy[k];
    if(!load[k]&&(!limit[k]||h<.08))continue;
    const speed2=u*u+v*v;
    const shear=6.13125*speed2/Math.cbrt(Math.max(.12,h));
    const transport=h<.08?0:Math.min(.035*h,.00012*Math.max(0,shear-7));
    let mass=load[k];
    // Faster exchange in shallow, slack water. A drying cell strands its load.
    const delta=mass>transport?Math.min(.95-change[k],(mass-transport)*(h<.08?1:dt/(1+.24*h))):
      -Math.min(Math.max(0,limit[k]+change[k]),(transport-mass)*dt*.45);
    change[k]+=delta;bed[k]+=delta;mass-=delta;
    if(mass<=0)continue;
    const fraction=Math.min(dt/dx,1/(Math.abs(u)+Math.abs(v)+1e-6));
    const east=mass*Math.abs(u)*fraction,north=mass*Math.abs(v)*fraction;
    next[k]+=mass-east-north;
    const i=k%nx;
    if(u>0?i<nx-1:i>0)next[k+(u>0?1:-1)]+=east;
    if(v>0?k<count-nx:k>=nx)next[k+(v>0?nx:-nx)]+=north;
  }
  soil.load=next;soil.next=load;
}

// Extend the free surface into the first dry cell, cutting the edge where it
// meets the rising bed. Interpolating bed+depth across a dry mountain instead
// would draw a steep sheet of water climbing the mountain.
function surface(flow,level,wet){
  const {depth,bed}=flow;
  for(let k=0;k<count;k++){
    const h=depth[k];
    if(h>.025){level[k]=bed[k]+h;wet[k]=h;continue}
    // Include both diagonal edges of the rendered triangles. Where two
    // pools flank a ridge, never lift the lower one up to the upper pool.
    const i=k%nx;
    let z=Infinity;
    if(i&&depth[k-1]>.025)z=bed[k-1]+depth[k-1];
    if(i<nx-1&&depth[k+1]>.025)z=Math.min(z,bed[k+1]+depth[k+1]);
    if(depth[k+nx]>.025)z=Math.min(z,bed[k+nx]+depth[k+nx]);
    if(depth[k-nx]>.025)z=Math.min(z,bed[k-nx]+depth[k-nx]);
    if(i&&depth[k+nx-1]>.025)z=Math.min(z,bed[k+nx-1]+depth[k+nx-1]);
    if(i<nx-1&&depth[k-nx+1]>.025)z=Math.min(z,bed[k-nx+1]+depth[k-nx+1]);
    level[k]=Math.min(z,bed[k]);
    wet[k]=z===Infinity?-dx:Math.min(0,z-bed[k]);
  }
  // Blend the remote fringe back into the procedural world. Keep the
  // solver's outflow independent of the mesh and hull interpolation.
  for(let j=0;j<ny;j++){
    const side=Math.min(j,ny-1-j,16);
    for(let i=0;i<nx;i++){
      if(side===16&&i===16)i=nx-16;
      const k=j*nx+i;
      const w=smooth(Math.min(side,i,nx-1-i)/16);
      level[k]=Math.max(0,bed[k])*(1-w)+w*level[k];
      wet[k]*=w;
    }
  }
}

export function makeTsunami(route){
  let flow=null,soil,level,wet,force,previous,settled,preparing=null,elapsed=0,frame=0,dirty=false;
  const wave={active:false,time:0,version:0,mix:1,change:null,water:null,last:null,
    start,step,levelAt,current,height:(x,y)=>wave.change&&inside(x,y)?sample(wave.change,x,y):0,
    beginHeal(){
      preparing=settled=flow=soil=level=wet=force=previous=null;
      wave.active=false;wave.water=wave.last=wave.change=null;wave.version++;dirty=false;wave.time=0;
    },
    endHeal(){},
    takeBed(){if(dirty){dirty=false;return wave.change}},
    restoreBed(bed){
      if(wave.active||!bed)return;
      // v619 saved 251 columns with the same eastern edge and row spacing.
      if(bed.length===251*ny){
        const expanded=field();
        for(let j=0;j<ny;j++)expanded.set(bed.subarray(j*251,(j+1)*251),(j+1)*nx-251);
        bed=expanded;
      }
      if(bed.length===count){wave.change=bed;wave.version++}
    }
  };
  function start(){
    if(wave.active||route.heal?.active)return false;
    wave.active=true;wave.time=elapsed=frame=0;
    settled=null;preparing=survey();
    return true;
  }
  function* survey(){
    const ground=field(),roughness=field().fill(.025),limit=field(),exposed=new Uint8Array(count);
    const density=new Uint16Array(count);
    const buildings=[];
    route.impacts?.syncStructures();
    for(const list of route.obstacles?.values()??[])for(const {x,y} of list)if(inside(x,y))density[cell(x,y)]++;
    for(const [a,b,c,d] of route.rainShelters??[]){
      const cx=(a+c)/2,cy=(b+d)/2;
      if(inside(cx,cy)){
        // Use the short side of the footprint as a proxy for resistance.
        // A long, narrow shelter still behaves like a light structure.
        const width=Math.min(c-a,d-b);
        const endurance=15*Math.max(.7,Math.min(1.7,.6+width/20));
        buildings.push({x:cx,y:cy,k:cell(cx,cy),endurance,stress:0});
      }
      for(let y=b;y<=d+dx/2;y+=dx/2)for(let x=a;x<=c+dx/2;x+=dx/2)
        if(inside(x,y))roughness[cell(x,y)]=.055;
    }
    const change=wave.change??field();
    // The driving surface includes talus, but many cliff faces and mesa
    // tops are built separately. Use the actual rock patches for the bed.
    const rock=field().fill(-Infinity);
    yield* surveyRock(route.rockTiles,tsunamiGrid,rock);
    for(let j=0;j<ny;j++){
      const y=y0+j*dx,coast=shoreline(y);
      for(let i=0;i<nx;i++){
        const x=x0+i*dx,k=j*nx+i,near=route.nearest(x,y);
        const floor=route.ground(x,y,near);
        const solid=near.d>near.half+2&&rock[k]>floor+.5;
        const z=(solid?rock[k]:floor)+(route.impacts?.craterHeight(x,y)??0)+(route.lava?.height(x,y)??0);
        ground[k]=z+change[k];
        // The pier restaurant stands on piles over the sea.
        // Count exposed structures even where the bed itself is submerged.
        if(roughness[k]>.05||z>=0&&x<=coast)exposed[k]=1;
        if(z<0||x>coast){roughness[k]=.025;continue}
        if(solid){roughness[k]=.045;continue}
        if(density[k]>1)roughness[k]=Math.max(.036,roughness[k]);
        limit[k]=near.d<near.half+2||roughness[k]>.05?.16:coast-x<95?1.6:z<15?.94:.52;
      }
      if(j%4===3)yield;
    }
    const initialDepth=flow?.depth;
    flow=makeTsunamiFlow({ground,shoreline,roughness,initialDepth});
    wave.change=change;
    soil={limit,exposed,buildings,change,load:field(),next:field()};
    level=field();wet=field();force=field();previous=new Uint8Array(count);
    wave.water=new Float32Array(count*4);wave.last=wave.water.slice();
    update();wave.last.set(wave.water);
  }
  function update(){
    surface(flow,level,wet);
    const {vx,vy}=flow;
    const data=wave.last;wave.last=wave.water;wave.water=data;
    for(let k=0;k<count;k++){
      data[4*k]=level[k];data[4*k+1]=wet[k];data[4*k+2]=vx[k];data[4*k+3]=vy[k];
    }
    wave.version++;
  }
  function damage(dt){
    if(!route.impacts)return;
    const {depth,vx,vy,bed}=flow;
    for(let k=0;k<count;k++){
      if(!soil.exposed[k]||depth[k]<.12||previous[k]===255)continue;
      // Momentum flux per metre of exposed wall; shallow, fast return
      // currents can be just as destructive as the incoming surge.
      const flux=Math.min(3.5,depth[k])*(vx[k]*vx[k]+vy[k]*vy[k]);
      force[k]=Math.min(1,force[k]+dt*Math.max(0,flux-3)/250);
      const load=Math.min(255,Math.floor(force[k]*4)*64);
      if(load<=previous[k])continue;
      previous[k]=load;
      const x=x0+(k%nx)*dx,y=y0+Math.floor(k/nx)*dx;
      const dir=Math.round(Math.atan2(vy[k],vx[k])*128/Math.PI)&255;
      route.impacts.surge(x,y,dx,load,dir);
    }
    // A brief impact can take down trees. Walls need sustained loading,
    // even during backwash. These are gameplay parameters: currents below
    // the yield threshold do no damage. Cap the rate at one second of
    // full load per simulated second, even for an extreme first impact.
    let changed=false;
    for(const house of soil.buildings){
      const {x,y,k}=house;
      if(house.stress>=1||depth[k]<.12)continue;
      const h=Math.min(3.5,depth[k]+Math.min(0,bed[k]));
      const flux=h*(vx[k]*vx[k]+vy[k]*vy[k]);
      if(flux<=70)continue;
      house.stress+=dt*Math.min(1,(flux-70)/900)/house.endurance;
      if(house.stress<1)continue;
      const dir=Math.round(Math.atan2(vy[k],vx[k])*128/Math.PI)&255;
      changed=route.impacts.surgeBuilding(x,y,dir)||changed;
    }
    if(changed)route.impacts.finishSurge();
  }
  function step(dt){
    if(!wave.active)return;
    if(preparing){
      const start=performance.now();
      do{if(preparing.next().done){preparing=null;break}}while(performance.now()-start<5);
      return;
    }
    elapsed+=dt;
    // Keep solving through the backwash and the reflected waves. Once the
    // surge has spent 15 minutes draining, relax the residual flow toward
    // the spill levels of the surviving pools over a further three minutes.
    while(elapsed+1e-9>=(frame<3000?.1:.2)&&wave.active){
      const tick=frame<3000?.1:.2;
      elapsed-=tick;frame++;
      wave.time=frame<=3000?frame*.1:300+(frame-3000)*.2;
      if(wave.time<=900){
        flow.step(tick);
        if(frame%2===0||tick===.2){moveSediment(flow,soil,.2);dirty=true}
        if(frame%5===0)damage(tick*5);
      }else{
        if(!settled)settled=settleTsunami({...flow,depth:flow.depth.slice(),vx:field(),vy:field()});
        const fraction=1/(6901-frame);
        for(let k=0;k<count;k++){
          flow.depth[k]+=(settled.depth[k]-flow.depth[k])*fraction;
          flow.vx[k]*=1-fraction;flow.vy[k]*=1-fraction;
        }
        if(frame===6900){wave.active=false;soil=previous=force=settled=null}
      }
      update();
    }
    wave.mix=wave.active?Math.max(0,elapsed/(frame<3000?.1:.2)):1;
  }
  // Sample the same two triangles and the same two instants as the mesh.
  function sampleWater(x,y,channel){
    const u=(x-x0)/dx,v=(y-y0)/dx,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    const k=4*(i+j*nx)+channel;
    const value=data=>a+b<=1?data[k]*(1-a-b)+data[k+4]*a+data[k+4*nx]*b:
      data[k+4*(nx+1)]*(a+b-1)+data[k+4]*(1-b)+data[k+4*nx]*(1-a);
    return value(wave.last)*(1-wave.mix)+value(wave.water)*wave.mix;
  }
  function levelAt(x,y){
    if(!flow||!inside(x,y)||sampleWater(x,y,1)<.04)return null;
    const z=sampleWater(x,y,0);
    return z>.035?z:null;
  }
  function current(x,y,out){
    if(levelAt(x,y)==null)return false;
    out[0]=sampleWater(x,y,2);out[1]=sampleWater(x,y,3);return true;
  }
  return wave;
}
