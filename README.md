# Splatdrive – Sierra Roja

Sierra Roja ist eine frei befahrbare WebGL-2-Welt aus Gaussian Splats. Das Straßennetz verbindet die Stadt Puerto Sol, die Küste Costa Clara, die Wüste am Arco Rojo, die Felder von Vega Dorada, den Kiefernwald Pinar Alto und den Aussichtspunkt Tunnel View. Der ursprüngliche Rundkurs ist Teil dieses Netzes. Die Weltkarte zeigt die befahrbaren Strecken.

Du startest in Puerto Sol. Mit **M** öffnest du die Weltkarte und kannst direkt zu einem der sechs Orte reisen. Alle Orte sind auch auf der Straße und querfeldein erreichbar. Jenseits des Straßennetzes werden Boden, Gräser und Steine um das Fahrzeug nacherzeugt. An der Küste ist der Strand befahrbar. Gerät das Auto ins tiefe Wasser, setzt es am letzten trockenen Uferpunkt wieder auf.

Beide Karten färben die Zonen der Welt ein; die Weltkarte beschriftet sie und zeigt eine Legende (Tabelle in `src/zones.js`, dieselbe wie für den Ortsnamen im HUD).

Der Arco Rojo steht nicht mehr allein in der Ebene: Er ist das durchbrochene Mittelstück einer Sandsteinfinne, die östlich den Hang hinauf und westlich in Stümpfen weiterläuft; dahinter stehen parallele Finnen mit schmalen Sandgassen (eine mit Fenster), ein Tafelberg mit Felsnadel, eine kleine Mesa, Bienenkorbkuppeln, Hoodoos, ein balancierender Fels, Felsbänke, schräge Rippen aus Rimrock, abgebrochene Blöcke, Schutt, Sandverwehungen und Wüstenpflanzen in den Lücken; über die flachen Slickrock-Kuppeln mit ihren Kolken kann man fahren, Wände und Blöcke halten das Auto auf, und unter dem Bogen führt eine Lücke hindurch (`src/sandstone.js`, `node tests/sandstone.mjs`).

Jede Zone ist über Straßen oder Wege erreichbar: Elf Nebenstrecken zweigen vom Straßennetz ab, eine schmale asphaltierte Landstraße ins Steinland, Schotterwege und Feld- und Waldwege mit zwei Fahrspuren und Grasnarbe bis in den Lavendel, die Savanne, die Kirschgärten, das verschneite Hochland und an die wilde Küste; sie haben eine eigene Gradiente, nichts wächst auf ihnen, und die Karten zeichnen sie dünner, Feldwege gestrichelt (`src/side-roads.js`, `node tests/zone-access.mjs`).

36 Verkehrsfahrzeuge befahren feste Routen in beiden Richtungen. Es gibt sechs Typen (`src/traffic-cars.js`): Limousine, Kleinwagen mit Dachgepäck, Kombi, Pickup mit Ladung, Transporter mit Leiter und Geländewagen mit Reserverad, in zehn Lackfarben. Jeder Typ entsteht aus einem Seitenprofil und einer Grundrissbreite und hat Räder in Radhäusern, Scheiben mit Säulen, Türfugen, Griffe, Spiegel, Stoßstangen, Grill, Leuchten und Kennzeichen. In der Nähe (bis 36 m) besteht ein Fahrzeug aus 17.000 bis 28.000 Splats, bis 125 m aus 3.000 bis 5.000, dahinter aus 450 bis 800. Die Räder drehen sich mit der gefahrenen Strecke, und die Vorderräder schlagen in Kurven ein. Sie halten rechts, regeln ihren Abstand und berücksichtigen kreuzenden Verkehr. In der Stadt haben Gebäudewände und Palmen Kontaktflächen. Wolkenbänke, bodennaher Nebel in Küstenbuchten und Waldsenken, bestellte Felder, Brandung und Straßenmobiliar bestehen ebenfalls aus Splats.

## Start

