// Inland waters: the Río Bermejo with its estuary, the Lago Espejo at the head of the
// navigable river, the Arroyo del Salto that feeds the lake from the hills, and the
// Laguna de las Nieves in the highland.
//
// Water lies where water would lie. Every water body is a curve (the centre line of a
// channel, the shore of a lake) with a water level; from them one field per region is
// worked out once, on a 2 m grid:
//   level   the water surface: constant on a lake, falling along a channel, never rising
//           downstream; on land the level of the nearest water
//   target  the ground the valley is carved to: the bed below the level, the banks above it
//   weight  how much of the target replaces the natural ground: 1 in the water and on the
//           banks, fading out over the width of the valley
// The carved ground is natural + weight*(target - natural) (watersRelief, used by world.js
// for every height). Water stands wherever that ground lies below the level: terrain,
// physics (inlandWater) and the drawn surface (water-surface.js reads the same fields as a
// texture) agree by construction.
import {bankReach} from './river-bed.js';
import {traceStreams,carveStreams} from './streams.js';
import {graniteCourses} from './granite-valley.js';
import {clamp} from './cloud.js';
import {smooth,shoreline} from './regions.js';
import {noise} from './biomes.js';

export const waterNames={river:'Río Bermejo',estuary:'Ría del Bermejo',lake:'Lago Espejo',stream:'Arroyo del Salto',
  fall:'Salto del Cerro',tarn:'Laguna de las Nieves'};
const mix=(a,b,t)=>a+(b-a)*t;

// ---- The plan -------------------------------------------------------------------------
// Channels: [x, y, {w half width, L level, D depth, v speed, b bank height, m0 flood plain,
// m1 end of the valley side, r raggedness}] ; a value holds until the next point names it.
// The lower river: out of the lake at 5 m, 0.6 % down the plain in four meanders to the bay.
const riverCourse=[
  [-412,-1166,{w:17,L:5,D:2.2,v:.35,b:1.5,m0:34,m1:84,r:1.2}],[-372,-1161,{w:14,v:.9}],[-340,-1164,{w:13.5,L:5,v:1.2}],
  [-300,-1186,{w:15,v:1}],[-252,-1214,{w:16}],[-198,-1196,{w:15}],[-162,-1144,{w:15}],[-128,-1119,{w:16.5}],
  [-84,-1128,{w:15.5}],[-52,-1160,{w:15}],[-22,-1197,{w:16}],[30,-1204,{w:15.5}],[74,-1172,{w:15}],
  [103,-1124,{w:16}],[148,-1106,{w:17}],[192,-1132,{w:16.5,m0:40}],[236,-1163,{w:18,D:2.2}],
  [290,-1172,{w:22,L:0,D:2.4,v:.7,m0:46,m1:96}],
  // The tidal channel through the bay and the inlet to the sea.
  [372,-1186,{w:26,L:0,D:2.8,v:.35,b:.6}],[470,-1212,{w:30,D:3.2,v:.3}],[572,-1230,{w:34,D:3.6}],
  [650,-1228,{w:36,D:3.4,v:.4}],[716,-1226,{w:40,D:2.6,v:.3}]];
// Station [m from the first point] -> level, for the test and the profile.
// The stream: a spring in a ravine of the Cerro, a fall over a rock step, the flat basin,
// then down the broad pass through the spur in riffles to the lake.
const streamCourse=[
  // The spring and the cascade down the hillside: along the fall line of the natural slope
  // (traced on the ground without the waters), so neither side of the ravine lies lower.
  [-1385.4,-1351.6,{w:1.3,L:32.2,D:.25,v:1.2,b:.5,m0:3,m1:30,r:.35}],[-1377,-1343,{w:1.4,L:29.8,D:.28}],
  [-1368.4,-1334.6,{w:1.6,L:27.4,D:.3,v:1.8,m1:36}],[-1359.6,-1326.5,{w:1.8,L:25}],[-1350.5,-1318.7,{w:2,L:22.6,D:.35}],
  [-1341.1,-1311.1,{w:2.6,L:20.4,D:.45,v:1,b:.8}],
  // The lip of the fall and its plunge pool, four metres apart and 3.6 m lower.
  [-1334,-1306,{w:2.4,L:19,D:.3,v:2.4}],[-1331.5,-1304,{w:2.6,L:18.93,D:.25,v:2.6}],[-1328.6,-1301.9,{w:4.5,L:15.3,D:1.3,v:.6,m0:7,m1:44}],
  [-1314,-1295,{w:5,L:15.26,D:1.5,v:.4}],[-1300,-1290,{w:3,L:15.1,D:.45,v:1.3,b:.5}],
  [-1281,-1285,{w:2.6,L:13.7,D:.4,v:1.6,m1:52}],[-1258,-1281,{w:2.8,L:12.5,D:.4,v:1.3,m0:9,m1:60}],
  [-1228,-1284,{w:3.2,L:11.7,D:.5,v:.8,m0:12,m1:70}],[-1196,-1291,{w:3.4,L:11.4,D:.55,v:.6}],
  [-1164,-1283,{w:3.3,L:11.2,v:.6}],[-1128,-1274,{w:3.5,L:11.05}],[-1094,-1281,{w:3.4,L:10.9}],
  [-1058,-1290,{w:3.6,L:10.75}],[-1022,-1295,{w:3.6,L:10.55,v:.8,m1:70}],[-988,-1302,{w:3.4,L:10.2,D:.45,v:1.3,m0:14,m1:74}],
  [-952,-1311,{w:3.6,L:9.45,v:1.6,m1:76}],[-916,-1317,{w:3.8,L:8.7,m1:78}],[-880,-1319,{w:3.8,L:7.95}],
  [-846,-1316,{w:4,L:7.2}],[-812,-1309,{w:4,L:6.5,m1:74}],[-780,-1300,{w:4.2,L:5.85,v:1.3,m1:70}],
  [-752,-1292,{w:4.6,L:5.3,D:.5,v:1,m1:70}],[-726,-1286,{w:5.5,L:5,D:.7,v:.6,m0:20,m1:70}],[-694,-1272,{w:7,L:5,D:1.2,v:.3}]];
