// katman.motion/1 verisi için saf yardımcılar: zaman çizelgesi enterpolasyonu ve
// her hareketli öğenin hangi girdiye (fare, kaydırma, olay, zaman) bağlı olduğunu
// bulan analiz. DOM'a dokunmaz; düğüm ortamında da çalışır.

// trackFields: ['t','cx','cy','w','h','a','b','c','d','opacity','hidden']
export const F = { t: 0, cx: 1, cy: 2, w: 3, h: 4, a: 5, b: 6, c: 7, d: 8, opacity: 9, hidden: 10 };

const GRID_MS = 50;
// scrub: 1 gibi yumuşatmalar hareketi bir saniyeye kadar geciktirebilir.
const LAGS_MS = [0, 50, 100, 200, 300, 500, 750, 1000];
const MIN_R = 0.85;
const EVENT_WINDOW_MS = 250;
// Değişimin bu oranı kaydırma/fare hareketi sırasında olduysa o girdiye bağlıdır.
const COACTIVE_MIN = 0.8;
const ACTIVITY_PAD_MS = 250;
// Girdi zamanın çoğunda aktifse eşzamanlılık bir şey söylemez.
const MAX_ACTIVE_SHARE = 0.7;

export const DRIVER_LABELS = {
  'pointer-x': 'Fare (yatay)',
  'pointer-y': 'Fare (dikey)',
  'scroll-y': 'Kaydırma',
  'scroll-x': 'Yatay kaydırma',
  'scroll-pinned': 'Ekrana sabit (kaydırmada)',
  'scroll-step': 'Kaydırma (doğrusal olmayan)',
  'scroll-trigger': 'Kaydırmayla tetiklenen',
  'pointer-step': 'Fare hareketi (doğrusal olmayan)',
  hover: 'Üzerine gelme',
  click: 'Tıklama',
  time: 'Zaman (kendiliğinden)',
  style: 'Stil değişimi',
};

export const SIGNAL_LABELS = { x: 'yatay konum', y: 'dikey konum', rotation: 'dönüş', scale: 'ölçek', opacity: 'opaklık' };

const round = (n, p = 2) => (Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : null);

