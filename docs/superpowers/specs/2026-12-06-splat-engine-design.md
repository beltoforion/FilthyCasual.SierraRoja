# Splat-Engine aus Splatdrive – Entwurf

Stand: 06.12.2026, Ausgangsversion v190 (erster Commit des Repositorys)

## Zweck

Splatdrive zeigt, dass eine befahrbare offene Welt ausschließlich aus Gaussian Splats in Echtzeit darstellbar ist. Aus dem Prototyp soll eine **Engine für Open-World-Spiele** werden, die nur Splats kennt und durchgehend für Splats optimiert ist. Das erste Spiel darauf ist das Rennspiel Splatdrive selbst. Innenräume und Personen sollen später möglich sein, ohne die Engine umzubauen.

Reihenfolge des Nutzers: **zuerst maximale Performance bei unverändertem Bild, danach mehr Details.** Mehr Details nützen nur, wenn die Engine sie auch tragen kann. Die Performancearbeit schafft das Budget dafür und darf das heutige Bild nicht verändern.

## Ziele

1. Deutlich kürzere GPU-Zeit pro Bild an allen Messstandorten, bei unverändertem Bild (siehe „Bildgleichheit“).
2. Klare Trennung in Engine und Spiel. Die Engine enthält nichts, was nur Splatdrive betrifft (keine Verkehrsautos, Räder, Regendächer, Scheinwerfer als fest verdrahtete Uniforms).
3. Eine Engine-Schnittstelle, auf der sich weitere Open-World-Rennspiele bauen lassen: Splat-Vorlagen, Instanzen, prozedurale Splat-Erzeuger, gestreamte Welt, bewegte Splat-Gruppen, Lichter, Materialien.
4. Architektur, die mit deutlich mehr Splats skaliert, damit die spätere Detailphase umsetzbar ist.

## Nicht-Ziele (in diesem Projekt)

- Mehr Details, neue Inhalte oder Bildverbesserungen. Das ist das Folgeprojekt.
- Innenräume, Personen, Skelettanimation. Die Engine lässt nur Raum dafür (siehe „Erweiterbarkeit“).
- Eigenes npm-Paket oder eigenes Repository für die Engine. Das kommt erst, wenn ein zweites Spiel existiert.
- Editor, Werkzeugkette für Spieleentwickler, Netzwerk, Audio-Engine.

## Anti-Ziele (Ergebnis wäre ein Fehlschlag, auch wenn es technisch läuft)

- **Irgendetwas in der Welt ist kein Splat.** Keine Meshes, keine Texturen, keine Polygonmodelle, auch nicht als Abkürzung. **Mesh-Unterstützung ist auch für später nicht geplant**; die Engine-Schnittstelle bietet sie nicht an. Erlaubte technische Hilfsmittel sind nur das Bildschirm-Rechteck je Splat und das bildschirmfüllende Dreieck zum Zusammensetzen der Puffer, beides wie heute.
- Sichtbare Bildänderung gegenüber v190 während der Performancephase.
- Performancegewinn durch Qualitätsabbau: keine dynamische Auflösung, kein Himmel in halber Auflösung, keine gröberen Detailstufen, keine geänderten Fade-Distanzen.
- Eine Engine-Schnittstelle, die Splatdrive-Begriffe enthält.
- Langer Zeitraum, in dem das Spiel nicht läuft.

## Rahmenbedingungen

- Browser, WebGL 2, Gleitkomma-Farbpuffer als Hauptpfad; der bestehende Fallback ohne `EXT_color_buffer_float` (stochastische Transparenz) bleibt funktionsfähig.
- Referenzhardware des Nutzers: NVIDIA GeForce RTX 4060 Ti 16 GB, Linux, Chrome.
- Entwicklung ohne Build-Schritt mit ES-Modulen; esbuild nur für `dist/` (`build-dist.sh`), wie heute.
- `serve.py` liefert nur `src/` und `dist/assets/` aus. Neue Ordner, die der Browser laden muss, liegen unter `src/` oder `serve.py` wird entsprechend erweitert.
- Versionierung über `tools/version.py` bleibt unverändert; jede Änderung an `src/` erhöht die Programmversion.
- Bestehende Tests (`tests/*.mjs`, `tests/test_versions.py`) laufen nach jedem Schritt grün.
- Jeder Schritt ist ein eigener Commit auf `main`, mit Messergebnis in der Commit-Nachricht.

