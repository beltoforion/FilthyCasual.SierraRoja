// The sea cliffs of the northern Costa Brava: the Cabo de los Farallones.
// North of the coast road the land rises into a headland that drops into the
// sea in a cliff 10 to 50 m high: sheer and stepped walls of tilted strata,
// a wave-cut notch at the foot, overhanging caprock, a boulder apron that the
// surf breaks on, a pebble cove, sea stacks and an arch off the headland. A
// narrow road, the Carretera del Cabo, runs along the top edge from the end of
// the coast road to the Costa Brava track, with a guard rail on the sea side,
// two lay-bys with a view and tight bends around the cove.
//
// Coordinates along the coast: y, and d = shoreline(y) - x, the distance inland
// of the waterline. Everything is splats, laid once while the world is built.
import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';
import {shoreline,smooth} from './regions.js';
import {treeLods} from './foliage.js';
import {M} from './materials.js';
import {due} from './engine/steps.js';

export const cliffRoadName='Carretera del Cabo';
export const cliffZone={key:'cliffs',name:'Cabo de los Farallones',type:'Sea cliffs',color:'#9c8f86'};
// Where the fast travel puts the car: on the northern lay-by, looking south.
export const cliffView={x:673.6,y:1143.6,angle:155*Math.PI/180};
const coveY=790,laybyNames=['Mirador del Cabo','Mirador de los Farallones'];

// 0..1: how much of the coast at y is cliff (the rest is beach, as before).
export const cliffCoast=y=>smooth((y-505)/45)*(1-smooth((y-1258)/42));
// 0..1: how much of the wall stands. In the north it goes over 75 m before the
// cliff ends, so the wall sinks into the slope that takes over, down to its foot.
const faceWeight=y=>smooth((y-505)/45)*(1-smooth((y-1212)/75));
// 0..1: how much the headland, its road and its hill replace the natural ground.
const bodyWeight=y=>smooth((y-455)/40)*(1-smooth((y-1285)/90));
const hash=k=>{const s=Math.sin(k*127.1+311.7)*43758.5453;return s-Math.floor(s)};

// Monotone cubic through knots [y, value]: no overshoot between them.
function monotone(knots){
  const n=knots.length,xs=knots.map(k=>k[0]),ys=knots.map(k=>k[1]),d=[],m=new Array(n);
  for(let i=0;i<n-1;i++)d.push((ys[i+1]-ys[i])/(xs[i+1]-xs[i]));
  m[0]=d[0];m[n-1]=d[n-2];
  for(let i=1;i<n-1;i++)m[i]=d[i-1]*d[i]<=0?0:2/(1/d[i-1]+1/d[i]);
  return y=>{
    if(y<=xs[0])return ys[0]+m[0]*(y-xs[0]);
    if(y>=xs[n-1])return ys[n-1]+m[n-1]*(y-xs[n-1]);
    let i=0;while(y>xs[i+1])i++;
    const h=xs[i+1]-xs[i],t=(y-xs[i])/h,t2=t*t,t3=t2*t;
    return (2*t3-3*t2+1)*ys[i]+(t3-2*t2+t)*h*m[i]+(-2*t3+3*t2)*ys[i+1]+(t3-t2)*h*m[i+1];
  };
}
// The height of the road and of the clifftop along the coast: it climbs from the
// end of the coast road at under 10 %, crosses the headland at 48 m and comes
// down to the Costa Brava track in the north.
const roadHeight=monotone([[440,2.4],[470,3.4],[500,5.6],[560,11.4],[700,25],[820,36.4],[900,43],[960,47],
  [1010,48.6],[1060,47.2],[1110,42.6],[1160,37.6],[1190,34.9],[1214,33.4],[1240,32.3],[1300,29.8],[1400,25]]);
// Where the road runs at least, metres inland of the waterline: across the neck
// of the headland it keeps further in. It also keeps its distance from the rim (see the tables).
const roadBase=y=>24+3*(1-smooth((y-452)/60))+9*Math.exp(-(((y-1045)/45)**2));
// Room between the rim and the road's centre line: wider at the lay-bys.
const rimRoom=y=>8+2.5*(.5+.5*Math.sin(y/83+1))+3.2*Math.exp(-(((y-1036)/24)**2))+3.2*Math.exp(-(((y-1143)/20)**2));
// Smooth value noise, -1..1.
function vnoise(x,y){
  const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
  const h=(i,j)=>2*hash(i*157.31+j*311.73)-1;
  return (h(ix,iy)*(1-u)+h(ix+1,iy)*u)*(1-v)+(h(ix,iy+1)*(1-u)+h(ix+1,iy+1)*u)*v;
}
// The foot of the wall: buttresses reach the water, bays hold a boulder apron,
// and the cove a pebble beach.
const footInland=y=>Math.max(1.2,4.6+2.0*Math.sin(y/23+1)+1.6*Math.sin(y/61+2)+.9*Math.sin(y/9.3))+20*Math.exp(-(((y-coveY)/12)**2));
// The top of the boulder apron at the foot of the wall.
const apronTop=y=>1.5+.9*(.5+.5*Math.sin(y/19))+.5*Math.exp(-(((y-coveY)/12)**2));
// Height of the hill that rises behind the road.
const hillRise=y=>9*smooth((y-560)/120)*(1-smooth((y-1120)/80));
const rimRise=y=>.6*Math.sin(y/17)+.5*Math.sin(y/7.3);
// The clifftop between road and edge falls gently towards the sea.
function plateau(y,d,road,inland){
  const out=inland-d;
  return road-.03*Math.max(0,out-5)+rimRise(y)*smooth((out-6)/5);
}

// The beds of the cliff: thickness, hardness (hard beds stand out, soft ones are
// eaten back) and colour. They dip gently southwards along the coast.
const beds=(()=>{
  const r=random(0xc11ff),list=[];let top=0;
  while(top<26){
    const thick=r(1.1,3.7),hard=r(0,1)<.56?r(.74,1):r(0,.38);
    list.push({from:top,thick,hard,tone:r(0,1)});top+=thick;
  }
  return {list,period:top};
})();
const bedLevel=(y,z)=>z+.035*y+.9*Math.sin(y/47);
function bedAt(level){
  let t=((level%beds.period)+beds.period)%beds.period;
  for(const b of beds.list){if(t<b.thick)return {bed:b,f:t/b.thick};t-=b.thick}
  return {bed:beds.list[0],f:0};
}
// How far the wall stands back from its foot line at height z, for a cliff of
// height top and an apron up to apron: a lean that changes along the coast,
// large and small facets, the notch the waves cut, soft beds, two benches, an
// overhanging cap, joints and the rounded rim.
function inset(y,z,top,apron){
  const lean=Math.max(0,.03+.03*Math.sin(y/71+.4)+.018*Math.sin(y/29));
  let i=lean*Math.pow(Math.max(z,0),1.2);
  i+=1.3*(vnoise(y/17,z/13)+1)+.5*(vnoise(y/5.5+40,z/4.5)+1)+.17*(vnoise(y/1.9+80,z/1.7)+1);
  i+=(.7+.9*(.5+.5*Math.sin(y/13+.4)))*Math.exp(-(((z-1.5)/1.05)**2));
  const {bed,f}=bedAt(bedLevel(y,z));
  i+=(1-bed.hard)*(.55+.45*Math.sin(Math.PI*f))*.95;
  for(const [share,phase] of [[.36,0],[.68,2.1]]){
    const level=top*(share+.05*Math.sin(y/53+phase));
    const depth=Math.max(0,3.4*(.5+.5*Math.sin(y/41+phase*1.7)*Math.cos(y/97+phase))-1.1);
    i+=depth*smooth((z-level)/.45);
  }
  const cap=2.6+1.6*(.5+.5*Math.sin(y/29+.3)),over=Math.max(0,2.6*(.5+.5*Math.sin(y/37+2))-.7);
  i-=over*smooth((z-(top-cap))/.35);
  i+=over*.55*Math.exp(-(((z-(top-cap-.9))/.9)**2));
  const k=Math.floor(y/16);
  for(let j=k-1;j<=k+1;j++){
    if(hash(j)>.62)continue;
    const centre=16*(j+hash(j+.31)),width=.6+1.6*hash(j+.57),depth=1.2+2.2*hash(j+.83);
    i+=depth*Math.exp(-(((y-centre)/width)**2))*smooth((z-apron-1)/2);
  }
  return i+1.4*smooth((z-(top-1.1))/1.1)**2;
}

