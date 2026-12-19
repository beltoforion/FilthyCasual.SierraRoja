import {meadowSites} from '../granite-range.js';
import {smooth} from '../regions.js';
import {random,rgb,shade} from '../cloud.js';
import {makeFrame,NEAR,PLANKS} from './kit.js';
import {buildHouse} from './house.js';

// The facade faces downhill. Keep the whole foundation on the same bench.
export function* addAlpineHuts(land,route,obstacle){
  const height=route.surface,env={height,obstacle,shelters:route.rainShelters};
  const huts=route.alpineHuts=[],clearings=new Map();
  const cell=(x,y)=>Math.floor(x/64)*65536+Math.floor(y/64);
  for(const [x,y] of meadowSites()){
    if(huts.some(h=>Math.hypot(x-h.x,y-h.y)<327))continue;
    const z=height(x,y);
    if(z<120||z>205||route.pavementDistance(x,y)<20||!route.plantable(x,y))continue;
    const levels=[z,height(x-6,y-6),height(x+6,y-6),height(x-6,y+6),height(x+6,y+6)];
    if(Math.max(...levels)-Math.min(...levels)>1.24)continue;
    const angle=Math.atan2(height(x-5,y)-height(x+5,y),height(x,y+5)-height(x,y-5));
    const c=Math.cos(angle),s=Math.sin(angle),seed=Math.round(x)*65536+Math.round(y),rand=random(seed);
    const width=rand(8.5,10.5),depth=rand(6.6,7.6);
    const at=[x-width/2*c+depth/2*s,y-width/2*s-depth/2*c];
    const floors=[{h:2.9,bays:['window','door','window']}];
    const hut=buildHouse(land,{id:'alm-'+seed,at,angle,width,depth,bays:3,seed,
      colours:{wall:rand(0,1)<.5?'815338':'69402d',base:'785039',trim:'a77d50',shutter:rand(0,1)<.5?'384b39':'792e24',
        iron:'71452d',door:'472d1b',tile:'554a43',plinth:'958878',stone:'8d8580',frame:'dcc6a1'},
      style:{plinth:.7,groundShutters:true,cornice:'rafters',band:false,utilities:false,flowers:.5,grilles:0,wallMaterial:PLANKS},
      floors,roof:{type:'gable',pitch:.49,overhang:1.18,verge:.86,chimneys:[[.22,.64]],aerial:0},
      left:{open:true},right:{open:true}},env);
    // A split-rail pasture fence follows the slope, leaving the door clear.
    const g=makeFrame(land,at,angle,hut.base),timber=rgb('775539');
    for(const dir of [-1,1]){
      let last;
      const posts=Math.floor(rand(4,7));
      for(let j=0;j<posts;j++){
        const u=width/2+dir*(1.55+j*1.74),v=-3.3-.18*j+rand(-.1,.1);
        const [px,py]=g.P(u,v,0),ground=height(px,py),foot=ground-hut.base;
        if(last&&Math.abs(foot-last[2])>.8)break;
        g.slab(u-.07,u+.07,v-.07,v+.07,foot-.18,foot+rand(1,1.12),shade(timber,rand(.78,1.1)),NEAR);
        obstacle(px,py,.14,ground+1,ground);
        if(last)for(const h of [.42,.85])g.beam([last[0],last[1],last[2]+h],[u,v,foot+h],.07,.1,timber,NEAR);
        last=[u,v,foot];
      }
    }
    hut.x=x;hut.y=y;huts.push(hut);
    for(const dx of [-16,16])for(const dy of [-16,16])clearings.set(cell(x+dx,y+dy),hut);
    yield;
  }
  return (x,y)=>{
    const h=clearings.get(cell(x,y));
    return h?smooth((16-Math.hypot(x-h.x,y-h.y))/8):0;
  };
}
