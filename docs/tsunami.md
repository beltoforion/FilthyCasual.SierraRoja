# Tsunami an der Costa Clara

Über **Katastrophen → Tsunami** kommt eine einzelne lange Welle aus dem Osten. Von der [Promenade](http://127.0.0.1:8173/#promenade) aus lässt sich das Auflaufen beobachten. Die [freie Kamera über der Küste](http://127.0.0.1:8173/#free=397,324,129,1.94,-0.30) zeigt die Flut aus der Luft. **Welt zurücksetzen** beendet das Ereignis und stellt die Landschaft wieder her.

Am Referenzpunkt an der Küste bei y = 220 m erreicht der Wasserstand im Test rund 50 m über dem ruhigen Meer. Die Front kommt nach etwa 30 Sekunden, der Scheitel nach etwa 64 Sekunden. Auf anderen Höhen und in Tälern unterscheiden sich Wasserstand, Wassertiefe und Ankunftszeit. Die Rückströmung kann das Boot aufs Meer ziehen. Manche Senken im Hinterland füllen sich erst dann, wenn die Küste schon wieder trocken ist.

## Modell und Grenzen

- Das Gebiet reicht von −2.640 bis 1.360 m in Ost-West-Richtung und von −2.912 bis 3.808 m in Nord-Süd-Richtung. Die prozedurale Fernwelt außerhalb des Gitters ist ausgenommen. Der flache Spielmeeresboden geht vor der Küste für die Berechnung in einen 45 m tiefen Schelf über.
- Die nichtlinearen Flachwassergleichungen beschreiben die Wassertiefe und zwei horizontale Impulskomponenten auf 16-m-Zellen. Der Solver verwendet hydrostatische Rekonstruktion, Rusanov-Flüsse, adaptive Zeitschritte und Manning-Reibung. Der offene Ostrand lässt den Rückstrom ablaufen. Nach 900 Sekunden dynamischer Berechnung nähert sich das Wasser über weitere 180 Sekunden dem Restpegel der Senken.
- Boot und Wasseroberfläche verwenden dieselben zeitlich interpolierten Dreiecke. Das Wellenspiel und der Schaum sind grafische Details. Einzelne Mauern und Wellenbrecher sind zu klein für dieses Gitter. Es berechnet weder dreidimensionales Brechen noch die Statik einzelner Häuser.
- Die Strömung trägt Boden ab, transportiert Sediment und lagert es an ruhigeren Stellen ab. Die Schichtdicken sind Spielparameter. Die über die Zeit aufsummierte Belastung richtet Bäume und Gebäude zugrunde. Geländeänderungen und Schäden bleiben lokal gespeichert. Das aktive Wasserfeld und die Restseen bestehen bis zum Neuladen oder Zurücksetzen.
- Die Simulation dient der Darstellung im Spiel. Sie ist kein Modell für reale Gefahrenprognosen.

Die Tests laufen mit `node tests/tsunami-flow.mjs` und `node tests/tsunami.mjs`. Der erste prüft den Solver, der zweite den Referenzpegel, das Boot, die Geländeveränderungen und die Wiederherstellung.
