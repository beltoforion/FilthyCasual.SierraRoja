# Strandpromenade von Costa Clara

Mit `#promenade` beginnt die Fahrt am Laubsaum vor der Seebrücke, mit `#seebruecke` direkt auf der Zufahrt. Die Planung in `src/promenade-plan.js` liefert die gemeinsamen Maße für Bauwerke, Fahrflächen, Vegetation und Wellenschutz. Die Geometrie entsteht in `src/promenade.js`.

## Fünf Entwurfsrunden

1. **Abstand zum Meer.** Die acht wiederholten Häuschen versperrten den Blick auf die Küste. Die Eisdiele, das Café und der Surfladen stehen jetzt mit unterschiedlichen Grundrissen und Abständen landeinwärts. Auf der Wasserseite verlaufen ein 166 m langer Spazierweg, zwei Strandzugänge und schattige Sitzplätze.
2. **Ankunft am Wasser.** Der Zugang zur Seebrücke brauchte einen ebenen Vorplatz. Der Weg geht dort in eine breitere Fläche über. Auf dem Brückenkopf steht das Restaurant seitlich, damit die Sichtachse zum offenen Wasser frei bleibt. Die beiden Schüttungen laufen an ihren Enden flach aus.
3. **Maßstab und Bodenkontakt.** Zwei Meter breite Deckteile wirkten wie große Platten. Quer liegende Bohlen im Raster von 25 cm und eine dunklere Unterlage machen das Holz ablesbar. Die Ladenrampen verwenden für Darstellung und Fahrphysik dieselben Endpunkte. Einzelne vorgelagerte Felsblöcke brechen die regelmäßigen Außenkanten der Wellenbrecher auf.
4. **Freie Wege.** Die Seitenansicht bestätigte die Radauflage. Höhere Palmkronen halten die Pergolen frei. Vor dem Restaurant entfiel die mittlere Tischgruppe. Das Licht der Fenster fällt auf die Terrasse, und ein Zebrastreifen verbindet die Caféseite mit dem Vorplatz.
5. **Abnahme.** In der flachen Straßenansicht verschwand die erste Fassung des Übergangs stellenweise im Asphalt. Die Markierungen folgen jetzt dem lokalen Straßengefälle. Ab Traufhöhe nimmt das warme Licht auf dem Restaurantdach ab.

## Fahrprobe

`node tests/promenade.mjs` baut die Spielwelt auf. Der Test prüft die Höhen der Ladenrampen, die Durchfahrt am Laubsaum, die Auffahrt bis zum Brückenkopf und eine Bootsfahrt zwischen den Pfählen bei x = 723 m. Außerdem prüft er, ob die Schüttungen den Rumpf aufhalten und auf der Landseite die Wellen dämpfen.

## Drei Häuser am Waldrand

Die drei Läden erhielten nach der Promenadenplanung eigene Entwürfe. Der gemeinsame Kalksteinsockel gleicht das Gelände aus. Die Rampen führen jeweils auf die Terrasse, deren Mittelachse 3,70 m frei bleibt. Die Fronten zeigen zur Küstenstraße. An den Seiten und auf der Rückseite haben die Häuser kleinere Fenster.

| Direktstart | Bauform | Von der Straße sichtbar |
| --- | --- | --- |
| `#helados` | Niedriger Pavillon mit umlaufender Attika | Eistheke, gestreifte Markise und seitliche Bank |
| `#cafe-clara` | Ziegeldach mit Küchenabzug und drei Bögen | Tische unter der Loggia, verglaste Doppeltür und beleuchtete Bar |
| `#surf` | Blaues Bootshaus mit straßenseitigem Giebel | Holzveranda, Schiebetor und drei Bretter im Ständer |

Die Prüfung der ersten Ansichten führte zu durchgehenden Pfeilerkernen über den Kapitellen, einer erhöhten Präsentation der Eissorten und einem seitlich versetzten Brettständer. Die mittleren Stützen des Cafés stehen weiter auseinander, damit auch ihre Kollisionsflächen den Zugang frei lassen. Die Gebäude entstehen in `src/buildings/coastal-shops.js`. Die Vorgaben zu Lage, Höhe und Verandatiefe stehen in `src/promenade-plan.js`.
