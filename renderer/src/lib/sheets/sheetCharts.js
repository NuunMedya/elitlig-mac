// Tablolar: grafiklerin verisi ve çizim ölçüleri (arayüzden bağımsız, testli).
//
// Grafik: { id, type, ref, title, r, c, dx, dy, w, h, stacked, byRow, noLegend, labels }
//   type : column | bar | line | area | pie | doughnut
//   ref  : "Sayfa1!A1:C9" ya da yan yana okunan parçalar "Sayfa1!A1:A9;Sayfa1!D1:D9"
//   r, c : sol üst köşenin bağlandığı hücre; dx, dy o hücreden kayma (px); w, h boyut
// Veri aralıktan canlı okunur; gizli ve süzülen satırlar grafikte yer almaz.
import { addr, formatValue, isError } from "./sheetEngine";
import { hiddenColSet, hiddenRowSet, parseRange, parseSource, rectSize, styleAt } from "./sheetModel";

export const CHART_TYPES = [
  ["column", "Sütun"], ["bar", "Çubuk"], ["line", "Çizgi"], ["area", "Alan"], ["pie", "Pasta"], ["doughnut", "Halka"],
];
// Sıra sabittir; komşu renkler renk körlüğünde de ayrışır (açık ve koyu zeminde sınandı).
export const CHART_COLORS = ["#7c3aed", "#0d9488", "#d97706", "#db2777", "#2563eb", "#65a30d", "#0891b2", "#dc2626"];
export const OTHER_COLOR = "#94a3b8";
export const MIN_W = 220;
export const MIN_H = 150;

const numOf = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const isText = (v) => typeof v === "string" && v !== "";
const isDate = (v) => Boolean(v && typeof v === "object" && "date" in v);

/** Grafiğin kaynağındaki parçalar: [{ si, rect }] ya da null (kaynak bozuksa). */
export function chartBlocks(book, chart, ownSi = 0) {
  const parts = String(chart?.ref || "").split(";").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  const out = [];
  for (const p of parts) {
    const src = parseSource(p);
    if (!src?.rect) return null;
    const si = src.sheet ? book.sheets.findIndex((s) => s.name.toLocaleLowerCase("tr-TR") === src.sheet.toLocaleLowerCase("tr-TR")) : ownSi;
    if (si < 0) return null;
    out.push({ si, rect: src.rect });
  }
  return out;
}

/** Aralıktaki tablo: satırlar × sütunlar { v, text, s }. */
function readGrid(book, ev, blocks) {
  const { si, rect } = blocks[0];
  const skip = ev.filteredRows?.(si) || new Set();
  const hidden = hiddenRowSet(book.sheets[si]);
  const grid = [];
  const last = Math.min(rect.r2, rect.r1 + 2000, book.sheets[si].rows - 1);
  for (let r = rect.r1; r <= last; r += 1) {
    if (skip.has(r) || hidden.has(r)) continue;
    const row = [];
    for (const b of blocks) {
      const sheet = book.sheets[b.si];
      const rr = b.rect.r1 + (r - rect.r1);
      const hc = hiddenColSet(sheet);
      for (let c = b.rect.c1; c <= Math.min(b.rect.c2, b.rect.c1 + 60); c += 1) {
        if (hc.has(c)) continue;
        const v = rr <= b.rect.r2 ? ev.value(b.si, addr(c, rr)) : null;
        const s = styleAt(sheet, rr, c);
        row.push({ v, s, si: b.si, r: rr, c, text: isError(v) ? "" : formatValue(v, s) });
      }
    }
    grid.push(row);
  }
  return grid;
}
const turn = (g) => (g[0] || []).map((_, c) => g.map((r) => r[c]));

/** İlk satır başlık mı, ilk sütun kategori adı mı? */
function detect(grid) {
  const top = grid[0] || [];
  const below = grid.slice(1);
  const header = grid.length > 1 && top.length > 1
    ? top.slice(1).some((x) => isText(x.v) || isDate(x.v)) || ((top[0].v == null || top[0].v === "") && below.some((r) => isText(r[0].v)))
    : grid.length > 1 && isText(top[0]?.v);
  const body = header ? below : grid;
  const cats = (top.length > 1) && body.some((r) => isText(r[0].v) || isDate(r[0].v));
  return { header, cats };
}

/**
 * Grafiğin verisi: { cats: [metin], series: [{ name, values, style, color }], empty, error }.
 * Pasta / halkada ilk seri dilimlenir; 8'den çok dilim "Diğer"de toplanır.
 */
