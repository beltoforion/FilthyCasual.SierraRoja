// The one atmosphere (lighting.js hazeShader, engine/pipeline.js composite): one haze for every
// height of the eye and every distance, for land, sea, the cloud layer, the storm and smoke; its
// parameters come from weather and hour alone. The world is drawn to the horizon and ends in that
// haze, not at an edge.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeLighting,hazeShader,hazeHeight,mist} from '../src/lighting.js';
import {airBatches,makeAirSort,weatherPatches} from '../src/atmosphere.js';
import {M} from '../src/materials.js';
import {meshSteps,radius} from '../src/terrain-mesh.js';

const source=name=>readFileSync(new URL(`../src/${name}`,import.meta.url),'utf8');
const render=source('render.js'),pipeline=source('engine/pipeline.js'),supercell=source('supercell.js');

// The haze has no switch by the height of the eye or a band of distance.
const aerial=hazeShader.slice(hazeShader.indexOf('void aerialPerspective'));
assert.ok(!/eye\.z\s*[<>]/.test(aerial),'kein Umschalten des Dunsts nach der Augenhöhe');
assert.ok(!/smoothstep\(\s*\d{3,}\./.test(aerial),'kein Ausblenden des Dunsts über ein Entfernungsband');
assert.ok(!/max\(\s*transmittance/.test(aerial)&&!/\.38/.test(aerial),'keine Untergrenze der Durchlässigkeit');
for(const name of ['hazeAir','cellToward','farHaze','layerHaze','airHaze','airShare'])
  assert.ok(!render.includes(name)&&!pipeline.includes(name)&&!hazeShader.includes(name),`${name} ist fort`);

// Day, storm, snow and night: the same model, only its parameters differ.
const lighting=makeLighting(),settings={sunAzimuth:290,sunElevation:40,realism:{grade:1,bloom:1,skylight:1,aerial:1,wet:1},wetness:null};
const day=lighting.update(settings,{}),night=lighting.update(settings,{night:true});
const storm=lighting.update(settings,{storm:true}),snow=lighting.update(settings,{snowing:true});
for(const [name,f] of [['Tag',day],['Nacht',night],['Gewitter',storm],['Schnee',snow]]){
  assert.ok(f.atmosphere,`${name}: Dunst im Composite`);
  assert.equal(f.atmosphere.hazeLevel[3],hazeHeight,`${name}: dieselbe Höhe, über die der Dunst dünner wird`);
}
assert.ok(storm.atmosphere.hazeMurk[0]>0&&snow.atmosphere.hazeMurk[0]>0&&day.atmosphere.hazeMurk[0]===0,'Regen und Schnee: dichtere, tiefere Luft');
assert.ok(storm.atmosphere.hazeLevel[1]>day.atmosphere.hazeLevel[1],'im Gewitter ist der Dunst dichter');
assert.equal(mist(1)[0],0,'Wolken in ihrer Höhe: kein Nebel');
assert.ok(mist(0)[0]>mist(.3)[0]&&mist(.3)[0]>0,'tiefer gelegte Wolken: Nebel am Boden');

// No splat brings its own murk, mist or night fog on top of the composite's haze.
assert.ok(!/farView\.y>8/.test(render),'kein Sturm-Sonderfall nach der Augenhöhe');
assert.ok(!/mix\(color,vec3\(\.\d+\),\.61\)|\.57\)/.test(render),'keine Nebel-Faktoren für Meer und Kiefern');

// The world reaches the horizon at every height: the far land is not cut by its alpha, nor sunk.
assert.ok((radius-2)*meshSteps.at(-1)>=20000,'Das Gelände reicht selbst vor dem Weiterschalten über 20 km');
assert.ok(!/smoothstep\(3500\.,3800\./.test(render),'kein Alpha-Schnitt des fernen Landes bei 3,5 km');
assert.ok(!/smoothstep\(2600\.?,5200/.test(render),'das ferne Land sinkt nicht auf Meereshöhe');
assert.ok(!/sceneDepth[^\n]*550\./.test(pipeline)&&pipeline.includes('60000.'),'was nicht gezeichnet ist, liegt hinter allem, nicht bei 550 m');

// The storm is a cloud of the layer: no ridge, no split, no haze of its own.
for(const name of ['makeHorizon','cellSplit','cellRidge','14000.'])assert.ok(!supercell.includes(name),`Superzelle ohne ${name}`);
assert.match(render,/clouds:layered\?\[\{pass:7,batches:airborne\}\]/,'eine gemeinsame Schicht für alle Wetterquellen');
assert.doesNotMatch(source('compact-shaders.js')+render,/cellGloomAt\(world\.xy\)|cellGloom\(pigment/,'keine separate Abdunklung von Straßen-Splats');
assert.match(hazeShader,/transmittance\*=mix\(vec3\(1\),hazeGloomTone/,'derselbe Schatten auf Mesh und Splats');

// Smoke behind and ahead of a cloud, with a rotating storm between them.
// Swap the camera axis to check sorting and the packing of the view-relative records.
const sort=makeAirSort(4),src=new Float32Array(64),dst=new Float32Array(80);
const cam={eye:[10,20,0],right:[1,0,0],up:[0,0,1],forward:[0,1,0]};
for(const [i,d] of [100,700,110,440].entries()){src[i*16+1]=d;src[i*16+7]=2}
const runs=sort(dst,1,4,src,0,cam.forward);
assert.deepEqual([1,2,3,4].map(i=>dst[16*i+1]),[700,440,110,100]);
assert.equal(runs.length,3);
const records=new Float32Array(64);
for(const [i,y] of [320,570,300].entries()){
  records[16*i]=10;records[16*i+1]=y;records[16*i+15]=M.cumulus;
}
const fields=weatherPatches(records,0,3);
assert.deepEqual(fields.map(p=>p.count),[2,1]);
assert.deepEqual([0,1,2].map(i=>records[16*i+1]),[320,300,570]);
const stormBatch={first:500,count:1,kind:11,far:200};
const queue=airBatches(cam,1,1,{at:()=>0},0,1,.7,[fields],[stormBatch],[{sky:{first:100,count:4,runs}}]);
assert.deepEqual(queue.map(b=>b.first),[100,2,101,0,500,102]);
assert.equal(queue.reduce((sum,b)=>sum+b.count,0),8);
sort(dst,1,4,src,0,[0,-1,0]);
assert.deepEqual([1,2,3,4].map(i=>dst[16*i+1]),[100,110,440,700]);

console.log('Atmosphäre: ein Dunst für jede Augenhöhe, Wetter und Tageszeit; die Welt reicht bis zum Horizont');
