import {random,rgb,shade,TAU} from './cloud.js';
import {makePath,smooth} from './regions.js';
import {westPortal,eastPortal,wawonaApproach,wawonaMain} from './yosemite-road.js';

const slate=rgb('777976'),feldspar=rgb('b5ada0'),warm=rgb('a59882'),lichens=rgb('82825d');
export function portalRockWeight(x,y){
  const west=((x-westPortal[0]+22)/83)**2+((y-westPortal[1]+4)/42)**2;
  const east=((x-eastPortal[0]-5)/43)**2+((y-eastPortal[1])/47)**2;
  return smooth(1-Math.min(west,east));
}
export function graniteColour(x,y,z){
  const mica=Math.sin(.21*x-.33*y+.30*z+.53*Math.cos(.42*x+.18*y));
  const quartz=Math.cos(.85*x+.59*y-.19*z+.40*Math.sin(.63*z));
  const rind=smooth((.5+.5*Math.sin(.09*x+.15*y+.16*z)-.56)/.38);
  return slate.map((v,k)=>(v+(.46+.21*mica+.12*quartz)*(feldspar[k]-v))*(1-.23*rind)+warm[k]*.23*rind);
}

export function addApproachRocks(land,route,detail){
  const rand=random(981732),entry=makePath(wawonaApproach),traces=[entry,wawonaMain];
  const grey=rgb('93928b');
  // Loose blocks only rest where the ground is not steeper than their talus;
  // on the cut faces they hung in the air as dark, smoky lumps.
  function resting(x,y,r){
    const e=Math.max(.5,r);
    const gx=(route.surface(x+e,y)-route.surface(x-e,y))/(2*e),gy=(route.surface(x,y+e)-route.surface(x,y-e))/(2*e);
    return Math.hypot(gx,gy)<.72;
  }
  function block(x,y,long,wide,high,dir,shadeFactor){
    const near=route.nearest(x,y);
    if(near.d<6.4+long||route.yosemitePaved(x,y)>.01||!resting(x,y,long))return;
    const z=route.surface(x,y,near)-.16*high;
    const col=shade(graniteColour(x,y,z),shadeFactor),c=Math.cos(dir),s=Math.sin(dir);
    // Fused slabs have separate caps and side faces. A bevel along the joint
    // remains legible from both directions without oversized tangent ellipses.
    detail.clast(x,y,z,long,wide,high,dir,col,48);
    land.add(x,y,z+high*.43,long*.54,wide*.54,high*.48,shade(col,.79),dir,.995,8,0,0,32);
    for(let k=0;k<4;k++){
      const along=(k-1.45)*long*.34,across=wide*(.13*Math.sin(k*2+x));
      land.add(x+c*along-s*across,y+s*along+c*across,z+high*(.65+.08*Math.sin(k*1.7+x)),
        long*.33,wide*.53,high*.28,shade(col,.83+.04*k),dir,.985,8,0,0,32);
    }
  }
  for(const trace of traces){
    for(let station=2;station<trace.length;station+=rand(2.5,6.9)){
      const p=trace.at(station);
      if(p.x> -1300||p.y> -443)continue;
      const weight=.25+.75*smooth((-459-p.y)/410),side=rand(0,1)<.5?-1:1;
      if(rand(0,1)>weight)continue;
      const dist=rand(9,53),cx=p.x+p.nx*dist*side,cy=p.y+p.ny*dist*side;
      const a=.27+.70*Math.sin(.053*cx+.022*cy)+rand(-.31,.31);
      const n=Math.floor(rand(4,12)),shelf=rand(.53,1.58)*(.65+.63*portalRockWeight(cx,cy));
      for(let j=0;j<n;j++){
        const along=rand(-7,7),cross=rand(-2.8,2.8);
        const x=cx+Math.cos(a)*along-Math.sin(a)*cross,y=cy+Math.sin(a)*along+Math.cos(a)*cross;
        const r=shelf*rand(.55,2.5)*(1-.18*Math.abs(along)/7);
        block(x,y,r*1.53,r*rand(.72,1.17),r*rand(.60,1.45),a+rand(-.36,.36),rand(.80,1.14));
      }
      // An apron of broken fragments runs downhill from the largest jointed blocks.
      const hx=route.surface(cx+.5,cy)-route.surface(cx-.5,cy),hy=route.surface(cx,cy+.5)-route.surface(cx,cy-.5);
      const norm=Math.max(.08,Math.hypot(hx,hy));
      for(let k=0;k<15;k++){
        const run=rand(1.3,10),x=cx-run*hx/norm+rand(-4.5,4.5),y=cy-run*hy/norm+rand(-4.5,4.5);
        const r=rand(.13,.74)*shelf;
        if(route.nearest(x,y).d<6.4+r||route.yosemitePaved(x,y)>.01||!resting(x,y,r))continue;
        const z=route.surface(x,y),dir=a+rand(-.94,.94);
        land.add(x,y,z+r*.23,r,r*.75,r*.46,shade(k%6?grey:lichens,rand(.79,1.08)),dir,.985,8,0,0,32);
        if(k%3===0)detail.clast(x,y,z-.02,r*1.1,r*.73,r*.73,dir,grey,48);
      }
    }
  }
}

