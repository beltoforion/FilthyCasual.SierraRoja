// One hectare of the actual river. The independent timeline never mutates
// the source field, nor does it read or write a saved game.
import {waterRegions} from './waters.js';
import {makeBankHabitat,bankGrowth,withering} from './bank-habitat.js';
import {noise} from './biomes.js';
import {smooth} from './regions.js';

export const duration=1200,tick=5,west=40,south=-1194;
export function eventAt(t,returnWater=false){
  const crest=3.6*smooth((t-20)/45)*(1-smooth((t-65)/95));
  return crest-1.05*smooth((t-100)/115)*(returnWater?1-smooth((t-570)/100):1);
}
export function makePlot(sites){
  const source=waterRegions()[0],{nx,x0,y0,step,target}=source;
  const plants=sites.filter(p=>p.field===source&&p.x>=west&&p.x<west+100&&p.y>=south&&p.y<south+100);
  const habitat=makeBankHabitat();
  habitat.sites.push(...plants);
  const level=source.level.slice(),blocks=[],samples=[];
  // Blend the edges outside the plot back into the rest of the river.
  const pad=24,size=(100+2*pad)/step,x=(west-pad-x0)/step,y=(south-pad-y0)/step;
  for(let j=0;j<size;j+=32)for(let i=0;i<size;i+=32)
    blocks.push({x:x+i,y:y+j,w:Math.min(32,size-i),h:Math.min(32,size-j)});
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const edge=step*Math.min(i,j,size-1-i,size-1-j);
    samples.push({k:x+i+(y+j)*nx,weight:smooth(edge/pad),inside:edge>=pad});
  }
  const banks={fields:new Map([[source,{...source,level,blocks}]]),version:0};
  function raise(stage){
    let flooded=0;
    for(const {k,weight,inside} of samples){
      level[k]=source.level[k]+weight*stage;
      if(inside&&level[k]>target[k])flooded+=step*step;
    }
    banks.version++;
    return flooded;
  }
  const roots=plants.map(p=>{
    const u=(p.x-x0)/step,v=(p.y-y0)/step,i=Math.floor(u),j=Math.floor(v),k=i+j*nx,a=u-i,b=v-j;
    const z=(1-b)*((1-a)*level[k]+a*level[k+1])+b*((1-a)*level[k+nx]+a*level[k+nx+1]);
    return {p,z,dry:.00155+.0058*noise(p.x/14,p.y/13,48)};
  });
  function simulate(returnWater=false){
    habitat.restore();
    const frames=[],moisture=new Map();
    const w={banks,levelAt:()=>null,dampAt:(x,y)=>moisture.get(x)?.get(y)??0,height:()=>0};
    for(const {p} of roots)moisture.set(p.x,new Map());
    for(let time=0;time<=duration;time+=tick){
      const stage=eventAt(time,returnWater),flooded=raise(stage);
      for(const {p,z,dry} of roots){
        const column=moisture.get(p.x),capillary=smooth((z+stage-p.ground+.44)/.5);
        column.set(p.y,Math.max(capillary,(column.get(p.y)??0)-tick*dry));
      }
      if(time)habitat.step(w,tick);
      const ages=habitat.save(),counts=[0,0,0,0];
      for(const age of ages)counts[phaseOf(age)]++;
      frames.push({time,stage,flooded,ages,counts});
    }
    return frames;
  }
  function apply(frames,t){
    const i=Math.floor(t/tick),a=frames[i],b=frames[i+1]??a,f=t/tick-i;
    for(let n=0;n<plants.length;n++)plants[n].age=a.ages[n]*(1-f)+b.ages[n]*f;
    const stage=a.stage*(1-f)+b.stage*f;
    return {stage,flooded:raise(stage),counts:frames[Math.round(t/tick)].counts};
  }
  return {plants,simulate,apply,banks};
}
export function phaseOf(age){
  if(bankGrowth(age,true)>.015)return 3;
  if(bankGrowth(age,false)<.015)return 2;
  return withering(age)>.14?1:0;
}
