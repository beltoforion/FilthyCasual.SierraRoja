// One surface for the whole view. The inner grid follows the 25 cm
// terrain samples at shorelines. Coarser bands follow the flow cells, with shared
// vertices across the entire mesh (including the edge of the flood grid).
import {compileProgram,useProgram,uniformLocations} from './engine/gl.js';
import {tsunamiGrid} from './tsunami-flow.js';
import {harbourBasinShader} from './harbour.js';
import {waveForcingShader} from './sea.js';
import {waterUnit,waterStateShader,waterAtlasShader,waterFragmentShader,makeWaterFeed,nearestLamps,waterLampLimit} from './water-surface.js';

const {nx,ny}=tsunamiGrid;
const half=240,side=2*half+1;
// Omit 16, 32, 96 or 128 metres of fine bands when seen from above.
// These widths are whole multiples of the solver pitch, so no seam shifts.
export function waterGridSkip(clearance){
  return clearance>128?158:clearance>64?142:clearance>32?78:clearance>16?52:0;
}
export function waterGrid(){
  const indices=new Uint32Array(6*(side-1)**2);
  for(let y=0,k=0;y<side-1;y++)for(let x=0;x<side-1;x++){
    const i=y*side+x;
    indices[k++]=i;indices[k++]=i+1;indices[k++]=i+side;
    indices[k++]=i+side;indices[k++]=i+1;indices[k++]=i+side+1;
  }
  return {indices,side};
}

const vertex=`#version 300 es
precision highp float;
uniform vec3 eye,forwardDir,rightDir,upDir,storm;
uniform vec2 zoom;
uniform float seconds,gridSkip;
uniform highp sampler2D waterMap,waterMapB;
${waterAtlasShader}
out vec3 where;
out vec4 water;
out vec4 details;
${harbourBasinShader}
${waveForcingShader}
out float mobileShare;
${waterStateShader}
void main(){
  vec2 cell=vec2(gl_VertexID%${side},gl_VertexID/${side})-${half}.;
  // Every spacing divides the flow cell, up to the solver's own pitch.
  // Align each band in world space. Round towards the centre so the seam
  // is never wider than one interval of the coarser band.
  vec2 a=abs(cell),dir=sign(cell);
  // From above, reassign the sub-pixel shore bands to the floodplain.
  // Never skip a solver line, even at the join between two bands.
  vec2 span=.25*a,pitch=vec2(.25);
  const float ends[6]=float[6](40.,72.,142.,158.,166.,174.);
  for(int j=0;j<6;j++){
    float end=max(0.,ends[j]-gridSkip);
    span+=pitch*max(a-end,vec2(0));
    pitch+=pitch*step(end+.5,a);
  }
  // Increase the spacing gradually beyond the last aligned cell.
  vec2 outer=max(a-224.,vec2(0));
  span+=outer*16.*(exp2(.41*outer)-1.);
  vec2 centre=floor(eye.xy);
  vec2 offset=dir*(span-mod(dir*centre,pitch));
  vec2 xy=centre+offset;
  vec4 state=vec4(0.,-16.,0.,0.);
  float foam=0.;
  for(int i=0;i<waterFields;i++){
    if(!covers(i,xy))continue;
    vec2 at=waterUV(i,xy);
    vec4 reach=textureLod(waterMap,at,0.);
    if(reach.y>state.y){
      state=reach;
      foam=textureLod(waterMapB,at,0.).y;
    }
  }
  float lift;
  vec4 mobile=sampleState(xy,state.x,lift);
  float rise=mobile.x-state.x;
  mobileShare=0.;
  // The flow grid stores absolute depth on dry land and excess above
  // a perennial channel. A missing bed sample (-16) is never an elevation.
  // Keep the solver's extrapolated level through the zero-depth contour
  // so adjacent dry vertices cannot drag a shallow pool down to datum.
  if(lift>.035&&mobile.y<=.04&&state.y> -16.){
    state.x+=lift;
    state.y=max(state.y,mobile.y-.04);
    foam=0.;
  }else if(state.y<=0.){
    if(mobile.y>.04||mobile.y>state.y||state.y<=-16.||(rise>.035&&mobile.y> -16.)){
      state=mobile;
      state.y-=.04;
      mobileShare=mobile.y>.04?1.:0.;
      foam=0.;
    }
  }else if(mobile.x<-.035||mobile.y>.04&&rise>.035){
    float depth=mobile.x<0.?min(mobile.y,state.y+rise):max(mobile.y,state.y+rise);
    state=vec4(mobile.x,depth,mobile.zw);
    if(rise>.1)foam=0.;
  }else if(mobile.y>.04&&abs(rise)<=.035){
    // A passing wave can cross the resting level at full speed. Keep
    // its current through the crossing so foam has no grid-shaped holes.
    state.zw=mobile.zw;
  }
  // Outside the surveyed shelf the open ocean continues at sea level.
  if(state.y<=-16.&&xy.x>730.)state=vec4(0.,45.,0.,0.);
  float sigma=clamp(.6+length(xy-eye.xy)*.003,.6,12.);
  vec2 shift;float cap;
  vec4 wind=waveParcel(xy,sigma,shift,cap);
  wind=waveParcel(xy-shift,sigma,shift,cap);
  float strength=1.-smoothstep(.035,.65,abs(state.x));
  state.xy+=strength*wind.xx;
  where=vec3(xy,state.x);
  water=vec4(state.yzw,max(foam,strength*max(wind.w,cap*.55)));
  // A positive fourth component marks triangles beyond the aligned grid.
  details=vec4(wind.yz*strength,foam,max(outer.x,outer.y));
  vec3 ray=where-eye;
  float d=dot(ray,forwardDir);
  gl_Position=vec4(vec2(dot(ray,rightDir),dot(ray,upDir))*zoom,d-.12,d);
}`;

