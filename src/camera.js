const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));

// Eye, look target and field of view for the chase (0), orbit (1) and hood (2) cameras.
export function cameraTarget({vehicle,mode,follow,radius,spawn,route}){
  // boat: the boat's share in the vehicle's shape (boat.js). Afloat the chase camera keeps
  // further back and higher and takes only part of the hull's pitching; the hood camera
  // is the helmsman's eye: on the wheel's side, 1.05 m above the sole, looking down a little,
  // so the wheel's rim and the top of the windscreen lie in the lower part of the picture.
  const v=vehicle,boat=v.boat??0;
  let eye,target,fov=.86;
  if(mode===1){
    const a=.87+v.angle,r=Math.cos(.26)*radius;
    eye=[v.x+Math.sin(a)*r,v.y-Math.cos(a)*r,.78+Math.sin(.26)*radius];
    target=[v.x,v.y,.83];
  }else if(mode===2){
    const s=Math.sin(v.angle),c=Math.cos(v.angle);
    const frame=spawn.framedView?clamp(1-Math.hypot(v.x-spawn.x,v.y-spawn.y)/10,0,1):0;
    const eyeHeight=1.43+.57*frame,lookHeight=1.09+frame*(2+19.12*Math.tan(6*Math.PI/180)-1.09);
    const ahead=.88-1.18*boat,left=.39*boat;
    eye=[v.x+s*ahead-c*left,v.y+c*ahead+s*left,eyeHeight+.17*boat];target=[v.x+s*20-c*left,v.y+c*20+s*left,lookHeight-2.90*boat];
    fov=1.04+(47*Math.PI/180-1.04)*frame+.11*boat;
  }else{
    const c=Math.cos(follow),s=Math.sin(follow),motion=Math.min(Math.abs(v.speed)/12,1);
    // While the car becomes the boat (or the boat the car) the camera rises and swings out
    // to the side, so the tail of the car does not hide the change that runs towards it.
    const change=Math.sin(Math.PI*boat);
    const side=2.95*(1-.82*motion)+2.6*change,back=5.65+motion*1.35+1.5*boat;
    eye=[v.x+c*side-s*back,v.y-s*side-c*back,2.0+motion*.84+.55*boat+.7*change];
    target=[v.x+s*1.25,v.y+c*1.25,1.10+motion*.08];
  }
  eye[2]+=v.z;
  target[2]+=v.z;
  if(mode!==1){
    const along=(x,y)=>(x-v.x)*Math.sin(v.angle)+(y-v.y)*Math.cos(v.angle);
    const pitch=Math.tan(v.pitch)*(1-.65*boat);
    eye[2]+=along(eye[0],eye[1])*pitch;
    target[2]+=along(target[0],target[1])*pitch;
  }
  eye[2]=Math.max(eye[2],route.surface(eye[0],eye[1])+.25);
  // Never under the water the boat floats on.
  if(boat>0&&mode!==2)eye[2]=Math.max(eye[2],v.z+.95);
  return {eye,target,fov};
}

export function cameraFrame(eye,target,fov,portrait){
  if(portrait)fov+=.28;
  const dir=target.map((n,i)=>n-eye[i]),len=Math.hypot(...dir),forward=dir.map(n=>n/len);
  const horiz=Math.hypot(forward[0],forward[1]);
  const right=[forward[1]/horiz,-forward[0]/horiz,0];
  const up=[-forward[0]*forward[2]/horiz,-forward[1]*forward[2]/horiz,horiz];
  return {eye,forward,right,up,fov};
}
