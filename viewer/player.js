// Hareket kaydını, yeniden çizilen katmanlar üzerinde oynatır: izlenen her öğenin
// kayıttaki kutu merkezi ve doğrusal dönüşümü, düğümün statik konumuna göre
// translate()+matrix() olarak uygulanır. İmleç, görünüm alanı ve sekme videosu
// aynı dünya koordinatlarında üst üste bindirilir.
import { valueAt, stepAt, F } from './motion.js';

const I = [1, 0, 0, 1];
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const mul = (m, p) => [m[0] * p[0] + m[2] * p[1], m[1] * p[0] + m[3] * p[1]];
function inv(m) {
  const det = m[0] * m[3] - m[1] * m[2];
  if (Math.abs(det) < 1e-6) return I;
  return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det];
}

const TRAIL_MS = 700;
const CLICK_MS = 450;
const REPLAY_STYLES = ['clipPath', 'filter'];

export function createPlayer({ doc, idToEl, byId, abs, parentOf, world, onTime }) {
  const m = doc.motion;
  const items = [];
  const byNode = new Map();
  for (const tr of m.tracks) {
    const node = tr.nodeId && byId.get(tr.nodeId);
    const el = node && idToEl.get(node.id);
    if (!el || node === doc.root || !tr.samples?.length || byNode.has(node.id)) continue;
    const a = abs.get(node.id);
    const S = [a.x + node.width / 2, a.y + node.height / 2];
    let depth = 0;
    for (let p = parentOf.get(node.id); p; p = parentOf.get(p)) depth++;
    const item = { tr, el, node, S, M0: node.transform?.matrix || I, depth, anc: null, C: S, M: node.transform?.matrix || I, orig: {} };
    for (const k of ['transform', 'opacity', 'visibility', ...REPLAY_STYLES]) item.orig[k] = el.style[k];
    byNode.set(node.id, item);
    items.push(item);
  }
  for (const it of items) {
    for (let p = parentOf.get(it.node.id); p; p = parentOf.get(p)) {
      if (byNode.has(p)) {
        it.anc = byNode.get(p);
        break;
      }
    }
  }
  items.sort((a, b) => a.depth - b.depth);

  // --------------------------------------------------------- üst katmanlar
  const NS = 'http://www.w3.org/2000/svg';
  const overlay = document.createElement('div');
  overlay.className = 'm-overlay';
  const vp = Object.assign(document.createElement('div'), { className: 'm-vp' });
  const video = Object.assign(document.createElement('video'), { className: 'm-video', muted: true, playsInline: true, hidden: true });
  const svg = document.createElementNS(NS, 'svg');
  svg.classList.add('m-trail');
  svg.setAttribute('width', doc.root.width);
  svg.setAttribute('height', doc.root.height);
  const trail = document.createElementNS(NS, 'polyline');
  svg.append(trail);
  const cursor = Object.assign(document.createElement('div'), { className: 'm-cursor' });
  const ripple = Object.assign(document.createElement('div'), { className: 'm-ripple' });
  overlay.append(video, vp, svg, ripple, cursor);
  world.append(overlay);

  const vw = m.viewport?.width || doc.source.viewport.width;
  const vh = m.viewport?.height || doc.source.viewport.height;
  Object.assign(vp.style, { width: vw + 'px', height: vh + 'px' });
  Object.assign(video.style, { width: vw + 'px', height: vh + 'px' });

  const state = { t: 0, playing: false, speed: 1, last: 0, raf: 0, showCursor: true, showVideo: false, follow: true, stage: null, videoReady: false };
  const pointer = m.input.pointer || [];
  const scroll = m.input.scroll || [];
  const clicks = (m.input.buttons || []).filter((b) => b[1] === 'pointerdown');
  // Video, kaydın t=0 anından bu kadar ms önce başladı.
  const videoOffset = m.video ? m.t0Epoch - m.video.startedAtEpoch : 0;

  function scrollAt(t) {
    const s = valueAt(scroll, t);
    return s ? [s[1], s[2]] : [doc.source.scroll?.x || 0, doc.source.scroll?.y || 0];
  }

  function docPointer(t) {
    const p = valueAt(pointer, t);
    if (!p || p[1] === null || t < pointer[0][0]) return null;
    const s = scrollAt(t);
    return [p[1] + s[0], p[2] + s[1]];
  }

  function reset(it) {
    for (const [k, v] of Object.entries(it.orig)) it.el.style[k] = v;
  }

  function applyTracks(t) {
    const row = [];
    for (const it of items) {
      const p = it.anc;
      const rows = it.tr.samples;
      const v = t >= rows[0][0] ? valueAt(rows, t, row, F.hidden) : null;
      if (!v || v[F.hidden]) {
        // Örnek yoksa öğe atasıyla birlikte hareket eder; CSS bunu kendiliğinden yapar.
        if (!v) reset(it);
        else it.el.style.visibility = 'hidden';
        it.M = it.M0;
        it.C = p ? add(p.C, mul(p.M, sub(it.S, p.S))) : it.S;
        continue;
      }
      const C = [v[F.cx], v[F.cy]];
      const M = [v[F.a], v[F.b], v[F.c], v[F.d]];
      // Ata dönmüş/ölçeklenmişse, çocuğun öteleme farkı atanın yerel uzayına çevrilir.
      const L = p ? sub(mul(inv(p.M), sub(C, p.C)), sub(it.S, p.S)) : sub(C, it.S);
      it.el.style.transform = `translate(${L[0].toFixed(2)}px, ${L[1].toFixed(2)}px) matrix(${M.join(',')}, 0, 0)`;
      it.el.style.opacity = v[F.opacity];
      it.el.style.visibility = it.orig.visibility;
      for (const k of REPLAY_STYLES) {
        const s = it.tr.styles?.[k] && stepAt(it.tr.styles[k], t);
        if (s) it.el.style[k] = s[1] === 'none' ? '' : s[1];
      }
      it.C = C;
      it.M = M;
    }
  }

  function applyOverlays(t) {
    const s = scrollAt(t);
    vp.style.transform = video.style.transform = `translate(${s[0]}px, ${s[1]}px)`;
    const cur = state.showCursor && docPointer(t);
    cursor.hidden = ripple.hidden = !cur;
    svg.style.display = cur ? '' : 'none';
    if (cur) {
      cursor.style.transform = `translate(${cur[0]}px, ${cur[1]}px)`;
      const pts = [];
      for (let tt = Math.max(0, t - TRAIL_MS); tt <= t; tt += 16) {
        const q = docPointer(tt);
        if (q) pts.push(q[0].toFixed(1) + ',' + q[1].toFixed(1));
      }
      trail.setAttribute('points', pts.join(' '));
      const c = [...clicks].reverse().find((b) => b[0] <= t && t - b[0] < CLICK_MS);
      ripple.hidden = !c;
      if (c) {
        const k = (t - c[0]) / CLICK_MS;
        ripple.style.transform = `translate(${c[2] + s[0]}px, ${c[3] + s[1]}px) scale(${0.4 + k * 1.6})`;
        ripple.style.opacity = 1 - k;
      }
    }
    if (state.follow && state.stage) {
      const z = parseFloat(world.style.zoom) || 1;
      const st = state.stage;
      const top = (s[1] + 40) * z - (st.clientHeight - vh * z) / 2;
      if (Math.abs(st.scrollTop - top) > 2) st.scrollTop = top;
    }
  }

  function syncVideo(t, force) {
    if (!state.showVideo || !state.videoReady) return;
    const want = Math.max(0, (t + videoOffset) / 1000);
    if (force || Math.abs(video.currentTime - want) > 0.15) video.currentTime = want;
  }

  function seek(t) {
    state.t = Math.max(0, Math.min(m.duration, t));
    applyTracks(state.t);
    applyOverlays(state.t);
    syncVideo(state.t, !state.playing);
    onTime?.(state.t);
  }

  function tick(now) {
    if (!state.playing) return;
    const dt = (now - state.last) * state.speed;
    state.last = now;
    if (state.t + dt >= m.duration) {
      seek(m.duration);
      pause();
      return;
    }
    seek(state.t + dt);
    state.raf = requestAnimationFrame(tick);
  }

  function play() {
    if (state.playing) return;
    if (state.t >= m.duration) state.t = 0;
    state.playing = true;
    state.last = performance.now();
    if (state.showVideo && state.videoReady) {
      video.playbackRate = state.speed;
      syncVideo(state.t, true);
      video.play().catch(() => {});
    }
    state.raf = requestAnimationFrame(tick);
    onTime?.(state.t);
  }

  function pause() {
    state.playing = false;
    cancelAnimationFrame(state.raf);
    video.pause();
    onTime?.(state.t);
  }

  async function loadVideo(blob) {
    video.src = URL.createObjectURL(blob);
    await new Promise((resolve) => video.addEventListener('loadedmetadata', resolve, { once: true }));
    // MediaRecorder çıktısında süre bilgisi yoktur (Infinity); sona atlamak süreyi hesaplatır.
    if (!Number.isFinite(video.duration)) {
      await new Promise((resolve) => {
        video.addEventListener('durationchange', resolve, { once: true });
        video.currentTime = 1e9;
      });
      video.currentTime = 0;
    }
    state.videoReady = true;
  }

  return {
    duration: m.duration,
    tracked: items.length,
    seek,
    play,
    pause,
    toggle: () => (state.playing ? pause() : play()),
    isPlaying: () => state.playing,
    time: () => state.t,
    setSpeed(s) {
      state.speed = s;
      video.playbackRate = s;
    },
    setCursor(on) {
      state.showCursor = on;
      seek(state.t);
    },
    setFollow(on, stage) {
      state.follow = on;
      state.stage = stage;
      seek(state.t);
    },
    setVideo(on) {
      state.showVideo = on && state.videoReady;
      video.hidden = !state.showVideo;
      if (!state.showVideo) video.pause();
      else if (state.playing) {
        syncVideo(state.t, true);
        video.play().catch(() => {});
      } else syncVideo(state.t, true);
    },
    loadVideo,
    hasVideo: () => state.videoReady,
    destroy() {
      pause();
      for (const it of items) reset(it);
      if (video.src) URL.revokeObjectURL(video.src);
      overlay.remove();
    },
  };
}

