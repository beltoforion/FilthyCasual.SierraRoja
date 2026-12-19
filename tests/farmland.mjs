import assert from 'node:assert/strict';
import {fields,fieldAt,inFarmland,cropTemplates,addFarmland} from '../src/farmland.js';
import {makeCourse,elevation} from '../src/world.js';
import {inTown} from '../src/regions.js';
import {M} from '../src/materials.js';

// More and larger fields than the four of 7,000 to 10,800 m² before.
const area=f=>(f.x1-f.x0)*(f.y1-f.y0);
assert.ok(fields.length>=9,`${fields.length} Felder`);
assert.ok(fields.filter(f=>area(f)>=11000).length>=7,'mindestens sieben Felder über 11.000 m²');
const total=fields.reduce((n,f)=>n+area(f),0);
assert.ok(total>=110000,`Feldfläche ${Math.round(total)} m²`);
assert.ok(new Set(fields.map(f=>f.crop)).size>=7,'mindestens sieben Kulturen');
for(const a of fields)for(const b of fields)if(a!==b)
  assert.ok(a.x1<=b.x0||b.x1<=a.x0||a.y1<=b.y0||b.y1<=a.y0,`${a.label} und ${b.label} überlappen`);
// The place of the user's screenshot lies in a field.
assert.ok(fieldAt(218.7,-59),'Feld bei 218.7, -59');
assert.ok(inFarmland(218.7,-59)&&!inFarmland(900,900));
assert.equal(fieldAt(0,0),null);

// Plant templates: a handful of splats far away, a body at middle distance,
// and fine detail that the renderer drops beyond 42 m.
const templates=cropTemplates();
let splats=0;
for(const [crop,list] of Object.entries(templates)){
  assert.ok(list.length>=2,`${crop}: ${list.length} Vorlagen`);
  for(const m of list){
    const c=m.cloud,row=n=>c.data.subarray(15*n,15*n+15);
    assert.ok(m.coarse>=2&&m.coarse<=14,`${crop}: ${m.coarse} Splats in der Ferne`);
    assert.ok(m.medium-m.coarse>=20&&m.medium-m.coarse<=170,`${crop}: ${m.medium-m.coarse} Splats auf mittlere Distanz`);
    assert.ok(c.count-m.medium>=120&&c.count<=560,`${crop}: ${c.count} Splats, ${c.count-m.medium} fein`);
    for(let n=0;n<c.count;n++){
      const d=row(n);
      for(const v of d)assert.ok(Number.isFinite(v),`${crop}: Splat ${n}`);
      assert.ok(d[3]>0&&d[4]>0&&d[5]>0,`${crop}: Splat ${n} ohne Ausdehnung`);
      assert.ok(Math.abs(d[0])<2.2&&Math.abs(d[1])<2.2&&d[2]>-.1&&d[2]<2.4,`${crop}: Splat ${n} bei ${d[0]},${d[1]},${d[2]}`);
      for(let k=6;k<9;k++)assert.ok(d[k]>=0&&d[k]<=1,`${crop}: Farbe`);
      if(n<m.coarse)assert.equal(d[14],M.farStandIn,`${crop}: Splat ${n} gehört zur Fernstufe`);
      else if(n>=m.medium)assert.equal(d[14],crop==='hay'&&n>=c.count-26?M.looseStraw:M.nearFoliage,`${crop}: Splat ${n} gehört zur Nahstufe`);
      else assert.ok(d[14]!==M.farStandIn&&d[14]!==M.nearFoliage,`${crop}: Splat ${n} gehört zur Mittelstufe`);
    }
    splats+=c.count;
  }
}

// Planting: every field is filled, nothing stands on a road or in town.
const route=makeCourse();
function plantOnce(){
  const land={strips:[],add(...a){this.strips.push(a)},forest:{models:[{cloud:{count:1}}],understory:[],trees:[]}};
  const obstacles=new Map();
  addFarmland(land,{...route,obstacles},elevation);
  return {land,obstacles};
}
const {land,obstacles}=plantOnce(),plants=land.forest.understory;
assert.ok(plants.length>=12000&&plants.length<=24000,`${plants.length} Pflanzgruppen`);
assert.ok(land.strips.length>=plants.length,'jede Pflanzgruppe steht auf bestelltem Boden');
const sowings=new Map();
const perField=new Map(fields.map(f=>[f,0]));
for(const p of plants){
  const f=fieldAt(p.x,p.y);
  assert.ok(f,`Pflanze außerhalb der Felder bei ${p.x.toFixed(1)}, ${p.y.toFixed(1)}`);
  perField.set(f,perField.get(f)+1);
  if(p.tint<0){ // Straw bales are placed separately.
    assert.ok(p.sowing);
    if(!sowings.has(f))sowings.set(f,p.sowing);
    assert.equal(p.sowing,sowings.get(f),'Einheitliche Wachstumsphase pro Feld');
  }
  // Narrow lanes and main roads share the same rule at the pavement edge.
  assert.ok(route.pavementDistance(p.x,p.y)>0,`Pflanze auf der Straße bei ${p.x}, ${p.y}`);
  assert.ok(!inTown(p.x,p.y),'Pflanze in der Stadt');
  assert.ok(land.forest.models[p.model]?.crop,'Vorlage fehlt');
  assert.ok(Math.abs(p.c*p.c+p.s*p.s-1)<1e-9&&p.scale>.6&&p.scale<1.3&&Number.isFinite(p.grade));
  assert.ok(Math.abs(p.z-elevation(p.x,p.y))<.2,'Pflanze steht auf dem Gelände');
}
for(const [f,n] of perField)if(f.crop!=='corn')
  assert.ok(n>=.45*area(f)/9,`${f.label}: nur ${n} Pflanzgruppen auf ${Math.round(area(f))} m²`);
// Straw bales can be hit.
const bales=[...obstacles.values()].flat();
assert.ok(bales.length>=20&&bales.every(b=>b.r>=.6&&fieldAt(b.x,b.y)?.crop==='hay'),`${bales.length} Strohballen als Hindernis`);
// The same world every time.
const again=plantOnce().land.forest.understory;
assert.deepEqual(again.slice(0,400),plants.slice(0,400));
console.log(`farmland ok: ${fields.length} Felder, ${Math.round(total/1000)} Tsd. m², ${plants.length} Pflanzgruppen, ${land.strips.length} Bodenstreifen, Vorlagen ${splats} Splats`);
