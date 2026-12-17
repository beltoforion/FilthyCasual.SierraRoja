// Sun shadows from the splats themselves.
//
// Each cascade is a square map seen orthographically from the sun, around the
// camera and pushed ahead of it. The casters are drawn with the splat shader's
// sun view (pass 6): every fragment adds its optical depth -log(1-alpha) and
// that times its depth along the light, and keeps the nearest depth of the dense
// part of a footprint (alpha, MIN blending). From these three values a receiver
// at depth d estimates how much of the column's opacity lies before it:
//   front  the first dense caster, mean  the opacity-weighted mean depth,
//   share  (d-front-bias)/(2(mean-front)), clamped to 0..1,
//   light  exp(-opticalDepth*share).
// A wall is opaque right behind its front; a crown lets light through in
// patches and darkens towards its inside and underside.
//
// The map is fixed in size, its texels are snapped to the world (no swimming
// when the camera moves), and the far cascade may be drawn over several frames
// into a second buffer that replaces the first when it is complete.
//
// The casters that stand still are drawn only when the map has to move: when the
// square the camera wants lies more than `slack` metres from the drawn one, the sun
// turned, the caller's `state` changed (moving parts of the world such as a drawbridge, new
// craters), or `maxAge` seconds of shader time went by (so that smaller changes, a plant run
// over or grass swaying in the wind, show within a fraction of a second). A cascade with `live` keeps
// a copy of that map in which the moving casters (cars) are drawn every frame: only
// the squares they cover now and covered in the last frame are copied back first.

// reach: half the side of the square in metres; ahead: share of the reach the
// square is pushed along the view; frames: frames one refresh is spread over;
// detail: the casters show the detail of this distance from the eye or more
// (uniform lightDetail of the sun view); budget: most splats per refresh, moving
// casters included; slack, maxAge, live: see above.
export const sunCascades=[{reach:62,size:2048,ahead:.42,frames:1,detail:45,budget:800000,slack:4.5,maxAge:.75,live:true},
  {reach:250,size:1024,ahead:.40,frames:6,detail:180,budget:1800000,slack:15,maxAge:3}];
export const sunMapUnits=[5,6];
const empty=60000;

