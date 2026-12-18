// Splatdrive's materials. A splat stores its material's number; the shader
// tests it as M_<name>. The numbers are fixed by this order because the
// generators still write them as numbers, and some tests rely on the order
// (see the notes); null marks a number without a material.
import {makeMaterials} from './engine/materials.js';

const names=new Array(108).fill(null);
const set=(first,...list)=>list.forEach((name,i)=>{names[first+i]=name});
set(0,'plain',               // no material; becomes `ground` on the ground layers 3–7
  'tailLampLens','headlampReflector','headlampBeam','brakeGlow',   // player car lamps
  'trafficPaint','trafficTailLamp',
  'mistBank','grass',        // thick, drifting or swaying
  'farStandIn',              // coarse stand-in shown only at a distance
  'roadVerge','asphalt',
  'carPaint','screenGlass','sideGlass',     // tested as one range
  'leafSpray','coniferMass','ground');
set(18,'wheelDust');         // dust, smoke, clods and snow thrown up by the wheels
set(19,'inlandWater');       // retired surface ID, kept for existing material tables
set(20,'landmarkFar');       // coarse far copy of a landmark, faded in from 430 m and drawn up to 1600 m (suspension-bridge.js)
set(21,'looseLeaf','loosePetal','looseStraw','looseStone');
set(25,'riftWall');
// Dynamic particles. Airborne debris and veils manage their own distance fade.
set(26,'wakeFoam','wakeSpray','meteorFire','airDebris','smokeVeil','flameVeil');
set(32,'solidRock');
// Sky content: everything from sunDisc upwards on a sky splat is special.
set(34,'sunDisc','sunShaft','cumulus','cirrus');    // sunShaft carries its drop as a fraction
set(38,'showerShaft',        // rain hanging under a shower, drifting with the cumulus (showers.js)
  'rainbow');                // the arc opposite the sun, shown against a shower's rain
set(40,'waterfallRivulet','waterfallSpray','waterfallSheet',   // one range; the first two carry a fraction
  'mesaFar','sandstoneDetail');
set(48,'graniteDetail','valleyTerrain');
set(52,'harbour');            // moved by the shader (harbour.js); the fraction holds a kind (afloat, mirror image, surf) and its payload
set(58,'seaWater',            // retired surface and foam IDs (58–60)
  'surfFoam','seaFoam',
  'cliffSurf',                // surf against the sea cliffs; its fraction holds kind and seed (cliffs.js)
  'pondWater','pondRipple');  // still pools (pond-water.js); fractions: the pool's number / 16, a ripple's seed
set(64,'drawbridge',          // turned about its hinge by the shader (castle.js)
  'drawbridgeChain',          // carries its share of the chain's length as a fraction
  'moatWater');               // the castle moat; the fraction holds the distance to the far bank
set(67,'mountainRoadPaint',
  'masonryBed',               // the castle's mortar bed behind its stones: little say in the colour (castle.js)
  'masonryStone');            // a castle stone, a rounded rectangle; the fraction sets its corners
set(70,'pineCrown','pineTuft','oliveLeaf','oliveCrown');       // one range; olive from oliveLeaf upwards
// Weather in the sky: stormCloud to the last bolt form one range.
set(80,'rainCloud','stormCloud','lightningBolt','lightningBolt1','lightningBolt2','rainDrop','star',
  'streetlampBulb','windowGlassFar','windowGlass','streetlampGlow',
  'officeGlassFar','officeGlass');   // reflective curtain walls; the fraction picks the tint
set(93,'beaconLamp','beaconBeam','beaconHalo',                 // one range; beaconBeam carries its range as a fraction
  'trafficHeadlamp','aviationLight');   // red obstruction lamps on the towers
set(98,'houseRoom');          // everything inside a house; the fraction says how its room is lit (buildings/house-shader.js)
set(100,'foliageMass','barkGrain','nearFoliage','shrubBranch');
set(104,'duneSand',          // also given to every third bark furrow in foliage.js
  'cornCrown','cornPlant','cornDetail');

// Groups the shader asks for by what the materials are, one definition for every effect.
const groups=`
bool isParticle(int m){return m==M_wheelDust||(m>=M_wakeFoam&&m<=M_flameVeil);}
bool distantParticle(int m){return m>=M_airDebris&&m<=M_flameVeil;}
bool waterParticle(int m){return m==M_wakeFoam||m==M_wakeSpray;}
bool glowingParticle(int m){return m==M_meteorFire||m==M_flameVeil;}
// No ground: the surfaces of water (sea, surf and foam, the inland waters, pools, the moat,
// the falls) and what only flies (wheel dust and smoke, mist banks, rain). What changes the
// ground (meteor craters, lava, fire: meteor.js, lava-shader.js, fire-shader.js) leaves it.
bool noGround(int m){
  return m==M_seaWater||m==M_seaFoam||m==M_surfFoam||m==M_cliffSurf||m==M_pondWater||m==M_pondRipple
    ||m==M_moatWater||m==M_inlandWater||(m>=M_waterfallRivulet&&m<=M_waterfallSheet)
    ||isParticle(m)||m==M_mistBank||m==M_rainDrop;
}
`;
const named=makeMaterials(names);
export const materials={...named,glsl:()=>named.glsl()+groups};
export const M=materials.id;
