import {clamp} from './cloud.js';
import {circuitToWorld,makePath,smooth} from './regions.js';

// Both roads meet on a straight tangent above the head of the valley.
function rounded(controls){
  const first=controls[0],last=controls.at(-1);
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
const saddle=[-1492,-998];
export const wawonaApproach=rounded([circuitToWorld(-106,-22),[-1019,-253],[-1064,-301],[-1115,-330],[-1200,-356],[-1255,-406],[-1228,-450],
  [-1150,-488],[-1147,-548],[-1235,-568],[-1310,-593],[-1362,-615],[-1378,-654],
  [-1438,-685],[-1492,-728],[-1546,-771],[-1559,-811],[-1536,-858],[-1524,-900],[-1548,-936],
  [-1582,-968],[-1585,-1000],[-1563,-1016],[-1528,-1008],saddle]);
export const wawonaAccess=makePath(wawonaApproach,false,23);
export const wawonaMain=makePath(rounded([saddle,[-1456,-988],[-1421,-991],[-1377,-1017],
  [-1330,-1011],[-1300,-1002],[-1257,-996],[-1221,-998],[-1196,-1004]]),false,23);

// Ease the crossfall through the join and bring it to zero at the end.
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
