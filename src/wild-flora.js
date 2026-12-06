// Splat templates for the open country: rocks, trees and small plants that the
// renderer instances around the camera. Trees and spires are modelled 10 m
// tall and scaled per instance; rocks and small plants at their natural size.
// A template lists its far silhouette first (`coarse` splats), then the detail
// that is only drawn nearby.
import {Cloud,TAU,random,rgb,shade} from './cloud.js';

const leafy=15;   // crown material: lit by the sun as one rounded mass
const colours=list=>list.map(rgb);
const polar=(p,a,r,h=0)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,p[2]+h];
function template(seed,far,near){
  const cloud=new Cloud(192),rand=random(seed);
  far(cloud,rand);
  const coarse=cloud.count;
  near(cloud,rand);
  return {cloud,coarse};
}
// A bent stem from the ground up; returns its points for attaching limbs.
function stem(cloud,rand,height,width,col,sway=.5,pieces=5){
  const lean=rand(0,TAU),points=[[0,0,-.2]];
  for(let i=1;i<=pieces;i++){
    const t=i/pieces,z=height*t,off=sway*t*t+.12*Math.sin(t*5+lean);
    points.push([Math.cos(lean)*off,Math.sin(lean)*off,z]);
    cloud.stroke(points[i-1],points[i],width*(1.15-.55*t),shade(col,.86+.2*t));
  }
  return points;
}

