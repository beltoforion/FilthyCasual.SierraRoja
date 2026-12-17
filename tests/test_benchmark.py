import json
from functools import partial
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import serve


class BenchmarkTests(unittest.TestCase):
    def test_save_completed_laps(self):
        run = dict(kind='gameplay', version=739, score=1000, fps=60, frames=9800,
                   duration=163333, metres=6616, physicsSteps=19600, mirror=False,
                   cpu={'model': 'Test CPU'}, gpu={'renderer': 'Test GPU'},
                   load={'game': {'totalMs': 3100}, 'benchmark': {'totalMs': 2300}},
                   frameSamples=[[i * 16.67, 16.67, i * .67, 100, -500] for i in range(9800)])
        with TemporaryDirectory() as tmp, patch.object(serve, 'ROOT', Path(tmp)):
            handler = partial(serve.GameHandler, directory=tmp)
            with serve.ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
                thread = Thread(target=server.serve_forever)
                thread.start()
                try:
                    address = f'http://127.0.0.1:{server.server_port}'

                    def save(data, origin=address):
                        request = Request(address + '/api/benchmark', json.dumps(data).encode(),
                                          {'Content-Type': 'application/json', 'Origin': origin})
                        with urlopen(request, timeout=5) as response:
                            self.assertEqual(response.status, 201)
                            return json.load(response)['path']

                    first, second = save(run), save(run)
                    self.assertNotEqual(first, second)
                    for name in (first, second):
                        self.assertRegex(name, r'^benchmark/\d{8}-\d{6}Z-v739-\w+\.json$')
                        self.assertEqual(json.loads((Path(tmp) / name).read_text()), run)
                    for invalid, origin, status in [({'error': 'cancelled'}, address, 400),
                                                    (dict(run, version='../invalid'), address, 400),
                                                    (run, 'https://example.org', 403)]:
                        with self.assertRaises(HTTPError) as error:
                            save(invalid, origin)
                        self.assertEqual(error.exception.code, status)
                    self.assertEqual(len(list((Path(tmp) / 'benchmark').iterdir())), 2)
                finally:
                    server.shutdown()
                    thread.join()
