// The rooms of the houses (buildings/kit.js): what stands behind a window is real, and
// the shader only says how light it is in there.
//
// Everything inside a house carries the material houseRoom. Its fraction is a code of six
// bits (roomCode below):
//   1+2  the colour of the room's lamp: 0 amber, 1 warm white, 2 cool white, 3 television blue
//   4    the room is lit when it gets dark
//   8    the lamp itself: it shines brighter than white
//   16   a sheet in the window (pane, blind, curtain): it stands in the daylight, and lit
//        it shines in the lamp's colour, whatever its own
//   32   open to the day: a shop behind its large panes, an arcade, a passage, a loggia
// By day a room is dim: the sky does not reach into it. The sun does, through the windows:
// the light maps shade a room per pixel like everything else. From dusk, in a thunderstorm
// and at night the lit rooms show their own colours in the light of their lamp; the others
// stay dark. Every large face inside a house fades towards its edges (primitive.js,
// roomVignette), as the light of one lamp does on a wall.
//
// There is no glass: a box cannot be translucent, and a soft pane shows as a blur in the
// frame. The dim room behind the glazing bars reads as glass; a window with no room behind
// it has an opaque dark pane (bit 16), which is lit or dark at night like a room.
import {M} from '../materials.js';

export const roomCode=({tone=0,lit=false,lamp=false,glow=false,open=false}={})=>M.houseRoom+((tone&3)+(lit?4:0)+(lamp?8:0)+(glow?16:0)+(open?32:0)+.5)/64;
export const roomBits=material=>Math.floor((material-Math.floor(material))*64);
// How much of the day's light a room keeps (on the colours as they are shown).
export const roomDim=.5;

export const houseShader=`
int houseBits(float a){return int(fract(a)*64.);}
// 0 by day, 1 when the lamps are on: at night, in a thunderstorm, and from a low sun on.
float houseDusk(){return max(float(night),max(.9*storm.x,smoothstep(.27,.14,normalize(sunDirection).z)));}
vec3 houseTone(int tone){return tone==0?vec3(1.,.70,.38):tone==1?vec3(1.,.85,.60):tone==2?vec3(.84,.92,.90):vec3(.50,.68,1.);}
// Before the light: a room is dim.
void houseShade(int m,float a,inout vec3 color){
  if(m!=M_houseRoom)return;
  int bits=houseBits(a);
  color*=(bits&16)!=0?.86:(bits&32)!=0?.78:${roomDim.toFixed(2)};
}
// After the light of the hour: the lit rooms.
void houseGlow(int m,vec4 surface,inout vec3 pigment,float haze,float wreck,bool bright){
  if(m!=M_houseRoom)return;
  int bits=houseBits(surface.a);
  float on=houseDusk()*(1.-wreck);
  if((bits&4)==0||on<=0.)return;
  vec3 tone=houseTone(bits&3);
  vec3 lit=(bits&8)!=0?tone*(bright?2.4:1.):(bits&16)!=0?tone*(.44+.42*dot(surface.rgb,vec3(.3,.5,.2)))*(bright?1.25:1.):surface.rgb*tone*(bright?1.12:1.);
  pigment=mix(pigment,lit,on*(1.-.8*haze));
}
`;
// Statements for the light hook of render.js.
export const houseLightHook={
  shade:'  houseShade(surfaceType,surface.a,color);\n',
  glow:'  if(!sky)houseGlow(surfaceType,surface,pigment.rgb,mist,impactRuin,litSwitch.w>.5);\n',
};
// What a box of a house is made of: the fraction of the plain material (material 0) picks
// a surface that the fragment shader draws on the box's faces, as it draws the grain of
// every box (primitive.js): no picture, a few lines of arithmetic per pixel, and each
// fades out before its marks get smaller than a few pixels.
//   plaster  weathered: blotches and streaks down the wall, continuous from box to box
//   tiles    a roof plane (x along the eaves, y up the slope): rows of pantiles
//   stone    ashlar in level courses with joints, continuous from box to box
//   planks   upright boards with grooves between them
//   flags    paving slabs on the upper face
//   louvre   a shutter leaf: frame, middle rail and slats
//   cloth    hanging cloth: soft folds down its length
export const SURFACE={plaster:1/16,tiles:2/16,stone:3/16,planks:4/16,flags:5/16,louvre:6/16,cloth:7/16};

