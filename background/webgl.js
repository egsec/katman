// WebGL kaydedici: sayfadaki canlı çizimlerin (WebGL canvas'ları) nasıl çalıştığını yapay
// zekâ olmadan kaydeder; klon ZIP'inde capture/webgl/ altına yazılır ve Claude Code'a verilen
// prompt bunları kullanır.
//
//  1. Kanca (lib/webgl-hook.js) o an açık sayfaya CANLI bağlanır; sayfa yeniden yüklenmez. Böylece
//     kullanıcının girdiği durum (giriş ekranına tıklanmış, ses başlamış vb.) korunur. Var olan WebGL
//     bağlamları ve programlar bulunur, gölgelendirici kaynakları okunur.
//  2. Sahnenin JavaScript ile yüklediği dosyalar (3B modeller, dokular, çözücüler, glifler) indirilir;
//     .glb/.gltf modellerinin içeriği (mesh, malzeme, uzantılar) özetlenir.
//  3. Çizim yapan, görünür her WebGL canvas'ı için (en fazla 3) fare programla şu konumlara
//     götürülür: dışarıda, orta, sol, sağ, üst, alt. Her konumda 0,7 sn sonra canvas'ın
//     görüntüsü ve uniform değerleri alınır. Ayrıca bir hareketin ardından değerlerin nasıl
//     yerleştiği (yumuşatma) ve fare dururken zamanla değişenler ölçülür.
//  4. Uniform'ların fare konumuyla ilişkisi (doğrusal uydurma, r) ve zamanla değişim hızı
//     hesaplanır. 4×4 matrisler (ör. modelMatrix) dönüş açılarına, konuma ve ölçeğe çözülüp ayrıca
//     fareyle ilişkilendirilir. Gölgelendiriciler, dokular ve kareler dosyalara yazılır.

import { pause } from '../lib/cdp.js';
import { webglHook } from '../lib/webgl-hook.js';
import { autoScroll } from '../lib/clone-scripts.js';

export const WEBGL_POSITIONS = [
  { label: 'outside', name: 'dışarıda', fx: null, fy: null },
  { label: 'center', name: 'orta', fx: 0.5, fy: 0.5 },
  { label: 'left', name: 'sol', fx: 0.15, fy: 0.5 },
  { label: 'right', name: 'sağ', fx: 0.85, fy: 0.5 },
  { label: 'top', name: 'üst', fx: 0.5, fy: 0.15 },
  { label: 'bottom', name: 'alt', fx: 0.5, fy: 0.85 },
];
const MAX_CANVASES = 3;
const HOLD_MS = 700;

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function dataUrlToBlob(u) {
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(u || '');
  if (!m) return null;
  const bytes = m[2] ? b64ToBytes(m[3]) : new TextEncoder().encode(decodeURIComponent(m[3]));
  return new Blob([bytes], { type: m[1] || 'application/octet-stream' });
}

const pageEval = (cdp, expr) => cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }).then((r) => r.result?.value);

// Fareyi (a)'dan (b)'ye birkaç adımda götürür; hızla tepki veren efektler için ara noktalar da gönderilir.
async function moveMouse(cdp, from, to, steps = 10) {
  for (let i = 1; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const y = from.y + ((to.y - from.y) * i) / steps;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', pointerType: 'mouse' });
    await pause(16);
  }
  return to;
}

async function clipShot(cdp, rect) {
  // Clip belge koordinatlarında; görünür alanla kesiştirilir.
  const vp = await pageEval(cdp, `({ w: innerWidth, h: innerHeight, sx: scrollX, sy: scrollY })`);
  const x = Math.max(rect.x, vp.sx), y = Math.max(rect.y, vp.sy);
  const w = Math.min(rect.x + rect.w, vp.sx + vp.w) - x, h = Math.min(rect.y + rect.h, vp.sy + vp.h) - y;
  if (w < 4 || h < 4) return null;
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width: w, height: h, scale: 1 } });
  return new Blob([b64ToBytes(data)], { type: 'image/png' });
}

// ------------------------------------------------------------------ analiz

function linearFit(xs, ys) {
  const n = xs.length;
  if (n < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxx += (xs[i] - mx) ** 2; sxy += (xs[i] - mx) * (ys[i] - my); syy += (ys[i] - my) ** 2; }
  if (sxx === 0 || syy === 0) return null;
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx, r: sxy / Math.sqrt(sxx * syy) };
}

const fmt = (x) => (Math.abs(x) >= 100 ? x.toFixed(1) : Math.abs(x) >= 1 ? x.toFixed(3) : x.toPrecision(3));

