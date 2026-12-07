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
  // The conifers (conifers.js) are built bough by bough; their far level is a spiral of soft masses round the trunk.
  const conifer=['spruce','spruceOld','fir','spruceWorn','spruceYoung','snag','fallenSpruce','cypress','sugi'].includes(name);
  assert.ok(m.coarse>=2&&m.coarse<=(conifer?60:40),`${name}: ${m.coarse} Splats in der Ferne`);
  // Saguaros are landmarks and carry more detail. Flowering cherries are dense
  // blossom clouds whose single flowers are near detail only; the middle level
  // stays bounded. The shrine's cedars and maples are slender trees. Outcrops are
  // faceted ledges (rock-facets.js): each face is filled and lined along its edges.
  // The autumn birches are trees of twigs and small leaves (indian-summer.js); their
  // leaves are near detail, and the middle level stays small.
  // The conifers carry twigs with needle shoots as near detail (drawn within 42 m); their middle level stays bounded.
  const limit={saguaro:620,cherry:5200,birchGold:2000,birchFlame:2000,sugi:3400,momiji:420,momijiRed:420,outcropRed:300,outcropGranite:300,outcropSnow:300,
    spruce:5600,spruceOld:5600,fir:5600,spruceWorn:5600,spruceYoung:2800,snag:600,fallenSpruce:450,cypress:7200}[name]??280;
  assert.ok(c.count>m.coarse&&c.count<=limit,`${name}: ${c.count} Splats`);
  if(name==='cherry')assert.ok(m.medium<=3100,`${name}: ${m.medium} Splats in mittlerer Entfernung`);
  if(name.startsWith('birch'))assert.ok(m.medium<=560,`${name}: ${m.medium} Splats in mittlerer Entfernung`);
  if(conifer)assert.ok(m.medium<=1100,`${name}: ${m.medium} Splats in mittlerer Entfernung`);
  for(let k=0;k<c.count*15;k++)assert.ok(Number.isFinite(c.data[k]),`${name}: Wert ${k}`);
  for(let n=0;n<c.count;n++){
    const d=c.data.subarray(n*15,n*15+15);
    assert.ok(d[3]>0&&d[4]>0&&d[5]>0,`${name}: Splat ${n} ohne Ausdehnung`);
    assert.ok(d[2]>-.5&&d[2]<11,`${name}: Splat ${n} in Höhe ${d[2]}`);
    // A fallen spruce lies along the ground, its root plate at the foot.
    assert.ok(Math.hypot(d[0],d[1])<(name==='fallenSpruce'?9.5:7.5),`${name}: Splat ${n} liegt ${Math.hypot(d[0],d[1]).toFixed(1)} m neben dem Fuß`);
    for(let k=6;k<9;k++)assert.ok(d[k]>=0&&d[k]<=1,`${name}: Farbe`);
  }
  splats+=c.count;
}
// Rock is rock as it lies in such a landscape: broad layered outcrops and boulders,
// no towers, spires or crystals.
for(const gone of ['hoodoo','ice'])assert.ok(!(gone in index),gone+' ist entfernt');
for(const name of ['outcropRed','outcropGranite','outcropSnow'])for(const i of index[name]){
  const c=models[i].cloud;
  let top=0,reach=0;
  for(let n=0;n<c.count;n++){top=Math.max(top,c.data[n*15+2]);reach=Math.max(reach,Math.hypot(c.data[n*15],c.data[n*15+1]))}
  assert.ok(top>.7&&top<1.25,`${name}: ${top.toFixed(2)} hoch`);
  assert.ok(reach>1.15*top,`${name}: breiter als hoch (${reach.toFixed(2)} zu ${top.toFixed(2)})`);
  assert.ok(c.count>=150,`${name}: ${c.count} Splats`);
}
// Building twice gives the same templates.
const again=[{}];addWildFlora(again);
assert.deepEqual(Array.from(again[index.outcropRed[0]].cloud.data.subarray(0,150)),Array.from(models[index.outcropRed[0]].cloud.data.subarray(0,150)));
console.log(`wild-flora ok: ${names.length} Arten, ${models.length-1} Vorlagen, ${splats} Splats`);
