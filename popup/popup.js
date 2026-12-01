import { listCaptures, deleteCapture, listClones, deleteClone } from '../lib/db.js';
import { CLONE_STEPS } from '../lib/clone-steps.js';

const DEFAULT_SETTINGS = { autoScroll: false, embedImages: true, crossOriginImages: false, recordVideo: true };
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter((k) => k != null));
  return e;
};

function showStatus(text, isError = false) {
  const s = $('status');
  s.hidden = !text;
  s.textContent = text || '';
  s.classList.toggle('error', isError);
}

function timeAgo(iso) {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return 'az önce';
  if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
  if (s < 86400) return `${Math.floor(s / 3600)} sa önce`;
  return new Date(iso).toLocaleDateString('tr-TR');
}

// ------------------------------------------------------------------ bu sayfa

let activeTab = null;

async function showPage() {
  [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const ok = /^(https?|file):/.test(activeTab?.url || '');
  let host = '';
  try { host = new URL(activeTab.url).host || activeTab.url; } catch {}
  $('page-title').textContent = activeTab?.title || 'Bu sekme';
  $('page-host').textContent = host;
  if (activeTab?.favIconUrl && /^https?:/.test(activeTab.favIconUrl)) {
    $('page-icon').src = activeTab.favIconUrl;
    $('page-icon').hidden = false;
  }
  if (!ok) {
    $('clone').disabled = true;
    $('clone-hint').textContent = 'Bu sayfa klonlanamaz: Chrome\'un kendi sayfalarına ve Web Mağazası\'na eklentiler erişemez. Bir web sitesini açıp tekrar deneyin.';
  }
}

// ------------------------------------------------------------------ klonlama

let timer = null;
let wasCloning = false;

function renderProgress(p) {
  const cloning = !!p;
  $('hero').hidden = cloning;
  $('progress').hidden = !cloning;
  clearInterval(timer);
  if (!cloning) return;
  wasCloning = true;
  const list = $('progress-steps');
  list.replaceChildren(
    ...CLONE_STEPS.map((label, i) => {
      const n = i + 1;
      const cls = n < p.step ? 'done' : n === p.step ? 'now' : '';
      return el('li', { className: cls }, el('span', { className: 'dot', textContent: n < p.step ? '✓' : '' }), el('span', { textContent: label }));
    }),
  );
  $('progress-bar').style.width = `${Math.round(((p.step - 0.5) / p.total) * 100)}%`;
  const tick = () => { $('progress-time').textContent = `${Math.round((Date.now() - p.startedAt) / 1000)} sn`; };
  tick();
  timer = setInterval(tick, 1000);
}

async function clone() {
  $('clone').disabled = true;
  showStatus('');
  renderProgress({ step: 1, total: CLONE_STEPS.length, startedAt: Date.now() });
  const res = await chrome.runtime.sendMessage({ type: 'katman:clone' });
  if (!res?.ok) {
    renderProgress(null);
    wasCloning = false;
    $('clone').disabled = false;
    showStatus(res?.error || 'Klonlama başlatılamadı.', true);
  }
}

chrome.storage.session.onChanged.addListener(async (changes) => {
  if (changes.cloneProgress) {
    const p = changes.cloneProgress.newValue;
    renderProgress(p || null);
    if (!p && wasCloning) {
      wasCloning = false;
      $('clone').disabled = false;
      const { lastError } = await chrome.storage.session.get('lastError');
      if (lastError && Date.now() - lastError.at < 5000) showStatus(`Klonlama başarısız: ${lastError.message.split('\n')[0]}`, true);
      else showStatus('Klon hazır; yeni sekmede açıldı.');
      renderClones();
    }
  }
  if (changes.lastError?.newValue && wasCloning) {
    renderProgress(null);
    wasCloning = false;
    $('clone').disabled = false;
    showStatus(`Klonlama başarısız: ${changes.lastError.newValue.message.split('\n')[0]}`, true);
  }
});

async function renderClones() {
  const items = await listClones(20).catch(() => []);
  const ul = $('clones');
  ul.replaceChildren();
  $('how').hidden = items.length > 0;
  if (!items.length) {
    ul.append(el('li', { className: 'empty', textContent: 'Henüz klon yok.' }));
    return;
  }
  for (const it of items) {
    const a = el('a', { href: chrome.runtime.getURL(`clone/clone.html?id=${it.id}`), target: '_blank' },
      el('span', { className: 'title', textContent: it.title || it.url }),
      el('span', { className: 'meta', textContent: `${(() => { try { return new URL(it.url).host; } catch { return it.url; } })()} · ${timeAgo(it.capturedAt)}` }));
    const score = it.score != null
      ? el('span', { className: `score ${it.score >= 90 ? 'good' : it.score >= 75 ? 'warn' : 'bad'}`, title: 'Orijinale benzerlik', textContent: `%${String(it.score).replace('.', ',')}` })
      : null;
    const del = el('button', { className: 'del', title: 'Sil', textContent: '✕' });
    del.addEventListener('click', async () => { await deleteClone(it.id); renderClones(); });
    ul.append(el('li', {}, a, score, del));
  }
}

// ------------------------------------------------------------------ gelişmiş araçlar (tasarım verisi, animasyon kaydı)

const ADV = ['full', 'selection', 'motion'];

async function loadSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  const s = { ...DEFAULT_SETTINGS, ...settings };
  for (const k of Object.keys(DEFAULT_SETTINGS)) $(k).checked = s[k];
  $('crossOriginImages').disabled = !s.embedImages;
}

