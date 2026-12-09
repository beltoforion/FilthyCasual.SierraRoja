// The plants of the Mediterranean heath (garrigue and maquis) of the Campos de Lavanda, the
// open country's heath biome (wilds.js): low shrub clumps of kermes oak and lentisk, gorse
// and broom in yellow flower, grey rosemary and rockrose; holm oaks and cork oaks with their
// harvested red-brown trunks; and the small plants between them, lavender, thyme, rosemary
// and rockrose in flower. Like wild-flora.js: trees are modelled 10 m tall and scaled by
// their height, shrub clumps and small plants at unit or natural size.
//
// A template lists its far form first (`coarse` splats: one soft mass per bush, all that is
// drawn beyond 175 m), then its body for the middle distance, then the fine twigs, leaves and
// flowers drawn within 42 m (treeLods).
//
// The templates are appended after every other template of the world (world.js), so that
// no other template changes its number: nothing else in the world moves or changes its look.
import {Cloud,TAU,random,rgb,shade} from './cloud.js';
import {makeEvergreenOak,treeLods} from './foliage.js';
import {due} from './engine/steps.js';

const colours=list=>list.map(rgb);
const leafy=15,mass=100;
const polar=(p,a,r,h=0)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+h];

// A patch of scrub: five to nine bushes of one kind within a unit radius, low (a third of a
// unit at most, broom and rosemary a little taller), scaled per instance by its size in metres:
// a patch 2.5 to 6 m across keeps its bushes knee- to chest-high. look: leaf colours, bloom
// colours and the share of leaf tufts in flower, how tall the bushes grow, upright: twiggy,
// rising shoots (broom, rosemary) instead of a dense rounded mound (kermes oak, lentisk).
function shrubPatch(seed,{leaf,bloom=null,flowering=0,tall=.26,upright=false,bushes=[5,9]}){
  const cloud=new Cloud(1400),rand=random(seed),list=[];
  const n=Math.round(rand(bushes[0]-.49,bushes[1]+.49));
  for(let i=0;i<n;i++){
    const a=i*2.4+rand(-.4,.4),d=i?Math.sqrt(i/n)*rand(.55,.85):rand(0,.1),r=rand(.15,.29)*(i?1:1.2),h=tall*rand(.55,1.05)*(1-.35*d);
    list.push({x:Math.cos(a)*d,y:Math.sin(a)*d,r,h});
  }
  // Far: one soft, flattened mass per bush, a little darker than its sunny leaves.
  for(const b of list)cloud.add(b.x,b.y,b.h*.5,b.r*1.05,b.r*.98,b.h*.52,shade(leaf[0],rand(.8,.95)),rand(0,TAU),.92,8,0,0,mass);
  const coarse=cloud.count;
  // Middle: tufts of leaves over each mound, the lit ones on top, a dark core under them.
  for(const b of list){
    cloud.add(b.x,b.y,b.h*.36,b.r*.8,b.r*.76,b.h*.34,shade(leaf[0],.6),rand(0,TAU),.93,8,0,0,mass);
    const tufts=Math.round(12+b.r*60);
    for(let k=0;k<tufts;k++){
      const a=k*2.4+rand(-.3,.3),t=Math.sqrt((k+.5)/tufts),rr=b.r*t*rand(.78,1.02);
      const z=b.h*(upright?rand(.4,1):(.4+.6*Math.sqrt(Math.max(0,1-t*t))))*rand(.9,1.05);
      const flower=bloom&&rand(0,1)<flowering;
      const col=flower?shade(bloom[k%bloom.length],rand(.92,1.08)):shade(leaf[k%leaf.length],rand(.85,1.12)*(z>b.h*.6?1.06:.92));
      const s=b.r*(upright?.13:.17)*rand(.75,1.2)*(flower?.55:1);
      cloud.add(b.x+Math.cos(a)*rr,b.y+Math.sin(a)*rr,z,s,s*.8,Math.min(b.h*.45,upright?s*1.5:s*.8),col,a,.86,8,0,0,leafy);
    }
  }
  // Near: the twigs, single leaves and flowers.
  for(const b of list){
    const twigs=Math.round(8+b.r*36);
    for(let k=0;k<twigs;k++){
      const a=rand(0,TAU),rr=b.r*rand(.1,.95),foot=[b.x+Math.cos(a)*rr*.3,b.y+Math.sin(a)*rr*.3,.005];
      const top=polar([b.x,b.y,0],a,rr,b.h*rand(upright?.6:.35,upright?1.08:.95));
      cloud.stroke(foot,top,.004+.01*b.r,shade(rgb(upright?'5a5636':'4f4232'),rand(.8,1.1)),.95);
      for(let j=0;j<(upright?4:3);j++){
        const p=polar(top,a+rand(-1.2,1.2),b.r*rand(.08,.3),b.h*rand(-.15,.1));
        const flower=bloom&&rand(0,1)<flowering*1.4;
        const c=flower?shade(bloom[j%bloom.length],rand(.95,1.15)):shade(leaf[(k+j)%leaf.length],rand(.9,1.22));
        cloud.add(...p,flower?.011:.014,flower?.011:.008,flower?.009:.005,c,a+j,.95,8,0,0,leafy);
      }
    }
  }
  return treeLods(cloud,coarse);
}