// Shores, counter-clockwise, drawn through their points as smooth closed curves.
const lakeShore=[[-372,-1146],[-386,-1104],[-420,-1066],[-470,-1046],[-520,-1054],[-547,-1031],[-590,-1037],[-611,-1070],
  [-601,-1112],[-626,-1102],[-650,-1060],[-690,-1069],[-715,-1110],[-722,-1160],[-705,-1214],[-713,-1258],[-684,-1291],
  [-632,-1280],[-576,-1298],[-520,-1290],[-470,-1266],[-425,-1241],[-391,-1206],[-372,-1176]];
const bayShore=[[712,-1156],[670,-1150],[643,-1120],[630,-1082],[600,-1058],[556,-1052],[520,-1030],[480,-1022],[440,-1044],
  [410,-1028],[372,-1062],[346,-1100],[318,-1108],[300,-1146],[303,-1197],[322,-1232],[352,-1262],[348,-1298],[392,-1322],
  [410,-1360],[462,-1372],[500,-1398],[545,-1398],[600,-1392],[638,-1368],[651,-1326],[672,-1303],[714,-1296]];
const tarnShore=[[-2032,1352],[-2040,1378],[-2064,1392],[-2094,1388],[-2118,1370],[-2128,1344],[-2116,1318],[-2090,1306],
  [-2062,1312],[-2042,1328]];
// Islands and bars: the ground rises to h above the water in the middle of an ellipse (rx, ry,
// turned by a); h below 0 leaves a shoal. In channels they part the stream into two arms.
const bars=[
  {x:-522,y:-1168,rx:36,ry:23,a:.5,h:3.4,name:'Isla de los Alisos'},{x:-642,y:-1218,rx:13,ry:9,a:-.4,h:1.5,name:'Islote del Cormorán'},
  // The island of the lower river: the main arm passes south of it, a shallow arm north.
  {x:-120,y:-1124,rx:22,ry:5.5,a:-.12,h:.9,name:'Isla del Sauce'},
  // Sand bars of the estuary: the flood delta inside the inlet, the delta of the river mouth.
  {x:612,y:-1158,rx:30,ry:12,a:.5,h:.35},{x:578,y:-1300,rx:34,ry:13,a:-.35,h:.3},{x:520,y:-1132,rx:40,ry:14,a:.2,h:-.25},
  {x:455,y:-1300,rx:46,ry:16,a:-.3,h:-.2},{x:342,y:-1142,rx:20,ry:8,a:.9,h:.25},{x:350,y:-1222,rx:22,ry:8,a:-.7,h:-.15},
  {x:662,y:-1192,rx:16,ry:22,a:0,h:-.5},{x:668,y:-1262,rx:14,ry:20,a:0,h:-.45}];
// Headlands of the estuary, on which the great bridge is founded: broad rises of the ground.
const rises=[{x:612,y:-940,rx:112,ry:96,a:.2,h:8.6},{x:604,y:-1486,rx:112,ry:70,a:-.15,h:3.1}];
// Gentle shores: beaches and slipways where a road reaches the water, and fords of the stream.
export const waterSpots=[
  {name:'Embarcadero del Lago',kind:'slip',x:-548,y:-1031,r:20},{name:'Playa de Grava',kind:'beach',x:-470,y:-1046,r:34},
  {name:'Rampa del Río',kind:'slip',x:-34,y:-1166,r:18},{name:'Playa de la Ría',kind:'beach',x:500,y:-1026,r:42},
  {name:'Vado del Granito',kind:'ford',x:-757,y:-1110,r:19},
  {name:'Vado del Collado',kind:'ford',x:-766,y:-1296,r:15},{name:'Vado del Llano',kind:'ford',x:-1164,y:-1283,r:14},
  {name:'Orilla de la Laguna',kind:'beach',x:-2036,y:1340,r:20}];
