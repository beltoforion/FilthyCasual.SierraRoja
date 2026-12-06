"""Project the park's original Wawona Road survey vertices into game coordinates."""
import json
from pathlib import Path

import numpy as np
from yosemite_geo import lonlat_to_world

root = Path(__file__).resolve().parents[1]
src = root / 'references/yosemite/wawona-centerlines.geojson'
out = root / 'src/assets/yosemite-roads.js'


def build():
    features = json.loads(src.read_text())['features']
    roads = []
    for f in sorted(features, key=lambda a: a['properties']['OBJECTID']):
        p = f['properties']
        assert f['geometry']['type'] == 'LineString'
        lon, lat = np.array(f['geometry']['coordinates']).T
        x, y = lonlat_to_world(lon, lat)
        roads.append({'id': p['OBJECTID'], 'name': p['RDNAME'], 'type': p['YOSE_Type'],
                      'lengthM': round(p['Shape__Length'], 2),
                      'points': np.column_stack((x, y)).round(3).tolist()})
    rows = [json.dumps(a, ensure_ascii=False, separators=(',', ':')) for a in roads]
    out.write_text('// National Park Service, Yosemite Road_Centerlines. Coordinates in local game metres.\n'
                   '// Original vertices and provenance in references/yosemite/wawona-centerlines.geojson.\n'
                   + 'export const wawonaRoads=[\n' + ',\n'.join(rows) + '\n];\n')
    print(f'{len(roads)} NPS features and {sum(len(r["points"]) for r in roads)} vertices.')


if __name__ == '__main__':
    build()
