// Not Defteri şablon galerisi: sayfa ve veri tabanı şablonları (sayfa ağacı).
// Metin şablonları noteCore.js TEMPLATES içindedir; buradakiler alt sayfa ya da
// veri tabanı içerir. POST /api/tools/notes/tree ile açılır.
//
// Saf JavaScript; aynı dosya masaüstünde de vardır (elitlig-mac
// renderer/src/lib/pageTemplates.js).
import { TEMPLATES, fromTemplate } from "./noteCore";

const pad = (n) => String(n).padStart(2, "0");
const day = (now, plus) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + plus); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const opt = (id, name, color) => ({ id, name, color });
const status = (id = "durum", name = "Durum", options = [opt("yapilacak", "Yapılacak", "gray"), opt("suruyor", "Sürüyor", "blue"), opt("bitti", "Bitti", "green")]) => ({ id, name, type: "status", options });
const view = (id, name, type, extra = {}) => ({ id, name, type, ...extra });
const db = (title, emoji, properties, views, children = [], extra = {}) => ({ title, emoji, page_type: "database", db_config: { properties, views }, children, ...extra });
const row = (title, props = {}, extra = {}) => ({ title, props, ...extra });

const tasks = (now, list) => db("Yapılacaklar", "✅",
  [status(), { id: "sorumlu", name: "Sorumlu", type: "person" }, { id: "tarih", name: "Son tarih", type: "date" }],
  [view("pano", "Pano", "board", { group: "durum" }), view("tablo", "Tablo", "table", { sorts: [{ prop: "tarih", dir: "asc" }] }), view("takvim", "Takvim", "calendar", { date: "tarih" })],
  list.map(([title, plus]) => row(title, { durum: "yapilacak", tarih: day(now, plus) })));

