// What grows and lies along the inland waters (waters.js): reed belts and bulrushes in the
// shallows, water lilies in the quiet bays of the lake, sedge on the wet margin, willow
// thickets, willows, cottonwoods, poplars and alders on the flood plain, driftwood and
// pebbles on the bars, boulders in the stream and on the rock shores, and the fall of the
// Arroyo del Salto. Trees are instances of templates modelled 10 m tall, small plants of
// templates at their natural size (they bend under the car like the other small plants).
import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';
import {barkGrain,treeLods} from './foliage.js';
import {alder,cattails,cottonGrass,lichenStone,sedgeTussock} from './birch-flora.js';
import {noise} from './biomes.js';
import {smooth} from './regions.js';
import {valleyOpening} from './granite-valley.js';
import {inlandWater,shoreAt,waterPlan,waterRegions} from './waters.js';
import {bridgeDeck,decks} from './bridges.js';
import {makeBankHabitat} from './bank-habitat.js';
import {boundaryField} from './water-boundary.js';
import {due} from './engine/steps.js';

const H=10,leafy=15,mass=100;
const colours=list=>list.map(rgb);
const polar=(p,a,r,h=0)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+h];
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

// ---- Trees (10 m tall) -------------------------------------------------------------------
// A poplar of the river bank. Broad: the cottonwood of the flood plain, a short trunk that
// forks into heavy limbs under a wide, bright crown. Column: the slender poplar of the rows.
function poplar(seed,column=false){
  const rand=random(seed),cloud=new Cloud(3200);
  const bark=rgb(column?'6f6a5c':'8a8172'),fissure=rgb('3d382f');
  const palette=colours(column?['28461f','33572a','426b30','55803a','7c9a48']:['36591f','456e27','5a8530','76a03c','9cb955']);
  const fork=column?9.2:rand(2.2,3.0),R=column?1.15:rand(3.7,4.3);
  const crownFrom=column?1.3:fork*.95,crownTo=H;
  const crownR=z=>{
    const t=clamp((z-crownFrom)/(crownTo-crownFrom),0,1);
    return column?R*Math.pow(Math.sin(Math.PI*(.06+.9*t)),.45):R*Math.pow(Math.sin(Math.PI*(.12+.86*t)),.62);
  };
  const lean=rand(-.25,.25),leanA=rand(0,TAU),axis=z=>[Math.cos(leanA)*lean*(z/H)**1.4,Math.sin(leanA)*lean*(z/H)**1.4,z];
  const girth=column?.17:.3;
  for(let i=0;i<Math.ceil(fork/.8);i++)cloud.stroke(axis(i*.8-(i?0:.2)),axis(Math.min(fork,(i+1)*.8)),girth*(1-.035*i),shade(bark,rand(.88,1.06)),.99);
  // The limbs: heavy and spreading in the cottonwood, steep in the column.
  const limbs=[];
  for(let k=0;k<(column?0:4);k++){
    const a=k*TAU/4+rand(-.5,.5),out=rand(.42,.7),top=polar(axis(fork),a,R*out,rand(3.4,5.2)),mid=lerp(axis(fork),top,.5);
    mid[2]+=.5;limbs.push([axis(fork),mid,top]);
    cloud.stroke(axis(fork-.1),mid,girth*.55,shade(bark,rand(.88,1.05)),.99);cloud.stroke(mid,top,girth*.34,shade(bark,rand(.9,1.08)),.98);
  }
  const masses=column?12:17;
  for(let i=0;i<masses;i++){
    const z=crownFrom+(crownTo-crownFrom)*(column?(i+.5)/masses:rand(.22,.9)),a=rand(0,TAU),r=crownR(z)*(column?.12:.52);
    cloud.add(Math.cos(a)*r,Math.sin(a)*r,z,crownR(z)*(column?.82:.5),crownR(z)*(column?.78:.46),column?.62:1.05,shade(palette[1+i%3],rand(.86,1.06)),a,.86,8,0,0,mass);
  }
  const coarse=cloud.count;
  const clusters=[];
  const branch=(start,a,rise,L,w)=>{
    const end=[start[0]+Math.cos(a)*Math.cos(rise)*L,start[1]+Math.sin(a)*Math.cos(rise)*L,start[2]+Math.sin(rise)*L];
    cloud.stroke(start,end,w,shade(bark,rand(.85,1.05)),.97);
    for(let k=0;k<(column?7:9);k++)clusters.push(polar(lerp(start,end,rand(.3,1)),rand(0,TAU),rand(.1,column?.4:.65),rand(-.3,.4)));
  };
  if(column)for(let i=0;i<26;i++){
    const z=crownFrom+(crownTo-crownFrom-.6)*(i+rand(.1,.9))/26;
    branch(axis(z),i*2.39996+rand(-.3,.3),rand(.9,1.25),crownR(z)*rand(1.0,1.5),.035);
  }else for(const [a0,mid,top] of limbs)for(let i=0;i<9;i++){
    const f=(i+rand(.2,.8))/9,start=f<.5?lerp(a0,mid,f*2):lerp(mid,top,f*2-1);
    branch(start,rand(0,TAU),rand(.1,.7),rand(1.0,2.1),.05*(1-.4*f));
  }
  for(const p of clusters){
    const out=clamp(Math.hypot(p[0],p[1])/R,0,1),high=clamp((p[2]-crownFrom)/(crownTo-crownFrom),0,1);
    const e=clamp(.25+.35*out+.3*high+rand(-.2,.2),0,.999);
    const c=shade(palette[Math.floor(e*palette.length)],rand(.86,1.1)),s=rand(.14,.22);
    cloud.add(...p,s,s*.82,s*.6,c,rand(0,TAU),.93,8,rand(-.3,.3),rand(-.3,.3),leafy);
  }
  for(const p of clusters)for(let n=0;n<2;n++){
    const q=polar(p,rand(0,TAU),rand(.08,.26),rand(-.14,.1));
    cloud.add(...q,.065,.055,.011,shade(palette[1+Math.floor(rand(0,4))],rand(.85,1.2)),rand(0,TAU),.94,8,rand(-1,1),rand(-1,1),leafy);
  }
  barkGrain(cloud,axis(0),axis(Math.min(fork,3.2)),girth*.86,rand,shade(bark,1.12),fissure,column?7:9);
  return treeLods(cloud,coarse);
}
// A willow: a short leaning trunk, arching limbs and curtains of slender leaves that hang
// almost to the water.
function willow(seed){
  const rand=random(seed),cloud=new Cloud(3600),bark=rgb('5e5648'),fissure=rgb('2f2a22');
  const palette=colours(['4a5c2a','5d7333','748a3e','90a24e','aeb866']);
  const fork=rand(1.6,2.3),R=rand(3.6,4.4),top=rand(8.6,9.8),leanA=rand(0,TAU),lean=rand(.3,.9);
  const axis=z=>[Math.cos(leanA)*lean*(z/fork)*.5,Math.sin(leanA)*lean*(z/fork)*.5,z];
  for(let i=0;i<3;i++)cloud.stroke(axis(i*fork/3-(i?0:.2)),axis((i+1)*fork/3),.3*(1-.06*i),shade(bark,rand(.88,1.05)),.99);
  // The dome of the crown: its shell at azimuth a and elevation e.
  const centre=[axis(fork)[0],axis(fork)[1],top-R*.92];
  const shell=(a,e,f=1)=>[centre[0]+Math.cos(a)*Math.cos(e)*R*f,centre[1]+Math.sin(a)*Math.cos(e)*R*f,centre[2]+Math.sin(e)*R*.92*f];
  const limbs=[];
  for(let k=0;k<5;k++){
    const a=k*TAU/5+rand(-.4,.4),e=rand(.5,1.1),end=shell(a,e,.78),mid=lerp(axis(fork),end,.55);
    mid[2]+=.7;limbs.push([a,mid,end]);
    cloud.stroke(axis(fork-.1),mid,.17,shade(bark,rand(.88,1.05)),.99);cloud.stroke(mid,end,.1,shade(bark,rand(.9,1.06)),.98);
  }
  for(let i=0;i<18;i++){
    const a=rand(0,TAU),e=rand(-.25,1.2),p=shell(a,e,.62);
    cloud.add(...p,R*.42,R*.38,R*.34,shade(palette[1+i%3],rand(.84,1.04)),a,.84,8,0,0,mass);
  }
  // The skirt: broad hanging masses that make the weeping outline from afar.
  for(let i=0;i<10;i++){
    const a=i*TAU/10+rand(-.2,.2),p=shell(a,-.1,.96);
    cloud.add(p[0],p[1],p[2]-1.5,R*.2,R*.26,1.7,shade(palette[2+i%2],rand(.84,1.04)),a+TAU/4,.78,8,0,0,mass);
  }
  const coarse=cloud.count;
  // Arching twigs on the dome, and from each a strand of leaves hanging straight down.
  for(let i=0;i<150;i++){
    const a=rand(0,TAU),e=Math.asin(rand(-.15,.97)),from=shell(a,e,rand(.55,.8)),to=shell(a+rand(-.2,.2),e-rand(.05,.3),rand(.94,1.04));
    if(i%3===0)cloud.stroke(from,to,.022,shade(bark,rand(.9,1.15)),.95);
    const length=Math.min(to[2]-rand(.9,2.2),rand(1.6,4.6)),pieces=Math.max(3,Math.round(length/.42));
    const sway=rand(0,TAU),drift=rand(.0,.12);
    for(let k=0;k<pieces;k++){
      const f=(k+.5)/pieces,z=to[2]-f*length;
      const x=to[0]+Math.cos(sway)*drift*f*length,y=to[1]+Math.sin(sway)*drift*f*length;
      const tone=clamp(.2+.5*f+rand(-.2,.25),0,.999);
      cloud.add(x,y,z,rand(.07,.11),rand(.05,.08),length/pieces*.62,shade(palette[Math.floor(tone*palette.length)],rand(.86,1.1)),rand(0,TAU),.9,8,rand(-.08,.08),rand(-.08,.08),leafy);
      if(k%2===0)cloud.add(x+rand(-.1,.1),y+rand(-.1,.1),z+rand(-.15,.15),.05,.014,.13,shade(palette[2+Math.floor(rand(0,3))],rand(.9,1.2)),rand(0,TAU),.93,8,rand(-.4,.4),rand(-.4,.4),leafy);
    }
  }
  for(let i=0;i<130;i++){
    const p=shell(rand(0,TAU),Math.asin(rand(.1,1)),rand(.7,1)),s=rand(.14,.22);
    cloud.add(...p,s,s*.7,s*.5,shade(palette[1+Math.floor(rand(0,4))],rand(.86,1.1)),rand(0,TAU),.92,8,rand(-.4,.4),rand(-.4,.4),leafy);
  }
  barkGrain(cloud,axis(0),axis(fork),.27,rand,shade(bark,1.12),fissure,9);
  return treeLods(cloud,coarse);
}

