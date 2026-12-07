// What stands and lies on the quay of Puerto del Faro (the plan is in harbour.js;
// the helpers come from harbour-build.js): the harbour master's hut, the terrace
// of fishermen's stores, the open fish hall, a boat hauled out on props, trailers
// and upturned dinghies, and the working gear, clustered at the berths within
// the strip along the edge; the lane behind it stays clear. Also the foot of the
// lighthouse: its plinth, steps, door and the keeper's store.
//
// Walls are plaster in flat boards with stone at the corners; roofs are rows of
// tiles; doors are planks. Everything is hard-edged (plate in harbour-build.js).
import {TAU,rgb,shade} from './cloud.js';
import {smooth} from './regions.js';
import {quayLevel as Q,moleLevel,mole,molePath,moleHeight,lighthouseAt,slip,slipHeight,quayPoint,partAt,harbourHut,harbourStores,harbourHall,hauledBoat,
  hutLamp,wallLamps,quayPlan} from './harbour.js';
import {buildBoat} from './harbour-boats.js';
import {boxDemoOn,addBoxDemo} from './box-demo.js';

const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(c=>c/l)};
const whitewash=rgb('c6c1b4'),tile=rgb('a25a3d'),doorBlue=rgb('3f6a8c');

export function furnishQuay(kit){
  const {land,route,forest,obstacle,ground,rand,pick,add,stroke,bar,post,plate,flag,panel,disc,block,blockLine,mirror,glow,lit,noise,mix,tones}=kit;
  const {ashlar,copingTone,iron,rusty,rust,timber,oldTimber,hemp,weed,jointTone}=tones;
  // A frame on the quay: u along the face, v inland, z above the quay.
  const frameAt=(x,y,tx,ty,nx,ny,base=Q)=>({x,y,tx,ty,nx,ny,base,along:Math.atan2(ty,tx),
    at:(u,v,z=0)=>[x+tx*u-nx*v,y+ty*u-ny*v,base+z],U:[tx,ty,0],V:[-nx,-ny,0]});
  const frame=(s,back)=>{const p=quayPoint(s,back);return frameAt(p.x,p.y,p.tx,p.ty,p.nx,p.ny)};
  // An upright board in a frame: its middle, the wall's outward normal, half width and height.
  const wallBoard=(P,n,hw,hh,c,o={})=>plate(P,n,[0,0,1],hw,hh,o.flat?c:shade(c,lit(n[0],n[1])),{corners:o.corners??.93,layer:o.layer??12,op:o.op??.97});
  // What lies under something else on a wall (plaster under corner stones, the dark behind a
  // door's planks) is marked by its corner value: render.js leaves the colour to what lies on it.
  const under=.975;
  // A soft stain on a wall: thin, it only tints the plaster.
  const stain=(P,n,hw,hh,c,op)=>add(P[0]-n[0]*.022,P[1]-n[1]*.022,P[2],.012,hw,hh,shade(c,lit(n[0],n[1])),Math.atan2(n[1],n[0]),op,12);

  // ---- Buildings ----
  // A plank door in a wall: P the middle of its foot, n the wall's normal, T along the wall.
  function door(P,n,T,hw,h,tone,{leaves=2,lintel=true}={}){
    const at=(t,z,out)=>[P[0]+T[0]*t+n[0]*out,P[1]+T[1]*t+n[1]*out,P[2]+z];
    const planks=Math.max(2,Math.round(2*hw/.2)),w=2*hw/planks;
    wallBoard(at(0,h/2,.006),n,hw+.03,h/2+.02,shade(jointTone,1.2),{flat:true,corners:under});
    for(let k=0;k<planks;k++)wallBoard(at(-hw+(k+.5)*w,h/2,.014),n,w/2-.006,h/2-.012,shade(tone,rand(.86,1.08)*(1-.25*smooth((.5-rand(0,1)*h)/.5))));
    // Sun and salt have taken the paint off the foot of the door.
    for(let k=0;k<planks;k+=2)wallBoard(at(-hw+(k+.5)*w,.16,.017),n,w/2-.01,.14,shade(mix(tone,rgb('8a8171'),.6),rand(.85,1.05)),{corners:.4,op:.8});
    for(const side of [-1,1]){
      wallBoard(at(side*(hw+.05),h/2,.016),n,.05,h/2+.05,shade(oldTimber,1.05));
      for(const z of [.35,h-.35])if(leaves===2||side<0)wallBoard(at(side*(hw-.32),z,.02),n,.3,.022,shade(iron,1.1));
    }
    wallBoard(at(0,h+.05,.016),n,hw+.1,.05,shade(oldTimber,1.05));
    if(lintel){
      wallBoard(at(0,h+.215,.034),n,hw+.3,.115,shade(ashlar,1.12),{corners:.95});
      wallBoard(at(0,h+.095,.036),n,hw+.3,.012,shade(ashlar,.6),{corners:.5});
    }
    plate(at(leaves===2?.07:hw-.14,h*.48,.024),n,[0,0,1],.03,.03,shade(iron,1.5),{corners:0});
  }
  // A window: a frame, glazing bars, a stone sill; shutters on request; warm light behind
  // the glass when the lamps are on.
  function windowIn(P,n,T,hw,hh,tone,{shutters=null,lit:on=true}={}){
    const at=(t,z,out)=>[P[0]+T[0]*t+n[0]*out,P[1]+T[1]*t+n[1]*out,P[2]+z];
    wallBoard(at(0,0,.008),n,hw,hh,rgb('1c262b'),{flat:true,corners:under});
    // The sky in the upper panes.
    wallBoard(at(-hw*.45,hh*.45,.012),n,hw*.38,hh*.36,rgb('5f7f8e'),{flat:true,corners:.5,op:.55});
    if(on)glow(...at(0,0,.012),.02,hw*.9,hh*.9,rgb('ffcf8a'),.85,Math.atan2(n[1],n[0]));
    for(const e of [-1,1]){
      wallBoard(at(e*hw,0,.018),n,.035,hh+.035,tone);
      wallBoard(at(0,e*hh,.018),n,hw+.035,.035,tone);
    }
    wallBoard(at(0,0,.02),n,.014,hh,tone);wallBoard(at(0,0,.02),n,hw,.014,tone);
    wallBoard(at(0,-hh-.08,.03),n,hw+.12,.045,shade(ashlar,1.15));
    for(const e of [-1,1])stain(at(e*(hw+.06),-hh-.42,.03),n,.045,rand(.22,.34),rgb('6f6d62'),.3);
    if(shutters)for(const e of [-1,1])for(let k=0;k<3;k++)wallBoard(at(e*(hw+.06+(k+.5)*hw*.3),0,.02),n,hw*.15-.004,hh+.02,shade(shutters,rand(.88,1.06)));
  }
  // A lamp on a wall: a bracket, a shade and the bulb (lit when the harbour's lamps are).
  function wallLight(l,n){
    const [x,y,z]=[l.lx,l.ly,l.lz];
    stroke([x-n[0]*.28,y-n[1]*.28,z+.12],[x,y,z+.14],.016,iron,{layer:12});
    disc(x,y,z+.1,.13,shade(rgb('2f4a44'),1.1));
    add(x,y,z+.02,.06,.06,.07,rgb('d9d2bd'),0,.9,12);
    glow(x,y,z+.02,.08,.08,.08,rgb('fff0cf'),.98);
    glow(x,y,z,.42,.42,.36,rgb('ffdeb3'),.28);
  }
  // A shed with a pitched roof. f: its frame (front towards -v); hu, hv: half sizes along
  // u and v; ridge 'u' or 'v': which way the ridge runs. walls: which of front, back,
  // left (-u), right (+u) to build.
  function shed(f,{hu,hv,eave,rise,ridge='u',wall=whitewash,roof=tile,walls=['front','back','left','right'],sheet=false,quoins=true,overhang=.28,openings={}}){
    const sides={front:{n:[f.nx,f.ny,0],T:f.U,c:f.at(0,-hv),hw:hu,gable:ridge==='v'},back:{n:[-f.nx,-f.ny,0],T:f.U,c:f.at(0,hv),hw:hu,gable:ridge==='v'},
      left:{n:[-f.tx,-f.ty,0],T:f.V,c:f.at(-hu,0),hw:hv,gable:ridge==='u'},right:{n:[f.tx,f.ty,0],T:f.V,c:f.at(hu,0),hw:hv,gable:ridge==='u'}};
    for(const key of walls){
      const w=sides[key],top=t=>eave+(w.gable?rise*(1-Math.abs(t)/w.hw):0);
      // Plaster in broad boards between the openings (nothing lies behind a door or a window
      // but its own dark); the gable above the eaves in narrow ones under a verge board,
      // so the verge is straight.
      const at=(t,z,out=0)=>[w.c[0]+w.T[0]*t+w.n[0]*out,w.c[1]+w.T[1]*t+w.n[1]*out,f.base+z];
      const holes=openings[key]??[];
      const clear=(t,z,ht,hz)=>!holes.some(([t0,t1,z0,z1])=>t+ht>t0-.03&&t-ht<t1+.03&&z+hz>z0-.03&&z-hz<z1+.03);
      const boards=(t0,t1,lo,hi,most)=>{
        const tm=(t0+t1)/2;
        let spans=[[lo,hi]];
        for(const [o0,o1,z0,z1] of holes)if(o0<tm&&o1>tm)spans=spans.flatMap(([l,h])=>[[l,Math.min(h,z0)],[Math.max(l,z1),h]].filter(([a,b])=>b-a>.03));
        for(const [l,h] of spans){
          const m=Math.ceil((h-l)/most);
          for(let j=0;j<m;j++)wallBoard(at(tm,l+(h-l)*(j+.5)/m),w.n,(t1-t0)/2+.05,(h-l)/m/2+.05,wall,{layer:8,corners:under});
        }
      };
      const cuts=[...new Set([-w.hw,w.hw,...holes.flatMap(o=>[o[0],o[1]])])].sort((p,q)=>p-q);
      for(let i=0;i+1<cuts.length;i++){
        const n=Math.max(1,Math.ceil((cuts[i+1]-cuts[i])/1.2)),cw=(cuts[i+1]-cuts[i])/n;
        for(let k=0;k<n;k++)boards(cuts[i]+k*cw,cuts[i]+(k+1)*cw,0,eave,1.4);
      }
      if(w.gable){
        const n=Math.ceil(2*w.hw/.14),cw=2*w.hw/n;
        for(let k=0;k<n;k++){
          const t0=-w.hw+k*cw,high=Math.min(top(t0),top(t0+cw))-.015;
          if(high>eave+.02)boards(t0,t0+cw,eave-.02,high,3);
        }
        const len=Math.hypot(w.hw,rise),board=shade(rgb('d6cfbd'),.92);
        for(const e of [-1,1]){
          const Z=unit([-e*w.T[0]*w.hw,-e*w.T[1]*w.hw,rise]),m=at(e*w.hw/2,eave+rise/2-.1,.02);
          plate(m,w.n,Z,.1,len/2+.06,shade(board,lit(w.n[0],w.n[1])),{corners:.95,layer:8});
          plate(m.map((v,j)=>v+w.n[j]*.008-(j===2?.085:0)),w.n,Z,.012,len/2+.06,shade(board,.7*lit(w.n[0],w.n[1])),{corners:.9});
        }
      }
      // The plaster is smooth: old damp and another day's whitewash show as broad soft stains,
      // grey and green at the foot where the rain splashes, streaks under the eaves.
      for(let k=0;k<Math.max(2,Math.round(w.hw*1.3));k++){
        const t=rand(-.7,.7)*w.hw,z=rand(.8,eave-.5),ht=Math.min(rand(.45,1),(w.hw-Math.abs(t))/1.5),hz=Math.min(rand(.3,.6),z/1.6,(eave-z)/1.5);
        stain(at(t,z,.03),w.n,ht,hz,shade(wall,rand(0,1)<.65?rand(.84,.92):1.06),rand(.1,.17));
      }
      for(let t=-w.hw+.55;t<w.hw-.5;t+=rand(.7,1.2))if(clear(t,.3,.5,.3))
        stain(at(t,.4,.03),w.n,rand(.35,.5),rand(.16,.24),mix(shade(wall,.8),mix(rgb('7d7b6c'),weed,.35),.5),rand(.14,.24));
      if(!w.gable)for(let t=-w.hw+.4;t<w.hw-.3;t+=rand(.5,1.3)){
        const len=rand(.3,.8);
        if(clear(t,eave-len/2-.05,.1,len/2))stain(at(t,eave-len*.6-.05,.03),w.n,.05,len*.5,shade(wall,.74),.16);
      }
      // A course of stone at the foot, stone at the corners, and where the plaster has come off.
      const plinth=mix(wall,rgb('6a675f'),.6);
      for(let t=-w.hw;t<w.hw-.05;){
        const L=Math.min(rand(.9,1.3),w.hw-t),tm=t+L/2;t+=L;
        if(clear(tm,.15,L/2-.04,.14))wallBoard(at(tm,.15,.02),w.n,L/2+.03,.155,shade(plinth,rand(.97,1.03)),{corners:.95});
        else for(const [t0,t1] of [[tm-L/2,Math.min(tm+L/2,...holes.filter(o=>o[2]<.3&&o[0]>tm-L/2).map(o=>o[0]-.06))],[Math.max(tm-L/2,...holes.filter(o=>o[2]<.3&&o[1]<tm+L/2).map(o=>o[1]+.06)),tm+L/2]])
          if(t1-t0>.08&&clear((t0+t1)/2,.15,(t1-t0)/2-.03,.14))wallBoard(at((t0+t1)/2,.15,.02),w.n,(t1-t0)/2+.01,.155,shade(plinth,rand(.97,1.03)),{corners:.95});
      }
      if(quoins)for(const e of [-1,1])for(let z=.3,k=0;z<eave-.2;z+=.3,k++){
        const L=quoins==='straight'?.27:k%2?.2:.33;
        wallBoard(at(e*(w.hw-L/2),z+.15,.012),w.n,L/2,.14,shade(ashlar,rand(1.02,1.2)));
      }
      {
        const t=rand(-.6,.6)*w.hw,z=rand(.6,eave-.6);
        if(clear(t,z,.4,.3))for(let k=0;k<3;k++)wallBoard(at(t+rand(-.2,.2),z+(k-1)*.17,.01),w.n,rand(.12,.2),.075,shade(ashlar,rand(.95,1.15)),{corners:rand(.7,.9)});
      }
    }
    // The roof: two slopes of tiles in rows over a dark underlay, a ridge of half-round tiles;
    // or sheets of corrugated iron.
    const R=ridge==='u'?f.U:f.V,Sd=ridge==='u'?f.V:f.U,hs=ridge==='u'?hv:hu,hr=(ridge==='u'?hu:hv)+overhang;
    const mid=f.at(0,0),run=hs+overhang,slopeLen=Math.hypot(run,rise*run/hs);
    for(const e of [-1,1]){
      const Z=unit([-e*Sd[0]*hs,-e*Sd[1]*hs,rise]),X=unit([e*Sd[0]*rise,e*Sd[1]*rise,hs]);
      // r along the ridge, d down the slope from it, `out` above the slope.
      const at=(r,d,out=0)=>[mid[0]+R[0]*r-Z[0]*d+X[0]*out,mid[1]+R[1]*r-Z[1]*d+X[1]*out,f.base+eave+rise-Z[2]*d+X[2]*out];
      plate(at(0,slopeLen/2,-.04),X,Z,hr-.03,slopeLen/2-.03,shade(jointTone,1.1),{corners:.97,layer:8});
      if(sheet){
        for(let r=-hr;r<hr-.05;r+=.95)for(const [d0,d1] of [[0,slopeLen*.52],[slopeLen*.5,slopeLen]]){
          const rm=Math.min(r+.475,hr-.2),n1=noise(rm*.7+mid[0],d0+mid[1]);
          plate(at(rm,(d0+d1)/2,d0?0:.012),X,Z,.505,(d1-d0)/2+.02,mix(shade(roof,lit(X[0],X[1],X[2])*rand(.92,1.06)),rust,n1>.6?.5*(n1-.6)/.4:0),{corners:.96,layer:8});
          for(const o of [-.24,0,.24])plate(at(rm+o,(d0+d1)/2,.018),X,Z,.02,(d1-d0)/2-.02,shade(roof,.72*lit(X[0],X[1],X[2])),{corners:.5,op:.7});
        }
      }else{
        const rows=Math.ceil(slopeLen/.34),rd=slopeLen/rows;
        for(let k=0;k<rows;k++)for(let r=-hr-(k%2?.13:0);r<hr;){
          const L=rand(.44,.56),r0=Math.max(r,-hr),r1=Math.min(r+L,hr);r+=L;
          if(r1-r0<.08)continue;
          const moss=noise((r0+r1)*.8+mid[0],k*.7+mid[1]);
          const c=mix(shade(roof,lit(X[0],X[1],X[2])*rand(.82,1.14)),rgb('5c5a44'),moss>.7?.5:0);
          plate(at((r0+r1)/2,(k+.5)*rd,.006*(k%2)),X,Z,(r1-r0)/2-.006,rd/2+.012,c,{corners:.9,layer:k%2?12:8});
        }
      }
    }
    {
      const a=f.at(...(ridge==='u'?[-hr,0]:[0,-hr]),eave+rise+.04),b=f.at(...(ridge==='u'?[hr,0]:[0,hr]),eave+rise+.04);
      post(a,b,.075,shade(sheet?roof:tile,.9),{layer:8,vary:.06});
    }
    // The walls stop a car; the meteor knows the shed as a building.
    const corner=[[-hu,-hv],[hu,-hv],[hu,hv],[-hu,hv]].map(([u,v])=>f.at(u,v));
    const lines={front:[0,1],right:[1,2],back:[2,3],left:[3,0]};
    for(const key of walls){const [i,j]=lines[key];blockLine(corner[i][0],corner[i][1],corner[j][0],corner[j][1],.45,.7)}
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
    obstacle(x,y,.42);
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
    obstacle(x,y,.36);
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
    obstacle(x,y,r*.7);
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
    blockLine(x,y,x+(Math.ceil(n*.62)-1)*.58*Math.cos(a),y+(Math.ceil(n*.62)-1)*.58*Math.sin(a),.4,.5);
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
    obstacle(x,y,.6);
  }
  // A bench that looks along (dx,dy): timber slats on two square stone blocks.
  function bench(x,y,dx,dy,z=Q){
    const tx=-dy,ty=dx,wood=rgb('6f5a44'),a=Math.atan2(ty,tx);
    for(const side of [-.75,.75])block(x+tx*side,y+ty*side,z,z+.4,a,.13,.22,shade(ashlar,rand(1,1.15)),{corners:.93});
    for(const k of [-1,0,1])flag(x+dx*k*.13,y+dy*k*.13,z+.43,a,1,.055,shade(wood,rand(.9,1.12)),.93);
    for(const zz of [.66,.84])panel(x-dx*.24,y-dy*.24,z+zz,dx,dy,1,.06,shade(wood,rand(.9,1.12)),.93);
    for(const side of [-.75,.75])stroke([x+tx*side-dx*.22,y+ty*side-dy*.22,z+.4],[x+tx*side-dx*.26,y+ty*side-dy*.26,z+.92],.025,iron,{layer:12});
    blockLine(x-tx*.8,y-ty*.8,x+tx*.8,y+ty*.8,.42,.8);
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
    obstacle(x,y,.75);obstacle(...P(-1.5,0).slice(0,2),.45);
  }
  // A rack of poles on two trestles, with nets hung out to dry.
  function rack(x,y,a,len=3.4){
    const ca=Math.cos(a),sa=Math.sin(a),wood=rgb('8b7558'),P=(u,v,w)=>[x+ca*u-sa*v,y+sa*u+ca*v,Q+w];
    for(const u of [-len/2,len/2]){
      bar(P(u,-.55,0),P(u,0,1.85),.035,wood,{step:.7});
      bar(P(u,.55,0),P(u,0,1.85),.035,wood,{step:.7});
      stroke(P(u,-.32,.8),P(u,.32,.8),.025,wood,{layer:12});
      obstacle(...P(u,0,0).slice(0,2),.5);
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
    obstacle(x,y,.62);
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
      obstacle(w[0],w[1],.4);
    }
    stroke(P(len/2+.2,0,.42),P(len/2+.2,0,1.05),.035,c,{layer:12});
    add(...P(len/2+.2,0,1.05),.07,.09,.07,shade(rusty,1),f.along,.995,12);
    stroke(P(len/2+1,0,.42),P(len/2+1,0,.05),.03,c,{layer:12});
    blockLine(...P(-len/2,0).slice(0,2),...P(len/2+1,0).slice(0,2),.5,.8);
  }

  // ---- The hut, the stores, the hall ----
  {
    const from=land.count;
    // The harbour master's hut: whitewashed, stone at the corners, a blue door and shutters.
    const f=frame(harbourHut.s,harbourHut.back),hl=harbourHut.halfLength,hw=harbourHut.halfWidth,front=[f.nx,f.ny,0];
    shed(f,{hu:hl,hv:hw,eave:2.5,rise:1.2,openings:{front:[[-1.73,-.67,0,2.02],[-.02,.82,1,2],[1.68,2.52,1,2]],left:[[-.42,.42,1,2]],right:[[-.42,.42,1,2]]}});
    const fp=(u,z)=>f.at(u,-hw,z);
    door(fp(-1.2,0),front,f.U,.5,2,doorBlue,{leaves:1});
    windowIn(fp(.4,1.5),front,f.U,.42,.5,rgb('d9d5c8'),{shutters:doorBlue});
    windowIn(fp(2.1,1.5),front,f.U,.42,.5,rgb('d9d5c8'),{shutters:doorBlue});
    windowIn(f.at(hl,0,1.5),f.U,f.V,.42,.5,rgb('d9d5c8'));
    windowIn(f.at(-hl,0,1.5),f.U.map(v=>-v),f.V,.42,.5,rgb('d9d5c8'),{lit:false});
    wallLight(hutLamp,front);
    // A sign over the door, a life ring, a chimney, a gutter, and what leans on the wall.
    wallBoard(fp(-1.2,2.42).map((v,j)=>v+front[j]*.02),front,.62,.13,rgb('27405f'),{flat:true});
    for(let k=0;k<7;k++)wallBoard(fp(-1.62+k*.14,2.42).map((v,j)=>v+front[j]*.03),front,.04,.055,rgb('e6e1d4'),{flat:true});
    {const p=fp(-.25,1.45);plate(p.map((v,j)=>v+front[j]*.03),front,[0,0,1],.27,.27,rgb('d8521f'),{corners:0});plate(p.map((v,j)=>v+front[j]*.04),front,[0,0,1],.15,.15,shade(whitewash,lit(front[0],front[1])),{corners:0})}
    {const [x,y]=f.at(1.9,.5);block(x,y,Q+2.9,Q+4.25,f.along,.22,.22,shade(whitewash,.97),{top:shade(tile,.8)});add(x,y,Q+3.5,.16,.16,.5,shade(whitewash,.8),0,.995,8)}
    bar(fp(-hl-.25,2.47).map((v,j)=>v+front[j]*.3),fp(hl+.25,2.47).map((v,j)=>v+front[j]*.3),.04,rgb('3d4446'),{step:.8,layer:12});
    stroke(fp(hl-.1,2.45).map((v,j)=>v+front[j]*.28),fp(hl-.1,.1).map((v,j)=>v+front[j]*.06),.035,rgb('3d4446'),{layer:12});
    for(const [u,c] of [[2.75,'c9b88f'],[2.9,'c9b88f'],[-2.6,'6f5a44']])stroke(fp(u,0).map((v,j)=>v+front[j]*.45),fp(u+.05,2.3).map((v,j)=>v+front[j]*.05),.022,rgb(c),{layer:12});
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
      obstacle(x,y,.3);
    }
    {const [mx,my]=f.at(0,0);mirror(mx,my,Q+1.3,2.6,1.8,1.2,whitewash,.6);mirror(mx,my,Q+3.1,2.8,2,.6,tile,.6)}

    // The fishermen's stores: five gabled sheds in a row, their doors to the quay.
    const st=harbourStores,walls=[rgb('c6c1b4'),rgb('c9bfa6'),rgb('bfc0b8'),rgb('c8c2b2'),rgb('c4b9a2')];
    st.s.forEach((s,i)=>{
      const g=frame(s,st.back),n=[g.nx,g.ny,0],last=st.s.length-1;
      shed(g,{hu:st.halfWidth,hv:st.halfDepth,eave:2.45,rise:1.25,ridge:'v',wall:walls[i],roof:shade(tile,[1,.92,1.05,.96,1.02][i]),
        walls:['front','back',...(i===0?['left']:[]),...(i===last?['right']:[])],overhang:.12,quoins:i===0||i===last,
        openings:{front:[[-.88,.88,0,2.07],[-.35,.35,2.55,3.19]]}});
      const fp=(u,z)=>g.at(u,-st.halfDepth,z);
      door(fp(0,0),n,g.U,.85,2.05,rgb(st.doors[i]));
      // A loft hatch in the gable under a hoist beam, and a number by the door.
      door(fp(0,2.55),n,g.U,.32,.62,shade(rgb(st.doors[i]),.9),{leaves:1,lintel:false});
      post(fp(0,3.4).map((v,j)=>v+n[j]*.02),fp(0,3.42).map((v,j)=>v+n[j]*.7),.045,oldTimber);
      wallBoard(fp(1.25,1.75).map((v,j)=>v+n[j]*.02),n,.11,.08,rgb('e6e1d4'),{flat:true});
      wallBoard(fp(1.25,1.75).map((v,j)=>v+n[j]*.03),n,.05,.045,rgb('27405f'),{flat:true});
      // What hangs and leans outside: a net with its floats, an oar, a buoy on a nail.
      if(i%2)post(fp(-1.55,0).map((v,j)=>v+n[j]*.4),fp(-1.5,2.2).map((v,j)=>v+n[j]*.06),.02,rgb('c9b88f'));
      if(i===2){const [x,y]=fp(-1.2,0);barrel(x+n[0]*.5,y+n[1]*.5,rgb('7b5a3c'),rgb('4a4038'))}
      const [mx,my]=g.at(0,0);
      mirror(mx,my,Q+1.3,1.9,2.6,1.2,walls[i],.5);
    });
    wallLight(wallLamps[1],[frame(st.s[1],0).nx,frame(st.s[1],0).ny,0]);
    wallLight(wallLamps[2],[frame(st.s[3],0).nx,frame(st.s[3],0).ny,0]);

    // The fish hall: open to the quay under a roof of corrugated iron on timber posts.
    const h=harbourHall,g=frame(h.s,h.back),n=[g.nx,g.ny,0];
    shed(g,{hu:h.halfLength,hv:h.halfDepth,eave:3.15,rise:1.3,wall:rgb('bdb8aa'),roof:rgb('6f7f78'),walls:['back','left','right'],sheet:true,overhang:.45});
    for(let u=-h.halfLength+.15;u<=h.halfLength;u+=(2*h.halfLength-.3)/4){
      const [x,y]=g.at(u,-h.halfDepth+.15);
      block(x,y,Q,Q+.3,g.along,.2,.2,shade(ashlar,1.1));
      block(x,y,Q+.3,Q+3.15,g.along,.1,.1,shade(oldTimber,1.1),{top:null,layer:8});
      obstacle(x,y,.3);
    }
    bar(g.at(-h.halfLength,-h.halfDepth+.15,3.05),g.at(h.halfLength,-h.halfDepth+.15,3.05),.1,shade(oldTimber,1.05),{step:1.2,thick:.14});
    // Inside: the floor in the shade, the wall behind, boxes in stacks, an ice chest, scales, a cart.
    for(let u=-h.halfLength+1;u<h.halfLength;u+=2)wallBoard(g.at(u,h.halfDepth-.14,1.56),n,1.05,1.6,rgb('59574f'),{flat:true,layer:8,corners:.95});
    for(const e of [-1,1])for(let v=-h.halfDepth+.975;v<h.halfDepth-.2;v+=1.95)wallBoard(g.at(e*(h.halfLength-.14),v,1.56),[-e*g.tx,-e*g.ty,0],1.02,1.6,rgb('605e56'),{flat:true,layer:8,corners:.95});
    // A dado of tiles along the back wall, and the rail the hooks hang from.
    for(let u=-h.halfLength+.3;u<h.halfLength-.2;u+=.6)wallBoard(g.at(u+.3,h.halfDepth-.16,.6),n,.292,.59,shade(rgb('7f8a86'),rand(.7,.78)),{flat:true});
    wallBoard(g.at(0,h.halfDepth-.17,2.25),n,h.halfLength-.4,.03,shade(iron,1.3),{flat:true});
    for(let u=-h.halfLength+1;u<h.halfLength;u+=2)for(let v=-h.halfDepth+1;v<h.halfDepth;v+=2){
      const [x,y]=g.at(u,v);
      flag(x,y,Q+.012,g.along,1.02,1.02,shade(rgb('55534e'),rand(.95,1.05)),.97,12,.7);
    }
    for(const [u,v,k] of [[-5.8,2.9,5],[-4.9,2.9,6],[-4,2.95,4],[-5.6,1.9,3],[1.2,3,5],[2.1,3,6],[3,2.95,5],[3.9,3,3],[5.6,1.2,4],[5.7,2.2,6]]){const [x,y]=g.at(u,v);trays(x,y,g.along+(Math.abs(u)>5?Math.PI/2:0),k)}
    {const [x,y]=g.at(-1.6,2.9);block(x,y,Q,Q+.95,g.along,.9,.5,rgb('d5d9d8'),{top:rgb('c3c9c9')});obstacle(x,y,.9)}
    {const [x,y]=g.at(-2.2,.6);block(x,y,Q,Q+.12,g.along,.45,.45,shade(iron,1.6));stroke([x,y,Q+.12],[x,y,Q+1.3],.035,shade(iron,1.4),{layer:12});disc(x,y,Q+1.32,.17,rgb('d9d5c8'));obstacle(x,y,.5)}
    {const [x,y]=g.at(4.2,.4);pallets(x,y,g.along+.2,2);trays(x+.05,y,g.along+.2,2)}
    wallLight(wallLamps[3],[0,0,1]);wallLight(wallLamps[4],[0,0,1]);
    // A board on the gable with the hall's name in pale marks.
    {const end=[-g.tx,-g.ty,0],p=g.at(-h.halfLength,-1,2.6).map((v,j)=>v+end[j]*.02);wallBoard(p,end,1,.2,rgb('27405f'),{flat:true});for(let k=0;k<5;k++)wallBoard(g.at(-h.halfLength,-1.56+k*.28,2.6).map((v,j)=>v+end[j]*.03),end,.085,.1,rgb('e6e1d4'),{flat:true})}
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
      obstacle(x,y,.3);
    }
    for(const e of [-.22,.22])bar(f.at(-1.2+e,-hb.beam*.5-1.1,0),f.at(-1.2+e,-hb.beam*.5-.05,2.3),.03,rgb('b9a77e'),{step:.8,layer:12});
    for(let k=1;k<8;k++)stroke(f.at(-1.42,-hb.beam*.5-1.1+k*.131,k*.2875),f.at(-.98,-hb.beam*.5-1.1+k*.131,k*.2875),.022,rgb('b9a77e'),{layer:12});
    blockLine(...f.at(-hb.len/2,0).slice(0,2),...f.at(hb.len/2,0).slice(0,2),1.2,1);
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
      blockLine(p.x-1.3*Math.cos(a),p.y-1.3*Math.sin(a),p.x+1.3*Math.cos(a),p.y+1.3*Math.sin(a),.7,.7);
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
      obstacle(x,y,.7);
      const q=frame(63.5,15.4),[tx,ty]=q.at(0,0);
      stroke([tx,ty,Q],[tx,ty,Q+.9],.04,shade(iron,1.5),{layer:8});add(tx+q.nx*.08,ty+q.ny*.08,Q+.86,.06,.03,.03,rgb('a8873f'),q.along,.995,12);
      for(let t=0;t<2;t++)for(let k=0;k<10;k++){const a0=TAU*k/10,a1=TAU*(k+1.2)/10,r=.3-.08*t;stroke([tx+.5*q.nx+r*Math.cos(a0),ty+.5*q.ny+r*Math.sin(a0),Q+.03+.03*t],[tx+.5*q.nx+r*Math.cos(a1),ty+.5*q.ny+r*Math.sin(a1),Q+.03+.03*t],.03,shade(rgb('3f6a4a'),rand(.85,1.1)),{layer:12})}
      obstacle(tx,ty,.25);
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
        obstacle(x,y,.2);
        const eye=[x,y,z+.5];
        if(last){
          // The chain sags between two of them.
          const from=last,sag=t=>-.24*4*t*(1-t);
          for(let j=0;j<8;j++){
            const t0=j/8,t1=(j+1)/8;
            post(from.map((v,i)=>v+(eye[i]-v)*t0+(i===2?sag(t0):0)),from.map((v,i)=>v+(eye[i]-v)*t1+(i===2?sag(t1):0)),.016,rgb('2e3133'),{layer:12,sides:2});
          }
          blockLine(from[0],from[1],x,y,.12,.5);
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
        blockLine(x0,y0,x0+1.62*Math.cos(a),y0+1.62*Math.sin(a),.42,.5);
      }
      {
        const x=653.4,y=-36.9,a=.3,z=zAt(x,y);
        buildBoat(kit,{kind:'row',x,y,heading:a,len:3.4,beam:1.32,hull:'9fb8c6',trim:'e6e1d4',accent:'e6e1d4',bottom:'d8d4c8',keel:'3d4a55',keelUp:true},null,z+1.22);
        for(const u of [-.95,.95]){
          const cx=x+Math.cos(a)*u,cy=y+Math.sin(a)*u;
          flag(cx,cy,z+.5,a+Math.PI/2,.72,.05,shade(timber,.9));
          for(const e of [-1,1])for(const d of [-.14,.14])stroke([cx-Math.sin(a)*e*.62+Math.cos(a)*d*2,cy+Math.cos(a)*e*.62+Math.sin(a)*d*2,z],[cx-Math.sin(a)*e*.55,cy+Math.cos(a)*e*.55,z+.48],.035,shade(timber,.85),{layer:12});
        }
        blockLine(x-1.3*Math.cos(a),y-1.3*Math.sin(a),x+1.3*Math.cos(a),y+1.3*Math.sin(a),.7,.7);
      }
    }
    {
      // The notice board by the way in, and the harbour's name on a board at the roadside.
      const p=frame(2.5,13.8),n=[p.tx,p.ty,0];
      for(const e of [-.7,.7])post(p.at(0,e,0),p.at(0,e,1.9),.045,oldTimber,{layer:8});
      wallBoard(p.at(0,0,1.35),n.map(v=>-v),.72,.45,rgb('2f5a48'));
      for(const [v,z,w,hh] of [[-.4,1.5,.14,.2],[-.05,1.42,.17,.24],[.36,1.52,.13,.18],[.3,1.15,.2,.13],[-.35,1.14,.12,.1]])wallBoard(p.at(-.012,v,z),n.map(c=>-c),w,hh,shade(rgb('dcd8cc'),rand(.9,1.05)),{flat:true});
      obstacle(p.x,p.y,.7);
      // The name stands on the far side of the mole's root, on the beach beside the way
      // in: from the road one reads it, and it keeps out of the view over the basin.
      const m=molePath.at(4.5),off=mole.half+mole.parapet+1.1,mx=m.x+m.nx*off,my=m.y+m.ny*off,west=[-m.tx,-m.ty,0],T=[-m.nx,-m.ny,0];
      const z0=ground(mx,my),zc=Math.max(Q,z0)+1.95,S=(t,z,out=0)=>[mx+T[0]*t+west[0]*out,my+T[1]*t+west[1]*out,zc+z];
      for(const e of [-1,1]){
        const [qx,qy]=S(e*1.05,0,-.07),zq=ground(qx,qy);
        post([qx,qy,zq],[qx,qy,zc+.42],.055,rgb('d9d5c9'),{layer:8,vary:.02});
        block(qx,qy,zq-.1,zq+.16,m.x?Math.atan2(m.ty,m.tx):0,.16,.16,shade(tones.concrete,1.05),{layer:8});
        obstacle(qx,qy,.3);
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
      obstacle(x,y,.35);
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
      blockLine(...f.at(u0,v0-1.5).slice(0,2),...f.at(u0,v0+1.5).slice(0,2),.75,.75);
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
      blockLine(...f.at(-1.75,0).slice(0,2),...f.at(1.75,0).slice(0,2),.9,.85);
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
        blockLine(p.x-1.3*Math.cos(a),p.y-1.3*Math.sin(a),p.x+1.3*Math.cos(a),p.y+1.3*Math.sin(a),.7,.7);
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
      obstacle(p.x,p.y,.95);
    }
    kit.count.gear=land.count-from;
  }

  // ---- The foot of the lighthouse ----
  {
    const from=land.count,{x,y}=lighthouseAt,z=moleLevel,face=Math.atan2(-.15,-1);
    const P=(a,r,h)=>[x+r*Math.cos(a),y+r*Math.sin(a),z+h];
    // A plinth of ashlar in two courses under a weathered capping; the door's side stays open for the steps.
    const n=30;
    for(let course=0;course<2;course++)for(let k=0;k<n;k++){
      const a=TAU*(k+.5*course)/n,ca=Math.cos(a),sa=Math.sin(a);
      panel(...P(a,2.96,.2+.4*course).slice(0,2),z+.2+.4*course,ca,sa,2.96*Math.tan(Math.PI/n)-.01,.19,shade(ashlar,lit(ca,sa)*rand(.98,1.14)),.9);
      if(course)plate(P(a,2.92,.84),unit([ca*.5,sa*.5,1]),unit([-ca,-sa,.5]),2.92*Math.tan(Math.PI/n)+.01,.09,shade(copingTone,lit(ca,sa,1)*rand(.95,1.05)),{corners:.93});
    }
    for(let k=0;k<12;k++){const a=TAU*k/12;panel(...P(a,2.76,.4).slice(0,2),z+.4,Math.cos(a),Math.sin(a),.78,.4,jointTone,kit.sealMark)}
    // Up to the first window the shaft is cut stone in courses, painted with the tower's cream
    // and its red band: one sharp stone each, of mixed lengths, a few bare or chipped. They
    // stop at the door's surround. (The soft shell of lighthouse.js stands a hand behind them.)
    const ca=Math.cos(face),sa=Math.sin(face),sill=.97,doorW=.59,doorH=1.75,ringW=.34;
    const cream=rgb('e1cfad'),red=rgb('a44734'),bare=rgb('8d8270'),trim=rgb('b1a38b');
    const radius=h=>2.73-1.10*Math.max(0,h-.74)/18,pitch=.197;
    // How far the surround reaches to either side of the door's middle at a height.
    const surround=h=>{
      const up=h-sill;
      if(up<-.1)return 0;
      if(up<doorH)return doorW+ringW;
      return up<doorH+doorW+ringW?Math.sqrt((doorW+ringW)**2-(up-doorH)**2):0;
    };
    for(let row=0;row<33;row++){
      const h=.84+(row+.5)*pitch,r=radius(h)+.02,gap=Math.max(0,surround(h)-.05)/r;
      const from=face+gap,span=TAU-2*gap;
      for(let a=from+(gap?0:rand(0,.3));a<from+span-.02;){
        const L=Math.min(rand(.26,.5),(from+span-a)*r),am=a+L/r/2;a+=L/r;
        if(L<.06)continue;
        const band=h>4.25&&h<7.5,low=h<1.25,flaked=rand(0,1)<.07;
        let c=low?shade(bare,1.12):band?red:cream;
        if(flaked&&!low)c=mix(c,trim,rand(.4,.7));
        const tone=(.87+.10*Math.cos(am-2.25))*rand(.93,1.07)*(rand(0,1)<.05?.86:1);
        panel(x+r*Math.cos(am),y+r*Math.sin(am),z+h,Math.cos(am),Math.sin(am),L/2-.008,pitch/2-.008,shade(c,tone),rand(.84,.93));
        // A chip or a speck on some faces.
        if(rand(0,1)<.16)panel(x+(r+.006)*Math.cos(am+rand(-.3,.3)*L/r),y+(r+.006)*Math.sin(am+rand(-.3,.3)*L/r),z+h+rand(-.04,.04),Math.cos(am),Math.sin(am),rand(.02,.05),rand(.012,.03),shade(low?bare:trim,tone*rand(.75,1.1)),rand(.2,.6));
      }
    }
    for(let k=0;k<14;k++)for(let j=0;j<4;j++){
      const a=TAU*k/14,h=.84+(j+.5)*33*pitch/4,r=radius(h)-.06;
      panel(x+r*Math.cos(a),y+r*Math.sin(a),z+h,Math.cos(a),Math.sin(a),r*Math.tan(Math.PI/14)+.03,33*pitch/8+.02,jointTone,kit.sealMark);
    }
    // Stone steps up to the door: a landing and four steps of three stones each between two cheeks,
    // their front edges worn pale.
    {
      const rise=sill/5,S=(r,t,h)=>[x+ca*r-sa*t,y+sa*r+ca*t,z+h];
      for(let k=0;k<5;k++){
        const r0=2.7+(k?.6+(k-1)*.32:0),r1=k?r0+.32:3.3,h=sill-k*rise,rm=(r0+r1)/2;
        flag(...S(rm,0,h-.006).slice(0,2),z+h-.006,face,(r1-r0)/2+.012,.95,jointTone,under);
        const cutAt=[-.95,-.3+rand(-.1,.1),.33+rand(-.1,.1),.95];
        for(let j=0;j<3;j++){
          const t0=cutAt[j],t1=cutAt[j+1],tm=(t0+t1)/2,c=shade(copingTone,rand(.9,1.04));
          flag(...S(rm,tm,h).slice(0,2),z+h,face,(r1-r0)/2+.006,(t1-t0)/2-.007,c,.9);
          flag(...S(r1-.035,tm,h+.004).slice(0,2),z+h+.004,face,.03,(t1-t0)/2-.03,shade(c,rand(1.1,1.2)),.5,12,.8);
          panel(...S(r1,tm,h-rise/2).slice(0,2),z+h-rise/2,ca,sa,(t1-t0)/2-.007,rise/2-.006,shade(ashlar,lit(ca,sa)*rand(.96,1.1)),.9);
        }
        panel(...S(r1-.004,0,h-rise/2).slice(0,2),z+h-rise/2,ca,sa,.95,rise/2,jointTone,under);
        for(const e of [-1,1])panel(...S(rm,e*.95,h/2).slice(0,2),z+h/2,-sa*e,ca*e,(r1-r0)/2+.012,h/2,shade(ashlar,lit(-sa*e,ca*e)*rand(1,1.1)),.95);
      }
      for(let r=2.8;r<4.4;r+=.5)obstacle(x+ca*r,y+sa*r,.6);
    }
    // The door: a surround of cut stone that follows the round of the wall, jambs in long and
    // short work, an arch of eleven wedge stones with its keystone; planks under the round
    // head, strap hinges, a ring; a lantern over it and a plaque beside it.
    {
      const R=radius(sill+1)+.04;
      // A place on the wall: `side` metres round it from the door's middle, `up` above the sill.
      const W=(side,up,out=0)=>{const a=face+side/R;return [x+(R+out)*Math.cos(a),y+(R+out)*Math.sin(a),z+sill+up]};
      const N=side=>{const a=face+side/R;return [Math.cos(a),Math.sin(a),0]},Tn=side=>{const a=face+side/R;return [-Math.sin(a),Math.cos(a),0]};
      const stone=()=>shade(trim,rand(.94,1.12));
      for(const e of [-1,1])for(let k=0;k<9;k++){
        const w=k%2?.2:ringW,hh=doorH/9,side=e*(doorW+w/2),n=N(side);
        plate(W(side,(k+.5)*hh,.012),n,[0,0,1],w/2-.006,hh/2-.006,shade(stone(),lit(n[0],n[1])),{corners:.9});
        if(k%2)plate(W(e*(doorW+.2+(ringW-.2)/2),(k+.5)*hh,.006),N(e*(doorW+.27)),[0,0,1],(ringW-.2)/2+.02,hh/2-.006,shade(k%4===1?cream:shade(cream,.94),(.87+.10*Math.cos(face-2.25))),{corners:.9});
      }
      const wedges=11;
      for(let k=0;k<wedges;k++){
        const t=Math.PI*(k+.5)/wedges,key=k===(wedges-1)/2,c=key?shade(trim,1.18):stone();
        for(const [rho,hz] of key?[[doorW+.09,.085],[doorW+.27,.1]]:[[doorW+ringW*.25,ringW*.25],[doorW+ringW*.75,ringW*.25]]){
          const side=rho*Math.cos(t),n=N(side),T=Tn(side);
          plate(W(side,doorH+rho*Math.sin(t),key?.035:.014),n,[T[0]*Math.cos(t),T[1]*Math.cos(t),Math.sin(t)],rho*Math.PI/wedges/2-.006,hz-(hz<.09?.003:.006),shade(c,lit(n[0],n[1])),{corners:.9});
        }
      }
      // The sill, and the dark of the doorway behind the planks.
      plate(W(0,-.05,.05),N(0),[0,0,1],doorW+ringW+.05,.05,shade(copingTone,lit(ca,sa)),{corners:.92});
      const D=(t,h,out)=>W(t,h,-.1+out),nrm=N(0),green=rgb('3d5a4c');
      plate(D(0,(doorH+doorW)/2,-.03),nrm,[0,0,1],doorW+.03,(doorH+doorW)/2+.02,jointTone,{corners:under});
      for(const e of [-1,1]){
        // The reveals: the thickness of the wall beside the door.
        const side=e*doorW,n=Tn(side).map(v=>-e*v);
        plate(W(side,doorH/2,-.045),n,[0,0,1],.055,doorH/2,shade(trim,.7*lit(n[0],n[1])),{corners:.9});
      }
      const planks=6,pw=2*doorW/planks;
      for(let k=0;k<planks;k++){
        const t=-doorW+(k+.5)*pw,top=doorH+Math.sqrt(Math.max(0,doorW**2-t*t))-.01;
        plate(D(t,top/2,0),nrm,[0,0,1],pw/2-.005,top/2-.005,shade(green,lit(ca,sa)*rand(.86,1.08)),{corners:.92});
        // Paint worn off at the foot.
        plate(D(t,.14,.006),nrm,[0,0,1],pw/2-.012,.12,shade(mix(green,rgb('8a8171'),.55),rand(.85,1.05)),{corners:.4,op:.8});
      }
      for(const h of [.3,1.05,1.75]){
        plate(D(-.08,h,.012),nrm,[0,0,1],doorW-.12,.028,shade(iron,1.25),{corners:.7});
        for(let t=-doorW+.12;t<doorW-.25;t+=.19)plate(D(t,h,.018),nrm,[0,0,1],.012,.012,shade(iron,2),{corners:0});
      }
      plate(D(doorW-.16,.95,.016),nrm,[0,0,1],.05,.05,shade(iron,1.5),{corners:0});
      plate(D(doorW-.16,.95,.022),nrm,[0,0,1],.028,.028,green,{corners:0});
      plate(D(doorW-.16,1.16,.016),nrm,[0,0,1],.022,.05,shade(rgb('a8873f'),1.1),{corners:.6});
      // The lantern on its bracket over the keystone.
      const lampAt=W(0,doorH+doorW+ringW+.42,.34),foot=W(0,doorH+doorW+ringW+.62,.02);
      post(foot,[lampAt[0],lampAt[1],foot[2]],.014,iron,{sides:2});
      post([lampAt[0],lampAt[1],foot[2]],[lampAt[0],lampAt[1],lampAt[2]+.13],.012,iron,{sides:2});
      block(lampAt[0],lampAt[1],lampAt[2]-.13,lampAt[2]+.1,face,.075,.075,shade(rgb('d9d2bd'),.9),{top:shade(iron,1.2),corners:.8});
      for(const [du,dv] of [[1,1],[1,-1],[-1,1],[-1,-1]])post([lampAt[0]+.075*(ca*du-sa*dv),lampAt[1]+.075*(sa*du+ca*dv),lampAt[2]-.13],[lampAt[0]+.075*(ca*du-sa*dv),lampAt[1]+.075*(sa*du+ca*dv),lampAt[2]+.1],.008,iron,{sides:2});
      disc(lampAt[0],lampAt[1],lampAt[2]+.115,.12,shade(iron,1.2));
      glow(lampAt[0],lampAt[1],lampAt[2]-.02,.07,.07,.09,rgb('fff0cf'),.98);
      glow(lampAt[0],lampAt[1],lampAt[2]-.05,.4,.4,.34,rgb('ffdeb3'),.26);
      // The plaque: bronze, with lines of writing.
      {
        const side=doorW+ringW+.42,n=N(side),T=Tn(side);
        plate(W(side,1.42,.012),n,[0,0,1],.2,.14,shade(rgb('6b5a36'),lit(n[0],n[1])),{corners:.9});
        for(let k=0;k<4;k++)plate(W(side+(k===3?-.05:0),1.5-k*.055,.02),n,[0,0,1],k===3?.09:.15,.011,shade(rgb('c9b377'),rand(.9,1.05)),{corners:.4});
        for(const [du,dv] of [[1,1],[1,-1],[-1,1],[-1,-1]])plate([W(side,1.42,.02)[0]+T[0]*du*.18,W(side,1.42,.02)[1]+T[1]*du*.18,z+sill+1.42+dv*.12],n,[0,0,1],.009,.009,shade(rgb('c9b377'),1.1),{corners:0});
      }
    }
    // The keeper's store against the tower, on the side of the open sea: white, under tiles.
    {
      const a=62*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),r=4.35;
      // Its frame: u outwards from the tower, the front towards the way one comes.
      const f=frameAt(x+r*ca,y+r*sa,ca,sa,sa,-ca,z);
      shed(f,{hu:1.75,hv:2.05,eave:2.3,rise:1.05,ridge:'v',walls:['front','back','right'],overhang:.15,quoins:'straight',
        openings:{front:[[-.73,.33,0,1.97],[.7,1.3,1.07,1.83]],right:[[-.04,.64,1.05,1.85]]}});
      const front=[f.nx,f.ny,0],fp=(u,h)=>f.at(u,-2.05,h);
      door(fp(-.2,0),front,f.U,.5,1.95,rgb('3d5a4c'),{leaves:1});
      windowIn(fp(1,1.45),front,f.U,.3,.38,rgb('d9d5c8'));
      windowIn(f.at(1.75,.3,1.45),f.U,f.V,.34,.4,rgb('d9d5c8'),{shutters:rgb('3d5a4c')});
    }
    // An old anchor on a block of stone, where the mole meets the head.
    {const a=228*Math.PI/180;anchor(x+7.9*Math.cos(a),y+7.9*Math.sin(a),a+1.9,z)}
    kit.count.lighthouseFoot=land.count-from;
  }
  // On request (?boxdemo): gear of the quay again, from boxes, beside the same from plates (box-demo.js).
  if(boxDemoOn())addBoxDemo(land,{trays,pallets,bench,rand,pick,obstacle,tones:boxTones,ground});
}
