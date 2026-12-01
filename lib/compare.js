// İki ekran görüntüsünü yapay zekâ olmadan karşılaştırır. Hem servis çalışanında hem de
// sayfalarda çalışır (yalnızca createImageBitmap ve OffscreenCanvas kullanır).
//
// - layout: 16 px'lik karelerin ortalama rengi eşleşenlerin oranı (0..1).
// - perceptual: parlaklık üzerinden 8×8 bloklarla ortalama SSIM (kenar, metin, doku).
// - Görüntülerin boyları farklıysa ortak alan (sol üstten) karşılaştırılır.
// - noise: orijinalde kendiliğinden değişen kareler (karusel, video, animasyon) sayılmaz.

export const TILE = 16;
const BAND = 256; // bellek için görüntüler yatay şeritler halinde okunur
const SSIM_BLOCK = 8;
const C1 = (0.01 * 255) ** 2;
const C2 = (0.03 * 255) ** 2;

async function bitmap(src) {
  return src instanceof ImageBitmap ? src : createImageBitmap(src);
}

function bandReader(bmp, w) {
  const canvas = new OffscreenCanvas(w, BAND);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  return (y0, bh) => {
    ctx.clearRect(0, 0, w, BAND);
    ctx.drawImage(bmp, 0, y0, w, bh, 0, 0, w, bh);
    return ctx.getImageData(0, 0, w, bh).data;
  };
}

// Sonuç: { width, height, tilesX, tilesY, diff: Uint8Array (0 aynı, 1 farklı, 2 yok sayıldı),
//          layout, perceptual, heights: [a, b] }
export async function compareImages(srcA, srcB, { tolerance = 10, noise = null, ssim = true } = {}) {
  const a = await bitmap(srcA);
  const b = await bitmap(srcB);
  const w = Math.min(a.width, b.width);
  const h = Math.min(a.height, b.height);
  const tilesX = Math.ceil(w / TILE);
  const tilesY = Math.ceil(h / TILE);
  const diff = new Uint8Array(tilesX * tilesY);
  const readA = bandReader(a, w);
  const readB = bandReader(b, w);
  let same = 0, counted = 0;
  let ssimSum = 0, ssimN = 0;
  const sums = new Float64Array(tilesX * 6);

  for (let y0 = 0; y0 < h; y0 += BAND) {
    const bh = Math.min(BAND, h - y0);
    const da = readA(y0, bh);
    const db = readB(y0, bh);

    // 16 px kareler
    for (let ty = 0; ty < bh; ty += TILE) {
      const th = Math.min(TILE, bh - ty);
      sums.fill(0);
      for (let y = ty; y < ty + th; y++) {
        let i = y * w * 4;
        for (let x = 0; x < w; x++, i += 4) {
          const t = ((x / TILE) | 0) * 6;
          sums[t] += da[i]; sums[t + 1] += da[i + 1]; sums[t + 2] += da[i + 2];
          sums[t + 3] += db[i]; sums[t + 4] += db[i + 1]; sums[t + 5] += db[i + 2];
        }
      }
      const row = ((y0 + ty) / TILE) | 0;
      for (let tx = 0; tx < tilesX; tx++) {
        const idx = row * tilesX + tx;
        if (noise && noise.tilesX === tilesX && idx < noise.diff.length && noise.diff[idx] === 1) { diff[idx] = 2; continue; }
        const n = Math.min(TILE, w - tx * TILE) * th;
        const t = tx * 6;
        const d = Math.max(Math.abs(sums[t] - sums[t + 3]), Math.abs(sums[t + 1] - sums[t + 4]), Math.abs(sums[t + 2] - sums[t + 5])) / n;
        counted++;
        if (d <= tolerance) same++;
        else diff[idx] = 1;
      }
    }

    // SSIM (parlaklık, örtüşmeyen 8×8 bloklar)
    if (ssim) {
      for (let by = 0; by + SSIM_BLOCK <= bh; by += SSIM_BLOCK) {
        const tileRow = ((y0 + by) / TILE) | 0;
        for (let bx = 0; bx + SSIM_BLOCK <= w; bx += SSIM_BLOCK) {
          if (diff[tileRow * tilesX + ((bx / TILE) | 0)] === 2) continue;
          let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
          for (let y = by; y < by + SSIM_BLOCK; y++) {
            let i = (y * w + bx) * 4;
            for (let x = 0; x < SSIM_BLOCK; x++, i += 4) {
              const la = 0.299 * da[i] + 0.587 * da[i + 1] + 0.114 * da[i + 2];
              const lb = 0.299 * db[i] + 0.587 * db[i + 1] + 0.114 * db[i + 2];
              sa += la; sb += lb; saa += la * la; sbb += lb * lb; sab += la * lb;
            }
          }
          const N = SSIM_BLOCK * SSIM_BLOCK;
          const ma = sa / N, mb = sb / N;
          const va = saa / N - ma * ma, vb = sbb / N - mb * mb, cov = sab / N - ma * mb;
          ssimSum += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2));
          ssimN++;
        }
      }
    }
  }
  return {
    width: w,
    height: h,
    tilesX,
    tilesY,
    diff,
    layout: counted ? same / counted : 1,
    perceptual: ssimN ? Math.max(0, ssimSum / ssimN) : null,
    heights: [a.height, b.height],
    widths: [a.width, b.width],
  };
}

