// Splat templates of the birch bog (birch-swamp.js): silver and downy birches
// in autumn leaf, Norway spruce and black alder, dead and fallen birches, and the
// plants of the forest floor and the bog. Trees are modelled 10 m tall and
// scaled per instance; the small plants at their natural size. Every template
// lists its far silhouette first (`coarse` splats), then the detail nearby.
import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';
import {barkGrain,treeLods} from './foliage.js';

const H=10,leafy=15,mass=100,conifer=16;
const colours=list=>list.map(rgb);
const polar=(p,a,r,h=0)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+h];
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const mixColour=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const dir=(a,rise)=>[Math.cos(a)*Math.cos(rise),Math.sin(a)*Math.cos(rise),Math.sin(rise)];
const along=(p,d,l)=>p.map((v,i)=>v+d[i]*l);

// Autumn crowns, from the shaded inside to the sunlit outside.
export const birchLeaves={
  gold:colours(['a88c2a','c8a634','e0bc40','eccd52','f4de70']),
  amber:colours(['9a6a24','c08a2c','dca53a','e8bd4c','f2d46a']),
  turning:colours(['5e7230','86933a','b4aa3e','d8bf46','ecd462']),
  late:colours(['7a5a26','a8782c','cf9a36','e2b444','eccb5c'])
};
const birchBark={white:rgb('ece9e0'),cream:rgb('e2dacb'),grey:rgb('c4c0b6'),dark:rgb('302d2a'),fissure:rgb('4a4540'),
  limb:rgb('6e6158'),twig:rgb('4a3329')};

