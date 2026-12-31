// Satır içi biçim: Markdown metni <-> "parça" (run) dizisi. Saf JavaScript, testli.
//
// Parça: { t: metin, m: biçimler } ya da { t: "\uFFFC", atom, src, … } (tek karakter sayılan bütün:
// sayfa bağlantısı, son tarih, görsel). Biçimler: b kalın · i italik · s üstü çizili · c kod ·
// h vurgu rengi · a bağlantı adresi (auto: çıplak adres).
// Kural: ekranda görünen her zaman saklanan metnin ayrıştırılmış hâlidir.

export const ATOM = "\uFFFC";
export const HIGHLIGHTS = [
  { key: "y", label: "Sarı", mark: "" },
  { key: "g", label: "Yeşil", mark: "🟩" },
  { key: "b", label: "Mavi", mark: "🟦" },
  { key: "p", label: "Mor", mark: "🟪" },
  { key: "r", label: "Kırmızı", mark: "🟥" },
  { key: "o", label: "Turuncu", mark: "🟧" },
];
export const SAFE_HREF = /^(https?:\/\/|mailto:|tel:)/i;
const WORD = /[\p{L}\p{N}_]/u;
const DIGIT = /\d/;

const IMAGE = /!\[([^\]\n]*)\]\((https?:\/\/[^)\s]+)\)/y;
const DUE = /@(\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2})?)(?!\d)/y;
const CODE = /`([^`\n]+)`/y;
const WIKI = /\[\[([^\]\n]{1,200})\]\]/y;
const LINK = /\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:|tel:)[^)\s]+)\)/y;
const BOLD = /\*\*((?:[^*\n]|\*(?!\*)[^*\n]+\*)+?)\*\*/y;
const STAR = /\*(?![\s*])((?:[^*\n]|\*\*[^*\n]+\*\*)*?(?:[^*\s]|\*\*[^*\n]+\*\*))\*(?!\*)/y;
const UNDER = /_(?![\s_])([^_\n]+)_/y;
const STRIKE = /~~([^~\n]+)~~/y;
const MARK = /==([^=\n]+)==/y;
const URL_RE = /https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/y;

const at = (re, src, i) => { re.lastIndex = i; return re.exec(src); };

function scan(src, base, marks, out) {
  let last = 0;
  let i = 0;
  const flush = (to) => { if (to > last) out.push({ t: src.slice(last, to), m: marks, at: base + last }); };
  const wrap = (hit, open, inner, extra) => {
    flush(i);
    scan(inner, base + i + open, { ...marks, ...extra }, out);
    i += hit[0].length;
    last = i;
  };
  const atom = (hit, data) => { flush(i); out.push({ t: ATOM, m: marks, at: base + i, src: hit[0], ...data }); i += hit[0].length; last = i; };
  while (i < src.length) {
    const c = src[i];
    let hit = null;
    if (c === "!" && (hit = at(IMAGE, src, i))) { atom(hit, { atom: "image", url: hit[2], alt: hit[1] }); continue; }
    if (c === "@" && (hit = at(DUE, src, i))) { atom(hit, { atom: "due", value: hit[1] }); continue; }
    if (c === "`" && (hit = at(CODE, src, i))) {
      flush(i);
      out.push({ t: hit[1], m: { ...marks, c: true }, at: base + i + 1 });
      i += hit[0].length; last = i; continue;
    }
    if (c === "[") {
      if ((hit = at(WIKI, src, i))) { const [title, alias] = hit[1].split("|"); atom(hit, { atom: "wiki", title: title.trim(), label: (alias || title).trim() }); continue; }
      if (!marks.a && (hit = at(LINK, src, i))) { wrap(hit, 1, hit[1], { a: hit[2] }); continue; }
    }
    if (c === "*") {
      if (src[i + 1] === "*") {
        if (!marks.b && (hit = at(BOLD, src, i))) { wrap(hit, 2, hit[1], { b: true }); continue; }
      } else if (!marks.i && !(src[i - 1] === "*" && last < i) && (hit = at(STAR, src, i)) && !(DIGIT.test(src[i - 1] || "") && DIGIT.test(src[i + hit[0].length] || ""))) { wrap(hit, 1, hit[1], { i: true }); continue; }
    }
    if (c === "_" && !marks.i && !WORD.test(src[i - 1] || "") && (hit = at(UNDER, src, i)) && !WORD.test(src[i + hit[0].length] || "")) { wrap(hit, 1, hit[1], { i: true }); continue; }
    if (c === "~" && !marks.s && (hit = at(STRIKE, src, i))) { wrap(hit, 2, hit[1], { s: true }); continue; }
    if (c === "=" && !marks.h && (hit = at(MARK, src, i))) {
      const color = HIGHLIGHTS.find((h) => h.mark && hit[1].startsWith(h.mark) && hit[1].length > h.mark.length);
      const skip = color ? color.mark.length : 0;
      wrap(hit, 2 + skip, hit[1].slice(skip), { h: color ? color.key : "y" });
      continue;
    }
    if (c === "h" && !marks.a && (hit = at(URL_RE, src, i))) {
      flush(i);
      out.push({ t: hit[0], m: { ...marks, a: hit[0], auto: true }, at: base + i });
      i += hit[0].length; last = i; continue;
    }
    i += 1;
  }
  flush(src.length);
}

