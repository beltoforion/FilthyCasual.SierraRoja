import {M} from './materials.js';
import {addShoot} from './shrub.js';
import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';
import {smooth} from './regions.js';
import {due} from './engine/steps.js';

export function mesaValley(x,y){
  if(x<=-268||x>=176||y<=-133||y>=146)return 0;
  return smooth((x+268)/42)*smooth((176-x)/43)*smooth((y+133)/35)*smooth((146-y)/46);
}
// Two shallow washes descend the east-west alluvial fan. Their open beds,
// gravel bars and denser outer banks all use this same ground-space distance.
function washDistance(x,y){
  const main=13+.20*(x-70)+4.8*Math.sin(x*.057)+2.2*Math.sin(x*.123+.5);
  const branch=main+(.23*(100-x)+6.5*Math.sin(.041*x))*smooth((x+82)/78);
  return Math.min(Math.abs(y-main),Math.abs(y-branch));
}
export function mesaErosion(x,y){
  const weight=mesaValley(x,y);
  if(!weight)return 0;
  const clearRoad=smooth((Math.abs(x)-8)/11)*smooth((Math.abs(y)-6)/9);
  return -.27*weight*clearRoad*(1-smooth(washDistance(x,y)/3.45));
}
export function mesaCover(x,y){
  const weight=mesaValley(x,y);
  if(!weight)return -1;
  const d=washDistance(x,y);
  const island=.48+.245*Math.sin(x*.056+.85*Math.sin(y*.116))
    +.19*Math.cos(y*.102+x*.031)+.095*Math.cos(x*.182-y*.12);
  return weight*smooth((d-1.10)/3.90)*clamp(island+.20*(1-smooth(Math.abs(d-6)/5.5)),0,1);
}

