// Fixed 10 Hz dynamics. Damage and snow persist in the world's shared maps.
import {smooth} from './regions.js';
import {tsunamiGrid} from './tsunami-flow.js';

const names={sand:'Sandstorm',snow:'Avalanche'};
const {sin,cos,hypot,abs,min,max}=Math;
const {x0,y0,nx,ny,dx}=tsunamiGrid;
const inside=(x,y)=>x>x0+40&&x<x0+(nx-1)*dx-40&&y>y0+40&&y<y0+(ny-1)*dx-40;
const dir=a=>Math.round(a*128/Math.PI)&255;
const tick=.1;

export function makeDisasters(route){
  const water=route.hydrology,events=new Map(),trail=[];
  let clock=0,owed=0,serial=0;
  const ground=(x,y)=>water.bedAt(x,y);
  // Scan ahead first. Prefer a slope facing the observer, with enough
  // relief for a runout. A distant release is preferable to a flat road.
  function release(view){
    const a=Math.PI/2-view.angle;
    let best=null,score=-Infinity;
    for(const d of [45,82,135,210,320,480,720]){
      for(let j=0;j<12;j++){
        const angle=a+(j%2?1:-1)*Math.ceil(j/2)*Math.PI/6;
        const x=view.x+d*cos(angle),y=view.y+d*sin(angle);
        if(!inside(x,y))continue;
        const z=ground(x,y);
        if(z<4)continue;
        const gx=ground(x-9,y)-ground(x+9,y),gy=ground(x,y-9)-ground(x,y+9);
        const slope=hypot(gx,gy)/18;
        if(slope<.12)continue;
        const heading=Math.atan2(gy,gx),drop=z-ground(x+30*cos(heading),y+30*sin(heading));
        if(drop<3)continue;
        const pack=water.snowAt(x,y);
        const s=min(23,drop)+8*cos(angle-a)-5*cos(heading-angle)-.035*d+15*pack;
        if(s>score){best={x,y,heading,pack};score=s}
      }
      if(score>18)break;
    }
    return best;
  }
  function start(kind,view){
    if(!Object.hasOwn(names,kind)||events.has(kind)||route.heal?.active||!water.water)return null;
    const e={kind,x:view.x,y:view.y,t:0,fronts:[]};
    if(kind==='sand'){
      const a=Math.PI/2-(view.angle??0);
      // An incoming 1.8 km front, perpendicular to the line of sight.
      Object.assign(e,{ux:cos(a),uy:sin(a),distance:335,z:max(0,ground(view.x,view.y))});
    }else{
      const p=release(view);
      if(!p)return null;
      e.x=p.x;e.y=p.y;
      // In dry weather, start the avalanche with one local slab.
      if(p.pack<.3){water.seedSlab(p.x,p.y);e.seeded=true}
      for(const side of [0,-1,1]){
        e.fronts.push({x:p.x-10*side*sin(p.heading),y:p.y+10*side*cos(p.heading),
          angle:p.heading+.22*side,speed:13,width:10,travel:0,mark:-10,stopped:false});
      }
    }
    events.set(kind,e);
    return e;
  }
  function puff(f){
    const {x,y,width,angle,speed}=f;
    trail.push({x,y,z:ground(x,y),width,angle,speed:f.stopped?0:speed,born:clock,seed:serial++,life:4});
  }
  function advanceFront(e,f){
    // Sample a fan down the live terrain every few metres. The kinetic
    // head carries debris over small ridges and decays on the runout.
    if(f.travel-f.mark>=5){
      const z=ground(f.x,f.y);
      let best=-Infinity,angle=f.angle;
      for(const k of [-2,-1,0,1,2]){
        const a=f.angle+k*.28;
        const score=z-ground(f.x+12*cos(a),f.y+12*sin(a))-.35*k*k;
        if(score>best){best=score;angle=a}
      }
      f.angle=angle;f.mark=f.travel;
      const r=f.width*1.25,load=min(255,155+f.speed*6),direction=dir(angle);
      route.impacts.storm(f.x,f.y,r,(X,Y)=>{
        const w=1-smooth((hypot(X-f.x,Y-f.y)/r-.55)/.45);
        return {wind:w*load,dir:direction,scour:w*16};
      });
      puff(f);
    }
    const distance=f.speed*tick,x=f.x+distance*cos(f.angle),y=f.y+distance*sin(f.angle);
    const z=ground(x,y),drop=ground(f.x,f.y)-z;
    f.speed=min(42,Math.sqrt(max(0,f.speed*f.speed+19.62*(drop-.12*distance))));
    water.pushSlab(f.x,f.y,x,y);
    f.x=x;f.y=y;f.z=z;f.slope=drop/max(distance,.1);f.travel+=distance;
    f.width=min(16,f.width+distance*.036);
    if(f.speed<1.5||!inside(x,y)||z<-.5||e.t>32||f.travel>520){
      f.stopped=true;
      puff(f);
    }
  }
  function advance(){
    clock+=tick;
    for(const [kind,e] of events){
      e.t=Math.round((e.t+tick)*10)/10;
      let done=false;
      if(kind==='sand'){e.distance=335-29*e.t;done=e.t>=53}
      else{
        for(const f of e.fronts)if(!f.stopped)advanceFront(e,f);
        done=e.fronts.every(f=>f.stopped);
      }
      if(done)events.delete(kind);
    }
    let n=0;
    for(const p of trail)if(clock-p.born<p.life)trail[n++]=p;
    trail.length=n;
  }
  function sandAt(x,y,z=0){
    const e=events.get('sand');
    if(!e)return 0;
    const a=x-e.x,b=y-e.y,along=a*e.ux+b*e.uy-e.distance,side=b*e.ux-a*e.uy;
    return smooth((along+32)/70)*smooth((640-along)/205)*smooth((910-abs(side))/160)*
      smooth((e.z+168-z)/90)*smooth(e.t/2)*smooth((53-e.t)/4);
  }
  function step(dt,vehicle){
    if(dt<=0||(!events.size&&!trail.length))return;
    owed+=dt;
    while(owed+1e-9>=tick){owed-=tick;advance()}
    if(!vehicle||vehicle.airborne)return;
    const {x,y,z}=vehicle;
    const sand=events.get('sand');
    if(sand){
      const gust=dt*sandAt(x,y,z)*(3.4+sin(sand.t*2));
      vehicle.vx-=gust*sand.ux;vehicle.vy-=gust*sand.uy;
    }
    const avalanche=events.get('snow');
    if(!avalanche)return;
    for(const f of avalanche.fronts){
      const w=1-hypot(f.x-x,f.y-y)/f.width;
      if(w<=0||f.stopped||abs(z-ground(x,y))>7)continue;
      const drag=1-Math.exp(-w*dt*3);
      vehicle.vx+=(cos(f.angle)*f.speed-vehicle.vx)*drag;
      vehicle.vy+=(sin(f.angle)*f.speed-vehicle.vy)*drag;
    }
  }
  function sandWind(x,y){
    const s=events.get('sand');
    if(!s)return null;
    const speed=29*sandAt(x,y);
    return speed>1?{to:[-s.ux*speed,-s.uy*speed],source:'sandstorm'}:null;
  }
  function status(){
    if(!events.size)return null;
    return [...events.keys()].map(k=>names[k]).join(' · ');
  }
  // The damage maps save the wake. Only the moving fronts and their clocks go here.
  function save(){
    return events.size?{events:[...events.values()],clock,owed,serial}:null;
  }
  function restore(data){
    if(!data)return;
    for(const e of data.events)if(Object.hasOwn(names,e.kind))events.set(e.kind,e);
    clock=data.clock;owed=data.owed;serial=data.serial;
  }
  function beginHeal(){events.clear();trail.length=0;clock=owed=serial=0}
  return {start,step,events,trail,sandAt,sandWind,status,save,restore,beginHeal,endHeal(){},
    get active(){return !!(events.size||trail.length)},get tickTime(){return clock},get time(){return clock+owed},names};
}
