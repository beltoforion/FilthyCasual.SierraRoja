import {Cloud,TAU,random,rgb,shade} from './cloud.js';
import {smooth} from './regions.js';
import {fields} from './farmland.js';
import {autumnCover,trackDistance} from './indian-summer.js';
import {barkGrain,leafyTwig,treeLods,makeEvergreenOak} from './foliage.js';
import {due} from './engine/steps.js';

// Sheltered hollows drain northwest through the dry eastern side of Pinar Alto.
export function pinarExtent(x,y){
  if(x<=196||x>=664||y<=202||y>=830)return 0;
  return smooth((x-196)/104)*smooth((664-x)/80)*smooth((y-202)/99)*smooth((830-y)/102)*clear(x,y);
}
// The slope ends at the fields: no pines, ledges or forest floor in a crop,
// and the wood thins out over the last 14 m before it.
function clear(x,y){
  let open=1;
  for(const f of fields){
    const out=Math.max(f.x0-x,x-f.x1,f.y0-y,y-f.y1);
    if(out<14)open=Math.min(open,smooth(Math.max(0,out-2)/12));
  }
  return open;
}
function drainage(x,y){
  return Math.sin(.035*y+.022*x+1.9*Math.sin(x*.021))+.27*Math.sin(y*.077-x*.031);
}
export function pinarRelief(x,y){
  const area=pinarExtent(x,y);
  if(!area)return 0;
  const g=drainage(x,y),spine=.5+.5*Math.cos(y*.020-x*.016);
  return area*(4.8*spine+3.1*Math.sin(.024*x+.014*y)-4.5*Math.exp(-4.3*g*g));
}
export function pinarCover(x,y){
  const area=pinarExtent(x,y);
  if(!area)return 0;
  const g=drainage(x,y);
  const hollow=Math.exp(-2.2*g*g),shade=.5+.5*Math.sin(.031*x-.019*y);
  return area*smooth(.06+.64*hollow+.38*shade+.16*Math.cos(.091*x-.039*y));
}

const bark=rgb('5f4e3a'),warmBark=rgb('897357');
const leaves=['35432d','475538','657349','849064'].map(rgb);
export function treeModel(kind,seed){
  if(kind===1)return makeEvergreenOak(seed);
  const rand=random(seed),cloud=new Cloud(512),fine=[],branches=[];
  const brush=kind===2;
  const height=brush?2.3:10.4,radius=brush?1.8:2.55;
  const start=[0,0,-.08],crown=.24,lean=rand(0,TAU);
  const spine=t=>[Math.cos(lean)*t*t*.085*height,Math.sin(lean)*t*t*.085*height,t*height];
  cloud.stroke(start,spine(.54),brush?.061:.19,bark);
  cloud.stroke(spine(.44),spine(.95),brush?.038:.103,warmBark);
  const count=brush?13:26;
  for(let i=0;i<count;i++){
    const t=(i+rand(.1,.8))/count,a=rand(-.28,.28)+i*2.400;
    const low=spine(crown+(1-crown)*t*.88);
    const reach=radius*(brush?(.76+.25*Math.sin(t*2.8)):(.22+.92*(1-t)**.70))*rand(.61,1.12);
    const stop=[low[0]+reach*Math.cos(a),low[1]+reach*Math.sin(a),low[2]+height*(brush?.09:.042)];
    branches.push([low,stop,(brush?.045:.088)*(.91-.51*t)]);
    const size=(brush?.47:.72)*(.50+.50*(1-t))*rand(.82,1.20);
    const color=leaves[(i+seed)%3];
    for(let k=0;k<2;k++){
      const side=k===0?-1:1,dir=a+side*.88;
      const p=[stop[0]+size*.66*Math.cos(dir),stop[1]+size*.66*Math.sin(dir),stop[2]+size*.12*side];
      cloud.add(...p,size*1.12,size*.67,size*(brush?.85:.66),shade(color,rand(.87,1.15)),dir,.82,8,0,0,100);
      fine.push([stop,p,dir,size,color]);
    }
  }
  const coarse=cloud.count;
  barkGrain(cloud,start,spine(.60),brush?.065:.19,rand,warmBark,bark,11);
  for(const [low,stop,width] of branches){
    cloud.stroke(low,stop,width,bark);
    barkGrain(cloud,low,stop,width,rand,warmBark,bark,4);
  }
  for(const [start,p,dir,size,color] of fine){
    cloud.stroke(start,p,.038+.026*size,warmBark);
    for(let k=0;k<5;k++){
      const a=dir+k*2.400+rand(-.73,.73),r=size*rand(.31,1.12);
      const tip=[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+size*rand(-.38,.55)];
      const reach=size*rand(.40,.79),col=shade(k===0?leaves[3]:color,rand(.78,1.14));
      cloud.stroke(p,tip,.024+.012*size,warmBark);
      leafyTwig(cloud,tip,a,reach,reach*rand(-.16,.62),.040+.048*size,col,rand,!brush);
    }
  }
  return treeLods(cloud,coarse);
}

