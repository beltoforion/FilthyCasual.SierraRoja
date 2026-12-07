import {clamp,random,rgb,shade} from './cloud.js';

// Rustic granite masonry around one mouth of the Wawona Tunnel: a headwall of
// rough-faced ashlar, a ring of dressed voussoirs with a keystone, quoined
// jambs, a coping and the cut name. Every stone is a set of thin plates in the
// plane of the wall, with mortar recessed behind the joints. The headwall
// stands just outside the end of the rock lining and hides its cut edge.
// s runs along the bore, u across it (positive on the turnout side), h is the
// height above the floor at the mouth. W is the half width of the opening at
// the springing line, wall the springing height, rise the height of the arch.
const ashlar=['a8a49a','9f9b91','b2ab9e','9a9a95','aea597'].map(rgb);
const dressed=rgb('c2bdb0'),mortar=rgb('6a665d'),letterInk=rgb('3d3b37');
// Pixel letters, five rows from the top; W is five pixels wide.
export const pixelFont={V:['101','101','101','101','010'],I:['111','010','010','010','111'],W:['10001','10001','10101','10101','01010'],A:['010','101','111','101','101'],
  O:['111','101','101','101','111'],N:['1001','1101','1011','1001','1001'],T:['111','010','010','010','010'],
  U:['101','101','101','101','111'],E:['111','100','110','100','111'],L:['100','100','100','100','111'],' ':['00']};

