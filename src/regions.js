import {clamp} from './cloud.js';

export const shoreline=y=>682+26*Math.sin(y/129)+10*Math.sin(y/52);
export const gridX=[320,368,416,464,512],gridY=[-96,-48,0,48,96];
export const inTown=(x,y)=>x>296&&x<538&&Math.abs(y)<123;
export const coastRoad=y=>shoreline(y)-27;
export const places=[
  {name:'Puerto Sol',type:'City',x:417.75,y:-67,angle:0,color:'#e8ac81'},
  {name:'Costa Clara',type:'Coast',x:coastRoad(55)-1.75,y:55,angle:Math.PI+.24,color:'#83cece'},
  {name:'Arco Rojo',type:'Desert',x:311.75,y:-692,angle:Math.PI,color:'#dc8555'},
  {name:'Pinar Alto',type:'Forest',x:0,y:0,angle:0,color:'#a2bd92'},
  {name:'Vega Dorada',type:'Farmland',x:241,y:1.75,angle:-Math.PI/2,color:'#d4bc70'}
];
export const smooth=t=>(t=clamp(t,0,1),t*t*(3-2*t));

export function circuitToWorld(kx,ky){
  const x=kx*10,y=ky*10,entry=smooth((Math.hypot(x,y)-85)/100);
  return [x+(25*(1-Math.cos(y/65))+9*(1-Math.cos(y/29)))*entry,y+16*Math.sin(x/69)];
}

// Gravel thins out into the surrounding vegetation at the unfinished town edges.
export function townGravel(x,y){
  const inside=Math.min(x-296,538-x,123-Math.abs(y));
  const edge=2.25*Math.sin(x*.15+y*.11)+1.6*Math.cos(x*.26-y*.13);
  return smooth((inside+edge+6)/9);
}

export function makePath(points,closed=false,bankRunoff=0){
  const seg=[],starts=[];
  let length=0;
  for(let i=0;i<points.length-(closed?0:1);i++){
    const [x,y]=points[i],end=points[(i+1)%points.length],dx=end[0]-x,dy=end[1]-y,len=Math.hypot(dx,dy);
    if(len<.001)continue;
    starts.push(length);seg.push({x,y,dx,dy,len,start:length,nx:dy/len,ny:-dx/len,bank:0});length+=len;
  }
  if(bankRunoff){
    const curvature=[];
    for(let i=0;i<seg.length;i++){
      const p=seg[i],prev=i?seg[i-1]:closed?seg[seg.length-1]:p;
      const nx=prev.dy/prev.len+p.dy/p.len,ny=-prev.dx/prev.len-p.dx/p.len;
      const norm=Math.hypot(nx,ny);
      if(norm>1e-8){p.nx=nx/norm;p.ny=ny/norm}
      const turn=Math.atan2(prev.dx*p.dy-prev.dy*p.dx,prev.dx*p.dx+prev.dy*p.dy);
      curvature.push(2*turn/(prev.len+p.len));
    }
    // Ease the crossfall in over a physical distance on either side of each turn.
    for(let i=0;i<seg.length;i++){
      let sum=curvature[i]*seg[i].len,weight=seg[i].len;
      for(const dir of [-1,1]){
        let distance=0,j=i;
        do{
          if(!closed&&(j+dir<0||j+dir>=seg.length))break;
          const next=(j+dir+seg.length)%seg.length;
          distance+=dir===1?seg[j].len:seg[next].len;j=next;
          if(distance>=bankRunoff||j===i)break;
          const w=(1-distance/bankRunoff)*seg[j].len;
          sum+=w*curvature[j];weight+=w;
        }while(true);
      }
      seg[i].bank=clamp(12*sum/weight,-.09,.09);
    }
    if(!closed)seg[0].bank=0;
  }
  for(let i=0;i<seg.length;i++){
    const p=seg[i];
    let end=p;
    if(bankRunoff)end=seg[i+1]||(closed?seg[0]:{nx:p.dy/p.len,ny:-p.dx/p.len,bank:0});
    p.dnx=end.nx-p.nx;p.dny=end.ny-p.ny;p.dBank=end.bank-p.bank;
  }
  function at(s){
    s=closed?(s%length+length)%length:clamp(s,0,length);
    let lo=0,hi=seg.length;
    while(lo+1<hi){const mid=(lo+hi)>>1;if(starts[mid]<=s)lo=mid;else hi=mid}
    const p=seg[lo],t=(s-p.start)/p.len;
    const nx=p.nx+t*p.dnx,ny=p.ny+t*p.dny,norm=Math.hypot(nx,ny);
    return {x:p.x+t*p.dx,y:p.y+t*p.dy,nx:nx/norm,ny:ny/norm,bank:p.bank+t*p.dBank,
      bankSlope:p.dBank/p.len,curvature:(nx*p.dny-ny*p.dnx)/(norm*norm*p.len)};
  }
  return {points,closed,segments:seg,length,at};
}

