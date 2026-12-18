# Welche Weltregeln sind noch ortsgebunden?

Die Prüfung umfasst Gelände, Gewässer, Pflanzen, Feuer, Straßen, Fahrzeugphysik, Verkehr und Darstellung. Die Welt hat weiterhin fest geplante Teile. Der aktuelle Wasserstand, die Bodenänderungen und der Bewuchs können sich innerhalb dieser Welt verändern. Eine vollständig frei entstehende Welt würde auch die folgenden Vorgaben dynamisch ersetzen müssen.

## Was bereits auf die Umgebung reagiert

- Über jeweils 128 × 128 Metern transportiert die Luft Wasserdampf und Kondensat mit dem Wind. Feuchte Luft kühlt in Senken und über Wasser ab. So kann morgens Nebel entstehen, der sich mit der Erwärmung auflöst. Wasser aus lokaler Kondensation wird bei Niederschlag aus der Luftsäule abgezogen. Siehe `water-air.js` und `water-cycle.js`.
- Die Wurzeln registrierter Uferpflanzen beziehen Wasserstand, Höhenänderung, Bodenfeuchte und artspezifische Reichweite ein. Bei längerer Trockenheit oder zu tiefer Überflutung geht der Bestand zurück. An neuen ruhigen Ufern beginnt die Ansiedlung nach 150 bis 245 Spielsekunden. Bei trockengefallenem Boden folgt nach einer kahlen Phase die nächste Pflanzengeneration. Die Speicherung umfasst die Alter der Standorte und die Wasserzellen. Siehe `bank-habitat.js`, `wetland.js`, `plant-life.js` und `water-cycle.js` in `src`.
- Die Fahrbahnkante begrenzt die Wurzelstandorte. Auf unbefestigtem Boden direkt daneben ist Bewuchs möglich. Die Breite fester Hindernisse wie Baumstämme zählt bei der Platzierung mit. Schotter kann Bäume tragen. Auf versiegelten Plätzen, Brückendecks und Hafenflächen ist keine Ansiedlung vorgesehen.
- Der Verkehr prüft vor der Einfahrt die gewählte Spur bis zur nächsten Abzweigung oder zum Straßenende. Über 12 cm Wassertiefe sperren die Route. Steigt das Wasser während eines Halts, prüfen die Autos die Gegenfahrbahn und den Wendebogen. Für die Wende muss die Fahrbahn im Bogen unter 3 cm Wassertiefe bleiben. Bei mehr als 28 cm Wasser unter dem Fahrzeug bleibt es stehen. Die Grenzwerte sind Spielparameter. Siehe `traffic.js` und `traffic-routes.js`.

## Verbleibende Vorgaben und Grenzen