// Her uniform bileşeninin fare konumuyla (canvas içinde 0..1) ilişkisi.
function mouseRelations(samples) {
  // samples: [{ fx, fy, mx, my, values }]  (yalnızca canvas içi konumlar)
  const out = [];
  if (samples.length < 3) return out;
  const keys = new Set(samples.flatMap((s) => Object.keys(s.values)));
  for (const key of keys) {
    const rows = samples.filter((s) => s.values[key]);
    if (rows.length < 3) continue;
    const len = Math.max(...rows.map((s) => s.values[key].length));
    if (len > 4) continue; // matrisler ayrı ele alınır
    for (let c = 0; c < len; c++) {
      const ys = rows.map((s) => s.values[key][c]);
      if (ys.some((v) => typeof v !== 'number')) continue;
      if (Math.max(...ys) - Math.min(...ys) < 1e-6) continue;
      const fx = linearFit(rows.map((s) => s.fx), ys);
      const fy = linearFit(rows.map((s) => s.fy), ys);
      const best = [fx && { axis: 'x', ...fx }, fy && { axis: 'y', ...fy }].filter(Boolean).sort((a, b) => Math.abs(b.r) - Math.abs(a.r))[0];
      if (!best || Math.abs(best.r) < 0.8) {
        out.push({ uniform: key, component: c, axis: null, note: 'fareyle değişiyor ama tek bir eksene doğrusal bağlı değil', values: ys });
        continue;
      }
      // Değer = slope * (fare konumu, canvas'a göre 0..1) + intercept
      out.push({ uniform: key, component: c, axis: best.axis, slope: best.slope, intercept: best.intercept, r: best.r, values: ys });
    }
  }
  return out;
}

// 4×4 matrisi (sütun öncelikli, Three.js/WebGL düzeni) Three.js'nin XYZ sırasıyla Euler açılarına
// (derece), konuma ve ölçeğe çözer.
function decompose(te) {
  const len = (a, b, c) => Math.hypot(a, b, c) || 1;
  const sx = len(te[0], te[1], te[2]), sy = len(te[4], te[5], te[6]), sz = len(te[8], te[9], te[10]);
  const m11 = te[0] / sx, m12 = te[4] / sy, m13 = te[8] / sz;
  const m22 = te[5] / sy, m23 = te[9] / sz, m32 = te[6] / sy, m33 = te[10] / sz;
  const y = Math.asin(Math.max(-1, Math.min(1, m13)));
  let x, z;
  if (Math.abs(m13) < 0.9999999) { x = Math.atan2(-m23, m33); z = Math.atan2(-m12, m11); } else { x = Math.atan2(m32, m22); z = 0; }
  const deg = (r) => (r * 180) / Math.PI;
  return { rotX: deg(x), rotY: deg(y), rotZ: deg(z), x: te[12], y: te[13], z: te[14], scaleX: sx, scaleY: sy, scaleZ: sz };
}

const PART_NAMES = { rotX: 'X ekseninde dönüş (°)', rotY: 'Y ekseninde dönüş (°)', rotZ: 'Z ekseninde dönüş (°)', x: 'x konumu', y: 'y konumu', z: 'z konumu', scaleX: 'x ölçeği', scaleY: 'y ölçeği', scaleZ: 'z ölçeği' };

// Matris uniform'ları (ör. Three.js modelMatrix): fareyle değişiyorsa nesne dönüyor/eğiliyor/kayıyor.
// Her matris açılara, konuma ve ölçeğe çözülür; değişen her parça fare x/y'ye doğrusal uydurulur.
function matrixRelations(samples) {
  const out = [];
  const inside = samples.filter((s) => s.fx != null);
  const keys = new Set(samples.flatMap((s) => Object.keys(s.values)));
  for (const key of keys) {
    const rows = inside.filter((s) => s.values[key]?.length === 16);
    if (rows.length < 3) continue;
    const first = rows[0].values[key];
    if (!rows.some((s) => s.values[key].some((v, i) => Math.abs(v - first[i]) > 1e-4))) continue;
    const parts = rows.map((s) => decompose(s.values[key]));
    const relations = [];
    for (const part of Object.keys(PART_NAMES)) {
      let ys = parts.map((d) => d[part]);
      // Açılar ±180°'de atlar (179° ile -179° aslında 2° farktır): ilk değere göre süreklileştir.
      if (part.startsWith('rot')) ys = ys.map((v) => v - 360 * Math.round((v - ys[0]) / 360));
      const range = Math.max(...ys) - Math.min(...ys);
      if (range < (part.startsWith('rot') ? 0.2 : 1e-3)) continue;
      const fx = linearFit(rows.map((s) => s.fx), ys);
      const fy = linearFit(rows.map((s) => s.fy), ys);
      const best = [fx && { axis: 'x', ...fx }, fy && { axis: 'y', ...fy }].filter(Boolean).sort((a, b) => Math.abs(b.r) - Math.abs(a.r))[0];
      relations.push({ part, name: PART_NAMES[part], min: Math.min(...ys), max: Math.max(...ys), ...(best && Math.abs(best.r) >= 0.8 ? { axis: best.axis, slope: best.slope, intercept: best.intercept, r: best.r } : {}) });
    }
    out.push({ uniform: key, relations, values: rows.map((s, i) => ({ at: s.label, ...parts[i] })) });
  }
  // Aynı nesneye ait (modelMatrix, modelViewMatrix, normalMatrix…) tekrarlar: en açıklayıcısı modelMatrix.
  return out.sort((a, b) => (/modelMatrix$/.test(b.uniform) ? 1 : 0) - (/modelMatrix$/.test(a.uniform) ? 1 : 0));
}

