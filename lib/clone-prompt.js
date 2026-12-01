// Klon ZIP'i ile birlikte Claude Code'a (ya da başka bir kod ajanına) verilecek hazır prompt.
// Craft Anything'in "builder" talimatından esinlenir: ölçülmüş kesin değerlerle birebir kur,
// aynı kırılma noktalarında değiştir, sonra aynı yöntemle ölç ve farkları kapat.
// Prompt'u Katman üretir; yapay zekâ yalnızca kullanıcı onu Claude Code'a verdiğinde devreye girer.

export const STACKS = {
  html: {
    label: 'Saf HTML + CSS',
    build: 'saf HTML ve CSS ile (derleme adımı ve framework yok): `app/index.html`, `app/styles.css`, gerekirse küçük bir `app/main.js`',
    notes: [
      'Tema token\'larını `app/styles.css` başında `:root { --… }` değişkenleri olarak tanımla ve her yerde onları kullan.',
      'Sunmak için: `npx serve app -l 4173` (adres: http://localhost:4173).',
    ],
    port: 4173,
  },
  react: {
    label: 'React + Vite + Tailwind CSS',
    build: 'React + Vite + Tailwind CSS (v4) ile, `app/` içinde bir Vite projesi olarak',
    notes: [
      'Tema token\'larını Tailwind v4 `@theme` bloğunda (renkler, fontlar, yazı boyutları, boşluklar, köşeler, gölgeler) tanımla; Tailwind\'in varsayılan paletine ve boyutlarına güvenme.',
      'Kırılma noktalarını `@theme` içinde `--breakpoint-*` olarak orijinalin değerleriyle tanımla.',
      'Her bölüm ayrı bir bileşen olsun (`src/sections/…`).',
      'Sunmak için: `npm run build && npx vite preview --port 4173` (adres: http://localhost:4173). Geliştirme sunucusunu arka planda açık bırakma.',
    ],
    port: 4173,
  },
  next: {
    label: 'Next.js + Tailwind CSS',
    build: 'Next.js (App Router, TypeScript) + Tailwind CSS (v4) ile, `app/` içinde bir Next.js projesi olarak',
    notes: [
      'Tema token\'larını Tailwind v4 `@theme` bloğunda tanımla; varsayılan palete güvenme. Fontları `next/font/local` ile `assets/`teki dosyalardan yükle.',
      'Her bölüm ayrı bir bileşen olsun (`components/sections/…`). Görselleri `public/` altına koy.',
      'Sunmak için: `npm run build && npx next start -p 4173` (adres: http://localhost:4173).',
    ],
    port: 4173,
  },
  astro: {
    label: 'Astro + CSS',
    build: 'Astro ile (bileşen başına kapsamlı CSS), `app/` içinde bir Astro projesi olarak',
    notes: [
      'Tema token\'larını global bir CSS dosyasında `:root` değişkenleri olarak tanımla.',
      'Her bölüm ayrı bir `.astro` bileşeni olsun. Görselleri ve fontları `public/` altına koy.',
      'Sunmak için: `npm run build && npx astro preview --port 4173` (adres: http://localhost:4173).',
    ],
    port: 4173,
  },
};

const code = (v) => `\`${v}\``;
const top = (arr, n) => (arr || []).slice(0, n).map((x) => code(x.value)).join(', ') || '—';

function summary(rec) {
  const cap = rec.capture;
  const d = cap.design.design;
  const out = [];
  out.push(`- **Fontlar:** ${(d.fonts || []).slice(0, 4).map((f) => code(f.value)).join(' · ') || '—'}`);
  const faces = [...new Set((d.font_faces || []).filter((f) => f.status === 'loaded').map((f) => `${f.family.replace(/["']/g, '')} ${f.weight}${f.style !== 'normal' ? ' ' + f.style : ''}`))];
  if (faces.length) out.push(`- **Yüklenen font yüzleri:** ${faces.slice(0, 12).join(', ')}`);
  out.push(`- **Yazı boyutları:** ${top(d.font_sizes, 10)} · **kalınlıklar:** ${top(d.font_weights, 6)}`);
  out.push(`- **Yazı renkleri:** ${top(d.text_colors, 8)}`);
  out.push(`- **Arka planlar:** ${top(d.backgrounds, 8)}`);
  out.push(`- **Boşluklar:** ${top(d.spacing, 12)}`);
  out.push(`- **İçerik genişlikleri:** ${top(d.max_widths, 6)} · **köşeler:** ${top(d.radii, 6)}`);
  const bps = (cap.design.breakpoints || []).map((b) => `${b.query} (${b.count})`);
  out.push(`- **Kırılma noktaları:** ${bps.length ? bps.map(code).join(', ') : 'CSS\'te bulunamadı (başka kökenden stil dosyası olabilir; `assets/` içindeki CSS\'e bak)'}`);
  return out.join('\n');
}

