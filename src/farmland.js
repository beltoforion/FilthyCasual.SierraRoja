// The fields of Vega Dorada: a patchwork of crops around the farm road.
//
// Every field is filled with plant groups (instances of a few templates per
// crop) standing on tilled strips of soil. A template has three detail levels,
// in this order: a handful of soft masses that only show far away, the body of
// the plants for the middle distance, and fine detail that is dropped beyond 42 m.
import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';
import {inTown,smooth} from './regions.js';
import {M} from './materials.js';
import {mesaValley} from './mesa-habitat.js';
import {groveDensity} from './mediterranean-grove.js';
import {duneField} from './dunes.js';
import {cornBounds} from './cornfield.js';
import {finishSteps,due} from './engine/steps.js';

// rows: direction of the plant rows, as an angle from +X.
export const fields=[
  {label:'Sunflowers',crop:'sunflower',x0:296,x1:470,y0:128,y1:198,rows:0},
  {label:'Corn',crop:'corn',x0:cornBounds.west,x1:cornBounds.east,y0:cornBounds.south,y1:cornBounds.north,rows:0},
  {label:'Lavender',crop:'lavender',x0:-190,x1:-40,y0:-226,y1:-140,rows:.5},
  {label:'Wheat',crop:'wheat',x0:160,x1:292,y0:-96,y1:-12,rows:0},
  {label:'Vineyard',crop:'vine',x0:60,x1:246,y0:-196,y1:-106,rows:Math.PI/2},
  {label:'Cabbage',crop:'cabbage',x0:84,x1:200,y0:-332,y1:-206,rows:0},
  {label:'Hay meadow',crop:'hay',x0:206,x1:336,y0:-332,y1:-206,rows:.32},
  {label:'Barley',crop:'barley',x0:-104,x1:48,y0:-326,y1:-232,rows:-.22},
  {label:'Rye',crop:'rye',x0:226,x1:390,y0:206,y1:274,rows:.4},
  {label:'Rapeseed',crop:'rapeseed',x0:-360,x1:-206,y0:-262,y1:-158,rows:1.2},
  // The fields of the Cortijo del Romero in the heath (buildings/cortijo.js), walled in dry stone.
  {label:'Cortijo · Lavender',crop:'lavender',x0:-1990,x1:-1928,y0:-1009,y1:-963,rows:0,margin:3,farm:'Cortijo del Romero'},
  {label:'Cortijo · Wheat',crop:'wheat',x0:-1990,x1:-1928,y0:-1066,y1:-1018,rows:0,margin:3,farm:'Cortijo del Romero'},
];
export const fieldAt=(x,y)=>fields.find(f=>x>=f.x0&&x<=f.x1&&y>=f.y0&&y<=f.y1)??null;
// The fields with the open land round them (margin, 22 m unless the field says otherwise), where
// the open country grows nothing of its own.
export const inFarmland=(x,y)=>fields.some(f=>{const m=f.margin??22;return x>f.x0-m&&x<f.x1+m&&y>f.y0-m&&y<f.y1+m});

// Keep the working margin clear, then let wild ground and vegetation
// return gradually around the outside of the cultivated area.
export function farmCover(x,y){
  let nearest=36;
  for(const f of fields){
    const m=f.margin??22;
    const dx=Math.max(0,f.x0-x-m,x-f.x1-m),dy=Math.max(0,f.y0-y-m,y-f.y1-m);
    if(!dx&&!dy)return 1;
    if(dx<nearest&&dy<nearest)nearest=Math.min(nearest,Math.hypot(dx,dy));
  }
  return smooth(1-nearest/36);
}

// Footprint of one plant group: along the rows and across them, in metres.
const footprint={sunflower:[2.5,2.4],lavender:[2.6,2.8],wheat:[2.6,2.4],barley:[2.6,2.4],rye:[2.6,2.4],rapeseed:[2.6,2.4],
  vine:[3.0,2.4],cabbage:[2.75,2.8],hay:[2.6,2.4]};
const palette=list=>list.map(rgb);

