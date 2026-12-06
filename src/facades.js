import {Cloud,rgb} from './cloud.js';
import {facadeData} from './assets/facade-splats.js';

export const stucco=['cc8765','e4c59c','b9c9b8','d3a462','d2b79e','76a9a4'].map(rgb);

export function makeFacades(){
  const models=[];
  for(const [type,[coarse,data]] of facadeData.entries()){
    const bytes=atob(data),count=bytes.length/8;
    for(const paint of stucco){
      const cloud=new Cloud(count);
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
      models.push({cloud,coarse});
    }
  }
  return {models,instances:[]};
}
