import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';
import {smooth} from './regions.js';
import {valleyConifer} from './conifers.js';
import {canopyGrid,canopyWeights} from './assets/yosemite-canopy.js';
import {addApproachConifers} from './wawona-granite.js';
import {wawonaMain} from './yosemite-road.js';
import {due} from './engine/steps.js';

// The firs, pines and incense cedars of the valley are built bough by bough in conifers.js.
const point=(p,a,r,h)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+h];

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
export function* addValleyForest(land,route,height,fallPoint,lookouts){
  const forest=land.forest,first=forest.models.length,rand=random(391891);
  for(let i=0;i<6;i++){if(due())yield;forest.models.push(valleyConifer(991+134*i,i%2===0?'fir':'pine',i>=4));}
  // Two incense cedars and two snags follow the six firs and pines.
  for(let i=0;i<2;i++){if(due())yield;forest.models.push(valleyConifer(2207+311*i,'cedar',false));}
  for(let i=0;i<2;i++){if(due())yield;forest.models.push(snag(4409+97*i));}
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
    if(due())yield;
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
    for(let j=cellY-1;j<=cellY+1&&!crowded;j++){if(due())yield;for(let i=cellX-1;i<=cellX+1&&!crowded;i++){
      crowded=(trunkCells.get(i+','+j)??[]).some(t=>(x-t.x)**2+(y-t.y)**2<minDistance**2);
    }}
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
    if(due())yield;
    const floor=height(bx,-1008);
    for(let n=0;n<115;n++){if(due())yield;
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
