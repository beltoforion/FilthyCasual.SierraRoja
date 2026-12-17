// Keep the linear splat range intact. The last metre of the depth buffer
// orders distant terrain and water, whose actual distances travel in thickness.
export const surfaceDepthShader=`
float surfaceDepth(float d){
  return (d<2399.?d:2400.-2399./d)/2400.;
}
`;
