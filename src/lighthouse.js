import {clamp,random,rgb,shade,TAU} from './cloud.js';
import {addBeacon} from './night-lights.js';

// The tower faces inland. All dimensions below are metres, measured from its
// masonry footing; apertures in the outer courses expose recessed joinery.
export function addLighthouse(cloud,x,y,base){
  const rand=random(72147),cream=rgb('e1cfad'),red=rgb('a44734'),stone=rgb('8d8270');
  const trim=rgb('b1a38b'),iron=rgb('484742'),roof=rgb('99553d'),glass=rgb('a1c6c5');
  const face=Math.atan2(-.15,-1),radius=z=>2.73-1.10*Math.max(0,z-.74)/18;
  const point=(a,r,z)=>[x+r*Math.cos(a),y+r*Math.sin(a),base+z];
  function splat(a,r,z,radial,tangent,vertical,color,opacity=.995){
    cloud.add(...point(a,r,z),radial,tangent,vertical,color,a,opacity);
  }
  function ring(z,r,width,thick,c,parts=64){
    for(let i=0;i<parts;i++){
      const a=TAU*(i+.5)/parts;
      splat(a,r,z,width,TAU*r/parts*.82,thick,shade(c,.90+.10*Math.cos(a-2.0)));
    }
  }
  function rail(z,r,parts,thick,col){
    for(let i=0;i<parts;i++)cloud.stroke(point(TAU*i/parts,r,z),point(TAU*(i+1)/parts,r,z),thick,col);
  }
  const openings=[
    {a:face,z:.97,w:.59,h:1.75,door:true},
    {a:face+.08,z:7.45,w:.37,h:.94},{a:face-.14,z:12.45,w:.33,h:.91},
    {a:face+2.55,z:9.55,w:.34,h:1.08},{a:face-1.64,z:15.44,w:.33,h:.82}];
  function openingAt(a,z,r){
    return openings.some(o=>{
      const side=r*Math.atan2(Math.sin(a-o.a),Math.cos(a-o.a)),up=z-o.z;
      return up>=-.07&&Math.abs(side)<o.w+.06&&up<o.h+Math.sqrt(Math.max(0,(o.w+.06)**2-side*side));
    });
  }
  for(let row=0;row<95;row++){
    const z=.10+row*.197,r=z<.76?2.91:radius(z);
    const count=Math.ceil(TAU*r/(z<.76?.46:.34));
    for(let i=0;i<count;i++){
      const a=TAU*(i+.49*(row%2))/count;
      if(openingAt(a,z,r))continue;
      const exposed=Math.sin(3*a+.16*z)*Math.cos(.71*z-.42*a);
      const band=(z>4.25&&z<7.50)||(z>10.9&&z<14.25);
      const pigment=z<.76?stone:band?red:cream;
      const wear=rand(0,1)<.037+.069*Math.max(0,exposed);
      const c=wear&&z>.78?pigment.map((p,j)=>.64*p+.36*trim[j]):pigment;
      const tint=(.87+.10*Math.cos(a-2.25))*(.96+.038*exposed)*rand(.91,1.08);
      splat(a,r+rand(-.019,.014),z,.115,TAU*r/count*.80,.132,shade(c,tint));
      if(wear)splat(a+.021,r+.084,z+rand(-.069,.08),.035,.10,.043,shade(stone,tint*1.04),.87);
    }
  }
  for(const z of [.16,.70,.78,18.48,18.63,18.77])ring(z,z<1?2.98:1.80,.14,.088,z<1?stone:trim);
  // Faces, jambs and voussoirs follow the local curvature at each opening.
  for(const o of openings){
    const r=radius(o.z),at=(side,z,depth)=>point(o.a+side/r,r+depth,o.z+z);
    for(let u=-o.w+.045;u<o.w;u+=.092)for(let h=.04;h<o.h+Math.sqrt(Math.max(0,o.w**2-u*u));h+=.12){
      const c=o.door?shade(rgb('584d3d'),.8+.18*Math.cos(21*u)):rgb('27383d');
      cloud.add(...at(u,h,-.14),.064,.077,.096,c,o.a);
    }
    for(const dir of [-1,1])for(let h=.06;h<o.h;h+=.19)
      cloud.add(...at(dir*(o.w+.046),h,.055),.115,.091,.14,shade(trim,rand(.87,1.10)),o.a);
    for(let j=0;j<=16;j++){
      const t=Math.PI*j/16;
      cloud.add(...at((o.w+.047)*Math.cos(t),o.h+(o.w+.047)*Math.sin(t),.056),
        .108,.088,.096,shade(trim,rand(.81,1.09)),o.a);
    }
    cloud.stroke(at(-o.w-.12,-.07,.08),at(o.w+.12,-.07,.08),.093,stone);
    if(!o.door){
      cloud.stroke(at(0,.02,-.05),at(0,o.h+o.w-.04,-.05),.032,iron);
      cloud.stroke(at(-o.w,o.h*.54,-.05),at(o.w,o.h*.54,-.05),.032,iron);
    }else{
      cloud.stroke(at(.36,.86,-.02),at(.36,1.06,-.02),.033,rgb('b09c62'));
      for(let j=0;j<5;j++)for(let u=-.87;u<.91;u+=.19){
        for(let v=0;v<3;v++)cloud.add(...at(u,-.19-.17*j,.24+.31*j+.095*v),.16,.16,.12,
          shade(stone,rand(.79,1.08)),o.a);
      }
    }
  }
  // Twenty brackets carry the cantilevered iron gallery; the rails leave
  // gaps through which the sky and cylindrical lantern remain visible.
  for(let i=0;i<20;i++){
    const a=TAU*i/20;
    cloud.stroke(point(a,1.64,17.92),point(a,2.22,18.96),.102,iron);
    cloud.stroke(point(a,1.63,18.55),point(a,2.27,18.98),.085,iron);
  }
  for(let r=.20;r<2.37;r+=.16)ring(19.04,r,.17,.103,iron,Math.max(14,Math.ceil(TAU*r/.21)));
  ring(19.03,2.36,.091,.119,iron);
  for(let i=0;i<30;i++){
    const a=i*TAU/30;
    cloud.stroke(point(a,2.31,19.09),point(a,2.31,20.03),.039,iron);
  }
  rail(19.49,2.31,60,.030,iron);rail(20.02,2.31,60,.045,iron);
  const panes=10,lr=1.53;
  for(let i=0;i<panes;i++){
    const a=i*TAU/panes,b=(i+1)*TAU/panes;
    cloud.stroke(point(a,lr,19.25),point(a,lr,22.17),.069,iron);
    cloud.stroke(point(a,lr,19.30),point(b,lr,22.13),.027,iron);
    for(let j=0;j<5;j++)for(let k=0;k<8;k++){
      const t=(j+.5)/5,z=19.43+.335*k,P=point(a,lr,z),Q=point(b,lr,z);
      cloud.add(P[0]+t*(Q[0]-P[0]),P[1]+t*(Q[1]-P[1]),P[2],.026,.146,.26,glass,(a+b)*.5,.135);
    }
  }
  for(const z of [19.25,19.42,20.71,22.12])rail(z,lr,panes,.072,iron);
  const lens=rgb('83aaa1'),brass=rgb('b49b64');
  cloud.stroke(point(0,0,19.1),point(0,0,19.81),.19,iron);
  for(let i=0;i<28;i++){
    const f=i/27,r=.30+.42*Math.sin(Math.PI*f)**.71,z=19.78+1.86*f;
    ring(z,r,.067,i%3?.044:.071,i%3?lens:rgb('d8d3ad'),34);
  }
  cloud.add(...point(0,0,20.67),.36,.36,.51,rgb('f6d69d'),0,.91);
  addBeacon(cloud,x,y,base+20.67);
  for(const z of [19.76,21.68])ring(z,.41,.075,.061,brass,28);
  ring(22.18,1.71,.14,.10,iron);
  for(let j=0;j<15;j++){
    const f=j/15,r=1.71*(1-f);
    ring(22.26+f*.98,r,.11,.11,shade(roof,.90+.10*Math.cos(f*5)),
      Math.max(12,Math.ceil(TAU*r/.19)));
  }
  for(let i=0;i<panes;i++)cloud.stroke(point(i*TAU/panes,1.69,22.28),point(i*TAU/panes,.10,23.22),.037,
    shade(roof,1.22));
  cloud.add(...point(0,0,23.36),.17,.17,.23,brass);
  cloud.stroke(point(0,0,23.40),point(0,0,24.38),.038,iron);
}
