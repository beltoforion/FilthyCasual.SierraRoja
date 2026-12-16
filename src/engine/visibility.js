// Only the bounds of whole groups reach the CPU frame loop. The GPU projects and
// culls each individual Gaussian and resolves visibility at each covered pixel.
//
// cam: {eye,forward,right,up}; hf, vf: tangents of the half field of view.
// range limits the horizontal distance of the sphere's surface from the eye.
export function sphereVisible(cam,hf,vf,x,y,z,r,range=Infinity){
  const dx=x-cam.eye[0],dy=y-cam.eye[1],dz=z-cam.eye[2];
  if(dx*dx+dy*dy>=(range+r)**2)return false;
  const depth=dx*cam.forward[0]+dy*cam.forward[1]+dz*cam.forward[2];
  return depth+r>.13&&
    Math.abs(dx*cam.right[0]+dy*cam.right[1])<=depth*hf+r*Math.sqrt(1+hf*hf)&&
    Math.abs(dx*cam.up[0]+dy*cam.up[1]+dz*cam.up[2])<=depth*vf+r*Math.sqrt(1+vf*vf);
}
