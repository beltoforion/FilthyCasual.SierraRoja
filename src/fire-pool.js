// The fire's loose splats: flame tongues, sparks, smoke near the fire and the far
// smoke columns. A fixed pool, built once: every slot is one Gaussian splat that
// lives its life (a tongue rises and cools, a puff of smoke grows and thins) and is
// then born again at a place that burns now. No splat is ever added; when nothing
// burns, none is drawn.
//
// Where they are born is read from the fire map (fire.js): the cells of its coarse
// glow map that burn near the camera are listed four times a second; a new tongue
// picks one of them (the nearer and the fiercer, the more often), then a place in
// it that the front has reached. So the tongues stand on the same front line that
// the burning plants draw in the shader.
//
// The far columns are puffs of their own that rise from the blocks of the map
// which give off most smoke, anywhere in the world, drift with the wind and grow.
// Within 400 m they are drawn in the world like any smoke; further off, where the
// world is no longer drawn, they are handed to the renderer as sky splats (their
// place relative to the eye), cross-faded in between, so a column is seen from
// kilometres away. A puff fades in when it is born and out when it dies, so a
// column never jumps when its fire moves on.
import {M} from './materials.js';
import {fireCell,fireBlock,glowCells,fuels,fuelIndex} from './fire.js';

// Slots by kind, and the pool's size in splats (a far puff in the cross-fade is drawn twice).
export const poolSlots={flame:1536,spark:384,smoke:1280,plume:400,glow:12};
export const firePoolLimit=4096;
const FLAME=0,SPARK=1,SMOKE=2,PLUME=3,GLOW=4;
// Metres from the eye within which tongues, sparks and near smoke are born, where the
// far puffs start to change from world splats into sky splats, and where that ends.
const nearReach=420,handStart=380,handEnd=520;

