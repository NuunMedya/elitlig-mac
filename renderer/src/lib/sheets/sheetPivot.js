// Tablolar: özet tablo (arayüzden bağımsız, testli).
//
// Özet: { id, src: "Sayfa1!A1:F200", at: "A3", out: "A3:D12",
//         rows: [alan], cols: [alan], vals: [{ f: alan, fn, as }], filters: [{ f, hide: [metin] }],
//         group: { alan: "month" | "quarter" | "year" }, noTotals }
// Alanlar kaynağın başlık satırındaki adlardır. Sonuç hücrelere değer olarak
// yazılır (dışa aktarım, yazdırma ve formüller görsün diye); sayfası açılınca
// ya da "Yenile" ile kaynaktan yeniden hesaplanır.
import { addr, formatValue, isError, serialToDate } from "./sheetEngine";
import { hiddenColSet, parseRange, parseSource, styleAt } from "./sheetModel";
import { MAX_COLS, MAX_ROWS, literalText, setSheetProps, usedBounds, writeCells } from "./sheetOps";

export const PIVOT_FNS = [
  ["sum", "Toplam"], ["count", "Say"], ["avg", "Ortalama"], ["max", "En büyük"], ["min", "En küçük"], ["countNum", "Sayı adedi"], ["distinct", "Benzersiz say"], ["pct", "Toplam içindeki pay"],
];
export const PIVOT_GROUPS = [["", "Gün"], ["month", "Ay"], ["quarter", "Çeyrek"], ["year", "Yıl"]];
const fnLabel = (fn) => (PIVOT_FNS.find(([k]) => k === fn) || PIVOT_FNS[0])[1];
export const valueLabel = (v) => v.as || `${fnLabel(v.fn)}: ${v.f}`;
const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const low = (t) => String(t).toLocaleLowerCase("tr-TR");
const numOf = (v) => (typeof v === "number" ? v : v && typeof v === "object" && "date" in v ? v.date : null);

/** Kaynak tablo: { fields: [{ name, kind }], records: [{ alan: { v, text } }] } ya da { error }. */
export function pivotSource(book, ev, src) {
  const p = parseSource(src);
  const si = p?.rect ? book.sheets.findIndex((s) => low(s.name) === low(p.sheet || book.sheets[0].name)) : -1;
  if (si < 0) return { error: "Özet tablonun kaynağı bulunamadı." };
  const sheet = book.sheets[si];
  const rect = { ...p.rect, r2: Math.min(p.rect.r2, Math.max(p.rect.r1, usedBounds(sheet).rows - 1, ev.spillBounds?.(si).rows - 1 || 0)) };
  const hidden = hiddenColSet(sheet);
  const names = new Set();
  const cols = [];
  for (let c = rect.c1; c <= rect.c2; c += 1) {
    if (hidden.has(c)) continue;
    const v = ev.value(si, addr(c, rect.r1));
    let name = v == null || v === "" || isError(v) ? `Sütun ${addr(c, 0).replace(/\d/g, "")}` : formatValue(v, styleAt(sheet, rect.r1, c)).trim();
    for (let n = 2; names.has(low(name)); n += 1) name = `${name.replace(/ \(\d+\)$/, "")} (${n})`;
    names.add(low(name));
    cols.push({ c, name });
  }
  const records = [];
  for (let r = rect.r1 + 1; r <= rect.r2; r += 1) {
    const rec = {};
    let filled = false;
    for (const { c, name } of cols) {
      const v = ev.value(si, addr(c, r));
      if (v != null && v !== "") filled = true;
      rec[name] = { v: v === "" ? null : v, text: isError(v) ? v.code : formatValue(v, styleAt(sheet, r, c)), s: styleAt(sheet, r, c) };
    }
    if (filled) records.push(rec);
  }
  const fields = cols.map(({ name }) => {
    const vals = records.map((x) => x[name].v).filter((v) => v != null);
    const kind = vals.length && vals.every((v) => typeof v === "number") ? "number" : vals.length && vals.every((v) => v && typeof v === "object" && "date" in v) ? "date" : "text";
    return { name, kind, style: records.find((x) => x[name].v != null)?.[name].s || {} };
  });
  return { fields, records, si };
}

