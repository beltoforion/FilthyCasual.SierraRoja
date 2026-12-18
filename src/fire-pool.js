// The fire's loose splats: flames, sparks, smoke near the fire and the far smoke
// columns. A fixed pool, built once: every slot is one Gaussian splat that lives its
// life (a lick of flame rises, narrows and reddens, a puff of smoke grows and thins)
// and is then born again at a place that burns now. No splat is ever added; when
// nothing burns, none is drawn.
//
// Where they are born is read from the fire map (fire.js): the cells of its coarse
// glow map that burn near the camera are listed four times a second; a new flame
// picks one of them (the nearer and the fiercer, the more often), then a place in
// it that the front has reached. So the flames stand on the same front line that
// the burning plants draw in the shader, and on the ground: the flames of a tree
// are the tree's own splats (fire-shader.js), the pool adds the fire at its foot.
//
// A flame is built of a bed (broad, low, white-yellow), a body and tips that tear
// off; each of the pool's flame splats is one of the three. Smoke is built of
// billows: a dark body with a lighter lobe on the side of the sun and a darker one
// away from it, which drift apart as the billow grows, so a column has a lit and a
// shaded side.
//
// The far columns are puffs of their own that rise from the blocks of the map
// which give off most smoke, anywhere in the world, are laid over by the wind as
// they climb, and spread and pale at their ceiling. Within 400 m they are drawn in
// the world like any smoke; further off, where the world is no longer drawn, they
// are handed to the renderer as sky splats (their place relative to the eye),
// cross-faded in between, so a column is seen from kilometres away. A puff fades in
// when it is born and out when it dies, so a column never jumps when its fire moves on.
import {M} from './materials.js';
import {makeAirSort} from './atmosphere.js';
import {fireCell,fireBlock,glowCells,fuels,fuelIndex} from './fire.js';

// Slots by kind, and the pool's size in splats (a far puff in the cross-fade is drawn twice).
export const poolSlots={flame:1792,spark:448,smoke:1792,plume:1024,glow:12};
export const firePoolLimit=6144;
// The far puffs are kept in three groups: bodies, lobes on the side of the sun, lobes in the shade.
const FLAME=0,SPARK=1,SMOKE=2,PLUME=3,LIGHT=4,DARK=5,GLOW=6;
const plumeParts=[.5,.35,.15];
// Metres from the eye within which flames, sparks and near smoke are born, where the
// far puffs start to change from world splats into sky splats, and where that ends.
const nearReach=420,handStart=400,handEnd=530;
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
// The unrest of the fire at a place (fireSurge in fire-shader.js), 0..1.
export function fireSurge(x,y,t){
  const a=.5+.5*Math.sin(x*.83+1.7*Math.sin(y*.61+t*.31))*Math.sin(y*.97+1.3*Math.sin(x*.53-t*.23));
  const b=.5+.5*Math.sin(x*.21+1.9*Math.sin(y*.17-t*.11))*Math.sin(y*.26+1.4*Math.sin(x*.15+t*.13));
  return .55*a+.45*b;
}
// The colour of a flame from its bed (0) to the dark red of a tip (1) (fireColour in fire-shader.js).
const bedColour=[1.8,1.08,.32],bodyColour=[1.45,.62,.11],orange=[1.15,.36,.05],tipColour=[.45,.08,.02];
function flameColour(t,out){
  const a=smooth(0,.28,t),b=smooth(.25,.62,t),c=smooth(.62,1,t);
  for(let k=0;k<3;k++){
    let v=bedColour[k]+(bodyColour[k]-bedColour[k])*a;
    v+=(orange[k]-v)*b;
    out[k]=v+(tipColour[k]-v)*c;
  }
  return out;
}
// The unit vector towards the sun from the renderer's settings (azimuth and elevation in degrees).
export function sunVector(settings,out=[0,0,1]){
  const az=settings.sunAzimuth*Math.PI/180,alt=settings.sunElevation*Math.PI/180;
  out[0]=Math.sin(az)*Math.cos(alt);out[1]=Math.cos(az)*Math.cos(alt);out[2]=Math.sin(alt);
  return out;
}

