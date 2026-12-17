// Exercise the F2 panel and the isolated circuit frame without allocating a second GPU scene.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const html=(await readFile(new URL('../index.html',import.meta.url),'utf8')).replace('src="src/main.js"','');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const page=await browser.newPage({viewport:{width:375,height:720}});
  const errors=[],archived=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',request=>{
    const path=new URL(request.request().url()).pathname;
    if(path==='/')return request.fulfill({contentType:'text/html',body:html.replace('<head>','<head><meta name="splatdrive-cpu" content="Test CPU">')});
    if(path==='/api/benchmark'){
      archived.push(request.request().postDataJSON());
      return request.fulfill({status:201,json:{path:'benchmark/test.json'}});
    }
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
  const setup=()=>page.evaluate(async()=>{
    const {bindBenchmark}=await import('./src/benchmark-ui.js');
    const debug=document.querySelector('#debug');
    debug.hidden=false;
    document.querySelector('#benchmark').disabled=false;
    window.runs=[];
    bindBenchmark({load:{totalMs:3400},start(){debug.hidden=true},finish(result){debug.hidden=false;window.runs.push(result)}});
  });
  await setup();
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
  assert.equal(await page.locator('#benchmark-history').isVisible(),false);
  await page.waitForFunction(async()=>!(await indexedDB.databases()).length,null,{timeout:3000});
  await button.click();
  await page.getByText('Ready niedrig true').waitFor();
  await page.evaluate(()=>window.postMessage({error:'Wrong sender'},location.origin));
  await page.frames()[1].evaluate(()=>parent.postMessage({progress:.5},location.origin));
  await page.waitForFunction(()=>document.querySelector('#benchmark-progress').value===.5);
  const complete=score=>page.frames()[1].evaluate(async score=>{
    const {makeGameplayBenchmark,benchmarkWorld}=await import('./src/benchmark-ui.js');
    const route={at:y=>({x:0,y,nx:1,ny:0,curvature:0}),traffic:[],weather:'day',length:6616};
    const car={x:0,y:0,angle:0,speed:30,distance:0};
    const lap=makeGameplayBenchmark(route,document.createElement('canvas'),{step(){}},{
      gpu:{renderer:'Test GPU'},compact:benchmarkWorld.shaders!=='full',load:{totalMs:1200}});
    for(let i=0;i<360;i++)lap.input(car);
    for(let frame=0;frame<1700;frame++){
      if(lap.frame(frame*(1000/60)*(1000/score),3+frame/60,car))return;
      lap.input(car);car.y+=4;car.distance+=4;
    }
    throw Error('Test lap did not finish');
  },score);
  await complete(1000);
  await page.getByText('Gameplay score 1000').waitFor();
  await page.getByText('Saved · benchmark/test.json').waitFor();
  assert.match(await page.locator('#benchmark-system').innerText(),/3.4 s.*1.2 s.*Test CPU.*Test GPU/s);
  assert.equal(archived.length,1);
  assert.equal(archived[0].displayMode,'windowed');
  assert.match(await page.locator('#benchmark-options').textContent(),/Windowed/);
  assert.equal(archived[0].compiledShaders,'compact');
  assert.match(await page.locator('#benchmark-system').innerText(),/Compact \(drive\)/);
  assert.match(await page.locator('#benchmark-options').textContent(),/Low.*6.62 km/);
  assert.equal(await page.evaluate(()=>window.runs[1].score),1000);
  await button.click();
  await page.setViewportSize({width:800,height:640});
  await page.getByText('Window size changed').waitFor();
  await page.reload();await setup();
  await page.evaluate(()=>history.replaceState(null,'','?shaders=full'));
  await page.evaluate(()=>document.documentElement.requestFullscreen());
  await button.click();
  await page.getByText('Ready mittel false').waitFor();
  await complete(950);
  await page.getByText('Gameplay score 950').waitFor();
  await page.getByText('Saved · benchmark/test.json').waitFor();
  assert.equal(archived[1].compiledShaders,'full');
  assert.equal(archived[1].displayMode,'fullscreen');
  assert.match(await page.locator('#benchmark-options').textContent(),/Fullscreen/);
  assert.match(await page.locator('#benchmark-system').innerText(),/Shaders · Full/);
  await page.locator('#benchmark-history summary').click();
  const items=page.locator('#benchmark-list li');
  assert.equal(await items.count(),2);
  assert.match(await items.first().innerText(),/950.*Fullscreen.*Mirror off/s);
  assert.match(await items.last().innerText(),/1000.*Windowed.*Mirror on/s);
  const downloaded=page.waitForEvent('download');
  await page.locator('#benchmark-export').click();
  const runs=JSON.parse(await readFile(await (await downloaded).path(),'utf8'));
  assert.deepEqual(runs.map(r=>r.score),[950,1000]);
  assert.ok(runs.every(r=>r.gpu.renderer==='Test GPU'&&r.cpu.model==='Test CPU'&&r.version>0&&Date.parse(r.date)));
  assert.deepEqual(runs,archived.slice().reverse());
  await page.evaluate(()=>document.exitFullscreen());
  const nativeFullscreen=on=>page.evaluate(on=>{
    document.documentElement.dataset.nativeFullscreen=String(on);
    window.dispatchEvent(new Event('nativefullscreenchange'));
  },on);
  await nativeFullscreen(true);
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error('Storage full')}});
  await page.evaluate(()=>history.replaceState(null,'','?shaders=compact'));
  await button.click();
  await page.getByText('Ready mittel false').waitFor();
  await complete(900);
  await page.locator('#benchmark-storage').waitFor();
  await page.waitForFunction(()=>window.runs.at(-1)?.shaders==='compact');
  assert.equal(await page.evaluate(()=>window.runs.at(-1).compiledShaders),'compact');
  assert.equal(await page.evaluate(()=>window.runs.at(-1).displayMode),'fullscreen');
  await button.click();
  await page.getByText('Ready mittel false').waitFor();
  await nativeFullscreen(false);
  await page.getByText('Display mode changed').waitFor();
  assert.equal(await items.count(),3);
  assert.deepEqual(errors,[]);
  console.log('Benchmark controls OK');
}finally{await browser.close()}
