// Exercise the F2 panel and the isolated circuit frame without allocating a second GPU scene.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const html=(await readFile(new URL('../index.html',import.meta.url),'utf8')).replace('src="src/main.js"','');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const page=await browser.newPage({viewport:{width:375,height:720}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',request=>{
    const path=new URL(request.request().url()).pathname;
    if(path==='/')return request.fulfill({contentType:'text/html',body:html});
    if(path==='/index.html')return request.fulfill({contentType:'text/html',body:`<script type="module">
      import {benchmarkWorld} from './src/benchmark-ui.js';
      import {rememberTracks} from './src/world-memory.js';
      import {makeTracks} from './src/tracks.js';
      const memory=rememberTracks(makeTracks(),{temporary:true});
      await memory.ready;
      parent.postMessage({label:'Ready '+benchmarkWorld.quality+' '+benchmarkWorld.mirror},location.origin);
    </script>`});
    if(path!=='/style.css'&&!path.endsWith('.js'))return request.abort();
    return request.fulfill({path:new URL('..'+path,import.meta.url).pathname});
  });
  await page.goto('http://127.0.0.1:8173/');
  await page.evaluate(async()=>{
    const {bindBenchmark}=await import('./src/benchmark-ui.js');
    const debug=document.querySelector('#debug');
    debug.hidden=false;
    document.querySelector('#benchmark').disabled=false;
    window.runs=[];
    bindBenchmark({start(){debug.hidden=true},finish(result){debug.hidden=false;window.runs.push(result)}});
  });
  const button=page.locator('#benchmark');
  const layout=await page.locator('.debug-actions button').evaluateAll(nodes=>nodes.map(n=>[n.offsetTop,n.scrollWidth<=n.clientWidth]));
  assert.equal(layout.length,3);
  assert.ok(layout.every(([y,fits])=>y===layout[0][0]&&fits));
  await page.selectOption('#quality','niedrig');
  await page.locator('#mirror-toggle').evaluate(b=>b.setAttribute('aria-pressed','true'));
  await button.click();
  await page.getByText('Ready niedrig true').waitFor();
  const stores=()=>page.evaluate(async()=>(await indexedDB.databases()).map(x=>x.name));
  const names=await stores();
  assert.equal(names.length,1);
  assert.match(names[0],/^splatdrive-benchmark-/);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('iframe').count(),0);
  await page.waitForFunction(async()=>!(await indexedDB.databases()).length,null,{timeout:3000});
  await button.click();
  await page.getByText('Ready niedrig true').waitFor();
  await page.evaluate(()=>window.postMessage({error:'Wrong sender'},location.origin));
  await page.frames()[1].evaluate(()=>parent.postMessage({progress:.5},location.origin));
  await page.waitForFunction(()=>document.querySelector('#benchmark-progress').value===.5);
  await page.frames()[1].evaluate(()=>parent.postMessage({result:{score:1000,quality:'niedrig',fps:60,p95:16.67,metres:6616,width:240,height:461}},location.origin));
  await page.getByText('Gameplay score 1000').waitFor();
  assert.match(await page.locator('#benchmark-options').textContent(),/Low.*6.62 km/);
  assert.equal(await page.evaluate(()=>window.runs[1].score),1000);
  await button.click();
  await page.setViewportSize({width:800,height:640});
  await page.getByText('Window size changed').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Benchmark controls OK');
}finally{await browser.close()}
