// WebGL kaydedici kancası. İki şekilde çalışır:
//  - Canlı bağlanma (varsayılan): o an açık sayfaya eklenir. Sayfa yeniden yüklenmez, böylece
//    kullanıcının girdiği durum (ör. bir giriş simgesine tıklanmış) korunur. Var olan WebGL
//    bağlamları canvas.getContext ile, programlar CURRENT_PROGRAM / useProgram ile bulunur;
//    gölgelendirici kaynakları getAttachedShaders + getShaderSource ile okunur.
//  - Baştan: sayfa yeniden yüklenmeden önce eklenir (Page.addScriptToEvaluateOnNewDocument);
//    sitenin kodu başlamadan her çağrı görülür (önceden yüklenmiş dokular dahil).
// Hiçbir çağrının sonucunu değiştirmez; yalnızca gözler:
//   - hangi canvas'lar WebGL bağlamı açtı (tür, öznitelikler, boyut, konum)
//   - gölgelendirici (shader) kaynakları: GLSL metni, program başına vertex + fragment
//   - program başına etkin uniform'lar ve zaman içindeki değerleri (değiştikçe)
//   - dokular: hangi görsel / canvas / video / bitmap'ten yüklendiği (canvas'lar PNG'ye kopyalanır)
//   - çizim çağrısı sayıları ve fare/işaretçi konumları
// toString() ile gönderildiği için kendi başına yeterli olmalıdır.
export function webglHook() {
  if (window.__katmanGL) return;
  const MAX_SAMPLES = 240;
  const MAX_PROGRAMS = 60;
  const MAX_TEX = 40;
  const MAX_TEX_PIXELS = 2048 * 2048;
  const t0 = performance.now();
  const now = () => Math.round(performance.now() - t0);
  const ids = new WeakMap();
  let nextId = 1;
  const idOf = (o) => { let v = ids.get(o); if (!v) { v = nextId++; ids.set(o, v); } return v; };
  const S = {
    on: true,
    contexts: [], // { ctx, canvas, type, id, offscreen }
    shaders: new WeakMap(), // shader -> { type, src }
    programs: new Map(), // id -> { id, ctx, shaders: [], vs, fs, uniforms, attributes, draws, linkedAt, ref, gl }
    locs: new WeakMap(), // location -> { prog, name }
    current: new WeakMap(), // ctx -> program id
    timeline: {}, // "prog:name" -> [{ t, v }]
    last: {}, // "prog:name" -> v (JSON)
    textures: [],
    texSeen: new Set(),
    mouse: [],
  };

  const round = (x) => (typeof x === 'number' ? Math.round(x * 1e5) / 1e5 : x);
  const vals = (v) => (v && typeof v.length === 'number' ? Array.from(v, round).slice(0, 16) : [round(v)]);

  function record(prog, name, v) {
    const key = prog + ':' + name;
    const json = JSON.stringify(v);
    if (S.last[key] === json) return;
    S.last[key] = json;
    const arr = S.timeline[key] || (S.timeline[key] = []);
    arr.push({ t: now(), v });
    // İlk değer korunur, sonrası halka tampon gibi kırpılır.
    if (arr.length > MAX_SAMPLES) arr.splice(1, 1);
  }

  function snapshotCanvas(src, w, h) {
    try {
      if (!w || !h || w * h > MAX_TEX_PIXELS) return null;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      if (typeof ImageData !== 'undefined' && src instanceof ImageData) g.putImageData(src, 0, 0);
      else g.drawImage(src, 0, 0);
      return c.toDataURL('image/png');
    } catch { return null; }
  }

  function describeSource(src) {
    if (!src || typeof src !== 'object' || ArrayBuffer.isView(src)) return null;
    if (typeof HTMLImageElement !== 'undefined' && src instanceof HTMLImageElement) return { kind: 'image', src: src.currentSrc || src.src, w: src.naturalWidth, h: src.naturalHeight };
    if (typeof HTMLVideoElement !== 'undefined' && src instanceof HTMLVideoElement) return { kind: 'video', src: src.currentSrc || src.src, w: src.videoWidth, h: src.videoHeight };
    if (typeof HTMLCanvasElement !== 'undefined' && src instanceof HTMLCanvasElement) return { kind: 'canvas', w: src.width, h: src.height, dataUrl: snapshotCanvas(src, src.width, src.height) };
    if (typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap) return { kind: 'bitmap', w: src.width, h: src.height, dataUrl: snapshotCanvas(src, src.width, src.height) };
    if (typeof ImageData !== 'undefined' && src instanceof ImageData) return { kind: 'imagedata', w: src.width, h: src.height, dataUrl: snapshotCanvas(src, src.width, src.height) };
    if (typeof OffscreenCanvas !== 'undefined' && src instanceof OffscreenCanvas) return { kind: 'offscreen-canvas', w: src.width, h: src.height };
    return { kind: src.constructor?.name || 'unknown' };
  }

  function addTexture(ctx, args, sub) {
    if (S.textures.length >= MAX_TEX) return;
    const src = args[args.length - 1];
    let d = describeSource(src);
    if (!d) {
      // Ham piksel dizisi: yalnızca boyut.
      const w = args.length >= 9 ? args[3] : null, h = args.length >= 9 ? args[4] : null;
      if (!w || !h) return;
      d = { kind: 'pixels', w, h };
    }
    const key = d.kind + '|' + (d.src || d.dataUrl?.slice(-64) || `${d.w}x${d.h}`);
    if (S.texSeen.has(key)) return;
    S.texSeen.add(key);
    const prog = S.current.get(ctx);
    S.textures.push({ t: now(), ctx: idOf(ctx), program: prog || null, sub: !!sub, ...d });
  }

  function wrap(proto, name, after) {
    const orig = proto && proto[name];
    if (typeof orig !== 'function') return;
    proto[name] = function (...a) {
      const r = orig.apply(this, a);
      if (S.on) { try { after.call(this, r, a); } catch {} }
      return r;
    };
  }

  // Hangi canvas'ların WebGL açtığı
  const onContext = function (r, a) {
    if (!r || !/webgl/i.test(String(a[0])) || S.contexts.some((c) => c.ctx === r)) return;
    S.contexts.push({ ctx: r, canvas: this, type: String(a[0]), id: idOf(r), offscreen: typeof OffscreenCanvas !== 'undefined' && this instanceof OffscreenCanvas, at: now() });
  };
  const origGetContext = HTMLCanvasElement.prototype.getContext;
  wrap(HTMLCanvasElement.prototype, 'getContext', onContext);
  if (typeof OffscreenCanvas !== 'undefined') wrap(OffscreenCanvas.prototype, 'getContext', onContext);

  // Çalışan bir programı (kaynağı, uniform'ları, öznitelikleri) okuyup kaydeder.
  function adoptProgram(gl, prog) {
    if (!gl || !prog) return null;
    const id = idOf(prog);
    let p = S.programs.get(id);
    if (p?.vs || p?.fs) { p.ref = prog; p.gl = gl; return p; }
    if (!p) {
      if (S.programs.size >= MAX_PROGRAMS) return null;
      p = { id, ctx: idOf(gl), shaders: [], draws: 0 };
      S.programs.set(id, p);
    }
    p.ref = prog;
    p.gl = gl;
    try {
      for (const sh of gl.getAttachedShaders(prog) || []) {
        const type = gl.getShaderParameter(sh, gl.SHADER_TYPE);
        const src = gl.getShaderSource(sh) || '';
        if (type === gl.VERTEX_SHADER) p.vs = src; else if (type === gl.FRAGMENT_SHADER) p.fs = src;
      }
      const uniforms = [], attributes = [];
      const nu = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < nu; i++) { const u = gl.getActiveUniform(prog, i); if (u) uniforms.push({ name: u.name, type: u.type, size: u.size }); }
      const na = gl.getProgramParameter(prog, gl.ACTIVE_ATTRIBUTES) || 0;
      for (let i = 0; i < na; i++) { const at = gl.getActiveAttrib(prog, i); if (at) attributes.push({ name: at.name, type: at.type, size: at.size }); }
      p.uniforms = uniforms;
      p.attributes = attributes;
      p.adopted = true;
    } catch {}
    return p;
  }

  // Sayfadaki canvas'larda zaten açılmış WebGL bağlamlarını bulur (aynı türle getContext,
  // var olan bağlamı döndürür). Gölge DOM'lar da taranır.
  function adoptExisting() {
    const canvases = [];
    const walk = (root) => {
      for (const c of root.querySelectorAll('canvas')) canvases.push(c);
      for (const e of root.querySelectorAll('*')) if (e.shadowRoot) walk(e.shadowRoot);
    };
    walk(document);
    let found = 0;
    for (const c of canvases) {
      if (S.contexts.some((x) => x.canvas === c)) continue;
      const r = c.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      for (const type of ['webgl2', 'webgl', 'experimental-webgl']) {
        let gl = null;
        try { gl = origGetContext.call(c, type); } catch {}
        if (!gl) continue;
        S.contexts.push({ ctx: gl, canvas: c, type, id: idOf(gl), offscreen: false, at: now(), adopted: true });
        try { const cur = gl.getParameter(gl.CURRENT_PROGRAM); if (cur) { adoptProgram(gl, cur); S.current.set(gl, idOf(cur)); } } catch {}
        found++;
        break;
      }
    }
    return found;
  }

  const protos = [window.WebGLRenderingContext?.prototype, window.WebGL2RenderingContext?.prototype].filter(Boolean);
  for (const P of protos) {
    wrap(P, 'createShader', function (sh, [type]) { if (sh) S.shaders.set(sh, { type, src: '' }); });
    wrap(P, 'shaderSource', function (r, [sh, src]) { const e = S.shaders.get(sh) || {}; e.src = String(src); S.shaders.set(sh, e); });
    wrap(P, 'attachShader', function (r, [prog, sh]) {
      const id = idOf(prog);
      if (!S.programs.has(id)) {
        if (S.programs.size >= MAX_PROGRAMS) return;
        S.programs.set(id, { id, ctx: idOf(this), shaders: [], draws: 0 });
      }
      S.programs.get(id).shaders.push(sh);
    });
    wrap(P, 'linkProgram', function (r, [prog]) {
      const p = S.programs.get(idOf(prog));
      if (!p) return;
      p.linkedAt = now();
      for (const sh of p.shaders) {
        const e = S.shaders.get(sh);
        if (!e) continue;
        if (e.type === this.VERTEX_SHADER) p.vs = e.src; else if (e.type === this.FRAGMENT_SHADER) p.fs = e.src;
      }
      const uniforms = [], attributes = [];
      const nu = this.getProgramParameter(prog, this.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < nu; i++) { const u = this.getActiveUniform(prog, i); if (u) uniforms.push({ name: u.name, type: u.type, size: u.size }); }
      const na = this.getProgramParameter(prog, this.ACTIVE_ATTRIBUTES) || 0;
      for (let i = 0; i < na; i++) { const at = this.getActiveAttrib(prog, i); if (at) attributes.push({ name: at.name, type: at.type, size: at.size }); }
      p.uniforms = uniforms;
      p.attributes = attributes;
    });
    wrap(P, 'getUniformLocation', function (loc, [prog, name]) { if (loc) S.locs.set(loc, { prog: idOf(prog), name: String(name) }); });
    wrap(P, 'useProgram', function (r, [prog]) {
      S.current.set(this, prog ? idOf(prog) : null);
      if (prog) { const p = S.programs.get(idOf(prog)); if (!p || !(p.vs || p.fs)) adoptProgram(this, prog); else { p.ref = prog; p.gl = this; } }
    });
    for (const name of Object.getOwnPropertyNames(P)) {
      if (!/^uniform(Matrix)?[1-4]/.test(name)) continue;
      wrap(P, name, function (r, a) {
        const info = S.locs.get(a[0]);
        if (!info) return;
        let v;
        if (name.startsWith('uniformMatrix')) v = vals(a[2]);
        else if (name.endsWith('v')) v = vals(a[1]);
        else v = a.slice(1).map(round);
        record(info.prog, info.name, v);
      });
    }
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) {
      wrap(P, name, function () {
        let id = S.current.get(this);
        if (id === undefined) {
          try { const cur = this.getParameter(this.CURRENT_PROGRAM); id = cur ? idOf(cur) : null; S.current.set(this, id); if (cur) adoptProgram(this, cur); } catch {}
        }
        const p = id && S.programs.get(id);
        if (p) p.draws++;
      });
    }
    for (const name of ['texImage2D', 'texSubImage2D', 'texImage3D']) wrap(P, name, function (r, a) { addTexture(this, a, name !== 'texImage2D'); });
  }

  const onMove = (e) => {
    if (!S.on || S.mouse.length > 4000) return;
    S.mouse.push({ t: now(), x: Math.round(e.clientX), y: Math.round(e.clientY) });
  };
  window.addEventListener('pointermove', onMove, { capture: true, passive: true });

  function rectOf(c) {
    if (!c || c.offscreen || !c.canvas?.getBoundingClientRect) return null;
    const r = c.canvas.getBoundingClientRect();
    return { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height), vx: Math.round(r.left), vy: Math.round(r.top) };
  }

  function describeCanvas(c) {
    const el = c.canvas;
    const cs = el && !c.offscreen && el.isConnected ? getComputedStyle(el) : null;
    let attrs = null;
    try { attrs = c.ctx.getContextAttributes(); } catch {}
    return {
      id: c.id, type: c.type, offscreen: c.offscreen, at: c.at, attrs,
      connected: !!el?.isConnected,
      tag: el?.tagName?.toLowerCase?.() || 'offscreen', elId: el?.id || '', cls: typeof el?.className === 'string' ? el.className.slice(0, 160) : '',
      size: { w: el?.width, h: el?.height },
      rect: rectOf(c),
      css: cs ? { position: cs.position, zIndex: cs.zIndex, pointerEvents: cs.pointerEvents, opacity: cs.opacity, mixBlendMode: cs.mixBlendMode } : null,
      draws: [...S.programs.values()].filter((p) => p.ctx === c.id).reduce((n, p) => n + p.draws, 0),
    };
  }

  function libraries() {
    const out = [];
    try { if (window.__THREE__) out.push('three r' + window.__THREE__); } catch {}
    try { if (window.THREE?.REVISION) out.push('three r' + window.THREE.REVISION); } catch {}
    try { if (window.PIXI?.VERSION) out.push('pixi ' + window.PIXI.VERSION); } catch {}
    try { if (window.BABYLON) out.push('babylon'); } catch {}
    try { if (window.gsap?.version) out.push('gsap ' + window.gsap.version); } catch {}
    try { if (window.Lenis || document.documentElement.classList.contains('lenis')) out.push('lenis'); } catch {}
    const scripts = Array.from(document.scripts, (s) => s.src).filter(Boolean);
    for (const [re, name] of [[/three(\.module)?(\.min)?\.js/i, 'three (betik adı)'], [/\bogl\b/i, 'ogl (betik adı)'], [/pixi/i, 'pixi (betik adı)'], [/curtains/i, 'curtains.js (betik adı)'], [/regl/i, 'regl (betik adı)'], [/spline/i, 'spline (betik adı)'], [/unicorn/i, 'unicorn.studio (betik adı)']]) {
      if (scripts.some((s) => re.test(s))) out.push(name);
    }
    return [...new Set(out)];
  }

  window.__katmanGL = {
    mode: document.readyState === 'loading' ? 'start' : 'live',
    count: () => S.contexts.length,
    // Kayda değer canvas'lar: görünür, en az bir çizim yapmış.
    canvases: () => S.contexts.map(describeCanvas),
    scrollTo(id) {
      const c = S.contexts.find((x) => x.id === id);
      if (!c || !c.canvas?.scrollIntoView) return null;
      c.canvas.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      return rectOf(c);
    },
    rect: (id) => rectOf(S.contexts.find((x) => x.id === id)),
    // Şu anki uniform değerleri (yalnızca o ana kadar ayarlanmış olanlar).
    snapshot() {
      const values = Object.fromEntries(Object.entries(S.last).map(([k, v]) => [k, JSON.parse(v)]));
      // Canlı okuma: programın kendi uniform deposundan (çizim sırasındaki son değer).
      for (const p of S.programs.values()) {
        if (!p.ref || !p.gl || !p.uniforms) continue;
        const locs = p.locs || (p.locs = {});
        for (const u of p.uniforms) {
          if (u.size > 1 && !u.name.endsWith('[0]')) continue;
          try {
            if (!(u.name in locs)) locs[u.name] = p.gl.getUniformLocation(p.ref, u.name);
            const loc = locs[u.name];
            if (!loc) continue;
            const v = p.gl.getUniform(p.ref, loc);
            if (v == null || typeof v === 'object' && !('length' in v)) continue;
            values[p.id + ':' + u.name] = vals(v);
          } catch {}
        }
      }
      return { t: now(), values };
    },
    adopt: () => adoptExisting(),
    mark: () => now(),
    dump() {
      return {
        libraries: libraries(),
        canvases: S.contexts.map(describeCanvas),
        programs: [...S.programs.values()].filter((p) => p.vs || p.fs).map((p) => ({ id: p.id, ctx: p.ctx, vs: p.vs || '', fs: p.fs || '', uniforms: p.uniforms || [], attributes: p.attributes || [], draws: p.draws, linkedAt: p.linkedAt, adopted: !!p.adopted })),
        timeline: S.timeline,
        textures: S.textures,
        mouse: S.mouse,
        at: now(),
      };
    },
    stop() { S.on = false; window.removeEventListener('pointermove', onMove, true); },
  };
}
