// Lava flows. Lava that pours out of a vent runs down the real terrain, spreads,
// ponds in hollows, splits round what stands in its way, slows as it cools, and
// at last sets into a field of black rock that stays.
//
// The flow is worked out on the CPU on a coarse grid of its own (3 m cells over a
// square of 4.416 km covering the faults), as the cellular models of lava hazard
// mapping do it: every cell holds molten lava of some thickness and heat over its
// ground (the terrain and all the lava that has set there before). In each step of
// a fifth of a second a cell gives lava to each of its eight neighbours whose
// surface lies lower, as a Bingham fluid: nothing while the lava is thinner than
// its yield thickness on that slope (so thin margins stop and form levees, and a
// flow stops on flat ground), and otherwise a flux of rho g S h^3 / 3 eta. Heat is
// carried with the lava; the lava cools through its surface, the faster the
// thinner it is, and with the heat its viscosity and yield strength rise by orders
// of magnitude: near the vent on the steep upper cone a channel runs at metres per
// second, the cooler front on the plain at centimetres to decimetres. Lava cooled
// below its solidus sets: its thickness becomes ground, and it cools on as rock.
//
// Only cells with molten lava (and their neighbours) are worked on: the cost of a
// step follows the flow that is moving, not the field. Cold rock costs nothing.
// The map has a fixed size: four floats per cell for the GPU (thickness, heat,
// velocity), a coarse map of 24 m cells for light and distance, and the state on
// the CPU; any number of eruptions add up in it. The ground under a cell is asked
// of the world the first time lava comes near a block of cells.
//
// "Reset Environment" (heal.js): the wave heals the map like the others. While it
// runs the lava stays on the GPU and every splat lets it fade as the front passes;
// when the wave is over the map is emptied. The volcano rests during the wave.
import {healTimes,healKeep} from './heal.js';

// Metres per cell, cells per side of the map, cells per side of a tile sent to the GPU,
// of a block whose ground is asked at once and of a block stored in the browser, and
// fine cells per side of a cell of the coarse map.
export const lavaCell=3,lavaSide=1472,lavaRows=1472,lavaTile=32,groundBlock=16,lavaBlock=64,lavaCoarse=8;
// Seconds of one step of the flow.
export const lavaStep=.2;
// Material of the lava. rho: density [kg/m3]; eta: viscosity at the vent [Pa s] and how
// many e-folds it rises as the lava cools to its solidus; tau: yield strength at the
// vent [Pa] and its e-folds; front: the strength of the cooled crust at a flow's front [Pa]
// (an aa front is a wall of rubble that holds until the lava behind it stands 3 to 6 m high,
// then gives; without it the cell-sized step let fronts run out a metre thin); cool: how fast the surface cools a column [m/s of heat];
// rest, restSpeed: lava that has come to rest crusts over and cools as well (per s, e-folding
// with the speed [m/s]): a flow stops soon after the vent stops feeding it;
// solidus: the heat (1 at the vent) below which the lava sets; thread: how much thicker a tongue
// one cell wide must stand to run on onto bare ground (besideLava in flow).
export const lavaRheology={rho:2600,g:9.81,eta:2200,etaRise:5,tau:100,tauRise:4.1,front:60000,cool:.004,rest:.003,restSpeed:.02,solidus:.14,thread:1.5};
// The surface of the lava (what is seen; the flow goes by the heat of its interior): a skin
// of crust forms on it within `crust` seconds, down to the heat `crustHeat`; the flow tears
// it open again, the more the faster it runs (`stir` metres of travel renew it once).
export const lavaSurface={crust:12,crustHeat:.06,stir:8};
// The ground under the flow is not smooth: blocks and hummocks of up to this many metres
// up or down (only the flow feels them), and the yield strength varies by this power of e
// up or down from cell to cell, so that a flow breaks into lobes and toes.
export const lavaRough={ground:1,yield:1.1};
// Seconds the set rock takes to lose most of its glow (e-folding).
export const rockGlow=260;
const R=lavaRheology,F=lavaSurface;
// A hash of a cell number, 0..1.
const cellHash=c=>(Math.imul(c^0x5bd1e995,0x27d4eb2d)>>>0)/4294967296;
// Smooth value noise 0..1 over cells, `size` cells across, of its own `seed`.
const blob=(i,j,size,seed)=>{
  const a=i/size,b=j/size,ia=Math.floor(a),jb=Math.floor(b),fa=a-ia,fb=b-jb,sa=fa*fa*(3-2*fa),sb=fb*fb*(3-2*fb);
  const k=(p,q)=>cellHash(Math.imul(p,7919)+Math.imul(q,104729)+seed);
  return (k(ia,jb)*(1-sa)+k(ia+1,jb)*sa)*(1-sb)+(k(ia,jb+1)*(1-sa)+k(ia+1,jb+1)*sa)*sb;
};
// The hidden roughness of the ground under cell (i,j) [m]: hummocks of 25 m, blocks of 8 m and 3 m.
// The hummocks and ridges the shader puts on a thick crusted flow [m] (lavaRelief in
// lava-shader.js, the same integer hash and value noise), at x, y metres from the map's corner.
const smooth01=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
function reliefHash(i,j,salt){
  let k=(Math.imul(i,0x8da6b343)^Math.imul(j,0xd8163841)^Math.imul(salt,0x2c1b3c6d))>>>0;
  k=Math.imul(k^(k>>>15),0x2c1b3c6d)>>>0;k=Math.imul(k^(k>>>12),0x297a2d39)>>>0;k=(k^(k>>>15))>>>0;
  return (k&0xffff)/65535;
}
function reliefNoise(x,y,salt){
  const i=Math.floor(x),j=Math.floor(y);let fx=x-i,fy=y-j;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);
  const a=reliefHash(i,j,salt),b=reliefHash(i+1,j,salt),c=reliefHash(i,j+1,salt),d=reliefHash(i+1,j+1,salt);
  return (a+(b-a)*fx)+((c+(d-c)*fx)-(a+(b-a)*fx))*fy;
}
export const lavaRelief=(x,y)=>.8*(reliefNoise(x*.16,y*.16,1)-.5)+.5*(reliefNoise(x*.45+7,y*.45+7,2)-.5);
const rough=(i,j)=>lavaRough.ground*(1.1*(blob(i,j,8,977)-.5)+.6*(blob(i,j,2.6,331)-.5)+.3*(cellHash(Math.imul(i,73856093)^Math.imul(j,19349663))-.5));
// The eight neighbours, their distance in cells and the width of the edge they share.
const moves=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const edge=lavaCell/(1+Math.SQRT2);

