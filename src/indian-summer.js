// Bosque de Arces Rojos: an authored New England forest in full autumn colour
// ("Indian Summer") between the north edge of Puerto Sol, the sunflower field
// and the coast road. Sugar and red maples, red oaks, yellow birches and
// aspens, with a few dark hemlocks; trees from saplings to 25 m, an understory
// of blueberry, sumac, young maples and bronze ferns, fallen leaves, logs and
// mossy stones, and forest tracks from the coast road and the town street.
import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';
import {smooth,coastRoad} from './regions.js';
import {barkGrain,treeLods} from './foliage.js';
import {facetRock,rockBody,rockCore} from './rock-facets.js';

export const autumnWood={name:'Bosque de Arces Rojos',type:'Indian Summer'};
// Where a visitor stands in the wood; the photo position of the bench.
export const autumnView={x:535.8,y:179.8,angle:310.9*Math.PI/180};

// Two tracks: a loop that leaves the coast road, runs north-west through the
// heart of the wood (past the photo position, along its view) and returns to
// the coast road further north; and a branch from the town street x = 512.
export const trackPoints=[[coastRoad(158)-4,158],[650,159],[624,157],[598,156],[574,160],[553,168],[535.8,179.8],
  [521,192],[510,207],[506,226],[511,246],[525,262],[548,273],[576,277],[604,273],[632,267],[coastRoad(266)-4,266]];
export const branchPoints=[[512,99],[513,121],[519,140],[533,155],[553,168]];
const segments=[trackPoints,branchPoints].flatMap(line=>line.slice(1).map((b,i)=>{
  const a=line[i],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
  return {x:a[0],y:a[1],dx,dy,len};
}));
export function trackDistance(x,y){
  let best=Infinity;
  for(const s of segments){
    const t=clamp(((x-s.x)*s.dx+(y-s.y)*s.dy)/(s.len*s.len),0,1);
    best=Math.min(best,Math.hypot(x-s.x-t*s.dx,y-s.y-t*s.dy));
  }
  return best;
}

// 0 outside the wood, 1 deep inside. Ragged lobes; it keeps clear of the town,
// the sunflower field (with its 22 m margin) and the coast road.
export function autumnCover(x,y){
  if(x<450||x>690||y<120||y>325)return 0;
  const lobe=(cx,cy,rx,ry)=>1-((x-cx)/rx)**2-((y-cy)/ry)**2;
  const outline=Math.max(lobe(574,203,86,78),lobe(527,180,52,54),lobe(508,254,48,36),lobe(624,262,50,44));
  const ragged=.10*Math.sin(x*.071+y*.043)+.07*Math.sin(x*.031-y*.083)+.05*Math.cos(x*.13+y*.11);
  let c=smooth((outline+ragged)*3.2);
  if(!c)return 0;
  c*=smooth((y-125)/9);
  if(y<224)c*=smooth((x-493)/8);
  return c*smooth((coastRoad(y)-13-x)/12);
}

const leafy=15,mass=100;
// Far shapes of the small plants: shown only at a distance (M_farStandIn), so that near the
// eye a bush is its twigs and leaves and not the round mass that stands for them from afar.
const standIn=9;
const colours=list=>list.map(rgb);
const polar=(p,a,r,h=0)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+h];
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const along=(p,d,l)=>p.map((v,i)=>v+d[i]*l);
const heading=(a,rise)=>[Math.cos(a)*Math.cos(rise),Math.sin(a)*Math.cos(rise),Math.sin(rise)];
const apart=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
// A colour on a ramp of stops, t from 0 to 1.
const ramp=(stops,t)=>{
  const f=clamp(t,0,.9999)*(stops.length-1),i=Math.floor(f);
  return lerp(stops[i],stops[i+1],f-i);
};

// Leaf colours as ramps: from the leaves that have turned least (inside and low in
// the crown, still olive) to those that have turned most (outside and at the top).
// Muted, as leaves are: russet, rust, burnt orange, ochre, gold and wine red. Only
// the two accent ramps (sugarFlame, redScarlet) are strong, and few trees wear them.
const leaves={
  sugarGold:colours(['737636','9c8c3c','bd983c','c4863a','b86d33']),
  sugarAmber:colours(['7f7a3a','ad8a3b','bd7a36','b06330','9c4c2c']),
  sugarTurning:colours(['56622f','6c7435','8a853b','ab9640','bb8d3b']),
  sugarFlame:colours(['b8923a','c98636','c96c2e','b8522b','9e3c29']),
  redRusset:colours(['767038','96683a','9a5130','8b3e2d','78312b']),
  redWine:colours(['7a6539','8f5231','83382d','702c2c','5c2529']),
  redScarlet:colours(['ae7c39','b85f2f','b0432b','9c3229','842a28']),
  oakRusset:colours(['666634','806232','875030','7a4129','673524']),
  oakLeather:colours(['6a6037','7d5d31','774b2a','683e26','573323']),
  oakGreen:colours(['4b582d','5b6631','727036','866a35','87592f']),
  birchGold:colours(['8a9042','ae9f42','c4a53f','c0973a','b28635']),
  birchOchre:colours(['94904a','b29a42','b48a3a','a47a35','8e6730']),
  aspenGold:colours(['9ea149','bdae48','cbb046','c8a540','bd973b']),
  aspenLime:colours(['78873e','94983f','b0a444','c2a943','c4a240']),
  // The red birches of the open country: amber running into rust and copper.
  birchRust:colours(['8f8a40','b08f3c','b8763a','a85c31','90452c']),
  birchCopper:colours(['9a8e42','b9933c','c4823a','b86a33','a3532d'])
};
const dryLeaf=rgb('6b4c30');
const litterColours=colours(['8a4029','a8622f','b4873b','8a5a31','6a3b25','a48d45','6e2e2b','5a4633']);

