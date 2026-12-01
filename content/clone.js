// Katman klonlama betiği. Sayfaya chrome.scripting ile (izole dünyada) enjekte edilir.
// Sayfanın o anki, çizilmiş DOM'unu betiksiz, dondurulmuş bir HTML'e çevirir:
// - <script>, on* olay işleyicileri, javascript: linkleri, CSP/refresh meta'ları atılır.
// - Sayfanın kendi CSS'i (medya sorgularıyla birlikte) korunur; böylece klon da duyarlı kalır.
// - CSS-in-JS ile insertRule'la eklenen ve adoptedStyleSheets kuralları metne dökülür.
// - Açık (ve chrome.dom ile kapalı) shadow DOM, bildirimsel shadow DOM olarak yazılır.
// - Canvas'lar PNG'ye dondurulur, görseller o an seçilmiş kaynağa (currentSrc) sabitlenir.
// - Form değerleri alınmaz (yalnızca seçili/işaretli durumu görünüş için korunur).
// Dış dosyalar (CSS, font, görsel) burada indirilmez: yerlerine ⟦r:N⟧ / ⟦c:N⟧ işaretleri
// konur ve listeleri arka plana döner; arka plan onları indirip yerel yollarla değiştirir.
(() => {
  if (window.__katmanClone) return;

  const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
  const RAW_TEXT = new Set(['style', 'xmp', 'iframe', 'noembed', 'noframes', 'plaintext']);
  const DROP = new Set(['script', 'noscript', 'template', 'base']);
  const KEEP_LINK_REL = /\b(icon|apple-touch-icon|mask-icon)\b/i;
  const MAX_NODES = 200000;
  const MAX_CANVAS_PIXELS = 4096 * 4096;

  const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;');
  const escAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/ /g, '&nbsp;');

  function serialize(opts = {}) {
    const notes = new Set();
    const stats = { elements: 0, shadowRoots: 0, canvases: 0, frozenCanvases: 0, iframes: 0, droppedScripts: 0, styleSheets: 0, truncated: false };
    const resources = []; // { url, kind }
    const resIndex = new Map();
    const css = []; // { href?, text?, base, media? }
    const blobJobs = [];

    const abs = (u, base = document.baseURI) => {
      try { return new URL(u, base).href; } catch { return null; }
    };

    // Bir dış dosyayı işaretle; data: olduğu gibi kalır, blob: sayfada data:'ya çevrilir.
    function ref(u, kind, base) {
      if (!u) return u;
      const t = u.trim();
      if (!t || t.startsWith('#') || /^(data|about|javascript|mailto|tel):/i.test(t)) return t;
      const a = abs(t, base);
      if (!a) return t;
      if (a.startsWith('blob:')) {
        const token = `⟦b:${blobJobs.length}⟧`;
        blobJobs.push({ token, url: a });
        return token;
      }
      if (!/^https?:/i.test(a)) return a;
      const hashAt = a.indexOf('#');
      const clean = hashAt >= 0 ? a.slice(0, hashAt) : a;
      const frag = hashAt >= 0 ? a.slice(hashAt) : '';
      let n = resIndex.get(clean);
      if (n === undefined) {
        n = resources.length;
        resources.push({ url: clean, kind });
        resIndex.set(clean, n);
      }
      return `⟦r:${n}⟧${frag}`;
    }

    const refCssUrls = (text, base) =>
      text.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, u) => (u.trim().startsWith('#') ? m : `url("${ref(u, 'css-asset', base)}")`));

    function addCss(entry) {
      stats.styleSheets++;
      css.push(entry);
      return `⟦c:${css.length - 1}⟧`;
    }

    function rulesText(sheet) {
      try {
        return Array.from(sheet.cssRules, (r) => r.cssText).join('\n');
      } catch {
        return null;
      }
    }

    // <style> öğesinin metni ile CSSOM'u farklıysa (insertRule ile eklenmiş kurallar), CSSOM kazanır.
    function styleText(el) {
      const text = el.textContent || '';
      const sheet = el.sheet;
      if (!sheet) return text;
      let count = -1;
      try { count = sheet.cssRules.length; } catch { return text; }
      if (!text.trim()) return count > 0 ? rulesText(sheet) || '' : text;
      try {
        const probe = new CSSStyleSheet();
        probe.replaceSync(text.replace(/@import[^;]+;/g, ''));
        const imports = (text.match(/@import[^;]+;/g) || []).length;
        if (probe.cssRules.length + imports !== count) {
          notes.add('Bazı <style> öğelerine betikle kural eklenmişti; bunlar CSSOM\'dan metne döküldü.');
          return rulesText(sheet) ?? text;
        }
      } catch {}
      return text;
    }

    function adoptedStyles(root) {
      let out = '';
      let list = [];
      try { list = Array.from(root.adoptedStyleSheets || []); } catch {}
      for (const sheet of list) {
        const text = rulesText(sheet);
        if (text) out += `<style data-katman="adopted">${addCss({ text, base: document.baseURI })}</style>`;
      }
      return out;
    }

    function shadowOf(el) {
      if (el.shadowRoot) return el.shadowRoot;
      try {
        if (opts.closedShadow !== false && chrome?.dom?.openOrClosedShadowRoot) return chrome.dom.openOrClosedShadowRoot(el) || null;
      } catch {}
      return null;
    }

    function freezeCanvas(el) {
      stats.canvases++;
      const r = el.getBoundingClientRect();
      let data = null;
      if (el.width * el.height <= MAX_CANVAS_PIXELS && el.width > 0 && el.height > 0) {
        try { data = el.toDataURL('image/png'); } catch { /* başka kökenden çizilmiş (tainted) */ }
      }
      // WebGL tamponu korunmuyorsa boş bir PNG döner; yine de yerini korumak için yazılır.
      if (!data || data.length < 200) {
        notes.add('Bazı canvas\'lar (WebGL ya da başka kökenden çizilmiş) okunamadı; yerleri boş kaldı.');
        return null;
      }
      stats.frozenCanvases++;
      const style = `${el.getAttribute('style') || ''};width:${Math.round(r.width)}px;height:${Math.round(r.height)}px`;
      return { data, style };
    }

    function attrs(el, tag) {
      let out = '';
      const isImg = tag === 'img';
      const isInput = tag === 'input';
      for (const a of Array.from(el.attributes)) {
        const name = a.name;
        const lname = name.toLowerCase();
        let v = a.value;
        if (lname.startsWith('on')) continue;
        if (lname === 'nonce' || lname === 'integrity') continue;
        if (isImg && (lname === 'srcset' || lname === 'sizes' || lname === 'loading' || lname === 'decoding')) continue;
        if (isInput && (lname === 'value' || lname === 'checked') && !['submit', 'button', 'reset', 'image'].includes(el.type)) continue;
        if (tag === 'option' && lname === 'selected') continue;
        if (lname === 'style') v = refCssUrls(v, document.baseURI);
        else if (lname === 'href' || lname === 'xlink:href') {
          if (/^\s*javascript:/i.test(v)) v = '#';
          else if (tag === 'a' || tag === 'area') v = abs(v) || v;
          else if (tag === 'use' || tag === 'image' || tag === 'feimage') v = ref(v, 'image');
          else if (tag === 'link') continue; // aşağıda ayrıca yazılır
          else v = abs(v) || v;
        } else if (lname === 'src') {
          if (isImg) continue; // currentSrc ile ayrıca yazılır
          if (tag === 'iframe' || tag === 'frame') v = abs(v) || v;
          else if (tag === 'video' || tag === 'audio' || tag === 'source' || tag === 'track') v = ref(v, 'media');
          else if (tag === 'embed') v = abs(v) || v;
          else v = ref(v, 'image');
        } else if (lname === 'poster') v = ref(v, 'image');
        else if (lname === 'action' || lname === 'formaction') v = abs(v) || v;
        else if (lname === 'srcset' && tag === 'source') continue;
        else if (lname === 'background') v = ref(v, 'image');
        out += ` ${name}="${escAttr(v)}"`;
      }
      if (isImg) {
        let src = el.currentSrc || el.getAttribute('src') || '';
        if ((!el.complete || !el.naturalWidth) && !src) src = el.dataset.src || el.dataset.lazySrc || el.dataset.original || '';
        if (src) out += ` src="${escAttr(ref(src, 'image'))}"`;
      }
      if (isInput) {
        if ((el.type === 'checkbox' || el.type === 'radio') && el.checked) out += ' checked';
        if (['submit', 'button', 'reset'].includes(el.type) && el.value && !el.hasAttribute('value')) out += ` value="${escAttr(el.value)}"`;
      }
      if (tag === 'option' && el.selected) out += ' selected';
      return out;
    }

    let budget = MAX_NODES;

    function children(node, inSvg) {
      let out = '';
      for (const c of Array.from(node.childNodes)) {
        if (--budget < 0) { stats.truncated = true; break; }
        out += write(c, inSvg);
      }
      return out;
    }

    function write(node, inSvg) {
      if (node.nodeType === Node.TEXT_NODE) {
        const p = node.parentNode;
        if (p && p.nodeType === Node.ELEMENT_NODE && RAW_TEXT.has(p.localName)) return node.data;
        return escText(node.data);
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const el = node;
      const tag = el.localName;
      const ltag = tag.toLowerCase();
      if (DROP.has(ltag)) {
        if (ltag === 'script') stats.droppedScripts++;
        return '';
      }
      if (ltag === 'meta') {
        const eq = (el.getAttribute('http-equiv') || '').toLowerCase();
        if (eq === 'content-security-policy' || eq === 'refresh') return '';
        if (el.hasAttribute('charset')) return ''; // en başa ayrıca yazılır
      }
      if (ltag === 'link') {
        const rel = el.getAttribute('rel') || '';
        if (/\bstylesheet\b/i.test(rel) && el.href) {
          if (el.disabled) return '';
          const media = el.getAttribute('media');
          const token = addCss({ href: el.href, base: el.href, media });
          return `<link rel="stylesheet" href="${token}"${media ? ` media="${escAttr(media)}"` : ''}>`;
        }
        if (KEEP_LINK_REL.test(rel) && el.href) return `<link rel="${escAttr(rel)}" href="${escAttr(ref(el.href, 'image'))}"${el.getAttribute('sizes') ? ` sizes="${escAttr(el.getAttribute('sizes'))}"` : ''}>`;
        return '';
      }
      if (ltag === 'style') {
        const media = el.getAttribute('media');
        return `<style${media ? ` media="${escAttr(media)}"` : ''}>${addCss({ text: styleText(el), base: document.baseURI })}</style>`;
      }
      if (ltag === 'source' && el.parentElement?.localName === 'picture') return '';
      if (ltag === 'canvas') {
        const frozen = freezeCanvas(el);
        if (frozen) {
          let a = '';
          for (const at of Array.from(el.attributes)) if (!['style', 'width', 'height'].includes(at.name) && !at.name.startsWith('on')) a += ` ${at.name}="${escAttr(at.value)}"`;
          return `<img${a} src="${frozen.data}" style="${escAttr(frozen.style)}" alt="">`;
        }
      }
      if (ltag === 'iframe') stats.iframes++;
      stats.elements++;
      const svgHere = inSvg || ltag === 'svg';
      let out = `<${tag}${attrs(el, ltag)}>`;
      if (!svgHere && VOID.has(ltag)) return out;
      const root = shadowOf(el);
      if (root) {
        stats.shadowRoots++;
        out += `<template shadowrootmode="open">${adoptedStyles(root)}${children(root, svgHere)}</template>`;
      }
      // textarea içeriği kullanıcı verisi olabilir; alınmaz.
      if (ltag !== 'textarea') out += children(el, svgHere);
      return out + `</${tag}>`;
    }

    const docEl = document.documentElement;
    let html = '';
    if (document.doctype) html += `<!DOCTYPE ${document.doctype.name || 'html'}>`;
    else notes.add('Sayfada DOCTYPE yok (quirks modu); klon da aynı modda açılır.');
    html += `<${docEl.localName}${attrs(docEl, 'html')}>`;
    const head = document.head;
    html += '<head><meta charset="utf-8">';
    html += `<meta name="katman-clone" content="${escAttr(location.href)}">`;
    if (head) html += children(head, false);
    html += adoptedStyles(document);
    html += '</head>';
    if (document.body) html += write(document.body, false);
    html += `</${docEl.localName}>`;

    if (stats.iframes) notes.add('iframe\'ler kopyalanmadı; orijinal adreslerinden canlı yüklenirler.');
    if (stats.truncated) notes.add(`Sayfa çok büyük; ilk ${MAX_NODES} düğümden sonrası kesildi.`);

    return Promise.all(
      blobJobs.map(async (j) => {
        try {
          const blob = await (await fetch(j.url)).blob();
          const data = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(''); fr.readAsDataURL(blob); });
          return [j.token, data];
        } catch {
          return [j.token, ''];
        }
      }),
    ).then((pairs) => {
      for (const [token, data] of pairs) html = html.split(token).join(data);
      for (const c of css) if (c.text) for (const [token, data] of pairs) c.text = c.text.split(token).join(data);
      return {
        ok: true,
        html,
        resources,
        css,
        stats,
        notes: [...notes],
        page: { url: location.href, title: document.title, width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      };
    });
  }

  window.__katmanClone = {
    serialize: (opts) => Promise.resolve().then(() => serialize(opts)).catch((err) => ({ ok: false, error: String(err && err.stack || err) })),
  };
})();
