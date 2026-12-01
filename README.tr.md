[English](README.md) · [Türkçe](README.tr.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md) · [Português (BR)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [한국어](README.ko.md)

# Katman

Herhangi bir web sayfasını (ya da sayfadaki tek bir öğeyi) yakalayıp **katmanlı,
yapılandırılmış tasarım verisine** (`katman.design/1` JSON) dönüştüren Chrome eklentisi.
Yakalanan veri eklentinin görüntüleyicisinde yeniden çizilir, incelenir ve JSON /
token CSS olarak dışa aktarılır.

`html.to.design` (0.0.208) eklentisinin REA ile incelenen "sayfayı yakala → tasarım
verisi" özelliğinden esinlenmiştir; kod sıfırdan yazılmıştır.

## Kurulum

1. `chrome://extensions` → sağ üstten **Geliştirici modu**nu aç.
2. **Paketlenmemiş öğe yükle** → bu `katman/` klasörünü seç.
3. Araç çubuğundaki Katman simgesine tıkla.

## Kullanım

Katman'ın ana işi **siteyi klonlamak**:

1. Klonlamak istediğiniz sitede Katman simgesine tıklayın.
2. **Bu sayfayı klonla** (`Alt+Shift+C`). Popup adımları canlı gösterir (15–30 sn). Kapatırsanız iş arka planda sürer.
3. Klon yeni sekmede açılır:
   - **Sonuç:** orijinale yüzde kaç benzediği; masaüstü, tablet ve telefon için ayrı ayrı.
   - **Bu klonla ne yapabilirsiniz?**
     - *Çevrimdışı kopya* (ZIP).
     - *Düzenlenebilir koda çevir* (teknoloji seçimi ve Claude Code komutu).
   - **Görünümler:** yan yana, kaydırarak karşılaştır, farkları göster, canlı klon.
   - **Ayrıntılar** (katlanmış): farklar, tasarım özeti, dosyalar ve sınırlar.

Popup'taki **Klonlarım** listesi eski klonları puanlarıyla gösterir.

### Gelişmiş araçlar

Popup'ın altındaki katlanmış **Gelişmiş araçlar** bölümünde, klonlama için gerekmeyen eski
araçlar durur:

| Eylem | Popup | Kısayol |
| --- | --- | --- |
| Tasarım verisi: tüm sayfa | **Tasarım verisi: tüm sayfa** | `Alt+Shift+K` |
| Tasarım verisi: bir öğe seç | **Tasarım verisi: bir öğe seç** → öğeye tıkla (`↑`/`↓` üst/alt öğe, `Enter` onayla, `Esc` iptal) | `Alt+Shift+L` |
| Animasyonları kaydet / durdur | **Animasyonları kaydet** → sayfada gezin → **Kaydı durdur** (ya da sayfadaki ■ Durdur) | `Alt+Shift+M` |

Yakalama bitince görüntüleyici yeni sekmede açılır:

- **Katmanlar** ağacı (arama/filtre), tuvalde tıklayarak seçim, `Ctrl/⌘ + tekerlek` ile yakınlaştırma
- **Özellikler**: konum, boyut, dolgular, kenarlık, köşe, efektler, auto-layout, metin stili, ham JSON
- **Token'lar**: en çok kullanılan renkler, tipografi, köşe yarıçapları, boşluklar, gölgeler
- **Aslıyla karşılaştır**: yakalama anındaki ekran görüntüsünü üstüne bindirir (tüm sayfa modunda)
- **JSON indir** / **Token CSS** (`:root { --color-1: … }`)
- Daha önce indirilmiş bir `.json` dosyası görüntüleyiciye sürüklenip açılabilir.

Seçenekler (popup):

- *Önce sayfayı kaydır*: tembel yüklenen içeriği tetiklemek için sayfayı sonuna kadar kaydırır.
- *Görselleri JSON'a göm*: aynı kökenli, `data:` ve `blob:` görselleri base64 olarak gömer.
- *Başka alan adlarındaki görselleri de indir*: isteğe bağlı `<all_urls>` iznini ister ve
  CDN görsellerini de arka planda indirip gömer. Bu izin verilmezse görseller URL olarak kalır.
- *Hareket kaydında sekme videosunu da al*: `tabCapture` + offscreen belgesiyle sekmenin WebM
  videosunu kaydeder (varsayılan açık).

## Hareket kaydı

Fareyle ilerleyen, kaydırmayla oynayan sitelerin (ör. landonorris.com: GSAP + ScrollTrigger,
Lenis, Three.js, Rive) animasyonlarını çıkarmak için. Kayıt en fazla 60 sn sürer; sayfanın sağ
altında süre ve **■ Durdur** düğmesi görünür (bu düğme videoda da görünür).

Kayıt boyunca toplananlar (`doc.motion`, `katman.motion/1`):

- **Girdiler**: fare konumu, tıklamalar, tekerlek, kaydırma, imlecin altındaki katman. Klavye kaydedilmez.
- **Öğe izleri**: hareket eden her öğenin kutu merkezi, boyutu, dönüşüm matrisi (a, b, c, d),
  opaklığı ve `clip-path`/`filter`/renk değişimleri (~30 fps, yalnızca değiştiğinde). Aday öğeler:
  `transform`'u, `fixed`/`sticky` konumu ya da `will-change`'i olanlar, CSS animasyonu çalışanlar,
  GSAP'in denetledikleri ve kayıt sırasında `style`/`class`'ı değişenler.
- **CSS / WAAPI**: `document.getAnimations()` ile tüm animasyon ve geçişler; keyframe'ler, zamanlama,
  scroll/view-timeline; okunabiliyorsa `@keyframes` kaynağı.
- **GSAP** (sayfanın MAIN dünyasından, `content/main-probe.js`): tüm tween/timeline'lar, ScrollTrigger'lar
  (tetikleyici, start/end, scrub, pin), kayıt sırasında açılan tween'ler (fareyle tetiklenen `gsap.to`
  çağrıları, sayılarıyla) ve `_gsap` önbelleğinden GSAP hedefleri. `window.gsap` yoksa (paketlenmiş
  siteler) global değerlerdeki bir ScrollTrigger/tween örneğinden kök zaman çizelgesine çıkılır.
