// A town house from a description (README "Häuser bauen"): buildHouse(cloud,spec,env) builds
// it from the parts of kit.js and furnishes it with rooms.js.
//
// spec: {id, at:[x,y] (its left front corner as seen from the street), angle (the direction
//   along its front, left to right), width, depth, seed, bays (number of bays of the front),
//   colours:{wall,trim,stone,frame,shutter,door,iron,tile,shop}, style:{...}, roof:{...},
//   floors:[{h, bays:[kind | {kind,span,...}], balcony:{...}}], left/right:{open} or {eaves}}
// Bay kinds on the ground floor: door, gate, shop, shopdoor, window, arch, passage, blind;
// above: window, tall, french, small, loggia, blind.
// env: {height(x,y), obstacle(x,y,r,top,bottom), shelters (route.rainShelters), lamps (lit windows
//   for the pavement light, window-light.js)}.
// Returns a record of the house: its box on the land, levels, rooms and counts.
import {rgb,shade,random} from '../cloud.js';
import {isBox} from '../engine/splat-format.js';
import {makeFrame,pierce,windowUnit,shutters,doorUnit,gateUnit,shopWindow,shopDoor,fascia,awning,balcony,railing,archHead,roofPlane,
  ridge,gable,chimney,cornice,gutter,quoins,wallLamp,pot,flowerBox,lettering,textWidth,aerial,streetPlate,utilities,
  FAR,NEAR,CLOSE,PLASTER,STONE,FLAGS,wallThick} from './kit.js';
import {roomShell,furnish,curtains} from './rooms.js';
import {roomCode,SURFACE} from './house-shader.js';

const T=wallThick;
const curtainTones=['efe9dc','e6d9c0','d9c2a8','c9d3d0','e3c9c0','d6d9b8','b9c7b0'].map(rgb);
const washTones=['f1eee6','e9e4d6','a9c1d6','d9a39a','c9d6b0','e6d08a','8fa9c2'];

// The opening a bay kind cuts into a storey h high: its width, sill and head above the
// storey's floor (top: where the wall closes again), and whether a room shows behind it.
function openingOf(kind,span,h,level){
  if(level===0)switch(kind){
    case 'door':return {w:1.24,z0:0,z1:2.3,top:h>=3.3?2.86:2.3,room:'hall',through:true};
    case 'gate':return {w:Math.min(2.5,span-.5),z0:0,z1:2.7,top:2.7};
    case 'shop':return {w:span-.42,z0:0,z1:h-.74,top:h-.74,room:'shop',through:true,display:true};
    case 'shopdoor':return {w:Math.min(1.25,span-.4),z0:0,z1:h-.74,top:h-.74,room:'shop',through:true};
    case 'window':return {w:1.1,z0:1,z1:Math.min(2.55,h-.6),room:'home',through:true};
    case 'arch':return {w:span-.72,z0:0,z1:2.15,rise:.5,top:2.65,arch:true};
    case 'passage':return {w:Math.min(3,span-.5),z0:0,z1:2.5,rise:.42,top:2.92,arch:true,passage:true};
    default:return {};
  }
  switch(kind){
    case 'window':return {w:1.06,z0:.9,z1:Math.min(2.42,h-.5),room:'home',through:true};
    case 'tall':return {w:1.06,z0:.5,z1:Math.min(2.45,h-.45),room:'home',through:true};
    case 'french':return {w:1.14,z0:0,z1:Math.min(2.5,h-.42),room:'home',through:true,door:true};
    case 'small':return {w:.9,z0:1.05,z1:Math.min(1.95,h-.4),room:'home',through:true};
    case 'loggia':return {w:span,z0:.96,z1:h-.36,loggia:true};
    default:return {};
  }
}

