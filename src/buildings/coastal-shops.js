// The three landward premises at Costa Clara. In each frame u runs along
// the street, v into the building. Negative v is the raised forecourt.
import {random,rgb,shade} from '../cloud.js';
import {shopAccess} from '../promenade-plan.js';
import {roomCode} from './house-shader.js';
import {makeFrame,FAR,NEAR,PLASTER,STONE,FLAGS,PLANKS,pierce,windowUnit,shopDoor,
  shopWindow,awning,wallLamp,pot,lettering,textWidth,roofPlane,ridge,gable,chimney,
  archHead,cornice} from './kit.js';

const turn=Math.PI/2,white=rgb('fff1d8'),cream=rgb('f1d8af'),stone=rgb('d8bc91');
const oak=rgb('875432'),iron=rgb('343a39'),tile=rgb('af5432'),brass=rgb('d9a64a');
const room={layer:8,material:roomCode({lit:true,open:true})};
const bulb={layer:8,material:roomCode({lit:true,lamp:true})};

function nameplate(g,name,u,v,z,h,board,ink){
  const len=textWidth(name,h),l=u-len/2,r=u+len/2;
  g.slab(l-.32,r+.32,v-.075,v+.18,z-.13,z+h+.13,board,FAR);
  for(const a of [z-.094,z+h+.094])g.slab(l-.27,r+.27,v-.088,v-.075,a-.009,a+.009,ink,NEAR);
  lettering(g,name,l,v-.093,z,h,ink,h*.116,room);
}

// Stonework at the downhill edge and on the returns. The cap projects
// over staggered sandstone courses. Keep the centre open to the ramp.
function terrace(g,rand,{start,door,end,z,foot},half,block){
  const depth=start-door,front=-depth,reach=end-start;
  g.slab(-half,half,front+.08,.01,-1.05,-.09,shade(stone,.71),STONE);
  g.slab(-half-.04,half+.04,front-.05,0,-.105,0,cream,FLAGS);
  function courses(f,length){
    for(let i=0;i<4;i++){
      const top=-.104-i*.246;
      for(let u=i%2?-.44:0;u<length;u+=.88)
        f.slab(Math.max(0,u),Math.min(length,u+.865),-.008,.15,top-.235,top,shade(stone,rand(.81,1.04)),STONE);
    }
  }
  courses(g.face(-half,front,0),2*half);
  courses(g.face(-half,0,-turn),depth);
  courses(g.face(half,front,turn),depth);
  // One crossing surface shared with the physics, with flush bands at the margins.
  for(const [u,width,tone] of [[0,3.22,cream],[-1.73,.24,stone],[1.73,.24,stone]]){
    g.beam([u,front,-.18],[u,front-reach,foot-z-.18],width,.36,tone,FLAGS);
  }
  for(const side of [-1,1]){
    for(let u=2.14;u<half;u+=.62)block(u*side,front,.14,1.1);
    g.slab(Math.min(side*1.91,side*half),Math.max(side*1.91,side*half),front-.02,front+.22,0,.13,stone,STONE);
    const n=Math.ceil(reach/.89);
    for(let j=0;j<n;j++){
      const a=j*reach/n,b=(j+1)*reach/n,v=front-a;
      const top=(foot-z)*(j+1)/n;
      g.box([1.742*side,v-(b-a)/2,top-.59],[.108,(b-a)/2-.006,.488],shade(stone,rand(.9,1.06)),STONE);
    }
  }
}

// The side and rear elevations have actual reveals and opening shutters.
// Keep the back wall higher than the ground where the slope meets the shop.
function windows(f,rand,length,h,count,wall,paint,wood=false){
  const openings=Array.from({length:count},(_,i)=>{
    const u=(i+.5)*length/count;
    return {a0:u-.57,a1:u+.57,z0:1.04,z1:2.35};
  });
  pierce(0,length,0,h,openings,(a,b,lo,hi)=>{
    f.slab(a,b,0,.34,lo,hi,wall,wood?PLANKS:PLASTER);
    if(wood)for(let u=a+.08;u<b;u+=.23)f.slab(u-.016,u+.016,-.025,.002,lo,hi,shade(wall,1.18),NEAR);
  });
  for(const o of openings)windowUnit(f,rand,{u0:o.a0,u1:o.a1,z0:o.z0,z1:o.z1,frame:white,sill:stone,
    shutters:wood?null:{colour:paint,left:.035,right:.065},bars:1,
    surround:wood?{width:.085,colour:cream}:null,pane:rgb('43545a'),material:roomCode({lit:true,glow:true})});
  f.slab(0,length,-.046,.03,0,.47,wood?oak:stone,STONE);
}