## Ausgangslage (v190)

- `src/render.js` (1434 Zeilen) enthält Datenaufbereitung, Kachel-Streaming, Shader und Zeichenablauf.
- Alle Splats liegen in **einer** `RGBA32F`-Texture-Array mit 16 Floats (64 Byte) pro Splat: Position, Opazität, drei Standardabweichungen, Art, Quaternion, Farbe, Materialnummer. Instanzdaten (Bäume, Unterholz, Fassaden) liegen mit 8 Floats im selben Speicher.
- **Ein Vertexshader (~750 Zeilen, `render.js` 85–837, plus eingebundene GLSL-Teile anderer Module) für alles.** Er verzweigt nach drei Merkmalen:
  - `batchKind` je Zeichenaufruf: -3 Ozean, -2 Bodenkacheln, -1 Gelände, 0 allgemein (auch Himmel), 1 Spielerauto, 2 Verkehr, 3 Bäume, 4 Bodenbewuchs, 5 Fassaden, 6 Autoschatten, 7 Kies/Körnung, 8 Unterholz, 9 Felsen, 10 Regen.
  - Splat-Typ je Splat (Texel 7, `s.w`): 1 Auto/Verkehr, 2 Himmel, 3 Boden, 4 Bewuchs, 5–8 die vier Räder.
  - Materialnummer je Splat (`surfaceType` 1–104, Bedeutungen nur im Code).

  Beim Aufteilen müssen `batchKind` und Splat-Typ auseinandergehalten werden.
- Jede Splat-Instanz wird als Rechteck mit vier Ecken gezeichnet; **der ganze Vertexshader läuft je Ecke**, also viermal pro Splat.
- Mehrfach gezeichnet wird so:
  - Gelände und Bodenkacheln: zweimal (`pass 0` Farbe, `pass 4` Tiefe).
  - Vermessungsgelände: zweimal (`pass 1` und `pass 0`).
  - Asphalt: zweimal (`pass 0` und `pass 5`).
  - Die Liste `batches`: zweimal (`pass 1` Referenztiefe, `pass 2` Akkumulation). Dazu gehören Bäume, Unterholz, Fassaden, Felsen, Bewuchs, Spielerauto, Verkehr, Regen und Ebenen ab 8.
  - Einmal: Himmel, übrige Straße und Details.
  - Im Fallback-Pfad: `batches` nur einmal (`pass 3`).

  Pro Splat und Bild läuft der Vertexshader damit bis zu achtmal (viermal je Ecke, zwei Durchgänge).
- Bodenbewuchs, Kies und Felsen werden im Vertexshader aus Gelände-Stichproben erzeugt (`growCover`, `growGravel`, `growRock`, `growRain`).
- Transparenz: gewichtete, nicht sortierte Akkumulation in Gleitkommapuffern mit anschließendem Composite.
- Bodenkacheln werden bei Bedarf auf der CPU erzeugt (`makeCoverTile`) und per `texSubImage3D` hochgeladen.
- Die Tiefendurchgänge sind schon teilweise verschlankt. Der Vertexshader kehrt für `pass 1/4/5` vor Wetter und Nachtlicht zurück (Zeile 779). Autolack, Scheinwerferglühen und bei `pass 5` Schatten rechnet er aber weiter.
- Spielspezifisches im Renderer: `trafficPose[40]`, `wheelPose[4]`, `carPos`, `bodyFrame`, `lamps`, `rainRoofs`, `streetlights`, Felsschatten-Ranking, Gewitter.
- Gemessen am Waldrand bei Puerto Sol: 39 FPS bei 1500 px Breite.

