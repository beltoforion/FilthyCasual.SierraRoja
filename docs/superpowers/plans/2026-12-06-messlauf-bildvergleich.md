# Messlauf und Bildvergleich (Phase 0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein Befehl rendert feste Kamerastandorte zu festen Zeitpunkten auf der echten GPU, misst die GPU-Zeit je Durchgang, speichert die Bilder und vergleicht zwei Läufe auf Bildgleichheit und Zeitgewinn. Der erste Lauf ist die Baseline.

**Architecture:** Der Renderer bekommt drei abschaltbare Hilfen: eine von außen gesetzte Shader-Zeit, GPU-Zeitmessung je Durchgang und einen erzwungenen Fallback. Sind sie aus, verhält er sich wie bisher. Kamera und Fotostandorte wandern unverändert aus `src/main.js` in eigene Module, damit Spiel und Messseite dieselben verwenden. Eine Messseite `src/bench.html` baut die Spielszene ohne Simulation auf. Ein Node-Skript steuert sie über Playwright im sichtbaren Chrome. Ein Python-Skript vergleicht zwei Läufe.

**Tech Stack:** WebGL 2, ES-Module ohne Build, Node 22 mit `playwright-core` 1.60.0 und dem installierten Google Chrome (`channel: 'chrome'`), Python 3 mit numpy und Pillow (vorhanden).

**Spec:** `docs/superpowers/specs/2026-12-06-splat-engine-design.md` (Abschnitte „Phase 0“ und „Bildgleichheit“)

**Später:** Phase 1 (Performance) und Phase 2 (Engine) bekommen einen eigenen Plan, sobald die Baseline steht, weil der Entwurf ihre Reihenfolge an die Messung bindet.

## Global Constraints

- Ohne Messoptionen bleibt das Spiel bildgleich zu v190. Die neuen Renderer-Hilfen sind standardmäßig aus und verändern keinen Wert im Zeichenablauf.
- Keine Bildverschlechterung, keine Änderung an Shadern außer dem neuen Zeit-Eingang.
- Messung nur auf echter GPU: Abbruch, wenn `WEBGL_debug_renderer_info` nicht „NVIDIA“ meldet.
- Renderauflösung im Messlauf: 1500 × 700 Pixel, `deviceScaleFactor` 1.
- Ergebnisse außerhalb des Repositorys: `/tmp/splat-bench/v<programVersion>-<UTC-Zeitstempel>/`.
- Bestehende Tests bleiben grün: `node --experimental-default-type=module tests/<name>.mjs` für alle fünf und `python3 -m unittest tests.test_versions`.
- `node_modules/` kommt in `.gitignore`. Neue Abhängigkeiten nur als `devDependencies` in einer neuen `package.json`.
- Jeder Task endet mit einem Commit auf `main`. Commit-Nachrichten auf Deutsch, Abschlusszeile `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **GPU-Zeitmessung nicht verfügbar oder „disjoint“:** Der Lauf darf nicht abstürzen. `passMs` ist dann `null`, das Ergebnis vermerkt `timer: false`, Bilder entstehen trotzdem. Test in Task 2, Schritt 4.
2. **Bodenkacheln sind beim ersten Bild eines Standorts noch nicht geladen:** Ohne Aufwärmbilder unterscheiden sich Läufe zufällig. Die Messseite zeichnet vor jeder Messung Aufwärmbilder. Test in Task 6: Zwei Läufe derselben Version liegen innerhalb der Toleranz.
3. **Läuft schon ein Spielserver auf 8173:** Der Messlauf nutzt einen eigenen Port und bricht mit klarer Meldung ab, wenn der Port belegt ist. Test in Task 4, Schritt 4.
4. **Hoch aufgelöster Bildschirm oder anderes Seitenverhältnis:** Die Renderauflösung darf nicht vom Fenster abhängen. Der Lauf prüft die Bildgröße 1500 × 700 und bricht sonst ab. Test in Task 4, Schritt 4.
5. **Vergleich zweier Läufe mit unterschiedlicher Standortliste:** Fehlende oder zusätzliche Standorte werden gemeldet, nicht stillschweigend übergangen, und führen zu Exit-Code 1. Test in Task 5.

---

### Task 1: Kamera und Standorte als eigene Module

**Files:**
- Create: `src/camera.js`, `src/locations.js`
- Modify: `src/main.js` (Funktion `camera`, Liste `photoLocations`, Ableitung `locations`)
- Test: `tests/camera.mjs`

**Interfaces:**
- Produces:
  - `src/locations.js`: `export function makeLocations(route) -> {locations: Array<Place>, photoLocations: Map<string, Place>}`. `Place` ist `{x, y, angle, name?, weather?, mode?, framedView?}` wie heute. Inhalt und Reihenfolge entsprechen exakt dem heutigen Code in `main.js` Zeilen 24–68, einschließlich der Waldposition aus `route.at(1150)`.
  - `src/camera.js`: `export function cameraTarget({vehicle, mode, follow, radius, spawn, route}) -> {eye: number[3], target: number[3], fov: number}`. Enthält den heutigen Code von `camera(now)` bis einschließlich der ersten Bodenbegrenzung `eye[2]=Math.max(eye[2],route.surface(eye[0],eye[1])+.25)`.
  - `src/camera.js`: `export function cameraFrame(eye, target, fov, portrait) -> {eye, forward, right, up, fov}`. Enthält Hochformat-Zuschlag `+.28` und die Basisberechnung.
- `main.js` ruft `cameraTarget`, dann wie bisher `mouseLook.apply` mit der zweiten Bodenbegrenzung, dann `cameraFrame(eye, target, fov, canvas.clientWidth<canvas.clientHeight)`.

- [ ] **Step 1: Write the failing test** `tests/camera.mjs` im Stil der vorhandenen Tests (`assert`, Abschlusszeile auf Deutsch):
  - `makeLocations(makeCourse())` liefert 6 Weltkarten-Orte (5 aus `places` plus `tunnelView`) und 41 Fotostandorte. Jeder Eintrag hat endliche `x`, `y`, `angle`. `photoLocations.get('#gewitter').weather === 'storm'`.
  - Für `#puerto-sol-nord` nach `resetVehicle` in allen drei Modi: `forward` hat Länge 1 (±1e-9), `right·forward≈0`, `up·forward≈0`, `eye[2] ≥ route.surface(eye[0],eye[1])+.25`.
  - Chase-Modus im Stand (`speed 0`): Der Abstand Auge–Auto in der Ebene beträgt `hypot(2.95, 5.65)` (±1e-9).
  - Hood-Modus: `fov === 1.04` außerhalb des Rahmenradius eines Standorts mit `framedView`.
