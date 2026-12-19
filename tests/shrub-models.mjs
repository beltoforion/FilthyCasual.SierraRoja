import assert from 'node:assert/strict';
import {finishSteps} from '../src/engine/steps.js';
import {M} from '../src/materials.js';
import {addUnderstory} from '../src/understory.js';
import {addMesaHabitat} from '../src/mesa-habitat.js';
import {addCoastalPlants} from '../src/coastal-plants.js';

// Build only the templates. Avoid placing vegetation or creating a full world.
const route={length:0,talus:{formations:[]},nearest:()=>({}),pavementDistance:()=>0,plantable:()=>false};
const slopes=()=>[0,0];
function shrubs(build,first){
  const forest={models:[],trees:[],understory:[]};
  finishSteps(build(forest));
  return forest.models.slice(first,first+2);
}
const groups=[
  [shrubs(f=>addUnderstory(f,route,()=>0,slopes),2),60,228],
  [shrubs(f=>addMesaHabitat(f,route,slopes),0),132,420],
  [shrubs(f=>addCoastalPlants(f,route,slopes,()=>{}),0),95,475]
];
for(const [models,farBudget,nearBudget] of groups){
  assert.equal(models.length,2);
  assert.notDeepEqual(models[0].cloud.data,models[1].cloud.data);
  for(const {cloud,coarse} of models){
    const d=cloud.data,joints=[],bearings=new Set();
    assert.ok(coarse<=farBudget&&cloud.count<=nearBudget);
    let proxies=0,low=0,tall=0;
    for(let i=0;i<cloud.count;i++){
      const k=i*15,m=d[k+14],a=d[k+9],x=Math.cos(a),y=Math.sin(a);
      assert.ok(d.subarray(k,k+15).every(Number.isFinite));
      if(i<coarse){
        if(m===M.farStandIn){proxies++;continue}
        assert.equal(m,M.plain,'only wood remains visible at all ranges');
        // Recover both ends of each inclined stem from its stroke.
        const slope=d[k+12]*x+d[k+13]*y,h=d[k+3]/(.88*Math.hypot(1,slope));
        for(const t of [-h,h])joints.push([d[k]+x*t,d[k+1]+y*t,d[k+2]+slope*t]);
      }else{
        assert.equal(m,M.shrubBranch);
        assert.ok(joints.some(([x,y,z])=>Math.hypot(d[k]-x,d[k+1]-y,d[k+2]-z)<1e-5),'shoot starts at a woody joint');
        assert.ok(d[k+3]>0&&d[k+4]>0&&d[k+5]>0);
        bearings.add(Math.floor(((a/Math.PI+4)%2)*4));
        if(d[k+2]===0)low++;
        if(d[k+2]+d[k+5]>.6)tall++;
      }
    }
    assert.ok(proxies>0&&low>=6&&tall>0&&bearings.size>=7,'spreading shoots, low branches and upright tips');
  }
}
console.log('Forest shrubs, mesa brush and saltbush use connected shoots within the old budgets.');
