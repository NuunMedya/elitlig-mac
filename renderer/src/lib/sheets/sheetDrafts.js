// Tablolar: kaydedilmemiş değişikliklerin tarayıcıda yedeği ve bekleyen
// kayıtların kaydı.
//
// Her değişiklik anında yerel taslağa yazılır; sunucuya kaydedilince silinir.
// Sekme kapanır, sayfa yenilenir ya da bağlantı koparsa dosya yeniden
// açıldığında taslak geri yüklenir ve kaydedilir. Düzenleyiciden çıkarken
// başlayan kayıt bitmeden aynı dosya yeniden açılırsa önce o kayıt beklenir;
// böylece eski sürüm yüklenip yeni değerleri ezemez.

const KEY = (id) => `tools:sheet-draft:${id}`;
const pending = new Map();

/** baseBook (son eşitlenen hâl) sığarsa saklanır; geri yüklerken başkasının değişikliği ezilmez. */
export function saveDraft(id, book, baseVersion, baseBook = null) {
  const at = Date.now();
  for (const extra of baseBook ? [{ baseBook }, {}] : [{}]) {
    try {
      localStorage.setItem(KEY(id), JSON.stringify({ book, baseVersion, at, ...extra }));
      return true;
    } catch { /* kota: tabansız yeniden denenir */ }
  }
  return false;
}

export function readDraft(id) {
  try {
    const raw = localStorage.getItem(KEY(id));
    if (!raw) return null;
    const draft = JSON.parse(raw);
    return draft && draft.book && Array.isArray(draft.book.sheets) ? draft : null;
  } catch {
    return null;
  }
}

export function clearDraft(id) {
  try { localStorage.removeItem(KEY(id)); } catch { /* özel pencere */ }
}

/** Dosya için süren kaydı kaydeder; bitince kendiliğinden düşer. */
export function trackSave(id, promise) {
  const key = String(id);
  const wrapped = promise.catch(() => {}).finally(() => { if (pending.get(key) === wrapped) pending.delete(key); });
  pending.set(key, wrapped);
  return promise;
}

/** Dosyanın süren kaydı varsa bitmesini bekler. */
export const waitForSave = (id) => pending.get(String(id)) || Promise.resolve();
