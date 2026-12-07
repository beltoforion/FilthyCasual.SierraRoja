// Conifers built the way they grow: a tapering trunk with bark and the stubs of
// dead branches, whorls of boughs that droop and turn up at their tips (spruce),
// lie in flat plates (fir) or stand up against the stem (cypress), and on every
// bough lateral twigs with needle shoots. No two boughs are alike: they differ in
// length, some are broken and some are missing, so the trunk shows in the gaps.
//
// A template is modelled 10 m tall and has three detail levels:
//   far    (beyond about 175 m): the trunk and a spiral of soft bough masses;
//   middle (to about 175 m):     per bough its wood, a dark underside and one soft
//                                spray per lateral twig, snow patches on top;
//   near   (within about 42 m):  per lateral twig its wood and its needle shoots,
//                                small elongated splats, with bark scales, dead
//                                twigs, lichen, cones and snow lumps.
// Needles run from dark blue-green inside to lighter yellow-green at the tips; the
// undersides are darker, and a few dead needles inside are brown.
//
// Snow: every spray and shoot says whether snow settles on it. The splat's layer is
// 9 on the upper side of a bough and 10 underneath and inside; the snow cover of the
// shader (render.js) whitens the first and leaves the second dark. Templates of the
// snowy highland also carry their own snow: patches on the upper side of the boughs,
// more of them on the wide lower ones.
import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';
import {barkGrain} from './foliage.js';

const leafy=15,mass=100,grain=101,fine=102;
export const snowHolds=9,snowFree=10;
const colours=list=>list.map(rgb);
const polar=(p,a,r,h=0)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+h];
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const mix=(a,b,t)=>a+(b-a)*t;
const along=(p,d,l)=>p.map((v,i)=>v+d[i]*l);
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l)};
const ramp=(stops,t)=>{
  const f=clamp(t,0,.9999)*(stops.length-1),i=Math.floor(f);
  return lerp(stops[i],stops[i+1],f-i);
};
// Like Cloud.stroke, with the snow mark as the layer.
function stroke(cloud,a,b,width,color,opacity=.98,material=0,thickness=width,layer=8){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],span=Math.hypot(dx,dy),length=Math.hypot(span,dz);
  const x=(a[0]+b[0])*.5,y=(a[1]+b[1])*.5,z=(a[2]+b[2])*.5;
  if(span<.0001)cloud.add(x,y,z,width,thickness,Math.max(.004,length*.44),color,0,opacity,layer,0,0,material);
  else cloud.add(x,y,z,Math.max(.004,length*.44),width,thickness,color,Math.atan2(dy,dx),opacity,layer,dz*dx/(span*span),dz*dy/(span*span),material);
}

// Needles from the inside of the crown to the shoot tips, the tone of the undersides,
// dead needles, and bark: its body, the lit ridges and the furrows.
export const coniferPalettes={
  spruce:{needles:colours(['16291f','1f382a','2a4a32','37593a','4f7340']),tip:rgb('456339'),under:rgb('14241d'),dead:rgb('6a4b2d'),
    bark:rgb('554941'),ridge:rgb('776a5f'),furrow:rgb('342a23'),twig:rgb('54463a')},
  // Norway spruce: a warmer, yellower green.
  norway:{needles:colours(['192a1b','233a23','2f4a2a','3d5a31','536e3a']),tip:rgb('4c6636'),under:rgb('15231a'),dead:rgb('6a4b2d'),
    bark:rgb('5a4a3d'),ridge:rgb('7c6a58'),furrow:rgb('362a21'),twig:rgb('584736')},
  // Engelmann and blue spruce: a glaucous, blue-grey green.
  blueSpruce:{needles:colours(['1b2e2c','27413c','345349','46685d','5e8372']),tip:rgb('557565'),under:rgb('172624'),dead:rgb('6d5233'),
    bark:rgb('5b5049'),ridge:rgb('7d7168'),furrow:rgb('393029'),twig:rgb('594c41')},
  // Subalpine and silver fir: deep green above, silvery underneath, smooth grey bark.
  fir:{needles:colours(['152b25','1e3b32','29503f','36614a','4a7a55']),tip:rgb('46704f'),under:rgb('34504a'),dead:rgb('70502f'),
    bark:rgb('77726a'),ridge:rgb('9a958a'),furrow:rgb('4c4842'),twig:rgb('62584c')},
  hemlock:{needles:colours(['192c20','233c2a','2d4a32','3a5a3c','4e7046']),tip:rgb('6a8c52'),under:rgb('1a2a20'),dead:rgb('6b4c30'),
    bark:rgb('5e4535'),ridge:rgb('7a5c48'),furrow:rgb('3d2c22'),twig:rgb('59402f')},
  // Sugi: red-brown fibrous bark, dark green ropes of awl needles that bronze at the tips.
  sugi:{needles:colours(['1e3320','27402a','314c2b','3f5a30','566a37']),tip:rgb('74803f'),under:rgb('1a2a1c'),dead:rgb('7a4e2c'),
    bark:rgb('7a4a33'),ridge:rgb('9a6447'),furrow:rgb('4a2c20'),twig:rgb('6e4630')},
  cypress:{needles:colours(['1c2c1f','263a26','31492c','3e5a33','506a3a']),tip:rgb('66803f'),under:rgb('182419'),dead:rgb('75603a'),
    bark:rgb('6b5a4a'),ridge:rgb('8a7763'),furrow:rgb('43362b'),twig:rgb('5f4d3c')},
  // The trees of the Yosemite valley (yosemite-forest.js).
  whiteFir:{needles:colours(['1a2f2c','233e38','2f4f47','3e6256','54786a']),tip:rgb('4e7062'),under:rgb('34504c'),dead:rgb('6d5233'),
    bark:rgb('5d544b'),ridge:rgb('878173'),furrow:rgb('3f3832'),twig:rgb('574d44')},
  ponderosa:{needles:colours(['24392a','314b35','405c3e','527046','6a8452']),tip:rgb('62783f'),under:rgb('1a2a20'),dead:rgb('8a6a3a'),
    bark:rgb('7a5540'),ridge:rgb('ac7860'),furrow:rgb('4a3328'),twig:rgb('654b3e')},
  incenseCedar:{needles:colours(['33492a','435e35','54733d','678846','7d9a52']),tip:rgb('74903f'),under:rgb('24351f'),dead:rgb('7a5a34'),
    bark:rgb('7a4a33'),ridge:rgb('a2603f'),furrow:rgb('4a2c20'),twig:rgb('6b3f2c')},
  // A dead tree: silver-grey wood, the last bark in dark shreds.
  dead:{needles:colours(['5a4630','6a4f33','7a5a38','80603c','8a6a44']),tip:rgb('8a6a44'),under:rgb('4a3a2a'),dead:rgb('6a4b2d'),
    bark:rgb('8d877c'),ridge:rgb('a8a297'),furrow:rgb('5a544b'),twig:rgb('7d766b')}
};
const snowTop=rgb('eef2f6'),snowShade=rgb('d5dde7'),lichen=rgb('9aa58a');