const root=[0,0,0],at=(p,angle,run,z)=>[p[0]+Math.cos(angle)*run,p[1]+Math.sin(angle)*run,p[2]+z];
const sage=['586451','718066','879077','53694f'].map(rgb),wood=rgb('76614f');
const straw=['c6ad75','a58c61','bc9e6d','d0bb89'].map(rgb);
function plantModel(kind,seed){
  const c=new Cloud(512),rand=random(seed),fine=[],surface=[];
  const twig=(a,b,w,col,r=w)=>fine.push([a,b,w,col,r]);
  if(kind==='brush'){
    const shoots=[];
    for(let arm=0;arm<12;arm++){
      const a=arm*2.39+rand(-.31,.31),radius=rand(.38,1.08),h=rand(.68,1.39);
      const fork=at(root,a,.30*radius,.33*h);
      c.stroke(root,fork,.034,wood);
      // The dry centre remains visible between outward fans of sage.
      const base=arm%3!==0;
      shoots.push([base?root:fork,a+rand(-.3,.3),radius*(base?.77:.47),.17,
        (base?.31:.12)*h,shade(sage[arm%4],.73)]);
      for(const wing of [-1,1]){
        const dir=a+wing*rand(.24,.69),tip=at(fork,dir,.39*radius,.33*h);
        c.stroke(fork,tip,.019,wood);
        const leaf=sage[(arm+(wing>0?1:0))%4];
        c.add(...at(tip,dir,.15,.2*h),.24,.15,.21*h,leaf,dir,.82,8,0,0,M.farStandIn);
        for(const side of [-1,0,1]){
          const reach=side?rand(.24,.42):rand(.13,.23),rise=h*(side?rand(.17,.33):rand(.36,.52));
          shoots.push([tip,dir+side*rand(.65,1.1),reach,rand(.12,.18),rise,shade(leaf,rand(.8,1.19))]);
        }
      }
    }
    const coarse=c.count;
    for(const shoot of shoots)addShoot(c,...shoot);
    return {cloud:c,coarse,tree:false};
  }else if(kind==='yucca'){
    const trunk=rand(.21,.49),crown=[0,0,trunk];
    c.stroke(root,crown,.11,rgb('80684e'));
    for(let j=0;j<54;j++){
      const t=j/54,a=j*2.399+rand(-.12,.12),reach=rand(.59,.87)*(1-.67*t),h=rand(.36,.60)+t*.72;
      const knee=at(crown,a,reach*.53,h*.67),tip=at(crown,a,reach,h);
      const col=j<6?straw[j%4]:sage[(j+1)%4];
      c.stroke(crown,knee,.060,col,.99,0,.029);c.stroke(knee,tip,.032,col,.99,0,.016);
      twig(knee,tip,.012,shade(col,1.29),.010);
    }
    const flower=rand(1.71,2.50);
    c.stroke(crown,[.10,.035,flower],.036,rgb('b39969'));
    for(let j=0;j<13;j++){
      const a=j*2.4,h=flower-.52+j*.041,b=at([.10,.035,h],a,.13*(1-.5*j/12),.065);
      c.stroke([.10,.035,h],b,.021,wood);c.add(...b,.044,.040,.092,rgb('e4d7b6'),a);
    }
  }else if(kind==='cholla'){
    const col=['8c9970','adac77','7d9067'].map(rgb);
    function jointSkin(start,end,r,pigment){
      c.stroke(start,end,r,pigment,.99,9);
      const spine=rgb('c5b184');
      for(let j=0;j<=8;j++)for(let k=0;k<8;k++){
        const t=j/8,a=(k+.5*(j%2))*TAU/8,ring=r*(.53+.47*Math.sin(Math.PI*t)**.54);
        const mid=start.map((v,i)=>v+(end[i]-v)*t);
        const pos=at(mid,a,ring,0),col=shade(pigment,.71+.25*(.5+.5*Math.cos(a-.8))+.17*(j%2));
        surface.push([pos,.036,.031,.048,col,a]);
        if(k%2===0&&j%2===0){
          surface.push([at(mid,a,ring+.023,.011),.015,.013,.024,spine,a]);
          twig(pos,at(mid,a+.18,ring+.065,.043),.009,spine,.008);
        }
      }
    }
    const trunk=[.09,.02,.91];jointSkin(root,trunk,.11,col[2]);
    for(let j=0;j<12;j++){
      const a=j*2.4,h=rand(.37,.95),joint=at([.08,0,h],a,rand(.18,.48),rand(.15,.43));
      jointSkin([.08,0,h],joint,.085,col[j%3]);
      for(const side of [-1,1]){
        const b=at(joint,a+side*rand(.40,1.13),rand(.09,.31),rand(.22,.48));
        jointSkin(joint,b,.079,col[(j+1)%3]);
        for(let k=0;k<4;k++){
          const dir=a+k*1.57,mid=b.map((v,i)=>.5*(v+joint[i]));
          twig(at(mid,dir,.054,0),at(mid,dir,.118,.049),.013,straw[k],.011);
        }
      }
    }
  }else if(kind==='grass'||kind==='mat'){
    const low=kind==='mat',count=low?38:29;
    for(let i=0;i<count;i++){
      const a=i*2.40+rand(-.2,.2),r=rand(.17,.57)*(low?1.7:1),h=low?rand(.07,.22):rand(.38,.93);
      const foot=at(root,a,rand(0,.15),.012),knee=at(foot,a,r*.45,h*.63),tip=at(foot,a,r,h);
      const col=low?sage[i%4]:straw[i%4],w=low?.048:.018;
      c.stroke(foot,knee,w,col,.96,0,w*.55);c.stroke(knee,tip,w*.73,col,.94,0,w*.42);
      const end=at(tip,a+.2,low?.11:.13,low?.036:.07);
      twig(tip,end,w*.69,low?col:straw[(i+2)%4],w*.42);
    }
  }else{
    const stone=['987e67','b59d80','866e65','a18671'].map(rgb);
    for(let i=0;i<15;i++){
      const a=i*2.4,r=rand(.08,.75),w=rand(.07,.29),h=w*rand(.44,.80),pt=at(root,a,r,h*.4),col=stone[i%4];
      c.add(...pt,w*.70,w*.53,h*.61,col,a,.99,8,0,0,9);
      const tip=[pt[0]+w*.11,pt[1]-w*.15,pt[2]+h*.80];
      const count=7,ring=Array.from({length:count},(_,j)=>{
        const dir=a+j*TAU/count,size=rand(.73,1.13);
        return [pt[0]+Math.cos(dir)*w*size,pt[1]+Math.sin(dir)*w*.73*size,pt[2]+h*rand(-.31,.24)];
      });
      for(let j=0;j<count;j++){
        const edge=ring[j],next=ring[(j+1)%count],face=shade(col,.71+.30*(.5+.5*Math.cos(a+TAU*j/count-.8)));
        for(let row=1;row<=3;row++)for(let k=0;k<=row;k++){
          const t=row/3,u=k/row,place=tip.map((v,n)=>v+(edge[n]+u*(next[n]-edge[n])-v)*t);
          surface.push([place,w*.24,w*.17,h*.21,shade(face,rand(.91,1.09)),a+j]);
        }
      }
      surface.push([tip,w*.26,w*.22,h*.19,shade(col,1.16),a]);
    }
  }
  const coarse=c.count;
  for(const [xyz,sx,sy,sz,col,a] of surface)c.add(...xyz,sx,sy,sz,col,a,.98);
  for(const [a,b,width,col,thick] of fine)c.stroke(a,b,width,col,.96,0,thick);
  // Tall scrub and cacti share the tree instance list.
  return {cloud:c,coarse,tree:false};
}