## Ansätze

1. **Schrittweise im laufenden Spiel herauslösen (gewählt).** Erst Messlauf und Bildvergleich, dann Optimierungen und Engine-Trennung in kleinen Schritten, jeder Schritt gemessen und auf Bildgleichheit geprüft. Das Spiel läuft jederzeit; die Schnittstelle entsteht aus dem, was Splatdrive wirklich braucht.
2. **Neue Engine daneben, Spiel portieren.** Saubere Architektur auf dem Papier, aber der abgestimmte Shader müsste vollständig nachgebaut werden, bevor das Bild wieder stimmt. Lange Phase ohne lauffähiges Spiel; Bildgleichheit kaum erreichbar.
3. **Bestehende Engine (z. B. PlayCanvas).** Mesh-basiert mit Splats als Zusatz, sortierende Splat-Renderer, erwartet fertige Splat-Dateien statt GPU-prozeduraler Erzeugung. Bild würde sich komplett ändern. Verstößt gegen die Anti-Ziele.

Der Nutzer hat Ansatz 1 gewählt.

## Phase 0: Messlauf und Bildvergleich

Vor jeder Optimierung entsteht ein reproduzierbarer Messlauf. Er ist die Grundlage für jede weitere Entscheidung.

**Determinismus.** Ein Messmodus (z. B. URL-Parameter `?bench`) friert alles Zeitabhängige ein: die Shader-Zeit `seconds`, Wolkenzug, Verkehr, Blitz/Regen-Zufall, Leuchtturmdrehung, Kamera-Nachführung, Mausblick. Fahrzeugzustand an jedem Standort ist der Zustand direkt nach `resetVehicle`. Ohne Messmodus verhält sich das Spiel unverändert.

**Standorte.** Die vorhandenen Fotostandorte aus `src/main.js` (`photoLocations`) plus die Startorte der Weltkarte, jeweils in allen drei Kameras, wo sinnvoll, und alle drei Wetterlagen (Tag, Gewitter, Nacht) an einer repräsentativen Auswahl. Die Liste liegt als Datei im Repository.

**Messung.** Pro Standort: GPU-Zeit je Durchgang über `EXT_disjoint_timer_query_webgl2` (Gelände/Boden, Straße, Details, Referenztiefe, Akkumulation, Composite), Gesamt-GPU-Zeit, CPU-Zeit der Szenenübergabe, Anzahl übergebener Splats. Mehrere Bilder pro Standort, Median.

**Bild.** Pro Standort und Zeitpunkt ein Bild in fester Auflösung, direkt aus dem Framebuffer gelesen. Das Spiel begrenzt nur die Breite auf 1500 px; die Höhe folgt dem Fenster. Der Messlauf erzwingt daher eine feste Fenstergröße, zum Beispiel 1500 × 700 Renderpixel.

**Zeitpunkte.** Ein einziger eingefrorener Moment würde kaputte Animationen nicht bemerken. Betroffen wären Wolkenzug, Leuchtfeuer, Rauch, Windbewegung, Blitz und Bremslichter. Der Messlauf prüft daher jeden Standort zu mehreren festen Zeitwerten. Vorschlag: drei Werte, darunter einer mit Blitz bei Gewitter. Der Messmodus setzt die Zeit, statt sie nur anzuhalten. *(Entscheidung von Claude)*

**Treiber.** Automatisiert per Playwright in einem sichtbaren Chrome mit Hardwarebeschleunigung auf der Referenz-GPU. Der Lauf prüft über `WEBGL_debug_renderer_info`, dass die NVIDIA-GPU und nicht SwiftShader rendert, und bricht sonst ab.

**Ergebnis.** JSON mit Messwerten und PNGs je Lauf außerhalb des Repositorys (z. B. `/tmp/splat-bench/<version>/`); ein Vergleichsskript stellt zwei Läufe gegenüber: Zeitgewinn je Standort und Durchgang, Bildabweichung je Standort.

