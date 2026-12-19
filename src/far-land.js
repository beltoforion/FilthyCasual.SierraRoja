// Static scenery and the distant canopy. The terrain mesh supplies the
// mountains, hills and river beds all the way to the horizon.
import {rangeHeight} from './granite-range.js';
import {shoreline} from './regions.js';
import {cliffShore} from './cliffs.js';
import {alpineCover,highlandForest} from './wilds.js';
import {biomes,stands} from './biomes.js';
import {packSplat,recordFloats} from './engine/splat-format.js';
import {M} from './materials.js';
import {sphereVisible} from './engine/visibility.js';
import {landmarkLayer,landmarkReach} from './suspension-bridge.js';

const side=160,step=24,snap=96,per=2;
// How far volume content (buildings, rocks, trees) is drawn from the air: the frame's depth
// ends at 2400 m (engine/splat-shader.js).
export const farReach=[1750,2250];
// Height of the eye above the ground over which the tufts of the coarse ground levels change from
// the look of the ground to the look from above (render.js, farView.x): detail only.
export const farRise=[18,55];
// Height above the ground that the choice of detail ignores, so that no camera of a car changes it.
const lodFree=12;

// A box is an exact piece of a building. Draw the shell once all the way
// to the same horizon as the facade modules. Only soft scenery may trade
// eight overlapping splats for one enlarged sample.
export function collectLandBatches(groups,{cam,hf,vf,lift,lod,beaconLit,night,farFade},ground,volume){
  const buildingFade=farFade?[-1,0,farFade[2],farFade[3]]:null;
  for(const g of groups){
    const {layer,first,count,x,y,z,r}=g;
    if(layer===10&&!beaconLit)continue;
    // Layer 12 carries near details, layer 15 the interiors.
    const dx=x-cam.eye[0],dy=y-cam.eye[1],flat=Math.sqrt(dx*dx+dy*dy);
    const detail=layer===12||layer===15;
    if(detail&&Math.sqrt(flat*flat+lift*lift)>=r+(layer===15?60:150)/lod)continue;
    const reach=layer===landmarkLayer?landmarkReach:550;
    // Landmarks keep a single model over their full range.
    const distant=farFade&&layer>=8&&!detail&&layer!==landmarkLayer;
    if(!sphereVisible(cam,hf,vf,x,y,z,r,distant?Math.max(reach,farFade[3]):reach))continue;
    if(distant&&g.boxes){
      volume.push({first,count,kind:0,length:1,firstTree:0,fade:buildingFade,air:1});
      continue;
    }
    if(flat<reach+r)
      (layer<8?ground[layer]:volume).push({first,count,kind:0,length:1,firstTree:0});
    if(!distant||flat+r<farFade[0]||flat-r>farFade[3]||(layer===10&&!night))continue;
    const stride=layer===10?1:8;
    volume.push({first,count:Math.ceil(count/stride),kind:0,length:1,firstTree:0,fade:farFade,air:stride});
  }
  return buildingFade;
}

const stand=biomes.map(b=>stands[b.key]??[0,1,1,[[0,0,0]]]);
function hash(ix,iy,n){
  let h=Math.imul(ix,374761393)^Math.imul(iy,668265263)^Math.imul(n+1,1274126177);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}

