// Bosque de Arces Rojos: an authored New England forest in full autumn colour
// ("Indian Summer") between the north edge of Puerto Sol, the sunflower field
// and the coast road. Sugar and red maples, red oaks, yellow birches and
// aspens, with a few dark hemlocks; trees from saplings to 25 m, an understory
// of blueberry, sumac, young maples and bronze ferns, fallen leaves, logs and
// mossy stones, and forest tracks from the coast road and the town street.
import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';
import {smooth,coastRoad} from './regions.js';
import {barkGrain,treeLods} from './foliage.js';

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
const colours=list=>list.map(rgb);
const polar=(p,a,r,h=0)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+h];
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const along=(p,d,l)=>p.map((v,i)=>v+d[i]*l);

// Palettes run from the shaded inside of a crown to its sunlit outside.
const leaves={
  sugarFlame:colours(['f2b33a','f0952a','e9711f','dc4f1c','c8341a']),
  sugarGold:colours(['b8b048','eab838','f0a02c','e67a24','d2561e']),
  sugarScarlet:colours(['f08a2c','e45a22','d23a1c','b82418','9c1c1c']),
  redCrimson:colours(['e0602a','d23c22','c0241e','a41a22','86152a']),
  redWine:colours(['d8502a','c8302a','ac1f2c','8e1a34','6e1a34']),
  oakRust:colours(['8f8a3c','b0722e','9a5426','86401f','6a321c']),
  oakRusset:colours(['8c7a3a','a0562a','8a3d22','74301f','5e2a1c']),
  birchGold:colours(['c9b240','e8c24a','f0d060','e0a82a','d49422']),
  aspenLemon:colours(['d8cf5a','f0dc5a','f6e872','e8c43a','dcb030'])
};
const litterColours=colours(['c8341a','e9711f','f0a02c','a0562a','74301f','d2a23a','8e1a34','5e4430']);

