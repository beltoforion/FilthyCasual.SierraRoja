import assert from 'node:assert/strict';
import {addWildFlora} from '../src/wild-flora.js';

const models=[{cloud:{count:1}}],index=addWildFlora(models);
// Templates are appended behind what is already there, and every name resolves.
assert.equal(models[0].cloud.count,1);
const names=Object.keys(index);
assert.ok(names.length>=24,'Vielfalt: '+names.length+' Arten');
let splats=0;
for(const name of names)for(const i of index[name]){
  const m=models[i],c=m.cloud;
  assert.ok(i>0&&m,name);
  // A far silhouette of a few splats, and more detail behind it.
  assert.ok(m.coarse>=2&&m.coarse<=40,`${name}: ${m.coarse} Splats in der Ferne`);
  assert.ok(c.count>m.coarse&&c.count<=260,`${name}: ${c.count} Splats`);
  for(let k=0;k<c.count*15;k++)assert.ok(Number.isFinite(c.data[k]),`${name}: Wert ${k}`);
  for(let n=0;n<c.count;n++){
    const d=c.data.subarray(n*15,n*15+15);
    assert.ok(d[3]>0&&d[4]>0&&d[5]>0,`${name}: Splat ${n} ohne Ausdehnung`);
    assert.ok(d[2]>-.5&&d[2]<11,`${name}: Splat ${n} in Höhe ${d[2]}`);
    assert.ok(Math.hypot(d[0],d[1])<7.5,`${name}: Splat ${n} liegt ${Math.hypot(d[0],d[1]).toFixed(1)} m neben dem Fuß`);
    for(let k=6;k<9;k++)assert.ok(d[k]>=0&&d[k]<=1,`${name}: Farbe`);
  }
  splats+=c.count;
}
// Building twice gives the same templates.
const again=[{}];addWildFlora(again);
assert.deepEqual(Array.from(again[index.hoodoo[0]].cloud.data.subarray(0,150)),Array.from(models[index.hoodoo[0]].cloud.data.subarray(0,150)));
console.log(`wild-flora ok: ${names.length} Arten, ${models.length-1} Vorlagen, ${splats} Splats`);