// .glb (ikili glTF) dosyasının JSON bölümünden özet: mesh, malzeme, doku, uzantılar.
async function gltfSummary(blob, isGlb) {
  try {
    let json;
    if (isGlb) {
      const buf = new DataView(await blob.slice(0, 20).arrayBuffer());
      if (buf.getUint32(0, true) !== 0x46546c67) return null; // 'glTF'
      const len = buf.getUint32(12, true);
      json = JSON.parse(new TextDecoder().decode(await blob.slice(20, 20 + len).arrayBuffer()));
    } else {
      json = JSON.parse(await blob.text());
    }
    return {
      meshes: (json.meshes || []).map((m) => m.name || '(adsız)').slice(0, 20),
      materials: (json.materials || []).map((m) => m.name || '(adsız)').slice(0, 20),
      textures: (json.images || []).map((i) => i.uri || i.name || i.mimeType || 'gömülü').slice(0, 20),
      animations: (json.animations || []).map((a) => a.name || '(adsız)').slice(0, 20),
      extensions: json.extensionsUsed || [],
      draco: (json.extensionsUsed || []).includes('KHR_draco_mesh_compression'),
      meshopt: (json.extensionsUsed || []).includes('EXT_meshopt_compression'),
      ktx2: (json.extensionsUsed || []).includes('KHR_texture_basisu'),
    };
  } catch {
    return null;
  }
}

