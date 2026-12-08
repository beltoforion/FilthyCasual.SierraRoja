import {Cloud,rgb} from './cloud.js';
import {M} from './materials.js';
import {SURFACE} from './buildings/house-shader.js';
import {facadeData} from './assets/facade-splats.js';
import {boxDemoOn} from './box-demo.js';

export const stucco=['cc8765','e4c59c','b9c9b8','d3a462','d2b79e','76a9a4'].map(rgb);

// The two bays of the town houses, built from boxes after the fitted bays they replace
// (assets/facade-splats.js: a window with shutters, stone surround and sill, and a double
// door with its frame over a stone plinth). Sizes, depths and colours are measured from the
// fit; the wall takes the paint as the fit did (its mean light), and its weathering is the
// plaster surface (house-shader.js). Wall coordinates as in the fit: x across (-1.65..1.65),
// `out` towards the street (0 is the wall's face), z up. The far level comes first.
const C=hex=>hex.map(v=>v/255);
const plaster={material:SURFACE.plaster},glass={material:M.windowGlass},plain={};
function boxBay(type,paint,demo){
  const cloud=new Cloud(64);
  const box=(x0,x1,o0,o1,z0,z1,colour,options=plain)=>cloud.box([(x0+x1)/2,-(o0+o1)/2,(z0+z1)/2],[(x1-x0)/2,(o1-o0)/2,(z1-z0)/2],0,colour,options);
  if(demo){
    cloud.box([0,-.2,3.22],[1.65,.2,.06],0,[.62,.6,.56]);
    for(const x of [-1.1,1.1])cloud.box([x,-.14,3.06],[.07,.14,.1],0,[.5,.48,.45]);
  }
  let detail;
  if(type===0){
    const wall=paint.map(v=>Math.min(.98,v*.921));
    // Wall round the opening, the stone surround, sill and lintel, the glazing, the shutters.
    box(-1.65,-.8,-.2,0,0,3.3,wall,plaster);box(.8,1.65,-.2,0,0,3.3,wall,plaster);
    box(-.8,.8,-.2,0,0,.64,wall,plaster);box(-.8,.8,-.2,0,3,3.3,wall,plaster);
    const stone=C([174,141,108]);
    for(const s of [-1,1])box(s>0?.54:-.8,s>0?.8:-.54,-.2,0,.84,2.8,stone);
    box(-.54,.54,-.2,0,2.66,2.8,stone);box(-.54,.54,-.2,0,.84,.9,stone);
    box(-.8,.8,-.2,.16,.64,.84,C([153,120,89]));
    box(-.8,.8,-.2,.16,2.8,3,C([188,154,119]));
    box(-.54,.54,-.23,-.19,.9,2.66,C([54,60,64]),glass);
    for(const s of [-1,1])box(s>0?.66:-1.21,s>0?1.21:-.66,.07,.1,.85,2.81,C([93,91,86]));
    detail=cloud.count;
    // Sashes: stiles, rails, the middle bar and two glazing bars.
    const sash=C([111,91,75]);
    for(const s of [-1,1])box(s>0?.46:-.54,s>0?.54:-.46,-.19,-.17,.9,2.66,sash);
    box(-.46,.46,-.19,-.17,2.58,2.66,sash);box(-.46,.46,-.19,-.17,.9,.98,sash);
    box(-.03,.03,-.19,-.16,.98,2.58,C([135,109,91]));
    for(const z of [1.6,2.13])box(-.46,.46,-.19,-.175,z-.025,z+.025,C([110,99,90]));
    // Shutter frames: outer and inner stiles, top, middle and bottom rails.
    for(const s of [-1,1]){
      const a=s>0?.66:-1.21,b=s>0?1.21:-.66,outer=s>0?[b-.09,b]:[a,a+.09],inner=s>0?[a,a+.09]:[b-.09,b];
      box(...outer,.1,.11,.85,2.81,C([102,105,106]));
      box(...inner,.1,.11,.85,2.81,C([125,126,125]));
      for(const [z0,z1] of [[2.72,2.81],[1.85,1.95],[.85,.94]])box(a+.09,b-.09,.1,.11,z0,z1,C([117,122,123]));
    }
  }else{
    const wall=paint.map(v=>Math.min(.98,v*1.057)),plinth=C([181,149,122]),wood=C([180,122,80]),leaf=C([111,116,103]);
    // Wall above the plinth, the plinth, the frame and its head beam, the step, the leaves and their glass.
    box(-1.65,-1.01,-.2,0,1.03,3.3,wall,plaster);box(1.01,1.65,-.2,0,1.03,3.3,wall,plaster);box(-1.12,1.12,-.2,0,3.25,3.3,wall,plaster);
    box(-1.65,-1.01,-.2,0,0,1.03,plinth,plaster);box(1.01,1.65,-.2,0,0,1.03,plinth,plaster);
    for(const s of [-1,1])box(s>0?.77:-1.01,s>0?1.01:-.77,-.2,.07,.31,3.1,wood);
    box(-.77,.77,-.2,.07,2.86,3.1,wood);
    box(-1.12,1.12,-.2,.09,3.1,3.25,C([124,75,43]));
    box(-1.08,1.08,-.2,.1,0,.31,C([177,151,128]));
    box(-.77,.77,-.23,-.19,.31,2.86,leaf);
    for(const s of [-1,1])box(s>0?.08:-.68,s>0?.68:-.08,-.19,-.185,1.5,2.75,C([60,46,36]),glass);
    detail=cloud.count;
    // Threshold, stiles, meeting stile, rails and the rails of the lower panels.
    box(-.77,.77,-.2,-.15,.31,.44,C([177,151,128]));
    const rail=C([105,110,98]);
    for(const s of [-1,1])box(s>0?.68:-.76,s>0?.76:-.68,-.19,-.17,.44,2.86,C([99,97,82]));
    box(-.08,.08,-.19,-.17,.44,2.86,rail);
    for(const [z0,z1] of [[2.75,2.86],[1.43,1.5],[.98,1.04],[.44,.52]])box(-.68,.68,-.19,-.17,z0,z1,rail);
  }
  return {cloud,coarse:detail};
}

export function makeFacades(){
  // With ?boxdemo every storey gets a ledge and two brackets of boxes (box-demo.js): boxes in
  // an instanced model, in its far level too (they come first, with the far level).
  const models=[],demo=boxDemoOn();
  for(const type of facadeData.keys())for(const paint of stucco)models.push(boxBay(type,paint,demo));
  return {models,instances:[]};
}