// Tables along the coast, every half metre: the profile of the cliff at y.
const table={y0:400,y1:1460,step:.5};
table.n=Math.round((table.y1-table.y0)/table.step)+1;
for(const key of ['road','inland','foot','apron','top','back','need'])table[key]=new Float32Array(table.n);
for(let i=0;i<table.n;i++){
  const y=table.y0+i*table.step,foot=footInland(y),apron=apronTop(y),road=roadHeight(y);
  const top=plateau(y,foot+6,road,26);
  let back=0;
  if(cliffCoast(y)>0)for(let z=0;z<=top;z+=.3)back=Math.max(back,inset(y,z,Math.max(top,4),apron));
  table.road[i]=road;table.foot[i]=foot;table.apron[i]=apron;table.back[i]=back+.4;
  table.need[i]=cliffCoast(y)>.05?foot+back+.4+rimRoom(y):0;
}
// The road keeps its room from the rim: the widest need nearby, then smoothed.
{
  const reach=36,sigma=24,wide=new Float32Array(table.n);
  for(let i=0;i<table.n;i++){
    let m=0;
    for(let j=Math.max(0,i-reach);j<=Math.min(table.n-1,i+reach);j++)m=Math.max(m,table.need[j]);
    wide[i]=m;
  }
  for(let i=0;i<table.n;i++){
    let sum=0,weight=0;
    for(let j=Math.max(0,i-3*sigma);j<=Math.min(table.n-1,i+3*sigma);j++){
      const w=Math.exp(-.5*((j-i)/sigma)**2);sum+=w*wide[j];weight+=w;
    }
    const y=table.y0+i*table.step;
    table.inland[i]=Math.max(roadBase(y),sum/weight);
    table.top[i]=plateau(y,table.foot[i]+6,table.road[i],table.inland[i]);
  }
}
function lookup(key,y){
  const u=clamp((y-table.y0)/table.step,0,table.n-1.001),i=Math.floor(u),f=u-i,a=table[key];
  return a[i]+(a[i+1]-a[i])*f;
}
// The cliff at y: foot and top edge of the wall (metres inland), apron and top heights.
export function cliffAt(y){
  const c=cliffCoast(y),foot=lookup('foot',y);
  return {c,face:faceWeight(y),foot,edge:foot+lookup('back',y),apron:lookup('apron',y),top:lookup('top',y),
    road:lookup('road',y),inland:lookup('inland',y)};
}
const softplus=(v,k)=>v/k>30?v:k*Math.log1p(Math.exp(v/k));
const smoothMax=(a,b,k)=>{const h=clamp(.5+.5*(b-a)/k,0,1);return a+(b-a)*h+k*h*(1-h)*.5};

// The ground with the headland: h is the natural height there.
export function cliffTerrain(x,y,h){
  if(y<455||y>1376)return h;
  const d=shoreline(y)-x;
  if(d<-2||d>320)return h;
  const w=bodyWeight(y);
  if(w<=0)return h;
  const road=lookup('road',y),inland=lookup('inland',y),out=d-inland,face=faceWeight(y);
  // The full headland: hill and road inland, plateau, wall and apron towards the sea.
  let z;
  if(out>=0){
    // Behind the road the hill rises and falls back to the natural ground.
    // In the north it falls gently, so the Costa Brava track can climb it.
    const fall=.28-.18*smooth((y-1150)/50);
    const core=road+hillRise(y)*smooth((out-5)/27)-fall*softplus(out-38,6);
    z=core+(smoothMax(h,core,3)-core)*smooth((out-8)/10);
  }else{
    const foot=lookup('foot',y),edge=foot+lookup('back',y),apron=lookup('apron',y);
    const top=plateau(y,Math.max(d,edge),road,inland);
    // The wall itself: a steep ramp behind the face, so the ground stays inside the rock.
    if(d<foot)z=apron*Math.pow(smooth(Math.max(0,d)/foot),.6);
    else if(d<edge)z=apron+(top-apron)*Math.pow(clamp((d-foot)/(edge-foot),0,1),2.2);
    else z=top;
    if(d<0)z=Math.min(z,h);
  }
  // Where the cliff ends, the headland comes down to the beach as a grassy bluff
  // instead: the same ground on both sides of the road line, cut back to a slope
  // rising from the beach, so it meets the shore without a step.
  if(face<1){
    const bluff=h+.45*softplus(d-6,2);
    z+=(1-face)*(-smoothMax(-z,-bluff,2)-z);
  }
  // The headland ends 320 m inland. In the north the hill falls so gently that it would
  // still stand metres above the natural ground there, as a step; it gives way to that
  // ground over the last hundred metres instead.
  return h+w*(z-h)*(1-smooth((d-205)/110));
}
// The grade of the cliff road never reaches down the wall: 0 there, 1 inland of the rim.
export function cliffKeep(x,y){
  if(y<500||y>1305)return 1;
  const {c,edge}=cliffAt(y);
  return 1-c*(1-smooth((shoreline(y)-x-edge-1.5)/5));
}
// Where the ground stands in for the wall (between foot and top edge) the
// ground splats would show as a sloping skirt in front of the rock: there they
// are drawn as sea, below the apron. Returns the distance to the shore the
// ground layers should use.
export function cliffShore(x,y,shore){
  if(y<500||y>1305||shore<0||shore>80)return shore;
  const {face,foot,edge}=cliffAt(y);
  return face>.35&&shore>foot-.3&&shore<edge+.2?-1:shore;
}
// 1 where the ground is bare rock or pebbles (no grass), 0 elsewhere.
export function cliffBare(x,y){
  if(y<500||y>1305)return 0;
  const shore=shoreline(y)-x;
  if(shore>60||shore<-5)return 0;
  const {face,edge}=cliffAt(y);
  return face*(1-smooth((shore-edge-.5)/2.5));
}
// The colour of the ground: rock and pebbles below the rim, dry Mediterranean
// soil on the clifftop instead of beach sand.
const pebbles=rgb('8d877c'),dryTop=rgb('9a8a68');
export function cliffTint(x,y,colour,light){
  if(y<480||y>1320)return colour;
  const shore=shoreline(y)-x;
  if(shore>140||shore<-5)return colour;
  const {c,face,edge}=cliffAt(y),w=bodyWeight(y);
  const soil=dryTop.map((v,k)=>v*light+(colour[k]-v*light)*.35);
  let col=colour.map((v,k)=>v+(soil[k]-v)*w*c*(1-smooth((shore-75)/60)));
  const rock=1-smooth((shore-edge-.5)/2.5);
  return col.map((v,k)=>v+(pebbles[k]*light-v)*rock*face);
}
// The share of the beach colour that the clifftop no longer takes.
export const cliffSand=y=>1-cliffCoast(y);
// 1 on the headland, where the cliffs bring their own plants: the open country stays out.
export function cliffAuthored(x,y){
  if(y<470||y>1320)return 0;
  const shore=shoreline(y)-x;
  return bodyWeight(y)*(1-smooth((shore-lookup('inland',y)-70)/30));
}
// The zone of the HUD and the maps.
export const inCliffs=(x,y)=>y>520&&y<1300&&shoreline(y)-x<lookup('inland',y)+60&&cliffCoast(y)>.3;

