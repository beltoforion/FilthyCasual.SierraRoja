import {makeShaderFamily} from './engine/shader-family.js';
import {nearbyTrafficLights,vehicleLightShader} from './vehicle-lighting.js';
import {grid as surveyGrid} from './assets/yosemite-elevation.js';
import {coverLevels,makeCoverTile} from './ground-cover.js';
import {writeWheelPoses} from './wheels.js';
import {lightning,rainInstances,rainShader} from './weather.js';
import {cityLighting,beaconPeriod,beaconLength} from './night-lights.js';
import {westPortal,eastPortal} from './yosemite-road.js';
import {lampMount,rallyLights,drivingLight} from './headlights.js';
import {makeGround,elevation,sunlight,groundLattice} from './world.js';

const sunVector='sunDirection';
const shadowLimit=14;
const rockSamples=32;
const coverStarts=coverLevels.map((_,level)=>groundLattice.side**2+
  coverLevels.slice(0,level).reduce((sum,l)=>sum+64*l.side*l.side,0));
const groundGridShader=`
const int groundSide=${groundLattice.side};
const float groundStep=${groundLattice.step.toFixed(1)},groundSnap=${groundLattice.snap.toFixed(1)};
vec2 groundOffset(vec2 eyeXY){return (groundSnap/groundStep)*floor(eyeXY/groundSnap+.5);}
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
  // floorMod is defined on both sides of world zero. GLSL's signed % with
  // a negative operand is undefined and aliases other physical terrain tiles.
  ivec2 slot=tile-side*ivec2(floor(vec2(tile)/float(side)));
  return 64*(slot.x+slot.y*side)+localCell.x+8*localCell.y;
}
vec4 coverCell(ivec2 cell,int level){
  return texelFetch(cloud,groundTexel(coverStarts[level]+coverIndex(cell,level)),0);
}
bool coverRoadDistance(vec2 xy,int level,out float roadDistance){
  float stepSize=coverSteps[level];ivec2 base=ivec2(floor(xy/stepSize-.5));roadDistance=-1.;
  // The maximum of the lower distance bounds from the four neighbouring
  // centres remains conservative at intersections and tight bends.
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){
    ivec2 cell=base+ivec2(i,j);ivec3 uv=groundTexel(coverStarts[level]+coverIndex(cell,level));
    vec4 p=texelFetch(cloud,uv,0);
    if(any(greaterThan(abs(p.xy-(vec2(cell)+.5)*stepSize),vec2(.01))))continue;
    float centreDist=texelFetch(cloud,uv+ivec3(2,0,0),0).z;
    roadDistance=max(roadDistance,max(0.,centreDist-distance(p.xy,xy)));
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
float coastDistance(vec2 xy){return 682.+26.*sin(xy.y/129.)+10.*sin(xy.y/52.)-xy.x;}

`;

const carShadow=`
vec3 carShadowAt(vec2 xy){
  vec2 fromCar=xy-carPos.xy;
  if(dot(fromCar,fromCar)>23.)return vec3(1);
  vec2 shift=-${sunVector}.xy/${sunVector}.z;
  vec2 body=(transpose(bodyFrame)*vec3(fromCar-shift,0)).xy;
  vec2 outside=max(abs(body)-vec2(.75,1.72),0.);
  float bodyShadow=exp(-dot(outside,outside)*23.);
  vec2 localCar=(transpose(bodyFrame)*vec3(fromCar,0)).xy;
  vec2 tire=(abs(localCar)-vec2(.91,1.30))/vec2(.31,.44);
  float contact=exp(-dot(tire,tire));
  return 1.-vec3(.64,.62,.56)*max(.97*bodyShadow,contact);
}`;