// A broadleaf modelled 10 m tall. Its crown is built of boughs: loose, flattened
// clumps of leaf sprays at the ends of its branches, with gaps between them where
// the sky and the branches show. From afar one soft mass stands for each bough.
// spec: bark, palette (a ramp), crown base (share of the height), crown radius,
// limbs with their rise and curl, trunk girth, whether the trunk runs up through
// the crown (leader) or divides into limbs at `split`, and the boughs: their
// number, size, spacing, flatness and droop, and the sprays and leaves on each.
function broadleaf(seed,s){
  const rand=random(seed),cloud=new Cloud(2600),H=10;
  const lean=rand(0,TAU),bow=rand(.1,.4),phase=[rand(0,TAU),rand(0,TAU),rand(0,TAU)];
  const centre=z=>{
    const sway=.06*Math.min(1,Math.max(0,z)/3);
    return [Math.cos(lean)*bow*(z/H)**2+sway*Math.sin(z*.9+phase[2]),Math.sin(lean)*bow*(z/H)**2+sway*Math.cos(z*.75+phase[2]),z];
  };
  const base=s.base*H,top=H*rand(.95,1),zc=(base+top)/2,rz=(top-base)/2,R=s.radius*rand(.9,1.1),axis=centre(zc);
  // Crown radius in a direction and at a height (t from -1 at the base to 1 at the top).
  const girthAt=(a,t)=>R*(1+.13*Math.sin(3*a+phase[0]+t)+.08*Math.sin(5*a+phase[1]-2*t))*(1-s.point*Math.max(0,t));
  // 1 on the lobed crown surface, 0 on its axis.
  function metric(p){
    const dx=p[0]-axis[0],dy=p[1]-axis[1],t=(p[2]-zc)/rz;
    return Math.hypot(Math.hypot(dx,dy)/girthAt(Math.atan2(dy,dx),t),t);
  }
  // How far the leaves at a place have turned: most on the outside and at the top.
  const turned=(p,offset)=>.14+.46*Math.min(1,metric(p))+.11*(clamp((p[2]-zc)/rz,-1,1)+1)+offset;
  const leafColour=(p,offset)=>{
    let c=ramp(s.palette,turned(p,offset+rand(-.07,.07)));
    if(rand(0,1)<.05)c=lerp(c,dryLeaf,.6);
    return shade(c,rand(.86,1.13));
  };
  const split=s.split*H,r0=s.girth,leader=!!s.leader,trunkTop=leader?top*.95:split;
  const radius=z=>(leader?r0*Math.max(.14,1-.84*z/top):r0*(1-.26*Math.min(1,z/split)))+r0*.55*Math.exp(-z*z/.3);
  const barkAt=z=>shade(s.barkAt?s.barkAt(z):s.bark,rand(.9,1.06));
  // Wood by detail level: [from, to, width, colour].
  const far=[],mid=[],fine=[],grain=[];
  // The trunk: long strokes that overlap, so that it stands as one tapering column
  // (and is lit as a wall, not as a row of round stones).
  const pieces=leader?6:3;
  for(let i=0;i<pieces;i++){
    const zm=(i+.5)*trunkTop/pieces,w=radius(zm)*.8,half=Math.max(.85*trunkTop/pieces,5.8*w);
    far.push([centre(Math.max(-.3,zm-half)),centre(Math.min(trunkTop+.25,zm+half)),w,barkAt(zm)]);
  }
  grain.push([centre(0),centre(trunkTop*.45),radius(trunkTop*.2)*.8],[centre(trunkTop*.45),centre(trunkTop*.9),radius(trunkTop*.65)*.8]);
  for(let i=0;i<5;i++){
    const a=lean+i*TAU/5+rand(-.3,.3);
    mid.push([polar([0,0,-.06],a,r0*rand(1.3,1.8)),polar(centre(.5),a,r0*.35),r0*.28,shade(s.barkAt?s.barkAt(0):s.bark,rand(.82,.95)),r0*.22]);
  }
  // Limbs rise from the trunk and bend on their way to the crown surface; side
  // branches leave them alternately. Their ends and elbows carry the boughs.
  const nodes=[],anchors=[],limbBark=s.limbBark??s.bark;
  for(let i=0;i<s.limbs;i++){
    const f=(i+rand(.2,.8))/s.limbs,z=leader?base*.9+(top*.86-base*.9)*f:split*(.84+.2*f);
    let a=lean+(leader?i*2.39996:i*TAU/s.limbs)+rand(-.3,.3),rise=s.rise+rand(-.14,.14)+(leader?.5*(f-.5):0);
    const w=radius(z)*(leader?.34:.56)*(1-.2*f),step=leader?.6:.75,path=[[centre(z),a]];
    let p=centre(z),before=metric(p);
    for(let k=0;k<12;k++){
      p=along(p,heading(a,rise),step);
      path.push([p,a]);
      const m=metric(p);
      if(m>(leader?.86:.78)&&m>before)break;
      before=m;
      rise=clamp(rise+s.curl+rand(-.1,.1),-.4,1.45);a+=rand(-.16,.16);
    }
    const n=path.length-1,width=k=>w*(1-.62*k/n);
    for(let k=0;k<n;k++){
      const piece=[path[k][0],path[k+1][0],width(k+.5),shade(k<2?limbBark:s.twig,rand(.86,1.02))];
      (k||leader&&i%2?mid:far).push(piece);
      if(!k&&!leader)grain.push([piece[0],piece[1],piece[2]]);
      if(k)nodes.push([path[k][0],width(k)]);
    }
    // The limb's end runs on as a shoot to the crown surface.
    const end=path[n][0],shoot=along(end,heading(a,rise),.6);
    mid.push([end,shoot,width(n)*.8,shade(s.twig,rand(.86,1.02))]);
    nodes.push([end,width(n)]);
    anchors.push({p:shoot,from:end});
    for(let k=1;k<n;k++){
      const side=(k+i)%2?1:-1,b=path[k][1]+side*rand(.6,1.2),e=s.sideRise+rand(-.25,.25),d=heading(b,e),from=path[k][0];
      let len=0;
      while(len<3.6&&metric(along(from,d,len+.3))<.93)len+=.3;
      if(len<.6)continue;
      const elbow=along(from,d,len*.45),tip=along(from,d,len);
      elbow[2]+=.07*len;tip[2]-=s.droop*len*.4;
      const knee=lerp(elbow,tip,.5);knee[2]+=.03*len;
      for(const [a,b,share] of [[from,elbow,.44],[elbow,knee,.3],[knee,tip,.19]])
        mid.push([a,lerp(a,b,1.12),Math.max(.012,width(k)*share),shade(s.twig,rand(.9,1.08))]);
      nodes.push([elbow,width(k)*.4]);
      anchors.push({p:tip,from:elbow});
      if(len>1.5&&rand(0,1)<.7)anchors.push({p:polar(elbow,b-side*rand(.6,1.2),rand(.4,.8),rand(.1,.5)),from:elbow});
    }
  }
  if(leader)anchors.push({p:centre(top*.985),from:centre(top*.9)});
  // Fill what the branches left open: twigs to free places on and inside the crown surface.
  for(let tries=0;tries<260&&anchors.length<s.boughs;tries++){
    const a=rand(0,TAU),t=rand(-.82,.93),m=rand(0,1)<.22?rand(.35,.68):rand(.76,.99),r=girthAt(a,t)*m*Math.sqrt(1-t*t);
    const p=[axis[0]+Math.cos(a)*r,axis[1]+Math.sin(a)*r,zc+t*rz];
    if(anchors.some(o=>apart(o.p,p)<s.spacing))continue;
    let best=null,gap=4.2;
    for(const node of nodes){const d=apart(node[0],p);if(d<gap){gap=d;best=node}}
    if(!best)continue;
    const elbow=lerp(best[0],p,.55);elbow[2]+=.08*gap;
    mid.push([best[0],elbow,Math.min(best[1]*.6,.02+.009*gap),shade(s.twig,rand(.86,1.02))],[elbow,p,.017,shade(s.twig,rand(.86,1.02))]);
    nodes.push([elbow,.02]);
    anchors.push({p,from:elbow});
  }
  const boughs=anchors.map(({p,from})=>({c:p,from,r:s.bough*rand(.75,1.25),offset:rand(-.15,.15)}));
  // Far silhouette: one soft mass per bough and a few darker ones inside, hidden near the eye.
  for(const [a,b,w,c] of far)cloud.stroke(a,b,w,c,.99);
  const most=s.masses??44,every=Math.max(1,boughs.length/most);
  for(let n=0;n<boughs.length&&Math.floor(n/every)<most;n++){
    if(Math.floor(n/every)===Math.floor((n-1)/every)&&n)continue;
    // Lighter towards the top of the crown, darker below, as the sun leaves it.
    const b=boughs[n],p=lerp(axis,b.c,.9),height=clamp((p[2]-zc)/rz,-1,1);
    cloud.add(...p,b.r*1.08,b.r*.96,b.r*.66,shade(ramp(s.palette,turned(p,1.5*b.offset)),.92+.13*height+rand(-.06,.06)),rand(0,TAU),.55,8,0,0,mass);
  }
  // The inside of the crown, in the same tone, closes the gaps between them.
  for(let n=0;n<3;n++){
    const p=centre(zc+rz*(-.4+.38*n));
    cloud.add(...p,R*.42,R*.4,rz*.26,shade(ramp(s.palette,.42+.06*n),.84),rand(0,TAU),.6,8,0,0,mass);
  }
  const coarse=cloud.count;
  for(const [a,b,w,c,thick] of mid)cloud.stroke(a,b,w,c,.98,0,thick??w);
  if(s.marks)for(let i=0;i<12;i++){
    // Dark bands and branch scars that read from afar.
    const z=rand(1.1,trunkTop*.8),a=rand(0,TAU),rr=radius(z)*.8;
    cloud.add(...polar(centre(z),a,rr*.8),rr*rand(.5,.9),.05,rand(.03,.05),shade(s.marks,rand(.8,1.2)),a+Math.PI/2,.93);
  }
  // A place in a bough: denser towards its top, drooping at its outer edge.
  const place=(b,spread)=>{
    const out=Math.atan2(b.c[1]-axis[1],b.c[0]-axis[0]),u=rand(0,TAU),r=Math.pow(rand(0,1),.6)*spread;
    let h=rand(-1,1)*Math.sqrt(Math.max(0,1-.8*r*r));
    if(h<0&&rand(0,1)<.5)h=-h;
    return [b.c[0]+Math.cos(u)*r*b.r,b.c[1]+Math.sin(u)*r*b.r,b.c[2]+(h*s.flat-s.droop*r*Math.max(0,Math.cos(u-out)))*b.r];
  };
  // A bough is a handful of sprigs: thin twigs from its branch to its outside, each
  // with leaves along its outer half. From middle distances a sprig is one or two
  // flat sprays that lie along it; near the eye its twig and single leaves join them.
  const sprigs=[];
  for(const b of boughs)for(let n=0;n<s.sprigs;n++){
    // No sprig leaves the crown: one that would is drawn back towards its bough.
    let tip=place(b,.92);
    for(let k=0;k<4&&metric(tip)>1.02;k++)tip=lerp(tip,b.c,.35);
    const root=lerp(lerp(b.from,b.c,rand(.5,1)),tip,.15);
    const dx=tip[0]-root[0],dy=tip[1]-root[1],span=Math.max(.08,Math.hypot(dx,dy)),slope=clamp((tip[2]-root[2])/span,-1.6,1.6);
    sprigs.push({b,root,tip,yaw:Math.atan2(dy,dx),gx:slope*dx/span,gy:slope*dy/span});
  }
  const tilt=k=>rand(-s.tilt,s.tilt)*k;
  // The sprays are soft: they let the sky through at their edges and merge into leaf masses.
  // Two on most sprigs, one at the tip of every third (the veils below take their place).
  for(const [j,{b,root,tip,yaw,gx,gy}] of sprigs.entries())for(let n=j%3?0:1;n<2;n++){
    const p=n?tip:lerp(root,tip,rand(.45,.7)),size=s.spray*rand(.85,1.12)*(n?.9:1);
    cloud.add(...p,size,size*rand(.5,.68),size*.2,leafColour(p,b.offset),yaw+rand(-.5,.5),.85,8,gx*.7+tilt(.6),gy*.7+tilt(.6),leafy);
  }
  // Behind the leaves of a bough lie the many leaves that are not drawn one by one: soft
  // veils in the bough's tone close the crown, so that the sky shows only between boughs.
  for(const b of boughs)for(let n=0;n<(s.veils??3);n++){
    // They lie inside the leaves, so that the crown's outline is leaves and not haze.
    const p=lerp(place(b,.6),axis,.22+.08*n),size=b.r*rand(.47,.6);
    // Round and thin enough never to show an outline of their own: they only close the view.
    cloud.add(...p,size,size,size,shade(ramp(s.palette,turned(p,b.offset-.04)),rand(.84,.96)),rand(0,TAU),.25,8,0,0,leafy);
  }
  const nearFrom=cloud.count;
  for(const [n,{b,root,tip,yaw,gx,gy}] of sprigs.entries()){
    // Every other sprig shows its twig; the leaves hide the rest.
    const bare=n%2;
    if(!bare)cloud.stroke(root,lerp(root,tip,.75),.009,shade(s.twig,rand(1.05,1.3)),.85);
    for(let k=0;k<s.leaves+bare;k++){
      const side=k%2?1:-1,off=rand(.03,.13),p=lerp(root,tip,rand(.35,1.06)),size=s.leaf*rand(.75,1.3);
      p[0]-=Math.sin(yaw)*side*off;p[1]+=Math.cos(yaw)*side*off;p[2]+=rand(-.06,.05);
      cloud.add(...p,size,size*rand(s.round??.6,.82),size*.22,leafColour(p,b.offset),yaw+side*rand(.4,1.3),.95,8,gx*.6+tilt(1.2),gy*.6+tilt(1.2),leafy);
    }
  }
  for(const [a,b,w] of grain)
    if(!s.marks)barkGrain(cloud,a,b,w*.8,rand,shade(s.bark,1.12),s.furrow,w>.15?9:4);
  if(s.marks){
    // Lenticels in fine dark dashes round the trunk, and the black scars of fallen branches.
    for(let i=0;i<44;i++){
      const z=rand(.5,trunkTop*.9),a=rand(0,TAU),rr=radius(z)*.8;
      cloud.add(...polar(centre(z),a,rr*.9),rr*rand(.18,.5),.016,rand(.008,.018),shade(s.marks,rand(.8,1.3)),a+Math.PI/2,.95,8,0,0,101);
    }
    for(let i=0;i<8;i++){
      const z=rand(1.2,trunkTop*.75),a=rand(0,TAU),rr=radius(z)*.8;
      cloud.add(...polar(centre(z),a,rr*.86),rr*.34,.03,rr*.3,shade(s.marks,rand(.7,1)),a+Math.PI/2,.95,8,0,0,101);
    }
  }
  return treeLods(cloud,coarse,nearFrom);
}