const KEYS = ["a", "auto", "b", "i", "s", "h", "c"];
export const sameMarks = (x = {}, y = {}) => KEYS.every((k) => (x[k] || "") === (y[k] || ""));

/** Metni parçalara ayırır. */
export function parseRuns(md = "") {
  const out = [];
  scan(String(md), 0, {}, out);
  return out;
}

/** Aynı biçimli komşuları birleştirir, boşları atar. */
export function normRuns(runs = []) {
  const out = [];
  for (const r of runs) {
    if (!r.t) continue;
    const prev = out[out.length - 1];
    if (prev && !prev.atom && !r.atom && sameMarks(prev.m, r.m)) out[out.length - 1] = { ...prev, t: prev.t + r.t };
    else out.push(r.atom ? r : { t: r.t, m: r.m || {} });
  }
  return out;
}
export const sameRuns = (a, b) => {
  const x = normRuns(a);
  const y = normRuns(b);
  return x.length === y.length && x.every((r, i) => r.t === y[i].t && (r.src || "") === (y[i].src || "") && sameMarks(r.m, y[i].m));
};
export const runsLength = (runs) => runs.reduce((n, r) => n + r.t.length, 0);
export const runsText = (runs) => runs.map((r) => (r.atom ? r.label || r.src : r.t)).join("");

const cleanHref = (href) => String(href).trim().replace(/\s/g, "%20").replace(/\)/g, "%29");

// Biçim satır sonunu aşamaz; baştaki boşluk biçimin dışına alınır ("** a**" yazılmaz).
function prepare(runs) {
  const split = [];
  for (const r of normRuns(runs)) {
    if (r.atom || !r.t.includes("\n")) { split.push(r); continue; }
    r.t.split(/(\n)/).forEach((t) => { if (t) split.push({ t, m: t === "\n" ? {} : r.m }); });
  }
  const out = [];
  for (const r of split) {
    const m = { ...r.m };
    if (r.atom) { delete m.a; delete m.auto; delete m.c; out.push({ ...r, m }); continue; }
    const lead = r.t.match(/^[ \t]+/)?.[0] || "";
    const prev = out[out.length - 1]?.m || {};
    const fresh = ["b", "i", "s", "h", "a"].filter((k) => m[k] && m[k] !== prev[k]);
    if (lead && fresh.length && !m.auto) {
      const lm = { ...m };
      fresh.forEach((k) => delete lm[k]);
      out.push({ t: lead, m: lm });
      if (r.t.length > lead.length) out.push({ t: r.t.slice(lead.length), m });
    } else out.push({ t: r.t, m });
  }
  return normRuns(out);
}