export const PAGE_TEMPLATES = [
  {
    key: "sponsors", label: "Sponsor listesi", emoji: "🤝", cover: "grad:altin", group: "Veri tabanı", description: "Görüşülen firmalar, teklif tutarı, aşama ve sonraki arama.",
    build: () => db("Sponsor listesi", "🤝", [
      status("asama", "Aşama", [opt("aday", "Aday", "gray"), opt("gorusuluyor", "Görüşülüyor", "blue"), opt("teklif", "Teklif verildi", "yellow"), opt("anlasildi", "Anlaşıldı", "green"), opt("olumsuz", "Olumsuz", "red")]),
      { id: "tutar", name: "Teklif", type: "number", format: "try" },
      { id: "yetkili", name: "Yetkili", type: "text" },
      { id: "telefon", name: "Telefon", type: "phone" },
      { id: "eposta", name: "E-posta", type: "email" },
      { id: "sonraki", name: "Sonraki arama", type: "date" },
      { id: "sorumlu", name: "Sorumlu", type: "person" },
    ], [view("tablo", "Tablo", "table", { calc: { tutar: "sum", title: "count" } }), view("pano", "Aşamalar", "board", { group: "asama" }), view("arama", "Aranacaklar", "list", { filters: [{ prop: "sonraki", op: "not_empty", value: null }], sorts: [{ prop: "sonraki", dir: "asc" }] })],
    [row("Örnek firma", { asama: "aday" })]),
  },
  {
    key: "content", label: "İçerik takvimi", emoji: "📣", cover: "grad:mor", group: "Veri tabanı", description: "Paylaşımlar, kanal, tarih ve hazırlık durumu.",
    build: (now) => db("İçerik takvimi", "📣", [
      { id: "tarih", name: "Yayın tarihi", type: "date" },
      status("durum", "Durum", [opt("fikir", "Fikir", "gray"), opt("hazirlaniyor", "Hazırlanıyor", "blue"), opt("onayda", "Onayda", "yellow"), opt("yayinda", "Yayında", "green")]),
      { id: "kanal", name: "Kanal", type: "multi", options: [opt("instagram", "Instagram", "pink"), opt("youtube", "YouTube", "red"), opt("tiktok", "TikTok", "gray"), opt("site", "Site", "purple")] },
      { id: "sorumlu", name: "Sorumlu", type: "person" },
      { id: "baglanti", name: "Bağlantı", type: "url" },
    ], [view("takvim", "Takvim", "calendar", { date: "tarih" }), view("pano", "Pano", "board", { group: "durum" }), view("tablo", "Tablo", "table", { sorts: [{ prop: "tarih", dir: "asc" }] })],
    [row("Haftanın maç programı", { tarih: day(now, 1), durum: "fikir", kanal: ["instagram"] }), row("Haftanın golleri", { tarih: day(now, 4), durum: "fikir", kanal: ["instagram", "youtube"] })]),
  },
  {
    key: "visits", label: "Saha ziyaretleri", emoji: "🏟️", cover: "grad:cim", group: "Veri tabanı", description: "Gezilen sahalar, ücret, olanaklar ve karar.",
    build: () => db("Saha ziyaretleri", "🏟️", [
      status("karar", "Karar", [opt("gorulecek", "Görülecek", "gray"), opt("uygun", "Uygun", "green"), opt("beklemede", "Beklemede", "yellow"), opt("uygun-degil", "Uygun değil", "red")]),
      { id: "ziyaret", name: "Ziyaret", type: "date" },
      { id: "ucret", name: "Saat ücreti", type: "number", format: "try" },
      { id: "olanak", name: "Olanaklar", type: "multi", options: [opt("soyunma", "Soyunma odası", "blue"), opt("dus", "Duş", "blue"), opt("isik", "Aydınlatma", "yellow"), opt("otopark", "Otopark", "gray"), opt("yayin", "Yayın yeri", "purple"), opt("tribun", "Tribün", "orange")] },
      { id: "yetkili", name: "Yetkili", type: "text" },
      { id: "telefon", name: "Telefon", type: "phone" },
    ], [view("tablo", "Tablo", "table", { calc: { ucret: "avg" } }), view("galeri", "Galeri", "gallery"), view("pano", "Karar", "board", { group: "karar" })],
    [row("Örnek saha", { karar: "gorulecek" }, { body: "## Zemin ve ölçüler\n\n\n## Değerlendirme\n" })]),
  },
  {
    key: "tournament", label: "Turnuva hazırlığı", emoji: "🏆", cover: "grad:gece", group: "Sayfa seti", description: "Plan sayfası, yapılacaklar, takım kayıtları ve bütçe birlikte.",
    build: (now) => ({
      title: "Turnuva hazırlığı", emoji: "🏆", cover: "grad:gece", tags: ["turnuva"],
      body: "> [!info] Ayrıntılar alttaki sayfalarda: yapılacaklar, takımlar ve bütçe.\n\n## Özet\n**Tarih:** \n**Saha:** \n**Takım sayısı:** \n\n## Kurallar\n- \n\n## Notlar\n",
      children: [
        tasks(now, [["Sahayı kesinleştir", 3], ["Hakemleri ayarla", 7], ["Kupa ve madalyaları sipariş et", 10], ["Afişi paylaş", 5], ["Fikstürü çek", 14]]),
        db("Katılan takımlar", "👕", [{ id: "takim", name: "Takım", type: "team" }, status("kayit", "Kayıt", [opt("arandi", "Arandı", "gray"), opt("bekliyor", "Bekliyor", "yellow"), opt("onayladi", "Onayladı", "green")]), { id: "odedi", name: "Ücret ödendi", type: "checkbox" }, { id: "iletisim", name: "İletişim", type: "phone" }], [view("tablo", "Tablo", "table", { calc: { title: "count", odedi: "checked" } }), view("pano", "Kayıt durumu", "board", { group: "kayit" })]),
        db("Bütçe", "💰", [{ id: "tur", name: "Tür", type: "select", options: [opt("gelir", "Gelir", "green"), opt("gider", "Gider", "red")] }, { id: "tutar", name: "Tutar", type: "number", format: "try" }, { id: "odendi", name: "Ödendi", type: "checkbox" }], [view("tablo", "Tablo", "table", { group: "tur", calc: { tutar: "sum" } })], [row("Saha kirası", { tur: "gider" }), row("Hakem ücreti", { tur: "gider" }), row("Katılım ücretleri", { tur: "gelir" })]),
      ],
    }),
  },
  {
    key: "weekly", label: "Haftalık iş panosu", emoji: "🗂️", cover: "grad:deniz", group: "Veri tabanı", description: "Haftanın işleri: durum, sorumlu, öncelik ve gün.",
    build: () => db("Haftalık iş panosu", "🗂️", [
      status(), { id: "oncelik", name: "Öncelik", type: "select", options: [opt("yuksek", "Yüksek", "red"), opt("normal", "Normal", "blue"), opt("dusuk", "Düşük", "gray")] },
      { id: "gun", name: "Gün", type: "date" }, { id: "sorumlu", name: "Sorumlu", type: "person" },
    ], [view("pano", "Pano", "board", { group: "durum" }), view("hafta", "Bu hafta", "table", { filters: [{ prop: "gun", op: "this_week", value: null }], sorts: [{ prop: "gun", dir: "asc" }] }), view("takvim", "Takvim", "calendar", { date: "gun" })]),
  },
  {
    key: "decisions", label: "Karar kaydı", emoji: "⚖️", cover: "grad:kum", group: "Veri tabanı", description: "Alınan kararlar, gerekçesi, tarihi ve takip durumu.",
    build: (now) => db("Karar kaydı", "⚖️", [
      { id: "tarih", name: "Karar tarihi", type: "date" }, { id: "alan", name: "Konu", type: "select", options: [opt("lig", "Lig", "blue"), opt("disiplin", "Disiplin", "red"), opt("mali", "Mali", "green"), opt("medya", "Medya", "pink")] },
      { id: "katilan", name: "Katılanlar", type: "person" }, status("uygulama", "Uygulama", [opt("bekliyor", "Bekliyor", "gray"), opt("uygulaniyor", "Uygulanıyor", "blue"), opt("tamam", "Tamamlandı", "green")]),
    ], [view("tablo", "Tablo", "table", { sorts: [{ prop: "tarih", dir: "desc" }] }), view("liste", "Liste", "list")],
    [row("Örnek karar", { tarih: day(now, 0), uygulama: "bekliyor" }, { body: "## Karar\n\n\n## Gerekçe\n\n\n## Sonraki adım\n- [ ] \n" })]),
  },
];

