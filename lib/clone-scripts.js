// Klonlama sırasında sayfada (CDP Runtime.evaluate ile) çalışan ölçüm betikleri.
// Aynı betikler hem orijinal sayfada hem de klonda çalışır; böylece ikisi aynı
// yöntemle ölçülüp karşılaştırılabilir. Her işlev kendi başına yeterli olmalıdır:
// `toString()` ile sayfaya gönderilir, dışarıdaki hiçbir şeye erişemez.
//
// Yöntem, Craft Anything'in (MIT OR Apache-2.0) "Capture a website for rebuilding"
// aracındaki ölçüm yaklaşımından uyarlanmıştır.

// Tembel yüklenen içeriği tetiklemek için sayfayı aşağı doğru kaydırır, görselleri
// bekler ve başa döner. Kaydırılan son konumu döndürür.
export function autoScroll(budgetMs) {
  return (async () => {
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    const end = Date.now() + budgetMs;
    const step = Math.max(200, Math.floor(innerHeight * 0.8));
    const bottom = () => Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0) - innerHeight;
    let y = 0;
    while (y < bottom() && Date.now() < end) {
      y = Math.min(y + step, bottom());
      scrollTo(0, y);
      await pause(120);
    }
    for (const img of document.images) if (img.loading === 'lazy') img.loading = 'eager';
    const loading = [...document.images]
      .filter((i) => !i.complete)
      .map((i) => new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }));
    await Promise.race([Promise.all(loading), pause(Math.max(300, end - Date.now()))]);
    scrollTo(0, 0);
    await pause(200);
    return y;
  })();
}

export function pageHeight() {
  return Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);
}

// Fontlar ve görseller yüklenene kadar (en fazla budgetMs) bekler.
export function settle(budgetMs) {
  return (async () => {
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    const end = Date.now() + budgetMs;
    if (window.__katmanReady) await Promise.race([window.__katmanReady, pause(budgetMs)]);
    try { await Promise.race([document.fonts.ready, pause(Math.max(0, end - Date.now()))]); } catch {}
    const loading = [...document.images]
      .filter((i) => !i.complete)
      .map((i) => new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }));
    await Promise.race([Promise.all(loading), pause(Math.max(0, end - Date.now()))]);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return true;
  })();
}

