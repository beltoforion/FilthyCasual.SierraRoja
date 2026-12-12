import {pier,restaurant,shops} from './promenade-plan.js';
import {rgb} from './cloud.js';
import {gridX,gridY} from './regions.js';

export const beaconPeriod=12;
export const beaconLength=185;

// The two offset grids cover all four sides of a block. Their geometry and
// the shader's downward lighting lobes use the exact same optical centres.
const lampOffsets=[[18.52,-15.5],[ -15.5,18.52]];
export function addStreetlights(cloud,route,height,i,j,line){
  route.streetlights??=new Float32Array(32*4);
  const cx=gridX[i]+24,cy=gridY[j]+24;
  for(let side=0;side<2;side++){
    const [dx,dy]=lampOffsets[side],outX=1-side,outY=side;
    const x=cx+dx,y=cy+dy,baseX=x-1.62*outX,baseY=y-1.62*outY,z=height(baseX,baseY);
    const iron=rgb('343c40'),h=5.12;
    line([baseX,baseY,z],[baseX,baseY,z+5.0],.09,iron);
    line([baseX,baseY,z+5],[x,y,z+5.18],.095,iron);
    const angle=side*Math.PI/2;
    cloud.add(x,y,z+h,.43,.20,.12,rgb('b9ad92'),angle);
    for(let n=-2;n<=2;n++)cloud.add(x+outX*n*.092,y+outY*n*.092,z+h-.097,
      .115,.139,.040,rgb('eedbb3'),angle,.98,8,0,0,87);
    cloud.add(x,y,z+h-.13,.69,.52,.25,rgb('ffdeb3'),angle,.19,8,0,0,90);
    const id=side*16+j*4+i;
    route.streetlights.set([x,y,z+h-.097,.93+.065*Math.sin(id*5.7)],4*id);
  }
}

// The range along the optical axis is packed with the material. All samples
// share the lens pivot. Orientation and position follow the rotating optic.
export function addBeacon(cloud,x,y,z){
  const light=rgb('fff1d2');
  cloud.add(x,y,z,.61,.61,.63,light,0,.98,10,0,0,93);
  cloud.add(x,y,z,1.67,1.67,1.25,light,0,.31,10,0,0,95);
  // Two beams from opposite sides of the lens; the second one's range is packed
  // with 256 added, so the shader sends it the other way.
  for(const back of [0,256])for(let d=1.6;d<beaconLength;d+=1.75){
    const radial=.24+.021*d,vertical=.20+.010*d;
    const alpha=.21*Math.exp(-d/82);
    cloud.add(x,y,z,1.82,radial,vertical,light,0,alpha,10,0,0,94+(d+back)/512);
    cloud.add(x,y,z,2.1,radial*1.82,vertical*1.54,rgb('dcd9c9'),0,.38*alpha,10,0,0,94+(d+back)/512);
  }
}
// Front of a shop and the spacing of the lamps either side of its entrance.
const shopLamps=s=>[s.x+s.w/2+s.porch,s.y,s.d/6].map(v=>v.toFixed(2)).join(',');
export const cityLighting=`
uniform vec4 streetlights[32];
uniform float highestStreetlamp;
vec3 streetIllumination(vec3 at){
  // Nearest lanterns along the pier, plus the much warmer spill of the
  // restaurant windows onto the tables and the timber deck beneath them.
  if(at.x>=${pier.x}.&&at.x<=${pier.end+2}.&&at.y>=${pier.south-2}.&&at.y<=${pier.north+2}.&&at.z>1.){
    vec2 d=abs(at.xy-vec2(${restaurant.x}.,${restaurant.y}));
    vec2 outside=max(d-vec2(6.5),0.);
    float spill=exp2(-.063*dot(outside,outside)-.08*abs(at.z-6.));
    vec2 lamp=abs(vec2(mod(at.x-${pier.x}.+9.,18.)-9.,abs(at.y-${pier.y}.)-3.78));
    float pool=at.x<=${pier.head}.?exp2(-.082*dot(lamp,lamp)):0.;
    return vec3(1.,.74,.44)*(1.24*spill*(1.-.72*smoothstep(7.6,9.,at.z))+.84*pool);
  }
  if(at.x>645.&&at.x<674.&&at.y>170.&&at.y<254.&&at.z>2.){
    vec3 front=at.y<199.?vec3(${shopLamps(shops[0])}):at.y<232.?vec3(${shopLamps(shops[1])}):vec3(${shopLamps(shops[2])});
    vec3 d=vec3(at.x-front.x,abs(at.y-front.y)-front.z,at.z-6.1);
    return vec3(.96,.69,.4)*exp2(-.18*dot(d,d));
  }
  if(at.z>highestStreetlamp+.4||at.x<300.||at.x>534.||at.y< -114.||at.y>114.)return vec3(0);
  vec3 light=vec3(0);
  for(int side=0;side<2;side++){
    vec2 first=vec2(344.,-72.)+(side==0?vec2(${lampOffsets[0]}):vec2(${lampOffsets[1]}));
    ivec2 ij=ivec2(clamp(floor((at.xy-first)/48.+.5),0.,3.));
    vec4 lamp=streetlights[side*16+ij.y*4+ij.x];
    vec3 r=at-lamp.xyz;
    vec2 across=side==0?r.xy:r.yx;
    float down=-r.z;
    vec2 footprint=(across-vec2(down*.55,0.))/vec2(1.05,1.42);
    float d2=dot(footprint,footprint);
    if(down<-.4||d2>900.)continue;
    float lightLevel=exp2(-.005049*d2)*smoothstep(-.4,1.8,down)/(1.+d2*.029);
    light+=vec3(1.,.79,.52)*lamp.w*lightLevel;
  }
  return light;
}
`;
