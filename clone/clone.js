// Klon görüntüleyici: orijinal ve klonun ekran görüntülerini yan yana, kaydırıcıyla
// ya da fark haritasıyla gösterir; puanları, düzen farklarını ve tasarım özetini listeler;
// klonu (index.html + assets + capture) ZIP olarak indirir.
import { getClone } from '../lib/db.js';
import { makeZip } from '../lib/zip.js';
import { zipFiles, safeFileName } from '../lib/clone-files.js';
import { buildPrompt, STACKS } from '../lib/clone-prompt.js';

const $ = (id) => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id');
const state = { rec: null, width: null, mode: 'side', urls: [] };

function toast(text, isError = false, ms = 3500) {
  const el = $('toast');
  el.textContent = text;
  el.classList.toggle('error', isError);
  el.hidden = false;
  clearTimeout(toast.t);
  if (ms) toast.t = setTimeout(() => (el.hidden = true), ms);
}

const pct = (v) => (v == null ? '—' : `%${(v * 100).toFixed(1).replace('.', ',')}`);
const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter((k) => k != null));
  return e;
};

function blobUrl(blob) {
  const u = URL.createObjectURL(blob);
  state.urls.push(u);
  return u;
}

function revokeAll() {
  for (const u of state.urls) URL.revokeObjectURL(u);
  state.urls = [];
}

function resultFor(width) {
  return state.rec.compare?.results.find((r) => r.width === width) || null;
}

function shotFor(width) {
  return state.rec.shots.find((s) => s.width === width);
}

// ------------------------------------------------------------------ sahne

function img(blob, alt) {
  return el('img', { className: 'shot', src: blobUrl(blob), alt });
}

