import {makeSkyBackground} from './sky-background.js';
import {makeGroundScatter} from './ground-scatter.js';
import {makeTerrainMesh} from './terrain-mesh.js';
import {treeModels,treeStorage,makeTreeLevels,treeRanges,treeBucket} from './tree-lod.js';
import {spanCapacity} from './road-crossings.js';
import {riftShader} from './rift.js';
import {makeFloodFeed,bedDeclarations,moveBed,rainNear} from './tsunami-render.js';
import {compactKey,compactSea,compactBasin,compactEvents,compactLight} from './compact-shaders.js';
import {makeSplatRenderer} from './engine/renderer.js';
import {materials,M} from './materials.js';
import {sphereVisible} from './engine/visibility.js';
import {landmarkLayer,landmarkReach} from './suspension-bridge.js';
import {prepareForestLife} from './plant-life.js';
import {makeWetland,wetlandLimit} from './wetland.js';
import {wildCell,wildLimits} from './wilds.js';
import {makeCellRing,makeCellGroups,groupBounds,keptRuns,sphereAround} from './engine/cells.js';
import {packSplat,boxType,isBox} from './engine/splat-format.js';
import {looseShader,looseTexels} from './loose-ground.js';
import {dustLimit} from './wheel-dust.js';
import {makeTrackWindow,trackCell,trackShader,trackFragmentShader,trackTexels} from './tracks.js';
import {impactShader} from './meteor.js';
import {healShader,healTimes} from './heal.js';
import {fireShader,makeFireFeed,fireUnit,fireGlowUnit} from './fire-shader.js';
import {lavaShader,lavaFragmentShader,makeLavaFeed,lavaUnit,lavaGlowUnit,riftUnit} from './lava-shader.js';
import {disasterLimit,makeDisasterView,disasterHaze} from './disaster-view.js';
import {eruptionPoolLimit} from './eruption-pool.js';
import {firePoolLimit} from './fire-pool.js';
import {assembleShader} from './assemble.js';
import {rankShadowCasters} from './engine/shadow-casters.js';
import {packInstance,instanceFloats,makeInstanceSelector} from './engine/instances.js';
import {nearbyTrafficLights,vehicleLightShader} from './vehicle-lighting.js';
import {grid as surveyGrid} from './granite-valley.js';
import {coverLevels,makeCoverTile} from './ground-cover.js';
import {writeWheelPoses} from './wheels.js';
import {officeLights,quayLights} from './night-scenery.js';
import {trafficReach,trafficBeams} from './traffic-cars.js';
import {lightning,rainInstances,rainShader} from './weather.js';
import {showerShader,makeShowerFeed,addShowerSky,showersOn,showerUnit,showerDeck} from './showers.js';
import {Cloud} from './cloud.js';
import {weatherPatches,airBatches,cirrusWind} from './atmosphere.js';
import {cityLighting,beaconPeriod,beaconLength} from './night-lights.js';
import {bakeWindowLight,windowLightShader} from './window-light.js';
import {houseShader,houseLightHook} from './buildings/house-shader.js';
import {lampMount,rallyLights,drivingLight} from './headlights.js';
import {carMorphShader,sportsPopupLamp,morphPivots,makeSpoiler} from './sports-car.js';
import {boatLamp,boatLines,boatLightShader} from './boat-form.js';
import {planeLines,planeName,planeHubShare} from './plane-form.js';
import {bindPlane} from './plane.js';
import {canonicalLeg} from './engine/morph.js';
import {bindSwarm} from './fast-travel.js';
import {makeGround,elevation,sunlight,groundLattice} from './world.js';
import {seaSurfaceShader,seaLightShader} from './sea.js';
import {cliffSurfShader} from './cliffs.js';
import {drawbridgeShader,moatWaterShader,masonryBedShader,masonryStoneVertex,masonryStoneFragment} from './castle.js';
import {harbourBasinShader,harbourShader,harbourLighting} from './harbour.js';
import {pondVertexShader,pondFragmentShader,makePondMirror} from './pond-water.js';
import {waterLevel,waterDepth} from './boat-physics.js';
import {makeSurface} from './water-grid.js';
import {lightingShader,hazeShader,makeLighting} from './lighting.js';
import {makeSupercell,supercellShader,supercellUniforms,gloomAt,gloomCentre,gloomInner,gloomFade,tornadoSite,cellHeights} from './supercell.js';
import {stormLand} from './storm-track.js';
import {makeSunMap,sunMapGLSL,sunMapUnits,sunCascades} from './engine/shadow-map.js';
import {makeTerrainShadow,terrainShadowGLSL,terrainShadowUnit} from './terrain-shadow.js';
import {connectSunShadow} from './sun-shadow.js';
import {makeGodrayFeed,godrayVisibility} from './godrays.js';
import {contentDetailShader} from './realism-detail.js';
import {makeFarCanopy,makeAirView,farReach} from './far-land.js';
import {makeCloudFloor,cloudFloorGLSL} from './cloud-floor.js';
import {shoreline} from './regions.js';
import {duneGrid,duneHeights} from './dunes.js';
import {primitiveShader} from './primitive.js';
import {due} from './engine/steps.js';

const sunVector='sunDirection';
const unit=v=>Math.min(1,Math.max(0,v));
// The game starts at medium. High remains the reference for the benchmark.
// Scale is relative to the normal capped drawing buffer, not the HUD. Both CPU
// selection and shader transitions use the same multiplier for detail distance.
export const qualityLevels={
  hoch:{scale:1,lod:1,tufts:10,grains:[[10,41,6],[34,13,0]],farTree:40,
    nearMap:sunCascades[0].size,occlusion:true,godrays:null,shafts:true,variation:true},
  mittel:{scale:.84,lod:1.55,tufts:7,grains:[[8,41,6],[24,13,0]],farTree:28,
    nearMap:1024,occlusion:false,godrays:{steps:10},shafts:true,variation:true},
  niedrig:{scale:.64,lod:2.6,tufts:4,grains:[],farTree:16,
    nearMap:0,occlusion:false,godrays:null,shafts:false,variation:false},
};
const shadowLimit=14;
const rockSamples=32;
const coverStarts=coverLevels.map((_,level)=>groundLattice.side**2+
  coverLevels.slice(0,level).reduce((sum,l)=>sum+64*l.side*l.side,0));
const groundGridShader=compact=>`
const int groundSide=${groundLattice.side};
const float groundStep=${groundLattice.step.toFixed(1)};
uniform vec2 groundOffset;
const ivec3 coverSides=ivec3(${coverLevels.map(l=>l.side)});
const ivec3 coverStarts=ivec3(${coverStarts});
const vec3 coverSteps=vec3(${coverLevels.map(l=>l.step.toFixed(1))});
ivec3 groundTexel(int index){
  int row=index/512;
  return ivec3(4*(index%512),row%cloudRows,row/cloudRows);
}
int coverIndex(ivec2 cell,int level){
  ivec2 tile=ivec2(floor(vec2(cell)*.125)),localCell=cell-tile*8;
  int side=coverSides[level];
  // GLSL's % is undefined for a negative operand, and a float division may
  // round an exact multiple of the side to the wrong ring. Bias the tile into
  // the positive range instead: there the integer remainder is exact.
  ivec2 slot=(tile+side*65536)%side;
  return 64*(slot.x+slot.y*side)+localCell.x+8*localCell.y;
}
vec4 coverCell(ivec2 cell,int level){
  return texelFetch(cloud,groundTexel(coverStarts[level]+coverIndex(cell,level)),0);
}
bool coverRoadDistance(vec2 xy,int level,out float roadDistance){
  float stepSize=coverSteps[level];ivec2 base=ivec2(floor(xy/stepSize-.5));roadDistance=-1.;
  float closest=1e8;
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){
    ivec2 cell=base+ivec2(i,j);ivec3 uv=groundTexel(coverStarts[level]+coverIndex(cell,level));
    vec4 p=texelFetch(cloud,uv,0);
    if(any(greaterThan(abs(p.xy-(vec2(cell)+.5)*stepSize),vec2(.01))))continue;
    vec4 r=texelFetch(cloud,uv+ivec3(2,0,0),0);
    float d=distance(p.xy,xy);
    if(d<closest){
      closest=d;
      roadDistance=r.z>80.?r.z:abs(r.w+dot(xy-p.xy,r.xy));
    }
  }
  return roadDistance>=0.;
}
bool coverProfile(vec2 xy,int level,out vec3 profile){
  float stepSize=coverSteps[level];
  vec2 grid=xy/stepSize-.5;ivec2 cell=ivec2(floor(grid));vec2 f=fract(grid);
  vec4 a=coverCell(cell,level),b=coverCell(cell+ivec2(1,0),level);
  vec4 c=coverCell(cell+ivec2(0,1),level),d=coverCell(cell+ivec2(1),level);
  // A streaming slot may still belong to the tile from the previous visit.
  vec2 anchor=(vec2(cell)+.5)*stepSize;
  if(any(greaterThan(abs(a.xy-anchor),vec2(.01)))||
     any(greaterThan(abs(d.xy-anchor-stepSize),vec2(.01)))||
     abs(b.x-anchor.x-stepSize)+abs(b.y-anchor.y)+abs(c.x-anchor.x)+abs(c.y-anchor.y-stepSize)>.03)return false;
  profile=vec3(mix(mix(a.z,b.z,f.x),mix(c.z,d.z,f.x),f.y),
    mix(b.z-a.z,d.z-c.z,f.y)/stepSize,mix(c.z-a.z,d.z-b.z,f.x)/stepSize);
  return true;
}
float nearGroundFade(float distanceXY){return 1.-smoothstep(90.,119.,distanceXY);}
float middleGroundFade(float distanceXY){return 1.-smoothstep(170.,204.,distanceXY);}
${compact?compactBasin:harbourBasinShader}
${seaSurfaceShader}

`;

const carShadow=`
vec3 carShadowAt(vec2 xy){
  vec2 fromCar=xy-carPos.xy;
  vec2 shift=-${sunVector}.xy/${sunVector}.z;
  // The plane's shadow (plane-form.js): its cross on the ground below it, moved by the sun's
  // slant, softer and fainter the higher it flies (planeAnim2.w: metres above the ground).
  float planeShade=0.;
  if(planeMorph>0.){
    float h=planeAnim2.w+1.3,soft=.2+.011*h,reach=6.6+3.*soft;
    vec2 c=fromCar-shift*h;
    if(dot(c,c)<reach*reach){
      vec2 b=(transpose(bodyFrame)*vec3(c,0)).xy;
      vec2 wing=max(abs(b-vec2(0.,.62))-vec2(5.1,.78),0.),hull=max(abs(b-vec2(0.,-1.05))-vec2(.5,3.45),0.),tail=max(abs(b-vec2(0.,-4.25))-vec2(1.55,.42),0.);
      planeShade=exp(-min(dot(wing,wing),min(dot(hull,hull),dot(tail,tail)))/(soft*soft))*planeMorph/(1.+soft*soft*.6)
        *(shadowing.z>.5?1.-sunMapCoverage(carPos):1.);
    }
  }
  if(dot(fromCar,fromCar)>23.)return 1.-vec3(.64,.62,.56)*planeShade*carSolid;
  vec2 body=(transpose(bodyFrame)*vec3(fromCar-shift,0)).xy;
  vec2 outside=max(abs(body)-mix(mix(vec2(.75,1.72),vec2(.82,1.88),carMorph),vec2(.80,2.55),boatMorph),0.);
  // Where the light maps cover the car they draw its body's shadow, long at a low sun.
  float bodyShadow=exp(-dot(outside,outside)*23.)*(shadowing.z>.5?1.-sunMapCoverage(carPos):1.);
  vec2 localCar=(transpose(bodyFrame)*vec3(fromCar,0)).xy;
  vec2 tire=(abs(localCar)-mix(vec2(.91,1.30),vec2(.83,1.25),carMorph))/vec2(.31,.44);
  float contact=exp(-dot(tire,tire))*(1.-boatMorph);
  // A car that has come apart into its swarm (fast-travel.js) casts none.
  // Under the boat the shade is the water's own colour a third darker, close round the hull.
  return 1.-mix(vec3(.64,.62,.56),vec3(.34,.30,.27),boatMorph)*max(max(.97*bodyShadow,contact)*(1.-planeMorph),planeShade)*carSolid;
}`;

const carFinish=`  if(batchKind==1&&surfaceType>=M_carPaint&&surfaceType<=M_sideGlass){
    vec3 localView=normalize(transpose(bodyFrame)*(eye-world));
    vec3 n;
    if(surfaceType==M_screenGlass)n=normalize(vec3(p.x*.12,p.y<0.?-.63:.70,.82));
    else if(surfaceType==M_sideGlass)n=normalize(vec3(sign(p.x),0.,.31));
    else{
      float top=smoothstep(.43,.88,p.z),side=smoothstep(.67,.99,abs(p.x));
      n=normalize(vec3(sign(p.x)*side,sign(p.y)*smoothstep(1.65,2.09,abs(p.y)),
        .18+top*(1.-side*.91)));
    }
    // The sports car's flat splats carry their surface normal as third axis.
    if(sportsLocal>0.){
      vec3 flatNormal=rotateQ(vec3(0,0,1),q);
      if(dot(flatNormal,p.xyz-vec3(0,clamp(p.y,-1.3,1.5),.48))<0.)flatNormal=-flatNormal;
      n=normalize(mix(n,flatNormal,sportsLocal));
    }
    // The boat's splats carry their outward normal as third axis (boat-form.js).
    if(boatLocal>0.)n=normalize(mix(n,rotateQ(vec3(0,0,1),q),boatLocal));
    if(planeLocal>0.)n=normalize(mix(n,rotateQ(vec3(0,0,1),q),planeLocal));
    vec3 own=color;
    vec3 refl=bodyFrame*reflect(-localView,n);
    vec3 sun=normalize(${sunVector});
    float fresnel=pow(1.-clamp(dot(n,localView),0.,1.),4.);
    vec3 environment=mix(vec3(.32,.28,.22),vec3(.65,.77,.85),smoothstep(-.09,.20,refl.z));
    float gloss=pow(max(0.,dot(refl,sun)),surfaceType==M_carPaint?54.:85.);
    if(surfaceType==M_carPaint){
      color*=.78+.22*max(0.,dot(bodyFrame*n,sun));
      float sheen=pow(max(0.,dot(refl,sun)),10.);
      vec3 highlight=vec3(1.,.92,.76)*(.55*gloss+.07*sheen);
      // The sports car's clear coat: a broad, soft highlight that never burns out.
      // Upright faces keep 60 % of it, so no haze rises on the buttresses.
      float upright=mix(.6,1.,smoothstep(.5,.9,n.z));
      highlight=mix(highlight,vec3(.42,.26,.24)*pow(max(0.,dot(refl,sun)),9.)*upright,sportsLocal);
      // The plane's doped skin: a broad sheen that runs over the splats as a gradient, no sharp glint on single ones.
      // A face turned from the sun carries none of it: the shaded cabin side stays orange.
      highlight=mix(highlight,vec3(.50,.42,.34)*pow(max(0.,dot(refl,sun)),11.)*.40*smoothstep(-.05,.30,dot(bodyFrame*n,sun)),planeLocal);
      color=mix(color,environment,.05+.25*fresnel)+highlight;
      color=min(color,mix(vec3(8.),mix(vec3(.56,.10,.12),vec3(.94,.72,.72),smoothstep(.5,.9,n.z)),sportsLocal));
    }else{
      // Trace the two headrests, shoulder bolsters and their steel posts
      // through each pane so the cabin retains depth from any angle.
      float upholstery=0.,edgeLight=0.,nearestHit=8.;
      for(int i=0;i<8;i++){
        int part=i/2;
        float cx=i%2==0?-.38:.38;
        vec3 size=part==0?vec3(.205,.101,.161):part==1?vec3(.129,.066,.068):vec3(.011,.013,.072);
        vec3 center=part==0?vec3(cx,-.09,.998):part==1?vec3(cx,-.139,1.291):
          vec3(cx+(part==2?.065:-.065),-.127,1.194);
        // The sports car's seats sit lower and further back.
        center+=carMorph*vec3(0,-.06,-.055-.36*(center.z-.998));
        vec3 origin=(p.xyz-center)/size,ray=localView/size;
        float nearest=max(0.,dot(origin,ray)/dot(ray,ray));
        float shell=length(origin-nearest*ray);
        float hit=1.-smoothstep(.82,1.08,shell);
        if(hit>.02&&nearest<nearestHit){
          nearestHit=nearest;upholstery=hit;
          edgeLight=part>=2?.29:.20*smoothstep(.35,1.0,shell)+.10*clamp((p.z-nearest*localView.z-center.z)/size.z,0.,1.);
        }
      }
      // Smoked blue glazing softens the seat silhouettes under the white roof.
      vec3 cabin=mix(vec3(.070,.105,.134),vec3(.25,.33,.40),smoothstep(.98,1.46,p.z));
      cabin=mix(cabin,vec3(.058,.079,.095)+vec3(edgeLight)*.35,upholstery*.57*(1.-carMorph));
      float horizon=smoothstep(-.05,.08,refl.z+.035*sin(11.*refl.x)+.018*cos(27.*refl.y));
      vec3 glassSky=mix(vec3(.12,.16,.19),environment,horizon);
      float film=surfaceType==M_screenGlass?(p.y<0.?.22:.18):.17;
      color=mix(cabin,glassSky,film+.40*fresnel)+vec3(.60*gloss)+.10*(color-vec3(.20));
      if(surfaceType==M_screenGlass&&p.y<0.){
        float wire=1.-smoothstep(.045,.15,abs(fract((p.y+1.33)*10.)-.5));
        color=mix(color,vec3(.34,.32,.28),.12*wire*(1.-carMorph));
      }
      // The curved glass picks up a cool sky above the reflected horizon.
      // Keep the tint of the cabin visible through the bottom of the panes.
      vec3 glazing=own+vec3((.40-.28*planeLocal)*gloss)+(.12+.2*planeLocal)*fresnel*environment;
      glazing+=sportsLocal*vec3(.076,.108,.14)*smoothstep(-.08,.38,refl.z)*(.55+.45*fresnel);
      color=mix(color,glazing,max(sportsLocal,max(boatLocal,planeLocal)));
    }
  }
`;

