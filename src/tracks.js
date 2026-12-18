// Tyre tracks. Every wheel that rolls over loose ground presses the ground in a
// 25 cm grid; each further pass presses it deeper until the rut is worn in.
// Snow has its own layer: wheels push it aside wherever it lies, falling snow
// fills those tracks again, and the ruts in the ground beneath stay as they are
// (they show again once the snow has melted). The world forgets nothing. The splats of the ground read this map in
// the shader: soil darkens and sinks, grass lies flat, snow is pushed aside.
// The same grid records where the body of the car has pushed through plants
// and in which direction: crops and shrubs standing there are drawn bent over.
// Nothing is added: the existing splats of the plants are turned in the shader.
//
// "Reset Environment" (heal.js) does not wipe the map at once: the tiles as they
// were go aside as the old tiles, which the shader fades away behind the front of
// the healing wave, and driving goes on in fresh tiles: what is pressed during the
// wave is new and stays. Once the wave is over the old tiles are dropped.
import {healTimes} from './heal.js';
export const trackCell=.25,trackTile=64,trackSlots=8;
export const tileSpan=trackCell*trackTile;

export function makeTracks(){
  // dirty: tiles the GPU window must upload again; changed: tiles to store.
  const tiles=new Map(),dirty=new Set(),changed=new Set();
  // The tiles from before the healing wave, while it runs (never changed, never stored).
  const old=new Map();
  let healing=0,time=0,sweepTiles=null;
  // Only process one resident tile per frame. Unloaded tiles catch up on
  // restore. The tyre ruts and snow layer are independent of bent plants.
  function straighten(k,t){
    if(t.bentAt==null)return;
    const steps=Math.floor((time-t.bentAt)/30);
    if(steps<=0)return;
    let left=false;
    for(let i=0;i<t.bend.length;i++)if(t.bend[i]){
      t.bend[i]=Math.max(0,t.bend[i]-26*steps);
      if(t.bend[i])left=true;else t.dir[i]=0;
    }
    t.bentAt=left?t.bentAt+30*steps:null;
    dirty.add(k);changed.add(k);
  }
  function recover(now){
    time=now;
    if(!tiles.size)return;
    sweepTiles??=tiles.entries();
    const item=sweepTiles.next();
    if(item.done)sweepTiles=null;
    else straighten(item.value[0],item.value[1]);
  }
  const touch=(k,t)=>{dirty.add(k);changed.add(k);t.touched=Date.now()};
  // Per vehicle and wheel: last contact point and the cells it pressed recently,
  // so one pass presses a cell once however slowly the wheel crosses it.
  const vehicles=new Map();
  const key=(tx,ty)=>tx+','+ty;
  function tile(tx,ty){
    const k=key(tx,ty);
    let t=tiles.get(k);
    if(!t){t={tx,ty,data:new Uint8Array(trackTile*trackTile),bend:new Uint8Array(trackTile*trackTile),dir:new Uint8Array(trackTile*trackTile),snow:new Uint8Array(trackTile*trackTile)};tiles.set(k,t)}
    return t;
  }
  // soil: press the ground itself; snow: push the snow aside.
  function press(ix,iy,amount,seen,soil,snow){
    const id=ix*1048576+iy;
    if(seen.includes(id))return;
    seen.push(id);if(seen.length>48)seen.shift();
    const tx=Math.floor(ix/trackTile),ty=Math.floor(iy/trackTile),t=tile(tx,ty);
    const i=(iy-ty*trackTile)*trackTile+(ix-tx*trackTile);
    if(soil)t.data[i]=Math.min(255,t.data[i]+amount);
    if(snow)t.snow[i]=Math.min(255,t.snow[i]+amount);
    touch(key(tx,ty),t);
  }
  // Presses the path of each wheel since the last call. wheels: [{x,y,down,dig}],
  // dig 1 for a rolling tyre, more for one that spins or slides.
  function rollWheels(id,wheels,soil,snow){
    let state=vehicles.get(id);
    if(!state){state={last:[],recent:wheels.map(()=>[])};vehicles.set(id,state)}
    wheels.forEach(({x,y,down,dig},w)=>{
      const from=state.last[w];state.last[w]=[x,y];
      if(!from||!down)return;
      const d=Math.hypot(x-from[0],y-from[1]);
      if(d<.01||d>3)return;
      // The tyre is a band along its path. A cell is pressed by the share of it the band
      // covers, so the ruts read from the grid lie where the wheels ran and run smoothly
      // in any direction instead of in steps of a cell.
      const amount=32*dig,half=.10*Math.min(1.6,dig),c=trackCell/2,reach=half+c;
      const ux=(x-from[0])/d,uy=(y-from[1])/d;
      for(let s=0;s<=d;s+=.1){
        const px=from[0]+(x-from[0])*s/d,py=from[1]+(y-from[1])*s/d;
        const x0=Math.floor((px-reach)/trackCell),x1=Math.floor((px+reach)/trackCell);
        const y0=Math.floor((py-reach)/trackCell),y1=Math.floor((py+reach)/trackCell);
        for(let iy=y0;iy<=y1;iy++)for(let ix=x0;ix<=x1;ix++){
          const cx=(ix+.5)*trackCell-px,cy=(iy+.5)*trackCell-py;
          // Wait until the wheel is beside the cell: only then is its distance from the path known.
          if(Math.abs(cx*ux+cy*uy)>.72*trackCell)continue;
          const across=Math.abs(cx*uy-cy*ux);
          const cover=Math.min(1,(Math.min(across+c,half)-Math.max(across-c,-half))/Math.min(2*half,2*c));
          if(cover>.04)press(ix,iy,Math.round(amount*cover),state.recent[w],soil,snow);
        }
      }
    });
  }
  // The body sweeps through plants: inside its outline they are pushed flat in the
  // direction of travel, along its edges half way.
  function sweep(car){
    const speed=Math.hypot(car.vx??0,car.vy??0);
    if(speed<.8||(car.dirt??0)<=.5||car.airborne)return;
    const f=car.frame,fx=f[3],fy=f[4],rx=f[0],ry=f[1];
    const dir=Math.round((Math.atan2(car.vy,car.vx)/(2*Math.PI))*256+256)%256;
    const halfLength=2.25,halfWidth=.95,edge=.35,reach=halfLength+edge;
    const x0=Math.floor((car.x-reach)/trackCell),x1=Math.floor((car.x+reach)/trackCell);
    const y0=Math.floor((car.y-reach)/trackCell),y1=Math.floor((car.y+reach)/trackCell);
    for(let iy=y0;iy<=y1;iy++)for(let ix=x0;ix<=x1;ix++){
      const dx=(ix+.5)*trackCell-car.x,dy=(iy+.5)*trackCell-car.y;
      const along=Math.abs(dx*fx+dy*fy),across=Math.abs(dx*rx+dy*ry);
      const out=Math.max(along-halfLength,across-halfWidth);
      if(out>edge)continue;
      const amount=out<=0?255:Math.round(255*(1-out/edge)*.6);
      const tx=Math.floor(ix/trackTile),ty=Math.floor(iy/trackTile),t=tile(tx,ty);
      const i=(iy-ty*trackTile)*trackTile+(ix-tx*trackTile);
      if(amount>t.bend[i]){t.bend[i]=amount;t.dir[i]=dir;t.bentAt=time;touch(key(tx,ty),t)}
    }
  }
  // The player's car: tracks off the road, and on any ground once snow lies.
  function roll(car,snowCover=0){
    sweep(car);
    const loose=(car.dirt??0)>.5,snowy=snowCover>=.04;
    if(!loose&&!snowy){vehicles.delete('player');return}
    const f=car.frame;
    // (The aeroplane is light and half carried by its wing: faint, narrow tracks.)
    rollWheels('player',car.spec.wheels.map((w,i)=>({x:car.x+f[0]*w.x+f[3]*w.y,y:car.y+f[1]*w.x+f[4]*w.y,
      down:car.load[i]>0,dig:(car.flying?.25+.5*Math.min(1,car.gearPress??1):1)+Math.min(1.5,(car.wheels.spin[i]+car.wheels.slip[i])/5)})),loose,snowy);
  }
  // Traffic keeps to the roads, so it leaves tracks only in snow.
  function rollTraffic(cars,snowCover=0,snowAt=null){
    if(!snowAt&&snowCover<.04)return;
    cars.forEach((c,n)=>{
      if(snowAt&&snowAt(c.x,c.y)<.04)return;
      const fx=c.sin,fy=c.cos,rx=c.cos,ry=-c.sin;
      rollWheels(n,[[-.78,1.32],[.78,1.32],[-.78,-1.28],[.78,-1.28]].map(([a,b])=>
        ({x:c.x+rx*a+fx*b,y:c.y+ry*a+fy*b,down:true,dig:1})),false,true);
    });
  }
  // Falling snow fills the tracks in the snow again, in about two and a half
  // minutes; the ruts in the ground beneath are kept.
  let filling=0;
  function fill(dt,snowingAt=null){
    filling+=dt*255/150;
    const step=Math.floor(filling);
    if(!step)return;
    filling-=step;
    for(const [k,t] of tiles){
      if(snowingAt&&!snowingAt((t.tx+.5)*tileSpan,(t.ty+.5)*tileSpan))continue;
      let any=false;
      for(let i=0;i<t.snow.length;i++)if(t.snow[i]){t.snow[i]=Math.max(0,t.snow[i]-step);any=true}
      if(any)touch(k,t);
    }
  }
  // Once the snow has melted its tracks are gone with it.
  function melt(){
    for(const [k,t] of tiles)if(t.snow.some(v=>v)){t.snow.fill(0);touch(k,t)}
  }
  // The tiles changed since the last call, for storing; a deleted tile comes as
  // {key, gone: true}. Nothing is ever forgotten: far tiles leave memory only
  // through release(), after they have been stored.
  function takeChanges(){
    const out=[...changed].map(k=>{
      const t=tiles.get(k);
      return t?{key:k,tx:t.tx,ty:t.ty,data:t.data,bend:t.bend,bentAt:t.bentAt,dir:t.dir,snow:t.snow,touched:t.touched??0}:{key:k,gone:true};
    });
    changed.clear();
    return out;
  }
  // Brings back a stored tile. Anything pressed since the game started stays.
  function restore(r){
    const t=tile(r.tx,r.ty);
    for(let i=0;i<t.data.length;i++){
      t.data[i]=Math.max(t.data[i],r.data[i]);
      if(r.bend[i]>t.bend[i]){t.bend[i]=r.bend[i];t.dir[i]=r.dir[i]}
      if(r.snow)t.snow[i]=Math.max(t.snow[i],r.snow[i]);
    }
    t.touched=Math.max(t.touched??0,r.touched??0);
    if(r.bentAt!=null||r.bentAt===undefined&&r.bend.some(Boolean))t.bentAt=Math.max(t.bentAt??0,r.bentAt??time);
    straighten(r.key,t);
    dirty.add(r.key);
  }
  // Drops stored, unchanged tiles that keep(tx,ty) no longer wants from memory.
  // They stay in the browser's store and come back through restore().
  function release(keep){
    const gone=[];
    for(const [k,t] of tiles)if(!changed.has(k)&&!keep(t.tx,t.ty)){tiles.delete(k);gone.push(k)}
    return gone;
  }
  // Lays plants over and presses the ground in a disc of the given radius around
  // (x,y), as shape(dx,dy) says: {bend, dir, press}, each 0..255. Like the wheels
  // it only ever adds, so laying the same shape again changes nothing.
  function scour(x,y,radius,shape){
    let cells=0;
    const x0=Math.floor((x-radius)/trackCell),x1=Math.floor((x+radius)/trackCell);
    const y0=Math.floor((y-radius)/trackCell),y1=Math.floor((y+radius)/trackCell);
    for(let iy=y0;iy<=y1;iy++)for(let ix=x0;ix<=x1;ix++){
      const dx=(ix+.5)*trackCell-x,dy=(iy+.5)*trackCell-y;
      if(dx*dx+dy*dy>radius*radius)continue;
      const {bend=0,dir=0,press=0}=shape(dx,dy);
      if(!bend&&!press)continue;
      const tx=Math.floor(ix/trackTile),ty=Math.floor(iy/trackTile),t=tile(tx,ty);
      const i=(iy-ty*trackTile)*trackTile+(ix-tx*trackTile);
      let changed=false;
      if(bend>t.bend[i]){t.bend[i]=bend;t.dir[i]=dir;t.bentAt=time;changed=true}
      if(press>t.data[i]){t.data[i]=press;changed=true}
      if(changed){touch(key(tx,ty),t);cells++}
    }
    return cells;
  }
  function clearAll(){
    for(const k of tiles.keys()){dirty.add(k);changed.add(k)}
    tiles.clear();time=0;sweepTiles=null;vehicles.clear();endHeal();
  }
  // The healing wave starts: everything pressed so far becomes the old tiles, which
  // only the shader still reads; the map itself is empty and takes what comes now.
  // The tiles count as deleted for the store (which is emptied anyway).
  function beginHeal(){
    old.clear();
    for(const [k,t] of tiles){old.set(k,t);dirty.add(k);changed.add(k)}
    tiles.clear();time=0;sweepTiles=null;healing++;
  }
  // The wave is over: the old tiles are gone.
  function endHeal(){old.clear()}
  return {recover,roll,rollTraffic,fill,melt,scour,tiles,dirty,takeChanges,restore,release,clearAll,beginHeal,endHeal,old,
    // Counts the healing waves, so the GPU window knows which old tiles it holds.
    get healing(){return healing},
    tileAt:(tx,ty)=>tiles.get(key(tx,ty)),oldAt:(tx,ty)=>old.get(key(tx,ty)),clearPath:()=>vehicles.delete('player')};
}

