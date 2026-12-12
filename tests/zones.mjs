// The zone table behind the HUD and the maps: complete entries, known places
// in the expected zone, and a zone map with closed outlines and labelled areas.
import assert from 'node:assert/strict';
import {zones,zoneAt,zoneText,zoneRaster,zoneShapes} from '../src/zones.js';
import {biomes,biomeIndex} from '../src/biomes.js';
import {coastRoad,shoreline} from '../src/regions.js';
import {grid,divideDistance} from '../src/granite-valley.js';
import {valleyCoverage} from '../src/yosemite.js';

const keys=new Set(),names=new Set();
for(const z of zones){
  assert.ok(z.key&&z.name&&z.type,`Eintrag unvollständig: ${JSON.stringify(z)}`);
  assert.match(z.color,/^#[0-9a-f]{6}$/i,`Farbe von ${z.name}`);
  assert.equal(typeof z.test,'function',`Test von ${z.name}`);
  assert.ok(!keys.has(z.key)&&!names.has(z.name),`doppelt: ${z.name}`);
  keys.add(z.key);names.add(z.name);
}
for(const b of biomes)assert.ok(zones.some(z=>z.name===b.name&&z.type===b.type),`Biom ohne Zone: ${b.name}`);

// Open country stub: a fixed biome everywhere, or none (near the roads).
const wild=key=>({place:()=>key===null?null:key==='coast'?{name:'Costa Brava',type:'Coast'}:biomes[biomeIndex[key]]});
const expect=(x,y,name,wilds=wild(null))=>assert.equal(zoneAt(x,y,wilds).name,name,`${x}, ${y}`);
expect(417.75,-67,'Puerto Sol');
expect(-1300,-1000,'Valle del Granito');
// The watershed must have faded completely before the height texture ends.
function checkRim(i,j){
  const x=grid.x+i*grid.step,y=grid.y+j*grid.step;
  assert.ok(divideDistance(x,y)>0&&valleyCoverage(x,y)===0,`Abgeschnittener Berghang bei ${x},${y}`);
}
for(let i=0;i<grid.width;i++){checkRim(i,1);checkRim(i,grid.height-2)}
for(let j=0;j<grid.height;j++){checkRim(1,j);checkRim(grid.width-2,j)}
expect(coastRoad(55),55,'Costa Clara');
expect(shoreline(1500)-60,1500,'Costa Brava');
expect(240,40,'Vega Dorada');
expect(535.8,179.8,'Bosque de Arces Rojos');
expect(335,990,'Santuario de los Cerezos');
assert.equal(zoneText(240,40),'Vega Dorada · Corn');
assert.equal(zoneText(241,1.75),'Vega Dorada · Farmland');
expect(147,154,'Olivar Viejo');
expect(218.6,665.7,'Pinar Alto');
expect(407.7,-285.1,'Mar de Dunas');
expect(90.3,13.5,'Valle de las Mesas');
expect(309.3,-660.9,'Arco Rojo');
// Pine groves far from Pinar Alto stay pine forest whatever the climate map says.
expect(-1210,954,'Bosque de Pinos',wild('savanna'));
// Elsewhere the biome of the open country names the place; the red desert lines the roads.
for(const b of biomes)expect(-2600,600,b.name,wild(b.key));
expect(-2600,600,'Desierto Rojo',wild(null));
assert.equal(zoneText(-2600,600,wild('blossom')),'Valle de los Cerezos · Orchard');
// The HUD works before the open country exists.
assert.equal(zoneText(-2600,600),'Desierto Rojo · Desert');

// The zone map: closed outlines inside the rectangle, every zone that occurs has an area.
const raster=zoneRaster({x0:-400,y0:-800,x1:900,y1:900,cell:20},{place:(x,y)=>y>500?biomes[biomeIndex.blossom]:null});
assert.equal(raster.fill(10),false,'füllt zeilenweise');
raster.fill();
assert.ok(raster.done);
const {shapes,areas}=zoneShapes(raster);
const shown=new Set(shapes.map(s=>s.zone.name));
for(const name of ['Puerto Sol','Costa Clara','Vega Dorada','Pinar Alto','Mar de Dunas','Arco Rojo','Valle de los Cerezos','Desierto Rojo'])
  assert.ok(shown.has(name),`fehlt auf der Karte: ${name}`);
for(const {zone,rings} of shapes){
  assert.ok(rings.length>0,zone.name);
  for(const ring of rings)for(const [x,y] of ring)
    assert.ok(x>=-450&&x<=950&&y>=-850&&y<=950,`${zone.name}: Umriss außerhalb bei ${x}, ${y}`);
  assert.ok(areas.some(a=>a.zone===zone),`${zone.name} ohne Fläche`);
}
// The label point of an area lies in its zone.
for(const a of areas.filter(a=>a.cells>30))assert.equal(zoneAt(a.x,a.y,{place:(x,y)=>y>500?biomes[biomeIndex.blossom]:null}),a.zone,`${a.zone.name} bei ${a.x}, ${a.y}`);
console.log(`zones: ${zones.length} Zonen, ${shapes.length} auf der Testkarte, ${areas.length} Flächen`);