export function addApproachConifers(land,first,route,height){
  const forest=land.forest,rand=random(59221),entry=makePath(wawonaApproach);
  const patches=new Map();
  function space(x,y){return Math.floor(x/4)+','+Math.floor(y/4);}
  function tree(x,y,scale,species){
    const ix=Math.floor(x/4),iy=Math.floor(y/4);
    for(let i=ix-1;i<=ix+1;i++)for(let j=iy-1;j<=iy+1;j++){
      if((patches.get(i+','+j)??[]).some(t=>(t.x-x)**2+(t.y-y)**2<(1.1+scale*.96)**2))return false;
    }
    const a=rand(0,TAU),z=height(x,y);
    const t={x,y,z,scale,c:Math.cos(a),s:Math.sin(a),model:first+species,tint:rand(.84,1.08)};
    forest.trees.push(t);
    const key=space(x,y);
    if(!patches.has(key))patches.set(key,[]);
    patches.get(key).push(t);
    const collision=Math.floor(x/20)+','+Math.floor(y/20);
    if(!route.obstacles.has(collision))route.obstacles.set(collision,[]);
    route.obstacles.get(collision).push({x,y,r:scale*.21});
    return true;
  }
  function canGrow(x,y){
    return route.nearest(x,y).d>8.5&&Math.hypot(x-westPortal[0],y-westPortal[1])>17&&route.yosemitePaved(x,y)<.01;
  }
  for(let s=0;s<entry.length;s+=rand(3.2,6.4)){
    const p=entry.at(s),density=smooth((-490-p.y)/281);
    if(rand(0,1)>density*(.62+.23*Math.sin(.034*s)))continue;
    const side=rand(0,1)<.5?-1:1,dist=rand(11,83),cx=p.x+p.nx*dist*side,cy=p.y+p.ny*dist*side;
    for(let n=0;n<6;n++){
      const x=cx+rand(-8,8),y=cy+rand(-8,8);
      if(!canGrow(x,y))continue;
      const gx=height(x+.5,y)-height(x-.5,y),gy=height(x,y+.5)-height(x,y-.5);
      if(Math.hypot(gx,gy)>.71)continue;
      tree(x,y,rand(.30,.83)*(.68+.32*density),Math.floor(rand(0,4)));
    }
  }
  // Mixed-age stands extend into the hollows beyond the road. Long, open
  // exposures between them leave sections of the granite ridge in sight.
  const sprig=rgb('6c7755'),branch=rgb('685647'),straw=rgb('b0a378');
  for(let group=0;group<160;group++){
    const cx=rand(-1630,-1363),cy=rand(-1110,-804);
    const wet=.56+.24*Math.cos((cx+.47*cy)*.048)+.18*Math.sin(cy*.077);
    if(rand(0,1)>wet)continue;
    const young=rand(0,1)<.28,spread=rand(7,28),deep=rand(4,16),angle=rand(-1.5,1.5);
    const c=Math.cos(angle),s=Math.sin(angle),n=Math.floor(rand(5,14));
    const fir=rand(0,1)<.55,adultSize=rand(.77,1.48);
    for(let j=0;j<n;j++){
      const r=Math.sqrt(rand(0,1)),a=rand(0,TAU),dx=spread*r*Math.cos(a),dy=deep*r*Math.sin(a);
      const x=cx+c*dx-s*dy,y=cy+s*dx+c*dy;
      if(!canGrow(x,y))continue;
      const slope=Math.hypot(height(x+.6,y)-height(x-.6,y),height(x,y+.6)-height(x,y-.6))/1.2;
      if(rand(0,1)<smooth((slope-.41)/.47))continue;
      const sapling=rand(0,1)<(young?.65:.17)+.14*r*r;
      const scale=adultSize*(sapling?rand(.16,.47):rand(.67,1.03));
      const species=(rand(0,1)<.75?Number(!fir):Number(fir))+(rand(0,1)<.50?0:2);
      if(!tree(x,y,scale,species)||rand(0,1)>.55)continue;
      const bushX=x+rand(-2.2,2.2),bushY=y+rand(-2.2,2.2);
      if(!canGrow(bushX,bushY))continue;
      const z=height(bushX,bushY),h=rand(.26,.94);
      for(let arm=0;arm<7;arm++){
        const a=rand(0,TAU),r=rand(.32,1.)*h,bx=bushX+r*Math.cos(a),by=bushY+r*Math.sin(a),bz=z+h*rand(.52,1.12);
        land.stroke([bushX,bushY,z],[bx,by,bz],.047*h,branch,.92);
        land.add(bx,by,bz,.35*h,.22*h,.22*h,shade(arm%5?sprig:straw,rand(.86,1.11)),a,.89);
      }
    }
  }
}