const defaults={
  palette:coniferPalettes.spruce,
  top:10,          // height of the model
  base:1.1,        // where the live crown begins
  radius:2.5,      // reach of the longest boughs
  taper:.9,        // how the reach falls off towards the top (below 1: a column, above 1: a slim tip)
  skirt:.2,        // the lowest boughs are shorter by this share
  gap:[.66,.29],   // distance between whorls at the crown base and at the top
  per:[4.4,6],     // boughs in a whorl
  between:.3,      // chance of a weaker bough between two whorls
  rise:[-.18,.55], // slope of a bough where it leaves the trunk, at the crown base and at the top
  droop:[.5,.22],  // how far it sags on its way out
  lift:[.36,.08],  // how much its tip turns up again
  frond:.3,        // length of the lateral twigs as a share of the bough
  sweep:1.0,       // their angle to the bough
  hang:[1.5,.8],   // how steeply they hang, at the crown base and at the top
  flat:false,      // fir: laterals and needles lie in one plane
  twigGap:.25,     // distance between laterals along a bough
  shootGap:.062,   // distance between needle shoots along a lateral
  shoot:.12,       // length of a needle shoot
  needle:.03,      // half its width with the needles on both sides
  miss:.14,        // share of the boughs that are missing
  snapped:.06,     // share that are broken off short
  stubs:9,         // dead stubs under the crown
  girth:.19,lean:0,bow:.18,
  core:.5,         // opacity of the dark inside of the crown
  snow:0,          // snow of its own on the boughs (0 to 1)
  cones:0,upright:false,
  deadFrom:2,      // boughs above this share of the crown are dead (2: none, 0: all)
  broken:0,        // the trunk is snapped at this share of its height (0: whole)
  flag:null,       // {power, from}: the wind has taken the boughs of one side above `from`
  nod:0,           // hemlock: the leader bends over at the top
  tuft:false,      // pine: long needles in tufts towards the ends of the twigs
  grain:1          // coarser detail for small templates (young trees are drawn much smaller)
};

