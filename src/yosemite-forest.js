import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';
import {smooth} from './regions.js';
import {canopyGrid,canopyWeights} from './assets/yosemite-canopy.js';
import {addApproachConifers} from './wawona-granite.js';
import {wawonaMain} from './yosemite-road.js';

const pine=['243a30','354b38','4c603e','63764c'].map(rgb);
const fir=['233936','344b43','4a6257','62786a'].map(rgb);
const cedars=['3f5530','4f6738','61793f','718a4a'].map(rgb);
const bark=rgb('655646'),lightBark=rgb('8d785f'),snow=rgb('d6dedd');
const point=(p,a,r,h)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+h];

// kind: 'pine' (ponderosa, high open crown, needle tufts and cones), 'fir'
// (white fir, dense tiers down to the ground) or 'cedar' (incense cedar,
// cinnamon fibrous bark, flat fans of scale leaves on upturned branches).
function conifer(seed,kind,frost){
  const isFir=kind!=='pine',cedar=kind==='cedar';
  const cloud=new Cloud(2600),rand=random(seed),branches=[],bunches=[];
  const phase=rand(0,TAU),lean=rand(.16,.54),colors=cedar?cedars:isFir?fir:pine;
  const bottom=cedar?rand(1.1,2.2):isFir?rand(.75,1.26):rand(2.05,3.55);
  const reach=cedar?rand(1.85,2.25):isFir?rand(2.18,2.60):rand(2.62,3.24);
  const trunkAt=z=>[lean*(z/10)**1.55*Math.cos(phase)+.055*Math.sin(.63*z),
    lean*(z/10)**1.55*Math.sin(phase),z];
  const radius=z=>(cedar?.25:isFir?.182:.239)*Math.max(.055,(1-z/10.35)**.73)+(cedar?.24:.14)*Math.exp(-z*(cedar?2.1:2.7));
  const heart=cedar?rgb('6b3f2c'):isFir?rgb('574d44'):rgb('654b3e'),ridges=cedar?rgb('a2603f'):isFir?rgb('878173'):rgb('ac7860');
  // Continuous overlapping trunk rings carry a darker heart into the very tip.
  // Their thickness and spacing taper together so the roots have a firm base.
  for(let z=.03;z<10.15;z+=.33){
    const p=trunkAt(z),r=radius(z);
    cloud.add(...p,r,r*.94,.34,shade(heart,.85+.10*z/10),phase,.995);
  }
  for(let i=0;i<7;i++){
    const a=phase+i*TAU/7+rand(-.21,.21),r=rand(.35,.68);
    cloud.stroke(point(trunkAt(.55),a,.12,0),point(trunkAt(.02),a,r,-.025),.095,heart,.99,0,.068);
  }
  const tiers=isFir?14:12;
  for(let tier=0;tier<tiers;tier++){
    const t=tier/tiers,level=bottom+(9.98-bottom)*t;
    const arms=isFir?5+Number(tier%3===0):4+Number(tier%3!==1);
    for(let arm=0;arm<arms;arm++){
      if(tier<2&&rand(0,1)<.15)continue;
      const a=phase+2.163*tier+arm*TAU/arms+rand(-.30,.30),z=level+rand(-.36,.32)*(1-.70*t);
      const wind=.84+.16*Math.cos(a-phase+.39*tier);
      const span=reach*(1-t)**(cedar?.95:isFir?.80:.55)*rand(.72,1.20)*wind;
      const root=trunkAt(z),sag=rand(.10,.31)*(cedar?.6:1),bend=rand(-.20,.20);
      const joint=point(root,a+bend,.52*span,-sag*span*.95);
      const tip=point(root,a,span,span*(cedar?rand(.05,.28):isFir?-.17:rand(-.04,.24)));
      const sunFacing=.5+.5*Math.cos(a-1.6),tint=.85+.12*t+.09*sunFacing;
      const col=shade(colors[Math.floor(rand(0,3))],tint);
      const frostCap=frost&&rand(0,1)<.22+.46*t;
      branches.push({root,joint,tip,a,span,col,frostCap});
      for(let bunch=0;bunch<3;bunch++){
        const f=.24+.29*bunch+rand(-.06,.06);
        const mid=root.map((v,i)=>v+(tip[i]-v)*f);
        const flank=(bunch===1?1:-1)*span*rand(.035,.14);
        mid[0]-=flank*Math.sin(a);mid[1]+=flank*Math.cos(a);
        mid[2]+=(isFir?-.10:.07)*span*(1-f)+rand(-.13,.14);
        const width=(.25+.16*Math.sin(f*Math.PI))*span;
        // Interlocking irregular masses with open spaces between boughs. These
        // small backing volumes survive the transition to individually visible sprays.
        cloud.add(...mid,(.17+.28*span),.08+width*.73,.095+width*(cedar?.34:isFir?.51:.62),
          shade(col,bunch===0?.81:1.04),a+rand(-.25,.25),.84,8,0,0,16);
        bunches.push({mid,a,span,width,col,frostCap});
        if(frostCap&&bunch===2)cloud.add(mid[0],mid[1],mid[2]+.12*width,
          .16+.23*span,.09+.48*width,.04+.18*width,shade(snow,rand(.71,.93)),a,.63,8,0,0,16);
      }
      // Directional needle sprays at the extremities break up the round
      // outline of the backing masses, including on the distant silhouette.
      for(const side of [-1,1]){
        const f=rand(.64,.82),fork=joint.map((v,k)=>v+f*(tip[k]-v));
        const end=point(fork,a+side*rand(.40,.98),.34*span,(isFir?-.15:.12)*span);
        cloud.stroke(fork,end,.074+.060*span,shade(col,rand(1.05,1.30)),.94,15,.054+.047*span);
      }
    }
  }
  const coarse=cloud.count;
  for(const {root,joint,tip,a,span,col,frostCap} of branches){
    const wood=.024+.015*span;
    cloud.stroke(root,joint,wood,shade(heart,.80));
    cloud.stroke(joint,tip,wood*.75,heart);
    for(let j=0;j<5;j++){
      const f=.24+.145*j+rand(-.043,.044);
      const base=root.map((v,i)=>v+(tip[i]-v)*f);
      base[2]-=.12*span*Math.sin(f*Math.PI);
      for(const side of [-1,1]){
        const dir=a+side*rand(.46,1.08),length=span*rand(.27,.53)*(1-.42*f);
        const sag=isFir?rand(-.37,-.12):rand(-.13,.26);
        const end=point(base,dir,length,sag*length);
        const bud=base.map((v,k)=>v+.63*(end[k]-v));
        const width=.052+.116*length;
        const leaf=shade(col,rand(.82,1.18)*(.91+.14*f));
        cloud.stroke(base,end,width,leaf,.94,15,width*.79);
        const split=point(bud,dir+side*.69,.51*length,(isFir?-.14:.12)*length);
        cloud.stroke(bud,split,width*.72,frostCap&&j===3?shade(snow,.83):leaf,.94,15,width*.65);
      }
    }
  }
  const medium=cloud.count;
  // Radial plates leave actual shaded fissures between the bark ridges.
  const plates=isFir?13:15;
  for(let col=0;col<plates;col++){
    const a=phase+col*TAU/plates;
    for(let z=rand(.08,.31);z<7.8;){
      const size=rand(.13,.41),h=z+size*.5,r=radius(h),p=trunkAt(h);
      const dir=a+.12*Math.sin(h*.92+col)+rand(-.044,.044);
      const wrinkle=.84+.26*Math.cos(2.1*col+.4*h);
      const colour=shade(ridges,wrinkle*rand(.71,1.20)*(.92+.20*Math.cos(dir-1.4)));
      cloud.add(...point(p,dir,r*1.58,0),r*.15,r*rand(.19,.28),size*.59,colour,dir,.99,8,0,0,101);
      if((col+Math.floor(h*12))%3===0)cloud.add(...point(p,dir+.13,r*1.54,size*.14),
        r*.10,r*.065,size*.31,shade(heart,.61),dir,.97,8,0,0,101);
      z+=size*rand(.80,1.09);
    }
  }
  for(const {joint,tip,a,span,col,frostCap} of branches){
    for(let k=0;k<6;k++){
      const f=rand(.04,.94),base=joint.map((v,i)=>v+(tip[i]-v)*f);
      const dir=a+(k%2?1:-1)*rand(.25,1.04),length=span*rand(.11,.29);
      const end=point(base,dir,length,length*rand(isFir?-.38:-.05,.29));
      const b=frostCap&&k===1?snow:shade(col,rand(1.05,1.43));
      cloud.stroke(base,end,.017+.035*length,b,.91,102,.024+.023*length);
    }
  }
  // Needle clumps over the outside of every mass: short tufts of a few
  // needles each, darker inside and lit at the tips. Pines carry long tufts
  // at the ends of the twigs and hang cones; the cedar has flat fans.
  for(const {mid,a,span,width,col,frostCap} of bunches){
    const tufts=cedar?8:8;
    for(let k=0;k<tufts;k++){
      const around=a+rand(-1.9,1.9),up=rand(-.35,1);
      const r=(.08+width*.62)*rand(.75,1.05);
      const at=[mid[0]+Math.cos(around)*r*Math.sqrt(1-up*up*.6),mid[1]+Math.sin(around)*r*Math.sqrt(1-up*up*.6),
        mid[2]+up*(.06+width*(cedar?.3:.45))];
      const tint=shade(col,rand(.95,1.32)*(.92+.1*up));
      if(cedar){
        // A flat fan of scale leaves, held level.
        for(let f=-1;f<=1;f++){
          const dir=around+f*.42,length=rand(.16,.27)*(.8+.25*span);
          cloud.stroke(at,point(at,dir,length,rand(-.02,.05)),.035+.02*span,shade(tint,1+.06*f),.9,102,.012);
        }
        continue;
      }
      const needles=isFir?3:4,length=(isFir?.13:.24)*rand(.8,1.2)*(.75+.2*span);
      for(let q=0;q<needles;q++){
        const dir=around+rand(-.7,.7),lift=isFir?rand(-.25,.25):rand(.05,.65);
        const tip=point(at,dir,length*Math.cos(lift),length*Math.sin(lift));
        cloud.stroke(at,tip,.011+.004*span,frostCap&&q===0&&up>.4?shade(snow,.9):shade(tint,rand(.94,1.1)),.92,102,.009);
      }
    }
  }
  if(kind==='pine')for(const {tip,col} of branches)if(rand(0,1)<.38){
    const at=point(tip,rand(0,TAU),.08,-.09),length=rand(.07,.11);
    cloud.add(at[0],at[1],at[2]-length*.6,length*.48,length*.48,length,shade(rgb('7a5b3c'),rand(.8,1.1)),0,.97,8,0,0,101);
  }
  return {cloud,coarse,medium};
}

