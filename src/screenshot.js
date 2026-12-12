import {programVersion} from './version.js';

const el=id=>document.getElementById(id);

function tagCapture(blob){
  const entry=new TextEncoder().encode('tEXtSplatdriveVersion\0'+programVersion);
  const chunk=new Uint8Array(entry.length+8),view=new DataView(chunk.buffer);
  view.setUint32(0,entry.length-4);chunk.set(entry,4);
  let crc=-1;
  for(const byte of entry){
    crc^=byte;
    for(let i=0;i<8;i++)crc=(crc>>>1)^(-(crc&1)&0xedb88320);
  }
  view.setUint32(chunk.length-4,~crc);
  return new Blob([blob.slice(0,33),chunk,blob.slice(33)],{type:'image/png'});
}

async function confirmLegacyArchive(endpoint,token){
  const name='splatdrive-v'+programVersion+'-'+token;
  const url=new URL('/dist/assets/.capture-receipts/'+name+'.css',endpoint);
  for(let attempt=0;attempt<15;attempt++){
    await new Promise(resolve=>setTimeout(resolve,200));
    const ready=await new Promise(resolve=>{
      const link=document.createElement('link');
      link.rel='stylesheet';link.href=url.href+'?attempt='+attempt;
      link.onload=()=>{link.remove();resolve(true)};
      link.onerror=()=>{link.remove();resolve(false)};
      document.head.append(link);
    });
    if(ready)return '/tmp/'+name+'.png';
  }
  throw Error('Archive copy pending');
}

// Start the write in the click handler. The next WebGL frame and its PNG
// arrive later, after the browser may have expired the user gesture.
async function writeImage(png){
  try{
    await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
    return true;
  }catch{return false}
}

