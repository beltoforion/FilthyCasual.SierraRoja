// A camera looking from eye to target with the world's Z axis pointing up.
// Returns the frame the renderer expects: {eye,forward,right,up,fov}; fov is
// the vertical field of view in radians.
export function lookAt(eye,target,fov){
  const dir=target.map((n,i)=>n-eye[i]),len=Math.hypot(...dir),forward=dir.map(n=>n/len);
  const horiz=Math.hypot(forward[0],forward[1]);
  const right=[forward[1]/horiz,-forward[0]/horiz,0];
  const up=[-forward[0]*forward[2]/horiz,-forward[1]*forward[2]/horiz,horiz];
  return {eye,forward,right,up,fov};
}
