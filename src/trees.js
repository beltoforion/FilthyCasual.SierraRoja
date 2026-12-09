import {makeKanaTree} from './kana-tree.js';
import {Cloud, TAU, random, rgb, shade} from './cloud.js';
import {makeFanPalm} from './coastal-plants.js';
import {makeJuniper} from './mediterranean-grove.js';
import {treeModel} from './pinar-slope.js';
import {barkGrain,treeLods} from './foliage.js';

const bark=rgb('665242'), cork=rgb('826a51'), wood=rgb('9a8160');
const pineLeaf=['33392a','4e502f','6c6937','918545'].map(rgb);
const oliveLeaf=['383b2d','51563a','716f49','94947b'].map(rgb);
const palmLeaf=['425536','596a3c','849250','9a9358'].map(rgb);
const point=(p,a,r,h)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+h];

function makeTree(type, seed) {
  const rand=random(seed), cloud=new Cloud(1024);
  const sprays=[],fronds=[],largeLimbs=[],start=[0,0,0],lean=rand(0,TAU);
  const mature=type==='umbrella'||type==='olive';
  const olive=type==='olive';
  const baseWidth=type==='palm'?.19:olive?.54:mature?.36:.24;
  const palm=type==='palm',height=type==='pine'?9.7:olive?4.6:mature?5.7:8.6;
  const shape=random(seed+129971),bend=shape(.18,.50),phase=shape(0,TAU);
  function centre(z){
    const t=Math.max(0,z/height),p=point(start,lean,(palm?1.0:.54)*t*t,z);
    const drift=bend*(mature?1.65:1)*Math.sin(t*5+phase)*t;
    p[0]-=Math.sin(lean)*drift;p[1]+=Math.cos(lean)*drift;
    return p;
  }
  function radius(z){
    const t=Math.min(1,Math.max(0,z/height));
    return baseWidth*((palm?.99:1.04)*(1-(palm?.31:.85)*t)+
      (palm?.18:.65)*Math.exp(-z*z/(olive?.72:.40)));
  }
  // Stagger the longitudinal shell around a tapered, common centreline.
  // The angular offset of each strip is smaller than the adjacent strip's
  // width even at 56% scale. There are no horizontal rows of trunk joints.
  const bodyColor=palm?wood:bark,around=palm?6:9;
  for(let k=0;k<around;k++){
    const angle=k*TAU/around+shape(-.065,.065),tint=shape(.74,1.15);
    const zStep=height/(palm?4:6),offset=shape(-.44,.44)*zStep;
    for(let i=0;i<Math.ceil(height/zStep)+1;i++){
      const lo=Math.max(-.12,(i-.64)*zStep+offset),hi=Math.min(height*1.015,(i+.64)*zStep+offset);
      if(hi-lo<.1)continue;
      const z=(lo+hi)*.5,r=radius(z);
      const shell=h=>point(centre(h),angle+.09*Math.sin(h*.77+phase),radius(h)*.73,0);
      const p=shell(z),a=shell(lo),b=shell(hi),span=hi-lo;
      cloud.add(...p,r*.39,r*.58,span*.71,shade(bodyColor,tint*(.94+.10*z/height)),
        angle,.992,8,(a[0]-b[0])/span,(a[1]-b[1])/span);
    }
  }
  // Overlapping inner fibres close the silhouette where fork or root meets it.
  for(let i=0;i<5;i++){
    const z=(i+.44)*height/5,r=radius(z);
    cloud.add(...centre(z),r*.81,r*.78,height*.185,shade(bodyColor,.75));
  }
  const roots=palm?5:olive?8:7;
  for(let i=0;i<roots;i++){
    const angle=lean+i*TAU/roots+shape(-.29,.29),r=baseWidth;
    const foot=point(start,angle,r*shape(2.4,4.2),-.08),heel=point(start,angle+.08,r*1.3,r*.57);
    cloud.stroke(foot,heel,r*.40,shade(bodyColor,shape(.76,.97)),.99,0,r*.29);
    cloud.stroke(heel,point(centre(r*2.9),angle+.14,r*.63,0),r*.48,shade(bodyColor,.86));
  }
  const joint=centre(height);
  if(type==='palm'){
    for(let i=0;i<24;i++){
      const a=i*2.400+rand(-.16,.16),level=i/23;
      const len=(2.6+1.6*Math.sin(Math.PI*level))*shape(.73,1.18),lift=2.5-3.1*level+shape(-.55,.47);
      const color=palmLeaf[level>.84?3:i%3];
      let p=joint;
      for(let j=1;j<=6;j++){
        const t=j/6,tip=point(joint,a,len*t,2.4*Math.sin(t*Math.PI*.82)+lift*t-1.6*t*t);
        cloud.stroke(p,tip,.042,wood);
        const mid=p.map((v,k)=>(v+tip[k])*.5),width=.10+.34*Math.sin(Math.PI*t);
        cloud.add(...mid,.34,width*.65,.072,shade(color,.89),a,.87,8,0,0,100);
        fronds.push([p,tip,a,width,color]);
        p=tip;
      }
    }
    for(let i=0;i<11;i++)cloud.add(...point(joint,i*2.4,.22,rand(-.65,.05)),.12,.13,.22,cork);
  }else if(type==='pine'){
    const phase=rand(0,TAU);
    for(let i=0;i<46;i++){
      const t=i/46,h=2.6+6.9*t,a=phase+i*2.400+rand(-.34,.34);
      const root=centre(h);
      const len=(2.65*(1-t)**.70+.14)*rand(.72,1.22);
      const elbow=point(root,a,len*.55,-.26*(1-t));
      const end=point(elbow,a+rand(-.24,.24),len*.45,.22+rand(0,.35));
      cloud.stroke(root,elbow,.07*(1-t)+.025,bark);
      if(i%3===0)largeLimbs.push([root,elbow,.07*(1-t)+.025]);
      cloud.stroke(elbow,end,.04*(1-t)+.014,cork);
      for(const side of [-1,0,1]){
        const tip=point(end,a+side*1.35,len*.23,.03+rand(-.10,.18));
        const mass=.20+len*.22,col=pineLeaf[side===0?2:1];
        cloud.add(...tip,mass,mass*.61,mass*.56,shade(col,rand(.74,1.02)),a+side*.55,.73,8,0,0,70);
        sprays.push([tip,mass,a+side*.72,col]);
      }
    }
    cloud.add(...joint,.20,.20,.42,pineLeaf[2],0,.98,8,0,0,71);
  }else{
    const colors=olive?oliveLeaf:pineLeaf;
    for(let i=0;i<10;i++){
      const a=lean+i*2.400+rand(-.38,.38);
      const fraction=(i+shape(.12,.85))/10,h=height*((olive?.16:.34)+(olive?.69:.58)*fraction);
      const root=centre(h),r=radius(h),radiusOut=olive?rand(1.4,4.3):rand(1.7,3.8);
      const join=point(root,a,r*.72,.16),rise=rand(.72,1.62),turn=a+shape(-.33,.33);
      const fork=point(join,a,radiusOut*.24,rise*.55);
      const elbow=point(fork,turn,radiusOut*.27,rise*.51);
      const limb=(olive?.29:.24)*(1-.48*fraction)*shape(.81,1.13);
      cloud.stroke(point(centre(h-.25),a,r*.38,0),fork,limb*1.25,shade(bodyColor,.88));
      cloud.stroke(join,elbow,limb,shade(olive?cork:bodyColor,1.02));
      largeLimbs.push([join,elbow,limb]);
      
      for(let j=-1;j<=1;j++){
        const dir=a+j*.60+rand(-.2,.2),tip=point(elbow,dir,radiusOut*.53,rand(.8,2.1));
        cloud.stroke(elbow,tip,.10,olive?wood:cork);
        largeLimbs.push([elbow,tip,.10]);
        for(let k=0;k<4;k++){
          const bearing=dir+rand(-1.7,1.7),bud=point(tip,bearing,rand(.35,1.25),rand(.35,1.15));
          cloud.stroke(tip,bud,.042,cork);
          const mass=rand(.49,1.07),col=colors[k%3];
          cloud.add(...bud,mass,mass*.78,mass*(olive?.67:.50),shade(col,rand(.83,1.04)),bearing,.68,8,0,0,olive?73:70);
          if(olive)for(let c=0;c<3;c++){
            const twig=bearing+c*2.4;
            const p=point(bud,twig,mass*(.62+c*.11),mass*(.20-.16*c));
            cloud.add(...p,mass*.37,mass*.31,mass*.35,colors[(k+c)%3],twig,.67,8,0,0,73);
          }
          sprays.push([bud,mass,bearing,col]);
        }
      }
    }
  }
  // The main limbs and foliage masses form the far silhouette. Close views add
  // bark furrows, fine shoots and individual leaflets at their attachment points.
  const coarse=cloud.count;
  for(const [a,b,r] of largeLimbs)barkGrain(cloud,a,b,r,shape,cork,bark,5);
  for(let k=0;k<(palm?8:15);k++){
    const dir=lean+k*TAU/(palm?8:15),offset=shape(-.12,.12);
    for(let z=shape(.15,.55);z<height-.10;){
      const run=shape(.40,1.15)*(olive?.81:1),r=radius(z),angle=dir+offset*Math.sin(z*1.17+phase);
      const p=point(centre(z),angle,r*1.07,0);
      const a=centre(z-run*.36),b=centre(z+run*.36);
      const col=shade(k%4===0?bark:cork,shape(.60,.99));
      cloud.add(...p,r*.064,r*shape(.105,.205),run*.62,col,angle,.95,8,
        (a[0]-b[0])/(run*.72),(a[1]-b[1])/(run*.72));
      z+=run*shape(.74,1.18);
    }
  }
  for(const [p,tip,a,width,col] of fronds){
    for(let k=0;k<4;k++){
      const t=(k+.5)/4,root=p.map((v,n)=>v+(tip[n]-v)*t);
      for(const s of [-1,1]){
        const end=point(root,a+s*1.19,width*rand(1.4,2.1),-.14-width*.39);
        const mid=root.map((v,n)=>(v+end[n])*.5);mid[2]+=.060;
        const leaf=shade(col,rand(.82,1.18));
        cloud.stroke(root,mid,.035,leaf,.97,0,.017);
        cloud.stroke(mid,end,.023,leaf,.95,0,.012);
      }
    }
  }
  for(const [bud,mass,a,col] of sprays){
    for(let k=0;k<(olive?14:9);k++){
      const angle=a+rand(-2.4,2.4),r=mass*rand(.55,1.77);
      const end=point(bud,angle,r,rand(olive?-.60:-.33,.72)*mass);
      const leaf=type==='olive'?shade(oliveLeaf[k%4],rand(.91,1.14)):
        shade(k%4===0?pineLeaf[3]:col,rand(.84,1.21)+.17*Math.max(0,Math.sin(angle)));
      const elbow=point(bud,angle,r*.46,(end[2]-bud[2])*.63);
      cloud.stroke(bud,elbow,.014+.025*mass,olive?cork:bark);
      cloud.stroke(elbow,end,.012+.016*mass,olive?wood:leaf);
      const tuft=point(elbow,angle+.19,r*.31,(end[2]-bud[2])*.30);
      cloud.stroke(elbow,tuft,.12+.113*mass,shade(leaf,.87),.86,olive?72:71,.068+.062*mass);
      cloud.add(...end,mass*.17,mass*.083,mass*.092,leaf,angle,.90,8,0,0,olive?72:71);
      if(olive){
        const shoot=point(end,angle,mass*.39,mass*.18);
        cloud.stroke(end,shoot,.026,cork);
        for(const side of [-1,1]){
          const dir=angle+side*.79,p=point(shoot,dir,.093,.05);
          cloud.add(...p,.095,.037,.026,oliveLeaf[(k+2)%4],dir,.94,8,0,0,72);
        }
      }else cloud.stroke(end,point(end,angle,mass*.48,mass*.16),mass*.063,leaf,.92,71);
    }
  }
  return treeLods(cloud,coarse);
}