Im Projektverzeichnis ausführen und anschließend [die Fahrdemo öffnen](http://127.0.0.1:8173).

```bash
python3 serve.py
```

Beim Start zeigt ein Fortschrittsbalken, welcher Teil der Welt gerade aus Splats erzeugt wird (`landscapeSteps` in `src/world.js`). Die Shader-Programme werden schon vor der Welt angestoßen und übersetzen im Hintergrund, während die Welt entsteht (`startRenderer` in `src/render.js`); der letzte Schritt des Balkens wartet, ohne die Seite zu blockieren, bis alle Programme gebunden sind (`settlePrograms` in `src/engine/gl.js`: Fences statt Statusabfragen, `validateProgram` schließt das Binden ab), probt das erste Bild ohne Splats und verschwindet erst, wenn das erste echte Bild gezeigt ist. Der Browser benötigt WebGL 2 mit aktiver Grafikbeschleunigung. Der lokale Spielserver speichert Ingame-Screenshots unter `/tmp` und archiviert eine identische Kopie direkt in `screenshots/`. Der kopierte Pfad verweist auf die Datei in `/tmp`. Dateiname und Telemetrie enthalten die Version der geöffneten Spielansicht.

Spiel und Fahrzeugansicht zeigen dieselbe Programmversion. Der Server gleicht beim Öffnen die Inhalte des Programms mit dem letzten veröffentlichten Stand ab. Ein geänderter Stand erhält die nächste ganze Nummer. `python3 tools/version.py` führt denselben Abgleich von Hand aus. `./build-dist.sh` übernimmt die Nummer auch in die direkt von der Festplatte nutzbare Distribution. Der Versionsstand steht dauerhaft in `src/version.js`.

## Fahrzeugmodell

Das [isolierte Rallyefahrzeug](http://127.0.0.1:8173/src/fahrzeug.html) lässt sich drehen und zoomen. Mit den Reglern können beide Lenkrichtungen und die Raddrehung vorwärts und rückwärts betrachtet werden. Die [PLY-Datei in Grundstellung](models/rallye-07.ply) enthält die Karosserie als Teil 0 sowie die vier Räder als Teile 1 bis 4. Die Radnaben und Achsen stehen im PLY-Header, die Zuordnung jedes Splats im Feld `part_id`. Das Spiel bewegt die Splats dieser Gruppen auf der GPU. Die Modellansicht kann die PLY-Datei jederzeit neu exportieren.

Mit **T** oder der Taste „Sports car“ verwandelt sich das Rallyeauto in rund zwei Sekunden in einen flachen roten Mittelmotor-Keil um 1980 (4,1 m lang, 1,06 m hoch, Radstand 2,50 statt 2,60 m, goldene Wählscheibenfelgen, Lamellen-Motordeckel, Kamm-Heck mit Leuchtband) und zurück; eine weißglühende, 5 cm schmale Naht mit orangem Saum und Funkenflug läuft dabei von der Nase zum Heck, Lack wird zu Lack, Glas zu Glas, und jeder Splat bleibt unterwegs höchstens 2 cm neben der Fläche seiner Nachbarn; Dachscheinwerfer, Streifen und Startnummer versinken senkrecht im Blech, jedes Rad wechselt in einer eigenen Viertelsekunde mit einer halben Extradrehung. Der Sportwagen hat Klappscheinwerfer: Bei Licht dreht sich jedes Gehäuse in Wagenfarbe um 31° um die Hinterkante seines Deckels, bis die Front senkrecht steht und die klare Streuscheibe mit zwei runden Lampen in schwarzer Einfassung leicht abwärts auf die Straße zeigt; Lichtkegel und Schein kommen dann aus diesen Lampen. Dazu getöntes Glas vor hellbraunem Leder, Felgen mit zehn runden Schlitzen, eine goldene Doppellinie und das Kennzeichen „SR 80“: Jeder der 75.655 Splats hat im Sportwagen ein Gegenstück mit eigener Lage, Größe, Drehung und Farbe. Rallyeauto und Sportwagen sind Form 0 und Form 1 eines Formensatzes, den der Shader überblendet (siehe [Verwandlungen](#verwandlungen); `src/sports-car.js`, `node tests/sports-car.mjs`); die Wahl bleibt gespeichert.

## Distribution

Die fertige Demo liegt im Ordner `dist/sierra roja/` und lässt sich über dessen `index.html` direkt im Browser öffnen. Zum Veröffentlichen den Inhalt dieses Ordners auf einen statischen Webserver kopieren. Die relativen Asset-Pfade funktionieren auch in einem Unterverzeichnis.

Mit Node.js und npm lässt sich die Distribution neu erzeugen. Das Skript ruft esbuild in einer festgelegten Version auf.

```bash
./build-dist.sh
```

## Fahren

| Eingabe | Funktion |
| --- | --- |
| W / ↑ | Beschleunigen |
| S / ↓ | Bremsen, nach dem Anhalten rückwärtsfahren |
| A und D / ← und → | Lenken |
| Leertaste | Handbremse |
| L | Frontscheinwerfer ein- oder ausschalten |
| C | Verfolger, Rundumansicht und Motorhaube durchschalten |
| Linke Maustaste im Spielbild halten und ziehen | Horizontal und vertikal umsehen. Beim Loslassen kehrt die Kamera sanft in die Fahransicht zurück. |
| Mausrad in der Rundumansicht | Kameradistanz einstellen |
| M | Weltkarte und Schnellreise |
| F2 oder Klick auf die FPS-Anzeige | Splatmetriken, Transparenz, Splat-Größe, Sonnenstand, Wolkenhöhe (unter 60 % sinken die Wolken als Nebel auf das Land, bei 0 % dichter Bodennebel) und Qualität (Hoch / Mittel) |
| Screenshot (oben in der Spielleiste) | PNG unter `/tmp` speichern und Pfad kopieren |
| R | Am zuletzt gewählten Startort neu aufsetzen; während einer Schnellreise: die Reise sofort beenden |

### Schnellreise

Ein Reiseziel der Weltkarte, ein Klick auf die Karte (nächster Punkt einer Straße) oder ein Ziel am Tornado versetzt das Auto nicht mehr schlagartig: Es **löst sich in seine Splats auf, der Schwarm fliegt in Himmelsrichtung des Ziels davon, und am Ziel strömt er aus der Richtung des Startorts herein und setzt das Auto wieder zusammen** (`src/fast-travel.js`). Dabei entsteht und verschwindet kein Splat. Der Schwarm ist eine weitere Form des Autos (siehe [Verwandlungen](#verwandlungen)): Gut ein Drittel der 75.655 Splats (27.166) bleibt als Punkt von 3 bis 30 mm Halbmesser übrig, jeder in der Farbe des Splats, aus dem er besteht (Lack, Glas, Chrom, Reifen, Lampen; jeder sechste als warmer Funke), mit verhaltenem Glühen; nachts leuchten die Punkte selbst. Die Form kostet 4,84 MB (4,62 MiB) im Splat-Speicher, ein Bild kostet in jedem Zustand gleich viel.

| Zeit nach der Wahl | Was geschieht |
| --- | --- |
| 0 bis 0,55 s | Eine Welle läuft von der dem Ziel zugewandten Seite über das Auto, es zerfällt in den Schwarm. Scheinwerferlicht und Schatten gehen mit der Karosserie. |
| 0,11 bis 0,86 s | Der Schwarm hebt sich, zieht sich zu einem gedrehten Strang zusammen und läuft unter 24° nach oben in Richtung Ziel davon, die ersten Punkte weit voraus; jeder Punkt wird von seiner Geschwindigkeit zum Strich gezogen und verblasst. Die Kamera hebt sich leicht und sieht ihm nach. |
| 0,65 bis 1,2 s | Schleier: Punkte des Schwarms jagen in Reiserichtung an der Kamera vorbei. Hinter ihm wechseln bei 0,86 s Auto und Kamera den Ort; die Welt am Ziel ist da, bevor er sich lichtet. Kein schwarzes Bild, kein Ladebalken. |
| 1,0 bis 1,6 s | Der Schwarm strömt aus der Richtung des Startorts von oben herein und sammelt sich um den Standplatz. |
| 1,4 bis 2,0 s | Die Welle setzt das Auto in der Form zusammen, die es hatte (Rallyeauto oder Sportwagen); das Licht geht mit der Form an. Sobald es ganz ist, lässt es sich fahren. |

Während der Folge steht das Auto, wo es ist: keine Eingabe, kein Staub, keine Reifenspur (auch keine zwischen den beiden Orten), und der Verkehr beachtet den verlassenen Platz nicht, sobald es ganz Schwarm ist; den Standplatz am Ziel beachtet er vom Ortswechsel an, damit niemand in das entstehende Auto fährt. **Ein neues Ziel währenddessen leitet um, ohne Sprung:** Vor dem Ortswechsel schwenkt der Strom zum neuen Ziel, und die Folge dauert nicht länger; danach bricht der Schwarm, so weit er gekommen ist, vom jetzigen Standort wieder auf. Dasselbe Ziel noch einmal zu wählen ändert nichts. **T** während der Reise lässt das Auto in der anderen Form ankommen. **R** (oder die Rücksetztaste) beendet die Reise sofort: Das Auto steht ganz am Ziel. Das Neuaufsetzen mit R und die Rettung aus Wasser, Burggraben oder von der Steilküste bleiben wie bisher ohne Übergang, ebenso die Fotostandorte über die Adresse.

Die Folge selbst ist `makeFastTravel({shape,swarm,place})`: `go(ziel,auto)`, `step(dt)`, `finish()`, `active`, `solid`, `claims`, `home`, `flight` (die Zahlen des Flugs für den Shader, `bindSwarm`), Zeiten in `travelTiming`. Der Flug steckt im Haken des Autos im Shader (`swarmFly`: Strom und Schleier aus elf Zahlen je Bild), die Punktfarbe in `swarmDot`. Auf der Messseite spielt `splatBench.travel(von,nach,zeit,{form,weather,mode,view,turn,finish})` dieselbe Folge nach der Uhr ab und zeigt das Bild `zeit` Sekunden nach der Wahl (Seite mit `?morph=0`), z. B. `splatBench.travel('karte-puerto-sol','santuario',0.45)` oder mit Umleitung `{turn:[0.4,'desierto-duenen']}`. Tests: `node tests/fast-travel.mjs`.

Auf ebener Strecke erreicht das Fahrzeug rund 210 km/h auf Asphalt und 148 km/h auf losem Untergrund. Die Fahrphysik läuft mit 120 festen Schritten pro simulierter Sekunde.

Das Fahrmodell ist ein eigenständiges Modul (`src/vehicle-model.js`), das die Spielwelt nicht kennt: Es bekommt nur die Geländehöhe und den Untergrund und liefert Lage, Neigung und Federweg je Rad.

- **Vier einzeln gefederte Räder:** Jedes Rad folgt seinem eigenen Stück Boden; der Aufbau nickt beim Bremsen und Beschleunigen, wankt in Kurven und kann abheben.
- **Feder und Dämpfer je Rad:** 30.000 N/m und 2.900 Ns/m (Dämpfungsgrad rund 0,5); nach einem Stoß schwingt der Aufbau einmal über und steht nach etwa 0,6 s.
- **Bleibt auf den Rädern:** In der Luft dreht sich der Aufbau zum Boden zurück, er neigt sich nie weiter als die Federung reicht, und der Wagenboden setzt auf Kuppen auf. Das Auto kann nicht auf der Seite oder dem Dach liegen bleiben.
- **Böschungen bremsen:** Der Boden drückt entlang seiner Normalen zurück; eine steile Wand nimmt dem Auto Tempo, statt es senkrecht hochzuwerfen. In der Luft fällt es 1,9-mal so schnell, Sprünge bleiben kurz.
- **Reifenkräfte statt festem Wendekreis:** Die Vorderräder schlagen so weit ein, wie die Haftung es zulässt. Bei Tempo dreht das Auto schneller ein, als die Reifen den Kurs ändern können: Die Nase schwenkt mit bis zu 1,5 rad/s in die Kurve, das Heck geht kontrolliert mit (rund 13° Driftwinkel auf Asphalt, rund 22° auf Schotter), und nach dem Loslassen läuft das Auto nach 0,2 bis 0,5 s wieder gerade. Das ist bewusst arcadig.
- **Fahrhilfe:** Sie lenkt gegen, sobald das Heck weiter ausbricht als erlaubt. Mit der Handbremse verlieren die Hinterräder Haftung und das Heck kommt herum.
- **Allradantrieb und durchdrehende Räder:** Alle vier Räder treiben an (30 % vorn, 70 % hinten). Beim Anfahren mit Vollgas drehen sie durch: auf Schotter mit bis zu 10,5 m/s Überdrehzahl, bis das Auto etwa 15 m/s fährt, auf Asphalt kurz mit 4,6 m/s. Das Durchdrehen dreht nur die Räder und wirft Dreck; die Antriebskraft bleibt dieselbe, das Fahrgefühl ändert sich nicht.
- **Reifenspuren:** Abseits der Straße drückt jedes Rad den Boden ein, auf Sand, Erde, Staub und Gras; sobald Schnee liegt, auch auf der Straße, und der Verkehr hinterlässt dort ebenfalls Spuren. Jede weitere Fahrt über dieselbe Stelle drückt tiefer (etwa vier Überfahrten bis zur vollen Spurrille), durchdrehende und rutschende Reifen graben breiter und tiefer. Die Spuren sind Veränderungen der vorhandenen Splats: Boden-Splats sinken ein und werden dunkler, Grashalme werden flach, dünner Schnee wird bis auf den Boden weggeschoben, tiefer nur festgefahren. Neuer Schneefall füllt die Spuren in etwa zweieinhalb Minuten wieder. `src/tracks.js` führt die Spurkarte in 25-cm-Zellen und hält einen 128-m-Ausschnitt um die Kamera in einem Bereich des Splat-Speichers, den die Boden-Splats lesen.
- **Die Welt merkt sich deine Fahrten:** Spuren und umgefahrene Pflanzen werden im Browser (IndexedDB) gespeichert und sind beim nächsten Besuch wieder da. Geschrieben werden nur geänderte Kacheln, alle 5 Sekunden und beim Verlassen der Seite. Die Welt vergisst nichts: Jede veränderte Kachel bleibt gespeichert, egal wie viel du fährst. Schnee hat eine eigene Spurschicht: Neuschnee füllt die Spuren im Schnee wieder, die Rillen im Boden darunter bleiben erhalten und kommen nach der Schneeschmelze wieder zum Vorschein. Im Arbeitsspeicher liegen nur die Kacheln in etwa 200 m Umkreis; weiter entfernte werden aus dem Browser nachgeladen, sobald du dich näherst. „Reset Environment“ nimmt alle Änderungen an den Splats zurück: Spuren, Fahrrillen, weggeschobenen Schnee, umgefahrene Pflanzen, Krater, eingestürzte Häuser und die Schneise des Tornados, und leert den Speicher (`src/world-memory.js`). Das geschieht nicht auf einen Schlag, sondern als Heilungswelle (siehe unten). Die Zahl der Splats und der Aufwand pro Bild bleiben dabei gleich.
- **Meteoriteneinschlag:** Der Knopf „Meteor“ (Taste X) lässt etwa 50 m vor dem Auto einen Meteoriten einschlagen (nicht über Wasser): ein Feuerschweif, Blitz, Staubwolke und Brocken aus dem Partikelvorrat des Radstaubs, danach ein Krater mit Schüssel, aufgeworfenem Rand und hellem Auswurf; Gras und Feldfrüchte liegen radial flach und verbrannt, Bäume fallen nach außen, Häuser in gut zwei Kraterradien stürzen zu Schutthaufen zusammen, und das Auto fährt durch die Mulde, die es sieht. Jeder Einschlag wird in eine weltweite Einschlagkarte gestempelt (3-m-Zellen, ein Texel pro Zelle, etwa 24 MiB im Splat-Speicher), die jeder Splat mit einem einzigen Texelzugriff liest; Speicher und Aufwand pro Bild hängen also nur von der Kartengröße ab, nicht von der Zahl der Krater, und es entstehen keine neuen Splats (`src/meteor.js`). Krater werden als Einschlagliste gespeichert und beim Laden neu gestempelt; „Reset Environment“ heilt sie.
- **Heilungswelle („Reset Environment“):** Der Knopf lässt die Welt nicht mehr schlagartig zurückspringen. Vom Auto läuft eine Welle durch die ganze Welt, und wo ihre Front vorbeikommt, formt sich alles zurück: Der Schutt eingestürzter Häuser, Türme und des Leuchtturms fliegt wieder hoch und setzt die Gebäude zusammen (der Einsturz läuft rückwärts, in etwa 2 Sekunden), Krater schließen sich, Auswurf und Brandflecken verblassen, Fahrbahn, Markierung und Bordsteine kehren zurück (1,2 Sekunden), umgelegte Bäume und Pflanzen richten sich auf, jede zu ihrem eigenen Zeitpunkt, schwingen leicht über die Senkrechte hinaus und kommen zur Ruhe, Fahrrillen füllen sich, weggeschobener Schnee kehrt zurück und die Schneise des Tornados heilt. An der Front glüht eine Naht, weißglühend im Kern und orange am Rand wie bei der Verwandlung des Autos; was gerade heilt, glüht kurz nach. Die Front startet langsam, damit man sie vom Auto weglaufen sieht, und wird immer schneller: etwa 20 m nach einer Sekunde, 95 m nach drei, 250 m nach fünf, 850 m nach acht Sekunden; nach rund 13 Sekunden hat sie die fernste Ecke der Karte erreicht, nach etwa 15 Sekunden ist die Welle vorbei (`src/heal.js`).
  - **Keine neuen Splats, gleicher Aufwand:** Während der Welle wird nichts umgeschrieben. Die Schadenskarten bleiben auf der GPU, wie sie waren, und jeder Splat skaliert, was er aus ihnen liest, mit der Zeit seit dem Durchgang der Front an seinem Ort. Dafür genügen drei Zahlen für die ganze Welt (Mittelpunkt und Uhr der Welle); der Aufwand pro Bild hängt weder vom Ort der Front noch von der Menge des Schadens ab.
  - **Neuer Schaden bleibt:** Was während der Welle beschädigt wird (ein weiterer Meteor, neue Spuren, der weiterziehende Tornado), ist neuer Schaden und bleibt nach der Welle stehen. Die Spurkarte legt dafür die alten Kacheln beiseite (ein zweites Fenster gleicher Größe im Splat-Speicher, nur während der Welle beschrieben) und fährt in leeren Kacheln weiter. Die Einschlagkarte markiert jede Zelle, die seit dem Knopfdruck beschrieben wurde: Sie wird zuerst vom alten Schaden geleert und geht mit negierten Werten zur GPU, woran der Shader sie erkennt und unverändert lässt. Meteore, die beim Knopfdruck noch fallen, zählen als neu; ein Einschlag, dessen Schock noch läuft, zählt als alt. Wird eine Ruine vor der Front noch einmal getroffen, bleibt sie liegen; reicht ein neuer Krater nur an sie heran, steht das Haus sofort als Ganzes wieder. Die Physik rechnet mit: Das Auto fährt durch die Mulde, solange sie zu sehen ist.
  - **Speicher:** Der Speicher des Browsers wird im Moment des Knopfdrucks geleert. Wer während der Welle neu lädt, findet eine geheilte Welt vor, in der nur der neue Schaden steht. Ist die Front überall durch, wird der alte Schaden endgültig aus den Karten gelöscht; bis dahin vergisst die Welt nichts, und auch danach vergisst sie nur durch diesen Knopf. Wer den Knopf während einer Welle noch einmal drückt, bekommt nach ihrem Ende eine zweite Welle für das, was inzwischen beschädigt wurde.
  - **Messseite:** `splatBench.heal(x,y)` startet die Welle an einem Ort, `splatBench.healAt(sekunden)` stellt ihre Uhr (für Bilder fester Schritte; nach `duration` ist sie vorbei), `splatBench.damage()` zählt, was die Karten halten. Test: `node tests/heal-wave.mjs`.
- **Schaden nur dazu:** Ein späterer Meteor baut nichts wieder auf: Druckwelle und Brand sind das Maximum aller Krater, ein Gebäude (alles mit Dach, auch Leuchtturm und Hochhäuser) stürzt als Ganzes ein oder bleibt ganz stehen, sein Schutt landet auf dem Boden unter ihm, und Straßen zerbrechen im Krater und verschwinden unter dem Auswurf.
- **Wellen im Meer:** Eine Dünung aus Gerstner-Wellen läuft auf die Küste zu, ihre Kämme folgen der Uferlinie; vor dem Strand werden die Wellen steiler, brechen und laufen als weiße Brandungswalzen und Schwall den Strand hinauf, wo der Sand dunkel und nass wird. Draußen gibt es Schaumkronen und Glitzern, im Gewitter ist die See höher und rauer. Der Shader bewegt dafür nur die vorhandenen Meer- und Schaum-Splats (`src/sea.js`).
- **Pflanzen umfahren:** Fährt das Auto durch Pflanzen (Feldfrüchte und Reben, Gras, Büsche, Farne und junge Kiefern im Wald, Küstenpflanzen, die Wildflora des offenen Landes, junge Wacholder und junge Fichten bis 3 m), knickt es die Pflanzen in einer Schneise so breit wie die Karosserie in Fahrtrichtung um; am Rand der Schneise nur halb. Jede Pflanze dreht sich um ihren eigenen Fußpunkt, mit leicht streuender Richtung und Neigung. Es entstehen keine neuen Splats: Die Spurkarte merkt sich je 25-cm-Zelle Knickstärke und Richtung, und der Shader dreht die vorhandenen Splats der Pflanzen. Umgefahrene Pflanzen bleiben liegen, auch unter Neuschnee.
- **Staub, Dreck, Qualm und Schnee:** Jedes Rad wirft auf losem Boden Staubwolken in der Farbe des Bodens auf, beim Durchdrehen und Driften dazu Erdbrocken, die nach hinten fliegen und fallen. Auf Asphalt qualmen durchdrehende oder rutschende Reifen, auf liegendem Schnee stiebt Schnee auf. Bis zu 2.048 Partikel sind Splats; `src/wheel-dust.js` bewegt sie auf der CPU und schreibt sie jedes Bild in einen eigenen Bereich des Splat-Speichers. Damit eine dünne Wolke vor dem Boden sichtbar bleibt, hat sie in der Volumenmischung ein höheres Gewicht (`blendWeight`, ein neuer Engine-Haken mit Standard 1).

`src/physics.js` bindet das Modell nur noch an das Spiel an (Hindernisse, Verkehr, Ufer, Getriebe). Baumstämme haben vereinfachte Kontaktflächen. Die Felsformationen dienen in diesem Prototyp als Kulisse.

## Grafik

Fahrzeug, Fahrbahn, Gelände, Wald, Himmel, Sonne und Lichtkegel bestehen aus farbigen Gaußverteilungen mit Position, Orientierung, drei räumlichen Ausdehnungen und Deckkraft. JavaScript erzeugt die Splats der Landschaft beim Start und aktualisiert Boden und Nahdetails während der Fahrt. Die Verkehrsfahrzeuge teilen sich eine Splatvorlage auf der GPU. Der gescannte Straßenbaum in Puerto Sol wird ebenfalls ausschließlich als Gaussian Splats gezeichnet.

Kiefern, Schirmkiefern, Olivenbäume und Palmen verwenden artspezifische Splatvorlagen. Die GPU setzt jede Instanz mit eigener Ausrichtung, Höhe und Färbung in die Landschaft. Nahe Kronen tragen zusätzliche Zweige und Blätter. In Puerto Sol gibt es verputzte Fassaden mit Fensterlaibungen, Balkonen, Läden und unterschiedlichen Dachformen. Im Osten bilden acht Bürotürme mit 8 bis 20 Geschossen (Glasfassaden, Fensterbänder, Lochfassaden aus Naturstein, Rücksprünge, Technikaufbauten mit Antennen und Flugwarnlicht) eine von der Farmstraße sichtbare Skyline; im Südwesten liegt ein Industrieviertel mit Shedhalle, Schornstein, Silos, Lagerhalle mit Laderampen und Rolltoren und einem eingezäunten Containerhof, am westlichen Ortseingang ein Wasserturm (`src/townscape.js`, `src/town-templates.js`).

Natürlicher Inhalt (Realismus-Durchsicht, Punkte 4, 8, 9 und 10): Baumkronen bilden Blattbüschel mit Himmelslücken, sind innen und unten dunkler und kühler (beim Bau je Splat eingebacken) und leuchten im Gegenlicht in ihrer eigenen Farbe auf (`leafTranslucency`/`leafGlow` in `src/realism-detail.js`; das Lichtmodell nimmt das als Teil des Sonnenlichts, `leafLight` in `src/lighting.js`, das die Schattenkarten wie die Sonne abdecken; nur mit `content.backlight` aus bleibt das schlichte Gegenlicht des Lichtmodells); nah kommen feinere Blätter dazu. Jeder Baum hat eigenen Farbton, Kronenform und Neigung. Felsblöcke und Ausbisse der offenen Landschaft sind konvexe Körper mit ebenen Flächen, scharfen Kanten, Rissen und Flechten (`src/rock-facets.js`), lose Blöcke der Felsflecken bekommen Kantenreihen, und Weltraum-Rauschen gibt auf der Grundfarbe, vor dem Licht, Fels, Rinde, Gras, Boden, Putz, Dachziegeln und Asphalt Schichten, Risse, Flecken und Flickstellen. Schalter: `renderer.settings.content={backlight,variety}` und `realism.variation`, alle standardmäßig an.

Der Baumscan steht links an der ersten Kreuzung in Puerto Sol (X 406,2 m, Y −56,1 m) und am nördlichen Kiesplatz (X 327,6 m, Y 87,2 m). Das Modell „Tree – Scaniverse 3D Gaussian Splat ply“ stammt von Kana (@kana2205). Für das Spiel wurden blau erfasste Himmelpunkte entfernt und aus den 279.910 farbigen PLY-Messpunkten zwei Detailstufen abgeleitet. Die lokale Punktverteilung bestimmt Ausrichtung und Ausdehnung der Splats. Die Nahansicht verwendet 81.521 Splats, die Fernansicht 4.246. [Original auf Sketchfab](https://sketchfab.com/3d-models/tree-scaniverse-3d-gaussian-splat-ply-6fa62a71aa184963a5082c4436e07920) · [Creative Commons Attribution](https://creativecommons.org/licenses/by/4.0/)

Die CPU wählt Kacheln für das Kamerasichtfeld aus, simuliert Verkehr und Fahrphysik und übergibt Zeichenbefehle. Der Vertexshader erzeugt Gräser aus absoluten Geländeproben und prüft jeden Splat gegen das Sichtfeld. Feine Halme laufen zwischen 85 und 130 m aus. Gröbere Büschel überlappen bis 270 m und die fernste Stufe bis 445 m. Die Blickrichtung der Kamera bestimmt, welche Kacheln nachgeladen werden.

Die GPU projiziert die räumliche Kovarianz jedes Splats auf die Bildebene. Für breite Splats in Kameranähe bestimmt sie die Dichte entlang des Sehstrahls. Auf Geräten mit Gleitkomma-Farbpuffern kombiniert sie die Farben tiefengewichtet und akkumuliert die optische Dicke für die Transparenz. Andere WebGL-2-Geräte verwenden eine stochastische Transparenz mit GPU-Tiefentest. Bremslichter, Scheinwerfer und sichtbare Lichtkegel werden im Shader gesteuert.

Originalaufnahmen, Vergleichsansichten und Fotoreferenzen liegen zusammen im [Screenshot-Verzeichnis](screenshots/README.md).

Für den Bildvergleich am nördlichen Ortsrand startet die [Vergleichsansicht von Puerto Sol](http://127.0.0.1:8173/#puerto-sol-nord) auf dem Kiesplatz. Die [Fotoreferenz und die Aufnahme aus dem Spiel](references/puerto-sol-nord/README.md) zeigen den Blick nach Westen bei 70 % Splat-Größe.

## Felder

Zehn Felder mit zusammen 132.000 m² liegen um die Farmstraße, nördlich der Stadt und im Südwesten (`src/farmland.js`): Sonnenblumen, Mais, Lavendel, Weizen, Wein, Kohl, Gerste, Roggen, Raps und eine Stoppelwiese mit Strohballen. Die Felder enden an Straßen, an der Stadt und am roten Wüstental.

Jedes Feld besteht aus Pflanzgruppen in Reihen, die als Instanzen weniger Vorlagen gezeichnet werden. Eine Vorlage hat drei Detailstufen: einzelne Halme, Blüten und Blätter bis 42 m, den Pflanzenkörper bis 93 m und darüber wenige weiche Flächen. Die Strohballen sind Hindernisse.

Zwischen Puerto Sol, dem Sonnenblumenfeld und der Küstenstraße steht der Bosque de Arces Rojos, ein dichter Indian-Summer-Wald aus Zucker- und Rotahorn, Roteichen, Gelbbirken, Espen und Hemlocktannen von 4,5 bis 25 m mit Unterholz, Laubteppich und Waldwegen (`src/indian-summer.js`, Fotoplatz `#indian-summer`). Die Kronen der Laubbäume bestehen aus Ästen mit Zweigen, an denen kleine Blätter sitzen (nah einzelne Blätter, mittel weiche Blattbüschel, fern weiche Massen), nicht aus großen Scheiben; hinter dem Laub jedes Astes liegen dünne, weiche Schleier in seinem Farbton, die die Krone auf jede Entfernung schließen, ohne selbst einen Umriss zu zeigen; jeder Baum verläuft in gedämpften Herbsttönen von innen grünlich nach außen und oben verfärbt, nur wenige Bäume leuchten kräftig. Papierbirken und Espen haben helle Rinde mit dunklen Marken, Ahorn und Eiche graubraune, gefurchte Stämme; am Rand der Straßen neben dem Wald liegt verwehtes Laub. Die goldenen und roten Birken des wilden Herbstwalds (Bosque de Otoño) sind dieselbe Papierbirke mit weniger Ästen (`autumnBirch`).

An der Senda del Otoño liegt die Turbera de los Abedules, ein dichter Birkenwald mit Fichten, Erlen und Moorteichen, in denen sich Bäume, Himmel und Auto spiegeln (gespiegelte Instanz-Kopien; `src/birch-swamp.js`, `src/birch-flora.js`, `src/pond-water.js`, Fotoplätze `#birkenwald` und `#turbera`).

## Offenes Land und Biome

Abseits der Straßen und der gestalteten Regionen wächst die Welt zellenweise weiter und hat keinen Rand mehr (`src/wilds.js`, `src/biomes.js`, `src/wild-flora.js`). Eine langsame Klimakarte aus Wärme und Feuchte weist jedem Ort eines von acht Biomen zu:

| Biom | Was dort steht |
|---|---|
| Desierto Rojo (Wüste) | gerippte Saguaros mit 0 bis 4 Armen, Blüten und Früchten; Cholla, Ocotillo, Feigen- und Fasskakteen; rote Felsblöcke, geschichtete Felsrippen |
| Tierras de Piedra (Badlands) | Felsrippen in Gruppen, Felsblöcke, Wacholder, tote Bäume |
| Sabana Dorada (Savanne) | Schirmakazien, Termitenhügel, goldenes Gras |
| Campos de Lavanda (Heide) | Zypressen, Oliven, Lavendel, Mohn |
| Bosque de Pinos (Wald) | Kiefern, Eichen, Farn, Pilze |
| Valle de los Cerezos (Obstwiese) | japanische Kirschen: Somei-Yoshino, Kanzan und Trauerkirschen mit weit ausladender Krone und Blütenteppich; Margeriten, Glockenblumen |
| Bosque de Otoño (Herbstwald) | goldene und rote Birken, Fliegenpilze |
| Altiplano Nevado (Hochland) | Fichten und Tannen mit Schnee auf den Ästen: schlanke und breite, alte, junge, windschiefe, gebrochene und tote Bäume, liegende Stämme; verschneite Felsen; erst weit außerhalb des Straßennetzes |

An der Küste stehen Palmen und Dünengras, selten ein Steinkreis. Eine Zelle misst 64 m und ist eine reine Funktion ihrer Koordinaten: Der Renderer erzeugt die Zellen im Blickfeld bis 640 m (höchstens acht neue je Bild), die Physik fragt dieselben Zellen nach festen Stämmen und Felsen ab. Der Boden nimmt die Farbe des Bioms an, und auf Schnee, Sand und Stein wächst kaum Gras. Die Spielleiste zeigt den Namen des Bioms.

Über dem Valle de los Cerezos liegt ein Shintō-Schrein (`src/shrine.js`): Eine schmale Zufahrt zweigt mit einem Torii von der nördlichen Küstenstraße ab, führt durch eine Kirschallee und ein zinnoberrotes Torii auf einen Kiesplatz mit Steinlaternen, Gebetshalle und fünfstöckiger Pagode (24 m), umgeben von dichtem Wald aus Sicheltannen (Sugi), Ahorn und Kirschen.

An der nördlichen Costa Brava fällt das Cabo de los Farallones (`src/cliffs.js`) mit geschichteten Steilwänden bis 48 m ins Meer, mit Blockschutt und Brandung am Fuß, Felsnadeln und einem Felsbogen; oben führt die schmale Carretera del Cabo mit Leitplanke, zwei Aussichtsbuchten hinter Trockenmauern und windgebeugten Kiefern von der Küstenstraße zum Weg der Costa Brava, und wer ohne Leitplanke abkommt, stürzt hinab und wird auf die Straße zurückgesetzt.
Auf dem Hügel der Campos de Lavanda steht das Castillo del Espliego (`src/castle.js`), eine Burg aus kastilischem Bruchsteinmauerwerk (mampostería: flache, unregelmäßig lagerhafte Steine in hellen Kalkfugen, verwittert, unten feucht und bemoost) mit Eckquadern, Gewänden und Keilsteinen aus Werkstein (sillería), einem wassergefüllten Graben mit Schilf und Seerosen, der Himmel und Mauern spiegelt, bei Regen Ringe zieht und bei Schnee zufriert (ein Auto im Wasser wird auf die Zufahrt zurückgesetzt), zinnenbewehrter Ringmauer, sechs Türmen, Torhaus mit Pechnasen und Fallgitter, Bergfried, Palas, Kapelle und Stall; das Camino del Castillo führt von der Pista de Poniente zur Zugbrücke, die sich an ihren Ketten senkt, sobald das Auto näher als 70 m kommt, und sich wieder hebt, wenn es weiterfährt.

Über dem Llano del Tornado im Norden der Sabana Dorada entsteht eine Superzelle mit Tornado (`src/supercell.js`), die die Taste **Supercell** ein- und ausschaltet (siehe Wetter und Tageszeit) und die von dort durch die Welt zieht (siehe Tornadospur): ein weiter Amboss mit Mammatus, blumenkohlartige Aufwindtürme, eine korkenzieherartig gebänderte, langsam drehende Wolkenbasis, eine abgesenkte Wandwolke, Fetzenwolken und Böenkragen, ein grauer Niederschlagskern mit schrägen Regenvorhängen, Blitze in der Wolke und gelegentlich bis zum Boden. Der Trichter schwankt und biegt sich, seine Splats kreisen umso schneller, je näher sie der Achse sind, und steigen dabei auf. Er ist dunkelgrau in Farbe und Licht des Sturms, mit weichem, zerfasertem Rand aus einer dünnen äußeren Hülle und turbulenter Zeichnung; im unteren Drittel wird er erdig braungrau vom Staub der Savanne. Am Fuß wirbelt eine zerrissene, braungraue Staubwolke, die in den Staub am Boden übergeht, mit hochgerissenen und herausgeschleuderten Trümmern. Bei tiefer Sonne nimmt der Sturm das Licht der Stunde an, nachts zeigen ihn die Blitze. Alles sind rund 15.000 Splats, einmal beim Weltaufbau gelegt (aus der Ferne etwa 8.000, feine Teile erst in der Nähe) und nur im Shader bewegt. Um die Zelle werden Himmel, Licht, Land und der Dunst davor düster grünlich-grau, unter ihr ist es dunkel, nach außen klingt es in gut zwei Kilometern aus, unabhängig vom Wetterknopf (auch bei Nacht, Schnee und Gewitter). Wolke, Regen und Staub haben keine Oberfläche: Sie tragen nichts zur Tiefe des Bildes bei (weder zur Referenztiefe des Volumens noch zur Tiefe der Stufen), denn der Dunst des Composite würde sonst ihre dichten Kerne als harte helle Ovale und das Land hinter ihren Schleiern wie kilometerweit entfernt eintrüben; den Dunst des Sturms selbst rechnet `cellColour`. Innerhalb von 60 m schiebt der Wind das Auto um den Fuß, wo immer der Tornado gerade ist. Reiseziel und Fotoplätze `#tornado` und `#tornado-noche` schalten die Superzelle ein und stellen das Auto auf eine Straße etwa 600 m vor dem Tornado, mit Blick auf ihn.

**Tornadospur:** Solange die Superzelle an ist, zieht sie mit 6 bis 12 m/s in langsamen Schleifen über das Land (`src/storm-track.js`): erst über das Camino de la Sabana, durch das Schreintal und am Westrand der Stadt vorbei, dann über Felder, Wälder und Straßen weiter durch die Welt, nie aufs Meer, nicht aus der Karte, nicht ins Yosemite-Tal und nicht ins Herz der Stadt. An der Küste hebt der Trichter ab und setzt im Landesinneren wieder auf. Amboss, Wandwolke, Regenvorhang, Blitze, Trichter, Staub und Trümmer ziehen mit. Die Bahn ist eine feste Funktion der Sturmzeit, die nur bei eingeschalteter Superzelle läuft und mit dem Weltgedächtnis gespeichert wird: Nach dem Neuladen zieht der Tornado dort weiter, wo er war. Er hinterlässt eine Spur der Verwüstung, in der Kernzone 40 bis 80 m breit und nach außen bis gut 150 m auslaufend: Gras, Feldfrüchte, Lavendel und Büsche liegen in der Drehrichtung flach, in geschwungenen, zykloidischen Mustern der Saugwirbel; Bäume verlieren Laub und Krone, neigen sich, werden entwurzelt oder knicken ab; der Boden ist bis auf die Erde gescheuert, mit Schlieren und verstreutem Schutt; Pfosten, Schilder und Laternen sind verbogen, und Gebäude im Kern stürzen als Ganzes zu Schutt ein wie beim Meteor. Der Schaden steht als eigener Kanal in derselben Einschlagkarte (Windstärke, Richtung, Scheuerung in einem Texel pro 3-m-Zelle), wird viermal pro Sturmsekunde für ein kleines Gebiet um den Fuß geschrieben und zeilenweise hochgeladen, nimmt nur zu und kostet pro Splat weiter einen Texelzugriff. Die ganze Spur bleibt gespeichert, so weit der Tornado auch zieht (in Blöcken von 64 × 64 Zellen in IndexedDB); „Reset Environment“ heilt sie mit seiner Welle und setzt den Tornado sofort an seinen Anfang zurück (was er von dort aus neu verwüstet, bleibt). Ausgeschaltet steht die Superzelle still und kostet nichts, ihre Spur bleibt sichtbar. Auf der Messseite setzt `splatBench.storm(t)` die Sturmzeit (und legt den Schaden bis dahin), `splatBench.stormState(x,y)` liest den Schaden einer Stelle (`node tests/storm-track.mjs`).

Das Geländeraster in der Ferne wird beim Weiterfahren nicht mehr ganz neu berechnet, sondern nur der neue Randstreifen (rund 7 statt 37 ms alle 96 m).

### Nadelbäume

Fichten, Tannen, Hemlocktannen, Sicheltannen, Zypressen und die Nadelbäume des Yosemite-Tals baut `src/conifers.js` so, wie sie wachsen: ein sich verjüngender Stamm mit Borke und toten Aststümpfen, darüber Astquirle. Fichtenäste hängen durch und schwingen an der Spitze auf, Tannenäste liegen in flachen Platten, Zypressenäste stehen steil am Stamm. Jeder Ast trägt Seitenzweige, im Nahbereich (bis etwa 42 m) mit einzelnen Nadeltrieben, im Mittelbereich (bis etwa 175 m) mit weichen Zweigfächern, in der Ferne als wenige weiche Massen. Die Farbe läuft von dunklem Blaugrün innen zu hellerem Grün an den Spitzen, Unterseiten sind dunkler, innen hängen einige braune Nadeln; der Wipfel ist ein Leittrieb mit kurzen Zweigen. Im Hochland stehen fünf Fichten, drei alte breite Fichten (eine mit dürrem Wipfel), drei Tannen, drei verwitterte Bäume (windgeformt, abgebrochen), drei Jungbäume, drei tote Stämme und zwei liegende Stämme; je Baum variieren Höhe, Drehung und Farbton. Liegende Stämme liegen quer zum Hang und sind auf ganzer Länge ein Hindernis.

Jeder Splat eines solchen Baums trägt eine Marke, ob auf ihm Schnee liegen bleibt (Astoberseiten) oder nicht (Unterseiten, Holz, hängende Zweige). Bei Schneefall färbt der Shader nur die markierten Oberseiten; der eigene Schnee der Hochlandbäume liegt in unregelmäßigen Flecken auf den Ästen, auf breiten unteren mehr.

## Topografie

Das Meer liegt auf Höhe 0, und hinter dem Strand liegt kein Land darunter. Das hügelige Gelände ist landeinwärts gekippt (rund 1,2 % Anstieg), und seine Senken füllen sich zu Ebenen, die mit 0,55 % zur Küste abfallen: Jedes Tal entwässert zum Meer. An der Küste liegen Ebenen und flache Hügel, dahinter Hügelland um 50 m, im Hinterland Bergzüge bis über 250 m. Das vermessene Yosemite Valley und seine Zufahrt steigen mit dem Land. Straßen laufen mit einer Ausrundung von 40 m in jede Einmündung. `node tests/topography.mjs` prüft das.

## Gewässer

Im Süden der Welt liegt ein Flusstal mit See und Mündung, im Hochland ein Bergsee (`src/waters.js`, `src/riverscape.js`, `src/water-surface.js`, `src/bank-life.js`, `src/bridges.js`, `src/bridge-works.js`, `src/suspension-bridge.js`, `src/water-map.js`). Alle Gewässer sind beim Laden einmal gebaute Splats; der Shader bewegt und färbt nur, pro Bild kommt nichts dazu.

| Gewässer | Lage (x/y) | Was es ist |
| --- | --- | --- |
| Ría del Bermejo | 300…714 / −1398…−1022 | Mündungsbucht hinter dem Küstenrücken, auf Meereshöhe, mit Sandbänken und einer 3 bis 4 m tiefen Rinne; die Einfahrt vom Meer liegt bei y −1296…−1156, zwischen Hafen und Steilküste |
| Río Bermejo | −372/−1161 → 286/−1171 | schiffbarer Unterlauf, 850 m vom See bis zur Ría, 25 bis 44 m breit, Rinne mindestens 1,9 m tief, fällt gleichmäßig von 5,0 auf 0 m (0,6 %); Mäander mit Prallhang außen und Kiesbank innen, die Isla del Sauce teilt ihn in zwei Arme |
| Lago Espejo | −722…−372 / −1298…−1031 | See auf 5,0 m, 353 m lang, bis 7,2 m tief; Buchten, Landzunge, Isla de los Alisos und Islote del Cormorán, Schilfgürtel, Seerosenbucht, Playa de Grava |
| Arroyo del Salto | −1385/−1352 → −694/−1272 | Bach von der Quelle am Hang (32,2 m) über eine Kaskade, den Salto del Cerro (3,6 m freier Fall in ein Tosbecken) und die Ebene durch einen Pass in den See; nicht schiffbar, zwei Furten |
| Laguna de las Nieves | −2128…−2032 / 1306…1392 | Karsee im verschneiten Hochland auf 17,1 m, klares Wasser, bis 4,2 m tief, Fels- und Kiesufer |

**Wasser fließt nicht bergauf.** `waters.js` schneidet Bett, Ufer und Aue in das Gelände (`watersRelief` in `naturalElevation`) und blendet sie über 30 bis 78 m in die Hänge aus. Der Spiegel jedes Laufs steht als Höhenangabe an seinen Stützpunkten und fällt dazwischen gleichmäßig; die Seen sind eben. Die Quellstrecke des Bachs folgt der Falllinie des Hangs, der Fall liegt an einer Geländestufe. Wege schütten kein Wasser zu und graben kein Ufer unter den Spiegel (`watersDry`, `watersBank`). Der Test `tests/waters.mjs` prüft das in Abständen von 1 bis 2 m: Spiegel und gezeichnete Fläche steigen flussab nie, das Bett liegt unter dem Spiegel, kein trockener Talboden liegt tiefer als das Bett oder ohne Ufer davor unter dem Spiegel, Seen sind eben und bis auf Zu- und Abfluss geschlossen, der Bach mündet auf Seehöhe.

**Wasserfläche.** Flache Trägersplats im 6-m-Raster (Ebene 13, eigene Stufe `water` des Renderers) decken die Gewässer; jeder Träger zeichnet genau sein Rasterfeld, sodass kein Pixel doppelt belegt wird. Der Shader `waterPixel` rechnet jedes Pixel aus zwei Karten (Spiegel, Tiefe, Strömung; Horizontlinie der Ufer, Weißwasser, Art des Wassers). Die Spiegelhöhen liegen als 32-Bit-Gleitkommatextur vor (`OES_texture_float_linear`; ohne diese Erweiterung als Halbgleitkomma, dann zeigt ein fallender Bach feine Stufen):

- Windwellen in fünf Zügen mit wandernden Böen, die mit der Entfernung zu Rauigkeit verschwimmen; im Fluss Strömungsstreifen, die flussab ziehen; Regenringe im Gewitter.
- Spiegelung des Himmels mit ziehenden Wolken und der Ufer, Bäume und Brücken über ihre Horizontlinie (neun Schritte entlang des gespiegelten Sehstrahls); Sonnenglitzern, nachts Mondlicht und die Lampen von Steg und Brücke.
- Farbe nach Tiefe: im Flachen scheint der nasse Grund durch, tiefer nimmt das Wasser die Farbe seiner Art an (See, Bach, Fluss, Mündung über Sand, Bergsee).
- Weißwasser als zerrissene Streifen über Schwellen, in Stromschnellen und als Kielwasser hinter Pfeilern, Pfählen und Blöcken, die in der Strömung stehen; am Fall hört die Fläche auf, dort stehen eigene Splats (Schleier, Rinnsale, Gischt, Schaum).
- Eisrand an stillen Ufern, sobald Schnee liegt.

Jenseits von 550 m zeichnet die Engine kein Land und damit auch kein Binnenwasser; die Wasserfläche blendet zwischen 525 und 548 m aus.

**Ufer und Leben** (`bank-life.js`): Schilf, Rohrkolben und Seggen im Schlamm, Seerosen in der stillen Bucht, Weiden, Erlen und Pappeln an Unterlauf und See, eine Pappelreihe am Camino de la Ribera, Weidengebüsch, Treibholz, Kies und Blöcke im Bach, Dünengras und Palmen an der Ría, Fichten am Fall. Die kleinen Pflanzen knicken unter dem Auto wie die übrige Flora.

**Brücken, Stege, Furten** (`bridges.js`, `bridge-works.js`):

| Bauwerk | Lage | Maße |
| --- | --- | --- |
| Puente de la Ría | x 612, y −975…−1475 | Hängebrücke der Carretera del Puente über die Ría, siehe unten |
| Puente Viejo | x 5, y −1228…−1174 | Steinbogenbrücke des Camino de la Ribera über den Río Bermejo: drei Segmentbögen, 54 m, Fahrbahn 4,6 m; lichte Höhe 3,9 m (Seitenbögen) und 4,25 m (Mittelbogen) |
| Embarcadero del Lago | −565/−1022 → −570/−1063 | Holzsteg mit Bootshaus, Laternen, Pollern und Ruderbooten; daneben die gepflasterte Slipanlage am Ende des Camino del Lago |
| Rampa del Río | −30/−1161 | Slipanlage mit Anlegesteg am Unterlauf |
| Muelle de la Laguna | −2030/1358 → −2044/1362 | Steg am Bergsee, am Ende der Senda de la Laguna |
| Vado del Collado, Vado del Llano | −766/−1296, −1164/−1283 | Furten der Senda del Arroyo, rund 0,2 m tief, mit Pflaster, Trittsteinen und Pfählen |

Neue Wege: Carretera del Puente (zweispurig, von der Küstenstraße über die Brücke zum Mirador), Camino de la Ribera (Schotter, am Südufer der Ría und des Flusses entlang über den Puente Viejo zur Carretera de las Piedras), Rampa del Río, Camino del Lago, Senda del Arroyo (um den See, durch beide Furten zum Fall), Senda de la Laguna, Senda del Pinar (in den Kiefernwald im Südwesten, den die Karte jetzt zeigt).

**Schnittstelle für Boot und Physik:**

- `inlandWater(x,y,boden?)` → `null` oder `{level,depth,flow:[vx,vy]}` (Spiegelhöhe, Tiefe, Strömung in m/s); auch als `route.inlandWater`. Wasser steht nur, wo es gezeichnet wird.
- `inlandLevel(x,y)` → Spiegelhöhe oder `null`; in `route.waters` eingetragen (Liste von Funktionen `(x,y)=>Spiegel|null`).
- `route.waterSolids` (Liste `{x,y,r,bottom?,top?}`) und `route.waterSolid(x,y,r,z)`: Pfeiler, Pfähle, Blöcke, Steinbögen; dieselben Kreise stehen in `route.obstacles`.
- `route.decks.height(x,y)` und `route.roadHeight(x,y)`: Fahrbahnhöhe auf Brücken und Stegen; das Auto fährt darauf, sofern es nicht darunter ist.
- Das Auto watet (`route.wading`): im Flachen bremst das Wasser und die Räder werfen Gischt; tiefer als 0,78 m wird es auf das Ufer zurückgesetzt, von dem es kam („Vehicle recovered from the water“). Mit dem Boot (ein Auto mit `afloat`) entfällt das Zurücksetzen.
- Meteoriten schlagen nicht in Wasser ein, das tiefer als 0,3 m ist; Spuren, Krater und die Heilungswelle wirken an Ufern und in Furten wie überall.

Der Tornado zieht weiter in seinen alten Grenzen (`stormSouth`, `stormWest` in `src/storm-track.js`); seine Bahn kreuzt dabei den Bergsee, die Nordostbucht des Sees und den Fluss.

Karte und Reise: Minimap und Weltkarte zeigen Seen, Fluss, Bach, Brücken und Furten (`water-map.js`); neue Reiseziele sind **Lago Espejo** und **Puente de la Ría**, dazu sieben Fotostandorte (`#lago-espejo`, `#puente-de-la-ria`, `#puente-de-la-ria-noche`, `#ria-del-bermejo`, `#puente-viejo`, `#salto-del-cerro`, `#laguna-de-las-nieves`). Die Karte reicht dafür weiter nach Süden (bis y −1670).

Messseite: `splatBench.waterLevel(x,y)`, `splatBench.waterStats()` (Splatzahlen und Bauzeit). Tests: `node tests/waters.mjs`, `node tests/suspension-bridge.mjs`.

### Puente de la Ría

Die Hängebrücke (`src/suspension-bridge.js`) trägt die Carretera del Puente über die Ría: 500 m lang, Hauptspannweite 300 m, Seitenfelder je 100 m, Fahrbahn 10,8 m hoch an den Enden und 16,6 m in der Mitte, lichte Höhe 13,0 m in Feldmitte und mindestens 11,6 m zwischen den Pfeilern. Zwei genietete Stahltürme (62,6 m über dem Wasser) mit Querriegeln, Kreuzverbänden und roten Flugwarnlichtern, zwei Tragkabel mit Hängerpaaren alle 7,5 m und einer Lichterkette, ein 2,6 m hoher Versteifungsträger, Fahrbahn mit Gehwegen, Geländern und Laternen, Betonpfeiler mit Fenderpfählen, Ankerblöcke und Flügelmauern an beiden Enden.

Aus der Ferne steht eine grobe Kopie der Brücke auf einer eigenen Ebene (14, Material `landmarkFar`): Sie blendet zwischen 430 und 520 m ein, bevor die Engine bei 550 m alles Übrige abschneidet, und zwischen 1280 und 1600 m aus. Türme, Pfeiler, Ankerblöcke und Geländerpfosten sind Hindernisse für Auto und Boot. Ein Meteorit oder der Tornado bringt die Brücke als Ganzes zum Einsturz (gruppierte `route.rainShelters`), danach trägt die Fahrbahn nicht mehr und der Verkehr hält davor; die Heilungswelle stellt sie wieder her. Sechs Autos pendeln über die Brücke und wenden an beiden Enden.

## Fahrbahn

Der Rundkurs und seine Verbindungsstraßen haben ein eigenes Höhenprofil. An Kuppen und in Senken ändert sich die Steigung allmählich. Fahrbahnbelag, Markierungen und Radaufstandspunkte verwenden dieselbe Höhe und Querneigung. An Einmündungen laufen die Randlinien bis an die gemeinsame Asphaltfläche. [Wüstenanstieg](http://127.0.0.1:8173/#wuestenanstieg) · [Waldkreuzung](http://127.0.0.1:8173/#waldkreuzung)

## Tunnel View

Auf der Weltkarte führt **Tunnel View** zur Tunnelausfahrt im Yosemite Valley. Bei der Schnellreise bleibt die gewählte Fahrkamera aktiv. Die gesonderten Fotostandorte öffnen die gerahmte Aussicht durch das Portal und den Blick vom Parkplatz. [Fahrt zum Tunnel](http://127.0.0.1:8173/#tunnel-view) · [Gerahmte Aussicht](http://127.0.0.1:8173/#tunnel-panorama) · [Talpanorama](http://127.0.0.1:8173/#yosemite-panorama)

Vom Rundkurs führt eine rund 1,31 km lange Zufahrt zur vermessenen Wawona Road. Die Tunnelachse, die Kurven am Portal und beide Parkplatzzufahrten folgen NPS- und USGS-Daten. Die spielbare Straße endet rund 38 m hinter dem Ostportal. [Straßendaten](references/yosemite/strassen.md) · [Straßenende im Spiel](http://127.0.0.1:8173/#wawona-strassenende)

Beide Portale haben eine Stirnmauer aus Granitquadern mit Bogensteinen und der Inschrift „WAWONA TUNNEL“. Der Parkplatz hat Asphalt mit Stellplätzen, Bordsteine, eine Bruchsteinmauer, eine Infotafel, ein Parkschild, bärensichere Abfalltonnen und zwei geparkte Autos. Im Wald stehen neben Tannen und Kiefern auch Flusszedern, tote Bäume, umgestürzte Stämme und Baumstümpfe.

Die Zufahrt führt durch niedrige, frei modellierte Granitrücken. Im inneren Tal bestimmen USGS-LiDAR von 2019 die großen Geländeformen und ESA WorldCover und Sentinel-2 die Verteilung von Wald und Lichtungen. Die Entfernungen sind für die Fahrwelt komprimiert. [Geländedaten](references/yosemite/lidar.md) · [Vegetationsdaten](references/yosemite/vegetation.md)

## Wetter und Tageszeit

Die vier Tasten **Sun & clouds**, **Thunderstorm**, **Night** und **Snow** schalten am aktuellen Standort zwischen Sonne mit ziehenden Wolken und einzelnen Regenschauern, Gewitter mit Starkregen, Nacht und Schneefall.

**Regenschauer** (`src/showers.js`, `node tests/showers.mjs`). Bei **Sun & clouds** und nachts ziehen sechs Schauer von 270 bis 500 m Durchmesser über die Welt, in derselben Richtung und mit demselben Tempo wie die Wolken über ihnen (`cumulusWind`, knapp 3 m/s aus Westsüdwest). Sie sitzen fest im Wolkenfeld und wiederholen sich wie dieses alle 2,64 km; wo sie stehen, ist allein eine Funktion der Shader-Zeit, also bei jedem Neuladen, auf der Messseite und in den Tests gleich. Von fast überall ist einer in der Ferne zu sehen, und man fährt alle paar Minuten durch einen. Ein neues Spiel beginnt in der Sonne; der erste Schauer steht 800 m westsüdwestlich von Puerto Sol und überquert die Stadt nach gut dreieinhalb Minuten.

- *Von außen:* Über dem Schauer sinken die Kumuluswolken, werden breiter, dichter und unten dunkel, ihre hohen Türme bleiben in der Sonne. Darunter hängen graue, schräg nachschleppende Regenschleier bis zum Boden, ringsum scheint die Sonne. Die Wolken werden nur im Shader verändert; die Schleier sind 1.700 feste Himmelssplats, einmal beim Start gebaut, die mit dem Wolkenfeld ziehen und nur gezeichnet werden, solange es Schauer gibt.
- *Darin:* Um die Kamera fällt der Regen des Gewitters (dieselben Splats), aber jeder Tropfen nur dort, wo die Schauerkarte Regen meldet, und schräg mit dem Wolkenwind. Die Wolkendecke nimmt den Sonnenanteil des Lichts (das Himmelslicht bleibt), Schlagschatten werden weich und verschwinden, die Sonnenscheibe ist verdeckt, der Himmel über der Kamera grau; der Dunst im Composite legt einen grauen Regenschleier vor alles, was hinter Regen liegt (vier Proben je Sehstrahl). Die Lichtstrahlen kennen die Decke ebenfalls (`cloudLight` in `src/godrays.js`): Unter dem Schauer ist die Luft dunkel, daneben fallen die Strahlen weiter durch die Wolkenlücken. Alles blendet beim Hinein- und Hinausfahren weich über, weil die Karte weiche, unregelmäßige Ränder hat.
- *Nasser Boden:* Die Nässe ist örtlich. Unter dem Regen ist der Boden nass, dahinter bleibt entlang der Zugbahn eine Spur, die wie die Straßen nach einem Gewitter trocknet (Zeitkonstante 150 s) und nach etwa sieben Minuten, 1,2 km hinter dem Schauer, fleckig ausläuft. Auf der Spur glänzt der Asphalt, spiegelt Himmel und Sonne und trägt Pfützen; Erde und Sand sind dunkel, bis sie fast trocken sind, sodass die Spur von oben als Streifen quer durchs Land zu sehen ist. Bei tiefer Sonne im Westen liegt die Spur im Gegenlicht.
- *Regenbogen:* Steht die Sonne tiefer als 42° und liegt Regen in der Sonne gegenüber, erscheint 42° um den Gegenpunkt der Sonne ein zarter Bogen, nur vor dem Regen: 576 kleine Himmelssplats in sechs Farben, die der Shader auf den Gegenpunkt dreht und nach dem Regen auf ihrem Sehstrahl einblendet.
- *Zusammenspiel:* Bei Gewitter und Schnee gibt es keine Schauer (es regnet oder schneit überall). Nachts sind sie nur als Regen im Scheinwerferlicht und als nasse Straße zu sehen. Die Superzelle bleibt unabhängig, der Windpfeil der Windrose unverändert; nach einem Gewitter trocknen die Straßen wie bisher, die Schauer kommen dazu.

Die ganze Wetterlage steckt in einer Karte von 256 × 256 Texeln (10 m je Texel; r Regen, g Nässe mit Trockenspur, b Wolkendecke), die beim Start einmal gebacken wird (unter 0,1 s) und im mitziehenden Koordinatensystem des Wolkenfelds nie wieder geändert werden muss: Weil die Schauer geradeaus ziehen, ist die Zeit seit dem Regen an einem Ort nur eine Strecke auf der Karte, die Trockenspur also fest eingebacken. Pro Bild kommen keine Splats und keine Uploads dazu; ein Splat liest die Karte ein- bis zweimal (Schatten der Decke in Sonnenrichtung, am Boden zusätzlich Regen und Nässe). `renderer.settings.showers=false` schaltet die Schauer ab; dann wird nichts davon gezeichnet oder gelesen, und das Bild ist dasselbe wie vor Version 365.

Die Taste **Supercell** daneben schaltet die Superzelle mit dem Tornado über dem Llano del Tornado ein und aus, unabhängig vom Wetter: Sie lässt sich mit Tag, Abend, Nacht, Gewitter und Schnee kombinieren und zeigt ihren Zustand wie die Wettertasten. Ein neues Spiel startet ohne sie, denn sie beherrscht von weiten Teilen der Welt aus den Himmel. Ausgeschaltet kostet sie nichts: Kein Splat des Sturms wird gezeichnet, Himmel, Land, Dunst und Sonnenschatten bleiben unverdunkelt, kein Wind schiebt das Auto, und der Tornado zieht nicht weiter; seine Spur bleibt. Schnellreise zum Reiseziel Llano del Tornado und die Fotoplätze `#tornado` und `#tornado-noche` schalten sie ein. Der Schalter wird wie das Wetter nicht gespeichert. Auf der Messseite schaltet `splatBench.supercell(true)` sie ein (`renderer.settings.supercell`).

Bei Schneefall wird das Licht unter einem hellen, geschlossenen Himmel weich, und taumelnde Flocken sinken langsam herab. Die Landschaft verschneit dabei nach und nach: Zuerst liegt Schnee fleckig auf flachen, nach oben weisenden Flächen, nach etwa zweieinhalb Minuten ist alles bedeckt. Nadelbäume tragen Schnee auf der Oberseite ihrer Äste, nicht darunter; andere Kronen auf einem Teil ihrer Büschel, die Straßen bleiben grauer Matsch, Wasser, Glas und Lampen bleiben frei. Nach dem Umschalten taut der Schnee in etwa anderthalb Minuten ab. Die Schneedecke ist reine Färbung der vorhandenen Splats im Shader; die Flocken nutzen die Splats des Regens. Ein neues Spiel startet bei Tageslicht. Bei Schnellreise und Kamerawahl bleibt die Wetterauswahl erhalten. Die erste Eingabe aktiviert den Ton für den Donner.

Licht und Farbe folgen der Tageszeit (`src/lighting.js`, `src/engine/post.js`, `node tests/lighting.mjs`): Jeder Splat wird nach seiner Normale von Sonne, Himmel und Bodenreflex beleuchtet (das in die Generatorfarben eingebackene Licht wird an Wänden herausgerechnet), Laub leuchtet im Gegenlicht. Mit dem Sonnenregler im F2-Fenster (bis −4°) werden Morgen und Abend golden, die Dämmerung rot und violett; Himmel, Wolken und Sonnenfarbe ziehen mit. Ferne Hänge staffeln sich im Dunst, der zur Sonne hin warm und abseits bläulich ist, mit der Höhe dünner wird und bei Gewitter und Schnee dichter ist. Das Bild entsteht in Halbfloat, Lampen, Sonne, Blitz und Meteorfeuer strahlen über Weiß hinaus und überstrahlen weich (Bloom in halber Auflösung), danach folgen eine filmische Kurve und ein dezentes Grading. Bei Regen und noch einige Minuten danach sind die Straßen dunkler und spiegeln Himmel, Sonne und nachts die Lampen als Streifen; fleckweise stehen Pfützen (im Gewitter überall, bei Sonne unter den Regenschauern und auf ihrer Spur, `groundWet` im Shader). Der Schalter „Realistic light, haze and tone curve“ im F2-Fenster zeigt den Vergleich zum alten Bild.
Sonnenstrahlen entstehen aus dem, was wirklich zwischen Sonne und Luft steht: Ein Nachbearbeitungsdurchgang in halber Auflösung tastet jeden Sehstrahl in 20 Schritten durch die Luft ab und prüft je Schritt mit 7 Bildschirmproben, ob Kronen, Stämme, Mauern, Felswände oder Staub die Sonne verdecken; Wolkenlücken und Tafelberge kommen aus eigenen Schattenkarten, alles Übrige aus den Sonnenkarten und dem Geländehorizont der Schatten (`sunVisibility(world)` in `src/godrays.js` multipliziert Wolken, Tafelberge, Horizont und Splat-Schattenkarte). Mit dem Dunst des Lichtmodells teilen sich beide die Arbeit: Der beleuchtete Anteil des Sehstrahls (r/g der Strahlentextur) ist das `sunlitSight` des Dunstes, Luft im Schatten streut also nur noch das Himmelslicht, und die Strahlen fügen darüber nur das vorwärts gestreute Licht jenseits des gleichmäßigen Anteils hinzu, den der Dunst schon enthält. So zählt kein Licht doppelt, und alles liegt vor Bloom und Tonwertkurve. Am stärksten sind die Strahlen bei tiefer Sonne im Gegenlicht. Wüstenstaub, feuchte Wälder und Seeluft streuen verschieden, aufgewirbelter Staub leuchtet im Gegenlicht, im Gewitter fällt Licht nur durch Lücken, bei Schnee bleibt ein kaltes Glimmen und nachts ein schwacher Mondschein (Stärke 0,04). `renderer.settings.godrays` (auf der Messseite `splatBench.godrays(false)`) schaltet sie ab; dann hängen wieder die alten Lichtschacht-Splats unter den Wolken (`src/engine/godrays.js`, `src/godrays.js`, `node tests/godrays.mjs`).

## Debugoverlay

Mit **F2** lassen sich Transparenz, Splat-Größe, Himmelsrichtung und Höhe der Sonne während der Fahrt verstellen. **Quality** wählt zwischen *Hoch* (Standard, der volle Look) und *Mittel* (nahe Schattenkarte 1024² statt 2048², keine Umgebungsverdeckung, Lichtstrahlen mit 10 statt 20 Schritten; etwa 0,6 bis 1,3 ms schneller), die Wahl bleibt gespeichert (`settings.quality`, `render.js` `qualityLevels`, in der Messseite `splatBench.quality('mittel')`). **Reset to defaults** stellt 0 % Transparenz und 70 % Größe wieder her. „Submitted to GPU“ zählt die Kandidaten aus sichtbaren Kacheln. „In view“ ist eine asynchron gelesene GPU-Stichprobe vor dem Tiefentest, sofern Gleitkomma-Farbpuffer verfügbar sind. Der Weltzähler umfasst instanzierte Baum- und Fahrzeugsplats sowie die möglichen Halme und Bodendetails der geladenen Kacheln.

„CPU · scene submission“ misst die Zeit im JavaScript-Aufruf für Kachelauswahl, Uploads und Zeichenbefehle. „GPU · render time“ misst die Zeichenpässe mit einer GPU-Zeitabfrage, sofern der Treiber sie unterstützt. Die Framezeit umfasst auch Simulation, Browser und Wartezeiten.

## Screenshots für Feedback

Die Anzeige links oben nennt die Spielerkoordinaten in Metern sowie Blickrichtung und Neigung der aktiven Kamera. Norden liegt bei 0°, Osten bei 90°.

Die **Windrose** rechts oben unter der Wetterleiste dreht sich mit der Kamera: Ihr N zeigt immer zum Weltnorden (+y, Osten ist +x), die orange Marke oben steht für die Blickrichtung. In der Mitte stehen die Blickrichtung in Grad und als 16-teilige Himmelsrichtung (bei 111,9° also „112° ESE“, die Statuszeile rundet auf acht Richtungen). Der kleine blaugrüne Pfeil zeigt, wohin der Wind weht: bei Sonne und nachts der Wind, der die Wolken zieht (`cumulusWind`, aus Westsüdwest), bei Gewitter die Schräge des Regens (aus Westnordwest), bei Schnee die Drift der Flocken; im Umkreis von 60 m um den Tornado (Superzelle an) färbt er sich gelb und zeigt dessen Wirbel (`tornadoWind`). Pro Frame setzt das Spiel nur eine CSS-Variable für die Drehung, der Text ändert sich nur mit dem gerundeten Wert (`src/compass.js`). Die Rose ist HTML-Oberfläche und erscheint nicht im Screenshot, der nur das Spielbild aufnimmt. **Screenshot** speichert das gerenderte Bild mit diesen Angaben, Kameraposition, Sichtfeld und Splat-Einstellungen als PNG. Der Name folgt dem Muster `splatdrive-v<Versionsnummer>-….png`. Das Spiel zeigt den kopierten Pfad unter `/tmp` an. Das Bild liegt unter demselben Namen auch in `screenshots/`.

Bei direkt geöffneter Offline-Datei versucht das Spiel zuerst den lokalen Screenshot-Dienst auf Port 8173. Unterstützt der Browser Schreibzugriff auf ausgewählte Ordner, lassen sich alternativ `/tmp` und der Projektordner `screenshots` einmal für die laufende Seite auswählen. Bei gesperrter Zwischenablage kann der angezeigte Pfad manuell kopiert werden.

## Fahrverhalten prüfen

Mit Node.js 22 oder neuer lässt sich der Regressionstest lokal ausführen.

```bash
node tests/vehicle-model.mjs
node tests/offroad.mjs
node --experimental-default-type=module tests/world.mjs
```

## Bildvergleich und Messlauf

Die [Messseite](http://127.0.0.1:8173/src/bench.html) rendert 106 feste Stationen auf der echten Grafikkarte. Eine Station besteht aus Standort, Kamera, Wetter und Zeitpunkt. Wolken, Verkehr und Shader-Zeit stehen dabei still, sodass derselbe Stand immer dieselben Bilder liefert.

**Bildvergleich.** Jede Änderung am Renderer wird gegen die Bilder des Stands davor geprüft:

```bash
npm install
node tools/bench/run.mjs --images --out /tmp/vorher     # vor der Änderung
node tools/bench/run.mjs --images --out /tmp/nachher    # nach der Änderung
python3 tools/bench/compare.py /tmp/vorher /tmp/nachher
node tools/bench/run.mjs --images --fallback            # Rauchtest ohne Gleitkomma-Farbpuffer
```

`--images` rendert jede Station einmal und misst keine Zeit; der Lauf dauert etwa eine Minute. `compare.py` meldet je Station die größte Abweichung, den Anteil der Pixel über der Schwelle und die mittlere Abweichung. Die Grenzen stehen in `tools/bench/tolerance.json` (höchstens 0,05 % der Pixel dürfen um mehr als 8 Stufen abweichen). Liegt eine Station darüber, endet der Vergleich mit Fehler.

**Zeitmessung.** Ohne `--images` misst der Lauf zusätzlich die GPU-Zeit je Durchgang und schreibt sie nach `results.json`. Die Zeiten sind nur aussagekräftig, wenn der Rechner sonst nichts tut. Der Lauf wartet deshalb je Sperrdatei höchstens zwei Minuten auf `/tmp/rechnerlast.gate` und `/tmp/rechnerlast.lock` (andere schwere Aufträge können sie mit `flock -s` geteilt halten) und bricht nach vier Minuten ab, falls er hängt.

```bash
node tools/bench/run.mjs                 # alle Stationen mit Zeiten, Ergebnis unter /tmp/splat-bench/
node tools/bench/run.mjs --only puerto-sol-nord-0-day-0
node tools/bench/run.mjs --headless --images --out DIR   # ohne Fenster, nur Anfragen an 127.0.0.1
```

`--headless` startet Chrome ohne Fenster, aber auf der Grafikkarte; die GPU-Zeitmessung (`EXT_disjoint_timer_query_webgl2`) funktioniert dort ebenso. Der Lauf beginnt auf `about:blank` und blockiert jede Anfrage, die nicht an 127.0.0.1 geht. Für die Bildzeit beim Fahren gibt es auf der Messseite `splatBench.sweep(id,{speed,frames})`: Das Auto einer Station rollt geradeaus, die Verfolgerkamera fährt mit, und die Seite meldet die Zeit je Bild bis einschließlich des Wartens auf die GPU (mit `--disable-gpu-vsync --disable-frame-rate-limit`; die Abstände der Animationsbilder allein können der GPU vorauslaufen), die CPU-Zeit je Bild und die gemessenen GPU-Zeiten. Bei stehender Kamera fallen Arbeiten weg, die nur beim Fahren anfallen (etwa das Neuzeichnen der Lichtkarten).

**Regenschauer auf der Messseite.** Die festen Stationen behalten ihr Schönwetter ohne Schauer, damit ihre Bilder vergleichbar bleiben; `splatBench.showers(true)` schaltet die Schauer für die folgenden Aufnahmen ein. `splatBench.showerTime(x,y)` nennt die Shader-Zeit, zu der der nächste Schauer einen Ort überquert (`{enter,leave,middle}` in Sekunden): `look(…,seconds)` mit `middle` steht im Regen, mit `leave+30` auf der nassen Straße kurz danach, mit `enter-60` kurz davor (der Schauer kommt aus Westsüdwest). `splatBench.showerCells(seconds,x,y)` liefert die Mittelpunkte und Radien aller Schauer zu einer Zeit, `splatBench.showerAt(x,y,seconds)` Regen, Nässe und Wolkendecke an einem Ort.

### Messergebnis vom 6. Dezember 2026

Verglichen wurde der Stand vor den Optimierungen (v198) mit v210 bei 1500 × 700 Pixeln. Die Gesamtzeit ist der Median aus sieben Bildern je Station, die Zeiten je Durchgang stammen vom schnellsten Bild. Der Rechner war dabei nicht ganz frei (Last 2,7 bis 6,3 von 16 Kernen).

| | v198 | v210 |
|---|---|---|
| GPU-Zeit im Mittel über 106 Stationen | 9,76 ms | 7,48 ms |
| Langsamste Station (`baumstaemme`) | 18,55 ms | 13,28 ms |
| Referenztiefe im Mittel | 2,59 ms | 1,18 ms |
| Akkumulation im Mittel | 3,90 ms | 3,41 ms |

Im Median sind es 23,4 % weniger GPU-Zeit; jede Station ist schneller geworden, je nach Station um 1 bis 33 %. Der Gewinn stammt aus drei Schritten zusammen (Tiefenpässe zeichnen nur den deckenden Kern, eigene Shaderprogramme je Durchgang und Splat-Art, Tiefenpässe ohne Farbberechnung); einzeln sind sie nicht gemessen.

Ein dritter Lauf mit einem Sechzehntel der Pixel (375 × 175) brauchte im Mittel noch 4,85 ms. Rund zwei Drittel der GPU-Zeit hängen also an der Zahl der Splats und nicht an der Bildfläche: die Referenztiefe fast ganz (1,15 ms), die Akkumulation zu drei Vierteln (2,58 ms).

### Nur noch übergeben, was sichtbar sein kann

Seit v217 wählt der Renderer vor dem Zeichnen aus, statt ganze Gruppen und Kacheln an die GPU zu geben und den Shader verwerfen zu lassen. Der Shader ist dabei unverändert; es fehlen nur Splats, die er ohnehin verworfen hätte.

- **Bäume, Unterholz und Fassaden:** jede Instanz einzeln nach Sichtkegel und eigener Detailstufe.
- **Kies und Bodenbewuchs:** jede der 64 Zellen einer Kachel nach Sichtkegel und Ausblenddistanz.
- **Felsen:** Blöcke von 16 Flächen nach Sichtkegel; die feinen Splitter nur für Blöcke näher als 68 m.

Gezählt wurde mit `splatBench.census(id)` auf der Messseite, das übergebene und sichtbare Splats je Art liefert:

| Station | übergeben in v210 | übergeben jetzt | davon sichtbar |
|---|---|---|---|
| `baumstaemme` | 5,28 Mio. | 3,17 Mio. | 2,43 Mio. |
| `puerto-sol-nord` | 3,62 Mio. | 2,12 Mio. | 1,55 Mio. |
| `tunnel-view` | 2,44 Mio. | 1,68 Mio. | 1,61 Mio. |

Die Zahl sichtbarer Splats ist je Art exakt gleich geblieben. Die Werte „übergeben jetzt“ sind aus den Zählungen der einzelnen Schritte zusammengerechnet. Eine Zeitmessung dieser Schritte steht aus.

## Engine

`src/engine/` enthält die Teile des Renderers, die nichts von Splatdrive wissen. Das Spiel importiert die Engine, nie umgekehrt; `tests/engine-imports.mjs` prüft das.

| Modul | Aufgabe |
|---|---|
| `splat-shader.js` | Shaderkern: Splat platzieren, verwerfen, Kovarianz projizieren, Gauß-Verlauf je Durchgang ausgeben. Inhalte hängen GLSL an festen Punkten ein. |
| `shader-family.js` | Aus einer Shaderquelle entstehen spezialisierte Programme je Durchgang und Splat-Art. |
| `pipeline.js` | Zeichenablauf als Liste von Durchgängen, Referenztiefe, Akkumulation, Composite, Fallback, GPU-Zeit und Splat-Zähler. |
| `godrays.js` | Lichtstrahlen: Luft entlang jedes Sehstrahls abtasten, Sonnensicht aus der Bildtiefe und dem `sunVisibility(world)` des Inhalts, tiefengewichtet weichzeichnen und im Composite addieren. |
| `splat-store.js` | GPU-Speicher für Splats und Hilfsdaten mit Seitenumbruch. |
| `cells.js` | Gestreamter Zellring um die Kamera und Zellgruppen mit Hüllkugel. |
| `renderer.js` | Fassade: Kontext, Speicher, Programme und Zeichenablauf in einem Objekt (`makeSplatRenderer`). |
| `standard.js` | Standard-Bausteine für Inhalte ohne eigenes GLSL: gespeicherte Splats, bewegte Gruppen, Sonnenlicht, Punkt- und Spotlichter, Nebel. |
| `groups.js` | Bewegte Splat-Gruppen: Posentabelle „Gruppe N hat Pose M“, beliebig viele Gruppen je Vorlage. |
| `materials.js` | Materialien mit Namen: Die Engine vergibt die Nummern und liefert dem Shader benannte Konstanten (`M_<name>`). |
| `lights.js` | Allgemeine Lichtliste (Punkt- und Spotlichter), höchstens acht je Bild, Auswahl nach Nähe. |
| `splat-format.js` | Datensatz eines Splats im GPU-Speicher und Umrechnung aus erzeugten Splats. |
| `morph.js` | Verwandlungen: mehrere Formen derselben Splats, automatische Paarung, Schwarmform, Welle, Zustand einer Kette von Überblendungen und das GLSL dazu (siehe [Verwandlungen](#verwandlungen)). |
| `instances.js` | Instanz-Datensatz und Wahl der Detailstufe. |
| `shadow-casters.js` | Rangfolge vereinfachter Schattenkörper. |
| `shadow-map.js` | Sonnenschatten aus den Splats: zwei Lichtkarten aus Sonnensicht (124 m scharf, 500 m weich) mit Deckung und Tiefe, gefleckt durch Laub. Ruhende Werfer werden nur neu gezeichnet, wenn die Karte der Kamera um mehr als 2,5 m (fern 10 m) nachhängt, die Sonne sich dreht, die Zugbrücke sich bewegt oder spätestens nach 0,5 s (fern 2 s); die Autos kommen jedes Bild in eine Kopie der nahen Karte, von der nur ihre Felder zurückkopiert werden. |
| `camera.js` | Kamera aus Auge, Ziel und Bildwinkel. |
| `visibility.js` | Sichtbarkeitstest für Hüllkugeln. |

Die [Engine-Demo](http://127.0.0.1:8173/src/demo/kugel.html) (`src/demo/`) zeigt einen Splat-Planeten unter einem roten Stern, mit Mond und beleuchteter Sonde als bewegten Gruppen, und benutzt nur die Engine, keinen Code des Spiels.

`src/render.js` ist der Splatdrive-Renderer auf dieser Engine: Er packt die Welt in den Speicher, stellt je Bild die Inhalte der Durchgänge zusammen und liefert das spielspezifische GLSL (Bewuchs, Lack, Wetter, Lichter).

### Verwandlungen

`src/engine/morph.js` verwandelt ein Objekt aus Splats in ein anderes, ohne dass je ein Splat entsteht oder verschwindet: Dieselben Splats haben mehrere **Formen** (2 bis 8), und der Shader überblendet eine beliebige Form A in eine beliebige Form B. Alles wird einmal beim Laden gebaut; ein Bild kostet in jedem Zustand gleich viel, eine weitere Form kostet nur Speicher auf der Grafikkarte: 64 Byte je Splat, mit Hinweisen 96 Byte (beim Auto mit 75.655 Splats 4,8 MB bzw. 7,3 MB je Form).

- **Formen.** Form 0 ist die Grundwolke, wie sie im Splat-Speicher liegt. Jede weitere Form ist je Splat ein Datensatz mit Lage, Halbachsen, Drehung, Farbe, Deckkraft, Material und Typ (`writeForm`, `readForm`). `makeMorphSet({count,base,wave})` legt den Satz an, `set.add({name,records,hints?,glow?})` fügt eine Form hinzu, `set.pack(staging,firstTexel)` schreibt alle hinter die übrigen Daten des Speichers.
- **Paarung.** Stammen zwei Formen aus demselben Bauplan mit anderen Parametern, gehört Splat i zu Splat i. Für fremde Formen sucht `pairClouds(A,B)` die Partner nach der Lage: Beide Wolken werden immer wieder an derselben Stelle ihrer längsten Seite geteilt, danach tauschen Nachbarn ihre Partner, solange das die Wege verkürzt. Jeder Splat bekommt genau einen Partner, die Wege bleiben kurz, Nachbarn bleiben Nachbarn, und dieselbe Eingabe ergibt immer dieselben Paare. `padForm` füllt die kleinere Wolke mit unsichtbaren Splats auf, die im Inneren der Form liegen; `matchForm(base,records)` erledigt Auffüllen, Paaren und Umsortieren in einem Schritt (`skip` nimmt Splats der Grundform aus, etwa Lichtkegel; sie schrumpfen an ihrem Platz zu nichts).
- **Schwarm.** `scatterForm(records)` macht aus jeder Form einen lockeren Schwarm kleiner leuchtender Punkte um das Objekt (für „auflösen und anderswo wieder zusammensetzen“). `share` lässt nur einen Teil der Splats als Punkte übrig, `skip` nimmt einzelne ganz aus (etwa Lichtkegel).
- **Welle.** Die Überblendung läuft als Welle über das Objekt (`morphWave`): von einem Punkt zum anderen oder von einer Mitte nach außen, mit Bandbreite, zitternder Front, Versatz je Splat (`stagger`), glühender Naht (Farben, Stärke, Breite) und Funken. Jeder Splat wandert im Band von seinem Platz zum Platz des Partners, wechselt Farbe, Deckkraft, Material und Typ auf der Naht, und was nur eine Form hat, schrumpft zu nichts oder wächst aus dem Nichts.
- **Zustand.** `makeMorphState({form,seconds})` merkt sich aktuelle Form, Zielform und Fortschritt. `goTo(ziel,{via:[…]})` verkettet Überblendungen (Rallyeauto → Sportwagen → weitere Form, oder irgendeine Form → Schwarm → irgendeine Form), `step(dt)` führt sie weiter, `leg()` liefert, was zu zeichnen ist. Ein neues Ziel mitten in der Verwandlung gibt keinen Sprung: Die laufende Überblendung kehrt auf der Stelle um oder läuft erst zu ihrem näheren Ende.
- **Shader.** `morphShader({declarations,special,grown,paired})` liefert das GLSL: `if(morphOn(index))morphSplat(index,p,s,q,surface);` ersetzt Lage, Größe, Drehung, Farbe, Material und Typ eines Splats durch die Mischung und hinterlässt `morphLocal` (wie weit dieser Splat schon die Zielform zeigt), `morphTravel` (dasselbe für Lage und Größe) und `morphGlow` (Glühen von Naht, Funken und Schwarm). `set.bind(shader,leg)` setzt die Uniforms. Über die Haken hängt ein Spiel ein, was nur es selbst weiß.

Das Auto nutzt genau diesen Weg (`makePlayerCar` in `src/sports-car.js`): Rallyeauto und Sportwagen sind Form 0 und 1 von `car.morph`, dazu kommt die Form `swarm` für die [Schnellreise](#schnellreise) (`src/fast-travel.js`; Formen immer über den Namen suchen, `car.morph.index('swarm')`), die Welle `carWave` läuft von der Nase zum Heck, und die Haken des Autos kümmern sich um Räder mit Naben und halber Extradrehung, Klappscheinwerfer und Startnummer. Eine weitere Form kommt mit `car.morph.add(…)` dazu, bevor der Renderer entsteht; `vehicle.morphLeg` sagt dem Renderer, welche Überblendung er zeichnet (`vehicle.morph` bleibt der Anteil des Sportwagens für Fahrmodell, Schatten und Lampen).

Auf der Messseite zeigt `bench.html?notimer=1&morph=0` das Auto des Spiels mit allen seinen Formen (Rallyeauto, Sportwagen, Schwarm) und `bench.html?notimer=1&morphdemo=1` drei fremde Testwolken (Kugel, Würfel, Baum, dazu der Schwarm der Kugel) an der Stelle des Autos (`src/morph-demo.js`). `splatBench.forms()` nennt die Formen, `splatBench.morph('rally','swarm',0.5)` oder `splatBench.morph('sphere','cube',0.5)` stellt die Überblendung für das nächste `look()` ein (vierter Wert: eine eigene Welle), `splatBench.morphChain(['rally','swarm','sports'],1.5)` den Stand einer Kette nach 1,5 Sekunden. Tests: `node tests/morph.mjs`.

Schatten und Verdeckung (Standard an, Schalter `settings.realism.sunShadows`, `terrainShadows`, `occlusion`, im Spiel auch `?realism=sunShadows:0,occlusion:0`): Bäume, Häuser, Felsen, Mesas, Verkehr und das eigene Auto werfen Schatten über Lichtkarten aus Splats, Berge, Hügel und Dünen beschatten das Land dahinter (`src/terrain-shadow.js`), und eine Umgebungsverdeckung in halber Auflösung dunkelt Kontaktstellen ab. Mit dem Tageslicht aus `src/lighting.js` nimmt ein Schatten nur das Sonnenlicht weg: Der Himmel hellt ihn in der Farbe der Stunde auf, mittags bläulich, abends kühl gegen warmes Licht, und ein schon von der Sonne abgewandter Hang wird nicht doppelt dunkel. Im Composite folgen Verdeckung, Schatten und Dunst in dieser Reihenfolge, so dass ferne Schatten im Dunst verblassen; nachts, bei Gewitter, Schnee und unter dem Amboss der Superzelle gibt es keine Sonnenschatten. `src/sun-shadow.js` bietet `sunVisibility(vec3)` für eigene Vollbild-Durchgänge.
