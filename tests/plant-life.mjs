import assert from 'node:assert/strict';
import {plantSite,canSeed,lifeAt,prepareForestLife,growWild,wildSites} from '../src/plant-life.js';
import {overlapsHeight} from '../src/collision.js';

const tree={x:4,y:5,z:2,scale:1,tint:1,model:0};
const stem={x:4,y:5,bottom:2,top:12,r:.45};
const pine=plantSite(tree,false,stem,1,0);
const phaseTime=f=>(1+f-pine.age)*pine.period;
assert.deepEqual(pine,plantSite(tree,false,stem,1,0));
assert.notEqual(pine.age,plantSite({...tree,x:6},false,null,1,0).age);
assert.ok(pine.maturity<plantSite(tree,false,null,9,.6,1).maturity);
assert.ok(!canSeed(pine,phaseTime(.15))&&canSeed(pine,phaseTime(.5)));
assert.equal(lifeAt(pine,phaseTime(.02),{}).size,0);
const donor={period:pine.period,age:pine.age+.5};
assert.ok(lifeAt({...pine,donor:0},phaseTime(.02),{},[donor]).size>0);
assert.ok(lifeAt(pine,phaseTime(.87),{}).leaves<.6);
assert.equal(lifeAt(pine,phaseTime(.93),{}).leaves,0);
assert.ok(lifeAt(pine,phaseTime(.97),{}).size<.5);
assert.equal(lifeAt(pine,phaseTime(1.35),{}).size,1);

const route={impacts:{rebuilding:{time:0}},wilds:{models:{pine:[0],deadTree:[1],boulderRed:[2]}},
  obstacles:new Map([['0,0',[stem]]])};
const groups=[{kind:3,firstTree:0,members:[tree,{...tree,model:1},{...tree,model:2},{...tree,living:false}]},
  {kind:8,firstTree:4,members:[{...tree,tint:-1},{...tree,living:true},tree]},
  {kind:5,firstTree:7,members:[tree]}];
const records=new Float32Array(8*8).fill(42);
function finish(gen){
  let r;
  do{r=gen.next()}while(!r.done);
  return r.value;
}
const forest=finish(prepareForestLife(route,groups,records));
assert.equal(forest.count,3);
const initial=records.slice();
forest.step(phaseTime(.45));
assert.equal(records[3],1);
assert.ok(overlapsHeight(stem,2,4));
assert.equal(stem.top,12);
assert.ok(records[38]<0&&records[46]>0);
for(const i of [1,2,3,6,7])assert.equal(records[i*8+3],42);
assert.equal(records[39],42,'preserve understory slope');
forest.step(phaseTime(.93));
assert.equal(records[7],0);
forest.step(phaseTime(.999));
assert.ok(records[3]<.01&&records[6]<0);
assert.equal(overlapsHeight(stem,1,4),false);
forest.step(phaseTime(1.46));
assert.equal(stem.r,.45);
route.fire={active:true,probe:()=>({since:2700,sev:3})};
forest.step(phaseTime(1.47));
assert.equal(stem.r,0);
route.fire=null;
forest.step(0);
assert.deepEqual(records,initial);

const stone={...tree,model:2,y:6};
const cell={big:[{...tree},stone],small:[],base:{big:2},obstacles:[{...stem,top:12,r:.45,name:'pine'},{name:'boulderRed',x:4,y:6,r:2}]};
cell.sites=wildSites(cell,new Map([[0,'pine'],[2,'boulderRed']]),()=>[0,0],0);
growWild(cell,(1.01-cell.sites[0].age)*cell.sites[0].period);
assert.equal(cell.obstacles.length,1);
assert.equal(cell.obstacles[0].name,'boulderRed');
growWild(cell,(1.4-cell.sites[0].age)*cell.sites[0].period);
assert.equal(cell.obstacles.length,2);
assert.equal(stone.scale,1);
assert.equal(stone.crown,undefined);

const many=Array.from({length:5000},(_,i)=>({...tree,x:i+100,tint:-1}));
const buffer=new Float32Array(many.length*8);
const stand=finish(prepareForestLife(route,[{kind:8,firstTree:0,members:many}],buffer));
const start=buffer.slice();
stand.step(1);
assert.deepEqual(buffer.subarray(256*8),start.subarray(256*8));
stand.step(2100);stand.step(2100);stand.step(2100);
assert.notDeepEqual(buffer.subarray(-800),start.subarray(-800));
stand.step(0);stand.step(0);stand.step(0);
assert.deepEqual(buffer,start);
console.log('Plant ageing, germination, regrowth, collision, batching and reset passed');

// A seedling occupies the same bed as the mature crop. Only its height
// changes, including when a growth cycle starts again.
const sowing={age:.01,maturity:.18,period:3200},grade=128+256*127;
const members=[4,9].map(x=>({...tree,x,sowing,grade,tint:-1}));
const crops=new Float32Array(16);
const field=finish(prepareForestLife(route,[{kind:8,firstTree:0,members}],crops));
for(const [time,height] of [[0,0],[1500,1],[3200,0]]){
  field.step(time);
  for(const i of [0,8]){
    assert.equal(crops[i+3],1);
    assert.ok(crops[i+6]<0);
    assert.equal(crops[i+7],grade+.5*(1-height));
  }
}
