// What the wheels throw up: dust clouds and clods of earth on loose ground,
// tyre smoke on asphalt and spray once snow lies. Every particle is one
// Gaussian splat; the CPU moves them and hands the records to the renderer.
// On the water the same pool makes the boat's bow wave, its wake and the spray it
// throws up (emitWake); nothing is allocated while the game runs.
import {M} from './materials.js';

export const dustLimit=2048;
const DUST=0,CLOD=1,SMOKE=2,SNOW=3,FIRE=4,SPRAY=5,FOAM=6,WASH=7;
// Per kind: life [s], size at birth and at the end [m], opacity, drag [1/s], lift [m/s²].
const kinds=[
  {life:[2.6,4.4],size:[.45,3.0],alpha:.27,drag:1.6,lift:.30},
  {life:[.45,.85],size:[.045,.045],alpha:.95,drag:.25,lift:-9.81},
  {life:[2.4,4.0],size:[.35,2.6],alpha:.25,drag:1.3,lift:.55},
  {life:[.8,1.5],size:[.07,.55],alpha:.62,drag:1.6,lift:-3.8},
  // Fire of a meteor: short-lived and glowing (a colour above 1 is drawn unlit).
  {life:[.35,.8],size:[.5,1.3],alpha:.30,drag:2.2,lift:1.5},
  // Water, all in small pieces (none longer than a hand and a half): drops drawn out
  // along their flight, flecks of foam that lie on the surface, drawn out along the way
  // they were laid, and the fine white of aerated water that hangs low for a moment.
  {life:[.4,.75],size:[.011,.016],alpha:.55,drag:.4,lift:-9.81},
  {life:[1.9,2.5],size:[.020,.034],alpha:.72,drag:0,lift:0},
  {life:[.3,.6],size:[.055,.12],alpha:.42,drag:1.5,lift:-5},
];
// Material of foam on the water: the fraction tells the shader it is no dust cloud.
const waterMaterial=M.wheelDust+.5,white=[.894,.953,.965],foamWhite=[.933,.969,.965],sandy=[.79,.71,.54];
const kindNames={dust:DUST,clod:CLOD,smoke:SMOKE,snow:SNOW,fire:FIRE};
const wind=[.45,-.18];

