// Fixed geology, random activation. Each swarm has its own strike (degrees
// east of north), length and transverse dispersion. Positions within it
// cluster around offset, overlapping strands. Distances are in metres.
import {random,clamp} from './cloud.js';
import {smooth} from './regions.js';

export const fractures=[],tindars=[];
const draw=random(0xe14a23);
function trace(x,y,bearing,length){
  const n=Math.ceil(length/32),ds=length/n,points=[];
  let a=bearing*Math.PI/180,bend=0;
  for(let i=0;i<=n;i++){
    points.push([x,y]);
    bend=clamp(bend*.72+draw(-.085,.085),-.17,.17);
    x+=ds*Math.sin(a+bend);y+=ds*Math.cos(a+bend);
  }
  return {length,points,ds};
}

// An arc-length coordinate keeps the speed of propagation and the spacing
// of the vents independent of strike. The last two values are the tangent.
export function station(t,s){
  const f=clamp(s,0,t.length)/t.ds,i=Math.min(t.points.length-2,Math.floor(f));
  const [x,y]=t.points[i],[u,v]=t.points[i+1];
  return [x+(f-i)*(u-x),y+(f-i)*(v-y),(u-x)/t.ds,(v-y)/t.ds];
}
for(const [x,y,bearing,span,width,count] of [
  [-2780,-1150,30,1220,152,17],[-2320,-410,39,840,120,12],
  [-1810,320,31,1150,210,23],[-1250,970,38,790,135,18],
  [-960,1510,22,710,90,8],[-1430,1680,64,560,64,6],
  [-1600,-1230,37,850,92,9],[-1150,-460,28,730,125,8],
  [-770,260,32,1180,166,19],[-155,1000,46,850,135,9],
  [373,1550,30,440,64,5],[-147,-1210,24,930,140,11],
  [314,-390,38,620,85,6],[-2920,750,14,610,75,5]
]){
  const a=bearing*Math.PI/180,s=Math.sin(a),c=Math.cos(a);
  for(let i=0;i<count;i++){
    const length=Math.floor(i===0?span*draw(.81,1):85+draw(0,1)**2*span*.51);
    const along=draw(-.56,.56)*(span-length)-length/2;
    const cross=width*(draw(-.68,.68)+draw(-.63,.63));
    const t=trace(x+along*s+cross*c,y+along*c-cross*s,bearing+draw(-8,8),length);
    if(t.points.every(([x,y])=>x>-3200&&x<625&&y>-1720&&y<1960))fractures.push(t);
  }
}

// Old, positive-relief volcanic ridges (tindars) are distinct from the
// tensional fractures. Index their segments once for terrain sampling.
const hills=new Map();
for(const [x,y,bearing,length,h] of [
  [-3090,-1560,29,403,17],[-2690,-900,38,314,12],[-2090,-90,26,450,16],
  [-1770,538,34,214,11],[-1430,1085,36,305,13],[-802,1350,26,352,17],
  [-570,362,41,372,16],[-265,695,44,330,11],[-222,-1550,19,351,15],
  [-3020,458,22,260,13]
]){
  const t=trace(x,y,bearing,length);
  tindars.push(t);
  for(let i=0;i<t.points.length-1;i++){
    const [a,b]=t.points[i],[u,v]=t.points[i+1];
    const part={a,b,dx:(u-a)/t.ds,dy:(v-b)/t.ds,start:i*t.ds,t,h};
    for(let j=Math.floor((b-50)/128);j<=Math.floor((v+50)/128);j++)
      for(let k=Math.floor((a-50)/128);k<=Math.floor((u+50)/128);k++){
        const key=j*128+k;
        if(!hills.has(key))hills.set(key,[]);
        hills.get(key).push(part);
      }
  }
}
export function ridgeHeight(x,y){
  const parts=hills.get(Math.floor(y/128)*128+Math.floor(x/128));
  if(!parts)return 0;
  let height=0;
  for(const p of parts){
    const u=x-p.a,v=y-p.b,s=clamp(u*p.dx+v*p.dy,0,p.t.ds);
    const d=(u-s*p.dx)**2+(v-s*p.dy)**2;
    if(d>=2500)continue;
    const l=s+p.start,flank=smooth(1-Math.sqrt(d)/50);
    const cap=smooth(Math.min(l,p.t.length-l)/64);
    height=Math.max(height,p.h*cap*flank*(.91+.1*Math.sin(l*.07)+.055*Math.cos(l*.19)));
  }
  return height;
}

export function chooseRun(history,random){
  if(history.length&&random()<.24)return history[Math.floor(random()*history.length)];
  // Weight by exposed length so a swarm of short cracks doesn't dominate.
  let distance=random()*total,line=0;
  while(line<fractures.length-1&&(distance-=fractures[line].length)>0)line++;
  const span=fractures[line].length;
  const length=Math.floor(Math.min(1100,span)*(.52+.48*random()));
  return {line,length,offset:Math.floor(random()*(span-length+1))};
}
const total=fractures.reduce((sum,t)=>sum+t.length,0);
