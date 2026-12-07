// The boats and buoys of Puerto del Faro (the plan is in harbour.js; the helpers
// come from harbour-build.js). A hull is planked: strakes of small flat, hard-edged
// boards that follow the sheer from the transom to the stem, with a boot-top of red
// antifouling at the waterline, a rubbing strake and a painted sheer strake;
// wheelhouses, cabins and deck gear are boards and panes as well. Afloat, every
// splat carries the boat's number and the shader rides it on the water (harbour.js);
// a boat ashore is built the same way down to its keel and stands still.
import {TAU,rgb,shade} from './cloud.js';
import {smooth} from './regions.js';
import {M} from './materials.js';
import {harbourBoats,harbourBuoys,harbourCode,harbourKinds as K} from './harbour.js';

const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(c=>c/l)};
const antifoulRed=rgb('6e2c24'),glass=rgb('1c262b'),deckGrey=rgb('8d8a7c'),teak=rgb('8a6c4a'),darkWood=rgb('4a3a2c');

// One boat. Hull coordinates: u forward along the keel, v to port, z up from the
// waterline. index: its number in harbourFloats, or null for a boat that stands
// ashore with its waterline `lift` above the sea.
export function buildBoat(kit,b,index,lift=0){
  const {add,stroke,plate,rand,lit,mix,tones}=kit,afloat=index!==null;
  // (bottom, keel: another paint below the waterline and on the keel, for a dinghy that lies keel up.)
  const antifoul=b.bottom?rgb(b.bottom):antifoulRed;
  const {len:L,beam:B,kind}=b,ca=Math.cos(b.heading),sa=Math.sin(b.heading);
  const hull=rgb(b.hull),trim=rgb(b.trim),accent=rgb(b.accent),house=rgb(b.house??b.trim);
  // under: a board that carries others (the hull under its seams and marks, a wall under its
  // windows) leaves the colour to them (harbourWeight in harbour.js; render.js for a boat ashore).
  const mats=afloat?{soft:M.harbour+harbourCode(K.afloat,index),plank:M.harbour+harbourCode(K.plank,index),round:M.harbour+harbourCode(K.disc,index),
    under:M.harbour+harbourCode(K.plank,index+32),lamp:M.harbour+harbourCode(K.lampAfloat,index),pane:M.harbour+harbourCode(K.lampAfloat,index+32)}
    :{soft:0,plank:M.masonryStone+.82,round:M.masonryStone,under:M.masonryStone+.975,lamp:null,pane:null};
  // keelUp: a dinghy turned over on trestles, its sheer `lift` above the sea.
  const up=b.keelUp?-1:1;
  const W=(u,v,z)=>[b.x+ca*u-sa*v,b.y+sa*u+ca*v,up*z+lift];
  const D=v=>[ca*v[0]-sa*v[1],sa*v[0]+ca*v[1],up*v[2]];
  // A board: its middle, its normal and a direction in its plane, in hull coordinates.
  const board=(P,X,Z,hy,hz,c,{round=false,layer=12,op=.97,flat=false,under=false}={})=>{
    const n=D(X);
    plate(W(...P),n,D(Z),hy,hz,flat?c:shade(c,lit(n[0],n[1],n[2])),{mat:round?mats.round:under?mats.under:mats.plank,layer,op});
  };
  // A mast or a spar: two boards crossed on its axis, sharp from every side.
  const spar=(A,C,r,c,layer=12)=>{
    const d=C.map((v,j)=>v-A[j]),len=Math.hypot(...d),Z=d.map(v=>v/len),P=A.map((v,j)=>(v+C[j])/2);
    const X1=unit(cross(Z,Math.abs(Z[2])>.9?[1,0,0]:[0,0,1])),X2=unit(cross(Z,X1));
    for(const X of [X1,X2])board(P,X,Z,r,len/2,c,{layer});
  };
  const blob=(u,v,z,su,sv,sz,c,layer=12,op=.995)=>add(...W(u,v,z),su,sv,sz,c,b.heading,op,layer,0,0,mats.soft);
  const line=(A,C,w,c,layer=12)=>stroke(W(...A),W(...C),w,c,{mat:mats.soft,layer});
  const lamp=(u,v,z,r,c,op=.9)=>{if(mats.lamp)add(...W(u,v,z),r,r,r,c,0,op,8,0,0,mats.lamp)};
  // A small box of boards with upright sides, along the keel.
  const box=(u,v,z0,z1,hu,hv,c,{top=c,layer=12}={})=>{
    board([u+hu,v,(z0+z1)/2],[1,0,0],[0,0,1],hv,(z1-z0)/2,c,{layer});board([u-hu,v,(z0+z1)/2],[-1,0,0],[0,0,1],hv,(z1-z0)/2,c,{layer});
    board([u,v+hv,(z0+z1)/2],[0,1,0],[0,0,1],hu,(z1-z0)/2,c,{layer});board([u,v-hv,(z0+z1)/2],[0,-1,0],[0,0,1],hu,(z1-z0)/2,c,{layer});
    if(top)board([u,v,z1],[0,0,1],[1,0,0],hv,hu,top,{layer});
  };

  // ---- The lines of the hull ----
  const F0={trawler:1.3,fisher:.98,sail:.82,open:.62,row:.47}[kind];
  const draft={trawler:1.25,fisher:.95,sail:1.05,open:.4,row:.25}[kind],rake=(kind==='sail'?.11:.075)*L;
  const full=t=>t<.45?.8+.2*Math.sin(Math.PI/2*t/.45):Math.pow(Math.max(0,Math.cos((t-.45)/.55*Math.PI/2)),.62);
  const sheer=t=>F0*(1+.52*Math.max(0,(t-.4)/.6)**2+.12*Math.max(0,(.4-t)/.4)**2);
  // The surface: t from the transom (0) to the stem (1); w from the waterline (0) to
  // the sheer (1), and for a boat ashore down to the keel (-1).
  const S=(t,w,side)=>{
    const top=B/2*full(t),wl=.82-.34*smooth((t-.5)/.5);
    const hb=w>=0?top*(wl+(1-wl)*Math.pow(w,.7)):top*wl*Math.pow(1+w,.55);
    return [-L/2+t*(L-rake*(1-Math.max(0,w))),side*hb,w>=0?w*sheer(t):w*draft];
  };
  const N=Math.max(8,Math.round(L/.42)),strakes=afloat?[0,.15,.42,.66,.86,1]:[-1,-.62,-.28,0,.15,.42,.66,.86,1];
  const decked=kind==='trawler'||kind==='fisher'||kind==='sail',bulwark={trawler:.42,fisher:.3,sail:.05}[kind]??0;
  const deckZ=u=>sheer((u+L/2)/L)-bulwark;
  for(const side of [-1,1])for(let i=0;i<N;i++)for(let k=0;k+1<strakes.length;k++){
    const t0=i/N,t1=(i+1)/N,w0=strakes[k],w1=strakes[k+1];
    const a=S(t0,w0,side),c=S(t1,w0,side),d=S(t0,w1,side),e=S(t1,w1,side);
    const P=a.map((v,j)=>(v+c[j]+d[j]+e[j])/4),along=a.map((v,j)=>(c[j]+e[j]-v-d[j])/2),up=a.map((v,j)=>(d[j]+e[j]-v-c[j])/2);
    let X=unit(cross(along,up));
    if(X[1]*side<0)X=X.map(v=>-v);
    // A board runs with its strake: its long edges follow the sheer, not the level.
    let Z=unit(cross(X,along));
    if(Z[2]<0)Z=Z.map(v=>-v);
    const height=Math.abs(up[0]*Z[0]+up[1]*Z[1]+up[2]*Z[2]);
    // Paint: antifouling below, a weedy boot-top at the water, the hull's colour, the sheer strake in the trim.
    let tone;
    if(w1<=0)tone=mix(shade(antifoul,rand(.85,1.05)),tones.weed,.25*rand(0,1));
    else if(w0===0)tone=mix(shade(antifoul,afloat?.75:1),tones.weed,afloat?.3+.3*rand(0,1):.1);
    else{
      // A plank runs for three metres or so before the next is butted on: one tone each.
      const run=Math.floor((i+3*k)/Math.max(4,Math.round(3*N/L))),h=Math.sin(run*12.9898+k*78.233+side*3.7+L*5.1)*43758.5453;
      tone=shade(w1===1&&kind!=='row'?trim:hull,(.955+.09*(h-Math.floor(h)))*(1-.04*kit.noise(P[0]*.9+b.x,P[2]*3+b.y)));
    }
    board(P,X,Z,Math.hypot(...along)/2+.012,height/2+.01,tone,{layer:8,under:true});
    // The seams: thin dark lines that follow the sheer, at each plank's upper edge and,
    // on a high side, along the middle of the broad strakes.
    if(w0>=0&&w1<1){
      const seam=shade(w0===0?antifoul:hull,.42),run=unit(along),half=Math.hypot(...along)/2+.012;
      board(d.map((v,j)=>(v+e[j])/2+X[j]*.006),X,run,.007,half,seam,{flat:true});
      if(height>.2)board(P.map((v,j)=>v+X[j]*.006),X,run,.006,half,seam,{flat:true});
    }
    // Rust weeps from a scupper here and there, and the paint is scuffed where the boat lies alongside.
    if(w0>.3&&w1<1&&decked&&(i*7+k*3+(side>0?1:0))%11===0)
      board(P.map((v,j)=>v+X[j]*.006),X,Z,.03,height/2,shade(tones.rust,rand(.8,1.05)),{op:.55});
  }
  // The transom, the stem post, the rubbing strake and the gunwale.
  for(let k=0;k+1<strakes.length;k++)for(const side of [-1,1]){
    const a=S(0,strakes[k],side),d=S(0,strakes[k+1],side),hb=(Math.abs(a[1])+Math.abs(d[1]))/2;
    board([a[0],side*hb/2,(a[2]+d[2])/2],[-1,0,0],[0,0,1],hb/2+.01,(d[2]-a[2])/2+.01,
      strakes[k+1]<=0?antifoul:strakes[k]===0?shade(antifoul,.8):shade(strakes[k+1]===1&&kind!=='row'?trim:hull,rand(.95,1.04)),{layer:8});
  }
  {
    const foot=S(1,afloat?0:-1,1),head=S(1,1,1);
    line([foot[0],0,foot[2]],[head[0]+.03,0,head[2]+.1],.05,shade(kind==='row'?darkWood:trim,.9),8);
    if(!afloat){
      // The keel and a rudder with its propeller, for a boat that stands ashore.
      line([-L/2+.2,0,-draft-.05],[L/2-rake-.3,0,-draft-.03],.07,b.keel?rgb(b.keel):shade(antifoul,.8),8);
      if(kind!=='row'&&kind!=='open')board([-L/2-.16,0,-draft*.5],[0,1,0],[0,0,1],.2,draft*.45,shade(antifoul,.9));
      if(kind!=='row'&&kind!=='open')for(let k=0;k<3;k++){const an=TAU*k/3;board([-L/2+.12,.13*Math.cos(an),-draft*.62+.13*Math.sin(an)],[1,0,0],[0,Math.cos(an),Math.sin(an)],.05,.11,rgb('a8873f'),{round:true})}
    }
  }
  // The gunwale is one rail, seven centimetres square, of boards that lap one another: its
  // top, its outside and its inside. Under it runs the rubbing strake, thin and dark.
  {
    const rail=rgb(kind==='open'||kind==='row'?'8a6238':'d9d5c8'),strake=shade(darkWood,.72);
    for(const side of [-1,1])for(let i=0;i<N;i++){
      const A=S(i/N,1,side),C=S((i+1)/N,1,side),d=C.map((v,j)=>v-A[j]),len=Math.hypot(...d),Z=d.map(v=>v/len),P=A.map((v,j)=>(v+C[j])/2);
      let out=unit([-Z[1],Z[0],0]);
      if(out[1]*side<0)out=out.map(v=>-v);
      let up=unit(cross(out,Z));
      if(up[2]<0)up=up.map(v=>-v);
      const tone=shade(rail,1-.03*((i*7)%3)),half=len/2+.025;
      board(P.map((v,j)=>v+up[j]*.036),up,Z,.04,half,tone,{layer:8});
      board(P.map((v,j)=>v+out[j]*.038),out,Z,.037,half,tone,{layer:8});
      board(P.map((v,j)=>v-out[j]*.038),out.map(v=>-v),Z,.037,half,shade(tone,.9));
      const A2=S(i/N,.84,side),C2=S((i+1)/N,.84,side),P2=A2.map((v,j)=>(v+C2[j])/2+out[j]*.016);
      board(P2,out,unit(C2.map((v,j)=>v-A2[j])),.024,half,strake,{flat:true});
    }
  }
  if(b.keelUp)return;
  // Name and number on the bows: small marks in the trim's colour.
  if(b.name)for(const side of [-1,1]){
    const marks=Math.min(11,b.name.length);
    for(let k=0;k<marks;k++){
      if(b.name[k]===' ')continue;
      const t=.74+.012*(side>0?k:marks-1-k)*8.6/L*.9,p=S(t,.7,side),q=S(t+.01,.7,side),r=S(t,.8,side);
      let X=unit(cross(q.map((v,j)=>v-p[j]),r.map((v,j)=>v-p[j])));
      if(X[1]*side<0)X=X.map(v=>-v);
      board(p.map((v,j)=>v+X[j]*.012),X,unit(r.map((v,j)=>v-p[j])),.026,.05,shade(kind==='trawler'||b.hull!=='e6e1d4'?rgb('e6e1d4'):rgb('27405f'),rand(.9,1)),{flat:true,op:.95});
    }
  }

  // ---- Decks and what stands on them ----
  if(decked){
    const deck=kind==='sail'?rgb('cfc9b6'):deckGrey;
    for(let i=0;i<N;i++){
      const t=(i+.5)/N,u0=-L/2+i/N*(L-rake*.1),u1=-L/2+(i+1)/N*(L-rake*.1),um=(u0+u1)/2,z=deckZ(um),dz=deckZ(u1)-deckZ(u0);
      const hb=Math.abs(S(t,1-bulwark/sheer(t),1)[1])-.02;
      if(hb<.06)continue;
      const Z=unit([u1-u0,0,dz]);
      board([um,0,z],[-Z[2],0,Z[0]],Z,hb,(u1-u0)/2+.012,shade(deck,rand(.9,1.04)*(1-.12*kit.noise(um*2+b.x,b.y))),{layer:8});
    }
  }else{
    // An open boat: floor boards, thwarts, and what lies in it.
    const sole=.16*F0;
    for(let i=1;i<N-1;i++){
      const t=(i+.5)/N,um=-L/2+t*L,hb=Math.abs(S(t,.14,1)[1])-.02;
      if(hb>.08)board([um,0,sole],[0,0,1],[1,0,0],hb,L/N/2+.01,shade(kind==='row'?teak:rgb('a39c88'),rand(.82,1.02)),{layer:8});
    }
    for(const t of kind==='row'?[.3,.6]:[.22,.5,.74]){
      const hb=Math.abs(S(t,.66,1)[1])-.01,u=-L/2+t*L,z=.66*sheer(t);
      board([u,0,z],[0,0,1],[1,0,0],hb,.11,shade(teak,rand(.9,1.1)));
      board([u+.11,0,z-.04],[1,0,0],[0,0,1],hb,.04,shade(teak,.8));
    }
    {const t=.93,hb=Math.abs(S(t,1,1)[1]);board([-L/2+t*L-.15,0,sheer(t)-.03],[0,0,1],[1,0,0],hb*.9,.2,shade(teak,rand(.9,1.05)))}
    if(kind==='open'){
      // An outboard on the transom: a cowling, a leg, a tiller arm; a fuel can and a fish box.
      box(-L/2-.16,0,sheer(0)+.02,sheer(0)+.38,.15,.11,rgb('2a2f33'),{top:rgb('3a4046')});
      line([-L/2-.14,0,sheer(0)],[-L/2-.2,0,.02],.05,rgb('8d9396'));
      line([-L/2-.05,0,sheer(0)+.2],[-L/2+.5,.12,sheer(0)+.26],.022,rgb('2a2f33'));
      box(-L/2+.55,-.25,sole,sole+.3,.14,.1,rgb('a8392c'));
      box(.2*L,.12,sole,sole+.2,.36,.22,rgb(index%2?'3f6a8c':'d8d2c4'),{top:shade(rgb('2b3a44'),.8)});
      for(let k=0;k<8;k++){const an=TAU*k/8;line([.05+.2*Math.cos(an),-.2+.2*Math.sin(an),sole+.03],[.05+.2*Math.cos(an+.9),-.2+.2*Math.sin(an+.9),sole+.03],.03,shade(tones.hemp,rand(.8,1.1)))}
    }else for(const side of [-1,1]){
      // Oars shipped along the thwarts.
      line([-L*.32,side*.2,.66*F0+.04],[L*.3,side*.26,.7*F0+.05],.022,shade(rgb('c9b88f'),rand(.9,1.05)));
      board([-L*.36,side*.2,.66*F0+.05],[0,0,1],[1,0,0],.05,.16,rgb('c9b88f'));
    }
  }
  // Glass in a wall: a dark pane in a thin frame, and behind it the cabin lamp of a boat that is lit.
  const pane=(P,X,hw,hh,frame)=>{
    const Y=cross([0,0,1],X),out=P.map((v,j)=>v+X[j]*.008);
    board(out,X,[0,0,1],hw,hh,glass,{flat:true});
    // The sky in the glass: a pale wedge in its upper corner.
    board(out.map((v,j)=>v+X[j]*.004-Y[j]*hw*.3+(j===2?hh*.4:0)),X,[0,0,1],hw*.55,hh*.42,rgb('7f9aa6'),{flat:true,op:.6});
    // By night a warm pane, where the boat is lit.
    if(b.lit&&mats.pane){const n=D(X);plate(W(...out.map((v,j)=>v+X[j]*.006)),n,D([0,0,1]),hw*.96,hh*.94,rgb('e9a352'),{mat:mats.pane,layer:8,op:.92})}
    // The frame: a rubber gasket's dark line inside a painted surround.
    board(out.map((v,j)=>v+X[j]*.008+(j===2?hh+.012:0)),X,[0,0,1],hw+.04,.028,frame);
    board(out.map((v,j)=>v+X[j]*.008-(j===2?hh+.012:0)),X,[0,0,1],hw+.04,.028,frame);
    for(const e of [-1,1])board(out.map((v,j)=>v+X[j]*.008+Y[j]*e*(hw+.012)),X,[0,0,1],.028,hh+.03,frame);
  };
  const lifeRing=(P,X)=>{
    board(P.map((v,j)=>v+X[j]*.02),X,[0,0,1],.2,.2,rgb('d8521f'),{round:true,flat:true});
    board(P.map((v,j)=>v+X[j]*.03),X,[0,0,1],.105,.105,shade(house,.9),{round:true});
  };
  if(kind==='fisher'||kind==='trawler'){
    const big=kind==='trawler',uc=big?-.16*L:-.1*L,hl=big?1.25:Math.max(.72,.115*L),hv=big?1.05:.3*B,z0=deckZ(uc),H=big?2.15:1.85;
    // The wheelhouse: boarded walls with a band of windows, three panes in front; a door aft;
    // a roof with an overhang and a handrail.
    const wall=(X,centre,hw,panes)=>{
      const P=z=>[centre[0],centre[1],z0+z];
      board(P(H/2),X,[0,0,1],hw,H/2+.01,house,{layer:8,under:true});
      const Y=cross([0,0,1],X),w=(2*hw-.14*(panes+1))/panes;
      // A band in the boat's colour round the foot, a rail under the windows, boards' seams between.
      board(P(.12).map((v,j)=>v+X[j]*.006),X,[0,0,1],hw,.12,shade(accent,.92));
      board(P(.93).map((v,j)=>v+X[j]*.01),X,[0,0,1],hw,.022,shade(house,.72));
      for(let o=-hw+.3;o<hw-.1;o+=.3)board(P(.56).map((v,j)=>v+X[j]*.006+Y[j]*o),X,[0,0,1],.006,.32,shade(house,.74),{flat:false});
      for(let k=0;k<panes;k++){
        const o=-hw+.14+w/2+k*(w+.14);
        pane([centre[0]+Y[0]*o,centre[1]+Y[1]*o,z0+1.27],X,w/2,.23,shade(mix(house,darkWood,.72),1.1));
      }
      // Rust and grime below the windows.
      board(P(.6).map((v,j)=>v+X[j]*.006+Y[j]*rand(-.5,.5)*hw),X,[0,0,1],.025,.3,shade(tones.rust,rand(.8,1.05)),{op:.5});
    };
    wall([1,0,0],[uc+hl,0],hv,3);
    wall([0,1,0],[uc,hv],hl,big?3:2);wall([0,-1,0],[uc,-hv],hl,big?3:2);
    wall([-1,0,0],[uc-hl,0],hv,1);
    board([uc-hl-.012,-hv*.45,z0+.86],[-1,0,0],[0,0,1],.3,.84,shade(accent,.9));
    board([uc-hl-.02,-hv*.45,z0+1.3],[-1,0,0],[0,0,1],.1,.1,glass,{round:true,flat:true});
    board([uc,0,z0+H+.03],[0,0,1],[1,0,0],hv+.14,hl+.16,shade(big?trim:accent,.95),{layer:8});
    for(const [du,dv,hw2,X] of [[hl+.16,0,hv+.14,[1,0,0]],[-hl-.16,0,hv+.14,[-1,0,0]],[0,hv+.14,hl+.16,[0,1,0]],[0,-hv-.14,hl+.16,[0,-1,0]]])
      board([uc+du,dv,z0+H],X,[0,0,1],hw2,.035,shade(big?trim:accent,.8));
    for(const sv of [-1,1]){
      for(const su of [-1,1])line([uc+su*hl*.8,sv*hv*.85,z0+H+.03],[uc+su*hl*.8,sv*hv*.85,z0+H+.22],.012,tones.iron);
      line([uc-hl*.8,sv*hv*.85,z0+H+.22],[uc+hl*.8,sv*hv*.85,z0+H+.22],.014,tones.iron);
      // Port red, starboard green.
      blob(uc+hl*.5,sv*(hv+.1),z0+H-.12,.035,.03,.04,rgb(sv>0?'b3241c':'1f8a48'));
    }
    lifeRing([uc,hv,z0+.62],[0,1,0]);
    if(!big)lifeRing([uc-.1,-hv,z0+.62],[0,-1,0]);
    // The mast with its lights, a radar, an aerial and the exhaust.
    const mh=big?3.4:2.1,mu=uc-hl*.3;
    spar([mu,0,z0+H],[mu,0,z0+H+mh],.032,shade(trim,.9),8);
    spar([mu,-.45,z0+H+mh*.7],[mu,.45,z0+H+mh*.7],.016,shade(trim,.85));
    // A brow over the front windows, and the forestay.
    board([uc+hl+.14,0,z0+1.62],unit([.5,0,1]),unit([1,0,-.5]),hv+.04,.13,shade(big?trim:accent,.85));
    {const stem=S(1,1,1);line([mu,0,z0+H+mh*.96],[stem[0]-.1,0,stem[2]+.08],.008,rgb('9a9a94'))}
    blob(mu,0,z0+H+mh+.04,.035,.035,.04,rgb('efe9d6'));
    lamp(mu,0,z0+H+mh+.04,.09,rgb('fff3d6'),.95);
    box(uc+hl*.45,0,z0+H+.32,z0+H+.4,.06,.3,rgb('dcd8cc'));
    line([uc+hl*.45,0,z0+H+.03],[uc+hl*.45,0,z0+H+.32],.02,tones.iron);
    line([uc-hl*.7,hv*.6,z0+H],[uc-hl*.7,hv*.6,z0+H+1.7],.008,rgb('c9c9c4'));
    line([uc-hl+.1,-hv*.7,z0+H],[uc-hl+.1,-hv*.7,z0+H+.75],.045,rgb('33302c'));
    // On deck: a winch forward, a net drum and fish boxes aft, a coil of rope, fenders over the side.
    const fu=uc+hl+(big?1.6:.9);
    box(fu,0,deckZ(fu),deckZ(fu)+.32,.16,.3,shade(tones.rusty,.9),{top:null});
    blob(fu,0,deckZ(fu)+.34,.1,.24,.1,shade(tones.iron,1.3));
    const au=uc-hl-(big?1.7:.85),az=deckZ(au);
    blob(au,0,az+.4,.26,big?.7:.42,.26,shade(rgb('2c4a44'),rand(.85,1.1)),8);
    for(const sv of [-1,1]){
      board([au,sv*(big?.74:.46),az+.4],[0,sv,0],[0,0,1],.32,.32,shade(tones.rusty,1.05),{round:true});
      line([au,sv*(big?.76:.48),az],[au,sv*(big?.76:.48),az+.4],.03,tones.iron);
    }
    for(let k=0;k<(big?5:2);k++){
      const bu=au-(big?1.1:.75)-.02*k,bv=(k%2?-.3:.25)+(big&&k>3?.5:0),bz=deckZ(bu)+Math.floor(k/2)*.21;
      box(bu,bv,bz,bz+.2,.2,.3,rgb(['3f6a8c','d8d2c4','b9683a'][k%3]),{top:k%2?rgb('dfe6e8'):shade(rgb('2b3a44'),.8)});
    }
    {const cu=fu+.7,cz=deckZ(cu)+.03;board([cu,.2,cz],[0,0,1],[1,0,0],.26,.26,shade(tones.hemp,.95),{round:true});board([cu,.2,cz+.012],[0,0,1],[1,0,0],.1,.1,shade(deckGrey,.7),{round:true})}
    if(big){
      // The gantry over the stern and the derrick on the mast.
      const gu=-L/2+1,gz=deckZ(gu);
      for(const sv of [-1,1])spar([gu,sv*B*.36,gz],[gu-.25,sv*B*.2,gz+2.7],.05,shade(accent,.95),8);
      spar([gu-.25,-B*.2,gz+2.7],[gu-.25,B*.2,gz+2.7],.05,shade(accent,.95),8);
      spar([mu,0,z0+H+.5],[gu+.4,0,gz+2.4],.035,shade(trim,.85));
      // Blocks and the falls of the trawl warps from the gantry.
      for(const sv of [-1,1]){blob(gu-.25,sv*B*.12,gz+2.58,.05,.05,.07,tones.iron);line([gu-.25,sv*B*.12,gz+2.5],[gu+.5,sv*.3,gz+.5],.008,rgb('9a9a94'))}
      line([mu,0,z0+H+mh*.9],[gu+.4,0,gz+2.4],.008,rgb('9a9a94'));
      for(let k=0;k<5;k++)blob(gu+.6+rand(-.3,.3),rand(-.6,.6),gz+.12+rand(0,.12),rand(.2,.34),rand(.2,.3),.1,shade(rgb(k%2?'3a2f25':'2c4a44'),rand(.8,1.2)));
    }
  }
  if(kind==='sail'){
    // A cabin trunk with portholes, a cockpit and a tiller; the mast, the boom with the sail
    // furled under its cover, the standing rigging and a pulpit at the bow.
    const cu=.04*L,cl=.17*L,cv=.27*B,cz=deckZ(cu),ch=.36;
    box(cu,0,cz,cz+ch,cl,cv,shade(trim,.98),{top:shade(rgb('cfc9b6'),.97),layer:8});
    for(const sv of [-1,1])for(const du of [-.5,.4]){
      board([cu+du*cl,sv*(cv+.012),cz+ch*.55],[0,sv,0],[0,0,1],.085,.085,rgb('a8873f'),{round:true});
      board([cu+du*cl,sv*(cv+.02),cz+ch*.55],[0,sv,0],[0,0,1],.062,.062,glass,{round:true,flat:true});
      if(b.lit)lamp(cu+du*cl,sv*(cv+.05),cz+ch*.55,.055,rgb('ffd596'),.9);
    }
    board([cu+cl*.2,0,cz+ch+.012],[0,0,1],[1,0,0],.2,.22,shade(teak,1.05));
    const ku=-.3*L;
    board([ku,0,deckZ(ku)+.01],[0,0,1],[1,0,0],B*.2,.13*L,shade(rgb('4c4a44'),1));
    for(const sv of [-1,1])board([ku,sv*B*.21,deckZ(ku)+.07],[0,sv,0],[0,0,1],.13*L,.07,shade(teak,.95));
    line([-L/2+.1,0,deckZ(-L/2)+.25],[ku+.25,0,deckZ(ku)+.42],.022,shade(teak,1.1));
    const mu=.13*L,mz=deckZ(mu),mh=1.22*L;
    spar([mu,0,mz],[mu,0,mz+mh/2],.042,rgb('d9d5c8'),8);spar([mu,0,mz+mh/2-.01],[mu,0,mz+mh],.036,rgb('d9d5c8'),8);
    spar([mu,-B*.3,mz+mh*.55],[mu,B*.3,mz+mh*.55],.014,rgb('d9d5c8'));
    const bz=mz+ch+.42,be=mu-.43*L;
    spar([mu,0,bz],[be,0,bz+.02],.03,rgb('d9d5c8'));
    for(let k=0;k<7;k++)blob(mu-.2-(mu-be-.3)*k/6,0,bz+.09,.2,.075,.085,shade(accent,rand(.9,1.06)),k%3?12:8);
    for(let k=0;k<4;k++)blob(mu-.35-(mu-be-.6)*k/3,0,bz+.09,.012,.09,.1,shade(rgb('efe9dc'),.9));
    const stem=S(1,1,1),wire=rgb('b9bcbb');
    line([mu,0,mz+mh],[stem[0],0,stem[2]+.1],.008,wire);
    line([mu,0,mz+mh],[-L/2+.05,0,sheer(0)+.05],.008,wire);
    for(const sv of [-1,1]){
      const p=S((mu+L/2)/L,1,sv);
      line([mu,0,mz+mh*.93],[mu,sv*B*.3,mz+mh*.55],.007,wire);
      line([mu,sv*B*.3,mz+mh*.55],[p[0],p[1]*.96,p[2]],.007,wire);
      // The pulpit.
      const q=S(.86,1,sv);
      line([q[0],q[1],q[2]],[q[0],q[1],q[2]+.45],.011,wire);
      line([q[0],q[1],q[2]+.45],[stem[0]+.05,0,stem[2]+.5],.012,wire);
    }
    line([stem[0],0,stem[2]],[stem[0]+.05,0,stem[2]+.5],.011,wire);
    blob(mu,0,mz+mh+.03,.03,.03,.035,rgb('efe9d6'));
    lamp(mu,0,mz+mh+.03,.08,rgb('fff3d6'),.95);
  }
  // Fenders over the side, and the lines that hold the boat.
  if(afloat&&kind!=='row'){
    const sides=b.tie?[Math.sign(-sa*b.tie.dx+ca*b.tie.dy)||1]:[];
    for(const sv of sides)for(const t of kind==='trawler'?[.2,.4,.6,.78]:[.3,.62]){
      const p=S(t,.5,sv),tyre=kind==='trawler'||kind==='fisher';
      if(tyre){
        board([p[0],p[1]+sv*.05,p[2]],[0,sv,0],[0,0,1],.24,.24,rgb('1d1d1e'),{round:true});
        board([p[0],p[1]+sv*.06,p[2]],[0,sv,0],[0,0,1],.12,.12,shade(hull,.7),{round:true});
      }else blob(p[0],p[1]+sv*.07,p[2]-.05,.07,.07,.17,rgb(t>.5?'e8e4d8':'33598a'));
      line([p[0],p[1]+sv*.05,p[2]+.15],S(t,1,sv),.012,shade(tones.hemp,.9));
    }
  }
  if(afloat){
    const rope=shade(index%3===1?rgb('3c6ea0'):tones.hemp,rand(.85,1.05));
    if(b.tie){
      // Made fast alongside: a bow line and a stern line, to the quay or to the boat inside.
      const sv=Math.sign(-sa*b.tie.dx+ca*b.tie.dy)||1,rafted=b.tie.d>B/2+1;
      for(const [t,du] of [[.9,1.3],[.07,-1.3]]){
        const p=S(t,1,sv),end=rafted?[p[0]+du*.4,sv*(B/2+1.1),sheer(t)+.15]:[p[0]+du,sv*(b.tie.d+.8),b.top+.28];
        const mid=p.map((v,j)=>(v+end[j])/2-(j===2?.12:0));
        line(p,mid,.016,rope);line(mid,end,.016,rope);
      }
    }else{
      // Swinging at a buoy off the bow.
      const p=S(1,1,1);
      line([p[0],0,p[2]],[L/2+1.3,0,.3],.014,rope);line([L/2+1.3,0,.3],[L/2+2.4,0,.22],.014,rope);
    }
    // What the basin mirrors of it.
    kit.mirror(b.x,b.y,F0*.55,L*.36,B*.4,F0*.5,hull,.7);
    if(kind==='fisher'||kind==='trawler'){const p=W(-.12*L,0,0);kit.mirror(p[0],p[1],F0+1.2,.6,.6,.8,house,.65)}
    if(kind==='sail'){const p=W(.13*L,0,0);kit.mirror(p[0],p[1],F0+L*.6,.05,.05,L*.55,rgb('d9d5c8'),.5)}
  }
}

