// Rehber → Takımlar: takım rehberi bilgisinin saf yardımcıları (etkin iletişim,
// kayıt türü süzgeçleri, dışa aktarma satırları).
// Bu dosya sitede (tools/contacts/teamDirectoryCore.js) ve masaüstünde
// (renderer/src/lib/teamDirectoryCore.js) aynıdır; birini değiştirirken diğerini de güncelleyin.

/** Yönetimin girdiği iletişim bilgisi yetkilinin hesabındakinin önüne geçer. */
export const effectiveContact = (team) => ({
  name: team?.contact?.contact_name || team?.manager?.name || team?.captains?.[0]?.name || "",
  phone: team?.contact?.phone || team?.manager?.phone || team?.captains?.[0]?.phone || "",
  phone2: team?.contact?.phone2 || "",
  whatsapp: team?.contact?.whatsapp || "",
  email: team?.contact?.email || team?.manager?.email || team?.captains?.[0]?.email || "",
});
export const hasContact = (c) => Boolean(c.phone || c.phone2 || c.whatsapp || c.email);

const ORIGIN_SHORT = { created: "Yetkili oluşturdu", claimed: "Yetkili sahiplendi", unmanaged: "Yetkili hesabı yok" };
export const originLabel = (key) => ORIGIN_SHORT[key] || "";
/** Süzgeç çipleri: tümü, kayıt türleri ve iletişimi eksik olanlar (sayılarıyla). */
// Kaydı olmayan süzgeç gösterilmez; şerit kısa kalsın.
export function directoryFilters(counts) {
  if (!counts) return [];
  return [
    { key: "", label: "Tümü", count: counts.total },
    ...Object.entries(ORIGIN_SHORT).map(([key, label]) => ({ key, label, count: counts[key] || 0 })),
    { key: "missing", label: "İletişimi eksik", count: counts.missing_contact || 0 },
  ].filter((f) => !f.key || f.count > 0);
}
/** Seçilen çipi sunucu süzgecine çevirir. */
export const filterParams = (key) => (key === "missing" ? { missing_contact: 1 } : key ? { origin: key } : {});

const day = (value) => (value ? new Date(value).toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
export const EXPORT_HEAD = ["Takım", "İl", "Lig", "Yetkili", "Kullanıcı adı", "İletişim kişisi", "Telefon", "Telefon 2", "WhatsApp", "E-posta", "Kayıt", "Kayıt türü", "Etiketler", "Not sayısı"];
export function exportRows(items, catalog = []) {
  const names = new Map(catalog.map((t) => [t.key, t.label]));
  return items.map((t) => {
    const c = effectiveContact(t);
    return [t.team_name, t.city || "", t.league || "", t.manager?.name || "", t.manager?.username || "", c.name, c.phone, c.phone2, c.whatsapp, c.email, day(t.created_at), originLabel(t.origin), (t.tags || []).map((k) => names.get(k) || k).join(", "), t.notes?.length || 0];
  });
}
const cell = (v) => {
  // Formül gibi başlayan metin tabloda çalıştırılmasın.
  const s = /^[=+\-@\t\r]/.test(String(v ?? "")) && !/^\+?[\d\s()-]+$/.test(String(v)) ? `'${v}` : String(v ?? "");
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const directoryCsv = (items, catalog) => `\uFEFF${[EXPORT_HEAD, ...exportRows(items, catalog)].map((r) => r.map(cell).join(";")).join("\r\n")}`;

/** İle göre sıralı listede il başlıkları: [{ city, items }] */
export function groupByCity(items) {
  const groups = [];
  (items || []).forEach((t) => {
    const city = t.city || "İl belirtilmemiş";
    const last = groups[groups.length - 1];
    if (last?.city === city) last.items.push(t); else groups.push({ city, items: [t] });
  });
  return groups;
}
