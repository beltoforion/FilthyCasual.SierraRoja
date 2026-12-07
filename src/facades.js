import {Cloud,rgb} from './cloud.js';
import {facadeData} from './assets/facade-splats.js';
import {boxDemoOn} from './box-demo.js';

export const stucco=['cc8765','e4c59c','b9c9b8','d3a462','d2b79e','76a9a4'].map(rgb);

// The houses are hollow and the fit has no reveals: seen along the wall, the step between
// the masonry and a recessed door or window would open a slit into the house. A dark back
// wall behind the deepest recess closes it, as the shadow inside the reveal.
const backDepth=.5,backColour=[.085,.075,.068],backing=[];
for(let j=0;j<7;j++)for(let i=0;i<6;i++)backing.push([-1.2+.48*i,.24+.47*j]);

export function makeFacades(){
  // With ?boxdemo every storey gets a ledge and two brackets of boxes (box-demo.js): boxes in
  // an instanced model, in its far level too (they come first, with the coarse samples).
  const models=[],demo=boxDemoOn()?3:0;
  for(const [type,[coarse,data]] of facadeData.entries()){
    const bytes=atob(data),count=bytes.length/8;
    for(const paint of stucco){
      const cloud=new Cloud(count+2*backing.length+demo);
      if(demo){
        cloud.box([0,-.2,3.22],[1.65,.2,.06],0,[.62,.6,.56]);
        for(const x of [-1.1,1.1])cloud.box([x,-.14,3.06],[.07,.14,.1],0,[.5,.48,.45]);
      }
      // The far level's share of the back wall comes first, with the coarse samples.
      for(const [x,z] of backing)cloud.add(x,backDepth,z,.42,.05,.42,backColour,0,.98,8,0,0,9);
      for(let i=0;i<bytes.length;i+=8){
        const x=(bytes.charCodeAt(i)/256-.5)*3.3,z=bytes.charCodeAt(i+1)/256*3.3;
        const spacing=bytes.charCodeAt(i+2)/256*3.3,relief=(bytes.charCodeAt(i+3)-128)/250;
        let c=[4,5,6].map(k=>bytes.charCodeAt(i+k)/255);
        if(bytes.charCodeAt(i+7)){
          const light=(.27*c[0]+.55*c[1]+.18*c[2])/(type?.68:.65);
          c=paint.map(v=>Math.min(.98,v*light));
        }
        // The fit stores recessed glazing behind the window masonry. Leave
        // narrow sash bars unlit inside those bays at both sampling levels.
        const coarseSample=i/8<coarse;
        const frame=Math.abs(x)<.062||Math.abs(z-(type?1.52:1.75))<.055;
        const glass=relief<-.15&&!frame;
        const material=glass?(coarseSample?88:89):coarseSample?9:0;
        cloud.add(x,-relief,z,spacing*.85,Math.min(.095,spacing*.42),spacing*.85,c,0,.98,8,0,0,material);
      }
      for(const [x,z] of backing)cloud.add(x,backDepth,z,.42,.05,.42,backColour,0,.98,8,0,0,0);
      models.push({cloud,coarse:coarse+backing.length+demo});
    }
  }
  return {models,instances:[]};
}
