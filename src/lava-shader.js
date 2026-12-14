// Lava in the splat shader (lava.js holds the map and the flow, eruption.js the volcano).
//
// The lava map is a texture of its own: one texel of four half floats per 3 m cell
// (the thickness of all lava, the heat of the lava, its velocity), read with bilinear
// filtering, so the edge of a flow and its surface are smooth between cell centres.
// A second, coarse map (24 m cells) gives the glow on everything around a flow, and
// the far copy of the volcano its dark field and its glow.
//
// Every splat that stands where lava may lie reads its place in the map once:
//   - the ground (ground splats, the ground lattice, the near ground tiles, roads and
//     other flat splats) is lifted onto the surface of the lava and takes its look:
//     dark crust of clinker and basalt, glowing where it is hot; the per pixel pattern
//     of the molten surface (plates of crust carried by the flow, glowing cracks
//     between them, open melt in a fast channel) is drawn in the fragment shader
//     (lavaTint), on the plane of the splat as the tyre tracks are
//   - plants, grass, gravel and stones under the surface are gone
//   - a tree in the flow loses its crown and is left as a black snag, buried to the
//     surface of the lava
//   - built things are buried to the surface (their ground comes with the building's
//     cells of the impact map); they fall as the meteor makes them fall (eruption.js)
// Nothing reads the map while there is no lava, and outside the rectangle that holds
// lava no splat reads it: the cost is two uniforms and a comparison per splat.
import {lavaSide,lavaRows,lavaCoarse} from './lava.js';
import {healTimes} from './heal.js';
import {boxType} from './engine/splat-format.js';
import {riftProfileShader,fieldSize} from './rift.js';

// Texture units of the map and its coarse map (0 the store, 5 to 15 light maps, showers, water, fire).
export const lavaUnit=16,lavaGlowUnit=17,riftUnit=27;
const gn=lavaSide/lavaCoarse;

export const lavaReliefShader=`
// The hummocks and ridges of a lava field [m], about half a metre up and down (xy in metres
// from the corner of the map). An integer hash, so that lava.js computes the same for the car.
float lavaReliefHash(ivec2 c,int salt){
  uint k=uint(c.x)*0x8da6b343u^uint(c.y)*0xd8163841u^uint(salt)*0x2c1b3c6du;
  k=(k^(k>>15))*0x2c1b3c6du;k=(k^(k>>12))*0x297a2d39u;k^=k>>15;
  return float(k&0xffffu)/65535.;
}
float lavaReliefNoise(vec2 x,int salt){
  vec2 i=floor(x),f=x-i;f=f*f*(3.-2.*f);ivec2 c=ivec2(i);
  float a=lavaReliefHash(c,salt),b=lavaReliefHash(c+ivec2(1,0),salt),d=lavaReliefHash(c+ivec2(0,1),salt),e=lavaReliefHash(c+ivec2(1,1),salt);
  return mix(mix(a,b,f.x),mix(d,e,f.x),f.y);
}
float lavaRelief(vec2 x){return .8*(lavaReliefNoise(x*.16,1)-.5)+.5*(lavaReliefNoise(x*.45+7.,2)-.5);}
`;

