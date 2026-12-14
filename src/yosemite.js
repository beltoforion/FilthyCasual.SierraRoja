import {clamp,random,rgb,shade} from './cloud.js';
import {smooth} from './regions.js';
import {grid,valleyAxis,floorLevel,divideDistance} from './granite-valley.js';
import {shoreAt,waterPlan} from './waters.js';
import {valleyTreeCover} from './yosemite-forest.js';
import {approachHeight,approachWeight} from './wawona-relief.js';
import {addApproachRocks} from './wawona-granite.js';
import {wawonaMain} from './yosemite-road.js';
import {due} from './engine/steps.js';

const gate=wawonaMain.at(wawonaMain.length-12);
export const valleyView={name:'Valle del Granito',type:'Glacial valley',x:gate.x,y:gate.y,
  angle:1.81,color:'#bac7d0'};
export const inValley=(x,y)=>divideDistance(x,y)<0;

// Adjacent outcrops share the same two joint directions. The ice has
// truncated the inner flanks, leaving steep walls below rounded crowns.
// [centre, radii, height above floodplain, distance to toe, face width]
const spurs=[
  [-1392,-892,105,107,55,96,60],[-1300,-832,84,133,100,111,55],
  [-1255,-908,79,119,122,64,28],[-1208,-906,52,96,79,79,36],
  [-1088,-918,88,114,142,54,30],[-1020,-841,127,100,84,120,62],
  [-914,-948,56,94,58,66,41],[-1418,-1140,99,97,51,74,49],
  [-1258,-1152,96,74,45,79,60],[-1147,-1140,64,85,96,67,44],
  [-963,-1144,79,77,59,80,54]
];
// Fans spread downhill from notches in the jointed walls. The same
// footprint controls the rise, the gravel colour and the loose blocks.
const fans=[[-1250,-965,-1,35,21],[-1187,-1083,1,39,24],[-1131,-1109,1,32,19],
  [-1100,-975,-1,35,17],[-1008,-1109,1,33,23],[-1290,-948,-1,32,15]];
function scree(x,y){
  let share=0;
  for(const [cx,cy,dir,len,width] of fans){
    const t=(y-cy)*dir/len;
    if(t<-.4||t>1)continue;
    const across=(x-cx-6*t)/(width*(.63+.55*t));
    share=Math.max(share,smooth((t+.4)/.45)*(1-smooth(t))*smooth(1-across*across));
  }
  return share;
}
// Blocky ribs in the same joint system as the high ridges. Each one
// merges with a parent spur uphill, and steps down towards the meadow.
const ribs=[
  [-1301,-936,33,64,75,.38],[-1251,-951,22,47,85,-.26],[-1228,-940,14,44,74,-.18],
  [-1204,-934,28,40,65,.4],[-1092,-957,41,38,56,.23],[-1046,-959,21,65,66,-.32],
  [-1012,-983,15,51,44,-.36],[-960,-948,24,46,48,.61],
  [-1216,-1116,50,45,36,-.65],[-1167,-1127,22,54,63,-.43],[-1124,-1141,22,47,64,-.08],
  [-1100,-1145,16,44,46,-.34],[-1005,-1135,28,36,49,.68],
  [-1275,-1175,43,59,25,-.58],[-1134,-1195,45,29,25,.38]
].map(([x,y,a,b,h,angle])=>({x,y,a,b,h,c:Math.cos(angle),s:Math.sin(angle)}));

