// The eruption's loose splats: the lava fountain over the crater, bombs thrown out
// onto the flanks, the column of ash, the plume it feeds downwind, the steam where lava
// meets water, the fumes over the molten flows and the glow over the crater at night.
// A fixed pool, built once, as the fire's (fire-pool.js): every slot is one Gaussian
// splat that lives its life and is born again; nothing is ever added, and when the
// volcano rests and nothing glows, none is drawn. It is written behind the fire's pool,
// and the renderer treats both alike (their smoke and glowing pieces share the wheel
// dust's material).
//
// The model is a violent Strombolian eruption building to a paroxysm with a lava
// fountain, as on Etna in 2021 or on La Palma (Tajogaite) in the same year:
//   fountain  clots of lava thrown up from the vent at 50 to 70 m/s, 120 to 240 m high at
//             the peak (lower than Etna's, which reach 400 m and more: in the picture it
//             stood too tall over the small cone), pulsing by some 40 % every few seconds; a jet 20 to 60 m wide at
//             its base, white-yellow in the core, orange round it, the clots cooling dark
//             red as they fall back round the crater
//   bombs     clots of 0.1 to 0.6 m (a few up to 1.2 m close to the crater) thrown at a
//             slant at some 35 m/s (a few at up to 90), most landing within 300 m: an
//             orange dot in flight with a thin trail of smoke, a dark spindle or, if still
//             fluid, a flattened cow-pat where it lands, with a puff of dust; it glows in its
//             cracks, by day for some seconds, at night a minute or more. Where it falls in
//             pine litter or grass it may set it alight (eruption.js, the wildfire).
//   ash       the column: dark basaltic ash billows rising from the crater at some 50 m/s,
//             slowing as they climb (45 e^(-z/1500) + 6 m/s), ever larger (25 m + 0.12 z),
//             bent over by the wind, which blows stronger higher up, to a top of two to
//             three kilometres; near the vent nearly black, higher a lighter grey. At night
//             only its lowest few hundred metres are lit by the fountain.
//   plume     at the top the column spreads into large grey clouds of 200 to 400 m that
//             drift downwind for five to ten minutes (drawn with the sky)
//   steam     white billows where lava runs into water (eruption.js): they rise fast to
//             200 to 800 m; at night lit orange from below; steam blasts throw black glassy
//             fragments a few tens of metres up
//   fumes     thin bluish-white steam over the open melt of the flows near the eye
//   glow      at night a broad, faint orange glow over the crater
//   lightning at the height of the eruption now and then a short bolt in the lower column
//             (the ash charged by friction), a few tenths of a second
//   gas       after the eruption the vent degasses: one continuous white to bluish-grey plume,
//             25 to 40 m wide at the vent, widening to 150 to 250 m at 600 m and bent over
//             downwind, fading over ten minutes, and now and then a cauliflower puff of grey-
//             brown ash; over the fissure's curtain of fire a thin bluish-white plume of gas
// With a depth-aware atmospheric layer all billows composite over the
// resolved scene, including nearby trees. With no such layer the fallback
// keeps nearby puffs in the world and hands distant ones to the sky.
import {M} from './materials.js';

// Records: the slots and room for the bombs' trails and glowing cracks and for the splats
// drawn twice while they pass from world to sky.
export const eruptionPoolLimit=7200;
const counts=[2000,260,1400,160,120,1120,160,2,90,420],FOUNTAIN=0,BOMB=1,ASH=2,PLUME=3,FUME=4,STEAM=5,PUFF=6,GLOW=7,FALL=8,GAS=9;
const handStart=400,handEnd=530,g=9.81;
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};

