# Sierra Roja – Benchmarkberichte

Starte das Spiel über `python3 serve.py` und wähle **F2 → Benchmark**. Nach jeder abgeschlossenen Runde speichert der lokale Server hier eine JSON-Datei. Der Dateiname enthält UTC-Zeit, Spielversion und eine eindeutige Kennung. F2 zeigt den Pfad an. Abgebrochene Runden erzeugen keine Datei.

| Feld | Inhalt |
| --- | --- |
| `score`, `fps`, `p95`, `longest` | Punkte, mittlere FPS, 95. Perzentil und längste Framezeit in ms |
| `load.game`, `load.benchmark` | Zeit vom Laden der Seite bzw. der frischen Benchmark-Welt bis zum ersten sichtbaren Bild. `totalMs` und die einzelnen `phases` sind in Millisekunden angegeben. |
| `cpu` | Prozessormodell, soweit verfügbar, und Anzahl der dem Browser gemeldeten logischen Prozessoren |
| `gpu` | Renderer und Hersteller des WebGL-Kontexts der Fahrt, WebGL-Version und Verfügbarkeit von GPU-Zeitabfragen |
| `compiledShaders`, `shaders` | Aktive Shader-Variante `compact` (Standard) oder `full`. In älteren Berichten steht `drive` für kompakte Shader mit zusätzlichen Spezialisierungen. |
| `quality`, `width`, `height`, `mirror`, `primitive` | Qualitätsstufe, interne Auflösung, Rückspiegel und Splat-Modus |
| `displayMode` | `windowed` für den Fenstermodus einschließlich maximierter Fenster, `fullscreen` für Vollbild |
| `sections` | Streckenabschnitte mit Ortsnamen, Streckenmetern, FPS, P95 und dem langsamsten Frame |
| `frameColumns`, `frameSamples` | Spaltennamen und Messwerte pro Frame in der vollständigen Einzeldatei |
| `version`, `date`, `platform`, `agent`, `automated` | Spielversion, Zeitpunkt, Plattform, Browserkennung und Hinweis auf Browser-Automatisierung |

## Shader beim Start

`load.game.shaderPrograms` und `load.benchmark.shaderPrograms` enthalten pro Programm den Namen, die Länge des Quelltexts in Zeichen, die Nummer der Gruppe beim Kompilieren, die Wartezeit in Sekunden sowie die Zeitpunkte der Übergabe an den Treiber und der Bereitschaft in Millisekunden seit Seitenstart. Ein noch ausstehender Wert ist `null`. Die Programme können gleichzeitig mit dem Weltaufbau und miteinander übersetzt werden. Ihre Wartezeiten lassen sich deshalb nicht addieren. Die Ladephase **Compiling the shaders** zeigt nur die verbleibende Wartezeit einschließlich der Vorbereitung des ersten Bildes.

## Langsame Stellen finden

Mit **F2 → Open lap JSON** lässt sich auch die Einzeldatei eines anderen Rechners öffnen. Sie bleibt lokal und wird nur zur Ansicht geladen. Ältere Berichte ohne Abschnittsdaten können keine Karte liefern.

**Performance map** zeigt den gemessenen Rundkurs mit Norden oben. Rot markiert die langsamsten, Grün die schnellsten Abschnitte dieser Runde. Die Sortierung nach FPS hilft bei dauerhaft niedriger Bildrate, P95 bei wiederholten Einbrüchen und **Longest frame** bei einzelnen Aussetzern. Karte oder Liste anklicken, um den Abschnitt auszuwählen. Der Punkt zeigt die Position des Wagens beim längsten Frame. Der Ortsname stammt aus der Mitte des Abschnitts. Über unbefahrene Gebiete trifft die Messung keine Aussage.

Die Abschnitte sind 100 m lang. Der letzte enthält auch den kurzen Rest bis zum Ziel. `from` und `to` sind Streckenmeter, `startMs` und `duration` die Startzeit und Dauer in ms. `firstFrame` und `worstFrame` zählen ab 1. `x` und `y` sind die Weltkoordinaten des Wagens beim längsten Frame. Der Mittelwert in FPS ergibt sich aus 1.000 × Framezahl geteilt durch die Dauer in ms.

**Save lap JSON** lädt die vollständige Einzeldatei herunter. Jede Zeile in `frameSamples` enthält die Zeit seit Messbeginn bis zum Frameende in ms, die Framezeit in ms, Streckenmeter und die Weltkoordinaten X und Y in Metern. Die Reihenfolge steht in `frameColumns`. Frame 1 steht in Zeile 0. Die Einzelwerte sind auf zwei Nachkommastellen gerundet, der Score verwendet die volle Genauigkeit.

Für einen Rechnervergleich dieselbe Version, Auflösung und dieselben Grafikoptionen verwenden. Die Ladezeiten und die drei Sekunden Aufwärmzeit zählen separat. **Performance map → Benchmark history → Export JSON** enthält die letzten 100 Ergebnisse mit Abschnittswerten. Die Einzelbilder bleiben aus Platzgründen der jeweiligen Rundendatei vorbehalten.
