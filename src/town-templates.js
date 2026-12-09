// Repeated modules of the business district and the industrial quarter:
// one office storey, one bay of a hall wall, a roller door, a container, a
// silo. Each is a template (facade kind) placed many times, so a twenty-storey
// tower costs a few hundred placements, not a unique cloud.
//
// Everything is built from boxes (cloud.js box; README "Quader"): hard-edged,
// lit per face by the shader, so colours are plain material colours without
// light baked in. What is only a pattern on a surface (courses of stone, the
// ribs of profiled sheet, the slats of a door) is a stone surface the shader
// draws (buildings/house-shader.js SURFACE) or a few ribs that stand proud.
//
// A wall template spans x -1.65..1.65 (stretched per bay) and z 0..height;
// negative y points out of the wall ("out" below). Every template lists its
// far level first: the boxes that close the wall (stone, sheet, glass), drawn
// at every distance; frames, ribs and fittings follow and are drawn near by.
import {Cloud,random,rgb,shade,TAU} from './cloud.js';
import {M} from './materials.js';
import {SURFACE} from './buildings/house-shader.js';

export const officeStorey=3.4,hallStorey=3.3;
// Light on a wall that faces (nx,ny), as the town's soft facades receive it.
export const exposure=(nx,ny)=>.89-.105*nx+.135*ny;

function template(seed,build){
  const cloud=new Cloud(64),rand=random(seed);
  let coarse=-1;
  // A box by its extents: across x0..x1, out of the wall o0..o1 (positive is outside), up z0..z1.
  const slab=(x0,x1,o0,o1,z0,z1,c,material=0)=>
    cloud.box([(x0+x1)/2,-(o0+o1)/2,(z0+z1)/2],[(x1-x0)/2,(o1-o0)/2,(z1-z0)/2],0,c,{material});
  build({slab,rand,cloud,fine(){coarse=cloud.count}});
  return {cloud,coarse:coarse<0?cloud.count:coarse};
}

// A ring of boxes round the vertical axis through (cx,cy): n staves whose outer faces follow
// the line from radius r0 at height z0 to r1 at z1 (a cylinder, a tapering shaft, a cone
// or a bowl), each t thick. The staves overlap a little at their edges, so no seam opens.
// layer as for any splat (8 always, 12 only near by).
export function frustum(cloud,cx,cy,r0,z0,r1,z1,n,t,colour,{phase=0,widen=1.02,material=0,tone=null,layer=8}={}){
  const dr=r1-r0,dz=z1-z0,len=Math.hypot(dr,dz),hw=Math.max(r0,r1)*Math.tan(Math.PI/n)*widen;
  const rm=(r0+r1)/2,zm=(z0+z1)/2;
  // A flat ring: plates lying level, from r0 to r1, t thick under z0.
  if(Math.abs(dz)<1e-6){
    for(let i=0;i<n;i++){
      const a=TAU*(i+phase)/n,c=tone?shade(colour,tone(i)):colour;
      cloud.boxUpright(cx+rm*Math.cos(a),cy+rm*Math.sin(a),z0-t,z0,a,Math.abs(dr)/2,(rm+Math.abs(dr)/2)*Math.tan(Math.PI/n)*widen,c,{material,layer});
    }
    return;
  }
  for(let i=0;i<n;i++){
    const a=TAU*(i+phase)/n,ca=Math.cos(a),sa=Math.sin(a);
    // Up the stave and out of it, in the plane through the axis.
    const S=[dr*ca/len,dr*sa/len,dz/len],N=[dz*ca/len,dz*sa/len,-dr/len];
    cloud.box([cx+rm*ca-N[0]*t/2,cy+rm*sa-N[1]*t/2,zm-N[2]*t/2],[hw,t/2,len/2],{x:[-sa,ca,0],z:S},
      tone?shade(colour,tone(i)):colour,{material,layer});
  }
}

// Glass carries its tint in the fraction of its material number; spandrel
// panels add .5 and stay dark at night (see render.js). Box glass is drawn at
// any distance, so it takes the near glass material.
const glassBody=['2b4650','493a2d','5a636b','2e4842','293f5c'].map(rgb);
const mullionTone=['b4b9ba','3d352d','9a9fa3','8d9693','4a5258'].map(rgb);
const frameTone=rgb('3c4043');