**Baseline.** Der erste Lauf auf v190 ist die Referenz für Bild und Zeit.

## Bildgleichheit

Ein Schritt gilt als bildgleich, wenn an jedem Standort die Abweichung zur Baseline unter einer festen Toleranz bleibt. Bitgenauigkeit ist nicht gefordert, weil geänderte Rechenreihenfolge Rundungen verschiebt.

- Vorgeschlagene Metrik: maximale Kanalabweichung je Pixel, Anteil der Pixel über einer kleinen Schwelle, mittlere Abweichung.
- Die konkreten Grenzwerte legt der Builder nach der Baseline fest. Er misst dazu das Rauschen zwischen zwei Läufen derselben Version (bei stochastischer Transparenz und Zeitquellen) und setzt die Toleranz knapp darüber.
- Überschreitet ein Schritt die Toleranz, wird er nicht übernommen, auch wenn er schneller ist. Abweichungsbilder (Differenz verstärkt) werden zur Prüfung erzeugt.

## Phase 1: Performance ohne Bildänderung

Reihenfolge nach Messergebnis. Die folgenden Maßnahmen sind die Kandidaten, abgeleitet aus dem Code. Sie werden einzeln umgesetzt, gemessen und auf Bildgleichheit geprüft.

1. **Schlanke Shader für reine Tiefendurchgänge.** `pass 1`, `pass 4`, `pass 5` brauchen nur Position, Form und Deckkraft, keine Beleuchtung, Schatten, Lichter oder Wetterfarbe.
2. **Eigene Shaderprogramme je Splat-Art** statt eines Shaders mit `batchKind`-Verzweigungen. Die Programme werden aus gemeinsamen GLSL-Bausteinen zusammengesetzt. Das ist zugleich der erste Engine-Baustein (siehe „Splat-Arten“).
3. **Einmalige Vorberechnung pro Splat und Bild.** Ein Durchgang berechnet je sichtbarem Splat einmal Bildposition, projizierte Kovarianz, Farbe, Deckkraft und Tiefe und schreibt sie in einen Puffer (WebGL-2-Transform-Feedback oder Rendern in eine Datentextur). Farb- und Tiefendurchgänge lesen nur noch dieses Ergebnis. Ziel: Vertexarbeit pro Splat von bis zu acht vollen Durchläufen auf einen. Splats außerhalb des Sichtfelds werden in diesem Durchgang verworfen und erzeugen keine Rechtecke mehr.
4. **Bodenkacheln ohne Hauptthread-Ruckler.** `makeCoverTile` in einen Web Worker oder auf die GPU. Zielt auf Ruckler, nicht auf Durchschnitts-FPS.
5. **Weitere Kandidaten, nur wenn die Messung sie rechtfertigt.** Schlankeres Splat-Format (z. B. halbe Genauigkeit für Farbe, Form, Rotation, nur bei Bildgleichheit), feineres Sichtbarkeits-Culling als heute, weniger Zustandswechsel und Draw-Calls.

**Ende von Phase 1.** Es gibt keine feste Zielzahl; das Ziel ist das Maximum. Phase 1 ist abgeschlossen, wenn alle Kandidaten 1–4 umgesetzt oder durch Messung verworfen sind. Kandidaten aus Punkt 5 werden so lange verfolgt, wie ein Schritt an den gemessenen Standorten im Median mindestens 5 % GPU-Zeit spart. *(Entscheidung von Claude)*

**Fallback ohne Gleitkommapuffer.** Er muss nach jedem Schritt weiter funktionieren und wird im Messlauf über einen Schalter erzwungen und einmal je Lauf grob geprüft: Bild entsteht, keine Fehler. Er wird weder auf Bildgleichheit geprüft noch optimiert. *(Entscheidung von Claude)*

Ausdrücklich ausgeschlossen, weil sie das Bild verändern: dynamische Auflösung, reduzierte Auflösung für Himmel oder Wolken, geänderte Detailstufen oder Fade-Distanzen, Sortierung statt der heutigen Akkumulation.

