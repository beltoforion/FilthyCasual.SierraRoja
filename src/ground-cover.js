import {paseoPaving} from './promenade-plan.js';
import {duneField,duneCover} from './dunes.js';
import {mesaCover} from './mesa-habitat.js';
import {townGravel,shoreline} from './regions.js';
import {slopes,woods} from './world.js';
import {pinarCover} from './pinar-slope.js';
import {autumnCover} from './indian-summer.js';
import {birchFloor} from './birch-swamp.js';
import {townscapePaving,sweptPaving} from './townscape.js';
import {cliffShore,cliffBare} from './cliffs.js';
import {volcanoBare} from './volcano.js';

export const coverLevels=[
  {step:2.5,side:15,samples:60,fade:[0,0,85,130]},
  {step:7.5,side:11,samples:8,fade:[30,84,180,270]},
  {step:15,side:9,samples:8,fade:[88,165,325,445]}
];

// One terrain sample (four texels) per cell. The vertex shader grows all its
// blades from absolute cell coordinates, so revisiting a tile gives the same tufts.
export function makeCoverTile(tx,ty,level,route){
  // The land and the sea floor themselves: route.surface also holds the harbour's stone decks.
  const step=coverLevels[level].step,data=new Float32Array(64*16),ground=route.ground??route.surface;
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){
    const x=(tx*8+i+.5)*step,y=(ty*8+j+.5)*step,near=route.nearest(x,y),pad=near.pad||0;
    const seg=near.segment,nx=seg?seg.dy/seg.len:0,ny=seg?-seg.dx/seg.len:0;
    // At a junction the grade also changes along and across both approaches.
    const banked=seg&&near.d<12&&(seg.bank||seg.dBank);
    const [gx,gy]=banked||route.talus.rise(x,y)>.01
      ?[ground(x+.5,y)-ground(x-.5,y),ground(x,y+.5)-ground(x,y-.5)]
      :slopes(x,y);
    // Paved yards and plazas of the town carry neither dune grass nor tufts.
    // A cell reaching into the castle moat or standing in a river or lake (riverscape.js) grows nothing, as open water in the bog (4);
    // nor does the swept paving of the industrial quarter, which carries no gravel either.
    // The bare scoria of the volcano's upper cone (volcano.js) grows no grass.
    const paved=townscapePaving(x,y),basin=mesaCover(x,y),aeolian=duneField(x,y)*(1-paved),autumn=autumnCover(x,y);
    // Keep fine sediment on gently sloping beds. As water retreats these
    // grains give the new root positions a visible contact surface.
    const sealed=route.castle?.moatCell(x,y,step)||sweptPaving(x,y)||paseoPaving(x,y);
    const birch=sealed?4:route.waterCell?.(x,y,step)?(gx*gx+gy*gy<.25&&near.d>6?5:4):birchFloor(x,y);
    data.set([x,y,ground(x,y,near),step,
      gx,gy,cliffShore(x,y,shoreline(y)-x),birch??(autumn>.02?2+Math.min(autumn,.999):Math.max(woods(x,y),pinarCover(x,y))),
      near.pastEnd?-ny:nx,near.pastEnd?nx:ny,Math.min(999,near.d+pad),near.pastEnd?4.42+near.pastEnd:near.offset+Math.sign(near.offset)*pad,
      Math.max(townGravel(x,y),paved,route.yosemitePaved?.(x,y)??0,route.shrine?.gravel(x,y)??0,cliffBare(x,y),route.castle?.paving(x,y)??0,route.harbour?.paving(x,y)??0,route.rockBare?.(x,y)??0,volcanoBare(x,y)),aeolian>.02?4+(1-aeolian)*.79+aeolian*duneCover(x,y):basin>=0?2+basin:Number(y< -405&&x>55&&x<585),level,Math.max(route.forestFloor?.(x,y)??0,route.wilds?.bare(x,y)??0)],16*(j*8+i));
  }
  return data;
}