async function saveSettings() {
  const settings = {};
  for (const k of Object.keys(DEFAULT_SETTINGS)) settings[k] = $(k).checked;
  $('crossOriginImages').disabled = !settings.embedImages;
  await chrome.storage.local.set({ settings });
}

async function capture(mode) {
  for (const id of ADV) $(id).disabled = true;
  showStatus(mode === 'selection' ? 'Sayfada bir öğeye tıklayın…' : 'Sayfa yakalanıyor…');
  const res = await chrome.runtime.sendMessage({ type: 'katman:capture', mode });
  if (!res?.ok) {
    showStatus(res?.error || 'Yakalama başlatılamadı.', true);
    for (const id of ADV) $(id).disabled = false;
    return;
  }
  setTimeout(() => window.close(), mode === 'selection' ? 0 : 400);
}

async function toggleMotion() {
  for (const id of ADV) $(id).disabled = true;
  const { recording } = await chrome.storage.session.get('recording');
  showStatus(recording ? 'Kayıt bitiriliyor…' : 'Animasyon kaydı hazırlanıyor…');
  const res = await chrome.runtime.sendMessage({ type: 'katman:motion' });
  if (!res?.ok) {
    showStatus(res?.error || 'Animasyon kaydı başlatılamadı.', true);
    for (const id of ADV) $(id).disabled = false;
    return;
  }
  window.close();
}

async function showRecording() {
  const { recording } = await chrome.storage.session.get('recording');
  if (!recording) return;
  $('advanced').open = true;
  $('motion').classList.add('recording');
  $('motion-label').textContent = 'Kaydı durdur';
  $('full').disabled = $('selection').disabled = $('clone').disabled = true;
  const s = Math.round((Date.now() - recording.startedAt) / 1000);
  showStatus(`Animasyon kaydı sürüyor (${s} sn). Sayfada fareyi gezdirin, kaydırın, öğelerin üzerine gelin.`);
}

async function renderRecent() {
  const items = await listCaptures(15);
  const ul = $('recent');
  ul.replaceChildren();
  if (!items.length) {
    ul.append(el('li', { className: 'empty', textContent: 'Henüz yakalama yok.' }));
    return;
  }
  for (const it of items) {
    const kind = { selection: 'Öğe', motion: 'Animasyon', full: 'Sayfa' }[it.mode] || 'Sayfa';
    const extra = it.mode === 'motion' && it.duration ? ` · ${(it.duration / 1000).toFixed(1)} sn${it.video ? ' + video' : ''}` : '';
    const a = el('a', { href: chrome.runtime.getURL(`viewer/viewer.html?id=${it.id}`), target: '_blank' },
      el('span', { className: 'title', textContent: it.title || it.url }),
      el('span', { className: 'meta', textContent: `${kind} · ${it.nodes} katman${extra} · ${timeAgo(it.capturedAt)}` }));
    const del = el('button', { className: 'del', title: 'Sil', textContent: '✕' });
    del.addEventListener('click', async () => { await deleteCapture(it.id); renderRecent(); });
    ul.append(el('li', {}, a, del));
  }
}

async function showShortcuts() {
  const cmds = await chrome.commands.getAll();
  for (const c of cmds) {
    const k = $({ 'capture-selection': 'kbd-selection', 'capture-full': 'kbd-full', 'capture-motion': 'kbd-motion', 'capture-clone': 'kbd-clone' }[c.name] || '');
    if (k) k.textContent = c.shortcut || '';
  }
}

// ------------------------------------------------------------------ başlangıç

$('clone').addEventListener('click', clone);
$('full').addEventListener('click', () => capture('full'));
$('selection').addEventListener('click', () => capture('selection'));
$('motion').addEventListener('click', toggleMotion);
for (const id of ['recordVideo', 'autoScroll', 'embedImages']) $(id).addEventListener('change', saveSettings);
$('crossOriginImages').addEventListener('change', async (e) => {
  if (e.target.checked) {
    // İzin isteği kullanıcı hareketi içinde yapılmalı.
    const granted = await chrome.permissions.request({ origins: ['<all_urls>'] });
    if (!granted) e.target.checked = false;
  }
  saveSettings();
});
$('advanced').addEventListener('toggle', () => { if ($('advanced').open) renderRecent(); });

await showPage();
loadSettings();
renderClones();
showShortcuts();
showRecording();
const { cloneProgress, lastError } = await chrome.storage.session.get(['cloneProgress', 'lastError']);
if (cloneProgress) {
  $('clone').disabled = true;
  renderProgress(cloneProgress);
} else if (lastError && Date.now() - lastError.at < 10 * 60 * 1000) {
  showStatus(`Son işlem başarısız: ${lastError.message.split('\n')[0]}`, true);
}
