// Wildfire. A fire starts somewhere, runs through the vegetation with the wind,
// burns down and leaves burnt land that stays.
//
// Nothing is added to the world. The whole world has one fire map with a fixed
// size: one record of four bytes per 2 m cell, the same on the CPU and on the GPU
// (fire-shader.js draws from it). A record says WHEN the cell caught fire (on the
// fire's own clock), how long it flames and how severely it burns. Everything
// else follows from the clock: every splat works out for itself, in the shader,
// whether its place has not burnt yet, is catching fire, flames, glows or lies
// cold and black. So a cell is written once, when it ignites, and never again:
// no cell is updated per frame however much of the world burns.
//
// The spread is worked out on the CPU as travel times (the way fire-behaviour
// programs do it): a burning cell knows when its fire reaches each of its sixteen
// neighbours, from the fuel there, the wind, the slope and the moisture, and wakes
// up at that moment to light the neighbour. Cells waiting for their moment hang in
// a time wheel (buckets of a quarter second, linked through one fixed array), so
// the simulation only ever touches the cells whose moment has come, and at most
// `budget` of them per call: a fire of any size costs the same per frame; a
// front too large for the budget advances in slices. Fire far from the player
// burns on exactly like fire next to the car.
//
// "Reset Environment" (heal.js): the wave heals the map like the others. While it
// runs the old records stay on the GPU and every splat fades them as the front
// passes; fire lit during the wave is marked (RENEWED) and stays.
import {healTimes,healKeep} from './heal.js';

// Metres per cell; cells per side of a block (a block is stored as one record in
// the browser and is one source of a far smoke column); cells per side of a cell
// of the coarse glow map.
export const fireCell=2,fireBlock=64,glowCells=8;
// Seconds per unit of the stored ignition time.
export const fireTick=.25;
// A record's burn time is one of 63 steps and the time its fire takes to cross the
// cell one of 8 (seconds, as the shader decodes them).
export const burnOf=code=>4*1.085**(code-1),burnCode=seconds=>Math.min(63,Math.max(1,Math.round(1+Math.log(seconds/4)/Math.log(1.085))));
export const crossOf=k=>1.8**k,crossClass=seconds=>Math.min(7,Math.max(0,Math.round(Math.log(Math.max(1,seconds))/Math.log(1.8))));
// Seconds after its ignition when a cell counts as cold for good (its time is then no longer kept).
export const coldAge=2400;
// Bits of the flags byte: severity (1 ground fire, 2 hot ground fire, 3 crown fire),
// cold, lit during the healing wave.
export const SEV=3,COLD=4,RENEWED=8;
const wheelSize=4096;
// Seconds after its flames a cell still counts as warm: its embers glow, thin smoke rises.
export const warmTime=900;

// Fuel by what stands on a cell. ros: rate of spread without wind on flat ground
// [m/s]; wind: what each m/s of wind adds at the head of the fire; burn: seconds a
// cell flames; flame: flame length [m] (three times that in a crown fire); crown:
// the chance of a crown fire at 2 m/s of wind and what each further m/s adds;
// spot: the chance per cell of throwing an ember ahead in a strong wind; damp: how
// much of the air's dryness it ignores (bog and reeds stay wet on a dry afternoon).
export const fuels=[
  null,
  {name:'sparse',   ros:.035,wind:.060,burn:10, flame:.7, crown:[0,0],    spot:0,    smoke:.3},
  {name:'grass',    ros:.070,wind:.160,burn:14, flame:1.4,crown:[0,0],    spot:.003, smoke:.5},
  {name:'crop',     ros:.080,wind:.180,burn:20, flame:2.0,crown:[0,0],    spot:.004, smoke:.7},
  {name:'brush',    ros:.045,wind:.090,burn:50, flame:3.0,crown:[0,0],    spot:.008, smoke:1},
  {name:'broadleaf',ros:.022,wind:.035,burn:110,flame:4.0,crown:[.12,.13],spot:.012, smoke:1.2},
  {name:'conifer',  ros:.030,wind:.055,burn:150,flame:5.0,crown:[.30,.20],spot:.020, smoke:1.5},
  {name:'wet',      ros:.012,wind:.012,burn:26, flame:.8, crown:[0,0],    spot:0,    smoke:1.4},
];
export const fuelIndex=Object.fromEntries(fuels.map((f,i)=>[f?.name??'none',i]));
// The sixteen neighbours a fire can reach: the eight around, and the eight a knight's move away.
const moves=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1],[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]]
  .map(([dx,dy])=>{const d=Math.hypot(dx,dy);return {dx,dy,d,ux:dx/d,uy:dy/d,
    // The two cells a knight's move passes between.
    between:d>2?[[Math.sign(dx)*(Math.abs(dx)>1?1:0),Math.sign(dy)*(Math.abs(dy)>1?1:0)],[Math.sign(dx),Math.sign(dy)]]:null}});