// A birch (Betula pendula, B. pubescens), 10 m. o: palette, crownBase (share of the
// height), radius of the crown, lean (m at the top), weep (how far the twigs hang),
// girth (trunk radius at the foot), stems (1 to 3 from one root), snag (a dead tree:
// broken off at this share of the height, leafless, with bracket fungi).
export function birch(seed,o){
  const rand=random(seed),cloud=new Cloud(2600);
  const {palette=birchLeaves.gold,crownBase=.46,radius=1.55,lean=.15,weep=1,girth=.14,stems=1,snag=0}=o;
  const trunks=[];
  for(let k=0;k<stems;k++){
    const a=rand(0,TAU),spread=stems>1?.12:0,tilt=lean+(stems>1?rand(.35,.8):rand(0,.1)),ph=rand(0,TAU);
    const foot=[Math.cos(a)*spread,Math.sin(a)*spread,0],height=H*(k?rand(.78,.92):1),g=girth*(k?.8:1);
    trunks.push({a,tilt,ph,foot,height,g,axis:z=>[foot[0]+Math.cos(a)*tilt*(Math.max(0,z)/H)**1.5+.045*Math.sin(z*.8+ph)*z/H,
      foot[1]+Math.sin(a)*tilt*(Math.max(0,z)/H)**1.5+.045*Math.cos(z*.7+ph)*z/H,z]});
  }
  const top=snag?H*snag:H;
  const r=(t,z)=>t.g*(1-.8*z/H)+t.g*.5*Math.exp(-z*z/.22);
  // Bark: black and fissured at the foot, white with dark bands above.
  const barkAt=z=>{
    const t=clamp((z-.7)/1.9,0,1),w=t*t*(3-2*t);
    return mixColour(birchBark.dark,rand(0,1)<.3?birchBark.cream:birchBark.white,w);
  };
  // The crown is a narrow egg that droops at its edge.
  const crownFrom=crownBase*H,crownTo=top*.98;
  const crownR=z=>{
    const t=(z-crownFrom)/(crownTo-crownFrom);
    if(t<-.05||t>1)return 0;
    return radius*Math.pow(Math.sin(Math.PI*(.12+.88*clamp(t,0,1))),.8)*(1.05-.35*t);
  };
  const centre=z=>trunks[0].axis(z);
  const hue=(p,j)=>{
    const c=centre(p[2]),out=Math.hypot(p[0]-c[0],p[1]-c[1])/Math.max(.3,crownR(p[2])||radius*.5);
    const up=clamp((p[2]-crownFrom)/(crownTo-crownFrom),0,1);
    const e=clamp(.45*out+.4*up+j,0,.999);
    return shade(palette[Math.floor(e*palette.length)],.78+.28*e);
  };
  // Trunks (coarse).
  for(const t of trunks){
    const end=Math.min(t.height,top)*(snag?1:.93),pieces=Math.ceil(end/.55);
    for(let i=0;i<pieces;i++){
      const z0=i*end/pieces-(i?0:.15),z1=(i+1)*end/pieces,zm=(z0+z1)/2;
      cloud.stroke(t.axis(z0),t.axis(z1),r(t,zm)*.86,shade(barkAt(zm),rand(.9,1.04)),.99);
    }
  }
  // Far crown: soft masses along the drooping outline (they fade out nearby).
  if(!snag)for(let i=0;i<16;i++){
    const z=crownFrom+(crownTo-crownFrom)*rand(.08,.85),a=rand(0,TAU),c=centre(z),R=crownR(z);
    const p=[c[0]+Math.cos(a)*R*.55,c[1]+Math.sin(a)*R*.55,z];
    cloud.add(...p,R*.5,R*.42,(crownTo-crownFrom)*.13,hue(p,rand(-.15,.05)),a,.85,8,0,0,mass);
  }
  const coarse=cloud.count;
  // Dark bands (lenticels and old branch scars) that read from afar.
  for(const t of trunks)for(let i=0;i<14;i++){
    const z=rand(1.6,Math.min(t.height,top)*.85),a=rand(0,TAU),c=t.axis(z),rr=r(t,z);
    cloud.add(...polar(c,a,rr*.78),rr*rand(.55,.95),.05,rand(.03,.05),shade(birchBark.dark,rand(.8,1.2)),a+Math.PI/2,.93);
  }
  // Limbs: they rise from the trunk and arch outwards and down, the lower ones flatter.
  const strands=[];
  const limbs=snag?6:Math.round(15+radius*2);
  for(const [k,t] of trunks.entries())for(let i=0;i<(k?Math.round(limbs*.6):limbs);i++){
    const f=(i+rand(.2,.8))/limbs,z=crownFrom*.9+(Math.min(t.height,top)*.9-crownFrom*.9)*f;
    const a=t.a*k+i*2.39996+rand(-.35,.35),rise=.5+.55*f+rand(-.12,.12);
    const start=t.axis(z),L=(snag?rand(.4,1.1):(crownR(z)||.5)*rand(.85,1.08)+.15);
    const mid=along(start,dir(a,rise),L*.55),end=along(mid,dir(a,rise-.75*weep),L*.5);
    const w=.045*(1-.55*f)*(t.g/.14);
    cloud.stroke(start,mid,w,shade(mixColour(birchBark.grey,birchBark.limb,f),rand(.85,1.05)),.98);
    cloud.stroke(mid,end,w*.6,shade(birchBark.limb,rand(.8,1)),.97);
    if(snag){
      if(rand(0,1)<.5)cloud.stroke(end,polar(end,a+rand(-.8,.8),rand(.2,.5),rand(-.1,.3)),.012,shade(birchBark.limb,.8),.95);
      continue;
    }
    // Long thin twigs hang in curtains from the outer half of the limb.
    const n=4+Math.round(4*weep*(1-.4*f));
    for(let j=0;j<n;j++){
      const s=.35+.65*(j+rand(0,1))/n,from=s<.5?lerp(start,mid,s*2):lerp(mid,end,s*2-1);
      const out=a+rand(-.9,.9),hang=(rand(.55,1.35)*weep+.25)*(1-.35*f);
      const knee=polar(from,out,rand(.12,.3),-hang*.35),tip=polar(knee,out,rand(.05,.15),-hang*.65);
      strands.push([from,knee,tip]);
    }
  }
  if(snag){
    // A broken top, grey wood showing, and birch polypores on the trunk.
    const t=trunks[0],c=t.axis(top),rr=r(t,top);
    for(let i=0;i<4;i++){
      const a=rand(0,TAU);
      cloud.stroke(polar(c,a,rr*.4,-.1),polar(c,a+rand(-.3,.3),rr*.35,rand(.12,.45)),rr*.45,shade(rgb('8c7e6c'),rand(.8,1.05)),.98);
    }
    for(let i=0;i<5;i++){
      const z=rand(1.2,top*.9),a=rand(0,TAU),p=polar(t.axis(z),a,r(t,z)*1.05);
      cloud.add(...p,.11,.08,.035,shade(rgb('d8cfbd'),rand(.9,1.06)),a+Math.PI/2,.97);
      cloud.add(p[0],p[1],p[2]-.03,.10,.07,.02,shade(rgb('9c8a70'),rand(.9,1.05)),a+Math.PI/2,.96);
    }
    // Peeling bark: pale curls and bare grey patches.
    for(let i=0;i<30;i++){
      const z=rand(.6,top*.95),a=rand(0,TAU),c2=t.axis(z),rr2=r(t,z);
      cloud.add(...polar(c2,a,rr2*.9),rr2*rand(.4,.8),.02,rand(.03,.09),shade(i%3?rgb('8f8578'):birchBark.white,rand(.85,1.1)),a+Math.PI/2,.95);
    }
  }
  // Leaf clusters strung along the twigs; the twigs themselves are hair-thin.
  const clusters=[];
  for(const [from,knee,tip] of strands){
    cloud.stroke(from,knee,.010,shade(birchBark.twig,rand(.85,1.1)),.9);
    cloud.stroke(knee,tip,.007,shade(birchBark.twig,rand(.85,1.1)),.88);
    for(const s of [.2,.4,.6,.8,1]){
      const p=s<.5?lerp(from,knee,s*2):lerp(knee,tip,s*2-1);
      p[0]+=rand(-.06,.06);p[1]+=rand(-.06,.06);
      clusters.push(p);
    }
  }
  // Some clusters sit inside the crown, so it does not look hollow.
  if(!snag)for(let i=0;i<40;i++){
    const z=crownFrom+(crownTo-crownFrom)*rand(.05,.9),a=rand(0,TAU),c=centre(z);
    clusters.push(polar(c,a,(crownR(z)||.4)*rand(.25,.8)));
  }
  for(const p of clusters){
    const size=rand(.065,.11),c=hue(p,rand(-.2,.2));
    cloud.add(...p,size,size*.7,size*.6,c,rand(0,TAU),.92,8,rand(-.3,.3),rand(-.3,.3),leafy);
  }
  // Nearby: single small leaves, the black lenticels and the rough foot.
  for(const p of clusters)for(let n=0;n<2;n++){
    const q=polar(p,rand(0,TAU),rand(.08,.2),rand(-.15,.06)),c=hue(q,rand(-.25,.25));
    cloud.add(...q,.05,.034,.009,shade(c,rand(.85,1.2)),rand(0,TAU),.94,8,rand(-1.2,1.2),rand(-1.2,1.2),leafy);
  }
  for(const t of trunks){
    for(let i=0;i<46;i++){
      const z=rand(1.3,Math.min(t.height,top)*.9),a=rand(0,TAU),c=t.axis(z),rr=r(t,z);
      cloud.add(...polar(c,a,rr*.84),rr*rand(.25,.7),.014,rand(.008,.02),shade(birchBark.dark,rand(.7,1.3)),a+Math.PI/2,.95);
    }
    // Black, deeply fissured bark at the foot, with white plates between the furrows.
    for(let i=0;i<22;i++){
      const a=rand(0,TAU),z0=rand(-.05,.9),z1=z0+rand(.35,1.1),c0=t.axis(z0),c1=t.axis(z1);
      cloud.stroke(polar(c0,a,r(t,z0)*.86),polar(c1,a+rand(-.1,.1),r(t,z1)*.86),r(t,z0)*rand(.18,.3),
        shade(i%4?birchBark.fissure:birchBark.grey,rand(.7,1.1)),.97,101,.03);
    }
    barkGrain(cloud,t.axis(0),t.axis(1.5),r(t,.6)*.82,rand,shade(birchBark.fissure,1.1),birchBark.dark,7);
  }
  return treeLods(cloud,coarse);
}