export function setupScreenshots(scene,tell){
  const button=el('screenshot'),direct=el('screenshot-copy'),result=el('shot-result'),pathField=el('shot-path');
  const copy=el('copy-path'),imageCopy=el('copy-image'),download=el('download-shot');
  const choose=el('choose-shot-folder'),message=el('shot-message'),close=el('dismiss-shot');
  let pending=null,directory=null,archive=null,png=null,filename='',archiveSaved=false;
  function busy(value){
    for(const action of [direct,button,choose,copy,imageCopy,close])action.disabled=value;
  }
  function show(text){
    message.textContent=text;
    result.hidden=false;
  }
  function dismiss(){
    result.hidden=pathField.hidden=copy.hidden=imageCopy.hidden=choose.hidden=download.hidden=true;
    png=null;
  }
  function imageFailed(){
    const supported=!!(navigator.clipboard?.write&&window.ClipboardItem);
    imageCopy.hidden=!supported;
    download.hidden=false;
    show(supported?'Bild konnte nicht kopiert werden. Bitte Zwischenablage erlauben und erneut versuchen.':
      'Dieser Browser unterstützt hier keine Bilder in der Zwischenablage.');
  }
  async function copyPath(){
    try{
      await navigator.clipboard.writeText(pathField.value);
      show((archiveSaved?'Screenshot archiviert':'In /tmp gespeichert')+' · Pfad kopiert');
    }catch{
      show('Screenshot gespeichert · Pfad zum Kopieren markiert');
      pathField.focus();pathField.select();
    }
  }
  async function saved(path){
    pathField.value=path;pathField.hidden=copy.hidden=false;choose.hidden=!window.showDirectoryPicker||archiveSaved;
    download.hidden=true;result.hidden=false;
    await copyPath();
  }
  async function writeInFolder(folder){
    const file=await folder.getFileHandle(filename,{create:true}),out=await file.createWritable();
    await out.write(png);await out.close();
  }
  async function saveLocally(){
    await writeInFolder(directory);
    if(archive){await writeInFolder(archive);archiveSaved=true}
    choose.textContent='Archivordner wählen';
    await saved('/tmp/'+filename);
  }
  choose.onclick=async()=>{
    busy(true);
    try{
      const handle=await window.showDirectoryPicker({id:directory?'splatdrive-archiv':'splatdrive-feedback',mode:'readwrite'});
      if(!directory){
        if(handle.name!=='tmp'){show('Bitte den Ordner /tmp wählen.');return}
        directory=handle;
      }else{
        if(handle.name!=='screenshots'){show('Bitte den Projektordner screenshots wählen.');return}
        archive=handle;
      }
      await saveLocally();
    }catch(err){
      if(err.name!=='AbortError')show('Speichern fehlgeschlagen. Bitte den Ordner erneut wählen.');
    }finally{busy(false)}
  };
  copy.onclick=async()=>{busy(true);try{await copyPath()}finally{busy(false)}};
  imageCopy.onclick=async()=>{
    busy(true);
    try{
      if(await writeImage(png))show('Bild in die Zwischenablage kopiert');
      else imageFailed();
    }finally{busy(false)}
  };
  download.onclick=()=>{
    const link=document.createElement('a');
    link.href=URL.createObjectURL(png);link.download=filename;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
  close.onclick=dismiss;
  busy(true);
  button.onclick=()=>request(false);
  direct.onclick=()=>request(true);
  async function request(clipboardOnly){
    dismiss();busy(true);
    try{
      const frame=new Promise(resolve=>{pending=resolve});
      const writing=clipboardOnly&&writeImage(frame);
      png=await frame;
      if(!png){show('Screenshot konnte nicht erstellt werden.');return}
      filename='splatdrive-v'+programVersion+'-'+(crypto.randomUUID?.()??Date.now())+'.png';
      if(clipboardOnly){
        if(await writing){dismiss();tell('Bild in die Zwischenablage kopiert')}
        else imageFailed();
      }else{
        imageCopy.hidden=false;
        await save(png);
      }
    }finally{busy(false)}
  }
  async function save(blob){
    try{
      const url=new URL('/api/screenshot',location.protocol==='file:'?'http://127.0.0.1:8173':location.href);
      const response=await fetch(url,{method:'POST',headers:{'Content-Type':'image/png'},body:blob});
      if(!response.ok)throw Error('Save failed');
      const {path,archive:archived}=await response.json();
      const token=/^\/tmp\/splatdrive-([a-z0-9_]{8})\.png$/.exec(path);
      let verifiedPath=path;
      if(token && !archived){verifiedPath=await confirmLegacyArchive(url,token[1])}
      else if(typeof path!=='string'||!path.startsWith('/tmp/splatdrive-v'+programVersion+'-')||
        !/^\/tmp\/splatdrive-[\w-]+\.png$/.test(path)||archived!=='screenshots/'+path.slice(5))throw Error('Invalid screenshot path');
      archiveSaved=true;
      await saved(verifiedPath);
    }catch{
      archiveSaved=false;
      if(directory){
        try{await saveLocally();return}catch{directory=null;archive=null}
      }
      choose.textContent='Ordner /tmp wählen';
      choose.hidden=!window.showDirectoryPicker;
      download.hidden=false;
      show('Archiv nicht erreichbar. Du kannst das Bild kopieren oder herunterladen.');
    }
  }
  return {
    ready(){busy(false)},
    capture(lines){
      if(!pending)return;
      const resolve=pending;
      pending=null;
      // Copy the WebGL drawing buffer before the browser presents and clears it.
      const image=document.createElement('canvas'),strip=62;
      image.width=Math.max(scene.width,640);image.height=scene.height+strip;
      const ctx=image.getContext('2d');
      if(!ctx){resolve(null);return}
      ctx.fillStyle='#19201c';ctx.fillRect(0,0,image.width,image.height);
      ctx.drawImage(scene,Math.floor((image.width-scene.width)/2),0);
      const versionLabel='v'+programVersion;
      ctx.font='bold 28px monospace';
      const badgeWidth=Math.ceil(ctx.measureText(versionLabel).width)+18;
      ctx.fillStyle='#ff985e';ctx.fillRect(10,scene.height+10,badgeWidth,40);
      ctx.fillStyle='#171c19';ctx.fillText(versionLabel,19,scene.height+40);
      const textLeft=badgeWidth+24;
      ctx.fillStyle='#f6f2e9';ctx.font='13px monospace';
      lines.forEach((s,i)=>ctx.fillText(s,textLeft,scene.height+16+i*18,image.width-textLeft-10));
      image.toBlob(blob=>resolve(blob?tagCapture(blob):null),'image/png');
    },
    get pending(){return !!pending}
  };
}