function lowerIndex(rows, t) {
  let lo = 0, hi = rows.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (rows[mid][0] <= t) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Zamana göre sıralı [t, ...değerler] satırlarında t anındaki değeri doğrusal
// enterpole eder. stepFrom ve sonraki sütunlar (ör. hidden) basamak olarak alınır;
// sayı olmayan (null) değerler de enterpole edilmez.
export function valueAt(rows, t, out = [], stepFrom = Infinity) {
  if (!rows?.length) return null;
  if (t <= rows[0][0]) return rows[0];
  const last = rows[rows.length - 1];
  if (t >= last[0]) return last;
  const lo = lowerIndex(rows, t);
  const A = rows[lo], B = rows[lo + 1];
  const k = (t - A[0]) / (B[0] - A[0] || 1);
  out.length = A.length;
  out[0] = t;
  for (let i = 1; i < A.length; i++) {
    out[i] = i < stepFrom && typeof A[i] === 'number' && typeof B[i] === 'number' ? A[i] + (B[i] - A[i]) * k : A[i];
  }
  return out;
}

// t anına kadarki son satır (basamak değerler: stiller, hover, olaylar).
export function stepAt(rows, t) {
  if (!rows?.length || t < rows[0][0]) return null;
  const last = rows[rows.length - 1];
  return t >= last[0] ? last : rows[lowerIndex(rows, t)];
}

function gridTimes(duration) {
  const n = Math.max(2, Math.floor(duration / GRID_MS) + 1);
  return Float64Array.from({ length: n }, (_, i) => i * GRID_MS);
}

function resample(rows, col, ts) {
  const out = new Float64Array(ts.length);
  const tmp = [];
  for (let i = 0; i < ts.length; i++) {
    const v = valueAt(rows, ts[i], tmp);
    const x = v ? v[col] : null;
    out[i] = typeof x === 'number' ? x : NaN;
  }
  return out;
}

function range(arr) {
  let lo = Infinity, hi = -Infinity;
  for (const v of arr) {
    if (Number.isNaN(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return hi >= lo ? hi - lo : 0;
}

// Sinyal, sürücüyü `lag` adım geriden izliyorsa (lerp/yumuşatma) korelasyon o kaymada en yüksektir.
export function pearson(x, y, lag = 0) {
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = lag; i < x.length; i++) {
    const a = x[i], b = y[i - lag];
    if (Number.isNaN(a) || Number.isNaN(b)) continue;
    n++;
    sx += a; sy += b; sxx += a * a; syy += b * b; sxy += a * b;
  }
  if (n < 8) return { r: 0, slope: 0 };
  const cov = sxy - (sx * sy) / n;
  const vx = sxx - (sx * sx) / n;
  const vy = syy - (sy * sy) / n;
  if (vx <= 1e-9 || vy <= 1e-9) return { r: 0, slope: 0 };
  return { r: cov / Math.sqrt(vx * vy), slope: cov / vy };
}

const SIGNALS = [
  { key: 'x', min: 2, get: (r) => (r[F.hidden] ? NaN : r[F.cx]) },
  { key: 'y', min: 2, get: (r) => (r[F.hidden] ? NaN : r[F.cy]) },
  { key: 'rotation', min: 1, get: (r) => (r[F.hidden] ? NaN : (Math.atan2(r[F.b], r[F.a]) * 180) / Math.PI) },
  { key: 'scale', min: 0.01, get: (r) => (r[F.hidden] ? NaN : Math.hypot(r[F.a], r[F.b])) },
  { key: 'opacity', min: 0.02, get: (r) => (r[F.hidden] ? 0 : r[F.opacity]) },
];

function firstLastChange(rows, get, min) {
  const base = get(rows[0]);
  let first = null, last = null;
  for (let i = 1; i < rows.length; i++) {
    const v = get(rows[i]);
    const p = get(rows[i - 1]);
    if (Math.abs(v - p) > min / 4 || (Number.isNaN(v) !== Number.isNaN(p))) {
      if (first === null && (Math.abs(v - base) > min / 4 || Number.isNaN(v) !== Number.isNaN(base))) first = rows[i - 1][0];
      last = rows[i][0];
    }
  }
  return { first, last };
}

// Her ızgara adımında girdinin aktif olup olmadığı (kısa bir pay ile genişletilmiş).
function activity(series) {
  const n = series.length;
  const raw = new Uint8Array(n);
  for (let i = 1; i < n; i++) if (Math.abs(series[i] - series[i - 1]) > 0.5) raw[i] = 1;
  const pad = Math.round(ACTIVITY_PAD_MS / GRID_MS);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (raw[i]) for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + pad); j++) out[j] = 1;
  return out.reduce((a, b) => a + b, 0) / n <= MAX_ACTIVE_SHARE ? out : null;
}

// Sinyal değişiminin (|Δ| ağırlıklı) ne kadarı girdi aktifken oldu.
function coactivity(series, active) {
  let tot = 0, during = 0;
  for (let i = 1; i < series.length; i++) {
    const d = Math.abs(series[i] - series[i - 1]);
    if (!Number.isFinite(d)) continue;
    tot += d;
    if (active[i]) during += d;
  }
  return tot ? during / tot : 0;
}

function inputDrivers(motion, ts) {
  const out = [];
  const { pointer = [], scroll = [] } = motion.input || {};
  if (pointer.length > 1) {
    out.push({ key: 'pointer-x', series: resample(pointer, 1, ts) });
    out.push({ key: 'pointer-y', series: resample(pointer, 2, ts) });
  }
  if (scroll.length > 1) {
    out.push({ key: 'scroll-y', series: resample(scroll, 2, ts) });
    out.push({ key: 'scroll-x', series: resample(scroll, 1, ts) });
  }
  return out.filter((d) => range(d.series) >= 5);
}

function inputEvents(motion) {
  const { buttons = [], hover = [] } = motion.input || {};
  return [
    ...buttons.filter((b) => b[1] === 'pointerdown').map((b) => ({ t: b[0], type: 'click', nodeId: b[4] })),
    ...hover.map((h, i) => ({ t: h[0], type: 'hover', nodeId: h[1], prevNodeId: i ? hover[i - 1][1] : null })).filter((h) => h.nodeId),
  ].sort((a, b) => a.t - b.t);
}

function analyzeTrack(tr, ts, drivers, events, related, anc) {
  const res = { trackId: tr.id, nodeId: tr.nodeId, signals: [], relativeTo: anc?.track.id || null };
  const rows = tr.samples || [];
  for (const sig of SIGNALS) {
    if (rows.length < 2) break;
    const derived = rows.map((r) => [r[0], sig.get(r)]);
    if (sig.key === 'rotation') {
      // atan2 ±180°'de sarar; sürekli dönüşü açılmış açı olarak ölç.
      for (let i = 1, off = 0; i < derived.length; i++) {
        const prev = derived[i - 1][1], cur = derived[i][1] + off;
        if (Number.isNaN(prev) || Number.isNaN(cur)) continue;
        if (cur - prev > 180) off -= 360;
        else if (cur - prev < -180) off += 360;
        derived[i][1] += off;
      }
    }
    const series = resample(derived, 1, ts);
    // Konum, izlenen atanınkinden çıkarılır: yalnızca atasıyla birlikte kayan çocuklar
    // (ör. yatay kaydırma izindeki kartlar) ayrı birer hareket olarak sayılmaz.
    const own = anc && (sig.key === 'x' || sig.key === 'y') ? anc[sig.key] : null;
    if (own) for (let i = 0; i < series.length; i++) series[i] -= own[i];
    const span = range(series);
    if (!(span >= sig.min)) continue;
    const { first, last } = firstLastChange(rows, sig.get, sig.min);
    let best = null;
    for (const d of drivers) {
      for (const lagMs of LAGS_MS) {
        const p = pearson(series, d.series, lagMs / GRID_MS);
        if (!best || Math.abs(p.r) > Math.abs(best.r)) best = { driver: d.key, r: p.r, slope: p.slope, lagMs };
      }
    }
    // Monoton bir sinyal monoton her girdiyle ilişkili görünür; zaman onu en az o kadar
    // iyi açıklıyorsa hareket kendiliğindendir (sürekli dönüş, marquee…).
    const byTime = pearson(series, ts);
    if (best && Math.abs(byTime.r) + 0.03 >= Math.abs(best.r)) best = null;
    let out;
    if (best && Math.abs(best.r) >= MIN_R) {
      out = { ...best };
      // Kaydırmayla birebir hareket eden öğe aslında ekrana sabittir (fixed/sticky/pin).
      if (best.driver === 'scroll-y' && sig.key === 'y' && Math.abs(best.slope - 1) < 0.08) out.driver = 'scroll-pinned';
    } else {
      // Hover yalnızca imleç öğenin alt ağacına girdiğinde sayılır; içinde gezinmek değil.
      const ev = first === null ? null : events.find((e) => e.t <= first + GRID_MS && first - e.t <= EVENT_WINDOW_MS && related(e.nodeId, tr.nodeId) && !(e.type === 'hover' && related(e.prevNodeId, tr.nodeId)));
      const { scrollActive, pointerActive } = events;
      const startIdx = first === null ? -1 : Math.min(ts.length - 1, Math.round(first / GRID_MS));
      if (ev) out = { driver: ev.type, lagMs: Math.max(0, first - ev.t) };
      else if (scrollActive && coactivity(series, scrollActive) >= COACTIVE_MIN) out = { driver: 'scroll-step' };
      else if (pointerActive && coactivity(series, pointerActive) >= COACTIVE_MIN) out = { driver: 'pointer-step' };
      else if (scrollActive && startIdx >= 0 && scrollActive[startIdx]) out = { driver: 'scroll-trigger' };
      else {
        out = { driver: 'time' };
        if (last !== null && last > first) out.rate = span / ((last - first) / 1000);
      }
      if (best) out.bestInput = { driver: best.driver, r: round(best.r, 3) };
    }
    res.signals.push({
      signal: sig.key,
      range: round(span),
      ...out,
      r: out.r === undefined ? undefined : round(out.r, 3),
      slope: out.slope === undefined ? undefined : round(out.slope, 4),
      rate: out.rate === undefined ? undefined : round(out.rate, 1),
      first,
      last,
    });
  }
  if (!res.signals.length && tr.styles) {
    const props = Object.keys(tr.styles);
    const first = Math.min(...props.map((p) => tr.styles[p][1][0]));
    res.signals.push({ signal: props.join(', '), driver: 'style', first, last: Math.max(...props.map((p) => tr.styles[p].at(-1)[0])) });
  }
  // Birincil sinyal: girdiye bağlı olanlar önce, sonra (birimsiz) en büyük değişim.
  const weight = (s) => (/^(pointer|scroll)/.test(s.driver) && s.driver !== 'scroll-pinned' ? 3 : s.driver === 'hover' || s.driver === 'click' ? 2 : 1) * 1000 + (s.signal === 'x' || s.signal === 'y' ? s.range / 100 : s.signal === 'rotation' ? s.range / 45 : (s.range || 0) * 2);
  res.primary = [...res.signals].sort((a, b) => weight(b) - weight(a))[0] || null;
  return res;
}

// İlişkili düğümler: aynı düğüm ya da biri diğerinin atası. Hover'ın bir kart
// üzerindeyken içindeki öğeyi hareket ettirdiği durumları yakalar.
//
// ancestorOf(track) en yakın izlenen atanın izini döndürür (yoksa null).
export function analyzeMotion(motion, related = (a, b) => a === b, ancestorOf = () => null) {
  const ts = gridTimes(motion.duration || 0);
  const drivers = inputDrivers(motion, ts);
  const events = inputEvents(motion);
  const scrollSeries = drivers.find((d) => d.key === 'scroll-y')?.series;
  const px = drivers.find((d) => d.key === 'pointer-x')?.series;
  const py = drivers.find((d) => d.key === 'pointer-y')?.series;
  events.scrollActive = scrollSeries ? activity(scrollSeries) : null; // yalnızca bilgi taşıyorsa (aksi halde null)
  events.pointerActive = px && py ? activity(px.map((v, i) => Math.abs(v) + Math.abs(py[i]))) : null;
  const pos = new Map();
  const position = (tr) => {
    if (!pos.has(tr.id)) {
      const rows = tr.samples || [];
      pos.set(tr.id, rows.length ? { track: tr, x: resample(rows.map((r) => [r[0], SIGNALS[0].get(r)]), 1, ts), y: resample(rows.map((r) => [r[0], SIGNALS[1].get(r)]), 1, ts) } : null);
    }
    return pos.get(tr.id);
  };
  const out = new Map();
  for (const tr of motion.tracks || []) {
    const ancTrack = ancestorOf(tr);
    const a = analyzeTrack(tr, ts, drivers, events, related, ancTrack ? position(ancTrack) : null);
    if (a.signals.length) out.set(tr.id, a);
  }
  return out;
}

// Seçici yollarından ata ilişkisi: "a>b" yolu "a>b>c"nin atasıdır.
export function pathAncestorFinder(tracks) {
  const byPath = new Map(tracks.filter((t) => t.path).map((t) => [t.path, t]));
  return (tr) => {
    for (let p = tr.path, i = p ? p.lastIndexOf('>') : -1; i > 0; i = p.lastIndexOf('>')) {
      p = p.slice(0, i);
      const hit = byPath.get(p);
      if (hit) return hit;
    }
    return null;
  };
}

export function describeSignal(s) {
  const what = SIGNAL_LABELS[s.signal] || s.signal;
  const who = DRIVER_LABELS[s.driver] || s.driver;
  const bits = [];
  if (s.r !== undefined && s.r !== null) bits.push(`r=${s.r}`);
  if (s.slope !== undefined && s.slope !== null && /^(pointer|scroll-[xy])/.test(s.driver)) bits.push(`${s.slope} ${s.signal === 'rotation' ? '°' : s.signal === 'x' || s.signal === 'y' ? 'px' : ''}/px`);
  if (s.lagMs) bits.push(`gecikme ${Math.round(s.lagMs)} ms`);
  if (s.rate) bits.push(`≈${s.rate}${s.signal === 'x' || s.signal === 'y' ? ' px' : s.signal === 'rotation' ? '°' : ''}/sn`);
  if (s.range !== undefined && s.range !== null) bits.push(`aralık ${s.range}${s.signal === 'x' || s.signal === 'y' ? ' px' : s.signal === 'rotation' ? '°' : ''}`);
  return `${what} ← ${who}${bits.length ? ` (${bits.join(', ')})` : ''}`;
}