// For the vertex shader. Declared before the fire's shader (fire-shader.js), which looks at lavaNow.
export const lavaShader=`
uniform highp sampler2D lavaMap;
uniform highp sampler2D lavaGlowMap;
// x0, y0 of the map, cells per metre, coarse cells per metre.
uniform vec4 lavaBox;
uniform vec2 rift;
${riftProfileShader}
// The rectangle that holds lava: x0, y0, x1, y1 (with a margin for its glow).
uniform vec4 lavaRect;
// x: whether there is lava, y: whether any of it glows, z: the clock [s], w: how hard
// the volcano erupts now (0..1).
uniform vec4 lavaNow;
// The crater: its middle, the height of its floor, and the fountain over it (0..1).
uniform vec4 lavaVent;
// x: daylight 0..1 (by day lava that is only red-hot hardly shows; at night all of it glows).
uniform vec4 lavaLook;
// The ash fallen from the plume: xy the way the wind carried it (unit), z how much (0 none).
uniform vec4 lavaAsh;
// For the fragment shader: heat, open share, velocity of the molten lava on a ground splat.
flat out vec4 lavaTone;
// What the lava does to the current splat: thickness and heat at it, the glow of the
// splat as a whole (share and heat) where it is not drawn per pixel.
// lavaSkin: how much of the splat is lava (its own colour and light, not lit by the flow).
// lavaBurnt: how scorched the ground beside a flow is (its colour for the flow's light).
float lavaThick=0.,lavaHeat=0.,lavaGlowShare=0.,lavaGlowHeat=0.,lavaSkin=0.,lavaBurnt=0.;
vec4 lavaRead(vec2 xy){return textureLod(lavaMap,(xy-lavaBox.xy)*lavaBox.z/vec2(${lavaSide.toFixed(1)},${lavaRows.toFixed(1)}),0.);}
vec4 lavaCoarseAt(vec2 xy){return textureLod(lavaGlowMap,(xy-lavaBox.xy)*lavaBox.w/vec2(${gn.toFixed(1)},${(lavaRows/lavaCoarse).toFixed(1)}),0.);}
bool lavaNear(vec2 xy,float margin){
  return lavaNow.x>.5&&xy.x>lavaRect.x-margin&&xy.y>lavaRect.y-margin&&xy.x<lavaRect.z+margin&&xy.y<lavaRect.w+margin;
}
// The colour of incandescent lava by its heat (1 at the vent): dull red, cherry red, orange,
// a bright orange-yellow at most (yellow-white is left to the fountain). (The cracks of a
// field that has stopped are cherry to dull red, not orange: lavaCrackHeat.)
vec3 lavaGlowColour(float t){
  vec3 c=mix(vec3(.30,.022,.006),vec3(.72,.075,.016),smoothstep(.12,.3,t));
  c=mix(c,vec3(1.45,.36,.045),smoothstep(.3,.6,t));
  return mix(c,vec3(1.6,.55,.1),smoothstep(.6,1.,t));
}
float lavaHash(vec3 v){return fract(sin(dot(v,vec3(12.9898,78.233,37.719)))*43758.5453);}
// Smooth value noise 0..1 (xy in metres from the corner of the map, times a frequency).
float lavaNoise(vec2 x){
  vec2 i=floor(x),f=x-i;f=f*f*(3.-2.*f);
  return mix(mix(lavaHash(vec3(i,.1)),lavaHash(vec3(i+vec2(1,0),.1)),f.x),mix(lavaHash(vec3(i+vec2(0,1),.1)),lavaHash(vec3(i+1.,.1)),f.x),f.y);
}
${lavaReliefShader}
// The heat the cracks in the crust show (the interior under it), from the heat of the surface:
// orange over a running flow (.3 and more), cherry red where it creeps or has stopped (.1 to .2),
// dull red as it sets.
float lavaCrackHeat(float glow){return min(1.,glow*1.6+.08);}
// How much the cracks glow at all: not on cold rock. (At night down to a lower heat: a field
// that has stopped keeps dull red cracks for five to ten minutes, as the crust over resting melt
// and the rock that set last cool.)
float lavaCracks(float glow){return smoothstep(mix(.02,.07,lavaLook.x),mix(.15,.3,lavaLook.x),glow);}
// What the healing wave (heal.js) leaves of the lava at a place: it sinks into the ground.
float lavaKept(vec2 xy,float hot){
  if(healWave.z<0.)return 1.;
  float age=healAge(xy);
  if(age<=0.)return 1.;
  healHot=max(healHot,hot*healHeat(age));
  return healKeep(age,${healTimes.ground.toFixed(2)});
}
// Cooled lava from further off: in weathered patches, rusty here, grey there.
vec3 lavaOld(vec2 rel){
  float rust=lavaNoise(rel*.033),grey=lavaNoise(rel*.012+3.7);
  vec3 c=mix(vec3(.075,.07,.067),vec3(.2,.12,.08),.8*smoothstep(.5,.8,rust));
  return mix(c,vec3(.17,.165,.156),.7*smoothstep(.45,.85,grey));
}
// Moves, hides and tints one splat by the lava map (after the impacts and the fire).
void lavaSplat(inout vec4 p,inout vec4 s,inout vec4 q,vec4 surface,inout vec3 color,vec3 origin){
  lavaTone=vec4(0);lavaThick=0.;lavaHeat=0.;lavaGlowShare=0.;lavaSkin=0.;lavaBurnt=0.;
  if(lavaNow.x<.5)return;
  if(s.w==2.||batchKind==1||batchKind==2||batchKind==6||batchKind==10||batchKind==11||batchKind==-3)return;
  int m=int(surface.a);
  if(m==M_pondWater||m==M_pondRipple){
    // A pond the lava has run into and filled: its water is boiled away and pushed out.
    if(lavaNear(p.xy,3.)&&lavaRead(p.xy).r>.45)p.w=0.;
    return;
  }
  if(noGround(m))return;
  bool placed=batchKind==3||batchKind==5||batchKind==8;
  vec3 foot=batchKind==8?vec3(p.xy,0.):vec3(0);
  vec2 at=placed?origin.xy+(orientation*foot).xy:p.xy;
  float broad=max(s.x,s.y);
  if(lavaAsh.z>0.&&max(color.r,max(color.g,color.b))<1.01){
    // The ash blanket downwind of the vent (no texture: its shape is worked out here): basaltic
    // ash, near black, over ground, plants, trees and roofs. After one eruption it darkens what it
    // covers to 0.35 to 0.5 of its brightness within 500 m of the vent downwind (an albedo of
    // some .10 to .14), to 0.7 at 1 km and 0.9 at 2 km (exp(-(x-450)/720)); half of that 150 m to
    // the side at 500 m, 300 m at 1.5 km; a thin cover all round the cone. What it covers loses
    // most of its colour (a pine crown turns grey and dark). The healing wave takes it as it
    // takes the lava.
    vec2 d=at-lavaVent.xy;
    float along=dot(d,lavaAsh.xy),side=dot(d,vec2(-lavaAsh.y,lavaAsh.x)),r=length(d);
    if(along>-600.&&along<4500.&&abs(side)<1500.){
      float f=exp(-max(along-450.,0.)/720.)*exp(-pow(side/(90.+.18*max(along,0.)),2.))+.35*exp(-r/220.);
      float cover=min(.94,lavaAsh.z*f)*lavaKept(at,0.);
      float grey=dot(color,vec3(.3,.5,.2));
      color=mix(color,mix(vec3(grey),color,.4),min(1.,1.6*cover));
      color=color*(1.-.7*cover)+vec3(.028,.026,.024)*cover;
    }
  }
  // Bedrock stays anchored. The rising lava mesh occludes submerged
  // facets, including the distant solid cores behind the near detail.
  if(m==M_solidRock||m==M_riftWall||m==M_graniteDetail||m==M_sandstoneDetail)return;
  if(!lavaNear(at,2.*broad+3.))return;
  if(m==M_landmarkFar){
    // The far copy of the volcano: the field from the fine map (smooth between its cells), dark,
    // and the mean glow of its surface. Splats across the edge of the field are made smaller,
    // so that it ends cleanly and does not fray out.
    // Four samples across the splat: one that lies across the edge is lava in part.
    float k=.35*broad;
    vec4 f1=lavaRead(at+vec2(k,k)),f2=lavaRead(at+vec2(-k,k)),f3=lavaRead(at+vec2(k,-k)),f4=lavaRead(at-vec2(k,k));
    vec4 f=.25*(f1+f2+f3+f4);
    float share=smoothstep(.05,.5,f.r)*lavaKept(at,step(.14,f.g));
    if(share<.01)return;
    p.z+=f.r*share;
    // Tilted with the lava's surface, not only with the ground under it: lifted by the lava under
    // its middle but lying with the slope of the ground, the splats stood like shingles, which the
    // exactly drawn copy (render.js) showed from the road as ledges.
    vec2 rise=clamp(share*vec2(f1.r+f3.r-f2.r-f4.r,f1.r+f2.r-f3.r-f4.r)/(4.*k),vec2(-1.),vec2(1.));
    vec3 ng=rotateQ(vec3(0,0,1),q);
    if(ng.z>.2){
      vec3 nl=normalize(vec3(ng.xy/ng.z-rise,1.)),axis=cross(ng/length(ng),nl);
      float sn=length(axis);
      if(sn>.0005){
        float half_=.5*atan(sn,dot(ng/length(ng),nl));
        vec4 t=vec4(cos(half_),axis/sn*sin(half_));
        q=vec4(t.x*q.x-dot(t.yzw,q.yzw),t.x*q.yzw+q.x*t.yzw+cross(t.yzw,q.yzw));
      }
    }
    s.xy*=1.-.2*share*(1.-share)*4.;
    color=mix(color,mix(vec3(.075,.068,.066),lavaOld(at-lavaBox.xy),.8*(1.-smoothstep(.05,.2,f.g))),share);
    lavaSkin=share;
    // (By day only the running channels: an orange band down the flank, crusted lava dark; at
    // night all that is hot.)
    float core=mix(1.,smoothstep(1.,2.5,length(f.ba))*smoothstep(.5,1.5,f.r),lavaLook.x);
    // (The cracks of a field that has stopped glow in patches, splat by splat, not as one even
    // red sheet: from afar its dull red is broken up as the cracks break it up near by.)
    float patchy=mix(1.,.25+1.9*step(.6,lavaHash(vec3(floor(at*.3),.5))),1.-smoothstep(.25,.45,f.g));
    lavaGlowShare=share*(.25*lavaCracks(f.g)*(1.-.8*lavaLook.x)*patchy+.75*smoothstep(mix(.55,.45,lavaLook.x),mix(.85,.7,lavaLook.x),f.g)*mix(.8,.9,lavaLook.x)*core);lavaGlowHeat=max(lavaCrackHeat(f.g)*(1.-lavaLook.x),max(f.g,.75*lavaLook.x*core));
    return;
  }
  vec4 v=lavaRead(at);
  bool boxed=s.w==${boxType}.&&batchKind!=3&&batchKind!=8;
  bool level=min(s.x,min(s.y,s.z))<.35*broad;
  bool ground=s.w==3.||batchKind==-1||batchKind==-2||batchKind==0&&!boxed&&level&&broad>.35&&m!=M_houseRoom&&!(m>=M_streetlampBulb&&m<=M_aviationLight);
  if(v.r<.015){
    // A few metres beside a flow the ground is scorched and the grass burnt brown-black
    // (four more texels, only where the coarse map has lava near).
    if((ground||batchKind==4)&&lavaCoarseAt(at).g>.001){
      float r=4.5,near=max(max(lavaRead(at+vec2(r,0)).r,lavaRead(at-vec2(r,0)).r),max(lavaRead(at+vec2(0,r)).r,lavaRead(at-vec2(0,r)).r));
      float burnt=.7*smoothstep(.02,.4,near)*lavaKept(at,0.);
      color=mix(color,batchKind==4?vec3(.085,.065,.05):vec3(.13,.11,.1),burnt);lavaBurnt=burnt;
    }
    return;
  }
  float kept=lavaKept(at,step(.14,v.g));
  float thick=v.r*kept,heat=v.g*kept;
  if(thick<.015)return;
  lavaThick=thick;lavaHeat=heat;
  float h1=lavaHash(vec3(floor(at*1.7),.37)),h2=lavaHash(p.xyz+.61);
  if(ground){
    // The ground lies under the lava: the splat is lifted onto its surface and tilted with it.
    // (Neighbours at least a splat's breadth away, so that a broad splat takes the mean slope.)
    float dd=max(3.,broad);
    vec2 dx=vec2(dd,0.);
    float e1=lavaRead(at+dx.xy).r,e2=lavaRead(at-dx.xy).r,e3=lavaRead(at+dx.yx).r,e4=lavaRead(at-dx.yx).r;
    float most=max(max(e1,e2),max(e3,e4));
    // (The bank is judged from the cells 3 m off even under a broad splat: one 10 m off may lie
    // in a trough far below this ground, and a broad splat on its wall, lifted to the depth of
    // the lava there, stood high over the rim as black shards, as in the breach of the crater.)
    if(dd>3.)most=max(max(lavaRead(at+vec2(3,0)).r,lavaRead(at-vec2(3,0)).r),max(lavaRead(at+vec2(0,3)).r,lavaRead(at-vec2(0,3)).r));
    most*=kept;float ratio=thick/max(most,.01);
    // The margin of a flow is a steep bank of rubble, not the 3 m taper of the map's cells:
    // within about a metre the surface rises to nearly the height of the flow beside it.
    float bank=most>thick?smoothstep(.1,.5,ratio):1.;
    float lift=mix(thick,max(thick,.9*most),bank*smoothstep(.25,1.,most));
    // A broad splat lies on the mean ground under it, not on the bottom of a trough narrower
    // than itself (the breach of the crater, 16 m wide): lifted by all the lava in that trough it
    // stood as a black hump high over the rim. It takes the lava over its whole breadth.
    if(dd>3.)lift=min(lift,.2*(v.r+e1+e2+e3+e4)*kept);
    float face=most>thick?(1.-smoothstep(.45,.8,ratio))*smoothstep(.3,1.2,most):0.;
    float toe=most>thick?1.-smoothstep(.15,.6,ratio):0.;
    vec2 g=vec2(e1-e2,e3-e4)*kept/(2.*dd)*(1.+2.5*face);
    // Where the flow itself is steep (the flank of a thick lobe) it is a bank of rubble too.
    face=max(face,smoothstep(.35,.6,length(g)));
    // Hummocks and pressure ridges on a thick crust (not on open or ponded melt).
    vec2 rel=at-lavaBox.xy;
    float deep=smoothstep(.4,3.,lift)*bank*(1.-smoothstep(.2,.4,heat));
    if(deep>.01){
      lift=max(lift+lavaRelief(rel)*deep,.6*lift);
      g+=deep*vec2(lavaRelief(rel+vec2(.7,0))-lavaRelief(rel-vec2(.7,0)),lavaRelief(rel+vec2(0,.7))-lavaRelief(rel-vec2(0,.7)))/1.4;
    }
    // On a bank the blocks stick out of it, a splat higher or lower than the next.
    lift+=face*(h2-.5)*.9;
    // (A splat on the bank is rubble even where the map still has almost nothing.)
    float skin=max(smoothstep(.03,.3,lift),face);
    p.z+=lift;
    // Tilted at most 42 degrees, and only small splats are drawn out with the tilt.
    float lean=length(g);
    if(lean>.9){g*=.9/lean;lean=.9;}
    if(lean>.002){q=impactTurn(atan(lean),vec3(g.y,-g.x,0.)/lean,q);if(broad<2.)s.xy*=sqrt(1.+lean*lean);}
    if(s.w==3.)impactPlane+=vec3(lift,g);
    lavaThick=lift;lavaSkin=skin;
    // Cooled: charcoal-grey clinker, here and there faintly rusty; hot crust is darker. The
    // bank of a flow is loose rubble, darker, with lighter blocks in it.
    vec3 rock=mix(vec3(.058,.057,.056),vec3(.11,.108,.105),.45*lavaNoise(rel*.8)+.55*h2);
    rock=mix(rock,vec3(.11,.075,.06),step(.9,h1)*.5);
    // From further off a cold field is not one black: rusty and grey, weathered patches of
    // some 30 to 90 m, and the paler rubble of the levees along its channels.
    rock=mix(rock,min(rock*lavaOld(rel)/.075,vec3(.2)),1.-smoothstep(.05,.2,heat));
    float levee=(1.-smoothstep(.6,.95,ratio))*smoothstep(.1,.4,thick)*(1.-face);
    rock=mix(rock,vec3(.16,.155,.148),.6*levee);
    // Fresh crust over the melt (whose surface sits at about .06) and rock that set within the
    // last ten minutes or so is glassy: a dark blue-grey with a silvery sheen, not black (a still
    // hot field read as a hole); it dulls to clinker as it cools.
    rock=mix(rock,mix(vec3(.085,.09,.1),vec3(.13,.14,.155),step(.6,h2)),smoothstep(.004,.05,heat));
    rock=mix(rock,mix(vec3(.045,.043,.042),vec3(.15,.145,.14),step(.75,h2)),face);
    // The spatter ramparts along the fissure (lava.js heap) and what lies between them: welded
    // clots, black and glassy, in patches oxidised a rusty red-brown.
    vec4 fault=riftProfile(at,rift.x);
    float spatter=fault.x*smoothstep(0.,1.,fault.z);
    if(spatter>0.)rock=mix(rock,mix(vec3(.06,.045,.04),vec3(.30,.12,.065),smoothstep(.4,.75,lavaNoise(rel*.35))*(.6+.4*h2)),spatter*(1.-smoothstep(.4,.7,heat)));
    // At the very edge the ground is scorched.
    lavaBurnt=.7*smoothstep(.005,.04,thick);
    color=mix(color,vec3(.13,.11,.1),lavaBurnt);
    color=mix(color,rock,skin);
    float speed=length(v.ba);
    // Open melt shows only in the hot, fast, deep core of a channel (over 1000 degrees, faster than
    // two to four metres a second and over a metre deep: some 10 to 20 m of it, streaked along the
    // flow, by day too); towards the slower, thinner sides the crust closes and only its seams glow.
    float open=smoothstep(.6,.8,heat)*smoothstep(1.8,4.5,speed)*smoothstep(.9,2.5,thick);
    float day=lavaLook.x,cracks=lavaCracks(heat)*mix(1.,smoothstep(.3,.75,lavaCrackHeat(heat)),day);
    if(face>.5){
      // On the bank the pattern is rubble, drawn on the steep face itself (lavaTone.y < 0);
      // glowing seams between its blocks, most at the toe (lavaTone.z).
      if(skin>.2)lavaTone=vec4(max(heat,.001),-1.,toe,0.);
      return;
    }
    // The pattern is drawn per pixel on all lava, cooled or not: clinker and crust, and
    // where it is hot, glowing cracks (lavaTone.x > 0 marks the splat).
    if(skin>.2)lavaTone=vec4(max(heat,.001),open,v.ba*kept);
    if(heat>mix(.02,.07,lavaLook.x)&&skin>.2){
      lavaGlowShare=skin*(open*mix(1.,smoothstep(.3,.75,heat),day)+(1.-open)*.12*cracks*mix(1.,.4,day));lavaGlowHeat=open>.3?heat:lavaCrackHeat(heat);
    }
    return;
  }
  if(batchKind==3){
    // A tree in the flow: buried to the surface; its crown burns away above a deep flow,
    // and a black snag is left.
    if(p.z<thick+.05){p.w=0.;return;}
    float deep=smoothstep(.3,1.,thick);
    // (Everything but the stem itself, a splat drawn out upright, is crown: leaves of any
    // tree's own material, twigs and branches burn away; the birches' crowns stood as a black wall.)
    bool leaf=treeLeaf(m,surface.rgb);
    bool stem=s.z>2.5*max(s.x,s.y)&&!leaf;
    if(!stem)p.w*=1.-deep;
    // The heat at the foot strips the crown even as the crust cools.
    float scorch=smoothstep(.03,.25,thick);
    if(!stem){color=mix(color,vec3(.24,.15,.07)*(.7+.6*h1),scorch);p.w*=1.-scorch*(leaf?1.:.55*step(.45,h2));}
    color=mix(color,vec3(.045,.04,.037)*(.8+.5*h2),deep);
    // Just above the surface the snag glows while the lava is hot.
    lavaGlowShare=smoothstep(1.5,0.,p.z-thick)*smoothstep(.2,.6,heat)*.6;lavaGlowHeat=heat*.7;
    return;
  }
  if(batchKind==8){
    // A small plant, a bush or a crop: gone where the lava is higher than it.
    float high=(orientation*p.xyz).z;
    if(high<thick+.1||thick>1.2)p.w=0.;
    return;
  }
  if(batchKind==4||batchKind==7){
    // Grass and gravel at the edge are burnt dark first; under the lava they are gone.
    color=mix(color,vec3(.085,.065,.05),.7);
    p.w*=1.-smoothstep(.04,.1,thick);return;
  }
  if(batchKind==9){p.w*=1.-smoothstep(.5,.9,thick/max(.1,max(s.z,broad)));return;}
  // Walls, roofs and what else is built: buried to the surface of the lava, measured from
  // the building's ground (its cells in the impact map); a thing without a building's ground
  // (a wall in a field, a post, a rock) is buried once the lava is deeper than it is large.
  float z=batchKind==5?origin.z+(orientation*p.xyz).z:p.z;
  if(impactFloor>-1e3){
    // (Rubble sinks a little into the flow: what lies just above it is buried too.)
    // (A box whose top is under the surface is gone too, not only one whose middle is.)
    float sunk=.35*smoothstep(.1,.4,thick),top=z+(boxed?s.z:0.);
    if(z<impactFloor+thick+.05+sunk||boxed&&thick>.2&&top<impactFloor+thick+.3)p.w=0.;
    // A floor slab is under the lava once it is a little deep (its pale top would show).
    else if(boxed&&s.z<min(s.x,s.y)*.3&&s.z<.4&&thick>.2&&z<impactFloor+thick+1.2)p.w=0.;
    // What sticks out of the flow is charred and dusted with its cinders, the more the
    // nearer it is to the lava.
    else color=mix(color,vec3(.065,.06,.056)*(.8+.4*lavaHash(vec3(at,z))),smoothstep(.1,.3,thick)*(1.-smoothstep(2.5,5.,z-impactFloor-thick)));
  }
  else if(thick>max(.5,2.*max(broad,s.z)))p.w=0.;
  // (What still sticks out of the lava, a wall in a field or a post, is charred.)
  else color=mix(color,vec3(.065,.06,.056),smoothstep(.1,.3,thick));
}
// The light of the lava on the current splat (colour passes), and the splat's own glow.
// albedo: its unlit colour; smoke: a splat of the pools' smoke.
vec3 lavaLight(vec3 pigment,vec3 albedo,vec3 world,bool sky,int surfaceType,float material){
  if(sky||lavaNow.x<.5&&lavaNow.w<=0.)return pigment;
  bool smoke=surfaceType==M_wheelDust&&albedo.r<=1.01;
  if(lavaNow.y>.5&&lavaNear(world.xy,80.)){
    // The coarse map's glow lights what stands close by a flow from below, most at night: a dull
    // red-orange, at most about a third as bright as the lava's own glow, falling off within a
    // cell or two (some 30 m; the square of the cell's glow, interpolated) and with the height over
    // the lava's surface (b): smoke and steam take it only in the lowest 80 m over active lava.
    vec4 g=lavaCoarseAt(world.xy);
    float k=g.r*g.r,above=world.z-g.b*255.;
    k*=1.-smoothstep(smoke?25.:10.,smoke?80.:30.,above);
    if(k>.002){
      float waver=.9+.1*sin(lavaNow.z*2.3+world.x*.13+world.y*.07);
      vec3 warm=vec3(1.,.30,.07)*k*waver*(night?.55:.08)*(surfaceType==M_landmarkFar?.5:1.);
      // (Not on the lava itself: its crust is dark, and its light is its own glow. The albedo
      // here is the splat's colour before the lava.)
      // (Smoke takes it softly: brighter, the smoke over the overflow toes read as lamps.)
      if(smoke)pigment+=(night?.14*albedo+.014:albedo*.14)*warm;
      else pigment+=(mix(albedo,vec3(.12,.1,.09),lavaBurnt)+.02)*warm*(1.-lavaSkin);
    }
  }
  if(lavaNow.w>0.){
    // The fountain over the crater lights the crater walls and the steam above it (not the
    // far copy of the cone: its broad splats, each lit as a whole, would show their rows).
    float d=distance(world,vec3(lavaVent.xy,lavaVent.z+20.));
    float fall=surfaceType==M_landmarkFar?0.:exp(-d/70.);
    // (The steam over the vent takes it more softly: lit fully it would be a yellow lamp.)
    pigment+=(smoke?(albedo+.1)*.35:(albedo+.02)*(1.-lavaSkin))*vec3(1.,.38,.09)*lavaNow.w*fall*(night?3.:.35);
  }
  // A splat in the flow glows by itself, as a whole where its pattern is not drawn per pixel.
  if(lavaGlowShare>0.&&lavaTone.x<=0.)pigment=mix(pigment,lavaGlowColour(lavaGlowHeat)*(night?1.:.92),min(1.,lavaGlowShare));
  if(lavaTone.x>0.){
    // The pixels draw the pattern; the crust between keeps the light of the day, darkened by heat.
    if(!night)pigment*=1.-.25*smoothstep(.2,.6,lavaHeat);
  }
  return pigment;
}`;