function relief(x,y){
  const u=x+.265*y,v=y-.17*x;
  const joints=2.3*Math.sin(u*.205)+1.4*Math.sin(v*.34)+.75*Math.sin(.53*u+.21*v);
  const folds=6*Math.sin(.053*u)+4*Math.cos(.067*v);
  // At different scales fractures intersect along two oblique directions.
  // Distance to a fracture lowers the surface along narrow slots. A little
  // cross-strike drift makes neighbouring faces break at different heights.
  const fault=u+7*(valueNoise(x*.036,y*.029,7)-.5);
  const split=Math.abs(valueNoise(fault*.049,v*.009,3)-.47);
  const slot=smooth(1-split/.085);
  const seams=valueNoise(fault*.125,v*.035,5)-.5;
  const benches=valueNoise(u*.022,v*.031,1)-.5;
  const axis=valleyAxis(x),offset=y-axis,side=Math.abs(offset);
  let high=0,domeWeight=0;
  for(const [cx,cy,a,b,h,toe,width] of spurs){
    // A broad exfoliation dome across from the broken south wall.
    const dome=cx===-1088;
    const dx=(x-cx+.21*(y-cy)+(dome?.045:.37)*joints)/a,dy=(y-cy+(dome?.03:.13)*folds)/b;
    const r=dx*dx+dy*dy;
    if(r>2.65)continue;
    const d=dome?y+982+.13*(x-cx)-25*dx*dx+.15*joints:
      side-toe+folds*.64+joints*.45+7*dx*dx+.24*(x-cx)+15*benches-5*slot;
    const wall=smooth(d/width),apron=smooth((d+32)/44);
    const cap=dome?Math.max(0,1-r*.57)**1.35:(1-smooth((r-.4)/1.95))*Math.max(0,1-.23*r);
    const z=cap*(h*(.16*apron+.84*wall)+wall*(joints+folds*.52)*(dome?.12:1));
    if(z>high){high=z;domeWeight=dome?1:0}
  }
  for(const p of ribs){
    const dx=x-p.x,dy=y-p.y;
    if(Math.abs(dx)>95||Math.abs(dy)>95)continue;
    const a=Math.abs((p.c*dx-p.s*dy+1.4*seams)/p.a),b=Math.abs((p.s*dx+p.c*dy)/p.b);
    if(a>1.3||b>1.3)continue;
    const r=Math.max(a,b)+.27*Math.min(a,b);
    const rib=p.h*(1-smooth((r-.21)/1.07))*(1-.18*r);
    if(rib>high){high=rib;domeWeight=0}
  }
  const broken=smooth(high/32)*(1-.39*domeWeight);
  // Secondary crests and notches break up the rounded caps above
  // the existing meadow, leaving the low channel and road intact.
  const spur=1-2*Math.abs(valueNoise(fault*.017,v*.009,13)-.5);
  high=Math.max(0,high+broken*(29*benches+10*seams-14*slot
    +smooth((high-34)/60)*(36*spur*spur-13+13*(valueNoise(u*.065,v*.08,14)-.5))));
  // The headwaters cut saddles between spurs. Taper the walls on the
  // backslope so their outer profiles merge into the foothills below.
  const back=smooth((side-92-folds)/80);
  high*=1-(offset>0?.36:.59)*back;
  if(offset<0){
    // Between the two hanging valleys a low, wooded col crosses the divide.
    const col=Math.abs(x+1215-.42*(y+1158)+.53*folds);
    high*=1-.76*smooth((51-col)/40)*smooth((side-49)/48);
  }
  // Incised gullies on the southern backslope, above the older arroyo.
  const gullies=Math.min(Math.abs(x+1176+.54*(y+1190)+.4*folds),Math.abs(x+1099-.35*(y+1190)-.36*folds));
  const cut=12*smooth((21-gullies)/20)*smooth((-y-1140)/48);

  // The hanging valley joins obliquely from the south. The low saddle
  // broadens away from its rock lip and picks up the tributary ravine.
  const ravine=Math.abs(x+1044-.26*(y+1101)+.46*folds);
  high*=1-.74*smooth((51-ravine)/42)*smooth((-y-1060)/36);
  const till=smooth((side-26+folds)/82);
  return floorLevel(x)+.025*side+.35*Math.sin(x*.092+y*.04)+.24*Math.sin(y*.14)
    +till*(13+.5*folds+.27*joints+10*benches-cut)+high+6*scree(x,y);
}
const n=grid.width*grid.height,dem=new Float32Array(n),blend=new Float32Array(n);
for(let i=0;i<n;i++){
  const x=grid.x+(i%grid.width)*grid.step,y=grid.y+Math.floor(i/grid.width)*grid.step;
  const d=divideDistance(x,y);
  blend[i]=smooth((54-d)/92);
  if(blend[i])dem[i]=relief(x,y);
}

// The water model cuts the last metres of the bed. Above it the mountain
// must already have an open ravine. The cap rises outwards from each stream,
// with broken benches where it crosses an oblique set of joints.
for(const c of waterPlan.granite.slice(1)){
  const reach=64,cells=Math.ceil(reach/grid.step);
  for(let k=0;k<c.X.length;k+=3){
    const x=c.X[k],y=c.Y[k],level=c.value('L',k);
    const col=Math.round((x-grid.x)/grid.step),row=Math.round((y-grid.y)/grid.step);
    for(let j=row-cells;j<=row+cells;j++)for(let i=col-cells;i<=col+cells;i++){
      const n=j*grid.width+i;
      if(dem[n]<level+1)continue;
      const px=grid.x+i*grid.step,py=grid.y+j*grid.step;
      const r2=(px-x)**2+(py-y)**2;
      if(r2>=reach*reach)continue;
      const d=Math.sqrt(r2);
      const rib=valueNoise((px+.27*py)*.042,py*.057,6);
      const cap=level+1+d*(.22+.031*d+.42*rib)+6*smooth((d+10*rib-22)/4);
      dem[n]=Math.min(dem[n],cap);
    }
  }
}

