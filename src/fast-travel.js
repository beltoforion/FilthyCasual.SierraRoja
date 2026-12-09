// Fast travel: the car comes apart into its splats, they fly off as a swarm towards the
// destination, and there the swarm streams in and builds the car again.
//
// Nothing is made or dropped for it. The swarm is one more form of the car's morph set
// (engine/morph.js): every splat that takes part has a dot in a loose cloud around the car,
// in the colour of the splat it is made of. A wave turns the car into that cloud and back
// (the engine's blend); the flight is done by the car's shader hook from a few numbers
// (swarmFly below), so a frame costs the same in every state:
//   stream  the dots lift, draw together into a twisting strand and run off along a
//           direction, the first far ahead of the last, each stretched by its speed
//   veil    dots that rush past the camera along the way of the journey; it covers the
//           moment the car and the camera change place
// makeFastTravel() is the sequence: which of this happens when, where the car stands, and
// what a new destination during it does.
import {scatterForm,morphWave,reverseWave,formFloats} from './engine/morph.js';
import {M} from './materials.js';

export const swarmName='swarm';
// A number in [0,1) for splat i, the same every time.
function chance(i,salt){
  let h=Math.imul(i+1,0x9E3779B1)^Math.imul(salt+1,0x85EBCA6B);
  h^=h>>>16;h=Math.imul(h,0x7FEB352D);h^=h>>>15;h=Math.imul(h,0x846CA68B);h^=h>>>16;
  return (h>>>0)/4294967296;
}
// Adds the swarm to the car's forms (before the renderer is made) and returns its number.
// A share of the splats stays as dots, most of them small, a few several times that; the
// light cones of the lamps and the brake glow take no part and fade where they are. The
// dots lie in a cloud a little larger than the car, none below the road.
export function addSwarmForm(car,{share=.36,size=.0075,spread=1.3,jitter=.42,glow=.35}={}){
  const set=car.morph,base=set.forms[0].records;
  const cone=i=>{const m=base[i*formFloats+15];return m===M.headlampBeam||m===M.brakeGlow};
  const form=scatterForm(base,{seed:7,share,skip:cone,spread,jitter,size,tint:0,gain:1,type:1,material:M.plain,glow});
  const r=form.records;
  for(let i=0;i<set.count;i++){
    const k=i*formFloats;
    if(!(r[k+3]>0))continue;
    // Sizes: seven in ten dots small, a quarter up to twice that, one in twenty larger still.
    const pick=chance(i,91),grow=pick<.7?.7+.5*chance(i,92):pick<.95?1.2+.8*chance(i,92):2+.9*chance(i,92);
    for(let d=4;d<7;d++)r[k+d]*=grow;
    const floor=.03+r[k+4];
    if(r[k+2]<floor)r[k+2]=floor+.35*(floor-r[k+2]);
  }
  return set.add({name:swarmName,...form});
}

