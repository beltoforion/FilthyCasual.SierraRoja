// The flood owns depth just like inland water. Draw its connected surface
// once, before the volume, so emerging trees and roofs can break the surface.
import {compileProgram,useProgram,uniformLocations} from './engine/gl.js';
import {tsunamiGrid} from './tsunami-flow.js';

const {nx,ny,dx,x0,y0}=tsunamiGrid;
const bedUnit=22;
export const bedDeclarations=`
uniform highp sampler2D bedChange;
uniform bool bedMoved;
`;
export const moveBed=`
  if(bedMoved&&s.w!=2.&&(batchKind<=0||batchKind==3||batchKind==4||batchKind==5||batchKind==7||batchKind==8)&&!noGround(int(surface.a))){
    bool rooted=batchKind==3||batchKind==5||batchKind==8;
    vec2 uv=((rooted?origin.xy:p.xy)-vec2(${x0}.,${y0}.))/${dx}.;
    if(all(greaterThanEqual(uv,vec2(0)))&&all(lessThan(uv,vec2(${nx-1}.,${ny-1}.)))){
      float dz=textureLod(bedChange,(uv+.5)/vec2(${nx}.,${ny}.),0.).r;
      if(rooted)origin.z+=dz;
      else p.z+=dz;
      if(s.w==3.){
        impactPlane.x+=dz;
        color=mix(color,vec3(.39,.30,.21),smoothstep(.015,.3,dz)*.68);
        color*=1.-.32*smoothstep(.03,.6,-dz);
      }
    }
  }`;

