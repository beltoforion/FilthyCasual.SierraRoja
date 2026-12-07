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
  // Water: drops that fly and fall, foam that lies on the surface and spreads, and the
  // fine white of aerated water that hangs low for a moment.
  {life:[.6,1.1],size:[.022,.05],alpha:.8,drag:.5,lift:-9.81},
  {life:[2.0,4.0],size:[.20,.50],alpha:.8,drag:.8,lift:0},
  {life:[.45,.9],size:[.16,.50],alpha:.30,drag:1.5,lift:-5},
];
// Material of foam on the water: the fraction tells the shader it is no dust cloud.
const waterMaterial=M.wheelDust+.5,white=[.93,.96,.96],foamWhite=[.88,.93,.93];
const kindNames={dust:DUST,clod:CLOD,smoke:SMOKE,snow:SNOW,fire:FIRE};
const wind=[.45,-.18];

// groundColour(x,y) gives the colour of the ground under a wheel.
export function makeWheelDust(groundColour,seed=1){
  const n=dustLimit;
  const pos=new Float32Array(3*n),vel=new Float32Array(3*n),colour=new Float32Array(3*n);
  const age=new Float32Array(n),life=new Float32Array(n),size=new Float32Array(2*n),alpha=new Float32Array(n),floor=new Float32Array(n);
  const kind=new Uint8Array(n);
  const records=new Float32Array(n*16);
  const carry=new Float32Array(16),last=new Float32Array(12),wake=new Float32Array(8);
  let next=0,state=seed>>>0||1,primed=false;
  const rand=(a=0,b=1)=>{state^=state<<13;state^=state>>>17;state^=state<<5;return a+(b-a)*((state>>>0)/4294967296)};

  function spawn(type,x,y,z,vx,vy,vz,rgb,strength,scale=1){
    const i=next;next=(next+1)%n;
    const k=kinds[type];
    pos[3*i]=x;pos[3*i+1]=y;pos[3*i+2]=z;
    vel[3*i]=vx;vel[3*i+1]=vy;vel[3*i+2]=vz;
    colour.set(rgb,3*i);
    age[i]=0;life[i]=rand(...k.life);kind[i]=type;floor[i]=z-.12;
    const grow=type===DUST||type===SMOKE?.75+.5*strength:1;
    size[2*i]=k.size[0]*rand(.8,1.2)*scale;size[2*i+1]=k.size[1]*rand(.75,1.25)*grow*scale;
    // Clouds stay below the renderer's surface threshold (.32): they blend softly and never hide what is behind them.
    // So does foam: many soft flecks add up to white water, and none has a hard rim.
    alpha[i]=Math.min(type===DUST||type===SMOKE||type===FIRE||type===WASH||type===FOAM?.30:1,k.alpha*rand(.8,1.12)*Math.min(1,type>=SPRAY?.3+.7*strength:.55+.45*strength));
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
      if(!(car.load[i]>0))continue;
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
  // water under it). level(x,y) is the height of the water's surface.
  //   stern: foam off both quarters and the propeller's wash, spreading into the V of the wake
  //   bow:   sheets of spray thrown out and up where the hull meets the water, further aft
  //          and wider as it climbs onto the plane; a burst when it slams or digs into a wave
  function emitWake(car,dt,level){
    if(!(dt>0))return;
    const f=car.frame,rx=f[0],ry=f[1],fx=f[3],fy=f[4];
    if(!car.afloat){
      // Wading: each wheel throws water aside and up.
      const depth=car.wade??0,speed=Math.hypot(car.vx,car.vy);
      if(depth<.04||speed<.8)return;
      const rate=Math.min(1,depth/.3)*Math.min(90,6*speed);
      let due=wake[7]+rate*dt;
      while(due>=1){
        due-=1;
        const side=rand()<.5?-1:1,q=place(car,side*.85,rand()<.6?1.25:-1.25),x=q[0],y=q[1],out=side*rand(.8,2.4)*(.4+.06*speed);
        spawn(rand()<.5?SPRAY:WASH,x,y,level(x,y)+.08,car.vx*.5+rx*out,car.vy*.5+ry*out,rand(1.2,2.6)+.07*speed,white,Math.min(1,speed/10));
      }
      wake[7]=due;
      return;
    }
    const vf=car.vx*fx+car.vy*fy,speed=Math.abs(vf),plane=car.plane??0,go=Math.min(1,speed/3);
    const run=Math.min(1.4,speed/12),broad=.7+.05*speed;
    // The stern: both quarters and the wash between them.
    for(let k=0;k<3;k++){
      const rate=k<2?go*(8+4*speed):go*(16+6*speed)+14*Math.abs(car.throttle??0);
      let due=wake[k]+rate*dt;
      while(due>=1){
        due-=1;
        const side=k===0?-1:k===1?1:0,q=place(car,side*.78+rand(-.12,.12)*(k<2?1:5),(vf<0?2.6:-2.7)+rand(-.25,.25)),x=q[0],y=q[1];
        const out=side*(.5+.075*speed)+rand(-.3,.3),carryOn=k<2?.10:.04;
        spawn(FOAM,x,y,level(x,y)+.04,car.vx*carryOn+rx*out,car.vy*carryOn+ry*out,0,foamWhite,run,(k<2?.75:1)*broad);
        // On the plane the propeller throws white water up behind the transom.
        if(k===2&&plane>.3&&rand()<.45*plane)
          spawn(WASH,x,y,level(x,y)+.10,car.vx*.35+rand(-.6,.6),car.vy*.35+rand(-.6,.6),rand(1.2,2.6),white,run,1.2);
      }
      wake[k]=due;
    }
    // The bow: where the hull meets the water, on both sides.
    const entry=2.25-1.55*plane,wide=.34+.42*plane,throwRate=Math.max(0,speed-1.2);
    for(let k=0;k<2;k++){
      const side=k?1:-1;
      let due=wake[3+k]+(11*throwRate+90*(car.bowDip??0)*go)*dt;
      while(due>=1){
        due-=1;
        const q=place(car,side*(wide+rand(-.08,.08)),entry+rand(-.5,.35)),x=q[0],y=q[1],out=side*rand(.7,1.5)*(1+.20*speed);
        const pick=rand(),type=pick<.25?SPRAY:pick<.85?WASH:FOAM,keep=type===FOAM?.12:rand(.45,.7);
        spawn(type,x,y,level(x,y)+(type===FOAM?.04:.10),car.vx*keep+rx*out,car.vy*keep+ry*out,
          type===FOAM?0:rand(.4,1.0)*(.7+.13*speed),type===FOAM?foamWhite:white,run);
      }
      wake[3+k]=due;
    }
    // Falling off a wave, or dropping into the sea: a burst of white water all round the bow.
    const slam=car.slam??0;
    if(slam>.05){
      const count=Math.round(18+70*slam);
      for(let k=0;k<count;k++){
        const a=rand(-2.2,2.2),r=rand(.5,1.1),q=place(car,Math.sin(a)*r,.9+1.5*Math.cos(a)*r),x=q[0],y=q[1];
        const out=rand(1.5,4.5)*(.5+slam),type=k%4===3?WASH:k%4===2?FOAM:SPRAY;
        spawn(type,x,y,level(x,y)+.06,car.vx*.5+(rx*Math.sin(a)+fx*Math.cos(a))*out,car.vy*.5+(ry*Math.sin(a)+fy*Math.cos(a))*out,
          type===FOAM?0:rand(1.5,4.5)*(.5+slam),type===FOAM?foamWhite:white,1,type===SPRAY?1:1.3);
      }
      car.slam=0;
    }
    // At rest the swell laps against the hull.
    if(speed<1.2){
      let due=wake[6]+3*dt;
      while(due>=1){
        due-=1;
        const side=rand()<.5?-1:1,q=place(car,side*rand(.8,1.05),rand(-2.5,2.2)),x=q[0],y=q[1];
        spawn(FOAM,x,y,level(x,y)+.04,rx*side*.15,ry*side*.15,0,foamWhite,.2,.7);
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
        const damp=Math.exp(-kinds[FOAM].drag*dt);
        vel[3*i]*=damp;vel[3*i+1]*=damp;
        pos[3*i]+=vel[3*i]*dt;pos[3*i+1]+=vel[3*i+1]*dt;pos[3*i+2]=level(pos[3*i],pos[3*i+1])+.04;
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
          if(level&&(kind[i]===WASH||(i&3)===0)){
            const r=size[2*i]+(size[2*i+1]-size[2*i])*Math.min(1,age[i]/life[i]);
            alpha[i]=Math.min(.30,alpha[i]*1.4);
            kind[i]=FOAM;age[i]=.03;life[i]=rand(.8,1.6);size[2*i]=Math.max(.08,r);size[2*i+1]=size[2*i]*rand(1.2,1.7);
            vel[3*i+2]=0;vel[3*i]*=.4;vel[3*i+1]*=.4;colour.set(foamWhite,3*i);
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
      const water=kind[i]===FOAM;
      records[o+4]=r;records[o+5]=r;records[o+6]=kind[i]===FOAM?.03+.2*r:r*(kind[i]===DUST?.7:.85);records[o+7]=0;
      records[o+8]=1;records[o+9]=0;records[o+10]=0;records[o+11]=0;
      records[o+12]=colour[3*i]*cool;records[o+13]=colour[3*i+1]*cool*cool;records[o+14]=colour[3*i+2]*cool*cool;records[o+15]=water?waterMaterial:M.wheelDust;
    }
    return {count,records};
  }
  // Particles of other effects (a meteor): kind by name, size times `scale`.
  const burst=(name,x,y,z,vx,vy,vz,rgb,strength=1,scale=1)=>spawn(kindNames[name],x,y,z,vx,vy,vz,rgb,strength,scale);
  return {emit,emitWake,step,pack,burst,clear:()=>{age.fill(0);life.fill(0);wake.fill(0);primed=false}};
}