const rock={
  red:colours(['a85a3c','bd7049','8f4b34','cf8a5e']),
  granite:colours(['8f8d86','a5a299','77766f','b9b5aa']),
  basalt:colours(['4a4947','5d5b58','3b3a39','6d6a63']),
  snow:colours(['7f858a','949a9f','6b7074','a9afb3']),
};
function boulder(seed,palette,snowy=false){
  // A squashed, lumpy ellipsoid: h(a) is its outline, so every facet lies on one body.
  return template(seed,(cloud,rand)=>{
    // A splat is drawn out to almost three times its size, so the core stays well inside the facets.
    cloud.add(0,0,.36,.27,.22,.20,shade(palette[0],.9),rand(0,Math.PI),.99);
    for(let i=0;i<4;i++){
      const a=rand(0,TAU),up=rand(.1,1),r=.36*Math.sqrt(1-up*up*.55),s=.14*rand(.7,1.25);
      cloud.add(Math.cos(a)*r,Math.sin(a)*r*.82,.16+.5*up,s,s*rand(.65,.95),s*rand(.5,.8),
        shade(palette[i%palette.length],.72+.34*up+rand(-.06,.06)),rand(0,Math.PI),.985);
    }
    if(snowy)cloud.add(.02,0,.72,.24,.20,.06,rgb('f2f6f9'),0,.97);
  },(cloud,rand)=>{
    const bulge=[rand(.06,.14),rand(0,TAU),rand(.04,.10),rand(0,TAU)];
    const radius=a=>1+bulge[0]*Math.cos(2*a+bulge[1])+bulge[2]*Math.cos(3*a+bulge[3]);
    // Small flat facets tile the surface; each leans with the rock face under it.
    for(let i=0;i<150;i++){
      const up=(i+.5)/150,a=i*2.39996+rand(-.2,.2),ring=Math.sqrt(1-up*up),r=radius(a);
      const x=.72*r*ring*Math.cos(a),y=.60*r*ring*Math.sin(a),z=.04+.74*up;
      // Outward normal of the ellipsoid, as a ground slope for the facet.
      const nx=x/(.72*.72),ny=y/(.60*.60),nz=Math.max(.18,(z-.04)/(.74*.74)),steep=Math.min(2.6,Math.hypot(nx,ny)/nz);
      const tilt=steep/Math.max(1e-6,Math.hypot(nx,ny)),size=rand(.052,.080)*(.8+.4*ring);
      // Neighbouring facets share their colour, so the stone reads as one body, not as scales.
      const strata=palette[Math.floor(up*2.2+rand(0,.45))%palette.length];
      const light=.62+.44*up+.10*Math.cos(a-.9)+rand(-.03,.03);
      cloud.add(x,y,z,size,size*rand(.7,1),.020,shade(strata,light),a+Math.PI/2,.985,-nx*tilt,-ny*tilt);
    }
    // Cracks and lichen.
    for(let i=0;i<14;i++){
      const up=rand(.15,.9),a=rand(0,TAU),ring=Math.sqrt(1-up*up),r=radius(a)*1.01;
      const p=[.72*r*ring*Math.cos(a),.60*r*ring*Math.sin(a),.04+.74*up];
      cloud.add(...p,rand(.02,.045),rand(.012,.025),.012,i%3?shade(palette[2],.55):rgb(snowy?'e8eef2':'a9a56a'),rand(0,Math.PI),.9);
    }
    if(snowy)for(let i=0;i<14;i++){
      const a=rand(0,TAU),r=rand(.05,.46);
      cloud.add(Math.cos(a)*r*.9,Math.sin(a)*r*.75,.78+rand(-.03,.03)-.45*r*r,.085,.07,.025,rgb('f7fafc'),a,.96);
    }
  });
}
// A low outcrop of bedrock: a few weathered ledges stacked on each other, each
// set back from the one below, with rubble at the foot. Broader than tall.
function outcrop(seed,palette,snowy=false){
  const ledges=[];
  return template(seed,(cloud,rand)=>{
    const lean=rand(0,TAU);
    let z=0,r=rand(1.12,1.28),cx=0,cy=0;
    for(let i=0;i<4;i++){
      const h=rand(.20,.30)*(i?1:1.15);
      ledges.push({z,h,r,cx,cy,squash:rand(.72,.9),turn:rand(0,TAU),
        lobes:[rand(.05,.13),rand(0,TAU),rand(.03,.09),rand(0,TAU)],colour:palette[(i+Math.floor(rand(0,2)))%palette.length]});
      // An opaque core well inside the ledge keeps it solid from afar.
      cloud.add(cx,cy,z+h*.5,r*.34,r*.30,h*.30,shade(ledges[i].colour,.78+.07*i),rand(0,Math.PI),.99);
      z+=h*rand(.82,.96);cx+=Math.cos(lean)*r*rand(.08,.2);cy+=Math.sin(lean)*r*rand(.08,.2);r*=rand(.62,.8);
    }
    if(snowy)cloud.add(ledges[3].cx,ledges[3].cy,z+.02,ledges[3].r*.3,ledges[3].r*.26,.05,rgb('f2f6f9'),0,.97);
  },(cloud,rand)=>{
    for(const [n,ledge] of ledges.entries()){
      const {z,h,r,cx,cy,squash,turn,lobes,colour}=ledge;
      const edge=a=>r*(1+lobes[0]*Math.cos(2*a+lobes[1])+lobes[2]*Math.cos(3*a+lobes[3]));
      const at=(a,k)=>{const e=edge(a)*k,x=Math.cos(a)*e,y=Math.sin(a)*e*squash;return [cx+x*Math.cos(turn)-y*Math.sin(turn),cy+x*Math.sin(turn)+y*Math.cos(turn)]};
      // The weathered face: two courses of facets, leaning back a little.
      const count=Math.round(22*r+5);
      for(let i=0;i<count;i++)for(let course=0;course<2;course++){
        const a=(i+.5*course+rand(-.2,.2))*TAU/count,[x,y]=at(a,1-.05*course),out=a+turn;
        const light=.60+.20*course+.16*Math.cos(out-.9)+rand(-.07,.07);
        cloud.add(x,y,z+h*(.27+.46*course),TAU*r/count*.42,h*.22,.022,shade(course&&rand(0,1)<.3?palette[(n+2)%palette.length]:colour,light),out+Math.PI/2,.985,
          -Math.cos(out)*2.4,-Math.sin(out)*2.4);
      }
      // The top of the ledge, where the next one does not cover it.
      const tops=Math.round(13*r*r+3);
      for(let i=0;i<tops;i++){
        const [x,y]=at(i*2.39996,Math.sqrt((i+.5)/tops)*.88),size=r*rand(.13,.19);
        cloud.add(x,y,z+h*.97,size,size*rand(.7,1),.02,snowy?rgb(i%3?'f4f7fa':'e3eaf0'):shade(colour,.98+rand(-.08,.1)),rand(0,Math.PI),.985);
      }
    }
    // Rubble that has broken off.
    for(let i=0;i<9;i++){
      const a=rand(0,TAU),d=ledges[0].r*rand(.95,1.25),size=rand(.05,.11);
      cloud.add(Math.cos(a)*d,Math.sin(a)*d*.85,size*.7,size,size*rand(.7,1),size*.7,shade(palette[i%palette.length],rand(.7,1)),rand(0,Math.PI),.98);
    }
  });
}
function saguaro(seed){
  const green=rgb('55683f'),rib=rgb('7a8a58');
  return template(seed,(cloud,rand)=>{
    cloud.arms=[];
    for(let z=.3;z<9.7;z+=.85)cloud.add(0,0,z,.52,.52,.66,shade(green,.86+.02*z));
    cloud.add(0,0,9.75,.44,.44,.36,shade(green,1.08));
    const arms=1+Math.floor(rand(0,2.6));
    for(let k=0;k<arms;k++){
      const a=rand(0,TAU),z=rand(3.2,5.6),out=rand(1.3,1.9),top=z+rand(2.2,3.6);
      for(let t=.25;t<=1;t+=.25)cloud.add(Math.cos(a)*out*t,Math.sin(a)*out*t,z+.25*t*t,.36,.36,.34,shade(green,.9));
      for(let h=z+.5;h<top;h+=.62)cloud.add(Math.cos(a)*out,Math.sin(a)*out,h,.36,.36,.48,shade(green,.9+.03*(h-z)));
      cloud.arms.push([a,out,z,top]);
    }
  },(cloud,rand)=>{
    for(let k=0;k<9;k++){
      const a=k*TAU/9;
      for(let z=.8;z<9.4;z+=2.2)cloud.add(Math.cos(a)*.50,Math.sin(a)*.50,z+1,.035,.07,.98,shade(rib,rand(.85,1.1)),a,.93);
    }
    for(const [a,out,z,top] of cloud.arms)for(let k=0;k<5;k++){
      const b=k*TAU/5;
      cloud.add(Math.cos(a)*out+Math.cos(b)*.34,Math.sin(a)*out+Math.sin(b)*.34,(z+top)*.5+.3,.03,.05,(top-z)*.42,rib,b,.92);
    }
    for(let i=0;i<4;i++){const a=rand(0,TAU);cloud.add(Math.cos(a)*.25,Math.sin(a)*.25,10.05,.13,.13,.09,rgb('f4efdc'))}
  });
}
function deadTree(seed){
  const wood=rgb('9a9184'),dark=rgb('6f675c');
  return template(seed,(cloud,rand)=>{
    const points=stem(cloud,rand,6.4,.30,wood,1.3);
    cloud.limbs=[];
    for(let i=0;i<5;i++){
      const from=points[2+i%4],a=rand(0,TAU),end=polar(from,a,rand(1.4,2.6),rand(.9,2.4));
      cloud.stroke(from,end,.12,shade(wood,rand(.82,1.05)));cloud.limbs.push([end,a]);
    }
  },(cloud,rand)=>{
    for(const [end,a] of cloud.limbs)for(let k=0;k<4;k++){
      const tip=polar(end,a+rand(-1.1,1.1),rand(.5,1.3),rand(.1,1.1));
      cloud.stroke(end,tip,.045,shade(dark,rand(.85,1.15)));
    }
  });
}
function acacia(seed){
  const bark=rgb('6a5645'),leaf=colours(['5d6b34','6f7a3a','85873f','4f5c2e']);
  return template(seed,(cloud,rand)=>{
    const points=stem(cloud,rand,5.4,.36,bark,1.6,4),fork=points.at(-1);
    cloud.pads=[];
    for(let i=0;i<5;i++){
      const a=i*TAU/5+rand(-.35,.35),end=polar(fork,a,rand(2.6,4.3),rand(2.3,3.1));
      cloud.stroke(fork,end,.17,shade(bark,.92));
      cloud.pads.push(end);
      cloud.add(end[0],end[1],end[2]+.25,rand(1.7,2.4),rand(1.5,2.1),.34,shade(leaf[i%4],rand(.9,1.08)),a,.86,8,0,0,leafy);
    }
    cloud.add(fork[0],fork[1],fork[2]+3.1,2.5,2.3,.36,leaf[1],0,.84,8,0,0,leafy);
  },(cloud,rand)=>{
    for(const pad of cloud.pads)for(let k=0;k<9;k++){
      const p=polar(pad,rand(0,TAU),rand(.4,2.3),rand(-.25,.45));
      cloud.add(...p,rand(.34,.62),rand(.3,.5),.11,shade(leaf[k%4],rand(.84,1.16)),rand(0,TAU),.88,8,0,0,leafy);
    }
  });
}
// Slender white trunk under an airy crown of single leaves.
function birch(seed,foliage){
  const white=rgb('e6e1d3'),mark=rgb('3c3832');
  return template(seed,(cloud,rand)=>{
    cloud.trunk=stem(cloud,rand,7.6,.19,white,.7,6);
    const top=cloud.trunk.at(-1);cloud.top=top;
    for(let i=0;i<11;i++){
      const a=rand(0,TAU),up=rand(-2.6,2.0),r=rand(.3,1.9)*(1-.22*Math.abs(up));
      cloud.add(top[0]+Math.cos(a)*r,top[1]+Math.sin(a)*r,top[2]-.6+up,rand(.75,1.15),rand(.7,1.0),rand(.7,1.05),
        shade(foliage[i%foliage.length],rand(.88,1.1)),a,.66,8,0,0,leafy);
    }
  },(cloud,rand)=>{
    const top=cloud.top;
    for(let i=0;i<84;i++){
      const a=rand(0,TAU),up=rand(-3.3,2.6),r=rand(.2,2.5)*(1-.2*Math.abs(up));
      cloud.add(top[0]+Math.cos(a)*r,top[1]+Math.sin(a)*r,top[2]-.6+up,rand(.17,.33),rand(.13,.26),rand(.10,.20),
        shade(foliage[i%foliage.length],rand(.82,1.2)),a,.93,8,0,0,leafy);
    }
    for(let i=1;i<cloud.trunk.length;i++){
      const p=cloud.trunk[i],a=rand(0,TAU);
      cloud.add(p[0]+Math.cos(a)*.13,p[1]+Math.sin(a)*.13,p[2]-rand(.2,.9),.10,.03,.035,mark,a+1.57,.95);
      cloud.stroke(p,polar(p,rand(0,TAU),rand(.8,1.6),rand(.5,1.2)),.035,shade(mark,1.5));
    }
    for(let i=0;i<10;i++){
      const a=rand(0,TAU),r=rand(.5,3.4);
      cloud.add(Math.cos(a)*r,Math.sin(a)*r,.04,.17,.13,.02,shade(foliage[i%foliage.length],rand(.8,1.05)),a,.9);
    }
  });
}
function cherry(seed,petals){
  const bark=rgb('4b3a33');
  return template(seed,(cloud,rand)=>{
    const points=stem(cloud,rand,3.0,.34,bark,.5,3),fork=points.at(-1);
    cloud.crown=[fork[0],fork[1],fork[2]+3.3];
    for(let i=0;i<5;i++){
      const a=i*TAU/5+rand(-.3,.3),end=polar(fork,a,rand(1.8,2.9),rand(1.6,3.0));
      cloud.stroke(fork,end,.15,bark);
    }
    for(let i=0;i<13;i++){
      const a=rand(0,TAU),up=rand(-1.5,1.9),r=rand(.4,3.0)*(1-.2*Math.abs(up));
      cloud.add(cloud.crown[0]+Math.cos(a)*r,cloud.crown[1]+Math.sin(a)*r,cloud.crown[2]+up,rand(1.0,1.5),rand(.95,1.35),rand(.8,1.1),
        shade(petals[i%petals.length],rand(.92,1.06)),a,.72,8,0,0,leafy);
    }
  },(cloud,rand)=>{
    for(let i=0;i<96;i++){
      const a=rand(0,TAU),up=rand(-2.2,2.5),r=rand(1.2,3.9)*(1-.19*Math.abs(up));
      cloud.add(cloud.crown[0]+Math.cos(a)*r,cloud.crown[1]+Math.sin(a)*r,cloud.crown[2]+up,rand(.17,.34),rand(.15,.28),rand(.13,.24),
        shade(petals[i%petals.length],rand(.9,1.1)),a,.94,8,0,0,leafy);
    }
    // Fallen petals around the trunk.
    for(let i=0;i<18;i++){
      const a=rand(0,TAU),r=rand(.6,4.6);
      cloud.add(Math.cos(a)*r,Math.sin(a)*r,.035,rand(.12,.24),rand(.10,.19),.018,shade(petals[i%petals.length],rand(.9,1.05)),a,.9);
    }
  });
}
function snowFir(seed){
  const needle=colours(['2f4a3a','39563f','274034']),snow=rgb('f1f5f8'),bark=rgb('4d4037');
  return template(seed,(cloud,rand)=>{
    cloud.stroke([0,0,-.2],[0,0,9.2],.2,bark);
    cloud.turn=rand(0,TAU);
    for(let k=0;k<8;k++){
      const z=1.5+k*1.03,r=2.75*(1-k/8.6);
      cloud.add(0,0,z,r,r*.94,.50,shade(needle[k%3],rand(.9,1.08)),cloud.turn+k,.95,8,0,0,leafy);
      cloud.add(.05*r,0,z+.36,r*.78,r*.72,.15,snow,cloud.turn+k,.93);
    }
    cloud.add(0,0,9.75,.20,.20,.62,needle[0],0,.97,8,0,0,leafy);
  },(cloud,rand)=>{
    for(let k=0;k<8;k++){
      const z=1.5+k*1.03,r=2.75*(1-k/8.6);
      for(let j=0;j<6;j++){
        const a=cloud.turn+j*TAU/6+k*.5,p=[Math.cos(a)*r*.95,Math.sin(a)*r*.95,z-.22];
        cloud.add(...p,r*.30,.19,.15,shade(needle[(j+k)%3],rand(.84,1.12)),a,.95,8,-.3*Math.cos(a),-.3*Math.sin(a),leafy);
        cloud.add(p[0]*.86,p[1]*.86,z+.10,r*.24,.16,.06,snow,a,.94);
      }
    }
  });
}
function cypress(seed){
  const green=colours(['2c3f2b','3a5234','4a6238','24352a']);
  const girth=z=>1.05*Math.sin(Math.PI*Math.pow(Math.min(1,z/10.2),.62))+.12;
  return template(seed,(cloud,rand)=>{
    for(let z=.7;z<10;z+=1.02){
      const r=girth(z);
      cloud.add(0,0,z,r,r,.80,shade(green[Math.floor(z)%4],rand(.92,1.06)),0,.96,8,0,0,leafy);
    }
  },(cloud,rand)=>{
    for(let i=0;i<60;i++){
      const z=rand(.4,9.8),a=rand(0,TAU),r=girth(z)*.96;
      cloud.add(Math.cos(a)*r,Math.sin(a)*r,z,.07,.15,rand(.3,.55),shade(green[i%4],rand(.82,1.25)),a,.95,8,0,0,leafy);
    }
  });
}
function termiteMound(seed){
  const clay=colours(['b0764a','9c6540','c48a5c']);
  return template(seed,(cloud,rand)=>{
    for(let z=.6;z<9.4;z+=1.5){
      const r=2.3*(1-z/11.5);
      cloud.add(rand(-.2,.2),rand(-.2,.2),z,r,r*.88,1.0,shade(clay[Math.floor(z)%3],rand(.9,1.05)),rand(0,3),.99);
    }
  },(cloud,rand)=>{
    for(let i=0;i<22;i++){
      const z=rand(.3,8.6),a=rand(0,TAU),r=2.3*(1-z/11.5);
      cloud.add(Math.cos(a)*r,Math.sin(a)*r*.9,z,.55,.42,rand(.6,1.1),shade(clay[i%3],rand(.78,1.12)),a,.98);
    }
  });
}
function menhir(seed){
  const stone=colours(['8d8f8a','7b7d78','9d9e97']),moss=rgb('5d6b3d'),lichen=rgb('c9c27a');
  return template(seed,(cloud,rand)=>{
    cloud.turn=rand(0,TAU);
    for(let z=.6;z<9.6;z+=1.25){
      const w=1.55*(1-.045*z)*(1+.08*Math.sin(z*1.9+cloud.turn));
      cloud.add(.06*Math.sin(z),0,z,w,w*.52,.86,shade(stone[Math.floor(z*.8)%3],rand(.9,1.06)),cloud.turn,.99);
    }
  },(cloud,rand)=>{
    for(let i=0;i<14;i++){
      const z=rand(.2,9.4),side=rand(0,1)<.5?-1:1,u=rand(-1.1,1.1);
      const c=Math.cos(cloud.turn),s=Math.sin(cloud.turn);
      cloud.add(c*u-s*side*.72,s*u+c*side*.72,z,.26,.07,.3,z<2.4?moss:rand(0,1)<.5?lichen:shade(stone[i%3],.78),cloud.turn,.95);
    }
    for(let i=0;i<8;i++){const a=rand(0,TAU),r=rand(1.2,2.2);cloud.add(Math.cos(a)*r,Math.sin(a)*r,.12,.3,.24,.12,moss,a,.9)}
  });
}

