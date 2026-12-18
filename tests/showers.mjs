// Rain showers in the fair weather (showers.js): where they are is a pure function of the
// shader time, they drift with the cumulus wind and repeat with the cloud field, the ground
// is wet under them and along a drying trail behind them, and a thunderstorm or snowfall
// knows no showers.
import assert from 'node:assert/strict';
import {showers,showerCells,showersOn,makeShowerMap,makeShowerFeed,addShowerSky,showerShader,
  showerPeriod,showerMapSize,trailWetness,showerDeck,rainbowAngle} from '../src/showers.js';
import {godrayVisibility} from '../src/godrays.js';
import {rainShader,showerRainWind} from '../src/weather.js';
import {tsunamiGrid} from '../src/tsunami-flow.js';
import {makeWaterAir,airTileSide,cumulusWind,dryingTime} from '../src/water-air.js';
import {rainNear} from '../src/tsunami-render.js';
import {sceneLight} from '../src/scene-shaders.js';
import {hazeShader} from '../src/lighting.js';
import {M} from '../src/materials.js';
import {places} from '../src/regions.js';

const near=(a,b,eps)=>Math.abs(a-b)<=eps;
const wrap=v=>((v+showerPeriod/2)%showerPeriod+showerPeriod)%showerPeriod-showerPeriod/2;
const speed=Math.hypot(...cumulusWind),along=cumulusWind.map(v=>v/speed);

{ // A handful of showers, each a few hundred metres across, spread over the cloud field.
  assert.ok(showers.length>=5&&showers.length<=9,`${showers.length} Schauer`);
  for(const c of showers)assert.ok(2*c.radius>=250&&2*c.radius<=600,`Schauer ${Math.round(2*c.radius)} m breit`);
  for(const [i,a] of showers.entries())for(const b of showers.slice(i+1))
    assert.ok(Math.hypot(wrap(a.x-b.x),wrap(a.y-b.y))>a.radius+b.radius+300,'Schauer liegen auseinander');
  // The first one starts upwind of Puerto Sol and reaches it a few minutes into a new game.
  const town=places[0],first=showers[0],dx=town.x-first.x,dy=town.y-first.y;
  assert.ok(near(dx*along[1]-dy*along[0],0,1),'der erste Schauer zieht genau auf Puerto Sol zu');
  const arrives=(dx*along[0]+dy*along[1]-first.radius)/speed;
  assert.ok(arrives>120&&arrives<300,`Regen in Puerto Sol nach ${arrives.toFixed(0)} s`);
}
{ // Positions: the same for the same time, moving with the wind of the clouds, wrapped with the field.
  assert.deepEqual(showerCells(137.5),showerCells(137.5));
  const a=showerCells(100),b=showerCells(160);
  a.forEach((c,i)=>{
    assert.ok(near(wrap(b[i].x-c.x),cumulusWind[0]*60,1e-6)&&near(wrap(b[i].y-c.y),cumulusWind[1]*60,1e-6),'zieht mit dem Wolkenwind');
    assert.equal(b[i].radius,c.radius);
  });
  for(const c of showerCells(98765,[400,-70]))
    assert.ok(Math.abs(c.x-400)<=showerPeriod/2&&Math.abs(c.y+70)<=showerPeriod/2,'in der Kopie des Feldes um den Ort');
  // After one period of the field along the wind the picture repeats.
  const lap=showerCells(showerPeriod/cumulusWind[0]);
  assert.ok(near(wrap(lap[0].x-showers[0].x),0,1e-6));
}
{ // No showers where it rains or snows everywhere, nor when switched off.
  assert.equal(showersOn('day'),1);assert.equal(showersOn('night'),1);
  assert.equal(showersOn('storm'),0,'im Gewitter keine Schauer');
  assert.equal(showersOn('snow'),0,'bei Schnee keine Schauer');
  assert.equal(showersOn('day',false),0,'abgeschaltet');
}

