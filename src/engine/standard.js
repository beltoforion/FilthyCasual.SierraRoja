// Standard content hooks for games that bring no GLSL of their own: stored
// splats, moving groups, sunlight with a constant ambient term, point and spot
// lights, and distance fog. Combine them with spread syntax and override
// single hooks as needed.
//
// Splat types understood by these hooks (the `type` given to packSplat/writeSplat):
export const types={
  world:0,
  backdrop:2,              // placed around the eye, never fogged or lit
  group:n=>16+n,           // follows pose batchGroup+n of the pose table (see groups.js)
};
// Materials understood by these hooks:
export const materials={lit:0,glow:1};   // glow: shows its own colour, unlit

export const standardHooks={
  vertexDeclarations:`
uniform vec3 sunDirection, sunColour, ambientColour, fogColour;
uniform float fogDensity;
uniform int lightCount;
uniform vec4 lightPosition[8];   // xyz, reach
uniform vec3 lightColour[8];
uniform vec4 lightCone[8];       // spot axis, cosine of the half angle (-1: point light)
uniform int firstPose, batchGroup;`,
  // Every instance is one stored splat; grouped splats take their group's pose.
  source:`  fetchSplat(firstSplat+instance,p,s,q,surface);
  color=surface.rgb;
  viewCentred=s.w==2.;
  if(s.w>=16.){
    int k=firstPose+2*(batchGroup+int(s.w)-16);
    ivec3 uv=ivec3(k%2048,(k/2048)%cloudRows,k/2048/cloudRows);
    vec4 placement=texelFetch(cloud,uv,0),turn=texelFetch(cloud,uv+ivec3(1,0,0),0);
    orientation=mat3(rotateQ(vec3(1,0,0),turn),rotateQ(vec3(0,1,0),turn),rotateQ(vec3(0,0,1),turn));
    origin=placement.xyz;rigid=true;
    p.xyz*=placement.w;s.xyz*=placement.w;
  }`,
  // Lambert term on the splat's flat side, turned towards the viewer.
  shade:`  if(!viewCentred&&surfaceType!=1){
    vec3 normal=normalize(worldDir(rotateQ(vec3(0,0,1),q),rigid));
    if(dot(normal,delta)>0.)normal=-normal;
    vec3 lit=ambientColour+sunColour*max(0.,dot(normal,sunDirection));
    for(int i=0;i<lightCount;i++){
      vec3 toLight=lightPosition[i].xyz-world;
      float d2=dot(toLight,toLight),reach=lightPosition[i].w;
      vec3 l=toLight*inversesqrt(max(d2,.000001));
      float fade=max(0.,1.-d2/(reach*reach));
      float edge=lightCone[i].w;
      float cone=smoothstep(edge,edge+.08*(1.-edge)+.0001,dot(-l,lightCone[i].xyz));
      lit+=lightColour[i]*fade*fade*cone*max(0.,dot(normal,l));
    }
    color*=lit;
  }`,
  light:`  if(!viewCentred)pigment.rgb=mix(pigment.rgb,fogColour,1.-exp(-fogDensity*max(0.,z)));`,
};

// Sets the uniforms of the standard hooks. sun: unit vector towards the light.
export function setEnvironment(shader,{sun,sunColour=[1,1,1],ambient=[.25,.25,.25],fogColour=[0,0,0],fogDensity=0}){
  shader.uniform3f('sunDirection',...sun);
  shader.uniform3f('sunColour',...sunColour);
  shader.uniform3f('ambientColour',...ambient);
  shader.uniform3f('fogColour',...fogColour);
  shader.uniform1f('fogDensity',fogDensity);
}
