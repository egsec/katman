// Katman yakalama betiği. Sayfaya chrome.scripting ile (izole dünyada) enjekte edilir.
// Görünen DOM'u gezip Figma benzeri bir katman ağacına (katman.design/1) dönüştürür.
(() => {
  if (window.__katman) return;

  const SCHEMA = 'katman.design/1';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MAX_NODES = 20000;
  const MAX_INLINE_ASSET_BYTES = 5 * 1024 * 1024;
  const MAX_TOTAL_ASSET_BYTES = 40 * 1024 * 1024;

  // ---------------------------------------------------------------- renkler

  const colorCache = new Map();
  let colorCtx = null;

  function round(n, p = 2) {
    const f = 10 ** p;
    return Math.round(n * f) / f;
  }

  // Her CSS rengini {r,g,b,a} (0..1) değerine çevirir. rgb() dışındaki biçimler
  // (oklch, color(), lab...) bir piksel boyanıp geri okunarak sRGB'ye indirgenir.
  function parseColor(str) {
    if (!str || str === 'transparent' || str === 'none') return null;
    if (colorCache.has(str)) return colorCache.get(str);
    let c = null;
    const m = str.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/);
    if (m) {
      let a = m[4] === undefined ? 1 : parseFloat(m[4]);
      if (m[5] === '%') a /= 100;
      c = { r: +m[1] / 255, g: +m[2] / 255, b: +m[3] / 255, a };
    } else {
      if (!colorCtx) {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 1;
        colorCtx = cv.getContext('2d', { willReadFrequently: true });
      }
      colorCtx.clearRect(0, 0, 1, 1);
      colorCtx.fillStyle = '#000';
      colorCtx.fillStyle = str;
      colorCtx.fillRect(0, 0, 1, 1);
      const d = colorCtx.getImageData(0, 0, 1, 1).data;
      c = { r: d[0] / 255, g: d[1] / 255, b: d[2] / 255, a: d[3] / 255 };
    }
    c = { r: round(c.r, 4), g: round(c.g, 4), b: round(c.b, 4), a: round(c.a, 4) };
    if (c.a === 0) c = null;
    colorCache.set(str, c);
    return c;
  }

  function toHex(c) {
    const h = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
    return '#' + h(c.r) + h(c.g) + h(c.b) + (c.a < 1 ? h(c.a) : '');
  }

  // Virgülle ayrılmış CSS listesini parantez içini bölmeden ayırır.
  function splitTopLevel(str, sep = ',') {
    const out = [];
    let depth = 0;
    let cur = '';
    for (const ch of str) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      if (ch === sep && depth === 0) {
        out.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  const COLOR_TOKEN = /(rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|lab\([^)]*\)|lch\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8}\b|\b[a-z]+\b)/i;

  function px(v) {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  }

  // ------------------------------------------------------------- stil çözümü

  function parseShadows(str, inset) {
    if (!str || str === 'none') return [];
    const effects = [];
    for (const part of splitTopLevel(str)) {
      const isInset = /\binset\b/.test(part);
      if (isInset !== inset) continue;
      const cm = part.replace(/\binset\b/, '').match(COLOR_TOKEN);
      const color = cm ? parseColor(cm[0]) : null;
      const rest = cm ? part.replace(cm[0], '') : part;
      const nums = (rest.match(/-?[\d.]+px/g) || []).map(px);
      if (!color) continue;
      effects.push({
        type: inset ? 'INNER_SHADOW' : 'DROP_SHADOW',
        color,
        offset: { x: nums[0] || 0, y: nums[1] || 0 },
        radius: nums[2] || 0,
        spread: nums[3] || 0,
      });
    }
    return effects;
  }

  function parseLinearGradient(css) {
    const m = css.match(/^(repeating-)?linear-gradient\((.*)\)$/s);
    if (!m) return null;
    const parts = splitTopLevel(m[2]);
    let angle = 180;
    const first = parts[0];
    if (/^-?[\d.]+(deg|turn|rad|grad)$/.test(first)) {
      const n = parseFloat(first);
      angle = first.endsWith('turn') ? n * 360 : first.endsWith('rad') ? (n * 180) / Math.PI : first.endsWith('grad') ? n * 0.9 : n;
      parts.shift();
    } else if (first.startsWith('to ')) {
      const dirs = { 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270, 'to top right': 45, 'to right top': 45, 'to bottom right': 135, 'to right bottom': 135, 'to bottom left': 225, 'to left bottom': 225, 'to top left': 315, 'to left top': 315 };
      angle = dirs[first] ?? 180;
      parts.shift();
    }
    const stops = [];
    for (const p of parts) {
      const cm = p.match(COLOR_TOKEN);
      if (!cm) continue;
      const color = parseColor(cm[0]) || { r: 0, g: 0, b: 0, a: 0 };
      const pos = p.replace(cm[0], '').match(/-?[\d.]+%/);
      stops.push({ color, position: pos ? round(parseFloat(pos[0]) / 100, 4) : null });
    }
    // Konumu verilmeyen duraklar eşit aralıklarla dağıtılır (CSS davranışı).
    stops.forEach((s, i) => {
      if (s.position === null) s.position = stops.length === 1 ? 0 : round(i / (stops.length - 1), 4);
    });
    return { angle, stops, repeating: !!m[1] };
  }

  function scaleModeFromSize(size) {
    if (size === 'cover') return 'FILL';
    if (size === 'contain') return 'FIT';
    if (size === 'auto' || size === 'auto auto') return 'TILE';
    return 'CROP';
  }

  // ----------------------------------------------------------------- yakalama

  function createCapture(opts) {
    let nextId = 1;
    let nodeCount = 0;
    let truncated = false;
    const assets = { images: {} };
    const assetByUrl = new Map();
    // Hareket kaydı, izlediği DOM öğelerini katman düğümlerine bu harita ile bağlar.
    const nodeIds = new WeakMap();
    const stats = { elements: 0, textLayers: 0, images: 0, vectors: 0, skippedHidden: 0, skippedPseudo: 0, crossOriginFrames: 0 };
    const limitations = new Set();

    function newId() {
      return 'n' + nextId++;
    }

    function assetFor(url, meta = {}) {
      if (!url) return null;
      if (assetByUrl.has(url)) return assetByUrl.get(url);
      const id = 'img' + (assetByUrl.size + 1);
      assetByUrl.set(url, id);
      assets.images[id] = { url, ...meta };
      return id;
    }

    function fillsFromBackground(cs, w, h) {
      const fills = [];
      const bg = parseColor(cs.backgroundColor);
      if (bg) fills.push({ type: 'SOLID', color: bg });
      const img = cs.backgroundImage;
      if (img && img !== 'none') {
        const layers = splitTopLevel(img);
        const sizes = splitTopLevel(cs.backgroundSize);
        const positions = splitTopLevel(cs.backgroundPosition);
        const repeats = splitTopLevel(cs.backgroundRepeat);
        // CSS listesinde ilk katman en üsttedir; Figma'da dizinin sonu en üsttedir.
        for (let i = layers.length - 1; i >= 0; i--) {
          const layer = layers[i];
          const url = layer.match(/^url\(["']?(.*?)["']?\)$/);
          if (url) {
            fills.push({
              type: 'IMAGE',
              assetId: assetFor(url[1]),
              scaleMode: scaleModeFromSize(sizes[i] || sizes[0]),
              css: { size: sizes[i] || sizes[0], position: positions[i] || positions[0], repeat: repeats[i] || repeats[0] },
            });
          } else if (/linear-gradient/.test(layer)) {
            fills.push({ type: 'GRADIENT_LINEAR', gradient: parseLinearGradient(layer), css: layer });
          } else if (/radial-gradient/.test(layer)) {
            fills.push({ type: 'GRADIENT_RADIAL', css: layer });
          } else if (/conic-gradient/.test(layer)) {
            fills.push({ type: 'GRADIENT_ANGULAR', css: layer });
          }
        }
      }
      return fills;
    }

    function strokes(cs) {
      const side = (s) => {
        const width = px(cs[`border${s}Width`]);
        const style = cs[`border${s}Style`];
        const color = parseColor(cs[`border${s}Color`]);
        if (!width || style === 'none' || style === 'hidden' || !color) return null;
        return { width, style, color };
      };
      const t = side('Top'), r = side('Right'), b = side('Bottom'), l = side('Left');
      if (!t && !r && !b && !l) return null;
      const same = (a, z) => JSON.stringify(a) === JSON.stringify(z);
      if (same(t, r) && same(t, b) && same(t, l)) return { uniform: true, ...t };
      return { uniform: false, top: t, right: r, bottom: b, left: l };
    }

    function radius(cs, w, h) {
      const one = (v, ref) => {
        const first = String(v).split(' ')[0];
        return first.endsWith('%') ? (parseFloat(first) / 100) * ref : px(first);
      };
      const ref = Math.min(w, h);
      const tl = one(cs.borderTopLeftRadius, ref), tr = one(cs.borderTopRightRadius, ref);
      const br = one(cs.borderBottomRightRadius, ref), bl = one(cs.borderBottomLeftRadius, ref);
      if (!tl && !tr && !br && !bl) return null;
      const cap = Math.min(w, h) / 2;
      const c = (v) => round(Math.min(v, cap));
      if (tl === tr && tl === br && tl === bl) return c(tl);
      return { topLeft: c(tl), topRight: c(tr), bottomRight: c(br), bottomLeft: c(bl) };
    }

    function layout(cs) {
      const d = cs.display;
      const padding = { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
      if (d === 'flex' || d === 'inline-flex') {
        const dir = cs.flexDirection;
        return {
          mode: dir.startsWith('column') ? 'VERTICAL' : 'HORIZONTAL',
          reverse: dir.endsWith('reverse'),
          wrap: cs.flexWrap !== 'nowrap',
          gap: { row: px(cs.rowGap), column: px(cs.columnGap) },
          justifyContent: cs.justifyContent,
          alignItems: cs.alignItems,
          padding,
        };
      }
      if (d === 'grid' || d === 'inline-grid') {
        return {
          mode: 'GRID',
          columns: cs.gridTemplateColumns,
          rows: cs.gridTemplateRows,
          gap: { row: px(cs.rowGap), column: px(cs.columnGap) },
          padding,
        };
      }
      return null;
    }

    function applyVisual(node, cs) {
      const fills = fillsFromBackground(cs, node.width, node.height);
      const st = strokes(cs);
      const r = radius(cs, node.width, node.height);
      const effects = [...parseShadows(cs.boxShadow, false), ...parseShadows(cs.boxShadow, true)];
      if (cs.filter && /blur\(/.test(cs.filter)) effects.push({ type: 'LAYER_BLUR', radius: px(cs.filter.match(/blur\(([^)]+)\)/)[1]) });
      if (cs.backdropFilter && /blur\(/.test(cs.backdropFilter)) effects.push({ type: 'BACKGROUND_BLUR', radius: px(cs.backdropFilter.match(/blur\(([^)]+)\)/)[1]) });
      if (fills.length) node.fills = fills;
      if (st) node.strokes = st;
      if (r) node.cornerRadius = r;
      if (effects.length) node.effects = effects;
      // mask-image ile renklendirilen ikonlar (ör. arka plan rengi + SVG maske).
      const mask = cs.maskImage && cs.maskImage !== 'none' ? cs.maskImage : cs.webkitMaskImage && cs.webkitMaskImage !== 'none' ? cs.webkitMaskImage : null;
      if (mask) {
        const url = mask.match(/^url\(["']?(.*?)["']?\)$/);
        node.mask = {
          ...(url ? { assetId: assetFor(url[1]) } : { css: mask }),
          size: cs.maskSize || cs.webkitMaskSize,
          position: cs.maskPosition || cs.webkitMaskPosition,
          repeat: cs.maskRepeat || cs.webkitMaskRepeat,
        };
      }
    }

    function parseContent(content) {
      if (!content || content === 'none' || content === 'normal') return null;
      if (/^url\(/.test(content)) return { url: content.match(/^url\(["']?(.*?)["']?\)/)[1] };
      const m = content.match(/^"((?:[^"\\]|\\.)*)"$/);
      if (m) return { text: m[1].replace(/\\(.)/g, '$1') };
      return { unsupported: content };
    }

    let measureCtx = null;
    function measureText(text, ps) {
      measureCtx ||= document.createElement('canvas').getContext('2d');
      measureCtx.font = `${ps.fontStyle} ${ps.fontWeight} ${ps.fontSize} ${ps.fontFamily}`;
      return measureCtx.measureText(text).width + (ps.letterSpacing === 'normal' ? 0 : px(ps.letterSpacing)) * text.length;
    }

    // ::before / ::after. DOM sözde öğelerin kutusunu vermez; konum, öğenin içerik
    // dikdörtgenlerinden ya da (konumlandırılmışsa) left/top değerlerinden türetilir.
    function pseudoLayer(el, cs, which, rect, abs, origin) {
      const ps = getComputedStyle(el, '::' + which);
      const content = parseContent(ps.content);
      if (!content || ps.display === 'none' || ps.visibility === 'hidden') return null;
      if (content.unsupported) {
        stats.skippedPseudo++;
        limitations.add('counter()/attr() gibi üretilmiş ::before/::after içerikleri yakalanmadı.');
        return null;
      }
      const text = content.text || '';
      let w = px(ps.width), h = px(ps.height);
      let x, y;
      if (ps.position === 'fixed') {
        stats.skippedPseudo++;
        limitations.add('position:fixed sözde öğeler atlandı.');
        return null;
      }
      if (ps.position === 'absolute') {
        if (cs.position === 'static') {
          stats.skippedPseudo++;
          limitations.add('Konumlandırılmamış bir ataya göre mutlak konumlu sözde öğeler atlandı.');
          return null;
        }
        const bl = px(cs.borderLeftWidth), bt = px(cs.borderTopWidth);
        const innerW = rect.width - bl - px(cs.borderRightWidth), innerH = rect.height - bt - px(cs.borderBottomWidth);
        x = ps.left !== 'auto' ? bl + px(ps.left) : ps.right !== 'auto' ? bl + innerW - px(ps.right) - w : bl;
        y = ps.top !== 'auto' ? bt + px(ps.top) : ps.bottom !== 'auto' ? bt + innerH - px(ps.bottom) - h : bt;
      } else {
        // Akış içi: içerik dikdörtgenlerinin başına (::before) ya da sonuna (::after) yerleştir.
        const range = el.ownerDocument.createRange();
        range.selectNodeContents(el);
        const crs = [...range.getClientRects()].filter((r) => r.width > 0);
        const textW = text ? measureText(text, ps) : 0;
        if (/^inline/.test(ps.display) || !ps.display) {
          if (ps.display === 'inline' || !w) w = textW + px(ps.paddingLeft) + px(ps.paddingRight);
          if (ps.display === 'inline' || !h) h = ps.lineHeight === 'normal' ? px(ps.fontSize) * 1.2 : px(ps.lineHeight);
        }
        const anchor = which === 'before' ? crs[0] : crs[crs.length - 1];
        const contentLeft = rect.left + px(cs.borderLeftWidth) + px(cs.paddingLeft);
        const contentTop = rect.top + px(cs.borderTopWidth) + px(cs.paddingTop);
        if (anchor) {
          x = (which === 'before' ? anchor.left - w - px(ps.marginRight) : anchor.right + px(ps.marginLeft)) - rect.left;
          y = anchor.top + anchor.height / 2 - h / 2 - rect.top;
        } else {
          x = contentLeft - rect.left + px(ps.marginLeft);
          y = contentTop - rect.top + px(ps.marginTop);
        }
        if (which === 'before' && anchor && ps.display === 'block') {
          x = contentLeft - rect.left;
          y = contentTop - rect.top;
        }
      }
      if (!w && !h) return null;
      const node = { id: newId(), type: 'FRAME', name: '::' + which, pseudo: which, approximate: ps.position !== 'absolute', x: round(x), y: round(y), width: round(w), height: round(h), opacity: round(parseFloat(ps.opacity), 3) };
      applyVisual(node, ps);
      if (content.url) {
        node.type = 'IMAGE';
        node.fills = [...(node.fills || []), { type: 'IMAGE', assetId: assetFor(content.url), scaleMode: 'FIT' }];
      }
      if (text.trim()) {
        const { style, fill } = textStyle(ps);
        style.lang = el.closest('[lang]')?.lang || '';
        const t = { id: newId(), type: 'TEXT', name: text.slice(0, 40), x: round(px(ps.paddingLeft)), y: 0, width: round(measureText(text, ps)), height: round(h), characters: text, lineCount: 1, autoResize: 'WIDTH_AND_HEIGHT', style: { ...style, lineHeight: style.lineHeight ?? null }, fills: fill ? [{ type: 'SOLID', color: fill }] : [], opacity: 1 };
        node.children = [t];
        stats.textLayers++;
        nodeCount++;
      } else if (!node.fills && !node.strokes && !node.mask && !node.effects) {
        return null;
      }
      nodeCount++;
      return node;
    }

    const MARKERS = { disc: '•', circle: '◦', square: '▪' };

    // ::marker kutusu da DOM'da yok; liste işaretini ilk içerik satırının soluna yerleştir.
    function markerLayer(el, cs, rect) {
      if (cs.display !== 'list-item' || cs.listStyleType === 'none' || cs.listStyleImage !== 'none') return null;
      let text = MARKERS[cs.listStyleType];
      if (!text && /^(decimal|decimal-leading-zero|lower-alpha|upper-alpha|lower-latin|upper-latin|lower-roman|upper-roman)$/.test(cs.listStyleType)) {
        const list = el.parentElement;
        const items = list ? [...list.children].filter((c) => getComputedStyle(c).display === 'list-item') : [el];
        const start = list?.tagName === 'OL' && list.hasAttribute('start') ? +list.getAttribute('start') : 1;
        let n = items.indexOf(el) + start;
        if (list?.tagName === 'OL' && list.reversed) n = items.length - items.indexOf(el) + start - 1;
        text = formatCounter(n, cs.listStyleType) + '.';
      }
      if (!text) return null;
      const ms = getComputedStyle(el, '::marker');
      const range = el.ownerDocument.createRange();
      range.selectNodeContents(el);
      const first = [...range.getClientRects()].find((r) => r.width > 0);
      if (!first) return null;
      const { style, fill } = textStyle(ms.fontSize ? ms : cs);
      style.lang = el.closest('[lang]')?.lang || '';
      const w = measureText(text + ' ', ms.fontSize ? ms : cs);
      const inside = cs.listStylePosition === 'inside';
      const x = inside ? first.left - w : rect.left + px(cs.paddingLeft) - w;
      const lh = style.lineHeight || first.height;
      nodeCount++;
      stats.textLayers++;
      return { id: newId(), type: 'TEXT', name: '::marker', pseudo: 'marker', approximate: true, x: round(x - rect.left), y: round(first.top - rect.top - (lh - first.height) / 2), width: round(w), height: round(lh), characters: text, lineCount: 1, autoResize: 'WIDTH_AND_HEIGHT', style, fills: fill ? [{ type: 'SOLID', color: fill }] : [], opacity: 1 };
    }

    function formatCounter(n, type) {
      if (type === 'decimal-leading-zero') return String(n).padStart(2, '0');
      if (/alpha|latin/.test(type)) {
        let s = '';
        for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(97 + ((k - 1) % 26)) + s;
        return type.startsWith('upper') ? s.toUpperCase() : s;
      }
      if (/roman/.test(type)) {
        const t = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
        let s = '';
        for (const [v, r] of t) while (n >= v) { s += r; n -= v; }
        return type.startsWith('upper') ? s.toUpperCase() : s;
      }
      return String(n);
    }

    function hasBox(cs) {
      return (
        parseColor(cs.backgroundColor) ||
        cs.backgroundImage !== 'none' ||
        px(cs.borderTopWidth) || px(cs.borderRightWidth) || px(cs.borderBottomWidth) || px(cs.borderLeftWidth) ||
        cs.boxShadow !== 'none' ||
        cs.outlineStyle !== 'none' && px(cs.outlineWidth)
      );
    }

    function nameFor(el) {
      const label = el.getAttribute('aria-label');
      if (label) return `${el.tagName.toLowerCase()} "${label.slice(0, 40)}"`;
      if (el.id) return `${el.tagName.toLowerCase()}#${el.id}`;
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
      return cls ? `${el.tagName.toLowerCase()}.${cls}` : el.tagName.toLowerCase();
    }

    function baseGeometry(el, rect, cs, parentAbs, origin) {
      const absX = rect.left + origin.dx;
      const absY = rect.top + origin.dy;
      const g = { x: round(absX - parentAbs.x), y: round(absY - parentAbs.y), width: round(rect.width), height: round(rect.height) };
      const abs = { x: absX, y: absY };
      if (cs.transform && cs.transform !== 'none') {
        // Bounding rect dönüştürülmüş kutudur; dönüşümsüz boyutu ve matrisi ayrıca sakla.
        const m = cs.transform.match(/^matrix\(([^)]+)\)$/);
        if (m && 'offsetWidth' in el) {
          const [a, b, c, d] = m[1].split(',').map(Number);
          const w = el.offsetWidth, h = el.offsetHeight;
          const cx = absX + rect.width / 2, cy = absY + rect.height / 2;
          g.x = round(cx - w / 2 - parentAbs.x);
          g.y = round(cy - h / 2 - parentAbs.y);
          g.width = w;
          g.height = h;
          g.transform = { matrix: [a, b, c, d].map((v) => round(v, 4)) };
          g.rotation = round((Math.atan2(b, a) * 180) / Math.PI);
          abs.x = cx - w / 2;
          abs.y = cy - h / 2;
        } else {
          g.transform = { css: cs.transform };
          limitations.add('3D dönüşümler (matrix3d) yalnızca CSS metni olarak saklandı.');
        }
      }
      return { g, abs };
    }

    function textStyle(cs) {
      const lh = cs.lineHeight === 'normal' ? null : px(cs.lineHeight);
      const family = cs.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
      const style = {
        fontFamily: family,
        fontStack: cs.fontFamily,
        fontSize: px(cs.fontSize),
        fontWeight: parseInt(cs.fontWeight, 10) || 400,
        fontStyle: cs.fontStyle,
        lineHeight: lh,
        letterSpacing: cs.letterSpacing === 'normal' ? 0 : px(cs.letterSpacing),
        textAlign: cs.textAlign,
        textDecoration: cs.textDecorationLine === 'none' ? null : cs.textDecorationLine,
        textCase: { uppercase: 'UPPER', lowercase: 'LOWER', capitalize: 'TITLE' }[cs.textTransform] || null,
        whiteSpace: cs.whiteSpace,
      };
      const fill = parseColor(cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color ? cs.webkitTextFillColor : cs.color);
      return { style, fill };
    }

    function unionRect(rects) {
      let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
      for (const x of rects) {
        if (!x.width && !x.height) continue;
        l = Math.min(l, x.left); t = Math.min(t, x.top); r = Math.max(r, x.right); b = Math.max(b, x.bottom);
      }
      return l === Infinity ? null : { left: l, top: t, width: r - l, height: b - t, right: r, bottom: b };
    }

    // Metin düğümü bloğun tek içeriğiyse, çok satırlı tek bir (düzenlenebilir) paragraf
    // katmanı olarak tutulabilir; aksi halde satır içi akışta başka öğelerle paylaşılan
    // satırları doğru yerleştirmek için satır satır bölünür.
    function isSoleContent(textNode, parentEl, parentCs) {
      if (/^inline/.test(parentCs.display) && parentCs.display !== 'inline-block') return false;
      for (const n of parentEl.childNodes) {
        if (n === textNode) continue;
        if (n.nodeType === Node.TEXT_NODE && !n.data.trim()) continue;
        if (n.nodeType === Node.COMMENT_NODE) continue;
        return false;
      }
      return true;
    }

    // Satır sonlarını, karakterlerin dikdörtgen üst kenarı üzerinde ikili arama ile bulur.
    function lineSegments(textNode, range) {
      const len = textNode.data.length;
      const charRect = (i) => {
        range.setStart(textNode, i);
        range.setEnd(textNode, i + 1);
        for (const r of range.getClientRects()) if (r.width > 0) return r;
        return null;
      };
      const segs = [];
      let i = 0;
      while (i < len) {
        let r = charRect(i);
        while (!r && ++i < len) r = charRect(i);
        if (!r) break;
        let lo = i, hi = len - 1;
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          let m = mid, mr = charRect(m);
          while (!mr && m > lo) mr = charRect(--m);
          if (mr && Math.abs(mr.top - r.top) < r.height / 2) lo = mid;
          else hi = mid - 1;
        }
        segs.push([i, lo + 1]);
        i = lo + 1;
      }
      return segs;
    }

    function textLayers(textNode, parentEl, parentCs, parentAbs, origin) {
      const raw = textNode.data;
      const preserve = /^(pre|pre-wrap|break-spaces)$/.test(parentCs.whiteSpace);
      const clean = (t) => (preserve ? t.replace(/\n$/, '') : t.replace(/\s+/g, ' ').trim());
      if (!clean(raw)) return [];
      const range = textNode.ownerDocument.createRange();
      range.selectNodeContents(textNode);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0);
      if (!rects.length) return [];
      const lines = new Set(rects.map((r) => Math.round(r.top))).size;
      const { style, fill } = textStyle(parentCs);
      style.lang = parentEl.closest('[lang]')?.lang || '';
      const fills = fill ? [{ type: 'SOLID', color: fill }] : [];

      const make = (characters, rect, lineCount, glyphHeight, box) => {
        // Range dikdörtgenleri glif alanını verir, satır kutusunu değil. Açık bir
        // line-height varsa kutuyu yarım boşluk kadar genişletip satır yüksekliğine oturt.
        let top = rect.top;
        let height = rect.height;
        if (style.lineHeight) {
          top -= (style.lineHeight - glyphHeight) / 2;
          height = lineCount * style.lineHeight;
        }
        stats.textLayers++;
        return {
          id: newId(),
          type: 'TEXT',
          name: characters.slice(0, 40),
          x: round((box ? box.left : rect.left) + origin.dx - parentAbs.x),
          y: round(top + origin.dy - parentAbs.y),
          width: round(box ? box.width : rect.width),
          height: round(height),
          characters,
          lineCount,
          autoResize: lineCount > 1 ? 'HEIGHT' : 'WIDTH_AND_HEIGHT',
          style,
          fills,
          opacity: 1,
        };
      };

      // Kırpılan baş/son boşluklar geometriden de düşülmeli; aksi halde metin bir
      // boşluk genişliği kadar sola kayar.
      const measure = (a, b) => {
        if (!preserve) {
          while (a < b && /\s/.test(raw[a])) a++;
          while (b > a && /\s/.test(raw[b - 1])) b--;
        }
        if (a >= b) return null;
        range.setStart(textNode, a);
        range.setEnd(textNode, b);
        const rs = [...range.getClientRects()].filter((r) => r.width > 0);
        return rs.length ? { rect: unionRect(rs), glyph: rs[0].height } : null;
      };

      if (lines === 1) {
        const m = measure(0, raw.length);
        return m ? [make(clean(raw), m.rect, 1, m.glyph)] : [];
      }
      if (isSoleContent(textNode, parentEl, parentCs)) {
        const pr = parentEl.getBoundingClientRect();
        const pcs = parentCs;
        const left = pr.left + px(pcs.borderLeftWidth) + px(pcs.paddingLeft);
        const width = pr.width - px(pcs.borderLeftWidth) - px(pcs.paddingLeft) - px(pcs.borderRightWidth) - px(pcs.paddingRight);
        return [make(clean(raw), unionRect(rects), lines, rects[0].height, { left, width })];
      }
      const out = [];
      for (const [a, b] of lineSegments(textNode, range)) {
        const chars = clean(raw.slice(a, b));
        const m = chars && measure(a, b);
        if (m) out.push(make(chars, m.rect, 1, m.glyph));
      }
      // Aynı metin düğümünden gelen satırlar ortak bir grup kimliği taşır.
      if (out.length > 1) {
        const group = 'g' + out[0].id;
        for (const t of out) t.lineGroup = group;
      }
      return out;
    }

    function formControlText(el, cs, abs, rect) {
      let text = '';
      let placeholder = false;
      if (el.tagName === 'SELECT') text = el.selectedOptions[0]?.text || '';
      else if (el.type === 'password') text = '•'.repeat(el.value.length);
      else if (/^(checkbox|radio|range|color|file|hidden|image)$/.test(el.type)) return null;
      else text = el.value;
      let fillCs = cs;
      if (!text && el.placeholder) {
        text = el.placeholder;
        placeholder = true;
        fillCs = getComputedStyle(el, '::placeholder');
      }
      if (!text) return null;
      const { style, fill } = textStyle(cs);
      const placeFill = placeholder ? parseColor(fillCs.color) || fill : fill;
      const left = px(cs.borderLeftWidth) + px(cs.paddingLeft);
      const right = px(cs.borderRightWidth) + px(cs.paddingRight);
      const lineH = style.lineHeight || style.fontSize * 1.2;
      const isArea = el.tagName === 'TEXTAREA';
      const top = isArea ? px(cs.borderTopWidth) + px(cs.paddingTop) : (rect.height - lineH) / 2;
      stats.textLayers++;
      return {
        id: newId(),
        type: 'TEXT',
        name: (placeholder ? 'placeholder: ' : '') + text.slice(0, 40),
        x: round(left),
        y: round(top),
        width: round(Math.max(0, rect.width - left - right)),
        height: round(isArea ? rect.height - top * 2 : lineH),
        characters: text,
        lineCount: isArea ? null : 1,
        autoResize: 'NONE',
        style: { ...style, whiteSpace: isArea ? 'pre-wrap' : 'pre' },
        fills: placeFill ? [{ type: 'SOLID', color: placeFill }] : [],
        opacity: 1,
        placeholder,
      };
    }

    function svgMarkup(svg, cs) {
      const clone = svg.cloneNode(true);
      const rect = svg.getBoundingClientRect();
      clone.setAttribute('width', round(rect.width));
      clone.setAttribute('height', round(rect.height));
      if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      // currentColor'ı çözümlenmiş renge sabitle; aksi halde sayfa dışında siyah çıkar.
      let markup = new XMLSerializer().serializeToString(clone).replace(/currentColor/gi, cs.color);
      const rootFill = cs.fill;
      if (rootFill && rootFill !== 'rgb(0, 0, 0)' && !svg.hasAttribute('fill')) {
        markup = markup.replace(/^<svg/, `<svg fill="${rootFill}"`);
      }
      if (/<use\b/.test(markup)) limitations.add('<use> ile dışarıdaki sembollere başvuran SVG\'ler eksik görünebilir.');
      return markup;
    }

    function canvasAsset(el) {
      try {
        const data = el.toDataURL('image/png');
        return assetFor(data, { width: el.width, height: el.height, embedded: true });
      } catch {
        limitations.add('Kaynağı başka alan adından gelen (tainted) canvas\'lar dışa aktarılamadı.');
        return null;
      }
    }

    // Bir öğeyi düğüme çevirir. Görsel kutusu olmayan satır içi öğeler ve
    // display:contents öğeler düğüm üretmez; çocukları üst düğüme aktarılır.
    function walkElement(el, out, parentAbs, origin, isRoot = false) {
      if (truncated) return;
      if (nodeCount >= MAX_NODES) {
        truncated = true;
        limitations.add(`Düğüm sınırına (${MAX_NODES}) ulaşıldı; kalan öğeler atlandı.`);
        return;
      }
      if (typeof el.id === 'string' && el.id.startsWith('__katman-')) return;
      const tag = el.tagName.toLowerCase();
      if (/^(script|style|noscript|template|head|meta|link|title)$/.test(tag)) return;

      const cs = getComputedStyle(el);
      if (cs.display === 'none') {
        stats.skippedHidden++;
        return;
      }
      if (cs.display === 'contents') {
        walkChildren(el, cs, out, parentAbs, origin);
        return;
      }

      const rect = el.getBoundingClientRect();
      const invisible = cs.visibility === 'hidden' || cs.visibility === 'collapse' || parseFloat(cs.opacity) === 0;
      const passThrough = !isRoot && cs.display === 'inline' && !hasBox(cs) && tag !== 'img' && el.namespaceURI !== SVG_NS;
      if (passThrough) {
        // Kutusu olmayan satır içi öğe: çocukları ve sözde öğeleri üst düğüme aktarılır.
        const shift = (n) => {
          if (!n) return;
          n.x = round(n.x + rect.left + origin.dx - parentAbs.x);
          n.y = round(n.y + rect.top + origin.dy - parentAbs.y);
          out.push(n);
        };
        shift(pseudoLayer(el, cs, 'before', rect, null, origin));
        walkChildren(el, cs, out, parentAbs, origin);
        shift(pseudoLayer(el, cs, 'after', rect, null, origin));
        return;
      }

      const { g, abs } = baseGeometry(el, rect, cs, parentAbs, origin);
      const node = {
        id: newId(),
        type: 'FRAME',
        name: nameFor(el),
        tag,
        ...g,
        opacity: round(parseFloat(cs.opacity), 3),
        visible: !invisible,
      };
      nodeIds.set(el, node.id);
      if (cs.mixBlendMode !== 'normal') node.blendMode = cs.mixBlendMode.toUpperCase().replace(/-/g, '_');
      if (cs.position === 'absolute' || cs.position === 'fixed') node.positioning = cs.position.toUpperCase();
      if (cs.position === 'sticky') node.positioning = 'STICKY';
      if (el.getAttribute('role')) node.role = el.getAttribute('role');
      if (tag === 'a' && el.href) node.link = el.href;
      if (cs.cursor === 'pointer') node.interactive = true;
      if (/^(-?\d+)$/.test(cs.zIndex)) node.zIndex = +cs.zIndex;

      applyVisual(node, cs);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') node.clipsContent = true;
      const lay = layout(cs);
      if (lay) node.layout = lay;

      nodeCount++;
      stats.elements++;
      out.push(node);

      if (tag === 'img') {
        node.type = 'IMAGE';
        const src = el.currentSrc || el.src;
        const id = assetFor(src, { width: el.naturalWidth, height: el.naturalHeight, alt: el.alt || null });
        if (id) {
          const fit = { cover: 'FILL', contain: 'FIT', fill: 'STRETCH', none: 'CROP', 'scale-down': 'FIT' }[cs.objectFit] || 'STRETCH';
          node.fills = [...(node.fills || []), { type: 'IMAGE', assetId: id, scaleMode: fit, css: { objectPosition: cs.objectPosition } }];
        }
        stats.images++;
        return;
      }
      if (tag === 'svg' && el.namespaceURI === SVG_NS) {
        node.type = 'VECTOR';
        node.svg = svgMarkup(el, cs);
        stats.vectors++;
        return;
      }
      if (el.namespaceURI === SVG_NS) return; // <svg> dışındaki tekil SVG öğeleri üst <svg>'de taşınır
      if (tag === 'canvas') {
        node.type = 'IMAGE';
        const id = canvasAsset(el);
        if (id) node.fills = [{ type: 'IMAGE', assetId: id, scaleMode: 'STRETCH' }];
        stats.images++;
        return;
      }
      if (tag === 'video') {
        node.type = 'IMAGE';
        const id = el.poster ? assetFor(el.poster) : canvasFromVideo(el);
        if (id) node.fills = [{ type: 'IMAGE', assetId: id, scaleMode: 'FIT' }];
        stats.images++;
        return;
      }
      if (tag === 'iframe' || tag === 'frame') {
        let doc = null;
        try {
          doc = el.contentDocument;
        } catch {}
        if (doc && doc.documentElement) {
          node.clipsContent = true;
          node.children = [];
          const fr = { dx: origin.dx + rect.left + px(cs.borderLeftWidth) + px(cs.paddingLeft), dy: origin.dy + rect.top + px(cs.borderTopWidth) + px(cs.paddingTop) };
          // iframe içindeki koordinatlar kendi viewport'una göredir; ofseti çerçeveden al.
          walkElement(doc.documentElement, node.children, abs, { dx: fr.dx, dy: fr.dy }, true);
          const bg = canvasBackground(doc);
          if (bg) node.fills = [...(node.fills || []), { type: 'SOLID', color: bg }];
        } else {
          node.name = 'iframe (başka alan adı)';
          node.placeholder = true;
          stats.crossOriginFrames++;
          limitations.add('Başka alan adından gelen iframe içerikleri yer tutucu olarak bırakıldı.');
        }
        return;
      }
      if (tag === 'input' || tag === 'textarea' || tag === 'select') {
        const t = formControlText(el, cs, abs, rect);
        if (t) node.children = [t];
        return;
      }

      const children = [];
      const marker = markerLayer(el, cs, rect);
      if (marker) children.push(marker);
      const before = pseudoLayer(el, cs, 'before', rect, abs, origin);
      if (before) children.push(before);
      walkChildren(el, cs, children, abs, origin);
      const after = pseudoLayer(el, cs, 'after', rect, abs, origin);
      if (after) children.push(after);
      if (children.length) {
        // Konumlandırılmış öğeleri z-index'e göre sırala (kararlı sıralama, DOM sırası korunur).
        children.sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
        node.children = children;
      }
    }

    // CSS tuval arka planı: html saydamsa body'nin arka planı tüm görünüme yayılır.
    function canvasBackground(doc) {
      const htmlBg = parseColor(getComputedStyle(doc.documentElement).backgroundColor);
      if (htmlBg) return htmlBg;
      return doc.body ? parseColor(getComputedStyle(doc.body).backgroundColor) : null;
    }

    function canvasFromVideo(video) {
      try {
        const c = document.createElement('canvas');
        c.width = video.videoWidth;
        c.height = video.videoHeight;
        c.getContext('2d').drawImage(video, 0, 0);
        return canvasAsset(c);
      } catch {
        return null;
      }
    }

    function walkChildren(el, cs, out, parentAbs, origin) {
      const kids = el.shadowRoot ? [...el.shadowRoot.childNodes] : [...el.childNodes];
      for (const child of kids) {
        if (truncated) return;
        if (child.nodeType === Node.ELEMENT_NODE) {
          if (child.tagName === 'SLOT') {
            for (const a of child.assignedNodes({ flatten: true })) {
              if (a.nodeType === Node.ELEMENT_NODE) walkElement(a, out, parentAbs, origin);
              else if (a.nodeType === Node.TEXT_NODE) pushText(a, child.parentElement || el, out, parentAbs, origin);
            }
          } else walkElement(child, out, parentAbs, origin);
        } else if (child.nodeType === Node.TEXT_NODE) {
          pushText(child, el, out, parentAbs, origin, cs);
        }
      }
    }

    function pushText(textNode, parentEl, out, parentAbs, origin, cs) {
      const pcs = cs || getComputedStyle(parentEl);
      if (pcs.visibility === 'hidden') return;
      for (const t of textLayers(textNode, parentEl, pcs, parentAbs, origin)) {
        nodeCount++;
        out.push(t);
      }
    }

    function tokens(root) {
      const colors = new Map(), type = new Map(), radii = new Map(), shadows = new Map(), spacing = new Map();
      const bump = (map, key, val) => {
        const e = map.get(key);
        if (e) e.count++;
        else map.set(key, { ...val, count: 1 });
      };
      const visit = (n) => {
        for (const f of n.fills || []) if (f.type === 'SOLID') bump(colors, toHex(f.color), { hex: toHex(f.color), color: f.color, usage: n.type === 'TEXT' ? 'text' : 'fill' });
        if (n.strokes?.uniform) bump(colors, toHex(n.strokes.color), { hex: toHex(n.strokes.color), color: n.strokes.color, usage: 'stroke' });
        if (n.type === 'TEXT') {
          const s = n.style;
          const k = [s.fontFamily, s.fontSize, s.fontWeight, s.lineHeight, s.letterSpacing].join('|');
          bump(type, k, { fontFamily: s.fontFamily, fontSize: s.fontSize, fontWeight: s.fontWeight, lineHeight: s.lineHeight, letterSpacing: s.letterSpacing, characters: n.characters.length });
        }
        if (typeof n.cornerRadius === 'number') bump(radii, n.cornerRadius, { value: n.cornerRadius });
        for (const e of n.effects || []) if (e.type === 'DROP_SHADOW') {
          const k = `${e.offset.x} ${e.offset.y} ${e.radius} ${e.spread} ${toHex(e.color)}`;
          bump(shadows, k, { ...e });
        }
        if (n.layout) {
          for (const v of [n.layout.gap.row, n.layout.gap.column, ...Object.values(n.layout.padding)]) if (v > 0) bump(spacing, v, { value: v });
        }
        for (const c of n.children || []) visit(c);
      };
      visit(root);
      const top = (map, limit) => [...map.values()].sort((a, b) => b.count - a.count).slice(0, limit);
      return {
        colors: top(colors, 32),
        typography: top(type, 24),
        radii: top(radii, 12).sort((a, b) => a.value - b.value),
        shadows: top(shadows, 8),
        spacing: top(spacing, 16).sort((a, b) => a.value - b.value),
      };
    }

    async function embedAssets() {
      // Aynı kökenli ve data/blob görselleri burada gömülür; diğerleri arka planda
      // (kullanıcı izin verdiyse) indirilir.
      let total = 0;
      for (const a of Object.values(assets.images)) {
        if (a.embedded || a.url.startsWith('data:')) {
          a.dataUrl = a.url;
          a.embedded = true;
          continue;
        }
        let u;
        try {
          u = new URL(a.url, location.href);
        } catch {
          continue;
        }
        if (u.origin !== location.origin && u.protocol !== 'blob:') continue;
        try {
          const res = await fetch(u.href);
          const blob = await res.blob();
          if (blob.size > MAX_INLINE_ASSET_BYTES || total + blob.size > MAX_TOTAL_ASSET_BYTES) continue;
          total += blob.size;
          a.dataUrl = await new Promise((resolve, reject) => {
            const fr = new FileReader();
            fr.onload = () => resolve(fr.result);
            fr.onerror = reject;
            fr.readAsDataURL(blob);
          });
          a.mimeType = blob.type;
          a.bytes = blob.size;
          a.embedded = true;
        } catch {}
      }
    }

    async function run(rootEl) {
      const startScroll = { x: scrollX, y: scrollY };
      const full = rootEl === document.documentElement;
      const out = [];
      let docOrigin;
      if (full) {
        docOrigin = { dx: scrollX, dy: scrollY };
        walkElement(rootEl, out, { x: 0, y: 0 }, docOrigin, true);
        const root = out[0];
        // Belge kökü, kaydırılabilir tüm sayfayı kapsar.
        root.x = 0;
        root.y = 0;
        root.width = Math.max(document.documentElement.scrollWidth, innerWidth);
        root.height = Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0);
        root.name = document.title || location.hostname;
        if (!root.fills?.length) root.fills = [{ type: 'SOLID', color: canvasBackground(document) || { r: 1, g: 1, b: 1, a: 1 } }];
      } else {
        const r = rootEl.getBoundingClientRect();
        docOrigin = { dx: 0, dy: 0 };
        walkElement(rootEl, out, { x: r.left, y: r.top }, docOrigin, true);
        out[0].x = 0;
        out[0].y = 0;
      }
      // Gezinti ile aynı karede çağrılır: hareket kaydının başlangıç örneği, katman
      // geometrisiyle aynı anı görmelidir (görsel gömme beklemesinden önce).
      opts.onWalked?.();
      if (opts.embedImages !== false) await embedAssets();
      const root = out[0];
      return {
        schema: SCHEMA,
        coordinateSpace: 'parent',
        source: {
          url: location.href,
          title: document.title,
          capturedAt: new Date().toISOString(),
          mode: opts.mode === 'motion' ? 'motion' : full ? 'full' : 'selection',
          viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
          scroll: opts.initialScroll || startScroll,
          colorScheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
          userAgent: navigator.userAgent,
        },
        root,
        tokens: tokens(root),
        assets,
        fonts: [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family.replace(/["']/g, '')} ${f.weight} ${f.style}`))],
        stats: { ...stats, nodes: nodeCount, truncated },
        limitations: [...limitations],
      };
    }

    return { run, nodeIdOf: (el) => nodeIds.get(el) };
  }

  // ------------------------------------------------------------- tembel yükleme

  async function autoScroll() {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const start = { x: scrollX, y: scrollY };
    for (let i = 0; i < 40; i++) {
      const before = scrollY;
      scrollBy(0, innerHeight * 0.9);
      await sleep(150);
      if (scrollY === before) break;
    }
    scrollTo(0, 0);
    await sleep(300);
    return start;
  }

  // ------------------------------------------------------------------ seçici

  function pick() {
    return new Promise((resolve) => {
      const host = document.createElement('div');
      host.id = '__katman-picker';
      host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
      const shadow = host.attachShadow({ mode: 'closed' });
      shadow.innerHTML = `
        <style>
          .box{position:fixed;border:2px solid #7c5cff;background:rgba(124,92,255,.12);border-radius:2px;transition:all .05s;box-sizing:border-box}
          .tag{position:fixed;font:600 11px/1.6 system-ui,sans-serif;color:#fff;background:#7c5cff;padding:1px 6px;border-radius:3px;white-space:nowrap}
          .hint{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);font:500 12px/1.4 system-ui,sans-serif;color:#fff;background:rgba(20,20,28,.92);padding:8px 12px;border-radius:8px}
          kbd{font:inherit;background:rgba(255,255,255,.18);padding:0 4px;border-radius:3px}
        </style>
        <div class="box"></div><div class="tag"></div>
        <div class="hint">Yakalanacak öğeye tıklayın · <kbd>↑</kbd> üst öğe · <kbd>↓</kbd> alt öğe · <kbd>Esc</kbd> iptal</div>`;
      const box = shadow.querySelector('.box');
      const tag = shadow.querySelector('.tag');
      document.documentElement.appendChild(host);
      let current = null;

      const show = (el) => {
        current = el;
        if (!el) return;
        const r = el.getBoundingClientRect();
        Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        tag.textContent = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}  ${Math.round(r.width)}×${Math.round(r.height)}`;
        Object.assign(tag.style, { left: Math.max(0, r.left) + 'px', top: Math.max(0, r.top - 20) + 'px' });
      };
      const onMove = (e) => {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        if (el && el !== host) show(el);
      };
      const stop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      };
      const cleanup = (result) => {
        removeEventListener('mousemove', onMove, true);
        removeEventListener('click', onClick, true);
        removeEventListener('mousedown', stop, true);
        removeEventListener('mouseup', stop, true);
        removeEventListener('keydown', onKey, true);
        host.remove();
        resolve(result);
      };
      const onClick = (e) => {
        stop(e);
        cleanup(current);
      };
      const onKey = (e) => {
        if (e.key === 'Escape') {
          stop(e);
          cleanup(null);
        } else if (e.key === 'ArrowUp' && current?.parentElement) {
          stop(e);
          show(current.parentElement);
        } else if (e.key === 'ArrowDown' && current?.firstElementChild) {
          stop(e);
          show(current.firstElementChild);
        } else if (e.key === 'Enter' && current) {
          stop(e);
          cleanup(current);
        }
      };
      addEventListener('mousemove', onMove, true);
      addEventListener('click', onClick, true);
      addEventListener('mousedown', stop, true);
      addEventListener('mouseup', stop, true);
      addEventListener('keydown', onKey, true);
    });
  }

  // ---------------------------------------------------------------- giriş noktası

  let busy = false;

  async function capture(opts = {}) {
    let initialScroll = null;
    if (opts.autoScroll && opts.mode !== 'selection') initialScroll = await autoScroll();
    let root = document.documentElement;
    if (opts.mode === 'selection') {
      root = await pick();
      if (!root) return { cancelled: true };
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    const doc = await createCapture({ ...opts, initialScroll }).run(root);
    if (initialScroll) scrollTo(initialScroll.x, initialScroll.y);
    return { doc };
  }

  // Arka plan betiği çağırır; sonuç chrome.runtime mesajıyla geri gönderilir çünkü
  // öğe seçimi, açılır pencere kapandıktan çok sonra bitebilir.
  async function start(opts) {
    if (busy) return { ok: false, error: 'Bu sekmede zaten bir yakalama sürüyor.' };
    busy = true;
    (async () => {
      try {
        const res = await capture(opts);
        if (res.cancelled) chrome.runtime.sendMessage({ type: 'katman:cancelled', requestId: opts.requestId });
        else chrome.runtime.sendMessage({ type: 'katman:result', requestId: opts.requestId, doc: res.doc });
      } catch (err) {
        chrome.runtime.sendMessage({ type: 'katman:error', requestId: opts.requestId, error: String(err && err.stack || err) });
      } finally {
        busy = false;
      }
    })();
    return { ok: true };
  }

  window.__katman = { start, capture, _createCapture: createCapture, _internals: { parseColor, parseLinearGradient, parseShadows, splitTopLevel } };
})();