// Splatdrive's content for the engine's splat shader.
function gameHooks(compact){
  // The compact path shares passes. Limit the terrain walk to the ground
  // group so it doesn't end up in the fragment shader for every other kind.
  const groundOnly=source=>compact?`    if(batchKind==-1||batchKind==-2){
${source}
    }`:source;
  return {
vertexDeclarations:`${bedDeclarations}${materials.glsl()}${drawbridgeShader}
// Where a splat sits at rest, before wind, bending or morphing: the seed of its colour jitter
// (surfaceDetail), so that moving splats keep their colour.
vec3 detailSeed;
uniform int modelLength, firstTree, treeCoarse, poseOffset;
uniform vec4 coverFade;
// The ground cover seen from the air: x how much is left of the stalks and pebbles of the nearest
// level, z of the dark base of each of its tufts; y by how much the tufts of the middle level are
// wider, w how much there is of the further tufts that each cell of the farther levels then holds.
uniform vec4 coverAir;
uniform float plantYear;
// Of the nearest level only every coverStride-th blade is drawn from high up: the bases.
uniform int coverStride;
uniform mat4 trafficPose[52];
uniform vec4 trafficWheel[8];
uniform mat4 wheelPose[4];
uniform float seconds;
mat3 rockFrame;
uniform vec3 carPos;
uniform vec3 sunDirection;
uniform vec3 storm;
// x per-splat variation, y distance multiplier for instance detail.
uniform vec4 realism;
// Cloud height: x scales every cloud's height above its floor (1 = as built, 0 = on the floor:
// the clouds sink as mist), y is the height of the ground under the eye (for that mist).
uniform vec2 cloudLift;
// The floor of the clouds (cloud-floor.js): a cloud stands its built height above cloudBase(xy),
// wherever the eye is.
${cloudFloorGLSL}
// Lowered towards mist the clouds settle onto the plain floor of the land (cloudBaseLow).
float cloudAltitude(vec2 xy,float built){return mix(cloudBaseLow(xy),cloudBase(xy),smoothstep(0.,.6,cloudLift.x))+built*cloudLift.x;}
// The eye above the ground (far-land.js), for the choice of detail only: x 0 on the ground .. 1 in
// the air (how the tufts of the coarse ground levels lie), y the eye's height above the ground as
// far as it counts for the choice of detail. The far view itself is drawn at every height.
uniform vec4 farView;
// A batch of the far view: 0 none; else it is drawn beyond 550 m (faded by coverFade), and every
// farBatch-th splat of its run, grown to match, stands for all of them.
uniform int farBatch;
// Distance for the choice of detail: on the map on the ground, the true distance from an eye in the air.
float lodRange(vec2 xy){return length(vec3(xy-eye.xy,farView.y));}
// From high up the fine ground levels round the eye would show as a disc of other grain on the
// coarse lattice: the lattice closes under them first (x), then they go (y).
vec2 airGround(){return vec2(smoothstep(70.,120.,farView.y),smoothstep(120.,200.,farView.y));}
// 1 while the light shafts (godrays.js) replace the old sunShaft splats.
uniform float godrayShafts;
float snowHash(vec2 p){vec3 h=fract(p.xyx*.1031);h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);}
float snowNoise(vec2 x){
  vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(snowHash(i),snowHash(i+vec2(1,0)),f.x),mix(snowHash(i+vec2(0,1)),snowHash(i+vec2(1,1)),f.x),f.y);
}
// Water, glass and anything that glows stays free of snow.
bool snowable(int m){
  return m!=M_harbour&&!(m>=M_waterfallRivulet&&m<=M_waterfallSheet)&&m!=M_screenGlass&&m!=M_sideGlass
    &&m!=M_mistBank&&!(m>=M_tailLampLens&&m<=M_brakeGlow)&&m!=M_trafficTailLamp&&m!=M_trafficHeadlamp
    &&!(m>=M_streetlampBulb&&m<=M_officeGlass)&&!(m>=M_beaconLamp&&m<=M_aviationLight)&&m!=M_rainDrop&&m!=M_wheelDust&&m!=M_houseRoom;
}
uniform int roofCount;
uniform vec4 rainRoofs[24];
uniform int rockCount, surveyOffset;
uniform vec4 rockBounds[${shadowLimit}], rockScale[${shadowLimit}];
// Sun shadows (shadow-map.js, terrain-shadow.js): x strength of the sun's own shadows
// (0 at night, in storms and snowfall), y the stages leave theirs to the composite
// (per pixel), z the light maps are valid.
uniform vec3 shadowing;
// Colour factor of full shade, applied where no light model takes the shadow itself.
uniform vec3 shadowTint;
${sunMapGLSL}
${terrainShadowGLSL}
// The sun shadow of the current splat, 0 lit to 1 in full shade, set in the shade hook
// (terrain, rocks, the light maps). How it is applied:
// - With the light model on (litSwitch.x, lighting.js) it becomes sunShadow, which takes
//   only the sun's term out of litColour; the sky still lights the shade.
// - Without it the shade hook darkens the colour by mix(1,shadowTint,sunShade).
// - Stage splats (ground, roads) leave the light maps to the composite, which reads them
//   per pixel. With the light model they hand it stageShade = the direct sun they still
//   receive (sunReach), and the composite takes that share out in the colour of the hour
//   (post.shadowLight = litSky, litSun); without it stageShade is their own shadow and the
//   composite darkens by post.shadowTint.
float sunShade=0.;
uniform mat3 bodyFrame;
uniform vec2 lamps;
// x 1 while the car stands in water or floats: what lies under the surface is cut (boat-physics.js).
uniform vec3 carWater;
uniform vec2 waterGradient;
${boatLightShader}
${carMorphShader}
${contentDetailShader}

flat out vec3 groundCenter;
// Dune sand is lit pixel by pixel (duneTone in the fragment stage): the splat's place with a
// mark (w) and its slope.
flat out vec4 duneSpot;
flat out vec2 duneSlope;
uniform int duneOffset;

${carShadow}
// The metric height field is shared with the suspension and the ground cover.
const vec2 surveyStart=vec2(${surveyGrid.x.toFixed(1)},${surveyGrid.y.toFixed(1)});
const ivec2 surveyShape=ivec2(${surveyGrid.width},${surveyGrid.height});
const float surveyStep=${surveyGrid.step};
float surveyHeightAt(ivec2 ij){
  int index=ij.x+surveyShape.x*ij.y,k=surveyOffset+index/4;
  ivec3 uv=ivec3(k%2048,(k/2048)%cloudRows,k/2048/cloudRows);
  return texelFetch(cloud,uv,0)[index%4];
}
// Near a turnout or cliff, one cover-cell tangent can point above the horizon.
bool surveyProfile(vec2 xy,out vec3 profile){
  if(surveyOffset<0)return false;
  vec2 grid=(xy-surveyStart)/surveyStep;
  ivec2 ij=ivec2(floor(grid));
  if(any(lessThan(ij,ivec2(0)))||any(greaterThanEqual(ij,surveyShape-1)))return false;
  vec2 f=fract(grid);
  float a=surveyHeightAt(ij),b=surveyHeightAt(ij+ivec2(1,0));
  float c=surveyHeightAt(ij+ivec2(0,1)),d=surveyHeightAt(ij+ivec2(1,1));
  profile=vec3(mix(mix(a,b,f.x),mix(c,d,f.x),f.y),
    mix(b-a,d-c,f.y)/surveyStep,mix(c-a,d-b,f.x)/surveyStep);
  return true;
}
float surveyShadow(vec3 point){
  if(surveyOffset<0)return 0.;
  vec2 cell=(point.xy-surveyStart)/surveyStep;
  if(any(lessThan(cell,vec2(0)))||any(greaterThan(cell,vec2(surveyShape)-1.)))return 0.;
  vec3 ray=sunDirection/max(.05,length(sunDirection.xy));
  float shade=0.,travel=3.0;
  for(int j=0;j<8;j++){
    vec2 at=cell+ray.xy*travel/surveyStep;
    ivec2 ij=ivec2(floor(at+.5));
    if(any(lessThan(ij,ivec2(0)))||any(greaterThanEqual(ij,surveyShape-1)))break;
    float h=surveyHeightAt(ij);
    // Near the splat a rounded cell is off by metres on a cliff, so that
    // neighbouring splats fell in and out of shadow: interpolate there.
    if(j<3){
      ivec2 c0=clamp(ivec2(floor(at)),ivec2(0),surveyShape-2);vec2 f=clamp(at-vec2(c0),0.,1.);
      h=mix(mix(surveyHeightAt(c0),surveyHeightAt(c0+ivec2(1,0)),f.x),
        mix(surveyHeightAt(c0+ivec2(0,1)),surveyHeightAt(c0+ivec2(1,1)),f.x),f.y);
    }
    float relief=h-(point.z+ray.z*travel);
    shade=max(shade,smoothstep(.70,1.9+.023*travel,relief));
    travel*=1.87;
  }
  return shade;
}
float rockShade(vec3 point){
  float blocked=0.;
  for(int i=0;i<rockCount;i++){
    vec4 bounds=rockBounds[i],scale=rockScale[i];
    vec3 o=(point-bounds.xyz)*scale.xyz,ray=sunDirection*scale.xyz;
    if(o.z>=1.)continue;
    // At the caster's mid-height the ray must pass inside its projected bounds.
    vec2 across=o.xy-ray.xy*o.z/ray.z;
    if(any(greaterThan(abs(across),vec2(1.2)+abs(ray.xy/ray.z))))continue;
    float t,edge,path;
    if(bounds.w<0.){
      // Separate ellipsoids for the columns and roof leave the arch open.
      t=-dot(o,ray)/dot(ray,ray);
      edge=length(o+t*ray);
      float halfChord=sqrt(max(0.,1.16*1.16-edge*edge)/dot(ray,ray));
      path=t+halfChord-max(0.,t-halfChord);
    }else{
      // Mesas have nearly vertical walls and a narrower cap.
      float low=max(0.,(-1.-o.z)/ray.z),high=(1.-o.z)/ray.z;
      t=clamp(-dot(o.xy,ray.xy)/max(.000001,dot(ray.xy,ray.xy)),low,high);
      vec3 hit=o+t*ray;
      float width=mix(1.,.74,smoothstep(-1.,1.,hit.z));
      edge=length(hit.xy)/width;
      path=high-low;
      float speed=length(ray.xy);
      if(speed>.00001){
        float axis=-dot(o.xy,ray.xy)/(speed*speed);
        vec2 lateral=o.xy+axis*ray.xy;
        float halfChord=sqrt(max(0.,1.16*1.16*width*width-dot(lateral,lateral)))/speed;
        path=min(high,axis+halfChord)-max(low,axis-halfChord);
      }
    }
    float penumbra=.085+min(.21,max(0.,t)*.006*max(scale.x,scale.y));
    blocked=max(blocked,scale.w*smoothstep(.05,1.8,path)*(1.-smoothstep(1.-penumbra,1.+penumbra,edge)));
    if(blocked>.995)break;
  }
  return blocked;
}
uint scramble(uint n){
  n^=n>>16u;n*=0x7feb352du;n^=n>>15u;n*=0x846ca68bu;return n^(n>>16u);
}
float noise(uint seed,uint salt){return float(scramble(seed+salt)>>8u)/16777216.;}
void growRock(int id,uint patchId,inout vec4 p,inout vec4 axes,inout vec4 rotation,inout vec4 surface){
  vec3 u=axes.xyz,v=rotation.xyz,u0=u,v0=v,c0=p.xyz;
  int side=modelLength<=8?2:4,count=side*side;
  bool debris=axes.w>.5,flake=id>=count,tri=axes.w>1.5;
  uint seed=scramble(41u*patchId+uint(id));
  vec2 ij=vec2(id%side,(id%count)/side)+.5+.48*(vec2(noise(seed,1u),noise(seed,2u))-.5);
  vec2 st=ij/float(side)-.5;
  vec3 at=p.xyz+u*st.x*(axes.w>1.5?st.y+.5:1.)+v*st.y;
  if(axes.w>1.5){v+=u*st.x;u*=st.y+.5;}
  vec3 normal=normalize(cross(u,v)),tangent=normalize(u);
  if(axes.w>1.5&&normal.z<0.)normal=-normal;
  vec3 bitangent=normalize(cross(normal,tangent));
  rockFrame=mat3(tangent,bitangent,normal);
  float bed=at.z+.05*at.x-.027*at.y+.25*sin(.32*at.x+.24*at.y);
  float seam=abs(fract(bed*2.7+.13*sin(.73*at.x)-.08*sin(.81*at.y))-.5)*2.;
  float joint=abs(fract(.38*at.x-.49*at.y+.13*at.z+.08*sin(.47*at.z))-.5)*2.;
  bool granite=surface.a==float(M_graniteDetail);
  if(granite){
    // Granite has few, irregular joints: each joint plane opens only along
    // some stretches. A regular grid of grooves read as a net over the cliffs.
    float c1=.23*at.x+.16*at.y-.07*at.z+.32*sin(.21*at.y+.13*at.z)+.18*sin(.37*at.x);
    float c2=.29*at.z+.05*at.x-.06*at.y+.28*sin(.19*at.x+.15*at.y);
    vec2 k1=vec2(floor(c1),floor(.11*at.z-.06*at.x+.09*at.y+.4*sin(floor(c1)))),k2=vec2(floor(c2),floor(.09*at.x-.12*at.y+.4*sin(floor(c2))));
    float o1=step(.55,fract(sin(dot(k1,vec2(12.99,78.23)))*43758.55)),o2=step(.62,fract(sin(dot(k2,vec2(39.35,11.13)))*43758.55));
    seam=mix(1.,abs(fract(c1)-.5)*2.,o1);
    joint=mix(1.,abs(fract(c2)-.5)*2.,o2);
  }
  float recess=1.-(granite?smoothstep(.015,.075,min(seam,joint)):smoothstep(.030,.18,min(seam,1.30*joint)));
  float chip=noise(seed,3u);
  p.xyz=at+normal*((granite?.083:.036)*(chip-.5)-(granite?.16:.085)*recess+(flake?.038+.055*chip:0.));
  float a=length(u)/float(side),b=length(v)/float(side);
  axes=vec4(max(.012,.93*(a+abs(dot(tangent,v))/float(side))),max(.012,.90*abs(dot(bitangent,v))/float(side)),
    max(.016,min(.11,.18*min(a,b))),0.);
  // Loose blocks keep tighter outlines, so their edges read sharp, not as cushions.
  // With the edge liners drawn (a full set of samples) the fill can be tighter still.
  if(debris)axes.xy*=modelLength==8||modelLength==32?.72:.86;
  // The sampling grid would show as rows of equal pebbles (on cliff faces, rims and
  // mesa caps): every sample gets its own size and turn about the normal.
  if(!granite||debris){
    float turn=6.2831853*noise(seed,5u),grow=mix(.78,1.24,noise(seed,6u));
    vec3 t2=cos(turn)*tangent+sin(turn)*bitangent;
    rockFrame=mat3(t2,cross(normal,t2),normal);
    axes.xy*=vec2(grow,mix(.85,1.15,noise(seed,7u))*grow);
  }
  rotation=vec4(1,0,0,0);
  float d=distance(p.xyz,eye),fade=1.-smoothstep(186.,223.,d);
  if(flake){axes.xyz*=vec3(.66,.38,.72);fade*=1.-smoothstep(48.,68.,d);}
  p.w=.97*fade;
  // Neighbouring samples of a wall differ only a little, so the wall does not read as
  // a pavement of separate stones; loose blocks keep their chipped look.
  float light=(debris?.93+.13*chip:.955+.07*chip)*(1.-(debris?.19:.25)*recess)+.058*smoothstep(.72,.93,seam);
  if(debris&&flake){
    // On loose blocks the second half of the samples lines the edges of the face:
    // narrow splats along each side, set in by their width, give it a sharp outline.
    int k=id-count,e=k%4,pieces=count/4;
    float piece=(float(k/4)+.5)/float(pieces);
    vec3 n=normalize(cross(u0,v0));
    if(tri&&n.z<0.)n=-n;
    vec3 a,b,g;
    if(tri){
      vec3 A=c0-.5*v0,B=c0+.5*v0-.5*u0,C=c0+.5*v0+.5*u0;g=(A+B+C)/3.;
      if(e==0){a=B;b=C;}else if(e==1){a=A;b=B;}else if(e==2){a=A;b=C;}else{a=g;b=(B+C)*.5;}
    }else{
      g=c0;
      if(e==0){a=c0-.5*v0-.5*u0;b=a+u0;}else if(e==1){a=c0+.5*v0-.5*u0;b=a+u0;}
      else if(e==2){a=c0-.5*u0-.5*v0;b=a+v0;}else{a=c0+.5*u0-.5*v0;b=a+v0;}
    }
    vec3 dir=b-a;float len=max(.001,length(dir));dir/=len;
    float w=.09*min(length(u0),length(v0));
    vec3 mid=mix(a,b,piece),inward=g-mid;inward-=dir*dot(inward,dir);
    inward=length(inward)>.0001?normalize(inward):vec3(0);
    bool fill=tri&&e==3;
    p.xyz=mid+inward*w*1.1+n*.004;
    rockFrame=mat3(dir,cross(n,dir),n);
    axes=fill?vec4(.30*len/float(pieces),.30*len/float(pieces),.012,0.):vec4(.42*len/float(pieces),w*.65,.012,0.);
    light*=1.02;
  }else if(flake)light*=.84+.26*chip+.08*abs(dot(normal,sunDirection));
  if(granite){
    float ridge=.50+.50*sin(.43*at.x-.31*at.y+.74*at.z+.58*cos(.58*at.y));
    float streak=pow(.5+.5*sin(.83*at.x-.57*at.y+.6*sin(.11*at.z)),8.)*(.55+.45*sin(.05*at.z+.3*at.x));
    light=(.77+.15*max(0.,dot(normal,sunDirection))+.11*ridge-.38*recess)*(.92+.11*chip)*(1.-.17*streak);
    if(flake&&!debris){light*=.87+.09*chip;p.w*=.68;}
  }
  surface.rgb*=light;
}
vec4 tilt(vec2 gradient,float angle){
  float len=length(vec3(gradient,1.)),w=sqrt((1.+1./len)*.5);
  vec2 q=vec2(gradient.y,-gradient.x)/(len*2.*w);
  float c=cos(angle*.5),s=sin(angle*.5);
  return vec4(w*c,q.x*c+q.y*s,q.y*c-q.x*s,w*s);
}
${groundGridShader(compact)}
${showerShader}
${rainShader}
${healShader}
${assembleShader}
// The records of the fire's pool (its smoke and flames share the wheel dust's material).
uniform vec2 fireSplats;
${trackShader}
${looseShader}
${impactShader}
// How deeply the current splat is pressed by tyre tracks (set in the source hook).
float trackPress=0.;
${vehicleLightShader}
${cityLighting}
${windowLightShader}
${seaLightShader}
${lightingShader}
${cliffSurfShader}
${pondVertexShader}
${supercellShader}
${lavaShader}
${fireShader}
${moatWaterShader}
${masonryBedShader}
${masonryStoneVertex}
${harbourShader}
${harbourLighting}
${houseShader}
void growCover(int id,inout vec4 p,inout vec4 axes,inout vec4 rotation,inout vec4 surface){
  vec4 terrain=p,slope=axes,road=rotation,region=surface;
  ivec2 cell=ivec2(floor(terrain.xy/terrain.w));
  int blades=region.z<.5?6:8,blade=id%blades;
  uint seed=scramble(uint(cell.x)*73856093u ^ uint(cell.y)*19349663u ^ uint(id/blades)*83492791u);
  uint leaf=scramble(seed+uint(blade));
  vec2 offset=(vec2(noise(seed,1u),noise(seed,2u))-.5)*terrain.w*.84;
  float stepSize=terrain.w,soilMix=sin(terrain.x*.17+terrain.y*.11)+.63*cos(terrain.y*.28-terrain.x*.06);
  float roadDistance=road.z>80.?road.z:abs(road.w+dot(offset,road.xy));
  float shore=bankHeight(terrain.xy+offset,terrain.z+dot(offset,slope.xy),slope.z);
  bool dune=shore<50.;
  float density=clamp((region.y>.5?.20:dune?.48:.89)+soilMix*.16,0.,1.)*(1.-region.x)*(1.-.88*region.w);
  bool inlandDune=region.y>=4.;
  bool basin=region.y>=2.&&!inlandDune;
  if(inlandDune)density=.004+.54*(region.y-4.);
  if(basin)density*=smoothstep(.10,.70,region.y-2.);
  bool grass=shore>0.&&roadDistance>4.42&&noise(seed,3u)<density;
  // In the autumn wood (slope.w from 2 up) most tufts are fallen leaves lying flat
  // on the slope; towards its edge more of them stay grass.
  // In the birch bog (from 3 up) fewer leaves and more grass; at 4 sealed ground, where nothing grows.
  bool birchFloor=slope.w>=3.;
  float fallen=slope.w>=2.?fract(slope.w):0.;
  bool leafLitter=fallen>0.&&noise(seed,21u)<(birchFloor?.08+.5*fallen:.15+.85*fallen);
  if(leafLitter)grass=shore>0.&&roadDistance>4.42&&noise(seed,3u)<.97*(1.-.88*region.w);
  vec3 straw=vec3(.72,.60,.39),meadow=vec3(.40,.44,.27),pine=vec3(.32,.39,.25);
  float dryness=clamp(.46-.21*soilMix+.58*(noise(seed,6u)-.5)+.52*region.x,0.,1.);
  vec3 tint=birchFloor?mix(vec3(.40,.44,.24),straw,.25+.5*dryness):slope.w>.4?pine:mix(meadow,straw,dune||region.y>.5?.83:dryness);
  float h=(.14+.30*noise(seed,4u))*(dune?1.32:1.),a=float(blade)*2.40+noise(leaf,5u)-.5;
  // Tufts share a phase across all their blades. Existing wetness and
  // soil influence the growth period, while litter and gravel stay inert.
  if(grass&&!leafLitter){
    float age=fract(plantYear+noise(seed,25u));
    float size=smoothstep(.0,.11+.13*dryness,age)*(1.-smoothstep(.91,1.,age));
    h*=.035+.965*size;
    tint=mix(tint,straw,.8*smoothstep(.7,.93,age));
  }
  if(basin){h*=.76+.60*noise(seed,19u);tint=mix(straw,vec3(.52,.49,.34),noise(seed,20u)*.67);}
  vec2 dir=vec2(cos(a),sin(a));
  p=vec4(terrain.xy+offset,terrain.z+dot(slope.xy,offset),1.);
  rotation=vec4(1,0,0,0);
  if(leafLitter){
    float pick=noise(leaf,22u);
    vec3 leafHue=birchFloor?(pick<.4?vec3(.88,.66,.16):pick<.65?vec3(.78,.52,.13):pick<.8?vec3(.95,.80,.30)
      :pick<.92?vec3(.58,.38,.15):vec3(.45,.30,.17))
      :pick<.2?vec3(.50,.20,.13):pick<.4?vec3(.66,.36,.16):pick<.58?vec3(.72,.55,.22)
      :pick<.74?vec3(.52,.32,.17):pick<.88?vec3(.40,.19,.15):vec3(.38,.27,.17);
    bool distant=region.z>.5;
    vec2 shift=dir*(distant?(.06+.26*noise(leaf,7u))*stepSize:.05+.55*noise(leaf,7u));
    if(distant){shift=dir*mix(.06+.26*noise(leaf,7u),.66*sqrt(noise(leaf,7u)),farView.x)*stepSize;a+=farView.x*6.2832*noise(leaf,23u);}
    p.xyz+=vec3(shift,dot(slope.xy,shift)+.035);
    float size=distant?(region.z<1.5?.30*coverAir.y:.62)*(.7+.6*noise(leaf,12u)):.07+.07*noise(leaf,8u);
    axes=vec4(size*1.25,size*.85,distant?.03:.012,4.);
    rotation=tilt(slope.xy,a);
    surface=vec4(leafHue*(.72+.42*noise(leaf,10u)),float(M_plain));
    p.w=grass?.93:0.;
    if(!distant)looseType=1;
  }else if(region.z>.5){
    // Seen from above the tufts of a cell would stand as a rosette round its middle: there they
    // lie scattered over the cell, each turned its own way.
    vec2 shift=dir*mix(.06+.26*noise(leaf,7u),.66*sqrt(noise(leaf,7u)),farView.x)*stepSize;
    p.xyz+=vec3(shift,dot(slope.xy,shift)+h*.28);
    float wide=region.z<1.5?.28*coverAir.y:.65;
    axes=vec4(wide*(.75+.60*noise(leaf,12u)),wide*.64,h*.41,4.);
    a+=farView.x*6.2832*noise(leaf,23u);
    bool onSoil=road.z>80.||abs(road.w+dot(offset+shift,road.xy))>4.42;
    p.w=grass&&onSoil&&bankHeight(p.xy,p.z-h*.28,slope.z)>0.?.91:0.;
    rotation=tilt(vec2(0),a);surface=vec4(tint*(.77+.35*noise(leaf,3u)),float(M_grass));
  }else if(grass){
    float height=h*(.52+.75*noise(leaf,8u)),r=.02+.17*noise(leaf,11u);
    vec2 bend=dir*height*.52+vec2(.10*(noise(seed,7u)-.5),0.);
    p.xyz+=vec3(dir*r,dot(slope.xy,dir*r));
    surface=vec4(tint*(.78+.41*noise(leaf,10u)),float(M_grass));
    if(blade==0&&!basin){
      p.z+=.046;axes=vec4(.27,.20,.085,4.);p.w=.76;surface.rgb*=.72;
    }else if(blade==blades-1&&noise(seed,18u)>.60){
      p.xyz+=vec3(bend,height);axes=vec4(.019,.016,height*.14,4.);
      rotation=tilt(-bend/height,a);surface.rgb=mix(tint,straw,.72);p.w=.91;
    }else{
      p.xyz+=vec3(bend,height)*.5;
      axes=vec4(length(vec3(bend,height))*.44,.010+.013*noise(leaf,9u),.010,4.);
      rotation=tilt(height*bend/max(.000001,dot(bend,bend)),atan(bend.y,bend.x));p.w=.97;
    }
  }else{
    vec2 jitter=dir*(noise(leaf,7u)-.5)*.91;
    p.xyz+=vec3(jitter,dot(slope.xy,jitter)+.031);
    float r=.014+.075*noise(leaf,8u);
    axes=vec4(r*1.6,r,r*(roadDistance<5.7?.18:.55),4.);
    surface=vec4((roadDistance<5.7?vec3(.49,.48,.45):vec3(.61,.55,.47))*(.72+.50*noise(leaf,9u)),float(M_plain));
    // In the autumn wood the bare places are leaf mould, not pale pebbles.
    if(fallen>0.&&!birchFloor)surface.rgb=mix(surface.rgb,vec3(.36,.27,.19)*(.72+.50*noise(leaf,9u)),fallen);
    if(shore>=10.&&roadDistance>5.7)looseType=4;
    p.w=roadDistance<5.7?(blade<2?.38:0.):.78;
    if(shore<0.)p.w=0.;
    else if(shore<10.)surface.rgb=beachTint(surface.rgb,shore,swash(p.y));
  }
  // From high up only the dark bases of grass tufts remain visible.
  if(region.z<.5&&shore>=10.)p.w*=grass&&blade==0&&!basin&&!leafLitter?coverAir.z:coverAir.x;
  if(region.z>.5&&id>=blades)p.w*=coverAir.w;
  vec3 profile;
  if(p.w>.001&&surveyProfile(p.xy,profile)){
    float tangent=terrain.z+dot(slope.xy,p.xy-terrain.xy);
    // Keep the stalk height, removing the unsupported continuation of this ground plane.
    p.z=profile.x+clamp(p.z-tangent,0.,h*1.6);
    p.w*=1.-smoothstep(.79,1.30,length(profile.yz));
  }else if(p.w>.001&&region.z>.5&&roadDistance<52.+stepSize){
    // At cut banks a far-cell tangent can place an entire clump below the
    // road grade. Use the same overlapping height samples as the visible bank.
    float d=distance(p.xy,eye.xy),tangent=terrain.z+dot(slope.xy,p.xy-terrain.xy),ground=tangent;
    if(d<204.&&coverProfile(p.xy,1,profile))ground=mix(ground,profile.x,1.-smoothstep(170.,204.,d));
    if(d<119.&&coverProfile(p.xy,0,profile))ground=mix(ground,profile.x,nearGroundFade(d));
    p.z+=ground-tangent;
  }
  // Where wheels have run or the body has pushed through, tufts and moss lie
  // pressed towards the ground: lower, shorter, a little darker.
  if(tracksNear&&p.w>.001&&surface.a==float(M_grass)&&distance(p.xy,eye.xy)<70.){
    // The whole tuft answers to what happened at its root.
    vec2 root=terrain.xy+offset;
    float rut=trackDepth(root);vec2 lay=trackBend(root);
    float pressed=max(rut,.85*lay.x);
    if(pressed>.01){
      float ground=terrain.z+dot(slope.xy,p.xy-terrain.xy);
      // In a rut the tufts go, pass by pass, until bare earth is left: a field track.
      p.w*=1.-smoothstep(.10,.34,rut);
      if(region.z>.5){
        // Far clumps only sink.
        p.z=ground+(p.z-ground)*(1.-.72*pressed);
        axes.xyz*=1.-.38*pressed;
      }else if(blade==0&&!basin){
        // The dark heart of the tuft is pressed thin and shows the pale undersides of its blades.
        p.z=ground+(p.z-ground)*(1.-.6*pressed);axes.z*=1.-.6*pressed;
        surface.rgb=mix(surface.rgb,vec3(.60,.52,.36),.55*pressed);
      }else if(pressed>.12+.55*noise(leaf,23u)){
        // A blade lies down the way the car went, each at its own moment, as pale straw on the ground.
        float heading=(lay.x>.02?lay.y:a)+1.1*(noise(leaf,24u)-.5);
        vec2 along=vec2(cos(heading),sin(heading));
        bool head=axes.z>axes.x;
        p.xy=root+along*(head?1.9*(p.z-ground):max(axes.x,.03));
        p.z=terrain.z+dot(slope.xy,p.xy-terrain.xy)+.018+.03*noise(leaf,25u);
        if(head)axes.xyz=axes.zyx;
        rotation=tilt(slope.xy,heading);
        surface.rgb=mix(surface.rgb,vec3(.66,.58,.40)*(.80+.30*noise(leaf,10u)),.45);
      }else p.z=ground+(p.z-ground)*(1.-.5*pressed);
    }
  }
  if(p.w>.001&&surface.a==float(M_grass)&&roadDistance<7.+stepSize){
    float clearance;
    vec2 root=terrain.xy+offset;
    if(coverRoadDistance(root,0,clearance)||coverRoadDistance(root,1,clearance))
      p.w*=step(4.42,clearance);
  }
  if(birchFloor&&slope.w>=4.)p.w=0.;
}
// Each grain is an independently positioned, coloured ellipsoid. Only the
// terrain cell and its road tangent are streamed; the lattice is world-locked.
// Set by growGravel for grains that lie on the paved surface (they carry the plain material).
bool pavedGrain=false;
void growGravel(int id,inout vec4 p,inout vec4 axes,inout vec4 rotation,inout vec4 surface){
  int side=int(sqrt(float(modelLength))+.5);
  float stepSize=p.w/float(side);
  ivec2 ij=ivec2(id%side,id/side);
  ivec2 cell=ivec2(floor(p.xy/p.w))*side+ij;
  uint salt=scramble(uint(cell.x)*73856093u ^ uint(cell.y)*19349663u);
  vec2 offset=(vec2(ij)+vec2(noise(salt,1u),noise(salt,2u)))*stepSize-.5*p.w;
  vec2 xy=p.xy+offset;
  float bankDepth=bankHeight(xy,p.z+dot(offset,axes.xy),axes.z);
  float road=rotation.z>80.?rotation.z:abs(rotation.w+dot(offset,rotation.xy));
  // Prefer a conservative footprint at tight road bends.
  // This keeps coloured shoulder grains outside the visible paved surface.
  float cleared;
  if(xy.x< -1210.&&xy.y< -725.&&road<10.&&coverRoadDistance(xy,0,cleared))road=min(road,cleared);
  float bank=road<4.42?1.:0.,span=lodRange(xy);
  pavedGrain=bank>.5;
  float fade=side>=24?1.-smoothstep(8.,13.,span):smoothstep(6.,12.,span)*(1.-smoothstep(29.,41.,span));
  float size=(.21+.40*noise(salt,4u))*stepSize;
  float mottling=.83+.28*noise(salt,3u)+.03*sin(xy.x*1.7+xy.y*.6);
  vec3 sand=mix(vec3(.48,.43,.365),vec3(.62,.54,.43),noise(salt,7u));
  sand=mix(sand,vec3(.46,.48,.41),.55*(axes.w>=3.?1.:axes.w));
  vec3 col=mix(sand,vec3(.34,.332,.32),bank)*mottling;
  float trackY=116.2+.13*(xy.x-353.)+.0045*(xy.x-353.)*(xy.x-353.);
  float groove=(abs(xy.y-trackY)-.79)/.23;
  col*=1.-.19*exp(-.5*groove*groove)*(1.-smoothstep(18.,31.,abs(xy.x-355.)));
  bool inlandDune=surface.y>=4.&&bank<.5;
  if(!pavedGrain&&(inlandDune||bankDepth<13.)&&noise(salt,19u)<.15)looseType=5;
  float crest=0.,rippleAngle=.59;
  if(inlandDune){
    // Separate ellipsoids form physical centimetre-high ripples, elongated
    // along the wavefront, with warm lit grains on each stoss face.
    float sway=2.7*sin(.23*xy.x+.36*xy.y)+1.2*sin(.51*xy.y-.32*xy.x)+.54*sin(.95*xy.x+.60*xy.y);
    float phase=17.*(.56*xy.x-.83*xy.y)+sway;
    crest=pow(.5+.5*cos(phase),2.3);
    rippleAngle=.59+.07*cos(.23*xy.x+.36*xy.y)+.04*sin(.51*xy.y-.32*xy.x);
    sand=vec3(.858,.674,.450)*(.87+.16*crest+.05*noise(salt,3u));
    col=sand;
  }
  if(bankDepth<2.||axes.w==4.)fade=0.;
  if(axes.w==5.)col*=vec3(.76,.72,.68);
  // Near the water the grains are as wet as the sand they lie on.
  if(bankDepth<9.&&fade>.001)col=beachTint(col,bankDepth,swash(xy.y));
  float ground=p.z+dot(axes.xy,offset);
  vec3 profile;
  if(fade>.001&&surveyProfile(xy,profile)){
    ground=profile.x;
    axes.xy=profile.yz;
    fade*=1.-smoothstep(.59,.91,length(axes.xy));
  }
  p=vec4(xy,ground+mix(.025,.013,bank)+.036*crest,.90*fade);
  rotation=tilt(axes.xy,inlandDune?rippleAngle:noise(salt,5u)*6.2832);
  axes=vec4(size,size*(.50+.34*noise(salt,8u)),size*mix(.24,.083,bank),0.);
  if(inlandDune)axes.xyz*=vec3(1.46,.92,1.05);
  surface=vec4(col,float(inlandDune?M_duneSand:M_plain));
}
// Walk square rings from the outside in. Along a viewing ray the distance
// from the eye grows monotonically, even when the terrain rises and falls.
ivec2 ringCell(int instance,int width){
  int n=width*width-1-instance;
  int r=int(floor(sqrt(float(n))*.5))+1,side=2*r;
  int k=n-(side-2)*(side-2);
  ivec2 cell;
  if(k<side)cell=ivec2(k-r,-r);
  else if(k<2*side-1)cell=ivec2(r-1,k-side-r+1);
  else if(k<3*side-2)cell=ivec2(r-2-(k-2*side+1),r-1);
  else cell=ivec2(-r,r-2-(k-3*side+2));
  return cell;
}
int groundIndex(int instance){
  int width=groundSide;ivec2 cell=ringCell(instance,width);
  ivec2 eyeCell=ivec2(floor(eye.xy/groundStep+.5)-groundOffset);
  cell=(cell+eyeCell+width+width/2)%width;
  return cell.y*width+cell.x;
}${primitiveShader.declarations}`,
// One splat per instance: fetch it or grow it, then move and tint it.
source:`  int modelIndex=batchKind==4||batchKind==7||batchKind==9?instance/modelLength:batchKind>=2?instance%modelLength:instance;
  if(batchKind==11&&firstTree==1)modelIndex=modelLength-1-modelIndex;
  ivec2 coverXY=ivec2(0);
  if(batchKind==-1)modelIndex=groundIndex(instance);
  if(farBatch>1)modelIndex*=farBatch;
  if(batchKind==-2){
    int level=firstTree;
    coverXY=ivec2(floor(eye.xy/coverSteps[level]))+ringCell(instance,coverSides[level]*8);
    modelIndex=coverIndex(coverXY,level);
  }
  int k=(firstSplat+modelIndex)*4;
  ivec3 uv=ivec3(k%2048,(k/2048)%cloudRows,k/2048/cloudRows);
  p=texelFetch(cloud,uv,0);s=texelFetch(cloud,uv+ivec3(1,0,0),0);
  groundCenter=vec3(p.xy,s.x);
  duneSpot=vec4(0);duneSlope=vec2(0);
  detailSeed=p.xyz;
  q=texelFetch(cloud,uv+ivec3(2,0,0),0);
  surface=texelFetch(cloud,uv+ivec3(3,0,0),0);
  if(farBatch>1)s.xyz*=sqrt(float(farBatch));
  // The player's car blends from one of its forms into another (engine/morph.js, sports-car.js).
  if(batchKind==1){
    if(morphOn(modelIndex)){morphSplat(modelIndex,p,s,q,surface);swarmFly(modelIndex,p,s,q);}
    sportsLocal=sportsLook.x+sportsLook.y*morphLocal;
    boatLocal=boatLook.x+boatLook.y*morphLocal;
    planeLocal=planeLook.x+planeLook.y*morphLocal;
  }
  // The supercell and its tornado (supercell.js): turned, swayed and lifted with the time.
  if(batchKind==11)placeStorm(p,s,q,surface);
  if(batchKind==-2){
    // Reuse the same 3D terrain samples that anchor the vegetation. Their
    // world-aligned spacing stays fixed as the tile cache follows the camera.
    float spacing=coverSteps[firstTree],d=distance(p.xy,eye.xy),shore=s.z;
    if(any(greaterThan(abs(p.xy-(vec2(coverXY)+.5)*spacing),vec2(.01)))){
      gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;return;
    }
    vec2 grid=p.xy/groundStep-groundOffset+float(groundSide/2);
    ivec2 ij=clamp(ivec2(floor(grid+.5)),ivec2(0),ivec2(groundSide-1));
    ivec3 source=groundTexel(ij.x+groundSide*ij.y);
    surface=texelFetch(cloud,source+ivec3(3,0,0),0);
    float opacity=texelFetch(cloud,source,0).w;
    bool near=spacing<4.;
    // Each farther level is fully opaque before the nearer one fades out: two
    // half-faded levels together are not opaque, and the sky shows through ridges.
    p.w=opacity*(near?nearGroundFade(d):smoothstep(76.,90.,d)*middleGroundFade(d))*(1.-airGround().y);
    vec2 grade=s.xy;
    float sigma=spacing*.90;
    q=tilt(grade,atan(grade.y,grade.x+.0000001));
    s=vec4(sigma*sqrt(1.+dot(grade,grade)),sigma,near?.074:.105,3.);
    groundCenter.z=sigma;
    p.z-=near?.047:.11;
    if(shore>0.&&shore<12.)surface.rgb=beachTint(surface.rgb,shore,swash(p.y));
  }else if(batchKind==-1){
    p.w*=max(smoothstep(154.,170.,distance(p.xy,eye.xy)),airGround().x);
  }
  if(batchKind==4||batchKind==7||batchKind==9)detailSeed+=vec3(.731,.419,.277)*float(instance%modelLength);
  if(batchKind==4)growCover((instance%modelLength)*coverStride,p,s,q,surface);
  if(batchKind==7)growGravel(instance%modelLength,p,s,q,surface);
  if(batchKind==9)growRock(instance%modelLength,uint(firstSplat+modelIndex),p,s,q,surface);
  if(batchKind==0||batchKind==3||batchKind==8){
    if(int(surface.a)>=M_looseLeaf&&int(surface.a)<=M_looseStone)looseType=int(surface.a)-M_looseLeaf+1;
  }
  if(batchKind==10)growRain(instance,p,s,q,surface);
${compact?`  if(batchKind<=0||batchKind==4||batchKind==7){
    if(tracksNear&&distance(p.xy,eye.xy)<70.)trackPress=trackPressAt(ivec2(floor(p.xy/${trackCell})),snow.x>0.?1:0,trackOffset);
  }
`:`  // Tyre tracks press the ground splats near the camera: soil and sand sink into
  // ruts and grass is flattened. Paved splats only lose their snow (light hook).
  if(tracksNear&&!rigid&&(batchKind==-1||batchKind==-2||batchKind==4||batchKind==7||surface.a==float(M_ground)
      ||surface.a==float(M_grass)||surface.a==float(M_duneSand)||surface.a==float(M_roadVerge)
      ||surface.a==float(M_asphalt)||surface.a==float(M_mountainRoadPaint))&&distance(p.xy,eye.xy)<70.){
    trackPress=trackDepth(p.xy);
    bool paved=surface.a==float(M_asphalt)||surface.a==float(M_mountainRoadPaint)||pavedGrain;
    // Snow lying on the ground fills the ruts beneath it.
    if(trackPress>.003&&!paved){
      p.z-=.07*trackPress*(1.-snow.x);
      if(surface.a==float(M_grass)&&batchKind!=4){s.xyz*=1.-.55*trackPress;p.z-=.08*trackPress;}
    }
    // Bare ground that a vehicle has passed over gets its tracks per pixel (trackTint).
    if((!paved||snow.x>.001)&&surface.a!=float(M_grass)){
      trackSurface=trackOldOffset>=0||trackPassed(p.xy,1.2*max(s.x,s.y),snow.x>.001);
      if(trackOldOffset>=0)trackOldKeep=healKeep(healAge(p.xy),${healTimes.tracks.toFixed(2)});
    }
  }
`}  if(surface.a==float(M_mesaFar))p.w*=smoothstep(164.,195.,distance(eye,p.xyz));
  // The far copy of a landmark (suspension-bridge.js) takes over before the 550 m limit and fades out towards its own.
  if(surface.a==float(M_landmarkFar)){float far=distance(eye.xy,p.xy);p.w*=smoothstep(430.,520.,far)*(1.-smoothstep(${(landmarkReach*.8).toFixed(1)},${landmarkReach.toFixed(1)},far));}
  if(int(surface.a)==M_drawbridge||int(surface.a)==M_drawbridgeChain)moveDrawbridge(p,q,surface.a);
  color=surface.rgb;
${compact?compactSea:`  if(int(surface.a)==M_cliffSurf){
    // Surf against the foot of the sea cliffs (cliffs.js).
    placeCliffSurf(p,s,q,fract(surface.a));
    color*=1.+.9*storm.x;
  }else if(int(surface.a)==M_pondWater){
    placePondWater(p,fract(surface.a),color);
  }else if(int(surface.a)==M_moatWater){
    placeMoatWater(p,color,fract(surface.a),color);
  }else if(int(surface.a)==M_pondRipple){
    placePondRipple(p,s,fract(surface.a),color);
  }else if(int(surface.a)==M_masonryBed&&fract(surface.a)>.25){
    // The harbour's mortar beds give way near by, where every stone is drawn: a soft bed
    // right behind hard stones would swell through them there.
    p.w*=mix(.2,1.,smoothstep(18.,44.,distance(p.xyz,eye)));
  }else if(int(surface.a)==M_masonryStone&&fract(surface.a)>.98){
    // And the dark seal a hand behind the harbour's stones shows in their joints near by only.
    p.w*=1.-smoothstep(22.,42.,distance(p.xyz,eye));
  }else if(int(surface.a)==M_harbour){
    // Boats and buoys on the water, mirror images in the basin, surf on the armour (harbour.js).
    placeHarbour(p,s,q,fract(surface.a),color);
  }
`}  // Tail lamps burn whenever the headlights do; braking brightens them further.
  if(surface.a==float(M_tailLampLens)) color=mix(color*.67,vec3(1.,.165,.055),max(lamps.y,.82*lamps.x));
  // The boat's side lights: red to port, green to starboard.
  if(batchKind==1&&surface.a==float(M_tailLampLens)&&boatLocal>.5&&p.x>0.) color=mix(surface.rgb*.67,vec3(.10,1.,.42),.82*lamps.x);
  // The plane's navigation lights: red to port, green to starboard, white at the tail, the beacon red.
  if(batchKind==1&&surface.a==float(M_tailLampLens)&&planeLocal>.5) color=mix(surface.rgb*.67,p.y<-3.&&p.z<1.5?vec3(1.,.95,.85):p.x>.5?vec3(.10,1.,.42):vec3(1.,.165,.055),.82*lamps.x);
  if(surface.a==float(M_headlampReflector)) color=mix(color,vec3(.68,.75,.84)+color*.27,lamps.x);
  // The sports car's lamp units burn warm white.
  if(batchKind==1&&surface.a==float(M_headlampReflector)) color=mix(color,vec3(1.,.965,.88)*1.4,lamps.x*sportsLocal);
  if(surface.a==float(M_headlampBeam)) p.w*=lamps.x*.22*(batchKind==1?1.-planeLocal*smoothstep(1.,6.,planeAnim2.w):1.);
  // (The plane's navigation lights, beacon and strobes glow by day too.)
  if(surface.a==float(M_brakeGlow)) p.w*=max(max(lamps.y,.38*lamps.x),batchKind==1?.2*planeLocal:0.);
  if(batchKind==1&&(surface.a==float(M_headlampReflector)||surface.a==float(M_headlampBeam))&&!(boatLocal>.5&&p.y<-2.)){
    vec3 lampView=normalize(transpose(bodyFrame)*(eye-carPos)-p.xyz);
    // The car's cones are seen from ahead only; the searchlight's shows faintly from astern too.
    p.w*=mix(boatLocal>.5&&surface.a==float(M_headlampBeam)?.4:0.,1.,smoothstep(-.02,.16,lampView.y));
  }
  // From the pilot's seat the plane's own panes are clear (plane-form.js).
  if(batchKind==1&&planeLocal>.5){
    float toEye=length(transpose(bodyFrame)*(eye-carPos)-p.xyz);
    if(surface.a==float(M_screenGlass)||surface.a==float(M_sideGlass))p.w*=smoothstep(.9,2.6,toEye);
    // What is closer to the eye than a hand's breadth (the roof over the pilot's head) is not drawn.
    // and neither is skin so near that its splats would be blurred patches across the view.
    else p.w*=smoothstep(.22,.5,toEye)*mix(smoothstep(.075,.04,max(s.x,max(s.y,s.z))/toEye),1.,smoothstep(1.,1.5,toEye));
    // The plane's skins are flat discs whose third axis looks out of the surface, and they
    // are seen from that side only. The engine blends what lies within a hand's breadth
    // behind the nearest surface into it: without this the two skins of the fin, a lining
    // behind the door or the floor over the belly would show through one another.
    if(planeSided>.5&&s.w<5.&&s.z<.35*min(s.x,s.y)&&surface.a!=float(M_screenGlass)&&surface.a!=float(M_sideGlass)){
      vec3 toward=transpose(bodyFrame)*(eye-carPos)-p.xyz;
      p.w*=smoothstep(-.3,-.08,dot(rotateQ(vec3(0,0,1),q),normalize(toward)));
    }
    // Crew, seats, panel and lining are seen through the openings only. The engine blends
    // what stands within a hand's breadth behind a skin into it, and the pilot's elbow is that
    // near the door: so the sight line from a splat of the cabin to an eye outside is followed
    // to where it leaves the cabin, and the splat is drawn if that is a pane.
    if(planeCabin>.5){
      vec3 at=transpose(bodyFrame)*(eye-carPos);
      vec3 lo=vec3(-.555,-1.42,.93),hi=vec3(.555,.72,1.96);
      if(any(lessThan(at,lo))||any(greaterThan(at,hi))){
        vec3 from=clamp(p.xyz,lo+.004,hi-.004),d=at-from;
        vec3 reach=(mix(lo,hi,step(0.,d))-from)/(abs(d)+1e-5)*sign(d+1e-6);
        float t=min(reach.x,min(reach.y,reach.z));
        vec3 leave=from+d*t;
        // The lower edge of the panes: door, rear window (rising aft), windscreen (rising to the nose).
        float edge=1.52+.15*smoothstep(.30,.72,leave.y)+.09*clamp((-.58-leave.y)/.8,0.,1.);
        float open=0.;
        if(t==reach.x)open=smoothstep(edge-.012,edge+.02,leave.z);
        else if(t==reach.y)open=d.y>0.?smoothstep(1.66,1.69,leave.z):0.;
        else open=d.z>0.?max(smoothstep(.27,.31,leave.y),smoothstep(-.64,-.60,leave.y)*smoothstep(.45,.42,abs(leave.x))):0.;
        p.w*=open;
      }
    }
  }
  origin=carPos;orientation=bodyFrame;
  if(batchKind==1&&s.w>=5.){
    mat4 wheel=wheelPose[int(s.w)-5];
    p.xyz-=wheel[3].xyz;
    // The machined rim picks up the sky above and the road below. Keep the
    // reflection level as the spokes rotate and leave the tyre in shade.
    if(sportsLocal>0.){
      float height=(mat3(wheel)*p.xyz).z;
      float metal=smoothstep(.22,.55,color.g);
      color*=1.+sportsLocal*metal*mix(-.27,.20,smoothstep(-.16,.19,height));
    }
    // The wheel turns about its hub; the spring moves the hub along the body's up axis.
    origin+=bodyFrame*(wheel[3].xyz+vec3(0.,0.,wheel[3].w));
    orientation=bodyFrame*mat3(wheel);
  }
  // The boat is a thin shell of flat splats that carry their outward normal (boat-form.js).
  // What looks away from the eye is its inside, and is not drawn: so the lit cockpit does not
  // shine through the topsides. Glass and the flag are seen from both sides (q.w < 0).
  if(batchKind==1&&boatLocal>.5&&q.x>=0.&&s.z<.35*min(s.x,s.y)){
    vec3 outward=orientation*rotateQ(vec3(0,0,1),q);
    p.w*=smoothstep(-.03,-.005,dot(outward,normalize(eye-origin-orientation*p.xyz)));
  }
  if(batchKind==1&&boatLocal>.5&&carWater.x>.5){
    // Clip only the hull. Cars wading across a shoreline use the actual
    // water mesh, including at the independently transformed wheels.
    vec3 at=origin+orientation*p.xyz;
    float level=carWater.y+dot(waterGradient,at.xy-carPos.xy);
    float under=level-at.z+.010*sin(seconds*1.9+at.x*3.1+at.y*2.3);
    bool dry=abs(p.x)<.80&&p.y>-1.45&&p.y<.70&&p.z>.50;
    if(under>-.065&&!dry){
      float broken=clamp(.78+.22*sin(at.x*11.+at.y*8.+seconds*1.3)*sin(at.x*5.-at.y*7.-seconds*.7)+.2*sin(at.x*4.1+at.y*5.3+seconds*.9),0.,1.);
      color=mix(color,vec3(.84,.92,.93),.62*carWater.z*broken*smoothstep(-.060,-.020,under)*(1.-smoothstep(.0,.035,under)));
      color=mix(color,color*vec3(.26,.58,.62)+vec3(0.,.025,.035),smoothstep(.005,.04,under));
      p.w*=1.-smoothstep(.0,.075,under);
    }
  }
  if(batchKind==6){
    // Project the stepped silhouette of the chassis, bonnet and cabin onto
    // the local wheel contact plane. Each sample has its own soft footprint.
    int row=instance/9,col=instance%9;
    vec2 sampleXY=vec2(float(col-4)*.205,float(row-9)*.206)*vec2(1.+.06*carMorph,1.+.10*carMorph);
    float h=mix(.74,.66,carMorph)+mix(.67,.36,carMorph)*(1.-smoothstep(.76,1.21,abs(sampleXY.y)));
    // The boat: its hull's outline (narrowing to the stem), thrown onto the water at its waterline.
    float waterline=${boatLines.waterline.toFixed(2)}*boatMorph;
    if(boatMorph>0.){
      vec2 hull=vec2(float(col-4)*.235*(1.-.9*smoothstep(.2,1.,float(row-9)/9.)),float(row-9)*.31+.2);
      sampleXY=mix(sampleXY,hull,boatMorph);
      h=mix(h,.62,boatMorph);
    }
    vec3 incoming=transpose(bodyFrame)*normalize(${sunVector});
    vec2 projected=sampleXY-incoming.xy/max(.25,incoming.z)*h;
    // On the water the stage shades the surface round the hull itself (carShadowAt): one shade.
    p=vec4(projected,.025+waterline,.25*smoothstep(0.,.32,1.02-abs(sampleXY.x))*carSolid*(1.-boatMorph)*(1.-carWater.x)*(1.-planeMorph));
    s=vec4(.224,.219+.11*boatMorph,.016,0.);q=vec4(1,0,0,0);
    surface=vec4(.10,.091,.088,float(M_plain));color=surface.rgb;
  }
  if(batchKind==2){
    int npc=firstTree+instance/modelLength;
    mat4 pose=trafficPose[npc];orientation=mat3(pose);origin=pose[3].xyz;
    if(s.w>=5.){
      // A wheel: roll about its axle, and steer the front pair about the upright through the hub.
      int wheel=int(s.w)-5;
      vec4 geometry=trafficWheel[int(pose[2].w)];
      vec3 hub=vec3((wheel%2==0?-1.:1.)*geometry.w,wheel<2?geometry.x:geometry.y,geometry.z),arm=p.xyz-hub;
      float roll=pose[0].w,steer=wheel<2?pose[1].w:0.;
      arm.yz=vec2(cos(roll)*arm.y+sin(roll)*arm.z,cos(roll)*arm.z-sin(roll)*arm.y);
      arm.xy=vec2(cos(steer)*arm.x+sin(steer)*arm.y,cos(steer)*arm.y-sin(steer)*arm.x);
      p.xyz=hub+arm;
    }
    const vec3 paint[10]=vec3[10](vec3(.35,.52,.52),vec3(.68,.30,.20),vec3(.84,.80,.66),vec3(.24,.32,.44),vec3(.70,.62,.34),vec3(.58,.68,.67),
      vec3(.86,.86,.84),vec3(.22,.36,.27),vec3(.52,.16,.15),vec3(.42,.43,.45));
    // The model stores how bright each panel is; the car's number picks its colour.
    if(surface.a==float(M_trafficPaint))color=paint[npc%10]*(color.r*1.25);
    if(surface.a==float(M_trafficTailLamp))color=mix(color*(night?.90:.77),vec3(1.,.125,.035),pose[3].w);
    if(surface.a==float(M_trafficHeadlamp))color=mix(color,vec3(1.,.98,.91),night?.94:.43);
  }
  if(batchKind==3||batchKind==5||batchKind==8){
    int pk=poseOffset+2*(firstTree+instance/modelLength);
    ivec3 loc=ivec3(pk%2048,(pk/2048)%cloudRows,pk/2048/cloudRows);
    vec4 pos=texelFetch(cloud,loc,0), rot=texelFetch(cloud,loc+ivec3(1,0,0),0);
    origin=pos.xyz;detailSeed+=origin;
    orientation=mat3(rot.x,rot.y,0.,-rot.y,rot.x,0.,0.,0.,1.);
    p.xyz*=pos.w;s.xyz*=pos.w;
    if(batchKind==8&&abs(rot.z)>2.){
      float wilt=clamp(abs(rot.z)-2.,0.,1.);
      color=mix(color,vec3(.62,.42,.19)*(.52+dot(color,vec3(.3,.55,.15))),wilt);
      p.z*=1.-.4*wilt;
    }else color*=abs(rot.z);
    // A tree has no facade width or slope, so the last pose component
    // can thin its leaves while leaving the trunk and branches standing.
    if(batchKind==3&&rot.w<1.&&treeLeaf(int(surface.a),surface.rgb))p.w*=rot.w;
    if(batchKind==5){p.x*=rot.w;s.x*=rot.w;}
    if(batchKind==8){
      vec2 grade=(vec2(mod(rot.w,256.),floor(rot.w/256.))-128.)*.01;
      orientation[0].z=dot(grade,orientation[0].xy);
      orientation[1].z=dot(grade,orientation[1].xy);
    }
    // Crops and other soft plants (a negative tint marks them) that a car has
    // pushed through lie bent over in the direction it drove. Each splat reads the
    // swath where its own stalk stands, so a group of plants is only partly flattened
    // at the edge of the swath. The splats stay the same; only their pose changes.
    if(batchKind==8&&rot.z<0.&&tracksNear&&looseType==0){
      // Small plants are pressed down, not turned: everything above the ground is
      // pushed over in the driving direction by its height, so stalks and spikes lie
      // down while cushions, leaf rosettes and flower heads stay flat and are pressed
      // onto the ground. The axes hook shears the splat's shape the same way.
      vec2 bend=trackBend(origin.xy+(orientation*vec3(p.xy,0.)).xy);
      if(bend.x>.01){
        float h=fract(sin(dot(floor(p.xy*2.)+origin.xy,vec2(12.9898,78.233)))*43758.5453);
        float angle=bend.x*(1.22+.26*h),heading=bend.y+(h-.5)*.6;
        p.xyz=pressFlat(p.xyz,orientation,angle,heading);
        color*=1.-.4*bend.x;
      }
    }
    if(batchKind==3&&rot.z<0.&&tracksNear){
      // A young tree falls as a whole about its root; its foot stays where it is.
      vec2 bend=trackBend(origin.xy);
      if(bend.x>.01){
        float h=fract(sin(dot(origin.xy,vec2(12.9898,78.233)))*43758.5453);
        float angle=bend.x*(1.16+.30*h)*smoothstep(.04,.22,p.z),heading=bend.y+(h-.5)*.9;
        mat3 lay=inverse(orientation)*bendOver(angle,heading)*orientation;
        p.xyz=lay*p.xyz;
        vec3 axis=normalize(inverse(orientation)*vec3(-sin(heading),cos(heading),0.));
        vec4 turn=vec4(cos(angle*.5),sin(angle*.5)*axis);
        q=vec4(turn.x*q.x-dot(turn.yzw,q.yzw),turn.x*q.yzw+q.x*turn.yzw+cross(turn.yzw,q.yzw));
        color*=1.-.16*bend.x;
      }
    }
    if(surface.a==float(M_leafSpray)||surface.a==float(M_coniferMass)){
      vec3 crown=orientation*normalize(vec3(p.xy,p.z-5.8*pos.w));
      color*=.85+.22*dot(crown,normalize(${sunVector}));
    }
    if(surface.a>=float(M_pineCrown)&&surface.a<=float(M_oliveCrown)){
      bool olive=surface.a>=float(M_oliveLeaf);
      vec3 crown=orientation*normalize(vec3(p.xy,.66*(p.z-(olive?4.8:5.7)*pos.w)));
      float light=clamp(.27+.77*dot(crown,normalize(${sunVector}))+(surface.a==float(M_pineTuft)?.16:0.),0.,1.);
      float dry=clamp((abs(rot.z)-.88)/.22,0.,1.);
      color*=mix(vec3(.71,.74,.72),olive?vec3(1.13,1.11,1.03):vec3(1.24,1.15,.84),light);
      color*=vec3(.96+.09*dry,1.,1.04-.11*dry);
    }
    // Siblings of one template differ in tint, crown shape and lean (realism-detail.js).
    if(batchKind!=5)instanceVariety(p,q,color,pos.xyz,pos.w,batchKind==3,surface.a);
    float d=lodRange(pos.xy);
    // The sun view casts with the detail of an instance at least lightDetail metres away.
    if(pass==6)d=max(d,batchKind==5?95.:lightDetail);
    else d*=realism.y;
    float farMix=batchKind==8?smoothstep(52.,93.,d):batchKind==5?smoothstep(54.,90.,d):smoothstep(100.,175.,d);
    if(batchKind==8)p.w*=1.-smoothstep(168.,212.,d);
    if(surface.a==float(M_barkGrain)||surface.a==float(M_nearFoliage)||looseType==3)p.w*=1.-smoothstep(25.,42.,d);
    // Close up, where the fine leaves of the near level are drawn, the leaves of the
    // middle level are a little smaller: the crown breaks into finer leaves with gaps.
    // The soft sprays of a conifer (type 9 or 10, conifers.js) thin out to the cores of its twigs, which the needle
    // shoots clothe, and further still within arm's reach, where they would hang before the eye as blurs.
    else if(batchKind==3&&modelIndex>=treeCoarse&&foliageMaterial(int(surface.a)))s.xyz*=mix(s.w==9.?.62:s.w==10.?.8:.86,1.,smoothstep(25.,42.,d))*(s.w>=9.?mix(.5,1.,smoothstep(2.5,9.,d)):1.);
    if(surface.a==float(M_coniferMass))p.w*=mix(.48,1.,farMix);
    if(batchKind==3&&(surface.a==float(M_foliageMass)||surface.a==float(M_pineCrown)||surface.a==float(M_oliveCrown))){
      // The old distant crowns used to mask the branches in front of the
      // player. Trade their optical density for the finer, connected shoots.
      float canopy=smoothstep(38.,161.,d);
      p.w*=mix(.027,1.,canopy);
      s.xyz*=mix(.64,1.,canopy);
    }
    if(modelIndex>=treeCoarse)p.w*=1.-farMix;
    else if(surface.a==float(M_farStandIn)||surface.a==float(M_windowGlassFar)||int(surface.a)==M_officeGlassFar)p.w*=farMix;
  }
${compact?'  if(batchKind==0){\n':''}  if(s.w==2.&&surface.a>=float(M_sunDisc)){
    vec3 sun=normalize(${sunVector});
    // Rotate positive Z onto the sun; this quaternion also aligns the scattering ellipsoids.
    float w=sqrt((1.+sun.z)*.5);
    vec4 toSun=vec4(w,-sun.y/(2.*w),sun.x/(2.*w),0.);
    if(surface.a==float(M_star)){
      p.w*=float(night);
    }else if(surface.a>=float(M_stormCloud)){
      if(surface.a==float(M_stormCloud)||surface.a==float(M_rainShaft)){
        p.xy=mod(p.xy+vec2(.80,.31)*seconds-eye.xy+cloudPeriod*.5,cloudPeriod)-cloudPeriod*.5;
        vec2 column=airColumn(p.xy+eye.xy);
        p.w*=surface.a==float(M_rainShaft)?column.r:max(storm.x,.74*column.g);
        p.z=cloudAltitude(p.xy+eye.xy,p.z)-eye.z;
        // The deck is a ceiling round the eye (one tile of 490 m): an eye that climbs out over it
        // leaves it below and behind, under the murk of the storm's haze.
        p.w*=1.-smoothstep(40.,160.,-p.z);
        // A lowered cloud spreads into a flat, thinner bank of mist, and thins out
        // around the eye instead of cutting the view with its near side.
        {float settle=1.-smoothstep(0.,.6,cloudLift.x);s.xy*=1.+1.3*settle;s.z*=1.-.5*settle;p.w*=1.-.45*settle;}
        p.w*=1.-smoothstep(cloudPeriod*.40,cloudPeriod*.50,max(abs(p.x),abs(p.y)));
        color*=1.+.65*storm.y;
      }else{
        p.w*=int(surface.a)==M_lightningBolt+int(storm.z)?storm.x*storm.y:0.;
        p.xyz+=lightningAnchor-eye;
      }
    }else if(surface.a==float(M_sunDisc)){
      p.xyz=rotateQ(p.xyz,toSun);q=toSun;
      p.w*=(1.-storm.x)*(1.-snow.y);
      if(night){color=vec3(.69,.75,.80);if(s.x>10.)p.w*=.16;}
    }else if(surface.a==float(M_rainbow)){
      placeRainbow(p,q,sun,night);
    }else{
      vec2 wind=surface.a==float(M_cirrus)?vec2(${cirrusWind}):vec2(2.85,.88);
      // Over a rain shower (showers.js) the cumulus is its deck: lower, broader, denser and
      // dark below, its high towers still in the sun. The map drifts with the field, so a
      // cloud reads it where it was built.
      float deck=0.,built=p.z;
      if(showers.w>0.&&surface.a==float(M_cumulus)){
        deck=showers.w*textureLod(showerMap,p.xy*showers.z+.5,0.).b;
        float lowness=1.-smoothstep(150.,290.,built);
        p.z-=deck*clamp(.5*(p.z-66.),0.,30.);
        // The flat pads of the cloud bases swell into the deck's underside; the puffs spread.
        if(s.z<.4*s.x){s.xy*=1.+.35*deck*lowness;s.z*=1.+1.6*deck;}
        else{s.xy*=1.+.8*deck*lowness;s.z*=1.+.3*deck;p.w=mix(p.w,min(.93,p.w*1.5),deck*lowness);}
      }
      p.xy=mod(p.xy+wind*seconds-eye.xy+1320.,2640.)-1320.;
      if(bedMoved&&surface.a==float(M_cumulus)){
        float cloudWater=airColumn(p.xy+eye.xy).g;
        s.xyz*=1.+cloudWater*vec3(.62,.62,.48);
        p.w=mix(p.w,min(1.,p.w*2.15),cloudWater);
        color*=1.-.24*cloudWater;
      }
      p.z=cloudAltitude(p.xy+eye.xy,p.z)-eye.z;
        // A lowered cloud spreads into a flat, thinner bank of mist, and thins out
        // around the eye instead of cutting the view with its near side.
        {float settle=1.-smoothstep(0.,.6,cloudLift.x);s.xy*=1.+1.3*settle;s.z*=1.-.5*settle;p.w*=1.-.45*settle;}
      // An eye in the air (more than 60 to 120 m over the floor of the clouds) sees the clouds
      // thin out within 300 m of it: it flies through them as through haze, never into a white
      // wall, and banks at its own height stand off at a distance.
      {float aloft=smoothstep(60.,120.,eye.z-cloudBase(eye.xy));p.w*=1.-aloft*(1.-smoothstep(90.,300.,length(p.xyz)));}
      // The field repeats every 2.64 km round the eye: it thins out in a circle well inside that
      // square, so that no bank crosses the repeat and no straight edge shows from the air.
      p.w*=1.-smoothstep(1020.,1310.,length(p.xy));
      if(int(surface.a)==M_sunShaft){
        float drop=fract(surface.a)*512.*cloudLift.x;
        p.xyz-=sun*drop/max(.24,sun.z);q=toSun;s.z/=max(.24,sun.z);
        float forwardScatter=.43+.91*pow(max(0.,dot(normalize(p.xyz),sun)),3.);
        p.w*=forwardScatter*(night?0.:(1.-storm.x)*(1.-snow.y))*(1.-godrayShafts);
      }else if(surface.a==float(M_cumulus)){
        vec3 normal=rotateQ(vec3(0,0,1),q);
        float direct=smoothstep(-.40,.86,dot(normal,sun));
        color*=mix(vec3(.74,.81,.91),vec3(1.,1.,.99),direct);
        // A shower's cloud is the same cloud, denser: little light comes through it, least to its
        // underside; its high towers and its top stay in the sun. By its own faces, from wherever
        // it is seen.
        float below=1.-smoothstep(-.5,.3,normal.z),low=1.-smoothstep(120.,300.,built);
        color*=mix(vec3(1),vec3(.33,.36,.42),deck*low*mix(.45,1.,below)*(1.-.6*direct));
      }else if(surface.a==float(M_showerShaft)){
        // Rain under a shower: close by the drops themselves and the grey veil of the haze
        // (lighting.js) take over, so the shafts fade out round the eye, the broad veils first.
        float near=length(p.xy);
        p.w*=showers.w*(s.x>20.?smoothstep(90.,260.,near):smoothstep(35.,110.,near));
      }
      // Condensate gives way to the rotating cloud at the same world location.
      if(cellOn)p.w*=1.-smoothstep(.30,.97,cellGloomAt(eye.xy+p.xy));
      // Without the composite's haze (which hazes the cloud layer by its own depth) a little grey far out.
      if(litSwitch.y<.5)color=mix(color,vec3(.76,.80,.83),.25*smoothstep(630.,1220.,length(p.xy)));
    }
  }
${compact?'  }\n':''}  if(surface.a==float(M_streetlampGlow))p.w*=float(night);
  // Obstruction lamps flash together; their faint halo only shows in the dark.
  if(surface.a==float(M_aviationLight)&&p.w<.5)p.w*=float(night)*step(.45,fract(seconds*.62));
  if(surface.a>=float(M_beaconLamp)&&surface.a<=float(M_beaconHalo)){
    float angle=6.28318530718*seconds/${beaconPeriod}.;
    vec2 axis=vec2(cos(angle),sin(angle));
    // Two opposite beams: the lens flashes when either one points at the eye.
    float sweep=pow(abs(dot(axis,normalize(eye.xy-p.xy))),42.);
    // Lit at night, in a thunderstorm and from dusk; the beams show less before it is dark.
    p.w*=harbourDark();
    if(int(surface.a)==M_beaconBeam){
      p.w*=mix(.4,1.,max(float(night),storm.x));
      float range=fract(surface.a)*512.;
      if(range>=256.){range-=256.;axis=-axis;}
      p.xy+=axis*range;p.z-=range*.007;
      q=vec4(cos(.5*angle),0.,0.,sin(.5*angle));
      p.w*=.80+.45*sweep;
    }else if(surface.a==float(M_beaconHalo))p.w*=.20+2.8*sweep;
  }
  if(surface.a==float(M_duneSand)){
    vec3 n=rotateQ(vec3(0,0,1),q);
    if(duneOffset>=0){
      // The fragment stage lights the sand by the dune's slope at each pixel.
      duneSpot=vec4(p.xyz,1.);duneSlope=-n.xy/max(n.z,.3);
    }else{
      float incidence=max(0.,dot(n,sunDirection));
      color*=mix(vec3(.43,.39,.38),vec3(1.13,1.12,1.05),smoothstep(.26,1.,incidence));
      float shelter=clamp(.055*(p.z+12.),0.,1.)*(1.-incidence);
      color=mix(color,color*vec3(.86,.87,.94),shelter);
    }
  }
  if(int(surface.a)==M_waterfallRivulet){
    float cycle=fract(seconds*1.14+fract(surface.a));
    p.xyz-=rotateQ(vec3(0,0,(cycle-.5)*3.1),q);
    p.w*=.18+.82*sin(3.141593*cycle);
  }else if(int(surface.a)==M_waterfallSpray){
    float seed=fract(surface.a),cycle=fract(seconds*(.52+.20*seed)+seed);
    vec2 spread=vec2(-.48,.877)+.65*vec2(cos(seed*39.),sin(seed*39.));
    p.xy+=spread*cycle*1.34;p.z+=1.46*cycle*(1.-.55*cycle);
    s.xyz*=.76+.69*cycle;p.w*=sin(3.141593*cycle);
  }
  if(surface.a==float(M_mistBank))p.x+=1.8*sin(seconds*.10+p.y*.021);
${compact?compactEvents:`  // Meteor craters: one read of the impact map moves, turns and tints the splat.
  // It draws each splat's own random numbers from where the splat lies, so it
  // comes before anything that moves with the time.
  impactSplat(p,s,q,surface,color,origin,pavedGrain);
  // Wildfire (fire-shader.js): what the fire map says has burnt here, burns now or glows.
  fireSplat(p,s,q,surface,color,origin);
  // Lava (lava-shader.js): the ground lifted onto the flows, what they bury, the snags of trees.
  lavaSplat(p,s,q,surface,color,origin);
`}${moveBed}${riftShader}  // Grass sways a little; not where the storm has laid it flat.
  if(surface.a==float(M_grass))p.x+=.028*sin(seconds*1.6+p.x*.6+p.y*.4)*(1.-smoothstep(.1,.4,stormWind));
  if(batchKind==0||batchKind==3||batchKind==4||batchKind==7||batchKind==8){
    if(looseType>0&&p.w>.001){
      if(batchKind==3||batchKind==8)origin+=stirGround((origin+orientation*p.xyz).xy,q);
      else p.xyz+=stirGround(p.xy,q);
    }
  }
  // At the start of a game the world builds itself around the car (assemble.js).
  assembleSplat(p,s,surface,origin,pavedGrain);
  rigid=(batchKind>0&&batchKind<4)||batchKind==5||batchKind==6||batchKind==8;
  viewCentred=s.w==2.;
  bool moving=rigid,sky=viewCentred;
  mirrorInPond(rigid,p,origin,color);`,
visibility:`  // Inside a broad puff the closest point of the ray can move behind
  // the camera. Thin it before that plane cuts through the image.
  if(sky)p.w*=smoothstep(.65,1.15,length(delta)/bound);
  if(s.w==4.){
    // Tufts and grains go by their distance on the map, from the air too: the ground under a
    // high eye keeps its speckle (the draw call sets the reach of each level by the height).
    float d=length(delta.xy);
    p.w*=(coverFade.y>0.?smoothstep(coverFade.x,coverFade.y,d):1.)*(1.-smoothstep(coverFade.z,coverFade.w,d));
  }
  // Nothing beyond 550 m is drawn, except the sky and a landmark's far copy with its lamps.
  bool landmark=surface.a==float(M_landmarkFar)||((surface.a==float(M_streetlampBulb)||surface.a==float(M_aviationLight))&&batchKind==0);
  if(farBatch>0){
    // The far view: the world beyond the land drawn in full, out to the horizon, at every height
    // of the eye; it ends in the haze (lighting.js), not at an edge.
    // Trees and houses change over by their true distance, the land by the distance on the map.
    float d=batchKind==3||batchKind==5?length(vec3(delta.xy,farView.y)):length(delta.xy);
    p.w*=smoothstep(coverFade.x,coverFade.y,d)*(1.-smoothstep(coverFade.z,coverFade.w,d));
  }else if(!(sky||dot(delta.xy,delta.xy)<(landmark?${landmarkReach.toFixed(1)}*${landmarkReach.toFixed(1)}:550.*550.)
    // (The pools' splats are placed in the world only as far as they mean to be: from the air
    // the eruption's fountain and the foot of its column stay in the world out to some 3 km,
    // eruption-pool.js.)
    ||int(surface.a)==M_wheelDust&&float(firstSplat+modelIndex)>=fireSplats.x&&float(firstSplat+modelIndex)<fireSplats.y))visible=false;
  // The earth is one-sided. A camera below an extrapolated tangent would
  // otherwise see its broad underside as a floating ellipse against the sky.
  if(s.w==3.&&dot(-delta,rotateQ(vec3(0,0,1),q))<0.)visible=false;
  if(pass==5&&surface.a!=float(M_asphalt))visible=false;
  // Water, spray, mist, light and dust cast no sun shadow.
  if(pass==6){
    int kind=int(surface.a);
    if(kind==M_cliffSurf||(kind>=M_waterfallRivulet&&kind<=M_waterfallSheet)
      ||kind==M_mistBank||kind==M_pondWater||kind==M_pondRipple||kind==M_headlampBeam||kind==M_brakeGlow||kind==M_streetlampBulb
      ||kind==M_streetlampGlow||(kind>=M_beaconLamp&&kind<=M_beaconHalo)||kind==M_aviationLight||kind==M_rainDrop||kind==M_wheelDust
      ||(kind==M_harbour&&fract(surface.a)>=.25))visible=false;
  }`,
category:`    counter=sky?vec4(0,1,0,0):batchKind==1?vec4(0,0,1,0):batchKind==2?vec4(0,0,0,1):vec4(1,0,0,0);`,
shade:compact?'':`  // Afloat the shade lies on the water, not on the sea bed under it (seen at a slant the two would part).
  if((batchKind==4||batchKind==7||surfaceType==M_asphalt||surfaceType==M_ground)&&!(boatMorph>.5&&carWater.x>.5&&world.z<carWater.y-.04))color*=carShadowAt(world.xy);
${carFinish}  // The seam of the morph glows like metal being re-formed.
  if(batchKind==1)color+=morphGlow;
  if(batchKind==5&&(surfaceType==M_officeGlass||surfaceType==M_officeGlassFar)){
    // Curtain walls mirror the sky. Each pane sits a little out of plane, so
    // neighbouring panes catch different parts of the sky and the sun.
    float tintIndex=floor(mod(fract(surface.a),.5)*16.+.5);
    vec3 tint=tintIndex>3.5?vec3(.55,.71,.78):tintIndex>2.5?vec3(.44,.60,.58):tintIndex>1.5?vec3(.80,.83,.86):tintIndex>.5?vec3(.86,.70,.52):vec3(.56,.76,.80);
    vec3 pane=floor(vec3(p.x*.62+3.,p.z*.31,0.))+origin*vec3(.73,1.31,.29);
    float wobble=fract(sin(dot(pane,vec3(12.9898,78.233,37.719)))*43758.5453);
    vec3 n=orientation*normalize(vec3((wobble-.5)*.11,-1.,(fract(wobble*7.3)-.5)*.09));
    vec3 view=normalize(world-eye);
    vec3 mirrored=reflect(view,n);
    vec3 sun=normalize(${sunVector});
    float facing=clamp(-dot(view,n),0.,1.);
    float fresnel=.30+.70*pow(1.-facing,5.);
    vec3 skyDome=mix(vec3(.80,.85,.88),vec3(.42,.60,.76),smoothstep(.02,.55,mirrored.z));
    // Low reflections pick up the town and the ground across the street.
    vec3 environment=mix(vec3(.30,.29,.27),skyDome,smoothstep(-.04,.10,mirrored.z+.05*(wobble-.5)));
    environment*=.90+.20*sin(9.*mirrored.x+4.*mirrored.y+7.*wobble);
    float glint=pow(max(0.,dot(mirrored,sun)),220.);
    color=mix(color,environment*tint,fresnel)+vec3(1.,.95,.84)*(2.4*glint+.10*pow(max(0.,dot(mirrored,sun)),12.));
  }
  if(!sky&&pass!=1&&pass!=4&&pass!=5&&pass!=6){
    float shadow=surveyShadow(world);
    // Where a light map covers the ground its casters include the rocks themselves.
    float mapped=shadowing.z>.5?sunMapCoverage(world):0.;
    if(rockCount>0)shadow=max(shadow,rockShade(world)*(1.-mapped));
    // The stages leave the light maps to the composite, which reads them per pixel.
    bool composite=(pass==0||box)&&shadowing.y>.5;
    if(shadowing.x>0.){
      float thrown=terrainShade(world);
      // The boat's thin shell: its flat splats carry their outward normal. A face turned from
      // the sun lies in its own shade; one turned to it asks the light map a hand's breadth
      // outside itself, so the shell does not shade itself in patches.
      vec3 shadeAt=world;float turned=0.,bounce=0.;
      if(batchKind==1&&max(boatLocal,planeLocal)>.5&&s.z<.35*min(s.x,s.y)){
        vec3 outward=bodyFrame*rotateQ(vec3(0,0,1),q);
        shadeAt+=outward*.07;turned=1.-smoothstep(-.12,.10,dot(outward,normalize(sunDirection)));
        // The flared topsides look down at the water, and the water throws part of the sun
        // back up at them: a hull afloat is never as dark in its own shade as one ashore.
        bounce=.42*smoothstep(.35,-.15,outward.z)*carWater.x;
      }
      if(mapped>0.&&!composite){
        // The splat's own half-thickness along the light keeps it from shading itself (it is a
        // caster too, and so are its neighbours of the same pebble or tuft); a broad flat disc
        // lying in the sun is thin along it, but still needs part of its width.
        vec3 along=rotateQ(rigid?transpose(orientation)*sunDirection:sunDirection,vec4(q.x,-q.yzw))/max(.0001,length(sunDirection));
        thrown=max(thrown,1.-sunMapVisibility(surfaceType==M_harbour?harbourShadeAt(surface.a,world):shadeAt,max(.5*length(s.xyz*along),.3*max(s.x,max(s.y,s.z))),0.));
      }
      shadow=max(shadow,max(thrown,turned)*shadowing.x)*(1.-bounce);
    }
    sunShade=shadow;
    // With the sky light on, a shadow takes only the sun's share (litColour in the light hook);
    // a stage then tells the composite the sun it still receives (stageShade, light hook).
    if(litSwitch.x>.5&&!night)sunShadow=sunShade;
    else if(composite)stageShade=sunShade;
    else color*=mix(vec3(1),shadowTint,sunShade);
  }
  vec3 headlightGlow=vec3(0);
  if(batchKind!=1&&batchKind!=6&&!sky&&lamps.x>.5){
    vec3 carLocal=transpose(bodyFrame)*(world-carPos);
    // The sports car's light comes from its raised pop-up lenses, as they come up.
    vec3 mount=mix(vec3(${[lampMount.x,lampMount.y,lampMount.z]}),vec3(${sportsPopupLamp.map(v=>v.toFixed(3))}),carMorph);
    // The boat's light is the searchlight on its foredeck.
    mount=mix(mount,vec3(.05,${boatLamp[1].toFixed(3)},${boatLamp[2].toFixed(3)}),boatMorph);
    // The plane's are the landing lights in its nose bowl.
    mount=mix(mount,vec3(${planeLines.lamp.map(v=>v.toFixed(3))}),planeMorph);
    float d=carLocal.y-mount.y;
    if(d>0. && d<${drivingLight.range}.){
      // The main lamps spread across both verges. Four roof spots overlap
      // nearer the horizon; all six share physical mount points with the car.
      float spread=.64+.215*d,height=.35+.095*d;
      vec2 offsets=(carLocal.x-vec2(-mount.x,mount.x))/spread;
      float v=(carLocal.z-mount.z+.050*d)/height;
      float mainPower=dot(exp(-.5*offsets*offsets),vec2(1.))*exp(-.5*v*v-d/49.)*(1.-smoothstep(66.,92.,d))*mix(1.,smoothstep(.3,1.,lampLift),carMorph);
      float r=carLocal.y-${rallyLights.y},width=.33+.098*r;
      vec4 roofOffsets=(carLocal.x-vec4(${rallyLights.x.join(',')})-r*vec4(-.057,-.016,.016,.057))/width;
      float rv=(carLocal.z-${rallyLights.z}+.026*r)/(.28+.066*r);
      float roofPower=(1.-carMorph)*(1.-boatMorph)*(1.-planeMorph)*dot(exp(-.5*roofOffsets*roofOffsets),vec4(.25))*exp(-.5*rv*rv-r/100.)*(1.-smoothstep(115.,${drivingLight.range}.,d));
      vec3 receiver=vec3(.18)+.82*clamp(color,vec3(0),vec3(1));
      headlightGlow=vec3(${drivingLight.color.map(v=>v.toFixed(2)).join(',')})*receiver*(.205*mainPower+.58*roofPower);
      // Lava crust is rough, dark glass: it gives back little of the lamps (lava-shader.js).
      headlightGlow*=1.-.65*lavaSkin;
      if(!night)color+=headlightGlow*.31;
    }
  }`,
axes:`  if(batchKind==9){ax=rockFrame[0]*s.x;ay=rockFrame[1]*s.y;az=rockFrame[2]*s.z;}
  if(bentFlat){
    // A pressed-down plant: shear the splat's axes as its position was sheared, in the
    // plant's frame, then square them up again (longest axis first) for the exact
    // ray evaluation, keeping the volume. Stalks lie down; flat cushions stay flat.
    vec3 c0=rotateQ(vec3(s.x,0,0),q),c1=rotateQ(vec3(0,s.y,0),q),c2=rotateQ(vec3(0,0,s.z),q);
    c0=orientation*(c0+c0.z*bendShear);c1=orientation*(c1+c1.z*bendShear);c2=orientation*(c2+c2.z*bendShear);
    if(dot(c1,c1)>dot(c0,c0)){vec3 t=c0;c0=c1;c1=t;}
    if(dot(c2,c2)>dot(c0,c0)){vec3 t=c0;c0=c2;c2=t;}
    if(dot(c2,c2)>dot(c1,c1)){vec3 t=c1;c1=c2;c2=t;}
    float l0=length(c0);vec3 e0=c0/l0,e1=c1-dot(c1,e0)*e0;
    float l1=max(length(e1),.00001);e1/=l1;
    vec3 e2=cross(e0,e1);
    float l2=max(abs(dot(c2,e2)),.00001);
    s.xyz=vec3(l0,l1,l2);ax=e0*l0;ay=e1*l1;az=e2*l2;
  }`,
medium:`  // A grazing sightline crosses a longer column of soil, foliage, smoke or cloud.
  thick=(s.w==3.&&pass==0)||batchKind==3||batchKind==5||batchKind==8||surfaceType==M_mistBank||surfaceType==M_grass||surfaceType==M_solidRock||surfaceType==M_mesaFar||(surfaceType>=M_waterfallRivulet&&surfaceType<=M_waterfallSheet)||sky&&p.w<.9||batchKind==11;`,
// Determine the most visible face of each modeled box.
shape:primitiveShader.shape,
exactness:`  if(s.w==3.)exact=2;else if(surfaceType==M_mountainRoadPaint)exact=1;
  stoneShape=vec3(0);
${compact?'  if(batchKind==0||batchKind==5){\n':''}  // The harbour's broad plates and its boats' planks keep their true depth at any distance:
  // a plate drawn at its middle's depth would stand in front of what lies on it or before it.
  // (So does the concrete slab of the quay, down to the small splats of its edge: the joints drawn on it
  // are sorted by its depth, and its rim must not stand before the kerb stones.)
  if((surfaceType==M_masonryStone&&max(s.y,s.z)>.56&&harbourRegion(world.xy))||(surfaceType==M_harbour&&harbourCorners(surface.a)>=0.)
    ||(surfaceType==M_asphalt&&max(s.x,s.y)>.12&&harbourRegion(world.xy)))exact=1;
  // (The plates of the industrial yard, industry-yard.js, are solid in the same way.)
  bool yardPlate=world.x>296.&&world.x<413.&&world.y> -203.&&world.y< -99.;
  if(!box&&surfaceType==M_masonryStone)shapeStone(fract(surface.a)+(harbourRegion(world.xy)||yardPlate?2.:0.),a,b,yy,l,m,reach,slope,local);
  // Planks, panes and discs of the harbour's boats are cut the same way (harbour.js).
  else if(!box&&surfaceType==M_harbour&&harbourCorners(surface.a)>=0.)shapeStone(harbourCorners(surface.a)+2.,a,b,yy,l,m,reach,slope,local);
  // (Not the harbour's and the yard's plates, which are bounded as before.)
  if(exact>0&&stoneShape.x>0.&&surfaceType==M_masonryStone&&!harbourRegion(world.xy)&&!yardPlate){
    // A ray-exact stone (suspension-bridge.js: plates of metres, seen from the deck beside them).
    // The engine bounds the silhouette of the whole Gaussian next and shapeStone has shrunk that by
    // the ratio of the linear footprint, which cuts a large rectangle seen close by. Bound the
    // rectangle's four corners in perspective instead, and choose local so that the engine's
    // mapping (splat-shader.js, exact) lands on that box.
    float c=stoneShape.x+2.*stoneShape.z+.01;
    vec2 lim=.5*viewport/focal,lo=lim,hi=-lim;bool behind=false;
    for(int i=0;i<4;i++){
      vec3 d=delta+ay*(c*float(2*(i%2)-1))+az*(c*float(2*(i/2)-1));
      float dz=dot(d,forwardDir);
      if(dz<.06)behind=true;
      vec2 t=vec2(dot(d,rightDir),dot(d,upDir))/max(dz,.06);
      lo=min(lo,t);hi=max(hi,t);
    }
    if(behind){lo=-lim;hi=lim;}
    lo=clamp(lo,-lim,lim);hi=clamp(hi,-lim,lim);
    vec2 want=mix(lo,hi,vec2(gl_VertexID%2,gl_VertexID/2));
    vec3 sf=vec3(dot(forwardDir,ax),dot(forwardDir,ay),dot(forwardDir,az))*reach;
    vec3 sr=vec3(dot(rightDir,ax),dot(rightDir,ay),dot(rightDir,az))*reach;
    vec3 su=vec3(dot(upDir,ax),dot(upDir,ay),dot(upDir,az))*reach;
    vec2 sc=vec2(dot(delta,rightDir),dot(delta,upDir));
    float szz=z*z-dot(sf,sf);
    if(z>0.&&szz>.0001){
      vec2 smid=(sc*z-vec2(dot(sf,sr),dot(sf,su)))/szz;
      vec2 shalf=sqrt(max(vec2(0),smid*smid-(sc*sc-vec2(dot(sr,sr),dot(su,su)))/szz));
      local=(want-smid)/max(shalf,vec2(1e-5))*reach;
    }else local=want*2.*focal/viewport*reach;
  }${compact?'\n  }':''}`,
light:compact?`  if(batchKind==1){
${carFinish}  }
${compactLight}`:`  bool pavedSplat=surfaceType==M_asphalt||surfaceType==M_mountainRoadPaint||pavedGrain;
  // Pressed soil, sand and grass are darker and a little wetter where the wheels have run.
  // The first pass shows at once; each further pass darkens the rut a little more.
  trackTone=vec4(0);trackPlane=vec4(0);trackSnow=vec4(0);trackKeep=trackOldKeep;
  bool trackPixel=trackSurface&&(!pavedSplat||localSnow>.001);
  if(trackPixel){
    // The ground's tracks are drawn per pixel: the fragment shader needs the plane the splat
    // lies in and what turns its colour into worn earth. Snow covers them.
    vec3 size=vec3(length(ax),length(ay),length(az));
    vec3 thinAxis=size.x<size.y?(size.x<size.z?ax:az):(size.y<size.z?ay:az);
    vec3 n=min(size.x,min(size.y,size.z))<.45*max(size.x,max(size.y,size.z))?normalize(thinAxis):vec3(0.,0.,1.);
    trackPlane=vec4(n,dot(n,delta));
    if(!pavedSplat){
      vec3 earth=trackEarth(color,surfaceType==M_duneSand);
      trackTone=vec4(clamp(earth/max(color,vec3(.03)),.3,2.5),1.-smoothstep(.05,.45,localSnow));
    }
  }else if(trackPress>.003&&!pavedSplat&&!(batchKind==4&&surfaceType==M_grass))color*=mix(vec3(1),vec3(.58,.53,.48),sqrt(trackPress));
  if(localSnow>.001&&!sky&&batchKind!=1&&batchKind!=2&&batchKind!=6&&batchKind!=10&&snowable(surfaceType)){
    // Snow settles first on flat, upward-facing splats and in patches, then covers the slopes.
    vec3 lens=vec3(length(ax),length(ay),length(az));
    vec3 thin=lens.x<lens.y?(lens.x<lens.z?ax:az):(lens.y<lens.z?ay:az);
    float flatness=1.-min(lens.x,min(lens.y,lens.z))/max(lens.x,max(lens.y,lens.z));
    float up=box?max(0.,boxFacing.z):mix(.45,abs(normalize(thin).z),flatness);
    bool foliage=surfaceType>=M_pineCrown&&surfaceType<=M_oliveCrown||surfaceType==M_leafSpray||surfaceType==M_coniferMass
      ||surfaceType==M_foliageMass||surfaceType==M_nearFoliage;
    // Needles and leaves hold snow on their upper sides; dark gaps stay between the clumps.
    if(foliage)up=max(up,.80);
    float drift=.55*snowNoise(world.xy*.075)+.30*snowNoise(world.xy*.37+17.)+.15*snowNoise(world.xy*1.9+41.);
    // Grains on the asphalt must match it, or the near road looks snowier than the road ahead.
    bool road=(surfaceType==M_asphalt||surfaceType==M_mountainRoadPaint||pavedGrain)&&impactWreck<.4;
    float amount=localSnow*1.32*(.20+.80*smoothstep(.08,.63,up));
    float cover=smoothstep(drift-.09,drift+.09,mix(.04,1.,amount)-.08);
    // Wheels push thin snow aside down to the ground; deep snow is only packed down.
    float snowPress=!trackPixel&&tracksNear&&distance(world.xy,eye.xy)<70.?snowTrackDepth(world.xy):0.;
    cover*=clamp(1.-snowPress*(1.3-.65*localSnow),0.,1.);
    if(road)cover*=.81;
    // A conifer marks the upper side of its boughs (type 9) and their underside (10); other crowns hold snow in clumps.
    if(foliage)cover*=s.w==9.?1.:s.w==10.?.22:snowHash(world.xy*3.1+world.z)<.76?1.:.52;
    float sparkle=fract(sin(dot(world.xy,vec2(12.9898,78.233)))*43758.5453);
    vec3 fresh=vec3(.91,.94,.98)*(.85+.15*up)+.05*sparkle;
    fresh*=1.-.13*snowPress;
    if(box){
      // Snow lies on a box's level faces and hardly on its upright ones (boxTones).
      boxSnow=vec3(smoothstep(drift-.09,drift+.09,mix(.04,1.,localSnow*.26)-.08),smoothstep(drift-.09,drift+.09,mix(.04,1.,localSnow*1.32)-.08),1.);
      boxBare=color;boxFresh=fresh;cover=boxSnowOn(up);
    }
    // Traffic keeps the asphalt to grey slush; the dashes stay faintly visible.
    vec3 lying=road?mix(vec3(.50,.52,.55),fresh,.88)*(surfaceType==M_mountainRoadPaint?1.15:1.):fresh;
    if(trackPixel&&!box){
      // Per pixel (trackTint): what a wheel leaves of the splat's snow. Thin snow is pushed
      // aside down to the wet ground, deep snow is packed to a greyer, shaded lane.
      float left=cover*clamp(.65*localSnow-.3,0.,1.);
      vec3 pressed=mix(color*(road?1.-.25*localSnow:.80),lying*vec3(.80,.83,.88),left);
      trackSnow=vec4(clamp(pressed/max(mix(color,lying,cover),vec3(.03)),.2,1.6),1.);
    }
    color=mix(color,lying,cover);
  }
  // Light by the time of day (lighting.js; settings.realism skylight, aerial, wet).
  // Lamps and fire shine by themselves; water, glass and mist only take the colour of the light.
  bool glows=surfaceType==M_headlampBeam||surfaceType==M_brakeGlow||surfaceType==M_tailLampLens||surfaceType==M_headlampReflector
    ||surfaceType==M_trafficTailLamp||surfaceType==M_trafficHeadlamp||surfaceType==M_streetlampBulb||surfaceType==M_streetlampGlow
    ||(surfaceType>=M_beaconLamp&&surfaceType<=M_aviationLight)||surfaceType==M_rainDrop||(surfaceType==M_wheelDust&&surface.r>1.01)
    ||(surfaceType==M_harbour&&harbourLamp(surface.a));
  bool liquid=surfaceType==M_cliffSurf
    ||(surfaceType>=M_waterfallRivulet&&surfaceType<=M_waterfallSheet)||surfaceType==M_mistBank||surfaceType==M_pondWater||surfaceType==M_pondRipple||surfaceType==M_moatWater
    ||surfaceType==M_windowGlassFar||surfaceType==M_windowGlass||surfaceType==M_officeGlassFar||surfaceType==M_officeGlass;
  bool vehicle=batchKind==1||batchKind==2;
  // Leaves, grass and cars count as facing up and let light round their edges; dunes and the
  // valley terrain are lit by their own normal in the source hook already.
  bool soft=vehicle||batchKind==4||batchKind==8||surfaceType==M_grass||surfaceType==M_leafSpray||surfaceType==M_coniferMass
    ||surfaceType==M_foliageMass||surfaceType==M_nearFoliage||(surfaceType>=M_pineCrown&&surfaceType<=M_oliveCrown)
    ||(surfaceType>=M_cornCrown&&surfaceType<=M_cornDetail);
  bool ownLight=liquid||surfaceType==M_duneSand;
  // The ground's own splats (terrain, gravel, soil, verges, roads) make up one level surface:
  // single tilted grains would light up as specks against a low sun.
  bool level=batchKind<0||batchKind==7||surfaceType==M_ground||surfaceType==M_roadVerge||pavedSplat;
  vec3 normal=vec3(0,0,1);
  if(litSwitch.x>.5&&!sky&&!glows&&!soft&&!ownLight&&!level&&batchKind!=6&&batchKind!=10){
    float flatness;normal=splatNormal(ax,ay,az,eye-world,flatness);
    // A box is lit by its face that shows the most; its other faces follow (primitive.js).
    if(box)normal=boxFacing;
  }
  // Wet roads: darker, with the sky, the sun and lamps mirrored (added after the weather below).
  float mirror=0.;vec3 sheen=vec3(0);
  float paved=pavedSplat?1.:(surfaceType==M_ground||surfaceType==M_roadVerge||surfaceType==M_duneSand||batchKind==7)
    ?(world.x>290.&&world.x<544.&&abs(world.y)<124.?.7:.3):0.;
  groundWet=litSwitch.z;
  if(showers.w>0.&&!sky&&batchKind!=6&&batchKind!=10){
    // Rain showers (showers.js). Their deck shades the sun where its shadow falls: the sun's
    // share goes, the sky still lights the land, and thrown shadows soften with it.
    if(!night){
      float shade=showers.w*showerShadeAt(world,normalize(sunDirection));
      if(litSwitch.x>.5)sunShadow=1.-(1.-sunShadow)*(1.-.94*shade);
      else color*=mix(vec3(1),shadowTint,.9*shade);
    }
    if(!moving&&(paved>0.||batchKind<0||surfaceType==M_grass)){
      // The ground is wet under the rain and along the trail the shower leaves; the trail
      // dries in patches. Roads and puddles gleam by how wet they are (groundSheen); soil and
      // sand stay dark until they are nearly dry, so the trail shows as a stripe across the land.
      vec4 here=showerAt(world.xy);
      float patches=(snowNoise(world.xy*.045)+.5*snowNoise(world.xy*.21+31.))/1.5;
      // The far ground of the air view is too coarse for the patches.
      if(farBatch==1)patches=.5;
      float wet=showers.w*clamp(here.g*1.15-.24*patches*(1.-here.g),0.,1.);
      groundWet=max(groundWet,litLevel.w*wet);
      rainSky=showers.w*here.b;
      if(!pavedSplat)color*=mix(vec3(1),vec3(.58,.54,.52),smoothstep(0.,.42,wet)*(surfaceType==M_grass?.35:1.));
    }
  }
  if(paved>0.&&!sky&&!moving&&(groundWet>.002||litLevel.z>0.))
    sheen=groundSheen(color,world,normalize(eye-world),paved,night||storm.x>.5||showerEye.x>.25,mirror);
  // At night the mirrored sky is black: a full mirror would swallow the pools of lamps and headlights.
  if(night)mirror*=.55;
  vec3 sunAt=normalize(sunDirection);
  if(!sky&&batchKind!=6&&batchKind!=10&&!glows&&!liquid&&realism.x>.5&&!vehicle&&farBatch!=1&&!box){
    // Per-splat variation and material detail on the albedo, before the light, seeded by the
    // world place (realism-detail.js). It belongs to the surface, so it stays at night too.
    // (A box keeps the colour it was built with, or the pieces of one wall would differ; its
    // faces get their grain per pixel instead, primitive.js boxGrain.)
    vec3 lens=vec3(length(ax),length(ay),length(az));
    vec3 thin=lens.x<lens.y?(lens.x<lens.z?ax:az):(lens.y<lens.z?ay:az);
    vec3 n=length(thin)>.000001?normalize(thin):vec3(0,0,1);
    if(n.z<0.)n=-n;
    color=surfaceDetail(color,world,detailSeed,n,max(lens.x,max(lens.y,lens.z)),z,surfaceType,batchKind);
  }
  if(!sky&&!night&&batchKind!=6&&batchKind!=10&&!glows){
    // Sun, sky and ground light by the splat's normal, in the colour of the hour.
    // Crowns and leaves glow when the sun shines through them (foliageBacklight, wild-flora hooks).
    bool backlit=soft&&!vehicle&&batchKind!=4&&surfaceType!=M_grass;
    float wrap=soft&&!vehicle?.45:0.;
    if(litSwitch.x>.5){
      // Light through leaves: the light model's sun term takes realism-detail.js's
      // translucency in the leaf's own glow colour (leafLight); its plain backlight stays
      // only as the fallback with settings.content.backlight off. sunShadow shades both.
      if(backlit&&contentDetail.x>.5){
        leafLight=leafTranslucency(delta,sunAt,z)*leafGlow(color)/max(color,vec3(.05))*2.;
        backlit=false;
      }
      color=litColour(color,normal,wrap,!soft&&!ownLight&&!box&&abs(normal.z)<.7&&(batchKind==0||batchKind==3||batchKind==5),
        normalize(delta),backlit);
      // A stage hands the composite the direct sun it still receives; the light maps take it there.
      if((pass==0||box)&&shadowing.y>.5)stageShade=sunReach(normal,wrap);
    }
  }
${houseLightHook.shade}  vec3 viewDir=normalize(delta);
  // The dome by the time of day and the weather (lighting.js: clear, overcast, night): the same
  // colours the haze takes, so that far land ends in the sky behind it.
  if(sky&&litSwitch.x>.5&&surfaceType==M_plain)color=skyColourAt(viewDir);
  if(sky&&!night&&litSwitch.x>.5){
    // The sky by the time of day: its colour, the glow of a low sun, clouds and the sun in its light.
    if(surfaceType==M_plain);
    else if(surfaceType==M_cumulus)color=cloudColour(color,smoothstep(-.40,.86,dot(rotateQ(vec3(0,0,1),q),normalize(sunDirection))));
    else if(surfaceType==M_cirrus||surfaceType==M_sunShaft)color=cloudColour(color,.7);
    else if(surfaceType==M_showerShaft)color=cloudColour(color,.45);
    else if(surfaceType==M_sunDisc||surfaceType==M_rainbow)color*=pow(litSun/vec3(1.,.97,.92),vec3(1./2.2));
    // (Under a shower the sky overhead is hidden by the shower's own clouds in the cloud layer.)
  }
  // The air between the splat and the eye is the composite's (lighting.js, hazeShader): one
  // atmosphere for every height of the eye, by day and night, in rain, snow and the mist of lowered
  // clouds. Only without float targets, where there is no composite, a plain mist stands in for it.
  float mist=sky||litSwitch.y>.5?0.:1.-exp(-.00175*max(0.,z-12.));
  // Haze lies in front of a shadow: the stages' shadow darkens only what the haze lets through.
  stageShade*=1.-mist;
  pigment.rgb=mix(color,night?vec3(.039,.058,.086):vec3(.75,.78,.80),mist);
  // The castle's mortar bed fills the joints and seals the wall, but the stones in
  // front of it carry the colour; near by it turns lime grey, from afar it is the wall.
  if(surfaceType==M_masonryBed)masonryBed(z,pigment.rgb,blendWeight);
  // In the harbour an underlay (plaster under corner stones, the dark behind a door's planks)
  // and the dark seal behind the joints leave the colour to what lies on or before them;
  // spray and foam are thin and need more say than the wall behind.
  // (In a thunderstorm the joints' beds weigh more, or the spray before a wall would show in its joints only.)
  if(harbourRegion(world.xy)){
    if(surfaceType==M_masonryStone&&fract(surface.a)>.965)blendWeight=fract(surface.a)>.985?mix(.05,.5,storm.x):.05;
    if(surfaceType==M_masonryBed)blendWeight=max(blendWeight,.5*storm.x);
  }
  if(surfaceType==M_harbour)blendWeight=harbourWeight(surface.a);
  // Thin wheel dust stays below the surface threshold, so it needs more say in the
  // colour of the volume than the ground right behind it.
  if(surfaceType==M_wheelDust){
    blendWeight=10.;
    // A cloud the camera is inside would only veil the whole picture; spray and foam on
    // the water (marked by the fraction of their material) stay until right in front of it.
    // The fire's pool (fire-pool.js) uses the same material; its fractions mark smoke and flames.
    float splatIndex=float(firstSplat+modelIndex);
    bool fireSplat=splatIndex>=fireSplats.x&&splatIndex<fireSplats.y;
    pigment.a*=!fireSplat&&fract(surface.a)>.25?smoothstep(.8,2.4,z):smoothstep(2.,6.5,z);
    // The fire's smoke and flames are veils.
    if(fireSplat&&!sky&&fract(surface.a)>.015)blendWeight=surface.r>1.01?-4.:-3.25;
    // (Spray in the air, fraction .75, is thin and stands before the hull: it needs more say than foam.)
    if(!fireSplat&&fract(surface.a)>.25)blendWeight=fract(surface.a)>.6?7.:1.5;
    // Foam and spray over water: the surface has
    // a depth of its own, and a flake lying on it has one depth for all of its pixels, so
    // the water would cut off the half of it that lies towards the eye. It is taken nearer
    // by its own reach (its place in the picture stays).
    if(!fireSplat&&fract(surface.a)>.4&&pass!=6)viewDepth-=2.*max(s.x,max(s.y,s.z))+.03;
    // No piece of spray is drawn in front of the boat's topside: seen from abeam it would
    // lie on the paint as white flakes. The topside is taken as a wall that leans out as
    // the hull does (0.87 m from the keel line at the water, 1.03 m at the sheer, narrowing
    // to the stem), from the boot stripe up to the sheer; a piece whose line of sight ends
    // on that wall is left out. (So it is with the side of the wading car: an upright wall
    // from the sill to the window line.)
    if(!fireSplat&&fract(surface.a)>.6&&carWater.x>.5){
      vec3 from=transpose(bodyFrame)*(eye-carPos),way=transpose(bodyFrame)*(world-carPos)-from;
      bool hull=boatMorph>.5;
      float side=from.x<0.?-1.:1.,lean=hull?.26:0.,out0=side*from.x-lean*from.z,run=side*way.x-lean*way.z;
      if(out0>(hull?.84:.92)&&run<-1e-4){
        float t=((hull?.771:.86)-out0)/run,on;
        vec3 hit=from+way*t;
        if(hull){
          // The hull narrows to the stem: the wall stands where the side is at that length.
          float taper=sqrt(max(0.,1.-pow(max(0.,(hit.y-.6)/2.45),2.)));
          t=((.87*taper-lean*${boatLines.waterline.toFixed(2)})-out0)/run;hit=from+way*t;
          on=smoothstep(-2.72,-2.58,hit.y)*(1.-smoothstep(2.75,2.95,hit.y))
            *smoothstep(${(boatLines.waterline+.05).toFixed(2)},${(boatLines.waterline+.11).toFixed(2)},hit.z-.09*smoothstep(1.5,3.,hit.y))
            *(1.-smoothstep(1.03,1.12,hit.z-.19*smoothstep(0.,3.,hit.y)));
        }else on=smoothstep(-2.2,-2.05,hit.y)*(1.-smoothstep(2.05,2.2,hit.y))*smoothstep(.36,.44,hit.z)*(1.-smoothstep(.95,1.05,hit.z));
        pigment.a*=1.-on*smoothstep(.98,1.02,t);
      }
    }
  }
  // The blur of the plane's propeller is thinner still: without more say it would show
  // against the sky and vanish before the ground (plane-form.js).
  if(batchKind==1&&planeVeil>.5)blendWeight=12.;
  if(snow.y>.001&&!night){
    // A low, bright overcast while it snows: no sun and soft light (the white murk of the falling
    // snow is the composite's haze, lighting.js; the dome takes the overcast there too).
    if(sky){
      float elev=clamp(normalize(delta).z,0.,1.);
      vec3 overcast=mix(vec3(.75,.78,.81),vec3(.56,.61,.67),smoothstep(0.,.8,elev));
      if(surfaceType!=M_plain||litSwitch.x<.5)pigment.rgb=mix(pigment.rgb,surfaceType==M_plain?overcast:.92*overcast+.08*color,snow.y);
    }else{
      float luminance=dot(pigment.rgb,vec3(.27,.58,.15));
      pigment.rgb=mix(pigment.rgb,mix(pigment.rgb,vec3(luminance),.35)*vec3(.93,.96,1.02),snow.y);
    }
  }
  if(storm.x>.001){
    if(sky&&surface.a<float(M_stormCloud)){
      float elev=clamp(normalize(delta).z,0.,1.);
      vec3 overcast=mix(vec3(.26,.292,.321),vec3(.103,.125,.165),smoothstep(.0,.73,elev));
      if(surfaceType!=M_plain)pigment.rgb=.68*overcast+vec3(.080,.085,.095)*dot(color,vec3(.30,.55,.15));
      else if(litSwitch.x<.5)pigment.rgb=overcast;
    }else if(!sky){
      if(surfaceType!=M_rainDrop){
        float luminance=dot(color,vec3(.27,.58,.15));
        pigment.rgb=mix(color,vec3(luminance),.35)*vec3(.36,.405,.46);
        if(surfaceType==M_asphalt||surfaceType==M_ground||batchKind==7)
          pigment.rgb=mix(pigment.rgb*.79,vec3(.17,.21,.23),.24*(1.-abs(normalize(delta).z)));
      }
      // (The rain's murk lies in the air between: the composite's haze, lighting.js.)
      pigment.rgb+=headlightGlow*.95;
    }
    if(storm.y>.001&&(surface.a<float(M_lightningBolt)||surface.a>float(M_lightningBolt2))){
      vec3 source=strikeCenter();
      float flash=sky?.10+.90*pow(max(0.,dot(normalize(delta),normalize(source-eye))),3.5):
        .12+.88*exp(-distance(world,source)*.006);
      pigment.rgb+=vec3(.73,.80,.91)*storm.y*flash;
    }
  }
  if(night){
    if(sky){
      if(surfaceType!=M_sunDisc&&surfaceType!=M_star){
        float h=clamp(normalize(delta).z,0.,1.);
        vec3 atmosphere=mix(vec3(.054,.080,.125),vec3(.010,.019,.050),smoothstep(.01,.60,h));
        if(surfaceType!=M_plain)pigment.rgb=atmosphere+color*vec3(.028,.033,.040);
        else if(litSwitch.x<.5)pigment.rgb=atmosphere;
      }
    }else{
      // Moon and night sky by the normal (lighting.js), or the old flat moonlight.
      vec3 moonlit=litSwitch.x>.5&&!glows?nightLight(normal):vec3(.13,.17,.22);
      // The land lies in the moon's light by its slopes (the lattices' own normals): hills,
      // valleys and the coast show faintly. The night's air is the composite's haze (lighting.js).
      if(litSwitch.x>.5&&(batchKind==-1||farBatch==1)){
        vec3 slope=rotateQ(vec3(0,0,1),q);
        moonlit=nightLight(normalize(vec3(slope.xy*2.5,slope.z)));
      }
      vec3 ambient=mix(color*moonlit,vec3(.039,.058,.086),mist);
      float emit=batchKind==1?(surfaceType==M_headlampReflector?lamps.x:surfaceType==M_tailLampLens?max(.36+.64*lamps.y,.86*lamps.x):surfaceType==M_headlampBeam?lamps.x:surfaceType==M_brakeGlow?max(lamps.y,.5*lamps.x):0.):0.;
      // The dots of the car's swarm (fast-travel.js) shine by themselves.
      if(batchKind==1)emit=max(emit,.5*swarmEmit);
      if(batchKind==2&&surfaceType==M_trafficTailLamp)emit=.66+.34*trafficPose[firstTree+instance/modelLength][3].w;
      if(batchKind==2&&surfaceType==M_trafficHeadlamp)emit=1.;
      pigment.rgb=mix(ambient,color,emit)+headlightGlow*3.2;
      pigment.rgb+=color*(streetIllumination(world)+harbourIllumination(world)*(surfaceType==M_harbour?harbourLit(surface.a):1.))*.72;
      // The harbour's pale concrete under headlights: light grey, not white.
      if(surfaceType==M_asphalt&&harbourRegion(world.xy))pigment.rgb=min(pigment.rgb,vec3(.72,.71,.68));
      // Lit windows throw warm pools onto the pavement in front of them.
      if(batchKind!=5)pigment.rgb+=(color+.05)*windowIllumination(world)*1.3;
      if(surfaceType==M_streetlampBulb||surfaceType==M_streetlampGlow)pigment.rgb=vec3(1.,.88,.62);
      if(surfaceType==M_beaconLamp||surfaceType==M_beaconBeam||surfaceType==M_beaconHalo||(surfaceType==M_harbour&&harbourLamp(surface.a)))pigment.rgb=surface.rgb;
      if(surfaceType==M_aviationLight)pigment.rgb=vec3(1.,.10,.05)*(.25+1.6*step(.45,fract(seconds*.62)));
      // Offices light whole floors of a wing; spandrel panels (fraction >= .5) stay dark.
      if(batchKind==5&&(surfaceType==M_officeGlass||surfaceType==M_officeGlassFar)&&fract(surface.a)<.49){
        uint floorSeed=scramble(uint(int(floor(origin.x/9.)+300.))*19349663u^uint(int(floor(origin.y/9.)+300.))*73856093u^uint(int(floor(origin.z/3.4))));
        if(noise(floorSeed,7u)>.38){
          vec3 tube=mix(vec3(.80,.88,.95),vec3(1.,.86,.62),noise(floorSeed,3u)*noise(floorSeed,3u));
          float interior=.55+.45*clamp(dot(surface.rgb,vec3(.38,.47,.15))*2.2,0.,1.);
          pigment.rgb=tube*(.50+.35*noise(floorSeed,5u))*interior;
        }
      }
      if(batchKind==5&&(surfaceType==M_windowGlassFar||surfaceType==M_windowGlass)){
        uint room=scramble(uint(int(floor(origin.x*5.)))*19349663u^uint(int(floor(origin.y*5.)))*73856093u^uint(int(floor(origin.z*2.))));
        float on=noise(room,11u);
        if(on>.44){
          vec3 temperature=mix(vec3(1.,.69,.34),vec3(.86,.90,.80),noise(room,2u));
          float interior=.56+.44*clamp(dot(surface.rgb,vec3(.38,.47,.15))*2.7,0.,1.);
          pigment.rgb=temperature*(.47+.40*noise(room,5u))*interior;
        }
      }
    }
  }
  // The harbour's lamps and the lighthouse are lit in a thunderstorm and from dusk too (harbour.js).
  if(!night&&!sky){
    float dark=harbourDark();
    if(dark>.001){
      if((surfaceType==M_harbour&&harbourLamp(surface.a))||(surfaceType>=M_beaconLamp&&surfaceType<=M_beaconHalo))pigment.rgb=surface.rgb;
      else pigment.rgb+=color*harbourIllumination(world)*dark*mix(.3,.55,storm.x)*(surfaceType==M_harbour?harbourLit(surface.a):1.);
    }
  }
${houseLightHook.glow}  if(!sky&&!moving&&(surfaceType==M_roadVerge||surfaceType==M_asphalt||surfaceType==M_ground||surfaceType==M_mountainRoadPaint||batchKind==7)
      &&(pass==0||pass==2||pass==3)){
    vec3 bounced=roadVehicleLight(world);
    float exposure=night?1.:mix(.047,.37,storm.x);
    pigment.rgb+=bounced*exposure*(.55+.80*dot(surface.rgb,vec3(.26,.64,.10)));
  }
  // The mirrored sky replaces part of the road's own colour; lamps and the sun add their glints.
  // A lightning flash shows in the wet road as well.
  if(storm.y>.001)sheen+=vec3(.73,.80,.91)*storm.y*mirror*.8;
  pigment.rgb=pigment.rgb*(1.-mirror)+sheen;
  pigment.rgb=impactLight(pigment.rgb,world,sky)+assembleGlow;
  pigment.rgb=fireLight(pigment.rgb,surface.rgb,world,sky,surfaceType,surface.a,delta);
  pigment.rgb=lavaLight(pigment.rgb,surface.rgb,world,sky,surfaceType,surface.a);
  if(lavaTone.x>0.){
    // The pattern of the molten surface is drawn per pixel on the splat's plane (lavaTint), as
    // the tyre tracks are; the tracks under the lava are buried.
    vec3 size=vec3(length(ax),length(ay),length(az));
    vec3 thinAxis=size.x<size.y?(size.x<size.z?ax:az):(size.y<size.z?ay:az);
    vec3 n=min(size.x,min(size.y,size.z))<.45*max(size.x,max(size.y,size.z))?normalize(thinAxis):vec3(0.,0.,1.);
    trackPlane=vec4(n,dot(n,delta));trackTone.a=0.;trackSnow.a=0.;
  }
  // Meteor fire glows by itself (its colour is stored above 1).
  if(surfaceType==M_wheelDust&&surface.r>1.01)pigment.rgb=mix(surface.rgb,pigment.rgb,.25);
  // White water never outshines the sea it lies on: in a thunderstorm and at night it is
  // a little lighter than the water round it, no more. (Glowing pieces, stored above 1, are no water.)
  // (Nor are the smoke and steam of the fire's and the eruption's pools, which are lit from below.)
  float poolIndex=float(firstSplat+modelIndex);
  if(surfaceType==M_wheelDust&&fract(surface.a)>.25&&surface.r<=1.01&&!(poolIndex>=fireSplats.x&&poolIndex<fireSplats.y)){
    if(night)pigment.rgb=min(pigment.rgb,vec3(.11,.17,.22));
    else if(storm.x>.5)pigment.rgb=min(pigment.rgb,vec3(.235,.325,.39));
  }
  if(litSwitch.w>.5){
    // With the tone curve on, lamps, the sun, lightning and fire may be brighter than white;
    // the composite's bloom spreads that light.
    bool dark=night||storm.x>.5;
    float gain=1.;
    if(sky&&surfaceType==M_sunDisc)gain=s.x>10.?1.25:night?1.8:6.;
    else if(sky&&surfaceType>=M_lightningBolt&&surfaceType<=M_lightningBolt2)gain=3.5;
    else if(sky&&surfaceType==M_star)gain=1.4;
    else if(sky&&surfaceType==M_rainbow)gain=1.7;
    else if(surfaceType==M_streetlampBulb)gain=night?4.:1.;
    else if(surfaceType==M_streetlampGlow)gain=1.6;
    else if(night&&(surfaceType==M_windowGlass||surfaceType==M_windowGlassFar||surfaceType==M_officeGlass||surfaceType==M_officeGlassFar))gain=1.5;
    else if(surfaceType==M_beaconLamp)gain=3.;
    else if(surfaceType==M_harbour&&harbourLamp(surface.a))gain=2.6;
    else if(surfaceType==M_beaconHalo||surfaceType==M_beaconBeam)gain=1.4;
    else if(surfaceType==M_aviationLight)gain=2.;
    else if(batchKind==1&&surfaceType==M_headlampReflector)gain=1.+lamps.x*(dark?2.6:.8);
    else if(batchKind==1&&surfaceType==M_headlampBeam)gain=dark?1.4:1.;
    else if(batchKind==1&&(surfaceType==M_tailLampLens||surfaceType==M_brakeGlow))gain=1.+max(lamps.y,.5*lamps.x)*(dark?1.8:.6);
    else if(batchKind==2&&surfaceType==M_trafficHeadlamp)gain=dark?3.:1.;
    else if(batchKind==2&&surfaceType==M_trafficTailLamp)gain=dark?2.:1.;
    else if(surfaceType==M_wheelDust&&surface.r>1.01)gain=1.6;
    else if(batchKind==1&&swarmEmit>0.)gain=1.+swarmEmit*(dark?.6:.15);
    pigment.rgb*=gain;
  }
  // The boat's lamps light the boat round them.
  if(lamps.x>.01&&boatMorph>.5){
    float lampGain=lamps.x*(night||storm.x>.5?1.:.2);
    if(batchKind==1&&boatLocal>.5&&surfaceType!=M_headlampBeam&&surfaceType!=M_brakeGlow)pigment.rgb+=(.25+.75*surface.rgb)*boatWash(p.xyz)*lampGain;
  }
  // Local cloud illumination only. The composite shades the whole scene.
  if(batchKind==11)pigment.rgb=cellColour(surface.rgb,headlightGlow);${primitiveShader.light}`,
shapeTint:compact?primitiveShader.compactShapeTint:primitiveShader.shapeTint,
fragmentTint:compact?'':`    if(trackTone.a>0.||trackSnow.a>0.)tint=trackTint(tint);
    if(lavaTone.x>0.)tint=lavaTint(tint);`,
fragmentDeclarations:`${bedDeclarations}${sunMapGLSL}${primitiveShader.fragmentDeclarations}
${trackFragmentShader}
${lavaFragmentShader}
flat in vec3 groundCenter;
${masonryStoneFragment}
flat in vec3 impactPlane;
${pondFragmentShader}
uniform vec3 carPos;
uniform mat3 bodyFrame;
uniform float seconds;
uniform vec3 storm;
uniform vec4 farView;
uniform vec3 sunDirection;
flat in vec4 duneSpot;
flat in vec2 duneSlope;
uniform int duneOffset;
// The dune field's heights and slopes (dunes.js, duneHeights): height, dz/dx, dz/dy.
const vec2 duneStart=vec2(${duneGrid.x.toFixed(1)},${duneGrid.y.toFixed(1)});
const ivec2 duneShape=ivec2(${duneGrid.width},${duneGrid.height});
const float duneStep=${duneGrid.step.toFixed(1)};
vec3 duneNode(ivec2 ij){
  int k=duneOffset+ij.x+duneShape.x*ij.y;
  return texelFetch(cloud,ivec3(k%2048,(k/2048)%cloudRows,k/2048/cloudRows),0).xyz;
}
bool duneProfile(vec2 xy,out vec3 profile){
  if(duneOffset<0)return false;
  vec2 grid=(xy-duneStart)/duneStep;
  ivec2 ij=ivec2(floor(grid));
  if(any(lessThan(ij,ivec2(0)))||any(greaterThanEqual(ij,duneShape-1)))return false;
  vec2 f=fract(grid);
  profile=mix(mix(duneNode(ij),duneNode(ij+ivec2(1,0)),f.x),mix(duneNode(ij+ivec2(0,1)),duneNode(ij+ivec2(1,1)),f.x),f.y);
  return true;
}
// The light on dune sand against level sand: brighter on the faces turned to the sun, in the
// blue of the sky on those turned away. Under a low sun the faces part more, the level sand
// keeps the light of the land round it.
vec3 duneTone(vec2 xy){
  vec3 profile;
  if(!duneProfile(xy,profile))return vec3(1);
  vec3 n=normalize(vec3(-profile.yz,1.));
  float level=max(sunDirection.z,.16),facing=max(0.,dot(n,sunDirection))/level;
  vec3 tone=facing<1.?mix(vec3(.585,.575,.61),vec3(1),smoothstep(0.,1.,facing)):vec3(1.+.13*smoothstep(1.,2.2,facing)+.10*smoothstep(2.2,5.,facing));
  return mix(vec3(1),tone,smoothstep(.01,.10,sunDirection.z));
}

${groundGridShader(compact)}
float groundHeight(ivec2 cell){
  int i=cell.x+groundSide*cell.y;
  return texelFetch(cloud,ivec3((4*i)%2048,i/512,0),0).z;
}
vec3 coarseGroundProfile(vec2 xy){
  vec2 grid=xy/groundStep-groundOffset+float(groundSide/2);
  ivec2 cell=clamp(ivec2(floor(grid)),ivec2(0),ivec2(groundSide-2));
  vec2 f=clamp(grid-vec2(cell),0.,1.);
  float a=groundHeight(cell),b=groundHeight(cell+ivec2(1,0));
  float c=groundHeight(cell+ivec2(0,1)),d=groundHeight(cell+ivec2(1,1));
  return vec3(mix(mix(a,b,f.x),mix(c,d,f.x),f.y),
    mix(b-a,d-c,f.y)/groundStep,mix(c-a,d-b,f.x)/groundStep);
}
vec3 groundProfile(vec2 xy);
vec3 baseGroundProfile(vec2 xy){
  float d=distance(eye.xy,xy);
  // The dunes have their own, finer heights: a crest and its slip face are sharper than the
  // lattice's cells.
  // From high up only the coarse lattice is drawn (airGround in the vertex shader).
  if(farView.y>=200.)return coarseGroundProfile(xy);
  // The dunes have their own, finer heights: a crest and its slip face are sharper than the
  // cells of the middle distance and of the lattice.
  vec3 dune;
  if(d>60.&&duneProfile(xy,dune)){dune.x-=.11;return dune;}
  vec3 fine,medium;
  bool hasFine=d<119.&&coverProfile(xy,0,fine);
  if(hasFine){fine.x-=.047;if(d<=90.)return fine;}
  bool hasMedium=d<204.&&coverProfile(xy,1,medium);
  if(hasMedium){
    medium.x-=.11;
    if(hasFine)return mix(medium,fine,nearGroundFade(d));
    if(d<=170.)return medium;
  }
  vec3 coarse=coarseGroundProfile(xy);
  if(hasFine)return mix(coarse,fine,nearGroundFade(d));
  if(hasMedium)return mix(coarse,medium,middleGroundFade(d));
  return coarse;
}
// A meteor crater changes the ground; the vertex shader passes its plane at the splat.
vec3 groundProfile(vec2 xy){
  return baseGroundProfile(xy)+vec3(impactPlane.x+dot(impactPlane.yz,xy-groundCenter.xy),impactPlane.yz);
}
float groundOcclusion(float depth){
  vec3 ray=forwardDir+(rightDir*(gl_FragCoord.x-viewport.x*.5)+upDir*(gl_FragCoord.y-viewport.y*.5))/focal;
  // A tilted Gaussian tail can reach metres above a curved hillside. Only
  // write depth where its footprint meets the surface of neighbouring centres.
  float radius=2.8*groundCenter.z*splatStyle.y;
  for(int i=0;i<3;i++){
    vec3 hit=eye+depth*ray;
    if(depth<=0.||distance(hit.xy,groundCenter.xy)>radius)discard;
    vec3 terrain=groundProfile(hit.xy);
    float error=hit.z-terrain.x,derivative=ray.z-dot(terrain.yz,ray.xy);
    if(abs(error)<.035)return depth;
    if(derivative>=-.001)discard;
    depth-=error/derivative;
  }
  discard;
}`,
surfaceCheck:groundOnly(`    // A broad Gaussian on a steep convexity can put its far tail above the
    // hillside in front of it. Verify the supported surface before shading.
    vec3 ray=forwardDir+(rightDir*(gl_FragCoord.x-viewport.x*.5)+upDir*(gl_FragCoord.y-viewport.y*.5))/focal;
    vec3 hit=eye+depth*ray;
    if(hit.z>groundProfile(hit.xy).x+.45)depth=groundOcclusion(depth);`),
groundDepth:groundOnly(`      depth=groundOcclusion(depth);
      if(pondHole(depth))discard;`),
fragmentClip:compact?`
  if(mirrorIndex>=0)pondClip(depth);
  if(stoneShape.x>0.)clipStone(r);`:`
  if(duneSpot.w>.5&&pass==0){
    // Where the sight line meets the splat's plane, the dune's slope lights the sand.
    vec3 sight=forwardDir+(rightDir*(gl_FragCoord.x-viewport.x*.5)+upDir*(gl_FragCoord.y-viewport.y*.5))/focal;
    float fall=sight.z-dot(duneSlope,sight.xy);
    vec2 at=duneSpot.xy;
    if(fall<-.0005){
      vec2 off=(duneSpot.z-eye.z-dot(duneSlope,duneSpot.xy-eye.xy))/fall*sight.xy+eye.xy-duneSpot.xy;
      at+=off*min(1.,3.2*groundCenter.z/max(.001,length(off)));
    }
    tint*=duneTone(at);
  }
  if(mirrorIndex>=0)pondClip(depth);
  if(stoneShape.x>0.)clipStone(r);`,
};
}
const hooks=gameHooks(false);
// For the shader tests: the game's hooks of the splat shader.
export const splatHooks=hooks;