export function makeFirePool(fire,{surface=()=>0,seed=5}={}){
  const bodies=Math.round(poolSlots.plume*plumeParts[0]),lights=Math.round(poolSlots.plume*plumeParts[1]);
  const counts=[poolSlots.flame,poolSlots.spark,poolSlots.smoke,bodies,lights,poolSlots.plume-bodies-lights,poolSlots.glow];
  const first=[0];for(const c of counts)first.push(first.at(-1)+c);
  const n=first.at(-1);
  const pos=new Float32Array(3*n),vel=new Float32Array(3*n),tint=new Float32Array(3*n);
  // A lobe of a billow drifts away from its body at this speed, whatever the wind does.
  const drift=new Float32Array(3*n);
  const age=new Float32Array(n),life=new Float32Array(n),size=new Float32Array(2*n),alpha=new Float32Array(n);
  // Per slot: a random phase, the height its smoke levels off at, and the light of the fire under it.
  const phase=new Float32Array(n),ceiling=new Float32Array(n),under=new Float32Array(n);
  // Per slot of a far column: the height of the ground it rose from.
  const foot=new Float32Array(n);
  const records=new Float32Array(firePoolLimit*16);
  let state=seed>>>0||1;
  const rand=(a=0,b=1)=>{state^=state<<13;state^=state>>>17;state^=state<<5;return a+(b-a)*((state>>>0)/4294967296)};
  // The glow cells burning near the eye, with running sums of their weights for picking;
  // and those that burnt not long ago (thin smoke from what still smoulders).
  const hot=new Int32Array(2048),hotSum=new Float32Array(2048),heatSum=new Float32Array(2048),warm=new Int32Array(1024);
  const none=[],colour=[0,0,0],sunward=[0,0,1];
  let hotCount=0,warmCount=0,listAge=1,sources=none,sourceAge=9,sourceSum=0;
  const due=new Float32Array(7),cursor=new Int32Array(7);
  let wisps=0,billows=0;
  const span=fireCell*glowCells,probe={flame:0,fuel:0,sev:0,since:0,burn:0};
  let wind=[0,0],rain=0,night=false,eye=[0,0,0];
  function listHot(){
    hotCount=warmCount=0;
    let sum=0,all=0;
    const {gx,gy,x0,y0,heat,last,clock}=fire;
    const i0=Math.max(0,Math.floor((eye[0]-nearReach-x0)/span)),i1=Math.min(gx-1,Math.floor((eye[0]+nearReach-x0)/span));
    const j0=Math.max(0,Math.floor((eye[1]-nearReach-y0)/span)),j1=Math.min(gy-1,Math.floor((eye[1]+nearReach-y0)/span));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const g=j*gx+i,d=Math.hypot(x0+(i+.5)*span-eye[0],y0+(j+.5)*span-eye[1]);
      if(d>nearReach)continue;
      if(heat[g]>0&&hotCount<hot.length){
        // Near fire gets more of the pool than far fire, but far fire is not left bare.
        sum+=Math.min(heat[g],160)*(1/(1+d*d/3600)+.04);
        // Smoke rises wherever it burns, however far from the eye.
        all+=Math.min(heat[g],160);
        hot[hotCount]=g;heatSum[hotCount]=all;hotSum[hotCount++]=sum;
      }else if(clock-last[g]<420&&d<200&&warmCount<warm.length)warm[warmCount++]=g;
    }
    return sum;
  }
  // A burning place in a listed glow cell (probe is filled), or false.
  function pickHot(sums=hotSum,front=false){
    if(!hotCount)return false;
    const r=rand(0,sums[hotCount-1]);
    let a=0,b=hotCount-1;
    while(a<b){const m=(a+b)>>1;if(sums[m]<r)a=m+1;else b=m}
    return pickIn(hot[a],6,true,front);
  }
  function pickIn(g,tries,flaming,front=false){
    const i=g%fire.gx,j=(g-i)/fire.gx;
    for(let k=0;k<tries;k++){
      const x=fire.x0+(i+rand())*span,y=fire.y0+(j+rand())*span;
      // The cell a place belongs to is read a little beside it, as the plants read it
      // (fire-shader.js): the fire's outline is ragged, not the outline of cells.
      fire.probe(x+.8*Math.sin(y*1.7+1.3*Math.sin(x*.9)),y+.8*Math.sin(x*1.9+1.7*Math.sin(y*1.1)),probe);
      if(!(flaming?probe.flame>.15:probe.since>probe.burn&&probe.since<probe.burn+420))continue;
      // Most flames stand where the fire has just arrived; behind the front something only flares up now and then.
      if(front&&probe.burn>20&&rand()>(1-.92*Math.min(1,probe.since/probe.burn))**3)continue;
      probe.x=x;probe.y=y;return true;
    }
    return false;
  }
  function spawn(kind,x,y,z,vx,vy,vz,r,g,b,seconds,from,to,opacity){
    // The next slot of its kind whose splat has lived out; if all are alive, none is born.
    const lo=first[kind],count=counts[kind];
    for(let k=0;k<count;k++){
      const i=lo+(cursor[kind]+k)%count;
      if(age[i]<life[i])continue;
      cursor[kind]=(i-lo+1)%count;
      pos[3*i]=x;pos[3*i+1]=y;pos[3*i+2]=z;vel[3*i]=vx;vel[3*i+1]=vy;vel[3*i+2]=vz;
      drift[3*i]=drift[3*i+1]=drift[3*i+2]=0;
      tint[3*i]=r;tint[3*i+1]=g;tint[3*i+2]=b;
      age[i]=0;life[i]=seconds;size[2*i]=from;size[2*i+1]=to;alpha[i]=opacity;phase[i]=rand(0,6.2832);under[i]=0;
      return i;
    }
    return -1;
  }
  const isForest=f=>f===fuelIndex.broadleaf||f===fuelIndex.conifer;
  // One splat of a flame at the place in probe: part of its bed, its body or a tip.
  // From afar the flames are a little broader, so that a distant front still shows.
  function flameAt(){
    const k=fuels[probe.fuel]??fuels[fuelIndex.grass],forest=isForest(probe.fuel);
    // A fire that has only just started is small (as in fire-shader.js).
    const z=surface(probe.x,probe.y),surge=fireSurge(probe.x,probe.y,fire.clock%4096)*(.3+.7*smooth(0,.22,fire.glowAt(probe.x,probe.y,0)));
    // In a wood the pool is the fire on the ground; the trees burn with their own splats.
    const tall=Math.min(4.5,(forest?1.3:k.flame)*(.45+.55*probe.flame)*(.25+2.2*surge*surge));
    const far=Math.min(2.5,Math.max(1,Math.hypot(probe.x-eye[0],probe.y-eye[1],z-eye[2])/70));
    const part=rand(),seconds=rand(.55,1.)*(.8+.15*tall);
    const bed=part<.3,tip=part>=.7;
    const w=Math.min(.4,tall*(bed?rand(.13,.2):tip?rand(.04,.07):rand(.07,.12)))*far;
    const from=bed?0:tip?rand(.25,.5):rand(0,.25),climb=bed?rand(.15,.3):tip?rand(.6,.9):rand(.4,.7);
    const lean=.35*tall*(.5+part);
    spawn(FLAME,probe.x+rand(-.35,.35),probe.y+rand(-.35,.35),z+.1+tall*from,
      wind[0]*.3*(.5+part)+rand(-lean,lean),wind[1]*.3*(.5+part)+rand(-lean,lean),tall*climb/seconds,
      (bed?.0:tip?.5:.25)+rand(-.06,.1),tall,part,seconds,w,w,bed?.42:tip?.22:.34);
    // Sparks fly from a fierce fire, more of them from burning crowns.
    const crown=probe.sev===3;
    due[SPARK]+=(crown?.5:.12)*Math.min(1,tall/3+(crown?.5:0));
    if(due[SPARK]>=1){
      due[SPARK]-=1;
      const up=crown?rand(2,9):rand(.3,1+tall);
      spawn(SPARK,probe.x+rand(-.6,.6),probe.y+rand(-.6,.6),z+up,wind[0]*rand(.5,1.1)+rand(-1.2,1.2),wind[1]*rand(.5,1.1)+rand(-1.2,1.2),
        rand(2.5,6.5)+(crown?3:0),1.7,.85,.22,rand(1.4,3.6),rand(.009,.018),.006,.95);
    }
  }
  // A lobe of the billow in slot i: smaller, on the side of the sun (lighter) or away
  // from it (darker), drifting away from the body as both grow.
  function lobe(kind,i,side,shade){
    const from=size[2*i],to=size[2*i+1],seconds=life[i],k=side*.9;
    const ox=sunward[0]*k+rand(-.35,.35),oy=sunward[1]*k+rand(-.35,.35),oz=Math.abs(sunward[2])*k*.5+(side>0?rand(.3,.7):rand(-.5,.1));
    const j=spawn(kind,pos[3*i]+ox*from,pos[3*i+1]+oy*from,pos[3*i+2]+oz*from,vel[3*i],vel[3*i+1],vel[3*i+2],
      shade*(side>0?1.08:.96),shade,shade*(side>0?.90:1.04),seconds*rand(.85,1),from*rand(.55,.75),to*rand(.55,.75),alpha[i]);
    if(j<0)return;
    const pace=(to-from)/seconds;
    drift[3*j]=ox*pace;drift[3*j+1]=oy*pace;drift[3*j+2]=oz*pace;
    ceiling[j]=ceiling[i];under[j]=side>0?0:under[i];foot[j]=foot[i];
  }
  // Smoke over the place in probe: dark over a wood, brown-grey over brush, pale grey over
  // grass; white steam and pale smoke where rain falls on the fire. Small puffs right over
  // the flames near the eye (billow false), and billows that rise high over all the fire
  // within reach. Far from the eye a puff starts larger, so that the smoke of a distant
  // front is one mass.
  function smokeAt(billow){
    const k=fuels[probe.fuel]??fuels[fuelIndex.grass],crown=probe.sev===3,forest=isForest(probe.fuel);
    const tall=Math.min(8,k.flame*(crown?2.4:1)),z=surface(probe.x,probe.y);
    const far=Math.min(4,Math.max(1,Math.hypot(probe.x-eye[0],probe.y-eye[1],z-eye[2])/60));
    const steam=rain>.3,heavy=forest||probe.fuel===fuelIndex.brush;
    // Smoke of vegetation is grey-tan by day (black is for fuel, rubber and buildings); at
    // night it keeps its dark tones.
    const body=steam?rand(.62,.80):probe.fuel===fuelIndex.wet?rand(.46,.62)
      :night?(forest?rand(.12,.20):probe.fuel===fuelIndex.brush?rand(.16,.26):rand(.30,.44))
      :forest?rand(.34,.46):probe.fuel===fuelIndex.brush?rand(.40,.52):rand(.50,.62);
    const warmTint=night||steam?[1.05,.94]:[1.07,.88];
    const dense=heavy?rand(.24,.30):rand(.15,.22);
    const i=billow
      ?spawn(SMOKE,probe.x+rand(-3,3),probe.y+rand(-3,3),z+(forest?rand(2,crown?12:5):1)+tall*rand(.5,1.1),wind[0]*.5+rand(-.8,.8),wind[1]*.5+rand(-.8,.8),
        rand(2.4,4.2)+.25*tall,body*warmTint[0],body,body*warmTint[1],steam?rand(10,16):rand(22,36),rand(2.6,4.4)*Math.sqrt(far)*(1+.05*tall),rand(11,19)*(heavy?1.25:1),dense)
      :spawn(SMOKE,probe.x+rand(-1.2,1.2),probe.y+rand(-1.2,1.2),z+(forest?rand(1,crown?10:4):.4)+tall*rand(.4,1),wind[0]*.6+rand(-.7,.7),wind[1]*.6+rand(-.7,.7),
        (steam?rand(2.2,3.6):rand(1.4,3.))+.25*tall,body*warmTint[0],body,body*warmTint[1],steam?rand(6,11):rand(9,16),rand(.7,1.4)*far*(1+.08*tall),rand(3.5,7)*Math.sqrt(far)*(1+.06*tall),dense);
    if(i<0)return;
    // Hot smoke is buoyant: the billows of a heavy fire climb out of sight (they would level off
    // only far above 800 m, and they are gone long before); the small puffs over the flames stay
    // within 50 m. Nothing lies as a low ceiling over the country round the fire.
    ceiling[i]=z+(billow?(heavy?rand(900,1400):rand(400,700)):rand(30,50));under[i]=Math.min(.9,.3+.08*tall);foot[i]=z;
    // By day the pale smoke takes only a soft light and dark side (strong ones show as rows of
    // scales), and none far from the eye, where they would only add that pattern.
    const sided=night||Math.hypot(probe.x-eye[0],probe.y-eye[1])<250;
    if(sided&&rand()<(billow?.7:.5))lobe(SMOKE,i,1,night?Math.min(.82,body*rand(1.7,2.4)+.08):Math.min(.62,body*rand(1.1,1.3)+.06));
    if(sided&&rand()<(billow?.3:.15))lobe(SMOKE,i,-1,body*(night?rand(.55,.75):rand(.82,.92)));
  }
  // dt seconds on. at: the eye; air: {wind:[x,y] m/s at the eye, rain 0..1, night, sun: unit vector towards the sun}.
  function step(dt,at,air={}){
    eye=at;wind=air.wind??wind;rain=air.rain??0;night=!!air.night;
    if(air.sun){sunward[0]=air.sun[0];sunward[1]=air.sun[1];sunward[2]=air.sun[2]}
    if(!(dt>0))return;
    listAge+=dt;sourceAge+=dt;
    let weight=hotCount?hotSum[hotCount-1]:0;
    if(listAge>=.25){listAge=0;weight=listHot()}
    if(sourceAge>=1){
      sourceAge=0;sources=fire.burning?fire.plumes(12):none;
      sourceSum=0;
      for(let k=0;k<sources.length;k++)sourceSum+=Math.sqrt(sources[k].smoke);
    }
    // Flames: as many as the fire near the eye calls for, up to the whole pool every .8 s.
    if(hotCount){
      due[FLAME]+=dt*Math.min(counts[FLAME]/.8,weight*8);
      let tries=Math.min(110,Math.floor(due[FLAME]));
      due[FLAME]-=tries;
      for(;tries>0;tries--)if(pickHot(hotSum,true))flameAt();
      // Smoke: by all the fire within reach, not by how near it is; the smallest fire smokes.
      due[SMOKE]+=dt*Math.min(32,3+weight*.6);
      let puffs=Math.min(6,Math.floor(due[SMOKE]));
      due[SMOKE]-=puffs;
      for(;puffs>0;puffs--)if(pickHot(hotSum))smokeAt(false);
      billows+=dt*Math.min(20,1+heatSum[hotCount-1]*.05);
      puffs=Math.min(12,Math.floor(billows));
      billows-=puffs;
      for(;puffs>0;puffs--)if(pickHot(heatSum))smokeAt(true);
    }else due[FLAME]=due[SMOKE]=billows=0;
    // Thin smoke from what still smoulders, near the eye.
    if(warmCount){
      wisps+=dt*Math.min(18,warmCount*1.2);
      while(wisps>=1){
        wisps-=1;
        if(!pickIn(warm[Math.floor(rand(0,warmCount))],3,false))continue;
        const fading=1-(probe.since-probe.burn)/420,z=surface(probe.x,probe.y);
        const shade=rand(.55,.72);
        // (Faint and low: smouldering ground gives off wisps, not a veil.)
        const i=spawn(SMOKE,probe.x,probe.y,z+.3,wind[0]*.4+rand(-.2,.2),wind[1]*.4+rand(-.2,.2),rand(.7,1.5),shade,shade,shade,rand(9,15),rand(.25,.5),rand(2.5,5),.035+.065*fading);
        if(i>=0){ceiling[i]=z+rand(12,30);foot[i]=z}
      }
    }
    // The far columns: billows from the blocks that give off most smoke.
    if(sources.length){
      due[PLUME]+=dt*Math.min(3.3,.8+.4*sourceSum);
      while(due[PLUME]>=1){
        due[PLUME]-=1;
        let r=rand(0,sourceSum),s=sources[0];
        for(const p of sources){r-=Math.sqrt(p.smoke);if(r<=0){s=p;break}}
        // Over the fiercest of a few places in the block.
        const half=fireBlock*fireCell/2;
        let x=s.x,y=s.y,best=-1;
        for(let k=0;k<5;k++){
          const px=s.x+rand(-half,half),py=s.y+rand(-half,half),h=fire.heat[fire.glowOf(fire.at(px,py))]??0;
          if(h>best){best=h;x=px;y=py}
        }
        if(best<=0)continue;
        const z=surface(x,y),strong=Math.min(1,s.smoke/120);
        // Denser where it leaves the fire; it grows and pales as it climbs. By day warm tan-grey,
        // lighter than the ash of the volcano (basaltic ash is near black); at night dark.
        const shade=night?rand(.10,.17)+.08*(1-strong):rand(.44,.52)+.05*(1-strong);
        // (Billows of 20 to 50 m over the fire; higher up the pack draws them out along the wind.)
        const i=spawn(PLUME,x+rand(-9,9),y+rand(-9,9),z+rand(6,22),wind[0]*.4,wind[1]*.4,rand(6,9)*(.6+.4*strong),
          shade*(night?1.06:1.08),shade,shade*(night?.93:.84),rand(120,180),rand(8,14),rand(30,50)*(.7+.3*strong),rand(.2,.3));
        if(i<0)continue;
        foot[i]=z;
        // A column climbs out of sight: its top lies 1 to 2 km up by the fire's strength, and its
        // billows fade on the way, in two to three minutes, instead of spreading into a layer
        // (nothing is born once the flames are out: the column is gone some minutes later).
        ceiling[i]=z+(1000+1000*strong)*rand(.85,1.1);under[i]=.4+.3*strong;
        // (By day soft: the column's sunny side is only a little lighter.)
        if(rand()<.55)lobe(LIGHT,i,1,night?Math.min(.5,shade*rand(1.8,2.6)+.08):Math.min(.62,shade*1.2+.06));
        if(rand()<.3)lobe(DARK,i,-1,shade*(night?rand(.55,.75):rand(.82,.92)));
      }
      // The glow at the foot of a column, for the night.
      for(let k=0;k<Math.min(sources.length,counts[GLOW]);k++){
        const i=first[GLOW]+k,s=sources[k];
        if(age[i]<life[i])continue;
        const strong=Math.min(1,s.smoke/90);
        pos[3*i]=s.x;pos[3*i+1]=s.y;pos[3*i+2]=surface(s.x,s.y)+14;vel[3*i]=vel[3*i+1]=vel[3*i+2]=0;
        age[i]=0;life[i]=rand(5,8);size[2*i]=size[2*i+1]=35+30*strong;alpha[i]=.03+.06*strong;
        tint[3*i]=2.;tint[3*i+1]=.58;tint[3*i+2]=.14;
      }
    }
    for(let i=0;i<n;i++){
      if(age[i]>=life[i])continue;
      age[i]+=dt;
      const kind=i<first[1]?FLAME:i<first[2]?SPARK:i<first[3]?SMOKE:i<first[GLOW]?PLUME:GLOW;
      if(kind===GLOW)continue;
      if(kind===SPARK){
        // Sparks are light: the wind takes them, they whirl, rise and sink again.
        const k=Math.exp(-1.1*dt);
        vel[3*i]=(vel[3*i]-wind[0])*k+wind[0]+Math.sin(age[i]*5+phase[i])*3*dt;
        vel[3*i+1]=(vel[3*i+1]-wind[1])*k+wind[1]+Math.cos(age[i]*4+phase[i])*3*dt;
        vel[3*i+2]=vel[3*i+2]*k-2.2*dt;
      }else if(kind!==FLAME){
        // Smoke takes up the wind as it rises (the wind blows stronger higher up, as for the ash of
        // the volcano: 1 + z/400, at most fivefold) and slows to a stop under its ceiling.
        const high=Math.min(1,Math.max(0,(pos[3*i+2]-(ceiling[i]-(kind===PLUME?300:30)))/(kind===PLUME?300:30)));
        // A column stands over its fire first and is laid over by the wind as it climbs.
        const k=1-Math.exp(-dt/(kind===PLUME?20:2.5)),gain=Math.min(5,1+Math.max(0,pos[3*i+2])/400);
        vel[3*i]+=(wind[0]*gain-vel[3*i])*k;vel[3*i+1]+=(wind[1]*gain-vel[3*i+1])*k;
        const rise=(kind===PLUME?8:1.6)*(1-high);
        vel[3*i+2]+=(rise-vel[3*i+2])*(1-Math.exp(-dt*((kind===PLUME?.09:.05)+.6*high*high)));
        under[i]*=Math.exp(-dt/(kind===PLUME?14:5));
        pos[3*i]+=drift[3*i]*dt;pos[3*i+1]+=drift[3*i+1]*dt;pos[3*i+2]+=drift[3*i+2]*dt;
      }
      pos[3*i]+=vel[3*i]*dt;pos[3*i+1]+=vel[3*i+1]*dt;pos[3*i+2]+=vel[3*i+2]*dt;
    }
  }
  function put(o,x,y,z,a,sx,sy,sz,type,q,r,g,b,material){
    records[o]=x;records[o+1]=y;records[o+2]=z;records[o+3]=a;
    records[o+4]=sx;records[o+5]=sy;records[o+6]=sz;records[o+7]=type;
    records[o+8]=q[0];records[o+9]=q[1];records[o+10]=q[2];records[o+11]=q[3];
    records[o+12]=r;records[o+13]=g;records[o+14]=b;records[o+15]=material;
  }
  const upright=[1,0,0,0],lean=[1,0,0,0];
  // The fraction of the material marks the fire's splats for the renderer (they are veils)
  // and says how much the fire lights a puff of smoke from below: .02 not at all, more by the
  // light (fire-shader.js). Only near the flames: the light falls off with the height over the
  // burning ground (e^(-h/60 m), none above 150 m), so that smoke high up at night is a dark
  // grey-brown, never a glowing ball.
  const lift=i=>{const h=Math.max(0,pos[3*i+2]-foot[i]);return Math.exp(-h/60)*(1-smooth(100,150,h))};
  const lit=i=>M.wheelDust+.02+Math.min(.96,Math.max(.075,under[i]*(night?1:.6))*lift(i));
  // Writes the live splats as records: those of the world first, then those drawn with the
  // sky (their place relative to the eye). Returns {records,world,sky} (counts).
  const sortAir=makeAirSort(firePoolLimit),air=new Float32Array(firePoolLimit*16);
  function pack(at=eye,layered=false,forward=null){
    // Put the layer after the largest possible world block. copyWithin
    // can then compact both in one move even when the ranges overlap.
    const skyBase=16*(layered?first[2]:first[GLOW]);
    let world=0,sky=0;
    for(let i=0;i<first[3];i++){
      if(age[i]>=life[i])continue;
      const t=age[i]/life[i],o=16*world;
      if(i<first[1]){
        // A lick of flame: it leans the way it moves, narrows and reddens as it rises.
        const tall=tint[3*i+1],part=tint[3*i+2],r=size[2*i]*(1-.5*t);
        const side=Math.hypot(vel[3*i],vel[3*i+1]),a=Math.min(.6,Math.atan2(side,vel[3*i+2]+.5)),c=Math.cos(a/2),s=Math.sin(a/2)/(side||1);
        lean[0]=c;lean[1]=-vel[3*i+1]*s;lean[2]=vel[3*i]*s;lean[3]=0;
        flameColour(Math.min(1,Math.max(0,tint[3*i]+.5*t)),colour);
        const fade=Math.min(1,age[i]/.12)*(1-smooth(.8-.3*part,1,t));
        put(o,pos[3*i],pos[3*i+1],pos[3*i+2],alpha[i]*fade,r,r*.85,r*(1.25+1.25*part)*(1+.6*t)*(1+.03*tall),0,lean,
          Math.max(1.02,colour[0]),colour[1],colour[2],M.wheelDust+.5);
      }else if(i<first[2]){
        const cool=1-.75*t,flick=.75+.25*Math.sin(age[i]*23+phase[i]);
        put(o,pos[3*i],pos[3*i+1],pos[3*i+2],alpha[i]*Math.min(1,age[i]/.05)*(1-t*t*t),size[2*i],size[2*i],size[2*i]*1.6,0,upright,
          tint[3*i]*cool*flick+1.02,tint[3*i+1]*cool*cool*flick,tint[3*i+2]*cool*cool,M.wheelDust+.5);
      }else{
        const grown=1-(1-t)*(1-t),r=size[2*i]+(size[2*i+1]-size[2*i])*grown,fade=Math.min(1,age[i]/.9)*(1-t*Math.sqrt(t));
        // Smoke thins as it spreads: it grows fainter, and only a little paler (a white blanket
        // of spent smoke over the land round a fire read as a low fog bank).
        const pale=1+.25*grown;
        const x=pos[3*i],y=pos[3*i+1],z=pos[3*i+2]+.3*r;
        put(layered?skyBase+16*sky:o,layered?x-at[0]:x,layered?y-at[1]:y,layered?z-at[2]:z,
          alpha[i]*fade*(1-.45*grown),r,r,r*.8,layered?2:0,upright,
          Math.min(.7,tint[3*i]*pale),Math.min(.7,tint[3*i+1]*pale),Math.min(.7,tint[3*i+2]*pale),lit(i));
        if(layered){sky++;continue}
      }
      world++;
    }
    // A broad plume must attenuate both mesh and splats by the same
    // amount. Composite it over their shared depth like volcanic steam.
    // Without a depth-tested cloud layer only distant puffs go in the sky.
    // With the sky the puffs are painted one over the other in this order: the shaded lobes,
    // the bodies, then the lobes the sun lights; the other way round when the sun stands behind the smoke.
    let behind=false;
    for(let i=first[PLUME];i<first[LIGHT];i++)if(age[i]<life[i]){behind=(pos[3*i]-at[0])*sunward[0]+(pos[3*i+1]-at[1])*sunward[1]>.3*Math.hypot(pos[3*i]-at[0],pos[3*i+1]-at[1]);break}
    for(let step=0;step<n-first[PLUME];step++){
      // The slot of this step: the three groups in their order, then the glow.
      let i=first[PLUME]+step;
      if(i<first[GLOW]){
        const a=behind?LIGHT:DARK,c=behind?DARK:LIGHT;
        i=step<counts[a]?first[a]+step:step<counts[a]+counts[PLUME]?first[PLUME]+step-counts[a]:first[c]+step-counts[a]-counts[PLUME];
      }
      if(age[i]>=life[i])continue;
      // Never more records than the store has room for.
      if(world+sky+2>firePoolLimit)break;
      const glow=i>=first[GLOW],t=age[i]/life[i];
      const d=Math.hypot(pos[3*i]-at[0],pos[3*i+1]-at[1]);
      const far=Math.min(1,Math.max(0,(d-handStart)/(handEnd-handStart))),hand=layered&&!glow?1:far*far*(3-2*far);
      let r,a,cr,cg,cb,material=M.wheelDust+.02,long=1;
      if(glow){
        // The glow on the horizon belongs to the night.
        if(!night)continue;
        r=size[2*i];a=alpha[i]*Math.sin(Math.PI*t);cr=tint[3*i];cg=tint[3*i+1];cb=tint[3*i+2];
        if(d<handStart)continue;
      }else{
        const grown=1-(1-t)*(1-t),pale=1+(night?.25:.3)*grown;
        // Over the fire round billows; from 150 to 500 m above it the column is laid over and drawn
        // out along the wind, 3 to 5 times as long as wide (some 120 to 350 m by 40 to 70 m) and thin,
        // so that its parts merge into one bent-over band (round puffs up there read as a
        // leopard pattern and, many together, as a cloud deck). The lit and shaded lobes of a
        // billow go with its roundness.
        const high=smooth(150,500,pos[3*i+2]-foot[i]),u=phase[i]/6.2832;
        const r0=size[2*i]+(size[2*i+1]-size[2*i])*grown;
        r=r0+(40+30*u-r0)*high;
        a=alpha[i]*Math.min(1,age[i]/3)*(1-smooth(.4,1,t))*(1-.7*high)*(i<first[LIGHT]?1:1-high);
        long=1+(2+2*((u*7.3)%1))*high;
        const yaw=Math.atan2(vel[3*i+1],vel[3*i]);
        lean[0]=Math.cos(yaw/2);lean[1]=0;lean[2]=0;lean[3]=Math.sin(yaw/2);
        // (At night the billows high up stay a dark grey-brown.)
        const cap=night?.16+.1*(1-high):.72;
        cr=Math.min(cap,tint[3*i]*pale);cg=Math.min(cap,tint[3*i+1]*pale);cb=Math.min(cap,tint[3*i+2]*pale);
        material=M.wheelDust+.02+Math.min(.96,under[i]*(night?1:.5)*lift(i));
      }
      // From far off a young puff would be a dot: it is drawn no smaller than a fiftieth of its distance.
      if(!glow)r=Math.max(r,.01*d*hand);
      const q=glow?upright:lean,flat=glow?.45:.8-.2*(long-1)/4;
      if(hand<1&&!glow){put(16*world,pos[3*i],pos[3*i+1],pos[3*i+2],a*(1-hand),r*long,r,r*flat,0,q,cr,cg,cb,material);world++}
      if(hand>0){put(skyBase+16*sky,pos[3*i]-at[0],pos[3*i+1]-at[1],pos[3*i+2]-at[2],a*hand,glow?r:r*long,r,r*flat,2,q,cr,cg,cb,material);sky++}
    }
    // The sky's splats follow the world's in the store.
    if(sky&&forward){
      air.set(records.subarray(skyBase,skyBase+16*sky));
      const runs=sortAir(records,world,sky,air,0,forward);
      return {records,world,sky,runs};
    }
    if(sky)records.copyWithin(16*world,skyBase,skyBase+16*sky);
    return {records,world,sky};
  }
  // How much smoke stands between the eye and the sun (sun: unit vector towards it), 0..1:
  // inside the smoke and under a column the sun turns red and the light dull.
  function shade(at,sun){
    let sum=0;
    for(let i=first[SMOKE];i<first[GLOW];i++){
      if(age[i]>=life[i])continue;
      const dx=pos[3*i]-at[0],dy=pos[3*i+1]-at[1],dz=pos[3*i+2]-at[2],along=dx*sun[0]+dy*sun[1]+dz*sun[2];
      if(along<=0)continue;
      const t=age[i]/life[i],grown=1-(1-t)*(1-t),r=size[2*i]+(size[2*i+1]-size[2*i])*grown;
      const off=dx*dx+dy*dy+dz*dz-along*along;
      if(off>4*r*r)continue;
      sum+=alpha[i]*Math.min(1,age[i]/3)*(1-t)*Math.exp(-off/(r*r))*Math.min(1,r/10);
    }
    return 1-Math.exp(-.5*sum);
  }
  // Lets the pool run for `seconds` at a fixed step, so that a still picture shows it settled.
  function settle(seconds,at,air,dt=1/30){for(let t=0;t<seconds;t+=dt)step(dt,at,air)}
  const clear=()=>{age.fill(0);life.fill(0);due.fill(0);wisps=billows=0;hotCount=warmCount=0;sources=none;listAge=1;sourceAge=9};
  // Where the sun stands (a unit vector towards it): the lit side of the billows.
  const sun=v=>{sunward[0]=v[0];sunward[1]=v[1];sunward[2]=v[2]};
  // Lists the fire near the eye anew at the next step (a fire has just been lit).
  const look=()=>{listAge=1;sourceAge=9};
  return {step,pack,settle,clear,shade,sun,look,slots:n,get alive(){let k=0;for(let i=0;i<n;i++)if(age[i]<life[i])k++;return k}};
}