function layoutTable(rec) {
  const lines = ['| Genişlik | Sayfa boyu | H1 | H2 | H3 | Metin | Bölüm |', '| --- | --- | --- | --- | --- | --- | --- |'];
  for (const s of rec.capture.screenshots) {
    const l = rec.capture.layouts[s.width];
    lines.push(`| ${s.width}px | ${l.page_h}px | ${l.type.h1 || '—'} | ${l.type.h2 || '—'} | ${l.type.h3 || '—'} | ${l.type.body || '—'} | ${l.blocks.length} |`);
  }
  return lines.join('\n');
}

function sections(rec) {
  const w = rec.capture.screenshots[0]?.width;
  const blocks = rec.capture.layouts[w]?.blocks || [];
  if (!blocks.length) return '';
  const lines = [`Bölümler (${w}px, yukarıdan aşağıya; ayrıntısı \`capture/capture.json\` → \`layouts.${w}.blocks\`):`, ''];
  for (const b of blocks.slice(0, 30)) {
    const bits = [`y=${b.y}`, `h=${b.h}`, `iç boşluk ${b.pad.join('/')}`];
    if (b.gap) bits.push(`aralık ${b.gap}`);
    if (b.per_row > 1) bits.push(`satırda ${b.per_row} öğe`);
    if (b.column) bits.push(`sütun max ${b.column.max_w}px`);
    if (b.background) bits.push(`arka plan ${b.background}`);
    lines.push(`- \`<${b.tag}>\`${b.heading ? ` “${b.heading}”` : ''} — ${bits.join(', ')}`);
  }
  if (blocks.length > 30) lines.push(`- … ve ${blocks.length - 30} bölüm daha`);
  return lines.join('\n');
}