export function conifer(seed,spec={}){
  const s={...defaults,...spec},rand=random(seed),H=s.top,P=s.palette,g=s.grain;
  const far=new Cloud(64),mid=new Cloud(1024),near=new Cloud(4096);
  const lean=s.flag?s.flag.dir??rand(0,TAU):rand(0,TAU),bow=s.bow*rand(.5,1.3),phase=rand(0,TAU);
  const centre=z=>{
    const u=z/10,sway=.035*Math.min(1,Math.max(0,z)/3);
    const off=s.lean*z+bow*u*u+s.nod*Math.max(0,z-.86*H)**2;
    return [Math.cos(lean)*off+sway*Math.sin(z*.8+phase),Math.sin(lean)*off+sway*Math.cos(z*.65+phase),z];
  };
  const trunkTop=s.broken?s.broken*H:H;
  const radius=z=>s.girth*Math.pow(Math.max(.05,1-z/(H*1.03)),1.15)+s.girth*.55*Math.exp(-z*z/.22);
  const barkAt=z=>shade(lerp(P.bark,P.twig,clamp(z/H-.35,0,.6)),rand(.9,1.08));

  // ---- Trunk: long overlapping strokes, so that it stands as one tapering column.
  const pieces=s.broken?3:4;
  for(let i=0;i<pieces;i++){
    const zm=(i+.5)*trunkTop/pieces,half=.62*trunkTop/pieces;
    stroke(far,centre(Math.max(-.25,zm-half)),centre(Math.min(trunkTop,zm+half)),radius(zm)*.86,barkAt(zm),.99);
  }
  for(let i=0;i<5;i++){
    const a=lean+i*TAU/5+rand(-.3,.3);
    stroke(mid,polar([0,0,-.06],a,s.girth*rand(1.5,2.3)),polar(centre(.55),a,s.girth*.4),s.girth*.3,shade(P.bark,rand(.8,.95)),.99,0,s.girth*.24);
  }
  if(s.broken){
    // A snapped stem ends in splinters of different lengths.
    const p=centre(trunkTop),r=radius(trunkTop);
    for(let k=0;k<5;k++){
      const a=phase+k*1.3,len=rand(.15,.7);
      stroke(k<3?mid:near,polar(p,a,r*.5,-.12),polar(p,a+rand(-.3,.3),r*.25,len),r*.3,shade(P.ridge,rand(.95,1.2)),.98,k<3?0:grain);
    }
  }

  // ---- Boughs. t runs from 0 at the crown base to 1 at the top.
  const crownTop=s.broken?trunkTop-.15:H-.34,span=H-s.base;
  const reachAt=t=>s.profile?s.profile(t):s.radius*Math.pow(Math.max(0,1-t),s.taper)*(1-s.skirt*Math.exp(-t/.07))+.1;
  const boughs=[];
  function bough(z,a,reach,t,weak){
    const rise=mix(s.rise[0],s.rise[1],t)+rand(-.12,.12),droop=mix(s.droop[0],s.droop[1],t)*rand(.7,1.3),lift=mix(s.lift[0],s.lift[1],t)*rand(.6,1.3);
    // The reach is measured on the ground; a steep bough is longer than its reach.
    const steep=rise-.6*droop,root=polar(centre(z),a,radius(z)*.6),up=rise-droop+lift;
    // No bough ends above the leader.
    const L=Math.min(reach*Math.sqrt(1+steep*steep),up>0?(.72*(H-z)+.05)/up:99);
    const dead=t>s.deadFrom||rand(0,1)<(s.deadShare??0),snapped=dead||rand(0,1)<s.snapped;
    boughs.push({root,a,L:snapped?L*(dead?rand(.45,1):rand(.25,.6)):L,whole:L,t,rise,droop,lift,flatten:1/Math.sqrt(1+steep*steep),curl:rand(-.22,.22),dead,snapped,weak,
      tone:rand(-.08,.08),hold:clamp(.4+.45*Math.min(1,reach/2),0,1)});
  }
  let turn=rand(0,TAU);
  for(let z=s.base+rand(0,.25);z<crownTop;){
    const t=clamp((z-s.base)/span,0,1),reach=reachAt(t),n=Math.max(2,Math.round(rand(s.per[0],s.per[1])));
    turn+=2.39996+rand(-.35,.35);
    for(let k=0;k<n;k++){
      const a=turn+k*TAU/n+rand(-.3,.3);
      let r=reach*rand(.7,1.16);
      if(s.flag){
        // The lee side keeps its boughs; the windward side loses them towards the top.
        const lee=.5+.5*Math.cos(a-lean),w=s.flag.power*clamp((t-s.flag.from)/.25,0,1);
        r*=mix(1,.12+1.05*lee*lee,w);
        if(r<.28)continue;
      }
      if(rand(0,1)<s.miss)continue;
      bough(z+rand(-.12,.12)*(1-.6*t),a,r,t,false);
    }
    const step=mix(s.gap[0],s.gap[1],t)*rand(.85,1.18);
    if(rand(0,1)<s.between&&z+step*.5<crownTop)bough(z+step*rand(.35,.65),rand(0,TAU),reach*rand(.3,.6),t,true);
    z+=step;
  }
  const at=(b,u)=>{
    const h=b.L*u*b.flatten,a=b.a+b.curl*u*u;
    return [b.root[0]+Math.cos(a)*h,b.root[1]+Math.sin(a)*h,b.root[2]+b.L*(b.rise*u-b.droop*u*u+b.lift*u**5)];
  };
  // Needle colour: darker inside (u: along the bough, f: along its lateral) and lower in the crown.
  const needle=(b,u,f,light=1)=>{
    if(rand(0,1)<.07*(.55-u))return shade(P.dead,rand(.8,1.15));
    const c=ramp(P.needles,.06+.44*u*u+.22*f+b.tone+rand(-.06,.06));
    return shade(c,light*(.86+.18*b.t)*rand(.92,1.09));
  };
  const snowy=()=>shade(rand(0,1)<.3?snowShade:snowTop,rand(.94,1.03));
  // From afar the needles lose their colour to the air: darker and greyer than close up.
  const farTone=(x,light)=>{const c=ramp(P.needles,x),grey=.3*c[0]+.59*c[1]+.11*c[2];return shade(c.map(v=>v+(grey-v)*.3),light)};

  // ---- Far: a spiral of soft bough masses round the trunk; they vanish near the eye.
  const live=boughs.filter(b=>!b.dead);
  if(live.length){
    const tLow=Math.min(...live.map(b=>b.t)),tHigh=Math.max(...live.map(b=>b.t)),N=s.masses??Math.round(clamp(10+4*s.radius,12,24));
    let a=phase;
    for(let i=0;i<N;i++){
      const t=mix(tLow,tHigh,(i+.5)/N),z=s.base+t*span,r=reachAt(t)*rand(.82,1.08);
      a+=2.39996+rand(-.3,.3);
      let w=1;
      if(s.flag){const lee=.5+.5*Math.cos(a-lean);w=mix(1,.15+lee*lee,s.flag.power*clamp((t-s.flag.from)/.25,0,1))}
      const slope=mix(s.rise[0],s.rise[1],t)-.75*mix(s.droop[0],s.droop[1],t),out=.5*r*w+.04;
      const p=polar(centre(z),a,out,slope*out);
      far.add(...p,(.42*r*w+.1)*rand(.8,1.2),(.4*r*Math.sqrt(w)+.09)*rand(.75,1.15),span/N*1.3+.1,farTone(.2+.3*t+rand(-.08,.08),.7+.12*t),a,.9,8,
        slope*Math.cos(a),slope*Math.sin(a),mass);
      if(s.snow&&rand(0,1)<s.snow*(.3+.5*(1-t))&&w>.6)
        far.add(...polar(centre(z),a,.62*r,slope*.62*r+span/N*.55+.1),.3*r+.08,.26*r+.07,.07,snowy(),a,.8,8,slope*Math.cos(a),slope*Math.sin(a),mass);
    }
    // The inside of the crown, and the leader as a thin line.
    for(let i=0;i<2;i++){
      const t=mix(tLow,tHigh,.25+.4*i),z=s.base+t*span;
      far.add(...centre(z),reachAt(t)*.4+.08,reachAt(t)*.38+.08,span*.2,farTone(.15,.68),rand(0,TAU),.85,8,0,0,mass);
    }
    if(!s.broken&&s.deadFrom>1)stroke(far,centre(crownTop-.3),centre(H-.05),.05,farTone(.4,.9),.8,mass);
  }

  // ---- Dead stubs under the crown, and a few inside its lower part.
  for(let i=0;i<s.stubs;i++){
    const z=rand(.45*s.base+.2,s.base+.9),a=rand(0,TAU),len=rand(.25,1.15)*Math.min(1.2,s.radius*.45),root=polar(centre(z),a,radius(z)*.7);
    const end=polar(root,a+rand(-.2,.2),len,-len*rand(.1,.5)),c=shade(P.twig,rand(.75,1.1));
    stroke(i%2?mid:near,root,end,(.012+.012*len)*g,c,.97,i%2?0:fine,undefined,snowFree);
    for(let k=0;k<2;k++){
      const p=lerp(root,end,rand(.35,.95)),q=polar(p,a+rand(-1.3,1.3),rand(.1,.3),rand(-.2,.1));
      stroke(near,p,q,.006*g,shade(c,rand(.9,1.2)),.92,fine,undefined,snowFree);
    }
    // Beard lichen hangs from the old wood.
    if(rand(0,1)<.5){const p=lerp(root,end,rand(.4,.9));stroke(near,p,[p[0]+rand(-.03,.03),p[1]+rand(-.03,.03),p[2]-rand(.08,.2)],.012*g,shade(lichen,rand(.85,1.1)),.8,fine,undefined,snowFree)}
  }

  // ---- The boughs themselves.
  for(const b of boughs){
    const L=b.L,wood=(.011+.013*b.whole)*Math.sqrt(g),az=u=>b.a+b.curl*u*u;
    if(b.dead||b.snapped&&rand(0,1)<.6){
      // A dead or broken bough: grey wood, a few bare twigs, lichen.
      const c=shade(b.dead?P.ridge:P.twig,rand(.8,1.05)),end=at(b,1);
      stroke(mid,b.root,at(b,.55),wood*1.25,c,.98,0,wood*1.25,snowFree);
      stroke(b.weak?near:mid,at(b,.5),end,wood*.8,c,.97,b.weak?fine:0,wood*.8,snowFree);
      for(let k=0;k<Math.round(1+L*2.2);k++){
        const u=rand(.3,1),p=at(b,u),q=polar(p,az(u)+(k%2?1:-1)*rand(.6,1.3),rand(.12,.45)*Math.min(1,L),rand(-.18,.12));
        stroke(k%3?near:mid,p,q,.007*g,shade(c,rand(.9,1.15)),.94,k%3?fine:0,.007*g,snowFree);
      }
      if(rand(0,1)<.4){const p=at(b,rand(.5,.95));stroke(near,p,[p[0],p[1],p[2]-rand(.08,.22)],.012*g,shade(lichen,rand(.85,1.1)),.8,fine,undefined,snowFree)}
      if(s.snow&&rand(0,1)<s.snow*.5){
        const u=rand(.3,.8),p=at(b,u);
        mid.add(p[0],p[1],p[2]+wood+.02,.09+.06*L,.03,.022,snowy(),az(u),.92,8,0,0,0);
      }
      continue;
    }
    // Wood shows in the inner part, where the needles have fallen.
    stroke(mid,b.root,at(b,.5),wood,shade(P.twig,rand(.85,1.05)),.98,0,wood,snowFree);
    stroke(near,at(b,.48),at(b,.9),wood*.6,shade(P.twig,rand(.9,1.1)),.95,fine,wood*.6,snowFree);
    // The underside: the dark body of the bough. On a spruce it is the curtain of hanging
    // laterals and as deep as they hang; on a fir it is a thin plate.
    const hangAt=mix(s.hang[0],s.hang[1],b.t),fall=1/Math.sqrt(1+hangAt*hangAt),half=L*s.frond*Math.sin(s.sweep)*fall;
    const depth=s.flat?.045:clamp(.36*L*s.frond*hangAt*fall,.075,.22);
    const tongues=Math.max(1,Math.round(L/(.85*g)));
    for(let k=0;k<tongues;k++){
      const u0=.14+.84*k/tongues,u1=.14+.84*(k+1)/tongues+.04,sink=s.flat?.05:depth*.9;
      const p=at(b,u0),q=at(b,Math.min(1.02,u1));p[2]-=sink;q[2]-=sink;
      const shape=Math.sin(Math.PI*(.14+.76*(u0+u1)/2));
      stroke(mid,p,q,clamp(.5*half*shape,s.flat?.07:.085,.3),shade(lerp(P.under,P.needles[1],.25+.3*(u0+u1)/2),(.86+.16*b.t)*rand(.9,1.08)),.84,leafy,depth,snowFree);
    }
    // Laterals, alternately left and right, longest in the middle of the bough.
    const first=.2+.1*rand(0,1),count=Math.max(2,Math.round(L*(1-first)/(s.twigGap*g))),patch=rand(0,TAU);
    for(let i=0;i<count;i++){
      const u=first+(1-first)*(i+rand(.25,.75))/count,side=i%2?1:-1,p=at(b,u);
      const l=Math.max(.15*Math.sqrt(g),L*s.frond*Math.pow(Math.sin(Math.PI*(.1+.86*u)),.8)*rand(.72,1.22));
      const dirA=az(u)+side*(s.sweep+rand(-.18,.18)),slope=(b.rise-2*b.droop*u+5*b.lift*u**4)*Math.cos(s.sweep)-hangAt*rand(.7,1.3);
      const flatten=1/Math.sqrt(1+slope*slope),tip=polar(p,dirA,l*flatten,l*slope*flatten);
      // Snow lies on the laterals in runs, more of it on the wide lower boughs.
      const holds=Math.sin(u*9+patch)+rand(-.5,.5)<2*b.hold-1,mark=holds?snowHolds:snowFree;
      // Three laterals in four carry a soft spray for the middle distance, a little wider for the fourth.
      const w=1.12*(s.flat?.055+.17*l:.06+.1*l);
      if(i%4!==2)stroke(mid,lerp(p,tip,.1),lerp(p,tip,1.04),w,needle(b,u,.5),.88,leafy,s.flat?.036:w*.85,mark);
      stroke(near,p,lerp(p,tip,.85),(.005+.004*l)*g,shade(P.twig,rand(.9,1.2)),.9,fine,undefined,snowFree);
      // Needle shoots along the lateral, pointing forwards; in a plane on a fir, all round on a spruce.
      const d=unit([tip[0]-p[0],tip[1]-p[1],tip[2]-p[2]]),h=unit([-d[1],d[0],0]),v=[-d[2]*h[1],d[2]*h[0],d[0]*h[1]-d[1]*h[0]];
      const shoots=Math.max(2,Math.round(l/(s.shootGap*g)));
      for(let k=0;k<shoots;k++){
        const f=s.tuft?rand(.5,1.04):(k+rand(.3,.8))/shoots,q=lerp(p,tip,f),sd=k%2?1:-1,th=s.tuft?rand(.3,1.3):rand(.55,1.0),ph=s.flat?rand(-.3,.3):rand(-1.35,1.35);
        const c=Math.cos(th),sn=Math.sin(th)*sd,dir=d.map((x,n)=>x*c+(h[n]*Math.cos(ph)+v[n]*Math.sin(ph))*sn);
        const len=s.shoot*g*rand(.75,1.3)*(1.15-.4*f),below=dir[2]<-.45;
        stroke(near,q,along(q,dir,len),s.needle*g*rand(.8,1.25),needle(b,u,f,below?.84:1.02),.93,fine,s.needle*g*(s.flat?.3:.5),below?snowFree:mark);
      }
      stroke(near,tip,along(tip,d,s.shoot*g*rand(.7,1.1)),s.needle*g*.8,shade(P.tip,rand(.86,1.14)*(.84+.2*b.t)),.94,fine,s.needle*g*.4,mark);
      if(s.snow&&holds&&rand(0,1)<s.snow*.9)for(let k=0;k<2;k++){
        // Lumps of snow on the lateral: small, uneven, never under it.
        const q=lerp(p,tip,rand(.15,.85));
        near.add(q[0]+rand(-.02,.02),q[1]+rand(-.02,.02),q[2]+.02*g+.012,(.045+.09*l)*rand(.7,1.4),(.02+.012*l)*rand(.8,1.3)*g,.017*g,snowy(),dirA+rand(-.25,.25),.95,snowHolds,
          slope*Math.cos(dirA),slope*Math.sin(dirA),fine);
      }
    }
    // The bough's own end, and needles along its upper side.
    stroke(mid,at(b,.9),at(b,1.05),.04+.02*L,shade(P.tip,rand(.86,1.1)*(.84+.2*b.t)),.86,leafy,.03,rand(0,1)<b.hold?snowHolds:snowFree);
    for(let u=.3;u<1.02;u+=.1*g/L){
      const p=at(b,u),a=az(u)+(rand(0,1)<.5?1:-1)*rand(.3,.8),len=s.shoot*g*rand(.7,1.1),slope=b.rise-2*b.droop*u+5*b.lift*u**4+rand(.1,.5);
      stroke(near,p,polar(p,a,len,len*slope),s.needle*g*.8,needle(b,u,.3,1.05),.94,fine,s.needle*g*.4,rand(0,1)<b.hold?snowHolds:snowFree);
    }
    // Dead twigs and brown needles near the trunk.
    for(let k=0;k<Math.round(1+L);k++){
      const u=rand(.05,.3),p=at(b,u),q=polar(p,az(u)+(k%2?1:-1)*rand(.5,1.3),rand(.08,.28),rand(-.15,.05));
      stroke(near,p,q,.006*g,shade(k%3?P.twig:P.dead,rand(.8,1.2)),.9,fine,undefined,snowFree);
    }
    if(s.snow){
      // Snow of its own: flat patches on the upper side, in runs, with gaps.
      // They are foliage to the renderer, so that they shrink near the eye as the sprays do
      // and the lumps of the near level take their place.
      const n=Math.round(L/.45+.5);
      for(let k=0;k<n;k++){
        if(rand(0,1)>s.snow*(.45+.6*b.hold))continue;
        const u=.2+.78*(k+rand(.15,.85))/n,p=at(b,u),slope=b.rise-2*b.droop*u+5*b.lift*u**4,shape=Math.sin(Math.PI*(.12+.8*u));
        const off=rand(-.5,.5)*half*shape,a=az(u);
        mid.add(p[0]-Math.sin(a)*off,p[1]+Math.cos(a)*off,p[2]+.06,(.17+.12*L)*rand(.7,1.3),clamp(.36*half*shape,.045,.13)*rand(.7,1.2),.035,snowy(),a+rand(-.4,.4),.93,snowHolds,
          slope*Math.cos(a),slope*Math.sin(a),leafy);
      }
      for(let u=.25;u<1;u+=.24*g/L)if(rand(0,1)<s.snow*b.hold){
        const p=at(b,u+rand(-.03,.03));
        near.add(p[0],p[1],p[2]+.035,rand(.07,.14)*g,rand(.026,.04)*g,.022*g,snowy(),az(u)+rand(-.3,.3),.95,snowHolds,0,0,fine);
      }
    }
  }
  // Cones: a spruce hangs them from its upper boughs, a fir stands them on top.
  const bearing=live.filter(b=>b.t>.5&&!b.snapped);
  for(let i=0;i<s.cones&&bearing.length;i++){
    const b=bearing[Math.floor(rand(0,bearing.length))],p=at(b,rand(.6,.97)),len=rand(.045,.07)*(s.upright?.8:1);
    near.add(p[0],p[1],p[2]+(s.upright?len+.02:-len-.02),.02,.02,len,shade(s.upright?rgb('5f4b55'):rgb('7a5433'),rand(.85,1.15)),0,.97,snowFree,0,0,grain);
  }

  // ---- The inside of the crown: dark and soft round the trunk, from the middle upwards.
  if(s.core)for(const t of [.22,.34,.46,.57,.67,.76,.84,.91]){
    if(t>s.deadFrom||s.broken&&s.base+t*span>trunkTop-.4)continue;
    const z=s.base+t*span,r=reachAt(t)*.24+.05;
    mid.add(...centre(z),r,r,span*.075,shade(lerp(P.under,P.needles[0],.5),.95),rand(0,TAU),s.core,snowFree,0,0,leafy);
  }

  // ---- The top: a thin leader with a few short twigs, not a spike.
  if(!s.broken){
    const z0=crownTop-.15,dead=s.deadFrom<1,c=dead?shade(P.ridge,.9):shade(lerp(P.twig,P.needles[2],.5),1);
    stroke(mid,centre(z0),centre(H),.018*Math.sqrt(g),c,.97,0,undefined,snowFree);
    if(!dead){
      stroke(mid,centre(z0+.05),centre(H+.04),.04,needle({t:1,tone:0},.7,.5),.86,leafy,.04,snowFree);
      const twigs=4+Math.floor(rand(0,3));
      for(let k=0;k<twigs;k++){
        const z=z0+rand(.05,.5)*(H-z0),a=phase+k*2.4,len=rand(.16,.34)*(1-.5*(z-z0)/(H-z0)),p=centre(z),q=polar(p,a,len*.75,len*.6);
        stroke(mid,p,q,.045,needle({t:1,tone:0},.8,.6),.88,leafy,.036,k%2?snowHolds:snowFree);
        for(let n=0;n<3;n++){
          const o=lerp(p,q,rand(.2,1)),e=polar(o,a+rand(-1,1),s.shoot*g*.7,s.shoot*g*rand(.2,.7));
          stroke(near,o,e,s.needle*g*.7,shade(P.tip,rand(.85,1.1)),.94,fine,s.needle*g*.4,snowHolds);
        }
      }
      for(let z=z0+.1;z<H;z+=.075*g){
        const p=centre(z),a=rand(0,TAU);
        stroke(near,p,polar(p,a,s.shoot*g*.45,s.shoot*g*.6),s.needle*g*.6,shade(P.tip,rand(.8,1.05)),.94,fine,s.needle*g*.4,snowFree);
      }
    }
  }

  // ---- Bark close up: ridges and furrows, scales, and snow in the forks on the weather side.
  const barkTop=Math.min(trunkTop*.9,s.base+2.6),tmp=new Cloud(256);
  barkGrain(tmp,centre(0),centre(barkTop*.5),radius(barkTop*.25)*.8,rand,shade(P.ridge,1.05),P.furrow,s.girth>.15?8:5);
  barkGrain(tmp,centre(barkTop*.5),centre(barkTop),radius(barkTop*.75)*.8,rand,shade(P.ridge,1.05),P.furrow,s.girth>.15?6:4);
  for(let k=0;k<tmp.count;k++){const r=tmp.data.subarray(15*k,15*k+15);r[14]=grain;near.add(r[0],r[1],r[2],r[3],r[4],r[5],[r[6],r[7],r[8]],r[9],r[10],r[11],r[12],r[13],grain)}
  const scales=Math.round(46*(s.girth/.19)/g);
  for(let i=0;i<scales;i++){
    const z=rand(.15,Math.min(trunkTop*.95,s.base+4.5)),a=rand(0,TAU),r=radius(z)*.86;
    near.add(...polar(centre(z),a,r),r*.1,r*rand(.16,.34),rand(.03,.09)*g,shade(i%4?P.ridge:P.furrow,rand(.75,1.2)),a,.96,8,0,0,grain);
  }
  // The lowest boughs come to rest on the ground instead of sinking into it.
  for(const c of [far,mid,near])for(let i=0;i<c.count;i++)if(c.data[15*i+2]<-.2)c.data[15*i+2]=-.2+.1*rand(0,1);
  return assemble(far,mid,near);
}