function pendants(g,centres,v,ceiling){
  for(const u of centres){
    g.box([u,v,(ceiling+2.18)/2],[.017,.017,(ceiling-2.18)/2],iron,NEAR);
    g.box([u,v,2.2],[.22,.19,.05],brass,FAR);
    g.box([u,v,2.09],[.11,.1,.08],white,bulb);
  }
}

// A long kitchen and a recessed, glazed dining room behind the arcade.
function cafe({g,s,rand,b,paint,block,dining,z,door,obstacle}){
  const {h,w}=s,front=-s.porch,piers=[-b+.24,-2.21,2.21,b-.24],porch=g.face(0,front,0);
  for(const u of piers){
    porch.slab(u-.23,u+.23,0,.5,0,2.38,cream,PLASTER);
    porch.slab(u-.23,u+.23,.016,.49,2.36,3.02,cream,PLASTER);
    for(const [lo,hi,r] of [[0,.46,.29],[.46,.55,.31],[2.16,2.32,.29]])
      porch.slab(u-r,u+r,.25-r,.25+r,lo,hi,stone,STONE);
    block(u,front+.25,.32);
    if(Math.abs(u)<b-.5)wallLamp(porch,{u,z:1.85});
  }
  for(let i=1;i<piers.length;i++){
    const u=(piers[i]+piers[i-1])/2,hw=(piers[i]-piers[i-1])/2-.23;
    archHead(porch,rand,{uc:u,hw,zs:2.32,rise:.68,v0:0,v1:.5,wall:cream,stone});
    if(u)dining(door+1.4,s.y+u,z,paint,false,obstacle);
  }
  porch.slab(-b,b,.004,.5,3,h,cream,PLASTER);
  porch.slab(-b,b,.5,2.9,h-.22,h,oak,PLANKS);
  for(let u=-b+.2;u<b;u+=.58)porch.slab(u-.055,u+.055,.48,2.96,h-.36,h-.2,oak,NEAR);
  cornice(porch,rand,{u0:-b,u1:b,z:h,colour:cream,kind:'rafters'});
  nameplate(porch,s.sign,0,-.015,3.34,.46,paint,white);
  // The door leaves meet in the centre of the middle arch.
  const openings=[[-b+.44,-1.46],[-1.18,1.18],[1.46,b-.44]];
  let left=-b;
  for(const [a,c] of openings){
    g.slab(left,a,0,.35,0,2.85,white,PLASTER);
    if(a<0&&c>0){
      for(const u of [-1.18,0])shopDoor(g,rand,{u0:u,u1:u+1.18,top:2.85,paint,ground:0});
    }else shopWindow(g,rand,{u0:a,u1:c,top:2.85,paint,riser:.64,ground:0});
    left=c;
  }
  g.slab(left,b,0,.35,0,2.85,white,PLASTER);
  g.slab(-b,b,0,.35,2.85,h,white,PLASTER);
  g.slab(-b,b,3.65,3.8,0,h,rgb('936342'),room);
  g.slab(-b+.55,b-.55,1.9,2.58,0,1.01,oak,room);
  g.slab(-b+.45,b-.45,1.8,2.61,1.01,1.12,cream,room);
  // Back bar with a chalkboard, glazed cups and shelves of bottles.
  g.box([0,3.57,1.96],[.95,.064,.61],oak,room);
  g.box([0,3.49,1.96],[.88,.028,.54],rgb('29403e'),room);
  lettering(g,'CAFE',-.4,3.45,2.05,.25,white,.025,room);
  for(const u of [-.42,.42])for(let i=0;i<3;i++)g.box([u,3.45,1.61+i*.12],[.28,.01,.014],cream,NEAR);
  for(const u of [-3.76,3.76])for(const height of [1.32,1.98]){
    g.box([u,3.39,height],[1.68,.22,.038],oak,room);
    for(let i=0;i<12;i++){
      const x=u+(i-5.5)*.24,h=rand(.18,.32),col=[white,paint,iron,brass][i%4];
      g.box([x,3.37,height+.04+h/2],[.076,.077,h/2],col,room);
      g.box([x,3.37,height+.08+h],[.04,.04,.05],col,room);
    }
  }
  pendants(g,[-4.12,-2.16,0,2.16,4.12],1.53,h);
  const mid=(w+front)/2,peak=h+1.68;
  for(const v of [front-.47,w+.47])roofPlane(g,rand,{u0:-b-.35,u1:b+.35,ve:v,ze:h,vr:mid,zr:peak,tile});
  for(const u of [-b,b-.22])gable(g,{u0:u,u1:u+.22,v0:front,v1:w,ze:h,vr:mid,zr:peak,colour:cream});
  ridge(g,rand,{u0:-b-.35,u1:b+.35,v:mid,z:peak,tile});
  chimney(g,rand,{u:-3.86,v:mid+1,z0:h+1,z1:peak+.77,colour:cream,stone,w:.79,d:.65});
  for(const side of [-1,1])pot(g,rand,side*(b+.27),-3.18,0,2.16,2);
  return peak+.13;
}

