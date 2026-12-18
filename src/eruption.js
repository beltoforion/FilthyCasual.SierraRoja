// The eruption of the Volcán Tizón (volcano.js): what happens when the player sets it
// off, and the lava it leaves (lava.js).
//
// An eruption runs on the clock of the lava map (it pours its lava step by step):
//   0 to 6 s     the mountain rumbles (the camera shakes), steam rises, the crater glows
//   from 6 s     a lava fountain stands 120 to 240 m over the vent, bombs fall round the
//                crater and a dark column of ash climbs two to three and a half kilometres
//                and streams off downwind (eruption-pool.js)
//   6 to 420 s   lava wells up: a fifth into the crater, where it fills a lava lake that
//                spills over through the breach and, at the height of the eruption, over two
//                low points of the rim (west and south-east) in thin fast tongues; the rest
//                at the foot of the breach. The rate rises to 1600 m3/s within half a
//                minute, holds for four and a half minutes and dies away within two (about
//                half a million m3 in all)
// Each start has its own age. The vents share one flow simulation and one
// particle pool, even when several eruptions overlap at the same site.
// The flows run on as long as they are fed, and come to rest some minutes after the
// vent has stopped; they glow on for a while as they set.
//
// What the lava meets is destroyed:
//   - vegetation catches fire where the lava reaches it (the wildfire, fire-world.js):
//     every cell the lava first covers is set alight, so the flames run along the front
//     and the edges, and the fire may run on into the forest; plants under the lava are
//     gone and trees are left as black snags (lava-shader.js)
//   - a bomb that lands in pine litter or grass may set it alight (bombFires)
//   - a building (route.rainShelters) holds the lava back until the lava stands 1.2 m
//     high against it, or molten lava half a metre deep; then it collapses as a whole,
//     as under a meteor (the impact map, meteor.js fell), and the lava flows over it
//   - roads are buried; the traffic stops before molten lava and crawls over the cooled
//     field (traffic.js); for the car see physics.js
// Everything stays: the lava map is stored in the browser like the fire (world-memory.js),
// with the eruption's clock, so an eruption or a flow that was running goes on after a
// reload; the buildings that fell stay down. "Reset Environment" heals it with the wave
// (heal.js): the volcano falls quiet, molten lava sets where it is, and the wave lets
// the field sink back into the ground; then the map is empty.
import {vent,makeFaults,chooseRun} from './rift.js';
import {healKeep,healTimes} from './heal.js';
import {makeLavaMap,lavaCell,lavaBlock,lavaRows,lavaRheology} from './lava.js';
import {makeEruptionPool} from './eruption-pool.js';
import {volcanoSite as S,vents,overflows,fissure} from './volcano.js';

// The eruption's course [s on the lava clock]: rumble, rise, hold, end; its peak rate
// [m3/s]; the share that wells up in the crater.
export const eruptionCourse={rumble:6,rise:30,hold:300,end:420,peak:1600,crater:.2};
const C=eruptionCourse;
// The rate of effusion t seconds into an eruption [m3/s].
export function effusionRate(t){
  return courseRate(t,C.rumble,C.rise,C.hold,C.end,C.peak);
}
// The rate of the active fissure t seconds into the eruption [m3/s].
const F=fissure;
export const fissureRate=t=>courseRate(t,F.opens,F.opens+F.rise,F.hold,F.end,F.peak);
function courseRate(t,c0,c1,c2,c3,peak){
  if(t<c0||t>=c3)return 0;
  if(t<c1)return peak*(t-c0)/(c1-c0);
  if(t<c2)return peak;
  const k=(t-c2)/(c3-c2);
  return peak*(1-k)*(1-k);
}
// The vent does not pour evenly: the rate pulses by up to 40 % with periods of about 40
// and 70 s (its mean over a long time is 1), and a pulse sends a new surge down the flows.
const TAU=2*Math.PI;
export const effusionPulse=t=>1+.24*Math.sin(TAU*t/41+.7)+.16*Math.sin(TAU*t/67+2.3);
// How a building stops lava and when it falls: the lava against it (any depth, or
// molten depth) that brings it down [m].
export const buildingFalls={lava:1.2,molten:.5};
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};

