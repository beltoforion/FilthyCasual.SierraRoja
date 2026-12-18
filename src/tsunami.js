// Shared water field for weather, sea, channels, flooded terrain and biota.
// A tsunami changes the open boundary. It never replaces existing storage.
import {finishSteps} from './engine/steps.js';
import {floodDepth,incident,makeTsunamiFlow,tsunamiGrid} from './tsunami-flow.js';
import {smooth} from './regions.js';
import {boundaryField,connectedWater,makeWaterSupply,suppliedDepth} from './water-boundary.js';
import {makeRiverBed} from './river-bed.js';
import {makeChannelFlow} from './channel-flow.js';
import {streamCells} from './streams.js';
import {rainStrength,snowCoverage} from './water-air.js';
import {makeFineFlow} from './fine-flow.js';
import {makeFloodWalls} from './flood-walls.js';
import {outsideTemperature} from './temperature.js';
import {makeWaterCycle} from './water-cycle.js';
import {makeEarthworks} from './road-works.js';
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
export function moveSediment(flow,soil,dt,runoff=false){
  const minimum=runoff ? .065 : .08;
  const {bed,depth,vx,vy}=flow,{load,next,change,limit}=soil;
  let moved=false;
  next.fill(0);
  for(let k=0;k<count;k++){
    const h=depth[k],u=vx[k],v=vy[k];
    if(!load[k]&&(!limit[k]||h<minimum))continue;
    const speed2=u*u+v*v;
    const shear=6.13125*speed2/Math.cbrt(Math.max(.12,h));
    // Even shallow concentrated runoff entrains fine sediment. Thin
    // sheet flow does not cut channels across the whole hillside.
    const transport=h<minimum?0:Math.min(.035*h,(runoff ? .000035 : .00012)*Math.max(0,shear-(runoff?9:7)));
    let mass=load[k];
    // Faster exchange in shallow, slack water. A drying cell strands its load.
    const delta=mass>transport?Math.min(.95-change[k],(mass-transport)*(h<minimum?1:dt/(1+.24*h))):
      -Math.min(Math.max(0,limit[k]+change[k]),(transport-mass)*dt*.45);
    if(delta)moved=true;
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
  if(moved)soil.temperature?.invalidate();
}

// Extend the free surface into the first dry cell, cutting the edge where it
// meets the rising bed. Interpolating bed+depth across a dry mountain instead
// would draw a steep sheet of water climbing the mountain.
function surface(flow,level,wet,cliff){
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
    // A cliff top blocks flow, but a vertical face does not form a ramp
    // across the 16 m cell. Clip at the rock's foot. Zero still excludes
    // dry triangles and the hull on the summit, and the rock occludes
    // the water where the face projects beyond the sample.
    wet[k]=z===Infinity?-dx:Math.min(0,z-bed[k]+cliff[k]);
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

export function makeWaterSystem(route){
  let flow=null,soil,level,wet,force,previous,cycle,preparing=null,elapsed=0,frame=0,dirty=false;
  let unpublished=false,settling=null,bankWork=null,bankSnapshot=null;
  let pending=null,waterDirty=false,weatherTime=0;
  let bankTime=0,terrain=null,nextImpact=0,lavaRow=0,lavaRows=0;
  const earth=makeEarthworks(reshape);
  const precipitationAt=(x,y)=>cycle&&inside(x,y)?rainStrength(cycle.air.rainRate[cycle.air.tiles[cell(x,y)]]):0;
  const snowingAt=(x,y)=>!!cycle&&inside(x,y)&&cycle.snowingAt(cell(x,y));
  const wave={earth,wetAt,markWaterDirty(){waterDirty=true},grade(cuts){
    for(const cut of cuts)earth.write(...cut);
    waterDirty=true;
  },crest:40,banks:null,active:false,visible:false,cycle:null,marine:null,reserve:null,time:0,version:0,airVersion:0,mix:1,change:null,water:null,last:null,cliff:null,
    get updating(){return settling!==null},
    start,step,seedSlab,pushSlab,levelAt,current,seaOffset,stressAt,baseLevel,waterAt,bedAt,displacement,
    temperatureAt:(x,y,z,weather)=>outsideTemperature(x,y,z,weather,precipitationAt(x,y)),
    snowingAt,
    snowAt:(x,y)=>cycle&&inside(x,y)?snowCoverage(sample(cycle.snow,x,y)):0,
    cloudAt:(x,y)=>cycle&&inside(x,y)?cycle.air.cover(cell(x,y)):0,
    rainAt:(x,y)=>snowingAt(x,y)?0:precipitationAt(x,y),
    dampAt:(x,y)=>cycle&&inside(x,y)?Math.min(1,cycle.soil[cell(x,y)]/.045):0,
    restoreWater(data){
      if(!flow&&data?.depth?.length===count)pending=data;
    },
    takeWater(){
      finishTick();
      if(!flow||!waterDirty)return null;
      waterDirty=false;
      // IndexedDB clones these typed arrays synchronously on put.
      return {depth:flow.depth,fine:flow.fine?.save(),load:soil.load,vx:wave.active?flow.vx:null,vy:wave.active?flow.vy:null,
        earth:earth.tiles,bridges:route.crossings?.save(),active:wave.active,crest:wave.crest,frame,bankTime,bankAges:route.bankHabitat?.save(),marshAge:cycle.marshAge,marshStage:cycle.marshStage,
        snow:cycle.snow,vapour:cycle.air.vapour,cloud:cycle.air.cloud,soil:cycle.soil,wetTime:cycle.wetTime,quietTime:cycle.quietTime};
    },
    height:(x,y)=>wave.change&&inside(x,y)?sample(wave.change,x,y)+earth.sample(x,y):0,
    beginHeal(){
      unpublished=false;bankWork=bankSnapshot=settling=preparing=flow=soil=level=wet=wave.cliff=force=previous=null;
      cycle=wave.cycle=wave.marine=wave.reserve=pending=terrain=null;
      earth.restore();route.crossings?.restore();wave.banks=null;bankTime=0;route.bankHabitat?.restore();
      nextImpact=lavaRow=lavaRows=0;
      wave.visible=waterDirty=false;weatherTime=elapsed=frame=0;wave.mix=1;
      wave.active=false;wave.water=wave.last=wave.change=null;wave.version++;dirty=false;wave.time=0;
    },
    endHeal(){},
    takeBed(){finishTick();if(dirty){dirty=false;return wave.change}},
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
  // Move snow in cell-sized steps with the avalanche. Each transfer
  // removes exactly the water equivalent it adds to the next column.
  function seedSlab(x,y){
    if(!cycle||!inside(x,y))return;
    const k=cell(x,y);
    for(const i of [k,k+1,k-1,k+nx,k-nx])if(!wave.marine[i])cycle.addSnow(i,.00036);
    waterDirty=true;
  }
  function pushSlab(x,y,X,Y){
    if(!cycle||!inside(x,y)||!inside(X,Y))return;
    const a=cell(x,y),b=cell(X,Y);
    if(a===b||!cycle.snow[a])return;
    const moved=.9*cycle.snow[a];cycle.snow[a]-=moved;
    if(wave.marine[b])flow.depth[b]+=moved;
    else cycle.addSnow(b,moved);
    waterDirty=true;
  }
  function start(crest=40){
    if(wave.active||pending?.active||route.heal?.active)return false;
    if(![5,15,30,40,50].includes(crest))return false;
    finishTick();
    wave.crest=crest;wave.active=true;wave.time=elapsed=frame=0;
    if(flow){
      weatherTime=0;
      flow.fine=makeFineFlow(flow,route,soil.buildings);
      flow.time=0;flow.syncDepth();previous.fill(0);force.fill(0);
      for(const house of soil.buildings)house.stress=0;
    }else preparing??=survey();
    return true;
  }
  function baseLevel(x,y){
    if(flow&&soil?.closed&&inside(x,y)&&soil.closed[cell(x,y)])return null;
    if(route.waters)for(const body of route.waters){
      const z=body(x,y);
      if(z!=null)return z;
    }
    return null;
  }
  function* survey(){
    const initial=field(),permeability=field();
    terrain=field();earth.restore(pending?.earth);route.crossings?.restore(pending?.bridges);
    const impacts=route.impacts?.impacts??[];
    while(nextImpact<impacts.length&&impacts[nextImpact].settled)nextImpact++;
    const stages=new Map();
    const ground=field(),roughness=field().fill(.025),limit=field(),exposed=new Uint8Array(count);
    const density=new Uint16Array(count);
    const buildings=[];
    route.impacts?.syncStructures();
    for(const list of route.obstacles?.values()??[])for(const {x,y} of list)if(inside(x,y))density[cell(x,y)]++;
    for(const box of route.rainShelters??[]){
      const [a,b,c,d]=box;
      const cx=(a+c)/2,cy=(b+d)/2;
      if(inside(cx,cy)){
        // Use the short side of the footprint as a proxy for resistance.
        // A long, narrow shelter still behaves like a light structure.
        const width=Math.min(c-a,d-b);
        const endurance=15*Math.max(.7,Math.min(1.7,.6+width/20));
        buildings.push({x:cx,y:cy,k:cell(cx,cy),box,endurance,stress:0});
      }
      for(let y=b;y<=d+dx/2;y+=dx/2)for(let x=a;x<=c+dx/2;x+=dx/2)
        if(inside(x,y))roughness[cell(x,y)]=.055;
    }
    const change=wave.change??field();
    // The driving surface includes talus, but many cliff faces and mesa
    // tops are built separately. Use the actual rock patches for the bed.
    const rock=field().fill(-Infinity);
    yield* surveyRock(route.rockTiles,tsunamiGrid,rock,route.rockMeshes);
    for(let j=0;j<ny;j++){
      const y=y0+j*dx;
      for(let i=0;i<nx;i++){
        const x=x0+i*dx,k=j*nx+i,near=route.nearest(x,y);
        const floor=route.ground(x,y,near);
        const solid=near.d>near.half+2&&rock[k]>floor+.5;
        terrain[k]=earth.sample(x,y)+(route.impacts?.craterHeight(x,y)??0)+(route.lava?.height(x,y)??0);
        const z=(solid?rock[k]:floor)+terrain[k];
        ground[k]=z-terrain[k];
        const native=baseLevel(x,y);
        if(native!=null&&native>0&&native>z-terrain[k]){
          stages.set(k,native);initial[k]=native-ground[k];
        }
        permeability[k]=roughness[k]>.05||near.d<=near.half ? .04 : solid ? .12 : density[k] ? .95 : .64;
        // Reuse the survey scratch buffer for the gap above the local terrain.
        rock[k]=solid?rock[k]-floor:0;
        // The pier restaurant stands on piles over the sea.
        // Count exposed structures even where the bed itself is submerged.
        if(roughness[k]>.05||density[k]||z>=0)exposed[k]=1;
        if(solid){roughness[k]=.045;continue}
        if(density[k]>1)roughness[k]=Math.max(.036,roughness[k]);
        // Available sediment follows the substrate. The same current
        // can scour loose deposits inland or along a newly exposed bank.
        limit[k]=near.d<=near.half||roughness[k]>.05?.16:1.6;
      }
      if(j%4===3)yield;
    }
    const originalSea=connectedWater(ground,nx,ny,initial);
    const lines=[...route.streams??[],...route.tributaries??[]],paths=[];
    if(lines.length){
      for(const [k,{level,depth}] of streamCells(lines,tsunamiGrid,ground,paths)){
        if(originalSea[k]||level<=0)continue;
        // Allow later rockfall, craters, lava and sediment to change the bed.
        ground[k]=level-depth;
        stages.set(k,level);
      }
    }
    const walls=makeFloodWalls(tsunamiGrid,route,buildings);
    const channels=makeChannelFlow(tsunamiGrid,lines,paths,stages,ground,originalSea,walls);
    const heads=channels.springs.map(s=>s.k);
    const supply=makeWaterSupply(tsunamiGrid,stages,heads);
    const {channel,marine,reserve}=supply;
    for(let k=0;k<count;k++)ground[k]+=terrain[k]+change[k];
    supply.refresh(ground);
    flow=makeTsunamiFlow({ground,roughness,channel,barriers:channels.barriers,wave:t=>incident(t,wave.crest,!!route.townscape)});
    for(let k=0;k<count;k++){
      flow.depth[k]=pending?.depth[k]??reserve[k];
      if(!marine[k])reserve[k]=Math.min(reserve[k],flow.depth[k]);
    }
    wave.marine=marine;wave.reserve=reserve;
    cycle=wave.cycle=makeWaterCycle(flow,{reserve,marine,permeability,lava:route.lava,route});
    const load=pending?.load??field(),fine=pending?.fine;
    if(pending){
      cycle.restoreSnow(pending.snow);
      for(const key of ['soil','wetTime','quietTime'])cycle[key].set(pending[key]);
      route.bankHabitat?.restore(pending.bankAges);
      bankTime=pending.bankTime??0;
      if(pending.marshAge)cycle.marshAge.set(pending.marshAge);
      if(pending.marshStage)cycle.marshStage.set(pending.marshStage);
      cycle.air.vapour.set(pending.vapour);cycle.air.cloud.set(pending.cloud);
      if(pending.active){
        wave.crest=pending.crest??40;wave.active=true;frame=pending.frame;
        flow.time=wave.time=frame<=3000?frame*.1:300+(frame-3000)*.2;
        flow.vx.set(pending.vx);flow.vy.set(pending.vy);
      }
      pending=null;
    }
    if(wave.active)flow.fine=makeFineFlow(flow,route,buildings,fine);
    flow.syncDepth();
    wave.change=change;
    soil={temperature:cycle.temperature,limit,exposed,buildings,change,load,next:field(),stages,supply,channels,originalSea,closed:new Uint8Array(count)};
    refineChannels();
    markDetached();
    if(route.waterRegions){
      wave.banks=makeRiverBed([...route.waterRegions,boundaryField(route.ground)],tsunamiGrid);
      wave.banks.update(change,terrain,soil.closed,soil.channels,flow.depth);
    }
    wave.airVersion++;wave.cliff=rock;level=field();wet=field();force=field();previous=new Uint8Array(count);
    wave.water=new Float32Array(count*4);wave.last=wave.water.slice();
    update();wave.last.set(wave.water);
    route.bankHabitat?.step(wave,0);
  }
  function update(){
    surface(flow,level,wet,wave.cliff);
    const {vx,vy}=flow;
    let show=wave.active||soil.newInlet;
    const data=wave.last;wave.last=wave.water;wave.water=data;
    for(let k=0;k<count;k++){
      // The fine bed supplies channel depth. The mobile column carries its
      // excess, including any water that spills beyond the initial banks.
      const h=wave.marine[k]?wet[k]:wet[k]-wave.reserve[k];
      data[4*k]=level[k];data[4*k+1]=h;data[4*k+2]=vx[k];data[4*k+3]=vy[k];
      if(!show&&(wave.marine[k]?Math.abs(level[k])>.035&&wet[k]>0:h>.035))show=true;
    }
    unpublished=false;wave.visible=show;wave.version++;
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
      const {x,y}=house;
      if(house.stress>=1)continue;
      // The centre may stay dry as the wave hits the outside facade.
      const f=flow.fine,probes=f?.probes.get(house),local=probes?.length;
      const H=local?f.h:depth,U=local?f.u:vx,V=local?f.v:vy;
      let k=house.k,flux=0;
      for(const q of local?probes:house.probes??[k]){
        if(H[q]<.12)continue;
        const h=Math.min(3.5,H[q]+Math.min(0,bed[local?f.owner[q]:q]));
        const force=h*(U[q]*U[q]+V[q]*V[q]);
        if(force>flux){flux=force;k=q}
      }
      if(flux<=70)continue;
      house.stress+=dt*Math.min(1,(flux-70)/900)/house.endurance;
      if(house.stress<1)continue;
      const dir=Math.round(Math.atan2(V[k],U[k])*128/Math.PI)&255;
      changed=route.impacts.surgeBuilding(x,y,dir)||changed;
    }
    if(changed)route.impacts.finishSurge();
    flow.fine?.refresh();
    if(soil.channels.refreshWalls())cycle.temperature.invalidate();
  }
  // Rain can initialise the field long before a crater or lava dam forms.
  // Change the bed under existing water, leaving the column volume alone.
  function reshape(i,j){
    const x=x0+i*dx,y=y0+j*dx,k=i+j*nx;
    const dz=earth.sample(x,y)+(route.impacts?.craterHeight(x,y)??0)+(route.lava?.height(x,y)??0);
    if(Math.fround(dz)!==terrain[k])cycle?.temperature.invalidate();
    flow.bed[k]+=dz-terrain[k];terrain[k]=dz;
  }
  function updateTerrain(){
    const impacts=route.impacts?.impacts;
    while(impacts&&nextImpact<impacts.length&&impacts[nextImpact].settled){
      const {x,y,r}=impacts[nextImpact++],reach=3*r+dx;
      const left=Math.max(0,Math.floor((x-reach-x0)/dx)),right=Math.min(nx-1,Math.ceil((x+reach-x0)/dx));
      for(let j=Math.max(0,Math.floor((y-reach-y0)/dx));j<ny&&y0+j*dx<=y+reach;j++)
        for(let i=left;i<=right;i++)reshape(i,j);
    }
    const lava=route.lava,box=lava?.map;
    if(!box)return;
    if(lava.erupting||lava.split>=0||box.flowing)lavaRows=ny;
    // Spread the survey over eight ticks, then finish the last pass.
    if(!lavaRows)return;
    if(earth.bury(lava))waterDirty=true;
    const left=Math.max(0,Math.floor((box.x0-x0)/dx)),right=Math.min(nx-1,Math.ceil((box.x0+box.n*box.cell-x0)/dx));
    for(let j=lavaRow;j<ny;j+=8){
      if(y0+j*dx<box.y0||y0+j*dx>box.y0+box.rows*box.cell)continue;
      for(let i=left;i<=right;i++)reshape(i,j);
    }
    lavaRow=(lavaRow+1)%8;lavaRows=Math.max(0,lavaRows-Math.ceil(ny/8));
  }
  // Stop drawing a supplied bed when a dam disconnects it. Its actual
  // water column remains in the solver and can drain, soak in or evaporate.
  function markDetached(){
    const {originalSea,closed,stages,supply}=soil;
    soil.newInlet=false;
    for(let k=0;k<count;k++){
      closed[k]=originalSea[k]&&!supply.marine[k]?1:0;
      if(supply.marine[k]&&!originalSea[k])soil.newInlet=true;
    }
    for(const k of stages.keys())if(!supply.channel[k]&&!supply.marine[k])closed[k]=1;
  }
  function refineChannels(){
    const box=route.lava?.map?.rect,impacts=route.impacts?.impacts;
    const changed=earth.tiles.size||impacts?.length||(box&&box[2]>=box[0]);
    if(!changed&&!soil.refined)return;
    soil.refined=!!changed;
    soil.channels.refine((x,y,r)=>{
      if(box&&x+r>=box[0]&&x-r<=box[2]&&y+r>=box[1]&&y-r<=box[3])return true;
      if(impacts?.some(p=>Math.abs(p.x-x)<p.r*3+r&&Math.abs(p.y-y)<p.r*3+r))return true;
      if(earth.tiles.size){
        const k=cell(x,y);
        for(let j=-2;j<=1;j++)for(let i=-2;i<=1;i++)if(earth.tiles.has(k+i+j*nx))return true;
      }
      return false;
    },displacement);
  }
  // The detailed river ribbons are derived data. Take a consistent
  // snapshot, then let the live water solver continue between slices.
  function queueBanks(){
    if(bankWork)return;
    bankSnapshot??={change:field(),terrain:field(),closed:new Uint8Array(count),
      depth:new Float64Array(count),current:field()};
    const b=bankSnapshot;
    b.change.set(wave.change);b.terrain.set(terrain);b.closed.set(soil.closed);
    b.depth.set(flow.depth);b.current.set(soil.channels.current);
    const {directed,reference}=soil.channels;
    bankWork=wave.banks.updateSteps(b.change,b.terrain,b.closed,{directed,reference,current:b.current},b.depth);
  }
  function* refreshBanks(dt,sliced){
    if(!wave.active&&soil.channels.refreshWalls())cycle.temperature.invalidate();
    refineChannels();
    soil.supply.refresh(flow.bed);
    yield;
    markDetached();
    yield;
    yield* soil.channels.steps(flow.depth,dt,cycle.budget,flow.bed);
    yield;
    for(const k of soil.stages.keys()){
      if(!wave.marine[k])wave.reserve[k]=Math.min(wave.reserve[k],flow.depth[k]);
    }
    bankTime=(bankTime+1)%5;
    if(!bankTime&&wave.banks){
      if(sliced)queueBanks();
      else yield* wave.banks.updateSteps(wave.change,terrain,soil.closed,soil.channels,flow.depth);
    }
  }
  function* weatherTick(fast,span,weather,sliced){
    updateTerrain();
    yield* refreshBanks(span,sliced);
    const wetLand=yield* cycle.weatherSteps(span,weather);
    yield;
    let changed=fast;
    if(fast)flow.syncDepth();
    else{
      changed=cycle.runoff()||wetLand||wave.visible||soil.channels.springs.length>0;
      yield;
      if(changed){
        moveSediment(flow,soil,span,true);
        dirty=true;
      }
    }
    cycle.exposure(span);
    yield;
    if(changed)update();
    // Publish the new air map together with the corresponding water
    // surface and wet times. The GPU packs them in a single upload.
    wave.airVersion++;waterDirty=true;
    if(route.bankHabitat){
      // Probe the same fifth of the roots in smaller, disjoint groups.
      for(let i=0;i<16;i++){
        yield;
        route.bankHabitat.step(wave,5,bankTime+5*i,80);
      }
    }
  }
  function* waterTick(tick,weather,sliced){
    const fast=wave.active;
    if(fast){
      unpublished=true;frame++;wave.time=frame<=3000?frame*.1:300+(frame-3000)*.2;
      flow.step(tick,cycle.snowPresent?cycle.snow:null,wave.reserve);
      yield;
      if(frame%2===0||tick===.2){moveSediment(flow,soil,.2);dirty=true;yield}
      if(frame%5===0){damage(tick*5);yield}
    }
    weatherTime+=tick;
    if(weatherTime>=1-1e-8){
      const span=weatherTime;weatherTime=0;
      yield* weatherTick(fast,span,weather,sliced);
    }else if(fast){update();waterDirty=true}
    if(wave.active&&wave.time>=900){wave.active=false;flow.fine=null}
  }
  function finishTick(){
    if(settling){finishSteps(settling);settling=null}
  }
  function step(dt,weather=null,budgetMs=Infinity){
    if(route.heal?.active)return;
    const storm=weather?.storm===true,showers=weather?.showers;
    if(!flow&&!preparing){
      if(!pending&&!storm&&!showers&&!weather?.snow&&!route.bankHabitat&&!route.streams?.length&&!route.tributaries?.length)return;
      preparing=survey();
    }
    if(preparing){
      const start=performance.now(),budget=wave.active||pending?5:1.5;
      do{if(preparing.next().done){preparing=null;break}}while(performance.now()-start<budget);
      if(preparing)return;
    }
    elapsed+=dt;
    const sliced=Number.isFinite(budgetMs),deadline=sliced?performance.now()+budgetMs:Infinity;
    if(bankWork){
      const until=sliced?performance.now()+Math.min(1.4,budgetMs*.4):Infinity;
      do{
        if(bankWork.next().done){bankWork=null;break}
      }while(performance.now()<until);
    }
    // Never force an entire weather/erosion tick on a single frame when
    // switching playback speed. Only saves and explicit offline steps flush.
    for(;;){
      if(settling){
        if(!sliced)finishTick();
        else if(settling.next().done)settling=null;
        if(sliced&&performance.now()>=deadline)break;
        if(settling)continue;
      }
      const tick=wave.active?(frame<3000?.1:.2):1;
      if(elapsed+1e-9<tick)break;
      elapsed-=tick;
      settling=waterTick(tick,{...weather},sliced);
    }
    wave.mix=wave.active&&!unpublished?Math.min(1,Math.max(0,elapsed/(frame<3000?.1:.2))):1;
  }
  function seaOffset(x,y){
    if(!flow||!inside(x,y)||!wave.marine[cell(x,y)])return 0;
    const h=sampleWater(x,y,1);
    // A drawn-down shelf may emerge. Dry vertices in surface() carry
    // shoreline extrapolation, so clamp them to the exposed bed.
    return h>0?sampleWater(x,y,0):Math.min(0,sample(flow.bed,x,y));
  }
  function displacement(x,y){
    return wave.height(x,y)+(route.impacts?.craterHeight(x,y)??0)+(route.lava?.height(x,y)??0);
  }
  function bedAt(x,y){return route.ground(x,y)+displacement(x,y)}
  // Mean surface at the root, without individual wind waves.
  function waterAt(x,y){
    const flood=levelAt(x,y),native=baseLevel(x,y);
    if(native!=null)return flood==null?native:Math.max(native,flood);
    if(flood!=null)return flood;
    if(flow&&inside(x,y)&&soil.closed[cell(x,y)])return null;
    return suppliedDepth(route.ground,x,y,wave.banks)>0?seaOffset(x,y):null;
  }
  // The tool sees shallow films below the 4 cm draw threshold as well.
  function wetAt(x,y,z){
    if(!flow||!inside(x,y))return true;
    const k=cell(x,y),tile=cycle.air.tiles[k];
    if(cycle.air.external[tile]>0||cycle.air.rain[tile]>0||cycle.snow[k]>.001)return true;
    const surface=z??((route.surface??route.ground)(x,y)+displacement(x,y));
    const level=waterAt(x,y);
    if(level!=null&&level>=surface)return true;
    if(sampleWater(x,y,1)>0&&sampleWater(x,y,0)>=surface)return true;
    return flow.depth[k]>.0001&&flow.depth[k]<.025&&flow.bed[k]+flow.depth[k]>=surface;
  }
  function stressAt(x,y,z){
    if(!cycle||!inside(x,y))return 0;
    const age=cycle.wetTime[cell(x,y)];
    if(z==null||age<=0)return age;
    const stage=waterAt(x,y);
    return stage!=null&&stage>z+displacement(x,y)+.08?age:0;
  }
  function sampleWater(x,y,channel){
    const u=(x-x0)/dx,v=(y-y0)/dx,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    const k=4*(i+j*nx)+channel;
    const value=data=>a+b<=1?data[k]*(1-a-b)+data[k+4]*a+data[k+4*nx]*b:
      data[k+4*(nx+1)]*(a+b-1)+data[k+4]*(1-b)+data[k+4*nx]*(1-a);
    return value(wave.last)*(1-wave.mix)+value(wave.water)*wave.mix;
  }
  // Same wet support as waterStateShader. On a bank the coarse signed
  // depth can be negative even though the finer channel bed is submerged.
  // Keep the rise for the hull, vegetation and wheels as well as the mesh.
  function bankLevel(x,y){
    const ref=baseLevel(x,y);
    if(!(ref>0))return null;
    const z=sampleWater(x,y,0);
    if(z<=ref+.035)return null;
    const u=(x-x0)/dx,v=(y-y0)/dx,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    const k=i+j*nx,t=1-a-b;
    const read=n=>wave.last[n]*(1-wave.mix)+wave.water[n]*wave.mix;
    const donor=n=>{
      const h=read(4*n+1);
      return h>.04&&Math.abs(read(4*n)-z)<.55+.025*h?1:0;
    };
    const share=t>=0?t*donor(k)+a*donor(k+1)+b*donor(k+nx)
      :-t*donor(k+1+nx)+(1-b)*donor(k+1)+(1-a)*donor(k+nx);
    const lift=(z-ref)*smooth(share/.04);
    return lift>.035?ref+lift:null;
  }
  function levelAt(x,y){
    if(!wave.visible||!flow||!inside(x,y))return null;
    const h=sampleWater(x,y,1);
    if(h<=floodDepth)return h<=-dx?null:bankLevel(x,y);
    const z=sampleWater(x,y,0);
    return z>.035||!wave.marine[cell(x,y)]||!soil.originalSea[cell(x,y)]?z:null;
  }
  function current(x,y,out){
    if(!flow||!inside(x,y))return false;
    // Keep the hull on the rendered surface, but let a breakwater or
    // building shield it from the current on the other side.
    const f=flow.fine,i=f?.cell(x,y);
    if(i>=0){
      const k=f.owner[i];
      if(f.h[i]-(wave.marine[k]?0:wave.reserve[k])<floodDepth)return false;
      out[0]=f.u[i];out[1]=f.v[i];return true;
    }
    if(sampleWater(x,y,1)<floodDepth)return false;
    if(!wave.active&&wave.marine[cell(x,y)]&&Math.abs(sampleWater(x,y,0))<.035)return false;
    out[0]=sampleWater(x,y,2);out[1]=sampleWater(x,y,3);return true;
  }
  return wave;
}

// Compatibility for benchmark and saved-world callers.
export const makeTsunami=makeWaterSystem;