// Small plants (natural size).
function dryShrub(seed,palette){
  return template(seed,(cloud,rand)=>{
    for(let i=0;i<4;i++){
      const a=rand(0,TAU),r=rand(0,.28);
      cloud.add(Math.cos(a)*r,Math.sin(a)*r,.30+rand(0,.2),.28,.24,.20,shade(palette[i%palette.length],rand(.82,1.05)),a,.72);
    }
  },(cloud,rand)=>{
    for(let i=0;i<24;i++){
      const a=rand(0,TAU),tip=[Math.cos(a)*rand(.2,.62),Math.sin(a)*rand(.2,.62),rand(.25,.8)];
      cloud.stroke([0,0,.02],tip,.016,shade(palette[(i+1)%palette.length],rand(.7,1.1)),.93);
      if(i%2)cloud.add(...tip,.07,.05,.045,shade(palette[i%palette.length],rand(.9,1.2)),a,.92);
    }
  });
}
function tallGrass(seed,palette){
  return template(seed,(cloud,rand)=>{
    for(let i=0;i<3;i++){
      const a=rand(0,TAU);
      cloud.add(Math.cos(a)*.14,Math.sin(a)*.14,.42,.17,.14,.38,shade(palette[i%palette.length],rand(.9,1.05)),a,.6);
    }
  },(cloud,rand)=>{
    for(let i=0;i<30;i++){
      const a=rand(0,TAU),lean=rand(.08,.5),h=rand(.55,1.15),foot=[Math.cos(a)*rand(0,.12),Math.sin(a)*rand(0,.12),0];
      const tip=polar(foot,a,lean,h);
      cloud.stroke(foot,tip,.011,shade(palette[i%palette.length],rand(.85,1.15)),.95);
      if(i%3===0)cloud.add(...tip,.03,.03,.07,shade(palette[1],1.18),a,.93);
    }
  });
}
function lavender(seed){
  const leaf=rgb('7d8a72'),bloom=colours(['7b5fb0','8f73c9','6a4fa0','9c84d4']);
  return template(seed,(cloud,rand)=>{
    cloud.add(0,0,.20,.36,.34,.19,leaf,0,.9);
    for(let i=0;i<4;i++){
      const a=i*TAU/4+rand(-.3,.3);
      cloud.add(Math.cos(a)*.17,Math.sin(a)*.17,.46,.21,.19,.13,shade(bloom[i%4],rand(.92,1.08)),a,.82);
    }
  },(cloud,rand)=>{
    for(let i=0;i<30;i++){
      const a=rand(0,TAU),r=rand(.03,.33),foot=[Math.cos(a)*r,Math.sin(a)*r,.28],tip=polar(foot,a,.07+r*.3,rand(.22,.36));
      cloud.stroke(foot,tip,.012,leaf,.9);
      cloud.add(...tip,.022,.022,.06,shade(bloom[i%4],rand(.88,1.15)),a,.95);
    }
  });
}
function flowers(seed,petal){
  const stalk=rgb('5f7a3c');
  return template(seed,(cloud,rand)=>{
    cloud.heads=[];
    for(let i=0;i<14;i++){
      const a=rand(0,TAU),r=rand(.05,.9),h=rand(.22,.48);
      cloud.heads.push([Math.cos(a)*r,Math.sin(a)*r,h]);
      if(i<6)cloud.add(Math.cos(a)*r,Math.sin(a)*r,h,.085,.085,.05,shade(petal[i%petal.length],rand(.92,1.08)),a,.9);
    }
  },(cloud,rand)=>{
    cloud.heads.forEach((p,i)=>{
      cloud.stroke([p[0],p[1],0],p,.008,stalk,.92);
      if(i>=6)cloud.add(...p,.055,.055,.03,shade(petal[i%petal.length],rand(.9,1.12)),0,.95);
      cloud.add(p[0],p[1],p[2]+.012,.018,.018,.014,rgb('3a2f1e'),0,.9);
    });
  });
}
function fern(seed){
  const green=colours(['3f6a34','4f7d3c','5e8a45']);
  return template(seed,(cloud,rand)=>{
    for(let i=0;i<4;i++){
      const a=i*TAU/4+rand(-.4,.4);
      cloud.add(Math.cos(a)*.3,Math.sin(a)*.3,.28,.30,.13,.07,shade(green[i%3],rand(.9,1.06)),a,.84,8,-.5*Math.cos(a),-.5*Math.sin(a));
    }
  },(cloud,rand)=>{
    for(let i=0;i<9;i++){
      const a=i*TAU/9+rand(-.2,.2);
      let p=[0,0,.03];
      for(let k=1;k<=4;k++){
        const t=k/4,next=[Math.cos(a)*.75*t,Math.sin(a)*.75*t,.03+.5*Math.sin(t*2.4)];
        cloud.stroke(p,next,.07*(1.1-t),shade(green[(i+k)%3],rand(.86,1.14)),.93,0,.018);
        p=next;
      }
    }
  });
}
// A fairy-tale cluster of red caps for the autumn woods.
function mushrooms(seed){
  const cap=rgb('c5281c'),stemCol=rgb('efe6d2'),dot=rgb('fbf7ee');
  return template(seed,(cloud,rand)=>{
    cloud.caps=[];
    for(let i=0;i<3;i++){
      const a=rand(0,TAU),r=i?rand(.2,.45):0,h=rand(.18,.34)*(i?.75:1.25),w=h*rand(.55,.75);
      const x=Math.cos(a)*r,y=Math.sin(a)*r;
      cloud.stroke([x,y,0],[x,y,h],h*.16,stemCol);
      cloud.add(x,y,h+w*.2,w,w,w*.42,shade(cap,rand(.9,1.1)),0,.98);
      cloud.caps.push([x,y,h+w*.2,w]);
    }
  },(cloud,rand)=>{
    for(const [x,y,z,w] of cloud.caps)for(let k=0;k<7;k++){
      const a=k*TAU/7+rand(-.3,.3),r=w*rand(.2,.85);
      cloud.add(x+Math.cos(a)*r,y+Math.sin(a)*r,z+w*.36*(1-(r/w)**2),w*.11,w*.11,w*.05,dot,0,.97);
    }
  });
}

