// Standard Gaussian-splat PLY attributes (SH degree 0). The additional part_id
// and header comments describe the four wheel joints in the model's rest pose.
export function exportRallyPly(car){
  const attributes=['x','y','z','f_dc_0','f_dc_1','f_dc_2','opacity',
    'scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3'];
  const d=car.data,visible=i=>d[15*i+14]!==3&&d[15*i+14]!==4;
  let count=0;
  for(let i=0;i<car.count;i++)if(visible(i))count++;
  const header=['ply','format binary_little_endian 1.0','comment metres; X right, Y forward, Z up',
    'comment part 0 body',...car.wheels.map((w,i)=>
      'comment part '+(i+1)+' '+w.name+' pivot '+w.pivot.join(' ')+' roll_axis -1 0 0'+(w.steers?' steer_axis 0 0 -1':'')),
    'element vertex '+count,...attributes.map(k=>'property float '+k),'property uchar part_id','end_header',''].join('\n');
  const stride=4*attributes.length+1,buffer=new ArrayBuffer(count*stride),view=new DataView(buffer);
  let offset=0,part=0;
  for(let i=0;i<car.count;i++){
    if(part<car.wheels.length&&i===car.wheels[part].first)part++;
    if(!visible(i))continue;
    const k=15*i,gx=d[k+12],gy=d[k+13],len=Math.hypot(gx,gy,1);
    const w=Math.sqrt((1+1/len)*.5),qx=gy/(2*w*len),qy=-gx/(2*w*len);
    const a=d[k+9]*.5,c=Math.cos(a),s=Math.sin(a);
    const op=Math.min(.99999,Math.max(.00001,d[k+10]));
    const row=[d[k],d[k+1],d[k+2],(d[k+6]-.5)/.28209479,(d[k+7]-.5)/.28209479,
      (d[k+8]-.5)/.28209479,Math.log(op/(1-op)),Math.log(d[k+3]),Math.log(d[k+4]),
      Math.log(d[k+5]),w*c,qx*c+qy*s,qy*c-qx*s,w*s];
    for(let n=0;n<row.length;n++)view.setFloat32(offset+4*n,row[n],true);
    view.setUint8(offset+4*row.length,part);offset+=stride;
  }
  return new Blob([header,buffer],{type:'application/octet-stream'});
}