// Receiver side, for the splat shader and the composite. Names prefixed sunMap.
export const sunMapGLSL=`
uniform highp sampler2D sunMap0, sunMap1;
// Per cascade three rows (light right, up, forward with the origin folded in) and
// x map pixels per metre, y size in pixels, z on (0/1).
uniform vec4 sunMapAxes[6];
uniform vec4 sunMapScale[2];
// Light reaching a receiver at depth d through one texel's column (1 lit, 0 dark).
float sunMapTexel(vec4 t,float d,float bias){
  if(t.r<.003)return 1.;
  float mean=t.g*100./t.r,front=min(t.a,mean);
  float spread=max(.35,2.*(mean-front));
  return exp(-t.r*clamp((d-front-bias)/spread,0.,1.));
}
// Bilinear percentage-closer lookup of four texels around a map position in pixels.
float sunMapLookup(int cascade,vec2 at,float d,float bias){
  vec2 f=fract(at-.5);ivec2 c=ivec2(floor(at-.5));
  int size=int(sunMapScale[cascade].y)-1;
  ivec2 c0=clamp(c,ivec2(0),ivec2(size)),c1=clamp(c+1,ivec2(0),ivec2(size));
  vec4 a,b,e,g;
  if(cascade==0){a=texelFetch(sunMap0,c0,0);b=texelFetch(sunMap0,ivec2(c1.x,c0.y),0);e=texelFetch(sunMap0,ivec2(c0.x,c1.y),0);g=texelFetch(sunMap0,c1,0);}
  else{a=texelFetch(sunMap1,c0,0);b=texelFetch(sunMap1,ivec2(c1.x,c0.y),0);e=texelFetch(sunMap1,ivec2(c0.x,c1.y),0);g=texelFetch(sunMap1,c1,0);}
  return mix(mix(sunMapTexel(a,d,bias),sunMapTexel(b,d,bias),f.x),mix(sunMapTexel(e,d,bias),sunMapTexel(g,d,bias),f.x),f.y);
}
vec3 sunMapPlace(int cascade,vec3 world){
  vec4 w=vec4(world,1.);
  return vec3(dot(sunMapAxes[3*cascade],w),dot(sunMapAxes[3*cascade+1],w),dot(sunMapAxes[3*cascade+2],w));
}
// How far inside a cascade a point lies: 1 well inside, 0 at and beyond its edge.
float sunMapInside(int cascade,vec3 place){
  float edge=.5*sunMapScale[cascade].y/sunMapScale[cascade].x;
  vec2 margin=edge-abs(place.xy);
  return sunMapScale[cascade].z*smoothstep(0.,.12*edge,min(margin.x,margin.y));
}
// Share of the map in the sun shadow at this point: 0 where no cascade covers it.
float sunMapCoverage(vec3 world){
  return max(sunMapInside(0,sunMapPlace(0,world)),sunMapInside(1,sunMapPlace(1,world)));
}
// Sun light at a point after the casters of the maps (1 lit, 0 in full shadow).
// size: the receiver's own extent along the light in metres; spread: lookup
// offsets in pixels (0 for one bilinear lookup, else four of them around it).
float sunMapVisibility(vec3 world,float size,float spread){
  float light=1.,covered=0.;
  for(int cascade=0;cascade<2;cascade++){
    vec3 place=sunMapPlace(cascade,world);
    float inside=sunMapInside(cascade,place);
    if(inside<=0.)continue;
    float scale=sunMapScale[cascade].x,texel=1./scale;
    vec2 at=place.xy*scale+.5*sunMapScale[cascade].y;
    float bias=.10+2.5*texel+size;
    float seen;
    if(spread>0.){
      float r=spread*(cascade==0?1.:.6);
      seen=.25*(sunMapLookup(cascade,at+vec2(r,.4*r),place.z,bias)+sunMapLookup(cascade,at+vec2(-.4*r,r),place.z,bias)
        +sunMapLookup(cascade,at+vec2(-r,-.4*r),place.z,bias)+sunMapLookup(cascade,at+vec2(.4*r,-r),place.z,bias));
    }else seen=sunMapLookup(cascade,at,place.z,bias);
    float share=inside*(1.-covered);
    light-=share*(1.-seen);covered+=share;
    if(covered>.999)break;
  }
  return light;
}
`;

