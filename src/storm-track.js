// The tornado's way through the world, and the trail of devastation it leaves.
//
// While the Supercell button is on, the storm's own clock runs (storm time, in
// seconds; stored with the world memory), and the whole supercell travels with
// its tornado at 6 to 12 m/s. Where it is is a fixed function of storm time: a
// smooth track through a chain of waypoints (first a hand-laid opening across
// the savanna, the Camino de la Sabana, the shrine, the autumn wood, the fields
// and the western edge of Puerto Sol, then waypoints drawn from a fixed
// sequence of random numbers), meandering slowly to either side. The track
// keeps to the land inside the world's map: away from the sea, out of the
// Yosemite valley and the heart of the town. Now and then the tornado weakens
// and lifts for a while (stormLife), then touches down again further on.
//
// The damage is written into the world-wide impact map (meteor.js), a few
// times a second, as the tornado moves: for every cell the strongest wind so
// far, the direction it blew then and how bare it scoured the ground. Every
// splat reads its cell with the one texel fetch it already makes for craters.
// Nothing is added to the world and nothing is forgotten: the map has a fixed
// size, and the storm passing again only adds.
import {divideDistance} from './granite-valley.js';
import {shoreline} from './regions.js';
import {tornadoSite} from './supercell.js';
import {mapBox} from './meteor.js';

const tau=2*Math.PI,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
// Speed [m/s] at storm time t: between 6 and 12, changing slowly.
const wave=[[2.2,tau/173,.3],[.75,tau/61,1.1]];
export function stormSpeed(t){return wave.reduce((v,[a,w,p])=>v+a*Math.sin(w*Math.max(0,t)+p),9)}
// How far the tornado has travelled by storm time t: the integral of stormSpeed.
export function stormDistance(t){
  t=Math.max(0,t);
  return wave.reduce((s,[a,w,p])=>s+a/w*(Math.cos(p)-Math.cos(w*t+p)),9*t);
}
// How strong the tornado is after travelling s metres (0 lifted, 1 full): it
// strengthens and weakens over kilometres, and about every twenty kilometres it
// lifts for one or two. At the start it stands at full strength.
export function stormLife(s){
  const base=1.05+.3*Math.sin(s/1900+.4)+.22*Math.sin(s/530+2.1);
  return clamp(base-.98*Math.pow(Math.max(0,Math.sin(s/3100-1.2)),16),0,1);
}

// The tornado's vortex: radius of the strongest wind, how far damage reaches,
// the turning speed there [m/s], and its suction vortices (three small, violent
// whirls orbiting inside the core, which carve the looping, cycloidal marks).
export const stormCore=26,stormReach=78;
const swirlSpeed=70,suction={count:3,orbit:.62*stormCore,spin:2.3,radius:6.5};
// Storm time between two writes of the main vortex, and between two of the suction vortices [s].
export const stormStep=.25;
const fineSteps=5;

const hash=(a,b)=>{
  let h=Math.imul(a|0,374761393)^Math.imul(b+1,668265263);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
};
// Retain the waypoint exclusion box for deterministic storm tracks in saved games.
export const nearValley=(x,y,m=0)=>m>0?x> -1510-m&&x< -838+m&&Math.abs(y+1010)<228+m:divideDistance(x,y)<0;
const townHeart=(x,y)=>x>362&&x<520&&Math.abs(y)<100;
// The opening: from the foot of the storm over the savanna and the Camino de la Sabana,
// through the shrine in the cherry valley, the autumn wood, the rye and corn at the
// western edge of Puerto Sol, the hay meadow and the lavender, then west.
const opening=[[tornadoSite.x,tornadoSite.y],[40,1330],[335,995],[150,560],[262,250],[338,20],[235,-275],[-110,-185],[-440,-60]];