// Collects a template level by level and tags each splat with its level.
function builder(seed){
  const cloud=new Cloud(600),rand=random(seed);
  let material=M.farStandIn,coarse=0,medium=0;
  return {rand,
    mass(x,y,z,sx,sy,sz,color,angle=0,opacity=.95,gx=0,gy=0){cloud.add(x,y,z,sx,sy,sz,color,angle,opacity,8,gx,gy,material)},
    stroke(a,b,width,color,opacity=.97,thickness=width,kind=material){cloud.stroke(a,b,width,color,opacity,kind,thickness)},
    body(){coarse=cloud.count;material=M.cornPlant},
    detail(){medium=cloud.count;material=M.nearFoliage},
    done(){return {cloud,coarse,medium,crop:true}}};
}

// Wheat, barley, rye and rapeseed: a closed stand of stalks with ears or blossom.
function grain(seed,{straw,ear,height,awns=0,weeds=false,tramline=false}){
  const b=builder(seed),{rand}=b,[along,across]=footprint.wheat;
  const open=y=>tramline&&Math.abs(Math.abs(y)-.62)<.21;
  for(let i=0;i<3;i++)for(let j=0;j<2;j++){
    b.mass((i-1)*.87,(j-.5)*1.2,height*.52,.50,.60,height*.40,shade(straw[(i+j)%straw.length],.93),0,.93);
  }
  for(let i=0;i<2;i++)b.mass((i-.5)*1.3,rand(-.2,.2),height*.93,.66,1.02,.085,ear[i],0,.80);
  b.body();
  for(let i=0;i<8;i++)for(let j=0;j<7;j++){
    const x=(i-3.5+rand(-.45,.45))*along/8,y=(j-3+rand(-.45,.45))*across/7;
    if(open(y))continue;
    const h=height*rand(.80,1.10),col=straw[Math.floor(rand(0,straw.length))];
    b.mass(x,y,h*.40,.15,.15,h*.36,shade(col,rand(.74,.92)),0,.90);
    // Two bundles of ears lean out of every tuft.
    for(let n=0;n<2;n++){
      const a=rand(0,TAU),r=rand(.05,.15),top=[x+.4*r*Math.cos(a),y+.4*r*Math.sin(a),h*.80];
      b.stroke(top,[x+r*Math.cos(a),y+r*Math.sin(a),h*1.02],.044,shade(ear[Math.floor(rand(0,ear.length))],rand(.90,1.10)),.90,.05);
    }
  }
  if(tramline)for(const side of [-1,1])b.mass(0,side*.62,.03,along*.47,.17,.03,rgb('7b6548'),0,.9);
  b.detail();
  const stalks=awns?96:166;
  for(let k=0;k<stalks;k++){
    const x=rand(-.5,.5)*along,y=rand(-.5,.5)*across;
    if(open(y))continue;
    const h=height*rand(.90,1.12),a=rand(0,TAU),lean=rand(.02,.10);
    const top=[x+lean*Math.cos(a),y+lean*Math.sin(a),h];
    const col=shade(straw[k%straw.length],rand(.92,1.12));
    b.stroke([x,y,h*.30],top,.0075,col);
    const nod=awns?.085:.05,tip=[top[0]+nod*Math.cos(a),top[1]+nod*Math.sin(a),h+(awns?.035:.075)];
    b.stroke(top,tip,.016,shade(ear[k%ear.length],rand(.95,1.14)),.97,.013);
    for(let n=0;n<awns;n++){
      const fan=a+(n-.5)*.7;
      b.stroke(tip,[tip[0]+.10*Math.cos(fan),tip[1]+.10*Math.sin(fan),tip[2]+.045],.004,shade(ear[0],1.16),.9);
    }
  }
  if(weeds)for(let k=0;k<7;k++){
    // Poppies and cornflowers reach just above the ears.
    const x=rand(-.5,.5)*along,y=rand(-.5,.5)*across,h=height*rand(.96,1.10),red=k%3!==2;
    if(open(y))continue;
    b.stroke([x,y,h*.5],[x+.02,y,h],.005,rgb('5f7a3c'));
    b.mass(x+.02,y,h+.02,red?.042:.026,red?.042:.026,.02,rgb(red?'d2361f':'3f5fc4'),0,.97);
    if(red)b.mass(x+.02,y,h+.035,.012,.012,.008,rgb('2a1c1c'),0,.97);
  }
  return b.done();
}

