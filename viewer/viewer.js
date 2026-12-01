import { getCapture, getMedia } from '../lib/db.js';
import { renderNode, walk, rgba, hex } from './render.js';
import { analyzeMotion, describeSignal, pathAncestorFinder, DRIVER_LABELS } from './motion.js';
import { createPlayer, drawChart } from './player.js';

const $ = (id) => document.getElementById(id);
const state = {
  doc: null, zoom: 1, selected: null, expanded: new Set(), byId: new Map(), parentOf: new Map(), abs: new Map(), idToEl: new Map(),
  // Hareket kaydı: oynatıcı, iz kimliği -> analiz, düğüm kimliği -> { track, analysis }
  player: null, analysis: new Map(), motionByNode: new Map(), videoBlob: null,
};

const ICONS = { FRAME: '#', TEXT: 'T', IMAGE: '▣', VECTOR: '✦' };

// ------------------------------------------------------------------ yükleme

async function load() {
  const id = new URLSearchParams(location.search).get('id');
  if (!id) return showEmpty('Görüntülenecek yakalama yok. Bir JSON dosyasını buraya sürükleyebilirsiniz.');
  const rec = await getCapture(id);
  if (!rec) return showEmpty('Bu yakalama bulunamadı (silinmiş olabilir).');
  open(rec.doc);
}

function showEmpty(msg) {
  $('title').textContent = 'Katman';
  $('canvas').replaceChildren(Object.assign(document.createElement('p'), { className: 'muted', textContent: msg }));
}

function open(doc) {
  if (doc?.schema !== 'katman.design/1') throw new Error('Desteklenmeyen şema: ' + doc?.schema);
  state.player?.destroy();
  state.player = null;
  state.videoBlob = null;
  state.analysis.clear();
  state.motionByNode.clear();
  state.doc = doc;
  state.byId.clear(); state.parentOf.clear(); state.abs.clear(); state.idToEl.clear(); state.expanded.clear();
  walk(doc.root, (n, p, depth) => {
    state.byId.set(n.id, n);
    state.parentOf.set(n.id, p?.id ?? null);
    const pa = p ? state.abs.get(p.id) : { x: 0, y: 0 };
    state.abs.set(n.id, { x: pa.x + n.x, y: pa.y + n.y });
    if (depth < 2 && n.children?.length) state.expanded.add(n.id);
  });
  state.abs.set(doc.root.id, { x: 0, y: 0 });

  document.title = `${doc.source.title || doc.source.url} · Katman`;
  $('title').textContent = doc.source.title || '(başlıksız)';
  $('url').textContent = doc.source.url;
  $('url').href = /^https?:/.test(doc.source.url) ? doc.source.url : '#';
  const s = doc.stats;
  $('stats').textContent = `${s.nodes} katman · ${s.textLayers} metin · ${s.images} görsel · ${s.vectors} vektör · ${Math.round(doc.root.width)}×${Math.round(doc.root.height)}`;

  const canvas = $('canvas');
  canvas.style.width = doc.root.width + 'px';
  canvas.style.height = doc.root.height + 'px';
  const rootEl = renderNode({ ...doc.root, x: 0, y: 0 }, doc, state.idToEl);
  canvas.replaceChildren(rootEl);

  const shot = doc.source.viewportScreenshot;
  $('compare-wrap').hidden = !shot;
  if (shot) {
    const img = $('shot');
    img.src = shot;
    Object.assign(img.style, { left: doc.source.scroll.x + 'px', top: doc.source.scroll.y + 'px', width: doc.source.viewport.width + 'px', height: doc.source.viewport.height + 'px' });
  }

  renderTree();
  renderTokens();
  renderInfo();
  fit();
  setupMotion(doc);
}

// ------------------------------------------------------------------- yakınlık

function setZoom(z) {
  state.zoom = Math.min(8, Math.max(0.05, z));
  $('world').style.zoom = state.zoom;
  $('zoom-label').textContent = Math.round(state.zoom * 100) + '%';
}

function fit() {
  const stage = $('stage');
  setZoom(Math.min(1, (stage.clientWidth - 80) / state.doc.root.width));
}

$('zoom-in').onclick = () => setZoom(state.zoom * 1.25);
$('zoom-out').onclick = () => setZoom(state.zoom / 1.25);
$('zoom-fit').onclick = fit;
$('stage').addEventListener('wheel', (e) => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  setZoom(state.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
}, { passive: false });
$('compare').onchange = (e) => ($('shot').hidden = !e.target.checked);

// ------------------------------------------------------------ vurgu ve seçim

