import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';
import {smooth} from './regions.js';
import {canopyGrid,canopyWeights} from './assets/yosemite-canopy.js';
import {addApproachConifers} from './wawona-granite.js';
import {wawonaMain} from './yosemite-road.js';

const pine=['243a30','354b38','4c603e','63764c'].map(rgb);
const fir=['233936','344b43','4a6257','62786a'].map(rgb);
const bark=rgb('655646'),lightBark=rgb('8d785f'),snow=rgb('d6dedd');
const point=(p,a,r,h)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+h];

function conifer(seed,isFir,frost){
  const cloud=new Cloud(2600),rand=random(seed),branches=[];
  const phase=rand(0,TAU),lean=rand(.16,.54),colors=isFir?fir:pine;
  const bottom=isFir?rand(.75,1.26):rand(2.05,3.55);
  const reach=isFir?rand(2.18,2.60):rand(2.62,3.24);
  const trunkAt=z=>[lean*(z/10)**1.55*Math.cos(phase)+.055*Math.sin(.63*z),
    lean*(z/10)**1.55*Math.sin(phase),z];
  const radius=z=>(isFir?.182:.239)*Math.max(.055,(1-z/10.35)**.73)+.14*Math.exp(-z*2.7);
  const heart=isFir?rgb('574d44'):rgb('654b3e'),ridges=isFir?rgb('878173'):rgb('ac7860');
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
      const span=reach*(1-t)**(isFir?.80:.55)*rand(.72,1.20)*wind;
      const root=trunkAt(z),sag=rand(.10,.31),bend=rand(-.20,.20);
      const joint=point(root,a+bend,.52*span,-sag*span*.95);
      const tip=point(root,a,span,span*(isFir?-.17:rand(-.04,.24)));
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
        cloud.add(...mid,(.17+.28*span),.08+width*.73,.095+width*(isFir?.51:.62),
          shade(col,bunch===0?.81:1.04),a+rand(-.25,.25),.84,8,0,0,16);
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
  for(let i=0;i<6;i++)forest.models.push(conifer(991+134*i,i%2===0,i>=4));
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
    const variant=rand(0,1)<rim*.79?4+Number(rand(0,1)>.55):Math.floor(rand(0,4));
    const a=rand(0,TAU),scale=h/10;
    forest.trees.push({model:first+variant,x,y,z,scale,c:Math.cos(a),s:Math.sin(a),
      tint:rand(.84,1.13)*(.88+.12*cover)});
    const key=Math.floor(x/20)+','+Math.floor(y/20);
    if(!route.obstacles.has(key))route.obstacles.set(key,[]);
    route.obstacles.get(key).push({x,y,r:Math.max(.09,.021*h)});
  }
  addApproachConifers(land,first,route,height);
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
