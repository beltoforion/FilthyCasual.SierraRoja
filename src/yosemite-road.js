import {clamp} from './cloud.js';
import {circuitToWorld,makePath,smooth} from './regions.js';
import {wawonaRoads} from './assets/yosemite-roads.js';

const features=new Map(wawonaRoads.map(f=>[f.id,f]));
// Preserve the survey through Tunnel View, then stop opposite the chosen
// shoulder at the closest point on the eastbound NPS centreline.
function endingAt(points,x,y){
  let best=Infinity,index=0,end;
  for(let i=1;i<points.length;i++){
    const [ax,ay]=points[i-1],dx=points[i][0]-ax,dy=points[i][1]-ay;
    const t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy),0,1);
    const px=ax+dx*t,py=ay+dy*t,d=(px-x)**2+(py-y)**2;
    if(d<best){best=d;index=i;end=[px,py]}
  }
  return [...points.slice(0,index),end];
}
export const [westPortal,eastPortal]=features.get(770).points;
const boreSteps=Math.ceil(Math.hypot(eastPortal[0]-westPortal[0],eastPortal[1]-westPortal[1])/4);
const boreStations=Array.from({length:boreSteps-1},(_,i)=>westPortal.map((a,k)=>a+(eastPortal[k]-a)*(i+1)/boreSteps));
const alignment=[...features.get(778).points,...boreStations,eastPortal,...features.get(772).points.slice(1)];
export const wawonaMain=makePath(endingAt(alignment,-1326.4,-1030.0),false,7);
export const wawonaEnd=wawonaMain.points.at(-1);
export const wawonaBranches=[36,39].map(id=>Object.assign(makePath(features.get(id).points),{npsId:id,pavedByTurnout:true}));
// This connector belongs to the fictional circuit. Clamped cubic B-splines
// round the contour bends and join the surveyed road on its first tangent.
function makeAccessPoints(){
  const first=circuitToWorld(-106,-22),last=wawonaMain.points[0],entry=wawonaMain.at(0);
  const controls=[first,[-1019,-253],[-1064,-301],[-1115,-330],[-1200,-356],[-1255,-406],[-1228,-450],
    [-1150,-488],[-1147,-548],[-1235,-568],[-1310,-593],[-1362,-615],[-1378,-654],
    [-1438,-685],[-1492,-728],[-1546,-771],[-1559,-811],[-1536,-858],[-1524,-900],[-1548,-936],
    [-1574,-968],[-1577,-1015],[-1536,-1051],[last[0]+entry.ny*38,last[1]-entry.nx*38],last];
  const extrapolate=(a,b)=>a.map((v,k)=>2*v-b[k]);
  const knots=[extrapolate(first,controls[1]),...controls,extrapolate(last,controls.at(-2))],points=[];
  for(let i=1;i<knots.length-2;i++){
    const [a,b,c,d]=knots.slice(i-1,i+3);
    const steps=Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/2.0);
    for(let j=0;j<steps;j++){
      const t=j/steps,t2=t*t,t3=t2*t;
      points.push(b.map((v,k)=>((1-t)**3*a[k]+(4-6*t2+3*t3)*v+(1+3*t+3*t2-3*t3)*c[k]+t3*d[k])/6));
    }
  }
  points[0]=first;points.push(last);return points;
}
export const wawonaApproach=makeAccessPoints();
export const wawonaAccess=makePath(wawonaApproach,false,23);
// The compressed surveyed switchbacks change curvature more quickly than a
// full-width road can change crossfall. Give both sides of the data seam a
// shared 42 m transition, while retaining every surveyed XY coordinate.
function fitCrossfall(){
  const accessLength=wawonaAccess.length,mainLength=wawonaMain.length;
  const bankAt=s=>s<0?wawonaAccess.at(accessLength+s).bank:wawonaMain.at(s).bank;
  function fit(s){
    let sum=0,weight=0;
    for(let d=-21;d<=21;d++){
      const w=(1-(d/22)**2)**2;
      sum+=w*bankAt(s+d);weight+=w;
    }
    const blend=smooth((s+48)/20),end=smooth((mainLength-s)/16);
    return bankAt(s)*(1-blend)+clamp(sum/weight,-.05,.05)*blend*end;
  }
  const spans=[...wawonaAccess.segments.filter(k=>k.start>accessLength-50).map(k=>[k,k.start-accessLength]),
    ...wawonaMain.segments.map(k=>[k,k.start])];
  // Read every original sample before changing either path's interpolation.
  const values=spans.map(([,s])=>fit(s));
  spans.forEach(([p],i)=>{p.bank=values[i];p.dBank=(values[i+1]??0)-p.bank});
}
fitCrossfall();
const dx=eastPortal[0]-westPortal[0],dy=eastPortal[1]-westPortal[1];
export const boreLength=Math.hypot(dx,dy),boreX=dx/boreLength,boreY=dy/boreLength;
export const tunnelHeading=Math.atan2(boreX,boreY);
export const boreXY=(s,u=0)=>[westPortal[0]+s*boreX-u*boreY,westPortal[1]+s*boreY+u*boreX];
function station(x,y){
  const dx=x-westPortal[0],dy=y-westPortal[1];
  return [dx*boreX+dy*boreY,-dx*boreY+dy*boreX];
}
const north=wawonaBranches[0].points.map(([x,y])=>station(x,y));
// Retain the survey axis. Widen only the cross section so two full-sized cars
// can park beyond the two traffic lanes in the compressed valley.
export const terrace={start:Math.min(...north.map(p=>p[0]))+.04,end:Math.max(...north.map(p=>p[0]))+6.6,
  edge:Math.max(...north.map(p=>p[1]))+7.9};