export const lavaPlateShader=`
float lavaPixHash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
// Plates of crust about 1.8 m across: distance to the nearest edge between two plates [m]
// and a random number of the plate.
vec2 lavaPlates(vec2 xy){
  vec2 g=xy/1.8,c=floor(g),f=g-c;
  float d1=9.,d2=9.,id=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 o=vec2(i,j),r=o+vec2(lavaPixHash(c+o),lavaPixHash(c+o+17.31))*.85+.075-f;
    float d=dot(r,r);
    if(d<d1){d2=d1;d1=d;id=lavaPixHash(c+o+5.7);}else if(d<d2)d2=d;
  }
  return vec2((sqrt(d2)-sqrt(d1))*.9,id);
}
vec3 lavaGlowTone(float t){
  vec3 c=mix(vec3(.30,.022,.006),vec3(.72,.075,.016),smoothstep(.12,.3,t));
  c=mix(c,vec3(1.45,.36,.045),smoothstep(.3,.6,t));
  return mix(c,vec3(1.6,.55,.1),smoothstep(.6,1.,t));
}
float lavaPixNoise(vec2 x){
  vec2 i=floor(x),f=x-i;f=f*f*(3.-2.*f);
  return mix(mix(lavaPixHash(i),lavaPixHash(i+vec2(1,0)),f.x),mix(lavaPixHash(i+vec2(0,1)),lavaPixHash(i+1.),f.x),f.y);
}
`;