// One template from its three levels: far first, then the middle, then the near detail,
// which the renderer only draws within 42 m (bark and near-foliage materials).
function assemble(far,mid,near){
  const count=far.count+mid.count+near.count,data=new Float32Array(count*15);
  data.set(far.data.subarray(0,far.count*15));
  data.set(mid.data.subarray(0,mid.count*15),far.count*15);
  data.set(near.data.subarray(0,near.count*15),(far.count+mid.count)*15);
  for(let i=far.count+mid.count;i<count;i++)if(data[15*i+14]!==grain)data[15*i+14]=fine;
  // refined: the crown keeps its own shading (foliage.js leaves it as it is).
  return {cloud:{data,count,refined:true},coarse:far.count,medium:far.count+mid.count,snowMarks:true};
}

// A trunk on the ground, 10 m long as modelled, lying along +x from its root plate at
// the origin: bark in shreds, the stubs of its branches, moss, and snow along its top.
export function fallenConifer(seed,{palette=coniferPalettes.dead,snow=0,needles=false}={}){
  const rand=random(seed),P=palette,far=new Cloud(32),mid=new Cloud(256),near=new Cloud(1024);
  const length=rand(7.6,9.4),r0=rand(.2,.27),wob=rand(0,TAU);
  const radius=x=>r0*Math.max(.3,1-.72*x/length);
  const axis=x=>[x,.18*Math.sin(x*.35+wob),radius(x)*.92+.04*Math.sin(x*.9+wob)+.012*x];
  for(let i=0;i<4;i++){
    const x=(i+.5)*length/4;
    stroke(far,axis(Math.max(.2,x-.62*length/4)),axis(Math.min(length,x+.62*length/4)),radius(x)*.9,shade(P.bark,rand(.9,1.06)),.99);
  }
  // The root plate: roots torn out of the ground stand upright, with soil between them.
  const soil=rgb('4b3d31');
  far.add(.1,0,.55,.16,.6,.55,shade(soil,1),0,.93);
  for(let i=0;i<11;i++){
    const a=i*TAU/11+rand(-.2,.2),len=rand(.5,1.1),end=[rand(-.25,.1),Math.cos(a)*len,.5+Math.sin(a)*len];
    if(end[2]<-.05)end[2]=-.05;
    stroke(mid,[.25,0,.4],end,.05*rand(.6,1.2),shade(P.twig,rand(.7,1)),.98,0,.04);
    for(let k=0;k<3;k++){
      const p=lerp([.25,0,.4],end,rand(.5,1));
      stroke(near,p,[p[0]+rand(-.2,.1),p[1]+rand(-.25,.25),p[2]+rand(-.25,.25)],.012,shade(P.twig,rand(.7,1.1)),.95,fine,undefined,snowFree);
    }
    if(i%2)mid.add(rand(-.05,.2),Math.cos(a)*len*.55,Math.max(.1,.5+Math.sin(a)*len*.55),.12,.2,.18,shade(soil,rand(.8,1.15)),0,.92);
  }
  // Branch stubs: those underneath broke in the fall, the others stand up or out.
  for(let i=0;i<13;i++){
    const x=rand(1.6,length-.3),a=rand(-.2,1.2)*(i%2?1:-1)+Math.PI/2,len=rand(.2,1.1)*(1-.5*x/length),p=axis(x);
    const end=[p[0]+rand(-.3,.5)*len,p[1]+Math.cos(a)*len,p[2]+Math.abs(Math.sin(a))*len*.9],c=shade(P.twig,rand(.8,1.15));
    stroke(i%3?mid:near,p,end,.016+.014*len,c,.98,i%3?0:fine,undefined,snowFree);
    for(let k=0;k<2;k++){
      const o=lerp(p,end,rand(.4,1)),e=[o[0]+rand(-.2,.25),o[1]+rand(-.2,.2),o[2]+rand(-.05,.2)];
      stroke(near,o,e,.006,shade(c,rand(.9,1.2)),.93,fine,undefined,snowFree);
      // A tree that fell not long ago still carries rust-brown needles.
      if(needles)for(let n=0;n<4;n++){
        const q=lerp(o,e,rand(.2,1));
        stroke(near,q,[q[0]+rand(-.1,.1),q[1]+rand(-.1,.1),q[2]+rand(-.08,.04)],.016,shade(coniferPalettes.spruce.dead,rand(.8,1.3)),.93,fine,undefined,snowFree);
      }
    }
    if(needles&&i%3)stroke(mid,lerp(p,end,.5),[end[0]+rand(-.2,.2),end[1]+rand(-.2,.2),end[2]-rand(0,.15)],.07,shade(coniferPalettes.spruce.dead,rand(.8,1.1)),.8,leafy,.05,snowFree);
  }
  const tmp=new Cloud(256);
  barkGrain(tmp,axis(.5),axis(length*.5),radius(length*.25)*.8,rand,shade(P.ridge,1.05),P.furrow,8);
  barkGrain(tmp,axis(length*.5),axis(length*.95),radius(length*.75)*.8,rand,shade(P.ridge,1.05),P.furrow,5);
  for(let k=0;k<tmp.count;k++){const r=tmp.data.subarray(15*k,15*k+15);near.add(r[0],r[1],r[2],r[3],r[4],r[5],[r[6],r[7],r[8]],r[9],r[10],r[11],r[12],r[13],grain)}
  // Moss and the last shreds of bark.
  const moss=rgb('55683a');
  for(let i=0;i<26;i++){
    const x=rand(.6,length-.2),p=axis(x),r=radius(x),side=rand(-1,1);
    if(i%2)near.add(p[0],p[1]+side*r*.5,p[2]+r*.75,rand(.06,.16),rand(.03,.07),.02,shade(moss,rand(.8,1.2)),rand(-.3,.3),.92,snowHolds,0,0,fine);
    else near.add(p[0],p[1]+side*r*.9,p[2]+rand(-.4,.5)*r,rand(.08,.2),.02,r*rand(.2,.45),shade(P.furrow,rand(.8,1.3)),0,.96,8,0,0,grain);
  }
  if(snow){
    for(let x=.9;x<length;x+=rand(.5,.9))if(rand(0,1)<snow){
      const p=axis(x),r=radius(x);
      mid.add(p[0],p[1],p[2]+r*.95,rand(.13,.24),r*rand(.5,.8),.04,shade(rand(0,1)<.3?snowShade:snowTop,rand(.95,1.02)),0,.93);
    }
    for(let x=.7;x<length;x+=rand(.2,.4))if(rand(0,1)<snow){
      const p=axis(x),r=radius(x);
      near.add(p[0],p[1]+rand(-.5,.5)*r,p[2]+r,rand(.06,.13),rand(.04,.08),.03,shade(snowTop,rand(.94,1.03)),rand(0,TAU),.95,snowHolds,0,0,fine);
    }
    mid.add(.15,0,1.25,.1,.4,.06,shade(snowTop,1),0,.9);
  }
  return assemble(far,mid,near);
}

