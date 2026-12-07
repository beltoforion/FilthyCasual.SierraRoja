// "Tornado here": the supercell's tornado is brought to a place and wanders on from there.
//
// The storm's place is a function of its clock alone (storm-track.js): the renderer shifts
// the whole supercell there with one uniform (cellShift), the damage is laid along it and
// the wind blows from it. So moving the storm costs nothing and builds nothing: this track
// wraps the storm's own and, from the moment of the move on, answers with a new way that
// starts at the chosen place. Before that moment it is the storm's own track, so a visit
// that comes back a few seconds earlier sees the move again; "Reset Environment" sends the
// storm home to where it was born (home()).
//
// A storm that is in the sky when it is called does not jump: its tornado lifts, the
// cell sweeps across to the new place in a few seconds, and the tornado touches down
// there. The new way avoids nothing that stands on the land: it is steered like the
// storm's own track, in slow meanders, and turns only before the sea and the edge of the
// map, beyond which there is no world. The move is kept in the browser's store, like the
// storm's clock.
import {stormDistance,stormSpeed} from './storm-track.js';
import {shoreline} from './regions.js';

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// Seconds: the tornado lifts where it was, and touches down where it has been brought.
export const liftTime=.8,touchdown=4;
const browserStore=()=>{try{return globalThis.localStorage??null}catch{return null}};

// track: the storm's own (makeStormTrack). store: where the move is kept ({getItem,setItem,removeItem}).
export function makeRoamingStorm(track,{store=browserStore(),key='splatdrive-tornado'}={}){
  const box=track.box;
  // Land the tornado may stand on: inside the map by `inset`, and that far from the sea.
  const open=(x,y,inset)=>x>box.x0+inset&&x<box.x1-inset&&y>box.y0+inset&&y<box.y1-inset&&x<shoreline(y)-inset;
  // The move: when (t0), from where (fx,fy,life) in how many seconds (sweep; 0 for a storm
  // that was not in the sky), to where (x0,y0) heading where (h0); and the way from there
  // as points 4 m apart, grown as far as needed.
  let move=null;
  const ds=4,radius=190;
  function extend(m,far){
    while(m.count<2||(m.count-1)*ds<far+40){
      if(m.count===m.xs.length){
        const grow=a=>{const b=new Float64Array(a.length*2);b.set(a);return b};
        m.xs=grow(m.xs);m.ys=grow(m.ys);
      }
      const s=m.count*ds;
      // Slow meanders of its own; before the sea or the map's edge it turns to the open side.
      let turn=(.55*Math.sin(s/330+m.phase)+.35*Math.sin(s/141+2.3*m.phase))*ds/radius;
      const ahead=a=>[90,180,280].every(l=>open(m.x+l*Math.cos(m.h+a),m.y+l*Math.sin(m.h+a),90));
      if(!ahead(0)){
        const left=[.4,.8,1.2,1.7,2.3].findIndex(a=>ahead(a)),right=[.4,.8,1.2,1.7,2.3].findIndex(a=>ahead(-a));
        turn=(right<0||left>=0&&left<=right?1:-1)*ds/(.6*radius);
      }
      m.h+=turn;m.x+=ds*Math.cos(m.h);m.y+=ds*Math.sin(m.h);
      m.xs[m.count]=m.x;m.ys[m.count]=m.y;m.count++;
    }
  }
  function begin(k){
    const m={...k,x:k.x0,y:k.y0,h:k.h0,phase:(Math.abs(k.x0*.0131+k.y0*.0173)%1)*6.283,xs:new Float64Array(1024),ys:new Float64Array(1024),count:1};
    m.xs[0]=k.x0;m.ys[0]=k.y0;
    return m;
  }
  const fields=['t0','fx','fy','life','sweep','x0','y0','h0'];
  const keep=()=>{
    try{if(move)store?.setItem(key,JSON.stringify(fields.map(f=>move[f])));else store?.removeItem(key)}catch{}
  };
  try{
    const kept=JSON.parse(store?.getItem(key)??'null');
    if(Array.isArray(kept)&&kept.length===fields.length&&kept.every(Number.isFinite)&&open(kept[5],kept[6],0))
      move=begin(Object.fromEntries(fields.map((f,i)=>[f,kept[i]])));
  }catch{}
  const storm={
    box,waypoints:track.waypoints,
    // Where the tornado is at storm time t {x,y,heading,speed,distance,life}, as the storm's own track tells it.
    at(t){
      if(!move||t<move.t0)return track.at(t);
      const m=move,since=t-m.t0,speed=stormSpeed(t),distance=stormDistance(t);
      if(since<m.sweep){
        // On its way across: the tornado lifts, then the cell sweeps over to the new place.
        const u=clamp((since-liftTime)/(m.sweep-liftTime),0,1),e=u*u*u*(u*(6*u-15)+10);
        return {x:m.fx+(m.x0-m.fx)*e,y:m.fy+(m.y0-m.fy)*e,heading:Math.atan2(m.y0-m.fy,m.x0-m.fx),speed,distance,
          life:m.life*(1-smoothstep(0,liftTime,since))};
      }
      const from=m.t0+m.sweep,s=distance-stormDistance(from);
      extend(m,s+16);
      const i=Math.min(m.count-2,Math.floor(s/ds)),f=s/ds-i,j=Math.max(0,i-2),k=Math.min(m.count-1,i+3);
      const x=m.xs[i]+(m.xs[i+1]-m.xs[i])*f,y=m.ys[i]+(m.ys[i+1]-m.ys[i])*f;
      return {x,y,heading:Math.atan2(m.ys[k]-m.ys[j],m.xs[k]-m.xs[j]),speed,distance,
        life:smoothstep(0,touchdown,t-from)*smoothstep(15,110,shoreline(y)-x)};
    },
    // Points of the way from storm time t0 to t1, about every `step` metres (for maps and tests).
    points(t0,t1,step=20){
      if(!move||t1<move.t0)return track.points(t0,t1,step);
      const out=t0<move.t0?track.points(t0,move.t0,step):[];
      for(let t=Math.max(t0,move.t0);t<=t1;t+=step/9){const p=storm.at(t);out.push([p.x,p.y])}
      return out;
    },
    // Brings the tornado to (x,y) at storm time t, to move on towards `heading` (radians from
    // +X). from: {x,y}; a place in the sea or off the map is drawn back towards it until it
    // lies on land. shown: whether the storm is in the sky now (then it sweeps across).
    // Returns the place {x,y}, or null if there is no land on that line.
    moveTo(x,y,t,{heading=0,from=null,shown=false}={}){
      const ox=from?.x??x,oy=from?.y??y,far=Math.hypot(x-ox,y-oy);
      let spot=null;
      for(let back=0;back<=far&&!spot;back+=25){
        const k=far>0?1-back/far:1,px=ox+(x-ox)*k,py=oy+(y-oy)*k;
        if(open(px,py,60))spot=[px,py];
        if(!far)break;
      }
      if(!spot)return null;
      const now=storm.at(t);
      move=begin({t0:t,fx:now.x,fy:now.y,life:now.life,x0:spot[0],y0:spot[1],h0:wrap(heading),
        sweep:shown?clamp(liftTime+1.2+Math.hypot(spot[0]-now.x,spot[1]-now.y)/700,liftTime+1.5,6):0});
      keep();
      return {x:spot[0],y:spot[1]};
    },
    // The storm goes back to its own track.
    home(){if(move){move=null;keep()}},
    // Whether the tornado has been brought somewhere: when, and where to.
    get moved(){return move?{t:move.t0,x:move.x0,y:move.y0,sweep:move.sweep}:null},
  };
  return storm;
}