// Sunflowers in three rows; the heads look towards `face` (an angle from the row direction).
function sunflowers(seed,face){
  const b=builder(seed),{rand}=b,plants=[];
  const green=palette(['4f6d2f','5c7c36','6b8a3e']),petal=palette(['f2c21c','f7d23a','e9ad12']),core=rgb('4a2f16');
  const fx=Math.cos(face),fy=Math.sin(face),tx=-fy,ty=fx;
  for(let row=0;row<3;row++)for(let k=0;k<5;k++){
    plants.push({x:(k-2+rand(-.12,.12))*.5,y:(row-1+rand(-.06,.06))*.8,h:rand(1.45,1.86),turn:rand(-.22,.22)});
  }
  for(let row=0;row<3;row++){
    for(const side of [-1,1])b.mass(side*.62,(row-1)*.8,.82,.50,.24,.50,green[(row+1)%3],0,.92);
    b.mass(fx*.07,(row-1)*.8+fy*.07,1.62,1.02,.20,.15,petal[row],0,.88);
  }
  b.body();
  for(const p of plants){
    const head=[p.x+fx*.05,p.y+fy*.05,p.h];
    b.stroke([p.x,p.y,0],[p.x+fx*.03,p.y+fy*.03,p.h-.04],.021,shade(green[0],rand(.9,1.1)));
    for(let n=0;n<3;n++){
      const a=n*2.4+p.turn*6,z=p.h*(.30+.22*n);
      b.mass(p.x+.14*Math.cos(a),p.y+.14*Math.sin(a),z,.15,.11,.035,shade(green[n],rand(.88,1.1)),a,.94,-.3*Math.cos(a),-.3*Math.sin(a));
    }
    b.mass(...head,.024,.165,.165,petal[Math.floor(rand(0,3))],face+p.turn,.95);
    b.mass(head[0]+fx*.022,head[1]+fy*.022,head[2],.022,.082,.082,core,face+p.turn,.97);
    p.head=head;
  }
  b.detail();
  for(const p of plants){
    const [hx,hy,hz]=p.head,c=Math.cos(p.turn),s=Math.sin(p.turn);
    const ux=tx*c-ty*s,uy=tx*s+ty*c,ox=(fx*c-fy*s)*.03,oy=(fx*s+fy*c)*.03;
    for(let n=0;n<12;n++){
      const t=n*TAU/12+rand(-.1,.1),r1=.085,r2=rand(.19,.23),cu=Math.cos(t),sz=Math.sin(t);
      b.stroke([hx+ox+ux*cu*r1,hy+oy+uy*cu*r1,hz+sz*r1],[hx+ox+ux*cu*r2,hy+oy+uy*cu*r2,hz+sz*r2],
        .026,shade(petal[n%3],rand(.94,1.10)),.96,.008);
    }
    for(let n=0;n<4;n++){
      const a=n*2.4+p.turn*6+1.2,z=p.h*(.24+.17*n),len=rand(.20,.27);
      const root=[p.x,p.y,z],tip=[p.x+len*Math.cos(a),p.y+len*Math.sin(a),z-.07];
      b.stroke(root,tip,.062,shade(green[(n+1)%3],rand(.95,1.16)),.96,.010);
    }
    b.mass(hx+fx*.036,hy+fy*.036,hz,.012,.045,.045,rgb('6b4a22'),face+p.turn,.97);
  }
  return b.done();
}

// Two rows of lavender mounds.
function lavender(seed){
  const b=builder(seed),{rand}=b,mounds=[];
  const bloom=palette(['7a5db2','8a6dc4','6b4f9f','9a83cf']),leaf=palette(['879874','7a8b69']);
  for(let row=0;row<2;row++)for(let k=0;k<4;k++)mounds.push({x:(k-1.5+rand(-.08,.08))*.65,y:(row-.5)*1.4+rand(-.05,.05),r:rand(.27,.33)});
  for(let row=0;row<2;row++){
    b.mass(0,(row-.5)*1.4,.15,1.15,.31,.13,leaf[row],0,.92);
    for(const side of [-1,1])b.mass(side*.62,(row-.5)*1.4,.40,.56,.33,.17,bloom[row+(side>0?2:0)],0,.90);
  }
  b.body();
  for(const m of mounds){
    b.mass(m.x,m.y,.17,m.r*.92,m.r*.92,.15,shade(leaf[0],rand(.9,1.08)),0,.95);
    for(let n=0;n<10;n++){
      const a=n*2.4+rand(-.2,.2),r=m.r*Math.sqrt((n+.5)/10)*.95,z=.30+.20*(1-r/m.r);
      b.mass(m.x+r*Math.cos(a),m.y+r*Math.sin(a),z,.05,.05,.095,shade(bloom[n%4],rand(.9,1.12)),0,.93);
    }
  }
  b.detail();
  for(const m of mounds)for(let n=0;n<22;n++){
    const a=n*2.4+rand(-.3,.3),r=m.r*Math.sqrt((n+.5)/22),out=.5+r/m.r;
    const root=[m.x+r*Math.cos(a)*.8,m.y+r*Math.sin(a)*.8,.22],len=rand(.24,.36);
    const mid=[root[0]+out*.07*Math.cos(a),root[1]+out*.07*Math.sin(a),root[2]+len*.62];
    const tip=[root[0]+out*.11*Math.cos(a),root[1]+out*.11*Math.sin(a),root[2]+len];
    b.stroke(root,mid,.0055,shade(leaf[n%2],1.05));
    b.stroke(mid,tip,.015,shade(bloom[n%4],rand(.92,1.16)),.97,.012);
  }
  return b.done();
}

