// Ekipman sayımı ve etiket okutma: saf yardımcılar. Web'deki
// tools/equipment/countUtils.js ile aynı mantık.
import { esc, fmtDateTime, foldTr, num } from "./equipmentUtils";

/** Okutulan metinden etiket no: QR'daki adresin sonundaki etiket ya da metnin kendisi. */
export const codeFromScan = (value) => {
  const text = String(value || "").trim();
  const m = text.match(/\/ekipman\/([^/?#\s]+)/i);
  if (!m) return text;
  try { return decodeURIComponent(m[1]); } catch { return m[1]; }
};

/** Koda (etiket no / barkod / QR adresi) uyan sayım satırı. */
export const findCountLine = (lines = [], value) => {
  const code = foldTr(codeFromScan(value));
  if (!code) return null;
  return lines.find((l) => foldTr(l.asset_tag) === code || (l.barcode && foldTr(l.barcode) === code)) || null;
};

/** Satır durumu: pending | ok | missing | extra */
export const lineState = (l) => {
  if (l.counted == null) return "pending";
  const diff = Number(l.counted) - Number(l.expected);
  return diff === 0 ? "ok" : diff < 0 ? "missing" : "extra";
};
export const LINE_STATES = { pending: "Sayılmadı", ok: "Tamam", missing: "Eksik", extra: "Fazla" };

/** view: all | pending | diff (eksik ve fazla) */
export const filterLines = (lines = [], view = "all", q = "") => {
  const needle = foldTr(q.trim());
  return lines.filter((l) => {
    const state = lineState(l);
    if (view === "pending" && state !== "pending") return false;
    if (view === "diff" && state !== "missing" && state !== "extra") return false;
    return !needle || foldTr(`${l.name} ${l.asset_tag} ${l.barcode} ${l.location}`).includes(needle);
  });
};

/** Sayım farkı: +3 / −2 (sayılmadıysa boş). */
export const diffText = (l) => {
  if (l.counted == null) return "";
  const d = Math.round((Number(l.counted) - Number(l.expected)) * 100) / 100;
  return d === 0 ? "0" : `${d > 0 ? "+" : "−"}${num(Math.abs(d))}`;
};

/** Sayım tutanağı (yazdır / PDF): fark olanlar üstte, tam liste altta, imza alanı. */
export function countReportHtml(count, { org = "Elitlig", autoPrint = true } = {}) {
  const lines = count.lines || [];
  const t = count.totals || {};
  const row = (l) => `<tr><td><b>${esc(l.asset_tag)}</b></td><td>${esc(l.name)}</td><td>${esc(l.location || "—")}</td><td class="r">${esc(num(l.expected))}</td><td class="r">${l.counted == null ? "—" : esc(num(l.counted))}</td><td class="r">${esc(diffText(l) || "—")}</td></tr>`;
  const table = (rows) => `<table><thead><tr><th>Etiket no</th><th>Ekipman</th><th>Konum</th><th class="r">Beklenen</th><th class="r">Sayılan</th><th class="r">Fark</th></tr></thead><tbody>${rows.map(row).join("")}</tbody></table>`;
  const diff = filterLines(lines, "diff");
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Sayım tutanağı</title><style>
*{box-sizing:border-box}body{font-family:-apple-system,"Segoe UI",Inter,Arial,sans-serif;color:#111827;margin:0;padding:24px;font-size:12px}h1{font-size:20px;margin:0 0 4px}h2{font-size:13px;margin:18px 0 8px}
.m{color:#6b7280}table{width:100%;border-collapse:collapse}th,td{border:1px solid #d1d5db;padding:5px 8px;text-align:left}th{background:#f3f4f6;font-size:11px}.r{text-align:right}tr{break-inside:avoid}
.s{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:28px;break-inside:avoid}.s div{border-top:1px solid #9ca3af;padding-top:4px;margin-top:40px;color:#6b7280}@media print{body{padding:0}}@page{margin:14mm}</style></head><body>
<h1>Sayım tutanağı</h1><div class="m">${esc(org)} · ${esc(count.title)} · ${esc(fmtDateTime(count.finished_at || count.created_at))}</div>
<p>${t.items || 0} ekipmandan ${t.counted || 0} tanesi sayıldı: ${t.ok || 0} tamam, ${t.missing || 0} eksik, ${t.extra || 0} fazla.</p>
${diff.length ? `<h2>Fark olanlar</h2>${table(diff)}` : ""}<h2>Sayım listesi</h2>${table(lines)}
<div class="s"><div>Sayan · Ad Soyad / İmza</div><div>Onaylayan · Ad Soyad / İmza</div></div>
${autoPrint ? "<script>window.onload=function(){setTimeout(function(){window.print()},150)}</script>" : ""}</body></html>`;
}
