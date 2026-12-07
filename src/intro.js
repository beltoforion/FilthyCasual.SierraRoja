// The start of the game as its showpiece, in two phases.
//
// 1. While the world is generated and the shader programs compile, the player's car
//    gathers out of a drifting swarm of its own splats: the further the loading has come,
//    the more of the car stands, from nose to tail, with a thin glowing seam where its
//    surface closes; at the end its lamps come on. The swarm is drawn by a renderer of its
//    own (introRenderer below: one small shader program, compiled in a moment, before the
//    game's programs are begun) on a canvas of its own over the scene, in a worker: the
//    world's generators block the page for seconds at a time, and the swarm must not stop
//    for them. Without workers or off-screen canvases the same renderer runs on the page
//    and moves on by the time that has passed whenever the page lets it draw.
// 2. When everything is ready the game draws its first frames hidden under that canvas
//    (so the cells of the world around the car are made and the GPU has seen every
//    program before anything shows), then the canvas fades and the world assembles around
//    the car (assemble.js) while the camera eases from the loading orbit into the game's
//    view. The controls are released once the near world stands; the wave runs far ahead.
//
// Any key or click during the assembly ends it at once (driving keys after the release
// drive instead). With prefers-reduced-motion nothing flies: the car fades in as the
// loading goes on, and the world fades in under it. ?intro=0 switches all of it off.
import {makeRallyCar} from './rally.js';
import {rallyRecords} from './sports-car.js';
import {M} from './materials.js';
import {makeAssembly,assembleArrival} from './assemble.js';

// The camera of the intro in the car's frame (x right, y forward, z up, the road at 0), at
// time t (milliseconds since the epoch, the same clock on the page and in the worker):
// a slow orbit round the car (view: {t0, turn0, pace: where it stood when, radians per
// second; still: no orbit}); from view.hand on it eases into the game's view (hand: {at,
// seconds, angle, radius, height, target, fov}; angle counted on from the orbit's, not
// wrapped) while the orbit runs out.
// Written into out {eye,target,fov}. Self-contained: its source also runs in the worker.
export function introPose(view,t,out){
  const pace=view.still?0:view.pace;
  let angle=view.turn0,radius=6.3,height=1.8,tx=0,ty=.1,tz=.7,fov=.86;
  if(!view.hand)angle+=pace*(t-view.t0)/1000;
  else{
    const h=view.hand,dt=Math.min(h.seconds,Math.max(0,(t-h.at)/1000)),u=dt/h.seconds,e=u*u*u*(u*(6*u-15)+10);
    const from=view.turn0+pace*(h.at-view.t0)/1000;
    // The orbit slows down evenly and stands when the game's view is reached.
    angle=from+pace*(dt-dt*dt/(2*h.seconds))+(h.angle-(from+pace*h.seconds/2))*e;
    radius+=(h.radius-radius)*e;height+=(h.height-height)*e;
    tx+=(h.target[0]-tx)*e;ty+=(h.target[1]-ty)*e;tz+=(h.target[2]-tz)*e;fov+=(h.fov-fov)*e;
  }
  out.eye[0]=radius*Math.cos(angle);out.eye[1]=radius*Math.sin(angle);out.eye[2]=height;
  out.target[0]=tx;out.target[1]=ty;out.target[2]=tz;out.fov=fov;
  return out;
}

