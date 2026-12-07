// Tyre tracks. Every wheel that rolls over loose ground, or over a road with
// snow on it, presses the ground in a 25 cm grid; each further pass presses it
// deeper until the rut is worn in. The splats of the ground read this map in
// the shader: soil darkens and sinks, grass lies flat, snow is pushed aside.
// The same grid records where the body of the car has pushed through plants
// and in which direction: crops and shrubs standing there are drawn bent over.
// Nothing is added: the existing splats of the plants are turned in the shader.
export const trackCell=.25,trackTile=64,trackSlots=8;
export const tileSpan=trackCell*trackTile;

export function makeTracks(){
  // dirty: tiles the GPU window must upload again; changed: tiles to store.
  const tiles=new Map(),dirty=new Set(),changed=new Set();
  const touch=(k,t)=>{dirty.add(k);changed.add(k);t.touched=Date.now()};
  // Per vehicle and wheel: last contact point and the cells it pressed recently,
  // so one pass presses a cell once however slowly the wheel crosses it.
  const vehicles=new Map();
  const key=(tx,ty)=>tx+','+ty;
  function tile(tx,ty){
    const k=key(tx,ty);
    let t=tiles.get(k);
    if(!t){t={tx,ty,data:new Uint8Array(trackTile*trackTile),bend:new Uint8Array(trackTile*trackTile),dir:new Uint8Array(trackTile*trackTile)};tiles.set(k,t)}
    return t;
  }
  function press(ix,iy,amount,seen){
    const id=ix*1048576+iy;
    if(seen.includes(id))return;
    seen.push(id);if(seen.length>48)seen.shift();
    const tx=Math.floor(ix/trackTile),ty=Math.floor(iy/trackTile),t=tile(tx,ty);
    const i=(iy-ty*trackTile)*trackTile+(ix-tx*trackTile);
    t.data[i]=Math.min(255,t.data[i]+amount);
    touch(key(tx,ty),t);
  }
  // Presses the path of each wheel since the last call. wheels: [{x,y,down,dig}],
  // dig 1 for a rolling tyre, more for one that spins or slides.
  function rollWheels(id,wheels){
    let state=vehicles.get(id);
    if(!state){state={last:[],recent:wheels.map(()=>[])};vehicles.set(id,state)}
    wheels.forEach(({x,y,down,dig},w)=>{
      const from=state.last[w];state.last[w]=[x,y];
      if(!from||!down)return;
      const d=Math.hypot(x-from[0],y-from[1]);
      if(d<.01||d>3)return;
      const amount=Math.round(32*dig),half=.13*Math.min(1.6,dig);
      for(let s=0;s<=d;s+=.1){
        const px=from[0]+(x-from[0])*s/d,py=from[1]+(y-from[1])*s/d;
        const x0=Math.floor((px-half)/trackCell),x1=Math.floor((px+half)/trackCell);
        const y0=Math.floor((py-half)/trackCell),y1=Math.floor((py+half)/trackCell);
        for(let iy=y0;iy<=y1;iy++)for(let ix=x0;ix<=x1;ix++)press(ix,iy,amount,state.recent[w]);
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
      if(amount>t.bend[i]){t.bend[i]=amount;t.dir[i]=dir;touch(key(tx,ty),t)}
    }
  }
  // The player's car: tracks off the road, and on any ground once snow lies.
  function roll(car,snowCover=0){
    sweep(car);
    const loose=(car.dirt??0)>.5;
    if(!loose&&snowCover<.04){vehicles.delete('player');return}
    const f=car.frame;
    rollWheels('player',car.spec.wheels.map((w,i)=>({x:car.x+f[0]*w.x+f[3]*w.y,y:car.y+f[1]*w.x+f[4]*w.y,
      down:car.load[i]>0,dig:1+Math.min(1.5,(car.wheels.spin[i]+car.wheels.slip[i])/5)})));
  }
  // Traffic keeps to the roads, so it leaves tracks only in snow.
  function rollTraffic(cars,snowCover=0){
    if(snowCover<.04)return;
    cars.forEach((c,n)=>{
      const fx=c.sin,fy=c.cos,rx=c.cos,ry=-c.sin;
      rollWheels(n,[[-.78,1.32],[.78,1.32],[-.78,-1.28],[.78,-1.28]].map(([a,b])=>
        ({x:c.x+rx*a+fx*b,y:c.y+ry*a+fy*b,down:true,dig:1})));
    });
  }
  // Falling snow fills the tracks again, in about two and a half minutes.
  let filling=0;
  function fill(dt){
    filling+=dt*255/150;
    const step=Math.floor(filling);
    if(!step)return;
    filling-=step;
    for(const [k,t] of tiles){
      let any=false;
      for(let i=0;i<t.data.length;i++)if(t.data[i]){t.data[i]=Math.max(0,t.data[i]-step);any=true}
      if(any)touch(k,t);else if(!t.bend.some(v=>v)){tiles.delete(k);dirty.add(k);changed.add(k)}
    }
  }
  // The tiles changed since the last call, for storing; a deleted tile comes as
  // {key, gone: true}. Nothing is ever forgotten: far tiles leave memory only
  // through release(), after they have been stored.
  function takeChanges(){
    const out=[...changed].map(k=>{
      const t=tiles.get(k);
      return t?{key:k,tx:t.tx,ty:t.ty,data:t.data,bend:t.bend,dir:t.dir,touched:t.touched??0}:{key:k,gone:true};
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
    }
    t.touched=Math.max(t.touched??0,r.touched??0);
    dirty.add(r.key);
  }
  // Drops stored, unchanged tiles that keep(tx,ty) no longer wants from memory.
  // They stay in the browser's store and come back through restore().
  function release(keep){
    const gone=[];
    for(const [k,t] of tiles)if(!changed.has(k)&&!keep(t.tx,t.ty)){tiles.delete(k);gone.push(k)}
    return gone;
  }
  function clearAll(){
    for(const k of tiles.keys()){dirty.add(k);changed.add(k)}
    tiles.clear();vehicles.clear();
  }
  return {roll,rollTraffic,fill,tiles,dirty,takeChanges,restore,release,clearAll,
    tileAt:(tx,ty)=>tiles.get(key(tx,ty)),clearPath:()=>vehicles.delete('player')};
}

// Keeps a 128 m window of the tracks around the camera in the splat store, behind
// the splats: 64 tiles of 1024 texels (four values each). The window wraps around
// (each tile has a fixed slot), so moving only rewrites the tiles that came into view.
export const trackTexels=trackSlots*trackSlots*trackTile*trackTile/4;
export function makeTrackWindow(store,offset){
  const owner=new Array(trackSlots*trackSlots).fill(null);
  const values=new Float32Array(trackTile*trackTile),zero=new Float32Array(trackTile*trackTile);
  // Returns the first tile of the window, which the shader needs to know what is inside.
  function update(tracks,x,y){
    const cx=Math.floor(x/tileSpan)-trackSlots/2+1,cy=Math.floor(y/tileSpan)-trackSlots/2+1;
    for(let ty=cy;ty<cy+trackSlots;ty++)for(let tx=cx;tx<cx+trackSlots;tx++){
      const sx=((tx%trackSlots)+trackSlots)%trackSlots,sy=((ty%trackSlots)+trackSlots)%trackSlots,slot=sy*trackSlots+sx;
      const k=tx+','+ty;
      if(owner[slot]===k&&!tracks?.dirty.has(k))continue;
      const t=tracks?.tileAt(tx,ty);
      // Press, bend and bend direction, one byte each, in one exactly stored float.
      if(t)for(let i=0;i<values.length;i++)values[i]=t.data[i]+256*t.bend[i]+65536*t.dir[i];
      store.uploadTexels(offset+slot*trackTile*trackTile/4,trackTile*trackTile/4,t?values:zero);
      owner[slot]=k;tracks?.dirty.delete(k);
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
float trackCellAt(ivec2 c){
  ivec2 tile=ivec2(floor(vec2(c)/${trackTile}.));
  ivec2 t=tile-ivec2(trackWindow);
  if(any(lessThan(t,ivec2(0)))||any(greaterThanEqual(t,ivec2(${trackSlots}))))return 0.;
  ivec2 slot=((tile%${trackSlots})+${trackSlots})%${trackSlots},local=c-tile*${trackTile};
  int index=local.y*${trackTile}+local.x;
  int texel=trackOffset+(slot.y*${trackSlots}+slot.x)*${trackTile*trackTile/4}+index/4;
  return texelFetch(cloud,ivec3(texel%2048,(texel/2048)%cloudRows,texel/2048/cloudRows),0)[index%4];
}
float trackPressAt(ivec2 c){return mod(trackCellAt(c),256.)/255.;}
float trackDepth(vec2 xy){
  vec2 g=xy/${trackCell}-.5;
  ivec2 c=ivec2(floor(g));vec2 f=fract(g);
  return mix(mix(trackPressAt(c),trackPressAt(c+ivec2(1,0)),f.x),mix(trackPressAt(c+ivec2(0,1)),trackPressAt(c+ivec2(1,1)),f.x),f.y);
}
// x: how far bent (0 upright, 1 flat), y: the direction it lies towards (radians from +X).
vec2 trackBend(vec2 xy){
  float v=trackCellAt(ivec2(floor(xy/${trackCell})));
  return vec2(mod(floor(v/256.),256.)/255.,floor(v/65536.)*6.2831853/256.);
}
// The rotation that lays a plant rooted at its origin over by angle towards heading.
mat3 bendOver(float angle,float heading){
  vec3 k=vec3(-sin(heading),cos(heading),0.);
  float c=cos(angle),s=sin(angle);
  mat3 cross=mat3(0.,k.z,-k.y,-k.z,0.,k.x,k.y,-k.x,0.);
  return c*mat3(1.)+s*cross+(1.-c)*outerProduct(k,k);
}`;
