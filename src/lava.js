// Hraun: an Icelandic lava field south of the desert road, modelled on Eldhraun
// (Laki, 1783). A sheet of black, broken basalt a few metres thick with a steep
// flow front, pressure ridges and tumuli, under a pale grey-green cushion of
// woolly fringe-moss that rounds the sharp blocks; dark clefts stay bare.
//
// Everything here is a function of the place. The ground lattice takes its
// colour, the terrain its relief, and the ground cover cells grow the blocks
// and moss cushions on the GPU (growCover, cover code 6..7).
import {clamp} from './cloud.js';
import {smooth} from './regions.js';

const centre=[130,-805],radius=[232,152];

// How much of the place is lava: 1 inside, 0 outside, over a lobed edge.
export function lavaField(x,y){
  const u=(x-centre[0])/radius[0],v=(y-centre[1])/radius[1];
  if(u*u+v*v>2.2)return 0;
  const a=Math.atan2(v,u);
  // Lobes where tongues of lava ran further, and a ragged margin between them.
  const lobes=.15*Math.sin(5*a+.7)+.09*Math.sin(9*a-1.9)+.05*Math.sin(x*.043+y*.031)+.03*Math.sin(x*.11-y*.09);
  return smooth((1+lobes-Math.sqrt(u*u+v*v))/.06);
}

// Height of the lava above the ground it covered: a sheet about 2 m thick that
// ends at a steep front, with tumuli, pressure ridges and collapsed hollows.
export function lavaRelief(x,y){
  const f=lavaField(x,y);
  if(!f)return 0;
  const tumuli=Math.sin(x*.071+1.3*Math.sin(y*.053))*Math.sin(y*.067+1.1*Math.sin(x*.049));
  const knobs=Math.sin(x*.19-y*.13+.8*Math.sin(y*.05))*Math.sin(y*.17+x*.07);
  const ridge=Math.abs(Math.sin((x*.6+y*.8)*.043+2.1*Math.sin(x*.013)+1.4*Math.sin(y*.017)))**7;
  const hollow=Math.max(0,Math.sin(x*.029+2.3)*Math.sin(y*.033-1.1)-.72)*7;
  return f*(2.1+.85*tumuli+.35*knobs+1.1*ridge-hollow);
}

// How much of the lava the moss has covered (old flows nearly all, the clefts
// and the youngest tongue in the east less).
export function lavaMoss(x,y){
  const patch=.5+.5*Math.sin(x*.023+1.7*Math.sin(y*.019))*Math.cos(y*.027-.6*Math.sin(x*.015));
  return clamp(.42+.36*patch-.25*smooth((x-250)/90),.15,.85);
}

// The colour the ground takes under the lava, from black basalt to moss.
const basalt=[.10,.095,.09],moss=[.44,.47,.36];
export function lavaTint(x,y,c){
  const f=lavaField(x,y);
  if(!f)return c;
  const m=lavaMoss(x,y),light=.92+.08*Math.sin(x*.21+y*.17);
  return c.map((v,k)=>v+((basalt[k]+(moss[k]-basalt[k])*m)*light-v)*f);
}
