// What stands inside the houses (buildings/kit.js): the shell of a room and its furniture.
// A room is the space u0..u1, v0..v1 (v0 the inner face of the front wall), z0 (floor) ..
// z1 (ceiling) in the house's frame; everything in it carries the room's material
// (house-shader.js), so it is dim by day and lit by the room's lamp when it gets dark.
// The ceiling and the back wall are drawn at any distance: from afar a window shows the dark
// or the lit room behind it. The side walls, the floor of an upper room and large furniture
// go within 150 m, the rest within 60 m.
import {rgb,shade} from '../cloud.js';
import {roomCode} from './house-shader.js';

const hex=list=>list.map(rgb);
const wallPaints=hex(['e9dfc8','e4d2b0','d9dccb','e6cfc0','cfd9dc','eadfb8','d7c7a8','e8e2d6']);
const floors=hex(['8a6a4a','9a5f45','b08a62','7c7468','a2674a']);
const fabrics=hex(['7a8b6e','a55d42','5f7a8c','c39a4a','8c6f7c','6d6a5f','b9a58a']);
const woods=hex(['6b4a32','83603f','54392a','9a774f']);
const bookTones=hex(['8c3b32','2f4d6b','c9a646','3f6a52','7b5a86','d9cdb4','a3542f','39424d','b8873f','5d7f8f']);
const pick=(rand,list)=>list[Math.floor(rand(0,list.length-.001))];

// The room's own box helper: coordinates from its left front bottom corner.
function inRoom(g,room){
  const mat=room.code,lamp=room.lampCode;
  return {
    B(u0,u1,v0,v1,z0,z1,c,layer=15){g.slab(room.u0+u0,room.u0+u1,room.v0+v0,room.v0+v1,room.z0+z0,room.z0+z1,c,{layer,material:mat})},
    L(u0,u1,v0,v1,z0,z1,c,layer=12){g.slab(room.u0+u0,room.u0+u1,room.v0+v0,room.v0+v1,room.z0+z0,room.z0+z1,c,{layer,material:lamp})},
    S(u,v,z,r,c,layer=15){g.soft(room.u0+u,room.v0+v,room.z0+z,r,r,r*.9,c,.95,layer,mat)},
    w:room.u1-room.u0,d:room.v1-room.v0,h:room.z1-room.z0,
  };
}

