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

export function setupScreenshots(scene){
  const button=el('screenshot'),result=el('shot-result'),pathField=el('shot-path');
  const copy=el('copy-path'),choose=el('choose-shot-folder'),message=el('shot-message');
  let pending=false,directory=null,archive=null,unsaved=null,filename='',archiveSaved=false;
  async function copyPath(){
    try{
      await navigator.clipboard.writeText(pathField.value);
      message.textContent=(archiveSaved?'Screenshot archived':'Saved to /tmp')+' · Path copied';
      copy.hidden=true;
    }catch{
      message.textContent='Screenshot saved · Copy the path below';
      copy.hidden=false;pathField.focus();pathField.select();
    }
  }
  async function saved(path){
    pathField.value=path;pathField.hidden=false;choose.hidden=archiveSaved;result.hidden=false;
    if(archiveSaved)unsaved=null;
    await copyPath();
  }
  async function writeInFolder(folder){
    const file=await folder.getFileHandle(filename,{create:true}),out=await file.createWritable();
    await out.write(unsaved);await out.close();
  }
  async function saveLocally(){
    await writeInFolder(directory);
    if(archive){await writeInFolder(archive);archiveSaved=true}
    choose.textContent='Choose the screenshots archive folder';
    await saved('/tmp/'+filename);
  }
  choose.onclick=async()=>{
    choose.disabled=button.disabled=true;
    try{
      const handle=await window.showDirectoryPicker({id:directory?'splatdrive-archiv':'splatdrive-feedback',mode:'readwrite'});
      if(!directory){
        if(handle.name!=='tmp'){message.textContent='Choose the /tmp system folder.';return}
        directory=handle;
      }else{
        if(handle.name!=='screenshots'){message.textContent='Choose the project’s screenshots folder.';return}
        archive=handle;
      }
      await saveLocally();
    }catch(err){
      if(err.name!=='AbortError')message.textContent='Save failed. Choose the folder again or run python3 serve.py.';
    }finally{choose.disabled=button.disabled=false}
  };
  copy.onclick=copyPath;el('dismiss-shot').onclick=()=>{result.hidden=true};
  button.disabled=true;
  button.onclick=()=>{pending=true;button.disabled=true;result.hidden=true};
  async function save(blob){
    try{
      if(!blob)throw Error('Could not create the PNG.');
      blob=tagCapture(blob);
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
      unsaved=blob;filename='splatdrive-v'+programVersion+'-'+crypto.randomUUID()+'.png';archiveSaved=false;
      pathField.hidden=true;copy.hidden=true;result.hidden=false;
      if(directory&&blob){
        try{await saveLocally();return}catch{directory=null;archive=null}
      }
      choose.textContent='Choose /tmp folder';
      choose.hidden=!blob||!window.showDirectoryPicker;
      message.textContent=choose.hidden?'To save screenshots in /tmp, start the local game server with python3 serve.py.':
        'Select the /tmp system folder to save the screenshot.';
    }finally{button.disabled=false}
  }
  return {
    ready(){button.disabled=false},
    capture(lines){
      if(!pending)return;
      pending=false;
      // Copy the WebGL drawing buffer before the browser presents and clears it.
      const image=document.createElement('canvas'),strip=62;
      image.width=Math.max(scene.width,640);image.height=scene.height+strip;
      const ctx=image.getContext('2d');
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
      image.toBlob(save,'image/png');
    },
    get pending(){return pending}
  };
}
