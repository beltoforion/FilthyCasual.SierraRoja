import base64
from concurrent.futures import ThreadPoolExecutor
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch
import struct
from urllib.request import urlopen
import zlib

import serve
from tools.version import publish

try:  # The bridge to pre-versioning servers needs flock and exists only on Linux and macOS.
    from tools.legacy_capture import archive_legacy
except ImportError:
    archive_legacy = None


class VersionTests(unittest.TestCase):
    def test_version_in_initial_html(self):
        for path in ('/?shaders=full', '/index.html', '/src/fahrzeug.html'):
            with self.subTest(path=path), patch.object(serve, 'publish', return_value=1234):
                handler = Mock(path=path)
                with serve.GameHandler.send_head(handler) as stream:
                    content = stream.read()
                handler.send_header.assert_any_call('Content-Length', str(len(content)))
                html = content.decode('utf-8')
                self.assertNotIn('data-program-version>…', html)
                self.assertIn('data-program-version>v1234', html)
                if path != '/src/fahrzeug.html':
                    self.assertRegex(html, r'<h1>[^<]+<small data-program-version>v1234')
                    self.assertRegex(html, r'class="map-bottom".+data-program-version>v1234')

    def test_equal_size_edit_and_parallel_publish(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            for name in ('index.html', 'style.css', 'src/main.js', 'serve.py', 'build-dist.sh', 'tools/version.py'):
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(b'ab')
            self.assertEqual(publish(root), 1)
            js = root / 'src/main.js'
            old = js.stat()
            js.write_bytes(b'cd')
            os.utime(js, ns=(old.st_atime_ns, old.st_mtime_ns))
            with ThreadPoolExecutor(4) as threads:
                self.assertEqual(list(threads.map(publish, [root] * 8)), [2] * 8)
            (root / 'screenshots').mkdir()
            (root / 'screenshots/image.png').write_bytes(b'picture')
            self.assertEqual(publish(root), 2)

    def test_versioned_archive_matches_temporary_file(self):
        png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZsAAAAASUVORK5CYII=')
        with tempfile.TemporaryDirectory() as work, patch.object(serve, 'ROOT', Path(work)):
            path = Path(serve.save_png(png, 35))
            try:
                self.assertTrue(path.name.startswith('splatdrive-v35-'))
                self.assertEqual(path.parent, Path('/tmp') if os.name == 'posix' else Path(tempfile.gettempdir()))
                self.assertEqual(path.read_bytes(), png)
                self.assertEqual((Path(work) / 'screenshots' / path.name).read_bytes(), png)
            finally:
                path.unlink()

    def test_version_file_keeps_unix_line_endings(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            for name in ('index.html', 'style.css', 'src/main.js', 'serve.py', 'build-dist.sh', 'tools/version.py'):
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(b'ab')
            publish(root)
            content = (root / 'src/version.js').read_bytes()
            self.assertRegex(content, rb'^// sha256: [a-f0-9]{64}\nexport const programVersion=1;\n$')

    def test_server_starts_and_serves_the_game(self):
        server = subprocess.Popen([sys.executable, serve.__file__, '--port', '0'], stdout=subprocess.PIPE,
                                  stderr=subprocess.STDOUT)
        try:
            output = b''
            while not (address := re.search(rb'http://127\.0\.0\.1:([0-9]+)/', output)):
                line = server.stdout.readline()
                if not line:
                    self.fail(output.decode(errors='replace'))
                output += line
            with urlopen(f'http://127.0.0.1:{int(address[1])}/style.css', timeout=10) as response:
                self.assertEqual(response.status, 200)
                self.assertEqual(response.read(), (serve.ROOT / 'style.css').read_bytes())
        finally:
            server.kill()
            server.wait()
            server.stdout.close()

    @unittest.skipIf(archive_legacy is None, 'pre-versioning servers ran only on Linux and macOS')
    def test_existing_server_preserves_open_tab_version_and_confirms_both_files(self):
        png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZsAAAAASUVORK5CYII=')
        entry = b'tEXtSplatdriveVersion\x001'
        chunk = struct.pack('>I', len(entry) - 4) + entry + struct.pack('>I', zlib.crc32(entry))
        captured = png[:33] + chunk + png[33:]
        self.assertEqual(serve.captured_version(captured), 1)
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            path = root / 'splatdrive-abcdefgh.png'
            path.write_bytes(png)
            archive_legacy(path, root, 3)
            self.assertTrue(path.exists())
            for attempt in range(2):
                path.write_bytes(captured)
                archive_legacy(path, root, 3)
                self.assertFalse(path.exists())
                versioned = 'splatdrive-v1-abcdefgh.png'
                self.assertEqual((root / versioned).read_bytes(), captured)
                self.assertEqual((root / 'screenshots' / versioned).read_bytes(), captured)
                self.assertTrue((root / 'dist/sierra roja/assets/.capture-receipts/splatdrive-v1-abcdefgh.css').is_file())


if __name__ == '__main__':
    unittest.main()