// ---- The road and its lay-bys (built by side-roads.js like every side road) ----
const roadX=y=>shoreline(y)-lookup('inland',y);
function coastalPoints(){
  const points=[];
  for(let y=452;y<=1172;y+=6)points.push([roadX(y),y]);
  // The road leaves the clifftop in a tight bend for the end of the Costa Brava track.
  points.push([roadX(1214),1214],[600,1215]);
  return points;
}
// A lay-by leaves the road at y0, swings out by `out` metres towards the sea and
// runs back onto the carriageway at y1. It joins the road only where it leaves:
// a loop of road and lay-by would bend the grade of both.
function layby(name,y0,y1,out){
  const points=[];
  for(let k=0;k<=12;k++){
    const t=k/12,y=y0+(y1-y0)*t,swing=out*Math.sin(Math.PI*t)+.5*t;
    points.push([roadX(y)+swing,y]);
  }
  return {name,kind:'gravel',from:cliffRoadName,points};
}
export const cliffPlans=[
  {name:cliffRoadName,kind:'paved',from:'road',to:'Senda de la Costa Brava',points:coastalPoints()},
  layby(laybyNames[0],1008,1063,5.4),
  layby(laybyNames[1],1118,1167,5.2),
];

// ---- The rock ----
const sun=(()=>{const v=[-.32,.82,1.04],n=Math.hypot(...v);return v.map(c=>c/n)})();
const hardRock=['8b857c','9e978b','76716a','a69e90'].map(rgb),softRock=['a8876a','b69674','8f7059','9d7b5f'].map(rgb);
const rimSoil=rgb('85796a'),ironBand=rgb('97614a'),wetRock=rgb('403c35'),lichen=rgb('c98d3c'),saltCrust=rgb('d9d4c7');
// The colour of the rock at a place: its bed, the dark wet foot, salt above it,
// orange lichen on the upper walls and dark streaks where water runs down.
function rockColour(x,y,z,streak=0){
  const {bed,f}=bedAt(bedLevel(y,z));
  let c=bed.hard>.5?hardRock[Math.floor(bed.tone*3.999)]:bed.tone>.86?ironBand:softRock[Math.floor(bed.tone*3.999)];
  if(f>.88)c=shade(c,.8);
  const wet=1-smooth((z-.6)/1.4),salt=Math.exp(-(((z-2.6)/1.1)**2))*(.5+.5*Math.sin(x*.7+y*.4));
  c=c.map((v,k)=>v+(saltCrust[k]-v)*.32*salt);
  c=c.map((v,k)=>v+(wetRock[k]-v)*.85*wet);
  const spots=Math.sin(x*.83+z*1.27+y*.31)*Math.sin(y*1.07-z*.71+x*.19);
  if(z>5&&spots>.8)c=c.map((v,k)=>v+(lichen[k]-v)*.3*smooth((spots-.8)/.15));
  return shade(c,1-.22*streak);
}
// Heights of the patch rows on the wall at y between base and top: the bed
// boundaries, with beds thicker than 1.3 m split evenly.
function bedRows(y,base,top){
  const offset=bedLevel(y,0),rows=[base];
  let level=Math.floor((base+offset)/beds.period)*beds.period;
  while(level<top+offset){
    for(const b of beds.list){
      const n=Math.ceil(b.thick/1.3);
      for(let k=1;k<=n;k++){const z=level+b.thick*k/n-offset;if(z>rows.at(-1)+.25&&z<top-.25)rows.push(z)}
      level+=b.thick;
    }
  }
  rows.push(top);
  return rows;
}
const streakAt=(u,z)=>(.5+.5*Math.sin(u*2.3+3*Math.sin(u*.37)))**8*smooth((z-3)/4);
// The foot line of the wall, sampled every `step` metres of its length.
function footStations(step){
  const ys=[],xs=[],len=[0];
  for(let y=508;y<=1300;y+=.25){ys.push(y);xs.push(shoreline(y)-lookup('foot',y))}
  for(let i=1;i<ys.length;i++)len.push(len[i-1]+Math.hypot(xs[i]-xs[i-1],ys[i]-ys[i-1]));
  const out=[],last=ys.length-1;
  for(let s=0,i=0;s<=len[last];s+=step){
    while(i<last-1&&len[i+1]<s)i++;
    const f=(s-len[i])/(len[i+1]-len[i]),y=ys[i]+(ys[i+1]-ys[i])*f,x=xs[i]+(xs[i+1]-xs[i])*f;
    const a=Math.max(0,i-6),b=Math.min(last,i+7),l=Math.hypot(xs[b]-xs[a],ys[b]-ys[a]);
    const tx=(xs[b]-xs[a])/l,ty=(ys[b]-ys[a])/l;
    out.push({s,x,y,tx,ty,nx:ty,ny:-tx});
  }
  return out;
}
const quad=(A,B,C,D)=>({centre:[0,1,2].map(q=>(A[q]+B[q]+C[q]+D[q])*.25),
  u:[0,1,2].map(q=>(B[q]-A[q]+D[q]-C[q])*.5),v:[0,1,2].map(q=>(C[q]-A[q]+D[q]-B[q])*.5)});