const ORDER = ["a", "b", "i", "s", "h"];
function emit(runs, style) {
  let text = "";
  const recs = [];
  let v = 0;
  const walk = (list, active) => {
    let k = 0;
    while (k < list.length) {
      const r = list[k];
      let best = null;
      let span = 0;
      for (const key of ORDER) {
        if (active[key] || !r.m[key] || (key === "a" && r.m.auto)) continue;
        let n = 1;
        while (k + n < list.length && list[k + n].m[key] === r.m[key] && !(key === "a" && list[k + n].m.auto)) n += 1;
        if (n > span) { best = key; span = n; }
      }
      if (best) {
        const group = list.slice(k, k + span);
        let open;
        let close;
        if (best === "a") { open = "["; close = `](${cleanHref(r.m.a)})`; }
        else if (best === "b") { open = "**"; close = "**"; }
        else if (best === "s") { open = "~~"; close = "~~"; }
        else if (best === "h") { open = `==${HIGHLIGHTS.find((h) => h.key === r.m.h)?.mark || ""}`; close = "=="; }
        else {
          const nested = active.b || group.some((g) => g.m.b) || /\s$/.test(group[span - 1].t);
          const after = list[k + span];
          const next = !after ? "" : ORDER.some((key) => after.m[key] && !active[key]) || after.m.c ? "*" : (after.src || after.t)[0];
          const edges = !(k && WORD.test(text[text.length - 1] || "")) && !WORD.test(next);
          open = style === "star" || (style === "auto" && !(nested && edges)) ? "*" : "_";
          close = open;
        }
        text += open;
        walk(group, { ...active, [best]: true });
        text += close;
        k += span;
        continue;
      }
      if (r.atom) { recs.push({ v, n: 1, p: text.length, len: r.src.length }); text += r.src; v += 1; }
      else {
        const code = r.m.c && !r.t.includes("`") && !r.t.includes("\n");
        if (code) text += "`";
        recs.push({ v, n: r.t.length, p: text.length, len: r.t.length });
        text += r.t;
        v += r.t.length;
        if (code) text += "`";
      }
      k += 1;
    }
  };
  walk(runs, {});
  return { md: text, recs };
}

/** Parçaları Markdown'a çevirir: { md, at(görünen konum) -> metin konumu }. Biçim sığmıyorsa biçim düşer, metin kalır. */
export function toMd(runs) {
  const base = prepare(runs);
  let out = null;
  for (const style of ["auto", "under", "star"]) {
    out = emit(base, style);
    if (sameRuns(parseRuns(out.md), base)) break;
    out = null;
  }
  // Elle yazılan işaret (**…**) yeni biçim doğurduysa var olan biçimler durur, yenisi eklenir.
  if (!out) {
    const next = emit(base, "auto");
    const parsed = parseRuns(next.md);
    const parts = (list, key) => list.filter((r) => r.m[key]).map((r) => `${r.m[key]}\u0001${r.t}`);
    if (["b", "i", "s", "c", "h", "a"].every((key) => { const have = parts(parsed, key); return parts(base, key).every((x) => have.includes(x)); })) out = next;
  }
  // Biçim bu metinde yazılamıyorsa sırayla bırakılır; harfler hiç değişmez.
  let loose = base;
  for (const key of ["i", "h", "s", "c", "b", "a"]) {
    if (out) break;
    loose = normRuns(loose.map((r) => { if (r.atom || !r.m[key] || (key === "a" && r.m.auto)) return r; const m = { ...r.m }; delete m[key]; return { ...r, m }; }));
    const next = emit(loose, "auto");
    if (sameRuns(parseRuns(next.md), loose)) out = next;
  }
  if (!out) out = emit(loose, "auto");
  const { md, recs } = out;
  return {
    md,
    at: (v) => {
      if (v <= 0) return 0;
      const r = recs.find((x) => v > x.v && v <= x.v + x.n) || recs[recs.length - 1];
      if (!r) return 0;
      return r.p + (r.n === r.len ? Math.min(v - r.v, r.len) : r.len);
    },
  };
}

