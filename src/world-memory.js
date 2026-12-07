// Remembers how the player has changed the world (tyre tracks, flattened plants,
// meteor craters) in the browser's IndexedDB, so the next visit finds it as it
// was left. Nothing is ever forgotten: every changed tile is stored, however
// much is driven. Only the tiles near the car are kept in memory; page(x,y)
// loads the stored tiles that come near and lets the far ones go, so memory and
// the cost per frame stay the same however large the changed world becomes.
// Only the tiles that changed are written, every few seconds and when the page
// is hidden; nothing is stored as splats. Craters are kept as the list of
// impacts (place and radius) and stamped into the impact map again on load.
import {tileSpan} from './tracks.js';

export function rememberTracks(tracks,{name='splatdrive-world',every=5000,near=200,far=320,impacts=null}={}){
  const forget=()=>{tracks.clearAll();impacts?.clear()};
  if(!globalThis.indexedDB)return {ready:Promise.resolve(0),save(){},page(){},clear:forget};
  const opened=new Promise((resolve,reject)=>{
    const request=indexedDB.open(name,2);
    request.onupgradeneeded=()=>{
      const db=request.result;
      if(!db.objectStoreNames.contains('tracks'))db.createObjectStore('tracks',{keyPath:'key'});
      if(!db.objectStoreNames.contains('impacts'))db.createObjectStore('impacts',{keyPath:'key'});
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  // The keys of all stored tiles; the tiles themselves are read when needed.
  const stored=new Set(),loading=new Set();
  const ready=opened.then(db=>new Promise(resolve=>{
    const keys=db.transaction('tracks').objectStore('tracks').getAllKeys();
    keys.onsuccess=()=>{for(const k of keys.result)stored.add(k);resolve(stored.size)};
    keys.onerror=()=>resolve(0);
  }).then(n=>!impacts?n:new Promise(resolve=>{
    const all=db.transaction('impacts').objectStore('impacts').getAll();
    all.onsuccess=()=>{for(const r of all.result.sort((a,b)=>a.key-b.key))impacts.stamp(r.x,r.y,r.r,-1e9,false);resolve(n+all.result.length)};
    all.onerror=()=>resolve(n);
  }))).catch(()=>0);
  let impactKey=Date.now();
  let saving=Promise.resolve();
  function save(){
    saving=saving.then(()=>ready).then(()=>opened).then(db=>{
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
    }).catch(()=>{});
    return saving;
  }
  const centre=k=>k.split(',').map(v=>(+v+.5)*tileSpan);
  // Loads the stored tiles within `near` metres of x,y and releases the stored
  // tiles beyond `far` (only those already saved; a changed tile stays).
  function page(x,y){
    ready.then(()=>opened).then(db=>{
      for(const k of stored){
        if(tracks.tiles.has(k)||loading.has(k))continue;
        const [cx,cy]=centre(k);
        if(Math.hypot(cx-x,cy-y)>near)continue;
        loading.add(k);
        const get=db.transaction('tracks').objectStore('tracks').get(k);
        get.onsuccess=()=>{loading.delete(k);if(get.result)tracks.restore(get.result)};
        get.onerror=()=>loading.delete(k);
      }
      tracks.release((tx,ty)=>!stored.has(tx+','+ty)||Math.hypot((tx+.5)*tileSpan-x,(ty+.5)*tileSpan-y)<=far);
    }).catch(()=>{});
  }
  setInterval(save,every);
  addEventListener('pagehide',save);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')save()});
  function clear(){
    forget();
    saving=saving.then(()=>opened).then(db=>{
      tracks.takeChanges();impacts?.takeNew();
      db.transaction('tracks','readwrite').objectStore('tracks').clear();
      if(impacts)db.transaction('impacts','readwrite').objectStore('impacts').clear();
      stored.clear();
    }).catch(()=>{});
    return saving;
  }
  return {ready,save,page,clear};
}
