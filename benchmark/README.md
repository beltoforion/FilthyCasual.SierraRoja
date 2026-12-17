# Sierra Roja – Benchmarkberichte

Starte das Spiel über `python3 serve.py` und wähle **F2 → Benchmark**. Nach jeder abgeschlossenen Runde speichert der lokale Server hier eine JSON-Datei. Der Dateiname enthält UTC-Zeit, Spielversion und eine eindeutige Kennung. F2 zeigt den Pfad an. Abgebrochene Runden erzeugen keine Datei.

| Feld | Inhalt |
| --- | --- |
| `score`, `fps`, `p95`, `longest` | Punkte, mittlere FPS, 95. Perzentil und längste Framezeit in ms |
| `load.game`, `load.benchmark` | Zeit vom Laden der Seite bzw. der frischen Benchmark-Welt bis zum ersten sichtbaren Bild. `totalMs` und die einzelnen `phases` sind in Millisekunden angegeben. |
| `cpu` | Prozessormodell, soweit verfügbar, und Anzahl der dem Browser gemeldeten logischen Prozessoren |
| `gpu` | Renderer und Hersteller des WebGL-Kontexts der Fahrt, WebGL-Version und Verfügbarkeit von GPU-Zeitabfragen |
| `compiledShaders`, `shaders` | Kompilierte Shader-Familie und genaue Variante. `drive` und `compact` verwenden kompakte Shader, `full` verwendet vollständige Shader. |
| `quality`, `width`, `height`, `mirror`, `primitive` | Qualitätsstufe, interne Auflösung, Rückspiegel und Splat-Modus |
| `displayMode` | `windowed` für den Fenstermodus einschließlich maximierter Fenster, `fullscreen` für Vollbild |
| `version`, `date`, `platform`, `agent`, `automated` | Spielversion, Zeitpunkt, Plattform, Browserkennung und Hinweis auf Browser-Automatisierung |

Für einen Rechnervergleich dieselbe Version, Auflösung und dieselben Grafikoptionen verwenden. Die Ladezeiten und die drei Sekunden Aufwärmzeit zählen separat. Der Browser speichert auch ohne lokalen Server die letzten 100 Ergebnisse unter **F2 → Benchmark history → Export JSON** als exportierbare Liste.
