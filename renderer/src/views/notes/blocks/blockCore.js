// Blok düzenleyicinin belge modeli: Markdown gövdesi <-> bloklar. Saf JavaScript, testli.
//
// Gidiş-dönüş kuralı: her blok kaynağındaki satırları (src) ve önündeki boş satırları (gap)
// aynen taşır; yalnız değişen blok yeniden yazılır (src: null). Dokunulmamış metin bayt bayt aynı kalır.
// Kapsayıcılar (> ile yazılan açılır bölüm, çağrı kutusu, karma alıntı) düz listede wrap/wk ile
// işaretlenir: kapsayıcının başı kendi kimliğini, içindekiler onun kimliğini taşır.
import { lowerTr, plainText, setTaskDue, tableCells, taskAt } from "./noteBase";
import { escapeHtml, inlineHtml, joinMd, parseRuns, runsText, splitMd } from "./blockInline";

let seq = 0;
export const newId = () => { seq += 1; return `b${seq}`; };

export const LIST_TYPES = ["ul", "ol", "todo"];
export const TEXT_TYPES = ["p", "h", "ul", "ol", "todo", "quote", "callout", "toggle"];
export const isText = (b) => Boolean(b) && TEXT_TYPES.includes(b.type);
export const isList = (b) => Boolean(b) && LIST_TYPES.includes(b.type);
export const isMultiline = (b) => ["p", "quote", "callout"].includes(b?.type);
export const isHead = (b) => Boolean(b?.wrap) && b.wrap === b.id;
export const isEmptyP = (b) => b?.type === "p" && !String(b.text).trim();
export const MAX_DEPTH = 8;

export const TONES = [
  { key: "info", label: "Bilgi", icon: "💡", names: ["info", "note", "bilgi"] },
  { key: "ok", label: "Olumlu", icon: "✅", names: ["ok", "tip", "success", "check"] },
  { key: "warn", label: "Dikkat", icon: "⚠️", names: ["warn", "warning", "caution", "dikkat", "uyarı"] },
  { key: "danger", label: "Önemli", icon: "🚨", names: ["danger", "important", "error", "bug", "önemli"] },
  { key: "plain", label: "Sade", icon: "📌", names: ["plain", "gray"] },
];
export const toneOf = (name) => TONES.find((t) => t.names.includes(lowerTr(name))) || TONES[0];

/* --------------------------------- ayrıştırma -------------------------------- */