// Eastern hemlock, 10 m: a dark cone of drooping, flat sprays on a leaning leader.
function hemlock(seed){
  const rand=random(seed),cloud=new Cloud(2000),bark=rgb('5e4535'),furrow=rgb('3d2c22');
  const green=colours(['1d3124','27412d','2f4b33','3c5b3e']),tipGreen=rgb('557a4a');
  const lean=rand(0,TAU),nod=rand(.2,.45);
  const centre=z=>[Math.cos(lean)*nod*(z/10)**3,Math.sin(lean)*nod*(z/10)**3,z];
  cloud.stroke([0,0,-.15],centre(5),.2,bark,.99);cloud.stroke(centre(5),centre(9.9),.09,bark,.99);
  const tiers=17,sprays=[];
  for(let k=0;k<tiers;k++){
    // The shaded lowest limbs have dropped off; the skirt starts above head height.
    const z=1.7+k*8.0/tiers,r=2.9*Math.pow(1-(z-1.7)/8.7,.9)+.25,turn=k*.7+rand(0,1);
    cloud.add(...centre(z-.1),r*.78,r*.74,.42,shade(green[k%4],rand(.88,1.05)),turn,.9,8,0,0,mass);
    for(let j=0;j<7;j++){
      const a=turn+j*TAU/7+rand(-.25,.25),reach=r*rand(.8,1.1),root=centre(z);
      sprays.push([root,a,reach,z,k]);
    }
  }
  const coarse=cloud.count;
  for(const [root,a,reach] of sprays){
    const end=polar(root,a,reach,-.28*reach);
    cloud.stroke(root,end,.032,shade(bark,.9),.97);
    // Many small flat sprays rather than a few broad plates.
    for(const t of [.3,.52,.74,.95]){
      const p=lerp(root,end,t);p[2]+=.12*Math.sin(Math.PI*t);
      const w=.12+.17*reach*(1.1-t),c=shade(t>.9?tipGreen:green[Math.floor(rand(0,4))],rand(.85,1.12));
      cloud.add(...p,w,w*.36,.05,c,a,.94,8,-.25*Math.cos(a),-.25*Math.sin(a),leafy);
      for(let n=0;n<3;n++){
        const q=polar(p,a+rand(-1.4,1.4),w*rand(.5,1.2),rand(-.08,.04));
        cloud.add(...q,.13,.035,.02,shade(c,rand(.9,1.25)),a+rand(-.6,.6),.95,8,0,0,leafy);
      }
    }
  }
  barkGrain(cloud,[0,0,0],centre(5),.2,rand,shade(bark,1.16),furrow,8);
  return treeLods(cloud,coarse);
}