// Fragment shader (primitive.js shapeTint): a face inside a house fades towards its edges;
// the surfaces of the outside. hit: the place on the box in metres from its centre;
// extent: its half sizes; world: the place in the world; pixel: metres per pixel there.
export const houseFragment=`
float roomVignette(vec3 hit,vec3 extent){
  vec3 d=abs(hit)/max(extent,vec3(.0001));
  // The face that was hit lies across the axis on which d is 1; the other two span it.
  float most=max(d.x,max(d.y,d.z));
  vec3 across=step(most-.0005,d),size=smoothstep(.45,1.6,extent);
  vec3 fall=1.-.5*size*d*d*(1.-across);
  return fall.x*fall.y*fall.z;
}
// 1 while a mark of this size (metres) is some pixels wide, 0 before it is a pixel.
float houseSeen(float size,float pixel){return smoothstep(1.5,3.6,size/pixel);}
// How dark a joint of this half width is at the distance "gap" from its middle line.
float houseJoint(float gap,float width,float pixel){
  return (1.-smoothstep(width,width+1.2*pixel,gap))*clamp(3.*width/pixel,0.,1.);
}
vec3 houseSurface(int kind,vec3 hit,vec3 extent,vec3 world,float pixel){
  vec3 d=abs(hit)/max(extent,vec3(.0001));
  int face=d.x>=d.y&&d.x>=d.z?0:d.y>=d.z?1:2;
  if(kind==1){
    float blotch=boxNoise(world*.55+3.1)-.5,streak=boxNoise(vec3(world.xy*2.7,world.z*.3)+9.7)-.5;
    float mend=boxNoise(world*1.7+21.)-.5;
    float t=1.+.20*blotch+(.15*streak+.08*mend)*houseSeen(.35,pixel);
    // Where the plaster is darker it is also greyer: damp and dust.
    return t*mix(vec3(1),vec3(.97,.99,1.03),clamp(-3.*(t-1.),0.,1.));
  }
  if(kind==2){
    if(face!=2)return vec3(1);
    float x=hit.x/.26,y=(hit.y+extent.y)/.40;
    float tile=boxHash(vec3(floor(x),floor(y),3.)),old=boxNoise(vec3(hit.xy*.5,2.)+extent)-.5;
    float rib=.78+.40*sin(3.14159*fract(x));
    float lap=1.-.42*houseJoint(fract(y)*.40,.022,pixel);
    return vec3(mix(1.,rib*lap*(.86+.28*tile)/1.03,houseSeen(.26,pixel))*(1.+.22*old));
  }
  if(kind==3){
    float v=world.z/.36,row=floor(v),h=(world.x+world.y)/.94+.5*mod(row,2.)+.31*boxHash(vec3(row,5.,1.));
    float block=boxHash(vec3(floor(h),row,7.));
    float joint=max(houseJoint(min(fract(h),1.-fract(h))*.94,.006,pixel),houseJoint(min(fract(v),1.-fract(v))*.36,.006,pixel));
    return vec3((1.-.45*joint)*mix(1.,.87+.26*block,houseSeen(.36,pixel)));
  }
  if(kind==4){
    float h=(face==0?hit.y:hit.x)/.135+17.;
    float joint=houseJoint(min(fract(h),1.-fract(h))*.135,.004,pixel);
    return vec3((1.-.55*joint)*mix(1.,.9+.2*boxHash(vec3(floor(h),2.,9.)),houseSeen(.135,pixel)));
  }
  if(kind==5){
    if(face!=2)return vec3(1);
    vec2 q=world.xy/.62;float row=floor(q.y);q.x+=.5*mod(row,2.);
    float joint=max(houseJoint(min(fract(q.x),1.-fract(q.x))*.62,.005,pixel),houseJoint(min(fract(q.y),1.-fract(q.y))*.62,.005,pixel));
    return vec3((1.-.4*joint)*mix(1.,.9+.2*boxHash(vec3(floor(q.x),row,4.)),houseSeen(.62,pixel)));
  }
  if(kind==6){
    // The thin axis looks out of the leaf; z is up. Stiles, rails and a middle rail frame the slats.
    int thin=extent.x<=extent.y&&extent.x<=extent.z?0:extent.y<=extent.z?1:2;
    if(face!=thin)return vec3(1.04);
    float across=thin==0?hit.y:hit.x,reach=thin==0?extent.y:extent.x;
    if(reach-abs(across)<.05||extent.z-abs(hit.z)<.06||abs(hit.z)<.04)return vec3(1.06);
    float f=fract((hit.z+extent.z)/.072);
    float slat=mix(.60,1.12,smoothstep(.0,.85,f))*(1.-.5*smoothstep(.86,1.,f));
    return vec3(mix(.88,slat,houseSeen(.072,pixel)));
  }
  if(kind==7){
    float across=extent.x>=extent.y?hit.x:hit.y;
    float fold=sin(across*34.+2.4*sin(hit.z*3.1+across*5.));
    return vec3(1.+.10*fold*houseSeen(.18,pixel));
  }
  return vec3(1);
}`;