## Phase 2: Engine-Struktur

Läuft verzahnt mit Phase 1. Jede Optimierung wird gleich in der Engine-Struktur umgesetzt, nicht erst im alten Renderer.

### Ordner

- `src/engine/`: Engine, ohne Bezug auf Splatdrive.
- `src/game/` (oder der bestehende `src/` mit Spielmodulen): Splatdrive mit Welt, Physik, Verkehr, Oberfläche.
- Abhängigkeiten nur von Spiel → Engine, nie umgekehrt. Ein Test prüft das über die Import-Anweisungen.

### Bausteine der Engine

- **Splat-Speicher.** Verwaltung des GPU-Speichers für Splats, Instanzdaten und Hilfsdaten (heute die eine Texture-Array). Reservieren, Freigeben, Hochladen in Teilen, Seitenumbruch bei kleiner maximaler Texturhöhe (wie heute in `upload`).
- **Splat-Vorlagen.** Statische Splat-Wolken (Baum, Fassade, Auto, gescannter Baum aus PLY) mit optionalen Detailstufen (heute `fine`/`medium`/`coarse`).
- **Instanzen.** Platzierung von Vorlagen mit Position, Drehung, Skalierung, Tönung; Gruppierung in Zellen für Sichtbarkeit (heute `instanceGroups`, `treeSpans`).
- **Prozedurale Splat-Erzeuger.** Splats, die die GPU aus Parametern und, falls vorhanden, Gelände-Stichproben erzeugt (heute Bodenbewuchs, Kies, Felsen, Regen, Ozean). Ein Erzeuger liefert GLSL-Code für das Erzeugen und die Anzahl Splats pro Instanz; die Engine baut daraus ein eigenes Programm.
- **Splat-Arten.** Jede Art (statisch, instanziert, prozedural, bewegte Gruppe) hat ihr Shaderprogramm aus gemeinsamen Bausteinen: Projektion, Beleuchtung, Schatten, Lichter, Nebel/Wetter. Ersetzt `batchKind`.
- **Bewegte Splat-Gruppen.** Splat-Gruppen mit eigener Transformation pro Bild (heute Räder über den Splat-Typ 5–8; `part_id` existiert nur im PLY-Export; Verkehrsautos über `trafficPose`, Fahrzeugaufbau über `bodyFrame`). Allgemein als „Gruppe N hat Matrix M“. Das ist die Grundlage für spätere Figuren.
- **Gestreamte Welt.** Raumzellen um die Kamera, Laden und Verwerfen, Ringpuffer-Slots (heute Bodenkacheln). Die Engine kennt Zellen und Prioritäten, das Spiel liefert den Inhalt.
- **Gelände (optionales Modul).** *(Entscheidung des Nutzers)* Für Welten mit Boden. Spiele ohne Boden (Gasplanet, Innenraum) lassen das Modul weg, und die Pipeline setzt es nirgends voraus. Das Modul umfasst:
  - gestreamte Höhen- und Materialkacheln;
  - Boden-Splats, die die GPU aus diesen Kacheln erzeugt, statt fertige Splats zu speichern (heute das Geländeraster `groundLattice` und das Vermessungsgelände). Das ist eine bewusste Splat-Optimierung: kompakte Daten, Splats entstehen erst auf der GPU;
  - Höhen- und Materialabfragen für Physik, Kamera und Platzierung aus derselben Quelle wie das Bild (heute `route.surface`, `elevation`), damit nichts schwebt oder einsinkt;
  - Bodenproben für Erzeuger wie Gras und Kies.

  Überhänge, Höhlen und Bögen sind keine Geländedaten, sondern gewöhnliche Splat-Inhalte.

  **Veränderbares Gelände** *(Wunsch des Nutzers, vorgemerkt, noch nicht gebaut)*. Anwendungen: Erdgeschichte im Zeitraffer aus der Außenansicht (Gebirgsbildung, ein Gletscher, der in ein Tal vorstößt) und ein Erdbeben, bei dem die Erde entlang einer Störungszone aufreißt und sich das Gelände großflächig, aber vor allem entlang der Spalte ändert. Daraus folgt für das Modul:
  - Die Höhen- und Materialkacheln sind zeitabhängig. Eine Simulation außerhalb der Engine liefert geänderte Kacheln; die Engine berechnet nichts Geologisches.
  - Eine geänderte Kachel wird einzeln neu hochgeladen. Weil die Boden-Splats erst auf der GPU aus den Kacheln entstehen, kostet eine Änderung nur die betroffenen Kacheln; ein Riss entlang einer Linie ist damit billig, ein Zeitraffer der ganzen Landschaft lädt je Bild nur einen Teil der Kacheln neu.
  - Physik, Kamera und Platzierung fragen dieselbe, aktuelle Höhe ab. Inhalte, die auf dem Boden stehen (Bäume, Felsen, Gebäude), brauchen eine Regel, ob sie mitwandern, kippen oder verschwinden.
  - Eis und Wasser sind eigene Splat-Schichten über dem Höhenfeld (Gletscher, See), keine Geländedaten.
  - Offen: Kanten mit Versatz (eine Bruchstufe) lassen sich mit einem Höhenfeld nur bis zur Senkrechten darstellen; eine klaffende Spalte mit Überhang wäre gewöhnlicher Splat-Inhalt.