export function buildHouse(cloud,spec,env){
  const first=cloud.count,rand=random(spec.seed??7),W=spec.width,D=spec.depth,S=spec.style??{},C={};
  for(const [k,v] of Object.entries(spec.colours))C[k]=typeof v==='string'?rgb(v):v;
  C.trim??=rgb('efe8d8');C.stone??=rgb('a9a195');C.frame??=rgb('ece8dc');C.iron??=rgb('2b2e30');C.tile??=rgb('b9694a');C.door??=rgb('6a4a30');C.shutter??=rgb('4d7a63');
  const flat=makeFrame(cloud,spec.at,spec.angle,0),groundAt=(u,v)=>{const p=flat.P(u,v,0);return env.height(p[0],p[1])};
  const along=[0,.2,.4,.6,.8,1].map(t=>groundAt(t*W,-.5));
  // The ground floor lies a step above the highest pavement before the house.
  const base=spec.base??Math.max(...along)+.12,f=makeFrame(cloud,spec.at,spec.angle,base);
  const pave=u=>groundAt(u,-.5)-base;
  const low=Math.min(...along,groundAt(0,D),groundAt(W,D))-base,foot=low-.35;
  const floors=spec.floors,n=floors.length,zf=[0];
  for(const s of floors)zf.push(zf.at(-1)+s.h);
  const E=zf[n],bays=spec.bays,m=spec.margin??(S.quoins?.62:.46),bw=(W-2*m)/bays;
  const record={id:spec.id,base,eaves:base+E,width:W,depth:D,rooms:[],openings:[],lit:0,at:spec.at,angle:spec.angle};
  const leftOpen=!!spec.left?.open,rightOpen=!!spec.right?.open;

  // ---- The bays of every storey ------------------------------------------------------
  function layout(k,list=floors[k].bays){
    const out=[];let i=0;
    for(const e of list){
      const o=typeof e==='string'?{kind:e}:{...e},span=o.span??1,ua=m+i*bw,ub=m+(i+span)*bw;
      i+=span;
      Object.assign(o,{bay:i-span,span,ua,ub,uc:(ua+ub)/2,level:k},openingOf(o.kind,ub-ua,floors[k].h,k));
      if(o.w){o.a0=o.uc-o.w/2;o.a1=o.uc+o.w/2;o.top??=o.z1}
      out.push(o);
    }
    if(i!==bays)throw Error(`${spec.id}: Geschoss ${k} hat ${i} statt ${bays} Achsen`);
    return out;
  }
  const lay=floors.map((_,k)=>layout(k));
  const arcade=floors[0].arcade??null,inner=arcade?layout(0,arcade.inner):null;
  const passage=lay[0].find(o=>o.passage)??null;
  // Where the car can drive through the house: the passage's two ends on the land.
  if(passage)record.passage=[f.P(passage.a0,0,0),f.P(passage.a1,0,0),f.P(passage.a0,D,0),f.P(passage.a1,D,0)].map(p=>p.slice(0,2));

  // ---- Walls -------------------------------------------------------------------------
  const wallOf=k=>k===0&&C.base?C.base:C.wall;
  // The wall of storey k along the face g (u from 0 to `length`), pierced by its openings.
  function storeyWall(g,k,L,length,thick=T,colour=wallOf(k)){
    const open=L.filter(o=>o.w).map(o=>({a0:o.a0,a1:o.a1,z0:o.z0<=.001&&k===0?foot:zf[k]+o.z0,z1:zf[k]+o.top}));
    pierce(0,length,k?zf[k]:foot,zf[k+1],open,(a0,a1,z0,z1)=>{
      // No piece longer than some nine metres.
      const parts=Math.ceil((a1-a0)/9);
      for(let p=0;p<parts;p++)g.slab(a0+(a1-a0)*p/parts,a0+(a1-a0)*(p+1)/parts,0,thick,z0,z1,colour,PLASTER);
    });
  }
  for(let k=0;k<n;k++)storeyWall(f,k,lay[k],W,arcade&&k===0?.5:T);

  // ---- Rooms -------------------------------------------------------------------------
  const roomDepth=k=>Math.min(D-T-.8,floors[k].roomDepth??(k===0?5.2:4.5));
  const u0In=T,u1In=W-T;
  function makeRooms(k,L,v0){
    const rooms=[];let cur=null,prevEnd=u0In;
    for(const o of L){
      const kind=o.passage||o.kind==='gate'||o.loggia?'none':o.room==='hall'?'hall':o.room==='shop'?'shop':'home';
      // A passage takes its own strip between its two walls; the rooms beside it end there.
      const a=o.passage?o.a0-.2:prevEnd,b=o.passage?o.a1+.2:o.ub;
      if(o.passage&&cur)cur.u1=a;
      const fresh=!cur||kind==='none'||cur.kind==='none'||kind!==cur.kind||(kind==='home'&&cur.span>=(floors[k].roomSpan??2)&&rand(0,1)<.8)||(kind==='home'&&rand(0,1)<.3);
      if(fresh){cur={kind,u0:a,u1:b,span:0,openings:[],level:k};rooms.push(cur)}
      cur.u1=b;cur.span+=o.span;prevEnd=b;
      if(o.through)cur.openings.push(o);
    }
    if(rooms.at(-1).kind!=='none')rooms.at(-1).u1=u1In;
    for(const r of rooms){
      if(r.kind==='none')continue;
      const home=r.kind==='home';
      if(home)r.kind=['living','bedroom','kitchen','living','bedroom'][Math.floor(rand(0,4.99))];
      const lit=r.kind==='shop'?(spec.shop?.lit??rand(0,1)<.7):r.kind==='hall'?rand(0,1)<.35:rand(0,1)<(floors[k].lit??.55);
      const tone=r.kind==='shop'?(spec.shop?.tone??(rand(0,1)<.5?1:2)):rand(0,1)<.12?3:rand(0,1)<.55?0:1;
      const open=r.kind==='shop';
      Object.assign(r,{v0,v1:v0+roomDepth(k),z0:zf[k],z1:zf[k+1]-.23,lit,tone,code:roomCode({tone,lit,open}),lampCode:roomCode({tone,lit,lamp:true}),
        glowCode:roomCode({tone,lit,glow:true}),beams:S.beams??rand(0,1)<.5,shop:spec.shop?.kind,shopPaint:C.shop});
      roomShell(f,rand,r);furnish(f,rand,r);
      record.rooms.push(r);
    }
    return rooms;
  }
  const roomsOf=[];
  for(let k=0;k<n;k++){
    roomsOf[k]=makeRooms(k,arcade&&k===0?inner:lay[k],arcade&&k===0?arcade.depth+.3:T);
    // The slab under each upper storey: it is the heap's largest piece when the house falls.
    if(k){
      const parts=Math.ceil(W/9),deep=T+Math.max(roomDepth(k),roomDepth(k-1));
      for(let p=0;p<parts;p++)f.slab(u0In+(u1In-u0In)*p/parts,u0In+(u1In-u0In)*(p+1)/parts,T,deep,zf[k]-.2,zf[k]-.02,rgb('b9b2a4'),{layer:8,material:roomCode()});
    }
  }
  const roomAt=(k,u)=>roomsOf[k].find(r=>u>=r.u0&&u<=r.u1&&r.kind!=='none');

  // ---- What fills the openings -------------------------------------------------------
  const surround=S.surround==='band'?{colour:C.trim,width:S.bandWidth??.13}:null;
  const lintel=S.surround==='lintel'?{colour:C.stone}:null;
  // A lit window on the lower two storeys lights the pavement before it.
  function shine(g,o,room,z0,z1,strength=1){
    record.openings.push({a0:o.a0,a1:o.a1,z0,z1,level:o.level,lit:!!room?.lit,room:record.rooms.indexOf(room)});
    if(!room?.lit||o.level>1||g!==f)return;
    record.lit++;
    const [x,y]=f.P(o.uc,0,0),groundHere=base+pave(o.uc);
    env.lamps?.push({x,y,nx:-f.V[0],ny:-f.V[1],ground:groundHere,source:base+(z0+z1)/2-groundHere,half:(o.a1-o.a0)/2,
      brightness:strength*(room.kind==='shop'?1.15:.8),cool:room.tone>=2?.85:room.tone===1?.35:.05});
  }
  function fillWindow(g,o,k,room){
    const z0=zf[k]+o.z0+(o.door?.03:0),z1=zf[k]+o.z1,upper=k>0;
    // Shutters: most stand open, some are closed for good, some hang half way.
    let state=null,shut=false;
    if(S.shutters!==false&&(upper||S.groundShutters)){
      const r=rand(0,1);
      shut=r<(floors[k].shut??.12);
      state=shut?{left:1,right:1}:r<.24?{left:rand(.08,.3),right:0}:r<.32?{left:0,right:rand(.1,.45)}:r<.4?{left:1,right:0}:{left:0,right:0};
    }
    windowUnit(g,rand,{u0:o.a0,u1:o.a1,z0,z1,frame:C.frame,bars:o.kind==='small'?1:o.door?3:2,door:o.door,
      sill:o.door?null:C.sill??C.stone,surround,lintel,shutters:state&&{colour:C.shutter,...state},
      pane:room&&!shut?null:rgb('20262a'),material:room?roomCode({tone:room.tone,lit:room.lit&&!shut,glow:true}):0,
      box:!o.door&&upper&&!shut&&rand(0,1)<(S.flowers??.3)?{colour:rand(0,1)<.5?rgb('b56a48'):shade(C.shutter,.9)}:null,
      grille:!upper&&!state&&g===f&&rand(0,1)<(S.grilles??.6)?{iron:C.iron}:null});
    if(!room||shut)return;
    shine(g,o,room,z0,z1);
    const r=rand(0,1),kind=r<.34?'side':r<.52?'net':r<.68?'both':r<.8?'blind':r<.88?'drawn':'none';
    if(kind!=='none')curtains(g,rand,room,{a0:o.a0,a1:o.a1,z0,z1},kind,shade(curtainTones[Math.floor(rand(0,curtainTones.length-.01))],rand(.92,1.05)));
  }
  let doorCount=0;
  function fillBay(g,o,k,rooms){
    if(!o.w)return;
    const room=rooms.find(r=>o.uc>=r.u0&&o.uc<=r.u1&&r.kind!=='none'),ground=pave(o.uc);
    switch(o.kind){
      case 'window':case 'tall':case 'french':case 'small':fillWindow(g,o,k,room);break;
      case 'door':
        g.slab(o.a0-.02,o.a1+.02,-.06,.26,foot,-.05,shade(C.stone,.9),FAR);
        doorUnit(g,rand,{u0:o.a0,u1:o.a1,top:o.z1,head:o.top,wood:C.door,stone:S.doorStone===false?null:C.stone,frame:shade(C.door,.8),
          number:doorCount++===0?spec.number:null,ground:g===f?ground:0});
        if(o.top-o.z1>.2)shine(g,o,room,o.z1,o.top,.5);
        env.obstacle?.(...g.P(o.uc,-.35,0).slice(0,2),.45,base+o.top,base+foot);
        break;
      case 'gate':gateUnit(g,rand,{u0:o.a0,u1:o.a1,top:o.z1,wood:C.door,stone:C.stone,ground});break;
      case 'shop':
        g.slab(o.a0,o.a1,.1,.16,foot,0,C.shop,FAR);
        shopWindow(g,rand,{u0:o.a0,u1:o.a1,top:o.z1,paint:C.shop,ground:g===f?ground:0});shine(g,o,room,.6,o.z1,1.25);break;
      case 'shopdoor':
        g.slab(o.a0-.02,o.a1+.02,-.05,.2,foot,-.05,rgb('8f887c'),FAR);
        shopDoor(g,rand,{u0:o.a0,u1:o.a1,top:o.z1,paint:C.shop,ground:g===f?ground:0});shine(g,o,room,.6,o.z1,1);
        env.obstacle?.(...g.P(o.uc,-.3,0).slice(0,2),.4,base+o.top,base+foot);
        break;
      case 'arch':case 'passage':
        archHead(g,rand,{uc:o.uc,hw:o.w/2,zs:o.z1,rise:o.rise,v1:g===f&&arcade?.5:T,wall:wallOf(0),stone:S.archStone===false?null:C.stone});
        // Imposts under the springing and guard stones at the foot.
        for(const u of [o.a0,o.a1]){
          g.slab(u-.2,u+.2,-.04,.03,o.z1-.16,o.z1,C.stone,NEAR);
          if(o.passage)g.slab(u-.16,u+.16,-.2,-.02,foot,pave(u)+.45,shade(C.stone,.9),NEAR);
        }
        break;
    }
  }
  for(let k=0;k<n;k++)for(const o of lay[k])fillBay(f,o,k,arcade&&k===0?[]:roomsOf[k]);

  // ---- The arcade: an open walk behind the arches, the shops in its back wall ---------
  if(arcade){
    const g=f.face(0,arcade.depth,0),dim={layer:8,material:roomCode({tone:0,lit:true,open:true})};
    storeyWall(g,0,inner,W,.3,shade(C.wall,1.04));
    for(const o of inner)fillBay(g,o,0,roomsOf[0]);
    // Floor of stone flags a step above the pavement, the ceiling with beams, the ends closed.
    for(let p=0;p<Math.ceil(W/8);p++){
      const a=W*p/Math.ceil(W/8),b=W*(p+1)/Math.ceil(W/8);
      f.slab(a,b,-.02,arcade.depth,foot,0,shade(rgb('c3b9a6'),rand(.97,1.03)),FLAGS);
      f.slab(a,b,.5,arcade.depth,zf[1]-.23,zf[1]-.2,rgb('efe8d8'),dim);
    }
    for(let k=0;k<=bays;k++){const u=Math.min(W-.09,Math.max(.09,m+k*bw));f.slab(u-.09,u+.09,.5,arcade.depth,zf[1]-.42,zf[1]-.23,rgb('6a513a'),{layer:12,material:roomCode({tone:0,lit:true,open:true})})}
    f.slab(0,.08,.5,arcade.depth,foot,zf[1]-.2,shade(C.wall,1.02),dim);f.slab(W-.08,W,.5,arcade.depth,foot,zf[1]-.2,shade(C.wall,1.02),dim);
    // A lantern under every second bay.
    for(let k=0;k<bays;k+=2){
      const u=m+(k+.5)*bw,v=arcade.depth*.55,z=zf[1]-.23;
      f.slab(u-.008,u+.008,v-.008,v+.008,z-.45,z,C.iron,NEAR);
      f.slab(u-.1,u+.1,v-.1,v+.1,z-.75,z-.45,rgb('e9dfc2'),{layer:12,material:roomCode({tone:0,lit:true,lamp:true})});
      f.slab(u-.13,u+.13,v-.13,v+.13,z-.47,z-.43,C.iron,NEAR);f.slab(u-.11,u+.11,v-.11,v+.11,z-.78,z-.75,C.iron,CLOSE);
      const [x,y]=f.P(u,0,0);
      env.lamps?.push({x,y,nx:-f.V[0],ny:-f.V[1],ground:base+pave(u),source:2.2,half:bw*.4,brightness:.55,cool:.1});
    }
  }
  // ---- The passage: a way through the house for a cart, open at both ends -------------
  if(passage){
    const {a0,a1}=passage,top=passage.top+.04,lit={layer:8,material:roomCode({tone:0,lit:true,open:true})},wash=shade(rgb('e6dcc6'),rand(.95,1.03));
    for(let p=0;p<2;p++){
      const va=T+(D-T)*p/2,vb=T+(D-T)*(p+1)/2;
      f.slab(a0-.2,a0,va,vb,foot,top,wash,lit);f.slab(a1,a1+.2,va,vb,foot,top,wash,lit);
      f.slab(a0-.2,a1+.2,va,vb,top,top+.16,rgb('ded6c4'),lit);
    }
    // Beams under its ceiling, a lantern in the middle, a worn strip of cobbles.
    for(let v=1.2;v<D-.5;v+=1.25)f.slab(a0,a1,v-.07,v+.07,top-.14,top,rgb('5d4633'),{layer:12,material:roomCode({tone:0,lit:true,open:true})});
    const uc=(a0+a1)/2,v=D*.42;
    f.slab(uc-.008,uc+.008,v-.008,v+.008,top-.55,top,C.iron,NEAR);
    f.slab(uc-.1,uc+.1,v-.1,v+.1,top-.85,top-.55,rgb('e9dfc2'),{layer:12,material:roomCode({tone:0,lit:true,lamp:true})});
    f.slab(uc-.13,uc+.13,v-.13,v+.13,top-.57,top-.53,C.iron,NEAR);
    // Splash boards along the foot of both walls and what stands about in such a place.
    for(const u of [a0+.02,a1-.05])f.slab(u,u+.03,T,D,foot,pave(uc)+.5,shade(wash,.8),{layer:12,material:roomCode({tone:0,lit:true,open:true})});
    f.slab(a1-.55,a1-.08,D*.6,D*.6+.7,pave(uc),pave(uc)+.62,shade(rgb('6f5a44'),rand(.9,1.1)),{layer:12,material:roomCode({tone:0,lit:true,open:true})});
    f.slab(a1-.5,a1-.12,D*.6+.85,D*.6+1.3,pave(uc),pave(uc)+.4,shade(rgb('8a8f8a'),rand(.9,1.1)),{layer:12,material:roomCode({tone:0,lit:true,open:true})});
    const [x,y]=f.P(uc,0,0);
    env.lamps?.push({x,y,nx:-f.V[0],ny:-f.V[1],ground:base+pave(uc),source:1.9,half:(a1-a0)*.4,brightness:.5,cool:.05});
  }

  // ---- Balconies and loggias ---------------------------------------------------------
  for(let k=1;k<n;k++){
    const b=floors[k].balcony,french=lay[k].filter(o=>o.door);
    if(b&&french.length){
      const list=b.bays?french.filter(o=>b.bays.includes(o.bay)):french;
      if(b.type==='long'&&list.length){
        balcony(f,rand,{u0:list[0].a0-.4,u1:list.at(-1).a1+.4,z:zf[k],depth:b.depth??.82,stone:C.trim,iron:C.iron,style:b.style??0,pots:b.pots??2,wash:b.wash?washTones:null});
      }else for(const o of list){
        if(b.type==='juliet'){
          f.slab(o.a0-.1,o.a1+.1,-.16,0,zf[k]-.07,zf[k],C.trim,NEAR);
          railing(f,[[o.a0-.05,-.01],[o.a0-.05,-.13],[o.a1+.05,-.13],[o.a1+.05,-.01]],zf[k],{iron:C.iron,style:b.style??0,height:.95});
        }else balcony(f,rand,{u0:o.a0-.3,u1:o.a1+.3,z:zf[k],depth:b.depth??.75,stone:C.trim,iron:C.iron,style:b.style??0,pots:rand(0,1)<(b.pots??.5)?1:0,
          wash:b.wash&&rand(0,1)<.4?washTones:null});
      }
      // A French window without a balcony gets a rail across it.
      for(const o of french)if(!list.includes(o))railing(f,[[o.a0-.03,-.02],[o.a1+.03,-.02]],zf[k],{iron:C.iron,style:0,height:.95});
    }else for(const o of french)railing(f,[[o.a0-.03,-.02],[o.a1+.03,-.02]],zf[k],{iron:C.iron,style:0,height:.95});
    for(const o of lay[k])if(o.loggia){
      // An open gallery under the roof: a parapet, posts on it, a back wall with doors.
      const z=zf[k],h=floors[k].h,deep=1.7,dim={layer:8,material:roomCode({open:true})};
      f.slab(o.ua,o.ub,-.03,T+.03,z+o.z0-.07,z+o.z0,C.trim,FAR);
      const posts=Math.max(1,Math.round(o.span));
      for(let p=0;p<=posts;p++){
        const u=o.ua+.11+(o.ub-o.ua-.22)*p/posts;
        f.slab(u-.1,u+.1,.07,.27,z+o.z0,z+o.z1,C.trim,FAR);f.slab(u-.13,u+.13,.04,.3,z+o.z1-.1,z+o.z1,shade(C.trim,1.05),NEAR);f.slab(u-.13,u+.13,.04,.3,z+o.z0,z+o.z0+.08,shade(C.trim,1.05),NEAR);
      }
      f.slab(o.ua,o.ub,T,T+deep,z-.02,z,rgb('a2674a'),dim);f.slab(o.ua,o.ub,T,T+deep,z+h-.26,z+h-.23,rgb('e9e2d2'),dim);
      for(let u=o.ua+.5;u<o.ub;u+=.9)f.slab(u-.05,u+.05,T,T+deep,z+h-.38,z+h-.26,rgb('5d4633'),{layer:12,material:roomCode()});
      f.slab(o.ua-.08,o.ua,T,T+deep,z,z+h-.23,shade(C.wall,.98),dim);f.slab(o.ub,o.ub+.08,T,T+deep,z,z+h-.23,shade(C.wall,.98),dim);
      const doors=Math.max(1,Math.round(o.span)),g=f.face(0,T+deep,0),openings=[];
      for(let p=0;p<doors;p++){const u=o.ua+(o.ub-o.ua)*(p+.5)/doors;openings.push({a0:u-.55,a1:u+.55,z0:z,z1:z+2.2})}
      pierce(o.ua,o.ub,z,z+h-.23,openings,(a0,a1,z0,z1)=>g.slab(a0,a1,0,.22,z0,z1,shade(C.wall,1.03),dim));
      for(const q of openings){
        const lit=rand(0,1)<.5;
        windowUnit(g,rand,{u0:q.a0,u1:q.a1,z0:z+.03,z1:z+2.2,frame:C.frame,bars:3,door:true,pane:rgb('20262a'),material:roomCode({tone:Math.floor(rand(0,1.99)),lit,glow:true}),
          shutters:{colour:C.shutter,left:rand(0,1)<.3?1:0,right:0}});
      }
      pot(f,rand,o.ua+.4,T+.5,z,1.3,2);if(o.span>1)pot(f,rand,o.ub-.45,T+1.2,z,1,1);
      // A table and two chairs out of the sun.
      const u=(o.ua+o.ub)/2;
      f.slab(u-.35,u+.35,T+.7,T+1.3,z+.7,z+.74,rgb('6b4a32'),{layer:12,material:roomCode()});f.slab(u-.03,u+.03,T+.97,T+1.03,z,z+.7,rgb('2e3031'),{layer:15,material:roomCode()});
    }
  }

  // ---- The stone foot, bands, cornice, corner stones -------------------------------------
  const plinthTop=S.plinth??.5,rendered=S.plinthKind==='render',plinthTone=C.plinth??(rendered?shade(wallOf(0),.78):C.stone);
  function plinth(g,length,L){
    // The plinth ends at the stone jambs of doors and gates.
    const jamb=o=>o.kind==='gate'?.2:o.kind==='door'&&S.doorStone!==false?.17:.02;
    const gaps=L.filter(o=>o.w&&o.z0<=.001).map(o=>[o.a0-jamb(o),o.a1+jamb(o)]);
    let from=0;
    const run=(a,b)=>{
      if(b-a<.08)return;
      g.slab(a,b,-.045,.02,foot,plinthTop,plinthTone,rendered?PLASTER:STONE);
      g.slab(a,b,-.07,.02,plinthTop-.012,plinthTop+.035,shade(plinthTone,rendered?1.04:1.08),NEAR);
    };
    for(const [a,b] of gaps){run(from,a);from=b}
    run(from,length);
  }
  if(!arcade)plinth(f,W,lay[0]);
  else for(const o of lay[0]){
    // The piers of an arcade stand on blocks of stone.
    const a=o===lay[0][0]?0:o.ua-.36,b=o.a0;
    f.slab(a,b,-.045,.54,foot,.42,C.stone,STONE);f.slab(a-.0,b+.03,-.07,.56,.42,.47,shade(C.stone,1.08),NEAR);
    if(o===lay[0].at(-1)){f.slab(o.a1,W,-.045,.54,foot,.42,C.stone,STONE);f.slab(o.a1-.03,W,-.07,.56,.42,.47,shade(C.stone,1.08),NEAR)}
  }
  if(S.band!==false)for(let k=1;k<n;k++){
    if(S.band==='first'&&k>1)break;
    f.slab(0,W,-.05,.02,zf[k]-.2,zf[k]-.06,C.trim,FAR);f.slab(0,W,-.075,.02,zf[k]-.06,zf[k]-.02,shade(C.trim,1.05),NEAR);
  }
  if(S.rustic){
    // The ground floor in banded plaster: grooves every two hand-widths.
    for(let z=plinthTop+.33;z<zf[1]-.3;z+=.36)pierce(0,W,z-.013,z+.013,lay[0].filter(o=>o.w).map(o=>({a0:o.a0-.2,a1:o.a1+.2,z0:-9,z1:9})),(a0,a1,z0,z1)=>f.slab(a0,a1,-.006,.02,z0,z1,shade(wallOf(0),.7),NEAR));
  }
  if(S.quoins){
    if(leftOpen||S.quoins==='both')quoins(f,rand,{u:0,dir:1,z0:plinthTop+.04,z1:E-.34,stone:C.stone});
    if(rightOpen||S.quoins==='both')quoins(f,rand,{u:W,dir:-1,z0:plinthTop+.04,z1:E-.34,stone:C.stone});
  }
  // Patches where the plaster was mended, a shade off: under a sill or across a blind bay.
  for(let p=0;p<(S.patches??0);p++){
    const k=Math.floor(rand(0,n-.01)),free=lay[k].filter(o=>!o.w||o.z0>.6);
    if(!free.length)continue;
    const o=free[Math.floor(rand(0,free.length-.01))],tone=shade(C.wall,rand(0,1)<.5?rand(.92,.96):rand(1.03,1.06)),mend={layer:12,material:SURFACE.plaster};
    if(o.w){const a=o.a0+rand(-.5,.1);f.slab(a,a+rand(.5,1),-.008,.02,zf[k]+(k?-.0:plinthTop+.1),zf[k]+o.z0-.16-rand(0,.2),tone,mend)}
    else{const a=o.ua+rand(.1,.5),z=zf[k]+rand(.7,1.3);f.slab(a,a+rand(.7,bw-.9),-.008,.02,z,z+rand(.6,1.2),tone,mend)}
  }

  // ---- The roof ----------------------------------------------------------------------
  const roof=spec.roof??{type:'gable'},leftCover=spec.left?.eaves??-1e3,rightCover=spec.right?.eaves??-1e3;
  let top=E;
  if(roof.type==='terrace'){
    top=E+terrace();
  }else{
    const pitch=roof.pitch??.42,vr=D*(roof.ridge??.5),R=pitch*vr,over=roof.overhang??.5,back=.3,pb=R/(D-vr),zr=E+.04+R;
    // The verge hangs over an open end and over a lower neighbour, not into a higher one.
    const vl=leftOpen||leftCover<E-.3?.14:0,vrg=rightOpen||rightCover<E-.3?.14:0;
    roofPlane(f,rand,{u0:-vl,u1:W+vrg,ve:-over,ze:E+.04-over*pitch,vr:vr+.03,zr:zr+.03*pitch,tile:C.tile});
    roofPlane(f,rand,{u0:-vl,u1:W+vrg,ve:D+back,ze:E+.04-back*pb,vr:vr-.03,zr:zr+.03*pb,tile:shade(C.tile,.97),ribs:.54});
    ridge(f,rand,{u0:-vl,u1:W+vrg,v:vr,z:zr,tile:C.tile});
    for(const [u0,u1,cover] of [[0,T,leftCover],[W-T,W,rightCover]])if(cover<zr-.2)gable(f,{u0,u1,v0:0,v1:D,ze:E,vr,zr:E+R,colour:C.wall});
    cornice(f,rand,{u0:-vl*.5,u1:W+vrg*.5,z:E-.1,colour:C.trim,kind:S.cornice??'moulded'});
    if(S.gutter!==false)gutter(f,{u0:-vl,u1:W+vrg,v:-over-.01,z:E+.04-over*pitch-.02,ud:spec.pipe==='right'?W-.2:.2,ground:pave(spec.pipe==='right'?W-.2:.2)});
    for(const [uf,vf] of roof.chimneys??[[.2,.62]]){
      const u=W*uf,v=D*vf,zRoof=E+.04+(v<vr?pitch*v:pb*(D-v));
      chimney(f,rand,{u,v,z0:zRoof-.4,z1:Math.max(zr+.35,zRoof+.9),colour:shade(C.wall,.97),stone:C.trim});
      if(rand(0,1)<(roof.aerial??.5))aerial(f,rand,{u:u+.2,v:v+.1,z0:Math.max(zr+.35,zRoof+.9)-.6,h:rand(2,2.8)});
    }
    for(const b of roof.dormers??[])dormer(m+(b+.5)*bw,pitch);
    top=zr+.2;
  }
  // A dormer on the front slope: a little house with its own gable and a window.
  function dormer(uc,pitch){
    const v0=1.25,zRoof=v=>E+.04+pitch*v,z0=zRoof(v0),h=1.12,w=1.3,zt=z0+h,back=v0+(h+.4)/pitch,wallC=shade(C.wall,1.02);
    for(const s of [-1,1])f.slab(uc+s*(w/2-.06)-.06,uc+s*(w/2-.06)+.06,v0,back,z0-.35,zt,wallC,PLASTER);
    f.slab(uc-w/2,uc+w/2,v0,v0+.12,z0-.35,z0+.18,wallC,PLASTER);f.slab(uc-w/2,uc+w/2,v0,v0+.12,zt-.12,zt,wallC,PLASTER);
    const lit=rand(0,1)<.4;
    windowUnit(f.face(0,v0-.1,0),rand,{u0:uc-w/2+.12,u1:uc+w/2-.12,z0:z0+.18,z1:zt-.12,frame:C.frame,bars:1,pane:rgb('20262a'),
      material:roomCode({tone:Math.floor(rand(0,1.99)),lit,glow:true}),sill:C.trim});
    const rise=.36,half=w/2+.14,len=Math.hypot(half,rise),deep=(back-v0+.2)/2;
    for(const s of [-1,1]){
      const sx=[s*half/len,0,-rise/len],nx=[s*rise/len,0,half/len];
      f.free([uc+s*half/2+nx[0]*.035,v0-.2+deep,zt+rise/2+nx[2]*.035],[len/2+.02,deep,.035],sx,nx,shade(C.tile,rand(.95,1.05)),FAR);
      // Its gable: the wall under each slope.
      const hh=half*rise/len;
      f.free([uc+s*half/2-nx[0]*hh/2,v0+.06,zt+rise/2-nx[2]*hh/2],[len/2-.08,.06,hh/2],sx,nx,wallC,FAR);
      for(let r=0;r<3;r++){const t=(r+.5)/3;f.free([uc+s*half*t+nx[0]*.085,v0-.2+deep*.6,zt+rise*(1-t)+nx[2]*.085],[deep*.6,.055,.025],[0,1,0],nx,shade(C.tile,rand(.88,1.1)),NEAR)}
    }
    f.slab(uc-.06,uc+.06,v0-.22,v0+2*deep-.3,zt+rise-.01,zt+rise+.09,shade(C.tile,.95),NEAR);
  }
  // A flat roof to live on: a parapet, tiles, a stair house, a pergola, pots and washing.
  function terrace(){
    const px=Math.ceil(W/8),py=Math.ceil(D/8),floor=rgb('b8775a'),ph=.95;
    for(let i=0;i<px;i++)for(let j=0;j<py;j++)f.slab(W*i/px,W*(i+1)/px,D*j/py,D*(j+1)/py,E-.2,E+.03,shade(floor,rand(.98,1.02)),FLAGS);
    // The parapet: the walls carried up, with a cap; an iron rail between posts on the street side.
    const wallUp=(g,len,solid)=>{
      const parts=Math.ceil(len/9);
      for(let p=0;p<parts;p++){
        g.slab(len*p/parts,len*(p+1)/parts,0,T-.06,E,E+(solid?ph:.42),C.wall,PLASTER);
        g.slab(len*p/parts-.0,len*(p+1)/parts,-.05,T-.01,E+(solid?ph:.42),E+(solid?ph:.42)+.07,C.trim,FAR);
      }
    };
    wallUp(f,W,roof.rail?false:true);wallUp(f.face(W,D,Math.PI),W,true);wallUp(f.face(W,0,Math.PI/2),D,true);wallUp(f.face(0,D,-Math.PI/2),D,true);
    if(roof.rail){
      const posts=Math.max(2,Math.round(W/2.4));
      for(let p=0;p<=posts;p++){const u=.14+(W-.28)*p/posts;f.slab(u-.13,u+.13,.01,T-.07,E+.49,E+ph+.06,C.wall,FAR);f.slab(u-.16,u+.16,-.03,T-.03,E+ph+.06,E+ph+.12,C.trim,NEAR)}
      for(let p=0;p<posts;p++){const a=.14+(W-.28)*p/posts+.13,b=.14+(W-.28)*(p+1)/posts-.13;railing(f,[[a,.13],[b,.13]],E+.49,{iron:C.iron,height:.5,style:2,step:.13})}
    }
    cornice(f,rand,{u0:0,u1:W,z:E+.02,colour:C.trim,kind:S.cornice==='dentil'?'dentil':'moulded'});
    // The stair house at the back under a flat cap.
    const sx=W*(roof.stair??.7),sw=2.3,sd=2.8,sv=D-T-sd-.4,sh=2.25,sc=shade(C.wall,1.03);
    f.slab(sx,sx+sw,sv,sv+sd,E,E+sh,sc,PLASTER);
    const g=f.face(sx,sv,0);
    g.slab(.55,1.45,-.03,.02,E+.03,E+2,shade(C.door,rand(.9,1.1)),NEAR);g.slab(.5,1.5,-.045,.0,E+2,E+2.12,C.trim,NEAR);
    g.slab(1.33,1.37,-.06,-.03,E+1.0,E+1.1,rgb('b8963f'),CLOSE);
    f.slab(sx-.1,sx+sw+.1,sv-.1,sv+sd+.1,E+sh,E+sh+.1,C.trim,FAR);
    // A pergola of timber with a vine, a table and chairs under it.
    const pu=W*(roof.pergola??.12),pw=Math.min(3.4,W*.4),pd=3,pv=T+.5,wood=shade(rgb('7a5a3c'),rand(.9,1.1));
    for(const a of [0,1])for(const b of [0,1])f.slab(pu+a*pw-.05,pu+a*pw+.05,pv+b*pd-.05,pv+b*pd+.05,E+.03,E+2.3,wood,FAR);
    for(const b of [0,1])f.slab(pu-.25,pu+pw+.25,pv+b*pd-.04,pv+b*pd+.04,E+2.3,E+2.42,wood,FAR);
    for(let k=0;k<=7;k++){const u=pu+pw*k/7;f.slab(u-.03,u+.03,pv-.3,pv+pd+.3,E+2.42,E+2.5,shade(wood,rand(.9,1.1)),NEAR)}
    for(let k=0;k<46;k++){
      const u=pu+rand(-.2,pw+.2),v=pv+rand(-.3,pd*.8);
      f.soft(u,v,E+2.5+rand(-.12,.2),rand(.16,.3),rand(.16,.3),rand(.07,.13),shade(rgb(['4f6f3c','5f7d42','466238','6b8a4a'][k%4]),rand(.85,1.15)),.93,12);
    }
    for(let k=0;k<9;k++)f.soft(pu+rand(-.1,.1),pv+rand(-.1,.1),E+.3+k*.25,.07,.07,.16,rgb('5a4a36'),.95,12);
    f.slab(pu+pw/2-.5,pu+pw/2+.5,pv+1,pv+1.8,E+.74,E+.78,shade(wood,1.1),NEAR);
    for(const [a,b] of [[-.42,-.32],[.34,.44]])f.slab(pu+pw/2+a,pu+pw/2+b,pv+1.35,pv+1.45,E+.03,E+.74,shade(wood,.9),CLOSE);
    for(const s of [-1,1]){
      const u=pu+pw/2+s*.85;
      f.slab(u-.2,u+.2,pv+1.2,pv+1.6,E+.44,E+.48,shade(wood,.95),NEAR);f.slab(u+s*.18-.02,u+s*.18+.02,pv+1.2,pv+1.6,E+.48,E+.92,shade(wood,.9),NEAR);
      for(const a of [-1,1])f.slab(u+a*.17-.018,u+a*.17+.018,pv+1.38,pv+1.42,E+.03,E+.44,shade(wood,.8),CLOSE);
    }
    // Pots along the parapet, a line of washing, an aerial and a water tank.
    for(let k=0;k<(roof.pots??5);k++)pot(f,rand,rand(.6,W-.6),T+.2+(k%2?rand(0,.2):D-2*T-.5-rand(0,.3)),E+.03,rand(1,1.6),k%3);
    const lu=W*(roof.line??.55),lv=T+1;
    for(const v of [lv,lv+4.2])f.slab(lu-.03,lu+.03,v-.03,v+.03,E+.03,E+2.05,rgb('7a7d7f'),FAR);
    f.beam([lu,lv,E+2],[lu,lv+4.2,E+2],.012,.012,rgb('d9d9d2'),NEAR);
    let v=lv+.3;
    while(v<lv+3.8){
      const w=rand(.3,.75),h=rand(.4,1.05);
      f.slab(lu-.008,lu+.008,v,v+w,E+2-h,E+2.01,shade(rgb(washTones[Math.floor(rand(0,washTones.length-.01))]),rand(.92,1.05)),NEAR);v+=w+rand(.06,.22);
    }
    const tu=W*(roof.tank??.35),tv=D-T-1.6;
    for(const a of [0,1])for(const b of [0,1])f.slab(tu+a*1.1-.04,tu+a*1.1+.04,tv+b*.9-.04,tv+b*.9+.04,E+.03,E+.9,rgb('6f7375'),NEAR);
    f.slab(tu-.12,tu+1.22,tv-.1,tv+1,E+.9,E+1.75,shade(rgb('b9b7ad'),rand(.92,1.05)),FAR);f.slab(tu-.15,tu+1.25,tv-.13,tv+1.03,E+1.75,E+1.8,rgb('9a988f'),NEAR);
    const au=sx+sw-.3,av=sv+sd-.3;
    f.slab(au-.02,au+.02,av-.02,av+.02,E+sh,E+sh+2.6,rgb('7a7d7f'),NEAR);
    for(let k=0;k<5;k++)f.slab(au-.45+k*.02,au+.45-k*.02,av-.012,av+.012,E+sh+2.5-k*.16,E+sh+2.52-k*.16,rgb('8f9294'),NEAR);
    return sh+.4;
  }

  // ---- The back and the ends ---------------------------------------------------------
  // A plain window with a dark pane: nothing is seen through it; some are lit at night.
  function plainWindow(g,u,z,w=.95,h=1.35,dress=false,flat=false){
    const lit=rand(0,1)<.4,d=flat?-.125:0,tone=rand(0,1)<.5?0:1;
    g.slab(u-w/2,u+w/2,d+.1,d+.13,z,z+h,rgb('20262a'),{layer:8,material:roomCode({tone,lit,glow:true})});
    g.slab(u-w/2,u-w/2+.05,d+.07,d+.12,z,z+h,C.frame,NEAR);g.slab(u+w/2-.05,u+w/2,d+.07,d+.12,z,z+h,C.frame,NEAR);
    g.slab(u-w/2,u+w/2,d+.07,d+.12,z+h-.05,z+h,C.frame,NEAR);g.slab(u-w/2,u+w/2,d+.07,d+.12,z,z+.06,C.frame,NEAR);
    g.slab(u-.025,u+.025,d+.065,d+.12,z,z+h,C.frame,NEAR);g.slab(u-w/2,u+w/2,d+.08,d+.11,z+h*.55-.012,z+h*.55+.012,C.frame,CLOSE);
    g.slab(u-w/2-.07,u+w/2+.07,-.09,flat?0:.1,z-.06,z,C.sill??C.stone,NEAR);
    // A blind half down, or a curtain to one side, behind some panes.
    const r=rand(0,1);
    if(r<.3)g.slab(u-w/2+.05,u+w/2-.05,d+.09,d+.1,z+h*rand(.45,.7),z+h-.05,rgb('e9e2cf'),{layer:12,material:roomCode({tone,lit,glow:true})});
    else if(r<.55)g.slab(u-w/2+.05,u-w/2+.05+w*rand(.2,.34),d+.09,d+.1,z+.06,z+h-.05,shade(curtainTones[Math.floor(rand(0,curtainTones.length-.01))],.95),{layer:12,material:roomCode({tone,lit,glow:true})});
    if(dress){
      if(surround){const b=surround.width;g.slab(u-w/2-b,u-w/2,-.03,.02,z,z+h+b,C.trim,NEAR);g.slab(u+w/2,u+w/2+b,-.03,.02,z,z+h+b,C.trim,NEAR);g.slab(u-w/2,u+w/2,-.03,.02,z+h,z+h+b,C.trim,NEAR)}
      if(lintel)g.slab(u-w/2-.17,u+w/2+.17,-.035,.02,z+h,z+h+.2,C.stone,NEAR);
      if(S.shutters!==false){const r=rand(0,1);shutters(g,rand,{u0:u-w/2,u1:u+w/2,z0:z+.01,z1:z+h-.01,colour:C.shutter,left:r<.2?1:r<.35?rand(.1,.3):0,right:r<.2?1:0})}
    }
  }
  // A wall with few, plain windows along the face g from a to b, built from the height
  // `from` upwards. dress: an open end, seen from a street: its windows sit in reveals and
  // are dressed like those of the front. Else (a back, a party wall) the wall is solid and
  // the windows are mounted on its face: far fewer boxes.
  function plainWall(g,length,from,windows,dress,skip=null,a=T,b=length-T){
    // The windows keep clear of the corners (their shutters open beside them, the quoins frame
    // the edge) and stand evenly spaced between, at least 2.4 m apart.
    const edge=1.75,span=Math.max(0,length-2*T-2*edge);
    const count=windows?Math.max(1,Math.min(Math.round(span/3.3)+1,Math.floor(span/2.4)+1)):0,solid=!dress&&!skip;
    if(solid){
      const z0=Math.max(foot,from),parts=Math.ceil((b-a)/9),rows=Math.ceil((E-z0)/9.5);
      for(let p=0;p<parts;p++)for(let r=0;r<rows;r++)g.slab(a+(b-a)*p/parts,a+(b-a)*(p+1)/parts,0,T,z0+(E-z0)*r/rows,z0+(E-z0)*(r+1)/rows,C.wall,PLASTER);
    }
    for(let k=0;k<n;k++){
      const za=k?zf[k]:foot,zb=zf[k+1];
      if(zb<=from)continue;
      const open=[];
      for(let i=0;i<count;i++){
        const u=count>1?T+edge+span*i/(count-1):length/2;
        if(skip&&u>skip[0]-.7&&u<skip[1]+.7)continue;
        if(zf[k]+.95<from||rand(0,1)<(dress?0:.22))continue;
        open.push({a0:u-.475,a1:u+.475,z0:zf[k]+(k?.95:1.1),z1:zf[k]+(k?.95:1.1)+1.35,u});
      }
      if(skip&&k===0)open.push({a0:skip[0],a1:skip[1],z0:foot,z1:skip[2]}),open.sort((p,q)=>p.a0-q.a0);
      if(!solid)pierce(a,b,Math.max(za,from),zb,open,(a0,a1,z0,z1)=>{
        const parts=Math.ceil((a1-a0)/9);
        for(let p=0;p<parts;p++)g.slab(a0+(a1-a0)*p/parts,a0+(a1-a0)*(p+1)/parts,0,T,z0,z1,C.wall,PLASTER);
      });
      for(const o of open)if(o.u!=null)plainWindow(g,o.u,o.z0,.95,1.35,dress,solid);
    }
  }
  // The back wall: plain, a pipe, a door to the yard.
  const gb=f.face(W,D,Math.PI);
  plainWall(gb,W,-1e3,true,false,passage?[W-passage.a1,W-passage.a0,passage.top+.04]:null,0,W);
  if(!passage){gb.slab(W*.3,W*.3+.9,-.02,.03,pave(0)-.05,2.05,shade(C.door,rand(.85,1.05)),NEAR)}
  gb.slab(W*.7-.04,W*.7+.04,-.11,-.03,foot+.3,E-.1,rgb('7f8689'),NEAR);
  // The ends: an open end is a front of its own, a party wall shows only above the neighbour.
  for(const [g,open,cover,right] of [[f.face(W,0,Math.PI/2),rightOpen,rightCover,true],[f.face(0,D,-Math.PI/2),leftOpen,leftCover,false]]){
    if(cover>=top-.3)continue;
    const from=open?-1e3:Math.max(foot,Math.min(E,cover)-.8);
    plainWall(g,D,from,open||(cover<E-3.2&&rand(0,1)<.5),open);
    if(open){
      plinth(g,D,[]);
      if(S.band!==false)for(let k=1;k<n;k++){if(S.band==='first'&&k>1)break;g.slab(0,D,-.05,.02,zf[k]-.2,zf[k]-.06,C.trim,FAR)}
      if(S.quoins){quoins(g,rand,{u:0,dir:1,z0:plinthTop+.04,z1:E-.1,stone:C.stone});quoins(g,rand,{u:D,dir:-1,z0:plinthTop+.04,z1:E-.1,stone:C.stone})}
      if(roof.type!=='terrace'){
        // A small window high in the gable.
        const vr=D*(roof.ridge??.5),u=right?vr:D-vr;
        g.slab(u-.3,u+.3,-.03,.02,E+.5,E+1.2,C.trim,NEAR);g.slab(u-.22,u+.22,-.035,.0,E+.58,E+1.12,rgb('20262a'),NEAR);
        g.slab(u-.012,u+.012,-.045,-.03,E+.58,E+1.12,C.frame,CLOSE);g.slab(u-.22,u+.22,-.045,-.03,E+.838,E+.862,C.frame,CLOSE);
      }
    }
  }

  // ---- The shop's name, awnings, lamp, signs -----------------------------------------
  const shops=(arcade?[]:lay[0]).filter(o=>o.kind==='shop'||o.kind==='shopdoor');
  if(shops.length&&spec.shop){
    const a=Math.min(...shops.map(o=>o.a0))-.15,b=Math.max(...shops.map(o=>o.a1))+.15,z=shops[0].z1+.1;
    const sh=spec.shop,painted=!!sh.painted;
    fascia(f,{u0:a,u1:b,z0:z,z1:Math.min(z+.5,zf[1]-.24),paint:C.shop,text:sh.name,ink:sh.ink?rgb(sh.ink):painted?shade(C.shop,.85):rgb('efe6cf'),painted});
    // Pilasters of the shop front at both ends.
    if(!painted)for(const u of [a-.02,b+.02])f.slab(u-.09,u+.09,-.06,.02,foot,z,shade(C.shop,.92),NEAR);
    // Awnings: one over each window, or one across the whole front (awningKind 'long').
    if(sh.awning){
      const colours=sh.awning.map(rgb);
      if(sh.awningKind==='long')awning(f,rand,{u0:a+.05,u1:b-.05,z:shops[0].z1-.02,reach:sh.reach??1.45,drop:.5,colours,stripe:sh.stripe});
      else for(const o of shops.filter(o=>o.kind==='shop'))
        awning(f,rand,{u0:o.a0-.08,u1:o.a1+.08,z:o.z1-.02,reach:sh.reach??1.25,drop:.55,colours,stripe:sh.stripe});
    }
  }
  if(arcade&&spec.shop){
    const shopsIn=inner.filter(o=>o.kind==='shop'||o.kind==='shopdoor'),g=f.face(0,arcade.depth,0);
    if(shopsIn.length){
      const a=Math.min(...shopsIn.map(o=>o.a0))-.1,b=Math.max(...shopsIn.map(o=>o.a1))+.1,z=shopsIn[0].z1+.08;
      fascia(g,{u0:a,u1:b,z0:z,z1:Math.min(z+.42,zf[1]-.3),paint:C.shop,text:spec.shop.name,ink:rgb('efe6cf')});
    }
  }
  if(spec.sign){
    // A sign hanging from an iron arm, both faces painted.
    const {u,z=zf[1]+.5,text,paint='27456e',ink='efe6cf'}=spec.sign,w=textWidth(text,.16)+.2;
    f.beam([u,-.02,z+.52],[u,-.2-w,z+.52],.03,.03,C.iron,NEAR);f.beam([u,-.02,z+.2],[u,-.45,z+.5],.02,.02,C.iron,CLOSE);
    for(const v of [-.26,-.14-w])f.slab(u-.006,u+.006,v-.006,v+.006,z+.42,z+.52,C.iron,CLOSE);
    f.slab(u-.02,u+.02,-.2-w,-.2,z+.02,z+.42,rgb(paint),NEAR);
    for(const gg of [f.face(u-.02,-.2,-Math.PI/2),f.face(u+.02,-.2-w,Math.PI/2)])lettering(gg,text,.1,-.004,z+.14,.16,rgb(ink),.022,NEAR);
  }
  for(const l of spec.lamps??[]){
    wallLamp(f,{u:l.u,z:l.z??2.55,iron:C.iron,tone:l.tone??0});
    const [x,y]=f.P(l.u,-.3,0);
    env.lamps?.push({x,y,nx:-f.V[0],ny:-f.V[1],ground:base+pave(l.u),source:(l.z??2.55)-pave(l.u),half:.5,brightness:.75,cool:.05});
  }
  if(spec.street)streetPlate(spec.street.end?f.face(...(spec.street.end>0?[W,0,Math.PI/2]:[0,D,-Math.PI/2])):f,{u:spec.street.u??.75,z:spec.street.z??2.75,text:spec.street.name});
  const firstDoor=lay[0].find(o=>o.kind==='door');
  if(firstDoor&&!arcade&&S.utilities!==false){
    const right=firstDoor.a1+.75<W-.8&&!lay[0].some(o=>o!==firstDoor&&o.w&&firstDoor.a1+.75>o.a0-.3&&firstDoor.a1+.75<o.a1+.3);
    const u=right?firstDoor.a1+.75:firstDoor.a0-.75;
    if(u>.5&&u<W-.5&&!lay[0].some(o=>o!==firstDoor&&o.w&&u>o.a0-.3&&u<o.a1+.3))utilities(f,rand,{u,ground:pave(u),z:zf[1]-.24,u1:spec.pipe==='right'?W-.2:.2});
  }

  // ---- Tables before a café ----------------------------------------------------------
  if(spec.tables)for(const t of spec.tables){
    const u=t.u,v=-(t.out??1.15),g0=pave(u),steel=rgb('3b3f41'),wood=shade(rgb('7a5a3c'),rand(.9,1.1));
    f.slab(u-.33,u+.33,v-.33,v+.33,g0+.71,g0+.74,rgb('d9d5cb'),NEAR);f.slab(u-.025,u+.025,v-.025,v+.025,g0+.03,g0+.71,steel,NEAR);
    f.slab(u-.2,u+.2,v-.2,v+.2,g0,g0+.03,steel,NEAR);
    for(const s of [-1,1]){
      const cu=u+s*.62;
      f.slab(cu-.2,cu+.2,v-.2,v+.2,g0+.43,g0+.46,wood,NEAR);f.slab(cu+s*.18-.015,cu+s*.18+.015,v-.2,v+.2,g0+.46,g0+.88,wood,NEAR);
      for(const a of [-1,1])for(const b of [-1,1])f.slab(cu+a*.17-.014,cu+a*.17+.014,v+b*.17-.014,v+b*.17+.014,g0,g0+.43,steel,CLOSE);
    }
    // A cup, a glass, an ashtray.
    f.slab(u-.2,u-.11,v-.05,v+.04,g0+.74,g0+.8,rgb('f1ede2'),CLOSE);f.slab(u+.1,u+.16,v+.06,v+.12,g0+.74,g0+.86,rgb('c9d9dc'),CLOSE);
    env.obstacle?.(...f.P(u,v,0).slice(0,2),.5,base+g0+.9,base+g0);
    if(t.pot)pot(f,rand,u+(t.pot>0?1.25:-1.25),-.4,g0,1.5,2);
  }

  // ---- What the car meets, and the roof against the rain ------------------------------
  const corners=[f.P(0,0,0),f.P(W,0,0),f.P(0,D,0),f.P(W,D,0)],xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
  Object.assign(record,{x0:Math.min(...xs),y0:Math.min(...ys),x1:Math.max(...xs),y1:Math.max(...ys),top:base+top,foot:base+foot});
  env.shelters?.push([record.x0-.4,record.y0-.4,record.x1+.4,record.y1+.4,base+top+1.4]);
  if(env.obstacle){
    const hit=(u,v)=>env.obstacle(...f.P(u,v,0).slice(0,2),.27,base+top+1.4,base+foot);
    for(let u=0;u<=W+.01;u+=W/Math.ceil(W/.8)){
      if(!(passage&&u>passage.a0+.1&&u<passage.a1-.1)){hit(u,0);hit(u,D)}
    }
    for(let v=.8;v<D;v+=.8){
      if(leftOpen)hit(0,v);
      if(rightOpen)hit(W,v);
      if(passage){hit(passage.a0-.1,v);hit(passage.a1+.1,v)}
    }
  }
  // Counts: boxes and soft splats by the distance they are drawn to.
  const counts={total:cloud.count-first,boxes:0,soft:0,far:0,near:0,close:0};
  for(let i=first;i<cloud.count;i++){
    const layer=cloud.data[15*i+11];
    if(isBox(cloud.data,i))counts.boxes++;else counts.soft++;
    if(layer===15)counts.close++;else if(layer===12)counts.near++;else counts.far++;
  }
  record.counts=counts;record.first=first;record.count=cloud.count-first;
  return record;
}
