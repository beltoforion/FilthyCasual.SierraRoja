// Still water that mirrors the world: the pools of the birch bog (birch-swamp.js).
//
// The water surface is a sheet of flat splats at each pool's level, coloured
// by the sky it reflects. The trees, plants and the car around a pool are
// drawn a second time, mirrored about that level: their instance records are
// copied once into a block of their own (with the pool's number hidden in the
// height, +10000 m per pool), and each frame the copies in view are chosen at a
// coarser detail level and sent as ordinary instance batches. A mirrored splat
// keeps only the pixels whose sightline meets the pool's water first; there the
// ground does not write depth, so the picture below the surface shows. The work
// per frame is bounded by the copies made when the world was built.
import {packInstance,instanceFloats,makeInstanceSelector} from './engine/instances.js';
import {sphereVisible} from './engine/visibility.js';
import {pondInside,pondReach} from './birch-swamp.js';

export const pondLimit=8;
// The ponds' outline, as in pondInside (birch-swamp.js); used by both shader stages.
const outline=`
const int pondLimit=${pondLimit};
uniform int pondCount;
uniform vec4 pondShape[${2*pondLimit}];
// Metres inside the shore of pond k (negative outside).
float pondInside(int k,vec2 xy){
  vec4 a=pondShape[2*k],b=pondShape[2*k+1];
  vec2 d=xy-a.xy;float c=cos(b.x),s=sin(b.x);
  vec2 uv=vec2((c*d.x+s*d.y)/a.z+.000001,(-s*d.x+c*d.y)/a.w);
  float ang=atan(uv.y,uv.x);
  float edge=1.+.13*sin(3.*ang+b.y)+.08*sin(5.*ang+b.z)+.04*sin(8.*ang+b.y+b.z);
  return (edge-length(uv))*min(a.z,a.w);
}`;

// Vertex stage. Needs seconds, storm, snow, night, eye and snowNoise().
export const pondVertexShader=`${outline}
uniform int carMirror;
flat out int mirrorIndex;
// The pools freeze as soon as snow lies on the land.
float pondIce(){return smoothstep(.06,.3,snow.x);}
// The sky seen in the water along the mirrored sightline d (as the sky vault in world.js).
// At night the colour is divided by the night's ambient light, which the light hook multiplies in again.
vec3 pondSky(vec3 d){
  float h=clamp(d.z,0.,1.),t=clamp((h+.045)/.47,0.,1.);
  if(night)return mix(vec3(.054,.080,.125),vec3(.010,.019,.050),smoothstep(.01,.60,h))/vec3(.13,.17,.22);
  return mix(vec3(.808,.847,.863),vec3(.396,.580,.729),pow(t*t*(3.-2.*t),.65));
}
// Still water reflects more at a grazing angle; the dark peat water shows otherwise.
float pondReflectance(float cosine){return mix(.36,.9,pow(1.-cosine,3.));}
// A splat of the water surface (material pondWater; its fraction is the pool's number / 16).
void placePondWater(vec4 p,float code,inout vec3 color){
  int k=int(code*16.+.5);
  vec3 view=normalize(p.xyz-eye);
  vec3 body=vec3(.028,.036,.030);
  // Near the shore the dark bank and its plants are mirrored.
  float shore=pondInside(k,p.xy);
  color=mix(body,pondSky(vec3(view.xy,-view.z)),pondReflectance(abs(view.z)))*mix(.5,1.,smoothstep(0.,2.5,shore));
  color=mix(color,vec3(.58,.64,.68)*(.88+.12*snowNoise(p.xy*.7)),pondIce());
}
// Rain drops on the water: each ring splat jumps to a new place, widens and fades.
void placePondRipple(inout vec4 p,inout vec4 s,float seed,inout vec3 color){
  float cycle=seconds*(.7+.8*seed)+seed*13.,f=fract(cycle),n=floor(cycle);
  p.xy+=(vec2(fract(sin(n*12.9898+seed*78.233)*43758.5453),fract(sin(n*39.346+seed*11.135)*24634.6345))-.5)*.8;
  s.xy=vec2(.025+.15*f);
  p.w*=storm.x*(1.-f)*(1.-f)*(1.-pondIce());
  color=vec3(.56,.61,.66);
}
// After the source hook: a copy for the mirror (its pool hidden in the height, or
// the car batch with carMirror set) turns upside down about the water level.
void mirrorInPond(bool rigid,inout vec4 p,inout vec3 origin,inout vec3 color){
  mirrorIndex=-1;
  if(!rigid||!(origin.z>5000.||batchKind==1&&carMirror>=0))return;
  int k=batchKind==1?carMirror:int(origin.z/10000.)-1;
  if(batchKind!=1)origin.z-=10000.*float(k+1);
  float level=pondShape[2*k+1].w;
  vec3 w=orientation*p.xyz+origin;
  orientation=mat3(1,0,0,0,1,0,0,0,-1)*orientation;
  origin.z=2.*level-origin.z;
  // Wind, and much more the rain, break up the mirror image a little.
  vec2 wave=vec2(sin(w.x*1.9+w.y*.7+seconds*2.6),cos(w.y*2.1-w.x*.5+seconds*2.3));
  origin.xy+=wave*max(w.z-level,0.)*(.003+.028*storm.x);
  // What lies under water is not mirrored; ice mirrors nothing.
  p.w*=(1.-pondIce())*step(-.03,w.z-level);
  color*=pondReflectance(abs(normalize(vec3(w.xy,2.*level-w.z)-eye).z));
  mirrorIndex=k;
}`;