// ---- Curves ----------------------------------------------------------------------------
function curve(points,closed,keys=null){
  const n=points.length,X=[],Y=[],U=[];
  const P=i=>closed?points[(i%n+n)%n]:points[clamp(i,0,n-1)];
  for(let i=0;i<(closed?n:n-1);i++){
    const a=P(i-1),b=P(i),c=P(i+1),d=P(i+2),steps=Math.max(1,Math.round(Math.hypot(c[0]-b[0],c[1]-b[1])));
    for(let k=0;k<steps;k++){
      const t=k/steps,t2=t*t,t3=t2*t,f=j=>.5*(2*b[j]+(-a[j]+c[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t2+(-a[j]+3*b[j]-3*c[j]+d[j])*t3);
      X.push(f(0));Y.push(f(1));U.push(i+t);
    }
  }
  if(!closed){X.push(points[n-1][0]);Y.push(points[n-1][1]);U.push(n-1)}
  const N=X.length,S=new Float64Array(N),TX=new Float64Array(N),TY=new Float64Array(N),K=new Float64Array(N);
  for(let i=1;i<N;i++)S[i]=S[i-1]+Math.hypot(X[i]-X[i-1],Y[i]-Y[i-1]);
  const at=i=>closed?(i%N+N)%N:clamp(i,0,N-1);
  for(let i=0;i<N;i++){
    const a=at(i-2),b=at(i+2),dx=X[b]-X[a],dy=Y[b]-Y[a],l=Math.hypot(dx,dy)||1;TX[i]=dx/l;TY[i]=dy/l;
  }
  // Curvature [1/m], positive where the curve turns left, averaged over 24 m.
  for(let i=0;i<N;i++){
    const a=at(i-12),b=at(i+12),turn=TX[a]*TY[b]-TY[a]*TX[b],run=Math.abs(S[b]-S[a])||1;
    K[i]=Math.asin(clamp(turn,-1,1))/(closed&&b<a?24:run);
  }
  const c={X:Float64Array.from(X),Y:Float64Array.from(Y),U,S,TX,TY,K,closed,length:S[N-1]};
  if(keys){
    // Values of the control points along the curve: carried forward, then eased between points.
    const full={},station=points.map((_,i)=>S[Math.max(0,U.findIndex(u=>u>=i))]);
    for(const key of keys){
      let last;const list=points.map(p=>(p[2]?.[key]!==undefined&&(last=p[2][key]),last));
      // Values named later apply from the first point on that names any.
      const first=list.find(v=>v!==undefined);
      full[key]=list.map(v=>v===undefined?first:v);
      // The level falls evenly, by distance, between the points that name it.
      if(key==='L'){
        const named=points.map((p,i)=>p[2]?.L!==undefined?i:-1).filter(i=>i>=0);
        for(let q=1;q<named.length;q++){
          const a=named[q-1],b=named[q];
          for(let i=a+1;i<b;i++)full.L[i]=mix(points[a][2].L,points[b][2].L,(station[i]-station[a])/(station[b]-station[a]));
        }
      }
    }
    c.station=station;
    c.value=(key,i,t=0)=>{
      const u=mix(U[i],U[Math.min(N-1,i+1)],t),k=Math.min(n-2,Math.floor(u)),f=clamp(u-k,0,1),v=full[key];
      return mix(v[k],v[k+1],key==='L'?f:f*f*(3-2*f));
    };
  }
  return c;
}
const channelKeys=['w','L','D','v','b','m0','m1','r'];
const river=curve(riverCourse,false,channelKeys),stream=curve(streamCourse,false,channelKeys);
const granite=graniteCourses.map((points,i)=>curve(points.map(([x,y,p],j)=>[x,y,j?p:{
  v:i?1.55:.85,b:i?.62:.87,m0:i?4:11,m1:i?24:40,r:i?.45:.9,D:i?.55:.85,...p
}]),false,channelKeys));
const lake=curve(lakeShore,true),bay=curve(bayShore,true),tarn=curve(tarnShore,true);

// ---- Fields ----------------------------------------------------------------------------
function makeRegion(x0,y0,x1,y1,step=2){
  const nx=Math.round((x1-x0)/step)+1,ny=Math.round((y1-y0)/step)+1,n=nx*ny;
  return {x0,y0,x1,y1,step,nx,ny,n,level:new Float32Array(n),target:new Float32Array(n),weight:new Float32Array(n),
    rise:new Float32Array(n),shore:new Float32Array(n).fill(-999),flowX:new Float32Array(n),flowY:new Float32Array(n),
    // Kind of the shore for colour and plants: gravel, sand, rock, each 0..1; white water 0..1.
    gravel:new Float32Array(n),sand:new Float32Array(n),rock:new Float32Array(n),foam:new Float32Array(n),
    // Kind of the water for its colour: 0 lake, .15 stream, .33 river, .66 estuary (1 the tarn).
    tone:new Float32Array(n)};
}
// For every cell of a box the nearest sample of a curve, by propagation between neighbours.
function nearestSample(region,c,box){
  const {x0,y0,step}=region,{i0,j0,w,h}=box,index=new Int32Array(w*h).fill(-1),X=c.X,Y=c.Y;
  const d2=(i,j,n)=>{const dx=x0+(i0+i)*step-X[n],dy=y0+(j0+j)*step-Y[n];return dx*dx+dy*dy};
  for(let n=0;n<X.length;n++){
    const i=Math.round((X[n]-x0)/step)-i0,j=Math.round((Y[n]-y0)/step)-j0;
    if(i<0||j<0||i>=w||j>=h)continue;
    const k=j*w+i;if(index[k]<0||d2(i,j,n)<d2(i,j,index[k]))index[k]=n;
  }
  const take=(i,j,ii,jj)=>{
    if(ii<0||jj<0||ii>=w||jj>=h)return;
    const n=index[jj*w+ii];if(n<0)return;
    const k=j*w+i;if(index[k]<0||d2(i,j,n)<d2(i,j,index[k]))index[k]=n;
  };
  for(let round=0;round<2;round++){
    for(let j=0;j<h;j++){
      for(let i=0;i<w;i++){take(i,j,i-1,j);take(i,j,i,j-1);take(i,j,i-1,j-1);take(i,j,i+1,j-1)}
      for(let i=w-1;i>=0;i--)take(i,j,i+1,j);
    }
    for(let j=h-1;j>=0;j--){
      for(let i=w-1;i>=0;i--){take(i,j,i+1,j);take(i,j,i,j+1);take(i,j,i+1,j+1);take(i,j,i-1,j+1)}
      for(let i=0;i<w;i++)take(i,j,i-1,j);
    }
  }
  return index;
}
// The closest point of the curve near sample n: distance, sample, share to the next, side (+1 left).
const hit={d:0,i:0,t:0,side:1};
function closest(c,n,x,y){
  const {X,Y,closed}=c,N=X.length;let best=Infinity;
  for(let k=n-3;k<=n+2;k++){
    let a=k,b=k+1;
    if(closed){a=(a%N+N)%N;b=(b%N+N)%N}else if(a<0||b>=N)continue;
    const ax=X[a],ay=Y[a],dx=X[b]-ax,dy=Y[b]-ay,l2=dx*dx+dy*dy||1e-9,t=clamp(((x-ax)*dx+(y-ay)*dy)/l2,0,1);
    const px=x-ax-t*dx,py=y-ay-t*dy,d=px*px+py*py;
    if(d<best){best=d;hit.i=a;hit.t=t;hit.side=dx*py-dy*px>=0?1:-1}
  }
  hit.d=Math.sqrt(best);return hit;
}
function boxOf(region,c,pad){
  let ax=Infinity,ay=Infinity,bx=-Infinity,by=-Infinity;
  for(let i=0;i<c.X.length;i++){ax=Math.min(ax,c.X[i]);bx=Math.max(bx,c.X[i]);ay=Math.min(ay,c.Y[i]);by=Math.max(by,c.Y[i])}
  const {x0,y0,step,nx,ny}=region;
  const i0=clamp(Math.floor((ax-pad-x0)/step),0,nx-1),i1=clamp(Math.ceil((bx+pad-x0)/step),0,nx-1);
  const j0=clamp(Math.floor((ay-pad-y0)/step),0,ny-1),j1=clamp(Math.ceil((by+pad-y0)/step),0,ny-1);
  return {i0,j0,w:i1-i0+1,h:j1-j0+1};
}
const ragged=(x,y,r)=>r*(1.5*(noise(x/17,y/17,71)-.5)+.8*(noise(x/6.3,y/6.3,72)-.5));

// Fills the fields of a region from its water bodies.
//   areas:    [{curve, level, shelf, deep, reach:[from,to], b, e, fl, m0, m1, r, sand, rock}]
//   channels: [{curve, flood, bars:'gravel'|'sand', rocky}]
function build(region,{areas=[],channels=[],bars=[],rises=[],spots=[],sea=false}){
  const {x0,y0,step,nx,ny,n}=region,tau=5;
  // Sums over the bodies, weighted by exp(signed distance/tau): the nearest shore rules.
  const sum=new Float64Array(n),acc=Object.fromEntries(['L','b','e','fl','m0','m1','gravel','sand','rock','tone'].map(k=>[k,new Float64Array(n)]));
  const shore=region.shore,depth=new Float32Array(n),speed=new Float32Array(n),riffle=new Float32Array(n);
  const add=(k,s,p)=>{
    const w=Math.exp(clamp(s,-240,240)/tau);sum[k]+=w;
    for(const key in acc)acc[key][k]+=w*p[key];
    if(s>shore[k])shore[k]=s;
  };
  const p={L:0,b:0,e:0,fl:0,m0:0,m1:0,gravel:0,sand:0,rock:0,tone:0};
  for(const area of areas){
    const c=area.curve,box=boxOf(region,c,area.m1+40),index=nearestSample(region,c,box);
    Object.assign(p,{L:area.level,b:area.b,e:area.e,fl:area.fl,m0:area.m0,m1:area.m1,gravel:area.gravel??0,sand:area.sand??0,rock:area.rock??0,tone:area.tone??0});
    for(let j=0;j<box.h;j++)for(let i=0;i<box.w;i++){
      const k=(box.j0+j)*nx+box.i0+i,x=x0+(box.i0+i)*step,y=y0+(box.j0+j)*step,near=index[j*box.w+i];
      if(near<0)continue;
      const q=closest(c,near,x,y),s=q.d*q.side+ragged(x,y,area.r);
      // Rock shores where the plan says so (a share by place).
      p.rock=area.rockAt?area.rockAt(x,y):area.rock??0;
      add(k,s,p);
      if(s>0){
        const d=area.shelf*(1-Math.exp(-s/area.ease))+(area.deep-area.shelf)*smooth((s-area.reach[0])/(area.reach[1]-area.reach[0]))
          +(area.shoals?area.shoals*(noise(x/31,y/31,5)-.5):0)*smooth(s/20);
        if(d>depth[k])depth[k]=d;
      }
    }
  }
  for(const channel of channels){
    const c=channel.curve,box=boxOf(region,c,150),index=nearestSample(region,c,box);
    for(let j=0;j<box.h;j++)for(let i=0;i<box.w;i++){
      const k=(box.j0+j)*nx+box.i0+i,x=x0+(box.i0+i)*step,y=y0+(box.j0+j)*step,near=index[j*box.w+i];
      if(near<0)continue;
      const q=closest(c,near,x,y),a=q.i,t=q.t,w=c.value('w',a,t),r=c.value('r',a,t),m1=c.value('m1',a,t);
      if(q.d>w+m1+45)continue;
      // The bend: 1 on the outside (the cut bank), -1 on the inside (the bar).
      const bend=clamp(mix(c.K[a],c.K[Math.min(c.K.length-1,a+1)],t)*channel.radius,-1,1),outer=-bend*q.side;
      const off=q.d*q.side,thalweg=-bend*.42*w,s=w-q.d+ragged(x,y,r)*(1-.6*Math.max(0,outer));
      const b=c.value('b',a,t),cut=smooth(.5+.5*outer/.6);
      p.L=c.value('L',a,t);p.b=b*mix(.42,1.1,cut);p.e=mix(channel.barWidth,channel.cutWidth,cut);
      p.tone=channel.tone;p.fl=channel.flood;p.m0=c.value('m0',a,t)*mix(1.25,.8,cut);p.m1=m1;
      const bar=(1-cut)*smooth(Math.abs(bend)*2.2);
      p.gravel=channel.bars==='gravel'?mix(channel.rocky?.55:.15,1,bar):0;p.sand=channel.bars==='sand'?mix(.3,1,bar):0;p.rock=channel.rocky?mix(.5,.15,bar):0;
      add(k,s,p);
      if(s>0){
        const side=off>thalweg?w-thalweg:w+thalweg,u=clamp((off-thalweg)/side,-1,1),shape=1-u*u;
        const pool=1+.45*Math.abs(bend)+.25*(noise(c.S[a]/23,0,9)-.5);
        const d=Math.min(c.value('D',a,t)*pool*shape,s*.9+.04);
        if(d>depth[k]){
          depth[k]=d;speed[k]=c.value('v',a,t)*(.3+.7*shape);region.flowX[k]=c.TX[a];region.flowY[k]=c.TY[a];
          // Riffles: where a rocky channel runs steep its bed lies in steps, white water on each.
          if(channel.rocky){
            const b2=Math.min(c.S.length-1,a+4),fall=(c.value('L',a)-c.value('L',b2))/Math.max(.5,c.S[b2]-c.S[a]);
            riffle[k]=smooth((fall-.007)/.012)*smooth((noise(c.S[a]/6.5,3,17)-.5)/.12)*(1-smooth((fall-.2)/.3));
          }
        }
      }
    }
  }
  for(let k=0;k<n;k++){
    if(!sum[k]){region.weight[k]=0;region.level[k]=0;region.target[k]=0;continue}
    const inv=1/sum[k],L=acc.L[k]*inv,s=shore[k],x=x0+(k%nx)*step,y=y0+Math.floor(k/nx)*step;
    region.level[k]=L;region.tone[k]=acc.tone[k]*inv;region.gravel[k]=acc.gravel[k]*inv;region.sand[k]=acc.sand[k]*inv;region.rock[k]=acc.rock[k]*inv;
    let spot=0,ford=0;
    for(const sp of spots){
      const d=Math.hypot(x-sp.x,y-sp.y);if(d>=sp.r)continue;
      const q=smooth((sp.r-d)/(sp.r*.55));
      if(sp.kind==='ford')ford=Math.max(ford,q);else spot=Math.max(spot,q);
    }
    if(s>0){
      let d=depth[k];
      if(spot)d=mix(d,Math.min(d,.02+.13*s),spot);
      if(ford)d=mix(d,Math.min(d,.17+.05*noise(x/3,y/3,3)),ford);
      region.target[k]=L-d;region.weight[k]=1;
      region.flowX[k]*=speed[k];region.flowY[k]*=speed[k];
      if(ford)region.gravel[k]=Math.max(region.gravel[k],ford);
    }else{
      const d=-s,b=acc.b[k]*inv,e=acc.e[k]*inv,m0=acc.m0[k]*inv,m1=Math.max(m0+8,acc.m1[k]*inv);
      let rise=b*(1-Math.exp(-d/e))+acc.fl[k]*inv*d;
      if(spot||ford)rise=mix(rise,Math.min(rise,.1*d),Math.max(spot,ford));
      region.target[k]=L+rise;
      // The valley side: wider where the ground stands high above the flood plain is the natural
      // ground's affair; here it ends between m0 and m1, a little uneven along the valley.
      const wave=1+.22*(noise(x/67,y/67,31)-.5)*2;
      region.weight[k]=1-smooth((d-m0*wave)/((m1-m0)*wave));
      region.flowX[k]=region.flowY[k]=0;
      if(spot)region.gravel[k]=Math.max(region.gravel[k],spot*.8);
      if(ford)region.gravel[k]=Math.max(region.gravel[k],ford);
    }
  }
  smoothLand(region);
  // Islands, bars and shoals.
  for(const bar of bars){
    const c=Math.cos(bar.a),sn=Math.sin(bar.a),reach=1.7*Math.max(bar.rx,bar.ry),fall=bar.k??(Math.abs(bar.h)+1.1);
    for(let j=Math.max(0,Math.floor((bar.y-reach-y0)/step));j<=Math.min(ny-1,Math.ceil((bar.y+reach-y0)/step));j++)
      for(let i=Math.max(0,Math.floor((bar.x-reach-x0)/step));i<=Math.min(nx-1,Math.ceil((bar.x+reach-x0)/step));i++){
        const k=j*nx+i,x=x0+i*step-bar.x,y=y0+j*step-bar.y,u=(x*c+y*sn)/bar.rx,v=(-x*sn+y*c)/bar.ry;
        const q2=(u*u+v*v)*(1+.3*(noise((x+bar.x)/9,(y+bar.y)/9,41)-.5)),top=region.level[k]+bar.h-fall*q2;
        if(q2>2.6||!(shore[k]>-2))continue;
        const now=region.target[k],soft=.25,joined=Math.max(now,top)+soft*Math.log1p(Math.exp(-Math.abs(now-top)/soft));
        region.target[k]=joined-soft*Math.log(2)*Math.exp(-Math.abs(now-top)/soft);
        if(top>now-.3){
          const share=smooth((top-now+.3)/.6);
          region.sand[k]=mix(region.sand[k],bar.h<1?1:.2,share*(sea?1:0));
          region.gravel[k]=mix(region.gravel[k],sea?0:bar.h<1.2?1:.35,share);
          if(bar.h>1.2)region.rock[k]=mix(region.rock[k],.5,share*smooth(1.1-q2));
          // The water slows behind a bar.
          region.flowX[k]*=1-.6*share;region.flowY[k]*=1-.6*share;
        }
      }
  }
  for(const hill of rises){
    const c=Math.cos(hill.a),sn=Math.sin(hill.a),reach=2.2*Math.max(hill.rx,hill.ry);
    for(let j=Math.max(0,Math.floor((hill.y-reach-y0)/step));j<=Math.min(ny-1,Math.ceil((hill.y+reach-y0)/step));j++)
      for(let i=Math.max(0,Math.floor((hill.x-reach-x0)/step));i<=Math.min(nx-1,Math.ceil((hill.x+reach-x0)/step));i++){
        const x=x0+i*step-hill.x,y=y0+j*step-hill.y,u=(x*c+y*sn)/hill.rx,v=(-x*sn+y*c)/hill.ry,q2=u*u+v*v;
        if(q2<4.6)region.rise[j*nx+i]+=hill.h*Math.exp(-1.15*q2)*smooth((4.6-q2)/1.6);
      }
  }
  // The valleys end before the edge of the region, before authored land and before the open sea.
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const k=j*nx+i,x=x0+i*step,y=y0+j*step;
    let keep=smooth(Math.min(i,j,nx-1-i,ny-1-j)*step/24);
    if(sea)keep*=smooth((shoreline(y)-x+20)/24);
    region.weight[k]*=keep;region.rise[k]*=keep;
  }
  // White water: where the surface falls steeply along the flow, and over shallow fast beds.
  const steep=[];
  for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){
    const k=j*nx+i,d=region.level[k]-region.target[k];
    const gx=(region.level[k+1]-region.level[k-1])/(2*step),gy=(region.level[k+nx]-region.level[k-nx])/(2*step);
    const fall=Math.hypot(gx,gy),v=Math.hypot(region.flowX[k],region.flowY[k]);
    // Above 1.5: a free fall, which the surface leaves to the fall's own splats. The level
    // steps down there on the banks too: no water is drawn on that step, wet or not.
    if(fall>.8){steep.push(k);continue}
    if(d<=0)continue;
    region.foam[k]=clamp(.85*smooth((fall-.045)/.4)+.7*smooth((v-.9)/1.2)*smooth((.6-d)/.45)+.8*riffle[k],0,1);
  }
  for(const k of steep)for(const q of [k,k-1,k+1,k-nx,k+nx])region.foam[q]=2;
  return region;
}