// ---- the shader -----------------------------------------------------------------------------
// GLSL for the car's morph hooks (sports-car.js):
//   declarations  before morphSplat: the uniforms and the colour of a dot
//   special       first thing in morphSplat: the swarm's dots take the colours of the form
//                 they are blended with, whichever that is
//   flight        after morphShader: swarmFly(index,p,s,q), called once morphSplat is done
// bindSwarm() sets the uniforms.
export const swarmShader={
declarations:`
// The car's swarm (fast-travel.js). swarmForm: its number among the forms, -1 without one.
// swarmLook: the swarm's share in a splat is x+y*morphTravel. swarmAim: where the stream
// lies from the car (world, unit), w how far it has flown (0 around the car, 1 gone).
// swarmMotion: the way the dots move (world, unit), w the veil's share (0 to 1).
// swarmPace: speed of the leading dots (m/s), metres the veil has run, the stream's reach (m).
// carSolid: 1 the car as it stands, 0 all swarm: scales its lamps and its shadow.
uniform int swarmForm;
uniform vec2 swarmLook;
uniform vec4 swarmAim,swarmMotion;
uniform vec3 swarmPace;
uniform float carSolid;
// How much the current splat is a dot of the swarm (0 to 1): at night a dot shines by itself.
float swarmEmit=0.;
// A dot of the swarm made of a splat with this colour and material: paint, glass, trim
// and lamps keep their own colour, lifted so that dark parts still read; one dot in six
// is a warm spark.
vec3 swarmDot(vec4 own,int index){
  int m=int(own.a);
  vec3 c=own.rgb;
  if(m==M_headlampReflector||m==M_headlampBeam)c=vec3(1.,.93,.78)*1.25;
  else if(m==M_tailLampLens||m==M_brakeGlow)c=vec3(1.,.16,.07)*1.2;
  else if(m==M_screenGlass||m==M_sideGlass)c=c*1.5+vec3(.07,.17,.22);
  else if(m==M_carPaint)c*=1.12;
  else c=c*1.15+vec3(.05,.045,.04);
  uint h=uint(index)*747796405u+2891336453u;h^=h>>16;h*=2246822519u;h^=h>>13;
  float v=float(h&255u)/255.;
  if(((h>>8)&255u)<42u)c=mix(c,vec3(1.,.72,.38),.7);
  return c*(.78+.44*v);
}`,
special:`  // The swarm (fast-travel.js): each dot has the colour of the splat it is made of.
  if(morphFormB==swarmForm)c2.rgb=swarmDot(surface,index);else if(morphFormA==swarmForm)surface.rgb=swarmDot(c2,index);
`,
flight:`
// The flight of the swarm: moves, stretches and thins the splat p, s, q (in the car's frame)
// as far as it is a dot of the swarm.
void swarmFly(int index,inout vec4 p,inout vec4 s,inout vec4 q){
  float share=clamp(swarmLook.x+swarmLook.y*morphTravel,0.,1.),fly=swarmAim.w,veil=swarmMotion.w;
  if(share<=.5||p.w<=0.)return;
  float w=smoothstep(.5,1.,share);
  swarmEmit=w;
  if(fly<=0.&&veil<=0.)return;
  uint h=uint(index)*747796405u+2891336453u;h^=h>>16;h*=2246822519u;h^=h>>13;
  float h1=float(h&1023u)/1023.,h2=float((h>>10)&1023u)/1023.,h3=float((h>>20)&1023u)/1023.;
  h=h*1664525u+1013904223u;h^=h>>15;
  float h4=float(h&1023u)/1023.,h5=float((h>>10)&1023u)/1023.,h6=float((h>>20)&1023u)/1023.;
  mat3 toCar=transpose(bodyFrame);
  vec3 aim=toCar*swarmAim.xyz,way=toCar*swarmMotion.xyz;
  vec3 eyeAt=toCar*(eye-carPos),ahead=toCar*forwardDir;
  float dot0=max(s.x,max(s.y,s.z));
  // The stream. Each dot keeps its share of the way (lead): the first run far ahead, the
  // strand stretches. Around its axis the cloud turns and draws together; it lifts first.
  vec3 centre=vec3(0.,-.05,.7),r=p.xyz-centre;
  float along=dot(r,aim);
  vec3 across=r-along*aim;
  float lead=mix(.12,1.,h1*(.3+.7*h1)),far=swarmPace.z*pow(fly,2.4)*lead;
  float turn=(2.2+2.4*h2)*smoothstep(0.,1.,fly)+.05*far;
  across=across*cos(turn)+cross(aim,across)*sin(turn);
  vec3 lift=toCar*vec3(0.,0.,(.35+.9*h3)*smoothstep(0.,.4,fly));
  vec3 at=centre+lift+aim*(along+far)+across*mix(1.,.3,smoothstep(0.,.6,fly));
  // A dot is drawn out along its way by its speed, and fades as the stream leaves.
  float streak=min(1.4,swarmPace.x*lead*.005),keep=1.-smoothstep(.5+.45*h3,.78+.45*h3,fly);
  float fine=dot0*mix(1.,.6,smoothstep(0.,.5,fly));
  vec3 size=vec3(max(fine,streak),fine,fine);
  // The veil: dots in the view's pyramid before the camera, running along the way of the
  // journey and coming round again; one dot in four takes part.
  float inVeil=smoothstep(.55*h5,.55*h5+.45,veil);
  if(inVeil>0.){
    vec3 right=toCar*rightDir,above=toCar*upDir;
    float depth=3.5+18.*h2*h2,run=fract(h1+swarmPace.y/26.)*26.-13.;
    vec2 spread=1.2*depth*viewport/(2.*focal);
    vec3 veilAt=eyeAt+ahead*depth+right*(2.*h3-1.)*spread.x+above*(2.*h4-1.)*spread.y+way*run;
    at=mix(at,veilAt,inVeil);
    size=mix(size,vec3(max(dot0,.3+.5*h4),.7*dot0,.7*dot0),inVeil);
    keep=mix(keep,h6<.42?1.:0.,inVeil);
    if(dot(aim,way)<0.)way=-way;
    aim=mix(aim,way,inVeil);
  }
  // Close to the camera a dot is short and thin, and none lies in the camera itself: a long
  // splat through the picture plane cannot be drawn. In the air the dots cast no shadow.
  float before=dot(at-eyeAt,ahead);
  size.yz=min(size.yz,vec2(max(.0015,.0035*before)));
  size.x=max(size.y,min(size.x,.2*before));
  keep*=smoothstep(.6,1.6,before);
  if(pass==6)keep*=1.-smoothstep(.1,.35,fly);
  p.xyz=mix(p.xyz,at,w);
  s.xyz=mix(s.xyz,size*(.5+.5*keep),w);
  // A dot that has faded is not drawn at all (a splat without width has no picture).
  p.w=keep<.03||dot0<.0005?0.:p.w*mix(1.,keep,w);
  // In flight the dots glow a little, warm: dark parts of the car still read as light.
  morphGlow+=w*keep*vec3(.18,.10,.04)*smoothstep(0.,.5,max(fly,veil));
  aim=normalize(aim);
  if(size.x>size.y*1.05)q=aim.x>-.9999?normalize(vec4(1.+aim.x,0.,-aim.z,aim.y)):vec4(0.,0.,0.,1.);
}
`};

