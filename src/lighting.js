// Light, sky and air by the time of day (renderer.settings.realism: skylight, aerial, wet).
//
// The CPU works out once per frame what the sun and the sky give: the colour and
// strength of the sunlight after its path through the air, the light of the sky
// and of the ground, the colours of the sky dome, the haze and how wet the roads
// are. The splat shader (lightingShader, included by render.js) uses them per splat;
// the composite (hazeShader) uses the haze per pixel:
//   litColour   sun and sky light by the splat's normal, relative to level ground
//   skyColourAt the clear sky in a direction, with the glow of a low sun
//   cloudColour clouds lit by the sun's and the sky's colour
//   groundSheen wet and glossy roads: darker, mirrored sky, sun and lamp reflections; how wet
//               the ground is at the splat comes in as groundWet (the weather's wetness, or
//               under and behind a rain shower the shower's own, showers.js)
//   nightLight  moon and night sky by the splat's normal
//   aerialPerspective (hazeShader) haze in front of distant things, coloured like the horizon
// Generator colours carry the light of a fixed sun from the north-west (world.js
// `sunlight`, here bakedSunlight); litColour takes that out of walls before it lights them anew.
export const bakedSunlight=[-.32,.82,1.04];

const radians=Math.PI/180;
const clamp01=v=>Math.min(1,Math.max(0,v));
const smoothstep=(a,b,v)=>{const t=clamp01((v-a)/(b-a));return t*t*(3-2*t)};
const mixed=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const luminance=c=>.2126*c[0]+.7152*c[1]+.0722*c[2];
const scaled=(c,k)=>c.map(v=>v*k);

// The sun direction as the game's sliders give it (degrees; azimuth from north, x east, y north).
export function sunVector(azimuth,elevation){
  const a=azimuth*radians,e=elevation*radians;
  return [Math.sin(a)*Math.cos(e),Math.cos(a)*Math.cos(e),Math.sin(e)];
}
// Relative air mass on the path of the sun's light (Kasten and Young).
export function airMass(elevation){
  const e=Math.max(elevation,-2);
  return 1/(Math.sin(e*radians)+.50572*Math.pow(e+6.07995,-1.6364));
}
// The default sun stands at about 50 degrees: the light the generators were tuned for.
export const noonElevation=50;
const extinction=[.06,.115,.25];
// Sunlight in linear units: 1 at the default sun, redder and weaker the longer its path.
export function sunColour(elevation){
  const m=airMass(elevation),m0=airMass(noonElevation),fade=smoothstep(-3,1.5,elevation);
  return [1,.97,.92].map((c,i)=>c*Math.exp(-extinction[i]*(m-m0))*fade);
}
// Light of the clear sky on level ground, linear: bluish by day, weak and violet at dusk.
export function skyIrradiance(elevation){
  const day=smoothstep(-6,30,elevation);
  const colour=mixed([.95,.86,1.05],[.84,1.,1.30],smoothstep(2,25,elevation));
  return scaled(colour,.30*(.18+.82*day)/luminance(colour));
}
// Display colours of the clear sky by sun elevation: zenith, horizon, the glow on the
// horizon towards the sun and away from it (rgb, strength) and the halo round the sun.
const skyKeys=[
  {e:-6,zenith:[.05,.07,.15],horizon:[.18,.15,.20],glow:[.50,.20,.10,.15],anti:[.30,.25,.35,0],halo:.10},
  {e:-2,zenith:[.13,.19,.35],horizon:[.55,.40,.40],glow:[.95,.38,.15,.45],anti:[.45,.36,.48,.15],halo:.30},
  {e:2,zenith:[.21,.32,.52],horizon:[.78,.60,.50],glow:[1.,.50,.22,.55],anti:[.62,.50,.60,.18],halo:.42},
  {e:6,zenith:[.27,.41,.62],horizon:[.84,.74,.64],glow:[1.,.62,.30,.42],anti:[.60,.55,.66,.12],halo:.36},
  {e:12,zenith:[.32,.48,.68],horizon:[.83,.81,.77],glow:[1.,.70,.40,.22],anti:[.55,.55,.65,.05],halo:.26},
  {e:25,zenith:[.37,.55,.72],horizon:[.81,.84,.85],glow:[1.,.80,.55,.06],anti:[0,0,0,0],halo:.16},
  // The sky the generators made (world.js makeSky): horizon ced8dc, zenith 6594ba.
  {e:50,zenith:[.396,.580,.729],horizon:[.808,.847,.863],glow:[0,0,0,0],anti:[0,0,0,0],halo:.10},
  {e:90,zenith:[.38,.57,.73],horizon:[.80,.85,.87],glow:[0,0,0,0],anti:[0,0,0,0],halo:.08}];