function diffCanvas(mask) {
  const c = el('canvas', { className: 'diff-canvas' });
  c.width = mask.tilesX;
  c.height = mask.tilesY;
  const ctx = c.getContext('2d');
  const data = ctx.createImageData(mask.tilesX, mask.tilesY);
  for (let i = 0; i < mask.diff.length; i++) {
    const v = mask.diff[i];
    if (!v) continue;
    const o = i * 4;
    if (v === 1) { data.data[o] = 229; data.data[o + 1] = 72; data.data[o + 2] = 77; data.data[o + 3] = 150; }
    else { data.data[o] = 128; data.data[o + 1] = 128; data.data[o + 2] = 128; data.data[o + 3] = 90; }
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

function renderStage() {
  revokeAll();
  const stage = $('stage');
  stage.replaceChildren();
  $('slider-wrap').hidden = state.mode !== 'slider';
  const w = state.width;
  const orig = shotFor(w);
  const res = resultFor(w);

  if (state.mode === 'live') {
    const box = el('div', { className: 'single' });
    stage.append(box);
    const avail = stage.clientWidth - 32;
    const scale = Math.min(1, avail / w);
    const h = res?.layout?.page_h || orig?.layout?.page_h || 2000;
    const frame = el('iframe', { className: 'live-frame', src: `frame.html?id=${encodeURIComponent(id)}`, title: 'Canlı klon' });
    frame.style.width = `${w}px`;
    frame.style.height = `${h}px`;
    frame.style.transform = `scale(${scale})`;
    box.style.width = `${w * scale}px`;
    box.style.height = `${h * scale}px`;
    box.append(frame);
    return;
  }

  if (!res) {
    stage.append(
      el('div', { className: 'cols' },
        el('div', { className: 'col' }, el('h4', { textContent: `Orijinal · ${w}px` }), img(orig.blob, 'Orijinal')),
        el('div', { className: 'col' }, el('h4', { textContent: 'Klon' }),
          el('div', { className: 'empty', textContent: state.rec.compareError ? `Karşılaştırma yapılamadı: ${state.rec.compareError}` : 'Henüz karşılaştırılmadı. Sağdaki “Yeniden ölç”e basın ya da “Canlı klon” görünümüne geçin.' })),
      ),
    );
    return;
  }

  if (state.mode === 'side') {
    stage.append(
      el('div', { className: 'cols' },
        el('div', { className: 'col' }, el('h4', { textContent: `Orijinal · ${orig.height}px` }), img(orig.blob, 'Orijinal')),
        el('div', { className: 'col' }, el('h4', { textContent: `Klon · ${res.height}px` }), img(res.blob, 'Klon')),
      ),
    );
    return;
  }

  // Kaydırıcı ve farklar: ortak alan üst üste.
  const box = el('div', { className: 'stack single' });
  box.style.maxWidth = `${w}px`;
  const base = img(orig.blob, 'Orijinal');
  box.append(base);
  if (state.mode === 'slider') {
    const over = el('div', { className: 'over' });
    const top = img(res.blob, 'Klon');
    top.style.width = '100%';
    top.style.height = 'auto';
    over.append(top);
    over.style.bottom = 'auto';
    const apply = () => (over.style.clipPath = `inset(0 0 0 ${$('slider').value}%)`);
    $('slider').oninput = apply;
    apply();
    box.append(over);
  } else {
    const c = diffCanvas(res.mask);
    // Maske ortak alanı kapsar: genişlik ortak genişliğe, yükseklik ortak yüksekliğe göre.
    const ratio = (res.mask.tilesY * 16) / orig.height;
    c.style.height = `${Math.min(1, ratio) * 100}%`;
    box.append(c);
  }
  stage.append(box);
}

// ------------------------------------------------------------------ yan panel

const DEVICE = (w) => (w < 600 ? 'Telefon' : w < 1024 ? 'Tablet' : 'Masaüstü');
const both = (r) => (r.scores.layout + (r.scores.perceptual ?? r.scores.layout)) / 2;

function verdict(score) {
  if (score >= 97) return 'Klon orijinalle neredeyse birebir aynı.';
  if (score >= 90) return 'Çok benzer; küçük farklar var.';
  if (score >= 75) return 'Belirgin farklar var; “Farkları göster” ile bakın.';
  return 'Klon orijinalden belirgin şekilde ayrılıyor; “Farklar” listesine bakın.';
}

function renderScores() {
  const { rec } = state;
  const big = $('score-big');
  big.className = 'big';
  if (rec.compare) {
    const s = rec.compare.score;
    big.textContent = `%${String(s).replace('.', ',')}`;
    big.classList.add(s >= 90 ? 'good' : s >= 75 ? 'warn' : 'bad');
    $('verdict').textContent = verdict(s);
  } else {
    big.textContent = '—';
    $('verdict').textContent = rec.compareError ? `Karşılaştırma yapılamadı: ${rec.compareError}. “Yeniden ölç”ü deneyin.` : 'Karşılaştırma bekleniyor.';
  }
  const pw = $('per-width');
  pw.replaceChildren();
  for (const r of rec.compare?.results || []) {
    const meter = el('div', { className: 'meter' }, el('span'));
    meter.firstChild.style.width = `${Math.round(both(r) * 100)}%`;
    pw.append(el('div', { className: 'pw', title: `Düzen benzerliği ${pct(r.scores.layout)} · Algısal benzerlik ${pct(r.scores.perceptual)} (kendiliğinden değişen yerler sayılmaz)` },
      el('span', { textContent: DEVICE(r.width) }), meter, el('span', { textContent: pct(both(r)) })));
  }

  // Farklar: seçili ekran için. Varsa kutu açık gelir.
  const ul = $('diffs');
  ul.replaceChildren();
  const r = resultFor(state.width);
  const items = [...(r?.differences || []), ...(state.width === rec.shots[0].width ? rec.compare?.fonts || [] : [])];
  $('diff-count').textContent = rec.compare ? `${DEVICE(state.width).toLowerCase()} · ${items.length}` : '';
  if (!rec.compare) ul.append(el('li', { className: 'muted', textContent: 'Henüz ölçülmedi.' }));
  else if (!items.length) ul.append(el('li', { className: 'ok', textContent: `✓ ${DEVICE(state.width)} ekranında ölçülen düzen orijinalle aynı.` }));
  else for (const t of items) ul.append(el('li', { textContent: t }));
  $('diff-box').open = items.length > 0;
}

function renderDesign() {
  const { capture } = state.rec;
  const d = capture.design.design;
  const box = $('design');
  box.replaceChildren();
  const swatches = (arr) => {
    const s = el('div', { className: 'swatches' });
    for (const c of (arr || []).slice(0, 14)) {
      const sw = el('span', { className: 'sw', title: `${c.value} · ${c.count}` });
      sw.style.background = c.value;
      s.append(sw);
    }
    return s;
  };
  const kv = (k, v) => el('div', { className: 'kv' }, el('strong', { textContent: k + ': ' }), ...v);
  const codes = (arr, n = 6) => (arr || []).slice(0, n).flatMap((x, i) => [i ? ' ' : '', el('code', { textContent: x.value ?? x })]);
  box.append(
    el('div', { className: 'muted', textContent: 'Yazı renkleri' }), swatches(d.text_colors),
    el('div', { className: 'muted', textContent: 'Arka planlar' }), swatches(d.backgrounds),
    kv('Fontlar', codes(d.fonts.map((f) => ({ value: f.value.split(',')[0].replace(/["']/g, '') })), 4)),
    kv('Boyutlar', codes(d.font_sizes, 8)),
    kv('Boşluklar', codes(d.spacing, 8)),
    kv('Köşeler', codes(d.radii, 5)),
    kv('Kırılma noktaları', codes((capture.design.breakpoints || []).map((b) => ({ value: b.query })), 8)),
    kv('CSS değişkenleri', [String(Object.keys(d.css_variables || {}).length)]),
  );
  const f = capture.files;
  $('files').replaceChildren(
    ...[
      el('div', { textContent: `${f.count} dosya · ${kb(f.bytes)} · ${capture.stats.droppedScripts} betik çıkarıldı` }),
      f.missing.length ? el('div', { textContent: `${f.missing.length} dosya indirilemedi (orijinal adresinden yüklenir).` }) : null,
    ].filter(Boolean),
  );
  const lim = $('limits');
  lim.replaceChildren(...capture.limitations.map((t) => el('li', { textContent: t })));
}

// Canlı çizimler: hangi canvas'lar, nelere tepki veriyor, fare konumlarındaki görüntüler.
function renderGL() {
  const w = state.rec.webgl;
  const box = $('gl-box');
  box.hidden = !w?.interactions?.length;
  if (box.hidden) return;
  $('gl-count').textContent = String(w.interactions.length);
  const files = new Map((state.rec.webglFiles || []).map((f) => [f.path, f.data]));
  const out = [
    el('p', { className: 'muted', textContent: 'Bu öğeler sitede JavaScript ile canlı çiziliyor; klonda sabit görüntüdür. Gölgelendiricileri, fareye tepkisi ve dokuları ZIP\'te capture/webgl/ altında. Claude Code prompt\'u bunları kullanır.' }),
  ];
  if (w.libraries?.length) out.push(el('div', { className: 'kv' }, el('strong', { textContent: 'Kütüphaneler: ' }), w.libraries.join(', ')));
  for (const it of w.interactions) {
    const tags = [it.mouse.length || it.matrices.length ? 'fareye tepki veriyor' : null, it.time.length ? 'zamanla değişiyor' : null].filter(Boolean).join(' · ') || 'ölçülen hareket yok';
    const grid = el('div', { className: 'gl-grid' });
    for (const smp of it.samples) {
      const blob = smp.file && files.get(smp.file);
      if (!(blob instanceof Blob)) continue;
      grid.append(el('figure', {}, el('img', { src: URL.createObjectURL(blob), alt: smp.name }), el('figcaption', { textContent: `fare ${smp.name}` })));
    }
    out.push(el('div', { className: 'gl-canvas' },
      el('strong', { textContent: `Canvas ${it.index} · ${it.rect.w}×${it.rect.h}` }),
      el('span', { className: 'muted', textContent: tags }),
      grid));
  }
  $('gl').replaceChildren(...out);
}

function renderWidths() {
  const box = $('widths');
  box.replaceChildren();
  for (const s of state.rec.shots) {
    const b = el('button', { className: s.width === state.width ? 'on' : '', title: `${s.width}px genişlik` }, `${DEVICE(s.width)} `, el('small', { textContent: `${s.width}` }));
    b.onclick = () => { state.width = s.width; renderWidths(); renderStage(); renderScores(); };
    box.append(b);
  }
}

// ------------------------------------------------------------------ Claude Code prompt'u

const STACK_KEY = 'katman.clone.stack';

function currentStack() {
  return $('stack').value || 'react';
}

function setupStacks() {
  let saved = null;
  try { saved = localStorage.getItem(STACK_KEY); } catch {}
  for (const [key, s] of Object.entries(STACKS)) $('stack').append(el('option', { value: key, textContent: s.label }));
  $('stack').value = saved && STACKS[saved] ? saved : 'react';
  $('stack').onchange = () => {
    try { localStorage.setItem(STACK_KEY, currentStack()); } catch {}
    if (!$('prompt-view').hidden) $('prompt-view').textContent = buildPrompt(state.rec, currentStack());
  };
}

async function copyPrompt() {
  const text = buildPrompt(state.rec, currentStack());
  try {
    await navigator.clipboard.writeText(text);
    toast('Prompt kopyalandı. Önce ZIP\'i indirip açın; prompt o klasördeki dosyalara başvuruyor.');
  } catch {
    $('prompt-view').hidden = false;
    $('prompt-view').textContent = text;
    toast('Panoya yazılamadı; prompt aşağıda gösterildi.', true);
  }
}

// Doğrulama aracı ve kullandığı ölçüm/karşılaştırma kodu (eklentideki dosyaların aynısı).
async function toolFiles() {
  const get = async (p) => (await fetch(chrome.runtime.getURL(p))).text();
  const [check, compare, scripts] = await Promise.all([get('tools/check.mjs'), get('lib/compare.js'), get('lib/clone-scripts.js')]);
  return [
    { path: 'PROMPT.md', data: buildPrompt(state.rec, currentStack()) },
    { path: 'capture/check.mjs', data: check },
    { path: 'capture/tools/compare.js', data: compare },
    { path: 'capture/tools/clone-scripts.js', data: scripts },
    { path: 'capture/package.json', data: JSON.stringify({ type: 'module', private: true }, null, 2) + '\n' },
  ];
}

const ZIP_BUTTONS = ['dl-zip', 'dl-zip-2', 'dl-zip-3'];

async function downloadZip() {
  for (const b of ZIP_BUTTONS) $(b).disabled = true;
  toast('ZIP hazırlanıyor…', false, 0);
  try {
    const blob = await makeZip(zipFiles(state.rec, await toolFiles()));
    const a = el('a', { href: URL.createObjectURL(blob), download: `${safeFileName(state.rec.url)}-klon.zip` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast(`ZIP indirildi (${kb(blob.size)}).`);
  } catch (err) {
    toast('ZIP oluşturulamadı: ' + err.message, true);
  } finally {
    for (const b of ZIP_BUTTONS) $(b).disabled = false;
  }
}

async function recompare() {
  const btn = $('recompare');
  btn.disabled = true;
  toast('Klon yeniden ölçülüyor… Birkaç saniyeliğine bir sekme açılıp kapanacak.', false, 0);
  const res = await chrome.runtime.sendMessage({ type: 'katman:clone-compare', id });
  btn.disabled = false;
  if (!res?.ok) return toast('Karşılaştırma yapılamadı: ' + (res?.error || 'bilinmeyen hata'), true);
  await load();
  toast('Karşılaştırma güncellendi.');
}

async function load() {
  const rec = await getClone(id);
  if (!rec) {
    $('title').textContent = 'Klon bulunamadı';
    return;
  }
  state.rec = rec;
  if (!state.width) state.width = rec.shots[0]?.width;
  document.title = `Klon · ${rec.title || rec.url}`;
  $('title').textContent = rec.title || rec.url;
  $('url').textContent = rec.url;
  $('url').href = rec.url;
  $('stats').textContent = `${new Date(rec.capturedAt).toLocaleString('tr-TR')} · ${rec.files.length} dosya, ${kb(rec.bytes)}`;
  renderWidths();
  renderStage();
  renderScores();
  renderDesign();
  renderGL();
}

for (const b of ZIP_BUTTONS) $(b).onclick = downloadZip;
$('copy-prompt').onclick = copyPrompt;
$('copy-cmd').onclick = async () => {
  try { await navigator.clipboard.writeText($('cmd').textContent); toast('Komut kopyalandı.'); } catch { toast('Panoya yazılamadı.', true); }
};
$('show-prompt').onclick = () => {
  const v = $('prompt-view');
  v.hidden = !v.hidden;
  if (!v.hidden) v.textContent = buildPrompt(state.rec, currentStack());
  $('show-prompt').textContent = v.hidden ? 'Prompt\'u göster' : 'Prompt\'u gizle';
};
setupStacks();
$('recompare').onclick = recompare;
$('open-clone').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL(`clone/frame.html?id=${encodeURIComponent(id)}`) });
for (const b of $('modes').querySelectorAll('button')) {
  b.onclick = () => {
    state.mode = b.dataset.mode;
    for (const x of $('modes').querySelectorAll('button')) x.classList.toggle('on', x === b);
    renderHint();
    renderStage();
  };
}
const HINTS = {
  side: 'Solda orijinalin, sağda klonun ekran görüntüsü. Sayfayı kaydırarak ikisini birlikte inceleyin.',
  slider: 'Klon orijinalin üzerine bindirildi. Kaydırıcıyı sürükleyerek aradaki farkı görün.',
  diff: 'Kırmızı kareler klonun orijinalden farklı olduğu yerler; griler kendiliğinden değişen alanlar (karusel, animasyon) ve sayılmaz.',
  live: 'Klonun kendisi, seçili ekran genişliğinde. Linklerin üzerine gelebilir, sayfada gezinebilirsiniz.',
};
function renderHint() {
  $('mode-hint').textContent = HINTS[state.mode] || '';
}
renderHint();

addEventListener('resize', () => { if (state.mode === 'live') renderStage(); });

load().catch((err) => toast('Klon açılamadı: ' + err.message, true, 0));
