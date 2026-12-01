// Yakalamalar IndexedDB'de tutulur: chrome.storage'ın boyut sınırına takılmaz ve
// eklentinin tüm sayfaları (arka plan, açılır pencere, görüntüleyici, offscreen) aynı
// kökeni paylaşır. Hareket kaydının sekme videosu, JSON'u şişirmemek için ayrı bir
// depoda (media) aynı kimlikle Blob olarak saklanır.
const DB_NAME = 'katman';
const STORE = 'captures';
const MEDIA = 'media';
// Site klonları: HTML şablonu, dosyalar (Blob), ekran görüntüleri ve ölçümler.
const CLONES = 'clones';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 3);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      if (e.oldVersion < 1) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('capturedAt', 'capturedAt');
      }
      if (e.oldVersion < 2) db.createObjectStore(MEDIA, { keyPath: 'id' });
      if (e.oldVersion < 3) db.createObjectStore(CLONES, { keyPath: 'id' }).createIndex('capturedAt', 'capturedAt');
    };
    req.onsuccess = () => {
      // Başka bir sayfa şemayı yükseltirken eski bağlantı onu engellemesin.
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  });
}

async function tx(stores, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    const result = fn(t);
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = () => reject(t.error);
  });
}

export function saveCapture(record) {
  return tx(STORE, 'readwrite', (t) => t.objectStore(STORE).put(record));
}

export function getCapture(id) {
  return tx(STORE, 'readonly', (t) => t.objectStore(STORE).get(id));
}

export function deleteCapture(id) {
  return tx([STORE, MEDIA], 'readwrite', (t) => {
    t.objectStore(STORE).delete(id);
    t.objectStore(MEDIA).delete(id);
  });
}

// { id, blob, mimeType, bytes }
export function saveMedia(record) {
  return tx(MEDIA, 'readwrite', (t) => t.objectStore(MEDIA).put(record));
}

export function getMedia(id) {
  return tx(MEDIA, 'readonly', (t) => t.objectStore(MEDIA).get(id));
}

export function deleteMedia(id) {
  return tx(MEDIA, 'readwrite', (t) => t.objectStore(MEDIA).delete(id));
}

// Belgenin kendisini taşımadan, listeleme için özet döndürür.
export async function listCaptures(limit = 20) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const out = [];
    const req = db.transaction(STORE).objectStore(STORE).index('capturedAt').openCursor(null, 'prev');
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur || out.length >= limit) return resolve(out);
      const { doc, ...summary } = cur.value;
      out.push(summary);
      cur.continue();
    };
    req.onerror = () => reject(req.error);
  });
}

// ------------------------------------------------------------------ klonlar

export function saveClone(record) {
  return tx(CLONES, 'readwrite', (t) => t.objectStore(CLONES).put(record));
}

export function getClone(id) {
  return tx(CLONES, 'readonly', (t) => t.objectStore(CLONES).get(id));
}

export function deleteClone(id) {
  return tx(CLONES, 'readwrite', (t) => t.objectStore(CLONES).delete(id));
}

// Kaydın bir kısmını günceller (oku + birleştir + yaz, tek işlemde).
export function updateClone(id, patch) {
  return tx(CLONES, 'readwrite', (t) => {
    const store = t.objectStore(CLONES);
    const req = store.get(id);
    req.onsuccess = () => {
      if (req.result) store.put({ ...req.result, ...patch });
    };
  });
}

export async function listClones(limit = 20) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const out = [];
    const req = db.transaction(CLONES).objectStore(CLONES).index('capturedAt').openCursor(null, 'prev');
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur || out.length >= limit) return resolve(out);
      const v = cur.value;
      out.push({ id: v.id, capturedAt: v.capturedAt, url: v.url, title: v.title, mode: 'clone', files: v.files?.length || 0, bytes: v.bytes || 0, score: v.score ?? null });
      cur.continue();
    };
    req.onerror = () => reject(req.error);
  });
}