// A curtain wall storey: one pane of vision glass and one spandrel panel each side of the
// middle mullion, capped mullions, slim glazing bars, the transom and the floor edge.
function curtainStorey(k){
  const glass=glassBody[k],metal=mullionTone[k],near=M.officeGlass+k/16;
  return template(4150+k,({slab,fine})=>{
    for(const x of [-.825,.825]){
      slab(x-.825,x+.825,-.03,.03,.98,3.4,glass,near);
      slab(x-.825,x+.825,-.03,.03,0,.98,shade(glass,.82),near+.5);
    }
    fine();
    for(const x of [-1.65,0])slab(x-.045,x+.045,.01,.13,0,3.4,metal);
    for(const x of [-1.1,-.55,.55,1.1])slab(x-.02,x+.02,.01,.07,.98,3.4,metal);
    slab(-1.65,1.65,.03,.13,.945,1.015,metal);
    slab(-1.65,1.65,0,.1,0,.1,shade(metal,.62));
  });
}

// A storey of continuous window bands between stone spandrels: the spandrel with the sill
// band over it, the glass set back, the dark head of the opening, three mullions.
function ribbonStorey(stone,k,surface){
  const glass=glassBody[k],near=M.officeGlass+k/16;
  return template(4200+k,({slab,fine})=>{
    slab(-1.65,1.65,-.1,.1,0,1.12,stone,surface);
    slab(-1.65,1.65,-.06,.22,1.12,1.24,shade(stone,1.08));
    slab(-1.65,1.65,-.09,-.03,1.24,3.3,glass,near);
    slab(-1.65,1.65,-.1,.06,3.3,3.4,shade(stone,.55));
    fine();
    for(const x of [-1.65,-.55,.55])slab(x-.035,x+.035,-.05,.04,1.24,3.3,frameTone);
    slab(-1.65,1.65,-.05,.02,1.24,1.29,frameTone);
  });
}

// A storey of punched windows between stone piers: piers, spandrel and lintel round the
// window set deep in the wall; the sill and a frame with mullion and transom.
function gridStorey(stone,k,surface){
  const glass=glassBody[k],near=M.officeGlass+k/16;
  return template(4300+k,({slab,fine})=>{
    for(const s of [-1,1])slab(s>0?1.12:-1.65,s>0?1.65:-1.12,-.1,.16,0,3.4,stone,surface);
    slab(-1.12,1.12,-.1,.08,0,.86,stone,surface);
    slab(-1.12,1.12,-.1,.08,3.02,3.4,stone,surface);
    slab(-1.12,1.12,-.2,-.14,.86,3.02,glass,near);
    fine();
    slab(-1.2,1.2,-.14,.2,.8,.88,shade(stone,1.1));
    for(const s of [-1,1])slab(s*1.12-.06,s*1.12+.06,-.2,-.1,.88,3.02,frameTone);
    slab(-1.12,1.12,-.2,-.1,2.96,3.02,frameTone);
    slab(-.03,.03,-.18,-.1,.88,2.96,frameTone);
    slab(-1.06,1.06,-.18,-.1,2.25,2.31,frameTone);
  });
}

// Profiled steel sheeting: the sheet with eleven ribs standing proud of it.
function corrugatedBay(col,seed){
  return template(seed,({slab,fine})=>{
    slab(-1.65,1.65,-.06,0,0,hallStorey,shade(col,.9));
    fine();
    for(let i=0;i<11;i++){const x=-1.5+i*.3;slab(x-.06,x+.06,0,.035,0,hallStorey,col)}
  });
}