// A standing dead tree: a weathered grey trunk with a broken top, stubs of
// the old branches, peeling bark and a few holes. Deadwood keeps the forest
// from looking planted.
function snag(seed){
  const cloud=new Cloud(900),rand=random(seed),phase=rand(0,TAU),top=rand(6.2,9.4),lean=rand(.1,.5);
  const silver=rgb('9a948a'),dark=rgb('5e5850'),barkLeft=rgb('6a5444');
  const at=z=>[lean*(z/10)**1.5*Math.cos(phase)+.04*Math.sin(.8*z),lean*(z/10)**1.5*Math.sin(phase),z];
  const radius=z=>.2*Math.max(.25,1-z/12)+.13*Math.exp(-z*2.4);
  for(let z=.03;z<top;z+=.3){
    const r=radius(z),p=at(z);
    cloud.add(...p,r,r*.94,.32,shade(silver,rand(.86,1.04)*(.9+.1*z/top)),phase,.995);
  }
  // The broken top: splinters of different lengths.
  for(let k=0;k<6;k++){
    const a=phase+k*1.05,p=at(top),r=radius(top)*.8,len=rand(.2,.85);
    cloud.stroke(point(p,a,r*.5,-.1),point(p,a+rand(-.2,.2),r*.3,len),.035,shade(silver,rand(.95,1.12)),.99);
  }
  for(let i=0;i<9;i++){
    const z=rand(1.4,top-.6),a=phase+i*2.4+rand(-.3,.3),length=rand(.25,1.25)*(1-.5*z/top);
    const p=at(z),end=point(p,a,radius(z)+length,length*rand(-.35,.15));
    cloud.stroke(point(p,a,radius(z)*.8,0),end,.045*(1-.4*z/top),shade(dark,rand(1.0,1.25)),.99);
  }
  const coarse=cloud.count;
  for(let i=0;i<14;i++){
    const z=rand(1.6,top-.5),a=phase+i*1.7,p=at(z),length=rand(.2,.5);
    const base=point(p,a,radius(z)+.3,0);
    cloud.stroke(base,point(base,a+rand(-.6,.6),length,length*rand(-.2,.4)),.016,shade(dark,1.2),.98);
  }
  const medium=cloud.count;
  // Shreds of bark still on the lower trunk, cracks and woodpecker holes.
  for(let col=0;col<12;col++){
    const a=phase+col*TAU/12;
    for(let z=rand(.05,.4);z<top*.55;z+=rand(.25,.5)){
      const r=radius(z),p=at(z);
      if(rand(0,1)<.55)cloud.add(...point(p,a,r*1.5,0),r*.12,r*.26,rand(.12,.3),shade(barkLeft,rand(.75,1.1)),a,.99,8,0,0,101);
      else cloud.add(...point(p,a+.12,r*1.52,0),r*.06,r*.05,rand(.15,.35),shade(dark,.62),a,.97,8,0,0,101);
    }
  }
  for(let k=0;k<4;k++){
    const z=rand(2.5,top-1),a=rand(0,TAU),p=at(z);
    cloud.add(...point(p,a,radius(z)*1.55,0),.03,.045,.05,rgb('1f1b17'),a,.99,8,0,0,101);
  }
  return {cloud,coarse,medium};
}