// One stretch of a trellised vine row: a post, three wires and two vines.
function vines(seed){
  const b=builder(seed),{rand}=b;
  const leafs=palette(['4f7a33','5d8a3a','6f9a40','88a445']),wood=rgb('5b4634'),grape=palette(['4b2a5e','5c3572','3c2450']);
  const stocks=[-.75,.75].map(x=>({x:x+rand(-.08,.08),leaves:[],grapes:[]}));
  for(const side of [-1,1])b.mass(side*.74,0,1.22,.66,.27,.42,leafs[side>0?1:0],0,.92);
  b.mass(0,0,.55,1.2,.10,.30,shade(wood,1.1),0,.55);
  b.body();
  // The post is five short pieces: one long Gaussian would fade out far beyond
  // its ends and, seen from close by, rise into the sky.
  for(let k=0;k<5;k++)b.stroke([-1.5,0,k*.356],[-1.5,0,(k+1)*.356-.04*(k===4)],.043,shade(wood,1.25));
  for(const z of [.92,1.36,1.74])b.stroke([-1.5,0,z],[1.5,0,z],.006,rgb('8d8f8a'),.9);
  for(const v of stocks){
    const knee=[v.x+rand(-.05,.05),rand(-.04,.04),.48];
    b.stroke([v.x,0,0],knee,.034,wood);
    b.stroke(knee,[v.x,0,.92],.028,shade(wood,.9));
    for(const side of [-1,1])b.stroke([v.x,0,.92],[v.x+side*.66,0,.94],.018,shade(wood,1.05));
    for(let n=0;n<20;n++){
      const p=[v.x+rand(-.74,.74),rand(-.21,.21),rand(.88,1.78)];
      v.leaves.push(p);
      b.mass(...p,.135,.11,.055,shade(leafs[n%4],rand(.86,1.10)),rand(0,TAU),.93,rand(-.5,.5),rand(-.5,.5));
    }
    for(let n=0;n<3;n++){
      const g=[v.x+(n-1)*.36+rand(-.08,.08),rand(-.10,.10),rand(.76,.90)];
      v.grapes.push(g);
      b.mass(...g,.046,.046,.075,grape[n],0,.96);
    }
  }
  b.detail();
  for(const v of stocks){
    for(let n=0;n<52;n++){
      const base=v.leaves[n%v.leaves.length],a=rand(0,TAU);
      const p=[base[0]+rand(-.13,.13),base[1]+rand(-.10,.10),base[2]+rand(-.10,.10)];
      b.mass(...p,rand(.050,.070),rand(.045,.060),.011,shade(leafs[(n*3)%4],rand(.92,1.22)),a,.96,rand(-.9,.9),rand(-.9,.9));
    }
    for(const g of v.grapes)for(let n=0;n<9;n++){
      const t=n/9,a=n*2.4;
      b.mass(g[0]+.032*(1-t)*Math.cos(a),g[1]+.032*(1-t)*Math.sin(a),g[2]+.06-.13*t,.015,.015,.015,shade(grape[n%3],rand(.9,1.35)),0,.97);
    }
    for(let n=0;n<6;n++){
      const from=[v.x+rand(-.6,.6),rand(-.05,.05),1.70],a=rand(0,TAU);
      b.stroke(from,[from[0]+.16*Math.cos(a),from[1]+.16*Math.sin(a),from[2]+rand(.12,.30)],.006,shade(leafs[3],1.1));
    }
  }
  return b.done();
}