function sample(data,x,y){
  const u=(x-grid.x)/grid.step,v=(y-grid.y)/grid.step;
  if(u<0||v<0||u>=grid.width-1||v>=grid.height-1)return 0;
  const i=Math.floor(u),j=Math.floor(v),t=u-i,s=v-j,k=i+j*grid.width;
  const a=data[k]+t*(data[k+1]-data[k]),b=data[k+grid.width]+t*(data[k+grid.width+1]-data[k+grid.width]);
  return a+(b-a)*s;
}
export function valleyCoverage(x,y){return sample(blend,x,y)}
export function westernTerrain(x,y,terrain){
  const w=approachWeight(x,y);
  return w>0?terrain+w*(approachHeight(x,y)-terrain):terrain;
}
// Lower ridges carry the divides beyond the fine grid. Their long axes
// run obliquely to the valley, fading into the existing hill country.
const hills=[
  [-1362,-1171,166,91,45,-.27],[-1079,-1177,135,80,54,.17],
  [-930,-1160,104,78,29,.45],[-1396,-1099,88,51,19,.49],
  [-1153,-854,149,106,38,-.47],[-959,-877,93,88,30,.24],
  [-1340,-802,132,143,25,.54],[-1010,-787,167,119,20,-.41],
  [-1204,-1191,117,53,24,-.24],[-990,-1206,86,44,17,.39],
  [-879,-993,82,39,13,-.45],[-1280,-1210,93,42,18,.4],
  [-1217,-758,177,76,39,.63],[-1090,-701,112,64,21,-.35],
  [-1491,-833,148,72,17,.47],[-990,-785,148,67,28,.32],
  [-829,-1020,98,53,17,-.41],[-907,-988,67,48,13,.29],
  [-1427,-716,168,74,22,.48],[-1176,-659,146,69,32,.57],
  [-976,-696,157,86,24,-.36],[-855,-852,147,71,29,.54],
  [-812,-934,113,49,21,-.37],[-861,-1160,104,64,16,-.54],
  [-1431,-1148,142,58,14,.32],[-1152,-1201,84,38,12,-.56],
  [-917,-958,119,68,22,-.57],[-1481,-923,123,83,18,.61]
].map(([x,y,a,b,h,angle])=>({x,y,a,b,h,c:Math.cos(angle),s:Math.sin(angle)}));
function foothills(x,y){
  let z=0;
  for(const p of hills){
    const dx=x-p.x,dy=y-p.y;
    if(Math.abs(dx)>200||Math.abs(dy)>150)continue;
    const u=(p.c*dx+p.s*dy)/p.a,v=(p.c*dy-p.s*dx)/p.b;
    const d=u*u+v*v;
    if(d<1)z+=p.h*(1-d)**2;
  }
  return z;
}
export function valleyTerrain(x,y,original){
  if(x<-1670||x>-660||y<-1340||y>-490)return original;
  const w=valleyCoverage(x,y);
  return (w>0?original+w*(sample(dem,x,y)-original):original)+foothills(x,y);
}