function placeHighlight(el, id) {
  if (!id) return (el.hidden = true);
  const n = state.byId.get(id);
  const a = state.abs.get(id);
  Object.assign(el.style, { left: a.x + 'px', top: a.y + 'px', width: n.width + 'px', height: n.height + 'px' });
  el.hidden = false;
}

function select(id, { reveal = true } = {}) {
  state.selected = id;
  placeHighlight($('hl-sel'), id);
  if (reveal && id) {
    for (let p = state.parentOf.get(id); p; p = state.parentOf.get(p)) state.expanded.add(p);
  }
  renderTree();
  renderProps();
  redrawChart();
  if (reveal) document.querySelector(`.row[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
}

$('canvas').addEventListener('mousemove', (e) => {
  const t = e.target.closest('.k-node');
  placeHighlight($('hl-hover'), t?.dataset.id);
});
$('canvas').addEventListener('mouseleave', () => ($('hl-hover').hidden = true));
$('canvas').addEventListener('click', (e) => {
  const t = e.target.closest('.k-node');
  if (t) select(t.dataset.id);
});

// ------------------------------------------------------------- katman ağacı

function matches(n, q) {
  return (n.name || '').toLowerCase().includes(q) || (n.characters || '').toLowerCase().includes(q);
}

function renderTree() {
  const tree = $('tree');
  const q = $('filter').value.trim().toLowerCase();
  const frag = document.createDocumentFragment();
  let keep = null;
  if (q) {
    // Filtrede eşleşen düğümler ve onların ataları gösterilir.
    keep = new Set();
    walk(state.doc.root, (n) => {
      if (!matches(n, q)) return;
      for (let id = n.id; id && !keep.has(id); id = state.parentOf.get(id)) keep.add(id);
    });
  }
  const visit = (n, depth) => {
    if (keep && !keep.has(n.id)) return;
    const row = document.createElement('div');
    row.className = 'row' + (n.id === state.selected ? ' sel' : '') + (n.visible === false ? ' hidden-node' : '');
    row.dataset.id = n.id;
    row.style.paddingLeft = 6 + depth * 12 + 'px';
    const open = keep ? true : state.expanded.has(n.id);
    const caret = document.createElement('span');
    caret.className = 'caret';
    caret.textContent = n.children?.length ? (open ? '▾' : '▸') : '';
    const ico = document.createElement('span');
    ico.className = 'ico';
    ico.textContent = ICONS[n.type] || '?';
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = n.name;
    row.append(caret, ico, nm);
    frag.append(row);
    if (open) for (const c of n.children || []) visit(c, depth + 1);
  };
  visit(state.doc.root, 0);
  tree.replaceChildren(frag);
}

$('tree').addEventListener('click', (e) => {
  const row = e.target.closest('.row');
  if (!row) return;
  const id = row.dataset.id;
  if (e.target.classList.contains('caret')) {
    state.expanded.has(id) ? state.expanded.delete(id) : state.expanded.add(id);
    renderTree();
  } else select(id, { reveal: false });
});
$('tree').addEventListener('mouseover', (e) => placeHighlight($('hl-hover'), e.target.closest('.row')?.dataset.id));
$('tree').addEventListener('mouseleave', () => ($('hl-hover').hidden = true));
$('filter').addEventListener('input', renderTree);

// --------------------------------------------------------------- denetçi

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

function kv(pairs) {
  const dl = el('dl', { className: 'kv' });
  for (const [k, v] of pairs) if (v !== undefined && v !== null && v !== '') dl.append(el('dt', { textContent: k }), el('dd', { textContent: String(v) }));
  return dl;
}

function swatch(color, label) {
  const i = el('i');
  i.style.background = rgba(color);
  return el('div', { className: 'sw' }, i, hex(color), label ? el('span', { textContent: ' ' + label }) : '');
}

function describeFill(f) {
  if (f.type === 'SOLID') return swatch(f.color, 'düz');
  if (f.type === 'IMAGE') {
    const a = state.doc.assets.images[f.assetId];
    return el('div', { className: 'sw' }, el('span', { textContent: `görsel ${f.scaleMode}${a?.embedded ? ' · gömülü' : ''}` }));
  }
  return el('div', { className: 'sw' }, el('span', { textContent: f.css || f.type }));
}

function renderProps() {
  const tab = $('tab-props');
  const n = state.byId.get(state.selected);
  if (!n) return tab.replaceChildren(el('p', { className: 'muted', textContent: 'Tuvalde ya da katman listesinde bir öğe seçin.' }));
  const a = state.abs.get(n.id);
  const parts = [
    el('h3', { textContent: n.type }),
    kv([['ad', n.name], ['etiket', n.tag], ['x / y', `${n.x}, ${n.y}`], ['mutlak', `${Math.round(a.x)}, ${Math.round(a.y)}`], ['boyut', `${n.width} × ${n.height}`], ['opaklık', n.opacity], ['dönüş', n.rotation && n.rotation + '°'], ['konum', n.positioning], ['bağlantı', n.link]]),
  ];
  if (n.fills?.length) parts.push(el('h3', { textContent: 'Dolgular' }), el('div', { className: 'swatches' }, ...n.fills.map(describeFill)));
  if (n.strokes) parts.push(el('h3', { textContent: 'Kenarlık' }), n.strokes.uniform ? kv([['kalınlık', n.strokes.width + 'px'], ['stil', n.strokes.style], ['renk', hex(n.strokes.color)]]) : kv(['top', 'right', 'bottom', 'left'].map((s) => [s, n.strokes[s] ? `${n.strokes[s].width}px ${hex(n.strokes[s].color)}` : '—'])));
  if (n.cornerRadius) parts.push(el('h3', { textContent: 'Köşe yarıçapı' }), kv([['değer', typeof n.cornerRadius === 'number' ? n.cornerRadius + 'px' : Object.values(n.cornerRadius).join(' / ')]]));
  if (n.layout) parts.push(el('h3', { textContent: 'Yerleşim' }), kv([['mod', n.layout.mode], ['boşluk', `${n.layout.gap.row} / ${n.layout.gap.column}`], ['dolgu', Object.values(n.layout.padding).join(' ')], ['hizalama', n.layout.alignItems], ['yaslama', n.layout.justifyContent], ['sütunlar', n.layout.columns], ['sarma', n.layout.wrap && 'evet']]));
  if (n.style) parts.push(el('h3', { textContent: 'Metin' }), kv([['font', n.style.fontFamily], ['boyut', n.style.fontSize + 'px'], ['ağırlık', n.style.fontWeight], ['satır', n.style.lineHeight ? n.style.lineHeight + 'px' : 'normal'], ['harf aralığı', n.style.letterSpacing], ['hizalama', n.style.textAlign], ['satır sayısı', n.lineCount]]));
  if (n.effects?.length) parts.push(el('h3', { textContent: 'Efektler' }), ...n.effects.map((e) => kv([[e.type, e.offset ? `${e.offset.x} ${e.offset.y} ${e.radius} ${e.spread} ${hex(e.color)}` : `${e.radius}px`]])));
  const mo = state.motionByNode.get(n.id);
  if (mo) {
    parts.push(el('h3', { textContent: 'Hareket' }));
    for (const sgn of mo.analysis?.signals || []) parts.push(el('div', { className: 'm-row static' }, el('span', { className: 'ds', textContent: describeSignal(sgn) })));
    parts.push(kv([['iz', `${mo.track.id} · ${mo.track.samples.length} örnek`], ['neden', mo.track.reasons.join(', ')], ['konumlanma', mo.track.positioning]]));
    const first = mo.analysis?.primary?.first;
    if (first !== null && first !== undefined && state.player) parts.push(el('div', { className: 'm-actions' }, el('button', { textContent: `▶ ${fmtTime(first)} sn'den oynat`, onclick: () => { state.player.seek(Math.max(0, first - 300)); state.player.play(); } })));
  }
  for (const a of (state.doc.motion?.animations || []).filter((x) => x.target?.nodeId === n.id)) {
    parts.push(el('h3', { textContent: a.kind === 'css-transition' ? 'CSS geçişi' : 'CSS animasyonu' }), kv([['ad', a.name], ['süre', a.timing.duration + ' ms'], ['tekrar', a.timing.iterations], ['eğri', a.timing.easing], ['zaman çizelgesi', a.timeline]]));
  }
  const { children, svg, ...raw } = n;
  if (children) raw.children = `[${children.length} çocuk]`;
  if (svg) raw.svg = svg.length > 300 ? svg.slice(0, 300) + '…' : svg;
  parts.push(el('h3', { textContent: 'Ham veri' }), el('pre', { className: 'json', textContent: JSON.stringify(raw, null, 2) }));
  tab.replaceChildren(...parts);
}