/** Galeri: hazır sayfa setleri + metin şablonları. */
export const GALLERY = [
  ...PAGE_TEMPLATES,
  ...TEMPLATES.filter((t) => t.key !== "blank").map((t) => ({ key: t.key, label: t.label, emoji: t.emoji, group: "Not", description: t.description, note: true, build: (now) => fromTemplate(t.key, now) })),
];
/** Şablonun açılacak sayfa ağacı. */
export function templateTree(key, now = new Date()) {
  const t = GALLERY.find((x) => x.key === key);
  if (!t) return null;
  const tree = t.build(now);
  return t.cover && !tree.cover ? { ...tree, cover: t.cover } : tree;
}

/** Hazır kapaklar: "grad:<ad>". */
export const COVERS = [
  { key: "mor", label: "Mor", css: "linear-gradient(120deg,#6d28d9,#c026d3 60%,#f472b6)" },
  { key: "gece", label: "Gece", css: "linear-gradient(120deg,#1e1b4b,#4c1d95 55%,#7c3aed)" },
  { key: "gunbatimi", label: "Gün batımı", css: "linear-gradient(120deg,#f97316,#ec4899 60%,#8b5cf6)" },
  { key: "altin", label: "Altın", css: "linear-gradient(120deg,#b45309,#f59e0b 55%,#fde68a)" },
  { key: "cim", label: "Çim", css: "linear-gradient(120deg,#14532d,#16a34a 60%,#a3e635)" },
  { key: "deniz", label: "Deniz", css: "linear-gradient(120deg,#1e3a8a,#2563eb 50%,#22d3ee)" },
  { key: "mercan", label: "Mercan", css: "linear-gradient(120deg,#be123c,#fb7185 60%,#fed7aa)" },
  { key: "nane", label: "Nane", css: "linear-gradient(120deg,#0f766e,#2dd4bf 60%,#ccfbf1)" },
  { key: "kum", label: "Kum", css: "linear-gradient(120deg,#d6c3a5,#eadfcb 55%,#f7f1e6)" },
  { key: "duman", label: "Duman", css: "linear-gradient(120deg,#334155,#64748b 60%,#cbd5e1)" },
];
/** Kapağın CSS arka planı: { background | backgroundImage, backgroundPosition }. */
export function coverStyle(cover) {
  if (!cover) return null;
  if (cover.startsWith("grad:")) { const c = COVERS.find((x) => x.key === cover.slice(5)) || COVERS[0]; return { background: c.css }; }
  const [url, y] = cover.split("#y=");
  return { backgroundImage: `url("${url.replace(/["\\]/g, "")}")`, backgroundSize: "cover", backgroundPosition: `50% ${Math.min(100, Number(y ?? 50) || 0)}%` };
}
