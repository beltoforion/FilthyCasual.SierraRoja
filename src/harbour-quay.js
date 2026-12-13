// What stands and lies on the quay of Puerto del Faro (the plan is in harbour.js;
// the helpers come from harbour-build.js): the harbour master's hut, the terrace
// of fishermen's stores, the open fish hall, a boat hauled out on props, trailers
// and upturned dinghies, and the working gear, clustered at the berths within
// the strip along the edge; the lane behind it stays clear. Also the foot of the
// lighthouse: its plinth, steps, door and the keeper's store.
//
// The buildings are boxes (README "Quader", buildings/kit.js): walls of plaster with stone
// at the corners, roofs of tiles or iron, doors of planks. The gear is hard-edged plates
// (plate in harbour-build.js).
import {TAU,random,rgb,shade} from './cloud.js';
import {smooth} from './regions.js';
import {quayLevel as Q,moleLevel,mole,molePath,moleHeight,lighthouseAt,slip,slipHeight,quayPoint,partAt,harbourHut,harbourStores,harbourHall,hauledBoat,
  hutLamp,wallLamps,quayPlan} from './harbour.js';
import {buildBoat} from './harbour-boats.js';
import {boxDemoOn,addBoxDemo} from './box-demo.js';
import {makeFrame as kitFrame,pierce,roofPlane,ridge as ridgeTiles,FAR,NEAR,CLOSE,PLASTER} from './buildings/kit.js';
import {roomCode} from './buildings/house-shader.js';
import {lighthouseDoor,lighthouseRadius} from './lighthouse.js';
import {isBox} from './engine/splat-format.js';
// How many boxes and soft splats lie in the land from one index to another.
export function boxesIn(land,from,to){
  let boxes=0;for(let n=from;n<to;n++)if(isBox(land.data,n))boxes++;
  return {boxes,soft:to-from-boxes};
}

const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(c=>c/l)};
const whitewash=rgb('c6c1b4'),tile=rgb('a25a3d'),doorBlue=rgb('3f6a8c');