function renderTokens() {
  const t = state.doc.tokens;
  const parts = [el('h3', { textContent: `Renkler (${t.colors.length})` }), el('div', { className: 'swatches' }, ...t.colors.map((c) => swatch(c.color, `×${c.count}`)))];
  parts.push(el('h3', { textContent: `Tipografi (${t.typography.length})` }));
  for (const ty of t.typography) {
    const sample = el('div', { className: 'sample', textContent: `${ty.fontFamily} ${ty.fontSize}` });
    Object.assign(sample.style, { fontFamily: ty.fontFamily, fontSize: Math.min(ty.fontSize, 28) + 'px', fontWeight: ty.fontWeight });
    parts.push(el('div', { className: 'type-row' }, sample, el('div', { className: 'spec', textContent: `${ty.fontSize}px / ${ty.lineHeight ?? 'normal'} · ${ty.fontWeight} · ls ${ty.letterSpacing} · ×${ty.count}` })));
  }
  const chips = (title, arr, fmt) => arr.length && parts.push(el('h3', { textContent: title }), el('div', { className: 'chips' }, ...arr.map((v) => el('span', { className: 'chip', textContent: fmt(v) }))));
  chips('Köşe yarıçapları', t.radii, (r) => `${r.value}px ×${r.count}`);
  chips('Boşluklar', t.spacing, (s) => `${s.value}px ×${s.count}`);
  chips('Gölgeler', t.shadows, (s) => `${s.offset.x} ${s.offset.y} ${s.radius} ${s.spread} ${hex(s.color)} ×${s.count}`);
  $('tab-tokens').replaceChildren(...parts);
}

