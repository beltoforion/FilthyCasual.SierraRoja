// The one atmosphere (lighting.js hazeShader, engine/pipeline.js composite): one haze for every
// height of the eye and every distance, for land, sea, the cloud layer, the storm and smoke; its
// parameters come from weather and hour alone. The world is drawn to the horizon and ends in that
// haze, not at an edge.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeLighting,hazeShader,hazeHeight,mist} from '../src/lighting.js';
import {farLattices} from '../src/far-land.js';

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
const outer=farLattices.at(-1);
assert.ok(outer.side*outer.step/2>=20000,`die äußere Ferne reicht über 20 km (${outer.side*outer.step/2} m)`);
assert.ok(outer.fade[2]>=1e6,'die äußere Ferne wird nicht ausgeblendet');
assert.ok(!/smoothstep\(3500\.,3800\./.test(render),'kein Alpha-Schnitt des fernen Landes bei 3,5 km');
assert.ok(!/smoothstep\(2600\.?,5200/.test(render),'das ferne Land sinkt nicht auf Meereshöhe');
assert.ok(!/sceneDepth[^\n]*550\./.test(pipeline)&&pipeline.includes('60000.'),'was nicht gezeichnet ist, liegt hinter allem, nicht bei 550 m');

// The storm is a cloud of the layer: no ridge, no split, no haze of its own.
for(const name of ['makeHorizon','cellSplit','cellRidge','14000.'])assert.ok(!supercell.includes(name),`Superzelle ohne ${name}`);
assert.match(render,/clouds:layered\?\[\{pass:7,batches:cloudBatches\},\{pass:7,batches:\[\.\.\.cellSky/,'die Superzelle hängt in der Wolkenschicht');

console.log('Atmosphäre: ein Dunst für jede Augenhöhe, Wetter und Tageszeit; die Welt reicht bis zum Horizont');
