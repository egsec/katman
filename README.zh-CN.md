[English](README.md) · [Türkçe](README.tr.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md) · [Português (BR)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [한국어](README.ko.md)

# Katman

一款 Chrome 扩展，可捕获任意网页（或页面中的单个元素），并将其转换为**分层的结构化设计数据**（`katman.design/1` JSON）。捕获的数据会在扩展的查看器中重新绘制、检查，并可导出为 JSON / token CSS。

它受到 `html.to.design`（0.0.208）扩展中经 REA 检查的“捕获页面 → 设计数据”功能的启发；代码从零编写。

## 安装

1. 打开 `chrome://extensions` → 在右上角开启**开发者模式**。
2. 点击**加载已解压的扩展程序** → 选择本 `katman/` 文件夹。
3. 点击工具栏中的 Katman 图标。

## 使用

Katman 的主要功能是**克隆网站**：

1. 在想要克隆的网站上点击 Katman 图标。
2. 点击 **Bu sayfayı klonla**（克隆此页面）（`Alt+Shift+C`）。弹窗会实时显示各个步骤（15–30 秒）。关闭弹窗后，任务仍会在后台继续。
3. 克隆结果会在新标签页中打开：
   - **结果：** 与原站的相似度百分比；分别针对桌面、平板和手机。
   - **Bu klonla ne yapabilirsiniz?**（可以用这个克隆做什么？）
     - *Çevrimdışı kopya*（离线副本）（ZIP）。
     - *Düzenlenebilir koda çevir*（转换为可编辑代码）（选择技术栈和 Claude Code 命令）。
   - **视图：** 并排、滑动对比、显示差异、实时克隆。
   - **详情**（已折叠）：差异、设计摘要、文件和限制。

弹窗中的 **Klonlarım**（我的克隆）列表会显示旧的克隆及其得分。

### 高级工具

弹窗底部折叠的 **Gelişmiş araçlar**（高级工具）部分中，放着克隆不需要的旧工具：

| 操作 | 弹窗 | 快捷键 |
| --- | --- | --- |
| 设计数据：整个页面 | **Tasarım verisi: tüm sayfa** | `Alt+Shift+K` |
| 设计数据：选择一个元素 | **Tasarım verisi: bir öğe seç** → 点击元素（`↑`/`↓` 父/子元素，`Enter` 确认，`Esc` 取消） | `Alt+Shift+L` |
| 录制 / 停止动画 | **Animasyonları kaydet** → 在页面中浏览 → **Kaydı durdur**（或页面上的 ■ Durdur） | `Alt+Shift+M` |

捕获完成后，查看器会在新标签页中打开：

- **图层**树（搜索/筛选），在画布上点击选择，`Ctrl/⌘ + 滚轮` 缩放
- **属性**：位置、尺寸、填充、边框、圆角、效果、auto-layout、文本样式、原始 JSON
- **Token**：最常用的颜色、字体排印、圆角半径、间距、阴影
- **与原页面对比**：将捕获时的截图叠加在上面（整页模式下）
- **下载 JSON** / **Token CSS**（`:root { --color-1: … }`）
- 之前下载的 `.json` 文件可以拖入查看器打开。

选项（弹窗中）：

- *Önce sayfayı kaydır*（先滚动页面）：将页面滚动到底部，以触发懒加载内容。
- *Görselleri JSON'a göm*（将图片嵌入 JSON）：将同源的、`data:` 和 `blob:` 图片以 base64 形式嵌入。
- *Başka alan adlarındaki görselleri de indir*（同时下载其他域名上的图片）：请求可选的 `<all_urls>` 权限，并在后台下载、嵌入 CDN 图片。若不授予此权限，图片仍保留为 URL。
- *Hareket kaydında sekme videosunu da al*（动作录制时同时获取标签页视频）：通过 `tabCapture` + offscreen 文档录制标签页的 WebM 视频（默认开启）。

## 动作录制

用于提取那些随鼠标移动、随滚动播放的网站（例如 landonorris.com：GSAP + ScrollTrigger、Lenis、Three.js、Rive）的动画。录制最长持续 60 秒；页面右下角会显示时长和 **■ Durdur**（■ 停止）按钮（该按钮也会出现在视频中）。

录制期间收集的内容（`doc.motion`，`katman.motion/1`）：

- **输入**：鼠标位置、点击、滚轮、滚动、光标下的图层。不记录键盘。
- **元素轨迹**：每个运动元素的框中心、尺寸、变换矩阵（a, b, c, d）、不透明度，以及 `clip-path`/`filter`/颜色变化（约 30 fps，仅在发生变化时记录）。候选元素：具有 `transform`、`fixed`/`sticky` 定位或 `will-change` 的元素，正在运行 CSS 动画的元素，被 GSAP 控制的元素，以及录制期间 `style`/`class` 发生变化的元素。
- **CSS / WAAPI**：通过 `document.getAnimations()` 获取所有动画和过渡；关键帧、时序、scroll/view-timeline；若可读取，则包括 `@keyframes` 源码。
- **GSAP**（来自页面的 MAIN 环境，`content/main-probe.js`）：所有 tween/timeline、ScrollTrigger（触发器、start/end、scrub、pin）、录制期间新创建的 tween（由鼠标触发的 `gsap.to` 调用，连同其次数），以及来自 `_gsap` 缓存的 GSAP 目标。若没有 `window.gsap`（打包后的网站），则从全局值中的某个 ScrollTrigger/tween 实例向上追溯到根时间轴。
- **Lenis** 设置、**Lottie** 动画的 JSON 数据、**canvas**（Rive/WebGL 推测，以及父元素上的 `data-rive-*` 配置）。
- **文件**：`.riv`、`.glb/.gltf`、HDR、KTX2、Draco、Lottie、Spline、视频、wasm、脚本和样式文件。可在查看器中逐个或批量下载（`İndirilenler/katman/<alan adı>/`）。
- **标签页视频**：由于 canvas/WebGL/Rive 内容无法从 DOM 重新生成，视频会在查看器中适配视口框架，并与时间轴同步播放；可下载为 `.webm`。

查看器底部会出现**时间轴**（播放/暂停 `Boşluk`、速度、光标轨迹、视口跟随、视频）和 **Hareket**（动作）标签页。轨迹会在图层上重新播放。系统会分析每个元素的运动依赖什么（`viewer/motion.js`）：鼠标 x/y（带延迟和 px/px 比例，例如 lerp 跟随）、滚动（视差比例）、固定在屏幕上（fixed/sticky/pin）、非线性滚动/鼠标、由滚动触发、悬停、点击，或自发（时间）。位置相对于最近的被追踪祖先元素测量；仅随祖先一起移动的子元素不会单独列出。

## 克隆网站（无需 AI）

将页面转换为即使没有网络也能打开的**逐像素副本**，并衡量该副本与原页面的相似程度。不使用 AI；一切都在浏览器本地完成。

其设计参考了 Craft Anything（0.6.1，MIT OR Apache-2.0）的“重建网站”流程。Craft 先测量原页面（捕获包），让 AI 重写代码，然后用同样的方法重新测量副本并进行比较。Katman 不做重写这一步，而是冻结页面已渲染的状态；捕获包和比较的逻辑相同。

流程（`background/clone.js`）：

1. **准备：** 将 `chrome.debugger` 附加到标签页（标签页顶部会出现“正在调试”栏）。页面最多滚动 6 秒，加载懒加载的图片。
2. **冻结（A）** — `content/clone.js`：
   - 丢弃 `<script>`、`on*` 事件处理器、`javascript:` 链接、CSP/refresh meta。
   - 保留页面自身的 CSS 及其媒体查询，因此克隆也会适应屏幕宽度。
   - 将 CSS-in-JS 通过 `insertRule` 添加的规则以及 `adoptedStyleSheets` 转储为文本。
   - 开放和封闭（`chrome.dom`）的 shadow DOM 会写成 `<template shadowrootmode>`。
   - canvas 转换为 PNG，图片固定为当前选中的来源（`currentSrc`）。
   - 不获取表单值和 `textarea` 内容。
3. **文件：** CSS、字体、图片和媒体文件依次通过以下途径下载：先是浏览器缓存（`Page.getResourceContent`），然后是普通 `fetch`，最后是不受 CORS 限制的 `Network.loadNetworkResource`。CSS 中的 `url()` 和 `@import` 会被改为本地文件名。限制：每个文件 30 MB，总计 300 MB。
4. **捕获包（B）** — `lib/clone-scripts.js`：提取设计摘要：颜色、字体、间距、圆角、阴影、`:root` 变量、断点、大纲、链接和表单（不含值）。然后在 1440 / 768 / 390 px 宽度下（`Emulation.setDeviceMetricsOverride`）分别：
   - 测量布局（页面高度、H1/H2/正文字号、每个区块的内边距、间隔、内容列以及每行元素数量），
   - 截取整页 PNG（最高 12.000 px），
   - 1,5 秒后再截取第二张图，找出自发变化的区域（noise 掩码）。
5. **比较（C）** — `lib/compare.js`：克隆在 `clone/frame.html` 中打开，在相同宽度下用相同脚本测量并截图。为此会短暂打开并关闭一个标签页。计算两个得分，自发变化的方块不计入：
   - **布局相似度：** 平均颜色匹配的 16 px 方块所占比例。
   - **感知相似度：** 基于亮度、以 8×8 块计算的 SSIM。

   此外还会列出布局差异（字号、区块数量、内边距、列数、高度、横向溢出）以及克隆中无法加载的字体。

完成后会打开**克隆查看器**（`clone/clone.html`）：

- 按宽度提供并排 / 滑块 / 差异图 / 实时克隆视图。
- 总体得分和各宽度得分、差异列表、设计摘要、限制。
- **下载 ZIP：**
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
- **Yeniden karşılaştır**（重新比较）和 **Klonu aç**（打开克隆）（整页预览）。

### 实时绘制（WebGL 录制器）

在某些网站上，标题或背景不是图片：它们由 JavaScript 和 WebGL 在浏览器中实时绘制，并对鼠标作出反应。冻结的克隆只能将它们保存为单帧。因此，若页面中有 canvas，克隆会多执行一步（`background/webgl.js`，`lib/webgl-hook.js`）：

1. 在网站代码运行之前注入一个钩子，并且页面会**重新加载一次**。该钩子在不做任何修改的情况下监视发往 WebGL 的调用：
   - 着色器（shader）源码，
   - uniform 及其随时间变化的值，
   - 纹理（图片、写入 canvas 的文本、视频），
   - 绘制次数和鼠标移动。
2. 对每个正在绘制且可见的 WebGL canvas（最多 3 个），通过程序将鼠标移动到以下位置：外部、中间、左、右、上、下。在每个位置获取 canvas 的画面和 uniform 值。此外还会测量一次移动之后数值如何稳定下来，以及鼠标静止时随时间变化的内容。
3. 无需 AI 的分析：
   - 将 uniform 分量对鼠标 x/y 位置做线性拟合（斜率、常数、r）。
   - 计算平滑时长以及 60 fps 下的 lerp 系数。
   - 求出随时间变化的值每秒的增量。
   - 标记随鼠标变化的矩阵（物体在旋转/倾斜）。
   - 检测库：Three.js、PixiJS、OGL 等。

ZIP 中的 `capture/webgl/` 文件夹：

```
README.md               canvas başına: konum, programlar, fareye tepki, yumuşatma, zaman, dokular
webgl.json              tüm veriler (uniform zaman çizelgesi, örnekler, ilişkiler)
shaders/program-N.vert|frag
textures/texture-N.png  canvas/bitmap dokularının kopyası (görsel dokular assets/ içinde)
interaction/canvas-N-<konum>.png, canvas-N-time-<i>.png
```

Claude Code 提示词中会加入“Canlı çizimler”（实时绘制）部分：要求它用相同的着色器和测得的数值重新构建效果，而不是用静态图片敷衍。`capture/check.mjs` 也会在桌面宽度下将鼠标移动到相同位置，并在每个位置将同一区域与原页面比较（报告中的“Canlı çizimler”表格）。

限制：
- 计算数值的 JavaScript 不会被录制，而是从测量结果中推断。
- Worker 内的 OffscreenCanvas 和来自其他源的 iframe 不会被录制。
- 非线性响应是近似的。
- 录制期间标签页会重新加载一次。

### 用 Claude Code 重建

冻结的克隆是逐像素一致的，但无法编辑：其中是网站压缩后的 CSS，且没有 JavaScript。要获得干净、可编辑的源代码，请在查看器中选择技术栈，然后按下 **Prompt'u kopyala**（复制提示词）按钮。可选项：纯 HTML+CSS、React+Vite+Tailwind、Next.js+Tailwind、Astro。同一提示词也会作为 `PROMPT.md` 放入 ZIP（`lib/clone-prompt.js`）：

```
unzip site-klon.zip -d site && cd site
claude "$(cat PROMPT.md)"
```

该提示词参照 Craft Anything 的 builder 指令编写：

- 说明文件夹中有什么，以及哪些文件是哪些值的来源。
- 要求从 `capture.json` 中原样取值，使用相同的字体和相同的断点，并且在手机上不出现横向偏移。
- 要求不要粘贴压缩后的 CSS。
- 给出页面摘要：设计值、按宽度划分的布局表和区块列表。
- 定义一个工作循环。

循环中的工具是 ZIP 中的 **`capture/check.mjs`**：与 Katman 的测量和比较代码完全相同，只是通过 Playwright 运行。Claude Code 每一轮都会运行以下命令：

```
npm i -D playwright            # bir kez; Google Chrome yoksa: npx playwright install chromium
node capture/check.mjs http://localhost:4173
```

该工具以与原页面相同的方法，在 1440 / 768 / 390 px 下测量所构建的网站。结果写入 `checks/report.md` 文件：布局和感知相似度、差异（字号、区块内边距/间隔/高度、每行元素数量、横向溢出）以及页面错误。同时生成 `checks/build-<w>.png` 和 `checks/diff-<w>.png` 图像。提示词中的目标：每个宽度下相似度至少 95%，最多 6 轮。也可以通过 `KATMAN_CHROME=/yol/chrome` 指定其他浏览器。

**权限：** 克隆使用 `debugger` 权限。由于该权限无法设为可选，安装时会出现“访问页面调试器后端”的警告。调试器仅在克隆和比较期间附加；其他捕获模式不使用它。若标签页中已打开 DevTools，则克隆无法启动。

**克隆的限制：**

- 克隆是一份快照；网站的 JavaScript 不会运行。菜单、轮播、标签页和页内应用会停留在被捕获时的状态。
- 保留的内容：CSS 的 hover/focus 状态、媒体查询、CSS 动画。不保留的内容：通过脚本实现的动画（GSAP 等）。
- 脚本按当前宽度写入的内联样式仅在被捕获的宽度下正确。比较会在平板/手机得分中体现这类差异。
- `srcset` 会被移除；图片固定为捕获时的选择。
- 不会复制的内容：仅通过 JS `FontFace` API 添加的字体、iframe 内部（实时加载）、WebGL canvas（若绘制缓冲区未被保留则为空白）。
- 他人网站的副本仅供个人研究和存档；发布可能侵犯版权。

## 工作原理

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

`html.to.design` 通过 `chrome.debugger`（CDP：`DOM.getBoxModel`、`CSS.getPlatformFontsForNode`……）完成同样的工作。Katman 有意**不请求 debugger 权限**：几何信息通过 `getBoundingClientRect` / `Range.getClientRects` 读取，样式通过 `getComputedStyle` 读取。代价是伪元素和列表标记的位置只是近似的（`approximate: true`）。

重要细节：

- **文本**：在行内流中跨多行的文本节点，通过对字符矩形进行二分查找，逐行拆分为独立图层（共用 `lineGroup` 标识）。作为块内唯一内容的段落，则保留为一个单图层的多行文本。若存在显式的 `line-height`，则框会按半行距（half-leading）进行修正。
- **颜色**：`oklch()`、`color()`、`lab()` 等格式会被绘制到 1×1 canvas 上，并降为 sRGB。
- **行内元素**：没有框的 `<span>`、`<a>` 等不会产生图层；其子元素会上移到父框架。
- **SVG**：`currentColor` 会被固定为解析后的颜色。在查看器中通过 `<img>` 显示，这样来自页面的脚本就无法在扩展源中运行。
- 会遍历同源 iframe 和开放 shadow DOM 的内容。其他域名的 iframe 保留为占位符。

## `katman.design/1` 模式（摘要）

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

字段名称刻意选得接近 Figma API，以便今后 Figma 扩展可以将此 JSON 直接映射到 `figma.createFrame()` / `createText()` 调用。

## 已知限制

- 只有页面加载过的网页字体才会按名称记录；若查看器没有这些字体，文本宽度可能会略有不同。
- 带有 `counter()` / `attr()` 内容的伪元素以及 `position: fixed` 的伪元素会被跳过。
- 3D 变换仅以 CSS 文本形式保存。经过变换的父元素的子元素位置是近似的。
- 一次捕获最多包含 20.000 个图层（`stats.truncated`）。
- 无法捕获 Chrome 内部页面（`chrome://`）和 Web Store。
- 动作录制：录制开始后添加到 DOM 的元素不在快照中，因此无法重新播放（仅在分析中可见）。重新播放是 2D 的；`matrix3d` 的透视会被丢弃。最多追踪 1.500 个元素。
- 不会读取 WebGL shader、Three.js 场景和 Rive state machine 的内部状态；对于这些，会获取 `.glb`/`.riv` 文件和标签页视频。
- 标签页视频只有在通过弹窗或快捷键在该标签页中调用扩展时才能启动（`tabCapture` 规则）。若标签页切换到后台，视频帧会停止。

## 负责任地使用

Katman 可以捕获并复制他人的网站。请仅在你拥有或已获许可的内容上使用；遵守版权和网站使用条款是你自己的责任。作者对滥用不承担责任。

## 许可证

[MIT](LICENSE)
