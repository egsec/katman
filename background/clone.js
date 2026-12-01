// "Siteyi klonla": sayfayı yapay zekâ olmadan, yerelde çalışan birebir bir kopyaya
// çevirir (A), Craft Anything tarzı bir yakalama paketi üretir (B) ve klonu orijinalle
// piksel piksel karşılaştırır (C).
//
//  1. chrome.debugger bağlanır, sayfa kaydırılır (tembel içerik yüklenir).
//  2. content/clone.js DOM'u betiksiz HTML'e çevirir; dış dosyaların listesini verir.
//  3. CSS, font, görsel ve medya dosyaları indirilir (önce tarayıcı önbelleği), CSS
//     içindeki url() ve @import'lar yerel dosyalara çevrilir.
//  4. Masaüstü / tablet / telefon genişliklerinde: düzen ölçülür, tam sayfa görüntü
//     alınır, 1,5 sn sonra ikinci görüntüyle kendiliğinden değişen yerler bulunur.
//  5. Klon kendi sayfasında açılır, aynı genişliklerde aynı yöntemle ölçülür ve
//     görüntüler karşılaştırılır.

import { attach, emulate, clearEmulation, fullPageShot, resourceIndex, cachedContent, networkContent, pause } from '../lib/cdp.js';
import { autoScroll, settle, design, layout, pageHeight } from '../lib/clone-scripts.js';
import { compareImages, noiseMask, maskToPng, layoutDifferences, fontDifferences } from '../lib/compare.js';
import { saveClone, getClone, updateClone } from '../lib/db.js';
import { CLONE_STEPS } from '../lib/clone-steps.js';
import { recordWebGL, webglReadme } from './webgl.js';

export const CLONE_WIDTHS = [1440, 768, 390];
const MAX_FILE_BYTES = 30 * 1024 * 1024;
const MAX_TOTAL_BYTES = 300 * 1024 * 1024;
const MAX_CSS_DEPTH = 5;
const CONCURRENCY = 6;

const EXT_BY_MIME = {
  'text/css': 'css', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif',
  'image/svg+xml': 'svg', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico', 'font/woff2': 'woff2', 'font/woff': 'woff',
  'application/font-woff': 'woff', 'font/ttf': 'ttf', 'font/otf': 'otf', 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mpeg': 'mp3',
};
const MIME_BY_EXT = Object.fromEntries(Object.entries(EXT_BY_MIME).map(([m, e]) => [e, m]));
Object.assign(MIME_BY_EXT, { jpeg: 'image/jpeg', eot: 'application/vnd.ms-fontobject', vtt: 'text/vtt', mov: 'video/quicktime', ogg: 'audio/ogg', wav: 'audio/wav', json: 'application/json' });

function pool(limit) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= limit || !queue.length) return;
    active++;
    const { fn, resolve, reject } = queue.shift();
    fn().then(resolve, reject).finally(() => { active--; next(); });
  };
  return (fn) => new Promise((resolve, reject) => { queue.push({ fn, resolve, reject }); next(); });
}

// ------------------------------------------------------------------ indirme

class AssetStore {
  constructor(cdp, index, onProgress) {
    this.cdp = cdp;
    this.index = index;
    this.onProgress = onProgress;
    this.files = []; // { name, blob?, text?, mime, url }
    this.names = new Set();
    this.byUrl = new Map(); // url -> Promise<name|null>
    this.cssByUrl = new Map();
    this.missing = [];
    this.bytes = 0;
    this.run = pool(CONCURRENCY);
    this.done = 0;
    this.rewrites = [];
  }