function renderInfo() {
  const d = state.doc;
  const imgs = Object.values(d.assets.images);
  const parts = [
    el('h3', { textContent: 'Kaynak' }),
    kv([['şema', d.schema], ['mod', { full: 'tüm sayfa', selection: 'öğe', motion: 'hareket kaydı' }[d.source.mode] || d.source.mode], ['zaman', new Date(d.source.capturedAt).toLocaleString('tr-TR')], ['viewport', `${d.source.viewport.width}×${d.source.viewport.height} @${d.source.viewport.devicePixelRatio}x`], ['tema', d.source.colorScheme]]),
    el('h3', { textContent: 'İstatistik' }),
    kv([['katman', d.stats.nodes], ['öğe', d.stats.elements], ['metin', d.stats.textLayers], ['görsel', `${imgs.length} (${imgs.filter((a) => a.embedded).length} gömülü)`], ['gizli atlanan', d.stats.skippedHidden], ['sözde öğe', d.stats.skippedPseudo], ['kesildi', d.stats.truncated ? 'evet' : 'hayır']]),
  ];
  if (d.fonts.length) parts.push(el('h3', { textContent: 'Yüklü fontlar' }), el('div', { className: 'chips' }, ...d.fonts.map((f) => el('span', { className: 'chip', textContent: f }))));
  if (d.limitations.length) parts.push(el('h3', { textContent: 'Sınırlamalar' }), el('ul', { className: 'lim' }, ...d.limitations.map((l) => el('li', { textContent: l }))));
  $('tab-info').replaceChildren(...parts);
}

document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  for (const x of document.querySelectorAll('.tabs button')) x.classList.toggle('on', x === b);
  for (const t of ['props', 'tokens', 'motion', 'info']) $('tab-' + t).hidden = t !== b.dataset.tab;
});

// ------------------------------------------------------------------ dışa aktarma

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el('a', { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function baseName() {
  let host = 'sayfa';
  try { host = new URL(state.doc.source.url).hostname.replace(/^www\./, ''); } catch {}
  return `katman-${host}-${state.doc.source.capturedAt.slice(0, 19).replace(/[:T]/g, '-')}`;
}

export function tokensCss(t) {
  const lines = [':root {'];
  t.colors.forEach((c, i) => lines.push(`  --color-${i + 1}: ${hex(c.color)}; /* ${c.usage} ×${c.count} */`));
  t.typography.forEach((ty, i) => {
    lines.push(`  --font-${i + 1}-family: ${JSON.stringify(ty.fontFamily)};`);
    lines.push(`  --font-${i + 1}-size: ${ty.fontSize}px;`);
    lines.push(`  --font-${i + 1}-weight: ${ty.fontWeight};`);
    lines.push(`  --font-${i + 1}-line-height: ${ty.lineHeight ? ty.lineHeight + 'px' : 'normal'};`);
  });
  t.radii.forEach((r) => lines.push(`  --radius-${r.value}: ${r.value}px;`));
  t.spacing.forEach((s) => lines.push(`  --space-${s.value}: ${s.value}px;`));
  t.shadows.forEach((s, i) => lines.push(`  --shadow-${i + 1}: ${s.offset.x}px ${s.offset.y}px ${s.radius}px ${s.spread}px ${rgba(s.color)};`));
  lines.push('}');
  return lines.join('\n') + '\n';
}

$('dl-json').onclick = () => download(baseName() + '.json', JSON.stringify(state.doc, null, 2), 'application/json');
$('dl-css').onclick = () => download(baseName() + '-tokens.css', tokensCss(state.doc.tokens), 'text/css');

// Dışarıdan bir katman JSON'unu sürükle-bırak ile aç.
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', async (e) => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (!file) return;
  try {
    open(JSON.parse(await file.text()));
  } catch (err) {
    alert('Dosya açılamadı: ' + err.message);
  }
});

