// Sayfanın kendi (MAIN) dünyasında çalışır. İzole içerik betiğinden görünmeyen
// kütüphane nesnelerini (gsap, ScrollTrigger, lenis, lottie, THREE…) okur.
// chrome.scripting.executeScript({ world: 'MAIN', func: mainProbe }) ile enjekte
// edildiği için dış kapsamdaki hiçbir şeye başvuramaz; her şey burada tanımlı.
//
// { action: 'start' }  kütüphaneleri tarar, gsap zaman çizelgesini yoklamaya başlar.
// { action: 'stop' }   son durumu ve kayıt boyunca görülen gsap tween'lerini döndürür,
//                      kancaları söker.
//
// gsap çoğu sitede window.gsap olarak açıktır; paketlenmiş sitelerde (ör. Webflow +
// esbuild) yalnızca modül kapsamındadır. O durumda global değerlerde duran bir
// ScrollTrigger/tween örneğinden kök zaman çizelgesine çıkılır.
export function mainProbe(cmd) {
  const w = window;
  const MAX_CALLS = 400;
  const MAX_ANIMS = 400;
  const MAX_LOTTIE_BYTES = 3 * 1024 * 1024;
  const MAX_TARGETS = 400;
  const POLL_MS = 50;
  const CACHE_PROPS = ['x', 'y', 'z', 'xPercent', 'yPercent', 'rotation', 'rotationX', 'rotationY', 'skewX', 'skewY', 'scaleX', 'scaleY'];
  const CONFIG_KEYS = new Set([
    'duration', 'delay', 'ease', 'repeat', 'repeatDelay', 'yoyo', 'yoyoEase', 'stagger', 'overwrite',
    'immediateRender', 'lazy', 'paused', 'reversed', 'id', 'data', 'inherit', 'callbackScope', 'runBackwards',
    'startAt', 'keyframes', 'scrollTrigger', 'defaults', 'smoothChildTiming', 'autoRemoveChildren', 'parent',
    'onStart', 'onUpdate', 'onComplete', 'onRepeat', 'onReverseComplete', 'onInterrupt',
    'onStartParams', 'onUpdateParams', 'onCompleteParams', 'onRepeatParams', 'onReverseCompleteParams',
  ]);

  const st = (w.__katmanMain ||= { calls: new Map(), restore: [], paths: new WeakMap(), seen: new WeakSet(), poll: 0 });
  const r4 = (n) => Math.round(n * 1e4) / 1e4;
  const tryGet = (f) => {
    try {
      return f();
    } catch {
      return undefined;
    }
  };

  // İzole dünya, öğeleri bu seçici yolundan geri bulup katman düğümüne bağlar.
  function cssPath(el) {
    if (!(el instanceof Element) || !el.isConnected) return null;
    if (st.paths.has(el)) return st.paths.get(el);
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
      if (!p) return null; // shadow kökü
      parts.unshift(`${CSS.escape(e.localName)}:nth-child(${Array.prototype.indexOf.call(p.children, e) + 1})`);
    }
    const path = parts.join('>');
    st.paths.set(el, path);
    return path;
  }

  function safe(v, depth = 0) {
    if (v == null || typeof v === 'boolean') return v;
    if (typeof v === 'number') return Number.isFinite(v) ? r4(v) : String(v);
    if (typeof v === 'string') return v.length > 300 ? v.slice(0, 300) + '…' : v;
    if (typeof v === 'function') return 'ƒ ' + (v.name || 'anonim');
    if (v === w) return { element: 'window' };
    if (v === document) return { element: 'document' };
    if (v instanceof Element) return { element: cssPath(v) };
    if (depth > 3) return '…';
    if (Array.isArray(v) || v instanceof NodeList) return [...v].slice(0, 20).map((x) => safe(x, depth + 1));
    if (typeof v === 'object') {
      const out = {};
      let n = 0;
      for (const k in v) {
        if (k.startsWith('_')) continue;
        if (n++ >= 40) break;
        try {
          out[k] = safe(v[k], depth + 1);
        } catch {}
      }
      return out;
    }
    return String(v);
  }

  function splitVars(vars) {
    const props = {};
    const config = {};
    if (!vars || typeof vars !== 'object') return { props, config };
    for (const k in vars) {
      if (k.startsWith('_')) continue;
      (CONFIG_KEYS.has(k) ? config : props)[k] = safe(vars[k], 1);
    }
    return { props, config };
  }

  function targetList(targets) {
    if (targets == null) return [];
    if (typeof targets === 'string') return [targets];
    if (targets instanceof Element) return [cssPath(targets)];
    if (Array.isArray(targets) || targets instanceof NodeList || (typeof targets === 'object' && typeof targets.length === 'number' && !(targets instanceof Window))) {
      return [...targets].slice(0, 12).flatMap(targetList);
    }
    return [targets === w ? 'window' : 'nesne'];
  }

  const isGsap = (v) => !!v && typeof v.to === 'function' && typeof v.timeline === 'function' && typeof v.version === 'string' && !!v.globalTimeline;
  const isST = (v) => !!v && typeof v === 'object' && 'trigger' in v && !!v.vars && typeof v.constructor?.getAll === 'function';
  const isAnim = (v) => !!v && typeof v === 'object' && typeof v.duration === 'function' && typeof v.progress === 'function' && 'parent' in v;

  function rootOf(anim) {
    let a = anim;
    while (a?.parent) a = a.parent;
    return a && typeof a.getChildren === 'function' ? a : null;
  }

  // { gsap, root, ST, via }: gsap nesnesi bulunamasa da kök zaman çizelgesi ve
  // ScrollTrigger sınıfı çoğu zaman bulunur.
  function findGsap() {
    const g = [w.gsap, w.GreenSockGlobals?.gsap].find(isGsap);
    if (g) return { gsap: g, root: g.globalTimeline, ST: w.ScrollTrigger || tryGet(() => g.core.globals().ScrollTrigger) || null, via: 'window.gsap' };
    const out = { gsap: null, root: null, ST: null, via: null };
    const consider = (v, key) => {
      if (isGsap(v)) {
        Object.assign(out, { gsap: v, root: v.globalTimeline, ST: tryGet(() => v.core.globals().ScrollTrigger) || out.ST, via: 'window.' + key });
        return true;
      }
      if (isST(v)) {
        out.ST ||= v.constructor;
        out.via ||= 'window.' + key;
        out.root ||= rootOf(v.animation) || tryGet(() => v.constructor.getAll().map((t) => rootOf(t.animation)).find(Boolean)) || null;
      } else if (isAnim(v)) {
        out.root ||= rootOf(v);
        out.via ||= 'window.' + key;
      }
      return false;
    };
    for (const key of Object.keys(w)) {
      if (/^(on|webkit)|^(document|window|self|top|parent|frames|location|navigator|performance|localStorage|sessionStorage|indexedDB|caches|crypto)$/.test(key)) continue;
      const v = tryGet(() => w[key]);
      if (!v || typeof v !== 'object' || v instanceof Node) continue;
      if (consider(v, key)) break;
      if (Array.isArray(v)) {
        for (const x of v.slice(0, 10)) consider(x, key + '[]');
      } else if (Object.getPrototypeOf(v) === Object.prototype) {
        for (const x of Object.values(v).slice(0, 30)) if (x && typeof x === 'object') consider(x, key + '.*');
      }
      if (out.gsap) break;
    }
    return out;
  }

  // ---------------------------------------------------------- gsap kancaları

  function log(method, targets, vars, extraProps) {
    try {
      const tl = targetList(targets);
      const keys = extraProps || (vars && typeof vars === 'object' ? Object.keys(vars).filter((k) => !CONFIG_KEYS.has(k) && !k.startsWith('_')) : []);
      const key = method + '|' + tl.join(',') + '|' + [...keys].sort().join(',');
      const now = performance.now();
      let e = st.calls.get(key);
      if (!e) {
        if (st.calls.size >= MAX_CALLS) return;
        e = { method, targets: tl, props: keys, count: 0, first: now, last: now, sample: extraProps ? {} : splitVars(vars) };
        st.calls.set(key, e);
      }
      e.count++;
      e.last = now;
      if (extraProps && vars !== undefined) e.sample = { value: safe(vars, 1) };
    } catch {}
  }

  function hook(obj, name, label, argsToLog, after) {
    const orig = obj && obj[name];
    if (typeof orig !== 'function' || orig.__katman) return;
    const wrapped = function (...args) {
      argsToLog(label, args);
      const res = orig.apply(this, args);
      return after ? after(res, args) : res;
    };
    wrapped.__katman = true;
    obj[name] = wrapped;
    st.restore.push(() => {
      if (obj[name] === wrapped) obj[name] = orig;
    });
  }

  // Yeni tween'ler kök zaman çizelgesi yoklanarak yakalanır; gsap.to'ya kanca takmak
  // gsap global değilken mümkün değildir. Fare takibinde her hareket yeni bir tween
  // açtığından sayı, hedef + özellik kümesi başına toplanır.
  function pollTweens(root) {
    const kids = tryGet(() => root.getChildren(true, true, false)) || [];
    for (const tw of kids) {
      if (st.seen.has(tw)) continue;
      st.seen.add(tw);
      const v = tw.vars || {};
      const kind = tw.duration() === 0 ? 'set' : v.startAt ? 'fromTo' : v.runBackwards ? 'from' : 'to';
      log(`${tw.parent === root ? 'gsap' : 'timeline'}.${kind}`, tryGet(() => tw.targets()), v);
    }
  }

  function installGsapHooks(found) {
    const { gsap, root } = found;
    if (root) {
      // Kayıttan önce var olan tween'ler "yeni" sayılmasın.
      for (const tw of tryGet(() => root.getChildren(true, true, false)) || []) st.seen.add(tw);
      st.poll = setInterval(() => pollTweens(root), POLL_MS);
      st.restore.push(() => clearInterval(st.poll));
    }
    if (!gsap) return;
    // quickTo/quickSetter bir işlev döndürür; asıl hareket o işlev her çağrıldığında olur.
    hook(gsap, 'quickTo', 'gsap.quickTo', () => {}, (fn, [target, prop]) => {
      if (typeof fn !== 'function') return fn;
      const q = function (value, ...rest) {
        log('gsap.quickTo', target, value, [prop]);
        return fn.call(this, value, ...rest);
      };
      return Object.assign(q, fn);
    });
    hook(gsap, 'quickSetter', 'gsap.quickSetter', () => {}, (fn, [target, prop]) => {
      if (typeof fn !== 'function') return fn;
      return function (a, b) {
        log('gsap.quickSetter', target, prop ? a : b, [prop || String(a)]);
        return fn.apply(this, arguments);
      };
    });
  }

  // ------------------------------------------------------------ anlık durum

  function describeAnim(anim) {
    const isTl = typeof anim.getChildren === 'function';
    const d = {
      kind: isTl ? 'timeline' : 'tween',
      duration: r4(anim.duration()),
      delay: r4(anim.delay()),
      repeat: anim.repeat(),
      yoyo: anim.yoyo(),
      progress: r4(anim.progress()),
      active: anim.isActive(),
      paused: anim.paused(),
      scrollTrigger: !!anim.scrollTrigger,
    };
    if (anim.vars?.id) d.id = String(anim.vars.id);
    if (isTl) d.children = tryGet(() => anim.getChildren(false, true, true).length) ?? 0;
    else {
      d.targets = tryGet(() => targetList(anim.targets())) || [];
      Object.assign(d, splitVars(anim.vars));
    }
    return d;
  }

  // GSAP'in denetlediği her öğede `_gsap` önbelleği vardır; dönüşüm değerleri
  // (x, y, rotation…) CSS matrisinden değil buradan okunabilir.
  function gsapTargets() {
    const out = [];
    for (const el of document.querySelectorAll('*')) {
      const c = el._gsap;
      if (!c || typeof c !== 'object') continue;
      const props = {};
      for (const k of CACHE_PROPS) if (typeof c[k] === 'number' ? c[k] !== (k.startsWith('scale') ? 1 : 0) : typeof c[k] === 'string' && parseFloat(c[k])) props[k] = typeof c[k] === 'number' ? r4(c[k]) : c[k];
      out.push({ path: cssPath(el), props });
      if (out.length >= MAX_TARGETS) break;
    }
    return out;
  }

  function gsapSnapshot(found) {
    const { gsap, root, ST } = found;
    const anims = (root && tryGet(() => root.getChildren(true, true, true))) || [];
    const out = {
      version: gsap?.version || w.gsapVersions?.[0] || null,
      via: found.via,
      global: !!gsap,
      animations: anims.slice(0, MAX_ANIMS).map((a) => tryGet(() => describeAnim(a))).filter(Boolean),
      total: anims.length,
      targets: gsapTargets(),
      scrollTriggers: [],
    };
    if (ST?.getAll) {
      out.scrollTriggers = ST.getAll().slice(0, 200).map((t) => ({
        id: t.vars?.id ? String(t.vars.id) : null,
        trigger: cssPath(t.trigger),
        pin: cssPath(t.pin),
        start: r4(t.start),
        end: r4(t.end),
        vars: safe({ start: t.vars?.start, end: t.vars?.end, scrub: t.vars?.scrub, pin: t.vars?.pin ? true : undefined, pinSpacing: t.vars?.pinSpacing, toggleActions: t.vars?.toggleActions, toggleClass: t.vars?.toggleClass, snap: t.vars?.snap, horizontal: t.vars?.horizontal }),
        progress: r4(t.progress),
        direction: t.direction,
        isActive: t.isActive,
        animation: t.animation ? tryGet(() => describeAnim(t.animation)) : null,
      }));
    }
    return out;
  }

  function detectLibraries(found) {
    const libs = [];
    const add = (name, version, detail) => libs.push({ name, version: version ? String(version) : null, ...(detail ? { detail } : {}) });
    const has = (sel) => !!tryGet(() => document.querySelector(sel));
    const { gsap, ST } = found;
    // globals() ease'leri ve çekirdek eklentileri de içerir; yalnızca kayda değer eklentiler listelenir.
    const CORE = /^(AttrPlugin|EndArrayPlugin|RoundPropsPlugin|ModifiersPlugin|SnapPlugin|CSSPlugin)$/;
    const plugin = (k) => !CORE.test(k) && (/Plugin$/.test(k) || /^(ScrollTrigger|ScrollSmoother|SplitText|Flip|Observer|Draggable|CustomEase|CustomBounce|CustomWiggle|GSDevTools|MotionPathHelper)$/.test(k));
    if (gsap) add('GSAP', gsap.version, { plugins: tryGet(() => Object.keys(gsap.core.globals()).filter(plugin)) || [] });
    else if (w.gsapVersions?.length || found.root) add('GSAP', w.gsapVersions?.[0], { scope: 'modül içi (window.gsap yok)', via: found.via });
    if (ST) add('ScrollTrigger', ST.version);
    if (w.__THREE__) add('Three.js', 'r' + w.__THREE__);
    if (w.lenis || document.documentElement.classList.contains('lenis')) add('Lenis', w.lenisVersion || tryGet(() => w.lenis.constructor.version) || null);
    if (w.LocomotiveScroll || has('[data-scroll-container]')) add('Locomotive Scroll', null);
    const lottie = w.lottie || w.bodymovin;
    if (lottie) add('Lottie', lottie.version);
    else if (has('lottie-player, dotlottie-player, dotlottie-wc')) add('Lottie (web bileşeni)', null);
    if (w.rive) add('Rive', w.rive.version || null);
    if (w.PIXI) add('PixiJS', w.PIXI.VERSION);
    if (w.BABYLON) add('Babylon.js', tryGet(() => w.BABYLON.Engine.Version));
    if (has('spline-viewer')) add('Spline', null);
    if (w.anime) add('anime.js', w.anime.version);
    if (w.Motion) add('Motion', null);
    if (w.barba) add('Barba.js', w.barba.version);
    if (w.Swup) add('Swup', null);
    if (w.Swiper) add('Swiper', tryGet(() => w.Swiper.version) || null);
    if (w.Splitting) add('Splitting', null);
    if (w.Webflow) add('Webflow', null, { ix2Elements: tryGet(() => document.querySelectorAll('[data-w-id]').length) || 0 });
    if (has('[data-framer-name], [data-framer-component-type]')) add('Framer', null);
    if (w.__NEXT_DATA__ || has('#__next')) add('Next.js', null);
    if (w.__NUXT__) add('Nuxt', null);
    if (w.Vue || w.__VUE__) add('Vue', w.Vue?.version);
    if (tryGet(() => [...document.querySelectorAll('body *')].slice(0, 300).some((e) => Object.keys(e).some((k) => k.startsWith('__react'))))) add('React', null);
    if (w.jQuery) add('jQuery', w.jQuery.fn?.jquery);
    return libs;
  }

  function lottieSnapshot() {
    const lottie = w.lottie || w.bodymovin;
    const list = tryGet(() => lottie.getRegisteredAnimations()) || [];
    return list.slice(0, 50).map((a) => {
      let data = null;
      const json = tryGet(() => JSON.stringify(a.animationData));
      if (json && json.length <= MAX_LOTTIE_BYTES) data = a.animationData;
      return {
        name: a.name || null,
        path: a.path ? a.path + (a.fileName || '') : null,
        container: cssPath(a.wrapper),
        frames: a.totalFrames,
        frameRate: a.frameRate,
        size: a.animationData ? { width: a.animationData.w, height: a.animationData.h } : null,
        loop: a.loop,
        paused: a.isPaused,
        animationData: data,
      };
    });
  }

  const found = findGsap();
  if (cmd?.action === 'start') installGsapHooks(found);
  if (cmd?.action === 'stop' && found.root) pollTweens(found.root);

  const out = {
    at: performance.now(),
    libraries: detectLibraries(found),
    gsap: found.root || found.ST ? tryGet(() => gsapSnapshot(found)) || null : null,
    lenis: w.lenis ? tryGet(() => ({ options: safe(w.lenis.options), isSmooth: w.lenis.isSmooth ?? null })) || null : null,
    lottie: w.lottie || w.bodymovin ? lottieSnapshot() : [],
  };

  if (cmd?.action === 'stop') {
    out.calls = [...st.calls.values()];
    for (const undo of st.restore.reverse()) tryGet(undo);
    delete w.__katmanMain;
  }
  return out;
}