// ---- Small plants and things at their natural size -----------------------------------------
// The far silhouette comes first; nearby it shrinks to a faint core under the detail.
function small(seed,far,near,solid=false){
  const cloud=new Cloud(400),rand=random(seed);
  far(cloud,rand);
  const coarse=cloud.count;
  if(!solid)for(let i=0;i<coarse;i++){
    const k=i*15;
    for(const j of [3,4,5])cloud.data[k+j]*=.5;
    cloud.data[k+10]*=.6;
  }
  near(cloud,rand);
  return {cloud,coarse};
}
// Exposed sediment. Thin curved blades and branching stems keep the
// change of species legible at the same distance as the cattails.
function bankGrass(seed){
  const straw=colours(['907342','b18b4b','938144','ba9d5a','877e42']);
  return small(seed,cloud=>{
    cloud.add(0,0,.2,.24,.21,.23,straw[0],0,.55);
  },(cloud,rand)=>{
    for(let i=0;i<58;i++){
      const a=i*2.4+rand(-.25,.25),stem=i%5===0;
      const foot=polar([0,0,-.045],a,rand(0,.14));
      const h=stem?rand(.62,1.08):rand(.25,.68),r=stem?rand(.08,.22):rand(.13,.41);
      const mid=polar(foot,a,r*.29,h*.63),tip=polar(foot,a,r,h-(stem?0:r*.56));
      const c=straw[i%straw.length];
      cloud.stroke(foot,mid,.012,shade(c,rand(.46,.78)),.98,leafy,.006);
      cloud.stroke(mid,tip,.008,shade(c,rand(.75,1.05)),.95,leafy,.004);
      if(stem){
        const head=polar(tip,a,.045,.11);
        cloud.stroke(tip,head,.009,shade(c,1.16),.9);
        for(let j=0;j<4;j++){
          const base=lerp(tip,head,j*.22);
          cloud.stroke(base,polar(base,a+j*2.4,.022,.055),.005,shade(c,1.21),.89);
        }
      }
    }
  });
}
function bankShrub(seed){
  const leaves=colours(['777935','83854d','999553','636931','a19b5e']),wood=rgb('705034');
  return small(seed,cloud=>{
    cloud.add(0,0,.33,.41,.42,.3,leaves[0],0,.58);
  },(cloud,rand)=>{
    for(let i=0;i<13;i++){
      const a=i*2.4,base=polar([0,0,-.055],a,.06),joint=polar(base,a,rand(.09,.24),rand(.18,.36));
      cloud.stroke(base,joint,.017,shade(wood,.76),.98);
      for(let j=-1;j<=1;j++){
        const tip=polar(joint,a+j*.76,rand(.08,.34),rand(.12,.41));
        cloud.stroke(joint,tip,.009,wood,.96);
        for(let k=0;k<6;k++){
          const b=a+k*2.4,p=lerp(joint,tip,.36+k*.128);
          cloud.stroke(p,polar(p,b,rand(.055,.105),rand(.01,.07)),.021,
            shade(leaves[(i+k)%5],rand(.73,1.06)),.97,leafy,.008);
        }
      }
    }
  });
}