const hash=(a,b)=>{
  let h=Math.imul(a,374761393)^Math.imul(b+1,668265263);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
};
// Smooth noise 0..1 with one feature per `size` cells.
function patches(i,j,size,seed){
  const u=i/size,v=j/size,a=Math.floor(u),b=Math.floor(v),fx=u-a,fy=v-b;
  const sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy),at=(p,q)=>hash(p*7919+seed,q);
  return (at(a,b)*(1-sx)+at(a+1,b)*sx)*(1-sy)+(at(a,b+1)*(1-sx)+at(a+1,b+1)*sx)*sy;
}
// The head of a fire in fuel f: metres per second in a wind of U m/s on flat ground.
export const headRate=(f,U)=>fuels[f]?fuels[f].ros+fuels[f].wind*U:0;
// The share of the head's rate in a direction at `cos` to the wind (1 with it): an
// ellipse with the ignition at its rear focus, longer the stronger the wind.
export function windShape(U,cos){
  const lb=Math.min(7,1+.45*U),e=Math.sqrt(1-1/(lb*lb));
  return (1-e)/(1-e*cos);
}
// Uphill (rise: metres climbed per metre run) a fire runs faster, downhill slower.
export const slopeFactor=rise=>Math.min(5,Math.max(.35,Math.exp(3.5*rise)));

// Still air, dry and flat: the weather of a map without a world (tests).
export const calm={wind:()=>[0,0],moist:()=>0,slope:()=>[0,0],snow:0,dry:1};
// What an ignition brings to a cell: the moisture it still overcomes (0 dry .. 1 soaked; ground
// under snow counts as soaked). A cell catches where it is drier than that. A flame (a match,
// a burning neighbour) brings .7, a flying ember .45; the world's other sources bring their own
// (fire-world.js: lightning, lava, a volcano's bombs).
export const energies={flame:.7,ember:.45};
// How wet a cell is for the fire, by the weather `env`.
const wetness=(env,x,y,t)=>(env.snowAt?.(x,y)??env.snow)>=.25?1:env.moist(x,y,t);