const vertex = `#version 300 es
precision highp float;
precision highp int;
//@constants
uniform highp sampler2DArray cloud;
uniform int cloudRows, firstSplat, modelLength, firstTree, treeCoarse, poseOffset;
uniform vec2 splatStyle;
uniform vec4 coverFade;
flat out vec4 counter;
uniform mat4 trafficPose[40];
uniform mat4 wheelPose[4];
uniform float seconds;
mat3 orientation;
mat3 rockFrame;
uniform vec3 eye, rightDir, upDir, forwardDir, carPos;
uniform vec3 sunDirection;
uniform vec3 storm;
uniform int roofCount;
uniform vec4 rainRoofs[24];
uniform int rockCount, surveyOffset;
uniform vec4 rockBounds[${shadowLimit}], rockScale[${shadowLimit}];
uniform vec2 viewport;
uniform mat3 bodyFrame;
uniform vec2 lamps;
uniform float focal;

out vec2 local;
out vec4 pigment;
flat out vec3 rayOrigin;
out vec3 rayDirection;
flat out int exact;
flat out float viewDepth;
flat out vec3 groundCenter;
flat out float opticalPath;

${carShadow}
// The metric height field is shared with the suspension and terrain Gaussians.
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
    ivec2 ij=ivec2(floor(cell+ray.xy*travel/surveyStep+.5));
    if(any(lessThan(ij,ivec2(0)))||any(greaterThanEqual(ij,surveyShape)))break;
    float h=surveyHeightAt(ij);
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
vec3 rotateQ(vec3 v, vec4 q) {
  return v + 2. * cross(q.yzw, cross(q.yzw, v) + q.x*v);
}
vec3 worldDir(vec3 p, bool moving) {
  return moving ? orientation*p : p;
}
uint scramble(uint n){
  n^=n>>16u;n*=0x7feb352du;n^=n>>15u;n*=0x846ca68bu;return n^(n>>16u);
}
float noise(uint seed,uint salt){return float(scramble(seed+salt)>>8u)/16777216.;}
void growRock(int id,uint patchId,inout vec4 p,inout vec4 axes,inout vec4 rotation,inout vec4 surface){
  vec3 u=axes.xyz,v=rotation.xyz;
  int side=modelLength<=8?2:4,count=side*side;
  bool debris=axes.w>.5,flake=id>=count;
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
  bool granite=surface.a==48.;
  if(granite){
    seam=abs(fract(.44*at.x+.31*at.y-.18*at.z+.17*sin(.74*at.y+.29*at.z))-.5)*2.;
    joint=abs(fract(.16*at.x-.27*at.y+.55*at.z+.12*cos(.62*at.x))-.5)*2.;
  }
  float recess=1.-smoothstep(.030,.18,min(seam,1.30*joint));
  float chip=noise(seed,3u);
  p.xyz=at+normal*((granite?.083:.036)*(chip-.5)-(granite?.16:.085)*recess+(flake?.038+.055*chip:0.));
  float a=length(u)/float(side),b=length(v)/float(side);
  axes=vec4(max(.012,.93*(a+abs(dot(tangent,v))/float(side))),max(.012,.90*abs(dot(bitangent,v))/float(side)),
    max(.016,min(.11,.18*min(a,b))),0.);
  rotation=vec4(1,0,0,0);
  float d=distance(p.xyz,eye),fade=1.-smoothstep(186.,223.,d);
  if(flake){axes.xyz*=vec3(.66,.38,.72);fade*=1.-smoothstep(48.,68.,d);}
  p.w=.97*fade;
  float light=(.93+.13*chip)*(1.-(debris?.19:.25)*recess)+.058*smoothstep(.72,.93,seam);
  if(flake)light*=.70+.55*chip+.12*abs(dot(normal,sunDirection));
  if(granite){
    float ridge=.50+.50*sin(.43*at.x-.31*at.y+.74*at.z+.58*cos(.58*at.y));
    light=(.77+.15*max(0.,dot(normal,sunDirection))+.11*ridge-.38*recess)*(.92+.11*chip);
    if(flake){light*=.87+.09*chip;p.w*=.68;}
  }
  surface.rgb*=light;
}
vec4 tilt(vec2 gradient,float angle){
  float len=length(vec3(gradient,1.)),w=sqrt((1.+1./len)*.5);
  vec2 q=vec2(gradient.y,-gradient.x)/(len*2.*w);
  float c=cos(angle*.5),s=sin(angle*.5);
  return vec4(w*c,q.x*c+q.y*s,q.y*c-q.x*s,w*s);
}
${groundGridShader}
${rainShader}
${vehicleLightShader}
${cityLighting}
void growCover(int id,inout vec4 p,inout vec4 axes,inout vec4 rotation,inout vec4 surface){
  vec4 terrain=p,slope=axes,road=rotation,region=surface;
  ivec2 cell=ivec2(floor(terrain.xy/terrain.w));
  int blades=region.z<.5?6:8,blade=id%blades;
  uint seed=scramble(uint(cell.x)*73856093u ^ uint(cell.y)*19349663u ^ uint(id/blades)*83492791u);
  uint leaf=scramble(seed+uint(blade));
  vec2 offset=(vec2(noise(seed,1u),noise(seed,2u))-.5)*terrain.w*.84;
  float stepSize=terrain.w,soilMix=sin(terrain.x*.17+terrain.y*.11)+.63*cos(terrain.y*.28-terrain.x*.06);
  float roadDistance=road.z>80.?road.z:abs(road.w+dot(offset,road.xy));
  float shore=slope.z-offset.x;
  bool dune=shore<50.;
  float density=clamp((region.y>.5?.20:dune?.48:.89)+soilMix*.16,0.,1.)*(1.-region.x)*(1.-.88*region.w);
  bool inlandDune=region.y>=4.;
  bool basin=region.y>=2.&&!inlandDune;
  if(inlandDune)density=.004+.54*(region.y-4.);
  if(basin)density*=smoothstep(.10,.70,region.y-2.);
  bool grass=shore>8.&&roadDistance>5.85&&noise(seed,3u)<density;
  vec3 straw=vec3(.72,.60,.39),meadow=vec3(.40,.44,.27),pine=vec3(.32,.39,.25);
  float dryness=clamp(.46-.21*soilMix+.58*(noise(seed,6u)-.5)+.52*region.x,0.,1.);
  vec3 tint=slope.w>.4?pine:mix(meadow,straw,dune||region.y>.5?.83:dryness);
  float h=(.14+.30*noise(seed,4u))*(dune?1.32:1.),a=float(blade)*2.40+noise(leaf,5u)-.5;
  if(basin){h*=.76+.60*noise(seed,19u);tint=mix(straw,vec3(.52,.49,.34),noise(seed,20u)*.67);}
  vec2 dir=vec2(cos(a),sin(a));
  p=vec4(terrain.xy+offset,terrain.z+dot(slope.xy,offset),1.);
  rotation=vec4(1,0,0,0);
  if(region.z>.5){
    vec2 shift=dir*(.06+.26*noise(leaf,7u))*stepSize;
    p.xyz+=vec3(shift,dot(slope.xy,shift)+h*.28);
    float wide=region.z<1.5?.28:.65;
    axes=vec4(wide*(.75+.60*noise(leaf,12u)),wide*.64,h*.41,4.);
    p.w=grass&&abs(road.w+dot(offset+shift,road.xy))>6.2&&shore-shift.x>8.?.91:0.;
    if(road.z>80.&&grass)p.w=.91;
    rotation=tilt(vec2(0),a);surface=vec4(tint*(.77+.35*noise(leaf,3u)),8.);
  }else if(grass){
    float height=h*(.52+.75*noise(leaf,8u)),r=.02+.17*noise(leaf,11u);
    vec2 bend=dir*height*.52+vec2(.10*(noise(seed,7u)-.5),0.);
    p.xyz+=vec3(dir*r,dot(slope.xy,dir*r));
    surface=vec4(tint*(.78+.41*noise(leaf,10u)),8.);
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
    vec2 jitter=dir*(noise(leaf,7u)-.5)*.51;
    p.xyz+=vec3(jitter,dot(slope.xy,jitter)+.031);
    float r=.014+.05*noise(leaf,8u);
    axes=vec4(r*1.6,r,r*(roadDistance<5.7?.18:.55),4.);
    surface=vec4((roadDistance<5.7?vec3(.49,.48,.45):vec3(.61,.55,.47))*(.72+.50*noise(leaf,9u)),0.);
    p.w=blade<2?(roadDistance<5.7?.38:.70):0.;
    if(shore<0.){p.z=.055;axes.xyz=vec3(.027,.27,.012);surface.rgb=vec3(.68,.83,.79);p.w=.17;}
  }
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
  if(p.w>.001&&surface.a==8.&&roadDistance<7.+stepSize){
    float clearance;
    if(coverRoadDistance(p.xy,0,clearance)||coverRoadDistance(p.xy,1,clearance))
      p.w*=smoothstep(4.65,5.75,clearance);
  }
}
// Each grain is an independently positioned, coloured ellipsoid. Only the
// terrain cell and its road tangent are streamed; the lattice is world-locked.
void growGravel(int id,inout vec4 p,inout vec4 axes,inout vec4 rotation,inout vec4 surface){
  int side=int(sqrt(float(modelLength))+.5);
  float stepSize=p.w/float(side);
  ivec2 ij=ivec2(id%side,id/side);
  ivec2 cell=ivec2(floor(p.xy/p.w))*side+ij;
  uint salt=scramble(uint(cell.x)*73856093u ^ uint(cell.y)*19349663u);
  vec2 offset=(vec2(ij)+vec2(noise(salt,1u),noise(salt,2u)))*stepSize-.5*p.w;
  vec2 xy=p.xy+offset;
  float road=rotation.z>80.?rotation.z:abs(rotation.w+dot(offset,rotation.xy));
  // Prefer a conservative footprint at tight road bends and the tunnel portals.
  // This keeps coloured shoulder grains outside the visible paved surface.
  float cleared;
  if(xy.x< -1210.&&xy.y< -725.&&road<10.&&coverRoadDistance(xy,0,cleared))road=min(road,cleared);
  float bank=road<4.42?1.:0.,span=length(xy-eye.xy);
  float fade=side>=24?1.-smoothstep(8.,13.,span):smoothstep(6.,12.,span)*(1.-smoothstep(29.,41.,span));
  float size=(.21+.40*noise(salt,4u))*stepSize;
  float mottling=.83+.28*noise(salt,3u)+.03*sin(xy.x*1.7+xy.y*.6);
  vec3 sand=mix(vec3(.48,.43,.365),vec3(.62,.54,.43),noise(salt,7u));
  sand=mix(sand,vec3(.46,.48,.41),.55*axes.w);
  vec3 col=mix(sand,vec3(.34,.332,.32),bank)*mottling;
  float trackY=116.2+.13*(xy.x-353.)+.0045*(xy.x-353.)*(xy.x-353.);
  float groove=(abs(xy.y-trackY)-.79)/.23;
  col*=1.-.19*exp(-.5*groove*groove)*(1.-smoothstep(18.,31.,abs(xy.x-355.)));
  bool inlandDune=surface.y>=4.&&bank<.5;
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
  if(axes.z-offset.x<2.)fade=0.;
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
  surface=vec4(col,inlandDune?104.:0.);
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
  ivec2 eyeCell=ivec2(floor(eye.xy/groundStep+.5)-groundOffset(eye.xy));
  cell=(cell+eyeCell+width+width/2)%width;
  return cell.y*width+cell.x;
}
void main() {
  int instance=gl_InstanceID;
  int modelIndex=batchKind==4||batchKind==7||batchKind==9?instance/modelLength:batchKind>=2?instance%modelLength:instance;
  ivec2 coverXY=ivec2(0);
  if(batchKind==-3)modelIndex=0;
  if(batchKind==-1)modelIndex=groundIndex(instance);
  if(batchKind==-2){
    int level=firstTree;
    coverXY=ivec2(floor(eye.xy/coverSteps[level]))+ringCell(instance,coverSides[level]*8);
    modelIndex=coverIndex(coverXY,level);
  }
  int k=(firstSplat+modelIndex)*4;
  ivec3 uv=ivec3(k%2048,(k/2048)%cloudRows,k/2048/cloudRows);
  vec4 p=texelFetch(cloud,uv,0), s=texelFetch(cloud,uv+ivec3(1,0,0),0);
  groundCenter=vec3(p.xy,s.x);
  vec4 q=texelFetch(cloud,uv+ivec3(2,0,0),0);
  vec4 surface=texelFetch(cloud,uv+ivec3(3,0,0),0);
  if(batchKind==-3){
    // A distant sheet of world-locked marine Gaussians reaches the visible
    // horizon. The ordinary terrain levels provide the near, shallow water.
    float spacing=78.;
    ivec2 cell=ivec2(floor(eye.xy/spacing))+ringCell(instance,80);
    vec2 xy=(vec2(cell)+.5)*spacing;float d=distance(eye.xy,xy);
    float openSea=smoothstep(-32.,88.,-coastDistance(xy));
    p=vec4(xy,0.,.997*openSea*smoothstep(310.,454.,d));
    s=vec4(spacing*.99,spacing*.99,.16,0.);
    q=vec4(1,0,0,0);surface=vec4(.085,.35,.43,58.);
  }
  if(batchKind==-2){
    // Reuse the same 3D terrain samples that anchor the vegetation. Their
    // world-aligned spacing stays fixed as the tile cache follows the camera.
    float spacing=coverSteps[firstTree],d=distance(p.xy,eye.xy),shore=s.z;
    if(any(greaterThan(abs(p.xy-(vec2(coverXY)+.5)*spacing),vec2(.01)))){
      gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;return;
    }
    vec2 grid=p.xy/groundStep-groundOffset(eye.xy)+float(groundSide/2);
    ivec2 ij=clamp(ivec2(floor(grid+.5)),ivec2(0),ivec2(groundSide-1));
    ivec3 source=groundTexel(ij.x+groundSide*ij.y);
    surface=texelFetch(cloud,source+ivec3(3,0,0),0);
    float opacity=texelFetch(cloud,source,0).w;
    bool near=spacing<4.;
    p.w=opacity*(near?nearGroundFade(d):(1.-nearGroundFade(d))*middleGroundFade(d));
    vec2 grade=shore>0.?s.xy:vec2(0);
    float sigma=spacing*.90;
    q=tilt(grade,atan(grade.y,grade.x+.0000001));
    s=vec4(sigma*sqrt(1.+dot(grade,grade)),sigma,near?.074:.105,3.);
    groundCenter.z=sigma;
    if(shore<=0.)surface.a=58.;else if(surface.a==58.)surface=vec4(.82,.74,.60,17.);
    p.z=shore>0.?p.z-(near?.047:.11):0.;
  }else if(batchKind==-1){
    p.w*=1.-middleGroundFade(distance(p.xy,eye.xy));
  }
  if(batchKind==4)growCover(instance%modelLength,p,s,q,surface);
  if(batchKind==7)growGravel(instance%modelLength,p,s,q,surface);
  if(batchKind==9)growRock(instance%modelLength,uint(firstSplat+modelIndex),p,s,q,surface);
  if(batchKind==10)growRain(instance,p,s,q,surface);
  if(surface.a==43.)p.w*=smoothstep(164.,195.,distance(eye,p.xyz));
  vec3 color=surface.rgb;
  if(surface.a==58.){
    float depth=max(0.,-coastDistance(p.xy));
    vec3 shallows=mix(vec3(.38,.66,.63),vec3(.105,.47,.51),smoothstep(0.,25.,depth));
    color=mix(shallows,vec3(.074,.332,.419),smoothstep(20.,125.,depth));
  }
  if(surface.a==1.) color=mix(color*.67,vec3(1.,.165,.055),lamps.y);
  if(surface.a==2.) color=mix(color,vec3(.68,.75,.84)+color*.27,lamps.x);
  if(surface.a==3.) p.w*=lamps.x*.22;
  if(surface.a==4.) p.w*=lamps.y;
  if(batchKind==1&&(surface.a==2.||surface.a==3.)){
    vec3 lampView=normalize(transpose(bodyFrame)*(eye-carPos)-p.xyz);
    p.w*=smoothstep(-.02,.16,lampView.y);
  }
  vec3 origin=carPos;orientation=bodyFrame;
  if(batchKind==1&&s.w>=5.){
    mat4 wheel=wheelPose[int(s.w)-5];
    p.xyz-=wheel[3].xyz;
    origin+=bodyFrame*wheel[3].xyz;
    orientation=bodyFrame*mat3(wheel);
  }
  if(batchKind==6){
    // Project the stepped silhouette of the chassis, bonnet and cabin onto
    // the local wheel contact plane. Each sample has its own soft footprint.
    int row=instance/9,col=instance%9;
    vec2 sampleXY=vec2(float(col-4)*.205,float(row-9)*.206);
    float h=.74+.67*(1.-smoothstep(.76,1.21,abs(sampleXY.y)));
    vec3 incoming=transpose(bodyFrame)*normalize(${sunVector});
    vec2 projected=sampleXY-incoming.xy/max(.25,incoming.z)*h;
    p=vec4(projected,.025,.25*smoothstep(0.,.32,1.02-abs(sampleXY.x)));
    s=vec4(.224,.219,.016,0.);q=vec4(1,0,0,0);
    surface=vec4(.10,.091,.088,0.);color=surface.rgb;
  }
  if(batchKind==2){
    int npc=firstTree+instance/modelLength;
    mat4 pose=trafficPose[npc];orientation=mat3(pose);origin=pose[3].xyz;
    const vec3 paint[6]=vec3[6](vec3(.35,.52,.52),vec3(.68,.35,.23),vec3(.82,.78,.62),vec3(.33,.40,.48),vec3(.64,.62,.44),vec3(.58,.68,.67));
    if(surface.a==5.)color=paint[npc%6];
    if(surface.a==6.)color=mix(color*(night?.90:.77),vec3(1.,.125,.035),pose[3].w);
    if(surface.a==96.)color=mix(color,vec3(1.,.98,.91),night?.94:.43);
  }
  if(batchKind==3||batchKind==5||batchKind==8){
    int pk=poseOffset+2*(firstTree+instance/modelLength);
    ivec3 loc=ivec3(pk%2048,(pk/2048)%cloudRows,pk/2048/cloudRows);
    vec4 pos=texelFetch(cloud,loc,0), rot=texelFetch(cloud,loc+ivec3(1,0,0),0);
    origin=pos.xyz;
    orientation=mat3(rot.x,rot.y,0.,-rot.y,rot.x,0.,0.,0.,1.);
    p.xyz*=pos.w;s.xyz*=pos.w;color*=rot.z;
    if(batchKind==5){p.x*=rot.w;s.x*=rot.w;}
    if(batchKind==8){
      vec2 grade=(vec2(mod(rot.w,256.),floor(rot.w/256.))-128.)*.01;
      orientation[0].z=dot(grade,orientation[0].xy);
      orientation[1].z=dot(grade,orientation[1].xy);
    }
    if(surface.a==15.||surface.a==16.){
      vec3 crown=orientation*normalize(vec3(p.xy,p.z-5.8*pos.w));
      color*=.85+.22*dot(crown,normalize(${sunVector}));
    }
    if(surface.a>=70.&&surface.a<=73.){
      bool olive=surface.a>=72.;
      vec3 crown=orientation*normalize(vec3(p.xy,.66*(p.z-(olive?4.8:5.7)*pos.w)));
      float light=clamp(.27+.77*dot(crown,normalize(${sunVector}))+(surface.a==71.?.16:0.),0.,1.);
      float dry=clamp((rot.z-.88)/.22,0.,1.);
      color*=mix(vec3(.71,.74,.72),olive?vec3(1.13,1.11,1.03):vec3(1.24,1.15,.84),light);
      color*=vec3(.96+.09*dry,1.,1.04-.11*dry);
    }
    float d=distance(pos.xy,eye.xy);
    float farMix=batchKind==8?smoothstep(52.,93.,d):batchKind==5?smoothstep(54.,90.,d):smoothstep(100.,175.,d);
    if(batchKind==8)p.w*=1.-smoothstep(168.,212.,d);
    if(surface.a==101.||surface.a==102.)p.w*=1.-smoothstep(25.,42.,d);
    if(surface.a==16.)p.w*=mix(.48,1.,farMix);
    if(batchKind==3&&(surface.a==100.||surface.a==70.||surface.a==73.)){
      // The old distant crowns used to mask the branches in front of the
      // player. Trade their optical density for the finer, connected shoots.
      float canopy=smoothstep(38.,161.,d);
      p.w*=mix(.027,1.,canopy);
      s.xyz*=mix(.64,1.,canopy);
    }
    if(modelIndex>=treeCoarse)p.w*=1.-farMix;
    else if(surface.a==9.||surface.a==88.)p.w*=farMix;
  }
  if(s.w==2.&&surface.a>=34.){
    vec3 sun=normalize(${sunVector});
    // Rotate positive Z onto the sun; this quaternion also aligns the scattering ellipsoids.
    float w=sqrt((1.+sun.z)*.5);
    vec4 toSun=vec4(w,-sun.y/(2.*w),sun.x/(2.*w),0.);
    if(surface.a==86.){
      p.w*=float(night);
    }else if(surface.a>=80.){
      p.w*=storm.x;
      if(surface.a==80.||surface.a==81.){
        p.xy=mod(p.xy+vec2(.80,.31)*seconds-eye.xy+cloudPeriod*.5,cloudPeriod)-cloudPeriod*.5;
        p.z-=eye.z;
        p.w*=1.-smoothstep(cloudPeriod*.40,cloudPeriod*.50,max(abs(p.x),abs(p.y)));
        color*=1.+.65*storm.y;
      }else{
        p.w*=int(surface.a)==82+int(storm.z)?storm.y:0.;
        p.xyz+=lightningAnchor-eye;
      }
    }else if(surface.a==34.){
      p.xyz=rotateQ(p.xyz,toSun);q=toSun;
      p.w*=1.-storm.x;
      if(night){color=vec3(.69,.75,.80);if(s.x>10.)p.w*=.16;}
    }else{
      vec2 wind=surface.a==37.?vec2(4.3,1.52):vec2(2.85,.88);
      p.xy=mod(p.xy+wind*seconds-eye.xy+1320.,2640.)-1320.;
      p.z-=eye.z;
      // Fade distant banks into haze before they cross the repeating boundary.
      float edge=max(abs(p.x),abs(p.y));
      p.w*=1.-smoothstep(1020.,1310.,edge);
      if(int(surface.a)==35){
        float drop=fract(surface.a)*512.;
        p.xyz-=sun*drop/max(.24,sun.z);q=toSun;s.z/=max(.24,sun.z);
        float forwardScatter=.43+.91*pow(max(0.,dot(normalize(p.xyz),sun)),3.);
        p.w*=forwardScatter*(night?0.:1.-storm.x);
      }else if(surface.a==36.){
        vec3 normal=rotateQ(vec3(0,0,1),q);
        float direct=smoothstep(-.40,.86,dot(normal,sun));
        color*=mix(vec3(.74,.81,.91),vec3(1.,1.,.99),direct);
      }
      color=mix(color,vec3(.76,.80,.83),.25*smoothstep(630.,1220.,length(p.xy)));
    }
  }
  if(surface.a==90.)p.w*=float(night);
  if(surface.a>=93.&&surface.a<=95.){
    float angle=6.28318530718*seconds/${beaconPeriod}.;
    vec2 axis=vec2(cos(angle),sin(angle));
    float sweep=pow(max(0.,dot(axis,normalize(eye.xy-p.xy))),42.);
    p.w*=float(night);
    if(int(surface.a)==94){
      float range=fract(surface.a)*512.;
      p.xy+=axis*range;p.z-=range*.007;
      q=vec4(cos(.5*angle),0.,0.,sin(.5*angle));
      p.w*=.80+.45*sweep;
    }else if(surface.a==95.)p.w*=.20+2.8*sweep;
  }
  if(surface.a==104.){
    vec3 n=rotateQ(vec3(0,0,1),q);
    float incidence=max(0.,dot(n,sunDirection));
    color*=mix(vec3(.43,.39,.38),vec3(1.13,1.12,1.05),smoothstep(.26,1.,incidence));
    float shelter=clamp(.055*(p.z+12.),0.,1.)*(1.-incidence);
    color=mix(color,color*vec3(.86,.87,.94),shelter);
  }
  if(surface.a==49.){
    vec3 n=rotateQ(vec3(0,0,1),q);
    color*=.72+.35*max(0.,dot(n,sunDirection));
  }
  if(int(surface.a)==40){
    float cycle=fract(seconds*1.14+fract(surface.a));
    p.xyz-=rotateQ(vec3(0,0,(cycle-.5)*3.1),q);
    p.w*=.18+.82*sin(3.141593*cycle);
  }else if(int(surface.a)==41){
    float seed=fract(surface.a),cycle=fract(seconds*(.52+.20*seed)+seed);
    vec2 spread=vec2(-.48,.877)+.65*vec2(cos(seed*39.),sin(seed*39.));
    p.xy+=spread*cycle*1.34;p.z+=1.46*cycle*(1.-.55*cycle);
    s.xyz*=.76+.69*cycle;p.w*=sin(3.141593*cycle);
  }
  if(surface.a==7.)p.x+=1.8*sin(seconds*.10+p.y*.021);
  if(surface.a==8.)p.x+=.028*sin(seconds*1.6+p.x*.6+p.y*.4);
  bool moving=(batchKind>0&&batchKind<4)||batchKind==5||batchKind==6||batchKind==8;
  bool sky=s.w==2.;
  s.xyz*=splatStyle.y;p.w*=splatStyle.x;
  vec3 world=worldDir(p.xyz,moving)+(moving?origin:vec3(0));
  vec3 delta=world-(sky?vec3(0):eye);
  float z=dot(delta,forwardDir);viewDepth=z;
  vec2 side=vec2(dot(delta,rightDir),dot(delta,upDir)), halfFov=viewport/(2.*focal);
  float bound=2.8*max(s.x,max(s.y,s.z));
  if(s.w==4.){
    float d=length(delta.xy);
    p.w*=(coverFade.y>0.?smoothstep(coverFade.x,coverFade.y,d):1.)*(1.-smoothstep(coverFade.z,coverFade.w,d));
  }
  bool visible=p.w>.0001 && z+bound>.13 && all(lessThanEqual(abs(side),z*halfFov+bound*sqrt(1.+halfFov*halfFov)))
    && (sky||batchKind==-3||dot(delta.xy,delta.xy)<550.*550.);
  // The earth is one-sided. A camera below an extrapolated tangent would
  // otherwise see its broad underside as a floating ellipse against the sky.
  if((s.w==3.||surface.a==49.)&&dot(-delta,rotateQ(vec3(0,0,1),q))<0.)visible=false;
  if(pass==5&&surface.a!=11.)visible=false;
  if(!visible){gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;return;}
  if(countOnly){
    int bin=(gl_InstanceID+firstSplat)%1024;
    gl_Position=vec4((float(bin)+.5)/512.-1.,0.,0.,1.);gl_PointSize=1.;
    counter=sky?vec4(0,1,0,0):batchKind==1?vec4(0,0,1,0):batchKind==2?vec4(0,0,0,1):vec4(1,0,0,0);
    return;
  }
  int surfaceType=int(surface.a);
  if(batchKind==4||batchKind==7||surfaceType==11||surfaceType==17)color*=carShadowAt(world.xy);
  if(batchKind==1&&surfaceType>=12&&surfaceType<=14){
    vec3 localView=normalize(transpose(bodyFrame)*(eye-world));
    vec3 n;
    if(surfaceType==13)n=normalize(vec3(p.x*.12,p.y<0.?-.63:.70,.82));
    else if(surfaceType==14)n=normalize(vec3(sign(p.x),0.,.31));
    else{
      float top=smoothstep(.43,.88,p.z),side=smoothstep(.67,.99,abs(p.x));
      n=normalize(vec3(sign(p.x)*side,sign(p.y)*smoothstep(1.65,2.09,abs(p.y)),
        .18+top*(1.-side*.91)));
    }
    vec3 refl=bodyFrame*reflect(-localView,n);
    vec3 sun=normalize(${sunVector});
    float fresnel=pow(1.-clamp(dot(n,localView),0.,1.),4.);
    vec3 environment=mix(vec3(.32,.28,.22),vec3(.65,.77,.85),smoothstep(-.09,.20,refl.z));
    float gloss=pow(max(0.,dot(refl,sun)),surfaceType==12?54.:85.);
    if(surfaceType==12){
      color*=.78+.22*max(0.,dot(bodyFrame*n,sun));
      float sheen=pow(max(0.,dot(refl,sun)),10.);
      color=mix(color,environment,.05+.25*fresnel)+vec3(1.,.92,.76)*(.55*gloss+.07*sheen);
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
        vec3 origin=(p.xyz-center)/size,ray=localView/size;
        float nearest=max(0.,dot(origin,ray)/dot(ray,ray));
        float shell=length(origin-nearest*ray);
        float hit=1.-smoothstep(.82,1.08,shell);
        if(hit>.02&&nearest<nearestHit){
          nearestHit=nearest;upholstery=hit;
          edgeLight=part>=2?.29:.20*smoothstep(.35,1.0,shell)+.10*clamp((p.z-nearest*localView.z-center.z)/size.z,0.,1.);
        }
      }
      vec3 cabin=mix(vec3(.14,.16,.16),vec3(.43,.48,.48),smoothstep(.98,1.46,p.z));
      cabin=mix(cabin,vec3(.083,.090,.089)+vec3(edgeLight)*.48,upholstery*.89);
      float horizon=smoothstep(-.05,.08,refl.z+.035*sin(11.*refl.x)+.018*cos(27.*refl.y));
      vec3 glassSky=mix(vec3(.20,.24,.25),environment,horizon);
      float film=surfaceType==13?(p.y<0.?.26:.15):.19;
      color=mix(cabin,glassSky,film+.40*fresnel)+vec3(.60*gloss)+.10*(color-vec3(.20));
      if(surfaceType==13&&p.y<0.){
        float wire=1.-smoothstep(.045,.15,abs(fract((p.y+1.33)*10.)-.5));
        color=mix(color,vec3(.34,.32,.28),.24*wire);
      }
    }
  }
  if(!sky&&pass!=1&&pass!=4){
    float shadow=surveyShadow(world);
    if(rockCount>0)shadow=max(shadow,rockShade(world));
    color*=mix(vec3(1),vec3(.50,.55,.63),shadow);
  }
  vec3 headlightGlow=vec3(0);
  if(batchKind!=1&&batchKind!=6&&!sky&&lamps.x>.5){
    vec3 carLocal=transpose(bodyFrame)*(world-carPos);
    float d=carLocal.y-${lampMount.y};
    if(d>0. && d<${drivingLight.range}.){
      // The main lamps spread across both verges. Four roof spots overlap
      // nearer the horizon; all six share physical mount points with the car.
      float spread=.64+.215*d,height=.35+.095*d;
      vec2 offsets=(carLocal.x-vec2(-${lampMount.x},${lampMount.x}))/spread;
      float v=(carLocal.z-${lampMount.z}+.050*d)/height;
      float mainPower=dot(exp(-.5*offsets*offsets),vec2(1.))*exp(-.5*v*v-d/49.)*(1.-smoothstep(66.,92.,d));
      float r=carLocal.y-${rallyLights.y},width=.33+.098*r;
      vec4 roofOffsets=(carLocal.x-vec4(${rallyLights.x.join(',')})-r*vec4(-.057,-.016,.016,.057))/width;
      float rv=(carLocal.z-${rallyLights.z}+.026*r)/(.28+.066*r);
      float roofPower=dot(exp(-.5*roofOffsets*roofOffsets),vec4(.25))*exp(-.5*rv*rv-r/100.)*(1.-smoothstep(115.,${drivingLight.range}.,d));
      vec3 receiver=vec3(.18)+.82*clamp(color,vec3(0),vec3(1));
      headlightGlow=vec3(${drivingLight.color.map(v=>v.toFixed(2)).join(',')})*receiver*(.205*mainPower+.58*roofPower);
      if(!night)color+=headlightGlow*.31;
    }
  }
  vec2 slope=vec2(dot(delta,rightDir),dot(delta,upDir))/max(z,.08);
  // Project the three principal axes with the perspective Jacobian and form J Sigma J^T.
  vec3 jx=(rightDir-slope.x*forwardDir)*focal/max(z,.08);
  vec3 jy=(upDir-slope.y*forwardDir)*focal/max(z,.08);
  vec3 ax=worldDir(rotateQ(vec3(s.x,0,0),q),moving);
  vec3 ay=worldDir(rotateQ(vec3(0,s.y,0),q),moving);
  vec3 az=worldDir(rotateQ(vec3(0,0,s.z),q),moving);
  if(batchKind==9){ax=rockFrame[0]*s.x;ay=rockFrame[1]*s.y;az=rockFrame[2]*s.z;}
  opticalPath=0.;
  // A grazing sightline crosses a longer column of soil. Integrate its density
  // for colour while leaving the terrain depth pass on its calibrated coverage.
  if(((s.w==3.||surfaceType==49)&&pass==0)||batchKind==3||batchKind==5||batchKind==8||surfaceType==7||surfaceType==8||surfaceType==32||surfaceType==43||(surfaceType>=40&&surfaceType<=42)||sky&&p.w<.9){
    vec3 v=normalize(delta);
    vec3 inv=vec3(dot(v,ax)/(s.x*s.x),dot(v,ay)/(s.y*s.y),dot(v,az)/(s.z*s.z));
    opticalPath=clamp(1./(max(.00001,length(inv))*min(s.x,min(s.y,s.z))),.30,3.);
  }
  vec3 a=vec3(dot(jx,ax),dot(jx,ay),dot(jx,az));
  vec3 b=vec3(dot(jy,ax),dot(jy,ay),dot(jy,az));
  float rawX=dot(a,a),rawY=dot(b,b),xy=dot(a,b);
  float xx=rawX+.22, yy=rawY+.22;
  float kernelCoverage=sqrt(clamp(dot(cross(a,b),cross(a,b))/max(.000001,xx*yy-xy*xy),0.,1.));
  // Integrate the subpixel filter in optical depth for dense survey samples.
  // Attenuating their peak alpha first would make a distant granite wall translucent.
  if(surfaceType==49&&pass==0)opticalPath*=kernelCoverage;
  else p.w*=kernelCoverage;
  // A depth pass keeps a fragment only where the Gaussian reaches its opacity
  // threshold. Bound the quad to that core instead of the full 2.8 sigma tail.
  float reach=2.8;
  if(pass==1||pass==4||pass==5){
    float threshold=pass==4?.23:.32;
    float peak=opticalPath>0.?log(max(.002,1.-p.w))*opticalPath/log(1.-threshold):p.w/threshold;
    if(!(peak>1.)){gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;return;}
    reach=min(2.8,1.02*sqrt(2.*log(peak))+.02);
  }
  // Cholesky factor of the screen covariance maps a unit Gaussian onto its ellipse.
  float l=sqrt(xx), m=xy/l;
  local=vec2((gl_VertexID%2)*2-1,(gl_VertexID/2)*2-1)*reach;
  vec2 offset=vec2(l*local.x,m*local.x+sqrt(max(.09,yy-m*m))*local.y);
  gl_Position=vec4((slope*focal+offset)*2./viewport,0,1);
  // Near a broad ellipsoid the linear projection can extend across the horizon.
  // Bound its perspective silhouette, then evaluate its density along the actual ray.
  exact=s.w==3.?2:surfaceType==67?1:(z<14.*max(s.x,max(s.y,s.z))?1:0);
  rayDirection=vec3(0);rayOrigin=vec3(0);
  if(exact>0) {
    vec3 fw=vec3(dot(forwardDir,ax),dot(forwardDir,ay),dot(forwardDir,az))*reach;
    vec3 rw=vec3(dot(rightDir,ax),dot(rightDir,ay),dot(rightDir,az))*reach;
    vec3 uw=vec3(dot(upDir,ax),dot(upDir,ay),dot(upDir,az))*reach;
    vec2 center=vec2(dot(delta,rightDir),dot(delta,upDir));
    float zz=z*z-dot(fw,fw);
    vec2 nd=local/reach;
    if(z>0. && zz>.0001){
      vec2 mid=(center*z-vec2(dot(fw,rw),dot(fw,uw)))/zz;
      vec2 halfWidth=sqrt(max(vec2(0),mid*mid-(center*center-vec2(dot(rw,rw),dot(uw,uw)))/zz));
      nd=clamp((mid+nd*halfWidth)*2.*focal/viewport,-1.,1.);
    }
    gl_Position=vec4(nd,0,1);
    vec3 ray=forwardDir+(rightDir*nd.x*viewport.x+upDir*nd.y*viewport.y)/focal*.5;
    mat3 inverseAxes=transpose(mat3(ax/(s.x*s.x),ay/(s.y*s.y),az/(s.z*s.z)));
    rayOrigin=inverseAxes*(-delta);rayDirection=inverseAxes*ray;
  }
  float mist=sky?0.:1.-exp(-.00175*max(0.,z-12.));
  if(surface.a==58.)mist=min(.47,mist*.61);
  if(surface.a>=70.&&surface.a<=73.)mist*=mix(.57,1.,smoothstep(80.,275.,z));
  // Depth-only passes consume Gaussian density and projected depth. Their colour
  // output is masked, so the compiler may drop every colour computation above.
  if(pass==1||pass==4||pass==5){pigment=vec4(0.,0.,0.,p.w);return;}
  pigment=vec4(mix(color,vec3(.75,.78,.80),mist),p.w);
  if(storm.x>.001){
    if(sky&&surface.a<80.){
      float elev=clamp(normalize(delta).z,0.,1.);
      vec3 overcast=mix(vec3(.26,.292,.321),vec3(.103,.125,.165),smoothstep(.0,.73,elev));
      if(surfaceType==0)pigment.rgb=overcast;
      else pigment.rgb=.68*overcast+vec3(.080,.085,.095)*dot(color,vec3(.30,.55,.15));
    }else if(!sky){
      if(surfaceType!=85){
        float luminance=dot(color,vec3(.27,.58,.15));
        pigment.rgb=mix(color,vec3(luminance),.35)*vec3(.36,.405,.46);
        if(surfaceType==11||surfaceType==17||batchKind==7)
          pigment.rgb=mix(pigment.rgb*.79,vec3(.17,.21,.23),.24*(1.-abs(normalize(delta).z)));
      }
      pigment.rgb=mix(pigment.rgb,vec3(.205,.245,.28),1.-exp(-.014*max(z-7.,0.)));
      pigment.rgb+=headlightGlow*.95;
    }
    if(storm.y>.001&&(surface.a<82.||surface.a>84.)){
      vec3 source=strikeCenter();
      float flash=sky?.10+.90*pow(max(0.,dot(normalize(delta),normalize(source-eye))),3.5):
        .12+.88*exp(-distance(world,source)*.006);
      pigment.rgb+=vec3(.73,.80,.91)*storm.y*flash;
    }
  }
  if(night){
    if(sky){
      if(surfaceType!=34&&surfaceType!=86){
        float h=clamp(normalize(delta).z,0.,1.);
        vec3 atmosphere=mix(vec3(.054,.080,.125),vec3(.010,.019,.050),smoothstep(.01,.60,h));
        pigment.rgb=surfaceType==0?atmosphere:atmosphere+color*vec3(.028,.033,.040);
      }
    }else{
      vec3 ambient=mix(color*vec3(.13,.17,.22),vec3(.039,.058,.086),mist);
      float emit=batchKind==1?(surfaceType==2?lamps.x:surfaceType==1?.36+.64*lamps.y:surfaceType==3?lamps.x:surfaceType==4?lamps.y:0.):0.;
      if(batchKind==2&&surfaceType==6)emit=.66+.34*trafficPose[firstTree+instance/modelLength][3].w;
      if(batchKind==2&&surfaceType==96)emit=1.;
      pigment.rgb=mix(ambient,color,emit)+headlightGlow*3.2;
      pigment.rgb+=color*streetIllumination(world)*.72;
      if(surfaceType==87||surfaceType==90)pigment.rgb=vec3(1.,.88,.62);
      if(surfaceType==93||surfaceType==94||surfaceType==95)pigment.rgb=surface.rgb;
      if(batchKind==5&&(surfaceType==88||surfaceType==89)){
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
  if(!sky&&!moving&&(surfaceType==10||surfaceType==11||surfaceType==17||surfaceType==49||surfaceType==67||batchKind==7)
      &&(pass==0||pass==2||pass==3)){
    vec3 bounced=roadVehicleLight(world);
    float exposure=night?1.:mix(.047,.37,storm.x);
    pigment.rgb+=bounced*exposure*(.55+.80*dot(surface.rgb,vec3(.26,.64,.10)));
  }

}`;
const fragment = `#version 300 es
precision highp float;
precision highp int;
//@constants
flat in vec3 rayOrigin;
in vec3 rayDirection;
flat in int exact;
flat in float viewDepth;
flat in vec3 groundCenter;
flat in float opticalPath;
uniform vec3 eye,rightDir,upDir,forwardDir,carPos;
uniform vec2 viewport;
uniform float focal;
uniform mat3 bodyFrame;
uniform highp sampler2DArray cloud;
uniform vec2 splatStyle;
uniform highp sampler2D nearestSurface;
uniform int cloudRows;

flat in vec4 counter;
in vec2 local;
in vec4 pigment;
layout(location=0) out vec4 pixel;
layout(location=1) out vec4 thickness;
${groundGridShader}
float groundHeight(ivec2 cell){
  int i=cell.x+groundSide*cell.y;
  return texelFetch(cloud,ivec3((4*i)%2048,i/512,0),0).z;
}
vec3 coarseGroundProfile(vec2 xy){
  vec2 grid=xy/groundStep-groundOffset(eye.xy)+float(groundSide/2);
  ivec2 cell=clamp(ivec2(floor(grid)),ivec2(0),ivec2(groundSide-2));
  vec2 f=clamp(grid-vec2(cell),0.,1.);
  float a=groundHeight(cell),b=groundHeight(cell+ivec2(1,0));
  float c=groundHeight(cell+ivec2(0,1)),d=groundHeight(cell+ivec2(1,1));
  return vec3(mix(mix(a,b,f.x),mix(c,d,f.x),f.y),
    mix(b-a,d-c,f.y)/groundStep,mix(c-a,d-b,f.x)/groundStep);
}
vec3 groundProfile(vec2 xy){
  // The cover cache stores the sea floor for physics and vegetation. Marine
  // Gaussians float at sea level, so test their intersected water surface.
  if(xy.x>640.&&coastDistance(xy)<=0.)return vec3(0.);
  float d=distance(eye.xy,xy);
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
}
void main(){
  if(countOnly){gl_FragDepth=.5;pixel=counter;thickness=vec4(0);return;}
  float r=dot(local,local),depth=viewDepth;
  if(exact>0){
    if(dot(rayOrigin,rayDirection)>=0.) discard;
    depth=-dot(rayOrigin,rayDirection)/dot(rayDirection,rayDirection);
    vec3 perp=cross(rayOrigin,rayDirection);
    r=dot(perp,perp)/dot(rayDirection,rayDirection);
  }
  if(r>7.84) discard;
  if(exact==2&&pass==0){
    // A broad Gaussian on a steep convexity can put its far tail above the
    // hillside in front of it. Verify the supported surface before shading.
    vec3 ray=forwardDir+(rightDir*(gl_FragCoord.x-viewport.x*.5)+upDir*(gl_FragCoord.y-viewport.y*.5))/focal;
    vec3 hit=eye+depth*ray;
    if(hit.z>groundProfile(hit.xy).x+.45)depth=groundOcclusion(depth);
  }
  float radial=exp(-.5*r);
  float alpha=radial*pigment.a;
  if(opticalPath>0.){
    float extinction=-log(max(.002,1.-pigment.a));
    alpha=1.-exp(-extinction*opticalPath*radial);
  }
  gl_FragDepth=clamp(depth/2400.,0.,1.);
  thickness=vec4(0);
  if(pass==0){
    pixel=vec4(pigment.rgb*alpha,alpha);
  }else if(pass==1||pass==4||pass==5){
    if(alpha<(pass==4?.23:.32))discard;
    if(pass==4)depth=groundOcclusion(depth);
    float bias=pass==5?.16+.010*depth:pass==4?1.4+.065*depth:(.09+.004*depth)*(-log(alpha));
    gl_FragDepth=clamp((depth+bias)/2400.,0.,1.);
    pixel=vec4(0.,0.,0.,1.);
  }else if(pass==2){
    float nearest=texelFetch(nearestSurface,ivec2(gl_FragCoord.xy),0).r*2400.;
    // Depth changes the colour weight only. Scaling the coverage here would
    // reveal the sky through an opaque canopy wherever a soft foreground tail overlaps it.
    float tolerance=.042+.005*max(0.,nearest);
    float proximity=max(.00001,exp(-max(0.,depth-nearest)/tolerance));
    float weight=proximity*clamp(4./(1.+.04*max(depth,0.)),.08,4.)*(.25+3.*alpha*alpha);
    pixel=vec4(pigment.rgb,1.)*alpha*weight;
    thickness.r=-log(max(.001,1.-alpha));
  }else{
    // Screen-door transparency on hardware without renderable floating point textures.
    float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+viewDepth*.031));
    if(alpha<=noise)discard;
    pixel=vec4(pigment.rgb,1.);
  }
}`;

