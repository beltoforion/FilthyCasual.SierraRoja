// Remembers how the player has changed the world (tyre tracks, flattened plants,
// meteor craters, the tornado's trail) in the browser's IndexedDB, so the next
// visit finds it as it was left. Every changed tile is
// stored, however much is driven. Only the tiles near the car are kept in memory;
// page(x,y) loads the stored tiles that come near and lets the far ones go, so
// memory and the cost per frame stay the same however large the changed world
// becomes. Only the tiles that changed are written, every few seconds and when the
// page is hidden; nothing is stored as splats. Craters are kept as the list of
// impacts (place and radius) and stamped into the impact map again on load. The
// storm's damage is kept as the blocks of the impact map it changed (all of them
// are loaded: the map has a fixed size), with the storm's clock, so the tornado
// goes on from where it was (storm-track.js).
//
// "Reset Environment" clears the recovery clock too. It heals the world with a
// wave (heal.js), and the store is emptied the moment the button is pressed
// (empty()): a reload during the wave finds a healed world. The maps keep the old
// damage for the wave but no longer hand it out for storing; what is damaged
// during the wave is new and is stored as ever.
import {tileSpan} from './tracks.js';

// The event records now hold overlapping waves, storms and eruptions.
// Static terrain tiles and historic damage are independent of this format.
const eventFormat=2;