// Keeps a 128 m window of the tracks around the camera in the splat store, behind
// the splats: 64 tiles of 2048 texels (four values each): first the packed
// press, bend and direction of each cell, then how far its snow is pushed aside. The window wraps around
// (each tile has a fixed slot), so moving only rewrites the tiles that came into view.
// The old tiles of a healing wave have a second window of the same size and layout
// (oldOffset), written only while a wave runs.
export const trackTexels=trackSlots*trackSlots*trackTile*trackTile/2;
export function makeTrackWindow(store,offset,oldOffset=-1){
  const owner=new Array(trackSlots*trackSlots).fill(null),oldOwner=owner.slice();
  const values=new Float32Array(2*trackTile*trackTile),zero=new Float32Array(2*trackTile*trackTile),cells=trackTile*trackTile;
  // Returns the first tile of the window, which the shader needs to know what is inside.
  function update(tracks,x,y){
    const cx=Math.floor(x/tileSpan)-trackSlots/2+1,cy=Math.floor(y/tileSpan)-trackSlots/2+1;
    for(let ty=cy;ty<cy+trackSlots;ty++)for(let tx=cx;tx<cx+trackSlots;tx++){
      const sx=((tx%trackSlots)+trackSlots)%trackSlots,sy=((ty%trackSlots)+trackSlots)%trackSlots,slot=sy*trackSlots+sx;
      const k=tx+','+ty;
      if(owner[slot]===k&&!tracks?.dirty.has(k))continue;
      const t=tracks?.tileAt(tx,ty);
      // Press, bend and bend direction, one byte each, in one exactly stored float.
      if(t)for(let i=0;i<cells;i++){values[i]=t.data[i]+256*t.bend[i]+65536*t.dir[i];values[cells+i]=t.snow[i]}
      store.uploadTexels(offset+slot*cells/2,cells/2,t?values:zero);
      owner[slot]=k;tracks?.dirty.delete(k);
    }
    // The old tiles do not change: each slot is written once per wave and tile, and
    // emptied when a tile without old tracks takes a slot that held some.
    if(oldOffset>=0&&tracks?.old?.size)for(let ty=cy;ty<cy+trackSlots;ty++)for(let tx=cx;tx<cx+trackSlots;tx++){
      const sx=((tx%trackSlots)+trackSlots)%trackSlots,sy=((ty%trackSlots)+trackSlots)%trackSlots,slot=sy*trackSlots+sx;
      const t=tracks.oldAt(tx,ty),k=t?tx+','+ty+','+tracks.healing:null;
      if(oldOwner[slot]===k)continue;
      if(t)for(let i=0;i<cells;i++){values[i]=t.data[i]+256*t.bend[i]+65536*t.dir[i];values[cells+i]=t.snow[i]}
      store.uploadTexels(oldOffset+slot*cells/2,cells/2,t?values:zero);
      oldOwner[slot]=k;
    }
    return [cx,cy];
  }
  return {update};
}

