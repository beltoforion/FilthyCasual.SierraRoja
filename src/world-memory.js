// Remembers how the player has changed the world (tyre tracks, flattened plants,
// meteor craters) in the browser's IndexedDB, so the next visit finds it as it
// was left. Only the tiles that changed are written, every few seconds and when
// the page is hidden; nothing is stored as splats. Craters are kept as the list
// of impacts (place and radius) and stamped into the impact map again on load.
export function rememberTracks(tracks,{name='splatdrive-world',every=5000,limit=3000,impacts=null}={}){
  const forget=()=>{tracks.clearAll();impacts?.clear()};
  if(!globalThis.indexedDB)return {ready:Promise.resolve(0),save(){},clear:forget};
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
  const ready=opened.then(db=>new Promise(resolve=>{
    const all=db.transaction('tracks').objectStore('tracks').getAll();
    all.onsuccess=()=>{for(const r of all.result)tracks.restore(r);resolve(all.result.length)};
    all.onerror=()=>resolve(0);
  }).then(n=>!impacts?n:new Promise(resolve=>{
    const all=db.transaction('impacts').objectStore('impacts').getAll();
    all.onsuccess=()=>{for(const r of all.result.sort((a,b)=>a.key-b.key))impacts.stamp(r.x,r.y,r.r,-1e9,false);resolve(n+all.result.length)};
    all.onerror=()=>resolve(n);
  }))).catch(()=>0);
  let impactKey=Date.now();
  let saving=Promise.resolve();
  function save(){
    saving=saving.then(()=>ready).then(()=>opened).then(db=>{
      const changes=tracks.takeChanges(limit);
      if(changes.length){
        const store=db.transaction('tracks','readwrite').objectStore('tracks');
        for(const r of changes)if(r.gone)store.delete(r.key);else store.put(r);
      }
      const added=impacts?.takeNew()??[];
      if(added.length){
        const store=db.transaction('impacts','readwrite').objectStore('impacts');
        for(const r of added)store.put({key:impactKey++,x:r.x,y:r.y,r:r.r});
      }
    }).catch(()=>{});
    return saving;
  }
  setInterval(save,every);
  addEventListener('pagehide',save);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')save()});
  function clear(){
    forget();
    if(impacts)saving=saving.then(()=>opened).then(db=>{db.transaction('impacts','readwrite').objectStore('impacts').clear()}).catch(()=>{});
    return save();
  }
  return {ready,save,clear};
}
