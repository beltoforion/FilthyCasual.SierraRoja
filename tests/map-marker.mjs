import assert from 'node:assert/strict';
import {playerMarker} from '../src/atlas.js';

for(const size of [1,.39]){
  for(const [kind,state] of [['car',{}],['boat',{afloat:true}],['plane',{flying:true}]]){
    const marker=(vx,vy)=>playerMarker([84,42],{...state,angle:0,vx,vy},size);
    assert.deepEqual(marker(0,0),{kind,x:84,y:42,edge:false,heading:0,course:0});
    assert.equal(marker(5,0).course,Math.PI/2);
    assert.equal(marker(-1,0).course,-Math.PI/2);
    assert.equal(marker(0,-3).course,Math.PI);
    assert.equal(marker(.01,-.01).course,0);
  }
  for(const x of [-120,240])for(const y of [-12,144]){
    const p=playerMarker([x,y],{angle:1,afloat:true,vx:3,vy:4},size);
    assert.ok(p.edge&&p.kind==='boat');
    assert.ok(p.x>=10*size&&p.y>=10*size&&p.x<=190-10*size&&p.y<=104-10*size);
    assert.equal(p.course,Math.atan2(3,4));
  }
}
console.log('Kartensymbole, Kurs beim Rückwärtsfahren, Drift und Kartenränder geprüft.');