// The fire map over the rectangle box ({x0,y0,nx,ny} in cells of fireCell metres).
// fuelOf(x,y) names the fuel of a cell (an index into fuels, 0: does not burn);
// it is asked once per cell, when a fire first comes near, and remembered.
export function makeFireMap(box,fuelOf=()=>2,{regrow=false,fuelVersion=null}={}){
  const {x0,y0,nx,ny}=box,cells=nx*ny,cell=fireCell;
  // The records, as the GPU gets them: bytes 0,1 the time the fire entered the cell, in
  // ticks (low, high); byte 2 the burn time (bits 0..5, a step of burnOf; 0: never burnt)
  // and the low bits of the crossing time; byte 3 the flags: severity, cold, renewed,
  // the direction the fire travels (bits 4..6, eighths of a turn from +x) and the high
  // bit of the crossing time (a step of crossOf: seconds the front takes through the cell).
  // A splat in the cell catches fire when the front reaches its own place in it, so a
  // front moves through a cell as a line and not cell by cell.
  const rec=new Uint32Array(cells),bytes=new Uint8Array(rec.buffer);
  // Per cell: its fuel + 1 in the low bits (0: not asked yet); LIT: its flames count in
  // the light and smoke around it; QUEUED: it waits in the wheel for an ember to land on it.
  const fuel=new Uint8Array(cells),QUEUED=128,LIT=64,OUT=32;
  // The wheel: per bucket the first waiting cell, per cell the next one in its bucket.
  const next=new Int32Array(cells),head=new Int32Array(wheelSize).fill(-1);
  const bx=Math.ceil(nx/fireBlock),by=Math.ceil(ny/fireBlock),gx=Math.ceil(nx/glowCells),gy=Math.ceil(ny/glowCells);
  // Per block: its cells with a record, and the smoke its burning cells give off.
  const used=new Uint32Array(bx*by),smoke=new Float32Array(bx*by);
  // Per cell of the glow map: flame length of its burning cells, its burnt cells, when it last burnt.
  const heat=new Float32Array(gx*gy),burnt=new Uint16Array(gx*gy),last=new Float32Array(gx*gy).fill(-1e9);
  // The glow map as the GPU gets it (r light, g burnt share, b smoke near the ground), smoothed
  // in time; `lit` lists the cells still changing.
  const glow=new Uint8Array(gx*gy*4),level=new Float32Array(gx*gy),haze=new Float32Array(gx*gy);
  const lit=new Int32Array(gx*gy),listed=new Uint8Array(gx*gy);
  let litCount=0;
  // Tiles of 32 x 32 cells the GPU must get again; blocks to store.
  const tile=32,tx=Math.ceil(nx/tile),ty=Math.ceil(ny/tile);
  const gpuDirty=new Uint8Array(tx*ty),gpuList=new Int32Array(tx*ty),changed=new Set();
  let gpuCount=0;
  const glowRows=[Infinity,-1],glowTaken=[0,0];
  const map={box,x0,y0,nx,ny,cell,cells,rec,bytes,glow,gx,gy,bx,by,tile,tx,ty,
    // The fire's clock [s]; cells burning now, cells with a record, cells waiting in the wheel.
    clock:0,burning:0,burntCells:0,waiting:0,
    // Until when (on the fire's clock) something is still warm: embers glow, smoke rises.
    warmUntil:0,
    // Where the fire has been running to lately (a sum of steps that fades with a time constant of 20 s).
    drift:[0,0],
    bytesGPU:cells*4+gx*gy*4,bytesCPU:cells*4+cells+cells*4+gx*gy*(4+4+4+2+4+4+1)};
  let env=calm,wave=null,simU=0,sweep=0;
  const at=(x,y)=>{
    const i=Math.floor((x-x0)/cell),j=Math.floor((y-y0)/cell);
    return i<0||j<0||i>=nx||j>=ny?-1:j*nx+i;
  };
  // The centre of a cell. One array serves all calls (nothing is built per cell): read it at once.
  const spot=[0,0];
  const centre=c=>{const i=c%nx;spot[0]=x0+(i+.5)*cell;spot[1]=y0+((c-i)/nx+.5)*cell;return spot};
  const blockOf=c=>{const i=c%nx,j=(c-i)/nx;return Math.floor(j/fireBlock)*bx+Math.floor(i/fireBlock)};
  const glowOf=c=>{const i=c%nx,j=(c-i)/nx;return Math.floor(j/glowCells)*gx+Math.floor(i/glowCells)};
  function touch(c){
    const i=c%nx,j=(c-i)/nx,t=Math.floor(j/tile)*tx+Math.floor(i/tile);
    if(!gpuDirty[t]){gpuDirty[t]=1;gpuList[gpuCount++]=t}
    changed.add(blockOf(c));
  }
  function listGlow(g){
    const i=g%gx,j=(g-i)/gx;
    for(let b=Math.max(0,j-1);b<=Math.min(gy-1,j+1);b++)for(let a=Math.max(0,i-1);a<=Math.min(gx-1,i+1);a++){
      const k=b*gx+a;
      if(!listed[k]){listed[k]=1;lit[litCount++]=k}
    }
  }
  // Ticks since the cell caught fire, at tick `now` (a cold cell: far more than any burn
  // time). The stored time wraps after 65536 ticks; a cell is marked cold long before,
  // so a difference in the last sixteenth of the range is a cell that will catch fire shortly.
  const ticksOf=(r,now)=>{
    if(r>>>24&COLD)return 1e9;
    const d=(now-(r&0xFFFF))&0xFFFF;
    return d>61440?d-65536:d;
  };
  // Invalidate only visited blocks. Burning cells keep their original fuel
  // until the accounting for their smoke and heat has finished.
  const stamps=fuelVersion?new Float64Array(bx*by):null;
  function fuelAt(c){
    if(stamps){
      const b=blockOf(c),version=fuelVersion();
      if(stamps[b]!==version){
        stamps[b]=version;
        const x=b%bx*fireBlock,y=Math.floor(b/bx)*fireBlock;
        for(let j=y;j<Math.min(ny,y+fireBlock);j++)for(let i=x;i<Math.min(nx,x+fireBlock);i++){
          const k=j*nx+i;
          if(!(fuel[k]&LIT))fuel[k]&=QUEUED|OUT;
        }
      }
    }
    let f=fuel[c]&15;
    if(!f){
      const [x,y]=centre(c);
      f=1+Math.max(0,Math.min(7,fuelOf(x,y,c)|0));
      fuel[c]=fuel[c]&(QUEUED|LIT|OUT)|f;
    }
    return f-1;
  }
  // Whether cell c holds a record that still counts: during the healing wave an
  // old record counts until the front has passed its place and the ground is whole again.
  function burntAt(c){
    const r=rec[c];
    if(!(r&0x3F0000))return false;
    if(!wave||r>>>24&RENEWED)return true;
    const [x,y]=centre(c);
    return wave.age(x,y)<healTimes.ground;
  }
  function schedule(c,t){
    const u=Math.min(simU+wheelSize-1,Math.max(simU+1,Math.ceil(t/fireTick))),b=u%wheelSize;
    next[c]=head[b];head[b]=c;map.waiting++;
  }
  // What a burning cell adds to the light and the smoke around it.
  const flameOf=(f,sev)=>fuels[f].flame*(sev===3?3:1);
  const smokeOf=(f,sev)=>fuels[f].smoke*(sev===3?2.5:1);
  // Severity of a fire in fuel f under wind U at cell (i,j): crown fires come in
  // patches of some trees, more of them the stronger the wind and the drier the day.
  function severity(f,U,i,j){
    const k=fuels[f];
    if(f===fuelIndex.brush)return 2;
    if(!k.crown[0])return 1;
    const chance=Math.min(1,Math.max(.6*k.crown[0],k.crown[0]+k.crown[1]*(U-2)))*(.6+.4*env.dry);
    return .65*patches(i,j,7,91)+.35*hash(i+31,j)<chance?3:2;
  }
  // Cell c catches fire: the front reaches its centre at time t (seconds on the fire's
  // clock, not before the clock of half a second ago: a front that lags behind the
  // budget lights up now), crossing the cell in `cross` seconds towards (dx,dy).
  function ignite(c,t,U=0,from=-1,cross=1,dx=1,dy=0){
    const f=fuelAt(c);
    if(!f)return false;
    const i=c%nx,j=(c-i)/nx;
    t=Math.max(t,map.clock-.5);
    const sev=severity(f,U,i,j);
    const burn=fuels[f].burn*(.8+.4*hash(i,j+977))*(sev===3?.8:1);
    const code=burnCode(burn),k3=crossClass(cross),b=blockOf(c),g=glowOf(c);
    const dir=Math.round(Math.atan2(dy,dx)/(Math.PI/4))&7;
    if(!(rec[c]&0x3F0000)){used[b]++;map.burntCells++;burnt[g]++}
    // The stored time is the moment the front enters the cell: half a crossing before its centre.
    const entry=Math.round((t-.5*crossOf(k3))/fireTick)&0xFFFF;
    rec[c]=(entry|(code|(k3&3)<<6)<<16|(sev|(wave?RENEWED:0)|dir<<4|(k3>>2)<<7)<<24)>>>0;
    touch(c);
    heat[g]+=flameOf(f,sev);smoke[b]+=smokeOf(f,sev);map.burning++;listGlow(g);fuel[c]|=LIT;
    map.warmUntil=Math.max(map.warmUntil,t+burn+warmTime);
    // A cell on which an ember is about to land waits in the wheel already (a cell can
    // wait only once): the front got there first, the ember's moment becomes the cell's own.
    if(fuel[c]&QUEUED)fuel[c]&=~QUEUED;
    else schedule(c,t+.5);
    if(from>=0){
      const fi=from%nx,fj=(from-fi)/nx;
      map.drift[0]+=i-fi;map.drift[1]+=j-fj;
    }
    // In a strong wind a fierce fire throws embers ahead of its front.
    const k=fuels[f];
    if(k.spot&&U>3.2){
      const p=k.spot*(sev===3?2.5:1)*Math.min(1,(U-3.2)/5);
      if(hash(i+513,j+map.burntCells)<p){
        const [px,py]=centre(c),[wx,wy]=env.wind(px,py,t),w=Math.hypot(wx,wy)||1;
        const far=(25+95*hash(i,j+7))*Math.min(1.6,U/6)/cell,side=(hash(i+3,j)-.5)*.5;
        const ti=Math.round(i+far*(wx/w-side*wy/w)),tj=Math.round(j+far*(wy/w+side*wx/w));
        if(ti>=0&&tj>=0&&ti<nx&&tj<ny){
          const target=tj*nx+ti;
          if(!burntAt(target)&&!(fuel[target]&QUEUED)&&fuelAt(target)){
            fuel[target]|=QUEUED;schedule(target,t+6+14*hash(i,j+19));map.embers++;
          }
        }
      }
    }
    return true;
  }
  // The parts of a record: burn time and crossing time [s], and the time its front
  // reached the cell's centre, given the tick `now`.
  const burnAt=r=>burnOf(r>>>16&63),crossAt=r=>crossOf(r>>>22&3|(r>>>31)<<2);
  const centreTime=(r,now)=>(now-ticksOf(r,now))*fireTick+.5*crossAt(r);
  // A cell has burnt down: its light and smoke go.
  function finish(c,T){
    const r=rec[c],f=fuelAt(c)||fuelIndex.grass,sev=r>>>24&SEV,b=blockOf(c),g=glowOf(c);
    heat[g]=Math.max(0,heat[g]-flameOf(f,sev));smoke[b]=Math.max(0,smoke[b]-smokeOf(f,sev));
    map.burning--;last[g]=T;listGlow(g);fuel[c]&=~LIT;
  }
  // Seconds after its flames a cell can still light a neighbour: a slow fire creeps on
  // from the glowing edge of what has burnt.
  const creep=60;
  // The moment of a cell in the wheel has come.
  function wake(c,T){
    map.waiting--;
    if(fuel[c]&QUEUED){
      // An ember lands: it takes if the cell has not burnt meanwhile and is dry enough.
      fuel[c]&=~QUEUED;
      const [x,y]=centre(c);
      if(!burntAt(c)&&wetness(env,x,y,T)<energies.ember){const [wx,wy]=env.wind(x,y,T);ignite(c,T,Math.hypot(wx,wy))}
      return;
    }
    const r=rec[c];
    if(!(r&0x3F0000)||r>>>24&COLD)return;
    const nowU=Math.round(T/fireTick),t0=centreTime(r,nowU),burn=burnAt(r),end=t0+burn+.5*crossAt(r),over=t0+burn+creep;
    if(T>=end-1e-6&&fuel[c]&LIT)finish(c,T);
    if(T>=over)return;
    const fA=fuelAt(c)||fuelIndex.grass,[x,y]=centre(c),i=c%nx,j=(c-i)/nx;
    let [wx,wy]=env.wind(x,y,T);
    // Gusts: the wind swells and drops over some seconds, differently from place to place.
    const gust=1+.35*Math.sin(T*.37+x*.011+1.7*Math.sin(T*.11+y*.013));
    const U=Math.hypot(wx,wy)*gust,w=Math.hypot(wx,wy)||1;
    wx/=w;wy/=w;
    const moist=wetness(env,x,y,T),[sx,sy]=env.slope(x,y);
    const sev=r>>>24&SEV,flame=flameOf(fA,sev);
    // Wet fuel burns slower, and wetter than a flame overcomes not at all; a crown fire runs before the wind.
    const air=moist>energies.flame?0:(1-moist)*(1-moist)*(fA===fuelIndex.wet?.75+.25*env.dry:env.dry);
    const rateA=headRate(fA,U)*(sev===3?1.8:1)*air;
    // Soaked or snowed under, the cell is out as a source: it burns down and lights nothing
    // more, even when the rain stops. (What the rain did not reach burns on.)
    if(air===0||fuel[c]&OUT){fuel[c]|=OUT;if(fuel[c]&LIT)schedule(c,end);return}
    let wakeAt=over,open=false;
    for(const m of moves){
      const a=i+m.dx,b=j+m.dy;
      if(a<0||b<0||a>=nx||b>=ny)continue;
      const n=b*nx+a;
      if(burntAt(n))continue;
      const fN=fuelAt(n);
      if(!fN)continue;
      // A knight's move crosses a gap of one cell only with flames three metres long.
      if(m.between&&flame<3){
        const [[p,q],[u,v]]=m.between;
        if(!fuelAt((j+q)*nx+i+p)&&!fuelAt((j+v)*nx+i+u))continue;
      }
      open=true;
      const shape=windShape(U,m.ux*wx+m.uy*wy)*slopeFactor(m.ux*sx+m.uy*sy);
      // Fuel lies thicker here and thinner there: the edge of a fire is ragged.
      const rateN=headRate(fN,U)*air*(.62+.76*patches(a,b,4,57)),rA=rateA*shape,rN=rateN*shape;
      if(rA<.004||rN<.004)continue;
      // The fire needs a moment to take hold in a cell before it runs on.
      const tN=t0+.5*m.d*cell*(1/rA+1/rN)+Math.min(.8,.05*burn);
      if(tN>over)continue;
      if(tN<=T)ignite(n,tN,U,c,cell/rN,m.dx,m.dy);
      else if(tN<wakeAt)wakeAt=tN;
    }
    // With unburnt fuel beside it the cell looks again every few seconds (the wind may
    // turn, rain may stop); else only the end of its flames is left to come.
    if(open)schedule(c,Math.min(wakeAt,T+6,fuel[c]&LIT?end:Infinity));
    else if(fuel[c]&LIT)schedule(c,end);
  }
  // Runs the fire on by dt seconds: at most `budget` cells get their moment (the
  // rest keep waiting, in order). Returns the number of cells handled.
  function step(dt,weather=env,budget=600){
    env=weather;
    map.clock+=dt;
    const fade=Math.exp(-dt/20);map.drift[0]*=fade;map.drift[1]*=fade;
    const target=Math.floor(map.clock/fireTick);
    let handled=0;
    if(!map.waiting){simU=target+1}
    while(simU<=target){
      const b=simU%wheelSize;
      let c=head[b];head[b]=-1;
      while(c>=0){
        if(handled>=budget){
          // Out of budget: the rest of this bucket waits for the next call.
          let tail=c;while(next[tail]>=0)tail=next[tail];
          next[tail]=head[b];head[b]=c;
          cool(1);
          return handled;
        }
        const n=next[c];
        wake(c,simU*fireTick);handled++;
        c=n;
      }
      if(head[b]<0)simU++;
    }
    cool(1);
    return handled;
  }
  // Fast forward: runs the fire on by `seconds` in steps, without a budget (bench, tests).
  function advance(seconds,weather=env,dt=.25){
    let handled=0;
    for(let t=0;t<seconds-1e-9;t+=dt){
      handled+=step(Math.min(dt,seconds-t),weather,Infinity);
      // The clock may run for hours: the cold cells are found before their time wraps round.
      if(Math.floor(map.clock/600)!==Math.floor((map.clock-dt)/600))cool(bx*by);
    }
    return handled;
  }
  // Retire old scars and let fuel grow back well before
  // the sixteen bits of their time may wrap (after four and a half hours of fire).
  function cool(count){
    const now=Math.round(map.clock/fireTick),limit=(regrow?9000:coldAge)/fireTick;
    for(let k=0;k<count;k++){
      sweep=(sweep+1)%(bx*by);
      if(!used[sweep])continue;
      const i0=(sweep%bx)*fireBlock,j0=Math.floor(sweep/bx)*fireBlock;
      for(let j=j0;j<Math.min(ny,j0+fireBlock);j++)for(let c=j*nx+i0,e=j*nx+Math.min(nx,i0+fireBlock);c<e;c++){
        const r=rec[c];
        if(!(r&0x3F0000)||ticksOf(r,now)<=limit)continue;
        // A standalone spread simulation keeps its cumulative footprint.
        if(!regrow){
          if(!(r>>>24&COLD)){rec[c]=(r|COLD<<24)>>>0;touch(c)}
          continue;
        }
        if(wave||fuel[c]&(QUEUED|LIT))continue;
        rec[c]=0;fuel[c]=0;used[sweep]--;map.burntCells--;
        const g=glowOf(c);burnt[g]--;listGlow(g);touch(c);
      }
    }
  }
  // Sets fire to the burnable cells within `radius` metres of (x,y): the middle at once, the
  // rest `pace` seconds later per metre from it; those that are drier than the ignition's
  // `energy` overcomes (energies, above). Returns how many caught.
  function igniteAt(x,y,radius=3,weather=env,pace=.4,energy=energies.flame){
    env=weather;
    let n=0;
    const r=Math.ceil(radius/cell),ci=Math.floor((x-x0)/cell),cj=Math.floor((y-y0)/cell);
    for(let j=cj-r;j<=cj+r;j++)for(let i=ci-r;i<=ci+r;i++){
      if(i<0||j<0||i>=nx||j>=ny)continue;
      const px=x0+(i+.5)*cell,py=y0+(j+.5)*cell,d=Math.hypot(px-x,py-y);
      if(d>Math.max(radius,cell*.75))continue;
      const c=j*nx+i;
      if(burntAt(c)||!fuelAt(c)||wetness(env,px,py,map.clock)>energy)continue;
      const [wx,wy]=env.wind(px,py,map.clock);
      if(ignite(c,map.clock+.5+pace*d,Math.hypot(wx,wy),-1,1,px-x,py-y))n++;
    }
    return n;
  }
  // The nearest cell to (x,y) within `reach` metres that would burn now, or null.
  function fuelNear(x,y,reach=60){
    const ci=Math.floor((x-x0)/cell),cj=Math.floor((y-y0)/cell),R=Math.ceil(reach/cell);
    for(let ring=0;ring<=R;ring++){
      let best=null,bestD=Infinity;
      for(let j=cj-ring;j<=cj+ring;j++)for(let i=ci-ring;i<=ci+ring;i+=(Math.abs(j-cj)===ring?1:2*ring||1)){
        if(i<0||j<0||i>=nx||j>=ny)continue;
        const c=j*nx+i;
        if(burntAt(c)||!fuelAt(c))continue;
        const d=Math.hypot(i-ci,j-cj);
        if(d<bestD){bestD=d;best=c}
      }
      if(best!==null){const [px,py]=centre(best);return {x:px,y:py,fuel:fuelAt(best),distance:bestD*cell}}
    }
    return null;
  }
  // What the map says at (x,y): fuel, whether it burns, how far burnt (0..1), severity,
  // seconds since ignition, the flames' strength now (0..1) and the embers' glow.
  function stateAt(x,y){
    const c=at(x,y);
    if(c<0)return {fuel:0,burning:false,burnt:0,severity:0,age:-1,flame:0,ember:0};
    const r=rec[c],f=fuelAt(c);
    if(!(r&0x3F0000))return {fuel:f,burning:false,burnt:0,severity:0,age:-1,flame:0,ember:0};
    const keep=wave&&!(r>>>24&RENEWED)?healKeep(wave.age(x,y),healTimes.ground):1;
    const age=r>>>24&COLD?1e9:map.clock-centreTime(r,Math.round(map.clock/fireTick)),burn=burnAt(r);
    const c2=fireCurve(age,burn);
    return {fuel:f,burning:age<burn&&keep>0,burnt:c2.char*keep,severity:r>>>24&SEV,age,flame:c2.flame*keep,ember:c2.ember*keep};
  }
  // How black the ground at (x,y) is burnt, 0 or 1, without building anything (asked for
  // every puff of dust the wheels raise).
  function charAt(x,y){
    const c=at(x,y);
    if(c<0)return 0;
    const r=rec[c];
    if(!(r&0x3F0000))return 0;
    if(wave&&!(r>>>24&RENEWED)&&healKeep(wave.age(x,y),healTimes.ground)<=0)return 0;
    const age=map.clock-centreTime(r,Math.round(map.clock/fireTick));
    return age>1.2*fireRamp(burnAt(r))&&(!regrow||age<2700)?1:0;
  }
  // For the pool of flames (fire-pool.js): what burns at the very place (x,y) now. Fills
  // out: flame 0..1, fuel, sev, since (seconds since the front reached the place), burn.
  function probe(x,y,out){
    out.flame=0;out.fuel=0;out.sev=0;out.since=-1;out.burn=0;
    const u=(x-x0)/cell,v=(y-y0)/cell,i=Math.floor(u),j=Math.floor(v);
    if(i<0||j<0||i>=nx||j>=ny)return out;
    const c=j*nx+i,r=rec[c];
    // The fire from before a healing wave is out.
    if(!(r&0x3F0000)||wave&&!(r>>>24&RENEWED))return out;
    const burn=burnAt(r);
    out.fuel=fuelAt(c);out.sev=r>>>24&SEV;out.burn=burn;
    if(r>>>24&COLD){out.since=1e6;return out}
    const a=(r>>>28&7)*Math.PI/4,dx=Math.cos(a),dy=Math.sin(a);
    const along=Math.min(1,Math.max(0,((u-i-.5)*dx+(v-j-.5)*dy)/(Math.abs(dx)+Math.abs(dy))+.5));
    const since=ticksOf(r,Math.floor(map.clock/fireTick))*fireTick-crossAt(r)*along;
    out.since=since;
    if(since>0&&since<burn){
      const ramp=fireRamp(burn),fade=Math.max(.35*burn,3);
      out.flame=smoothstep(0,ramp,since)*(1-smoothstep(burn-fade,burn,since));
    }
    return out;
  }
  // Forgets the fuel of the cells within `radius` of (x,y): it is asked again
  // (tyre tracks and flattened plants there may have changed it).
  function refuel(x,y,radius=3){
    const r=Math.ceil(radius/cell),ci=Math.floor((x-x0)/cell),cj=Math.floor((y-y0)/cell);
    for(let j=Math.max(0,cj-r);j<=Math.min(ny-1,cj+r);j++)for(let i=Math.max(0,ci-r);i<=Math.min(nx-1,ci+r);i++)fuel[j*nx+i]&=QUEUED|LIT|OUT;
  }
  // The glow map follows the fire smoothly: light rises in about a second and dies in
  // three, the haze of smoke near the ground lingers. Returns the rows that changed, or null.
  function light(dt){
    const up=1-Math.exp(-dt/.8),down=1-Math.exp(-dt/3),slow=1-Math.exp(-dt/25);
    let kept=0;
    for(let n=0;n<litCount;n++){
      const g=lit[n],i=g%gx,j=(g-i)/gx;
      // The light of a cell reaches its neighbours.
      let sum=0;
      for(let b=Math.max(0,j-1);b<=Math.min(gy-1,j+1);b++)for(let a=Math.max(0,i-1);a<=Math.min(gx-1,i+1);a++)
        sum+=heat[b*gx+a]*(a===i&&b===j?1:a===i||b===j?.45:.25);
      const target=1-Math.exp(-sum/60);
      level[g]+=(target-level[g])*(target>level[g]?up:down);
      haze[g]+=(target-haze[g])*slow;
      const r=Math.round(255*level[g]),h=Math.round(255*haze[g]),share=Math.min(255,Math.round(255*burnt[g]/(glowCells*glowCells)));
      if(glow[4*g]!==r||glow[4*g+1]!==share||glow[4*g+2]!==h){
        glow[4*g]=r;glow[4*g+1]=share;glow[4*g+2]=h;
        glowRows[0]=Math.min(glowRows[0],j);glowRows[1]=Math.max(glowRows[1],j);
      }
      if(target>0||level[g]>.002||haze[g]>.002)lit[kept++]=g;
      else{level[g]=haze[g]=0;listed[g]=0}
    }
    litCount=kept;
  }
  function takeGlowRows(){
    if(glowRows[1]<0)return null;
    glowTaken[0]=glowRows[0];glowTaken[1]=glowRows[1];glowRows[0]=Infinity;glowRows[1]=-1;
    return glowTaken;
  }
  const glowCell=(a,b,channel)=>a<0||b<0||a>=gx||b>=gy?0:glow[4*(b*gx+a)+channel]/255;
  // Light of the fire at a place, 0..1, between the cells of the glow map (as the shader reads it).
  function glowAt(x,y,channel=0){
    const u=(x-x0)/(cell*glowCells)-.5,v=(y-y0)/(cell*glowCells)-.5,i=Math.floor(u),j=Math.floor(v),fx=u-i,fy=v-j;
    return (glowCell(i,j,channel)*(1-fx)+glowCell(i+1,j,channel)*fx)*(1-fy)+(glowCell(i,j+1,channel)*(1-fx)+glowCell(i+1,j+1,channel)*fx)*fy;
  }
  // The tiles the GPU must get again: calls send(i0,j0,width,height) for at most `limit` of them.
  function takeTiles(send,limit=96){
    const n=Math.min(limit,gpuCount);
    for(let k=0;k<n;k++){
      const t=gpuList[--gpuCount],i0=(t%tx)*tile,j0=Math.floor(t/tx)*tile;
      gpuDirty[t]=0;
      send(i0,j0,Math.min(tile,nx-i0),Math.min(tile,ny-j0));
    }
    return n;
  }
  function allTiles(){
    gpuCount=0;
    for(let t=0;t<tx*ty;t++){gpuDirty[t]=1;gpuList[gpuCount++]=t}
  }
  // Empties the wheel and puts out everything that burns (the records stay).
  function quench(){
    for(let b=0;b<wheelSize;b++){
      for(let c=head[b];c>=0;c=next[c])fuel[c]&=~(QUEUED|LIT);
      head[b]=-1;
    }
    map.waiting=0;map.burning=0;
    for(let g=0;g<gx*gy;g++)if(heat[g]){heat[g]=0;listGlow(g)}
    smoke.fill(0);map.drift=[0,0];
  }
  // The healing wave starts: active fire goes out; the records become old ones,
  // which every splat lets fade as the front passes. What is lit from now on stays.
  function beginHeal(w){
    endHeal();
    // What still flamed counts as burnt down: an old record never flames again on the CPU.
    quench();
    wave=w;
    for(let b=0;b<bx*by;b++)if(used[b])changed.add(b);
  }
  // The wave is over: the old records are dropped, the marks of the new ones go.
  function endHeal(){
    if(!wave)return;
    wave=null;
    for(let b=0;b<bx*by;b++){
      if(!used[b])continue;
      const i0=(b%bx)*fireBlock,j0=Math.floor(b/bx)*fireBlock;
      for(let j=j0;j<Math.min(ny,j0+fireBlock);j++)for(let c=j*nx+i0,e=j*nx+Math.min(nx,i0+fireBlock);c<e;c++){
        const r=rec[c];
        if(!(r&0x3F0000))continue;
        if(r>>>24&RENEWED)rec[c]=(r&~(RENEWED<<24))>>>0;
        else{
          rec[c]=0;used[b]--;map.burntCells--;
          const g=glowOf(c);burnt[g]--;listGlow(g);
          fuel[c]&=QUEUED;
        }
        touch(c);
      }
    }
  }
  // The blocks changed since the last call, for storing ({key,bi,bj,data}); during
  // the healing wave only what was lit since it began.
  function takeChanges(){
    const out=[];
    for(const b of changed){
      const bi=b%bx,bj=Math.floor(b/bx),data=new Uint32Array(fireBlock*fireBlock);
      let any=false;
      for(let v=0;v<fireBlock;v++)for(let u=0;u<fireBlock;u++){
        const i=bi*fireBlock+u,j=bj*fireBlock+v;
        if(i>=nx||j>=ny)continue;
        const r=rec[j*nx+i];
        if(!(r&0x3F0000)||wave&&!(r>>>24&RENEWED))continue;
        data[v*fireBlock+u]=(r&~(RENEWED<<24))>>>0;any=true;
      }
      out.push(any?{key:bi+','+bj,bi,bj,data}:{key:bi+','+bj,gone:true});
    }
    changed.clear();
    return out;
  }
  // Brings back a stored block; cells that have burnt since keep their own record.
  function restore(r){
    for(let v=0;v<fireBlock;v++)for(let u=0;u<fireBlock;u++){
      const i=r.bi*fireBlock+u,j=r.bj*fireBlock+v,d=r.data[v*fireBlock+u];
      if(i>=nx||j>=ny||!(d&0x3F0000))continue;
      const c=j*nx+i;
      if(rec[c]&0x3F0000)continue;
      rec[c]=d;used[blockOf(c)]++;map.burntCells++;
      const g=glowOf(c);burnt[g]++;listGlow(g);
      const t=Math.floor(j/tile)*tx+Math.floor(i/tile);
      if(!gpuDirty[t]){gpuDirty[t]=1;gpuList[gpuCount++]=t}
    }
  }
  // After the stored blocks are back and the clock is set to the stored one: the
  // cells that were still burning burn on, and the fire spreads from them again.
  function resume(clock=map.clock){
    quench();
    map.clock=clock;simU=Math.floor(clock/fireTick);
    if(map.burntCells)map.warmUntil=clock+warmTime;
    const now=Math.round(clock/fireTick);
    for(let b=0;b<bx*by;b++){
      if(!used[b])continue;
      const i0=(b%bx)*fireBlock,j0=Math.floor(b/bx)*fireBlock;
      for(let j=j0;j<Math.min(ny,j0+fireBlock);j++)for(let c=j*nx+i0,e=j*nx+Math.min(nx,i0+fireBlock);c<e;c++){
        const r=rec[c];
        if(!(r&0x3F0000)||r>>>24&COLD)continue;
        const since=clock-centreTime(r,now),burn=burnAt(r);
        if(since>=burn+creep)continue;
        if(since<burn+.5*crossAt(r)){
          const f=fuelAt(c)||fuelIndex.grass,sev=r>>>24&SEV,g=glowOf(c);
          heat[g]+=flameOf(f,sev);smoke[b]+=smokeOf(f,sev);map.burning++;listGlow(g);fuel[c]|=LIT;
        }
        schedule(c,clock+hash(c,7));
      }
    }
    return map.burning;
  }
  function clear(){
    quench();wave=null;
    rec.fill(0);fuel.fill(0);used.fill(0);burnt.fill(0);last.fill(-1e9);
    level.fill(0);haze.fill(0);glow.fill(0);listed.fill(0);litCount=0;glowRows[0]=0;glowRows[1]=gy-1;
    map.burntCells=0;map.embers=0;map.warmUntil=0;changed.clear();
    for(let b=0;b<bx*by;b++)changed.add(b);
    allTiles();
  }
  // Burnt ground in square metres, and how much of it burns now.
  const area=()=>({burnt:map.burntCells*cell*cell,burning:map.burning*cell*cell});
  // The blocks that give off most smoke now: [{x,y,smoke}] (block centres), strongest first.
  // The list and its entries are kept and filled anew: read them before the next call.
  const plumeList=[],plumeOut=[],plumeKept=[],bySmoke=(a,b)=>smoke[b]-smoke[a];
  function plumes(limit=12){
    plumeList.length=0;plumeOut.length=0;
    for(let b=0;b<bx*by;b++)if(smoke[b]>0)plumeList.push(b);
    plumeList.sort(bySmoke);
    for(let k=0;k<Math.min(limit,plumeList.length);k++){
      const b=plumeList[k],p=plumeKept[k]??(plumeKept[k]={block:0,x:0,y:0,smoke:0});
      p.block=b;p.x=x0+((b%bx)+.5)*fireBlock*cell;p.y=y0+(Math.floor(b/bx)+.5)*fireBlock*cell;p.smoke=smoke[b];
      plumeOut.push(p);
    }
    return plumeOut;
  }
  // How far the furthest corner of the map lies from (x,y).
  const reach=(x,y)=>Math.hypot(Math.max(x-x0,x0+nx*cell-x),Math.max(y-y0,y0+ny*cell-y));
  Object.assign(map,{at,centre,fuelAt,burntAt,ignite:igniteAt,fuelNear,stateAt,charAt,refuel,step,advance,light,takeGlowRows,glowAt,takeTiles,allTiles,
    beginHeal,endHeal,takeChanges,restore,resume,clear,area,plumes,reach,quench,embers:0,
    heat,last,smoke,glowOf,blockOf,probe});
  Object.defineProperties(map,{
    // Whether the glow map still shows light or smoke anywhere.
    glowing:{get:()=>litCount>0||map.burning>0},
    healing:{get:()=>!!wave},wave:{get:()=>wave},
    // Whether the shader has anything to read.
    active:{get:()=>map.burntCells>0},
    weather:{get:()=>env,set:w=>{env=w}}});
  return map;
}

// The life of a burnt cell `age` seconds after it caught fire, flaming for `burn`
// seconds (as fireCurve in the shader): the flames rise, hold and die down; the
// ground chars as they pass; embers glow on and fade; ash shows as it cools.
const smoothstep=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
export const fireRamp=burn=>Math.min(6,Math.max(1.5,.3*burn));
export const emberLife=burn=>15+1.2*burn;
export function fireCurve(age,burn){
  if(age<0)return {flame:0,char:0,ember:0,ash:0};
  const ramp=fireRamp(burn),fade=Math.max(.35*burn,3);
  const flame=smoothstep(0,ramp,age)*(1-smoothstep(burn-fade,burn,age));
  return {flame,char:smoothstep(.2*ramp,1.2*ramp,age),
    ember:age<burn-fade?smoothstep(.5*ramp,1.5*ramp,age):Math.exp(-Math.max(0,age-burn)/emberLife(burn)),
    ash:smoothstep(.6*burn,burn+10,age)};
}