// Common reed in summer: green canes with long leaves and brown plumes, 2 to 3 m.
function reedStand(seed){
  const stem=colours(['5f7a36','6f8a3e','86994a','a3a85a','8c8f4c']),plume=colours(['6a5440','7c644a','94785a']);
  return small(seed,(cloud,rand)=>{
    cloud.add(0,0,1.0,.42,.4,1.0,shade(stem[1],.8),0,.6);
    cloud.add(0,0,2.25,.4,.36,.3,shade(plume[1],.95),0,.55);
  },(cloud,rand)=>{
    for(let i=0;i<30;i++){
      const a=rand(0,TAU),r=.5*Math.sqrt(rand(0,1)),foot=[Math.cos(a)*r,Math.sin(a)*r,0],h=rand(1.7,2.8),lean=rand(.05,.3);
      const top=polar(foot,rand(0,TAU),lean,h),c=stem[Math.floor(rand(0,5))];
      cloud.stroke(foot,lerp(foot,top,.5),.011,shade(c,rand(.8,1)),.96);cloud.stroke(lerp(foot,top,.5),top,.008,shade(c,rand(.9,1.15)),.95);
      for(let k=0;k<3;k++){
        const at=lerp(foot,top,rand(.25,.85)),b=rand(0,TAU);
        cloud.stroke(at,polar(at,b,rand(.25,.45),rand(-.12,.18)),.016,shade(c,rand(.85,1.15)),.93,leafy,.004);
      }
      if(i%2===0)cloud.add(top[0],top[1],top[2]+.13,.045,.06,.17,shade(plume[Math.floor(rand(0,3))],rand(.9,1.15)),rand(0,TAU),.9);
    }
  });
}
// A thicket of narrow-leaved willow: wands of 2 to 3.5 m in a clump.
function thicket(seed){
  const wand=colours(['6a5a3a','7a6240','7c5a3c']),leaf=colours(['566b30','6b803a','84964a','a0aa5c']);
  return small(seed,(cloud,rand)=>{
    cloud.add(0,0,1.5,.95,.9,1.25,shade(leaf[1],.82),0,.72,8,0,0,mass);
    cloud.add(.3,-.2,2.5,.6,.55,.7,shade(leaf[2],.9),0,.66,8,0,0,mass);
  },(cloud,rand)=>{
    for(let i=0;i<22;i++){
      const a=rand(0,TAU),foot=polar([0,0,0],a,rand(0,.4)),h=rand(1.8,3.4),top=polar(foot,a+rand(-.5,.5),rand(.3,1.1),h),c=wand[Math.floor(rand(0,3))];
      cloud.stroke(foot,lerp(foot,top,.5),.018,shade(c,rand(.85,1.05)),.97);cloud.stroke(lerp(foot,top,.5),top,.011,shade(c,rand(.9,1.1)),.96);
      for(let k=0;k<9;k++){
        const at=lerp(foot,top,rand(.3,1)),b=rand(0,TAU);
        cloud.add(at[0]+Math.cos(b)*.09,at[1]+Math.sin(b)*.09,at[2],.1,.022,.012,shade(leaf[Math.floor(rand(0,4))],rand(.85,1.15)),b,.93,8,rand(-.6,.6),rand(-.6,.6),leafy);
      }
    }
  });
}
// Water lilies: a raft of pads lying on the water, some turned up at the rim, two flowers.
function lilyRaft(seed){
  const pad=colours(['2f5e2c','3b6e31','4a7c36','5b8a3c','6e4d2c']);
  return small(seed,(cloud,rand)=>{
    cloud.pads=[];
    for(let i=0;i<16;i++){
      const a=rand(0,TAU),r=1.5*Math.sqrt(rand(0,1)),s=rand(.11,.2);
      cloud.pads.push([Math.cos(a)*r,Math.sin(a)*r,s]);
      cloud.add(Math.cos(a)*r,Math.sin(a)*r,.012,s,s*.94,.006,shade(pad[Math.floor(rand(0,5))],rand(.82,1.06)),rand(0,TAU),.97);
    }
  },(cloud,rand)=>{
    // The slit of each pad and a paler vein star.
    for(const [x,y,s] of cloud.pads){
      const a=rand(0,TAU);
      cloud.add(x+Math.cos(a)*s*.5,y+Math.sin(a)*s*.5,.018,s*.5,s*.07,.004,rgb('16281a'),a,.92);
      cloud.add(x,y,.019,s*.55,s*.5,.003,shade(pad[3],1.08),a,.35);
    }
    for(const n of [0,5]){
      const [x,y]=cloud.pads[n];
      for(let ring=0;ring<2;ring++)for(let k=0;k<8;k++){
        const a=k*TAU/8+ring*.4,r=.05-.022*ring;
        cloud.add(x+Math.cos(a)*r,y+Math.sin(a)*r,.045+.02*ring,.04-.012*ring,.017,.012,rgb(n?'f3c9d2':'f7f3ea'),a,.97,8,Math.cos(a)*.5,Math.sin(a)*.5);
      }
      cloud.add(x,y,.075,.016,.016,.012,rgb('e9bf3c'),0,.97);
    }
    delete cloud.pads;
  },true);
}
// Driftwood: a bleached trunk with the stubs of its branches and a fan of roots.
function driftwood(seed){
  // Weathered, silver-grey wood: dark enough to stay wood in full sun.
  const grey=colours(['8d8575','7a7364','9b9484','57524a']);
  return small(seed,(cloud,rand)=>{
    cloud.add(0,0,.09,1.6,.06,.05,shade(grey[1],.9),0,.9);
  },(cloud,rand)=>{
    const L=rand(1.7,2.6),n=26;
    // The trunk in closely overlapping pieces, tapering, a little crooked.
    const axis=t=>[-L+2*L*t,.08*Math.sin(t*5),.1+.03*Math.sin(t*3+1)];
    for(let i=0;i<n;i++){
      const t=i/n,r=.055*(1-.4*t);
      cloud.stroke(axis(Math.max(0,t-.03)),axis(Math.min(1,t+.09)),r,shade(grey[Math.floor(rand(0,3))],rand(.92,1.06)),.995,32);
      // Long grey grain and dark checks along it.
      for(let k=0;k<2;k++){
        const a=rand(.3,2.8),o=[0,Math.cos(a)*r*1.5,Math.sin(a)*r*1.5],p0=axis(t),p1=axis(Math.min(1,t+.08));
        cloud.stroke(p0.map((v,q)=>v+o[q]),p1.map((v,q)=>v+o[q]),.012,shade(grey[3],rand(.5,.8)),.92,0,.006);
      }
    }
    for(let i=0;i<5;i++){
      const at=[rand(-L*.6,L*.9),0,.12],a=rand(0,TAU);
      cloud.stroke(at,[at[0]+rand(-.2,.2),Math.cos(a)*rand(.2,.5),.13+Math.abs(Math.sin(a))*rand(.15,.5)],.02,shade(grey[0],rand(.85,1.05)),.98,32);
    }
    for(let i=0;i<7;i++){
      const a=i*TAU/7+rand(-.3,.3);
      cloud.stroke([-L,0,.11],[-L-rand(.1,.3),Math.cos(a)*rand(.15,.4),.11+Math.sin(a)*rand(.12,.36)],.024,shade(grey[2],rand(.8,1.02)),.98,32);
    }
  });
}