// For the fragment shader: the pattern of the molten surface, on the plane the ground splat
// lies in (trackPlane, tracks.js, set for lava in the light hook as for the tracks).
export const lavaFragmentShader=`
flat in vec4 lavaTone;
uniform vec4 lavaNow;
uniform vec4 lavaLook;
${lavaPlateShader}
// The crust at a place: x how much a crack shows there (0..1), y the light and shade of the
// clinker (about 1 on the mean). Plates of two sizes with seams of uneven width, many of
// them closed; on the plates rubble of three sizes. hot 0..1: how open the cracks are.
vec2 lavaCrust(vec2 xy,float hot){
  // The plates are bent out of their cells, so that no two are alike (less so on cold
  // clinker, which would look marbled).
  xy+=(1.2+1.8*hot)*(vec2(lavaPixNoise(xy*.3),lavaPixNoise(xy*.3+11.))-.5);
  vec2 a=lavaPlates(xy*.55),b=lavaPlates(xy*1.4+9.1);
  float n1=lavaPixNoise(xy*.9),n2=lavaPixNoise(xy*2.7+3.),n3=lavaPixNoise(xy*7.+1.);
  float w=.04+.16*hot*n1;
  float seamA=(1.-smoothstep(w*.4,w,a.x))*smoothstep(.42,.58,lavaPixNoise(xy*.45+a.y*13.));
  float seamB=(1.-smoothstep(w*.2,w*.55,b.x))*smoothstep(.55,.7,n2)*hot;
  float crack=max(seamA,.7*seamB)*(.5+.5*n3);
  float shade=(.45+.9*n1*n2+.25*n3)*(.8+.4*a.y)*(.55+.45*smoothstep(0.,.1,a.x+.6*(1.-hot)));
  // Cold clinker: loose rubble, light and dark in lumps of a hand to a metre, without
  // seams (each plate of the finer size another patch of it).
  shade*=mix(1.,.5+.9*smoothstep(.2,.8,lavaPixNoise(xy*2.3+b.y*17.))*(.7+.3*n3),1.-hot);
  return vec2(crack,shade);
}
vec3 lavaTint(vec3 tint){
  vec3 ray=forwardDir+(rightDir*(gl_FragCoord.x-viewport.x*.5)+upDir*(gl_FragCoord.y-viewport.y*.5))/focal;
  float facing=dot(trackPlane.xyz,ray);
  if(abs(facing)<.003)return tint;
  float along=trackPlane.w/facing;
  if(along<=0.)return tint;
  vec3 at=eye+along*ray;
  vec2 xy=at.xy;
  float heat=lavaTone.x,open=lavaTone.y;
  vec2 vel=lavaTone.zw;
  float grain=along/(focal*max(.15,abs(facing))),far=smoothstep(.12,.45,grain);
  if(open<0.){
    // The steep bank of a flow: rubble on the face itself (coordinates in its plane, so it
    // is not drawn out down the slope), and between its blocks glowing seams, drawn out
    // along the bank, most of them at the toe (lavaTone.z).
    vec3 n=trackPlane.xyz,t1=normalize(cross(n,vec3(0,0,1))+vec3(1e-4,0,0)),t2=cross(n,t1);
    vec2 uv=vec2(dot(at,t1),dot(at,t2));
    if(far>.98)return tint*.85;
    vec2 r=lavaCrust(uv*1.3,0.);
    // Irregular blocks (the cells bent out of shape); a gap glows only between some of them,
    // of uneven width, and mostly low on the face, at the toe.
    vec2 w=uv+.9*(vec2(lavaPixNoise(uv*.45+2.),lavaPixNoise(uv*.45+9.))-.5);
    vec2 b=lavaPlates(vec2(w.x*.8,w.y*1.6));
    float crackHeat=min(1.,heat*1.6+.08),width=.02+.06*lavaPixNoise(w*.8+b.y*5.);
    float seam=(1.-smoothstep(width*.5,width,b.x))*step(.7,fract(b.y*7.31))*lavaTone.z*lavaTone.z*smoothstep(.07,.3,heat);
    // (Broken into short glowing gaps, not drawn as long straight lines.)
    seam*=smoothstep(.5,.7,lavaPixNoise(w*3.1+b.y*11.));
    seam*=mix(1.,.6*smoothstep(.3,.75,crackHeat),lavaLook.x)*(1.-.7*far);
    return mix(tint*mix(.6+.7*(r.y-.5)*1.6,.85,far),lavaGlowTone(crackHeat),seam*.9);
  }
  float cracks=smoothstep(mix(.02,.07,lavaLook.x),mix(.15,.3,lavaLook.x),heat),hot=smoothstep(.1,.5,heat);
  vec2 c;
  // (Far off only the mean is drawn; the crust is carried along only near the eye.)
  if(far>.98)c=vec2(0,.9);
  else if(dot(vel,vel)<1e-4||grain>.2)c=lavaCrust(xy,hot);
  else{
    // The crust is carried along by the flow: two copies of the pattern, half a period apart,
    // each moved with the flow and set back when it is faded out.
    float period=7.,t=lavaNow.z/period;
    float f0=fract(t),f1=fract(t+.5),w0=1.-abs(2.*f0-1.);
    vec2 a=lavaCrust(xy-vel*f0*period+vec2(13.1,7.7)*floor(t),hot);
    vec2 b=lavaCrust(xy-vel*f1*period+vec2(5.3,19.9)*floor(t+.5),hot);
    c=mix(b,a,w0);
  }
  float crackHeat=min(1.,heat*1.6+.08);
  float mask=c.x*cracks;
  // In the fastest middle of a hot channel the melt shows in strips drawn out along the flow.
  if(open>.01){
    vec2 dir=normalize(vel+vec2(1e-4,0.)),st=vec2(dot(xy,dir)*.12,dot(xy,vec2(-dir.y,dir.x))*.8);
    float strip=smoothstep(.55,.75,lavaPixNoise(st+vec2(0.,lavaNow.z*.05))+.35*open);
    mask=max(mask,strip);
    crackHeat=mix(crackHeat,heat,strip);
  }
  // Further off the pattern turns into its mean: dark rafts of crust with bright streaks of melt
  // drawn out along the flow (by day fewer of them). A running channel (its surface hot and
  // faster than a metre or two a second) is more than half melt from afar, by day too: an
  // orange band with dark rafts down the flank, seen from kilometres.
  vec2 dir=normalize(vel+vec2(1e-4,0.));
  float streak=lavaPixNoise(vec2(dot(xy,dir)/40.,dot(xy,vec2(-dir.y,dir.x))/8.)+vec2(-lavaNow.z*.03,0.));
  float channel=smoothstep(.45,.7,heat)*smoothstep(1.,2.5,length(vel));
  float melt=max(open*(.4+.45*smoothstep(.35,.65,streak)),channel*(.45+.35*smoothstep(.3,.7,streak)))*far;
  mask=mix(mask,melt+(1.-melt)*.12*cracks*mix(1.,.4,lavaLook.x),far);
  crackHeat=mix(crackHeat,max(crackHeat,heat),melt);
  float shade=mix(c.y,.9,far);
  // By day only what is more than red-hot shows, and of the cracks in the crust only some.
  mask*=mix(1.,smoothstep(.3,.75,crackHeat)*(open>.01||melt>.01?1.:.45),lavaLook.x);
  // Fresh crust by day has a glassy, silvery-blue sheen, plate by plate (a still hot field read
  // as a black pan); it goes as the crust cools and weathers to clinker.
  float glass=lavaLook.x*smoothstep(.004,.05,heat)*(1.-open)*(.55+.45*smoothstep(.3,.7,lavaPixNoise(xy*.4+3.3)));
  vec3 base=tint*shade+vec3(.8,.88,1.)*dot(tint,vec3(.333))*.5*glass;
  return mix(base,lavaGlowTone(crackHeat),clamp(mask,0.,1.));
}`;