const brick=rgb('9c4e37'),mortar=rgb('b98a72'),concrete=rgb('a7a198'),steel=rgb('3b3d3b');
// Brickwork over a concrete plinth, a pilaster on the bay line and a corbelled course at
// the top; a few patches of other bricks, repairs and repointing stand a hair proud.
function brickBay(seed){
  return template(seed,({slab,rand,fine})=>{
    slab(-1.65,1.65,-.1,.1,.25,hallStorey,brick);
    slab(-1.65,1.65,-.1,.14,0,.25,concrete);
    fine();
    slab(-1.85,-1.45,.1,.18,.25,hallStorey,shade(brick,.86));
    slab(-1.45,1.65,.1,.14,3.02,3.14,shade(brick,.92));
    for(let k=0;k<3;k++){
      const x=rand(-1.2,1.1),z=rand(.5,2.4),w=rand(.25,.5),h=rand(.15,.35);
      slab(x-w,x+w,.1,.108,z-h,z+h,shade(rand(0,1)<.35?mortar:brick,rand(.84,1.1)));
    }
  });
}
// Brickwork round a steel factory window of many small panes: piers, the wall under and over
// the window, the glass; a concrete sill and lintel, glazing bars, a few paler panes (three
// variants with other panes replaced).
function brickWindowBay(seed){
  const pane=rgb('4c5a54'),pale=rgb('8e9a93');
  return template(seed,({slab,rand,fine})=>{
    for(const s of [-1,1])slab(s>0?1.1:-1.65,s>0?1.65:-1.1,-.1,.1,0,hallStorey,brick);
    slab(-1.1,1.1,-.1,.1,0,.45,brick);
    slab(-1.1,1.1,-.1,.1,2.85,hallStorey,brick);
    slab(-1.1,1.1,-.1,-.06,.45,2.85,pane,M.windowGlass);
    fine();
    slab(-1.2,1.2,-.06,.2,.39,.47,concrete);
    slab(-1.22,1.22,.1,.13,2.85,3.02,concrete);
    for(let i=0;i<5;i++){const x=-1.05+i*.525;slab(x-.022,x+.022,-.06,-.02,.45,2.85,steel)}
    for(let j=1;j<4;j++){const z=.45+j*.6;slab(-1.1,1.1,-.06,-.02,z-.02,z+.02,steel)}
    const panes=new Set();
    for(let k=Math.floor(rand(1,4));k>0;k--)panes.add(Math.floor(rand(0,16)));
    for(const p of panes){
      const x=-1.05+(p%4)*.525,z=.45+Math.floor(p/4)*.6;
      slab(x+.022,x+.503,-.06,-.052,z+.02,z+.58,shade(pale,rand(.9,1.05)),M.windowGlass);
    }
  });
}
// A roller door in its guides with the header box above, shut, or open on the dark of the
// hall with goods inside.
function rollerDoor(open,seed){
  const slat=rgb('b8bcbb'),dark=rgb('1f1e1b'),head=shade(steel,1.25);
  return template(seed,({slab,rand,fine})=>{
    const bottom=open?2.38:0;
    slab(-1.38,1.38,-.06,-.02,bottom,2.98,slat);
    slab(-1.65,1.65,-.02,.3,2.98,hallStorey,head);
    if(open){
      // The hall behind the opening: back, sides, ceiling and floor, dark.
      slab(-1.38,1.38,-1.6,-1.5,0,2.38,dark);
      for(const s of [-1,1])slab(s>0?1.28:-1.38,s>0?1.38:-1.28,-1.5,-.06,0,2.38,dark);
      slab(-1.38,1.38,-1.5,-.06,2.3,2.38,dark);
      slab(-1.38,1.38,-1.5,-.02,-.1,0,shade(dark,1.4));
    }
    fine();
    if(open)for(let k=0;k<3;k++){
      const x=-.6+k*.55,h=.5+.2*k;
      slab(x-.24,x+.24,-1.3,-.8,0,h,shade(rgb('a17d54'),rand(.5,.75)));
    }else{
      for(let j=0;j<7;j++){const z=.3+j*.42;slab(-1.38,1.38,-.02,0,z-.03,z+.03,shade(slat,.86))}
      slab(-1.38,1.38,-.02,.01,0,.08,shade(slat,.6));
    }
    for(const s of [-1,1])slab(s>0?1.35:-1.65,s>0?1.65:-1.35,-.08,.1,0,2.98,steel);
    // Black dock bumpers below the opening and a kerb on the guides, yellow and black at an open door.
    for(const s of [-1,1]){
      slab(s*1.32-.14,s*1.32+.14,.1,.34,0,.23,rgb('1a1a19'));
      slab(s*1.5-.06,s*1.5+.06,.1,.22,0,.65,rgb(open?'d1a127':'2a2a28'));
    }
  });
}

// An ISO container, 6.06 by 2.44 by 2.59 m, centred on its footprint: the box, corner posts,
// rails along the edges, corrugated sides, the doors with their locking bars at +x.
function container(col,seed){
  const L=3.03,W=1.22,H=2.59,post=shade(col,.72),rail=shade(col,.8);
  return template(seed,({cloud,fine})=>{
    const block=(x0,x1,y0,y1,z0,z1,c)=>cloud.box([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],[Math.abs(x1-x0)/2,Math.abs(y1-y0)/2,(z1-z0)/2],0,c);
    block(-L,L,-W,W,0,H,col);
    fine();
    for(const a of [-1,1])for(const b of [-1,1])block(a*(L-.2),a*(L+.02),b*(W-.2),b*(W+.02),0,H,post);
    for(const s of [-1,1])for(const [z0,z1] of [[0,.16],[2.45,H]]){
      block(-L+.2,L-.2,s*(W-.025),s*(W+.015),z0,z1,rail);
      block(s*(L-.025),s*(L+.015),-W+.2,W-.2,z0,z1,rail);
    }
    for(const s of [-1,1])for(let i=0;i<10;i++){
      const x=-2.6+i*.578;
      block(x-.1,x+.1,s*W,s*(W+.022),.16,2.45,col);
    }
    block(L+.015,L+.025,-.015,.015,.16,2.45,shade(col,.5));
    for(const y of [-.75,-.25,.25,.75])block(L+.015,L+.055,y-.02,y+.02,.2,2.4,shade(col,.55));
    for(const y of [-.6,0,.6])block(-L-.03,-L,y-.12,y+.12,.2,2.4,col);
  });
}