// Smooth value noise in three dimensions. Neighbouring terrain splats share
// their tone, so the dense survey reads as one surface instead of scales.
function lattice(i,j,k){
  let h=Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(k,1103515245);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function valueNoise(x,y,z){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
  const f=x-i,g=y-j,e=z-k,u=f*f*(3-2*f),v=g*g*(3-2*g),w=e*e*(3-2*e);
  const mix=(a,b,t)=>a+(b-a)*t,layer=c=>mix(mix(lattice(i,j,c),lattice(i+1,j,c),u),
    mix(lattice(i,j+1,c),lattice(i+1,j+1,c),u),v);
  return mix(layer(k),layer(k+1),w);
}
export const graniteTone=(x,y,z)=>.62*valueNoise(x*.21,y*.21,z*.21)+.38*valueNoise(x*.67+17.3,y*.67,z*.67);

const pale=rgb('dfd5bf'),blue=rgb('858991'),lichen=rgb('9f986b'),floor=rgb('929c58'),gravel=rgb('c5b999'),
  woods=rgb('515f3b');

export function* addGraniteValley(land,base,route,detail,groundColor){
  const rnd=random(583022),pitch=grid.step;
  const hs=new Float32Array(n);
  for(let j=0;j<grid.height;j++){if(due())yield;for(let i=0;i<grid.width;i++){
    if(due())yield;
    const k=j*grid.width+i;hs[k]=base(grid.x+i*pitch,grid.y+j*pitch);
  }}
  land.valleyHeights=hs;
  // Gradients at the grid points from central differences. Interpolated across
  // each cell they turn the splats smoothly; the per-cell planes alone left a
  // facet with its own light on every cell, which read as scales on the cliffs.
  const W=grid.width,GX=new Float32Array(n),GY=new Float32Array(n);
  for(let j=0;j<grid.height;j++){if(due())yield;for(let i=0;i<W;i++){
    if(due())yield;
    const k=j*W+i,l=Math.max(0,i-1),r=Math.min(W-1,i+1),d=Math.max(0,j-1),t=Math.min(grid.height-1,j+1);
    GX[k]=(hs[j*W+r]-hs[j*W+l])/((r-l)*pitch);GY[k]=(hs[t*W+i]-hs[d*W+i])/((t-d)*pitch);
  }}
  const corner=(A,k,u,v)=>(1-v)*(A[k]+(A[k+1]-A[k])*u)+v*(A[k+W]+(A[k+W+1]-A[k+W])*u);
  for(let j=1;j<grid.height-1;j++){if(due())yield;for(let i=1;i<grid.width-1;i++){
    if(due())yield;
    const k=j*grid.width+i,w=blend[k];
    if(w<.002)continue;
    const x=grid.x+i*pitch,y=grid.y+j*pitch;
    const za=hs[k],zb=hs[k+1],zc=hs[k+grid.width],zd=hs[k+grid.width+1];
    const near=route.nearest(x,y);
    const bank=shoreAt(x,y);
    const bar=bank?bank.gravel*smooth((7+bank.shore)/6)*smooth((2-bank.above)/1.8):0;
    const debris=scree(x,y),outer=w<1?groundColor(x,y):null;
    const closeRoad=near.d<7.5;
    // Subdivide both ways at a sharp lip so wide rims do not project
    // through the face below it in an oblique view up a tributary.
    const curvature=4*za-hs[k-W]-hs[k+W]-hs[k-1]-hs[k+1];
    const lip=Math.abs(curvature)>1.65;
    const spacing=lip?1.24:1.65,target=closeRoad?3:lip?2:1;
    // Split only across directions where the surveyed surface actually drops.
    // Neighbouring Gaussian tips then end at the crest, including grazing views.
    const nx=Math.min(20,Math.max(target,Math.ceil(Math.max(Math.abs(za-zb),Math.abs(zc-zd))/spacing)));
    const ny=Math.min(20,Math.max(target,Math.ceil(Math.max(Math.abs(za-zc),Math.abs(zb-zd))/spacing)));
    const dx=pitch/nx,dy=pitch/ny,canopy=valleyTreeCover(x,y);
    for(let b=0;b<ny;b++)for(let a=0;a<nx;a++){
      const u=(a+.5+.18*Math.sin(1.71*k+2.7*a+4.1*b))/nx;
      const v=(b+.5+.18*Math.sin(2.53*k+4.2*a+2.3*b))/ny,px=x+u*pitch,py=y+v*pitch;
      const lo=za+(zb-za)*u,hi=zc+(zd-zc)*u,z=base(px,py);
      const fx=((1-v)*(zb-za)+v*(zd-zc))/pitch,fy=(hi-lo)/pitch;
      const gx=.35*fx+.65*corner(GX,k,u,v),gy=.35*fy+.65*corner(GY,k,u,v);
      const slope=Math.hypot(gx,gy),rock=Math.max(smooth((slope-.33)/.86),smooth((z-76)/32));
      const tone=graniteTone(px,py,z);
      const strike=px+.265*py+.035*z,cross=py-.17*px;
      const seam=valueNoise(strike*.084,cross*.071,z*.009);
      const plates=.24+.39*valueNoise(px*.043,py*.053,z*.072)+.18*seam+.39*(tone-.5);
      const varnish=smooth((seam-.52)/.36)*smooth((z-23)/26);
      const crack=smooth(1-Math.abs(valueNoise(strike*.196,cross*.12,z*.023)-.45)/.065);
      const quartz=smooth(1-Math.abs(valueNoise(strike*.055,cross*.064,z*.18)-.35)/.057);
      // Curvature darkens hollows and picks out fresh pale lips on broken faces.
      const bend=curvature/Math.hypot(1,slope);
      const weathering=clamp(bend*.24,-.31,.13);
      const grain=(.98+.16*(valueNoise(px*1.7,py*1.7,z*1.7)-.5)+rnd(-.012,.012))*(1+rock*(weathering+.13*quartz-.21*varnish-.26*crack));

      const col=pale.map((p,c)=>{
        const mineral=blue[c]+(p-blue[c])*plates+.13*(lichen[c]-p)*Math.sin(.19*px+py*.12);
        const turf=floor[c]+(woods[c]-floor[c])*canopy;
        const soil=turf+(gravel[c]-turf)*clamp((bar+debris)*(.62+.84*tone),0,1);
        const local=soil+(mineral-soil)*rock;
        return outer?outer[c]+(local-outer[c])*smooth(w/.84):local;
      });
      // SVD of the two tangent vectors (dx,0,gx*dx) and (0,dy,gy*dy).
      // Isotropic expansion in the steepest direction would enlarge the smaller footprint.
      const aa=dx*dx*(1+gx*gx),bb=dx*dy*gx*gy,cc=dy*dy*(1+gy*gy);
      const theta=.5*Math.atan2(2*bb,aa-cc),long2=.5*(aa+cc+Math.hypot(aa-cc,2*bb));
      const short2=dx*dx*dy*dy*(1+slope*slope)/long2;
      const lx=dx*Math.cos(theta),ly=dy*Math.sin(theta);
      const angle=slope>.0001?Math.atan2(gy,gx)+Math.atan2(ly*gx-lx*gy,(lx*gx+ly*gy)*Math.hypot(1,slope)):theta;
      const verge=closeRoad?smooth((route.nearest(px,py).d-3.68)/.80):1;
      // The dense interior remains optically solid along the data feather:
      // its actual height is already smoothly joined to the neighbouring terrain.
      const density=.997*smooth(w/.24);
      const pigment=shade(col,grain);
      land.add(px,py,z-.11-(1-verge)*.14,.96*Math.sqrt(long2),.96*Math.sqrt(short2),.075,pigment,
        angle,density,2,gx,gy,49);
    }
  }}
  // Small patches of standing white water where the steep tributaries
  // tumble over ledges. Material 42 is the foam at the base of a fall.
  const spray=random(8847),white=rgb('d9e8ea');
  for(const c of waterPlan.granite.slice(1)){
    for(let i=1;i<c.X.length-1;i++){
      const fall=(c.value('L',i-1)-c.value('L',i+1))/(c.S[i+1]-c.S[i-1]);
      if(fall<.16||spray(0,1)>.55)continue;
      const side=spray(-.58,.58)*c.value('w',i);
      for(let j=0;j<9;j++){
        const d=side+spray(-.65,.65),t=spray(-.75,.75);
        const x=c.X[i]+d*c.TY[i]+t*c.TX[i],y=c.Y[i]-d*c.TX[i]+t*c.TY[i];
        const bank=shoreAt(x,y);
        if(!bank||bank.shore<.28||bank.foam<.15||bank.level<base(x,y)+.05)continue;
        land.add(x,y,bank.level+.06,spray(.17,.44),spray(.09,.24),.09,white,
          Math.atan2(c.TY[i],c.TX[i]),spray(.46,.93),8,0,0,42);
      }
    }
  }
  if(!detail)return;
  addApproachRocks(land,route,detail);
  for(const [cx,cy,dir,len,width] of fans){
    for(let i=0;i<190;i++){
      if(due())yield;
      const t=rnd(0,1),x=cx+6*t+rnd(-width,width)*(.6+.58*t),y=cy+dir*len*t;
      if(scree(x,y)<.045||route.nearest(x,y).d<9||(shoreAt(x,y)?.shore??-5)>-2)continue;
      const r=.14+(1.7-t)*rnd(0,1)**3;
      if(Math.hypot(base(x+1,y)-base(x-1,y),base(x,y+1)-base(x,y-1))>1.8)continue;
      detail.clast(x,y,base(x,y)-r*.21,r,r*rnd(.54,.91),r*rnd(.68,1.27),rnd(-.61,.39),shade(pale,rnd(.58,.93)),48);
    }
  }
}