export function clearSky(elevation){
  const e=Math.min(90,Math.max(-6,elevation));
  let i=0;while(i<skyKeys.length-2&&e>skyKeys[i+1].e)i++;
  const a=skyKeys[i],b=skyKeys[i+1],t=smoothstep(0,1,(e-a.e)/(b.e-a.e));
  return {zenith:mixed(a.zenith,b.zenith,t),horizon:mixed(a.horizon,b.horizon,t),
    glow:mixed(a.glow,b.glow,t),anti:mixed(a.anti,b.anti,t),halo:a.halo+(b.halo-a.halo)*t};
}
// The overcast of a thunderstorm, of snowfall and the night sky (the light hook's own colours).
const overcast={storm:{zenith:[.103,.125,.165],horizon:[.26,.292,.321]},snow:{zenith:[.56,.61,.67],horizon:[.75,.78,.81]},
  night:{zenith:[.010,.019,.050],horizon:[.054,.080,.125]}};

// The height over which the haze of the air thins above its floor [m].
export const hazeHeight=120;
// Clouds lowered towards the ground (the cloud height of the F2 window below 60 %) lie on the
// land as mist: its extinction per metre at the floor and the height over which it thins.
export function mist(cloudHeight){
  const settle=1-smoothstep(0,.6,cloudHeight);
  return [.045*settle*settle+.004*settle,8+140*cloudHeight];
}