const flightAtRest=Object.freeze({aim:[0,1,0],motion:[0,1,0],fly:0,veil:0,speed:0,run:0,reach:0});
// Sets the swarm's uniforms for a frame: the car's morph set, the leg the shader draws
// (canonical: forms a < b and t) and the flight (makeFastTravel().flight, or null at rest).
// Returns how much of the car stands as a body (1 the car, 0 all swarm; the shader's carSolid).
export function bindSwarm(shader,set,leg,flight){
  const at=set?set.index(swarmName):-1,f=flight??flightAtRest;
  const share=at<1?0:leg.b===at?leg.t:leg.a===at?1-leg.t:0;
  shader.uniform1i('swarmForm',at);
  shader.uniform2f('swarmLook',at>0&&leg.a===at?1:0,at<1?0:leg.b===at?1:leg.a===at?-1:0);
  shader.uniform4f('swarmAim',f.aim[0],f.aim[1],f.aim[2],f.fly);
  shader.uniform4f('swarmMotion',f.motion[0],f.motion[1],f.motion[2],f.veil);
  shader.uniform3f('swarmPace',f.speed,f.run,f.reach);
  // Lamps and shadow go with the body: gone by the time two thirds of it are dots.
  const solid=1-Math.min(1,share*1.5);
  shader.uniform1f('carSolid',solid);
  return solid;
}

// The camera looks after the swarm: as the stream leaves it rises a little and looks up,
// and comes down again with the stream at the destination. eye and target are changed in place.
export function travelView(eye,target,flight){
  if(!flight)return;
  const k=flight.fly*flight.fly*(3-2*flight.fly);
  eye[2]+=.7*k;target[2]+=2.6*k;
}

// ---- the sequence ---------------------------------------------------------------------------
// Seconds and shares of the sequence.
//   wave     the car comes apart          lift     share of that wave after which the dots start to fly
//   leave    the flight away              hold     the veil alone, the car already at the destination
//   arrive   the flight in                gather   the flight's share left when the car starts to build
//   rebuild  the car builds again
// With these the car is gone 0.9 s after the request, the camera changes place then, and
// the car is whole and free to drive 2.0 s after the request.
export const travelTiming=Object.freeze({wave:.55,lift:.2,leave:.75,hold:.15,arrive:.6,gather:.35,rebuild:.6});
const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)};

