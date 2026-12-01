[English](README.md) · [Türkçe](README.tr.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md) · [Português (BR)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [한국어](README.ko.md)

# Katman

Extension Chrome qui capture n'importe quelle page web (ou un seul élément de la page) et la
transforme en **données de design structurées et en couches** (JSON \`katman.design/1\`).
Les données capturées sont redessinées dans le visualiseur de l'extension, inspectées, puis
exportées en JSON / CSS de tokens.

Elle s'inspire de la fonction « capturer la page → données de design » de l'extension
\`html.to.design\` (0.0.208), examinée avec REA ; le code a été écrit de zéro.

## Installation

1. Ouvrez \`chrome://extensions\` → activez le **Mode développeur** (**Geliştirici modu**) en haut à droite.
2. **Charger l'extension non empaquetée** (**Paketlenmemiş öğe yükle**) → sélectionnez ce dossier \`katman/\`.
3. Cliquez sur l'icône Katman dans la barre d'outils.

## Utilisation

La fonction principale de Katman est de **cloner un site** :

1. Sur le site que vous voulez cloner, cliquez sur l'icône Katman.
2. **Bu sayfayı klonla** (Cloner cette page) (\`Alt+Shift+C\`). Le popup affiche les étapes en direct (15–30 s). Si vous le fermez, la tâche continue en arrière-plan.
3. Le clone s'ouvre dans un nouvel onglet :
   - **Sonuç** (Résultat) : à quel point il ressemble à l'original, en pourcentage ; séparément pour ordinateur, tablette et téléphone.
   - **Bu klonla ne yapabilirsiniz?** (Que pouvez-vous faire avec ce clone ?)
     - *Çevrimdışı kopya* (copie hors ligne) (ZIP).
     - *Düzenlenebilir koda çevir* (convertir en code modifiable) (choix de la technologie et commande Claude Code).
   - **Görünümler** (Vues) : côte à côte, comparaison par glissement, affichage des différences, clone en direct.
   - **Ayrıntılar** (Détails) (replié) : différences, résumé du design, fichiers et limites.

La liste **Klonlarım** (Mes clones) du popup affiche les anciens clones avec leurs scores.

### Outils avancés

La section repliée **Gelişmiş araçlar** (Outils avancés), en bas du popup, contient les anciens
outils qui ne sont pas nécessaires au clonage :

| Action | Popup | Raccourci |
| --- | --- | --- |
| Données de design : page entière | **Tasarım verisi: tüm sayfa** | \`Alt+Shift+K\` |
| Données de design : sélectionner un élément | **Tasarım verisi: bir öğe seç** → cliquez sur l'élément (\`↑\`/\`↓\` élément parent/enfant, \`Enter\` valider, \`Esc\` annuler) | \`Alt+Shift+L\` |
| Enregistrer / arrêter les animations | **Animasyonları kaydet** → naviguez dans la page → **Kaydı durdur** (ou ■ Durdur dans la page) | \`Alt+Shift+M\` |

Une fois la capture terminée, le visualiseur s'ouvre dans un nouvel onglet :

- Arbre des **Katmanlar** (calques) (recherche/filtre), sélection par clic sur le canevas, zoom avec \`Ctrl/⌘ + molette\`
- **Özellikler** (propriétés) : position, taille, fonds, bordure, coins, effets, auto-layout, style de texte, JSON brut
- **Token'lar** : couleurs les plus utilisées, typographie, rayons de coins, espacements, ombres
- **Aslıyla karşılaştır** (comparer à l'original) : superpose la capture d'écran prise au moment de la capture (en mode page entière)
- **JSON indir** (télécharger le JSON) / **Token CSS** (\`:root { --color-1: … }\`)
- Un fichier \`.json\` déjà téléchargé peut être glissé dans le visualiseur pour l'ouvrir.

Options (popup) :

- *Önce sayfayı kaydır* (d'abord faire défiler la page) : fait défiler la page jusqu'en bas pour déclencher le contenu chargé paresseusement.
- *Görselleri JSON'a göm* (intégrer les images au JSON) : intègre en base64 les images de même origine, \`data:\` et \`blob:\`.
- *Başka alan adlarındaki görselleri de indir* (télécharger aussi les images d'autres domaines) : demande l'autorisation facultative \`<all_urls>\` et télécharge
  aussi en arrière-plan les images des CDN pour les intégrer. Sans cette autorisation, les images restent sous forme d'URL.
- *Hareket kaydında sekme videosunu da al* (capturer aussi la vidéo de l'onglet pendant l'enregistrement du mouvement) : enregistre la vidéo WebM de l'onglet via \`tabCapture\` + un document offscreen (activé par défaut).

## Enregistrement du mouvement

Sert à extraire les animations des sites qui progressent avec la souris ou se jouent au défilement
(p. ex. landonorris.com : GSAP + ScrollTrigger, Lenis, Three.js, Rive). L'enregistrement dure au plus
60 s ; en bas à droite de la page s'affichent la durée et le bouton **■ Durdur** (Arrêter) (ce bouton apparaît aussi dans la vidéo).

Éléments collectés pendant l'enregistrement (\`doc.motion\`, \`katman.motion/1\`) :

- **Entrées** : position de la souris, clics, molette, défilement, calque sous le curseur. Le clavier n'est pas enregistré.
- **Traces des éléments** : centre de la boîte, taille, matrice de transformation (a, b, c, d),
  opacité de chaque élément en mouvement, ainsi que les changements de \`clip-path\`/\`filter\`/couleur (~30 fps, uniquement en cas de changement). Éléments candidats :
  ceux qui ont un \`transform\`, une position \`fixed\`/\`sticky\` ou \`will-change\`, ceux dont une animation CSS tourne,
  ceux contrôlés par GSAP et ceux dont le \`style\`/\`class\` change pendant l'enregistrement.
- **CSS / WAAPI** : toutes les animations et transitions via \`document.getAnimations()\` ; keyframes, timing,
  scroll/view-timeline ; source des \`@keyframes\` si elle est lisible.
- **GSAP** (depuis le monde MAIN de la page, \`content/main-probe.js\`) : tous les tweens/timelines, les ScrollTriggers
  (déclencheur, start/end, scrub, pin), les tweens créés pendant l'enregistrement (appels \`gsap.to\`
  déclenchés par la souris, avec leur nombre) et les cibles GSAP issues du cache \`_gsap\`. Si \`window.gsap\` est absent (sites
  empaquetés), on remonte à la timeline racine à partir d'une instance de ScrollTrigger/tween trouvée dans les valeurs globales.
- Réglages de **Lenis**, données JSON des animations **Lottie**, **canvas** (estimation Rive/WebGL et
  configuration \`data-rive-*\` sur les éléments parents).
- **Fichiers** : \`.riv\`, \`.glb/.gltf\`, HDR, KTX2, Draco, Lottie, Spline, vidéo, wasm, scripts et feuilles de style.
  Ils se téléchargent depuis le visualiseur un par un ou en lot (\`Téléchargements/katman/<nom de domaine>/\`).
- **Vidéo de l'onglet** : comme le contenu canvas/WebGL/Rive ne peut pas être reproduit à partir du DOM, la vidéo est ajustée
  au cadre du viewport dans le visualiseur et lue en synchronisation avec la frise chronologique ; elle peut être téléchargée en \`.webm\`.

Dans le visualiseur, une **frise chronologique** (lecture/pause \`Espace\`, vitesse, trace du curseur, suivi du
viewport, vidéo) et l'onglet **Hareket** (Mouvement) s'ouvrent en bas. Les traces sont rejouées sur les calques. Pour chaque élément,
on analyse de quoi dépend son mouvement (\`viewer/motion.js\`) : x/y de la souris (avec retard et rapport px/px,
p. ex. suivi par lerp), défilement (rapport de parallaxe), fixé à l'écran (fixed/sticky/pin), défilement/souris non linéaire,
déclenché par le défilement, survol, clic ou spontané (temps). La position est mesurée
par rapport à l'ancêtre suivi le plus proche ; les enfants qui se déplacent uniquement avec leur ancêtre ne sont pas listés séparément.

## Cloner le site (sans IA)

Transforme la page en **copie fidèle** qui s'ouvre aussi sans internet, et mesure à quel point la copie
ressemble à l'original. N'utilise aucune IA ; tout se passe dans le navigateur, en local.

Conçu en examinant le flux « refaire le site web » de Craft Anything (0.6.1, MIT OR Apache-2.0). Craft mesure l'original (paquet de capture), fait réécrire le code par une IA,
puis mesure la copie de la même manière pour comparer. Katman remplace l'étape de réécriture
par le gel de l'état rendu de la page ; le paquet de capture et la comparaison suivent la même logique.

Déroulement (\`background/clone.js\`) :

1. **Préparation :** \`chrome.debugger\` est attaché à l'onglet (une barre « débogage en cours » apparaît
   en haut de l'onglet). La page est défilée pendant 6 s au plus, les images à chargement paresseux sont chargées.
2. **Gel (A)** — \`content/clone.js\` :
   - Les \`<script>\`, les gestionnaires d'événements \`on*\`, les liens \`javascript:\` et les métas CSP/refresh sont retirés.
   - Le CSS propre à la page est conservé avec ses media queries, de sorte que le clone s'adapte aussi à la largeur d'écran.
   - Les règles ajoutées par \`insertRule\` (CSS-in-JS) et les \`adoptedStyleSheets\` sont écrites en texte.
   - Le shadow DOM ouvert et fermé (\`chrome.dom\`) est écrit sous forme de \`<template shadowrootmode>\`.
   - Les canvas sont convertis en PNG, les images sont figées sur la source alors sélectionnée (\`currentSrc\`).
   - Les valeurs des formulaires et le contenu des \`textarea\` ne sont pas récupérés.
3. **Fichiers :** les fichiers CSS, polices, images et médias sont téléchargés par les voies suivantes, dans l'ordre : d'abord le cache
   du navigateur (\`Page.getResourceContent\`), puis un \`fetch\` normal, enfin \`Network.loadNetworkResource\`,
   qui n'est pas bloqué par CORS. Les \`url()\` et \`@import\` dans le CSS sont convertis en noms de fichiers locaux.
   Limites : 30 Mo par fichier, 300 Mo au total.
4. **Paquet de capture (B)** — \`lib/clone-scripts.js\` : le résumé du design est extrait : couleurs, polices,
   espacements, coins, ombres, variables \`:root\`, points de rupture, plans, liens
   et formulaires (valeurs exclues). Ensuite, aux largeurs 1440 / 768 / 390 px
   (\`Emulation.setDeviceMetricsOverride\`), pour chacune :
   - la mise en page est mesurée (hauteur de page, tailles H1/H2/texte, marge intérieure et espacement de chaque section,
     colonne de contenu et nombre d'éléments par ligne),
   - un PNG pleine page est pris (12 000 px au maximum),
   - une seconde capture 1,5 s plus tard permet de repérer les zones qui changent d'elles-mêmes (masque de bruit).
5. **Comparaison (C)** — \`lib/compare.js\` : le clone est ouvert dans \`clone/frame.html\`, mesuré et capturé
   aux mêmes largeurs avec les mêmes scripts. Pour cela, un onglet est ouvert puis fermé brièvement.
   Deux scores sont calculés, sans compter les zones qui changent d'elles-mêmes :
   - **Similarité de mise en page :** proportion de carrés de 16 px dont la couleur moyenne correspond.
   - **Similarité perceptuelle :** SSIM par blocs de 8×8 sur la luminosité.

   Sont aussi listés les écarts de mise en page (taille du texte, nombre de sections, marge intérieure, nombre de colonnes, hauteur,
   débordement horizontal) et les polices qui n'ont pas pu être chargées dans le clone.

À la fin, le **visualiseur de clone** (\`clone/clone.html\`) s'ouvre :

- Vues côte à côte / curseur / carte des différences / clone en direct, selon la largeur.
- Scores globaux et par largeur, liste des différences, résumé du design, limites.
- **Télécharger le ZIP :**
  \`\`\`
  index.html                  betiksiz, dondurulmuş sayfa (diskten doğrudan açılır)
  assets/                     CSS, font, görsel, medya
  README.md                   tasarım özeti, her genişlikte düzen, karşılaştırma
  capture/capture.json        katman.clone/1: design, layouts, screenshots, files, limitations, compare
  capture/screenshot-<w>.png  orijinal, tam sayfa
  capture/noise-<w>.png       kendiliğinden değişen yerler (beyaz kareler)
  capture/clone-<w>.png       klon, tam sayfa
  capture/compare.json        puanlar ve farklar
  \`\`\`
- **Yeniden karşılaştır** (Comparer à nouveau) et **Klonu aç** (Ouvrir le clone) (aperçu pleine page).

### Rendus en direct (enregistreur WebGL)

Sur certains sites, les titres ou les arrière-plans ne sont pas des images : ils sont
dessinés en direct dans le navigateur par JavaScript et WebGL, et réagissent à la souris. Un clone figé ne peut les
conserver que sous forme d'une seule image. C'est pourquoi, si la page contient un canvas, le clonage ajoute une étape
(\`background/webgl.js\`, \`lib/webgl-hook.js\`) :

1. Un crochet qui s'exécute avant le code du site est ajouté et la page est **rechargée une fois**. Le crochet
   observe, sans les modifier, les appels envoyés à WebGL :
   - sources des shaders,
   - uniforms et leurs valeurs au fil du temps,
   - textures (image, texte écrit dans un canvas, vidéo),
   - nombres de dessins et mouvements de la souris.
2. Pour chaque canvas WebGL visible qui dessine (3 au maximum), la souris est déplacée par programme vers les positions suivantes :
   dehors, milieu, gauche, droite, haut, bas. À chaque position, l'image du canvas et les valeurs des uniforms
   sont relevées. On mesure aussi comment les valeurs se stabilisent après un mouvement et ce qui varie
   avec le temps quand la souris est immobile.
3. Analyse sans IA :
   - Les composantes des uniforms sont ajustées linéairement à la position x/y de la souris (pente, constante, r).
   - La durée de lissage et le coefficient de lerp à 60 fps sont calculés.
   - L'augmentation par seconde des valeurs qui varient avec le temps est déterminée.
   - Les matrices qui changent avec la souris (objet qui tourne/s'incline) sont signalées.
   - La bibliothèque est détectée : Three.js, PixiJS, OGL, etc.

Dossier \`capture/webgl/\` dans le ZIP :

\`\`\`
README.md               canvas başına: konum, programlar, fareye tepki, yumuşatma, zaman, dokular
webgl.json              tüm veriler (uniform zaman çizelgesi, örnekler, ilişkiler)
shaders/program-N.vert|frag
textures/texture-N.png  canvas/bitmap dokularının kopyası (görsel dokular assets/ içinde)
interaction/canvas-N-<konum>.png, canvas-N-time-<i>.png
\`\`\`

Une section « Canlı çizimler » (Rendus en direct) est ajoutée au prompt de Claude Code : on lui demande de reconstruire l'effet avec les mêmes
shaders et les valeurs mesurées, plutôt que de s'en tirer avec une image fixe. \`capture/check.mjs\` déplace
aussi la souris vers les mêmes positions à la largeur bureau et compare la même zone à l'original à chaque position
(tableau « Canlı çizimler » dans le rapport).

Limites :
- Le JavaScript qui calcule les valeurs n'est pas enregistré ; il est déduit des mesures.
- Les OffscreenCanvas dans un Worker et les iframes d'une autre origine ne sont pas enregistrés.
- Les réponses non linéaires sont approximatives.
- L'onglet est rechargé une fois pendant l'enregistrement.

### Reconstruire avec Claude Code

Le clone figé est fidèle mais non modifiable : il contient le CSS minifié du site et n'a pas
de JavaScript. Pour obtenir un code source propre et modifiable, on choisit une technologie dans le visualiseur
puis on appuie sur le bouton **Prompt'u kopyala** (Copier le prompt). Options : HTML+CSS pur, React+Vite+Tailwind,
Next.js+Tailwind, Astro. Le même prompt est aussi fourni dans le ZIP sous le nom \`PROMPT.md\` (\`lib/clone-prompt.js\`) :

\`\`\`
unzip site-klon.zip -d site && cd site
claude "$(cat PROMPT.md)"
\`\`\`

Le prompt a été écrit en prenant pour modèle les instructions du builder de Craft Anything :

- Il explique ce que contient le dossier et quelle source fait foi pour quelle valeur.
- Il demande de reprendre les valeurs à l'identique depuis \`capture.json\`, d'utiliser les mêmes polices et les mêmes
  points de rupture, et d'éviter tout décalage latéral sur téléphone.
- Il demande de ne pas coller de CSS minifié.
- Il donne le résumé de la page : valeurs de design, tableau de mise en page par largeur et liste des sections.
- Il définit une boucle de travail.

L'outil de la boucle est **\`capture/check.mjs\`** dans le ZIP : exactement le code de mesure et de comparaison de Katman,
avec Playwright. À chaque tour, Claude Code exécute ceci :

\`\`\`
npm i -D playwright            # bir kez; Google Chrome yoksa: npx playwright install chromium
node capture/check.mjs http://localhost:4173
\`\`\`

L'outil mesure le site construit à 1440 / 768 / 390 px, de la même manière que pour l'original. Il écrit les résultats dans
\`checks/report.md\` : similarité de mise en page et perceptuelle, différences (tailles de texte,
marge intérieure/espacement/hauteur des sections, éléments par ligne, débordement latéral) et erreurs de page.
Il produit aussi les images \`checks/build-<w>.png\` et \`checks/diff-<w>.png\`.
Objectif du prompt : au moins 95 % de similarité à chaque largeur, 6 tours au maximum.
Un autre navigateur peut être indiqué avec \`KATMAN_CHROME=/yol/chrome\`.

**Autorisation :** le clonage utilise l'autorisation \`debugger\`. Comme elle ne peut pas être rendue facultative, l'installation affiche
l'avertissement « accéder au backend du débogueur de la page ». Le débogueur n'est attaché que pendant le clonage
et la comparaison ; les autres modes de capture ne l'utilisent pas. Si DevTools est ouvert
dans l'onglet, le clonage ne démarre pas.

**Limites du clone :**

- Le clone est un instantané ; le JavaScript du site ne s'exécute pas. Les menus, carrousels, onglets et
  applications intégrées à la page restent dans l'état où ils ont été capturés.
- Conservés : états CSS hover/focus, media queries, animations CSS. Non conservées : les
  animations pilotées par script (GSAP, etc.).
- Les styles en ligne écrits par un script selon la largeur du moment ne sont corrects qu'à la largeur de capture.
  La comparaison montre ces écarts dans le score tablette/téléphone.
- \`srcset\` est supprimé ; l'image est figée sur le choix effectué au moment de la capture.
- Non copiés : les polices ajoutées uniquement via l'API JS \`FontFace\`, l'intérieur des iframes (chargé
  en direct), les canvas WebGL (restent vides si le tampon de dessin n'est pas conservé).
- La copie du site d'autrui est destinée à l'étude personnelle et à l'archivage ; la publier peut enfreindre le droit d'auteur.

## Fonctionnement

\`\`\`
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
\`\`\`

\`html.to.design\` fait le même travail avec \`chrome.debugger\` (CDP : \`DOM.getBoxModel\`,
\`CSS.getPlatformFontsForNode\`…). Katman **ne demande volontairement pas l'autorisation debugger** :
la géométrie est lue avec \`getBoundingClientRect\` / \`Range.getClientRects\`, les styles
avec \`getComputedStyle\`. Le prix à payer est que la position des pseudo-éléments et des puces de liste
est approximative (\`approximate: true\`).

Détails importants :

- **Texte** : les nœuds de texte qui s'étendent sur plusieurs lignes dans le flux en ligne sont découpés ligne par ligne
  en calques distincts par recherche dichotomique sur les rectangles de caractères
  (identifiant commun \`lineGroup\`). Les paragraphes qui sont l'unique contenu d'un bloc restent un seul
  calque, multiligne. S'il existe un \`line-height\` explicite, la boîte est corrigée
  du demi-interligne (half-leading).
- **Couleurs** : les formats tels que \`oklch()\`, \`color()\`, \`lab()\` sont peints sur un canvas 1×1 puis ramenés en sRGB.
- **Éléments en ligne** : les \`<span>\`, \`<a>\` et similaires sans boîte ne produisent pas de calque ; leurs enfants sont transférés au cadre parent.
- **SVG** : \`currentColor\` est figé sur la couleur résolue. Dans le visualiseur, il est
  affiché avec \`<img>\`, de sorte que les scripts de la page ne peuvent pas s'exécuter dans l'origine de l'extension.
- Les iframes de même origine et le contenu du shadow DOM ouvert sont parcourus. Les iframes d'un autre domaine restent des espaces réservés.

## Schéma \`katman.design/1\` (résumé)

\`\`\`jsonc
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
\`\`\`

Les noms de champs ont été choisis proches de l'API Figma, afin qu'un futur plugin Figma puisse faire correspondre
directement ce JSON aux appels \`figma.createFrame()\` /
\`createText()\`.

## Limitations connues

- Seules les polices web chargées pour la page sont enregistrées, par leur nom ; si le visualiseur ne possède pas
  ces polices, les largeurs de texte peuvent sembler légèrement différentes.
- Les pseudo-éléments avec contenu \`counter()\` / \`attr()\` et ceux en \`position: fixed\` sont ignorés.
- Les transformations 3D ne sont conservées que sous forme de texte CSS. La position des enfants
  d'un parent transformé est approximative.
- Une capture contient au plus 20 000 calques (\`stats.truncated\`).
- Les pages internes de Chrome (\`chrome://\`) et le Web Store ne peuvent pas être capturés.
- Enregistrement du mouvement : les éléments ajoutés au DOM après le début de l'enregistrement ne figurent pas dans l'instantané et
  ne peuvent donc pas être rejoués (visibles uniquement dans l'analyse). La relecture est en 2D ; la perspective de \`matrix3d\`
  est abandonnée. 1 500 éléments au plus sont suivis.
- Les shaders WebGL, la scène Three.js et l'état interne des state machines Rive ne sont pas lus ; pour eux, on récupère
  les fichiers \`.glb\`/\`.riv\` et la vidéo de l'onglet.
- La vidéo de l'onglet ne peut être lancée que lorsque l'extension est invoquée dans cet onglet via le popup ou le raccourci
  (règle de \`tabCapture\`). Si l'onglet passe en arrière-plan, les images de la vidéo s'arrêtent.

## Usage responsable

Katman peut capturer et copier les sites d'autrui. Ne l'utilisez que sur du contenu qui vous appartient ou
pour lequel vous avez une autorisation ; le respect du droit d'auteur et des conditions d'utilisation des sites vous incombe.
Les auteurs ne sont pas responsables des abus.

## Licence

[MIT](LICENSE)