// A walk-up ice cream counter, with an off-centre service door and a
// stepped parapet. The same sea green repeats in the awning and joinery.
function helados({g,s,rand,b,paint,block,bench,door,z,obstacle}){
  const {w,h}=s,mint=rgb('76c5b2'),inside=rgb('b1cdb1');
  for(const [a,c] of [[-b,-3.69],[-2.37,-1.92],[2.43,b]])
    g.slab(a,c,0,.38,0,2.52,white,PLASTER);
  shopDoor(g,rand,{u0:-3.69,u1:-2.37,top:2.52,paint,ground:0});
  g.slab(-b,b,0,.38,2.52,h,white,PLASTER);
  g.slab(-b,b,2.4,2.55,0,h,inside,room);
  g.slab(-2,2.51,-.12,.66,0,.94,mint,PLANKS);
  g.slab(-2.09,2.6,-.49,.74,.94,1.04,white,STONE);
  for(const u of [-1.92,2.43])g.box([u,.12,1.77],[.066,.2,.77],paint,FAR);
  g.slab(-2.11,2.62,-.51,-.47,.96,1.04,white,FAR);
  for(let u=-1.87;u<2.5;u+=.24)g.slab(u,u+.028,-.15,-.119,0,.93,paint,NEAR);
  for(let i=0;i<7;i++){
    const u=-1.52+i*.58;
    g.box([u,.22,1.1],[.286,.29,.06],iron,NEAR);
    const flavour=rgb(['ef655a','ffd991','9cd371','e6acab','a76140','f7e7b9','ffac52'][i]);
    for(let j=0;j<4;j++)g.box([u,.22,1.19+j*.055],[.258-.014*j*j,.264-.012*j*j,.032],shade(flavour,1+j*.05),FAR);
    g.box([u,-.09,1.12],[.09,.025,.048],white,NEAR);
  }
  g.slab(-1.88,2.4,1.88,2.45,.95,1.06,cream,room);
  g.slab(-1.88,2.4,2,2.45,1.73,1.8,cream,room);
  for(let i=0;i<8;i++)g.box([i*.23-.84,2.15,1.94],[.087,.09,.14],i%2?white:paint,room);
  pendants(g,[-1.28,.25,1.78],.76,h);
  awning(g,rand,{u0:-2.12,u1:2.62,z:2.7,reach:1.75,drop:.36,colours:[mint,white],stripe:.37});
  wallLamp(g,{u:-4.08,z:2.1});wallLamp(g,{u:3.52,z:2.1});

  for(const [f,len] of [[g.face(-b,0,0),s.d],[g.face(b,w,Math.PI),s.d],[g.face(-b,w,-turn),w],[g.face(b,0,turn),w]]){
    f.slab(0,len,0,.2,h-.02,h+.27,white,PLASTER);
    f.slab(-.04,len+.04,-.05,.23,h-.14,h-.06,paint,FAR);
    f.slab(-.12,len+.12,-.12,.3,h+.26,h+.35,white,FAR);
  }
  g.slab(-2.18,2.68,-.15,.22,h-.21,h+.57,white,PLASTER);
  g.slab(-2.24,2.74,-.2,.26,h+.55,h+.64,paint,FAR);
  nameplate(g,s.sign,.25,-.16,3.04,.59,paint,white);
  bench(door+1.86,s.y+3.99,z,0,obstacle);
  for(const u of [-4.54,4.59]){
    pot(g,rand,u,-3.23,0,2.37,1);
    block(u,-3.23,.29);
  }
  return h+.64;
}

// Elliptical sections taper to a round nose. The stringer and cross stripes
// stand just proud of the face of each board in the rack.
function board(g,u,v,h,tone){
  for(let i=0;i<18;i++){
    const t=(i+.5)/18,r=.272*Math.sqrt(1-(1.85*t-.85)**2);
    g.box([u,v,.16+t*h],[r,.06,h/36+.002],i===5||i===7?white:tone,FAR);
  }
  g.box([u,v-.063,.16+h/2],[.013,.005,h/2],oak,NEAR);
}