export function chartData(book, ev, chart, ownSi = 0) {
  const blocks = chartBlocks(book, chart, ownSi);
  if (!blocks) return { cats: [], series: [], error: "Grafiğin kaynağı bulunamadı. Veri aralığını yeniden seçin." };
  let grid = readGrid(book, ev, blocks);
  if (chart.byRow) grid = turn(grid);
  if (!grid.length || !grid[0].length) return { cats: [], series: [], empty: true };
  const { header, cats } = detect(grid);
  const top = header ? grid[0] : null;
  // Tamamen boş satırlar (seçimin altındaki boşluk) grafikte yer tutmasın.
  const body = (header ? grid.slice(1) : grid).filter((r) => r.some((x) => x.v != null && x.v !== ""));
  const from = cats ? 1 : 0;
  const names = body.map((r, i) => (cats ? r[0].text : String(i + 1)));
  // Kaynak hücreler (dosyaya aktarım için).
  const span = (list) => { const x = list.filter(Boolean); return { si: x[0].si, r1: Math.min(...x.map((q) => q.r)), r2: Math.max(...x.map((q) => q.r)), c1: Math.min(...x.map((q) => q.c)), c2: Math.max(...x.map((q) => q.c)) }; };
  let series = [];
  for (let c = from; c < grid[0].length; c += 1) {
    const values = body.map((r) => numOf(r[c]?.v));
    if (!values.some((v) => v != null)) continue;
    const styled = body.find((r) => numOf(r[c]?.v) != null)?.[c].s || {};
    series.push({ at: span(body.map((r) => r[c])), nameAt: top?.[c]?.text ? span([top[c]]) : null, name: (top && top[c]?.text) || `Seri ${series.length + 1}`, values, style: styled });
  }
  const total = series.length;
  series = series.slice(0, CHART_COLORS.length).map((s, i) => ({ ...s, color: CHART_COLORS[i] }));
  const out = { cats: names, catAt: cats && body.length ? span(body.map((r) => r[0])) : null, series, empty: !series.length || !names.length, hiddenSeries: total - series.length };
  if ((chart.type === "pie" || chart.type === "doughnut") && !out.empty) {
    const s = series[0];
    let slices = names.map((name, i) => ({ name, value: Math.max(0, s.values[i] ?? 0) })).filter((x) => x.value > 0);
    if (slices.length > CHART_COLORS.length) {
      const sorted = [...slices].sort((a, b) => b.value - a.value);
      const keep = new Set(sorted.slice(0, CHART_COLORS.length - 1));
      const rest = slices.filter((x) => !keep.has(x)).reduce((n, x) => n + x.value, 0);
      slices = [...slices.filter((x) => keep.has(x)), { name: "Diğer", value: rest, other: true }];
    }
    const sum = slices.reduce((n, x) => n + x.value, 0);
    out.slices = slices.map((x, i) => ({ ...x, ratio: sum ? x.value / sum : 0, color: x.other ? OTHER_COLOR : CHART_COLORS[i] }));
    out.total = sum;
    out.empty = !slices.length;
  }
  return out;
}

/** Okunaklı eksen adımları: { min, max, step, ticks }. Sütunlarda sıfır her zaman içeridedir. */
export function niceScale(lo, hi, count = 5) {
  let min = Math.min(0, lo);
  let max = Math.max(0, hi);
  if (min === max) max = min + 1;
  const raw = (max - min) / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw - 1e-12) || raw;
  min = Math.floor(min / step + 1e-9) * step;
  max = Math.ceil(max / step - 1e-9) * step;
  const ticks = [];
  for (let i = 0; i <= Math.round((max - min) / step); i += 1) ticks.push(Number((min + i * step).toPrecision(12)));
  return { min, max, step, ticks };
}

/** Eksenin değer aralığı (yığılmışta kategori toplamları). */
export function valueExtent(data, stacked) {
  let lo = 0;
  let hi = 0;
  data.cats.forEach((_, i) => {
    let pos = 0;
    let neg = 0;
    for (const s of data.series) {
      const v = s.values[i];
      if (v == null) continue;
      if (stacked) { if (v >= 0) pos += v; else neg += v; } else { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    }
    if (stacked) { lo = Math.min(lo, neg); hi = Math.max(hi, pos); }
  });
  return { lo, hi };
}

/** Eksen etiketi: 12.500 → 12,5 B · 1.200.000 → 1,2 Mn. */
export function shortNumber(n, style = {}) {
  if (style.f === "percent") return formatValue(n, { f: "percent" });
  const a = Math.abs(n);
  const f = (v, u) => `${v.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}${u}`;
  if (a >= 1e9) return f(n / 1e9, " Mr");
  if (a >= 1e6) return f(n / 1e6, " Mn");
  if (a >= 1e4) return f(n / 1e3, " B");
  return n.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
}

/** Seçimden yeni grafik: kaynak, yön ve konum önerisi. */
export function newChart(sheet, prefix, rect, type = "column") {
  const w = rect.c2 - rect.c1 + 1;
  const h = rect.r2 - rect.r1 + 1;
  return {
    id: `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    type,
    ref: `${prefix}${addr(rect.c1, rect.r1)}:${addr(rect.c2, rect.r2)}`,
    title: "",
    r: Math.min(rect.r1, (sheet.rows || 1) - 1),
    c: Math.min(rect.c2 + 1, (sheet.cols || 1) - 1),
    dx: 16, dy: 8, w: 480, h: 280,
    ...(w > h && h > 1 && w > 3 ? { byRow: true } : {}),
  };
}
export const canChart = (rect) => Boolean(rect && rectSize(rect) > 1 && parseRange(`${addr(rect.c1, rect.r1)}:${addr(rect.c2, rect.r2)}`));
