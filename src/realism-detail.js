// Shader parts for richer content (realism review, items 4, 8 and 10):
//  - instanceVariety: every tree and plant differs from the others of its
//    template in colour, crown shape and lean (source hook).
//  - surfaceDetail: per-splat variation and material detail from world-space
//    noise: rock strata and cracks, lichen, bark furrows, grass and soil
//    mottling, plaster stains, roof tiles and asphalt patches (light hook).
//  - leafBacklight: thin leaves lit from behind glow yellow-green. It is a
//    separate factor that a light model multiplies into the sun's share.
// Everything depends on world place only, so nothing swims or flickers, and
// the cost is a fixed handful of ALU per splat vertex.
//
// Switches (uniform contentDetail): x leaf backlight, y instance variety.
// The per-splat variation and material detail follow settings.realism.variation.

export const contentDetailShader=`
uniform vec2 contentDetail;
float detailHash(vec3 p){
  p=fract(p*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yxz+33.33);
  return fract((p.x+p.y)*p.z);
}
float detailNoise(vec3 x){
  vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(detailHash(i),detailHash(i+vec3(1,0,0)),f.x),mix(detailHash(i+vec3(0,1,0)),detailHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(detailHash(i+vec3(0,0,1)),detailHash(i+vec3(1,0,1)),f.x),mix(detailHash(i+vec3(0,1,1)),detailHash(i+vec3(1,1,1)),f.x),f.y),f.z);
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
bool rockMaterial(int m){
  return m==M_solidRock||m==M_mesaFar||m==M_sandstoneDetail||m==M_graniteDetail||m==M_valleyTerrain;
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
// leaf's direct light. Until there is one, leafBacklight() applies it as a factor.
float leafTranslucency(vec3 toSplat,vec3 sun,float far){
  float behind=pow(max(0.,dot(normalize(toSplat),sun)),5.);
  float thin=mix(1.,.35,smoothstep(40.,170.,far))*smoothstep(.02,.15,sun.z);
  return behind*thin;
}
vec3 leafGlow(vec3 albedo){
  vec3 hue=albedo/max(.02,max(albedo.r,max(albedo.g,albedo.b)));
  return .13*(.6*hue+.4*vec3(1.,1.,.3));
}
// The factor on a leaf's colour: 1 when the sun is not behind the leaf. sunPower is
// how much sun reaches the scene (0 at night, in a storm or in snowfall).
vec3 leafBacklight(vec3 albedo,vec3 toSplat,vec3 sun,float sunPower,float far){
  return vec3(1.)+contentDetail.x*sunPower*leafTranslucency(toSplat,sun,far)*leafGlow(albedo)/max(albedo,vec3(.05));
}
// Variation and material detail of one splat. n is its normal (shortest axis), size its
// largest axis, z its distance from the eye.
// seed: the splat's place at rest (detailSeed in render.js). The per-splat jitter hangs on it, not on
// world: swaying grass and leaves would draw a new hash every frame and flicker.
vec3 surfaceDetail(vec3 color,vec3 world,vec3 seed,vec3 n,float size,float z,int m,int kind){
  float small=1.-smoothstep(.15,.6,size);
  // Every Gaussian a little lighter or darker, warmer or cooler, over a broad mottling.
  float grain=detailHash(seed*13.7+vec3(0,0,.5))-.5,hue=detailHash(seed.yxz*7.3+11.)-.5;
  float broad=detailNoise(world*vec3(.11,.11,.05))-.5,medium=detailNoise(world*vec3(.73,.73,.4)+5.)-.5;
  float vary=1.+.18*grain*small+.20*broad+.12*medium;
  vec3 warm=vec3(1.+.06*hue,1.,1.-.06*hue);
  float luma=dot(color,vec3(.3,.59,.11));
  bool upright=abs(n.z)<.45,facingUp=n.z>.6;
  if(rockMaterial(m)||kind==9){
    // Thin laminae within the beds, open joints and cracks, and dark varnish streaks
    // on the walls; lichen on the faces that look up.
    float bed=world.z*2.6+1.6*detailNoise(world*vec3(.07,.07,.02));
    float lamina=abs(fract(bed)-.5)*2.;
    float joint=abs(detailNoise(vec3(world.xy*.55,world.z*.09))-.5);
    float crack=abs(detailNoise(world*1.9+17.)-.5);
    float streak=detailNoise(vec3(world.xy*1.4,world.z*.06)+3.);
    float wall=upright?1.:.35;
    vary*=1.-wall*(.16*smoothstep(.82,.97,lamina)+.26*(1.-smoothstep(.0,.035,joint))+.10*smoothstep(.62,.9,streak))
      -.16*(1.-smoothstep(.0,.025,crack))*(1.-smoothstep(60.,140.,z));
    vary*=1.+.05*(1.-wall)*smoothstep(.4,.8,lamina);
    float lichen=smoothstep(.66,.74,detailNoise(world*1.3+41.))*(facingUp?1.:.3)*(m==M_valleyTerrain?.4:1.);
    color=mix(color,vec3(.58,.60,.46)*(.7+.6*luma),.32*lichen);
  }else if(m==M_barkGrain||kind==3&&m==M_plain&&upright&&size<.8&&luma<.45){
    // Bark: furrows that run up the trunk.
    float furrow=detailNoise(vec3(world.xy*9.,world.z*.7));
    vary*=.80+.38*furrow;
  }else if(m==M_grass||kind==4){
    // Meadows in patches: drier and yellower here, lusher and darker there.
    float dry=detailNoise(vec3(world.xy*.06,1.)),lush=detailNoise(vec3(world.xy*.23,7.));
    color=mix(color,vec3(.74,.66,.40)*(.55+.9*luma),.40*smoothstep(.5,.85,dry));
    color*=mix(vec3(1.),vec3(.86,.95,.84),.6*smoothstep(.55,.85,lush));
  }else if(m==M_ground||m==M_roadVerge||m==M_duneSand||kind==-1||kind==-2||kind==7){
    // Soil and sand: mottled in reddish, greyish and darker patches.
    float tone=detailNoise(vec3(world.xy*.31,2.)),stain=detailNoise(vec3(world.xy*1.6,9.));
    // (Dune sand is one sand: single splats of another shade would show from the air as strokes.)
    color*=mix(vec3(1.08,.99,.90),vec3(.93,.98,1.06),tone)*(m==M_duneSand?.97+.05*stain:.88+.22*stain);
  }else if(m==M_asphalt){
    // Repairs and wear: darker patches of newer tar, paler worn stretches and fine cracks.
    float repair=detailNoise(vec3(world.xy*vec2(.16,.13),4.)),worn=detailNoise(vec3(world.xy*.05,8.));
    vary*=1.-.13*smoothstep(.70,.73,repair)+.06*smoothstep(.62,.8,worn);
    float crack=abs(detailNoise(vec3(world.xy*.9,6.))-.5);
    vary*=1.-.20*(1.-smoothstep(.0,.02,crack))*small*(1.-smoothstep(25.,50.,z));
  }else if((kind==0||kind==5)&&m==M_plain){
    if(upright&&luma>.32){
      // Plaster and masonry: rain streaks under ledges, and blotches of damp and dirt.
      float streak=detailNoise(vec3(world.xy*2.2,world.z*.16)),blotch=detailNoise(world*.45+13.);
      vary*=(1.-.10*smoothstep(.55,.85,streak))*(1.-.08*smoothstep(.5,.8,blotch));
      color=mix(color,color*vec3(.94,.92,.86),smoothstep(.45,.75,blotch));
    }else if(n.z>.4&&n.z<.985&&color.r>1.2*color.b&&color.r>1.08*color.g){
      // Roof tiles: no two alike, some replaced, and moss and soot in patches.
      float tile=detailHash(floor(world*vec3(3.,3.,4.))+.5)-.5;
      vary*=1.+.22*tile;
      color=mix(color,vec3(.42,.40,.30)*(.8+.4*luma),.22*smoothstep(.6,.85,detailNoise(world*.6+23.)));
    }
  }
  return color*vary*warm;
}
`;