- **Lenis** ayarları, **Lottie** animasyonlarının JSON verisi, **canvas**'lar (Rive/WebGL tahmini ve
  üst öğelerdeki `data-rive-*` yapılandırması).
- **Dosyalar**: `.riv`, `.glb/.gltf`, HDR, KTX2, Draco, Lottie, Spline, video, wasm, betik ve stil
  dosyaları. Görüntüleyiciden tek tek ya da toplu indirilir (`İndirilenler/katman/<alan adı>/`).
- **Sekme videosu**: canvas/WebGL/Rive içeriği DOM'dan yeniden üretilemediği için görüntüleyicide
  viewport çerçevesine oturtulup zaman çizelgesiyle eşzamanlı oynatılır; `.webm` olarak indirilebilir.

Görüntüleyicide alt kısımda **zaman çizelgesi** (oynat/duraklat `Boşluk`, hız, imleç izi, viewport
takibi, video) ve **Hareket** sekmesi açılır. İzler katmanlar üzerinde yeniden oynatılır. Her öğe
için hareketin neye bağlı olduğu analiz edilir (`viewer/motion.js`): fare x/y (gecikme ve px/px oranıyla,
ör. lerp ile takip), kaydırma (paralaks oranı), ekrana sabit (fixed/sticky/pin), doğrusal olmayan
kaydırma/fare, kaydırmayla tetiklenen, üzerine gelme, tıklama ya da kendiliğinden (zaman). Konum,
en yakın izlenen ataya göre ölçülür; yalnızca atasıyla birlikte kayan çocuklar ayrıca listelenmez.

