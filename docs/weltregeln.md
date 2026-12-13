# Welche Weltregeln sind noch ortsgebunden?

Die Prüfung umfasst Gelände, Gewässer, Pflanzen, Feuer, Straßen, Fahrzeugphysik, Verkehr und Darstellung. Die Welt hat weiterhin fest geplante Teile. Der aktuelle Wasserstand, die Bodenänderungen und der Bewuchs können sich innerhalb dieser Welt verändern. Eine vollständig frei entstehende Welt würde auch die folgenden Vorgaben dynamisch ersetzen müssen.

## Was bereits auf die Umgebung reagiert

- Die Wurzeln registrierter Uferpflanzen beziehen Wasserstand, Höhenänderung, Bodenfeuchte und artspezifische Reichweite ein. Bei längerer Trockenheit oder zu tiefer Überflutung geht der Bestand zurück. An neuen ruhigen Ufern beginnt die Ansiedlung nach 150 bis 245 Spielsekunden. Bei trockengefallenem Boden folgt nach einer kahlen Phase die nächste Pflanzengeneration. Die Speicherung umfasst die Alter der Standorte und die Wasserzellen. Siehe `bank-habitat.js`, `wetland.js`, `plant-life.js` und `water-cycle.js` in `src`.
- Die Fahrbahnkante begrenzt die Wurzelstandorte. Auf unbefestigtem Boden direkt daneben ist Bewuchs möglich. Die Breite fester Hindernisse wie Baumstämme zählt bei der Platzierung mit. Schotter kann Bäume tragen. Auf versiegelten Plätzen, Brückendecks und Hafenflächen ist keine Ansiedlung vorgesehen.
- Die Bautrupps prüfen Fahrbahnen, Kai, Mole und Pier. Sie kontrollieren den Arbeitsbereich vor dem Eingriff und prüfen auch die geplante Höhe gegen den Wasserstand. Bei Regen, Schnee und Wasser auf der Arbeitsfläche ruht die Arbeit. Das Werkzeug gleicht die Querneigung an die Straßenmitte an und stellt am Hafen die geplante Höhe einschließlich Sliprampe wieder her. Beim Überfahren beseitigt es Spuren und Laub. Der Zustand wird in einem lokalen Raster mit 1 m Abstand gespeichert. Siehe `road-works.js`, `tracks.js` und `tsunami-render.js`.
- Für Querungen ermittelt der Bautrupp die Spannweite entlang der Straße. Nach der aktiven Tsunamiphase braucht er mindestens 60 Sekunden Wasserbelastung, zwei trockene Zufahrten und eine passende Rampe. Er sucht bis zu 160 m je Richtung und begrenzt die Längsneigung der Planung auf 18 %. Die Konstruktion erfolgt von der trockenen Zufahrt aus. Das Bett bleibt offen. Erst die fertige Brücke trägt Fahrzeuge. Sie bleibt bis zum Weltreset bestehen, auch wenn der Bach später verschwindet. Siehe `road-crossings.js` und `bridges.js`.

## Verbleibende Vorgaben und Grenzen

| Bereich | Aktuelle Regel und Auswirkung | Code in `src` |
| --- | --- | --- |
| Wasserzufuhr | Der offene Ostrand speist verbundene Flächen. Ein Küstenfeld beginnt bei X 550. Vorgegebene Quellpegel und Reserven versorgen dauerhaft gespeiste Abschnitte. Sie können bei Auflandung schließen. Abgetrenntes Überschusswasser kann ablaufen, verdunsten oder versickern. | `water-boundary.js`, `tsunami.js`, `water-cycle.js` |
| Gewässer und Gelände | Flussplanung, Seen, Burggraben und die ursprünglichen Ufer haben Ausgangsgeometrien. Die Hochwassersimulation rechnet mit 16 m Zellabstand. Feinere Ufer und einzelne Wurzeln werden lokal abgetastet. Schmale Wasserläufe können bei der Ermittlung der Überflutungsdauer übersehen werden. | `streams.js`, `waters.js`, `river-bed.js`, `tsunami-flow.js` |
| Pflanzen und Bodendecke | Biome, Aussaatflächen und gestaltete Regionen steuern die Ausgangsarten. Zierpflanzen und die als Gelände gezeichnete Bodendecke haben teilweise eigene Masken. Der Renderer begrenzt neu erzeugte Uferpflanzen auf 2048 gleichzeitig sichtbare Instanzen im Nahbereich. | `world.js`, `bank-life.js`, `wilds.js`, `ground-cover.js`, `wetland.js` |
| Feuer | Die Brennstoffkarte sperrt unter anderem die ersten 14 m der ursprünglichen Küste, Teichumrisse, befestigte Flächen und Gebäudedächer. Die Brandgrenze kann daher von einem gewanderten Ufer abweichen. | `fire-world.js` |
| Straßen und Verkehr | Straßennetz, Stadtgefälle, Brückenanschlüsse und die meisten Verkehrsrouten sind vorgegeben. Der Stadtverkehr wählt Wege, die Bautrupps suchen Schäden entlang vorhandener Straßen. Die Bautrupps legen keine neuen Straßentrassen an. | `road-grade.js`, `traffic.js`, `traffic-town.js`, `road-works.js` |
| Fahrzeuge | Tiefgang und Platz entscheiden über den Wechsel zum Boot. Für gestrandete Fahrzeuge gibt es Rücksetzpunkte an Klippen, im Hafen und im Burggraben. Hafen und Riff dämpfen Wellen ortsabhängig. | `physics.js`, `boat-physics.js`, `castle.js`, `harbour.js` |
| Änderungen und Speicherung | Die Weltzeit zählt aktive Spielsekunden. Neuladen stellt den Spielstand wieder her. Der Weltreset verwirft Geländeänderungen, fertige Behelfsbrücken und Pflanzenalter. Ändert sich die Anzahl registrierter Wurzelstandorte durch eine neue Spielversion, beginnen deren Alter neu. | `world-memory.js`, `tsunami.js`, `bank-habitat.js` |

## Reproduzierbare Prüfungen

- `node tests/road-works.mjs` prüft Costa Clara, einen nassen Fahrbahnrand, den Kai bei X 663 und Y −35,3 sowie eine kontrollierte Querung bei X 640 und Y 490,6. Der Test kontrolliert Sperrung, Bau durch den Verkehr, unverändertes Bachbett, Speicherung und Reset.
- `node tests/wetland.mjs` prüft Neuansiedlung direkt neben der Fahrbahn, Rückzug, Generationswechsel und Reset. `node tests/bank-habitat.mjs` prüft Feuchtepuffer, Wurzeln und Wiederbesiedlung.
- Die Browseraufnahmen von Ufer, Brücke und Sportwagen verwenden kontrollierte Wasserstände bzw. einen vorgegebenen Überflutungsbereich. Sie zeigen das Spiel mit seiner eigenen 3D-Darstellung. Die genaue frühere Flut ist aus einem einzelnen Bildschirmfoto nicht rekonstruierbar.
