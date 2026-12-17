#!/usr/bin/env python3
"""Serve Splatdrive locally and save versioned PNGs in /tmp (on Windows the temporary folder) and the project."""
import argparse
from datetime import datetime, timezone
import hashlib
from html import escape
from io import BytesIO
import json
import os
import platform
import re
import struct
import tempfile
import zlib
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
from tools.version import publish

ROOT = Path(__file__).resolve().parent
# The build of ./build-dist.sh, all in one folder named after the world.
DIST = 'dist/sierra roja'
LIMIT = 32 * 1024 * 1024
PNG_HEADER = b'\x89PNG\r\n\x1a\n'
PNG_END = bytes.fromhex('0000000049454e44ae426082')
# The copied screenshot path points here.
TEMP = Path('/tmp') if os.name == 'posix' else Path(tempfile.gettempdir())


def cpu_model():
    try:
        if os.name == 'nt':
            import winreg
            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r'HARDWARE\DESCRIPTION\System\CentralProcessor\0') as key:
                return winreg.QueryValueEx(key, 'ProcessorNameString')[0].strip()
        if platform.system() == 'Linux':
            with open('/proc/cpuinfo', encoding='utf-8') as info:
                for line in info:
                    name, _, value = line.partition(':')
                    if name.strip() == 'model name':
                        return value.strip()
    except OSError:
        pass
    return platform.processor() or platform.machine()