// A broadleaf modelled 10 m tall. spec: bark colours, palette, crown base (share
// of the height), crown radius, limb count and rise, trunk girth, and whether
// the trunk runs up through the crown (leader) or forks into limbs (split).
function broadleaf(seed,s){
  const rand=random(seed),cloud=new Cloud(2600),H=10;
  const lean=rand(0,TAU),bow=rand(.1,.4),phase=[rand(0,TAU),rand(0,TAU)];
  const centre=z=>[Math.cos(lean)*bow*(z/H)**2,Math.sin(lean)*bow*(z/H)**2,z];
  const base=s.base*H,top=H*rand(.95,1),zc=(base+top)/2,rz=(top-base)/2,R=s.radius*rand(.9,1.1),axis=centre(zc);
  // 1 on the lobed crown surface, 0 on its axis.
  function metric(p){
    const dx=p[0]-axis[0],dy=p[1]-axis[1],t=(p[2]-zc)/rz,a=Math.atan2(dy,dx);
    const r=R*(1+.13*Math.sin(3*a+phase[0]+t)+.08*Math.sin(5*a+phase[1]-2*t))*(1-s.point*Math.max(0,t));
    return Math.hypot(Math.hypot(dx,dy)/r,t);
  }
  function hue(p,jitter){
    const m=Math.min(1,metric(p)),t=clamp((p[2]-zc)/rz,-1,1);
    const e=clamp(.55*m+.3*(t*.5+.5)+jitter,0,.999);
    return shade(s.palette[Math.floor(e*s.palette.length)],.74+.30*m+.07*t);
  }
  const split=s.split*H,r0=s.girth;
  const radius=z=>r0*(1-.62*Math.min(1,z/split))+r0*.55*Math.exp(-z*z/.25);
  const wood=[],tips=[];
  // Trunk and root flares.
  const trunkTop=s.leader?top*.93:split;
  const pieces=Math.ceil(trunkTop/.9);
  for(let i=0;i<pieces;i++){
    const z0=i*trunkTop/pieces-(i?0:.15),z1=(i+1)*trunkTop/pieces,w=radius((z0+z1)/2)*(s.leader?Math.max(.25,1-.7*z1/H):1);
    cloud.stroke(centre(z0),centre(z1),w*.82,shade(s.bark,rand(.9,1.06)),.99);
  }
  // Bark grain runs in long furrows over the lower and upper trunk.
  const grainRadius=z=>radius(z)*(s.leader?Math.max(.25,1-.7*z/H):1)*.82;
  wood.push([centre(0),centre(trunkTop*.45),grainRadius(trunkTop*.2)],[centre(trunkTop*.45),centre(trunkTop*.9),grainRadius(trunkTop*.65)]);
  for(let i=0;i<5;i++){
    const a=lean+i*TAU/5+rand(-.3,.3);
    cloud.stroke(polar([0,0,-.06],a,r0*rand(1.8,2.6)),polar(centre(.7),a,r0*.3),r0*.36,shade(s.bark,rand(.8,.95)),.99,0,r0*.26);
  }
  // Limbs reach out to the crown surface; forks spread from them.
  const forks=[];
  for(let i=0;i<s.limbs;i++){
    const f=(i+rand(.2,.8))/s.limbs;
    const z=s.leader?base*.92+(top*.82-base*.92)*f:split*(.80+.2*f);
    const a=lean+i*2.39996+rand(-.3,.3),rise=s.rise+rand(-.18,.18)-(s.leader?.3*(1-f):0);
    const start=centre(z),dir=[Math.cos(a)*Math.cos(rise),Math.sin(a)*Math.cos(rise),Math.sin(rise)];
    let L=.5;
    while(L<9&&metric(along(start,dir,L))<.8)L+=.25;
    const end=along(start,dir,L),mid=lerp(start,end,.5);mid[2]+=.08*L*Math.cos(rise);
    const w=radius(z)*(s.leader?.42:.64)*(1-.25*f);
    cloud.stroke(start,mid,w,shade(s.bark,rand(.88,1.02)),.99);
    wood.push([start,mid,w]);
    forks.push([mid,end,w*.7]);
    tips.push(end);
    for(let k=0;k<s.forks;k++){
      const t=.3+.65*(k+rand(0,1))/s.forks,from=t<.5?lerp(start,mid,t*2):lerp(mid,end,t*2-1);
      const b=a+(k%2?1:-1)*rand(.5,1.15),e=rise+rand(-.4,.3);
      const d=[Math.cos(b)*Math.cos(e),Math.sin(b)*Math.cos(e),Math.sin(e)];
      let l=.4;
      while(l<5&&metric(along(from,d,l))<.94)l+=.2;
      const tip=along(from,d,l);
      forks.push([from,tip,w*.36]);
      tips.push(tip);
    }
  }
  // Far silhouette: broad crown masses, hidden near the eye.
  for(let i=0;i<s.masses;i++){
    const a=rand(0,TAU),t=rand(-.85,.9),r=.62*Math.sqrt(1-t*t);
    const p=[axis[0]+Math.cos(a)*R*r,axis[1]+Math.sin(a)*R*r,zc+t*rz*.8];
    cloud.add(...p,R*.42,R*.36,rz*.34,hue(p,rand(-.1,.1)),a,.88,8,0,0,mass);
  }
  const coarse=cloud.count;
  for(const [a,b,w] of forks)cloud.stroke(a,b,w,shade(s.bark,rand(.85,1)),.98);
  // Leaf clusters at every tip and inside the crown, then single leaves around them.
  const clusters=[];
  for(const tip of tips){
    const out=Math.atan2(tip[1]-axis[1],tip[0]-axis[0]);
    for(let k=0;k<s.clusters;k++){
      let p=polar(tip,out+rand(-1.6,1.6),rand(.1,.8),rand(-.35,.55));
      if(metric(p)>1.08)p=lerp(axis,p,1.04/metric(p));
      clusters.push([p,tip,k]);
    }
  }
  for(let i=0;i<s.inner;i++){
    const a=rand(0,TAU),t=rand(-.8,.85),r=rand(.45,.85)*Math.sqrt(1-t*t);
    clusters.push([[axis[0]+Math.cos(a)*R*r,axis[1]+Math.sin(a)*R*r,zc+t*rz],null,9]);
  }
  for(const [p,tip,k] of clusters){
    const size=s.leaf*rand(.75,1.25),c=hue(p,rand(-.22,.22)),a=rand(0,TAU);
    cloud.add(...p,size,size*.82,size*.62,c,a,.93,8,rand(-.4,.4),rand(-.4,.4),leafy);
    if(tip&&k<3)cloud.stroke(tip,p,.022,s.twig,.95);
    for(let n=0;n<s.leaves;n++){
      const q=polar(p,rand(0,TAU),size*rand(.6,1.7),size*rand(-.7,.8));
      cloud.add(...q,.068,.042,.013,shade(c,rand(.82,1.22)),rand(0,TAU),.95,8,rand(-1.3,1.3),rand(-1.3,1.3),leafy);
    }
  }
  for(const [a,b,w] of [...wood,...forks.slice(0,s.limbs*2)])
    if(w>.05)barkGrain(cloud,a,b,w,rand,shade(s.bark,1.16),s.furrow,w>.15?9:4);
  if(s.marks)for(let i=0;i<26;i++){
    const z=rand(.4,trunkTop*.9),p=centre(z),a=rand(0,TAU),r=radius(z)*.8;
    cloud.add(...polar(p,a,r*.92),rand(.03,.07),.02,.012,s.marks,a+Math.PI/2,.95,8,0,0,101);
  }
  return treeLods(cloud,coarse);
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
      cloud.add(...tip,.36,.30,.22,shade(palette[(i+2)%palette.length],rand(.85,1.05)),a,.85,8,0,0,leafy);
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
  const crimson=colours(['9e1a24','b8222a','c83a2a','7e1626','d0502e']),twig=rgb('5a2e26');
  return specimen(seed,(cloud,rand)=>{
    for(let i=0;i<4;i++){
      const a=i*TAU/4+rand(-.4,.4);
      cloud.add(Math.cos(a)*.3,Math.sin(a)*.3,.42+rand(0,.15),.38,.32,.26,shade(crimson[i],rand(.82,.98)),a,.82);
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
  const fire=colours(['e0401c','f06a20','c82a1a','f39a2a','b01e1c']),stemCol=rgb('7a6450'),cone=rgb('6e1a1a');
  return specimen(seed,(cloud,rand)=>{
    cloud.crowns=[];
    for(let i=0;i<4;i++){
      const a=i*TAU/4+rand(-.5,.5),top=[Math.cos(a)*rand(.2,.55),Math.sin(a)*rand(.2,.55),rand(1.3,2.1)];
      cloud.stroke([Math.cos(a)*.08,Math.sin(a)*.08,-.05],top,.03,stemCol,.98);
      cloud.crowns.push([top,a]);
      cloud.add(top[0],top[1],top[2]-.1,.62,.55,.2,shade(fire[i%5],rand(.85,1)),a,.82,8,0,0,leafy);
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
  const bronze=colours(['a0662c','c08a3a','8a5226','d4a84a','6e5a2e']);
  return specimen(seed,(cloud,rand)=>{
    for(let i=0;i<4;i++){
      const a=i*TAU/4+rand(-.4,.4);
      cloud.add(Math.cos(a)*.32,Math.sin(a)*.32,.32,.34,.15,.08,shade(bronze[i],rand(.85,1)),a,.84,8,-.5*Math.cos(a),-.5*Math.sin(a));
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
// A drift of fallen leaves in every colour of the wood.
function leafDrift(seed){
  return specimen(seed,(cloud,rand)=>{
    for(let i=0;i<5;i++){
      const a=rand(0,TAU),r=rand(0,.8);
      cloud.add(Math.cos(a)*r,Math.sin(a)*r,.03,rand(.45,.7),rand(.3,.5),.035,shade(litterColours[i],rand(.7,.85)),a,.8);
    }
  },(cloud,rand)=>{
    for(let i=0;i<48;i++){
      const a=rand(0,TAU),r=1.25*Math.sqrt(rand(0,1));
      cloud.add(Math.cos(a)*r,Math.sin(a)*r,rand(.03,.09),rand(.06,.09),rand(.04,.06),.012,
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
    cloud.w=w;cloud.h=h;
    cloud.add(0,0,h*.35,w,w*.72,h*.6,grey[0],a,.995);
    cloud.add(.1*w,0,h*.75,w*.7,w*.5,h*.3,shade(moss[0],.9),a,.97);
  },(cloud,rand)=>{
    const {w,h}=cloud;
    for(let i=0;i<20;i++){
      const t=rand(0,TAU),r=Math.sqrt(rand(0,.9)),z=h*(.2+.75*Math.sqrt(1-r*r));
      const top=z>h*.7;
      cloud.add(Math.cos(t)*r*w*.85,Math.sin(t)*r*w*.6,z,w*rand(.2,.34),w*rand(.14,.24),h*.18,
        top&&i%2?shade(moss[i%3],rand(.85,1.1)):shade(grey[1+i%3],rand(.85,1.08)),t,.98);
    }
    for(let i=0;i<10;i++){
      const t=rand(0,TAU),r=rand(.2,.7)*w;
      cloud.add(Math.cos(t)*r,Math.sin(t)*r*.7,h*rand(.7,.95),.06,.04,.012,shade(litterColours[i%8],rand(.8,1.1)),rand(0,TAU),.95,8,rand(-.5,.5),rand(-.5,.5));
    }
  });
}
// Goldenrod and purple New England asters along the sunny edges and the track.
function asters(seed){
  const gold=colours(['e8c02a','f2d040','d4a420']),aster=colours(['7a4fb8','8e66cc','6a3ea0']),stalk=rgb('5e6e36');
  return specimen(seed,(cloud,rand)=>{
    cloud.add(-.2,0,.45,.25,.2,.25,gold[0],0,.82);
    cloud.add(.25,.1,.32,.24,.2,.16,aster[0],0,.82);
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

// Tree species and their templates.
const species={
  sugar:{n:3,make:i=>broadleaf(7101+i*13,{bark:rgb('6e665c'),furrow:rgb('4c453e'),twig:rgb('5c4e42'),
    palette:[leaves.sugarFlame,leaves.sugarGold,leaves.sugarScarlet][i],base:.34,radius:3.3,point:.1,split:.42,girth:.27,
    limbs:8,rise:.95,forks:3,clusters:7,inner:60,leaves:5,leaf:.34,masses:26})},
  red:{n:2,make:i=>broadleaf(7201+i*13,{bark:rgb('8a857a'),furrow:rgb('5f5a52'),twig:rgb('6a3a30'),
    palette:[leaves.redCrimson,leaves.redWine][i],base:.38,radius:2.7,point:.3,split:.5,girth:.22,
    limbs:8,rise:1.05,forks:3,clusters:6,inner:50,leaves:5,leaf:.3,masses:22})},
  oak:{n:2,make:i=>broadleaf(7301+i*13,{bark:rgb('5a4e42'),furrow:rgb('3a322a'),twig:rgb('4e4034'),
    palette:[leaves.oakRust,leaves.oakRusset][i],base:.32,radius:3.9,point:0,split:.38,girth:.33,
    limbs:7,rise:.6,forks:4,clusters:6,inner:60,leaves:5,leaf:.36,masses:28})},
  birch:{n:2,make:i=>broadleaf(7401+i*13,i===0
    ?{bark:rgb('b8a47e'),furrow:rgb('6d5a44'),twig:rgb('5a4a3a'),palette:leaves.birchGold,base:.42,radius:2.4,point:.2,
      split:.55,girth:.17,leader:true,limbs:11,rise:.85,forks:2,clusters:6,inner:35,leaves:5,leaf:.27,masses:18,marks:rgb('7a6a52')}
    :{bark:rgb('d4d2be'),furrow:rgb('9a9886'),twig:rgb('4a443a'),palette:leaves.aspenLemon,base:.5,radius:1.9,point:.25,
      split:.6,girth:.14,leader:true,limbs:12,rise:.95,forks:2,clusters:6,inner:30,leaves:4,leaf:.24,masses:16,marks:rgb('2e2c28')})},
  hemlock:{n:2,make:i=>hemlock(7501+i*13)}
};
const plants={
  youngScarlet:{yielding:true,make:()=>youngMaple(7601,leaves.sugarScarlet)},
  youngFlame:{yielding:true,make:()=>youngMaple(7602,leaves.sugarFlame)},
  youngCrimson:{yielding:true,make:()=>youngMaple(7603,leaves.redCrimson)},
  blueberry:{yielding:true,make:()=>blueberry(7611)},
  blueberry2:{yielding:true,make:()=>blueberry(7612)},
  sumac:{yielding:true,make:()=>sumac(7621)},
  fern:{yielding:true,make:()=>bronzeFern(7631)},
  fern2:{yielding:true,make:()=>bronzeFern(7632)},
  drift:{yielding:false,make:()=>leafDrift(7641)},
  drift2:{yielding:false,make:()=>leafDrift(7642)},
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
    const kind=speciesAt(x,y,pick),ids=index[kind],model=ids[Math.floor(v*ids.length)];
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
  const deep=[['fern',.17],['fern2',.17],['blueberry',.13],['blueberry2',.1],['drift',.14],['drift2',.12],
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
  const leaf=[.50+.12*p,.27+.06*p,.12],track=1-smooth((trackDistance(x,y)-2)/5);
  const target=leaf.map((v,k)=>(v+([.38,.29,.20][k]-v)*track*.6)*light);
  const w=c*.9;
  return colour.map((v,k)=>v+(target[k]-v)*w);
}
