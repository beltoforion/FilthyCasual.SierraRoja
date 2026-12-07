// Repeated modules of the business district and the industrial quarter:
// one office storey, one bay of a hall wall, a roller door, a container, a
// silo. Each is a splat template (facade kind) placed many times, so a
// twenty-storey tower costs a few hundred placements, not a unique cloud.
//
// A wall template spans x -1.65..1.65 (stretched per bay) and z 0..height;
// negative y points out of the wall. Every template lists its coarse level
// first: a few broad splats that replace the detail beyond about 60 m.
import {Cloud,random,rgb,shade,TAU} from './cloud.js';
import {M} from './materials.js';

export const officeStorey=3.4,hallStorey=3.3;
// Light on a wall that faces (nx,ny), as the town's facades receive it.
export const exposure=(nx,ny)=>.89-.105*nx+.135*ny;

function template(seed,build){
  const cloud=new Cloud(160),rand=random(seed);
  let coarse=-1;
  // Wall coordinates: across, out of the wall, up.
  const put=(x,out,z,sx,sy,sz,c,material=0,opacity=.98)=>cloud.add(x,-out,z,sx,sy,sz,c,0,opacity,8,0,0,material);
  build({put,rand,cloud,fine(){coarse=cloud.count}});
  return {cloud,coarse:coarse<0?cloud.count:coarse};
}

// Glass carries its tint in the fraction of its material number; spandrel
// panels add .5 and stay dark at night (see render.js).
// A dark interior behind the glazing, drawn at every distance: while one
// detail level fades into the other, the far walls must not show through.
const interior=rgb('1b1f22');
function backing(put){
  for(const x of [-.825,.825])put(x,-.45,1.7,.78,.05,.95,interior);
}
const glassBody=['2b4650','493a2d','5a636b','2e4842','293f5c'].map(rgb);
const mullionTone=['b4b9ba','3d352d','9a9fa3','8d9693','4a5258'].map(rgb);

// A curtain wall storey: two vision panes, a spandrel band and capped mullions.
function curtainStorey(k){
  const glass=glassBody[k],metal=mullionTone[k],fr=k/16,far=M.officeGlassFar+fr,near=M.officeGlass+fr;
  return template(4100+k,({put,fine})=>{
    backing(put);
    for(let i=0;i<4;i++)put(-1.24+i*.825,0,2.15,.50,.03,.74,glass,far);
    for(let i=0;i<2;i++)put(-.825+i*1.65,0,.47,.95,.03,.32,shade(glass,.82),far+.5);
    for(const x of [-1.65,0])for(const z of [.85,2.55])put(x,.07,z,.075,.05,.80,metal,M.farStandIn);
    for(let i=0;i<2;i++)put(-.825+i*1.65,.07,.98,.95,.05,.07,metal,M.farStandIn);
    fine();
    for(const half of [-.825,.825])for(let i=0;i<3;i++){
      const x=half+(i-1)*.5;
      for(let j=0;j<4;j++)put(x,0,1.27+j*.6,.33,.02,.40,glass,near);
      put(x,0,.48,.33,.02,.32,shade(glass,.80),near+.5);
    }
    // Pressure caps stand proud of the glass; the transom marks each floor.
    for(const x of [-1.65,0])for(let j=0;j<5;j++)put(x,.09,.34+j*.68,.045,.055,.46,metal);
    for(let i=0;i<4;i++){
      put(-1.24+i*.825,.08,.97,.52,.05,.035,metal);
      put(-1.24+i*.825,.05,.05,.52,.05,.05,shade(metal,.62));
    }
  });
}

// A storey of continuous window bands between stone spandrels.
function ribbonStorey(stone,k){
  const fr=k/16,glass=glassBody[k];
  return template(4200+k,({put,rand,fine})=>{
    backing(put);
    for(let i=0;i<3;i++)put(-1.1+i*1.1,0,.58,.62,.04,.42,stone,M.farStandIn);
    for(let i=0;i<3;i++)put(-1.1+i*1.1,-.06,2.25,.62,.03,.66,glass,M.officeGlassFar+fr);
    for(let i=0;i<2;i++)put(-.825+i*1.65,.10,1.17,.95,.06,.06,shade(stone,1.1),M.farStandIn);
    fine();
    for(let i=0;i<6;i++)for(let j=0;j<2;j++)put(-1.375+i*.55,0,.29+j*.56,.34,.05,.30,shade(stone,rand(.94,1.05)));
    for(let i=0;i<4;i++)put(-1.24+i*.825,.13,1.16,.48,.10,.05,shade(stone,1.12));
    for(let i=0;i<6;i++)for(let j=0;j<4;j++)put(-1.375+i*.55,-.10,1.42+j*.55,.34,.02,.36,glass,M.officeGlass+fr);
    for(const x of [-1.65,-.55,.55])for(let j=0;j<4;j++)put(x,-.04,1.42+j*.55,.04,.05,.32,rgb('3c4043'));
    for(let i=0;i<4;i++)put(-1.24+i*.825,-.02,3.33,.48,.04,.05,shade(stone,.55));
  });
}

