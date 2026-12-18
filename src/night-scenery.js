// The compact renderer can reuse the same lit panes as the houses. One
// shared copy per template and lamp tone, no extra panes per building.
import {roomCode} from './buildings/house-shader.js';
import {M} from './materials.js';
import {Cloud,rgb} from './cloud.js';
import {noise} from './biomes.js';
import {harbourLamps,wallLamps,quayLevel} from './harbour.js';

export function officeLights(facades){
  const models=facades.models.slice(),windows=new Map(),variants=new Map();
  models.forEach(({cloud},model)=>{
    const panes=[];
    for(let i=14;i<cloud.count*15;i+=15){
      const m=cloud.data[i];
      if(m>=M.officeGlass&&m<M.officeGlass+.49)panes.push(i);
    }
    if(panes.length)windows.set(model,panes);
  });
  const instances=facades.instances.map(t=>{
    const panes=windows.get(t.model);
    if(!panes)return t;
    // Keep neighbouring rooms together, with occasional unoccupied bays.
    const floor=Math.round(t.z/3.4),x=Math.floor(t.x/7),y=Math.floor(t.y/7);
    if(noise(x,y,731+floor)<.38||noise(Math.round(t.x),Math.round(t.y),51+floor)<.21)return t;
    const tone=noise(x,y,119+floor)<.42?1:2,key=t.model*4+tone;
    if(!variants.has(key)){
      const template=models[t.model],source=template.cloud,cloud=new Cloud(source.count);
      cloud.count=source.count;
      cloud.data.set(source.data.subarray(0,source.count*15));
      for(const i of panes)cloud.data[i]=roomCode({lit:true,glow:true,tone});
      variants.set(key,models.length);
      models.push({...template,cloud});
    }
    return {...t,model:variants.get(key)};
  });
  return {...facades,models,instances};
}

// Pools on the quay and breakwater use the existing lamp glow material.
// Offset towards the deck from the outer parapet.
export function quayLights(){
  const cloud=new Cloud(64),warm=rgb('ffd496');
  for(const l of [...harbourLamps,...wallLamps]){
    const x=l.lx,y=l.ly,z=l.z??quayLevel;
    const dx=l.dx??0,dy=l.dy??0;
    cloud.add(x,y,l.lz,1.,1.,.92,warm,0,.26,8,0,0,M.streetlampGlow);
    for(const r of [1.8,3.8])cloud.add(x+dx*.76,y+dy*.76,z+.19,r,r*.78,.18,warm,
      Math.atan2(dy,dx)+Math.PI/2,r<2?.29:.21,8,0,0,M.streetlampGlow);
  }
  return cloud;
}
