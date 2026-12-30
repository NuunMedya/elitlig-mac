// Yayın Stüdyosu · SPONSOR YAYINI kuralları (saf): webde yüklenen içerik + ne zaman gösterileceği.
//   sponsors[].broadcastMedia: { id, format, type, url, posterUrl, durationSec, name }  (sunucu)
//   kural: { minutes: [10, 25], every: 0|5|10|15, half, end }   (bu bilgisayarda, içerik başına)
export const SPONSOR_FORMATS = Object.freeze({ lower_third: "Alt bant", fullscreen: "Tam ekran", card: "Köşe kartı" });
export const EVERY_STEPS = Object.freeze([0, 5, 10, 15]);
export const MAX_AIR_SEC = 120;

export function sponsorItems(sponsors) {
  const out = [];
  for (const s of sponsors || []) {
    for (const m of Array.isArray(s.broadcastMedia) ? s.broadcastMedia : []) {
      if (!m?.url || !SPONSOR_FORMATS[m.format] || !["image", "video"].includes(m.type)) continue;
      out.push({
        key: `${s.id}:${m.id}`, sponsorId: s.id, sponsor: s.name || "Sponsor", name: m.name || "", format: m.format, type: m.type, url: m.url, posterUrl: m.posterUrl || null,
        durationSec: Math.max(0, Math.min(MAX_AIR_SEC, Number(m.durationSec) || 0)),
      });
    }
  }
  return out;
}

export function normalizeRule(r) {
  const minutes = [...new Set((Array.isArray(r?.minutes) ? r.minutes : []).map(Number).filter((n) => Number.isInteger(n) && n > 0 && n <= 150))].sort((a, b) => a - b).slice(0, 12);
  return { minutes, every: EVERY_STEPS.includes(Number(r?.every)) ? Number(r.every) : 0, half: Boolean(r?.half), end: Boolean(r?.end) };
}
/** "10, 25 40" → [10, 25, 40]. */
export const parseMinutes = (text) => normalizeRule({ minutes: String(text || "").split(/[^\d]+/).filter(Boolean) }).minutes;
export const hasRule = (r) => { const n = normalizeRule(r); return Boolean(n.minutes.length || n.every || n.half || n.end); };
export function ruleText(r) {
  const n = normalizeRule(r);
  const parts = [];
  if (n.minutes.length) parts.push(`${n.minutes.join(", ")}. dakikada`);
  if (n.every) parts.push(`${n.every} dakikada bir`);
  if (n.half) parts.push("devre arasında");
  if (n.end) parts.push("maç sonunda");
  if (!parts.length) return "Yalnız elle";
  const t = parts.join(", ");
  return t.charAt(0).toLocaleUpperCase("tr-TR") + t.slice(1);
}

/** Maçın o anı: { minute, running, phase }. prev yoksa (uygulama yeni açıldı) hiçbir şey tetiklenmez. */
export function dueItems(items, rules, prev, cur) {
  if (!prev || !cur) return [];
  return (items || []).filter((i) => {
    const r = normalizeRule(rules?.[i.key]);
    if (r.half && cur.phase === "halftime" && prev.phase !== "halftime") return true;
    if (r.end && cur.phase === "finished" && prev.phase !== "finished") return true;
    // Saat elle ileri / geri alındıysa aradaki dakikalar topluca tetiklenmez.
    if (!cur.running || cur.minute !== prev.minute + 1) return false;
    return r.minutes.includes(cur.minute) || (r.every > 0 && cur.minute % r.every === 0);
  });
}
/** İçeriğin yayında kalma süresi (sn): görselde varsayılan 10; videoda 0 = videonun kendisi. */
export const airSeconds = (item, videoSec = 0) => (item.durationSec || (item.type === "video" ? Math.min(MAX_AIR_SEC, Math.max(1, videoSec || 15)) : 10));
