// The Gaussian splat shader: an engine core with hooks for content.
//
// The core fetches nothing itself. A content `source` hook produces one splat
// per instance; the core places it, culls it, projects its covariance to a
// screen-space quad and shades the Gaussian per pixel for each pass. Hooks are
// GLSL statements pasted into main() at fixed points; they share its scope.
//
// Vertex hooks, in order:
//   vertexDeclarations  uniforms, varyings and functions of the content
//   source      set p (centre, opacity), s (half axes, type), q (rotation),
//               surface (colour, material), color; for rigid groups set
//               `rigid`, `orientation` and `origin`; set `viewCentred` for
//               content placed around the eye
//   visibility  may scale p.w and clear `visible`; sees world, delta, z
//   category    may set `counter` (four counted categories)
//   shade       lighting of `color` before projection; sees surfaceType
//   axes        may replace the world axes ax, ay, az
//   medium      may set `thick` (integrate density along the sightline) and
//               `coverageThroughPath`
//   shape       a box (a splat of type boxType, splat-format.js; `box` is true) arrives with
//               `shape` 1. The hook may make any other splat a hard, opaque body instead of
//               a Gaussian (shape 1 a box, 2 an ellipsoid, see "Hard shapes" below), with
//               `shapeSize` (its half extents in half axes), `shapeShift` (its place beside
//               the splat's centre, in the world) and `shapeLayer`; p.w is then its opacity.
//               It may set `shapeExtent.w`, a value the fragment hook receives per shape
//   exactness   may override `exact` (0 linear footprint, 1 ray-exact,
//               2 ray-exact with the surface check of the fragment hook)
//   light       colour passes only: fog, weather and lamps on `pigment`; may set
//               `blendWeight` (default 1), which scales the splat's share of the
//               colour in the volume against surfaces near it; may set `stageShade`
//               (0..1), the sun shadow the colour pass of a stage hands to the composite;
//               may set `faceTone`, the colour factors of a hard shape's three faces, and
//               `shapeFrame.xyz`, one value per face of a box (the fragment hook's faceValue)
// Fragment hooks:
//   fragmentDeclarations
//   fragmentClip  every pass: may discard a fragment of the footprint; sees depth
//   surfaceCheck  colour pass of exact==2 splats; may adjust `depth` or discard
//   groundDepth   ground depth pass; may adjust `depth` or discard
//   fragmentTint  colour passes: may change the colour `tint` of the fragment; sees depth
//   shapeTint     accumulation of a hard shape: may change its colour `tint` per pixel;
//                 sees depth, stageShade, shapeFrame.w (the shape's layer), faceValue (of the
//                 box face that was hit), shapeHit (the place on the shape in metres along
//                 its axes, from its centre) and shapeExtent (its half sizes; w the hook's value)
//
// Switches every program gets: pass (see passes), countOnly and gaussOnly. gaussOnly true compiles
// a program without the hard shapes (below): for batches that hold no box and whose splats no hook
// turns into a shape. The shapes' code, even where no splat runs it, takes registers from every
// splat of a program, so that the GPU runs fewer at once (about half the speed in v387).
//
// Hard shapes (boxes, and what the shape hook turns into one; every program can draw them): the
// fragment shader meets the sight line with the splat's box or ellipsoid, the unit cube
// or sphere of its frame, so every visible face has its true depth. Eight sight lines per
// pixel give the coverage of its outline. A shape that covers a pixel by half and is
// opaque owns it: it writes the depth passes without bias, and in the accumulation only
// the shapes at the nearest depth keep their colour (the nearest wins); where two faces
// cross, the farther one fades out within a pixel. Shapes that cover less, or are not
// opaque, are blended by their coverage in front of the nearest; one behind a soft surface
// counts as the opaque ground behind it. A shape smaller than a pixel is drawn as a pixel of
// its share. In the sun view a shape throws the shadow of its true outline. census (uniform) counts
// fragments instead of drawing: 1 every fragment of a footprint, 2 those that are kept.
// The far plane lies at 2400 world units.
//
// The sun view (pass 6) draws the splats orthographically into a light map
// (shadow-map.js): lightOrigin and the light axes place a splat, lightScale.x
// is map pixels per metre and lightScale.y the map size in pixels. Each
// fragment adds its optical depth and its depth along the light; content hooks
// still see the camera's eye. lightDetail is the least distance from the eye at
// which content should judge its detail levels in the sun view.
//
// The layer pass (7, a stage of mode 'layer' in pipeline.js) draws like the colour pass, and
// fades each splat out where its depth reaches the scene's (layerDepth, read on layerDepthUnit:
// the nearest surface of the stages and the volume, metres along the view axis) over the
// splat's own size: a cloud or a rain shaft meets the land softly, and nothing of it shows in
// front of land that lies nearer. Its second target gets depth and cover as in pass 0.
export const passes={colour:0,referenceDepth:1,accumulation:2,opaque:3,groundDepth:4,surfaceDepth:5,sunView:6,layer:7};
export const layerDepthUnit=20;