const map=makeShowerMap();
{ // The map: rain in every shower's middle at any time, dry land between them, a deck wider than the rain.
  assert.equal(map.size,showerMapSize);assert.equal(map.bytes.length,showerMapSize*showerMapSize*4);
  for(const t of [0,333.3,4000])for(const c of showerCells(t)){
    assert.ok(map.rain(c.x,c.y,t)>.95,'Regen in der Mitte des Schauers');
    assert.ok(map.wetness(c.x,c.y,t)>.97&&map.deck(c.x,c.y,t)>.99);
  }
  let rainy=0,dry=0,gleaming=0,decked=0;const n=map.size;
  for(let k=0;k<n*n;k++){
    const [r,g,b]=map.bytes.subarray(4*k,4*k+3);
    if(r>127)rainy++;if(g<3)dry++;if(g>90)gleaming++;if(b>127)decked++;
    assert.ok(b>=r-1,'die Wolkendecke reicht über den Regen hinaus');
    if(r>64)assert.ok(g>200,'wo es regnet, ist der Boden nass');
  }
  assert.ok(rainy/n/n>.03&&rainy/n/n<.15,`es regnet auf ${(100*rainy/n/n).toFixed(1)} % der Fläche`);
  assert.ok(dry/n/n>.4,`trocken sind ${(100*dry/n/n).toFixed(0)} %`);
  assert.ok(gleaming/n/n>.1&&gleaming/n/n<.3,`deutlich nass sind ${(100*gleaming/n/n).toFixed(0)} %`);
  assert.ok(decked>rainy*1.3);
  // The same bake every time (reloads, the bench and the tests agree).
  assert.deepEqual(makeShowerMap().bytes,map.bytes);
}
{ // The wet trail at a fixed place: no rain before the shower, soaked in it, then drying like a
  // road after rain (time constant dryingTime), dry again after some minutes.
  const [x,y]=[places[0].x,places[0].y],pass=map.passage(x,y);
  assert.ok(pass&&pass.leave-pass.enter>60,'der erste Schauer überquert Puerto Sol');
  assert.ok(map.rain(x,y,pass.enter-40)<.02&&map.wetness(x,y,pass.enter-40)<.1,'vor dem Schauer kein Regen, höchstens der Rest einer alten Spur');
  assert.ok(map.wetness(x,y,pass.middle)>.98,'im Schauer nass');
  // The ground stops being soaked a few seconds after the rain thins out: within 15 s of `leave`.
  assert.ok(Math.abs(trailWetness(dryingTime)-Math.exp(-1))<.08,'trocknet mit der Zeitkonstante der Straßen nach einem Gewitter');
  const left=trailWetness;
  let last=1;
  for(const after of [30,60,120,180,300]){
    const w=map.wetness(x,y,pass.leave+after);
    assert.ok(w<=left(after-15)+.03&&w>=left(after+5)-.03,`${after} s nach dem Schauer: Nässe ${w.toFixed(2)}, erwartet etwa ${left(after).toFixed(2)}`);
    assert.ok(w<last,'trocknet stetig');last=w;
  }
  assert.ok(map.wetness(x,y,pass.leave+60)>.55,'eine Minute danach glänzt die Straße noch');
  assert.ok(map.wetness(x,y,pass.leave+425)<.01,'nach sieben Minuten trocken');
  assert.equal(map.rain(x,y,pass.leave+60)<.02,true,'der Regen ist weitergezogen');
}
{ // The trail in space: behind the shower along its track, not ahead of it and not beside it.
  const c=showers[0],at=(s,d)=>[c.x+along[0]*s-along[1]*d,c.y+along[1]*s+along[0]*d];
  const behind=map.wetness(...at(-c.radius-150,0)),further=map.wetness(...at(-c.radius-450,0));
  assert.ok(behind>.45&&behind<.75,`150 m hinter dem Schauer ${behind.toFixed(2)}`);
  assert.ok(further>.1&&further<behind-.25,`450 m dahinter ${further.toFixed(2)}`);
  assert.ok(map.wetness(...at(c.radius+150,0))<.02,'vor dem Schauer trocken');
  assert.ok(map.wetness(...at(-c.radius-150,c.radius+140))<.02,'neben der Spur trocken');
}
{ // The feed for the shaders: where the map lies, even when the clouds are disabled.
  const feed=makeShowerFeed(),place=feed.place(1234.5,1);
  assert.ok(place[0]>=-.5&&place[0]<.5&&place[1]>=-.5&&place[1]<.5&&near(place[2],1/showerPeriod,1e-12)&&place[3]===1);
  // A shader reads the map at xy*z - offset: the shower's middle lands on its texel of time 0.
  const c=showerCells(1234.5)[0],u=c.x*place[2]-place[0],u0=showers[0].x/showerPeriod+.5;
  assert.ok(near(u-Math.floor(u),u0-Math.floor(u0),1e-6));
  assert.deepEqual(feed.place(1234.5,0),[...place.slice(0,3),0]);
}
{ // Rain can form anywhere. Coverage comes from the current weather map.
  const collect=()=>{const list=[];return {list,add(...v){list.push(v)}}};
  const a=collect(),b=collect(),made=addShowerSky(a);
  addShowerSky(b);
  assert.deepEqual(a.list,b.list);
  assert.equal(a.list.length,made.shafts+made.bases+made.rainbow);
  const shafts=a.list.filter(v=>v[12]===M.showerShaft),bases=a.list.filter(v=>v[12]===M.rainCloud);
  const bow=a.list.filter(v=>v[12]===M.rainbow);
  assert.equal(shafts.length,2*bases.length);
  assert.ok(bases.length>0&&bases.some(v=>!map.rain(v[0],v[1])));
  for(const [i,base] of bases.entries()){
    const stem=shafts[i*2];
    assert.deepEqual(stem.slice(0,2),base.slice(0,2));
    assert.ok(stem[2]<base[2]&&base[2]===showerDeck);
  }
  assert.equal(bow.length,made.rainbow);
  // Every splat of the bow stands rainbowAngle (and a little) off the +z axis it is built round.
  for(const v of bow){
    const angle=Math.acos(v[2]/Math.hypot(v[0],v[1],v[2]))*180/Math.PI;
    assert.ok(angle>rainbowAngle-2&&angle<rainbowAngle+.5);
  }
}
{ // Only liquid precipitation triggers drops, even at a tile boundary.
  const air=makeWaterAir(tsunamiGrid),{x0,y0,dx}=tsunamiGrid;
  const edge=x0+(airTileSide-.5)*dx;
  // The eastern and northern edge tiles have fewer samples.
  for(const t of air.tiles){air.cloud[t]+=.00999;air.vapour[t]+=.023}
  air.advance(1,{});
  assert.ok(air.cover[0]>.83);
  assert.equal(rainNear(air,x0,y0),0);
  air.cloud.fill(0);air.vapour.fill(0);
  air.advance(.5,{showers:x=>Number(x<edge)});
  assert.ok(near(rainNear(air,edge-.01,y0),12/36,.0001));
  assert.equal(rainNear(air,edge,y0),0);
  assert.ok(rainNear(air,edge+20,y0,53)>0);
  assert.equal(rainNear(air,x0-1,y0),0);
  air.cloud.fill(1);
  air.advance(1,{});
  assert.ok(rainNear(air,x0,y0)>0);
  air.advance(1,{snow:true});
  assert.equal(rainNear(air,x0,y0),0);
  air.advance(1,{storm:true});
  assert.equal(rainNear(air,x0,y0),1);
  air.advance(1,{clear:true});
  assert.equal(rainNear(air,x0,y0),0);
}
{ // The shaders: one map for rain, wetness and deck; the near rain is gated per drop; the wet
  // ground, the haze and the light shafts read the showers.
  assert.match(showerShader,/vec4 showerAt\(vec2 xy\)/);
  // Incoming shower fronts and condensate from the local water cycle.
  assert.match(rainShader,/bool flakes=snow\.z>\.5/);
  assert.match(rainShader,/opacity\*=fallingRain\(at\.xy\)/);
  assert.match(rainShader,/rainBase\(at\.xy/);
  assert.doesNotMatch(hazeShader,/hazeCloudFloor|rain\s*\+=|float veil=/,'no second rain curtain clipped at the sky');
  assert.ok(near(showerRainWind[0]*cumulusWind[1]-showerRainWind[1]*cumulusWind[0],0,.01),'der Schauerregen fällt mit dem Wolkenwind');
  assert.match(showerShader,/fixedWet\+localGain\*column\.g/);
  assert.match(sceneLight,/surfaceWetness\(showerAt\(world\.xy\),localSnow,litSwitch\.z,litLevel\.w\)/);
  assert.match(hazeShader,/uniform vec4 hazeShowers;/);
  assert.match(godrayVisibility,/uniform vec4 showers;/);
}
console.log(`showers ok (${showers.length} Schauer, Durchmesser ${showers.map(c=>Math.round(2*c.radius)).join(', ')} m)`);
