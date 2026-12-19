"""Resample the Bernese Alps from Mapzen Terrain Tiles, Skadi N46E007/008.
Source and attribution: https://github.com/tilezen/joerd/blob/master/docs/attribution.md
"""
import base64
import gzip
from pathlib import Path
import urllib.request
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, median_filter

def tile(lon):
    name = f'N46E{lon:03}.hgt.gz'
    path = Path(name)
    if not path.exists():
        urllib.request.urlretrieve('https://s3.amazonaws.com/elevation-tiles-prod/skadi/N46/'+name, path)
    return np.frombuffer(gzip.decompress(path.read_bytes()), dtype='>i2').reshape(3601,3601)

h = np.hstack((tile(7)[:,:-1],tile(8)))
# The valley opens to the east in the game. One game metre spans 7.5 m.
j,i = np.mgrid[0:397,0:769]
lat = 46.642 + (-5280+6*i+1190)*7.5/111140
lon = 7.986 - (-3104+6*j+1637)*7.5/76600
z = map_coordinates(h, [(47-lat)*3600,(lon-7)*3600], order=1, output=float)
# Reject radar outliers at cliff edges before resampling the coarse LODs.
z = gaussian_filter(median_filter(z,size=3),.82)
# Six-metre grid, heights relative to the valley floor in half-metres.
z = np.maximum(0,(z-935)/7.5)
# Limit isolated cliffs and voids to 1.5 m/m, preserving the midline of
# each jump. The two passes propagate the bound along each grid axis.
def envelope(z):
    for axis in (0, 1):
        a = z.swapaxes(axis, 0)
        for rows in (a, a[::-1]):
            for prev, row in zip(rows, rows[1:]):
                np.minimum(row, prev + 9, out=row)
    return z

z = .5 * (envelope(z.copy()) - envelope(-z))
z = np.rint(z*2).astype('<i2')
# First sample in each row absolute, followed by signed one-byte deltas.
d = np.diff(z,axis=1)
assert abs(d).max() <= 18 and abs(np.diff(z, axis=0)).max() <= 18
rows = np.hstack((z[:,0:1].copy().view('u1'),d.astype('i1').view('u1')))
data = base64.b64encode(rows.tobytes()).decode()
out = Path(__file__).resolve().parents[1]/'src/alpine-heights.js'
out.write_text('// Mapzen Terrain Tiles. Generated with tools/import-alps.py.\nexport const heights=\n' +
               '+\n'.join(repr(data[k:k+128]) for k in range(0,len(data),128))+';\n')
