// Wildfire in the splat shader (fire.js holds the map and the spread).
//
// Every splat of the world reads the record of the cell it stands in (one texel
// fetch of the fire map, a texture of its own with four bytes per 2 m cell) and
// works out from the fire's clock what the fire has done to it by now:
//   - grass, crops and bushes glow from the base upward, some of their splats
//     stretch into flame tongues that waver in the wind, the rest char, curl and
//     shrink away; stubble stays
//   - a tree burns from the foot of its trunk into the crown; a ground fire only
//     blackens the trunk as high as its flames reach, a crown fire takes every
//     leaf and needle and leaves a black skeleton, whose embers glow on
//   - the ground chars as the front passes, ash shows as it cools
// Recovery follows the same clock. Broad ground splats, walls and
// the light of the fire on everything around it come from a second, coarse map
// (16 m cells, bilinear): light, burnt share and smoke near the ground.
//
// The fixed pool of flame, spark and smoke splats (fire-pool.js) is uploaded
// behind the splat store every frame, as the wheel dust is.
import {fireCell,fireTick,glowCells} from './fire.js';
import {healTimes} from './heal.js';
import {boxType} from './engine/splat-format.js';
import {sunVector} from './fire-pool.js';

// Texture units of the two maps (0 the splat store, 5 to 11 light maps and showers).
export const fireUnit=14,fireGlowUnit=15;

