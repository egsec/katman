[English](README.md) · [Türkçe](README.tr.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md) · [Português (BR)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [한국어](README.ko.md)

# Katman

A Chrome extension that captures any web page (or a single element on the page) and turns it into
**layered, structured design data** (`katman.design/1` JSON). The captured data is redrawn in the
extension's viewer, inspected, and exported as JSON / token CSS.

It is inspired by the "capture page → design data" feature of the `html.to.design` (0.0.208) extension, which was examined with REA; the code is written from scratch.

## Installation

1. Go to `chrome://extensions` → turn on **Developer mode** at the top right.
2. **Load unpacked** → select this `katman/` folder.
3. Click the Katman icon in the toolbar.

## Usage

Katman's main job is **cloning a site**:

1. Click the Katman icon on the site you want to clone.
2. **Bu sayfayı klonla** (Clone this page) (`Alt+Shift+C`). The popup shows the steps live (15–30 s). If you close it, the job keeps running in the background.
3. The clone opens in a new tab:
   - **Sonuç** (Result): how much it resembles the original, as a percentage; separately for desktop, tablet and phone.
   - **Bu klonla ne yapabilirsiniz?** (What can you do with this clone?)
     - *Çevrimdışı kopya* (Offline copy) (ZIP).
     - *Düzenlenebilir koda çevir* (Convert to editable code) (technology choice and Claude Code command).
   - **Görünümler** (Views): side by side, swipe to compare, show differences, live clone.
   - **Ayrıntılar** (Details) (collapsed): differences, design summary, files and limits.

The **Klonlarım** (My clones) list in the popup shows old clones with their scores.

### Advanced tools

The collapsed **Gelişmiş araçlar** (Advanced tools) section at the bottom of the popup holds the older
tools that are not needed for cloning:

| Action | Popup | Shortcut |
| --- | --- | --- |
| Design data: whole page | **Tasarım verisi: tüm sayfa** (Design data: whole page) | `Alt+Shift+K` |
| Design data: pick an element | **Tasarım verisi: bir öğe seç** (Design data: pick an element) → click the element (`↑`/`↓` parent/child element, `Enter` confirm, `Esc` cancel) | `Alt+Shift+L` |
| Record / stop animations | **Animasyonları kaydet** (Record animations) → browse the page → **Kaydı durdur** (Stop recording) (or ■ Durdur (Stop) on the page) | `Alt+Shift+M` |

When the capture finishes, the viewer opens in a new tab:

- **Layers** tree (search/filter), selection by clicking on the canvas, zoom with `Ctrl/⌘ + wheel`
- **Properties**: position, size, fills, border, corners, effects, auto-layout, text style, raw JSON
- **Tokens**: most used colors, typography, corner radii, spacing, shadows
- **Compare with original**: overlays the screenshot taken at capture time (in whole-page mode)
- **Download JSON** / **Token CSS** (`:root { --color-1: … }`)
- A previously downloaded `.json` file can be dragged into the viewer to open it.

Options (popup):

- *Scroll the page first*: scrolls the page to the end to trigger lazy-loaded content.
- *Embed images in the JSON*: embeds same-origin, `data:` and `blob:` images as base64.
- *Also download images from other domains*: asks for the optional `<all_urls>` permission and
  also downloads and embeds CDN images in the background. If this permission is not granted, images stay as URLs.
- *Also capture tab video during motion recording*: records the tab's WebM video with `tabCapture` + an offscreen document
  (on by default).

## Motion recording

For extracting the animations of sites that follow the mouse and play with scrolling (e.g. landonorris.com: GSAP + ScrollTrigger,
Lenis, Three.js, Rive). A recording lasts at most 60 s; the duration and a **■ Durdur** (Stop) button appear at the bottom
right of the page (this button is also visible in the video).

What is collected during the recording (`doc.motion`, `katman.motion/1`):

- **Inputs**: mouse position, clicks, wheel, scroll, the layer under the cursor. The keyboard is not recorded.
- **Element traces**: for every moving element, its box center, size, transform matrix (a, b, c, d),
  opacity, and `clip-path`/`filter`/color changes (~30 fps, only when changed). Candidate elements:
  those with a `transform`, `fixed`/`sticky` positioning or `will-change`, those running a CSS animation,
  those controlled by GSAP, and those whose `style`/`class` changes during the recording.
- **CSS / WAAPI**: all animations and transitions via `document.getAnimations()`; keyframes, timing,
  scroll/view-timeline; the `@keyframes` source if it is readable.
- **GSAP** (from the page's MAIN world, `content/main-probe.js`): all tweens/timelines, ScrollTriggers
  (trigger, start/end, scrub, pin), tweens opened during the recording (mouse-triggered `gsap.to`
  calls, with their counts) and GSAP targets from the `_gsap` cache. If `window.gsap` is missing (bundled
  sites), the root timeline is reached from a ScrollTrigger/tween instance found in global values.
- **Lenis** settings, the JSON data of **Lottie** animations, **canvas**es (Rive/WebGL guess and
  the `data-rive-*` configuration on parent elements).
- **Files**: `.riv`, `.glb/.gltf`, HDR, KTX2, Draco, Lottie, Spline, video, wasm, script and style
  files. They are downloaded from the viewer one by one or in bulk (`Downloads/katman/<domain>/`).
- **Tab video**: since canvas/WebGL/Rive content cannot be reproduced from the DOM, it is fitted to the
  viewport frame in the viewer and played in sync with the timeline; it can be downloaded as `.webm`.

In the viewer, a **timeline** (play/pause `Space`, speed, cursor trace, viewport
tracking, video) and a **Motion** tab open at the bottom. The traces are replayed on the layers. For each element,
what the motion depends on is analyzed (`viewer/motion.js`): mouse x/y (with lag and px/px ratio,
e.g. following with lerp), scroll (parallax ratio), fixed to the screen (fixed/sticky/pin), nonlinear
scroll/mouse, triggered by scrolling, hover, click, or on its own (time). Position
is measured relative to the nearest tracked ancestor; children that only move together with their ancestor are not listed separately.

## Clone the site (without AI)

Turns the page into an **exact copy** that also opens without internet, and measures how much
the copy resembles the original. It uses no AI; everything happens locally in the browser.

It was designed by studying Craft Anything's (0.6.1, MIT OR Apache-2.0) "rebuild a website" flow. Craft measures the original (capture bundle), has an AI rewrite the code,
then re-measures the copy with the same method and compares. Instead of the rewrite step, Katman freezes
the rendered state of the page; the capture bundle and the comparison follow the same logic.

The flow (`background/clone.js`):

1. **Preparation:** `chrome.debugger` is attached to the tab (a "debugging" bar appears
   on top of the tab). The page is scrolled for at most 6 s, and lazy-loaded images are loaded.
2. **Freezing (A)** — `content/clone.js`:
   - `<script>`, `on*` event handlers, `javascript:` links, CSP/refresh metas are discarded.
   - The page's own CSS is kept together with its media queries, so the clone also adapts to the screen width.
   - Rules added with `insertRule` by CSS-in-JS and `adoptedStyleSheets` are dumped to text.
   - Open and closed (`chrome.dom`) shadow DOM is written out as `<template shadowrootmode>`.
   - Canvases are converted to PNG, images are pinned to the currently selected source (`currentSrc`).
   - Form values and `textarea` contents are not taken.
3. **Files:** CSS, font, image and media files are downloaded in this order of methods: first the browser
   cache (`Page.getResourceContent`), then a normal `fetch`, and last `Network.loadNetworkResource`, which is not blocked by CORS.
   `url()` and `@import`s inside CSS are
   converted to local file names. Limits: 30 MB per file, 300 MB total.
4. **Capture bundle (B)** — `lib/clone-scripts.js`: A design summary is extracted: colors, fonts,
   spacing, corners, shadows, `:root` variables, breakpoints, outlines, links
   and forms (excluding values). Then at widths of 1440 / 768 / 390 px
   (`Emulation.setDeviceMetricsOverride`), for each one:
   - the layout is measured (page height, H1/H2/text sizes, each section's padding, gap,
     content column and number of items per row),
   - a full-page PNG is taken (at most 12,000 px),
   - after 1.5 s a second image is taken to find the places that change on their own (noise mask).
5. **Comparison (C)** — `lib/compare.js`: The clone is opened in `clone/frame.html`, measured with the same scripts
   at the same widths and a screenshot is taken. For this, a tab is briefly opened
   and closed. Two scores are computed, and frames that change on their own are not counted:
   - **Layout similarity:** the share of 16 px squares whose average color matches.
   - **Perceptual similarity:** SSIM with 8×8 blocks over luminance.

   Layout differences (font size, number of sections, padding, number of columns, height,
   horizontal overflow) and fonts that failed to load in the clone are also listed.

When finished, the **clone viewer** (`clone/clone.html`) opens:

- Side-by-side / slider / difference map / live clone views by width.
- Overall and per-width scores, list of differences, design summary, limits.
- **Download ZIP:**
  ```
  index.html                  script-free, frozen page (opens directly from disk)
  assets/                     CSS, font, image, media
  README.md                   design summary, layout at each width, comparison
  capture/capture.json        katman.clone/1: design, layouts, screenshots, files, limitations, compare
  capture/screenshot-<w>.png  original, full page
  capture/noise-<w>.png       places that change on their own (white squares)
  capture/clone-<w>.png       clone, full page
  capture/compare.json        scores and differences
  ```
- **Yeniden karşılaştır** (Compare again) and **Klonu aç** (Open clone) (full-page preview).

### Live drawings (WebGL recorder)

On some sites, headings or backgrounds are not images: they are drawn live in the browser with
JavaScript and WebGL and react to the mouse. A frozen clone can only
keep them as a single frame. So when the page has a canvas, cloning takes one more step
(`background/webgl.js`, `lib/webgl-hook.js`):

1. A hook that runs before the site's code is injected and the page is **reloaded once**. The hook
   observes calls going to WebGL without altering them:
   - shader sources,
   - uniforms and their values over time,
   - textures (image, text written to canvas, video),
   - draw counts and mouse movements.
2. For every visible WebGL canvas that draws (at most 3), the mouse is moved programmatically to these positions:
   outside, center, left, right, top, bottom. At each position, the canvas image and uniform
   values are taken. Also, how values settle after a movement and what changes over time
   while the mouse is still are measured.
3. Analysis without AI:
   - Uniform components are fitted linearly to the mouse x/y position (slope, constant, r).
   - The smoothing duration and the lerp coefficient at 60 fps are computed.
   - The per-second increase of values that change over time is found.
   - Matrices that change with the mouse (an object rotating/tilting) are flagged.
   - The library is detected: Three.js, PixiJS, OGL, etc.

The `capture/webgl/` folder in the ZIP:

```
README.md               per canvas: position, programs, mouse response, smoothing, time, textures
webgl.json              all data (uniform timeline, samples, relationships)
shaders/program-N.vert|frag
textures/texture-N.png  copy of canvas/bitmap textures (image textures are in assets/)
interaction/canvas-N-<position>.png, canvas-N-time-<i>.png
```

A "Canlı çizimler" (Live drawings) section is added to the Claude Code prompt: it asks Claude to rebuild the effect with the same
shaders and measured values instead of settling for a static image. `capture/check.mjs` also moves the mouse
to the same positions at desktop width and compares the same region with the original at each position
("Canlı çizimler" table in the report).

Limits:
- The JavaScript that computes the values is not recorded; it is inferred from the measurements.
- OffscreenCanvas inside workers and cross-origin iframes are not recorded.
- Nonlinear responses are approximate.
- The tab is reloaded once during recording.

### Rebuild with Claude Code

The frozen clone is exact but not editable: it contains the site's minified CSS
and has no JavaScript. For clean, editable source code, a technology
is chosen in the viewer and the **Prompt'u kopyala** (Copy prompt) button is pressed. Options: plain HTML+CSS, React+Vite+Tailwind,
Next.js+Tailwind, Astro. The same prompt also comes in the ZIP as `PROMPT.md` (`lib/clone-prompt.js`):

```
unzip site-klon.zip -d site && cd site
claude "$(cat PROMPT.md)"
```

The prompt was written using Craft Anything's builder instruction as a model:

- It says what is in the folder and which file is the source for which value.
- It asks for values to be taken exactly from `capture.json`, the same fonts and the same breakpoints to be
  used, and no sideways shift on phones.
- It asks for the minified CSS not to be pasted.
- It gives a summary of the page: design values, a per-width layout table and the section list.
- It defines a working loop.

The loop's tool is **`capture/check.mjs`** in the ZIP: the very same measurement and comparison code as Katman's,
with Playwright. In each round Claude Code runs this:

```
npm i -D playwright            # once; if Google Chrome is missing: npx playwright install chromium
node capture/check.mjs http://localhost:4173
```

The tool measures the built site at 1440 / 768 / 390 px with the same method as the original. It writes the results to
`checks/report.md`: layout and perceptual similarity, differences (font sizes,
section padding/gap/height, items per row, sideways overflow) and page errors.
It also produces `checks/build-<w>.png` and `checks/diff-<w>.png` images.
The target in the prompt: at least 95% similarity at every width, at most 6 rounds.
Another browser can be supplied with `KATMAN_CHROME=/path/chrome`.

**Permission:** Cloning uses the `debugger` permission. Since this permission cannot be made optional, the install shows
the warning "access the page debugger backend". The debugger is attached only during cloning
and comparison; the other capture modes do not use it. If DevTools is open
in the tab, cloning does not start.

**Limits of the clone:**

- The clone is a snapshot; the site's JavaScript does not run. Menus, carousels, tabs and
  in-page apps stay in the state in which they were captured.
- Preserved: CSS hover/focus states, media queries, CSS animations. Not preserved:
  script-driven animations (GSAP etc.).
- Inline styles that a script writes according to the current width are correct only at the width where they were captured.
  The comparison shows such differences in the tablet/phone score.
- `srcset` is removed; the image is pinned to the selection at capture time.
- Not copied: fonts added only via the JS `FontFace` API, the inside of iframes (loaded
  live), WebGL canvases (left blank if the drawing buffer is not preserved).
- A copy of someone else's site is for personal study and archiving; publishing it may infringe copyright.

## How it works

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

`html.to.design` does the same job with `chrome.debugger` (CDP: `DOM.getBoxModel`,
`CSS.getPlatformFontsForNode`…). Katman deliberately **does not ask for the debugger permission**:
geometry is read with `getBoundingClientRect` / `Range.getClientRects`, styles
with `getComputedStyle`. The cost of this is that the positions of pseudo-elements and list markers
are approximate (`approximate: true`).

Important details:

- **Text**: Text nodes that span multiple lines in inline flow are split into separate layers line by line
  by binary search over character rectangles (shared `lineGroup` id). Paragraphs that are the block's only content stay as a single
  multi-line layer. If there is an explicit `line-height`, the box is corrected
  by the half-leading.
- **Colors**: Formats such as `oklch()`, `color()`, `lab()` are painted onto a 1×1 canvas and reduced to sRGB.
- **Inline elements**: `<span>`, `<a>` and the like that have no box produce no layer; their children are passed up to the parent frame.
- **SVG**: `currentColor` is pinned to the resolved color. In the viewer it is
  shown with `<img>`, so scripts from the page cannot run in the extension's origin.
- Same-origin iframes and open shadow DOM content are traversed. Iframes on other domains stay as placeholders.

## `katman.design/1` schema (summary)

```jsonc
{
  "schema": "katman.design/1",
  "coordinateSpace": "parent",          // x/y relative to the parent node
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

The field names were chosen to be close to the Figma API, so that a future Figma plugin can map this JSON
directly onto `figma.createFrame()` / `createText()` calls.

## Known limitations

- Only web fonts loaded for the page are recorded, by name; if the viewer does not have these
  fonts, text widths may look slightly different.
- Pseudo-elements with `counter()` / `attr()` content and with `position: fixed` are skipped.
- 3D transforms are stored only as CSS text. The positions of the children
  of a transformed parent are approximate.
- A capture contains at most 20,000 layers (`stats.truncated`).
- Chrome internal pages (`chrome://`) and the Web Store cannot be captured.
- Motion recording: elements added to the DOM after the recording starts are not in the snapshot, so they
  cannot be replayed (they appear only in the analysis). Replay is 2D; the perspective of `matrix3d`
  is dropped. At most 1,500 elements are tracked.
- WebGL shaders, the Three.js scene and the internal state of Rive state machines are not read; for these,
  the `.glb`/`.riv` files and the tab video are taken.
- Tab video can be started when the extension is invoked on that tab via the popup or the shortcut
  (`tabCapture` rule). If the tab goes to the background, the video frames stop.

## Responsible use

Katman can capture and copy other people's sites. Use it only on content you own or have
permission for; complying with copyright and the site's terms of use is your responsibility.
The authors are not responsible for misuse.

## License

[MIT](LICENSE)
