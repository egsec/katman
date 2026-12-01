[English](README.md) · [Türkçe](README.tr.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md) · [Português (BR)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [한국어](README.ko.md)

# Katman

任意のウェブページ(またはページ内の単一の要素)をキャプチャし、**レイヤー構造を持つ構造化デザインデータ**(`katman.design/1` JSON)に変換する Chrome 拡張機能です。
キャプチャしたデータは拡張機能のビューアで再描画・検査でき、JSON / トークン CSS としてエクスポートできます。

`html.to.design` (0.0.208) 拡張機能の「ページをキャプチャ → デザインデータ」機能を REA で調査し、そこから着想を得ています。コードはゼロから書き起こしたものです。

## インストール

1. `chrome://extensions` → 右上の **Geliştirici modu**(デベロッパーモード)をオンにします。
2. **Paketlenmemiş öğe yükle**(パッケージ化されていない拡張機能を読み込む) → この `katman/` フォルダを選択します。
3. ツールバーの Katman アイコンをクリックします。

## 使い方

Katman の主な役割は**サイトのクローン作成**です。

1. クローンしたいサイトで Katman アイコンをクリックします。
2. **Bu sayfayı klonla**(このページをクローン) (`Alt+Shift+C`)。ポップアップが手順をリアルタイムで表示します(15〜30 秒)。閉じても処理はバックグラウンドで続きます。
3. クローンは新しいタブで開きます。
   - **Sonuç:**(結果) 元のページにどれだけ似ているかをパーセントで表示します。デスクトップ、タブレット、スマートフォンごとに別々に表示されます。
   - **Bu klonla ne yapabilirsiniz?**(このクローンで何ができるか)
     - *Çevrimdışı kopya*(オフラインコピー) (ZIP)。
     - *Düzenlenebilir koda çevir*(編集可能なコードに変換) (技術スタックの選択と Claude Code コマンド)。
   - **Görünümler:**(表示モード) 並べて表示、スライドして比較、差分を表示、ライブクローン。
   - **Ayrıntılar**(詳細) (折りたたみ): 差分、デザイン概要、ファイル、制限事項。

ポップアップの **Klonlarım**(マイクローン) リストには、過去のクローンがスコア付きで表示されます。

### 高度なツール

ポップアップ下部の折りたたまれた **Gelişmiş araçlar**(高度なツール) セクションには、クローン作成には不要な従来のツールがあります。

| 操作 | ポップアップ | ショートカット |
| --- | --- | --- |
| デザインデータ: ページ全体 | **Tasarım verisi: tüm sayfa** | `Alt+Shift+K` |
| デザインデータ: 要素を選択 | **Tasarım verisi: bir öğe seç** → 要素をクリック(`↑`/`↓` で親/子要素、`Enter` で確定、`Esc` でキャンセル) | `Alt+Shift+L` |
| アニメーションを記録 / 停止 | **Animasyonları kaydet** → ページを操作 → **Kaydı durdur**(またはページ上の ■ Durdur) | `Alt+Shift+M` |

キャプチャが終わると、ビューアが新しいタブで開きます。

- **Katmanlar**(レイヤー) ツリー(検索/フィルタ)、キャンバス上のクリックによる選択、`Ctrl/⌘ + ホイール` によるズーム
- **Özellikler**(プロパティ): 位置、サイズ、塗り、枠線、角、エフェクト、auto-layout、テキストスタイル、生の JSON
- **Token'lar**(トークン): 最もよく使われる色、タイポグラフィ、角丸半径、余白、シャドウ
- **Aslıyla karşılaştır**(元と比較): キャプチャ時のスクリーンショットを重ねて表示します(ページ全体モード)。
- **JSON indir**(JSON をダウンロード) / **Token CSS**(`:root { --color-1: … }`)
- 以前ダウンロードした `.json` ファイルをビューアにドラッグ&ドロップして開くこともできます。

オプション(ポップアップ):

- *Önce sayfayı kaydır*(先にページをスクロール): 遅延読み込みコンテンツを発火させるため、ページを最後までスクロールします。
- *Görselleri JSON'a göm*(画像を JSON に埋め込む): 同一オリジンの画像、`data:` 画像、`blob:` 画像を base64 として埋め込みます。
- *Başka alan adlarındaki görselleri de indir*(他のドメインの画像もダウンロード): オプションの `<all_urls>` 権限を要求し、CDN 画像もバックグラウンドでダウンロードして埋め込みます。この権限を付与しない場合、画像は URL のまま残ります。
- *Hareket kaydında sekme videosunu da al*(モーション記録時にタブ動画も取得): `tabCapture` + offscreen ドキュメントでタブの WebM 動画を記録します(デフォルトでオン)。

## モーション記録

マウス操作で進行する、またはスクロールで動くサイト(例: landonorris.com: GSAP + ScrollTrigger、Lenis、Three.js、Rive)のアニメーションを抽出するための機能です。記録は最大 60 秒続きます。ページの右下に経過時間と **■ Durdur**(停止) ボタンが表示されます(このボタンは動画にも映ります)。

記録中に収集されるもの(`doc.motion`、`katman.motion/1`):

- **入力**: マウス位置、クリック、ホイール、スクロール、カーソル下のレイヤー。キーボードは記録されません。
- **要素のトレース**: 動いた各要素のボックス中心、サイズ、変換行列(a, b, c, d)、不透明度、`clip-path`/`filter`/色の変化(約 30 fps、変化があったときのみ)。候補となる要素は次のとおりです。`transform` を持つもの、`fixed`/`sticky` 配置または `will-change` を持つもの、CSS アニメーションが動作中のもの、GSAP が制御しているもの、記録中に `style`/`class` が変化したもの。
- **CSS / WAAPI**: `document.getAnimations()` によるすべてのアニメーションとトランジション。キーフレーム、タイミング、scroll/view-timeline。読み取れる場合は `@keyframes` のソース。
- **GSAP**(ページの MAIN ワールドから、`content/main-probe.js`): すべての tween/timeline、ScrollTrigger(トリガー、start/end、scrub、pin)、記録中に生成された tween(マウスで発火する `gsap.to` 呼び出しを回数付きで)、および `_gsap` キャッシュからの GSAP ターゲット。`window.gsap` がない場合(バンドルされたサイト)、グローバル値の中にある ScrollTrigger/tween インスタンスからルートタイムラインまでたどります。
- **Lenis** の設定、**Lottie** アニメーションの JSON データ、**canvas**(Rive/WebGL の推定と、親要素にある `data-rive-*` の設定)。
- **ファイル**: `.riv`、`.glb/.gltf`、HDR、KTX2、Draco、Lottie、Spline、動画、wasm、スクリプト、スタイルファイル。ビューアから個別または一括でダウンロードできます(`İndirilenler/katman/<alan adı>/`)。
- **タブ動画**: canvas/WebGL/Rive のコンテンツは DOM から再現できないため、ビューア内でビューポートのフレームに合わせ、タイムラインと同期して再生されます。`.webm` としてダウンロードできます。

ビューアの下部に**タイムライン**(再生/一時停止は `Boşluk`、速度、カーソルのトレース、ビューポート追従、動画)と **Hareket**(モーション) タブが開きます。トレースはレイヤー上で再生されます。各要素について、動きが何に依存しているかが分析されます(`viewer/motion.js`)。マウス x/y(遅延と px/px 比率つき。例: lerp による追従)、スクロール(パララックス比率)、画面に固定(fixed/sticky/pin)、非線形なスクロール/マウス、スクロールで発火、ホバー、クリック、または自動(時間)です。位置は、最も近いトレース済みの祖先要素を基準に測定されます。祖先と一緒に動くだけの子要素は別途一覧に出ません。

## サイトをクローンする(AI なし)

ページを、インターネットなしでも開ける**忠実なコピー**に変換し、そのコピーが元のページにどれだけ似ているかを測定します。AI は使いません。すべてブラウザ内でローカルに行われます。

Craft Anything (0.6.1、MIT OR Apache-2.0) の「ウェブサイトを作り直す」フローを調査して設計しました。Craft は、元のページを測定し(キャプチャパッケージ)、AI にコードを書き直させ、その後コピーを同じ方法で再測定して比較します。Katman は書き直しのステップの代わりに、ページの描画済みの状態を固定します。キャプチャパッケージと比較は同じ考え方です。

フロー(`background/clone.js`):

1. **準備:** タブに `chrome.debugger` がアタッチされます(タブの上部に「デバッグ中」バーが表示されます)。ページは最大 6 秒スクロールされ、遅延読み込みの画像が読み込まれます。
2. **固定化 (A)** — `content/clone.js`:
   - `<script>`、`on*` イベントハンドラ、`javascript:` リンク、CSP/refresh の meta は破棄されます。
   - ページ自身の CSS はメディアクエリごと保持されるため、クローンも画面幅に追従します。
   - CSS-in-JS で `insertRule` されたルールと `adoptedStyleSheets` はテキストとして書き出されます。
   - open と closed(`chrome.dom`)の shadow DOM は `<template shadowrootmode>` として書き出されます。
   - canvas は PNG に変換され、画像はその時点で選択されているソース(`currentSrc`)に固定されます。
   - フォームの値と `textarea` の内容は取得されません。
3. **ファイル:** CSS、フォント、画像、メディアファイルは、次の経路で順にダウンロードされます。まずブラウザキャッシュ(`Page.getResourceContent`)、次に通常の `fetch`、最後に CORS に阻まれない `Network.loadNetworkResource` です。CSS 内の `url()` と `@import` はローカルのファイル名に変換されます。制限: 1 ファイルあたり 30 MB、合計 300 MB。
4. **キャプチャパッケージ (B)** — `lib/clone-scripts.js`: デザイン概要が抽出されます。色、フォント、余白、角、シャドウ、`:root` 変数、ブレークポイント、アウトライン、リンク、フォーム(値を除く)です。続いて 1440 / 768 / 390 px の幅(`Emulation.setDeviceMetricsOverride`)それぞれについて次を行います。
   - レイアウトを測定します(ページの高さ、H1/H2/本文のサイズ、各セクションの内側余白、間隔、コンテンツ列、1 行あたりの要素数)。
   - フルページの PNG を取得します(最大 12.000 px)。
   - 1.5 秒後に 2 枚目の画像を撮り、自発的に変化する箇所(noise マスク)を検出します。
5. **比較 (C)** — `lib/compare.js`: クローンを `clone/frame.html` で開き、同じ幅で同じスクリプトを使って測定し、画像を取得します。このために短時間だけタブが開閉されます。2 つのスコアが計算され、自発的に変化するフレームはカウントされません。
   - **レイアウト類似度:** 平均色が一致する 16 px 四方のブロックの割合。
   - **知覚的類似度:** 輝度に対する 8×8 ブロックでの SSIM。

   さらに、レイアウトの差分(文字サイズ、セクション数、内側余白、列数、高さ、横方向のはみ出し)と、クローンで読み込めなかったフォントが一覧表示されます。

完了すると**クローンビューア**(`clone/clone.html`)が開きます。

- 幅ごとの、並べて表示 / スライダー / 差分マップ / ライブクローンの各ビュー。
- 全体および幅ごとのスコア、差分リスト、デザイン概要、制限事項。
- **ZIP indir**(ZIP をダウンロード):
  ```
  index.html                  スクリプトなしの固定化されたページ(ディスクから直接開ける)
  assets/                     CSS、フォント、画像、メディア
  README.md                   デザイン概要、各幅のレイアウト、比較
  capture/capture.json        katman.clone/1: design, layouts, screenshots, files, limitations, compare
  capture/screenshot-<w>.png  元のページ、フルページ
  capture/noise-<w>.png       自発的に変化する箇所(白いブロック)
  capture/clone-<w>.png       クローン、フルページ
  capture/compare.json        スコアと差分
  ```
- **Yeniden karşılaştır**(再比較) と **Klonu aç**(クローンを開く) (フルページのプレビュー)。

### ライブ描画(WebGL レコーダー)

サイトによっては、見出しや背景が画像ではありません。JavaScript と WebGL でブラウザ内にリアルタイムで描画され、マウスに反応します。固定化されたクローンは、これらを 1 フレームとしてしか保存できません。そのため、ページに canvas がある場合、クローン作成はさらに 1 ステップ進みます(`background/webgl.js`、`lib/webgl-hook.js`):

1. サイトのコードより前に実行されるフックが挿入され、ページが**一度再読み込み**されます。フックは WebGL への呼び出しを変更せずに監視します。
   - シェーダー(shader)のソース、
   - uniform とその時間経過に伴う値、
   - テクスチャ(画像、canvas に書かれたテキスト、動画)、
   - 描画回数とマウスの動き。
2. 描画を行う、可視の WebGL canvas ごと(最大 3 つ)に、マウスをプログラムで次の位置へ移動します。外側、中央、左、右、上、下。各位置で canvas の画像と uniform の値を取得します。さらに、動きの後に値がどう落ち着くか、およびマウスが静止している間に時間とともに変化するものを測定します。
3. AI を使わない分析:
   - uniform の成分をマウスの x/y 位置に線形フィットします(傾き、定数、r)。
   - スムージング時間と、60 fps での lerp 係数を計算します。
   - 時間とともに変化するものの、1 秒あたりの増加量を求めます。
   - マウスで変化する行列(オブジェクトが回転/傾く)にフラグを立てます。
   - ライブラリを検出します: Three.js、PixiJS、OGL など。

ZIP 内の `capture/webgl/` フォルダ:

```
README.md               canvas ごと: 位置、プログラム、マウス反応、スムージング、時間、テクスチャ
webgl.json              全データ(uniform タイムライン、サンプル、関係)
shaders/program-N.vert|frag
textures/texture-N.png  canvas/bitmap テクスチャのコピー(画像テクスチャは assets/ 内)
interaction/canvas-N-<konum>.png, canvas-N-time-<i>.png
```

Claude Code のプロンプトに「Canlı çizimler」(ライブ描画) セクションが追加されます。エフェクトを静止画で済ませず、同じシェーダーと測定値で再構築するよう指示します。`capture/check.mjs` もデスクトップ幅でマウスを同じ位置に移動させ、各位置で同じ領域を元のページと比較します(レポートの「Canlı çizimler」表)。

制限事項:
- 値を計算する JavaScript は記録されず、測定値から導き出されます。
- Worker 内の OffscreenCanvas と、別オリジンの iframe は記録の対象外です。
- 非線形な反応は近似です。
- 記録中にタブが一度再読み込みされます。

### Claude Code で再構築する

固定化されたクローンは忠実ですが、編集はできません。中にはサイトの縮小された CSS が入っており、JavaScript はありません。クリーンで編集可能なソースコードを得るには、ビューアで技術スタックを選択し、**Prompt'u kopyala**(プロンプトをコピー) ボタンを押します。選択肢: 純粋な HTML+CSS、React+Vite+Tailwind、Next.js+Tailwind、Astro。同じプロンプトは ZIP 内に `PROMPT.md` としても含まれます(`lib/clone-prompt.js`):

```
unzip site-klon.zip -d site && cd site
claude "$(cat PROMPT.md)"
```

プロンプトは、Craft Anything のビルダー向け指示を参考にして書かれています。

- フォルダに何が入っているか、どの値に対して何が情報源になるかを伝えます。
- 値は `capture.json` からそのまま取ること、同じフォントと同じブレークポイントを使うこと、スマートフォンで横にずれないことを求めます。
- minified CSS を貼り付けないことを求めます。
- ページの概要を渡します。デザイン値、幅ごとのレイアウト表、セクション一覧です。
- 作業ループを定義します。

ループのツールは ZIP 内の **`capture/check.mjs`** です。Katman の測定・比較コードそのもので、Playwright を使います。Claude Code は毎ターン次を実行します。

```
npm i -D playwright            # 一度だけ。Google Chrome がない場合: npx playwright install chromium
node capture/check.mjs http://localhost:4173
```

このツールは、構築されたサイトを 1440 / 768 / 390 px で、元のページと同じ方法で測定します。結果を `checks/report.md` ファイルに書き出します。レイアウト類似度と知覚的類似度、差分(文字サイズ、セクションの内側余白/間隔/高さ、1 行あたりの要素数、横方向のはみ出し)、ページエラーが含まれます。さらに `checks/build-<w>.png` と `checks/diff-<w>.png` の画像も生成します。プロンプトの目標は、すべての幅で 95% 以上の類似度、最大 6 ターンです。`KATMAN_CHROME=/yol/chrome` で別のブラウザを指定することもできます。

**権限:** クローン作成は `debugger` 権限を使用します。この権限はオプションにできないため、インストール時に「ページのデバッガバックエンドにアクセスする」という警告が表示されます。デバッガはクローン作成と比較の間だけアタッチされ、他のキャプチャモードでは使用されません。タブで DevTools が開いている場合、クローン作成は開始されません。

**クローンの制限事項:**

- クローンはスナップショットであり、サイトの JavaScript は動作しません。メニュー、カルーセル、タブ、ページ内アプリは、キャプチャされた状態のままになります。
- 保持されるもの: CSS の hover/focus 状態、メディアクエリ、CSS アニメーション。保持されないもの: スクリプトによるアニメーション(GSAP など)。
- スクリプトがその時点の幅に応じて書き込んだインライン style は、キャプチャされた幅でのみ正しくなります。比較では、この種の差分がタブレット/スマートフォンのスコアに表れます。
- `srcset` は削除され、画像はキャプチャ時の選択に固定されます。
- コピーされないもの: JS の `FontFace` API のみで追加されたフォント、iframe の内部(ライブで読み込まれる)、WebGL canvas(描画バッファが保持されていない場合は空のまま)。
- 他人のサイトのコピーは、個人的な調査とアーカイブ用です。公開すると著作権を侵害する可能性があります。

## 仕組み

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

`html.to.design` は同じことを `chrome.debugger`(CDP: `DOM.getBoxModel`、`CSS.getPlatformFontsForNode`…)で行っています。Katman は意図的に **debugger 権限を要求しません**。ジオメトリは `getBoundingClientRect` / `Range.getClientRects` で、スタイルは `getComputedStyle` で読み取ります。その代償として、擬似要素とリストマーカーの位置は近似になります(`approximate: true`)。

重要な詳細:

- **テキスト**: インラインフローで複数行にまたがるテキストノードは、文字の矩形に対する二分探索で、行ごとに別々のレイヤーに分割されます(`lineGroup` 共通 ID)。ブロックの唯一の内容である段落は、単一の複数行レイヤーのまま残ります。明示的な `line-height` がある場合、ボックスは half-leading の分だけ補正されます。
- **色**: `oklch()`、`color()`、`lab()` などの形式は、1×1 の canvas に描画して sRGB に変換されます。
- **インライン要素**: ボックスを持たない `<span>`、`<a>` などはレイヤーを生成せず、その子が親フレームに引き継がれます。
- **SVG**: `currentColor` は解決済みの色に固定されます。ビューアでは `<img>` で表示されるため、ページ由来のスクリプトが拡張機能のオリジンで実行されることはありません。
- 同一オリジンの iframe と open の shadow DOM の内容はたどられます。別ドメインの iframe はプレースホルダーのまま残ります。

## `katman.design/1` スキーマ(概要)

```jsonc
{
  "schema": "katman.design/1",
  "coordinateSpace": "parent",          // x/y は親ノード基準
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

フィールド名は、将来 Figma プラグインがこの JSON を `figma.createFrame()` / `createText()` の呼び出しに直接対応付けられるよう、Figma API に近いものが選ばれています。

## 既知の制限事項

- ページ用に読み込まれたウェブフォントのみが名前で記録されます。ビューアにそれらのフォントがない場合、テキストの幅が少し違って見えることがあります。
- `counter()` / `attr()` を含むコンテンツや `position: fixed` の擬似要素はスキップされます。
- 3D 変換は CSS テキストとしてのみ保存されます。変換された親要素の子の位置は近似です。
- 1 回のキャプチャには最大 20.000 レイヤーが含まれます(`stats.truncated`)。
- Chrome の内部ページ(`chrome://`)と Chrome ウェブストアはキャプチャできません。
- モーション記録: 記録開始後に DOM に追加された要素はスナップショットに存在しないため、再生できません(分析にのみ表示されます)。再生は 2D です。`matrix3d` のパースペクティブは破棄されます。追跡される要素は最大 1.500 個です。
- WebGL のシェーダー、Three.js のシーン、Rive のステートマシンの内部状態は読み取られません。これらについては `.glb`/`.riv` ファイルとタブ動画が取得されます。
- タブ動画は、拡張機能がそのタブでポップアップまたはショートカットによって呼び出されたときに開始できます(`tabCapture` のルール)。タブがバックグラウンドに移ると、動画のフレームが止まります。

## 責任ある利用

Katman は他人のサイトをキャプチャしてコピーできます。ご自身が所有している、または許可を得たコンテンツにのみ使用してください。著作権とサイトの利用規約を遵守する責任は利用者にあります。作者は悪用について責任を負いません。

## ライセンス

[MIT](LICENSE)