// Understory specimens at natural size. They list their far shape first.
function specimen(seed,far,near){
  const cloud=new Cloud(320),rand=random(seed);
  far(cloud,rand);
  const coarse=cloud.count;
  near(cloud,rand);
  return {cloud,coarse};
}
function youngMaple(seed,palette){
  const stemCol=rgb('6b5a4a');
  return specimen(seed,(cloud,rand)=>{
    const h=rand(2.0,2.8),lean=rand(0,TAU);
    cloud.top=[.12*Math.cos(lean),.12*Math.sin(lean),h];
    cloud.stroke([0,0,-.05],cloud.top,.035,stemCol,.98);
    cloud.tips=[];
    for(let i=0;i<6;i++){
      const z=h*(.38+.1*i),a=i*2.4+rand(-.3,.3),from=[.12*Math.cos(lean)*z/h,.12*Math.sin(lean)*z/h,z];
      const tip=polar(from,a,rand(.5,.85)*(1.15-.12*i),rand(.15,.45));
      cloud.stroke(from,tip,.018,stemCol,.97);
      cloud.tips.push(tip);
      cloud.add(...tip,.36,.30,.22,shade(palette[(i+2)%palette.length],rand(.85,1.05)),a,.85,8,0,0,standIn);
    }
  },(cloud,rand)=>{
    for(const tip of [...cloud.tips,cloud.top])for(let k=0;k<6;k++){
      const p=polar(tip,rand(0,TAU),rand(.08,.42),rand(-.2,.25)),c=shade(palette[Math.floor(rand(0,palette.length))],rand(.85,1.15));
      cloud.add(...p,.13,.10,.04,c,rand(0,TAU),.93,8,rand(-1,1),rand(-1,1),leafy);
      for(let n=0;n<3;n++)cloud.add(...polar(p,rand(0,TAU),rand(.06,.18),rand(-.08,.08)),.055,.04,.012,shade(c,rand(.85,1.2)),rand(0,TAU),.95,8,rand(-1.2,1.2),rand(-1.2,1.2),leafy);
    }
  });
}
// Highbush blueberry: a low, twiggy dome that turns deep crimson.
function blueberry(seed){
  const crimson=colours(['7a2c2b','8e3a2f','9a4c33','652629','8a6238']),twig=rgb('5a2e26');
  return specimen(seed,(cloud,rand)=>{
    for(let i=0;i<4;i++){
      const a=i*TAU/4+rand(-.4,.4);
      cloud.add(Math.cos(a)*.3,Math.sin(a)*.3,.42+rand(0,.15),.38,.32,.26,shade(crimson[i],rand(.82,.98)),a,.82,8,0,0,standIn);
    }
  },(cloud,rand)=>{
    for(let i=0;i<16;i++){
      const a=rand(0,TAU),tip=[Math.cos(a)*rand(.25,.7),Math.sin(a)*rand(.25,.7),rand(.45,.95)];
      cloud.stroke([Math.cos(a)*.05,Math.sin(a)*.05,0],tip,.014,twig,.95);
      for(let k=0;k<5;k++){
        const p=polar(tip,rand(0,TAU),rand(.03,.2),rand(-.25,.05));
        cloud.add(...p,.075,.05,.018,shade(crimson[Math.floor(rand(0,5))],rand(.82,1.2)),rand(0,TAU),.94,8,rand(-1,1),rand(-1,1));
      }
    }
  });
}
// Staghorn sumac: leaning stems under fans of long scarlet compound leaves
// and velvety dark red fruit cones.
function sumac(seed){
  const fire=colours(['a2422b','b25c2e','93362a','b27633','84302a']),stemCol=rgb('7a6450'),cone=rgb('5e2222');
  return specimen(seed,(cloud,rand)=>{
    cloud.crowns=[];
    for(let i=0;i<4;i++){
      const a=i*TAU/4+rand(-.5,.5),top=[Math.cos(a)*rand(.2,.55),Math.sin(a)*rand(.2,.55),rand(1.3,2.1)];
      cloud.stroke([Math.cos(a)*.08,Math.sin(a)*.08,-.05],top,.03,stemCol,.98);
      cloud.crowns.push([top,a]);
      cloud.add(top[0],top[1],top[2]-.1,.62,.55,.2,shade(fire[i%5],rand(.85,1)),a,.82,8,0,0,standIn);
    }
  },(cloud,rand)=>{
    for(const [top,a] of cloud.crowns){
      cloud.stroke(top,[top[0],top[1],top[2]+.22],.055,cone,.95,0,.05);
      for(let j=0;j<5;j++){
        const b=a+j*TAU/5+rand(-.3,.3),end=polar(top,b,rand(.55,.8),-rand(.15,.35));
        cloud.stroke(top,end,.011,stemCol,.95);
        for(let k=1;k<=5;k++){
          const p=lerp(top,end,k/5.5),c=shade(fire[(j+k)%5],rand(.85,1.15));
          for(const side of [-1,1])cloud.add(...polar(p,b+side*1.3,.08),.085,.024,.012,c,b+side*1.1,.95,8,0,0,leafy);
        }
      }
    }
  });
}
// Bracken and cinnamon ferns, gone bronze and gold.
function bronzeFern(seed){
  const bronze=colours(['8f6532','a8843f','7a522b','b8974c','6a5a32']);
  return specimen(seed,(cloud,rand)=>{
    for(let i=0;i<4;i++){
      const a=i*TAU/4+rand(-.4,.4);
      cloud.add(Math.cos(a)*.32,Math.sin(a)*.32,.32,.34,.15,.08,shade(bronze[i],rand(.85,1)),a,.84,8,-.5*Math.cos(a),-.5*Math.sin(a),standIn);
    }
  },(cloud,rand)=>{
    for(let i=0;i<11;i++){
      const a=i*TAU/11+rand(-.2,.2),len=rand(.6,1.0),h=rand(.45,.75),c=bronze[i%5];
      let p=[0,0,.03];
      for(let k=1;k<=5;k++){
        const t=k/5,next=[Math.cos(a)*len*t,Math.sin(a)*len*t,.03+h*(1.5*t-.9*t*t)];
        cloud.stroke(p,next,.012,shade(c,.8),.94);
        const width=.05+.1*Math.sin(Math.PI*t);
        for(const side of [-1,1])cloud.add(...polar(lerp(p,next,.5),a+side*1.4,width*.6),width*.62,.025,.01,shade(c,rand(.85,1.2)),a+side*1.2,.94,8,0,0);
        p=next;
      }
    }
  });
}
// A drift of fallen leaves in the colours of the wood. `long` stretches it into a
// strip, as the wind lays leaves along the edge of a road.
function leafDrift(seed,long=1){
  return specimen(seed,(cloud,rand)=>{
    for(let i=0;i<5;i++){
      const a=rand(0,TAU),r=rand(0,1.2);
      cloud.add(Math.cos(a)*r*long,Math.sin(a)*r/long,.03,rand(.6,.95)*long,rand(.4,.65)/long,.035,shade(litterColours[i],rand(.7,.85)),0,.8,8,0,0,standIn);
    }
  },(cloud,rand)=>{
    for(let i=0;i<58;i++){
      const a=rand(0,TAU),r=1.9*Math.sqrt(rand(0,1));
      cloud.add(Math.cos(a)*r*long,Math.sin(a)*r/long,rand(.03,.09),rand(.055,.09),rand(.036,.058),.012,
        shade(litterColours[Math.floor(rand(0,litterColours.length))],rand(.75,1.1)),rand(0,TAU),.95,8,rand(-.5,.5),rand(-.5,.5));
    }
  });
}
// A fallen trunk, grey under moss, with bracket fungi and leaves on it.
function mossyLog(seed){
  const bark=rgb('6a5f52'),moss=colours(['4f6a2e','61793a','3e5528']),fungus=rgb('c9a46a');
  return specimen(seed,(cloud,rand)=>{
    const length=rand(3.2,4.6),r=rand(.17,.24),bend=rand(-.25,.25);
    cloud.path=[];
    for(let i=0;i<=6;i++){
      const t=i/6;cloud.path.push([(t-.5)*length,bend*Math.sin(Math.PI*t),r*.85]);
    }
    for(let i=0;i<6;i++)cloud.stroke(cloud.path[i],cloud.path[i+1],r,shade(bark,rand(.85,1.05)),.99);
    cloud.r=r;
  },(cloud,rand)=>{
    const r=cloud.r;
    for(let i=0;i<22;i++){
      const s=rand(0,6),k=Math.min(5,Math.floor(s)),p=lerp(cloud.path[k],cloud.path[k+1],s-k),a=rand(-1.2,1.2);
      cloud.add(p[0],p[1]+Math.sin(a)*r*.8,p[2]+Math.cos(a)*r*.8,rand(.12,.25),rand(.08,.14),.03,shade(moss[i%3],rand(.85,1.15)),rand(-.4,.4),.93);
    }
    for(let i=0;i<5;i++){
      const s=rand(.5,5.5),k=Math.floor(s),p=lerp(cloud.path[k],cloud.path[k+1],s-k),side=i%2?1:-1;
      cloud.add(p[0],p[1]+side*r*1.05,p[2]+rand(-.05,.08),.09,.07,.02,shade(fungus,rand(.85,1.1)),0,.96);
    }
    for(let i=0;i<20;i++){
      const s=rand(0,6),k=Math.min(5,Math.floor(s)),p=lerp(cloud.path[k],cloud.path[k+1],s-k);
      cloud.add(p[0]+rand(-.1,.1),p[1]+rand(-.15,.15),p[2]+r*.85,.06,.04,.012,shade(litterColours[i%8],rand(.8,1.1)),rand(0,TAU),.95,8,rand(-.6,.6),rand(-.6,.6));
    }
    const p=cloud.path[0];
    cloud.add(p[0]-.02,p[1],p[2],.03,r*.75,r*.75,rgb('a08460'),0,.97);
  });
}
// A granite boulder with a cap of moss and leaves caught on it.
function mossyStone(seed){
  const grey=colours(['8a877e','9d998d','77746b','aaa597']),moss=colours(['4f6a2e','61793a','6f8240']);
  return specimen(seed,(cloud,rand)=>{
    const w=rand(.7,1.15),h=rand(.42,.65),a=rand(0,TAU);
    cloud.body=rockBody(rand,{rx:w,ry:w*.72,rz:h*1.2,z:-.1,base:.08,cuts:9,turn:a});
    rockCore(cloud,rand,cloud.body,grey[0]);
  },(cloud,rand)=>{
    // Sharp facets (rock-facets.js) under a cap of moss, with fallen leaves caught on it.
    const body=cloud.body;
    facetRock(cloud,rand,body,{grain:.2,palette:grey,lichen:moss,cracks:1});
    for(let i=0;i<10;i++){
      const t=rand(0,TAU),r=rand(.1,.5)*body.rx;
      cloud.add(body.c[0]+Math.cos(t)*r,body.c[1]+Math.sin(t)*r*.7,body.c[2]+body.rz*.46,.06,.04,.012,shade(litterColours[i%8],rand(.8,1.1)),rand(0,TAU),.95,8,rand(-.5,.5),rand(-.5,.5));
    }
    delete cloud.body;
  });
}
// Goldenrod and purple New England asters along the sunny edges and the track.
function asters(seed){
  const gold=colours(['c9aa38','d6ba48','b8942c']),aster=colours(['7462a4','8878b4','655490']),stalk=rgb('5e6e36');
  return specimen(seed,(cloud,rand)=>{
    cloud.add(-.2,0,.45,.25,.2,.25,gold[0],0,.82,8,0,0,standIn);
    cloud.add(.25,.1,.32,.24,.2,.16,aster[0],0,.82,8,0,0,standIn);
  },(cloud,rand)=>{
    for(let i=0;i<7;i++){
      const a=rand(0,TAU),foot=[-.2+Math.cos(a)*rand(0,.25),Math.sin(a)*rand(0,.25),0],tip=polar(foot,a,rand(.05,.15),rand(.6,.95));
      cloud.stroke(foot,tip,.012,stalk,.95);
      for(let k=0;k<4;k++)cloud.add(...polar(tip,a+rand(-.5,.5),rand(.02,.09),-.06*k),.035,.03,.08,shade(gold[k%3],rand(.9,1.12)),a,.94);
    }
    for(let i=0;i<14;i++){
      const a=rand(0,TAU),r=rand(.02,.3),h=rand(.25,.5),head=[.25+Math.cos(a)*r,.1+Math.sin(a)*r,h];
      cloud.stroke([.25+Math.cos(a)*r*.4,.1+Math.sin(a)*r*.4,0],head,.008,stalk,.92);
      cloud.add(...head,.032,.032,.012,shade(aster[i%3],rand(.9,1.12)),0,.95);
      cloud.add(head[0],head[1],head[2]+.008,.01,.01,.008,gold[1],0,.95);
    }
  });
}

