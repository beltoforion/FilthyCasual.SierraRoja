// Lighting and surface detail for boxes modeled directly in the scene.
import {houseFragment} from './buildings/house-shader.js';
export const primitiveModes=['gauss','off'];
export const primitiveShader={
  declarations:`
// A box (engine/splat-format.js boxType; cloud.js box): the normal of its face that shows
// the most, which the light hook lights it with, and its snow: bare colour, fresh snow,
// the cover of an upright and of a level face.
vec3 boxFacing=vec3(0,0,1),boxBare=vec3(0),boxFresh=vec3(0),boxSnow=vec3(0);
// Which of boxNormals' three faces boxFacing is (boxTones reuses its light).
int boxChief=2;
// The light on a face with normal n, as the light hook lights a splat.
vec3 faceLight(vec3 n,float wrap,bool dark){
  if(litSwitch.x<.5)return vec3(.62+.30*max(0.,dot(n,normalize(sunDirection)))*(1.-sunShadow)+.08*n.z);
  return dark?nightLight(n):lightOn(n,wrap);
}
// The normals of a box's three faces that look towards the eye.
mat3 boxNormals(vec3 ax,vec3 ay,vec3 az,vec3 toEye){
  vec3 n0=normalize(ax),n1=normalize(ay),n2=normalize(az);
  return mat3(dot(n0,toEye)<0.?-n0:n0,dot(n1,toEye)<0.?-n1:n1,dot(n2,toEye)<0.?-n2:n2);
}
float boxSnowOn(float up){return mix(boxSnow.x,boxSnow.y,smoothstep(.12,.65,max(0.,up)));}
// Colour factors of a box's faces: face "chief" (boxFacing, one of the three in n) was lit by the
// light hook with all it knows; the other two take the sun, sky and ground light of their own
// normals relative to it, and their own share of snow. The chief's own light is one of the three,
// so the light model runs three times, not four (it runs in each of the quad's four corners).
mat3 boxTones(mat3 n,int chief,bool dark){
  vec3 light[3];
  for(int i=0;i<3;i++)light[i]=faceLight(n[i],0.,dark);
  vec3 base=max(light[chief],vec3(.0001)),curve=vec3(dark||litSwitch.x<.5?1.:1./2.2);
  mat3 tone;
  for(int i=0;i<3;i++){
    tone[i]=clamp(pow(light[i]/base,curve),.3,3.);
    if(boxSnow.z>.5)tone[i]*=mix(boxBare,boxFresh,boxSnowOn(n[i].z))/max(mix(boxBare,boxFresh,boxSnowOn(n[chief].z)),vec3(.02));
  }
  return tone;
}
`,
  shape:`  if(box){
    // The face that shows the most: by its angle to the eye and its size.
    mat3 n=boxNormals(ax,ay,az,-delta);
    vec3 lens=vec3(length(ax),length(ay),length(az));
    vec3 seen=vec3(dot(n[0],-delta),dot(n[1],-delta),dot(n[2],-delta))*lens.yzx*lens.zxy;
    boxChief=seen.x>=seen.y&&seen.x>=seen.z?0:seen.y>=seen.z?1:2;
    boxFacing=n[boxChief];
    if(surfaceType==M_riftWall||surfaceType==M_solidRock)shapeExtent.w=3.;
  }
`,
  light:`
  if(box&&!sky&&!glows){
    // Its faces by their own normals; the sun's shadow falls on them per pixel, by the sun
    // each face receives (shapeTint). The grain of the faces is part of the surface detail.
    mat3 n=boxNormals(ax,ay,az,-delta);
    faceTone=boxTones(n,boxChief,night);
    shapeFrame.w=1.;
    shapeFrame.xyz=litSwitch.x>.5&&!night?vec3(sunReach(n[0],0.),sunReach(n[1],0.),sunReach(n[2],0.))*(1.-mist):vec3(stageShade);
    // The boxes of the instanced facades (the town houses' bays, facades.js; the towers and
    // halls, town-templates.js) keep the light of the Gaussian facades they replace: those were
    // darker, in the shade most of all (measured against them by day).
    if(batchKind==5&&litSwitch.x>.5&&!night)
      for(int i=0;i<3;i++)faceTone[i]*=.86;
    // 1: grain, 2: interior, 3: jointed basalt, 10 and up: house surfaces.
    if(surfaceType!=M_riftWall&&surfaceType!=M_solidRock)shapeExtent.w=surfaceType==M_houseRoom?2.:realism.x>.5&&!liquid?(surfaceType==M_plain&&fract(surface.a)>.03?10.+floor(fract(surface.a)*16.+.5):1.):0.;
  }`,
  fragmentDeclarations:`
// A box's faces are not one flat colour: stains a few hand-widths across and a finer grain,
// fixed to the box, each fading out before it gets smaller than a few pixels (size of one).
float boxHash(vec3 v){return fract(sin(dot(v,vec3(12.9898,78.233,37.719)))*43758.5453);}
float boxNoise(vec3 v){
  vec3 i=floor(v),f=v-i;f=f*f*(3.-2.*f);
  return mix(mix(mix(boxHash(i),boxHash(i+vec3(1,0,0)),f.x),mix(boxHash(i+vec3(0,1,0)),boxHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(boxHash(i+vec3(0,0,1)),boxHash(i+vec3(1,0,1)),f.x),mix(boxHash(i+vec3(0,1,1)),boxHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float boxGrain(vec3 at,float pixel){
  float broad=smoothstep(1.5,4.,.5/pixel),fine=smoothstep(1.5,4.,.09/pixel),g=1.;
  if(broad>0.)g+=.15*broad*(boxNoise(at*2.)-.5);
  if(fine>0.)g+=.09*fine*(boxNoise(at*11.)-.5);
  return g;
}
// Cross joints and fluting follow each column, including on its cap.
float basaltGrain(vec3 hit,vec3 extent,float pixel){
  vec3 p=hit+extent*9.3;
  float coarse=boxNoise(p*vec3(3.,3.,.46));
  float chips=boxNoise(p*8.);
  float joint=abs(fract(p.z*.73+.22*coarse+.07*chips)-.5);
  float detail=1.-smoothstep(.06,.36,pixel);
  float crack=1.-smoothstep(.008,.05,joint);
  return .73+1.1*coarse+detail*(.84*(chips-.5)-.68*crack);
}
${houseFragment}
uniform vec3 shadowing,shadowTint,litSun,litSky;
uniform vec4 litSwitch;
uniform bool night;
// own: the direct sun the face receives. A box is a caster itself: the flatter the sun lies
// on a face, the more room the face needs along the light to stay clear of its own shadow.
vec3 shapeSunShadow(float depth,float own){
  if(shadowing.y<.5||shadowing.x<=0.||depth>=549.)return vec3(1);
  vec3 ray=forwardDir+(rightDir*(gl_FragCoord.x-viewport.x*.5)+upDir*(gl_FragCoord.y-viewport.y*.5))/focal;
  float thrown=shadowing.x*(1.-sunMapVisibility(eye+depth*ray,.05+.5*(1.-clamp(own,0.,1.)),1.3));
  if(litSwitch.x>.5&&!night){
    vec3 full=litSky+litSun*own;
    return pow(max(full-litSun*own*thrown,vec3(0))/max(full,vec3(.0001)),vec3(1./2.2));
  }
  return mix(vec3(1),shadowTint,max(clamp(own,0.,1.),thrown));
}`,
  compactShapeTint:`      if(shapeExtent.w==3.)tint*=basaltGrain(shapeHit,shapeExtent.xyz,depth/focal);`,
  shapeTint:`      if(shapeFrame.w>.5)tint*=shapeSunShadow(depth,faceValue);
      // The plaster of the facades' bays runs on from box to box: its stains are fixed to the world.
      if(shapeExtent.w>.5)tint*=boxGrain(batchKind==5&&abs(shapeExtent.w-11.)<.1?eye+depth*(forwardDir+(rightDir*(gl_FragCoord.x-viewport.x*.5)+upDir*(gl_FragCoord.y-viewport.y*.5))/focal):shapeHit+7.3*shapeExtent.xyz,depth/focal);
      if(shapeExtent.w>9.5){
        vec3 sight=forwardDir+(rightDir*(gl_FragCoord.x-viewport.x*.5)+upDir*(gl_FragCoord.y-viewport.y*.5))/focal;
        tint*=houseSurface(int(shapeExtent.w-9.5),shapeHit,shapeExtent.xyz,eye+depth*sight,depth/focal);
      }else if(shapeExtent.w==3.)tint*=basaltGrain(shapeHit,shapeExtent.xyz,depth/focal);
      else if(shapeExtent.w>1.5)tint*=roomVignette(shapeHit,shapeExtent.xyz);`,
};