function texture(gl,unit,w,h,format){
  gl.activeTexture(gl.TEXTURE0+unit);
  const object=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,object);
  gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  return object;
}

export function makeSurface(gl,route){
  const feed=makeWaterFeed(route.waterSkyline,route.ground),lamps=new Float32Array(4*waterLampLimit);
  const program=compileProgram(gl,vertex,waterFragmentShader,'Water');
  const u=uniformLocations(gl,program,'phase seconds gridSkip eye forwardDir rightDir upDir zoom sunDirection skyZenith skyHorizon skyGlow skyAnti skyHalo litSun litLevel night storm snow focal aerial fair waterMap waterMapB waterFields waterBox[0] waterSize[0] waterBounds[0] waterTexel waterLamps[0] waterLampCount previousState nextState evolving');
  const {indices}=waterGrid(),vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const layers=[0,1].map(i=>texture(gl,24+i,nx,ny,gl.RGBA32F));
  gl.activeTexture(gl.TEXTURE0);
  const boxes=new Float32Array(feed.boxes),sizes=new Float32Array(feed.sizes),bounds=new Float32Array(feed.bounds);
  let version=-1;
  return (cam,w,h,sun,lit,seconds,settings,night)=>{
    const wave=route.hydrology??route.tsunami;
    useProgram(gl,program);
    gl.bindVertexArray(vao);
    feed.bind(gl,wave?.banks);
    gl.uniform1i(u.waterMap,waterUnit);gl.uniform1i(u.waterMapB,waterUnit+1);
    gl.uniform4fv(u['waterBox[0]'],boxes);gl.uniform3fv(u['waterSize[0]'],sizes);gl.uniform2f(u.waterTexel,...feed.texel);
    gl.uniform4fv(u['waterBounds[0]'],bounds);gl.uniform1i(u.waterFields,boxes.length/4);
    gl.uniform1i(u.previousState,24);gl.uniform1i(u.nextState,25);
    gl.uniform1i(u.evolving,Number(!!wave?.visible));
    for(let i=0;i<2;i++){
      gl.activeTexture(gl.TEXTURE0+24+i);gl.bindTexture(gl.TEXTURE_2D,layers[i]);
      if(wave?.visible&&wave.version!==version)
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,nx,ny,gl.RGBA,gl.FLOAT,i?wave.water:wave.last);
    }
    if(wave?.visible)version=wave.version;
    gl.activeTexture(gl.TEXTURE0);
    const scale=1/Math.tan(cam.fov*.5);
    const [x,y,z]=cam.eye;
    const clearance=z-Math.max(route.ground(x,y),wave?.waterAt(x,y)??0);
    gl.uniform1f(u.gridSkip,waterGridSkip(clearance));
    gl.uniform2f(u.zoom,scale*h/w,scale);gl.uniform1f(u.focal,h*scale*.5);
    gl.uniform3fv(u.eye,cam.eye);gl.uniform3fv(u.forwardDir,cam.forward);
    gl.uniform3fv(u.rightDir,cam.right);gl.uniform3fv(u.upDir,cam.up);
    gl.uniform3fv(u.sunDirection,sun);gl.uniform3fv(u.skyZenith,lit.zenith);gl.uniform3fv(u.skyHorizon,lit.horizon);
    gl.uniform4fv(u.skyGlow,lit.glow);gl.uniform4fv(u.skyAnti,lit.anti);gl.uniform4fv(u.skyHalo,lit.halo);
    gl.uniform3fv(u.litSun,lit.sunLight);gl.uniform4fv(u.litLevel,lit.levels);
    gl.uniform1f(u.phase,wave?.mix??1);gl.uniform1f(u.seconds,seconds);
    gl.uniform1i(u.night,Number(night));gl.uniform1i(u.fair,Number(settings.weather==='clear'));
    gl.uniform1i(u.aerial,Number(lit.switches[1]>.5));
    gl.uniform3f(u.storm,Number(settings.weather==='storm'),0,0);
    gl.uniform2f(u.snow,settings.snowCover??0,Number(settings.weather==='snow'));
    const count=night&&route.waterLamps?nearestLamps(route.waterLamps,cam.eye,lamps):0;
    gl.uniform1i(u.waterLampCount,count);
    if(count)gl.uniform4fv(u['waterLamps[0]'],lamps);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_INT,0);
    gl.bindVertexArray(null);
  };
}
