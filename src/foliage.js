import {M} from './materials.js';
import {Cloud,TAU,clamp,random,rgb,shade} from './cloud.js';

// A closed bark shell on a limb. Shorter offset fibres catch light along the
// actual branch, including its underside when seen from the driver's seat.
export function barkGrain(cloud,a,b,radius,rand,base,furrow,sections=6){
  const d=b.map((v,i)=>v-a[i]),length=Math.hypot(...d);
  if(length<.075)return;
  const n=d.map(v=>v/length),h=Math.hypot(n[0],n[1]);
  const u=h>1e-4?[-n[1]/h,n[0]/h,0]:[1,0,0];
  const v=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];
  const p=(t,ang,r)=>a.map((value,i)=>value+d[i]*t+r*(u[i]*Math.cos(ang)+v[i]*Math.sin(ang)));
  const phase=rand(0,TAU);
  for(let k=0;k<sections;k++){
    const angle=phase+TAU*k/sections+rand(-.16,.16);
    for(let j=0;j<3;j++){
      const t=(j+rand(.02,.31))/3,end=Math.min(.99,t+rand(.14,.37));
      const r=radius*(1.92-.24*t),midVisible=k%3===0;
      cloud.stroke(p(t,angle,r),p(end,angle+rand(-.14,.14),r*.95),radius*rand(.16,.27),
        shade(midVisible?furrow:base,rand(.62,.95)),.98,midVisible?104:101,radius*.18);
    }
  }
}

// Keep trunk grain and the smallest split leaves in a contiguous near-only
// range so distant instances never submit them to the GPU. Splats from
// `nearFrom` on are near-only detail as well.
export function treeLods(cloud,coarse,nearFrom=cloud.count){
  const d=cloud.data,near=[],mid=[];
  for(let i=coarse;i<cloud.count;i++){
    const k=15*i,material=d[k+14],minor=Math.min(d[k+3],d[k+4]);
    const close=material!==M.shrubBranch&&(material===101||i>=nearFrom||(material!==104&&minor<.045&&d[k+5]<.052&&i%3!==0));
    if(close&&material!==101&&material!==M.loosePetal)d[k+14]=102;
    (close?near:mid).push(i);
  }
  const staging=new Float32Array((cloud.count-coarse)*15);
  let k=0;
  for(const list of [mid,near])for(const i of list){staging.set(d.subarray(15*i,15*i+15),k);k+=15}
  d.set(staging,coarse*15);
  return {cloud,coarse,medium:coarse+mid.length};
}

// Leaf-bearing twigs retain gaps between neighbours. These anisotropic splats
// follow the growth direction instead of tracing concentric crown outlines.
const oakWood=rgb('6b5c42');
export function leafyTwig(cloud,root,a,len,up,r,leaf,rand,needle=false){
  const tip=[root[0]+len*Math.cos(a),root[1]+len*Math.sin(a),root[2]+up];
  cloud.stroke(root,tip,r* .23,oakWood,.93);
  for(let j=0;j<5;j++){
    const t=(j+rand(.08,.57))/5,bend=a+(j%2?1:-1)*rand(.55,1.02);
    const p=root.map((v,k)=>v+(tip[k]-v)*t);
    const branch=len*(.26+.26*Math.sin(Math.PI*t)),h=up*.20;
    const q=[p[0]+Math.cos(bend)*branch,p[1]+Math.sin(bend)*branch,p[2]+h];
    cloud.stroke(p,q,r*rand(.39,.75),shade(leaf,rand(.81,1.21)),.93,15,r*(needle?.39:.30));
    if(j%2===0)cloud.add(...q,r*1.36,r*.58,r*(needle?.47:.31),shade(leaf,rand(.95,1.28)),bend+.25,.92,8,0,0,15);
  }
}