// Floor, ceiling, back wall and side walls of a room, as thin liners.
export function roomShell(g,rand,room){
  const {B,w,d,h}=inRoom(g,room),paint=room.paint??shade(pick(rand,wallPaints),rand(.94,1.04)),floor=room.floor??shade(pick(rand,floors),rand(.9,1.08));
  room.paint=paint;
  B(0,w,0,d,-.02,0,floor,room.level?12:8);B(0,w,0,d,h,h+.03,rgb('efe9dc'),8);
  B(0,w,d-.06,d,0,h,paint,8);B(0,.06,0,d-.06,0,h,shade(paint,.97),12);B(w-.06,w,0,d-.06,0,h,shade(paint,.97),12);
  // A skirting board and, in old houses, beams under the ceiling.
  B(.06,w-.06,d-.075,d-.06,0,.1,shade(paint,.72),15);
  if(room.beams){
    const n=Math.max(2,Math.round(w/.85)),wood=shade(rgb('5d4633'),rand(.85,1.1));
    for(let k=0;k<n;k++){const u=(k+.5)*w/n;B(u-.06,u+.06,0,d-.06,h-.13,h,wood,12)}
  }
}
// A lamp hanging from the ceiling at (u,v): it is what shines when the room is lit.
function pendant(R,u,v,drop=.55,size=.17,shadeColour=rgb('e9dcc0')){
  R.B(u-.006,u+.006,v-.006,v+.006,R.h-drop,R.h,rgb('2a2a2a'));
  R.L(u-size,u+size,v-size,v+size,R.h-drop-.2,R.h-drop,shadeColour);
  R.B(u-size-.012,u+size+.012,v-size-.012,v+size+.012,R.h-drop-.012,R.h-drop+.012,shade(shadeColour,.7));
}
function picture(R,rand,u,z,w=.7,hh=.5){
  const v=R.d-.06,frame=rand(0,1)<.5?rgb('3a2c22'):rgb('b9974d');
  R.B(u,u+w,v-.03,v,z,z+hh,frame,12);
  const sky=shade(rgb(['9db7c9','d9c9a3','c9a58b','a9b99a'][Math.floor(rand(0,3.99))]),rand(.9,1.1));
  R.B(u+.05,u+w-.05,v-.036,v-.028,z+.05+(hh-.1)*.45,z+hh-.05,sky);
  R.B(u+.05,u+w-.05,v-.036,v-.028,z+.05,z+.05+(hh-.1)*.45,shade(rgb(['6f7f5a','8a6f4d','4f6a7c','a05a40'][Math.floor(rand(0,3.99))]),rand(.9,1.1)));
}
// A case of shelves against the back wall from u to u+w, full of books or goods.
function shelves(R,rand,u,w,top,{wood,goods=bookTones,rows=4,depth=.3,kind='books',from=.12}){
  const v1=R.d-.06,v0=v1-depth;
  R.B(u,u+w,v1-.03,v1,0,top,shade(wood,.7),12);
  R.B(u,u+.035,v0,v1,0,top,wood,12);R.B(u+w-.035,u+w,v0,v1,0,top,wood,12);R.B(u,u+w,v0,v1,top-.035,top,wood,12);
  if(from>.3)R.B(u,u+w,v0-.04,v1,0,from,wood,12);
  for(let r=0;r<rows;r++){
    const z=from+(top-.04-from)*r/rows,gap=(top-.04-from)/rows;
    R.B(u+.035,u+w-.035,v0,v1,z-.025,z,wood,12);
    let x=u+.05;
    while(x<u+w-.09){
      if(kind==='books'){
        const bw=rand(.05,.2),bh=gap*rand(.55,.86);
        if(rand(0,1)<.88)R.B(x,Math.min(x+bw,u+w-.04),v0+.02,v0+.2,z,z+bh,shade(pick(rand,goods),rand(.85,1.1)));
        x+=bw+.006;
      }else if(kind==='bottles'){
        const bw=rand(.06,.085),bh=gap*rand(.6,.85);
        R.B(x,x+bw,v0+.05,v0+.05+bw,z,z+bh*.72,shade(pick(rand,goods),rand(.85,1.15)));
        R.B(x+bw*.3,x+bw*.7,v0+.05+bw*.3,v0+.05+bw*.7,z+bh*.72,z+bh,shade(pick(rand,goods),.8));
        x+=bw+rand(.02,.07);
      }else{
        // Tins, jars and packets in short rows of one kind.
        const bw=rand(.09,.16),bh=gap*rand(.4,.75),n=Math.floor(rand(1,3.99)),c=shade(pick(rand,goods),rand(.9,1.1));
        for(let i=0;i<n&&x<u+w-.09;i++){R.B(x,x+bw-.012,v0+.03,v0+.22,z,z+bh,c);x+=bw}
        x+=rand(.02,.1);
      }
    }
  }
}
function table(R,u0,u1,v0,v1,z,wood,layer=15){
  R.B(u0,u1,v0,v1,z-.04,z,wood,12);
  for(const u of [u0+.05,u1-.09])for(const v of [v0+.05,v1-.09])R.B(u,u+.04,v,v+.04,0,z-.04,shade(wood,.85),layer);
}
// A chair at (u,v), its back towards (du,dv).
function chair(R,u,v,du,dv,wood){
  const s=.2;
  R.B(u-s,u+s,v-s,v+s,.42,.46,wood);
  R.B(u-s+(du>0?2*s-.035:0)*Math.abs(du),u+s-(du<0?2*s-.035:0)*Math.abs(du),v-s+(dv>0?2*s-.035:0)*Math.abs(dv),v+s-(dv<0?2*s-.035:0)*Math.abs(dv),.46,.92,shade(wood,.93));
  for(const a of [-1,1])for(const b of [-1,1])R.B(u+a*(s-.03)-.018,u+a*(s-.03)+.018,v+b*(s-.03)-.018,v+b*(s-.03)+.018,0,.42,shade(wood,.85));
}