## Siteyi klonla (yapay zekâsız)

Sayfayı, internet olmadan da açılan **birebir bir kopyaya** çevirir ve kopyanın orijinale
ne kadar benzediğini ölçer. Yapay zekâ kullanmaz; her şey tarayıcıda, yerelde olur.

Craft Anything'in (0.6.1, MIT OR Apache-2.0) "web sitesini yeniden yap" akışı incelenerek
tasarlandı. Craft orijinali ölçüp (yakalama paketi), kodu yapay zekâya yeniden yazdırıp,
sonra kopyayı aynı yöntemle yeniden ölçerek karşılaştırıyor. Katman yeniden yazma adımı
yerine sayfanın çizilmiş hâlini donduruyor; yakalama paketi ve karşılaştırma aynı mantıkta.

Akış (`background/clone.js`):

1. **Hazırlık:** Sekmeye `chrome.debugger` bağlanır (sekmenin üstünde "hata ayıklanıyor" çubuğu
   görünür). Sayfa en fazla 6 sn kaydırılır, tembel yüklenen görseller yüklenir.
2. **Dondurma (A)** — `content/clone.js`:
   - `<script>`, `on*` olay işleyicileri, `javascript:` linkleri, CSP/refresh meta'ları atılır.
   - Sayfanın kendi CSS'i medya sorgularıyla birlikte korunur, böylece klon da ekran genişliğine uyar.
   - CSS-in-JS ile `insertRule` yapılmış kurallar ve `adoptedStyleSheets` metne dökülür.
   - Açık ve kapalı (`chrome.dom`) shadow DOM `<template shadowrootmode>` olarak yazılır.
   - Canvas'lar PNG'ye çevrilir, görseller o an seçili kaynağa (`currentSrc`) sabitlenir.
   - Form değerleri ve `textarea` içeriği alınmaz.
3. **Dosyalar:** CSS, font, görsel ve medya dosyaları sırayla şu yollarla indirilir: önce tarayıcı
   önbelleği (`Page.getResourceContent`), sonra normal `fetch`, en son CORS'a takılmayan
   `Network.loadNetworkResource`. CSS içindeki `url()` ve `@import`'lar yerel dosya adlarına
   çevrilir. Sınırlar: dosya başına 30 MB, toplam 300 MB.
4. **Yakalama paketi (B)** — `lib/clone-scripts.js`: Tasarım özeti çıkarılır: renkler, fontlar,
   boşluklar, köşeler, gölgeler, `:root` değişkenleri, kırılma noktaları, ana hatlar, linkler
   ve formlar (değerler hariç). Ardından 1440 / 768 / 390 px genişliklerde
   (`Emulation.setDeviceMetricsOverride`) her biri için:
   - düzen ölçülür (sayfa boyu, H1/H2/metin boyutları, her bölümün iç boşluğu, aralığı,
     içerik sütunu ve satır başına öğe sayısı),
   - tam sayfa PNG alınır (en fazla 12.000 px),
   - 1,5 sn sonra ikinci bir görüntüyle kendiliğinden değişen yerler (noise maskesi) bulunur.
5. **Karşılaştırma (C)** — `lib/compare.js`: Klon `clone/frame.html`'de açılır, aynı genişliklerde
   aynı betiklerle ölçülür ve görüntüsü alınır. Bunun için kısa süreliğine bir sekme açılıp
   kapanır. İki puan hesaplanır, kendiliğinden değişen kareler sayılmaz:
   - **Düzen benzerliği:** ortalama rengi eşleşen 16 px karelerin oranı.
   - **Algısal benzerlik:** parlaklık üzerinden 8×8 bloklarla SSIM.

   Ayrıca düzen farkları (yazı boyutu, bölüm sayısı, iç boşluk, sütun sayısı, yükseklik,
   yatay taşma) ve klonda yüklenemeyen fontlar listelenir.

