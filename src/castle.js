// Castillo del Espliego: a castle of the 13th century on the gentle hill of the
// lavender heath, east of the Pista de Poniente. A curtain wall with a
// crenellated wall-walk joins six round and square towers; a gatehouse with two
// flanking towers, machicolations and a portcullis opens onto a drawbridge over
// a dry moat. In the courtyard stand the keep, a great hall, a chapel with a
// bell gable, a well, stables, carts and hay. Everything is built from splats
// once, when the land is made. The drawbridge and its chains are the only
// moving parts: the shader turns them about the hinge (drawbridgeShader), and
// makeCastle() keeps their state while the car drives.
//
// The plan is drawn in a local frame: u points out of the gate (towards the
// road), v to the left of it; heights are absolute. Units are metres.
import {TAU,clamp,random,rgb,shade} from './cloud.js';
import {M} from './materials.js';
import {smooth} from './regions.js';
import {due} from './engine/steps.js';

export const castleCentre={x:-2418,y:52};
// The level of the courtyard, the berm and the approach.
export const courtLevel=56.3;
const Z0=courtLevel,yaw=Math.PI+.2,co=Math.cos(yaw),si=Math.sin(yaw);
export const toWorld=(u,v)=>[castleCentre.x+co*u-si*v,castleCentre.y+si*u+co*v];
export const toLocal=(x,y)=>{const dx=x-castleCentre.x,dy=y-castleCentre.y;return [co*dx+si*dy,-si*dx+co*dy]};

// The centre line of the curtain wall, counter-clockwise; a tower stands on every corner.
const corners=[[30,-24],[30,24],[6,35],[-27,28],[-31,-22],[0,-34]];
const edges=corners.map((a,i)=>{
  const b=corners[(i+1)%corners.length],du=b[0]-a[0],dv=b[1]-a[1],len=Math.hypot(du,dv);
  return {a,b,len,du:du/len,dv:dv/len,nu:dv/len,nv:-du/len};
});
// Wall: half thickness, height of the wall-walk, of the breast wall and of the merlons above the court.
const wall={half:1.3,walk:8.6,breast:1.05,merlon:2.15,parapet:.6};
const towers=[
  {at:0,r:4.4,top:14.5},{at:1,r:4.4,top:14.5},{at:2,half:3.8,top:15.6},
  {at:3,r:5,top:16.4,cone:9.5},{at:4,half:4.2,top:17.2},{at:5,r:4,top:13.4,cone:7.8}
].map(t=>{
  const [u,v]=corners[t.at],e0=edges[(t.at+edges.length-1)%edges.length],e1=edges[t.at];
  // A square tower is turned half way between its two walls.
  return {...t,u,v,turn:Math.atan2(e0.dv+e1.dv,e0.du+e1.du),reach:t.r??t.half*1.15};
});
// The gatehouse sits on the front wall; its passage runs along u.
export const gatehouse={u0:26,u1:35.4,half:6.2,top:13.2,passage:2.1,spring:3,flank:{u:32.6,v:5.6,r:3.2,top:15.2}};
const archRadius=gatehouse.passage*1.6,archShift=archRadius-gatehouse.passage;
const archTop=v=>Z0+gatehouse.spring+Math.sqrt(Math.max(0,archRadius**2-(Math.abs(v)+archShift)**2));
// The moat: the revetted scarp drops from the berm at 6 m from the wall, the
// revetted counterscarp climbs back by 13.2 m; the water stands 1.5 m below the rim.
export const moat={inner:6,foot:6.9,outer:12.6,top:13.2,depth:4.6,water:1.5};
export const waterLevel=Z0-moat.water;
// The drawbridge: hinge in front of the gate, its deck reaching over the moat onto
// its seat on the counterscarp. It starts down early, so that a fast car finds it lowered.
export const bridge={hinge:35.75,length:8.3,half:2.05,top:Z0+.08,abutment:30+moat.top,maxAngle:86*Math.PI/180,
  pulley:{u:35.4,v:2.35,z:Z0+9},lower:110,raise:130,travel:4.5};
const keep={u:-15,v:3,half:6,top:Z0+23.4};
const hall={u:-9.3,v:25.8,turn:Math.atan2(-7,-33),len:8,depth:4,eave:Z0+6.6};
const chapel={u:-13.7,v:-23.3,turn:Math.atan2(-12,31),len:5.4,depth:3.2,eave:Z0+6.2};
const shed={u:13.9,v:-25.8,turn:Math.atan2(10,30),len:8,depth:2.3};
const well={u:6,v:-9};

// Signed distance to the centre line of the curtain wall, negative inside.
export function wallDistance(u,v){
  let best=Infinity,inside=true;
  for(const e of edges){
    const wu=u-e.a[0],wv=v-e.a[1],t=clamp(wu*e.du+wv*e.dv,0,e.len);
    best=Math.min(best,Math.hypot(wu-e.du*t,wv-e.dv*t));
    if(wu*e.nu+wv*e.nv>0)inside=false;
  }
  return inside?-best:best;
}
// A level walk runs round the counterscarp; the glacis falls away beyond it.
const glacis=17;
// Height of the moat at distance d from the wall line.
function moatProfile(d){
  const {inner,foot,outer,top,depth}=moat,floor=Z0-depth;
  if(d<foot)return Z0-depth*(d-inner)/(foot-inner);
  if(d<outer)return floor-.22*Math.sin(Math.PI*(d-foot)/(outer-foot));
  return floor+depth*Math.min(1,(d-outer)/(top-outer));
}
// The natural ground h, levelled to the court and the berm with a wide glacis around it.
export function castleMound(x,y,h){
  if(Math.abs(x-castleCentre.x)>112||Math.abs(y-castleCentre.y)>112)return h;
  const [u,v]=toLocal(x,y);
  return h+(Z0-h)*(1-smooth((wallDistance(u,v)-glacis)/22));
}
// After the roads are graded the castle ground is levelled once more and the
// moat is dug: the embankment of the lane neither fills the moat nor tilts the court.
export function castleMoat(x,y,z){
  if(Math.abs(x-castleCentre.x)>90||Math.abs(y-castleCentre.y)>90)return z;
  const [u,v]=toLocal(x,y),d=wallDistance(u,v);
  if(d>=glacis+12)return z;
  z+=(Z0-z)*(1-smooth((d-glacis)/12));
  if(d<=moat.inner||d>=moat.top)return z;
  return Math.min(z,moatProfile(d));
}

// The castle's grounds for the zone map and the HUD: the castle, its moat and the glacis.
export function inCastleGrounds(x,y){
  if(Math.abs(x-castleCentre.x)>100||Math.abs(y-castleCentre.y)>100)return false;
  return wallDistance(...toLocal(x,y))<30;
}

// ---- The drawbridge while the game runs ----

const ease=t=>t*t*(3-2*t);
const bridgeAxis=[si,-co,0];   // turning about it lifts the tip (+u) upwards
const hingeAt=[...toWorld(bridge.hinge,0),Z0];
const chainEnds=[1,-1].map(side=>{
  const tip=[...toWorld(bridge.hinge+bridge.length-.15,side*1.95),bridge.top+.06];
  const pulley=[...toWorld(bridge.pulley.u,side*bridge.pulley.v),bridge.pulley.z];
  return {tip,pulley};
});
// Turns a world point about the hinge by angle a (the same rotation as the shader).
function turnAboutHinge(p,a){
  const [kx,ky]=bridgeAxis,c=Math.cos(a),s=Math.sin(a);
  const r=[p[0]-hingeAt[0],p[1]-hingeAt[1],p[2]-hingeAt[2]],dot=kx*r[0]+ky*r[1];
  const cross=[ky*r[2],-kx*r[2],kx*r[1]-ky*r[0]];
  return r.map((x,i)=>hingeAt[i]+x*c+cross[i]*s+[kx,ky,0][i]*dot*(1-c));
}
// A point of a chain: share f of its full length from the tip, with the bridge at angle a.
export function chainPoint(side,f,a){
  const {tip,pulley}=chainEnds[side>0?0:1],now=turnAboutHinge(tip,a);
  const full=Math.hypot(...tip.map((x,i)=>x-pulley[i])),span=Math.hypot(...now.map((x,i)=>x-pulley[i]));
  const along=f*full;
  if(along>span)return null;
  const slack=.05*span*(1-a/1.5),t=along/span;
  return now.map((x,i)=>x+(pulley[i]-x)*t-(i===2?slack*4*t*(1-t):0));
}
const glsl=v=>`vec3(${v.map(x=>x.toFixed(4)).join(',')})`;
// Vertex shader part: the deck turns about its hinge, the chains run from its tip to the pulleys.
export const drawbridgeShader=`
uniform float drawbridgeAngle;
const vec3 bridgeHinge=${glsl(hingeAt)},bridgeAxis=${glsl(bridgeAxis)},bridgeSide=${glsl([-si,co,0])};
const vec3 chainTipA=${glsl(chainEnds[0].tip)},chainTipB=${glsl(chainEnds[1].tip)};
const vec3 pulleyA=${glsl(chainEnds[0].pulley)},pulleyB=${glsl(chainEnds[1].pulley)};
void moveDrawbridge(inout vec4 p,inout vec4 q,float m){
  float h=.5*drawbridgeAngle;
  vec4 turn=vec4(cos(h),sin(h)*bridgeAxis);
  if(int(m)==M_drawbridge){
    p.xyz=bridgeHinge+rotateQ(p.xyz-bridgeHinge,turn);
    q=vec4(turn.x*q.x-dot(turn.yzw,q.yzw),turn.x*q.yzw+q.x*turn.yzw+cross(turn.yzw,q.yzw));
    return;
  }
  bool left=dot(p.xyz-bridgeHinge,bridgeSide)>0.;
  vec3 tip0=left?chainTipA:chainTipB,pulley=left?pulleyA:pulleyB;
  vec3 tip=bridgeHinge+rotateQ(tip0-bridgeHinge,turn);
  float span=distance(tip,pulley),along=fract(m)*distance(tip0,pulley);
  // As the bridge rises the chain runs into the wall over its pulley.
  if(along>span){p.w=0.;return;}
  float t=along/span,slack=.05*span*(1.-drawbridgeAngle/1.5);
  p.xyz=mix(tip,pulley,t)-vec3(0,0,slack*4.*t*(1.-t));
}`;

// The castle's state and its masks, kept on the route. lift: 0 bridge down, 1 up.
// The water of the moat: still, dark green-brown, mirroring the sky, the walls and
// the far bank. A splat's colour carries what the mirror needs: r, metres to the
// castle's masonry along the inward normal / 32; g, that normal's direction / 2π;
// b, the height of the masonry above the water / 32; the material's fraction holds
// the metres to the far bank / 16. Needs pondSky, pondReflectance and pondIce (pond-water.js).
export const moatWaterShader=`
void placeMoatWater(vec4 p,vec3 data,float bank,inout vec3 color){
  vec3 view=normalize(p.xyz-eye),r=vec3(view.xy,-view.z);
  float run=max(length(r.xy),.0001),rise=r.z/run,a=data.g*6.2831853;
  float along=dot(r.xy/run,vec2(cos(a),sin(a)));
  // Where the mirrored sightline meets masonry below its top, the water shows stone.
  float up=along>.03?data.r*32./along*rise:1e6;
  float castle=1.-smoothstep(data.b*32.-.4,data.b*32.+.4,up);
  float across=along<-.03?bank*16./(-along)*rise:1e6;
  float rim=1.-smoothstep(1.5,1.8,across);
  float wobble=.86+.14*sin(p.x*3.1+p.y*1.7+seconds*.9)*sin(p.y*2.3-p.x*.8+seconds*.6);
  vec3 stone=vec3(.40,.37,.31)*wobble*(.68+.32*smoothstep(0.,6.,up));
  // Murky moat water: the mirror image is tinted green-brown and a little dimmer than in the ponds.
  vec3 mirrored=mix(pondSky(r),stone,max(castle,.9*rim))*vec3(.80,.84,.66);
  color=mix(vec3(.052,.060,.030),mirrored,.7*pondReflectance(abs(view.z)));
  color=mix(color,vec3(.58,.64,.68)*(.88+.12*snowNoise(p.xy*.7)),pondIce());
}`;

// The mortar bed behind the stones (masonryBed): near by it is lime grey in the
// shade of the recessed joints and has little say against the stones in front of
// it; from afar, where the stones (layer 12) are not drawn, it is the wall itself.
export const masonryBedShader=`
void masonryBed(float z,inout vec3 color,inout float weight){
  float near=1.-smoothstep(45.,125.,z),lime=dot(color,vec3(.3,.59,.11));
  color=mix(color,vec3(1.03,1.01,.95)*lime*.9,.7*near);
  weight=mix(1.,.05,near);
}`;

// A castle stone (masonryStone) is a flat rectangle with rounded corners in the
// plane of its splat, not an ellipse: its Gaussian is wide (the rectangle's edge
// lies at stoneEdge sigma) and cut to the rectangle, so neighbouring stones meet
// along straight joints. The fraction of the material sets how square the
// corners are. The vertex part maps the quad's coordinates onto the stone's own
// (length, height) in sigma and shrinks the quad to the rectangle; the fragment
// part drops what lies outside and fades the last pixel, so the joints are smooth.
// The edge in authored sigma; the renderer draws every splat at splatStyle.y
// (0.7) of its size, so on screen the edge lies at 0.625 sigma.
export const stoneEdge=.4375;
export const masonryStoneVertex=`
flat out vec4 stoneFrame;
flat out vec3 stoneShape;
void shapeStone(float f,vec3 a,vec3 b,float yy,float l,float m,inout float reach,vec2 slope,inout vec2 local){
  // Columns: the screen offsets of one sigma along the stone's length and height.
  mat2 P=mat2(a.y,b.y,a.z,b.z),L=mat2(l,m,0.,sqrt(max(.09,yy-m*m)));
  float det=abs(determinant(P)),pixel=det>1e-6?inversesqrt(det):1.;
  // f of 2 and more marks a solid plate (the harbour's): its face is as dense at the rim
  // as in the middle, so one plate alone closes a wall, and a plate too small to be
  // cut keeps to its own outline instead of spreading as a Gaussian of its full width.
  bool solid=f>1.5;
  f=fract(f);
  float edge=${stoneEdge}/splatStyle.y,c=edge+2.*pixel;
  // Too small or seen edge-on, the stone stays a plain Gaussian.
  if(pixel>.5){
    if(solid&&pass!=6){
      float k=min(1.,1.5*edge/reach);
      local*=k;
      if(exact>0)reach*=k;
      else gl_Position=vec4((slope*focal+L*local)*2./viewport,0,1);
    }
    return;
  }
  mat2 F=inverse(P)*L,G=inverse(F);
  stoneFrame=vec4(F[0],F[1]);
  stoneShape=vec3(edge,solid?-2.-10.*f:2.+10.*f,pixel);
  // The sun view keeps the engine's quad in the light map (the camera's projection
  // below would stamp the stone into it at the wrong place); the fragment clips it.
  if(pass==6)return;
  if(exact>0){
    // Near by the engine bounds the perspective silhouette of the ellipsoid of
    // \`reach\` sigmas, whose middle is not the stone's: bound the ellipsoid through
    // the stone's corners instead, so a stone seen flat from close by stays whole.
    float k=min(1.,1.4143*c/reach);
    local*=k;reach*=k;
    return;
  }
  vec2 r=max(abs(G*vec2(c,c)),abs(G*vec2(c,-c)));
  float k=min(1.,max(r.x,r.y)/reach);
  local*=k;
  vec2 offset=L*local;
  gl_Position=vec4((slope*focal+offset)*2./viewport,0,1);
}`;
export const masonryStoneFragment=`
flat in vec4 stoneFrame;
flat in vec3 stoneShape;
void clipStone(inout float r){
  vec2 q;
  if(exact>0){
    if(abs(rayDirection.x)<1e-5)return;
    q=(rayOrigin-rayOrigin.x/rayDirection.x*rayDirection).yz;
  }else q=mat2(stoneFrame.xy,stoneFrame.zw)*local;
  vec2 a=abs(q)/stoneShape.x;
  float p=abs(stoneShape.y),e=(pow(pow(a.x,p)+pow(a.y,p),1./p)-1.)*stoneShape.x;
  if(e>stoneShape.z)discard;
  // A solid plate (negative exponent): flat across its face.
  if(stoneShape.y<0.)r*=.06;
  r+=8.*smoothstep(-stoneShape.z,stoneShape.z,e);
}`;

