// The picture after the composite: bloom, exposure, tone curve and grade.
//
// The composite writes the frame into a half-float target, where lamps, the sun
// and fire may exceed white. Bloom takes what is brighter than white into a chain
// of ever smaller targets (half, quarter ... 1/32 of the screen) and blurs it back
// up; the last pass adds it to the frame, maps the result onto the screen with a
// filmic curve and grades it. All passes are full-screen triangles of fixed size,
// so the cost does not depend on the scene: one full-size pass, and five plus four
// small ones (together less than half a full-size pass).
//
//   const post=makePost(gl);  post.resize(w,h);
//   bind post.framebuffer, draw the frame;  post.finish({grade,bloom,exposure});
//
// settings: grade 0/1 (tone curve and colour grade; without it the frame is only
// clipped to white), bloom (strength, 0 off), exposure (1 neutral).
import {compileProgram,useProgram,uniformLocations,framebuffer} from './gl.js';

export const bloomLevels=5;

const screenVertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
// The frame's colours are display-referred (gamma 2.2); light adds up linearly.
const header=`#version 300 es
precision highp float;
uniform sampler2D source;
uniform vec2 texel;
out vec4 result;
vec3 linear(vec3 c){return pow(max(c,vec3(0)),vec3(2.2));}
vec2 at(){return gl_FragCoord.xy*2.*texel;}
`;
// Half size: four bilinear taps cover a 4x4 block. Each tap is weighted down by its
// own brightness, so a single blazing pixel cannot flicker into a large blot.
// Only light above white (soft knee) passes.
export const prefilterShader=`${header}
uniform vec2 knee;
vec3 tap(vec2 offset){
  vec3 c=linear(texture(source,at()+offset*texel).rgb);
  float bright=max(c.r,max(c.g,c.b));
  float soft=clamp(bright-knee.x+knee.y,0.,2.*knee.y);
  soft=soft*soft/(4.*knee.y+.0001);
  return c*max(soft,bright-knee.x)/max(bright,.0001)/(1.+bright*.25);
}
void main(){
  vec3 c=tap(vec2(-1,-1))+tap(vec2(1,-1))+tap(vec2(-1,1))+tap(vec2(1,1));
  result=vec4(.25*c,1.);
}`;
// Each further level halves the size with the same 4x4 box.
export const downShader=`${header}
void main(){
  vec2 p=at();
  vec3 c=texture(source,p+vec2(-1,-1)*texel).rgb+texture(source,p+vec2(1,-1)*texel).rgb
    +texture(source,p+vec2(-1,1)*texel).rgb+texture(source,p+vec2(1,1)*texel).rgb;
  result=vec4(.25*c,1.);
}`;
// Back up: a 3x3 tent of the smaller level is added onto the larger one.
export const upShader=`#version 300 es
precision highp float;
uniform sampler2D source;
uniform vec2 texel,screen;
uniform float spread;
out vec4 result;
void main(){
  vec2 p=gl_FragCoord.xy/screen;vec2 d=texel*spread;
  vec3 c=4.*texture(source,p).rgb;
  c+=2.*(texture(source,p+vec2(d.x,0)).rgb+texture(source,p-vec2(d.x,0)).rgb+texture(source,p+vec2(0,d.y)).rgb+texture(source,p-vec2(0,d.y)).rgb);
  c+=texture(source,p+d).rgb+texture(source,p-d).rgb+texture(source,p+vec2(d.x,-d.y)).rgb+texture(source,p+vec2(-d.x,d.y)).rgb;
  result=vec4(c/16.,1.);
}`;
// The screen. Tone curve: linear up to a knee, then an exponential shoulder that
// reaches white only far above it. The grade is applied to
// the mapped picture: an S-curve on luminance, a little more colour, cool shade and
// warm light, and a soft vignette. A trace of noise breaks the bands of the sky.
export const finalShader=`#version 300 es
precision highp float;
uniform sampler2D scene,bloom;
uniform vec2 screen;
// x grade (0 off), y bloom strength, z exposure, w shoulder knee (linear)
uniform vec4 look;
// x S-curve, y saturation, z split toning, w vignette
uniform vec4 grading;
out vec4 result;
vec3 shoulder(vec3 x){
  float k=look.w;
  vec3 over=max(x-k,0.);
  return min(x,vec3(k))+(1.-k)*(1.-exp(-over/(1.-k)));
}
vec3 graded(vec3 c){
  float luma=max(.0001,dot(c,vec3(.2126,.7152,.0722)));
  // Contrast round a pivot in the upper midtones; the deep shade (night) is left nearly alone.
  float l=clamp(luma,0.,1.),curved=l+grading.x*4.*(l-.42)*l*(1.-l)*smoothstep(0.,.3,l);
  vec3 g=c*(curved/luma);
  float after=dot(g,vec3(.2126,.7152,.0722));
  g=max(mix(vec3(after),g,grading.y),0.);
  g*=mix(vec3(1.)+grading.z*vec3(-.8,-.2,1.1),vec3(1.)+grading.z*vec3(.7,.05,-.9),smoothstep(.10,.75,after));
  vec2 uv=gl_FragCoord.xy/screen-.5;
  return g*(1.-grading.w*dot(uv,uv)*(1.+.3*uv.y));
}
void main(){
  // The composite's frame, half-float: anything the composite adds (haze, light shafts) is
  // already in it, brighter than white where it must be.
  vec3 c=texelFetch(scene,ivec2(gl_FragCoord.xy),0).rgb;
  if(look.y>0.){
    // The bloom is stored linear; it joins the frame in linear light.
    vec3 glow=texture(bloom,gl_FragCoord.xy/screen).rgb;
    c=pow(pow(max(c,vec3(0)),vec3(2.2))+look.y*glow,vec3(1./2.2));
  }
  if(look.x>.5){
    vec3 l=pow(max(c,vec3(0)),vec3(2.2))*look.z;
    c=graded(pow(shoulder(l),vec3(1./2.2)));
  }
  float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  result=vec4(clamp(c,0.,1.)+(n-.5)/255.,1.);
}`;

