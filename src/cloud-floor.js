// The floor of the clouds: how high the land lies, smoothed over some 800 m, under every place
// of the world, and never more than cloudClearance below the highest land within some 600 m:
// the lowest clouds (75 m over the floor) pass over a lone summit such as the volcano's cone
// (170 m out of a plain at 10 m) instead of wrapping its flanks as a bank of fog. Clouds
// lowered to mist (Wolkenhöhe under 60 %) settle on the plain floor instead (low, the mean of
// the land alone), so that the mist lies in the hollows and the summits stand out of it. The clouds, the showers' rain and the thunderstorm's deck keep their built height
// (world.js makeSky, weather.js, showers.js: metres above this floor), so that over high land
// they float as high above it as over the plain. It is a property of the place alone: a
// cloud keeps its height wherever the eye is, and rises a little as the wind carries it over
// a range of hills. The sea is its own floor (0).
//
//   const floor=makeCloudFloor(route);
//   floor.at(x,y)                 // metres, bilinear as the shader reads it
//   floor.low(x,y)                // the plain floor of the mist, metres
//   floor.bind(gl,unit)           // the map as a texture (RG16F, linear: r floor, g low)
//   floor.box                     // [x0, y0, 1/span]: the shader reads at (xy-box.xy)*box.z
// cloudFloorGLSL declares cloudFloor (sampler), cloudFloorBox (vec3), cloudBase(xy) and
// cloudBaseLow(xy).
export const cloudFloorUnit=21;
export const cloudFloorSpan=16000,cloudFloorSize=128,cloudClearance=35;
const origin=-cloudFloorSpan/2,texel=cloudFloorSpan/cloudFloorSize;

export function makeCloudFloor(route){
  const n=cloudFloorSize,ground=new Float32Array(n*n),data=new Float32Array(n*n),plain=new Float32Array(n*n);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=origin+(i+.5)*texel,y=origin+(j+.5)*texel;
    // Four samples per texel, so that a narrow ridge counts by its share.
    let sum=0;
    for(const [u,v] of [[-.25,-.25],[.25,-.25],[-.25,.25],[.25,.25]])sum+=Math.max(0,route?route.surface(x+u*texel,y+v*texel):0);
    ground[j*n+i]=sum/4;
  }
  // The highest land within five texels (625 m) each way, less the clearance, lifts the mean.
  const high=new Float32Array(n*n);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    let top=0;
    for(let b=Math.max(0,j-5);b<=Math.min(n-1,j+5);b++)for(let a=Math.max(0,i-5);a<=Math.min(n-1,i+5);a++)
      if((a-i)**2+(b-j)**2<=25)top=Math.max(top,ground[b*n+a]);
    high[j*n+i]=top-cloudClearance;
  }
  // A box blur of three texels each way, twice across and down (about 800 m wide).
  const blur=(from,to,dx,dy)=>{
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      let sum=0,count=0;
      for(let k=-3;k<=3;k++){
        const a=i+k*dx,b=j+k*dy;
        if(a<0||b<0||a>=n||b>=n)continue;
        sum+=from[b*n+a];count++;
      }
      to[j*n+i]=sum/count;
    }
  };
  blur(ground,data,1,0);blur(data,ground,0,1);
  for(let k=0;k<n*n;k++)plain[k]=ground[k];
  for(let k=0;k<n*n;k++)ground[k]=Math.max(ground[k],high[k]);
  blur(ground,data,1,0);blur(data,ground,0,1);
  blur(plain,data,1,0);blur(data,plain,0,1);
  // Smooth the approaches to isolated peaks without losing clearance over
  // the summit. Mist still follows the local plain. Bound the gradient of
  // the bilinear field on both axes with a forward and a backward sweep.
  const drop=.19*texel;
  for(const stride of [1,n]){
    for(let i=stride;i<n*n;i++)if(stride===n||i%n)ground[i]=Math.max(ground[i],ground[i-stride]-drop);
    for(let i=n*n-stride-1;i>=0;i--)if(stride===n||(i+1)%n)ground[i]=Math.max(ground[i],ground[i+stride]-drop);
  }
  data.set(ground);
  const pairs=new Float32Array(2*n*n);
  for(let k=0;k<n*n;k++){pairs[2*k]=data[k];pairs[2*k+1]=plain[k]}
  const box=[origin,origin,1/cloudFloorSpan];
  let texture=null;
  const read=map=>(x,y)=>{
    const u=Math.min(n-1,Math.max(0,(x-origin)/texel-.5)),v=Math.min(n-1,Math.max(0,(y-origin)/texel-.5));
    const i=Math.min(n-2,Math.floor(u)),j=Math.min(n-2,Math.floor(v)),fu=u-i,fv=v-j;
    const a=map[j*n+i],b=map[j*n+i+1],c=map[(j+1)*n+i],d=map[(j+1)*n+i+1];
    return (a*(1-fu)+b*fu)*(1-fv)+(c*(1-fu)+d*fu)*fv;
  };
  const at=read(data),low=read(plain);
  function bind(gl,unit){
    gl.activeTexture(gl.TEXTURE0+unit);
    if(!texture){
      texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RG16F,n,n,0,gl.RG,gl.FLOAT,pairs);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    }else gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.activeTexture(gl.TEXTURE0);
  }
  return {at,low,bind,box,data,size:n};
}

export const cloudFloorGLSL=`
uniform highp sampler2D cloudFloor;
uniform vec3 cloudFloorBox;
float cloudBase(vec2 xy){return textureLod(cloudFloor,(xy-cloudFloorBox.xy)*cloudFloorBox.z,0.).r;}
float cloudBaseLow(vec2 xy){return textureLod(cloudFloor,(xy-cloudFloorBox.xy)*cloudFloorBox.z,0.).g;}
`;
