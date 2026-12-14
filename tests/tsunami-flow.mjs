import assert from 'node:assert/strict';
import {makeCourse} from '../src/world.js';
import {shoreline} from '../src/regions.js';
import {makeTsunamiFlow,tsunamiGrid,settleTsunami} from '../src/tsunami-flow.js';

// Two hollows behind the same 3 m sill. The left one overflows. The
// right one retains just enough to cover the bottom, leaving a dry shelf.
{
  const grid={x0:0,y0:0,nx:7,ny:5,dx:1};
  const ground=Float32Array.of(
    8,8,8,8,8,8,8,
    8,0,1,7,2,1,8,
    8,0,0,3,-1,0,8,
    8,8,8,2,8,8,8,
    -2,-1,-1,-1,-1,-1,-1
  );
  const setup={grid,ground,shoreline:()=>1000,wave:()=>0};
  const f=makeTsunamiFlow(setup);
  f.depth.fill(0);f.depth[8]=30;f.depth[18]=2;
  f.vx.fill(1);f.vy.fill(-1);
  settleTsunami(f);
  assert.deepEqual([...f.depth],[
    0,0,0,0,0,0,0,
    0,3,2,0,0,0,0,
    0,3,3,0,1.5,.5,0,
    0,0,0,0,0,0,0,
    2,1,1,1,1,1,1
  ]);
  assert.ok(f.vx.every(v=>v===0)&&f.vy.every(v=>v===0));
  const next=makeTsunamiFlow({...setup,initialDepth:f.depth});
  assert.notEqual(f.depth,next.depth);
  next.step(4);
  assert.ok(next.depth.every((h,i)=>Math.abs(h-f.depth[i])<1e-5),'the drained basins restart at rest');
}

// A lake at rest over terraces, bounded by dry high ground. Uplift displaces
// the same water outwards and cannot wet the far side of the surrounding rim.
{
  const grid={x0:-80,y0:-80,nx:21,ny:21,dx:8};
  const source=new Float32Array(grid.nx*grid.ny);
  for(let i=0;i<source.length;i++){
    const r=Math.hypot((i%21)-10,Math.floor(i/21)-10);
    source[i]=r<4?-4:r<6?-1:r<8?.5:r<9.5?75:0;
  }
  const f=makeTsunamiFlow({grid,ground:source,shoreline:()=>1000,wave:()=>0,roughness:()=>.035});
  const sum=()=>f.depth.reduce((a,b)=>a+b,0);
  const initial=sum();
  f.step(7);
  assert.equal(sum(),initial);
  assert.ok(f.vx.every(v=>v===0)&&f.vy.every(v=>v===0));
  const centre=10*21+10;
  f.bed[centre]+=5;
  assert.equal(source[centre],-4,'the flow owns its deformed bed');
  f.step(.2);
  assert.ok(f.vx[centre+1]>0&&f.vx[centre-1]<0&&f.vy[centre+21]>0&&f.vy[centre-21]<0);
  f.step(18);
  assert.ok(Math.abs(sum()-initial)<.001,'volume conserved inside the rim');
  assert.ok(f.depth.every((h,i)=>h>=0&&(source[i]<1||h===0)));
  assert.equal(f.depth[0],0);
}

// Calibrate at the shoreline of Costa Clara. Sample the free surface at the
// physical gauge, interpolating the four neighbouring cell centres.
const route=makeCourse(),f=makeTsunamiFlow({ground:route.ground,shoreline});
const {x0,y0,nx,dx}=tsunamiGrid;
// Offshore drawdown must not expose a false flat floor above the solver.
for(const x of [800,864,912,1120,1360]){
  const y=-96,k=(y-y0)/dx*nx+(x-x0)/dx;
  assert.ok(f.bed[k]<-5);
  assert.equal(f.bed[k],Math.fround(route.ground(x,y)));
}
function gauge(x,y){
  const u=(x-x0)/dx,v=(y-y0)/dx,i=Math.floor(u),j=Math.floor(v),fx=u-i,fy=v-j;
  const k=j*nx+i;
  return field=>{
    const row=a=>field[a]*(1-fx)+field[a+1]*fx;
    return row(k)*(1-fy)+row(k+nx)*fy;
  };
}
const coast=gauge(shoreline(220),220),town=gauge(500,220);
let peak=0,peakAt=0,coastArrival=0,townArrival=0,incoming=0,outgoing=0;
for(let i=0;i<1500;i++){
  f.step(.1);
  const z=coast(f.bed)+coast(f.depth);
  if(z>peak){peak=z;peakAt=f.time}
  if(!coastArrival&&z>2)coastArrival=f.time;
  if(!townArrival&&town(f.depth)>2)townArrival=f.time;
  incoming=Math.min(incoming,coast(f.vx));
  outgoing=Math.max(outgoing,coast(f.vx));
  if(i%100===99){
    assert.ok(f.depth.every(h=>h>=0&&Number.isFinite(h)));
    assert.ok(f.vx.every(Number.isFinite)&&f.vy.every(Number.isFinite));
  }
}
assert.ok(Math.abs(peak-40)<.35,'coastal crest in metres: '+peak);
assert.ok(coastArrival>20&&coastArrival<townArrival&&townArrival<peakAt);
assert.ok(incoming< -10&&outgoing>4,'runup and seaward return');
assert.ok(town(f.depth)<.5,'the inundated hillside drained');
assert.ok(Math.abs(f.time-150)<1e-6);
settleTsunami(f);
assert.ok(f.depth.every(Number.isFinite));
assert.ok(f.depth.some((h,i)=>h>0&&f.bed[i]>0),'inland pools retained');
const next=makeTsunamiFlow({ground:route.ground,shoreline,initialDepth:f.depth});
next.step(15);
assert.ok(next.vx.some(v=>v< -5),'a second tsunami can enter');
console.log('Costa Clara',peak.toFixed(2),'m bei',peakAt.toFixed(1),'s, Strömung von',incoming.toFixed(1),'bis',outgoing.toFixed(1),'m/s');
