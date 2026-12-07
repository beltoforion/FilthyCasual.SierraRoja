// Splat templates for the open country: rocks, trees and small plants that the
// renderer instances around the camera. Trees and spires are modelled 10 m
// tall and scaled per instance; rocks and small plants at their natural size.
// A template lists its far silhouette first (`coarse` splats), then the detail
// that is only drawn nearby.
import {Cloud,TAU,random,rgb,shade} from './cloud.js';
import {barkGrain,treeLods} from './foliage.js';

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
// Saguaro: a ribbed column with arms that turn upwards. `arms` is how many it
// has grown (0 for a young spear); a few carry white blossom or red fruit on top.
function saguaro(seed,arms,bloom=0){
  const skin=colours(['4e6a3b','587343','47613a']),rib=rgb('6d8550'),groove=rgb('2f4128');
  const areole=rgb('d8cfb2'),flower=rgb('f6f1de'),fruit=rgb('b8403a');
  return template(seed,(cloud,rand)=>{
    const height=rand(8.8,9.8),lean=rand(0,TAU),bend=rand(0,.35);
    // The column as a polyline, slightly leaning and narrowing towards the crown.
    const column=[];
    for(let i=0;i<=12;i++){const t=i/12;column.push([Math.cos(lean)*bend*t*t,Math.sin(lean)*bend*t*t,-.15+height*t,.50*(1-.18*t*t)])}
    cloud.parts=[column];
    for(let i=0;i<arms;i++){
      const a=i*TAU/arms+rand(-.5,.5),z=rand(2.6,5.4)+i*.35,out=rand(.85,1.45),rise=rand(1.6,3.8),r=rand(.30,.38);
      const droop=rand(0,1)<.12,arm=[];
      for(let k=0;k<=8;k++){
        const t=k/8,elbow=Math.min(1,t*2.4),upward=Math.max(0,t-.32)/.68;
        const reach=.42+out*Math.sin(elbow*Math.PI/2),h=droop?z+.9*elbow-rise*.5*upward*upward:z+.35*elbow+rise*upward;
        arm.push([Math.cos(a)*reach,Math.sin(a)*reach,h,r*(1-.12*t)]);
      }
      cloud.parts.push(arm);
    }
    for(const part of cloud.parts)for(let k=0;k<part.length;k+=2){
      const [x,y,z,r]=part[k];
      cloud.add(x,y,z,r,r,part===column?.62:.40,shade(skin[k%3],.82+.03*k),0,.99);
    }
  },(cloud,rand)=>{
    // Ribs on every part: pleats lit on the sun side, dark grooves between them,
    // and a row of pale spine cushions along each crest.
    for(const part of cloud.parts){
      const ribs=part===cloud.parts[0]?14:7;
      for(let j=0;j<ribs;j++){
        const a=j*TAU/ribs,light=.80+.24*Math.cos(a-2.3);
        for(let k=0;k<part.length-1;k+=2){
          const [x0,y0,z0,r0]=part[k],[x1,y1,z1,r1]=part[Math.min(k+2,part.length-1)];
          const p0=[x0+Math.cos(a)*r0,y0+Math.sin(a)*r0,z0],p1=[x1+Math.cos(a)*r1,y1+Math.sin(a)*r1,z1];
          cloud.stroke(p0,p1,.055,shade(rib,light*rand(.94,1.06)),.97,0,.05);
          const g=a+Math.PI/ribs,q0=[x0+Math.cos(g)*r0*.9,y0+Math.sin(g)*r0*.9,z0],q1=[x1+Math.cos(g)*r1*.9,y1+Math.sin(g)*r1*.9,z1];
          if(k%4===0)cloud.stroke(q0,q1,.03,shade(groove,light),.9,0,.03);
          for(let n=0;n<1;n++){
            const t=.5,x=x0+(x1-x0)*t+Math.cos(a)*(r0*1.04),y=y0+(y1-y0)*t+Math.sin(a)*(r0*1.04);
            cloud.add(x,y,z0+(z1-z0)*t,.024,.024,.03,shade(areole,rand(.8,1.05)),a,.9);
          }
        }
      }
      // The growing tip: woolly and pale, in season with blossom or fruit.
      const [x,y,z,r]=part.at(-1);
      cloud.add(x,y,z+.12,r*.8,r*.8,.14,shade(rgb('8d9a6a'),1.05),0,.95);
      if(bloom)for(let n=0;n<3;n++){
        const a=rand(0,TAU),d=r*rand(.2,.7);
        cloud.add(x+Math.cos(a)*d,y+Math.sin(a)*d,z+.22,.09,.09,.06,bloom>1?fruit:flower,a,.95);
      }
    }
    // Woody scars low on old plants.
    for(let i=0;i<6;i++){
      const a=rand(0,TAU);
      cloud.add(Math.cos(a)*.5,Math.sin(a)*.5,rand(.1,1.2),.12,.04,rand(.15,.35),shade(rgb('8a7a5a'),rand(.8,1.1)),a+1.57,.9);
    }
  });
}
// Barrel cactus, modelled 1 m tall: a squat ribbed drum, hooked red spines,
// a crown of yellow flowers or fruit. A splat reaches about three times its
// size, so sizes here are a third of the visible extent.
function barrel(seed){
  const skin=rgb('5d7340'),spine=colours(['c0583a','d48a4a','b8443a']),crown=colours(['f0c23a','e6a83a','d9802f']);
  return template(seed,(cloud,rand)=>{
    cloud.add(0,0,.36,.12,.12,.13,shade(skin,.85),0,.99);
    cloud.add(0,0,.62,.09,.09,.06,shade(skin,1.0),0,.99);
  },(cloud,rand)=>{
    const ribs=18,profile=t=>.33*Math.sin(Math.PI*(.12+.80*t))+.02;
    for(let j=0;j<ribs;j++){
      const a=j*TAU/ribs,light=.78+.26*Math.cos(a-2.3);
      for(let k=0;k<5;k++){
        const t0=k/5,t1=(k+1)/5,r0=profile(t0),r1=profile(t1);
        cloud.stroke([Math.cos(a)*r0,Math.sin(a)*r0,.80*t0],[Math.cos(a)*r1,Math.sin(a)*r1,.80*t1],.022,shade(skin,light),.97,0,.02);
        const r=(r0+r1)/2,z=.80*(t0+t1)/2,tip=[Math.cos(a)*(r+.07),Math.sin(a)*(r+.07),z-.02];
        cloud.stroke([Math.cos(a)*r,Math.sin(a)*r,z],tip,.005,spine[(j+k)%3],.95);
      }
    }
    for(let i=0;i<9;i++){
      const a=rand(0,TAU),d=rand(.03,.13);
      cloud.add(Math.cos(a)*d,Math.sin(a)*d,.82,.022,.022,.016,crown[i%3],a,.95);
    }
  });
}
// Prickly pear, modelled 1 m tall: flat pads growing from pads, with tufts of
// spines, magenta fruit along the upper rims and the odd yellow flower.
function pricklyPear(seed){
  const pad=colours(['6a8a4a','7a9a55','5c7c42']),tuft=rgb('e2d8b0'),fruit=rgb('a8265a'),flower=rgb('f2d24a');
  return template(seed,(cloud,rand)=>{
    cloud.pads=[];
    // A pad is an oval of half width w and half height h, standing on (x,y,z).
    const grow=(x,y,z,a,level)=>{
      const w=rand(.08,.11)*(1-.1*level),h=w*rand(1.3,1.6),tilt=(rand(0,1)<.5?-1:1)*rand(.25,.95)*(level?1:.5);
      const cx=x+Math.cos(a)*Math.sin(tilt)*h,cy=y+Math.sin(a)*Math.sin(tilt)*h,cz=z+Math.cos(tilt)*h;
      cloud.pads.push([cx,cy,cz,w,h,a,tilt]);
      if(level<2)for(let n=0;n<1+Math.floor(rand(0,2.6));n++){
        const along=rand(-.8,.8);
        grow(cx+Math.cos(a)*(Math.sin(tilt)*h*.9+along*w),cy+Math.sin(a)*(Math.sin(tilt)*h*.9+along*w),cz+Math.cos(tilt)*h*.85,a+rand(-1.1,1.1),level+1);
      }
    };
    for(let n=0;n<3+Math.floor(rand(0,2));n++)grow(rand(-.22,.22),rand(-.22,.22),0,rand(0,TAU),0);
    for(const [x,y,z,w,h,a,tilt] of cloud.pads){
      // The pad leans in its own plane: a tilt along its width direction.
      const sx=Math.cos(a)*Math.tan(tilt)*.6,sy=Math.sin(a)*Math.tan(tilt)*.6;
      cloud.add(x,y,z,w*.42,.012,h*.42,shade(pad[Math.floor(z*9)%3],.80+.25*z),a,.99,8,sx,sy);
    }
  },(cloud,rand)=>{
    for(const [x,y,z,w,h,a] of cloud.pads){
      for(let n=0;n<6;n++){
        const u=rand(-.7,.7),v=rand(-.75,.75),side=n%2?1:-1;
        const px=x+Math.cos(a)*u*w-Math.sin(a)*.015*side,py=y+Math.sin(a)*u*w+Math.cos(a)*.015*side;
        cloud.add(px,py,z+v*h*Math.sqrt(1-u*u),.008,.008,.008,tuft,a,.9);
      }
      if(z>.25&&rand(0,1)<.4)for(let n=0;n<3;n++){
        const u=(n-1)*.55;
        cloud.add(x+Math.cos(a)*u*w,y+Math.sin(a)*u*w,z+h*.95*Math.sqrt(1-u*u*.8),.014,.012,.02,rand(0,1)<.9?fruit:flower,a,.95);
      }
    }
  });
}
// Teddy-bear cholla, modelled 1 m tall: a dark stem under short jointed arms
// whose dense pale spines catch the light like fur.
function cholla(seed){
  const dead=rgb('3c342c'),joint=rgb('b9b27a'),glow=colours(['e8ddb0','f0e6c0','d8c890']);
  return template(seed,(cloud,rand)=>{
    cloud.stroke([0,0,-.05],[0,0,.5],.035,dead);
    cloud.joints=[];
    for(let i=0;i<7+Math.floor(rand(0,5));i++){
      let p=[rand(-.02,.02),rand(-.02,.02),rand(.32,.52)],a=rand(0,TAU);
      for(let k=0;k<3;k++){
        const q=polar(p,a+rand(-.6,.6),rand(.05,.11),rand(.07,.12));
        cloud.joints.push([p,q]);p=q;
      }
    }
    for(const [p,q] of cloud.joints)cloud.stroke(p,q,.024,shade(joint,rand(.92,1.1)),.97,0,.024);
  },(cloud,rand)=>{
    for(const [p,q] of cloud.joints)for(let n=0;n<4;n++){
      const t=(n+.5)/4,a=rand(0,TAU);
      cloud.add(p[0]+(q[0]-p[0])*t+Math.cos(a)*.026,p[1]+(q[1]-p[1])*t+Math.sin(a)*.026,p[2]+(q[2]-p[2])*t,
        .012,.012,.014,shade(glow[n%3],rand(.95,1.12)),a,.8);
    }
    // Fallen joints on the ground below.
    for(let i=0;i<7;i++){const a=rand(0,TAU),r=rand(.15,.5);cloud.add(Math.cos(a)*r,Math.sin(a)*r,.02,.03,.014,.014,shade(glow[i%3],.8),a,.9)}
  });
}
// Ocotillo, modelled 10 m tall: a fan of thin grey canes from one root, small
// leaves after rain and scarlet flower plumes at the tips.
function ocotillo(seed){
  const cane=rgb('6f6a58'),leaf=rgb('6f8a3e'),plume=colours(['d8402a','e8602f','c43426']);
  return template(seed,(cloud,rand)=>{
    cloud.canes=[];
    for(let i=0;i<11+Math.floor(rand(0,7));i++){
      const a=rand(0,TAU),spread=rand(.08,.32),length=rand(6.5,10),cane_=[[0,0,0]];
      for(let k=1;k<=5;k++){const t=k/5;cane_.push([Math.cos(a)*spread*length*t,Math.sin(a)*spread*length*t,length*t*(1-.05*t)])}
      cloud.canes.push(cane_);
      cloud.stroke(cane_[0],cane_[2],.075,shade(cane,rand(.9,1.08)),.97);
      cloud.stroke(cane_[2],cane_[5],.055,shade(cane,rand(.9,1.08)),.97);
    }
  },(cloud,rand)=>{
    for(const c of cloud.canes){
      for(let k=1;k<5;k++)for(let n=0;n<3;n++){
        const p=c[k],a=rand(0,TAU);
        cloud.add(p[0]+Math.cos(a)*.1,p[1]+Math.sin(a)*.1,p[2]+rand(-.9,.9),.06,.03,.05,shade(leaf,rand(.85,1.15)),a,.9);
      }
      const tip=c.at(-1);
      for(let n=0;n<3;n++)cloud.add(tip[0],tip[1],tip[2]+.15+n*.22,.11,.11,.16,plume[n],0,.95);
    }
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
// Japanese flowering cherry, modelled 10 m tall: a short dark trunk splits
// into a few limbs that spread wide and low. Every branch end carries a dense,
// cloud-like clump of blossom, so the crown is a broad umbrella of rounded
// masses with the dark limbs showing only in the gaps between them. `weeping`
// lets curtains of blossom hang from the clumps down towards the ground.
// From afar each clump is one rounded mass (foliageMass); nearby those masses
// give way to the many blossom puffs, as in the forest trees.
export function cherry(seed,petals,weeping=false){
  const bark=rgb('4a3a32'),ridge=rgb('6e5c54'),crease=rgb('5a4a44'),twig=rgb('4c3a34'),calyx=rgb('c4607e');
  // Blossom tone from the deepest to the palest colour of the palette: the
  // sunlit top of a clump is pale, its underside deeper pink.
  const tones=[...petals].sort((a,b)=>a[0]+2*a[1]+a[2]-b[0]-2*b[1]-b[2]);
  const tone=t=>{
    const f=Math.min(.999,Math.max(0,t))*(tones.length-1),i=Math.floor(f);
    return tones[i].map((v,k)=>v+(tones[i+1][k]-v)*(f-i));
  };
  const cloud=new Cloud(2600),rand=random(seed),stems=[],clumps=[],twigs=[];
  const branch=(a,b,r,col=bark)=>{cloud.stroke(a,b,r,shade(col,rand(.9,1.1)),.99);stems.push([a,b,r])};
  const lean=rand(0,TAU),trunk=rand(2.0,2.7);
  const mid=[.14*Math.cos(lean),.14*Math.sin(lean),trunk*.55],fork=[.34*Math.cos(lean),.34*Math.sin(lean),trunk];
  branch([0,0,-.2],mid,.3);branch(mid,fork,.26);
  const limbs=4+Math.floor(rand(0,3)),spread=weeping?.72:1;
  for(let i=0;i<limbs;i++){
    const a=lean+i*TAU/limbs+rand(-.3,.3),reach=rand(2.7,3.6)*spread,rise=rand(2.6,3.7)*(weeping?1.3:1);
    const dx=Math.cos(a),dy=Math.sin(a);
    const elbow=[fork[0]+dx*reach*.48,fork[1]+dy*reach*.48,fork[2]+rise*.62];
    const end=[fork[0]+dx*reach,fork[1]+dy*reach,fork[2]+rise];
    branch(fork,elbow,.19);branch(elbow,end,.12);
    for(let j=0;j<3;j++){
      const from=j===0?elbow:end,b=a+(j===2?rand(.5,1.1):j===1?rand(-1.1,-.5):rand(-.6,.6));
      const tip=polar(from,b,rand(.8,1.4)*spread,weeping?rand(0,.5):rand(.3,1.0));
      twigs.push([from,tip]);
      clumps.push({c:tip,r:rand(1.05,1.4)*(j===0?.85:1),a:b});
    }
  }
  // A crown top over the fork closes the umbrella.
  for(let k=0;k<2;k++){
    const top=polar(fork,lean+k*Math.PI+rand(-.4,.4),rand(.3,.9),rand(3.9,4.7)*(weeping?1.2:1));
    branch(fork,top,.1);
    clumps.push({c:top,r:rand(1.2,1.5),a:rand(0,TAU)});
  }
  // From afar: one rounded mass per clump.
  for(const {c,r,a} of clumps)
    cloud.add(c[0],c[1],c[2]+.1*r,r*.62,r*.56,r*.46,shade(petals[0],rand(.86,.95)),a,.92,8,0,0,100);
  const coarse=cloud.count;
  // Nearby: root flare, side branches and bark grain, then the blossom.
  for(let i=0;i<5;i++){
    const a=lean+i*TAU/5+rand(-.3,.3);
    cloud.stroke(polar([0,0,-.1],a,rand(.45,.7)),polar([0,0,.55],a,.12),.15,shade(bark,.85),.99);
  }
  for(const [a,b] of twigs)cloud.stroke(a,b,.065,shade(twig,rand(.9,1.1)),.99);
  for(const [a,b,r] of stems)if(r>.1)barkGrain(cloud,a,b,r,rand,ridge,crease,r>.25?9:5);
  for(const {c,r,a} of clumps){
    // A few twigs radiate inside the clump and show in its gaps.
    for(let k=0;k<5;k++){
      const b=a+k*TAU/5+rand(-.4,.4);
      cloud.stroke(c,polar(c,b,r*rand(.55,.9),r*rand(-.15,.35)),.03,twig,.97);
    }
    // A shaded core fills the clump, so its gaps show deep blossom, not sky.
    for(let k=0;k<5;k++){
      const t=k*TAU/5+rand(-.4,.4),q=polar(c,t,r*.3,r*rand(-.05,.25));
      cloud.add(q[0],q[1],q[2],r*.4,r*.36,r*.3,shade(petals[0],rand(.6,.68)),t,.97,8,0,0,leafy);
    }
    // Puffs crowd towards the surface of the clump, which is rounder above
    // than below; the sunlit top is paler than the shaded underside.
    for(let k=0;k<96;k++){
      const u=rand(-1,1),t=rand(0,TAU),w=Math.sqrt(1-u*u);
      const f=.55+.45*Math.sqrt(rand(0,1)),up=u>0?u:u*.62;
      const x=c[0]+Math.cos(t)*w*r*f,y=c[1]+Math.sin(t)*w*r*f,z=c[2]+up*r*.82*f+.1*r;
      const light=(.86+.12*up+.06*f)*rand(.97,1.03),size=r*rand(.08,.13);
      cloud.add(x,y,z,size*1.2,size,size*.9,shade(tone(.5+.45*up+rand(-.12,.12)),light),t,.97,8,0,0,leafy);
    }
    if(weeping)for(let k=0;k<8;k++){
      const t=a+k*TAU/8+rand(-.3,.3),start=polar(c,t,r*rand(.5,.95),-r*.3);
      const length=rand(1.4,3.2)*Math.min(1,(start[2]-.6)/3);
      for(let m=0;m*.21<length;m++){
        const sway=.05*Math.sin(m*.9+t)+rand(-.04,.04),size=rand(.07,.11)*(1-.3*m*.21/length);
        cloud.add(start[0]+Math.cos(t)*sway,start[1]+Math.sin(t)*sway,start[2]-m*.21,size,size*.9,size*1.5,
          shade(petals[(k+m)%petals.length],rand(.8,1.0)),rand(0,TAU),.93,8,0,0,leafy);
      }
    }
  }
  // A carpet of fallen petals under the crown.
  for(let i=0;i<150;i++){
    const a=rand(0,TAU),r=rand(.5,5.0)*spread;
    cloud.add(Math.cos(a)*r,Math.sin(a)*r,.03,rand(.05,.1),rand(.04,.07),.015,shade(petals[i%petals.length],rand(.88,1.02)),a,.85);
  }
  // Close up the clumps break into single clusters of flowers, with a few
  // darker calyces between them: near detail only.
  const nearFrom=cloud.count;
  for(const {c,r} of clumps)for(let k=0;k<110;k++){
    const u=rand(-1,1),t=rand(0,TAU),w=Math.sqrt(1-u*u),f=rand(.92,1.06),up=u>0?u:u*.62;
    const x=c[0]+Math.cos(t)*w*r*f,y=c[1]+Math.sin(t)*w*r*f,z=c[2]+up*r*.82*f+.1*r,size=rand(.03,.042);
    const col=k%17===4?shade(calyx,.9):shade(tone(.55+.45*up+rand(-.3,.3)),(.86+.14*up)*rand(.96,1.06));
    cloud.add(x,y,z,size*1.3,size,size*.9,col,t,.97,8,0,0,leafy);
  }
  return treeLods(cloud,coarse,nearFrom);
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
// Japanese cedar (sugi), modelled 10 m tall: a straight, red-brown fibrous
// trunk that is bare in its lower third, under a narrow cone of drooping,
// dark green sprays set in whorls. Planted 16 to 30 m tall in the shrine forest.
export function sugi(seed){
  const bark=rgb('7a4a33'),ridge=rgb('9a6447'),crease=rgb('4a2c20');
  const green=colours(['263c26','31492b','2b4428','4a5c34']);
  const cloud=new Cloud(900),rand=random(seed),lean=rand(0,TAU),bend=rand(.05,.16);
  const axis=z=>[Math.cos(lean)*bend*z*z/100,Math.sin(lean)*bend*z*z/100,z];
  const base=rand(2.6,3.6),girth=z=>1.2*Math.pow(Math.max(0,1-(z-base)/(10.1-base)),.85)+.16;
  cloud.stroke([0,0,-.25],axis(3.5),.2,bark,.99);cloud.stroke(axis(3.5),axis(7.5),.15,bark,.99);
  cloud.stroke(axis(7.5),axis(10),.08,bark,.99);
  // From afar: a stack of dark masses forms the cone.
  for(let z=base+.4;z<9.9;z+=.95){
    const r=girth(z);
    cloud.add(...axis(z),r*.78,r*.74,.72,shade(green[Math.floor(z)%4],rand(.86,.98)),rand(0,TAU),.95,8,0,0,100);
  }
  const coarse=cloud.count;
  barkGrain(cloud,[0,0,-.2],axis(base+.4),.2,rand,ridge,crease,8);
  for(let i=0;i<4;i++){
    const a=lean+i*TAU/4+rand(-.4,.4);
    cloud.stroke(polar([0,0,-.12],a,rand(.5,.75)),polar([0,0,.45],a,.12),.13,shade(bark,.85),.99);
  }
  // Whorls of drooping sprays, longer below, each a twig with tufts along it.
  // Sprays differ in length, so the cone breaks into clumps of foliage.
  let turn=rand(0,TAU);
  for(let z=base;z<9.95;z+=.36){
    const r=girth(z),n=Math.max(4,Math.round(4+r*3.2));
    turn+=2.4;
    for(let k=0;k<n;k++){
      const a=turn+k*TAU/n+rand(-.25,.25),root=axis(z),len=r*rand(.55,1.2);
      const tip=polar(root,a,len,-len*rand(.18,.38));
      cloud.stroke(root,polar(root,a,len*.5,-len*.06),.035,shade(bark,.7),.97);
      for(const t of [.55,.92]){
        const p=[root[0]+(tip[0]-root[0])*t,root[1]+(tip[1]-root[1])*t,root[2]+(tip[2]-root[2])*t];
        const size=.13+.17*r*(1.1-t*.4);
        cloud.add(...p,size*1.3,size*.8,size*.55,shade(green[(k+Math.round(z))%4],rand(.82,1.1)*(.9+.12*t)),a,.95,8,
          .3*Math.cos(a),.3*Math.sin(a),leafy);
      }
    }
  }
  cloud.add(...axis(10.05),.12,.12,.4,green[1],0,.96,8,0,0,leafy);
  return treeLods(cloud,coarse);
}
// Japanese maple (momiji), modelled 10 m tall: several slender stems that
// fan out and carry flat, layered tiers of fine leaves, fresh green or red.
export function momiji(seed,leaves){
  const bark=rgb('5a5048'),cloud=new Cloud(900),rand=random(seed),tiers=[];
  const lean=rand(0,TAU),stems=3+Math.floor(rand(0,2));
  for(let i=0;i<stems;i++){
    const a=lean+i*TAU/stems+rand(-.4,.4),foot=polar([0,0,-.15],a,.1);
    const knee=polar(foot,a,rand(.6,1.1),rand(2.4,3.2)),top=polar(knee,a+rand(-.4,.4),rand(1.0,1.8),rand(2.6,3.6));
    cloud.stroke(foot,knee,.12,shade(bark,rand(.9,1.1)),.99);cloud.stroke(knee,top,.08,shade(bark,rand(.9,1.1)),.99);
    for(let k=0;k<4;k++){
      const t=.25+.25*k,p=k<2?[foot[0]+(knee[0]-foot[0])*(.5+t),foot[1]+(knee[1]-foot[1])*(.5+t),foot[2]+(knee[2]-foot[2])*(.5+t)]
        :[knee[0]+(top[0]-knee[0])*(t-.25),knee[1]+(top[1]-knee[1])*(t-.25),knee[2]+(top[2]-knee[2])*(t-.25)];
      const b=a+rand(-1.3,1.3),c=polar(p,b,rand(1.0,2.2),rand(.1,.6));
      tiers.push({p,c,r:rand(1.1,1.6)*(1-.12*k),a:b});
    }
  }
  for(const {c,r,a} of tiers)cloud.add(...c,r*.62,r*.55,r*.2,shade(leaves[0],rand(.88,.98)),a,.92,8,0,0,100);
  const coarse=cloud.count;
  for(const {p,c,r,a} of tiers){
    cloud.stroke(p,c,.035,bark,.97);
    // A tier is a flat, slightly domed layer of small leaves with gaps.
    for(let k=0;k<30;k++){
      const t=rand(0,TAU),f=Math.sqrt(rand(.04,1)),x=c[0]+Math.cos(t)*r*f,y=c[1]+Math.sin(t)*r*f;
      const z=c[2]+.25*r*(1-f*f)+rand(-.1,.1),size=rand(.1,.16);
      cloud.add(x,y,z,size*1.2,size,size*.35,shade(leaves[k%leaves.length],rand(.82,1.12)*(.9+.15*(1-f))),t,.95,8,
        -.2*Math.cos(t)*f,-.2*Math.sin(t)*f,leafy);
    }
  }
  return treeLods(cloud,coarse);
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
    // A dense, darker cushion, not a pale card on the ground.
    cloud.add(0,0,.22,.27,.25,.2,shade(leaf,.72),0,.92);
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
  put('saguaro',saguaro(8301,2),saguaro(8302,3,1),saguaro(8303,1),saguaro(8304,0),saguaro(8305,4,1),saguaro(8306,2,1));
  put('barrel',barrel(8311),barrel(8312));
  put('pricklyPear',pricklyPear(8321),pricklyPear(8322),pricklyPear(8323));
  put('cholla',cholla(8331),cholla(8332));
  put('ocotillo',ocotillo(8341),ocotillo(8342));
  put('deadTree',deadTree(8401),deadTree(8402));
  put('acacia',acacia(8501),acacia(8502));
  put('birchGold',birch(8601,autumnGold),birch(8602,autumnGold));
  put('birchFlame',birch(8611,autumnFlame),birch(8612,autumnFlame));
  // Somei-Yoshino (almost white), Kanzan (deep pink) and a weeping cherry.
  const yoshino=colours(['fbe4ea','f7d2dc','ffffff','f1c4d1']),kanzan=colours(['f0a6bf','f6c1d2','e488a8','fbd6e1']);
  put('cherry',cherry(8701,yoshino),cherry(8702,yoshino),cherry(8703,kanzan),cherry(8704,colours(['f5bccd','fad9e3','efa9c0']),true));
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
  // The shrine forest: Japanese cedars and maples in fresh green or red leaf.
  put('sugi',sugi(8711),sugi(8712),sugi(8713));
  const maple=colours(['7fa83c','94b84a','6a9432','a7c55a']),redMaple=colours(['a8322b','c0432f','8e2a2a','d0603a']);
  put('momiji',momiji(8721,maple),momiji(8722,maple));
  put('momijiRed',momiji(8731,redMaple));
  for(const made of Object.values(index))for(const i of made){
    const c=models[i].cloud;
    for(const key of Object.keys(c))if(key!=='data'&&key!=='count')delete c[key];
  }
  return index;
}