// height(x,y): the finished ground. detail: the rock detail of world.js.
export function* addCliffRock(land,route,{height,detail}){
  clearCliffStrip(land,route);
  const rand=random(0xc11ff5),far=M.mesaFar,near=M.sandstoneDetail;
  // The wall at a station: its foot, apron and top, and points on it.
  function wall(st){
    const c=faceWeight(st.y),foot=lookup('foot',st.y),back=lookup('back',st.y),apron=lookup('apron',st.y);
    const top=height(shoreline(st.y)-foot-back-1,st.y);
    return {c,foot,back,apron,top,base:Math.max(apron-1.2,-.4)};
  }
  const at=(st,w,z)=>{const i=inset(st.y,z,w.top,w.apron);return [st.x-st.nx*i,st.y-st.ny*i,z,i]};
  const light=(st,w,z)=>{
    const slope=(inset(st.y,z+.2,w.top,w.apron)-inset(st.y,z-.2,w.top,w.apron))/.4,n=Math.hypot(1,slope);
    return .8+.3*((st.nx*sun[0]+st.ny*sun[1])/n+slope/n*sun[2]);
  };
  // Distant walls: large splats, shown only from afar (the detail takes over nearby).
  for(const st of footStations(.9)){
    if(due())yield;
    const w=wall(st);
    if(w.c<.05||w.top-w.apron<2.5)continue;
    const rows=Math.ceil((w.top-w.base)/.75),dz=(w.top-w.base)/rows,angle=Math.atan2(st.ty,st.tx);
    let below=null;
    for(let k=0;k<=rows;k++){if(due())yield;
      const z=w.base+k*dz,p=at(st,w,z),col=rockColour(p[0],p[1],z,streakAt(st.s,z));
      land.add(p[0],p[1],z,.58,.22,.5,shade(col,light(st,w,z)*rand(.94,1.06)),angle,.99,8,0,0,far);
      // Treads of benches and the undersides of overhangs between two rows.
      if(below&&Math.abs(p[3]-below[3])>.45){
        const n=Math.floor(Math.abs(p[3]-below[3])/.45),up=p[3]>below[3];
        for(let j=1;j<=n;j++){
          const t=j/(n+1),x=below[0]+(p[0]-below[0])*t,y=below[1]+(p[1]-below[1])*t;
          land.add(x,y,up?below[2]+.1:z-.1,.55,.5,.14,shade(col,up?1.02:.55),angle,.99,8,0,0,far);
        }
      }
      below=p;
    }
    // The flat top between the rim and the clifftop ground.
    const inner=inset(st.y,w.top,w.top,w.apron),outer=w.back+.6;
    for(let i=inner;i<outer;i+=.7)
      {if(due())yield;land.add(st.x-st.nx*i,st.y-st.ny*i,w.top+.05,.5,.45,.12,shade(rimSoil,rand(.85,1.05)),angle,.99,8,0,0,far);}
  }
  // Nearby walls: surface samples that the GPU covers with small rock splats.
  // Their rows follow the beds, so every bed keeps one clean colour band.
  const stations=footStations(1.6);
  for(let j=0;j+1<stations.length;j++){
    if(due())yield;
    const st=stations[j],next=stations[j+1],w=wall(st),wn=wall(next);
    if(w.c<.05||w.top-w.apron<2.5)continue;
    const levels=bedRows(st.y,w.base,w.top),shift=bedLevel(next.y,0)-bedLevel(st.y,0);
    for(let k=0;k+1<levels.length;k++){if(due())yield;
      const [z0,z1]=[levels[k],levels[k+1]],n0=clamp(z0-shift,wn.base,wn.top),n1=clamp(z1-shift,wn.base,wn.top);
      if(n1-n0<.05)continue;
      const {centre,u,v}=quad(at(st,w,z0),at(next,wn,n0),at(st,w,z1),at(next,wn,n1));
      const col=rockColour(centre[0],centre[1],(z0+z1)/2,streakAt(st.s+.8,centre[2]));
      detail.patch(centre,u,v,shade(col,light(st,w,centre[2])),0,near);
    }
    const inner=inset(st.y,w.top,w.top,w.apron),outer=w.back+.6,width=outer-inner;
    if(width>.2){
      const mid=inner+width*.5,centre=[st.x-st.nx*mid,st.y-st.ny*mid,w.top+.04];
      detail.patch(centre,[st.tx*1.7,st.ty*1.7,0],[-st.nx*width,-st.ny*width,0],shade(rimSoil,rand(.85,1.05)),0,near);
    }
  }
  // The apron: blocks fallen from the wall, rounded by the surf towards the water;
  // in the cove a beach of pebbles.
  const rubble=random(0x7a115);
  for(const st of footStations(1.2)){
    if(due())yield;
    const w=wall(st);
    if(w.c<.3)continue;
    const blocks=Math.round(rubble(.6,1.5)*(Math.min(w.foot,9)+3)/2.4);
    for(let n=0;n<blocks;n++){if(due())yield;
      const t=rubble(0,1)**.75,dd=-2.6+(w.foot+3)*t,y=st.y+rubble(-.7,.7),x=shoreline(y)-dd;
      const r=(rubble(.22,.62)+1.15*smooth(dd/Math.max(w.foot,1))*rubble(0,1)**2)*(dd<0?.85:1)*(w.foot>14&&dd<w.foot-5?.5:1);
      const z=Math.max(height(x,y),-.7),a=rubble(0,TAU);
      const col=shade(hardRock[n%4].map((v,k)=>v+(wetRock[k]-v)*(dd<1.5?.55:.15)),rubble(.72,1.02));
      // Above the surf the blocks keep their broken faces (rock patches, geology.js);
      // in the surf they are worn round. Each has its own proportions.
      const long=rubble(.9,1.5),flat=rubble(.5,.95);
      if(dd>=1.5&&(r>.7&&rubble(0,1)<.55||r>.3)){
        detail.clast(x,y,z-.15*r,r*1.35*long/1.2,r*1.05,r*.8*flat/.72,a,col,near);
        land.add(x,y,z+.25*r,r*1.25*long/1.2,r*.95,r*.65*flat/.72,col,a,.99,8,0,0,far);
      }else{
        land.add(x,y,z+.3*r*flat/.72,r*1.2*long/1.2,r*.9,r*.62*flat/.72,col,a,.99,8,rubble(-.25,.25),rubble(-.25,.25));
        land.add(x+.25*r*Math.cos(a),y+.25*r*Math.sin(a),z+.55*r*flat/.72,r*.75,r*.6,r*.4*flat/.72,shade(col,rubble(1.0,1.12)),a+rubble(.3,1.2),.98,8);
      }
    }
    if(w.foot>9){
      // The pebble beach of the cove.
      for(let n=0;n<Math.round(w.foot*2.2);n++){if(due())yield;
        // Sizes spread over a factor of five, most of them small; flat or round, tipped.
        const dd=rubble(.5,w.foot-1),y=st.y+rubble(-.7,.7),x=shoreline(y)-dd,r=.04*Math.exp(rubble(0,1)**1.5*1.6);
        const flat=rubble(.35,.8),col=hardRock[Math.floor(rubble(0,4))].map((v,k)=>v+(wetRock[k]-v)*(dd<2?.5:0));
        land.add(x,y,height(x,y)+r*flat*.6,r*rubble(1.05,1.6),r,r*flat,shade(col,rubble(.7,1.15)),rubble(0,TAU),.98,8,rubble(-.3,.3),rubble(-.3,.3));
      }
    }
  }
  // Sea stacks and an arch off the headland, standing in the water.
  const tops=[];
  for(const [y,d,rx,ry,top,turn] of stacks){
    if(due())yield;
    const cx=shoreline(y)-d;
    addStack(land,detail,rand,cx,y,rx,ry,top,turn);
    tops.push({x:cx,y,rx,ry,z:top});
    surfRing(land,rand,cx,y,(rx+ry)*.5+.4);
  }
  addArch(land,detail,rand,arch);
  for(const [y,d] of [arch.a,arch.b]){if(due())yield;surfRing(land,rand,shoreline(y)-d,y,4.4);}
  for(const [y,d,r,h] of rocks){
    if(due())yield;
    const x=shoreline(y)-d;
    detail.clast(x,y,-.4,r*1.4,r*1.1,h,rand(0,TAU),shade(hardRock[1],.8),near);
    land.add(x,y,h*.3-.3,r*1.3,r,h*.7,shade(hardRock[0],.75),rand(0,TAU),.99,8,0,0,far);
    surfRing(land,rand,x,y,r*1.2);
  }
  addCliffSurf(land,rand);
  return tops;
}
// [y, d (negative: offshore), radii, height, turn] of the stacks; the arch's feet; rocks awash.
const stacks=[[1032,-17,7.2,5.6,31,.4],[1066,-33,4.6,3.8,22,1.1],[1092,-13,3.2,2.6,13,.2],[1010,-45,2.6,2.2,7.5,0],[1121,-9,2,1.7,5,.8]];
const arch={a:[952,-20],b:[976,-33],rise:12};
const rocks=[[945,-9,1.6,1.2],[1003,-24,1.2,.8],[1048,-26,2,1.4],[1080,-20,1.4,1],[1140,-6,1.8,1.1],[870,-8,1.3,.9],[715,-5,1.5,1],[1205,-11,1.7,1.3]];