// Tree species and their templates: [share among the trees of its species, spec].
const maple={twig:rgb('5e5044'),point:.12,split:.40,limbs:4,rise:1.0,curl:.06,sideRise:.45,droop:.12,
  boughs:46,bough:.95,spacing:1.5,flat:.55,sprigs:9,leaves:4,spray:.17,leaf:.062,tilt:.6};
const sugarMaple={...maple,bark:rgb('5f5347'),furrow:rgb('4a4038'),base:.30,radius:3.2,girth:.26};
const redMaple={...maple,bark:rgb('70675d'),furrow:rgb('584f47'),twig:rgb('64483e'),base:.34,radius:2.6,point:.28,split:.46,girth:.21,
  rise:1.1,curl:.05,sideRise:.55,boughs:44,bough:.85,spacing:1.25,sprigs:9,leaves:4,spray:.152,leaf:.056};
const redOak={bark:rgb('4f4439'),furrow:rgb('3d342c'),twig:rgb('574a3e'),base:.28,radius:3.9,point:0,split:.34,girth:.33,
  limbs:5,rise:.62,curl:-.03,sideRise:.25,droop:.08,boughs:46,bough:1.05,spacing:1.7,flat:.5,sprigs:9,leaves:4,spray:.185,leaf:.072,tilt:.6};