// surface(x,y): the height of the ground with the lava on it.
export function makeEruptionPool({surface=()=>0,seed=7}={}){
  const first=[0];
  for(const n of counts)first.push(first.at(-1)+n);
  const n=first.at(-1);
  const pos=new Float32Array(3*n),vel=new Float32Array(3*n),age=new Float32Array(n),life=new Float32Array(n);
  const size=new Float32Array(2*n),alpha=new Float32Array(n),tint=new Float32Array(3*n),under=new Float32Array(n),landed=new Uint8Array(n);
  // (Of the steam: the rate at which it rises once it has slowed.)
  const base=new Float32Array(n);
  // Where it was born (the height the steam and the gas grow from), and of the gas which it
  // is: 0 the plume of the quiet vent, 1 a puff of ash, 2 the gas over the curtain of fire.
  const foot=new Float32Array(n),sub=new Uint8Array(n);
  const records=new Float32Array(16*eruptionPoolLimit);
  // (Five more counters after the kinds: the clots of the fissure's curtain, its jets, the
  // gas of the quiet vent, the gas over the curtain and the last pulses of ash.)
  const due=new Float32Array(counts.length+5),next=first.slice(0,-1);
  // Seconds to the next puff of ash from the quiet vent; to the next and the end of the
  // current pulse of ash as the eruption dies; the column's strength in the last step.
  let puffIn=10,pulseIn=0,pulseLeft=0,wasPlume=0;
  // Volcanic lightning: seconds to the next bolt, how long the current one still shows, and its
  // corners (six points in the column).
  let boltIn=6,boltLeft=0;
  const bolt=new Float32Array(18);
  // Where bombs came down since the last call of takeLandings(): [x,y,size,seconds in flight] each.
  const landings=[];
  let state=seed>>>0||1,alive=0,night=false,ventZ=0,clock=0,top=2500;
  const rand=(a=0,b=1)=>{state^=state<<13;state^=state>>>17;state^=state<<5;return a+(b-a)*((state>>>0)/4294967296)};
  // A normal deviate (Box-Muller).
  const normal=()=>Math.sqrt(-2*Math.log(rand(1e-9,1)))*Math.cos(6.2832*rand());
  const kindOf=i=>{let k=0;while(i>=first[k+1])k++;return k};
  // The next slot of a kind (the oldest, round the ring).
  function slot(kind){
    const i=next[kind];
    next[kind]=i+1<first[kind+1]?i+1:first[kind];
    return i;
  }
  function born(i,x,y,z,vx,vy,vz,t,s0,s1,a){
    pos[3*i]=x;pos[3*i+1]=y;pos[3*i+2]=z;vel[3*i]=vx;vel[3*i+1]=vy;vel[3*i+2]=vz;
    age[i]=0;life[i]=t;size[2*i]=s0;size[2*i+1]=s1;alpha[i]=a;under[i]=0;landed[i]=0;foot[i]=z;sub[i]=0;
  }
  // A fixed random number of slot i, 0..1 (salt: which one).
  const hashOf=(i,salt)=>{const v=Math.sin(i*12.9898+salt*78.233)*43758.5453;return v-Math.floor(v)};
  // The ground of the cone, cheaply: the crater floor inside the rim, then the straight
  // flank of the young cone (cone: {x,y,rim,rimZ,flank}). Clots of the fountain end there.
  function coneGround(x,y,cone){
    const r=Math.hypot(x-cone.x,y-cone.y);
    return r<cone.rim?ventZ:cone.rimZ-cone.flank*(r-cone.rim);
  }
  // A bomb: size lognormal about 0.25 m (the large ones only close to the crater), launch
  // speed lognormal about 35 m/s (95 % below 55, none above 90), at 43 to 77 degrees.
  function bomb(i,x,y,z){
    const s=Math.min(1.2,Math.max(.1,.25*Math.exp(.55*normal())));
    let speed=Math.min(90,35*Math.exp(.275*normal()));
    if(s>.6)speed=Math.min(speed,34);
    const a=rand(0,6.283),tilt=rand(.75,1.35);
    born(i,x,y,z,Math.cos(a)*speed*Math.cos(tilt),Math.sin(a)*speed*Math.cos(tilt),speed*Math.sin(tilt),60,s,0,1);
    tint[3*i]=0;tint[3*i+1]=0;tint[3*i+2]=1;
  }
  // A littoral blast where lava meets water: a jet of black glassy tephra 20 to 60 m high that
  // falls back within some 50 m (a narrow cone of fragments and a dark jet of steam and ash
  // drawn out upright), and a burst of steam.
  function blast(x,y,z){
    const h=rand(20,60),up=Math.sqrt(2*g*h),lean=rand(0,6.283);
    for(let k=0;k<12;k++){
      const i=slot(BOMB),a=lean+rand(-.6,.6),side=rand(.5,1)*25/(2*up/g),v=up*rand(.65,1);
      born(i,x+rand(-1.5,1.5),y+rand(-1.5,1.5),z+.5,Math.cos(a)*side,Math.sin(a)*side,v,30,rand(.08,.25),0,1);
      tint[3*i]=0;tint[3*i+1]=0;tint[3*i+2]=0;
    }
    for(let k=0;k<2;k++)jet(x,y,z,up*.75,h);
    for(let k=0;k<8;k++)steamAt(x,y,z,1,rand(21,38));
    // Dark, expanding lobes carried up through the white spray. They
    // lose buoyancy sooner than the steam and linger downwind.
    for(let k=0;k<6;k++){
      const i=slot(STEAM),grey=rand(.105,.32);
      born(i,x+normal()*3,y+normal()*3,z+2,normal()*2,normal()*2,rand(12,26),
        rand(25,46),rand(2,5),rand(11,24),rand(.18,.29));
      sub[i]=4;base[i]=rand(.2,1.3);
      tint[3*i]=grey*1.08;tint[3*i+1]=grey;tint[3*i+2]=grey*.92;
    }
  }
  // A billow of white steam over lava in water: it shoots up at 8 to 14 m/s, slows to 3 to 5 m/s
  // and drifts off downwind; it grows from some 5 m to 30 m across as it climbs, the plume widens
  // by a quarter of its height, and in the dry air it is gone within 150 to 300 m (pack). A
  // weak source (hot rock, wet ground) gives a faint wisp.
  function steamAt(x,y,z,strength,up=rand(8,14)){
    const i=slot(STEAM),s=Math.min(1,strength);
    born(i,x+rand(-3,3),y+rand(-3,3),z+rand(.3,2),rand(-.6,.6),rand(-.6,.6),up*(.5+.5*s),rand(45,70),rand(.8,1.25),0,rand(.13,.2)*(.3+.7*s));
    const white=rand(.86,.92);tint[3*i]=white;tint[3*i+1]=white;tint[3*i+2]=white*1.02;under[i]=.7*s;
    base[i]=rand(3,5)*(.6+.4*s);
  }
  // A black jet of ash and steam where the fissure opens in the wet ground: it shoots up 50 to
  // 150 m and is gone within half a minute (as the steam rises and fades). (up, high: a lower
  // jet of a littoral blast, which falls back after some seconds.)
  function jet(x,y,z,up=rand(20,34),high=0){
    const i=slot(STEAM);
    born(i,x+rand(-6,6)*(high?.3:1),y+rand(-6,6)*(high?.3:1),z+rand(0,2),rand(-1.5,1.5),rand(-1.5,1.5),up,high?rand(5,8):rand(10,18),rand(4,7)*(high?.6:1),high?high*.3:rand(14,24),rand(.22,.32));
    const c=rand()<.3?rand(.55,.7):rand(.1,.17);tint[3*i]=c*1.03;tint[3*i+1]=c;tint[3*i+2]=c*.96;base[i]=high?0:rand(1,3);
    // (Marked by a negative glow: drawn out upright, a jet, not a round puff; sub 3: it falls back.)
    under[i]=-1;if(high)sub[i]=3;
  }
  // A clot of the curtain of fire along the fissure: 15 to 40 m high, pulsing mouth by mouth;
  // it ends on the ground (landed 2 marks it: the cone's shape does not hold there).
  // The height of each mouth's jet now [m]: 15 to 40 m by the fissure's strength, each pulsing
  // on its own beat of 2 to 5 s (set by step, drawn by pack); the way along the fissure.
  const curtainH=new Float32Array(149),curtainDir=[1,0];
  let curtain=null;
  function curtainClot(i,m,k){
    // Most clots are thrown to the top of the jet, where it breaks into clots that fan out to its
    // width and fall back (a fountain has no pointed tip); the rest spray lower round it. A few
    // up to a metre; they fall back within 10 to 20 m.
    const H=curtainH[k],topped=rand()<.6,h=H*(topped?rand(.8,1.1):rand(.3,.8)),up=Math.sqrt(2*g*h),flight=2*up/g;
    const spread=topped?(1.1+.17*H)*rand(-1.2,1.2)/(.5*flight):rand(-6,6)/flight,across=rand(-1,1)*(topped?3:5)/flight,along=rand(-1,1);
    const [ux,uy]=curtainDir;
    // (The jet's height at its birth is kept as its second size: by day a clot is coloured by how
    // high it is in the jet.)
    born(i,m[0]+ux*along,m[1]+uy*along,m[2]+.5,ux*spread-uy*across,uy*spread+ux*across,up,flight+.15,topped?(night?rand(.35,.9):.3+1.2*rand()**2.5):rand(.2,.6),Math.max(4,H),rand(.55,.7));
    tint[3*i]=topped?rand(.25,.5):rand(.1,.45);landed[i]=2;
  }
  // A billow of a gas plume (kind GAS; which: 0 the quiet vent, 1 a puff of ash, 2 over the curtain).
  function gasAt(which,x,y,z,vx,vy,vz,rise,seconds,s0,s1,a,r,gg,b,light){
    const i=slot(GAS);
    born(i,x,y,z,vx,vy,vz,seconds,s0,s1,a);
    tint[3*i]=r;tint[3*i+1]=gg;tint[3*i+2]=b;base[i]=rise;under[i]=light;sub[i]=which;
    return i;
  }
  // A billow of the column, born in the jet over the vent (strength: how hard it is thrown).
  function ashBillow(x,y,z,radius,strength,wet){
    const i=slot(ASH),a=rand(0,6.283),r=rand(0,radius*.4),s=rand(.7,1.35);
    born(i,x+Math.cos(a)*r,y+Math.sin(a)*r,z+rand(5,25),rand(-2,2),rand(-2,2),rand(40,50)*(.6+.4*strength),rand(140,200),s,0,rand(.3,.36));
    const grey=rand(.8,1.2);tint[3*i]=grey;tint[3*i+1]=grey;
    // (In rain a share of white steam.)
    tint[3*i+2]=rand()<.35*wet?-1:grey;
  }
  // One step. e: {vent:[x,y,z] (the crater floor), radius (of the crater), cone (for
  // coneGround), fountain 0..1.2, plume 0..1, top [m over the vent], wind:[x,y], wet
  // (rain 0..1), fumes: [x,y,z,strength] over molten lava, steam: [x,y,z,strength] where
  // lava runs into water, blasts: [x,y,z] steam blasts this step, night, fissure:
  // {mouths:[[x,y,z]...], strength 0..1.2, jets} or null, quiet: after the eruption {gas 0..1
  // (degassing and puffs of ash), glow 0..1 (the crater's glow at night)} or null}.
  function step(dt,e){
    if(!(dt>0))return;
    night=!!e.night;ventZ=e.vent[2];clock+=dt;top=e.top??2500;
    const [vx0,vy0,vz0]=e.vent,f=e.fountain,plume=e.plume,[wx,wy]=e.wind,steam=e.steam??[],wet=e.wet??0;
    // The fountain pulses: up to 40 % stronger or weaker every few seconds.
    const pulse=1+.25*Math.sin(clock*6.2832/4.3)+.15*Math.sin(clock*6.2832/7.9+1.3);
    let steamSum=0;for(const s of steam)steamSum+=s[3];
    // New splats: as many as the strength of each part asks for.
    const rates=[f*55*pulse,f*14*pulse,plume*(night?7:6.5),plume*.25,e.fumes.length?Math.min(10,2+e.fumes.length*.5):0,
      steamSum?Math.min(36,steamSum*2,36*(e.steamPower??1)):0,0,e.night&&(f>.02||plume>.05||(e.quiet?.glow??0)>.05)?1:0,plume*.6];
    for(const b of e.blasts??[])blast(...b);
    // The curtain of fire: a jet over each mouth (pack draws it), each of its own height and
    // flickering on its own beat of 2 to 5 s, with some 70 clots a second at full strength, a thin
    // plume of bluish-white gas over it bent downwind, and its black jets as it opens.
    const fis=e.fissure;
    curtain=fis&&fis.strength>0?fis:null;
    if(curtain){
      const ms=fis.mouths,last=ms[ms.length-1],l=Math.hypot(last[0]-ms[0][0],last[1]-ms[0][1])||1;
      curtainDir[0]=(last[0]-ms[0][0])/l;curtainDir[1]=(last[1]-ms[0][1])/l;
      const strong=Math.min(1.2,fis.strength);
      for(let k=0;k<ms.length;k++){
        const beat=.5+.3*Math.sin(clock*6.2832/(2+.45*(k%7))+1.7*k)+.2*Math.sin(clock*6.2832/(3.1+.6*((k*3)%5))+.9*k);
        curtainH[k]=(15+25*beat)*(.75+.25*hashOf(k,3))*(.45+.55*Math.min(1,strong));
      }
      // (By day more of them: there the top of a jet is its clots, not a glow.)
      due[counts.length]+=dt*(night?70:130)*fis.strength;
      while(due[counts.length]>=1){due[counts.length]-=1;const k=Math.floor(rand(0,ms.length));curtainClot(slot(FOUNTAIN),ms[k],k)}
      // (By day grey-white and dense enough to show against the sky: .3 for each billow, more
      // where they overlap.)
      due[counts.length+3]+=dt*(night?2.5:3)*Math.min(1,fis.strength);
      while(due[counts.length+3]>=1){
        due[counts.length+3]-=1;
        const k=Math.floor(rand(0,ms.length)),m=ms[k],c=night?rand(.8,.88):rand(.78,.88);
        gasAt(2,m[0]+rand(-3,3),m[1]+rand(-3,3),m[2]+curtainH[k]*rand(.6,.9),rand(-1,1),rand(-1,1),rand(5,8),rand(2.5,3.5),rand(25,40),rand(5,8),rand(18,30),night?rand(.13,.2):rand(.3,.4),c*(night?.97:1),c,c*(night?1.07:1.02),.3);
      }
    }
    if(fis&&fis.jets){
      due[counts.length+1]+=dt*20;
      while(due[counts.length+1]>=1){due[counts.length+1]-=1;const m=fis.mouths[Math.floor(rand(0,fis.mouths.length))];jet(m[0],m[1],m[2])}
    }
    // In the dense lower column at the height of the eruption a bolt of lightning every 4 to 15 s.
    boltLeft-=dt;
    if(f>.75&&plume>.6){
      boltIn-=dt;
      if(boltIn<=0){
        boltIn=rand(4,15);boltLeft=rand(.15,.35);
        let x=vx0+rand(-60,60),y=vy0+rand(-60,60),z=vz0+rand(250,600);
        for(let k=0;k<6;k++){bolt[3*k]=x;bolt[3*k+1]=y;bolt[3*k+2]=z;x+=rand(-25,25)+wx*3;y+=rand(-25,25)+wy*3;z-=rand(20,45)}
      }
    }
    // The eruption does not stop like a switch: as it ends, the column standing over the vent
    // lifts off and drifts away (its billows live on for some minutes), and for a minute and a
    // half or two the vent sends up weakening pulses of ash.
    const after=e.quiet?.after??-1;
    // (A lifted billow is marked sub 1 and remembers when the column lifted off, in foot: it
    // spreads and thins as the detached column drifts away.)
    if(wasPlume>.05&&plume<=.01)for(let i=first[ASH];i<first[ASH+1];i++)if(age[i]<life[i]){life[i]=Math.max(life[i],age[i]+rand(170,280));sub[i]=1;foot[i]=clock}
    wasPlume=plume;
    if(after>=0&&after<110){
      // A weakening column that surges every 6 to 15 s (its billows thrown ever slower).
      const wane=(1-after/110)**1.3;
      pulseIn-=dt;
      if(pulseIn<=0){pulseLeft=rand(3,7);pulseIn=pulseLeft+rand(3,8)}
      pulseLeft-=dt;
      due[counts.length+4]+=dt*9*wane*(pulseLeft>0?1:.3);
      while(due[counts.length+4]>=1){due[counts.length+4]-=1;ashBillow(vx0,vy0,vz0,e.radius,-.5+1.5*wane,wet)}
    }else pulseIn=pulseLeft=0;
    // After the eruption the vent degasses for ten minutes, weakening: one continuous plume of
    // white to bluish-grey gas, 25 to 40 m wide over the vent, widening as it climbs and bent
    // over downwind from 200 to 400 m up; and every 20 to 60 s, once the pulses are over, a
    // cauliflower puff of grey-brown ash 40 to 80 m across that climbs to 300 to 600 m.
    const quiet=e.quiet?.gas??0;
    if(quiet>0){
      due[counts.length+2]+=dt*1.7;
      while(due[counts.length+2]>=1){
        due[counts.length+2]-=1;
        const c=rand(.97,1.03);
        gasAt(0,vx0+rand(-7,7),vy0+rand(-7,7),vz0+rand(3,10),wx*.2,wy*.2,rand(7,10),rand(4.5,6.5),rand(130,170),rand(.85,1.15),0,rand(.17,.23)*quiet,.78*c,.80*c,.84*c,.35*(e.quiet.glow??0));
      }
      puffIn-=dt;
      if(puffIn<=0){
        puffIn=rand(20,60);
        if(after<0||after>=100){
          // One puff: a body and lobes round and above it, which climb together and grow; the
          // upper lobes take the sun a little more (a cauliflower, not a round dark ball).
          const up=rand(8,15)*(.6+.4*quiet),rise=rand(1,2.5),seconds=rand(70,100),x=vx0+rand(-6,6),y=vy0+rand(-6,6),z=vz0+rand(4,10);
          // (The lobes start 10 to 22 m out from the body and drift further apart as they climb,
          // so that the puff stays 40 to 80 m across and does not close into one dense core.)
          for(let n=0;n<7;n++){
            const a=n?(n-1+rand(.1,.9))*1.047:0,r=n?rand(10,22):0,dz=n?rand(-5,22):0,c=Math.max(.3,rand(.30,.38)*(dz>8?1.1:dz<0?.95:1)),out=n?rand(.4,1):0;
            gasAt(1,x+Math.cos(a)*r,y+Math.sin(a)*r,z+dz,Math.cos(a)*out,Math.sin(a)*out,up,rise,seconds*rand(.9,1),n?rand(7,10):rand(10,14),n?rand(16,24):rand(24,32),rand(.24,.3)*(.75+.25*quiet),c*1.04,c,c*.93,.5*(e.quiet.glow??0));
          }
        }
      }
    }else puffIn=rand(5,15);
    for(let k=0;k<counts.length;k++){
      due[k]+=rates[k]*dt;
      while(due[k]>=1){
        due[k]-=1;
        if(k===STEAM){
          // Over the places where lava enters the water, by their strength.
          let r=rand(0,steamSum),src=steam[0];
          for(const s of steam){r-=s[3];if(r<=0){src=s;break}}
          steamAt(src[0],src[1],src[2],Math.min(1,src[3]),rand(8,14)+12*(e.steamPower??0));
          continue;
        }
        const i=slot(k);
        if(k===FOUNTAIN){
          // Most make the dense core of the jet, straight up, in large overlapping clots (a coherent,
          // overexposed jet, not a sparkler); the rest spray out round it, lower.
          const core=rand()<.62,a=rand(0,6.283),r=core?rand(0,7):rand(2,24),lift=Math.sqrt(Math.max(.05,f*pulse));
          // (At .775 of the speeds of a 200 to 400 m fountain: 60 % of its height.)
          const up=(core?rand(66,90):rand(34,62))*.775*lift,lean=core?rand(0,3):rand(2,9);
          born(i,vx0+Math.cos(a)*r,vy0+Math.sin(a)*r,vz0+1,Math.cos(a)*lean,Math.sin(a)*lean,up,2*up/g+8,core?rand(2,4.5):rand(.4,1.2),0,core?rand(.5,.65):rand(.35,.5));
          tint[3*i]=core?0:rand(.15,.45);
        }else if(k===BOMB){
          bomb(i,vx0+rand(-6,6),vy0+rand(-6,6),vz0+3);
        }else if(k===ASH){
          // A dark billow of the column, born in the jet over the vent.
          next[ASH]=i;ashBillow(vx0,vy0,vz0,e.radius,plume,wet);
        }else if(k===PLUME){
          // A cloud of the spreading top, born a little downwind of the column's top.
          const a=rand(0,6.283),r=rand(0,250),z=vz0+top*rand(.82,1.02),drift=Math.min(3.5,1+top/800);
          born(i,vx0+wx*top/20+Math.cos(a)*r,vy0+wy*top/20+Math.sin(a)*r,z,wx*drift*rand(.85,1.1),wy*drift*rand(.85,1.1),rand(-.3,.3),rand(300,600),rand(200,300),rand(320,440),rand(.2,.26));
          const grey=rand(.27,.36);tint[3*i]=grey*1.04;tint[3*i+1]=grey;tint[3*i+2]=grey*.95;
        }else if(k===FUME){
          const src=e.fumes[Math.floor(rand(0,e.fumes.length))];
          born(i,src[0]+rand(-2,2),src[1]+rand(-2,2),src[2]+rand(.3,1.2),rand(-.3,.3),rand(-.3,.3),rand(1.2,3),rand(5,9),rand(1,2),rand(3,6),rand(.03,.05)*(.4+.6*src[3]));
          const grey=rand(.74,.82);tint[3*i]=grey*.96;tint[3*i+1]=grey;tint[3*i+2]=grey*1.06;under[i]=.4*src[3];
        }else if(k===GLOW){
          // (After the eruption a dull red glow over the crater, fading over some minutes.)
          const late=Math.max(f,plume)<.05;
          born(i,vx0,vy0,vz0+(late?12:25),0,0,0,4,late?rand(45,60):rand(90,110),0,late?.06*(e.quiet?.glow??0):.05*Math.max(f,plume));
          tint[3*i]=late?1.1:1.3;tint[3*i+1]=late?.22:.42;tint[3*i+2]=late?.05:.1;
        }else{
          // Ash falling out of the drifting plume: a grey streak under one of its older clouds,
          // sinking slowly as it drifts on (1 to 3 km downwind).
          // (Only under the drifting plume, half a kilometre to three downwind of the vent.)
          const j=first[PLUME]+Math.floor(rand(0,counts[PLUME])),off=Math.hypot(pos[3*j]-vx0,pos[3*j+1]-vy0);
          if(age[j]>=life[j]||age[j]<60||off<500||off>3000){life[i]=0;continue}
          const z=pos[3*j+2];
          born(i,pos[3*j]+rand(-80,80),pos[3*j+1]+rand(-80,80),vz0+(z-vz0)*rand(.3,.6),vel[3*j],vel[3*j+1],-rand(1.5,3),rand(90,150),rand(40,70),0,rand(.07,.11));
          // Warm grey, drawn unlit (ash, not cloud: no sunny side); drawn out upright 4 to 8 times.
          const grey=rand(.22,.32);tint[3*i]=grey*1.04;tint[3*i+1]=grey;tint[3*i+2]=grey*.93;base[i]=rand(4,8);
        }
      }
    }
    // Moving on.
    alive=0;
    for(let i=0;i<n;i++){
      if(age[i]>=life[i])continue;
      age[i]+=dt;alive++;
      const kind=kindOf(i);
      if(kind===FOUNTAIN){
        vel[3*i+2]-=g*dt;
        if(vel[3*i+2]<0&&landed[i]!==2&&pos[3*i+2]<coneGround(pos[3*i],pos[3*i+1],e.cone??{x:vx0,y:vy0,rim:1e9,rimZ:vz0,flank:0})+.5)life[i]=age[i];
      }else if(kind===BOMB){
        if(!landed[i]){
          vel[3*i+2]-=g*dt;
          const ground=surface(pos[3*i],pos[3*i+1]);
          if(pos[3*i+2]<=ground&&vel[3*i+2]<0){
            // It lands: a fluid clot spreads into a cow-pat, a stiff one lies as a spindle.
            landed[i]=1;pos[3*i+2]=ground;vel[3*i]=vel[3*i+1]=vel[3*i+2]=0;
            const s=size[2*i],hot=tint[3*i+2]>0;
            tint[3*i]=hot&&s>.2&&rand()<.5?1:0;tint[3*i+1]=age[i];
            life[i]=age[i]+(hot?rand(50,90)+120*s:rand(8,15));
            if(hot&&landings.length<256)landings.push([pos[3*i],pos[3*i+1],s,age[i]]);
            // A puff of dark dust where it strikes.
            for(let k=0;k<2;k++){
              const j=slot(PUFF),big=Math.min(1,.4+s);
              born(j,pos[3*i]+rand(-.5,.5),pos[3*i+1]+rand(-.5,.5),ground+.4,rand(-1,1),rand(-1,1),rand(.6,1.6),rand(3,5),.6*big,rand(2,5)*big,rand(.3,.42));
              const c=rand(.2,.27);tint[3*j]=c*1.05;tint[3*j+1]=c;tint[3*j+2]=c*.92;
            }
          }
        }
      }else if(kind===ASH){
        // Rising in the column, slowing as it climbs, levelling off at the top; laid over by
        // the wind, which blows stronger higher up.
        const z=Math.max(0,pos[3*i+2]-vz0),drift=Math.min(5,1+z/400);
        const w=(45*Math.exp(-z/1500)+6)*(.55+.45*plume)*(1-smooth(top-500,top,z));
        const k=1-Math.exp(-dt/8);
        vel[3*i]+=(wx*drift-vel[3*i])*k;vel[3*i+1]+=(wy*drift-vel[3*i+1])*k;
        vel[3*i+2]+=(w-vel[3*i+2])*(1-Math.exp(-dt/3));
        // Lit from below by the fountain, strongly over the vent and faintly up to its top (at
        // night the column stands as a dark, dull red silhouette, not lost against the sky).
        under[i]=(.85*Math.exp(-z/250)+.07)*Math.min(1,f);
      }else if(kind===STEAM){
        // Steam shoots up and slows to its own rate of rise (kept in base), and drifts with the
        // wind, stronger higher up; it never stops and spreads under a ceiling. (The jet of a
        // littoral blast falls back.)
        const k=1-Math.exp(-dt/6),drift=Math.min(3,1+Math.max(0,pos[3*i+2]-ventZ)/400);
        vel[3*i]+=(wx*drift-vel[3*i])*k;vel[3*i+1]+=(wy*drift-vel[3*i+1])*k;
        if(sub[i]===3)vel[3*i+2]-=7*dt;
        else vel[3*i+2]+=(base[i]-vel[3*i+2])*(1-Math.exp(-dt/6));
        under[i]*=Math.exp(-dt/8);
      }else if(kind===GAS){
        // Gas and puffs of ash rise at their own rate (the plume of the vent ever slower as it
        // climbs, so that the wind lays it over), drift with the wind, stronger higher up.
        const z=Math.max(0,pos[3*i+2]-foot[i]),drift=Math.min(3,1+Math.max(0,pos[3*i+2]-ventZ)/400);
        // (S4: the vent's plume slows sharply above 100 m and the wind takes it more the higher
        // it is, so in a 3 m/s wind it leans 30 to 50 degrees by 100 to 200 m and then drifts on
        // nearly level.)
        const k=1-Math.exp(-dt/(sub[i]===1?8:6)),rise=sub[i]===0?base[i]*(1-.85*smooth(40,380,z)):base[i];
        const gust=sub[i]===0?Math.min(4,1+z/140):drift;
        vel[3*i]+=(wx*gust-vel[3*i])*k;vel[3*i+1]+=(wy*gust-vel[3*i+1])*k;
        vel[3*i+2]+=(rise-vel[3*i+2])*(1-Math.exp(-dt/(sub[i]===1?12:6)));
        under[i]*=Math.exp(-dt/10);
      }else if(kind===FUME){
        const k=1-Math.exp(-dt/3);
        vel[3*i]+=(wx-vel[3*i])*k;vel[3*i+1]+=(wy-vel[3*i+1])*k;
        vel[3*i+2]+=(.6-vel[3*i+2])*k*.3;
      }else if(kind===PUFF){
        vel[3*i+2]*=Math.exp(-dt);
      }else if(kind===FALL){
        // It keeps above the ground (the ash reaching it is the blanket of the lava shader).
        if(pos[3*i+2]<surface(pos[3*i],pos[3*i+1])+60)vel[3*i+2]=0;
      }
      pos[3*i]+=vel[3*i]*dt;pos[3*i+1]+=vel[3*i+1]*dt;pos[3*i+2]+=vel[3*i+2]*dt;
    }
  }
  function put(o,x,y,z,a,sx,sy,sz,type,r,gg,b,material,q=upright,to=records){
    to[o]=x;to[o+1]=y;to[o+2]=z;to[o+3]=a;
    to[o+4]=sx;to[o+5]=sy;to[o+6]=sz;to[o+7]=type;
    to[o+8]=q[0];to[o+9]=q[1];to[o+10]=q[2];to[o+11]=q[3];
    to[o+12]=r;to[o+13]=gg;to[o+14]=b;to[o+15]=material;
  }
  const upright=[1,0,0,0],lean=[1,0,0,0];
  // Turns the vertical into the direction (vx,vy,vz): the quaternion into lean.
  function along(vx,vy,vz){
    const side=Math.hypot(vx,vy),a=Math.atan2(side,Math.abs(vz)+1e-3),c=Math.cos(a/2),s=Math.sin(a/2)/(side||1);
    lean[0]=c;lean[1]=-vy*s;lean[2]=vx*s;lean[3]=0;
    return lean;
  }
  // The sky splats are written apart first and put behind those of the world at the end.
  const skyRecords=new Float32Array(16*eruptionPoolLimit);
  const skyAt=k=>16*k;
  // Writes the live splats as records, those of the world first, then those drawn with the
  // sky (their place relative to the eye). Returns {records,world,sky} (counts).
  // reach: where the column starts to pass to the sky.
  const order=new Uint32Array(eruptionPoolLimit),distance=new Float32Array(eruptionPoolLimit);
  function pack(at,reach=handStart,forward=null){
    let world=0,sky=0;
    // The cross-fade from world to sky at distance d of a splat.
    const handOf=d=>{const s1=reach*handEnd/handStart,f=Math.min(1,Math.max(0,(d-reach)/(s1-reach)));return f*f*(3-2*f)};
    if(!alive)return {records,world,sky};
    const room=k=>world+sky+k<=eruptionPoolLimit;
    for(let i=0;i<first[ASH];i++){
      if(age[i]>=life[i]||!room(3))continue;
      const d=Math.hypot(pos[3*i]-at[0],pos[3*i+1]-at[1],pos[3*i+2]-at[2]);
      if(i<first[BOMB]){
        // A clot of the fountain: drawn out along its flight, reddening as it falls.
        const t=Math.min(1,age[i]/life[i]),cool=Math.min(1,tint[3*i]+1.1*t*t);
        const vz=vel[3*i+2],side=Math.hypot(vel[3*i],vel[3*i+1]);
        along(vel[3*i],vel[3*i+1],Math.abs(vz));
        // Drawn out along the flight only as far as it moves in a thirtieth of a second (motion
        // blur), and never smaller than a few pixels from afar. White-yellow while hot,
        // orange, then a dark red that no longer glows (a colour above 1 is drawn unlit).
        // (The spray of the curtain stays small: from 150 m drawn as blobs it hid the jets.)
        const spray=landed[i]===2,r=Math.max(size[2*i],(spray?.0015:.004)*d),long=1+Math.min(3,Math.hypot(side,vz)/30/r);
        const k=Math.min(1,cool*2),m=Math.max(0,cool*2-1);
        let cr=1.9+(1.5-1.9)*k+(.55-1.5)*m,cg=1.45+(.5-1.45)*k+(.08-.5)*m,cb=.6+(.1-.6)*k+(.04-.1)*m;
        if(spray&&!night){
          // By day a clot of the curtain takes the colour of its height in the jet: yellow-orange
          // at the foot, orange in the middle, red-orange at the top; a quarter of those in the
          // top third are cooled spatter, dark, drawn as they are (not glowing).
          const hz=Math.max(0,pos[3*i+2]-foot[i])/size[2*i+1];
          if(hz>.62&&hashOf(i,5)<.22){
            const c=.08+.07*hashOf(i,6),hd=handOf(d),rd=Math.max(.7*size[2*i],.0012*d);
            if(hd<1){put(16*world,pos[3*i],pos[3*i+1],pos[3*i+2],.8*(1-hd),rd,rd,rd*long,0,c*1.1,c,c*.95,M.wheelDust+.02,lean);world++}
            continue;
          }
          // (Drawn unlit, so red stays above 1: the hue is in the ratios of the three.)
          const lo=Math.min(1,hz/.5),hi=Math.max(0,Math.min(1,(hz-.5)/.5));
          cr=1.2-.05*lo-.1*hi;cg=.9-.32*lo-.27*hi;cb=.36-.22*lo-.07*hi;
        }
        // (A cooled clot is small and dark: it fades, so that it does not hang as a black disc.)
        // Far off the fountain is drawn with the sky as the column is: in the world the haze of
        // the distance would swallow it.
        const hand=handOf(d),a=spray&&!night?Math.min(1,alpha[i]*1.5*Math.sqrt(size[2*i]/r)):alpha[i]*(1-.85*m)*(spray?Math.sqrt(size[2*i]/r):1);
        if(hand<1){put(16*world,pos[3*i],pos[3*i+1],pos[3*i+2],a*(1-hand),r,r,r*long,0,cr,cg,cb,M.wheelDust+.5,lean);world++}
        if(hand>0){put(skyAt(sky),pos[3*i]-at[0],pos[3*i+1]-at[1],pos[3*i+2]-at[2],a*hand,r,r,r*long,2,cr,cg,cb,M.wheelDust+.5,lean,skyRecords);sky++}
        continue;
      }
      // A bomb.
      const s=size[2*i],hot=tint[3*i+2]>0;
      if(!landed[i]){
        // In flight: a small orange-yellow clot (a glassy black fragment from a steam blast),
        // never smaller than a dot from afar, drawn out along its flight, with a thin trail of smoke.
        const [vx,vy,vz]=[vel[3*i],vel[3*i+1],vel[3*i+2]],speed=Math.hypot(vx,vy,vz);
        along(vx,vy,vz);
        // (By day smaller and redder from afar: in the sun a clot shows dull orange-red, not as a
        // yellow spark.)
        const r=Math.max(.6*s,(night?.0022:.0012)*d),long=1+Math.min(4,speed/30/r);
        if(hot)put(16*world,pos[3*i],pos[3*i+1],pos[3*i+2],1,r,r,r*long,0,night?1.8:1.45,night?.95:.42,night?.3:.1,M.wheelDust+.5,lean);
        else put(16*world,pos[3*i],pos[3*i+1],pos[3*i+2],1,r,r,r*long,0,.05,.05,.055,M.wheelDust+.02,lean);
        world++;
        if(hot)for(let k=1;k<=2;k++){
          const back=.12*k,fade=1-.35*k;
          put(16*world,pos[3*i]-vx*back,pos[3*i+1]-vy*back,pos[3*i+2]-vz*back,.22*fade,.35+.5*k*s,.35+.5*k*s,.35+.5*k*s+speed*.05,0,.3,.28,.26,M.wheelDust+.02,lean);
          world++;
        }
        continue;
      }
      // On the ground: a dark spindle or a flattened cow-pat, its cracks glowing as it cools.
      const since=age[i]-tint[3*i+1],flat=tint[3*i]>.5,left=life[i]-age[i];
      const sx=flat?1.4*s:s,sy=flat?1.2*s:.55*s,sz=flat?.3*s:.5*s,yaw=(i*2.39)%6.283;
      lean[0]=Math.cos(yaw/2);lean[1]=0;lean[2]=0;lean[3]=Math.sin(yaw/2);
      put(16*world,pos[3*i],pos[3*i+1],pos[3*i+2]+.4*sz,Math.min(1,left/3),sx,sy,sz,0,.06,.055,.052,M.wheelDust+.02,lean);
      world++;
      if(hot){
        // Its heat falls off over a minute or two, the faster the smaller it is. By day only
        // the first glow at over 900 degrees shows (some seconds); at night the dull red lasts.
        const heat=Math.exp(-since/(25+110*s)),show=night?smooth(.12,.45,heat):smooth(.72,.9,heat);
        if(show>.01){
          put(16*world,pos[3*i],pos[3*i+1],pos[3*i+2]+.5*sz,show,sx*.6,sy*.6,sz*.7,0,1.02+.8*heat,.12+.55*heat*heat,.03+.12*heat*heat*heat,M.wheelDust+.5,lean);
          world++;
        }
      }
    }
    // The jets of the curtain of fire: over each mouth a fan that widens upward, 2 to 4 m wide at
    // the vent and 8 to 15 m at its top (some 20 degrees), as tall as the jet now is, of six
    // slices one over the other, each a broad red-orange edge round an orange body; yellow-white
    // only in the core of the lowest third (at night a yellow-orange core). Its top is broad and
    // faint and breaks into the clots thrown there (no pointed tip). Side by side the jets
    // overlap into a nearly closed wall of fire.
    if(curtain){
      const yaw=Math.atan2(curtainDir[1],curtainDir[0]),q=[Math.cos(yaw/2),0,0,Math.sin(yaw/2)],on=Math.min(1,curtain.strength*2);
      for(let k=0;k<curtain.mouths.length&&room(28);k++){
        const m=curtain.mouths[k],h=curtainH[k],w=1+.15*Math.sin(clock*9.1+k*2.3);
        const d=Math.hypot(m[0]-at[0],m[1]-at[1],m[2]-at[2]),hand=handOf(d);
        for(let j=0;j<7;j++){
          const u=(j+.5)/7,z=m[2]+h*u*.92,half=Math.max((1.2+.22*h*u)*w,.003*d),rz=h/7*.9,flick=.85+.15*Math.sin(clock*13+j*1.9+k);
          const top=j===6?.6:1,low=1-smooth(.25,.45,u);
          for(let part=0;part<2;part++){
            const core=part===1,sx=core?(night?.5:.42)*half:(night?1:.8)*half,sy=(core?.4:.55)*half;
            let cr,cg,cb,a;
            if(night){
              if(!core){cr=1.25;cg=.24;cb=.04;a=(.5-.1*u)*top}
              else{cr=1.8;cg=1.1-.45*(1-low);cb=.32-.2*(1-low);a=(.75-.2*u)*top}
            }else{
              // By day: a crisp translucent streak in the lower 40 % (yellow-orange at the foot,
              // orange above), over it only a faint body, and a halo a fifth of the night's; the
              // upper half is made by the clots.
              const lo=Math.min(1,u/.5),hi=Math.max(0,(u-.5)/.5);
              cr=1.2-.05*lo-.1*hi;cg=.9-.32*lo-.27*hi;cb=.36-.22*lo-.07*hi;
              if(!core)a=.2*(.5-.1*u)*top;
              else a=u<.45?.7*(1-.4*smooth(.25,.45,u)):.16*(1-u)*top;
            }
            cr*=flick;cg*=flick;cb*=flick;a*=on;
            if(hand<1){put(16*world,m[0],m[1],z,a*(1-hand),sx,sy,rz,0,cr,cg,cb,M.wheelDust+.5,q);world++}
            if(hand>0){put(skyAt(sky),m[0]-at[0],m[1]-at[1],z-at[2],a*hand,sx,sy,rz,2,cr,cg,cb,M.wheelDust+.5,q,skyRecords);sky++}
          }
        }
      }
    }
    // A continuous line of fire 3 to 6 m high along the whole active fissure, at its foot.
    if(curtain&&room(24)){
      const ms=curtain.mouths,yaw=Math.atan2(curtainDir[1],curtainDir[0]),q=[Math.cos(yaw/2),0,0,Math.sin(yaw/2)],on=Math.min(1,curtain.strength*2);
      for(let k=0;k+1<ms.length&&room(6);k++)for(let j=0;j<3;j++){
        const u=(j+.5)/3,x=ms[k][0]+(ms[k+1][0]-ms[k][0])*u,y=ms[k][1]+(ms[k+1][1]-ms[k][1])*u,z0=ms[k][2]+(ms[k+1][2]-ms[k][2])*u;
        const h=4.5+1.5*Math.sin(clock*5.3+k*1.7+j*2.1),d=Math.hypot(x-at[0],y-at[1],z0-at[2]),hand=handOf(d);
        const sx=Math.max(1.6,.002*d),sz=Math.max(h*.5,.002*d),a=(night?.7:.85)*on;
        const cr=night?1.8:1.25,cg=night?.95:.95,cb=night?.25:.38;
        if(hand<1){put(16*world,x,y,z0+h*.45,a*(1-hand),sx,Math.max(.8,.001*d),sz,0,cr,cg,cb,M.wheelDust+.5,q);world++}
        if(hand>0){put(skyAt(sky),x-at[0],y-at[1],z0+h*.45-at[2],a*hand,sx,Math.max(.8,.001*d),sz,2,cr,cg,cb,M.wheelDust+.5,q,skyRecords);sky++}
      }
    }
    // The bolt: thin white-violet strokes from corner to corner, drawn unlit.
    if(boltLeft>0&&room(5))for(let k=0;k<5;k++){
      const x=(bolt[3*k]+bolt[3*k+3])/2,y=(bolt[3*k+1]+bolt[3*k+4])/2,z=(bolt[3*k+2]+bolt[3*k+5])/2;
      const dx=bolt[3*k+3]-bolt[3*k],dy=bolt[3*k+4]-bolt[3*k+1],dz=bolt[3*k+5]-bolt[3*k+2],l=Math.hypot(dx,dy,dz)/2;
      const d=Math.hypot(x-at[0],y-at[1],z-at[2]),w=Math.max(.6,.0015*d),hand=handOf(d);
      along(dx,dy,dz);
      if(hand<1){put(16*world,x,y,z,.9*(1-hand),w,w,l,0,1.7,1.6,2,M.wheelDust+.5,lean);world++}
      if(hand>0){put(skyAt(sky),x-at[0],y-at[1],z-at[2],.9*hand,w,w,l,2,1.7,1.6,2,M.wheelDust+.5,lean,skyRecords);sky++}
    }
    for(const kind of [FUME,PUFF])for(let i=first[kind];i<first[kind+1];i++){
      if(age[i]>=life[i]||!room(2))continue;
      const t=age[i]/life[i],grown=1-(1-t)*(1-t),r=size[2*i]+(size[2*i+1]-size[2*i])*grown;
      const fade=Math.min(1,age[i]/(kind===PUFF?.15:1.5))*(1-t*Math.sqrt(t));
      const material=M.wheelDust+Math.min(.98,Math.max(.02,under[i]*(night?1:.5)));
      if(forward){
        put(skyAt(sky++),pos[3*i]-at[0],pos[3*i+1]-at[1],pos[3*i+2]-at[2],alpha[i]*fade,r,r,r*.8,2,
          tint[3*i],tint[3*i+1],tint[3*i+2],material,upright,skyRecords);
      }else put(16*world++,pos[3*i],pos[3*i+1],pos[3*i+2],alpha[i]*fade,r,r,r*.8,0,tint[3*i],tint[3*i+1],tint[3*i+2],material);
    }
    // The depth-aware layer uses camera-relative positions at all ranges.
    for(const kind of [ASH,PLUME,STEAM,GAS,GLOW,FALL])for(let i=first[kind];i<first[kind+1];i++){
      if(age[i]>=life[i]||!room(2))continue;
      const t=age[i]/life[i];
      const d=Math.hypot(pos[3*i]-at[0],pos[3*i+1]-at[1]);
      const hand=forward?1:handOf(d);
      let r,a,cr,cg,cb,material,flat=.8,px=pos[3*i],py=pos[3*i+1];
      if(kind===FALL){
        // Drawn out upright: a veil of falling ash.
        // (It fades in as it leaves the cloud and out before it reaches the ground.)
        const low=pos[3*i+2]-surface(pos[3*i],pos[3*i+1]);
        r=size[2*i];a=alpha[i]*Math.min(1,age[i]/15)*(1-smooth(.6,1,t))*smooth(60,250,low)*(night?.5:1);
        cr=tint[3*i]*(night?.4:1);cg=tint[3*i+1]*(night?.4:1);cb=tint[3*i+2]*(night?.45:1);material=M.wheelDust+.02;flat=base[i];
      }else if(kind===GLOW){
        if(!night)continue;
        r=size[2*i];a=alpha[i]*Math.sin(Math.PI*t);cr=tint[3*i];cg=tint[3*i+1];cb=tint[3*i+2];material=M.wheelDust+.02;flat=.45;
      }else if(kind===ASH){
        // Ever larger as it climbs; nearly black over the vent, a lighter grey higher up.
        const z=Math.max(0,pos[3*i+2]-ventZ),steamy=tint[3*i+2]<0,lifted=sub[i]===1?clock-foot[i]:0;
        r=Math.max((35+.15*z)*size[2*i]*Math.min(1,.4+age[i]/3)*(1+lifted/150),.01*d*hand);
        // (Thinner low over the vent, so that the fountain shows in front of the dark jet.)
        a=alpha[i]*Math.min(1,age[i]/2)*(1-smooth(.75,1,t))*(1-.35*smooth(300,2000,z))*(.45+.55*smooth(120,450,z))*Math.exp(-lifted/220);
        const grey=steamy?.82:(.13+.22*smooth(0,800,z)+.12*smooth(800,2500,z))*tint[3*i];
        cr=grey*1.04;cg=grey;cb=grey*(steamy?1.02:.94);
        // (By day only the youngest billows over the vent take a little of the fountain's light.)
        material=M.wheelDust+Math.min(.98,Math.max(.02,night?.8*under[i]:.4*under[i]**4));
      }else if(kind===PLUME){
        const grown=Math.min(1,t*1.5);
        r=size[2*i]+(size[2*i+1]-size[2*i])*grown;
        a=alpha[i]*Math.min(1,age[i]/25)*(1-smooth(.65,1,t));
        cr=tint[3*i];cg=tint[3*i+1];cb=tint[3*i+2];material=M.wheelDust+.02;flat=.55;
        // At night thinner and lighter (the sky's own light on it): a drifting silhouette with soft
        // edges, not a black panel over the stars.
        if(night){a*=.55;cr*=2.4;cg*=2.4;cb*=2.6}
      }else if(kind===GAS){
        const z=Math.max(0,pos[3*i+2]-foot[i]),grown=1-(1-t)*(1-t);
        if(sub[i]===0){
          // The plume of the quiet vent: 25 to 40 m wide over it, 150 to 250 m at 600 m up;
          // thinning as it widens.
          // (It also widens as it drifts along, to 100 to 150 m by 400 m; the oldest billows fade
          // early, so that it has no hard rounded top.)
          r=Math.max((12+.1*z+.12*age[i])*size[2*i],.006*d*hand);
          a=alpha[i]*Math.min(1,age[i]/4)*(1-smooth(.3,1,t))*(1-.6*smooth(150,600,z));
        }else{
          r=Math.max(size[2*i]+(size[2*i+1]-size[2*i])*grown,.006*d*hand);
          a=alpha[i]*Math.min(1,age[i]/2)*(1-smooth(sub[i]===1?.55:.45,1,t));
        }
        cr=tint[3*i];cg=tint[3*i+1];cb=tint[3*i+2];
        material=M.wheelDust+Math.min(.98,Math.max(.02,night?under[i]:.02));
      }else if(sub[i]===4){
        const spread=1-Math.exp(-age[i]/9);
        r=size[2*i]+size[2*i+1]*spread;
        flat=1.3-.64*spread;
        a=alpha[i]*smooth(0,.8,age[i])*(1-smooth(.4,1,t));
        cr=tint[3*i];cg=tint[3*i+1];cb=tint[3*i+2];
        material=M.wheelDust+.02;
      }else if(under[i]<0){
        // A black jet of ash and steam, drawn out upright.
        const grown=1-(1-t)*(1-t);
        r=Math.max(size[2*i]+(size[2*i+1]-size[2*i])*grown,.006*d*hand);
        a=alpha[i]*Math.min(1,age[i]/1.5)*(1-t)*(1-t);flat=sub[i]===3?2.4:1.7;
        cr=tint[3*i];cg=tint[3*i+1];cb=tint[3*i+2];
        material=M.wheelDust+.02;
      }else{
        // A billow of steam over lava in water: some 5 m across where it leaves the water, 30 m
        // at 150 m; the plume widens by about a quarter of its height (each billow keeps its own
        // way out from the middle), and the dry air takes it within 150 to 300 m.
        const z=Math.max(0,pos[3*i+2]-foot[i]),u=hashOf(i,1)*6.283,out=.11*z*Math.sqrt(hashOf(i,2));
        px+=Math.cos(u)*out;py+=Math.sin(u)*out;
        r=Math.max(size[2*i]*(2.5+.085*z),.006*d*hand);
        a=alpha[i]*Math.min(1,age[i]/1.5)*(1-smooth(.7,1,t))*(1-smooth(110,230+70*hashOf(i,3),z));
        cr=tint[3*i];cg=tint[3*i+1];cb=tint[3*i+2];flat=.85;
        material=M.wheelDust+Math.min(.98,Math.max(.02,night?under[i]:.02));
      }
      // (Steam boils up thickest of all: seen from within its column or just over it, hundreds of
      // billows round the eye, each filling the picture, laid a white wall over everything, as
      // over the birch bog for a camera in the air. A billow fades while the eye is within three
      // radii of it, and so does all of it within some 30 to 160 m: from there the ground under
      // it stays in sight.)
      if(kind===STEAM){const de=Math.hypot(px-at[0],py-at[1],pos[3*i+2]-at[2]);a*=smooth(.8*r,3*r,de)*smooth(8,75,de)}
      // (In the world no billow is denser than .3: above about .32 a soft splat turns into a hard
      // surface with a sharp outline, a dark disc.)
      if(hand<1&&kind!==GLOW){put(16*world,px,py,pos[3*i+2],Math.min(.3,a)*(1-hand),r,r,r*flat,0,cr,cg,cb,material);world++}
      // (Nor is a puff or the gas with the sky: a dense core reads as a dark dot from afar.)
      if(hand>0||kind===GLOW){put(skyAt(sky),px-at[0],py-at[1],pos[3*i+2]-at[2],(kind===GAS?Math.min(.3,a):a)*(kind===GLOW?1:hand),r,r,r*flat,2,cr,cg,cb,material,upright,skyRecords);sky++}
    }
    if(forward&&sky>1){
      // Alpha over requires far-to-near order along the camera axis.
      // Keep the scratch buffers across frames, including rear views.
      for(let i=0;i<sky;i++){
        const k=i*16;
        order[i]=i;
        distance[i]=skyRecords[k]*forward[0]+skyRecords[k+1]*forward[1]+skyRecords[k+2]*forward[2];
      }
      order.subarray(0,sky).sort((a,b)=>distance[b]-distance[a]);
      for(let i=0;i<sky;i++){
        const dst=(world+i)*16,src=order[i]*16;
        for(let j=0;j<16;j++)records[dst+j]=skyRecords[src+j];
      }
    }else records.set(skyRecords.subarray(0,16*sky),16*world);
    return {records,world,sky};
  }
  // Lets the pool run for `seconds` at a fixed step, so that a still picture shows it settled.
  function settle(seconds,e,dt=1/15){for(let t=0;t<seconds;t+=dt)step(dt,e)}
  const clear=()=>{age.fill(0);life.fill(0);due.fill(0);alive=0;landings.length=0;curtain=null;boltLeft=0};
  // The places where bombs came down since the last call (eruption.js sets fuel there alight).
  const takeLandings=()=>landings.splice(0);
  return {step,pack,settle,clear,takeLandings,slots:n,get alive(){return alive}};
}
