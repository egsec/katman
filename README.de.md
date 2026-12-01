[English](README.md) · [Türkçe](README.tr.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md) · [Português (BR)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [한국어](README.ko.md)

# Katman

Chrome-Erweiterung, die jede beliebige Webseite (oder ein einzelnes Element der Seite) erfasst und in **geschichtete,
strukturierte Designdaten** (`katman.design/1`-JSON) umwandelt. Die erfassten Daten werden im Viewer der Erweiterung
neu gezeichnet, untersucht und als JSON / Token-CSS exportiert.

Inspiriert von der mit REA untersuchten Funktion „Seite erfassen → Designdaten" der Erweiterung
`html.to.design` (0.0.208); der Code ist von Grund auf neu geschrieben.

## Installation

1. Unter `chrome://extensions` oben rechts den **Entwicklermodus** (Geliştirici modu) aktivieren.
2. **Entpackte Erweiterung laden** (Paketlenmemiş öğe yükle) → diesen Ordner `katman/` auswählen.
3. In der Symbolleiste auf das Katman-Symbol klicken.

## Verwendung

Die Hauptaufgabe von Katman ist das **Klonen einer Website**:

1. Auf der Website, die Sie klonen möchten, auf das Katman-Symbol klicken.
2. **Bu sayfayı klonla** (Diese Seite klonen) (`Alt+Shift+C`). Das Popup zeigt die Schritte live an (15–30 s). Wenn Sie es schließen, läuft die Arbeit im Hintergrund weiter.
3. Der Klon öffnet sich in einem neuen Tab:
   - **Sonuç** (Ergebnis): wie viel Prozent Ähnlichkeit zum Original besteht; getrennt für Desktop, Tablet und Smartphone.
   - **Bu klonla ne yapabilirsiniz?** (Was können Sie mit diesem Klon tun?)
     - *Çevrimdışı kopya* (Offline-Kopie) (ZIP).
     - *Düzenlenebilir koda çevir* (In bearbeitbaren Code umwandeln) (Technologieauswahl und Claude-Code-Befehl).
   - **Görünümler** (Ansichten): nebeneinander, per Schieberegler vergleichen, Unterschiede anzeigen, Live-Klon.
   - **Ayrıntılar** (Details) (eingeklappt): Unterschiede, Designübersicht, Dateien und Grenzen.

Die Liste **Klonlarım** (Meine Klone) im Popup zeigt frühere Klone mit ihren Punktzahlen.

### Erweiterte Werkzeuge

Im eingeklappten Bereich **Gelişmiş araçlar** (Erweiterte Werkzeuge) unten im Popup befinden sich die älteren
Werkzeuge, die fürs Klonen nicht nötig sind:

| Aktion | Popup | Tastenkürzel |
| --- | --- | --- |
| Designdaten: ganze Seite | **Tasarım verisi: tüm sayfa** (Designdaten: ganze Seite) | `Alt+Shift+K` |
| Designdaten: ein Element auswählen | **Tasarım verisi: bir öğe seç** (Designdaten: ein Element auswählen) → auf das Element klicken (`↑`/`↓` übergeordnetes/untergeordnetes Element, `Enter` bestätigen, `Esc` abbrechen) | `Alt+Shift+L` |
| Animationen aufzeichnen / beenden | **Animasyonları kaydet** (Animationen aufzeichnen) → auf der Seite navigieren → **Kaydı durdur** (Aufzeichnung beenden) (oder ■ Durdur (Stopp) auf der Seite) | `Alt+Shift+M` |

Nach Abschluss der Erfassung öffnet sich der Viewer in einem neuen Tab:

- Baum der **Katmanlar** (Ebenen) (Suche/Filter), Auswahl per Klick auf der Zeichenfläche, Zoom mit `Ctrl/⌘ + Mausrad`
- **Özellikler** (Eigenschaften): Position, Größe, Füllungen, Rahmen, Ecken, Effekte, Auto-Layout, Textstil, rohes JSON
- **Token'lar** (Tokens): am häufigsten verwendete Farben, Typografie, Eckenradien, Abstände, Schatten
- **Aslıyla karşılaştır** (Mit dem Original vergleichen): legt den Screenshot vom Zeitpunkt der Erfassung darüber (im Ganzseitenmodus)
- **JSON indir** (JSON herunterladen) / **Token CSS** (`:root { --color-1: … }`)
- Eine zuvor heruntergeladene `.json`-Datei kann per Drag-and-drop in den Viewer gezogen und geöffnet werden.

Optionen (Popup):

- *Önce sayfayı kaydır* (Seite zuerst scrollen): scrollt die Seite bis ganz nach unten, um nachgeladene (Lazy-Loading-)Inhalte auszulösen.
- *Görselleri JSON'a göm* (Bilder in das JSON einbetten): bettet Bilder derselben Origin sowie `data:`- und `blob:`-Bilder als Base64 ein.
- *Başka alan adlarındaki görselleri de indir* (Auch Bilder von anderen Domains herunterladen): fragt die optionale Berechtigung `<all_urls>` an und lädt auch
  CDN-Bilder im Hintergrund herunter und bettet sie ein. Wird diese Berechtigung nicht erteilt, bleiben die Bilder als URL erhalten.
- *Hareket kaydında sekme videosunu da al* (Bei der Bewegungsaufzeichnung auch das Tab-Video aufnehmen): zeichnet mit `tabCapture` + Offscreen-Dokument das WebM-Video des Tabs auf (standardmäßig aktiviert).

## Bewegungsaufzeichnung

Dient dazu, die Animationen von Websites zu extrahieren, die mit der Maus voranschreiten und per Scrollen abgespielt werden
(z. B. landonorris.com: GSAP + ScrollTrigger, Lenis, Three.js, Rive). Die Aufzeichnung dauert höchstens 60 s; unten rechts auf der Seite
erscheinen die Dauer und die Schaltfläche **■ Durdur** (■ Stopp) (diese Schaltfläche ist auch im Video sichtbar).

Während der Aufzeichnung wird Folgendes gesammelt (`doc.motion`, `katman.motion/1`):

- **Eingaben**: Mausposition, Klicks, Mausrad, Scrollen, die Ebene unter dem Mauszeiger. Die Tastatur wird nicht aufgezeichnet.
- **Elementspuren**: für jedes sich bewegende Element Boxmittelpunkt, Größe, Transformationsmatrix (a, b, c, d),
  Deckkraft sowie Änderungen von `clip-path`/`filter`/Farbe (~30 fps, nur bei Änderung). Kandidaten sind Elemente mit
  `transform`, `fixed`/`sticky`-Positionierung oder `will-change`, Elemente mit laufender CSS-Animation,
  von GSAP gesteuerte Elemente sowie Elemente, deren `style`/`class` sich während der Aufzeichnung ändert.
- **CSS / WAAPI**: alle Animationen und Übergänge über `document.getAnimations()`; Keyframes, Timing,
  scroll-/view-timeline; die `@keyframes`-Quelle, sofern lesbar.
- **GSAP** (aus der MAIN-World der Seite, `content/main-probe.js`): alle Tweens/Timelines, ScrollTrigger
  (Trigger, start/end, scrub, pin), während der Aufzeichnung erzeugte Tweens (durch die Maus ausgelöste `gsap.to`-Aufrufe,
  mit ihrer Anzahl) und GSAP-Ziele aus dem `_gsap`-Cache. Fehlt `window.gsap` (gebündelte
  Websites), wird von einer ScrollTrigger-/Tween-Instanz in den globalen Werten zur Wurzel-Timeline hochgegangen.
- **Lenis**-Einstellungen, JSON-Daten von **Lottie**-Animationen, **Canvas**-Elemente (Rive-/WebGL-Schätzung und
  `data-rive-*`-Konfiguration in übergeordneten Elementen).
- **Dateien**: `.riv`, `.glb/.gltf`, HDR, KTX2, Draco, Lottie, Spline, Video, Wasm, Skript- und Stildateien.
  Sie werden im Viewer einzeln oder gesammelt heruntergeladen (`İndirilenler/katman/<alan adı>/`).
- **Tab-Video**: Da Canvas-/WebGL-/Rive-Inhalte nicht aus dem DOM rekonstruiert werden können, wird es im Viewer
  in den Viewport-Rahmen eingepasst und synchron zur Timeline abgespielt; es kann als `.webm` heruntergeladen werden.

Im Viewer öffnen sich unten die **Timeline** (Abspielen/Pause `Leertaste`, Geschwindigkeit, Mauszeigerspur, Viewport-Verfolgung,
Video) und der Tab **Hareket** (Bewegung). Die Spuren werden auf den Ebenen erneut abgespielt. Für jedes Element wird
analysiert, wovon die Bewegung abhängt (`viewer/motion.js`): Maus x/y (mit Verzögerung und px/px-Verhältnis,
z. B. Verfolgung per Lerp), Scrollen (Parallax-Verhältnis), am Bildschirm fixiert (fixed/sticky/pin), nichtlineares
Scrollen/Maus, durch Scrollen ausgelöst, Hover, Klick oder selbstständig (Zeit). Die Position
wird relativ zum nächsten verfolgten Vorfahren gemessen; Kinder, die sich nur mit ihrem Vorfahren bewegen, werden nicht gesondert aufgeführt.

## Website klonen (ohne KI)

Verwandelt die Seite in eine **originalgetreue Kopie**, die auch ohne Internet geöffnet werden kann, und misst, wie
ähnlich die Kopie dem Original ist. Es wird keine KI verwendet; alles geschieht lokal im Browser.

Entworfen nach Untersuchung des Ablaufs „Website neu erstellen" von Craft Anything (0.6.1, MIT OR Apache-2.0).
Craft misst das Original (Erfassungspaket), lässt den Code von einer KI neu schreiben
und misst die Kopie anschließend mit demselben Verfahren erneut, um zu vergleichen. Katman friert statt des Neuschreibens
den gerenderten Zustand der Seite ein; Erfassungspaket und Vergleich folgen derselben Logik.

Ablauf (`background/clone.js`):

1. **Vorbereitung:** An den Tab wird `chrome.debugger` angehängt (über dem Tab erscheint die Leiste „wird debuggt").
   Die Seite wird höchstens 6 s gescrollt, nachgeladene Bilder werden geladen.
2. **Einfrieren (A)** — `content/clone.js`:
   - `<script>`, `on*`-Event-Handler, `javascript:`-Links, CSP-/Refresh-Metas werden verworfen.
   - Das eigene CSS der Seite bleibt samt Media Queries erhalten, sodass sich auch der Klon an die Bildschirmbreite anpasst.
   - Mit CSS-in-JS per `insertRule` erzeugte Regeln und `adoptedStyleSheets` werden in Text ausgegeben.
   - Offenes und geschlossenes (`chrome.dom`) Shadow DOM wird als `<template shadowrootmode>` geschrieben.
   - Canvas-Elemente werden in PNG umgewandelt, Bilder werden auf die aktuell gewählte Quelle (`currentSrc`) festgelegt.
   - Formularwerte und der Inhalt von `textarea` werden nicht übernommen.
3. **Dateien:** CSS-, Font-, Bild- und Mediendateien werden nacheinander auf diesen Wegen heruntergeladen: zuerst der Browser-Cache
   (`Page.getResourceContent`), dann normales `fetch`, zuletzt das nicht an CORS scheiternde
   `Network.loadNetworkResource`. `url()` und `@import` innerhalb von CSS werden
   in lokale Dateinamen umgewandelt. Grenzen: 30 MB pro Datei, insgesamt 300 MB.
4. **Erfassungspaket (B)** — `lib/clone-scripts.js`: Es wird eine Designübersicht erstellt: Farben, Fonts,
   Abstände, Ecken, Schatten, `:root`-Variablen, Breakpoints, Gliederungen, Links
   und Formulare (ohne Werte). Danach wird bei den Breiten 1440 / 768 / 390 px
   (`Emulation.setDeviceMetricsOverride`) für jede einzelne:
   - das Layout gemessen (Seitenlänge, H1/H2/Textgrößen, Innenabstand jedes Abschnitts, Abstand,
     Inhaltsspalte und Anzahl der Elemente pro Zeile),
   - ein ganzseitiges PNG aufgenommen (höchstens 12.000 px),
   - mit einem zweiten Bild nach 1,5 s werden sich selbstständig verändernde Stellen (Noise-Maske) ermittelt.
5. **Vergleich (C)** — `lib/compare.js`: Der Klon wird in `clone/frame.html` geöffnet, bei denselben Breiten
   mit denselben Skripten gemessen und aufgenommen. Dafür wird kurzzeitig ein Tab geöffnet und
   wieder geschlossen. Es werden zwei Punktzahlen berechnet; sich selbstständig verändernde Kacheln zählen nicht:
   - **Layout-Ähnlichkeit:** Anteil der 16-px-Kacheln mit übereinstimmender Durchschnittsfarbe.
   - **Wahrnehmungsähnlichkeit:** SSIM über die Helligkeit mit 8×8-Blöcken.

   Außerdem werden Layoutunterschiede (Schriftgröße, Anzahl der Abschnitte, Innenabstand, Spaltenanzahl, Höhe,
   horizontaler Überlauf) und im Klon nicht ladbare Fonts aufgelistet.

Danach öffnet sich der **Klon-Viewer** (`clone/clone.html`):

- Ansichten je nach Breite: nebeneinander / Schieberegler / Differenzkarte / Live-Klon.
- Gesamt- und breitenbezogene Punktzahlen, Liste der Unterschiede, Designübersicht, Grenzen.
- **ZIP herunterladen:**
  ```
  index.html                  skriptlose, eingefrorene Seite (direkt von der Festplatte zu öffnen)
  assets/                     CSS, Fonts, Bilder, Medien
  README.md                   Designübersicht, Layout bei jeder Breite, Vergleich
  capture/capture.json        katman.clone/1: design, layouts, screenshots, files, limitations, compare
  capture/screenshot-<w>.png  Original, ganze Seite
  capture/noise-<w>.png       sich selbstständig verändernde Stellen (weiße Kacheln)
  capture/clone-<w>.png       Klon, ganze Seite
  capture/compare.json        Punktzahlen und Unterschiede
  ```
- **Yeniden karşılaştır** (Erneut vergleichen) und **Klonu aç** (Klon öffnen) (Vorschau der ganzen Seite).

### Live-Zeichnungen (WebGL-Recorder)

Bei manchen Websites sind Überschriften oder Hintergründe keine Bilder: Sie werden mit JavaScript und WebGL
live im Browser gezeichnet und reagieren auf die Maus. Ein eingefrorener Klon kann diese nur als einzelnes Bild
speichern. Deshalb geht das Klonen einen Schritt weiter, wenn die Seite ein Canvas enthält
(`background/webgl.js`, `lib/webgl-hook.js`):

1. Vor dem Code der Website wird ein Hook eingefügt, und die Seite wird **einmal neu geladen**. Der Hook beobachtet die Aufrufe an
   WebGL, ohne sie zu verändern:
   - Quellen der Shader,
   - Uniforms und ihre Werte über die Zeit,
   - Texturen (Bild, in das Canvas geschriebener Text, Video),
   - Zeichenzahlen und Mausbewegungen.
2. Für jedes zeichnende, sichtbare WebGL-Canvas (höchstens 3) wird die Maus programmatisch an diese Positionen
   bewegt: außerhalb, Mitte, links, rechts, oben, unten. An jeder Position werden das Bild des Canvas und die Uniform-Werte
   erfasst. Außerdem wird gemessen, wie sich die Werte nach einer Bewegung einpendeln und was sich bei ruhender Maus
   mit der Zeit verändert.
3. Analyse ohne KI:
   - Uniform-Komponenten werden linear an die x/y-Position der Maus angepasst (Steigung, Konstante, r).
   - Glättungsdauer und Lerp-Koeffizient bei 60 fps werden berechnet.
   - Der Anstieg pro Sekunde bei zeitabhängigen Werten wird ermittelt.
   - Von der Maus veränderte Matrizen (Objekt dreht/neigt sich) werden markiert.
   - Die Bibliothek wird erkannt: Three.js, PixiJS, OGL usw.

Der Ordner `capture/webgl/` im ZIP:

```
README.md               pro Canvas: Position, Programme, Mausreaktion, Glättung, Zeit, Texturen
webgl.json              alle Daten (Uniform-Timeline, Beispiele, Beziehungen)
shaders/program-N.vert|frag
textures/texture-N.png  Kopie der Canvas-/Bitmap-Texturen (Bildtexturen liegen in assets/)
interaction/canvas-N-<konum>.png, canvas-N-time-<i>.png
```

Dem Claude-Code-Prompt wird der Abschnitt „Canlı çizimler" (Live-Zeichnungen) hinzugefügt: Der Effekt soll nicht mit einem statischen Bild abgetan, sondern
mit denselben Shadern und den gemessenen Werten neu aufgebaut werden. `capture/check.mjs` bewegt außerdem bei
Desktop-Breite die Maus an dieselben Positionen und vergleicht an jeder Position denselben Bereich mit dem Original
(im Bericht die Tabelle „Canlı çizimler" (Live-Zeichnungen)).

Grenzen:
- Das JavaScript, das die Werte berechnet, wird nicht aufgezeichnet, sondern aus den Messungen abgeleitet.
- OffscreenCanvas in Workern und iframes von anderen Origins werden nicht erfasst.
- Nichtlineare Reaktionen sind nur Näherungen.
- Während der Aufzeichnung wird der Tab einmal neu geladen.

### Mit Claude Code neu aufbauen

Der eingefrorene Klon ist originalgetreu, aber nicht bearbeitbar: Er enthält das minifizierte CSS der Website und
hat kein JavaScript. Für einen sauberen, bearbeitbaren Quellcode wird im Viewer eine Technologie
ausgewählt und auf die Schaltfläche **Prompt'u kopyala** (Prompt kopieren) gedrückt. Optionen: reines HTML+CSS, React+Vite+Tailwind,
Next.js+Tailwind, Astro. Derselbe Prompt liegt auch als `PROMPT.md` im ZIP (`lib/clone-prompt.js`):

```
unzip site-klon.zip -d site && cd site
claude "$(cat PROMPT.md)"
```

Der Prompt wurde in Anlehnung an die Builder-Anweisung von Craft Anything geschrieben:

- Er sagt, was sich im Ordner befindet und was für welchen Wert die Quelle ist.
- Er verlangt, dass Werte unverändert aus `capture.json` übernommen, dieselben Fonts und dieselben Breakpoints
  verwendet werden und die Seite auf dem Smartphone nicht zur Seite verrutscht.
- Er verlangt, dass minifiziertes CSS nicht eingefügt wird.
- Er liefert eine Übersicht der Seite: Designwerte, Layout-Tabelle je Breite und Abschnittsliste.
- Er definiert eine Arbeitsschleife.

Das Werkzeug der Schleife ist **`capture/check.mjs`** im ZIP: derselbe Mess- und Vergleichscode
von Katman, mit Playwright. Claude Code führt in jeder Runde Folgendes aus:

```
npm i -D playwright            # einmalig; falls kein Google Chrome vorhanden: npx playwright install chromium
node capture/check.mjs http://localhost:4173
```

Das Werkzeug misst die aufgebaute Website bei 1440 / 768 / 390 px mit demselben Verfahren wie das Original. Die Ergebnisse
schreibt es in die Datei `checks/report.md`: Layout- und Wahrnehmungsähnlichkeit, Unterschiede (Schriftgrößen,
Innenabstand/Abstand/Höhe der Abschnitte, Elemente pro Zeile, seitlicher Überlauf) und Seitenfehler.
Außerdem erzeugt es die Bilder `checks/build-<w>.png` und `checks/diff-<w>.png`.
Das Ziel im Prompt: bei jeder Breite mindestens 95 % Ähnlichkeit, höchstens 6 Runden.
Mit `KATMAN_CHROME=/yol/chrome` kann auch ein anderer Browser angegeben werden.

**Berechtigung:** Das Klonen verwendet die Berechtigung `debugger`. Da sich diese Berechtigung nicht optional machen lässt, erscheint bei der Installation
die Warnung „Zugriff auf das Debugger-Backend der Seite". Der Debugger wird nur während des Klonens
und des Vergleichs angehängt; die anderen Erfassungsmodi verwenden ihn nicht. Ist im Tab
DevTools geöffnet, startet das Klonen nicht.

**Grenzen des Klons:**

- Der Klon ist eine Momentaufnahme; das JavaScript der Website läuft nicht. Menüs, Karussells, Tabs und
  In-Page-Anwendungen bleiben in dem Zustand, in dem sie erfasst wurden.
- Erhalten bleiben: CSS-Hover-/Focus-Zustände, Media Queries, CSS-Animationen. Nicht erhalten bleiben:
  per Skript erzeugte Animationen (GSAP usw.).
- Inline-Stile, die ein Skript abhängig von der aktuellen Breite geschrieben hat, stimmen nur bei der Breite der Erfassung.
  Der Vergleich zeigt solche Unterschiede in der Tablet-/Smartphone-Punktzahl.
- `srcset` wird entfernt; das Bild wird auf die Auswahl zum Zeitpunkt der Erfassung festgelegt.
- Nicht kopiert werden: ausschließlich über die JS-`FontFace`-API hinzugefügte Fonts, das Innere von iframes (wird
  live geladen), WebGL-Canvas-Elemente (bleiben leer, wenn der Zeichenpuffer nicht erhalten bleibt).
- Die Kopie der Website eines anderen dient der persönlichen Untersuchung und Archivierung; eine Veröffentlichung kann das Urheberrecht verletzen.

## Wie es funktioniert

```
popup / kısayol ──► background.js (service worker)
                      │  chrome.scripting.executeScript(content/capture.js)  [activeTab]
                      ▼
                 content/capture.js  (sayfada, izole dünyada)
                      │  DOM gezintisi + getComputedStyle + Range dikdörtgenleri
                      │  → katman.design/1 belgesi
                      ▼  chrome.runtime.sendMessage
                 background.js ── uzak görselleri göm (izin varsa)
                      │          ── IndexedDB'ye kaydet (lib/db.js)
                      ▼
                 viewer/viewer.html?id=…  ── render.js ile yeniden çiz
```

`html.to.design` erledigt dieselbe Aufgabe mit `chrome.debugger` (CDP: `DOM.getBoxModel`,
`CSS.getPlatformFontsForNode`…). Katman verzichtet bewusst auf die **Debugger-Berechtigung**:
Die Geometrie wird mit `getBoundingClientRect` / `Range.getClientRects`, die Stile
mit `getComputedStyle` gelesen. Der Preis dafür ist, dass die Position von Pseudo-Elementen und Listenmarkierungen
nur angenähert ist (`approximate: true`).

Wichtige Details:

- **Text**: Textknoten, die im Inline-Fluss über mehrere Zeilen laufen, werden per binärer Suche über die Zeichen-Rechtecke
  Zeile für Zeile in getrennte Ebenen aufgeteilt (gemeinsame Kennung `lineGroup`). Absätze, die der einzige Inhalt eines Blocks sind,
  bleiben als eine einzige, mehrzeilige Ebene erhalten. Bei einer expliziten `line-height` wird die Box
  um das Half-Leading korrigiert.
- **Farben**: Formate wie `oklch()`, `color()`, `lab()` werden auf ein 1×1-Canvas gemalt und auf sRGB reduziert.
- **Inline-Elemente**: `<span>`, `<a>` und Ähnliches ohne eigene Box erzeugen keine Ebene; ihre Kinder werden an den übergeordneten Frame weitergereicht.
- **SVG**: `currentColor` wird auf die aufgelöste Farbe festgelegt. Im Viewer wird es mit `<img>`
  angezeigt, damit Skripte der Seite nicht im Origin der Erweiterung laufen können.
- Iframes derselben Origin und der Inhalt von offenem Shadow DOM werden durchlaufen. Iframes auf anderen Domains bleiben als Platzhalter erhalten.

## Schema `katman.design/1` (Zusammenfassung)

```jsonc
{
  "schema": "katman.design/1",
  "coordinateSpace": "parent",          // x/y relativ zum übergeordneten Knoten
  "source": { "url", "title", "capturedAt", "mode": "full|selection",
              "viewport": { "width", "height", "devicePixelRatio" }, "scroll", "colorScheme",
              "viewportScreenshot"? },
  "root": Node,
  "tokens": { "colors", "typography", "radii", "spacing", "shadows" },
  "assets": { "images": { "img1": { "url", "dataUrl"?, "width", "height", "embedded"? } } },
  "fonts": ["Inter 400 normal", …],
  "stats": { "nodes", "elements", "textLayers", "images", "vectors", "truncated", … },
  "limitations": ["…"]
}

Node = {
  "id", "type": "FRAME|TEXT|IMAGE|VECTOR", "name", "tag"?,
  "x", "y", "width", "height", "rotation"?, "transform"?, "opacity", "visible"?,
  "fills"?: [ {type:"SOLID", color:{r,g,b,a}} | {type:"GRADIENT_LINEAR", gradient:{angle, stops}, css}
            | {type:"GRADIENT_RADIAL|GRADIENT_ANGULAR", css} | {type:"IMAGE", assetId, scaleMode} ],
  "strokes"?: { uniform:true, width, style, color } | { uniform:false, top, right, bottom, left },
  "cornerRadius"?: number | { topLeft, topRight, bottomRight, bottomLeft },
  "effects"?: [ {type:"DROP_SHADOW|INNER_SHADOW", color, offset, radius, spread} | {type:"LAYER_BLUR|BACKGROUND_BLUR", radius} ],
  "mask"?: { assetId | css, size, position, repeat },
  "layout"?: { mode:"HORIZONTAL|VERTICAL", gap, padding, justifyContent, alignItems, wrap }
           | { mode:"GRID", columns, rows, gap, padding },
  "clipsContent"?, "positioning"?: "ABSOLUTE|FIXED|STICKY", "zIndex"?, "link"?, "pseudo"?, "approximate"?,
  // TEXT
  "characters", "lineCount", "lineGroup"?, "autoResize",
  "style": { fontFamily, fontStack, fontSize, fontWeight, fontStyle, lineHeight, letterSpacing,
             textAlign, textDecoration, textCase, whiteSpace, lang },
  // VECTOR
  "svg",
  "children"?: [Node]
}
```

Die Feldnamen wurden so nah an der Figma-API gewählt, dass eine künftige Figma-Erweiterung dieses JSON direkt auf
Aufrufe von `figma.createFrame()` / `createText()` abbilden kann.

## Bekannte Einschränkungen

- Nur für die Seite geladene Webfonts werden mit ihren Namen gespeichert; besitzt der Viewer diese
  Fonts nicht, können die Textbreiten leicht abweichen.
- Pseudo-Elemente mit `counter()` / `attr()`-Inhalt und mit `position: fixed` werden übersprungen.
- 3D-Transformationen werden nur als CSS-Text gespeichert. Die Position der Kinder eines
  transformierten übergeordneten Elements ist angenähert.
- Eine Erfassung enthält höchstens 20.000 Ebenen (`stats.truncated`).
- Chrome-interne Seiten (`chrome://`) und der Web Store können nicht erfasst werden.
- Bewegungsaufzeichnung: Nach Aufzeichnungsbeginn dem DOM hinzugefügte Elemente sind nicht im Snapshot enthalten und
  können daher nicht erneut abgespielt werden (sie erscheinen nur in der Analyse). Die Wiedergabe ist 2D; die Perspektive von `matrix3d`
  wird verworfen. Es werden höchstens 1.500 Elemente verfolgt.
- Interne Zustände von WebGL-Shadern, Three.js-Szenen und Rive-State-Machines werden nicht gelesen; stattdessen werden
  die Dateien `.glb`/`.riv` und das Tab-Video aufgenommen.
- Das Tab-Video kann gestartet werden, wenn die Erweiterung in diesem Tab über das Popup oder ein Tastenkürzel aufgerufen wird
  (Regel von `tabCapture`). Wechselt der Tab in den Hintergrund, bleiben die Videobilder stehen.

## Verantwortungsvolle Nutzung

Katman kann die Websites anderer erfassen und kopieren. Verwenden Sie es nur für Inhalte, die Ihnen gehören oder für die Sie
eine Erlaubnis haben; die Einhaltung von Urheberrecht und Nutzungsbedingungen der Website liegt bei Ihnen.
Die Autoren haften nicht für Missbrauch.

## Lizenz

[MIT](LICENSE)