export function northApron(s,u){
  return Math.min(s-terrace.start,terrace.end-s,u-.25,terrace.edge-u,u-3.1+.63*(s-terrace.start));
}
function pathDistance(path,x,y){
  let best=Infinity;
  for(const p of path.segments){
    const t=clamp(((x-p.x)*p.dx+(y-p.y)*p.dy)/(p.len*p.len),0,1);
    best=Math.min(best,(x-p.x-t*p.dx)**2+(y-p.y-t*p.dy)**2);
  }
  return Math.sqrt(best);
}
const exitRoad=makePath(features.get(772).points.slice(0,20));
export function southApron(x,y){
  return Math.min(2.45-pathDistance(wawonaBranches[1],x,y),pathDistance(exitRoad,x,y)-3.65);
}
export function turnoutCoverage(x,y){
  const [s,u]=station(x,y);
  if(s<-.9||s>boreLength+16||Math.abs(u)>15)return 0;
  return smooth(Math.max(northApron(s,u)+1.4,southApron(x,y)+1.4,Math.min(s+1,boreLength+1-s,5.25-Math.abs(u))+1));
}
export function createRoadGrade(sampleHeight){
  const path=wawonaMain,start=path.segments.find(p=>p.x===westPortal[0]&&p.y===westPortal[1]).start,end=start+boreLength;
  // The LiDAR returns the mountain above the tunnel. Sample open pavement at
  // both portals and interpolate the tunnel floor between those elevations.
  const zAt=s=>{const p=path.at(s);return sampleHeight(p.x,p.y)};
  const z0=(zAt(start-2)+zAt(start-4))*.5,z1=(zAt(end+2)+zAt(end+4))*.5;
  const floor=s=>z0+(z1-z0)*(s-start+3)/(boreLength+6);
  function grade(s){
    if(s>=start-3&&s<=end+3)return floor(s);
    const sampled=(zAt(s-1.6)+2*zAt(s)+zAt(s+1.6))*.25;
    const fade=s<start?smooth((s-start+9)/6):smooth((end+9-s)/6);
    return sampled+(floor(s)-sampled)*fade;
  }
  // Keep the NPS alignment and ease individual DEM cells into long vertical
  // curves. The bore itself is already a single, nearly constant gradient.
  const stations=Math.ceil(path.length)+1,low=[],high=[],profile=[];
  for(let i=0;i<stations;i++)low[i]=high[i]=grade(i);
  for(const dir of [1,-1]){
    for(let i=dir===1?1:stations-2;i>=0&&i<stations;i+=dir){
      low[i]=Math.min(low[i],low[i-dir]+.125);high[i]=Math.max(high[i],high[i-dir]-.125);
    }
  }
  for(let i=0;i<stations;i++){
    let sum=0,w=0;
    for(let j=-13;j<=13;j++){
      const index=clamp(i+j,0,stations-1),weight=Math.exp(-.5*(j/5.0)**2);
      sum+=.5*weight*(low[index]+high[index]);w+=weight;
    }
    profile[i]=sum/w;
  }
  const fitted=s=>{
    const f=clamp(s,0,stations-1),i=Math.floor(f);
    return profile[i]+(f-i)*((profile[i+1]??profile[i])-profile[i]);
  };
  const tiles=new Map(),cell=16,key=(x,y)=>Math.floor(x/cell)+','+Math.floor(y/cell);
  function addRoad(trace,step,z,ramp=()=>1){
    let a=trace.at(0),za=z(0),ra=ramp(0);
    for(let s=step;s<trace.length+step;s+=step){
      const b=trace.at(s),zb=z(s),rb=ramp(s),dx=b.x-a.x,dy=b.y-a.y;
      const skirt=t=>trace===path?1-smooth((t-31)/22):1;
      const wa=skirt(s-step),wb=skirt(s);
      const seg={x:a.x,y:a.y,dx,dy,za,dz:zb-za,l2:dx*dx+dy*dy,ra,dr:rb-ra,wa,dw:wb-wa,
        terminal:trace===path&&s>=path.length};
      const reach=13+74*Math.max(wa,wb);
      for(let i=Math.floor((Math.min(a.x,b.x)-reach)/cell);i<=Math.floor((Math.max(a.x,b.x)+reach)/cell);i++)
        for(let j=Math.floor((Math.min(a.y,b.y)-reach)/cell);j<=Math.floor((Math.max(a.y,b.y)+reach)/cell);j++){
        const k=i+','+j;if(!tiles.has(k))tiles.set(k,[]);tiles.get(k).push(seg);
      }
      a=b;za=zb;ra=rb;
    }
  }
  addRoad(path,1.5,fitted);
  // Only form the final earthwork here. The rest of the approach shares its
  // fitted grade and the turnoff elevation with the driving network.
  const approachLength=345;
  const approach={length:approachLength,at:s=>wawonaAccess.at(wawonaAccess.length-approachLength+s)};
  addRoad(approach,4,()=>fitted(0),s=>smooth(s/approachLength));
  return (x,y,terrain)=>{
    if(x< -1635||x> -1213||y< -1120||y> -530)return terrain;
    const list=tiles.get(key(x,y));if(!list)return terrain;
    let best=Infinity,h=terrain,skirt=0,endFade=1;
    for(const p of list){
      const t=clamp(((x-p.x)*p.dx+(y-p.y)*p.dy)/p.l2,0,1);
      const d=(x-p.x-p.dx*t)**2+(y-p.y-p.dy*t)**2;
      if(d<best){
        best=d;h=terrain+(p.za+t*p.dz-terrain)*(p.ra+t*p.dr);skirt=p.wa+t*p.dw;
        endFade=p.terminal?1-smooth(((x-wawonaEnd[0])*p.dx+(y-wawonaEnd[1])*p.dy)/(2.5*Math.sqrt(p.l2))):1;
      }
    }
    const bankWidth=5.7+skirt*Math.min(74,1.3*Math.abs(h-terrain));
    let influence=smooth((6.6+bankWidth-Math.sqrt(best))/bankWidth);
    const [s,u]=station(x,y);
    if(s>boreLength-3&&s<boreLength+15&&u>-.75&&u<terrace.edge+5){
      const pad=smooth((northApron(s,u)+3)/3);
      h+=pad*(floor(start+s)-h);influence=Math.max(influence,pad);
    }
    return terrain+(h-terrain)*influence*endFade;
  };
}