// Tasarım özeti: en çok kullanılan fontlar, boyutlar, renkler, boşluklar, köşeler,
// gölgeler; :root CSS değişkenleri; CSS'in düzen değiştirdiği genişlikler; görünen
// öğelerin konumlu ana hatları; formlar (değerler asla alınmaz), linkler, dosyalar.
export function design() {
  const cap = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const box = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x + scrollX), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
  const shown = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0'; };
  const tally = (m, k) => { if (k) m[k] = (m[k] || 0) + 1; };
  const top = (m, n) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n).map(([value, count]) => ({ value, count }));
  const fonts = {}, sizes = {}, weights = {}, colors = {}, backgrounds = {}, radii = {}, shadows = {}, bgImages = {}, spacing = {}, maxWidths = {};
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const seen = {};
  const hex = (c) => {
    if (!c) return c;
    if (c in seen) return seen[c];
    const h2 = (x) => x.toString(16).padStart(2, '0');
    const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(c);
    if (m) { const a = m[4] === undefined ? 1 : +m[4]; return (seen[c] = '#' + h2(+m[1]) + h2(+m[2]) + h2(+m[3]) + (a < 1 ? h2(Math.round(a * 255)) : '')); }
    if (!g) return c;
    g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1);
    const d = g.getImageData(0, 0, 1, 1).data;
    return (seen[c] = '#' + h2(d[0]) + h2(d[1]) + h2(d[2]) + (d[3] < 255 ? h2(d[3]) : ''));
  };
  const els = [document.documentElement, document.body, ...Array.from(document.querySelectorAll('body *')).slice(0, 12000)].filter(Boolean);
  for (const el of els) {
    if (!shown(el)) continue;
    const s = getComputedStyle(el);
    const text = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
    if (text) { tally(fonts, s.fontFamily); tally(sizes, s.fontSize); tally(weights, s.fontWeight); tally(colors, hex(s.color)); }
    if (s.backgroundColor && s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent') tally(backgrounds, hex(s.backgroundColor));
    for (const k of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'rowGap', 'columnGap', 'marginTop', 'marginBottom']) { const v = s[k]; if (v && v.endsWith('px') && v !== '0px') tally(spacing, v); }
    if (s.maxWidth.endsWith('px')) tally(maxWidths, s.maxWidth);
    if (s.borderRadius && s.borderRadius !== '0px') tally(radii, s.borderRadius.replace(/[\d.]+(?:e\+?\d+)?px/g, (n) => (parseFloat(n) > 9999 ? '9999px' : n)));
    if (s.boxShadow && s.boxShadow !== 'none') tally(shadows, s.boxShadow);
    const bi = s.backgroundImage;
    if (bi && bi !== 'none') for (const m of bi.matchAll(/url\(["']?([^"')]+)["']?\)/g)) tally(bgImages, m[1]);
  }
  const vars = {}, bps = {};
  let ruleCount = 0, unreadable = 0;
  const bp = (side, n, unit) => tally(bps, side + '-width ' + Math.round(parseFloat(n) * (unit === 'px' ? 1 : 16)) + 'px');
  const walk = (rules, depth) => {
    if (!rules || depth > 6) return;
    for (const r of Array.from(rules)) {
      if (++ruleCount > 40000) return;
      if (r.selectorText && r.selectorText.includes(':root') && r.style) {
        for (const name of Array.from(r.style)) if (name.startsWith('--') && Object.keys(vars).length < 300) vars[name] = cap(r.style.getPropertyValue(name), 120);
      }
      const media = r.media && r.media.mediaText ? r.media.mediaText : r.conditionText || '';
      for (const m of media.matchAll(/(min|max)-width\s*:\s*([\d.]+)(px|r?em)/g)) bp(m[1], m[2], m[3]);
      for (const m of media.matchAll(/width\s*(>=?|<=?)\s*([\d.]+)(px|r?em)/g)) bp(m[1][0] === '>' ? 'min' : 'max', m[2], m[3]);
      if (r.cssRules) walk(r.cssRules, depth + 1);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    let rules;
    try { rules = sheet.cssRules; } catch { unreadable++; continue; }
    walk(rules, 0);
  }
  const breakpoints = Object.entries(bps)
    .map(([query, count]) => ({ query, px: parseInt(query.split(' ')[1], 10), count }))
    .sort((a, b) => a.px - b.px)
    .slice(0, 24);
  const PICK = 'header,nav,main,footer,section,article,aside,form,h1,h2,h3,h4,p,ul,ol,button,a,img,picture,video,svg,input,select,textarea,[role]';
  const outline = [];
  for (const el of document.querySelectorAll(PICK)) {
    if (outline.length >= 900) break;
    if (!shown(el)) continue;
    let depth = 0;
    for (let p = el.parentElement; p; p = p.parentElement) depth++;
    const tag = el.tagName.toLowerCase();
    const item = { tag, depth, box: box(el) };
    const role = el.getAttribute('role'); if (role) item.role = role;
    if (el.id) item.id = cap(el.id, 60);
    const cls = typeof el.className === 'string' ? cap(el.className, 120) : ''; if (cls) item.class = cls;
    if (!['main', 'section', 'article', 'header', 'footer', 'nav', 'aside', 'form', 'ul', 'ol', 'svg', 'picture', 'video'].includes(tag)) { const t = cap(el.innerText, 200); if (t) item.text = t; }
    if (tag === 'a') item.href = el.href || '';
    if (tag === 'img') { item.src = el.currentSrc || el.src || ''; item.alt = cap(el.alt, 120); }
    if (['input', 'select', 'textarea'].includes(tag)) { item.type = el.type || tag; item.name = cap(el.name, 60); item.placeholder = cap(el.placeholder, 80); }
    const s = getComputedStyle(el);
    if (['header', 'nav', 'main', 'footer', 'section', 'article', 'aside', 'form', 'ul', 'ol'].includes(tag)) {
      item.display = s.display;
      if (s.display.includes('flex')) item.flex = s.flexDirection;
      if (s.display.includes('grid')) item.grid = cap(s.gridTemplateColumns, 120);
    }
    item.font = s.fontSize + ' ' + s.fontWeight;
    item.color = hex(s.color);
    if (s.backgroundColor !== 'rgba(0, 0, 0, 0)') item.background = hex(s.backgroundColor);
    outline.push(item);
  }
  const labelFor = (el) => (el.labels && el.labels[0] ? cap(el.labels[0].innerText, 80) : cap(el.getAttribute('aria-label'), 80));
  const forms = Array.from(document.forms).slice(0, 30).map((f) => ({
    action: f.getAttribute('action') || '',
    method: (f.method || 'get').toLowerCase(),
    fields: Array.from(f.elements).slice(0, 60).map((e) => ({ tag: e.tagName.toLowerCase(), type: e.type || '', name: cap(e.name, 60), label: labelFor(e), placeholder: cap(e.placeholder, 80), required: !!e.required })),
  }));
  const links = Array.from(document.links).slice(0, 400).map((a) => ({ text: cap(a.innerText || a.getAttribute('aria-label'), 100), href: a.href }));
  const meta = (n) => { const m = document.querySelector(`meta[name="${n}"],meta[property="${n}"]`); return m ? cap(m.content, 300) : ''; };
  const icons = Array.from(document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]')).map((l) => l.href).slice(0, 10);
  const resources = (performance.getEntriesByType ? performance.getEntriesByType('resource') : []).map((e) => ({ url: String(e.name).split(/[?#]/)[0], type: e.initiatorType, bytes: e.transferSize || 0 }));
  const CONTROLS = 'a[href],button,input:not([type="hidden"]),select,textarea,[role="button"],[role="link"],[role="tab"],[role="menuitem"]';
  const named = (el) => !!(cap(el.innerText, 80) || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title')
    || (el.labels && el.labels.length) || el.getAttribute('placeholder') || (['submit', 'button', 'reset'].includes(el.type) && el.value)
    || el.querySelector('img[alt]:not([alt=""]),svg title,[aria-label]'));
  const unnamed = Array.from(document.querySelectorAll(CONTROLS)).slice(0, 3000).filter((el) => shown(el) && !named(el));
  const landmarks = {};
  for (const el of document.querySelectorAll('header,nav,main,footer,aside,[role="banner"],[role="navigation"],[role="main"],[role="contentinfo"],[role="complementary"],[role="search"]')) {
    if (!shown(el)) continue;
    tally(landmarks, el.getAttribute('role') || { header: 'banner', nav: 'navigation', main: 'main', footer: 'contentinfo', aside: 'complementary' }[el.tagName.toLowerCase()]);
  }
  const fontFaces = [];
  try { document.fonts.forEach((f) => { if (fontFaces.length < 80) fontFaces.push({ family: f.family, weight: f.weight, style: f.style, status: f.status }); }); } catch {}
  return {
    url: location.href, title: document.title, lang: document.documentElement.lang || '',
    viewport: { w: innerWidth, h: innerHeight }, page: { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight },
    meta: { description: meta('description'), theme_color: meta('theme-color'), og_title: meta('og:title'), og_image: meta('og:image'), icons },
    design: {
      fonts: top(fonts, 12), font_sizes: top(sizes, 16), font_weights: top(weights, 8), text_colors: top(colors, 16), backgrounds: top(backgrounds, 16),
      radii: top(radii, 10), shadows: top(shadows, 8), spacing: top(spacing, 24), max_widths: top(maxWidths, 8), css_variables: vars, font_faces: fontFaces,
    },
    breakpoints, unreadable_stylesheets: unreadable,
    a11y: {
      lang: document.documentElement.lang || '', landmarks, unnamed_controls: unnamed.length,
      images_without_alt: Array.from(document.images).filter((i) => shown(i) && !i.hasAttribute('alt')).length,
    },
    outline, forms, links,
    assets: {
      images: Array.from(document.images).slice(0, 300).map((i) => ({ src: i.currentSrc || i.src, w: i.naturalWidth, h: i.naturalHeight, alt: cap(i.alt, 120) })),
      background_images: top(bgImages, 60).map((x) => x.value),
      stylesheets: Array.from(document.styleSheets).map((s) => s.href).filter(Boolean).slice(0, 80),
      scripts: Array.from(document.scripts).map((s) => s.src).filter(Boolean).slice(0, 120),
      inline_scripts: Array.from(document.scripts).filter((s) => !s.src).length,
      fonts: resources.filter((r) => /\.(woff2?|ttf|otf|eot)$/i.test(r.url) || r.url.includes('fonts.googleapis.com')).map((r) => r.url).slice(0, 40),
      requests: resources.slice(0, 300),
    },
    headings: Array.from(document.querySelectorAll('h1,h2,h3')).slice(0, 120).map((h) => ({ level: Number(h.tagName[1]), text: cap(h.innerText, 160) })),
    text: cap(document.body ? document.body.innerText : '', 30000),
  };
}

// Belirli bir genişlikteki düzen: sayfa genişliği, başlık/metin boyutları ve her
// bölümün iç boşluğu, aralığı, içerik sütunu ve satır başına öğe sayısı.
export function layout() {
  const cap = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const px = (v) => Math.round(parseFloat(v) || 0);
  const shown = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0'; };
  const size = (sel) => { const el = Array.from(document.querySelectorAll(sel)).slice(0, 50).find(shown); return el ? px(getComputedStyle(el).fontSize) : 0; };
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const hex = (c) => {
    const h2 = (x) => x.toString(16).padStart(2, '0');
    const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(c);
    if (m) { const a = m[4] === undefined ? 1 : +m[4]; return '#' + h2(+m[1]) + h2(+m[2]) + h2(+m[3]) + (a < 1 ? h2(Math.round(a * 255)) : ''); }
    if (!g) return c;
    g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1);
    const d = g.getImageData(0, 0, 1, 1).data;
    return '#' + h2(d[0]) + h2(d[1]) + h2(d[2]) + (d[3] < 255 ? h2(d[3]) : '');
  };
  // Yan yana öğeler: bir kutunun, üst kenarı aynı olan ve bloğun en az %15'i genişlikte
  // (kartlar, sütunlar; satır içi linkler değil) en çok çocuğu.
  const perRow = (root, width) => {
    let best = 1, seen = 0;
    for (const c of [root, ...root.querySelectorAll('*')]) {
      if (++seen > 400) break;
      if (c.children.length < 2) continue;
      const kids = Array.from(c.children).filter((k) => shown(k) && k.getBoundingClientRect().width >= Math.max(40, width * 0.15));
      if (kids.length < 2) continue;
      const t = kids[0].getBoundingClientRect().top;
      best = Math.max(best, kids.filter((k) => Math.abs(k.getBoundingClientRect().top - t) <= 2).length);
    }
    return best;
  };
  const blocks = [];
  for (const el of document.querySelectorAll('header,nav,main,footer,section,article,aside')) {
    if (blocks.length >= 60) break;
    if (!shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.height < 24) continue;
    const s = getComputedStyle(el);
    const b = {
      tag: el.tagName.toLowerCase(), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height),
      pad: [px(s.paddingTop), px(s.paddingRight), px(s.paddingBottom), px(s.paddingLeft)], per_row: perRow(el, r.width),
    };
    const head = Array.from(el.querySelectorAll('h1,h2,h3')).slice(0, 20).find(shown);
    if (head) b.heading = cap(head.innerText, 80);
    const gap = px(s.columnGap) || px(s.rowGap);
    if (gap) b.gap = gap;
    if (s.backgroundColor !== 'rgba(0, 0, 0, 0)') b.background = hex(s.backgroundColor);
    let n = 0;
    for (const c of [el, ...el.querySelectorAll('*')]) {
      if (++n > 80) break;
      const cs = getComputedStyle(c);
      if (cs.maxWidth.endsWith('px') && !['IMG', 'SVG', 'VIDEO', 'PICTURE'].includes(c.tagName.toUpperCase()) && shown(c)) {
        const cr = c.getBoundingClientRect();
        b.column = { max_w: px(cs.maxWidth), x: Math.round(cr.left), w: Math.round(cr.width), pad: [px(cs.paddingLeft), px(cs.paddingRight)] };
        break;
      }
    }
    blocks.push(b);
  }
  return {
    viewport_w: innerWidth, page_w: document.documentElement.scrollWidth, page_h: document.documentElement.scrollHeight,
    type: { h1: size('h1'), h2: size('h2'), h3: size('h3'), body: size('p') }, blocks,
  };
}
