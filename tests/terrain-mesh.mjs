import assert from 'node:assert/strict';
import {makeTerrainMesh,meshSteps,terrainLevel,terrainIndices,radius,roadMask} from '../src/terrain-mesh.js';
import {fakeGl} from './fake-gl.mjs';

// Narrow tracks and paved roads stay continuous even across segment joints.
// Skip harbour decks and keep the border clear for clamped texture reads.
{
  const path=y=>[{x:-100,y,dx:100,dy:0},{x:0,y,dx:100,dy:0}];
  const {width,height,box,data}=roadMask([{segments:path(0)},
    {segments:path(10),lane:{half:1.6,dirt:1}},{segments:path(14),lane:{deck:true}}]);
  const at=(x,y)=>{
    const i=Math.floor((x-box[0])*box[2]*width),j=Math.floor((y-box[1])*box[3]*height);
    return data.slice(2*(i+width*j),2*(i+width*j)+2);
  };
  for(let x=-100;x<=100;x++){
    assert.deepEqual([...at(x,0)],[255,0]);
    const [mask,dirt]=at(x,10);
    assert.ok(mask>127&&mask===dirt);
    assert.deepEqual([...at(x,14)],[0,0]);
  }
  assert.ok(data.subarray(0,width*2).every(v=>v===0));
  assert.ok(data.subarray(-width*2).every(v=>v===0));
}

const side=2*radius+1;
function sample(x,y,data,k){
  data[k]=x;data[k+1]=y;data[k+2]=x*y;data[k+3]=x-y;
}
const grids=meshSteps.map(terrainLevel);
for(const [x,y] of [[0,0],[.6,0],[-1.2,.7],[1,1],[-13.8,-7.2],[600,-131],[-2000,777]]){
  for(const [i,grid] of grids.entries()){
    grid.update(x,y,sample);
    const fresh=terrainLevel(grid.step);
    fresh.update(x,y,sample);
    assert.deepEqual(grid.data,fresh.data,'Position after scrolling must match a fresh survey');
    assert.equal(grid.update(x,y,()=>assert.fail('Unchanged grid sampled again')),false);
    const inner=grids[i-1];
    const index=grid.pattern(inner);
    assert.ok(i?index>=1&&index<=4:index===0);
    if(!inner)continue;
    const left=radius/2+((index-1)&1),bottom=radius/2+((index-1)>>1);
    // Compare every surviving vertex of all four seams in world space.
    for(let n=0;n<=radius;n++)for(const [u,v] of [[n,0],[n,radius],[0,n],[radius,n]]){
      const offset=(g,x,y)=>4*((side+2)*(y+1)+x+1);
      const a=offset(grid,left+u,bottom+v),b=offset(inner,2*u,2*v);
      assert.deepEqual(grid.data.subarray(a,a+4),inner.data.subarray(b,b+4));
    }
  }
}
for(let i=0;i<5;i++){
  const mesh=terrainIndices(i);
  assert.equal(mesh.length,6*radius*radius*(i?3:4));
  assert.ok(mesh.every(index=>index<side*side));
}
const centre=terrainLevel(.25);
centre.update(0,0,sample);
let calls=0;
centre.update(.5,0,()=>calls++);
assert.equal(calls,2*(side+2),'Only two new columns needed');

// The mirror renders first. Only the movement of the main camera should
// advance the rings, even when the eyes are several metres apart.
const gl=fakeGl(),route={nearest:()=>({d:20,half:4}),ground:()=>0};
const draw=makeTerrainMesh(gl,route,{height:1},null,0);
const showerPlace=[.1,.2,.01,0];
const lit={levels:[1,1,0,1],switches:[0,0,0],sun:[0,0,1],horizon:[1,1,1],sunLight:[1,1,1],skyLight:[1,1,1],groundLight:[1,1,1]};
function uploads(mainEye,rear){
  const eye=rear?[mainEye[0]+5,0,1.35]:mainEye;
  const cam={eye,fov:.86,forward:[rear?-1:1,0,0],up:[0,0,1],right:[0,1,0]};
  gl.calls.length=0;
  draw(cam,rear?320:1500,rear?100:844,lit,{},false,{x:0,y:0,z:0,angle:0},{x:0,y:0,at:-1},0,0,rear?mainEye:undefined,showerPlace);
  assert.deepEqual(gl.calls.find(c=>c[1]==='showers')[2],showerPlace);
  assert.equal(gl.calls.find(c=>c[1]==='wetGain')[2],1);
  assert.deepEqual(gl.calls.find(c=>c[1]==='eye')[2],eye);
  assert.deepEqual(gl.calls.find(c=>c[1]==='gridEye').slice(2),mainEye.slice(0,2));
  return gl.calls.filter(c=>c[0]==='texSubImage2D').length;
}
assert.equal(uploads([0,0,2],false),meshSteps.length);
assert.equal(uploads([0,0,2],true),0);
assert.equal(uploads([.5,0,2],true),1);
assert.equal(uploads([.5,0,2],false),0);