- **Wolkenschichten.** Allgemeiner Splat-Inhalt: Schichten in vorgegebener Höhe, die mit einem Wind ziehen. Verallgemeinert den heutigen Wolkenzug (`wind*seconds`); Splatdrive bleibt bildgleich.
- **Materialien.** Registrierte Materialien statt fester Nummern im Shader (heute `surfaceType` 1–104). Die Engine vergibt die Nummern; das Spiel registriert seine Materialien mit Namen.
- **Lichter.** Allgemeine Lichtliste (Punkt- und Spotlichter, Leuchtstärke, Farbe) mit begrenzter Anzahl pro Bild und Auswahl nach Nähe durch die Engine. Lichtformen, die das allgemeine Modell nicht bildgleich abbildet (Scheinwerferkeulen, Leuchtfeuer), kommen als Spiel-Bausteine (siehe „Spiel-GLSL in der Engine“).
- **Umgebung.** Sonnenstand, Himmel, Wetterparameter (Regenstärke, Blitz, Nacht) als Engine-Eingaben. Was ein Gewitter ist, entscheidet das Spiel; die Engine stellt die Stellgrößen bereit.
- **Schattenwerfer.** Allgemeine Liste vereinfachter Schattenkörper (heute Felsformationen und Bögen, Auto-Schatten) mit Auswahl nach Bedeutung (heute `sunlightAt`-Ranking).
- **Zeichenablauf.** Die Durchgänge (Hintergrund, Gelände, Straße, Details, Referenztiefe, Akkumulation, Composite) als Pipeline der Engine. Das Spiel meldet Inhalte an, nicht Durchgänge. Die Pipeline ist eine Liste von Durchgängen, in die sich weitere Zeichenwege einhängen lassen. Durchgänge ohne Inhalt (z. B. Gelände in einer Welt ohne Boden) entfallen.
- **Messung.** GPU-Zeit je Durchgang und Splat-Zähler als Teil der Engine; das F2-Overlay des Spiels zeigt sie an.

### Spiel-GLSL in der Engine *(Entscheidung von Claude)*

Das heutige Bild stammt aus fein abgestimmtem, spielspezifischem GLSL. Beispiele:
- Autolack und Glas mit Kopfstützen
- Scheinwerfer als sechs Gauß-Keulen mit Wetterfaktoren
- Leuchtfeuer, Rauch, Windbewegung, beleuchtete Fenster
- Tunneldecke, Vermessungsschatten, Küstentest im Fragmentshader

Als reine Daten in ein allgemeines Material- und Lichtmodell zu übertragen ließe sich das nicht bildgleich erreichen. Deshalb gilt:

