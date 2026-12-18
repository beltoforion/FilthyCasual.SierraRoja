import assert from 'node:assert/strict';
import {materials,M} from '../src/materials.js';
// The numbers stored in existing generators must not move.
const fixed={plain:0,tailLampLens:1,headlampReflector:2,headlampBeam:3,brakeGlow:4,trafficPaint:5,trafficTailLamp:6,
  mistBank:7,grass:8,farStandIn:9,roadVerge:10,asphalt:11,carPaint:12,screenGlass:13,sideGlass:14,leafSpray:15,
  coniferMass:16,ground:17,wheelDust:18,inlandWater:19,landmarkFar:20,looseLeaf:21,loosePetal:22,looseStraw:23,looseStone:24,riftWall:25,
  wakeFoam:26,wakeSpray:27,meteorFire:28,airDebris:29,smokeVeil:30,flameVeil:31,solidRock:32,sunDisc:34,sunShaft:35,cumulus:36,cirrus:37,showerShaft:38,rainbow:39,waterfallRivulet:40,
  waterfallSpray:41,waterfallSheet:42,mesaFar:43,sandstoneDetail:44,graniteDetail:48,valleyTerrain:49,harbour:52,seaWater:58,surfFoam:59,seaFoam:60,cliffSurf:61,pondWater:62,pondRipple:63,
  drawbridge:64,drawbridgeChain:65,moatWater:66,mountainRoadPaint:67,masonryBed:68,masonryStone:69,pineCrown:70,pineTuft:71,oliveLeaf:72,oliveCrown:73,rainCloud:80,stormCloud:81,
  lightningBolt:82,lightningBolt1:83,lightningBolt2:84,rainDrop:85,star:86,streetlampBulb:87,windowGlassFar:88,
  windowGlass:89,streetlampGlow:90,officeGlassFar:91,officeGlass:92,beaconLamp:93,beaconBeam:94,beaconHalo:95,trafficHeadlamp:96,aviationLight:97,houseRoom:98,foliageMass:100,
  barkGrain:101,nearFoliage:102,shrubBranch:103,duneSand:104,cornCrown:105,cornPlant:106,cornDetail:107};
assert.deepEqual({...M},fixed,'jede Nummer ist festgehalten, keine kommt dazu');
for(const [name,number] of Object.entries(fixed))assert.equal(M[name],number,name);
assert.equal(materials.count,108);
assert.equal(materials.name(99),undefined);
assert.ok(materials.glsl().includes('const int M_carPaint=12;\n'));
console.log('materials ok');
