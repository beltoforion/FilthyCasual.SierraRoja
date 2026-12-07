// An experiment: the same world drawn with another primitive (settings.primitive).
//
// A splat's record is already the description of an oriented box: centre, three half
// axes, rotation, colour, opacity, material. The engine can draw a splat as a hard,
// opaque box or ellipsoid instead of a Gaussian (splat-shader.js, "Hard shapes"); here
// the game says which splats, how large, and how their faces are lit.
//
// Modes:
//   gauss   every splat a Gaussian (the default; nothing here takes part)
//   box     the solid world as boxes of k half axes
//   hard    the solid world as opaque ellipsoids of k half axes: hard like the boxes,
//           round like the Gaussians
//   hybrid  built things as boxes (vehicles, facades, the castle, rock, asphalt and
//           paint, and what stands on the land without a material of its own: kerbs,
//           walls, posts, signs, crates, bridges); terrain, plants and everything airy
//           stay Gaussians
//   allbox  really everything as boxes, the sky, clouds, water, dust and light included
// Airy things stay Gaussians in box, hard and hybrid: sky and clouds, mist, dust and
// smoke, rain and snow, spray, surf and foam, water, waterfalls, glows and beams of
// lamps, the car's shadow blobs and the supercell.
//
// How a shape is made from a splat:
// - Half extents are k times the half axes (settings.boxSize; a Gaussian is visible to
//   about 1.5 to 2 of them).
// - Opacity: a splat of at least 0.6 is opaque; below that the shape is translucent by
//   opacity / 0.6 and blended in front of the opaque ones (fades of detail levels,
//   stains and markings).
// - A flat splat (shortest axis under a quarter of the longest) is a surface element:
//   its Gaussian shows that surface in its centre plane. Its shape therefore lies behind
//   that plane, seen from the eye, with the face towards the eye in it; road, kerb,
//   marking and wall then stack as they were made. Round splats stay centred.
// - Faces: the face that best matches the normal the game lights the splat with keeps
//   exactly the splat's colour; the other two are lit relative to it by the same light
//   model (sun with its shadow, sky and ground light; the moon at night).
// - What the stages paint over each other (terrain, roads, markings, grains) joins the
//   volume, so that the nearest shape wins everywhere; markings and grains lie 12 mm
//   above their plane. These shapes take the sun shadows of the light maps per pixel,
//   as the stages do in the composite; all others per splat, as Gaussians of the volume do.
export const primitiveModes=['gauss','box','hard','hybrid','allbox'];
// Size factor k each mode starts with (see boxes/vergleich.md for how they were chosen).
export const primitiveSizes={gauss:1.5,box:1.5,hard:1.5,hybrid:1.5,allbox:1.5};
// The uniform of a frame: x 0 Gaussians, 1 boxes, 2 ellipsoids; y k; z what becomes a
// shape (0 the solid world, 1 built things, 2 everything); w k of foliage relative to k.
export function primitiveUniform(settings){
  const mode=settings.primitive??'gauss',k=settings.boxSize??primitiveSizes[mode]??1.5;
  if(mode==='box')return [1,k,0,1];
  if(mode==='hard')return [2,k,0,1];
  if(mode==='hybrid')return [1,k,1,1];
  if(mode==='allbox')return [1,k,2,1];
  return [0,k,0,1];
}
export const primitiveShader={
  declarations:`
uniform vec4 primitive;
// How the batch is drawn while shapes are on: 0 a batch of the volume; 1 a stage (its
// shapes are left out, they are drawn in the volume) and -1 the stage of the details
// (markings, stains, grains, shadow blobs); 2 a stage batch drawn in the volume (only its
// shapes) and 3 the details drawn in the volume.
uniform int primitivePhase;
// What stays a Gaussian while the solid world becomes shapes.
bool airySplat(int m,int kind,bool sky){
  return sky||kind==-3||kind==6||kind==10||kind==11||m==M_seaWater||m==M_surfFoam||m==M_seaFoam||m==M_cliffSurf
    ||m==M_pondWater||m==M_pondRipple||m==M_moatWater||(m>=M_waterfallRivulet&&m<=M_waterfallSheet)||m==M_mistBank
    ||m==M_wheelDust||m==M_rainDrop||m==M_headlampBeam||m==M_brakeGlow||m==M_streetlampGlow||m==M_beaconBeam
    ||m==M_beaconHalo||m==M_aviationLight;
}
// Built things, for the hybrid: vehicles, facades, rock, the castle, asphalt and paint, and
// what stands on the land without a material of its own, with the markings and stains painted on it.
bool builtSplat(int m,int kind){
  return kind==1||kind==2||kind==5||kind==9||m==M_asphalt||m==M_mountainRoadPaint||m==M_masonryBed||m==M_masonryStone
    ||m==M_drawbridge||m==M_drawbridgeChain||m==M_solidRock||m==M_mesaFar||m==M_sandstoneDetail||m==M_graniteDetail
    ||m==M_streetlampBulb||(m>=M_windowGlassFar&&m<=M_officeGlass&&m!=M_streetlampGlow)||m==M_beaconLamp||(kind==0&&m==M_plain)
    ||(kind==7&&pavedGrain)||(kind==0&&(primitivePhase==3||primitivePhase==-1));
}
bool leafySplat(int m,int kind){
  return kind==4||kind==8||m==M_grass||m==M_leafSpray||m==M_coniferMass||m==M_foliageMass||m==M_nearFoliage
    ||(m>=M_pineCrown&&m<=M_oliveCrown)||(m>=M_cornCrown&&m<=M_cornDetail);
}
// The light on a face with normal n, as the light hook lights a splat.
vec3 faceLight(vec3 n,float wrap,bool dark){
  if(litSwitch.x<.5)return vec3(.62+.30*max(0.,dot(n,normalize(sunDirection)))*(1.-sunShadow)+.08*n.z);
  return dark?nightLight(n):lightOn(n,wrap);
}
// Colour factors of the three faces of a shape that look towards the eye. reference is
// the normal the splat itself was lit with: the face nearest to it keeps the splat's colour.
mat3 shapeFaces(vec3 ax,vec3 ay,vec3 az,vec3 toEye,vec3 reference,float wrap,bool dark){
  vec3 n0=cross(ay,az),n1=cross(az,ax),n2=cross(ax,ay);
  n0=n0/max(.0000000001,length(n0))*(dot(n0,toEye)<0.?-1.:1.);
  n1=n1/max(.0000000001,length(n1))*(dot(n1,toEye)<0.?-1.:1.);
  n2=n2/max(.0000000001,length(n2))*(dot(n2,toEye)<0.?-1.:1.);
  vec3 match=vec3(dot(n0,reference),dot(n1,reference),dot(n2,reference));
  vec3 chief=match.x>=match.y&&match.x>=match.z?n0:match.y>=match.z?n1:n2;
  vec3 base=max(faceLight(chief,wrap,dark),vec3(.0001));
  // The light model works in linear light and shows it through a display curve; the moon's is plain.
  vec3 curve=vec3(dark||litSwitch.x<.5?1.:1./2.2);
  return mat3(clamp(pow(faceLight(n0,wrap,dark)/base,curve),.45,1.8),clamp(pow(faceLight(n1,wrap,dark)/base,curve),.45,1.8),
    clamp(pow(faceLight(n2,wrap,dark)/base,curve),.45,1.8));
}`,
  // Visibility hook: a shape reaches farther from its centre than the Gaussian's footprint.
  bound:`  if(primitive.x>0.&&!sky)bound*=max(1.,primitive.y);
`,
  // Shape hook: which splats become shapes.
  shape:`  if(primitive.x>0.){
    bool airy=airySplat(surfaceType,batchKind,sky)||mirrorIndex>=0;
    bool shaped=primitive.z>1.5||(!airy&&(primitive.z<.5||builtSplat(surfaceType,batchKind)));
    // The solid world's shapes are drawn in the volume, whatever stage they come from, and
    // with them the car's shadow blobs, which darken what lies under them without owning depth.
    bool solid=shaped&&!airy;
    if((abs(primitivePhase)==1&&(solid||batchKind==6))||(primitivePhase>=2&&!solid&&batchKind!=6)||(batchKind==6&&pass==1)){
      gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;return;
    }
    if(shaped){
      shape=int(primitive.x);
      // A shape that stands in for a stage takes the light maps' shadows per pixel, as the stages do.
      shapeLayer=primitivePhase>=2?1.:0.;
      shapeSize=primitive.y*(leafySplat(surfaceType,batchKind)?primitive.w:1.);
      p.w=min(1.,p.w/.6);
      vec3 lens=vec3(length(ax),length(ay),length(az));
      vec3 thin=lens.x<lens.y?(lens.x<lens.z?ax:az):(lens.y<lens.z?ay:az);
      float least=min(lens.x,min(lens.y,lens.z)),most=max(lens.x,max(lens.y,lens.z));
      vec3 towards=thin/max(.0000000001,least)*(dot(thin,delta)>0.?-1.:1.);
      shapeShift=-towards*shapeSize*least*(1.-smoothstep(.25,.5,least/max(.0000000001,most)));
      if(primitivePhase==3)shapeShift+=towards*.012;
    }
  }
`,
  // End of the light hook: the faces' colours; detail of the stages that stays a Gaussian
  // keeps the say in the colour it had when it was painted over the ground.
  light:`
  if(shape>0&&!sky&&!glows)faceTone=shapeFaces(ax,ay,az,-delta,normal,soft&&!vehicle?.45:0.,night);
  if(primitive.x>0.&&batchKind==6)blendWeight*=7.;`,
  // Fragment shader: the sun shadows on shapes that stand in for the stages, per pixel
  // from the light maps, exactly as the composite shades the stages (pipeline.js stageShadow).
  fragmentDeclarations:`
uniform vec3 shadowing,shadowTint,litSun,litSky;
uniform vec4 litSwitch;
uniform bool night;
vec3 shapeSunShadow(float depth,float own){
  if(shadowing.y<.5||shadowing.x<=0.||depth>=549.)return vec3(1);
  vec3 ray=forwardDir+(rightDir*(gl_FragCoord.x-viewport.x*.5)+upDir*(gl_FragCoord.y-viewport.y*.5))/focal;
  float thrown=shadowing.x*(1.-sunMapVisibility(eye+depth*ray,.03,1.3));
  if(litSwitch.x>.5&&!night){
    vec3 full=litSky+litSun*own;
    return pow(max(full-litSun*own*thrown,vec3(0))/max(full,vec3(.0001)),vec3(1./2.2));
  }
  return mix(vec3(1),shadowTint,max(clamp(own,0.,1.),thrown));
}`,
  shapeTint:`      if(shapeFrame.w>.5)tint*=shapeSunShadow(depth,stageShade);`,
};