// Four rows of cabbage heads; `red` gives a block of red cabbage.
function cabbages(seed,red){
  const b=builder(seed),{rand}=b,heads=[];
  const outer=palette(red?['5d4763','6c5272','7a5f80']:['557f63','648f70','74a07e']);
  const heart=rgb(red?'8b5f8f':'a8c89a'),rib=rgb(red?'c9a9cc':'d3e3c6');
  for(let row=0;row<4;row++)for(let k=0;k<5;k++){
    heads.push({x:(k-2+rand(-.10,.10))*.55,y:(row-1.5+rand(-.06,.06))*.7,r:rand(.20,.26)});
  }
  for(let row=0;row<4;row++)b.mass(rand(-.1,.1),(row-1.5)*.7,.13,1.20,.23,.10,outer[row%3],0,.92);
  b.body();
  for(const h of heads){
    b.mass(h.x,h.y,.09,h.r,h.r,.055,shade(outer[0],rand(.86,1.04)),0,.95);
    b.mass(h.x,h.y,.17,h.r*.50,h.r*.50,.095,shade(heart,rand(.92,1.08)),0,.96);
  }
  b.detail();
  for(const h of heads)for(let n=0;n<7;n++){
    const a=n*TAU/7+rand(-.2,.2),r=h.r*.72,cx=Math.cos(a),cy=Math.sin(a);
    const p=[h.x+r*cx,h.y+r*cy,.13];
    b.mass(...p,h.r*.50,h.r*.40,.014,shade(outer[n%3],rand(.95,1.22)),a,.96,.55*cx,.55*cy);
    b.stroke([h.x+.25*r*cx,h.y+.25*r*cy,.10],[h.x+1.35*r*cx,h.y+1.35*r*cy,.20],.0065,rib,.95);
  }
  return b.done();
}

// Mown stubble with a little loose straw.
function stubble(seed){
  const b=builder(seed),{rand}=b,[along,across]=footprint.hay;
  const straw=palette(['c9b06a','d8c17c','b99d58','e2cf90']);
  for(let i=0;i<2;i++)for(let j=0;j<2;j++)b.mass((i-.5)*1.3,(j-.5)*1.2,.07,.62,.57,.06,straw[i+2*j],0,.9);
  b.body();
  for(let j=0;j<6;j++)for(let i=0;i<9;i++){
    b.mass((i-4+rand(-.3,.3))*along/9,(j-2.5)*across/6+rand(-.04,.04),.07,.085,.05,.065,shade(straw[(i+j)%4],rand(.82,1.06)),0,.93);
  }
  b.detail();
  for(let k=0;k<150;k++){
    const j=k%6,x=rand(-.5,.5)*along,y=(j-2.5)*across/6+rand(-.07,.07),a=rand(0,TAU),h=rand(.10,.19);
    b.stroke([x,y,0],[x+.03*Math.cos(a),y+.03*Math.sin(a),h],.008,shade(straw[k%4],rand(.9,1.15)));
  }
  for(let k=0;k<26;k++){
    const x=rand(-.5,.5)*along,y=rand(-.5,.5)*across,a=rand(0,TAU),len=rand(.12,.26);
    b.stroke([x,y,.025],[x+len*Math.cos(a),y+len*Math.sin(a),.035],.007,shade(straw[3],rand(.95,1.18)),.97,.007,M.looseStraw);
  }
  return b.done();
}

