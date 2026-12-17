const {app, BrowserWindow, dialog, shell} = require('electron');
const path = require('node:path');

const test = process.argv.includes('--sierra-smoke-test');
const fallback = '--sierra-default-gpu';
const preferGL = process.platform === 'win32' && !process.argv.includes(fallback);
// Chromium chooses its GPU process backend before the first window exists.
if (preferGL) {
  app.commandLine.appendSwitch('use-gl', 'angle');
  app.commandLine.appendSwitch('use-angle', 'gl');
}
if (test) console.log('Requested ANGLE backend:', app.commandLine.getSwitchValue('use-angle'));

let win, finished = false;
function failed(message) {
  if (finished) return;
  finished = true;
  console.error(message);
  if (preferGL && !test) {
    // Drop our switches on the second process. Never retry more than once.
    app.relaunch({args: [fallback]});
    app.exit();
    return;
  }
  if (!test) dialog.showErrorBox('Sierra Roja', message);
  app.exit(1);
}

// Run in the game page. Read the actual scene context, not a second probe
// context which might run on a different GPU on a hybrid laptop.
function firstFrame(preferGL, cpu) {
  document.documentElement.dataset.cpu = cpu;
  const loading = document.getElementById('loading');
  const scene = document.getElementById('scene');
  return new Promise((resolve, reject) => {
    scene.addEventListener('webglcontextlost', () => reject(Error('Lost WebGL during startup.')), {once:true});
    const observer = new MutationObserver(check);
    observer.observe(loading, {attributes:true, attributeFilter:['hidden', 'aria-valuenow']});
    let checked = !preferGL;
    check();
    function check() {
      // Avoid spending minutes building the whole world on a software renderer.
      if (!checked) {
        let driver;
        try { driver = JSON.parse(localStorage.getItem('splatdrive-load-report'))?.progress?.driver; } catch {}
        if (driver) {
          checked = true;
          if (/swiftshader|llvmpipe|basic render/i.test(driver)) {
            observer.disconnect();
            reject(Error('OpenGL hardware acceleration unavailable.'));
            return;
          }
        }
      }
      if (!loading.hidden) return;
      observer.disconnect();
      const error = document.getElementById('notice').textContent;
      const gl = scene.getContext('webgl2');
      if (!gl || gl.isContextLost() || document.getElementById('screenshot').disabled) {
        reject(Error(error || 'WebGL 2 with hardware acceleration is required.'));
        return;
      }
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
      let report;
      try { report = JSON.parse(localStorage.getItem('splatdrive-load-report'))?.shown; } catch {}
      resolve({renderer, compact: report?.compact, programs: report?.programs?.length,
        firstFrameMs: Math.round(performance.now())});
    }
  });
}

app.on('window-all-closed', () => app.quit());
app.whenReady().then(async () => {
  win = new BrowserWindow({
    title: 'Sierra Roja', width: 1280, height: 800, backgroundColor: '#191c1b',
    webPreferences: {sandbox:true, contextIsolation:true, nodeIntegration:false}
  });
  win.removeMenu();
  win.on('close', () => { finished = true; });
  const page = win.webContents;
  // F11 switches the native window independently of the HTML fullscreen API.
  function syncFullscreen() {
    page.executeJavaScript(`document.documentElement.dataset.nativeFullscreen = '${win.isFullScreen()}';
      window.dispatchEvent(new Event('nativefullscreenchange'))`);
  }
  win.on('enter-full-screen', syncFullscreen);
  win.on('leave-full-screen', syncFullscreen);
  page.on('did-finish-load', syncFullscreen);
  page.on('will-navigate', event => event.preventDefault());
  page.setWindowOpenHandler(({url}) => {
    if (['doi.org', 'creativecommons.org', 'sketchfab.com'].some(host => url.startsWith('https://' + host + '/'))) {
      shell.openExternal(url);
    }
    return {action:'deny'};
  });
  page.on('before-input-event', (event, key) => {
    if (key.type === 'keyDown' && !key.isAutoRepeat && key.key === 'F11') {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });
  page.on('render-process-gone', (_, details) => failed('Game renderer stopped: ' + details.reason));
  await win.loadFile(path.join(__dirname, 'index.html'), {query:{shaders:'compact'}});
  const cpu = require('node:os').cpus()[0]?.model ?? '';
  const result = await page.executeJavaScript('(' + firstFrame.toString() + ')(' + preferGL + ',' + JSON.stringify(cpu) + ')');
  console.log('Sierra Roja', JSON.stringify(result));
  if (test) {
    if (!result.compact || !result.programs || (preferGL && !/OpenGL/i.test(result.renderer))) {
      throw Error('Unexpected graphics configuration.');
    }
    app.exit(0);
  }
  finished = true;
}).catch(error => failed(error.message));
