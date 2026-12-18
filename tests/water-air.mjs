import assert from 'node:assert/strict';
import {makeWaterAir,airTileSide,showerRain} from '../src/water-air.js';
import {makeShowerFeed} from '../src/showers.js';
import {tsunamiGrid} from '../src/tsunami-flow.js';
import {fakeGl} from './fake-gl.mjs';

const grid={nx:24,ny:24,dx:16,x0:0,y0:0};
const sum=values=>values.reduce((a,b)=>a+b,0);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} vs ${b}`);
const morning={sunElevation:12};
const field=fn=>Float64Array.from({length:grid.nx*grid.ny},(_,k)=>fn(Math.floor(k%grid.nx/8),Math.floor(k/grid.nx/8)));
const middle=(x,y)=>x===1&&y===1;

// At the same hour, a lake and a sheltered valley fog up before dry flat
// ground. After sunrise the droplets return to vapour.
for(const terrain of [
  {depth:field((x,y)=>middle(x,y)?1:0)},
  {bed:field((x,y)=>middle(x,y)?0:50)}
]){
  const air=makeWaterAir({...grid,...terrain});
  air.initialise();
  const mass=sum(air.vapour);
  for(let i=0;i<8;i++)air.advance(1,morning);
  assert.ok(air.fog[4]>.1&&air.cover[4]>0);
  assert.equal(air.fog[0],0);
  assert.equal(sum(air.rain),0);
  for(let i=0;i<60;i++)air.advance(1,{sunElevation:62});
  assert.equal(sum(air.fog),0);
  near(sum(air.vapour)+sum(air.cloud),mass);
}

// A humid wind crosses a ridge. Only the high columns reach saturation.
{
  const air=makeWaterAir({...grid,bed:field(x=>x===1?260:0)});
  air.vapour.fill(64*.0229);
  air.advance(1,{});
  assert.ok(air.cloud[1]>0&&air.cloud[0]===0&&air.cloud[2]===0);
  air.advance(1,{});
  assert.ok(air.cloud[2]>air.cloud[0],'wind carries droplets east');
}

// A homogeneous layer stays homogeneous across both partial map edges.
{
  const air=makeWaterAir({...grid,nx:19,ny:17});
  for(const t of air.tiles)air.vapour[t]+=.009;
  const before=air.vapour.slice();
  for(let i=0;i<100;i++)air.advance(1,{});
  before.forEach((v,t)=>near(air.vapour[t],v));
}

// Local rain comes out of the column. A passing front is external water.
// The wet trail remains after rain stops, while the cloud and fog clear.
{
  const air=makeWaterAir(grid);
  air.vapour.fill(64*.09);
  const mass=sum(air.vapour);
  air.advance(1,{});
  assert.ok(air.rainRate.every(v=>v>0)&&air.external.every(v=>v===0));
  near(sum(air.cloud)+sum(air.vapour)+air.tiles.reduce((s,t)=>s+air.rain[t],0),mass);
  air.advance(1,{clear:true});
  air.advance(1,{seconds:13,showers:(x,y,t)=>Number(t===13&&x===192&&y===192)});
  near(air.external[4],showerRain);
  assert.equal(air.wetness[4],1);
  air.advance(1,{clear:true});
  assert.ok(air.wetness[4]>0&&air.wetness[4]<1);
  assert.equal(sum(air.rainRate)+sum(air.cover)+sum(air.fog),0);
}

// A single upload per published weather tick. World positions resolve to
// the same texel for precipitation, wetness, cover and fog, even at edges.
{
  const air=makeWaterAir(tsunamiGrid),feed=makeShowerFeed(),gl=fakeGl();
  const wave={cycle:{air},airVersion:1},uploads=[];
  gl.texSubImage2D=(...args)=>uploads.push(args);
  air.initialise();
  air.advance(1,{showers:x=>Number(x<0)});
  feed.bind(gl,wave);feed.bind(gl,wave);
  assert.equal(uploads.length,1);
  const [,,,,size,,,,pixels]=uploads[0];
  const [u,v,scale]=feed.place(300,1);
  const {x0,y0,nx,ny,dx}=tsunamiGrid;
  for(let j=0;j<ny;j+=airTileSide)for(let i=0;i<nx;i+=airTileSide){
    const t=air.tiles[i+j*nx],col=Math.floor(((x0+i*dx)*scale-u)*size);
    const row=Math.floor(((y0+j*dx)*scale-v)*size),k=4*(col+row*size);
    assert.deepEqual([...pixels.subarray(k,k+4)],[air.rainRate[t]/showerRain,air.wetness[t],air.cover[t],air.fog[t]].map(Math.fround));
  }
  wave.airVersion++;feed.bind(gl,wave);
  assert.equal(uploads.length,2);
}
console.log('Air transport, saturation, valley fog, precipitation and GPU weather map passed');