// A round straw bale lying on its side, its axis along the local X.
function bale(seed){
  const b=builder(seed),{rand}=b,radius=.68,half=.62;
  const straw=palette(['c7a85a','d6b96c','b89648','e0c880']);
  b.mass(0,0,radius,half*.92,radius*.86,radius*.86,straw[0],0,.95);
  b.mass(0,.05,radius*1.28,half*.8,radius*.55,radius*.38,straw[3],0,.8);
  b.body();
  b.mass(0,0,radius,half*.80,radius*.74,radius*.74,shade(straw[2],.9),0,.97);
  for(let n=0;n<16;n++){
    const a=n*TAU/16,y=radius*.93*Math.cos(a),z=radius+radius*.93*Math.sin(a);
    b.mass(0,y,z,half*.86,.115,.115,shade(straw[n%4],(.80+.26*Math.max(0,Math.sin(a)))*rand(.94,1.06)),0,.96);
  }
  for(const side of [-1,1]){
    b.mass(side*half,0,radius,.03,radius*.84,radius*.84,shade(straw[1],.92),0,.96);
    b.mass(side*(half+.01),0,radius,.02,radius*.34,radius*.34,shade(straw[2],.78),0,.9);
  }
  b.detail();
  for(let k=0;k<120;k++){
    const a=rand(0,TAU),x=rand(-half,half)*.95,r=radius*1.0,len=rand(.10,.22);
    const p=q=>[x+rand(-.03,.03),r*Math.cos(q),radius+r*Math.sin(q)];
    b.stroke(p(a),p(a+len/r),.009,shade(straw[k%4],(.84+.30*Math.max(0,Math.sin(a)))*rand(.9,1.12)),.96,.006);
  }
  for(const side of [-1,1])for(let k=0;k<26;k++){
    const r=radius*Math.sqrt((k+.5)/26)*.92,a=k*2.4,len=.5;
    b.stroke([side*(half+.035),r*Math.cos(a),radius+r*Math.sin(a)],[side*(half+.036),r*Math.cos(a+len),radius+r*Math.sin(a+len)],
      .010,shade(straw[k%4],rand(.82,1.12)),.95,.006);
  }
  return b.done();
}

// All templates, by crop. Sunflower heads face east-south-east in the world.
export function cropTemplates(){
  const gold={straw:palette(['c39b45','cfa850','b58c3a','d8b862']),ear:palette(['dcb85c','e6c770','d1a84a']),height:.96};
  const green={straw:palette(['a3a455','b3b162','8f984a','bdb86c']),ear:palette(['c4c078','d2cc8a','b3b065']),height:.88,awns:2};
  const pale={straw:palette(['b9b27a','c6bf8a','a8a26c','d2cc9c']),ear:palette(['cfc89a','dcd6ac','beb787']),height:1.26};
  const rape={straw:palette(['6f8f3a','7d9c42','5f7f33','88a548']),ear:palette(['e8d22a','f0dc3c','dcc61e']),height:1.18};
  const sunFace=-.35-fields.find(f=>f.crop==='sunflower').rows;
  return {
    wheat:[grain(11,gold),grain(12,{...gold,weeds:true}),grain(13,{...gold,tramline:true})],
    barley:[grain(21,green),grain(22,green),grain(23,{...green,tramline:true})],
    rye:[grain(31,pale),grain(32,{...pale,weeds:true}),grain(33,{...pale,tramline:true})],
    rapeseed:[grain(35,rape),grain(36,rape),grain(37,{...rape,tramline:true})],
    sunflower:[sunflowers(41,sunFace),sunflowers(42,sunFace),sunflowers(43,sunFace)],
    lavender:[lavender(51),lavender(52),lavender(53)],
    vine:[vines(61),vines(62),vines(63)],
    cabbage:[cabbages(71,false),cabbages(72,false),cabbages(73,true)],
    hay:[stubble(81),stubble(82)],
    bale:[bale(91),bale(92)],
  };
}

// Soil and the colour a field keeps when its plants are too far away to draw.
const ground={
  wheat:['b3924a','a8873f'],barley:['979a52','8b8f49'],rye:['aba672','9f9a66'],rapeseed:['a9a436','8f9a3a'],sunflower:['6f7a3c','7a6247'],
  lavender:['75649a','8a7256'],vine:['86705a','7c8a4c'],cabbage:['5f7f63','7a644a'],hay:['c2aa68','b79f5c']};