// gl: WebGL2 context with float colour buffers; family: the splat shader family.
export function makeSunMap(gl,family,cascades=sunCascades){
  const blendable=!!gl.getExtension('EXT_color_buffer_float');
  const levels=cascades.map(c=>{
    const make=(size=c.size)=>{
      const texture=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,size,size);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      const fbo=gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      return {texture,fbo};
    };
    // A cascade spread over several frames draws into a second buffer.
    const buffers=c.frames>1?[make(),make()]:[make()];
    return {...c,make,buffers,live:c.live?make():null,front:0,phase:0,view:null,pending:null,batches:[],parts:[],valid:false,
      drawnAt:0,state:null,moving:[],copied:[],fresh:false};
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  const axes=new Float32Array(24),scales=new Float32Array(8);

  // The light frame of a cascade around the eye: origin, axes and scale.
  function frameFor(c,eye,forward,sun){
    const len=Math.hypot(...sun),F=sun.map(v=>-v/len);
    let R=[F[1],-F[0],0];
    if(Math.hypot(R[0],R[1])<1e-4)R=[1,0,0];
    const rl=Math.hypot(...R);R=R.map(v=>v/rl);
    const U=[R[1]*F[2]-R[2]*F[1],R[2]*F[0]-R[0]*F[2],R[0]*F[1]-R[1]*F[0]];
    const fl=Math.hypot(forward[0],forward[1])||1;
    const C=[eye[0]+forward[0]/fl*c.reach*c.ahead,eye[1]+forward[1]/fl*c.reach*c.ahead,eye[2]];
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    // Snap the square to whole texels across the light, so the map keeps still on the world.
    const texel=2*c.reach/c.size,r=Math.round(dot(C,R)/texel)*texel,u=Math.round(dot(C,U)/texel)*texel,f=dot(C,F);
    const O=[0,1,2].map(k=>R[k]*r+U[k]*u+F[k]*f);
    return {O,R,U,F,scale:c.size/(2*c.reach),size:c.size,reach:c.reach};
  }
  // Is a sphere inside the square of a light frame (seen along the light)?
  function covers(view,x,y,z,radius){
    if(!view)return false;
    const dx=x-view.O[0],dy=y-view.O[1],dz=z-view.O[2],reach=view.reach+radius;
    return Math.abs(dx*view.R[0]+dy*view.R[1]+dz*view.R[2])<=reach&&Math.abs(dx*view.U[0]+dy*view.U[1]+dz*view.U[2])<=reach;
  }
  function writeUniforms(shader){
    levels.forEach((c,i)=>{
      const v=c.view;
      if(v&&c.valid){
        const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
        axes.set([...v.R,-dot(v.O,v.R),...v.U,-dot(v.O,v.U),...v.F,-dot(v.O,v.F)],12*i);
        scales.set([v.scale,v.size,1,0],4*i);
      }else scales.set([1,c.size,0,0],4*i);
    });
    shader.uniform4fv('sunMapAxes[0]',axes);shader.uniform4fv('sunMapScale[0]',scales);
  }
  // The same values for a program outside the family (the composite).
  function writeTo(locations){
    gl.uniform4fv(locations.axes,axes);gl.uniform4fv(locations.scales,scales);
    gl.uniform1i(locations.map0,sunMapUnits[0]);gl.uniform1i(locations.map1,sunMapUnits[1]);
  }
  // The square of the map (pixels, clamped) that a sphere covers seen along the light.
  function square(view,size,[x,y,z,r]){
    const d=[x-view.O[0],y-view.O[1],z-view.O[2]];
    const u=(d[0]*view.R[0]+d[1]*view.R[1]+d[2]*view.R[2])*view.scale+size/2;
    const v=(d[0]*view.U[0]+d[1]*view.U[1]+d[2]*view.U[2])*view.scale+size/2;
    const e=r*view.scale+2;
    const x0=Math.max(0,Math.floor(u-e)),y0=Math.max(0,Math.floor(v-e)),x1=Math.min(size,Math.ceil(u+e)),y1=Math.min(size,Math.ceil(v+e));
    return x1>x0&&y1>y0?[x0,y0,x1,y1]:null;
  }
  // The moving casters of a live cascade over a copy of its still map.
  function drawLive(c,draw){
    const view=c.view,squares=c.moving.map(b=>b.bounds?square(view,c.size,b.bounds):[0,0,c.size,c.size]).filter(Boolean);
    if(!c.fresh&&!squares.length&&!c.copied.length)return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,c.buffers[c.front].fbo);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,c.live.fbo);
    for(const [x0,y0,x1,y1] of c.fresh?[[0,0,c.size,c.size]]:[...c.copied,...squares])
      gl.blitFramebuffer(x0,y0,x1,y1,x0,y0,x1,y1,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    c.fresh=false;c.copied=squares;
    if(!c.moving.length)return;
    gl.bindFramebuffer(gl.FRAMEBUFFER,c.live.fbo);gl.viewport(0,0,c.size,c.size);
    lightUniforms(c,view);
    for(const b of c.moving)draw(b,6,false);
  }
  function lightUniforms(c,view){
    family.uniform3f('lightOrigin',...view.O);family.uniform3f('lightRight',...view.R);
    family.uniform3f('lightUp',...view.U);family.uniform3f('lightForward',...view.F);
    family.uniform2f('lightScale',view.scale,view.size);family.uniform1f('lightDetail',c.detail??0);
  }
  const sameSun=(a,b)=>Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])<1e-6;
  // The map each cascade's receivers read.
  const shown=c=>c.live&&c.valid?c.live:c.buffers[c.front];
  const sunMap={
    cascades:levels,
    // Which cascades need casters this frame: the frame of a cascade whose
    // refresh starts now, else null. The caller then chooses casters for that frame.
    // A cascade whose map still fits the camera, the sun, the shader time (seconds) and the
    // state of the world (any string or number) keeps it (slack, maxAge).
    plan(eye,forward,sun,time=0,state=null){
      return levels.map(c=>{
        if(c.phase!==0)return null;
        const next=frameFor(c,eye,forward,sun),last=c.view,age=time-c.drawnAt;
        if(c.valid&&last&&age>=0&&age<(c.maxAge??0)&&state===c.state&&sameSun(last.F,next.F)&&
          Math.hypot(next.O[0]-last.O[0],next.O[1]-last.O[1],next.O[2]-last.O[2])<=(c.slack??0)){c.pending=null;return null}
        c.drawnAt=time;c.state=state;
        return c.pending=next;
      });
    },
    // The light frame a live cascade's moving casters are drawn in this frame.
    liveView(i){
      const c=levels[i];
      return c.pending&&c.phase===c.frames-1?c.pending:c.view;
    },
    // batches[i]: the moving casters of live cascade i for this frame, each with
    // bounds [x,y,z,radius] (the square copied back from the still map).
    setMoving(i,batches){levels[i].moving=batches},
    covers,
    // batches[i]: the casters of cascade i for a refresh that starts this frame
    // (ignored for cascades in the middle of one).
    setCasters(i,batches){
      const c=levels[i];
      if(c.phase!==0)return;
      c.batches=batches;
      // Split the refresh into parts of about equal splat counts.
      const total=batches.reduce((n,b)=>n+b.count,0),parts=[];
      let part=[],sum=0;
      for(const b of batches){
        part.push(b);sum+=b.count;
        if(parts.length<c.frames-1&&sum>=total*(parts.length+1)/c.frames){parts.push(part);part=[]}
      }
      parts.push(part);
      while(parts.length<c.frames)parts.push([]);
      c.parts=parts;
    },
    // Draws this frame's share of each cascade. draw(batch,pass) is the engine's draw.
    render(draw){
      gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE);gl.blendEquationSeparate(gl.FUNC_ADD,gl.MIN);
      gl.colorMask(true,true,true,true);
      // The receiving programs sample these units; none may be bound while the map is drawn.
      for(const unit of sunMapUnits){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,null)}
      gl.activeTexture(gl.TEXTURE0);
      for(const c of levels){
        if(c.phase!==0||c.pending){
          const view=c.pending,target=c.buffers[c.frames>1?1-c.front:0];
          gl.bindFramebuffer(gl.FRAMEBUFFER,target.fbo);gl.viewport(0,0,c.size,c.size);
          if(c.phase===0){gl.clearColor(0,0,0,empty);gl.clear(gl.COLOR_BUFFER_BIT)}
          lightUniforms(c,view);
          for(const b of c.parts[c.phase]??[])draw(b,6,false);
          c.phase=(c.phase+1)%c.frames;
          if(c.phase===0){
            if(c.frames>1)c.front=1-c.front;
            c.view=view;c.valid=true;c.pending=null;c.fresh=true;
          }
        }
        if(c.live&&c.valid)drawLive(c,draw);
      }
      gl.blendEquation(gl.FUNC_ADD);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      sunMap.bind(family);
    },
    // Binds the finished maps for sampling and sets the receivers' uniforms on `shader`.
    bind(shader){
      levels.forEach((c,i)=>{gl.activeTexture(gl.TEXTURE0+sunMapUnits[i]);gl.bindTexture(gl.TEXTURE_2D,shown(c).texture)});
      gl.activeTexture(gl.TEXTURE0);
      if(shader)writeUniforms(shader);
    },
    uniforms:writeUniforms,writeTo,
    // A cascade at another size in pixels (the quality setting); it is drawn anew.
    resize(i,size){
      const c=levels[i];
      if(c.size===size)return;
      for(const b of [...c.buffers,c.live].filter(Boolean)){gl.deleteTexture(b.texture);gl.deleteFramebuffer(b.fbo)}
      c.size=size;c.buffers=c.buffers.map(()=>c.make(size));c.live=c.live?c.make(size):null;
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      c.phase=0;c.valid=false;c.view=null;c.pending=null;c.copied=[];scales.set([1,size,0,0],4*i);
    },
    // Forget the maps (night, or the feature switched off): receivers see no cascade.
    reset(){
      for(const c of levels){c.phase=0;c.valid=false;c.view=null;c.pending=null;c.moving=[];c.copied=[]}
      levels.forEach((c,i)=>scales.set([1,c.size,0,0],4*i));
    },
    // The finished map texture of each cascade (for binding in a program of one's own).
    textures(){return levels.map(c=>shown(c).texture)},
    get active(){return levels.some(c=>c.valid)},
    blendable,
  };
  return sunMap;
}