// ---- The fall of the Arroyo del Salto ------------------------------------------------------
// From the lip to the pool: wet rock, a translucent sheet, falling rivulets, the spray that
// rises from the foot and the foam on the pool.
const mix3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
function addFall(land,lip,foot,width){
  const rnd=random(77531),dx=foot[0]-lip[0],dy=foot[1]-lip[1],run=Math.hypot(dx,dy),out=[dx/run,dy/run],side=[-out[1],out[0]];
  const angle=Math.atan2(side[1],side[0]),height=lip[2]-foot[2];
  const silver=rgb('e9f4f6'),white=rgb('fffdfa'),ice=rgb('bddae2'),mist=rgb('e4edf0'),wet=rgb('5a5c55'),dry=rgb('8a8578'),foam=rgb('d8e6e9');
  // The water leaves the lip and falls in a parabola that lands at the foot.
  const at=t=>{const f=1-t,fall=f*f;return [lip[0]+out[0]*run*(.25+.75*f),lip[1]+out[1]*run*(.25+.75*f),lip[2]-height*fall]};
  const place=(t,lateral,forward)=>{const p=at(t);return [p[0]+side[0]*lateral+out[0]*forward,p[1]+side[1]*lateral+out[1]*forward,p[2]]};
  // The ledge behind the water: beds of rock from the pool to the lip and well beside it, wet
  // and dark behind the fall, drier and lighter to the sides, each bed a little proud or back.
  const beds=Math.ceil((height+.8)/.26);
  for(let i=0;i<beds;i++){
    const z=foot[2]-.5+i*.26,t=clamp((z-foot[2])/height,0,1),step=rnd(-.12,.16);
    for(let lateral=-width*2.6;lateral<=width*2.6;lateral+=.42){
      const beside=clamp((Math.abs(lateral)-width*.7)/(width*1.6),0,1),back=run*(.02+.2*(1-t))+step+.5*beside*beside+rnd(-.05,.05);
      if(rnd(0,1)<.5*beside*beside)continue;
      land.add(lip[0]+out[0]*back+side[0]*lateral,lip[1]+out[1]*back+side[1]*lateral,z+rnd(-.03,.03),rnd(.3,.5),rnd(.2,.3),rnd(.11,.16),
        shade(mix3(wet,dry,beside),(.86+.2*Math.sin(i*2.3))*rnd(.9,1.08)),angle+rnd(-.08,.08),.97,8,0,0,32);
    }
  }
  // The water: a closed veil of wide overlapping pieces, lighter and darker in long vertical
  // bands, and fine threads of white falling in front of it.
  const stations=Math.ceil(height/.16);
  for(let i=0;i<=stations;i++){
    const t=i/stations,p0=at(Math.max(0,t-.02)),p1=at(Math.min(1,t+.02)),dz=Math.max(.01,p1[2]-p0[2]);
    const gx=-(p1[0]-p0[0])/dz,gy=-(p1[1]-p0[1])/dz,w=width*(.5+.14*(1-t));
    for(let j=-4;j<=4;j++){
      const edge=1-Math.abs(j)/5,[x,y,z]=place(t,j*w/4+.05*Math.sin(t*7+j*1.7),.02*Math.cos(j+t*8));
      land.add(x,y,z,w*.2,.09,.3,shade(j%3===0?ice:silver,.86+.1*edge+.08*Math.sin(j*3.1)+.03*Math.sin(t*23+j)),angle,.52+edge*.3,8,gx,gy,42);
    }
    for(let j=0;j<9;j++){
      const [x,y,z]=place(t,(j-4)*w*.235+.07*Math.sin(j*5.7+t*11),.07+.03*Math.sin(t*19+j));
      const phase=((1-t)*height/(4.7+j*.19)+j*.237)%1;
      land.add(x,y,z,rnd(.035,.06),rnd(.03,.05),rnd(.2,.36),shade(j%4===0?ice:white,rnd(.94,1.03)),angle,rnd(.7,.92),8,gx,gy,40+phase);
    }
  }
  // Spray at the foot and the foam it leaves on the pool.
  for(let i=0;i<260;i++){
    const a=rnd(0,TAU),r=rnd(0,1),size=rnd(.1,.3)*(1+.4*r);
    land.add(foot[0]+Math.cos(a)*r*width*.8,foot[1]+Math.sin(a)*r*width*.8,foot[2]+.1+(1-r)*rnd(.1,1.2),size*1.3,size,size*rnd(.7,1.2),
      shade(mist,rnd(.89,1.04)),a,rnd(.16,.42)*(1-.4*r),8,0,0,41+rnd(0,.9999));
  }
  for(let i=0;i<110;i++){
    const a=rnd(0,TAU),r=Math.sqrt(rnd(0,1));
    land.add(foot[0]+out[0]*.6+Math.cos(a)*r*width*1.1,foot[1]+out[1]*.6+Math.sin(a)*r*width*1.1,foot[2]+.03+rnd(0,.08),rnd(.12,.34),rnd(.09,.26),rnd(.03,.08),
      shade(foam,clamp(1.05-.23*r+rnd(-.08,.06),.72,1.1)),a,.74,8,0,0,42);
  }
}