export const fireShader=`
// The fire map (fire.js): one record per cell; and the coarse map of its light (r),
// the burnt share of the ground (g) and the smoke near the ground (b).
uniform highp sampler2D fireMap;
uniform highp sampler2D fireGlowMap;
// x0, y0, cells per metre, glow cells per metre.
uniform vec4 fireBox;
uniform vec2 fireSize;
// x: the fire's clock in ticks (modulo 65536), y: whether anything has ever burnt,
// z: whether anything burns or glows now, w: the clock in seconds (for the flames' movement).
uniform vec4 fireNow;
// xy: the wind [m/s], z: rain everywhere (a thunderstorm) 0..1, w: how much smoke
// stands between the eye and the sun 0..1.
uniform vec4 fireAir;
// What the fire makes of the current splat: how much of it is flame, the colour of
// that flame, light it gives off besides (embers), and how black it is burnt.
float fireFlame=0.,fireChar=0.;
// How high a splat of a tree stands over its foot [m] (0 for all else): the fire's light fades upwards.
float fireLift=0.;
// The way the fire ran over the cell read last (a unit vector).
vec2 fireWay=vec2(1.,0.);
vec3 fireFlameColour=vec3(0),fireEmber=vec3(0);
float fireHash(vec3 v){return fract(sin(dot(v,vec3(12.9898,78.233,37.719)))*43758.5453);}
// The colour of a flame from its white-yellow bed (0) over orange to the dark red of a tip (1).
vec3 fireColour(float t){
  vec3 c=mix(vec3(1.8,1.08,.32),vec3(1.45,.62,.11),smoothstep(0.,.28,t));
  c=mix(c,vec3(1.15,.36,.05),smoothstep(.25,.62,t));
  return mix(c,vec3(.45,.08,.02),smoothstep(.62,1.,t));
}
// The life of a burnt place, 'since' seconds after the front reached it, flaming for
// 'burn' seconds (fireCurve in fire.js): x flames, y char, z embers, w ash.
vec4 fireCurve(float since,float burn){
  if(since<0.)return vec4(0);
  float ramp=clamp(.3*burn,1.5,6.),fade=max(.35*burn,3.);
  float flame=smoothstep(0.,ramp,since)*(1.-smoothstep(burn-fade,burn,since));
  float ember=since<burn-fade?smoothstep(.5*ramp,1.5*ramp,since):exp(-max(0.,since-burn)/(15.+1.2*burn));
  return vec4(flame,smoothstep(.2*ramp,1.2*ramp,since),ember,smoothstep(.6*burn,burn+10.,since));
}
// Reads the record of the cell under xy. since: seconds since the front reached xy
// itself (negative: still to come; it crosses the cell in the direction it travels);
// burn: seconds of flames; sev: 1 ground fire, 2 hot ground fire, 3 crown fire.
bool fireRead(vec2 xy,out float since,out float burn,out int sev,out bool renewed){
  vec2 g=(xy-fireBox.xy)*fireBox.z;
  ivec2 c=ivec2(floor(g));
  since=-1.;burn=1.;sev=0;renewed=false;
  if(c.x<0||c.y<0||c.x>=int(fireSize.x)||c.y>=int(fireSize.y))return false;
  ivec4 b=ivec4(texelFetch(fireMap,c,0)*255.+.5);
  int code=b.z&63,flags=b.w;
  if(code==0)return false;
  sev=flags&3;renewed=(flags&8)!=0;
  burn=4.*pow(1.085,float(code-1));
  if((flags&4)!=0){since=1e6;return true;}
  float ticks=mod(fireNow.x-float(b.x+256*b.y),65536.);
  if(ticks>61440.)ticks-=65536.;
  float cross=pow(1.8,float((b.z>>6)|((flags>>7)<<2))),a=float((flags>>4)&7)*.7853982;
  vec2 d=vec2(cos(a),sin(a));
  fireWay=d;
  float along=clamp(dot(fract(g)-.5,d)/(abs(d.x)+abs(d.y))+.5,0.,1.);
  since=ticks*${fireTick}-cross*along;
  return true;
}
// Ground cover greens first. A scorched crown can refoliate, while a
// severe fire leaves a snag which decays before a young tree takes over.
float fireRecovery(float age,int severity,inout vec4 p,inout vec4 s){
  if(age<600.)return 1.;
  if(batchKind==3&&severity>=2){
    float young=smoothstep(2700.,severity==3?8900.:7200.,age);
    float size=1.-.91*smoothstep(1800.,2700.,age)*(1.-young);
    p.xyz*=size;s.xyz*=size;
    return 1.-smoothstep(2700.,3700.,age);
  }
  return 1.-smoothstep(600.,batchKind==3?5400.:batchKind==8?3600.:2700.,age);
}
// The coarse map at a place: r light of the fire, g burnt share, b smoke near the ground.
vec4 fireGlowAt(vec2 xy){
  return textureLod(fireGlowMap,(xy-fireBox.xy)*fireBox.w/vec2(textureSize(fireGlowMap,0)),0.);
}
// How much of the old burn is left at a place while the healing wave runs (heal.js).
float fireHealed(vec2 at,bool renewed,float delay,float burntNow){
  if(renewed||healWave.z<0.)return 1.;
  float age=healAge(at)-delay;
  if(age<=0.)return 1.;
  healHot=max(healHot,burntNow*healHeat(age));
  return healKeep(age,${healTimes.ground.toFixed(2)});
}
// What puts flames out at a place: the thunderstorm's rain, a shower's (showers.js), lying snow.
float fireRain(vec2 xy){return max(max(fireAir.z,clamp(snow.x*3.,0.,1.)),showers.w>0.?showerAt(xy).r*showers.w:0.);}
// Low-frequency unrest of the fire at a place, 0..1: it flares here and sinks there, slowly,
// in patches of a few metres and of a dozen, so a front is two or three times as high in
// one place as in the next.
float fireSurge(vec2 at){
  float t=fireNow.w;
  float a=.5+.5*sin(at.x*.83+1.7*sin(at.y*.61+t*.31))*sin(at.y*.97+1.3*sin(at.x*.53-t*.23));
  float b=.5+.5*sin(at.x*.21+1.9*sin(at.y*.17-t*.11))*sin(at.y*.26+1.4*sin(at.x*.15+t*.13));
  return .55*a+.45*b;
}
// The middle one of a splat's three sizes: small for a blade, a twig or a needle.
float fireMid(vec3 s){return s.x+s.y+s.z-max(s.x,max(s.y,s.z))-min(s.x,min(s.y,s.z));}
// Turns the current splat into a lick of flame that stands on its plant. A flame is built
// of many such splats; 'part' says which one this is: the bed (0: broad, low, white-yellow),
// the body, or a tip (1: small, dark, tearing off). Each lick is born at its place, rises,
// leans its own way, narrows, reddens and fades; then the next is born there. 'tall': the
// height of the flame in metres, 'amount' 0..1 how fully it burns.
void fireLick(inout vec4 p,inout vec4 s,inout vec4 q,float amount,float tall,float h1,float part,mat3 frame,bool placed){
  float period=(.5+.45*part)*(.75+.3*sqrt(tall))*(.8+.4*fireHash(vec3(part,h1,.11)));
  float cycle=fireNow.w/period+h1*17.;
  float n=floor(cycle),u=cycle-n;
  float r1=fireHash(vec3(h1,n*.37,.17)),r2=fireHash(vec3(n*.61,part,.59)),r3=fireHash(vec3(part+n*.23,h1,.83));
  float reach=tall*(.45+.95*r1*r1)*(.3+.7*amount);
  // Where the lick starts and where it ends, in shares of the flame's height.
  float lo=.5*smoothstep(.45,1.,part),hi=.16+1.0*smoothstep(.05,.95,part);
  float high=reach*mix(lo,hi,u*(1.6-.6*u));
  // Its own lean, the wind's (more the higher it stands) and a slow sway.
  vec2 dir=vec2(cos(6.2832*r2),sin(6.2832*r2))*.42*r3;
  vec2 tilt=fireAir.xy*.10*(.5+part)+dir+.07*vec2(sin(fireNow.w*2.3+9.*h1),cos(fireNow.w*1.9+7.*part));
  vec2 beside=(vec2(fireHash(vec3(h1,part,.31)),fireHash(vec3(part,h1,.73)))-.5)*min(.7,.35*tall);
  vec3 move=vec3(tilt*high+beside,high);
  if(placed)move=transpose(frame)*move;
  p.xyz+=move;
  float wide=clamp(reach*mix(.17,.05,part)*(1.-.5*u)*(.7+.6*r3),.03,.3);
  s.xyz=vec3(wide,wide*(.75+.4*r1),wide*mix(1.25,2.5,part)*(1.+.6*u));
  vec2 w=tilt*.5;
  if(placed)w=(transpose(frame)*vec3(w,0.)).xy;
  q=normalize(vec4(1.,-w.y,w.x,0.));
  // The bed of a flame has body, its tips are thin; all are veils (render.js weighs them so).
  p.w=min(.38,mix(.38,.22,part)*smoothstep(0.,.15,u)*(1.-smoothstep(mix(.8,.5,part),1.,u))*smoothstep(0.,.2,amount)*4.*clamp(p.w,0.,.25));
  fireFlame=1.;
  fireFlameColour=fireColour(clamp(.62*part+.5*u-.15*r1,0.,1.))*(.85+.3*r3);
}
// What the fire has done to one splat of the world: moves, shrinks and tints it and
// sets fireFlame, fireFlameColour, fireEmber and fireChar for the light hook.
void fireSplat(inout vec4 p,inout vec4 s,inout vec4 q,vec4 surface,inout vec3 color,vec3 origin){
  // (Set before anything returns: a tree beside the fire, not burning itself, is lit too.)
  if(batchKind==3)fireLift=max(0.,p.z);
  if(fireNow.y<.5)return;
  if(s.w==2.||batchKind==1||batchKind==2||batchKind==6||batchKind==10||batchKind==11||batchKind==-3)return;
  int m=int(surface.a);
  // Nor does it burn lamps and glass, or the far copies of landmarks.
  if(noGround(m)||m==M_landmarkFar||(m>=M_streetlampBulb&&m<=M_officeGlass)||(m>=M_beaconLamp&&m<=M_aviationLight))return;
  bool placed=batchKind==3||batchKind==5||batchKind==8;
  // A box (engine/splat-format.js) is a built thing wherever it stands.
  bool boxed=s.w==${boxType}.&&batchKind!=3&&batchKind!=8;
  vec3 scorched=vec3(.050,.044,.040);
  float h1=fireHash(p.xyz),h2=fireHash(p.zxy+.37);
  // Broad splats of the ground, the far ground levels, and buildings.
  if(batchKind==5||batchKind==-1||boxed||(!placed&&max(s.x,s.y)>2.6)){
    vec3 world=batchKind==5?origin+orientation*p.xyz:p.xyz;
    vec4 g=fireGlowAt(world.xy);
    if(g.g<.004)return;
    float keep=fireHealed(world.xy,false,0.,g.g);
    if(batchKind==5||boxed||batchKind==0&&m==M_plain&&max(s.x,s.y)<=2.6){
      // Walls take soot where the land around them has burnt: most at the foot, in streaks
      // that run up from it.
      float streak=.5+.5*sin(world.x*1.9+world.y*2.3+3.*sin(world.z*.8));
      float low=batchKind==5?1.-smoothstep(1.5,7.,p.z)*.7:boxed?.8:1.;
      color=mix(color,scorched*1.6,.62*keep*smoothstep(.05,.6,g.g)*(.4+.6*streak)*low);
      return;
    }
    // The splat's own cell, read a little beside itself, gives the burn a ragged edge that
    // is sharp where the splat is small; a broad splat takes the share of its surroundings.
    vec2 warp=world.xy+2.4*vec2(sin(world.y*.31+1.3*sin(world.x*.17)),sin(world.x*.29+1.7*sin(world.y*.19)))
      +.8*vec2(sin(world.y*1.7+1.3*sin(world.x*.9)),sin(world.x*1.9+1.7*sin(world.y*1.1)));
    float since,burn;int sev;bool renewed;
    bool here=fireRead(warp,since,burn,sev,renewed)&&since>0.;
    if(here)keep*=1.-smoothstep(900.,3600.,since);
    float own=here?smoothstep(0.,4.,since):0.;
    // (A broad splat reads the coarse map some metres beside itself: the edge of a burn seen from far is ragged too.)
    float burntShare=keep*mix(own,smoothstep(.36,.60,fireGlowAt(world.xy+4.*(warp-world.xy)).g+.22*(h1-.5)),smoothstep(6.,16.,max(s.x,s.y)));
    bool rock=m==M_solidRock||m==M_mesaFar||m==M_sandstoneDetail||m==M_graniteDetail||m==M_asphalt||m==M_mountainRoadPaint;
    // Round the burn the heat has browned what did not burn.
    float rim=(1.-burntShare)*smoothstep(.03,.4,g.g)*keep*(rock?0.:1.);
    color=mix(color,color*vec3(.70,.55,.38)+vec3(.035,.022,.008),.7*rim);
    if(burntShare<.004)return;
    // Burnt land is not one black sheet: darker where much stood, browner where little,
    // pale ash drawn out in streaks the way the fire ran, greyer as it ages.
    float mott=.5+.5*sin(world.x*.37+1.7*sin(world.y*.23))*sin(world.y*.41+1.3*sin(world.x*.19));
    float broad=.5+.5*sin(world.x*.031+1.9*sin(world.y*.023))*sin(world.y*.037+1.4*sin(world.x*.027));
    float along=dot(world.xy,fireWay),across=dot(world.xy,vec2(-fireWay.y,fireWay.x));
    float streak=smoothstep(.40,.85,.5+.5*sin(across*.55+2.3*sin(along*.045+across*.13))*sin(along*.07+1.7*sin(across*.21)));
    float aged=here?smoothstep(40.,900.,since):1.;
    fireChar=burntShare*(rock?.3:.9);
    vec3 tone=mix(vec3(.045,.038,.034),vec3(.215,.160,.110),smoothstep(.2,.8,.55*mott+.45*broad));
    tone=mix(tone,vec3(.46,.44,.41),(.75*streak+.12*aged)*(sev>=2?1.:.8)*(1.-.5*fireAir.z));
    color=mix(color,tone,fireChar);
    return;
  }
  vec3 foot=batchKind==8?vec3(p.xy,0.):vec3(0);
  vec2 at=placed?origin.xy+(orientation*foot).xy:p.xy;
  // The outline of a cell is broken up: every place reads a cell a little beside it.
  vec2 read=batchKind==3?at:at+.8*vec2(sin(at.y*1.7+1.3*sin(at.x*.9)),sin(at.x*1.9+1.7*sin(at.y*1.1)));
  float since,burn;int sev;bool renewed;
  if(!fireRead(read,since,burn,sev,renewed))return;
  if(since<-.5)return;
  float rain=fireRain(at);
  // A fire that has only just started is small: its flames grow with the fire around them.
  float surge=fireSurge(at);surge=(.25+2.2*surge*surge)*(.3+.7*smoothstep(0.,.22,fireGlowAt(at).r));
  float delay=batchKind==3||batchKind==8?${healTimes.delay.toFixed(2)}*fireHash(vec3(floor(at*4.),.5)):0.;
  float keep=fireHealed(at,renewed,delay,.5)*fireRecovery(since,sev,p,s);
  if(keep<=0.)return;
  float wet=1.-.85*rain;
  if(batchKind==3){
    // A tree. Not all trees of a place catch at once; the fire creeps up the trunk, and
    // once it has the lower branches of a tree that torches it runs up through the crown.
    float tree=fireHash(vec3(floor(origin.xy*2.),.71)),h=p.z;
    float reach=sev>=3?1e3:sev==2?3.2+2.6*tree:1.2+.9*tree;
    float start=since-7.*tree;
    float climb=sev>=3?(h<3.?h/.42:7.1+(h-3.)/1.5):h/.4;
    bool leaf=treeLeaf(m,surface.rgb);
    float inReach=1.-smoothstep(reach-.6,reach+.6,h);
    if(leaf){
      // Foliage goes from the outside in: it darkens and shrivels as the heat reaches it,
      // flames for some seconds, and is gone.
      float local=start-climb-1.6*h1+.6*min(length(p.xy),3.)-1.2;
      float flare=5.+7.*h2;
      vec4 life=fireCurve(local,flare);
      float dark=smoothstep(0.,1.6,local)*inReach*keep;
      // Even above a ground fire the crown is bare by the end of the burn.
      float shed=smoothstep(.35*burn,burn,since);
      float gone=max(shed,smoothstep(.25*flare,.85*flare,local)*inReach)*keep;
      // Above the reach of a ground fire the heat still browns the foliage and thins it.
      float singed=(1.-inReach)*smoothstep(reach+(sev>=2?14.:5.5),reach+.5,h)*smoothstep(0.,25.,start)*keep*(sev>=2?1.:.8);
      color=mix(color,vec3(.30,.19,.09)*(.7+.6*h1),.9*singed);
      p.w*=1.-.5*singed*step(.45,h2);
      color=mix(color,scorched*(1.+.8*h1),dark);
      fireChar=max(fireChar,dark);
      float flame=life.x*inReach*keep*wet*(1.-shed);
      float pick=fireHash(p.zyx*1.31+.77);
      if(pick<(sev>=3?.30:.22)&&flame>.01){
        fireLick(p,s,q,flame,(sev>=3?5.2:sev==2?2.6:1.3)*surge*(.6+.8*h1),h1,.3+.7*h2,orientation,true);
      }else{
        s.xyz*=1.-.5*max(dark*.6,gone);
        p.w*=1.-gone;
        // A needle or a small leaf glows at its rim for a moment as it curls.
        float slim=(1.-smoothstep(.03,.08,fireMid(s.xyz)))*(1.-smoothstep(.3,.7,max(s.x,max(s.y,s.z))));
        // (Only some of them: all of a crown's needles glowing at once lit it through like a lamp.)
        fireFlame=.3*life.x*(1.-gone)*slim*inReach*keep*wet*step(.6,fract(h2*3.7));fireFlameColour=fireColour(.4+.4*h2);
      }
      return;
    }
    // Wood: trunk and branches char black as the flames reach them; twigs burn as small
    // flames for as long as the place burns, thick wood only blackens.
    float local=start-climb-1.2*h1;
    vec4 life=fireCurve(local,burn);
    float black=life.y*inReach*keep;
    color=mix(color,scorched*(.8+.7*h1),.93*black);
    fireChar=max(fireChar,black);
    float mid=fireMid(s.xyz),longest=max(s.x,max(s.y,s.z));
    float twig=(1.-smoothstep(.04,.11,mid))*(1.-smoothstep(.35,.8,longest));
    float lick=life.x*inReach*keep*wet;
    // A crown fire flames in the crown and at the foot of the trunk, not all the way up it (a
    // row of burning trees read as a fence of glowing pickets).
    if(sev>=3)lick*=max(smoothstep(3.5,5.5,h),1.-smoothstep(1.,2.,h));
    if(twig>.5&&h2<.5&&lick>.01){
      fireLick(p,s,q,lick,(sev>=3?2.6:1.4)*surge*(.6+.8*h1),h1,.3+.7*fract(h2*2.),orientation,true);
      return;
    }
    // Embers sit in the foot of the trunk (its lowest half metre to two metres, by the tree) and
    // in one twig in eight: thin wood glowing all over (a trunk's segments count as twigs) stood
    // as a fence of glowing pickets and crowns lit through.
    float foot=(1.-smoothstep(.5+1.5*tree,1.+1.5*tree,h))*step(.45,h2);
    fireEmber=vec3(1.5,.40,.06)*life.z*sqrt(life.z)*inReach*keep*(1.-.7*rain)*max(.7*step(.875,h1)*twig,.6*foot)*(1.-life.x)
      *(.6+.4*sin(fireNow.w*1.1+40.*h2));
    return;
  }
  if(batchKind==8){
    // A small plant, a bush or a crop: it burns from the ground up and what is left is
    // a little black stubble.
    float h=max(0.,p.z);
    float local=since-h/1.1-1.5*h1,flare=clamp(.5*burn,6.,22.);
    vec4 life=fireCurve(local,flare);
    float flame=life.x*keep*wet,done=smoothstep(.3*flare,.9*flare,local)*keep;
    color=mix(color,scorched*(.8+.6*h2),min(1.,1.5*life.y)*keep);
    fireChar=max(fireChar,life.y*keep);
    float pick=fireHash(p.zyx*1.31+.77);
    if(pick<.30&&flame>.01){
      fireLick(p,s,q,flame,(1.+1.5*min(h,2.))*surge*(.6+.8*h1),h1,h2,orientation,true);
      return;
    }
    float slim=(1.-smoothstep(.03,.08,fireMid(s.xyz)))*(1.-smoothstep(.3,.7,max(s.x,max(s.y,s.z))));
    fireFlame=.35*flame*smoothstep(0.,.3,h)*(1.-.6*life.y)*slim;fireFlameColour=fireColour(.55+.4*h2);
    // Stalks and leaves collapse and are gone; of the thin stalks one in three stays as short stubble.
    bool stalk=fireMid(s.xyz)<.05&&h2<.33;
    p.z*=1.-.86*done;p.xy*=1.-.1*done*h2;
    s.xyz*=1.-.6*done;
    p.w*=1.-done*(stalk?0.:1.);
    color=mix(color,vec3(.33,.32,.30),.5*done*step(.7,h1)*life.w);
    fireEmber=vec3(1.4,.36,.05)*life.z*sqrt(life.z)*keep*step(.8,h1)*(1.-life.x)*(1.-.7*rain)*slim;
    return;
  }
  // The ground and what lies on it.
  bool grass=m==M_grass;
  float local=since-(grass?1.6*h1:.8*h1);
  vec4 life=fireCurve(local,grass?min(burn,8.+6.*h2):burn);
  float flame=life.x*keep*wet;
  float big=max(s.x,s.y),mid=fireMid(s.xyz);
  // Rock, road and masonry take soot only; so do boulders (batch 9).
  bool hard=batchKind==9||m==M_asphalt||m==M_mountainRoadPaint||m==M_solidRock||m==M_mesaFar||m==M_sandstoneDetail||m==M_graniteDetail||m==M_masonryBed||m==M_masonryStone;
  // The flat pad of shade under a tuft of grass goes with the tuft: left lying it would be a dark disc.
  bool pad=grass&&mid>.07;
  float black=life.y*keep*(hard?.32:grass?1.:.93);
  // Ash: pale flecks where much has burnt, showing as the place cools; wet ash is darker.
  float fleck=fireHash(vec3(floor(p.xy*3.1),.3));
  float ash=life.w*keep*(hard?0.:1.)*smoothstep(sev>=2?.50:.74,1.,.6*fleck+.4*h1)*(1.-.5*rain);
  float mott=.5+.5*sin(p.x*.37+1.7*sin(p.y*.23))*sin(p.y*.41+1.3*sin(p.x*.19));
  float fine=1.-smoothstep(.25,1.,big);
  color=mix(color,mix(vec3(.066,.054,.044),vec3(.150,.120,.094),mott)*(1.+(.6*h2-.15)*fine),black);
  // Only small things turn ash white; a broad splat of the ground just greys a little.
  float small=1.-smoothstep(.10,.45,big);
  color=mix(color,vec3(.56,.55,.53)*(.8+.4*h1),ash*(.25+.55*small));
  // Ash lies in pale streaks the way the fire ran, and in patches where it was hot.
  float along=dot(p.xy,fireWay),across=dot(p.xy,vec2(-fireWay.y,fireWay.x));
  float lying=max(smoothstep(.58,.92,.5+.5*sin(p.x*.83+2.1*sin(p.y*.47))*sin(p.y*.91+1.9*sin(p.x*.53))),
    .8*smoothstep(.50,.95,.5+.5*sin(across*.55+2.3*sin(along*.045+across*.13))*sin(along*.07+1.7*sin(across*.21))));
  color=mix(color,vec3(.45,.44,.42)*(.8+.4*h2),.72*lying*life.w*keep*(hard?0.:1.)*(sev>=2?1.:.75)*(1.-.5*rain));
  // Tyres leave light tracks in the ash (tracks.js): the pressed char shows grey.
  // (The light hook darkens pressed ground afterwards; that is taken out again here.)
  float rut=sqrt(clamp(trackPress,0.,1.)),pressed=rut;
  if(tracksNear&&!hard&&black>.2&&distance(p.xy,eye.xy)<70.)pressed=max(pressed,.85*trackBend(p.xy).x);
  if(!hard&&pressed>0.)color=mix(color,vec3(.40,.375,.34)/mix(1.,.58,rut),min(.85,pressed)*black*(.3+.7*life.w));
  fireChar=max(fireChar,black);
  if(grass){
    float pick=fireHash(p.zyx*1.31+.77);
    float tall=(.55+1.5*h1*h1)*(.75+.25*float(sev))*surge;
    if(pad){
      // While its tuft burns the pad is the bed of the flame; then it is gone.
      if(flame>.01&&pick<.7)fireLick(p,s,q,flame,tall,h1,.12*h2,mat3(1.),false);
      else p.w*=1.-smoothstep(0.,.5,life.y)*keep;
    }else if(pick<.42&&flame>.01){
      fireLick(p,s,q,flame,tall,h1,.25+.75*h2,mat3(1.),false);
    }else{
      // The blade shrinks away black; one in five stays as a stub.
      float done=smoothstep(1.5,7.,local)*keep;
      s.xyz*=1.-.6*done;
      p.w*=1.-done*step(.2,h2);
    }
    return;
  }
  if(hard)return;
  // The glowing bed: small things on the ground glow where the fire is, unevenly, and
  // embers glow on here and there after the flames. Nothing broad glows as a shape.
  float tiny=1.-smoothstep(.06,.22,big);
  fireFlame=.45*flame*step(.5,h1)*tiny*min(1.,surge);fireFlameColour=fireColour(.5+.3*h2);
  fireEmber=vec3(1.5,.38,.05)*life.z*sqrt(life.z)*keep*step(.80,fleck)*tiny*(1.-life.x)*(1.-.7*rain)
    *(.6+.4*sin(fireNow.w*1.3+40.*fleck));
}
// The light of the fire on the current splat (colour passes), and the splat's own fire.
// albedo: its unlit colour; sky: a sky splat; smoke: a splat of the smoke pools.
vec3 fireLight(vec3 pigment,vec3 albedo,vec3 world,bool sky,int surfaceType,float material,vec3 delta){
  bool smoke=surfaceType==M_wheelDust&&albedo.r<=1.01;
  if(sky){
    // Behind smoke the sun is a dull red disc.
    if(!smoke&&surfaceType==M_sunDisc&&!night)pigment*=mix(vec3(1.),vec3(.80,.27,.07),fireAir.w);
    // (The eruption's column, eruption-pool.js, is drawn the same way.)
    if(!smoke||fireNow.y<.5&&lavaNow.x<.5&&lavaNow.w<=0.)return pigment;
    // A far smoke column in the cloud layer. Its puffs carry their own light and shade
    // (fire-pool.js); here the light of the day and the fire under it (the fraction of its
    // material). The haze of its distance is the composite's (lighting.js), as for everything.
    // (The fraction of the material: .02 unlit, above it the fire's light from below, which
    // the pools give only to smoke near the flames, fire-pool.js.)
    float under=max(0.,fract(material)-.02);
    vec3 lit=night?albedo*vec3(.05,.06,.08):albedo*(storm.x>.5?.55:1.);
    return lit+vec3(1.5,.52,.14)*under*(night?1.:.22);
  }
  // Under the smoke the daylight is dull and warm.
  if(!night&&fireAir.w>.004&&!(surfaceType==M_wheelDust&&albedo.r>1.01))pigment*=mix(vec3(1.),vec3(.86,.75,.64),fireAir.w);
  if(smoke&&fract(material)>.015){
    // The fire's smoke carries its own light and shade; the engine's light on dust is replaced.
    pigment=night?albedo*vec3(.05,.055,.07):albedo*(storm.x>.5?.55:snow.y>.5?.8:1.);
  }
  if(fireNow.z>.5&&batchKind!=10){
    vec4 g=fireGlowAt(world.xy);
    // Smoke hangs near the ground round the fire: what lies in it pales with the distance.
    // (Neither the veil nor the light falls on the far copies of landmarks: their broad
    // splats, each lit as a whole, would show their rows.)
    if(g.b>.01&&!smoke&&surfaceType!=M_landmarkFar){
      float veil=.12*g.b*(1.-exp(-length(delta)*.012))*(1.-lavaSkin);
      pigment=mix(pigment,night?vec3(.035,.03,.028)+vec3(.30,.12,.04)*g.r:vec3(.46,.43,.40)*(storm.x>.5?.6:1.),veil);
    }
    if(g.r>.003&&surfaceType!=M_landmarkFar){
      // The light wavers slowly, differently from place to place.
      float t=fireNow.w,waver=.87+.08*sin(t*4.1+world.x*.19+world.y*.07)+.05*sin(t*6.7+world.y*.23);
      // (Not on lava, lava-shader.js: its crust is dark and its light its own.)
      float reach=g.r*(.35+.65*g.r)*(1.-.8*fireAir.z)*(1.-lavaSkin);
      vec3 warm=vec3(1.,.50,.17)*reach*waver*(night?1.9:.22);
      // On a tree the light of a ground fire falls off upwards (a whole row of trunks lit to the
      // top stood as a fence of glowing pickets), and at night it is redder.
      if(fireLift>0.)warm*=(.12+.88*exp(-fireLift/6.))*(night?vec3(.8,.5,.42):vec3(1.));
      // Smoke is lit from below only while it is young and low over the flames (the fraction of
      // its material above .02, fire-pool.js; dust of other kinds, without a fraction, a little).
      float under=fract(material)>.015?1.6*max(0.,fract(material)-.02):.12;
      if(smoke)pigment+=(albedo+.2)*warm*under;
      else pigment+=(albedo*(1.-.8*fireChar)+.03*(1.-.7*fireChar))*warm;
    }
    if(smoke)pigment+=vec3(1.1,.40,.11)*max(0.,fract(material)-.02)*(night?.30:.10);
  }
  // Burning splats shine by themselves; embers glow on what has burnt.
  // (What burnt under a lava flow, lava-shader.js, shows neither.)
  float flame=fireFlame*(1.-lavaSkin);
  pigment=mix(pigment,fireFlameColour*(night?1.:.95),flame)+fireEmber*(night?1.:.3)*(1.-lavaSkin);
  // A lick of flame is a veil like the pool's flames (render.js, the wheel dust's weight).
  if(flame>.99)blendWeight=-4.;
  return pigment;
}`;

