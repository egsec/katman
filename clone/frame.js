// Klonu bu belgenin yerine yazar. Klonda betik yoktur; dosyalar blob: adresleriyle
// yüklenir. Karşılaştırma bu sayfayı chrome.debugger ile ölçer; hazır olduğunu
// window.__katmanReady ile bildirir.
import { getClone } from '../lib/db.js';
import { previewHtml } from '../lib/clone-files.js';

let markReady;
window.__katmanReady = new Promise((r) => (markReady = r));

const id = new URLSearchParams(location.search).get('id');

async function main() {
  const rec = id && (await getClone(id));
  if (!rec) {
    document.getElementById('msg').textContent = 'Klon bulunamadı.';
    markReady(false);
    return;
  }
  let { html } = await previewHtml(rec);
  // Chrome eklenti sayfalarına yazar düzeyinde kendi stilini ekler (body { font-size: 75%; font-family: system-ui }).
  // Normal bir sayfada body bunları kökten devralır. Aynı öncelikle belgenin en başına yazılır:
  // eklenenden sonra geldiği için onu ezer, sitenin sonradan gelen body kuralları ise yine kazanır.
  // (`*` gibi zayıf kurallar html'e de uygulandığından inherit aynı değeri verir.) ZIP'teki index.html'de bu yoktur.
  html = html.replace('<head>', '<head><style data-katman-reset>body{font-size:inherit;font-family:inherit}</style>');
  document.open();
  document.write(html);
  document.close();
  attachLeftoverShadowRoots(document);
  // Görseller ve fontlar yüklenene kadar bekle (en fazla 10 sn).
  const end = Date.now() + 10000;
  while (Date.now() < end) {
    const pending = [...document.images].some((i) => !i.complete);
    if (!pending && document.readyState === 'complete') break;
    await new Promise((r) => setTimeout(r, 100));
  }
  try { await document.fonts.ready; } catch {}
  markReady(true);
}

// Ayrıştırıcı bildirimsel shadow DOM'u işlemediyse (<template shadowrootmode>), elle bağla.
// İç içe olanlar için en derindekinden başlanır.
function attachLeftoverShadowRoots(root) {
  const tpls = [...root.querySelectorAll('template[shadowrootmode]')].reverse();
  for (const t of tpls) {
    const host = t.parentElement;
    if (!host || host.shadowRoot) continue;
    try {
      const sr = host.attachShadow({ mode: t.getAttribute('shadowrootmode') === 'closed' ? 'closed' : 'open' });
      attachLeftoverShadowRoots(t.content);
      sr.append(t.content);
      t.remove();
    } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  markReady(false);
});