// Per frame: settings (renderer.settings) and weather {night, storm, snowing, snowCover};
// dt in seconds drives how fast the roads get wet in rain and dry afterwards.
export function makeLighting(){
  let wetness=0;
  function update(settings,weather,dt=0){
    const realism=settings.realism??{};
    const elevation=settings.sunElevation,sun=sunVector(settings.sunAzimuth,elevation);
    const {night=false,storm=false,snowing=false,snowCover=0}=weather;
    // Rain wets the roads within seconds; they dry over a few minutes. Melting snow keeps them damp.
    const target=storm?1:snowing?.35:snowCover>.02?.25*snowCover:0;
    const rate=target>wetness?1/6:1/150;
    wetness+=(target-wetness)*(1-Math.exp(-Math.max(0,dt)*rate));
    if(typeof settings.wetness==='number')wetness=clamp01(settings.wetness);
    const overcastLight=storm||snowing;
    const sunPower=overcastLight?0:1;
    // The cloud deck diffuses the sun but still dims at dawn and dusk.
    const diffuseGain=e=>.4+.6*smoothstep(-3,25,e);
    const reach=e=>{
      const sky=overcastLight?scaled(storm?[.92,.97,1.06]:[.97,.99,1.03],(storm?.42:.55)*diffuseGain(e)):skyIrradiance(e);
      const direct=scaled(sunColour(e),sunPower);
      return {sky,direct,level:luminance(sky)+luminance(direct)*Math.max(0,Math.sin(e*radians))};
    };
    const now=reach(elevation),reference=reach(Math.max(elevation,25));
    // Below 25 degrees the land darkens with the sun, but the eye adapts part of the way.
    const level=Math.pow(now.level,.6)*Math.pow(reference.level,.4);
    // The ground throws back the light that falls on it; snow throws back much more.
    const albedo=mixed([.30,.25,.19],[.75,.78,.82],clamp01(snowCover));
    const onGround=now.sky.map((s,i)=>s+now.direct[i]*Math.max(0,sun[2]));
    const ground=onGround.map((g,i)=>g*albedo[i]);
    const sky=night?{...clearSky(-6),...overcast.night}:storm?{...clearSky(elevation),...overcast.storm}:
      snowing?{...clearSky(elevation),...overcast.snow}:clearSky(elevation);
    if(overcastLight&&!night){
      const gain=Math.pow(diffuseGain(elevation),1/2.2);
      sky.zenith=scaled(sky.zenith,gain);
      sky.horizon=scaled(sky.horizon,gain);
    }
    const quiet=night||storm||snowing;
    const low=1-smoothstep(4,30,elevation);
    const fair=settings.weather==='clear'&&!quiet?1-low:0;
    if(fair){
      sky.zenith=mixed(sky.zenith,[.245,.53,.80],fair);
      sky.horizon=mixed(sky.horizon,[.73,.845,.92],fair);
    }
    const sunDisplay=sunColour(elevation).map(v=>Math.pow(Math.max(v,0),1/2.2));
    const zenith=sky.zenith,horizon=sky.horizon,glow=quiet?[0,0,0,0]:sky.glow,anti=quiet?[0,0,0,0]:sky.anti,
      halo=quiet?[0,0,0,0]:[...sunDisplay,sky.halo];
    // The one atmosphere (hazeShader), the same at every height of the eye, by day and by night:
    // per-channel extinction per metre at the floor of the air (blue first) and the height over
    // which it thins; the floor is the land smoothed over some 800 m (cloud-floor.js), so a
    // plateau has the same haze over its fields as the coast has.
    const haze=[...[.00060,.00075,.00090].map(k=>k*(1+.35*low-.34*fair)*(storm?1.3:snowing?1.15:1)),hazeHeight];
    // Falling rain and snow add a grey murk that fills the lowest air under the deck:
    // extinction per metre at the floor and the height over which it thins.
    const murk=storm?[.014,45]:snowing?[.0105,45]:[0,45];
    const aerial=realism.aerial??0;
    return {
      sun,wetness,elevation,
      switches:[realism.skylight??0,aerial,(realism.wet??0)*wetness,realism.grade?1:0],
      sunLight:now.direct,skyLight:now.sky,groundLight:ground,
      // x level ground's luminance, y exposure of the picture, z dry sheen of asphalt, w whether wet reflections are on
      levels:[level,1,(realism.wet??0)*(night||overcastLight?0:.5+.5*low),realism.wet?1:0],
      zenith,horizon,glow,anti,halo,haze,
      // The grade (post.js): S-curve, saturation, split toning, vignette. Night and storm are
      // dark all over and keep their shade; the curve would only crush it.
      grading:night?[.08,1.04,.02,.13]:storm?[.16,1.02,.025,.14]:[.28,1.08,.035,.16],
      // Uniforms of the composite's aerial perspective (hazeShader); null when it is off.
      atmosphere:aerial?{hazeSun:sun,hazeLevel:haze,hazeMurk:[...murk,...mist(settings.cloudHeight??1)],skyZenith:zenith,skyHorizon:horizon,
        skyGlow:glow,skyAnti:anti,skyHalo:halo,hazeGloom:[0,0,0,0],hazeGloomTone:[1,1,1,1],hazeGloomTop:[0]}:null};
  }
  return {update,get wetness(){return wetness}};
}