// The fast travel of one car.
//   shape   the car's makeMorphState (the caller steps it, before step() here)
//   swarm   number of the swarm among the car's forms (may be set later: travel.swarm);
//           without one the car is simply put at its destination
//   place   (destination) => the car is put there now: the caller sets it down, clears dust
//           and track path, moves the camera; may return the spot it chose ({x,y,angle})
//   body    the car's box in its own frame, for the wave: centre and half width and length;
//           or a function (form) => that box for the form the car leaves and builds again
//           in (a larger vehicle, the plane), null for the car's own
// go(destination,car) starts it: destination {x,y,angle,...}, car {x,y,angle} as it stands.
// Phases: 'leave' (the car comes apart where it is and the swarm runs off towards the
// destination), 'cross' (the car has been put at the destination, the veil covers the
// change), 'arrive' (the swarm runs in from where the journey began and the car builds
// again in the form it had), then 'idle'. While `active` the car must not be driven.
// A new go() during 'leave' only turns the stream towards the new destination; during
// 'cross' or 'arrive' the swarm, as far as it has come, leaves again from where the car now
// is. Neither jumps: all the flight's numbers move on from their present values.
const carBody=Object.freeze({centre:[0,-.05,.6],half:[.95,2.15]});
export function makeFastTravel({shape,swarm=-1,place,timing=travelTiming,reach=95,climb=.42,body=carBody}){
  let phase='idle',home=shape.goal,tint=home,goal=null,hold=0,fly=0,rebuilding=false,heading=0,rise=1;
  // The way of the journey, where the stream lies from the car and the way the dots move
  // (unit vectors on the map); the last two follow their targets without a jump.
  const trip=[0,1],aim=[0,1],motion=[0,1],wantAim=[0,1];
  const flight={aim:[0,1,0],motion:[0,1,0],fly:0,veil:0,speed:0,run:0,reach};
  const rest={a:0,b:0,t:0,wave:null,forward:true};
  const up=Math.sin(climb),flat=Math.cos(climb);
  // The wave of a change between the car and its swarm, starting at the side the stream
  // lies on: as engine/morph.js wants it, described for the blend from the lower form
  // number to the higher.
  function wave(form){
    const s=Math.sin(heading),c=Math.cos(heading),x=aim[0]*c-aim[1]*s,y=aim[0]*s+aim[1]*c,l=Math.hypot(x,y)||1;
    const box=(typeof body==='function'?body(form):body)??carBody;
    const d=[x/l,y/l],far=Math.abs(d[0])*box.half[0]+Math.abs(d[1])*box.half[1],[cx,cy,cz]=box.centre;
    const w=morphWave({from:[cx+d[0]*far,cy+d[1]*far,cz],to:[cx-d[0]*far,cy-d[1]*far,cz],width:.6,wobble:.07,wobbleCell:.22,stagger:.28,
      swell:1,seam:{core:[1,.93,.8],edge:[1,.5,.16],strength:.55,width:.7},sparks:{share:0}});
    return form<swarm?w:reverseWave(w);
  }
  function write(){
    const veil=smooth(.72,1,fly);
    flight.aim[0]=aim[0]*flat;flight.aim[1]=aim[1]*flat;flight.aim[2]=up;
    flight.motion[0]=motion[0]*flat;flight.motion[1]=motion[1]*flat;flight.motion[2]=up*rise;
    flight.fly=fly;flight.veil=veil;
    // Speed of the leading dots: the stream's reach is reach*fly^2.4, run in `leave` seconds.
    flight.speed=reach*2.4*Math.pow(fly,1.4)/timing.leave;
  }
  function settle(){
    phase='idle';goal=null;fly=0;rebuilding=false;flight.run=0;write();
  }
  function cut(){
    const spot=place(goal)??goal;
    heading=spot.angle??0;
    // From here the stream lies towards where the journey began, and comes down.
    aim[0]=wantAim[0]=-trip[0];aim[1]=wantAim[1]=-trip[1];
    phase='cross';hold=timing.hold;rebuilding=false;goal=null;tint=home;
  }
  const travel={
    get swarm(){return swarm},
    set swarm(form){if(phase==='idle')swarm=form},
    get phase(){return phase},
    get active(){return phase!=='idle'},
    // Whether the car stands in the world as a body: other cars see it, it can be hit.
    get solid(){return phase==='idle'||shape.weight(swarm)<1},
    // Whether other cars have to heed the place the car stands at: not the place it has
    // left as a swarm, but the one it is arriving at, so that none drives into the spot
    // on which it builds again.
    get claims(){return phase!=='leave'||shape.weight(swarm)<1},
    // The form the car builds again in. Set during a journey (a change of car asked for
    // meanwhile), the car arrives in that form.
    get home(){return home},
    set home(form){
      home=tint=form;
      if(phase==='arrive'&&rebuilding)shape.goTo(home,{seconds:timing.rebuild,wave:wave(home)});
    },
    // The flight's numbers for bindSwarm(), null at rest. The same object every frame.
    get flight(){return phase==='idle'?null:flight},
    // The destination not yet reached, null once the car stands there.
    get destination(){return goal},
    go(destination,car){
      if(swarm<1){place(destination);return travel}
      const dx=destination.x-car.x,dy=destination.y-car.y,far=Math.hypot(dx,dy);
      if(far>1e-6){trip[0]=dx/far;trip[1]=dy/far}
      else{trip[0]=Math.sin(car.angle??0);trip[1]=Math.cos(car.angle??0)}
      wantAim[0]=trip[0];wantAim[1]=trip[1];
      if(phase==='idle'){
        home=tint=shape.goal;fly=0;rise=1;flight.run=0;
        aim[0]=motion[0]=trip[0];aim[1]=motion[1]=trip[1];
      }
      goal=destination;heading=car.angle??0;
      if(phase!=='leave'){
        phase='leave';rebuilding=false;
        shape.goTo(swarm,{seconds:timing.wave,wave:wave(home)});
      }
      write();
      return travel;
    },
    step(dt){
      if(phase==='idle')return travel;
      // Directions follow their targets within about a fifth of a second.
      const k=1-Math.exp(-dt/.1);
      for(let d=0;d<2;d++){aim[d]+=(wantAim[d]-aim[d])*k;motion[d]+=(trip[d]-motion[d])*k}
      rise+=((phase==='leave'?1:-1)-rise)*k;
      if(phase==='leave'){
        if(fly>0||shape.weight(swarm)>=timing.lift)fly=Math.min(1,fly+dt/timing.leave);
        if(fly>=1&&shape.form===swarm)cut();
      }else if(phase==='cross'){
        hold-=dt;
        if(hold<=0)phase='arrive';
      }else{
        fly=Math.max(0,fly-dt/timing.arrive);
        if(!rebuilding&&fly<=timing.gather){rebuilding=true;shape.goTo(home,{seconds:timing.rebuild,wave:wave(home)})}
        if(fly<=0&&shape.form===home)settle();
      }
      write();
      // The veil runs at 75 m/s.
      flight.run+=75*dt;
      return travel;
    },
    // Ends the journey at once: the car stands whole at its destination.
    finish(){
      if(phase==='idle')return travel;
      if(phase==='leave')place(goal);
      shape.set(home);settle();
      return travel;
    },
    // The leg to draw: the shape's own, except at rest in the swarm, which is drawn as the
    // end of its blend with a form of the car, so the dots keep that form's colours: the
    // form the swarm came from, and once the car has changed place the one it builds again in.
    leg(own){
      if(phase==='idle')return own;
      if(shape.form!==swarm){
        if(shape.to===swarm)tint=shape.from;else if(shape.from===swarm)tint=shape.to;
        return own;
      }
      if(tint===swarm)return own;
      rest.a=Math.min(tint,swarm);rest.b=Math.max(tint,swarm);rest.t=tint<swarm?1:0;
      return rest;
    },
  };
  return travel;
}
