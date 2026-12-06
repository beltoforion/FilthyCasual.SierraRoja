// Selection of simplified shadow volumes for the shader's limited list.
//
// A caster is {x,y,z,h,rx,ry}: a base point, a height and two horizontal radii.
// Casters are ranked by the size of their shadow, its distance from the eye
// and whether it falls in front of the camera, including casters outside the view.
// Sorts `casters` in place, sets `score` on all and `weight` (1 = full, towards
// 0 for the weakest kept ones, so a caster fades instead of popping) on the
// first `limit`. Returns how many to use.
export function rankShadowCasters(casters,cam,sun,limit){
  const [sx,sy,sz]=sun;
  for(const f of casters){
    const ox=f.x-cam.eye[0],oy=f.y-cam.eye[1];
    const dx=-sx*f.h/sz,dy=-sy*f.h/sz;
    const t=Math.max(0,Math.min(1,-(ox*dx+oy*dy)/Math.max(.0001,dx*dx+dy*dy)));
    const x=ox+t*dx,y=oy+t*dy,r=Math.max(f.rx,f.ry),d=Math.hypot(x,y);
    const front=(x*cam.forward[0]+y*cam.forward[1])/Math.max(1,d);
    f.score=(r+.47*f.h)*(.79+.21*front)/Math.max(8,d-r);
  }
  casters.sort((a,b)=>b.score-a.score);
  const count=Math.min(limit,casters.length),cut=casters[count]?.score??0;
  for(let i=0;i<count;i++)casters[i].weight=Math.min(1,(casters[i].score-cut)/Math.max(.00001,.26*cut));
  return count;
}