// Aynı sayfanın birkaç saniye arayla alınmış iki görüntüsünden "kendiliğinden değişen"
// kareleri bulur.
export async function noiseMask(shotA, shotB) {
  const r = await compareImages(shotA, shotB, { tolerance: 3, ssim: false });
  let count = 0;
  for (const v of r.diff) if (v === 1) count++;
  return { tilesX: r.tilesX, tilesY: r.tilesY, diff: r.diff, count };
}

// Kare maskesini (beyaz = işaretli) PNG'ye çizer.
export async function maskToPng({ tilesX, tilesY, diff }, width, height, value = 1) {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#fff';
  for (let ty = 0; ty < tilesY; ty++) {
    for (let tx = 0; tx < tilesX; tx++) if (diff[ty * tilesX + tx] === value) ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
  }
  return canvas.convertToBlob({ type: 'image/png' });
}

// Orijinal ve klonun düzen ölçümlerini karşılaştırıp okunur farklar listesi üretir.
// label: ikinci tarafın adı (eklentide "klon", check.mjs'te "yeni").
export function layoutDifferences(orig, clone, width, label = 'klon') {
  const L = label;
  const Lc = label[0].toUpperCase() + label.slice(1);
  const out = [];
  if (!orig || !clone) return out;
  if (clone.page_w > width + 1 && orig.page_w <= width + 1) out.push(`${Lc} yana taşıyor: sayfa ${clone.page_w}px, pencere ${width}px.`);
  const hr = clone.page_h / Math.max(1, orig.page_h);
  if (Math.abs(1 - hr) > 0.03) out.push(`Sayfa boyu farklı: orijinal ${orig.page_h}px, ${L} ${clone.page_h}px (%${Math.round((hr - 1) * 100)}).`);
  for (const k of ['h1', 'h2', 'h3', 'body']) {
    const a = orig.type?.[k], b = clone.type?.[k];
    if (a && b && a !== b) out.push(`${k === 'body' ? 'Metin' : k.toUpperCase()} boyutu: orijinal ${a}px, ${L} ${b}px.`);
  }
  if ((orig.blocks?.length || 0) !== (clone.blocks?.length || 0)) out.push(`Bölüm sayısı: orijinal ${orig.blocks?.length || 0}, ${L} ${clone.blocks?.length || 0}.`);
  const n = Math.min(orig.blocks?.length || 0, clone.blocks?.length || 0);
  for (let i = 0; i < n && out.length < 40; i++) {
    const a = orig.blocks[i], b = clone.blocks[i];
    const name = `${a.tag}${a.heading ? ` “${a.heading.slice(0, 40)}”` : ''}`;
    if (a.tag !== b.tag) { out.push(`${i + 1}. bölüm farklı öğe: ${a.tag} → ${b.tag}.`); continue; }
    if (a.per_row !== b.per_row) out.push(`${name}: satır başına ${a.per_row} öğe yerine ${b.per_row}.`);
    if (a.pad.join() !== b.pad.join()) out.push(`${name}: iç boşluk ${a.pad.join('/')} yerine ${b.pad.join('/')}.`);
    if ((a.gap || 0) !== (b.gap || 0)) out.push(`${name}: aralık ${a.gap || 0}px yerine ${b.gap || 0}px.`);
    if ((a.background || '') !== (b.background || '')) out.push(`${name}: arka plan ${a.background || 'yok'} yerine ${b.background || 'yok'}.`);
    if (Math.abs(a.h - b.h) > Math.max(8, a.h * 0.05)) out.push(`${name}: yükseklik ${a.h}px yerine ${b.h}px.`);
    if (Math.abs(a.y - b.y) > Math.max(16, a.y * 0.03)) out.push(`${name}: dikey konum ${a.y}px yerine ${b.y}px.`);
  }
  return out;
}

// Yazı tiplerinin klonda yüklenip yüklenmediğini denetler.
export function fontDifferences(origDesign, cloneDesign) {
  const out = [];
  const faces = cloneDesign?.design?.font_faces || [];
  const failed = faces.filter((f) => f.status === 'error').map((f) => `${f.family} ${f.weight}`);
  if (failed.length) out.push(`Klonda yüklenemeyen fontlar: ${[...new Set(failed)].slice(0, 8).join(', ')}.`);
  const a = new Set((origDesign?.design?.fonts || []).map((f) => f.value));
  const b = new Set((cloneDesign?.design?.fonts || []).map((f) => f.value));
  const missing = [...a].filter((f) => !b.has(f));
  if (missing.length) out.push(`Klonda kullanılmayan font aileleri: ${missing.slice(0, 5).join(' · ')}.`);
  return out;
}