// --------------------------------------------------------------- hareket

const fmtTime = (ms) => (ms / 1000).toFixed(2);

function isAncestor(a, b) {
  for (let p = state.parentOf.get(b); p; p = state.parentOf.get(p)) if (p === a) return true;
  return false;
}

function setupMotion(doc) {
  const m = doc.motion;
  $('timeline').hidden = !m;
  document.querySelector('.tabs [data-tab="motion"]').hidden = !m;
  $('tl-video-wrap').hidden = true;
  if (!m) {
    if (!$('tab-motion').hidden) document.querySelector('.tabs [data-tab="props"]').click();
    return;
  }
  const related = (a, b) => !!a && !!b && (a === b || isAncestor(a, b) || isAncestor(b, a));
  const trackOfNode = new Map();
  for (const tr of m.tracks) if (tr.nodeId && !trackOfNode.has(tr.nodeId)) trackOfNode.set(tr.nodeId, tr);
  const byPath = pathAncestorFinder(m.tracks);
  const ancestorOf = (tr) => {
    for (let p = tr.nodeId && state.parentOf.get(tr.nodeId); p; p = state.parentOf.get(p)) if (trackOfNode.has(p)) return trackOfNode.get(p);
    return byPath(tr);
  };
  for (const [id, a] of analyzeMotion(m, related, ancestorOf)) state.analysis.set(id, a);
  for (const tr of m.tracks) if (tr.nodeId && !state.motionByNode.has(tr.nodeId)) state.motionByNode.set(tr.nodeId, { track: tr, analysis: state.analysis.get(tr.id) });
  state.player = createPlayer({ doc, idToEl: state.idToEl, byId: state.byId, abs: state.abs, parentOf: state.parentOf, world: $('world'), onTime: updateTimeline });
  state.player.setFollow($('tl-follow').checked, $('stage'));
  state.player.setCursor($('tl-cursor').checked);
  state.player.setSpeed(+$('tl-speed').value);
  $('tl-seek').max = Math.round(m.duration);
  $('stats').textContent += ` · ${fmtTime(m.duration)} sn hareket · ${state.analysis.size} hareketli öğe`;
  state.player.seek(0);
  renderMotion();
  if (m.video) loadMotionVideo(m.video);
}

async function loadMotionVideo(meta) {
  const player = state.player;
  const rec = await getMedia(meta.mediaId).catch(() => null);
  if (!rec?.blob || player !== state.player) return;
  state.videoBlob = rec.blob;
  await player.loadVideo(rec.blob);
  if (player !== state.player) return;
  $('tl-video-wrap').hidden = false;
  $('tl-video').checked = true;
  player.setVideo(true);
  renderMotion();
}

function updateTimeline(t) {
  const p = state.player;
  if (!p) return;
  $('tl-time').textContent = `${fmtTime(t)} / ${fmtTime(p.duration)} sn`;
  $('tl-play').textContent = p.isPlaying() ? '❚❚' : '▶';
  if (document.activeElement !== $('tl-seek')) $('tl-seek').value = Math.round(t);
  redrawChart(t);
}

function redrawChart(t = state.player?.time()) {
  const m = state.doc?.motion;
  if (!m) return;
  const mo = state.motionByNode.get(state.selected);
  const selected = mo ? { samples: mo.track.samples, signal: mo.analysis?.primary?.signal } : null;
  drawChart($('tl-chart'), m, { selected, t });
}

$('tl-play').onclick = () => state.player?.toggle();
$('tl-seek').oninput = (e) => state.player?.seek(+e.target.value);
$('tl-speed').onchange = (e) => state.player?.setSpeed(+e.target.value);
$('tl-cursor').onchange = (e) => state.player?.setCursor(e.target.checked);
$('tl-follow').onchange = (e) => state.player?.setFollow(e.target.checked, $('stage'));
$('tl-video').onchange = (e) => state.player?.setVideo(e.target.checked);
addEventListener('resize', () => redrawChart());
addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || !state.player || /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName)) return;
  e.preventDefault();
  state.player.toggle();
});