// Each cell has two fixed slots. Sample the height at the actual crown
// position so steep slopes do not lift the tree off the ground.
function sample(data,x,y,route){
  data.fill(0);
  const ix=Math.round(x/step*2),iy=Math.round(y/step*2);
  x+=(hash(ix,iy,90)-.5)*.6*step;y+=(hash(ix,iy,91)-.5)*.6*step;
  const trees=route.wilds?.wildness(x,y)??0;
  if(!trees||cliffShore(x,y,shoreline(y)-x)<=118||route.inlandWater?.(x,y))return;
  const weights=route.wilds.biome(x,y).weights,forest=highlandForest(x,y)*trees;
  const each=step*step/10000/per;
  for(let n=0;n<per;n++){
    const to=15*n;
    const tx=x+(hash(ix,iy,7*n+1)-.5)*step,ty=y+(hash(ix,iy,7*n+2)-.5)*step;
    // Use the same tree line as the detailed forest, at the actual root.
    if(hash(ix,iy,7*n+6)<alpineCover(tx,ty))continue;
    // Each distant crown represents a small clump within the fixed
    // drawing budget. Keep breaks in the canopy at the same locations.
    if(hash(ix,iy,7*n+135)<forest){
      const size=.75+.52*hash(ix,iy,7*n+3),light=.72+.56*hash(ix,iy,7*n+5);
      data.set([tx,ty,route.ground(tx,ty)+8.5*size,5.3*size,5.3*size,7.1*size,
        .11*light,.19*light,.16*light,0,.98,2,0,0,M.foliageMass],to);
      continue;
    }
    if(rangeHeight(tx,ty)>55)continue;
    let pick=hash(ix,iy,7*n)/trees,kind=-1;
    for(let i=0;i<stand.length&&kind<0;i++){pick-=weights[i]*stand[i][0]*each;if(pick<0)kind=i}
    if(kind<0)continue;
    const [,radius,tall,colours]=stand[kind];
    const size=.7+.6*hash(ix,iy,7*n+3),colour=colours[Math.floor(hash(ix,iy,7*n+4)*colours.length)],light=.85+.3*hash(ix,iy,7*n+5);
    const wide=.62*radius*size,high=.30*tall*size;
    data.set([tx,ty,route.ground(tx,ty)+.48*tall*size,wide,wide,high,colour[0]*light,colour[1]*light,colour[2]*light,0,.96,2,0,0,M.foliageMass],to);
  }
}

// Lattice cells in drawing order: square rings from the outside in, so that along a sight
// line the nearer crown is painted over the farther one.
function ringOrder(side){
  const half=side/2,cells=[];
  for(let j=-half;j<half;j++)for(let i=-half;i<half;i++)cells.push([(j+half)*side+i+half,Math.max(Math.abs(i+.5),Math.abs(j+.5))]);
  cells.sort((a,b)=>b[1]-a[1]);
  return Int32Array.from(cells,c=>c[0]);
}

// Reuse overlapping cells on the world grid, and upload the new canopy
// into the inactive buffer over several frames. A teleport fills it at once.
export function makeFarCanopy(route){
  const cells=side*side,count=cells*per,rows=Math.ceil(count/512);
  const order=ringOrder(side),half=side/2,width=recordFloats*per,rowFloats=recordFloats*512;
  const records=new Float32Array(rowFloats*rows),authored=new Float32Array(15*per);
  let data=new Float32Array(recordFloats*count),next=new Float32Array(recordFloats*count);
  let lastX=null,lastY=null,job=null;
  const canopy={count,rows,shown:0,fade:[482,545,1550,1800],advance};
  function advance(x,y,upload){
    const cx=Math.round(x/snap)*snap,cy=Math.round(y/snap)*snap;
    const jump=lastX===null||Math.max(Math.abs(cx-lastX),Math.abs(cy-lastY))>=3*snap;
    if(!job||jump){
      if(cx===lastX&&cy===lastY)return;
      job={cx,cy,di:jump?side:(cx-lastX)/step,dj:jump?side:(cy-lastY)/step,cursor:0,row:0};
    }
    const {di,dj}=job;
    // Fill in row order. A move of one snap exposes four new strips.
    let budget=jump?Infinity:96;
    while(job.cursor<cells){
      const i=job.cursor%side,j=Math.floor(job.cursor/side);
      const oldX=i+di,oldY=j+dj;
      if(oldX>=0&&oldX<side&&oldY>=0&&oldY<side){
        const n=Math.min(side-i,side-oldX),from=width*(oldY*side+oldX);
        next.set(data.subarray(from,from+n*width),width*job.cursor);
        job.cursor+=n;
      }else{
        if(budget--<=0)return;
        sample(authored,job.cx+(i-half+.5)*step,job.cy+(j-half+.5)*step,route);
        for(let m=0;m<per;m++)packSplat(next,per*job.cursor+m,authored,m,0);
        job.cursor++;
      }
    }
    // Sort only the rows being uploaded, from the outside in.
    const n=jump?rows:Math.min(24,rows-job.row);
    const first=job.row*rowFloats,end=Math.min((job.row+n)*rowFloats,next.length);
    for(let to=first;to<end;to+=width){
      const from=width*order[to/width];
      for(let f=0;f<width;f++)records[to+f]=next[from+f];
    }
    upload(1-canopy.shown,job.row,n,records.subarray(first,first+n*rowFloats));
    job.row+=n;
    if(job.row===rows){
      const old=data;data=next;next=old;
      canopy.shown=1-canopy.shown;lastX=job.cx;lastY=job.cy;job=null;
    }
  }
  return canopy;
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
