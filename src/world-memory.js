// Remembers how the player has changed the world (tyre tracks, flattened plants,
// meteor craters, the tornado's trail) in the browser's IndexedDB, so the next
// visit finds it as it was left. Nothing is ever forgotten: every changed tile is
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
// "Reset Environment" is the only thing that forgets. It heals the world with a
// wave (heal.js), and the store is emptied the moment the button is pressed
// (empty()): a reload during the wave finds a healed world. The maps keep the old
// damage for the wave but no longer hand it out for storing; what is damaged
// during the wave is new and is stored as ever.
import {tileSpan} from './tracks.js';

// storm: {time} the storm's clock to store; after ready, memory.stormTime holds the stored one.
// fire: the fire map (fire.js). Its changed blocks are stored like the storm's, with the fire's
// clock; all of them are loaded (the map has a fixed size), and a fire that was burning burns on.
// lava: the volcano (eruption.js). The changed blocks of its lava map are stored the same way,
// with the eruption's state; all are loaded, a flow or an eruption that was running runs on,
// and the buildings the lava has reached are down again.
export function rememberTracks(tracks,{name='splatdrive-world',every=5000,near=200,far=320,impacts=null,storm=null,fire=null,lava=null,tsunami=null}={}){
  const forget=()=>{tracks.clearAll();impacts?.clear();fire?.clear();lava?.clear()};
  const memory={ready:Promise.resolve(0),save(){},page(){},clear:forget,empty(){},stormTime:0};
  if(!globalThis.indexedDB)return memory;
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
    if(impacts){
      const list=await all(db,'impacts');
      for(const r of list.sort((a,b)=>a.key-b.key))impacts.stamp(r.x,r.y,r.r,-1e9,false);
      n+=list.length;
    }
    if(impacts&&storm){
      for(const r of await all(db,'storm')){
        if(r.key==='time')memory.stormTime=r.t;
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
      for(const r of blocks)lava.restore(r);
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
        if(blocks.length||t!==memory.stormTime){
          const store=db.transaction('storm','readwrite').objectStore('storm');
          for(const r of blocks)store.put(r);
          store.put({key:'time',t});memory.stormTime=t;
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
          for(const r of blocks)if(r.gone)store.delete(r.key);else store.put(r);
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
  setInterval(save,every);
  addEventListener('pagehide',save);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')save()});
  // Empties the store and leaves the maps alone: for the healing wave, once it has
  // started. Whatever changes from now on is stored as new.
  function empty(){
    epoch++;stored.clear();loading.clear();memory.stormTime=0;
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
    forget();epoch++;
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