export function addFarmland(...args){return finishSteps(addFarmlandSteps(...args))}
export function* addFarmlandSteps(land,route,height){
  const forest=land.forest,templates=cropTemplates(),first={};
  for(const [crop,list] of Object.entries(templates)){if(due())yield;first[crop]=forest.models.length;forest.models.push(...list)}
  // Wild shrubs and stones planted earlier make way for the crops.
  const planted=f=>f&&f.crop!=='corn',wild=forest.understory;
  let kept=0;
  for(const t of wild){if(due())yield;if(!planted(fieldAt(t.x,t.y)))wild[kept++]=t;}
  wild.length=kept;
  const trunks=new Map();
  for(const t of forest.trees??[]){if(due())yield;
    const key=Math.floor(t.x/8)+','+Math.floor(t.y/8);
    if(!trunks.has(key))trunks.set(key,[]);
    trunks.get(key).push(t);
  }
  const shaded=(x,y)=>{
    const ix=Math.floor(x/8),iy=Math.floor(y/8);
    for(let j=iy-1;j<=iy+1;j++)for(let i=ix-1;i<=ix+1;i++)for(const t of trunks.get(i+','+j)??[])if(Math.hypot(t.x-x,t.y-y)<2.6)return true;
    return false;
  };
  for(const [n,field] of fields.entries()){if(due())yield;
    if(!footprint[field.crop])continue;
    const rand=random(0x51f0+n*7919),[along,across]=footprint[field.crop];
    const c=Math.cos(field.rows),s=Math.sin(field.rows),cx=(field.x0+field.x1)/2,cy=(field.y0+field.y1)/2;
    const reach=Math.hypot(field.x1-field.x0,field.y1-field.y0)/2;
    const colours=ground[field.crop].map(rgb),cereal=['wheat','barley','rye','rapeseed'].includes(field.crop);
    // A field is sown together. Each template covers several square metres.
    const sowing={age:.28+.42*((n*.618034)%1),period:3200+900*((n*.382)%1),maturity:.18};
    const lanes=Math.ceil(reach/across),steps=Math.ceil(reach/along);
    for(let j=-lanes;j<=lanes;j++){if(due())yield;for(let i=-steps;i<=steps;i++){if(due())yield;
      const u=(i+.5)*along,v=(j+.5)*across,x=cx+u*c-v*s,y=cy+u*s+v*c;
      const edge=Math.min(x-field.x0,field.x1-x,y-field.y0,field.y1-y);
      // Fields end where roads, the town, the red desert valley, groves and dunes begin.
      if(edge<1.3||inTown(x,y)||route.pavementDistance(x,y)<=0)continue;
      if(mesaValley(x,y)>.08||groveDensity(x,y)>.15||duneField(x,y)>.05||(route.talus?.rise(x,y)??0)>.3)continue;
      const z=height(x,y),gx=height(x+.5,y)-height(x-.5,y),gy=height(x,y+.5)-height(x,y-.5);
      if(Math.hypot(gx,gy)>.34||shaded(x,y))continue;
      const grade=128+Math.round(clamp(gx,-1.27,1.27)*100)+256*(128+Math.round(clamp(gy,-1.27,1.27)*100));
      // Two strips of ground per group: under the plants and between the rows.
      for(let k=0;k<2;k++){
        const w=(k-.5)*across*.5,px=x-w*s,py=y+w*c;
        land.add(px,py,z+w*(gy*c-gx*s)+.035,along*.58,across*.27,.05,shade(colours[cereal?0:k],rand(.86,1.06)),field.rows,.94,3,gx,gy);
      }
      let variant=Math.floor(rand(0,2)),bare=false;
      if(cereal&&(j%9+9)%9===4)variant=2;
      if(field.crop==='cabbage')variant=(Math.floor((j+400)/5)%3===2)?2:variant;
      if(field.crop==='sunflower'||field.crop==='lavender'||field.crop==='vine')variant=Math.floor(rand(0,3));
      if(field.crop==='hay'&&rand(0,1)<.018){
        // A bale stands on the stubble and can be hit.
        const a=field.rows+Math.PI/2+rand(-.3,.3),key=Math.floor(x/20)+','+Math.floor(y/20);
        forest.understory.push({model:first.bale+Math.floor(rand(0,2)),x,y,z:z-.03,scale:rand(.94,1.06),
          c:Math.cos(a),s:Math.sin(a),tint:rand(.92,1.06),grade:128+256*128});
        if(!route.obstacles.has(key))route.obstacles.set(key,[]);
        route.obstacles.get(key).push({x,y,r:.78,bottom:z-.03,top:z-.03+1.36*forest.understory.at(-1).scale});
        bare=true;
      }
      if(bare)continue;
      const flip=field.crop==='sunflower'||rand(0,1)<.5?0:Math.PI,a=field.rows+flip+(field.crop==='vine'?0:rand(-.04,.04));
      const scale=(.84+.16*clamp(edge/3.5,0,1))*rand(.93,1.06);
      // A negative tint lets a car bend the plants over (see trackBend).
      const tint=-rand(.90,1.08);
      forest.understory.push({model:first[field.crop]+variant,sowing,x,y,z:z-.02,scale,c:Math.cos(a),s:Math.sin(a),tint,grade});
    }}
  }
}