// A copy of a template at another size (templates of small plants are kept at natural size).
function scaledTemplate(m,k){
  const data=m.cloud.data.slice(0,m.cloud.count*15);
  for(let i=0;i<m.cloud.count;i++)for(let n=0;n<6;n++)data[15*i+n]*=k;
  return {...m,cloud:{...m.cloud,data}};
}

// ---- The conifers of the snowy highland (Altiplano Nevado). Several species and forms,
// each in several variants, so that no two neighbours in a stand look the same.
export function highlandConifers(){
  const {spruce,norway,blueSpruce,fir,dead}=coniferPalettes,out={};
  // Spruces: slender spires of the tree line and fuller, classic cones.
  out.spruce=[
    conifer(8801,{palette:spruce,radius:2.5,snow:.62,cones:14}),
    conifer(8802,{palette:blueSpruce,radius:2.15,taper:.8,base:.8,gap:[.7,.4],snow:.5,rise:[-.1,.6],droop:[.42,.2],hang:[.55,.15],cones:8}),
    conifer(8803,{palette:norway,radius:1.55,taper:.72,base:.6,gap:[.62,.4],per:[3.6,4.6],droop:[.62,.3],lift:[.3,.06],hang:[.9,.3],snow:.72,miss:.1,stubs:5,girth:.16}),
    conifer(8804,{palette:blueSpruce,radius:1.8,taper:.62,base:.7,gap:[.66,.44],per:[3.6,4.8],droop:[.55,.3],snow:.42,miss:.2,girth:.17,lean:.012}),
    conifer(8805,{palette:norway,radius:2.8,taper:1.05,base:1.5,gap:[.82,.44],snow:.55,miss:.2,snapped:.1,between:.2,stubs:13,cones:18})
  ];
  // Old spruces: broad, with long sweeping lower boughs, gaps and many dead stubs.
  out.spruceOld=[
    conifer(8811,{palette:spruce,radius:3.3,taper:1.0,base:2.1,gap:[.95,.5],per:[3.6,5],rise:[-.28,.5],droop:[.6,.25],lift:[.46,.1],hang:[.95,.25],
      frond:.27,miss:.22,snapped:.12,stubs:18,girth:.24,snow:.66,cones:26,between:.22}),
    conifer(8812,{palette:blueSpruce,radius:3.0,taper:.85,base:2.6,gap:[.9,.5],per:[3.4,4.6],rise:[-.2,.5],droop:[.5,.25],lift:[.4,.1],hang:[.8,.25],
      frond:.28,miss:.28,snapped:.14,stubs:20,girth:.25,snow:.5,cones:16,bow:.3,between:.2}),
    // Its top has died: a grey spike above the green crown.
    conifer(8813,{palette:norway,radius:3.1,taper:.95,base:2.3,gap:[.95,.52],per:[3.6,4.8],rise:[-.25,.4],droop:[.58,.3],lift:[.44,.12],hang:[.9,.3],
      frond:.27,miss:.2,snapped:.12,stubs:16,girth:.23,snow:.6,deadFrom:.88,cones:10})
  ];
  // Firs: boughs in flat plates; narrow spires and one fuller tree with a rounded top.
  const plates={flat:true,rise:[.02,.45],droop:[.16,.1],lift:[.08,.03],hang:[.06,.02],frond:.36,sweep:1.05,per:[4.4,5.6],between:.1,shootGap:.075,upright:true};
  out.fir=[
    conifer(8821,{...plates,palette:fir,radius:1.35,taper:.66,base:.5,gap:[.56,.36],snow:.7,miss:.08,stubs:4,girth:.16,cones:7}),
    conifer(8822,{...plates,palette:fir,radius:1.7,taper:.78,base:.8,gap:[.62,.38],snow:.55,miss:.12,stubs:7,girth:.18,cones:10}),
    conifer(8823,{...plates,palette:fir,radius:2.3,taper:.6,base:1.5,gap:[.74,.42],snow:.62,miss:.16,snapped:.08,stubs:12,girth:.22,cones:12,
      profile:t=>2.3*Math.pow(Math.max(0,1-t),.6)*(1-.22*Math.exp(-t/.07))*(t>.86?.55+.45*(1-t)/.14:1)+.12})
  ];
  // Marked by the weather: wind-flagged, and with the top snapped by a storm.
  out.spruceWorn=[
    conifer(8831,{palette:spruce,radius:2.4,taper:.8,base:.9,snow:.5,flag:{power:.95,from:.22},lean:.022,miss:.16,stubs:10,bow:.5}),
    conifer(8832,{palette:blueSpruce,radius:2.6,base:1.4,snow:.6,broken:.68,miss:.2,snapped:.14,stubs:14,girth:.22,rise:[-.2,.25]}),
    conifer(8833,{...plates,palette:fir,radius:1.7,taper:.7,base:.7,gap:[.6,.4],snow:.5,flag:{power:.8,from:.4},lean:.015,miss:.12,stubs:6,girth:.17})
  ];
  // Young trees, drawn 2 to 5 m tall: fewer whorls and coarser detail.
  const young={grain:2.4,gap:[1.3,.8],base:.4,stubs:0,girth:.11,between:.25,miss:.04,snapped:0,core:.6,twigGap:.17,shootGap:.05,frond:.36,masses:10};
  out.spruceYoung=[
    conifer(8841,{...young,palette:spruce,radius:3.4,taper:.9,snow:.5}),
    conifer(8842,{...young,palette:norway,radius:2.7,taper:.8,snow:.7,rise:[-.05,.7]}),
    conifer(8843,{...young,...plates,palette:fir,radius:2.9,taper:.85,snow:.6,shootGap:.07,between:.1,per:[4,5]})
  ];
  // Standing dead trees.
  const bare={palette:dead,deadFrom:0,stubs:12,core:0,cones:0,snow:.5};
  out.snag=[
    conifer(8851,{...bare,radius:2.2,broken:.72,miss:.45,girth:.21,base:1.8}),
    conifer(8852,{...bare,radius:1.8,miss:.3,girth:.17,base:1.2,lean:.02,gap:[.8,.5]}),
    conifer(8853,{...bare,radius:2.4,broken:.45,miss:.55,girth:.25,base:1.5})
  ];
  out.fallenSpruce=[fallenConifer(8861,{snow:.6}),fallenConifer(8862,{snow:.45,needles:true,palette:{...dead,bark:spruce.bark,ridge:spruce.ridge,furrow:spruce.furrow,twig:spruce.twig}})];
  return out;
}

