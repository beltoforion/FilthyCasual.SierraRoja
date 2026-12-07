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
//   exactness   may override `exact` (0 linear footprint, 1 ray-exact,
//               2 ray-exact with the surface check of the fragment hook)
//   light       colour passes only: fog, weather and lamps on `pigment`; may set
//               `blendWeight` (default 1), which scales the splat's share of the
//               colour in the volume against surfaces near it; may set `stageShade`
//               (0..1), the sun shadow the colour pass of a stage hands to the composite
// Fragment hooks:
//   fragmentDeclarations
//   fragmentClip  every pass: may discard a fragment of the footprint; sees depth
//   surfaceCheck  colour pass of exact==2 splats; may adjust `depth` or discard
//   groundDepth   ground depth pass; may adjust `depth` or discard
//
// Switches every program gets: pass (see passes) and countOnly.
// The far plane lies at 2400 world units.
//
// The sun view (pass 6) draws the splats orthographically into a light map
// (shadow-map.js): lightOrigin and the light axes place a splat, lightScale.x
// is map pixels per metre and lightScale.y the map size in pixels. Each
// fragment adds its optical depth and its depth along the light; content hooks
// still see the camera's eye. lightDetail is the least distance from the eye at
// which content should judge its detail levels in the sun view.
export const passes={colour:0,referenceDepth:1,accumulation:2,opaque:3,groundDepth:4,surfaceDepth:5,sunView:6};

// Bins of the splat counter. A half-float bin counts exactly to 2048, so
// this many bins count 16.7 million splats per category without saturating.
export const countBins=8192;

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
${hook('source')}
  s.xyz*=splatStyle.y;p.w*=splatStyle.x;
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
  if(coverageThroughPath)opticalPath*=kernelCoverage;
  else p.w*=kernelCoverage;
  // A depth pass keeps a fragment only where the Gaussian reaches its opacity
  // threshold. Bound the quad to that core instead of the full 2.8 sigma tail.
  float reach=2.8;
  if(pass==6)reach=min(2.8,sqrt(2.*log(max(1.0001,p.w/.004))));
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
  if(pass==6)gl_Position=vec4((lightPlace.xy*lightScale.x+offset)*2./lightScale.y,0,1);
  // Near a broad ellipsoid the linear projection can extend across the horizon.
  // Bound its perspective silhouette, then evaluate its density along the actual ray.
  exact=z<14.*max(s.x,max(s.y,s.z))?1:0;
${hook('exactness')}
  if(pass==6)exact=0;
  rayDirection=vec3(0);rayOrigin=vec3(0);
  if(pass==6){
    // Depth along the light across the footprint: the conditional mean of the
    // Gaussian for each map position, per unit of the Cholesky coordinates.
    vec3 c=vec3(dot(lightForward,ax),dot(lightForward,ay),dot(lightForward,az));
    vec2 cross2=vec2(dot(c,a),dot(c,b));
    vec2 g=vec2(yy*cross2.x-xy*cross2.y,xx*cross2.y-xy*cross2.x)/max(.000001,xx*yy-xy*xy);
    rayOrigin=vec3(l*g.x+m*g.y,sqrt(max(.09,yy-m*m))*g.y,0.);
  }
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
uniform vec3 eye,rightDir,upDir,forwardDir;
uniform vec2 viewport;
uniform float focal;
uniform highp sampler2DArray cloud;
uniform vec2 splatStyle;
uniform highp sampler2D nearestSurface;
uniform int cloudRows;
flat in vec4 counter;
in vec2 local;
in vec4 pigment;
layout(location=0) out vec4 pixel;
layout(location=1) out vec4 thickness;
${hook('fragmentDeclarations')}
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
${hook('fragmentClip')}
  if(exact==2&&pass==0){
${hook('surfaceCheck')}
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
    // Coverage-weighted depth for the ambient occlusion of the composite (second target of the stages).
    // Its third channel carries the sun shadow the splat leaves to the composite.
    thickness=vec4(depth*alpha,alpha,stageShade*alpha,alpha);
  }else if(pass==1||pass==4||pass==5){
    if(alpha<(pass==4?.23:.32))discard;
    if(pass==4){
${hook('groundDepth')}
    }
    float bias=pass==5?.16+.010*depth:pass==4?1.4+.065*depth:(.09+.004*depth)*(-log(alpha));
    gl_FragDepth=clamp((depth+bias)/2400.,0.,1.);
    pixel=vec4(0.,0.,0.,1.);
  }else if(pass==6){
    // Sun view: optical depth adds up (red), with its depth-weighted sum in hectometres
    // (green); alpha keeps the nearest depth of the denser part of a footprint (MIN blending).
    float along=viewDepth+dot(rayOrigin.xy,local);
    float tau=-log(max(.02,1.-alpha));
    pixel=vec4(tau,tau*along*.01,0.,alpha>.25?along:60000.);
  }else if(pass==2){
    float nearest=texelFetch(nearestSurface,ivec2(gl_FragCoord.xy),0).r*2400.;
    // Depth changes the colour weight only. Scaling the coverage here would
    // reveal the background through an opaque surface wherever a soft foreground tail overlaps it.
    float tolerance=.042+.005*max(0.,nearest);
    float proximity=max(.00001,exp(-max(0.,depth-nearest)/tolerance));
    float weight=proximity*clamp(4./(1.+.04*max(depth,0.)),.08,4.)*(.25+3.*alpha*alpha)*blendWeight;
    pixel=vec4(pigment.rgb,1.)*alpha*weight;
    thickness.r=-log(max(.001,1.-alpha));
  }else{
    // Screen-door transparency on hardware without renderable floating point textures.
    float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+viewDepth*.031));
    if(alpha<=noise)discard;
    pixel=vec4(pigment.rgb,1.);
  }
}`;
  return {vertex,fragment};
}