// Paper birch: chalk white above a dark, fissured foot, with black bands and scars.
const whiteBark=rgb('e6e1d4'),darkFoot=rgb('3a342e');
const paperBirch={bark:whiteBark,barkAt:z=>lerp(darkFoot,whiteBark,smooth((z-.25)/1.1)),limbBark:rgb('8a7d70'),twig:rgb('5a463a'),marks:rgb('2c2825'),
  leader:true,base:.40,radius:2.2,point:.25,split:.55,girth:.16,limbs:13,rise:.75,curl:-.06,sideRise:.2,droop:.5,
  boughs:46,bough:.62,spacing:1.05,flat:.9,sprigs:8,leaves:4,spray:.128,leaf:.048,tilt:1.3};
// Quaking aspen: a slender greenish-cream stem with black knots under a small round-leaved crown.
const aspenBark=rgb('cfcfb6');
const aspen={bark:aspenBark,barkAt:z=>lerp(rgb('6a6456'),aspenBark,smooth((z+.2)/.9)),limbBark:rgb('9a9682'),twig:rgb('5a5244'),marks:rgb('2e2c28'),
  leader:true,base:.48,radius:1.8,point:.25,split:.6,girth:.14,limbs:13,rise:.9,curl:0,sideRise:.4,droop:.15,
  boughs:44,bough:.55,spacing:.95,flat:.7,sprigs:8,leaves:4,spray:.118,leaf:.045,round:.8,tilt:.9};
