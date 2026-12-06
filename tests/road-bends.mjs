import assert from 'node:assert/strict';
import {makeCourse} from '../src/world.js';
import {wawonaMain,wawonaBranches} from '../src/yosemite-road.js';

// No built road has a kink: over any 8 m of road the heading turns by at most 25°
// (a bend of about 18 m radius). The surveyed Wawona road keeps its real hairpins.
const surveyed=new Set([wawonaMain,...wawonaBranches]);
const route=makeCourse();
let worst=0;
for(const [n,road] of route.roads.entries()){
  if(surveyed.has(road))continue;
  const seg=road.segments;let sharpest=0,at=null;
  for(let i=0;i<seg.length;i++){
    let distance=0,j=i;
    while(j+1<seg.length&&distance<8){distance+=seg[j].len;j++}
    const a=seg[i],b=seg[j];
    const turn=Math.abs(Math.atan2(a.dx*b.dy-a.dy*b.dx,a.dx*b.dx+a.dy*b.dy))*180/Math.PI;
    if(turn>sharpest){sharpest=turn;at=[Math.round(b.x),Math.round(b.y)]}
  }
  assert.ok(sharpest<25,`Straße ${n} knickt bei ${at} um ${sharpest.toFixed(1)}° auf 8 m`);
  worst=Math.max(worst,sharpest);
}
console.log(`road-bends ok: ${route.roads.length-surveyed.size} gebaute Straßen, schärfste Kurve ${worst.toFixed(1)}° auf 8 m`);
