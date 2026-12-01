#!/usr/bin/env node
// Katman doğrulama aracı: yeniden kurulan siteyi orijinalle aynı yöntemle ölçer.
// Klon ZIP'inde capture/check.mjs olarak gelir; Claude Code (ya da siz) her düzeltmeden
// sonra çalıştırır. Yapay zekâ kullanmaz.
//
//   npm i -D playwright                    (bir kez; Google Chrome yoksa: npx playwright install chromium)
//   node capture/check.mjs http://localhost:5173 [--out checks] [--width 1440]
//
// Her genişlikte (capture.json'daki 1440 / 768 / 390): sayfayı açar, kaydırır, düzeni
// ölçer, tam sayfa görüntü alır ve orijinalin görüntüsüyle karşılaştırır:
//   - düzen benzerliği: ortalama rengi eşleşen 16 px karelerin oranı
//   - algısal benzerlik: parlaklık üzerinden SSIM
//   - farklar: yazı boyutları, bölüm sayısı/yüksekliği/iç boşluğu/aralığı, satır başına öğe, yatay taşma
// Orijinalde kendiliğinden değişen yerler (noise-<w>.png beyaz kareler) sayılmaz.
// Çıktı: <out>/report.md, <out>/report.json, <out>/build-<w>.png, <out>/diff-<w>.png

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { layout, pageHeight, autoScroll } from './tools/clone-scripts.js';
import { layoutDifferences } from './tools/compare.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const url = args.find((a) => /^https?:|^file:/.test(a));
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
if (!url) {
  console.error('Kullanım: node capture/check.mjs <adres> [--out checks] [--width 1440]\nÖrnek:    node capture/check.mjs http://localhost:5173');
  process.exit(2);
}
const outDir = path.resolve(opt('--out', 'checks'));
const onlyWidth = opt('--width') ? Number(opt('--width')) : null;

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Playwright bulunamadı. Bir kez şunu çalıştırın:\n  npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const capture = JSON.parse(fs.readFileSync(path.join(here, 'capture.json'), 'utf8'));
const compareSrc = fs.readFileSync(path.join(here, 'tools', 'compare.js'), 'utf8').replace(/^export /gm, '');
const MAX_H = 12000;
const viewportFor = (w) => (w < 600 ? { width: w, height: 844, mobile: true } : w < 1024 ? { width: w, height: 1024, mobile: true } : { width: w, height: 900, mobile: false });
const b64 = (file) => (fs.existsSync(file) ? fs.readFileSync(file).toString('base64') : null);
const pct = (v) => (v == null ? '—' : `%${(v * 100).toFixed(1)}`);

fs.mkdirSync(outDir, { recursive: true });
// Tarayıcı: KATMAN_CHROME (yol) > Playwright'ın Chromium'u > yüklü Google Chrome.
async function launch() {
  if (process.env.KATMAN_CHROME) return chromium.launch({ executablePath: process.env.KATMAN_CHROME });
  try {
    return await chromium.launch();
  } catch (err) {
    try { return await chromium.launch({ channel: 'chrome' }); } catch {}
    console.error('Tarayıcı başlatılamadı. Şunu çalıştırın: npx playwright install chromium\n' + err.message.split('\n')[0]);
    process.exit(2);
  }
}
const browser = await launch();
const results = [];
const glResults = [];
const webgl = fs.existsSync(path.join(here, 'webgl', 'webgl.json')) ? JSON.parse(fs.readFileSync(path.join(here, 'webgl', 'webgl.json'), 'utf8')) : null;
let cmpPage = null;

// İki PNG'yi (base64) tarayıcıda karşılaştırır; Katman eklentisindeki kodun aynısı.
async function compareB64(a, b, noiseB64 = null, withDiff = true) {
  if (!cmpPage) cmpPage = await (await browser.newContext()).newPage();
  const data = { a, b, noise: noiseB64, withDiff };
  return cmpPage.evaluate(`(async () => {
    ${compareSrc}
    const d = ${JSON.stringify(data)};
    const blob = (s) => fetch('data:image/png;base64,' + s).then((r) => r.blob());
    let noise = null;
    if (d.noise) {
      const bmp = await createImageBitmap(await blob(d.noise));
      const c = new OffscreenCanvas(bmp.width, bmp.height); const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
      const px = g.getImageData(0, 0, bmp.width, bmp.height).data;
      const tilesX = Math.ceil(bmp.width / TILE), tilesY = Math.ceil(bmp.height / TILE);
      const diff = new Uint8Array(tilesX * tilesY);
      for (let ty = 0; ty < tilesY; ty++) for (let tx = 0; tx < tilesX; tx++) {
        const x = Math.min(bmp.width - 1, tx * TILE + 8), y = Math.min(bmp.height - 1, ty * TILE + 8);
        if (px[(y * bmp.width + x) * 4] > 127) diff[ty * tilesX + tx] = 1;
      }
      noise = { tilesX, tilesY, diff };
    }
    const r = await compareImages(await blob(d.a), await blob(d.b), { noise });
    let diffPng = null;
    if (d.withDiff) {
      const png = await maskToPng(r, r.width, r.height, 1);
      const buf = new Uint8Array(await png.arrayBuffer());
      let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      diffPng = btoa(bin);
    }
    return { layout: r.layout, perceptual: r.perceptual, heights: r.heights, widths: r.widths, diffPng };
  })()`);
}