// Norway spruce, 10 m: a dark spire whose branches sweep down and turn up at the
// tips, with curtains of hanging shoots.
export function spruce(seed){
  const rand=random(seed),cloud=new Cloud(2400),bark=rgb('5c4638'),dark=rgb('3e2f26');
  const green=colours(['16291b','1d3322','243d28','2d4a2f']),tip=rgb('4a6a3c');
  const lean=rand(0,TAU),nod=rand(.05,.2);
  const centre=z=>[Math.cos(lean)*nod*(z/H)**2,Math.sin(lean)*nod*(z/H)**2,z];
  cloud.stroke([0,0,-.15],centre(4),.17,bark,.99);cloud.stroke(centre(4),centre(8),.11,bark,.99);cloud.stroke(centre(8),centre(10),.05,bark,.98);
  const tiers=20,branches=[];
  for(let k=0;k<tiers;k++){
    const z=1.3+k*8.5/tiers,f=(z-1.3)/8.7,r=2.5*Math.pow(1-f,1.05)+.2,turn=k*.9+rand(0,1);
    cloud.add(...centre(z-.15),r*.78,r*.74,.5,shade(green[k%4],rand(.85,1.02)),turn,.9,8,0,0,conifer);
    for(let j=0;j<6;j++)branches.push([centre(z),turn+j*TAU/6+rand(-.25,.25),r*rand(.82,1.08)]);
  }
  cloud.add(...centre(9.8),.25,.25,.5,green[2],0,.92,8,0,0,conifer);
  const coarse=cloud.count;
  for(const [root,a,reach] of branches){
    const mid=polar(root,a,reach*.55,-.32*reach),end=polar(root,a,reach,-.28*reach+.12);
    cloud.stroke(root,mid,.03,shade(bark,.85),.97);cloud.stroke(mid,end,.022,shade(bark,.85),.96);
    for(const t of [.3,.55,.78,.97]){
      const p=t<.55?lerp(root,mid,t/.55):lerp(mid,end,(t-.55)/.45),w=.11+.16*reach*(1.1-t);
      const c=shade(t>.9?tip:green[Math.floor(rand(0,4))],rand(.85,1.12));
      cloud.add(...p,w,w*.4,.06,c,a,.94,8,-.2*Math.cos(a),-.2*Math.sin(a),leafy);
      // Hanging shoots under the branch.
      if(t>.4&&t<.95)for(let n=0;n<2;n++){
        const q=polar(p,a+rand(-1.4,1.4),w*rand(.3,.8),-rand(.1,.3));
        cloud.add(...q,.04,.04,.15,shade(c,rand(.9,1.2)),a,.94,8,0,0,leafy);
      }
    }
  }
  barkGrain(cloud,[0,0,0],centre(3.5),.16,rand,shade(bark,1.15),dark,8);
  return treeLods(cloud,coarse);
}

// Black alder, 10 m: dark fissured stems, often two or three from one root, and a
// rounded crown of dark green leaves that stay late, a few turning yellow.
export function alder(seed,stems=2){
  const rand=random(seed),cloud=new Cloud(2200),bark=rgb('4e4842'),fissure=rgb('2e2a27');
  const palette=colours(['223a20','2e4a28','3c5a30','4e6a36','8a8a3a']);
  const trunks=[];
  for(let k=0;k<stems;k++){
    const a=k*TAU/stems+rand(-.4,.4),tilt=stems>1?rand(.3,.7):rand(0,.2);
    trunks.push(z=>[Math.cos(a)*(.08+tilt*(Math.max(0,z)/H)**1.3),Math.sin(a)*(.08+tilt*(Math.max(0,z)/H)**1.3),z]);
  }
  const crownFrom=3.4,crownTo=9.7,R=2.3;
  const crownR=z=>{const t=clamp((z-crownFrom)/(crownTo-crownFrom),0,1);return R*Math.pow(Math.sin(Math.PI*(.1+.9*t)),.7)};
  for(const axis of trunks)for(let i=0;i<10;i++){
    const z0=i*.9-(i?0:.15),z1=(i+1)*.9;
    cloud.stroke(axis(z0),axis(z1),.15*(1-.07*i)*(stems>1?.8:1),shade(bark,rand(.85,1.05)),.99);
  }
  for(let i=0;i<14;i++){
    const z=crownFrom+(crownTo-crownFrom)*rand(.1,.85),a=rand(0,TAU),r=crownR(z)*.5;
    cloud.add(Math.cos(a)*r,Math.sin(a)*r,z,crownR(z)*.5,crownR(z)*.45,1,shade(palette[1+i%3],rand(.85,1.05)),a,.86,8,0,0,mass);
  }
  const coarse=cloud.count;
  const clusters=[];
  for(const axis of trunks)for(let i=0;i<10;i++){
    const f=(i+rand(.2,.8))/10,z=crownFrom*.9+(crownTo*.88-crownFrom*.9)*f,a=i*2.39996+rand(-.3,.3);
    const start=axis(z),L=crownR(z)*rand(.8,1.05),end=along(start,dir(a,.45+.4*f),L);
    cloud.stroke(start,end,.05*(1-.5*f),shade(bark,rand(.85,1.05)),.97);
    for(let k=0;k<9;k++)clusters.push(polar(lerp(start,end,rand(.35,1)),rand(0,TAU),rand(.1,.55),rand(-.25,.35)));
  }
  for(const p of clusters){
    const out=clamp(Math.hypot(p[0],p[1])/R,0,1),e=clamp(.3+.5*out+rand(-.2,.2),0,.999)*.8+(rand(0,1)<.06?.2:0);
    const c=shade(palette[Math.floor(clamp(e,0,.999)*palette.length)],rand(.85,1.1)),s=rand(.13,.2);
    cloud.add(...p,s,s*.8,s*.6,c,rand(0,TAU),.93,8,rand(-.3,.3),rand(-.3,.3),leafy);
    // Last year's cones and catkins hang dark among the leaves.
    if(rand(0,1)<.12)cloud.add(p[0],p[1],p[2]-.12,.03,.03,.05,rgb('2a1e18'),0,.95);
  }
  for(const p of clusters)for(let n=0;n<2;n++){
    const q=polar(p,rand(0,TAU),rand(.08,.22),rand(-.1,.08));
    cloud.add(...q,.06,.05,.01,shade(palette[1+Math.floor(rand(0,3))],rand(.85,1.2)),rand(0,TAU),.94,8,rand(-1,1),rand(-1,1),leafy);
  }
  for(const axis of trunks)barkGrain(cloud,axis(0),axis(3),.13,rand,shade(bark,1.12),fissure,7);
  return treeLods(cloud,coarse);
}

