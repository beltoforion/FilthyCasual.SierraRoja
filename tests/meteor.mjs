// Meteor craters: the profile, the world-wide impact map the shader and the
// physics read, the car in the bowl, and restoring craters from the stored list.
import assert from 'node:assert/strict';
import {craterShape,craterReach,makeImpactMap,makeMeteors,fallTime,impactCell} from '../src/meteor.js';
import {makeCourse} from '../src/world.js';
import {stepVehicle,resetVehicle} from '../src/physics.js';
import {makeWheelDust} from '../src/wheel-dust.js';

// The profile: a bowl, a raised rim, ejecta fading out, continuous at the rim.
{
  const centre=craterShape(0),rim=craterShape(1),inside=craterShape(.999),outside=craterShape(1.001),far=craterShape(craterReach);
  assert.ok(centre.height<-.15,'der Krater ist eine Schüssel');
  assert.ok(rim.height>.05,'mit aufgeworfenem Rand');
  assert.ok(Math.abs(inside.height-outside.height)<.002,'stetig am Rand');
  assert.equal(far.height,0);assert.equal(far.blast,0);assert.equal(far.ejecta,0);
  assert.equal(centre.scorch,1);assert.equal(centre.blast,1);
  assert.ok(craterShape(2.2).blast>.5&&craterShape(2.4).blast<.5,'Häuser stürzen bis gut zwei Radien ein');
}

const route=makeCourse();
const map=makeImpactMap(route);
console.log(`Einschlagkarte ${map.nx}×${map.ny} Zellen à ${impactCell} m, ${(map.bytes/1048576).toFixed(1)} MiB`);
assert.ok(map.bytes<16*1048576,'die Karte bleibt klein');
assert.equal(map.height(250,0),0,'ohne Einschlag bleibt der Boden');

// Many craters: memory stays the same, they add up, nothing is limited to a count.
{
  const bytes=map.bytes;
  for(let k=0;k<40;k++)map.stamp(-2000+k*40,300,10,-1e9,false);
  assert.equal(map.bytes,bytes);
  for(let k=0;k<40;k++)assert.ok(map.height(-2000+k*40,300)< -1.5,`Krater ${k} ist da`);
  map.clear();
  assert.equal(map.height(-2000,300),0,'Reset Environment räumt die Karte');
  assert.ok(map.dirty.size===map.rows,'und lädt sie neu hoch');
}

// The packed floats hold three bytes exactly and decode as the shader decodes them.
{
  map.stamp(241,2,12,-1e9,false);
  const i=Math.floor((241-map.x0)/map.cell),j=Math.floor((2-map.y0)/map.cell),c=j*map.nx+i;
  const a=map.texels[2*c],b=map.texels[2*c+1];
  assert.equal(Math.fround(a),a);assert.equal(Math.fround(b),b);
  const hq=(a%256)-128;
  assert.ok(Math.abs(hq*.05-map.height(map.x0+(i+.5)*map.cell,map.y0+(j+.5)*map.cell))<.051,'Höhe wie im Shader');
  const k=map.craterOf(241,2);
  assert.ok(Math.hypot(k.x-241,k.y-2)<.25&&k.r===12,'die Zelle kennt Mitte und Radius ihres Kraters');
  assert.equal(map.blastAt(241,2),1,'volle Druckwelle in der Mitte');
  map.clear();
}

// Physics: the car feels the crater only after the impact, and can drive into the bowl.
{
  const dust=makeWheelDust(()=>[.6,.5,.4]),meteors=makeMeteors(route,dust,map);
  route.impacts=map;
  const x=241,y=2;
  assert.equal(meteors.dropAt(800,0,0),'water','über Wasser fällt kein Meteor');
  assert.equal(meteors.dropAt(x,y,0),true);
  assert.equal(map.height(x,y,fallTime-.01),0,'vor dem Einschlag ist der Boden unverändert');
  for(let t=0;t<fallTime+1;t+=1/60){meteors.step(1/60,t);dust.step(1/60)}
  assert.ok(dust.pack().count>500,'Feuer, Staub und Brocken aus dem Partikelvorrat');
  const depth=map.height(x,y);
  assert.ok(depth< -1.8&&depth> -3.5,`Kratertiefe ${depth.toFixed(2)} m`);
  // A car driven at the crater goes down into the bowl and up out of it again.
  const v={};
  resetVehicle(v,route,{x:x+40,y,angle:-Math.PI/2});
  let lowest=Infinity,past=false;
  for(let k=0;k<1200&&!past;k++){
    stepVehicle(v,{gas:true},route,1/120);
    lowest=Math.min(lowest,v.z-route.surface(v.x,v.y));past=v.x<x-30;
  }
  assert.ok(lowest< -1.5,`das Auto fährt in die Schüssel (${lowest.toFixed(2)} m)`);
  assert.ok(past,'und wieder hinaus');
  // Obstacles in the blast are knocked down, those far away stay.
  assert.ok(map.clears(x+10,y)&&!map.clears(x+60,y));
  delete route.impacts;
}

// Persistence: impacts come back as a list and stamp the same map again.
{
  const a=makeImpactMap(route),b=makeImpactMap(route);
  a.stamp(300,600,12,-1e9);a.stamp(310,605,9,-1e9);
  const stored=a.takeNew().map(r=>({x:r.x,y:r.y,r:r.r}));
  assert.equal(stored.length,2);assert.equal(a.takeNew().length,0,'nur Neues wird gespeichert');
  for(const r of stored)b.stamp(r.x,r.y,r.r,-1e9,false);
  assert.deepEqual(b.texels,a.texels,'wiederhergestellt wie zuvor');
  assert.equal(b.takeNew().length,0,'Wiederhergestelltes wird nicht erneut gespeichert');
}
console.log('Meteorkrater, Einschlagkarte, Physik und Speicherung ok');
