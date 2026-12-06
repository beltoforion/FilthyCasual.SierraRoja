"""Rebuild the Yosemite vegetation reference and compressed placement probabilities."""
import argparse
import base64
from pathlib import Path

import numpy as np
from osgeo import gdal
from yosemite_geo import world_to_lonlat

ROOT = Path(__file__).resolve().parents[1]
S2 = ('https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/N37/'
      'ESA_WorldCover_10m_2021_v200_N37W120_S2RGBNIR.tif')
WC = ('https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/'
      'ESA_WorldCover_10m_2021_v200_N36W120_Map.tif')
WEST, SOUTH, STEP, COLS, ROWS = -1364, -1140, 4, 122, 65


def build(s2_path, cover_path):
    gdal.UseExceptions()
    s2, wc = gdal.Open(s2_path), gdal.Open(cover_path)
    tr, wc_tr = s2.GetGeoTransform(), wc.GetGeoTransform()
    assert s2.GetSpatialRef().IsSame(wc.GetSpatialRef()) and np.allclose(tr[1:3], wc_tr[1:3])
    assert tr[2] == 0 and tr[4] == 0 and abs(tr[5] - wc_tr[5]) < 1e-12
    xs, ys = np.meshgrid(np.linspace(WEST, WEST + COLS * STEP, 50), np.linspace(SOUTH, SOUTH + ROWS * STEP, 30))
    lon, lat = world_to_lonlat(xs, ys)
    # Align to groups of four native pixels and keep a one-group margin.
    cell = 4
    xlo = cell * (int((lon.min() - tr[0]) / (cell * tr[1])) - 1)
    xhi = cell * (int((lon.max() - tr[0]) / (cell * tr[1])) + 2)
    ylo = cell * (int((lat.max() - tr[3]) / (cell * tr[5])) - 1)
    yhi = cell * (int((lat.min() - tr[3]) / (cell * tr[5])) + 2)
    w, h = xhi - xlo, yhi - ylo
    west, north = tr[0] + xlo * tr[1], tr[3] + ylo * tr[5]
    r = s2.GetRasterBand(1).ReadAsArray(xlo, ylo, w, h).astype('float32')
    nir = s2.GetRasterBand(4).ReadAsArray(xlo, ylo, w, h).astype('float32')
    wc_x, wc_y = (west - wc_tr[0]) / tr[1], (north - wc_tr[3]) / tr[5]
    assert abs(wc_x - round(wc_x)) < 1e-5 and abs(wc_y - round(wc_y)) < 1e-5
    classes = wc.GetRasterBand(1).ReadAsArray(round(wc_x), round(wc_y), w, h)
    good = (r > 0) & (nir > 0) & (classes > 0)
    ndvi = (nir - r) / np.maximum(nir + r, 1)
    trees = classes == 10
    strength = trees * (.67 + .33 * np.clip((ndvi - .15) / .55, 0, 1))

    def mean4(values):
        tile = np.where(good, values, np.nan).reshape(h // cell, cell, w // cell, cell)
        count = np.isfinite(tile).sum(axis=(1, 3))
        total = np.nansum(tile, axis=(1, 3))
        return np.divide(total, count, out=np.zeros_like(total, dtype=float), where=count > 0)

    folder = ROOT / 'references/yosemite'
    folder.mkdir(parents=True, exist_ok=True)
    evidence = gdal.GetDriverByName('GTiff').Create(str(folder / 'sentinel2-waldbedeckung-2021.tif'),
        w // cell, h // cell, 5, gdal.GDT_Int16, options=['COMPRESS=DEFLATE', 'PREDICTOR=2'])
    evidence.SetGeoTransform((west, cell * tr[1], 0, north, 0, cell * tr[5]))
    evidence.SetProjection(s2.GetProjection())
    evidence.SetMetadata({'source_imagery': S2, 'source_classification': WC,
                          'attribution': s2.GetMetadataItem('copyright'), 'year': '2021',
                          'aggregation': '4 x 4 co-registered native pixels, valid observations only'})
    values = (r * .0001, nir * .0001, ndvi, trees.astype(float), strength)
    names = ('B04 red reflectance', 'B08 NIR reflectance', 'NDVI', 'Fraction of WorldCover class 10', 'Placement weight')
    valid = mean4(np.ones_like(ndvi)) > 0
    for band, (name, value) in enumerate(zip(names, values), 1):
        average = mean4(value)
        data = np.where(valid, np.rint(average * 10000), -32768).astype('int16')
        target = evidence.GetRasterBand(band)
        target.SetDescription(name)
        target.SetScale(.0001)
        target.SetNoDataValue(-32768)
        target.WriteArray(data)
    evidence = None
    # Sample the small georeferenced reference across each curved game-space cell.
    # The same azimuthal projection and nonlinear distance scale are used by the DEM.
    source = np.where(valid, np.rint(mean4(strength) * 10000) * .0001, 0)
    samples = 12
    x = WEST + (np.arange(COLS * samples) + .5) * STEP / samples
    weights = np.empty((ROWS, COLS))
    for j in range(ROWS):
        y = SOUTH + j * STEP + (np.arange(samples) + .5) * STEP / samples
        lon, lat = world_to_lonlat(*np.meshgrid(x, y))
        i = ((lon - west) / (cell * tr[1])).astype(int)
        k = ((lat - north) / (cell * tr[5])).astype(int)
        assert i.min() >= 0 and k.min() >= 0 and i.max() < source.shape[1] and k.max() < source.shape[0]
        weights[j] = source[k, i].reshape(samples, COLS, samples).mean(axis=(0, 2))
    encoded = base64.b64encode(np.rint(weights * 255).astype('uint8').tobytes()).decode()
    asset = ROOT / 'src/assets/yosemite-canopy.js'
    header = ('// Derived by tools/yosemite_cover.py from ESA WorldCover and Sentinel-2, 2021.\n'
              '// Rows run south to north in game coordinates. Each byte is a relative placement weight.\n')
    asset.write_text(header + f'export const canopyGrid={{west:{WEST},south:{SOUTH},step:{STEP},cols:{COLS},rows:{ROWS}}};\n'
                     + 'export const canopyWeights=Uint8Array.from(atob(\n'
                     + '+\n'.join(repr(encoded[i:i+100]) for i in range(0, len(encoded), 100))
                     + '\n),c=>c.charCodeAt(0));\n')
    print(f'{w} × {h} native pixels, {good.mean():.3%} valid, {trees[good].mean():.3%} tree class; '
          f'{COLS} × {ROWS} cells in the game, mean placement weight {weights.mean():.3f}.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--rgbnir', default='/vsicurl/' + S2)
    parser.add_argument('--worldcover', default='/vsicurl/' + WC)
    args = parser.parse_args()
    build(args.rgbnir, args.worldcover)