export function* addMesaHabitat(forest,route,slopes,exposed,plant){
  const kinds=['brush','yucca','cholla','grass','mat','gravel'],first=forest.models.length;
  for(const kind of kinds){if(due())yield;for(let variant=0;variant<2;variant++){if(due())yield;forest.models.push(plantModel(kind,19167+147*forest.models.length));}}
  const rand=random(813447);
  function put(kind,x,y,scale){
    if(route.pavementDistance(x,y)<=0||route.talus.rise(x,y)>2.8)return;
    const g=slopes(x,y);
    if(Math.hypot(...g)>.72)return;
    const a=rand(0,TAU),id=kinds.indexOf(kind),tall=id<3;
    const grade=Math.round(clamp(g[0],-1.27,1.27)*100)+128+256*(Math.round(clamp(g[1],-1.27,1.27)*100)+128);
    (tall?forest.trees:forest.understory).push({x,y,z:route.surface(x,y)-.016,scale,c:Math.cos(a),s:Math.sin(a),
      living:kind!=='gravel',tint:rand(.84,1.12),model:first+id*2+Math.floor(rand(0,2)),grade});
  }
  for(let i=0;i<4780;i++){
    if(due())yield;
    const x=rand(-263,172),y=rand(-130,143),cover=mesaCover(x,y);
    if(cover<0||rand(0,1)>mesaValley(x,y))continue;
    const wash=washDistance(x,y);
    if(rand(0,1)<(wash<3.6?.80:.16))put('gravel',x,y,rand(.55,1.92));
    if(rand(0,1)>cover*.81)continue;
    const dominant=rand(0,1),height=rand(.72,1.49);
    put(dominant<.25?'yucca':dominant<.39?'cholla':'brush',x,y,height);
    for(let j=0;j<3+Math.floor(cover*4);j++){if(due())yield;
      const a=rand(0,TAU),r=rand(.81,3.8),px=x+r*Math.cos(a),py=y+r*Math.sin(a);
      if(mesaCover(px,py)<.13)continue;
      put(j%3?'grass':'mat',px,py,rand(.47,1.30)*height);
    }
  }
  // Larger plants trace the banks of the main wash. Keep the bed open and
  // vary the height of neighbouring specimens across the alluvial apron.
  for(let x=-188;x<148;x+=rand(1.7,4.4)){
    if(due())yield;
    const wash=13+.20*(x-70)+4.8*Math.sin(x*.057)+2.2*Math.sin(x*.123+.5);
    for(const sy of [-1,1]){if(due())yield;
      const y=wash+sy*rand(3.8,8.0);
      if(mesaCover(x,y)<.20||rand(0,1)<.27)continue;
      put(rand(0,1)<.24?'yucca':'brush',x,y,rand(.78,1.68));
      put('mat',x+rand(-.95,.95),y+rand(-.66,.66),rand(.70,1.18));
    }
  }
  // Clumps on the aprons, especially where two fans meet. Leave the
  // washes and the steep, mobile scree at the foot of the wall open.
  const sprout=random(61984);
  function open(x,y){
    return exposed(x,y)&&route.pavementDistance(x,y)>1.5&&
      (!mesaValley(x,y)||washDistance(x,y)>2.4)&&route.talus.rise(x,y)<2.6&&
      !route.talus.nearby(x,y).some(f=>((x-f.x)/f.rx)**2+((y-f.y)/f.ry)**2<1.6);
  }
  for(const f of route.talus.formations){
    const groups=Math.ceil((f.rx+f.ry)*.35);
    for(let i=0;i<groups;i++){
      if(due())yield;
      const a=sprout(0,TAU),r=sprout(1.55,2.95);
      const x=f.x+Math.cos(a)*f.rx*r,y=f.y+Math.sin(a)*f.ry*r;
      if(!open(x,y))continue;
      const sheltered=route.talus.nearby(x,y).some(g=>g!==f&&((x-g.x)/g.rx)**2+((y-g.y)/g.ry)**2<9);
      if(sprout(0,1)<(sheltered?.75:.34)&&Math.hypot(...slopes(x,y))<.45)
        plant(sprout(0,1)<.56?'olive':'juniper',x,y,sprout(4.6,sheltered?8.6:6.7));
      const count=sheltered?9:5;
      for(let j=0;j<count;j++){
        const angle=sprout(0,TAU),d=sprout(.8,6.8);
        const px=x+d*Math.cos(angle),py=y+d*Math.sin(angle);
        if(!open(px,py))continue;
        const pick=sprout(0,1);
        put(pick<.32?'brush':pick<.43?'yucca':pick<.69?'mat':'grass',px,py,sprout(.78,1.65));
      }
    }
  }
}