// The track for a world: at(t) gives the tornado's foot at storm time t
// {x,y,heading (radians from +X),speed,distance,life}.
// The tornado's country ends in the south and west where it did before the river valley was
// built (waters.js): the lanes down there do not draw it over the Río Bermejo and the Ría,
// and its track stays the one it was.
const stormSouth=-1410,stormWest=-3369;
export function makeStormTrack(route,{box=mapBox(route)}={}){
  if(box.y0<stormSouth||box.x0<stormWest)box={...box,x0:Math.max(box.x0,stormWest),y0:Math.max(box.y0,stormSouth)};
  // Somewhere the tornado may be: inside the map by `inset`, that far and more from the sea.
  const open=(x,y,inset)=>x>box.x0+inset&&x<box.x1-inset&&y>box.y0+inset&&y<box.y1-inset
    &&x<shoreline(y)-inset-120&&!nearValley(x,y,inset)&&!townHeart(x,y);
  const clear=(a,b)=>{
    const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/20);
    for(let k=1;k<=n;k++)if(!open(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n,120))return false;
    return true;
  };
  const hubs=[[-1900,600],[-300,700],[-2600,-300],[-200,-450],[-2400,1300]];
  const ways=opening.map(p=>[...p]);
  // The waypoint after the last: 650 to 1400 m on, turning by at most 100° where it can.
  function nextWay(){
    const k=ways.length,last=ways[k-1],prev=ways[k-2],dir=Math.atan2(last[1]-prev[1],last[0]-prev[0]);
    for(let a=0;a<96;a++){
      const turn=(hash(k,3*a)-.5)*2*(a<48?1.:1.75),len=650+750*hash(k,3*a+1);
      const p=[last[0]+len*Math.cos(dir+turn),last[1]+len*Math.sin(dir+turn)];
      if(open(p[0],p[1],260)&&clear(last,p))return p;
    }
    return hubs.find(p=>Math.hypot(p[0]-last[0],p[1]-last[1])>300&&clear(last,p))??hubs[0];
  }
  // The track as points 4 m apart (xs, ys) with their distance along it (cum).
  let xs=new Float64Array(4096),ys=new Float64Array(4096),cum=new Float64Array(4096),count=0;
  function push(x,y){
    if(count===xs.length){
      const grow=a=>{const b=new Float64Array(a.length*2);b.set(a);return b};
      xs=grow(xs);ys=grow(ys);cum=grow(cum);
    }
    cum[count]=count?cum[count-1]+Math.hypot(x-xs[count-1],y-ys[count-1]):0;
    xs[count]=x;ys[count]=y;count++;
  }
  // The track is steered like a vehicle: towards the next waypoint, never turning
  // tighter than `radius`, with slow meanders to either side that settle as it nears
  // the waypoint. A waypoint is passed within `reach`, or given up once it lies
  // behind; then the next one is drawn.
  const ds=4,radius=220,reach=30;
  let x=ways[0][0],y=ways[0][1],h=Math.atan2(ways[1][1]-y,ways[1][0]-x),aim=1;
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  function extend(){
    if(!count)push(x,y);
    for(let n=0;n<256;n++){
      while(ways.length<=aim+1)ways.push(nextWay());
      let [wx,wy]=ways[aim],d=Math.hypot(wx-x,wy-y),off=wrap(Math.atan2(wy-y,wx-x)-h);
      if(d<reach||d<2.2*radius&&Math.abs(off)>1.75){aim++;[wx,wy]=ways[aim];d=Math.hypot(wx-x,wy-y);off=wrap(Math.atan2(wy-y,wx-x)-h)}
      const s=cum[count-1],meander=(.3*Math.sin(s/310+1.3)+.18*Math.sin(s/123+.4))*smoothstep(150,600,d);
      let turn=wrap(off+meander);
      // Where the way ahead leaves the land or the map, it turns away as hard as it can,
      // to the side that is open; beyond the waypoint only the map's edge, the valley and
      // the heart of the town count (a waypoint may lie near the coast).
      const ahead=a=>[100,200,320,440].every(l=>{
        const px=x+l*Math.cos(h+a),py=y+l*Math.sin(h+a);
        return l>d+80?px>box.x0+110&&px<box.x1-110&&py>box.y0+110&&py<box.y1-110&&!nearValley(px,py,110)&&!townHeart(px,py):open(px,py,110);
      });
      if(count>60&&(!ahead(0)||!ahead(clamp(turn,-.5,.5)))){
        const left=[.3,.6,.9,1.2,1.6,2].findIndex(a=>ahead(a)),right=[.3,.6,.9,1.2,1.6,2].findIndex(a=>ahead(-a));
        turn=left<0&&right<0?(off>=0?1:-1):right<0||left>=0&&(left<right||left===right&&off>=0)?1:-1;
      }
      h+=clamp(turn,-ds/radius,ds/radius);
      x+=ds*Math.cos(h);y+=ds*Math.sin(h);
      push(x,y);
    }
  }
  // Index of the last point at or before distance s.
  let hint=0;
  function find(s){
    while(count<2||cum[count-1]<s+40)extend();
    if(cum[hint]>s)hint=0;
    let lo=hint,hi=count-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(cum[mid]<=s)lo=mid;else hi=mid}
    return hint=lo;
  }
  function at(t){
    const s=stormDistance(t),i=find(s),f=(s-cum[i])/Math.max(1e-6,cum[i+1]-cum[i]);
    const x=xs[i]+(xs[i+1]-xs[i])*f,y=ys[i]+(ys[i+1]-ys[i])*f;
    const j=Math.max(0,i-2),k=i+3;find(s+16);
    const heading=Math.atan2(ys[k]-ys[j],xs[k]-xs[j]);
    // The tornado dies down towards the coast (the track keeps away from it).
    const life=stormLife(s)*smoothstep(130,330,shoreline(y)-x);
    return {x,y,heading,speed:stormSpeed(t),distance:s,life};
  }
  return {at,box,waypoints:ways,
    // Points of the track from storm time t0 to t1, every `step` metres (for maps and tests).
    points(t0,t1,step=20){
      const out=[];
      for(let s=stormDistance(t0),end=stormDistance(t1);s<=end;s+=step){const i=find(s);out.push([xs[i],ys[i]])}
      return out;
    }};
}