- [ ] **Step 2: Run** `node --experimental-default-type=module tests/camera.mjs`. Expected: FAIL, Modul `src/camera.js` nicht gefunden.
- [ ] **Step 3: Implement** beide Module durch wörtliches Verschieben des Codes aus `main.js`, ohne Formeln zu ändern. `main.js` importiert sie.
- [ ] **Step 4: Run** den neuen Test und alle bestehenden Tests. Expected: PASS. Zusätzlich `python3 serve.py`, das Spiel öffnen, `#puerto-sol-nord` und Kamerawechsel mit C prüfen: keine Konsolenfehler.
- [ ] **Step 5: Commit** `git add src/camera.js src/locations.js src/main.js tests/camera.mjs src/version.js` mit der Nachricht „Kamera und Standorte als eigene Module“.

### Task 2: Abschaltbare Messhilfen im Renderer

**Files:**
- Modify: `src/render.js` (`makeRenderer` Signatur, `draw`, Zeitwert für `u.seconds` und `lightning`)
- Test: wird in Task 3/4 im Browser geprüft; hier Rauchtest über das Spiel

**Interfaces:**
- Produces:
  - `makeRenderer(canvas, sky, land, car, traffic, trafficCloud, route, options = {})`. `options.forceFallback: boolean` behandelt das Gerät so, als fehle `EXT_color_buffer_float`.
  - `draw(cam, vehicle, measure = false, frame = {})`. `frame.seconds: number | undefined` ersetzt `began*.001` für die Uniform `seconds` und für `lightning(...)`. `frame.profile: boolean` startet je Durchgang eine `TIME_ELAPSED_EXT`-Abfrage.
  - `renderer.readProfile() -> null | {available: true, passMs: Record<PassName, number>} | {available: false}`. `null` heißt noch nicht fertig; `{available:false}` heißt keine Zeitmessung möglich (Erweiterung fehlt oder `GPU_DISJOINT_EXT`). `PassName` ist einer von `background`, `groundDepth`, `pavement`, `asphaltDepth`, `details`, `referenceDepth`, `accumulation`, `composite`, `opaque` (Fallback). Nur gezeichnete Durchgänge erscheinen.
  - Die bestehende 700-ms-Gesamtmessung (`meta.gpuMs`) bleibt unverändert und läuft nicht gleichzeitig mit einer Profilmessung (WebGL erlaubt nur eine aktive `TIME_ELAPSED`-Abfrage).