// Appends the templates to a list of models and returns, per name, the
// indices they got there.
export function addWildFlora(models){
  const index={},put=(name,...made)=>{index[name]=made.map(m=>models.push(m)-1)};
  const autumnGold=colours(['d9a82f','e8c04a','c98a22','f0d066']),autumnFlame=colours(['c8502a','dd7a2c','a83c26','e89a3a']);
  const sage=colours(['777650','8a8862','b49d68']),straw=colours(['d6b45a','c79d42','e3c877']),dune=colours(['9aa26a','b7b47c','c9c08a']);
  put('boulderRed',boulder(8101,rock.red),boulder(8102,rock.red));
  put('boulderGranite',boulder(8111,rock.granite),boulder(8112,rock.granite));
  put('boulderBasalt',boulder(8121,rock.basalt));
  put('boulderSnow',boulder(8131,rock.snow,true),boulder(8132,rock.snow,true));
  put('outcropRed',outcrop(8201,rock.red),outcrop(8202,rock.red),outcrop(8203,rock.red));
  put('outcropGranite',outcrop(8211,rock.granite),outcrop(8212,rock.granite));
  put('outcropSnow',outcrop(8221,rock.snow,true));
  put('saguaro',saguaro(8301),saguaro(8302),saguaro(8303));
  put('deadTree',deadTree(8401),deadTree(8402));
  put('acacia',acacia(8501),acacia(8502));
  put('birchGold',birch(8601,autumnGold),birch(8602,autumnGold));
  put('birchFlame',birch(8611,autumnFlame),birch(8612,autumnFlame));
  put('cherry',cherry(8701,colours(['f2b9c8','f7d3dc','e79ab3'])),cherry(8702,colours(['fbe6ec','f6cdd8','ffffff'])));
  put('snowFir',snowFir(8801),snowFir(8802));
  put('cypress',cypress(8901),cypress(8902));
  put('termite',termiteMound(9001));
  put('menhir',menhir(9101),menhir(9102),menhir(9103));
  put('dryShrub',dryShrub(9301,sage),dryShrub(9302,sage));
  put('goldGrass',tallGrass(9401,straw),tallGrass(9402,straw));
  put('duneGrass',tallGrass(9411,dune));
  put('lavender',lavender(9501),lavender(9502));
  put('poppies',flowers(9601,colours(['d8362a','e04a2f','c22a24'])));
  put('daisies',flowers(9611,colours(['f6f2e4','f3d24a','ffffff'])));
  put('bluebells',flowers(9621,colours(['5a6fd0','7a8ae0','4a58b8'])));
  put('fern',fern(9701),fern(9702));
  put('mushrooms',mushrooms(9801));
  for(const made of Object.values(index))for(const i of made){
    const c=models[i].cloud;
    for(const key of Object.keys(c))if(key!=='data'&&key!=='count')delete c[key];
  }
  return index;
}
