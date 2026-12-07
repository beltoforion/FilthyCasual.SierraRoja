// Vehicle coordinates in metres: +X right, +Y forward, +Z upward.
export const wheelRadius=.364;
export const wheelbase=2.60;
export const wheelLayout=[
  {name:'front-left', pivot:[-.905,1.31,wheelRadius],steers:true},
  {name:'front-right',pivot:[ .905,1.31,wheelRadius],steers:true},
  {name:'rear-left',  pivot:[-.905,-1.29,wheelRadius],steers:false},
  {name:'rear-right', pivot:[ .905,-1.29,wheelRadius],steers:false}
];

export function newWheelState(){
  return {steering:new Float64Array(4),rotation:new Float64Array(4)};
}

// Project each hub's rigid-body displacement onto its own rolling direction.
// Both front wheels point towards the same turn centre (Ackermann geometry).
export function advanceWheels(state,forward,sideways,yaw,curvature,lockRear=false){
  for(let i=0;i<wheelLayout.length;i++){
    const {pivot:[x,y],steers}=wheelLayout[i];
    const angle=steers?Math.atan2(wheelbase*curvature,1-x*curvature):0;
    state.steering[i]=angle;
    if(lockRear&&!steers)continue;
    const travel=(forward-x*yaw)*Math.cos(angle)+(sideways+y*yaw)*Math.sin(angle);
    state.rotation[i]=(state.rotation[i]+travel/wheelRadius)%(2*Math.PI);
  }
}

// Column-major hub rotations, followed by the hub centres in the last column.
// The hub centre is the centre of rotation and never moves; the spring travel
// (state.travel, metres, up into the arch) rides in the last element instead.
// The GPU applies the transforms to both the centres and covariance axes.
// `pivots` (optional) moves the hubs, e.g. to the sports car's wheelbase.
export function writeWheelPoses(out,state,pivots=null){
  for(let i=0;i<wheelLayout.length;i++){
    const a=state?.steering[i]??0,b=state?.rotation[i]??0;
    const s=Math.sin(a),c=Math.cos(a),r=Math.sin(b),q=Math.cos(b);
    const [x,y,z]=pivots?.[i]??wheelLayout[i].pivot,travel=state?.travel?.[i]??0;
    out.set([c,-s,0,0,s*q,c*q,-r,0,s*r,c*r,q,0,x,y,z,travel],16*i);
  }
}