// GLSL: how deep the tracks are at a place (0 none, 1 worn in), smoothed between
// cells, and how far plants rooted at a place are bent over, and towards where.
export const trackShader=`
uniform vec2 trackWindow;
uniform int trackOffset;
uniform bool tracksNear;
// The window of the tiles from before the healing wave (heal.js); below 0: none.
uniform int trackOldOffset;
// layer 0: packed press, bend and direction; layer 1: snow pushed aside.
float trackTexelAt(ivec2 c,int layer,int offset){
  ivec2 tile=ivec2(floor(vec2(c)/${trackTile}.));
  ivec2 t=tile-ivec2(trackWindow);
  if(any(lessThan(t,ivec2(0)))||any(greaterThanEqual(t,ivec2(${trackSlots}))))return 0.;
  ivec2 slot=((tile%${trackSlots})+${trackSlots})%${trackSlots},local=c-tile*${trackTile};
  int index=layer*${trackTile*trackTile}+local.y*${trackTile}+local.x;
  int texel=offset+(slot.y*${trackSlots}+slot.x)*${trackTile*trackTile/2}+index/4;
  return texelFetch(cloud,ivec3(texel%2048,(texel/2048)%cloudRows,texel/2048/cloudRows),0)[index%4];
}
float trackLayerAt(ivec2 c,int layer){return trackTexelAt(c,layer,trackOffset);}
float trackCellAt(ivec2 c){return trackLayerAt(c,0);}
float trackPressAt(ivec2 c,int layer,int offset){return layer==0?mod(trackTexelAt(c,0,offset),256.)/255.:trackTexelAt(c,1,offset)/255.;}
float trackWindowDepth(vec2 xy,int layer,int offset){
  vec2 g=xy/${trackCell}-.5;
  ivec2 c=ivec2(floor(g));vec2 f=fract(g);
  return mix(mix(trackPressAt(c,layer,offset),trackPressAt(c+ivec2(1,0),layer,offset),f.x),
    mix(trackPressAt(c+ivec2(0,1),layer,offset),trackPressAt(c+ivec2(1,1),layer,offset),f.x),f.y);
}
// The tracks pressed since, and on top what is left of the old ones behind the
// front of the healing wave: ruts fill and pushed-away snow returns.
float trackLayerDepth(vec2 xy,int layer){
  float depth=trackWindowDepth(xy,layer,trackOffset);
  if(trackOldOffset>=0){
    float age=healAge(xy);
    if(age<${healTimes.tracks.toFixed(2)}){
      float was=trackWindowDepth(xy,layer,trackOldOffset);
      depth=min(1.,depth+was*healKeep(age,${healTimes.tracks.toFixed(2)}));
      healHot=max(healHot,was*healHeat(age));
    }
  }
  return depth;
}
// How deep the ruts in the ground are, and how far the snow is pushed aside.
float trackDepth(vec2 xy){return trackLayerDepth(xy,0);}
// x: how far bent (0 upright, 1 flat), y: the direction it lies towards (radians from +X).
vec2 trackBend(vec2 xy){
  ivec2 c=ivec2(floor(xy/${trackCell}));
  float v=trackCellAt(c);
  vec2 bend=vec2(mod(floor(v/256.),256.)/255.,floor(v/65536.)*6.2831853/256.);
  if(trackOldOffset>=0){
    // Plants laid flat before the healing wave stand up behind its front, each at
    // its own moment, swing a little past upright (they then lean the other way) and settle.
    float age=healAge(xy)-${healTimes.delay.toFixed(2)}*fract(sin(dot(vec2(c),vec2(12.9898,78.233)))*43758.5453);
    if(age<${healTimes.settle.toFixed(2)}){
      float o=trackTexelAt(c,0,trackOldOffset);
      float left=mod(floor(o/256.),256.)/255.*(healKeep(age,${healTimes.stand.toFixed(2)})+.22*healSwing(age));
      if(abs(left)>bend.x)bend=vec2(abs(left),floor(o/65536.)*6.2831853/256.+(left<0.?3.1415927:0.));
    }
  }
  return bend;
}
// A small plant pressed down (by a car or a blast): its splats are sheared by
// v -> v + v.z*bendShear in the plant's own frame, positions and shapes alike
// (render.js applies it to the axes). Stalks lie down; flat parts stay flat.
bool bentFlat=false;
vec3 bendShear=vec3(0);
// Presses the current splat (p in the frame of a plant turned by frame) down by
// angle towards heading (radians from world +X), on top of any earlier pressing;
// returns its new position.
vec3 pressFlat(vec3 p,mat3 frame,float angle,float heading){
  float towards=heading-atan(frame[0].y,frame[0].x);
  vec3 more=vec3(cos(towards)*sin(angle),sin(towards)*sin(angle),cos(angle)-1.);
  bendShear+=(1.+bendShear.z)*more;bentFlat=true;
  return p+p.z*more;
}
// The rotation that lays a plant rooted at its origin over by angle towards heading.
mat3 bendOver(float angle,float heading){
  vec3 k=vec3(-sin(heading),cos(heading),0.);
  float c=cos(angle),s=sin(angle);
  mat3 cross=mat3(0.,k.z,-k.y,-k.z,0.,k.x,k.y,-k.x,0.);
  return c*mat3(1.)+s*cross+(1.-c)*outerProduct(k,k);
}`;