// Canlı çizimler: orijinalde kaydedilen fare konumlarını yeni sitede tekrarlar ve aynı bölgeyi karşılaştırır.
async function checkWebGL(page) {
  const dir = path.join(outDir, 'webgl');
  fs.mkdirSync(dir, { recursive: true });
  for (const it of webgl.interactions || []) {
    // Canvas'ın orijinaldeki görünür alan konumunu yeniden kur: aynı belge konumu, aynı kaydırma.
    await page.evaluate((y) => scrollTo(0, y), it.scrollY || 0);
    await page.waitForTimeout(500);
    const vr = it.viewportRect;
    for (const s of it.samples) {
      if (!s.file) continue;
      await page.mouse.move(s.mx, s.my, { steps: 10 });
      await page.waitForTimeout(700);
      const out = path.join(dir, `canvas-${it.index}-${s.label}.png`);
      await page.screenshot({ path: out, clip: { x: vr.x, y: vr.y, width: vr.w, height: vr.h } });
      const orig = b64(path.join(here, '..', s.file));
      if (!orig) continue;
      const r = await compareB64(orig, fs.readFileSync(out).toString('base64'), null, false);
      glResults.push({ canvas: it.index, position: s.label, name: s.name, layout: r.layout, perceptual: r.perceptual, file: path.relative(process.cwd(), out), original: s.file });
    }
  }
}
try {
  for (const shot of capture.screenshots) {
    if (onlyWidth && shot.width !== onlyWidth) continue;
    const w = shot.width;
    const vp = viewportFor(w);
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, isMobile: vp.mobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message || e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => page.goto(url, { waitUntil: 'load', timeout: 60000 }));
    await page.evaluate(`(${autoScroll})(2500)`);
    await page.evaluate(() => document.fonts.ready.then(() => true)).catch(() => {});
    await page.waitForTimeout(300);
    const lay = await page.evaluate(`(${layout})()`);
    const h = Math.min(MAX_H, await page.evaluate(`(${pageHeight})()`));
    const buildFile = path.join(outDir, `build-${w}.png`);
    await page.screenshot({ path: buildFile, fullPage: true, clip: { x: 0, y: 0, width: w, height: h } });
    if (webgl?.interactions?.length && w === capture.screenshots[0].width) await checkWebGL(page).catch((e) => errors.push('Canlı çizim kontrolü: ' + e.message));
    await ctx.close();

    const cmp = await compareB64(b64(path.join(here, `screenshot-${w}.png`)), fs.readFileSync(buildFile).toString('base64'), b64(path.join(here, `noise-${w}.png`)));
    fs.writeFileSync(path.join(outDir, `diff-${w}.png`), Buffer.from(cmp.diffPng, 'base64'));
    const differences = layoutDifferences(capture.layouts[w], lay, w, 'yeni');
    results.push({ width: w, layout_similarity: cmp.layout, perceptual_similarity: cmp.perceptual, heights: cmp.heights, differences, errors: errors.slice(0, 10), layout: lay });
  }
} finally {
  await browser.close();
}

const score = results.length ? Math.round((results.reduce((n, r) => n + (r.layout_similarity + (r.perceptual_similarity ?? r.layout_similarity)) / 2, 0) / results.length) * 1000) / 10 : 0;
const lines = [`# Doğrulama: ${url}`, '', `Genel benzerlik: **%${score}**`, '', '| Genişlik | Düzen | Algısal (SSIM) | Boy (orijinal / yeni) | Fark |', '| --- | --- | --- | --- | --- |'];
for (const r of results) lines.push(`| ${r.width}px | ${pct(r.layout_similarity)} | ${pct(r.perceptual_similarity)} | ${r.heights[0]} / ${r.heights[1]} | ${r.differences.length} |`);
for (const r of results) {
  lines.push('', `## ${r.width}px`, '');
  if (r.differences.length) for (const d of r.differences) lines.push(`- ${d}`);
  else lines.push('- Ölçülen düzen orijinalle aynı.');
  if (r.errors.length) lines.push('', 'Sayfa hataları:', ...r.errors.map((e) => `- \`${e.slice(0, 200)}\``));
  lines.push('', `Görüntüler: \`${path.relative(process.cwd(), path.join(outDir, `build-${r.width}.png`))}\` (yeni), \`capture/screenshot-${r.width}.png\` (orijinal), \`${path.relative(process.cwd(), path.join(outDir, `diff-${r.width}.png`))}\` (beyaz = farklı 16 px kare).`);
}
if (webgl?.interactions?.length) {
  lines.push('', '## Canlı çizimler (WebGL)', '');
  if (!glResults.length) lines.push('- Karşılaştırılamadı (masaüstü genişliği ölçülmedi ya da görüntü alınamadı).');
  else {
    lines.push('Fare orijinaldeki konumlara götürülüp aynı bölge karşılaştırıldı (`capture/webgl/interaction/` ↔ `' + path.relative(process.cwd(), path.join(outDir, 'webgl')) + '/`):', '');
    lines.push('| Canvas | Fare | Düzen | Algısal (SSIM) |', '| --- | --- | --- | --- |');
    for (const g of glResults) lines.push(`| ${g.canvas} | ${g.name} | ${pct(g.layout)} | ${pct(g.perceptual)} |`);
    const weak = glResults.filter((g) => (g.perceptual ?? g.layout) < 0.9);
    lines.push('', weak.length ? `En zayıf: ${weak.map((g) => `canvas ${g.canvas} / ${g.name}`).join(', ')}. Bu konumlarda orijinal ve yeni kareyi Read ile karşılaştır; fareye tepkiyi \`capture/webgl/README.md\`'deki ölçümlere göre ayarla.` : 'Tüm fare konumlarında görüntü orijinale yakın.');
  }
}
lines.push('');
fs.writeFileSync(path.join(outDir, 'report.md'), lines.join('\n'));
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ url, score, results, webgl: glResults }, null, 2));
console.log(lines.join('\n'));