export function makeFirePool(fire,{surface=()=>0,seed=5}={}){
  const counts=[poolSlots.flame,poolSlots.spark,poolSlots.smoke,poolSlots.plume,poolSlots.glow];
  const first=[0];for(const c of counts)first.push(first.at(-1)+c);
  const n=first.at(-1);
  const pos=new Float32Array(3*n),vel=new Float32Array(3*n),tint=new Float32Array(3*n);
  const age=new Float32Array(n),life=new Float32Array(n),size=new Float32Array(2*n),alpha=new Float32Array(n);
  // Per slot: a random phase, the height its smoke levels off at, and the light of the fire under it.
  const phase=new Float32Array(n),ceiling=new Float32Array(n),under=new Float32Array(n);
  const records=new Float32Array(firePoolLimit*16);
  let state=seed>>>0||1;
  const rand=(a=0,b=1)=>{state^=state<<13;state^=state>>>17;state^=state<<5;return a+(b-a)*((state>>>0)/4294967296)};
  // The glow cells burning near the eye, with running sums of their weights for picking;
  // and those that burnt not long ago (thin smoke from what still smoulders).
  const hot=new Int32Array(2048),hotSum=new Float32Array(2048),heatSum=new Float32Array(2048),warm=new Int32Array(1024);
  const none=[];
  let hotCount=0,warmCount=0,listAge=1,sources=none,sourceAge=9,sourceSum=0;
  const due=new Float32Array(5),cursor=new Int32Array(5);
  let wisps=0;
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
      fire.probe(x,y,probe);
      if(!(flaming?probe.flame>.15:probe.since>probe.burn&&probe.since<probe.burn+420))continue;
      // Most tongues stand where the fire has just arrived; behind the front something only flares up now and then.
      if(front&&probe.burn>20&&rand()>(1-.8*Math.min(1,probe.since/probe.burn))**2)continue;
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
      tint[3*i]=r;tint[3*i+1]=g;tint[3*i+2]=b;
      age[i]=0;life[i]=seconds;size[2*i]=from;size[2*i+1]=to;alpha[i]=opacity;phase[i]=rand(0,6.2832);under[i]=0;
      return i;
    }
    return -1;
  }
  const isForest=f=>f===fuelIndex.broadleaf||f===fuelIndex.conifer;
  // A tongue of flame at the place in probe; in trees also up in the crown. From afar
  // the tongues are broader, so that a distant front still shows its line of flames.
  function flameAt(){
    const k=fuels[probe.fuel]??fuels[fuelIndex.grass],crown=probe.sev===3,forest=isForest(probe.fuel);
    const tall=Math.min(6,k.flame*(crown?2.4:1)*(.45+.55*probe.flame)),z=surface(probe.x,probe.y);
    const far=Math.min(5,Math.max(1,Math.hypot(probe.x-eye[0],probe.y-eye[1],z-eye[2])/22));
    // In a wood the tongues stand all the way up the burning trees; elsewhere just above the plants.
    const up=forest?rand()*(crown?rand(3,10):rand(.5,3.5)):rand(0,.3*tall);
    const w=(.045+.03*Math.min(tall,5))*rand(.5,1.5)*far;
    spawn(FLAME,probe.x+rand(-.5,.5),probe.y+rand(-.5,.5),z+up+.15,wind[0]*.35+rand(-.4,.4),wind[1]*.35+rand(-.4,.4),(1.+.5*tall)*rand(.6,1.2)*Math.sqrt(far),
      rand(.0,.45),tall,0,rand(.4,.8)*(1+.05*tall),w,w*rand(.3,.55),rand(.10,.21));
    // Sparks fly from a fierce fire, more of them from burning crowns.
    due[SPARK]+=(crown?.5:.12)*Math.min(1,tall/3);
    if(due[SPARK]>=1){
      due[SPARK]-=1;
      spawn(SPARK,probe.x+rand(-.6,.6),probe.y+rand(-.6,.6),z+up+rand(.3,1+tall),wind[0]*rand(.5,1.1)+rand(-1.2,1.2),wind[1]*rand(.5,1.1)+rand(-1.2,1.2),
        rand(2.5,6.5)+(crown?3:0),1.7,.85,.22,rand(1.4,3.6),rand(.009,.018),.006,.95);
    }
  }
  // A puff of smoke over the place in probe: dark over a wood, brown-grey over brush, grey
  // over grass, pale and steamy in the rain. Billows: every puff has its own shade and
  // size, one in three is a small pale one on top of the others.
  function smokeAt(){
    const k=fuels[probe.fuel]??fuels[fuelIndex.grass],crown=probe.sev===3,forest=isForest(probe.fuel);
    const tall=Math.min(8,k.flame*(crown?2.4:1)),z=surface(probe.x,probe.y);
    const top=rand()<.33,body=rain>.3?rand(.60,.74):probe.fuel===fuelIndex.wet?rand(.50,.66):forest?rand(.09,.20):probe.fuel===fuelIndex.brush?rand(.12,.24):rand(.20,.33);
    const shade=Math.min(.7,body*(top?rand(1.5,2.2):rand(.7,1.25))),thick=forest?1:.9;
    const i=spawn(SMOKE,probe.x+rand(-1.5,1.5),probe.y+rand(-1.5,1.5),z+(forest?rand(1,crown?10:4):.4)+tall*rand(.4,1)+(top?1.5:0),wind[0]*.6+rand(-.7,.7),wind[1]*.6+rand(-.7,.7),
      rand(1.4,3.)+.25*tall,shade*1.06,shade,shade*.93,rand(11,21),rand(1.1,2.2)*(1+.08*tall)*(top?.7:1),rand(3,7.5)*(1+.06*tall)*(top?.6:1),Math.min(.30,rand(.2,.36)*thick));
    if(i>=0){ceiling[i]=z+(forest?rand(35,90):rand(14,46))+5*tall;under[i]=top?0:Math.min(.9,.3+.08*tall)}
  }
  // dt seconds on. at: the eye; air: {wind:[x,y] m/s at the eye, rain 0..1, night}.
  function step(dt,at,air={}){
    eye=at;wind=air.wind??wind;rain=air.rain??0;night=!!air.night;
    if(!(dt>0))return;
    listAge+=dt;sourceAge+=dt;
    let weight=hotCount?hotSum[hotCount-1]:0;
    if(listAge>=.25){listAge=0;weight=listHot()}
    if(sourceAge>=1){
      sourceAge=0;sources=fire.burning?fire.plumes(12):none;
      sourceSum=0;
      for(let k=0;k<sources.length;k++)sourceSum+=Math.sqrt(sources[k].smoke);
    }
    // Tongues: as many as the fire near the eye calls for, up to the whole pool every .7 s.
    if(hotCount){
      due[FLAME]+=dt*Math.min(counts[FLAME]/.7,weight*7);
      let tries=Math.min(96,Math.floor(due[FLAME]));
      due[FLAME]-=tries;
      for(;tries>0;tries--)if(pickHot(hotSum,true))flameAt();
      // Smoke: by all the fire within reach, not by how near it is.
      due[SMOKE]+=dt*Math.min(80,heatSum[hotCount-1]*.2);
      let puffs=Math.min(8,Math.floor(due[SMOKE]));
      due[SMOKE]-=puffs;
      for(;puffs>0;puffs--)if(pickHot(heatSum))smokeAt();
    }else due[FLAME]=due[SMOKE]=0;
    // Thin smoke from what still smoulders, near the eye.
    if(warmCount){
      wisps+=dt*Math.min(18,warmCount*1.2);
      while(wisps>=1){
        wisps-=1;
        if(!pickIn(warm[Math.floor(rand(0,warmCount))],3,false))continue;
        const fading=1-(probe.since-probe.burn)/420,z=surface(probe.x,probe.y);
        const shade=rand(.55,.72);
        const i=spawn(SMOKE,probe.x,probe.y,z+.3,wind[0]*.4+rand(-.2,.2),wind[1]*.4+rand(-.2,.2),rand(.7,1.5),shade,shade,shade,rand(9,15),rand(.25,.5),rand(2.5,5),.09+.16*fading);
        if(i>=0)ceiling[i]=z+rand(12,30);
      }
    }
    // The far columns: puffs from the blocks that give off most smoke.
    if(sources.length){
      due[PLUME]+=dt*Math.min(3.2,.3*sourceSum);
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
        const top=rand()<.35,shade=(rand(.11,.22)+.1*(1-strong))*(top?rand(1.5,2.1):rand(.75,1.2));
        const i=spawn(PLUME,x+rand(-14,14),y+rand(-14,14),z+rand(18,40)+(top?10:0),wind[0]*.5,wind[1]*.5,rand(5.5,8.5)*(.6+.4*strong),
          shade*1.05,shade,shade*.95,rand(110,170),rand(13,24)*(top?.7:1),rand(55,125)*(.7+.3*strong)*(top?.6:1),Math.min(.30,rand(.24,.36)*(.75+.25*strong)));
        if(i>=0){ceiling[i]=z+rand(330,520)*(.3+.7*strong)+50;under[i]=.55+.4*strong}
      }
      // The glow at the foot of a column, for the night.
      for(let k=0;k<Math.min(sources.length,counts[GLOW]);k++){
        const i=first[GLOW]+k,s=sources[k];
        if(age[i]<life[i])continue;
        const strong=Math.min(1,s.smoke/90);
        pos[3*i]=s.x;pos[3*i+1]=s.y;pos[3*i+2]=surface(s.x,s.y)+14;vel[3*i]=vel[3*i+1]=vel[3*i+2]=0;
        age[i]=0;life[i]=rand(5,8);size[2*i]=size[2*i+1]=60+50*strong;alpha[i]=.05+.09*strong;
        tint[3*i]=2.2;tint[3*i+1]=.78;tint[3*i+2]=.2;
      }
    }
    for(let i=0;i<n;i++){
      if(age[i]>=life[i])continue;
      age[i]+=dt;
      const kind=i<first[1]?FLAME:i<first[2]?SPARK:i<first[3]?SMOKE:i<first[4]?PLUME:GLOW;
      if(kind===GLOW)continue;
      if(kind===FLAME){
        vel[3*i+2]+=1.6*dt;
      }else if(kind===SPARK){
        // Sparks are light: the wind takes them, they whirl, rise and sink again.
        const k=Math.exp(-1.1*dt);
        vel[3*i]=(vel[3*i]-wind[0])*k+wind[0]+Math.sin(age[i]*5+phase[i])*3*dt;
        vel[3*i+1]=(vel[3*i+1]-wind[1])*k+wind[1]+Math.cos(age[i]*4+phase[i])*3*dt;
        vel[3*i+2]=vel[3*i+2]*k-2.2*dt;
      }else{
        // Smoke takes up the wind as it rises (stronger higher up) and levels off at its ceiling.
        const high=Math.min(1,Math.max(0,(pos[3*i+2]-(ceiling[i]-(kind===PLUME?260:50)))/(kind===PLUME?260:50)));
        // A column stands over its fire first and is laid over by the wind as it climbs.
        const k=1-Math.exp(-dt/(kind===PLUME?22:2.5)),gain=kind===PLUME?.85+.75*high:1+.5*high;
        vel[3*i]+=(wind[0]*gain-vel[3*i])*k;vel[3*i+1]+=(wind[1]*gain-vel[3*i+1])*k;
        const rise=(kind===PLUME?6.5:.35)*(1-high);
        vel[3*i+2]+=(rise-vel[3*i+2])*(1-Math.exp(-dt*((kind===PLUME?.09:.05)+.6*high*high)));
        under[i]*=Math.exp(-dt/(kind===PLUME?22:5));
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
  // Writes the live splats as records: those of the world first, then those drawn with the
  // sky (their place relative to the eye). Returns {records,world,sky} (counts).
  function pack(at=eye){
    let world=0;
    const w=Math.hypot(wind[0],wind[1]);
    for(let i=0;i<first[3];i++){
      if(age[i]>=life[i])continue;
      const t=age[i]/life[i],o=16*world;
      if(i<first[1]){
        // A tongue: slender, leaning with the wind; white-yellow at birth, orange, then red as it rises and thins.
        const tall=tint[3*i+1],heat=Math.min(1,tint[3*i]+1.1*t),r=size[2*i]+(size[2*i+1]-size[2*i])*t;
        const waver=1+.18*Math.sin(age[i]*17+phase[i]);
        const a=Math.min(.6,.5*w/(2+vel[3*i+2])),c=Math.cos(a/2),s=Math.sin(a/2)/(w||1);
        lean[0]=c;lean[1]=-wind[1]*s;lean[2]=wind[0]*s;lean[3]=0;
        const k=heat<.45?heat/.45:(heat-.45)/.55,low=heat<.45;
        const fade=Math.min(1,age[i]/.07)*(1-t*t);
        put(o,pos[3*i],pos[3*i+1],pos[3*i+2],alpha[i]*fade,r*waver,r*waver,r*(3.6+.35*tall)*(1-.3*t),0,lean,
          low?1.60-.26*k:1.34-.6*k,low?.96-.46*k:.50-.34*k,low?.30-.21*k:.09-.06*k,M.wheelDust);
      }else if(i<first[2]){
        const cool=1-.75*t,flick=.75+.25*Math.sin(age[i]*23+phase[i]);
        put(o,pos[3*i],pos[3*i+1],pos[3*i+2],alpha[i]*Math.min(1,age[i]/.05)*(1-t*t*t),size[2*i],size[2*i],size[2*i]*1.6,0,upright,
          tint[3*i]*cool*flick+1.02,tint[3*i+1]*cool*cool*flick,tint[3*i+2]*cool*cool,M.wheelDust);
      }else{
        const grown=1-(1-t)*(1-t),r=size[2*i]+(size[2*i+1]-size[2*i])*grown,fade=Math.min(1,age[i]/.9)*(1-t);
        // Smoke pales as it thins.
        const pale=1+.9*grown;
        put(o,pos[3*i],pos[3*i+1],pos[3*i+2]+.3*r,alpha[i]*fade,r,r,r*.8,0,upright,
          Math.min(.78,tint[3*i]*pale),Math.min(.78,tint[3*i+1]*pale),Math.min(.78,tint[3*i+2]*pale),M.wheelDust+Math.min(.98,under[i]*(night?1:.6)));
      }
      world++;
    }
    // The far puffs and the glow: in the world near the eye, with the sky further off.
    let sky=0;
    const skyAt=n=>16*(firePoolLimit-1-n);
    for(let i=first[3];i<n;i++){
      if(age[i]>=life[i])continue;
      const glow=i>=first[4],t=age[i]/life[i];
      const d=Math.hypot(pos[3*i]-at[0],pos[3*i+1]-at[1]);
      const far=Math.min(1,Math.max(0,(d-handStart)/(handEnd-handStart))),hand=far*far*(3-2*far);
      let r,a,cr,cg,cb,material=M.wheelDust;
      if(glow){
        // The glow on the horizon belongs to the night.
        if(!night)continue;
        r=size[2*i];a=alpha[i]*Math.sin(Math.PI*t);cr=tint[3*i];cg=tint[3*i+1];cb=tint[3*i+2];
        if(d<handStart)continue;
      }else{
        const grown=1-(1-t)*(1-t),pale=1+1.5*grown;
        r=size[2*i]+(size[2*i+1]-size[2*i])*grown;a=alpha[i]*Math.min(1,age[i]/4)*(1-t)**.9;
        cr=Math.min(.74,tint[3*i]*pale);cg=Math.min(.74,tint[3*i+1]*pale);cb=Math.min(.74,tint[3*i+2]*pale);
        material+=Math.min(.98,under[i]*(night?1:.5));
      }
      if(hand<1&&!glow){put(16*world,pos[3*i],pos[3*i+1],pos[3*i+2],a*(1-hand),r,r,r*.8,0,upright,cr,cg,cb,material);world++}
      if(hand>0){put(skyAt(sky),pos[3*i]-at[0],pos[3*i+1]-at[1],pos[3*i+2]-at[2],a*hand,r,r,r*(glow?.45:.8),2,upright,cr,cg,cb,material);sky++}
    }
    // The sky's splats follow the world's in the store.
    for(let k=0;k<sky;k++)records.copyWithin(16*(world+k),skyAt(k),skyAt(k)+16);
    return {records,world,sky};
  }
  // How much smoke stands between the eye and the sun (sun: unit vector towards it), 0..1:
  // inside the smoke and under a column the sun turns red and the light dull.
  function shade(at,sun){
    let sum=0;
    for(let i=first[2];i<first[4];i++){
      if(age[i]>=life[i])continue;
      const dx=pos[3*i]-at[0],dy=pos[3*i+1]-at[1],dz=pos[3*i+2]-at[2],along=dx*sun[0]+dy*sun[1]+dz*sun[2];
      if(along<=0)continue;
      const t=age[i]/life[i],grown=1-(1-t)*(1-t),r=size[2*i]+(size[2*i+1]-size[2*i])*grown;
      const off=dx*dx+dy*dy+dz*dz-along*along;
      if(off>4*r*r)continue;
      sum+=alpha[i]*Math.min(1,age[i]/3)*(1-t)*Math.exp(-off/(r*r))*Math.min(1,r/10);
    }
    return 1-Math.exp(-.7*sum);
  }
  // Lets the pool run for `seconds` at a fixed step, so that a still picture shows it settled.
  function settle(seconds,at,air,dt=1/30){for(let t=0;t<seconds;t+=dt)step(dt,at,air)}
  const clear=()=>{age.fill(0);life.fill(0);due.fill(0);wisps=0;hotCount=warmCount=0;sources=none;listAge=1;sourceAge=9};
  return {step,pack,settle,clear,shade,slots:n,get alive(){let k=0;for(let i=0;i<n;i++)if(age[i]<life[i])k++;return k}};
}
