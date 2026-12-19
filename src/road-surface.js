import {clamp} from './cloud.js';

// Distances in metres, not sampled pixels. Even a narrow stripe can cross
// a coarse triangle without hitting any of its vertices. Keep the samples
// in the existing two 24-bit integers of the terrain clipmap.
export function sampleRoad(route,near,x,y,out,k,granite){
  const {road,segment,half,offset=0}=near;
  const edge=near.d<10?Math.min(32,route.pavementDistance(x,y)):Math.min(32,near.d-half);
  const dirt=road?.lane?.dirt??0;
  let dash=-3,paint=0,other=5;
  if(segment&&near.d<half+4&&!dirt&&!road.halfWidth){
    const along=((x-segment.x)*segment.dx+(y-segment.y)*segment.dy)/segment.len;
    const station=segment.start+along;
    const crossingRoad={segment,offset:other};
    const gap=route.clearance(road,x,y,false,crossingRoad);
    other=crossingRoad.offset;
    // Keep paint out of the junction. Stop the centre line before a crossing.
    const end=road.closed?Infinity:Math.min(station,road.length-station);
    paint=clamp(Math.min(gap-.45,end),0,1);
    let crossing=Infinity;
    for(const s of road.crossings??[])crossing=Math.min(crossing,Math.abs(station-s)-1.32);
    if(crossing<1)paint=clamp(2-crossing,1,3);
    if(road.lane?.kind!=='paved')
      dash=Math.min(2.05-Math.abs((station+2.45)%9-4.5),gap-.9,end,crossing-.58);
  }
  // 14 bits signed distance to the pavement edge, 10 bits lateral position.
  out[k+1]=Math.round(256*(edge+8))+16384*clamp(Math.round(offset*96)+512,0,1023);
  // Dirt (1), granite (8), distance to dash end (6), paint (4), cross traffic (5).
  out[k+3]=(dirt?1:0)+2*Math.round(255*granite)+512*clamp(Math.round(dash*10)+32,0,63)
    +32768*Math.round(5*paint)+524288*Math.round(6*other);
}

export const roadVertex=`
vec4 roadDistances(vec4 cell){
  return vec4(mod(cell.y,16384.)/256.-8.,(floor(cell.y/16384.)-512.)/96.,
    (mod(floor(cell.w/512.),64.)-32.)*.1,mod(floor(cell.w/32768.),16.)*.2);
}`;

export const roadFragment=`
// Pixel coverage of an interval, including subpixel paint viewed edge-on.
float stripe(float d,float halfWidth,float pixelWidth){
  float w=max(.006,pixelWidth);
  return clamp((halfWidth-abs(d))/w+.5,0.,min(1.,2.*halfWidth/w));
}
vec3 roadSurface(vec2 xy,vec4 marks,float grain,float fine,float grit,float patches,vec4 span){
  float lateral=abs(marks.y);
  vec2 wear=1.-smoothstep(.03,.37,abs(abs(wheelOffsets-2.05)-.81));
  float tire=(wear.x+wear.y-.47*wear.x*wear.y)*(1.-smoothstep(.18,.62,grain));
  vec3 tar=vec3(.335,.325,.322);
  float paint=0.;
  float centre=0.;
  if(grain<.8){
    vec4 chip=mineral(vec3(xy,0.),92.,grain);
    vec4 aggregate=mineral(vec3(xy,1.),27.,grain);
    float fissure=fracture(vec3(xy+aggregate.xy*.025,0.),6.,grain).w;
    float seam=max(0.,-fissure-.15)*smoothstep(.01,.34,patches);
    float chips=.79*chip.x+.35*aggregate.y+.16*fine+.16*grit;
    tar*=1.+chips-.84*seam;
    float edge=stripe(marks.x+.245,.075,span.x)*min(1.,marks.w);
    centre=stripe(marks.y,.083,span.y)*smoothstep(-.5*span.z,.5*span.z,marks.z);
    float zebra=stripe(fract(marks.y/1.04+.5)-.5,.242,span.y/1.04)
      *smoothstep(2.-.5*span.w,2.+.5*span.w,marks.w)*(1.-smoothstep(3.43,3.54,lateral));
    paint=max(edge,max(centre,zebra))*(1.-smoothstep(.34,.8,grain));
    paint*=clamp(.93+.37*chips+.14*patches-.46*seam-.11*tire,0.,1.);
  }
  tar*=1.+.12*patches-.115*tire+.15*smoothstep(-.62,-.06,marks.x);
  return mix(tar,mix(vec3(.91,.884,.795),vec3(.96,.694,.28),min(1.,centre*2.)),paint);
}`;
