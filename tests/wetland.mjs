import assert from 'node:assert/strict';
import {makeWetland} from '../src/wetland.js';
import {tsunamiGrid} from '../src/tsunami-flow.js';

const {nx,ny,x0,y0,dx}=tsunamiGrid;
const field=()=>new Float32Array(nx*ny);
const cycle={quietTime:field(),marshAge:field(),marshStage:field()};
const water={cycle,airVersion:1,waterAt:(x,y)=>x>0?0:null,bedAt:x=>-x*.04,displacement:()=>0};
const route={hydrology:water,ground:water.bedAt,plantable:x=>x> -1,
  aquatics:{sedge:[1],reeds:[2],cattail:[3],lilies:[4],dryShrub:[5],goldGrass:[6]}};
const wetland=makeWetland(route),eye=[0,0,2];
const plants=()=>wetland.pool.slice(0,wetland.update(eye));
const k=-x0/dx-nx*y0/dx;
cycle.quietTime[k]=70;
assert.equal(plants().length,0);
cycle.quietTime[k]=500;water.airVersion++;
const bank=plants();
assert.ok(bank.some(t=>t.x<0&&t.x> -1),'Besiedlung zwischen Wasser und Fahrbahn');
assert.ok(bank.every(t=>t.x> -1&&t.model<=4),'Kein Bewuchs auf Asphalt');
water.waterAt=()=>null;
cycle.marshAge[k]=160;water.airVersion++;
assert.equal(plants().length,0,'Pause zwischen Absterben und Keimung');
cycle.marshAge[k]=360;water.airVersion++;
assert.ok(plants().length>0&&plants().every(t=>t.model>=5),'Trockenpflanzen nach dem Rückzug');
water.cycle={quietTime:field()};
assert.equal(plants().length,0,'Beim Weltreset keine alten Bestände behalten');