function program(gl, vs, fs) {
  const p=gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  return p;
}

const screenVertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const composite=`#version 300 es
precision highp float;
uniform sampler2D base, accumulation, opticalDepth;
out vec4 result;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 sum=texelFetch(accumulation,p,0);
  float transmission=exp(-texelFetch(opticalDepth,p,0).r);
  result=vec4(mix(sum.rgb/max(sum.a,.00001),texelFetch(base,p,0).rgb,transmission),1.);
}`;

function locations(gl,p,names){
  return Object.fromEntries(names.split(' ').map(name=>[name,gl.getUniformLocation(p,name)]));
}
function targetTexture(gl,format,w,h){
  const tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  return tex;
}
function framebuffer(gl,colors,depth){
  const fbo=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  const attachments=colors.map((tex,i)=>{
    const attachment=gl.COLOR_ATTACHMENT0+i;
    gl.framebufferTexture2D(gl.FRAMEBUFFER,attachment,gl.TEXTURE_2D,tex,0);
    return attachment;
  });
  gl.drawBuffers(attachments);
  if(depth)gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Could not initialize the graphics framebuffer.');
  return fbo;
}

// Only the bounds of whole tiles reach the CPU frame loop. The GPU projects and
// culls each individual Gaussian and resolves visibility at each covered pixel.
function tileVisible(cam,hf,vf,x,y,z,r){
  const dx=x-cam.eye[0],dy=y-cam.eye[1],dz=z-cam.eye[2];
  const depth=dx*cam.forward[0]+dy*cam.forward[1]+dz*cam.forward[2];
  return dx*dx+dy*dy<(550+r)**2&&depth+r>.13&&
    Math.abs(dx*cam.right[0]+dy*cam.right[1])<=depth*hf+r*Math.hypot(1,hf)&&
    Math.abs(dx*cam.up[0]+dy*cam.up[1]+dz*cam.up[2])<=depth*vf+r*Math.hypot(1,vf);
}
export function makeVehicleRenderer(canvas,car){
  const empty={count:0,data:new Float32Array(0)};
  return makeRenderer(canvas,empty,{...empty,forest:{models:[],trees:[]}},car,{cars:[]},empty,null);
}
// options.forceFallback renders as if float colour buffers were missing;
// options.noTimer hides GPU timer queries. Both exist for the benchmark page.
export function makeRenderer(canvas,sky,land,car,traffic,trafficCloud,route,options={}) {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',failIfMajorPerformanceCaveat:true});
  if(!gl)throw Error('Splatdrive requires WebGL 2 with hardware acceleration enabled.');
  const ground=route?makeGround(0,0,route):land,forest=land.forest;
  let end=ground.count;
  const levels=(route?coverLevels:[]).map(l=>{
    const start=end,tileCount=64*l.samples,slots=new Array(l.side*l.side);
    end+=slots.length*64;
    return {...l,start,tileCount,slots};
  });
  const skyAt=end,landAt=skyAt+sky.count,playerAt=landAt+land.count,trafficAt=playerAt+car.count;
  end=trafficAt+trafficCloud.count;
  const facades=land.facades??{models:[],instances:[]};
  const models=[...forest.models,...facades.models];
  const modelAt=models.map(m=>{const first=end;end+=m.cloud.count;return first});
  const rockTiles=Array.from(land.rockTiles?.values()??[],tile=>{
    const first=end,count=tile.records.length/16;end+=count;
    return {first,count,samples:tile.small?8:rockSamples,x:tile.x,y:tile.y,z:(tile.lo+tile.hi)*.5,
      r:Math.hypot(20,(tile.hi-tile.lo)*.5+3),records:tile.records};
  });
  const understory=forest.understory??[];
  const poseOffset=end*4,surveyOffset=poseOffset+2*(forest.trees.length+understory.length+facades.instances.length);
  const rows=Math.ceil((surveyOffset+Math.ceil((land.valleyHeights?.length??0)/4))/2048);
  const pages=Math.ceil(rows/gl.getParameter(gl.MAX_TEXTURE_SIZE)),height=Math.ceil(rows/pages);
  let texture=new Float32Array(2048*height*pages*4);
  const textureBytes=texture.byteLength;
  function packOne(data,n,i,kind){
    const k=15*n,j=16*i;
    texture[j]=data[k];texture[j+1]=data[k+1];texture[j+2]=data[k+2];texture[j+3]=data[k+10];
    texture[j+4]=data[k+3];texture[j+5]=data[k+4];texture[j+6]=data[k+5];texture[j+7]=kind;
    const gx=data[k+12],gy=data[k+13],a=data[k+9]*.5,cs=Math.cos(a),sn=Math.sin(a);
    const len=Math.hypot(gx,gy,1),qw=Math.sqrt((1+1/len)*.5),qx=gy/(len*2*qw),qy=-gx/(len*2*qw);
    texture[j+8]=qw*cs;texture[j+9]=qx*cs+qy*sn;texture[j+10]=qy*cs-qx*sn;texture[j+11]=qw*sn;
    texture[j+12]=data[k+6];texture[j+13]=data[k+7];texture[j+14]=data[k+8];
    const groundLayer=kind===0&&data[k+11]>=3&&data[k+11]<=7;
    texture[j+15]=data[k+14]||(groundLayer?17:0);
  }
  function pack(cloud,first,kind){
    if(cloud.packed){texture.set(cloud.packed,first*16);return}
    for(let i=0;i<cloud.count;i++)packOne(cloud.data,i,first+i,kind);
  }
  pack(ground,0,3);pack(sky,skyAt,2);pack(car,playerAt,1);pack(trafficCloud,trafficAt,1);
  car.wheels?.forEach(({first,count},i)=>{
    for(let n=first;n<first+count;n++)texture[(playerAt+n)*16+7]=5+i;
  });
  models.forEach((m,i)=>pack(m.cloud,modelAt[i],0));
  for(const g of rockTiles)texture.set(g.records,g.first*16);
  const groups=new Map();
  function group(key,x,y,z,r){
    if(!groups.has(key))groups.set(key,{indices:[],x,y,low:z,high:z,r:0});
    const g=groups.get(key);
    g.low=Math.min(g.low,z-r);g.high=Math.max(g.high,z+r);g.r=Math.max(g.r,r);
    return g;
  }
  const spans=[],cell=48;
  for(let i=0;i<land.count;i++){
    const d=land.data,k=i*15,x=d[k],y=d[k+1],z=d[k+2];
    const ix=Math.floor(x/cell),iy=Math.floor(y/cell),r=Math.max(d[k+3],d[k+4],d[k+5])*2.8;
    const layer=d[k+11];
    const g=group(ix+','+iy+','+layer,(ix+.5)*cell,(iy+.5)*cell,z,r);
    g.layer=layer;g.indices.push(i);
  }
  function bounds(g,size){
    return {x:g.x,y:g.y,z:(g.low+g.high)*.5,r:Math.hypot(size*.71+g.r*1.6,(g.high-g.low)*.5+g.r*.6)};
  }
  let write=landAt;
  for(const g of groups.values()){
    const first=write;
    for(const i of g.indices)packOne(land.data,i,write++,0);
    const box=bounds(g,cell);
    if(g.layer===10)box.r+=beaconLength;
    spans.push({...box,layer:g.layer,first,count:g.indices.length});
  }
  groups.clear();
  const treeSpans=[],treeCell=92;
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
        t.z+(kind===5?1.65:kind===8?t.scale:5*t.scale),kind===5?3.5:(kind===8?3:8)*t.scale);
      g.size=size;
      g.model=model;g.indices.push(t);
      treeSplats+=models[model].cloud.count;
    }
    for(const g of groups.values()){
      const firstTree=pose;
      for(const t of g.indices){
        texture.set([t.x,t.y,t.z,t.scale,t.c,t.s,t.tint,t.grade??t.width??1],4*poseOffset+8*pose++);
      }
      const m=models[g.model];
      treeSpans.push({...bounds(g,g.size),first:modelAt[g.model],firstTree,trees:g.indices.length,
        coarse:m.coarse,medium:m.medium??m.cloud.count,fine:m.cloud.count,kind});
    }
    groups.clear();
  }
  instanceGroups(forest.trees,0,3,treeCell);
  instanceGroups(understory,0,8,56);
  instanceGroups(facades.instances,forest.models.length,5,32);
  groups.clear();
  if(land.valleyHeights)texture.set(land.valleyHeights,surveyOffset*4);
  const sampler=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,sampler);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA32F,2048,height,pages,0,gl.RGBA,gl.FLOAT,texture);
  texture=new Float32Array(ground.count*16);
  // A streaming tile can straddle two layers on GPUs with a small maximum texture height.
  function upload(first,n){
    let row=first/512,left=n/512;
    while(left>0){
      const y=row%height,h=Math.min(height-y,left);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,y,Math.floor(row/height),2048,h,1,gl.RGBA,gl.FLOAT,texture.subarray(row*8192,(row+h)*8192));
      row+=h;left-=h;
    }
  }
  // Every pass and splat kind gets its own program with those two switches compiled in.
  const splats=makeShaderFamily(gl,vertex,fragment,{pass:'int',batchKind:'int',countOnly:'bool'});
  const names=list=>Object.fromEntries(list.split(' ').map(name=>[name,name]));
  const u=names('eye rightDir upDir forwardDir carPos viewport bodyFrame focal pass lamps seconds cloudRows trafficPose[0] firstSplat batchKind modelLength firstTree treeCoarse poseOffset splatStyle coverFade countOnly nearestSurface nearbyLightCars');
  const light=names('sunDirection rockCount rockBounds[0] rockScale[0] surveyOffset');
  const weather=names('storm roofCount rainRoofs[0] night lightningAnchor boreRoof streetlights[0] highestStreetlamp');
  const boreRoof=route?[route.surface(...westPortal),route.surface(...eastPortal)]:[0,0];
  if(route?.streetlights){
    splats.uniform4fv(weather['streetlights[0]'],route.streetlights);
    let highest=-Infinity;
    for(let i=2;i<route.streetlights.length;i+=4)highest=Math.max(highest,route.streetlights[i]);
    splats.uniform1f(weather.highestStreetlamp,highest);
  }
  const rainRoofData=new Float32Array(24*4);
  const floating=!options.forceFallback&&!!gl.getExtension('EXT_color_buffer_float');
  const compositeProgram=floating?program(gl,screenVertex,composite):null;
  const samplers=floating?locations(gl,compositeProgram,'base accumulation opticalDepth'):null;
  if(route){
    // Build the programs of a normal drive up front; the driver compiles them in parallel.
    const main=[0,1,2,3,4,5,8,9,10],colour=floating?2:3;
    const keys=[...[0,-3,-1,-2,7,6].map(kind=>[0,kind]),[4,-1],[4,-2],[5,0],[1,0],
      ...(floating?main.map(kind=>[1,kind]):[]),...main.map(kind=>[colour,kind])];
    splats.prepare(keys.map(([pass,batchKind])=>({pass,batchKind,countOnly:false})));
  }
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  const timer=options.noTimer?null:gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let profileQueries=null,profileResult=null;
  // Pending per-pass timings of the last profiled frame: null while the GPU is busy.
  function readProfile(){
    if(profileResult)return profileResult;
    if(!profileQueries)return null;
    if(gl.getParameter(timer.GPU_DISJOINT_EXT)){
      for(const q of profileQueries)gl.deleteQuery(q.query);
      profileQueries=null;return profileResult={available:false};
    }
    if(!profileQueries.every(q=>gl.getQueryParameter(q.query,gl.QUERY_RESULT_AVAILABLE)))return null;
    const passMs={};
    for(const q of profileQueries){
      passMs[q.name]=(passMs[q.name]??0)+gl.getQueryParameter(q.query,gl.QUERY_RESULT)/1e6;
      gl.deleteQuery(q.query);
    }
    profileQueries=null;
    return profileResult={available:true,passMs};
  }
  const poseData=new Float32Array(16*traffic.cars.length);
  const localLightCars=new Float32Array(4),lightDistances=new Float64Array(4);
  const wheelUniform='wheelPose[0]',wheelData=new Float32Array(64);
  const baseCount=ground.count+sky.count+land.count+car.count+trafficCloud.count*traffic.cars.length+treeSplats+
    rockTiles.reduce((n,g)=>n+g.count*g.samples,0)+(route?rainInstances:0);
  const meta={unique:end-levels.reduce((n,l)=>n+l.slots.length*64,0),total:baseCount,textureBytes,visible:null,submitted:0,
    skyVisible:null,carVisible:null,trafficVisible:null,cpuMs:0,gpuMs:null,trees:forest.trees.length};
  const deg=180/Math.PI;
  const settings={opacity:1,size:.70,weather:'day',sunAzimuth:(360+deg*Math.atan2(sunlight[0],sunlight[1]))%360,
    sunElevation:deg*Math.atan2(sunlight[2],Math.hypot(sunlight[0],sunlight[1]))};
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
    for(const f of casters){
      const ox=f.x-cam.eye[0],oy=f.y-cam.eye[1];
      const dx=-sx*f.h/sz,dy=-sy*f.h/sz;
      const t=Math.max(0,Math.min(1,-(ox*dx+oy*dy)/Math.max(.0001,dx*dx+dy*dy)));
      const x=ox+t*dx,y=oy+t*dy,r=Math.max(f.rx,f.ry),d=Math.hypot(x,y);
      const front=(x*cam.forward[0]+y*cam.forward[1])/Math.max(1,d);
      f.score=(r+.47*f.h)*(.79+.21*front)/Math.max(8,d-r);
    }
    casters.sort((a,b)=>b.score-a.score);
    const count=Math.min(shadowLimit,casters.length),cut=casters[count]?.score??0;
    for(let i=0;i<count;i++){
      const f=casters[i],weight=Math.min(1,(f.score-cut)/Math.max(.00001,.26*cut));
      const width=f.arch?1:.91,height=f.arch?.50:.47;
      rockBounds.set([f.x,f.y,f.z+f.h*height,f.arch?-1:1],i*4);
      rockScale.set([1/(f.rx*width),1/(f.ry*width),1/(f.h*height),weight],i*4);
    }
    splats.uniform1i(light.rockCount,count);
    if(count){
      splats.uniform4fv(light['rockBounds[0]'],rockBounds);
      splats.uniform4fv(light['rockScale[0]'],rockScale);
    }
  }
  let targets,query=null,nextTimer=0,groundX=0,groundY=0,loadedCover=0;
  let counterFbo,counterBuffer,counterFence,lastCount=-Infinity;
  const counts=new Float32Array(4096);
  if(floating){
    counterFbo=framebuffer(gl,[targetTexture(gl,gl.RGBA16F,1024,1)]);
    counterBuffer=gl.createBuffer();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,counterBuffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER,counts.byteLength,gl.STREAM_READ);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
  }
  function resize(w,h){
    if(!floating)return;
    if(targets){
      targets.textures.forEach(t=>gl.deleteTexture(t));
      gl.deleteFramebuffer(targets.base);gl.deleteFramebuffer(targets.soft);gl.deleteFramebuffer(targets.nearestFbo);gl.deleteTexture(targets.nearest);gl.deleteRenderbuffer(targets.depth);
    }
    const depth=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
    const textures=[gl.RGBA8,gl.RGBA16F,gl.R16F].map(f=>targetTexture(gl,f,w,h));
    const nearest=targetTexture(gl,gl.DEPTH_COMPONENT24,w,h);
    const nearestFbo=framebuffer(gl,[textures[0]]);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,nearest,0);
    targets={depth,textures,nearest,nearestFbo,base:framebuffer(gl,[textures[0]],depth),soft:framebuffer(gl,textures.slice(1),depth)};
  }
  function draw(cam,vehicle,measure=false,frame={}){
    const began=performance.now(),seconds=frame.seconds??began*.001;
    const profiling=!!frame.profile;
    let active=null;
    if(profiling){
      if(profileQueries)for(const q of profileQueries)gl.deleteQuery(q.query);
      profileQueries=timer?[]:null;profileResult=timer?null:{available:false};
    }
    // Time each pass group separately; only one TIME_ELAPSED query may run at once.
    const phase=name=>{
      if(!profiling||!profileQueries)return;
      if(active)gl.endQuery(timer.TIME_ELAPSED_EXT);
      active=null;
      if(!name)return;
      const query=gl.createQuery();gl.beginQuery(timer.TIME_ELAPSED_EXT,query);
      active=query;profileQueries.push({name,query});
    };
    const rain=Number(!!route&&settings.weather==='storm'),night=!!route&&settings.weather==='night';
    const scale=Math.min(devicePixelRatio,1.35,1500/canvas.clientWidth);
    const w=Math.max(1,Math.round(canvas.clientWidth*scale)),h=Math.max(1,Math.round(canvas.clientHeight*scale));
    if(canvas.width!==w||canvas.height!==h||(!targets&&floating)){
      canvas.width=w;canvas.height=h;resize(w,h);
    }
    const vf=Math.tan(cam.fov/2),hf=vf*w/h;
    const seen=g=>tileVisible(cam,hf,vf,g.x,g.y,g.z,g.r);
    const batches=[],groundBatches=[[],[],[],[],[],[],[],[]],grains=[];
    function add(first,count,kind=0,length=1,firstTree=0,fade=null,coarse=0){
      batches.push({first,count,kind,length,firstTree,fade,coarse});
    }
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,sampler);
    const snap=groundLattice.snap,cx=Math.round(cam.eye[0]/snap)*snap,cy=Math.round(cam.eye[1]/snap)*snap;
    if(route&&(cx!==groundX||cy!==groundY)){pack(makeGround(cx,cy,route),0,3);upload(0,ground.count);groundX=cx;groundY=cy}
    const terrain={first:0,count:ground.count,kind:-1,length:1,firstTree:0};
    for(let level=0;level<levels.length;level++){
      const l=levels[level],size=l.step*8,half=(l.side-1)/2;
      const tx=Math.floor(cam.eye[0]/size),ty=Math.floor(cam.eye[1]/size);
      for(let dy=-half;dy<=half;dy++)for(let dx=-half;dx<=half;dx++){
        const ix=tx+dx,iy=ty+dy,x=(ix+.5)*size,y=(iy+.5)*size;
        const dist=Math.hypot(x-cam.eye[0],y-cam.eye[1]);
        if(dist>l.fade[3]+size*.71||dist+size*.71<l.fade[0])continue;
        const slot=((ix%l.side+l.side)%l.side)+l.side*((iy%l.side+l.side)%l.side);
        const old=l.slots[slot],same=old&&old.ix===ix&&old.iy===iy;
        const z=same?old.z:elevation(x,y);
        if(!tileVisible(cam,hf,vf,x,y,z,size*.88+2))continue;
        const first=l.start+slot*64;
        if(!same){
          const row=Math.floor(first/512),data=makeCoverTile(ix,iy,level,route);
          gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,(first%512)*4,row%height,Math.floor(row/height),
            256,1,1,gl.RGBA,gl.FLOAT,data);
          if(!old)loadedCover+=l.tileCount;
          l.slots[slot]={ix,iy,z};
        }
        add(first,l.tileCount,4,l.samples,0,l.fade);
        if(level===0&&dist<size*.71+41.){
          for(const [side,reach] of [[10,41],[34,13]])if(dist<size*.71+reach){
            grains.push({first,count:64*side*side,kind:7,length:side*side,firstTree:0});
          }
        }
      }
    }
    for(const g of spans)if((g.layer!==10||night)&&seen(g)){
      if(g.layer<8)groundBatches[g.layer].push({first:g.first,count:g.count,kind:0,length:1,firstTree:0});
      else add(g.first,g.count);
    }
    for(const g of rockTiles){
      const distance=Math.hypot(g.x-cam.eye[0],g.y-cam.eye[1])-g.r;
      if(distance<223&&seen(g)){
        const samples=distance<68?g.samples:distance<112?g.samples/2:4;
        add(g.first,g.count*samples,9,samples);
      }
    }
    for(const g of treeSpans)if(seen(g)){
      const d=Math.hypot(g.x-cam.eye[0],g.y-cam.eye[1]);
      if(g.kind===8&&d-g.r>212)continue;
      const near=d-g.r;
      const n=near<42?g.fine:near<(g.kind===8?93:g.kind===5?90:175)?g.medium:g.coarse;
      add(g.first,n*g.trees,g.kind,n,g.firstTree,null,g.coarse);
    }
    add(playerAt,car.count,1);
    if(rain>.001)add(0,rainInstances,10,1);
    traffic.cars.forEach((v,n)=>{
      const s=v.sin,c=v.cos,p=v.cp,q=v.sp;
      poseData.set([c,-s,0,0,s*p,c*p,q,0,-s*q,-c*q,p,0,v.x,v.y,v.z,Number(v.braking)],16*n);
    });
    for(let n=0;n<traffic.cars.length;n++){
      const v=traffic.cars[n];
      if(tileVisible(cam,hf,vf,v.x,v.y,v.z+1,5))add(trafficAt,trafficCloud.count,2,trafficCloud.count,n);
    }
    const survey=groundBatches[2];
    const pavement=[...groundBatches.slice(0,2).flat(),...groundBatches.slice(3,5).flat()];
    const details=[...grains,...groundBatches.slice(5).flat()];
    if(route)details.push({first:playerAt,count:171,kind:6,length:1,firstTree:0});
    // Each level draws all resident cells in one call, back to front. The GPU
    // rejects stale slots and cells outside the active ring or camera frustum.
    const groundTiles=levels.slice(0,2).map((l,level)=>({first:l.start,count:64*l.side*l.side,
      kind:-2,length:1,firstTree:level})).reverse();
    const ocean=route&&cam.eye[0]>180?{first:0,count:80*80,kind:-3,length:1,firstTree:0}:null;
    const all=[...(ocean?[ocean]:[]),terrain,...groundTiles,...survey,...pavement,...details,...batches];
    meta.total=baseCount+loadedCover;meta.submitted=sky.count+all.reduce((n,b)=>n+b.count,0);
    if(timer&&query){
      const disjoint=gl.getParameter(timer.GPU_DISJOINT_EXT);
      if(disjoint||gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)){
        meta.gpuMs=disjoint?null:gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
        gl.deleteQuery(query);query=null;
      }
    }
    let sample=null;
    if(timer&&!query&&!profiling&&began>=nextTimer){
      sample=gl.createQuery();gl.beginQuery(timer.TIME_ELAPSED_EXT,sample);nextTimer=began+700;
    }
    gl.bindVertexArray(vao);gl.viewport(0,0,w,h);
    sunlightAt(cam);
    splats.uniform3fv(u.forwardDir,cam.forward);splats.uniform3fv(u.upDir,cam.up);splats.uniform3fv(u.rightDir,cam.right);
    splats.uniform3fv(u.eye,cam.eye);splats.uniform3f(u.carPos,vehicle.x,vehicle.y,vehicle.z);
    splats.uniformMatrix3fv(u.bodyFrame,false,vehicle.frame);
    if(poseData.length)splats.uniformMatrix4fv(u['trafficPose[0]'],false,poseData);
    nearbyTrafficLights(traffic.cars,cam.eye,localLightCars,lightDistances);
    splats.uniform4fv(u.nearbyLightCars,localLightCars);
    writeWheelPoses(wheelData,vehicle.wheels);splats.uniformMatrix4fv(wheelUniform,false,wheelData);
    splats.uniform2f(u.viewport,w,h);splats.uniform1f(u.focal,h/(2*vf));splats.uniform1f(u.seconds,seconds);
    splats.uniform2f(u.lamps,Number(vehicle.headlights),Number(vehicle.brakeLights));
    splats.uniform2f(u.splatStyle,settings.opacity,settings.size);
    const strike=lightning(seconds,...cam.eye);
    splats.uniform1i(weather.night,Number(night));
    splats.uniform2f(weather.boreRoof,...boreRoof);
    if(rain)splats.uniform3f(weather.lightningAnchor,...strike.anchor,route.surface(...strike.position));
    splats.uniform3f(weather.storm,rain,strike.pulse,strike.site);
    let roofs=0;
    if(rain>.001)for(const box of route.rainShelters??[]){
      if(box[2]<cam.eye[0]-61||box[0]>cam.eye[0]+61||box[3]<cam.eye[1]-61||box[1]>cam.eye[1]+61)continue;
      rainRoofData.set(box,roofs*8);
      if(++roofs===12)break;
    }
    splats.uniform1i(weather.roofCount,roofs);
    if(roofs)splats.uniform4fv(weather['rainRoofs[0]'],rainRoofData);
    splats.uniform1i(u.nearestSurface,3);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
    splats.uniform1i(u.cloudRows,height);splats.uniform1i(u.poseOffset,poseOffset);
    const background={first:skyAt,count:sky.count,kind:0,length:1,firstTree:0};
    let pass=0,counting=false;
    function batch(b,primitive=gl.TRIANGLE_STRIP){
      if(counting){splats.use({pass:2,countOnly:true});splats.uniform1i(u.batchKind,b.kind)}
      else splats.use({pass,batchKind:b.kind,countOnly:false});
      splats.uniform1i(u.firstSplat,b.first);splats.uniform1i(u.modelLength,b.length);
      splats.uniform1i(u.firstTree,b.firstTree);
      if(b.kind===3||b.kind===5||b.kind===8)splats.uniform1i(u.treeCoarse,b.coarse);
      if(b.fade)splats.uniform4fv(u.coverFade,b.fade);
      gl.drawArraysInstanced(primitive,0,primitive===gl.POINTS?1:4,b.count);
    }
    phase('background');
    gl.bindFramebuffer(gl.FRAMEBUFFER,floating?targets.base:null);
    if(night)gl.clearColor(.045,.065,.09,1);
    else if(rain)gl.clearColor(.205,.245,.28,1);
    else if(route)gl.clearColor(.88,.77,.67,1);
    else gl.clearColor(.19,.21,.22,1);
    gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    pass=0;batch(background);if(ocean)batch(ocean);batch(terrain);for(const b of groundTiles)batch(b);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.BLEND);
    phase('groundDepth');
    gl.colorMask(false,false,false,false);pass=4;batch(terrain);for(const b of groundTiles)batch(b);
    if(survey.length){pass=1;for(const b of survey)batch(b);}
    gl.colorMask(true,true,true,true);gl.depthMask(false);gl.enable(gl.BLEND);
    phase('pavement');
    pass=0;for(const b of survey)batch(b);for(const b of pavement)batch(b);
    gl.colorMask(false,false,false,false);gl.depthMask(true);gl.disable(gl.BLEND);
    // Opaque asphalt also owns depth. A neighbouring rock seen through the
    // cut must remain behind the actual road, including its banked edge.
    phase('asphaltDepth');
    pass=5;for(const b of groundBatches[4])batch(b);
    gl.colorMask(true,true,true,true);gl.depthMask(false);gl.enable(gl.BLEND);
    // A crest may hide the opposite road surface. Filter the grain, markings
    // and contact shadows against this road before blending them in colour.
    phase('details');
    pass=0;for(const b of details)batch(b);
    if(floating){
      // Find a local reference depth for each pixel, then blend neighbouring
      // Gaussians of that surface without a hard edge at the opacity threshold.
      phase('referenceDepth');
      gl.bindFramebuffer(gl.FRAMEBUFFER,targets.nearestFbo);
      gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.BLEND);gl.colorMask(false,false,false,false);
      pass=1;for(const b of batches)batch(b);
      phase('accumulation');
      gl.colorMask(true,true,true,true);gl.bindFramebuffer(gl.FRAMEBUFFER,targets.soft);
      gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,targets.nearest);
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      pass=2;for(const b of batches)batch(b);
      phase('composite');
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
      splats.release();gl.useProgram(compositeProgram);
      for(const [i,name] of ['base','accumulation','opticalDepth'].entries()){
        gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,targets.textures[i]);gl.uniform1i(samplers[name],i);
      }
      gl.drawArrays(gl.TRIANGLES,0,3);
    }else{
      phase('opaque');
      gl.depthMask(true);gl.disable(gl.BLEND);pass=3;
      for(const b of batches)batch(b);
    }
    phase(null);
    if(sample){gl.endQuery(timer.TIME_ELAPSED_EXT);query=sample}
    // Reading four totals per bin avoids pulling millions of points back to the CPU.
    if(counterFence){
      const status=gl.clientWaitSync(counterFence,0,0);
      if(status!==gl.TIMEOUT_EXPIRED){
        gl.deleteSync(counterFence);counterFence=null;
        if(status!==gl.WAIT_FAILED){
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER,counterBuffer);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,counts);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
          const totals=[0,0,0,0];
          for(let i=0;i<counts.length;i++)totals[i%4]+=counts[i];
          meta.visible=totals.reduce((a,b)=>a+b);[,meta.skyVisible,meta.carVisible,meta.trafficVisible]=totals;
        }
      }
    }
    if(floating&&measure&&!counterFence&&began-lastCount>850){
      counting=true;gl.bindFramebuffer(gl.FRAMEBUFFER,counterFbo);
      gl.viewport(0,0,1024,1);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      batch(background,gl.POINTS);for(const b of all)batch(b,gl.POINTS);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,counterBuffer);
      gl.readPixels(0,0,1024,1,gl.RGBA,gl.FLOAT,0);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
      counterFence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);lastCount=began;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE0);
    meta.cpuMs=performance.now()-began;
  }
  return {draw,readProfile,modelCount:baseCount,meta,settings,floating,timer:!!timer};
}
