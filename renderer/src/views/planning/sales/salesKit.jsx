// Satış masasının MASAÜSTÜ uyarlaması: istek (hata ayrıntısıyla) ve dosya
// okuma. Aynı adlı dosya sitede kendi karşılığını verir; klasördeki diğer
// dosyalar iki tarafta aynıdır.
import { request as send } from "../../../api";

const BASE = "/api/match-requests/admin/sales";

/** method, path, { query, body }; hata: message, status, code, details. Yazmalar kuyruğa alınmaz: saat ve sıra sunucuda o an denetlenir. */
export async function request(method, path, { query = {}, body } = {}) {
  const clean = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== "" && value !== null && value !== undefined));
  const res = await send({ method: method.toUpperCase(), path: `${BASE}${path}`, query: clean, ...(method === "get" ? {} : { body, queue: false }) });
  if (res.ok) return res.data || {};
  const message = res.offline ? "Çevrimdışısınız. Satış masası için internet bağlantısı gerekir." : /^Endpoint not found/.test(res.error?.message || "") ? "Satış masası sunucu güncellenince açılacak." : res.error?.message || "İşlem tamamlanamadı. Yeniden deneyin.";
  throw Object.assign(new Error(message), { status: res.error?.status, code: res.error?.code, details: res.error?.details, offline: res.offline });
}

/** Excel / CSV dosyası → satır dizisi (ilk dolu sayfa). */
export async function readTable(file) {
  const [{ importFile }, { sheetRows }] = await Promise.all([import("../../../lib/sheets/importFile"), import("./sheetRows")]);
  const { book } = await importFile(file.name, await file.arrayBuffer());
  return sheetRows(book);
}