function addStack(land,detail,rand,cx,cy,rx,ry,top,turn){
  const phase=[rand(0,TAU),rand(0,TAU),rand(0,TAU)];
  const radius=a=>rx*ry/Math.hypot(ry*Math.cos(a),rx*Math.sin(a))*(1+.13*Math.sin(3*a+phase[0])+.07*Math.sin(5*a+phase[1])+.04*Math.sin(9*a+phase[2]));
  function point(a,z){
    const {bed}=bedAt(bedLevel(cy,z));
    // Faceted, leaning, eaten back in soft beds and at the waterline.
    const facets=1+.16*vnoise(a*2.2+cx,z/5)+.07*vnoise(a*5+cy,z/1.8);
    const r=Math.max(.3,radius(a)*facets*(1-.2*z/top)-.75*Math.exp(-(((z-1.2)/.9)**2))-(1-bed.hard)*.45-1.3*smooth((z-(top-1.2))/1.2)**2);
    const lean=.05*z+.6*vnoise(cx,z/7);
    return [cx+r*Math.cos(a+turn)+lean*Math.cos(turn*3),cy+r*Math.sin(a+turn)+lean*Math.sin(turn*3),z];
  }
  const lit=a=>.8+.3*(Math.cos(a+turn)*sun[0]+Math.sin(a+turn)*sun[1]);
  const mean=(rx+ry)*.5,base=-2;
  const rows=Math.ceil((top-base)/.75),dz=(top-base)/rows,around=Math.ceil(TAU*mean/.85);
  for(let k=0;k<=rows;k++)for(let j=0;j<around;j++){
    const a=TAU*(j+.5*(k%2))/around,z=base+k*dz,p=point(a,z);
    land.add(p[0],p[1],z,.58,.22,.5,shade(rockColour(p[0],p[1],z),lit(a)*rand(.94,1.06)),a+turn+Math.PI/2,.99,8,0,0,M.mesaFar);
  }
  const rowsNear=Math.ceil((top-base)/1.25),dzn=(top-base)/rowsNear,aroundNear=Math.ceil(TAU*mean/1.6);
  for(let k=0;k<rowsNear;k++)for(let j=0;j<aroundNear;j++){
    const a0=TAU*j/aroundNear,a1=TAU*(j+1)/aroundNear,z0=base+k*dzn,z1=z0+dzn;
    const {centre,u,v}=quad(point(a0,z0),point(a1,z0),point(a0,z1),point(a1,z1));
    detail.patch(centre,u,v,shade(rockColour(...centre),lit((a0+a1)/2)),0,M.sandstoneDetail);
  }
  // The flat top, with a little soil.
  const rings=Math.ceil(mean/1.2),tx=point(0,top)[0]/2+point(Math.PI,top)[0]/2,ty=point(Math.PI/2,top)[1]/2+point(-Math.PI/2,top)[1]/2;
  for(let k=0;k<rings;k++){
    const f=(k+.5)/rings,n=Math.max(6,Math.ceil(TAU*mean*f/1.2));
    for(let j=0;j<n;j++){
      const a=TAU*(j+.5)/n,edge=point(a,top),b=a+turn;
      const x=tx+(edge[0]-tx)*f,y=ty+(edge[1]-ty)*f,col=shade(f<.8?dryTop:rockColour(x,y,top),rand(.9,1.05));
      land.add(x,y,top-.08,.75,.7,.16,col,rand(0,TAU),.99,8,0,0,M.mesaFar);
      detail.patch([x,y,top-.06],[1.3*Math.cos(b+Math.PI/2),1.3*Math.sin(b+Math.PI/2),0],[1.3*Math.cos(b),1.3*Math.sin(b),0],col,0,M.sandstoneDetail);
    }
  }
}
// The arch: two piers joined high up by a slab of hard rock that the sea has
// hollowed out from below.
function addArch(land,detail,rand,{a,b,rise}){
  const top=rise+3.2,A=[shoreline(a[0])-a[1],a[0]],B=[shoreline(b[0])-b[1],b[0]];
  addStack(land,detail,rand,A[0],A[1],4.2,3.6,top,.3);
  addStack(land,detail,rand,B[0],B[1],3.8,3.2,top-.6,1.2);
  const span=[B[0]-A[0],B[1]-A[1]],length=Math.hypot(...span),along=span.map(v=>v/length),across=[-along[1],along[0]];
  const width=t=>4.2-.9*Math.sin(Math.PI*t),under=t=>rise*Math.pow(Math.sin(Math.PI*clamp(t,0,1)),.45)-.6;
  const height=t=>top-.6*t-.35*Math.sin(5*t);
  const point=(t,side,z)=>{
    const w=width(t)/2*side*(1-.12*smooth((z-(height(t)-1))/1));
    return [A[0]+span[0]*t+across[0]*w,A[1]+span[1]*t+across[1]*w,z];
  };
  const far=M.mesaFar,near=M.sandstoneDetail,angle=Math.atan2(along[1],along[0]);
  const t0=.1,t1=.9,steps=Math.ceil(length*(t1-t0)/.8);
  for(let i=0;i<=steps;i++){
    const t=t0+(t1-t0)*i/steps,z0=under(t),z1=height(t);
    // The sides, the flat top with a little soil and the hollowed underside.
    for(const side of [-1,1]){
      const lit=.8+.3*(across[0]*side*sun[0]+across[1]*side*sun[1]);
      for(let z=z0;z<=z1;z+=.7){const p=point(t,side,z);land.add(...p,.5,.22,.45,shade(rockColour(...p),lit*rand(.94,1.06)),angle,.99,8,0,0,far)}
    }
    for(let k=-2;k<=2;k++){
      const w=width(t)*k/5,x=A[0]+span[0]*t+across[0]*w,y=A[1]+span[1]*t+across[1]*w;
      land.add(x,y,z1-.05,.5,.5,.14,shade(k===0?dryTop:rockColour(x,y,z1),rand(.9,1.05)),angle,.99,8,0,0,far);
      land.add(x,y,z0,.5,.5,.14,shade(rockColour(x,y,z0),.5),angle,.99,8,0,0,far);
    }
  }
  const nearSteps=Math.ceil(length*(t1-t0)/1.6);
  for(let i=0;i<nearSteps;i++){
    const ta=t0+(t1-t0)*i/nearSteps,tb=t0+(t1-t0)*(i+1)/nearSteps;
    for(const side of [-1,1]){
      const lit=.8+.3*(across[0]*side*sun[0]+across[1]*side*sun[1]);
      const rows=Math.ceil((height(ta)-under(ta))/1.3);
      for(let k=0;k<rows;k++){
        const za=under(ta)+(height(ta)-under(ta))*k/rows,zb=under(ta)+(height(ta)-under(ta))*(k+1)/rows;
        const zc=under(tb)+(height(tb)-under(tb))*k/rows,zd=under(tb)+(height(tb)-under(tb))*(k+1)/rows;
        const {centre,u,v}=side>0?quad(point(ta,1,za),point(tb,1,zc),point(ta,1,zb),point(tb,1,zd)):quad(point(tb,-1,zc),point(ta,-1,za),point(tb,-1,zd),point(ta,-1,zb));
        detail.patch(centre,u,v,shade(rockColour(...centre),lit),0,near);
      }
    }
    // Top and underside: across the slab.
    for(const [z,face] of [[t=>height(t),1],[t=>under(t),-1]]){
      const P=point(ta,-1,z(ta)),Q=point(tb,-1,z(tb)),R=point(ta,1,z(ta)),S=point(tb,1,z(tb));
      const {centre,u,v}=face>0?quad(P,Q,R,S):quad(Q,P,S,R);
      detail.patch(centre,u,v,shade(rockColour(...centre),face>0?1.05:.5),0,near);
    }
  }
}