// Whole tiles are tested on the CPU; nothing beyond 550 m is drawn.
// World coordinates are bounded. These hot culling loops need no rescaling.
const distanceTo=(x,y,z=0)=>Math.sqrt(x*x+y*y+z*z);
const tileVisible=(cam,hf,vf,x,y,z,r)=>sphereVisible(cam,hf,vf,x,y,z,r,550);
export function makeVehicleRenderer(canvas,car){
  const empty={count:0,data:new Float32Array(0)};
  return makeRenderer(canvas,empty,{...empty,forest:{models:[],trees:[]}},car,{cars:[]},empty,null);
}
// Rock patches of a tile stay in the order they were built, because the shader
// seeds each from its place. Consecutive patches lie close together, so blocks
// of them get a bounding sphere (x, y, z, radius) for choosing blocks per frame.
const rockBlock=16;
function rockBlocks(records,count){
  const blocks=new Float32Array(Math.ceil(count/rockBlock)*4);
  for(let b=0;b*rockBlock<count;b++){
    const from=b*rockBlock,to=Math.min(count,from+rockBlock),lo=[1/0,1/0,1/0],hi=[-1/0,-1/0,-1/0];
    for(let i=from;i<to;i++)for(let k=0;k<3;k++){
      lo[k]=Math.min(lo[k],records[16*i+k]);hi[k]=Math.max(hi[k],records[16*i+k]);
    }
    const c=lo.map((v,k)=>(v+hi[k])*.5);
    let radius=0;
    for(let i=from;i<to;i++){
      const at=16*i,u=Math.hypot(records[at+4],records[at+5],records[at+6]),v=Math.hypot(records[at+8],records[at+9],records[at+10]);
      // A patch spans u and v around its centre; its splats reach a little beyond.
      radius=Math.max(radius,Math.hypot(records[at]-c[0],records[at+1]-c[1],records[at+2]-c[2])+1.4*(u+v)+.5);
    }
    blocks.set([...c,radius],4*b);
  }
  return blocks;
}
// Which splat kinds share a program, per pass (engine/renderer.js programKey). The driver takes
// 3 to 7 s to link each of these programs (README, Ladezeit), so fewer of them start the game
// sooner; a kind compiled in alone runs fastest, as the GPU then sets aside only the registers
// its own code needs. So the kinds that draw the most splats of a pass keep their own program
// (in the accumulation land 0, cover 4, facades 5, rocks 9, the player's car 1; gravel 7 in the
// stages; the car in the reference depth), and those that cost little or need much the same
// code share one: the stages' grounds and land (0), the supercell and the details at
// the car (0), all other kinds in the reference depth (1), trees with understory and traffic
// with rain and supercell in the accumulation (2), the two grounds of the ground depth (4).
// In a shared program batchKind is a uniform, narrowed to the group's kinds
// (engine/shader-family.js), so a group costs about twice the link time of one kind, not the sum.
// The surface depth (5) and the sun view (6) draw the batches without boxes with the program
// with the hard shapes as well. 19 programs instead of 60, for about 0.1 ms more GPU time per
// frame (README, Ladezeit); merging further costs more: all kinds of a pass in one program
// (11 programs) +8 ms, 14 programs +2 ms.
const programGroups={
  gauss:{0:[[0,-1,-2],[6,11]],1:[[0,2,3,4,5,8,9,10,11]],2:[[3,8],[2,10,11]],4:[[-1,-2]]},
  shapes:{1:[[0,5,8]],2:[[0,8]],6:[[0,1,2,3,5,8,9]]}};