| Bereich | Aktuelle Regel und Auswirkung | Code in `src` |
| --- | --- | --- |
| Wetter | Die wandernden Schauer haben vorgegebene Bahnen. Sie bringen ebenso wie Gewitter und Schnee zusätzliches Wasser in die Simulation. | `showers.js`, `water-air.js` |
| Wasserzufuhr | Der offene Ostrand speist verbundene Flächen. Das Geländeraster bestimmt die Verbindung einmal pro Spielsekunde neu. Das feinere Uferfeld folgt alle fünf Sekunden. Die Quellen speisen endliche Wassermengen in das ursprüngliche Gerinnenetz ein. Die aktuelle Höhendifferenz bestimmt Fließrichtung und Rückstau. Eine unterbrochene Verbindung gibt die bisherige Reserve für Abfluss, Verdunstung und Versickerung frei. | `channel-flow.js`, `water-boundary.js`, `tsunami.js`, `water-cycle.js` |
| Gewässer und Gelände | Flussplanung, Seen, Burggraben und die ursprünglichen Ufer haben Ausgangsgeometrien. Die Hochwassersimulation rechnet mit 16 m Zellabstand. An veränderten Bachabschnitten wird die Überlaufhöhe entlang dreier Profile in 4-m-Schritten abgetastet. Ufer und einzelne Wurzeln werden lokal abgetastet. Schmale Wasserläufe können bei der Ermittlung der Überflutungsdauer übersehen werden. | `streams.js`, `waters.js`, `river-bed.js`, `tsunami-flow.js` |
| Pflanzen und Bodendecke | Biome, Aussaatflächen und gestaltete Regionen steuern die Ausgangsarten. Zierpflanzen und die als Gelände gezeichnete Bodendecke haben teilweise eigene Masken. Der Renderer begrenzt neu erzeugte Uferpflanzen auf 2048 gleichzeitig sichtbare Instanzen im Nahbereich. | `world.js`, `bank-life.js`, `wilds.js`, `ground-cover.js`, `wetland.js` |
| Feuer | Bei laufender Simulation entscheiden örtliche Wassertiefe und Bodenfeuchte über die Brennbarkeit am Ufer. Für das Brennmaterial zählen weiterhin Vegetationszone, Bodenbelag, Gebäude und Nutzung. | `fire-world.js` |
| Straßen und Verkehr | Straßennetz, Stadtgefälle und Brückenanschlüsse sind vorgegeben. Autos wählen zufällige erreichbare Ziele auf dem Netz. Bei Hochwasser weichen sie auf befahrbare Strecken aus oder warten, bis der Wasserstand sinkt. | `road-grade.js`, `traffic.js`, `traffic-routes.js`, `traffic-town.js` |
| Fahrzeuge | Tiefgang und Platz entscheiden über den Wechsel zum Boot. Für gestrandete Fahrzeuge gibt es Rücksetzpunkte an Klippen, im Hafen und im Burggraben. Hafen und Riff dämpfen Wellen ortsabhängig. | `physics.js`, `boat-physics.js`, `castle.js`, `harbour.js` |
| Spalteneruption | 155 unterschiedlich lange Brüche in versetzten Schwärmen geben die Lage möglicher Ausbrüche vor. Die zehn vulkanischen Rücken sind eigene Geländeformen. Zufällig gewählte Abschnitte bleiben nach dem Erkalten erhalten und können erneut ausbrechen. | `fractures.js`, `rift.js`, `eruption.js` |
| Änderungen und Speicherung | Die Weltzeit zählt aktive Spielsekunden. Am Timer lässt sich die Simulation bis zu 60-fach beschleunigen. Z wechselt zwischen Normaltempo und der zuletzt gewählten Beschleunigung. Die freie Kamera bleibt in Echtzeit steuerbar. Bei hoher Last zeigt der Timer die tatsächlich erreichte Geschwindigkeit. Neuladen stellt den Spielstand wieder her. Der Weltreset verwirft Geländeänderungen und Pflanzenalter. Ändert sich die Anzahl registrierter Wurzelstandorte durch eine neue Spielversion, beginnen deren Alter neu. | `world-memory.js`, `tsunami.js`, `bank-habitat.js` |

## Reproduzierbare Prüfungen

- `node tests/traffic-flood.mjs` prüft steigendes Wasser unter einer stehenden Kolonne, eine beidseitige Sperre und die Rückfahrt auf dem Camino de la Sabana.
- `node tests/traffic-flow.mjs` prüft Zielwahl, Ankunft, Umleitungen und Stau über 20 Spielminuten.
- `node tests/faults.mjs` prüft mehrere Ausbrüche, Reaktivierung, Speicherstand und Reset.
- `node tests/water-supply.mjs` prüft die Unterbrechung einer Wasserzufuhr, das Austrocknen und den erneuten Anschluss.
- `node tests/time-lapse.mjs` prüft die Schrittweite und die Begrenzung der Rechenzeit bei hoher Last.
- `node tests/wetland.mjs` prüft Neuansiedlung direkt neben der Fahrbahn, Rückzug, Generationswechsel und Reset. `node tests/bank-habitat.mjs` prüft Feuchtepuffer, Wurzeln und Wiederbesiedlung.
- Die Browseraufnahmen von Ufer, Brücke und Sportwagen verwenden kontrollierte Wasserstände bzw. einen vorgegebenen Überflutungsbereich. Sie zeigen das Spiel mit seiner eigenen 3D-Darstellung. Die genaue frühere Flut ist aus einem einzelnen Bildschirmfoto nicht rekonstruierbar.
