import assert from 'node:assert/strict';
import {materials,M} from '../src/materials.js';
// The numbers stored in existing generators must not move.
const fixed={plain:0,tailLampLens:1,brakeGlow:4,trafficTailLamp:6,grass:8,asphalt:11,carPaint:12,sideGlass:14,ground:17,
  solidRock:32,sunDisc:34,cirrus:37,waterfallRivulet:40,waterfallSheet:42,mesaFar:43,sandstoneDetail:44,graniteDetail:48,
  valleyTerrain:49,seaWater:58,mountainRoadPaint:67,pineCrown:70,oliveCrown:73,stormCloud:80,lightningBolt:82,
  lightningBolt2:84,rainDrop:85,star:86,windowGlass:89,streetlampGlow:90,beaconLamp:93,beaconHalo:95,trafficHeadlamp:96,
  foliageMass:100,nearFoliage:102,duneSand:104,cornDetail:107};
for(const [name,number] of Object.entries(fixed))assert.equal(M[name],number,name);
assert.equal(materials.count,108);
assert.equal(materials.name(103),undefined);
assert.ok(materials.glsl().includes('const int M_carPaint=12;\n'));
console.log('materials ok');
