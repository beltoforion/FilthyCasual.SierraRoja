#!/usr/bin/env python3
"""Compare two benchmark runs: image equality per station and GPU time change.

    python3 tools/bench/compare.py BASE NEW [--diff-dir DIR] [--tolerance FILE]

Exit code 0 when both runs cover the same stations and every image stays
within the tolerance, otherwise 1.
"""
import argparse
import json
import statistics
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent


def image_metrics(a, b, pixel_threshold):
    """Largest channel deviation, share of pixels above the threshold, mean deviation."""
    diff = np.abs(a.astype(np.int16) - b.astype(np.int16)).max(axis=2)
    return {'max_diff': int(diff.max()), 'over': float((diff > pixel_threshold).mean()),
            'mean_diff': float(diff.mean())}


def within(metrics, tolerance):
    return metrics['over'] <= tolerance['max_over'] and metrics['mean_diff'] <= tolerance['max_mean']


def load(run):
    data = json.loads((Path(run) / 'results.json').read_text())
    return data, {s['id']: s for s in data['stations']}


def rgb(path):
    return np.asarray(Image.open(path).convert('RGB'))


def gpu_time(station):
    """Fastest sampled frame when recorded: it is robust against other load on the machine."""
    return station.get('gpuMinMs') or station.get('gpuMs')


def change(old, new):
    if old is None or new is None or old == 0:
        return None
    return 100 * (new - old) / old


def percent(value):
    return '–' if value is None else f'{value:+.1f} %'


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('base')
    parser.add_argument('new')
    parser.add_argument('--diff-dir')
    parser.add_argument('--tolerance', default=str(HERE / 'tolerance.json'))
    args = parser.parse_args(argv)
    tolerance = json.loads(Path(args.tolerance).read_text())
    base_info, base = load(args.base)
    new_info, new = load(args.new)
    print(f'Basis v{base_info["version"]} → neu v{new_info["version"]}')

    ok = True
    missing, extra = sorted(base.keys() - new.keys()), sorted(new.keys() - base.keys())
    if missing or extra:
        ok = False
        if missing:
            print('Fehlende Stationen: ' + ', '.join(missing))
        if extra:
            print('Zusätzliche Stationen: ' + ', '.join(extra))
    if args.diff_dir:
        Path(args.diff_dir).mkdir(parents=True, exist_ok=True)

    changes, failed = [], []
    for sid in sorted(base.keys() & new.keys()):
        a, b = base[sid], new[sid]
        ia, ib = rgb(Path(args.base) / a['file']), rgb(Path(args.new) / b['file'])
        if ia.shape != ib.shape:
            metrics = {'max_diff': 255, 'over': 1.0, 'mean_diff': 255.0}
        else:
            metrics = image_metrics(ia, ib, tolerance['pixel_threshold'])
        passed = within(metrics, tolerance)
        ta, tb = gpu_time(a), gpu_time(b)
        gain = change(ta, tb)
        if gain is not None:
            changes.append(gain)
        passes = sorted(set(a.get('passMs') or {}) | set(b.get('passMs') or {}))
        detail = ' '.join(f'{p} {percent(change((a.get("passMs") or {}).get(p), (b.get("passMs") or {}).get(p)))}'
                          for p in passes)
        print(f'{"OK  " if passed else "FAIL"} {sid}: Bild max {metrics["max_diff"]} '
              f'über {metrics["over"]:.5f} mittel {metrics["mean_diff"]:.3f} | GPU '
              f'{ta or 0:.2f} → {tb or 0:.2f} ms {percent(gain)} | {detail}')
        if not passed:
            failed.append(sid)
            if args.diff_dir and ia.shape == ib.shape:
                diff = np.clip(np.abs(ia.astype(np.int16) - ib.astype(np.int16)) * 8, 0, 255).astype(np.uint8)
                Image.fromarray(diff).save(Path(args.diff_dir) / f'{sid}.png')

    median = statistics.median(changes) if changes else None
    print(f'Median GPU-Zeit: {percent(median)} über {len(changes)} Stationen; '
          f'{len(failed)} Stationen über Toleranz')
    return 0 if ok and not failed else 1


if __name__ == '__main__':
    sys.exit(main())