const TASK = /^(\s*[-*+]\s+\[([ xX])\]\s?)(.*)$/;
const BULLET = /^(\s*[-*+]\s+)(.*)$/;
const ORDERED = /^(\s*)(\d+)([.)])(\s+)(.*)$/;
const HEADING = /^(\s{0,3}(#{1,6})\s+)(.*)$/;
const HR = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const FENCE = /^\s*```(.*)$/;
const ROW = /^\s*\|.*\|\s*$/;
const SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const QUOTE = /^\s*>/;
const IMAGE_LINE = /^\s*!\[([^\]\n]*)\]\((https?:\/\/[^)\s]+)\)\s*$/;
const TOC_LINE = /^\s*\[(?:İçindekiler|TOC)\]\s*$/;
const DRAW_LINE = /^\s*\[Çizim #(\d+)\]\s*$/;
const URL_LINE = /^\s*(https?:\/\/[^\s<>()]+)\s*$/;
const CALLOUT = /^\[!([\p{L}]{2,20})(?:\s+([^\]\s]{1,16}))?\]\s?(.*)$/u;
const TOGGLE = /^\[\+\]\s?(.*)$/;

const cells = tableCells;
const alignOf = (c) => (/^:-+:$/.test(c) ? "center" : /-:$/.test(c) ? "right" : "");
const depthOf = (prefix) => Math.min(MAX_DEPTH, Math.floor(prefix.match(/^\s*/)[0].replace(/\t/g, "  ").length / 2));

const structural = (lines, i) => {
  const s = lines[i].s;
  return HEADING.test(s) || FENCE.test(s) || HR.test(s) || QUOTE.test(s) || TASK.test(s) || BULLET.test(s) || ORDERED.test(s)
    || IMAGE_LINE.test(s) || TOC_LINE.test(s) || DRAW_LINE.test(s) || (ROW.test(s) && SEP.test(lines[i + 1]?.s || "") && (lines[i + 1]?.s || "").includes("-"));
};

function parseLines(lines, wrap, seed = []) {
  const blocks = seed;
  let blanks = [];
  const base = wrap ? { wrap: wrap.id, wk: wrap.kind } : {};
  const flushBlanks = (end) => {
    const list = blanks;
    blanks = [];
    if (!list.length) return [];
    let gap = [];
    let rest = list;
    if (blocks.length) { gap = [list[0]]; rest = list.slice(1); }
    if (!rest.length) return gap;
    rest.forEach((raw, k) => blocks.push({ id: newId(), type: "p", text: "", src: raw, gap: k ? [] : gap, ...base }));
    return end ? null : [];
  };
  const push = (from, to, data) => {
    const gap = flushBlanks();
    blocks.push({ id: newId(), src: lines.slice(from, to).map((l) => l.raw).join("\n"), gap, ...base, ...data });
  };
  let i = 0;
  while (i < lines.length) {
    const { s, raw } = lines[i];
    if (!s.trim()) { blanks.push(raw); i += 1; continue; }
    let m = s.match(FENCE);
    if (m) {
      let j = i + 1;
      while (j < lines.length && !FENCE.test(lines[j].s)) j += 1;
      const open = j >= lines.length;
      push(i, Math.min(lines.length, j + 1), { type: "code", lang: m[1].trim(), text: lines.slice(i + 1, j).map((l) => l.s).join("\n"), ...(open ? { open } : {}) });
      i = Math.min(lines.length, j + 1);
      continue;
    }
    m = s.match(HEADING);
    if (m) { push(i, i + 1, { type: "h", level: m[2].length, prefix: m[1], text: m[3].trim() }); i += 1; continue; }
    if (HR.test(s)) { push(i, i + 1, { type: "hr" }); i += 1; continue; }
    if (ROW.test(s) && SEP.test(lines[i + 1]?.s || "") && lines[i + 1].s.includes("-")) {
      let j = i + 2;
      while (j < lines.length && ROW.test(lines[j].s)) j += 1;
      const rows = [cells(s), ...lines.slice(i + 2, j).map((l) => cells(l.s))];
      const width = Math.max(...rows.map((r) => r.length));
      const aligns = cells(lines[i + 1].s).map(alignOf);
      push(i, j, { type: "table", cells: rows.map((r) => Array.from({ length: width }, (_, c) => r[c] || "")), aligns: Array.from({ length: width }, (_, c) => aligns[c] || "") });
      i = j;
      continue;
    }
    if (QUOTE.test(s)) {
      let j = i;
      while (j < lines.length && QUOTE.test(lines[j].s)) j += 1;
      const inner = lines.slice(i, j).map((l) => ({ raw: l.raw, s: l.s.replace(/^\s*>\s?/, "") }));
      const callout = !wrap && inner[0].s.match(CALLOUT);
      const toggle = !wrap && !callout && inner[0].s.match(TOGGLE);
      if (callout || toggle) {
        let k = 1;
        const text = [callout ? callout[3] : toggle[1]];
        if (callout) while (k < inner.length && inner[k].s.trim() && !structural(inner, k)) { text.push(inner[k].s); k += 1; }
        push(i, i + k, callout ? { type: "callout", tone: callout[1], icon: callout[2] || "", text: text.join("\n") } : { type: "toggle", text: text[0] });
        const head = blocks[blocks.length - 1];
        head.wrap = head.id;
        head.wk = head.type;
        const kids = parseLines(inner.slice(k), { id: head.id, kind: head.type }, [head]);
        kids.blocks.slice(1).forEach((b) => blocks.push(b));
        if (kids.tail.length) blocks[blocks.length - 1].post = kids.tail;
      } else if (wrap || inner.every((l, k) => !l.s.trim() || !structural(inner, k))) {
        push(i, j, { type: "quote", text: inner.map((l) => l.s).join("\n") });
      } else {
        const id = newId();
        const gap = flushBlanks();
        const kids = parseLines(inner, { id, kind: "quote" });
        kids.blocks[0].gap = gap;
        kids.blocks.forEach((b) => blocks.push(b));
        if (kids.tail.length) blocks[blocks.length - 1].post = kids.tail;
      }
      i = j;
      continue;
    }
    m = s.match(TASK);
    if (m) { push(i, i + 1, { type: "todo", prefix: m[1], checked: m[2] !== " ", depth: depthOf(m[1]), text: m[3] }); i += 1; continue; }
    m = s.match(BULLET);
    if (m) { push(i, i + 1, { type: "ul", prefix: m[1], depth: depthOf(m[1]), text: m[2] }); i += 1; continue; }
    m = s.match(ORDERED);
    if (m) { push(i, i + 1, { type: "ol", prefix: s.slice(0, s.length - m[5].length), delim: m[3], num: Number(m[2]), depth: depthOf(m[1]), text: m[5] }); i += 1; continue; }
    m = s.match(IMAGE_LINE);
    if (m) { push(i, i + 1, { type: "image", alt: m[1], url: m[2] }); i += 1; continue; }
    if (TOC_LINE.test(s)) { push(i, i + 1, { type: "toc" }); i += 1; continue; }
    m = s.match(DRAW_LINE);
    if (m) { push(i, i + 1, { type: "draw", did: Number(m[1]) }); i += 1; continue; }
    let j = i + 1;
    while (j < lines.length && lines[j].s.trim() && !structural(lines, j)) j += 1;
    m = j === i + 1 && s.match(URL_LINE);
    push(i, j, m ? { type: "bookmark", url: m[1] } : { type: "p", text: lines.slice(i, j).map((l) => l.s).join("\n") });
    i = j;
  }
  const tail = flushBlanks(true) || [];
  return { blocks, tail };
}

/** Gövde -> { blocks, tail }. Her zaman en az bir blok döner. */
export function parseDoc(md = "") {
  const lines = String(md ?? "").split("\n").map((raw) => ({ raw, s: raw.replace(/\r$/, "") }));
  const doc = parseLines(lines, null);
  if (!doc.blocks.length) doc.blocks.push({ id: newId(), type: "p", text: "", src: "", gap: [] });
  return doc;
}

/* ---------------------------------- yazma ---------------------------------- */

const pad = (depth) => "  ".repeat(depth || 0);
export const prefixOf = (b) => {
  if (b.prefix != null) return b.prefix;
  if (b.type === "h") return `${"#".repeat(b.level || 1)} `;
  if (b.type === "ul") return `${pad(b.depth)}- `;
  if (b.type === "ol") return `${pad(b.depth)}${b.num || 1}${b.delim || "."} `;
  if (b.type === "todo") return `${pad(b.depth)}- [${b.checked ? "x" : " "}] `;
  return "";
};
const oneLine = (text) => String(text || "").replace(/\s*\n\s*/g, " ");
// Hücredeki çizgi: bağlantı takma adında ve satır içi kodda durur, başka yerde hücreyi bölmesin diye │ olur.
const cellOut = (c) => oneLine(c).replace(/\[\[[^\]\n]*\]\]|`[^`\n]*`|\|/g, (t) => (t === "|" ? "│" : t.startsWith("[[") ? t.replace(/\s*\|\s*/g, "|") : /\s\||\|\s/.test(t) ? t.replace(/\|/g, "│") : t)).trim();
// Yazının içinde tek başına ``` satırı kod bloğu açıp notun kalanını yutmasın.
const noFence = (l) => (FENCE.test(l) ? l.replace("```", "\u200b```") : l);

function innerLines(b) {
  if (b.type === "p") return String(b.text).split("\n").map(noFence);
  if (b.type === "quote") return String(b.text).split("\n").map((l) => (l ? `> ${noFence(l)}` : ">"));
  if (b.type === "callout") return `[!${b.tone || "info"}${b.icon ? ` ${b.icon}` : ""}] ${b.text}`.split("\n").map((l) => `> ${noFence(l)}`);
  if (b.type === "toggle") return [`> [+] ${oneLine(b.text)}`];
  if (b.type === "code") return [`\`\`\`${b.lang || ""}`, ...String(b.text).split("\n").map(noFence), "```"];
  if (b.type === "hr") return ["---"];
  if (b.type === "toc") return ["[İçindekiler]"];
  if (b.type === "draw") return [`[Çizim #${b.did}]`];
  if (b.type === "bookmark") return [b.url];
  if (b.type === "image") return b.url ? [`![${oneLine(b.alt).replace(/[[\]]/g, " ").trim()}](${b.url})`] : [];
  if (b.type === "table") {
    const line = (r) => `| ${r.map(cellOut).join(" | ")} |`;
    return [line(b.cells[0]), `| ${b.aligns.map((a) => (a === "center" ? ":-:" : a === "right" ? "--:" : "---")).join(" | ")} |`, ...b.cells.slice(1).map(line)];
  }
  return [prefixOf(b) + oneLine(b.text)];
}

/** Bloğun gövdedeki satırları. */
export function blockSource(b) {
  if (b.src != null) return b.src;
  const lines = innerLines(b);
  return (b.wrap && !isHead(b) ? lines.map((l) => (l ? `> ${l}` : ">")) : lines).join("\n");
}

export function serializeDoc({ blocks, tail = [] }) {
  const out = [];
  blocks.forEach((b, i) => {
    if (b.pending) return; // yüklenen görsel: adresi gelince yazılır
    // Kapanmamış kod, ardından aynı kutuda blok gelirse kapatılır (alıntının sonu kodu zaten bitirir).
    const next = blocks[i + 1];
    const source = b.open && next && (!b.wrap || next.wrap === b.wrap) ? blockSource({ ...b, src: null }) : blockSource(b);
    (b.gap || []).forEach((g) => out.push(g));
    out.push(source);
    if (b.post) b.post.forEach((g) => out.push(g));
  });
  const end = blocks[blocks.length - 1];
  if (!isEmptyP(end) || end.wrap) tail.forEach((g) => out.push(g));
  return out.join("\n");
}

/** Yalnız seçili blokların Markdown'ı (pano). */
export const blocksToMd = (blocks) => serializeDoc({ blocks: normalize(blocks.map((b) => (b.wrap && !blocks.some((x) => x.id === b.wrap) ? unwrap(b) : b)).map((b, i) => (i ? b : { ...b, gap: [] }))) });

/* ------------------------------ düzen kuralları ------------------------------ */

const paraLike = (b) => (b.type === "p" && !isEmptyP(b)) || b.type === "bookmark";
const quoted = (b) => Boolean(b.wrap) || b.type === "quote";
const sameBox = (a, b) => (a.wrap || "") === (b.wrap || "");

/** İki blok arasındaki boş satır sayısı: exact kesin, min en az, base yeni komşuluktaki varsayılan. */
function gapRule(prev, cur) {
  if (!prev) return { exact: 0 };
  if (isEmptyP(prev) && sameBox(prev, cur)) return { exact: 0 };
  if (isEmptyP(prev) && !prev.wrap && !cur.wrap) return { exact: 0 };
  if (isEmptyP(cur) && cur.wrap && !sameBox(prev, cur)) return { min: quoted(prev) ? 1 : 0, base: 1 };
  if (isEmptyP(cur)) return isEmptyP(prev) && !prev.wrap ? { exact: 0 } : { exact: 1 };
  if (isEmptyP(prev) && !prev.wrap) return { exact: 0 };
  if (!sameBox(prev, cur) && quoted(prev) && quoted(cur)) return { min: 1, base: 1 };
  if (sameBox(prev, cur)) {
    if (prev.type === "quote" && cur.type === "quote") return { min: 1, base: 1 };
    if (paraLike(prev) && paraLike(cur)) return { min: 1, base: 1 };
    if (prev.type === "callout" && paraLike(cur)) return { min: 1, base: 1 };
    if (prev.type === "table" && cur.type === "table") return { min: 1, base: 1 };
    if (isList(prev) && isList(cur)) return { min: 0, base: 0 };
    if (prev.type === "toggle" || (prev.type === "callout" && isHead(prev))) return { min: 0, base: 0 };
    if (prev.type === "h" && cur.type !== "h") return { min: 0, base: 0 };
  }
  return { min: 0, base: 1 };
}

/** Boş satırları ve numaraları tutarlı kılar; geçerli olanlara dokunmaz, değişmeyen blok aynı nesne kalır. */
export function normalize(blocks) {
  const runs = [];
  let box = null;
  let prev = null;
  const out = [];
  for (const b0 of blocks) {
    let b = b0;
    const boxKey = b.wrap || "";
    if (boxKey !== box || !isList(b) || b.gap?.length) runs.length = 0;
    box = boxKey;
    if (isList(b)) {
      const d = b.depth || 0;
      runs.length = Math.min(runs.length, d + 1);
      if (b.type === "ol") {
        const run = runs[d];
        const want = run ? run.num + 1 : b.num || 1;
        const dirty = Boolean(run?.dirty) || b.num == null || Boolean(b.renum);
        if (dirty && b.num !== want) b = { ...b, num: want, prefix: null, src: null };
        if (b.renum) { b = { ...b }; delete b.renum; }
        runs[d] = { num: b.num, dirty };
      } else runs[d] = null;
    }
    if (!b.pending) {
      const rule = gapRule(prev, b);
      const have = b.gap ? b.gap.length : null;
      const want = rule.exact != null ? rule.exact : have == null ? rule.base : Math.max(have, rule.min);
      if (have !== want) {
        const inside = prev && b.wrap && prev.wrap === b.wrap;
        b = { ...b, gap: Array.from({ length: want }, (_, k) => b.gap?.[k] ?? (inside ? ">" : "")) };
      }
      prev = b;
    }
    out.push(b);
  }
  return out;
}

/** Numaralı satırlarda gösterilecek sayı: ilk sayı + sıra (Markdown'daki gibi). */
export function displayNumbers(blocks) {
  const map = new Map();
  let runs = [];
  let box = "";
  for (const b of blocks) {
    if (!isList(b) || (b.wrap || "") !== box || b.gap?.length) runs = [];
    box = b.wrap || "";
    if (isList(b)) {
      const d = b.depth || 0;
      runs.length = Math.min(runs.length, d + 1);
      if (b.type === "ol") { runs[d] = runs[d] ? runs[d] + 1 : b.num || 1; map.set(b.id, runs[d]); } else runs[d] = 0;
    }
  }
  return map;
}

/* --------------------------------- işlemler --------------------------------- */

/** Bloğu değiştirir; kaynak metni yeniden yazılacak. */
export function edit(b, patch) {
  const out = { ...b, ...patch, src: null };
  delete out.post;
  delete out.open;
  if (["depth", "checked", "level", "num", "type"].some((k) => k in patch) && !("prefix" in patch)) out.prefix = null;
  return out;
}
const KEEP = ["id", "wrap", "wk", "gap"];
const bare = (b) => Object.fromEntries(KEEP.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));
export const make = (type, data = {}) => ({ id: newId(), type, src: null, ...(isList({ type }) ? { depth: 0 } : {}), ...(TEXT_TYPES.includes(type) || type === "code" ? { text: "" } : {}), ...(type === "h" ? { level: 1 } : {}), ...(type === "callout" ? { tone: "info", icon: "" } : {}), ...(type === "ol" ? { num: null } : {}), ...data });
function unwrap(b) {
  const out = { ...b, src: null, gap: undefined };
  delete out.wrap; delete out.wk; delete out.post;
  return out;
}
const into = (b, wrap, wk) => (wrap ? { ...unwrap(b), wrap, wk } : unwrap(b));
export const indexOf = (blocks, id) => blocks.findIndex((b) => b.id === id);
const put = (blocks, i, count, ...items) => [...blocks.slice(0, i), ...items, ...blocks.slice(i + count)];
// Yeni komşuluk: bitişik duran bloğun boşluğu yeniden seçilir, var olan boş satır korunur.
const freeGap = (blocks, i) => (blocks[i] && !blocks[i].gap?.length ? put(blocks, i, 1, { ...blocks[i], gap: undefined }) : blocks);
export const childrenOf = (blocks, id) => blocks.filter((b) => b.wrap === id && b.id !== id);
/** Baş giderse içindekiler dışarı çıkar. */
const dissolve = (blocks, id) => blocks.map((b) => (b.wrap === id ? unwrap(b) : b));

export const replaceBlock = (blocks, id, next) => blocks.map((b) => (b.id === id ? next : b));
export const setText = (blocks, id, text) => blocks.map((b) => (b.id === id ? edit(b, { text, ...(b.prefix != null ? { prefix: b.prefix } : {}) }) : b));

/** Seçim, açılır bölümün / kutunun başını içeriyorsa içindekileri de kapsar; belge sırasıyla. */
export function expandIds(blocks, ids) {
  const set = new Set(ids);
  return blocks.filter((b) => set.has(b.id) || (b.wrap && set.has(b.wrap))).map((b) => b.id);
}

export function insertAfter(blocks, id, items) {
  const i = indexOf(blocks, id);
  return freeGap(put(blocks, i + 1, 0, ...items), i + 1 + items.length);
}

/** Enter: { blocks, focus: { id, v } } */
export function splitBlock(blocks, id, v) {
  const i = indexOf(blocks, id);
  const b = blocks[i];
  const len = runsLen(b.text);
  if (isList(b) && !b.text.trim()) return b.depth ? { blocks: indentIds(blocks, [id], -1), focus: { id, v: 0 } } : convertOne(blocks, id, "p");
  if (isEmptyP(b) && b.wrap && blocks[i + 1]?.wrap !== b.wrap) return { blocks: put(blocks, i, 1, unwrap(b)), focus: { id, v: 0 } };
  const wrap = b.wrap && { wrap: b.wrap, wk: b.wk };
  if (v <= 0 && len) {
    const above = make(isList(b) ? b.type : "p", { ...(isList(b) ? { depth: b.depth } : {}), ...(isHead(b) ? {} : wrap || {}), gap: b.gap });
    const cur = { ...b, gap: undefined, ...(b.type === "ol" ? { num: null, src: null } : {}) };
    return { blocks: put(blocks, i, 1, above, cur), focus: { id, v: 0 } };
  }
  const [head, tail] = splitMd(b.text, v);
  const type = isList(b) ? b.type : "p";
  const next = make(type, { text: tail, ...(isList(b) ? { depth: b.depth, ...(b.delim ? { delim: b.delim } : {}) } : {}), ...(wrap || {}) });
  if (b.type === "ul" && b.prefix) next.prefix = b.prefix;
  const cur = tail || head !== b.text ? edit(b, { text: head, prefix: b.prefix }) : b;
  return { blocks: put(blocks, i, 1, cur, next), focus: { id: next.id, v: 0 } };
}
const runsLen = (md) => parseRuns(md).reduce((n, r) => n + r.t.length, 0);
export const visLength = runsLen;

/** Satır başında Backspace. hidden: kapalı bölümlerin kimlikleri. Dönüş: { blocks, focus } | { select: id } | null */
export function mergeBack(blocks, id, hidden = new Set()) {
  const i = indexOf(blocks, id);
  const b = blocks[i];
  if (b.type !== "p") {
    if (isList(b) && b.depth) return { blocks: indentIds(blocks, [id], -1), focus: { id, v: 0 } };
    return convertOne(blocks, id, "p");
  }
  let p = i - 1;
  while (p >= 0 && hidden.has(blocks[p].wrap) && !isHead(blocks[p])) p -= 1;
  const prev = blocks[p];
  if (!prev) return b.text ? null : blocks.length > 1 && isText(blocks[1]) ? { blocks: freeGap(put(blocks, 0, 1), 0), focus: { id: blocks[1].id, v: 0 } } : null;
  if (isText(prev)) {
    const v = runsLen(prev.text);
    const text = joinMd(prev.text, isMultiline(prev) ? b.text : oneLine(b.text));
    const joined = b.text ? edit(prev, { text, prefix: prev.prefix }) : prev;
    return { blocks: freeGap(put(put(blocks, i, 1), p, 1, joined), i), focus: { id: prev.id, v } };
  }
  if (!b.text) return { blocks: freeGap(put(blocks, i, 1), i), ...(prev.type === "code" ? { focus: { id: prev.id, v: Infinity } } : { select: prev.id }) };
  return { select: prev.id };
}

/** Satır sonunda Delete. */
export function mergeForward(blocks, id, hidden = new Set()) {
  let n = indexOf(blocks, id) + 1;
  while (blocks[n] && hidden.has(blocks[n].wrap) && !isHead(blocks[n])) n += 1;
  const next = blocks[n];
  if (!next) return null;
  if (!isText(next)) return { select: next.id };
  const plain = next.type === "p" ? blocks : convertOne(blocks, next.id, "p").blocks;
  return mergeBack(plain, next.id, hidden);
}

export function indentIds(blocks, ids, step) {
  const set = new Set(expandIds(blocks, ids));
  let out = blocks;
  blocks.forEach((b, i) => {
    if (!set.has(b.id) || isHead(b)) return;
    const prev = out[i - 1];
    if (isList(b)) {
      const limit = isList(prev) && sameBox(prev, b) ? (prev.depth || 0) + 1 : 0;
      const depth = Math.max(0, Math.min(MAX_DEPTH, step > 0 ? Math.min((b.depth || 0) + 1, Math.max(limit, b.depth || 0)) : (b.depth || 0) - 1));
      if (depth !== b.depth) {
        out = put(out, i, 1, edit(b, { depth, ...(b.type === "ol" ? { num: null } : {}) }));
        // Altındaki maddeler de birlikte kayar.
        for (let k = i + 1; k < out.length && isList(out[k]) && sameBox(out[k], b) && (blocks[k].depth || 0) > (b.depth || 0) && !set.has(out[k].id); k += 1) out = put(out, k, 1, edit(out[k], { depth: Math.max(0, blocks[k].depth + depth - b.depth) }));
        return;
      }
    }
    if (step > 0 && !b.wrap && prev?.wrap && prev.wk === "toggle") out = freeGap(put(out, i, 1, into(b, prev.wrap, prev.wk)), i + 1);
    if (step < 0 && b.wrap && !isHead(b) && !(isList(b) && b.depth) && out[i + 1]?.wrap !== b.wrap) out = freeGap(put(out, i, 1, unwrap(b)), i + 1);
  });
  return out;
}

/** Tek bloğun türünü değiştirir. type: p h1 h2 h3 ul ol todo quote callout toggle code */
export function convertOne(blocks, id, type) {
  const i = indexOf(blocks, id);
  const b = blocks[i];
  if (!isText(b) && b.type !== "code") return { blocks, focus: { id, v: 0 } };
  const level = /^h[1-6]$/.test(type) ? Number(type[1]) : 0;
  const target = level ? "h" : type;
  const box = target === "toggle" || target === "callout";
  if (box && b.wrap && !isHead(b)) return { blocks, focus: { id, v: 0 } };
  let list = blocks;
  if (isHead(b) && !(box && target === b.type)) list = dissolve(blocks, id);
  const from = list[i];
  const text = target === "code" ? from.type === "code" ? from.text : runsText(parseRuns(from.text)) : from.text;
  const single = !["p", "quote", "callout", "code"].includes(target);
  const parts = single || (from.type === "code" && target === "p") ? text.split("\n").filter((l, k, a) => l.trim() || a.length === 1) : [text];
  if (!parts.length) parts.push("");
  const data = { ...(level ? { level } : {}), ...(isList({ type: target }) ? { depth: from.depth || 0 } : {}) };
  const made = parts.map((t, k) => {
    const next = { ...make(target, { ...data, text: t }), ...bare(from) };
    if (k) { next.id = newId(); next.gap = undefined; }
    if (box) { next.wrap = next.id; next.wk = target; }
    return next;
  });
  return { blocks: freeGap(put(list, i, 1, ...made), i + made.length), focus: { id, v: runsLen(text) } };
}
export function convertIds(blocks, ids, type) {
  return ids.reduce((list, id) => (indexOf(list, id) < 0 ? list : convertOne(list, id, type).blocks), blocks);
}

export function removeIds(blocks, ids) {
  const set = new Set(expandIds(blocks, ids));
  const out = [];
  let first = null;
  let cut = false;
  for (const b of blocks) {
    if (set.has(b.id)) { if (!cut) first = b.type === "ol" ? b : null; cut = true; continue; }
    if (cut) {
      const renum = first && b.type === "ol" && b.depth === first.depth ? { num: first.num, renum: true, prefix: null, src: null } : {};
      out.push({ ...b, ...renum, gap: isEmptyP(b) || b.gap?.length ? b.gap : undefined });
    } else out.push(b);
    cut = false;
  }
  if (!out.length) out.push(make("p"));
  return out;
}

const copyOf = (items) => {
  const ids = new Map(items.map((b) => [b.id, newId()]));
  return items.map((b) => {
    const out = { ...b, id: ids.get(b.id), gap: undefined };
    if (b.wrap && ids.has(b.wrap)) out.wrap = ids.get(b.wrap);
    return out;
  });
};
export function duplicateIds(blocks, ids) {
  const all = expandIds(blocks, ids);
  const items = copyOf(blocks.filter((b) => all.includes(b.id)));
  return { blocks: insertAfter(blocks, all[all.length - 1], items), ids: items.map((b) => b.id) };
}

/**
 * Blokları taşır. before: önüne konacak bloğun kimliği (null: sona). inside: kapsayıcının sonuna
 * bırakılıyorsa true. Kapsayıcı başı içeren seçim başka kapsayıcının içine girmez.
 */
export function moveIds(blocks, ids, before, inside = false) {
  const all = expandIds(blocks, ids);
  if (before && all.includes(before)) return blocks;
  const items = blocks.filter((b) => all.includes(b.id));
  const hasHead = items.some(isHead);
  let rest = blocks.filter((b) => !all.includes(b.id));
  let i = before ? indexOf(rest, before) : rest.length;
  const next = rest[i];
  const prev = rest[i - 1];
  let box = next?.wrap && !isHead(next) && prev?.wrap === next.wrap ? { wrap: next.wrap, wk: next.wk } : inside && prev?.wrap ? { wrap: prev.wrap, wk: prev.wk } : null;
  if (box && hasHead) { while (rest[i] && rest[i].wrap === box.wrap) i += 1; box = null; }
  const moved = items.map((b) => {
    if (hasHead && b.wrap) return { ...b, gap: undefined };
    const keep = (b.wrap || null) === (box?.wrap || null);
    const out = keep ? { ...b, gap: undefined } : into(b, box?.wrap, box?.wk);
    return out.type === "ol" ? { ...out, num: null, src: null } : out;
  });
  const oldAt = indexOf(blocks, items[items.length - 1].id) + 1;
  const follower = blocks[oldAt] && !all.includes(blocks[oldAt].id) ? blocks[oldAt].id : null;
  rest = rest.map((b) => (b.id === follower && !b.gap?.length ? { ...b, gap: undefined } : b));
  return freeGap(put(rest, i, 0, ...moved), i + moved.length);
}

/** Bir sıra yukarı / aşağı. */
export function shiftIds(blocks, ids, step) {
  const all = expandIds(blocks, ids);
  const first = indexOf(blocks, all[0]);
  const last = indexOf(blocks, all[all.length - 1]);
  const solid = blocks[first].wrap && !isHead(blocks[first]) ? blocks[first].wrap : null;
  if (step < 0) {
    let to = first - 1;
    if (to < 0) return blocks;
    // Bütün bir kapsayıcının üstünden tek adımda atlanır.
    if (!solid && blocks[to].wrap) to = blocks.findIndex((b) => b.wrap === blocks[to].wrap);
    if (solid && isHead(blocks[to])) return blocks;
    return moveIds(blocks, ids, blocks[to].id);
  }
  let to = last + 1;
  if (to >= blocks.length) return blocks;
  if (solid && blocks[to].wrap !== solid) return blocks;
  if (!solid && blocks[to].wrap) { const w = blocks[to].wrap; while (blocks[to + 1]?.wrap === w) to += 1; }
  return moveIds(blocks, ids, blocks[to + 1]?.id || null, Boolean(solid));
}

/** Yapıştırılan / eklenen blokları imlecin yerine koyar. items boş olamaz. */
export function insertAt(blocks, id, v, items) {
  const i = indexOf(blocks, id);
  const b = blocks[i];
  const nested = b.wrap && !isHead(b);
  const hasHead = items.some(isHead);
  // Kapsayıcı içine kapsayıcı girmez: kutu düz bloklara açılır.
  const fit = (list) => list.map((x) => (nested ? into(hasHead && isHead(x) ? { ...x, type: "p" } : x, b.wrap, b.wk) : b.type === "toggle" && !hasHead ? into(x, b.id, "toggle") : { ...x, gap: undefined }));
  const endOf = (x) => ({ id: x.id, v: isText(x) || x.type === "code" ? Infinity : 0 });
  if (isEmptyP(b)) {
    const list = fit(items);
    list[0] = { ...list[0], gap: b.gap };
    return { blocks: freeGap(put(blocks, i, 1, ...list), i + list.length), focus: endOf(list[list.length - 1]) };
  }
  const [head, tail] = splitMd(b.text, v);
  let rest = items;
  let cur = b;
  if (items[0].type === "p" && head) { cur = edit(b, { text: joinMd(head, isMultiline(b) ? items[0].text : oneLine(items[0].text)), prefix: b.prefix }); rest = items.slice(1); }
  else if (tail || head !== b.text) cur = edit(b, { text: head, prefix: b.prefix });
  const list = fit(rest);
  let focus = rest.length ? endOf(list[list.length - 1]) : { id, v: runsLen(cur.text) };
  if (tail) {
    const target = rest.length ? list[list.length - 1] : cur;
    if (isText(target)) {
      focus = { id: target.id, v: runsLen(target.text) };
      const joined = edit(target, { text: joinMd(target.text, tail), prefix: target.prefix });
      if (rest.length) list[list.length - 1] = joined; else cur = joined;
    } else list.push(...fit([make("p", { text: tail })]));
  }
  // Baştaki boş satırın yerine geçilir ("" + yeni bloklar).
  const keep = head || !rest.length || b.type === "toggle" || b.type === "callout" ? [cur] : [];
  if (!keep.length) list[0] = { ...list[0], gap: b.gap };
  return { blocks: freeGap(put(blocks, i, 1, ...keep, ...list), i + keep.length + list.length), focus };
}

/* ----------------------------------- tablo ----------------------------------- */

export const emptyTable = (rows = 3, cols = 3) => make("table", { cells: Array.from({ length: rows }, () => Array(cols).fill("")), aligns: Array(cols).fill("") });
/** Tablo işlemleri: row/col ekle, sil, taşı. */
export function tableOp(b, op, at, value) {
  const rows = b.cells.map((r) => [...r]);
  const aligns = [...b.aligns];
  const width = rows[0].length;
  if (op === "cell") rows[at.r][at.c] = value;
  if (op === "addRow") rows.splice(at, 0, Array(width).fill(""));
  if (op === "addCol") { rows.forEach((r) => r.splice(at, 0, "")); aligns.splice(at, 0, ""); }
  if (op === "delRow" && rows.length > 1) rows.splice(at, 1);
  if (op === "delCol" && width > 1) { rows.forEach((r) => r.splice(at, 1)); aligns.splice(at, 1); }
  if (op === "moveRow" && rows[value]) rows.splice(value, 0, rows.splice(at, 1)[0]);
  if (op === "moveCol" && value >= 0 && value < width) { rows.forEach((r) => r.splice(value, 0, r.splice(at, 1)[0])); aligns.splice(value, 0, aligns.splice(at, 1)[0]); }
  if (op === "align") aligns[at] = value;
  return edit(b, { cells: rows, aligns });
}

/* -------------------------------- yapılacaklar ------------------------------- */

export const todoInfo = (b) => taskAt(`- [${b.checked ? "x" : " "}] ${b.text}`, 0);
export const todoWithDue = (b, value) => edit(b, { text: setTaskDue(`- [ ] ${b.text}`, 0, value).slice(6), prefix: b.prefix });
export const toggleTodo = (b) => edit(b, { checked: !b.checked, prefix: b.prefix != null ? b.prefix.replace(/\[[ xX]\]/, b.checked ? "[ ]" : "[x]") : null });

/** İçindekiler: [{ id, level, text }] (en üst düzey 1). */
export function tocOf(blocks) {
  const all = blocks.filter((b) => b.type === "h" && b.text.trim()).map((b) => ({ id: b.id, level: b.level, text: plainText(b.text) }));
  const top = Math.min(6, ...all.map((h) => h.level));
  return all.map((h) => ({ ...h, level: h.level - top + 1 }));
}

/* ------------------------------ yazım kısayolları ----------------------------- */

/** Satır başı kısayolu: metin (ör. "- ", "[] ") -> { type, text, … } ya da null. */
export function shortcutFor(b, text, v) {
  if (b.type === "code" || !isText(b)) return null;
  const head = text.slice(0, v);
  const rest = () => splitMd(text, v)[1];
  let m;
  if ((m = head.match(/^(#{1,3}) $/))) return b.type === "h" && b.level === m[1].length ? null : { type: `h${m[1].length}`, text: rest() };
  if (/^\[[ ]?\] $/.test(head)) return { type: "todo", text: rest() };
  if (/^\[[xX]\] $/.test(head)) return { type: "todo", checked: true, text: rest() };
  if (b.type !== "p") return null;
  if (/^[-*+] $/.test(head)) return { type: "ul", text: rest() };
  if ((m = head.match(/^(\d{1,3})[.)] $/))) return { type: "ol", num: Number(m[1]), text: rest() };
  if (/^[>"] $/.test(head)) return { type: "quote", text: rest() };
  if (/^\+> $/.test(head)) return b.wrap ? null : { type: "toggle", text: rest() };
  if (/^! $/.test(head)) return b.wrap ? null : { type: "callout", text: rest() };
  if (text === "```") return { type: "code", text: "" };
  if (/^(---|\*\*\*|___)$/.test(text)) return { type: "hr" };
  return null;
}

/* ------------------------------- "/" komutları ------------------------------- */

export const TURN_TYPES = [
  { key: "p", label: "Metin", icon: "text" },
  { key: "h1", label: "Başlık 1", icon: "h1" },
  { key: "h2", label: "Başlık 2", icon: "h2" },
  { key: "h3", label: "Başlık 3", icon: "h3" },
  { key: "todo", label: "Yapılacak", icon: "todo" },
  { key: "ul", label: "Madde listesi", icon: "ul" },
  { key: "ol", label: "Numaralı liste", icon: "ol" },
  { key: "toggle", label: "Açılır bölüm", icon: "toggle" },
  { key: "quote", label: "Alıntı", icon: "quote" },
  { key: "callout", label: "Çağrı kutusu", icon: "callout" },
  { key: "code", label: "Kod", icon: "code" },
];
export const typeKey = (b) => (b.type === "h" ? `h${b.level}` : b.type);

export const COMMANDS = [
  { key: "p", group: "Temel", label: "Metin", hint: "Düz yazı", icon: "text", keywords: "metin paragraf yazi text" },
  { key: "h1", group: "Temel", label: "Başlık 1", hint: "# boşluk", icon: "h1", keywords: "baslik h1 heading buyuk" },
  { key: "h2", group: "Temel", label: "Başlık 2", hint: "## boşluk", icon: "h2", keywords: "baslik h2 heading orta" },
  { key: "h3", group: "Temel", label: "Başlık 3", hint: "### boşluk", icon: "h3", keywords: "baslik h3 heading kucuk" },
  { key: "todo", group: "Temel", label: "Yapılacak", hint: "[] boşluk", icon: "todo", keywords: "gorev todo onay kutu checkbox task" },
  { key: "ul", group: "Temel", label: "Madde listesi", hint: "- boşluk", icon: "ul", keywords: "liste madde bullet" },
  { key: "ol", group: "Temel", label: "Numaralı liste", hint: "1. boşluk", icon: "ol", keywords: "liste numara sirali ordered" },
  { key: "toggle", group: "Temel", label: "Açılır bölüm", hint: "Tıklayınca açılan içerik", icon: "toggle", keywords: "acilir gizle kapat toggle bolum" },
  { key: "quote", group: "Temel", label: "Alıntı", hint: "> boşluk", icon: "quote", keywords: "alinti quote" },
  { key: "callout", group: "Temel", label: "Çağrı kutusu", hint: "Renkli, simgeli kutu", icon: "callout", keywords: "cagri kutu bilgi uyari dikkat callout" },
  { key: "hr", group: "Temel", label: "Ayraç", hint: "---", icon: "hr", keywords: "ayrac cizgi divider" },
  { key: "image", group: "Medya", label: "Görsel", hint: "Yükle ya da yapıştır", icon: "image", keywords: "gorsel resim fotograf image" },
  { key: "bookmark", group: "Medya", label: "Bağlantı kartı", hint: "Web adresini kart yapar", icon: "link", keywords: "baglanti web adres url kart bookmark site" },
  { key: "code", group: "Medya", label: "Kod", hint: "``` ile", icon: "code", keywords: "kod code" },
  { key: "draw", group: "Medya", label: "Çizim", hint: "Bu nottaki çizimi yerleştir", icon: "draw", keywords: "cizim kalem" },
  { key: "table", group: "Düzen", label: "Tablo", hint: "3 × 3", icon: "table", keywords: "tablo table cizelge" },
  { key: "toc", group: "Düzen", label: "İçindekiler", hint: "Başlıklardan oluşur", icon: "toc", keywords: "icindekiler baslik toc" },
  { key: "page", group: "Ekle", label: "Sayfa bağla", hint: "[[ ile", icon: "page", keywords: "sayfa not baglanti link wiki" },
  { key: "newpage", group: "Ekle", label: "Yeni alt sayfa", hint: "Burada yeni sayfa açar", icon: "plus", keywords: "sayfa not yeni alt olustur" },
  { key: "mention", group: "Ekle", label: "Kişi an", hint: "@ ile", icon: "person", keywords: "kisi rehber mention an" },
  { key: "date", group: "Ekle", label: "Bugünün tarihi", hint: "Yazı olarak", icon: "date", keywords: "tarih bugun date" },
  { key: "time", group: "Ekle", label: "Şu anki saat", hint: "Yazı olarak", icon: "clock", keywords: "saat time simdi" },
  { key: "due", group: "Ekle", label: "Son tarih", hint: "@yarın gibi", icon: "date", keywords: "son tarih termin vade due" },
];

export const fold = (v) => lowerTr(v).replace(/[ıİ]/g, "i").replace(/\u0307/g, "").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c").replace(/[âà]/g, "a");
/** Türkçe karakterden bağımsız arama: adı eşleşen önce gelir. */
export function searchCommands(list, query = "") {
  const q = fold(query).trim();
  if (!q) return list;
  const rank = (c) => {
    const label = fold(c.label);
    if (label.startsWith(q)) return 0;
    if (label.split(/\s+/).some((w) => w.startsWith(q))) return 1;
    if (fold(c.keywords || "").split(/\s+/).some((w) => w.startsWith(q))) return 2;
    return label.includes(q) ? 3 : 9;
  };
  return list.map((c, i) => ({ c, i, r: rank(c) })).filter((x) => x.r < 9).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.c);
}

const DAYS = ["pazar", "pazartesi", "sali", "carsamba", "persembe", "cuma", "cumartesi"];
const MONTHS = ["ocak", "subat", "mart", "nisan", "mayis", "haziran", "temmuz", "agustos", "eylul", "ekim", "kasim", "aralik"];
/** "@" sonrası yazıdan tarih önerileri: [{ label, date }]. */
export function dateSuggestions(query = "", now = new Date()) {
  const q = fold(query).trim();
  const day = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
  const base = [
    { label: "Bugün", date: day(0) }, { label: "Yarın", date: day(1) },
    ...[1, 2, 3, 4, 5, 6, 0].map((w) => ({ label: day(((w - now.getDay() + 7) % 7) || 7).toLocaleDateString("tr-TR", { weekday: "long" }), key: DAYS[w], date: day(((w - now.getDay() + 7) % 7) || 7) })),
    { label: "Gelecek hafta", date: day(7) },
  ];
  if (!q) return base.slice(0, 2);
  const m = q.match(/^(\d{1,2})(?:[./ ]+(\d{1,2}|[a-z]{2,}))?(?:[./ ]+(\d{4}))?$/);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 31 && m[2]) {
    const month = /^\d/.test(m[2]) ? Number(m[2]) - 1 : MONTHS.findIndex((x) => x.startsWith(m[2]));
    if (month >= 0 && month < 12) {
      let d = new Date(m[3] ? Number(m[3]) : now.getFullYear(), month, Number(m[1]));
      if (!m[3] && d < day(0)) d = new Date(now.getFullYear() + 1, month, Number(m[1]));
      if (d.getMonth() === month) return [{ label: d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }), date: d }];
    }
  }
  return base.filter((x) => fold(x.label).startsWith(q) || (x.key || "").startsWith(q)).slice(0, 4);
}

/* ------------------------------------ pano ----------------------------------- */

/** Blokların güvenli HTML'i: metin kaçışlı, yalnız bilinen etiketler. */
export function blocksToHtml(blocks) {
  const out = [];
  let open = [];
  const close = (depth = 0) => { while (open.length > depth) out.push(`</li></${open.pop()}>`); };
  blocks.forEach((b) => {
    if (isList(b)) {
      const tag = b.type === "ol" ? "ol" : "ul";
      const d = (b.depth || 0) + 1;
      if (open.length > d) close(d);
      if (open.length === d && open[d - 1] !== tag) close(d - 1);
      if (open.length === d) out.push("</li>");
      while (open.length < d) { out.push(`<${tag}${tag === "ol" && b.num > 1 ? ` start="${b.num}"` : ""}>`); open.push(tag); if (open.length < d) out.push("<li>"); }
      out.push(`<li>${b.type === "todo" ? `<input type="checkbox"${b.checked ? " checked" : ""} disabled> ` : ""}${inlineHtml(b.text)}`);
      return;
    }
    close();
    if (b.type === "p") { if (b.text) out.push(`<p>${inlineHtml(b.text)}</p>`); }
    else if (b.type === "h") out.push(`<h${b.level}>${inlineHtml(b.text)}</h${b.level}>`);
    else if (b.type === "quote" || b.type === "callout") out.push(`<blockquote>${b.type === "callout" ? `${escapeHtml(b.icon || toneOf(b.tone).icon)} ` : ""}${inlineHtml(b.text)}</blockquote>`);
    else if (b.type === "toggle") out.push(`<p><strong>${inlineHtml(b.text)}</strong></p>`);
    else if (b.type === "code") out.push(`<pre><code>${escapeHtml(b.text)}</code></pre>`);
    else if (b.type === "hr") out.push("<hr>");
    else if (b.type === "image" && b.url) out.push(`<p><img src="${escapeHtml(b.url)}" alt="${escapeHtml(b.alt)}"></p>`);
    else if (b.type === "bookmark") out.push(`<p><a href="${escapeHtml(b.url)}">${escapeHtml(b.url)}</a></p>`);
    else if (b.type === "table") out.push(`<table><thead><tr>${b.cells[0].map((c) => `<th>${inlineHtml(c)}</th>`).join("")}</tr></thead><tbody>${b.cells.slice(1).map((r) => `<tr>${r.map((c) => `<td>${inlineHtml(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
  });
  close();
  return out.join("");
}