// Registered tree-class fraction, modulated by Sentinel-2 red and near-infrared reflectance.
export function valleyTreeCover(x,y){
  const {west,south,step,cols,rows}=canopyGrid;
  const gx=(x-west)/step,gy=(y-south)/step;
  if(gx<0||gx>=cols||gy<0||gy>=rows)return 0;
  const u=clamp(gx-.5,0,cols-1),v=clamp(gy-.5,0,rows-1),i=Math.floor(u),j=Math.floor(v);
  const next=Math.min(i+1,cols-1),lo=j*cols,hi=Math.min(j+1,rows-1)*cols;
  const bottom=canopyWeights[lo+i]+(canopyWeights[lo+next]-canopyWeights[lo+i])*(u-i);
  const top=canopyWeights[hi+i]+(canopyWeights[hi+next]-canopyWeights[hi+i])*(u-i);
  return (bottom+(top-bottom)*(v-j))/255;
}

// All model and instance coordinates are metres; height includes the valley walls.
export function addValleyForest(land,route,height,fallPoint,lookouts){
  const forest=land.forest,first=forest.models.length,rand=random(391891);
  for(let i=0;i<6;i++)forest.models.push(conifer(991+134*i,i%2===0?'fir':'pine',i>=4));
  // Two incense cedars and two snags follow the six firs and pines.
  for(let i=0;i<2;i++)forest.models.push(conifer(2207+311*i,'cedar',false));
  for(let i=0;i<2;i++)forest.models.push(snag(4409+97*i));
  const [outsideX,outsideY]=lookouts[1],eyeZ=height(outsideX,outsideY)+2;
  const ends=[fallPoint(0),fallPoint(1)];
  const sightlines=lookouts.flatMap(([x,y])=>{
    const z=height(x,y)+1.5;
    return ends.map(([bx,by,bz])=>({x,y,z,dx:bx-x,dy:by-y,dz:bz-z,length2:(bx-x)**2+(by-y)**2}));
  });
  // Sample continuous ground independently of the satellite pixel grid.
  // Nearby candidates use a minimum trunk spacing and leave irregular gaps.
  const trunkCells=new Map(),end=wawonaMain.at(wawonaMain.length);
  for(let candidate=0;candidate<5100;candidate++){
    const x=rand(-1359,-880.6),y=rand(-1138,-883.2);
    const north=y+1010;
    const edge=smooth((x+1354)/18)*smooth((-876-x)/22)*smooth((126-Math.abs(north))/20);
    const cover=valleyTreeCover(x,y);
    if(rand(0,1)>=edge*cover||Math.hypot(x-outsideX,y-outsideY)<20)continue;
    const z=height(x,y),gradient=Math.hypot(height(x+2,y)-height(x-2,y),height(x,y+2)-height(x,y-2))/4;
    if(gradient>.97||rand(0,1)<smooth((gradient-.56)/.47)||route.nearest(x,y).d<6.2)continue;
    const age=rand(0,1),h=age<.17?rand(2.0,6.1):age>.91?rand(15.6,22):rand(7.0,15.2);
    // Keep the eye-level foreground and the lip of the waterfall visible while
    // allowing treetops below each line of sight to fill the floor of the valley.
    const distance=x-outsideX,centre=Math.abs(y-outsideY);
    if(distance>-15&&distance<95&&centre<8+distance*.09&&z+h>eyeZ-3)continue;
    if(sightlines.some(s=>{
      const t=((x-s.x)*s.dx+(y-s.y)*s.dy)/s.length2;
      return t>=0&&t<=1&&z+h>s.z+t*s.dz-1.6&&Math.hypot(x-s.x-t*s.dx,y-s.y-t*s.dy)<2.7+.25*h;
    }))continue;
    // A small opening past the actual end permits the first off-road turn.
    // The woodland beyond it and the understory keep their natural coverage.
    const tx=x-end.x,ty=y-end.y,along=-tx*end.ny+ty*end.nx,cross=tx*end.nx+ty*end.ny;
    if(along>=0&&along<22&&Math.abs(cross)<2.35)continue;
    const cellX=Math.floor(x/3),cellY=Math.floor(y/3),minDistance=1.35+.073*h;
    let crowded=false;
    for(let j=cellY-1;j<=cellY+1&&!crowded;j++)for(let i=cellX-1;i<=cellX+1&&!crowded;i++){
      crowded=(trunkCells.get(i+','+j)??[]).some(t=>(x-t.x)**2+(y-t.y)**2<minDistance**2);
    }
    if(crowded)continue;
    const keyXY=cellX+','+cellY;
    if(!trunkCells.has(keyXY))trunkCells.set(keyXY,[]);
    trunkCells.get(keyXY).push({x,y});
    const rim=smooth((Math.abs(north)-51)/48)*smooth((z+4)/34);
    // Mixed stands: firs and pines, a share of incense cedar on the floor and
    // a few snags, more of them on the dry rim.
    const pick=rand(0,1);
    const variant=pick<.035+.06*rim?8+Number(rand(0,1)>.5):rand(0,1)<rim*.79?4+Number(rand(0,1)>.55):
      pick>.80?6+Number(rand(0,1)>.5):Math.floor(rand(0,4));
    const a=rand(0,TAU),scale=h/10;
    forest.trees.push({model:first+variant,x,y,z,scale,c:Math.cos(a),s:Math.sin(a),
      tint:rand(.84,1.13)*(.88+.12*cover)});
    const key=Math.floor(x/20)+','+Math.floor(y/20);
    if(!route.obstacles.has(key))route.obstacles.set(key,[]);
    route.obstacles.get(key).push({x,y,r:Math.max(.09,.021*h)});
  }
  addApproachConifers(land,first,route,height);
  addDeadwood(land,route,height,lookouts[1]);
  // Thin, overlapping fog banks sit between tree belts at three different depths.
  const haze=[rgb('bac5ca'),rgb('c5cdd1'),rgb('aebbc4')];
  for(const [bx,phase,spread] of [[-1260,.53,54],[-1138,2.1,69],[-975,3.9,71]]){
    const floor=height(bx,-1008);
    for(let n=0;n<115;n++){
      const t=rand(-1,1),y=-1008+t*spread;
      const x=bx+12*Math.sin(3*t+phase)+rand(-18,18);
      const z=floor+6.6+1.8*Math.sin(2*t+phase)+rand(-1.1,1.7);
      if(height(x,y)>z-.9)continue;
      const size=rand(.72,1.23);
      land.add(x,y,z,10*size,rand(12,21)*size,rand(.84,2.01)*size,haze[n%3],rand(-.48,.48),
        rand(.040,.082)*(1-.70*t*t),8,0,0,7);
    }
  }
}