// ---- The conifers of the other regions, built the same way.
// Norway spruces on the hill of the birch bog (birch-swamp.js).
export function swampSpruce(seed,variant=0){
  const {norway,spruce}=coniferPalettes;
  return variant%2?conifer(seed,{palette:spruce,radius:2.2,taper:.8,base:.9,gap:[.64,.32],droop:[.6,.28],hang:[1.7,.8],miss:.1,stubs:8,cones:12,girth:.17})
    :conifer(seed,{palette:norway,radius:2.6,base:1.3,rise:[-.22,.5],droop:[.56,.24],lift:[.42,.1],hang:[1.6,.7],stubs:12,cones:20});
}
// A young spruce of the undergrowth, at its natural size of 1 to 2.2 m. Its far shape is a
// stand-in that only shows at a distance, as for the other small plants.
export function youngSpruce(seed){
  const rand=random(seed),h=rand(1.1,2.2);
  const made=conifer(seed+7,{palette:coniferPalettes.norway,grain:3.4,gap:[1.9,1.2],base:.5,radius:3.1,taper:.9,stubs:0,girth:.1,between:.2,miss:.04,snapped:0,
    core:.6,twigGap:.2,shootGap:.06,frond:.36,masses:7});
  const small=scaledTemplate(made,h/10),d=small.cloud.data;
  for(let i=0;i<small.coarse;i++)if(d[15*i+14]===mass)d[15*i+14]=9;
  return small;
}
// Eastern hemlocks of the autumn wood (indian-summer.js): flat, feathery sprays on boughs
// that sweep down, a nodding leader, and a skirt that starts above head height.
export function hemlockTree(seed,variant=0){
  return conifer(seed,{palette:coniferPalettes.hemlock,flat:true,radius:variant%2?2.5:2.9,taper:.92,base:1.7,gap:[.6,.3],per:[4.4,6],between:.35,
    rise:[-.08,.4],droop:[.5,.3],lift:[.05,0],hang:[.3,.16],frond:.4,sweep:1.0,shootGap:.06,shoot:.1,needle:.034,miss:.12,stubs:10,girth:.2,nod:.5,bow:.3,cones:0});
}
// Japanese cedars of the shrine (shrine.js), planted 16 to 30 m tall: a straight, fibrous
// red-brown trunk, bare in its lower third, under a narrow cone of drooping, ropy sprays.
export function sugiTree(seed){
  const rand=random(seed+3);
  return conifer(seed,{palette:coniferPalettes.sugi,radius:rand(1.35,1.65),taper:.85,base:rand(2.6,3.6),gap:[.6,.32],per:[4.4,6],between:.3,
    rise:[-.05,.6],droop:[.5,.26],lift:[.3,.08],hang:[1.3,.6],frond:.32,shoot:.15,needle:.036,shootGap:.07,twigGap:.2,miss:.1,snapped:.05,stubs:5,girth:.2,bow:.12,core:.6});
}
// Mediterranean cypresses of the lavender heath: a dark column of boughs that stand up
// against the stem, each a plume of scale-leaved sprays.
export function cypressTree(seed){
  const rand=random(seed+5),wide=rand(1.15,1.45);
  return conifer(seed,{palette:coniferPalettes.cypress,base:.4,gap:[.52,.42],per:[4.4,5.6],between:.5,miss:.02,snapped:0,stubs:0,girth:.16,bow:.06,
    profile:t=>wide*(.95*Math.sin(Math.PI*Math.pow(Math.min(1,t*.97+.02),.62))+.08),
    rise:[2.0,2.6],droop:[.5,.3],lift:[0,0],hang:[-1.1,-1.4],frond:.42,sweep:.75,twigGap:.31,shootGap:.115,shoot:.16,needle:.04,core:.92,masses:26});
}
// The conifers of the Yosemite valley (yosemite-forest.js): white fir with plates down to
// the ground, ponderosa pine with a high open crown of long needles on orange, plated bark,
// and incense cedar with cinnamon bark and flat fans. frost: a dusting of snow at altitude.
export function valleyConifer(seed,kind,frost){
  const rand=random(seed+11),snow=frost?.34:0;
  if(kind==='pine')return conifer(seed,{palette:coniferPalettes.ponderosa,tuft:true,radius:rand(2.6,3.2),taper:.55,skirt:.3,base:rand(2.6,3.6),gap:[.74,.46],per:[4.2,5.6],between:.4,
    rise:[-.05,.75],droop:[.34,.12],lift:[.42,.2],hang:[.5,.2],frond:.52,sweep:.85,twigGap:.22,shootGap:.06,shoot:.26,needle:.046,miss:.1,snapped:.08,stubs:14,
    girth:.24,bow:.3,core:.55,cones:14,snow});
  if(kind==='cedar')return conifer(seed,{palette:coniferPalettes.incenseCedar,flat:true,radius:rand(1.85,2.25),taper:.95,base:rand(1.1,2.2),gap:[.5,.27],per:[5,6.4],between:.45,
    rise:[.12,.7],droop:[.3,.14],lift:[.2,.06],hang:[.5,.2],frond:.48,sweep:.9,twigGap:.2,shootGap:.07,shoot:.13,needle:.04,miss:.06,stubs:8,girth:.25,core:.75,snow});
  return conifer(seed,{palette:coniferPalettes.whiteFir,flat:true,radius:rand(2.2,2.6),taper:.8,base:rand(.75,1.26),gap:[.5,.29],per:[5,6.6],between:.3,
    rise:[-.06,.45],droop:[.24,.1],lift:[.12,.03],hang:[.3,.1],frond:.42,core:.65,sweep:1.05,shootGap:.07,miss:.1,stubs:9,girth:.19,upright:true,cones:8,snow});
}
