// Klon kaydını iki biçime çevirir:
// - ZIP dosya listesi (index.html + assets/ + capture/ + README.md)
// - Eklenti içinde gösterilecek önizleme HTML'i (dosyalar blob: adresleriyle)
// Şablonlarda yerel dosyalar ⟦a:ad⟧ işaretiyle durur.

const TOKEN = /⟦a:([^⟧]+)⟧/g;

// extra: ZIP'e eklenecek başka dosyalar (PROMPT.md, capture/check.mjs ve araçları).
export function zipFiles(rec, extra = []) {
  const files = [];
  files.push({ path: 'index.html', data: rec.template.replace(TOKEN, (m, n) => `assets/${n}`) });
  for (const f of rec.files) {
    if (f.text != null) files.push({ path: `assets/${f.name}`, data: f.text.replace(TOKEN, (m, n) => n) });
    else files.push({ path: `assets/${f.name}`, data: f.blob });
  }
  const hasPrompt = extra.some((f) => f.path === 'PROMPT.md');
  const promptNote = hasPrompt
    ? '\n## Claude Code ile yeniden kur\n\n`PROMPT.md` hazır bir görev tanımıdır. Bu klasörde:\n\n```\nclaude "$(cat PROMPT.md)"\n```\n\nya da Claude Code\'u açıp `PROMPT.md dosyasındaki görevi yap` deyin. Claude siteyi `app/` içinde kurar ve `capture/check.mjs` ile orijinale göre ölçerek düzeltir.\n'
    : '';
  files.push({ path: 'README.md', data: (rec.readme || '') + compareReadme(rec) + promptNote });
  const capture = { ...rec.capture };
  if (rec.compare) {
    capture.compare = {
      at: rec.compare.at,
      score: rec.compare.score,
      fonts: rec.compare.fonts,
      widths: rec.compare.results.map((r) => ({ width: r.width, layout_similarity: r.scores.layout, perceptual_similarity: r.scores.perceptual, heights: r.heights, differences: r.differences })),
    };
  }
  files.push({ path: 'capture/capture.json', data: JSON.stringify(capture, null, 2) });
  for (const s of rec.shots) {
    files.push({ path: `capture/screenshot-${s.width}.png`, data: s.blob });
    if (s.noisePng) files.push({ path: `capture/noise-${s.width}.png`, data: s.noisePng });
  }
  if (rec.compare) {
    files.push({ path: 'capture/compare.json', data: JSON.stringify(capture.compare, null, 2) });
    for (const r of rec.compare.results) files.push({ path: `capture/clone-${r.width}.png`, data: r.blob });
  }
  for (const f of rec.webglFiles || []) files.push(f);
  files.push(...extra);
  return files;
}

// README'nin sonuna karşılaştırma özeti (klonlamadan sonra yapıldığı için ayrıca eklenir).
function compareReadme(rec) {
  if (!rec.compare) return '';
  const p = (v) => (v == null ? '—' : `%${(v * 100).toFixed(1)}`);
  const lines = ['## Orijinalle karşılaştırma', '', `Genel benzerlik: **%${rec.compare.score}** (${rec.compare.at})`, ''];
  lines.push('| Genişlik | Düzen benzerliği | Algısal (SSIM) | Boy (orijinal / klon) |', '| --- | --- | --- | --- |');
  for (const r of rec.compare.results) lines.push(`| ${r.width}px | ${p(r.scores.layout)} | ${p(r.scores.perceptual)} | ${r.heights[0]} / ${r.heights[1]} |`);
  const diffs = rec.compare.results.flatMap((r) => r.differences.map((d) => `- ${r.width}px: ${d}`));
  lines.push('', ...(diffs.length || rec.compare.fonts.length ? [...diffs, ...rec.compare.fonts.map((f) => `- ${f}`)] : ['Ölçülen düzen her genişlikte orijinalle aynı.']), '');
  lines.push('`capture/clone-<genişlik>.png` klonun görüntüleri, `capture/compare.json` ayrıntılar.', '');
  return '\n' + lines.join('\n');
}

// Önizleme: her dosya için blob: adresi; CSS dosyaları da içlerindeki işaretler
// çözülerek yeniden blob'a çevrilir (birbirini @import edenler için döngü korumalı).
export async function previewHtml(rec) {
  const urls = new Map();
  const byName = new Map(rec.files.map((f) => [f.name, f]));
  const visiting = new Set();
  const urlFor = (name) => {
    if (urls.has(name)) return urls.get(name);
    const f = byName.get(name);
    if (!f) return name;
    if (f.text == null) {
      const u = URL.createObjectURL(f.blob);
      urls.set(name, u);
      return u;
    }
    if (visiting.has(name)) return 'about:blank';
    visiting.add(name);
    const text = f.text.replace(TOKEN, (m, n) => urlFor(n));
    visiting.delete(name);
    const u = URL.createObjectURL(new Blob([text], { type: 'text/css' }));
    urls.set(name, u);
    return u;
  };
  const html = rec.template.replace(TOKEN, (m, n) => urlFor(n));
  return { html, revoke: () => { for (const u of urls.values()) URL.revokeObjectURL(u); } };
}

export function safeFileName(s) {
  return (s || 'klon').replace(/^https?:\/\//, '').replace(/[^a-z0-9._-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'klon';
}