// ---- Placement ------------------------------------------------------------------------------
// works: {forest, models, slopes, elevation, solid, shade}
export function* addBankLife(land,route,works){
  const {forest,models:wild,slopes,elevation,solid}=works,rand=random(0x51a7e);
  const before=land.count,push=template=>forest.models.push(template)-1;
  const index={
    cottonwood:[0,1,2].map(i=>push(poplar(4101+i*31))),poplar:[0,1].map(i=>push(poplar(4201+i*31,true))),
    willow:[0,1,2].map(i=>push(willow(4301+i*31))),alder:[0,1].map(i=>push(alder(4401+i*31,i+1))),
    reeds:[0,1,2].map(i=>push(reedStand(4501+i))),cattail:[0,1].map(i=>push(cattails(4511+i))),sedge:[0,1].map(i=>push(sedgeTussock(4521+i))),
    cotton:[push(cottonGrass(4531))],thicket:[0,1].map(i=>push(thicket(4541+i))),lilies:[0,1,2].map(i=>push(lilyRaft(4551+i))),
    driftwood:[0,1,2].map(i=>push(driftwood(4561+i))),stone:[0,1].map(i=>push(lichenStone(4571+i)))};
  for(const name of ['boulderRed','boulderGranite','boulderSnow','outcropRed','outcropGranite','outcropSnow','snag','fallenSpruce','spruce',
    'fir','spruceWorn','spruceYoung','dryShrub','goldGrass','duneGrass','fern','daisies','bluebells','lavender']){if(due())yield;if(wild[name])index[name]=wild[name];}
  route.aquatics={reeds:index.reeds,cattail:index.cattail,lilies:index.lilies,sedge:index.sedge,
    dryShrub:[0,1].map(i=>push(bankShrub(4631+i))),goldGrass:[0,1,2].map(i=>push(bankGrass(4641+i)))};
  const habitat=route.bankHabitat=makeBankHabitat(),succession=random(0xbb17);
  let region;
  index.palm=forest.index?.palmFan??[];
  const yielding=new Set(['reeds','cattail','sedge','cotton','thicket','goldGrass','duneGrass','fern','daisies','bluebells','lavender','dryShrub','spruceYoung']);
  const treeShape={cottonwood:[.42,.14],poplar:[.13,.1],willow:[.44,.16],alder:[.23,.1],spruce:[.22,.1],fir:[.2,.1],spruceWorn:[.2,.1],snag:[.1,.09],palm:[.2,.09]};
  const under=forest.understory??(forest.understory=[]);
  const grade=(x,y)=>{const [gx,gy]=slopes(x,y);return Math.round(clamp(gx,-1.27,1.27)*100)+128+256*(Math.round(clamp(gy,-1.27,1.27)*100)+128)};
  const roadEdge=route.pavementDistance;
  // Built places keep clear: decks and landings with a margin, slips and fords, the fall.
  const built=(x,y,margin)=>{
    if(bridgeDeck(x,y,margin)!==null)return true;
    for(const d of decks)if(d.kind==='jetty'&&Math.hypot(x-d.a[0],y-d.a[1])<16+margin)return true;
    for(const s of waterPlan.spots)if(s.kind!=='beach'&&Math.hypot(x-s.x,y-s.y)<s.r*.7+margin)return true;
    return false;
  };
  const placed=new Map(),darts=(x,y)=>Math.floor(x/10)*65536+Math.floor(y/10);
  const crowded=(x,y,gap)=>{
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const t of placed.get(darts(x+10*i,y+10*j))||[])if(Math.hypot(t[0]-x,t[1]-y)<(gap+t[2])*.5)return true;
    return false;
  };
  // One of each kind near a fixed place, for the picture checks.
  const anchors={reeds:[-600,-1045],lilies:[-560,-1090],thicket:[-80,-1150],driftwood:[60,-1170],willow:[-40,-1180],cottonwood:[40,-1230]};
  const stats={trees:0,plants:0,boulders:0,bankShrubs:0,bankStones:0,examples:{}},nearest={};
  const note=(kind,x,y)=>{
    const a=anchors[kind];if(!a)return;
    const d=Math.hypot(x-a[0],y-a[1]);
    if(!(d>=nearest[kind])){nearest[kind]=d;stats.examples[kind]=[+x.toFixed(1),+y.toFixed(1)]}
  };
  // The replacement shares the root position but has its own geometry
  // and a separate life cycle. Never put a dry plant at lily-pad height.
  function register(t,kind){
    const ground=route.ground(t.x,t.y),bank=habitat.register(t,kind,region,ground,succession(0,1));
    if(!bank)return;
    const woody=['willow','alder','cottonwood','poplar','thicket'].includes(kind);
    const ids=succession(0,1)<(woody?.85:.22)?route.aquatics.dryShrub:route.aquatics.goldGrass;
    if(!ids?.length)return;
    const a=succession(0,TAU);
    under.push({model:ids[Math.floor(succession(0,ids.length))],x:t.x,y:t.y,z:ground,
      scale:succession(.73,1.22),c:Math.cos(a),s:Math.sin(a),tint:-succession(.88,1.08),
      grade:grade(t.x,t.y),mirror:false,bank,successor:true,living:true});
  }
  function tree(kind,x,y,height,z=elevation(x,y)){
    if(valleyOpening(x,y))return false;
    const [crown,trunk]=treeShape[kind],gap=Math.max(2.2,crown*height*1.5);
    if(!route.plantable(x,y)||crowded(x,y,gap))return false;
    const ids=index[kind],a=rand(0,TAU);
    if(!ids?.length)return false;
    forest.trees.push({model:ids[Math.floor(rand(0,ids.length))],x,y,z:z-.05,scale:height/10,c:Math.cos(a),s:Math.sin(a),tint:rand(.9,1.08)});
    register(forest.trees.at(-1),kind);
    const k=darts(x,y);if(!placed.has(k))placed.set(k,[]);placed.get(k).push([x,y,gap]);
    solid(x,y,trunk*height/10*2.2+.06,z-.05,z+height);
    works.shade(x,y,Math.max(1.2,crown*height),z+height*.93,1);
    stats.trees++;note(kind,x,y);return true;
  }
  function plant(kind,x,y,scale,z=null){
    const ids=index[kind];
    if(!ids?.length||!route.plantable(x,y))return;
    const a=rand(0,TAU);
    under.push({model:ids[Math.floor(rand(0,ids.length))],x,y,aquatic:kind==='lilies'||kind==='reeds'||kind==='cattail',living:kind==='lilies'||yielding.has(kind),z:z??route.ground(x,y),scale,c:Math.cos(a),s:Math.sin(a),tint:rand(.86,1.1)*(yielding.has(kind)?-1:1),grade:z==null?grade(x,y):32896,mirror:false});
    register(under.at(-1),kind);
    stats.plants++;note(kind,x,y);
  }
  function boulder(kind,x,y,scale,sink=.12){
    if(roadEdge(x,y)<1.2+.6*scale||built(x,y,1+scale))return;
    plant(kind,x,y,scale,elevation(x,y)-sink*scale);
    if(scale>.75){solid(x,y,.5*scale,elevation(x,y)-sink*scale,elevation(x,y)+.6*scale);works.shade(x,y,.6*scale,elevation(x,y)+.6*scale,0)}
    stats.boulders++;
  }
  const pebbles=colours(['9a958c','b3ada2','7f7b74','c4bcae','8e8478','a89c8a','6f6c68']),redPebbles=colours(['9a6a52','b08268','8a5a48']);

  for(const [regionIndex,r] of waterRegions().entries()){if(due())yield;
    region=r;
    const tarn=regionIndex===1;
    for(let j=1;j<r.ny-1;j++){if(due())yield;for(let i=1;i<r.nx-1;i++){if(due())yield;
      const k=j*r.nx+i;
      if(r.weight[k]<.3||r.shore[k]<-46||r.shore[k]>30)continue;
      const x=r.x0+(i+rand(-.5,.5))*r.step,y=r.y0+(j+rand(-.5,.5))*r.step,dice=rand(0,1),pick=rand(0,1),size=rand(0,1);
      const s=shoreAt(x,y);
      if(!s||s.weight<.3)continue;
      const tone=tarn?1:r.tone[k],lake=tone<.08,stream=!lake&&tone<.24,river=!stream&&!lake&&tone<.5,estuary=!tarn&&tone>=.5;
      // On the outer fringe of a ravine the blended wall may be far above
      // the riverbed profile. Keep riparian plants on gentle, low banks.
      if(stream&&y> -1210){
        s.above=elevation(x,y)-s.level;
        if(s.above>4||s.above>=-.03&&Math.hypot(...slopes(x,y))>.68)continue;
      }
      const depth=-s.above,far=-s.shore,mud=s.gravel<.45&&s.rock<.3&&s.sand<.5,upland=stream&&(x<-1236||y> -1210);
      const patch=noise(x/21,y/21,61),clump=noise(x/7,y/7,62),beach=waterPlan.spots.some(q=>q.kind==='beach'&&Math.hypot(x-q.x,y-q.y)<q.r);
      if(r.sandbars&&depth<=0&&far<6&&s.above<1.6){
        // Low willow scrub in patches on the damp bank. Keep fresh bars
        // open and gather rounded stones along the gravel waterline.
        if(s.sand>.48)continue;
        if(far>.45&&s.above>.09&&dice<.5*smooth((clump-.25)/.55)){
          plant('thicket',x,y,.24+.31*size);
          stats.bankShrubs++;continue;
        }
        if(far<3.6&&pick<.16+.24*s.gravel){
          plant('stone',x,y,.38+.86*size);
          stats.bankStones++;continue;
        }
      }
      if(depth>.03){
        // In the water.
        if(depth<.6&&mud&&!beach&&(lake||river||tarn)&&patch>(lake?.4:.52)&&clump>.3&&dice<.62){
          if(pick<.78||depth>.3)plant('reeds',x,y,.85+.5*size,s.level-depth);
          else plant('cattail',x,y,.9+.5*size,s.level-depth+.02);
        }else if(lake&&depth>.45&&depth<1.9&&far>-26&&noise(x/33,y/33,63)>.6&&dice<.2)plant('lilies',x,y,.8+.6*size,s.level+.004);
        else if((stream||s.rock>.5)&&depth<.7&&dice<(upland?.07:stream?.035:.03))
          boulder(upland||tarn?(tarn?'boulderSnow':'boulderGranite'):'boulderRed',x,y,.5+1.3*size*size,.2);
        continue;
      }
      // On the bank. Pebbles of the gravel bars and stream beds, half sunk in the ground.
      if(s.gravel>.45&&s.above<.9&&!tarn){
        const [gx,gy]=slopes(x,y),n=s.above<.4?3:1;
        for(let q=0;q<n;q++){
          // (Small and pale on the sands of the estuary, where a dark stone would lie like a stain.)
          const sandy=s.sand>.4,px=x+rand(-1,1),py=y+rand(-1,1),pr=sandy?rand(.025,.06):rand(.035,.095);
          const c=sandy?pebbles[1+2*Math.floor(rand(0,3))]:rand(0,1)<.22&&!upland?redPebbles[Math.floor(rand(0,3))]:pebbles[Math.floor(rand(0,7))];
          land.add(px,py,elevation(px,py)+.012,pr*rand(1,1.5),pr,.03,shade(c,rand(.8,1.1)*(sandy?1.12:1)*(1-(sandy?.12:.3)*smooth((.12-s.above)/.12))),rand(0,TAU),.93,4,gx,gy);
        }
      }
      if(s.rock>.5&&dice<.11&&s.above<2.5){boulder(tarn?(pick<.5?'boulderSnow':'outcropSnow'):upland?(pick<.6?'boulderGranite':'outcropGranite'):pick<.6?'boulderRed':'outcropRed',x,y,.6+1.5*size*size);continue}
      if(stream&&dice<(upland?.05:.022)&&s.above<1.2){boulder(upland?'boulderGranite':'boulderRed',x,y,.45+1.1*size*size);continue}
      if(s.above<.35){
        // The wet margin.
        if(mud&&!beach&&dice<.34)plant(tarn&&pick<.4?'cotton':pick<.8?'sedge':'cattail',x,y,.8+.5*size);
        else if((s.gravel>.45||s.sand>.5)&&dice<.011)plant('driftwood',x,y,.7+.7*size);
        else if(s.rock>.3&&dice<.1)plant('stone',x,y,.6+.9*size);
        continue;
      }
      if(estuary){
        // Dune grass and tamarisk scrub above the sands, a few palms behind the beach.
        if(s.above<3&&dice<.1*(.4+patch))plant(pick<.75?'duneGrass':'dryShrub',x,y,.8+.6*size);
        else if(dice<.004&&s.above<1.2&&far<16)plant('driftwood',x,y,.8+.8*size);
        else if(dice>.9975&&s.above>.8&&s.above<3.5&&far>8)tree('palm',x,y,6+5*size);
        continue;
      }
      if(tarn){
        if(dice<.1)plant(pick<.4?'sedge':pick<.6?'cotton':pick<.85?'goldGrass':'stone',x,y,.7+.6*size);
        else if(dice>.996&&far>4)tree(pick<.6?'spruceWorn':'snag',x,y,5+5*size);
        continue;
      }
      if(upland&&y> -1210&&s.above<2.6){
        if(dice<.16)plant(pick<.4?'sedge':pick<.75?'goldGrass':'bluebells',x,y,.75+.64*size);
        else if(dice>.991&&far>2&&far<10)tree(pick<.7?'alder':'willow',x,y,4.2+5*size);
        continue;
      }
      if(upland){
        if(dice<.08)plant(pick<.6?'fern':pick<.8?'stone':'spruceYoung',x,y,.7+.7*size);
        else if(dice>.985&&far>2.5)tree(pick<.55?'spruce':pick<.85?'fir':'alder',x,y,7+9*size);
        continue;
      }
      // The flood plain of river, lake and lower stream: a green gallery in the dry country.
      const low=1-smooth((s.above-1.6)/1.6),near=1-smooth((far-14)/22),green=low*near*(.35+.65*patch);
      if(dice<.16*green)plant(pick<.3?'sedge':pick<.55?'fern':pick<.8?'goldGrass':pick<.92?'daisies':'bluebells',x,y,.8+.6*size);
      else if(dice<.16*green+.05*near*smooth((clump-.45)/.2)&&far<12&&mud)plant('thicket',x,y,.8+.5*size);
      else if(dice>1-(lake?.036:river?.055:.026)*green&&far>1.5){
        const wetFoot=far<9&&s.above<1.3;
        if(lake)tree(pick<.5&&wetFoot?'willow':pick<.62?'alder':'cottonwood',x,y,pick<.62?7+6*size:11+7*size);
        else tree(wetFoot&&pick<.55?'willow':'cottonwood',x,y,wetFoot&&pick<.55?7+5*size:11+8*size);
      }
    }}
  }
  region=waterRegions()[0];
  // The islands: alders on the Isla de los Alisos, a willow on the river island, a snag for
  // the cormorants on their rock.
  for(const bar of waterPlan.bars){if(due())yield;
    if(!bar.name)continue;
    const n=bar.name.includes('Alisos')?26:bar.name.includes('Sauce')?5:1;
    for(let i=0;i<n*6&&i<200;i++){if(due())yield;
      const a=rand(0,TAU),q=Math.sqrt(rand(0,1))*.8,c=Math.cos(bar.a),sn=Math.sin(bar.a),u=Math.cos(a)*q*bar.rx,v=Math.sin(a)*q*bar.ry;
      const x=bar.x+u*c-v*sn,y=bar.y+u*sn+v*c,w=inlandWater(x,y,elevation(x,y)),s=shoreAt(x,y);
      if(w||!s||s.above<.25)continue;
      if(n===1){
        // The cormorants' rock: a snag among boulders.
        tree('snag',x,y,5.5);
        for(let b=0;b<9;b++){if(due())yield;
          const a=rand(0,TAU),q=rand(.15,.95),bx=bar.x+Math.cos(a)*q*bar.rx*c-Math.sin(a)*q*bar.ry*sn,by=bar.y+Math.cos(a)*q*bar.rx*sn+Math.sin(a)*q*bar.ry*c;
          if(!inlandWater(bx,by,elevation(bx,by))||q>.7)boulder(b%3?'boulderRed':'outcropRed',bx,by,.6+1.1*rand(0,1)*rand(0,1),.25);
        }
        break;
      }
      tree(n>5?(i%4===3?'willow':'alder'):'willow',x,y,n>5?7+7*rand(0,1):6+4*rand(0,1));
    }
  }
  // A row of slender poplars along the lane above the Puente Viejo, as planted along Spanish rivers.
  const lane=route.roads.find(q=>q.lane?.name==='Camino de la Ribera');
  if(lane)for(let s=0;s<lane.length;s+=7.5){if(due())yield;
    const p=lane.at(s);
    if(p.x>30||p.x< -22||p.y< -1150||p.y> -1060)continue;
    for(const sideways of [-1,1]){if(due())yield;
      const x=p.x+p.nx*sideways*5.2,y=p.y+p.ny*sideways*5.2;
      if(!inlandWater(x,y,elevation(x,y)))tree('poplar',x,y,15+3*rand(0,1));
    }
  }
  // The fall, where the plan lets the stream drop (the two points 4 m apart in height).
  const c=waterPlan.stream;let lipAt=-1;
  for(let i=1;i<c.X.length;i++){if(due())yield;if(c.value('L',i-1)-c.value('L',i)>.5){lipAt=i-1;break}}
  if(lipAt>=0){
    let footAt=lipAt;while(footAt<c.X.length-1&&c.value('L',footAt)-c.value('L',footAt+1)>.5){if(due())yield;footAt++;}
    const lip=[c.X[lipAt]-c.TX[lipAt]*.6,c.Y[lipAt]-c.TY[lipAt]*.6,c.value('L',lipAt)+.04],foot=[c.X[footAt]+c.TX[footAt]*1.1,c.Y[footAt]+c.TY[footAt]*1.1,c.value('L',footAt+1)];
    addFall(land,lip,foot,2.3);
    stats.fall={lip:lip.map(v=>+v.toFixed(2)),foot:foot.map(v=>+v.toFixed(2))};
    // Outcrops flank the fall.
    for(const [along,across,scale] of [[-1.5,3.6,1.3],[-1.2,-3.8,1.4],[.8,4.4,1.1],[1,-4.5,1.2],[-3.4,2.9,1.1],[-3.2,-3.1,1.2]]){if(due())yield;
      const x=lip[0]+c.TX[lipAt]*along-c.TY[lipAt]*across,y=lip[1]+c.TY[lipAt]*along+c.TX[lipAt]*across;
      plant('outcropGranite',x,y,scale,elevation(x,y)-.25*scale);solid(x,y,.9*scale,elevation(x,y)-.25*scale,elevation(x,y)+scale);
    }
  }
  // Patches follow the shallow contour on the new streams and on
  // undeveloped, sheltered margins. Keep open bars and roads clear.
  for(const field of [...waterRegions(),boundaryField(route.ground)]){
    region=field;
    for(let j=1;j<field.ny-1;j++){
      if(due())yield;
      for(let i=1;i<field.nx-1;i++){
        const k=j*field.nx+i,h=field.level[k]-field.target[k];
        if(!field.weight[k]||h<(field.bounds?-1.25:-.48)||h>.28||field.shore[k]<-5||field.sand?.[k]>.48||field.rock?.[k]>.45)continue;
        const x=field.x0+i*field.step,y=field.y0+j*field.step;
        if(noise(x/14,y/14,95)<.55||succession(0,1)>.38||valleyOpening(x,y))continue;
        if(Math.hypot(...slopes(x,y))>.48)continue;
        const deep=field.level[k]-elevation(x,y);
        if(deep<(field.bounds?-1.25:-.48)||deep>.32)continue;
        const kind=field.bounds?'duneGrass':deep>.015?(succession(0,1)<.7?'reeds':'cattail'):'sedge';
        for(let n=0;n<3;n++)plant(kind,x+succession(-.81,.81),y+succession(-.81,.81),succession(.61,1.12));
      }
    }
  }
  region=null;
  for(const t of forest.trees)if(t.bankKind)register(t,t.bankKind);
  for(const t of under)if(t.bankKind)register(t,t.bankKind);
  for(const {kind,x,y,z} of route.castle?.bankSeeds??[])plant(kind,x,y,rand(.77,1.12),z);
  stats.bankSites=habitat.sites.length;
  stats.splats=land.count-before;
  return stats;
}