// Bins of the splat counter. A half-float bin counts exactly to 2048, so
// this many bins count 16.7 million splats per category without saturating.
export const countBins=8192;
import {boxType} from './splat-format.js';

export function buildSplatShader(hooks){
  const hook=name=>hooks[name]??'';
  const vertex=`#version 300 es
precision highp float;
precision highp int;
//@constants
uniform highp sampler2DArray cloud;
uniform int cloudRows, firstSplat;
uniform vec2 splatStyle;
uniform vec3 eye, rightDir, upDir, forwardDir;
uniform vec2 viewport;
uniform float focal;
uniform vec3 lightOrigin, lightRight, lightUp, lightForward;
uniform vec2 lightScale;
uniform float lightDetail;
flat out vec4 counter;
out vec2 local;
out vec4 pigment;
flat out vec3 rayOrigin;
out vec3 rayDirection;
flat out int exact;
flat out float viewDepth;
flat out float opticalPath;
flat out float blendWeight;
flat out float stageShade;
// The splat's largest half axis: how softly the layer pass fades it out before a surface.
flat out float layerSoft;
// Hard shapes: colour factors of the faces across the three axes, the relative length of
// those axes (for the ellipsoid's normal) and the layer a shape belongs to.
flat out mat3 faceTone;
flat out vec4 shapeFrame;
flat out vec4 shapeExtent;
// Frame of the rigid group the current splat belongs to.
mat3 orientation;
vec3 rotateQ(vec3 v, vec4 q) {
  return v + 2. * cross(q.yzw, cross(q.yzw, v) + q.x*v);
}
vec3 worldDir(vec3 p, bool moving) {
  return moving ? orientation*p : p;
}
// Reads the stored record of one splat (see splat-format.js).
void fetchSplat(int index,out vec4 p,out vec4 s,out vec4 q,out vec4 surface){
  int k=index*4;
  ivec3 uv=ivec3(k%2048,(k/2048)%cloudRows,k/2048/cloudRows);
  p=texelFetch(cloud,uv,0);s=texelFetch(cloud,uv+ivec3(1,0,0),0);
  q=texelFetch(cloud,uv+ivec3(2,0,0),0);surface=texelFetch(cloud,uv+ivec3(3,0,0),0);
}
${hook('vertexDeclarations')}
void main() {
  int instance=gl_InstanceID;
  vec4 p,s,q,surface;
  vec3 color,origin=vec3(0);
  bool rigid=false,viewCentred=false;
  blendWeight=1.;stageShade=0.;
  faceTone=mat3(1.,1.,1.,1.,1.,1.,1.,1.,1.);shapeFrame=vec4(1.,1.,1.,0.);shapeExtent=vec4(0);
${hook('source')}
  // A box keeps exactly its half sizes; the splat size of the style is for Gaussians.
  bool box=!gaussOnly&&s.w==${boxType}.;
  if(!box)s.xyz*=splatStyle.y;
  layerSoft=max(s.x,max(s.y,s.z));
  p.w*=splatStyle.x;
  vec3 world=worldDir(p.xyz,rigid)+(rigid?origin:vec3(0));
  vec3 delta=world-(viewCentred?vec3(0):eye);
  float z=dot(delta,forwardDir);viewDepth=z;
  vec2 side=vec2(dot(delta,rightDir),dot(delta,upDir)), halfFov=viewport/(2.*focal);
  float bound=2.8*max(s.x,max(s.y,s.z));
  bool visible=true;
${hook('visibility')}
  vec3 lightPlace=vec3(0);
  if(pass==6){
    vec3 rel=world-lightOrigin;
    lightPlace=vec3(dot(rel,lightRight),dot(rel,lightUp),dot(rel,lightForward));
    visible=visible && !viewCentred && p.w>.0001 && all(lessThanEqual(abs(lightPlace.xy)*lightScale.x,vec2(lightScale.y*.5+bound*lightScale.x)));
    viewDepth=lightPlace.z;
  }else visible=visible && p.w>.0001 && z+bound>.13 && all(lessThanEqual(abs(side),z*halfFov+bound*sqrt(1.+halfFov*halfFov)));
  if(!visible){gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;return;}
  if(countOnly){
    int bin=(gl_InstanceID+firstSplat)%${countBins};
    gl_Position=vec4((float(bin)+.5)/${countBins/2}.-1.,0.,0.,1.);gl_PointSize=1.;
    counter=vec4(1,0,0,0);
${hook('category')}
    return;
  }
  int surfaceType=int(surface.a);
${hook('shade')}
  vec2 slope=vec2(dot(delta,rightDir),dot(delta,upDir))/max(z,.08);
  // Project the three principal axes with the perspective Jacobian and form J Sigma J^T.
  vec3 jx=(rightDir-slope.x*forwardDir)*focal/max(z,.08);
  vec3 jy=(upDir-slope.y*forwardDir)*focal/max(z,.08);
  if(pass==6){jx=lightRight*lightScale.x;jy=lightUp*lightScale.x;}
  vec3 ax=worldDir(rotateQ(vec3(s.x,0,0),q),rigid);
  vec3 ay=worldDir(rotateQ(vec3(0,s.y,0),q),rigid);
  vec3 az=worldDir(rotateQ(vec3(0,0,s.z),q),rigid);
${hook('axes')}
  opticalPath=0.;
  bool thick=false,coverageThroughPath=false;
${hook('medium')}
  int shape=box?1:0;float shapeSize=1.,shapeLayer=0.;vec3 shapeShift=vec3(0);
${hook('shape')}
  if(gaussOnly)shape=0;
  if(shape>0){
    // A hard shape has no density to integrate. It may lie beside the splat's centre.
    thick=false;
    delta+=shapeShift;
    if(pass==6)lightPlace+=vec3(dot(shapeShift,lightRight),dot(shapeShift,lightUp),dot(shapeShift,lightForward));
    else{
      z=dot(delta,forwardDir);viewDepth=z;
      slope=vec2(dot(delta,rightDir),dot(delta,upDir))/max(z,.08);
      jx=(rightDir-slope.x*forwardDir)*focal/max(z,.08);jy=(upDir-slope.y*forwardDir)*focal/max(z,.08);
    }
  }
  // A grazing sightline crosses a longer column of a thick medium. Integrate its
  // density for colour while leaving depth passes on their calibrated coverage.
  if(thick){
    vec3 v=pass==6?lightForward:normalize(delta);
    vec3 inv=vec3(dot(v,ax)/(s.x*s.x),dot(v,ay)/(s.y*s.y),dot(v,az)/(s.z*s.z));
    opticalPath=clamp(1./(max(.00001,length(inv))*min(s.x,min(s.y,s.z))),.30,3.);
  }
  vec3 a=vec3(dot(jx,ax),dot(jx,ay),dot(jx,az));
  vec3 b=vec3(dot(jy,ax),dot(jy,ay),dot(jy,az));
  float rawX=dot(a,a),rawY=dot(b,b),xy=dot(a,b);
  float xx=rawX+.22, yy=rawY+.22;
  float kernelCoverage=sqrt(clamp(dot(cross(a,b),cross(a,b))/max(.000001,xx*yy-xy*xy),0.,1.));
  // Integrate the subpixel filter in optical depth for dense samples.
  // Attenuating their peak alpha first would make a distant wall translucent.
  if(shape>0)opticalPath=0.;
  else if(coverageThroughPath)opticalPath*=kernelCoverage;
  else p.w*=kernelCoverage;
  // A depth pass keeps a fragment only where the Gaussian reaches its opacity
  // threshold. Bound the quad to that core instead of the full 2.8 sigma tail.
  float reach=2.8;
  if(pass==6)reach=min(2.8,sqrt(2.*log(max(1.0001,p.w/.004))));
  if(shape>0){
    // Only an opaque shape owns depth, and only where it covers half a pixel: its outline
    // must hold at least that area (the box's from its three projected faces).
    vec3 faces=abs(cross(a,b));
    float area=shapeSize*shapeSize*(shape==1?4.*(faces.x+faces.y+faces.z):3.1416*length(faces));
    // A shape smaller than a pixel would sparkle between the sight lines: it is drawn as
    // large as a pixel (at most four times its size) and as faint as its share of it.
    if(area<1.){float grow=min(4.,inversesqrt(max(area,.000001)));shapeSize*=grow;p.w/=grow*grow;area*=grow*grow;}
    if((pass==1||pass==4||pass==5)&&(p.w<.999||area<.45)){gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;return;}
  }else if(pass==1||pass==4||pass==5){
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
  if(pass==6)gl_Position=vec4((lightPlace.xy*lightScale.x+offset)*2./lightScale.y,0,1);
  // Near a broad ellipsoid the linear projection can extend across the horizon.
  // Bound its perspective silhouette, then evaluate its density along the actual ray.
  exact=z<14.*max(s.x,max(s.y,s.z))?1:0;
${hook('exactness')}
  if(pass==6)exact=0;
  if(shape>0){
    // The quad bounds the ellipsoid, or the ellipsoid around the box.
    exact=2+shape;reach=shape==1?1.7321*shapeSize:shapeSize;
    vec3 lengths=vec3(length(ax),length(ay),length(az));
    shapeFrame=vec4(min(lengths.x,min(lengths.y,lengths.z))/max(lengths,vec3(.0000001)),shapeLayer);
    shapeExtent.xyz=lengths*shapeSize;
  }
  rayDirection=vec3(0);rayOrigin=vec3(0);
  if(pass==6&&shape>0){
    // The sun's parallel rays through the shape: the quad bounds its outline in the map;
    // rayDirection carries the place in the plane through its centre, rayOrigin the way back to the sun.
    vec2 reachOut=sign(local)*(shapeSize*(shape==1?vec2(dot(abs(a),vec3(1)),dot(abs(b),vec3(1))):vec2(length(a),length(b)))+1.);
    gl_Position=vec4((lightPlace.xy*lightScale.x+reachOut)*2./lightScale.y,0,1);
    mat3 inverseAxes=inverse(mat3(ax,ay,az)*shapeSize);
    rayDirection=inverseAxes*((lightRight*reachOut.x+lightUp*reachOut.y)/lightScale.x);
    rayOrigin=inverseAxes*(-lightForward);
    viewDepth=lightPlace.z;
  }else if(pass==6){
    // Depth along the light across the footprint: the conditional mean of the
    // Gaussian for each map position, per unit of the Cholesky coordinates.
    vec3 c=vec3(dot(lightForward,ax),dot(lightForward,ay),dot(lightForward,az));
    vec2 cross2=vec2(dot(c,a),dot(c,b));
    vec2 g=vec2(yy*cross2.x-xy*cross2.y,xx*cross2.y-xy*cross2.x)/max(.000001,xx*yy-xy*xy);
    rayOrigin=vec3(l*g.x+m*g.y,sqrt(max(.09,yy-m*m))*g.y,0.);
  }
  if(exact>0&&pass!=6) {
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
    if(shape>0){
      // A box in front of the eye is bounded by its eight projected corners. Then a pixel for the outline.
      if(shape==1&&z-dot(abs(fw),vec3(1))/1.7321>.1){
        vec2 low=vec2(1e9),high=vec2(-1e9);
        for(int i=0;i<8;i++){
          vec3 corner=delta+shapeSize*(ax*float((i&1)*2-1)+ay*float((i&2)-1)+az*float((i&4)/2-1));
          vec2 seen=vec2(dot(corner,rightDir),dot(corner,upDir))/dot(corner,forwardDir);
          low=min(low,seen);high=max(high,seen);
        }
        nd=mix(low,high,step(0.,local))*2.*focal/viewport;
      }
      nd=clamp(nd+sign(local)*2./viewport,-1.,1.);
    }
    gl_Position=vec4(nd,0,1);
    vec3 ray=forwardDir+(rightDir*nd.x*viewport.x+upDir*nd.y*viewport.y)/focal*.5;
    mat3 inverseAxes=transpose(mat3(ax/(s.x*s.x),ay/(s.y*s.y),az/(s.z*s.z)));
    // The frame in which the shape is the unit cube or sphere.
    if(shape>0)inverseAxes=inverse(mat3(ax,ay,az)*shapeSize);
    rayOrigin=inverseAxes*(-delta);rayDirection=inverseAxes*ray;
  }
  // Depth-only passes consume Gaussian density and projected depth. Their colour
  // output is masked, so the compiler may drop every colour computation above.
  if(pass==1||pass==4||pass==5||pass==6){pigment=vec4(0.,0.,0.,p.w);return;}
  pigment=vec4(color,p.w);
${hook('light')}
}`;
  const fragment=`#version 300 es
precision highp float;
precision highp int;
//@constants
flat in vec3 rayOrigin;
in vec3 rayDirection;
flat in int exact;
flat in float viewDepth;
flat in float opticalPath;
flat in float blendWeight;
flat in float stageShade;
flat in float layerSoft;
flat in mat3 faceTone;
flat in vec4 shapeFrame;
flat in vec4 shapeExtent;
uniform int census;
uniform vec3 eye,rightDir,upDir,forwardDir;
uniform vec2 viewport;
uniform float focal;
uniform highp sampler2DArray cloud;
uniform vec2 splatStyle;
uniform highp sampler2D nearestSurface;
uniform highp sampler2D layerDepth;
uniform int cloudRows;
flat in vec4 counter;
in vec2 local;
in vec4 pigment;
layout(location=0) out vec4 pixel;
layout(location=1) out vec4 thickness;
${hook('fragmentDeclarations')}
void main(){
  if(countOnly){gl_FragDepth=.5;pixel=counter;thickness=vec4(0);return;}
  if(census==1){gl_FragDepth=.5;pixel=vec4(1.);thickness=vec4(0);return;}
  float r=dot(local,local),depth=viewDepth,cover=1.;
  vec3 tint=pigment.rgb;
  vec2 depthSlope=vec2(0);
  vec3 shapeHit=vec3(0);float faceValue=0.;
  if(!gaussOnly&&exact>2){
    // A hard shape: where the sight line enters the unit cube or sphere of the splat's frame.
    // "inside" is positive within the outline; its slope across the pixels tells how far.
    // The sun's rays (pass 6) are parallel: they start in the plane through the shape's centre.
    bool sun=pass==6;
    vec3 from=sun?rayDirection:rayOrigin,along=sun?-rayOrigin:rayDirection;
    vec3 weights;float inside;
    if(exact==3){
      vec3 side=mix(vec3(-1),vec3(1),step(0.,along)),d=side*max(abs(along),1e-9);
      vec3 t1=(-side-from)/d,t2=(side-from)/d;
      depth=max(t1.x,max(t1.y,t1.z));inside=min(t2.x,min(t2.y,t2.z))-depth;
      weights=vec3(equal(t1,vec3(depth)));
      faceValue=dot(shapeFrame.xyz,weights)/max(1.,weights.x+weights.y+weights.z);
    }else{
      float a=dot(along,along),b=dot(from,along);
      inside=b*b-a*(dot(from,from)-1.);
      depth=(-b-sqrt(max(inside,0.)))/a;
      weights=(from+depth*along)*shapeFrame.xyz;weights*=weights;
    }
    vec3 dx=dFdx(along),dy=dFdy(along),ox=dFdx(from),oy=dFdy(from);
    float margin=inside/max(1e-12,length(vec2(dFdx(inside),dFdy(inside))));
    depthSlope=vec2(dFdx(depth),dFdy(depth));
    if((!sun&&!(depth>0.))||margin<-1.5)discard;
    if(margin<1.5){
      // Near the outline: eight sight lines through the pixel.
      const vec2 taps[8]=vec2[8](vec2(.0625,-.1875),vec2(-.0625,.1875),vec2(.3125,.0625),vec2(-.1875,-.3125),
        vec2(-.3125,.3125),vec2(-.4375,-.0625),vec2(.1875,.4375),vec2(.4375,-.4375));
      float hits=0.;
      for(int i=0;i<8;i++){
        vec3 d=along+dx*taps[i].x+dy*taps[i].y,o=from+ox*taps[i].x+oy*taps[i].y;
        if(exact==3){
          vec3 side=mix(vec3(-1),vec3(1),step(0.,d));d=side*max(abs(d),1e-9);
          vec3 t1=(-side-o)/d,t2=(side-o)/d;
          float near=max(t1.x,max(t1.y,t1.z));
          if(near<=min(t2.x,min(t2.y,t2.z))&&(sun||near>0.))hits+=1.;
        }else{
          float a=dot(d,d),b=dot(o,d);
          if((sun||b<0.)&&b*b-a*(dot(o,o)-1.)>=0.)hits+=1.;
        }
      }
      if(hits<.5)discard;
      cover=hits*.125;
    }
    r=0.;
    shapeHit=(from+depth*along)*shapeExtent.xyz;
    tint*=faceTone*(weights/max(.000001,weights.x+weights.y+weights.z));
  }else if(exact>0){
    if(dot(rayOrigin,rayDirection)>=0.) discard;
    depth=-dot(rayOrigin,rayDirection)/dot(rayDirection,rayDirection);
    vec3 perp=cross(rayOrigin,rayDirection);
    r=dot(perp,perp)/dot(rayDirection,rayDirection);
  }
  if(r>7.84) discard;
${hook('fragmentClip')}
  if(exact==2&&pass==0){
${hook('surfaceCheck')}
  }
  float radial=exp(-.5*r);
  float alpha=radial*pigment.a;
  if(exact>2)alpha*=cover;
  if(opticalPath>0.){
    float extinction=-log(max(.002,1.-pigment.a));
    alpha=1.-exp(-extinction*opticalPath*radial);
  }
  if(pass!=1&&pass<4){
${hook('fragmentTint')}
  }
  gl_FragDepth=clamp(depth/2400.,0.,1.);
  thickness=vec4(0);
  if(pass==7){
    // The scene's surfaces hide the layer softly; the groups drawn before cover it as far as they
    // cover the pixel (engine/pipeline.js, layerDepthPass).
    vec3 scene=texelFetch(layerDepth,ivec2(gl_FragCoord.xy),0).rgb;
    alpha*=smoothstep(0.,layerSoft,scene.r-depth)*(1.-scene.b*smoothstep(0.,layerSoft,depth-scene.g));
  }
  if(pass==0||pass==7){
    pixel=vec4(tint*alpha,alpha);
    // Coverage-weighted depth for the ambient occlusion of the composite (second target of the stages).
    // Its third channel carries the sun shadow the splat leaves to the composite.
    thickness=vec4(depth*alpha,alpha,stageShade*alpha,alpha);
  }else if(pass==1||pass==4||pass==5){
    if(alpha<(exact>2?.5:pass==4?.23:.32))discard;
    if(pass==4&&exact<3){
${hook('groundDepth')}
    }
    float bias=pass==5?.16+.010*depth:pass==4?1.4+.065*depth:(.09+.004*depth)*(-log(alpha));
    // A hard shape that owns the pixel stands at its true depth.
    if(exact>2&&pass==1)bias=0.;
    gl_FragDepth=clamp((depth+bias)/2400.,0.,1.);
    pixel=vec4(0.,0.,0.,1.);
  }else if(pass==6){
    // Sun view: optical depth adds up (red), with its depth-weighted sum in hectometres
    // (green); alpha keeps the nearest depth of the denser part of a footprint (MIN blending).
    float along=exact>2?viewDepth+depth:viewDepth+dot(rayOrigin.xy,local);
    float tau=-log(max(.02,1.-alpha));
    pixel=vec4(tau,tau*along*.01,0.,alpha>.25?along:60000.);
  }else if(pass==2){
    ivec2 at=ivec2(gl_FragCoord.xy);
    float nearest=texelFetch(nearestSurface,at,0).r*2400.;
    if(!gaussOnly&&exact>2){
      // The nearest shape wins. One behind it keeps a share of the colour only within a pixel of the line
      // where its face crosses the nearest one: there the gap between the two closes at the
      // rate their slopes differ. The slope of the nearest surface is taken from the side
      // on which it is smoother, so that the outline of something in front does not count.
      float gap=depth-nearest-(.0005+.00015*depth),share=1.;
      if(gap>0.){
        float l=texelFetch(nearestSurface,at-ivec2(1,0),0).r*2400.,r1=texelFetch(nearestSurface,at+ivec2(1,0),0).r*2400.;
        float d=texelFetch(nearestSurface,at-ivec2(0,1),0).r*2400.,u=texelFetch(nearestSurface,at+ivec2(0,1),0).r*2400.;
        vec2 front=vec2(abs(r1-nearest)<abs(nearest-l)?r1-nearest:nearest-l,abs(u-nearest)<abs(nearest-d)?u-nearest:nearest-d);
        // Farther behind it counts only as opaque ground: behind another shape that changes
        // nothing, behind a soft splat it closes what that splat lets through.
        // A face seen all but edge-on changes its depth by metres from pixel to pixel: by that
        // rate alone it would show through a wall far in front of it, as a line at eye height
        // (table tops, shelves) or down the middle of the picture. No more than the slope of a
        // face at some 75 degrees to the sight line counts.
        share=max(.00001,1.-gap/max(.000001,min(length(depthSlope-front),4.*depth/focal)));
      }
      // A shape that owns the pixel is opaque; one that covers less, or is translucent, is
      // blended by its coverage in front of the owner.
      if(share>.001){
${hook('shapeTint')}
      }
      bool owner=cover>=.5&&pigment.a>=.999;
      float solid=owner?1.:min(alpha,.96);
      float weight=clamp(4./(1.+.04*max(nearest<2399.?nearest:depth,0.)),.08,4.)*3.25*share*(owner?1.:1./(1.-solid));
      pixel=vec4(tint,1.)*solid*weight;
      thickness.r=-log(max(.001,1.-solid));
      // The depth of the colour, by the colour's weight (hectometres): the composite hazes the
      // volume by it where no surface owns the pixel.
      thickness.b=.01*depth*pixel.a;
      if(census==2)pixel=vec4(1.);
      return;
    }
    // Depth changes the colour weight only. Scaling the coverage here would
    // reveal the background through an opaque surface wherever a soft foreground tail overlaps it.
    float tolerance=.042+.005*max(0.,nearest);
    float far=blendWeight<0.?0.:smoothstep(120.,250.,depth);
    float proximity=max(.00001,exp(-max(0.,depth-nearest)/tolerance));
    // A veil (smoke, flames: a negative blendWeight) weighs by its optical depth against the
    // surface it hangs in front of, wherever that lies: so it dims far woods as it dims near ground.
    // Beyond some 120 to 250 m every part of a surface but its faintest tail weighs as if it were
    // opaque (3.25): there the splats of a slope or a crown stand metres apart in depth, so where
    // one ends only the soft rim of the nearest is left in the pixel (the next one behind it lies
    // beyond the tolerance), and by its opacity alone the surfaces' weight fell to a fifth or less
    // there. A veil in front, whose share of the colour goes against that weight, then showed
    // the splats' outlines as pale scales (the forest of the volcano behind its steam) or the
    // crowns as white ghosts (trees under thin steam). Nearer, where the splats are small, the
    // surfaces keep weighing by their opacity.
    float rim=far*smoothstep(0.,.04,alpha)*3.25/max(alpha,.01);
    float weight=blendWeight<0.?-blendWeight*proximity*clamp(4./(1.+.04*max(nearest<2399.?nearest:depth,0.)),.08,4.)/(1.-min(alpha,.96))
      :proximity*clamp(4./(1.+.04*max(depth,0.)),.08,4.)*max(.25+3.*alpha*alpha,rim)*blendWeight;
    pixel=vec4(tint,1.)*alpha*weight;
    thickness.r=-log(max(.001,1.-alpha));
    thickness.b=.01*depth*pixel.a;
    // How much of the cover is veil: the composite keeps the haze of what lies far behind it off it.
    if(blendWeight<0.)thickness.g=thickness.r;
  }else{
    // Screen-door transparency on hardware without renderable floating point textures.
    float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+viewDepth*.031));
    if(alpha<=noise)discard;
    pixel=vec4(tint,1.);
  }
  if(census==2)pixel=vec4(1.);
}`;
  return {vertex,fragment};
}
