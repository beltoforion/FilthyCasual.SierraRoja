// Exercise the real screenshot controls on a small canvas without starting
// the world or reading or replacing anything on the system clipboard.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {programVersion} from '../src/version.js';

const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const page=await browser.newPage({viewport:{width:360,height:640}});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  let posts=0;
  await page.route('**/*',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/')return route.fulfill({contentType:'text/html',body:html.replace('src="src/main.js"','')});
    if(path==='/api/screenshot'){posts++;return route.abort()}
    if(!['/style.css','/src/screenshot.js','/src/version.js'].includes(path))return route.abort();
    return route.fulfill({path:new URL('..'+path,import.meta.url).pathname});
  });
  await page.goto('http://127.0.0.1:8173/');
  await page.evaluate(async()=>{
    const {setupScreenshots}=await import('/src/screenshot.js');
    const canvas=document.querySelector('#scene');
    canvas.width=800;canvas.height=400;
    document.querySelector('#loading').hidden=true;
    document.querySelector('#more-panel').hidden=false;
    window.shots=setupScreenshots(canvas);
    shots.ready();
    window.writes=[];
    Object.defineProperty(navigator,'clipboard',{value:{
      async write([item]){
        writes.push(item);
        if(writes.length===1)throw new DOMException('Denied','NotAllowedError');
      }
    }});
  });
  assert.equal(await page.locator('#screenshot-copy').count(),0);
  await page.click('#screenshot');
  await page.evaluate(()=>shots.capture(['Test']));
  await page.waitForSelector('#download-shot:visible');
  assert.equal(posts,1);
  assert.equal(await page.evaluate(()=>writes.length),0);
  await page.click('#copy-image');
  await page.waitForSelector('#copy-image:enabled');
  assert.match(await page.textContent('#shot-message'),/Could not copy/);
  assert.equal(await page.isVisible('#shot-path'),false);
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('#download-shot')]);
  const png=await readFile(await download.path());
  assert.ok(png.includes(Buffer.from('SplatdriveVersion\0'+programVersion)));
  await page.click('#copy-image');
  await page.waitForSelector('#copy-image:enabled');
  const result=await page.evaluate(async()=>{
    const [first,second]=await Promise.all(writes.map(item=>item.getType('image/png')));
    const image=await createImageBitmap(second);
    return [image.width,image.height,first.size,second.size,shots.pending];
  });
  assert.deepEqual(result,[800,462,png.length,png.length,false]);
  await page.click('#dismiss-shot');
  await page.click('#screenshot');
  await page.evaluate(()=>shots.capture(['Offline']));
  await page.waitForSelector('#copy-image:visible');
  assert.equal(posts,2);
  await page.click('#copy-image');
  assert.equal(await page.evaluate(()=>writes.length),3);
  assert.deepEqual(errors,[]);
  console.log('Screenshot, PNG download, clipboard retry and offline fallback OK');
}finally{await browser.close()}
