[English](README.md) · [Türkçe](README.tr.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md) · [Português (BR)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [한국어](README.ko.md)

# Katman

Extensión de Chrome que captura cualquier página web (o un único elemento de la página) y la convierte en **datos de diseño estructurados y por capas** (JSON `katman.design/1`).
Los datos capturados se vuelven a dibujar en el visor de la extensión, se inspeccionan y se exportan como JSON / CSS de tokens.

Está inspirada en la función "capturar página → datos de diseño" de la extensión `html.to.design` (0.0.208), analizada con REA; el código está escrito desde cero.

## Instalación

1. En `chrome://extensions` → activa el **Modo desarrollador** (arriba a la derecha).
2. **Cargar descomprimida** (**Paketlenmemiş öğe yükle**) → selecciona esta carpeta `katman/`.
3. Haz clic en el icono de Katman de la barra de herramientas.

## Uso

La tarea principal de Katman es **clonar el sitio**:

1. Haz clic en el icono de Katman en el sitio que quieres clonar.
2. **Bu sayfayı klonla** (Clonar esta página) (`Alt+Shift+C`). El popup muestra los pasos en vivo (15–30 s). Si lo cierras, el trabajo continúa en segundo plano.
3. El clon se abre en una pestaña nueva:
   - **Resultado:** a qué porcentaje se parece al original; por separado para escritorio, tableta y teléfono.
   - **¿Qué puedes hacer con este clon?**
     - *Copia sin conexión* (ZIP).
     - *Convertir a código editable* (elección de tecnología y comando de Claude Code).
   - **Vistas:** lado a lado, comparar deslizando, mostrar diferencias, clon en vivo.
   - **Detalles** (plegado): diferencias, resumen de diseño, archivos y límites.

La lista **Klonlarım** (Mis clones) del popup muestra los clones anteriores con sus puntuaciones.

### Herramientas avanzadas

En la sección plegada **Gelişmiş araçlar** (Herramientas avanzadas), al final del popup, están las herramientas antiguas que no hacen falta para clonar:

| Acción | Popup | Atajo |
| --- | --- | --- |
| Datos de diseño: toda la página | **Tasarım verisi: tüm sayfa** (Datos de diseño: toda la página) | `Alt+Shift+K` |
| Datos de diseño: elegir un elemento | **Tasarım verisi: bir öğe seç** (Datos de diseño: elegir un elemento) → haz clic en el elemento (`↑`/`↓` elemento padre/hijo, `Enter` confirmar, `Esc` cancelar) | `Alt+Shift+L` |
| Grabar / detener animaciones | **Animasyonları kaydet** (Grabar animaciones) → navega por la página → **Kaydı durdur** (Detener grabación) (o ■ Durdur en la página) | `Alt+Shift+M` |

Al terminar la captura, el visor se abre en una pestaña nueva:

- Árbol de **Capas** (búsqueda/filtro), selección haciendo clic en el lienzo, zoom con `Ctrl/⌘ + rueda`
- **Propiedades**: posición, tamaño, rellenos, borde, esquinas, efectos, auto-layout, estilo de texto, JSON en bruto
- **Tokens**: colores más usados, tipografía, radios de esquina, espaciados, sombras
- **Comparar con el original**: superpone la captura de pantalla del momento de la captura (en modo página completa)
- **Descargar JSON** / **CSS de tokens** (`:root { --color-1: … }`)
- Un archivo `.json` descargado antes se puede abrir arrastrándolo al visor.

Opciones (popup):

- *Primero desplazar la página*: desplaza la página hasta el final para activar el contenido de carga diferida.
- *Incrustar imágenes en el JSON*: incrusta en base64 las imágenes del mismo origen, `data:` y `blob:`.
- *Descargar también las imágenes de otros dominios*: solicita el permiso opcional `<all_urls>` y descarga e incrusta también, en segundo plano, las imágenes de CDN. Si no se concede este permiso, las imágenes se quedan como URL.
- *Capturar también el vídeo de la pestaña en la grabación de movimiento*: graba el vídeo WebM de la pestaña con `tabCapture` + documento offscreen (activado por defecto).

## Grabación de movimiento

Sirve para extraer las animaciones de sitios que avanzan con el ratón y juegan con el desplazamiento (p. ej. landonorris.com: GSAP + ScrollTrigger, Lenis, Three.js, Rive). La grabación dura como máximo 60 s; abajo a la derecha de la página aparecen el tiempo y el botón **■ Durdur** (Detener) (este botón también se ve en el vídeo).

Lo que se recopila durante la grabación (`doc.motion`, `katman.motion/1`):

- **Entradas**: posición del ratón, clics, rueda, desplazamiento, capa bajo el cursor. El teclado no se graba.
- **Trazas de elementos**: para cada elemento que se mueve, el centro de su caja, tamaño, matriz de transformación (a, b, c, d), opacidad y cambios de `clip-path`/`filter`/color (~30 fps, solo cuando cambian). Elementos candidatos: los que tienen `transform`, posición `fixed`/`sticky` o `will-change`, los que ejecutan una animación CSS, los que controla GSAP y los que cambian su `style`/`class` durante la grabación.
- **CSS / WAAPI**: todas las animaciones y transiciones mediante `document.getAnimations()`; keyframes, temporización, scroll/view-timeline; el código fuente de `@keyframes` si se puede leer.
- **GSAP** (desde el mundo MAIN de la página, `content/main-probe.js`): todos los tweens/timelines, ScrollTrigger (disparador, start/end, scrub, pin), los tweens creados durante la grabación (llamadas `gsap.to` activadas por el ratón, con sus cantidades) y los objetivos de GSAP desde la caché `_gsap`. Si no existe `window.gsap` (sitios empaquetados), se asciende hasta la línea de tiempo raíz desde una instancia de ScrollTrigger/tween en los valores globales.
- Ajustes de **Lenis**, datos JSON de las animaciones **Lottie**, **canvas** (estimación de Rive/WebGL y la configuración `data-rive-*` en los elementos padre).
- **Archivos**: `.riv`, `.glb/.gltf`, HDR, KTX2, Draco, Lottie, Spline, vídeo, wasm, y archivos de scripts y estilos. Se descargan desde el visor uno a uno o en bloque (`Descargas/katman/<dominio>/`).
- **Vídeo de la pestaña**: como el contenido de canvas/WebGL/Rive no se puede reproducir desde el DOM, en el visor se ajusta al marco del viewport y se reproduce sincronizado con la línea de tiempo; se puede descargar como `.webm`.

En el visor se abren abajo la **línea de tiempo** (reproducir/pausar `Espacio`, velocidad, traza del cursor, seguimiento del viewport, vídeo) y la pestaña **Hareket** (Movimiento). Las trazas se reproducen sobre las capas. Para cada elemento se analiza de qué depende su movimiento (`viewer/motion.js`): x/y del ratón (con retardo y relación px/px, p. ej. seguimiento con lerp), desplazamiento (relación de paralaje), fijo en pantalla (fixed/sticky/pin), desplazamiento/ratón no lineal, activado por el desplazamiento, al pasar el cursor, clic o espontáneo (tiempo). La posición se mide respecto al ancestro rastreado más cercano; los hijos que solo se mueven junto con su ancestro no se listan aparte.

## Clonar el sitio (sin IA)

Convierte la página en una **copia fiel** que también se abre sin internet y mide cuánto se parece la copia al original. No usa IA; todo ocurre en el navegador, en local.

Se diseñó analizando el flujo "rehacer el sitio web" de Craft Anything (0.6.1, MIT OR Apache-2.0). Craft mide el original (paquete de captura), hace que una IA reescriba el código y luego vuelve a medir la copia con el mismo método para compararlas. Katman, en lugar del paso de reescritura, congela el estado ya dibujado de la página; el paquete de captura y la comparación siguen la misma lógica.

El flujo (`background/clone.js`):

1. **Preparación:** se conecta `chrome.debugger` a la pestaña (aparece una barra de "depurando" sobre la pestaña). La página se desplaza durante 6 s como máximo y se cargan las imágenes de carga diferida.
2. **Congelación (A)** — `content/clone.js`:
   - Se descartan los `<script>`, los manejadores de eventos `on*`, los enlaces `javascript:` y los meta de CSP/refresh.
   - El CSS propio de la página se conserva con sus media queries, de modo que el clon también se adapta al ancho de pantalla.
   - Las reglas añadidas con `insertRule` por CSS-in-JS y los `adoptedStyleSheets` se vuelcan a texto.
   - El shadow DOM abierto y cerrado (`chrome.dom`) se escribe como `<template shadowrootmode>`.
   - Los canvas se convierten a PNG y las imágenes se fijan a la fuente seleccionada en ese momento (`currentSrc`).
   - No se toman los valores de formularios ni el contenido de `textarea`.
3. **Archivos:** los archivos CSS, de fuentes, imágenes y medios se descargan por estas vías, por orden: primero la caché del navegador (`Page.getResourceContent`), luego un `fetch` normal y, por último, `Network.loadNetworkResource`, que no se atasca con CORS. Los `url()` y `@import` dentro del CSS se convierten en nombres de archivo locales. Límites: 30 MB por archivo, 300 MB en total.
4. **Paquete de captura (B)** — `lib/clone-scripts.js`: Se extrae el resumen de diseño: colores, fuentes, espaciados, esquinas, sombras, variables de `:root`, puntos de ruptura, esquemas, enlaces y formularios (sin valores). Después, a los anchos de 1440 / 768 / 390 px (`Emulation.setDeviceMetricsOverride`), para cada uno:
   - se mide el layout (alto de la página, tamaños de H1/H2/texto, padding interior y espaciado de cada sección, columna de contenido y número de elementos por fila),
   - se toma un PNG de la página completa (máximo 12.000 px),
   - con una segunda imagen tras 1,5 s se detectan las zonas que cambian por sí solas (máscara de ruido).
5. **Comparación (C)** — `lib/compare.js`: El clon se abre en `clone/frame.html`, se mide con los mismos scripts y a los mismos anchos, y se toma su imagen. Para ello se abre y se cierra una pestaña durante un instante. Se calculan dos puntuaciones, sin contar los cuadros que cambian por sí solos:
   - **Similitud de layout:** proporción de cuadros de 16 px cuyo color medio coincide.
   - **Similitud perceptual:** SSIM con bloques de 8×8 sobre la luminosidad.

   Además se listan las diferencias de layout (tamaño de texto, número de secciones, padding, número de columnas, altura, desbordamiento horizontal) y las fuentes que no se pudieron cargar en el clon.

Al terminar se abre el **visor del clon** (`clone/clone.html`):

- Vistas por ancho: lado a lado / deslizador / mapa de diferencias / clon en vivo.
- Puntuaciones generales y por ancho, lista de diferencias, resumen de diseño, límites.
- **Descargar ZIP** (**ZIP indir**):
  ```
  index.html                  página congelada sin scripts (se abre directamente desde el disco)
  assets/                     CSS, fuentes, imágenes, medios
  README.md                   resumen de diseño, layout a cada ancho, comparación
  capture/capture.json        katman.clone/1: design, layouts, screenshots, files, limitations, compare
  capture/screenshot-<w>.png  original, página completa
  capture/noise-<w>.png       zonas que cambian por sí solas (cuadros blancos)
  capture/clone-<w>.png       clon, página completa
  capture/compare.json        puntuaciones y diferencias
  ```
- **Yeniden karşılaştır** (Volver a comparar) y **Klonu aç** (Abrir el clon) (vista previa de página completa).

### Dibujos en vivo (grabador de WebGL)

En algunos sitios los títulos o los fondos no son imágenes: se dibujan en vivo en el navegador con JavaScript y WebGL y reaccionan al ratón. El clon congelado solo puede guardarlos como un único fotograma. Por eso, si la página tiene canvas, la clonación da un paso más (`background/webgl.js`, `lib/webgl-hook.js`):

1. Se añade un gancho (hook) que se ejecuta antes del código del sitio y la página **se recarga una vez**. El gancho observa, sin modificarlas, las llamadas que van a WebGL:
   - código fuente de los shaders (sombreadores),
   - uniforms y sus valores a lo largo del tiempo,
   - texturas (imagen, texto escrito en el canvas, vídeo),
   - número de dibujados y movimientos del ratón.
2. Para cada canvas WebGL visible que dibuja (máximo 3), el ratón se lleva por programa a estas posiciones: fuera, centro, izquierda, derecha, arriba, abajo. En cada posición se toman la imagen del canvas y los valores de los uniforms. Además se mide cómo se asientan los valores tras un movimiento y qué cambia con el tiempo mientras el ratón está quieto.
3. Análisis sin IA:
   - Los componentes de los uniforms se ajustan linealmente a la posición x/y del ratón (pendiente, constante, r).
   - Se calculan la duración del suavizado y el coeficiente de lerp a 60 fps.
   - Se obtiene el incremento por segundo de lo que cambia con el tiempo.
   - Se marcan las matrices que cambian con el ratón (el objeto gira/se inclina).
   - Se detecta la biblioteca: Three.js, PixiJS, OGL, etc.

La carpeta `capture/webgl/` del ZIP:

```
README.md               por canvas: posición, programas, reacción al ratón, suavizado, tiempo, texturas
webgl.json              todos los datos (línea de tiempo de uniforms, muestras, relaciones)
shaders/program-N.vert|frag
textures/texture-N.png  copia de las texturas de canvas/bitmap (las texturas de imagen están en assets/)
interaction/canvas-N-<posición>.png, canvas-N-time-<i>.png
```

Se añade al prompt de Claude Code una sección "Canlı çizimler" (Dibujos en vivo): se le pide que reconstruya el efecto con los mismos shaders y los valores medidos, sin salir del paso con una imagen fija. `capture/check.mjs` también lleva el ratón a las mismas posiciones al ancho de escritorio y compara la misma zona con el original en cada posición (tabla "Canlı çizimler" en el informe).

Límites:
- El JavaScript que calcula los valores no se graba; se deduce de las mediciones.
- Los OffscreenCanvas dentro de workers y los iframes de otro origen no entran en la grabación.
- Las reacciones no lineales son aproximadas.
- Durante la grabación la pestaña se recarga una vez.

### Reconstruir con Claude Code

El clon congelado es fiel, pero no editable: contiene el CSS minificado del sitio y no tiene JavaScript. Para obtener un código fuente limpio y editable, en el visor se elige una tecnología y se pulsa el botón **Prompt'u kopyala** (Copiar el prompt). Opciones: HTML+CSS puro, React+Vite+Tailwind, Next.js+Tailwind, Astro. El mismo prompt también viene en el ZIP como `PROMPT.md` (`lib/clone-prompt.js`):

```
unzip site-klon.zip -d site && cd site
claude "$(cat PROMPT.md)"
```

El prompt se escribió tomando como modelo la instrucción de builder de Craft Anything:

- Explica qué hay en la carpeta y qué es la fuente de cada valor.
- Pide tomar los valores literalmente de `capture.json`, usar las mismas fuentes y los mismos puntos de ruptura, y que no haya desplazamiento lateral en el teléfono.
- Pide no pegar el CSS minificado.
- Da el resumen de la página: valores de diseño, tabla de layout por ancho y lista de secciones.
- Define un bucle de trabajo.

La herramienta del bucle es **`capture/check.mjs`** del ZIP: exactamente el mismo código de medición y comparación de Katman, con Playwright. Claude Code ejecuta esto en cada ronda:

```
npm i -D playwright            # una vez; si no hay Google Chrome: npx playwright install chromium
node capture/check.mjs http://localhost:4173
```

La herramienta mide el sitio construido a 1440 / 768 / 390 px con el mismo método que el original. Escribe los resultados en el archivo `checks/report.md`: similitud de layout y perceptual, diferencias (tamaños de texto, padding interior/espaciado/altura de las secciones, elementos por fila, desbordamiento lateral) y errores de la página. Además genera las imágenes `checks/build-<w>.png` y `checks/diff-<w>.png`.
El objetivo del prompt: al menos %95 de similitud a cada ancho, como máximo 6 rondas.
Con `KATMAN_CHROME=/yol/chrome` también se puede indicar otro navegador.

**Permiso:** La clonación usa el permiso `debugger`. Como este permiso no se puede hacer opcional, durante la instalación aparece la advertencia "acceder al backend del depurador de páginas". El depurador se conecta solo durante la clonación y la comparación; los demás modos de captura no lo usan. Si DevTools está abierto en la pestaña, la clonación no se inicia.

**Límites del clon:**

- El clon es una instantánea; el JavaScript del sitio no se ejecuta. Los menús, carruseles, pestañas y aplicaciones dentro de la página se quedan en el estado en que fueron capturados.
- Se conservan: estados CSS hover/focus, media queries, animaciones CSS. No se conservan: las animaciones hechas con scripts (GSAP, etc.).
- Los estilos en línea que el script escribe según el ancho de ese momento solo son correctos al ancho en que se capturaron. La comparación muestra estas diferencias en la puntuación de tableta/teléfono.
- Se elimina `srcset`; la imagen queda fijada a la selección del momento de la captura.
- No se copian: las fuentes añadidas solo mediante la API `FontFace` de JS, el interior de los iframes (se cargan en vivo), los canvas WebGL (quedan vacíos si no se conserva el búfer de dibujo).
- La copia del sitio de otra persona es para uso personal de estudio y archivo; publicarla puede infringir los derechos de autor.

## Cómo funciona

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

`html.to.design` hace el mismo trabajo con `chrome.debugger` (CDP: `DOM.getBoxModel`,
`CSS.getPlatformFontsForNode`…). Katman **deliberadamente no pide el permiso debugger**: la geometría se lee con `getBoundingClientRect` / `Range.getClientRects`, y los estilos con
`getComputedStyle`. El coste es que la posición de los pseudoelementos y de los marcadores de lista es aproximada (`approximate: true`).

Detalles importantes:

- **Texto**: Los nodos de texto que ocupan varias líneas en el flujo en línea se dividen en capas separadas, línea por línea, mediante búsqueda binaria sobre los rectángulos de caracteres (identificador común `lineGroup`). Los párrafos que son el único contenido de un bloque se quedan como una sola capa de varias líneas. Si hay un `line-height` explícito, la caja se corrige en medio interlineado (half-leading).
- **Colores**: Formatos como `oklch()`, `color()`, `lab()` se pintan en un canvas de 1×1 y se reducen a sRGB.
- **Elementos en línea**: Los `<span>`, `<a>` y similares sin caja no generan capa; sus hijos pasan al marco superior.
- **SVG**: `currentColor` se fija al color resuelto. En el visor se muestra con `<img>`, de modo que los scripts procedentes de la página no puedan ejecutarse en el origen de la extensión.
- Se recorren los iframes del mismo origen y el contenido del shadow DOM abierto. Los iframes de otro dominio se quedan como marcador de posición.

## Esquema `katman.design/1` (resumen)

```jsonc
{
  "schema": "katman.design/1",
  "coordinateSpace": "parent",          // x/y üst düğüme göre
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

Los nombres de los campos se eligieron cercanos a la API de Figma, de modo que en el futuro una extensión de Figma pueda mapear este JSON directamente a las llamadas `figma.createFrame()` /
`createText()`.

## Limitaciones conocidas

- Solo se registran por nombre las fuentes web cargadas para la página; si el visor no tiene
  esas fuentes, los anchos del texto pueden verse algo distintos.
- Se omiten los pseudoelementos con contenido `counter()` / `attr()` y los de `position: fixed`.
- Las transformaciones 3D solo se guardan como texto CSS. La posición de los hijos de un
  elemento padre transformado es aproximada.
- Una captura contiene como máximo 20.000 capas (`stats.truncated`).
- No se pueden capturar las páginas internas de Chrome (`chrome://`) ni la Chrome Web Store.
- Grabación de movimiento: los elementos añadidos al DOM después de iniciar la grabación no están en la instantánea, por lo que no se pueden
  reproducir (solo aparecen en el análisis). La reproducción es 2D; la perspectiva de `matrix3d`
  se descarta. Se rastrean como máximo 1.500 elementos.
- No se lee el estado interno de los shaders de WebGL, de la escena de Three.js ni de la state machine de Rive; para ellos se toman
  los archivos `.glb`/`.riv` y el vídeo de la pestaña.
- El vídeo de la pestaña puede iniciarse cuando la extensión se invoca en esa pestaña desde el popup o con un atajo
  (regla de `tabCapture`). Si la pestaña pasa a segundo plano, los fotogramas del vídeo se detienen.

## Uso responsable

Katman puede capturar y copiar sitios de otras personas. Úsala solo con contenido que sea tuyo o para el que tengas permiso; cumplir los derechos de autor y las condiciones de uso del sitio es responsabilidad tuya.
Los autores no se hacen responsables del uso indebido.

## Licencia

[MIT](LICENSE)
