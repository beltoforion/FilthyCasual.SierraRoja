import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';

const greens=['465934','536c39','688044','768e49','869950'].map(rgb);
const dry=rgb('ada369'),pollen=rgb('c5b887'),husks=rgb('718640'),stem=rgb('6d8346');
const point=(p,a,r,h)=>[p[0]+r*Math.cos(a),p[1]+r*Math.sin(a),p[2]+h];
const rowSpace=.90,spacing=.48,cols=4,rows=2;
export const cornBounds={west:164.5,east:281.5,south:13,north:73};

function patchModel(seed){
  const cloud=new Cloud(1800),rand=random(seed),stalks=[];
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const x=(col-(cols-1)/2)*spacing+rand(-.08,.08),y=(row-.5)*rowSpace+rand(-.06,.06);
    const h=rand(2.07,2.77),a=rand(0,TAU),lean=rand(.04,.18);
    const spine=t=>point([x,y,-.04],a,lean*t*t,h*t);
    const leaves=[];
    for(let i=0;i<9;i++){
      const t=(i+rand(.00,.38))/9,angle=a+i*Math.PI+rand(-.44,.44);
      const root=spine(.13+.73*t),length=(.57+.40*Math.sin(Math.PI*t))*rand(.82,1.10);
      const rise=.22+.20*t,drop=rand(.19,.42)*(1.13-.49*t);
      const col=i<2&&rand(0,1)<.47?dry:greens[(i+seed)%5];
      const leafAt=u=>point(root,angle+.13*Math.sin(u*Math.PI),length*u,rise*Math.sin(Math.PI*.78*u)-drop*u*u);
      leaves.push({root,leafAt,col,angle});
    }
    const ear=spine(rand(.48,.59));
    stalks.push({spine,leaves,ear,a,h,tassel:spine(.982)});
    // At a distance each upright plant retains its crown and tasseled tip.
    cloud.stroke(spine(.06),spine(.88),.12,shade(greens[1],.91),.90,105,.085);
    for(const i of [1,3,5,7]){
      const l=leaves[i];cloud.stroke(l.leafAt(.19),l.leafAt(.85),.16,l.col,.88,105,.08);
    }
    cloud.add(...spine(.98),.085,.06,.113,pollen,a,.81,8,0,0,106);
  }
  const coarse=cloud.count;
  for(const s of stalks){
    cloud.stroke(s.spine(.00),s.spine(.55),.037,shade(stem,.79),.99,106);
    cloud.stroke(s.spine(.51),s.spine(.988),.024,stem,.99,106);
    for(const [i,l] of s.leaves.entries()){
      const width=.082+.020*Math.sin(Math.PI*i/9);
      for(let j=0;j<3;j++){
        const t=j/3;
        cloud.stroke(l.leafAt(t),l.leafAt(t+1/3),width*(j===2?.55:1),
          shade(l.col,j===0?.81:j===1?1.07:.96),.96,106,.026);
      }
    }
    const top=point(s.ear,s.a,.098,.26);
    cloud.stroke(s.ear,top,.048,husks,.99,106,.040);
    for(const side of [-1,1])cloud.stroke(s.ear,point(top,s.a+side,.081,.082),.031,shade(husks,side>0?1.12:.85),.95,106);
    for(let j=0;j<6;j++){
      const a=s.a+TAU*j/6,tip=point(s.tassel,a,rand(.09,.18),rand(.12,.27));
      cloud.stroke(s.tassel,tip,.014,pollen,.94,106);
    }
  }
  const medium=cloud.count;
  for(const s of stalks){
    for(let j=1;j<8;j++){
      const joint=s.spine(j*.116);
      cloud.add(...joint,.041,.039,.025,shade(stem,1.1),0,.99,8,0,0,107);
    }
    for(const l of s.leaves){
      for(let j=0;j<3;j++){
        const t=(j+.26)/3,edge=point(l.leafAt(t),l.angle+Math.PI*.50,.044,0);
        cloud.stroke(edge,l.leafAt(t+.18),.013,shade(l.col,1.22),.95,107,.009);
      }
    }
    const silk=point(s.ear,s.a,.092,.259);
    for(let j=0;j<4;j++)cloud.stroke(silk,point(silk,s.a+j,rand(.04,.07),rand(.02,.07)),.009,pollen,.94,107);
  }
  return {cloud,coarse,medium,crop:true};
}

export function addCornfield(land,route,height){
  const {west,east,south,north}=cornBounds,forest=land.forest,first=forest.models.length;
  const soil=['725b41','82674b','967b56','796749'].map(rgb),rand=random(0x7143a8);
  for(let k=0;k<6;k++)forest.models.push(patchModel(359+k*137));
  for(let j=0;j<Math.floor((north-south)/(rows*rowSpace));j++){
    // Paired service-wheel tracks remain open along the entire working row.
    const y=south+(j+.53)*rows*rowSpace;
    for(let x=west+.81;x<east-.78;x+=cols*spacing){
      const drift=.17*Math.sin(x*.038+j*.081),yy=y+drift;
      const near=route.nearest(x,yy);if(near.d<7.20)continue;
      const z=height(x,yy),gx=(height(x+.5,yy)-height(x-.5,yy)),gy=height(x,yy+.5)-height(x,yy-.5);
      const grade=128+Math.round(clamp(gx,-1.27,1.27)*100)+256*(128+Math.round(clamp(gy,-1.27,1.27)*100));
      const track=j%21===6||j%21===8;
      for(let k=0;k<2;k++){
        const v=(k-.5)*rowSpace;
        land.add(x,yy+v,z+v*gy+.037,1.13,track?.51:.38,.054,shade(soil[track?0:(j+k)%3+1],rand(.85,1.04)),0,.94,3,gx,gy);
      }
      if(track||rand(0,1)<.026)continue;
      const edge=clamp(Math.min(x-west,east-x,yy-south,north-yy)/3.3,0,1);
      const scale=(.82+.18*edge)*rand(.91,1.05),a=rand(-.05,.05)+(rand(0,1)<.5?Math.PI:0);
      forest.understory.push({model:first+Math.floor(rand(0,6)),x,y:yy,z:z-.02,scale,
        c:Math.cos(a),s:Math.sin(a),tint:-rand(.88,1.08),grade});
    }
  }
}
