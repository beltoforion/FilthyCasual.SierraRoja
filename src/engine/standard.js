// Standard content hooks for games that bring no GLSL of their own:
// stored splats, sunlight with a constant ambient term, and distance fog.
// Combine them with spread syntax and override single hooks as needed.
//
// Splat types understood by these hooks (the `type` given to packSplat):
export const types={world:0,backdrop:2};   // backdrop: placed around the eye, never fogged or lit

export const standardHooks={
  vertexDeclarations:`
uniform vec3 sunDirection, sunColour, ambientColour, fogColour;
uniform float fogDensity;`,
  // Every instance is one stored splat.
  source:`  fetchSplat(firstSplat+instance,p,s,q,surface);
  color=surface.rgb;
  viewCentred=s.w==2.;`,
  // Lambert term on the splat's flat side, turned towards the viewer.
  shade:`  if(!viewCentred){
    vec3 normal=worldDir(rotateQ(vec3(0,0,1),q),rigid);
    if(dot(normal,delta)>0.)normal=-normal;
    color*=ambientColour+sunColour*max(0.,dot(normal,sunDirection));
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