// A buoy: a mooring ball, or a channel mark with a cage, a lantern and a top mark: a red
// can to port, a green cone to starboard.
function buildBuoy(kit,b,index){
  const {add,stroke,plate,rand,lit,tones}=kit,{x,y}=b;
  const soft=M.harbour+harbourCode(K.afloat,index),plank=M.harbour+harbourCode(K.plank,index),round=M.harbour+harbourCode(K.disc,index);
  if(b.kind==='mooring'){
    // A ball of plates: two rings of eight and a cap (no soft glow about it).
    const orange=rgb('d2581f');
    for(let k=0;k<8;k++){
      const a=TAU*(k+.5)/8,ca=Math.cos(a),sa=Math.sin(a),l=lit(ca,sa);
      plate([x+.27*ca,y+.27*sa,.16],[ca,sa,0],[0,0,1],.27*Math.tan(Math.PI/8)+.006,.13,shade(orange,l*rand(.95,1.05)),{mat:plank,layer:8});
      plate([x+.2*ca,y+.2*sa,.345],unit([ca,sa,1]),unit([-ca,-sa,1]),.2*Math.tan(Math.PI/8)+.006,.1,shade(orange,lit(ca*.7,sa*.7,.7)*rand(.95,1.05)),{mat:plank,layer:8});
    }
    add(x,y,.16,.2,.2,.14,shade(orange,.7),0,.995,8,0,0,soft);
    plate([x,y,.415],[0,0,1],[1,0,0],.15,.15,rgb('e6e1d4'),{mat:round});
    plate([x,y,.045],[0,0,1],[1,0,0],.36,.36,shade(tones.weed,.8),{mat:round,op:.8});
    add(x,y,.44,.04,.04,.06,tones.iron,0,.97,12,0,0,soft);
    kit.mirror(x,y,.2,.24,.24,.16,rgb('d2581f'),.45);
    return;
  }
  const red=b.kind==='red',tone=rgb(red?'b3261d':'1f8a48'),n=10,flash=M.harbour+harbourCode(K.flash,index);
  // The body in two bands of plates, rusty and weedy at the water.
  for(let k=0;k<n;k++){
    const a=TAU*(k+.5)/n,ca=Math.cos(a),sa=Math.sin(a),l=lit(ca,sa);
    for(const [z0,z1,r0,r1,c] of [[.04,.32,.56,.54,shade(tones.weed,.9)],[.32,.6,.54,red?.52:.46,shade(tones.rusty,1.05)],[.6,1.25,red?.52:.46,red?.5:.22,shade(tone,rand(.92,1.05))]]){
      const lean=(r0-r1)/(z1-z0),m=Math.hypot(1,lean),X=[ca/m,sa/m,lean/m],Z=[-ca*lean/m,-sa*lean/m,1/m],r=(r0+r1)/2;
      plate([x+r*ca,y+r*sa,(z0+z1)/2],X,Z,r*Math.tan(Math.PI/n)+.008,(z1-z0)/2*m+.008,shade(c,l),{mat:plank,layer:8});
    }
  }
  plate([x,y,1.25],[0,0,1],[1,0,0],red?.5:.23,red?.5:.23,shade(tone,1.1),{mat:round});
  add(x,y,.6,.36,.36,.5,shade(tone,.8),0,.995,8,0,0,soft);
  // The cage, the lantern and the top mark.
  const P=(a,r,z)=>[x+r*Math.cos(a),y+r*Math.sin(a),z];
  for(let k=0;k<4;k++){
    const a=TAU*k/4+.4;
    stroke(P(a,red?.4:.2,1.25),P(a,.14,1.95),.02,tone,{mat:soft,layer:12});
    stroke(P(a,.14,1.95),P(a+TAU/4,.14,1.95),.016,tone,{mat:soft,layer:12});
  }
  add(x,y,1.82,.07,.07,.09,rgb('d9d5c8'),0,.9,12,0,0,soft);
  add(x,y,1.82,.1,.1,.1,tone,0,.98,8,0,0,flash);
  add(x,y,1.82,.7,.7,.6,tone,0,.28,8,0,0,flash);
  stroke([x,y,1.95],[x,y,2.5],.016,tones.iron,{mat:soft,layer:12});
  for(let k=0;k<6;k++){
    const a=TAU*(k+.5)/6,ca=Math.cos(a),sa=Math.sin(a);
    if(red)plate([x+.15*ca,y+.15*sa,2.36],[ca,sa,0],[0,0,1],.09,.13,shade(tone,lit(ca,sa)),{mat:plank});
    else plate([x+.09*ca,y+.09*sa,2.37],unit([ca,sa,.6]),unit([-ca*.6,-sa*.6,1]),.1,.16,shade(tone,lit(ca,sa)),{mat:plank});
  }
  if(red)plate([x,y,2.49],[0,0,1],[1,0,0],.15,.15,tone,{mat:round});
  kit.mirror(x,y,1,.45,.45,.9,tone,.75);
}

export function addBoats(kit){
  harbourBoats.forEach((b,i)=>buildBoat(kit,b,i));
  harbourBuoys.forEach((b,k)=>buildBuoy(kit,b,harbourBoats.length+k));
}