// The map over the grid with corner (x0,y0). ground(x,y): height of the land there.
export function makeLavaMap({x0,y0,n=lavaSide,rows=n,cell=lavaCell,blockX=0,blockY=0,waterDepth=null},ground){
  const cells=n*rows,area=cell*cell;
  // base: the land (NaN until asked); rock: lava set there; h: molten lava; heat: of the
  // molten lava, or of the rock while it cools; u,v: the flow's velocity [m/s]; wall:
  // what stands on a cell and holds lava back (a building), until it falls.
  const base=new Float32Array(cells).fill(NaN),rock=new Float32Array(cells),h=new Float32Array(cells),heat=new Float32Array(cells);
  const u=new Float32Array(cells),v=new Float32Array(cells),wall=new Float32Array(cells);
  // glow: the heat of the molten lava's surface (its crust), which is what is seen.
  const glow=new Float32Array(cells);
  // stiff: how much stronger or weaker the lava is at the cell than its heat says (patches of 15 m).
  const stiff=new Float32Array(cells);
  // The hidden roughness of each cell's ground (in base), for what is shown (shown()).
  const bumps=new Float32Array(cells);
  // Open water over a cell [m] (setWater): lava that runs into it is quenched within seconds
  // and sets as a crusted bench; the steam it raises is told by takeSteam().
  const water=new Float32Array(cells);let steamed=0,contacts=0;const steamCells=[];
  // Only sample the hot footprint. A passing wave can arrive after the
  // lava has set, or retreat while the vent is still feeding it.
  function immersion(c){
    if(waterDepth){
      const i=c%n;
      water[c]=waterDepth(x0+(i+.5)*cell,y0+((c-i)/n+.5)*cell,land(c));
    }
    return water[c]-rock[c];
  }
  function boil(c,energy){
    if(energy<=0)return;
    steamed+=energy;
    // Reservoir sample so the entire flood front can emit, even on a
    // kilometre-long fissure. The sampling never changes heat transfer.
    const j=contacts<64?contacts:Math.floor(Math.random()*(contacts+1));
    contacts++;
    if(j<64)steamCells[j]=c;
  }
  // Per step: the change of thickness and of heat content; the lists of cells with molten
  // lava, and of set rock still cooling.
  const dh=new Float32Array(cells),dq=new Float32Array(cells),dg=new Float32Array(cells),du=new Float32Array(cells),dv=new Float32Array(cells);
  const live=new Int32Array(cells),touched=new Int32Array(cells),cooling=new Int32Array(cells);
  // Per cell: in the live list, touched this step, cooling, ever covered.
  const flag=new Uint8Array(cells),LIVE=1,TOUCHED=2,COOLING=4,COVERED=8;
  let liveCount=0,touchCount=0,coolCount=0;
  // Tiles for the GPU, blocks for the store, the coarse map and its rows.
  const tiles=n/lavaTile,blocks=n/lavaBlock,gn=n/lavaCoarse,gh=rows/lavaCoarse,tileCount=tiles*rows/lavaTile;
  // The tiles to send are a queue (first in, first out), so that none waits for ever.
  const gpuDirty=new Uint8Array(tileCount),gpuList=new Int32Array(tileCount),changed=new Set();
  let gpuCount=0,gpuHead=0,coarseCount=0;
  const coarseFlag=new Uint8Array(gn*gh),coarseList=new Int32Array(gn*gh);
  const texels=new Float32Array(cells*4),coarse=new Uint8Array(gn*gh*4);
  // Cells first covered since they were last handed out (for the fire and the buildings).
  const fresh=[];
  let wave=null,clock=0,sinceCool=0,erupted=0,lavaCells=0,rect=[0,0,-1,-1];
  const map={x0,y0,n,rows,gh,cell,cells,texels,coarse,gn,tiles,base,rock,h,heat,glow,u,v,flush:false,
    get clock(){return clock},set clock(t){clock=t},
    // Volume poured out in all, molten cells now, cells with lava of any kind.
    get erupted(){return erupted},get flowing(){return liveCount},get cooling(){return coolCount},get covered(){return lavaCells},
    // The rectangle that holds lava, x0, y0, x1, y1 (empty: x1 < x0); the healing wave.
    get rect(){return rect},get healing(){return !!wave},get wave(){return wave},
    // Whether the shader has anything to read, and whether anything glows.
    get active(){return lavaCells>0},get glowing(){return liveCount>0||coolCount>0},
    bytesGPU:cells*8+gn*gh*4,bytesCPU:cells*(4*15+4*3+1)+cells*16+gn*gh*4};
  const at=(x,y)=>{
    const i=Math.floor((x-x0)/cell),j=Math.floor((y-y0)/cell);
    return i<0||j<0||i>=n||j>=rows?-1:j*n+i;
  };
  // The land under cell c, asked of the world for its whole block the first time.
  function land(c){
    let b=base[c];
    if(b===b)return b;
    const i=c%n,j=(c-i)/n,bi=i-i%groundBlock,bj=j-j%groundBlock;
    for(let q=bj;q<bj+groundBlock;q++)for(let p=bi;p<bi+groundBlock;p++){
      const u=p-blockX*lavaBlock,v=q-blockY*lavaBlock,b=rough(u,v);
      base[q*n+p]=ground(x0+(p+.5)*cell,y0+(q+.5)*cell)+b;bumps[q*n+p]=b;
      // Lognormal: from a third to three times the mean, in patches of some 15 m.
      stiff[q*n+p]=Math.exp(lavaRough.yield*(2*blob(u,v,5,4111)-1)+.5*lavaRough.yield*(cellHash(Math.imul(u,2654435761)^Math.imul(v,40503))-.5));
    }
    return base[c];
  }
  // A cell changed: for the GPU, the coarse map and the store (look: only what is seen).
  function look(c){
    const i=c%n,j=(c-i)/n,t=Math.floor(j/lavaTile)*tiles+Math.floor(i/lavaTile);
    if(!gpuDirty[t]){gpuDirty[t]=1;gpuList[(gpuHead+gpuCount++)%gpuList.length]=t}
    const g=Math.floor(j/lavaCoarse)*gn+Math.floor(i/lavaCoarse);
    if(!coarseFlag[g]){coarseFlag[g]=1;coarseList[coarseCount++]=g}
  }
  function mark(c){
    look(c);
    const i=c%n,j=(c-i)/n;
    changed.add(Math.floor(j/lavaBlock)*blocks+Math.floor(i/lavaBlock));
  }
  function list(c){if(!(flag[c]&LIVE)){flag[c]|=LIVE;live[liveCount++]=c}}
  function touch(c){if(!(flag[c]&TOUCHED)){flag[c]|=TOUCHED;touched[touchCount++]=c}}
  // Heaps `volume` m3 of spatter as rock (already set) over the cells within `radius` m of
  // (x,y): the ramparts along a fissure. It glows on with heat `hot` and cools like set lava.
  function heap(x,y,volume,radius=2,hot=.35){
    const r=Math.ceil(radius/cell),ci=Math.floor((x-x0)/cell),cj=Math.floor((y-y0)/cell);
    let spots=0;
    for(let pass=0;pass<2;pass++)for(let j=cj-r;j<=cj+r;j++)for(let i=ci-r;i<=ci+r;i++){
      if(i<1||j<1||i>=n-1||j>=rows-1||Math.hypot(x0+(i+.5)*cell-x,y0+(j+.5)*cell-y)>Math.max(radius,cell*.75))continue;
      if(!pass){spots++;continue}
      const c=j*n+i;land(c);
      rock[c]=(rock[c]>0?rock[c]:0)+volume/spots/area;
      if(!(h[c]>0))heat[c]=Math.max(heat[c],hot);
      if(rock[c]>.05)cover(c);
      if(!(flag[c]&COOLING)){flag[c]|=COOLING;cooling[coolCount++]=c}
      mark(c);
    }
    if(spots)erupted+=volume;
  }
  // Pours `volume` m3 of lava of heat `hot` over the cells within `radius` m of (x,y).
  function pour(x,y,volume,radius=4,hot=1){
    const r=Math.ceil(radius/cell),ci=Math.floor((x-x0)/cell),cj=Math.floor((y-y0)/cell),spots=[];
    for(let j=cj-r;j<=cj+r;j++)for(let i=ci-r;i<=ci+r;i++){
      if(i<1||j<1||i>=n-1||j>=rows-1)continue;
      if(Math.hypot(x0+(i+.5)*cell-x,y0+(j+.5)*cell-y)<=Math.max(radius,cell*.75))spots.push(j*n+i);
    }
    if(!spots.length||volume<=0)return 0;
    const each=volume/spots.length/area;
    for(const c of spots){
      land(c);
      const old=h[c]>0?h[c]:0;
      heat[c]=(heat[c]*old+hot*each)/(old+each);glow[c]=(glow[c]*old+hot*each)/(old+each);
      h[c]+=each;list(c);cover(c);mark(c);
    }
    erupted+=volume;
    return spots.length;
  }
  // A lava lake churns: within `radius` m of (x,y) its crust is torn open again and again
  // (the surface glow drawn toward the heat inside, time constant `every` s).
  function churn(x,y,radius,dt,every=4){
    const r=Math.ceil(radius/cell),ci=Math.floor((x-x0)/cell),cj=Math.floor((y-y0)/cell),k=Math.min(1,dt/every);
    for(let j=Math.max(1,cj-r);j<=Math.min(rows-2,cj+r);j++)for(let i=Math.max(1,ci-r);i<=Math.min(n-2,ci+r);i++){
      const c=j*n+i;
      if(!(h[c]>.3)||Math.hypot(x0+(i+.5)*cell-x,y0+(j+.5)*cell-y)>radius)continue;
      const was=glow[c];glow[c]+=(heat[c]-glow[c])*k;
      if(Math.abs(glow[c]-was)>.01)look(c);
    }
  }
  function cover(c,remember=true){
    if(flag[c]&COVERED)return;
    flag[c]|=COVERED;lavaCells++;
    if(remember)fresh.push(c);
    // The rectangle that holds lava grows with it.
    const i=c%n,j=(c-i)/n,x=x0+i*cell,y=y0+j*cell;
    if(rect[2]<rect[0])rect=[x,y,x+cell,y+cell];
    else{rect[0]=Math.min(rect[0],x);rect[1]=Math.min(rect[1],y);rect[2]=Math.max(rect[2],x+cell);rect[3]=Math.max(rect[3],y+cell)}
  }
  // Yield thickness and the factor of the flux of molten lava of heat T.
  const yieldOf=T=>R.tau*Math.exp(R.tauRise*(1-T))/(R.rho*R.g);
  const fluxOf=T=>R.rho*R.g/(3*R.eta*Math.exp(R.etaRise*(1-T)));
  // Whether a cell other than c among the eight around nb holds molten lava.
  function besideLava(nb,c){
    for(let m=0;m<8;m++){const o=nb+moves[m][0]+moves[m][1]*n;if(o!==c&&h[o]>0)return true}
    return false;
  }
  // One step of the flow.
  function flow(dt){
    touchCount=0;
    for(let k=0;k<liveCount;k++){
      const c=live[k],hc=h[c];
      if(hc<=0)continue;
      touch(c);
      const i=c%n,j=(c-i)/n;
      if(i<1||j<1||i>=n-1||j>=rows-1)continue;
      const top=land(c)+rock[c]+hc,T=heat[c],G=glow[c],ycr=yieldOf(T)*stiff[c],k3=fluxOf(T);
      // Into bare ground the lava has to break its crust first: the front holds until the
      // lava behind it stands high enough, then bursts out glowing (a breakout).
      const yfront=(yieldOf(.5*(T+G))+R.front/(R.rho*R.g))*stiff[c];
      let total=0,fx=0,fy=0;
      const out=outs;
      for(let m=0;m<8;m++){
        const nb=c+moves[m][0]+moves[m][1]*n,d=m<4?cell:cell*Math.SQRT2;
        const drop=top-(land(nb)+rock[nb]+h[nb]+wall[nb]);
        out[m]=0;
        if(drop<=0)continue;
        const S=drop/d;
        let hcr=(h[nb]>0?ycr:yfront)/S;
        // A tongue a single cell wide does not run on by itself: onto bare ground the lava goes
        // where lava already lies beside the new cell, or else only half as thick again as the
        // front would need (it widens before it lengthens; no hairline threads down the flanks).
        if(!(h[nb]>0)&&R.thread>1&&!besideLava(nb,c))hcr*=R.thread;
        if(hc<=hcr)continue;
        const r=hcr/hc,q=k3*S*hc*hc*hc*(1-1.5*r+.5*r*r*r);
        // No more than would level the two cells' surfaces.
        out[m]=Math.min(q*edge*dt,drop*area/8);
        total+=out[m];
      }
      if(total<=0)continue;
      const scale=total>.5*hc*area?.5*hc*area/total:1;
      for(let m=0;m<8;m++){
        if(!out[m])continue;
        const vol=out[m]*scale,nb=c+moves[m][0]+moves[m][1]*n;
        // (What breaks out onto bare ground shows the glowing interior.)
        const g=h[nb]>0?G:T;
        dh[c]-=vol/area;dh[nb]+=vol/area;dq[c]-=vol/area*T;dq[nb]+=vol/area*T;dg[c]-=vol/area*G;dg[nb]+=vol/area*g;touch(nb);
        const d=m<4?1:Math.SQRT1_2;fx+=moves[m][0]*d*vol;fy+=moves[m][1]*d*vol;
      }
      // The velocity of the lava leaving the cell: flux per width (a cell's side) over the thickness.
      du[c]+=fx/(dt*cell*hc);dv[c]+=fy/(dt*cell*hc);
    }
    // Apply, mix the heat, cool, set what is cold; rebuild the list of live cells.
    liveCount=0;
    for(let k=0;k<touchCount;k++){
      const c=touched[k];
      flag[c]&=~(TOUCHED|LIVE);
      const before=h[c],after=Math.max(0,before+dh[c]);
      if(after>0){
        // Heat content: what was there, less what left, plus what came in.
        let T=(Math.max(0,before)*heat[c]+dq[c])/after,G=(Math.max(0,before)*glow[c]+dg[c])/after;
        if(!(before>0)){T=dq[c]/after;G=dg[c]/after}
        // The surface takes heat away; a thin sheet cools fast, a deep channel slowly, and
        // lava at rest crusts over.
        const speed=Math.hypot(u[c],v[c]);
        // A thin sheet at the margin that hardly moves sets two to three times as fast: it
        // becomes the levee that holds the channel.
        const margin=1+1.5*Math.max(0,1-after)*Math.exp(-speed/.1);
        T-=dt*(R.cool*(T+.15)/(after+1)*margin+R.rest*(T+.1)*Math.exp(-speed/R.restSpeed));
        const wet=immersion(c);
        if(wet>0){
          // In water (as long as the set lava has not filled it): boiling takes the heat out
          // fast, tens of times faster than the air; the steam goes up.
          const lost=Math.min(Math.max(0,T),dt*.09*(T+.1)*(.3+Math.min(1,wet)));
          T-=lost;boil(c,lost*after);
        }
        heat[c]=Math.min(1,Math.max(0,T));
        // The surface crusts over within seconds; where the lava runs, the crust is torn
        // and carried apart and the glowing interior shows again.
        G+=dt*((heat[c]-G)*speed/F.stir-(G-F.crustHeat)/F.crust);
        glow[c]=Math.min(heat[c],Math.max(0,G));
        h[c]=after;
        if(!(flag[c]&COVERED)&&after>.05)cover(c);
      }else{h[c]=0;glow[c]=0;if(!(rock[c]>0))heat[c]=0}
      // The velocity, smoothed over a few steps (the shader moves the crust with it).
      u[c]+=(du[c]-u[c])*.35;v[c]+=(dv[c]-v[c])*.35;
      dh[c]=dq[c]=dg[c]=du[c]=dv[c]=0;
      if(h[c]>0&&heat[c]<=R.solidus)set(c);
      else if(h[c]>0)list(c);
      mark(c);
    }
  }
  // Molten lava of cell c sets: it becomes rock, which cools on.
  function set(c){
    // The rock glows on with the heat of the surface it had (its interior is no longer seen).
    heat[c]=Math.min(heat[c],glow[c]+.04);
    rock[c]+=h[c];h[c]=0;u[c]=v[c]=0;glow[c]=0;
    if(rock[c]>.05)cover(c);
    if(!(flag[c]&COOLING)){flag[c]|=COOLING;cooling[coolCount++]=c}
    mark(c);
  }
  // The rock loses its glow; every two seconds is enough.
  function coolRock(dt){
    const fade=Math.exp(-dt/rockGlow);
    let kept=0;
    for(let k=0;k<coolCount;k++){
      const c=cooling[k];
      if(h[c]>0){cooling[kept++]=c;continue}
      // While it cools only the look changes; the store gets the rock when it is cold.
      heat[c]*=fade;
      const wet=immersion(c);
      if(wet>0){
        const lost=heat[c]*(1-Math.exp(-dt*.045*Math.min(1,wet)));
        heat[c]-=lost;boil(c,lost*Math.min(1,rock[c]));
      }
      look(c);
      if(heat[c]>.004)cooling[kept++]=c;
      else{heat[c]=0;flag[c]&=~COOLING;mark(c)}
    }
    coolCount=kept;
  }
  // Runs the flow on by dt seconds in steps of lavaStep, at most `budget` steps
  // (a frame that comes late does not do more: the flow lags behind a little).
  // before(dt): called before each step (the vent pours its lava for the step).
  let owed=0;
  function step(dt,budget=2,before=null){
    owed=Math.min(owed+dt,budget*lavaStep);
    let done=0;
    while(owed>=lavaStep-1e-9&&done<budget){
      before?.(lavaStep);
      flow(lavaStep);clock+=lavaStep;owed-=lavaStep;done++;
      sinceCool+=lavaStep;
      if(sinceCool>=2){coolRock(sinceCool);sinceCool=0}
    }
    return done;
  }
  // Fast forward without a budget (tests, bench): before(dt) may add lava before each step.
  function advance(seconds,before=null){
    for(let t=0;t<seconds-1e-9;t+=lavaStep){
      before?.(lavaStep);
      flow(lavaStep);clock+=lavaStep;
      sinceCool+=lavaStep;
      if(sinceCool>=2){coolRock(sinceCool);sinceCool=0}
    }
  }
  // ---- What the world asks ----
  // Thickness of all lava at (x,y) [m], between cell centres; and its parts at the cell.
  function thickness(c){return c<0?0:rock[c]+h[c]}
  // The lava as it is shown and driven on: its surface over the true ground, the hidden
  // roughness of the flow's ground included (a pond of melt is flat on the screen too).
  function shown(c){const t=rock[c]+h[c];return t>0?Math.max(0,t+bumps[c]):0}
  function height(x,y){
    if(!lavaCells)return 0;
    const gx=(x-x0)/cell-.5,gy=(y-y0)/cell-.5,i=Math.floor(gx),j=Math.floor(gy),fx=gx-i,fy=gy-j;
    if(i<0||j<0||i+1>=n||j+1>=rows)return 0;
    const c=j*n+i;
    let v=(shown(c)*(1-fx)+shown(c+1)*fx)*(1-fy)+(shown(c+n)*(1-fx)+shown(c+n+1)*fx)*fy;
    // The hummocks of a thick crusted flow, as the shader draws them (lava-shader.js).
    if(v>.4){
      const q=c+Math.round(fy)*n+Math.round(fx),hot=h[q]>0?glow[q]:heat[q];
      const deep=smooth01((v-.4)/2.6)*(1-smooth01((hot-.2)/.2));
      if(deep>.01)v=Math.max(v+lavaRelief(x-x0,y-y0)*deep,.6*v);
    }
    return wave?v*keep(x,y):v;
  }
  const keep=(x,y)=>healKeep(wave.age(x,y),healTimes.ground);
  // What lies at (x,y): molten depth, its heat, the rock under it, how fast it moves.
  const probe={molten:0,heat:0,rock:0,speed:0,total:0};
  function stateAt(x,y,out=probe){
    const c=at(x,y);
    out.molten=out.heat=out.rock=out.speed=out.total=0;
    if(c<0||!lavaCells)return out;
    const k=wave?keep(x,y):1;
    out.molten=h[c]*k;out.heat=heat[c]*k;out.rock=rock[c]*k;out.speed=Math.hypot(u[c],v[c])*k;out.total=out.molten+out.rock;
    return out;
  }
  // Whether molten lava lies at (x,y), too deep and hot to drive into: where it moves or its
  // surface still glows. Melt that has come to rest under a dark crust is driven over (the
  // crust carries the car; its tyres smoke): what looks cold is no invisible wall.
  const molten=(x,y)=>{
    const s=stateAt(x,y);
    if(!(s.molten>.08&&s.heat>R.solidus))return false;
    const c=at(x,y);
    return glow[c]>.25||s.speed>.05;
  };
  // The cells first covered since the last call (cell numbers); the list is emptied.
  const takeFresh=()=>fresh.splice(0);
  const centre=c=>{const i=c%n;return [x0+(i+.5)*cell,y0+((c-i)/n+.5)*cell]};
  // A building's footprint holds lava back until it falls (height 0).
  function setWall(x0b,y0b,x1b,y1b,height){
    for(let j=Math.max(0,Math.floor((y0b-y0)/cell));j<=Math.min(rows-1,Math.floor((y1b-y0)/cell));j++)
      for(let i=Math.max(0,Math.floor((x0b-x0)/cell));i<=Math.min(n-1,Math.floor((x1b-x0)/cell));i++)wall[j*n+i]=height;
  }
  // ---- The GPU ----
  // Writes the texels of a tile: thickness of all lava, heat (of the molten lava, or of the
  // rock while it cools), velocity. During the healing wave the lava stays as it was (the
  // shader lets it fade).
  function pack(i0,j0,w,hh){
    for(let j=j0;j<j0+hh;j++)for(let i=i0;i<i0+w;i++){
      const c=j*n+i,o=4*c;
      texels[o]=shown(c);texels[o+1]=h[c]>0?glow[c]:heat[c];texels[o+2]=u[c];texels[o+3]=v[c];
    }
  }
  // The tiles the GPU must get again: send(i0,j0,width,height) for at most `limit` of them.
  function takeTiles(send,limit=24){
    const k=Math.min(limit,gpuCount);
    for(let m=0;m<k;m++){
      const t=gpuList[gpuHead];gpuHead=(gpuHead+1)%gpuList.length;gpuCount--;
      const i0=(t%tiles)*lavaTile,j0=Math.floor(t/tiles)*lavaTile;
      gpuDirty[t]=0;pack(i0,j0,lavaTile,lavaTile);send(i0,j0,lavaTile,lavaTile);
    }
    return k;
  }
  // Every tile is to be sent again; flush: the renderer sends the whole map at once.
  function allTiles(whole=false){
    gpuCount=gpuHead=0;for(let t=0;t<tileCount;t++){gpuDirty[t]=1;gpuList[gpuCount++]=t}
    takeCoarse(true);if(whole)map.flush=true;
  }
  // The coarse map (24 m cells): r the glow of molten lava and hot rock, g the share of
  // the cell under lava, b the mean height of the lava's surface there (metres, 0 to 255: the
  // light of the lava reaches only so high over it), a the molten share. The coarse cells whose fine cells changed are worked out again; returns
  // whether any was (force: all of them).
  function takeCoarse(force=false){
    if(force){coarseCount=0;for(let g=0;g<gn*gh;g++){coarseFlag[g]=1;coarseList[coarseCount++]=g}}
    if(!coarseCount)return false;
    const N=lavaCoarse*lavaCoarse;
    for(let k=0;k<coarseCount;k++){
      const g=coarseList[k],gi=g%gn,gj=(g-gi)/gn;
      coarseFlag[g]=0;
      let glow=0,lava=0,deep=0,melt=0;
      for(let j=gj*lavaCoarse;j<(gj+1)*lavaCoarse;j++)for(let c=j*n+gi*lavaCoarse,e=c+lavaCoarse;c<e;c++){
        const t=rock[c]+h[c];
        if(t<=0)continue;
        lava++;deep+=land(c)+t;
        if(h[c]>0){glow+=map.glow[c]*map.glow[c];melt++}else glow+=.6*heat[c]*heat[c];
      }
      const o=4*g;
      coarse[o]=Math.min(255,Math.round(255*Math.min(1,1.6*glow/N)));
      coarse[o+1]=Math.round(255*lava/N);coarse[o+2]=Math.min(255,Math.max(0,Math.round(deep/Math.max(1,lava))));
      coarse[o+3]=Math.round(255*melt/N);
    }
    coarseCount=0;
    return true;
  }
  // ---- The healing wave ----
  function beginHeal(w){endHeal();wave=w;quench()}
  function endHeal(){if(!wave)return;wave=null;clear()}
  // Stops every flow where it is: the molten lava sets at once (the store keeps what is there).
  function quench(){
    for(let k=0;k<liveCount;k++){const c=live[k];flag[c]&=~LIVE;if(h[c]>0)set(c)}
    liveCount=0;owed=0;
  }
  // ---- The store ----
  // The blocks changed since the last call ({key,bi,bj,rock,h,heat} or {key,gone}); during
  // the healing wave nothing (the store was emptied when it began).
  function takeChanges(){
    const out=[];
    if(wave){changed.clear();return out}
    for(const b of changed){
      const bi=b%blocks,bj=Math.floor(b/blocks),N=lavaBlock*lavaBlock;
      const r=new Float32Array(N),m=new Float32Array(N),t=new Float32Array(N);
      let any=false;
      for(let q=0;q<lavaBlock;q++)for(let p=0;p<lavaBlock;p++){
        const c=(bj*lavaBlock+q)*n+bi*lavaBlock+p,k=q*lavaBlock+p;
        if(rock[c]+h[c]<=0)continue;
        r[k]=rock[c];m[k]=h[c];t[k]=heat[c];any=true;
      }
      // Keep block keys relative to the original volcano grid for existing saves.
      const x=bi-blockX,y=bj-blockY,key=x+','+y;
      out.push(any?{key,bi:x,bj:y,rock:r,h:m,heat:t}:{key,gone:true});
    }
    changed.clear();
    return out;
  }
  // Brings back a stored block: its rock, and molten lava that flows on from where it was.
  function restore(rec){
    for(let q=0;q<lavaBlock;q++)for(let p=0;p<lavaBlock;p++){
      const k=q*lavaBlock+p;
      if(!(rec.rock[k]+rec.h[k]>0))continue;
      const c=((rec.bj+blockY)*lavaBlock+q)*n+(rec.bi+blockX)*lavaBlock+p;
      land(c);
      rock[c]=rec.rock[k];h[c]=rec.h[k];heat[c]=rec.heat[k];glow[c]=h[c]>0?Math.min(heat[c],F.crustHeat*2):0;
      // Covered as in the flow: where more than a film lies.
      if(rock[c]+h[c]>.05)cover(c,false);
      if(h[c]>0)list(c);
      else if(heat[c]>.004&&!(flag[c]&COOLING)){flag[c]|=COOLING;cooling[coolCount++]=c}
      mark(c);
    }
  }
  function clear(){
    rock.fill(0);h.fill(0);heat.fill(0);glow.fill(0);u.fill(0);v.fill(0);flag.fill(0);
    // The ground is asked of the world again (healed craters, the stiffness of rubble).
    base.fill(NaN);water.fill(0);takeSteam();
    liveCount=touchCount=coolCount=0;lavaCells=0;erupted=0;owed=0;fresh.length=0;
    for(let b=0;b<blocks*rows/lavaBlock;b++)changed.add(b);
    allTiles(true);rect=[0,0,-1,-1];
  }
  // The ground changed within `radius` of (x,y) (a crater): it is asked of the world again.
  function reground(x,y,radius){
    const b0=Math.max(0,Math.floor((x-radius-x0)/cell/groundBlock)),b1=Math.min(n/groundBlock-1,Math.floor((x+radius-x0)/cell/groundBlock));
    const c0=Math.max(0,Math.floor((y-radius-y0)/cell/groundBlock)),c1=Math.min(rows/groundBlock-1,Math.floor((y+radius-y0)/cell/groundBlock));
    for(let bj=c0;bj<=c1;bj++)for(let bi=b0;bi<=b1;bi++){
      for(let q=bj*groundBlock;q<(bj+1)*groundBlock;q++)for(let p=bi*groundBlock;p<(bi+1)*groundBlock;p++){const c=q*n+p;base[c]=NaN;if(h[c]>0)list(c)}
    }
  }
  // The rubble of a fallen house gives way: lava that comes later runs into it easily
  // (also after a reload, when the house is brought down again without spilling).
  function soften(x0b,y0b,x1b,y1b){
    const i0=Math.max(2,Math.floor((x0b-x0)/cell)),i1=Math.min(n-3,Math.floor((x1b-x0)/cell));
    const j0=Math.max(2,Math.floor((y0b-y0)/cell)),j1=Math.min(rows-3,Math.floor((y1b-y0)/cell));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){land(j*n+i);stiff[j*n+i]=.2}
  }
  // A building that held the lava back has fallen: the molten lava round its footprint
  // (two cells wide) slumps into it, as far as there is enough, up to the level round it.
  function spill(x0b,y0b,x1b,y1b){
    const i0=Math.max(2,Math.floor((x0b-x0)/cell)),i1=Math.min(n-3,Math.floor((x1b-x0)/cell));
    const j0=Math.max(2,Math.floor((y0b-y0)/cell)),j1=Math.min(rows-3,Math.floor((y1b-y0)/cell));
    if(i1<i0||j1<j0)return 0;
    let level=0,count=0,spare=0,hot=0;
    const ring=[],inside=[];
    for(let j=j0-2;j<=j1+2;j++)for(let i=i0-2;i<=i1+2;i++){
      const c=j*n+i,inner=i>=i0&&i<=i1&&j>=j0&&j<=j1;
      if(inner){inside.push(c);continue}
      if(h[c]+rock[c]<=0)continue;
      ring.push(c);level+=land(c)+rock[c]+h[c];count++;
      if(h[c]>0){spare+=.8*h[c];hot+=.8*h[c]*heat[c]}
    }
    if(!count||spare<=0)return 0;
    level/=count;
    let need=0;
    for(const c of inside)need+=Math.max(0,level-(land(c)+rock[c]+h[c]));
    if(need<=0)return 0;
    const k=Math.min(1,spare/need),T=hot/spare,given=Math.min(spare,need);
    for(const c of ring)if(h[c]>0){h[c]-=.8*h[c]*given/spare;list(c);mark(c)}

    for(const c of inside){
      const add=k*Math.max(0,level-(land(c)+rock[c]+h[c]));
      if(add<=0)continue;
      const old=h[c]>0?h[c]:0;
      heat[c]=(heat[c]*old+T*add)/(old+add);glow[c]=(glow[c]*old+F.crustHeat*add)/(old+add);
      h[c]=old+add;list(c);cover(c,false);mark(c);
    }
    return given*area;
  }
  // Marks open water over the cells about (x,y) within radius r: depth(x,y) [m] or 0.
  function setWater(depth){
    for(let c=0;c<cells;c++){const [x,y]=centre(c);water[c]=depth(x,y)}
  }
  // The steam raised since the last call: its total (the heat lost to water times the lava's
  // depth) and up to 64 cells where it rose.
  function takeSteam(){const out={amount:steamed,cells:steamCells.splice(0)};steamed=contacts=0;return out}
  // The k-th cell with molten lava (k below map.flowing), for the fumes over the flows.
  const liveCell=k=>live[k],coolCell=k=>cooling[k];
  Object.assign(map,{at,centre,land,liveCell,coolCell,pour,heap,churn,shown,step,advance,height,thickness,stateAt,molten,takeFresh,setWall,takeTiles,allTiles,takeCoarse,
    beginHeal,endHeal,quench,setWater,takeSteam,water,takeChanges,restore,clear,reground,spill,soften});
  return map;
}
const outs=new Float64Array(8);
