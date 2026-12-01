// chrome.debugger (Chrome DevTools Protocol) için küçük bir sarmalayıcı.
// Klonlamada genişlik öykünmesi, tam sayfa ekran görüntüsü ve sayfanın önbelleğindeki
// dosyaları okumak için kullanılır. Yalnızca klonlama sürerken bağlanır.

const PROTOCOL = '1.3';

export async function attach(tabId) {
  const target = { tabId };
  try {
    await chrome.debugger.attach(target, PROTOCOL);
  } catch (err) {
    if (/already attached/i.test(err.message)) {
      throw new Error('Bu sekmeye başka bir hata ayıklayıcı (ör. açık DevTools) bağlı. DevTools\'u kapatıp tekrar deneyin.');
    }
    throw err;
  }
  const send = (method, params = {}) => chrome.debugger.sendCommand(target, method, params);
  return {
    tabId,
    send,
    async detach() {
      try { await chrome.debugger.detach(target); } catch {}
    },
    // Bir işlevi sayfada çalıştırır ve sonucunu (JSON olarak) döndürür.
    async run(fn, ...args) {
      const expression = `(${fn.toString()})(${args.map((a) => JSON.stringify(a)).join(',')})`;
      const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: false });
      if (res.exceptionDetails) {
        const d = res.exceptionDetails;
        throw new Error('Sayfa betiği hata verdi: ' + (d.exception?.description || d.text || 'bilinmeyen hata'));
      }
      return res.result?.value;
    },
  };
}

export const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Masaüstü / tablet / telefon için öykünülen pencere boyutu.
export function viewportFor(width) {
  if (width < 600) return { width, height: 844, mobile: true };
  if (width < 1024) return { width, height: 1024, mobile: true };
  return { width, height: 900, mobile: false };
}

export async function emulate(cdp, width) {
  const vp = viewportFor(width);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.mobile });
  return vp;
}

export async function clearEmulation(cdp) {
  try { await cdp.send('Emulation.clearDeviceMetricsOverride'); } catch {}
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Tam sayfa PNG. Sayfa maxHeight'tan uzunsa orada kesilir.
export async function fullPageShot(cdp, width, pageHeight, maxHeight = 12000) {
  const height = Math.max(1, Math.min(maxHeight, Math.ceil(pageHeight)));
  const { data } = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    fromSurface: true,
    clip: { x: 0, y: 0, width, height, scale: 1 },
  });
  return { blob: new Blob([b64ToBytes(data)], { type: 'image/png' }), width, height, cut: pageHeight > maxHeight };
}

// Sayfanın yüklediği dosyaların listesi: url -> { frameId, mime }.
export async function resourceIndex(cdp) {
  const map = new Map();
  try {
    const { frameTree } = await cdp.send('Page.getResourceTree');
    const walk = (node) => {
      map.set(node.frame.url, { frameId: node.frame.id, mime: node.frame.mimeType || 'text/html' });
      for (const r of node.resources || []) if (!map.has(r.url)) map.set(r.url, { frameId: node.frame.id, mime: r.mimeType || '' });
      for (const c of node.childFrames || []) walk(c);
    };
    walk(frameTree);
    map.mainFrame = frameTree.frame.id;
  } catch {}
  return map;
}

// Önce tarayıcının belleğindeki kopya (CORS'tan bağımsız, aynı baytlar) denenir.
export async function cachedContent(cdp, index, url) {
  const hit = index.get(url);
  if (!hit) return null;
  try {
    const { content, base64Encoded } = await cdp.send('Page.getResourceContent', { frameId: hit.frameId, url });
    return { bytes: base64Encoded ? b64ToBytes(content) : new TextEncoder().encode(content), mime: hit.mime };
  } catch {
    return null;
  }
}

// Sayfanın ağ bağlamında, CORS'a takılmadan indirir (deneysel CDP komutu).
export async function networkContent(cdp, index, url, maxBytes) {
  const frameId = index.mainFrame;
  if (!frameId) return null;
  try {
    const { resource } = await cdp.send('Network.loadNetworkResource', {
      frameId,
      url,
      options: { disableCache: false, includeCredentials: false },
    });
    if (!resource?.success || !resource.stream || (resource.httpStatusCode && resource.httpStatusCode >= 400)) return null;
    const chunks = [];
    let total = 0;
    for (;;) {
      const r = await cdp.send('IO.read', { handle: resource.stream, size: 1 << 20 });
      const bytes = r.base64Encoded ? b64ToBytes(r.data) : new TextEncoder().encode(r.data);
      chunks.push(bytes);
      total += bytes.length;
      if (total > maxBytes) { await cdp.send('IO.close', { handle: resource.stream }).catch(() => {}); return null; }
      if (r.eof) break;
    }
    await cdp.send('IO.close', { handle: resource.stream }).catch(() => {});
    const out = new Uint8Array(total);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return { bytes: out, mime: headerValue(resource.headers, 'content-type') };
  } catch {
    return null;
  }
}

function headerValue(headers, name) {
  if (!headers) return '';
  for (const [k, v] of Object.entries(headers)) if (k.toLowerCase() === name) return String(v);
  return '';
}
