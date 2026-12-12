// Light by the time of day (lighting.js) and the frame's finish: haze in the composite,
// bloom, tone curve and grade (engine/post.js).
import assert from 'node:assert/strict';
import {sunColour,skyIrradiance,clearSky,makeLighting,lightingShader,hazeShader,skyDomeShader,noonElevation} from '../src/lighting.js';
import {makePipeline} from '../src/engine/pipeline.js';
import {fakeGl} from './fake-gl.mjs';

const near=(a,b,eps=.02)=>a.every((v,i)=>Math.abs(v-b[i])<eps);
{ // Sunlight: white at the default sun, redder and weaker the lower it stands, gone below the horizon.
  assert.ok(near(sunColour(noonElevation),[1,.97,.92],.001),'Mittagssonne ist die Bezugsfarbe');
  const low=sunColour(5);
  assert.ok(low[0]>low[1]&&low[1]>low[2],'tiefe Sonne ist rot');
  assert.ok(low[2]<.4,'tiefe Sonne verliert ihr Blau');
  assert.ok(sunColour(-5).every(v=>v===0),'unter dem Horizont kein Sonnenlicht');
  assert.ok(skyIrradiance(-4)[2]<skyIrradiance(40)[2],'der Himmel wird in der Dämmerung dunkler');
}
{ // The sky dome: the generator's sky at the default sun, a warm horizon at dusk, continuous in between.
  const noon=clearSky(50);
  assert.ok(near(noon.horizon,[.808,.847,.863],.001)&&near(noon.zenith,[.396,.580,.729],.001));
  const dusk=clearSky(1);
  assert.ok(dusk.horizon[0]>dusk.horizon[2]&&dusk.glow[3]>.3,'Abendrot am Horizont');
  for(let e=-6;e<90;e+=.25){
    const a=clearSky(e),b=clearSky(e+.25);
    assert.ok(near(a.zenith,b.zenith,.03)&&near(a.horizon,b.horizon,.05),`Himmel springt bei ${e}°`);
  }
}
{ // Per frame: switches, the one haze for the composite by day and night, the grade per weather.
  const settings={sunAzimuth:290,sunElevation:40,realism:{grade:1,bloom:1,skylight:1,aerial:1,wet:1},wetness:null};
  const lighting=makeLighting();
  const day=lighting.update(settings,{});
  assert.deepEqual(day.switches,[1,1,0,1]);
  assert.equal(day.atmosphere.hazeLevel.length,4);
  assert.ok(day.atmosphere.hazeLevel[2]>day.atmosphere.hazeLevel[0],'Blau wird zuerst gestreut');
  const night=lighting.update(settings,{night:true});
  assert.ok(night.atmosphere,'auch nachts derselbe Dunst im Composite');
  assert.equal(night.switches[1],1);
  assert.deepEqual(night.atmosphere.hazeLevel,day.atmosphere.hazeLevel,'nachts dieselbe Dichte, nur dunkler gefärbt');
  assert.ok(night.grading[0]<day.grading[0],'nachts drückt die Kurve die Schatten kaum');
  const off=makeLighting().update({...settings,realism:{}},{});
  assert.deepEqual(off.switches,[0,0,0,0]);assert.equal(off.atmosphere,null);
  const evening=lighting.update({...settings,sunElevation:6},{});
  assert.ok(evening.haze[0]>day.haze[0],'tiefe Sonne: dichterer Dunst');
  assert.ok(evening.sunLight[2]<evening.sunLight[0]*.6,'Abendsonne ist warm');
}
{ // Time and weather are independent. Low cloud decks still change brightness with the sun.
  for(const sky of [{storm:true},{snowing:true}]){
    const light=makeLighting();
    const at=(sunElevation,night=false)=>light.update({sunAzimuth:90,sunElevation,realism:{aerial:1}},{...sky,night});
    const day=at(50),morning=at(12),evening=at(4),night=at(50,true);
    assert.ok(day.levels[0]>morning.levels[0]&&morning.levels[0]>evening.levels[0]);
    assert.ok(day.zenith[0]>morning.zenith[0]&&morning.zenith[0]>evening.zenith[0]&&evening.zenith[0]>night.zenith[0]);
    assert.deepEqual(day.atmosphere.hazeMurk,night.atmosphere.hazeMurk);
    assert.deepEqual(at(50).zenith,day.zenith);
  }
}
{ // Wet roads: rain wets them within seconds, they dry over minutes; the bench may fix the value.
  const settings={sunAzimuth:290,sunElevation:40,realism:{wet:1},wetness:null};
  const lighting=makeLighting();
  for(let t=0;t<20;t++)lighting.update(settings,{storm:true},1);
  assert.ok(lighting.wetness>.9,'nach 20 s Regen nass');
  for(let t=0;t<60;t++)lighting.update(settings,{},1);
  assert.ok(lighting.wetness>.6&&lighting.wetness<.9,'eine Minute danach noch feucht');
  for(let t=0;t<900;t++)lighting.update(settings,{},1);
  assert.ok(lighting.wetness<.01,'nach einer Viertelstunde trocken');
  assert.equal(lighting.update({...settings,wetness:.4},{}).switches[2],.4);
}
{ // Hook points for the shadow and occlusion terms and the backlight of leaves start neutral.
  assert.match(lightingShader,/float sunShadow=0\.;/);
  assert.match(lightingShader,/float skyOcclusion=1\.;/);
  assert.match(lightingShader,/float foliageBacklight=1\.;/);
  assert.ok(lightingShader.includes(skyDomeShader)&&hazeShader.includes(skyDomeShader),'eine Himmelsfunktion für Himmel und Dunst');
  assert.match(hazeShader,/void aerialPerspective\(vec3 eye,vec3 ray,float distance,out vec3 transmittance,out vec3 inscatter\)/);
  for(const glsl of [lightingShader,hazeShader])assert.ok(!glsl.includes('`')&&!glsl.includes('${'),'nichts Unaufgelöstes im GLSL');
}
{ // The composite takes the atmosphere hook and its uniforms; the post chain runs at fixed size.
  const gl=fakeGl(),family={release(){}};
  const pipeline=makePipeline(gl,{stages:[],family,noTimer:true,atmosphere:hazeShader});
  const sources=gl.calls.filter(c=>c[0]==='shaderSource').map(c=>c[2]);
  const composite=sources.find(s=>s.includes('aerialPerspective(cameraEye'));
  assert.ok(composite&&composite.includes('uniform vec4 hazeLevel;'),'der Dunst sitzt im Composite');
  assert.match(composite,/c=mix\(volumeColour\*frontT\+frontIn,stageColour\*backT\+backIn,transmission\);/,'Volumen und Stufen je nach eigener Tiefe gedunstet, Einstreuung getrennt');
  const camera={eye:[0,0,2],right:[1,0,0],up:[0,0,1],forward:[0,1,0]};
  const frame=post=>({width:64,height:32,clear:[0,0,0],content:{},volume:[],now:0,draw(){},post});
  const atmosphere={hazeSun:[0,.6,.8],hazeLevel:[.0018,.0022,.0027,260],skyZenith:[.4,.58,.73],skyHorizon:[.8,.85,.86],
    skyGlow:[0,0,0,0],skyAnti:[0,0,0,0],skyHalo:[1,1,1,.1]};
  const start=gl.calls.length;
  pipeline.render(frame({grade:1,bloom:.08,exposure:1,camera,focal:30,atmosphere}));
  const calls=gl.calls.slice(start);
  assert.ok(calls.some(c=>c[0]==='uniform4fv'&&c[1]==='hazeLevel'),'Dunst-Uniforms gesetzt');
  assert.ok(calls.some(c=>c[0]==='uniform4f'&&c[1]==='post'&&c[5]===1),'Dunst an');
  // Composite, bloom prefilter, four smaller levels down, four back up, the final screen.
  assert.equal(calls.filter(c=>c[0]==='drawArrays').length,11);
  const plain=gl.calls.length;
  pipeline.render(frame({grade:0,bloom:0,camera,focal:30,atmosphere:null}));
  const after=gl.calls.slice(plain);
  assert.equal(after.filter(c=>c[0]==='drawArrays').length,1,'ohne Kurve und Bloom nur der Composite');
  assert.ok(after.some(c=>c[0]==='uniform4f'&&c[1]==='post'&&c[5]===0),'Dunst aus');
}
console.log('Licht nach Tageszeit, Dunst im Composite, Bloom und Kurve geprüft');
