// Lighting and surface detail for boxes modeled directly in the scene.
export const primitiveModes=['gauss','off'];
export const primitiveShader={
  declarations:`
vec3 boxFacing=vec3(0,0,1);
// Which of boxNormals' three faces boxFacing is (boxTones reuses its light).
int boxChief=2;
// The light on a face with normal n, as the light hook lights a splat.
vec3 faceLight(vec3 n,float wrap,bool dark){
  if(litSwitch.x<.5)return vec3(.62+.30*max(0.,dot(n,normalize(sunDirection)))*(1.-sunShadow)+.08*n.z);
  return dark?nightLight(n):lightOn(n,wrap);
}
// The normals of a box's three faces that look towards the eye.
mat3 boxNormals(vec3 ax,vec3 ay,vec3 az,vec3 toEye){
  vec3 n0=normalize(ax),n1=normalize(ay),n2=normalize(az);
  return mat3(dot(n0,toEye)<0.?-n0:n0,dot(n1,toEye)<0.?-n1:n1,dot(n2,toEye)<0.?-n2:n2);
}
mat3 boxTones(mat3 n,int chief,bool dark){
  vec3 light[3];
  for(int i=0;i<3;i++)light[i]=faceLight(n[i],0.,dark);
  vec3 base=max(light[chief],vec3(.0001)),curve=vec3(dark||litSwitch.x<.5?1.:1./2.2);
  mat3 tone;
  for(int i=0;i<3;i++)tone[i]=clamp(pow(light[i]/base,curve),.3,3.);
  return tone;
}
`,
  shape:`  if(box){
    // The face that shows the most: by its angle to the eye and its size.
    mat3 n=boxNormals(ax,ay,az,-delta);
    vec3 lens=vec3(length(ax),length(ay),length(az));
    vec3 seen=vec3(dot(n[0],-delta),dot(n[1],-delta),dot(n[2],-delta))*lens.yzx*lens.zxy;
    boxChief=seen.x>=seen.y&&seen.x>=seen.z?0:seen.y>=seen.z?1:2;
    boxFacing=n[boxChief];
    if(surfaceType==M_riftWall||surfaceType==M_solidRock)shapeExtent.w=3.;
  }
`,
  fragmentDeclarations:`
// A box's faces are not one flat colour: stains a few hand-widths across and a finer grain,
// fixed to the box, each fading out before it gets smaller than a few pixels (size of one).
float boxHash(vec3 v){return fract(sin(dot(v,vec3(12.9898,78.233,37.719)))*43758.5453);}
float boxNoise(vec3 v){
  vec3 i=floor(v),f=v-i;f=f*f*(3.-2.*f);
  return mix(mix(mix(boxHash(i),boxHash(i+vec3(1,0,0)),f.x),mix(boxHash(i+vec3(0,1,0)),boxHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(boxHash(i+vec3(0,0,1)),boxHash(i+vec3(1,0,1)),f.x),mix(boxHash(i+vec3(0,1,1)),boxHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
// Cross joints and fluting follow each column, including on its cap.
float basaltGrain(vec3 hit,vec3 extent,float pixel){
  vec3 p=hit+extent*9.3;
  float coarse=boxNoise(p*vec3(3.,3.,.46));
  float chips=boxNoise(p*8.);
  float joint=abs(fract(p.z*.73+.22*coarse+.07*chips)-.5);
  float detail=1.-smoothstep(.06,.36,pixel);
  float crack=1.-smoothstep(.008,.05,joint);
  return .73+1.1*coarse+detail*(.84*(chips-.5)-.68*crack);
}
`,
  shapeTint:`      if(shapeExtent.w==3.)tint*=basaltGrain(shapeHit,shapeExtent.xyz,depth/focal);`,
};