// storm: {time} the storm's clock to store; after ready, memory.stormTime holds the stored one.
// fire: the fire map (fire.js). Its changed blocks are stored like the storm's, with the fire's
// clock; all of them are loaded (the map has a fixed size), and a fire that was burning burns on.
// lava: the volcano (eruption.js). The changed blocks of its lava map are stored the same way,
// with the eruption's state; all are loaded, a flow or an eruption that was running runs on,
// and the buildings the lava has reached are down again.
export function rememberTracks(tracks,{name='splatdrive-world',temporary=false,every=5000,near=200,far=320,impacts=null,storm=null,fire=null,lava=null,tsunami=null,disasters=null}={}){
  const forget=()=>{tracks.clearAll();impacts?.clear();fire?.clear();lava?.clear();tsunami?.beginHeal?.();disasters?.beginHeal()};
  const memory={ready:Promise.resolve(0),save(){},page(){},clear:forget,empty(){memory.worldTime=0},stormTime:0,worldTime:0};
  if(!globalThis.indexedDB)return memory;
  // The benchmark runs the same paging and save workload in its own empty
  // database. Queue its deletion on exit, including an interrupted load.
  if(temporary)name='splatdrive-benchmark-'+performance.timeOrigin;
  // A large water snapshot can still be queued when the tab unloads.
  // Keep the small clock checkpoint independently of that transaction.
  const clockKey=name+'-age';
  function checkpoint(){
    try{localStorage.setItem(clockKey,String(memory.worldTime))}catch{}
  }
  const opened=new Promise((resolve,reject)=>{
    const request=indexedDB.open(name,5);
    request.onupgradeneeded=()=>{
      const db=request.result;
      for(const store of ['tracks','impacts','storm','fire','lava'])if(!db.objectStoreNames.contains(store))db.createObjectStore(store,{keyPath:'key'});
    };
    // A newer version opened in another tab waits for this one: let it go rather than block it.
    request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>db.close();resolve(db)};
    request.onerror=()=>reject(request.error);
  });
  // The keys of all stored tiles; the tiles themselves are read when needed.
  const stored=new Set(),loading=new Set();
  const all=(db,store)=>new Promise(resolve=>{
    const r=db.transaction(store).objectStore(store).getAll();
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve([]);
  });
  const ready=opened.then(db=>new Promise(resolve=>{
    const keys=db.transaction('tracks').objectStore('tracks').getAllKeys();
    keys.onsuccess=()=>{for(const k of keys.result)stored.add(k);resolve(stored.size)};
    keys.onerror=()=>resolve(0);
  }).then(async n=>{
    // Restore progress before replaying old impacts: a completed repair
    // must not be undone by the crater that originally caused it.
    const damage=impacts&&storm?await all(db,'storm'):[];
    const recovery=damage.find(r=>r.key==='recovery');
    memory.worldTime=damage.find(r=>r.key==='time')?.worldTime??recovery?.time??0;
    if(impacts&&storm){
      try{
        const age=Number(localStorage.getItem(clockKey));
        if(Number.isFinite(age))memory.worldTime=Math.max(memory.worldTime,age);
      }catch{}
    }
    if(recovery){impacts.rebuilding?.restore(recovery);tracks.recover?.(recovery.time)}
    if(impacts){
      const list=await all(db,'impacts');
      for(const r of list.sort((a,b)=>a.key-b.key))impacts.stamp(r.x,r.y,r.r,-1e9,false);
      n+=list.length;
    }
    if(impacts&&storm){
      for(const r of damage){
        if(r.key==='recovery')continue;
        if(r.key==='time'){memory.stormTime=r.t;if(r.format===eventFormat)disasters?.restore(r.disasters)}
        else if(r.key==='water'){if(r.format===eventFormat)tsunami?.restoreWater?.(r)}
        else if(r.key==='seabed')tsunami?.restoreBed(r.change);
        else impacts.restoreStorm(r);
      }
      impacts.takeStorm();
    }
    if(fire){
      const blocks=await all(db,'fire'),clock=blocks.find(r=>r.key==='clock')?.t??0;
      // Whatever has burnt since the page opened keeps its place on the stored clock.
      if(clock>fire.clock)fire.clock=clock;
      for(const r of blocks)if(r.key!=='clock')fire.restore(r);
      if(blocks.length)fire.resume(fire.clock);
      n+=blocks.length;
    }
    if(lava){
      const blocks=await all(db,'lava');
      for(const r of blocks)if(r.format===eventFormat)lava.restore(r);
      if(blocks.length)lava.resume();
      n+=blocks.length;
    }
    return n;
  })).catch(()=>0);
  let impactKey=Date.now(),fireClock=0;
  let saving=Promise.resolve();
  // Counts the times the store was emptied: a save or a load begun before does nothing after.
  let epoch=0;
  function save(){
    const begun=epoch;
    saving=saving.then(()=>ready).then(()=>opened).then(db=>{
      if(begun!==epoch)return;
      const changes=tracks.takeChanges();
      if(changes.length){
        const store=db.transaction('tracks','readwrite').objectStore('tracks');
        for(const r of changes)if(r.gone){store.delete(r.key);stored.delete(r.key)}else{store.put(r);stored.add(r.key)}
      }
      const added=impacts?.takeNew()??[];
      if(added.length){
        const store=db.transaction('impacts','readwrite').objectStore('impacts');
        for(const r of added)store.put({key:impactKey++,x:r.x,y:r.y,r:r.r});
      }
      if(impacts&&storm){
        const blocks=impacts.takeStorm(),t=storm.time,change=tsunami?.takeBed();
        if(change)blocks.push({key:'seabed',change});
        const water=tsunami?.takeWater?.();
        if(water)blocks.push({key:'water',format:eventFormat,...water});
        if(impacts.rebuilding?.time)blocks.push({key:'recovery',...impacts.rebuilding.save()});
        if(blocks.length||t!==memory.stormTime||memory.worldTime){
          const store=db.transaction('storm','readwrite').objectStore('storm');
          for(const r of blocks)store.put(r);
          store.put({key:'time',format:eventFormat,t,worldTime:memory.worldTime,disasters:disasters?.save()});memory.stormTime=t;
        }
      }
      if(fire){
        const blocks=fire.takeChanges();
        if(blocks.length||fire.clock!==fireClock){
          const store=db.transaction('fire','readwrite').objectStore('fire');
          for(const r of blocks)if(r.gone)store.delete(r.key);else store.put(r);
          store.put({key:'clock',t:fire.clock});fireClock=fire.clock;
        }
      }
      if(lava){
        const blocks=lava.takeChanges();
        if(blocks.length){
          const store=db.transaction('lava','readwrite').objectStore('lava');
          for(const r of blocks)if(r.gone)store.delete(r.key);else store.put({...r,format:eventFormat});
        }
      }
    }).catch(()=>{});
    return saving;
  }
  const centre=k=>k.split(',').map(v=>(+v+.5)*tileSpan);
  // Loads the stored tiles within `near` metres of x,y and releases the stored
  // tiles beyond `far` (only those already saved; a changed tile stays).
  function page(x,y){
    const begun=epoch;
    ready.then(()=>opened).then(db=>{
      if(begun!==epoch)return;
      for(const k of stored){
        if(tracks.tiles.has(k)||loading.has(k))continue;
        const [cx,cy]=centre(k);
        if(Math.hypot(cx-x,cy-y)>near)continue;
        loading.add(k);
        const get=db.transaction('tracks').objectStore('tracks').get(k);
        get.onsuccess=()=>{loading.delete(k);if(get.result&&begun===epoch)tracks.restore(get.result)};
        get.onerror=()=>loading.delete(k);
      }
      tracks.release((tx,ty)=>!stored.has(tx+','+ty)||Math.hypot((tx+.5)*tileSpan-x,(ty+.5)*tileSpan-y)<=far);
    }).catch(()=>{});
  }
  // Let a sliced water update finish before the periodic snapshot. An
  // explicit save or leaving the page still flushes it immediately.
  function periodicSave(retries=10){
    if(tsunami?.updating&&retries>0)setTimeout(()=>periodicSave(retries-1),100);
    else save();
  }
  setInterval(periodicSave,every);
  if(temporary)addEventListener('pagehide',()=>{indexedDB.deleteDatabase(name)},{once:true});
  else addEventListener('pagehide',()=>{if(impacts&&storm)checkpoint();save()});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')save()});
  // Empties the store and leaves the maps alone: for the healing wave, once it has
  // started. Whatever changes from now on is stored as new.
  function empty(){
    epoch++;stored.clear();loading.clear();memory.stormTime=0;memory.worldTime=0;checkpoint();
    saving=saving.then(()=>ready).then(()=>opened).then(db=>{
      db.transaction('tracks','readwrite').objectStore('tracks').clear();
      if(impacts)db.transaction('impacts','readwrite').objectStore('impacts').clear();
      if(impacts&&storm)db.transaction('storm','readwrite').objectStore('storm').clear();
      if(fire)db.transaction('fire','readwrite').objectStore('fire').clear();
      if(lava)db.transaction('lava','readwrite').objectStore('lava').clear();
    }).catch(()=>{});
    return saving;
  }
  function clear(){
    forget();epoch++;memory.worldTime=0;checkpoint();
    saving=saving.then(()=>opened).then(db=>{
      tracks.takeChanges();impacts?.takeNew();impacts?.takeStorm();fire?.takeChanges();lava?.takeChanges();
      if(fire)db.transaction('fire','readwrite').objectStore('fire').clear();
      if(lava)db.transaction('lava','readwrite').objectStore('lava').clear();
      db.transaction('tracks','readwrite').objectStore('tracks').clear();
      if(impacts)db.transaction('impacts','readwrite').objectStore('impacts').clear();
      if(impacts&&storm)db.transaction('storm','readwrite').objectStore('storm').clear();
      stored.clear();memory.stormTime=0;
    }).catch(()=>{});
    return saving;
  }
  return Object.assign(memory,{ready,save,page,clear,empty});
}
