// The same site can carry successive generations of wet and dry vegetation.
// Clocks run in simulation seconds, independently of camera and render LOD.
import {smooth} from './regions.js';
import {bankReach} from './river-bed.js';

// Roots can reach sideways and down to the capillary fringe. A floating
// plant needs a water column directly beneath it. Larger shrubs and trees
// can tolerate a longer interruption of the supply.
const roots={
  lilies:[0,0,.52],reeds:[1.6,.24,.92],cattail:[1.8,.32,1],
  sedge:[3.6,.65,1.1],cotton:[3.4,.57,1],thicket:[6,1.4,1.4],duneGrass:[10,1.35,1.75],
  sphagnum:[3,.45,1.2],moorGrass:[5,1.1,1.4],poplar:[14,2.7,2.5],
  willow:[11,2.1,2.3],alder:[10,2,2.1],cottonwood:[16,3,2.7]
};

// Loss of foliage precedes collapse. A bare interval separates death
// from germination, including when water returns to a dry stand.
export const droughtLimit=360;
export function advanceDrought(age,dt,water,moisture){
  if(water)return Math.max(0,age-dt*(age<150?2:1));
  // Damp soil can sustain roots for a while after the open water retreats.
  return Math.min(droughtLimit,age+dt*(1-smooth((moisture-.08)/.52)));
}
export function bankGrowth(age,successor){
  return successor?smooth((age-180)/180):1-smooth((age-80)/70);
}
export const withering=age=>smooth((age-28)/66);

function fedBy(field,site,bed){
  const {step,nx,ny,level,target,shore}=field;
  const u=(site.x-field.x0)/step,v=(site.y-field.y0)/step;
  if(u<0||v<0||u>=nx-1||v>=ny-1)return false;
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*nx+i;
  const column=n=>level[n]-target[n];
  const depth=(1-b)*((1-a)*column(k)+a*column(k+1))+b*((1-a)*column(k+nx)+a*column(k+nx+1));
  if(site.kind==='lilies')return depth>.045;
  if(depth>.005&&bed<=level[k]+site.down)return true;
  const r=site.reach/step;
  for(let y=Math.max(0,Math.ceil(v-r));y<=Math.min(ny-1,v+r);y++){
    for(let x=Math.max(0,Math.ceil(u-r));x<=Math.min(nx-1,u+r);x++){
      const n=y*nx+x;
      if((x-u)**2+(y-v)**2>r*r||shore[n]<-bankReach||column(n)<=.01)continue;
      if(bed<=level[n]+site.down)return true;
    }
  }
  return false;
}

// A root may reach a lower bank next to it, but a water surface high
// above the roots on the other side of a step does not supply the site.
const directions=Array.from({length:8},(_,n)=>[Math.cos(n*Math.PI/4),Math.sin(n*Math.PI/4)]);
export function nearbyWater(w,x,y,bed,reach,down){
  for(const [u,v] of directions){
    const px=x+reach*u,py=y+reach*v,level=w.waterAt(px,py);
    if(level!=null&&level>=bed-down&&level<=bed+.18&&level>w.bedAt(px,py)+.01)return level;
  }
  return null;
}

export function makeBankHabitat(){
  const sites=[];
  function register(t,kind,field,ground,variation){
    if(!roots[kind])return null;
    const [reach,down,rate]=roots[kind];
    const site={kind,x:t.x,y:t.y,ground,field,reach,down,patience:rate*(.83+.34*variation),age:0};
    sites.push(site);
    t.bank=site;
    return site;
  }
  // Interleave root probes across the five-second ecological update.
  function step(w,dt,offset=0,stride=1){
    for(let i=offset;i<sites.length;i+=stride){
      const s=sites[i];
      const dz=w.displacement?.(s.x,s.y)??w.height(s.x,s.y),bed=s.ground+dz;
      const stage=w.waterAt?w.waterAt(s.x,s.y):w.levelAt(s.x,s.y);
      const depth=stage==null?0:stage-bed;
      const floating=s.kind==='lilies';
      s.floatZ=floating&&depth>.045?stage-dz+.008:null;
      const drowned=w.waterAt&&depth>(floating?3.6:s.down+.65);
      let supplied=depth>(floating?.045:.005);
      if(!supplied&&w.waterAt&&s.reach){
        supplied=nearbyWater(w,s.x,s.y,bed,s.reach,s.down)!=null;
      }else if(!supplied&&!w.waterAt&&s.field){
        supplied=fedBy(w.banks?.fields.get(s.field)??s.field,s,bed);
      }
      s.submerged=depth>.035;
      if(supplied&&!drowned&&!s.age)continue;
      const moisture=floating||drowned?0:w.dampAt(s.x,s.y);
      s.age=advanceDrought(s.age,dt/s.patience,supplied&&!drowned,moisture);
    }
  }
  function save(){return Float32Array.from(sites,s=>s.age)}
  function restore(ages){
    const same=ages?.length===sites.length;
    for(let i=0;i<sites.length;i++){
      const s=sites[i];
      s.age=same?ages[i]:0;s.submerged=false;s.floatZ=null;
    }
  }
  return {sites,register,step,save,restore};
}