// ---- Plants and objects at their natural size ----

// The far silhouette stays drawn nearby too (render.js), so unless `solid` its
// broad blobs shrink into a faint core that the detail covers.
function specimen(seed,far,near,solid=false){
  const cloud=new Cloud(400),rand=random(seed);
  far(cloud,rand);
  const coarse=cloud.count;
  if(!solid)for(let i=0;i<coarse;i++){
    const k=i*15,axes=[cloud.data[k+3],cloud.data[k+4],cloud.data[k+5]].sort((a,b)=>b-a);
    if(axes[1]<.1)continue;
    for(const j of [3,4,5])cloud.data[k+j]*=.5;
    cloud.data[k+10]*=.6;
  }
  near(cloud,rand);
  for(const key of Object.keys(cloud))if(key!=='data'&&key!=='count')delete cloud[key];
  return {cloud,coarse};
}
const bracken=colours(['8a5a26','a8702e','c08a3a','d6a446','b8a040','7e6a30']);
// Bracken turning gold and russet: fronds on a stalk, held out flat and drooping at the tip.
export function brackenFern(seed){
  return specimen(seed,(cloud,rand)=>{
    for(let i=0;i<3;i++){
      const a=i*TAU/3+rand(-.4,.4);
      cloud.add(Math.cos(a)*.35,Math.sin(a)*.35,.55,.42,.22,.06,shade(bracken[i+1],rand(.8,.95)),a,.82);
    }
  },(cloud,rand)=>{
    const n=4+Math.floor(rand(0,3));
    for(let i=0;i<n;i++){
      const a=i*TAU/n+rand(-.3,.3),h=rand(.45,.85),c=bracken[Math.floor(rand(0,bracken.length))];
      const foot=[Math.cos(a)*rand(0,.12),Math.sin(a)*rand(0,.12),0],knee=polar(foot,a,rand(.08,.18),h);
      cloud.stroke(foot,knee,.011,shade(rgb('6a4a2a'),rand(.8,1)),.95);
      // The triangular blade: a midrib with pinnae, longest at its base.
      const len=rand(.55,.9);let p=knee;
      for(let k=1;k<=5;k++){
        const t=k/5,next=polar(knee,a,len*t,-.25*len*t*t);
        cloud.stroke(p,next,.008,shade(c,.75),.94);
        const w=.04+.13*(1-t);
        for(const side of [-1,1])cloud.add(...polar(lerp(p,next,.5),a+side*1.45,w*.55),w*.55,.03,.01,shade(c,rand(.85,1.2)),a+side*1.35,.93,8,0,0);
        p=next;
      }
    }
  });
}
// Bilberry: a low dense dwarf shrub of small leaves, green to wine red, with a few berries.
export function bilberry(seed){
  const leaf=colours(['4e6a2e','6a7a34','8a3a26','a8402c','5a6e30']);
  return specimen(seed,(cloud,rand)=>{
    for(let i=0;i<3;i++){
      const a=rand(0,TAU);
      cloud.add(Math.cos(a)*.2,Math.sin(a)*.2,.16,.3,.26,.13,shade(leaf[i],rand(.8,.95)),a,.85);
    }
  },(cloud,rand)=>{
    for(let i=0;i<18;i++){
      const a=rand(0,TAU),tip=[Math.cos(a)*rand(.1,.45),Math.sin(a)*rand(.1,.45),rand(.18,.38)];
      cloud.stroke([Math.cos(a)*.04,Math.sin(a)*.04,0],tip,.008,rgb('3e5a2a'),.92);
      for(let k=0;k<4;k++)cloud.add(...polar(tip,rand(0,TAU),rand(.02,.1),rand(-.12,.02)),.03,.02,.008,
        shade(leaf[Math.floor(rand(0,5))],rand(.85,1.2)),rand(0,TAU),.94,8,rand(-1,1),rand(-1,1));
      if(i%4===0)cloud.add(...polar(tip,rand(0,TAU),.05,-.08),.012,.012,.012,rgb('2a2e48'),0,.97);
    }
  });
}
// Heather: a low, fine-grained mound, rusty brown with the last purple flowers.
export function heather(seed){
  const tone=colours(['5a4a3a','6e4a42','7a5248','8a5a6a','4e5034']);
  return specimen(seed,(cloud,rand)=>{
    cloud.add(0,0,.17,.42,.38,.16,shade(tone[1],.85),rand(0,TAU),.88);
  },(cloud,rand)=>{
    for(let i=0;i<40;i++){
      const a=rand(0,TAU),r=.42*Math.sqrt(rand(0,1)),z=.32*Math.sqrt(1-(r/.45)**2)*rand(.7,1);
      cloud.add(Math.cos(a)*r,Math.sin(a)*r,z,.05,.035,.06,shade(tone[Math.floor(rand(0,5))],rand(.8,1.15)),rand(0,TAU),.93);
    }
  });
}
// A tussock of purple moor grass, straw-gold in autumn, arching outwards.
export function moorGrass(seed){
  const straw=colours(['b89a52','c8aa5e','d6bc72','a08a4a','8a8044']);
  return specimen(seed,(cloud,rand)=>{
    cloud.add(0,0,.2,.2,.18,.2,shade(straw[0],.85),0,.8);
  },(cloud,rand)=>{
    for(let i=0;i<34;i++){
      const a=rand(0,TAU),foot=[Math.cos(a)*rand(0,.1),Math.sin(a)*rand(0,.1),0],h=rand(.35,.7);
      const mid=polar(foot,a,rand(.08,.2),h*.7),tip=polar(mid,a,rand(.1,.25),h*.15);
      const c=straw[Math.floor(rand(0,5))];
      cloud.stroke(foot,mid,.008,shade(c,rand(.8,1.1)),.94);cloud.stroke(mid,tip,.006,shade(c,rand(.9,1.2)),.92);
    }
  });
}
// Mosses: a cushion of haircap and feather moss, with a few sphagnum heads.
export function mossCushion(seed){
  const moss=colours(['3e5a26','4e6a2c','5e7a34','6a8a3a','8a6a3a']);
  return specimen(seed,(cloud,rand)=>{
    cloud.add(0,0,.04,.55,.45,.06,shade(moss[1],.9),rand(0,TAU),.9);
  },(cloud,rand)=>{
    for(let i=0;i<36;i++){
      const a=rand(0,TAU),r=.65*Math.sqrt(rand(0,1));
      cloud.add(Math.cos(a)*r,Math.sin(a)*r*.8,.04+.06*(1-r/.65),.09,.07,.035,shade(moss[Math.floor(rand(0,5))],rand(.8,1.2)),rand(0,TAU),.95);
    }
  });
}
// Fallen birch leaves, small and yellow, with brown ones between.
export function birchLitter(seed){
  const tone=colours(['e0b83c','d0a030','b8862a','f0cc54','8a6a34','c89a3a']);
  return specimen(seed,(cloud,rand)=>{
    for(let i=0;i<3;i++){
      const a=rand(0,TAU),r=rand(0,.6);
      cloud.add(Math.cos(a)*r,Math.sin(a)*r,.025,rand(.4,.6),rand(.3,.45),.02,shade(tone[i],rand(.7,.85)),a,.7);
    }
  },(cloud,rand)=>{
    for(let i=0;i<50;i++){
      const a=rand(0,TAU),r=1.1*Math.sqrt(rand(0,1));
      cloud.add(Math.cos(a)*r,Math.sin(a)*r,rand(.02,.05),.035,.025,.006,shade(tone[Math.floor(rand(0,6))],rand(.75,1.1)),rand(0,TAU),.95,8,rand(-.5,.5),rand(-.5,.5));
    }
  });
}
// Fly agarics at their true size: 8 to 20 cm tall, red caps with white warts.
export function flyAgarics(seed){
  const cap=rgb('c8261a'),capDark=rgb('a01c14'),stemCol=rgb('efe8d8'),wart=rgb('fbf6ea');
  return specimen(seed,(cloud,rand)=>{
    cloud.caps=[];
    const n=1+Math.floor(rand(0,3));
    for(let i=0;i<n;i++){
      const a=rand(0,TAU),r=i?rand(.08,.25):0,h=rand(.08,.18),w=h*rand(.45,.65),young=i===2;
      const x=Math.cos(a)*r,y=Math.sin(a)*r;
      cloud.stroke([x,y,0],[x,y,h],.014+.01*h,stemCol,.98);
      cloud.add(x,y,h+w*.12,w,w,w*(young?.6:.32),shade(i%2?capDark:cap,rand(.92,1.08)),0,.98);
      cloud.caps.push([x,y,h+w*.12,w,young]);
    }
  },(cloud,rand)=>{
    for(const [x,y,z,w,young] of cloud.caps){
      cloud.add(x,y,z-w*.25,w*.85,w*.85,w*.05,rgb('f0e8d4'),0,.95);
      for(let k=0;k<8;k++){
        const a=k*TAU/8+rand(-.3,.3),r=w*rand(.15,.8);
        cloud.add(x+Math.cos(a)*r,y+Math.sin(a)*r,z+w*(young?.5:.3)*(1-(r/w)**2),w*.09,w*.09,w*.04,wart,0,.97);
      }
    }
  },true);
}
// Brown birch boletes: scaly stems and dull brown caps, 10 to 15 cm.
export function boletes(seed){
  const cap=colours(['7a4a26','8a5a30','6a3e22']),stemCol=rgb('d8d0c0'),scale=rgb('3a3028');
  return specimen(seed,(cloud,rand)=>{
    cloud.caps=[];
    for(let i=0;i<2;i++){
      const a=rand(0,TAU),r=i*rand(.1,.2),h=rand(.09,.15),w=h*rand(.45,.6),x=Math.cos(a)*r,y=Math.sin(a)*r;
      cloud.stroke([x,y,0],[x,y,h],.02,stemCol,.98);
      cloud.add(x,y,h+w*.15,w,w,w*.42,shade(cap[i],rand(.9,1.1)),0,.98);
      cloud.caps.push([x,y,h]);
    }
  },(cloud,rand)=>{
    for(const [x,y,h] of cloud.caps)for(let k=0;k<6;k++)cloud.add(x+rand(-.015,.015),y+rand(-.015,.015),h*rand(.1,.85),.012,.012,.006,scale,0,.95);
  },true);
}
// A granite boulder, angular, crusted with grey-green and yellow lichen and moss on top.
export function lichenStone(seed){
  const grey=colours(['8a877f','9a978e','7a776f','a8a59b']),lichen=colours(['b4bca0','a8b08c','c8c49a','d0b050']),moss=colours(['4e6a2e','5e7a34']);
  return specimen(seed,(cloud,rand)=>{
    const w=rand(.55,.9),h=rand(.35,.6),a=rand(0,TAU);
    cloud.w=w;cloud.h=h;cloud.a=a;
    cloud.add(0,0,h*.42,w*.78,w*.6,h*.5,grey[0],a,.995);
  },(cloud,rand)=>{
    const {w,h,a}=cloud,facets=[rand(0,TAU),rand(0,TAU),rand(0,TAU)];
    // Flat facets on a blocky body: the outline has corners, not a round bulge.
    for(let i=0;i<70;i++){
      const up=(i+.5)/70,t=i*2.39996+rand(-.15,.15),ring=Math.sqrt(1-up*up);
      const block=1+.16*Math.sign(Math.sin(2*t+facets[0]))*Math.abs(Math.sin(2*t+facets[0]))**.3+.07*Math.cos(3*t+facets[1]);
      const x=w*.95*ring*block*Math.cos(t),y=w*.75*ring*block*Math.sin(t),z=h*(.06+.92*up);
      const nx=x/(w*w),ny=y/(w*w*.6),nz=Math.max(.2,(z-h*.06)/(h*h)),steep=Math.min(2.4,Math.hypot(nx,ny)/nz),tilt=steep/Math.max(1e-6,Math.hypot(nx,ny));
      const top=up>.7,size=w*rand(.12,.18);
      const c=top&&i%3===0?moss[i%2]:i%5===0?lichen[Math.floor(rand(0,4))]:grey[Math.floor(rand(0,4))];
      cloud.add(x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a),z,size,size*rand(.7,1),.025,
        shade(c,(.7+.35*up)*rand(.92,1.06)),t+a+Math.PI/2,.985,8,-nx*tilt*Math.cos(a)+ny*tilt*Math.sin(a),-nx*tilt*Math.sin(a)-ny*tilt*Math.cos(a));
    }
    for(let i=0;i<8;i++){
      const t=rand(0,TAU),r=rand(.2,.6)*w;
      cloud.add(Math.cos(t)*r,Math.sin(t)*r*.7,h*rand(.85,1),.03,.022,.006,shade(rgb('d8b040'),rand(.85,1.1)),rand(0,TAU),.95);
    }
  },true);
}
// A birch sapling, 1.5 to 3 m: a thin white rod with a few twigs of yellow leaves.
export function birchSapling(seed,palette){
  return specimen(seed,(cloud,rand)=>{
    const h=rand(1.6,2.8),lean=rand(0,TAU);
    cloud.top=[.1*Math.cos(lean),.1*Math.sin(lean),h];
    cloud.stroke([0,0,-.05],[.05*Math.cos(lean),.05*Math.sin(lean),h*.5],.025,shade(birchBark.grey,.9),.98);
    cloud.stroke([.05*Math.cos(lean),.05*Math.sin(lean),h*.5],cloud.top,.016,shade(birchBark.twig,1.2),.97);
    cloud.tips=[];
    for(let i=0;i<5;i++){
      const z=h*(.4+.11*i),a=i*2.4+rand(-.3,.3),from=[.1*Math.cos(lean)*z/h,.1*Math.sin(lean)*z/h,z];
      const tip=polar(from,a,rand(.3,.55)*(1.2-.15*i),-rand(0,.15));
      cloud.stroke(from,tip,.008,birchBark.twig,.95);cloud.tips.push(tip);
      cloud.add(...tip,.22,.18,.22,shade(palette[2+i%3],rand(.85,1.05)),a,.82,8,0,0,leafy);
    }
  },(cloud,rand)=>{
    for(const tip of [...cloud.tips,cloud.top])for(let k=0;k<7;k++){
      const p=polar(tip,rand(0,TAU),rand(.05,.3),rand(-.3,.1));
      cloud.add(...p,.06,.04,.01,shade(palette[Math.floor(rand(1,5))],rand(.85,1.2)),rand(0,TAU),.94,8,rand(-1,1),rand(-1,1),leafy);
    }
  });
}
// A young spruce, 1 to 2.2 m.
export function youngSpruce(seed){
  const green=colours(['1d3322','27402a','30502f']);
  return specimen(seed,(cloud,rand)=>{
    const h=rand(1.1,2.2);cloud.h=h;
    cloud.stroke([0,0,-.05],[0,0,h],.03,rgb('5c4638'),.98);
    for(let k=0;k<4;k++)cloud.add(0,0,h*(.18+.22*k),.55*(1-.22*k)*h/1.6,.5*(1-.22*k)*h/1.6,.18,shade(green[k%3],rand(.85,1)),k,.88,8,0,0,conifer);
  },(cloud,rand)=>{
    const h=cloud.h;
    for(let k=0;k<7;k++){
      const z=h*(.12+.12*k),r=.6*(1-z/h)*h/1.6+.06;
      for(let j=0;j<5;j++){
        const a=k*.8+j*TAU/5+rand(-.2,.2),end=polar([0,0,z],a,r,-.05);
        cloud.stroke([0,0,z],end,.008,rgb('5c4638'),.93);
        for(const t of [.4,.75,1])cloud.add(...lerp([0,0,z],end,t),.07,.03,.03,shade(green[Math.floor(rand(0,3))],rand(.9,1.15)),a,.94,8,0,0,leafy);
      }
    }
  });
}
// A fallen birch, 4 to 7 m: white bark ringed with black, a broken end, moss and leaves.
export function fallenBirch(seed,dead=false){
  const white=dead?rgb('b8b0a2'):birchBark.white,moss=colours(['4f6a2e','61793a','3e5528']);
  return specimen(seed,(cloud,rand)=>{
    const length=rand(4,7),r=rand(.1,.17),bend=rand(-.25,.25);
    cloud.path=[];
    for(let i=0;i<=8;i++){const t=i/8;cloud.path.push([(t-.5)*length,bend*Math.sin(Math.PI*t),r*.9])}
    for(let i=0;i<8;i++)cloud.stroke(cloud.path[i],cloud.path[i+1],r*(1-.04*i),shade(white,rand(.88,1.03)),.99);
    cloud.r=r;
  },(cloud,rand)=>{
    const r=cloud.r,P=cloud.path,at=s=>{const k=Math.min(7,Math.floor(s));return lerp(P[k],P[k+1],s-k)};
    for(let i=0;i<40;i++){
      const p=at(rand(0,8)),a=rand(-1.6,1.6);
      cloud.add(p[0],p[1]+Math.sin(a)*r*.92,p[2]+Math.cos(a)*r*.92,.012,rand(.03,.08),.012,shade(birchBark.dark,rand(.7,1.2)),Math.PI/2+a*.2,.95);
    }
    for(let i=0;i<14;i++){
      const p=at(rand(0,8)),a=rand(-.9,.9);
      cloud.add(p[0],p[1]+Math.sin(a)*r*.8,p[2]+Math.cos(a)*r*.85,rand(.1,.22),rand(.06,.12),.03,shade(moss[i%3],rand(.85,1.15)),rand(-.4,.4),.93);
    }
    for(let i=0;i<4;i++){
      const p=at(rand(1,7)),side=i%2?1:-1;
      cloud.add(p[0],p[1]+side*r*1.05,p[2]+rand(-.03,.06),.08,.06,.02,shade(rgb('d8cfbd'),rand(.85,1.05)),0,.96);
    }
    const end=P[0];
    cloud.add(end[0]-.02,end[1],end[2],.03,r*.8,r*.8,rgb('b09a78'),0,.97);
    for(let i=0;i<3;i++){const a=rand(0,TAU);cloud.add(P[8][0]+.05,P[8][1]+Math.cos(a)*r*.5,P[8][2]+Math.sin(a)*r*.5,.1,.03,.03,rgb('9c8a70'),0,.95)}
  },true);
}
// A birch stump, 0.3 to 1.1 m, its top broken and splintered, polypores on its side.
export function birchStump(seed){
  return specimen(seed,(cloud,rand)=>{
    const h=rand(.3,1.1),r=rand(.12,.2);cloud.h=h;cloud.r=r;
    cloud.stroke([0,0,-.05],[0,0,h],r,shade(birchBark.white,.92),.99);
    cloud.stroke([0,0,-.05],[0,0,.3],r*1.12,shade(birchBark.dark,1),.99);
  },(cloud,rand)=>{
    const {h,r}=cloud;
    for(let i=0;i<5;i++){const a=rand(0,TAU);cloud.stroke(polar([0,0,h],a,r*.6,-.04),polar([0,0,h],a,r*.5,rand(.04,.18)),r*.3,shade(rgb('a08a68'),rand(.8,1.05)),.97)}
    for(let i=0;i<16;i++){const a=rand(0,TAU),z=rand(.35,h*.95);cloud.add(...polar([0,0,z],a,r*.95),r*rand(.3,.7),.012,rand(.008,.02),birchBark.dark,a+Math.PI/2,.95)}
    for(let i=0;i<3;i++){const a=rand(0,TAU),z=rand(.2,h*.8);cloud.add(...polar([0,0,z],a,r*1.08),.07,.05,.02,shade(rgb('d8cfbd'),rand(.85,1.05)),a+Math.PI/2,.96)}
  },true);
}