function living(R,rand){
  const wood=pick(rand,woods),fabric=shade(pick(rand,fabrics),rand(.9,1.1)),w=R.w,d=R.d;
  const sofa=Math.min(2,w-1.4),a=rand(0,1)<.5?.25:w-.25-sofa;
  if(sofa>1.1){
    R.B(a,a+sofa,d-.98,d-.12,0,.44,fabric,12);R.B(a,a+sofa,d-.36,d-.1,.44,.9,shade(fabric,.93),12);
    R.B(a,a+.16,d-.98,d-.1,0,.64,shade(fabric,.9),12);R.B(a+sofa-.16,a+sofa,d-.98,d-.1,0,.64,shade(fabric,.9),12);
    for(let k=0;k<2;k++)R.B(a+.25+k*(sofa-.9),a+.65+k*(sofa-.9),d-.5,d-.38,.46,.8,shade(pick(rand,fabrics),1.12));
    table(R,a+sofa/2-.45,a+sofa/2+.45,d-1.95,d-1.4,.42,wood);
    picture(R,rand,a+sofa/2-.45,1.45,.9,.6);
  }
  // Books on the other side of the back wall.
  const sw=Math.min(1.4,w-Math.max(sofa,0)-.9),b=a<w/2?w-.2-sw:.2;
  if(sw>.7)shelves(R,rand,b,sw,2.05,{wood});
  R.B(w*.25,w*.75,d*.3,d*.62,0,.012,shade(pick(rand,fabrics),rand(.8,1.05)));
  pendant(R,w/2,d*.45,rand(.45,.7),rand(.15,.2),shade(rgb('ead9b5'),rand(.9,1.05)));
  if(rand(0,1)<.6){
    // A standing lamp in a corner.
    const u=a<w/2?a+sofa+.2:a-.2;
    R.B(u-.015,u+.015,d-.42,d-.39,0,1.45,rgb('3a3a3a'));R.L(u-.14,u+.14,d-.55,d-.27,1.45,1.72,rgb('e8d3a8'),15);
  }
}
function bedroom(R,rand){
  const wood=pick(rand,woods),linen=shade(pick(rand,fabrics),rand(1,1.25)),w=R.w,d=R.d;
  const bw=Math.min(1.5,w-1.5),a=rand(0,1)<.5?.3:w-.3-bw;
  R.B(a,a+bw,d-2.12,d-.1,0,.3,wood,12);R.B(a,a+bw,d-.16,d-.08,.3,1.08,shade(wood,.9),12);
  R.B(a+.03,a+bw-.03,d-2.08,d-.62,.3,.5,linen,12);R.B(a+.03,a+bw-.03,d-.62,d-.18,.3,.46,rgb('ece7da'),12);
  for(let k=0;k<(bw>1.2?2:1);k++)R.B(a+.1+k*(bw/2),a+bw/2-.08+k*(bw/2),d-.56,d-.22,.46,.58,rgb('f1ede2'));
  R.B(a+.03,a+bw-.03,d-2.08,d-1.5,.5,.52,shade(linen,.82));
  const side=a<w/2?a+bw+.08:a-.5;
  R.B(side,side+.42,d-.5,d-.1,0,.52,shade(wood,1.05));R.L(side+.13,side+.29,d-.38,d-.22,.66,.84,rgb('ecd9ae'),15);
  R.B(side+.2,side+.22,d-.31,d-.29,.52,.66,rgb('3a3a3a'));
  // The wardrobe on the other side, two doors and a cornice.
  const ww=Math.min(1.4,w-bw-1.1),b=a<w/2?w-.15-ww:.15;
  if(ww>.8){
    R.B(b,b+ww,d-.66,d-.06,0,2.08,shade(wood,.92),12);R.B(b-.03,b+ww+.03,d-.69,d-.06,2.08,2.14,wood,12);
    R.B(b+ww/2-.006,b+ww/2+.006,d-.67,d-.655,.08,2.04,shade(wood,.5));
    for(const s of [-1,1]){R.B(b+ww/2+s*.07-.012,b+ww/2+s*.07+.012,d-.685,d-.66,1,1.1,rgb('b8963f'));R.B(b+(s<0?.08:ww/2+.06),b+(s<0?ww/2-.06:ww-.08),d-.668,d-.658,.18,1.92,shade(wood,1.08))}
  }
  picture(R,rand,a+bw/2-.3,1.5,.6,.45);
  pendant(R,w/2,d*.45,rand(.4,.6),.16,shade(rgb('e6dcc6'),rand(.9,1.05)));
}
function kitchen(R,rand){
  const wood=pick(rand,woods),w=R.w,d=R.d,tw=Math.min(1.5,w-1.2);
  table(R,w/2-tw/2,w/2+tw/2,d*.3,d*.3+.85,.74,wood);
  R.B(w/2-tw/2+.1,w/2+tw/2-.1,d*.3+.2,d*.3+.65,.74,.745,shade(pick(rand,fabrics),1.2));
  chair(R,w/2-tw/2-.28,d*.3+.42,-1,0,shade(wood,.9));chair(R,w/2+tw/2+.28,d*.3+.42,1,0,shade(wood,.9));chair(R,w/2,d*.3+1.12,0,1,shade(wood,.9));
  // A bowl of fruit and a jug on the table.
  R.B(w/2-.14,w/2+.14,d*.3+.3,d*.3+.56,.745,.8,rgb('d9d2c2'));
  for(let k=0;k<4;k++)R.S(w/2-.07+.05*k,d*.3+.4+.03*(k%2),.83,.045,rgb(['d8862a','c9412f','d9b23a','7d9a3c'][k]));
  // A dresser against the back wall: cupboards below, plates and jars on open shelves above.
  const dw=Math.min(1.7,w-.6),a=rand(.2,w-dw-.2),cup=shade(pick(rand,hex(['d9d3c2','8fa39a','b7c3c9','c9b48c'])),rand(.92,1.06));
  R.B(a,a+dw,d-.62,d-.06,0,.9,cup,12);R.B(a-.02,a+dw+.02,d-.64,d-.06,.9,.94,shade(wood,.9),12);
  for(let k=0;k<3;k++){const u=a+dw*(k+.5)/3;R.B(u-dw/6+.03,u+dw/6-.03,d-.63,d-.62,.08,.82,shade(cup,1.07));R.B(u+dw/6-.08,u+dw/6-.055,d-.65,d-.63,.5,.58,rgb('4a4a48'))}
  shelves(R,rand,a,dw,2.1,{wood:cup,goods:hex(['f0ece0','e8e2d2','c9d7dc','b9694a','d9c9a3','8aa0a8']),rows:2,depth:.26,kind:'tins',from:1.3});
  R.B(a+dw+.25>w-.45?a-.5:a+dw+.2,(a+dw+.25>w-.45?a-.5:a+dw+.2)+.3,d-.085,d-.06,1.6,1.9,rgb('ece7d9'),12);
  pendant(R,w/2,d*.3+.42,rand(.7,.95),.2,shade(rgb('d9cdb0'),rand(.9,1.05)));
}
// The hall behind a house door: a flight of stairs up along the back, a console and coats.
function hall(R,rand){
  const wood=pick(rand,woods),w=R.w,d=R.d,n=10,sw=Math.min(1,w*.45),left=rand(0,1)<.5;
  for(let k=0;k<n;k++){
    const v=d-.1-(n-k)*.27,u=left?.06:w-.06-sw;
    R.B(u,u+sw,v,v+.3,0,(k+1)*R.h/(n+5),shade(wood,.95+.04*(k%2)),12);
  }
  const rail=left?.06+sw:w-.06-sw;
  R.B(rail-.03,rail+.03,d-.1-n*.27,d-.1-n*.27+.06,0,1.05,shade(wood,.8),12);
  const cu=left?w-.06-.9:.06;
  R.B(cu,cu+.9,d-.4,d-.06,0,.8,shade(wood,1.05));R.B(cu+.15,cu+.75,d-.09,d-.06,1.1,1.75,rgb('b8c6cc'),12);
  R.B(cu+.11,cu+.79,d-.1,d-.085,1.06,1.79,rgb('8a6a3a'),12);
  // Coats on hooks along the side wall.
  for(let k=0;k<3;k++)R.B(left?w-.15:.06,left?w-.06:.15,d*.2+k*.28,d*.2+k*.28+.2,1.0,1.75,shade(pick(rand,fabrics),.8));
  pendant(R,w/2,d*.4,.4,.13,rgb('efe4c8'));
}

