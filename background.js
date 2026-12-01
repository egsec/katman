import { saveCapture, deleteMedia } from './lib/db.js';
import { mainProbe } from './content/main-probe.js';
import { cloneTab, compareClone } from './background/clone.js';

const DEFAULT_SETTINGS = { autoScroll: false, embedImages: true, crossOriginImages: false, recordVideo: true };
const MAX_REMOTE_ASSET_BYTES = 5 * 1024 * 1024;
const MAX_MOTION_MS = 60_000;
const OFFSCREEN_URL = 'offscreen/offscreen.html';

// requestId -> { tabId, screenshot }
const pending = new Map();
// Aynı kaydı HUD + kısayol ile iki kez durdurmayı önler.
const stopping = new Set();

async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...DEFAULT_SETTINGS, ...settings };
}

function setBadge(tabId, text, color = '#7c5cff') {
  chrome.action.setBadgeBackgroundColor({ color, tabId });
  chrome.action.setBadgeText({ text, tabId });
}

async function reportError(tabId, message) {
  if (tabId) setBadge(tabId, '!', '#e5484d');
  await chrome.storage.session.set({ lastError: { message, at: Date.now() } });
}

function assertCapturable(tab) {
  if (!tab?.id || !/^(https?|file):/.test(tab.url || '')) {
    throw new Error('Bu sayfa yakalanamaz. Chrome iç sayfalarına ve Web Mağazası\'na eklenti erişemez.');
  }
}

// Hareket kaydı servis çalışanı uykuya dalsa da sürebilsin diye durum oturum deposunda tutulur.
async function getRecording() {
  const { recording } = await chrome.storage.session.get('recording');
  return recording || null;
}

async function startCapture(tab, mode) {
  assertCapturable(tab);
  if ((await getRecording())?.tabId === tab.id) throw new Error('Bu sekmede hareket kaydı sürüyor; önce kaydı durdurun.');
  const settings = await getSettings();
  const requestId = crypto.randomUUID();
  let screenshot = null;
  if (mode === 'full') {
    // Görüntüleyicide aslıyla karşılaştırmak için anlık görünümün görüntüsü.
    try {
      screenshot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 70 });
    } catch {}
  }
  pending.set(requestId, { tabId: tab.id, screenshot });
  await chrome.storage.session.remove('lastError');
  setBadge(tab.id, mode === 'selection' ? 'SEÇ' : '…');
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content/capture.js'] });
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (opts) => window.__katman.start(opts),
    args: [{ mode, requestId, autoScroll: settings.autoScroll, embedImages: settings.embedImages }],
  });
  if (!result?.ok) {
    pending.delete(requestId);
    throw new Error(result?.error || 'Yakalama başlatılamadı.');
  }
}