- **Materialien, Lichter, Erzeuger und Effekte dürfen GLSL-Bausteine vom Spiel mitbringen.** Die Engine definiert feste Einhängepunkte, zum Beispiel Splat erzeugen, Splat bewegen, Farbe/Beleuchtung, Leuchten, Fragment-Anpassung. Sie bindet die registrierten Bausteine in die Programme der jeweiligen Splat-Art ein.
- Die Engine bringt allgemeine Standardbausteine mit: Sonnenlicht, Punkt- und Spotlichter, Nebel. Spiele nutzen sie, wenn sie nichts Eigenes brauchen.
- Splatdrive-Effekte wandern als Spiel-Bausteine aus dem Renderer in den Spielcode, möglichst unverändert. In der Engine bleibt kein Splatdrive-GLSL.

### Was im Spiel bleibt

Weltgenerierung (Gelände, Straßen, Regionen, Vegetation, Stadt), Fahrphysik, Verkehr, Wetter- und Tageszeit-Logik, Kamera-Logik, Weltkarte, Oberfläche, Screenshots, Fotostandorte. Die Fahrzeugansicht `src/fahrzeug.html` nutzt dieselbe Engine.

## Erweiterbarkeit (nur Raum lassen, nicht bauen)

- **Personen:** bewegte Splat-Gruppen mit vielen Transformationen pro Objekt. Die Gruppen-Schnittstelle begrenzt die Anzahl Gruppen pro Vorlage nicht auf vier.
- **Innenräume:** Die gestreamte Welt ist nicht auf ein einziges Geländeraster festgelegt; die Pipeline kann Inhalte ohne Gelände zeichnen (heute schon in der Fahrzeugansicht).
- Weder Skelettanimation noch Portale noch Innenraum-Sichtbarkeit werden in diesem Projekt gebaut.

## Zweiter Anwendungsfall: Planeten-Applet (Architektur vorsehen, nicht bauen)

Geplant ist ein Applet für die Webseite des Nutzers. Besucher reisen zu Planeten und sehen sich dort um.

- **Planeten des Sonnensystems:** nur dort, wo gute Oberflächendaten vorliegen. Annahme von Claude: Landeplätze von einigen Kilometern mit hochauflösenden Höhenmodellen, z. B. HiRISE oder LRO; eventuell ein Blick aus der Umlaufbahn mit globalen Daten. Eine vollständige Planetenkugel ist nicht vorgesehen.
- **Simulierte Planeten:** auch solche um einen roten Zwergstern.
- **Wissenschaftlicher Anspruch:** Das Applet ist streng wissenschaftlich.

Gebaut wird es als eigenes Projekt. Die Engine muss es aber tragen können:

- **Zwei Darstellungsmodi, beide ausschließlich aus Splats.**
  - *Physikmodus:* physikalisch korrektes Licht aus dem Sternspektrum, Lichtstreuung aus Zusammensetzung und Dichte der Atmosphäre, hoher Helligkeitsumfang (HDR) im ganzen Zeichenablauf, festgelegte Belichtung. Er darf langsamer sein.
  - *Arcade-Modus:* dieselbe Physik, vereinfacht gerechnet, z. B. vorberechneter Himmel und Sternfarbe als RGB. Er darf Dinge weglassen, aber nichts erfinden, was der Physikmodus nicht zeigt. Er ist das Ziel der Performancearbeit.