// The wind of the vortex at offset (dx,dy) from its centre, for a storm moving with
// velocity (vx,vy): it turns anticlockwise (strongest at stormCore), draws inwards
// and is carried along. Returns [wx,wy].
function vortexWind(dx,dy,vx,vy){
  const r=Math.hypot(dx,dy)||1e-3,vt=swirlSpeed*(r<stormCore?r/stormCore:Math.pow(stormCore/r,.7));
  const cx=dx/r,cy=dy/r;
  return [-cy*vt-.35*cx*vt+vx,cx*vt-.35*cy*vt+vy];
}
const byte=v=>Math.round(255*clamp(v,0,1));
const direction=(x,y)=>Math.round(Math.atan2(y,x)/tau*256)&255;

// Writes the tornado's damage into the impact map as storm time goes on. The vortex
// is laid every stormStep seconds of storm time and its suction vortices five times
// as often, always at the same moments, so the damage is the same however the
// frames fall. advance(t) writes everything up to storm time t; resume(t) marks
// what a restored map already holds. Only adds: the strongest wind a cell has
// taken stays, with the direction it blew then.
export function makeStormDamage(map,track){
  let done=-1;
  function lay(n){
    const t=n*stormStep,p=track.at(t);
    if(p.life<.06)return 0;
    const vx=p.speed*Math.cos(p.heading),vy=p.speed*Math.sin(p.heading),sx=-Math.sin(p.heading),sy=Math.cos(p.heading);
    let cells=map.storm(p.x,p.y,stormReach,(px,py)=>{
      const dx=px-p.x,dy=py-p.y,r=Math.hypot(dx,dy);
      const [wx,wy]=vortexWind(dx,dy,vx,vy);
      const d=clamp((Math.hypot(wx,wy)-18)/63,0,1)*p.life*(1-smoothstep(.55*stormReach,stormReach,r));
      if(d<.02)return null;
      // Bare soil in the core, in streaks along the track.
      const side=dx*sx+dy*sy,streak=.5+.5*Math.sin(.55*side+2*Math.sin(.13*side));
      return {wind:byte(d),dir:direction(wx,wy),scour:byte(smoothstep(.72,1,d)*(.3+.7*streak))};
    });
    // The suction vortices: each orbits the core and, where it runs, tears the ground bare.
    if(p.life>.45)for(let f=0;f<fineSteps;f++){
      const tf=t+f*stormStep/fineSteps,q=f?track.at(tf):p;
      for(let k=0;k<suction.count;k++){
        if(Math.sin(.13*tf+2.1*k)<-.3)continue;
        const a=suction.spin*tf+k*tau/suction.count,ox=suction.orbit*Math.cos(a),oy=suction.orbit*Math.sin(a);
        const cx=q.x+ox,cy=q.y+oy,qvx=q.speed*Math.cos(q.heading),qvy=q.speed*Math.sin(q.heading);
        // The whirl's own swirl on top of the wind of the vortex at its place.
        const [bx,by]=vortexWind(ox,oy,qvx,qvy);
        cells+=map.storm(cx,cy,suction.radius,(px,py)=>{
          const dx=px-cx,dy=py-cy,r=Math.hypot(dx,dy)||1e-3,core=1-smoothstep(2.5,suction.radius,r);
          if(core<=0)return null;
          const wx=bx-dy/r*30*core,wy=by+dx/r*30*core;
          return {wind:byte(q.life*(.8+.2*core)),dir:direction(wx,wy),scour:byte(q.life*core)};
        });
      }
    }
    return cells;
  }
  return {
    advance(t){
      let cells=0;
      for(const last=Math.floor(t/stormStep+1e-9);done<last;)cells+=lay(++done);
      return cells;
    },
    resume(t){done=Math.floor(t/stormStep+1e-9)},
    reset(){done=-1},
    get written(){return done*stormStep}
  };
}

// The place to watch the tornado from at storm time t: on a road about 600 m in
// front of it (where it is heading), the car turned to face it; without such a road,
// on the track itself 600 m ahead.
export function stormView(route,track,t){
  const p=track.at(t),hx=Math.cos(p.heading),hy=Math.sin(p.heading);
  let best=null,score=Infinity;
  for(const r of route.roads)for(const [x,y] of r.points){
    const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);
    if(d<450||d>800)continue;
    const ahead=(dx*hx+dy*hy)/d;
    if(ahead<.5)continue;
    const s=Math.abs(d-600)+250*(1-ahead);
    if(s<score){score=s;best=[x,y]}
  }
  if(!best){const q=track.at(t+600/Math.max(6,p.speed));best=[q.x,q.y]}
  return {x:best[0],y:best[1],angle:Math.atan2(p.x-best[0],p.y-best[1])};
}

// The height the storm's cloud rides at over the land: the ground under the tornado,
// smoothed over 300 m, so the cloud does not bob over every hill.
export function stormLand(surface,x,y){
  let sum=surface(x,y)*2;
  for(let k=0;k<8;k++)sum+=surface(x+300*Math.cos(k*tau/8),y+300*Math.sin(k*tau/8));
  return sum/10;
}