  nameFor(url, mime, fallbackExt) {
    let base = 'file';
    let ext = '';
    try {
      const u = new URL(url);
      const last = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || u.hostname);
      const m = /^(.*?)(?:\.([a-z0-9]{1,5}))?$/i.exec(last);
      base = m[1] || base;
      ext = (m[2] || '').toLowerCase();
    } catch {}
    const mimeExt = EXT_BY_MIME[(mime || '').split(';')[0].trim().toLowerCase()];
    if (!ext || (mimeExt && !MIME_BY_EXT[ext])) ext = mimeExt || ext || fallbackExt || 'bin';
    base = base.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'file';
    let name = `${base}.${ext}`;
    for (let i = 2; this.names.has(name.toLowerCase()); i++) name = `${base}-${i}.${ext}`;
    this.names.add(name.toLowerCase());
    return name;
  }

  async fetchBytes(url) {
    const cached = await cachedContent(this.cdp, this.index, url);
    if (cached?.bytes?.length) return cached;
    try {
      const res = await fetch(url, { credentials: 'omit' });
      if (res.ok) {
        const len = Number(res.headers.get('content-length') || 0);
        if (len && len > MAX_FILE_BYTES) return null;
        const bytes = new Uint8Array(await res.arrayBuffer());
        return { bytes, mime: res.headers.get('content-type') || '' };
      }
    } catch {}
    return networkContent(this.cdp, this.index, url, MAX_FILE_BYTES);
  }

  // İkili bir dosya: yerel adını döndürür, indirilemezse null.
  asset(url, kind) {
    if (!/^https?:/i.test(url)) return Promise.resolve(null);
    if (!this.byUrl.has(url)) {
      this.byUrl.set(url, this.run(async () => {
        const got = await this.fetchBytes(url);
        this.onProgress?.(++this.done);
        if (!got || !got.bytes.length || got.bytes.length > MAX_FILE_BYTES || this.bytes + got.bytes.length > MAX_TOTAL_BYTES) {
          this.missing.push({ url, kind, reason: got ? 'boyut sınırı' : 'indirilemedi' });
          return null;
        }
        const name = this.nameFor(url, got.mime, kind === 'media' ? 'mp4' : 'bin');
        const ext = name.split('.').pop();
        const mime = (got.mime || '').split(';')[0].trim() || MIME_BY_EXT[ext] || 'application/octet-stream';
        this.files.push({ name, blob: new Blob([got.bytes], { type: mime }), mime, url });
        this.bytes += got.bytes.length;
        return name;
      }));
    }
    return this.byUrl.get(url);
  }

  // Bir CSS dosyası: indirilir, içindeki adresler yerelleştirilir, şablon olarak saklanır.
  // Ad, indirme biter bitmez döner; yeniden yazma arka planda sürer (flush() bekler).
  // Böylece birbirini @import eden dosyalar birbirini beklerken kilitlenmez.
  cssFile(url, depth = 0) {
    if (!this.cssByUrl.has(url)) {
      this.cssByUrl.set(url, (async () => {
        const got = await this.run(() => this.fetchBytes(url));
        this.onProgress?.(++this.done);
        if (!got) { this.missing.push({ url, kind: 'css', reason: 'indirilemedi' }); return null; }
        const text = new TextDecoder().decode(got.bytes);
        const name = this.nameFor(url, 'text/css', 'css');
        const entry = { name, text: '', mime: 'text/css', url };
        this.files.push(entry);
        this.rewrites.push(this.rewriteCss(text, url, depth).then((t) => { entry.text = t; this.bytes += t.length; }));
        return name;
      })());
    }
    return this.cssByUrl.get(url);
  }

  async flush() {
    for (let i = 0; i < this.rewrites.length; i++) await this.rewrites[i];
  }

  // CSS metnindeki url() ve @import'ları ⟦a:ad⟧ işaretlerine (ya da mutlak adrese) çevirir.
  async rewriteCss(text, base, depth) {
    const abs = (u) => { try { return new URL(u, base).href; } catch { return null; } };
    const jobs = new Map();
    const IMPORT = /@import\s+(?:url\(\s*(['"]?)([^'")]+)\1\s*\)|(['"])([^'"]+)\3)([^;]*);/gi;
    const URL_RE = /url\(\s*(['"]?)([^'")]*?)\1\s*\)/gi;
    for (const m of text.matchAll(IMPORT)) {
      const u = abs(m[2] || m[4]);
      if (u && !jobs.has('i' + u)) jobs.set('i' + u, depth < MAX_CSS_DEPTH ? this.cssFile(u, depth + 1) : Promise.resolve(null));
    }
    // @import'ların adresleri yukarıda CSS olarak ele alındı; url() taramasına girmesinler.
    const imports = [];
    const body = text.replace(IMPORT, (all) => `\u0001${imports.push(all) - 1}\u0001`);
    for (const m of body.matchAll(URL_RE)) {
      const raw = m[2].trim();
      if (!raw || raw.startsWith('#') || /^(data|blob|about):/i.test(raw) || raw.startsWith('⟦')) continue;
      const u = abs(raw);
      if (u && !jobs.has('u' + u.split('#')[0])) jobs.set('u' + u.split('#')[0], this.asset(u.split('#')[0], 'css-asset'));
    }
    const resolved = new Map();
    await Promise.all([...jobs].map(async ([k, p]) => resolved.set(k, await p)));
    let out = body.replace(URL_RE, (all, q, raw) => {
      const t = raw.trim();
      if (!t || t.startsWith('#') || /^(data|blob|about):/i.test(t) || t.startsWith('⟦')) return all;
      const u = abs(t);
      if (!u) return all;
      const hashAt = u.indexOf('#');
      const clean = hashAt >= 0 ? u.slice(0, hashAt) : u;
      const frag = hashAt >= 0 ? u.slice(hashAt) : '';
      const name = resolved.get('u' + clean);
      return `url("${name ? `⟦a:${name}⟧${frag}` : u}")`;
    });
    out = out.replace(/\u0001(\d+)\u0001/g, (m, i) => imports[i].replace(IMPORT, (all, q1, u1, q2, u2, media) => {
      const u = abs(u1 || u2);
      const name = u && resolved.get('i' + u);
      return `@import url("${name ? `⟦a:${name}⟧` : u || u1 || u2}")${media};`;
    }));
    return out;
  }
}

// ------------------------------------------------------------------ yardımcılar

function waitForTabComplete(tabId, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { chrome.tabs.onUpdated.removeListener(onUpd); reject(new Error('Sekme zamanında yüklenmedi.')); }, timeoutMs);
    const onUpd = (id, info) => {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpd);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(onUpd);
    chrome.tabs.get(tabId).then((t) => { if (t.status === 'complete') onUpd(tabId, { status: 'complete' }); }).catch(() => {});
  });
}

const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

// Bir genişlikte: öykün, kaydır, yerleşmesini bekle, düzeni ölç, tam sayfa görüntü al.
async function measureAtWidth(cdp, width, { scroll = 2500, noise = false } = {}) {
  await emulate(cdp, width);
  await pause(500);
  if (scroll) await cdp.run(autoScroll, scroll);
  await cdp.run(settle, 4000);
  const lay = await cdp.run(layout);
  const h = await cdp.run(pageHeight);
  const shot = await fullPageShot(cdp, width, h);
  let noiseInfo = null;
  if (noise) {
    await pause(1500);
    const again = await fullPageShot(cdp, width, h);
    noiseInfo = await noiseMask(shot.blob, again.blob);
  }
  return { width, layout: lay, shot, noise: noiseInfo };
}

// ------------------------------------------------------------------ README (B)

function buildReadme(cap) {
  const d = cap.design.design;
  const list = (arr, n = 8) => (arr || []).slice(0, n).map((x) => `\`${x.value}\` (${x.count})`).join(', ') || '—';
  const lines = [];
  lines.push(`# ${cap.source.title || cap.source.url}`, '');
  lines.push(`Kaynak: ${cap.source.url}  `, `Yakalandı: ${cap.source.capturedAt}  `, `Araç: Katman ${cap.source.katman} — yapay zekâ kullanılmadı.`, '');
  lines.push('## Bu klasörde', '');
  lines.push('- `index.html` — sayfanın betiksiz, dondurulmuş kopyası. Tarayıcıda doğrudan açılır.');
  lines.push('- `assets/` — CSS, font, görsel ve medya dosyaları (CSS içindeki adresler yerel dosyalara çevrildi).');
  lines.push('- `capture/capture.json` — tasarım verisi: renkler, fontlar, boşluklar, kırılma noktaları, her genişlikte düzen, ana hatlar, linkler, formlar.');
  lines.push('- `capture/screenshot-<genişlik>.png` — orijinalin tam sayfa görüntüleri.');
  lines.push('- `capture/noise-<genişlik>.png` — kendiliğinden değişen yerler (beyaz kareler: karusel, video, animasyon).');
  if (cap.compare) lines.push('- `capture/compare.json` ve `capture/clone-<genişlik>.png` — klonun orijinalle karşılaştırması.');
  if (cap.webgl?.readme) lines.push(`- \`capture/webgl/\` — canlı WebGL çizimlerinin kaydı (${cap.webgl.canvases} canvas, ${cap.webgl.programs} gölgelendirici programı): gölgelendiriciler, fareye tepki, dokular, etkileşim kareleri. \`capture/webgl/README.md\`'den başlayın.`);
  lines.push('');
  lines.push('## Tasarım', '');
  lines.push(`- **Fontlar:** ${list(d.fonts, 5)}`);
  lines.push(`- **Yazı boyutları:** ${list(d.font_sizes, 10)}`);
  lines.push(`- **Kalınlıklar:** ${list(d.font_weights)}`);
  lines.push(`- **Yazı renkleri:** ${list(d.text_colors)}`);
  lines.push(`- **Arka planlar:** ${list(d.backgrounds)}`);
  lines.push(`- **Boşluklar:** ${list(d.spacing, 12)}`);
  lines.push(`- **İçerik genişlikleri:** ${list(d.max_widths)}`);
  lines.push(`- **Köşe yarıçapları:** ${list(d.radii)}`);
  lines.push(`- **Gölgeler:** ${(d.shadows || []).slice(0, 4).map((x) => `\`${x.value}\``).join(', ') || '—'}`);
  const vars = Object.keys(d.css_variables || {});
  lines.push(`- **CSS değişkenleri:** ${vars.length ? `${vars.length} adet (${vars.slice(0, 8).map((v) => `\`${v}\``).join(', ')}${vars.length > 8 ? '…' : ''})` : '—'}`);
  lines.push(`- **Kırılma noktaları:** ${(cap.design.breakpoints || []).map((b) => `\`${b.query}\``).join(', ') || '—'}`);
  lines.push('');
  lines.push('## Her genişlikte düzen', '');
  lines.push('| Genişlik | Sayfa boyu | H1 | H2 | Metin | Bölüm | Görüntü |', '| --- | --- | --- | --- | --- | --- | --- |');
  for (const s of cap.screenshots) {
    const l = cap.layouts[s.width];
    lines.push(`| ${s.width}px | ${l.page_h}px | ${l.type.h1 || '—'} | ${l.type.h2 || '—'} | ${l.type.body || '—'} | ${l.blocks.length} | ${s.height}px${s.cut ? ' (kesildi)' : ''}, ${s.noise_tiles} hareketli kare |`);
  }
  lines.push('');
  lines.push('## Dosyalar', '');
  lines.push(`${cap.files.count} dosya, ${kb(cap.files.bytes)}. İndirilemeyen ${cap.files.missing.length} dosya orijinal adresinden yüklenir.`);
  if (cap.files.missing.length) {
    lines.push('');
    for (const m of cap.files.missing.slice(0, 30)) lines.push(`- ${m.url} (${m.reason})`);
  }
  lines.push('');
  lines.push('## Sınırlar', '');
  for (const n of cap.limitations) lines.push(`- ${n}`);
  lines.push('');
  return lines.join('\n');
}

const BASE_LIMITATIONS = [
  'Klon bir anlık görüntüdür: sitenin JavaScript\'i çalışmaz. Menüler, karuseller, formlar ve sayfa içi uygulamalar yakalandıkları durumda donar.',
  'CSS hover/focus durumları, medya sorguları ve CSS animasyonları korunur; betikle yapılan animasyonlar (GSAP vb.) korunmaz.',
  'Betikle o anki genişliğe göre yazılmış satır içi stiller (yükseklikler, dönüşümler) yalnızca yakalandığı genişlikte doğrudur.',
  'Görseller yakalama anında seçilen kaynağa sabitlenir (srcset kaldırılır).',
  'Yalnızca JavaScript FontFace API ile eklenen fontlar ve başka kökenli iframe içerikleri kopyalanmaz.',
];

// ------------------------------------------------------------------ klonla

export async function cloneTab(tab, { setBadge, version }) {
  const id = crypto.randomUUID();
  const capturedAt = new Date().toISOString();
  // İlerleme rozet ve oturum deposu üzerinden yayınlanır; popup açıksa adımları canlı gösterir.
  const startedAt = Date.now();
  const step = async (n) => {
    setBadge(tab.id, `${n}/${CLONE_STEPS.length}`);
    await chrome.storage.session.set({ cloneProgress: { tabId: tab.id, url: tab.url, title: tab.title, step: n, total: CLONE_STEPS.length, startedAt } });
  };
  await step(1);
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content/clone.js'] });
  const cdp = await attach(tab.id);
  let ser, des, store, webgl = null;
  const measured = [];
  try {
    await cdp.send('Page.enable').catch(() => {});
    await cdp.run(autoScroll, 6000);
    await cdp.run(settle, 3000);

    await step(2);
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (o) => window.__katmanClone.serialize(o),
      args: [{}],
    });
    if (!result?.ok) throw new Error(result?.error || 'Sayfa serileştirilemedi.');
    ser = result;
    des = await cdp.run(design);

    await step(3);
    const index = await resourceIndex(cdp);
    store = new AssetStore(cdp, index);
    // ⟦r:N⟧ -> dosya, ⟦c:N⟧ -> CSS
    const resNames = await Promise.all(ser.resources.map((r) => store.asset(r.url, r.kind)));
    const cssOut = await Promise.all(
      ser.css.map(async (c) => (c.href ? { href: true, name: await store.cssFile(c.href), url: c.href } : { text: await store.rewriteCss(c.text || '', c.base, 0) })),
    );
    await store.flush();
    let html = ser.html.replace(/⟦r:(\d+)⟧/g, (m, n) => (resNames[n] ? `⟦a:${resNames[n]}⟧` : ser.resources[n].url));
    // Satır içi stiller (style="") içindeki url()'ler de sayfada ⟦r:N⟧ olarak işaretlendi.
    html = html.replace(/⟦c:(\d+)⟧/g, (m, n) => {
      const c = cssOut[n];
      if (c.href) return c.name ? `⟦a:${c.name}⟧` : c.url;
      return c.text.replace(/<\/style/gi, '<\\/style');
    });

    // Canlı çizimler: genişlik değiştiren ölçümlerden ÖNCE, sayfa kullanıcının bıraktığı durumdayken
    // kaydedilir. Bazı siteler telefon genişliğine geçince kendini baştan kurar (ör. giriş ekranına döner).
    await step(4);
    try {
      await emulate(cdp, CLONE_WIDTHS[0]);
      await pause(600);
      webgl = await recordWebGL(cdp, { width: CLONE_WIDTHS[0], asset: (u, kind) => store.asset(u, kind), fileBlob: (name) => store.files.find((f) => f.name === name)?.blob || null, known: new Set(store.byUrl.keys()) });
    } catch (err) {
      webgl = { notes: [`WebGL kaydı yapılamadı: ${err.message}`], canvases: [], programs: [], textures: [], interactions: [], files: [] };
    }
    await cdp.run(() => scrollTo(0, 0)).catch(() => {});

    await step(5);
    for (const w of CLONE_WIDTHS) measured.push(await measureAtWidth(cdp, w, { noise: true }));
    await clearEmulation(cdp);
    await cdp.run(() => scrollTo(0, 0)).catch(() => {});

    const shots = [];
    for (const m of measured) {
      shots.push({
        width: m.width,
        height: m.shot.height,
        cut: m.shot.cut,
        blob: m.shot.blob,
        noise: m.noise,
        noisePng: m.noise ? await maskToPng(m.noise, m.width, m.shot.height) : null,
        layout: m.layout,
      });
    }

    const limitations = [...BASE_LIMITATIONS, ...ser.notes];
    if (webgl?.interactions?.length) limitations.push(`Sayfada ${webgl.interactions.length} canlı WebGL çizimi var; klonda sabit görüntü olarak durur. Nasıl çalıştıkları (gölgelendiriciler, fareye tepki, dokular) capture/webgl/ altında.`);
    if (des.unreadable_stylesheets) limitations.push(`${des.unreadable_stylesheets} stil dosyası başka kökenden olduğu için tasarım özetinde (değişkenler, kırılma noktaları) okunamadı; dosyaların kendisi yine de kopyalandı.`);
    if (store.missing.length) limitations.push(`${store.missing.length} dosya indirilemedi; klon bunları orijinal adreslerinden yükler (internet gerekir).`);

    const capture = {
      schema: 'katman.clone/1',
      source: { url: ser.page.url, title: ser.page.title, capturedAt, viewport: { width: ser.page.width, height: ser.page.height, devicePixelRatio: ser.page.dpr }, katman: version },
      design: des,
      layouts: Object.fromEntries(measured.map((m) => [m.width, m.layout])),
      screenshots: shots.map((s) => ({ width: s.width, height: s.height, cut: s.cut, noise_tiles: s.noise?.count || 0 })),
      files: { count: store.files.length, bytes: store.bytes, missing: store.missing },
      stats: ser.stats,
      limitations,
      webgl: webgl ? {
        canvases: webgl.interactions.length,
        programs: webgl.programs.length,
        textures: webgl.textures.length,
        libraries: webgl.libraries || [],
        readme: webgl.interactions.length || webgl.programs.length ? 'capture/webgl/README.md' : null,
      } : null,
    };
    const record = {
      id,
      capturedAt,
      url: ser.page.url,
      title: ser.page.title,
      template: html,
      files: store.files,
      bytes: store.bytes + html.length,
      capture,
      shots,
      compare: null,
      score: null,
    };
    record.readme = buildReadme(capture);
    if (webgl && (webgl.interactions.length || webgl.programs.length)) {
      const blocks = capture.layouts[CLONE_WIDTHS[0]]?.blocks || [];
      const nearest = (r) => {
        const b = blocks.filter((x) => x.heading && r.y >= x.y - 4 && r.y < x.y + x.h).pop();
        return b ? `, “${b.heading}” bölümünde` : '';
      };
      const { files: wfiles, ...wdata } = webgl;
      record.webgl = wdata;
      record.webglFiles = [
        ...wfiles,
        { path: 'capture/webgl/webgl.json', data: JSON.stringify(wdata, null, 2) },
        { path: 'capture/webgl/README.md', data: webglReadme(wdata, nearest) },
      ];
    }
    await saveClone(record);
  } finally {
    await clearEmulation(cdp);
    await cdp.detach();
  }

  await step(6);
  let compareError = null;
  try {
    await compareClone(id, { windowId: tab.windowId, index: tab.index + 1 });
  } catch (err) {
    compareError = err.message;
    await updateClone(id, { compareError });
  }
  setBadge(tab.id, '');
  await chrome.tabs.create({ url: chrome.runtime.getURL(`clone/clone.html?id=${id}`), index: tab.index + 1, windowId: tab.windowId });
  return { id, compareError };
}

// ------------------------------------------------------------------ karşılaştır (C)

export async function compareClone(id, { windowId, index } = {}) {
  const rec = await getClone(id);
  if (!rec) throw new Error('Klon bulunamadı.');
  const tab = await chrome.tabs.create({ url: chrome.runtime.getURL(`clone/frame.html?id=${id}&measure=1`), active: true, ...(windowId ? { windowId } : {}), ...(index != null ? { index } : {}) });
  const results = [];
  let cloneDesign = null;
  try {
    await waitForTabComplete(tab.id);
    const cdp = await attach(tab.id);
    try {
      await cdp.run(settle, 8000);
      for (const s of rec.shots) {
        const m = await measureAtWidth(cdp, s.width, { scroll: 0 });
        if (!cloneDesign) cloneDesign = await cdp.run(design);
        results.push(m);
      }
    } finally {
      await clearEmulation(cdp);
      await cdp.detach();
    }
  } finally {
    await chrome.tabs.remove(tab.id).catch(() => {});
  }

  const out = [];
  for (const m of results) {
    const orig = rec.shots.find((s) => s.width === m.width);
    const cmp = await compareImages(orig.blob, m.shot.blob, { noise: orig.noise });
    const diffs = layoutDifferences(orig.layout, m.layout, m.width);
    out.push({
      width: m.width,
      blob: m.shot.blob,
      height: m.shot.height,
      layout: m.layout,
      scores: { layout: cmp.layout, perceptual: cmp.perceptual },
      mask: { tilesX: cmp.tilesX, tilesY: cmp.tilesY, diff: cmp.diff },
      heights: cmp.heights,
      differences: diffs,
    });
  }
  const fonts = fontDifferences(rec.capture.design, cloneDesign);
  const avg = (k) => out.reduce((n, r) => n + (r.scores[k] ?? 0), 0) / Math.max(1, out.length);
  const score = Math.round(((avg('layout') + avg('perceptual')) / 2) * 1000) / 10;
  const compare = { at: new Date().toISOString(), results: out, fonts, score };
  await updateClone(id, { compare, score, compareError: null });
  return compare;
}