// Bilinear samples of packed ruts and snow for the terrain mesh.
export const trackSamples=`float trackCellFragment(ivec2 c,int layer,int offset){
  ivec2 tile=ivec2(floor(vec2(c)/${trackTile}.));
  ivec2 t=tile-ivec2(trackWindow);
  if(any(lessThan(t,ivec2(0)))||any(greaterThanEqual(t,ivec2(${trackSlots}))))return 0.;
  ivec2 slot=((tile%${trackSlots})+${trackSlots})%${trackSlots},local=c-tile*${trackTile};
  int index=layer*${trackTile*trackTile}+local.y*${trackTile}+local.x;
  int texel=offset+(slot.y*${trackSlots}+slot.x)*${trackTile*trackTile/2}+index/4;
  return texelFetch(cloud,ivec3(texel%2048,(texel/2048)%cloudRows,texel/2048/cloudRows),0)[index%4];
}
vec4 trackQuad(ivec2 c,int layer,int offset){
  return vec4(trackCellFragment(c,layer,offset),trackCellFragment(c+ivec2(1,0),layer,offset),
    trackCellFragment(c+ivec2(0,1),layer,offset),trackCellFragment(c+ivec2(1,1),layer,offset));
}
float trackBlend(vec4 v,vec2 f){return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);}
`;