export function makeCastle(){
  let lift=1,target=1;
  const blockers=[];
  const gate=toWorld(gatehouse.u1+.6,0);
  const onBridge=(u,v)=>u>gatehouse.u0-1&&u<bridge.abutment+1.5&&Math.abs(v)<3.2;
  function update(){
    const top=bridge.top+bridge.length*Math.sin(ease(lift)*bridge.maxAngle);
    for(const b of blockers){b.r=lift>.2?.95:-9;b.top=top}
  }
  function decide(car){
    const d=Math.hypot(car.x-gate[0],car.y-gate[1]),[u,v]=toLocal(car.x,car.y);
    if(d<bridge.lower||onBridge(u,v))target=0;
    else if(d>bridge.raise)target=1;
  }
  const near=(x,y,reach)=>Math.abs(x-castleCentre.x)<reach&&Math.abs(y-castleCentre.y)<reach;
  return {
    gate,blockers,
    get lift(){return lift},
    get angle(){return bridge.maxAngle*ease(lift)},
    // The ground under a car whose body is at height carZ: the lowered deck carries it.
    ground(x,y,z,carZ){
      if(lift>.02||!near(x,y,60))return z;
      const [u,v]=toLocal(x,y);
      if(u<bridge.hinge-.25||u>bridge.hinge+bridge.length||Math.abs(v)>bridge.half)return z;
      if(carZ!==undefined&&carZ<bridge.top-1.6)return z;
      return Math.max(z,bridge.top);
    },
    // One physics step: the bridge lowers when the car comes near and rises when it has gone.
    step(car,dt){
      decide(car);
      lift=clamp(lift+(target-lift>0?1:-1)*dt/bridge.travel,Math.min(lift,target),Math.max(lift,target));
      update();
    },
    // After a jump (reset, fast travel) the bridge is already where it belongs.
    settle(car){decide(car);lift=target;update()},
    set(value){lift=target=value;update()},
    // Where scenery gives way: 1 on the castle, the moat and the glacis, fading out to 0.
    cover(x,y){
      if(!near(x,y,100))return 0;
      const [u,v]=toLocal(x,y);
      return 1-smooth((wallDistance(u,v)-19)/8);
    },
    // Paved or bare ground without grass tufts: court, gate, scarp and abutment.
    paving(x,y){
      if(!near(x,y,75))return 0;
      const [u,v]=toLocal(x,y),d=wallDistance(u,v);
      if(u>gatehouse.u0-3&&u<bridge.abutment+2.2&&Math.abs(v)<3.4)return 1;
      if(d<-wall.half)return .82;
      return d>4.4&&d<moat.top+.6?1:0;
    },
    // Whether a ground-cover cell of the given size reaches into the moat or onto
    // its revetments: its tufts would stand on a plane through the cell's centre,
    // in the air over the water or inside the walls, so it grows nothing.
    moatCell(x,y,size){
      if(!near(x,y,90))return false;
      const d=wallDistance(...toLocal(x,y)),reach=.5*size+.35;
      return d+reach>moat.inner&&d-reach<moat.top+.15;
    },
    // A car that has gone into the water is pulled out onto the lane before the bridge.
    rescue(car){
      if(car.z>waterLevel-.5||!near(car.x,car.y,60))return null;
      const d=wallDistance(...toLocal(car.x,car.y));
      if(d<moat.inner-.5||d>moat.top+.5)return null;
      const [x,y]=toWorld(bridge.abutment+10,0);
      return {x,y,angle:Math.atan2(-co,-si)};
    },
    // The coarse terrain lattice gives way to the castle's walk round the moat
    // (out to moat.top+8), so it does not stretch a skin over the moat.
    skin(x,y){
      if(!near(x,y,100))return 0;
      const [u,v]=toLocal(x,y);
      return 1-smooth((wallDistance(u,v)-moat.top-1.5)/6);
    },
    inGrounds:inCastleGrounds,
    local:toLocal,world:toWorld,distance:(x,y)=>wallDistance(...toLocal(x,y)),
  };
}

// ---- Building ----

const sunDir=(()=>{const v=[-.32,.82,1.04],n=Math.hypot(...v);return v.map(c=>c/n)})();
// Baked light of a face whose outward normal is (nu,nv,nz) in the local frame.
const lit=(nu,nv,nz=0)=>{
  const n=Math.hypot(nu,nv,nz)||1,x=co*nu-si*nv,y=si*nu+co*nv;
  return .80+.24*(x*sunDir[0]+y*sunDir[1]+nz*sunDir[2])/n;
};
const sunLocal=(()=>{const h=Math.hypot(sunDir[0],sunDir[1]);return [(co*sunDir[0]+si*sunDir[1])/h,(-si*sunDir[0]+co*sunDir[1])/h,sunDir[2]/h]})();
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

const tones=['c6b08d','b9a384','cdb795','ae9d81','c2a47f','b5a790','bfa889'].map(rgb);
// Warm limestone and sandstone of the rubble, a few reddish stones among them;
// the ashlar of quoins and dressings is paler and cleaner; the bed is lime mortar.
// Buff, ochre and grey, every twelfth stone reddish.
const rubble=['c2ad8a','b9a585','b3a68f','aba395','a49e92','bea47c','b2976f','c8b898','b1a690','bcaa88','a9997f','b8a789'].map(rgb);
const reddish=['a98068','a27a68','ad8a70'].map(rgb);
const ashlarTone=rgb('cbbd9d'),bleached=rgb('d8cfba');
// The bed carries the rubble's average colour: from afar, where the stones are not drawn, it is the wall.
const bedTone=rubble.reduce((a,c)=>a.map((v,i)=>v+c[i]/rubble.length),[0,0,0]);
const grimeTone=rgb('6a6152'),dampTone=rgb('6d6a4c'),lichenGold=rgb('b8923e'),lichenGrey=rgb('8e977c');
// Value noise in world space, so no two walls weather alike.
function hash3(i,j,k){
  let h=Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(k,1103515245);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function noise3(x,y,z){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),f=x-i,g=y-j,h=z-k;
  const a=f*f*(3-2*f),b=g*g*(3-2*g),c=h*h*(3-2*h);
  const l=(di,dj,dk)=>hash3(i+di,j+dj,k+dk);
  const x00=l(0,0,0)+(l(1,0,0)-l(0,0,0))*a,x10=l(0,1,0)+(l(1,1,0)-l(0,1,0))*a;
  const x01=l(0,0,1)+(l(1,0,1)-l(0,0,1))*a,x11=l(0,1,1)+(l(1,1,1)-l(0,1,1))*a;
  return (x00+(x10-x00)*b)+((x01+(x11-x01)*b)-(x00+(x10-x00)*b))*c;
}
// Weathering of a stone at world (x,y,z) on a face from zg (its foot) to zt (its top):
// mottling, sun-bleached heights, rain streaks from the top, damp and moss at the
// foot, lichen in patches, and the extra grime given by the face.
function weather(c,x,y,z,zg,zt,grime=0){
  // Stretches of wall a little darker or yellower than others, and pale, sun-bleached heights.
  c=shade(c,.86+.18*noise3(x*.12,y*.12,z*.18)+.08*noise3(x*.5+7,y*.5,z*.6));
  c=mix(c,bleached,.22*smooth((z-zg-5)/10)*noise3(x*.08+3,y*.08,1));
  const streak=smooth((noise3(x*3.1,y*3.1,z*.05+5)-.55)/.18)*Math.exp(-Math.max(0,zt-z)/5);
  c=mix(c,grimeTone,Math.min(.7,.5*streak+grime));
  // The foot stays damp: darker, with moss in patches.
  const low=1-smooth((z-zg)/2.8);
  if(low>0)c=mix(shade(c,1-.24*low),dampTone,low*(.15+.4*noise3(x*.7+9,y*.7,z*.7)));
  const lichen=noise3(x*.9+31,y*.9,z*.9);
  const spot=noise3(x*1.7+31,y*1.7,z*1.7);
  if(lichen>.6&&spot>.62)c=mix(c,noise3(x*.2,y*.2,7)>.5?lichenGold:lichenGrey,Math.min(.38,(spot-.62)*2.2));
  return c;
}
const mortar=rgb('6e6455'),mossy=rgb('5f6a3c'),grime=rgb('5a5448');
const slate=rgb('4b515a'),tile=rgb('a65a3c'),timber=rgb('5b4331'),darkTimber=rgb('3b2b20'),iron=rgb('2d2b29');
const straw=rgb('cdb46a'),opening=rgb('231c17'),lamp=rgb('3a2a1c');
const gold=rgb('e0b53a'),red=rgb('b5231f');

// Grime washed down from sills: a list of {s, z, w (half width), len (how far
// it runs), k (strength)} on a face gives its stain(s,z).
const drips=list=>(s,z)=>{
  let g=0;
  for(const d of list)if(z<d.z)g=Math.max(g,d.k*Math.exp(-(((s-d.s)/d.w)**2))*Math.exp(-(d.z-z)/d.len));
  return g;
};

// Courses lie at the same heights everywhere, so walls and towers bond.
const courseBase=Z0-7,courseTops=[courseBase];
{const r=random(9101);for(let k=0;k<200;k++)courseTops.push(courseTops[k]+(r(0,1)<.1?r(.34,.42):r(.18,.33)))}
const courseAt=z=>{let k=Math.max(0,Math.floor((z-courseBase)/.42)-2);while(k<courseTops.length-2&&courseTops[k+1]<=z)k++;return k};

