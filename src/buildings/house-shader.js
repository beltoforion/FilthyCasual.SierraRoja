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
// There is no glass: a box cannot be translucent, and a soft pane shows as a blur in the
// frame. The dim room behind the glazing bars reads as glass; a window with no room behind
// it has an opaque dark pane (bit 16), which is lit or dark at night like a room.
import {M} from '../materials.js';

export const roomCode=({tone=0,lit=false,lamp=false,glow=false,open=false}={})=>M.houseRoom+((tone&3)+(lit?4:0)+(lamp?8:0)+(glow?16:0)+(open?32:0)+.5)/64;
export const roomBits=material=>Math.floor((material-Math.floor(material))*64);

export const houseShader=`
int houseBits(float a){return int(fract(a)*64.);}
// 0 by day, 1 when the lamps are on: at night, in a thunderstorm, and from a low sun on.
float houseDusk(){return max(float(night),max(.9*storm.x,1.-smoothstep(.015,.19,normalize(sunDirection).z)));}
vec3 houseTone(int tone){return tone==0?vec3(1.,.70,.38):tone==1?vec3(1.,.85,.60):tone==2?vec3(.84,.92,.90):vec3(.50,.68,1.);}
// The lit rooms take on their lamp colour from dusk.
void houseGlow(vec4 surface,inout vec3 pigment,float wreck){
  int bits=houseBits(surface.a);
  float on=houseDusk()*(1.-wreck);
  if((bits&4)==0||on<=0.)return;
  vec3 tone=houseTone(bits&3);
  vec3 lit=(bits&8)!=0?tone*2.4:(bits&16)!=0?tone*(.44+.42*dot(surface.rgb,vec3(.3,.5,.2)))*1.25:surface.rgb*tone*1.12;
  pigment=mix(pigment,lit,on);
}
`;
// Material codes on the faces of building boxes.
export const SURFACE={plaster:1/16,tiles:2/16,stone:3/16,planks:4/16,flags:5/16,louvre:6/16,cloth:7/16};
