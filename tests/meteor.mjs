// Meteor craters: the profile, the world-wide impact map the shader and the
// physics read, the car in the bowl, and restoring craters from the stored list.
import assert from 'node:assert/strict';
import {craterShape,craterReach,makeImpactMap,makeMeteors,fallTime,impactCell,recentLimit,settleAge} from '../src/meteor.js';
import {sceneEvents} from '../src/scene-shaders.js';
import {materials,M} from '../src/materials.js';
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

// What is no ground (water, surf, what flies) is one definition for every effect: a meteor
// into the moat or a pond leaves the water as it is, as lava and fire do.
{
  const glsl=materials.glsl(),body=glsl.match(/bool noGround\(int m\)\{\s*return ([^;]*);/);
  assert.ok(body,'die Gruppe „kein Boden“ steht bei den Materialien');
  const particle=glsl.match(/bool isParticle\(int m\)\{return ([^;]*);/);
  const expr=body[1].replace('isParticle(m)',`(${particle[1]})`);
  const noGround=new Function('m',`return ${expr.replace(/M_(\w+)/g,(_,n)=>{assert.ok(n in M,n);return M[n]})};`);
  for(const name of ['seaWater','seaFoam','surfFoam','cliffSurf','pondWater','pondRipple','moatWater','inlandWater',
    'waterfallRivulet','waterfallSpray','waterfallSheet','wheelDust','wakeFoam','wakeSpray','meteorFire','airDebris','smokeVeil','flameVeil','mistBank','rainDrop'])assert.ok(noGround(M[name]),`${name} ist kein Boden`);
  for(const name of ['ground','asphalt','plain','masonryStone','pineCrown','solidRock','harbour','houseRoom'])assert.ok(!noGround(M[name]),`${name} ist Boden oder steht darauf`);
  const guard=sceneEvents.indexOf('!noGround(mat)');
  assert.ok(guard>=0);
  for(const call of ['impactAt(','lavaRead(','fireRead('])
    assert.ok(sceneEvents.indexOf(call)>guard,call+' checks the shared material group');
  assert.doesNotMatch(sceneEvents,/mat==M_(seaWater|moatWater|inlandWater|cliffSurf|rainDrop)/);
}

// The red channel is free to carry any intensity, independently of particle type.
{
  const dust=makeWheelDust(()=>[.6,.5,.4]);
  dust.burst('dust',0,0,2,0,0,0,[2,1,1]);
  dust.burst('fire',0,0,2,0,0,0,[.4,.2,.1]);
  dust.step(.1);
  const {count,records}=dust.pack();
  assert.equal(count,2);
  assert.equal(records[15],M.wheelDust);
  assert.equal(records[31],M.meteorFire);
}

const route=makeCourse();
const map=makeImpactMap(route);
console.log(`Einschlagkarte ${map.nx}×${map.ny} Zellen à ${impactCell} m, ${(map.bytes/1048576).toFixed(1)} MiB`);
// The map follows the road network: the lanes to the Ría and the Puente de la Ría (v379) reach 400 m further south.
assert.ok(map.bytes<28*1048576,'die Karte bleibt klein');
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
  const a=map.texels[4*c];
  for(let n=0;n<4;n++){const v=map.texels[4*c+n];assert.ok(Number.isInteger(v)&&v>=0&&v<2**24,'drei Bytes je Float')}
  const hq=(a%256)-128;
  assert.ok(Math.abs(hq*.05-map.height(map.x0+(i+.5)*map.cell,map.y0+(j+.5)*map.cell))<.051,'Höhe wie im Shader');
  const k=map.craterOf(241,2);
  assert.ok(Math.hypot(k.x-241,k.y-2)<.25&&k.r===12,'die Zelle kennt Mitte und Radius ihres Kraters');
  assert.equal(map.blastAt(241,2),1,'volle Druckwelle in der Mitte');
  map.clear();
}

// More flights than shader slots. All land on time, even while previous shocks are active.
{
  const meteors=makeMeteors(route,makeWheelDust(()=>[.6,.5,.4]),map);
  const hits=Array.from({length:recentLimit+3},(_,n)=>[240-80*n,2]);
  for(const [x,y] of hits)assert.equal(meteors.dropAt(x,y,0),true);
  assert.equal(map.recent().length,hits.length);
  assert.equal(map.takeNew().length,hits.length);
  meteors.step(.1,fallTime-.01);
  const particles={count:8,records:new Float32Array(16*8)};
  assert.equal(meteors.pack(particles).count,8,'auch bei vielen Meteoren bleibt der Partikelpuffer begrenzt');
  for(const [x,y] of hits)assert.equal(map.height(x,y),0,'vor der Landung entsteht kein Krater');
  meteors.step(.5,fallTime+.49);
  assert.equal(map.uniforms(map.time).recent.length,4*recentLimit);
  for(const [x,y] of hits)assert.ok(map.height(x,y)<-1.5,'alle Meteore schlagen ein');
  assert.equal(meteors.dropAt(240,150,map.time),true,'ein weiterer Start während der Druckwellen');
  assert.equal(map.height(240,150),0);
  meteors.step(5,map.time+fallTime+settleAge+.1);
  assert.ok(map.height(240,150)<-1.5);
  assert.equal(map.recent().length,0);
  map.clear();map.time=0;
}

// Physics: the car feels the crater only after the impact, and can drive into the bowl.
{
  const dust=makeWheelDust(()=>[.6,.5,.4]),meteors=makeMeteors(route,dust,map);
  route.impacts=map;
  const x=241,y=2;
  assert.equal(meteors.dropAt(800,0,0),'water','über Wasser fällt kein Meteor');
  assert.equal(meteors.dropAt(x,y,0),true);
  assert.equal(map.height(x,y,fallTime-.01),0,'vor dem Einschlag ist der Boden unverändert');
  for(let t=0;t<fallTime+1;t+=1/60){
    meteors.step(1/60,t);dust.step(1/60);
    if(t<fallTime){
      const full={count:2048,records:new Float32Array(16*2048)};
      const {count,records}=meteors.pack(full);
      assert.equal(count,2048);
      const head=16*(count-6);
      assert.equal(records[head+15],M.meteorFire);
      assert.ok(records[head+3]>.9&&records[head+12]>1);
      assert.ok(records[head+2]<records[16*(count-1)+2]);
    }
  }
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

// Damage only adds up: a later meteor never rebuilds what an earlier one threw
// down, before, during or after its shock. Two houses in a town block.
{
  const hx=418,hy=-17,hz=route.surface(hx,hy);
  const house=[hx-5,hy-4,hx+5,hy+4,hz+9],other=[hx+60,hy-4,hx+70,hy+4,hz+9];
  const town={roads:route.roads,surface:route.surface,rainShelters:[house,other]};
  const m=makeImpactMap(town),wall=[hx+5,hy];
  const grid=[];
  for(let x=hx-60;x<=hx+100;x+=2.5)for(let y=hy-40;y<=hy+40;y+=2.5)grid.push([x,y]);
  const blasts=now=>grid.map(([x,y])=>m.damage(x,y,now).blast);
  const never=(before,after,what)=>before.forEach((b,n)=>assert.ok(after[n]>=b-1e-9,
    `${what}: Druckwelle bei ${grid[n]} fiel von ${b.toFixed(3)} auf ${after[n].toFixed(3)}`));
  // A, 15 m west of the house, brings it down.
  m.time=0;m.stamp(hx-15,hy,12,1.3);
  assert.ok(!m.clears(...wall,1)&&m.damage(hx,hy,1).fall===0,'vor dem Einschlag steht das Haus');
  assert.ok(m.clears(...wall,3)&&m.damage(hx,hy,4).fall===1,'A wirft es um');
  m.time=4;m.settle(4);
  assert.ok(m.collapsed(hx,hy)&&m.pending.length===0,'nach dem Schock ist A in der Karte');
  // B, 30 m east of the house: alone it would leave the house standing.
  assert.ok(craterShape(30/12).blast<.5);
  let last=blasts(4);
  m.time=10;m.stamp(hx+30,hy,12,11.3);
  for(const now of [10,11.3,11.5,11.8,12.4,13.2,13.9,14,20]){
    m.time=now;m.settle(now);
    const d=m.damage(hx,hy,now);
    assert.ok(d.fall===1&&m.collapsed(hx,hy)&&m.clears(...wall,now),`das Haus bleibt Ruine (${now} s)`);
    assert.ok(m.height(hx-15,hy,now)< -1.5,`Krater A bleibt (${now} s)`);
    const b=blasts(now);never(last,b,`B nach ${now} s`);last=b;
  }
  assert.ok(m.height(hx+30,hy)< -1.5,'beide Schüsseln');
  // The other house: A' leaves it standing but damaged; B' on its far side
  // brings it down, and its damage only grows meanwhile.
  const ox=hx+65,oy=hy;
  m.time=30;m.stamp(ox-30,oy,12,-1e9);
  const half=m.damage(ox,oy).blast;
  assert.ok(half>.1&&half<.5&&!m.collapsed(ox,oy),`angeschlagen, steht noch (${half.toFixed(2)})`);
  m.stamp(ox+24,oy,12,31.3);last=blasts(30);
  let fall=0;
  for(let now=30;now<=36;now+=.1){
    m.time=now;m.settle(now);
    const d=m.damage(ox,oy,now);
    assert.ok(d.blast>=half-1e-9&&d.fall>=fall-1e-9,`nur mehr Schaden (${now.toFixed(1)} s)`);
    fall=d.fall;
    const b=blasts(now);never(last,b,`B' nach ${now.toFixed(1)} s`);last=b;
  }
  assert.ok(fall===1&&m.collapsed(ox,oy)&&m.collapsed(hx,hy),'jetzt liegen beide');
  // Overlapping craters keep both bowls, and a third crater over both (kept
  // only as a floor in some cells) takes nothing away.
  m.time=50;m.stamp(hx-15+9,hy+3,12,-1e9);
  assert.ok(m.height(hx-15,hy)< -1.5&&m.height(hx-6,hy+3)< -1.5,'überlappende Krater behalten beide Schüsseln');
  const b3=blasts(50);m.stamp(hx-10,hy-8,11,-1e9);never(b3,blasts(50),'dritter Krater');
  assert.ok(m.collapsed(hx,hy),'Ruinen bleiben');
  // The rubble floor under a building is the ground there.
  const c=Math.floor((hy-m.y0)/m.cell)*m.nx+Math.floor((hx-m.x0)/m.cell),low=m.texels[4*c+3]%65536*.1-200;
  assert.ok(Math.abs(low-hz)<1.5,`Boden unter dem Haus ${low.toFixed(1)} m (Gelände ${hz.toFixed(1)} m)`);
  m.clear();
  assert.ok(!m.collapsed(hx,hy)&&m.blastAt(hx,hy)===0,'Reset Environment baut alles wieder auf');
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