export function addPortalMasonry(land,{xy,floor,yaw,end,sign,W,wall,rise,obstacle,seed,name}){
  const rand=random(seed),R=rise-.08,top=7.7,half=W+2.6,front=end+sign*.5;
  const ring=.68,key=.92;
  // Plates in the plane of the wall: sx is the thickness along the bore.
  function plate(s,u,h,du,dh,col,alpha=.996){
    const [x,y]=xy(s,u);
    land.add(x,y,floor+h,.032,du,dh,col,yaw,alpha,8,0,0,32);
  }
  const inOpening=(u,h)=>h<wall?Math.abs(u)<W:Math.hypot(u/W,(h-wall)/R)<1;
  const count=23,jamb=.44;
  // Depth of the dressed stone at (u,h): voussoirs of two lengths around the
  // arch, quoins of two lengths down the jambs.
  function inRing(u,h){
    if(h<wall){
      const j=Math.floor((h+.6)/jamb),reach=(j+(u>0?1:0))%2?ring+.24:ring;
      return Math.abs(u)-W<reach;
    }
    let lo=-W*.9,hi=6;
    for(let k=0;k<14;k++){const o=(lo+hi)*.5;if(Math.hypot(u/(W+o),(h-wall)/(R+o))>1)lo=o;else hi=o}
    const a=Math.atan2((h-wall)/(R+lo),-u/(W+lo)),i=Math.min(count-1,Math.floor(a/Math.PI*count));
    return lo<(i===(count-1)/2?key:ring+(i%2?.12:0));
  }
  // Rough ashlar: irregular courses, staggered joints, a slight bulge on each face.
  const courses=[];
  for(let h=-1.4;h<top;){const c=rand(.42,.66);courses.push([h,Math.min(top,h+c)]);h+=c}
  for(const [h0,h1] of courses){
    for(let u0=-half-rand(0,.9);u0<half;){
      const length=rand(.7,1.55),u1=u0+length;
      const tone=shade(ashlar[Math.floor(rand(0,ashlar.length))],rand(.82,1.08));
      const a=Math.max(u0+.03,-half),b=Math.min(u1-.03,half),lo=h0+.03,hi=h1-.03;
      const nu=Math.max(1,Math.ceil((b-a)/.105)),nh=Math.max(1,Math.ceil((hi-lo)/.10));
      const du=(b-a)/nu,dh=(hi-lo)/nh,swell=rand(.03,.08),tilt=rand(-.5,.5);
      for(let i=0;i<nu;i++)for(let j=0;j<nh;j++){
        const u=a+(i+.5)*du,h=lo+(j+.5)*dh;
        if(inRing(u,h))continue;
        const cu=2*(u-(a+b)*.5)/(b-a),ch=2*(h-(lo+hi)*.5)/(hi-lo);
        const bulge=swell*(1-cu*cu)*(1-ch*ch),edge=1-.16*Math.max(Math.abs(cu),Math.abs(ch))**5;
        // Light from above catches the upper half of each rough face.
        const relief=1+.07*(ch-.3*cu*tilt)*Math.sqrt(1-ch*ch);
        plate(front+sign*bulge,u,h,du*.7,dh*.7,shade(tone,edge*relief*rand(.96,1.04)));
      }
      u0=u1;
    }
  }
  // The returns at both ends show the thickness of the wall.
  for(const side of [-1,1])for(let h=-1.3;h<top;h+=.1)for(let s=front;sign*(s-front)>-.85;s-=sign*.1){
    const [x,y]=xy(s,side*(half+.02));
    land.add(x,y,floor+h,.07,.03,.065,shade(ashlar[(Math.floor(h/.5)+side+4)%ashlar.length],rand(.78,.92)),yaw,.995,8,0,0,32);
  }
  // Mortar behind the joints, and behind the ring.
  for(let u=-half+.06;u<half;u+=.2)for(let h=-1.35;h<top;h+=.2){
    if(inOpening(u,h))continue;
    plate(front-sign*.035,u,h,.12,.12,shade(mortar,rand(.9,1.05)),.99);
  }
  // Voussoirs: an odd number, so that the keystone sits on the crown.
  for(let i=0;i<count;i++){
    const a0=Math.PI*i/count,a1=Math.PI*(i+1)/count,keystone=i===(count-1)/2;
    const depth=keystone?key:ring+(i%2?.12:0),proud=keystone?.11:.065;
    const tone=shade(dressed,rand(.88,1.04));
    const steps=Math.ceil((a1-a0)*(W+R)*.5/.1);
    for(let k=0;k<steps;k++){
      const a=a0+(a1-a0)*(k+.5)/steps;
      if(Math.abs(a-a0)<.012||Math.abs(a1-a)<.012)continue;
      for(let o=.03;o<depth-.02;o+=.1){
        const u=-(W+o)*Math.cos(a),h=wall+(R+o)*Math.sin(a);
        const shadeEdge=o<.08||o>depth-.1?.9:1;
        plate(front+sign*proud,u,h,.075,.075,shade(tone,shadeEdge*rand(.97,1.03)));
      }
    }
  }
  // Quoined jambs below the springing line: long and short stones in turn.
  for(const side of [-1,1])for(let j=0,h0=-.6;h0<wall;j++,h0+=jamb){
    const h1=Math.min(wall-.02,h0+jamb-.02),reach=(j+(side>0?1:0))%2?ring+.24:ring;
    const tone=shade(dressed,rand(.86,1.03));
    for(let h=h0+.06;h<h1-.03;h+=.09)for(let o=.04;o<reach-.03;o+=.1)
      plate(front+sign*.065,side*(W+o),h,.07,.065,shade(tone,(o<.08?.9:1)*rand(.96,1.04)));
  }
  // The reveal: the cut stone between the lining and the face of the wall.
  for(let a=0;a<=Math.PI+.001;a+=.03){
    const u=W*Math.cos(a),h=wall+R*Math.sin(a);
    for(let s=end-sign*.25;sign*(s-front)<.04;s+=sign*.11){
      const [x,y]=xy(s,u);
      land.add(x,y,floor+h+.03*Math.sin(a),.08,.08,.08,shade(dressed,.62*rand(.93,1.05)),yaw,.99,8,0,0,32);
    }
  }
  for(const side of [-1,1])for(let h=0;h<wall;h+=.1)for(let s=end-sign*.25;sign*(s-front)<.04;s+=sign*.11){
    const [x,y]=xy(s,side*(W+.03));
    land.add(x,y,floor+h,.08,.06,.07,shade(dressed,.6*rand(.93,1.05)),yaw,.99,8,0,0,32);
  }
  // A projecting coping with a weathered top.
  for(let u0=-half-.1;u0<half+.1;){
    const length=rand(.8,1.3),tone=shade(dressed,rand(.82,.98));
    for(let u=u0+.06;u<Math.min(u0+length,half+.12)-.03;u+=.1){
      for(let h=top+.04;h<top+.3;h+=.09)plate(front+sign*.12,u,h,.065,.06,shade(tone,rand(.95,1.04)));
      for(let s=front+sign*.14;sign*(s-front)>-.75;s-=sign*.12){
        const [x,y]=xy(s,u);
        land.add(x,y,floor+top+.33,.08,.07,.025,shade(tone,1.05*rand(.94,1.05)),yaw,.99,8,0,0,32);
      }
    }
    u0+=length;
  }
  // The name, cut into a smooth panel between the keystone and the coping.
  if(name){
    const cell=.075,glyphs=[...name].map(ch=>pixelFont[ch]??pixelFont[' ']);
    const widthOf=glyphs.reduce((w,g)=>w+(g[0].length+1)*cell,-cell),left=-widthOf*.5,base=wall+R+key+.3;
    for(let u=left-.22;u<-left+.22;u+=.08)for(let h=base-.2;h<base+5*cell+.14;h+=.08)
      plate(front+sign*.04,u,h,.06,.06,shade(dressed,rand(.97,1.02)));
    let at=left;
    for(const rows of glyphs){
      rows.forEach((row,j)=>[...row].forEach((pixel,i)=>{
        if(pixel!=='1')return;
        // Seen from outside, u runs to the right at the east end, to the left at the west end.
        const u=(at+i*cell+cell*.5)*sign;
        plate(front+sign*.045,u,base+(4-j)*cell+cell*.5,cell*.45,cell*.45,letterInk,.99);
      }));
      at+=(rows[0].length+1)*cell;
    }
  }
  for(const side of [-1,1])for(let u=W+.45;u<half;u+=.8)obstacle(front-sign*.2,side*u,.48);
  return {front,half,top,clear:(u,h)=>Math.abs(u)<=half+.05&&h<top+.4};
}
