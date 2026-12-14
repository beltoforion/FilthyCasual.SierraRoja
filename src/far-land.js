// The land beyond the near land. The near lattice (world.js, makeGround) and everything that
// stands on it end at about 550 m; three coarse lattices of ground splats continue it out to
// the horizon, at every height of the eye: closed, world-locked, and rebuilt strip by strip as
// the eye moves on, as the near one is. Their number never changes. What lies far off ends in
// the haze of the one atmosphere (lighting.js), never at an edge of what is drawn.
// makeAirView judges how far the eye is above the ground: detail is chosen by the true
// distance from the eye instead of the distance on the map.
import {elevation,groundTint,woods} from './world.js';
import {shoreline} from './regions.js';
import {cliffShore} from './cliffs.js';
import {duneField} from './dunes.js';
import {highlandForest} from './wilds.js';
import {biomes} from './biomes.js';
import {packSplat,recordFloats} from './engine/splat-format.js';
import {M} from './materials.js';

// side: samples along an edge (even); step: their spacing in metres; snap: the lattice moves
// on in these steps; fade: distances from the eye at which it fades in and out again;
// crowns: tree crowns or patches of scrub that each sample may carry (the trees of open
// country end at 640 m); pace: the most one frame does of a lattice that moves on: rows of
// shared samples copied, new samples made, samples put in drawing order, rows of the store written.
// The middle lattice (24 m, out to 1.9 km: relief, woods, lakes and rivers) is opaque before
// the near land ends at 550 m; the outer one (192 m, to 9 km) before the middle one ends, the
// farthest (768 m, to 24 km) before the outer one fades. From 2000 m up the land 24 km away
// keeps less than a tenth of its colour in the haze; below 1000 m none to speak of.
export const farLattices=[
  {side:160,step:24,snap:96,fade:[400,500,1e6,1e6+1],crowns:2,pace:[40,96,6400,24]},
  {side:96,step:192,snap:384,fade:[1450,1800,7400,8900],crowns:0,pace:[96,16,4608,18]},
  {side:64,step:768,snap:1536,fade:[6600,7300,1e6,1e6+1],crowns:0,pace:[64,8,4096,8]}];
// How far volume content (buildings, rocks, trees) is drawn from the air: the frame's depth
// ends at 2400 m (engine/splat-shader.js).
export const farReach=[1750,2250];
// Height of the eye above the ground over which the tufts of the coarse ground levels change from
// the look of the ground to the look from above (render.js, farView.x): detail only.
export const farRise=[18,55];
// Height above the ground that the choice of detail ignores, so that no camera of a car changes it.
const lodFree=12;

// Share of the ground that tree crowns cover in open country, and their colour from above.
const canopy={desert:[.01,[.30,.36,.22]],badlands:[.02,[.30,.34,.24]],savanna:[.06,[.36,.42,.20]],lavender:[.24,[.23,.27,.17]],
  pines:[.20,[.17,.27,.14]],blossom:[.12,[.80,.62,.66]],autumn:[.20,[.74,.50,.18]],snow:[.10,[.16,.24,.18]]};
const cover=biomes.map(b=>canopy[b.key]??[0,[0,0,0]]);
// The trees of open country as single crowns (the recipes of wilds.js, seen from afar):
// trees per hectare, radius and height of a crown in metres, and its colours.
const stands={desert:[4,1.3,3,[[.30,.36,.22]]],badlands:[5,1.6,3.4,[[.25,.30,.20]]],savanna:[6,3.8,5.5,[[.36,.42,.20],[.42,.44,.22]]],
  lavender:[12,2.6,7.5,[[.13,.17,.10],[.16,.21,.12],[.11,.17,.10],[.20,.24,.14]]],pines:[30,3.4,11,[[.13,.22,.11],[.17,.26,.12],[.20,.27,.13]]],
  blossom:[14,3.2,5.5,[[.86,.66,.72],[.90,.76,.80],[.24,.34,.16]]],autumn:[21,3,10,[[.80,.55,.15],[.78,.36,.12],[.70,.46,.14]]],
  snow:[11,2.3,11,[[.10,.17,.12],[.13,.20,.14],[.20,.25,.22]]]};
const stand=biomes.map(b=>stands[b.key]??[0,1,1,[[0,0,0]]]);
function hash(ix,iy,n){
  let h=Math.imul(ix,374761393)^Math.imul(iy,668265263)^Math.imul(n+1,1274126177);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}