function linearTexture(gl,width,height){
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,width,height);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return texture;
}

export function makePost(gl){
  const make=(fragment,names)=>{const program=compileProgram(gl,screenVertex,fragment);return {program,u:uniformLocations(gl,program,names)}};
  const prefilter=make(prefilterShader,'source texel knee');
  const down=make(downShader,'source texel');
  const up=make(upShader,'source texel screen spread');
  const final=make(finalShader,'scene bloom screen look grading');
  let scene=null,levels=[],width=0,height=0;
  const post={framebuffer:null,resize,finish,levels:()=>levels.map(l=>[l.width,l.height])};

  function resize(w,h){
    width=w;height=h;
    if(scene){gl.deleteTexture(scene.texture);gl.deleteFramebuffer(scene.fbo)}
    for(const l of levels){gl.deleteTexture(l.texture);gl.deleteFramebuffer(l.fbo)}
    const texture=linearTexture(gl,w,h);
    scene={texture,fbo:framebuffer(gl,[texture])};
    post.framebuffer=scene.fbo;
    levels=[];
    for(let i=0,lw=w,lh=h;i<bloomLevels;i++){
      lw=Math.max(1,lw>>1);lh=Math.max(1,lh>>1);
      const t=linearTexture(gl,lw,lh);
      levels.push({texture:t,fbo:framebuffer(gl,[t]),width:lw,height:lh});
    }
  }
  function pass(target,program,input,w,h){
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.viewport(0,0,w,h);
    useProgram(gl,program.program);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,input);gl.uniform1i(program.u.source,0);
  }
  // settings: {grade, bloom, exposure, knee?, grading?:[curve, saturation, split, vignette]}
  function finish(settings){
    const bloom=settings.bloom??0,grade=settings.grade??0;
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthMask(false);gl.colorMask(true,true,true,true);
    if(bloom>0){
      pass(levels[0].fbo,prefilter,scene.texture,levels[0].width,levels[0].height);
      gl.uniform2f(prefilter.u.texel,1/width,1/height);gl.uniform2f(prefilter.u.knee,1,.5);
      gl.drawArrays(gl.TRIANGLES,0,3);
      for(let i=1;i<levels.length;i++){
        const from=levels[i-1],to=levels[i];
        pass(to.fbo,down,from.texture,to.width,to.height);
        gl.uniform2f(down.u.texel,1/from.width,1/from.height);
        gl.drawArrays(gl.TRIANGLES,0,3);
      }
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      for(let i=levels.length-1;i>0;i--){
        const from=levels[i],to=levels[i-1];
        pass(to.fbo,up,from.texture,to.width,to.height);
        gl.uniform2f(up.u.texel,1/from.width,1/from.height);gl.uniform2f(up.u.screen,to.width,to.height);
        gl.uniform1f(up.u.spread,1);
        gl.drawArrays(gl.TRIANGLES,0,3);
      }
      gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,width,height);
    useProgram(gl,final.program);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,scene.texture);gl.uniform1i(final.u.scene,0);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,levels[0].texture);gl.uniform1i(final.u.bloom,1);
    gl.uniform2f(final.u.screen,width,height);
    // The prefilter averaged four taps per level pixel; the up chain adds five levels.
    gl.uniform4f(final.u.look,grade,bloom/bloomLevels,settings.exposure??1,settings.knee??.6);
    gl.uniform4fv(final.u.grading,settings.grading??[.28,1.08,.035,.16]);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,null);
  }
  return post;
}