- Zuordnung der Durchgänge zum heutigen Code (`render.js` ab Zeile 1373): `background` = pass 0 für Himmel, Ozean, Gelände, Bodenkacheln; `groundDepth` = pass 4 und pass 1 für `survey`; `pavement` = pass 0 für `survey` und `pavement`; `asphaltDepth` = pass 5; `details` = pass 0 für `details`; `referenceDepth` = pass 1 für `batches`; `accumulation` = pass 2; `composite` = Composite-Dreieck; `opaque` = pass 3.

- [ ] **Step 1: Implement** die Signaturen. Ohne `frame` und `options` muss jeder GL-Aufruf mit denselben Werten wie bisher erfolgen.
- [ ] **Step 2: Run** alle bestehenden Tests. Expected: PASS.
- [ ] **Step 3: Rauchtest im Spiel:** `python3 serve.py`, Spiel öffnen, F2: „GPU · render time“ zeigt weiter einen Wert, keine Konsolenfehler. Ein Screenshot an `#puerto-sol-nord` vor und nach der Änderung ist bis auf Wolkenstand gleich.
- [ ] **Step 4: Verhalten ohne Zeitmessung** absichern: Fehlt `EXT_disjoint_timer_query_webgl2`, liefert `readProfile()` nach dem ersten `draw` mit `profile:true` `{available:false}` und wirft nicht. In Task 3 über `?notimer=1` auf der Messseite erzwingbar und dort geprüft.
- [ ] **Step 5: Commit** „Renderer: abschaltbare Messhilfen (Zeit, Profil, Fallback)“.

### Task 3: Messseite

**Files:**
- Create: `src/bench.html`, `src/bench.js`

**Interfaces:**
- Consumes: `makeLocations`, `cameraTarget`, `cameraFrame` (Task 1); `makeRenderer(..., options)`, `draw(..., frame)`, `readProfile()` (Task 2); `makeCourse`, `makeSky`, `makeLandscape` (`world.js`), `makeRallyCar` (`rally.js`), `createTraffic`, `makeTrafficCar` (`traffic.js`), `resetVehicle` (`physics.js`), `programVersion` (`version.js`).
- URL-Parameter: `?fallback=1` setzt `forceFallback`, `?notimer=1` blendet die Timer-Erweiterung aus (für den Test aus Task 2 Schritt 4).
- Produces: `window.splatBench`:
  - `ready: Promise<void>`: Szene ist aufgebaut.
  - `info() -> {version: number, renderer: string, floating: boolean, timer: boolean, width: number, height: number}`
  - `stations() -> Array<{id: string, place: string, mode: 0|1|2, weather: 'day'|'storm'|'night', seconds: number}>`
  - `render(station, {warmup = 4, samples = 7}) -> Promise<{id, passMs: Record<PassName, number> | null, gpuMs: number | null, cpuMs: number, submitted: number, png: string}>`. `passMs` und `gpuMs` sind Mediane über `samples` Bilder; `gpuMs` ist die Summe der Durchgänge. `png` ist ein Data-URL, aufgenommen mit `canvas.toDataURL('image/png')` direkt nach dem letzten `draw` in derselben Aufgabe.
- Ablauf je Station: `resetVehicle` am Ort, `follow = place.angle`, `radius = 5.8`, `vehicle.headlights = true`, Wetter in `renderer.settings.weather`, `cameraTarget` → `cameraFrame(..., false)`, kein Mausblick, keine Verkehrssimulation (Verkehr in Startstellung), `seconds` fest.
- Stationsliste (fest in `bench.js`, Reihenfolge stabil, `id = <ort>-<modus>-<wetter>-<sekunden>`):
  - alle 41 Fotostandorte und alle 6 Weltkarten-Orte im Chase-Modus mit ihrem Standardwetter (`place.weather ?? 'day'`) zu `seconds` 0 und 40;
  - `#puerto-sol-nord`, `#tunnel-view`, `#leuchtturm` zusätzlich in Orbit und Hood bei `seconds` 0;
  - `#puerto-sol-nacht`, `#leuchtturm-nacht`, `#wawona-nachtfahrt` bei Nacht zu `seconds` 0, 13, 40;
  - `#gewitter` und `#waldkurve` bei Gewitter zu `seconds` 0 und 5.85 (Blitz im ersten Zyklus von `lightning`).