function fileName(url) {
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || u.hostname);
    return base.replace(/[^\w.\-+]+/g, '_').slice(-120) || 'dosya';
  } catch {
    return 'dosya';
  }
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'sayfa';
  }
}

// Dosyayı tarayıcının indirme yöneticisiyle doğrudan kaynağından indirir; site izni gerekmez.
function downloadUrl(url) {
  return chrome.downloads.download({ url, filename: `katman/${hostOf(state.doc.source.url)}/${fileName(url)}`, conflictAction: 'uniquify' }).catch((err) => alert('İndirilemedi: ' + err.message));
}

function rawJson(obj, label = 'Ham veri') {
  return el('details', { className: 'm-raw' }, el('summary', { textContent: label }), el('pre', { className: 'json', textContent: JSON.stringify(obj, null, 2) }));
}

function seekTo(nodeId, t) {
  if (nodeId && state.byId.has(nodeId)) select(nodeId);
  if (state.player && t !== null && t !== undefined) state.player.seek(Math.max(0, t - 200));
}

const DRIVER_ORDER = ['pointer-x', 'pointer-y', 'pointer-step', 'scroll-y', 'scroll-x', 'scroll-step', 'scroll-trigger', 'hover', 'click', 'time', 'scroll-pinned', 'style'];
const ASSET_LABELS = { rive: 'Rive', '3d-model': '3B model', hdr: 'HDR ortam', texture: 'Doku', draco: 'Draco', lottie: 'Lottie', spline: 'Spline', shader: 'Shader', video: 'Video', wasm: 'WASM', font: 'Font', script: 'Betik', css: 'CSS' };

