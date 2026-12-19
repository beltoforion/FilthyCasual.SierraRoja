// Middle-distance cover. Each record describes a whole plant or rock group.
// Only the visible 48 m tiles occupy the ring, independent of world size.
import {packSplat} from './engine/splat-format.js';
import {M} from './materials.js';
import {makeCellRing} from './engine/cells.js';
import {random,TAU} from './cloud.js';
import {alpineCover} from './granite-range.js';
import {noise} from './biomes.js';
import {inTown,shoreline} from './regions.js';
import {fieldAt} from './farmland.js';
import {mesaValley} from './mesa-habitat.js';
import {groveDensity} from './mediterranean-grove.js';
import {duneField} from './dunes.js';
import {cliffBare} from './cliffs.js';
import {volcanoBare,volcanoSite} from './volcano.js';
import {elevation,groundTint} from './world.js';

const side=17,size=48,capacity=256;
function cultivated(x,y,route){
  return fieldAt(x,y)&&mesaValley(x,y)<=.08&&groveDensity(x,y)<=.15&&duneField(x,y)<=.05&&route.talus.rise(x,y)<=.3;
}
export function scatterTile(route,ix,iy,data){
  const rand=random(Math.imul(ix,73856093)^Math.imul(iy,19349663)^81721);
  let count=0;
  // Share the substrate and approximate grade across sixteen nearby roots.
  // Sample the actual ground at each root so they also sit on sharp ridges.
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    const cx=ix*size+i*12+6,cy=iy*size+j*12+6;
    if(cx>shoreline(cy)+16)continue;
    const [red,green,blue]=groundTint(cx,cy,route);
    const dx=(elevation(cx+3,cy)-elevation(cx-3,cy))/6,dy=(elevation(cx,cy+3)-elevation(cx,cy-3))/6;
    const steep=Math.hypot(dx,dy),dry=red>green*1.10,ice=blue>.72;
    const shale=noise(cx/32,cy/32,708);
    const alpine=alpineCover(cx,cy),stone=route.wilds.bedrock(cx,cy);
    for(let n=0;n<16;n++){
      const x=cx-6+3*(n%4)+rand(0,3),y=cy-6+3*(n>>2)+rand(0,3);
      const bare=volcanoBare(x,y)>.23;
      // Long scree runs radiating from the crater, shorter patches elsewhere.
      const patch=bare?noise(Math.atan2(y-volcanoSite.y,x-volcanoSite.x)*31,Math.hypot(x-volcanoSite.x,y-volcanoSite.y)/58,357):
        noise(x/18,y/18,611);
      const group=.7*patch+.3*noise(x/7,y/7,721);
      if(rand(0,1)>(bare?.57:.27)+group*.94||x>=shoreline(y)-1||inTown(x,y)||cliffBare(x,y)>.25||cultivated(x,y,route))continue;
      const rock=bare||ice||steep>.62||rand(0,1)<.09+.35*shale+.24*steep+(dry?.11:0);
      if(alpine&&rand(0,1)<alpine*(rock?.88:.97))continue;
      const scale=rand(0,1)**1.85;
      const width=(rock?(bare?.40+1.55*scale:.29+1.10*scale):.43+.86*scale)*(.57+.94*group);
      const near=route.nearest(x,y);
      if(near.d+near.pad<4.42+width||!route.plantable(x,y)||route.inlandWater?.(x,y)?.depth>0)continue;
      const z=route.ground(x,y,near);
      const at=count++*16;
      data[at]=x;data[at+1]=y;data[at+2]=z;data[at+3]=width;
      const light=rand(.74,1.14);
      let color;
      if(bare){
        color=rand(0,1)<.04+.17*shale?[.34,.19,.14]:rand(0,1)<.56?[.135,.124,.122]:[.255,.238,.225];
      }else if(rock){
        const gray=(red+green+blue)/3;
        color=dry?[red*.84,green*.79,blue*.78]:[gray*.92,gray*.89,gray*.82];
      }else{
        color=dry?(rand(0,1)<.29?[.60,.49,.30]:[.32,.37,.24]):
          (rand(0,1)<.37?[.34,.40,.19]:[.21,.30,.15]);
      }
      for(let k=0;k<3;k++)data[at+4+k]=color[k]*light;
      data[at+7]=rock?0:1;
      data[at+8]=dx;data[at+9]=dy;data[at+10]=rand(0,TAU);data[at+11]=rand(.52,1.23);
      data[at+12]=rand(1,16777216);
      data[at+13]=0;
      if(rock){
        const ids=route.wilds.models['boulder'+(bare?'Basalt':stone)];
        data[at+13]=ids[Math.floor(data[at+12])%ids.length];
      }
    }
  }
  return count;
}