/** Gruplama anahtarı: tarih alanı ay / çeyrek / yıla indirgenir. */
function keyOf(cell, group) {
  const v = cell.v;
  if (v == null) return { k: "", sort: Infinity, text: "(boş)" };
  if (group && v && typeof v === "object" && "date" in v) {
    const d = serialToDate(v.date);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    if (group === "year") return { k: `y${y}`, sort: y, text: String(y) };
    if (group === "quarter") return { k: `q${y}${Math.floor(m / 3)}`, sort: y * 10 + Math.floor(m / 3), text: `${y} ${Math.floor(m / 3) + 1}. çeyrek` };
    return { k: `m${y}-${m}`, sort: y * 100 + m, text: `${MONTHS[m]} ${y}` };
  }
  const n = numOf(v);
  return { k: n != null ? `n${n}` : `t${low(cell.text)}`, sort: n, text: cell.text };
}
const cmp = (a, b) => {
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i]; const y = b[i];
    if (x.k === y.k) continue;
    if (x.k === "" || y.k === "") return x.k === "" ? 1 : -1;
    if (x.sort != null && y.sort != null) return x.sort - y.sort;
    return x.text.localeCompare(y.text, "tr", { numeric: true });
  }
  return 0;
};

function reduce(fn, cells, grand) {
  const vals = cells.filter((c) => c.v != null && !isError(c.v));
  const nums = vals.map((c) => numOf(c.v)).filter((n) => n != null);
  switch (fn) {
    case "count": return vals.length;
    case "countNum": return nums.length;
    case "distinct": return new Set(vals.map((c) => low(c.text))).size;
    case "avg": return nums.length ? nums.reduce((s, n) => s + n, 0) / nums.length : null;
    case "max": return nums.length ? nums.reduce((a, b) => Math.max(a, b)) : null;
    case "min": return nums.length ? nums.reduce((a, b) => Math.min(a, b)) : null;
    case "pct": { const s = nums.reduce((a, b) => a + b, 0); return grand ? s / grand : 0; }
    default: return nums.length ? nums.reduce((s, n) => s + n, 0) : null;
  }
}

/** Alanın süzgeçte gösterilecek değerleri. */
export function pivotFieldValues(source, field, group) {
  const map = new Map();
  for (const rec of source.records) { const k = keyOf(rec[field], group); if (!map.has(k.k)) map.set(k.k, k); }
  return [...map.values()].sort((a, b) => cmp([a], [b])).map((k) => k.text);
}

const HEAD = { b: true, bg: "#ede9fe", c: "#4c1d95" };
const TOTAL = { b: true, bg: "#f5f3ff" };