// ---- The surf against the cliff foot ----
// Material cliffSurf; its fraction holds the kind (0 surge, 1 spray, 2 lace) and a seed.
const surfCode=(kind,seed)=>M.cliffSurf+(kind+.9*seed)/3;
const foam=rgb('e8f2ee');
// A surge splat at x,y; inward: the horizontal direction from the water to the rock.
// Its turn carries that direction to the shader (inward = (sin a, -cos a)).
function surge(land,rand,x,y,inward){
  land.add(x,y,.1,rand(.35,.6),rand(.5,.9),.12,shade(foam,rand(.92,1.02)),Math.atan2(inward[1],inward[0])+Math.PI/2,.85,8,
    0,0,surfCode(0,rand(0,1)));
}
const spray=(land,rand,x,y)=>land.add(x,y,.4,rand(.25,.5),rand(.3,.55),rand(.3,.5),shade(foam,rand(.95,1.03)),rand(0,TAU),.7,8,0,0,surfCode(1,rand(0,1)));
function surfRing(land,rand,cx,cy,r){
  const n=Math.ceil(TAU*r/.7);
  for(let j=0;j<n;j++){
    const a=TAU*j/n,c=Math.cos(a),s=Math.sin(a),out=r+rand(0,.8);
    surge(land,rand,cx+out*c,cy+out*s,[-c,-s]);
    if(j%2===0)spray(land,rand,cx+(r+.2)*c,cy+(r+.2)*s);
  }
}
function addCliffSurf(land,rand){
  for(let y=514;y<=1296;y+=.5){
    const c=cliffCoast(y);
    if(rand(0,1)>c)continue;
    const coast=shoreline(y);
    // The surge on the apron and the wall, spray where a wave hits, lace drifting out.
    surge(land,rand,coast+rand(-.4,1.4),y+rand(-.2,.2),[-1,0]);
    if(rand(0,1)<.7)spray(land,rand,coast+rand(-.6,.8),y+rand(-.25,.25));
    for(let k=0;k<2;k++)land.add(coast+rand(1,22),y+rand(-.25,.25),.05,rand(.2,.5),rand(.6,1.6),.04,shade(foam,rand(.9,1)),rand(-.4,.4),.75,6,0,0,surfCode(2,rand(0,1)));
  }
  // North of the beaches the open sea needs its breakers and foam patches too (as in scenery.js).
  for(let y=851.5;y<=1300;y+=1.5){
    const coast=shoreline(y);
    for(let row=2;row<5;row++)land.add(coast+24,y,.05,rand(.30,.46),rand(1.0,1.45),.04,shade(foam,rand(.91,1.02)),rand(-.06,.06),.9,6,0,0,M.surfFoam+(row+rand(0,.9))/5);
    for(let j=0;j<3;j++)land.add(coast+rand(8,390),y,.07,rand(.16,.62),rand(1.2,4.6),.04,shade(rgb('84bebd'),rand(.84,1.09)),rand(-.33,.33),.6,5,0,0,M.seaFoam+rand(0,.99));
  }
}
// Vertex stage, after seaLightShader (sea.js): moves a cliffSurf splat with the
// waves. The bore of each swell wave reaches the cliff when the swash would run
// up a beach: it piles up on the apron and the wall and drains back (kind 0),
// throws spray up the rock (1) and leaves lace that drifts out to sea (2).
export const cliffSurfShader=`
void placeCliffSurf(inout vec4 p,inout vec4 s,vec4 q,float code){
  float kind=floor(code*3.),seed=fract(code*3.)/.9,rough=seaRough();
  vec3 wash=swash(p.y);
  float strength=wash.y/mix(${(4).toFixed(1)},${(8).toFixed(1)},rough),run=clamp(wash.x/max(wash.y,.01),0.,1.);
  if(kind<1.){
    float yaw=2.*atan(q.w,q.x);
    vec2 inward=vec2(sin(yaw),-cos(yaw));
    p.xy+=inward*(.4+1.4*seed)*run;
    p.z=.12+mix(.9,2.8,rough)*strength*(.45+.55*seed)*run*run;
    p.w*=smoothstep(.03,.25,run)*(.6+.4*seed);
    s.xyz*=1.+.9*run;
  }else if(kind<2.){
    float t=fract(wash.z+.04*seed)/.3;
    if(t>=1.){p.w=0.;return;}
    p.z+=mix(1.8,7.5,rough)*strength*(.3+.7*seed)*sin(3.1416*min(1.,t*1.1));
    p.xy+=vec2(1.5*(seed-.35),.8*(fract(seed*7.3)-.5))*t;
    s.xyz*=1.+3.*t;
    p.w*=.85*(1.-t)*(1.-t)*smoothstep(0.,.08,t);
  }else{
    vec2 shift;float whitecap;
    vec4 sea=seaSurface(p.xy,.6,shift,whitecap);
    float age=fract(wash.z-.15);
    p.x+=5.*age*(.4+seed);
    p.xyz=vec3(p.xy+shift,sea.x+.05);
    p.w*=smoothstep(0.,.12,age)*(1.-smoothstep(.5,.9,age))*(.5+.5*seed);
  }
}`;