// One sample of the far ground as an authored splat (15 floats) at `at` of `data`, followed
// by `crowns` splats for the trees that stand on it (empty ones have no size).
function sample(data,at,x,y,step,route,crowns){
  // The samples stand a little off their lattice points, each by its own amount: the land's
  // patches of colour are about as wide as the lattice, and would show it as a grid.
  const ix=Math.round(x/step*2),iy=Math.round(y/step*2);
  x+=(hash(ix,iy,90)-.5)*.6*step;y+=(hash(ix,iy,91)-.5)*.6*step;
  const shore=cliffShore(x,y,shoreline(y)-x),sea=shore<0;
  const height=(px,py)=>elevation(px,py)+(route.talus?.rise(px,py)??0);
  let c,z=0,land=0,gx=0,gy=0,weights=null,trees=0,scrub=0,forest=0;
  const water=sea?null:route.inlandWater?.(x,y);
  if(sea||water){
    z=land=height(x,y)-.03*step;
    c=[.39,.33,.23];
  }else{
    // The disc lies in the slope of the land over its own breadth (its sigma either side): on a
    // volcano's flank it follows the flank and does not stick out over its outline as a shelf, and
    // at a cliff it takes the mean slope over the breadth of the disc, not the wall's.
    const h=.8*step;
    z=land=height(x,y);gx=(height(x+h,y)-height(x-h,y))/(2*h);gy=(height(x,y+h)-height(x,y-h))/(2*h);
    // A lattice this coarse cuts corners: keep it below the land it stands for.
    z-=.03*step+.12*step*Math.min(1,Math.hypot(gx,gy));
    // The colour is taken a little beside the sample: borders between the land's colours (the snow
    // line, the edge of a wood's floor) then run ragged, in patches, and not as a drawn line.
    c=groundTint(x+(hash(ix,iy,92)-.5)*1.5*step,y+(hash(ix,iy,93)-.5)*1.5*step,route);
    // The ground's light and dark waves (world.js, groundTint) are finer than this lattice.
    const waves=.94/(.94+.045*Math.sin(x*.053+y*.019)+.032*Math.cos(y*.069-x*.036));
    // Trees are not drawn this far out: their crowns and shade tint the ground.
    let share=.45*woods(x,y),tone=[.17,.26,.14];
    const wild=route.wilds?.wildness(x,y)??0;
    if(wild>0&&shore>118){
      weights=route.wilds.biome(x,y).weights;trees=wild;forest=highlandForest(x,y)*wild;
      // Scrub between the trees, where no dune moves: it gives the far land its speckle.
      scrub=duneField(x,y)>.01?0:wild;
      // Where single crowns stand on the sample, only their shade is left to the ground.
      const part=wild*(crowns?.35:1);
      let sum=0,r=0,g=0,b=0;
      for(let i=0;i<cover.length;i++){const w=weights[i]*cover[i][0];sum+=w;r+=w*cover[i][1][0];g+=w*cover[i][1][1];b+=w*cover[i][1][2]}
      if(sum>0){
        const all=share+part*sum;
        tone=[(tone[0]*share+r*part)/all,(tone[1]*share+g*part)/all,(tone[2]*share+b*part)/all];share=all;
      }
    }
    share=Math.min(.6,share);
    c=c.map((v,k)=>(v+(tone[k]-v)*share)*(1-.35*share)*waves);
    // Beyond individual crowns the canopy and its shade merge.
    if(forest){
      const cover=forest*(crowns?.52:.9);
      c=c.map((v,k)=>v+([.105,.18,.145][k]-v)*cover);
    }
  }
  const sigma=.80*step;
  data.set([x,y,z,sigma,sigma,.02*step,c[0],c[1],c[2],0,.99,2,gx,gy,duneField(x,y)>.01?M.duneSand:M.ground],at);
  // The crowns: each slot holds a tree by the chance its biome gives it, at a place, of a
  // size and in a colour that hang on the sample's place alone.
  const each=step*step/10000/crowns;
  for(let n=0;n<crowns;n++){
    const to=at+15*(n+1);
    data.fill(0,to,to+15);
    if(!trees)continue;
    // Each distant crown represents a small clump within the fixed
    // drawing budget. Keep breaks in the canopy at the same locations.
    if(hash(ix,iy,7*n+135)<forest){
      const dx=(hash(ix,iy,7*n+1)-.5)*step,dy=(hash(ix,iy,7*n+2)-.5)*step;
      const size=.75+.52*hash(ix,iy,7*n+3),light=.72+.56*hash(ix,iy,7*n+5);
      data.set([x+dx,y+dy,land+gx*dx+gy*dy+10*size,4.7*size,4.7*size,6.6*size,
        .11*light,.19*light,.16*light,0,.98,2,0,0,M.foliageMass],to);
      continue;
    }
    let pick=hash(ix,iy,7*n)/trees,kind=-1;
    for(let i=0;i<stand.length&&kind<0;i++){pick-=weights[i]*stand[i][0]*each;if(pick<0)kind=i}
    if(kind<0){
      // No tree here: a patch of scrub, low and wide, a darker and greener shade of its ground.
      if(hash(ix,iy,7*n+6)>.7*scrub)continue;
      const dx=(hash(ix,iy,7*n+1)-.5)*1.6*step,dy=(hash(ix,iy,7*n+2)-.5)*1.6*step,wide=(1.1+1.9*hash(ix,iy,7*n+3))*(step/24)**.5;
      const dark=.52+.2*hash(ix,iy,7*n+5),green=.45;
      data.set([x+dx,y+dy,land+gx*dx+gy*dy+.35,wide*(1+.5*hash(ix,iy,7*n+4)),wide,.3,
        (c[0]*(1-green)+.26*green)*dark,(c[1]*(1-green)+.30*green)*dark,(c[2]*(1-green)+.17*green)*dark,6.283*hash(ix,iy,7*n+8),.9,2,0,0,M.foliageMass],to);
      continue;
    }
    const [,radius,tall,colours]=stand[kind],dx=(hash(ix,iy,7*n+1)-.5)*step,dy=(hash(ix,iy,7*n+2)-.5)*step;
    const size=.7+.6*hash(ix,iy,7*n+3),colour=colours[Math.floor(hash(ix,iy,7*n+4)*colours.length)],light=.85+.3*hash(ix,iy,7*n+5);
    const wide=.62*radius*size,high=.30*tall*size;
    data.set([x+dx,y+dy,land+gx*dx+gy*dy+.55*tall*size,wide,wide,high,colour[0]*light,colour[1]*light,colour[2]*light,0,.96,2,0,0,M.foliageMass],to);
  }
}

