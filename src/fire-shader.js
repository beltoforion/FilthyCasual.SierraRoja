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
// and all of it stays, because the record stays. Broad ground splats, walls and
// the light of the fire on everything around it come from a second, coarse map
// (16 m cells, bilinear): light, burnt share and smoke near the ground.
//
// The fixed pool of flame, spark and smoke splats (fire-pool.js) is uploaded
// behind the splat store every frame, as the wheel dust is.
import {fireCell,fireTick,glowCells} from './fire.js';
import {healTimes} from './heal.js';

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
vec3 fireFlameColour=vec3(0),fireEmber=vec3(0);
float fireHash(vec3 v){return fract(sin(dot(v,vec3(12.9898,78.233,37.719)))*43758.5453);}
// The colour of a flame from its hot base (0) to its tip (1).
vec3 fireColour(float t){
  vec3 c=mix(vec3(1.60,.96,.30),vec3(1.34,.50,.09),smoothstep(0.,.45,t));
  return mix(c,vec3(.74,.16,.03),smoothstep(.5,1.,t));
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
  float along=clamp(dot(fract(g)-.5,d)/(abs(d.x)+abs(d.y))+.5,0.,1.);
  since=ticks*${fireTick}-cross*along;
  return true;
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
// Turns the current splat into a tongue of flame: upright, slender, leaning with
// the wind and wavering; 'amount' 0..1, 'tall' its height in metres, 'heat' 0 base .. 1 tip.
// A flame is built of many such splats: h2 says which part this one is, from the short,
// broad, bright base (0) to the long thin red tip (1) that stands highest.
void fireTongue(inout vec4 p,inout vec4 s,inout vec4 q,float amount,float tall,float h1,float h2,mat3 frame,bool placed){
  float t=fireNow.w,ph=6.2832*h1;
  // Two slow beats and a faster one: the tongue stretches, sinks and sways, never jumps.
  float beat=.62+.22*sin(t*5.3+ph)+.16*sin(t*8.9+2.3*ph);
  float sway=.5*sin(t*3.7+1.9*ph)+.3*sin(t*6.1+ph);
  // The splat becomes a tongue at once (a leaf half turned into a flame is an orange disc);
  // a weak flame is a small tongue.
  float shape=smoothstep(0.,.18,amount);
  float high=tall*beat*(.3+.7*amount),centre=high*(.20+.62*h2);
  // Every tongue stands a little beside its plant, so that rows of plants do not show as rows of flames.
  vec2 beside=(vec2(fireHash(vec3(h1,h2,.31)),fireHash(vec3(h2,h1,.73)))-.5)*.8*tall;
  vec3 lean=vec3((fireAir.xy*.10+vec2(sway,sin(t*4.3+3.1*ph)*.5)*.16)*centre+beside,centre*(.8+.5*fireHash(vec3(h2,.5,h1))));
  if(placed)lean=transpose(frame)*lean;
  p.xyz+=shape*lean;
  float wide=max(.024,min(high,1.6)*(.075-.042*h2));
  s.xyz=mix(s.xyz,vec3(wide,wide*(.6+.5*h1),high*(.22+.15*h2)),shape);
  // Upright, leaning a little with the wind.
  vec2 w=fireAir.xy*.07;
  if(placed)w=(transpose(frame)*vec3(w,0.)).xy;
  q=normalize(mix(q,vec4(1.,-.5*w.y,.5*w.x,0.),shape));
  p.w=mix(p.w,min(p.w,(.62-.34*h2)*(.75+.4*beat)*mix(1.,.6,smoothstep(1.2,3.5,tall))),shape);
  fireFlame=max(fireFlame,shape);
}
// What the fire has done to one splat of the world: moves, shrinks and tints it and
// sets fireFlame, fireFlameColour, fireEmber and fireChar for the light hook.
void fireSplat(inout vec4 p,inout vec4 s,inout vec4 q,vec4 surface,inout vec3 color,vec3 origin){
  if(fireNow.y<.5)return;
  if(s.w==2.||batchKind==1||batchKind==2||batchKind==6||batchKind==10||batchKind==11||batchKind==-3)return;
  int m=int(surface.a);
  if(m==M_seaWater||m==M_seaFoam||m==M_surfFoam||m==M_cliffSurf||m==M_wheelDust||m==M_mistBank||m==M_rainDrop
    ||m==M_pondWater||m==M_pondRipple||m==M_moatWater||(m>=M_waterfallRivulet&&m<=M_waterfallSheet)
    ||(m>=M_streetlampBulb&&m<=M_officeGlass)||(m>=M_beaconLamp&&m<=M_aviationLight))return;
  bool placed=batchKind==3||batchKind==5||batchKind==8;
  vec3 scorched=vec3(.050,.044,.040);
  float h1=fireHash(p.xyz),h2=fireHash(p.zxy+.37);
  // Broad splats of the ground, the far ground levels, and buildings: the coarse map.
  if(batchKind==5||batchKind==-1||(!placed&&max(s.x,s.y)>2.6)){
    vec3 world=batchKind==5?origin+orientation*p.xyz:p.xyz;
    vec4 g=fireGlowAt(world.xy);
    if(g.g<.004)return;
    float keep=fireHealed(world.xy,false,0.,g.g);
    if(batchKind==5||batchKind==0&&m==M_plain&&max(s.x,s.y)<=2.6){
      // Walls take soot where the land around them has burnt, in streaks.
      float streak=.5+.5*sin(world.x*1.9+world.y*2.3+3.*sin(world.z*.8));
      color=mix(color,scorched*1.6,.55*keep*smoothstep(.05,.6,g.g)*(.45+.55*streak));
      return;
    }
    float burntShare=keep*smoothstep(.02,.75,g.g);
    bool rock=m==M_solidRock||m==M_mesaFar||m==M_sandstoneDetail||m==M_graniteDetail||m==M_asphalt||m==M_mountainRoadPaint;
    // From afar burnt land is not one black sheet: darker and browner patches, grey where ash lies.
    float mott=.5+.5*sin(world.x*.37+1.7*sin(world.y*.23))*sin(world.y*.41+1.3*sin(world.x*.19));
    float ashen=smoothstep(.55,.95,.5+.5*sin(world.x*.11+2.1*sin(world.y*.07))*sin(world.y*.13+1.9*sin(world.x*.09)));
    fireChar=burntShare*(rock?.3:.86);
    float broad=.5+.5*sin(world.x*.031+1.9*sin(world.y*.023))*sin(world.y*.037+1.4*sin(world.x*.027));
    vec3 tone=mix(mix(vec3(.084,.062,.046),vec3(.195,.145,.105),.6*mott+.4*broad),vec3(.32,.30,.27),.5*ashen)*(.9+.2*h1);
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
  // A fire does not burn evenly: it flares here and sinks there, slowly, in patches of some metres.
  float surge=.60+.40*sin(at.x*.83+1.7*sin(at.y*.61+fireNow.w*.31))*sin(at.y*.97+1.3*sin(at.x*.53-fireNow.w*.23));
  float delay=batchKind==3||batchKind==8?${healTimes.delay.toFixed(2)}*fireHash(vec3(floor(at*4.),.5)):0.;
  float keep=fireHealed(at,renewed,delay,1.);
  if(keep<=0.)return;
  if(batchKind==3){
    // A tree. The fire climbs it from the foot; how high it reaches depends on the fire.
    float tree=fireHash(vec3(floor(origin.xy*2.),.71)),h=p.z;
    float reach=sev>=3?1e3:sev==2?3.2+2.6*tree:1.2+.9*tree;
    float local=since-h/(sev>=3?1.3:.55)-1.2*h1;
    bool green=color.g>color.r*1.02&&color.g>color.b;
    float top=max(color.r,max(color.g,color.b)),sat=top>0.?(top-min(color.r,min(color.g,color.b)))/top:0.;
    bool pink=color.r>.6&&color.b>color.g*1.05;
    bool leaf=m==M_leafSpray||m==M_coniferMass||(m>=M_pineCrown&&m<=M_oliveCrown)||m==M_foliageMass||m==M_nearFoliage
      ||(m>=M_cornCrown&&m<=M_cornDetail)||(m!=M_barkGrain&&m!=M_duneSand&&(green||pink||sat>.62));
    float inReach=1.-smoothstep(reach-.6,reach+.6,h);
    if(leaf){
      // Leaves and needles flare up for some seconds, curl, and are gone.
      float flare=7.+9.*h2;
      vec4 life=fireCurve(local,flare);
      float gone=smoothstep(.45*flare,flare,local)*inReach*keep;
      // Above the reach of a ground fire the heat still browns the foliage and thins it.
      float singed=(1.-inReach)*smoothstep(reach+7.,reach,h)*smoothstep(0.,20.,since)*keep*(sev>=2?1.:.4);
      color=mix(color,vec3(.30,.19,.09)*(.7+.6*h1),.8*singed);
      p.w*=1.-.35*singed*step(.5,h2);
      float flame=life.x*inReach*keep*(1.-.85*rain)*surge;
      color=mix(color,scorched,min(1.,life.y*1.4)*inReach*keep);
      s.xyz*=1.-.55*gone;
      p.w*=1.-gone;
      fireChar=max(fireChar,life.y*inReach*keep);
      float pick=fireHash(p.zyx*1.31+.77);
      if(pick<.2&&flame>.01){
        fireFlame=flame;fireFlameColour=fireColour(.08+.84*h2)*(.8+.5*fireHash(p.yzx));
        fireTongue(p,s,q,flame,(sev>=3?6.:3.)*(.35+1.3*h1*h1),h1,h2,orientation,true);
      }else{
        // The leaf itself glows for a moment before it curls away black.
        float slim=1.-smoothstep(.035,.11,s.x+s.y+s.z-max(s.x,max(s.y,s.z))-min(s.x,min(s.y,s.z)));
        fireFlame=.4*flame*(1.-life.y*.7)*(.4+.6*h2)*slim;fireFlameColour=fireColour(.55+.45*h2)*(.7+.5*h1);
      }
      return;
    }
    // Wood: trunk and branches char black as the flames lick them and glow on in the cracks.
    vec4 life=fireCurve(local,burn);
    float black=life.y*inReach*keep;
    color=mix(color,scorched*(.8+.7*h1),.93*black);
    fireChar=max(fireChar,black);
    float lick=life.x*inReach*keep*(1.-.85*rain)*surge;
    float beat=.6+.25*sin(fireNow.w*4.7+6.2832*h1)+.15*sin(fireNow.w*7.9+12.*h2);
    // Thin twigs burn like flames; a thick trunk only glows in its cracks.
    float thin=1.-smoothstep(.10,.32,s.x+s.y+s.z-max(s.x,max(s.y,s.z))-min(s.x,min(s.y,s.z)));
    fireFlame=.32*lick*beat*step(h2,.45)*(.1+.9*thin);fireFlameColour=fireColour(.45+.5*h1);
    fireEmber=vec3(1.5,.40,.06)*life.z*sqrt(life.z)*inReach*keep*(1.-.7*rain)*smoothstep(.45,1.,h1)*(.25+.75*thin)*(1.-life.x)*(.6+.4*beat);
    return;
  }
  if(batchKind==8){
    // A small plant, a bush or a crop: it burns from the ground up and falls into stubble.
    float h=max(0.,p.z);
    float local=since-h/1.1-1.5*h1,flare=clamp(.5*burn,6.,22.);
    vec4 life=fireCurve(local,flare);
    float flame=life.x*keep*(1.-.85*rain)*surge,done=smoothstep(.4*flare,flare,local)*keep;
    color=mix(color,scorched*(.8+.6*h2),min(1.,1.3*life.y)*keep);
    fireChar=max(fireChar,life.y*keep);
    float pick=fireHash(p.zyx*1.31+.77);
    if(pick<.24&&flame>.01&&h>.05){
      fireFlame=flame;fireFlameColour=fireColour(.08+.84*h2)*(.8+.5*fireHash(p.yzx));
      fireTongue(p,s,q,flame,(1.+.8*min(h,2.))*(.35+1.5*h1*h1),h1,h2,orientation,true);
      p.w*=1.-done;
      return;
    }
    float slim=1.-smoothstep(.035,.11,s.x+s.y+s.z-max(s.x,max(s.y,s.z))-min(s.x,min(s.y,s.z)));
    fireFlame=.4*flame*smoothstep(0.,.3,h)*(1.-.6*life.y)*slim;fireFlameColour=fireColour(.55+.45*h2)*(.7+.5*h1);
    // What is left sinks into black stubble; most of it is gone.
    p.z*=1.-.72*done;p.xy*=1.-.15*done*h2;
    s.xyz*=1.-.5*done;
    p.w*=1.-done*step(.4,h2);
    fireEmber=vec3(1.4,.36,.05)*life.z*sqrt(life.z)*keep*step(.8,h1)*(1.-life.x)*(1.-.7*rain);
    return;
  }
  // The ground and what lies on it.
  bool grass=m==M_grass;
  float local=since-(grass?1.6*h1:.8*h1);
  vec4 life=fireCurve(local,grass?min(burn,8.+6.*h2):burn);
  float flame=life.x*keep*(1.-.85*rain)*surge;
  bool hard=m==M_asphalt||m==M_mountainRoadPaint||m==M_solidRock||m==M_mesaFar||m==M_sandstoneDetail||m==M_graniteDetail||m==M_masonryBed||m==M_masonryStone;
  float black=life.y*keep*(hard?.35:grass?1.:.93);
  // Ash: pale flecks where much has burnt, showing as the place cools; wet ash is darker.
  float fleck=fireHash(vec3(floor(p.xy*3.1),.3));
  float ash=life.w*keep*(hard?0.:1.)*smoothstep(sev>=2?.50:.74,1.,.6*fleck+.4*h1)*(1.-.5*rain);
  float mott=.5+.5*sin(p.x*.37+1.7*sin(p.y*.23))*sin(p.y*.41+1.3*sin(p.x*.19));
  float fine=1.-smoothstep(.25,1.,max(s.x,s.y));
  color=mix(color,mix(vec3(.066,.054,.044),vec3(.150,.120,.094),mott)*(1.+(.6*h2-.15)*fine),black);
  // Only small things turn ash white; a broad splat of the ground just greys a little.
  float small=1.-smoothstep(.10,.45,max(s.x,s.y));
  color=mix(color,vec3(.56,.55,.53)*(.8+.4*h1),ash*(.25+.55*small));
  // Ash lies in pale patches some metres across where the fire was hot.
  float lying=smoothstep(.58,.92,.5+.5*sin(p.x*.83+2.1*sin(p.y*.47))*sin(p.y*.91+1.9*sin(p.x*.53)));
  color=mix(color,vec3(.45,.44,.42)*(.8+.4*h2),.72*lying*life.w*keep*(hard?0.:1.)*(sev>=2?1.:.75)*(1.-.5*rain));
  // Tyres leave light tracks in the ash (tracks.js): the pressed char shows grey.
  // (The light hook darkens pressed ground afterwards; that is taken out again here.)
  float rut=sqrt(clamp(trackPress,0.,1.)),pressed=rut;
  if(tracksNear&&!hard&&black>.2&&distance(p.xy,eye.xy)<70.)pressed=max(pressed,.85*trackBend(p.xy).x);
  if(!hard&&pressed>0.)color=mix(color,vec3(.40,.375,.34)/mix(1.,.58,rut),min(.85,pressed)*black*(.3+.7*life.w));
  fireChar=max(fireChar,black);
  if(grass){
    // Flat pads and broad leaves of the cover only char; the blades burn.
    float mid=s.x+s.y+s.z-max(s.x,max(s.y,s.z))-min(s.x,min(s.y,s.z));
    float blade=1.-smoothstep(.03,.07,mid);
    float pick=fireHash(p.zyx*1.31+.77);
    if(pick<.5&&flame>.01){
      fireFlame=flame;fireFlameColour=fireColour(.08+.84*h2)*(.8+.5*fireHash(p.yzx));
      fireTongue(p,s,q,flame,(.7+2.6*h1*h1)*(.75+.25*float(sev)),h1,h2,mat3(1.),false);
    }else{
      fireFlame=.5*flame*blade;fireFlameColour=fireColour(.6+.4*h2)*(.7+.5*h1);
    }
    // The blade shrinks away; one in four stays as a black stub.
    float done=smoothstep(3.,9.,local)*keep;
    s.xyz*=1.-.6*done;
    p.w*=1.-done*step(.25,h2);
  }else if(!hard){
    fireFlame=.3*flame*step(.6,h1)*(1.-smoothstep(.05,.3,max(s.x,s.y)));fireFlameColour=fireColour(.7);
  }
  // Embers in the ground glow on after the flames, here and there.
  if(!hard)fireEmber=vec3(1.5,.38,.05)*life.z*sqrt(life.z)*keep*step(.86,fleck)*(1.-life.x)*(1.-.7*rain)
    *(.65+.35*sin(fireNow.w*1.3+40.*fleck));
}
// The light of the fire on the current splat (colour passes), and the splat's own fire.
// albedo: its unlit colour; sky: a sky splat; smoke: a splat of the smoke pools.
vec3 fireLight(vec3 pigment,vec3 albedo,vec3 world,bool sky,int surfaceType,float material,vec3 delta){
  bool smoke=surfaceType==M_wheelDust&&albedo.r<=1.01;
  if(sky){
    // Behind smoke the sun is a dull red disc.
    if(!smoke&&surfaceType==M_sunDisc&&!night)pigment*=mix(vec3(1.),vec3(.80,.27,.07),fireAir.w);
    if(!smoke||fireNow.y<.5)return pigment;
    // A far smoke column, drawn with the sky: its colour by the light of the day, lit from
    // below by its fire (the fraction of its material), paler in the haze of the distance.
    vec3 view=normalize(delta);
    float under=fract(material),far=length(delta);
    vec3 lit=night?albedo*vec3(.05,.06,.08):albedo*(.72+.38*max(0.,dot(view.xy,-normalize(sunDirection).xy)));
    if(!night&&storm.x>.5)lit*=.55;
    lit+=vec3(1.5,.52,.14)*under*(night?1.:.3);
    vec3 air=night?vec3(.035,.05,.08):storm.x>.5?vec3(.33,.36,.39):snow.y>.5?vec3(.74,.77,.80):litSwitch.x>.5?skyColourAt(vec3(view.xy,max(view.z,.02))):vec3(.75,.78,.80);
    return mix(lit,air,1.-exp(-far/4200.));
  }
  // Under the smoke the daylight is dull and warm.
  if(!night&&fireAir.w>.004&&!(surfaceType==M_wheelDust&&albedo.r>1.01))pigment*=mix(vec3(1.),vec3(.86,.75,.64),fireAir.w);
  if(fireNow.z>.5&&batchKind!=10){
    vec4 g=fireGlowAt(world.xy);
    // Smoke hangs near the ground round the fire: what lies in it pales with the distance.
    if(g.b>.01&&!smoke){
      float veil=.6*g.b*(1.-exp(-length(delta)*.012));
      pigment=mix(pigment,night?vec3(.035,.03,.028)+vec3(.30,.12,.04)*g.r:vec3(.46,.43,.40)*(storm.x>.5?.6:1.),veil);
    }
    if(g.r>.003){
      // The light wavers slowly, differently from place to place.
      float t=fireNow.w,waver=.87+.08*sin(t*4.1+world.x*.19+world.y*.07)+.05*sin(t*6.7+world.y*.23);
      float reach=g.r*(.35+.65*g.r)*(1.-.8*fireAir.z);
      vec3 warm=vec3(1.,.50,.17)*reach*waver*(night?1.9:.22);
      // Smoke is lit from below only while it is young and low (the fraction of its material).
      if(smoke)pigment+=(albedo+.2)*warm*(.12+1.6*fract(material));
      else pigment+=(albedo*(1.-.8*fireChar)+.03)*warm;
    }
    if(smoke)pigment+=vec3(1.1,.40,.11)*fract(material)*(night?.30:.14);
  }
  // Burning splats shine by themselves; embers glow on what has burnt.
  pigment=mix(pigment,fireFlameColour*(night?1.:.9),fireFlame)+fireEmber*(night?1.:.3);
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
      if(pool&&settings&&eye&&fire.glowing){
        const az=settings.sunAzimuth*Math.PI/180,alt=settings.sunElevation*Math.PI/180;
        sun[0]=Math.sin(az)*Math.cos(alt);sun[1]=Math.cos(az)*Math.cos(alt);sun[2]=Math.sin(alt);
        shade=pool.shade(eye,sun);
      }
      const ticks=fire.clock/fireTick;
      splats.uniform4f('fireBox',fire.x0,fire.y0,1/fireCell,1/(fireCell*glowCells));
      splats.uniform2f("fireSize",fire.nx,fire.ny);
      splats.uniform4f('fireNow',ticks%65536,Number(fire.active),Number(fire.glowing),fire.clock%4096);
      splats.uniform4f('fireAir',wind[0],wind[1],rain,shade);
    },
    // Uploads the pool's splats behind the store, from texel `offset` (a row start).
    // Returns {world,sky}: first splat and count of the splats drawn in the world and with the sky.
    upload(store,offset,eye){
      if(!pool)return null;
      const packed=pool.pack(eye);
      const total=packed.world+packed.sky;
      if(!total)return null;
      store.uploadRows(offset/2048,Math.ceil(total*4/2048),packed.records);
      poolRows=Math.ceil(total*4/2048);
      return {world:{first:offset/4,count:packed.world},sky:{first:offset/4+packed.world,count:packed.sky}};
    },
    get poolRows(){return poolRows}};
  return feed;
}