// The golden and red birches of the open country (wild-flora.js) are this wood's paper
// birch with fewer boughs and larger leaves, since they stand there by the thousand.
const wildBirch={...paperBirch,base:.44,radius:1.85,limbs:10,boughs:32,bough:.68,spacing:1.15,sprigs:8,leaves:4,spray:.19,leaf:.062,masses:20,veils:1};
export const autumnBirch=(seed,tone)=>broadleaf(seed,{...wildBirch,palette:leaves[tone]});
const species={
  sugar:{seed:7101,variants:[[.42,{...sugarMaple,palette:leaves.sugarGold}],[.34,{...sugarMaple,palette:leaves.sugarAmber}],
    [.17,{...sugarMaple,palette:leaves.sugarTurning}],[.07,{...sugarMaple,palette:leaves.sugarFlame}]]},
  red:{seed:7201,variants:[[.48,{...redMaple,palette:leaves.redRusset}],[.42,{...redMaple,palette:leaves.redWine}],[.10,{...redMaple,palette:leaves.redScarlet}]]},
  oak:{seed:7301,variants:[[.42,{...redOak,palette:leaves.oakRusset}],[.33,{...redOak,palette:leaves.oakLeather}],[.25,{...redOak,palette:leaves.oakGreen}]]},
  birch:{seed:7401,variants:[[.30,{...paperBirch,palette:leaves.birchGold}],[.25,{...paperBirch,palette:leaves.birchOchre}],
    [.25,{...aspen,palette:leaves.aspenGold}],[.20,{...aspen,palette:leaves.aspenLime}]]},
  hemlock:{seed:7501,variants:[[.5,null],[.5,null]]}
};
for(const [name,sp] of Object.entries(species)){
  sp.n=sp.variants.length;
  sp.make=i=>name==='hemlock'?hemlock(sp.seed+i*13):broadleaf(sp.seed+i*13,sp.variants[i][1]);
  // The variant for a draw v in 0..1, by the shares.
  sp.pick=v=>{let i=0;while(i<sp.n-1&&(v-=sp.variants[i][0])>=0)i++;return i};
}
const plants={
  youngScarlet:{yielding:true,make:()=>youngMaple(7601,leaves.sugarAmber)},
  youngFlame:{yielding:true,make:()=>youngMaple(7602,leaves.sugarGold)},
  youngCrimson:{yielding:true,make:()=>youngMaple(7603,leaves.redRusset)},
  blueberry:{yielding:true,make:()=>blueberry(7611)},
  blueberry2:{yielding:true,make:()=>blueberry(7612)},
  sumac:{yielding:true,make:()=>sumac(7621)},
  fern:{yielding:true,make:()=>bronzeFern(7631)},
  fern2:{yielding:true,make:()=>bronzeFern(7632)},
  drift:{yielding:false,make:()=>leafDrift(7641)},
  drift2:{yielding:false,make:()=>leafDrift(7642)},
  verge:{yielding:false,make:()=>leafDrift(7643,1.7)},
  log:{yielding:false,make:()=>mossyLog(7651)},
  stone:{yielding:false,make:()=>mossyStone(7661)},
  asters:{yielding:true,make:()=>asters(7671)}
};
// Templates by name, for tests and the bench.
export function autumnTemplates(){
  const out={};
  for(const [name,sp] of Object.entries(species))out[name]=Array.from({length:sp.n},(_,i)=>sp.make(i));
  for(const [name,p] of Object.entries(plants))out[name]=[p.make()];
  return out;
}

// Large-scale patches decide which species grows where: hemlocks in cool
// hollows, birch and aspen in clumps, oaks on dry rises, maples everywhere else.
function speciesAt(x,y,pick){
  const n1=Math.sin(x*.052+y*.031)+.6*Math.cos(y*.067-x*.022),n2=Math.sin(x*.083-y*.047+1.3)+.5*Math.cos(x*.029+y*.061);
  const n3=Math.sin(x*.052+y*.031+2.4)+.6*Math.cos(y*.067-x*.022);
  const w={hemlock:.03+.42*smooth((n3-.6)/.6),birch:.06+.5*smooth((n2-.45)/.5),oak:.1+.38*smooth((-n1-.3)/.6),red:.24,sugar:.4};
  let total=0;for(const k in w)total+=w[k];
  let left=pick*total;
  for(const k in w)if((left-=w[k])<0)return k;
  return 'sugar';
}