- **Umschalten zur Laufzeit wird von Anfang an vorgesehen** (Entscheidung des Nutzers). Die Engine-Struktur aus Phase 2 baut Programmsätze und Puffer von Beginn an modusfähig, auch solange nur der Arcade-Modus existiert. Die Engine verwaltet dafür Shaderprogramme je Splat-Art **und** je Modus sowie modusabhängige Zwischenpuffer, einschließlich HDR-Puffern und einer Belichtungsstufe im Composite. Programme des anderen Modus werden im Hintergrund übersetzt (`KHR_parallel_shader_compile`), damit der Wechsel nicht ruckelt.
- **Bedeutung der Splat-Farbe pro Inhalt.** Splat-Inhalte geben an, ob ihre Farbe ein abgestimmter Anzeigewert ist (Splatdrive, bleibt bildgleich) oder eine Oberflächenhelligkeit (Albedo, linear) für physikalische Beleuchtung. Splatdrive wird nicht auf Albedo umgestellt.
- **Umgebung allgemein statt irdisch.** Sternfarbe bzw. Spektrum, Sternhelligkeit, Atmosphärenparameter, Sternenhimmel und große Himmelskörper sind Eingaben der Engine. Kein Himmel ist fest auf die Erde abgestimmt.
- **Gelände aus bestehenden Modellen** (Höhenmodelle, Orthofotos, Fremdmodelle) wird von externen Werkzeugen umgewandelt: Höhenfelder in Gelände-Kacheln (Höhe, Albedo, Material), alles andere in Splat-Kacheln. Die Engine wandelt nicht selbst um. Sie lädt solche Kacheln gestreamt vom Server und zeigt Quelle und Auflösung als Metadaten an. Die Daten werden nicht ergänzt oder verschönert.
- **Echter Maßstab ohne Stauchung.** Positionen werden relativ zur Kamera gerechnet, damit Kilometer-Entfernungen keine Ungenauigkeit erzeugen.
- **Einbettung in eine Webseite.** Die Engine läuft in einem beliebigen Element der Seite, nicht nur bildschirmfüllend. Auf schwächeren Besuchergeräten muss der Arcade-Modus brauchbar laufen. Das betrifft eine spätere Performance-Runde und ändert die Ziele von Phase 1 nicht.

### Zurückgestellt: Flug durch Gasplaneten-Atmosphären

Gewünscht, aber zurückgestellt (Entscheidung des Nutzers): ein Flug durch die Jupiteratmosphäre oder die eines simulierten Gasplaneten. Dafür bräuchte die Engine:
- einen eigenen Zeichenweg für Medien, in denen die Kamera steckt, mit Reihenfolge von vorn nach hinten;
- Licht im Volumen;
- Welten ganz ohne Gelände.

Umgesetzt werden nur die einfachen Teile, als Teil von Phase 2 *(Entscheidung des Nutzers)*:
- Gelände ist optional;
- die Pipeline ist um Zeichenwege erweiterbar;
- Wolkenschichten mit Wind sind ein allgemeiner Splat-Inhalt.

Zurückgestellt bleiben:
- der Zeichenweg für Medien mit der Kamera darin;
- Licht im Volumen;
- eine Wettersimulation.

## Dem Builder überlassen

- Ob gezeichnete Blitze, Verkehr und Wolken für die Zeitwerte deterministisch genug sind. Falls nicht, wird der jeweilige Zufall im Messmodus mit festem Startwert erzeugt.
- Exakte Engine-Schnittstelle (Funktionsnamen, Objektform), solange sie die Bausteine oben abdeckt und keine Splatdrive-Begriffe enthält.
- Technik der Vorberechnung (Transform-Feedback oder Datentextur) nach Messung.
- Reihenfolge der Maßnahmen innerhalb von Phase 1 nach Messung.
- Toleranzwerte der Bildgleichheit nach Baseline-Messung.
- Ob `src/` in `src/engine/` und `src/game/` aufgeteilt wird oder die Spielmodule an ihrem Ort bleiben.
- Konkrete Standortliste für den Messlauf.

## Erfolg

- Messlauf und Bildvergleich laufen mit einem Befehl.
- Alle Standorte bildgleich zur Baseline v190.
- GPU-Zeit an jedem Standort deutlich unter der Baseline. Der Gewinn je Schritt steht im Commit.
- `src/engine/` enthält keinen Splatdrive-Begriff; Splatdrive und die Fahrzeugansicht laufen vollständig über die Engine.
- Bestehende Tests grün, `dist/` neu gebaut.