const stone=['79735e','938570','a99a7c','766952'].map(rgb);
export function* addPinarSlope(land,route,slopes,obstacle){
  const rand=random(0x71ca98d),forest=land.forest,first=forest.models.length;
  for(let kind=0;kind<3;kind++){if(due())yield;for(let variant=0;variant<2;variant++){if(due())yield;forest.models.push(treeModel(kind,899+kind*37+variant*73));}}
  for(let i=0;i<1920;i++){
    if(due())yield;
    const x0=rand(201,652),y0=rand(214,824),density=pinarCover(x0,y0);
    if(rand(0,1)>density*.49)continue;
    const count=Math.floor(rand(2,7)+4*density),bearing=rand(0,TAU),spread=rand(5,16);
    for(let k=0;k<count;k++){if(due())yield;
      const angle=bearing+k*2.400+rand(-.56,.56),r=spread*Math.sqrt(rand(0,1));
      const x=x0+r*Math.cos(angle),y=y0+r*Math.sin(angle),d=pinarCover(x,y);
      if(!d||route.pavementDistance(x,y)<=0)continue;
      const choice=rand(0,1),kind=choice<.22+.42*d?0:choice<.77?1:2;
      const scale=rand(.54,1.19)*(.65+.45*d)*(kind===2?rand(.75,1.28):1);
      const a=rand(0,TAU),z=route.surface(x,y);
      // The autumn wood takes over where both meet (the random sequence stays as it was).
      if(autumnCover(x,y)>.3)continue;
      forest.trees.push({model:first+2*kind+Number(rand(0,1)>.5),x,y,z,scale,c:Math.cos(a),s:Math.sin(a),tint:rand(.84,1.12)});
      if(kind!==2)obstacle(x,y,(kind===0?.23:.33)*scale,z+10*scale,z);
    }
  }
  // Fissured, low ledges cross dry spurs. Each exposed boulder has a darker
  // buried base and individually lit rounded faces following the local dip.
  for(let i=0;i<910;i++){
    if(due())yield;
    const x0=rand(205,655),y0=rand(213,823),d=pinarExtent(x0,y0);
    if(!d||rand(0,1)>d*.42*(1-pinarCover(x0,y0)))continue;
    const angle=.43+.46*Math.sin(y0*.020)+rand(-.20,.20),length=rand(5,21),width=rand(.8,2.7);
    for(let j=0;j<length;j+=rand(1.0,2.8)){if(due())yield;
      const off=rand(-width,width),x=x0+j*Math.cos(angle)-off*Math.sin(angle),y=y0+j*Math.sin(angle)+off*Math.cos(angle);
      if(route.pavementDistance(x,y)<=0)continue;
      const z=route.surface(x,y),[gx,gy]=slopes(x,y),r=rand(.45,1.65),h=r*rand(.32,.89);
      // The tracks through the autumn wood stay clear (the random sequence stays as it was).
      const clear=autumnCover(x,y)>.02&&trackDistance(x,y)<4.2+r*2;
      if(!clear)land.add(x,y,z+h*.20,r*1.2,r*.76,h,shade(stone[0],.85),angle,.985,8,gx,gy);
      for(let k=0;k<4;k++){
        const a=rand(0,TAU),dx=rand(.15,.83)*r*Math.cos(a),dy=rand(.15,.66)*r*Math.sin(a);
        const sx=r*rand(.45,.83),sy=r*rand(.31,.53),c=shade(stone[1+k%3],rand(.85,1.1)),turn=angle+rand(-.33,.33);
        if(!clear)land.add(x+dx,y+dy,z+h*(.47+.15*k)+dx*gx+dy*gy,sx,sy,h*.43,c,turn,.97,8,gx,gy);
      }
    }
  }
}
