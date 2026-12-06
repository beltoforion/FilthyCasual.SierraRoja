# Vermessene Straßenachsen bei Tunnel View

Die acht GeoJSON-Features stammen aus dem NPS-Layer *YOSE_Roads / Road_Centerlines* in WGS84. Als Datenurheber nennt der Dienst USGS und National Park Service. Die Hauptstraße und der Wawona Tunnel wurden laut Feature-Metadaten aus einem LiDAR-Schummerungsmodell von 2019 mit 0,5 m Auflösung digitalisiert. Für Abschnitte bei Bridalveil werden zusätzlich CAD-Pläne des Sanierungsprojekts genannt. Bei den Parkplatzachsen ist die Erfassungsquelle im Datensatz leer. [Offizieller NPS/USGS-Datendienst](https://services1.arcgis.com/fBc8EJBxQRMcHlei/ArcGIS/rest/services/YOSE_Roads/FeatureServer/0)

| NPS-Objekt | Bedeutung | Stützpunkte |
|---|---|---:|
| 778 | Wawona Road westlich des Tunnels | 73 |
| 770 | Wawona Tunnel, Linie zwischen den beiden Portalen | 2 |
| 772 | Wawona Road zwischen Tunnel View und Bridalveil | 82 |
| 6041 | Fortsetzung der Wawona Road | 26 |
| 780 | Östlicher Anschluss | 11 |
| 6026 | Einbahnabzweig an der Kreuzung bei Bridalveil | 80 |
| 36 | Tunnel View Parking North | 17 |
| 39 | Tunnel View Parking South | 22 |

Der Tunnel hat als Quellattribut eine Länge von 1.288,17 m. Sein westliches Portal liegt bei −119,69235444° / 37,71600241°, das östliche bei −119,67776071° / 37,71553223°. Die gemeinsame geografische Projektion für Terrain, Satellitenvegetation und Straßen ergibt die Spielkoordinaten (−1425,685, −985,680) und (−1354,649, −1007,738). Die Achsdaten enthalten keine Fahrbahnbreiten oder vermessenen Tunnelquerschnitte. [Ursprüngliche Geometrie und Attribute](wawona-centerlines.geojson) · [GeoJSON direkt vom NPS abrufen](https://services1.arcgis.com/fBc8EJBxQRMcHlei/ArcGIS/rest/services/YOSE_Roads/FeatureServer/0/query?objectIds=36%2C39%2C770%2C772%2C778%2C780%2C6026%2C6041&outFields=OBJECTID%2CRDNAME%2CRDALTNAME%2CYOSE_Type%2CRDLANES%2CRDONEWAY%2CMAPSOURCE%2CMAPMETHOD%2CDATAACCESS%2CShape__Length&outSR=4326&returnGeometry=true&f=geojson)

Mit `python3 tools/yosemite_roads.py` lassen sich die 313 Stützpunkte aus der beigelegten Quellabfrage erneut nach `src/assets/yosemite-roads.js` projizieren.

Die Straßenachsen des NPS bestimmen im Spiel die Tunnelportale, die Kurven und die Lage der beiden Parkbuchten. Der Tunnel misst in der komprimierten Spielwelt 74,38 m. Fahrbahnbreite, Tunnelquerschnitt und Stellflächen sind für das ungefähr vier Meter lange Spielfahrzeug bemessen. Ein geglättetes Längsprofil rundet Kuppen und Senken aus. Böschungen verbinden das Straßenbett mit den frei gestalteten westlichen Höhenzügen. Die Zufahrt vom Rundkurs ist rund 1,31 km lang. Hinter dem östlichen Portal endet die spielbare Hauptstraße nach 38,23 m bei X −1326,84 und Y −1032,21. Die längeren Achsen Richtung Bridalveil sind in den Quelldaten für Vergleiche verfügbar. [Fahrprobe durch beide Portale](../../tests/wawona-drive.mjs)
