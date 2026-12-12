# Vegetation und Felsen entlang der Straßen

Für die Bestandsaufnahme in v615 wurden alle 45 Straßen und Wege in 16-Meter-Schritten abgetastet und das Kerngebiet in 19.880 Felder von je 32 × 32 m unterteilt. Für die prozedurale Fernwelt kamen 864 Stichprobenfelder von je 64 × 64 m in allen acht Biomen hinzu. 30 Kameraansichten vom Boden und aus der Luft halfen, fehlende Strukturen von gewollt offenen Flächen zu unterscheiden. Die Zählung allein erfasst weder Bodengras noch separat modellierte Felsen.

In der Nähe der Hauptstraßen setzt die generierte Wildnis aus. Wo die von Hand gestalteten Regionen diese Lücke offen ließen, ergänzt `src/roadside-landscape.js` fünf Übergänge.

| Strecke | Gestaltung |
| --- | --- |
| Zufahrt zum Granittal | Nadelbäume verschiedener Altersstufen, Granitrücken und Geröll unterhalb der Felsen |
| Nordkurve und Lavendelweg | Blühende Gehölze, Eichen und Lavendel mit freier Sicht auf den Tafelberg |
| Cantera und Arco Rojo | Roter Sandstein, trockenes Buschwerk und Sukkulenten |
| Südlicher Vulkanfuß | Basalt, Kiefern und Wacholder zwischen Wald und offenem Hang |
| Senda del Acantilado | Kleine Felsgruppen und Kakteen auf der Bergseite mit Blick auf die Hängebrücke |

Die Gruppen verwenden vorhandene Modelle. Gegenüber v615 kamen 1.223 größere Pflanzen und Felsen sowie 4.400 kleine Pflanzen dazu. 51 unpassende Instanzen entfielen. Die Dünen, Schneefelder, Lagunenufer und der Hafenblick bleiben offen. Die Anzahl der sichtbaren Splats kann je nach Blickrichtung zunehmen.

`node tests/roadside-landscape.mjs` prüft die Platzierung. Für einen direkten Vergleich bei Tageslicht eignen sich die Startpositionen [Granittal](http://127.0.0.1:8173/#aloft=-1151.49,-339.7,-1.92796) und [Küstenweg](http://127.0.0.1:8173/#aloft=556.09,-830.19,-3.11262).