function renderMotion() {
  const m = state.doc.motion;
  const parts = [];
  const pointer = m.input.pointer.filter((p) => p[1] !== null).length;
  parts.push(
    el('h3', { textContent: 'Özet' }),
    kv([
      ['süre', `${fmtTime(m.duration)} sn @ ${m.sampleRate} fps`],
      ['izlenen öğe', `${m.trackedElements} (${m.tracks.length} hareket etti, ${state.player?.tracked ?? 0} oynatılabilir)`],
      ['girdi', `${pointer} fare örneği · ${m.input.scroll.length} kaydırma · ${m.input.buttons.filter((b) => b[1] === 'click').length} tıklama`],
      ['animasyon', `${m.animations.length} CSS/WAAPI${m.gsap ? ` · ${m.gsap.animations.length} GSAP · ${m.gsap.scrollTriggers.length} ScrollTrigger · ${m.gsap.targets?.length ?? 0} GSAP hedefi` : ''}`],
      ['video', m.video ? `${m.video.width}×${m.video.height} · ${(m.video.bytes / 1048576).toFixed(1)} MB` : 'yok'],
    ]),
  );
  const acts = [];
  if (state.videoBlob) acts.push(el('button', { textContent: 'Videoyu indir (.webm)', onclick: () => {
    const url = URL.createObjectURL(state.videoBlob);
    el('a', { href: url, download: baseName() + '.webm' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } }));
  acts.push(el('button', { textContent: 'Hareket JSON', onclick: () => download(baseName() + '-hareket.json', JSON.stringify(m, null, 2), 'application/json') }));
  parts.push(el('div', { className: 'm-actions' }, ...acts));

  if (m.libraries.length) {
    parts.push(el('h3', { textContent: 'Kütüphaneler' }), el('div', { className: 'chips' }, ...m.libraries.map((l) => el('span', { className: 'chip', title: l.detail ? JSON.stringify(l.detail) : '', textContent: `${l.name}${l.version ? ' ' + l.version : ''}${l.inferred ? ' (çıkarım)' : ''}` }))));
    const plugins = m.libraries.find((l) => l.name === 'GSAP')?.detail?.plugins;
    if (plugins?.length) parts.push(el('p', { className: 'muted', textContent: 'GSAP eklentileri: ' + plugins.join(', ') }));
  }

  // Hareketli öğeler, birincil sürücülerine göre gruplanır.
  const groups = new Map();
  for (const tr of m.tracks) {
    const a = state.analysis.get(tr.id);
    if (!a?.primary) continue;
    const key = a.primary.driver;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ tr, a });
  }
  parts.push(el('h3', { textContent: `Hareketli öğeler (${state.analysis.size})` }));
  if (!groups.size) parts.push(el('p', { className: 'muted', textContent: 'Kayıt boyunca hareket eden öğe bulunmadı.' }));
  for (const key of [...groups.keys()].sort((a, b) => DRIVER_ORDER.indexOf(a) - DRIVER_ORDER.indexOf(b))) {
    const list = groups.get(key).sort((x, y) => (y.a.primary.range || 0) - (x.a.primary.range || 0));
    parts.push(el('div', { className: 'm-group', textContent: `${DRIVER_LABELS[key] || key} · ${list.length}` }));
    const box = el('div', { className: 'm-list' });
    for (const { tr, a } of list.slice(0, 80)) {
      box.append(el('div', { className: 'm-row' + (tr.nodeId ? '' : ' static'), title: tr.path || '', onclick: () => seekTo(tr.nodeId, a.primary.first) },
        el('span', { className: 'nm', textContent: tr.name + (tr.nodeId ? '' : ' (anlık görüntüde yok)') }),
        ...a.signals.map((sg) => el('span', { className: 'ds', textContent: describeSignal(sg) }))));
    }
    if (list.length > 80) box.append(el('p', { className: 'muted', textContent: `… ve ${list.length - 80} öğe daha` }));
    parts.push(box);
  }

  if (m.animations.length) {
    parts.push(el('h3', { textContent: `CSS / WAAPI animasyonları (${m.animations.length})` }));
    const box = el('div', { className: 'm-list' });
    for (const a of m.animations.slice(0, 150)) {
      const tm = a.timing;
      box.append(el('div', { className: 'm-row', onclick: () => seekTo(a.target?.nodeId, a.first) },
        el('span', { className: 'nm' }, el('span', { className: 'kind', textContent: { 'css-animation': 'anim', 'css-transition': 'geçiş', waapi: 'waapi' }[a.kind] }), `${a.name || '(adsız)'} → ${a.target?.name || '?'}${a.pseudo || ''}`),
        el('span', { className: 'ds', textContent: `${tm.duration} ms · ${tm.easing} · ×${tm.iterations}${tm.direction !== 'normal' ? ' · ' + tm.direction : ''}${a.timeline !== 'document' ? ' · ' + a.timeline + '-timeline' : ''} · ${a.count} kez` }),
        rawJson({ keyframes: a.keyframes, timing: tm, css: m.keyframesCss?.[a.name] }, 'Keyframe\'ler')));
    }
    parts.push(box);
  }

  if (m.gsap) {
    const g = m.gsap;
    const tgt = (list) => list.map((t) => (t.nodeId ? state.byId.get(t.nodeId)?.name : null) || t.path || '?').slice(0, 3).join(', ') + (list.length > 3 ? ` +${list.length - 3}` : '');
    if (g.calls?.length) {
      parts.push(el('h3', { textContent: `Kayıt sırasındaki GSAP çağrıları (${g.calls.length})` }), el('p', { className: 'muted', textContent: 'Fare/kaydırma ile tetiklenen gsap.to / quickTo çağrıları; sayı, kaç kez çağrıldığıdır.' }));
      const box = el('div', { className: 'm-list' });
      for (const c of g.calls.slice(0, 100)) {
        const conf = c.sample?.config || {};
        box.append(el('div', { className: 'm-row', onclick: () => seekTo(c.targets[0]?.nodeId, c.first) },
          el('span', { className: 'nm', textContent: `${c.method}(${tgt(c.targets)}) ×${c.count}` }),
          el('span', { className: 'ds', textContent: `${c.props.join(', ')}${conf.duration !== undefined ? ' · ' + conf.duration + ' sn' : ''}${conf.ease ? ' · ' + conf.ease : ''} · ${fmtTime(c.first)}–${fmtTime(c.last)} sn` }),
          rawJson(c.sample)));
      }
      parts.push(box);
    }
    if (g.scrollTriggers.length) {
      parts.push(el('h3', { textContent: `ScrollTrigger (${g.scrollTriggers.length})` }));
      const box = el('div', { className: 'm-list' });
      for (const st of g.scrollTriggers) {
        const v = st.vars || {};
        box.append(el('div', { className: 'm-row', onclick: () => seekTo(st.trigger?.nodeId) },
          el('span', { className: 'nm', textContent: `${st.trigger ? tgt([st.trigger]) : '(tetikleyicisiz)'}${st.id ? ' #' + st.id : ''}` }),
          el('span', { className: 'ds', textContent: `${v.start ?? ''} → ${v.end ?? ''} (${Math.round(st.start)}–${Math.round(st.end)} px)${v.scrub !== undefined ? ' · scrub ' + v.scrub : ''}${st.pin ? ' · pin' : ''}${v.toggleActions ? ' · ' + v.toggleActions : ''}` }),
          rawJson(st)));
      }
      parts.push(box);
    }
    if (g.animations.length) {
      parts.push(el('h3', { textContent: `GSAP tween / timeline (${g.animations.length})` }));
      const box = el('div', { className: 'm-list' });
      for (const a of g.animations.slice(0, 150)) {
        box.append(el('div', { className: 'm-row', onclick: () => seekTo(a.targets?.[0]?.nodeId) },
          el('span', { className: 'nm' }, el('span', { className: 'kind', textContent: a.kind }), a.kind === 'timeline' ? `${a.children} çocuk${a.id ? ' #' + a.id : ''}` : tgt(a.targets || [])),
          el('span', { className: 'ds', textContent: `${a.props ? Object.keys(a.props).join(', ') + ' · ' : ''}${a.duration} sn${a.config?.ease ? ' · ' + a.config.ease : ''}${a.repeat ? ' · tekrar ' + a.repeat : ''}${a.scrollTrigger ? ' · scroll' : ''}` }),
          rawJson(a)));
      }
      parts.push(box);
    }
  }

  if (m.lenis) parts.push(el('h3', { textContent: 'Lenis (yumuşak kaydırma)' }), rawJson(m.lenis.options, 'Ayarlar'));

  if (m.lottie.length) {
    parts.push(el('h3', { textContent: `Lottie (${m.lottie.length})` }));
    for (const l of m.lottie) {
      const row = el('div', { className: 'm-asset' }, el('span', { textContent: `${l.name || l.path || 'animasyon'} · ${l.frames} kare @ ${l.frameRate} fps` }));
      if (l.animationData) row.append(el('button', { textContent: 'JSON indir', onclick: () => download(`${(l.name || 'lottie').replace(/[^\w.-]+/g, '_')}.json`, JSON.stringify(l.animationData), 'application/json') }));
      parts.push(row);
    }
  }

  if (m.canvases.length) {
    parts.push(el('h3', { textContent: `Canvas'lar (${m.canvases.length})` }), el('p', { className: 'muted', textContent: 'WebGL / Rive / Lottie canvas içeriği yalnızca sekme videosunda görünür.' }));
    const box = el('div', { className: 'm-list' });
    for (const c of m.canvases) {
      box.append(el('div', { className: 'm-row', onclick: () => seekTo(c.nodeId) },
        el('span', { className: 'nm' }, el('span', { className: 'kind', textContent: c.kind || '?' }), c.name),
        el('span', { className: 'ds', textContent: `${Math.round(c.cssSize.width)}×${Math.round(c.cssSize.height)} css · ${c.pixelSize.width}×${c.pixelSize.height} px` }),
        Object.keys(c.config).length ? rawJson(c.config, 'Yapılandırma öznitelikleri') : ''));
    }
    parts.push(box);
  }

  const assets = m.assets.filter((a) => a.kind !== 'font');
  if (m.assets.length) {
    const order = Object.keys(ASSET_LABELS);
    const sorted = [...m.assets].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
    parts.push(el('h3', { textContent: `Dosyalar (${m.assets.length})` }));
    const main = assets.filter((a) => !['script', 'css', 'wasm'].includes(a.kind));
    if (main.length) parts.push(el('div', { className: 'm-actions' }, el('button', { textContent: `Animasyon dosyalarını indir (${main.length})`, onclick: () => main.forEach((a) => downloadUrl(a.url)) })));
    for (const a of sorted) {
      parts.push(el('div', { className: 'm-asset' },
        el('span', { className: 'kind', textContent: ASSET_LABELS[a.kind] || a.kind }),
        el('a', { href: a.url, target: '_blank', rel: 'noreferrer noopener', title: a.url, textContent: fileName(a.url) + (a.bytes ? ` · ${(a.bytes / 1024).toFixed(0)} KB` : '') }),
        el('button', { textContent: 'İndir', onclick: () => downloadUrl(a.url) })));
    }
  }

  if (m.limitations.length) parts.push(el('h3', { textContent: 'Sınırlamalar' }), el('ul', { className: 'lim' }, ...m.limitations.map((l) => el('li', { textContent: l }))));
  $('tab-motion').replaceChildren(...parts);
}

window.__katmanOpen = open;
load().catch((err) => showEmpty('Yükleme hatası: ' + err.message));