// One per renderer: the two maps as textures on their own units, and the pool's
// splats behind the splat store. fire: the fire map (fire.js) or nothing; then
// empty textures stand in and the shader does nothing.
export function makeFireFeed(gl,fire,pool=null){
  let fine=null,coarse=null,poolRows=0;
  const empty=new Uint8Array(4),sun=[0,0,1];
  function make(width,height,filter){
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,width,height);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return t;
  }
  const feed={
    // GPU memory of the two maps, in bytes.
    bytes:fire?fire.nx*fire.ny*4+fire.gx*fire.gy*4:8,
    // Binds the maps to their units and brings them up to date: at most 96 tiles of
    // the fire map per frame (32 x 32 cells each), and the rows of the glow map that changed.
    bind(){
      gl.activeTexture(gl.TEXTURE0+fireUnit);
      if(!fine){
        fine=make(fire?.nx??1,fire?.ny??1,gl.NEAREST);
        if(fire?.active)fire.allTiles();
      }else gl.bindTexture(gl.TEXTURE_2D,fine);
      if(fire){
        let sent=false;
        fire.takeTiles((i0,j0,w,h)=>{
          if(!sent){gl.pixelStorei(gl.UNPACK_ROW_LENGTH,fire.nx);sent=true}
          gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,i0);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,j0);
          gl.texSubImage2D(gl.TEXTURE_2D,0,i0,j0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,fire.bytes);
        },96);
        if(sent){gl.pixelStorei(gl.UNPACK_ROW_LENGTH,0);gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,0);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,0)}
      }
      gl.activeTexture(gl.TEXTURE0+fireGlowUnit);
      if(!coarse){
        coarse=make(fire?.gx??1,fire?.gy??1,gl.LINEAR);
        if(fire)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,fire.gx,fire.gy,gl.RGBA,gl.UNSIGNED_BYTE,fire.glow);
        else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,empty);
      }else gl.bindTexture(gl.TEXTURE_2D,coarse);
      const rows=fire?.takeGlowRows();
      if(rows)gl.texSubImage2D(gl.TEXTURE_2D,0,0,rows[0],fire.gx,rows[1]-rows[0]+1,gl.RGBA,gl.UNSIGNED_BYTE,
        fire.glow.subarray(rows[0]*fire.gx*4,(rows[1]+1)*fire.gx*4));
      gl.activeTexture(gl.TEXTURE0);
    },
    // The frame's uniforms. wind: [x,y] in m/s at the eye; rain: the thunderstorm's 0..1.
    // settings: the renderer's (sun), eye: the camera.
    uniforms(splats,wind=[0,0],rain=0,settings=null,eye=null){
      if(!fire){splats.uniform4f('fireNow',0,0,0,0);return}
      let shade=0;
      if(pool&&settings){
        sunVector(settings,sun);pool.sun(sun);
        if(eye&&fire.glowing)shade=pool.shade(eye,sun);
      }
      const ticks=fire.clock/fireTick;
      splats.uniform4f('fireBox',fire.x0,fire.y0,1/fireCell,1/(fireCell*glowCells));
      splats.uniform2f("fireSize",fire.nx,fire.ny);
      splats.uniform4f('fireNow',ticks%65536,Number(fire.active),Number(fire.glowing),fire.clock%4096);
      splats.uniform4f('fireAir',wind[0],wind[1],rain,shade);
    },
    // Uploads the pool's splats behind the store, from texel `offset` (a row start).
    // Returns {world,sky}: first splat and count of the splats drawn in the world and with the sky.
    upload(store,offset,eye,layered=false,forward=null){
      if(!pool)return null;
      const packed=pool.pack(eye,layered,forward);
      const total=packed.world+packed.sky;
      if(!total)return null;
      store.uploadRows(offset/2048,Math.ceil(total*4/2048),packed.records);
      poolRows=Math.ceil(total*4/2048);
      return {world:{first:offset/4,count:packed.world},sky:{first:offset/4+packed.world,count:packed.sky,runs:packed.runs}};
    },
    get poolRows(){return poolRows}};
  return feed;
}