// Lattice cells in drawing order: square rings from the outside in, so that along a sight
// line the nearer splat is painted over the farther one (a backdrop has no depth test).
function ringOrder(side){
  const half=side/2,cells=[];
  for(let j=-half;j<half;j++)for(let i=-half;i<half;i++)cells.push([(j+half)*side+i+half,Math.max(Math.abs(i+.5),Math.abs(j+.5))]);
  cells.sort((a,b)=>b[1]-a[1]);
  return Int32Array.from(cells,c=>c[0]);
}

// The far lattices of a route. levels[k]: {side,step,fade,count,rows,shown} with count splats
// in `rows` whole rows of the store (512 splats each); the store keeps two such areas per
// lattice, and `shown` (0 or 1) is the one to draw.
// advance(k,x,y,upload) follows the eye. A lattice that has to move on is prepared in small
// parts, frame by frame, and written to the area that is not shown through
// upload(level,area,row,rows,data); when all of it is there, `shown` changes over. A sample
// depends only on its place: the lattice keeps the samples it shares with the one before.
// While the far view is in sight (urgent), the first lattice and one after a jump of the eye
// are made at once; out of sight they take their frames too, a little faster.
export function makeFarLand(route){
  const levels=farLattices.map(l=>{
    const per=1+l.crowns,count=l.side*l.side*per,rows=Math.ceil(count/512);
    return {...l,per,count,rows,order:ringOrder(l.side),data:new Float32Array(recordFloats*count),next:new Float32Array(recordFloats*count),
      records:new Float32Array(recordFloats*512*rows),authored:new Float32Array(15*per),cx:null,cy:null,shown:0,
      job:{active:false,jump:false,all:false,cx:0,cy:0,di:NaN,dj:NaN,phase:0,cursor:0}};
  });
  const rowFloats=recordFloats*512;
  function advance(k,x,y,upload,urgent){
    const l=levels[k],{side,step,snap,job,per}=l,half=side/2,width=recordFloats*per,cells=side*side;
    if(!job.active){
      const cx=Math.round(x/snap)*snap,cy=Math.round(y/snap)*snap;
      if(cx===l.cx&&cy===l.cy)return;
      const fresh=l.cx===null||Math.max(Math.abs(cx-l.cx),Math.abs(cy-l.cy))>=3*snap;
      Object.assign(job,{active:true,jump:fresh,all:false,cx,cy,di:fresh?NaN:(cx-l.cx)/step,dj:fresh?NaN:(cy-l.cy)/step,phase:0,cursor:0});
    }
    if(job.jump&&urgent)job.all=true;
    const {di,dj}=job,shared=Number.isInteger(di)&&Number.isInteger(dj);
    // The cells of row j that the lattice before holds too: i0 <= i < i1.
    const i0=shared?Math.max(-half,-half-di):0,i1=shared?Math.min(half,half-di):0;
    const kept=j=>shared&&j+dj>=-half&&j+dj<half;
    do{
      if(job.phase===0){
        // The shared samples, row by row.
        const end=job.all?side:Math.min(side,job.cursor+l.pace[0]);
        for(;job.cursor<end;job.cursor++){
          const j=job.cursor-half;
          if(!kept(j)||i1<=i0)continue;
          const from=width*((j+dj+half)*side+i0+di+half);
          l.next.set(l.data.subarray(from,from+width*(i1-i0)),width*((j+half)*side+i0+half));
        }
        if(job.cursor>=side){job.phase=1;job.cursor=0}
      }else if(job.phase===1){
        // The new samples.
        let left=job.all?Infinity:l.pace[1]*(job.jump?4:1);
        for(;job.cursor<cells&&left>0;job.cursor++){
          const i=job.cursor%side-half,j=Math.floor(job.cursor/side)-half;
          if(kept(j)&&i>=i0&&i<i1)continue;
          sample(l.authored,0,job.cx+(i+.5)*step,job.cy+(j+.5)*step,step,route,l.crowns);
          for(let m=0;m<per;m++)packSplat(l.next,per*job.cursor+m,l.authored,m,0);
          left--;
        }
        if(job.cursor>=cells){job.phase=2;job.cursor=0}
      }else if(job.phase===2){
        // Into drawing order. A sample's crowns follow it, so that a nearer sample is painted
        // over the crowns behind it.
        const end=job.all?cells:Math.min(cells,job.cursor+l.pace[2]),{next,records,order}=l;
        for(;job.cursor<end;job.cursor++){
          const from=width*order[job.cursor],to=width*job.cursor;
          for(let f=0;f<width;f++)records[to+f]=next[from+f];
        }
        if(job.cursor>=cells){job.phase=3;job.cursor=0}
      }else{
        const n=job.all?l.rows:Math.min(l.rows-job.cursor,l.pace[3]);
        upload(l,1-l.shown,job.cursor,n,l.records.subarray(rowFloats*job.cursor,rowFloats*(job.cursor+n)));
        job.cursor+=n;
        if(job.cursor>=l.rows){
          const old=l.data;l.data=l.next;l.next=old;
          l.shown=1-l.shown;l.cx=job.cx;l.cy=job.cy;job.active=false;
        }
      }
    }while(job.all&&job.active);
  }
  return {levels,advance};
}

const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
// How high the eye is above the ground, eased over about a second so that a cliff or a roof
// under the eye does not make the far view jump; a jump of the eye itself is taken at once.
//   above  eased height above the ground (m)
//   gate   0 on the ground .. 1 in the air: how the tufts of the coarse ground levels lie
//   lift   metres to add (as a third side) to distances on the map when choosing detail
export function makeAirView(){
  const air={above:0,gate:0,lift:0,update};
  let last=null,lastEye=[0,0,0];
  function update(eye,ground,now){
    const target=Math.max(0,eye[2]-ground),dt=last===null?Infinity:(now-last)/1000;
    const moved=Math.hypot(eye[0]-lastEye[0],eye[1]-lastEye[1],eye[2]-lastEye[2]);
    if(!(dt<1)||moved>40+150*dt)air.above=target;
    else air.above+=(target-air.above)*(1-Math.exp(-dt/.8));
    last=now;lastEye[0]=eye[0];lastEye[1]=eye[1];lastEye[2]=eye[2];
    air.gate=smooth(farRise[0],farRise[1],air.above);
    air.lift=Math.max(0,air.above-lodFree);
    return air;
  }
  return air;
}
