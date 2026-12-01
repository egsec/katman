// Katman hareket kaydı. capture.js'ten sonra (izole dünyada) enjekte edilir.
// Kayıt başında sayfanın katman anlık görüntüsünü alır; ardından kullanıcı sayfada
// gezinirken fare/kaydırma girdilerini ve hareket eden öğelerin konum, dönüşüm ve
// opaklığını zaman çizelgesi olarak kaydeder. Sonuç, belgenin `motion` alanıdır
// (katman.motion/1).
(() => {
  const K = window.__katman;
  if (!K || K.motion) return;

  const MOTION_SCHEMA = 'katman.motion/1';
  const MAX_TRACKS = 1500;
  const SAMPLE_MS = 1000 / 30;
  const POINTER_MS = 8;
  const ANIM_POLL_MS = 200;
  const MAX_KEYFRAMES_CSS = 20000;
  const TRACK_FIELDS = ['t', 'cx', 'cy', 'w', 'h', 'a', 'b', 'c', 'd', 'opacity', 'hidden'];
  const STYLE_PROPS = ['clipPath', 'filter', 'backgroundColor', 'color'];
  const ASSET_KINDS = [
    [/\.riv(\?|#|$)/i, 'rive'],
    [/\.(glb|gltf)(\?|#|$)/i, '3d-model'],
    [/\.(hdr|exr)(\?|#|$)/i, 'hdr'],
    [/\.(ktx2|basis)(\?|#|$)/i, 'texture'],
    [/\.drc(\?|#|$)/i, 'draco'],
    [/\.lottie(\?|#|$)|lottie[^/?#]*\.json(\?|#|$)/i, 'lottie'],
    [/\.splinecode(\?|#|$)/i, 'spline'],
    [/\.(glsl|vert|frag|vs|fs)(\?|#|$)/i, 'shader'],
    [/\.(mp4|webm|mov|m3u8|mpd)(\?|#|$)/i, 'video'],
    [/\.wasm(\?|#|$)/i, 'wasm'],
    [/\.(woff2?|ttf|otf)(\?|#|$)/i, 'font'],
  ];

  let rec = null;

  const r2 = (n) => Math.round(n * 100) / 100;
  const r4 = (n) => Math.round(n * 1e4) / 1e4;

  // main-probe.js'teki cssPath ile aynı biçim; iki dünya bu yollarla eşleşir.
  function cssPath(el) {
    if (!(el instanceof Element) || !el.isConnected) return null;
    const parts = [];
    for (let e = el; e; e = e.parentElement) {
      if (e === document.documentElement) {
        parts.unshift('html');
        break;
      }
      if (e.id && document.querySelectorAll('#' + CSS.escape(e.id)).length === 1) {
        parts.unshift('#' + CSS.escape(e.id));
        break;
      }
      const p = e.parentElement;
      if (!p) return null;
      parts.unshift(`${CSS.escape(e.localName)}:nth-child(${Array.prototype.indexOf.call(p.children, e) + 1})`);
    }
    return parts.join('>');
  }

  function resolvePath(path) {
    if (!path || path === 'window' || path === 'nesne') return null;
    try {
      return document.querySelector(path);
    } catch {
      return null;
    }
  }

  function label(el) {
    const tag = el.localName;
    const aria = el.getAttribute('aria-label');
    if (aria) return `${tag} "${aria.slice(0, 40)}"`;
    if (el.id) return `${tag}#${el.id}`;
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
    return cls ? `${tag}.${cls}` : tag;
  }

  // Hesaplanmış transform'un doğrusal kısmı (a, b, c, d). Öteleme ayrıca, kutu
  // merkezinden ölçülür; böylece top/left, sticky ve pin hareketleri de yakalanır.
  function linear(transform) {
    if (!transform || transform === 'none') return [1, 0, 0, 1];
    const m = transform.match(/^matrix(3d)?\(([^)]+)\)$/);
    if (!m) return [1, 0, 0, 1];
    const v = m[2].split(',').map(Number);
    return m[1] ? [v[0], v[1], v[4], v[5]] : v.slice(0, 4);
  }

  function nodeIdFor(el) {
    for (let e = el; e && rec; e = e.parentElement) {
      const id = rec.nodeIdOf(e);
      if (id) return id;
    }
    return null;
  }

  function targetRef(el) {
    if (!(el instanceof Element)) return null;
    return { nodeId: rec.nodeIdOf(el) || nodeIdFor(el), path: cssPath(el), name: label(el) };
  }

  // ------------------------------------------------------------- öğe izleri

  function track(el, reason) {
    if (!rec || !(el instanceof Element) || el === document.documentElement) return;
    const t = rec.tracks.get(el);
    if (t) {
      t.reasons.add(reason);
      return;
    }
    if (el.closest('[id^="__katman-"]') || /^(head|script|style|link|meta|title|noscript|template)$/.test(el.localName)) return;
    if (rec.tracks.size >= MAX_TRACKS) {
      rec.overflow.add(el);
      return;
    }
    const tr = { el, cs: getComputedStyle(el), id: 't' + (rec.tracks.size + 1), nodeId: rec.nodeIdOf(el) || null, reasons: new Set([reason]), samples: [], last: null, styles: {}, lastStyles: {} };
    rec.tracks.set(el, tr);
    if (rec.t0 !== null) sampleTrack(tr, performance.now() - rec.t0);
  }

  function changed(a, b) {
    if (!a) return true;
    for (let i = 1; i < b.length; i++) {
      const eps = i <= 4 ? 0.3 : 1e-3;
      if (Math.abs(a[i] - b[i]) > eps) return true;
    }
    return false;
  }

  function sampleTrack(tr, t) {
    const el = tr.el;
    let row;
    if (!el.isConnected) {
      row = [r2(t), 0, 0, 0, 0, 1, 0, 0, 1, 0, 1];
    } else {
      const r = el.getBoundingClientRect();
      const cs = tr.cs;
      const [a, b, c, d] = linear(cs.transform);
      const hidden = (r.width === 0 && r.height === 0) || cs.visibility === 'hidden' ? 1 : 0;
      row = [r2(t), r2(r.left + r.width / 2 + scrollX), r2(r.top + r.height / 2 + scrollY), r2(r.width), r2(r.height), r4(a), r4(b), r4(c), r4(d), r4(parseFloat(cs.opacity) || 0), hidden];
      for (const p of STYLE_PROPS) {
        const v = cs[p];
        if (v !== tr.lastStyles[p]) {
          (tr.styles[p] ||= []).push([r2(t), v]);
          tr.lastStyles[p] = v;
        }
      }
    }
    if (changed(tr.last, row)) {
      tr.samples.push(row);
      tr.last = row;
    }
  }

  function scanInitialCandidates() {
    if (document.body && getComputedStyle(document.body).transform !== 'none') track(document.body, 'transform');
    for (const el of document.querySelectorAll('body *')) {
      if (rec.tracks.size >= MAX_TRACKS) break;
      if (!el.getClientRects().length) continue;
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed' || cs.position === 'sticky') track(el, cs.position);
      else if (cs.transform !== 'none') track(el, 'transform');
      else if (cs.animationName !== 'none') track(el, 'css-animation');
      else if (/transform|opacity|top|left|translate|scale|rotate/.test(cs.willChange)) track(el, 'will-change');
    }
  }

  // ------------------------------------------------------- CSS/WAAPI animasyonları

  function timelineKind(a) {
    if (typeof ViewTimeline !== 'undefined' && a.timeline instanceof ViewTimeline) return 'view';
    if (typeof ScrollTimeline !== 'undefined' && a.timeline instanceof ScrollTimeline) return 'scroll';
    return 'document';
  }

  function describeAnimation(a, t) {
    const eff = a.effect;
    const target = eff?.target || null;
    const kind = typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation ? 'css-animation' : typeof CSSTransition !== 'undefined' && a instanceof CSSTransition ? 'css-transition' : 'waapi';
    const name = kind === 'css-animation' ? a.animationName : kind === 'css-transition' ? a.transitionProperty : a.id || null;
    const timing = { ...(eff?.getTiming?.() || {}) };
    for (const k of Object.keys(timing)) if (timing[k] === Infinity) timing[k] = 'infinite';
    let keyframes = [];
    try {
      keyframes = eff.getKeyframes().map((kf) => {
        const o = {};
        for (const [k, v] of Object.entries(kf)) if (v !== null && v !== undefined && k !== 'computedOffset') o[k] = typeof v === 'number' ? r4(v) : v;
        return o;
      });
    } catch {}
    return {
      kind,
      name,
      target: targetRef(target),
      pseudo: eff?.pseudoElement || null,
      timeline: timelineKind(a),
      timing,
      keyframes,
      playState: a.playState,
      playbackRate: a.playbackRate,
      first: r2(t),
      count: 1,
      times: [r2(t)],
    };
  }

  function pollAnimations(t) {
    let list;
    try {
      list = document.getAnimations();
    } catch {
      return;
    }
    for (const a of list) {
      if (rec.seenAnims.has(a)) continue;
      rec.seenAnims.add(a);
      const target = a.effect?.target;
      if (target?.getRootNode?.().host?.id?.startsWith('__katman-')) continue;
      const kind = typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation ? 'css-animation' : typeof CSSTransition !== 'undefined' && a instanceof CSSTransition ? 'css-transition' : 'waapi';
      const name = a.animationName || a.transitionProperty || a.id || '';
      // Aynı öğede tekrar tekrar başlayan geçişler (ör. her hover) tek kayıtta sayılır.
      const key = `${kind}|${name}|${target ? cssPath(target) : ''}|${a.effect?.pseudoElement || ''}`;
      const seen = rec.anims.get(key);
      if (seen) {
        seen.count++;
        if (seen.times.length < 20) seen.times.push(r2(t));
        continue;
      }
      rec.anims.set(key, describeAnimation(a, t));
      if (target instanceof Element) track(target, kind);
    }
  }

  function keyframesCss(names) {
    const out = {};
    let total = 0;
    const visit = (rules) => {
      for (const rule of rules) {
        if (total > MAX_KEYFRAMES_CSS) return;
        if (rule instanceof CSSKeyframesRule && names.has(rule.name) && !out[rule.name]) {
          out[rule.name] = rule.cssText;
          total += rule.cssText.length;
        } else if (rule.cssRules) visit(rule.cssRules);
      }
    };
    for (const sheet of document.styleSheets) {
      try {
        visit(sheet.cssRules);
      } catch {} // başka alan adından gelen stil sayfası; getKeyframes() yine de değerleri verir
    }
    return out;
  }

  // ------------------------------------------------------------ canvas ve dosyalar

  function canvases() {
    return [...document.querySelectorAll('canvas')].slice(0, 100).map((c) => {
      const r = c.getBoundingClientRect();
      const attrs = {};
      for (const at of c.attributes) if (at.name !== 'style') attrs[at.name] = at.value.slice(0, 200);
      // Webflow tarzı kurulumlarda Rive/WebGL yapılandırması üst öğelerin özniteliklerindedir.
      const config = {};
      for (let e = c.parentElement, depth = 0; e && depth < 4; e = e.parentElement, depth++) {
        for (const at of e.attributes) if (/rive|lottie|spline|three|webgl|(^|-)gl($|-)/i.test(at.name)) config[at.name] ??= at.value.slice(0, 200);
      }
      const hay = JSON.stringify([attrs, config, c.className]).toLowerCase();
      const kind = /rive/.test(hay) ? 'rive' : /lottie/.test(hay) ? 'lottie' : /spline/.test(hay) ? 'spline' : /webgl|three|(^|[\s"-])gl([\s"-]|$)/.test(hay) ? 'webgl' : null;
      return { ...targetRef(c), kind, cssSize: { width: r2(r.width), height: r2(r.height) }, pixelSize: { width: c.width, height: c.height }, attrs, config };
    });
  }

  function assetKind(url) {
    for (const [re, kind] of ASSET_KINDS) if (re.test(url)) return kind;
    return null;
  }

  function collectAssets() {
    const found = new Map();
    const add = (raw, source, extra = {}) => {
      let url;
      try {
        url = new URL(raw, location.href).href;
      } catch {
        return;
      }
      if (!/^https?:/.test(url) || found.has(url)) return;
      const kind = extra.kind || assetKind(url);
      if (!kind) return;
      found.set(url, { url, kind, source, ...extra });
    };
    for (const e of [...performance.getEntriesByType('resource'), ...rec.resources]) add(e.name, 'ağ', e.encodedBodySize ? { bytes: e.encodedBodySize } : {});
    for (const v of document.querySelectorAll('video, video source, audio')) if (v.currentSrc || v.src) add(v.currentSrc || v.src, 'dom', { kind: 'video' });
    const SKIP = /^(style|class|d|points|transform|viewbox|path)$/i;
    for (const el of document.querySelectorAll('*')) {
      for (const at of el.attributes) {
        if (SKIP.test(at.name) || at.value.length > 2000 || !/[./]/.test(at.value)) continue;
        if (assetKind(at.value)) add(at.value, 'dom');
      }
    }
    for (const s of document.scripts) if (s.src) add(s.src, 'dom', { kind: 'script' });
    for (const l of document.querySelectorAll('link[rel~="stylesheet"][href]')) add(l.href, 'dom', { kind: 'css' });
    return [...found.values()];
  }

  // ------------------------------------------------------------------ girdiler

  function attachInputs() {
    const inp = rec.input;
    const t = (e) => r2(e.timeStamp - rec.t0);
    let lastPointer = -Infinity;
    let lastHover = undefined;
    const on = (type, fn) => {
      addEventListener(type, fn, { capture: true, passive: true });
      rec.cleanups.push(() => removeEventListener(type, fn, { capture: true, passive: true }));
    };
    on('pointermove', (e) => {
      if (e.timeStamp - lastPointer < POINTER_MS) return;
      lastPointer = e.timeStamp;
      inp.pointer.push([t(e), r2(e.clientX), r2(e.clientY)]);
    });
    for (const type of ['pointerdown', 'pointerup', 'click']) {
      on(type, (e) => inp.buttons.push([t(e), type, r2(e.clientX), r2(e.clientY), nodeIdFor(e.target)]));
    }
    on('wheel', (e) => {
      const last = inp.wheel[inp.wheel.length - 1];
      if (last && t(e) - last[0] < 30) {
        last[1] = r2(last[1] + e.deltaX);
        last[2] = r2(last[2] + e.deltaY);
      } else inp.wheel.push([t(e), r2(e.deltaX), r2(e.deltaY)]);
    });
    on('pointerover', (e) => {
      const id = nodeIdFor(e.target);
      if (id !== lastHover) inp.hover.push([t(e), (lastHover = id)]);
    });
    on('pointerout', (e) => {
      if (!e.relatedTarget) {
        inp.hover.push([t(e), (lastHover = null)]);
        inp.pointer.push([t(e), null, null]);
      }
    });
  }

  // ---------------------------------------------------------------------- HUD

  function createHud() {
    const host = document.createElement('div');
    host.id = '__katman-hud';
    host.style.cssText = 'all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647;';
    const shadow = host.attachShadow({ mode: 'closed' });
    shadow.innerHTML = `
      <style>
        .b{display:flex;align-items:center;gap:8px;font:500 12px/1 system-ui,sans-serif;color:#fff;background:rgba(20,20,28,.88);padding:5px 5px 5px 10px;border-radius:999px;box-shadow:0 4px 16px rgba(0,0,0,.25);user-select:none}
        .dot{width:8px;height:8px;border-radius:50%;background:#f5a524}
        .on .dot{background:#e5484d}
        .t{font-variant-numeric:tabular-nums;min-width:40px}
        button{font:inherit;color:#fff;background:#e5484d;border:0;border-radius:999px;padding:6px 10px;cursor:pointer}
        button:hover{filter:brightness(1.1)}
      </style>
      <div class="b"><span class="dot"></span><span class="t">Hazırlanıyor…</span><button title="Alt+Shift+M">■ Durdur</button></div>`;
    const box = shadow.querySelector('.b');
    const time = shadow.querySelector('.t');
    shadow.querySelector('button').addEventListener('click', (e) => {
      e.stopPropagation();
      requestStop();
    });
    document.documentElement.appendChild(host);
    let shown = -1;
    return {
      recording() {
        box.classList.add('on');
      },
      tick(ms) {
        const s = Math.floor(ms / 1000);
        if (s === shown) return;
        shown = s;
        time.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      },
      stopping() {
        time.textContent = 'Bitiriliyor…';
      },
      remove: () => host.remove(),
    };
  }

  function requestStop() {
    if (!rec || rec.stopRequested) return;
    rec.stopRequested = true;
    rec.hud.stopping();
    chrome.runtime.sendMessage({ type: 'katman:motion-stop-request', requestId: rec.requestId });
  }

  // --------------------------------------------------------------- kayıt döngüsü

  function frame(now) {
    if (!rec || rec.t0 === null) return;
    rec.raf = requestAnimationFrame(frame);
    const t = now - rec.t0;
    if (t - rec.lastSampleT < SAMPLE_MS - 2) return;
    rec.lastSampleT = t;
    sampleScroll(t);
    for (const tr of rec.tracks.values()) sampleTrack(tr, t);
    rec.hud.tick(t);
    if (t > rec.maxDuration) requestStop();
  }

  function sampleScroll(t) {
    const last = rec.input.scroll[rec.input.scroll.length - 1];
    if (!last || last[1] !== r2(scrollX) || last[2] !== r2(scrollY)) rec.input.scroll.push([r2(t), r2(scrollX), r2(scrollY)]);
  }

  // Anlık görüntü gezintisinin hemen ardından, aynı karede çağrılır.
  function begin() {
    rec.t0 = performance.now();
    rec.t0Epoch = performance.timeOrigin + rec.t0;
    scanInitialCandidates();
    for (const a of rec.probe?.gsap?.animations || []) for (const p of a.targets || []) track(resolvePath(p), 'gsap');
    for (const tg of rec.probe?.gsap?.targets || []) track(resolvePath(tg.path), 'gsap');
    pollAnimations(0);
    sampleScroll(0);
    for (const tr of rec.tracks.values()) sampleTrack(tr, 0);
    attachInputs();
    rec.mo = new MutationObserver((list) => {
      for (const m of list) if (m.target.nodeType === 1) track(m.target, 'mutation:' + m.attributeName);
    });
    rec.mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    try {
      performance.setResourceTimingBufferSize(Math.max(2000, performance.getEntriesByType('resource').length + 500));
      rec.po = new PerformanceObserver((l) => {
        for (const e of l.getEntries()) rec.resources.push({ name: e.name, encodedBodySize: e.encodedBodySize });
      });
      rec.po.observe({ type: 'resource', buffered: false });
    } catch {}
    rec.poll = setInterval(() => pollAnimations(performance.now() - rec.t0), ANIM_POLL_MS);
    rec.raf = requestAnimationFrame(frame);
  }

  async function start(opts) {
    if (rec) return { ok: false, error: 'Bu sekmede zaten bir hareket kaydı sürüyor.' };
    const cap = K._createCapture({ embedImages: opts.embedImages, mode: 'motion', onWalked: () => begin() });
    rec = {
      requestId: opts.requestId,
      probe: opts.probe || null,
      maxDuration: opts.maxDuration || 60000,
      nodeIdOf: cap.nodeIdOf,
      t0: null,
      t0Epoch: null,
      startedAt: new Date().toISOString(),
      lastSampleT: -Infinity,
      tracks: new Map(),
      overflow: new Set(),
      anims: new Map(),
      seenAnims: new WeakSet(),
      resources: [],
      input: { pointer: [], buttons: [], wheel: [], hover: [], scroll: [] },
      cleanups: [],
      hud: createHud(),
      doc: null,
      error: null,
    };
    const r = rec;
    // Popup kapandıktan sonra çalışmaya devam eder; bitiş, durdur isteğiyle gelir.
    r.ready = cap.run(document.documentElement).then(
      (doc) => {
        r.doc = doc;
        if (rec === r) {
          r.hud.recording();
          chrome.runtime.sendMessage({ type: 'katman:motion-started', requestId: r.requestId });
        }
      },
      (err) => {
        r.error = String((err && err.stack) || err);
      },
    );
    return { ok: true };
  }

  function teardown(r) {
    cancelAnimationFrame(r.raf);
    clearInterval(r.poll);
    r.mo?.disconnect();
    r.po?.disconnect();
    for (const c of r.cleanups) c();
    r.hud.remove();
  }

  async function stop(probe) {
    if (!rec) return { ok: false, error: 'Bu sekmede süren bir hareket kaydı yok.' };
    const r = rec;
    await r.ready;
    if (r.error) {
      teardown(r);
      rec = null;
      return { ok: false, error: r.error };
    }
    const end = performance.now() - r.t0;
    pollAnimations(end);
    sampleScroll(end);
    for (const tr of r.tracks.values()) sampleTrack(tr, end);
    teardown(r);

    const tracks = [];
    for (const tr of r.tracks.values()) {
      const styles = {};
      for (const [p, rows] of Object.entries(tr.styles)) if (rows.length > 1) styles[p] = rows;
      if (tr.samples.length < 2 && !Object.keys(styles).length) continue;
      tracks.push({
        id: tr.id,
        nodeId: tr.nodeId,
        name: tr.el.isConnected ? label(tr.el) : tr.el.localName,
        tag: tr.el.localName,
        path: cssPath(tr.el),
        positioning: tr.el.isConnected ? tr.cs.position : null,
        reasons: [...tr.reasons],
        samples: tr.samples,
        ...(Object.keys(styles).length ? { styles } : {}),
      });
    }

    const animations = [...r.anims.values()];
    const names = new Set(animations.filter((a) => a.kind === 'css-animation').map((a) => a.name));
    const startProbe = r.probe || {};
    const endProbe = probe || {};
    const ref = (p) => ({ path: p, nodeId: nodeIdFor(resolvePath(p)) });
    let gsap = null;
    const g = endProbe.gsap || startProbe.gsap;
    if (g) {
      // Tamamlanan tween'ler global zaman çizelgesinden düşer; baştaki ve sondaki listeler birleştirilir.
      const seen = new Set();
      const anims = [];
      for (const a of [...(startProbe.gsap?.animations || []), ...(endProbe.gsap?.animations || [])]) {
        const key = JSON.stringify([a.kind, a.id, a.targets, a.props, a.duration]);
        if (seen.has(key)) continue;
        seen.add(key);
        anims.push({ ...a, targets: (a.targets || []).map(ref) });
      }
      gsap = {
        version: g.version,
        via: g.via,
        global: g.global,
        animations: anims,
        targets: (endProbe.gsap?.targets || startProbe.gsap?.targets || []).map((tg) => ({ ...ref(tg.path), props: tg.props })),
        scrollTriggers: (g.scrollTriggers || []).map((s) => ({ ...s, trigger: s.trigger && ref(s.trigger), pin: s.pin && ref(s.pin) })),
        calls: (endProbe.calls || [])
          .map((c) => ({ ...c, targets: c.targets.map(ref), first: r2(c.first - r.t0), last: r2(c.last - r.t0) }))
          .sort((a, b) => b.count - a.count),
      };
    }

    const assets = collectAssets();
    const cvs = canvases();
    const libraries = [...(endProbe.libraries || startProbe.libraries || [])];
    const hasLib = (n) => libraries.some((l) => l.name.startsWith(n));
    if (!hasLib('Rive') && (assets.some((a) => a.kind === 'rive' || /rive.*\.wasm/i.test(a.url)) || cvs.some((c) => c.kind === 'rive'))) libraries.push({ name: 'Rive', version: null, inferred: true });
    if (!hasLib('Three') && cvs.some((c) => c.kind === 'webgl')) libraries.push({ name: 'WebGL', version: null, inferred: true });

    const limitations = ['Klavye girdileri gizlilik nedeniyle kaydedilmez.'];
    if (r.overflow.size) limitations.push(`İzlenen öğe sınırına (${MAX_TRACKS}) ulaşıldı; ${r.overflow.size} öğe izlenmedi.`);
    if (tracks.some((t) => !t.nodeId)) limitations.push('Kayıt sırasında beliren öğeler anlık görüntüde yok; yalnızca analizde yer alır, yeniden oynatılamaz.');
    if (cvs.length) limitations.push('Canvas içerikleri (WebGL, Rive, Lottie canvas) DOM verisi olarak yeniden oynatılamaz; bunun için sekme videosunu kullanın.');

    const doc = r.doc;
    doc.motion = {
      schema: MOTION_SCHEMA,
      startedAt: r.startedAt,
      t0Epoch: r.t0Epoch,
      duration: r2(end),
      sampleRate: Math.round(1000 / SAMPLE_MS),
      viewport: { width: innerWidth, height: innerHeight },
      trackFields: TRACK_FIELDS,
      input: r.input,
      tracks,
      trackedElements: r.tracks.size,
      animations,
      keyframesCss: keyframesCss(names),
      libraries,
      gsap,
      lenis: endProbe.lenis || startProbe.lenis || null,
      lottie: (endProbe.lottie?.length ? endProbe.lottie : startProbe.lottie || []).map((l) => ({ ...l, container: l.container && ref(l.container) })),
      canvases: cvs,
      assets,
      limitations,
    };
    rec = null;
    return { ok: true, doc };
  }

  K.motion = { start, stop, isRecording: () => !!rec };
})();