function surf({g,s,rand,b,paint,block}){
  const {w,h}=s,peak=h+1.52,front=-s.porch,slate=rgb('465c62');
  const roof=g.face(-b,w,-turn);
  for(const v of [-.35,s.d+.35])roofPlane(roof,rand,{u0:-.3,u1:w-front+.24,ve:v,ze:h,vr:b,zr:peak,tile:slate,detail:false});
  for(const u of [0,w-front-.2])gable(roof,{u0:u,u1:u+.2,v0:0,v1:s.d,ze:h,vr:b,zr:peak,colour:paint});
  ridge(roof,rand,{u0:-.31,u1:w-front+.27,v:b,z:peak,tile:slate});
  for(const side of [-1,1]){
    const u=side*(b-.16);
    g.box([u,front+.16,h/2],[.11,.11,h/2],oak,FAR);
    g.beam([u,front+.16,2.04],[u-side*.84,front+.16,h-.08],.12,.13,oak,FAR);
    g.beam([u,front+.16,2.08],[u,-.12,h-.08],.12,.13,oak,FAR);
    g.beam([side*(b+.36),front-.26,h],[0,front-.26,peak],.14,.18,white,FAR);
    g.slab(u-.07,u+.07,front,w,h-.12,h+.06,oak,FAR);
    block(u,front+.16,.17);
  }
  g.slab(-b,b,front,front+.24,h-.19,h+.03,oak,FAR);
  g.slab(-b,b,0,.3,2.59,h,paint,PLANKS);
  for(const side of [-1,1]){
    const f=g.face(side<0?-b:1.48,0,0);
    f.slab(0,2.02,.04,.32,0,h,paint,PLANKS);
    for(let i=0;i<10;i++)f.slab(i*.2,i*.2+.18,-.013,.05,0,2.56,shade(paint,rand(.92,1.21)),FAR);
    for(const z of [.16,2.36])f.slab(.09,1.89,-.06,.02,z,z+.09,cream,FAR);
    f.beam([.16,-.05,.23],[1.84,-.05,2.4],.072,.09,cream,FAR);
  }
  g.slab(-b,b,-.064,.05,2.56,2.68,iron,FAR);
  g.slab(-b,b,3.1,3.25,.04,h,oak,room);
  g.slab(-b,b,1.79,2.19,0,.97,paint,room);
  g.slab(-b,b,1.7,2.25,.97,1.06,white,room);
  pendants(g,[-.72,.72],1,h);
  nameplate(g,s.sign,0,front-.03,h+.17,.52,paint,white);
  // Upright boards on the north side and a low timber seat to the south.
  const rack=3.03;
  for(const u of [rack-.97,rack+.97]){
    g.box([u,-2.16,.67],[.056,.058,.67],oak,FAR);
    block(u,-2.16,.12,2.7);
  }
  for(const z of [.09,1.12])g.box([rack,-2.17,z],[1.04,.11,.08],oak,FAR);
  for(const [i,tone] of ['e48b39','73c8bc','e36850'].entries()){
    const u=rack+(i-1)*.63;
    board(g,u,-2.36,[2.06,2.41,1.88][i],rgb(tone));
    block(u,-2.36,.18,1.2);
  }
  for(const u of [-3.26,-2.16]){
    g.box([u,-.59,.23],[.086,.25,.23],oak,FAR);
    block(u,-.59,.24,1.2);
  }
  for(let i=0;i<4;i++)g.box([-2.71,-.37-i*.14,.47],[.72,.061,.043],cream,FAR);
  return peak+.13;
}

const designs={cafe,helados,surf};
export function coastalShop(land,route,s,{elevation,obstacle,dining,bench}){
  const access=shopAccess(s,elevation),{door,z}=access,{x,y,w,d,h,kind}=s,b=d/2;
  const rand=random(0xced12+y),g=makeFrame(land,[door,y],turn,z),paint=rgb(s.paint);
  const block=(u,v,r,high=h)=>obstacle(door-v,y+u,r,z+high,z-.83);
  terrace(g,rand,access,b+1,block);
  g.slab(-b-.08,b+.08,0,w+.08,-.83,.012,stone,STONE);
  g.slab(-b,b,0,w,h-.12,h,cream,PLASTER);
  const wood=kind==='surf',wall=wood?paint:kind==='cafe'?cream:white;
  for(const f of [g.face(-b,w,-turn),g.face(b,0,turn)])windows(f,rand,w,h,2,wall,paint,wood);
  windows(g.face(b,w,Math.PI),rand,d,h,Math.floor(d/3),wall,paint,wood);
  const top=designs[kind]({g,s,rand,b,paint,block,obstacle,dining,bench,z,door});
  for(let u=-b;u<=b;u+=.6)for(const v of [0,w])block(u,v,.32,top);
  for(let v=0;v<=w;v+=.6)for(const u of [-b,b])block(u,v,.32,top);
  route.rainShelters.push([x-w/2,y-b,door+s.porch,y+b,z+top]);
}
