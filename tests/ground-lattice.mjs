// The terrain lattice follows the camera in steps of 96 m. A step must only
// compute the strip that is new, and give exactly the lattice a fresh build gives.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape,makeGround,groundLattice} from '../src/world.js';

const route=makeCourse();makeLandscape(route);
const rise=route.talus.rise;
let calls=0;
route.talus.rise=(x,y)=>{calls++;return rise(x,y)};
const fresh=(cx,cy)=>{route.lastGround=null;calls=0;const g=makeGround(cx,cy,route);return {data:Array.from(g.data.subarray(0,g.count*15)),calls}};
const snap=groundLattice.snap;
for(const [cx,cy,dx,dy] of [[0,0,snap,0],[384,-960,0,-snap],[-1152,2304,-snap,snap],[576,-864,3*snap,0]]){
  const whole=fresh(cx+dx,cy+dy);
  fresh(cx,cy);
  calls=0;
  const moved=makeGround(cx+dx,cy+dy,route);
  assert.equal(moved.count,groundLattice.side**2);
  assert.deepEqual(Array.from(moved.data.subarray(0,moved.count*15)),whole.data,`Raster bei ${cx+dx}, ${cy+dy} weicht ab`);
  assert.ok(calls<whole.calls*.45,`ein Schritt berechnet ${calls} von ${whole.calls} Stichproben neu`);
}
// A jump far away builds everything again.
fresh(0,0);calls=0;makeGround(5000,5000,route);
assert.ok(calls>=groundLattice.side**2);
console.log('ground-lattice ok');