// A storey of punched windows between stone piers.
function gridStorey(stone,k){
  const fr=k/16,glass=glassBody[k];
  return template(4300+k,({put,rand,fine})=>{
    backing(put);
    // Far: glass behind a frame of piers, spandrel and lintel that crops it square.
    for(const x of [-.55,.55])for(const z of [1.4,2.4])put(x,-.1,z,.5,.03,.5,glass,M.officeGlassFar+fr);
    for(const x of [-1.45,1.45])for(const z of [.55,1.7,2.85])put(x,.05,z,.2,.04,.55,stone,M.farStandIn);
    for(const x of [-.6,.6]){
      put(x,.03,.4,.55,.04,.25,stone,M.farStandIn);
      put(x,.03,3.2,.55,.04,.16,stone,M.farStandIn);
    }
    fine();
    for(const side of [-1,1])for(const x of [1.27,1.52])for(let j=0;j<6;j++)
      put(side*x,.10,.29+j*.57,.15,.06,.37,shade(stone,rand(.93,1.05)));
    for(let i=0;i<4;i++){
      const x=-.86+i*.573;
      put(x,0,.26,.36,.05,.20,shade(stone,rand(.95,1.04)));
      put(x,0,.64,.36,.05,.17,shade(stone,.97));
      put(x,0,3.18,.36,.05,.16,shade(stone,1.02));
      for(let j=0;j<4;j++)put(x,-.16,1.12+j*.52,.34,.02,.34,glass,M.officeGlass+fr);
    }
    for(let i=0;i<3;i++)put(-.75+i*.75,.18,.86,.48,.11,.045,shade(stone,1.12));
    for(const side of [-1,1])for(let j=0;j<3;j++)put(side*1.12,.02,1.25+j*.62,.035,.06,.36,shade(stone,.48));
    for(let j=0;j<3;j++)put(0,-.11,1.25+j*.62,.03,.04,.36,rgb('34383a'));
    for(let i=0;i<3;i++)put(-.75+i*.75,-.11,2.28,.42,.04,.03,rgb('34383a'));
  });
}

// Profiled steel sheeting: a sheet with vertical ribs.
function corrugatedBay(col,seed){
  return template(seed,({put,fine})=>{
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)put(-1.1+i*1.1,0,.55+j*1.1,.66,.04,.66,col,M.farStandIn);
    fine();
    for(let i=0;i<4;i++)for(let j=0;j<4;j++)put(-1.24+i*.825,0,.41+j*.825,.50,.03,.50,shade(col,.86));
    for(let i=0;i<12;i++)for(let j=0;j<4;j++)put(-1.51+i*.275,.04,.41+j*.825,.05,.03,.50,shade(col,1.08));
  });
}