const shapesForAll=[5,6];
function programKey(key){
  if(key.countOnly)return key;
  const gaussOnly=key.gaussOnly&&!shapesForAll.includes(key.pass);
  const group=programGroups[gaussOnly?'gauss':'shapes'][key.pass]?.find(kinds=>kinds.includes(key.batchKind));
  return {...key,gaussOnly,...(group?{batchKind:group}:{})};
}
// The engine of the game: context, shader programs and passes (engine/renderer.js).
// Full shaders specialise by pass. Compact shaders share passes within each kind group.
function makeEngine(canvas,options){
  try{
    const compact=options.compact??true;
    const engine=makeSplatRenderer(canvas,{hooks:compact?gameHooks(true):hooks,switches:{batchKind:'int'},
      programKey:compact?compactKey:programKey,shareCount:compact,
      // The stages that prepare the opaque world, in drawing order.
      // The sky stage is the dome at infinity (colour, sun, moon, stars); everything that hangs
      // in the air at a place of the world (clouds, rain shafts, the thunderstorm's deck, the far
      // smoke of fire and volcano) is the cloud layer after the volume: depth-tested softly
      // against the land, near and far, and hazed by its own distance (engine/pipeline.js).
      stages:[{name:'sky',mode:'backdrop',occluding:false},
        // The animated ground during assembly, then the solid terrain.
        {name:'background',mode:'backdrop'},{name:'terrain',mode:'surface'},
        {name:'groundDepth',mode:'depth'},{name:'pavement',mode:'blend'},
        {name:'asphaltDepth',mode:'depth'},{name:'details',mode:'blend',occluding:false},
        // One continuous surface over the finished ground (water-grid.js).
        {name:'water',mode:'surface'},
        {name:'clouds',mode:'layer',half:true}],
      context:{failIfMajorPerformanceCaveat:true},forceFallback:options.forceFallback,noTimer:options.noTimer,
      // Aerial perspective per pixel in the composite (lighting.js).
      atmosphere:hazeShader,
      // Light shafts (godrays.js); their sunVisibility includes the sun's light maps.
      godrays:{visibility:godrayVisibility}});
    return Object.assign(engine,{compact});
  }catch(error){
    if(/WebGL 2/.test(error.message))throw Error('Splatdrive requires WebGL 2 with hardware acceleration enabled.');
    throw error;
  }
}
// Starts the compile of the programs of a drive: every pass of every splat kind the frames
// draw (weather, supercell and sun view included), the occlusion, the half-resolution storm and
// the light shafts of both quality levels. The driver compiles them in the background
// (engine/gl.js); prepare() of the renderer waits for them. The full path also prepares
// a separate debug counter, the compact path counts with the same programs.
// The uniforms of a batch (render.js batches: kind, length, firstTree, coarse, fade, air, stride).
// Every batch sets every one of them, whatever its kind: what a batch left unset held the
// value of whichever batch was drawn before it, so the picture depended on the order of drawing.
const noFade=[0,0,1e9,2e9];
export function batchUniforms(shader,b){
  shader.uniform1i('modelLength',b.length);shader.uniform1i('firstTree',b.firstTree);
  shader.uniform1i('treeCoarse',b.coarse??0);
  shader.uniform4fv('coverFade',b.fade??noFade);
  shader.uniform1i('farBatch',b.air??0);
  shader.uniform1i('coverStride',b.stride??1);
}
function prepareDrive(engine){
  // The small screen programs first (occlusion, half-resolution blend, light shafts): any
  // frame uses them, and a frame rehearsed before the others are ready (prepare) would wait for them.
  engine.pipeline.prepare({marches:Object.values(qualityLevels).map(q=>q.godrays).filter(Boolean)});
  // The player's car (1) always has the shapes' code (switchesOf).
  const floating=engine.pipeline.floating,main=[0,2,3,4,5,8,9,10,11],colour=floating?2:3;
  const keys=[...[0,-1,-2,7,6,11].map(kind=>[0,kind]),[4,-1],[4,-2],[5,0],[1,0],...(floating?[[7,0],[7,11]]:[]),
    ...(floating?main.map(kind=>[1,kind]):[]),...main.map(kind=>[colour,kind]),
    // The casters of the sun's light maps.
    ...(floating?[0,2,3,5,8,9].map(kind=>[6,kind]):[])];
  // Those without the hard shapes' code serve the batches without boxes (gaussOnly, see switchesOf);
  // with it the land, the facades and the player's car, which may hold boxes, and the understory
  // where a cell of it does.
  const full=[[0,0],...[1,colour,...(floating?[6]:[])].flatMap(pass=>[0,1,5,8].map(kind=>[pass,kind]))];
  engine.prepare([...keys.map(([pass,batchKind])=>({pass,batchKind,countOnly:false,gaussOnly:true})),
    ...full.map(([pass,batchKind])=>({pass,batchKind,countOnly:false,gaussOnly:false}))]);
}
// The engine before the world exists: the driver compiles the shader programs while the
// world is generated. Give the result to makeRenderer as options.engine.
export function startRenderer(canvas,options={}){
  const engine=makeEngine(canvas,options);
  prepareDrive(engine);
  return engine;
}
// options.forceFallback renders as if float colour buffers were missing;
// options.noTimer hides GPU timer queries. Both exist for the benchmark page.
// options.engine: the engine from startRenderer, else one is made here.
export function makeRenderer(...args){
  const steps=rendererSteps(...args);
  let step;
  while(!(step=steps.next()).done);
  return step.value;
}
// makeRenderer in steps (steps.js): yields wherever the work may pause, and the loading
// screen's clock decides where it does (main.js); returns the renderer.
// Where the low land round the eye is looked for, for the reach of the far view's trees and houses.
const lowRing=[[450,0],[-450,0],[0,450],[0,-450],[318,318],[-318,318],[318,-318],[-318,-318]];
export function* rendererSteps(canvas,sky,land,car,traffic,trafficCloud,route,options={}) {
  // Rain showers (showers.js): their map, and their fixed sky splats (rain shafts, rainbow).
  const showerFeed=makeShowerFeed(),showerSampler=new Int32Array([showerUnit]);
  const showerSky=route?new Cloud(2400):null;
  if(showerSky)addShowerSky(showerSky,showerFeed.map);
  const ground=route?makeGround(0,0,route):land,forest=land.forest;
  let end=ground.count;
  const levels=(route?coverLevels:[]).map(l=>{
    const start=end,tileCount=64*l.samples,ring=makeCellRing(l.side,l.step*8);
    end+=ring.slots.length*64;
    // Centre, height and slope of every resident cell, for choosing cells per frame.
    return {...l,start,tileCount,ring,cells:new Float32Array(ring.slots.length*256),air:Float32Array.from(l.fade)};
  });
  const coverKeep=new Uint8Array(64),coverRuns=new Uint8Array(128);
  const skyAt=end,landAt=skyAt+sky.count,playerAt=landAt+land.count,trafficAt=playerAt+car.count;
  const renderer=options.engine??makeEngine(canvas,options);
  const beams=trafficBeams(trafficCloud.types??[]),beamAt=trafficAt+trafficCloud.count;
  const quay=route&&renderer.compact?quayLights():null,quayAt=beamAt+beams.cloud.count;
  const spansAt=Math.ceil((quayAt+(quay?.count??0))/512)*512;
  let spanCount=0;
  end=spansAt+(route?.crossings?spanCapacity:0);
  const facades=renderer.compact&&land.facades?officeLights(land.facades):land.facades??{models:[],instances:[]};
  const models=[...forest.models,...facades.models];
  const modelAt=models.map(m=>{const first=end;end+=m.cloud.count;return first});
  const rockTiles=Array.from(land.rockTiles?.values()??[],tile=>{
    const first=end,count=tile.records.length/16;end+=count;
    return {first,count,samples:tile.small?8:rockSamples,x:tile.x,y:tile.y,z:(tile.lo+tile.hi)*.5,
      r:Math.hypot(20,(tile.hi-tile.lo)*.5+3),records:tile.records,blocks:rockBlocks(tile.records,count)};
  });
  const rockLevel=new Uint8Array(Math.max(1,...rockTiles.map(g=>g.blocks.length/4)));
  const understory=forest.understory??[];
  const poseOffset=end*4,surveyOffset=poseOffset+2*(forest.trees.length+understory.length+facades.instances.length);
  // The instances chosen for a frame are written behind everything else, from a row start.
  // Open country is streamed: a ring of cells around the eye, each with room
  // for the most elements a cell can hold.
  const wilds=route?.wilds,wildSide=21,wildReach=640,wildRoom=wildLimits.big+wildLimits.small;
  const wetland=route?.aquatics&&route.hydrology?makeWetland(route):null;
  const instanceTotal=(wetland?wetlandLimit:0)+forest.trees.length+understory.length+facades.instances.length+(wilds?wildSide*wildSide*wildRoom:0);
  // The dune field's heights follow the survey of the valley.
  const duneData=route?duneHeights(elevation):null,duneOffset=surveyOffset+Math.ceil((land.valleyHeights?.length??0)/4);
  const chosenOffset=Math.ceil((duneOffset+(duneData?duneData.length/4:0))/2048)*2048;
  const chosenRows=Math.ceil(2*instanceTotal/2048);
  // Behind them: the particles the wheels throw up, rewritten every frame.
  const dustOffset=chosenOffset+chosenRows*2048,dustRows=dustLimit*4/2048;
  // Then the tyre tracks around the camera, which the ground splats read.
  const looseOffset=dustOffset+dustRows*2048,trackOffset=looseOffset+looseTexels;
  // Then the light of lit windows on the pavement, baked once, whole rows.
  yield;
  const windowLight=bakeWindowLight(facades.instances,facades.lamps);
  yield;
  const windowOffset=Math.ceil((trackOffset+trackTexels)/2048)*2048,windowRows=windowLight?Math.ceil(windowLight.texels/2048):0;
  // Last, the further forms of the player's car (its morph set, engine/morph.js): per form
  // one record for every car splat. sportsAt is the number of the sports car among them.
  const morphOffset=windowOffset+windowRows*2048,morphSet=car.morph??null,sportsAt=morphSet?morphSet.index('sports'):-1,boatAt=morphSet?morphSet.index('boat'):-1;
  // Then the world-wide map of meteor impacts (meteor.js), whole rows.
  const impacts=route?.impacts,impactOffset=Math.ceil((morphOffset+(morphSet?.texels??0))/2048)*2048,impactRows=impacts?.rows??0;
  // Then the copies of the trees and plants that still pools mirror (pond-water.js), whole rows.
  const ownExtent=new Map(),extentOf=model=>{let e=ownExtent.get(model);if(!e)ownExtent.set(model,e=templateExtent(models[model]));return e};
  const pondMirror=route?.ponds?.length?makePondMirror(route.ponds,{instances:[{list:forest.trees,kind:3},{list:understory,kind:8}],
    modelCount:models.length,extentOf,spanOf:(kind,model)=>wildSpan(kind,model)}):null;
  const mirrorOffset=impactOffset+impactRows*2048,mirrorRows=pondMirror?.rows??0;
  // Then the supercell with its tornado over the savanna (supercell.js), laid once.
  const supercell=route?makeSupercell(route.surface):null,cellAt=(mirrorOffset+mirrorRows*2048)/4;
  yield;
  // Then, in whole rows, the instances chosen as casters of the sun's light maps, one block per cascade.
  const casterStart=Math.ceil((cellAt+(supercell?.stored??0))*4/2048)*2048;
  const casterOffsets=sunCascades.map((_,k)=>casterStart+k*chosenRows*2048);
  // Last, the showers' sky splats: a block of their own, so that no other splat's number moves
  // (rocks and plants seed their detail with it).
  const showerSkyAt=(casterStart+sunCascades.length*chosenRows*2048)/4;
  // Behind everything: the window of the tyre tracks from before a healing wave (heal.js).
  const trackOldOffset=showerSkyAt*4+Math.ceil((showerSky?.count??0)*4/2048)*2048;
  // Double-buffer the distant vegetation while the next strips are filled.
  const canopy=route?makeFarCanopy(route):null,farStart=Math.ceil((trackOldOffset+trackTexels)/2048);
  const farEnd=(farStart+2*(canopy?.rows??0))*2048,noBatches=[];
  const farUpload=(area,row,rows,data)=>store.uploadRows(farStart+area*canopy.rows+row,rows,data);
  // The fire's pool of flame, spark and smoke splats (fire-pool.js), rewritten every frame,
  // and behind it the eruption's (eruption-pool.js), which the shader treats alike.
  const fireOffset=Math.ceil(farEnd/2048)*2048,eruptionOffset=fireOffset+firePoolLimit*4;
  const disasterOffset=Math.ceil((eruptionOffset+eruptionPoolLimit*4)/2048)*2048,disasterView=makeDisasterView();
  const treeStart=disasterOffset/4+disasterLimit,treeIds=treeModels(forest,wilds);
  const treeEnd=treeStart+treeIds.size*treeStorage;
  const scatter=route?makeGroundScatter(route,Math.ceil(treeEnd/512)*512):null;
  renderer.allocate((scatter?.end??treeEnd)*4);
  const {gl,store,pipeline}=renderer,splats=renderer.shader;
  const trackWindow=makeTrackWindow(store,trackOffset,trackOldOffset);
  const textureBytes=store.bytes;
  let texture=store.staging;
  function packOne(data,n,i,kind){
    // Road and ground layers without a material of their own take the ground material.
    const layer=data[15*n+11],groundLayer=kind===0&&layer>=3&&layer<=7;
    let material=data[15*n+14]||(groundLayer?M.ground:M.plain);
    // Compact lighting uses the existing night-only emissive material for
    // lanterns and cabin lights. Keep the flash timing of the buoys.
    if(renderer.compact&&material>=M.harbour+.5&&material<M.harbour+.75)material=M.streetlampGlow;
    packSplat(texture,i,data,n,kind,material);
  }
  function pack(cloud,first,kind){
    if(cloud.packed){texture.set(cloud.packed,first*16);return}
    for(let i=0;i<cloud.count;i++)packOne(cloud.data,i,first+i,kind);
  }
  pack(ground,0,3);pack(sky,skyAt,2);pack(car,playerAt,1);pack(trafficCloud,trafficAt,1);
  pack(beams.cloud,beamAt,1);
  if(quay)pack(quay,quayAt,0);
  if(showerSky)pack(showerSky,showerSkyAt,2);
  const patches=(from,to)=>weatherPatches(texture,skyAt+from,skyAt+to);
  const normalAir=patches(sky.dome??sky.count,sky.clearStart??sky.count);
  const clearAir=sky.clearStart==null?[]:patches(sky.clearStart,sky.clearEnd);
  const weatherAir=patches(sky.clearEnd??sky.count,sky.count);
  const showersAir=showerSky?weatherPatches(texture,showerSkyAt,showerSkyAt+showerSky.count):[];
  trafficCloud.wheelSpans?.forEach(({first,count,index})=>{
    for(let n=first;n<first+count;n++)texture[(trafficAt+n)*16+7]=5+index;
  });
  car.wheels?.forEach(({first,count},i)=>{
    for(let n=first;n<first+count;n++)texture[(playerAt+n)*16+7]=5+i;
  });
  models.forEach((m,i)=>pack(m.cloud,modelAt[i],0));
  // Conifers say per splat whether snow settles on it (conifers.js): the mark travels as the splat's type.
  models.forEach((m,i)=>{
    if(m.snowMarks)for(let n=0;n<m.cloud.count;n++){const mark=m.cloud.data[15*n+11];if(mark===9||mark===10)texture[(modelAt[i]+n)*16+7]=mark}
  });
  const treeLevels=[];
  let treeAt=treeStart;
  for(const id of treeIds){
    if(due())yield;
    treeLevels[id]=makeTreeLevels(texture,modelAt[id],models[id],treeAt);
    treeAt+=treeStorage;
  }
  yield;
  for(const g of rockTiles)texture.set(g.records,g.first*16);
  const groups=makeCellGroups(),group=groups.add;
  const spans=[],cell=48;
  for(let i=0;i<land.count;i++){
    if(due())yield;
    const d=land.data,k=i*15,x=d[k],y=d[k+1],z=d[k+2];
    const ix=Math.floor(x/cell),iy=Math.floor(y/cell),r=Math.max(d[k+3],d[k+4],d[k+5])*2.8;
    const layer=d[k+11];
    // The boxes of a cell get a group of their own, so that its other splats are drawn by the
    // programs without the hard shapes' code (gaussOnly, see switchesOf): in a street of box
    // houses the paving, trees and lamps beside them stay as fast as anywhere else. Only in the
    // layers of the volume, which is blended without order; the stages keep their drawing order.
    const own=layer>=8&&isBox(d,i);
    const g=group(ix+','+iy+','+layer+(own?',box':''),(ix+.5)*cell,(iy+.5)*cell,z,r);
    g.layer=layer;g.members.push(i);
  }
  const bounds=groupBounds;
  let write=landAt;
  for(const g of groups.values()){
    const first=write;
    for(const i of g.members)packOne(land.data,i,write++,0);
    // A sphere around the splats the group really holds; most groups fill only
    // part of their cell. Each splat counts with 1.6 times its drawn radius, as
    // before, plus 3 m for mist, spray and rivulets that the shader moves.
    const d=land.data,balls=new Float32Array(4*g.members.length);
    g.members.forEach((i,n)=>{
      const k=i*15;
      balls[4*n]=d[k];balls[4*n+1]=d[k+1];balls[4*n+2]=d[k+2];balls[4*n+3]=Math.max(d[k+3],d[k+4],d[k+5])*2.8*1.6;
    });
    const box=sphereAround(balls);box.r+=3;
    if(g.layer===10)box.r+=beaconLength;
    spans.push({...box,layer:g.layer,first,count:g.members.length});
    yield;
  }
  groups.clear();
  yield;
  const treeSpans=[],treeCell=92;
  // All instance records, kept on the CPU for the per-frame choice.
  const instanceRecords=new Float32Array(instanceTotal*instanceFloats);
  // Extent of a template for culling one instance, and whether its finest
  // level holds only splats the shader hides beyond 42 m.
  function templateExtent(m){
    const packed=m.cloud.packed,data=packed??m.cloud.data,step=packed?16:15,axes=packed?4:3,material=packed?15:14;
    let low=Infinity,high=-Infinity,fromOrigin=0,horizontal=0;
    for(let i=0;i<m.cloud.count;i++){
      const k=i*step,reach=2.8*Math.max(data[k+axes],data[k+axes+1],data[k+axes+2]);
      low=Math.min(low,data[k+2]-reach);high=Math.max(high,data[k+2]+reach);
      fromOrigin=Math.max(fromOrigin,Math.hypot(data[k],data[k+1],data[k+2])+reach);
      horizontal=Math.max(horizontal,Math.hypot(data[k],data[k+1]));
    }
    const centre=(low+high)/2;
    let fromCentre=0,fineFades=true;
    for(let i=0;i<m.cloud.count;i++){
      const k=i*step,reach=2.8*Math.max(data[k+axes],data[k+axes+1],data[k+axes+2]);
      fromCentre=Math.max(fromCentre,Math.hypot(data[k],data[k+1],data[k+2]-centre)+reach);
      if(i>=(m.medium??m.cloud.count)&&data[k+material]!==M.barkGrain&&data[k+material]!==M.nearFoliage&&data[k+material]!==M.looseStraw)fineFades=false;
    }
    return {centre,fromCentre,fromOrigin,horizontal,fineFades};
  }
  const extents=new Map();
  let treeSplats=0;
  let pose=0;
  function instanceGroups(instances,offset,kind,cellSize){
    for(const t of instances){
      const model=t.model+offset;
      // A mature Yosemite tree has three detail levels. Smaller groups keep
      // the metre-scale bark and needle data out of distant draws.
      const size=models[model].medium ? 32 : cellSize;
      const ix=Math.floor(t.x/size),iy=Math.floor(t.y/size);
      const g=group(ix+','+iy+','+model,(ix+.5)*size,(iy+.5)*size,
        // Tall facade templates (silos, the water tower) give their own bounds.
        t.z+(kind===5?t.centre??1.65:kind===8?t.scale:5*t.scale),kind===5?t.reach??3.5:(kind===8?3:8)*t.scale);
      g.size=size;
      g.model=model;g.members.push(t);
      treeSplats+=models[model].cloud.count;
    }
    for(const g of groups.values()){
      const firstTree=pose;
      for(const t of g.members){
        packInstance(instanceRecords,instanceFloats*pose,t,t.grade??t.width??1);
        packInstance(texture,4*poseOffset+instanceFloats*pose++,t,t.grade??t.width??1);
      }
      const m=models[g.model];
      if(!extents.has(m))extents.set(m,templateExtent(m));
      const medium=m.medium??m.cloud.count,fine=m.cloud.count;
      // bucket: the first of three (fine, medium, coarse) for this kind and template.
      treeSpans.push({...bounds(g,g.size),first:modelAt[g.model],firstTree,members:g.members,extent:extents.get(m),
        coarse:m.coarse,medium,fine,kind,far:kind===8?93:kind===5?90:175,
        bucket:3*((kind===3?0:kind===8?1:2)*models.length+g.model)});
    }
    groups.clear();
  }
  instanceGroups(forest.trees,0,3,treeCell);
  instanceGroups(understory,0,8,56);
  instanceGroups(facades.instances,forest.models.length,5,32);
  const vegetation=impacts?.rebuilding?yield* prepareForestLife(route,treeSpans,instanceRecords,pondMirror):null;
  groups.clear();
  yield;
  // Each frame keeps the instances in view, at their own detail level, and
  // draws one batch per kind, template and level.
  const treeFirst=10*models.length;
  const chosen=makeInstanceSelector(Math.max(1,instanceTotal),treeFirst+9*models.length);
  const chosenRecords=new Float32Array(chosenRows*2048*4),chosenFirst=(chosenOffset*4-4*poseOffset)/instanceFloats;
  // The same for the casters of each light map.
  const casterChoice=sunCascades.map((_,k)=>({selector:makeInstanceSelector(Math.max(1,instanceTotal),9*models.length),
    records:new Float32Array(chosenRows*2048*4),first:(casterOffsets[k]*4-4*poseOffset)/instanceFloats}));
  const bucketSpan=new Array(9*models.length);
  for(const g of treeSpans)bucketSpan[g.bucket]=g;
  const wildRing=wilds?makeCellRing(wildSide,wildCell):null,wildCells=new Array(wildSide*wildSide),wildFirst=pose;
  // What the frame needs to draw a template as a tree (3) or a small plant (8).
  function wildSpan(kind,model){
    const bucket=3*((kind===3?0:1)*models.length+model);
    if(!bucketSpan[bucket]){
      const m=models[model];
      if(!extents.has(m))extents.set(m,templateExtent(m));
      bucketSpan[bucket]={first:modelAt[model],coarse:m.coarse,medium:m.medium??m.cloud.count,fine:m.cloud.count,
        kind,extent:extents.get(m),far:kind===8?93:175,bucket};
    }
    return bucketSpan[bucket];
  }
  if(land.valleyHeights)texture.set(land.valleyHeights,surveyOffset*4);
  if(duneData)texture.set(duneData,duneOffset*4);
  splats.uniform1i('duneOffset',duneData?duneOffset:-1);
  morphSet?.pack(texture,morphOffset);
  if(supercell){texture.set(supercell.records,cellAt*16);splats.uniform1f('cellZ',supercell.groundZ)}
  // Where the store holds boxes (engine/splat-format.js boxType), counted per row of 512 splats:
  // boxesBefore[r] is the number of rows before row r that hold one. A batch without boxes is drawn
  // by programs compiled without the hard shapes' code (gaussOnly, engine/splat-shader.js), which run
  // every other splat about twice as fast. What is written later (cover tiles, dust, the fire's pool,
  // the far land, the ground lattice) holds no boxes.
  const storeRows=Math.ceil(texture.length/(16*512)),boxesBefore=new Uint32Array(storeRows+1);
  for(let row=0;row<storeRows;row++){
    if(due())yield;
    let found=0;
    for(let i=row*8192+7,end=Math.min(texture.length,(row+1)*8192);i<end;i+=16)if(texture[i]===boxType){found=1;break}
    boxesBefore[row+1]=boxesBefore[row]+found;
  }
  yield* store.commitParts();
  if(pondMirror){pondMirror.place(mirrorOffset,poseOffset);pondMirror.uniforms(splats)}
  // Sun shadows: light maps from the splats and the terrain's horizon (only with a composite).
  const sunMap=route&&pipeline.floating?makeSunMap(gl,splats):null;
  const terrainShadow=route&&pipeline.floating?makeTerrainShadow(gl,store):null;
  if(sunMap)connectSunShadow(sunMap,terrainShadow);
  sunMapUnits.forEach((unit,i)=>splats.uniform1i('sunMap'+i,unit));
  splats.uniform3f('shadowing',0,0,0);splats.uniform3f('shadowTint',.50,.55,.63);
  // The horizon sampler keeps its own unit even without a terrain shadow (vehicle viewer): two
  // samplers of different types on one unit would stop every draw.
  splats.uniform1i('terrainHorizon',terrainShadowUnit);splats.uniform4f('terrainHorizonArea',0,0,1,0);
  splats.uniform1i('carMirror',-1);
  splats.uniform1i('showerMap',showerUnit);
  // The fire's two maps (fire-shader.js) on their own units; without a fire, empty ones.
  splats.uniform1i('fireMap',fireUnit);splats.uniform1i('fireGlowMap',fireGlowUnit);
  const fireFeed=makeFireFeed(gl,route?.fire??null,route?.fire?.pool??null);
  // The lava's two maps (lava-shader.js) on their own units; without a volcano, empty ones.
  splats.uniform1i('riftMap',riftUnit);splats.uniform1i('lavaMap',lavaUnit);splats.uniform1i('lavaGlowMap',lavaGlowUnit);
  const floodFeed=makeFloodFeed(gl,splats,route?.tsunami);
  const lavaFeed=makeLavaFeed(gl,route?.lava??null);
  const drawSky=sky.background?makeSkyBackground(gl):null;
  const drawTerrain=route?makeTerrainMesh(gl,route,store,terrainShadow,impactOffset):null;
  const meshTracks={x:0,y:0,at:-1};
  const drawWater=route?makeSurface(gl,route):null;
  texture=new Float32Array(ground.count*16);
  const upload=(first,n)=>store.uploadRows(first/512,n/512,texture);
  const names=list=>Object.fromEntries(list.split(' ').map(name=>[name,name]));
  const u=names('eye rightDir upDir forwardDir carPos viewport bodyFrame focal pass lamps seconds cloudRows trafficPose[0] trafficWheel[0] firstSplat batchKind modelLength firstTree treeCoarse poseOffset splatStyle coverFade countOnly nearestSurface nearbyLightCars');
  const light=names('sunDirection rockCount rockBounds[0] rockScale[0] surveyOffset');
  const weather=names('snow storm roofCount rainRoofs[0] night lightningAnchor streetlights[0] highestStreetlamp');
  if(windowLight){
    const rows=new Float32Array(windowRows*2048*4);rows.set(windowLight.values);
    store.uploadRows(windowOffset/2048,windowRows,rows);
    splats.uniform4f('windowLightBox',windowLight.x0,windowLight.y0,windowLight.nx,windowLight.ny);
    splats.uniform1i('windowLightOffset',windowOffset);
  }
  splats.uniform1i('morphCount',0);
  if(route?.streetlights){
    splats.uniform4fv(weather['streetlights[0]'],route.streetlights);
    let highest=-Infinity;
    for(let i=2;i<route.streetlights.length;i+=4)highest=Math.max(highest,route.streetlights[i]);
    splats.uniform1f(weather.highestStreetlamp,highest);
  }
  const rainRoofData=new Float32Array(24*4);
  const floating=pipeline.floating;
  // The programs of a drive, unless startRenderer has begun them already.
  if(route)prepareDrive(renderer);
  const poseData=new Float32Array(16*52);
  const localLightCars=new Float32Array(4),lightDistances=new Float64Array(4);
  const wheelUniform='wheelPose[0]',wheelData=new Float32Array(64),pivots=morphPivots(0),rallyHubs=morphPivots(0),hubData=new Float32Array(24);
  // The car's shape of a frame: the blend the shader draws, and the plain one from vehicle.morph.
  const carLeg={a:0,b:0,t:0},plainLeg={a:0,b:Math.max(1,sportsAt),t:0,wave:null};
  // The sports car's pop-up lids take 0.4 s to turn up or down.
  let lampLift=0,liftClock=null;
  const spoiler=makeSpoiler();
  const wheelGeometry=new Float32Array(32);
  (trafficCloud.types??[]).forEach((t,i)=>wheelGeometry.set([t.hub.front,t.hub.rear,t.hub.R,t.hub.x],4*i));
  const trafficTypes=trafficCloud.types??[{levels:Array(3).fill({first:0,count:trafficCloud.count})}];
  const baseCount=ground.count+sky.count+land.count+car.count+traffic.cars.reduce((sum,v)=>sum+trafficTypes[(v.type??0)%trafficTypes.length].levels[0].count,0)+treeSplats+
    rockTiles.reduce((n,g)=>n+g.count*g.samples,0)+(route?rainInstances:0);
  const meta={unique:end-levels.reduce((n,l)=>n+l.ring.slots.length*64,0),total:baseCount,textureBytes,visible:null,submitted:0,
    skyVisible:null,carVisible:null,trafficVisible:null,cpuMs:0,gpuMs:null,trees:forest.trees.length};
  const deg=180/Math.PI;
  const settings={opacity:1,size:.70,weather:'day',supercell:false,snowCover:0,sunAzimuth:(360+deg*Math.atan2(sunlight[0],sunlight[1]))%360,
    sunElevation:deg*Math.atan2(sunlight[2],Math.hypot(sunlight[0],sunlight[1])),
    // Realism switches, each 0 (off) or 1 (on): grade (half-float frame, filmic tone curve and
    // colour grade), bloom (glow of what is brighter than white), skylight (sun, sky and ground light
    // by the splat's normal and the sky by the time of day), aerial (haze in the colour of the horizon),
    // wet (wet and glossy roads in and after rain), occlusion (screen-space ambient occlusion at
    // half resolution, blurred), variation (per-splat colour jitter and material detail, realism-detail.js), sunShadows (light maps of
    // the splats: trees, houses, rocks and traffic cast shadows) and terrainShadows (hills shade
    // the land). See lighting.js, engine/post.js, engine/shadow-map.js and terrain-shadow.js.
    realism:{grade:1,bloom:1,skylight:1,aerial:1,wet:1,occlusion:1,variation:1,sunShadows:1,terrainShadows:1},
    // Content detail (realism-detail.js): leaf backlight and per-instance variety, 0 or 1.
    content:{backlight:1,variety:1},
    // How wet the roads are, 0 to 1; null follows the weather (lighting.js).
    wetness:null,
    // Rain showers that drift with the clouds in the weather 'day' and at night (showers.js).
    showers:true,
    // Cloud height as a share of the built height above the ground under the eye (debug slider).
    cloudHeight:1,
    // Light shafts (godrays.js): 0 off, 1 on, 2 the shafts alone.
    godrays:1,
    // The far view of an eye in the air (far-land.js): null by the eye's height above the
    // ground, or a share 0..1 to force it (0 keeps the land of the ground everywhere).
    farView:null,
    // 'hoch' the full look; 'mittel' a cheaper setup of the same features: the near light map
    // at 1024² instead of 2048², no ambient occlusion, light shafts with 10 instead of 20 steps
    // (qualityLevels); the screen taps stay, with fewer the shafts would miss far occluders and brighten.
    // 'niedrig' as 'mittel' without light shafts and without the per-splat surface variation.
    quality:'hoch',
    primitive:'gauss'};
  const godrayFeed=makeGodrayFeed(sky,route);
  // The floor of the clouds (cloud-floor.js) on its own texture unit, read by the sky's splats.
  const cloudFloor=makeCloudFloor(route),cloudFloorUnit=21;
  // The floor of the air for the composite's haze: the same map (lighting.js, hazeFloor).
  const floorSampler=new Int32Array([cloudFloorUnit]);
  // The sky's dome (colour, sun and moon, stars) comes first in its splats; the clouds and the
  // thunderstorm's deck after it (world.js makeSky, sky.dome).
  const domeCount=Math.min(sky.dome??sky.count,sky.count);
  const lighting=makeLighting();
  let lightClock=null;
  const casters=[...(route?.talus?.formations??[]).map(f=>({...f,arch:false})),
    ...(route?.archShadows??[]).map(f=>({...f,arch:true}))];
  const rockBounds=new Float32Array(shadowLimit*4),rockScale=new Float32Array(shadowLimit*4);
  function sunlightAt(cam){
    const nearby=cam.eye[0]>surveyGrid.x-550&&cam.eye[0]<surveyGrid.x+surveyGrid.width*surveyGrid.step+550
      &&cam.eye[1]>surveyGrid.y-550&&cam.eye[1]<surveyGrid.y+surveyGrid.height*surveyGrid.step+550;
    splats.uniform1i(light.surveyOffset,land.valleyHeights&&nearby?surveyOffset:-1);
    const az=settings.sunAzimuth/deg,alt=settings.sunElevation/deg;
    const sx=Math.sin(az)*Math.cos(alt),sy=Math.cos(az)*Math.cos(alt),sz=Math.sin(alt);
    splats.uniform3f(light.sunDirection,sx,sy,sz);
    // Rank the projected shadow segment, including rocks outside the camera view.
    const count=rankShadowCasters(casters,cam,[sx,sy,sz],shadowLimit);
    for(let i=0;i<count;i++){
      const f=casters[i],weight=f.weight;
      const width=f.arch?1:.91,height=f.arch?.50:.47;
      rockBounds.set([f.x,f.y,f.z+f.h*height,f.arch?-1:1],i*4);
      rockScale.set([1/(f.rx*width),1/(f.ry*width),1/(f.h*height),weight],i*4);
    }
    splats.uniform1i(light.rockCount,count);
    if(count){
      splats.uniform4fv(light['rockBounds[0]'],rockBounds);
      splats.uniform4fv(light['rockScale[0]'],rockScale);
    }
    Object.assign(godrayFeed.rocks,{count,bounds:rockBounds,scale:rockScale});
    return [sx,sy,sz];
  }
  // Reuse a conservative list for each eye until the camera moves past
  // its margin. Exact frustum and LOD tests still run every frame, in order.
  function nearbyGroups(){
    let x,y,reach;
    const land=[],trees=[],rocks=[];
    const within=(g,range)=>(g.x-x)**2+(g.y-y)**2<=(range+g.r)**2;
    return (eye,range)=>{
      if(reach==null||Math.hypot(eye[0]-x,eye[1]-y)+range>reach||reach>range+256){
        x=eye[0];y=eye[1];reach=range+80;
        land.length=trees.length=rocks.length=0;
        for(const g of spans)if(g.layer===landmarkLayer||within(g,reach))land.push(g);
        for(const g of treeSpans)if(within(g,reach))trees.push(g);
        for(const g of rockTiles)if(within(g,reach))rocks.push(g);
      }
      return {land,trees,rocks};
    };
  }
  const mainGroups=nearbyGroups(),rearGroups=nearbyGroups();
  let groundX=0,groundY=0,loadedCover=0;
  // The eye's height above the ground (far-land.js) and what follows from it this frame.
  const airView=makeAirView(),rearAirView=makeAirView();
  let lodLift=0;
  const farFade=[520,550,farReach[0],farReach[1]],farSpan=new Array(models.length);
  // Of a group of the land every farStride-th splat is drawn in the far view; a tree keeps about 40.
  const farStride=8,farKinds=new Int32Array(16);
  // One switch set per splat kind (kinds run from -3 to 10); the engine keeps the programs.
  const kindSwitches=[];
  let carMirror=-1;
  function bindBatch(shader){
    // The player's car is drawn a second time upside down in a pool it stands by.
    if(this.kind===1&&(this.mirror??-1)!==carMirror)shader.uniform1i('carMirror',carMirror=this.mirror??-1);
    batchUniforms(shader,this);
  }
  // The casters of a light map: everything in its square that throws a sun shadow (trees,
  // understory near the camera, facades, rock tiles, built objects, traffic and the player's
  // car near the camera). The car's tyre contact stays in carShadowAt. Water, lights and dust
  // are dropped by the shader. Instances cast at the detail level they would show at
  // `detail` metres from the eye or farther (the shader's sun view judges their fades by the
  // same distance), rock patches with fewer samples. A cascade draws at most `budget` splats
  // per refresh: the player's car and traffic first, then built objects, rocks and plants.
  // The cars move: they are drawn every frame over the still map (movingCasters, shadow-map.js
  // live), the rest only when the map moves on; `moving` splats of the budget go to the cars.
  // Whether the splats a batch draws may include a box: the rows of the store its records come
  // from, as the source hook reads them (instanced kinds a template, 4/7/9 one record per run of
  // `length`, the far view every air-th splat). The player's car takes its type from its forms
  // (engine/morph.js), so it keeps the shapes; generated kinds (ground, cover, grains, rain, the
  // supercell) never are boxes.
  const fullSwitches=[];
  function holdsBoxes(b){
    if(b.kind===1)return true;
    if(b.kind<0||b.kind===4||b.kind===7||b.kind===10||b.kind===11)return false;
    const stride=Math.max(1,b.air??0);
    const span=b.kind===9?Math.ceil(b.count/b.length):b.kind>=2&&b.kind!==6?b.length*stride:b.count*stride;
    const a=Math.max(0,Math.floor(b.first/512)),z=Math.min(storeRows,Math.ceil((b.first+span)/512));
    return z>a&&boxesBefore[z]>boxesBefore[a];
  }
  const switchesOf=b=>{
    const k=b.kind+3;
    b.switches=holdsBoxes(b)?fullSwitches[k]??={batchKind:b.kind,gaussOnly:false}:kindSwitches[k]??={batchKind:b.kind,gaussOnly:true};
    b.bind=bindBatch;return b;
  };
  function movingCasters(view,cam,vehicle){
    const out=[];
    const inside=(x,y,z,r)=>sunMap.covers(view,x,y,z,r);
    // Bounds: the square of the map each car may cover, long vehicles included.
    const push=(first,count,kind,length,firstTree,x,y,z)=>out.push(switchesOf({first,count,kind,length,firstTree,fade:null,coarse:0,bounds:[x,y,z+1,7]}));
    if(route&&inside(vehicle.x,vehicle.y,vehicle.z+1,vehicle.planeShare>0?7.5:4))push(playerAt,car.count,1,1,0,vehicle.x,vehicle.y,vehicle.z);
    traffic.cars.forEach((v,n)=>{
      if(!inside(v.x,v.y,v.z+1,4))return;
      const far=Math.hypot(v.x-cam.eye[0],v.y-cam.eye[1],v.z-cam.eye[2]),type=trafficTypes[(v.type??0)%trafficTypes.length];
      if(far>550)return;
      const level=type.levels[far<trafficReach[0]?0:far<trafficReach[1]?1:2];
      push(trafficAt+level.first,level.count,2,level.count,n,v.x,v.y,v.z);
    });
    return out;
  }
  function chooseCasters(k,view,cam,near,vehicle,moving=0){
    const {selector,records,first}=casterChoice[k],ex=cam.eye[0],ey=cam.eye[1],{detail,budget}=sunCascades[k];
    let out=[];
    const inside=(x,y,z,r)=>sunMap.covers(view,x,y,z,r);
    const push=(first,count,kind,length=1,firstTree=0,coarse=0)=>out.push({first,count,kind,length,firstTree,fade:null,coarse});
    const larger=Math.max(1,settings.size);
    for(const g of spans){
      if(g.layer<8||g.layer===10||g.layer===landmarkLayer||((g.layer===12||g.layer===15)&&!near))continue;
      if(Math.hypot(g.x-ex,g.y-ey)-g.r>550||!inside(g.x,g.y,g.z,g.r))continue;
      push(g.first,g.count,0);
    }
    for(const g of rockTiles){
      const distance=Math.hypot(g.x-ex,g.y-ey)-g.r;
      if(distance>=223||!inside(g.x,g.y,g.z,g.r))continue;
      // Rock patches cast without flakes, and with their fewest samples beyond 40 m.
      const samples=near&&distance<40?g.samples/2:4;
      push(g.first,g.count*samples,9,samples);
    }
    selector.begin();
    for(const g of treeSpans){
      if(g.kind===8&&!near)continue;
      const reach=Math.hypot(g.x-ex,g.y-ey)-g.r;
      if(reach>(g.kind===8?212:550)||!inside(g.x,g.y,g.z,g.r))continue;
      const e=g.extent,members=g.members;
      for(let i=0;i<members.length;i++){
        const t=members[i],d=Math.hypot(t.x-ex,t.y-ey);
        if(d>=(g.kind===8?212.01:550))continue;
        const hit=g.kind===8?inside(t.x,t.y,t.z,e.fromOrigin*2.1*t.scale*larger+1)
          :inside(t.x,t.y,t.z+e.centre*t.scale,e.fromCentre*t.scale*(g.kind===5?Math.max(1,t.width??1):1)*larger+1);
        if(!hit)continue;
        // Facades cast with their far stand-ins, the closed volumes of the buildings.
        const seen=Math.max(Math.hypot(d,lodLift),g.kind===5?facadeDetail:detail),own=seen>=g.far+.01?2:seen>=42.01&&e.fineFades?1:0;
        selector.keep(g.bucket+own,g.firstTree+i);
      }
    }
    if(wildRing)for(let slot=0;slot<wildCells.length;slot++){
      const c=wildCells[slot];
      if(!c||wildRing.slots[slot]===undefined)continue;
      const base=wildFirst+slot*wildRoom;
      for(let i=0;i<c.big.length;i++){
        const t=c.big[i],g=wildSpan(3,t.model),e=g.extent,d=Math.hypot(t.x-ex,t.y-ey),seen=Math.max(Math.hypot(d,lodLift),detail);
        if(d>550||!inside(t.x,t.y,t.z+e.centre*t.scale,e.fromCentre*t.scale*larger+1))continue;
        selector.keep(g.bucket+(seen>=g.far+.01?2:seen>=42.01&&e.fineFades?1:0),base+i);
      }
      if(near)for(let i=0;i<c.small.length;i++){
        const t=c.small[i],d=Math.hypot(t.x-ex,t.y-ey),seen=Math.max(Math.hypot(d,lodLift),detail);
        if(d>=212.01)continue;
        const g=wildSpan(8,t.model),e=g.extent;
        if(!inside(t.x,t.y,t.z,e.fromOrigin*2.1*t.scale*larger+1))continue;
        selector.keep(g.bucket+(seen>=g.far+.01?2:seen>=42.01&&e.fineFades?1:0),base+wildLimits.big+i);
      }
    }
    const kept=selector.finish(instanceRecords,records);
    if(kept)store.uploadRows(casterOffsets[k]/2048,Math.ceil(2*kept/2048),records);
    // Buildings before trees before understory, should the budget run out.
    for(const kind of [5,3,8])for(let b=0;b<bucketSpan.length;b++){
      const g=bucketSpan[b-b%3],count=selector.count(b);
      if(!count||g.kind!==kind)continue;
      // Trees occupy the first three buckets per model. Keep the detailed
      // silhouette near the car and use the merged crown in the far map.
      const levels=kind===3&&treeLevels[Math.floor(b/3)];
      if(levels){
        const level=levels[near?(b%3===2?2:1):3];
        push(level.first,level.count*count,kind,level.count,first+selector.first(b),level.coarse);
        continue;
      }
      const n=b%3===0?g.fine:b%3===1?g.medium:g.coarse;
      push(g.first,n*count,g.kind,n,first+selector.first(b),g.coarse);
    }
    // The fixed budget: whatever lies beyond it is left out of this refresh.
    let sum=moving;
    out=out.filter(b=>(sum+=b.count)<=budget);
    return out.map(switchesOf);
  }
  // Distance whose detail facades cast with: beyond the fade-in of their stand-ins.
  const facadeDetail=95;
  // Splats each light map drew in its last refresh (for the bench page).
  const casterCounts=sunCascades.map(()=>0),shadowEye=[0,0,0];
  const casterKinds=sunCascades.map(()=>({}));
  // The still casters of each map's last refresh.
  const stillCounts=sunCascades.map(()=>0),stillKinds=sunCascades.map(()=>({}));
  // The storm's last place: x, y, how far its cloud has risen with the land, the ground at its foot.
  let stormLift=null;
  function draw(cam,vehicle,measure=false,frame={}){
    const began=performance.now(),seconds=frame.seconds??began*.001;
    const plantTime=frame.plantTime??impacts?.rebuilding?.time??0;
    vegetation?.step(plantTime);
    const splatsOn=settings.primitive!=='off';
    const rain=Number(!!route&&settings.weather==='storm'),night=!!route&&(settings.night||settings.weather==='night');
    // The lighthouse (layer 10) is lit at night, in a thunderstorm and from dusk (harbourDark in harbour.js).
    const beaconLit=night||rain>0||(!!route&&settings.sunElevation<10);
    // The supercell is switched on and off apart from the weather (settings.supercell, off by
    // default): switched off it is not drawn and leaves the light, sky and shadows alone.
    const cellShown=!!supercell&&!!settings.supercell;
    // Where the storm is on its way at its own clock (storm-track.js, settings.stormTime):
    // shift from its birthplace, its cloud risen with the land, and the tornado's foot.
    const stormAt=cellShown&&route?.storm?route.storm.at(settings.stormTime??0):null;
    if(stormAt&&(!stormLift||Math.hypot(stormAt.x-stormLift[0],stormAt.y-stormLift[1])>2))
      stormLift=[stormAt.x,stormAt.y,stormLand(route.surface,stormAt.x,stormAt.y)-stormLand(route.surface,tornadoSite.x,tornadoSite.y),route.surface(stormAt.x,stormAt.y)];
    const cellShift=stormAt?[stormAt.x-tornadoSite.x,stormAt.y-tornadoSite.y,stormLift[2]]:[0,0,0];
    const snowing=Number(!!route&&settings.weather==='snow'),snowCover=route?settings.snowCover??0:0;
    const tier=qualityLevels[settings.quality]??qualityLevels.hoch;
    const scale=Math.min(devicePixelRatio,1.35,1500/canvas.clientWidth)*tier.scale;
    const w=frame.w??Math.max(1,Math.round(canvas.clientWidth*scale)),h=frame.h??Math.max(1,Math.round(canvas.clientHeight*scale));
    if(!frame.rear&&(canvas.width!==w||canvas.height!==h)){canvas.width=w;canvas.height=h}
    const vf=Math.tan(cam.fov/2),hf=vf*w/h;
    const seen=g=>tileVisible(cam,hf,vf,g.x,g.y,g.z,g.r);
    // How high the eye is above the ground: the far view fades in, detail goes by the true distance.
    // A camera that hangs out over a cliff beside its car is not in the air: the ground is the
    // higher of the land under the eye and under a vehicle close by.
    let landBelow=cam.eye[2];
    if(route){
      landBelow=route.surface(cam.eye[0],cam.eye[1]);
      if(vehicle&&Math.hypot(vehicle.x-cam.eye[0],vehicle.y-cam.eye[1])<80)landBelow=Math.max(landBelow,route.surface(vehicle.x,vehicle.y));
    }
    const air=(frame.rear?rearAirView:airView).update(cam.eye,landBelow,began);
    // The far view (far-land.js) is drawn at every height of the eye, to the horizon; the bench
    // may switch it off for a comparison (splatBench.farView(0)).
    const farOn=!!route&&(settings.farView??1)>0,lift=lodLift=route?air.lift:0;
    splats.uniform4f('farView',route?air.gate:0,lift,0,0);
    // Low over the ground the near land is still drawn in full and hides most of what stands far
    // off: the far view's trees and houses reach half as far there, their whole way from 160 m up
    // over the low land round about (the lowest of the ground under the eye and 450 m round it:
    // over a mountain's flank the view is open).
    let landLow=landBelow;
    if(route)for(const [dx,dy] of lowRing)landLow=Math.min(landLow,route.surface(cam.eye[0]+dx,cam.eye[1]+dy));
    const aloft=route?lift+Math.max(0,landBelow-landLow):0;
    // The terrain mesh reaches the horizon at every height. Its trees and
    // houses as coarse copies are detail by distance: near the ground the full world reaches 550 m
    // and the land's tint stands for woods and towns beyond (those copies cost some 2.5 ms there and
    // are mostly hidden by the near land); from 18 m up (the gate, far-land.js) their reach grows.
    {const high=Math.min(1,Math.max(0,(aloft-50)/110));farFade[2]=550+(900+(farReach[0]-900)*high-550)*air.gate;farFade[3]=560+(1150+(farReach[1]-1150)*high-560)*air.gate}
    const batches=[],groundBatches=[[],[],[],[],[],[],[],[]],grains=[],waterBatches=[];
    const cellKeep=coverKeep,cellRuns=coverRuns;
    function add(first,count,kind=0,length=1,firstTree=0,fade=null,coarse=0){
      batches.push({first,count,kind,length,firstTree,fade,coarse});
    }
    const deck=route?.crossings?.geometry(cam.eye);
    if(deck){
      spanCount=Math.min(deck.count,spanCapacity);
      const n=Math.ceil(spanCount/512)*512;
      if(n){
        const data=new Float32Array(n*16);
        for(let i=0;i<spanCount;i++)packSplat(data,i,deck.data,i,0,M.roadSpan);
        store.uploadRows(spansAt/512,n/512,data);
      }
    }
    if(spanCount)add(spansAt,spanCount);
    floodFeed.bind();
    gl.activeTexture(gl.TEXTURE0);store.bind();
    // The two views share the terrain samples, horizon and GPU buffers.
    // Moving their centre back and forth resamples thousands of cells twice.
    const groundEye=frame.groundEye??cam.eye,snap=groundLattice.snap;
    const cx=Math.round(groundEye[0]/snap)*snap,cy=Math.round(groundEye[1]/snap)*snap;
    splats.uniform2f('groundOffset',cx/groundLattice.step,cy/groundLattice.step);
    if(route&&(cx!==groundX||cy!==groundY)){pack(makeGround(cx,cy,route),0,3);upload(0,ground.count);groundX=cx;groundY=cy}
    // The sun and how much of its own shadow it casts: none at night, in a storm or snowfall,
    // and fading under the anvil of the supercell, whose gloom hides the sun (supercell.js).
    const azimuth=settings.sunAzimuth/deg,altitude=settings.sunElevation/deg;
    const sun=[Math.sin(azimuth)*Math.cos(altitude),Math.cos(azimuth)*Math.cos(altitude),Math.sin(altitude)];
    // The same gloom as the composite gives the land under the eye; its light edge keeps the shadows.
    const anvil=700/Math.max(.3,sun[2]),gloom=cellShown?Math.max(gloomAt(cam.eye[0],cam.eye[1],cellShift),
      .85*gloomAt(cam.eye[0]+sun[0]*anvil,cam.eye[1]+sun[1]*anvil,cellShift)):0;
    // Rain showers (showers.js): where their map lies now and what they do at the eye
    // (rain, shade of the sun, deck overhead, rain within reach of the near drops).
    const showerPower=route?showersOn(settings.weather,settings.showers):0;
    const showerPlace=showerFeed.place(seconds,showerPower),showerHere=showerFeed.at(cam.eye,sun,seconds,showerPower,cloudFloor.at(cam.eye[0],cam.eye[1]));
    const clearWeather=settings.weather==='clear'&&sky.clearStart!=null;
    const moisture=clearWeather?0:route?.hydrology?.cloudAt(cam.eye[0],cam.eye[1])??0;
    const rainField=clearWeather||snowing?null:route?.hydrology?.cycle?.air;
    const precipitation=snowing||rainNear(rainField,cam.eye[0],cam.eye[1],53)>0;
    showerHere[0]=rainNear(rainField,cam.eye[0],cam.eye[1]);
    showerHere[2]=Math.max(showerHere[2],moisture);
    showerFeed.bind(gl);
    cloudFloor.bind(gl,cloudFloorUnit);
    splats.uniform1i('cloudFloor',cloudFloorUnit);splats.uniform3f('cloudFloorBox',...cloudFloor.box);
    splats.uniform4f('showers',...showerPlace);splats.uniform4f('showerEye',showerHere[0],showerHere[1],showerHere[2],snowing||Number(!!settings.freezing));
    const sunStrength=night||rain||snowing?0:Math.min(1,Math.max(0,(settings.sunElevation-.5)/2.5))*(1-(t=>t*t*(3-2*t))(Math.min(1,Math.max(0,(gloom-.2)/.6))));
    const mesh=drawTerrain&&settings.terrain!=='splats'&&!route.assemble?.active;
    const realismSwitches=settings.realism;
    const terrainOn=!!terrainShadow&&realismSwitches.terrainShadows>0&&sunStrength>.02;
    if(terrainOn)terrainShadow.update(groundX,groundY,sun,groundEye[2]);
    if(terrainShadow)terrainShadow.uniforms(splats,terrainOn);
    const terrain={first:0,count:ground.count,kind:-1,length:1,firstTree:0};
    const tileSeen=(x,y,z,r)=>tileVisible(cam,hf,vf,x,y,z,r);
    // The mesh carries the distant ground. Blades and gravel stay close to the camera.
    const stalksOff=unit((lift-30)/30),basesOff=unit((lift-110)/80),high=unit((lift-40)/200),more=unit((lift-60)/50),baseStride=6;
    splats.uniform4f('coverAir',1-stalksOff,1+.3*high,1-basesOff,more);
    for(let level=0;level<levels.length;level++){
      // Only the splat terrain fallback needs the ground cells in the mirror.
      if(mesh&&(frame.rear||lift>=130||level>1))break;
      const l=levels[level],size=l.ring.size,f=l.air;
      f.set(l.fade);
      if(level===1){f[0]*=1-basesOff;f[1]*=1-basesOff;f[2]+=75*high;f[3]+=30*high}
      if(level===2){f[0]+=140*high;f[1]+=125*high;f[2]+=110*high;f[3]+=30*high}
      if(mesh){
        const scale=1-unit((lift-70)/60);
        f[0]*=scale;f[1]*=scale;
        f[2]=(level===0?85:105)*scale;f[3]=130*scale;
      }
      // The nearest level without its stalks: the base of each tuft, a sixth of its splats. The
      // farther levels with four and three times their tufts.
      const stride=level===0&&stalksOff>=1?baseStride:1,per=level===0?l.samples/stride:!mesh&&more>0?l.samples*(level===1?4:3):l.samples;
      l.ring.forEach(cam.eye,{near:f[0],far:f[3],height:elevation,visible:tileSeen},tile=>{
        const first=l.start+tile.slot*64;
        const cells=l.cells,at=tile.slot*256;
        if(tile.fresh){
          const records=makeCoverTile(tile.ix,tile.iy,level,route);
          store.uploadTexels(first*4,256,records);
          for(let i=0;i<64;i++){
            cells[at+4*i]=records[16*i];cells[at+4*i+1]=records[16*i+1];cells[at+4*i+2]=records[16*i+2];
            cells[at+4*i+3]=distanceTo(records[16*i+4],records[16*i+5]);
          }
          if(!tile.reused)loadedCover+=l.tileCount;
        }
        if(frame.rear)return;
        const inland=shoreline(tile.y)-tile.x>size+12;
        if(level===0&&basesOff>=1&&inland)return;
        const bases=stride>1&&inland?stride:1;
        // Keep complete six-blade tufts at the same seeded positions. Above
        // the stalk fade only their bases are drawn, one sample per tuft.
        const each=level>0?per:tier.tufts*baseStride/bases;
        // The shader grows the blades and grains of a cell and then drops those
        // outside the view or their fade distances. Cells where it would drop
        // all of them stay here; the rest go out as contiguous runs.
        const ex=cam.eye[0],ey=cam.eye[1],step=l.step;
        const inside=sphereVisible(cam,hf,vf,tile.x,tile.y,tile.z,-(size*.75+4));
        const least=Math.max(0,tile.distance-size*.71);
        if(least>=f[3])return;
        if(inside&&tile.distance+size*.71<f[3]&&(f[1]<=0||least>f[0]))
          batches.push({first,count:64*each,kind:4,length:each,firstTree:0,fade:f,coarse:0,stride:bases});
        else{
          // A blade lies at most .74 steps beside its cell centre, plus its own length.
          const reach=.74*step+.6;
          for(let i=0;i<64;i++){
            const x=cells[at+4*i],y=cells[at+4*i+1],dx=Math.abs(x-ex),dy=Math.abs(y-ey);
            cellKeep[i]=distanceTo(Math.max(dx-reach,0),Math.max(dy-reach,0))<f[3]&&
              (f[1]<=0||distanceTo(dx+reach,dy+reach)>f[0])&&
              sphereVisible(cam,hf,vf,x,y,cells[at+4*i+2],(1.42*reach)*(1+cells[at+4*i+3])+.5*step+3)?1:0;
          }
          const runs=keptRuns(cellKeep,64,Math.floor(1000/each),cellRuns);
          for(let k=0;k<runs;k++)batches.push({first:first+cellRuns[2*k],count:(cellRuns[2*k+1]-cellRuns[2*k])*each,kind:4,length:each,firstTree:0,fade:f,coarse:0,stride:bases});
        }
        if(level===0&&tier.grains.length&&lift<41&&tile.distance<size*.71+41.){
          // Fine grains fade out by 13 m, coarse ones exist between 6 and 41 m.
          for(const [side,reach,inner] of tier.grains)if(tile.distance<size*.71+reach){
            const half=step*.5+.02;
            for(let i=0;i<64;i++){
              const x=cells[at+4*i],y=cells[at+4*i+1],dx=Math.abs(x-ex),dy=Math.abs(y-ey);
              cellKeep[i]=distanceTo(Math.max(dx-half,0),Math.max(dy-half,0))<reach&&
                distanceTo(dx+half,dy+half)>inner&&
                sphereVisible(cam,hf,vf,x,y,cells[at+4*i+2],(1.42*half+.4)*(1+cells[at+4*i+3])+2)?1:0;
            }
            const length=side*side,runs=keptRuns(cellKeep,64,Math.floor(1000/length),cellRuns);
            for(let k=0;k<runs;k++)
              grains.push({first:first+cellRuns[2*k],count:(cellRuns[2*k+1]-cellRuns[2*k])*length,kind:7,length,firstTree:0});
          }
        }
      });
    }
    if(splatsOn&&!frame.rear)scatter?.draw(cam.eye,tileSeen,tier.lod,store,batches,lift);
    const nearby=(frame.rear?rearGroups:mainGroups)(cam.eye,farOn?farFade[3]:550);
    // Layer 12 holds fine detail (ivy leaves, the castle's stones), sent only within 150 m;
    // layer 15 the smallest things and what stands inside the houses, within 60 m.
    // The far copy of a landmark (layer landmarkLayer) is sent up to its own reach.
    for(const g of nearby.land)if((g.layer!==10||beaconLit)&&((g.layer!==12&&g.layer!==15)||distanceTo(g.x-cam.eye[0],g.y-cam.eye[1],lift)<g.r+(g.layer===15?60:150)/tier.lod)&&(g.layer===landmarkLayer?sphereVisible(cam,hf,vf,g.x,g.y,g.z,g.r,landmarkReach):seen(g))){
      if(g.layer<8)groundBatches[g.layer].push({first:g.first,count:g.count,kind:0,length:1,firstTree:0});
      else add(g.first,g.count);
    }
    // The far view: beyond 550 m every farStride-th splat of a group, grown to match; lamps all.
    if(farOn)for(const g of nearby.land){
      if(g.layer<8||g.layer===12||(g.layer===10&&!night))continue;
      const d=distanceTo(g.x-cam.eye[0],g.y-cam.eye[1]);
      if(d+g.r<farFade[0]||d-g.r>farFade[3]||!sphereVisible(cam,hf,vf,g.x,g.y,g.z,g.r))continue;
      const stride=g.layer===10?1:farStride;
      batches.push({first:g.first,count:Math.ceil(g.count/stride),kind:0,length:1,firstTree:0,fade:farFade,coarse:0,air:stride});
    }
    for(const g of nearby.rocks){
      const distance=distanceTo(g.x-cam.eye[0],g.y-cam.eye[1])-g.r;
      if(distance<223&&seen(g)){
        const samples=distance<68?g.samples:distance<112?g.samples/2:4;
        // The shader drops patches outside the view or beyond 223 m and the
        // flakes (the second half of a full set) beyond 68 m, each by its own
        // distance. Blocks get the level they need: 0 none, 1 base, 2 with flakes.
        const blocks=g.blocks,n=blocks.length/4,flakes=samples===g.samples;
        for(let b=0;b<n;b++){
          const x=blocks[4*b],y=blocks[4*b+1],z=blocks[4*b+2],radius=blocks[4*b+3];
          const reach=distanceTo(x-cam.eye[0],y-cam.eye[1],z-cam.eye[2])-radius;
          rockLevel[b]=reach>=223||!sphereVisible(cam,hf,vf,x,y,z,radius)?0:flakes&&reach<68?2:1;
        }
        // Runs of one level; up to two dropped blocks inside a run cost less than a draw call.
        let from=-1,level=0,last=-1;
        for(let b=0;b<=n;b++){
          const v=b<n?rockLevel[b]:3;
          if(v===0)continue;
          if(from>=0&&(v!==level||b-last-1>2)){
            const length=level===2||!flakes?samples:samples/2,start=from*rockBlock;
            add(g.first+start,(Math.min(g.count,(last+1)*rockBlock)-start)*length,9,length);
            from=-1;
          }
          if(from<0){from=b;level=v}
          last=b;
        }
      }
    }
    // Trees, understory and facades. The shader hides the medium level of an
    // instance beyond g.far and the fine level beyond 42 m, each by the
    // instance's own distance; such splats and instances outside the view are
    // not sent at all. The group still decides as before what may be drawn.
    chosen.begin();
    const larger=Math.max(1,settings.size);
    const occluded=mesh&&drawTerrain.occlusion(cam.eye,groundEye,lift);
    function hiddenTree(t,e){
      if(!occluded||!treeLevels[t.model])return false;
      const radius=e.fromCentre*t.scale*larger+2;
      return occluded(t.x,t.y,t.z+e.centre*t.scale+radius,radius);
    }
    const fades=frame.rear?treeRanges.mirror:treeRanges[settings.quality]??treeRanges.hoch;
    // Both sides of the 550 m boundary use the same last level. Fade it
    // just once, at the end of the visible range for the current altitude.
    const horizon=farOn?[fades[4][0],fades[4][1],farFade[2],farFade[3]]:fades[4];
    function keepTree(t,e,d,index){
      // The fade uses the splat centre, not its footprint. Keep both
      // templates while any part of the crown can be in the handover.
      const pad=Math.min(10,e.horizontal*t.scale*1.1);
      const bucket=treeBucket(fades,d,pad);
      chosen.keep(treeFirst+9*t.model+(frame.rear?Math.max(2,bucket):bucket),index);
    }
    for(const g of nearby.trees)if(seen(g)){
      const reach=distanceTo(Math.max(0,distanceTo(g.x-cam.eye[0],g.y-cam.eye[1])-g.r),lift)*tier.lod;
      if(g.kind===8&&reach>212)continue;
      const groupLevel=reach<42?0:reach<g.far?1:2,e=g.extent,members=g.members;
      for(let i=0;i<members.length;i++){
        const t=members[i],flat=distanceTo(t.x-cam.eye[0],t.y-cam.eye[1]),distance=distanceTo(flat,lift),d=distance*tier.lod;
        // Beyond 550 m from the eye the far view draws it.
        if(g.kind===8?d>=212.01:farOn&&distance>=550)continue;
        // Understory leans with the slope, facades stretch in width.
        const visible=g.kind===8
          ?sphereVisible(cam,hf,vf,t.x,t.y,t.z,e.fromOrigin*2.1*t.scale*larger+2)
          :sphereVisible(cam,hf,vf,t.x,t.y,t.z+e.centre*t.scale,e.fromCentre*t.scale*(g.kind===5?Math.max(1,t.width??1):1)*larger+2);
        if(!visible)continue;
        if(g.kind===3&&hiddenTree(t,e))continue;
        if(t.sweepable&&route.hydrology?.earth?.sample(t.x,t.y,1)>.5)continue;
        if(t.bank&&instanceRecords[(g.firstTree+i)*instanceFloats+3]<.002)continue;
        if(g.kind===3&&treeLevels[t.model]){
          keepTree(t,e,distance,g.firstTree+i);
          continue;
        }
        const own=d>=g.far+.01?2:d>=42.01&&e.fineFades?1:0;
        chosen.keep(g.bucket+Math.max(groupLevel,own),g.firstTree+i);
      }
    }
    // The far view: trees and buildings beyond 550 m, each with a few splats of its coarsest level.
    const farFirst=9*models.length;
    if(farOn)for(const g of nearby.trees){
      if(g.kind===8)continue;
      const reach=distanceTo(g.x-cam.eye[0],g.y-cam.eye[1]);
      if(distanceTo(reach+g.r,lift)<550||reach-g.r>farFade[3]||!sphereVisible(cam,hf,vf,g.x,g.y,g.z,g.r))continue;
      const e=g.extent,members=g.members,model=g.bucket/3%models.length;
      farSpan[model]=g;
      for(let i=0;i<members.length;i++){
        const t=members[i],flat=distanceTo(t.x-cam.eye[0],t.y-cam.eye[1]);
        if(distanceTo(flat,lift)<550||flat>farFade[3])continue;
        if(!sphereVisible(cam,hf,vf,t.x,t.y,t.z+e.centre*t.scale,e.fromCentre*t.scale*(g.kind===5?Math.max(1,t.width??1):1)*larger+2))continue;
        if(g.kind===3&&treeLevels[model]){
          if(!hiddenTree(t,e))chosen.keep(treeFirst+9*model+8,g.firstTree+i);
          continue;
        }
        chosen.keep(farFirst+model,g.firstTree+i);
      }
    }
    if(wildRing){
      // A cell is generated when it first comes into view, a few per frame.
      let fresh=8;
      const near=(x,y,z,r)=>tileVisible(cam,hf,vf,x,y,z+10,r+22);
      wildRing.forEach(cam.eye,{near:0,far:wildReach,height:elevation,visible:near},tile=>{
        const base=wildFirst+tile.slot*wildRoom;
        if(tile.fresh){
          wildCells[tile.slot]=null;
          if(fresh--<=0){wildRing.slots[tile.slot]=undefined;return}
          wildCells[tile.slot]=wilds.cell(tile.ix,tile.iy);
        }
        const made=wildCells[tile.slot];
        if(!made)return;
        wilds.grow(made);
        if(tile.fresh||made.packedTick!==made.tick){
          made.packedTick=made.tick;
          made.big.forEach((t,i)=>packInstance(instanceRecords,instanceFloats*(base+i),t,t.crown??1));
          made.small.forEach((t,i)=>packInstance(instanceRecords,instanceFloats*(base+wildLimits.big+i),t,t.grade));
        }
        const c=made;
        for(let i=0;i<c.big.length;i++){
          const t=c.big[i],g=wildSpan(3,t.model),e=g.extent,flat=distanceTo(t.x-cam.eye[0],t.y-cam.eye[1]),d=distanceTo(flat,lift)*tier.lod;
          if(flat>wildReach||!sphereVisible(cam,hf,vf,t.x,t.y,t.z+e.centre*t.scale,e.fromCentre*t.scale*larger+2))continue;
          if(hiddenTree(t,e))continue;
          if(treeLevels[t.model]){
            const distance=distanceTo(flat,lift);
            if(distance<horizon[3])keepTree(t,e,distance,base+i);
            continue;
          }
          chosen.keep(g.bucket+(d>=g.far+.01?2:d>=42.01&&e.fineFades?1:0),base+i);
        }
        if(tile.distance<212/tier.lod+wildCell*.71)for(let i=0;i<c.small.length;i++){
          const t=c.small[i],d=distanceTo(t.x-cam.eye[0],t.y-cam.eye[1],lift)*tier.lod;
          if(d>=212.01)continue;
          const g=wildSpan(8,t.model),e=g.extent;
          if(!sphereVisible(cam,hf,vf,t.x,t.y,t.z,e.fromOrigin*2.1*t.scale*larger+2))continue;
          chosen.keep(g.bucket+(d>=g.far+.01?2:d>=42.01&&e.fineFades?1:0),base+wildLimits.big+i);
        }
      });
    }
    if(wetland){
      const count=wetland.update(cam.eye),start=instanceTotal-wetlandLimit;
      for(let i=0;i<count;i++){
        const t=wetland.pool[i];
        if(!sphereVisible(cam,hf,vf,t.x,t.y,t.z,4))continue;
        const g=wildSpan(8,t.model),d=distanceTo(t.x-cam.eye[0],t.y-cam.eye[1],lift);
        if(d>170)continue;
        packInstance(instanceRecords,instanceFloats*(start+i),t,t.grade);
        chosen.keep(g.bucket+(d*tier.lod>93?2:d*tier.lod>42?1:0),start+i);
      }
    }
    const kept=chosen.finish(instanceRecords,chosenRecords);
    if(kept)store.uploadRows(chosenOffset/2048,Math.ceil(2*kept/2048),chosenRecords);
    // Consecutive buckets overlap at each handover. Their shared instance
    // records are drawn once per level with complementary distance fades.
    for(const id of treeIds){
      const start=treeFirst+9*id;
      for(let i=0;i<5;i++){
        const b=start+2*i;
        const count=chosen.count(b)+(i>0?chosen.count(b-1):0)+(i<4?chosen.count(b+1):0);
        if(!count)continue;
        const level=treeLevels[id][i];
        batches.push({first:level.first,count:level.count*count,kind:3,length:level.count,
          firstTree:chosenFirst+chosen.first(i?b-1:b),coarse:level.coarse,fade:i===4?horizon:fades[i],air:1});
      }
    }
    for(let b=0;b<bucketSpan.length;b++){
      const g=bucketSpan[b-b%3],count=chosen.count(b);
      if(!count)continue;
      const n=b%3===0?g.fine:b%3===1?g.medium:g.coarse;
      add(g.first,n*count,g.kind,n,chosenFirst+chosen.first(b),null,g.coarse);
    }
    if(farOn)for(let model=0;model<models.length;model++){
      const count=chosen.count(farFirst+model),g=farSpan[model];
      if(!count)continue;
      // Above 300 m over the ground fewer splats stand for a tree, down to half at 800 m: more
      // trees are in sight from there, and each is smaller.
      const thin=1+Math.min(1,Math.max(0,(lift-300)/500));
      // A facade's far level of a few dozen boxes is drawn whole: every third box would leave holes in its walls.
      const stride=g.kind===5?(g.coarse>48?3:1):Math.max(1,Math.round(g.coarse/tier.farTree*thin)),n=Math.ceil(g.coarse/stride);
      batches.push({first:g.first,count:n*count,kind:g.kind,length:n,firstTree:chosenFirst+chosen.first(farFirst+model),fade:farFade,coarse:g.coarse,air:stride});
    }
    // Light maps of the sun: choose casters for each cascade whose refresh starts now.
    const mapOn=splatsOn&&!frame.rear&&!!sunMap&&tier.nearMap>0&&realismSwitches.sunShadows>0&&sunStrength>.02;
    if(sunMap&&tier.nearMap)sunMap.resize(0,tier.nearMap);
    if(mapOn){
      // What moves in the still maps: the drawbridge, craters that appear and the tornado's track.
      // While the healing wave runs (heal.js) they are drawn again four times a second.
      // From the air the maps lie around the ground under the eye, where their shadows fall.
      shadowEye[0]=cam.eye[0];shadowEye[1]=cam.eye[1];shadowEye[2]=cam.eye[2]-lift;
      const plan=sunMap.plan(shadowEye,cam.forward,sun,seconds,`${route?.castle?.angle??0},${impacts?.impacts.length??0},${impacts?.stormVersion??0},${route?.heal?.active?Math.floor(route.heal.time*4):-1},${route?.assemble?.stamp??-1},${route?.fire?.burning?Math.floor(route.fire.clock/3):route?.fire?.burntCells??0},${route?.lava?.map.flowing?'f'+Math.floor(route.lava.map.covered/150)+'.'+Math.floor(route.lava.map.clock/15):route?.lava?.map.covered??0},${impacts?.fallen??0}`);
      sunMap.cascades.forEach((c,k)=>{
        // The cars of a live cascade, in the frame its map has after this frame.
        const view=c.live?sunMap.liveView(k)??plan[k]:null,moving=view?movingCasters(view,cam,vehicle):[];
        const count=moving.reduce((n,b)=>n+b.count,0);
        if(c.live)sunMap.setMoving(k,moving);
        if(plan[k]){
          const list=chooseCasters(k,plan[k],cam,k===0,vehicle,count);
          sunMap.setCasters(k,list);
          stillCounts[k]=list.reduce((n,b)=>n+b.count,0);
          stillKinds[k]={};for(const b of list)stillKinds[k][b.kind]=(stillKinds[k][b.kind]??0)+b.count;
        }
        casterCounts[k]=stillCounts[k]+count;
        casterKinds[k]={...stillKinds[k]};for(const b of moving)casterKinds[k][b.kind]=(casterKinds[k][b.kind]??0)+b.count;
      });
    }else if(sunMap&&!frame.rear){sunMap.reset();casterCounts.fill(0);stillCounts.fill(0)}
    meta.casters=casterCounts;meta.casterKinds=casterKinds;
    if(!frame.rear)add(playerAt,car.count,1);
    if(pondMirror)batches.push(...pondMirror.frame(splats,store,cam,hf,vf,vehicle,{first:playerAt,count:car.count,kind:1,length:1,firstTree:0},instanceRecords));
    if(precipitation)add(0,rainInstances,10,1);
    const loose=vehicle.loose;
    if(loose?.dirty){
      store.uploadRows(looseOffset/2048,looseTexels/2048,loose.data);
      loose.dirty=false;
    }
    splats.uniform3f('looseWindow',loose?.x??0,loose?.y??0,loose?.active?looseOffset:-1);
    const dust=vehicle.dust;
    if(route&&dust?.count){
      store.uploadRows(dustOffset/2048,Math.ceil(dust.count*4/2048),dust.records);
      add(dustOffset/4,dust.count,0,1);
    }
    if(route){
      const tracks=vehicle.tracks,[tx,ty]=trackWindow.update(tracks,cam.eye[0],cam.eye[1]);
      meshTracks.x=tx;meshTracks.y=ty;meshTracks.at=tracks?.tiles.size?trackOffset:-1;
      splats.uniform2f('trackWindow',tx,ty);splats.uniform1i('trackOffset',trackOffset);
      // The tracks from before the healing wave are read while it runs (heal.js).
      const old=(tracks?.old?.size??0)>0;
      splats.uniform1i('tracksNear',Number((tracks?.tiles.size??0)>0||old));
      splats.uniform1i('trackOldOffset',old?trackOldOffset:-1);
    }
    splats.uniform3f('healWave',...(route?.heal?.uniform??[0,0,-1]));
    // The wave the world assembles with at the start (assemble.js); off without one.
    const assembly=route?.assemble?.active?route.assemble:null;
    splats.uniform4f('assembleWave',assembly?assembly.x:0,assembly?assembly.y:0,assembly?assembly.time:0,assembly?1:0);
    if(impacts){
      const m=impacts.uniforms(seconds),flash=impacts.flash??[0,0,0,0];
      impacts.upload(store,impactOffset);
      // Craters and the tornado's track (storm-track.js) share the map; it stays when the storm is off.
      splats.uniform1i('impactOffset',impacts.active?impactOffset:-1);
      splats.uniform4fv('impactBox',m.box);splats.uniform1i('impactRows',m.rows);
      splats.uniform4fv('impactRecent[0]',m.recent);splats.uniform4fv('impactFelled[0]',m.felled);splats.uniform4fv('impactFlash',flash);
    }else splats.uniform1i('impactOffset',-1);
    // Wildfire (fire.js): its maps, the frame's uniforms and its pool of flames and smoke.
    fireFeed.bind();
    fireFeed.uniforms(splats,route?.fire?.air.wind(cam.eye[0],cam.eye[1]),rain,settings,cam.eye);
    const layered=floating&&!!route;
    const firePool=fireFeed.upload(store,fireOffset,cam.eye,layered,layered?cam.forward:null);
    // Lava (lava.js, eruption.js): its maps, the frame's uniforms and the eruption's pool.
    lavaFeed.bind();lavaFeed.uniforms(splats,night);
    // (Its column and plume go over to the sky beyond 400 m and are drawn in the cloud layer,
    // from the ground as from the air.)
    const lavaPool=lavaFeed.upload(store,eruptionOffset,cam.eye,undefined,layered?cam.forward:null);
    const debris=disasterView.upload(store,disasterOffset,route?.disasters,cam,layered);
    splats.uniform2f('fireSplats',fireOffset/4,treeStart);
    if(debris?.world.count)add(debris.world.first,debris.world.count,0,1);
    if(firePool?.world.count)add(firePool.world.first,firePool.world.count,0,1);
    if(lavaPool?.world.count)add(lavaPool.world.first,lavaPool.world.count,0,1);
    traffic.cars.forEach((v,n)=>{
      const s=v.sin,c=v.cos,p=v.cp,q=v.sp;
      // The free corners of the matrix carry the roll of the wheels, their steering angle and the type.
      const type=(v.type??0)%trafficTypes.length,R=trafficTypes[type].hub?.R??.3;
      poseData.set([c,-s,0,((v.rolled??0)/R)%(2*Math.PI),s*p,c*p,q,v.steer??0,-s*q,-c*q,p,type,v.x,v.y,v.z,Number(v.braking)],16*n);
    });
    if(night&&quay&&tileVisible(cam,hf,vf,719,30,3,118))add(quayAt,quay.count);
    for(let n=0;n<traffic.cars.length;n++){
      const v=traffic.cars[n];
      if(night&&Math.hypot(v.x-cam.eye[0],v.y-cam.eye[1],v.z-cam.eye[2])<180&&
        tileVisible(cam,hf,vf,v.x+14*v.sin,v.y+14*v.cos,v.z+14*v.sp,18)){
        const beam=beams.spans[(v.type??0)%trafficTypes.length];
        if(beam)add(beamAt+beam.first,beam.count,2,beam.count,n);
      }
      if(!tileVisible(cam,hf,vf,v.x,v.y,v.z+1,5))continue;
      // Each car in the detail its distance deserves.
      const far=Math.hypot(v.x-cam.eye[0],v.y-cam.eye[1],v.z-cam.eye[2]),type=trafficTypes[(v.type??0)%trafficTypes.length];
      const level=type.levels[far<trafficReach[0]?0:far<trafficReach[1]?1:2];
      add(trafficAt+level.first,level.count,2,level.count,n);
    }
    // The rotating segments join the same view-depth queue as the other weather.
    const cellSky=[];
    let cellHaze=null;
    if(cellShown){
      splats.uniform3f('cellShift',...cellShift);splats.uniform1f('cellLife',stormAt?stormAt.life:1);
      splats.uniform3f('cellFoot',tornadoSite.x+cellShift[0],tornadoSite.y+cellShift[1],stormAt?stormLift[3]:supercell.groundZ);
      const c=supercellUniforms(seconds,cam.eye,night?'night':route?settings.weather:'day',supercell.groundZ,cellShift);
      splats.uniform4f('cellLight',...c.light);splats.uniform4f('cellFlash',...c.flash);
      splats.uniform1i('cellOn',Number(c.on));
      // The composite's haze turns dark in the storm's shade as well (lighting.js, hazeGloom).
      if(c.on)cellHaze={hazeGloom:[gloomCentre[0]+cellShift[0],gloomCentre[1]+cellShift[1],c.light[1],gloomInner],hazeGloomTone:[.48,.54,.56,gloomFade],hazeGloomTop:[supercell.groundZ+cellShift[2]+cellHeights.anvil]};
      // The layer paints its splats over each other: the segments go far to near, and within
      // one segment the splats lie in the stored order seen from the south or the west
      // (supercell.js), drawn forwards or, from the north or east, backwards (firstTree 1).
      for(const g of supercell.segments){
        const x=g.anchor[0]+cellShift[0],y=g.anchor[1]+cellShift[1],z=g.anchor[2]+cellShift[2],d=Math.hypot(x-cam.eye[0],y-cam.eye[1],z-cam.eye[2]);
        if(d-g.radius>g.reach||d<g.beyond||!sphereVisible(cam,hf,vf,x,y,z,g.radius))continue;
        const dx=cam.eye[0]-x,dy=cam.eye[1]-y,across=Math.abs(dx)>Math.abs(dy);
        cellSky.push({first:cellAt+(across?supercell.count:0)+g.first,count:g.count,kind:11,length:g.count,firstTree:Number(across?dx>0:dy>0),
          far:-dx*cam.forward[0]-dy*cam.forward[1]+(z-cam.eye[2])*cam.forward[2]});
      }
    }else splats.uniform1i('cellOn',0);
    const survey=groundBatches[2];
    const pavement=[...groundBatches.slice(0,2).flat(),...groundBatches.slice(mesh?4:3,5).flat()];
    const details=[...grains,...groundBatches.slice(5).flat()];
    if(route&&!frame.rear)details.push({first:playerAt,count:171,kind:6,length:1,firstTree:0});
    // Each level draws all resident cells in one call, back to front. The GPU
    // rejects stale slots and cells outside the active ring or camera frustum.
    const groundTiles=levels.slice(0,2).map((l,level)=>({first:l.start,count:64*l.side*l.side,
      kind:-2,length:1,firstTree:level})).reverse();
    if(canopy&&farOn&&splatsOn){
      if(!frame.rear)canopy.advance(groundEye[0],groundEye[1],farUpload);
      details.push({first:(farStart+canopy.shown*canopy.rows)*512,count:canopy.count,
        kind:0,length:1,firstTree:0,fade:canopy.fade,air:1});
    }
    const soilBatches=mesh?[]:[terrain,...groundTiles];
    const all=[...soilBatches,...survey,...pavement,...details,...batches];
    farKinds.fill(0);
    for(const b of all)farKinds[b.kind+3]+=b.count;
    meta.kinds=farKinds;
    meta.total=baseCount+loadedCover+(scatter?.total??0)+(cellShown?supercell.count:0);meta.submitted=domeCount+all.reduce((n,b)=>n+b.count,0);
    const sunAt=sunlightAt(cam);
    const godrays=!frame.rear&&floating&&tier.shafts&&gloom<.99?godrayFeed.frame({settings,cam,sun:sunAt,seconds,vehicle,now:began,
      showers:showerPower?{unit:showerUnit,place:showerPlace,deck:showerDeck}:null,cloudBase:cloudFloor.at(cam.eye[0],cam.eye[1])}):null;
    if(godrays&&gloom>0)for(let i=0;i<3;i++)godrays.tint[i]*=1-gloom;
    if(godrays&&tier.godrays)Object.assign(godrays,tier.godrays);
    splats.uniform1f('godrayShafts',godrays?1:0);
    splats.uniform3f(u.carPos,vehicle.x,vehicle.y,vehicle.z);
    splats.uniformMatrix3fv(u.bodyFrame,false,vehicle.frame);
    if(poseData.length){splats.uniformMatrix4fv(u['trafficPose[0]'],false,poseData);splats.uniform4fv(u['trafficWheel[0]'],wheelGeometry)}
    nearbyTrafficLights(traffic.cars,cam.eye,localLightCars,lightDistances);
    splats.uniform4fv(u.nearbyLightCars,localLightCars);
    // The car's shape: a leg of its forms (vehicle.morphLeg, {a,b,t,wave?} as makeMorphState in
    // engine/morph.js gives it), or simply vehicle.morph, the share of the sports car. carMorph is
    // that share for the shading, sportsLook turns a splat's progress into its share.
    plainLeg.t=vehicle.morph??0;
    const givenLeg=morphSet?vehicle.morphLeg??plainLeg:null;
    canonicalLeg(givenLeg,carLeg);
    // A leg into a form the car does not have shows the rally car.
    if(morphSet&&carLeg.b>=morphSet.forms.length)canonicalLeg(null,carLeg);
    const morph=sportsAt<1?0:carLeg.b===sportsAt?carLeg.t:carLeg.a===sportsAt?1-carLeg.t:0;
    splats.uniform1f('carMorph',morph);
    splats.uniform2f('sportsLook',sportsAt>0&&carLeg.a===sportsAt?1:0,sportsAt<1?0:carLeg.b===sportsAt?1:carLeg.a===sportsAt?-1:0);
    if(morphSet)morphSet.bind(splats,carLeg,givenLeg.wave??morphSet.wave);
    // The boat (boat-form.js): its share in the shape and in a splat's look, the hubs the
    // wheels leave (sports-car.js), and whether the hull is submerged.
    const boat=boatAt<1?0:carLeg.b===boatAt?carLeg.t:carLeg.a===boatAt?1-carLeg.t:0;
    splats.uniform1i('boatForm',boatAt);splats.uniform1f('boatMorph',boat);splats.uniform1f('boatStowed',vehicle.stow??0);
    // Ashore the boat lies on its keel, which reaches below the plane the wheels stand on:
    // the body is drawn lower by the boat's share of that, so nothing hovers over the sand.
    if(boat>0&&!vehicle.afloat)splats.uniform3f(u.carPos,vehicle.x,vehicle.y,vehicle.z-boatLines.keel*boat);
    splats.uniform2f('boatLook',boatAt>0&&carLeg.a===boatAt?1:0,boatAt<1?0:carLeg.b===boatAt?1:carLeg.a===boatAt?-1:0);
    for(let k=0;k<2;k++){
      const hubs=morphSet?.forms[k?carLeg.b:carLeg.a]?.hubs??rallyHubs;
      for(let i=0;i<4;i++)hubData.set(hubs[i],12*k+3*i);
    }
    splats.uniform3fv('wheelHubs[0]',hubData);
    const throughWater=Math.hypot((vehicle.vx??0)-(vehicle.flowX??0),(vehicle.vy??0)-(vehicle.flowY??0));
    const {x:boatX,y:boatY}=vehicle;
    const afloat=boat>0&&route&&waterDepth(route,boatX,boatY)>0;
    const level=afloat?waterLevel(route,boatX,boatY,.6):0;
    function gradient(dx,dy){
      if(!afloat||waterDepth(route,boatX+dx,boatY+dy)<=0||waterDepth(route,boatX-dx,boatY-dy)<=0)return 0;
      const a=waterLevel(route,boatX+dx,boatY+dy,.6),b=waterLevel(route,boatX-dx,boatY-dy,.6);
      return Math.max(Math.abs(a-level),Math.abs(b-level))>.25?0:(a-b)*.5;
    }
    const inWater=afloat||(!boat&&vehicle.wade>0);
    splats.uniform3f('carWater',inWater?1:0,level,Math.min(1,Math.max(0,(throughWater-1.2)/4)));
    splats.uniform2f('waterGradient',gradient(1,0),gradient(0,1));
    // The swarm the car travels as (fast-travel.js): its flight (vehicle.swarm), and how much
    // of the car still stands as a body, for its lamps and shadow.
    const carSolid=bindSwarm(splats,morphSet,carLeg,vehicle.swarm);
    const clock=performance.now()/1000;
    // The plane (plane-form.js): its share in the shape and in a splat's look, and how its moving parts stand.
    bindPlane(splats,morphSet,carLeg,vehicle,clock);
    const liftDt=Math.min(.1,clock-(liftClock??clock));liftClock=clock;
    lampLift=Math.min(1,Math.max(0,lampLift+(vehicle.headlights?1:-1)*liftDt/.4));
    splats.uniform1f('spoilerLift',spoiler(vehicle.speed??0,morph,liftDt));
    splats.uniform1f('lampLift',lampLift);
    // The wheel hubs move with the shape; a form without hubs of its own keeps those of the form it is blended with.
    writeWheelPoses(wheelData,vehicle.wheels,carLeg.b?morphPivots(morphSet.forms[carLeg.b].name===planeName&&carLeg.a<2?planeHubShare(carLeg.t):carLeg.t,pivots,
      morphSet.forms[carLeg.a].hubs??morphSet.forms[carLeg.b].hubs??rallyHubs,morphSet.forms[carLeg.b].hubs??morphSet.forms[carLeg.a].hubs??rallyHubs):null);splats.uniformMatrix4fv(wheelUniform,false,wheelData);
    splats.uniform1f(u.seconds,seconds);
    splats.uniform1f('plantYear',plantTime%3600/3600);
    splats.uniform1f('drawbridgeAngle',route?.castle?.angle??0);
    const realism=settings.realism;
    splats.uniform4f('realism',tier.variation?realism.variation:0,tier.lod,0,0);
    // Light, sky, haze and wet roads by the time of day and the weather (lighting.js).
    const litClock=began*.001,lit=lighting.update(settings,{night,storm:!!rain,snowing:!!snowing,snowCover},
      lightClock===null?0:Math.min(1,litClock-lightClock));
    lightClock=litClock;
    disasterHaze(route?.disasters,cam.eye,lit,night);
    // Without float targets there is no composite: the old per-splat mist stays.
    splats.uniform4f('litSwitch',lit.switches[0],floating?lit.switches[1]:0,lit.switches[2],floating?lit.switches[3]:0);
    splats.uniform3f('litSun',...lit.sunLight);splats.uniform3f('litSky',...lit.skyLight);splats.uniform3f('litGround',...lit.groundLight);
    splats.uniform4f('litLevel',...lit.levels);
    splats.uniform3f('skyZenith',...lit.zenith);splats.uniform3f('skyHorizon',...lit.horizon);
    splats.uniform4f('skyGlow',...lit.glow);splats.uniform4f('skyAnti',...lit.anti);splats.uniform4f('skyHalo',...lit.halo);
    splats.uniform2f('cloudLift',settings.cloudHeight??1,route?route.surface(cam.eye[0],cam.eye[1]):0);
    // The showers' deck and rain over the floor of the clouds where the eye is (showers.js, lighting.js).
    const eyeFloor=cloudFloor.at(cam.eye[0],cam.eye[1]);
    splats.uniform1f('showerFloor',eyeFloor);
    splats.uniform3f('shadowing',terrainOn||mapOn?sunStrength:0,Number(mapOn),Number(mapOn));
    splats.uniform2f('contentDetail',settings.content.backlight,settings.content.variety);
    splats.uniform2f(u.lamps,Number(vehicle.headlights)*carSolid,Number(vehicle.brakeLights)*carSolid);
    const strike=lightning(seconds,...cam.eye);
    splats.uniform1i(weather.night,Number(night));
    if(rain)splats.uniform3f(weather.lightningAnchor,...strike.anchor,route.surface(...strike.position));
    splats.uniform3f(weather.storm,rain,strike.pulse,strike.site);
    splats.uniform2f(weather.snow,snowCover,snowing);
    let roofs=0;
    if(precipitation)for(const box of route.rainShelters??[]){
      if(box[2]<cam.eye[0]-61||box[0]>cam.eye[0]+61||box[3]<cam.eye[1]-61||box[1]>cam.eye[1]+61)continue;
      rainRoofData.set(box,roofs*8);
      if(++roofs===12)break;
    }
    splats.uniform1i(weather.roofCount,roofs);
    if(roofs)splats.uniform4fv(weather['rainRoofs[0]'],rainRoofData);
    splats.uniform1i(u.poseOffset,poseOffset);
    const background={first:skyAt,count:sky.count,kind:0,length:1,firstTree:0};
    // Only the sky dome is at infinity. All airborne matter is interleaved by
    // view depth, with a single soft scene-depth test and one haze evaluation.
    const skyStart=drawSky&&lit.switches[0]>.5&&!assembly&&settings.sky!=='splats'?sky.background:0;
    const dome={first:skyAt+skyStart,count:domeCount-skyStart,kind:0,length:1,firstTree:0};
    const fields=clearWeather?[clearAir]:[normalAir,weatherAir];
    if(showerPower)fields.push(showersAir);
    const airborne=splatsOn?airBatches(cam,hf,vf,cloudFloor,seconds,settings.cloudHeight??1,settings.size,
      fields,cellSky,[firePool,lavaPool,debris]):[];
    meta.submitted+=airborne.reduce((n,b)=>n+b.count,0)-skyStart;
    if(splatsOn)for(const b of [background,dome,...airborne,...all,...waterBatches])switchesOf(b);
    let clear=night?[.045,.065,.09]:rain?[.205,.245,.28]:snowing?[.70,.73,.77]:route?[.88,.77,.67]:[.19,.21,.22];
    if(cellShown){const g=gloomAt(cam.eye[0],cam.eye[1],cellShift)*.8;clear=clear.map((v,i)=>v+([.16,.2,.19][i]*(night?.2:1)-v)*g)}
    // (Below the horizon, where nothing is drawn, the clear colour is the earth beyond the drawn
    // land: the composite hazes it by its distance, lighting.js.)
    if(assembly)clear=assembly.clear(clear);
    // frame.countKind restricts the count of visible splats to one splat kind (for the census on the bench page).
    const counting=!measure||!splatsOn?null:frame.countKind==null?[background,...all]:all.filter(b=>b.kind===frame.countKind);
    if(measure&&frame.countKind!=null){
      meta.kindSubmitted=counting?.reduce((n,b)=>n+b.count,0)??0;
      meta.kindBatches=counting?.length??0;meta.batches=splatsOn?all.length+1:0;
    }
    // Without float colour buffers there is no cloud layer: the clouds are painted with the sky, behind all.
    if(drawWater)waterBatches.push({drawSurface:()=>drawWater(cam,w,h,sun,lit,seconds,settings,night)});
    const skyBatches=skyStart?[{drawSurface:()=>drawSky(cam,hf,vf,lit)}]:[];
    const content={
      sky:[{pass:0,batches:skyBatches}],
      terrain:drawTerrain?[{pass:0,batches:[{drawSurface:()=>drawTerrain(cam,w,h,lit,settings,night,vehicle,meshTracks,seconds,lift,groundEye)}]}]:[],
      water:[{pass:0,batches:waterBatches}],
    };
    if(splatsOn){
      skyBatches.push(dome);
      if(!layered)skyBatches.push(...airborne);
      Object.assign(content,{
        background:[{pass:0,batches:soilBatches}],
        groundDepth:[{pass:4,batches:soilBatches},{pass:1,batches:survey}],
        pavement:[{pass:0,batches:[...survey,...pavement]}],
        // Opaque asphalt also owns depth. A neighbouring rock seen through the
        // cut must remain behind the actual road, including its banked edge.
        asphaltDepth:[{pass:5,batches:groundBatches[4]}],
        // A crest may hide the opposite road surface. Filter the grain, markings
        // and contact shadows against this road before blending them in colour.
        details:[{pass:0,batches:details}],
        clouds:layered?[{pass:7,batches:airborne}]:[],
      });
    }else{
      meta.submitted=0;
      farKinds.fill(0);
    }
    const submerged=route?Math.max(0,waterDepth(route,cam.eye[0],cam.eye[1],cam.eye[2])):0;
    renderer.render({camera:cam,rear:frame.rear,width:w,height:h,style:settings,clear,now:began,profile:!!frame.profile,
      post:{grade:frame.rear?0:realism.grade,occlusion:!frame.rear&&tier.occlusion?realism.occlusion:0,bloom:!frame.rear&&realism.bloom?.08:0,exposure:lit.levels[1],
        // The one atmosphere (lighting.js): over land, sea, volume and the cloud layer alike.
        grading:lit.grading,atmosphere:floating&&lit.atmosphere?{...lit.atmosphere,...cellHaze,hazeFloor:floorSampler,hazeFloorBox:cloudFloor.box,
          hazeShowerMap:showerSampler,hazeShowers:showerPlace,hazeCloudFloor:[eyeFloor],
          floodDepth:[submerged]}:null,
        // Sun shadows of the stages: with the light model the composite takes out the sun's
        // share in the colour of the hour, else it darkens by the fixed tint.
        stageShadow:mapOn?sunStrength:0,shadowTint:[.50,.55,.63],shadowFade:[.00175,12],
        shadowLight:lit.switches[0]>0&&!night?{sky:lit.skyLight,sun:lit.sunLight}:null},
      sunMap:mapOn?sunMap:null,godrays,
      content,volume:splatsOn?batches:noBatches,count:counting,census:frame.census??null});
    // A counter readback from the last enabled frame can arrive after switching off.
    const counted=splatsOn?pipeline.stats.counted:[0,0,0,0];
    if(counted){
      meta.visible=counted[0]+counted[1]+counted[2]+counted[3];
      [,meta.skyVisible,meta.carVisible,meta.trafficVisible]=counted;
    }
    meta.gpuMs=pipeline.stats.gpuMs;
    meta.cpuMs=performance.now()-began;
  }
  // Readies, without blocking the page, every program the first frame from cam needs: the
  // programs started so far are waited for in turns of the event loop (settlePrograms in
  // engine/gl.js); then the frame is rehearsed without a splat drawn, which starts the compile
  // of any program prepareDrive did not foresee, and those are waited for as well. The
  // rehearsal leaves the light maps unfinished, so they start anew, and the canvas black.
  // progress(share) runs from 0 to 1.
  // firstFrame (main.js, ?shaders=first): the frame is rehearsed first and only its programs
  // (about 34 of the 57 splat programs at the start in Puerto Sol) are waited for, moved to the
  // front of the paced line (preferPrograms); the others compile on while the game runs, and
  // one needed before its turn is compiled at once (checkProgram). The world shows earlier,
  // but on ANGLE over OpenGL the compiles that go on hold the frames up (README, Start).
  async function prepare(cam,vehicle,progress=null,{firstFrame=false}={}){
    if(firstFrame){
      const needed=renderer.rehearse(()=>draw(cam,vehicle,false));
      renderer.prefer(needed);
      sunMap?.reset();
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.clearColor(0,0,0,1);gl.colorMask(true,true,true,true);gl.clear(gl.COLOR_BUFFER_BIT);
      await renderer.settle(progress,needed);
      return;
    }
    await renderer.settle(share=>progress?.(.9*share));
    renderer.rehearse(()=>draw(cam,vehicle,false));
    sunMap?.reset();
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.clearColor(0,0,0,1);gl.colorMask(true,true,true,true);gl.clear(gl.COLOR_BUFFER_BIT);
    await renderer.settle(share=>progress?.(.9+.1*share));
  }
  return {draw,prepare,readProfile:pipeline.readProfile,modelCount:baseCount,meta,settings,floating,timer:pipeline.timer,passNames:pipeline.passNames,
    // The programs' first draws at the start: [program, seconds, began, ended] (engine/renderer.js prime).
    get primeFrames(){return renderer.primeFrames},
    // The rain showers' map: rain, wetness and deck by place and shader time (showers.js).
    showers:showerFeed.map};
}
