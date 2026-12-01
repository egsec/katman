[English](README.md) · [Türkçe](README.tr.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md) · [Português (BR)](README.pt-BR.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [한국어](README.ko.md)

# Katman

Extensão do Chrome que captura qualquer página web (ou um único elemento da página) e a converte em
**dados de design estruturados e em camadas** (JSON `katman.design/1`).
Os dados capturados são redesenhados, inspecionados no visualizador da extensão e exportados como JSON /
CSS de tokens.

Inspirada no recurso "capturar a página → dados de design" da extensão `html.to.design` (0.0.208),
analisado com REA; o código foi escrito do zero.

## Instalação

1. Em `chrome://extensions` → ative o **Modo do desenvolvedor** no canto superior direito.
2. **Carregar sem compactação** → selecione esta pasta `katman/`.
3. Clique no ícone do Katman na barra de ferramentas.

## Uso

A principal função do Katman é **clonar sites**:

1. No site que você quer clonar, clique no ícone do Katman.
2. **Bu sayfayı klonla** (Clonar esta página) (`Alt+Shift+C`). O popup mostra as etapas ao vivo (15–30 s). Se você o fechar, o trabalho continua em segundo plano.
3. O clone abre em uma nova aba:
   - **Sonuç** (Resultado): quanto o clone se parece com o original, em porcentagem; separadamente para desktop, tablet e celular.
   - **Bu klonla ne yapabilirsiniz?** (O que você pode fazer com este clone?)
     - *Çevrimdışı kopya* (Cópia offline) (ZIP).
     - *Düzenlenebilir koda çevir* (Converter em código editável) (escolha de tecnologia e comando do Claude Code).
   - **Görünümler** (Visualizações): lado a lado, deslizar para comparar, mostrar diferenças, clone ao vivo.
   - **Ayrıntılar** (Detalhes) (recolhido): diferenças, resumo do design, arquivos e limites.

A lista **Klonlarım** (Meus clones) no popup mostra os clones antigos com suas pontuações.

### Ferramentas avançadas

Na seção recolhida **Gelişmiş araçlar** (Ferramentas avançadas), na parte inferior do popup, ficam as
ferramentas antigas que não são necessárias para clonar:

| Ação | Popup | Atalho |
| --- | --- | --- |
| Dados de design: página inteira | **Tasarım verisi: tüm sayfa** (Dados de design: página inteira) | `Alt+Shift+K` |
| Dados de design: selecionar um elemento | **Tasarım verisi: bir öğe seç** (Dados de design: selecionar um elemento) → clique no elemento (`↑`/`↓` elemento pai/filho, `Enter` confirma, `Esc` cancela) | `Alt+Shift+L` |
| Gravar / parar animações | **Animasyonları kaydet** (Gravar animações) → navegue pela página → **Kaydı durdur** (Parar gravação) (ou ■ Durdur (Parar) na página) | `Alt+Shift+M` |

Quando a captura termina, o visualizador abre em uma nova aba:

- Árvore de **Katmanlar** (Camadas) (busca/filtro), seleção clicando no canvas, zoom com `Ctrl/⌘ + roda do mouse`
- **Özellikler** (Propriedades): posição, tamanho, preenchimentos, borda, canto, efeitos, auto-layout, estilo de texto, JSON bruto
- **Token'lar** (Tokens): cores mais usadas, tipografia, raios de canto, espaçamentos, sombras
- **Aslıyla karşılaştır** (Comparar com o original): sobrepõe a captura de tela do momento da captura (no modo página inteira)
- **JSON indir** (Baixar JSON) / **Token CSS** (`:root { --color-1: … }`)
- Um arquivo `.json` baixado anteriormente pode ser aberto arrastando-o para o visualizador.

Opções (popup):

- *Önce sayfayı kaydır* (Rolar a página primeiro): rola a página até o fim para disparar conteúdo de carregamento tardio.
- *Görselleri JSON'a göm* (Incorporar imagens no JSON): incorpora em base64 imagens da mesma origem, `data:` e `blob:`.
- *Başka alan adlarındaki görselleri de indir* (Baixar também imagens de outros domínios): solicita a permissão opcional `<all_urls>` e
  também baixa e incorpora em segundo plano as imagens de CDN. Se essa permissão não for concedida, as imagens permanecem como URL.
- *Hareket kaydında sekme videosunu da al* (Capturar também o vídeo da aba na gravação de movimento): grava o vídeo WebM da aba com `tabCapture` + documento offscreen
  (ativado por padrão).

## Gravação de movimento

Serve para extrair as animações de sites que avançam com o mouse e se movem com a rolagem
(ex.: landonorris.com: GSAP + ScrollTrigger, Lenis, Three.js, Rive). A gravação dura no máximo 60 s; no canto
inferior direito da página aparecem o tempo e o botão **■ Durdur** (Parar) (esse botão também aparece no vídeo).

O que é coletado durante a gravação (`doc.motion`, `katman.motion/1`):

- **Entradas**: posição do mouse, cliques, roda, rolagem, a camada sob o cursor. O teclado não é gravado.
- **Rastros de elementos**: centro da caixa, tamanho, matriz de transformação (a, b, c, d),
  opacidade e mudanças de `clip-path`/`filter`/cor de cada elemento que se move (~30 fps, somente quando muda). Elementos candidatos:
  os que têm `transform`, posição `fixed`/`sticky` ou `will-change`, os que têm animação CSS em execução,
  os controlados pelo GSAP e os que tiveram `style`/`class` alterados durante a gravação.
- **CSS / WAAPI**: todas as animações e transições via `document.getAnimations()`; keyframes, temporização,
  scroll/view-timeline; a fonte de `@keyframes` quando for legível.
- **GSAP** (do mundo MAIN da página, `content/main-probe.js`): todos os tweens/timelines, ScrollTriggers
  (gatilho, start/end, scrub, pin), tweens criados durante a gravação (chamadas `gsap.to`
  disparadas pelo mouse, com suas contagens) e alvos do GSAP a partir do cache `_gsap`. Se `window.gsap` não existir (sites
  empacotados), sobe-se até a timeline raiz a partir de uma instância de ScrollTrigger/tween em valores globais.
- Configurações do **Lenis**, dados JSON de animações **Lottie**, **canvas** (estimativa de Rive/WebGL e
  a configuração `data-rive-*` em elementos pai).
- **Arquivos**: `.riv`, `.glb/.gltf`, HDR, KTX2, Draco, Lottie, Spline, vídeo, wasm, scripts e arquivos
  de estilo. Baixados do visualizador um a um ou em lote (`Downloads/katman/<nome do domínio>/`).
- **Vídeo da aba**: como o conteúdo de canvas/WebGL/Rive não pode ser reproduzido a partir do DOM, ele é ajustado no visualizador ao
  quadro do viewport e reproduzido em sincronia com a linha do tempo; pode ser baixado como `.webm`.

No visualizador, a parte inferior abre a **linha do tempo** (reproduzir/pausar `Espaço`, velocidade, rastro do cursor, acompanhamento
do viewport, vídeo) e a aba **Hareket** (Movimento). Os rastros são reproduzidos sobre as camadas. Para cada elemento,
analisa-se a que o movimento está ligado (`viewer/motion.js`): x/y do mouse (com atraso e razão px/px,
ex.: seguimento com lerp), rolagem (razão de parallax), fixo na tela (fixed/sticky/pin), rolagem/mouse
não linear, disparado pela rolagem, hover, clique ou espontâneo (tempo). A posição é medida
em relação ao ancestral rastreado mais próximo; filhos que só se movem junto com o ancestral não são listados separadamente.

## Clonar o site (sem IA)

Converte a página em uma **cópia fiel** que abre até sem internet e mede
o quanto a cópia se parece com o original. Não usa IA; tudo acontece no navegador, localmente.

Foi projetado a partir da análise do fluxo "refazer o site" do Craft Anything (0.6.1, MIT OR Apache-2.0). O Craft mede o original
(pacote de captura), faz a IA reescrever o código e depois mede a cópia da mesma forma
para comparar. O Katman, em vez da etapa de reescrita, congela o estado renderizado da página; o pacote de captura e a comparação seguem a mesma lógica.

Fluxo (`background/clone.js`):

1. **Preparação:** `chrome.debugger` é anexado à aba (a barra "depuração em andamento" aparece
   no topo da aba). A página é rolada por no máximo 6 s e as imagens de carregamento tardio são carregadas.
2. **Congelamento (A)** — `content/clone.js`:
   - `<script>`, manipuladores de evento `on*`, links `javascript:`, metas CSP/refresh são descartados.
   - O CSS próprio da página é preservado com suas media queries, de modo que o clone também se adapta à largura da tela.
   - Regras de CSS-in-JS inseridas com `insertRule` e `adoptedStyleSheets` são convertidas em texto.
   - Shadow DOM aberto e fechado (`chrome.dom`) é escrito como `<template shadowrootmode>`.
   - Canvas são convertidos em PNG, imagens são fixadas na fonte atualmente selecionada (`currentSrc`).
   - Valores de formulário e o conteúdo de `textarea` não são capturados.
3. **Arquivos:** arquivos de CSS, fonte, imagem e mídia são baixados pelos seguintes caminhos, em ordem: primeiro o cache
   do navegador (`Page.getResourceContent`), depois `fetch` normal, por último
   `Network.loadNetworkResource`, que não é barrado pelo CORS. `url()` e `@import` dentro do CSS são convertidos
   em nomes de arquivos locais. Limites: 30 MB por arquivo, 300 MB no total.
4. **Pacote de captura (B)** — `lib/clone-scripts.js`: o resumo do design é extraído: cores, fontes,
   espaçamentos, cantos, sombras, variáveis `:root`, breakpoints, contornos, links
   e formulários (exceto valores). Em seguida, nas larguras de 1440 / 768 / 390 px
   (`Emulation.setDeviceMetricsOverride`), para cada uma:
   - o layout é medido (altura da página, tamanhos de H1/H2/texto, padding interno e espaçamento de cada seção,
     coluna de conteúdo e número de itens por linha),
   - é tirado um PNG da página inteira (no máximo 12.000 px),
   - após 1,5 s, uma segunda imagem revela as áreas que mudam sozinhas (máscara de ruído).
5. **Comparação (C)** — `lib/compare.js`: o clone é aberto em `clone/frame.html`, medido
   com os mesmos scripts nas mesmas larguras e capturado em imagem. Para isso, uma aba é aberta
   e fechada rapidamente. Duas pontuações são calculadas, sem contar os quadros que mudam sozinhos:
   - **Similaridade de layout:** proporção de quadrados de 16 px cuja cor média coincide.
   - **Similaridade perceptual:** SSIM com blocos de 8×8 sobre a luminância.

   Também são listadas as diferenças de layout (tamanho da fonte, número de seções, padding interno, número de colunas, altura,
   estouro horizontal) e as fontes que não puderam ser carregadas no clone.

Ao terminar, abre-se o **visualizador de clone** (`clone/clone.html`):

- Visualizações lado a lado / controle deslizante / mapa de diferenças / clone ao vivo por largura.
- Pontuações gerais e por largura, lista de diferenças, resumo do design, limites.
- **ZIP indir** (Baixar ZIP):
  ```
  index.html                  página congelada sem scripts (abre direto do disco)
  assets/                     CSS, fonte, imagem, mídia
  README.md                   resumo do design, layout em cada largura, comparação
  capture/capture.json        katman.clone/1: design, layouts, screenshots, files, limitations, compare
  capture/screenshot-<w>.png  original, página inteira
  capture/noise-<w>.png       áreas que mudam sozinhas (quadrados brancos)
  capture/clone-<w>.png       clone, página inteira
  capture/compare.json        pontuações e diferenças
  ```
- **Yeniden karşılaştır** (Comparar novamente) e **Klonu aç** (Abrir o clone) (prévia da página inteira).

### Desenhos ao vivo (gravador WebGL)

Em alguns sites, títulos ou fundos não são imagens: são desenhados ao vivo no navegador com
JavaScript e WebGL e reagem ao mouse. O clone congelado só consegue
guardá-los como um único quadro. Por isso, se a página tiver canvas, a clonagem dá mais um passo
(`background/webgl.js`, `lib/webgl-hook.js`):

1. Um hook que roda antes do código do site é adicionado e a página é **recarregada uma vez**. O hook
   observa, sem alterar, as chamadas feitas ao WebGL:
   - código-fonte dos shaders (sombreadores),
   - uniforms e seus valores ao longo do tempo,
   - texturas (imagem, texto escrito no canvas, vídeo),
   - contagens de desenho e movimentos do mouse.
2. Para cada canvas WebGL visível que desenha (no máximo 3), o mouse é levado programaticamente
   às seguintes posições: fora, centro, esquerda, direita, topo, base. Em cada posição, são capturados a imagem do canvas e os valores
   dos uniforms. Também são medidos como os valores se estabilizam após um movimento e o que muda
   com o tempo enquanto o mouse está parado.
3. Análise sem IA:
   - Os componentes dos uniforms são ajustados linearmente à posição x/y do mouse (inclinação, constante, r).
   - Calculam-se o tempo de suavização e o coeficiente de lerp a 60 fps.
   - Encontra-se o incremento por segundo do que muda com o tempo.
   - Matrizes que mudam com o mouse (objeto girando/inclinando) são sinalizadas.
   - A biblioteca é detectada: Three.js, PixiJS, OGL etc.

A pasta `capture/webgl/` no ZIP:

```
README.md               por canvas: posição, programas, reação ao mouse, suavização, tempo, texturas
webgl.json              todos os dados (linha do tempo dos uniforms, amostras, relações)
shaders/program-N.vert|frag
textures/texture-N.png  cópia das texturas de canvas/bitmap (texturas de imagem ficam em assets/)
interaction/canvas-N-<posição>.png, canvas-N-time-<i>.png
```

Uma seção "Canlı çizimler" (Desenhos ao vivo) é adicionada ao prompt do Claude Code: pede-se que o efeito seja recriado com os mesmos
shaders e valores medidos, em vez de ser resolvido com uma imagem estática. `capture/check.mjs` também leva o mouse
às mesmas posições na largura de desktop e compara a mesma região com o original em cada posição
(tabela "Canlı çizimler" (Desenhos ao vivo) no relatório).

Limites:
- O JavaScript que calcula os valores não é gravado; ele é inferido a partir das medições.
- OffscreenCanvas dentro de workers e iframes de outra origem não entram na gravação.
- Respostas não lineares são aproximadas.
- Durante a gravação, a aba é recarregada uma vez.

### Recriar com o Claude Code

O clone congelado é fiel, mas não editável: contém o CSS minificado do site e
não tem JavaScript. Para obter um código-fonte limpo e editável, escolhe-se a tecnologia no visualizador
e clica-se no botão **Prompt'u kopyala** (Copiar prompt). Opções: HTML+CSS puro, React+Vite+Tailwind,
Next.js+Tailwind, Astro. O mesmo prompt também vem no ZIP como `PROMPT.md` (`lib/clone-prompt.js`):

```
unzip site-klon.zip -d site && cd site
claude "$(cat PROMPT.md)"
```

O prompt foi escrito tomando como exemplo a instrução de builder do Craft Anything:

- Diz o que há na pasta e qual é a fonte de cada valor.
- Pede que os valores sejam tirados literalmente de `capture.json`, que as mesmas fontes e os mesmos breakpoints
  sejam usados e que não haja deslocamento lateral no celular.
- Pede que o CSS minificado não seja colado.
- Fornece o resumo da página: valores de design, tabela de layout por largura e lista de seções.
- Define um ciclo de trabalho.

A ferramenta do ciclo é o **`capture/check.mjs`** do ZIP: exatamente o mesmo código de medição e comparação do Katman,
com Playwright. A cada rodada, o Claude Code executa:

```
npm i -D playwright            # uma vez; sem Google Chrome: npx playwright install chromium
node capture/check.mjs http://localhost:4173
```

A ferramenta mede o site construído a 1440 / 768 / 390 px com o mesmo método usado no original. Escreve os resultados
em `checks/report.md`: similaridade de layout e perceptual, diferenças (tamanhos de fonte,
padding/espaçamento/altura das seções, itens por linha, estouro lateral) e erros da página.
Também gera as imagens `checks/build-<w>.png` e `checks/diff-<w>.png`.
A meta no prompt: no mínimo 95% de similaridade em cada largura, no máximo 6 rodadas.
Outro navegador pode ser informado com `KATMAN_CHROME=/caminho/chrome`.

**Permissão:** a clonagem usa a permissão `debugger`. Como essa permissão não pode ser opcional, na instalação
aparece o aviso "acessar o back-end do depurador da página". O depurador só é anexado durante a clonagem
e a comparação; os demais modos de captura não o usam. Se o DevTools estiver aberto na aba, a clonagem não inicia.

**Limites do clone:**

- O clone é um instantâneo; o JavaScript do site não é executado. Menus, carrosséis, abas e
  aplicativos dentro da página permanecem no estado em que foram capturados.
- Preservados: estados CSS hover/focus, media queries, animações CSS. Não preservados: animações
  feitas por script (GSAP etc.).
- Estilos inline que o script escreve conforme a largura do momento só estão corretos na largura em que foram capturados.
  A comparação mostra essas diferenças na pontuação de tablet/celular.
- `srcset` é removido; a imagem é fixada na escolha do momento da captura.
- Não copiados: fontes adicionadas apenas pela API JS `FontFace`, o interior de iframes (carregado
  ao vivo), canvas WebGL (ficam vazios se o buffer de desenho não for preservado).
- A cópia do site de terceiros é para análise pessoal e arquivo; publicá-la pode violar direitos autorais.

## Como funciona

```
popup / atalho ──► background.js (service worker)
                      │  chrome.scripting.executeScript(content/capture.js)  [activeTab]
                      ▼
                 content/capture.js  (na página, mundo isolado)
                      │  percurso do DOM + getComputedStyle + retângulos de Range
                      │  → documento katman.design/1
                      ▼  chrome.runtime.sendMessage
                 background.js ── incorpora imagens remotas (se houver permissão)
                      │          ── salva no IndexedDB (lib/db.js)
                      ▼
                 viewer/viewer.html?id=…  ── redesenha com render.js
```

O `html.to.design` faz o mesmo trabalho com `chrome.debugger` (CDP: `DOM.getBoxModel`,
`CSS.getPlatformFontsForNode`…). O Katman deliberadamente **não pede a permissão debugger**:
a geometria é lida com `getBoundingClientRect` / `Range.getClientRects` e os estilos
com `getComputedStyle`. O custo disso é que a posição de pseudoelementos e de marcadores de lista
é aproximada (`approximate: true`).

Detalhes importantes:

- **Texto**: nós de texto que se estendem por várias linhas no fluxo inline são divididos em camadas
  separadas, linha por linha, por busca binária sobre os retângulos de caracteres
  (identificador comum `lineGroup`). Parágrafos que são o único conteúdo do bloco permanecem como uma
  única camada de várias linhas. Se houver um `line-height` explícito, a caixa é corrigida
  pela metade do espaço (half-leading).
- **Cores**: formatos como `oklch()`, `color()`, `lab()` são pintados em um canvas 1×1 e reduzidos a sRGB.
- **Elementos inline**: `<span>`, `<a>` e similares sem caixa não geram camada; seus filhos são repassados ao quadro pai.
- **SVG**: `currentColor` é fixado na cor resolvida. No visualizador é exibido
  com `<img>`, de modo que scripts vindos da página não possam rodar na origem da extensão.
- Iframes da mesma origem e o conteúdo de shadow DOM aberto são percorridos. Iframes de outro domínio permanecem como marcador de posição.

## Esquema `katman.design/1` (resumo)

```jsonc
{
  "schema": "katman.design/1",
  "coordinateSpace": "parent",          // x/y relativos ao nó pai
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

Os nomes dos campos foram escolhidos próximos à API do Figma, para que uma futura extensão do Figma possa mapear
este JSON diretamente para chamadas `figma.createFrame()` /
`createText()`.

## Limitações conhecidas

- Apenas as fontes web carregadas para a página são registradas, com seus nomes; se o visualizador não tiver
  essas fontes, as larguras do texto podem parecer um pouco diferentes.
- Pseudoelementos com conteúdo `counter()` / `attr()` e com `position: fixed` são ignorados.
- Transformações 3D são guardadas apenas como texto CSS. A posição dos filhos
  de um elemento pai transformado é aproximada.
- Uma captura contém no máximo 20.000 camadas (`stats.truncated`).
- Páginas internas do Chrome (`chrome://`) e a Chrome Web Store não podem ser capturadas.
- Gravação de movimento: elementos adicionados ao DOM depois do início da gravação não estão no instantâneo,
  portanto não podem ser reproduzidos (aparecem apenas na análise). A reprodução é 2D; a perspectiva
  de `matrix3d` é descartada. No máximo 1.500 elementos são rastreados.
- Os shaders WebGL, a cena Three.js e o estado interno da state machine do Rive não são lidos; para eles,
  são obtidos os arquivos `.glb`/`.riv` e o vídeo da aba.
- O vídeo da aba só pode ser iniciado quando a extensão é invocada nessa aba por popup ou atalho
  (regra do `tabCapture`). Se a aba for para segundo plano, os quadros do vídeo param.

## Uso responsável

O Katman pode capturar e copiar sites de terceiros. Use-o apenas em conteúdo que você possui ou para o qual
tem permissão; cumprir os direitos autorais e os termos de uso do site é responsabilidade sua.
Os autores não se responsabilizam por uso indevido.

## Licença

[MIT](LICENSE)