const brick=rgb('9c4e37'),mortar=rgb('b98a72'),concrete=rgb('a7a198'),steel=rgb('3b3d3b');
// Brickwork with a pilaster on the bay line and a concrete plinth.
function brickBay(seed){
  return template(seed,({put,rand,fine})=>{
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)put(-1.1+i*1.1,0,.55+j*1.1,.66,.04,.66,brick,M.farStandIn);
    fine();
    for(let i=0;i<6;i++)for(let j=0;j<6;j++){
      const c=rand(0,1)<.12?mortar:brick;
      put(-1.375+i*.55,0,.3+j*.55,.33,.04,.30,shade(c,rand(.86,1.10)));
    }
    for(let j=0;j<6;j++)put(-1.65,.13,.3+j*.55,.20,.08,.33,shade(brick,.84));
    for(let i=0;i<3;i++)put(-1.1+i*1.1,.05,.13,.62,.04,.12,concrete);
  });
}
// Brickwork around a steel factory window of many small panes.
function brickWindowBay(seed){
  return template(seed,({put,rand,fine})=>{
    for(const x of [-1.4,1.4])for(const z of [.8,2.5])put(x,0,z,.24,.04,.62,brick,M.farStandIn);
    for(const x of [-.55,.55]){
      put(x,0,.25,.55,.04,.22,brick,M.farStandIn);
      put(x,0,3.05,.55,.04,.20,brick,M.farStandIn);
      put(x,-.03,1.65,.52,.03,.78,rgb('49554f'),M.windowGlassFar);
    }
    fine();
    for(const side of [-1,1])for(const x of [1.22,1.50])for(let j=0;j<6;j++)
      put(side*x,0,.3+j*.55,.17,.04,.30,shade(brick,rand(.86,1.10)));
    for(let i=0;i<4;i++){
      put(-.79+i*.527,0,.22,.33,.04,.18,shade(brick,rand(.88,1.06)));
      put(-.79+i*.527,.03,3.02+.08*Math.cos((i-1.5)*.9),.30,.05,.17,shade(mortar,rand(.95,1.05)));
    }
    for(let i=0;i<3;i++)put(-.7+i*.7,.12,.47,.40,.10,.05,concrete);
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      const pale=rand(0,1)<.15;
      put(-.79+i*.527,-.05,.79+j*.57,.22,.02,.24,pale?rgb('a4aea6'):shade(rgb('4c5a54'),rand(.85,1.15)),M.windowGlass);
    }
    for(let i=0;i<5;i++)for(let j=0;j<2;j++)put(-1.05+i*.525,-.01,1.08+j*1.15,.025,.03,.58,steel);
    for(let j=0;j<5;j++)for(let i=0;i<2;i++)put(-.525+i*1.05,-.01,.5+j*.575,.55,.03,.025,steel);
  });
}
// A roller door in its guides with the header box above, shut or open.
function rollerDoor(open,seed){
  const slat=rgb('b8bcbb'),dark=rgb('1f1e1b');
  return template(seed,({put,rand,fine})=>{
    for(let i=0;i<3;i++)for(let j=0;j<3;j++){
      const z=.5+j*1.0;
      put(-.9+i*.9,0,z,.55,.04,.55,open&&z<2.3?dark:slat,M.farStandIn);
    }
    put(0,.12,3.15,1.5,.08,.14,steel,M.farStandIn);
    fine();
    for(let j=0;j<14;j++){
      const z=.11+j*.21;
      for(let i=0;i<4;i++){
        const x=-1.03+i*.687;
        if(open&&z<2.35)put(x,-.4,z,.45,.05,.16,shade(dark,rand(.8,1.3)));
        else put(x,0,z,.42,.03,.12,shade(slat,j%2?.92:1.04));
      }
    }
    for(const side of [-1,1])for(let j=0;j<3;j++)put(side*1.5,.08,.5+j*1.0,.09,.08,.55,steel);
    for(let i=0;i<3;i++)put(-1.1+i*1.1,.14,3.13,.62,.10,.15,shade(steel,1.25));
    // Black dock bumpers below the opening and a yellow-black kerb on the guides.
    for(const side of [-1,1]){
      put(side*1.32,.18,.12,.14,.12,.11,rgb('1a1a19'));
      put(side*1.62,.10,.35,.06,.06,.30,rgb(open?'d1a127':'2a2a28'));
    }
    if(open)for(let k=0;k<3;k++)put(-.6+k*.55,-1.2,.35,.22,.25,.33,shade(rgb('a17d54'),.6+.1*k));
  });
}

// An ISO container, 6.06 by 2.44 by 2.59 m, centred on its footprint.
function container(col,seed){
  return template(seed,({rand,cloud,fine})=>{
    const add=(x,y,z,sx,sy,sz,c,material=0)=>cloud.add(x,y,z,sx,sy,sz,c,0,.98,8,0,0,material);
    for(const y of [-1.22,1.22])for(const x of [-2.1,0,2.1])for(const z of [.65,1.95])add(x,y,z,.78,.05,.5,col,M.farStandIn);
    for(const x of [-3.03,3.03])for(const z of [.65,1.95])add(x,0,z,.05,.78,.5,shade(col,.9),M.farStandIn);
    for(const x of [-2.1,0,2.1])add(x,0,2.59,.78,.75,.05,shade(col,1.08),M.farStandIn);
    fine();
    for(const y of [-1.22,1.22]){
      for(let i=0;i<6;i++)for(let j=0;j<3;j++)add(-2.5+i*1.0,y,.45+j*.85,.6,.04,.52,shade(col,.84));
      for(let i=0;i<20;i++)for(let j=0;j<2;j++)add(-2.85+i*.3,y*1.02,.75+j*1.1,.05,.03,.62,shade(col,1.07));
    }
    for(const x of [-3.03,3.03]){
      for(let i=0;i<3;i++)for(let j=0;j<3;j++)add(x,-.8+i*.8,.45+j*.85,.04,.5,.52,shade(col,.88));
      if(x>0)for(const y of [-.75,-.25,.25,.75])add(x*1.01,y,1.3,.03,.03,1.1,shade(col,.55));
    }
    for(let i=0;i<8;i++)for(let j=0;j<3;j++)add(-2.63+i*.75,-.8+j*.8,2.59,.45,.48,.04,shade(col,1.02*rand(.95,1.05)));
    for(const x of [-2.98,2.98])for(const y of [-1.17,1.17])add(x,y,1.3,.08,.08,.86,shade(col,.6));
    // Top and bottom rails give the box its square outline.
    for(const z of [.06,2.55])for(const y of [-1.2,1.2])for(let i=0;i<10;i++)add(-2.7+i*.6,y,z,.38,.06,.07,shade(col,z<1?.5:.8));
    for(const z of [.06,2.55])for(const x of [-3.0,3.0])for(let i=0;i<4;i++)add(x,-.9+i*.6,z,.06,.38,.07,shade(col,z<1?.5:.8));
  });
}