// ---- The bog ----

// A sedge tussock: a pedestal of dead leaves under a fountain of thin blades.
export function sedgeTussock(seed){
  const blade=colours(['6a7a36','8a8a40','a89a50','c0aa5e','7a6a3a']);
  return specimen(seed,(cloud,rand)=>{
    cloud.add(0,0,.14,.22,.2,.16,shade(rgb('6a5a36'),.85),0,.92);
    cloud.add(0,0,.45,.35,.3,.22,shade(blade[2],.85),0,.65);
  },(cloud,rand)=>{
    for(let i=0;i<46;i++){
      const a=rand(0,TAU),foot=[Math.cos(a)*rand(0,.14),Math.sin(a)*rand(0,.14),.2],h=rand(.35,.75);
      const mid=polar(foot,a,rand(.06,.18),h*.75),tip=polar(mid,a,rand(.15,.32),h*.05-rand(0,.15));
      const c=blade[Math.floor(rand(0,5))];
      cloud.stroke(foot,mid,.006,shade(c,rand(.8,1.1)),.94);cloud.stroke(mid,tip,.005,shade(c,rand(.9,1.2)),.92);
    }
  });
}
// Common reed: tall straw-gold stems with flag leaves and purple-brown plumes.
export function reeds(seed){
  const stem=colours(['b8a060','c8b070','a89050','d0bc80']),plume=colours(['6a5048','7a5a50','8a6a5a']);
  return specimen(seed,(cloud,rand)=>{
    cloud.add(0,0,.9,.32,.3,.9,shade(stem[0],.85),0,.55);
    cloud.add(0,0,2.0,.3,.28,.25,shade(plume[1],.95),0,.6);
  },(cloud,rand)=>{
    for(let i=0;i<26;i++){
      const a=rand(0,TAU),r=.35*Math.sqrt(rand(0,1)),foot=[Math.cos(a)*r,Math.sin(a)*r,0],h=rand(1.5,2.5),lean=rand(.05,.25);
      const top=polar(foot,rand(0,TAU),lean,h),c=stem[Math.floor(rand(0,4))];
      cloud.stroke(foot,lerp(foot,top,.5),.009,shade(c,rand(.85,1.05)),.95);cloud.stroke(lerp(foot,top,.5),top,.007,shade(c,rand(.9,1.15)),.94);
      for(let k=0;k<2;k++){
        const at=lerp(foot,top,rand(.25,.7)),b=rand(0,TAU);
        cloud.stroke(at,polar(at,b,rand(.2,.35),-rand(.05,.2)),.012,shade(c,rand(.8,1.05)),.92,0,.004);
      }
      if(i%2===0)cloud.add(top[0],top[1],top[2]+.12,.05,.05,.16,shade(plume[Math.floor(rand(0,3))],rand(.9,1.15)),rand(0,TAU),.88);
    }
  });
}
// Cotton grass: white tufts nodding on thin stems over a grassy base.
export function cottonGrass(seed){
  const base=colours(['7a7a3a','8a8442','6a6a34']);
  return specimen(seed,(cloud,rand)=>{
    cloud.add(0,0,.12,.25,.22,.12,shade(base[0],.85),0,.8);
    cloud.add(0,0,.42,.28,.25,.08,rgb('f2f0e8'),0,.45);
  },(cloud,rand)=>{
    for(let i=0;i<22;i++){
      const a=rand(0,TAU),foot=[Math.cos(a)*rand(0,.25),Math.sin(a)*rand(0,.25),0];
      cloud.stroke(foot,polar(foot,a,rand(.05,.15),rand(.12,.25)),.006,shade(base[i%3],rand(.85,1.15)),.93);
    }
    for(let i=0;i<14;i++){
      const a=rand(0,TAU),foot=[Math.cos(a)*rand(0,.2),Math.sin(a)*rand(0,.2),0],head=polar(foot,a,rand(.02,.08),rand(.3,.5));
      cloud.stroke(foot,head,.004,rgb('5a5a30'),.92);
      cloud.add(head[0],head[1],head[2]-.02,.035,.035,.045,shade(rgb('f6f4ee'),rand(.92,1.04)),0,.93);
    }
  });
}
// A carpet of peat moss: green, wine red and ochre hummocks.
export function sphagnum(seed){
  const tone=colours(['5a7630','6e8438','7a3428','8e4a30','9a7e3a','62783a','682a24']);
  return specimen(seed,(cloud,rand)=>{
    for(let i=0;i<4;i++){
      const a=rand(0,TAU),r=rand(.2,.6);
      cloud.add(Math.cos(a)*r,Math.sin(a)*r,.03,.6,.45,.04,shade(tone[i],rand(.75,.9)),a,.9);
    }
  },(cloud,rand)=>{
    for(let i=0;i<90;i++){
      const a=rand(0,TAU),r=1.1*Math.sqrt(rand(0,1));
      cloud.add(Math.cos(a)*r,Math.sin(a)*r,.02+.03*rand(0,1),.065,.055,.02,shade(tone[Math.floor(rand(0,7))],rand(.8,1.15)),rand(0,TAU),.95);
    }
  });
}
// Bulrush (cattail): long strap leaves and brown velvet heads on stiff stalks.
export function cattails(seed){
  const leaf=colours(['5a6a30','7a7a3a','8a7a40','a08a4a']),head=rgb('5a3a22');
  return specimen(seed,(cloud,rand)=>{
    cloud.add(0,0,.8,.28,.26,.8,shade(leaf[1],.85),0,.6);
  },(cloud,rand)=>{
    for(let i=0;i<16;i++){
      const a=rand(0,TAU),foot=[Math.cos(a)*rand(0,.25),Math.sin(a)*rand(0,.25),0],h=rand(1.2,1.9);
      const mid=polar(foot,a,rand(.05,.15),h*.6),tip=polar(mid,a,rand(.15,.35),h*.35);
      const c=leaf[Math.floor(rand(0,4))];
      cloud.stroke(foot,mid,.018,shade(c,rand(.85,1.1)),.95,0,.004);cloud.stroke(mid,tip,.014,shade(c,rand(.9,1.15)),.93,0,.004);
    }
    for(let i=0;i<5;i++){
      const a=rand(0,TAU),foot=[Math.cos(a)*rand(0,.2),Math.sin(a)*rand(0,.2),0],top=polar(foot,a,rand(0,.08),rand(1.4,1.9));
      cloud.stroke(foot,top,.008,rgb('6a6a3a'),.95);
      cloud.stroke(polar(top,0,0,-.32),polar(top,0,0,-.08),.03,shade(head,rand(.85,1.1)),.98);
    }
  });
}
// Water lilies: round floating pads, a few turning red, and one white flower.
export function lilyPads(seed){
  const pad=colours(['2e5a2a','3a6a30','4a7a34','7a4a2a','5a6a2e']);
  return specimen(seed,(cloud,rand)=>{
    cloud.pads=[];
    for(let i=0;i<10;i++){
      const a=rand(0,TAU),r=1.2*Math.sqrt(rand(0,1)),s=rand(.1,.17);
      cloud.pads.push([Math.cos(a)*r,Math.sin(a)*r,s]);
      cloud.add(Math.cos(a)*r,Math.sin(a)*r,.01,s,s*.95,.006,shade(pad[Math.floor(rand(0,5))],rand(.8,1.05)),rand(0,TAU),.97);
    }
  },(cloud,rand)=>{
    for(const [x,y,s] of cloud.pads)cloud.add(x,y,.016,s*.5,s*.08,.004,shade(pad[0],.6),rand(0,TAU),.9);
    const [x,y]=cloud.pads[0];
    for(let k=0;k<7;k++){
      const a=k*TAU/7;
      cloud.add(x+Math.cos(a)*.035,y+Math.sin(a)*.035,.04,.035,.015,.012,rgb('f6f2ea'),a,.97);
    }
    cloud.add(x,y,.05,.015,.015,.01,rgb('e8c040'),0,.97);
  },true);
}
