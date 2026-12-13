import assert from 'node:assert/strict';
import {makeSky} from '../src/world.js';
import {bakeCloudShadows} from '../src/godrays.js';
import {showersOn} from '../src/showers.js';
import {makeWaterAir} from '../src/water-air.js';

const sky=makeSky();
assert.ok(sky.clearStart>sky.dome&&sky.clearEnd>sky.clearStart&&sky.clearEnd<sky.count);
const cover=clear=>bakeCloudShadows(sky,clear).cumulus.reduce((a,v,i)=>a+(i%4===3?0:v),0);
assert.ok(cover(true)>0&&cover(true)<cover(false)/5);
assert.equal(showersOn('clear'),0);
const air=makeWaterAir({nx:16,ny:16,dx:16,x0:0,y0:0});
air.cloud.fill(4);air.vapour.fill(2);
air.advance(1,{clear:true,showers:()=>1});
assert.ok(air.rain.every(x=>x===0)&&air.external.every(x=>x===0));
assert.ok(air.cloud.every(x=>x===0)&&air.vapour.every(x=>x===6));
console.log('Fair clouds, light shafts and dry weather passed');
