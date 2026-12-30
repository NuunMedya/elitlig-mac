// Tablolar: yazdırma görünümü (HTML). Sayfanın dolu bölgesi biçimleri,
// birleştirmeleri, koşullu biçimleri ve grafikleriyle eksiksiz basılır.
//
// Seçenekler: scope sheet | selection | all, orientation portrait | landscape,
// fit (sayfa genişliğine sığdır), gridlines, headings (A B C / 1 2 3).
// Dondurulmuş satırlar her kâğıt sayfasının başında tekrarlanır.
import { addr, colName, formatValue, isError, isNumeric } from "./sheetEngine";
import { createCfEvaluator, getFrozen, mergeIndex, styleAt } from "./sheetModel";
import { sheetLayout } from "./sheetLayout";
import { usedBounds } from "./sheetOps";
import { styleCss } from "./clipboard";
import { chartData } from "./sheetCharts";
import { chartSvg } from "./chartShapes";

export const PRINT_DEFAULTS = { scope: "sheet", orientation: "portrait", fit: true, gridlines: true, headings: false };
// A4, 12 mm kenar boşluğu; CSS piksel (96 dpi).
export const PRINTABLE_WIDTH = { portrait: ((210 - 24) / 25.4) * 96, landscape: ((297 - 24) / 25.4) * 96 };
const HEAD_W = 34;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** Basılacak bölge: dolu hücreler, taşan sonuçlar ve grafiklerin kapladığı alan. */
export function printArea(book, ev, si, rect = null) {
  if (rect) return rect;
  const sheet = book.sheets[si];
  const u = usedBounds(sheet);
  const s = ev.spillBounds?.(si) || { rows: 0, cols: 0 };
  const rows = Math.max(u.rows, s.rows);
  const cols = Math.max(u.cols, s.cols);
  return rows && cols ? { r1: 0, c1: 0, r2: rows - 1, c2: cols - 1 } : null;
}
export function printScale(width, options) {
  const room = PRINTABLE_WIDTH[options.orientation] || PRINTABLE_WIDTH.portrait;
  return options.fit && width > room ? Math.max(0.3, Math.floor((room / width) * 100) / 100) : 1;
}

function sheetSection(book, ev, si, title, options, rect) {
  const sheet = book.sheets[si];
  const charts = rect ? [] : sheet.charts || [];
  const area = printArea(book, ev, si, rect);
  const head = `<header><strong>${esc(title)}</strong>${book.sheets.length > 1 || rect ? `<span>${esc(sheet.name)}</span>` : ""}</header>`;
  if (!area && !charts.length) return `<section>${head}<p class="empty">Bu sayfa boş.</p></section>`;
  let table = "";
  if (area) {
    const layout = sheetLayout(sheet, ev.filteredRows?.(si));
    const merges = mergeIndex(sheet);
    const valueAt = (r, c) => ev.value(si, addr(c, r));
    const cf = createCfEvaluator(sheet, valueAt, (f, r, c) => ev.evaluate(f, si, { row: r, col: c }));
    const cols = [];
    for (let c = area.c1; c <= area.c2; c += 1) if (layout.cols.size(c)) cols.push(c);
    const width = cols.reduce((n, c) => n + layout.cols.size(c), 0) + (options.headings ? HEAD_W : 0);
    const scale = printScale(width, options);
    const row = (r) => {
      const tds = [];
      for (const c of cols) {
        const m = merges.at(r, c);
        const r0 = m ? Math.max(m.r1, area.r1) : r;
        const c0 = m ? Math.max(m.c1, area.c1) : c;
        if (m && (r0 !== r || c0 !== c)) continue;
        const own = styleAt(sheet, r, c);
        const extra = cf.empty ? null : cf.at(r, c);
        const s = extra?.style ? { ...own, ...extra.style } : own;
        const v = valueAt(m ? m.r1 : r, m ? m.c1 : c);
        const text = v == null ? "" : formatValue(v, s);
        const al = s.al || (isError(v) || typeof v === "boolean" ? "center" : isNumeric(v) && s.f !== "text" ? "right" : null);
        const span = m ? `${m.r2 > r ? ` rowspan="${Math.min(m.r2, area.r2) - r + 1}"` : ""}${m.c2 > c ? ` colspan="${cols.filter((x) => x >= c && x <= m.c2).length}"` : ""}` : "";
        const bar = extra?.bar ? `;background:linear-gradient(90deg,${extra.bar.color}66 ${Math.round(extra.bar.ratio * 100)}%,transparent ${Math.round(extra.bar.ratio * 100)}%)` : "";
        tds.push(`<td${span} style="${styleCss(s.al || !al ? s : { ...s, al })}${bar}">${esc(text).replace(/\n/g, "<br>")}</td>`);
      }
      return `<tr style="height:${layout.rows.size(r)}px">${options.headings ? `<th>${r + 1}</th>` : ""}${tds.join("")}</tr>`;
    };
    const frozen = getFrozen(sheet).r;
    const repeat = !rect && frozen > 0 && frozen <= 6 && area.r2 >= frozen ? frozen : 0;
    const body = [];
    for (let r = area.r1 + repeat; r <= area.r2; r += 1) if (layout.rows.size(r)) body.push(row(r));
    const top = [];
    if (options.headings) top.push(`<tr><th></th>${cols.map((c) => `<th>${colName(c)}</th>`).join("")}</tr>`);
    for (let r = 0; r < repeat; r += 1) if (layout.rows.size(r)) top.push(row(r));
    table = `<table class="${options.gridlines ? "lines" : ""}" style="width:${width}px;zoom:${scale}"><colgroup>${options.headings ? `<col style="width:${HEAD_W}px">` : ""}${cols.map((c) => `<col style="width:${layout.cols.size(c)}px">`).join("")}</colgroup>${top.length ? `<thead>${top.join("")}</thead>` : ""}<tbody>${body.join("")}</tbody></table>`;
  }
  const figures = charts.map((ch) => {
    const scale = printScale(ch.w, options);
    return `<figure style="zoom:${scale}">${chartSvg(chartData(book, ev, ch, si), ch, { w: ch.w, h: ch.h })}</figure>`;
  }).join("");
  return `<section>${head}${table}${figures}</section>`;
}

/** Yazdırılacak belge. rect verilirse yalnız o aralık (scope: selection). */
export function bookPrintHtml(book, ev, si, title, options = PRINT_DEFAULTS, rect = null) {
  const list = options.scope === "all" ? book.sheets.map((_, i) => i) : [si];
  const body = list.map((i) => sheetSection(book, ev, i, title, options, options.scope === "selection" ? rect : null)).join("");
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
@page{size:A4 ${options.orientation === "landscape" ? "landscape" : "portrait"};margin:12mm}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:10pt Inter,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;margin:0;color:#111}
section+section{break-before:page}
header{display:flex;gap:10px;align-items:baseline;margin:0 0 8px;font-size:12pt}header span{font-size:9pt;color:#666}
table{border-collapse:collapse;table-layout:fixed}thead{display:table-header-group}tr{break-inside:avoid}
td{padding:1px 5px;overflow:hidden}table.lines td{border:1px solid #dcdce3}
th{font-size:8pt;font-weight:600;color:#666;background:#f3f3f6;border:1px solid #dcdce3;text-align:center}
figure{margin:14px 0 0;break-inside:avoid}.empty{color:#666}
</style></head><body>${body}</body></html>`;
}
