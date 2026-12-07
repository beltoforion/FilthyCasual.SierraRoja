// The sea's swell: where it breaks, that its crests run towards the beach, and that
// the surf splats stay within the distance their culling spheres allow for.
import assert from 'node:assert/strict';
import {sea,swellAmplitude,swellPhase,crestOffshore,swash,surfTravel,seaSurfaceShader,seaLightShader} from '../src/sea.js';

// The outermost place where the biggest waves of a group break.
const breakLine=rough=>{let d=400;while(d>0&&swellAmplitude(d,1,rough).breaking<.5)d-=.5;return d};
const calm=breakLine(0),storm=breakLine(1);
assert.ok(calm>25&&calm<70,`bei ruhiger See brechen die Wellen ${calm} m vor dem Strand`);
assert.ok(storm>1.8*calm&&storm<160,`im Gewitter brechen sie weiter draußen (${storm} m)`);
assert.equal(swellAmplitude(300,1,0).breaking,0,'draußen bricht nichts');
assert.ok(swellAmplitude(calm-10,1,0).height<swellAmplitude(calm,1,0).height,'nach dem Brechen wird die Welle kleiner');

for(const rough of [0,1])for(let y=-900;y<=800;y+=97)for(let t=0;t<40;t+=1.3){
  const crests=[1,2,3].map(n=>crestOffshore(n,y,t,rough));
  assert.ok(crests[0]>=0&&crests[0]<crests[1]&&crests[1]<crests[2],'die Kämme liegen hintereinander');
  // A little later every crest is nearer the beach, unless the first has just arrived.
  const later=crestOffshore(2,y,t+.2,rough);
  assert.ok(later<crests[1]||crests[0]<.5,'die Kämme laufen auf den Strand zu');
  // The phase is the same where the crest is found.
  assert.ok(Math.abs(Math.cos(swellPhase(crests[1],y,t,rough))-1)<1e-6,'am Kamm ist die Phase null');
  assert.ok(Math.abs(crests[2]-sea.surfRest)<=surfTravel,'der dritte Kamm bleibt in der Kugel der Brandungssplats');
  const run=swash(y,t,rough);
  assert.ok(run.front>=0&&run.front<=run.reach+1e-9&&run.reach<=sea.reach[1]+1e-9,'der Schwall bleibt auf dem Strand');
  assert.ok(sea.surfRest+run.reach<=surfTravel,'auch der Schwall bleibt in der Kugel');
}
// The shader mirrors these numbers.
for(const n of [sea.floorSlope,...sea.period.map(v=>v.toFixed(2)),...sea.swell.map(v=>v.toFixed(2))])
  assert.ok(seaSurfaceShader.includes(String(n)),`GLSL kennt ${n}`);
for(const n of sea.reach.map(v=>v.toFixed(1)))assert.ok(seaLightShader.includes(n),`GLSL kennt ${n}`);
console.log(`Wellen ok: brechen bei ${calm} m, im Gewitter bei ${storm} m; Brandung bewegt sich bis ${surfTravel} m`);