// look (optional): bark colours {bark, ridge, crease}, five leaf colours `greens`, and
// `stripped`, the colour of a trunk whose bark was harvested (a cork oak's red-brown foot and
// main limbs). Without it the evergreen oak of the Pinar slope.
export function makeEvergreenOak(seed,look={}){
  const cloud=new Cloud(4800),rand=random(seed),stems=[],sprays=[];
  const cork=rgb(look.bark??'655340'),ridge=rgb(look.ridge??'8d785d'),crease=rgb(look.crease??'443d30');
  const green=(look.greens??['3d4934','505f40','62724a','788254','929264']).map(rgb);
  const stripped=look.stripped?rgb(look.stripped):null;
  const at=(p,a,r,z)=>[p[0]+r*Math.cos(a),p[1]+r*Math.sin(a),p[2]+z];
  const branch=(a,b,r)=>{
    // The harvested part of a cork oak: the trunk and the thick foot of its limbs.
    cloud.stroke(a,b,r,stripped&&r>.14&&a[2]<2.2?stripped:cork,.99);
    stems.push([a,b,r]);
  };
  const lean=rand(0,TAU),foot=[0,0,-.12],heel=at(foot,lean,.16,1.30);
  const crotch=at(heel,lean+.54,.31,1.20),height=rand(.88,1.17);
  branch(foot,heel,.29);branch(heel,crotch,.25);
  for(let k=0;k<6;k++){
    const a=lean+k*TAU/6+rand(-.28,.28);
    branch(at(heel,a,.04,-.82),at(foot,a,rand(.48,1.00),.11),rand(.12,.19));
  }
  for(let i=0;i<6;i++){
    const a=lean+i*TAU/6+rand(-.28,.28),level=rand(.28,.99);
    const start=heel.map((v,k)=>v+level*(crotch[k]-v));
    const high=i%3===0,elbow=at(start,a,rand(.41,.89),rand(.72,1.07)*height);
    const turn=a+rand(-.70,.70),fork=at(elbow,turn,high?.63:rand(.9,1.45),(high?1.47:.86)*height);
    branch(start,elbow,rand(.145,.215));branch(elbow,fork,rand(.113,.157));
    for(let j=0;j<3;j++){
      const dir=turn+(j-1)*.84+rand(-.38,.38);
      const knob=at(fork,dir,rand(.50,1.15),rand(.15,.80)*height);
      const twig=at(knob,dir+rand(-.46,.46),rand(.42,.91),rand(.42,.92)*height);
      branch(fork,knob,rand(.061,.098));branch(knob,twig,rand(.033,.059));
      for(let k=0;k<4;k++){
        const bearing=dir+rand(-1.85,1.85),tip=at(twig,bearing,rand(.39,1.0),rand(.19,.81));
        const size=rand(.52,.92),color=green[Math.floor(rand(0,4))];
        cloud.stroke(twig,tip,.029,cork,.98);
        cloud.add(...tip,size*.79,size*.63,size*.51,color,bearing,.85,8,0,0,100);
        sprays.push([tip,bearing,size,color]);
      }
    }
  }
  const coarse=cloud.count;
  for(const [a,b,r] of stems){
    const bare=stripped&&r>.14&&a[2]<2.2;
    barkGrain(cloud,a,b,r,rand,bare?shade(stripped,1.12):ridge,bare?shade(stripped,.72):crease,r>.19?12:r>.09?6:3);
  }
  for(const [p,bearing,size,c] of sprays){
    for(let i=0;i<8;i++){
      const a=bearing+i*2.400+rand(-.68,.68),r=size*rand(.27,1.33);
      const q=at(p,a,r,size*rand(-.43,.68)),n=a+rand(-.60,.60);
      const end=at(q,n,size*rand(.28,.72),size*rand(-.16,.33));
      cloud.stroke(p,q,.021+.015*size,ridge);
      const col=shade(i===0?green[4]:c,rand(.78,1.17));
      // Short oblique tufts give the crown substantial leaf area while keeping
      // the dark branching gaps between neighbouring terminal shoots.
      cloud.stroke(q,end,.113+.067*size,col,.86,15,.063+.037*size);
      for(const side of [-1,1]){
        const tip=at(end,n+side*.77,rand(.12,.28),rand(-.07,.15));
        cloud.stroke(q,tip,.058,shade(col,rand(.86,1.18)),.93,15,.038);
        cloud.add(...tip,.092,.049,.026,shade(col,rand(.95,1.25)),n+side,.95,8,0,0,15);
      }
    }
  }
  return treeLods(cloud,coarse);
}

