// Costa Clara. Coordinates are metres, east is out to sea. The walk follows the
// road, the deck starts on its widened landing and climbs clear of the surf.
import {coastRoad,smooth} from './regions.js';

export const walk={south:142,north:308,inner:6.25,outer:11.5};
export const accesses=[158,266];
export const pier={x:684,y:220,half:4,level:3.85,head:756,end:786,south:205,north:240};
export const shops=[
  {kind:'helados',porch:0,x:653,y:180,w:6.5,d:9,h:3.65,sign:'HELADOS',paint:'327976'},
  {kind:'cafe',porch:2.83,x:654,y:217,w:8,d:13,h:4.15,sign:'CAFE CLARA',paint:'a34b33'},
  {kind:'surf',porch:1.64,x:648,y:246,w:6,d:7,h:3.04,sign:'SURF',paint:'365575'}
];
export const restaurant={x:770,y:231.5,w:13,d:13,h:4.45,sign:'LA MAREA',paint:'19585a'};
export const pierHeight=x=>2.01+Math.min(1,Math.max(0,(x-pier.x)/34))*(pier.level-2.01);
export function pierDeck(x,y){
  if(x<pier.x||x>pier.end||y<pier.south||y>pier.north)return null;
  if(x>=pier.head||Math.abs(y-pier.y)<=pier.half)return pierHeight(x);
  return null;
}
export function paseoPaving(x,y){
  if(x<641||x>790||y<140||y>310)return 0;
  if(pierDeck(x,y)!=null)return 1;
  const dx=x-coastRoad(y);
  if(dx>=0){
    if(y<walk.south||y>walk.north)return 0;
    if(Math.abs(y-pier.y)<=10&&x<=pier.x)return 1;
    if(accesses.some(a=>Math.abs(y-a)<2.1)&&dx<20)return 1;
    return +(dx>walk.inner-.6&&dx<walk.outer+.6);
  }
  return +shops.some(s=>x>=s.x-s.w/2-1&&Math.abs(y-s.y)<(x<s.x+s.w/2+4?s.d/2+1.5:2.1));
}
// Two offshore rubble mounds, open at both ends. The central corridor stays
// clear for boats crossing under the pier.
export const reefs=[{x:747,y:166,half:23},{x:737,y:280,half:26}];
export const reefX=(r,y)=>r.x-.013*(y-r.y)**2;
export function reefLee(x,y){
  if(y<115||y>335||x<670||x>750)return 0;
  const r=reefs[y<220?0:1],d=reefX(r,y)-x;
  return .86*smooth((d+2)/10)*smooth((80-d)/42)*smooth((r.half+9-Math.abs(y-r.y))/16);
}
// The CPU and the sea shader sample the same lee, including its soft ends.
export const reefShader=`
float reefLee(vec2 xy){
  vec3 r=xy.y<220.?vec3(${reefs[0].x}.,${reefs[0].y}.,${reefs[0].half}.):vec3(${reefs[1].x}.,${reefs[1].y}.,${reefs[1].half}.);
  float dy=abs(xy.y-r.y),d=r.x-.013*dy*dy-xy.x;
  return .86*smoothstep(-2.,8.,d)*(1.-smoothstep(38.,80.,d))*smoothstep(-9.,7.,r.z-dy);
}`;

// A level landing in front of the pier, merging into the gently cross-sloped
// walk on either side. Use this same profile for the slabs and the suspension.
export function walkHeight(y,offset,height){
  const z=height(coastRoad(y)+walk.inner,y)+.095-.016*(offset-walk.inner);
  return z+(pierHeight(pier.x)-z)*smooth((17-Math.abs(y-pier.y))/7);
}
export function shopAccess(s,height){
  const door=s.x+s.w/2,end=coastRoad(s.y)-4.58;
  return {door,start:door+3.86,end,z:height(s.x,s.y)+.14,foot:height(end,s.y)+.035};
}
export function paseoHeight(x,y,height){
  if(x<641||x>705||y<walk.south||y>walk.north)return null;
  const dx=x-coastRoad(y);
  if(dx<0){
    for(const s of shops){
      const dy=Math.abs(y-s.y);
      if(dy>s.d/2+1||x<s.x-s.w/2)continue;
      const {start,end,z,foot}=shopAccess(s,height);
      if(x<=start)return z;
      if(dy<=1.85&&x<=end)return z+(foot-z)*(x-start)/(end-start);
    }
    return null;
  }
  if(dx>=walk.inner&&(dx<=walk.outer||x<=pier.x&&Math.abs(y-pier.y)<=10))return walkHeight(y,dx,height);
  if(dx>=4.4&&dx<walk.inner&&(Math.abs(y-pier.y)<=10||accesses.some(a=>Math.abs(y-a)<=1.8))){
    const road=height(coastRoad(y)+4.4,y);
    return road+(walkHeight(y,walk.inner,height)-road)*(dx-4.4)/(walk.inner-4.4);
  }
  if(dx>walk.outer&&dx<20&&accesses.some(a=>Math.abs(y-a)<=1.8)){
    const z=walkHeight(y,walk.outer,height);
    return z+(height(coastRoad(y)+20,y)-z)*(dx-walk.outer)/(20-walk.outer);
  }
  return null;
}