// Sahnenin JavaScript ile yüklediği (sayfanın HTML/CSS'inde olmayan) dosyalar.
const SCENE_EXT = /\.(glb|gltf|bin|drc|obj|fbx|usdz|hdr|exr|ktx2|basis|png|jpe?g|webp|avif|gif|svg|json|wasm|riv|lottie|mp3|ogg|wav|m4a|mp4|webm|woff2?|ttf|otf|fnt)$/i;
function sceneKind(url) {
  const ext = (url.split('?')[0].match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
  if (['glb', 'gltf', 'obj', 'fbx', 'usdz', 'drc'].includes(ext)) return '3B model';
  if (ext === 'bin') return 'ikili veri (glTF tamponu, glif vb.)';
  if (['hdr', 'exr'].includes(ext)) return 'ortam haritası (HDR)';
  if (['ktx2', 'basis'].includes(ext)) return 'sıkıştırılmış doku';
  if (ext === 'wasm') return /draco/i.test(url) ? 'Draco çözücüsü (wasm)' : /basis|ktx/i.test(url) ? 'Basis/KTX2 çözücüsü (wasm)' : 'WebAssembly';
  if (['mp3', 'ogg', 'wav', 'm4a'].includes(ext)) return 'ses';
  if (['mp4', 'webm'].includes(ext)) return 'video';
  if (ext === 'json') return 'JSON (glif, sahne, animasyon verisi)';
  if (['riv', 'lottie'].includes(ext)) return 'animasyon dosyası';
  if (['woff', 'woff2', 'ttf', 'otf', 'fnt'].includes(ext)) return 'font';
  return 'görsel / doku';
}

// Fare dururken zamanla değişen uniform'lar (ör. uTime): saniyedeki değişim.
function timeRelations(series) {
  const out = [];
  if (series.length < 2) return out;
  const a = series[0], b = series[series.length - 1];
  const dt = (b.t - a.t) / 1000;
  if (dt <= 0) return out;
  for (const key of Object.keys(b.values)) {
    const va = a.values[key], vb = b.values[key];
    if (!va || !vb || va.length > 4) continue;
    for (let c = 0; c < vb.length; c++) {
      if (typeof vb[c] !== 'number' || typeof va[c] !== 'number' || Math.abs(vb[c] - va[c]) < 1e-6) continue;
      out.push({ uniform: key, component: c, perSecond: (vb[c] - va[c]) / dt });
    }
  }
  return out;
}

// Bir hareketin ardından değerin hedefe yerleşmesi: %90'a ne zaman ulaştı, kare başına yumuşatma katsayısı.
function settleRelations(series, finalValues) {
  const out = [];
  if (series.length < 3) return out;
  for (const key of Object.keys(finalValues)) {
    const target = finalValues[key];
    if (!target || target.length > 4) continue;
    for (let c = 0; c < target.length; c++) {
      const start = series[0].values[key]?.[c];
      if (typeof start !== 'number' || typeof target[c] !== 'number') continue;
      const span = target[c] - start;
      if (Math.abs(span) < 1e-6) continue;
      const hit = series.find((s) => typeof s.values[key]?.[c] === 'number' && Math.abs(target[c] - s.values[key][c]) <= Math.abs(span) * 0.1);
      const t90 = hit ? hit.t - series[0].t : null;
      // 60 fps'de lerp: kalan * (1 - k)^n ; %10'a n karede iniyorsa k = 1 - 0.1^(1/n)
      const frames = t90 ? Math.max(1, Math.round(t90 / (1000 / 60))) : null;
      out.push({ uniform: key, component: c, t90ms: t90, lerpPerFrame60: frames ? 1 - 0.1 ** (1 / frames) : null, immediate: t90 != null && t90 <= 50 });
    }
  }
  return out;
}

function threePrelude(src) {
  return /#define SHADER_NAME|uniform mat4 modelViewMatrix;|#define SHADER_TYPE/.test(src || '');
}

// ------------------------------------------------------------------ kayıt

export async function recordWebGL(cdp, { width, asset, fileBlob, known }) {
  const notes = [];
  const files = [];
  // Genişlik değişince bazı siteler canvas'ı kaldırıp yeniden kurar (ör. telefonda WebGL'i kapatıp
  // masaüstünde geri açar); canvas'ın gelmesi biraz beklenir.
  const countCanvases = () => cdp.run(() => {
    const walk = (root) => root.querySelectorAll('canvas').length + Array.from(root.querySelectorAll('*')).filter((e) => e.shadowRoot).reduce((n, e) => n + walk(e.shadowRoot), 0);
    return walk(document);
  }).catch(() => 0);
  let hasCanvas = 0;
  for (const end = Date.now() + 4000; Date.now() < end; await pause(250)) if ((hasCanvas = await countCanvases())) break;
  if (!hasCanvas) return null;
  await pause(800);

  let dump = null;
  const interactions = [];
  try {
    // Canlı bağlan: sayfa yeniden yüklenmez, kullanıcının girdiği durum korunur.
    await pageEval(cdp, `(${webglHook})(); window.__katmanGL.adopt()`);
    // Program geçişlerini ve çizimleri görmek için biraz bekle; tembel başlayan sahneler için kaydır.
    await pause(1200);
    await cdp.run(autoScroll, 3000).catch(() => {});
    await pageEval(cdp, `window.__katmanGL.adopt()`);
    await pause(800);

    const canvases = ((await pageEval(cdp, `window.__katmanGL ? window.__katmanGL.canvases() : []`)) || [])
      .filter((c) => c.connected && c.rect && c.rect.w * c.rect.h >= 2500 && c.draws > 0)
      .sort((a, b) => b.rect.w * b.rect.h - a.rect.w * a.rect.h)
      .slice(0, MAX_CANVASES);
    if (!canvases.length) notes.push('Sayfada canvas var ama çizim yapan görünür bir WebGL canvas\'ı bulunamadı (2D canvas, gizli ya da başka kökenden bir iframe içinde olabilir).');

    let mouse = { x: 2, y: 2 };
    for (const [ci, c] of canvases.entries()) {
      const rect = await pageEval(cdp, `window.__katmanGL.scrollTo(${c.id})`);
      if (!rect) continue;
      await pause(500);
      const vp = await pageEval(cdp, `({ w: innerWidth, h: innerHeight, sy: scrollY })`);
      const vr = { x: Math.max(0, rect.vx), y: Math.max(0, rect.vy), w: Math.min(rect.w, vp.w), h: Math.min(rect.h, vp.h) };
      const at = (p) => (p.fx == null
        ? { x: vr.x + vr.w + 40 < vp.w ? vr.x + vr.w + 40 : 2, y: vr.y + vr.h + 40 < vp.h ? vr.y + vr.h + 40 : 2 }
        : { x: Math.round(vr.x + vr.w * p.fx), y: Math.round(vr.y + vr.h * p.fy) });
      const samples = [];
      let settle = null;
      for (const p of WEBGL_POSITIONS) {
        const target = at(p);
        const before = await pageEval(cdp, `window.__katmanGL.snapshot()`);
        mouse = await moveMouse(cdp, mouse, target);
        // "sağ" konumunda yerleşme eğrisi de ölçülür.
        if (p.label === 'right') {
          const series = [before];
          let prev = 0;
          for (const d of [60, 120, 200, 320, 480, 700]) {
            await pause(d - prev);
            prev = d;
            series.push(await pageEval(cdp, `window.__katmanGL.snapshot()`));
          }
          settle = { series };
        } else {
          await pause(HOLD_MS);
        }
        const snap = await pageEval(cdp, `window.__katmanGL.snapshot()`);
        const shotRect = await pageEval(cdp, `window.__katmanGL.rect(${c.id})`);
        const shot = shotRect ? await clipShot(cdp, shotRect) : null;
        const file = shot ? `capture/webgl/interaction/canvas-${ci + 1}-${p.label}.png` : null;
        if (shot) files.push({ path: file, data: shot });
        samples.push({ label: p.label, name: p.name, fx: p.fx, fy: p.fy, mx: target.x, my: target.y, t: snap.t, values: snap.values, file });
      }
      // Fare dışarıdayken zamanla değişenler (ör. uTime) ve kendiliğinden hareket eden kareler.
      mouse = await moveMouse(cdp, mouse, at(WEBGL_POSITIONS[0]));
      await pause(400);
      const timeSeries = [];
      for (let i = 0; i < 3; i++) {
        timeSeries.push(await pageEval(cdp, `window.__katmanGL.snapshot()`));
        const r = await pageEval(cdp, `window.__katmanGL.rect(${c.id})`);
        const shot = r ? await clipShot(cdp, r) : null;
        if (shot) files.push({ path: `capture/webgl/interaction/canvas-${ci + 1}-time-${i}.png`, data: shot });
        if (i < 2) await pause(500);
      }
      const inside = samples.filter((s) => s.fx != null);
      const settled = settle ? samples.find((s) => s.label === 'right')?.values || {} : {};
      // Fare ve zaman etkilerini ayır: farenin bir eksenine bağlı bileşen "zamanla değişen" sayılmaz
      // (fare dururken hâlâ hedefe yerleşiyor olabilir); zamanla düzenli artan bileşen de "fareye tepki" sayılmaz.
      const comp = (u) => `${u.uniform}#${u.component}`;
      const mouseRel = mouseRelations(inside);
      const timeRel = timeRelations(timeSeries);
      const mouseAxis = new Set(mouseRel.filter((m) => m.axis).map(comp));
      const timeOnly = new Set(timeRel.filter((t) => !mouseAxis.has(comp(t)) && Math.abs(t.perSecond) > 0.05).map(comp));
      interactions.push({
        canvas: c.id,
        index: ci + 1,
        rect: c.rect,
        viewportRect: vr,
        scrollY: vp.sy,
        samples,
        mouse: mouseRel.filter((m) => !timeOnly.has(comp(m))),
        matrices: matrixRelations(samples),
        time: timeRel.filter((t) => timeOnly.has(comp(t))),
        settle: settle ? settleRelations(settle.series, settled).filter((x) => mouseAxis.has(comp(x))) : [],
      });
    }

    dump = await pageEval(cdp, `window.__katmanGL ? (window.__katmanGL.stop(), window.__katmanGL.dump()) : null`);
  } finally {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1, button: 'none' }).catch(() => {});
    await cdp.run(() => scrollTo(0, 0)).catch(() => {});
  }
  if (!dump) return { notes: [...notes, 'WebGL kancası sayfada çalışmadı.'], canvases: [], programs: [], textures: [], interactions, files };

  // Gölgelendiriciler: aynı kaynağı paylaşan programlar tek dosyaya yazılır.
  const shaderFiles = new Map();
  const programs = dump.programs.map((p) => {
    const out = { id: p.id, ctx: p.ctx, draws: p.draws, uniforms: p.uniforms, attributes: p.attributes, threePrelude: threePrelude(p.vs) || threePrelude(p.fs) };
    for (const [kind, src] of [['vert', p.vs], ['frag', p.fs]]) {
      if (!src) continue;
      if (!shaderFiles.has(src)) {
        const path = `capture/webgl/shaders/program-${p.id}.${kind}`;
        shaderFiles.set(src, path);
        files.push({ path, data: src });
      }
      out[kind] = shaderFiles.get(src);
    }
    return out;
  }).sort((a, b) => b.draws - a.draws);

  // Dokular: canvas/bitmap kopyaları PNG olarak, görseller assets/ içine indirilir.
  const textures = [];
  for (const [i, t] of dump.textures.entries()) {
    const out = { ...t };
    delete out.dataUrl;
    if (t.dataUrl) {
      const blob = dataUrlToBlob(t.dataUrl);
      if (blob) {
        out.file = `capture/webgl/textures/texture-${i + 1}.png`;
        files.push({ path: out.file, data: blob });
      }
    }
    if ((t.kind === 'image' || t.kind === 'video') && t.src && asset) {
      const name = await asset(t.src, t.kind === 'video' ? 'media' : 'image').catch(() => null);
      if (name) out.asset = `assets/${name}`;
    }
    textures.push(out);
  }

  // Sahne dosyaları: sayfanın ağdan yüklediği, 3B sahneye ait olabilecek dosyalar.
  const sceneFiles = [];
  const entries = (await pageEval(cdp, `performance.getEntriesByType('resource').map((e) => ({ url: e.name, type: e.initiatorType, bytes: e.transferSize || e.encodedBodySize || 0 }))`).catch(() => [])) || [];
  const seen = new Set();
  for (const e of entries) {
    const url = String(e.url).split('#')[0];
    if (!/^https?:/i.test(url) || seen.has(url) || !SCENE_EXT.test(url.split('?')[0])) continue;
    if (!['fetch', 'xmlhttprequest', 'other', 'img', 'audio', 'video', 'link'].includes(e.type)) continue;
    // Klonun HTML/CSS'inde zaten olan dosyalar sahne dosyası sayılmaz.
    if (known?.has(url)) continue;
    seen.add(url);
    const kind = sceneKind(url);
    const item = { url, kind, initiator: e.type, bytes: e.bytes };
    // Sesler büyük olabilir; yalnızca listelenir (10 MB'tan küçükse indirilir).
    if (asset && !(kind === 'ses' && e.bytes > 10 * 1024 * 1024)) {
      const name = await asset(url, kind === 'ses' || kind === 'video' ? 'media' : 'scene').catch(() => null);
      if (name) {
        item.asset = `assets/${name}`;
        if (kind === '3B model' && fileBlob) {
          const blob = fileBlob(name);
          if (blob) item.gltf = await gltfSummary(blob, /\.glb(\?|$)/i.test(url));
        }
      }
    }
    sceneFiles.push(item);
  }
  if (sceneFiles.some((f) => f.gltf?.draco || /draco/i.test(f.url))) notes.push('3B model Draco ile sıkıştırılmış: Three.js\'te GLTFLoader ile birlikte DRACOLoader gerekir (çözücü dosyaları sahne dosyalarında ya da three/examples/jsm/libs/draco/ altında).');

  // Zaman çizelgesi: yalnızca değişmiş uniform'lar (ilk değeri sabit olanlar ayrı listelenir).
  const changing = {}, constant = {};
  for (const [key, arr] of Object.entries(dump.timeline)) {
    if (arr.length > 1) changing[key] = arr;
    else constant[key] = arr[0]?.v;
  }

  if (programs.some((p) => p.threePrelude)) notes.push('Gölgelendiricilerin bir kısmı Three.js\'nin eklediği ön ekle (#define, yerleşik uniform\'lar) başlıyor; Three.js ShaderMaterial bunu kendisi ekler.');
  if (dump.canvases.some((c) => c.offscreen)) notes.push('OffscreenCanvas (büyük olasılıkla bir worker içinde) kullanılıyor; worker içindeki WebGL çağrıları bu kayda girmez.');

  return {
    mode: 'live',
    libraries: dump.libraries,
    canvases: dump.canvases,
    sceneFiles,
    programs,
    textures,
    uniforms: { changing, constant },
    interactions,
    positions: WEBGL_POSITIONS,
    notes,
    files,
  };
}

