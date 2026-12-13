// La Grieta, an independent basaltic fissure on the northern heath. The road
// follows the southern foot of the ridge. The break propagates west to east.
import {smooth} from './regions.js';
import {random,shade,rgb} from './cloud.js';
import {M} from './materials.js';
import {due} from './engine/steps.js';

export const fissure={name:'La Grieta',from:[-1440,1695],to:[-690,1785],opens:1,rise:18,peak:1120,hold:154,end:240};
export const riftRoad='Camino de la Grieta';
const start=fissure.from[0],end=fissure.to[0];
export const riftY=x=>1695+.12*(x-start)+4*Math.sin((x-start)*.042)+1.4*Math.sin((x-start)*.117);
const taper=x=>smooth((x-start+54)/64)*smooth((end+54-x)/64);
export function ridge(x,y){
  if(x<start-54||x>end+54||y<1570||y>1910)return 0;
  const d=y-riftY(x),broad=smooth(1-Math.abs(d)/110),crest=smooth(1-Math.abs(d)/37);
  return taper(x)*(broad*(11+2.7*Math.sin(x*.035)+1.2*Math.sin(x*.115+d*.08))+crest*5.5);
}
export function riftTint(x,y,base,light){
  const k=smooth(ridge(x,y)/9);
  if(!k)return base;
  const moss=.5+.24*Math.cos(x*.17+y*.041)+.25*Math.sin(x*.08-y*.13);
  const c=[.21+.16*moss,.21+.19*moss,.23+.04*moss];
  return base.map((v,i)=>v+(c[i]*light-v)*k);
}

// Cross section through two staggered normal faults and a narrower parallel
// fracture. Use the same dimensions, opening front and relief in the shader.
const width=s=>5.3+1.35*Math.sin(s*.081)+.72*Math.sin(s*.27);
const branch=s=>21+4*Math.sin(s*.028)+1.2*Math.sin(s*.15);
export function riftDrop(x,y,front){
  const s=x-start;
  if(front<=0||s<0||x>end||y<1650||y>1840)return 0;
  const d=y-riftY(x),a=Math.abs(d),w=width(s);
  const open=smooth(Math.min(s,750-s,front-s)/12);
  return open*(smooth((w+.7-a)/1.4)*(7.8+1.6*Math.sin(.033*s))+
    smooth((w+5.4-a)/1.8)*(d<0?1.5:3.2)+
    smooth((3-Math.abs(d-branch(s)))/1.6)*smooth(.6+Math.sin(.034*s))*4.2);
}

export const riftShader=`
  if(batchKind<=0||batchKind==3||batchKind==4||batchKind==7||batchKind==8){
    bool rooted=batchKind==3||batchKind==8;
    vec2 xy=rooted?origin.xy:p.xy;
    bool wall=surface.a==float(M_riftWall);
    float along=xy.x+1440.;
    if(rift.x>0.&&along>=0.&&along<=750.&&xy.y>=1650.&&xy.y<=1840.&&s.w!=2.){
      float d=xy.y-(1695.+.12*along+4.*sin(along*.042)+1.4*sin(along*.117)),a=abs(d);
      float w=5.3+1.35*sin(along*.081)+.72*sin(along*.27);
      float branch=21.+4.*sin(along*.028)+1.2*sin(along*.15);
      float split=smoothstep(0.,12.,min(min(along,750.-along),rift.x-along))*lavaKept(xy,0.);
      float core=1.-smoothstep(w-.7,w+.7,a);
      float crack=(1.-smoothstep(1.4,3.,abs(d-branch)))*smoothstep(0.,1.,.6+sin(.034*along));
      float dz=split*(core*(7.8+1.6*sin(.033*along))+(1.-smoothstep(w+3.6,w+5.4,a))*(d<0.?1.5:3.2)+crack*4.2);
      if(wall){
        p.w*=split;
        color=mix(color,vec3(.35,.34,.32),.25);
        color+=vec3(.62,.094,.008)*rift.y*(.6+.4*sin(3.*seconds+along));
      }else{
        if(rooted)origin.z-=dz;
        else p.z-=dz;
        if(s.w==3.)impactPlane.x-=dz;
        color=mix(color,vec3(.073,.071,.082)+vec3(2.,.32,.014)*rift.y*core,smoothstep(.6,5.,dz));
      }
    }else if(wall)p.w=0.;
  }`;

