// The box primitive: how a splat is marked as a box, the builders' helpers, and the
// shader paths that draw it (colour, depth, sun view) and let it fall.
import assert from 'node:assert/strict';
import {Cloud,rgb} from '../src/cloud.js';
import {packSplat,boxType,boxOpacity,isBox,recordFloats} from '../src/engine/splat-format.js';
import {buildSplatShader} from '../src/engine/splat-shader.js';
import {primitiveShader,primitiveModes,primitiveUniform} from '../src/primitive.js';
import {impactShader} from '../src/meteor.js';
import {addBoxHouse} from '../src/box-demo.js';
import {random} from '../src/cloud.js';

const near=(a,b,eps=1e-4)=>Math.abs(a-b)<eps;
const rotate=([w,x,y,z],v)=>{
  // v + 2 q.xyz × (q.xyz × v + w v), as rotateQ in the shader.
  const c=[y*v[2]-z*v[1]+w*v[0],z*v[0]-x*v[2]+w*v[1],x*v[1]-y*v[0]+w*v[2]];
  return [v[0]+2*(y*c[2]-z*c[1]),v[1]+2*(z*c[0]-x*c[2]),v[2]+2*(x*c[1]-y*c[0])];
};
const record=(cloud,n,type=0)=>{const r=new Float32Array(recordFloats);packSplat(r,0,cloud.data,n,type);return r};
const axes=r=>[[1,0,0],[0,1,0],[0,0,1]].map(v=>rotate([r[8],r[9],r[10],r[11]],v));
const along=(a,b)=>Math.abs(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]);

