// Pick nearby beam sources once per frame. The GPU reads the same full pose
// matrices that position their model splats, including pitch and brake state.
export function nearbyTrafficLights(cars,eye,indices,distances){
  indices.fill(-1);distances.fill(84*84);
  for(let i=0;i<cars.length;i++){
    const dx=cars[i].x-eye[0],dy=cars[i].y-eye[1],d=dx*dx+dy*dy;
    if(d>=distances[3])continue;
    let j=3;
    while(j>0&&d<distances[j-1]){
      indices[j]=indices[j-1];distances[j]=distances[j-1];j--;
    }
    indices[j]=i;distances[j]=d;
  }
}

export const vehicleLightShader=`
uniform vec4 nearbyLightCars;
vec3 tailReflection(vec3 local,float brake,float lampsOn,float halfWidth,float end,float lampHeight){
  float back=-local.y-end;
  if(back<-.30||back>7.5||abs(local.x)>4.)return vec3(0);
  float d=max(.03,back),spread=.26+.36*d;
  vec2 sides=(local.x-vec2(-halfWidth,halfWidth))/spread;
  // Red lenses illuminate a broad, short area behind each corner. Pitch
  // and body roll move these pools with their physical mounting points.
  float below=(lampHeight-local.z)/max(.3,d);
  float ground=smoothstep(-.05,.15,below)*(1.-smoothstep(3.,7.,below));
  float fall=dot(exp(-1.25*sides*sides),vec2(1))*exp(-d/(1.55+brake*.67));
  return vec3(1.,.026,.008)*(.24*lampsOn+.69*brake)*fall*ground*smoothstep(-.30,.12,back);
}
vec3 trafficReflection(vec3 local,float brake){
  vec3 rear=tailReflection(local,brake,1.,.61,2.035,.70);
  float forward=local.y-2.04;
  if(forward<.1||forward>33.||abs(local.x)>9.)return rear;
  float width=.26+.18*forward;
  vec2 side=(local.x-vec2(-.61,.61))/width;
  float slope=(local.z-.70)/forward;
  float cutoff=(1.-smoothstep(-.008,.065,slope))*smoothstep(-2.2,-.12,slope);
  // Closest road gets most of the light; a shallow lower beam reaches ahead.
  cutoff=max(cutoff,.70*(1.-smoothstep(-.015,.043,slope))*smoothstep(-.45,-.06,slope));
  float beam=dot(exp(-side*side),vec2(1))*cutoff*exp(-forward/21.)*(1.-smoothstep(25.,33.,forward));
  return rear+vec3(.88,.93,1.)*.61*beam;
}
vec3 roadVehicleLight(vec3 world){
  vec3 light=vec3(0);
  vec3 playerDelta=world-carPos;
  if(dot(playerDelta.xy,playerDelta.xy)<100.)
    light=tailReflection(transpose(bodyFrame)*playerDelta,lamps.y,max(lamps.x,float(night)),.55,2.14,.623);
  for(int i=0;i<4;i++){
    int npc=int(nearbyLightCars[i]);if(npc<0)break;
    mat4 pose=trafficPose[npc];vec3 delta=world-pose[3].xyz;
    if(dot(delta.xy,delta.xy)<1296.)light+=trafficReflection(transpose(mat3(pose))*delta,pose[3].w);
  }
  return light;
}
`;