// On land the nearest water gives level and bank; where two reaches are equally near (inside a
// bend, between two loops) both would jump. The level of the land is therefore spread from the
// water outwards (pull-push through a pyramid, then relaxed), and the banks' height above it and
// the weight are blurred away from the shore line. The water itself and the first metres of
// bank keep their shape.
function smoothLand(region){
  const {nx,ny,n,level,target,weight,shore}=region,wet=new Uint8Array(n);
  for(let k=0;k<n;k++)wet[k]=shore[k]>0?1:0;
  const rise=new Float32Array(n);
  for(let k=0;k<n;k++)rise[k]=target[k]-level[k];
  // Pull: averages of the known cells, level by level.
  const pyramid=[{w:nx,h:ny,v:Float32Array.from(level,(v,k)=>wet[k]?v:0),a:Float32Array.from(wet)}];
  while(pyramid.at(-1).w>2||pyramid.at(-1).h>2){
    const f=pyramid.at(-1),w=Math.ceil(f.w/2),h=Math.ceil(f.h/2),v=new Float32Array(w*h),a=new Float32Array(w*h);
    for(let j=0;j<f.h;j++)for(let i=0;i<f.w;i++){const k=j*f.w+i,q=(j>>1)*w+(i>>1);v[q]+=f.v[k]*f.a[k];a[q]+=f.a[k]}
    for(let q=0;q<w*h;q++){if(a[q]>0)v[q]/=a[q];a[q]=Math.min(1,a[q])}
    pyramid.push({w,h,v,a});
  }
  // (Quarters of the region without any water take the mean of the others.)
  {
    const top=pyramid.at(-1);let total=0,known=0;
    for(let q=0;q<top.v.length;q++)if(top.a[q]>0){total+=top.v[q];known++}
    for(let q=0;q<top.v.length;q++)if(!(top.a[q]>0))top.v[q]=known?total/known:0;
  }
  // Push: unknown cells take the coarser level's value, bilinearly.
  for(let l=pyramid.length-2;l>=0;l--){
    const f=pyramid[l],c=pyramid[l+1];
    for(let j=0;j<f.h;j++)for(let i=0;i<f.w;i++){
      const k=j*f.w+i;if(f.a[k]>=1)continue;
      const gx=clamp((i-.5)/2,0,c.w-1),gy=clamp((j-.5)/2,0,c.h-1),ci=Math.max(0,Math.min(c.w-2,Math.floor(gx))),cj=Math.max(0,Math.min(c.h-2,Math.floor(gy)));
      const fx=c.w>1?gx-ci:0,fy=c.h>1?gy-cj:0,at=(a,b)=>c.v[Math.min(c.h-1,b)*c.w+Math.min(c.w-1,a)];
      const up=(at(ci,cj)*(1-fx)+at(ci+1,cj)*fx)*(1-fy)+(at(ci,cj+1)*(1-fx)+at(ci+1,cj+1)*fx)*fy;
      f.v[k]=f.a[k]*f.v[k]+(1-f.a[k])*up;
    }
  }
  const spread=pyramid[0].v,next=new Float32Array(n);
  for(let pass=0;pass<8;pass++){
    for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){
      const k=j*nx+i;
      next[k]=wet[k]?spread[k]:(spread[k-1]+spread[k+1]+spread[k-nx]+spread[k+nx]+spread[k])*.2;
    }
    for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++)spread[j*nx+i]=next[j*nx+i];
  }
  // Blur of the banks' rise (over land only) and of the weight, 10 m wide.
  const blur=(field,landOnly)=>{
    const out=new Float32Array(n),tmp=new Float32Array(n),cnt=new Float32Array(n),R=2;
    let src=Float32Array.from(field,(v,k)=>landOnly&&wet[k]?0:v),den=Float32Array.from(wet,v=>landOnly&&v?0:1);
    for(let pass=0;pass<2;pass++){
      for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
        let a=0,b=0;for(let q=Math.max(0,i-R);q<=Math.min(nx-1,i+R);q++){a+=src[j*nx+q];b+=den[j*nx+q]}
        tmp[j*nx+i]=a;cnt[j*nx+i]=b;
      }
      for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
        let a=0,b=0;for(let q=Math.max(0,j-R);q<=Math.min(ny-1,j+R);q++){a+=tmp[q*nx+i];b+=cnt[q*nx+i]}
        out[j*nx+i]=b>0?a/b:0;
      }
      src=Float32Array.from(out,(v,k)=>landOnly&&wet[k]?0:v);
    }
    return out;
  };
  const soft=blur(rise,true),softWeight=blur(weight,false);
  for(let k=0;k<n;k++){
    if(wet[k]||!(shore[k]>-900))continue;
    const d=-shore[k],far=smooth((d-2.5)/7);
    // Away from the shore the banks follow the smoothed level, but beside a steep reach, a
    // fall or the spring they never sink under the water next to them.
    const q=smooth(d/5);
    level[k]=Math.max(mix(level[k],spread[k],q),level[k]-.12*q-.3*Math.max(0,d-10));
    target[k]=level[k]+mix(rise[k],soft[k],far);
    weight[k]=mix(weight[k],softWeight[k],far);
  }
}
// The main region: estuary, river, lake and stream; and the tarn's own small one.
const regions=[];
let built=false,buildMs=0;
function ensure(){
  if(built)return;
  built=true;
  const began=typeof performance==='undefined'?Date.now():performance.now();
  regions.push(build(makeRegion(-1480,-1570,764,-796),{sea:true,spots:waterSpots,bars,rises,
    areas:[
      {curve:lake,level:5,shelf:1.05,ease:5,deep:7.2,reach:[10,72],b:.9,e:4,fl:.012,m0:22,m1:70,r:2.4,gravel:.3,
        // Rock on the southern bluff and the headland, reeds and mud elsewhere.
        rockAt:(x,y)=>Math.max(smooth((-1262-y)/20)*smooth((x+705)/40)*smooth((-470-x)/60),smooth(1-Math.hypot(x+604,y+1096)/26))},
      {curve:bay,level:0,tone:.66,shelf:.75,ease:7,deep:1.25,reach:[24,90],shoals:.7,b:.55,e:7,fl:.007,m0:38,m1:112,r:3,sand:.85}],
    channels:[
      ...granite.map((curve,i)=>({curve,tone:.17,radius:i?10:21,barWidth:i?2:5,cutWidth:1.3,flood:i?.14:.022,bars:'gravel',rocky:true})),
      {curve:river,tone:.33,radius:42,barWidth:13,cutWidth:2,flood:.009,bars:'gravel'},
      {curve:stream,tone:.15,radius:14,barWidth:3.5,cutWidth:1.1,flood:.035,bars:'gravel',rocky:true}]}));
  regions.push(build(makeRegion(-2260,1210,-1940,1490),{spots:waterSpots,
    areas:[{curve:tarn,level:17.1,tone:1,shelf:.8,ease:3.5,deep:4.2,reach:[6,34],b:.7,e:3,fl:.03,m0:8,m1:52,r:1.6,gravel:.5,
      rockAt:(x,y)=>smooth((-2066-x)/36)}]}));
  buildMs=(typeof performance==='undefined'?Date.now():performance.now())-began;
}
export const watersBuildTime=()=>(ensure(),buildMs);
// Survey the completed roads and hills once, before cutting the western
// channels. At a road crossing the old grade covers the stream as a culvert.
let streams,edge;
export function surveyStreams(height,roadEdge){
  ensure();
  const lines=traceStreams(height,roadEdge);
  const field=makeRegion(-3102,-789,750,1728,3);
  carveStreams(field,lines,roadEdge);
  edge=roadEdge;streams=field;regions.push(field);
  waterPlan.streams=lines;
  return lines;
}
function streamAt(x,y){
  const r=streams;
  return r&&x>r.x0&&x<r.x1&&y>r.y0&&y<r.y1&&r.shore[Math.floor((y-r.y0)/r.step)*r.nx+Math.floor((x-r.x0)/r.step)]> -34?r:null;
}
export function streamRelief(x,y,z){
  const r=streamAt(x,y);
  if(!r||waterSwitch.off)return z;
  const w=sample(r,r.weight,x,y);
  if(!w)return z;
  return z+w*smooth((edge(x,y)-.5)/6)*(sample(r,r.target,x,y)-z);
}
function regionAt(x,y,includeStreams=true){
  ensure();
  for(let i=0;i<2;i++){
    const r=regions[i];
    if(x>r.x0&&x<r.x1&&y>r.y0&&y<r.y1)return r;
  }
  return includeStreams?streamAt(x,y):null;
}
// Bilinear sample of a field.
function sample(r,field,x,y){
  const gx=(x-r.x0)/r.step,gy=(y-r.y0)/r.step,i=Math.min(r.nx-2,Math.floor(gx)),j=Math.min(r.ny-2,Math.floor(gy)),fx=gx-i,fy=gy-j,k=j*r.nx+i;
  return (field[k]*(1-fx)+field[k+1]*fx)*(1-fy)+(field[k+r.nx]*(1-fx)+field[k+r.nx+1]*fx)*fy;
}