Bitince **klon görüntüleyicisi** (`clone/clone.html`) açılır:

- Genişliğe göre yan yana / kaydırıcı / fark haritası / canlı klon görünümleri.
- Genel ve genişlik başına puanlar, farklar listesi, tasarım özeti, sınırlar.
- **ZIP indir:**
  ```
  index.html                  betiksiz, dondurulmuş sayfa (diskten doğrudan açılır)
  assets/                     CSS, font, görsel, medya
  README.md                   tasarım özeti, her genişlikte düzen, karşılaştırma
  capture/capture.json        katman.clone/1: design, layouts, screenshots, files, limitations, compare
  capture/screenshot-<w>.png  orijinal, tam sayfa
  capture/noise-<w>.png       kendiliğinden değişen yerler (beyaz kareler)
  capture/clone-<w>.png       klon, tam sayfa
  capture/compare.json        puanlar ve farklar
  ```
- **Yeniden karşılaştır** ve **Klonu aç** (tam sayfa önizleme).

### Canlı çizimler (WebGL kaydedici)

Bazı sitelerde başlıklar veya arka planlar resim değildir: JavaScript ve WebGL ile tarayıcıda
canlı çizilir ve fareye tepki verir. Dondurulmuş klon bunları yalnızca tek bir kare olarak
saklayabilir. Bu yüzden sayfada canvas varsa klonlama bir adım daha atar
(`background/webgl.js`, `lib/webgl-hook.js`):

