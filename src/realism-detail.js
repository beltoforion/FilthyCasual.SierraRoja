// contentDetail controls leaf backlighting (x) and variation between plant instances (y).
export const contentDetailShader=`
uniform vec2 contentDetail;
float detailHash(vec3 p){
  p=fract(p*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yxz+33.33);
  return fract((p.x+p.y)*p.z);
}
bool foliageMaterial(int m){
  return m==M_leafSpray||m==M_coniferMass||(m>=M_pineCrown&&m<=M_oliveCrown)||m==M_foliageMass||m==M_nearFoliage;
}
// Leaf and needle materials include the distant crown proxies. Some older
// models also use plain, leaf-coloured strokes for shoots and palm fronds.
// Classify the original pigment before fire, weather or ash has tinted it.
bool treeLeaf(int m,vec3 pigment){
  if(m==M_shrubBranch||foliageMaterial(m)||(m>=M_cornCrown&&m<=M_cornDetail))return true;
  if(m!=M_plain)return false;
  bool green=pigment.g>pigment.r*1.02&&pigment.g>pigment.b;
  bool pink=pigment.r>.6&&pigment.b>pigment.g*1.05;
  return green||pink;
}
// One tree or plant of a template, made a little different from its siblings:
// its own tint (vigour, season), a wider or narrower and lopsided crown, and a
// slight lean. p and q are in the template's frame, already scaled by size.
void instanceVariety(inout vec4 p,inout vec4 q,inout vec3 color,vec3 origin,float size,bool tree,float material){
  if(contentDetail.y<.5)return;
  vec3 h=vec3(detailHash(origin*1.37+.31),detailHash(origin.yzx*2.11+7.13),detailHash(origin.zxy*.73+3.37))-.5;
  float turn=6.2831853*detailHash(origin*3.71+11.7);
  bool leaf=foliageMaterial(int(material));
  // Green leaves: yellower or bluer green and a little lighter or darker. Blossom and
  // autumn leaves only lighter or darker, so they keep their hue; wood and stone barely.
  bool green=color.g>color.r&&color.g>=color.b;
  color*=leaf?(green?vec3(1.+.15*h.x+.05*h.z,1.+.04*h.y+.05*h.z,1.-.17*h.x+.03*h.z):vec3(1.+.08*h.z)):vec3(1.+.035*h.x,1.,1.-.035*h.x);
  if(!tree)return;
  // Templates of trees are modelled 10 m tall; the crown starts somewhere above a quarter of that.
  float height=10.*size,crown=smoothstep(.22*height,.55*height,p.z);
  vec2 dir=vec2(cos(turn),sin(turn));
  float along=dot(p.xy,dir);
  // Lopsided towards the light of its clearing, and wider or narrower overall.
  p.xy+=crown*(dir*along*.24*h.y+p.xy*.16*h.z+dir*.035*height*h.x);
  // A lean of up to three degrees about the foot.
  float angle=.10*h.x+.03*sign(h.x);
  vec3 axis=vec3(-dir.y,dir.x,0.);
  vec4 t=vec4(cos(angle*.5),sin(angle*.5)*axis);
  p.xyz=rotateQ(p.xyz,t);
  q=vec4(t.x*q.x-dot(t.yzw,q.yzw),t.x*q.yzw+q.x*t.yzw+cross(t.yzw,q.yzw));
}
// Light through leaves, for any light model:
//   leafTranslucency(toSplat, sun, far) is the share (0..1) of the direct sun that a
//   leaf lets through towards the eye: high when the eye looks towards the sun past
//   the leaf, lower on far crowns (thick masses, only their rims let light through)
//   and with a low sun. It does not include the sun's strength or colour.
//   leafGlow(albedo) is the colour that light takes on in the leaf: its own hue,
//   brighter and warmer (yellow-green for green leaves, warm pink for blossom).
// A light model adds sunColour*sunPower*leafTranslucency(...)*leafGlow(albedo) to the
// leaf's direct light.
float leafTranslucency(vec3 toSplat,vec3 sun,float far){
  float behind=pow(max(0.,dot(normalize(toSplat),sun)),5.);
  float thin=mix(1.,.35,smoothstep(40.,170.,far))*smoothstep(.02,.15,sun.z);
  return behind*thin;
}
vec3 leafGlow(vec3 albedo){
  vec3 hue=albedo/max(.02,max(albedo.r,max(albedo.g,albedo.b)));
  return .13*(.6*hue+.4*vec3(1.,1.,.3));
}
`;
