import {M} from './materials.js';
import {addShoot} from './shrub.js';
import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';
import {smooth} from './regions.js';
import {groveDensity} from './mediterranean-grove.js';
import {facetRock,rockBody,rockCore} from './rock-facets.js';
import {due} from './engine/steps.js';

const needles=['293a2b','3c5036','556743','718058'].map(rgb);
const broadleaf=['343e2c','435136','596947','788052'].map(rgb);
const fernleaf=['495331','677844','809052','727341'].map(rgb);
const litter=['6f5940','92754e','73583d','a38759','81765b'].map(rgb);
const bark=rgb('5b4b3b'),silver=rgb('a4987f');
const point=(p,a,r,h)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+h];
const origin=[0,0,0];

function specimen(kind,seed){
  const rand=random(seed),cloud=new Cloud(512),details=[];
  let stone=null;
  if(kind==='pine'){
    const height=rand(1.7,2.4);
    cloud.stroke(origin,[.05,0,height],.041,bark);
    for(let i=0;i<30;i++){
      const t=(i+1)/31,root=[.05*t,0,height*(.14+.79*t)];
      const a=i*2.400+rand(-.20,.20),length=(.92-.75*t)*rand(.71,1.15);
      const bend=point(root,a,.56*length,-.08*(1-t)),tip=point(bend,a+.10,.44*length,.08+.08*t);
      cloud.stroke(root,bend,.023,bark);
      cloud.stroke(bend,tip,.11*length+.022,needles[i%3],.90,0,.056);
      for(const side of [-1,0,1]){
        const shoot=point(tip,a+side*1.12,.28*length,.035);
        details.push([bend,shoot,.04+.037*length,needles[(i+2)%4]]);
      }
    }
  }else if(kind==='shrub'){
    const shoots=[];
    for(let j=0;j<12;j++){
      const a=j*2.40+rand(-.4,.4),len=rand(.48,1.00),height=rand(.46,1.03);
      const joint=point(origin,a,len*.36,height*.39);
      cloud.stroke(origin,joint,.032,bark);
      // Slanting lower sprays close the gap below the two upright tips.
      const base=j%3!==0;
      shoots.push([base?origin:joint,a+rand(-.4,.4),len*(base?.86:.54),.18,
        rand(.09,.24)+(base?.22*height:0),broadleaf[j%3]]);
      for(const side of [-1,1]){
        const dir=a+side*rand(.30,.73),tip=point(joint,dir,len*.32,height*.28);
        cloud.stroke(joint,tip,.018,bark);
        const leaf=broadleaf[(j+(side>0?1:0))%4];
        cloud.add(...point(tip,dir,.12,.12),.23,.15,.17,shade(leaf,.88),dir,.79,8,0,0,M.farStandIn);
        shoots.push([tip,dir,rand(.13,.33),rand(.16,.23),height*rand(.30,.55),shade(leaf,rand(.95,1.2))]);
        shoots.push([tip,dir+side*rand(.87,1.65),rand(.2,.37),.14,rand(.12,.26),shade(leaf,.85)]);
      }
    }
    const coarse=cloud.count;
    for(const shoot of shoots)addShoot(cloud,...shoot);
    return {cloud,coarse};
  }else if(kind==='fern'){
    for(let j=0;j<14;j++){
      const a=j*2.40+rand(-.16,.16),len=rand(.47,1.19),h=rand(.48,.98),root=point(origin,a,.11,0);
      let prev=root;
      for(let k=1;k<=5;k++){
        const t=k/5,tip=point(root,a,len*t,h*(1.55*t-.97*t*t));
        const width=.019+.094*Math.sin(Math.PI*t);
        cloud.stroke(prev,tip,width,fernleaf[j%3],.90,0,width*.48);
        for(const side of [-1,1]){
          const base=prev.map((v,n)=>(v+tip[n])*.5);
          const end=point(base,a+side*1.02,width*(2.15+.45*t),-.08*len);
          details.push([base,end,.029,fernleaf[(j+k)%4]]);
        }
        prev=tip;
      }
    }
  }else if(kind==='wood'){
    let prev=[-1.35,-.18,.09];
    for(let i=0;i<6;i++){
      const next=[-.91+.44*i,Math.sin(i*.68)*.22,.087+.08*Math.sin((i+1)*.52)];
      cloud.stroke(prev,next,.113-.011*i,i%3?bark:silver);
      const dir=rand(.56,1.18)*(i%2?-1:1);
      const point1=point(next,dir,rand(.32,.68),rand(.09,.43));
      cloud.stroke(next,point1,.035,silver);
      details.push([point1,point(point1,dir+.36,rand(.21,.52),-.09),.017,bark]);
      prev=next;
    }
  }else if(kind==='stone'){
    const palette=['797361','978c76','aba18a','89826e','9d9480'].map(rgb);
    // The eroded stone penetrates the local slope: a faceted body (rock-facets.js) sunk
    // into the ground, with a small core that keeps it solid from afar.
    const angle=rand(0,TAU),w=rand(.82,1.30),h=rand(.45,.71);
    stone=rockBody(rand,{rx:w*.95,ry:w*.68,rz:h*1.5,z:-.2,base:.14,cuts:9,turn:angle});
    rockCore(cloud,rand,stone,palette[0]);
    stone.palette=palette;
  }else{
    for(let j=0;j<14;j++){
      const a=rand(0,TAU),r=rand(.1,1.29),p=point(origin,a,r,.018);
      cloud.add(...p,rand(.27,.58),rand(.18,.32),.040,shade(litter[j%5],.84),a,.67);
      for(let n=0;n<9;n++){
        const dir=rand(0,TAU),leaf=point(p,dir,rand(.02,.45),.035);
        details.push([leaf,point(leaf,dir,rand(.09,.25),.014),rand(.011,.026),litter[n%5]]);
      }
    }
  }
  const coarse=cloud.count;
  for(const [a,b,width,col] of details)cloud.stroke(a,b,width,col,.93,kind==='litter'?M.looseLeaf:0,width*.58);
  if(stone)facetRock(cloud,rand,stone,{grain:.22,palette:stone.palette.slice(1),cracks:2,
    lichen:['8f9274','a39f7c'].map(rgb)});
  return {cloud,coarse};
}