// ---- Shops ---------------------------------------------------------------------------------
const shopGoods={
  bakery:hex(['c99a5b','b9813f','d9b377','a56b34','e3cfa0','8c5a2c']),
  grocer:hex(['c9412f','d8862a','d9b23a','7d9a3c','4f7a3a','e3d9c2','8b3a5a','b9c9d0']),
  bar:hex(['3f5f3a','6b3a22','c9a646','20302a','8a2f2a','d9d6c8']),
  books:bookTones,
  fish:hex(['aab6bd','8f9da6','c9d2d6','d98f7a','e9eef0']),
};
// The stepped stand in a shop window from u0 to u1 with goods on it.
function display(R,rand,u0,u1,kind){
  const goods=shopGoods[kind]??shopGoods.grocer,wood=rgb('7a5a3c');
  R.B(u0,u1,.28,.95,0,.58,wood,12);R.B(u0,u1,.62,.95,.58,.82,shade(wood,.92),12);
  R.B(u0,u1,.26,.96,.58,.6,rgb('e6dccb'));R.B(u0,u1,.6,.96,.82,.84,rgb('e6dccb'));
  for(const [v,z] of [[.42,.6],[.78,.84]]){
    let u=u0+.08;
    while(u<u1-.2){
      const c=shade(pick(rand,goods),rand(.88,1.1));
      if(kind==='bakery'){
        // Loaves in a row, here and there a basket of rolls.
        if(rand(0,1)<.3){R.B(u,u+.34,v-.13,v+.13,z,z+.09,rgb('a8824f'));for(let k=0;k<5;k++)R.S(u+.06+.055*k,v+rand(-.06,.06),z+.12,.05,shade(c,rand(.9,1.1)));u+=.42}
        else{const l=rand(.24,.4);R.B(u,u+l,v-.07,v+.07,z,z+.1,c);R.B(u+.03,u+l-.03,v-.05,v+.05,z+.1,z+.125,shade(c,1.12));u+=l+.06}
      }else if(kind==='grocer'){
        // Crates of fruit, the fruit round and soft.
        R.B(u,u+.36,v-.13,v+.13,z,z+.12,shade(rgb('b08a5a'),rand(.85,1.1)));
        for(let k=0;k<8;k++)R.S(u+.06+.08*(k%4),v-.05+.1*Math.floor(k/4),z+.15+rand(0,.02),.048,shade(c,rand(.9,1.12)));
        u+=.42;
      }else if(kind==='fish'){
        R.B(u,u+.5,v-.14,v+.14,z,z+.05,rgb('e3ecef'));
        for(let k=0;k<3;k++)R.B(u+.05,u+.45,v-.11+.08*k,v-.07+.08*k,z+.05,z+.085,shade(c,rand(.9,1.1)));
        u+=.58;
      }else if(kind==='bar'){
        const b=rand(.07,.09);R.B(u,u+b,v-b/2,v+b/2,z,z+.24,c);R.B(u+b*.3,u+b*.7,v-b*.2,v+b*.2,z+.24,z+.33,shade(c,.8));u+=b+rand(.05,.16);
      }else{
        const l=rand(.16,.24);R.B(u,u+l,v-.02,v+.02,z,z+rand(.22,.3),c);u+=l+.04;
      }
    }
  }
}
function shop(R,rand,room){
  const kind=room.shop??'grocer',goods=shopGoods[kind]??shopGoods.grocer,w=R.w,d=R.d,paint=room.shopPaint??rgb('5a6b5c'),wood=pick(rand,woods);
  for(const o of room.openings??[])if(o.display)display(R,rand,o.a0-room.u0+.12,o.a1-room.u0-.12,kind);
  // The counter across the back half, a marble top, a till and a glass case.
  const cw=Math.min(w-1.6,3.2),a=rand(0,1)<.5?.5:w-.5-cw,cv=d-1.9;
  if(cw>1){
    R.B(a,a+cw,cv,cv+.6,0,.9,paint,12);R.B(a-.03,a+cw+.03,cv-.04,cv+.64,.9,.94,rgb('d9d5cc'),12);
    const n=Math.max(2,Math.round(cw/.7));
    for(let k=0;k<n;k++)R.B(a+cw*k/n+.06,a+cw*(k+1)/n-.06,cv-.012,cv,.1,.8,shade(paint,1.12));
    R.B(a+.15,a+.5,cv+.15,cv+.45,.94,1.16,rgb('3a3a3c'));R.B(a+.18,a+.47,cv+.1,cv+.16,1.02,1.2,rgb('8f9496'));
    if(kind==='bar'){
      // A coffee machine, a row of glasses and stools before the counter.
      R.B(a+cw-.75,a+cw-.15,cv+.12,cv+.5,.94,1.4,rgb('a9adb0'),12);R.B(a+cw-.7,a+cw-.2,cv+.1,cv+.12,1.05,1.3,rgb('3a3d40'));
      for(let k=0;k<Math.floor(cw/.7);k++){const u=a+.35+k*.7;R.B(u-.15,u+.15,cv-.5,cv-.2,.72,.76,wood,12);R.B(u-.02,u+.02,cv-.37,cv-.33,0,.72,rgb('2e3031'))}
    }else{
      R.B(a+cw-1.1,a+cw-.15,cv+.08,cv+.5,.94,1.3,rgb('c9d6da'),12);
      for(let k=0;k<5;k++)R.B(a+cw-1.05+k*.18,a+cw-.92+k*.18,cv+.14,cv+.42,.96,1.04+.03*(k%3),shade(pick(rand,goods),rand(.9,1.1)));
    }
  }
  shelves(R,rand,.15,w-.3,2.3,{wood:shade(paint,1.05),goods,rows:4,depth:.34,kind:kind==='books'?'books':kind==='bar'?'bottles':'tins',from:kind==='books'?.15:.75});
  if(kind==='bar'){
    // Small tables with chairs by the windows.
    for(let k=0;k<Math.floor(w/2.2);k++){
      const u=1.1+k*2.2;
      if(u>w-.9)break;
      table(R,u-.33,u+.33,1.25,1.91,.74,wood);chair(R,u-.62,1.58,-1,0,shade(wood,.85));chair(R,u+.62,1.58,1,0,shade(wood,.85));
    }
  }
  for(let k=0;k<Math.max(2,Math.round(w/2.2));k++)pendant(R,(k+.5)*w/Math.max(2,Math.round(w/2.2)),d*.42,.75,.19,kind==='bar'?rgb('c9b07a'):rgb('ece6d6'));
  // A board of prices on the back wall over the shelves.
  R.B(w/2-.6,w/2+.6,d-.09,d-.06,2.4,2.78,rgb('27302b'),12);
  for(let k=0;k<4;k++)R.B(w/2-.5,w/2-.5+rand(.4,.95),d-.095,d-.09,2.46+.075*k,2.48+.075*k,rgb('e3e0d2'));
}