// Canlı WebGL çizimleri: neredeler, ne kaydedildi, nasıl kurulmalı.
function webglSection(rec) {
  const w = rec.webgl;
  if (!w || !w.interactions?.length) return '';
  const L = ['## Canlı çizimler (WebGL): sabit resimle geçiştirme', ''];
  L.push(`Sayfada ${w.interactions.length} öğe JavaScript ve WebGL ile tarayıcıda **canlı çiziliyor**. Ekran görüntülerinde ve \`index.html\`'de bunlar yalnızca donmuş bir kare olarak görünür. Katman bu öğeleri çalışırken izledi ve nasıl çalıştıklarını \`capture/webgl/\` altına kaydetti.${w.libraries?.length ? ` Algılanan kütüphaneler: ${w.libraries.join(', ')}.` : ''}`, '');
  for (const it of w.interactions) {
    const changes = [
      it.mouse.length || it.matrices.length ? 'fareye tepki veriyor' : null,
      it.time.length ? 'zamanla kendiliğinden değişiyor' : null,
    ].filter(Boolean);
    L.push(`- **Canvas ${it.index}:** 1440px'de x=${it.rect.x}, y=${it.rect.y}, ${it.rect.w}×${it.rect.h}. ${changes.length ? changes.join(' ve ') : 'ölçülen bir hareket yok'}. Fare farklı yerlerdeyken nasıl göründüğü: \`capture/webgl/interaction/canvas-${it.index}-*.png\`.`);
  }
  const models = (w.sceneFiles || []).filter((f) => f.kind === '3B model' && f.asset);
  if (models.length) {
    L.push('');
    L.push(`Sahne bir **3B model** kullanıyor: ${models.map((f) => `\`${f.asset}\`${f.gltf?.meshes?.length ? ` (mesh: ${f.gltf.meshes.slice(0, 4).join(', ')})` : ''}${f.gltf?.draco ? ', Draco sıkıştırmalı' : ''}`).join('; ')}.`);
    L.push('- Bu dosyayı kendin modellemeye çalışma; olduğu gibi yükle (Three.js `GLTFLoader`; Draco sıkıştırmalıysa `DRACOLoader`).');
    L.push('- Malzemeyi ve ışığı gölgelendiricilere ve README\'deki uniform değerlerine göre ayarla.');
  }
  if ((w.sceneFiles || []).length) L.push('', `Sitenin JavaScript\'i ${w.sceneFiles.length} dosyayı daha ağdan yükledi (dokular, glifler, çözücüler, ses); listesi \`capture/webgl/README.md\` → “Sahnenin yüklediği dosyalar”.`);
  L.push('');
  L.push('Bu öğeleri şöyle kur:');
  L.push('1. Önce `capture/webgl/README.md` dosyasını oku. Orada her canvas için şunlar var:');
  L.push('   - kullandığı gölgelendirici programları (`capture/webgl/shaders/*.vert|.frag`, GLSL kaynağı),');
  L.push('   - ölçülen fare tepkisi: hangi uniform farenin hangi eksenine, hangi katsayıyla bağlı; hangi nesne fareyle kaç derece dönüyor ya da kayıyor,');
  L.push('   - yumuşatma süresi (lerp) ve zamanla değişen uniform\'lar (ör. `uTime`),');
  L.push('   - dokular (`capture/webgl/textures/`, `assets/`).');
  L.push('   Uniform değerlerinin ayrıntısı `capture/webgl/webgl.json` içinde.');
  L.push('2. `capture/webgl/interaction/` altındaki kareleri Read ile aç. Fare dışarıda, ortada, solda, sağda, üstte ve alttayken efektin nasıl göründüğünü gör.');
  L.push('3. Efekti aynı gölgelendiricilerle WebGL\'de yeniden kur: Three.js (`ShaderMaterial`/`RawShaderMaterial`), OGL ya da ham WebGL.');
  L.push('   - Gölgelendiricileri temel al.');
  L.push('   - Uniform\'ları besleyen JavaScript\'i (fare takibi, yumuşatma, zaman, kaydırma) README\'deki ölçümlere göre kendin yaz.');
  L.push('   - Three.js ön ekiyle başlayan gölgelendiricilerde `#define` ve yerleşik uniform satırlarını at; `ShaderMaterial` bunları kendisi ekler.');
  L.push('4. Yazı veya görsel bir dokudan çiziliyorsa aynı dokuyu kullan. Doku bir canvas\'a yazılmış metinse, `textures/` altındaki kopyası hangi font, boyut ve yerleşimle yazıldığını gösterir.');
  L.push('5. WebGL desteklenmezse ya da yüklenirken, aynı yerde düz bir görsel yedek göster. Orijinal de böyle yapıyor olabilir: `has-gl` gibi sınıflara bak.');
  L.push('6. Doğrulama aracı bu öğeler için fareyi aynı konumlara götürüp görüntüleri orijinalle karşılaştırır; sonuçlar raporun “Canlı çizimler” bölümünde.');
  return L.join('\n');
}

