// Panorama · İÇERİK KİTAPLIĞI: yayına verilebilen her şey tek listede (kart türleri + web sahneleri).
import { CARD_KINDS } from "./model";
import { missingParams } from "./webScenes";

export const LIB_GROUPS = Object.freeze([["mac", "Maçlar"], ["lig", "Lig"], ["takim", "Takımlar"], ["oyuncu", "Oyuncular"], ["program", "Program"], ["sponsor", "Sponsor"]]);
const OF_KIND = {
  live: "mac", today: "mac", fixtures: "mac", results: "mac", motw: "mac", scoreboard: "mac",
  standings: "lig", numbers: "lig", city: "lig", cities: "lig",
  form: "takim", attack: "takim", team: "takim", compare: "takim",
  scorers: "oyuncu", assists: "oyuncu", mvp: "oyuncu", weekly: "oyuncu",
  sponsors: "sponsor", promo: "sponsor",
};
const OF_WEB = { "Maç": "mac", "Lig": "lig", "Takım İstatistiği": "takim", "Sıralama": "oyuncu", "Profil": "oyuncu", "Karşılaştırma": "oyuncu", "Piyasa": "oyuncu", "Ödül": "oyuncu", "Disiplin": "oyuncu" };
/** Aynı içeriğin hazır kartı olan web sahneleri kitaplıkta ikinci kez görünmez. */
const TWIN = new Set(["puan_tablosu", "fikstur", "sonuclar", "gol_kralligi", "asist_kralligi", "puan_kralligi", "haftanin_enleri", "duyuru", "takim_karsilastirma"]);

/** [{ id, kind, scene?, label, icon, group }] — önce kart türleri, sonra web sahneleri. */
export function buildLibrary(scenes = []) {
  return [
    ...CARD_KINDS.filter((k) => k.key !== "web").map((k) => ({ id: k.key, kind: k.key, label: k.label, icon: k.icon, group: OF_KIND[k.key] || "program" })),
    ...scenes.filter((s) => !TWIN.has(s.key)).map((s) => ({ id: `web:${s.key}`, kind: "web", scene: s.key, label: s.label, icon: "overview", group: /^takim_/.test(s.key) ? "takim" : OF_WEB[s.group] || "program" })),
  ];
}
export function searchLibrary(list, q) {
  const n = String(q || "").trim().toLocaleLowerCase("tr-TR");
  return n ? list.filter((x) => x.label.toLocaleLowerCase("tr-TR").includes(n)) : list;
}
/** Kart yayına verilebilir mi; değilse ne eksik (kısa cümle). */
export function cardMissing(card, scene, scope) {
  if (card.kind === "web") return missingParams(scene, card.opts, scope).length ? "Önce aşağıdan seçimini yap." : "";
  const o = card.opts || {};
  if (card.kind === "notice" || card.kind === "text") return String(o.text || o.title || "").trim() && (card.kind === "text" || String(o.text || "").trim()) ? "" : "Önce metni yaz.";
  if (card.kind === "poll") return String(o.question || "").trim() ? "" : "Önce soruyu yaz.";
  if (card.kind === "slides") return o.items?.length ? "" : "Önce görsel ya da video ekle.";
  if (card.kind === "promo") return o.items?.length || o.name || o.logo ? "" : "Önce sponsorun adını, logosunu ya da görselini ekle.";
  if (card.kind === "social") return o.text || o.title || o.image ? "" : "Önce gönderi bağlantısını ekle.";
  if (card.kind === "countdown") return o.target ? "" : "Önce tarihi ve saati seç.";
  if (card.kind === "cities") return o.cityIds?.length > 1 ? "" : "En az iki il seç.";
  return "";
}
