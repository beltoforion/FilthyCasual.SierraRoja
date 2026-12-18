import {M} from './materials.js';
import {addShoot} from './shrub.js';
import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';
import {coastRoad,shoreline} from './regions.js';
import {treeLods} from './foliage.js';
import {due} from './engine/steps.js';

const blades=['435636','526649','72845a','8c925d'].map(rgb);
const dry=['87663f','aa895b','b69e68'].map(rgb);
const bark=rgb('806248'),petiole=rgb('837d44');
const point=(p,a,r,h)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+h];

export function makeFanPalm(seed,clump){
  const rand=random(seed),cloud=new Cloud(1800),fine=[];
  const stems=clump?3:1;
  for(let stem=0;stem<stems;stem++){
    const az=stem*2.4+rand(-.45,.45),h=clump?[4.65,3.55,2.38][stem]:rand(5.3,6.35);
    const spread=clump?1.00+stem*.23:rand(.16,.60),radius=clump?.20:.36;
    const trunk=t=>point([0,0,0],az,spread*(.17*t+.83*t*t),h*t);
    for(let i=0;i<20;i++){
      const t=i/20,r=radius*(1.15-.29*t+.26*Math.exp(-10*t));
      cloud.stroke(trunk(t),trunk(t+.055),r,shade(bark,.85+.14*Math.sin(i*.72)),.99);
      for(let j=0;j<4;j++){
        const a=i*2.4+j*Math.PI*.5,p=point(trunk(t),a,r*.86,0);
        fine.push([p,point(trunk(t+.052),a+.24,r*.92,0),.044,dry[j%3]]);
      }
    }
    const crown=trunk(1),leaves=clump?13:24;
    for(let i=0;i<leaves;i++){
      const t=(i+rand(.12,.77))/leaves,a=az+i*2.4+rand(-.28,.28);
      const skirt=t>.77,reach=(clump?1.65:2.25)*rand(.70,1.20),lift=skirt?-1.35:1.55-1.10*t;
      const root=point(crown,a,.09,-.46*t),palm=point(root,a,.70*reach,lift*.72);
      const col=skirt?dry[i%3]:blades[i%4];
      cloud.stroke(root,palm,clump?.036:.053,skirt?dry[0]:petiole);
      const finger=(j,n)=>{
        const f=j/n,angle=a+f*(skirt?.69:.96);
        const len=reach*(.54+.50*(1-Math.abs(f)**1.5));
        return point(palm,angle,len,(skirt?-1.35:.73-.52*t)*len-.32*Math.abs(f));
      };
      for(let j=-3;j<=3;j++){
        const tip=finger(j,3);
        cloud.stroke(palm,tip,reach*(skirt?.064:.093),shade(col,.87+.08*(j%2)),.88,100,.063);
      }
      for(let j=-10;j<=10;j++){
        const tip=finger(j,10),fold=tip.map((v,k)=>(palm[k]+v)*.5);
        fold[2]+=.14;
        const flag=point(tip,a+j*.064,rand(.06,.27),skirt?-.34:rand(-.30,-.04));
        fine.push([palm,fold,.034,shade(col,1.07)],[fold,tip,.027,col],[tip,flag,.019,shade(col,.89)]);
      }
    }
  }
  const coarse=cloud.count;
  for(const [a,b,r,c] of fine)cloud.stroke(a,b,r,c,.95,0,r*.58);
  return treeLods(cloud,coarse);
}