// A corrugated grain silo with a conical roof, ladder cage and roof vent.
// Its shading is fixed: silos are always placed unrotated.
function silo(){
  const r=3.2,body=14,col=rgb('c2c6c3');
  return template(4900,({rand,cloud,fine})=>{
    const ring=(z,rad,count,sz,c,material=0,slope=0)=>{
      for(let i=0;i<count;i++){
        const a=TAU*(i+.5*(Math.round(z*3)%2))/count,nx=Math.cos(a),ny=Math.sin(a);
        cloud.add(rad*nx,rad*ny,z,TAU*rad/count*.62,.08,sz,shade(c,exposure(nx,ny)),a+Math.PI/2,.98,8,
          -slope*nx,-slope*ny,material);
      }
    };
    for(let j=0;j<8;j++)ring(.9+j*1.75,r,10,1.0,col,M.farStandIn);
    for(let j=0;j<3;j++)ring(body+.4+j*.9,r*(1-.3*(j+.5)),8,.5,shade(col,1.05),M.farStandIn,.95);
    fine();
    for(let j=0;j<34;j++)ring(.21+j*.42,r,20,.27,shade(col,j%2?.92:1.03*rand(.97,1.03)));
    for(let j=0;j<6;j++)ring(body+.15+j*.5,r*(1-j/6.4)+.05,Math.max(5,Math.round(20*(1-j/6.4))),.3,shade(col,1.08),0,.95);
    ring(.1,r+.12,22,.12,concrete);
    for(let k=0;k<4;k++)cloud.add(0,0,body+3.2+k*.18,.32,.32,.10,shade(col,.8));
    // Ladder with its cage on the east side, up to the eaves.
    for(let z=.6;z<body;z+=.36)cloud.add(r+.32,0,z,.03,.24,.02,steel);
    for(const y of [-.25,.25])cloud.stroke([r+.3,y,.3],[r+.3,y,body],.03,steel);
    for(let z=2.6;z<body;z+=1.4)for(let i=0;i<5;i++){
      const a=-1.2+i*.6;cloud.add(r+.32+.42*Math.cos(a),.42*Math.sin(a),z,.04,.14,.03,steel);
    }
  });
}

export const stones={travertine:rgb('d6ccb6'),sandstone:rgb('c7a47a'),concrete:rgb('a9a7a1'),granite:rgb('8a8580')};
export const metals=['a9b2b4','7d95a3','bcb29a','99573f'].map(rgb);
export const containerPaint=['3d6f8f','9c3b2e','4f6b4a','c66a2a','8c8f90'].map(rgb);

// Appends the templates to the facade models and returns their indices.
export function addTownTemplates(models){
  const at=m=>{models.push(m);return models.length-1};
  return {
    curtain:[0,1,2,3,4].map(k=>at(curtainStorey(k))),
    ribbon:{travertine:at(ribbonStorey(stones.travertine,3)),concrete:at(ribbonStorey(stones.concrete,2)),
      sandstone:at(ribbonStorey(stones.sandstone,1))},
    grid:{sandstone:at(gridStorey(stones.sandstone,3)),granite:at(gridStorey(stones.granite,4)),
      travertine:at(gridStorey(stones.travertine,0))},
    metal:metals.map((c,i)=>at(corrugatedBay(c,4400+i))),
    brick:at(brickBay(4500)),brickWindow:at(brickWindowBay(4501)),
    door:at(rollerDoor(false,4600)),doorOpen:at(rollerDoor(true,4601)),
    container:containerPaint.map((c,i)=>at(container(c,4700+i))),
    silo:at(silo())
  };
}