// Extend the forest floor along the saddle between two groves, following the actual stands.
export function forestHabitat(x,y,grove){
  const radius=((x-144)/157)**2+((y-535)/269)**2;
  return Math.max(grove,.72*smooth(1.15-radius),groveDensity(x,y)*.86);
}
function patch(x,y){
  return .5+.21*Math.sin(.096*x+1.9*Math.sin(y*.049))+.19*Math.cos(.083*y+.031*x)
    +.10*Math.sin(x*.167-y*.127);
}

export function* addUnderstory(forest,route,woods,slopes){
  const rand=random(847111),cells=new Map(),cell=18;
  const trunks=forest.trees.filter(t=>forest.isWoodlandTree(t.model));
  for(const trunk of trunks){
    if(due())yield;
    const key=Math.floor(trunk.x/cell)+','+Math.floor(trunk.y/cell);
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(trunk);
  }
  function canopy(x,y){
    const ix=Math.floor(x/cell),iy=Math.floor(y/cell);
    let covered=0;
    for(let j=iy-1;j<=iy+1;j++)for(let i=ix-1;i<=ix+1;i++){
      for(const t of cells.get(i+','+j)||[]){
        const r=2.8+5.0*t.scale,d=((t.x-x)**2+(t.y-y)**2)/(r*r);
        if(d<1)covered=Math.max(covered,(1-d)*(1-d));
      }
    }
    return covered;
  }
  route.forestFloor=(x,y)=>clamp(canopy(x,y)*1.24+
    forestHabitat(x,y,woods(x,y))*.73*smooth((patch(x,y)-.25)/.58),0,1);
  const kinds=['pine','shrub','fern','wood','litter','stone'],first=forest.models.length;
  const instances=forest.understory=[];
  for(const kind of kinds){if(due())yield;for(let i=0;i<2;i++){if(due())yield;forest.models.push(specimen(kind,719+forest.models.length*17));}}
  function plant(kind,x,y,scale){
    if(!route.plantable(x,y))return;
    const a=rand(0,TAU),[gx,gy]=slopes(x,y);
    const grade=Math.round(clamp(gx,-1.27,1.27)*100)+128
      +256*(Math.round(clamp(gy,-1.27,1.27)*100)+128);
    const model=first+2*kind+Number(rand(0,1)>.5),tint=rand(.83,1.12)*(kind<=2?-1:1),near=route.nearest(x,y);
    // Young pines, shrubs and ferns can be driven over (negative tint); deadwood and stones cannot.
    instances.push({model,x,y,z:route.surface(x,y,near),scale,c:Math.cos(a),s:Math.sin(a),tint,grade});
  }
  function cluster(x,y,strength){
    const p=patch(x,y),a=rand(0,TAU);
    plant(4,x,y,rand(.92,2.08));
    if(p<.30||rand(0,1)>.28+strength*.67)return;
    const dominant=p>.69?2:1,number=1+Math.floor(3.9*p);
    for(let n=0;n<number;n++){
      const dir=a+n*2.40,r=rand(.38,2.31);
      plant(n===0&&p>.50&&rand(0,1)<.27?0:dominant,x+r*Math.cos(dir),y+r*Math.sin(dir),
        rand(.62,1.53)*(.81+.35*p));
    }
    if(rand(0,1)<.15)plant(3,x+1.7*Math.cos(a),y+1.7*Math.sin(a),rand(.65,1.26));
  }
  for(const t of trunks){
    if(due())yield;
    const a=rand(0,TAU),r=rand(.73,3.8)*t.scale;
    cluster(t.x+r*Math.cos(a),t.y+r*Math.sin(a),.90);
    if(t.scale>.97&&rand(0,1)<.45)cluster(t.x-r*Math.cos(a),t.y-r*Math.sin(a),.66);
    const strength=forestHabitat(t.x,t.y,woods(t.x,t.y));
    if(strength>.13&&rand(0,1)<.16+.26*strength){
      const n=Math.floor(rand(1.1,4.7));
      for(let j=0;j<n;j++){if(due())yield;
        const dir=rand(0,TAU),dist=rand(1.2,6.6);
        plant(5,t.x+Math.cos(dir)*dist,t.y+Math.sin(dir)*dist,rand(.34,1.21));
      }
    }
  }
  for(let dist=0;dist<route.length;dist+=4.3){
    if(due())yield;
    const p=route.at(dist);
    for(const side of [-1,1]){if(due())yield;
      const off=side*rand(6.7,29),x=p.x+p.nx*off,y=p.y+p.ny*off;
      const strength=Math.max(forestHabitat(x,y,woods(x,y)),canopy(x,y));
      if(rand(0,1)<strength*.89)cluster(x,y,strength);
    }
  }
}
