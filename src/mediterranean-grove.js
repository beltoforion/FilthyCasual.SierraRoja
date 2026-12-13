import {Cloud,TAU,random,rgb,shade} from './cloud.js';
import {inTown,smooth} from './regions.js';
import {barkGrain,leafyTwig,treeLods} from './foliage.js';

// Two staggered lobes cross a low saddle between the open farmland and the
// pine forest. The old olive plantation occupied only the narrow eastern lobe.
export function groveDensity(x,y){
  if(x<26||x>311||y<58||y>263||inTown(x,y))return 0;
  const lobe=(cx,cy,rx,ry)=>1-((x-cx)/rx)**2-((y-cy)/ry)**2;
  const outline=Math.max(lobe(147,154,119,78),lobe(232,142,75,60),lobe(100,204,62,54));
  const boundary=.09*Math.sin(x*.063+y*.037)+.07*Math.sin(x*.029-y*.065);
  const patches=.65+.22*Math.sin(x*.080+.9*Math.cos(y*.060))+.17*Math.cos(y*.089+x*.043);
  const fieldEdge=x>159&&x<285?smooth((y-77)/14):1;
  return smooth((outline+boundary)*2.8)*patches*fieldEdge;
}

// Narrow junipers contrast with the broad spreading oak and the low olive.
export function makeJuniper(seed){
  const rand=random(seed),cloud=new Cloud(512),buds=[],height=rand(7.7,10.4),trunk=rgb('655742');
  const leaf=['303e32','45543b','566345','7e8057'].map(rgb);
  const bend=rand(-.42,.42),width=rand(.82,1.31);
  cloud.stroke([0,0,-.12],[bend*.55,.12,height*.91],.118,trunk);
  for(let i=0;i<78;i++){
    const t=i/78,a=i*2.400+rand(-.31,.31),z=height*(.13+.84*t);
    const r=width*(.13+.91*(1-t)**.74)*(.49+.52*Math.sin(Math.PI*t)**.31)*rand(.65,1.36);
    const root=[bend*t*t,.14*t,z],tip=[root[0]+r*Math.cos(a),root[1]+r*Math.sin(a),z+.23+.38*(1-t)];
    cloud.stroke(root,tip,.036+.027*r,trunk);
    cloud.add(...tip,.37*r,.36*r,.43+.23*r,leaf[i%3],a,.90,8,0,0,100);
    buds.push([tip,a,r,leaf[i%3],root]);
  }
  const coarse=cloud.count;
  barkGrain(cloud,[0,0,0],[bend*.55,.12,height*.89],.118,rand,rgb('806548'),trunk,8);
  for(const [p,a,r,c,root] of buds)for(let k=0;k<4;k++){
    const t=.28+k*.21,base=p.map((v,i)=>root[i]+(v-root[i])*t);
    const dir=a+(k%2?1:-1)*rand(.45,1.04),length=r*rand(.36,.75);
    leafyTwig(cloud,base,dir,length,rand(.25,.68),rand(.047,.082),shade(k===3?leaf[3]:c,rand(.87,1.13)),rand,true);
  }
  return treeLods(cloud,coarse);
}

export function plantMediterraneanGrove(route,plant){
  const rand=random(1962781),planted=new Map(),cell=5;
  for(let i=0;i<1740;i++){
    const x=rand(29,311),y=rand(63,262),cover=groveDensity(x,y);
    if(rand(0,1)>cover*.67||route.pavementDistance(x,y)<=0)continue;
    const ix=Math.floor(x/cell),iy=Math.floor(y/cell),gap=rand(2.4,5.1);
    let crowded=false;
    for(let j=iy-1;j<=iy+1;j++)for(let k=ix-1;k<=ix+1;k++){
      if(planted.get(k+','+j)?.some(p=>Math.hypot(x-p[0],y-p[1])<gap))crowded=true;
    }
    if(crowded)continue;
    const sample=rand(0,1),hollow=.5+.5*Math.cos(y*.047-x*.036);
    const type=sample<.18+.16*hollow?'oak':sample<.48?'olive':sample<.64?'juniper':sample<.83?'umbrella':'pine';
    const age=rand(0,1),h=age<.20?rand(2.9,5.2):age>.78?rand(11,14):rand(6.4,10.8);
    plant(type,x,y,h);
    const key=ix+','+iy;
    if(!planted.has(key))planted.set(key,[]);
    planted.get(key).push([x,y]);
  }
}
