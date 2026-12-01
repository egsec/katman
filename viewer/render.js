// katman.design/1 belgesini yeniden DOM'a çizer. Bu, yakalanan verinin tasarımı
// tek başına yeniden kurmaya yetip yetmediğini gözle doğrulamak içindir.

export function rgba(c) {
  return `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${c.a})`;
}

export function hex(c) {
  const h = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
  return '#' + h(c.r) + h(c.g) + h(c.b) + (c.a < 1 ? h(c.a) : '');
}

function assetSrc(doc, id) {
  const a = id && doc.assets.images[id];
  return a ? a.dataUrl || a.url : null;
}

const cssUrl = (u) => `url("${u.replace(/["\\\n]/g, (ch) => '\\' + ch)}")`;

function backgroundLayers(doc, node) {
  const layers = [];
  const sizes = [];
  const positions = [];
  const repeats = [];
  // fills[son] en üstte; CSS'te ilk katman en üsttedir.
  for (const f of [...(node.fills || [])].reverse()) {
    if (f.type === 'SOLID') {
      layers.push(`linear-gradient(${rgba(f.color)}, ${rgba(f.color)})`);
      sizes.push('auto'); positions.push('0 0'); repeats.push('no-repeat');
    } else if (f.type === 'IMAGE') {
      const src = assetSrc(doc, f.assetId);
      if (!src) continue;
      layers.push(cssUrl(src));
      if (node.type === 'IMAGE') {
        sizes.push({ FILL: 'cover', FIT: 'contain', STRETCH: '100% 100%', CROP: 'auto' }[f.scaleMode] || '100% 100%');
        positions.push(f.css?.objectPosition || 'center');
        repeats.push('no-repeat');
      } else {
        sizes.push(f.css?.size || 'auto');
        positions.push(f.css?.position || '0 0');
        repeats.push(f.css?.repeat || 'repeat');
      }
    } else if (f.css) {
      layers.push(f.css);
      sizes.push('auto'); positions.push('0 0'); repeats.push('no-repeat');
    }
  }
  if (!layers.length) return null;
  return { image: layers.join(', '), size: sizes.join(', '), position: positions.join(', '), repeat: repeats.join(', ') };
}

function borderCss(s) {
  return s ? `${s.width}px ${s.style} ${rgba(s.color)}` : 'none';
}

function applyBox(el, node, doc) {
  const st = el.style;
  st.left = node.x + 'px';
  st.top = node.y + 'px';
  st.width = node.width + 'px';
  st.height = node.height + 'px';
  if (node.opacity !== undefined && node.opacity !== 1) st.opacity = node.opacity;
  if (node.visible === false) st.visibility = 'hidden';
  if (node.blendMode) st.mixBlendMode = node.blendMode.toLowerCase().replace(/_/g, '-');
  if (node.transform?.matrix) st.transform = `matrix(${node.transform.matrix.join(',')},0,0)`;
  else if (node.transform?.css) st.transform = node.transform.css;
  const bg = backgroundLayers(doc, node);
  if (bg) {
    st.backgroundImage = bg.image;
    st.backgroundSize = bg.size;
    st.backgroundPosition = bg.position;
    st.backgroundRepeat = bg.repeat;
  }
  if (node.strokes) {
    if (node.strokes.uniform) st.border = borderCss(node.strokes);
    else {
      st.borderTop = borderCss(node.strokes.top);
      st.borderRight = borderCss(node.strokes.right);
      st.borderBottom = borderCss(node.strokes.bottom);
      st.borderLeft = borderCss(node.strokes.left);
    }
  }
  const r = node.cornerRadius;
  if (typeof r === 'number') st.borderRadius = r + 'px';
  else if (r) st.borderRadius = `${r.topLeft}px ${r.topRight}px ${r.bottomRight}px ${r.bottomLeft}px`;
  const shadows = [];
  for (const e of node.effects || []) {
    if (e.type === 'DROP_SHADOW' || e.type === 'INNER_SHADOW') {
      shadows.push(`${e.type === 'INNER_SHADOW' ? 'inset ' : ''}${e.offset.x}px ${e.offset.y}px ${e.radius}px ${e.spread}px ${rgba(e.color)}`);
    } else if (e.type === 'LAYER_BLUR') st.filter = `blur(${e.radius}px)`;
    else if (e.type === 'BACKGROUND_BLUR') st.backdropFilter = `blur(${e.radius}px)`;
  }
  if (shadows.length) st.boxShadow = shadows.join(', ');
  if (node.clipsContent) st.overflow = 'hidden';
  if (node.mask) {
    const src = node.mask.assetId ? assetSrc(doc, node.mask.assetId) : null;
    const image = src ? cssUrl(src) : node.mask.css;
    if (image) {
      st.maskImage = st.webkitMaskImage = image;
      st.maskSize = st.webkitMaskSize = node.mask.size || 'auto';
      st.maskPosition = st.webkitMaskPosition = node.mask.position || '0 0';
      st.maskRepeat = st.webkitMaskRepeat = node.mask.repeat || 'repeat';
    }
  }
}

function applyText(el, node) {
  const s = node.style;
  const st = el.style;
  el.textContent = node.characters;
  // Büyük/küçük harf dönüşümü dile bağlıdır (ör. Türkçe i → İ); kaynak sayfanın dilini koru.
  el.lang = s.lang || '';
  st.fontFamily = s.fontStack || s.fontFamily;
  st.fontSize = s.fontSize + 'px';
  st.fontWeight = s.fontWeight;
  st.fontStyle = s.fontStyle;
  if (s.lineHeight) st.lineHeight = s.lineHeight + 'px';
  else st.lineHeight = node.lineCount > 1 ? 'normal' : node.height + 'px';
  st.letterSpacing = s.letterSpacing + 'px';
  st.textAlign = s.textAlign;
  if (s.textDecoration) st.textDecorationLine = s.textDecoration;
  if (s.textCase) st.textTransform = { UPPER: 'uppercase', LOWER: 'lowercase', TITLE: 'capitalize' }[s.textCase];
  // Tek satırlı metin taşmasın; görüntüleyicide sayfanın web fontu olmayabilir.
  st.whiteSpace = node.lineCount === 1 || node.autoResize === 'WIDTH_AND_HEIGHT' ? 'pre' : /pre/.test(s.whiteSpace) ? s.whiteSpace : 'normal';
  const fill = node.fills?.[0];
  if (fill?.type === 'SOLID') st.color = rgba(fill.color);
}

// Düğümü ve çocuklarını çizer; idToEl haritası seçim/vurgulama için doldurulur.
export function renderNode(node, doc, idToEl) {
  const el = document.createElement(node.type === 'VECTOR' ? 'img' : 'div');
  el.className = 'k-node k-' + node.type.toLowerCase();
  el.dataset.id = node.id;
  idToEl?.set(node.id, el);
  if (node.type === 'TEXT') {
    el.style.left = node.x + 'px';
    el.style.top = node.y + 'px';
    el.style.width = Math.ceil(node.width + 1) + 'px';
    el.style.height = node.height + 'px';
    applyText(el, node);
    return el;
  }
  applyBox(el, node, doc);
  if (node.type === 'VECTOR' && node.svg) {
    // SVG'yi <img> ile göstermek, içindeki betiklerin eklenti sayfasında çalışmasını engeller.
    el.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(node.svg);
    el.alt = '';
    el.draggable = false;
  }
  for (const c of node.children || []) el.append(renderNode(c, doc, idToEl));
  return el;
}

export function walk(node, fn, parent = null, depth = 0) {
  fn(node, parent, depth);
  for (const c of node.children || []) walk(c, fn, node, depth + 1);
}