// Fallen trunks, stumps and broken limbs on the forest floor below Tunnel
// View. They are ordinary splats of the landscape, made once.
function addDeadwood(land,route,height,[cx,cy]){
  const rand=random(77031),grey=rgb('8a8378'),brownWood=rgb('6b5442'),moss=rgb('5d6b3a'),cut=rgb('b59a72');
  const slope=(x,y)=>Math.hypot(height(x+.7,y)-height(x-.7,y),height(x,y+.7)-height(x,y-.7))/1.4;
  const free=(x,y)=>route.nearest(x,y).d>7.5&&route.yosemitePaved(x,y)<.01&&valleyTreeCover(x,y)>.15;
  for(let n=0,logs=0;n<900&&logs<60;n++){
    const x=cx+rand(-20,170),y=cy+rand(-120,120);
    if(!free(x,y)||slope(x,y)>.32)continue;
    const a=rand(0,TAU),length=rand(3.2,8.5),r0=rand(.16,.32),c=Math.cos(a),sn=Math.sin(a);
    const ex=x+c*length,ey=y+sn*length;
    if(!free(ex,ey)||Math.abs(height(ex,ey)-height(x,y))>length*.35)continue;
    logs++;
    const old=rand(0,1),tone=old<.5?grey:brownWood;
    for(let t=0;t<=length;t+=.24){
      const px=x+c*t,py=y+sn*t,r=r0*(1-.45*t/length),z=height(px,py)+r*.72;
      land.add(px,py,z,.2,r,r*.92,shade(tone,rand(.86,1.04)),a,.995,8,0,0,32);
      // Bark ridges along the top and moss on the shaded side.
      for(let k=0;k<3;k++){
        const side=(k-1)*.9,ox=-sn*Math.sin(side)*r,oy=c*Math.sin(side)*r;
        land.add(px+ox,py+oy,z+Math.cos(side)*r*.95,.13,.05,.03,shade(k===0&&old>.3?moss:tone,rand(.7,1.1)),a,.97,8,0,0,32);
      }
    }
    // The root plate of a windthrown tree stands up at the foot.
    if(old<.45){
      const z=height(x,y);
      for(let k=0;k<26;k++){
        const b=rand(0,TAU),rr=rand(.2,1)*r0*4.2;
        land.add(x-c*.15,y-sn*.15+0,z+r0+Math.sin(b)*rr*.75,.08,.16,.14,shade(rgb('5a4634'),rand(.7,1.05)),a+Math.PI/2,.97,8,0,0,32);
        land.stroke([x,y,z+r0],[x-c*.25-sn*Math.cos(b)*rr,y-sn*.25+c*Math.cos(b)*rr,z+r0+Math.sin(b)*rr],.025,shade(rgb('4a3a2c'),rand(.8,1.1)),.97);
      }
    }else{
      const z=height(ex,ey);
      for(let k=0;k<4;k++)land.stroke([ex,ey,z+r0*.5],[ex+c*rand(.1,.35)+rand(-.12,.12),ey+sn*rand(.1,.35)+rand(-.12,.12),z+r0*rand(.5,1.4)],.04,shade(grey,1.15),.98);
    }
    // Snapped limbs lie around it.
    for(let k=0;k<4;k++){
      const t=rand(.5,length),side=rand(0,1)<.5?-1:1,px=x+c*t,py=y+sn*t,b=a+side*rand(.5,1.3),l=rand(.5,1.6);
      land.stroke([px,py,height(px,py)+.06],[px+Math.cos(b)*l,py+Math.sin(b)*l,height(px+Math.cos(b)*l,py+Math.sin(b)*l)+.04],.035,shade(tone,rand(.8,1.05)),.98);
    }
  }
  for(let n=0,stumps=0;n<500&&stumps<40;n++){
    const x=cx+rand(-20,170),y=cy+rand(-120,120);
    if(!free(x,y)||slope(x,y)>.5)continue;
    stumps++;
    const r=rand(.18,.38),h=rand(.25,.9),z=height(x,y);
    for(let k=0;k<10;k++){
      const b=k*TAU/10;
      land.add(x+Math.cos(b)*r*.8,y+Math.sin(b)*r*.8,z+h*.5-.05,.06,r*.32,h*.55,shade(brownWood,rand(.75,1.05)),b,.99,8,0,0,32);
    }
    land.add(x,y,z+h,r*.85,r*.85,.02,shade(cut,rand(.7,1)),0,.99,8,0,0,32);
    land.add(x,y,z+h+.012,r*.4,r*.4,.012,shade(cut,.75),0,.95,8,0,0,32);
  }
}