// A small plant at natural size: a cushion of grey-green shoots with flowers at their tips.
// Far: a dense, darker cushion and a few touches of its flowers; near: the shoots.
function cushion(seed,{leaf,bloom,radius,height,shoots=30,flowering=.5}){
  const cloud=new Cloud(240),rand=random(seed);
  cloud.add(0,0,height*.42,radius*.9,radius*.84,height*.45,shade(leaf[0],.72),0,.92);
  for(let i=0;i<3;i++){
    const a=i*TAU/3+rand(-.4,.4);
    cloud.add(Math.cos(a)*radius*.4,Math.sin(a)*radius*.4,height*.78,radius*.3,radius*.27,height*.18,shade(bloom[i%bloom.length],rand(.82,.95)),a,.7);
  }
  const coarse=cloud.count;
  for(let i=0;i<shoots;i++){
    const a=rand(0,TAU),r=radius*Math.sqrt(rand(.02,1)),foot=[Math.cos(a)*r*.5,Math.sin(a)*r*.5,height*.25];
    const tip=polar(foot,a,r*.6,height*rand(.55,1)*(1-.35*r/radius));
    cloud.stroke(foot,tip,.011,shade(leaf[i%leaf.length],rand(.85,1.15)),.92);
    cloud.add(...tip,.018,.018,.026,rand(0,1)<flowering?shade(bloom[i%bloom.length],rand(.9,1.12)):shade(leaf[(i+1)%leaf.length],rand(1,1.2)),a,.95);
  }
  return {cloud,coarse};
}

// An evergreen oak (foliage.js) brought to the 10 m of the open country's trees.
function tenMetres(model){
  const c=model.cloud,d=c.data;
  let top=0;
  for(let i=0;i<c.count;i++)top=Math.max(top,d[15*i+2]+d[15*i+5]);
  const f=10/top;
  for(let i=0;i<c.count;i++){const k=15*i;for(let j=0;j<6;j++)d[k+j]*=f}
  return model;
}
// Holm oak (encina): a dense, dark, grey-green dome on a short grey trunk.
const holm={bark:'5f5a50',ridge:'7c776b',crease:'3b3833',greens:['2c3727','394530','46523a','566043','6b7351']};
// Cork oak (alcornoque): a lighter, more open crown; thick, furrowed pale cork, and where it
// was harvested the trunk and the feet of the limbs are bare and red-brown.
const cork={bark:'8a7659',ridge:'a59072',crease:'5a4a37',greens:['36432d','465638','58693f','6b774b','838a5c'],stripped:'94472a'};

// Appends the templates to a list of models and registers them by name in `index` (the
// open country's templates, world.js wildModels). Returns the names it added.
export function* addHeathFloraSteps(models,index){
  const put=(name,...made)=>{index[name]=made.map(m=>models.push(m)-1)};
  const kermes=colours(['3e4a2c','4b5934','5b6a3c','6c7846']),lentisk=colours(['37452b','465532','56653a']);
  const gorse=colours(['55603a','63703f','4a5533']),yellow=colours(['e8c430','f2d548','dcb424']);
  const rosemary=colours(['5d6a55','6e7b63','7f8a70']),blue=colours(['a8b6dc','b9c3e4','9aa8d2']);
  const cistus=colours(['6f775a','7f8768','8e957a']),white=colours(['f4f1e8','ece6d6','f7e1ea']);
  put('garrigue',
    shrubPatch(9901,{leaf:kermes,tall:.27}),
    shrubPatch(9902,{leaf:lentisk,tall:.3,bushes:[6,9]}),
    shrubPatch(9903,{leaf:gorse,bloom:yellow,flowering:.3,tall:.32,upright:true}),
    shrubPatch(9904,{leaf:rosemary,bloom:blue,flowering:.12,tall:.26,upright:true,bushes:[4,7]}),
    shrubPatch(9905,{leaf:cistus,bloom:white,flowering:.2,tall:.22}));
  if(due())yield;
  put('holmOak',tenMetres(makeEvergreenOak(9911,holm)),tenMetres(makeEvergreenOak(9912,holm)));
  if(due())yield;
  put('corkOak',tenMetres(makeEvergreenOak(9921,cork)),tenMetres(makeEvergreenOak(9922,cork)));
  if(due())yield;
  // Small plants. Lavender (wild-flora.js) grows among them as before.
  const thymeLeaf=colours(['66704f','737d5b','5a6446']),thymeBloom=colours(['c9a3c9','b88dbb','d8b6d6']);
  put('thyme',cushion(9931,{leaf:thymeLeaf,bloom:thymeBloom,radius:.3,height:.2,shoots:34,flowering:.6}),cushion(9932,{leaf:thymeLeaf,bloom:thymeBloom,radius:.25,height:.17,shoots:28,flowering:.6}));
  put('rosemary',cushion(9941,{leaf:rosemary,bloom:blue,radius:.32,height:.6,shoots:34,flowering:.25}));
  put('cistus',cushion(9951,{leaf:cistus,bloom:white,radius:.36,height:.48,shoots:30,flowering:.3}),cushion(9952,{leaf:cistus,bloom:colours(['e3a6c4','d98fb5','eebcd2']),radius:.34,height:.45,shoots:30,flowering:.3}));
  return ['garrigue','holmOak','corkOak','thyme','rosemary','cistus'];
}