// ---- Clifftop life, rails and walls ----
// The strip from the road to the sea, where the cliffs bring their own plants.
function seaward(x,y,margin=3.2){
  if(y<505||y>1292||cliffCoast(y)<.2)return false;
  return shoreline(y)-x<lookup('inland',y)-margin;
}
// Takes the plants, rocks and shadows that earlier steps put between road and sea.
export function clearCliffStrip(land,route,splats=true){
  const gone=it=>seaward(it.x,it.y);
  land.forest.fell(route.obstacles,gone,{solids:gone});
  if(!splats)return;
  const d=land.data;
  let n=0;
  for(let i=0;i<land.count;i++){
    const k=15*i,layer=d[k+11];
    if(layer>=7&&layer<=8&&seaward(d[k],d[k+1]))continue;
    if(n!==i)d.copyWithin(15*n,k,k+15);
    n++;
  }
  land.count=n;
}
// A copy of a tree template bent and flattened by the wind: the trunk leans
// towards +x and the crown streams out that way.
function windBent(model,strength){
  const src=model.cloud,data=new Float32Array(src.data.subarray(0,15*src.count));
  for(let i=0;i<src.count;i++){
    const k=15*i,z=Math.max(0,data[k+2]),slope=strength*(.11*z+.12);
    data[k]+=strength*(.055*z*z+.12*z);
    if(z>4){data[k+2]=4+(z-4)*.72;data[k]+=(z-4)*.18*strength*2;data[k+1]*=.92}
    if(data[k+5]>Math.max(data[k+3],data[k+4]))data[k+12]=-slope;
    else{const g=data[k+12];data[k+12]=g/(1+slope*g);data[k+13]/=1+slope*g}
  }
  return {cloud:{data,count:src.count},coarse:model.coarse,medium:model.medium??src.count};
}
function template(seed,far,near){
  const cloud=new Cloud(192),rand=random(seed);
  far(cloud,rand);
  const coarse=cloud.count;
  near(cloud,rand);
  return {cloud:{data:cloud.data,count:cloud.count},coarse};
}
// Lentisk: a dense, dark, wind-shorn cushion.
const lentisk=seed=>template(seed,(cloud,rand)=>{
  const leaf=['47532d','56633a','3c4627'].map(rgb);
  for(let i=0;i<5;i++){const a=i*TAU/5;cloud.add(Math.cos(a)*.45,Math.sin(a)*.4,.3,.55,.5,.32,shade(leaf[i%3],rand(.85,1.05)),a,.9)}
  cloud.add(0,0,.45,.6,.55,.3,leaf[0],0,.92);
},(cloud,rand)=>{
  const leaf=['4e5b31','5f6d3c','3f4a29','6b7442'].map(rgb);
  for(let i=0;i<90;i++){
    const a=rand(0,TAU),u=rand(.15,1),r=Math.sqrt(u)*.95,z=.62*Math.sqrt(Math.max(0,1-r*r))+rand(-.04,.06);
    cloud.add(Math.cos(a)*r,Math.sin(a)*r*.88,z,rand(.09,.16),rand(.07,.12),.06,shade(leaf[i%4],rand(.8,1.18)),rand(0,TAU),.95);
  }
});
// Broom: green switches with yellow flowers.
const broom=seed=>template(seed,(cloud,rand)=>{
  cloud.add(0,0,.45,.38,.36,.4,rgb('7b8a3c'),0,.75);
  cloud.add(0,0,.8,.34,.3,.2,rgb('c4a434'),0,.8);
},(cloud,rand)=>{
  const stem=rgb('5f7032'),flower=['e8c22a','f0d040','d9aa1e'].map(rgb);
  for(let i=0;i<26;i++){
    const a=rand(0,TAU),r=rand(.05,.35),tip=[Math.cos(a)*(r+.25),Math.sin(a)*(r+.25),rand(.6,1.05)];
    cloud.stroke([Math.cos(a)*r*.3,Math.sin(a)*r*.3,0],tip,.013,shade(stem,rand(.8,1.1)),.92);
    for(let j=0;j<3;j++){
      const t=.55+.2*j;
      cloud.add(tip[0]*t,tip[1]*t,tip[2]*(t+.05),.05,.04,.04,shade(flower[(i+j)%3],rand(.9,1.12)),a,.95);
    }
  }
});