// groundColour(x,y) gives the colour of the ground under a wheel.
export function makeWheelDust(groundColour,seed=1){
  const n=dustLimit;
  const pos=new Float32Array(3*n),vel=new Float32Array(3*n),colour=new Float32Array(3*n);
  const age=new Float32Array(n),life=new Float32Array(n),size=new Float32Array(2*n),alpha=new Float32Array(n),floor=new Float32Array(n);
  const kind=new Uint8Array(n);
  // Water pieces: how many times longer than wide, and the way they lie (radians from +x;
  // NaN: along their flight).
  const stretch=new Float32Array(n).fill(1),turn=new Float32Array(n);
  const records=new Float32Array(n*16);
  const carry=new Float32Array(16),last=new Float32Array(12),wake=new Float32Array(8);
  let next=0,state=seed>>>0||1,primed=false;
  const rand=(a=0,b=1)=>{state^=state<<13;state^=state>>>17;state^=state<<5;return a+(b-a)*((state>>>0)/4294967296)};

  function spawn(type,x,y,z,vx,vy,vz,rgb,strength,scale=1,long=1,lie=NaN,lasting=1){
    const i=next;next=(next+1)%n;
    const k=kinds[type];
    stretch[i]=long;turn[i]=lie;
    pos[3*i]=x;pos[3*i+1]=y;pos[3*i+2]=z;
    vel[3*i]=vx;vel[3*i+1]=vy;vel[3*i+2]=vz;
    colour.set(rgb,3*i);
    age[i]=0;life[i]=rand(...k.life)*lasting;kind[i]=type;floor[i]=z-.12;
    const grow=type===DUST||type===SMOKE?.75+.5*strength:1;
    size[2*i]=k.size[0]*rand(.8,1.2)*scale;size[2*i+1]=k.size[1]*rand(.75,1.25)*grow*scale;
    // Clouds stay below the renderer's surface threshold (.32): they blend softly and never hide what is behind them.
    alpha[i]=Math.min(type===WASH?.42:type===DUST||type===SMOKE||type===FIRE?.30:1,k.alpha*rand(.8,1.12)*Math.min(1,type>=SPRAY?.45+.55*strength:.55+.45*strength));
  }

  // Emits for every wheel in contact with the ground, from its slip, its spin and the speed.
  function emit(car,dt,snowCover=0){
    if(!(dt>0))return;
    const f=car.frame,{wheels}=car.spec,loose=car.dirt??0;
    const right=[f[0],f[1]],forward=[f[3],f[4]];
    for(let i=0;i<wheels.length;i++){
      const x=car.x+right[0]*wheels[i].x+forward[0]*wheels[i].y,y=car.y+right[1]*wheels[i].x+forward[1]*wheels[i].y;
      const z=car.ground[i];
      // The contact point's own velocity, from its last position.
      const wx=primed?(x-last[3*i])/dt:car.vx,wy=primed?(y-last[3*i+1])/dt:car.vy;
      last[3*i]=x;last[3*i+1]=y;last[3*i+2]=z;
      // A wheel under water raises no dust.
      if(!(car.load[i]>0)||car.wade>.04)continue;
      const speed=Math.hypot(wx,wy),slip=car.wheels.slip[i],spin=car.wheels.spin[i];
      const sp=Math.min(1.5,speed/25),sl=Math.min(2,slip/3),sn=Math.min(2,spin/5);
      const rates=[
        loose*(14*sp+22*sl+26*sn),
        loose*(30*sn+12*sl),
        (1-loose)*(9*Math.max(0,Math.min(2,(slip-2.6)/3))+24*Math.max(0,Math.min(2,(spin-1.0)/2.5))),
        snowCover*((1+2*loose)*3*sp+8*sl+9*sn),
      ];
      const ground=rates[DUST]+rates[CLOD]>0?groundColour(x,y):null;
      for(let type=0;type<4;type++){
        let due=carry[4*i+type]+rates[type]*dt;
        while(due>=1){
          due-=1;
          const strength=type===SMOKE?Math.max(sl,sn):Math.max(sp,sl,sn);
          // Thrown backwards by a spinning tyre, out of the turn by a sliding one, and dragged along.
          const back=-(spin*(type===CLOD?.8:.35)+(type===CLOD?2:.4));
          const drag=type===CLOD?.55:.3;
          let vx=wx*drag+forward[0]*back+rand(-.7,.7),vy=wy*drag+forward[1]*back+rand(-.7,.7);
          const vz=type===CLOD?rand(2,4.2):type===SNOW?rand(1.2,2.8):rand(.4,1.4);
          let rgb;
          if(type===SMOKE)rgb=[.80,.80,.79];
          else if(type===SNOW)rgb=[.93,.95,.98];
          else if(type===CLOD)rgb=ground.map(c=>c*.55);
          else rgb=ground.map(c=>c*.58+.36);
          // Some puffs are darker, coarse soil; others fine and pale.
          const b=type===DUST?(rand()<.3?rand(.72,.86):rand(.95,1.12)):rand(.9,1.08);
          spawn(type,x+rand(-.15,.15),y+rand(-.15,.15),z+(type===CLOD?.18:.25),vx,vy,vz,rgb.map(c=>Math.min(1,c*b)),strength);
        }
        carry[4*i+type]=due;
      }
    }
    primed=true;
  }

  const spot=[0,0];
  const place=(car,x,y)=>{const f=car.frame;spot[0]=car.x+f[0]*x+f[3]*y;spot[1]=car.y+f[1]*x+f[4]*y;return spot};
  // What the boat does to the water (car.afloat), and a car that wades (car.wade: metres of
  // water under it). level(x,y) is the height of the water's surface. Everything is laid
  // in the water where the boat is and stays behind it, so the wake bends with its course.
  //   bow wave      slow: a curled ridge each side of the stem, peeling outward
  //   spray sheets  on the plane: a thin fan each side from where the chine meets the water,
  //                 out, up and aft, falling back as drops
  //   V             a line of foam from each quarter, spreading at 19 degrees
  //   lane          behind a smooth trough the hump where the two flows meet, then the
  //                 churned white lane of the propeller
  function emitWake(car,dt,level){
    if(!(dt>0))return;
    const f=car.frame,rx=f[0],ry=f[1],fx=f[3],fy=f[4],heading=Math.atan2(fy,fx);
    if(!car.afloat){
      // Wading: the nose pushes a wall of water ahead, the wheels throw sheets aside.
      const depth=car.wade??0,vf=car.vx*fx+car.vy*fy,speed=Math.abs(vf);
      if(depth<.04||speed<.8)return;
      const deep=Math.min(1,depth/.3),rate=deep*Math.min(260,22*speed);
      let due=wake[7]+rate*dt;
      while(due>=1){
        due-=1;
        const pick=rand(),side=rand()<.5?-1:1;
        if(pick<.4){
          // The wall at the nose.
          const q=place(car,rand(-.8,.8),Math.sign(vf)*2.0),x=q[0],y=q[1],out=rand(-1,1)*1.2;
          spawn(pick<.2?SPRAY:WASH,x,y,level(x,y)+.05,car.vx*.9+rx*out,car.vy*.9+ry*out,rand(1.6,2.6)*deep,white,Math.min(1,speed/8),1,pick<.2?4:1);
        }else{
          const q=place(car,side*.9,1.3+rand(-.3,.3)),x=q[0],y=q[1],out=side*rand(1.5,3.2)*(.5+.05*speed);
          const drop=pick<.75;
          spawn(drop?SPRAY:FOAM,x,y,level(x,y)+.04,car.vx*(drop?.6:.1)+rx*out,car.vy*(drop?.6:.1)+ry*out,drop?rand(1.4,2.8):0,drop?white:foamWhite,
            Math.min(1,speed/8),1,drop?4:2.3,drop?NaN:heading+rand(-.5,.5),.5);
        }
      }
      wake[7]=due;
      return;
    }
    const vf=car.vx*fx+car.vy*fy,speed=Math.abs(vf),plane=car.plane??0,go=Math.min(1,speed/2.5),ahead=vf>=0?1:-1;
    const strong=Math.min(1,.35+speed/14),lean=car.roll??0,aground=car.aground??0;
    // The V: a line of foam left at each quarter that walks outward, two flecks abreast.
    const spread=.344*speed,arm=heading+Math.PI;
    for(let k=0;k<2;k++){
      const side=k?1:-1;
      let due=wake[k]+go*(14+15*speed)*dt;
      while(due>=1){
        due-=1;
        const q=place(car,side*(.80+rand(-.06,.30)),ahead>0?-2.62:2.9),x=q[0],y=q[1],out=side*spread*rand(.92,1.08);
        spawn(FOAM,x+car.vx*dt*rand(),y+car.vy*dt*rand(),level(x,y)+.03,rx*out,ry*out,0,foamWhite,strong*rand(.7,1),rand(1.3,2.3),2.4,arm+side*.33+rand(-.2,.2),.4+.42*Math.min(1,speed/14));
      }
      wake[k]=due;
    }
    // The lane: nothing for two metres behind the transom, then the hump, then the churn.
    {
      let due=wake[2]+(go*(10+15*speed)+30*Math.abs(car.throttle??0))*dt;
      while(due>=1){
        due-=1;
        const back=-2.62-(1.1+.07*speed)*plane-rand(0,.5),q=place(car,rand(-.62,.62)*(.5+.5*plane+.2*rand()),ahead>0?back:3.1),x=q[0],y=q[1];
        if(plane>.3&&rand()<.22*plane)
          spawn(rand()<.5?SPRAY:WASH,x,y,level(x,y)+.06,car.vx*.3+rand(-.5,.5),car.vy*.3+rand(-.5,.5),rand(1.4,2.3),white,strong,1,3);
        else spawn(FOAM,x+car.vx*dt*rand(),y+car.vy*dt*rand(),level(x,y)+.03,rx*rand(-.25,.25),ry*rand(-.25,.25),0,foamWhite,strong*rand(.5,.9),rand(1.8,3.2),2.2,
          arm+rand(-.6,.6),.55+.5*Math.min(1,speed/14));
      }
      wake[2]=due;
    }
    // The bow: the curled wave of slow speed, the spray sheets of the plane.
    const entry=2.35-1.35*plane,wide=.10+.62*plane;
    for(let k=0;k<2;k++){
      const side=k?1:-1,up=1+.6*side*Math.sin(lean)*3;
      let due=wake[3+k]+(go*(1-.8*plane)*(18+9*speed)+plane*(60+11*speed)+260*(car.bowDip??0)*go)*dt;
      while(due>=1){
        due-=1;
        const sheet=rand()<plane,q=place(car,side*(wide+rand(-.03,.05)),entry+rand(-.25,.25)),x=q[0],y=q[1];
        if(sheet){
          // Out at about 28 degrees, up at about 18, a little slower than the boat.
          const out=side*rand(.7,1.25)*(1.2+.085*speed),keep=rand(.70,.80);
          const mist=rand()<.4;
          spawn(mist?WASH:SPRAY,x,y,level(x,y)+.05,car.vx*keep+rx*out,car.vy*keep+ry*out,rand(.6,1.15)*(1.1+.10*speed)*Math.max(.4,up),white,strong,
            mist?rand(.8,1.3):rand(.9,1.7),mist?1.8:rand(3,5));
        }else{
          // The ridge of the bow wave: foam that runs outward at 20 degrees and rides a hand high.
          const out=side*rand(.8,1.15)*(.5+.36*speed);
          spawn(FOAM,x,y,level(x,y)+.05+.09*go*rand(),car.vx*.55+rx*out,car.vy*.55+ry*out,0,foamWhite,strong*rand(.7,1),rand(1.3,2.2),2.6,heading+side*.35+rand(-.25,.25),.32);
        }
      }
      wake[3+k]=due;
    }
    // Falling off a wave, digging into one, or dropping into the sea: a burst of drops all round the bow.
    const slam=car.slam??0;
    if(slam>.05){
      const count=Math.round(30+110*slam);
      for(let k=0;k<count;k++){
        const a=rand(-2.2,2.2),r=rand(.5,1.1),q=place(car,Math.sin(a)*r,.9+1.5*Math.cos(a)*r),x=q[0],y=q[1];
        const out=rand(1.5,4.5)*(.5+slam),drop=k%3!==2;
        spawn(drop?SPRAY:WASH,x,y,level(x,y)+.06,car.vx*.6+(rx*Math.sin(a)+fx*Math.cos(a))*out,car.vy*.6+(ry*Math.sin(a)+fy*Math.cos(a))*out,
          rand(1.5,4.5)*(.5+slam),white,1,drop?rand(.9,1.6):1,drop?rand(3,5):1);
      }
      car.slam=0;
    }
    // The keel in the sand: wet sand thrown aside at the forefoot.
    if(aground>.2&&speed>1){
      let due=wake[6]+aground*18*speed*dt;
      while(due>=1){
        due-=1;
        const side=rand()<.5?-1:1,q=place(car,side*rand(.1,.4),rand(1.2,2.2)),x=q[0],y=q[1],out=side*rand(1,2.4);
        spawn(SPRAY,x,y,level(x,y)+.05,car.vx*.5+rx*out,car.vy*.5+ry*out,rand(.8,1.8),sandy,.8,rand(1,1.6),3);
      }
      wake[6]=due;
    }
  }

  // level(x,y): the water's surface, which foam rides on (omit it away from the sea).
  function step(dt,level=null){
    for(let i=0;i<n;i++){
      if(age[i]>=life[i])continue;
      age[i]+=dt;
      if(kind[i]===FOAM&&level){
        pos[3*i]+=vel[3*i]*dt;pos[3*i+1]+=vel[3*i+1]*dt;
        // Foam rides the water where it is deep enough to carry it; on the wet sand it is gone.
        if(level.depth&&level.depth(pos[3*i],pos[3*i+1])<.05){age[i]=life[i];continue}
        pos[3*i+2]=Math.max(pos[3*i+2]-.25*dt,level(pos[3*i],pos[3*i+1])+.03);
        continue;
      }
      const k=kinds[kind[i]],damp=Math.exp(-k.drag*dt);
      vel[3*i]=(vel[3*i]-wind[0])*damp+wind[0];
      vel[3*i+1]=(vel[3*i+1]-wind[1])*damp+wind[1];
      vel[3*i+2]=vel[3*i+2]*(kind[i]===CLOD?1:damp)+k.lift*dt;
      pos[3*i]+=vel[3*i]*dt;pos[3*i+1]+=vel[3*i+1]*dt;pos[3*i+2]+=vel[3*i+2]*dt;
      // Clods and snow land and are gone; clouds settle on the ground.
      if(pos[3*i+2]<floor[i]){
        if(kind[i]===CLOD||kind[i]===SNOW)age[i]=life[i];
        // White water that falls back lies as foam where it lands (every sheet, one drop in four).
        else if(kind[i]===SPRAY||kind[i]===WASH){
          if(level&&(i&1)===0&&colour[3*i+2]>.8){
            // White water that falls back lies as a fleck of foam where it lands (every other piece).
            turn[i]=Math.atan2(vel[3*i+1],vel[3*i]);stretch[i]=2.2;
            alpha[i]=Math.min(.6,alpha[i]);
            kind[i]=FOAM;age[i]=.03;life[i]=rand(.5,1.0);size[2*i]=rand(.018,.026);size[2*i+1]=size[2*i]*rand(1.2,1.6);
            vel[3*i+2]=0;vel[3*i]*=.25;vel[3*i+1]*=.25;colour.set(foamWhite,3*i);
          }else age[i]=life[i];
        }
        else{pos[3*i+2]=floor[i];vel[3*i+2]=Math.max(0,vel[3*i+2])}
      }
    }
  }

  // Writes the live particles as splat records (centre+opacity, half axes, rotation, colour+material).
  function pack(){
    let count=0;
    for(let i=0;i<n;i++){
      if(age[i]>=life[i])continue;
      const t=age[i]/life[i],grown=1-(1-t)*(1-t);
      const r=size[2*i]+(size[2*i+1]-size[2*i])*grown;
      const fadeIn=Math.min(1,age[i]/(kind[i]>=SPRAY?.03:.09)),fade=(1-t)**1.6;
      const o=16*count++;
      records[o]=pos[3*i];records[o+1]=pos[3*i+1];records[o+2]=pos[3*i+2]+(kind[i]===DUST||kind[i]===SMOKE?r*.35:0);
      // Fire cools from white-hot to dull red as it dies.
      const cool=kind[i]===FIRE?1-.6*t:1;
      records[o+3]=alpha[i]*fadeIn*fade;
      const water=kind[i]>=SPRAY;
      records[o+4]=r;records[o+5]=r;records[o+6]=kind[i]===FOAM?.012:r*(kind[i]===DUST?.7:.85);records[o+7]=0;
      records[o+8]=1;records[o+9]=0;records[o+10]=0;records[o+11]=0;
      // Water comes in small pieces: none longer than a hand and a half or wider than a hand.
      if(kind[i]>=SPRAY){records[o+4]=Math.min(.125,r);records[o+5]=Math.min(kind[i]===WASH?.125:.06,r);if(kind[i]===WASH)records[o+6]=Math.min(.11,records[o+6])}
      if(stretch[i]>1&&kind[i]>=SPRAY){
        // A piece of water is long along the way it lies, or along its flight.
        records[o+4]=Math.min(.125,r*stretch[i]);
        if(turn[i]===turn[i]){const a=.5*turn[i];records[o+8]=Math.cos(a);records[o+11]=Math.sin(a)}
        else{
          const vx=vel[3*i],vy=vel[3*i+1],vz=vel[3*i+2],l=Math.hypot(vx,vy,vz);
          if(l>1e-4){
            // The turn that takes the x axis onto the flight.
            const w=1+vx/l,qy=-vz/l,qz=vy/l,m=Math.hypot(w,qy,qz);
            if(m>1e-4){records[o+8]=w/m;records[o+10]=qy/m;records[o+11]=qz/m}else{records[o+8]=0;records[o+11]=1}
          }
        }
      }
      records[o+12]=colour[3*i]*cool;records[o+13]=colour[3*i+1]*cool*cool;records[o+14]=colour[3*i+2]*cool*cool;records[o+15]=water?waterMaterial:M.wheelDust;
    }
    return {count,records};
  }
  // Particles of other effects (a meteor): kind by name, size times `scale`.
  const burst=(name,x,y,z,vx,vy,vz,rgb,strength=1,scale=1)=>spawn(kindNames[name],x,y,z,vx,vy,vz,rgb,strength,scale);
  return {emit,emitWake,step,pack,burst,clear:()=>{age.fill(0);life.fill(0);wake.fill(0);stretch.fill(1);primed=false}};
}