// Replaces every corner of a polyline by a circular arc, so a road bends instead of kinking.
// The arc's tangent points stay within the middle of each leg; the end points are kept.
export function roundCorners(points,radius=90,step=4){
  const out=[points[0]];
  for(let i=1;i<points.length-1;i++){
    const [px,py]=points[i-1],[cx,cy]=points[i],[nx,ny]=points[i+1];
    const ax=cx-px,ay=cy-py,bx=nx-cx,by=ny-cy,la=Math.hypot(ax,ay),lb=Math.hypot(bx,by);
    const turn=Math.atan2(ax*by-ay*bx,ax*bx+ay*by),half=Math.tan(Math.abs(turn)/2);
    if(Math.abs(turn)<1e-4){out.push(points[i]);continue}
    const r=Math.min(radius,.45*Math.min(la,lb)/half),reach=r*half;
    const sx=cx-ax/la*reach,sy=cy-ay/la*reach,side=Math.sign(turn);
    // Centre of the arc lies to the inside of the turn, one radius away from the first tangent point.
    const ox=sx-side*ay/la*r,oy=sy+side*ax/la*r,start=Math.atan2(sy-oy,sx-ox);
    const n=Math.max(2,Math.ceil(Math.abs(turn)*r/step));
    for(let k=0;k<=n;k++){const a=start+turn*k/n;out.push([ox+Math.cos(a)*r,oy+Math.sin(a)*r])}
  }
  out.push(points[points.length-1]);
  return out;
}

export const southTownRoad=[[416,-96],[416,-250],[363,-422],[310,-550],[310,-710]];
// The desert road leaves the coast and bends past the south town; the town road joins it
// exactly on its rounded bend, so neither has a kink and the junction stays closed.
const desertCorners=[[coastRoad(-650),-650],[570,-715],[460,-736],[310,-710],[180,-765]];
const desertHead=roundCorners(desertCorners);
const junction=desertHead.reduce((best,p,i)=>Math.hypot(p[0]-310,p[1]+710)<Math.hypot(desertHead[best][0]-310,desertHead[best][1]+710)?i:best,0);
export const desertToTown=desertHead.slice(0,junction+1);
export const townRoadPoints=roundCorners([...southTownRoad.slice(0,-1),desertHead[junction]]);

export function connections(end,south){
  const coast=Array.from({length:111},(_,i)=>[coastRoad(i*10-650),i*10-650]);
  return [
    ...gridX.map(x=>{
      const road=makePath(gridY.map(y=>[x,y]));
      road.crossings=road.segments.map(s=>s.start+s.len-6.65);
      return road;
    }),
    ...gridY.map(y=>makePath(gridX.map(x=>[x,y]))),
    makePath([[0,0],[320,0]]),
    makePath([[512,0],[coastRoad(0),0]]),
    makePath(coast),
    makePath(roundCorners([...desertCorners,south])),
    makePath(townRoadPoints),
    makePath(roundCorners([[coastRoad(450),450],[570,535],[420,610],[320,742],end]))
  ];
}
