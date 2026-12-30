// Muhasebe çıktıları (saf): yazdırılacak / PDF olacak HTML ve Excel sayfası modeli.
import { formatIban, methodLabel } from "./booksUtils";

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const tl = (v) => `${(Number(v) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;
export const trDate = (d) => (d ? String(d).slice(0, 10).split("-").reverse().join(".") : "");
const br = (v) => esc(v).replace(/\n/g, "<br>");

const PAGE = `*{box-sizing:border-box}@page{size:A4;margin:14mm}body{margin:0;padding:24px;font:12px/1.5 Inter,-apple-system,"Segoe UI",Arial,sans-serif;color:#1c1830}
@media print{body{padding:0}}h1{font-size:21px;margin:0;letter-spacing:-.02em}h2{font-size:14px;margin:20px 0 6px}.top{display:flex;justify-content:space-between;gap:24px;padding-bottom:14px;border-bottom:2px solid #6d3bea;margin-bottom:16px}
.r{text-align:right}.m{color:#6b6680}.box{display:flex;gap:24px;justify-content:space-between;margin-bottom:16px}.box>div{flex:1}table{width:100%;border-collapse:collapse}th{font-size:10.5px;text-align:left;color:#6b6680;border-bottom:1px solid #cfcae0;padding:6px 8px;white-space:nowrap}
td{padding:7px 8px;border-bottom:1px solid #ece9f5;vertical-align:top}tr{break-inside:avoid}thead{display:table-header-group}th.n,td.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}tfoot td,tr.t td{font-weight:700;border-bottom:0;border-top:1px solid #cfcae0}
.sum{margin:14px 0 0 auto;width:300px}.sum td{padding:4px 8px;border:0}.sum tr:last-child td{font-size:15px;font-weight:700;border-top:2px solid #6d3bea;padding-top:8px}.note{margin-top:22px;white-space:normal}.foot{margin-top:26px;padding-top:8px;border-top:1px solid #ece9f5;font-size:10px;color:#8a85a0}
.k{display:flex;gap:10px;margin:0 0 14px}.k div{flex:1;border:1px solid #ddd8ec;border-radius:8px;padding:8px 12px}.k span{display:block;font-size:10.5px;color:#6b6680}.k b{font-size:14px}`;
const page = (title, body) => `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PAGE}</style></head><body>${body}</body></html>`;
const companyBlock = (c = {}) => `<div><strong style="font-size:15px">${esc(c.name || "")}</strong><div class="m">${[c.address && br(c.address), [c.tax_office && `${esc(c.tax_office)} VD`, c.tax_no && esc(c.tax_no)].filter(Boolean).join(" · "), [c.phone, c.email].filter(Boolean).map(esc).join(" · ")].filter(Boolean).join("<br>")}</div></div>`;

export const docTitle = (inv) => (inv.kind === "quote" ? "Teklif" : inv.kind === "purchase" ? "Alış faturası" : "Satış faturası");

export function invoiceHtml(inv, { company = {}, party = {}, footer = "" } = {}) {
  const qty = (n) => Number(n).toLocaleString("tr-TR", { maximumFractionDigits: 3 });
  const hasDiscount = inv.lines.some((l) => l.discount_rate);
  const rows = inv.lines.map((l) => `<tr><td>${br(l.description)}</td><td class="n">${qty(l.qty)} ${esc(l.unit)}</td><td class="n">${tl(l.unit_price)}</td>${hasDiscount ? `<td class="n">${l.discount_rate ? `%${qty(l.discount_rate)}` : ""}</td>` : ""}<td class="n">%${qty(l.vat_rate)}</td><td class="n">${tl(l.amount)}</td></tr>`).join("");
  const line = (label, v) => `<tr><td>${esc(label)}</td><td class="n">${v}</td></tr>`;
  return page(`${docTitle(inv)} ${inv.number}`, `<div class="top">${companyBlock(company)}<div class="r"><h1>${docTitle(inv)}</h1><div>${esc(inv.number)}</div><div class="m">${trDate(inv.issue_date)}</div></div></div>
  <div class="box"><div><span class="m">${inv.kind === "purchase" ? "Tedarikçi" : "Müşteri"}</span><br><strong>${esc(inv.party)}</strong><div class="m">${[party.address && br(party.address), [party.tax_office && `${esc(party.tax_office)} VD`, party.tax_no && esc(party.tax_no)].filter(Boolean).join(" · "), party.phone && esc(party.phone)].filter(Boolean).join("<br>")}</div></div>
  <div class="r">${inv.due_date ? `<span class="m">${inv.kind === "quote" ? "Geçerlilik" : "Vade"}</span><br><strong>${trDate(inv.due_date)}</strong>` : ""}</div></div>
  <table><thead><tr><th>Açıklama</th><th class="n">Miktar</th><th class="n">Birim fiyat</th>${hasDiscount ? '<th class="n">İskonto</th>' : ""}<th class="n">KDV</th><th class="n">Tutar</th></tr></thead><tbody>${rows}</tbody></table>
  <table class="sum">${line(inv.prices_include_vat ? "Ara toplam (KDV dahil)" : "Ara toplam", tl(inv.subtotal))}${inv.discount_total ? line("İskonto", `−${tl(inv.discount_total)}`) : ""}${inv.discount_total || inv.prices_include_vat ? line("KDV matrahı", tl(inv.net_total)) : ""}${(inv.vat_groups || []).filter((g) => g.vat).map((g) => line(`KDV %${qty(g.rate)}`, tl(g.vat))).join("")}${inv.withholding_total ? line(`KDV tevkifatı (${inv.withholding_tenths}/10)`, `−${tl(inv.withholding_total)}`) : ""}${inv.stopaj_total ? line(`Stopaj (%${qty(inv.stopaj_rate)})`, `−${tl(inv.stopaj_total)}`) : ""}${line(inv.kind === "quote" ? "Teklif toplamı" : "Ödenecek", tl(inv.total))}</table>
  ${inv.kind !== "quote" && inv.paid ? `<p class="r m">Ödenen ${tl(inv.paid)} · Kalan <strong>${tl(inv.remaining)}</strong></p>` : ""}
  ${inv.note ? `<div class="note">${br(inv.note)}</div>` : ""}${company.iban && inv.kind !== "purchase" ? `<div class="note"><span class="m">IBAN</span> <strong>${esc(formatIban(company.iban))}</strong></div>` : ""}
  <div class="foot">${footer ? `${br(footer)}<br>` : ""}${inv.kind === "quote" ? "" : "Bu belge bilgilendirme amaçlıdır; resmî e-Fatura / e-Arşiv yerine geçmez."}</div>`);
}

/** Tahsilat / ödeme makbuzu. */
export function receiptHtml(entry, { company = {} } = {}) {
  const income = entry.type === "income";
  return page(income ? "Tahsilat makbuzu" : "Ödeme makbuzu", `<div class="top">${companyBlock(company)}<div class="r"><h1>${income ? "Tahsilat makbuzu" : "Ödeme makbuzu"}</h1><div>No ${esc(entry.id)}</div><div class="m">${trDate(entry.entry_date)}</div></div></div>
  <table><tbody><tr><td class="m">${income ? "Ödeyen" : "Ödenen"}</td><td><strong>${esc(entry.party || "—")}</strong></td></tr><tr><td class="m">Açıklama</td><td>${esc(entry.description || entry.category || "")}</td></tr><tr><td class="m">Ödeme yöntemi</td><td>${esc(methodLabel(entry.method))}</td></tr>${entry.document_no ? `<tr><td class="m">Belge no</td><td>${esc(entry.document_no)}</td></tr>` : ""}<tr class="t"><td>Tutar</td><td style="font-size:18px">${tl(entry.amount)}</td></tr></tbody></table>
  <div class="box" style="margin-top:60px"><div>Teslim eden<br><br><br>……………………</div><div class="r">Teslim alan<br><br><br>……………………</div></div>
  <div class="foot">Bu belge bilgilendirme amaçlıdır; resmî makbuz yerine geçmez.</div>`);
}

/**
 * Genel rapor. sections: [{ title, columns: [{ label, num, money }], rows: [[…]], total: […] }], kpis: [[ad, tutar]]
 */
export function reportHtml({ title, subtitle = "", company = {}, kpis = [], sections = [] }) {
  const cell = (v, c) => (c?.money ? (v === "" || v == null ? "" : tl(v)) : esc(v));
  const body = sections.map((s) => `${s.title ? `<h2>${esc(s.title)}</h2>` : ""}<table><thead><tr>${s.columns.map((c) => `<th${c.num || c.money ? ' class="n"' : ""}>${esc(c.label)}</th>`).join("")}</tr></thead><tbody>${s.rows.map((r) => `<tr${r.bold ? ' class="t"' : ""}>${s.columns.map((c, i) => `<td${c.num || c.money ? ' class="n"' : ""}>${cell((r.cells || r)[i], c)}</td>`).join("")}</tr>`).join("")}</tbody>${s.total ? `<tfoot><tr>${s.columns.map((c, i) => `<td${c.num || c.money ? ' class="n"' : ""}>${cell(s.total[i], c)}</td>`).join("")}</tr></tfoot>` : ""}</table>`).join("");
  return page(title, `<div class="top">${companyBlock(company)}<div class="r"><h1>${esc(title)}</h1><div class="m">${esc(subtitle)}</div></div></div>${kpis.length ? `<div class="k">${kpis.map(([k, v]) => `<div><span>${esc(k)}</span><b>${tl(v)}</b></div>`).join("")}</div>` : ""}${body}<div class="foot">Oluşturma: ${esc(new Date().toLocaleString("tr-TR"))}</div>`);
}

const col = (n) => { let s = ""; let i = n + 1; while (i > 0) { s = String.fromCharCode(65 + ((i - 1) % 26)) + s; i = Math.floor((i - 1) / 26); } return s; };
// "=" "+" "-" "@" ile başlayan metin formül sayılmasın diye başına kesme konur.
const text = (v) => { const s = String(v ?? ""); return /^[=+\-@]/.test(s) ? `'${s}` : s; };
/** Rapor bölümleri → Excel çalışma kitabı modeli (her bölüm bir sayfa). Tutarlar sayı olarak yazılır. */
export function sectionsToBook(sections) {
  const used = new Set();
  return {
    sheets: sections.map((s, n) => {
      const cells = {};
      const put = (c, r, v, meta, bold) => {
        if (v === "" || v == null) return;
        const number = typeof v === "number";
        cells[`${col(c)}${r + 1}`] = { v: number ? String(v) : text(v), ...(bold || (number && meta?.money) ? { s: { ...(bold ? { b: true } : {}), ...(number && meta?.money ? { f: "money" } : {}) } } : {}) };
      };
      s.columns.forEach((c, i) => { cells[`${col(i)}1`] = { v: text(c.label), s: { b: true, bg: "#ede9fe" } }; });
      s.rows.forEach((r, i) => (r.cells || r).forEach((v, c) => put(c, i + 1, v, s.columns[c], r.bold)));
      if (s.total) s.total.forEach((v, c) => put(c, s.rows.length + 1, v, s.columns[c], true));
      let name = String(s.title || `Sayfa${n + 1}`).replace(/[\\/?*[\]:]/g, " ").slice(0, 28);
      while (used.has(name)) name = `${name.slice(0, 25)} ${n + 1}`;
      used.add(name);
      return { name, rows: Math.max(20, s.rows.length + 5), cols: Math.max(10, s.columns.length), cells, colW: Object.fromEntries(s.columns.map((c, i) => [col(i), c.width || (c.money ? 120 : 160)])), freeze: true };
    }),
  };
}
const csvCell = (v) => {
  if (typeof v === "number") return v.toFixed(2).replace(".", ",");
  const s = /^[=+\-@\t\r]/.test(String(v ?? "")) ? `'${v}` : String(v ?? "");
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const sectionsToCsv = (sections) => `\ufeff${sections.map((s) => [sections.length > 1 ? [s.title] : null, s.columns.map((c) => c.label), ...s.rows.map((r) => r.cells || r), s.total].filter(Boolean).map((r) => r.map(csvCell).join(";")).join("\r\n")).join("\r\n\r\n")}\r\n`;