// Prismatic jointing in the newly exposed cliffs. The height of the cut
// varies along the strike. A stepped cap, deep faces and fallen blocks
// break up the skyline without a mesh following the car.
export function* addRift(land,route,obstacle){
  // Remnants of previous flows. A cap of oxidised stone and turf
  // follows the irregular tops of fluted, jointed basalt faces.
  const rock=random(0xf593);
  for(const [cx,offset,length,high] of [[-1398,-49,48,5],[-1327,55,90,8],[-1270,-55,46,5.5],
      [-1140,48,79,6],[-1049,-57,61,6.7],[-946,45,56,4.2],[-862,-53,51,5.1],[-740,62,81,8]]){
    if(due())yield;
    for(let d=-length/2;d<length/2;d+=rock(.89,1.64)){
      const x=cx+d,y=riftY(cx)+offset+d*.18+Math.sin(d*.22)*1.25+rock(-.4,.4);
      if(route.nearest(x,y).d<14)continue;
      const z=route.ground(x,y),h=high*smooth((length/2-Math.abs(d))/14)*rock(.82,1.11);
      const yaw=rock(-.16,.5),w=rock(.65,1.14),r=rock(1.38,2.38);
      const tone=shade(rgb('555458'),rock(.75,1.3));
      if(h>.65)obstacle(x,y,w,z+h,z-2);
      land.boxUpright(x,y,z-2,z+h,yaw,w,r,tone,{material:M.solidRock});
      land.add(x,y,z+h,w*1.3,r*1.2,.36,shade(rgb('82804f'),rock(.8,1.2)),yaw,.98,8,0,0,M.solidRock);
      for(let j=0;j<3;j++){
        const a=x+rock(-.8,.8),b=y+rock(-6,6),scale=rock(.31,1.21);
        land.add(a,b,route.ground(a,b)+scale*.2,scale*.76,scale,.65*scale,tone,rock(-1,1),.98,8,0,0,M.solidRock);
      }
    }
  }
  const rand=random(0x714fd36),basalt=rgb('656771'),rust=rgb('674338');
  for(let x=start+1;x<end;x+=rand(1.3,2.1)){
    if(due())yield;
    const s=x-start,y=riftY(x),w=width(s);
    for(const dir of [-1,1]){
      const edge=y+dir*(w+.55),z=route.ground(x,edge);
      const h=dir<0?1.5:3.2,cap=z-h+rand(-.65,.3);
      const tint=shade(rand()<.12?rust:basalt,rand(.65,1.15));
      land.box([x,edge,cap-5.7],[rand(.86,1.22),rand(.72,1.34),5.7],rand(-.22,.31),tint,{material:M.riftWall});
      land.add(x,edge-dir*.95,cap-2.7,rand(.45,.88),.51,2.5,shade(tint,1.24),.12,.98,8,0,0,M.riftWall);
      const u=x+rand(-1,1),v=y+dir*rand(7,11);
      land.add(u,v,route.ground(u,v)+rand(-.5,.1),rand(.6,1.4),rand(.4,1.2),rand(.35,1.25),shade(tint,1.22),rand(-.7,.7),.98,8,0,0,M.solidRock);
    }
    // Old, lichen-covered outcrops and talus on the two outer slopes.
    if(rand()<.15){
      const offset=rand(38,76)*(rand()<.5?1:-1);
      for(let j=0;j<22;j++){
        const u=x+rand(-10,10),v=y+offset+rand(-4,4);
        if(route.nearest(u,v).d<12)continue;
        const h=rand(.24,2.6),z=route.ground(u,v);
        land.add(u,v,z+.13*h,1.12*h,.72*h,.7*h,shade(rand()<.3?rgb('696644'):basalt,rand(.75,1.38)),rand(-.3,.5),.99,8,0,0,M.solidRock);
      }
    }
  }
}