function dunePlant(kind,seed){
  const rand=random(seed),cloud=new Cloud(420),fine=[],origin=[0,0,0];
  if(kind===0){ // Wind-pruned saltbush with small glaucous leaves.
    const shoots=[],wind=rand(0,TAU);
    for(let i=0;i<19;i++){
      const a=i*2.40+rand(-.4,.4),len=rand(.26,1),h=rand(.24,.73);
      const joint=point(origin,a,len*.54,h*.48),lean=a+.44*Math.sin(wind-a);
      cloud.stroke(origin,joint,.022,bark);
      const col=shade(rgb(i%3?'788464':'606f4f'),rand(.83,1.14));
      cloud.add(...point(joint,lean,len*.28,h*.29),.24,.16,.13,col,lean,.83,8,0,0,M.farStandIn);
      // Each fan has two low spreading shoots and a taller centre.
      for(const side of [-1,0,1]){
        const reach=len*(side?.60:.35)+rand(.05,.18),rise=h*(side?.37:.69);
        const base=side===-1&&i%2===0;
        shoots.push([base?origin:joint,lean+side*rand(.48,1.04),reach+(base?.39*len:0),
          rand(.17,.24),rise+(base?.20*h:0),shade(col,side?.89:1.13)]);
      }
    }
    const coarse=cloud.count;
    for(const shoot of shoots)addShoot(cloud,...shoot);
    return {cloud,coarse};
  }else if(kind===1){ // Agave rosette: thick leaf bases taper into separate tips.
    for(let i=0;i<31;i++){
      const t=i/31,a=i*2.4+rand(-.12,.12),len=.17+.66*t,c=shade(rgb(i%3?'66846c':'809382'),rand(.83,1.13));
      const middle=point(origin,a,len*.55,.27+.31*(1-t)),tip=point(origin,a,len,.19+.86*(1-t));
      cloud.stroke(origin,middle,.085,c,.97,0,.04);cloud.stroke(middle,tip,.053,c,.96,0,.028);
      fine.push([middle,point(tip,a,.08,.019),.016,rgb('b1b293')]);
    }
  }else if(kind===2){ // Dune grass in irregular tussocks with individual seed heads.
    for(let i=0;i<62;i++){
      const a=rand(0,TAU),origin=point([0,0,.005],a,rand(0,.27),0),h=rand(.27,.91),len=rand(.10,.51);
      const elbow=point(origin,a,len*.40,h*.65),tip=point(origin,a,len,h),col=shade(rgb(i%3?'9d985e':'b7a56a'),rand(.73,1.08));
      cloud.stroke(origin,elbow,.027,col,.91,8,.018);
      fine.push([elbow,tip,.013,col]);
      if(i%5===0)fine.push([tip,point(tip,a,.061,.092),.024,dry[2]]);
    }
  }else{ // Prostrate dune mat with branching runners and fleshy paired leaves.
    for(let i=0;i<10;i++){
      const a=i*2.4,len=rand(.42,1.07);
      for(let k=0;k<5;k++){
        const p=point(origin,a,len*(k+.3)/5,.04+.02*(k%2));
        cloud.add(...p,.19,.103,.057,rgb(k%2?'788352':'616f46'),a,.90);
        for(const side of [-1,1])fine.push([p,point(p,a+side*.92,.17,.082),.038,rgb(k%2?'97a168':'82945e')]);
      }
    }
  }
  const coarse=cloud.count;
  for(const [a,b,r,c] of fine)cloud.stroke(a,b,r,c,.94,kind===2?8:0,r*.65);
  return {cloud,coarse};
}

export function* addCoastalPlants(forest,route,slopes,plant){
  const rand=random(940217),first=forest.models.length;
  for(let i=0;i<8;i++){if(due())yield;forest.models.push(dunePlant(i>>1,9300+i*573));}
  function available(x,y){
    if(!route.plantable(x,y)||route.ground(x,y)<=0)return false;
    return true;
  }
  function patch(cx,cy,count,kind){
    for(let j=0;j<count;j++){
      const angle=rand(0,TAU),r=Math.sqrt(rand(0,1))*rand(2,7);
      const x=cx+Math.cos(angle)*r,y=cy+Math.sin(angle)*r*1.5,scale=rand(.57,1.55);
      if(!available(x,y))continue;
      const turn=rand(0,TAU),[gx,gy]=slopes(x,y);
      const grade=Math.round(clamp(gx,-1.27,1.27)*100)+128+256*(Math.round(clamp(gy,-1.27,1.27)*100)+128);
      const species=rand(0,1)<.70?kind:Math.floor(rand(0,4));
      forest.understory.push({model:first+2*species+Math.floor(rand(0,2)),x,y,z:route.surface(x,y),scale,bankKind:'duneGrass',
        c:Math.cos(turn),s:Math.sin(turn),tint:-rand(.87,1.11),grade});
    }
  }
  function palms(cx,cy,species,height){
    if(available(cx,cy))plant(species,cx,cy,height);
  }
  // Plants follow separate patches along the dune ridge and inland verge.
  for(let y=-939;y<814;y+=rand(10,21)){
    if(due())yield;
    const coast=shoreline(y),waterward=coast-rand(6,18),inland=coastRoad(y)-rand(8,38);
    patch(waterward,y,Math.floor(rand(7,19)),Math.floor(rand(0,4)));
    patch(inland,y+rand(-9,9),Math.floor(rand(8,23)),Math.floor(rand(0,4)));
    if(rand(0,1)<.68){
      const x=rand(0,1)<.58?waterward:inland,species=['palm','palmFan','palmClump'][Math.floor(rand(0,3))];
      palms(x,y,species,rand(6.6,13.3));
      if(rand(0,1)<.65)palms(x+rand(-5.4,5.4),y+rand(4,9),'palmClump',rand(5.0,8.5));
    }
  }
  for(const [y,off,type,h] of [[-640,11,'palmClump',8.4],[-627,-14,'palmFan',11.7],[-608,13,'palm',13.5],[-585,10,'palmFan',8.7]]){
    if(due())yield;
    const x=coastRoad(y)+off;palms(x,y,type,h);patch(x,y,20,type==='palmClump'?1:0);
  }
}