// route: the course (its surface, impacts, rainShelters, fire); the fire: fire-world.js.
export function makeEruption(route,{fire=route.fire??null,random=Math.random}={}){
  // Extend the original 1536 m square in whole save blocks.
  const blockX=10,blockY=8,block=lavaBlock*lavaCell;
  const ground=(x,y)=>route.surface(x,y)+(route.impacts?.height(x,y)??0);
  function waterDepth(x,y,bed){
    const w=route.hydrology;
    let z=w?.waterAt(x,y);
    if(!w&&route.waters)for(const body of route.waters){
      z=body(x,y);
      if(z!=null)break;
    }
    return z==null?0:Math.max(0,z-bed-(w?.height?.(x,y)??0)+displacement(x,y));
  }
  const map=makeLavaMap({x0:S.x-768-blockX*block,y0:S.y-768-blockY*block,blockX,blockY,rows:lavaRows,waterDepth},ground);
  const pool=makeEruptionPool({surface:(x,y)=>ground(x,y)+map.height(x,y)});
  const floor=route.surface(S.x,S.y);
  const cone={x:S.x,y:S.y,rim:S.rim,rimZ:S.top,flank:S.flank};
  // Ages on the lava clock, oldest first.
  const eruptions=[];
  let count=0,afterglow=0,longest=0,shake=0;
  // Seconds since the last eruption ended (-1: none since loading or healing): the vent
  // degasses for ten minutes after it, and its crater glows at night for some minutes.
  let after=-1;
  const quietTime=600,quiet={gas:0,glow:0};
  // ash: the ash that has fallen from the plume, [x,y] the way the wind carried it and how much
  // (1 a full blanket near the vent, after some seven minutes of a full column; repeated
  // eruptions add to it, up to 2). It stays like the lava and goes with the healing wave.
  const uniform={erupting:0,fountain:0,vent:[S.x,S.y,floor],ash:[.955,.296,0]};
  // ---- Buildings ----
  let shelters=null,shelterCount=0;
  const buildings=[];
  // Builds the list of the buildings in the map once they are there: each holds the lava back.
  function syncBuildings(){
    const list=route.rainShelters;
    if(!list||(list===shelters&&list.length===shelterCount))return;
    shelters=list;shelterCount=list.length;buildings.length=0;
    const x1=map.x0+map.n*map.cell,y1=map.y0+map.rows*map.cell;
    for(const box of list){
      if(box[2]<map.x0||box[0]>x1||box[3]<map.y0||box[1]>y1)continue;
      const z=route.surface((box[0]+box[2])/2,(box[1]+box[3])/2);
      const b={box,wall:Math.max(1,(box[4]??z+5)-z),down:false};
      buildings.push(b);
      map.setWall(box[0],box[1],box[2],box[3],b.wall);
    }
    // Lava that is there already (brought back from the store) has brought them down before.
    for(const b of buildings)if(!b.down&&pressed(b))fall(b,-1e9);
  }
  // Lava against a building at a ring of places 2 m round it: whether it brings it down.
  const ring=[];
  function pressed(b){
    const [x0,y0,x1,y1]=b.box,r=map.rect;
    if(r[2]<r[0]||x1+4<r[0]||x0-4>r[2]||y1+4<r[1]||y0-4>r[3])return false;
    ring.length=0;
    const nx=Math.max(2,Math.ceil((x1-x0)/3)),ny=Math.max(2,Math.ceil((y1-y0)/3));
    for(let k=0;k<=nx;k++){const x=x0+(x1-x0)*k/nx;ring.push([x,y0-2],[x,y1+2])}
    for(let k=1;k<ny;k++){const y=y0+(y1-y0)*k/ny;ring.push([x0-2,y],[x1+2,y])}
    for(const [x,y] of ring){
      const s=map.stateAt(x,y);
      if(s.total>=buildingFalls.lava||s.molten>=buildingFalls.molten&&s.heat>lavaRheology.solidus)return true;
    }
    return false;
  }
  // A building falls at time t on the renderer's clock (-1e9: it is down already).
  function fall(b,t){
    b.down=true;
    route.impacts?.fell(b.box,t);
    map.setWall(b.box[0],b.box[1],b.box[2],b.box[3],0);
    // The parts of one structure fall together; the molten lava round them slumps onto the
    // rubble (not when they are brought down again after a reload: the lava is as it was).
    if(b.box[5]!==undefined)for(const o of buildings)if(o!==b&&!o.down&&o.box[5]===b.box[5]){
      o.down=true;map.setWall(o.box[0],o.box[1],o.box[2],o.box[3],0);map.soften(o.box[0],o.box[1],o.box[2],o.box[3]);
      if(t>-1e8)map.spill(o.box[0],o.box[1],o.box[2],o.box[3]);
    }
    // (Its rubble gives way to the lava, also when it is brought down after a reload.)
    map.soften(b.box[0],b.box[1],b.box[2],b.box[3]);
    if(t>-1e8)map.spill(b.box[0],b.box[1],b.box[2],b.box[3]);
  }
  function coversBuilding(box){
    const b=buildings.find(b=>b.box===box);
    return b?.down&&pressed(b);
  }
  function restoreWall(box){
    const b=buildings.find(b=>b.box===box);
    if(b?.down){b.down=false;map.setWall(box[0],box[1],box[2],box[3],b.wall)}
  }
  function checkBuildings(t){
    syncBuildings();
    for(const b of buildings)if(!b.down&&pressed(b))fall(b,t);
  }
  // ---- Fire ----
  // Every cell the lava first covers sets the vegetation there alight, even wet (its energy:
  // fire-world.js, igniters).
  function ignite(){
    const cells=map.takeFresh();
    if(!cells.length)return;
    const [vx,vy]=vents.breach;
    for(const c of cells){
      const [x,y]=map.centre(c);
      let reach=Math.hypot(x-vx,y-vy);
      for(const run of cuts.keys()){
        const [a,b,dx,dy]=vent(run,0);
        const [u,v]=vent(run,Math.max(0,Math.min(run.length,(x-a)*dx+(y-b)*dy)));
        reach=Math.min(reach,Math.hypot(x-u,y-v));
      }
      longest=Math.max(longest,reach);
      fire?.ignite(x,y,2.6,fire.air,.2,fire.igniters?.lava);
    }
  }
  // A bomb that comes down in pine litter or grass now and then sets it alight: only a clot of
  // 0.2 m or more that was not long enough in the air to cool through (under 15 s), and then one
  // in 10 to 30 (3 to 10 %, the larger the likelier), where the ground is not too wet for its heat
  // (fire-world.js, igniters.bomb: not in the rain, nor on the dampest patches of the volcano's
  // forest floor, where also most of those that catch die out): some 20 to 40 spot fires in a dry
  // eruption. Never on bare scoria or on lava (there is no fuel).
  function bombFires(){
    const list=pool.takeLandings();
    if(!list.length||!fire)return;
    for(const [x,y,s,flight] of list){
      if(s<.2||flight>15||map.height(x,y)>.2)continue;
      if(Math.random()<.03+.07*Math.min(1,(s-.2)/.4))fire.ignite(x,y,1+1.5*Math.min(1,s),fire.air,.15,fire.igniters?.bomb);
    }
  }
  // Heat actually transferred to water drives the steam. Contact with
  // molten material can also fragment the crust and eject ash.
  const steam=[],blasts=[];
  let blastClock=0;
  function findSteam(dt){
    const {amount,cells}=map.takeSteam();
    blasts.length=steam.length=0;steamPower=0;
    if(!cells.length)return;
    const power=amount/Math.max(.2,dt),hot=[];
    for(const c of cells){
      const [x,y]=map.centre(c),z=route.hydrology?route.hydrology.waterAt(x,y):map.land(c)+map.water[c];
      if(z==null)continue;
      const molten=map.h[c]>0&&map.heat[c]>lavaRheology.solidus;
      const strength=molten?.5+map.heat[c]*Math.min(2,map.h[c]):.03+map.heat[c];
      const source=[x,y,z,strength];
      steam.push(source);
      if(molten)hot.push(source);
    }
    if(!steam.length)return;
    steamPower=Math.min(1,Math.sqrt(power/4));
    blastClock-=dt;
    if(blastClock<=0&&hot.length&&power>.025){
      const count=1+Math.floor(2*steamPower);
      for(let i=0;i<count;i++)blasts.push(hot[Math.floor(Math.random()*hot.length)].slice(0,3));
      blastClock=(.6+Math.random()*1.7)/Math.max(.12,steamPower);
    }
  }
  let steamPower=0;
  // ---- The eruption's course ----
  // The cut survives the eruption. A later opening at the same site adds
  // lava and heat without cutting the ground twice.
  const faults=makeFaults(),cuts=new Map(),splits=[];
  let segment=null,activeRuns=[];
  function clearFaults(){
    faults.clear();cuts.clear();splits.length=0;segment=null;activeRuns=[];
  }
  function location(){
    const [x,y]=vent(segment,segment.length/2);
    return 'X '+Math.round(x)+' Y '+Math.round(y);
  }
  const frontAt=(run,t)=>Math.max(0,Math.min(run.length+12,(t-F.opens)*50));
  function open(run,t=0){
    const mouths=splits.find(s=>s.run===run)?.mouths??Array.from({length:1+Math.floor(run.length/7.5)},(_,i)=>{
      const [x,y,dx,dy]=vent(run,7.5*i);
      return [x,y,0,dx,dy];
    });
    const front=frontAt(run,t);
    splits.push({run,t,front,mouths,curtain:{mouths:[],strength:0,jets:false}});
    if(front>0)faults.paint(run,front,true);
  }
  function startFissure(run){
    if(map.healing)return 'healing';
    const history=[...cuts.keys()];
    run??=chooseRun(history,random);
    segment=history.find(r=>r.line===run.line&&r.offset===run.offset&&r.x===run.x&&r.length===run.length)??run;
    if(!cuts.has(segment))cuts.set(segment,0);
    open(segment);
    activeRuns=splits.map(s=>s.run);
    return true;
  }
  function pourFissure(s,dt){
    const {run,mouths,t}=s;
    const advance=frontAt(run,t);
    if(advance>s.front){
      s.front=advance;cuts.set(run,Math.max(cuts.get(run),advance));
      faults.paint(run,advance,true);
    }
    const volume=fissureRate(t)*effusionPulse(t+20)*dt/mouths.length;
    if(volume<=0)return;
    for(let i=0;i<mouths.length&&7.5*i<advance;i++){
      const [x,y,,dx,dy]=mouths[i];
      const pulse=volume*(1+.35*Math.sin(1.7*i+t*.31)+.35*Math.cos(.42*i));
      for(const side of [-1,1]){
        const v=pulse*(.5+side*.21*Math.sin(.63*i+t*.045));
        const radius=side*(10+1.6*Math.sin(i));
        map.pour(x-dy*radius,y+dx*radius,v*.96,4.4);
        map.heap(x-dy*side*7,y+dx*side*7,v*.04,3);
      }
    }
  }
  const spills=new Float64Array(overflows.length);
  function pour(dt){
    if(splits.length){
      for(const s of splits)s.t+=dt;
      if(splits[0].t>=F.end){
        while(splits.length&&splits[0].t>=F.end){
          const s=splits.shift();
          faults.paint(s.run,s.front,false);
        }
        // A crossing or a reactivated stretch may still be hot.
        for(const s of splits)if(s.front>0)faults.paint(s.run,s.front,true);
        activeRuns=splits.map(s=>s.run);
      }
      for(const s of splits)pourFissure(s,dt);
    }
    if(!eruptions.length){if(after>=0)after+=dt;return}
    // Sum the discharges before touching the map. Every vent is fed once per step.
    let rate=0,spilt=0;
    spills.fill(0);
    for(let i=0;i<eruptions.length;i++){
      const t=eruptions[i],q=effusionRate(t)*effusionPulse(t);
      eruptions[i]+=dt;
      if(q<=0)continue;
      rate+=q;
      uniform.ash[2]=Math.min(2,uniform.ash[2]+dt*smooth(C.rumble,C.rumble+20,t)/420);
      for(let j=0;j<overflows.length;j++){
        const v=overflows[j];
        spills[j]+=q*v.share*smooth(v.from,v.from+15,t)*(1-smooth(v.to-15,v.to,t));
      }
    }
    while(eruptions.length&&eruptions[0]>=C.end+5)eruptions.shift();
    if(!eruptions.length)after=0;
    if(rate>0){
      for(let j=0;j<overflows.length;j++)if(spills[j]>0){
        const v=overflows[j];
        spilt+=spills[j];map.pour(v.x,v.y,spills[j]*dt,3);
      }
      map.pour(...vents.crater,rate*C.crater*dt,14);
      map.pour(...vents.breach,(rate*(1-C.crater)-spilt)*dt,5);
      map.churn(...vents.crater,S.floor+12,dt,3);
    }
  }
  function start(){
    if(map.healing)return 'healing';
    if(!eruptions.length)longest=0;
    eruptions.push(0);count++;after=-1;
    return true;
  }
  function fountain(){
    let total=0;
    for(const t of eruptions)if(t>=C.rumble)total+=Math.max(.25,effusionRate(t)*effusionPulse(t)/C.peak);
    return Math.min(1.2,total);
  }
  // One frame. game: {eye, seconds (the renderer's clock), night, wind:[x,y]}.
  let buildingClock=0,fumeClock=0,steamClock=0;
  const fumes=[];
  // A crater struck into the lava's square changes the ground the lava flows on.
  let craters=0;
  function regroundCraters(){
    const list=route.impacts?.impacts;
    if(!list){craters=0;return}
    if(list.length<craters)craters=0;
    for(;craters<list.length;craters++){const c=list[craters];map.reground(c.x,c.y,(c.r??10)*2.5+6)}
  }
  function frame(dt,game){
    syncBuildings();regroundCraters();
    // The ash falls where the wind carries the plume (its direction followed while it erupts).
    if(eruptions.length&&game.wind){
      const [wx,wy]=game.wind,w=Math.hypot(wx,wy);
      if(w>.3){const k=1-Math.exp(-dt/30),a=uniform.ash;a[0]+=(wx/w-a[0])*k;a[1]+=(wy/w-a[1])*k;const l=Math.hypot(a[0],a[1])||1;a[0]/=l;a[1]/=l}
    }
    const steps=map.step(dt,2,pour);
    if(steps)ignite();
    const running=eruptions.length,t=eruptions[0],f=fountain();
    uniform.fountain+=(f-uniform.fountain)*(1-Math.exp(-dt/1.5));
    afterglow=running?1:Math.max(0,afterglow-dt/90);
    // (After it the crater's walls keep a dull red light for some minutes.)
    uniform.erupting=running?Math.max(smooth(0,C.rumble,t),uniform.fountain):Math.max(afterglow*.4,.12*(quietState()?.glow??0));
    uniform.vent[2]=floor+map.height(S.x,S.y);
    // The mountain shakes only as it opens; a lasting tremor of the camera tires the eye.
    const latest=eruptions.at(-1);
    shake=running&&latest<C.rumble+3?(.55*smooth(0,1.5,latest)+.1)*(1-smooth(C.rumble,C.rumble+3,latest)):0;
    buildingClock+=dt;
    if(buildingClock>.5){buildingClock=0;checkBuildings(game.seconds??0)}
    fumeClock+=dt;
    if(fumeClock>.5){fumeClock=0;findFumes(game.eye)}
    steamClock+=dt;
    if(steamClock>=.2){findSteam(steamClock);steamClock=0}
    if(running||splits.length||pool.alive||fumes.length||steam.length||quietState()){pool.step(dt,poolState(game));blasts.length=0;bombFires()}
  }
  // Fumes rise over molten lava near the eye: a few places, chosen anew twice a second.
  function findFumes(eye=[S.x,S.y,0]){
    fumes.length=0;
    const live=map.flowing;
    // Only over open melt (a surface still glowing hot): crusted lava hardly steams.
    for(let k=0;k<Math.min(64,live)&&fumes.length<24;k++){
      const c=map.liveCell(Math.floor(Math.random()*live)),[x,y]=map.centre(c);
      if(map.glow[c]<.45||Math.hypot(x-eye[0],y-eye[1])>450)continue;
      fumes.push([x,y,map.land(c)+map.thickness(c),Math.min(1,map.glow[c]*1.4)]);
    }
  }
  const curtains=[];
  function fissureState(){
    curtains.length=0;
    for(const {t,front,mouths,curtain} of splits){
      if(t<=F.opens)continue;
      curtain.strength=fissureRate(t)/F.peak;
      curtain.jets=t<F.opens+18;
      curtain.mouths.length=0;
      for(const m of mouths){
        if(curtain.mouths.length*7.5>front)break;
        m[2]=ground(m[0],m[1])+map.height(m[0],m[1]);
        curtain.mouths.push(m);
      }
      curtains.push(curtain);
    }
    return curtains;
  }
  // What the pool is told: the fountain, the column, the wind, the fumes, the fissure.
  function poolState(game){
    const running=eruptions.length,t=eruptions[0];
    const plume=running?smooth(C.rumble,C.rumble+20,t)*(.4+.6*Math.min(1,uniform.fountain)):0;
    // The column climbs higher the stronger the eruption: two to three and a half kilometres.
    return {vent:uniform.vent,radius:S.rim,cone,fountain:running&&t>=C.rumble?uniform.fountain:0,plume,top:2000+1500*Math.min(1,uniform.fountain),
      wind:game.wind??[2,1],wet:game.rain??fire?.air?.rain??0,fumes,steam,steamPower,blasts,night:!!game.night,fissures:fissureState(),
      quiet:quietState()};
  }
  // After the eruption: how strongly the vent still degasses (0..1, gone after ten minutes),
  // how its crater glows at night (fading over some four minutes), and the seconds since it ended.
  function quietState(since=after){
    if(eruptions.length||since<0||since>=quietTime)return null;
    quiet.gas=(1-since/quietTime)**1.5;quiet.glow=Math.exp(-since/240);quiet.after=since;
    return quiet;
  }
  // Lets the pool run `seconds` as things stand, without moving the lava (bench pictures).
  function settle(seconds,game){
    const running=eruptions.length,t=eruptions[0];
    uniform.fountain=fountain();
    uniform.erupting=running?Math.max(smooth(0,C.rumble,t),uniform.fountain):.12*(quietState()?.glow??0);
    uniform.vent[2]=floor+map.height(S.x,S.y);
    // (A still picture shows no steam blast: one found now would go off at every step.)
    findFumes(game.eye);findSteam(0);blasts.length=0;pool.clear();
    if(!running&&!splits.length&&after>=0&&after<quietTime+300){
      // After the eruption: the column as it stood at its end, then the seconds since, so that
      // the last pulses of ash rise, the column lifts off and drifts away and the vent degasses.
      const late=poolState(game),dt=1/15;
      pool.settle(150,{...late,fountain:0,plume:1,top:2500,quiet:null});
      for(let s=0;s<after;s+=dt)pool.step(dt,{...late,quiet:quietState(s)});
    }else if(running||splits.length||fumes.length||steam.length){
      // (Where lava boils water, one littoral blast some seconds before the picture.)
      const state=poolState(game),boiling=steam.find(s=>s[3]>.2);
      pool.settle(Math.max(0,seconds-4),state);
      if(boiling){blasts.push(boiling.slice(0,3));pool.step(1/15,state);blasts.length=0}
      pool.settle(Math.min(4,seconds),state);
    }
    pool.takeLandings();
  }
  // How the camera shakes at (x,y): [dx,dy,dz].
  function shakeAt(x,y,now){
    if(shake<.01)return [0,0,0];
    const k=shake*Math.exp(-Math.max(0,Math.hypot(x-S.x,y-S.y)-300)/800);
    return [k*Math.sin(now*37),k*Math.sin(now*29+1),k*.6*Math.sin(now*43+2)];
  }
  // What the status line says: null, or e.g. "Volcán Tizón erupting · lava 420 m".
  function status(){
    const length=longest>=1000?(longest/1000).toFixed(1)+' km':Math.round(longest/10)*10+' m';
    const coneName=S.name+(eruptions.length>1?' ×'+eruptions.length:'');
    if(splits.length){
      const active=splits.length>1?splits.length+' fissures · ':'';
      const opened=Math.round(Math.min(segment.length,splits.at(-1).front));
      return (eruptions.length?coneName+' · ':'')+active+'Fissure '+(segment.line+1)+' · '+opened+' m · '+location();
    }
    if(eruptions.length)return eruptions[0]<C.rumble?coneName+' rumbling':coneName+' erupting · lava '+length;
    if(map.flowing)return 'Lava flowing · '+length;
    return null;
  }
  // Runs the eruption and the flows on by `seconds` at once (tests, bench).
  function advance(seconds,now=0){
    syncBuildings();regroundCraters();
    map.advance(seconds,pour);
    ignite();checkBuildings(now-1e9);
  }
  // ---- The healing wave ----
  function beginHeal(w){
    splits.length=eruptions.length=0;activeRuns=[];uniform.fountain=0;afterglow=0;shake=0;after=-1;
    map.beginHeal(w);steam.length=blasts.length=0;steamClock=blastClock=steamPower=0;
  }
  function endHeal(){
    if(!map.healing)return;
    map.endHeal();clearFaults();longest=0;uniform.ash[2]=0;
    // The buildings stand again (the impact map raises them) and hold the lava back.
    for(const b of buildings){b.down=false;map.setWall(b.box[0],b.box[1],b.box[2],b.box[3],b.wall)}
  }
  // ---- The store ----
  // The changed blocks of the lava map, and the eruption's state ({key:'state',...}).
  // The state is kept only while there is lava or an eruption: a healed world stores nothing.
  let stored='';
  function takeChanges(){
    const out=map.takeChanges();
    if(map.healing)return out;
    const live=eruptions.length||splits.length,kept=live||cuts.size||map.covered;
    const key=!kept?'':live?[map.clock,count,splits.length].join(':'):
      [cuts.size,count,map.flowing>0?Math.floor(map.clock/60):-1,uniform.ash[2].toFixed(3)].join(':');
    if(key!==stored){
      stored=key;
      if(!kept)out.push({key:'state',gone:true});
      else{
        const runs=[...cuts.keys()];
        out.push({key:'state',clock:map.clock,count,ash:[...uniform.ash],eruptions:[...eruptions],
          cuts:[...cuts],current:runs.indexOf(segment),splits:splits.map(s=>[runs.indexOf(s.run),s.t])});
      }
    }
    return out;
  }
  function restore(r){
    if(r.key!=='state'){map.restore(r);return}
    map.clock=r.clock;count=r.count;uniform.ash=[...r.ash];
    eruptions.length=0;eruptions.push(...r.eruptions);
    clearFaults();
    for(const [run,front] of r.cuts){
      cuts.set(run,front);
      if(front>0)faults.paint(run,front,false);
    }
    const runs=[...cuts.keys()];
    segment=runs[r.current]??null;
    for(const [index,t] of r.splits)open(runs[index],t);
    activeRuns=splits.map(s=>s.run);
  }
  // After everything was restored: buildings the lava has reached are down, without falling.
  function resume(){
    syncBuildings();map.takeFresh();
    for(const b of buildings)if(!b.down&&pressed(b))fall(b,-1e9);
    map.takeChanges();
  }
  function clear(){
    stored='';clearFaults();eruptions.length=0;uniform.fountain=0;afterglow=0;shake=0;longest=0;uniform.ash[2]=0;after=-1;
    map.clear();pool.clear();steam.length=blasts.length=0;steamClock=blastClock=steamPower=0;
    for(const b of buildings){b.down=false;map.setWall(b.box[0],b.box[1],b.box[2],b.box[3],b.wall)}
  }
  function displacement(x,y){
    if(!cuts.size)return 0;
    const drop=faults.drop(x,y);
    return map.wave&&drop?drop*healKeep(map.wave.age(x,y),healTimes.ground):drop;
  }
  return {map,pool,uniform,radius:S.rim,faults,location,get segment(){return segment},get opened(){return cuts.get(segment)||Number(cuts.size>1)},coversBuilding,restoreWall,start,startFissure,displacement,frame,
    get activeRuns(){return activeRuns},get activeEruptions(){return eruptions.length},get activeFissures(){return splits.length},
    get front(){return splits.at(-1)?.front??cuts.get(segment)??0},get split(){return splits.at(-1)?.t??-1},
    get splitHeat(){let heat=0;for(const s of splits)heat=Math.max(heat,fissureRate(s.t)/F.peak);return heat},settle,shakeAt,status,advance,beginHeal,endHeal,takeChanges,restore,resume,clear,
    // What the physics and the traffic ask: lava height [m], molten lava at a place, its state.
    height:(x,y)=>map.height(x,y)-displacement(x,y),molten:(x,y)=>map.molten(x,y),stateAt:(x,y,out)=>map.stateAt(x,y,out),
    get erupting(){return eruptions.length>0},get time(){return eruptions.at(-1)??-1},get count(){return count},get longest(){return longest},
    get buildings(){syncBuildings();return buildings},
    // How far the furthest corner of the map lies from (x,y) (for the healing wave's reach).
    reach:(x,y)=>Math.hypot(Math.max(Math.abs(x-map.x0),Math.abs(map.x0+map.n*map.cell-x)),Math.max(Math.abs(y-map.y0),Math.abs(map.y0+map.rows*map.cell-y)))};
}