// One per renderer: the map and its coarse map on their units. lava: the eruption
// (eruption.js) or nothing; then empty textures stand in and the shader does nothing.
export function makeLavaFeed(gl,lava){
  const map=lava?.map??null;
  let fine=null,coarse=null,rift=null,version=-1;
  const empty=new Uint8Array(4),emptyFine=new Float32Array(4);
  function make(width,height,format,filter){
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texStorage2D(gl.TEXTURE_2D,1,format,width,height);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return t;
  }
  return {
    // GPU memory of the two maps, in bytes.
    bytes:map?map.bytesGPU+fieldSize*fieldSize*4:8+4+4,
    // Binds the maps and brings them up to date: at most 16 tiles of 32 x 32 cells per frame,
    // the whole map once after it was emptied, and the coarse map when it changed.
    bind(){
      gl.activeTexture(gl.TEXTURE0+riftUnit);
      const faults=lava?.faults;
      if(!rift)rift=make(faults?fieldSize:1,faults?fieldSize:1,gl.RGBA8,gl.LINEAR);
      else gl.bindTexture(gl.TEXTURE_2D,rift);
      if(version!==(faults?.version??0)){
        const rect=faults?.changes();
        if(faults?.data){
          const {left,bottom,right,top}=rect??{left:0,bottom:0,right:fieldSize-1,top:fieldSize-1};
          gl.pixelStorei(gl.UNPACK_ROW_LENGTH,fieldSize);
          gl.texSubImage2D(gl.TEXTURE_2D,0,left,bottom,right-left+1,top-bottom+1,gl.RGBA,gl.UNSIGNED_BYTE,
            faults.data,4*(bottom*fieldSize+left));
          gl.pixelStorei(gl.UNPACK_ROW_LENGTH,0);
        }else if(version>=0){
          gl.deleteTexture(rift);
          rift=make(fieldSize,fieldSize,gl.RGBA8,gl.LINEAR);
        }
        version=faults?.version??0;
      }
      gl.activeTexture(gl.TEXTURE0+lavaUnit);
      if(!fine){
        fine=make(map?.n??1,map?.rows??1,gl.RGBA16F,gl.LINEAR);
        if(!map)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,1,1,gl.RGBA,gl.FLOAT,emptyFine);
        else map.allTiles();
      }else gl.bindTexture(gl.TEXTURE_2D,fine);
      if(map){
        if(map.flush){map.flush=false;map.takeTiles(()=>{},Infinity,true);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,map.n,map.rows,gl.RGBA,gl.FLOAT,map.texels)}
        let sent=false;
        map.takeTiles((i0,j0,w,h)=>{
          if(!sent){gl.pixelStorei(gl.UNPACK_ROW_LENGTH,map.n);sent=true}
          gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,i0);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,j0);
          gl.texSubImage2D(gl.TEXTURE_2D,0,i0,j0,w,h,gl.RGBA,gl.FLOAT,map.texels);
        },16);
        if(sent){gl.pixelStorei(gl.UNPACK_ROW_LENGTH,0);gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,0);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,0)}
      }
      gl.activeTexture(gl.TEXTURE0+lavaGlowUnit);
      if(!coarse){
        coarse=make(map?.gn??1,map?.gh??1,gl.RGBA8,gl.LINEAR);
        if(!map)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,empty);
        else{map.takeCoarse(true);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,map.gn,map.gh,gl.RGBA,gl.UNSIGNED_BYTE,map.coarse)}
      }else{
        gl.bindTexture(gl.TEXTURE_2D,coarse);
        if(map?.takeCoarse())gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,map.gn,map.gh,gl.RGBA,gl.UNSIGNED_BYTE,map.coarse);
      }
      gl.activeTexture(gl.TEXTURE0);
    },
    // Uploads the eruption's pool (eruption-pool.js) behind the store, from texel `offset` (a
    // row start). Returns {world,sky}: first splat and count drawn in the world and with the sky.
    // reach: where the pool's column passes from the world to the sky [m from the eye].
    upload(store,offset,eye,reach,forward){
      const pool=lava?.pool;
      if(!pool?.alive)return null;
      const packed=pool.pack(eye,reach,forward),total=packed.world+packed.sky;
      if(!total)return null;
      store.uploadRows(offset/2048,Math.ceil(total*4/2048),packed.records);
      return {world:{first:offset/4,count:packed.world},sky:{first:offset/4+packed.world,count:packed.sky}};
    },
    // The frame's uniforms.
    // night: whether it is night.
    uniforms(splats,night=false){
      if(!map){splats.uniform4f('lavaNow',0,0,0,0);return}
      splats.uniform2f('rift',lava.opened??0,lava.splitHeat??0);
      splats.uniform4f('lavaLook',night?0:1,0,0,0);
      const r=map.rect,u=lava.uniform;
      splats.uniform4f('lavaBox',map.x0,map.y0,1/map.cell,1/(map.cell*lavaCoarse));
      splats.uniform4f('lavaRect',r[0],r[1],r[2],r[3]);
      splats.uniform4f('lavaNow',Number(map.active),Number(map.glowing),map.clock%4096,u.erupting);
      splats.uniform4f('lavaVent',u.vent[0],u.vent[1],u.vent[2],u.fountain);
      splats.uniform4f('lavaAsh',u.ash?.[0]??1,u.ash?.[1]??0,u.ash?.[2]??0,0);
    }};
}