export function makeForest() {
  const species=['pine','umbrella','olive','palm'],models=[];
  for(const type of species)for(let variant=0;variant<3;variant++)
    models.push(makeTree(type,517+models.length*1073));
  const scanIndex=models.length;
  models.push(makeKanaTree());
  const fanIndex=models.length;
  for(let i=0;i<4;i++)models.push(makeFanPalm(5317+1171*i,i>=2));
  const oakIndex=models.length;
  for(let i=0;i<3;i++)models.push(treeModel(1,6943+91*i));
  const juniperIndex=models.length;
  for(let i=0;i<3;i++)models.push(makeJuniper(1933+301*i));
  const trees=[],rand=random(1459);
  function plant(type,x,y,z,height) {
    const variant=Math.floor(rand(0,3));
    const model=type==='palmFan'||type==='palmClump'?fanIndex+(type==='palmClump'?2:0)+variant%2:
      type==='oak'?oakIndex+variant:type==='juniper'?juniperIndex+variant:type==='scan'?scanIndex:3*species.indexOf(type)+variant;
    const scale=height/10,angle=rand(0,TAU),c=Math.cos(angle),s=Math.sin(angle);
    const tint=rand(.88,1.10);
    trees.push({model,x,y,z,scale,c,s,tint:type==='scan'?1:tint});
  }
  // Template indices by species, for content that places trees itself.
  const three=first=>[first,first+1,first+2];
  const index={pine:three(0),umbrella:three(3),olive:three(6),palm:three(9),palmFan:[fanIndex,fanIndex+1],
    oak:three(oakIndex),juniper:three(juniperIndex),palmClump:[fanIndex+2,fanIndex+3]};
  const forest={models,trees,plant,index,isWoodlandTree:m=>m<9||(m>=oakIndex&&m<juniperIndex+3),fell};
  // The one way trees leave the world once planted (a castle, a lane, a river is put where
  // they grew): takes out every tree for which gone(tree) holds and with it its trunk, the
  // obstacle that stands exactly where the tree grew (route.obstacles), so that no felled
  // tree leaves an invisible trunk behind. The undergrowth, which has no trunks, goes where
  // under(plant) holds; solids(obstacle), if given, clears whatever else stood there too
  // (rocks, posts). Returns how many trees were felled.
  function fell(obstacles,gone,{under=gone,solids=null}={}){
    const felled=new Set(),before=trees.length;
    keepWhere(trees,t=>{if(!gone(t))return true;felled.add(t.x+','+t.y);return false});
    if(forest.understory)keepWhere(forest.understory,t=>!under(t));
    // A tree still standing on the very spot keeps its trunk.
    if(felled.size)for(const t of trees)felled.delete(t.x+','+t.y);
    if(felled.size||solids)for(const list of obstacles.values())keepWhere(list,o=>!felled.has(o.x+','+o.y)&&!solids?.(o));
    return before-trees.length;
  }
  return forest;
}
function keepWhere(list,keep){
  let n=0;
  for(const item of list)if(keep(item))list[n++]=item;
  list.length=n;
}