// ---- What the world asks -----------------------------------------------------------------
// The ground with the valleys carved in: z is the natural height at (x, y).
// (waterSwitch.off leaves the ground as it was: for the tests and the surveys.)
export const waterSwitch={off:false};
export function watersRelief(x,y,z){
  if(waterSwitch.off)return z;
  const r=regionAt(x,y,false);
  if(!r)return z;
  const w=sample(r,r.weight,x,y),lift=sample(r,r.rise,x,y);
  if(w<=0)return z+lift;
  return z+lift+w*(sample(r,r.target,x,y)-z-lift);
}
// Whether the valleys reach (x, y): there the slope of the ground is measured, not derived.
export function watersNearby(x,y){
  const r=regionAt(x,y);
  return !!r&&(sample(r,r.weight,x,y)>0||sample(r,r.rise,x,y)>.001);
}
// Whether a lane at (x, y) stands in water or on its very edge: at a ford and on a slipway
// it keeps the height of the bed instead of being graded.
export function watersWet(x,y){
  const r=regionAt(x,y,false);
  return !!r&&sample(r,r.shore,x,y)>-6&&sample(r,r.level,x,y)>sample(r,r.target,x,y)-.12;
}
// How much of a lane's earthwork the ground at (x, y) keeps: none inside the water, where the
// bed stays the bed (a ford, a slipway, the channel beside them).
export function watersDry(x,y){
  const r=regionAt(x,y,false);
  return r?1-smooth((sample(r,r.shore,x,y)+.6)/1.4):1;
}
// The ground a lane's earthwork leaves beside the water: a cutting never takes the bank
// below the water next to it (the track to a ford meets the stream at its own edge).
export function watersBank(x,y,z){
  const r=regionAt(x,y,false);
  if(!r)return z;
  const shore=sample(r,r.shore,x,y);
  if(shore>0||shore< -10)return z;
  return Math.max(z,Math.min(sample(r,r.target,x,y),sample(r,r.level,x,y)+.06)+.25*Math.min(0,shore+6));
}
// How much of the ground at (x, y) the waters shaped (0..1): the open country grows elsewhere.
export function watersCover(x,y){
  const r=regionAt(x,y);
  if(!r)return 0;
  const cover=smooth((sample(r,r.weight,x,y)-.3)/.5);
  // (The snow of the highland comes down to the shore of the tarn: only a narrow rim is its own.)
  return r===regions[1]?Math.min(cover,smooth((sample(r,r.shore,x,y)+15)/8)):cover;
}
// Water at a place: null on dry land, else the surface height, the depth to the carved bed and
// the current [m/s east, m/s north]. `ground` (optional) is the real ground there, craters and
// graded tracks included; without it the carved bed counts.
const still=[0,0];
export function inlandWater(x,y,ground,banks=this?.hydrology?.banks){
  const base=regionAt(x,y),r=banks?.fields.get(base)??base;
  if(!r)return null;
  if(sample(r,r.shore,x,y)< -bankReach)return null;
  // Water stands only where the carved bed lies under the level (that is where it is drawn):
  // a crater beside the water stays dry, one in the bed is deeper water.
  const level=sample(r,r.level,x,y),bed=sample(r,r.target,x,y),depth=level-(ground??bed);
  if(level<=bed||depth<=0)return null;
  const fx=sample(r,r.flowX,x,y),fy=sample(r,r.flowY,x,y);
  return {level,depth,flow:fx||fy?[fx,fy]:still};
}
// The surface height alone, or null (the form the boat's route.waters takes).
export function inlandLevel(x,y,banks){
  const base=regionAt(x,y),r=banks?.fields.get(base)??base;
  if(!r||sample(r,r.shore,x,y)< -bankReach)return null;
  const level=sample(r,r.level,x,y);
  return level>sample(r,r.target,x,y)?level:null;
}
// The current alone, written into out ([m/s east, m/s north]); false and no current on dry
// land. Nothing is allocated: the boat asks this every step (boat-physics.js).
export function inlandFlow(x,y,out,banks){
  const base=regionAt(x,y),r=banks?.fields.get(base)??base;
  if(!r||sample(r,r.shore,x,y)< -bankReach||!(sample(r,r.level,x,y)>sample(r,r.target,x,y))){out[0]=0;out[1]=0;return false}
  out[0]=sample(r,r.flowX,x,y);out[1]=sample(r,r.flowY,x,y);
  return true;
}
// The shore at a place: signed distance to the designed shore line (positive in the water),
// level of the nearest water, height of the carved ground above it, the kind of bank
// (gravel, sand, rock: 0..1), white water (0..1) and how much the waters shaped the ground.
export function shoreAt(x,y){
  const r=regionAt(x,y);
  if(!r)return null;
  // A hillside across the next divide can be lower than a high spring.
  // Only the immediate riparian strip belongs to that stream's shore.
  if(r===streams&&sample(r,r.shore,x,y)< -13)return null;
  const weight=sample(r,r.weight,x,y);
  if(weight<=0)return null;
  const level=sample(r,r.level,x,y);
  return {shore:sample(r,r.shore,x,y),level,above:sample(r,r.target,x,y)-level,weight,gravel:sample(r,r.gravel,x,y),
    sand:sample(r,r.sand,x,y),rock:sample(r,r.rock,x,y),foam:sample(r,r.foam,x,y)};
}
// The fields themselves, for the drawn surface, the maps and the tests.
export function waterRegions(){ensure();return regions}
// The plan, for bridges, bank life, maps and tests.
export const waterPlan={streams:[],river,stream,granite,lake,bay,tarn,bars,rises,spots:waterSpots,
  // Stations of the river [m]: the navigable part runs from the lake to the sea.
  riverMouth:()=>river.S[river.U.findIndex(u=>u>=17)],
  // Point, direction and values of a channel at a station.
  at(c,s){
    let i=0;while(i<c.S.length-2&&c.S[i+1]<s)i++;
    const t=clamp((s-c.S[i])/((c.S[i+1]-c.S[i])||1),0,1);
    return {x:mix(c.X[i],c.X[i+1],t),y:mix(c.Y[i],c.Y[i+1],t),tx:c.TX[i],ty:c.TY[i],bend:c.K[i],
      w:c.value('w',i,t),level:c.value('L',i,t),depth:c.value('D',i,t),speed:c.value('v',i,t)};
  }};

// Survey the narrow reaches on the same grid as the western tributaries.
// The lake outlet has no spring of its own.
export function catchmentChannels(){
  return [stream,...granite,river].map(c=>{
    const line=Array.from(c.S,s=>{
      const p=waterPlan.at(c,s);
      return {...p,width:p.w};
    });
    if(c===river)line[0].discharge=0;
    return line;
  });
}