{ // Marking: an authored box carries boxOpacity; its record is opaque and of the box type.
  const cloud=new Cloud(8),grey=rgb('808080');
  cloud.add(0,0,0,1,1,1,grey,0,.98,8,0,0,7);
  cloud.box([1,2,3],[.5,.25,.125],.3,grey,{material:7,layer:12});
  assert.equal(isBox(cloud.data,0),false);assert.equal(isBox(cloud.data,1),true);
  assert.equal(cloud.data[15+10],boxOpacity);assert.equal(cloud.data[15+11],12);assert.equal(cloud.data[15+14],7);
  const soft=record(cloud,0),hard=record(cloud,1);
  assert.equal(soft[7],0,'ein weicher Splat behält seinen Typ');assert.ok(near(soft[3],.98));
  assert.equal(hard[7],boxType);assert.equal(hard[3],1,'ein Quader ist deckend');
  assert.deepEqual([...hard.slice(4,7)].map(v=>+v.toFixed(4)),[.5,.25,.125],'halbe Kantenlängen unverändert');
  assert.equal(hard[15],7,'Material bleibt');
  // Only plain splats (type 0) become boxes; a vehicle's types stay (its wheels are numbered by them).
  assert.equal(record(cloud,1,1)[7],1);assert.equal(record(cloud,1,1)[3],1);
  // The yaw: the box's x axis points to cos, sin.
  const [x]=axes(hard);
  assert.ok(near(x[0],Math.cos(.3))&&near(x[1],Math.sin(.3))&&near(x[2],0));
  // Degenerate sizes keep a minimum, so that the box's frame can be inverted.
  cloud.box([0,0,0],[1,0,0],0,grey);
  assert.ok(cloud.data[2*15+4]>0&&cloud.data[2*15+5]>0);
}
{ // Free orientation from two axes: the record's frame has exactly those axes (up to sign).
  const cloud=new Cloud(8),c=[.5,.5,.5];
  const unit=v=>{const l=Math.hypot(...v);return v.map(a=>a/l)};
  const cases=[[[1,0,0],[0,0,1]],[[0,1,0],[1,0,0]],[[1,1,0],[0,0,-1]],[[1,2,3],[3,0,-1]],[[0,0,1],[0,1,0]],[[2,-1,.5],[.5,1,0]]];
  cases.forEach(([X,Z],n)=>{
    cloud.box([0,0,0],[1,2,3],{x:X,z:Z},c);
    const [x,,z]=axes(record(cloud,n));
    assert.ok(along(x,unit(X))>.9999,`x-Achse ${n}: ${x} statt ${unit(X)}`);
    assert.ok(along(z,unit(Z))>.9999,`z-Achse ${n}: ${z} statt ${unit(Z)}`);
  });
}
{ // The conveniences: an upright box over a footprint, a wall between two points, a beam.
  const cloud=new Cloud(8),c=[.5,.5,.5],d=cloud.data;
  cloud.boxUpright(10,20,1,4,.5,3,2,c);
  assert.deepEqual([...d.slice(0,6)].map(v=>+v.toFixed(4)),[10,20,2.5,3,2,1.5]);assert.ok(near(d[9],.5));
  cloud.boxWall([0,0],[0,6],0,3,.3,c);
  assert.deepEqual([...d.slice(15,21)].map(v=>+v.toFixed(4)),[0,3,1.5,3,.15,1.5]);assert.ok(near(d[15+9],Math.PI/2));
  cloud.boxBeam([0,0,0],[4,0,3],.2,.1,c);
  const r=record(cloud,2),[x,y,z]=axes(r);
  assert.deepEqual([...r.slice(4,7)].map(v=>+v.toFixed(4)),[2.5,.1,.05]);
  assert.ok(along(x,[.8,0,.6])>.9999&&along(y,[0,1,0])>.9999&&along(z,[-.6,0,.8])>.9999);
  cloud.boxBeam([1,1,0],[1,1,2],.2,.1,c);
  assert.ok(along(axes(record(cloud,3))[0],[0,0,1])>.9999,'ein senkrechter Pfosten');
}
{ // The demonstration house is all boxes, a few hundred at most.
  const cloud=new Cloud(64);
  addBoxHouse(cloud,[0,0],.4,random(5));
  assert.ok(cloud.count>60&&cloud.count<260,`Haus aus ${cloud.count} Quadern`);
  for(let n=0;n<cloud.count;n++)assert.ok(isBox(cloud.data,n));
}
{ // The shader: the box type switches the hard path on in every program, the sun view included.
  const {vertex,fragment}=buildSplatShader({shape:'/*shape*/',shapeTint:'/*shapeTint*/'});
  assert.ok(vertex.includes(`bool box=!gaussOnly&&s.w==${boxType}.;`));
  // gaussOnly (a compile-time switch of the batches without boxes) leaves no shape in the program.
  assert.ok(vertex.includes('if(gaussOnly)shape=0;')&&vertex.indexOf('if(gaussOnly)shape=0;')>vertex.indexOf('/*shape*/'));
  assert.equal(fragment.split('if(!gaussOnly&&exact>2){').length,3,'beide Formzweige des Fragmentshaders hängen am Schalter');
  assert.ok(vertex.includes('int shape=box?1:0;'),'ein Quader ist ohne Zutun des Spiels eine harte Form');
  assert.ok(vertex.indexOf('/*shape*/')>vertex.indexOf('int shape=box?1:0;'));
  assert.ok(!vertex.includes('if(pass==6)shape=0;'),'Quader werfen ihren Schatten als Quader');
  assert.ok(vertex.includes('if(pass==6&&shape>0){'),'eigener Weg in der Sonnenansicht');
  assert.ok(vertex.includes('if(!box)s.xyz*=splatStyle.y;'),'die Splatgröße des Stils gilt nicht für Quader');
  assert.ok(vertex.includes('if(area<1.)'),'kleiner als ein Pixel: als Pixel mit seinem Anteil');
  assert.ok(fragment.includes('if(exact==3){')&&fragment.includes('bool sun=pass==6;'));
  assert.ok(fragment.includes('/*shapeTint*/')&&fragment.includes('faceValue=dot(shapeFrame.xyz,weights)'));
  assert.ok(fragment.includes('if(exact>2&&pass==1)bias=0.;'),'wahre Tiefe ohne Zuschlag');
  assert.ok(fragment.includes('exact>2?viewDepth+depth'),'Tiefe der Fläche in der Lichtkarte');
}
{ // The game's side: faces lit by their own normals, snow on level faces, shadows per pixel, the fall.
  assert.ok(primitiveShader.shape.includes('if(box){')&&primitiveShader.light.includes('boxTones('));
  assert.ok(primitiveShader.declarations.includes('boxSnowOn')&&primitiveShader.fragmentDeclarations.includes('boxGrain'));
  assert.ok(primitiveShader.shapeTint.includes('shapeSunShadow('));
  assert.ok(impactShader.includes(`if(s.w==${boxType}.){`),'ein Quader fällt als Platte, nicht als Krümel');
  const render=(await import('node:fs')).readFileSync(new URL('../src/render.js',import.meta.url),'utf8');
  assert.ok(render.includes('if(box)normal=boxFacing;')&&render.includes('||box)&&shadowing.y>.5'));
  // The comparison switch: the default is the Gaussian, and it changes nothing.
  assert.equal(primitiveModes[0],'gauss');
  assert.equal(primitiveUniform({})[0],0);assert.equal(primitiveUniform({primitive:'box'})[0],1);assert.equal(primitiveUniform({primitive:'hard'})[0],2);
}
console.log('box-primitive ok');