async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(bin)}`;
}

// İçerik betiği aynı kökenli görselleri gömer. Başka alan adındaki görseller ancak
// kullanıcı isteğe bağlı <all_urls> iznini verdiyse buradan indirilir.
async function embedRemoteAssets(doc, settings) {
  if (!settings.embedImages || !settings.crossOriginImages) return;
  if (!(await chrome.permissions.contains({ origins: ['<all_urls>'] }))) return;
  await Promise.all(
    Object.values(doc.assets.images).map(async (a) => {
      if (a.embedded || !/^https?:/.test(a.url)) return;
      try {
        const res = await fetch(a.url, { credentials: 'omit' });
        if (!res.ok) return;
        const blob = await res.blob();
        if (blob.size > MAX_REMOTE_ASSET_BYTES) return;
        a.dataUrl = await blobToDataUrl(blob);
        a.mimeType = blob.type;
        a.bytes = blob.size;
        a.embedded = true;
      } catch {}
    }),
  );
}

async function saveAndOpen(id, doc, tabId, tabIndex) {
  const settings = await getSettings();
  await embedRemoteAssets(doc, settings);
  await saveCapture({
    id,
    capturedAt: doc.source.capturedAt,
    url: doc.source.url,
    title: doc.source.title,
    mode: doc.source.mode,
    nodes: doc.stats.nodes,
    size: { width: doc.root.width, height: doc.root.height },
    ...(doc.motion ? { duration: doc.motion.duration, video: !!doc.motion.video } : {}),
    doc,
  });
  if (tabId) setBadge(tabId, '');
  await chrome.tabs.create({ url: chrome.runtime.getURL(`viewer/viewer.html?id=${id}`), index: (tabIndex ?? 0) + 1 });
}

async function finishCapture(requestId, doc, sender) {
  const job = pending.get(requestId) || { tabId: sender.tab?.id, screenshot: null };
  pending.delete(requestId);
  if (job.screenshot) doc.source.viewportScreenshot = job.screenshot;
  await saveAndOpen(requestId, doc, job.tabId, sender.tab?.index);
}

// ------------------------------------------------------------ sekme videosu

async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return;
  await chrome.offscreen.createDocument({
    url: OFFSCREEN_URL,
    reasons: ['USER_MEDIA'],
    justification: 'Hareket kaydı sırasında sekmenin videosunu (canvas, WebGL, Rive animasyonları) kaydetmek için.',
  });
}

function sendOffscreen(type, data) {
  return chrome.runtime.sendMessage({ target: 'offscreen', type, ...data });
}

async function startVideo(tab, requestId) {
  // Kullanıcı eklentiyi bu sekmede çağırdığı için (popup/kısayol) akış kimliği alınabilir.
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
  await ensureOffscreen();
  const [{ result: vp }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio }),
  });
  const res = await sendOffscreen('katman:video-start', {
    streamId,
    id: requestId,
    width: Math.round(vp.w * vp.dpr),
    height: Math.round(vp.h * vp.dpr),
  });
  if (!res?.ok) throw new Error(res?.error || 'Video kaydı başlatılamadı.');
}

async function stopVideo(requestId, { discard = false } = {}) {
  if (!(await chrome.offscreen.hasDocument())) return null;
  const res = await sendOffscreen(discard ? 'katman:video-abort' : 'katman:video-stop', { id: requestId }).catch(() => null);
  await chrome.offscreen.closeDocument().catch(() => {});
  return res?.ok ? res.video : null;
}

// ------------------------------------------------------------ hareket kaydı

async function startMotion(tab) {
  assertCapturable(tab);
  const settings = await getSettings();
  const requestId = crypto.randomUUID();
  let screenshot = null;
  try {
    screenshot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 70 });
  } catch {}
  await chrome.storage.session.remove('lastError');
  setBadge(tab.id, '…', '#e5484d');
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content/capture.js', 'content/motion.js'] });
  // gsap, ScrollTrigger, lenis gibi nesneler yalnızca sayfanın kendi dünyasından görünür.
  let probe = null;
  try {
    [{ result: probe }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: mainProbe, args: [{ action: 'start' }] });
  } catch {}
  let video = false;
  let videoError = null;
  if (settings.recordVideo) {
    try {
      await startVideo(tab, requestId);
      video = true;
    } catch (err) {
      videoError = err.message;
    }
  }
  await chrome.storage.session.set({ recording: { tabId: tab.id, requestId, video, videoError, screenshot, startedAt: Date.now() } });
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (opts) => window.__katman.motion.start(opts),
    args: [{ requestId, probe, embedImages: settings.embedImages, maxDuration: MAX_MOTION_MS }],
  });
  if (!result?.ok) {
    await abortMotion();
    throw new Error(result?.error || 'Hareket kaydı başlatılamadı.');
  }
}

async function stopMotion() {
  const rec = await getRecording();
  if (!rec) throw new Error('Süren bir hareket kaydı yok.');
  if (stopping.has(rec.requestId)) return;
  stopping.add(rec.requestId);
  try {
    setBadge(rec.tabId, '…', '#e5484d');
    let probe = null;
    try {
      [{ result: probe }] = await chrome.scripting.executeScript({ target: { tabId: rec.tabId }, world: 'MAIN', func: mainProbe, args: [{ action: 'stop' }] });
    } catch {}
    const [video, [{ result }]] = await Promise.all([
      rec.video ? stopVideo(rec.requestId) : null,
      chrome.scripting.executeScript({ target: { tabId: rec.tabId }, func: (p) => window.__katman.motion.stop(p), args: [probe] }),
    ]);
    await chrome.storage.session.remove('recording');
    if (!result?.ok) {
      if (video) await deleteMedia(rec.requestId);
      throw new Error(result?.error || 'Hareket kaydı sonlandırılamadı.');
    }
    const doc = result.doc;
    if (video) doc.motion.video = video;
    else if (rec.videoError) doc.motion.limitations.push('Sekme videosu kaydedilemedi: ' + rec.videoError);
    if (rec.screenshot) doc.source.viewportScreenshot = rec.screenshot;
    const tab = await chrome.tabs.get(rec.tabId).catch(() => null);
    await saveAndOpen(rec.requestId, doc, rec.tabId, tab?.index);
  } catch (err) {
    setBadge(rec.tabId, '!', '#e5484d');
    throw err;
  } finally {
    stopping.delete(rec.requestId);
  }
}

// Sayfa gezinip içerik betiği yok olduysa ya da sekme kapandıysa kaydı bırak.
async function abortMotion(message) {
  const rec = await getRecording();
  if (!rec) return;
  await chrome.storage.session.remove('recording');
  if (rec.video) {
    await stopVideo(rec.requestId, { discard: true });
    await deleteMedia(rec.requestId).catch(() => {});
  }
  chrome.action.setBadgeText({ text: '', tabId: rec.tabId }).catch(() => {});
  if (message) await reportError(null, message);
}

async function toggleMotion(tab) {
  if (await getRecording()) return stopMotion();
  return startMotion(tab);
}

// ------------------------------------------------------------------ klonlama

// Aynı sekmede iki klonlama aynı anda çalışmasın.
const cloning = new Set();

async function startClone(tab) {
  assertCapturable(tab);
  if ((await getRecording())?.tabId === tab.id) throw new Error('Bu sekmede hareket kaydı sürüyor; önce kaydı durdurun.');
  if (cloning.has(tab.id)) throw new Error('Bu sekme zaten klonlanıyor.');
  cloning.add(tab.id);
  await chrome.storage.session.remove('lastError');
  try {
    return await cloneTab(tab, { setBadge, version: chrome.runtime.getManifest().version });
  } catch (err) {
    setBadge(tab.id, '!', '#e5484d');
    // İlerleme kaydı silinmeden önce yazılır ki açık popup hatayı görsün.
    await chrome.storage.session.set({ lastError: { message: err.message, at: Date.now() } });
    throw err;
  } finally {
    cloning.delete(tab.id);
    await chrome.storage.session.remove('cloneProgress');
  }
}

// ------------------------------------------------------------------ mesajlar

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.target === 'offscreen') return;
  if (msg?.type === 'katman:capture' || msg?.type === 'katman:motion') {
    // Açılır pencereden gelir; hedef etkin sekmedir.
    chrome.tabs
      .query({ active: true, currentWindow: true })
      .then(([tab]) => (msg.type === 'katman:motion' ? toggleMotion(tab) : startCapture(tab, msg.mode)))
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
  if (msg?.type === 'katman:clone') {
    // Popup hemen kapanabilsin diye klonlama yanıtı beklemeden başlar; hata rozet + lastError ile bildirilir.
    chrome.tabs
      .query({ active: true, currentWindow: true })
      .then(([tab]) => {
        assertCapturable(tab);
        sendResponse({ ok: true });
        return startClone(tab);
      })
      .catch((err) => {
        sendResponse({ ok: false, error: err.message });
        reportError(null, err.message);
      });
    return true;
  }
  if (msg?.type === 'katman:clone-compare') {
    compareClone(msg.id, { windowId: sender.tab?.windowId, index: (sender.tab?.index ?? 0) + 1 })
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err.message }))
      .finally(() => sender.tab?.id && chrome.tabs.update(sender.tab.id, { active: true }).catch(() => {}));
    return true;
  }
  if (msg?.type === 'katman:result') {
    finishCapture(msg.requestId, msg.doc, sender).catch((err) => reportError(sender.tab?.id, err.message));
  } else if (msg?.type === 'katman:error') {
    pending.delete(msg.requestId);
    reportError(sender.tab?.id, msg.error);
  } else if (msg?.type === 'katman:cancelled') {
    pending.delete(msg.requestId);
    if (sender.tab?.id) setBadge(sender.tab.id, '');
  } else if (msg?.type === 'katman:motion-started') {
    if (sender.tab?.id) setBadge(sender.tab.id, 'REC', '#e5484d');
  } else if (msg?.type === 'katman:motion-stop-request') {
    stopMotion().catch((err) => reportError(sender.tab?.id, err.message));
  }
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'capture-clone') {
    startClone(tab).catch((err) => reportError(tab?.id, err.message));
    return;
  }
  if (command === 'capture-motion') {
    toggleMotion(tab).catch((err) => reportError(tab?.id, err.message));
    return;
  }
  const mode = command === 'capture-selection' ? 'selection' : 'full';
  startCapture(tab, mode).catch((err) => reportError(tab?.id, err.message));
});

chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== 'complete') return;
  const rec = await getRecording();
  if (rec?.tabId !== tabId) return;
  // SPA geçişlerinde içerik betiği yaşar; gerçek bir gezintide yok olur.
  const alive = await chrome.scripting
    .executeScript({ target: { tabId }, func: () => !!window.__katman?.motion?.isRecording() })
    .then(([r]) => r?.result)
    .catch(() => false);
  if (!alive) abortMotion('Sayfa yeniden yüklendi; hareket kaydı iptal edildi.');
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  if ((await getRecording())?.tabId === tabId) abortMotion();
});