function makeKit(cloud,rand){
  function add(u,v,z,sx,sy,sz,c,a=0,op=.995,layer=8,gu=0,gv=0,mat=0){
    const [x,y]=toWorld(u,v);
    cloud.add(x,y,z,sx,sy,sz,c,a+yaw,op,layer,co*gu-si*gv,si*gu+co*gv,mat);
  }
  function stroke(A,B,width,c,op=.995,mat=0,thick=width){
    cloud.stroke([...toWorld(A[0],A[1]),A[2]],[...toWorld(B[0],B[1]),B[2]],width,c,op,mat,thick);
  }
  // A beam from A to B in overlapping pieces.
  function bar(A,B,width,c,thick=width,step=.3,op=.995,mat=0){
    const n=Math.max(1,Math.ceil(Math.hypot(B[0]-A[0],B[1]-A[1],B[2]-A[2])/step));
    for(let i=0;i<n;i++)stroke(lerp(A,B,Math.max(0,i-.35)/n),lerp(A,B,Math.min(n,i+1.35)/n),width,shade(c,rand(.96,1.04)),op,mat,thick);
  }
  // A horizontal slab of half sizes hu, hv, turned by a.
  function slab(u,v,z,hu,hv,a,c,step=.4,light=1,jitter=.05,layer=8,mat=0){
    const ca=Math.cos(a),sa=Math.sin(a),nu=Math.max(1,Math.round(2*hu/step)),nv=Math.max(1,Math.round(2*hv/step));
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
      const p=-hu+(i+.5)*2*hu/nu,q=-hv+(j+.5)*2*hv/nv;
      add(u+ca*p-sa*q,v+sa*p+ca*q,z,hu/nu*1.05,hv/nv*1.05,.03,shade(c,light*rand(1-jitter,1+jitter)),a,.995,layer,0,0,mat);
    }
  }
  // Coursed rubble (mampostería) with ashlar (sillería) dressings on a face. at(s)
  // gives the face point and its outward normal at station s (0..len); bottom(s),
  // top(s) bound it; holes(s,z) leaves openings. Every stone is one flat splat in
  // the wall plane (a long one two side by side), sized so that neighbours meet
  // at their edges: the stones tile the face and the bed of mortar behind them
  // (masonryBed, little weight in the colour) shows only in the joints. Stones
  // by the openings, at the corners (quoins, long and short in turn over two
  // courses) and in an ashlar face are larger, squarer and paler. The stones are
  // near detail (layer 12); the bed alone is the wall from afar.
  function masonry({at,len,bottom,top,holes=null,jut=0,ground=bottom,stain=null,light=1,quoins=false,ashlar=false,bedded=true}){
    let lo=Infinity,hi=-Infinity;
    for(let s=0;s<=len+.01;s+=Math.min(1,len/2)){lo=Math.min(lo,bottom(s));hi=Math.max(hi,top(s))}
    const beside=(s,z)=>holes&&(holes(s,z+.3)||holes(s,z-.3)||holes(s-.4,z)||holes(s+.4,z));
    function stone(s0,s1,z0,z1,dressed){
      const sm=(s0+s1)/2,zm=(z0+z1)/2;
      if(holes?.(sm,zm))return;
      const [u,v,nu,nv]=at(sm),face=Math.atan2(nv,nu),[x,y]=toWorld(u,v);
      let c=dressed?shade(ashlarTone,rand(.94,1.04)):shade(rand(0,1)<.05?reddish[Math.floor(rand(0,3))]:rubble[Math.floor(rand(0,rubble.length))],rand(.9,1.08));
      c=weather(c,x,y,zm,ground(sm),top(sm),stain?.(sm,zm)??0);
      // Each face is tilted a little, so it catches the light a little differently.
      const t=rand(-.2,.2),tone=light*lit(nu-nv*t,nv+nu*t,rand(-.14,.14)),out=jut+.012+rand(-.006,dressed?.004:.01);
      const hs=(s1-s0)/2,hz=(z1-z0)/2;
      // Now and then a stone has gone, leaving a dark hollow in the core.
      if(!dressed&&rand(0,1)<.004){add(u+nu*(out-.03),v+nv*(out-.03),zm,.02,hs*.9/stoneEdge,hz*.85/stoneEdge,shade(c,tone*.42),face,.97,12,0,0,M.masonryStone+.4);return}
      // A rounded rectangle (masonryStone): rubble with soft corners, ashlar square.
      const corners=dressed?rand(.7,.95):rand(.18,.5);
      add(u+nu*out,v+nv*out,zm,.02,hs/stoneEdge,hz/stoneEdge,shade(c,tone),face,.97,12,0,0,M.masonryStone+corners);
    }
    // Quoins span two courses and alternate long and short; round the corner the
    // other face has the other length, so the corner is bonded.
    const corner=(k,end)=>((k>>1)+end)%2?.82:.46;
    const k0=courseAt(lo);
    for(let k=k0;k<courseTops.length-1&&courseTops[k]<hi;k++){
      const zl=courseTops[k],zh=courseTops[k+1],first=k%2===0||k===k0;
      const pairTop=k%2===0?courseTops[Math.min(courseTops.length-1,k+2)]:zh;
      let s=0,end=len;
      if(quoins||ashlar){
        const a=corner(k,0),b=corner(k,1);
        if(first){
          for(const [q0,q1] of [[0,Math.min(a,len/2)],[Math.max(len-b,len/2),len]]){
            const z0=Math.max(zl,bottom((q0+q1)/2)),z1=Math.min(pairTop,top((q0+q1)/2));
            if(z1-z0>.06)stone(q0+.006,q1-.006,z0+.006,z1-.006,true);
          }
        }
        s=Math.min(a,len/2)+.01;end=Math.max(len-b,len/2)-.01;
        if(len<1.4)continue;
      }else s=-rand(0,.45);
      // Ashlar courses are two rubble courses high.
      if(ashlar&&!first)continue;
      const z1c=ashlar?pairTop:zh;
      while(s<end){
        const long=ashlar?rand(.55,1.05):rand(0,1)<.08?rand(.72,1.02):rand(.22,.66);
        const s0=Math.max(0,s),s1=Math.min(end,s+long);s+=long;
        if(s1-s0<.1)continue;
        const sm=(s0+s1)/2,z0=Math.max(zl,bottom(sm)),z1=Math.min(z1c,top(sm));
        if(z1-z0<.06)continue;
        const dressed=ashlar||beside(sm,(z0+z1)/2);
        // The courses are only roughly level: each stone sits a little high or low.
        const j=dressed?.004:.012,lift=dressed?0:rand(-.01,.01);
        if(!dressed&&z1-z0>.24&&rand(0,1)<.09){
          // Two small stones stacked in one course.
          const zc=z0+(z1-z0)*rand(.4,.6),cut=s0+(s1-s0)*rand(.35,.65);
          stone(s0+j,s1-j,z0+j,zc-j,false);stone(s0+j,cut-j,zc+j,z1-j,false);stone(cut+j,s1-j,zc+j,z1-j,false);
        }else stone(s0+j,s1-j,z0+j+lift,z1-j+lift,dressed);
        // Small packing stones (ripio) wedged in some of the joints.
        if(!dressed&&rand(0,1)<.07&&s1<end){
          const [eu,ev,nu,nv]=at(s1),r=rand(.025,.05),[x,y]=toWorld(eu,ev);
          add(eu+nu*(jut+.008),ev+nv*(jut+.008),z0+rand(.2,.8)*(z1-z0),.015,r,r*rand(.6,.9),
            shade(weather(rubble[Math.floor(rand(0,rubble.length))],x,y,z0,ground(s1),top(s1)),light*lit(nu,nv)*rand(.72,.9)),Math.atan2(nv,nu)+rand(-.4,.4),.95,12);
        }
      }
    }
    if(!bedded)return;
    // The bed: a lattice of flat splats just behind the stones, its rows and
    // columns fitted to the face so that its edges stay on the face.
    const ns=Math.max(1,Math.round(len/.8)),hs=len/ns/2;
    for(let i=0;i<ns;i++){
      const s=(i+.5)*len/ns,b=bottom(s),t=top(s);
      if(t-b<.05)continue;
      const nz=Math.max(1,Math.round((t-b)/.6)),hz=(t-b)/nz/2;
      for(let r=0;r<nz;r++){
        const z=b+(2*r+1)*hz;
        if(holes?.(s,z))continue;
        const [u,v,nu,nv]=at(s),[x,y]=toWorld(u,v);
        const c=weather(shade(bedTone,rand(.95,1.05)),x,y,z,ground(s),t,stain?.(s,z)??0);
        bed(u+nu*jut,v+nv*jut,nu,nv,z,shade(c,light*lit(nu,nv)),hs,hz);
      }
    }
  }
  // The bed behind stones on a face with outward normal (nu,nv), of half sizes hs
  // along the face and hz up it: neighbours overlap enough to seal the wall.
  function bed(u,v,nu,nv,z,c,hs=.42,hz=.3){
    add(u-nu*.01,v-nv*.01,z,.03,hs*1.5,hz*1.4,c,Math.atan2(nv,nu),.99,8,0,0,M.masonryBed);
  }
  // A straight face from (u,v) along (du,dv); its outward normal is (du,dv) turned right.
  const line=(u,v,du,dv)=>s=>[u+du*s,v+dv*s,dv,-du];
  // A cylinder face of radius r around (u,v), from angle a0 over the arc length len.
  const arc=(u,v,r,a0)=>s=>{const a=a0+s/r;return [u+r*Math.cos(a),v+r*Math.sin(a),Math.cos(a),Math.sin(a)]};
  return {add,stroke,bar,slab,masonry,line,arc,bed};
}

// Merlons: n of width m and n-1 (or n on a ring) gaps over the length len.
function battlements(len,closed){
  let n=Math.max(1,Math.round((len+(closed?0:.75))/2.25));
  const gap=closed?len/n*.33:n>1?(len-n*1.5)/(n-1):0,merlon=closed?len/n-gap:1.5;
  const step=merlon+gap;
  return {n,gap,merlon,step,inGap:s=>{const f=((s%step)+step)%step;return n>1&&f>merlon}};
}