export function furnishQuay(kit){
  const {land,route,forest,obstacle,ground,rand,pick,add,stroke,bar,post,plate,flag,panel,disc,block,blockLine,mirror,glow,lit,noise,mix,tones,wallLantern}=kit;
  const {ashlar,copingTone,iron,rusty,rust,timber,oldTimber,hemp,weed,jointTone}=tones;
  // A frame on the quay: u along the face, v inland, z above the quay.
  const frameAt=(x,y,tx,ty,nx,ny,base=Q)=>({x,y,tx,ty,nx,ny,base,along:Math.atan2(ty,tx),
    at:(u,v,z=0)=>[x+tx*u-nx*v,y+ty*u-ny*v,base+z],U:[tx,ty,0],V:[-nx,-ny,0]});
  const frame=(s,back)=>{const p=quayPoint(s,back);return frameAt(p.x,p.y,p.tx,p.ty,p.nx,p.ny)};
  // An upright board in a frame: its middle, the wall's outward normal, half width and height.
  const wallBoard=(P,n,hw,hh,c,o={})=>plate(P,n,[0,0,1],hw,hh,o.flat?c:shade(c,lit(n[0],n[1])),{corners:o.corners??.93,layer:o.layer??12,op:o.op??.97});
  // What lies under something else (the board of the name sign by the mole's root, under its
  // letters) is marked by its corner value: render.js leaves the colour to what lies on it.
  const under=.975;

  // ---- Buildings ----
  // The hut, the stores, the hall and the keeper's store are boxes (README "Quader", the parts
  // and surfaces of the building kit, buildings/kit.js): walls of plaster round their openings,
  // gables, roofs of tiles or of corrugated iron, a stone plinth and stone at the corners,
  // doors of planks, windows with frames, bars and shutters. Each part keeps the place, size
  // and colour of the plates it replaces. They draw from a stream of their own; the harbour's
  // stream moves on by as much as each took from it when it was built of plates, so that the
  // gear after it keeps its place and colour.
  const own=random(29411),skip=n=>{for(let i=0;i<n;i++)rand(0,1)};
  // How many boxes and soft splats each building is made of (tests/harbour-houses.mjs).
  const houses=route.harbourHouses??=[],tally=(h,from)=>{const t=boxesIn(land,from,land.count);h.boxes+=t.boxes;h.soft+=t.soft};
  const house=(name,from)=>{const h={name,boxes:0,soft:0};tally(h,from);houses.push(h)};
  const wallThick=.25;
  // A plank door in the opening of a wall (w: a wall of a shed, t its place along the wall's T):
  // planks set back in the reveal over the dark of the doorway, a frame, iron straps, a
  // lintel board, and over it by choice a lintel of stone. flush: a hatch on the wall's face,
  // where there is no opening.
  function door(w,t,hw,h,tone,{leaves=2,lintel=true,z0=0,flush=false}={}){
    const g=w.g,uc=w.u(t),d=flush?-.045:.1,e0=w.sign,f0=flush?-.06:-.016,f1=flush?-.008:wallThick;
    if(!flush)g.slab(uc-hw-.03,uc+hw+.03,d+.04,d+.07,z0,z0+h,shade(jointTone,1.2),FAR);
    const planks=Math.max(2,Math.round(2*hw/.2)),pw=2*hw/planks;
    for(let k=0;k<planks;k++){
      const a=uc-hw+k*pw;
      g.slab(a+.006,a+pw-.006,d,d+.04,z0,z0+h-.012,shade(tone,own(.86,1.08)*(1-.25*smooth((.5-own(0,1)*h)/.5))),FAR);
      // Sun and salt have taken the paint off the foot of the door.
      if(k%2===0)g.slab(a+.01,a+pw-.01,d-.006,d,z0,z0+.3,shade(mix(tone,rgb('8a8171'),.6),own(.85,1.05)),NEAR);
    }
    for(const e of [-1,1]){
      g.slab(uc+e*(hw+.05)-.05,uc+e*(hw+.05)+.05,f0,f1,z0,z0+h+.1,shade(oldTimber,1.05),NEAR);
      for(const z of [.35,h-.35])if(leaves===2||e*e0<0)g.slab(uc+e*(hw-.32)-.3,uc+e*(hw-.32)+.3,d-.012,d,z0+z-.022,z0+z+.022,shade(iron,1.1),NEAR);
    }
    g.slab(uc-hw-.1,uc+hw+.1,f0,f1,z0+h,z0+h+.1,shade(oldTimber,1.05),NEAR);
    if(lintel){
      g.slab(uc-hw-.3,uc+hw+.3,-.04,.05,z0+h+.1,z0+h+.33,shade(ashlar,1.12),NEAR);
      g.slab(uc-hw-.3,uc+hw+.3,-.03,-.016,z0+h+.083,z0+h+.1,shade(ashlar,.6),CLOSE);
    }
    const knob=uc+e0*(leaves===2?.07:hw-.14);
    g.slab(knob-.03,knob+.03,d-.024,d,z0+h*.48-.03,z0+h*.48+.03,shade(iron,1.5),CLOSE);
  }
  // A window: a pane of dark glass set back in the reveal (lit warm when it gets dark), the sky
  // in its upper panes, a frame and a cross of glazing bars, a stone sill; shutters on request.
  function windowIn(w,t,zc,hw,hh,tone,{shutters=null,lit:on=true}={}){
    const g=w.g,uc=w.u(t),d=.08,pane={layer:8,material:roomCode({tone:1,lit:on,glow:true})};
    g.slab(uc-hw,uc+hw,d+.02,d+.05,zc-hh,zc+hh,rgb('1c262b'),pane);
    const sky=[uc+w.sign*-hw*.83,uc+w.sign*-hw*.07].sort((p,q)=>p-q);
    g.slab(sky[0],sky[1],d+.012,d+.02,zc+hh*.09,zc+hh*.81,rgb('415761'),{...pane,layer:12});
    for(const e of [-1,1]){
      g.slab(uc+e*hw-.035,uc+e*hw+.035,-.018,d+.02,zc-hh-.035,zc+hh+.035,tone,NEAR);
      g.slab(uc-hw-.035,uc+hw+.035,-.018,d+.02,zc+e*hh-.035,zc+e*hh+.035,tone,NEAR);
    }
    g.slab(uc-.014,uc+.014,d-.012,d+.012,zc-hh,zc+hh,tone,NEAR);g.slab(uc-hw,uc+hw,d-.012,d+.012,zc-.014,zc+.014,tone,NEAR);
    g.slab(uc-hw-.12,uc+hw+.12,-.08,d+.02,zc-hh-.125,zc-hh-.035,shade(ashlar,1.15),NEAR);
    if(shutters)for(const e of [-1,1])for(let k=0;k<3;k++){
      const u=uc+e*(hw+.06+(k+.5)*hw*.3);
      g.slab(u-hw*.15+.004,u+hw*.15-.004,-.04,-.018,zc-hh-.02,zc+hh+.02,shade(shutters,own(.88,1.06)),NEAR);
    }
  }
  // A lamp on a wall (lit when the harbour's lamps are): a small lantern of the harbour's
  // kind on its bracket; under a roof (n upright) an enamel shade on its flex, and the bulb.
  function wallLight(l,n){
    const [x,y,z]=[l.lx,l.ly,l.lz];
    if(n[2]<.5){wallLantern([x,y,z],n,.3);return}
    stroke([x,y,z+.12],[x,y,z+.3],.012,iron,{layer:12});
    disc(x,y,z+.1,.13,shade(rgb('2f4a44'),1.1));
    add(x,y,z+.02,.06,.06,.07,rgb('d9d2bd'),0,.9,12);
    glow(x,y,z+.02,.08,.08,.08,rgb('fff0cf'),.98);
    glow(x,y,z,.42,.42,.36,rgb('ffdeb3'),.28);
  }
  // A shed with a pitched roof. f: its frame (front towards -v); hu, hv: half sizes along
  // u and v; ridge 'u' or 'v': which way the ridge runs. walls: which of front, back,
  // left (-u), right (+u) to build; openings in each: [t0,t1,z0,z1] along its T. lining:
  // the colour of a wall's inner face, where one sees it (the open hall).
  // Returns its walls, each with its frame of the building kit (g: u along the wall from its
  // middle, left to right seen from outside, v into the wall, z up from the quay) and u(t).
  function shed(f,{hu,hv,eave,rise,ridge='u',wall=whitewash,roof=tile,walls=['front','back','left','right'],sheet=false,quoins=true,overhang=.28,openings={},lining={}}){
    const sides={front:{n:[f.nx,f.ny],T:f.U,c:f.at(0,-hv),hw:hu,gable:ridge==='v'},back:{n:[-f.nx,-f.ny],T:f.U,c:f.at(0,hv),hw:hu,gable:ridge==='v'},
      left:{n:[-f.tx,-f.ty],T:f.V,c:f.at(-hu,0),hw:hv,gable:ridge==='u'},right:{n:[f.tx,f.ty],T:f.V,c:f.at(hu,0),hw:hv,gable:ridge==='u'}};
    for(const w of Object.values(sides)){
      const U=[-w.n[1],w.n[0]];
      w.sign=Math.sign(U[0]*w.T[0]+U[1]*w.T[1]);w.u=t=>w.sign*t;
      w.g=kitFrame(land,w.c.slice(0,2),Math.atan2(U[1],U[0]),f.base);
    }
    const has=key=>walls.includes(key),wt=wallThick;
    for(const key of walls){
      const w=sides[key],g=w.g,hw=w.hw,side=key==='left'||key==='right';
      // The side walls run between the front and the back; those carry the corners. An open
      // front stands on posts at its corners (the hall): the side walls begin behind them.
      const t0=side?-hw+wt:-hw,t1=side&&has('back')?hw-wt:hw;
      const [ua,ub]=[w.u(t0),w.u(t1)].sort((p,q)=>p-q);
      const holes=(openings[key]??[]).map(([a,b,z0,z1])=>{const [p,q]=[w.u(a),w.u(b)].sort((m,n)=>m-n);return {a0:p,a1:q,z0,z1}}).sort((p,q)=>p.a0-q.a0);
      // Plaster round the openings, to the eaves; over them a gable to the roof.
      // (pierce takes the openings side by side: only those below the eaves here.)
      const low=holes.filter(o=>o.z0<eave);
      pierce(ua,ub,-.08,eave,low,(a,b,z0,z1)=>g.slab(a,b,0,wt,z0,z1,wall,PLASTER));
      if(lining[key])pierce(ua,ub,0,eave,low,(a,b,z0,z1)=>g.slab(a,b,wt,wt+.02,z0,z1,lining[key],FAR));
      if(w.gable){
        // A frame across the wall: u out of it, v along it from its left end.
        const U=[-w.n[1],w.n[0]],gf=kitFrame(land,[w.c[0]-U[0]*hw,w.c[1]-U[1]*hw],Math.atan2(w.n[1],w.n[0]),f.base);
        const pf=rise/hw,step=.22,cut=holes.filter(o=>o.z1>eave).map(o=>({...o,a0:o.a0+hw,a1:o.a1+hw}));
        for(let z=0;z<rise-.05;z+=step){
          const top=Math.min(rise,z+step),a=top/pf,b=2*hw-top/pf;
          if(b-a>.3)pierce(a,b,eave+z,eave+top,cut,(p,q,z0,z1)=>gf.slab(-wt,0,p,q,z0,z1,wall,PLASTER));
        }
        const len=Math.hypot(hw,rise),board=shade(rgb('d6cfbd'),.92);
        for(const [v0,dir,proud] of [[0,1,.012],[2*hw,-1,.024]]){
          // Under each slope a band a finger proud of the wall closes the steps of the courses
          // (low ones, so that the band stays narrow; its top a little inside the roof), and the
          // verge board lies on it with the dark of its shadow under it.
          const s=[0,dir*hw/len,rise/len],nn=[0,-dir*rise/len,hw/len],P=(u,down)=>[u,v0+s[1]*len/2-nn[1]*down,eave+s[2]*len/2-nn[2]*down];
          gf.free(P(-wt/2,.17),[len/2,wt/2+proud,.14],[0,dir*hw,rise],nn,wall,PLASTER);
          gf.free(P(proud+.012,.15),[len/2+.06,.012,.1],[0,dir*hw,rise],nn,board,NEAR);
          gf.free(P(proud+.006,.262),[len/2+.06,.006,.012],[0,dir*hw,rise],nn,shade(board,.7),CLOSE);
        }
      }
      // A course of stone at the foot; at the corners of the building it reaches round them.
      const plinth=mix(wall,rgb('6a675f'),.6),doors=holes.filter(o=>o.z0<.3).map(o=>({...o,a0:o.a0-.06,a1:o.a1+.06}));
      for(let t=-hw;t<hw-.05;){
        const L=Math.min(own(.9,1.3),hw-t);
        // (The front and the back reach round the corners where a side wall meets them.)
        const ta=t-(!side&&t===-hw&&has('left')?.02:0),tb=t+L+(!side&&t+L>=hw-1e-9&&has('right')?.02:0);t+=L;
        const [a,b]=[w.u(ta),w.u(tb)].sort((p,q)=>p-q);
        pierce(a,b,-.08,.305,doors,(p,q,z0,z1)=>g.slab(p,q,-.02,.06,z0,z1,shade(plinth,own(.97,1.03)),NEAR));
      }
      // Stone at the corners, long and short in turn, the side walls' a little prouder.
      if(quoins)for(const e of [-1,1])for(let z=.3,k=0;z<eave-.2;z+=.3,k++){
        const L=quoins==='straight'?.27:k%2?.2:.33,out=side?.036:.03;
        const [a,b]=e>0?[hw-L,hw+out]:[-hw-out,-hw+L];
        g.slab(a,b,-out,.05,z+.01,z+.29,shade(ashlar,own(1.02,1.2)),NEAR);
      }
      // A patch where the plaster has come off.
      {
        const t=own(-.6,.6)*hw,z=own(.6,eave-.6),u=w.u(t);
        if(!holes.some(o=>u+.4>o.a0-.03&&u-.4<o.a1+.03&&z+.3>o.z0-.03&&z-.3<o.z1+.03))
          for(let k=0;k<3;k++){const c=u+own(-.2,.2),hl=own(.12,.2),zz=z+(k-1)*.17;g.slab(c-hl,c+hl,-.012,.02,zz-.075,zz+.075,shade(ashlar,own(.95,1.15)),NEAR)}
      }
    }
    // The roof: two planes of tiles (SURFACE.tiles, with the tiles at the eaves and the verges)
    // and a ridge of half-round tiles, or sheets of corrugated iron with their ribs; a dark
    // underlay under it.
    const R=ridge==='u'?[f.tx,f.ty]:[-f.nx,-f.ny],Sd=ridge==='u'?[-f.nx,-f.ny]:[f.tx,f.ty];
    const hs=ridge==='u'?hv:hu,hr=(ridge==='u'?hu:hv)+overhang,mid=f.at(0,0);
    const rf=kitFrame(land,mid.slice(0,2),Math.atan2(R[1],R[0]),f.base),across=Math.sign(-R[1]*Sd[0]+R[0]*Sd[1]);
    const run=hs+overhang,ze=eave-rise*overhang/hs,zr=eave+rise;
    for(const e of [-1,1]){
      const ve=across*e*run,len=Math.hypot(run,zr-ze),s=[0,-ve/len,(zr-ze)/len],n=[0,Math.sign(ve)*(zr-ze)/len,run/len];
      const at=(u,t,h)=>[u,ve+s[1]*t+n[1]*h,ze+s[2]*t+n[2]*h];
      rf.free(at(0,len/2,-.13),[hr-.03,len/2-.03,.01],[1,0,0],n,shade(jointTone,1.1),FAR);
      if(!sheet){roofPlane(rf,own,{u0:-hr,u1:hr,ve,ze,vr:0,zr,tile:roof,detail:true});continue}
      for(let r=-hr;r<hr-.05;r+=.95)for(const [d0,d1] of [[0,len*.52],[len*.5,len]]){
        const rm=Math.min(r+.475,hr-.2),n1=noise(rm*.7+mid[0],d0+mid[1]),lift=d0?0:.012;
        const c=mix(shade(roof,own(.92,1.06)),rust,n1>.6?.5*(n1-.6)/.4:0);
        rf.free(at(rm,len-(d0+d1)/2,lift+.01),[.505,(d1-d0)/2+.02,.01],[1,0,0],n,c,FAR);
        for(const o of [-.24,0,.24])rf.free(at(rm+o,len-(d0+d1)/2,lift+.026),[.02,(d1-d0)/2-.02,.006],[1,0,0],n,shade(roof,.72),NEAR);
      }
    }
    if(sheet)rf.slab(-hr,hr,-.12,.12,zr-.02,zr+.08,shade(roof,.9),FAR);
    else ridgeTiles(rf,own,{u0:-hr,u1:hr,v:0,z:zr+.04,tile:shade(tile,.95)});
    // The walls stop a car; the meteor knows the shed as a building.
    const corner=[[-hu,-hv],[hu,-hv],[hu,hv],[-hu,hv]].map(([u,v])=>f.at(u,v));
    const lines={front:[0,1],right:[1,2],back:[2,3],left:[3,0]};
    for(const key of walls){const [i,j]=lines[key];blockLine(corner[i][0],corner[i][1],corner[j][0],corner[j][1],.45,.7,f.base+eave+rise+.12,f.base)}
    const xs=corner.map(p=>p[0]),ys=corner.map(p=>p[1]);
    route.rainShelters.push([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys),f.base+eave+rise]);
    return sides;
  }

  // ---- Gear ----
  // A fish box: an open tray with a rim and hand holes; `fill`: ice and fish in it, or empty.
  const boxTones=['3f6a8c','d8d2c4','b9683a'].map(rgb);
  function tray(x,y,z,a,c,open,fill=false){
    const ca=Math.cos(a),sa=Math.sin(a),hl=.4,hw=.225,h=.2;
    for(const [du,dv,w,o] of [[1,0,hw,hl],[-1,0,hw,hl],[0,1,hl,hw],[0,-1,hl,hw]]){
      const nx=ca*du-sa*dv,ny=sa*du+ca*dv;
      panel(x+nx*o,y+ny*o,z+h/2,nx,ny,w,h/2-.004,shade(c,lit(nx,ny)*rand(.9,1.06)),.9);
      // The rim and, at the ends, the hand hole.
      panel(x+nx*(o+.008),y+ny*(o+.008),z+h-.02,nx,ny,w+.012,.02,shade(c,lit(nx,ny)*1.12),.8);
      if(du)panel(x+nx*(o+.006),y+ny*(o+.006),z+h-.075,nx,ny,.07,.022,shade(c,.3),.5);
    }
    if(!open)return;
    flag(x,y,z+(fill?h-.05:.03),a,hl-.02,hw-.02,fill?shade(rgb('dfe6e8'),rand(.9,1.02)):shade(c,.5),.8);
    if(fill)for(let k=0;k<5;k++)flag(x+rand(-.25,.25)*ca,y+rand(-.25,.25)*sa,z+h-.04,a+rand(-.5,.5),.13,.035,shade(rgb('8fa0a8'),rand(.8,1.2)),.1);
  }
  // A stack of fish boxes, four to six high, some askew.
  function trays(x,y,a,n,tone=pick(boxTones)){
    for(let k=0;k<n;k++){
      const askew=rand(0,1)<.3?rand(-.2,.2):rand(-.03,.03);
      tray(x+rand(-.02,.02),y+rand(-.02,.02),Q+k*.2,a+askew,rand(0,1)<.75?tone:pick(boxTones),k===n-1,k===n-1&&rand(0,1)<.4);
    }
    add(x,y,Q+n*.1,.3,.17,n*.08,shade(tone,.5),a,.995,8);
    obstacle(x,y,.42,Q+n*.2,Q);
  }
  // A barrel or an oil drum.
  function barrel(x,y,c,hoop,r=.27,h=.84){
    for(let k=0;k<10;k++){
      const a=TAU*k/10,ca=Math.cos(a),sa=Math.sin(a);
      panel(x+r*ca,y+r*sa,Q+h/2,ca,sa,r*Math.tan(Math.PI/10)+.006,h/2,shade(c,lit(ca,sa)*rand(.9,1.06)),.9);
      for(const z of [.2*h,.5*h,.8*h])panel(x+(r+.008)*ca,y+(r+.008)*sa,Q+z,ca,sa,r*Math.tan(Math.PI/10)+.008,.016,shade(hoop,lit(ca,sa)),.8);
    }
    disc(x,y,Q+h-.02,r*.96,shade(c,.85));
    disc(x+r*.5,y,Q+h-.015,.04,shade(iron,1.2));
    add(x,y,Q+h/2,r*.7,r*.7,h*.4,shade(c,.7),0,.995,8);
    obstacle(x,y,.36,Q+h,Q);
  }
  // A heap of net: a low mound of thin dark strands, with a few small dull floats.
  function netHeap(x,y,r,tone){
    // A low mound of fine mesh, with the cork line laid over it.
    const height=d=>.3*r*Math.pow(Math.max(0,1-(d/r)**2),.9)+.02;
    const lobes=[0,1,2,3,4,5].map(k=>({a:TAU*k/6+rand(-.3,.3),d:r*rand(.3,.5),r:r*rand(.42,.56)}));
    const inside=(u,v)=>Math.hypot(u,v)<r*.55||lobes.some(l=>Math.hypot(u-l.d*Math.cos(l.a),v-l.d*Math.sin(l.a))<l.r*.92);
    add(x,y,Q+.13*r,r*.5,r*.46,.13*r,shade(tone,.62),rand(0,TAU),.985,8);
    for(const l of lobes)add(x+l.d*Math.cos(l.a),y+l.d*Math.sin(l.a),Q+height(l.d)*.4,l.r*.62,l.r*.55,height(l.d)*.45+.02,shade(tone,rand(.58,.72)),l.a,.98,8);
    // The mesh: two sets of fine strands that cross a hand apart and follow the mound.
    const g=.13,turn=rand(0,TAU),c0=Math.cos(turn),s0=Math.sin(turn);
    const W=(u,v,lift=.014)=>[x+c0*u-s0*v,y+s0*u+c0*v,Q+height(Math.hypot(u,v))+lift];
    for(const dv of [.55,-.55]){
      const n=Math.hypot(1,dv),ex=1/n,ey=dv/n;
      for(let i=-Math.ceil(1.1*r/g);i<=Math.ceil(1.1*r/g);i++)for(let t=-1.1*r;t<1.1*r;t+=.3){
        const u0=ex*t-ey*i*g,v0=ey*t+ex*i*g,u1=u0+ex*.33,v1=v0+ey*.33;
        if(inside(u0,v0)&&inside(u1,v1))stroke(W(u0,v0),W(u1,v1),.0065,shade(tone,rand(1.2,1.55)),{layer:12});
      }
    }
    // The cork line: floats on a rope, in a curve across the heap.
    let last=null;
    for(let k=0;k<=12;k++){
      const t=k/12-.5,P=W(1.5*r*t,.28*r*Math.sin(t*5)+.12*r,.04);
      if(last)stroke(last,P,.008,rgb('c9b88f'),{layer:12});
      add(P[0],P[1],P[2]+.012,.05,.034,.03,shade(rgb(k%3?'b5793f':'d8cdb0'),rand(.9,1.05)),turn,.995,12);
      last=P;
    }
    obstacle(x,y,r*.7,Q+.3*r+.1,Q);
  }
  // A coil of rope: rings laid on one another.
  function coil(x,y,z,c,r=.3){
    const turns=3,thick=.055,n=10,chord=Math.tan(Math.PI/n);
    // The wall of the coil: a turn of rope on another, each a ring of upright faces.
    for(let t=0;t<turns;t++)for(let k=0;k<n;k++){
      const a=TAU*(k+.5*t)/n,nx=Math.cos(a),ny=Math.sin(a),rr=r-(t===turns-1?.012:0);
      panel(x+nx*rr,y+ny*rr,z+thick*(t+.5),nx,ny,rr*chord+.004,thick/2-.004,shade(c,lit(nx,ny)*(t%2?.86:1)*rand(.9,1.06)),.7);
    }
    // Its top: three rings that lie flat, with the dark of the lay between them, and the hole.
    for(const [rr,tone] of [[r-.03,1.08],[r-.095,.9],[r-.16,1]])for(let k=0;k<n;k++){
      const a=TAU*(k+.3)/n;
      flag(x+rr*Math.cos(a),y+rr*Math.sin(a),z+turns*thick+.002,a+Math.PI/2,rr*chord+.006,.027,shade(c,lit(0,0,1)*tone*rand(.92,1.06)),.5);
    }
    disc(x,y,z+turns*thick-.012,r-.02,shade(c,.42));
    disc(x,y,z+.012,r+.03,shade(jointTone,1.1));
    // The end of the rope leaves the coil.
    const a=rand(0,TAU);
    stroke([x+r*Math.cos(a),y+r*Math.sin(a),z+.03],[x+(r+.3)*Math.cos(a+.5),y+(r+.3)*Math.sin(a+.5),z+.025],.022,shade(c,.9),{layer:12});
  }
  // A lobster pot: a slatted floor, three hoops and netting over them.
  function pot(x,y,z,a){
    const ca=Math.cos(a),sa=Math.sin(a),hl=.36,r=.24,wood=rgb('8a7658'),net=rgb('2f5f66');
    const P=(u,v,w)=>[x+ca*u-sa*v,y+sa*u+ca*v,z+w];
    flag(x,y,z+.02,a,hl,r,shade(wood,rand(.7,.9)),.6);
    for(const u of [-hl,0,hl])for(let k=0;k<6;k++){
      const b0=Math.PI*k/6,b1=Math.PI*(k+1)/6;
      stroke(P(u,r*Math.cos(b0),r*Math.sin(b0)*1.15+.02),P(u,r*Math.cos(b1),r*Math.sin(b1)*1.15+.02),.016,shade(wood,rand(.9,1.15)),{layer:12});
    }
    for(const b0 of [.35,1.1,Math.PI/2,2.04,2.79])stroke(P(-hl,r*Math.cos(b0),r*Math.sin(b0)*1.15+.02),P(hl,r*Math.cos(b0),r*Math.sin(b0)*1.15+.02),.012,shade(wood,rand(.85,1.1)),{layer:12});
    add(x,y,z+.15,hl*.8,r*.8,.12,shade(net,rand(.8,1.1)),a,.5,8);
  }
  function pots(x,y,a,n){
    for(let k=0;k<n;k++){
      const level=k>=Math.ceil(n*.62)?1:0,i=level?k-Math.ceil(n*.62):k,u=i*.58+level*.29;
      pot(x+u*Math.cos(a)+rand(-.04,.04),y+u*Math.sin(a)+rand(-.04,.04),Q+level*.3,a+Math.PI/2+rand(-.1,.1));
    }
    blockLine(x,y,x+(Math.ceil(n*.62)-1)*.58*Math.cos(a),y+(Math.ceil(n*.62)-1)*.58*Math.sin(a),.4,.5,Q+.9);
  }
  // A pallet, and a stack of them.
  function pallets(x,y,a,n){
    const ca=Math.cos(a),sa=Math.sin(a),wood=rgb('9a8663');
    for(let k=0;k<n;k++){
      const z=Q+k*.145,t=a+rand(-.06,.06),ct=Math.cos(t),st=Math.sin(t);
      for(const v of [-.34,0,.34])block(x-st*v,y+ct*v,z,z+.1,t,.6,.05,shade(wood,rand(.75,1)),{top:null,corners:.9});
      for(const u of [-.5,-.25,0,.25,.5])flag(x+ct*u,y+st*u,z+.125,t+Math.PI/2,.4,.05,shade(wood,rand(.8,1.1)),.9);
    }
    add(x,y,Q+n*.07,.5,.34,n*.06,shade(wood,.55),a,.995,8);
    obstacle(x,y,.6,Q+n*.145,Q);
  }
  // A bench that looks along (dx,dy): timber slats on two square stone blocks.
  function bench(x,y,dx,dy,z=Q){
    const tx=-dy,ty=dx,wood=rgb('6f5a44'),a=Math.atan2(ty,tx);
    for(const side of [-.75,.75])block(x+tx*side,y+ty*side,z,z+.4,a,.13,.22,shade(ashlar,rand(1,1.15)),{corners:.93});
    for(const k of [-1,0,1])flag(x+dx*k*.13,y+dy*k*.13,z+.43,a,1,.055,shade(wood,rand(.9,1.12)),.93);
    for(const zz of [.66,.84])panel(x-dx*.24,y-dy*.24,z+zz,dx,dy,1,.06,shade(wood,rand(.9,1.12)),.93);
    for(const side of [-.75,.75])stroke([x+tx*side-dx*.22,y+ty*side-dy*.22,z+.4],[x+tx*side-dx*.26,y+ty*side-dy*.26,z+.92],.025,iron,{layer:12});
    blockLine(x-tx*.8,y-ty*.8,x+tx*.8,y+ty*.8,.42,.8,z+.94,z);
  }
  // An old anchor set up on a block of stone, with a heap of chain beside it.
  function anchor(x,y,a,z=Q){
    const ca=Math.cos(a),sa=Math.sin(a),c=shade(rusty,.8);
    const P=(u,w,v=0)=>[x+ca*u-sa*v,y+sa*u+ca*v,z+w];
    block(x,y,z,z+.32,a,.78,.32,shade(ashlar,1.05),{top:shade(copingTone,1)});
    bar(P(-.55,.4),P(.75,1.75),.05,c,{step:.3});
    bar(P(.62,1.62,-.55),P(.62,1.62,.55),.04,c,{step:.3,layer:12});
    for(let k=0;k<8;k++){const b0=TAU*k/8;add(...P(.86+.11*Math.cos(b0),1.86+.11*Math.sin(b0)),.025,.02,.025,c,a,.97,12)}
    let last=null;
    for(let k=0;k<=8;k++){
      const b0=-1.25+2.5*k/8,p=P(-.55+.62*(1-Math.cos(b0))*.55,.4+.72*Math.sin(b0)*.9+.25*(1-Math.cos(b0)));
      if(last)stroke(last,p,.05,shade(c,rand(.9,1.1)),{layer:k%2?12:8});
      last=p;
    }
    for(const e of [-1,1]){const b0=e*1.25,p=P(-.55+.62*(1-Math.cos(b0))*.55,.4+.72*Math.sin(b0)*.9+.25*(1-Math.cos(b0)));add(...p,.13,.03,.1,c,a+e*.5,.995,12)}
    for(let k=0;k<34;k++){
      const b0=rand(0,TAU),d=.5*Math.sqrt(rand(0,1)),p=P(-1.5+d*Math.cos(b0),.05+.22*(1-d/.5)+rand(0,.04),d*Math.sin(b0));
      add(...p,.06,.035,.03,shade(rusty,rand(.6,1.05)),rand(0,TAU),.97,12);
    }
    obstacle(x,y,.75,z+1.3,z);obstacle(...P(-1.5,0).slice(0,2),.45,z+1.3,z);
  }
  // A rack of poles on two trestles, with nets hung out to dry.
  function rack(x,y,a,len=3.4){
    const ca=Math.cos(a),sa=Math.sin(a),wood=rgb('8b7558'),P=(u,v,w)=>[x+ca*u-sa*v,y+sa*u+ca*v,Q+w];
    for(const u of [-len/2,len/2]){
      bar(P(u,-.55,0),P(u,0,1.85),.035,wood,{step:.7});
      bar(P(u,.55,0),P(u,0,1.85),.035,wood,{step:.7});
      stroke(P(u,-.32,.8),P(u,.32,.8),.025,wood,{layer:12});
      obstacle(...P(u,0,0).slice(0,2),.5,Q+1.85,Q);
    }
    bar(P(-len/2-.2,0,1.86),P(len/2+.2,0,1.86),.03,wood,{step:.8});
    for(const [v,w] of [[-.3,1.02],[.3,1.02]])bar(P(-len/2,v,w),P(len/2,v,w),.022,wood,{step:.9,layer:12});
    // The net hangs in folds from the top pole.
    const tone=rgb(rand(0,1)<.5?'2c4a44':'3a2f25');
    for(let u=-len/2+.2;u<len/2;u+=.2){
      const drop=.75+.45*noise(u*1.3+x,y),sway=.07*Math.sin(u*5+x);
      panel(...P(u,sway,1.84-drop/2).slice(0,2),Q+1.84-drop/2,-sa,ca,.095,drop/2,shade(tone,rand(.75,1.25)),.3,12,.72);
    }
    for(let k=0;k<9;k++)add(...P(rand(-len/2+.2,len/2-.2),rand(-.06,.06),rand(.95,1.25)),.045,.045,.04,shade(rgb(k%2?'a8632f':'c9c2ad'),rand(.9,1.05)),0,.98,12);
  }
  // A hand crane on the quay edge: a stone foot, an iron post, a jib and its winch.
  function crane(s){
    const f=frame(s,1.7),c=rgb('35464a'),[x,y]=f.at(0,0);
    for(let k=0;k<8;k++){const a=TAU*(k+.5)/8;panel(x+.5*Math.cos(a),y+.5*Math.sin(a),Q+.2,Math.cos(a),Math.sin(a),.212,.2,shade(ashlar,lit(Math.cos(a),Math.sin(a))*rand(.98,1.12)),.9)}
    disc(x,y,Q+.4,.52,shade(copingTone,.95));
    add(x,y,Q+.2,.4,.4,.18,shade(ashlar,.8),0,.995,8);
    post([x,y,Q+.4],[x,y,Q+3.3],.085,c,{layer:8});
    const tip=f.at(.4,-3.1,3.9),heel=f.at(0,0,1.5);
    post(heel,tip,.06,c,{layer:8});
    bar([x,y,Q+3.3],tip,.022,shade(c,.8),{step:.6,layer:12});
    bar(f.at(0,.35,1.2),[x,y,Q+3.25],.03,c,{step:.6,layer:12});
    for(let k=0;k<8;k++){const a=TAU*k/8;add(tip[0]+f.nx*.1*Math.cos(a),tip[1]+f.ny*.1*Math.cos(a),tip[2]-.05+.1*Math.sin(a),.025,.025,.025,iron,0,.97,12)}
    bar([tip[0],tip[1],tip[2]-.1],[tip[0],tip[1],Q+2.3],.01,rgb('5b5d5e'),{step:.6,layer:12});
    add(tip[0],tip[1],Q+2.2,.05,.05,.09,iron,0,.97,12);
    const w=f.at(0,.42,1.05);
    add(w[0],w[1],w[2],.11,.16,.11,shade(rusty,.9),f.along,.995,12);
    stroke(f.at(.2,.42,1.05),f.at(.2,.42,1.35),.016,iron,{layer:12});
    stroke(f.at(.2,.42,1.35),f.at(.36,.42,1.35),.016,iron,{layer:12});
    obstacle(x,y,.62,tip[2],Q);
  }
  // A boat trailer: a spine, an axle with two wheels, a winch post and pads.
  function trailer(f,len){
    const c=shade(rgb('7d8589'),1),P=f.at;
    bar(P(-len/2,0,.42),P(len/2+1,0,.42),.045,c,{step:.8});
    bar(P(-len*.2,-.85,.38),P(-len*.2,.85,.38),.04,c,{step:.6});
    for(const side of [-1,1]){
      const n=[-side*f.nx,-side*f.ny,0],w=P(-len*.2,side*.9,.3);
      plate(w,n,[0,0,1],.3,.3,rgb('1b1b1c'),{corners:0});
      plate(w.map((v,j)=>v+n[j]*.012),n,[0,0,1],.15,.15,rgb('a9aeb0'),{corners:0});
      add(w[0],w[1],w[2],.12,.26,.26,rgb('1b1b1c'),f.along+Math.PI/2,.995,8);
      for(const u of [-len*.35,len*.15])stroke(P(u,side*.45,.44),P(u,side*.3,.62),.035,rgb('4f4a42'),{layer:12});
      obstacle(w[0],w[1],.4,Q+.9,Q);
    }
    stroke(P(len/2+.2,0,.42),P(len/2+.2,0,1.05),.035,c,{layer:12});
    add(...P(len/2+.2,0,1.05),.07,.09,.07,shade(rusty,1),f.along,.995,12);
    stroke(P(len/2+1,0,.42),P(len/2+1,0,.05),.03,c,{layer:12});
    blockLine(...P(-len/2,0).slice(0,2),...P(len/2+1,0).slice(0,2),.5,.8,Q+1.2);
  }

  // ---- The hut, the stores, the hall ----
  {
    const from=land.count,hutFrom=land.count;
    // The harbour master's hut: whitewashed, stone at the corners, a blue door and shutters.
    const f=frame(harbourHut.s,harbourHut.back),hl=harbourHut.halfLength,hw=harbourHut.halfWidth,front=[f.nx,f.ny,0];
    const hut=shed(f,{hu:hl,hv:hw,eave:2.5,rise:1.2,openings:{front:[[-1.73,-.67,0,2.02],[-.02,.82,1,2],[1.68,2.52,1,2]],left:[[-.42,.42,1,2]],right:[[-.42,.42,1,2]]}});
    const fp=(u,z)=>f.at(u,-hw,z),F=hut.front,out=(P,d)=>P.map((v,j)=>v+front[j]*d);
    door(F,-1.2,.5,2,doorBlue,{leaves:1});
    windowIn(F,.4,1.5,.42,.5,rgb('d9d5c8'),{shutters:doorBlue});
    windowIn(F,2.1,1.5,.42,.5,rgb('d9d5c8'),{shutters:doorBlue});
    windowIn(hut.right,0,1.5,.42,.5,rgb('d9d5c8'));
    windowIn(hut.left,0,1.5,.42,.5,rgb('d9d5c8'),{lit:false});
    house('hut',hutFrom);
    wallLight(hutLamp,front);
    const signFrom=land.count;
    // A sign over the door, a life ring, a chimney, a gutter under the eaves and its pipe, and
    // what leans on the wall.
    {
      const u=F.u(-1.2);F.g.slab(u-.62,u+.62,-.03,0,2.29,2.55,rgb('27405f'),NEAR);
      for(let k=0;k<7;k++){const c=F.u(-1.62+k*.14);F.g.slab(c-.04,c+.04,-.036,-.03,2.365,2.475,rgb('e6e1d4'),CLOSE)}
    }
    {
      const u=F.u(-.25);
      for(const [t,d] of [[0,0],[Math.PI/4,.006]]){
        const X=[Math.cos(t),0,Math.sin(t)],Z=[-Math.sin(t),0,Math.cos(t)];
        F.g.free([u,-.018+d,1.45],[.25,.012,.25],X,Z,rgb('d8521f'),NEAR);
        F.g.free([u,-.036+d,1.45],[.14,.006,.14],X,Z,whitewash,NEAR);
      }
    }
    {const [x,y]=f.at(1.9,.5);land.box([x,y,Q+3.575],[.22,.22,.675],f.along,shade(whitewash,.97),PLASTER);land.box([x,y,Q+4.27],[.24,.24,.02],f.along,shade(tile,.8),NEAR)}
    land.boxBeam(out(fp(-hl-.25,2.28),.3),out(fp(hl+.25,2.28),.3),.08,.07,rgb('3d4446'),NEAR);
    land.boxBeam(out(fp(hl-.1,2.26),.28),out(fp(hl-.1,.1),.06),.07,.07,rgb('3d4446'),NEAR);
    for(const [u,c] of [[2.75,'c9b88f'],[2.9,'c9b88f'],[-2.6,'6f5a44']])land.boxBeam(out(fp(u,0),.45),out(fp(u+.05,2.3),.05),.044,.044,rgb(c),NEAR);
    tally(houses.at(-1),signFrom);
    skip(872);
    {const [x,y]=fp(1.25,0);bench(x+front[0]*.45,y+front[1]*.45,front[0],front[1])}
    // A flagpole beside it.
    {
      const [x,y]=f.at(hl+1.6,-hw+.4);
      block(x,y,Q,Q+.3,0,.2,.2,shade(ashlar,1.1));
      for(let k=0;k<4;k++)post([x,y,Q+.3+k*1.725],[x,y,Q+.3+(k+1)*1.725+.01],.045-.004*k,rgb('dcd8cc'),{layer:k?8:12,vary:.02});
      add(x,y,Q+7.26,.06,.06,.06,rgb('c8a13b'),0,.995,12);
      for(let i=0;i<5;i++)for(let j=0;j<3;j++){
        const u=.18+i*.3,wave=.06*Math.sin(i*1.3);
        plate([x+f.tx*u+f.nx*wave,y+f.ty*u+f.ny*wave,Q+6.95-j*.27-.03*i],unit([f.nx+.3*Math.cos(i*1.3)*f.tx,f.ny+.3*Math.cos(i*1.3)*f.ty,0]),[0,0,1],.16,.14,shade(rgb(j===1?'e6e1d4':'27405f'),rand(.92,1.05)),{corners:.9});
      }
      obstacle(x,y,.3,Q+7.32,Q);
    }
    {const [mx,my]=f.at(0,0);mirror(mx,my,Q+1.3,2.6,1.8,1.2,whitewash,.6);mirror(mx,my,Q+3.1,2.8,2,.6,tile,.6)}

    // The fishermen's stores: five gabled sheds in a row, their doors to the quay.
    const st=harbourStores,walls=[rgb('c6c1b4'),rgb('c9bfa6'),rgb('bfc0b8'),rgb('c8c2b2'),rgb('c4b9a2')];
    st.s.forEach((s,i)=>{
      const g=frame(s,st.back),n=[g.nx,g.ny,0],last=st.s.length-1,storeFrom=land.count;
      const S=shed(g,{hu:st.halfWidth,hv:st.halfDepth,eave:2.45,rise:1.25,ridge:'v',wall:walls[i],roof:shade(tile,[1,.92,1.05,.96,1.02][i]),
        walls:['front','back',...(i===0?['left']:[]),...(i===last?['right']:[])],overhang:.12,quoins:i===0||i===last,
        openings:{front:[[-.88,.88,0,2.07]]}});
      const fp=(u,z)=>g.at(u,-st.halfDepth,z),F=S.front;
      door(F,0,.85,2.05,rgb(st.doors[i]));
      // A loft hatch in the gable under a hoist beam, and a number by the door.
      door(F,0,.32,.62,shade(rgb(st.doors[i]),.9),{leaves:1,lintel:false,z0:2.55,flush:true});
      land.boxBeam(fp(0,3.4).map((v,j)=>v+n[j]*.02),fp(0,3.42).map((v,j)=>v+n[j]*.7),.09,.09,oldTimber,NEAR);
      {const u=F.u(1.25);F.g.slab(u-.11,u+.11,-.02,0,1.67,1.83,rgb('e6e1d4'),NEAR);F.g.slab(u-.05,u+.05,-.03,-.02,1.705,1.795,rgb('27405f'),CLOSE)}
      house('store'+i,storeFrom);
      skip([676,551,550,548,678][i]);
      // What hangs and leans outside: a net with its floats, an oar, a buoy on a nail.
      if(i%2)post(fp(-1.55,0).map((v,j)=>v+n[j]*.4),fp(-1.5,2.2).map((v,j)=>v+n[j]*.06),.02,rgb('c9b88f'));
      if(i===2){const [x,y]=fp(-1.2,0);barrel(x+n[0]*.5,y+n[1]*.5,rgb('7b5a3c'),rgb('4a4038'))}
      const [mx,my]=g.at(0,0);
      mirror(mx,my,Q+1.3,1.9,2.6,1.2,walls[i],.5);
    });
    wallLight(wallLamps[1],[frame(st.s[1],0).nx,frame(st.s[1],0).ny,0]);
    wallLight(wallLamps[2],[frame(st.s[3],0).nx,frame(st.s[3],0).ny,0]);

    // The fish hall: open to the quay under a roof of corrugated iron on timber posts.
    const h=harbourHall,g=frame(h.s,h.back),n=[g.nx,g.ny,0],hallFrom=land.count;
    const S=shed(g,{hu:h.halfLength,hv:h.halfDepth,eave:3.15,rise:1.3,wall:rgb('bdb8aa'),roof:rgb('6f7f78'),walls:['back','left','right'],sheet:true,overhang:.45,
      lining:{back:rgb('59574f'),left:rgb('605e56'),right:rgb('605e56')}});
    for(let u=-h.halfLength+.15;u<=h.halfLength;u+=(2*h.halfLength-.3)/4){
      const [x,y]=g.at(u,-h.halfDepth+.15);
      land.box([x,y,Q+.15],[.2,.2,.15],g.along,shade(ashlar,own(1.06,1.14)),NEAR);
      land.box([x,y,Q+1.725],[.1,.1,1.425],g.along,shade(oldTimber,own(1.06,1.14)),FAR);
      obstacle(x,y,.3,Q+3.15,Q);
    }
    for(const e of [-1,1])land.boxBeam(g.at(e*h.halfLength,-h.halfDepth+.15,3.05),g.at(0,-h.halfDepth+.15,3.05),.14,.2,shade(oldTimber,1.05),FAR);
    // Inside: the floor in the shade, a dado of tiles along the back wall, the rail the hooks hang from.
    const inner=h.halfDepth-wallThick-.02;
    for(let u=-h.halfLength+1;u<h.halfLength;u+=2)for(let v=-h.halfDepth+1;v<h.halfDepth;v+=2){
      const [x,y]=g.at(u,v);
      land.box([x,y,Q+.002],[1,1,.01],g.along,shade(rgb('55534e'),own(.95,1.05)),FAR);
    }
    for(let u=-h.halfLength+.3;u<h.halfLength-.2;u+=.6){const [x,y]=g.at(u+.3,inner-.0075);land.box([x,y,Q+.6],[.292,.0075,.59],g.along,shade(rgb('7f8a86'),own(.7,.78)),NEAR)}
    for(const e of [-1,1]){const [x,y]=g.at(e*(h.halfLength-.4)/2,inner-.02);land.box([x,y,Q+2.25],[(h.halfLength-.4)/2,.012,.03],g.along,shade(iron,1.3),NEAR)}
    house('hall',hallFrom);
    const hall=houses.at(-1);
    skip(600);
    for(const [u,v,k] of [[-5.8,2.9,5],[-4.9,2.9,6],[-4,2.95,4],[-5.6,1.9,3],[1.2,3,5],[2.1,3,6],[3,2.95,5],[3.9,3,3],[5.6,1.2,4],[5.7,2.2,6]]){const [x,y]=g.at(u,v);trays(x,y,g.along+(Math.abs(u)>5?Math.PI/2:0),k)}
    {const [x,y]=g.at(-1.6,2.9);block(x,y,Q,Q+.95,g.along,.9,.5,rgb('d5d9d8'),{top:rgb('c3c9c9')});obstacle(x,y,.9,Q+.95,Q)}
    {const [x,y]=g.at(-2.2,.6);block(x,y,Q,Q+.12,g.along,.45,.45,shade(iron,1.6));stroke([x,y,Q+.12],[x,y,Q+1.3],.035,shade(iron,1.4),{layer:12});disc(x,y,Q+1.32,.17,rgb('d9d5c8'));obstacle(x,y,.5,Q+1.32,Q)}
    {const [x,y]=g.at(4.2,.4);pallets(x,y,g.along+.2,2);trays(x+.05,y,g.along+.2,2)}
    wallLight(wallLamps[3],[0,0,1]);wallLight(wallLamps[4],[0,0,1]);
    // A board on the gable with the hall's name in pale marks.
    const boardFrom=land.count;
    {const L=S.left,u=L.u(-1);L.g.slab(u-1,u+1,-.025,0,2.4,2.8,rgb('27405f'),NEAR);for(let k=0;k<5;k++){const c=L.u(-1.56+k*.28);L.g.slab(c-.085,c+.085,-.033,-.025,2.5,2.7,rgb('e6e1d4'),CLOSE)}}
    tally(hall,boardFrom);
    {const [mx,my]=g.at(0,0);mirror(mx,my,Q+1.6,6,3,1.5,rgb('bdb8aa'),.5);mirror(mx,my,Q+3.9,6.4,3.4,.6,rgb('6f7f78'),.55)}
    kit.count.buildings=land.count-from;
  }

  // ---- A boat hauled out, trailers, dinghies ----
  {
    const from=land.count;
    // On props beside the slipway: keel on blocks, shores under the bilge, a ladder against the side.
    const hb=hauledBoat,f=frame(hb.s,hb.back),lift=Q+1.2;
    buildBoat(kit,{kind:'fisher',x:f.x,y:f.y,heading:f.along,len:hb.len,beam:hb.beam,hull:'2f5a48',trim:'e6e1d4',accent:'8a3a2c',house:'e6e1d4',name:'ROSARIO'},null,lift);
    for(const u of [-2.4,-.4,1.8]){const [x,y]=f.at(u,0);block(x,y,Q,Q+.26,f.along+Math.PI/2,.4,.16,shade(oldTimber,rand(.9,1.1)))}
    for(const side of [-1,1])for(const u of [-2.3,0,2.1]){
      const w=hb.beam*.5*(u>1.5?.62:.92);
      bar(f.at(u,side*(w+.95),0),f.at(u,side*(w-.1),.95),.07,shade(timber,rand(.85,1.05)),{step:.6});
      const [x,y]=f.at(u,side*(w+.95));flag(x,y,Q+.03,f.along,.2,.14,shade(oldTimber,1));
      obstacle(x,y,.3,Q+.95,Q);
    }
    for(const e of [-.22,.22])bar(f.at(-1.2+e,-hb.beam*.5-1.1,0),f.at(-1.2+e,-hb.beam*.5-.05,2.3),.03,rgb('b9a77e'),{step:.8,layer:12});
    for(let k=1;k<8;k++)stroke(f.at(-1.42,-hb.beam*.5-1.1+k*.131,k*.2875),f.at(-.98,-hb.beam*.5-1.1+k*.131,k*.2875),.022,rgb('b9a77e'),{layer:12});
    blockLine(...f.at(-hb.len/2,0).slice(0,2),...f.at(hb.len/2,0).slice(0,2),1.2,1,Q+2.6);
    // A tin of antifouling and a brush on a trestle, the boat's own boxes beside her.
    {const [x,y]=f.at(2.6,-2.5);barrel(x,y,rgb('8a3a2c'),rgb('b9bcbf'),.16,.3)}
    {const [x,y]=f.at(-3.1,2.4);trays(x,y,f.along,3)}
    // Two trailers, one with a small boat on it.
    const t1=frame(117.5,17.2),t2=frame(120.6,17.6);
    trailer(frameAt(t1.x,t1.y,-t1.nx,-t1.ny,t1.tx,t1.ty),4.4);
    buildBoat(kit,{kind:'open',x:t1.x,y:t1.y,heading:t1.along+Math.PI/2,len:4.5,beam:1.75,hull:'e6e1d4',trim:'27405f',accent:'8a3a2c'},null,Q+1.02);
    trailer(frameAt(t2.x,t2.y,-t2.nx,-t2.ny,t2.tx,t2.ty),4);
    // Dinghies turned over on trestles, low at the back of the quay.
    for(const [s,back,turn,hull,trim] of [[9,19,.2,'6d93a8','e6e1d4'],[13.2,19.6,-.12,'e6e1d4','8a3a2c'],[23.5,20.2,.1,'c2a14e','2b2e30']]){
      const p=frame(s,back),a=p.along+Math.PI/2+turn;
      buildBoat(kit,{kind:'row',x:p.x,y:p.y,heading:a,len:3.3,beam:1.3,hull,trim,accent:trim,keelUp:true},null,Q+1.22);
      for(const u of [-.95,.95]){
        const cx=p.x+Math.cos(a)*u,cy=p.y+Math.sin(a)*u;
        flag(cx,cy,Q+.5,a+Math.PI/2,.72,.05,shade(timber,.9));
        for(const e of [-1,1])for(const d of [-.14,.14])stroke([cx-Math.sin(a)*e*.62+Math.cos(a)*d*2,cy+Math.cos(a)*e*.62+Math.sin(a)*d*2,Q],[cx-Math.sin(a)*e*.55,cy+Math.cos(a)*e*.55,Q+.48],.035,shade(timber,.85),{layer:12});
      }
      blockLine(p.x-1.3*Math.cos(a),p.y-1.3*Math.sin(a),p.x+1.3*Math.cos(a),p.y+1.3*Math.sin(a),.7,.7,Q+1.4);
    }
    kit.count.ashore=land.count-from;
  }

  // ---- Gear on the working strip and along the back ----
  {
    const from=land.count,at=(s,back)=>quayPoint(s,back);
    crane(104);
    // By the berths: boxes in stacks (blue, orange and cream in turn), heaps of net, pots, coils, barrels.
    let stack=0;
    for(const [s,back,n,turn] of [[21,3,5,0],[21.9,3.1,4,.1],[21.4,4,6,1.5],[37.6,2.6,5,0],[38.5,2.7,6,.05],[37.9,3.6,4,1.4],[43.4,4.6,3,.3],
      [64.6,2.8,5,0],[65.5,2.9,4,0],[65,3.8,6,1.5],[89,3,4,0],[98.6,3.2,6,0],[99.5,3.3,5,.1],[99,4.2,4,1.5],[107.2,4.4,5,.2],[114.6,2.8,3,0],[132.5,3.4,5,0],[133.4,3.3,4,.1],[145.5,3,4,1.2]]){
      const p=frame(s,back);trays(p.x,p.y,p.along+turn,n,boxTones[[0,2,1][stack++%3]]);
    }
    for(const [s,back,r,tone] of [[26.6,3.6,.95,'2c4a44'],[45.5,2.9,1.1,'3a2f25'],[70,3.4,1.05,'2c4a44'],[88.2,4.6,.9,'3a2f25'],[111.4,2.9,1.1,'2c4a44'],[136.5,3.6,.95,'3a2f25'],[27.6,16.4,1,'2c4a44']]){
      const p=at(s,back);netHeap(p.x,p.y,r,rgb(tone));
    }
    for(const [s,back,n] of [[29.5,2.4,7],[49,3.2,5],[67.6,4.6,6],[86.5,2.6,7],[118.8,3,5],[131.2,5,6]]){const p=frame(s,back);pots(p.x,p.y,p.along,n)}
    for(const [s,back,blue] of [[16.5,1.9,0],[33.5,2,1],[42.4,2.2,0],[56.4,2,1],[72.6,2.1,0],[90.8,2,0],[101.6,2.2,1],[119.4,1.9,0],[138.4,2,1]]){const p=at(s,back);coil(p.x,p.y,Q,blue?rgb('3c5f86'):hemp)}
    for(const s of [44,98,150,176]){const p=molePath.at(s),o=mole.half-1.5;coil(p.x-p.nx*o,p.y-p.ny*o,moleHeight(s),s===98?rgb('3c5f86'):hemp)}
    for(const [s,back,c,hoop] of [[46.6,4.4,'3f6a8c','b9bcbf'],[47.3,4.5,'7b5a3c','4a4038'],[73.8,4.4,'8a3a2c','b9bcbf'],[112.8,4.6,'3f6a8c','b9bcbf'],[113.4,4.2,'2f5a48','b9bcbf'],[143.2,4.4,'7b5a3c','4a4038']]){
      const p=at(s,back);barrel(p.x,p.y,rgb(c),rgb(hoop));
    }
    // On the mole, by the big boat: her boxes and a heap of net.
    for(const [s,o,n] of [[62,2.3,5],[63,2.25,4],[75.5,2.3,6]]){const p=molePath.at(s);trays(p.x-p.nx*o,p.y-p.ny*o,Math.atan2(p.ty,p.tx),n)}
    {const p=molePath.at(70);netHeap(p.x-p.nx*2.2,p.y-p.ny*2.2,.9,rgb('2c4a44'))}
    // Benches that look over the water, drying racks, and at the foot of the lighthouse a bench against the tower.
    for(const [s,back] of [[52,5],[81,5],[15,4.7]]){const p=at(s,back);bench(p.x,p.y,p.nx,p.ny)}
    {const a=146*Math.PI/180,r=3.45;bench(lighthouseAt.x+r*Math.cos(a),lighthouseAt.y+r*Math.sin(a),Math.cos(a),Math.sin(a),moleLevel)}
    {const p=frame(77.5,3.4);rack(p.x,p.y,p.along)}
    {const p=frame(54.2,16.6);rack(p.x,p.y,p.along+.2,3)}
    // Along the back, kept low where one looks from the road to the lighthouse: pallets, oil
    // drums, an old anchor with its chain, a fuel pump, a tap and its hose, a notice board.
    for(const [s,back,n] of [[16.8,20.4,4],[18.3,20.2,2],[27,19.8,5],[94,19.5,4],[95.4,19.6,3]]){const p=frame(s,back);pallets(p.x,p.y,p.along+rand(-.1,.1),n)}
    for(const [s,back,c] of [[20.4,20.8,'2f5f8f'],[21.1,20.6,'8a3a2c'],[20.8,20,'2f5f8f'],[55.6,20.6,'2f5a48'],[56.3,20.4,'2f5f8f'],[92.2,20.4,'8a3a2c']]){
      const p=at(s,back);barrel(p.x,p.y,rgb(c),shade(rgb(c),.7),.29,.88);
    }
    {const p=frame(5.5,17.5);anchor(p.x,p.y,p.along+.5)}
    {
      // The fuel pump on its island, and the tap.
      const p=frame(60,15.2),[x,y]=p.at(0,0);
      block(x,y,Q,Q+.14,p.along,.75,.42,shade(tones.concrete,1.1));
      block(x,y,Q+.14,Q+1.45,p.along,.3,.2,rgb('a8392c'),{top:rgb('c9c5ba')});
      wallBoard([x+p.nx*.21,y+p.ny*.21,Q+1.05],[p.nx,p.ny,0],.2,.16,rgb('d9d5c8'),{flat:true});
      wallBoard([x+p.nx*.22,y+p.ny*.22,Q+1.05],[p.nx,p.ny,0],.14,.07,rgb('20262a'),{flat:true});
      for(let k=0;k<6;k++){const a0=Math.PI*k/6,a1=Math.PI*(k+1)/6;stroke([x+p.tx*(.32+.14*Math.sin(a0)),y+p.ty*(.32+.14*Math.sin(a0)),Q+.95-.5*Math.sin(a0)*.9+.25*Math.cos(a0)],[x+p.tx*(.32+.14*Math.sin(a1)),y+p.ty*(.32+.14*Math.sin(a1)),Q+.95-.5*Math.sin(a1)*.9+.25*Math.cos(a1)],.03,rgb('1d1d1e'),{layer:12})}
      obstacle(x,y,.7,Q+1.35,Q);
      const q=frame(63.5,15.4),[tx,ty]=q.at(0,0);
      stroke([tx,ty,Q],[tx,ty,Q+.9],.04,shade(iron,1.5),{layer:8});add(tx+q.nx*.08,ty+q.ny*.08,Q+.86,.06,.03,.03,rgb('a8873f'),q.along,.995,12);
      for(let t=0;t<2;t++)for(let k=0;k<10;k++){const a0=TAU*k/10,a1=TAU*(k+1.2)/10,r=.3-.08*t;stroke([tx+.5*q.nx+r*Math.cos(a0),ty+.5*q.ny+r*Math.sin(a0),Q+.03+.03*t],[tx+.5*q.nx+r*Math.cos(a1),ty+.5*q.ny+r*Math.sin(a1),Q+.03+.03*t],.03,shade(rgb('3f6a4a'),rand(.85,1.1)),{layer:12})}
      obstacle(tx,ty,.25,Q+.92,Q);
    }
    {
      // The corner by the way in, between the road and the mole's root: granite bollards with a
      // chain along the road side, a stack of lobster pots, and a dinghy turned over on trestles.
      const zAt=(x,y)=>Math.max(Q,ground(x,y)+.04),granite=rgb('8d8a84');
      let last=null;
      for(let k=0;k<7;k++){
        const y=-38.6+3*k,x=646.6+.36*(y+38)+.5,z=zAt(x,y);
        if(partAt(x,y)!=='apron'){last=null;continue}
        block(x,y,z,z+.56,.2,.13,.13,shade(granite,rand(.95,1.05)),{layer:8,corners:.94,vary:.05});
        block(x,y,z+.56,z+.62,.2,.1,.1,shade(granite,1.08),{layer:8,corners:.9});
        obstacle(x,y,.2,z+.62,z);
        const eye=[x,y,z+.5];
        if(last){
          // The chain sags between two of them.
          const from=last,sag=t=>-.24*4*t*(1-t);
          for(let j=0;j<8;j++){
            const t0=j/8,t1=(j+1)/8;
            post(from.map((v,i)=>v+(eye[i]-v)*t0+(i===2?sag(t0):0)),from.map((v,i)=>v+(eye[i]-v)*t1+(i===2?sag(t1):0)),.016,rgb('2e3133'),{layer:12,sides:2});
          }
          blockLine(from[0],from[1],x,y,.12,.5,z+.51,z+.2);
        }
        last=eye;
      }
      {
        // Nine pots: four, three and two.
        const x0=648.9,y0=-38.4,a=.16,z=zAt(x0,y0);
        for(const [level,n] of [[0,4],[1,3],[2,2]])for(let i=0;i<n;i++){
          const u=(i+level*.5)*.54;
          pot(x0+u*Math.cos(a)+rand(-.03,.03),y0+u*Math.sin(a)+rand(-.03,.03),z+level*.29,a+Math.PI/2+rand(-.08,.08));
        }
        blockLine(x0,y0,x0+1.62*Math.cos(a),y0+1.62*Math.sin(a),.42,.5,Q+1.1);
      }
      {
        const x=653.4,y=-36.9,a=.3,z=zAt(x,y);
        buildBoat(kit,{kind:'row',x,y,heading:a,len:3.4,beam:1.32,hull:'9fb8c6',trim:'e6e1d4',accent:'e6e1d4',bottom:'d8d4c8',keel:'3d4a55',keelUp:true},null,z+1.22);
        for(const u of [-.95,.95]){
          const cx=x+Math.cos(a)*u,cy=y+Math.sin(a)*u;
          flag(cx,cy,z+.5,a+Math.PI/2,.72,.05,shade(timber,.9));
          for(const e of [-1,1])for(const d of [-.14,.14])stroke([cx-Math.sin(a)*e*.62+Math.cos(a)*d*2,cy+Math.cos(a)*e*.62+Math.sin(a)*d*2,z],[cx-Math.sin(a)*e*.55,cy+Math.cos(a)*e*.55,z+.48],.035,shade(timber,.85),{layer:12});
        }
        blockLine(x-1.3*Math.cos(a),y-1.3*Math.sin(a),x+1.3*Math.cos(a),y+1.3*Math.sin(a),.7,.7,Q+1.4);
      }
    }
    {
      // The notice board by the way in, and the harbour's name on a board at the roadside.
      const p=frame(2.5,13.8),n=[p.tx,p.ty,0];
      for(const e of [-.7,.7])post(p.at(0,e,0),p.at(0,e,1.9),.045,oldTimber,{layer:8});
      wallBoard(p.at(0,0,1.35),n.map(v=>-v),.72,.45,rgb('2f5a48'));
      for(const [v,z,w,hh] of [[-.4,1.5,.14,.2],[-.05,1.42,.17,.24],[.36,1.52,.13,.18],[.3,1.15,.2,.13],[-.35,1.14,.12,.1]])wallBoard(p.at(-.012,v,z),n.map(c=>-c),w,hh,shade(rgb('dcd8cc'),rand(.9,1.05)),{flat:true});
      obstacle(p.x,p.y,.7,Q+1.9,Q);
      // The name stands on the far side of the mole's root, on the beach beside the way
      // in: from the road one reads it, and it keeps out of the view over the basin.
      const m=molePath.at(4.5),off=mole.half+mole.parapet+1.1,mx=m.x+m.nx*off,my=m.y+m.ny*off,west=[-m.tx,-m.ty,0],T=[-m.nx,-m.ny,0];
      const z0=ground(mx,my),zc=Math.max(Q,z0)+1.95,S=(t,z,out=0)=>[mx+T[0]*t+west[0]*out,my+T[1]*t+west[1]*out,zc+z];
      for(const e of [-1,1]){
        const [qx,qy]=S(e*1.05,0,-.07),zq=ground(qx,qy);
        post([qx,qy,zq],[qx,qy,zc+.42],.055,rgb('d9d5c9'),{layer:8,vary:.02});
        block(qx,qy,zq-.1,zq+.16,m.x?Math.atan2(m.ty,m.tx):0,.16,.16,shade(tones.concrete,1.05),{layer:8});
        obstacle(qx,qy,.3,zc+.55,zq);
      }
      for(const side of [1,-1]){
        const nn=west.map(v=>v*side),B=(t,z,out)=>S(-t*side,z,side*out+(side<0?-.14:0));
        wallBoard(B(0,0,0),nn,1.2,.31,rgb('27405f'),{layer:8,corners:under});
        wallBoard(B(0,0,.012),nn,1.15,.26,rgb('ece7da'),{flat:true,layer:8,corners:.96});
        wallBoard(B(0,-.285,.014),nn,1.15,.012,rgb('27405f'),{flat:true});
        // PUERTO DEL FARO in strokes on a grid of two by four.
        const glyph={P:[[0,0,0,4],[0,4,2,4],[2,4,2,2],[2,2,0,2]],U:[[0,4,0,0],[0,0,2,0],[2,0,2,4]],E:[[0,0,0,4],[0,4,2,4],[0,2,1.5,2],[0,0,2,0]],
          R:[[0,0,0,4],[0,4,2,4],[2,4,2,2],[2,2,0,2],[.8,2,2,0]],T:[[0,4,2,4],[1,4,1,0]],O:[[0,0,0,4],[0,4,2,4],[2,4,2,0],[2,0,0,0]],
          D:[[0,0,0,4],[0,4,1.3,4],[1.3,4,2,3.1],[2,3.1,2,.9],[2,.9,1.3,0],[1.3,0,0,0]],L:[[0,4,0,0],[0,0,2,0]],F:[[0,0,0,4],[0,4,2,4],[0,2,1.5,2]],
          A:[[0,0,0,2.8],[0,2.8,1,4],[1,4,2,2.8],[2,2.8,2,0],[0,1.5,2,1.5]]};
        const text='PUERTO DEL FARO',cell=.146,unitW=.047,unitH=.075,ink=rgb('1f3350');
        [...text].forEach((ch,i)=>{
          for(const [a0,b0,a1,b1] of glyph[ch]??[]){
            const t0=(i-(text.length-1)/2)*cell+(a0-1)*unitW,t1=(i-(text.length-1)/2)*cell+(a1-1)*unitW,h0=(b0-2)*unitH+.02,h1=(b1-2)*unitH+.02;
            const len=Math.hypot(t1-t0,h1-h0),Z=unit([-T[0]*side*(t1-t0),-T[1]*side*(t1-t0),h1-h0]);
            plate(B((t0+t1)/2,(h0+h1)/2,.024),nn,Z,.017,len/2+.014,ink,{corners:.7});
          }
        });
      }
    }
    // The winch at the head of the slipway, and a dinghy on its trolley on the ramp.
    {
      const p=frame(slip.s+slip.half+.7,slip.back-.4),[x,y]=p.at(0,0);
      block(x,y,Q,Q+.9,p.along,.14,.14,shade(iron,1.5));
      add(x-p.tx*.2,y-p.ty*.2,Q+.75,.12,.17,.12,shade(rusty,.95),p.along+Math.PI/2,.995,12);
      stroke([x,y,Q+.8],[x+p.tx*.05,y+p.ty*.05,Q+1.15],.016,iron,{layer:12});
      obstacle(x,y,.35,Q+1.15,Q);
      // The cradle stands on the ramp at its side, level on its four wheels: two bearers
      // across, two beams along, the taller legs downhill.
      const f=frame(slip.s,0),u0=2.35,v0=6.4,[bx,by]=f.at(u0,v0),top=slipHeight(-v0)+.34,wood=shade(oldTimber,1.05);
      const C=(du,dv,z)=>{const q=f.at(u0+du,v0+dv);return [q[0],q[1],z]};
      for(const dv of [-1,1]){
        post(C(-.62,dv,top-.05),C(.62,dv,top-.05),.05,wood);
        for(const du of [-.5,.5]){
          const foot=slipHeight(-(v0+dv))+.1;
          post(C(du,dv,foot),C(du,dv,top-.08),.035,shade(iron,1.4));
          plate(C(du+Math.sign(du)*.06,dv,foot),[f.tx*Math.sign(du),f.ty*Math.sign(du),0],[0,0,1],.1,.1,rgb('2a2b2c'),{corners:0});
        }
      }
      for(const du of [-.36,.36])post(C(du,-1.25,top-.11),C(du,1.25,top-.11),.04,shade(wood,.9));
      buildBoat(kit,{kind:'row',x:bx,y:by,heading:Math.atan2(-f.ny,-f.nx),len:3.5,beam:1.42,hull:'d8d2c4',trim:'2f5a48',accent:'8a3a2c'},null,top+.3);
      blockLine(...f.at(u0,v0-1.5).slice(0,2),...f.at(u0,v0+1.5).slice(0,2),.75,.75,top+1.1,top-.4);
      // The cable: from the winch's drum over the head of the ramp to the cradle.
      const drum=[x-p.tx*.2,y-p.ty*.2,Q+.72],turn=f.at(u0,slip.back+.1,.12),hook=C(0,1.3,top-.1);
      stroke(drum,turn,.012,shade(iron,1.7),{layer:12});stroke(turn,hook,.012,shade(iron,1.7),{layer:12});
      add(turn[0],turn[1],turn[2],.06,.06,.06,shade(iron,1.3),0,.97,12);
    }
    // In front of the stores and along the road side, clear of the lane: a pickup in a
    // marked place, a boat on its trailer, racks of net, pallets, a dinghy turned over.
    {
      const from=land.count;
      const f=frame(harbourStores.s[0]+.5,harbourStores.back-harbourStores.halfDepth-1.28),body=rgb('54748c'),dark=rgb('232527'),glass=rgb('1c262b');
      const box=(u0,u1,hw,z0,z1,c,o)=>{const [cx,cy]=f.at((u0+u1)/2,0);block(cx,cy,Q+z0,Q+z1,f.along,(u1-u0)/2,hw,c,o)};
      const T=[f.tx,f.ty,0],N=[f.nx,f.ny,0],neg=v=>v.map(c=>-c);
      box(-2.2,2.2,.78,.26,.46,dark,{top:null,vary:0});
      box(-2.3,2.3,.86,.44,.88,body,{top:null,corners:.9});
      box(1.2,2.3,.84,.86,.99,body,{top:shade(body,1.08),corners:.9});
      box(-.3,1.2,.8,.86,1.54,body,{top:shade(body,1.12),corners:.9});
      // The bed: its sides and tailgate, the floor, a box and a coil in it.
      for(const side of [-1,1]){const [cx,cy]=f.at(-1.3,side*.83);block(cx,cy,Q+.86,Q+1.14,f.along,1.0,.035,body,{top:shade(body,1.15),corners:.9})}
      {const [cx,cy]=f.at(-2.27,0);block(cx,cy,Q+.86,Q+1.14,f.along+Math.PI/2,.86,.035,body,{top:shade(body,1.15),corners:.9})}
      {const [cx,cy]=f.at(-1.3,0);flag(cx,cy,Q+.9,f.along,.98,.8,rgb('3a3d3f'),.95)}
      {const [cx,cy]=f.at(-.85,.3);tray(cx,cy,Q+.905,f.along+Math.PI/2,boxTones[1],true,true)}
      {const [cx,cy]=f.at(-1.75,-.25);coil(cx,cy,Q+.905,hemp,.24)}
      // Glass, lamps, bumpers, the plate, the wheels.
      plate(f.at(1.208,0,1.25),T,[0,0,1],.7,.2,glass,{corners:.85});
      plate(f.at(-.308,0,1.27),neg(T),[0,0,1],.62,.16,glass,{corners:.85});
      for(const side of [-1,1]){
        const n=side>0?neg(N):N;
        plate(f.at(.45,side*.808,1.25),n,[0,0,1],.6,.19,glass,{corners:.85});
        plate(f.at(.44,side*.812,1.25),n,[0,0,1],.03,.2,body,{corners:.9});
        plate(f.at(.2,side*.868,.74),n,[0,0,1],.012,.2,shade(body,.6),{corners:.5});
        plate(f.at(2.308,side*.6,.72),T,[0,0,1],.14,.07,rgb('e9e4cf'),{corners:.6});
        plate(f.at(-2.312,side*.74,.72),neg(T),[0,0,1],.05,.11,rgb('a3271f'),{corners:.8});
        for(const u of [-1.42,1.45]){
          const w=f.at(u,side*.872,.33);
          plate(w,n,[0,0,1],.33,.33,rgb('1b1b1c'),{corners:0});
          plate(w.map((v,j)=>v+n[j]*.012),n,[0,0,1],.17,.17,rgb('9da2a4'),{corners:0});
          plate(f.at(u,side*.866,.56),n,[0,0,1],.4,.13,shade(body,.35),{corners:.4});
        }
      }
      plate(f.at(2.308,0,.7),T,[0,0,1],.4,.085,dark,{corners:.85});
      plate(f.at(2.33,0,.47),T,[0,0,1],.88,.06,rgb('a9aeb0'),{corners:.8});
      plate(f.at(-2.335,0,.47),neg(T),[0,0,1],.88,.06,rgb('a9aeb0'),{corners:.8});
      plate(f.at(-2.318,0,.66),neg(T),[0,0,1],.2,.05,rgb('e6e1d4'),{corners:.9});
      add(...f.at(0,0,.2),2.6,1,.12,rgb('191a1b'),f.along,.995,8);
      blockLine(...f.at(-1.75,0).slice(0,2),...f.at(1.75,0).slice(0,2),.9,.85,Q+2.2);
      // A boat on its trailer in the last place.
      const g=frame(harbourStores.s[4]-.6,harbourStores.back-harbourStores.halfDepth-1.28);
      trailer(g,4.2);
      buildBoat(kit,{kind:'open',x:g.x,y:g.y,heading:g.along,len:4.3,beam:1.7,hull:'8a3a2c',trim:'e6e1d4',accent:'27405f'},null,Q+1.02);
      for(const [s,back,turn,len] of [[62,19.7,-.06,3.2],[86.6,20,.05,3.4]]){const p=frame(s,back);rack(p.x,p.y,p.along+turn,len)}
      for(const [s,back,n,boxes] of [[81.6,19.6,3,3],[83.1,19.9,5,0],[66.4,20.1,2,2],[4.2,20.2,3,2]]){
        const p=frame(s,back),a=p.along+rand(-.1,.1);pallets(p.x,p.y,a,n);
        if(boxes)for(const e of [-.28,.28])tray(p.x-Math.sin(a)*e,p.y+Math.cos(a)*e,Q+n*.145,a,pick(boxTones),true,e>0);
      }
      {
        const p=frame(90.4,19.4),a=p.along+Math.PI/2-.15;
        buildBoat(kit,{kind:'row',x:p.x,y:p.y,heading:a,len:3.3,beam:1.3,hull:'8a3a2c',trim:'e6e1d4',accent:'e6e1d4',keelUp:true},null,Q+1.22);
        for(const u of [-.95,.95]){
          const cx=p.x+Math.cos(a)*u,cy=p.y+Math.sin(a)*u;
          flag(cx,cy,Q+.5,a+Math.PI/2,.72,.05,shade(timber,.9));
          for(const e of [-1,1])for(const d of [-.14,.14])stroke([cx-Math.sin(a)*e*.62+Math.cos(a)*d*2,cy+Math.cos(a)*e*.62+Math.sin(a)*d*2,Q],[cx-Math.sin(a)*e*.55,cy+Math.cos(a)*e*.55,Q+.48],.035,shade(timber,.85),{layer:12});
        }
        blockLine(p.x-1.3*Math.cos(a),p.y-1.3*Math.sin(a),p.x+1.3*Math.cos(a),p.y+1.3*Math.sin(a),.7,.7,Q+1.4);
      }
      kit.count.parked=land.count-from;
    }
    // Palms in rings of stone along the landward side of the quay, clear of the view to the lighthouse.
    for(const [s,hgt,type] of [[59.5,8.8,'palm'],[84.2,10.2,'palmFan'],[90.6,8.4,'palm'],[123,9.6,'palm'],[130.5,8.6,'palmFan'],[146,9.8,'palm']]){
      const p=quayPoint(s,21.4);
      if(partAt(p.x,p.y)!=='apron')continue;
      const z=Math.max(Q,ground(p.x,p.y)+.05);
      for(let k=0;k<10;k++){
        const a=TAU*(k+.5)/10,ca=Math.cos(a),sa=Math.sin(a);
        panel(p.x+.85*ca,p.y+.85*sa,z+.19,ca,sa,.277,.19,shade(ashlar,lit(ca,sa)*rand(.98,1.12)),.9);
        flag(p.x+.76*ca,p.y+.76*sa,z+.385,a+Math.PI/2,.26,.1,shade(copingTone,rand(.95,1.05)),.9);
      }
      disc(p.x,p.y,z+.34,.7,rgb('5b4c3a'),8);
      forest.plant?.(type,p.x,p.y,z+.3,hgt);
      obstacle(p.x,p.y,.95,z+.3+hgt,z);
    }
    kit.count.gear=land.count-from;
  }

  // ---- The foot of the lighthouse: the lantern over its door, the keeper's store ----
  // (The tower with its plinth, steps and door is of boxes, lighthouse.js. Built of plates
  // here, the foot took 10,083 draws from the harbour's stream and its lantern 17 more.)
  {
    const from=land.count,{x,y}=lighthouseAt,z=moleLevel,{face,sill,halfWidth:doorW,height:doorH,surround:ringW}=lighthouseDoor;
    skip(10083);
    const N=[Math.cos(face),Math.sin(face),0];
    for(let r=2.8;r<4.4;r+=.5)obstacle(x+N[0]*r,y+N[1]*r,.6,z+sill+doorH,z);
    {const up=doorH+doorW+ringW+.42,r=lighthouseRadius(sill+up)+.34;wallLantern([x+r*N[0],y+r*N[1],z+sill+up],N,.34,.56,17)}
    // The keeper's store against the tower, on the side of the open sea: white, under tiles.
    {
      const a=62*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),r=4.35;
      // Its frame: u outwards from the tower, the front towards the way one comes.
      const f=frameAt(x+r*ca,y+r*sa,ca,sa,sa,-ca,z),keeperFrom=land.count;
      const S=shed(f,{hu:1.75,hv:2.05,eave:2.3,rise:1.05,ridge:'v',walls:['front','back','right'],overhang:.15,quoins:'straight',
        openings:{front:[[-.73,.33,0,1.97],[.7,1.3,1.07,1.83]],right:[[-.04,.64,1.05,1.85]]}});
      door(S.front,-.2,.5,1.95,rgb('3d5a4c'),{leaves:1});
      windowIn(S.front,1,1.45,.3,.38,rgb('d9d5c8'));
      windowIn(S.right,.3,1.45,.34,.4,rgb('d9d5c8'),{shutters:rgb('3d5a4c')});
      house('keeper',keeperFrom);
    }
    // An old anchor on a block of stone, where the mole meets the head.
    {const a=228*Math.PI/180;anchor(x+7.9*Math.cos(a),y+7.9*Math.sin(a),a+1.9,z)}
    kit.count.lighthouseFoot=land.count-from;
  }
  // On request (?boxdemo): gear of the quay again, from boxes, beside the same from plates (box-demo.js).
  if(boxDemoOn())addBoxDemo(land,{trays,pallets,bench,rand,pick,obstacle,tones:boxTones,ground});
}
