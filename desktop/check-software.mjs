// Hosted Windows runners have no hardware WebGL 2. Verify that the real
// compact shader pipeline links programs without rasterizing the entire map.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright-core';
import {fakeGl} from '../tests/fake-gl.mjs';
import {startRenderer} from '../src/render.js';

// Record the production generator's shader pairs without doing any drawing.
const recorder = fakeGl();
startRenderer({getContext: () => recorder}, {noTimer:true, compact:true});
const shaders = recorder.calls.filter(c => c[0] === 'shaderSource').map(c => c[2]);
const pairs = [];
for (let i = 0; i < shaders.length; i += 2) {
  if (shaders[i].includes('fetchSplat(')) pairs.push(shaders.slice(i, i + 2));
}
if (pairs.length !== 7) throw Error('Expected the seven shared splat programs.');

const game = spawn(process.argv[2], [
  '--sierra-smoke-test', '--sierra-default-gpu', '--use-angle=swiftshader',
  '--disable-backgrounding-occluded-windows', '--remote-debugging-port=0'
], {stdio:['ignore', 'inherit', 'pipe']});
const exited = once(game, 'exit');
const timeout = setTimeout(() => game.kill(), 150000);
try {
  const endpoint = await Promise.race([
    new Promise(resolve => game.stderr.on('data', chunk => {
      process.stderr.write(chunk);
      const url = chunk.toString().match(/ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[a-f0-9-]+/);
      if (url) resolve(url[0]);
    })),
    exited.then(([code]) => { throw Error('Game exited before the test: ' + code); }),
  ]);
  const browser = await chromium.connectOverCDP(endpoint);
  const context = browser.contexts()[0];
  const page = context.pages()[0] ?? await context.waitForEvent('page');
  page.on('pageerror', error => console.error(error.message));
  await page.waitForURL(/index\.html\?shaders=compact/);
  const ready = await page.waitForFunction(() => {
    const status = JSON.parse(localStorage.getItem('splatdrive-load-report'))?.progress;
    return status?.compact && status.driver;
  }, null, {timeout: 60000});
  console.log('Compact shaders selected on', await ready.jsonValue());
  // Keep the game from advancing to the full landscape draw during this CPU-only test.
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  for (const worker of page.workers()) await worker.evaluate(() => self.close());
  const contextHandle = await page.evaluateHandle(() => document.createElement('canvas').getContext('webgl2'));
  for (const [i, pair] of pairs.entries()) {
    await contextHandle.evaluate((gl, sources) => {
      const program = gl.createProgram();
      const shaders = sources.map((source, i) => {
        const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        return shader;
      });
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw Error([...shaders.map(s => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(program)].join('\n'));
      }
      gl.deleteProgram(program);
      for (const shader of shaders) gl.deleteShader(shader);
    }, pair);
    console.log('Linked compact splat program', i + 1);
  }
  await browser.close();
} finally {
  clearTimeout(timeout);
  game.kill();
}