// ---- Crowns that read as foliage, not as cut-out cards (realism review, item 4) ----
// One generic pass over every finished template that carries leaves:
//  1. leaves gather into clumps around scattered centres, so gaps open between
//     them where the sky shows through;
//  2. leaf splats vary in size, turn and tilt;
//  3. each leaf is darkened by the foliage between it and the sky, measured
//     upwards and outwards through a density grid of the crown: leaves deep
//     inside and underneath are darker and cooler, the sunlit shell warmer;
//  4. close up, a share of the leaves gains a smaller leaf beside it. These are
//     near detail (nearFoliage, drawn within 42 m only) behind the existing levels,
//     so far views cost what they did.
// Templates keep their detail levels; nothing changes while driving.
export const crownMaterials=new Set([15,16,70,71,72,73,100,102]);
export const extraLeafShare=.14;
export function refineCrown(model,seed=1,{clumps=true}={}){
  const cloud=model.cloud,d=cloud.data;
  if(!d||cloud.refined||cloud.count>20000)return 0;
  cloud.refined=true;
  const count=cloud.count,coarse=model.coarse??0,rand=random(seed>>>0);
  const leaves=[];
  for(let i=0;i<count;i++)if(crownMaterials.has(d[15*i+14]))leaves.push(i);
  if(leaves.length<40)return 0;
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const i of leaves)for(let k=0;k<3;k++){
    const r=Math.max(d[15*i+3],d[15*i+4],d[15*i+5]);
    lo[k]=Math.min(lo[k],d[15*i+k]-r);hi[k]=Math.max(hi[k],d[15*i+k]+r);
  }
  const extent=Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]);
  // 1. Clumps: each leaf moves part of the way to the nearest of some jittered centres.
  const clump=Math.min(1.8,Math.max(.45,extent/6.5)),salt=Math.floor(rand(0,1e6));
  const hash=(a,b,c,k)=>{
    let h=Math.imul(a,73856093)^Math.imul(b,19349663)^Math.imul(c,83492791)^Math.imul(k+salt,2654435761);
    h=Math.imul(h^(h>>>15),2246822519);h=Math.imul(h^(h>>>13),3266489917);
    return ((h^(h>>>16))>>>0)/4294967296;
  };
  const centre=(a,b,c)=>[(a+.5+.75*(hash(a,b,c,1)-.5))*clump,(b+.5+.75*(hash(a,b,c,2)-.5))*clump,(c+.5+.75*(hash(a,b,c,3)-.5))*clump];
  // Crowns built of fronds, whorls or blossom clouds keep their own structure.
  if(clumps)for(const i of leaves){
    if(i<coarse)continue;
    const k=15*i,p=[d[k],d[k+1],d[k+2]],cell=p.map(v=>Math.floor(v/clump));
    let best=null,bestD=Infinity,sparse=false;
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){
      const q=centre(cell[0]+a,cell[1]+b,cell[2]+c),dd=(q[0]-p[0])**2+(q[1]-p[1])**2+(q[2]-p[2])**2;
      if(dd<bestD){bestD=dd;best=q;sparse=hash(cell[0]+a,cell[1]+b,cell[2]+c,4)<.2}
    }
    const pull=Math.min(.30,.38*clump/Math.max(1e-6,Math.sqrt(bestD)));
    for(let n=0;n<3;n++)d[k+n]+=(best[n]-p[n])*pull;
    // 2. Varied leaves: size, turn and tilt; a few clumps stay thin.
    const grow=rand(.72,1.26)*(sparse?.62:1);
    d[k+3]*=grow*rand(.88,1.12);d[k+4]*=grow*rand(.88,1.12);d[k+5]*=grow*rand(.88,1.12);
    d[k+9]+=rand(-.45,.45);
    if(Math.min(d[k+3],d[k+4],d[k+5])<.5*Math.max(d[k+3],d[k+4],d[k+5])){d[k+12]+=rand(-.4,.4);d[k+13]+=rand(-.4,.4)}
    if(sparse)d[k+10]*=.85;
  }
  // 3. Light inside the crown: optical depth of the leaves towards the sky and outwards.
  const cell=Math.max(extent/24,.1),size=[0,1,2].map(k=>Math.max(2,Math.ceil((hi[k]-lo[k])/cell)+1));
  const grid=new Float32Array(size[0]*size[1]*size[2]);
  const at=(x,y,z)=>{
    const i=Math.floor((x-lo[0])/cell),j=Math.floor((y-lo[1])/cell),k=Math.floor((z-lo[2])/cell);
    return i<0||j<0||k<0||i>=size[0]||j>=size[1]||k>=size[2]?-1:i+size[0]*(j+size[1]*k);
  };
  for(const i of leaves){
    const k=15*i,sx=d[k+3],sy=d[k+4],sz=d[k+5],reach=Math.max(cell*.5,Math.cbrt(sx*sy*sz));
    const weight=d[k+10]*(i<coarse?.5:1)*Math.min(8*sx*sy*sz/cell**3,40),cells=[];
    const steps=Math.ceil(reach/cell);
    for(let a=-steps;a<=steps;a++)for(let b=-steps;b<=steps;b++)for(let c=-steps;c<=steps;c++){
      if((a*a+b*b+c*c)*cell*cell>reach*reach+1e-9)continue;
      const v=at(d[k]+a*cell,d[k+1]+b*cell,d[k+2]+c*cell);if(v>=0)cells.push(v);
    }
    if(!cells.length){const v=at(d[k],d[k+1],d[k+2]);if(v>=0)cells.push(v)}
    for(const v of cells)grid[v]+=weight/cells.length;
  }
  const turn=rand(0,TAU),rays=[[0,0,1]];
  for(let r=0;r<6;r++){const a=turn+r*TAU/6;rays.push([.82*Math.cos(a),.82*Math.sin(a),.57])}
  const depths=new Float32Array(leaves.length*rays.length);
  leaves.forEach((i,n)=>{
    const k=15*i;
    rays.forEach((ray,r)=>{
      let sum=0;
      for(let t=cell*1.2;;t+=cell*.8){
        const v=at(d[k]+ray[0]*t,d[k+1]+ray[1]*t,d[k+2]+ray[2]*t);
        if(v<0)break;
        sum+=grid[v];
      }
      depths[n*rays.length+r]=sum;
    });
  });
  const sorted=Float32Array.from(depths).sort(),median=Math.max(1e-6,sorted[sorted.length>>1]);
  const fall=.75/median,light=new Float32Array(leaves.length);
  let mean=0;
  leaves.forEach((i,n)=>{
    let t=0;
    for(let r=0;r<rays.length;r++)t+=(r?.6/6:.4)*Math.exp(-fall*depths[n*rays.length+r]);
    light[n]=t;mean+=t;
  });
  mean/=leaves.length;
  // Pale crowns (blossom, autumn gold) stay pale inside: light scatters through them.
  let luma=0;
  for(const i of leaves)luma+=.3*d[15*i+6]+.59*d[15*i+7]+.11*d[15*i+8];
  const depth=luma/leaves.length>.5?.45:1;
  leaves.forEach((i,n)=>{
    const k=15*i,t=light[n];
    // Relative to the crown's mean, so the tree as a whole keeps its brightness.
    let f=1+depth*(Math.min(1.08,Math.max(.42,(.32+.80*t)/(.32+.80*mean)))-1);
    if(i<coarse)f=1+(f-1)*.5;
    const cool=Math.max(0,1-t/Math.max(mean,1e-3)),warm=Math.max(0,t-mean);
    const tint=[1-depth*(.025*cool-.02*warm),1,1+depth*(.03*cool-.03*warm)];
    for(let c=0;c<3;c++)d[k+6+c]=clamp(d[k+6+c]*f*tint[c],.005,.995);
  });
  // 4. Smaller leaves beside a share of the leaves, near detail only. Not beside the thin
  // veils that only close a crown (opacity below .4): a leaf scaled from one would be a disc.
  const eligible=leaves.filter(i=>i>=coarse&&Math.max(d[15*i+3],d[15*i+4])>=.07&&d[15*i+10]>=.4);
  const budget=Math.round(count*extraLeafShare),chance=eligible.length?Math.min(1,budget/eligible.length):0;
  if(model.medium===undefined)model.medium=count;
  // Some templates are plain {data,count} records: append to them the same way.
  const append=(...v)=>{
    const angle=v[7],values=[v[0],v[1],v[2],v[3],v[4],v[5],...v[6],angle,v[8],v[9],v[10],v[11],v[12]];
    if((cloud.count+1)*15>cloud.data.length){const larger=new Float32Array(Math.max(cloud.data.length*2,(cloud.count+64)*15));larger.set(cloud.data);cloud.data=larger}
    cloud.data.set(values,15*cloud.count++);
  };
  let added=0;
  for(const i of eligible){
    if(added>=budget||rand(0,1)>=chance)continue;
    const k=15*i,yaw=d[k+9],c=Math.cos(yaw),s=Math.sin(yaw);
    const u=rand(-.8,.8)*d[k+3],v=rand(-.8,.8)*d[k+4],w=rand(-.6,.4)*d[k+5];
    const small=rand(.30,.48),bright=rand(.9,1.2);
    const colour=[0,1,2].map(n=>clamp(d[k+6+n]*bright*(n===2?.97:1),.005,.995));
    append(d[k]+c*u-s*v,d[k+1]+s*u+c*v,d[k+2]+w,d[k+3]*small,d[k+4]*small*rand(.8,1.2),Math.max(.008,d[k+5]*small*.7),
      colour,yaw+rand(-1.2,1.2),.95,8,rand(-.8,.8),rand(-.8,.8),102);
    added++;
  }
  return added;
}
// Refines every template of a list once; returns how many near leaves were added.
export function* refineTemplates(models,{keepShape=new Set()}={}){
  let added=0;
  for(const [i,m] of models.entries()){added+=refineCrown(m,0x51ed+977*i,{clumps:!keepShape.has(i)});yield}
  return added;
}
