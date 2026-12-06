# Satellitengestützte Vegetation im Yosemite Valley

Für die Baumverteilung verwendet das Spiel den WorldCover-Waldanteil und die Rot- und Nahinfrarot-Reflexion aus dem Sentinel-2-Jahresmedian 2021. Einzelne Baumpositionen, Arten, Altersstufen und die winterliche Bereifung sind modelliert. Neue Lichtungen, Brände und andere Veränderungen nach 2021 sind im Raster nicht erfasst. [Zanaga et al., ESA WorldCover 2021 v200](https://doi.org/10.5281/zenodo.7254221) · [ESA WorldCover, Jahreskomposite und Datenzugang](https://esa-worldcover.org/en/data-access)

**© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.** Die abgeleiteten Raster verwenden Daten unter Creative Commons Attribution 4.0. [Lizenz CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

## Messung und Ableitung

1. Vom Klassifikationsraster N36W120 und vom Sentinel-2-L2A-Komposit N37W120 wurden 2.876 × 1.372 deckungsgleiche Quellpixel mit nominell 10 m Auflösung ausgewertet. Das Gebiet reicht von −119,687667° bis −119,448000° Länge und von 37,693000° bis 37,807333° Breite. 99,996 % der Quellpixel enthalten beide Spektralbänder und eine Klassifikation. 66,968 % dieser gültigen Pixel gehören zur WorldCover-Klasse 10 „Tree cover“. [WorldCover-Kachel](https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N36W120_Map.tif) · [Sentinel-2-Kachel mit R, G, B und NIR](https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/N37/ESA_WorldCover_10m_2021_v200_N37W120_S2RGBNIR.tif)
2. Der Vegetationsindex ist `NDVI = (B08 − B04) / (B08 + B04)`. Waldpixel erhalten ein relatives Platzierungsgewicht von `0,67 + 0,33 × clamp((NDVI − 0,15) / 0,55, 0, 1)`. Alle übrigen gültigen Landbedeckungsklassen erhalten Gewicht null. Dadurch können auch vegetationsreiche Wiesen offen bleiben.
3. Das georeferenzierte Prüfprodukt fasst jeweils 4 × 4 Quellpixel zusammen. Seine fünf Bänder enthalten gemittelte Rot- und Nahinfrarot-Reflexion, mittleren NDVI, Anteil der Klasse 10 und mittleres Platzierungsgewicht. Alle Bänder verwenden den Skalenfaktor 0,0001. [Georeferenziertes GeoTIFF im WGS84-Koordinatensystem](sentinel2-waldbedeckung-2021.tif)
4. Die Vegetation verwendet dieselbe nach Tunnel View zentrierte, azimutale Abbildung und nichtlineare Entfernungskompression wie das Relief. Pro Spielzelle von 4 × 4 m werden 12 × 12 Stützstellen ins geografische Raster projiziert. Der Mittelwert wird als Byte gespeichert. Die 122 × 65 Zellen belegen 7.930 Byte und liefern die Wahrscheinlichkeit der Baumplatzierung. Steile Hänge, Straßen, das Blickfenster am Tunnel und die Sichtachse zum Wasserfall schränken sie weiter ein. [Gemeinsame Koordinatentransformation](../../tools/yosemite_geo.py) · [Ableitung aus den Quellrastern](../../tools/yosemite_cover.py)

Zur Reproduktion mit Python, GDAL und NumPy im Projektverzeichnis ausführen. Die beiden URLs sind im Skript hinterlegt. Lokal vorhandene Originalkacheln können über `--rgbnir` und `--worldcover` übergeben werden.

```bash
python3 tools/yosemite_cover.py
```
