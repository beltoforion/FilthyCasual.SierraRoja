// The splat record in GPU memory and the conversion from authored splats.
//
// Authored splat (15 floats): centre x,y,z; half axes sx,sy,sz; colour r,g,b;
// yaw about the vertical; opacity; layer; ground gradient gx,gy; material.
// Stored record (16 floats, four texels):
//   centre.xyz, opacity | half axes.xyz, type | rotation quaternion (w,x,y,z) | colour.rgb, material
export const sourceFloats=15,recordFloats=16;
// A box: a splat drawn as the opaque, hard-edged cuboid of exactly its three half axes
// (splat-shader.js, "Hard shapes"). In a stored record its type is boxType. An authored
// splat is a box when its opacity is boxOpacity (cloud.js box); packSplat turns that into
// the type and full opacity, for splats of the plain type 0 (land, models, facades).
export const boxType=16,boxOpacity=2;
export const isBox=(source,n)=>source[sourceFloats*n+10]>=1.5;

// Writes authored splat n of `source` as record i of `records`. The gradient
// tilts the splat's vertical axis onto the slope before the yaw is applied.
export function packSplat(records,i,source,n,type,material=source[sourceFloats*n+14]){
  const k=sourceFloats*n,j=recordFloats*i;
  records[j]=source[k];records[j+1]=source[k+1];records[j+2]=source[k+2];records[j+3]=source[k+10];
  records[j+4]=source[k+3];records[j+5]=source[k+4];records[j+6]=source[k+5];records[j+7]=type;
  const gx=source[k+12],gy=source[k+13],a=source[k+9]*.5,cs=Math.cos(a),sn=Math.sin(a);
  const len=Math.hypot(gx,gy,1),qw=Math.sqrt((1+1/len)*.5),qx=gy/(len*2*qw),qy=-gx/(len*2*qw);
  records[j+8]=qw*cs;records[j+9]=qx*cs+qy*sn;records[j+10]=qy*cs-qx*sn;records[j+11]=qw*sn;
  records[j+12]=source[k+6];records[j+13]=source[k+7];records[j+14]=source[k+8];
  records[j+15]=material;
  if(source[k+10]>=1.5){records[j+3]=1;if(type===0)records[j+7]=boxType}
}

// Writes record i directly. rotation is a unit quaternion (w,x,y,z) that turns
// the splat's local axes into the world; see towards() for a common case.
export function writeSplat(records,i,{position,axes,rotation=[1,0,0,0],colour,opacity=1,type=0,material=0}){
  records.set([...position,opacity,...axes,type,...rotation,...colour,material],recordFloats*i);
}
// The rotation that turns the local Z axis onto the unit vector n.
export function towards(n){
  const w=1+n[2];
  if(w<1e-6)return [0,1,0,0];
  const length=Math.hypot(w,n[1],n[0]);
  return [w/length,-n[1]/length,n[0]/length,0];
}