// Zaman çizelgesi altındaki küçük grafik: fare x/y, kaydırma ve seçili öğenin birincil sinyali.
export function drawChart(canvas, motion, { selected, t } = {}) {
  const dpr = devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const css = getComputedStyle(canvas);
  const dur = motion.duration || 1;
  const x = (tt) => (tt / dur) * w;
  const line = (rows, col, color) => {
    const vals = rows.map((r) => r[col]).filter((v) => typeof v === 'number');
    if (vals.length < 2) return;
    const lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1e-6) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    let started = false;
    for (const r of rows) {
      if (typeof r[col] !== 'number') {
        started = false;
        continue;
      }
      const y = h - 3 - ((r[col] - lo) / (hi - lo)) * (h - 6);
      if (started) ctx.lineTo(x(r[0]), y);
      else ctx.moveTo(x(r[0]), y);
      started = true;
    }
    ctx.stroke();
  };
  line(motion.input.pointer || [], 1, css.getPropertyValue('--chart-px').trim() || '#7c5cff');
  line(motion.input.pointer || [], 2, css.getPropertyValue('--chart-py').trim() || '#b9a8ff');
  line(motion.input.scroll || [], 2, css.getPropertyValue('--chart-scroll').trim() || '#2f9e6b');
  if (selected?.samples) {
    const col = { x: F.cx, y: F.cy, opacity: F.opacity }[selected.signal] ?? F.cy;
    line(selected.samples, col, css.getPropertyValue('--chart-sel').trim() || '#e5484d');
  }
  ctx.fillStyle = css.getPropertyValue('--chart-click').trim() || '#f5a524';
  for (const b of motion.input.buttons || []) if (b[1] === 'pointerdown') ctx.fillRect(x(b[0]) - 1, 0, 2, h);
  if (t !== undefined) {
    ctx.fillStyle = css.getPropertyValue('--fg').trim() || '#000';
    ctx.fillRect(x(t) - 0.5, 0, 1, h);
  }
}