const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec4 oldState;
layout(location=1) in vec4 newState;
uniform vec3 eye,forwardDir,rightDir,upDir;
uniform vec2 zoom;
uniform float phase;
out vec3 where;
out vec3 water;
void main(){
  vec2 xy=vec2(${x0}.,${y0}.)+${dx}.*vec2(gl_VertexID%${nx},gl_VertexID/${nx});
  vec4 state=mix(oldState,newState,phase);
  water=state.yzw;
  where=vec3(xy,state.x);
  vec3 ray=where-eye;
  float d=dot(ray,forwardDir);
  gl_Position=vec4(vec2(dot(ray,rightDir),dot(ray,upDir))*zoom,d-.12,d);
}`;

const fragment=`#version 300 es
precision highp float;
in vec3 where;
in vec3 water;
uniform vec3 eye,forwardDir,sun,sky,sunLight,skyLight;
uniform float clock;
layout(location=0) out vec4 pixel;
layout(location=1) out vec4 thickness;
float hash(vec2 p){
  vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise2(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
// Stretched patches of entrained air ride with local velocity. Two overlapping
// phases reset the advection before differences in current stretch it too far.
float eddies(vec2 p,vec2 v,float phase){
  vec2 q=p-v*(phase-.5)*1.6;
  q.x*=.8;
  vec2 r=vec2(noise2(q*.17),noise2(q*.17+27.));
  return .49*noise2(q*.39+r)+.32*noise2(q*1.12+r*2.)+.19*noise2(q*3.6);
}
void main(){
  vec3 ray=where-eye;
  float d=dot(ray,forwardDir);
  vec3 n=normalize(cross(dFdx(where),dFdy(where)));
  if(n.z<0.)n=-n;
  vec2 v=water.yz;
  float speed=length(v),h=water.x;
  vec2 p=where.xy;
  float a=fract(clock/1.6);
  float foamNoise=mix(eddies(p,v,a),eddies(p,v,fract(a+.5)),abs(2.*a-1.));
  float swell=sin(dot(p,vec2(.45,.7))+clock*1.8)*.038+sin(dot(p,vec2(1.7,-.29))-2.3*clock)*.021;
  float wave=swell+.10*(foamNoise-.5);
  vec3 tx=dFdx(where),ty=dFdy(where);
  vec3 normal=normalize(cross(tx+vec3(0,0,dFdx(wave)),ty+vec3(0,0,dFdy(wave))));
  if(normal.z<0.)normal=-normal;
  if(h<.035||where.z<.035||d>=2399.)discard;
  vec3 view=normalize(-ray);
  float facing=clamp(dot(view,normal),0.,1.);
  float fresnel=.055+.79*pow(1.-facing,4.);
  float breaker=smoothstep(.012,.22,1.-n.z)+smoothstep(.72,1.8,speed/sqrt(9.81*max(.35,h)));
  float churn=smoothstep(1.,20.,speed);
  float edge=(1.-smoothstep(.08,1.7,h))*smoothstep(.1,2.,speed);
  float foam=smoothstep(.70,.96,foamNoise+.18*min(1.,breaker)+.062*churn+.19*edge);
  float sediment=(1.-smoothstep(460.,750.,p.x))*(.46+.45*churn);
  vec3 body=mix(vec3(.055,.285,.32),vec3(.36,.275,.178),sediment);
  body*=.88+.20*foamNoise+.10*max(0.,dot(normal,sun));
  float glitter=pow(max(0.,dot(reflect(-view,normal),sun)),95.);
  vec3 light=skyLight+sunLight*(.32+.54*max(0.,dot(n,sun)));
  vec3 color=mix(body*light,sky,fresnel)+sunLight*glitter*.38;
  color=mix(color,vec3(.89,.94,.91)*light,foam);
  // From below the surface the camera sees the turbid water column.
  if(dot(n,view)<0.)color=body*light*(.42+.32*foamNoise)+.13*foam*light;
  float offshore=smoothstep(0.,40.,p.x-(682.+26.*sin(p.y/129.)+10.*sin(p.y/52.)));
  float opacity=mix(.31,.995,smoothstep(.025,.85,h))*smoothstep(.035,mix(.25,1.3,offshore),where.z);
  opacity*=1.-smoothstep(1100.,1356.,where.x);
  if(opacity<.02)discard;
  gl_FragDepth=d/2400.;
  pixel=vec4(color*opacity,opacity);
  thickness=vec4(d*opacity,opacity,0.,opacity);
}`;

function makeSurface(gl){
  const program=compileProgram(gl,vertex,fragment,'Tsunami');
  const u=uniformLocations(gl,program,'phase clock eye forwardDir rightDir upDir zoom sun sky skyLight sunLight');
  const indices=new Uint32Array(6*(nx-1)*(ny-1));
  for(let y=0,k=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
    const i=y*nx+x;
    indices[k++]=i;indices[k++]=i+1;indices[k++]=i+nx;
    indices[k++]=i+nx;indices[k++]=i+1;indices[k++]=i+nx+1;
  }
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  const buffers=[gl.createBuffer(),gl.createBuffer()];
  for(let i=0;i<2;i++){
    gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);
    gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,0,0);
  }
  gl.bindVertexArray(null);
  let version=-1;
  return (wave,cam,w,h,sun,lit,seconds)=>{
    useProgram(gl,program);
    gl.bindVertexArray(vao);
    if(wave.version!==version){
      for(let i=0;i<2;i++){
        gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);
        gl.bufferData(gl.ARRAY_BUFFER,i?wave.water:wave.last,gl.DYNAMIC_DRAW);
      }
      version=wave.version;
    }
    const scale=1/Math.tan(cam.fov*.5);
    gl.uniform2f(u.zoom,scale*h/w,scale);
    gl.uniform3fv(u.eye,cam.eye);gl.uniform3fv(u.forwardDir,cam.forward);
    gl.uniform3fv(u.rightDir,cam.right);gl.uniform3fv(u.upDir,cam.up);
    gl.uniform3fv(u.sun,sun);gl.uniform3fv(u.sky,lit.horizon);
    gl.uniform3fv(u.skyLight,lit.skyLight);gl.uniform3fv(u.sunLight,lit.sunLight);
    gl.uniform1f(u.phase,wave.mix);gl.uniform1f(u.clock,seconds);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_INT,0);
    gl.bindVertexArray(null);
  };
}

export function makeFloodFeed(gl,splats,wave){
  let surface,bed,version=-1;
  splats.uniform1i('bedChange',bedUnit);
  return {
    bind(){
      splats.uniform1i('bedMoved',wave?.change?1:0);
      if(!wave?.change)return;
      gl.activeTexture(gl.TEXTURE0+bedUnit);
      if(!bed){
        bed=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,bed);
        gl.texStorage2D(gl.TEXTURE_2D,1,gl.R16F,nx,ny);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      }
      gl.bindTexture(gl.TEXTURE_2D,bed);
      if(wave.version!==version){
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,nx,ny,gl.RED,gl.FLOAT,wave.change);
        version=wave.version;
      }
    },
    add(batches,...args){
      if(!wave?.water)return;
      surface??=makeSurface(gl);
      batches.push({drawSurface:()=>surface(wave,...args)});
    }
  };
}