// A corrugated grain silo with a conical roof, ladder cage and roof vent: sixteen staves in
// two lifts, stiffeners on their seams, the eaves ring, a cone of four rings of panels.
function silo(){
  const r=3.2,body=14,n=16,col=rgb('c2c6c3');
  return template(4900,({cloud,fine})=>{
    frustum(cloud,0,0,r,.15,r,body/2,n,.1,col);
    frustum(cloud,0,0,r,body/2,r,body,n,.1,col);
    const radii=[r+.12,2.45,1.7,.95,.36],count=[16,16,12,8];
    for(let j=0;j<4;j++)frustum(cloud,0,0,radii[j],body+(r+.12-radii[j])*.95,radii[j+1],body+(r+.12-radii[j+1])*.95,count[j],.08,
      shade(col,1.05),{phase:.5*(j%2)});
    fine();
    frustum(cloud,0,0,r+.18,-.4,r+.18,.15,n,.3,concrete);
    frustum(cloud,0,0,r+.06,body-.18,r+.06,body+.05,n,.1,shade(col,.92));
    // Stiffeners on the seams between the staves hide the corners of the polygon.
    const R=r/Math.cos(Math.PI/n);
    for(let i=0;i<n;i++){
      const a=TAU*(i+.5)/n;
      for(const [z0,z1] of [[.15,body/2],[body/2,body-.18]])
        cloud.boxUpright(R*Math.cos(a),R*Math.sin(a),z0,z1,a,.05,.06,shade(col,.94));
    }
    const top=body+(r+.12-.36)*.95;
    cloud.boxUpright(0,0,top-.1,top+.45,0,.32,.32,shade(col,.8));
    cloud.boxUpright(0,0,top+.45,top+.55,TAU/16,.42,.42,shade(col,.7));
    // Ladder with its cage on the east side, up to the eaves.
    const lx=r+.32;
    for(const y of [-.25,.25])for(const [z0,z1] of [[.3,body/2],[body/2,body]])cloud.boxUpright(lx,y,z0,z1,0,.025,.025,steel);
    for(let z=.6;z<body;z+=.36)cloud.boxUpright(lx,0,z-.015,z+.015,0,.015,.25,steel);
    for(let z=2.6;z<body;z+=1.4){
      for(const y of [-.42,.42])cloud.boxUpright(lx+.25,y,z-.025,z+.025,0,.25,.02,steel);
      cloud.boxUpright(lx+.5,0,z-.025,z+.025,0,.02,.44,steel);
    }
  });
}

export const stones={travertine:rgb('d6ccb6'),sandstone:rgb('c7a47a'),concrete:rgb('a9a7a1'),granite:rgb('8a8580')};
// Natural stone shows its courses and joints; the concrete is cast in one piece.
const stoneSurface={travertine:SURFACE.stone,sandstone:SURFACE.stone,concrete:0,granite:SURFACE.stone};
export const metals=['a9b2b4','7d95a3','bcb29a','99573f'].map(rgb);
export const containerPaint=['3d6f8f','9c3b2e','4f6b4a','c66a2a','8c8f90'].map(rgb);

// Appends the templates to the facade models and returns their indices.
export function addTownTemplates(models){
  const at=m=>{models.push(m);return models.length-1};
  const ribbon=(name,k)=>at(ribbonStorey(stones[name],k,stoneSurface[name])),grid=(name,k)=>at(gridStorey(stones[name],k,stoneSurface[name]));
  return {
    curtain:[0,1,2,3,4].map(k=>at(curtainStorey(k))),
    ribbon:{travertine:ribbon('travertine',3),concrete:ribbon('concrete',2),sandstone:ribbon('sandstone',1)},
    grid:{sandstone:grid('sandstone',3),granite:grid('granite',4),travertine:grid('travertine',0)},
    metal:metals.map((c,i)=>at(corrugatedBay(c,4400+i))),
    brick:at(brickBay(4500)),brickWindow:[4501,4502,4503].map(seed=>at(brickWindowBay(seed))),
    door:at(rollerDoor(false,4600)),doorOpen:at(rollerDoor(true,4601)),
    container:containerPaint.map((c,i)=>at(container(c,4700+i))),
    silo:at(silo())
  };
}