const sets={living,bedroom,kitchen,hall,shop};
// Furnishes a room. kind: living, bedroom, kitchen, hall, shop or empty.
export function furnish(g,rand,room){
  const R=inRoom(g,room);
  if(R.w<1.6||R.d<2.2)return;
  (sets[room.kind]??(()=>{}))(R,rand,room);
}
// Curtains behind a window opening {a0,a1,z0,z1} of a room, by kind: 'side' two bunches
// drawn back, 'net' a half-height net, 'blind' a roller blind part way down, 'drawn'
// closed (nothing of the room shows).
export function curtains(g,rand,room,o,kind,colour){
  const v=room.v0+.05,code=room.glowCode??room.code,put=(u0,u1,v0,v1,z0,z1,c,layer=12)=>g.slab(u0,u1,v0,v1,z0,z1,c,{layer,material:code});
  const top=o.z1+.12,low=Math.max(room.z0+.02,o.z0-.12);
  // The rod.
  put(o.a0-.18,o.a1+.18,v+.05,v+.07,top+.02,top+.04,rgb('5a4634'),15);
  for(const u of [o.a0-.15,o.a1+.13])put(u,u+.02,room.v0,v+.07,top+.015,top+.045,rgb('5a4634'),15);
  if(kind==='side'||kind==='both'){
    for(const side of [-1,1])for(let k=0;k<3;k++){
      const u=side<0?o.a0-.1+k*.085:o.a1+.1-(k+1)*.085;
      put(u,u+.085,v+(k%2?.025:0),v+.03+(k%2?.025:0),low,top,shade(colour,.9+.09*(k%2)+rand(0,.05)));
    }
  }
  if(kind==='net'||kind==='both'){
    const z=o.z0+(o.z1-o.z0)*rand(.45,.6);
    put(o.a0-.02,o.a1+.02,v-.035,v-.027,Math.max(low,o.z0-.02),z,rgb('f3f0e8'));
    for(let u=o.a0+.1;u<o.a1-.05;u+=.17)put(u,u+.03,v-.041,v-.033,Math.max(low,o.z0-.02),z-.02,rgb('dedacf'),15);
    put(o.a0-.02,o.a1+.02,v-.045,v-.035,z-.012,z+.012,rgb('a89a7a'),15);
  }
  if(kind==='blind'){
    const z=o.z1-(o.z1-o.z0)*rand(.3,.65);
    put(o.a0+.0,o.a1-.0,v-.04,v-.03,z,o.z1+.04,colour);put(o.a0,o.a1,v-.05,v-.03,z-.03,z,shade(colour,.8),15);
  }
  if(kind==='drawn'){
    // One sheet for the far level, its folds near by.
    const n=Math.max(4,Math.round((o.a1-o.a0+.3)/.1)),glow=room.glowCode??code;
    g.slab(o.a0-.15,o.a1+.15,v+.02,v+.03,low,top,colour,{layer:8,material:glow});
    for(let k=0;k<n;k+=2){
      const u=o.a0-.15+(o.a1-o.a0+.3)*k/n;
      g.slab(u,u+(o.a1-o.a0+.3)/n,v-.005,v+.02,low,top,shade(colour,.9),{layer:12,material:glow});
    }
  }
}
export {roomCode};