const noonSun=luminance(sunColour(noonElevation)),noonSky=luminance(skyIrradiance(noonElevation));
const noonLevel=noonSky+noonSun*Math.sin(noonElevation*radians);
const bakedSun=(()=>{const [x,y]=bakedSunlight,l=Math.hypot(x,y);return [x/l,y/l]})();
// The clear sky dome, shared by the splat shader (sky splats, wet mirrors) and the
// composite (the colour of the haze). Display colours: zenith and horizon, the glow on the
// horizon towards the sun and away from it (rgb, strength), the halo round the sun.
export const skyDomeShader=`
uniform vec3 skyZenith,skyHorizon;
uniform vec4 skyGlow,skyAnti,skyHalo;
vec3 skyDome(vec3 d,vec3 sun,float halo){
  float t=clamp((d.z+.045)/.47,0.,1.);
  vec3 c=mix(skyHorizon,skyZenith,pow(t*t*(3.-2.*t),.65));
  float facing=.5+.5*dot(normalize(d.xy+vec2(.00001,0)),normalize(sun.xy+vec2(.00001,0)));
  float band=exp(-max(d.z,0.)*6.);
  c+=band*(skyGlow.rgb*skyGlow.w*facing*facing*facing+skyAnti.rgb*skyAnti.w*(1.-facing)*(1.-facing));
  float around=max(dot(d,sun),0.);
  c+=skyHalo.rgb*skyHalo.w*halo*(pow(around,7.)+1.4*pow(around,60.));
  return c;
}
`;
// Aerial perspective in the composite (engine/pipeline.js, option atmosphere): the one
// atmosphere of the game, the same for every height of the eye and every distance, for land,
// sea, the volume, the cloud layer and smoke alike. Per pixel, from the depth of the frame:
// blue light scatters out first; the air is densest at its floor, the land smoothed over some
// 800 m (cloud-floor.js), and thins upwards, so the integral along the sight line lets high
// ridges stand out against lower ones and leaves the land below a high eye clearer than the
// land at the horizon. Rain and snow (hazeMurk xy) and clouds lowered to mist (hazeMurk zw) are
// more of the same air: denser and lower. The light scattered in takes the colour of the sky at
// the horizon in the same direction (warm towards a low sun, bluish away from it, grey under
// an overcast, dark at night), so that whatever lies far enough off ends in the colour of the
// sky behind it. The frame is display-referred; so are both terms:
//   colour = colour*transmittance + inscatter
// The sky dome is this air seen to its end. A pixel with nothing drawn (distance 60000 and more)
// above the horizon is the dome: only murk and mist lie over it. Below the horizon it is the
// earth beyond what is drawn, at the floor of the air, hazed by its distance.
export const hazeShader=`
uniform vec3 hazeSun;
// x, y, z extinction per metre for red, green and blue at the floor of the air; w the height over
// which it thins.
uniform vec4 hazeLevel;
// Rain or snow: x extinction per metre at the floor, y the height over which it thins; mist of
// lowered clouds: z and w alike.
uniform vec4 hazeMurk;
// The floor of the air (cloud-floor.js: g, the land smoothed over some 800 m) and where it lies.
uniform highp sampler2D hazeFloor;
uniform vec3 hazeFloorBox;
// A storm that shades the air below it (supercell.js): xy the centre of its dark, z how strongly
// it darkens the haze (0 none), w the radius of its full dark; hazeGloomTone: rgb the share of
// the light left in the air there, w the distance over which the dark fades out; hazeGloomTop:
// the height of its anvil (the shade lies below it).
uniform vec4 hazeGloom,hazeGloomTone;
uniform float hazeGloomTop;
// Rain showers (showers.js): their map (r the rain) and where it lies: xy its offset, z one
// over its period, w the strength of the showers (0 none). Rain on the sight line veils
// what lies behind it in grey.
uniform highp sampler2D hazeShowerMap;
uniform vec4 hazeShowers;
// The floor of the clouds at the eye (cloud-floor.js): the showers' rain falls below 130 m over it.
uniform float hazeCloudFloor;
uniform float floodDepth;
${skyDomeShader}
float hazeGround(vec2 xy){return textureLod(hazeFloor,(xy-hazeFloorBox.xy)*hazeFloorBox.z,0.).g;}
// The mean density exp(-max(h,0)/scale) along a path whose height over the floor runs
// straight from a to b (below the floor the air is as dense as at it).
float hazeMean(float a,float b,float scale){
  float low=min(a,b),high=max(a,b);
  if(high<=0.)return 1.;
  float below=low<0.?-low/(high-low):0.,x=max(low,0.)/scale,y=high/scale,e=exp(-x);
  float above=y-x>.001?(e-exp(-y))/(y-x):e*(1.-.5*(y-x));
  return below+(1.-below)*above;
}

void aerialPerspective(vec3 eye,vec3 ray,float distance,out vec3 transmittance,out vec3 inscatter){
  bool open=distance>59999.;
  // Nothing drawn below the horizon: the earth at the floor of the air beyond the drawn land.
  float floorEye=hazeGround(eye.xy);
  if(open)distance=ray.z<-.0001?min(1e6,max(0.,eye.z-floorEye)/-ray.z):1e6;
  bool dome=open&&ray.z>=-.0001;
  // The first 12 metres stay clear.
  float d=max(0.,distance-12.);
  vec3 start=eye+ray*min(distance,12.),end=start+ray*d;
  float h0=start.z-floorEye-8.,h1=end.z-(dome?floorEye:hazeGround(end.xy))-8.;
  // The dome is the clear air seen to its end: only murk and mist lie over it.
  vec3 tau=dome?vec3(0):hazeLevel.rgb*d*hazeMean(h0,h1,hazeLevel.w);
  if(hazeMurk.x>0.)tau+=hazeMurk.x*d*hazeMean(h0,h1,hazeMurk.y);
  if(hazeMurk.z>0.)tau+=hazeMurk.z*d*hazeMean(h0,h1,hazeMurk.w);
  transmittance=exp(-min(tau,vec3(60.)));
  // The colour of the air: the sky at the horizon in this direction. A sight line that rises
  // meets less air than the sky above it: its haze stays near the horizon's colour.
  vec3 tone=skyDome(normalize(vec3(ray.xy,min(ray.z,.02+.3*max(ray.z,0.)))),hazeSun,1.),shade=vec3(1);
  if(hazeGloom.z>0.){
    // Under the storm the air is in its shade: it scatters only the light the storm lets through,
    // dark and greenish grey. Six samples along the sight line as far as it runs below the
    // storm's anvil (12 km at most), each by the share of the light that comes from there. The
    // dome is this air seen to its end: it darkens alike, so land and sky meet in one colour.
    float under=ray.z>.0001?max(0.,hazeGloomTop-start.z)/ray.z:1e6;
    float reach=min(min(d,12000.),under),g=0.,left=1.,step=hazeLevel.g*reach/6.;
    for(int i=0;i<6;i++){
      vec2 at=start.xy+ray.xy*reach*(float(i)+.5)/6.;
      float r=max(0.,length(at-hazeGloom.xy)-hazeGloom.w),next=left*exp(-step);
      g+=(left-next+.001)*exp(-r*r/(hazeGloomTone.w*hazeGloomTone.w));
      left=next;
    }
    shade=mix(vec3(1),hazeGloomTone.rgb,clamp(g/(1.-left+.006)*hazeGloom.z,0.,1.));
    tone*=shade;
  }
  inscatter=tone*(1.-transmittance);
  if(dome)transmittance*=shade;
  if(hazeShowers.w>0.&&!dome){
    // Six places along the sight line within 1.2 km (beyond, and before the open sky, the showers'
    // own shafts in the cloud layer show their rain); rain falls below the cloud base (about 120 m).
    float rain=0.,reach=min(d,1200.);
    for(int i=0;i<6;i++){
      vec3 at=start+ray*reach*(float(i)+.5)/6.;
      rain+=textureLod(hazeShowerMap,at.xy*hazeShowers.z-hazeShowers.xy,0.).r*step(at.z,hazeCloudFloor+130.)/6.;
    }
    float veil=.85*(1.-exp(-rain*reach*.0075));
    // The veil has the grey of the rain in the shower's dim light, a little of the horizon in it.
    vec3 grey=dot(tone,vec3(.27,.58,.15))*vec3(.54,.58,.64);
    transmittance*=1.-veil;
    inscatter=inscatter*(1.-veil)+grey*veil;
  }
  if(floodDepth>0.){
    // Approximate the path to the free surface with the local water plane.
    // Attenuate distant scenery much more than the nearby vehicle.
    float path=min(distance,floodDepth/max(.0001,ray.z));
    vec3 clear=exp(-vec3(.138,.105,.122)*path*smoothstep(0.,.32,floodDepth));
    vec3 water=vec3(.105,.156,.135)*skyHorizon*(.28+.72*exp(-.10*floodDepth));
    transmittance*=clear;
    inscatter=inscatter*clear+water*(1.-clear);
  }
}
`;
export const lightingShader=`
// Lighting by the time of day (lighting.js). litSwitch: x sun and sky light by normal,
// y aerial perspective (in the composite), z wetness of the roads (0 dry .. 1 soaked),
// w lamps brighter than white.
uniform vec4 litSwitch;
// Linear light on level ground (litSun, litSky) and on faces turned down (litGround).
uniform vec3 litSun,litSky,litGround;
// x level ground's luminance (the reference), y unused, z dry sheen, w wet reflections on.
uniform vec4 litLevel;
${skyDomeShader}
// Hook points for other light terms; each splat starts neutral, the shade hook may set them.
// sunShadow: how much the splat lies in the shadow of terrain, rocks or casters (0 lit .. 1
//   shadowed); it takes away only the sun's share, the sky still lights the shade.
float sunShadow=0.;
// skyOcclusion: ambient occlusion of the splat (1 open .. 0 closed in); it takes away sky and
//   ground light, not the sun.
float skyOcclusion=1.;
// foliageBacklight: how much sunlight shines through a leaf towards the eye (1 a thin leaf at
//   the edge of the crown .. 0 deep inside); scales the backlight of soft splats in litColour.
float foliageBacklight=1.;
// leafLight: sunlight shining through a leaf towards the eye, per channel, as a share of litSun
//   (render.js sets it from leafTranslucency and leafGlow of realism-detail.js). It joins the
//   sun's term, so sunShadow takes it away as well.
vec3 leafLight=vec3(0);
// groundWet: how wet the ground is at the splat, 0 dry .. 1 soaked. The light hook sets it from
//   litSwitch.z (the weather) and the rain showers (showers.js) before it calls groundSheen.
float groundWet=0.;
// rainSky: how much of the sky over the splat is the grey deck of a rain shower (0 clear .. 1);
//   a wet floor mirrors that grey instead of the clear sky.
float rainSky=0.;
// The splat's normal: its shortest axis, turned up for level discs and towards the eye for
// walls. Round splats (flatness 0) count as facing up.
vec3 splatNormal(vec3 ax,vec3 ay,vec3 az,vec3 toEye,out float flatness){
  vec3 lens=vec3(length(ax),length(ay),length(az));
  vec3 thin=lens.x<lens.y?(lens.x<lens.z?ax:az):(lens.y<lens.z?ay:az);
  flatness=1.-min(lens.x,min(lens.y,lens.z))/max(.000001,max(lens.x,max(lens.y,lens.z)));
  vec3 n=length(thin)>.000001?normalize(thin):vec3(0,0,1);
  if(abs(n.z)>.7?n.z<0.:dot(n,toEye)<0.)n=-n;
  // Pebbles and grains are too small for their axes to be a surface: they face up with the ground.
  float size=max(lens.x,max(lens.y,lens.z));
  return normalize(mix(vec3(0,0,1),n,smoothstep(.45,.8,flatness)*smoothstep(.10,.30,size)));
}
// The direct sun a face with normal n receives, 0..1 of litSun, after sunShadow. wrap > 0
// lets light reach round the terminator, as through leaves. Stages hand it to the
// composite, which takes it out where the light maps shade them (render.js, stageShade).
float sunReach(vec3 n,float wrap){
  return clamp((dot(n,normalize(sunDirection))+wrap)/(1.+wrap),0.,1.)*(1.-sunShadow);
}
// Sun, sky and ground light on a face with normal n (linear).
vec3 lightOn(vec3 n,float wrap){
  return (litSky*(.5+.5*n.z)+litGround*(.5-.5*n.z))*skyOcclusion+litSun*sunReach(n,wrap);
}
// The colour of a splat in the current light, relative to level ground. Generators baked a
// fixed sun into walls (about 17 % brighter towards ${bakedSun.map(v=>v.toFixed(2))}); baked takes that
// out first. wrap > 0 marks leaves and grass: they also glow when the eye looks towards the sun
// through them (view: from the eye to the splat) when backlit is set (crowns, not the litter
// and tufts on the ground, which would light up as single specks).
vec3 litColour(vec3 color,vec3 n,float wrap,bool baked,vec3 view,bool backlit){
  if(baked)color/=1.+.17*dot(n.xy,vec2(${bakedSun.map(v=>v.toFixed(3))}));
  vec3 light=lightOn(n,wrap);
  if(backlit){
    float through=pow(max(dot(view,normalize(sunDirection)),0.),4.);
    light+=litSun*(.55*through*foliageBacklight*(1.-sunShadow));
  }
  light+=litSun*leafLight*(1.-sunShadow);
  return color*pow(light/max(.01,litLevel.x),vec3(1./2.2));
}
// The clear sky in direction d (display colour, skyDomeShader). The overcast and night skies have no glow.
vec3 skyColourAt(vec3 d){return skyDome(d,normalize(sunDirection),1.);}
// Clouds take the colour of the light: their lit sides the sun's, the rest the sky's.
// Relative to noon on the same side, so the shading the clouds were made with stays, and
// to the eye's adaptation (litLevel.x), so a dusk sky does not turn to mud.
vec3 cloudColour(vec3 color,float direct){
  float share=.2+1.3*direct;
  vec3 light=litSun*.8*share*(1.-sunShadow)+litSky;
  float adapted=clamp(litLevel.x/${noonLevel.toFixed(4)},.45,1.);
  return color*pow(light/((${noonSun.toFixed(4)}*.8*share+${noonSky.toFixed(4)})*adapted),vec3(1./2.2));
}
// Moon and night sky by the normal, relative to level ground (the moon stands where the sun would).
vec3 nightLight(vec3 n){
  vec3 moon=normalize(sunDirection);
  float level=.55+.45*max(moon.z,.2);
  return vec3(.13,.17,.22)*(.55*(.5+.5*n.z)+.45*max(0.,dot(n,moon))+.12*(.5-.5*n.z))/level;
}
// Specular light of a small lamp at 'lamp' seen in a glossy floor at 'at' (Blinn-Phong):
// on a wet road it stretches into a streak towards the eye.
float lampGlint(vec3 at,vec3 toEye,vec3 lamp,float sharpness){
  vec3 toLamp=lamp-at;float d2=dot(toLamp,toLamp);
  vec3 h=normalize(toLamp*inversesqrt(d2)+toEye);
  return pow(max(h.z,0.),sharpness)*(sharpness+8.)*.004/(1.+d2*.0025);
}
// Wet and glossy ground. paved: how well the surface holds a film of water (asphalt 1,
// soil less). Darkens color where it is wet and returns the light the surface mirrors;
// mirror is the share of the surface's own colour it replaces.
vec3 groundSheen(inout vec3 color,vec3 world,vec3 toEye,float paved,bool lampsOn,out float mirror){
  mirror=0.;
  float wet=groundWet*paved;
  float bright=dot(color,vec3(.3,.59,.11));
  // Snow and white slush hold no mirror; grey slush does.
  float dull=smoothstep(.50,.78,bright);
  float pond=paved>.5?smoothstep(.56,.66,.65*snowNoise(world.xy*.13)+.35*snowNoise(world.xy*.61+9.))*smoothstep(.35,1.,groundWet):0.;
  float film=clamp(wet+pond,0.,1.)*(1.-dull);
  color*=1.-(.50+.25*pond)*film;
  vec3 sun=normalize(sunDirection);
  // Raindrops ruffle the film; puddles stay smoother.
  vec2 ruffle=(vec2(snowHash(world.xy*7.1),snowHash(world.yx*5.3+3.))-.5)*mix(.10,.03,pond)*film;
  vec3 n=normalize(vec3(ruffle,1.));
  vec3 r=reflect(-toEye,n);
  float facing=max(dot(n,toEye),.02),fresnel=.02+.98*pow(1.-facing,5.);
  // A dark wet floor mirrors more than its Fresnel term alone: the diffuse light is gone.
  mirror=film*mix(.08+.75*fresnel,.25+.75*fresnel,pond);
  // A film on rough asphalt blurs the mirror image towards the bright horizon; puddles keep it sharp.
  vec3 above=skyColourAt(normalize(vec3(r.xy,max(r.z*mix(.45,.9,pond),.015))));
  // Under a shower the floor mirrors its grey deck, brighter towards the open horizon.
  if(rainSky>0.)above=mix(above,dot(above,vec3(.27,.58,.15))*vec3(.62,.66,.72)*mix(1.,.55,clamp(r.z*2.,0.,1.)),rainSky);
  vec3 light=above*mirror;
  // The sun: a broad sheen on dry asphalt against a low sun, a sharp glint on water.
  float sharp=mix(14.,700.,film),across=max(dot(r,sun),0.);
  // Only real asphalt (paved 1) has the dry sheen; for soil it would pick out single grains.
  float dry=paved>.99?litLevel.z*.22*(1.-film):0.;
  light+=litSun*(1.-sunShadow)*pow(across,sharp)*(dry+film*fresnel*(sharp+8.)*.012*(1.-dull));
  if(film>.01&&lampsOn&&distance(world.xy,eye.xy)<90.){
    float k=mix(60.,420.,pond);vec3 glints=vec3(0);
    // Street lamps: the two of the grid nearest to the point (night-lights.js).
    if(night&&world.x>290.&&world.x<544.&&world.y>-124.&&world.y<124.){
      for(int side=0;side<2;side++){
        vec2 first=vec2(344.,-72.)+(side==0?vec2(18.52,-15.5):vec2(-15.5,18.52));
        ivec2 ij=ivec2(clamp(floor((world.xy-first)/48.+.5),0.,3.));
        vec4 lamp=streetlights[side*16+ij.y*4+ij.x];
        glints+=vec3(1.,.82,.55)*lamp.w*lampGlint(world,toEye,lamp.xyz,k);
      }
    }
    // Head and tail lamps of the nearest traffic.
    for(int i=0;i<4;i++){
      int npc=int(nearbyLightCars[i]);if(npc<0)break;
      mat4 pose=trafficPose[npc];mat3 frame=mat3(pose);vec3 o=pose[3].xyz;
      if(dot(o.xy-world.xy,o.xy-world.xy)>2500.)continue;
      float head=night?1.:.45,tail=(night?.45:.2)+.8*pose[3].w;
      for(int s=0;s<2;s++){
        float x=s==0?-.61:.61;
        glints+=vec3(1.,.95,.86)*head*lampGlint(world,toEye,o+frame*vec3(x,2.10,.70),k);
        glints+=vec3(1.,.10,.03)*tail*lampGlint(world,toEye,o+frame*vec3(x,-2.05,.72),k);
      }
    }
    // The player's tail lamps burn with the headlights and brighten when braking.
    float own=.35*lamps.x+.9*lamps.y;
    if(own>0.)for(int s=0;s<2;s++)
      glints+=vec3(1.,.10,.03)*own*lampGlint(world,toEye,carPos+bodyFrame*vec3(s==0?-.55:.55,-2.16,.62),k);
    light+=glints*film*(.35+.65*fresnel);
  }
  return light;
}
`;
