import io
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

import numpy as np
from PIL import Image

from tools.bench.compare import image_metrics, main, within

TOLERANCE = {'pixel_threshold': 8, 'max_over': 0.0005, 'max_mean': 0.5}


def image(value=100, w=40, h=20):
    return np.full((h, w, 3), value, dtype=np.uint8)


def run_dir(root, ids, gpu=10.0):
    root.mkdir(parents=True)
    stations = []
    for i in ids:
        Image.fromarray(image()).save(root / f'{i}.png')
        stations.append({'id': i, 'passMs': {'accumulation': gpu}, 'gpuMs': gpu, 'file': f'{i}.png'})
    (root / 'results.json').write_text(json.dumps({'version': 1, 'stations': stations}))
    return root


class ImageMetrics(unittest.TestCase):
    def test_identical(self):
        m = image_metrics(image(), image(), 8)
        self.assertEqual((m['max_diff'], m['over'], m['mean_diff']), (0, 0, 0))
        self.assertTrue(within(m, TOLERANCE))

    def test_single_pixel(self):
        b = image()
        b[3, 5, 1] += 40
        m = image_metrics(image(), b, 8)
        self.assertEqual(m['max_diff'], 40)
        self.assertAlmostEqual(m['over'], 1 / (40 * 20))

    def test_below_threshold(self):
        m = image_metrics(image(), image(103), 8)
        self.assertEqual(m['over'], 0)
        self.assertAlmostEqual(m['mean_diff'], 3)
        self.assertFalse(within(m, TOLERANCE))


class Runs(unittest.TestCase):
    def test_station_mismatch(self):
        with tempfile.TemporaryDirectory() as tmp:
            a = run_dir(Path(tmp) / 'a', ['eins', 'zwei'])
            b = run_dir(Path(tmp) / 'b', ['eins'])
            out = io.StringIO()
            with redirect_stdout(out):
                code = main([str(a), str(b)])
            self.assertEqual(code, 1)
            self.assertIn('zwei', out.getvalue())

    def test_equal_runs_report_gain(self):
        with tempfile.TemporaryDirectory() as tmp:
            a = run_dir(Path(tmp) / 'a', ['eins'], gpu=10.0)
            b = run_dir(Path(tmp) / 'b', ['eins'], gpu=8.0)
            out = io.StringIO()
            with redirect_stdout(out):
                code = main([str(a), str(b)])
            self.assertEqual(code, 0)
            self.assertIn('-20.0 %', out.getvalue())


    def test_image_over_tolerance_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            a, b = run_dir(Path(tmp) / 'a', ['x']), run_dir(Path(tmp) / 'b', ['x'])
            changed = image()
            changed[:10, :10] = 200          # 100 of 800 pixels far over the threshold
            Image.fromarray(changed).save(b / 'x.png')
            out = io.StringIO()
            with redirect_stdout(out):
                code = main([str(a), str(b)])
        self.assertEqual(code, 1)
        self.assertIn('1 Stationen über Toleranz', out.getvalue())

    def test_prefers_fastest_frame(self):
        with tempfile.TemporaryDirectory() as tmp:
            a = run_dir(Path(tmp) / 'a', ['eins'], gpu=10.0)
            b = run_dir(Path(tmp) / 'b', ['eins'], gpu=30.0)
            for run, fastest in ((a, 10.0), (b, 5.0)):
                data = json.loads((run / 'results.json').read_text())
                data['stations'][0]['gpuMinMs'] = fastest
                (run / 'results.json').write_text(json.dumps(data))
            out = io.StringIO()
            with redirect_stdout(out):
                main([str(a), str(b)])
            self.assertIn('-50.0 %', out.getvalue())


if __name__ == '__main__':
    unittest.main()
