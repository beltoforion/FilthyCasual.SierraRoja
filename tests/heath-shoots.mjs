import assert from 'node:assert/strict';
import {M} from '../src/materials.js';
import {addWildFlora} from '../src/wild-flora.js';
import {addHeathFloraSteps} from '../src/heath-flora.js';
import {finishSteps} from '../src/engine/steps.js';

const models=[],species=addWildFlora(models);
finishSteps(addHeathFloraSteps(models,species));
// All shoots survive the middle level and only the coarse silhouettes
// remain in the distance. Flowering varieties keep their individual buds.
const limits={garrigue:220,thyme:72,rosemary:72,cistus:64,dryShrub:40,lavender:65};
for(const [name,limit] of Object.entries(limits)){
  for(const [variant,id] of species[name].entries()){
    const {cloud,coarse,medium=cloud.count}=models[id];
    const angles=new Set();
    let shoots=0,buds=0;
    assert.ok(coarse>0&&cloud.count<=limit,name);
    for(let i=0;i<cloud.count;i++){
      const d=cloud.data.subarray(15*i,15*i+15);
      assert.equal(d[14]===M.farStandIn,i<coarse,name);
      if(i<coarse)continue;
      if(d[14]===M.shrubBranch){
        assert.ok(i<medium&&d[3]>0&&d[4]>0&&d[5]>0,name);
        assert.equal(d[2],0,name);
        angles.add(Math.floor(Math.atan2(Math.sin(d[9]),Math.cos(d[9]))*4/Math.PI));
        shoots++;
      }else{
        assert.ok(d[2]>0&&Math.max(...d.subarray(3,6))<=.061,name);
        buds++;
      }
    }
    assert.ok(shoots>=12&&angles.size>=6,name);
    if(name!=='dryShrub'&&(name!=='garrigue'||variant>=2))assert.ok(buds>0,name);
  }
}