// Fragment stage.
export const pondFragmentShader=`${outline}
flat in int mirrorIndex;
vec3 pondRay(){
  return forwardDir+(rightDir*(gl_FragCoord.x-viewport.x*.5)+upDir*(gl_FragCoord.y-viewport.y*.5))/focal;
}
// The ground depth pass leaves the water open, so the mirror image below it shows.
bool pondHole(float depth){
  if(pondCount==0)return false;
  vec3 hit=eye+depth*pondRay();
  for(int k=0;k<pondLimit;k++){
    if(k>=pondCount)break;
    vec4 a=pondShape[2*k];
    if(abs(hit.x-a.x)>a.z*${pondReach}+1.||abs(hit.y-a.y)>a.z*${pondReach}+1.)continue;
    if(hit.z<pondShape[2*k+1].w+.1&&pondInside(k,hit.xy)>-.05)return true;
  }
  return false;
}
// A mirrored splat shows only where the sightline meets its pool's water first.
void pondClip(float depth){
  int k=mirrorIndex;
  vec3 ray=pondRay();
  float level=pondShape[2*k+1].w;
  if(ray.z>-.00001||eye.z<level)discard;
  float t=(level-eye.z)/ray.z;
  if(depth<t-.05||pondInside(k,eye.xy+t*ray.xy)<0.)discard;
}`;