export function* addCastle(land,route,{forest,obstacle,floor,slopes,elevation,tint}){
  const rand=random(77123),kit=makeKit(land,rand),{add,stroke,bar,slab,masonry,line,arc,bed}=kit;
  const castle=route.castle;
  const base=Z0-.35;
  // ---- Clear what grew before on the castle ground ----
  const clear=(x,y)=>castle.cover(x,y)>.6;
  const cleared=it=>clear(it.x,it.y);
  forest.fell(route.obstacles,cleared,{solids:cleared});
  {
    const d=land.data;let n=0;
    for(let i=0;i<land.count;i++){if(due())yield;
      const k=15*i;
      if(clear(d[k],d[k+1]))continue;
      if(n!==i)d.copyWithin(15*n,k,k+15);
      n++;
    }
    land.count=n;
  }
  // A narrow slit; some glow at night, where a guard keeps a light.
  const slit=(u,v,a,z,h,glow=rand(0,1)<.3)=>{
    for(let y=0;y<h;y+=.09)add(u,v,z+y,.02,.055,.07,glow?lamp:opening,a,.995,8,0,0,glow?M.streetlampBulb:0);
    dressing(u,v,a,z,h,.06);
  };
  // Dressed stones round an opening of half width w from z to z+h, on a face
  // whose outward normal has the angle a: jambs long and short in turn, a lintel and a sill.
  function dressing(u,v,a,z,h,w){
    const nu=Math.cos(a),nv=Math.sin(a),tu=-nv,tv=nu,[x,y]=toWorld(u,v),tone=lit(nu,nv);
    const ashlar=(t,zc,hs,hz)=>{
      const c=weather(shade(ashlarTone,rand(.93,1.04)),x,y,zc,Z0,zc+4);
      add(u+nu*.012+tu*t,v+nv*.012+tv*t,zc,.02,hs/stoneEdge,hz/stoneEdge,shade(c,tone*rand(.97,1.03)),a,.97,12,0,0,M.masonryStone+rand(.75,.95));
    };
    const n=Math.max(2,Math.round((h+.2)/.34)),hz=(h+.2)/n/2;
    for(let k=0;k<n;k++){
      const zc=z-.1+(2*k+1)*hz;
      for(const side of [-1,1]){const hs=(k+(side>0))%2?.15:.1;ashlar(side*(w+.012+hs),zc,hs-.01,hz-.01)}
    }
    ashlar(0,z+h+.1+.13,w+.27,.12);
    ashlar(0,z-.1-.07,w+.22,.06);
  }
  // Solid footprints for the car, as circles.
  const block=(u,v,r,top)=>{const [x,y]=toWorld(u,v);obstacle(x,y,r,top,Math.min(Z0-.3,route.surface(x,y)))};
  const blockLine=(u0,v0,u1,v1,r,step,top)=>{
    const n=Math.max(1,Math.ceil(Math.hypot(u1-u0,v1-v0)/step));
    for(let i=0;i<=n;i++)block(u0+(u1-u0)*i/n,v0+(v1-v0)*i/n,r,top);
  };

  // ---- Shadows of the buildings on the ground, for the baked light ----
  const solids=[];
  function structureHeight(u,v){
    let h=-Infinity;
    for(const s of solids){
      const du=u-s.u,dv=v-s.v;
      if(s.r){const d=Math.hypot(du,dv);if(d<s.r)h=Math.max(h,s.top+(s.cone?s.cone*(1-d/s.r):0))}
      else if(s.a){
        const t=clamp(du*s.du+dv*s.dv,0,s.len);
        if(Math.hypot(du-s.du*t,dv-s.dv*t)<s.half)h=Math.max(h,s.top);
      }else{
        const c=Math.cos(s.turn),n=Math.sin(s.turn),a=Math.abs(du*c+dv*n),b=Math.abs(-du*n+dv*c);
        if(a<s.hu&&b<s.hv)h=Math.max(h,s.top+(s.ridge?(s.ridge*(1-b/s.hv)):0));
      }
    }
    return h;
  }
  function groundLocal(u,v){
    const d=wallDistance(u,v);
    return d>moat.inner&&d<moat.top?moatProfile(d):Z0;
  }
  // What stands highest on every half metre of the plan, rasterised once for the shadows.
  const grid={u0:-52,v0:-56,step:.5,nu:220,nv:226};
  let heights=null;
  function rasterise(){
    heights=new Float32Array(grid.nu*grid.nv);
    for(let j=0;j<grid.nv;j++)for(let i=0;i<grid.nu;i++){
      const u=grid.u0+i*grid.step,v=grid.v0+j*grid.step;
      heights[j*grid.nu+i]=Math.max(structureHeight(u,v),groundLocal(u,v)+.05);
    }
  }
  function sunShade(u,v,z){
    if(!heights)rasterise();
    for(let t=.6;t<42;t+=.7){
      const pz=z+sunLocal[2]*t;
      if(pz>Z0+32)break;
      const i=Math.round((u+sunLocal[0]*t-grid.u0)/grid.step),j=Math.round((v+sunLocal[1]*t-grid.v0)/grid.step);
      if(i<0||j<0||i>=grid.nu||j>=grid.nv)break;
      if(heights[j*grid.nu+i]>pz)return .6;
    }
    return 1;
  }

  // ---- Plan of the solids ----
  for(const e of edges){if(due())yield;solids.push({a:1,u:e.a[0],v:e.a[1],du:e.du,dv:e.dv,len:e.len,half:wall.half,top:Z0+wall.walk+1.4});}
  for(const t of towers){if(due())yield;solids.push(t.r?{u:t.u,v:t.v,r:t.r,top:Z0+t.top+(t.cone?0:1.6),cone:t.cone}:
    {u:t.u,v:t.v,hu:t.half,hv:t.half,turn:t.turn,top:Z0+t.top+1.6});}
  const g=gatehouse;
  solids.push({u:(g.u0+g.u1)/2,v:0,hu:(g.u1-g.u0)/2,hv:g.half,turn:0,top:Z0+g.top+1.5});
  for(const side of [-1,1]){if(due())yield;solids.push({u:g.flank.u,v:side*g.flank.v,r:g.flank.r,top:Z0+g.flank.top+1.5});}
  solids.push({u:keep.u,v:keep.v,hu:keep.half,hv:keep.half,turn:0,top:keep.top+2.4});
  solids.push({u:hall.u,v:hall.v,hu:hall.len,hv:hall.depth,turn:hall.turn,top:hall.eave,ridge:3.2});
  solids.push({u:chapel.u,v:chapel.v,hu:chapel.len,hv:chapel.depth,turn:chapel.turn,top:chapel.eave,ridge:2.6});

  // ---- The ground: court, berm and the walk round the moat ----
  // Outside the moat the land's own ground (the cover tiles near by, the coarse
  // lattice from afar) goes right up to the rim, with the lane on it. Only a
  // strip along the rim is the castle's: it lies among the solids (layer 8), so
  // that the counterscarp and the water just behind the rim stay hidden behind
  // it; the ground layers let what lies a metre or two behind them show through.
  const courtEarth=rgb('8e7a5e'),track=rgb('a08a6b'),berm=rgb('8b8a5c'),bank=rgb('8a8360');
  // The walk reaches out to where the coarse lattice is whole again (see skin).
  const rim=moat.top+8;
  for(let u=-80;u<=98;u+=.66){if(due())yield;for(let v=-86;v<=86;v+=.66){
    if(due())yield;
    const pu=u+rand(-.2,.2),pv=v+rand(-.2,.2),d=wallDistance(pu,pv);
    if(d>rim||d>moat.inner-.1&&d<moat.top+.02)continue;
    if(d>-wall.half-.2&&d<wall.half+.2&&!(pu>g.u0-1&&Math.abs(pv)<g.passage+.4))continue;
    if(pu>g.u0-.5&&pu<g.u1+.7&&Math.abs(pv)<g.passage+.3)continue;
    const [x,y]=toWorld(pu,pv),z=elevation(x,y),zl=groundLocal(pu,pv);
    let c;
    if(d<-wall.half){
      // Packed earth, worn lighter along the way from the gate to the keep and the hall.
      const worn=Math.max(1-smooth((Math.abs(pv-.35*Math.max(0,8-pu))-3)/3.5)*smooth((pu+7)/3),
        1-smooth((Math.hypot(pu-well.u,pv-well.v)-3)/3));
      c=mix(courtEarth,track,worn*.8);
      c=mix(c,berm,.45*smooth((d+5)/3.5)*(1-worn));
    }else if(d<moat.inner)c=mix(berm,tint(x,y),.25);
    else c=mix(bank,tint(x,y),.55+.45*smooth((d-moat.top)/2.2));
    const light=sunShade(pu,pv,zl+.05)*(.96+.06*Math.sin(pu*1.7+pv*.9));
    const near=Math.max(0,1-Math.abs(d+wall.half)/2.2)*(d<0?1:0);
    c=shade(c,light*rand(.92,1.06)*(1-.12*near));
    if(d<moat.inner){floor(x,y,-.05,.52,.52*.92,.02,c,rand(0,TAU),.98,4);continue}
    // The walk: its outer edge thins out into the land's ground. The material keeps tracks and snow on it.
    // Next to the rim the slope would be taken across the edge of the moat; the walk is level there.
    const [gx,gy]=d<moat.top+1.2?[0,0]:slopes(x,y),fade=1-smooth((d-rim+1.5)/1.5);
    add(pu,pv,z-.03,.56,.5,.02,c,rand(0,TAU),.98*fade,8,co*gx+si*gy,-si*gx+co*gy,M.ground);
  }}
  // Cobbles in the gate passage, over the berm before the gate and around the well.
  const cobble=rgb('9e9584');
  function cobbles(u0,u1,v0,v1,keepIn=()=>true){
    for(let u=u0;u<u1;u+=.21)for(let v=v0;v<v1;v+=.21){
      const pu=u+rand(-.05,.05),pv=v+rand(-.05,.05);
      if(!keepIn(pu,pv))continue;
      const [x,y]=toWorld(pu,pv),r=rand(.08,.12),sh=sunShade(pu,pv,Z0+.05);
      add(pu,pv,elevation(x,y)+.02,r,r*rand(.8,1.05),.035,shade(cobble,sh*rand(.72,1.12)),rand(0,TAU),.99,8);
    }
  }
  cobbles(g.u0-2.5,g.u1+.6,-g.passage-.1,g.passage+.1);
  cobbles(well.u-2.6,well.u+2.6,well.v-2.6,well.v+2.6,(u,v)=>Math.hypot(u-well.u,v-well.v)<2.5&&Math.hypot(u-well.u,v-well.v)>1.2);
  // Reeds and bulrushes where the water meets the revetments, and rafts of water lilies.
  const reedTone=rgb('7c8048'),rush=rgb('5b4a2e'),pad=rgb('4d6a35');
  for(let i=0;i<70;i++){
    if(due())yield;
    const outer=rand(0,1)<.6,o=outer?moat.top-.45-rand(0,.5):moat.inner+.55+rand(0,.5),[cu,cv]=pointOnOffset(o,rand(0,1));
    if(cu>34&&Math.abs(cv)<4)continue;
    const n=Math.floor(rand(6,16));
    for(let k=0;k<n;k++){if(due())yield;
      const a=rand(0,TAU),h=rand(.7,1.6),bu=cu+rand(-.6,.6),bv=cv+rand(-.6,.6);
      stroke([bu,bv,waterLevel-.1],[bu+Math.cos(a)*.18,bv+Math.sin(a)*.18,waterLevel+h],.022,shade(reedTone,rand(.75,1.15)),.95);
      if(k%5===0)add(bu+Math.cos(a)*.15,bv+Math.sin(a)*.15,waterLevel+h-.12,.03,.03,.11,shade(rush,rand(.85,1.1)),a,.95);
    }
  }
  for(let i=0;i<9;i++){
    if(due())yield;
    const [cu,cv]=pointOnOffset(rand(moat.foot+1,moat.outer-1),rand(0,1));
    if(cu>34&&Math.abs(cv)<5)continue;
    for(let k=0;k<Math.floor(rand(8,20));k++){if(due())yield;
      const r=rand(.1,.2),pu=cu+rand(-1.3,1.3),pv=cv+rand(-1.3,1.3);
      add(pu,pv,waterLevel+.015,r,r*.92,.008,shade(pad,rand(.8,1.15)*lit(0,0,1)),rand(0,TAU),.97,12);
      if(rand(0,1)<.18)add(pu+.03,pv,waterLevel+.06,.045,.045,.035,rand(0,1)<.6?rgb('f2efe4'):rgb('e7a7bb'),0,.97,12);
    }
  }
  function pointOnOffset(o,f){
    const total=edges.reduce((a,e)=>a+e.len,0);let s=f*total;
    for(const e of edges){if(s<=e.len)return [e.a[0]+e.du*s+e.nu*o,e.a[1]+e.dv*s+e.nv*o];s-=e.len}
    return corners[0];
  }

  // ---- The revetted scarp of the moat ----
  {
    const floorZ=Z0-moat.depth;
    // The face leans back by 0.9 m over its height (a batter).
    for(let k=courseAt(floorZ-.3);courseTops[k]<Z0+.25;k++){if(due())yield;
      const zm=(courseTops[k]+courseTops[k+1])/2,o=moat.inner+(moat.foot-moat.inner)*clamp((Z0-zm)/moat.depth,0,1)+.05;
      const path=offsetLoop(o);
      if(courseTops[k+1]<waterLevel-.6)continue;
      masonry({at:path.at,len:path.len,bottom:()=>courseTops[k],top:()=>Math.min(courseTops[k+1],Z0+.25),
        ground:()=>waterLevel,bedded:false,stain:()=>.1*smooth((Z0-zm-.5)/1.5)});
    }
    const path=offsetLoop(moat.inner+.45);
    for(let s=.3;s<path.len;s+=.85){if(due())yield;for(let z=waterLevel-.7;z<Z0;z+=.6){if(due())yield;
      const [u,v,nu,nv]=path.at(s),o=(moat.foot-moat.inner)*clamp((Z0-z)/moat.depth,0,1)-.45,[x,y]=toWorld(u,v);
      bed(u+nu*o,v+nv*o,nu,nv,z,shade(weather(bedTone,x,y,z,waterLevel,Z0),lit(nu,nv)));
    }}
    // Coping stones along the edge of the berm.
    const edge=offsetLoop(moat.inner-.1);
    for(let s=0;s<edge.len;s+=.5){if(due())yield;
      const [u,v,nu,nv]=edge.at(s);
      add(u,v,Z0+.25,.32,.28,.045,shade(tones[2],lit(0,0,1)*rand(.88,1.04)),Math.atan2(nv,nu)+Math.PI/2);
    }
    // The car stays out of the berm: a kerb of circles along the top of the scarp.
    for(let s=0;s<edge.len;s+=1.1){if(due())yield;
      const [u,v]=edge.at(s);
      if(u>g.u1-1&&Math.abs(v)<g.passage+.4)continue;
      block(u,v,.5,Z0+.3);
    }
  }
  function offsetLoop(o){
    // The wall line offset by o, with round corners: at(s) -> [u,v,nu,nv].
    const parts=[];let len=0;
    for(let i=0;i<edges.length;i++){
      const e=edges[i],next=edges[(i+1)%edges.length];
      parts.push({s:len,len:e.len,kind:0,e});len+=e.len;
      let a0=Math.atan2(e.nv,e.nu),da=Math.atan2(next.nv,next.nu)-a0;
      while(da<0)da+=TAU;
      parts.push({s:len,len:o*da,kind:1,e,a0});len+=o*da;
    }
    return {len,at:s=>{
      s=((s%len)+len)%len;
      let p=parts[0];
      for(const q of parts)if(q.s<=s)p=q;
      const t=s-p.s,e=p.e;
      if(!p.kind)return [e.a[0]+e.du*t+e.nu*o,e.a[1]+e.dv*t+e.nv*o,e.nu,e.nv];
      const a=p.a0+t/o;
      return [e.b[0]+o*Math.cos(a),e.b[1]+o*Math.sin(a),Math.cos(a),Math.sin(a)];
    }};
  }

  // ---- The revetted counterscarp, and the seat of the bridge on it ----
  {
    const floorZ=Z0-moat.depth,inward=path=>s=>{const [u,v,nu,nv]=path.at(s);return [u,v,-nu,-nv]};
    for(let k=courseAt(waterLevel-.6);courseTops[k]<Z0+.2;k++){if(due())yield;
      const zm=(courseTops[k]+courseTops[k+1])/2,o=moat.outer+(moat.top-moat.outer)*clamp((zm-floorZ)/moat.depth,0,1)-.04;
      const path=offsetLoop(o);
      masonry({at:inward(path),len:path.len,bottom:()=>courseTops[k],top:()=>Math.min(courseTops[k+1],Z0+.2),
        ground:()=>waterLevel,bedded:false,stain:()=>.1*smooth((Z0-zm-.5)/1.5)});
    }
    const back=offsetLoop(moat.top-.4);
    for(let s=.3;s<back.len;s+=.85){if(due())yield;for(let z=waterLevel-.7;z<Z0;z+=.6){if(due())yield;
      const [u,v,nu,nv]=back.at(s),o=-(moat.top-moat.outer)*clamp((Z0-z)/moat.depth,0,1)+.43,[x,y]=toWorld(u,v);
      bed(u+nu*o,v+nv*o,-nu,-nv,z,shade(weather(bedTone,x,y,z,waterLevel,Z0),lit(-nu,-nv)));
    }}
    // Coping stones along the rim, except where the bridge lands.
    const rim=offsetLoop(moat.top+.12);
    for(let s=0;s<rim.len;s+=.5){if(due())yield;
      const [u,v,nu,nv]=rim.at(s);
      if(u>40&&Math.abs(v)<2.9)continue;
      add(u,v,Z0+.1,.32,.26,.04,shade(ashlarTone,lit(0,0,1)*rand(.86,1.02)),Math.atan2(nv,nu)+Math.PI/2);
    }
    // The bridge seat: dressed blocks set into the rim.
    const seat=bridge.abutment;
    for(let i=0;i<4;i++){if(due())yield;for(let j=0;j<7;j++)
      {if(due())yield;add(seat+.25+i*.5,-2.7+(j+.5)*5.4/7,Z0+.04,.27,.42,.05,shade(ashlarTone,lit(0,0,1)*rand(.9,1.03)),0,.99,8);}}
  }

  // ---- The water in the moat ----
  // Each splat of the surface carries what its mirror needs (see moatWaterShader):
  // how far inwards the masonry stands and how high, and how far the far bank is.
  {
    if(!heights)rasterise();
    const standing=(u,v)=>{
      const i=Math.round((u-grid.u0)/grid.step),j=Math.round((v-grid.v0)/grid.step);
      return i<0||j<0||i>=grid.nu||j>=grid.nv?-Infinity:heights[j*grid.nu+i];
    };
    const farFace=moat.outer+(moat.top-moat.outer)*(1-moat.water/moat.depth);
    const nearFace=moat.inner+(moat.foot-moat.inner)*moat.water/moat.depth;
    for(let u=-50;u<=58;u+=.86){if(due())yield;for(let v=-56;v<=56;v+=.86){if(due())yield;
      const pu=u+rand(-.12,.12),pv=v+rand(-.12,.12),d=wallDistance(pu,pv);
      if(d<nearFace-.15||d>farFace+.15)continue;
      const gu=wallDistance(pu+.1,pv)-wallDistance(pu-.1,pv),gv=wallDistance(pu,pv+.1)-wallDistance(pu,pv-.1),gl=Math.hypot(gu,gv)||1;
      const iu=-gu/gl,iv=-gv/gl;
      let hit=30,crest=0;
      for(let t=.4;t<30;t+=.4){
        const h=standing(pu+iu*t,pv+iv*t);
        if(hit===30&&h>Z0+.6)hit=t;
        if(hit<30){crest=Math.max(crest,h-waterLevel);if(t>hit+9)break}
      }
      if(hit===30)crest=Z0+.2-waterLevel;
      const wx=co*iu-si*iv,wy=si*iu+co*iv,turn=((Math.atan2(wy,wx)/TAU)%1+1)%1;
      const bank=Math.min(.99,Math.max(0,farFace-d)/16);
      add(pu,pv,waterLevel,.6,.58,.01,[Math.min(hit,30)/32,turn,Math.min(crest,31)/32],rand(0,TAU),.97,8,0,0,M.moatWater+bank);
      // Rain rings, only near the eye.
      if(rand(0,1)<.3)add(pu+rand(-.3,.3),pv+rand(-.3,.3),waterLevel+.02,.1,.1,.004,[.56,.61,.66],0,.9,12,0,0,M.pondRipple+rand(.01,.99));
    }}
  }

  // ---- The curtain wall ----
  const towerAt=i=>towers.find(t=>t.at===i);
  const W=Z0+wall.walk;
  for(let i=0;i<edges.length;i++){
    if(due())yield;
    const e=edges[i],t0=towerAt(i),t1=towerAt((i+1)%edges.length);
    const runs=[];
    const from=t0.reach-.6,to=e.len-t1.reach+.6;
    if(i===0){runs.push([from,e.len/2-g.half+.4],[e.len/2+g.half-.4,to])}
    else runs.push([from,to]);
    for(const [s0,s1] of runs){if(due())yield;
      const len=s1-s0,ou=e.a[0]+e.du*s0,ov=e.a[1]+e.dv*s0;
      const outer=line(ou+e.nu*wall.half,ov+e.nv*wall.half,e.du,e.dv);
      const innerFace=s=>{const [u,v]=outer(s);return [u-e.nu*2*wall.half,v-e.nv*2*wall.half,-e.nu,-e.nv]};
      const crest=battlements(len,false);
      // Outer face with a battered plinth; it rises into the merlons.
      const plinth=s=>{const [u,v,nu,nv]=outer(s);return [u+nu*.35,v+nv*.35,nu,nv]};
      masonry({at:plinth,len,bottom:()=>base,top:()=>Z0+1.1,quoins:true,ashlar:true});
      const slits=[];
      for(let s=len/2-Math.floor(len/2/6.5)*6.5;s<len-.6;s+=6.5)if(s>=.8)slits.push(s);
      // Rain runs down from the sills of the embrasures and of the slits.
      const sills=[...Array(Math.max(0,crest.n-1)).keys()].map(k=>({s:k*crest.step+crest.merlon+crest.gap/2,z:W+wall.breast,w:.22,len:4.5,k:.42}))
        .concat(slits.map(s=>({s,z:Z0+3,w:.1,len:2.4,k:.3})));
      masonry({at:outer,len,bottom:()=>Z0+1.1,top:()=>W+wall.merlon,ground:()=>Z0,
        holes:(s,z)=>z>W+wall.breast&&crest.inGap(s),stain:drips(sills)});
      // A sloping set-off where the plinth meets the face.
      for(let s=.2;s<len;s+=.5){const [u,v,nu,nv]=outer(s);add(u+nu*.2,v+nv*.2,Z0+1.12,.2,.3,.06,shade(tones[0],lit(nu*.5,nv*.5,1)*rand(.9,1.03)),Math.atan2(nv,nu),.995,8,-nu*.8,-nv*.8)}
      // Arrow slits in the curtain.
      for(const s of slits){
        const [u,v,nu,nv]=outer(s);
        slit(u+nu*.03,v+nv*.03,Math.atan2(nv,nu),Z0+3.1,1.5,false);
      }
      // Putlog holes left by the scaffolding, in rows.
      for(let s=.9+rand(0,.6);s<len-.5;s+=rand(1.6,2.4))for(const z of [Z0+3.05,Z0+5.95]){
        if(rand(0,1)<.25||slits.some(q=>Math.abs(q-s)<.6))continue;
        const [u,v,nu,nv]=outer(s);
        add(u+nu*.014,v+nv*.014,z+rand(-.04,.04),.02,.08/stoneEdge,.075/stoneEdge,shade(opening,1.6),Math.atan2(nv,nu),.97,12,0,0,M.masonryStone+.9);
      }
      // Inner face with putlog holes, and the parapet's inner face.
      masonry({at:innerFace,len,bottom:()=>base,top:()=>W,ground:()=>Z0,
        holes:null,stain:(s,z)=>.1*(1-smooth((z-Z0)/1.5))});
      for(let s=1;s<len-.5;s+=1.6)for(const z of [Z0+2.6,Z0+5.5]){
        const [u,v,nu,nv]=innerFace(s+(z>Z0+4?.8:0));
        add(u+nu*.02,v+nv*.02,z,.02,.1,.1,opening,Math.atan2(nv,nu));
      }
      const parapetIn=s=>{const [u,v]=outer(s);return [u-e.nu*wall.parapet,v-e.nv*wall.parapet,-e.nu,-e.nv]};
      masonry({at:parapetIn,len,bottom:()=>W,top:()=>W+wall.merlon,holes:(s,z)=>z>W+wall.breast&&crest.inGap(s)});
      // Merlon cheeks, copings and the sills of the embrasures.
      for(let k=0;k<crest.n;k++){
        const m0=k*crest.step,m1=m0+crest.merlon;
        for(const [s,dir] of [[m0,-1],[m1,1]]){
          if(s<=0||s>=len)continue;
          for(let z=W+wall.breast+.14;z<W+wall.merlon;z+=.26)for(const o of [.15,.45]){
            const [u,v]=outer(s);
            add(u-e.nu*o,v-e.nv*o,z,.04,.16,.14,shade(tones[k%tones.length],lit(e.du*dir,e.dv*dir)*rand(.9,1.06)),Math.atan2(e.dv*dir,e.du*dir));
          }
        }
        const mEnd=Math.min(m1,len),[u,v]=outer((m0+mEnd)/2);
        slab(u-e.nu*.3,v-e.nv*.3,W+wall.merlon+.04,(mEnd-m0)/2+.05,.36,Math.atan2(e.dv,e.du),tones[k%7],.4,lit(0,0,1),.05);
        if(k<crest.n-1){
          const gm=m1+crest.gap/2,[gu,gv]=outer(gm);
          slab(gu-e.nu*.3,gv-e.nv*.3,W+wall.breast+.03,crest.gap/2+.05,.36,Math.atan2(e.dv,e.du),tones[(k+3)%7],.3,lit(0,0,1),.05);
        }
        // Every second merlon has a slit for the bowmen on the walk.
        if(k%2===1){
          const [su,sv]=outer(Math.min(len-.1,(m0+m1)/2));
          for(let z=W+wall.breast+.25;z<W+wall.merlon-.25;z+=.08)add(su+e.nu*.03,sv+e.nv*.03,z,.02,.05,.06,opening,Math.atan2(e.nv,e.nu));
        }
      }
      // The wall-walk: flagstones between the parapet and the open inner edge.
      for(let s=.3;s<len;s+=.6)for(let o=-wall.half+.3;o<wall.half-wall.parapet;o+=.6){
        const [u,v]=outer(s);
        add(u-e.nu*(wall.half-o),v-e.nv*(wall.half-o),W+.02,.33,.33,.04,shade(tones[3],lit(0,0,1)*rand(.84,1.05)),Math.atan2(e.dv,e.du));
      }
      // The car meets the wall.
      for(let s=0;s<=len;s+=1){const [u,v]=outer(s);block(u-e.nu*wall.half,v-e.nv*wall.half,wall.half+.05,W+wall.merlon)}
    }
  }
  // Stone stairs up to the wall-walk on the inside of the back wall.
  {
    const e=edges[3],start=12,steps=26;
    for(let k=0;k<steps;k++){if(due())yield;
      const s=start+k*.42,z=Z0+(k+1)*wall.walk/steps,u=e.a[0]+e.du*s-e.nu*(wall.half+.7),v=e.a[1]+e.dv*s-e.nv*(wall.half+.7);
      for(let zz=Z0+.15;zz<z;zz+=.36){if(due())yield;add(u-e.nu*.62,v-e.nv*.62,zz,.04,.22,.2,shade(tones[k%7],lit(-e.nu,-e.nv)*rand(.88,1.02)),Math.atan2(-e.nv,-e.nu));}
      slab(u,v,z,.22,.68,Math.atan2(e.dv,e.du),tones[(k+2)%7],.3,lit(0,0,1),.05);
      if(k%3===0)block(u,v,.7,z);
    }
  }

  // ---- Towers ----
  function roundTower(t){
    const {u,v,r,top}=t,zt=Z0+top,crown=!t.cone;
    const circumference=TAU*r;
    // Only the outer part is built where the curtain walls run into the tower.
    masonry({at:arc(u,v,r+.4,0),len:TAU*(r+.4),bottom:()=>base-1,top:()=>Z0+1.3,ashlar:true});
    masonry({at:arc(u,v,r,0),len:circumference,bottom:()=>Z0+1.3,top:()=>zt,ground:()=>Z0,
      stain:s=>.18*Math.max(0,Math.sin(s*1.3+u))**8});
    for(let s=0;s<TAU*(r+.4);s+=.5){const a=s/(r+.4);add(u+(r+.22)*Math.cos(a),v+(r+.22)*Math.sin(a),Z0+1.33,.22,.3,.06,shade(tones[0],lit(Math.cos(a),Math.sin(a),2)),a,.995,8,-Math.cos(a)*.8,-Math.sin(a)*.8)}
    // Slits on the outward side.
    for(let k=0;k<3;k++)for(const a of [Math.atan2(v,u)-.9,Math.atan2(v,u),Math.atan2(v,u)+.9]){
      const z=Z0+3.2+k*3.6+(a%1)*.4;
      if(z>zt-2)continue;
      slit(u+(r+.03)*Math.cos(a),v+(r+.03)*Math.sin(a),a,z,1.3);
    }
    if(crown){
      // A corbelled ring carries a projecting crenellated parapet.
      const R=r+.35,crest=battlements(TAU*R,true);
      for(let s=0;s<TAU*r;s+=.55){const a=s/r;for(const [o,dz] of [[.12,-.55],[.25,-.3]])add(u+(r+o)*Math.cos(a),v+(r+o)*Math.sin(a),zt+dz,.12,.18,.12,shade(tones[1],lit(Math.cos(a),Math.sin(a),-.3)*rand(.9,1.02)),a)}
      masonry({at:arc(u,v,R,0),len:TAU*R,bottom:()=>zt-.15,top:()=>zt+wall.merlon,holes:(s,z)=>z>zt+wall.breast&&crest.inGap(s)});
      masonry({at:s=>{const a=s/R;return [u+(R-.55)*Math.cos(a),v+(R-.55)*Math.sin(a),-Math.cos(a),-Math.sin(a)]},len:TAU*R,
        bottom:()=>zt,top:()=>zt+wall.merlon,holes:(s,z)=>z>zt+wall.breast&&crest.inGap(s)});
      for(let k=0;k<crest.n;k++){
        const s0=k*crest.step,s1=s0+crest.merlon;
        for(const s of [s0,s1]){const a=s/R;for(let z=zt+wall.breast+.14;z<zt+wall.merlon;z+=.26)add(u+(R-.27)*Math.cos(a),v+(R-.27)*Math.sin(a),z,.04,.3,.14,shade(tones[k%7],lit(-Math.sin(a),Math.cos(a))),a+Math.PI/2)}
        for(let s=s0;s<s1;s+=.45){const a=s/R;add(u+(R-.27)*Math.cos(a),v+(R-.27)*Math.sin(a),zt+wall.merlon+.04,.3,.25,.04,shade(tones[2],lit(0,0,1)*rand(.88,1.04)),a)}
        for(let s=s1;s<s0+crest.step;s+=.4){const a=s/R;add(u+(R-.27)*Math.cos(a),v+(R-.27)*Math.sin(a),zt+wall.breast+.03,.3,.22,.04,shade(tones[3],lit(0,0,1)),a)}
      }
      // The roof platform.
      for(let rr=.4;rr<R-.5;rr+=.6)for(let a=0;a<TAU;a+=.6/rr)add(u+rr*Math.cos(a),v+rr*Math.sin(a),zt+.03,.34,.34,.04,shade(tones[3],.92*rand(.85,1.05)),a);
    }else{
      // A conical slate roof over a short eave.
      cone(u,v,r+.55,zt,t.cone);
    }
    block(u,v,r+.15,zt+(t.cone||2));
  }
  function cone(u,v,R,z0,h,c=slate){
    const rows=Math.ceil(Math.hypot(R,h)/.26);
    for(let k=0;k<rows;k++){
      const t=(k+.5)/rows,r=R*(1-t),z=z0+h*t,slope=h/R;
      const n=Math.max(5,Math.ceil(TAU*r/.26));
      for(let j=0;j<n;j++){
        const a=TAU*(j+.5*(k%2))/n,nu=Math.cos(a),nv=Math.sin(a);
        add(u+r*nu,v+r*nv,z,Math.hypot(R,h)/rows*.75,TAU*r/n*.66,.035,
          shade(c,lit(nu*slope,nv*slope,1)*(k%2?.9:1)*rand(.88,1.08)),a,.995,8,-slope*nu,-slope*nv);
      }
    }
    // The eave board and a finial with a little iron pennant.
    for(let a=0;a<TAU;a+=.18/R)add(u+R*Math.cos(a),v+R*Math.sin(a),z0-.05,.05,.12,.1,shade(darkTimber,lit(Math.cos(a),Math.sin(a))),a);
    bar([u,v,z0+h-.3],[u,v,z0+h+1.4],.035,iron,.035,.25);
    add(u,v,z0+h+.1,.09,.09,.09,shade(iron,1.2),0);
    for(let k=0;k<8;k++)add(u+.08+k*.08,v,z0+h+1.2-.02*k,.01,.045,.12-.008*k,shade(red,1),Math.PI/2);
  }
  function squareTower(t){
    const {u,v,half,turn,top}=t,zt=Z0+top,c=Math.cos(turn),s=Math.sin(turn);
    const crest=battlements(2*half+.7,false);
    for(const [a,b] of [[1,0],[0,1],[-1,0],[0,-1]]){
      const nu=a*c-b*s,nv=a*s+b*c,tu=-nv,tv=nu;
      const start=(o)=>[u+nu*o-tu*o,v+nv*o-tv*o];
      const [p0u,p0v]=start(half),plinth=start(half+.4);
      masonry({at:line(plinth[0],plinth[1],tu,tv),len:2*(half+.4),bottom:()=>base-1,top:()=>Z0+1.3,quoins:true,ashlar:true});
      masonry({at:line(p0u,p0v,tu,tv),len:2*half,bottom:()=>Z0+1.3,top:()=>zt,ground:()=>Z0,quoins:true,
        stain:(q,z)=>.2*smooth((z-zt+4)/4)*Math.max(0,Math.sin(q*2.3+a+3*b))**6});
      for(let q=.2;q<2*(half+.4);q+=.5)add(plinth[0]+tu*q-nu*.18,plinth[1]+tv*q-nv*.18,Z0+1.33,.22,.3,.06,shade(tones[0],lit(nu,nv,2)),Math.atan2(nv,nu),.995,8,-nu*.8,-nv*.8);
      // Corbel course and the parapet, flush with a slight overhang.
      const P=start(half+.25);
      for(let q=0;q<2*(half+.25);q+=.5)add(P[0]+tu*q,P[1]+tv*q,zt-.25,.14,.22,.14,shade(tones[1],lit(nu,nv,-.3)),Math.atan2(nv,nu));
      masonry({at:line(P[0]+nu*.1,P[1]+nv*.1,tu,tv),len:2*(half+.35),bottom:()=>zt-.1,top:()=>zt+wall.merlon,
        holes:(q,z)=>z>zt+wall.breast&&crest.inGap(q-.1),quoins:true});
      for(let k=0;k<crest.n;k++){
        const m0=k*crest.step-.1,m1=m0+crest.merlon,mid=(m0+m1)/2;
        for(let q=Math.max(0,m0)+.2;q<m1;q+=.45)add(P[0]+tu*q-nu*.2,P[1]+tv*q-nv*.2,zt+wall.merlon+.04,.25,.3,.04,shade(tones[2],lit(0,0,1)),Math.atan2(nv,nu));
        if(k%2===0)for(let z=zt+wall.breast+.25;z<zt+wall.merlon-.2;z+=.08)add(P[0]+tu*mid+nu*.13,P[1]+tv*mid+nv*.13,z,.02,.05,.06,opening,Math.atan2(nv,nu));
      }
      // Slits and a small arched window high up.
      for(const z of [Z0+3.3,Z0+7.4])slit(u+nu*(half+.03),v+nv*(half+.03),Math.atan2(nv,nu),z,1.2);
      window(u+nu*half,v+nv*half,nu,nv,zt-3.4,.42,1.3,(a+b+t.at)%3===0);
    }
    for(let i=-half+.4;i<half;i+=.6)for(let j=-half+.4;j<half;j+=.6)add(u+c*i-s*j,v+s*i+c*j,zt+.03,.34,.34,.04,shade(tones[3],.92*rand(.85,1.05)),turn);
    block(u,v,half*1.05,zt+2);
    for(const [a,b] of [[1,1],[1,-1],[-1,1],[-1,-1]])block(u+(a*c-b*s)*half*.75,v+(a*s+b*c)*half*.75,half*.45,zt+2);
  }
  // An arched window: a dark (or, at night, lit) opening with a stone frame.
  function window(u,v,nu,nv,z,half,h,lights=false){
    const a=Math.atan2(nv,nu),tu=-nv,tv=nu;
    for(let x=-half;x<=half+.01;x+=.09)for(let y=0;y<h+half*Math.sqrt(Math.max(0,1-(x/half)**2))-.05;y+=.09)
      add(u+nu*.02+tu*x,v+nv*.02+tv*x,z+y,.02,.06,.06,lights?lamp:opening,a,.995,8,0,0,lights?M.streetlampBulb:0);
    for(let y=0;y<h;y+=.2)for(const x of [-half-.1,half+.1])add(u+nu*.05+tu*x,v+nv*.05+tv*x,z+y+.1,.03,.08,.11,shade(tones[2],lit(nu,nv)*1.04),a);
    for(let k=0;k<=8;k++){const b=Math.PI*k/8;add(u+nu*.05+tu*(half+.1)*Math.cos(b),v+nv*.05+tv*(half+.1)*Math.cos(b),z+h+(half+.1)*Math.sin(b),.03,.09,.09,shade(tones[2],lit(nu,nv)*1.04),a)}
    add(u+nu*.12,v+nv*.12,z-.06,.12,half+.18,.05,shade(tones[0],lit(nu,nv,1)),a);
  }
  for(const t of towers){if(due())yield;(t.r?roundTower:squareTower)(t);}

  // ---- The gatehouse ----
  {
    const {u0,u1,half,top,passage,flank}=g,zt=Z0+top;
    const inFlank=(u,v)=>Math.hypot(u-flank.u,Math.abs(v)-flank.v)<flank.r-.1;
    const archHole=(s,z,o)=>Math.abs(s-o)<passage+.05&&z<archTop(s-o)+.05;
    // Front: the bridge recess between the flanking towers, the arch and the chain holes.
    masonry({at:line(u1,-half,0,1),len:2*half,bottom:()=>base,top:()=>zt-1.4,ground:()=>Z0,
      holes:(s,z)=>archHole(s,z,half)||inFlank(u1,s-half)||(Math.abs(s-half-2.35)<.2||Math.abs(s-half+2.35)<.2)&&Math.abs(z-bridge.pulley.z)<.2});
    // Back and the two sides.
    masonry({at:line(u0,half,0,-1),len:2*half,bottom:()=>base,top:()=>zt,ground:()=>Z0,holes:(s,z)=>archHole(s,z,half)});
    for(const side of [-1,1]){if(due())yield;masonry({at:side>0?line(u1,half,-1,0):line(u0,-half,1,0),len:u1-u0,bottom:()=>base,top:()=>zt,ground:()=>Z0});}
    // Voussoirs round both arches: dressed stones set radially on the two arcs of
    // the pointed arch, a keystone at the crown, and long and short jamb stones below.
    for(const uf of [u1+.02,u0-.02]){if(due())yield;
      const nu=uf>u0+1?1:-1,yaw=nu>0?0:Math.PI,[x,y]=toWorld(uf,0),tone=lit(nu,0);
      const ashlar=(v,z,hs,hz,tilt=0)=>{
        const c=weather(shade(ashlarTone,rand(.92,1.04)),x+v,y,z,Z0,Z0+g.spring+5);
        add(uf,v,z,.02,hs/stoneEdge,hz/stoneEdge,shade(c,tone*rand(.97,1.03)),yaw,.97,12,0,tilt,M.masonryStone+rand(.8,.95));
      };
      const top=Math.acos(archShift/archRadius),n=Math.round(archRadius*top/.34),depth=.3;
      for(const side of [-1,1]){if(due())yield;for(let k=0;k<n;k++){
        const al=top*(k+.5)/n,R=archRadius+depth,half=archRadius*top/n/2*(R/archRadius)*.97-.012;
        const v=side*(R*Math.cos(al)-archShift),z=Z0+g.spring+R*Math.sin(al)-.02;
        // The stone's radial axis at angle phi in the (v, z) plane; the splat turns by at most 45 degrees.
        const phi=side>0?al:Math.PI-al,radial=Math.abs(Math.cos(phi))>Math.SQRT1_2;
        const psi=radial?Math.atan(Math.tan(phi)):Math.atan(Math.tan(phi-Math.PI/2));
        radial?ashlar(v,z,depth,half,Math.tan(psi)):ashlar(v,z,half,depth,Math.tan(psi));
      }}
      ashlar(0,archTop(0)+depth+.04,.15,depth+.06);
      for(const side of [-1,1]){if(due())yield;for(let k=0,z=Z0-.05;z<Z0+g.spring-.1;k++){
        const hz=Math.min(.21,(Z0+g.spring-z)/2),hs=(k+(side>0))%2?.26:.17;
        ashlar(side*(passage+.012+hs),z+hz,hs-.012,hz-.012);
        z+=2*hz;
      }}
    }
    // The passage: side walls, a pointed vault and the grooves of the portcullis.
    for(const side of [-1,1]){if(due())yield;masonry({at:side>0?line(u0,passage,1,0):line(u1,-passage,-1,0),len:u1-u0,
      bottom:()=>Z0-.1,top:()=>Z0+g.spring+.1,ground:()=>Z0,light:.62});}
    for(let u=u0+.2;u<u1;u+=.36){if(due())yield;for(let v=-passage;v<=passage;v+=.3){if(due())yield;
      const z=archTop(v),dz=(archTop(Math.min(passage,Math.abs(v)+.05))-archTop(Math.max(0,Math.abs(v)-.05)))/.1;
      add(u,v,z+.05,.2,.18,.04,shade(tones[1],.5*rand(.9,1.05)),0,.995,8,0,Math.sign(v)*dz);
    }}
    for(const side of [-1,1]){if(due())yield;for(let z=Z0;z<archTop(passage)-.1;z+=.1){if(due())yield;add(u1-.8,side*(passage-.03),z,.07,.02,.06,opening,Math.PI/2);}}
    // The portcullis, raised: oak bars with iron points, its foot visible in the arch.
    const pu=u1-.8;
    for(let v=-passage+.15;v<passage;v+=.3){if(due())yield;bar([pu,v,Z0+4],[pu,v,archTop(v)+.4],.045,darkTimber,.045,.25);}
    for(let z=Z0+4.2;z<archTop(0);z+=.45){if(due())yield;bar([pu,-passage,z],[pu,passage,z],.04,darkTimber,.04,.3);}
    for(let v=-passage+.15;v<passage;v+=.3){if(due())yield;stroke([pu,v,Z0+4.02],[pu,v,Z0+3.8],.03,iron,.995,0,.03);}
    // The gate leaves, open against the walls of the passage.
    for(const side of [-1,1]){if(due())yield;for(let u=u1-2.6;u>u1-4.6;u-=.2){if(due())yield;for(let z=Z0+.1;z<Z0+g.spring+.6;z+=.25){
      add(u,side*(passage-.15),z,.1,.04,.14,shade(timber,.62*rand(.88,1.08)*(Math.abs(u-u1+3.6)<.05?.6:1)),Math.PI/2);
    }}}
    // Machicolations on the front: corbels, the dark holes between them and the projecting parapet.
    const mz=zt-1.4;
    for(let v=-half+.3;v<=half-.2;v+=1.1){if(due())yield;
      for(const [o,dz] of [[.2,-.65],[.45,-.35],[.7,-.05]]){if(due())yield;add(u1+o,v,mz+dz,.18,.16,.13,shade(tones[1],lit(1,0,-.4)*rand(.9,1.04)),0);}
      add(u1+.4,v+.55,mz+.05,.3,.38,.04,opening,0);
    }
    const crest=battlements(2*half+1.5,false);
    masonry({at:line(u1+.85,-half-.75,0,1),len:2*half+1.5,bottom:()=>mz+.1,top:()=>zt+wall.merlon,holes:(s,z)=>z>zt+wall.breast&&crest.inGap(s),quoins:true});
    for(const side of [-1,1]){if(due())yield;masonry({at:side>0?line(u1+.85,half+.75,-1,0):line(u1-.6,-half-.75,1,0),len:1.45,bottom:()=>mz+.1,top:()=>zt+wall.merlon});}
    const back=battlements(2*half,false);
    masonry({at:line(u0-.05,half,0,-1),len:2*half,bottom:()=>zt,top:()=>zt+wall.merlon,holes:(s,z)=>z>zt+wall.breast&&back.inGap(s)});
    for(let u=u0+.3;u<u1+.6;u+=.6){if(due())yield;for(let v=-half+.3;v<half+.6;v+=.6){if(due())yield;add(u,v,zt+.03,.34,.34,.04,shade(tones[3],.92*rand(.85,1.05)),0);}}
    for(let k=0;k<crest.n;k++){if(due())yield;const s=k*crest.step+crest.merlon/2;slab(u1+.55,-half-.75+s,zt+wall.merlon+.04,.4,crest.merlon/2,0,tones[2],.4,lit(0,0,1))}
    // The recess for the raised bridge, the chain holes and a carved coat of arms above.
    for(const side of [-1,1]){if(due())yield;
      for(let z=Z0+.2;z<Z0+bridge.length+.4;z+=.3){if(due())yield;add(u1+.03,side*(bridge.half+.32),z,.03,.06,.15,shade(opening,1.4),0);}
      for(let k=0;k<12;k++){if(due())yield;const a=TAU*k/12;add(u1+.06,side*bridge.pulley.v+.24*Math.cos(a),bridge.pulley.z+.24*Math.sin(a),.04,.08,.08,shade(tones[2],lit(1,0)),0)}
      add(u1+.02,side*bridge.pulley.v,bridge.pulley.z,.03,.15,.15,opening,0);
    }
    const shield=(v,z)=>{
      for(let x=-.55;x<=.55;x+=.07)for(let y=-.75;y<=.6;y+=.07){
        if(y<-.2&&Math.hypot(x,(y+.2)*1.0)>.55)continue;
        const stripe=Math.floor((x+.55)/.122)%2===0;
        add(u1+.08,v+x,z+y,.03,.045,.045,shade(stripe?gold:red,lit(1,0)*.92),0);
      }
    };
    shield(0,Z0+bridge.length+1.1);
    // Solids: the gatehouse body and its flanking towers; the passage stays open.
    for(const side of [-1,1]){if(due())yield;
      blockLine(u0,side*(passage+.8),u1,side*(passage+.8),.75,.8,zt+2);
      blockLine(u0,side*(half-.6),u1,side*(half-.6),.7,1.2,zt+2);
    }
    for(const side of [-1,1]){if(due())yield;
      const f={u:flank.u,v:side*flank.v,r:flank.r,top:flank.top};
      masonry({at:arc(f.u,f.v,f.r+.35,0),len:TAU*(f.r+.35),bottom:()=>base-1,top:()=>Z0+1.2,ashlar:true});
      masonry({at:arc(f.u,f.v,f.r,0),len:TAU*f.r,bottom:()=>Z0+1.2,top:()=>Z0+f.top,ground:()=>Z0});
      const R=f.r+.6,ct=Z0+f.top,cr=battlements(TAU*R,true);
      for(let s=0;s<TAU*f.r;s+=.5){if(due())yield;const a=s/f.r;for(const [o,dz] of [[.18,-.7],[.4,-.38]])add(f.u+(f.r+o)*Math.cos(a),f.v+(f.r+o)*Math.sin(a),ct+dz,.14,.16,.13,shade(tones[1],lit(Math.cos(a),Math.sin(a),-.3)),a)}
      masonry({at:arc(f.u,f.v,R,0),len:TAU*R,bottom:()=>ct-.2,top:()=>ct+wall.merlon,holes:(s,z)=>z>ct+wall.breast&&cr.inGap(s)});
      for(let k=0;k<cr.n;k++){if(due())yield;for(let s=k*cr.step;s<k*cr.step+cr.merlon;s+=.45){const a=s/R;add(f.u+(R-.27)*Math.cos(a),f.v+(R-.27)*Math.sin(a),ct+wall.merlon+.04,.3,.25,.04,shade(tones[2],lit(0,0,1)),a)}}
      for(let rr=.4;rr<R-.4;rr+=.6){if(due())yield;for(let a=0;a<TAU;a+=.6/rr)add(f.u+rr*Math.cos(a),f.v+rr*Math.sin(a),ct+.03,.34,.34,.04,shade(tones[3],.92),a);}
      for(const a of [0,side*.9]){if(due())yield;for(const z of [Z0+3.4,Z0+7.6])slit(f.u+(f.r+.03)*Math.cos(a),f.v+(f.r+.03)*Math.sin(a),a,z,1.3,z>Z0+5||rand(0,1)<.3);}
      block(f.u,f.v,f.r+.1,ct+2);
      // A banner of Aragon hangs from each flanking tower.
      banner(f.u+(f.r+.08),f.v,Z0+12.6,0,.7,3.6);
    }
    // Torches either side of the gate and at the inner end of the passage.
    for(const side of [-1,1]){if(due())yield;
      torch(u1+.1,side*(passage+1.05),Z0+3.1,0);
      torch(u0-.1,side*(passage+.9),Z0+3,Math.PI);
    }
  }
  function banner(u,v,z,a,half,h){
    const nu=Math.cos(a),nv=Math.sin(a),tu=-nv,tv=nu;
    bar([u+nu*.15-tu*(half+.15),v+nv*.15-tv*(half+.15),z+.05],[u+nu*.15+tu*(half+.15),v+nv*.15+tv*(half+.15),z+.05],.035,darkTimber,.035,.3);
    for(let x=-half;x<=half+.001;x+=.1)for(let y=0;y<h;y+=.1){
      const tail=h-.6*(1-Math.abs(x)/half);
      if(y>tail)continue;
      const stripe=Math.floor((x+half)/(2*half)*9)%2===1,wave=.05*Math.sin(x*5+y*1.3);
      add(u+nu*(.15+wave)+tu*x,v+nv*(.15+wave)+tv*x,z-y,.02,.065,.065,shade(stripe?red:gold,lit(nu,nv)*(.92+.6*Math.cos(x*5+y*1.3)*.1)),a);
    }
  }
  function torch(u,v,z,a){
    const nu=Math.cos(a),nv=Math.sin(a);
    stroke([u,v,z-.2],[u+nu*.32,v+nv*.32,z],.025,iron);
    bar([u+nu*.32,v+nv*.32,z-.25],[u+nu*.32,v+nv*.32,z+.3],.035,darkTimber,.035,.15);
    add(u+nu*.32,v+nv*.32,z+.3,.06,.06,.05,iron,0);
    // Flame, halo and the pool of light below burn only at night.
    add(u+nu*.32,v+nv*.32,z+.45,.09,.09,.17,rgb('ffb347'),0,.98,8,0,0,M.streetlampGlow);
    add(u+nu*.32,v+nv*.32,z+.62,.05,.05,.12,rgb('ffd27a'),0,.9,8,0,0,M.streetlampGlow);
    add(u+nu*.32,v+nv*.32,z+.5,.55,.55,.6,rgb('ffb05a'),0,.32,8,0,0,M.streetlampGlow);
    add(u+nu*.32,v+nv*.32,z+.4,2.1,2.1,1.9,rgb('ffb05a'),0,.13,8,0,0,M.streetlampGlow);
    add(u+nu*1.6,v+nv*1.6,Z0+.06,2.6,2.6,.04,rgb('ffb05a'),0,.2,8,0,0,M.streetlampGlow);
    add(u+nu*.06,v+nv*.06,z+.3,.03,1.5,1.7,rgb('ffb05a'),a,.2,8,0,0,M.streetlampGlow);
  }

  // ---- The drawbridge, built lowered; the shader raises it ----
  {
    const h=bridge.hinge,L=bridge.length,top=bridge.top,B=M.drawbridge,oak=rgb('6a5038');
    const deck=(u,v,z,su,sv,sz,c,gu=0,gv=0)=>add(u,v,z,su,sv,sz,c,0,.995,8,gu,gv,B);
    for(let a=.12;a<L;a+=.25){if(due())yield;for(let v=-bridge.half+.3;v<bridge.half;v+=.58){if(due())yield;
      const plank=Math.floor(a/.25),worn=1-.12*Math.exp(-((v-.9)**2+0)/0.18)-.12*Math.exp(-((v+.9)**2)/.18);
      deck(h+a,v,top-.05,.11,.33,.05,shade(oak,lit(0,0,1)*worn*(plank%3===0?.86:1)*rand(.86,1.08)));
      deck(h+a,v,top-.13,.11,.33,.04,shade(oak,.45*rand(.85,1.05)));
    }}
    // Two stringers and cross battens under the deck, iron straps over its tip.
    for(const v of [-1.55,0,1.55]){if(due())yield;for(let a=.2;a<L;a+=.3){if(due())yield;deck(h+a,v,top-.3,.2,.12,.12,shade(darkTimber,.6*rand(.9,1.05)));}}
    for(let a=.6;a<L;a+=1.4){if(due())yield;for(let v=-bridge.half+.2;v<bridge.half;v+=.4){if(due())yield;deck(h+a,v,top-.2,.08,.24,.08,shade(darkTimber,.55));}}
    for(let v=-bridge.half;v<=bridge.half;v+=.2){if(due())yield;for(const a of [L-.12,.12]){if(due())yield;deck(h+a,v,top+.005,.05,.12,.015,shade(iron,1.1));}}
    for(const side of [-1,1]){if(due())yield;for(let k=0;k<10;k++){if(due())yield;
      const b=TAU*k/10;
      deck(h+L-.15+.09*Math.cos(b),side*1.95,top+.06+.09*Math.sin(b),.03,.03,.03,shade(iron,1.3));
    }}
    // An invisible mark at the raised tip keeps the bridge inside its drawing bounds.
    for(const side of [-1,1]){if(due())yield;add(h+.4,side*bridge.half,Z0+L+.2,.01,.01,.01,oak,0,.002,8);}
    // The chains: links from the tip to the pulleys; the shader slides them along.
    for(const side of [-1,1]){if(due())yield;
      const {tip,pulley}=chainEnds[side>0?0:1],full=Math.hypot(...tip.map((x,i)=>x-pulley[i]));
      const n=Math.ceil(full/.075);
      for(let k=0;k<n;k++){if(due())yield;
        const f=Math.min(.999,k/n),p=chainPoint(side,f,0),big=k%2===0;
        land.add(p[0],p[1],p[2],big?.045:.03,big?.045:.03,big?.03:.045,shade(iron,big?1.25:1),0,.995,8,0,0,M.drawbridgeChain+f*.999);
      }
    }
    // When the bridge is up it closes the gate; the castle switches these circles on.
    for(const v of [-1.6,0,1.6]){if(due())yield;
      const [x,y]=toWorld(bridge.hinge-.3,v),o={x,y,r:.95,bottom:top-.3,top:top+L};
      castle.blockers.push(o);
      const key=Math.floor(x/20)+','+Math.floor(y/20);
      if(!route.obstacles.has(key))route.obstacles.set(key,[]);
      route.obstacles.get(key).push(o);
    }
    castle.set(castle.lift);
  }

  // ---- The keep ----
  {
    const {u,v,half,top}=keep,crest=battlements(2*half+1.2,false);
    for(const [nu,nv] of [[1,0],[0,1],[-1,0],[0,-1]]){if(due())yield;
      const tu=-nv,tv=nu,p0=[u+nu*half-tu*half,v+nv*half-tv*half];
      const pl=[u+nu*(half+.45)-tu*(half+.45),v+nv*(half+.45)-tv*(half+.45)];
      const front=nu===1;
      const holes=(s,z)=>{
        if(front&&Math.abs(s-half-2.2)<.75&&z>Z0+4.3&&z<Z0+6.7)return true;
        for(const [zw,hw,hh] of [[Z0+11.2,.75,1.9],[Z0+16.4,.6,1.6]])if(Math.abs(s-half)<hw+.15&&z>zw-.1&&z<zw+hh+hw)return true;
        return false;
      };
      masonry({at:line(...pl,tu,tv),len:2*(half+.45),bottom:()=>base-.2,top:()=>Z0+1.6,quoins:true,ashlar:true});
      masonry({at:line(...p0,tu,tv),len:2*half,bottom:()=>Z0+1.6,top:()=>top,ground:()=>Z0,holes,quoins:true,
        stain:(s,z)=>.25*smooth((z-top+6)/6)*Math.max(0,Math.sin(s*1.7+nu*2+nv))**6});
      for(let q=.2;q<2*(half+.45);q+=.5){if(due())yield;add(pl[0]+tu*q-nu*.2,pl[1]+tv*q-nv*.2,Z0+1.63,.22,.3,.06,shade(tones[0],lit(nu,nv,2)),Math.atan2(nv,nu),.995,8,-nu*.8,-nv*.8);}
      // Windows: a pair of arched lights on two floors, slits below.
      const mid=[u+nu*half,v+nv*half];
      biforate(mid[0],mid[1],nu,nv,Z0+11.2,.75,1.9,true);
      biforate(mid[0],mid[1],nu,nv,Z0+16.4,.6,1.6,nu+nv>0);
      for(const z of [Z0+2.6,Z0+6.4,Z0+20.3]){if(due())yield;for(const s of [-2.6,2.6])
        slit(mid[0]+nu*.03+tu*s,mid[1]+nv*.03+tv*s,Math.atan2(nv,nu),z,1.1);}
      // Machicolations under the parapet.
      for(let s=-half-.3;s<=half+.3;s+=1.05){if(due())yield;
        for(const [o,dz] of [[.2,-.7],[.45,-.38],[.7,-.06]])add(mid[0]+nu*o+tu*s,mid[1]+nv*o+tv*s,top+dz,.18,.16,.13,shade(tones[1],lit(nu,nv,-.4)*rand(.9,1.04)),Math.atan2(nv,nu));
        add(mid[0]+nu*.4+tu*(s+.52),mid[1]+nv*.4+tv*(s+.52),top+.02,.3,.36,.04,opening,Math.atan2(nv,nu));
      }
      const P=[u+nu*(half+.8)-tu*(half+.6),v+nv*(half+.8)-tv*(half+.6)];
      masonry({at:line(...P,tu,tv),len:2*half+1.2,bottom:()=>top+.1,top:()=>top+2.3,holes:(s,z)=>z>top+1.2&&crest.inGap(s),quoins:true});
      for(let k=0;k<crest.n;k++){if(due())yield;
        const s=k*crest.step+crest.merlon/2;
        slab(P[0]+tu*s-nu*.3,P[1]+tv*s-nv*.3,top+2.34,crest.merlon/2,.35,Math.atan2(tv,tu),tones[2],.4,lit(0,0,1));
      }
      // The door, high above the court, and the timber stair up to it.
      if(front){
        const du=u+nu*half,dv=v+2.2;
        for(let s=-.7;s<=.7;s+=.12){if(due())yield;for(let z=Z0+4.4;z<Z0+6+.7*Math.sqrt(Math.max(0,1-(s/.7)**2));z+=.12)
          add(du+.03,dv+s,z,.03,.07,.07,shade(timber,.7*(Math.abs((s+10)%.24-.12)<.02?.7:1)),0);}
        for(let k=0;k<=8;k++){if(due())yield;const b=Math.PI*k/8;add(du+.06,dv+.85*Math.cos(b),Z0+6+.85*Math.sin(b),.04,.1,.1,shade(rgb('d2bf9c'),lit(1,0)),0)}
        // A stone stair climbs along the face of the keep to a landing before the door.
        const land0=dv-1.2,steps=14,rise=4.3/steps,foot=land0-steps*.42;
        const stepTop=sv=>sv>=land0?Z0+4.3:Z0+4.3-Math.ceil((land0-sv)/.42-1e-6)*rise;
        masonry({at:line(du+1.4,foot,0,1),len:dv+1.2-foot,bottom:()=>base,top:q=>stepTop(foot+q),ground:()=>Z0,quoins:true});
        masonry({at:line(du+1.4,dv+1.2,-1,0),len:1.4,bottom:()=>base,top:()=>Z0+4.3,ground:()=>Z0});
        for(let k=0;k<steps;k++){if(due())yield;
          const sv=land0-(k+.5)*.42,z=stepTop(sv);
          masonry({at:line(du,sv-.21,1,0),len:1.4,bottom:()=>z-rise,top:()=>z});
          slab(du+.7,sv,z+.02,.72,.23,0,tones[k%7],.36,lit(0,0,1),.06);
        }
        slab(du+.7,dv,Z0+4.32,.72,1.2,0,tones[2],.4,lit(0,0,1),.06);
        for(let q=foot+.5;q<dv+1.2;q+=.9){if(due())yield;block(du+.75,q,.72,stepTop(q));}
        torch(du,dv-1.3,Z0+6.2,0);
      }
    }
    // Corner turrets with slate cones, the roof inside the parapet, and the flag.
    for(const [a,b] of [[1,1],[1,-1],[-1,1],[-1,-1]]){if(due())yield;
      const tu=u+a*(half+.5),tv=v+b*(half+.5);
      for(let k=0;k<4;k++){if(due())yield;for(let j=0;j<14;j++){const t=TAU*j/14;add(tu+(.5+.2*k)*Math.cos(t),tv+(.5+.2*k)*Math.sin(t),top-1.4+.35*k,.1,.16,.12,shade(tones[1],lit(Math.cos(t),Math.sin(t),-.5)),t)}}
      masonry({at:arc(tu,tv,1.2,0),len:TAU*1.2,bottom:()=>top,top:()=>top+3});
      for(let k=0;k<4;k++){if(due())yield;const t=TAU*(k+.5)/4+Math.atan2(b,a);slit(tu+1.23*Math.cos(t),tv+1.23*Math.sin(t),t,top+1.4,.9)}
      cone(tu,tv,1.55,top+3,3.4);
    }
    pyramid(u,v,half-.3,top+.4,6.6);
    const mast=top+.4+6.6;
    bar([u,v,mast-.5],[u,v,mast+5],.06,darkTimber,.06,.3);
    flag(u,v,mast+4.9,2.6,1.7);
    // Solid.
    for(let s=-half;s<=half;s+=1){if(due())yield;for(const [a,b] of [[1,0],[0,1],[-1,0],[0,-1]]){if(due())yield;block(u+a*half-b*s,v+b*half+a*s,.6,top+2);}}
    block(u,v,half,top+2);
  }
  function biforate(u,v,nu,nv,z,half,h,lights){
    const tu=-nv,tv=nu,a=Math.atan2(nv,nu);
    for(const side of [-1,1])window(u+tu*side*half*.55,v+tv*side*half*.55,nu,nv,z,half*.42,h,lights);
    for(let y=0;y<h;y+=.12)add(u+nu*.06,v+nv*.06,z+y,.04,.06,.07,shade(tones[2],lit(nu,nv)),a);
    for(let k=0;k<=10;k++){const b=Math.PI*k/10;add(u+nu*.07+tu*(half+.18)*Math.cos(b),v+nv*.07+tv*(half+.18)*Math.cos(b),z+h+.25+(half+.18)*Math.sin(b)*.9,.04,.1,.1,shade(rgb('d2bf9c'),lit(nu,nv)),a)}
  }
  function pyramid(u,v,half,z0,h){
    for(const [nu,nv] of [[1,0],[0,1],[-1,0],[0,-1]]){
      const tu=-nv,tv=nu,rows=Math.ceil(Math.hypot(half,h)/.26),slope=h/half;
      for(let k=0;k<rows;k++){
        const t=(k+.5)/rows,o=half*(1-t),z=z0+h*t,n=Math.max(1,Math.ceil(2*o/.28));
        for(let j=0;j<n;j++){
          const s=-o+(j+.5)*2*o/n;
          add(u+nu*o+tu*s,v+nv*o+tv*s,z,Math.hypot(half,h)/rows*.75,o/n*1.1+.02,.035,shade(slate,lit(nu*slope,nv*slope,1)*(k%2?.9:1)*rand(.88,1.08)),Math.atan2(nv,nu),.995,8,-slope*nu,-slope*nv);
        }
      }
    }
  }
  function flag(u,v,z,len,h){
    // It blows towards the north-east, in three soft folds.
    const a=-.6;
    for(let x=0;x<len;x+=.08)for(let y=0;y<h;y+=.08){
      const fold=.18*Math.sin(x*2.6-.5)*x/len,stripe=Math.floor(y/h*9)%2===1;
      const pu=u+Math.cos(a)*x-Math.sin(a)*fold,pv=v+Math.sin(a)*x+Math.cos(a)*fold;
      add(pu,pv,z-y-.04*x,.02,.055,.055,shade(stripe?red:gold,.9+.12*Math.cos(x*2.6-.5)),a+Math.PI/2);
    }
  }
  // ---- The great hall, the chapel and the stables ----
  function building(b,{roof=tile,chimney=false,bell=false,apse=false}){
    const c=Math.cos(b.turn),s=Math.sin(b.turn),eave=b.eave;
    const P=(i,j)=>[b.u+c*i-s*j,b.v+s*i+c*j];
    for(const [a,q] of [[1,0],[0,1],[-1,0],[0,-1]]){
      const nu=a*c-q*s,nv=a*s+q*c,tu=-nv,tv=nu,half=a?b.depth:b.len,out=a?b.len:b.depth;
      const p0=[b.u+nu*out-tu*half,b.v+nv*out-tv*half];
      const gable=a!==0;
      const topAt=gable?sx=>eave+(b.depth-Math.abs(sx-half))*.62:()=>eave;
      const courtSide=q===1;
      const holes=(sx,z)=>{
        if(courtSide&&Math.abs(sx-half)<.9&&z<Z0+2.9)return true;
        const f=((sx-1.6)%3.2+3.2)%3.2;
        if(courtSide&&Math.min(f,3.2-f)<.5&&z>Z0+2.55&&z<Z0+4.75&&Math.abs(sx-half)>1.5)return true;
        return false;
      };
      masonry({at:line(...p0,tu,tv),len:2*half,bottom:()=>base,top:topAt,ground:()=>Z0,holes,quoins:true});
      if(courtSide){
        for(let sx=1.6;sx<2*half-.5;sx+=3.2){
          if(Math.abs(sx-half)<=1.5)continue;
          const [wu,wv]=[p0[0]+tu*sx,p0[1]+tv*sx];
          window(wu,wv,nu,nv,Z0+2.65,.36,1.6,(Math.round(sx)%2)===0);
        }
        const [du,dv]=[p0[0]+tu*half,p0[1]+tv*half];
        for(let x=-.8;x<=.8;x+=.12)for(let z=Z0+.05;z<Z0+2.2+.8*Math.sqrt(Math.max(0,1-(x/.8)**2));z+=.12)
          add(du+nu*.04+tu*x,dv+nv*.04+tv*x,z,.03,.07,.07,shade(timber,lit(nu,nv)*.75*(Math.abs(((x+10)%.25)-.12)<.02?.6:1)),Math.atan2(nv,nu));
        torch(du+tu*1.4,dv+tv*1.4,Z0+2.6,Math.atan2(nv,nu));
      }
    }
    // A pitched roof of curved clay tiles, laid in channels.
    const rise=b.depth*.62+.2;
    for(const side of [-1,1]){
      const rows=Math.ceil((b.depth+.6)/.22);
      for(let k=0;k<rows;k++){
        const t=(k+.5)/rows,j=side*(b.depth+.6)*(1-t),z=eave-.25+(rise+.37)*t,slope=(rise+.37)/(b.depth+.6);
        for(let i=-b.len-.5;i<=b.len+.5;i+=.2){
          const ch=Math.floor((i+20)/.2)%2;
          const [pu,pv]=P(i,j),gu=-slope*side*(-s),gv=-slope*side*c;
          add(pu,pv,z+(ch?.04:0),.17,.13,.035,shade(roof,lit(-gu,-gv,1)*(ch?1.06:.8)*rand(.88,1.08)),b.turn,.995,8,gu,gv);
        }
      }
    }
    for(let i=-b.len-.5;i<=b.len+.5;i+=.25){const [pu,pv]=P(i,0);add(pu,pv,eave+rise+.14,.16,.16,.1,shade(roof,.82),b.turn)}
    if(chimney){
      const [cu,cv]=P(b.len*.5,b.depth*.3);
      masonry({at:line(cu+.5,cv-.5,0,1),len:1,bottom:()=>eave,top:()=>eave+rise+1.6});
      masonry({at:line(cu-.5,cv+.5,0,-1),len:1,bottom:()=>eave,top:()=>eave+rise+1.6});
      masonry({at:line(cu-.5,cv-.5,1,0),len:1,bottom:()=>eave,top:()=>eave+rise+1.6});
      masonry({at:line(cu+.5,cv+.5,-1,0),len:1,bottom:()=>eave,top:()=>eave+rise+1.6});
      add(cu,cv,eave+rise+1.62,.35,.35,.05,opening,0);
    }
    if(bell){
      // A bell gable (espadaña) over the west end, with its bell.
      const [gu,gv]=P(-b.len-.1,0),nu=-c,nv=-s,tu=-nv,tv=nu;
      const z0=eave+rise;
      masonry({at:line(gu-tu*1.2,gv-tv*1.2,tu,tv),len:2.4,bottom:()=>z0-.4,top:sx=>z0+2.4+.6*(1-Math.abs(sx-1.2)/1.2),
        holes:(sx,z)=>Math.abs(sx-1.2)<.45&&z>z0+.5&&z<z0+2.1});
      masonry({at:s0=>{const [a,b2]=[gu-tu*1.2+tu*s0+nu*.4,gv-tv*1.2+tv*s0+nv*.4];return [a,b2,-nu,-nv]},len:2.4,bottom:()=>z0-.4,
        top:sx=>z0+2.4+.6*(1-Math.abs(sx-1.2)/1.2),holes:(sx,z)=>Math.abs(sx-1.2)<.45&&z>z0+.5&&z<z0+2.1});
      for(let k=0;k<10;k++)for(let j=0;j<8;j++){const a=TAU*j/8,r=.12+.2*k/9;add(gu+nu*.2+r*Math.cos(a)*tu,gv+nv*.2+r*Math.cos(a)*tv,z0+1.9-.07*k+r*Math.sin(a)*.2,.05,.06,.05,shade(rgb('8a6a3a'),1.1-.03*k),Math.atan2(tv,tu))}
      bar([gu+nu*.2-tu*.5,gv+nv*.2-tv*.5,z0+1.95],[gu+nu*.2+tu*.5,gv+nv*.2+tv*.5,z0+1.95],.04,darkTimber);
      for(let k=0;k<5;k++)add(gu,gv,z0+3.2+k*.12,.04,.04,.06,iron,0);
      add(gu,gv,z0+3.55,.03,.25,.04,iron,Math.atan2(tv,tu));
    }
    if(apse){
      const [au,av]=P(b.len,0),R=b.depth-.3,a0=b.turn-Math.PI/2;
      masonry({at:arc(au,av,R,a0),len:Math.PI*R,bottom:()=>base,top:()=>eave-.6,ground:()=>Z0});
      for(let k=0;k<12;k++){
        const t=(k+.5)/12,r=(R+.3)*(1-t),z=eave-.65+1.8*t;
        for(let j=0;j<Math.max(3,Math.ceil(Math.PI*r/.22));j++){
          const a=a0+Math.PI*(j+.5)/Math.max(3,Math.ceil(Math.PI*r/.22)),nu=Math.cos(a),nv=Math.sin(a),sl=1.8/(R+.3);
          add(au+r*nu,av+r*nv,z,.14,.12,.035,shade(roof,lit(nu*sl,nv*sl,1)*(j%2?1.05:.82)),a,.995,8,-sl*nu,-sl*nv);
        }
      }
      block(au,av,R,eave+rise);
    }
    for(let i=-b.len;i<=b.len;i+=1.2)for(const j of [-b.depth+.6,b.depth-.6]){const [pu,pv]=P(i,j);block(pu,pv,.85,eave+rise)}
  }
  building(hall,{chimney:true});
  building(chapel,{bell:true,apse:true});
  {
    // A rose window on the chapel's west front.
    const c=Math.cos(chapel.turn),s=Math.sin(chapel.turn),nu=-c,nv=-s,tu=-nv,tv=nu;
    const cu=chapel.u-c*chapel.len,cv=chapel.v-s*chapel.len,zc=chapel.eave+.6;
    for(let r=0;r<.62;r+=.08){if(due())yield;for(let k=0;k<Math.max(1,Math.ceil(TAU*r/.08));k++){if(due())yield;
      const a=TAU*k/Math.max(1,Math.ceil(TAU*r/.08)),spoke=Math.abs(Math.sin(a*4))<.2||Math.abs(r-.62)<.09;
      add(cu+nu*.05+tu*r*Math.cos(a),cv+nv*.05+tv*r*Math.cos(a),zc+r*Math.sin(a),.02,.05,.05,spoke?shade(tones[2],1.05):lamp,Math.atan2(nv,nu),.995,8,0,0,spoke?0:M.streetlampBulb);
    }}
  }
  // The stables: a timber lean-to against the wall, with hay, sacks and barrels.
  {
    const b=shed,c=Math.cos(b.turn),s=Math.sin(b.turn),P=(i,j)=>[b.u+c*i-s*j,b.v+s*i+c*j];
    const hiZ=Z0+4.4,loZ=Z0+2.7;
    for(let i=-b.len;i<=b.len+.01;i+=2.66){if(due())yield;
      const [pu,pv]=P(i,b.depth);
      bar([pu,pv,Z0],[pu,pv,loZ],.1,darkTimber,.1,.3);
      block(pu,pv,.2,hiZ);
    }
    bar([...P(-b.len,b.depth),loZ],[...P(b.len,b.depth),loZ],.1,timber,.12,.3);
    for(let i=-b.len-.3;i<=b.len+.3;i+=.32){if(due())yield;
      const slope=(hiZ-loZ)/(2*b.depth+.6);
      for(let j=-b.depth-.2;j<=b.depth+.5;j+=.5){if(due())yield;
        const [pu,pv]=P(i,j),z=hiZ-(j+b.depth+.2)*slope;
        add(pu,pv,z,.17,.3,.03,shade(rgb('7a6448'),lit(-slope*s,slope*c,1)*rand(.82,1.08)*(Math.floor(i/.32)%4===0?.8:1)),b.turn,.995,8,-(-s)*slope,-c*slope);
      }
    }
    // Partitions between the stalls.
    for(let i=-b.len+2.66;i<b.len;i+=2.66){if(due())yield;for(let j=-b.depth+.3;j<b.depth;j+=.3){if(due())yield;for(let z=Z0+.2;z<Z0+1.4;z+=.28){
      const [pu,pv]=P(i,j);add(pu,pv,z,.04,.16,.14,shade(timber,.7*rand(.85,1.05)),b.turn+Math.PI/2);
    }}}
    for(const [i,j] of [[-6,-.5],[-1.2,.2],[3.8,-.6]]){if(due())yield;haystack(...P(i,j),1.1);}
    for(const [i,j] of [[6.4,-.8],[7.1,.1]]){if(due())yield;barrel(...P(i,j));}
  }
  function haystack(u,v,r){
    for(let k=0;k<360*r;k++){
      const a=rand(0,TAU),q=Math.sqrt(rand(0,1)),h=1.1*r*(1-q*q),pu=u+Math.cos(a)*q*r*1.1,pv=v+Math.sin(a)*q*r*1.1;
      const z=Z0+rand(0,h),b=rand(0,TAU);
      stroke([pu,pv,z],[pu+.22*Math.cos(b),pv+.22*Math.sin(b),z+rand(-.08,.12)],.02,shade(straw,rand(.7,1.12)*(z-Z0>.5?1:.85)),.97);
    }
    block(u,v,r*.9,Z0+1.1*r);
  }
  function barrel(u,v){
    for(let z=Z0+.05;z<Z0+.95;z+=.11){
      const r=.32+.05*Math.sin(Math.PI*(z-Z0)/.95);
      for(let k=0;k<14;k++){const a=TAU*k/14;add(u+r*Math.cos(a),v+r*Math.sin(a),z,.03,.08,.07,shade(Math.abs(z-Z0-.2)<.06||Math.abs(z-Z0-.75)<.06?iron:timber,lit(Math.cos(a),Math.sin(a))*rand(.85,1.05)),a)}
    }
    slab(u,v,Z0+.98,.3,.3,0,timber,.2,.9);
    block(u,v,.4,Z0+.95);
  }
  function cart(u,v,turn,load){
    const c=Math.cos(turn),s=Math.sin(turn),P=(i,j,z)=>[u+c*i-s*j,v+s*i+c*j,z];
    for(let i=-1.2;i<=1.2;i+=.2)for(let j=-.7;j<=.7;j+=.35)add(...P(i,j,Z0+.75).slice(0,2),Z0+.75,.12,.2,.03,shade(timber,rand(.8,1.05)),turn);
    for(const j of [-.75,.75])for(let i=-1.2;i<=1.2;i+=.25)for(const z of [.9,1.1])add(...P(i,j,0).slice(0,2),Z0+z,.14,.03,.08,shade(timber,lit(-s*Math.sign(j),c*Math.sign(j))*rand(.8,1.05)),turn);
    for(const j of [-.95,.95]){
      const [cu,cv]=P(.1,j,0);
      for(let k=0;k<20;k++){const a=TAU*k/20;add(cu+Math.cos(turn)*.55*Math.cos(a),cv+Math.sin(turn)*.55*Math.cos(a),Z0+.55+.55*Math.sin(a),.08,.03,.06,shade(darkTimber,1.1),turn)}
      for(let k=0;k<6;k++){const a=Math.PI*k/6;stroke([cu-c*.5*Math.cos(a),cv-s*.5*Math.cos(a),Z0+.55-.5*Math.sin(a)],[cu+c*.5*Math.cos(a),cv+s*.5*Math.cos(a),Z0+.55+.5*Math.sin(a)],.025,darkTimber)}
    }
    for(const j of [-.4,.4])stroke(P(1.2,j,Z0+.75),P(3,j*.7,Z0+.35),.04,timber);
    if(load)for(let k=0;k<260;k++){const i=rand(-1.1,1.1),j=rand(-.6,.6),z=Z0+.8+rand(0,.6)*(1-Math.abs(i)/1.3);const [pu,pv]=P(i,j,0);stroke([pu,pv,z],[pu+rand(-.2,.2),pv+rand(-.2,.2),z+rand(-.05,.1)],.02,shade(straw,rand(.75,1.1)),.97)}
    block(...P(0,0,0).slice(0,2),1.3,Z0+1.4);block(...P(1.9,0,0).slice(0,2),.5,Z0+1.4);
  }
  cart(19,-18.5,.35,true);
  cart(3,21,-1.9,false);
  haystack(24,-20,1.3);haystack(10.5,-23,.9);
  // The well: a ring of stone, two posts, a beam with its winch and a small roof.
  {
    const {u,v}=well;
    for(let z=Z0+.1;z<Z0+.95;z+=.24){if(due())yield;for(let k=0;k<16;k++){if(due())yield;const a=TAU*(k+.5*(Math.round(z*4)%2))/16;add(u+1.05*Math.cos(a),v+1.05*Math.sin(a),z,.1,.22,.12,shade(tones[k%7],lit(Math.cos(a),Math.sin(a))*rand(.88,1.04)),a)}}
    for(let k=0;k<18;k++){if(due())yield;const a=TAU*k/18;add(u+1.05*Math.cos(a),v+1.05*Math.sin(a),Z0+1.02,.22,.2,.06,shade(tones[2],lit(0,0,1)),a)}
    add(u,v,Z0+.6,.8,.8,.05,rgb('101418'),0);
    for(const side of [-1,1]){if(due())yield;bar([u,v+side*1.05,Z0+.9],[u,v+side*1.05,Z0+2.6],.08,darkTimber,.08,.3);}
    bar([u,v-1.2,Z0+2.1],[u,v+1.2,Z0+2.1],.07,timber,.07,.3);
    for(const side of [-1,1]){if(due())yield;for(let k=0;k<6;k++){if(due())yield;
      const j=side*.62*(1-k/6),z=Z0+2.6+.5*k/6;
      bar([u-.95,v+j,z],[u+.95,v+j,z],.05,timber,.03,.3);
    }}
    for(let i=-.9;i<=.9;i+=.25){if(due())yield;for(const side of [-1,1]){if(due())yield;for(let j=0;j<.75;j+=.25)add(u+i,v+side*(.7-j),Z0+2.55+.62*j/.75,.15,.16,.025,shade(tile,lit(0,side*.8,1)*rand(.85,1.05)),0,.995,8,0,-side*.8);}}
    stroke([u,v,Z0+2.05],[u,v,Z0+1.2],.012,rgb('8a7a5a'));
    barrel(u+1.9,v+.6);
    block(u,v,1.25,Z0+3.1);
  }
  // Ivy climbing the walls in a few places.
  for(const [ei,s0,w,h] of [[1,8,3.5,6],[3,22,4.2,7.5],[4,6,3,5],[5,16,3.6,5.5],[2,4,2.6,4.5]]){
    if(due())yield;
    const e=edges[ei],ou=e.a[0]+e.du*s0+e.nu*(wall.half+.08),ov=e.a[1]+e.dv*s0+e.nv*(wall.half+.08);
    for(let k=0;k<Math.round(w*h*80);k++){if(due())yield;
      const x=rand(-w/2,w/2),y=rand(0,1)**1.4*h*(1-.55*Math.abs(x)/(w/2)*rand(0,1));
      const pu=ou+e.du*x+e.nu*rand(0,.12),pv=ov+e.dv*x+e.nv*rand(0,.12);
      const leaf=rand(.06,.1);
      add(pu,pv,Z0+.1+y,.02,leaf,leaf*.8,shade(rgb(rand(0,1)<.5?'3e5a2c':'4f6b33'),lit(e.nu,e.nv)*rand(.65,1.1)),Math.atan2(e.nv,e.nu)+rand(-.5,.5),.97,12);
    }
    for(let k=0;k<Math.round(w*h*4);k++){if(due())yield;
      const x=rand(-w/2,w/2),y=rand(0,1)**1.4*h*(1-.5*Math.abs(x)/(w/2));
      add(ou+e.du*x,ov+e.dv*x,Z0+.2+y,.03,.28,.25,shade(rgb('3f5a2e'),lit(e.nu,e.nv)*.85),Math.atan2(e.nv,e.nu),.8);
    }
  }
  return {solids:solids.length};
}