// ------------------------------------------------------------------ özet (capture/webgl/README.md)

export function webglReadme(w, nearestHeading) {
  if (!w) return '';
  const L = [];
  L.push('# Canlı çizimler (WebGL)', '');
  L.push('Bu sayfadaki bazı öğeler JavaScript ve WebGL ile tarayıcıda canlı çiziliyor; dondurulmuş `index.html` bunları yalnızca sabit görüntü olarak gösterir. Bu klasör, Katman\'ın sayfayı izleyerek kaydettiklerini içerir (yapay zekâ kullanılmadı):', '');
  L.push('- `shaders/`: gölgelendiricilerin GLSL kaynakları (`.vert` köşe, `.frag` piksel).');
  L.push('- `textures/`: canvas veya bitmap\'ten yüklenen dokuların kopyaları. Görsel dosyalardan yüklenenler `assets/` içinde.');
  L.push('- `interaction/`: fare farklı konumlardayken canvas\'ın görüntüsü (`canvas-<n>-<konum>.png`) ve fare dururken zamanla alınan kareler (`canvas-<n>-time-<i>.png`).');
  L.push('- `webgl.json`: hepsinin ayrıntısı. Uniform değerleri, zaman çizelgesi ve ölçülen ilişkiler burada.', '');
  if (w.libraries?.length) L.push(`**Algılanan kütüphaneler:** ${w.libraries.join(', ')}`, '');
  for (const it of w.interactions) {
    const c = w.canvases.find((x) => x.id === it.canvas) || {};
    L.push(`## Canvas ${it.index}`, '');
    L.push(`- 1440px genişlikte konum: x=${it.rect.x}, y=${it.rect.y}, ${it.rect.w}×${it.rect.h} CSS px${nearestHeading ? nearestHeading(it.rect) : ''}`);
    L.push(`- Bağlam: ${c.type || 'webgl'}${c.attrs ? ` (alpha=${c.attrs.alpha}, antialias=${c.attrs.antialias}, premultipliedAlpha=${c.attrs.premultipliedAlpha})` : ''}; çizim tamponu ${c.size?.w}×${c.size?.h}`);
    if (c.css) L.push(`- CSS: position=${c.css.position}, z-index=${c.css.zIndex}, pointer-events=${c.css.pointerEvents}${c.css.mixBlendMode !== 'normal' ? `, mix-blend-mode=${c.css.mixBlendMode}` : ''}`);
    if (c.elId || c.cls) L.push(`- Öğe: \`<canvas${c.elId ? ` id="${c.elId}"` : ''}${c.cls ? ` class="${c.cls}"` : ''}>\``);
    const progs = w.programs.filter((p) => p.ctx === it.canvas);
    if (progs.length) {
      L.push('', 'Programlar (en çok çizenden):', '');
      for (const p of progs.slice(0, 8)) L.push(`- program ${p.id}: \`${p.vert || '—'}\` + \`${p.frag || '—'}\`, ${p.draws} çizim, uniform'lar: ${p.uniforms.map((u) => `\`${u.name}\``).slice(0, 14).join(', ') || '—'}${p.threePrelude ? ' (Three.js ön eki var)' : ''}`);
    }
    L.push('', 'Fare konumları ve görüntüler:', '');
    for (const s of it.samples) L.push(`- ${s.name}${s.fx != null ? ` (canvas'ın %${Math.round(s.fx * 100)}, %${Math.round(s.fy * 100)} noktası)` : ''}: ${s.file ? `\`${s.file}\`` : 'görüntü alınamadı'}`);
    L.push('');
    const name = (u) => `\`${u.uniform.split(':').slice(1).join(':')}\`${u.component != null ? `[${u.component}]` : ''} (program ${u.uniform.split(':')[0]})`;
    if (it.mouse.length) {
      L.push('**Fareye tepki** (fare konumu canvas\'a göre 0..1; değer = eğim × konum + sabit):', '');
      for (const m of it.mouse.slice(0, 20)) {
        if (m.axis) L.push(`- ${name(m)} ≈ ${fmt(m.slope)} × fare ${m.axis} ${m.intercept >= 0 ? '+' : '−'} ${fmt(Math.abs(m.intercept))} (r=${m.r.toFixed(2)})`);
        else L.push(`- ${name(m)}: ${m.note}; değerler (orta, sol, sağ, üst, alt): ${m.values.map(fmt).join(', ')}`);
      }
      L.push('');
    }
    if (it.matrices.length) {
      L.push('**Fareyle hareket eden nesneler** (matrisler dönüş/konum/ölçeğe çözüldü; fare konumu canvas\'a göre 0..1):', '');
      // Aynı programda modelMatrix varsa modelViewMatrix/normalMatrix tekrarıdır; yalnızca biri yazılır.
      const keys = new Set(it.matrices.map((m) => m.uniform));
      const shown = it.matrices.filter((m) => {
        const [prog, uname] = [m.uniform.split(':')[0], m.uniform.split(':').slice(1).join(':')];
        return !(/^(modelViewMatrix|normalMatrix)$/.test(uname) && keys.has(`${prog}:modelMatrix`));
      });
      for (const m of shown.slice(0, 8)) {
        const linear = m.relations.filter((r) => r.axis);
        const other = m.relations.filter((r) => !r.axis);
        const rels = linear.map((r) => `${r.name} ≈ ${fmt(r.slope)} × fare ${r.axis} ${r.intercept >= 0 ? '+' : '−'} ${fmt(Math.abs(r.intercept))} (r=${r.r.toFixed(2)}; ${fmt(r.min)} … ${fmt(r.max)})`);
        if (other.length) rels.push(`${other.map((r) => r.name.replace(/ \(°\)$/, '')).join(', ')} fareyle doğrusal olmayan biçimde değişiyor (birden çok nesne aynı programı paylaşıyor olabilir; değerler webgl.json'da)`);
        L.push(`- ${name(m)}: ${rels.length ? rels.join('; ') : 'küçük değişim'}`);
      }
      L.push('');
    }
    if (it.settle.length) {
      L.push('**Yumuşatma** (fare sağa gidince değerin hedefe %90 yaklaşma süresi):', '');
      for (const s of it.settle.slice(0, 12)) L.push(`- ${name(s)}: ${s.immediate ? 'anında' : s.t90ms != null ? `${s.t90ms} ms (60 fps'de kare başına ≈ ${s.lerpPerFrame60.toFixed(3)} lerp)` : '0,7 sn içinde yerleşmedi'}`);
      L.push('');
    }
    if (it.time.length) {
      L.push('**Zamanla değişenler** (fare dururken):', '');
      for (const t of it.time.slice(0, 12)) L.push(`- ${name(t)}: saniyede ${fmt(t.perSecond)}`);
      L.push('');
    }
    if (!it.mouse.length && !it.matrices.length && !it.time.length) L.push('Ölçülen uniform\'larda fareye ya da zamana bağlı bir değişim görülmedi. Efekt CSS ya da başka bir öğe üzerinden çalışıyor olabilir.', '');
  }
  if (w.sceneFiles?.length) {
    L.push('## Sahnenin yüklediği dosyalar', '');
    L.push('Sayfanın JavaScript\'i bunları ağdan yükledi (HTML/CSS\'te yoklar). İndirilenler `assets/` içinde:', '');
    for (const f of w.sceneFiles.slice(0, 60)) {
      let line = `- ${f.kind}: ${f.asset ? `\`${f.asset}\`` : `${f.url} (indirilmedi)`}`;
      if (f.gltf) {
        const g = f.gltf;
        const bits = [];
        if (g.meshes.length) bits.push(`mesh'ler: ${g.meshes.join(', ')}`);
        if (g.materials.length) bits.push(`malzemeler: ${g.materials.join(', ')}`);
        if (g.animations.length) bits.push(`animasyonlar: ${g.animations.join(', ')}`);
        if (g.extensions.length) bits.push(`uzantılar: ${g.extensions.join(', ')}`);
        if (bits.length) line += ` (${bits.join('; ')})`;
      }
      L.push(line);
    }
    L.push('');
  }
  if (w.textures.length) {
    L.push('## Dokular', '');
    for (const t of w.textures.slice(0, 30)) L.push(`- ${t.kind} ${t.w || '?'}×${t.h || '?'}${t.program ? ` (program ${t.program})` : ''}: ${t.file ? `\`${t.file}\`` : t.asset ? `\`${t.asset}\`` : t.src || '—'}`);
    L.push('');
  }
  if (w.notes.length) {
    L.push('## Notlar', '');
    for (const n of w.notes) L.push(`- ${n}`);
    L.push('');
  }
  L.push('## Sınırlar', '');
  L.push('- Kaydedici açık sayfaya canlı bağlanır (yeniden yüklemez). Bağlanmadan önce yüklenmiş dokular yalnızca “Sahnenin yüklediği dosyalar” üzerinden gelir; betikle oluşturulup bir kez yüklenen dokular (ör. canvas\'a yazılmış metin) kaydedilemeyebilir.');
  L.push('- Kaydedilenler WebGL\'e giden çağrılardır. Değerleri hesaplayan JavaScript (fizik, yumuşatma, kaydırma bağlantısı) kaydedilmez, ölçümlerden çıkarılır.');
  L.push('- Doğrusal ilişkiler 5 fare konumundan uydurulur; doğrusal olmayan tepkiler yaklaşıktır.');
  L.push('- Bir worker içindeki OffscreenCanvas ve başka kökenden iframe\'ler kayda girmez.');
  L.push('');
  return L.join('\n');
}