export function addIndianSummer(land,route,slopes,obstacle){
  const forest=land.forest,rand=random(0x1d1a55),models=forest.models;
  const index={};
  for(const [name,sp] of Object.entries(species))index[name]=Array.from({length:sp.n},(_,i)=>models.push(sp.make(i))-1);
  for(const [name,p] of Object.entries(plants))index[name]=models.push(p.make())-1;
  const surface=(x,y)=>route.surface(x,y);
  const shadow=rgb('3e2c1e');
  // Trees: darts with a spacing that grows with the height of the tree.
  const placed=new Map(),cell=8,trees=[];
  const key=(ix,iy)=>ix+','+iy;
  function crowded(x,y,gap){
    const ix=Math.floor(x/cell),iy=Math.floor(y/cell);
    for(let j=iy-2;j<=iy+2;j++)for(let i=ix-2;i<=ix+2;i++)
      for(const t of placed.get(key(i,j))||[])if(Math.hypot(t.x-x,t.y-y)<Math.max(gap,t.gap)*.5+Math.min(gap,t.gap)*.5)return true;
    return false;
  }
  for(let i=0;i<14000;i++){
    const x=rand(470,690),y=rand(118,330),dice=rand(0,1),age=rand(0,1),pick=rand(0,1),turn=rand(0,TAU),tone=rand(.86,1.1),v=rand(0,1),grow=rand(0,1);
    const cover=autumnCover(x,y);
    if(dice>cover*.95||route.nearest(x,y).d<9)continue;
    let h=age<.1?20+5*grow:age<.55?13+6*grow:age<.85?7+5*grow:4.5+2*grow;
    // Younger growth crowds the sunny edges.
    h=Math.max(4.5,h*(.62+.38*smooth(cover*1.5)));
    // Big trunks stand back from the tracks, clear of the chase camera.
    if(trackDistance(x,y)<3.7+.12*h)continue;
    const gap=1.6+.24*h;
    if(crowded(x,y,gap))continue;
    const kind=speciesAt(x,y,pick),model=index[kind][species[kind].pick(v)];
    const young=h<5.6,t={model,x,y,z:surface(x,y),scale:h/10,c:Math.cos(turn),s:Math.sin(turn),tint:tone*(young?-1:1)};
    forest.trees.push(t);trees.push(t);
    const k=key(Math.floor(x/cell),Math.floor(y/cell));
    if(!placed.has(k))placed.set(k,[]);
    placed.get(k).push({x,y,gap});
    if(!young)obstacle(x,y,(kind==='oak'?.36:kind==='birch'?.2:.3)*t.scale+.05);
    // A soft shadow falls away from the sun.
    if(!young){
      const sx=x+h*.12,sy=y-h*.3,[gx,gy]=slopes(sx,sy);
      land.add(sx,sy,surface(sx,sy)+.026,h*.2,h*.3,.04,shadow,.31,.4,7,gx,gy);
    }
  }
  // Understory.
  const under=forest.understory??(forest.understory=[]);
  // Saplings, sumac, logs and stones keep clear of the tracks and the chase camera.
  const bulky=new Set(['youngScarlet','youngFlame','youngCrimson','sumac','log','stone']);
  function put(name,x,y,scale){
    const near=route.nearest(x,y);
    if(near.d<6.5||bulky.has(name)&&trackDistance(x,y)<4.8)return;
    const a=rand(0,TAU),[gx,gy]=slopes(x,y),tone=rand(.85,1.1);
    under.push({model:index[name],x,y,z:route.surface(x,y,near),scale,c:Math.cos(a),s:Math.sin(a),
      tint:tone*(plants[name].yielding?-1:1),
      grade:Math.round(clamp(gx,-1.27,1.27)*100)+128+256*(Math.round(clamp(gy,-1.27,1.27)*100)+128)});
  }
  const pickOf=(list,r)=>{let left=r;for(const [name,w] of list)if((left-=w)<0)return name;return list[0][0]};
  const deep=[['fern',.14],['fern2',.14],['blueberry',.11],['blueberry2',.09],['drift',.20],['drift2',.18],
    ['youngScarlet',.05],['youngFlame',.04],['youngCrimson',.04],['log',.02],['stone',.02]];
  const edge=[['asters',.24],['sumac',.2],['youngFlame',.1],['youngScarlet',.1],['blueberry',.1],['fern',.1],['drift',.1],['youngCrimson',.06]];
  for(const t of trees){
    const n=Math.floor(rand(0,3.2));
    for(let j=0;j<n;j++){
      const a=rand(0,TAU),r=rand(.9,3.2)*Math.max(.6,t.scale),x=t.x+Math.cos(a)*r,y=t.y+Math.sin(a)*r,choice=rand(0,1),size=rand(.75,1.3);
      if(trackDistance(x,y)<2.6)continue;
      put(pickOf(deep,choice),x,y,size);
    }
  }
  for(let i=0;i<9000;i++){
    const x=rand(470,690),y=rand(118,330),dice=rand(0,1),choice=rand(0,1),size=rand(.7,1.35);
    const cover=autumnCover(x,y),track=trackDistance(x,y);
    if(dice>cover*.8||track<2.4)continue;
    // Sunlit margins: the outer rim of the wood and both sides of the track.
    const sunny=Math.max(1-smooth(cover*1.6),1-smooth((track-2.4)/4));
    put(pickOf(choice<sunny?edge:deep,rand(0,1)),x,y,size);
  }
  // Leaves blown out of the wood lie in strips along the edges of the roads beside it:
  // thickest where the asphalt ends, a few on the carriageway.
  for(let i=0;i<30000;i++){
    const x=rand(480,700),y=rand(96,330),dice=rand(0,1),size=rand(.8,1.3);
    const near=route.nearest(x,y),edge=near.d-(near.half??4.42);
    if(edge<-1.4||edge>2.6||dice>.2+.8*Math.exp(-edge*edge/.5))continue;
    // Within some twenty metres of the wood.
    let wood=0;
    for(let k=0;k<8;k++)wood=Math.max(wood,autumnCover(x+22*Math.cos(k*TAU/8),y+22*Math.sin(k*TAU/8)),autumnCover(x+11*Math.cos(k*TAU/8),y+11*Math.sin(k*TAU/8)));
    if(wood<.08)continue;
    const s=near.segment,a=Math.atan2(s.dy,s.dx),[gx,gy]=slopes(x,y);
    under.push({model:index.verge,x,y,z:route.surface(x,y,near),scale:size,c:Math.cos(a),s:Math.sin(a),tint:rand(.85,1.1),
      grade:Math.round(clamp(gx,-1.27,1.27)*100)+128+256*(Math.round(clamp(gy,-1.27,1.27)*100)+128)});
  }
  // The track: two bare ruts of packed earth, leaves between and beside them.
  const earth=rgb('5a4330');
  for(const s of segments){
    const a=Math.atan2(s.dy,s.dx),nx=-s.dy/s.len,ny=s.dx/s.len;
    for(let d=0;d<s.len;d+=.5){
      const bx=s.x+s.dx*d/s.len,by=s.y+s.dy*d/s.len;
      for(const [off,sx,sy,col,op] of [[-.95,.5,.34,earth,.86],[.95,.5,.34,earth,.86],[0,.45,.4,null,.7],[-1.9,.55,.5,null,.5],[1.9,.55,.5,null,.5]]){
        const x=bx+nx*(off+rand(-.08,.08)),y=by+ny*(off+rand(-.08,.08)),[gx,gy]=slopes(x,y);
        const c=col?shade(col,rand(.85,1.12)):shade(litterColours[Math.floor(rand(0,litterColours.length))],rand(.55,.8));
        land.add(x,y,surface(x,y)-.09,sx,sy,.03,c,a+rand(-.1,.1),op,3,gx,gy);
      }
    }
  }
  return {trees:trees.length,understory:under.length};
}

// Fallen-leaf colour of the forest floor at a place, for the ground tint.
export function litterTint(x,y,colour,light){
  const c=autumnCover(x,y);
  if(!c)return colour;
  const p=.5+.5*Math.sin(x*.093+1.7*Math.sin(y*.061))*Math.cos(y*.078-x*.024);
  const leaf=[.43+.08*p,.30+.05*p,.17+.02*p],track=1-smooth((trackDistance(x,y)-2)/5);
  const target=leaf.map((v,k)=>(v+([.38,.29,.20][k]-v)*track*.6)*light);
  const w=c*.9;
  return colour.map((v,k)=>v+(target[k]-v)*w);
}
