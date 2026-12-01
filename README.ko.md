[English](README.md) · [Türkçe](README.tr.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md) · [Português (BR)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [한국어](README.ko.md)

# Katman

모든 웹 페이지(또는 페이지의 단일 요소)를 캡처해 **레이어 구조의 디자인 데이터**(`katman.design/1` JSON)로 변환하는 Chrome 확장 프로그램입니다.
캡처한 데이터는 확장 프로그램의 뷰어에서 다시 그려지고, 검사할 수 있으며, JSON /
토큰 CSS로 내보낼 수 있습니다.

`html.to.design` (0.0.208) 확장 프로그램의 "페이지 캡처 → 디자인 데이터" 기능을 REA로 분석한 뒤
영감을 얻었으며, 코드는 처음부터 새로 작성했습니다.

## 설치

1. `chrome://extensions` → 오른쪽 위에서 **Geliştirici modu**(개발자 모드)를 켭니다.
2. **Paketlenmemiş öğe yükle**(압축해제된 확장 프로그램을 로드합니다) → 이 `katman/` 폴더를 선택합니다.
3. 도구 모음의 Katman 아이콘을 클릭합니다.

## 사용법

Katman의 주된 기능은 **사이트 복제**입니다.

1. 복제하려는 사이트에서 Katman 아이콘을 클릭합니다.
2. **Bu sayfayı klonla**(이 페이지 복제) (`Alt+Shift+C`)를 누릅니다. 팝업이 단계를 실시간으로 보여 줍니다(15–30초). 팝업을 닫아도 작업은 백그라운드에서 계속됩니다.
3. 복제본이 새 탭에서 열립니다.
   - **Sonuç**(결과): 원본과 몇 퍼센트 비슷한지. 데스크톱, 태블릿, 휴대폰별로 따로 표시됩니다.
   - **Bu klonla ne yapabilirsiniz?**(이 복제본으로 무엇을 할 수 있나요?)
     - *Çevrimdışı kopya*(오프라인 사본) (ZIP).
     - *Düzenlenebilir koda çevir*(편집 가능한 코드로 변환) (기술 선택 및 Claude Code 명령).
   - **Görünümler**(보기 방식): 나란히, 슬라이드로 비교, 차이 표시, 라이브 복제본.
   - **Ayrıntılar**(세부 정보) (접힘): 차이점, 디자인 요약, 파일, 한계.

팝업의 **Klonlarım**(내 복제본) 목록은 이전 복제본을 점수와 함께 보여 줍니다.

### 고급 도구

팝업 하단의 접힌 **Gelişmiş araçlar**(고급 도구) 섹션에는 복제에 필요하지 않은 이전
도구들이 있습니다.

| 동작 | 팝업 | 단축키 |
| --- | --- | --- |
| 디자인 데이터: 전체 페이지 | **Tasarım verisi: tüm sayfa** | `Alt+Shift+K` |
| 디자인 데이터: 요소 선택 | **Tasarım verisi: bir öğe seç** → 요소를 클릭(`↑`/`↓` 상위/하위 요소, `Enter` 확인, `Esc` 취소) | `Alt+Shift+L` |
| 애니메이션 기록 / 중지 | **Animasyonları kaydet** → 페이지에서 이동 → **Kaydı durdur** (또는 페이지의 ■ Durdur) | `Alt+Shift+M` |

캡처가 끝나면 뷰어가 새 탭에서 열립니다.

- **Katmanlar** 트리(검색/필터), 캔버스에서 클릭하여 선택, `Ctrl/⌘ + 휠`로 확대/축소
- **Özellikler**: 위치, 크기, 채우기, 테두리, 모서리, 효과, auto-layout, 텍스트 스타일, 원본 JSON
- **Token'lar**: 가장 많이 사용된 색상, 타이포그래피, 모서리 반경, 간격, 그림자
- **Aslıyla karşılaştır**: 캡처 시점의 스크린샷을 위에 겹쳐 보여 줍니다(전체 페이지 모드에서)
- **JSON indir** / **Token CSS** (`:root { --color-1: … }`)
- 이전에 다운로드한 `.json` 파일을 뷰어로 끌어다 놓아 열 수 있습니다.

옵션(팝업):

- *Önce sayfayı kaydır*(먼저 페이지 스크롤): 지연 로딩되는 콘텐츠를 불러오기 위해 페이지를 끝까지 스크롤합니다.
- *Görselleri JSON'a göm*(이미지를 JSON에 포함): 동일 출처, `data:`, `blob:` 이미지를 base64로 포함합니다.
- *Başka alan adlarındaki görselleri de indir*(다른 도메인의 이미지도 다운로드): 선택적 `<all_urls>` 권한을 요청하고
  CDN 이미지도 백그라운드에서 다운로드해 포함합니다. 이 권한을 허용하지 않으면 이미지는 URL로 남습니다.
- *Hareket kaydında sekme videosunu da al*(모션 기록 시 탭 영상도 가져오기): `tabCapture` + offscreen 문서로 탭의 WebM
  영상을 녹화합니다(기본값: 켜짐).

## 모션 기록

마우스를 따라 움직이고 스크롤에 반응하는 사이트(예: landonorris.com: GSAP + ScrollTrigger,
Lenis, Three.js, Rive)의 애니메이션을 추출하기 위한 기능입니다. 기록은 최대 60초 동안 진행되며, 페이지 오른쪽
아래에 경과 시간과 **■ Durdur**(■ 중지) 버튼이 나타납니다(이 버튼은 영상에도 보입니다).

기록 중에 수집되는 항목(`doc.motion`, `katman.motion/1`):

- **입력**: 마우스 위치, 클릭, 휠, 스크롤, 커서 아래의 레이어. 키보드는 기록하지 않습니다.
- **요소 트랙**: 움직이는 모든 요소의 박스 중심, 크기, 변환 행렬(a, b, c, d),
  불투명도, 그리고 `clip-path`/`filter`/색상 변화(~30 fps, 변경될 때만). 후보 요소:
  `transform`이 있거나, `fixed`/`sticky` 위치이거나, `will-change`가 있는 요소, CSS 애니메이션이 실행 중인 요소,
  GSAP가 제어하는 요소, 그리고 기록 중에 `style`/`class`가 바뀐 요소.
- **CSS / WAAPI**: `document.getAnimations()`로 가져온 모든 애니메이션과 전환; 키프레임, 타이밍,
  scroll/view-timeline; 읽을 수 있는 경우 `@keyframes` 소스.
- **GSAP** (페이지의 MAIN 월드에서, `content/main-probe.js`): 모든 tween/timeline, ScrollTrigger
  (트리거, start/end, scrub, pin), 기록 중에 생성된 tween(마우스로 트리거되는 `gsap.to`
  호출, 횟수 포함), 그리고 `_gsap` 캐시의 GSAP 대상. `window.gsap`가 없으면(번들된
  사이트) 전역 값 속에 있는 ScrollTrigger/tween 인스턴스에서 루트 타임라인으로 거슬러 올라갑니다.
- **Lenis** 설정, **Lottie** 애니메이션의 JSON 데이터, **canvas**(Rive/WebGL 추정 및
  상위 요소의 `data-rive-*` 설정).
- **파일**: `.riv`, `.glb/.gltf`, HDR, KTX2, Draco, Lottie, Spline, 비디오, wasm, 스크립트 및 스타일
  파일. 뷰어에서 하나씩 또는 일괄 다운로드합니다(`İndirilenler/katman/<alan adı>/`).
- **탭 영상**: canvas/WebGL/Rive 콘텐츠는 DOM에서 다시 만들어 낼 수 없으므로 뷰어에서
  viewport 프레임에 맞춰 타임라인과 동기화해 재생하며, `.webm`으로 다운로드할 수 있습니다.

뷰어의 하단에는 **타임라인**(재생/일시정지 `Boşluk`, 속도, 커서 트랙, viewport
추적, 영상)과 **Hareket** 탭이 열립니다. 트랙은 레이어 위에서 다시 재생됩니다. 각 요소마다
움직임이 무엇에 의존하는지 분석합니다(`viewer/motion.js`): 마우스 x/y(지연 및 px/px 비율 포함,
예: lerp 추적), 스크롤(패럴랙스 비율), 화면 고정(fixed/sticky/pin), 비선형
스크롤/마우스, 스크롤로 트리거, 호버, 클릭 또는 자체 동작(시간). 위치는
가장 가까운 추적 대상 조상 요소를 기준으로 측정되며, 조상과 함께 움직이기만 하는 자식은 따로 나열하지 않습니다.

## 사이트 복제 (AI 없이)

페이지를 인터넷 없이도 열리는 **원본 그대로의 사본**으로 변환하고, 사본이 원본과
얼마나 비슷한지 측정합니다. AI를 사용하지 않으며 모든 작업은 브라우저에서 로컬로 이루어집니다.

Craft Anything(0.6.1, MIT OR Apache-2.0)의 "웹사이트 다시 만들기" 흐름을 분석하여
설계했습니다. Craft는 원본을 측정하고(캡처 패키지), AI에게 코드를 다시 쓰게 한 뒤,
사본을 같은 방식으로 다시 측정하여 비교합니다. Katman은 다시 쓰기 단계 대신
페이지의 렌더링된 상태를 그대로 고정합니다. 캡처 패키지와 비교는 같은 논리입니다.

흐름(`background/clone.js`):

1. **준비:** 탭에 `chrome.debugger`가 연결됩니다(탭 위에 "디버깅 중" 표시줄이
   나타납니다). 페이지를 최대 6초 동안 스크롤하여 지연 로딩되는 이미지를 불러옵니다.
2. **고정 (A)** — `content/clone.js`:
   - `<script>`, `on*` 이벤트 핸들러, `javascript:` 링크, CSP/refresh meta가 제거됩니다.
   - 페이지 자체 CSS가 미디어 쿼리와 함께 유지되므로 복제본도 화면 너비에 맞게 동작합니다.
   - CSS-in-JS 및 `insertRule`로 추가된 규칙과 `adoptedStyleSheets`가 텍스트로 풀어 쓰입니다.
   - 열린 shadow DOM과 닫힌(`chrome.dom`) shadow DOM이 `<template shadowrootmode>`로 기록됩니다.
   - Canvas는 PNG로 변환되고, 이미지는 그 시점에 선택된 소스(`currentSrc`)로 고정됩니다.
   - 폼 값과 `textarea` 내용은 가져오지 않습니다.
3. **파일:** CSS, 폰트, 이미지, 미디어 파일은 다음 경로를 차례로 시도하며 다운로드됩니다. 먼저 브라우저
   캐시(`Page.getResourceContent`), 다음으로 일반 `fetch`, 마지막으로 CORS에 걸리지 않는
   `Network.loadNetworkResource`. CSS 안의 `url()`과 `@import`는 로컬 파일 이름으로
   변환됩니다. 한계: 파일당 30 MB, 총 300 MB.
4. **캡처 패키지 (B)** — `lib/clone-scripts.js`: 디자인 요약이 추출됩니다: 색상, 폰트,
   간격, 모서리, 그림자, `:root` 변수, 중단점, 아웃라인, 링크
   및 폼(값 제외). 이어서 1440 / 768 / 390 px 너비에서
   (`Emulation.setDeviceMetricsOverride`) 각각 다음을 수행합니다.
   - 레이아웃을 측정합니다(페이지 길이, H1/H2/텍스트 크기, 각 섹션의 내부 여백, 간격,
     콘텐츠 열, 행당 요소 수).
   - 전체 페이지 PNG를 촬영합니다(최대 12.000 px).
   - 1,5초 뒤 두 번째 이미지로 저절로 변하는 영역(noise 마스크)을 찾습니다.
5. **비교 (C)** — `lib/compare.js`: 복제본을 `clone/frame.html`에서 열고, 같은 너비에서
   같은 스크립트로 측정하고 이미지를 촬영합니다. 이를 위해 잠깐 동안 탭이 열렸다
   닫힙니다. 두 가지 점수가 계산되며, 저절로 변하는 영역은 계산에서 제외됩니다.
   - **레이아웃 유사도:** 평균 색상이 일치하는 16 px 블록의 비율.
   - **지각적 유사도:** 밝기 기준 8×8 블록 SSIM.

   또한 레이아웃 차이(글꼴 크기, 섹션 수, 내부 여백, 열 수, 높이,
   가로 넘침)와 복제본에서 로드되지 않은 폰트가 나열됩니다.

완료되면 **복제본 뷰어**(`clone/clone.html`)가 열립니다.

- 너비별 나란히 / 슬라이더 / 차이 맵 / 라이브 복제본 보기.
- 전체 점수와 너비별 점수, 차이 목록, 디자인 요약, 한계.
- **ZIP indir**(ZIP 다운로드):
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
- **Yeniden karşılaştır**(다시 비교) 및 **Klonu aç**(복제본 열기) (전체 페이지 미리보기).

### 라이브 렌더링 (WebGL 레코더)

일부 사이트에서는 제목이나 배경이 이미지가 아닙니다. JavaScript와 WebGL로 브라우저에서
실시간으로 그려지며 마우스에 반응합니다. 고정된 복제본은 이를 단 한 프레임으로만
저장할 수 있습니다. 그래서 페이지에 canvas가 있으면 복제 시 한 단계가 더 추가됩니다
(`background/webgl.js`, `lib/webgl-hook.js`):

1. 사이트의 코드보다 먼저 실행되는 훅이 삽입되고 페이지가 **한 번 다시 로드됩니다**. 훅은
   WebGL로 가는 호출을 변경하지 않고 관찰합니다.
   - 셰이더(shader) 소스,
   - uniform과 시간에 따른 값,
   - 텍스처(이미지, canvas에 그려진 텍스트, 비디오),
   - 드로우 횟수와 마우스 움직임.
2. 그리기를 수행하는 보이는 모든 WebGL canvas(최대 3개)에 대해 마우스를 프로그램으로 다음 위치로
   이동합니다: 바깥, 가운데, 왼쪽, 오른쪽, 위, 아래. 각 위치에서 canvas의 이미지와 uniform
   값을 가져옵니다. 또한 한 번 움직인 뒤 값이 어떻게 안정되는지, 그리고 마우스가 멈춰 있을 때
   시간에 따라 변하는 것이 무엇인지도 측정합니다.
3. AI 없는 분석:
   - Uniform 구성 요소를 마우스의 x/y 위치에 선형으로 맞춥니다(기울기, 상수, r).
   - 스무딩 시간과 60 fps에서의 lerp 계수를 계산합니다.
   - 시간에 따라 변하는 값의 초당 증가량을 구합니다.
   - 마우스에 따라 변하는 행렬(객체가 회전/기울어짐)을 표시합니다.
   - 라이브러리를 감지합니다: Three.js, PixiJS, OGL 등.

ZIP 안의 `capture/webgl/` 폴더:

```
README.md               canvas başına: konum, programlar, fareye tepki, yumuşatma, zaman, dokular
webgl.json              tüm veriler (uniform zaman çizelgesi, örnekler, ilişkiler)
shaders/program-N.vert|frag
textures/texture-N.png  canvas/bitmap dokularının kopyası (görsel dokular assets/ içinde)
interaction/canvas-N-<konum>.png, canvas-N-time-<i>.png
```

Claude Code 프롬프트에 "Canlı çizimler"(라이브 렌더링) 섹션이 추가됩니다. 효과를 정지 이미지로 대충 넘기지 않고 같은
셰이더와 측정된 값으로 다시 구현하도록 요청합니다. `capture/check.mjs`도 데스크톱
너비에서 마우스를 같은 위치로 이동시키고 각 위치에서 같은 영역을 원본과 비교합니다
(보고서의 "Canlı çizimler" 표).

한계:
- 값을 계산하는 JavaScript는 기록되지 않으며 측정값에서 추론됩니다.
- Worker 내부의 OffscreenCanvas와 다른 출처의 iframe은 기록되지 않습니다.
- 비선형 반응은 근사치입니다.
- 기록 중에 탭이 한 번 다시 로드됩니다.

### Claude Code로 다시 구축하기

고정된 복제본은 원본 그대로이지만 편집할 수 없습니다. 안에는 사이트의 축소된(minified) CSS가 있고
JavaScript는 없습니다. 깨끗하고 편집 가능한 소스 코드를 얻으려면 뷰어에서 기술을
선택하고 **Prompt'u kopyala**(프롬프트 복사) 버튼을 누릅니다. 선택지: 순수 HTML+CSS, React+Vite+Tailwind,
Next.js+Tailwind, Astro. 같은 프롬프트가 ZIP에도 `PROMPT.md`로 들어 있습니다(`lib/clone-prompt.js`):

```
unzip site-klon.zip -d site && cd site
claude "$(cat PROMPT.md)"
```

프롬프트는 Craft Anything의 builder 지침을 참고하여 작성되었습니다.

- 폴더에 무엇이 있고 어떤 값의 출처가 무엇인지 알려 줍니다.
- 값을 `capture.json`에서 그대로 가져올 것, 같은 폰트와 같은 중단점을
  사용할 것, 휴대폰에서 옆으로 밀리지 않을 것을 요구합니다.
- Minified CSS를 붙여 넣지 말 것을 요구합니다.
- 페이지의 요약을 제공합니다: 디자인 값, 너비별 레이아웃 표, 섹션 목록.
- 작업 루프를 정의합니다.

루프의 도구는 ZIP 안의 **`capture/check.mjs`**입니다. Katman의 측정 및 비교 코드와
동일한 것을 Playwright로 실행합니다. Claude Code는 매 회차마다 다음을 실행합니다.

```
npm i -D playwright            # bir kez; Google Chrome yoksa: npx playwright install chromium
node capture/check.mjs http://localhost:4173
```

이 도구는 구축된 사이트를 1440 / 768 / 390 px에서 원본과 같은 방식으로 측정합니다. 결과를
`checks/report.md` 파일에 기록합니다: 레이아웃 및 지각적 유사도, 차이(글꼴 크기,
섹션 내부 여백/간격/높이, 행당 요소 수, 옆으로 넘침), 그리고 페이지 오류.
또한 `checks/build-<w>.png`와 `checks/diff-<w>.png` 이미지를 생성합니다.
프롬프트의 목표: 모든 너비에서 최소 95% 유사도, 최대 6회차.
`KATMAN_CHROME=/yol/chrome`으로 다른 브라우저를 지정할 수도 있습니다.

**권한:** 복제는 `debugger` 권한을 사용합니다. 이 권한은 선택 사항으로 만들 수 없으므로 설치 시
"페이지 디버거 백엔드에 접근" 경고가 표시됩니다. 디버거는 복제와 비교 중에만
연결되며, 다른 캡처 모드는 이를 사용하지 않습니다. 탭에서 DevTools가
열려 있으면 복제가 시작되지 않습니다.

**복제의 한계:**

- 복제본은 스냅샷이며 사이트의 JavaScript는 실행되지 않습니다. 메뉴, 캐러셀, 탭,
  페이지 내 애플리케이션은 캡처된 상태 그대로 남습니다.
- 보존되는 것: CSS hover/focus 상태, 미디어 쿼리, CSS 애니메이션. 보존되지 않는 것:
  스크립트로 만든 애니메이션(GSAP 등).
- 스크립트가 그 시점의 너비에 맞춰 기록한 인라인 스타일은 캡처된 너비에서만 정확합니다.
  비교는 이러한 차이를 태블릿/휴대폰 점수에 나타냅니다.
- `srcset`은 제거되며, 이미지는 캡처 시점의 선택으로 고정됩니다.
- 복사되지 않는 것: JS `FontFace` API로만 추가된 폰트, iframe 내부(라이브로
  로드됨), WebGL canvas(드로잉 버퍼가 보존되지 않으면 비어 있음).
- 다른 사람의 사이트 사본은 개인적인 검토와 보관용입니다. 게시하면 저작권을 침해할 수 있습니다.

## 작동 방식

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

`html.to.design`은 같은 작업을 `chrome.debugger`(CDP: `DOM.getBoxModel`,
`CSS.getPlatformFontsForNode`…)로 수행합니다. Katman은 의도적으로 **debugger 권한을
요청하지 않습니다**: 지오메트리는 `getBoundingClientRect` / `Range.getClientRects`로,
스타일은 `getComputedStyle`로 읽습니다. 그 대가로 의사 요소와 목록 마커의
위치가 근사치가 됩니다(`approximate: true`).

주요 세부 사항:

- **텍스트**: 인라인 흐름에서 여러 줄에 걸친 텍스트 노드는 문자
  사각형에 대한 이진 탐색으로 줄 단위의 별도 레이어로 나뉩니다
  (`lineGroup` 공통 ID). 블록의 유일한 내용인 단락은 하나의 여러 줄
  레이어로 남습니다. 명시적인 `line-height`가 있으면 박스가 절반 여백(half-leading)만큼
  보정됩니다.
- **색상**: `oklch()`, `color()`, `lab()` 같은 형식은 1×1 canvas에 칠해 sRGB로 변환됩니다.
- **인라인 요소**: 박스가 없는 `<span>`, `<a>` 등은 레이어를 만들지 않으며, 자식이 상위 프레임으로 전달됩니다.
- **SVG**: `currentColor`는 해석된 색상으로 고정됩니다. 뷰어에서는 `<img>`로
  표시되므로 페이지의 스크립트가 확장 프로그램 출처에서 실행될 수 없습니다.
- 동일 출처 iframe과 열린 shadow DOM 내용은 순회됩니다. 다른 도메인의 iframe은 자리 표시자로 남습니다.

## `katman.design/1` 스키마 (요약)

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

필드 이름은 향후 Figma 플러그인이 이 JSON을 `figma.createFrame()` /
`createText()` 호출에 직접 매핑할 수 있도록 Figma API와 가깝게 선택되었습니다.

## 알려진 제한 사항

- 페이지용으로 로드된 웹 폰트만 이름으로 기록됩니다. 뷰어에 해당
  폰트가 없으면 텍스트 너비가 약간 다르게 보일 수 있습니다.
- `counter()` / `attr()` 콘텐츠가 있는 의사 요소와 `position: fixed` 의사 요소는 건너뜁니다.
- 3D 변환은 CSS 텍스트로만 저장됩니다. 변환된 상위 요소의
  자식 위치는 근사치입니다.
- 한 번의 캡처에는 최대 20.000개의 레이어가 포함됩니다(`stats.truncated`).
- Chrome 내부 페이지(`chrome://`)와 웹 스토어는 캡처할 수 없습니다.
- 모션 기록: 기록이 시작된 후 DOM에 추가된 요소는 스냅샷에 없으므로
  다시 재생할 수 없습니다(분석에서만 보입니다). 재생은 2D이며, `matrix3d`의
  원근은 버려집니다. 최대 1.500개 요소가 추적됩니다.
- WebGL 셰이더, Three.js 장면, Rive state machine의 내부 상태는 읽지 않습니다. 이를 위해
  `.glb`/`.riv` 파일과 탭 영상을 가져옵니다.
- 탭 영상은 확장 프로그램이 해당 탭에서 팝업이나 단축키로 호출되었을 때 시작할 수 있습니다
  (`tabCapture` 규칙). 탭이 백그라운드로 가면 영상 프레임이 멈춥니다.

## 책임 있는 사용

Katman은 다른 사람의 사이트를 캡처하고 복사할 수 있습니다. 본인이 소유하거나
허가를 받은 콘텐츠에서만 사용하세요. 저작권과 사이트 이용 약관을 준수할 책임은 사용자에게 있습니다.
작성자는 오용에 대해 책임지지 않습니다.

## 라이선스

[MIT](LICENSE)
