import {clamp,random,rgb,shade,TAU} from './cloud.js';
import {due} from './engine/steps.js';

// The cliff supplies the waterline in world metres, from the impact pool to the lip.
export function* addBridalveil(land,fallPoint){
  const rnd=random(830491),out=[-.48,.87727],side=[out[1],-out[0]],angle=Math.atan2(side[1],side[0]);
  const silver=rgb('e9f4f6'),white=rgb('fffdfa'),ice=rgb('bddae2'),mist=rgb('e4edf0');
  const wet=rgb('555952'),slate=rgb('414b4a'),foam=rgb('d8e6e9');
  const [footX,footY,footZ]=fallPoint(0),height=fallPoint(1)[2]-footZ;
  const widthScale=clamp(height/32,.60,1);
  const ring=(x,y,lateral,forward)=>[x+widthScale*(side[0]*lateral+out[0]*forward),
    y+widthScale*(side[1]*lateral+out[1]*forward)];
  const breadth=t=>1.05+.71*(1-t)+1.30*(1-t)**3;
  const stream=t=>.48*Math.sin(t*7.7)+.21*Math.sin(t*13.4);
  // Wet granite remains visible through the margins and between divided strands.
  for(let i=0;i<80;i++){
    if(due())yield;
    const t=(i+.5)/80,[x,y,z]=fallPoint(t),w=breadth(t);
    for(let j=0;j<12;j++){if(due())yield;
      const lateral=(j-5.5)*.81+stream(t),offset=.38+rnd(-.07,.08);
      if(Math.abs(lateral)>w+1+rnd(0,1.3))continue;
      const [px,py]=ring(x,y,lateral,offset);
      land.add(px,py,z,.50,.22,rnd(.60,1.35),shade(j%4===0?slate:wet,.82+.24*Math.sin(j*1.83+t*9.)),
        angle,.91,8,0,0,32);
    }
  }
  // An unbroken translucent sheet and narrower, brighter falling rivulets share the cliff profile.
  const stations=Math.max(54,Math.ceil(height/.59));
  for(let i=0;i<=stations;i++){
    if(due())yield;
    const t=i/stations,[x,y,z]=fallPoint(t),w=breadth(t);
    const prev=fallPoint(Math.max(0,t-.005)),next=fallPoint(Math.min(1,t+.005));
    const dz=Math.max(.01,next[2]-prev[2]),gx=-(next[0]-prev[0])/dz,gy=-(next[1]-prev[1])/dz;
    for(let j=-5;j<=5;j++){if(due())yield;
      const lateral=j*w/5,edge=1-Math.abs(j)/6;
      const [px,py]=ring(x,y,lateral+stream(t),1.25+.13*Math.cos(j+t*8.6));
      const albedo=.82+.13*edge+.09*Math.sin(j*3.1+t*10.8);
      land.add(px,py,z,w*.28*widthScale,.25,.58,shade(j%3===0?ice:silver,albedo),angle,.63+edge*.23,8,gx,gy,42);
    }
    for(let j=0;j<8;j++){if(due())yield;
      const channel=(j-3.5)/4.2;
      const offset=channel*w+.23*Math.sin(j*5.7+t*16.)+.09*Math.sin(t*37.+j);
      const [px,py]=ring(x,y,stream(t)+offset,1.70+.19*Math.sin(t*19.+j));
      // Flow speed and phase are continuous along a rivulet, while its neighbour can break independently.
      const phase=((1-t)*height/(4.7+j*.19)+j*.237)%1;
      land.add(px,py,z,rnd(.16,.33),rnd(.13,.25),rnd(.62,1.15),
        shade(j%4===0?ice:white,rnd(.92,1.03)),angle,rnd(.64,.89),8,gx,gy,40+phase);
    }
  }
  // Two rock shelves split the fall, then the main impact plume spreads down-valley.
  for(const [t,count,fan,reach] of [[.52,180,1.65,2.5],[.30,210,2.4,3.1],[.012,390,4.5,4.8]]){
    if(due())yield;
    const [x,y,z]=fallPoint(t);
    for(let i=0;i<count;i++){if(due())yield;
      const a=rnd(0,TAU),r=Math.sqrt(rnd(0,1)),v=r*Math.sin(a);
      const lateral=stream(t)+r*fan*Math.cos(a),forward=1.42+reach*(v*.40+.45);
      const [px,py]=ring(x,y,lateral,forward);
      const drift=r*r*fan*.59,burst=1-r;
      const h=t>.1?(1.5*burst-drift+rnd(-1.06,1.25)):(burst*(1.9+Math.abs(v+.1))*1.6+rnd(-.4,.92));
      const size=rnd(.19,.62)*(1+.44*r);
      land.add(px,py,Math.max(footZ+.08,z+h),size*1.36,size,size*rnd(.72,1.29),
        shade(mist,rnd(.89,1.04)),a,rnd(.18,.48)*(1-.36*r),8,0,0,41+rnd(0,.9999));
    }
  }
  for(let i=0;i<250;i++){
    if(due())yield;
    const a=rnd(0,TAU),r=Math.sqrt(rnd(0,1));
    const [x,y]=ring(footX,footY,r*4.4*Math.cos(a),3.1+r*2.7*Math.sin(a));
    land.add(x,y,footZ+.08+rnd(0,.33),rnd(.21,.56),rnd(.14,.46),rnd(.07,.22),
      shade(foam,clamp(1.05-.23*r+rnd(-.08,.06),.72,1.1)),a,.77,8,0,0,42);
  }
}