/** Özet tablonun hücreleri: { cells: [[{ v, s } | null]], error }. */
export function buildPivot(book, ev, def) {
  const source = pivotSource(book, ev, def.src);
  if (source.error) return { error: source.error };
  const has = (f) => source.fields.some((x) => x.name === f);
  const missing = [...def.rows, ...def.cols, ...def.vals.map((v) => v.f), ...(def.filters || []).map((x) => x.f)].filter((f) => !has(f));
  if (missing.length) return { error: `“${missing[0]}” sütunu kaynakta yok.` };
  if (!def.vals.length && !def.rows.length && !def.cols.length) return { error: "En az bir alan seçin." };
  const group = def.group || {};
  const hides = (def.filters || []).filter((f) => f.hide?.length).map((f) => ({ f: f.f, hide: new Set(f.hide.map(low)) }));
  const records = source.records.filter((r) => hides.every((h) => !h.hide.has(low(keyOf(r[h.f], group[h.f]).text))));
  const rowMap = new Map();
  const colMap = new Map();
  const buckets = new Map();
  const id = (keys) => keys.map((k) => k.k).join("\u0001");
  for (const rec of records) {
    const rk = def.rows.map((f) => keyOf(rec[f], group[f]));
    const ck = def.cols.map((f) => keyOf(rec[f], group[f]));
    const ri = id(rk); const ci = id(ck);
    if (!rowMap.has(ri)) rowMap.set(ri, rk);
    if (!colMap.has(ci)) colMap.set(ci, ck);
    const b = `${ri}\u0002${ci}`;
    if (!buckets.has(b)) buckets.set(b, []);
    buckets.get(b).push(rec);
  }
  const rowKeys = [...rowMap.entries()].sort((a, b) => cmp(a[1], b[1]));
  const colKeys = def.cols.length ? [...colMap.entries()].sort((a, b) => cmp(a[1], b[1])) : [["", []]];
  const vals = def.vals.length ? def.vals : [{ f: def.rows[0] || def.cols[0], fn: "count" }];
  if (colKeys.length * vals.length + def.rows.length > MAX_COLS) return { error: "Sütun alanında çok fazla farklı değer var; o alanı satıra taşıyın." };
  const totals = !def.noTotals;
  const styleFor = (v) => {
    if (v.fn === "pct") return { f: "percent", d: 1 };
    if (v.fn === "count" || v.fn === "countNum" || v.fn === "distinct") return {};
    const s = source.fields.find((x) => x.name === v.f)?.style || {};
    return Object.fromEntries(["f", "d", "ng", "nf"].filter((k) => s[k] != null).map((k) => [k, s[k]]));
  };
  const grand = new Map(vals.map((v) => [v, records.reduce((s, r) => s + (numOf(r[v.f].v) || 0), 0)]));
  const cell = (recs, v, extra = {}) => {
    const n = recs.length ? reduce(v.fn, recs.map((r) => r[v.f]), grand.get(v)) : null;
    const s = { ...styleFor(v), ...extra };
    return { v: n == null ? "" : literalText(Number(n.toPrecision(15))), ...(Object.keys(s).length ? { s } : {}) };
  };
  const out = [];
  const lead = Math.max(1, def.rows.length);
  const head = (v) => ({ v: v ? (String(v).startsWith("=") || (/^[\d%]/.test(v)) ? `'${v}` : String(v)) : "", s: HEAD });
  const label = (k, s = null) => { const t = k.text; return { v: k.k.startsWith("n") ? literalText(k.sort) : /^[\d=%+-]/.test(t) || /^(doğru|yanlış)$/i.test(t) ? `'${t}` : t, ...(s ? { s } : {}) }; };
  // Sütun başlıkları: her sütun alanı bir satır, birden çok değer varsa bir satır daha.
  const withCols = def.cols.length > 0;
  def.cols.forEach((f, level) => {
    const row = Array.from({ length: lead }, (_, i) => head(level === def.cols.length - 1 && vals.length === 1 && i < def.rows.length ? def.rows[i] : i === 0 && level === 0 && vals.length > 1 ? "" : ""));
    let prev = null;
    for (const [, ck] of colKeys) {
      vals.forEach((_, vi) => { // eslint-disable-line no-loop-func
        const same = vi > 0 || (level < def.cols.length - 1 && prev && ck.slice(0, level + 1).every((k, i) => k.k === prev[i].k));
        row.push(same ? head("") : { ...label(ck[level]), s: { ...HEAD, al: "center" } });
      });
      prev = ck;
    }
    if (totals) vals.forEach((_, vi) => row.push(level === def.cols.length - 1 || vals.length > 1 ? (vi === 0 && level === 0 ? head("Genel toplam") : head("")) : head(level === 0 ? "Genel toplam" : "")));
    out.push(row);
  });
  if (!withCols || vals.length > 1) {
    const row = Array.from({ length: lead }, (_, i) => head(def.rows[i] || ""));
    for (let k = 0; k < colKeys.length + (withCols && totals ? 1 : 0); k += 1) for (const v of vals) row.push({ ...head(valueLabel(v)), s: { ...HEAD, al: "right" } });
    out.push(row);
  }
  const allFor = (pred) => { const list = []; for (const [k, recs] of buckets) if (pred(k)) list.push(...recs); return list; };
  let prevKeys = null;
  for (const [ri, rk] of rowKeys) {
    const row = def.rows.length ? rk.map((k, i) => (i < rk.length - 1 && prevKeys && rk.slice(0, i + 1).every((x, j) => x.k === prevKeys[j].k) ? { v: "" } : label(k, i < rk.length - 1 ? { b: true } : null))) : [{ v: vals.length === 1 ? valueLabel(vals[0]) : "Değer", s: { b: true } }]; // eslint-disable-line no-loop-func
    for (const [ci] of colKeys) for (const v of vals) row.push(cell(buckets.get(`${ri}\u0002${ci}`) || [], v));
    if (withCols && totals) { const recs = allFor((k) => k.startsWith(`${ri}\u0002`)); for (const v of vals) row.push(cell(recs, v, { b: true })); }
    out.push(row);
    prevKeys = rk;
  }
  if (totals && def.rows.length) {
    const row = Array.from({ length: lead }, (_, i) => ({ v: i ? "" : "Genel toplam", s: TOTAL }));
    for (const [ci] of colKeys) { const recs = allFor((k) => k.endsWith(`\u0002${ci}`)); for (const v of vals) row.push(cell(recs, v, TOTAL)); }
    if (withCols) for (const v of vals) row.push(cell(records, v, TOTAL));
    out.push(row);
  }
  return { cells: out, rows: out.length, cols: out[0]?.length || 0, records: records.length };
}