// ponds: route.ponds. instances: [{list,kind}] with kind 3 (trees) or 8 (small plants).
// extentOf(model): {centre,fromCentre,fromOrigin}; spanOf(kind,model): the template's
// draw span {first,coarse,medium,fine}.
export function makePondMirror(ponds,{instances,modelCount,extentOf,spanOf}){
  const shape=new Float32Array(4*2*pondLimit);
  ponds.slice(0,pondLimit).forEach((p,k)=>{
    shape.set([p.x,p.y,p.rx,p.ry],8*k);shape.set([p.angle,p.pa,p.pb,p.level],8*k+4);
  });
  // The copies: everything that can show in a pool's mirror.
  const copies=[];
  ponds.slice(0,pondLimit).forEach((p,k)=>{
    const R=Math.max(p.rx,p.ry)*pondReach;
    for(const {list,kind} of instances)for(const t of list){
      if(t.mirror===false||Math.abs(t.x-p.x)>R+50||Math.abs(t.y-p.y)>R+50)continue;
      const e=extentOf(t.model),top=(e.centre+e.fromCentre)*t.scale,out=-pondInside(p,t.x,t.y);
      // Tall trees show from farther back than the plants on the shore.
      const reach=kind===3?Math.min(46,5+1.7*top):4.5;
      if(out>reach||t.z+top<p.level+.05)continue;
      copies.push({t,kind,k,e,level:p.level});
    }
  });
  const sources=new Map(copies.map(c=>[c.t,-1]));
  const records=new Float32Array(Math.max(1,copies.length)*instanceFloats);
  copies.forEach((c,i)=>packInstance(records,i*instanceFloats,{...c.t,z:c.t.z+10000*(c.k+1)},c.t.grade??c.t.width??1));
  const rows=Math.max(1,Math.ceil(2*copies.length/2048));
  const out=new Float32Array(rows*2048*4);
  const buckets=2*3*modelCount,selector=makeInstanceSelector(Math.max(1,copies.length),buckets);
  const active=new Uint8Array(pondLimit);
  let near=0,first=0;
  return {
    bindPlant(t,offset){if(sources.has(t))sources.set(t,offset)},
    rows,copies:copies.length,ponds:Math.min(ponds.length,pondLimit),
    // offset: the first texel of the block, poseOffset: that of the instance records.
    place(offset,poseOffset){first=(offset-poseOffset)/2;this.offset=offset},
    uniforms(shader){shader.uniform4fv('pondShape[0]',shape)},
    // Chooses the copies in view, uploads them and returns their batches.
    // car: the player's car {x,y}, carBatch: its batch, to mirror it in a pool nearby.
    frame(shader,store,cam,hf,vf,car,carBatch,plants){
      const [ex,ey]=cam.eye,batches=[];
      let count=0;
      ponds.slice(0,pondLimit).forEach((p,k)=>{
        const d=Math.hypot(p.x-ex,p.y-ey),r=Math.max(p.rx,p.ry)*pondReach;
        active[k]=d<320+r&&cam.eye[2]>p.level&&sphereVisible(cam,hf,vf,p.x,p.y,p.level,r)?1:0;
        if(d<480)count=pondLimit;
      });
      if(count!==near){shader.uniform1i('pondCount',count);near=count}
      if(!count)return batches;
      selector.begin();
      for(let i=0;i<copies.length;i++){
        const c=copies[i];
        if(!active[c.k])continue;
        const t=c.t,d=Math.hypot(t.x-ex,t.y-ey);
        let level;
        if(c.kind===3){if(d>330)continue;level=d<120?1:2}
        else{if(d>110)continue;level=d<55?0:2}
        const e=c.e,visible=c.kind===8
          ?sphereVisible(cam,hf,vf,t.x,t.y,2*c.level-t.z,e.fromOrigin*2.1*t.scale+1)
          :sphereVisible(cam,hf,vf,t.x,t.y,2*c.level-t.z-e.centre*t.scale,e.fromCentre*t.scale+1);
        if(!visible)continue;
        const src=sources.get(t);
        if(src>=0){
          const dst=i*instanceFloats;
          records[dst+3]=plants[src+3];
          records[dst+6]=plants[src+6];
          records[dst+7]=plants[src+7];
        }
        selector.keep(((c.kind===3?0:1)*modelCount+t.model)*3+level,i);
      }
      const kept=selector.finish(records,out);
      if(kept)store.uploadRows(this.offset/2048,Math.ceil(2*kept/2048),out);
      for(let b=0;b<buckets;b++){
        const n=selector.count(b);
        if(!n)continue;
        const level=b%3,model=Math.floor(b/3)%modelCount,kind=b<buckets/2?3:8,span=spanOf(kind,model);
        const length=level===0?span.fine:level===1?span.medium:span.coarse;
        batches.push({first:span.first,count:length*n,kind,length,firstTree:first+selector.first(b),fade:null,coarse:span.coarse});
      }
      // The car, when it stands near a pool.
      if(car&&carBatch)ponds.slice(0,pondLimit).forEach((p,k)=>{
        if(active[k]&&pondInside(p,car.x,car.y)>-14)batches.push({...carBatch,mirror:k});
      });
      return batches;
    }
  };
}