- Seite: Canvas mit fester CSS-Größe 1500 × 700 px, sonst keine Oberfläche.

- [ ] **Step 1: Implement** `bench.html` und `bench.js`.
- [ ] **Step 2: Manuell prüfen** mit `python3 serve.py`: `http://127.0.0.1:8173/src/bench.html` öffnen; in der Konsole `await splatBench.ready; splatBench.info()` zeigt NVIDIA, `floating:true`, `timer:true`, 1500 × 700. `await splatBench.render(splatBench.stations()[0])` liefert `passMs` mit `accumulation` > 0 und ein PNG-Data-URL.
- [ ] **Step 3: Prüfen** mit `?notimer=1`: `render` liefert `passMs:null`, `gpuMs:null`, ein Bild, keinen Fehler. Mit `?fallback=1`: `info().floating === false`, `passMs` enthält `opaque`.
- [ ] **Step 4: Commit** „Messseite für reproduzierbare Renderläufe“.

### Task 4: Messlauf-Skript

**Files:**
- Create: `package.json` (`"private": true`, `"type": "module"`, `devDependencies: {"playwright-core": "1.60.0"}`, Script `"bench": "node tools/bench/run.mjs"`), `tools/bench/run.mjs`
- Modify: `.gitignore` (`node_modules/`), `README.md` (neuer Abschnitt „Messlauf“)

**Interfaces:**
- Consumes: `window.splatBench` (Task 3), `serve.py --port`.
- Produces: `node tools/bench/run.mjs [--port 8174] [--out DIR] [--only id1,id2] [--fallback]`. Schreibt `DIR/results.json` mit `{version, renderer, timer, width, height, started, stations: [{id, passMs, gpuMs, cpuMs, submitted, file}]}` und je Station `DIR/<id>.png`. Standard-`DIR`: `/tmp/splat-bench/v<version>-<YYYYMMDDTHHMMSSZ>/`. Gibt den Pfad auf stdout aus.
- `--fallback` rendert nur 3 Stationen mit `?fallback=1` und prüft: Bild nicht einfarbig, keine Konsolenfehler. Ergebnis in `DIR/fallback.json`.

- [ ] **Step 1: Implement** `run.mjs`:
  - `serve.py` auf dem Port als Kindprozess starten und auf `200` von `/` warten;
  - Chrome mit `chromium.launch({channel:'chrome', headless:false, args:['--ignore-gpu-blocklist']})`, Viewport 1500 × 700, `deviceScaleFactor: 1`;
  - `info()` prüfen, Stationen der Reihe nach rendern, PNG dekodieren und speichern;
  - Server am Ende beenden, auch bei Fehlern.
- [ ] **Step 2: Run** `npm install && node tools/bench/run.mjs --only puerto-sol-nord-0-day-0`. Expected: ein Pfad auf stdout, `results.json` mit einer Station und `passMs.accumulation > 0`, PNG 1500 × 700.
- [ ] **Step 3: Run** den vollen Lauf `node tools/bench/run.mjs`. Expected: alle Stationen, Laufzeit notieren.
- [ ] **Step 4: Fehlerfälle prüfen:**
  - Port belegt (zweiten `serve.py` auf 8174 starten): Abbruch mit „Port 8174 belegt“ und Exit-Code 2.
  - `info()` meldet nicht NVIDIA oder Größe ≠ 1500 × 700: Abbruch mit der gemeldeten Angabe und Exit-Code 2. Zum Prüfen vorübergehend `deviceScaleFactor: 2` setzen.
- [ ] **Step 5: Run** `node tools/bench/run.mjs --fallback`. Expected: `fallback.json` mit drei bestandenen Prüfungen.
- [ ] **Step 6: Commit** „Messlauf über Playwright im sichtbaren Chrome“ (`package.json`, `package-lock.json`, `.gitignore`, `tools/bench/run.mjs`, `README.md`).