/** Özet tabloyu sayfaya yazar (eski çıktıyı temizler). Dönüş: { book, error, changed } */
export function writePivot(book, ev, si, def) {
  const built = buildPivot(book, ev, def);
  if (built.error) return { book, error: built.error };
  const at = parseRange(def.at);
  if (at.r1 + built.rows > MAX_ROWS || at.c1 + built.cols > MAX_COLS) return { book, error: "Özet tablo sayfaya sığmıyor." };
  const sheet = book.sheets[si];
  const old = parseRange(def.out);
  const updates = {};
  if (old) for (let r = old.r1; r <= old.r2; r += 1) for (let c = old.c1; c <= old.c2; c += 1) if (sheet.cells[addr(c, r)]) updates[addr(c, r)] = { v: "", s: null };
  built.cells.forEach((row, i) => row.forEach((cell, j) => { updates[addr(at.c1 + j, at.r1 + i)] = { v: cell.v, s: cell.s || null }; }));
  const area = { r1: at.r1, c1: at.c1, r2: at.r1 + built.rows - 1, c2: at.c1 + built.cols - 1 };
  const out = `${addr(area.c1, area.r1)}:${addr(area.c2, area.r2)}`;
  const same = out === def.out && Object.entries(updates).every(([k, u]) => (sheet.cells[k]?.v ?? "") === u.v && JSON.stringify(sheet.cells[k]?.s || null) === JSON.stringify(u.s));
  const next = { ...def, out };
  const list = (sheet.pivots || []).some((p) => p.id === def.id) ? sheet.pivots.map((p) => (p.id === def.id ? next : p)) : [...(sheet.pivots || []), next];
  if (same && JSON.stringify(sheet.pivots) === JSON.stringify(list)) return { book, changed: false };
  let result = book;
  if (area.r2 >= sheet.rows || area.c2 >= sheet.cols) result = setSheetProps(result, si, { rows: Math.max(sheet.rows, area.r2 + 1), cols: Math.max(sheet.cols, area.c2 + 1) });
  result = writeCells(result, si, updates);
  return { book: setSheetProps(result, si, { pivots: list }), changed: true };
}

/** Özet tablonun üstüne yazacağı dolu hücre sayısı (kendi eski çıktısı dışında). */
export function pivotOverlap(book, ev, si, def) {
  const built = buildPivot(book, ev, def);
  if (built.error) return 0;
  const at = parseRange(def.at);
  const old = parseRange(def.out);
  let n = 0;
  for (let i = 0; i < built.rows; i += 1) for (let j = 0; j < built.cols; j += 1) { const r = at.r1 + i; const c = at.c1 + j; if (old && r >= old.r1 && r <= old.r2 && c >= old.c1 && c <= old.c2) continue; if ((book.sheets[si].cells[addr(c, r)]?.v ?? "") !== "") n += 1; }
  return n;
}