1. Sitenin kodundan önce çalışan bir kanca eklenir ve sayfa **bir kez yeniden yüklenir**. Kanca
   WebGL'e giden çağrıları değiştirmeden izler:
   - gölgelendirici (shader) kaynakları,
   - uniform'lar ve zaman içindeki değerleri,
   - dokular (görsel, canvas'a yazılmış metin, video),
   - çizim sayıları ve fare hareketleri.
2. Çizim yapan, görünür her WebGL canvas'ı için (en fazla 3) fare programla şu konumlara
   götürülür: dışarıda, orta, sol, sağ, üst, alt. Her konumda canvas'ın görüntüsü ve uniform
   değerleri alınır. Ayrıca bir hareketten sonra değerlerin nasıl yerleştiği ve fare dururken
   zamanla değişenler ölçülür.
3. Yapay zekâsız analiz:
   - Uniform bileşenleri farenin x/y konumuna doğrusal uydurulur (eğim, sabit, r).
   - Yumuşatma süresi ve 60 fps'deki lerp katsayısı hesaplanır.
   - Zamanla değişenlerin saniyedeki artışı bulunur.
   - Fareyle değişen matrisler (nesne dönüyor/eğiliyor) işaretlenir.
   - Kütüphane algılanır: Three.js, PixiJS, OGL vb.

ZIP'te `capture/webgl/` klasörü:

```
README.md               canvas başına: konum, programlar, fareye tepki, yumuşatma, zaman, dokular
webgl.json              tüm veriler (uniform zaman çizelgesi, örnekler, ilişkiler)
shaders/program-N.vert|frag
textures/texture-N.png  canvas/bitmap dokularının kopyası (görsel dokular assets/ içinde)
interaction/canvas-N-<konum>.png, canvas-N-time-<i>.png
```

Claude Code prompt'una "Canlı çizimler" bölümü eklenir: efekti sabit resimle geçiştirmeden aynı
gölgelendiriciler ve ölçülen değerlerle yeniden kurması istenir. `capture/check.mjs` da masaüstü
genişliğinde fareyi aynı konumlara götürür ve her konumda aynı bölgeyi orijinalle karşılaştırır
(raporda "Canlı çizimler" tablosu).

Sınırlar:
- Değerleri hesaplayan JavaScript kaydedilmez, ölçümlerden çıkarılır.
- Worker içindeki OffscreenCanvas ve başka kökenden iframe'ler kayda girmez.
- Doğrusal olmayan tepkiler yaklaşıktır.
- Kayıt sırasında sekme bir kez yeniden yüklenir.

### Claude Code ile yeniden kur

Dondurulmuş klon birebirdir ama düzenlenemez: içinde sitenin küçültülmüş CSS'i durur ve
JavaScript'i yoktur. Temiz, düzenlenebilir bir kaynak kod için görüntüleyicide teknoloji
seçilir ve **Prompt'u kopyala** düğmesine basılır. Seçenekler: saf HTML+CSS, React+Vite+Tailwind,
Next.js+Tailwind, Astro. Aynı prompt ZIP'te `PROMPT.md` olarak da gelir (`lib/clone-prompt.js`):

```
unzip site-klon.zip -d site && cd site
claude "$(cat PROMPT.md)"
```

Prompt, Craft Anything'in builder talimatı örnek alınarak yazıldı:

- Klasörde ne olduğunu ve neyin hangi değer için kaynak olduğunu söyler.
- Değerlerin `capture.json`'dan birebir alınmasını, aynı fontların ve aynı kırılma noktalarının
  kullanılmasını, telefonda yana kaymamasını ister.
- Minified CSS'in yapıştırılmamasını ister.
- Sayfanın özetini verir: tasarım değerleri, genişlik başına düzen tablosu ve bölüm listesi.
- Bir çalışma döngüsü tanımlar.

Döngünün aracı ZIP'teki **`capture/check.mjs`**: Katman'ın ölçüm ve karşılaştırma kodunun
aynısı, Playwright ile. Claude Code her turda şunu çalıştırır:

```
npm i -D playwright            # bir kez; Google Chrome yoksa: npx playwright install chromium
node capture/check.mjs http://localhost:4173
```

Araç kurulan siteyi 1440 / 768 / 390 px'te orijinalle aynı yöntemle ölçer. Sonuçları
`checks/report.md` dosyasına yazar: düzen ve algısal benzerlik, farklar (yazı boyutları,
bölüm iç boşluğu/aralığı/yüksekliği, satır başına öğe, yana taşma) ve sayfa hataları.
Ayrıca `checks/build-<w>.png` ve `checks/diff-<w>.png` görüntülerini üretir.
Prompt'taki hedef: her genişlikte en az %95 benzerlik, en fazla 6 tur.
`KATMAN_CHROME=/yol/chrome` ile başka bir tarayıcı da verilebilir.

**İzin:** Klonlama `debugger` iznini kullanır. Bu izin isteğe bağlı yapılamadığı için kurulumda
"sayfa hata ayıklayıcı arka ucuna erişme" uyarısı görünür. Hata ayıklayıcı yalnızca klonlama
ve karşılaştırma sırasında bağlanır; diğer yakalama modları onu kullanmaz. Sekmede DevTools
açıksa klonlama başlamaz.

**Klonun sınırları:**

- Klon bir anlık görüntüdür; sitenin JavaScript'i çalışmaz. Menüler, karuseller, sekmeler ve
  sayfa içi uygulamalar yakalandıkları durumda kalır.
- Korunanlar: CSS hover/focus durumları, medya sorguları, CSS animasyonları. Korunmayanlar:
  betikle yapılan animasyonlar (GSAP vb.).
- Betiğin o anki genişliğe göre yazdığı satır içi stiller yalnızca yakalandığı genişlikte doğrudur.
  Karşılaştırma bu tür farkları tablet/telefon puanında gösterir.
- `srcset` kaldırılır; görsel, yakalama anındaki seçime sabitlenir.
- Kopyalanmayanlar: yalnızca JS `FontFace` API'siyle eklenen fontlar, iframe'lerin içi (canlı
  yüklenir), WebGL canvas'ları (çizim tamponu korunmuyorsa boş kalır).
- Başkasının sitesinin kopyası kişisel inceleme ve arşiv içindir; yayınlamak telif hakkını ihlal edebilir.

## Nasıl çalışır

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

`html.to.design` aynı işi `chrome.debugger` (CDP: `DOM.getBoxModel`,
`CSS.getPlatformFontsForNode`…) ile yapıyor. Katman bilinçli olarak **debugger izni
istemez**: geometri `getBoundingClientRect` / `Range.getClientRects` ile, stiller
`getComputedStyle` ile okunur. Bunun bedeli, sözde öğelerin ve liste işaretlerinin
konumunun yaklaşık olmasıdır (`approximate: true`).

Önemli ayrıntılar:

- **Metin**: Satır içi akışta birden fazla satıra yayılan metin düğümleri, karakter
  dikdörtgenleri üzerinde ikili arama yapılarak satır satır ayrı katmanlara bölünür
  (`lineGroup` ortak kimliği). Bloğun tek içeriği olan paragraflar, tek ve çok satırlı
  bir katman olarak kalır. Açık bir `line-height` varsa kutu yarım boşluk (half-leading)
  kadar düzeltilir.
- **Renkler**: `oklch()`, `color()`, `lab()` gibi biçimler 1×1 canvas'a boyanıp sRGB'ye indirgenir.
- **Satır içi öğeler**: Kutusu olmayan `<span>`, `<a>` ve benzerleri katman üretmez; çocukları üst çerçeveye aktarılır.
- **SVG**: `currentColor` çözümlenmiş renge sabitlenir. Görüntüleyicide `<img>` ile
  gösterilir, böylece sayfadan gelen betikler eklenti kökeninde çalışamaz.
- Aynı kökenli iframe'ler ve açık shadow DOM içeriği gezilir. Başka alan adındaki iframe'ler yer tutucu olarak kalır.

## `katman.design/1` şeması (özet)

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

Alan adları, ileride bir Figma eklentisinin bu JSON'u `figma.createFrame()` /
`createText()` çağrılarına doğrudan eşleyebileceği şekilde Figma API'sine yakın seçildi.

## Bilinen sınırlamalar

- Yalnızca sayfa için yüklenmiş web fontları adlarıyla kaydedilir; görüntüleyici bu
  fontlara sahip değilse metin genişlikleri biraz farklı görünebilir.
- `counter()` / `attr()` içerikli ve `position: fixed` sözde öğeler atlanır.
- 3B dönüşümler yalnızca CSS metni olarak saklanır. Dönüştürülmüş bir üst öğenin
  çocuklarının konumu yaklaşıktır.
- Bir yakalama en fazla 20.000 katman içerir (`stats.truncated`).
- Chrome iç sayfaları (`chrome://`) ve Web Mağazası yakalanamaz.
- Hareket kaydı: kayıt başladıktan sonra DOM'a eklenen öğeler anlık görüntüde olmadığından
  yeniden oynatılamaz (yalnızca analizde görünür). Yeniden oynatma 2B'dir; `matrix3d`'nin
  perspektifi atılır. En fazla 1.500 öğe izlenir.
- WebGL shader'ları, Three.js sahnesi ve Rive state machine iç durumu okunmaz; bunlar için
  `.glb`/`.riv` dosyaları ve sekme videosu alınır.
- Sekme videosu, eklenti o sekmede popup ya da kısayolla çağrıldığında başlatılabilir
  (`tabCapture` kuralı). Sekme arka plana geçerse video kareleri durur.

## Sorumlu kullanım

Katman, başkalarının sitelerini yakalayıp kopyalayabilir. Yalnızca sahibi olduğunuz ya da
izin aldığınız içerikte kullanın; telif hakkı ve site kullanım koşullarına uymak size aittir.
Yazarlar kötüye kullanımdan sorumlu değildir.

## Lisans

[MIT](LICENSE)