// models: the forest's and the wild flora's templates by name; tops: the stacks.
export function* addCliffLife(land,route,{forest,models,obstacle,floor,slopes,tops=[]}){
  const rand=random(0xc11ffe),surface=route.surface;
  // The rock is in place now: only plants and their obstacles are taken.
  clearCliffStrip(land,route,false);
  const lanes=route.roads.filter(r=>r.lane&&(r.lane.name===cliffRoadName||laybyNames.includes(r.lane.name)));
  const road=lanes.find(r=>r.lane.name===cliffRoadName);
  // Distance from a lane's edge, from samples every metre.
  const cells=new Map(),key=(x,y)=>Math.floor(x/8)+','+Math.floor(y/8);
  for(const lane of lanes){if(due())yield;for(let s=0;s<=lane.length;s+=1){
    if(due())yield;
    const p=lane.at(s),k=key(p.x,p.y);
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push([p.x,p.y,lane.lane.half]);
  }}
  const fromLanes=(x,y)=>{
    let best=99;const ix=Math.floor(x/8),iy=Math.floor(y/8);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const [px,py,h] of cells.get((ix+i)+','+(iy+j))||[])best=Math.min(best,Math.hypot(px-x,py-y)-h);
    // The main roads count as well: the coast road runs through the south end of the clifftop.
    const near=route.nearest(x,y);
    return Math.min(best,near.d-near.half);
  };
  const grade=(x,y)=>{const [gx,gy]=slopes(x,y);return Math.round(clamp(gx,-1.27,1.27)*100)+128+256*(Math.round(clamp(gy,-1.27,1.27)*100)+128)};
  // Templates: pines and stone pines bent by the tramontana, lentisk and broom.
  const bent=[];
  for(const [name,strength] of [['pine',.42],['pine',.3],['umbrella',.36],['umbrella',.26]])
    {if(due())yield;bent.push(forest.models.push(windBent(forest.models[models[name][bent.length%models[name].length]],strength))-1);}
  const shrubs={lentisk:[lentisk(0x1e1),lentisk(0x1e2)].map(m=>forest.models.push(m)-1),broom:[broom(0xb10),broom(0xb11)].map(m=>forest.models.push(m)-1)};
  const pick=list=>list[Math.floor(rand(0,list.length))];
  const shadow=rgb('554936');
  const under=forest.understory??=[];
  function shrub(x,y,size){
    const r=rand(0,1),list=r<.4?shrubs.lentisk:r<.58?shrubs.broom:r<.72?models.dryShrub:r<.82?models.lavender:r<.94?models.goldGrass:models.juniper;
    const a=rand(0,TAU);
    under.push({model:pick(list),x,y,z:surface(x,y),scale:size*(list===models.juniper?.5:1),c:Math.cos(a),s:Math.sin(a),tint:-rand(.86,1.08),grade:grade(x,y)});
  }
  function pine(x,y,h){
    // The wind comes from the north-north-west: crowns stream south-south-east.
    const a=Math.atan2(-.92,.38)+rand(-.3,.3),model=bent[Math.floor(rand(0,bent.length))];
    forest.trees.push({model,x,y,z:surface(x,y),scale:h/10,c:Math.cos(a),s:Math.sin(a),tint:rand(.88,1.06)});
    obstacle(x,y,h*.03,surface(x,y)+h);
    floor(x+h*.3,y-h*.55,.026,h*.3,h*.42,.046,shade(shadow,.72),.31,.62,7);
  }
  // Between the road and the rim: cushions of scrub, grass and the odd bent pine.
  for(let y=512;y<=1288;y+=rand(.8,2.2)){
    if(due())yield;
    const {c,edge}=cliffAt(y),inland=lookup('inland',y);
    if(rand(0,1)>c)continue;
    const d=rand(edge+.9,inland+2),x=shoreline(y)-d;
    const gap=fromLanes(x,y);
    if(gap<1.2)continue;
    shrub(x,y,rand(.6,1.5)*(d<edge+3?.75:1));
    if(gap>6&&rand(0,1)<.05)pine(x,y,rand(4.5,8.5));
  }
  // Behind the road: groups of bent pines with scrub beneath, thinning inland.
  for(let y=505;y<=1290;y+=rand(6,14)){
    if(due())yield;
    const inland=lookup('inland',y),w=bodyWeight(y);
    if(rand(0,1)>w)continue;
    const cx=shoreline(y)-inland-rand(9,70),cy=y+rand(-4,4),n=Math.floor(rand(1,5));
    for(let i=0;i<n;i++){if(due())yield;
      const x=cx+rand(-7,7),yy=cy+rand(-7,7);
      if(fromLanes(x,yy)<4.5)continue;
      pine(x,yy,rand(5,12));
      for(let j=0;j<3;j++){const sx=x+rand(-4,4),sy=yy+rand(-4,4);if(fromLanes(sx,sy)>1.2)shrub(sx,sy,rand(.7,1.6))}
    }
    for(let j=0;j<6;j++){if(due())yield;const x=cx+rand(-20,20),yy=cy+rand(-8,8);if(fromLanes(x,yy)>1.2)shrub(x,yy,rand(.6,1.4))}
  }
  // Grass and a cushion or two on the tops of the stacks.
  for(const t of tops){if(due())yield;for(let i=0;i<Math.round(t.rx*t.ry*.8);i++){
    if(due())yield;
    const a=rand(0,TAU),r=Math.sqrt(rand(0,1))*Math.min(t.rx,t.ry)*.7,x=t.x+Math.cos(a)*r,y=t.y+Math.sin(a)*r,b=rand(0,TAU);
    const list=rand(0,1)<.3?shrubs.lentisk:models.goldGrass;
    under.push({model:pick(list),x,y,z:t.z-.1,scale:rand(.5,1.1),c:Math.cos(b),s:Math.sin(b),tint:-rand(.86,1.05),grade:32896});
  }}
  if(!road)return;
  // The guard rail on the sea side wherever the rim comes close; none at the
  // lay-bys, where low stone walls take over, and none where the clifftop is wide.
  const step=2,railed=[];
  for(let s=0;s<=road.length;s+=step){
    if(due())yield;
    const p=road.at(s),side=p.nx>0?1:-1,off=side*(road.lane.half+.85);
    const x=p.x+p.nx*off,y=p.y+p.ny*off,{c,edge}=cliffAt(y);
    const layby=laybySpans.some(([a,b])=>y>a-5&&y<b+5);
    railed.push(c>.5&&!layby&&shoreline(y)-x-edge<12.5);
  }
  // No gaps shorter than 24 m, no rails shorter than 30 m.
  const runs=list=>{const out=[];let start=0;for(let i=1;i<=list.length;i++)if(i===list.length||list[i]!==list[start]){out.push([start,i,list[start]]);start=i}return out};
  for(const [a,b,on] of runs(railed)){if(due())yield;if(!on&&a>0&&b<railed.length&&(b-a)*step<24)for(let i=a;i<b;i++){if(due())yield;railed[i]=true;}}
  for(const [a,b,on] of runs(railed)){if(due())yield;if(on&&(b-a)*step<30)for(let i=a;i<b;i++){if(due())yield;railed[i]=false;}}
  const steel=rgb('a7aaa6'),post=rgb('7c7f7b'),reflector=rgb('f0f0e8');
  const rails=[];
  for(const [a,b,on] of runs(railed)){
    if(due())yield;
    if(!on)continue;
    const s0=a*step,s1=(b-1)*step;
    rails.push([road.at(s0),road.at(s1)]);
    for(let s=s0;s<=s1;s+=.5){if(due())yield;
      const p=road.at(s),side=p.nx>0?1:-1,off=side*(road.lane.half+.85),x=p.x+p.nx*off,y=p.y+p.ny*off,z=surface(x,y);
      const along=Math.atan2(p.ny,p.nx)+Math.PI/2,end=Math.min(s-s0,s1-s)<1.5?.6:1;
      // The W-beam: two ridges and a groove between them; it bends down at the ends.
      land.add(x,y,z+.58*end,.34,.045,.07,steel,along,.99,8);
      land.add(x,y,z+.45*end,.34,.05,.07,steel,along,.99,8);
      land.add(x-p.nx*side*.02,y-p.ny*side*.02,z+.515*end,.34,.035,.03,shade(steel,.7),along,.99,8);
      if(Math.round(s*2)%4===0){
        land.add(x+p.nx*side*.12,y+p.ny*side*.12,z+.33,.06,.06,.36,post,along,.99,8);
        if(Math.round(s*2)%16===0)land.add(x-p.nx*side*.05,y-p.ny*side*.05,z+.66,.04,.02,.04,reflector,along,.99,8);
      }
      if(Math.round(s*2)%2===0)obstacle(x,y,.28,z+.7,z);
    }
  }
  route.cliffRails=rails;
  // Dry-stone walls around the lay-bys.
  const stone=['8c8273','7a7266','9a907e','6f675c'].map(rgb);
  for(const lane of lanes){
    if(due())yield;
    if(lane===road)continue;
    // Flat field stones of every length, laid in uneven courses: no two alike and no
    // pattern of equal stones in rows. A dark core behind them closes the joints.
    const place=(s,off,h)=>{
      const p=lane.at(s),side=p.nx>0?1:-1,o=side*(lane.lane.half+.55+off);
      const x=p.x+p.nx*o,y=p.y+p.ny*o;
      return {x,y,z:surface(x,y)+h,along:Math.atan2(p.ny,p.nx)+Math.PI/2};
    };
    for(let s=1.5;s<=lane.length-1.5;s+=.42){if(due())yield;
      const c=place(s,0,.36);
      land.add(c.x,c.y,c.z,.26,.17,.30,shade(stone[3],.55),c.along,.99,8);
      if(Math.round(s/.42)%2===0)obstacle(c.x,c.y,.3,c.z+.36,c.z-.36);
    }
    let level=.06;
    for(let course=0;course<4;course++){if(due())yield;
      const high=rand(.12,.19);
      for(let s=1.5+rand(0,.3);s<=lane.length-1.5;){
        const len=rand(.22,.52),c=place(s+len/2,rand(-.03,.03),level+high*.5+rand(-.025,.025));
        land.add(c.x,c.y,c.z,len*.52,rand(.17,.22),high*rand(.42,.55),shade(stone[Math.floor(rand(0,4))],rand(.74,1.1)),
          c.along+rand(-.08,.08),.99,8,rand(-.12,.12),rand(-.12,.12));
        s+=len*rand(.92,1.02);
      }
      level+=high;
    }
    // Cap stones set on edge and flat.
    for(let s=1.5;s<=lane.length-1.5;){if(due())yield;
      const len=rand(.2,.36),c=place(s+len/2,0,level+.05);
      land.add(c.x,c.y,c.z,len*.55,rand(.22,.27),rand(.05,.08),shade(stone[Math.floor(rand(0,4))],rand(.9,1.12)),c.along+rand(-.12,.12),.99,8);
      s+=len;
    }
  }
}
const laybySpans=[[1008,1064],[1118,1168]];

// Where a car that went over the edge is put back: on the cliff road, heading
// along it. null where the car is not below the clifftop.
export function cliffRescue(x,y,z){
  if(y<512||y>1290)return null;
  const {face,edge,top,apron}=cliffAt(y);
  if(face<.3||shoreline(y)-x>edge-.5||z>Math.max(apron+5,top-8))return null;
  const ry=clamp(y,515,1170),rx=roadX(ry);
  return {x:rx,y:ry,angle:Math.atan2(roadX(ry+2)-roadX(ry-2),4)};
}
