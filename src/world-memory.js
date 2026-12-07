// Remembers how the player has changed the world (tyre tracks, flattened plants)
// in the browser's IndexedDB, so the next visit finds it as it was left.
// Nothing is ever forgotten: every changed tile is stored, however much is
// driven. Only the tiles near the car are kept in memory; page(x,y) loads the
// stored tiles that come near and lets the far ones go, so memory and the cost
// per frame stay the same however large the changed world becomes.
// Only the tiles that changed are written, every few seconds and when the page
// is hidden; nothing is stored as splats.
import {tileSpan} from './tracks.js';

export function rememberTracks(tracks,{name='splatdrive-world',every=5000,near=200,far=320}={}){
  if(!globalThis.indexedDB)return {ready:Promise.resolve(0),save(){},page(){},clear(){tracks.clearAll()}};
  const opened=new Promise((resolve,reject)=>{
    const request=indexedDB.open(name,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('tracks',{keyPath:'key'});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  // The keys of all stored tiles; the tiles themselves are read when needed.
  const stored=new Set(),loading=new Set();
  const ready=opened.then(db=>new Promise(resolve=>{
    const keys=db.transaction('tracks').objectStore('tracks').getAllKeys();
    keys.onsuccess=()=>{for(const k of keys.result)stored.add(k);resolve(stored.size)};
    keys.onerror=()=>resolve(0);
  })).catch(()=>0);
  let saving=Promise.resolve();
  function save(){
    saving=saving.then(()=>ready).then(()=>opened).then(db=>{
      const changes=tracks.takeChanges();
      if(!changes.length)return;
      const store=db.transaction('tracks','readwrite').objectStore('tracks');
      for(const r of changes)if(r.gone){store.delete(r.key);stored.delete(r.key)}else{store.put(r);stored.add(r.key)}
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
    tracks.clearAll();
    saving=saving.then(()=>opened).then(db=>{
      tracks.takeChanges();
      db.transaction('tracks','readwrite').objectStore('tracks').clear();
      stored.clear();
    }).catch(()=>{});
    return saving;
  }
  return {ready,save,page,clear};
}
