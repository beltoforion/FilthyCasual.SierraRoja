"""Build both portable x64 distributions on Linux from pinned Electron archives."""
from hashlib import sha256
from pathlib import Path
import json
import os
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist' / 'releases'
CACHE = Path(os.environ.get('ELECTRON_CACHE', ROOT / 'dist' / 'cache'))
ELECTRON = '45.7.0'
SHA256 = {
    'win32': '911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82',
    'linux': '12d485d751fd7b301898d7186704f8826e639d9d246be12edc7f3bb0090e768d',
}


def digest(path):
    with path.open('rb') as src:
        h = sha256()
        for block in iter(lambda: src.read(1048576), b''):
            h.update(block)
        return h.hexdigest()


def runtime(platform):
    archive = CACHE / f'electron-v{ELECTRON}-{platform}-x64.zip'
    if not archive.exists():
        url = f'https://github.com/electron/electron/releases/download/v{ELECTRON}/{archive.name}'
        subprocess.run(['curl', '-fL', '--retry', '3', '--remove-on-error', '-o', archive, url], check=True)
    if digest(archive) != SHA256[platform]:
        raise ValueError(f'Unexpected SHA-256 for {archive}')
    return archive


def package(platform, version, stage):
    windows = platform == 'win32'
    system = 'windows' if windows else 'linux'
    name = f'SierraRoja-v{version}-{system}-x64'
    folder = stage / name
    subprocess.run(['unzip', '-q', runtime(platform), '-d', folder], check=True)
    (folder / 'resources/default_app.asar').unlink()
    exe = 'Sierra Roja.exe' if windows else 'sierra-roja'
    (folder / ('electron.exe' if windows else 'electron')).rename(folder / exe)
    app = folder / 'resources/app'
    app.mkdir()
    (app / 'package.json').write_text(json.dumps({
        'name': 'sierra-roja', 'productName': 'Sierra Roja', 'version': f'0.{version}.0',
        'main': 'main.cjs', 'private': True,
    }))
    shutil.copyfile(ROOT / 'desktop/main.cjs', app / 'main.cjs')
    web = ROOT / 'dist/sierra roja'
    (app / 'assets').mkdir()
    for asset in ('assets/main.js', 'assets/style.css', 'assets/fahrzeug.js', 'assets/fahrzeug.html'):
        shutil.copyfile(web / asset, app / asset)
    # No development server or external requests in the desktop edition.
    csp = """<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'none'; object-src 'none'; base-uri 'none'">"""
    html = (web / 'index.html').read_text()
    (app / 'index.html').write_text(html.replace('<head>', '<head>\n' + csp))
    archive = stage / (name + ('.zip' if windows else '.tar.gz'))
    if windows:
        cmd = ['zip', '-qr', '-6', archive, name]
    else:
        cmd = ['tar', '-czf', archive, name]
    subprocess.run(cmd, check=True, cwd=stage)
    return archive


def main():
    OUT.mkdir(exist_ok=True, parents=True)
    CACHE.mkdir(exist_ok=True, parents=True)
    subprocess.run([ROOT / 'build-dist.sh'], check=True)
    version = re.search(r'programVersion=(\d+)', (ROOT / 'src/version.js').read_text())[1]
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        stage = Path(tmp)
        files = [package(platform, version, stage) for platform in SHA256]
        sums = stage / 'SHA256SUMS'
        sums.write_text(''.join(f'{digest(f)}  {f.name}\n' for f in files))
        for f in files + [sums]:
            print(f.replace(OUT / f.name))


if __name__ == '__main__':
    main()