/** Metin konumu -> görünen konum. out: konum biçimin kapanış işaretinden sonra (imleç biçimin dışında durmalı). */
export function mdToVis(md, offset, runs = parseRuns(md)) {
  let v = 0;
  let prevEnd = 0;
  for (const r of runs) {
    const len = r.atom ? r.src.length : r.t.length;
    if (offset < r.at) return { v, out: offset > prevEnd || v === 0 };
    if (offset <= r.at + len) return { v: r.atom ? (offset > r.at ? v + 1 : v) : v + offset - r.at, out: false };
    v += r.t.length;
    prevEnd = r.at + len;
  }
  return { v, out: offset > prevEnd };
}

export function sliceRuns(runs, from, to = Infinity) {
  const out = [];
  let v = 0;
  for (const r of runs) {
    const end = v + r.t.length;
    const a = Math.max(from, v);
    const b = Math.min(to, end);
    if (b > a) out.push(r.atom ? r : { t: r.t.slice(a - v, b - v), m: r.m });
    v = end;
  }
  return out;
}

/** Aralığa biçim uygular; value boşsa kaldırır. */
export function setMark(runs, from, to, key, value) {
  const apply = (r) => {
    const m = { ...r.m };
    if (value) m[key] = value; else delete m[key];
    if (key === "a") delete m.auto;
    return { ...r, m };
  };
  return normRuns([...sliceRuns(runs, 0, from), ...sliceRuns(runs, from, to).map(apply), ...sliceRuns(runs, to)]);
}

/** Aralığın tamamında biçim var mı (boşluk ve bütünler sayılmaz). */
export function markOf(runs, from, to, key) {
  const part = sliceRuns(runs, from, to).filter((r) => !r.atom && r.t.trim());
  if (!part.length) return null;
  const first = part[0].m[key];
  return first && part.every((r) => r.m[key] === first) ? first : null;
}

export const mdLength = (md) => runsLength(parseRuns(md));
/** Biçimli metni görünen konumdan ikiye böler. */
export function splitMd(md, v) {
  const runs = parseRuns(md);
  return [toMd(sliceRuns(runs, 0, v)).md, toMd(sliceRuns(runs, v)).md];
}
export const joinMd = (a, b) => (!a ? b : !b ? a : toMd([...parseRuns(a), ...parseRuns(b)]).md);
export function replaceMd(md, from, to, insert) {
  const runs = parseRuns(md);
  return toMd([...sliceRuns(runs, 0, from), ...(typeof insert === "string" ? parseRuns(insert) : insert), ...sliceRuns(runs, to)]).md;
}
/** Görünen aralıktaki metin (menü sorguları için; bütünler tek karakter). */
export const visText = (md) => parseRuns(md).map((r) => r.t).join("");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const escapeHtml = esc;
/** Panoya konacak güvenli HTML (satır içi). */
export function inlineHtml(md = "") {
  return parseRuns(md).map((r) => {
    let h;
    if (r.atom === "image") h = `<img src="${esc(r.url)}" alt="${esc(r.alt)}">`;
    else if (r.atom === "wiki") h = esc(r.label);
    else if (r.atom) h = esc(r.value);
    else h = esc(r.t).replace(/\n/g, "<br>");
    if (r.m.c) h = `<code>${h}</code>`;
    if (r.m.h) h = `<mark>${h}</mark>`;
    if (r.m.s) h = `<s>${h}</s>`;
    if (r.m.i) h = `<em>${h}</em>`;
    if (r.m.b) h = `<strong>${h}</strong>`;
    if (r.m.a && SAFE_HREF.test(r.m.a)) h = `<a href="${esc(r.m.a)}">${h}</a>`;
    return h;
  }).join("");
}