// The renderer of the loading swarm. scope: {requestAnimationFrame, post(message)}; pose:
// introPose. Returns the function that takes its messages:
//   {type:'init',canvas,records,count,width,height,view,still,materials}   the car's records (16 floats each)
//   {type:'size',width,height}      pixels of the canvas
//   {type:'progress',value}         how far the loading has come, 0 to 1
//   {type:'hand',hand}              the game's view to ease into (see introPose)
//   {type:'stop'}
// Self-contained (no name from outside its body but pose): its source is the worker's program.
export function introRenderer(scope,pose){
  const texels=6,row=2048,band=.1,stagger=.12,run=1+band+stagger;
  let gl=null,canvas=null,count=0,program=null,uniforms={},orderBuffer=null,data=null;
  let order=null,keys=null,sorted=null,buckets=new Uint32Array(65537);
  let target=0,shown=0,clock=0,last=0,pace=1,view=null,still=false,stopped=false,ready=false;
  let frames=0,slow=0,longest=0,reported=0,began=0;
  // The pauses of more than a tenth of a second: when (ms after the start) and how long (ms).
  const pauses=[];
  const now=()=>performance.timeOrigin+performance.now();
  const cam={eye:[0,0,0],target:[0,0,0],fov:.86};
  const backdrop=[.043,.047,.051];
  const vertex=`#version 300 es
precision highp float;precision highp int;
uniform highp sampler2D data;
uniform vec3 eye,rightDir,upDir,forwardDir,backdrop;
uniform vec2 viewport;
uniform float focal,clock,progress,mirror,lampsOn,veil;
uniform ivec4 materials;
uniform ivec2 lampMaterials;
in vec2 corner;in float splat;
out vec2 local;out vec4 pigment;
vec3 rotateQ(vec3 v,vec4 q){return v+2.*cross(q.yzw,cross(q.yzw,v)+q.x*v);}
vec4 record(int k){return texelFetch(data,ivec2(k%${row},k/${row}),0);}
void main(){
  int k=int(splat)*${texels};
  vec4 p=record(k),s=record(k+1),q=record(k+2),c=record(k+3),home=record(k+4),more=record(k+5);
  // How far the splat has come from its place in the swarm (0) to its place in the car (1),
  // and the light of the seam: the line behind which every splat has landed.
  float e=1.,seam=0.;
  vec3 at=p.xyz;
  if(more.z<.5){
    float lead=progress*${run.toFixed(2)},arg=clamp((lead-more.x-${stagger.toFixed(2)}*more.y)/${band.toFixed(2)},0.,1.);
    e=arg*arg*(3.-2.*arg);
    // The swarm: a flat disc of dust that turns slowly round the car and draws in as the car
    // grows. A grain leaves it on a bowed way, and comes down on its place from a little above.
    float r=home.x*(1.-.3*progress),turn=home.y+home.w*clock;
    vec3 from=vec3(r*cos(turn),r*sin(turn),home.z+.07*sin(.4*clock+more.w));
    at=mix(from,p.xyz,e);
    at.xy+=vec2(-from.y,from.x)*.3*sin(3.14159265*e)*(1.-e);
    at.z+=.3*sin(3.14159265*e)*e;
    float behind=(lead-${(band+stagger).toFixed(2)}-more.x)*4.3;
    seam=e>.9?exp(-behind*behind/.0011)+.14*exp(-behind*behind/.02):0.;
  }
  // In the swarm every splat is a grain of dust, one or two centimetres across; it takes its
  // own size and shape as it lands.
  float landed=e*e*e;
  s.xyz=mix(vec3(.004+.005*fract(more.w*7.31)),s.xyz*.7,landed);
  float below=1.;
  if(mirror>.5){below=.13*exp(-1.6*max(at.z,0.));at.z=-at.z;}
  vec3 delta=at-eye;
  float z=dot(delta,forwardDir),alpha=p.w*below*veil;
  // Dust close to the eye would be large and soft: it thins out instead.
  // In the disc it is faint; it lights up as it sets out.
  if(more.z<.5)alpha*=mix((.22+.68*smoothstep(0.,.3,e))*smoothstep(1.4,3.6,z),1.,landed);
  if(z<.3||alpha<.002){gl_Position=vec4(3.,3.,3.,1.);return;}
  vec2 slope=vec2(dot(delta,rightDir),dot(delta,upDir))/z;
  vec3 jx=(rightDir-slope.x*forwardDir)*focal/z,jy=(upDir-slope.y*forwardDir)*focal/z;
  vec3 ax=rotateQ(vec3(s.x,0,0),q),ay=rotateQ(vec3(0,s.y,0),q),az=rotateQ(vec3(0,0,s.z),q);
  if(mirror>.5){ax.z=-ax.z;ay.z=-ay.z;az.z=-az.z;}
  vec3 a=vec3(dot(jx,ax),dot(jx,ay),dot(jx,az)),b=vec3(dot(jy,ax),dot(jy,ay),dot(jy,az));
  float xy=dot(a,b),xx=dot(a,a)+.22,yy=dot(b,b)+.22;
  alpha*=sqrt(clamp(dot(cross(a,b),cross(a,b))/max(.000001,xx*yy-xy*xy),0.,1.));
  float l=sqrt(xx),m=xy/l;
  local=corner*2.8;
  gl_Position=vec4((slope*focal+vec2(l*local.x,m*local.x+sqrt(max(.09,yy-m*m))*local.y))*2./viewport,0,1);
  // The light of a dark studio: a soft lamp above and in front, a dim floor below.
  vec3 colour=c.rgb,view=normalize(eye-at),lamp=normalize(vec3(.3,.42,.86));
  int kind=int(c.a);
  if(more.z>.5)colour=c.rgb;
  else if(kind==materials.x||kind==materials.y||kind==materials.z){
    vec3 n;
    if(kind==materials.y)n=normalize(vec3(p.x*.12,p.y<0.?-.63:.70,.82));
    else if(kind==materials.z)n=normalize(vec3(sign(p.x),0.,.31));
    else{
      float top=smoothstep(.43,.88,p.z),side=smoothstep(.67,.99,abs(p.x));
      n=normalize(vec3(sign(p.x)*side,sign(p.y)*smoothstep(1.65,2.09,abs(p.y)),.18+top*(1.-side*.91)));
    }
    vec3 back=reflect(-view,n);
    float fresnel=pow(1.-clamp(dot(n,view),0.,1.),4.),gloss=pow(max(0.,dot(back,lamp)),kind==materials.x?54.:85.);
    vec3 room=mix(vec3(.05,.052,.056),vec3(.50,.54,.58),smoothstep(-.09,.20,back.z));
    vec3 lit;
    if(kind==materials.x)lit=mix(colour*(.74+.26*max(0.,dot(n,lamp))),room,.05+.25*fresnel)+vec3(1.,.92,.76)*(.5*gloss+.07*pow(max(0.,dot(back,lamp)),10.));
    else{
      vec3 cabin=mix(vec3(.07,.08,.08),vec3(.24,.27,.27),smoothstep(.98,1.46,p.z));
      lit=mix(cabin,mix(vec3(.10,.12,.125),room,smoothstep(-.05,.08,back.z)),.2+.4*fresnel)+vec3(.55*gloss)+.1*(colour-vec3(.2));
    }
    colour=mix(colour*.62,lit,landed);
  }else{
    // Lamps come on when the car is whole.
    if(kind==lampMaterials.x)colour=mix(colour*.67,vec3(1.,.165,.055)*1.25,.82*lampsOn*e);
    else if(kind==lampMaterials.y)colour=mix(colour*.5,(vec3(.68,.75,.84)+colour*.27)*1.08,lampsOn*e);
    else colour*=mix(.62,.9,landed);
  }
  colour+=vec3(1.,.86,.62)*.7*seam;
  // Far splats sink into the dark: the cloud has depth.
  colour=mix(colour,backdrop,.8*smoothstep(7.5,17.,z));
  pigment=vec4(colour,alpha);
}`;
  const fragment=`#version 300 es
precision highp float;
in vec2 local;in vec4 pigment;
out vec4 pixel;
void main(){
  float r=dot(local,local);
  if(r>7.84)discard;
  float a=exp(-.5*r)*pigment.a;
  // A grain of noise below one step of brightness: the soft light on the floor shows no bands.
  float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
  pixel=vec4((pigment.rgb+grain/200.)*a,a);
}`;
  // A number in [0,1) for splat i, the same every time.
  function chance(i,salt){
    let h=Math.imul(i+1,0x9E3779B1)^Math.imul(salt+1,0x85EBCA6B);
    h^=h>>>16;h=Math.imul(h,0x7FEB352D);h^=h>>>15;h=Math.imul(h,0x846CA68B);h^=h>>>16;
    return (h>>>0)/4294967296;
  }
  function init(m){
    canvas=m.canvas;view=m.view;still=!!m.still;
    canvas.width=m.width;canvas.height=m.height;
    gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'high-performance'});
    if(!gl){scope.post({type:'failed'});stopped=true;return}
    const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);return s};
    program=gl.createProgram();
    gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));
    gl.bindAttribLocation(program,0,'corner');gl.bindAttribLocation(program,1,'splat');
    gl.linkProgram(program);
    // The car's splats that take part: not the light cones of its lamps, which are large and faint.
    const records=m.records,skip=new Set(m.materials.skip),ids=[];
    for(let i=0;i<m.count;i++)if(records[16*i+3]>0&&!skip.has(records[16*i+15]))ids.push(i);
    count=ids.length;
    // After the car's splats: the pool of light on the studio floor, two flat splats.
    const total=count+2,rows=Math.ceil(total*texels/row);
    data=new Float32Array(rows*row*4);
    let near=Infinity,far=-Infinity;
    for(const i of ids){near=Math.min(near,records[16*i+1]);far=Math.max(far,records[16*i+1])}
    ids.forEach((i,n)=>{
      const k=n*texels*4,y=records[16*i+1],z=records[16*i+2];
      data.set(records.subarray(16*i,16*i+16),k);
      data[k+7]=0;
      // Its place in the swarm: a flat cloud, denser towards the middle, turning slowly.
      const r=1.9+4.6*Math.pow(chance(n,1),.62),lift=chance(n,3)+chance(n,7)-1;
      data[k+16]=r;data[k+17]=6.283185307179586*chance(n,2);
      data[k+18]=.95+(.25+.2*r)*lift;
      data[k+19]=(.05+.05*chance(n,4))*(2.6/(1+r*.45));
      // When it lands: from the nose to the tail, low parts a little before high ones.
      data[k+20]=.82*(far-y)/(far-near)+.18*Math.min(1,z/1.8);data[k+21]=chance(n,5);data[k+22]=0;data[k+23]=6.283185307179586*chance(n,6);
    });
    [[5.2,.9,[.105,.098,.09]],[2.3,.75,[.13,.12,.105]]].forEach(([size,opacity,colour],n)=>{
      const k=(count+n)*texels*4;
      data.set([0,.1,0,opacity,size/.7,size*1.25/.7,.01,0,1,0,0,0,...colour,0],k);
      data[k+22]=1;
    });
    const texture=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,row,rows,0,gl.RGBA,gl.FLOAT,data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    const quad=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    order=new Float32Array(total);keys=new Uint16Array(count);sorted=new Float32Array(count);
    order[count]=count;order[count+1]=count+1;
    orderBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,orderBuffer);gl.bufferData(gl.ARRAY_BUFFER,order,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,1,gl.FLOAT,false,0,0);gl.vertexAttribDivisor(1,1);
    gl.useProgram(program);
    for(const name of ['data','eye','rightDir','upDir','forwardDir','backdrop','viewport','focal','clock','progress','mirror','lampsOn','veil','materials','lampMaterials'])
      uniforms[name]=gl.getUniformLocation(program,name);
    gl.uniform1i(uniforms.data,0);gl.uniform3f(uniforms.backdrop,...backdrop);
    gl.uniform4i(uniforms.materials,m.materials.paint,m.materials.screen,m.materials.side,-1);
    gl.uniform2i(uniforms.lampMaterials,m.materials.tail,m.materials.head);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.disable(gl.DEPTH_TEST);
    gl.clearColor(...backdrop,1);
    last=began=now();ready=true;
    scope.requestAnimationFrame(frame);
  }
  // The splats from far to near for the eye: their places as the shader moves them.
  function sort(progress,forward){
    const lead=progress*run,pull=1-.3*progress;
    let low=Infinity,high=-Infinity;
    for(let n=0;n<count;n++){
      const k=n*texels*4;
      let arg=(lead-data[k+20]-stagger*data[k+21])/band;
      arg=arg<0?0:arg>1?1:arg;
      const e=arg*arg*(3-2*arg);
      let x=data[k],y=data[k+1],z=data[k+2];
      if(e<1){
        const r=data[k+16]*pull,turn=data[k+17]+data[k+19]*clock,fx=r*Math.cos(turn),fy=r*Math.sin(turn);
        const fz=data[k+18]+.07*Math.sin(.4*clock+data[k+23]),arc=Math.sin(Math.PI*e),bow=.3*arc*(1-e);
        x=fx+(x-fx)*e-fy*bow;y=fy+(y-fy)*e+fx*bow;z=fz+(z-fz)*e+.3*arc*e;
      }
      const depth=x*forward[0]+y*forward[1]+z*forward[2];
      sorted[n]=depth;
      if(depth<low)low=depth;if(depth>high)high=depth;
    }
    const scale=65535/Math.max(1e-6,high-low);
    buckets.fill(0);
    for(let n=0;n<count;n++){const key=65535-Math.floor((sorted[n]-low)*scale);keys[n]=key;buckets[key+1]++}
    for(let b=0;b<65536;b++)buckets[b+1]+=buckets[b];
    for(let n=0;n<count;n++)order[buckets[keys[n]]++]=n;
  }
  function frame(){
    if(stopped)return;
    scope.requestAnimationFrame(frame);
    const t=now(),gap=t-last;last=t;
    frames++;if(gap>50)slow++;if(gap>longest)longest=gap;
    if(gap>100&&pauses.length<48)pauses.push(Math.round(t-began),Math.round(gap));
    if(t-reported>1500){scope.post({type:'frames',frames,slow,longest:Math.round(longest),shown,pauses});reported=t}
    // By the time that has passed, in steps of a twentieth of a second at most: a pause (the
    // driver shows no frame while it links a program) never shows as a leap. After one the
    // motion comes back gently, over half a second.
    if(gap>120)pace=0;
    const step=Math.min(.05,gap/1000);
    pace=Math.min(1,pace+step/.5);
    const dt=step*pace*pace*(3-2*pace);
    // The car follows the loading without its leaps, and is whole a moment after the loading is.
    shown+=(target-shown)*(1-Math.exp(-dt/(target>=1?.3:1.1)));
    if(target-shown<.0004)shown=target;
    if(!still)clock+=dt;
    const progress=still?1:shown;
    pose(view,t,cam);
    const e=cam.eye,d=[cam.target[0]-e[0],cam.target[1]-e[1],cam.target[2]-e[2]],len=Math.hypot(...d);
    const forward=[d[0]/len,d[1]/len,d[2]/len],flat=Math.hypot(forward[0],forward[1]);
    const right=[forward[1]/flat,-forward[0]/flat,0],up=[-forward[0]*forward[2]/flat,-forward[1]*forward[2]/flat,flat];
    const w=canvas.width,h=canvas.height,fov=cam.fov+(w<h?.28:0);
    sort(progress,forward);
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,order);
    gl.uniform3f(uniforms.eye,e[0],e[1],e[2]);gl.uniform3f(uniforms.forwardDir,...forward);
    gl.uniform3f(uniforms.rightDir,...right);gl.uniform3f(uniforms.upDir,...up);
    gl.uniform2f(uniforms.viewport,w,h);gl.uniform1f(uniforms.focal,h/(2*Math.tan(fov/2)));
    gl.uniform1f(uniforms.clock,clock);gl.uniform1f(uniforms.progress,progress);
    gl.uniform1f(uniforms.lampsOn,Math.min(1,Math.max(0,(shown-.985)/.015)));
    // Without motion the car is there from the start and clears with the loading.
    gl.uniform1f(uniforms.veil,still?.12+.88*shown:1);
    // The floor's pool of light, the mirror image in the floor, then the splats themselves.
    gl.uniform1f(uniforms.mirror,0);
    gl.vertexAttribPointer(1,1,gl.FLOAT,false,0,count*4);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,2);
    gl.vertexAttribPointer(1,1,gl.FLOAT,false,0,0);
    gl.uniform1f(uniforms.mirror,1);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
    gl.uniform1f(uniforms.mirror,0);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
    if(frames===1)scope.post({type:'ready'});
  }
  return m=>{
    if(m.type==='init')init(m);
    else if(m.type==='progress')target=Math.max(target,m.value);
    else if(m.type==='size'&&ready){canvas.width=m.width;canvas.height=m.height}
    else if(m.type==='hand'&&view)view.hand=m.hand;
    else if(m.type==='stop'){
      stopped=true;scope.post({type:'frames',frames,slow,longest:Math.round(longest),shown,pauses});
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}

const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const drivingKeys=new Set(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space']);
// Seconds: the fade of the loading canvas, the camera's way into the game's view, when the
// car may be driven (the ground and the road stand around it, the front is 60 m out and
// far faster than any car), how long the game draws
// hidden before the world shows (at least `frames` frames), and the fade without motion.
export const introTiming=Object.freeze({fade:.5,camera:2.9,release:1.2,warm:.9,frames:6,plainFade:.7});

// The intro of a game.
//   stage     the element the scene canvas lies in (the loading canvas is put over it)
//   loading   the progress element: its aria-valuenow (0 to 100) drives the car
//   ground    (x,y) => height of the land, to keep the camera above it
// What the game does with it:
//   route.assemble=intro.wave            the wave of the assembly, for the renderer
//   await intro.begin()                  before the game's shader programs are begun
//   fov=intro.view(eye,target,fov,car)   in the camera: the intro's view while it runs
//   intro.warm(now)                      once the first frame is drawn: whether the world may show
//   intro.open(car)                      the world shows: the assembly starts
//   intro.step(dt)                       every frame; intro.released: whether the car may be driven
// After it, stage.dataset.intro tells how the loading canvas ran (frames, the longest gap
// between two in ms, whether a worker drew them).
export function makeIntro({stage,loading,ground=null,search=globalThis.location?.search??''}){
  const wave=makeAssembly();
  const off=new URLSearchParams(search).get('intro')==='0'||!stage||!globalThis.document;
  const still=!off&&!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // 'off', or in turn: 'loading', 'warming' (the game draws hidden), 'assembling', 'done'.
  let state=off?'off':'loading',canvas=null,worker=null,send=()=>{},observer=null,whenReady=null;
  let warmFrom=0,warmFrames=0,lastFrame=0,cameraDone=false,heading=0,car=null;
  const now=()=>performance.timeOrigin+performance.now();
  const view={t0:0,turn0:-2.2,pace:6.283185307179586/56,still,hand:null},pose={eye:[0,0,0],target:[0,0,0],fov:.86};
  const stats={frames:0,slow:0,longest:0,shown:0,worker:false,warmMs:0,warmFrames:0};
  const pixels=()=>{
    const scale=Math.min(devicePixelRatio,1.35,1500/Math.max(1,stage.clientWidth));
    return [Math.max(1,Math.round(stage.clientWidth*scale)),Math.max(1,Math.round(stage.clientHeight*scale))];
  };
  const resize=()=>{const [width,height]=pixels();send({type:'size',width,height})};
  const note=()=>{stats.state=state;stage.dataset.intro=JSON.stringify(stats)};
  const progress=()=>send({type:'progress',value:Number(loading?.getAttribute('aria-valuenow')??0)/96});
  function makeCanvas(){
    const made=document.createElement('canvas');
    made.id='intro-scene';made.setAttribute('aria-hidden','true');
    Object.assign(made.style,{position:'absolute',inset:'0',width:'100%',height:'100%',zIndex:'4',pointerEvents:'none',background:'#0b0c0d'});
    return made;
  }
  function message(){
    const [width,height]=pixels();
    return {type:'init',records:rallyRecords(car),count:car.count,width,height,view:{...view,hand:null},still,
      materials:{paint:M.carPaint,screen:M.screenGlass,side:M.sideGlass,tail:M.tailLampLens,head:M.headlampReflector,skip:[M.headlampBeam,M.brakeGlow]}};
  }
  // The renderer on the page: without a worker, or when the worker cannot draw.
  function local(){
    worker?.terminate();worker=null;stats.worker=false;
    if(state!=='loading'&&state!=='warming')return;
    const fresh=makeCanvas();
    if(canvas)canvas.replaceWith(fresh);else (stage.querySelector('.shade')??stage.firstElementChild).after(fresh);
    canvas=fresh;
    try{
      const take=introRenderer({requestAnimationFrame:fn=>requestAnimationFrame(fn),post:received},introPose);
      send=m=>take(m);
      take({...message(),canvas});progress();
    }catch{send=()=>{};canvas.remove();canvas=null;whenReady?.()}
  }
  function received(m){
    if(m.type==='frames'){Object.assign(stats,m);delete stats.type;note()}
    else if(m.type==='ready'){stats.firstFrameMs??=Math.round(now()-view.t0);whenReady?.()}
    else if(m.type==='failed'){if(worker)local();else{canvas?.remove();canvas=null;whenReady?.()}}
  }
  function close(){
    observer?.disconnect();observer=null;
    removeEventListener('resize',resize);
    send({type:'stop'});send=()=>{};
    const w=worker;worker=null;
    // The worker reports its last frame count before it goes.
    if(w)setTimeout(()=>w.terminate(),250);
    canvas?.remove();canvas=null;
  }
  function finish(){
    state='done';note();
    removeEventListener('keydown',onKey,true);removeEventListener('pointerdown',skip,true);
  }
  function skip(){
    if(state!=='assembling')return;
    wave.finish();cameraDone=true;close();finish();
  }
  function onKey(e){
    if(e.repeat||['Shift','Control','Alt','Meta','AltGraph'].includes(e.key))return;
    if(intro.released&&drivingKeys.has(e.code))return;
    skip();
  }
  const intro={
    wave,stats,
    get on(){return !off},
    get state(){return state},
    get still(){return still},
    // Whether the car may be driven: always, except from the first frame until the near world stands.
    get released(){return state==='off'||state==='done'||(state==='assembling'&&(still||!wave.active||wave.time>=introTiming.release))},
    // Starts the loading swarm. Resolves when its first frame is drawn (or after 400 ms).
    begin(){
      if(off)return Promise.resolve();
      car=makeRallyCar();
      view.t0=now();
      const shown=new Promise(resolve=>{whenReady=resolve;setTimeout(resolve,400)});
      canvas=makeCanvas();
      (stage.querySelector('.shade')??stage.firstElementChild).after(canvas);
      try{
        if(!canvas.transferControlToOffscreen||!globalThis.Worker||!globalThis.OffscreenCanvas)throw Error('no worker canvas');
        const source=`const take=(${introRenderer.toString()})({requestAnimationFrame:fn=>self.requestAnimationFrame(fn),post:m=>self.postMessage(m)},${introPose.toString()});self.onmessage=e=>take(e.data);`;
        const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
        worker=new Worker(url);
        URL.revokeObjectURL(url);
        worker.onmessage=e=>received(e.data);
        worker.onerror=()=>{if(worker)local()};
        const surface=canvas.transferControlToOffscreen(),first=message();
        worker.postMessage({...first,canvas:surface},[surface,first.records.buffer]);
        send=m=>worker?.postMessage(m);
        stats.worker=true;
      }catch{local()}
      addEventListener('resize',resize);
      if(loading&&globalThis.MutationObserver){
        observer=new MutationObserver(progress);
        observer.observe(loading,{attributes:true,attributeFilter:['aria-valuenow']});
      }
      return shown;
    },
    // The camera: while the intro runs, its own view takes the place of the game's (eye and
    // target are changed in place, the field of view is returned). at: the car {x,y,z,angle}.
    view(eye,target,fov,at){
      if(state==='off'||state==='done'||still||cameraDone)return fov;
      const t=now(),h=view.hand;
      if(!h)heading=at.angle;
      const c=Math.cos(heading),s=Math.sin(heading);
      if(h){
        // The game's view in the frame the car had at the handover: the orbit ends in it. Its
        // angle is counted on from where the orbit comes to rest, by the shorter way round.
        const dx=eye[0]-at.x,dy=eye[1]-at.y,ux=target[0]-at.x,uy=target[1]-at.y;
        const lx=dx*c-dy*s,ly=dx*s+dy*c,angle=Math.atan2(ly,lx);
        h.angle+=wrap(angle-h.angle);
        h.radius=Math.hypot(lx,ly);h.height=eye[2]-at.z;
        h.target[0]=ux*c-uy*s;h.target[1]=ux*s+uy*c;h.target[2]=target[2]-at.z;h.fov=fov;
        // The loading canvas fades while the car still stands: it gets the view as it is now.
        if(h.unsent){h.unsent=false;send({type:'hand',hand:{at:h.at,seconds:h.seconds,angle:h.angle,radius:h.radius,height:h.height,target:[...h.target],fov}})}
        if(t>=h.at+h.seconds*1000){cameraDone=true;return fov}
      }
      introPose(view,t,pose);
      const [ex,ey,ez]=pose.eye,[tx,ty,tz]=pose.target;
      eye[0]=at.x+ex*c+ey*s;eye[1]=at.y-ex*s+ey*c;eye[2]=at.z+ez;
      target[0]=at.x+tx*c+ty*s;target[1]=at.y-tx*s+ty*c;target[2]=at.z+tz;
      if(ground)eye[2]=Math.max(eye[2],ground(eye[0],eye[1])+.35);
      return pose.fov;
    },
    // Called before each frame once the game has drawn one: the first frames stay hidden under the
    // loading canvas, until a few have been drawn and they come evenly (or `warm` seconds have passed).
    warm(time){
      if(state==='off'||state==='done')return true;
      if(state==='loading'){state='warming';warmFrom=lastFrame=time;warmFrames=0;return false}
      if(state!=='warming')return true;
      const gap=time-lastFrame;lastFrame=time;warmFrames++;
      stats.warmMs=Math.round(time-warmFrom);stats.warmFrames=warmFrames;
      return time-warmFrom>=introTiming.warm*1000||(warmFrames>=introTiming.frames&&gap<40);
    },
    // The world shows: the loading canvas fades, the world assembles around the car, the
    // camera leaves its orbit. Any key or click ends it at once.
    open(at){
      if(state==='off'||state==='done'||state==='assembling')return;
      state='assembling';note();
      const fade=still?introTiming.plainFade:introTiming.fade;
      if(!still){
        wave.start(at.x,at.y);
        const from=now();
        // Until the first frame gives the game's view: where the orbit comes to rest.
        view.hand={at:from,seconds:introTiming.camera,angle:view.turn0+view.pace*((from-view.t0)/1000+introTiming.camera/2),
          radius:6.4,height:2,target:[0,1.25,1.1],fov:.86,unsent:true};
        heading=at.angle;
      }
      if(canvas){
        canvas.style.transition=`opacity ${fade}s ease-out`;
        // A frame later, so the fade starts from the opaque canvas.
        requestAnimationFrame(()=>{if(canvas)canvas.style.opacity='0'});
        setTimeout(close,fade*1000+80);
      }
      addEventListener('keydown',onKey,true);addEventListener('pointerdown',skip,true);
      if(still)setTimeout(()=>{if(state==='assembling')finish()},fade*1000);
    },
    // Every frame of the game: the wave runs on; when it and the camera are done, so is the intro.
    step(dt){
      if(state!=='assembling'||still)return;
      if(wave.active)wave.step(dt);
      if(!wave.active&&cameraDone)finish();
    },
    skip,
  };
  return intro;
}