def save_benchmark(report):
    version = report.get('version')
    if (report.get('kind') != 'gameplay' or type(version) is not int or not 1 <= version < 10**9
            or type(report.get('score')) is not int or report['score'] < 0
            or any(type(report.get(key)) not in (int, float) or not report[key] > 0
                   for key in ('fps', 'frames', 'duration', 'metres', 'physicsSteps'))):
        raise ValueError('Invalid benchmark')
    data = json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False).encode('utf-8') + b'\n'
    folder = ROOT / 'benchmark'
    folder.mkdir(exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%SZ')
    with tempfile.NamedTemporaryFile(dir=folder, prefix=f'{stamp}-v{version}-', suffix='.json', delete=False) as out:
        out.write(data)
    return 'benchmark/' + Path(out.name).name


def legacy_lock_path(root):
    project = hashlib.sha256(os.fsencode(root)).hexdigest()[:16]
    return Path('/tmp') / f'splatdrive-{os.getuid()}-{project}.lock'


def captured_version(data):
    """The browser inserts the version immediately after IHDR."""
    if len(data) < 60 or data[37:41] != b'tEXt':
        return None
    size = int.from_bytes(data[33:37], 'big')
    if size > 40 or len(data) < 45 + size:
        return None
    entry = data[41:41 + size]
    match = re.fullmatch(rb'SplatdriveVersion\x00([1-9][0-9]{0,8})', entry)
    if match and zlib.crc32(b'tEXt' + entry) == int.from_bytes(data[41 + size:45 + size], 'big'):
        return int(match[1])
    return None


def save_png(data, version=None):
    if (len(data) < 45 or len(data) > LIMIT or not data.startswith(PNG_HEADER)
            or data[8:16] != b'\0\0\0\rIHDR' or not data.endswith(PNG_END)):
        raise ValueError('Invalid PNG')
    width, height = struct.unpack_from('>II', data, 16)
    if not (0 < width <= 8192 and 0 < height <= 8192):
        raise ValueError('Invalid image dimensions')
    if version is None:
        version = publish(ROOT)
    archive = ROOT / 'screenshots'
    archive.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    path = None
    try:
        with tempfile.NamedTemporaryFile(dir=TEMP, prefix=f'splatdrive-v{version}-{stamp}-',
                                         suffix='.png', delete=False) as image:
            path = Path(image.name)
            image.write(data)
        # Closed before it is removed: Windows cannot delete an open file.
        with tempfile.NamedTemporaryFile(dir=archive, prefix='.capture-', delete=False) as staged:
            stage = Path(staged.name)
        try:
            stage.write_bytes(data)
            os.link(stage, archive / path.name)
        finally:
            stage.unlink(missing_ok=True)
    except OSError:
        if path is not None:
            path.unlink(missing_ok=True)
        raise
    return str(path)


class GameHandler(SimpleHTTPRequestHandler):
    def allowed(self):
        port = self.server.server_port
        hosts = {f'127.0.0.1:{port}', f'localhost:{port}'}
        origin = self.headers.get('Origin')
        return (self.headers.get('Host') in hosts and
                (origin in (None, 'null') or origin in {f'http://{host}' for host in hosts}))

    def end_headers(self):
        if urlsplit(self.path).path == '/api/screenshot' and self.allowed():
            origin = self.headers.get('Origin')
            if origin:
                self.send_header('Access-Control-Allow-Origin', origin)
                self.send_header('Vary', 'Origin')
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_OPTIONS(self):
        if urlsplit(self.path).path != '/api/screenshot' or not self.allowed():
            self.send_error(403)
            return
        self.send_response(204)
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.end_headers()

    def save_report(self, benchmark):
        try:
            size = int(self.headers.get('Content-Length', '0'))
            limit = 8 * 1024 * 1024 if benchmark else 65536
            if self.headers.get_content_type() != 'application/json' or not 0 < size <= limit:
                raise ValueError('Invalid report')
            report = json.loads(self.rfile.read(size))
            if not isinstance(report, dict):
                raise ValueError('Invalid report')
            if benchmark:
                path = save_benchmark(report)
                payload = json.dumps({'path': path}).encode()
                self.send_response(201)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            report['time'] = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
            archive = ROOT / 'screenshots'
            archive.mkdir(parents=True, exist_ok=True)
            with open(archive / 'start-reports.jsonl', 'a', encoding='utf-8') as log:
                log.write(json.dumps(report, ensure_ascii=False) + '\n')
        except (ValueError, OSError):
            self.send_error(400)
            return
        self.send_response(204)
        self.end_headers()

    def do_POST(self):
        url = urlsplit(self.path)
        if url.path in ('/api/start-report', '/api/benchmark') and self.allowed():
            self.save_report(url.path == '/api/benchmark')
            return
        if url.path != '/api/screenshot' or not self.allowed():
            self.send_error(403)
            return
        if self.headers.get_content_type() != 'image/png':
            self.send_error(415)
            return
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= LIMIT:
                self.send_error(413)
                return
            data = self.rfile.read(size)
            if len(data) != size:
                raise ValueError('Incomplete image')
            current = publish(ROOT)
            captured = captured_version(data)
            versions = parse_qs(url.query, keep_blank_values=True).get('v', [str(captured or current)])
            if len(versions) != 1 or not re.fullmatch(r'[1-9][0-9]{0,8}', versions[0]) or int(versions[0]) > current:
                raise ValueError('Invalid program version')
            if captured and captured != int(versions[0]):
                raise ValueError('Image version does not match the requested version')
            path = save_png(data, int(versions[0]))
        except ValueError:
            self.send_error(400)
            return
        except OSError:
            self.send_error(500)
            return
        payload = json.dumps({'path': path, 'archive': 'screenshots/' + Path(path).name}).encode()
        self.send_response(201)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def send_head(self):
        path = unquote(urlsplit(self.path).path)
        if path in ('/', '/index.html', '/src/fahrzeug.html'):
            # Include the number in the first paint, even before main.js loads.
            version = publish(ROOT)
            page = ROOT / ('src/fahrzeug.html' if path == '/src/fahrzeug.html' else 'index.html')
            html = page.read_text(encoding='utf-8').replace(
                'data-program-version>…', f'data-program-version>v{version}')
            if path != '/src/fahrzeug.html' and self.allowed():
                html = html.replace('<head>', f'<head>\n<meta name="splatdrive-cpu" content="{escape(cpu_model())}">', 1)
            content = html.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(content)))
            self.end_headers()
            return BytesIO(content)
        if path == '/src/version.js':
            publish(ROOT)
        if 'If-Modified-Since' in self.headers:
            del self.headers['If-Modified-Since']
        if path not in ('/', '/index.html', '/style.css', f'/{DIST}/', f'/{DIST}/index.html'):
            resolved = Path(self.translate_path(self.path)).resolve()
            if not (resolved.is_file() and any(resolved.is_relative_to(base) for base in
                    (ROOT / 'src', ROOT / DIST / 'assets'))):
                self.send_error(404)
                return None
        return super().send_head()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8173)
    args = parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1', args.port), partial(GameHandler, directory=ROOT)) as server:
        # Pre-versioning servers ran only on Linux and macOS (tools/legacy_capture.py).
        lock = legacy_lock_path(ROOT) if hasattr(os, 'getuid') else None
        if args.port == 8173 and lock and lock.is_file():
            os.utime(lock)
        print(f'Splatdrive · http://127.0.0.1:{server.server_port}/', flush=True)
        server.serve_forever()
