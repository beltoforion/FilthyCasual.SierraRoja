// Remembers how the player has changed the world (tyre tracks, flattened plants)
// in the browser's IndexedDB, so the next visit finds it as it was left.
// Only the tiles that changed are written, every few seconds and when the page
// is hidden; nothing is stored as splats.
export function rememberTracks(tracks,{name='splatdrive-world',every=5000,limit=3000}={}){
  if(!globalThis.indexedDB)return {ready:Promise.resolve(0),save(){},clear(){tracks.clearAll()}};
  const opened=new Promise((resolve,reject)=>{
    const request=indexedDB.open(name,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('tracks',{keyPath:'key'});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  const ready=opened.then(db=>new Promise(resolve=>{
    const all=db.transaction('tracks').objectStore('tracks').getAll();
    all.onsuccess=()=>{for(const r of all.result)tracks.restore(r);resolve(all.result.length)};
    all.onerror=()=>resolve(0);
  })).catch(()=>0);
  let saving=Promise.resolve();
  function save(){
    saving=saving.then(()=>ready).then(()=>opened).then(db=>{
      const changes=tracks.takeChanges(limit);
      if(!changes.length)return;
      const store=db.transaction('tracks','readwrite').objectStore('tracks');
      for(const r of changes)if(r.gone)store.delete(r.key);else store.put(r);
    }).catch(()=>{});
    return saving;
  }
  setInterval(save,every);
  addEventListener('pagehide',save);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')save()});
  return {ready,save,clear(){tracks.clearAll();return save()}};
}