export function buildPrompt(rec, stackId = 'react') {
  const stack = STACKS[stackId] || STACKS.react;
  const cap = rec.capture;
  const widths = cap.screenshots.map((s) => s.width);
  const missing = cap.files.missing || [];
  const noisy = cap.screenshots.filter((s) => s.noise_tiles > 0).map((s) => `${s.width}px`);
  const date = new Date(rec.capturedAt).toLocaleString('tr-TR');
  const port = stack.port;

  const p = [];
  p.push(`# Görev: “${rec.title || rec.url}” sayfasını birebir yeniden kur`, '');
  p.push(`Bu klasör ${rec.url} adresinden ${date} tarihinde Katman ile yakalandı. Sayfayı **${stack.build}** düzenlenebilir, temiz kaynak kod olarak yeniden kur. Hedef orijinalle **birebir aynı görünüm**, yaklaşık değil. Ölçüm araçları her farkı sayıyla gösterecek.`, '');

  p.push('## Klasörde ne var', '');
  p.push('- `README.md`: tasarım özeti (renkler, fontlar, boşluklar, kırılma noktaları, her genişlikteki düzen) ve klonun orijinalle karşılaştırması. **Buradan başla.**');
  p.push('- `capture/capture.json`: ölçülmüş kesin değerler.');
  p.push('  - `design.design`: fontlar, yazı boyutları ve kalınlıkları, yazı ve arka plan renkleri (hex), boşluklar, köşe yarıçapları, gölgeler, içerik genişlikleri, `:root` CSS değişkenleri, yüklenen font yüzleri.');
  p.push('  - `design.breakpoints`: CSS\'in düzeni değiştirdiği genişlikler.');
  p.push('  - `layouts["<genişlik>"]`: o genişlikte sayfa boyu, h1/h2/h3/metin boyutları; her bölümün konumu, yüksekliği, iç boşluğu, aralığı, satır başına öğe sayısı ve içerik sütunu.');
  p.push('  - `design.outline`: başlıkların, linklerin, düğmelerin ve görsellerin CSS piksel cinsinden konumları.');
  p.push('  - `design.headings`, `design.links`, `design.forms`, `design.text`: görünen metin.');
  p.push(`- \`capture/screenshot-${widths.join('.png`, `capture/screenshot-')}.png\`: orijinalin tam sayfa görüntüleri. **Read ile açıp incele.**`);
  p.push('- `capture/noise-<genişlik>.png`: orijinalde kendiliğinden değişen yerler (beyaz kareler: karusel, video, animasyon). Bu bölgelerde piksel eşleşmesi beklenmez.');
  p.push('- `index.html` ve `assets/`: sayfanın betiksiz, dondurulmuş kopyası. Tarayıcıda açılır.');
  p.push('  - Yapıyı, metinleri ve CSS kurallarındaki gerçek değerleri buradan okuyabilirsin.');
  p.push('  - `assets/` içindeki görselleri ve font dosyalarını projene kopyalayıp kullan.');
  p.push('- `capture/check.mjs`: doğrulama aracı (aşağıda).', '');

  p.push('## Kurallar', '');
  p.push('1. **Değerleri tahmin etme.** Renkleri, fontları, yazı boyutlarını, satır yüksekliklerini, iç boşlukları, aralıkları, köşe yarıçaplarını, gölgeleri ve içerik genişliklerini `capture/capture.json` ve `assets/` içindeki CSS\'ten birebir al. Bu değerleri projenin tema token\'ları yap; bir kütüphanenin varsayılanlarını kullanma.');
  p.push('2. **Aynı fontlar:** Aynı font ailelerini, `assets/` içindeki aynı dosyalarla yükle (`@font-face`).');
  const bpList = (cap.design.breakpoints || []).map((b) => b.px + 'px');
  p.push(`3. **Aynı kırılma noktaları:** Düzen ${bpList.length ? `orijinaldeki genişliklerde (${[...new Set(bpList)].join(', ')})` : 'orijinalin değiştiği genişliklerde'} değişsin. Bölümlerin alt alta geçtiği yer, satır başına sütun sayısı ve navigasyonun mobil hâline geçtiği yer orijinalle aynı olsun. Telefonda (390px) sayfa asla yana kaymasın.`);
  p.push('4. **Metinler:** Görünen metni olduğu gibi kullan; yazımı ve Türkçe karakterleri koru.');
  p.push(`5. **Görseller:** \`assets/\` içindekileri kullan.${missing.length ? ` İndirilemeyen ${missing.length} dosya var (\`capture/capture.json\` → \`files.missing\`); bunlar için orijinal adresi kullan ya da aynı boyutta bir yer tutucu koy ve bunu söyle.` : ''}`);
  p.push('6. **Temiz kod:**');
  p.push('   - `index.html` içindeki küçültülmüş (minified) CSS paketlerini ve otomatik üretilmiş sınıf adlarını olduğu gibi yapıştırma.');
  p.push('   - Anlamlı bölümler/bileşenler ve okunur stiller yaz.');
  p.push('   - Değerleri oradan okumak serbest.');
  p.push('7. **Etkileşim:** Yakalama donmuş bir an.');
  p.push('   - Mobil menü, açılır menü, sekme, akordiyon ve karusel gibi parçaları makul bir davranışla kur.');
  p.push('   - Tahmin ettiğin her davranışı son özetinde belirt.');
  p.push(`8. **Teknoloji (${stack.label}):**`);
  for (const n of stack.notes) p.push(`   - ${n}`);
  p.push('');

  p.push('## Sayfanın özeti', '');
  p.push(summary(rec), '');
  p.push(layoutTable(rec), '');
  const sec = sections(rec);
  if (sec) p.push(sec, '');
  if (noisy.length) p.push(`Kendiliğinden değişen alanlar ${noisy.join(', ')} genişliklerinde var (karusel/animasyon). Görüntüdeki o anki karede kalabilirsin.`, '');

  const gl = webglSection(rec);
  if (gl) p.push(gl, '');

  p.push('## Çalışma şekli', '');
  p.push('1. 3–7 adımlık sade bir plan yaz (TodoWrite) ve ilerledikçe güncelle.');
  p.push('2. Okuma sırası:');
  p.push('   - önce `README.md`,');
  p.push(`   - sonra \`capture/screenshot-${widths[0]}.png\` ve diğer genişliklerin görüntüleri,`);
  p.push('   - sonra `capture/capture.json` içindeki `layouts` ve `design`,');
  p.push('   - gerekirse `index.html` ve `assets/*.css`.');
  p.push('3. Siteyi kur, derle ve hatasız çalıştır. Yerel bir sunucuda yayınla. Doğrulama aracı bitip dönebilsin diye sunucuyu arka planda başlat.');
  p.push('4. **Doğrula:** Doğrulama aracını ilk kez kullanmadan önce bu klasörün kökünde bir kez:');
  p.push('   ```');
  p.push('   npm init -y >/dev/null; npm i -D playwright');
  p.push('   # Bilgisayarda Google Chrome yoksa ayrıca: npx playwright install chromium');
  p.push('   ```');
  p.push('   Sonra her turda:');
  p.push('   ```');
  p.push(`   node capture/check.mjs http://localhost:${port}`);
  p.push('   ```');
  p.push(`   Araç siteni ${widths.join(' / ')} px genişliklerde orijinalle **aynı yöntemle** ölçer ve şunları yazar:`);
  p.push('   - genişlik başına düzen benzerliği (16 px kareler) ve algısal benzerlik (SSIM),');
  p.push('   - fark listesi: yazı boyutları; bölüm sayısı, yüksekliği, iç boşluğu ve aralığı; satır başına öğe sayısı; yatay taşma; sayfa hataları.');
  p.push('   Sonuçlar `checks/report.md` dosyasına, görüntüler `checks/build-<genişlik>.png` ve `checks/diff-<genişlik>.png` olarak kaydedilir (diff\'te beyaz = farklı bölge).');
  p.push('5. **Düzelt ve tekrarla:**');
  p.push('   - En büyük farklardan başla.');
  p.push('   - `checks/build-<genişlik>.png` ile `capture/screenshot-<genişlik>.png`\'yi Read ile karşılaştır.');
  p.push('   - Tekrar ölç.');
  p.push('   - Hedef: her genişlikte düzen ve algısal benzerlik **en az %95** olsun; fark listesi boş olsun ya da her kalan fark açıklanmış olsun.');
  p.push('   - En fazla 6 tur dene. İki tur üst üste iyileşmeyen bir fark için uğraşmayı bırak ve nedenini not et.');
  p.push('6. **Bitirirken** 3–5 sade cümleyle şunları yaz:');
  p.push('   - ne kurduğun ve nasıl çalıştırılacağı,');
  p.push('   - son puanlar,');
  p.push('   - orijinalden kalan farklar ve nedenleri,');
  p.push('   - tahmin ettiğin davranışlar.');
  p.push('');
  p.push('> Bu kopya kişisel inceleme ve öğrenme içindir. Başkasına ait bir siteyi yayınlamadan önce hak sahibinin iznini almak gerekir.', '');
  return p.join('\n');
}