### Task 5: Vergleichsskript

**Files:**
- Create: `tools/bench/compare.py`, `tools/bench/tolerance.json`
- Test: `tests/test_bench_compare.py`

**Interfaces:**
- Consumes: zwei Ergebnisordner aus Task 4.
- Produces: `python3 tools/bench/compare.py BASE NEW [--diff-dir DIR] [--tolerance FILE]`:
  - Je Station:
    - `max_diff`: größte Kanalabweichung, 0–255;
    - `over`: Anteil der Pixel, deren größte Kanalabweichung `tolerance.pixel_threshold` überschreitet;
    - `mean_diff`;
    - GPU-Zeit alt/neu und Änderung in Prozent, gesamt und je Durchgang.
  - Zusammenfassung: Median der prozentualen Änderung der Gesamt-GPU-Zeit über alle Stationen, Anzahl Stationen über Toleranz.
  - Exit-Code 0, wenn alle Stationen innerhalb der Toleranz liegen und die Stationslisten gleich sind, sonst 1.
  - Mit `--diff-dir` je Station über Toleranz ein Differenzbild (Abweichung × 8).
  - Funktionen für Tests: `image_metrics(a: np.ndarray, b: np.ndarray, pixel_threshold: int) -> dict` und `within(metrics: dict, tolerance: dict) -> bool`.
- `tolerance.json`: `{"pixel_threshold": 8, "max_over": 0.0005, "max_mean": 0.5}` als Startwerte; Task 6 legt die endgültigen Werte fest.

- [ ] **Step 1: Write the failing tests** `tests/test_bench_compare.py` (unittest, synthetische Bilder):
  - `test_identical`: gleiche Bilder ergeben `max_diff 0`, `over 0`, `mean 0`, `within` wahr.
  - `test_single_pixel`: ein Pixel um 40 verschoben ergibt `max_diff 40`, `over == 1/(w*h)`.
  - `test_below_threshold`: alle Pixel um 3 verschoben ergibt `over 0`, `mean_diff 3`, `within` falsch bei `max_mean 0.5`.
  - `test_station_mismatch`: Ordner mit unterschiedlicher Stationsliste ergeben Exit-Code 1 und nennen die fehlende `id`.
- [ ] **Step 2: Run** `python3 -m unittest tests.test_bench_compare`. Expected: FAIL (Modul fehlt).
- [ ] **Step 3: Implement** `compare.py` mit numpy und Pillow.
- [ ] **Step 4: Run** die Tests. Expected: PASS.
- [ ] **Step 5: Commit** „Vergleich zweier Messläufe: Bildgleichheit und GPU-Zeit“.

### Task 6: Baseline und Toleranz

**Files:**
- Create: `docs/bench/baseline.md`
- Modify: `tools/bench/tolerance.json`

**Interfaces:**
- Consumes: `run.mjs` (Task 4), `compare.py` (Task 5).

- [ ] **Step 1: Run** zwei volle Läufe nacheinander auf demselben Stand (A und B).
- [ ] **Step 2: Run** `python3 tools/bench/compare.py A B --diff-dir /tmp/splat-bench/rauschen`. Notieren:
  - die größten `over`- und `mean_diff`-Werte;
  - die Streuung der GPU-Zeit je Station.
  - Expected: Die Bilder sind gleich oder fast gleich. Sind sie es nicht, ist die Ursache zu finden (Aufwärmbilder, Zeitquelle), bevor es weitergeht.
- [ ] **Step 3: Toleranz festlegen:**
  - `max_over` und `max_mean` knapp über dem gemessenen Rauschen, mindestens aber die Startwerte;
  - `pixel_threshold` bleibt 8, außer das Rauschen erfordert mehr.
  - Begründung in `docs/bench/baseline.md`.
- [ ] **Step 4: Baseline dokumentieren** in `docs/bench/baseline.md`:
  - Version, GPU, Datum, Laufzeit;
  - Tabelle mit GPU-Zeit je Durchgang für eine Auswahl von 10 Stationen und dem Median über alle;
  - die drei teuersten Stationen und ihr teuerster Durchgang.

  Das ist die Grundlage für den Plan von Phase 1. Den Ordner von Lauf A als Baseline nennen.
- [ ] **Step 5: Commit** „Baseline des Messlaufs und Toleranz der Bildgleichheit“.