// Expand a group once as its tile enters a band. Ordinary splat records
// (type 4) share the cover fade for each band.
function expand(groups,count,from,pieces,out){
  const piece=new Float32Array(15);
  let written=0;
  for(let i=0;i<count*16;i+=16){
    if(groups[i+7]===0)continue;
    const w=groups[i+3],h=w*groups[i+11];
    const dx=groups[i+8],dy=groups[i+9],rand=random(groups[i+12]+from*317);
    for(let k=from;k<from+pieces;k++){
      const a=groups[i+10]+k*2.39996+rand(0,.42),c=Math.cos(a),s=Math.sin(a),pick=rand(0,1);
      if(from>0){
        // Six scaffold shoots and twelve shorter side shoots. All start
        // at the same root so the simulation can move the plant as a unit.
        const outer=k>=10,spread=outer?.48+.44*pick:.12+.51*pick;
        piece[0]=groups[i];piece[1]=groups[i+1];piece[2]=groups[i+2]-.035;
        piece[3]=w*spread;piece[4]=w*rand(.25,.42);
        piece[5]=Math.max(.14*h,h*(1.12-.60*spread)*rand(.78,1.19)+piece[3]*(dx*c+dy*s));
        const tone=rand(.72,1.23);
        for(let j=0;j<3;j++)piece[6+j]=groups[i+4+j]*tone;
        piece[9]=a;piece[10]=.99;piece[12]=piece[13]=0;
        packSplat(out,written++,piece,0,4,M.shrubBranch);
        continue;
      }
      const r=k===0?.42:.31,d=w*(k===0?0:.38),z=h*(k===0?.26:.25+.17*pick);
      const tilt=.35,tone=k===0?.62:rand(.79,1.29);
      piece[3]=w*r;piece[4]=w*r*.74;piece[5]=h*r*.84;
      piece[0]=groups[i]+c*d;piece[1]=groups[i+1]+s*d;piece[2]=groups[i+2]+d*(dx*c+dy*s)+z;
      for(let j=0;j<3;j++)piece[6+j]=groups[i+4+j]*tone;
      piece[9]=a;piece[10]=.91;piece[12]=dx+c*tilt;piece[13]=dy+s*tilt;
      packSplat(out,written++,piece,0,4,M.foliageMass);
    }
  }
  return written;
}

export function makeGroundScatter(route,start){
  const ring=makeCellRing(side,size),roots=[],pending=[],out=new Float32Array(capacity*12*16);
  let end=start,total=0;
  // Separate rings keep the small chips and leaf tips out of the distant
  // tiles. Each slot spans a whole number of 512-record texture rows.
  function band(width,from,pieces,reach){
    const first=end;
    end+=width*width*capacity*pieces;
    return {width,from,pieces,reach,first,slots:[],fade:[0,0,0,0]};
  }
  const bands=[band(side,0,4,380),band(6,4,6,98),band(4,10,12,46)];
  return {end,get total(){return total},
    draw(eye,visible,lod,store,batches,lift,stones){
      function loose(root){
        if(!stones)return;
        const a=root.data;
        for(let i=0;i<root.count*16;i+=16){
          if(a[i+7]!==0)continue;
          const dx=a[i]-eye[0],dy=a[i+1]-eye[1],dz=a[i+2]-eye[2],w=a[i+3];
          const range=(dx*dx+dy*dy+dz*dz)*lod*lod/(w*w);
          if(range<48000)stones.scatter(a[i+13],a,i,w*Math.min(1,(48000-range)/22000));
        }
      }
      for(const b of bands){
        const radius=b.reach/(b.from?lod:Math.sqrt(lod));
        b.fade[3]=Math.sqrt(Math.max(0,radius*radius-lift*lift));
        b.fade[2]=b.fade[3]*.68;
      }
      if(!bands[0].fade[3])return;
      pending.length=0;
      const submit=(first,count,fade)=>{
        if(count)batches.push({first,count,kind:0,length:1,firstTree:0,fade,coarse:0});
      };
      ring.forEach(eye,{near:0,far:bands[0].fade[3],height:elevation,visible},tile=>{
        for(const b of bands){
          if(!b.fade[3]||tile.distance>b.fade[3]+size*.71)break;
          const {width,slots}=b;
          const index=(tile.ix%width+width)%width+width*((tile.iy%width+width)%width);
          const old=slots[index],first=b.first+index*capacity*b.pieces;
          if(old&&old.ix===tile.ix&&old.iy===tile.iy){
            if(!b.from)loose(roots[tile.slot]);
            submit(first,old.count,b.fade);
          }
          else pending.push({tile,b,index,first});
        }
      });
      // A teleport or a fast pan must not generate the whole horizon in
      // one frame. Prioritise the road immediately in front of the car.
      pending.sort((a,b)=>a.tile.distance-b.tile.distance);
      const until=performance.now()+2;
      for(const {tile,b,index,first} of pending){
        const {ix,iy,slot}=tile;
        const root=roots[slot]??={data:new Float32Array(capacity*16)};
        if(root.ix!==ix||root.iy!==iy){
          root.count=scatterTile(route,ix,iy,root.data);
          root.ix=ix;root.iy=iy;
        }
        if(!b.from)loose(root);
        const count=expand(root.data,root.count,b.from,b.pieces,out);
        total+=count-(b.slots[index]?.count??0);
        b.slots[index]={ix,iy,count};
        if(count)store.uploadRows(first/512,Math.ceil(count/512),out);
        submit(first,count,b.fade);
        if(performance.now()>=until)break;
      }
    }};
}
