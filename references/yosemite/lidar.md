# Yosemite aus USGS-LiDAR

Die Spiellandschaft verwendet das 1-m-Geländemodell des USGS-Projekts **CA_YosemiteNP_2019_D19**. Die LiDAR-Befliegung erfolgte am 6.–12. und 21.–23. Oktober 2019 in Qualitätsstufe QL1. Das ursprüngliche Projekt lieferte unter anderem ein hydrogeglättetes 0,5-m-Geländemodell. Das Spiel leitet seine Daten aus den vier unten aufgeführten 1-m-Veröffentlichungen von 3DEP ab. [Technischer Projektbericht](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/metadata/CA_YosemiteNP_2019_D19/CA_YosemiteNP_2019/reports/Yosemite_California_NIR_Lidar_Technical_Data_Report.pdf) · [Metadaten zu den klassifizierten Bodenrückläufen](https://www.fisheries.noaa.gov/inport/item/78364) · [USGS-Freigabe der Höhendaten](https://www.usgs.gov/faqs/what-are-terms-uselicensing-map-services-and-data-national-map)

## Quelldateien

| USGS-Datei | SHA-256 der verwendeten Datei |
| --- | --- |
| [x26y418](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CA_YosemiteNP_2019_D19/TIFF/USGS_1M_11_x26y418_CA_YosemiteNP_2019_D19.tif) | 900190f5a727ab908a24b63019100cbffc2b9042c8b8f96dfcca1c23e1194e1b |
| [x26y419](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CA_YosemiteNP_2019_D19/TIFF/USGS_1M_11_x26y419_CA_YosemiteNP_2019_D19.tif) | 4262943f117050a03459c42596331a65823c4d5439f495cee010b1b4984d3146 |
| [x27y418](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CA_YosemiteNP_2019_D19/TIFF/USGS_1M_11_x27y418_CA_YosemiteNP_2019_D19.tif) | d7b055eee4837576ef07156a5c8eec0523c741e11a51fdcb20151ef95c432bfc |
| [x27y419](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CA_YosemiteNP_2019_D19/TIFF/USGS_1M_11_x27y419_CA_YosemiteNP_2019_D19.tif) | 2961266cb9484840cdea00b72451c0bc5c5ad5966352c3ed18d80303050d7393 |

## Extraktion wiederholen

Der Import benötigt Python 3 mit GDAL, NumPy und SciPy. Er lädt die vier GeoTIFFs in das angegebene Cacheverzeichnis. Zusammen belegen sie etwa 1,1 GB. Vorhandene Dateien werden wiederverwendet.

```bash
/usr/bin/python3 tools/import-yosemite-elevation.py /tmp/sierra-usgs-2019
```

Der Import liest die in den TIFF-Dateien gespeicherte 4-m-Übersicht und interpoliert sie bilinear. Ein Abstand von 1,25 Spielmetern entspricht schon beim Aussichtspunkt etwa 18,5 realen Metern. Das Ergebnis in `src/assets/yosemite-elevation.js` enthält 485 × 333 Proben in Zeilen von Süd nach Nord. Jede Probe enthält eine USGS-Höhe in Dezimetern als vorzeichenlose 16-Bit-Zahl in Little Endian und ein separates 8-Bit-Abdeckungsgewicht. 156.070 Proben treffen gültige USGS-Daten. Das Randgewicht verbindet das Modell über 24 Spielmeter mit der umliegenden Spielwelt. Die Bodenhöhe am Kartenursprung beträgt 1.341,1 m.

## Geografische Abbildung

`tools/yosemite_geo.py` ist die gemeinsame Transformation für Gelände und Satellitendaten. Der Ursprung der azimutal äquidistanten WGS84-Projektion ist bei 37,7154° N und 119,6769° W. Er entspricht den Weltkoordinaten X −1350 und Y −1010. Die positive X-Achse zeigt geografisch auf 75°, die positive Y-Achse auf 345°. Die Quelldateien verwenden NAD83 / UTM 11N (EPSG 26911).

Der Abstand von der Mitte bestimmt die Kompression. Mit R in realen Metern ergibt sich der Radius in Spielmetern aus `276.33568 × log1p(R / 4092.83808)`. Damit liegen 2,7 km bei 140 Spielmetern und 13 km bei 395 Spielmetern. Die Höhe über dem Ursprung wird mit dem Verhältnis von Spielradius zu realem Radius und anschließend mit dem Faktor 1,65 skaliert. Das Portal liegt spielintern rund 24 m hoch. Die vorhandene Fahrbahn erhält eine lokale Gradierung für Fahrphysik und Tunnel.

## Darstellung im Spiel

Westlich des Tunnels formen niedrige, eigens modellierte Granitrücken und Einschnitte die Zufahrt. Zum inneren Tal läuft dieses Relief in das aus dem DEM gewonnene Höhenfeld über. Jeder Geländesplat übernimmt seine Position und Tangente aus der jeweiligen Geländeform. Steile Teilflächen erhalten zusätzliche kleine Splats bis zur gemessenen Kante. Die Kamera, die Räder, die Bäume und die Abtastung für den Sonnenschatten greifen auf dieselbe Topografie zu. Die Geländedaten liefern Bodenhöhen. Gesteinsfarben, einzelne Wassersträhnen, Gischt, Vegetationsformen und Schnee sind künstlerische Ergänzungen.

Der Wasserfall folgt einem Profil durch die kartierte Lage des Bridalveil Fall. Die lokale Höhendifferenz der gewählten, aus dem DEM interpolierten Strecke beträgt rund 16 Spielmeter. Der National Park Service gibt für den natürlichen Wasserfall 189 m an. [Bridalveil Fall beim NPS](https://www.nps.gov/places/000/bridalveil-fall-trailhead.htm) · [GNIS-Eintrag](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/257449)
