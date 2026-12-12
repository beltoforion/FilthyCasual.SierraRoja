import assert from 'node:assert/strict';
import {makeLooseGround,looseTexels} from '../src/loose-ground.js';

const step=.025;
function drive({speed=20,wet=0,wind=0,snow=0,x=-.5,load=1,extra={}}={}){
  const field=makeLooseGround(),air={wind:()=>[wind,0],moist:()=>wet};
  const car={x,y:-3,vx:0,vy:speed,frame:[1,0,0,0,1,0],spec:{wheels:[{x:.75,y:0}]},
    wheels:{spin:[0],slip:[0]},load:[load],...extra};
  for(let n=0;n<10;n++){car.y+=speed*step;field.step(car,step,true,air,snow)}
  return {field,car,air};
}
const half=looseTexels*2;
const peak=(field,heavy=false)=>field.data.subarray(heavy?half:0,heavy?undefined:half)
  .reduce((a,v,i)=>i%4===3?Math.max(a,v):a,0);
const {field,car,air}=drive();
assert.equal(field.data.length,4*looseTexels);
assert.ok(peak(field)>.75&&peak(field,true)>0&&peak(field,true)<.4);
assert.ok(peak(drive({speed:6}).field)<peak(field));
assert.ok(peak(drive({wet:1}).field)<.45);
assert.ok(peak(drive({snow:1}).field)<.32);
assert.ok(peak(drive({x:-130}).field)>0);
assert.ok(!drive({load:0}).field.active&&!drive({speed:0}).field.active);
for(const extra of [{afloat:true},{wade:.1},{airborne:true},{onLava:true}])assert.ok(!drive({extra}).field.active);
const windy=drive({wind:6}).field;
assert.ok(windy.data[0]>field.data[0]);
assert.equal(windy.data[half],field.data[half]);
assert.ok(field.data[4]>0&&field.data[half+4]===0,'Der Luftzug erreicht mehr als die Aufstandsfläche');
field.step(car,3,false,air);
assert.equal(peak(field),0);
assert.equal(peak(field,true),0);
const atRest=field.data[0];
assert.ok(atRest>1);
field.step(car,1,false,air);
assert.equal(field.data[0],atRest);
// Approach the displaced leaves again one lane over.
car.x+=Math.round(atRest*2)/2;car.y=0;
for(let n=0;n<6;n++){car.y+=.5;field.step(car,step,true,air)}
assert.ok(field.data[3]>0);
car.x+=64;
field.step(car,step,false,air);
assert.ok(!field.active&&!field.data.some(Boolean));
windy.clear();assert.ok(!windy.active&&!windy.data.some(Boolean));
console.log('Laub und Kies, Wind, Nässe, Bodenkontakt, erneute Überfahrt und Ortswechsel geprüft');
