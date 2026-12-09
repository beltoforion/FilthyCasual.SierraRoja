// The clouds as a layer of the world (engine/pipeline.js mode 'layer', render.js stage 'clouds'):
// placed at a fixed height over the floor of the clouds, softly depth-tested against the land
// near and far, hazed by their own distance, in one order on the ground and in the air.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fakeGl} from './fake-gl.mjs';
import {makePipeline,composite} from '../src/engine/pipeline.js';
import {buildSplatShader,passes} from '../src/engine/splat-shader.js';
import {makeCloudFloor,cloudFloorSpan} from '../src/cloud-floor.js';
import {makeShowerFeed,showerDeck} from '../src/showers.js';
import {makeCourse} from '../src/world.js';

const source=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');

{ // The layer comes after the volume, group by group, each after the scene's depth is known.
  const stages=[{name:'sky',mode:'backdrop'},{name:'floor',mode:'depth'},{name:'clouds',mode:'layer',half:true}];
  const family={release(){},uniform1i(){}},gl=fakeGl(),pipeline=makePipeline(gl,{stages,family,noTimer:true});
  const drawn=[];
  pipeline.render({width:8,height:4,clear:[0,0,0],now:0,volume:[{id:'v'}],
    content:{sky:[{pass:0,batches:[{id:'dome'}]}],floor:[{pass:4,batches:[{id:'land'}]}],
      clouds:[{pass:passes.layer,batches:[{id:'cumulus'}]},{pass:passes.layer,batches:[{id:'rain'}]}]},
    draw:(b,pass)=>drawn.push(b.id+':'+pass),post:{}});
  assert.deepEqual(drawn,['dome:0','land:4','v:1','v:2','cumulus:7','rain:7'],
    'die Wolken kommen nach dem Land und dem Volumen, nicht als Kulisse davor');
  assert.equal(pipeline.passNames.includes('clouds'),true,'die Wolkenschicht ist ein eigener Durchgang');
  // Two depth passes for the layer (one per group) and the composite.
  assert.equal(gl.calls.filter(c=>c[0]==='drawArrays').length,3,'vor jeder Gruppe die Tiefe der Szene, dann das Composite');
}
{ // Without float buffers there is no layer: the game paints its clouds with the sky.
  const stages=[{name:'clouds',mode:'layer'}];
  const gl=fakeGl({extensions:new Set()}),pipeline=makePipeline(gl,{stages,family:{release(){}},noTimer:true});
  const drawn=[];
  pipeline.render({width:8,height:4,clear:[0,0,0],now:0,volume:[],content:{clouds:[{pass:7,batches:[{id:'c'}]}]},draw:b=>drawn.push(b.id)});
  assert.deepEqual(drawn,[],'ohne Float-Puffer keine Wolkenschicht');
}
{ // The splat shader fades a layer splat out before the surface in front of it, over its own size.
  const {fragment}=buildSplatShader({});
  assert.match(fragment,/alpha\*=smoothstep\(0\.,layerSoft,scene\.r-depth\)/,'weich ausgeblendet vor dem Land, nicht hart abgeschnitten');
  assert.match(fragment,/1\.-scene\.b\*smoothstep\(0\.,layerSoft,depth-scene\.g\)/,'hinter den Wolken gedämpft nach ihrer Deckung, ohne Schwelle');
  // The composite hazes the layer by its own depth, not by the depth of the land behind it.
  const glsl=composite({});
  assert.match(glsl,/float far=cover\.r\/max\(cover\.g/,'die Schicht kennt ihre eigene Tiefe');
  assert.match(glsl,/aerialPerspective\(cameraEye,normalize\(sight\),far\*length\(sight\)/,'Dunst nach der Entfernung der Wolke');
}
{ // The game: one order on the ground and in the air, no exceptions that follow the eye.
  const render=source('render.js');
  for(const gone of ['skyPart','cloudRise','airLand','skyLate','lowClouds','farView.z'])
    assert.ok(!render.includes(gone),`kein Sonderweg mehr: ${gone}`);
  assert.match(render,/\{name:'clouds',mode:'layer'/,'die Wolken sind die Schicht nach dem Volumen');
  assert.match(render,/p\.z=cloudAltitude\(p\.xy\+eye\.xy,p\.z\)-eye\.z;/,'Wolken stehen in fester Höhe über ihrem Ort');
  assert.ok(!/cloudRise|CloudRise/.test(source('godrays.js')),'auch die Wolkenschatten steigen nicht mit dem Auge');
  assert.match(source('world.js'),/sky\.dome=sky\.count;/,'die Kuppel und die Wolken sind getrennt gezählt');
}
{ // The floor of the clouds: a property of the place, smooth, the sea its own floor.
  const route=makeCourse(),floor=makeCloudFloor(route);
  let high=null,steep=0;
  for(let x=-5000;x<=2000;x+=250)for(let y=-3000;y<=3500;y+=250){
    const f=floor.at(x,y);
    assert.ok(f>=0,'der Boden der Wolken liegt nie unter dem Meer');
    if(!high||f>high[2])high=[x,y,f];
    steep=Math.max(steep,Math.abs(floor.at(x+100,y)-f),Math.abs(floor.at(x,y+100)-f));
  }
  assert.ok(high[2]>60,`über dem Hochland heben sich die Wolken (${high[2].toFixed(0)} m)`);
  assert.ok(steep<20,`glatt: höchstens ${steep.toFixed(1)} m auf 100 m`);
  assert.ok(floor.at(cloudFloorSpan,0)<1,'über dem offenen Meer bleibt er auf Meereshöhe');
  assert.equal(floor.at(-1559.5,-611),makeCloudFloor(route).at(-1559.5,-611),'derselbe Ort, dieselbe Höhe');
  // The lowest clouds (75 m over the floor) pass over the volcano's cone (170 m), the mist
  // (low floor) lies on the plain below it.
  assert.ok(floor.at(-840,240)+75>185,`die tiefsten Wolken ziehen über den Vulkan (${(floor.at(-840,240)+75).toFixed(0)} m)`);
  assert.ok(floor.low(-840,240)<floor.at(-840,240)-40,'der Nebel liegt tiefer als die Wolken über dem Vulkan');
}
{ // An eye that has climbed over a shower's deck is out of its rain and its shade.
  const feed=makeShowerFeed(),sun=[0,.6,.8];
  // The first shower crosses some place at some time: look for rain under it.
  let at=null;
  for(let x=-1300;x<1300&&!at;x+=20)for(let y=-1300;y<1300&&!at;y+=20)if(feed.map.rain(x,y,0)>.5)at=[x,y];
  assert.ok(at,'ein Schauer im Feld');
  const below=feed.at([at[0],at[1],20],sun,0,1,10),above=feed.at([at[0],at[1],10+showerDeck+200],sun,0,1,10);
  assert.ok(below[0]>.3,'darunter regnet es');
  assert.deepEqual(above,[0,0,0,0],'über der Wolkendecke regnet es nicht');
}
console.log('clouds ok');
