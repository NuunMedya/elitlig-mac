// Panodan gelen HTML (Word, Google Docs, web) -> temiz bloklar. Yalnız bilinen etiketler okunur;
// betik, stil, form ve gömülü çerçeveler atılır. HTML hiçbir zaman sayfaya konmaz: DOMParser belgesi
// (betik çalıştırmaz) gezilir, çıktı blok modelidir.
import { ATOM, HIGHLIGHTS, SAFE_HREF, normRuns, parseRuns, toMd } from "./blockInline";
import { blocksToMd, make, normalize, parseDoc } from "./blockCore";

const DROP = new Set(["SCRIPT", "STYLE", "HEAD", "META", "LINK", "TITLE", "NOSCRIPT", "IFRAME", "OBJECT", "EMBED", "SVG", "TEMPLATE", "BUTTON", "SELECT", "TEXTAREA", "CANVAS", "VIDEO", "AUDIO", "MATH", "FORM_CONTROL", "O:P"]);
const BLOCK = new Set(["P", "DIV", "SECTION", "ARTICLE", "MAIN", "HEADER", "FOOTER", "ASIDE", "NAV", "FIGURE", "FIGCAPTION", "ADDRESS", "DL", "DT", "DD", "UL", "OL", "LI", "TABLE", "PRE", "BLOCKQUOTE", "H1", "H2", "H3", "H4", "H5", "H6", "HR", "FORM", "FIELDSET", "DETAILS", "SUMMARY", "CENTER"]);

const styleOf = (el) => String(el.getAttribute?.("style") || "").toLowerCase();
function marksOf(el, marks) {
  const m = { ...marks };
  const tag = el.tagName;
  const style = styleOf(el);
  const weight = style.match(/font-weight:\s*(\w+)/)?.[1];
  if (weight ? weight === "bold" || weight === "bolder" || Number(weight) >= 600 : tag === "B" || tag === "STRONG") m.b = true;
  else if (weight && (tag === "B" || tag === "STRONG" || Number(weight) < 600 || weight === "normal")) delete m.b;
  if (/font-style:\s*italic/.test(style) || ((tag === "I" || tag === "EM" || tag === "CITE") && !/font-style:\s*normal/.test(style))) m.i = true;
  if (["S", "STRIKE", "DEL"].includes(tag) || /text-decoration[^;]*line-through/.test(style)) m.s = true;
  if (["CODE", "KBD", "SAMP", "TT"].includes(tag)) m.c = true;
  if (tag === "MARK") { const c = el.getAttribute("data-c"); m.h = HIGHLIGHTS.some((h) => h.key === c) ? c : "y"; }
  if (tag === "A") { const href = (el.getAttribute("href") || "").trim(); if (SAFE_HREF.test(href)) m.a = href; }
  return m;
}
const safeImg = (el) => { const src = (el.getAttribute("src") || "").trim(); return /^https?:\/\/[^\s)]+$/i.test(src) ? src : ""; };
const hasBlock = (el) => [...el.children].some((c) => BLOCK.has(c.tagName) || hasBlock(c));

/** Satır içi içerik -> parçalar. */
function inlineRuns(node, marks = {}, out = [], pre = false) {
  node.childNodes.forEach((n) => {
    if (n.nodeType === 3) {
      const t = pre ? n.nodeValue : n.nodeValue.replace(/[\t\n\r\f ]+/g, " ");
      if (t) out.push({ t: t.replace(/\u00a0/g, " ").replace(/[\u200b\ufeff\ufffc]/g, ""), m: marks });
      return;
    }
    if (n.nodeType !== 1 || DROP.has(n.tagName.toUpperCase())) return;
    if (n.tagName === "BR") { out.push({ t: "\n", m: {} }); return; }
    if (n.tagName === "INPUT") return;
    if (/mso-list:\s*ignore/.test(styleOf(n)) || /display:\s*none/.test(styleOf(n))) return;
    if (n.tagName === "IMG") { const url = safeImg(n); if (url) out.push({ t: ATOM, m: {}, atom: "image", url, alt: "", src: `![${String(n.getAttribute("alt") || "").replace(/[[\]\n]/g, " ").trim()}](${url})` }); return; }
    inlineRuns(n, marksOf(n, marks), out, pre);
  });
  return out;
}
/** Boşlukları sadeleştirir: satır başı/sonu boşluğu, art arda boşluk. */
function tidy(runs) {
  const out = [];
  let last = "\n";
  normRuns(runs).forEach((r) => {
    if (r.atom) { out.push(r); last = "x"; return; }
    let t = r.t.replace(/ *\n */g, "\n").replace(/ {2,}/g, " ");
    if (/[\s]$/.test(last)) t = t.replace(/^ +/, "");
    if (t) { out.push({ ...r, t }); last = t; }
  });
  while (out.length && !out[out.length - 1].atom) {
    const r = out[out.length - 1];
    const t = r.t.replace(/\s+$/, "");
    if (t) { out[out.length - 1] = { ...r, t }; break; }
    out.pop();
  }
  while (out.length && !out[0].atom && /^\s/.test(out[0].t)) { const t = out[0].t.replace(/^\s+/, ""); if (t) { out[0] = { ...out[0], t }; break; } out.shift(); }
  return out;
}
const mdOf = (el, marks) => toMd(tidy(inlineRuns(el, marks))).md;

const checkOf = (li) => {
  if (li.getAttribute("role") === "checkbox" || li.hasAttribute("aria-checked")) return li.getAttribute("aria-checked") === "true";
  const box = [...li.querySelectorAll("input[type=checkbox]")].find((x) => x.closest("li") === li);
  return box ? box.hasAttribute("checked") : null;
};

/** HTML belgesinin gövdesi -> bloklar. */
export function nodeToBlocks(root) {
  const out = [];
  let loose = [];
  const text = (type, md, data = {}) => {
    if (!md.trim()) return;
    const single = type !== "p" && type !== "quote";
    const images = type === "p" && parseRuns(md);
    // Yalnız görselden oluşan satır görsel bloğudur.
    if (images && images.every((r) => r.atom === "image" || !r.t.trim())) { images.filter((r) => r.atom).forEach((r) => out.push(make("image", { url: r.url, alt: r.alt }))); return; }
    if (type === "p") { md.split(/\n{2,}/).forEach((t) => out.push(make("p", { text: t }))); return; }
    out.push(make(type, { ...data, text: single ? md.replace(/\s*\n\s*/g, " ") : md }));
  };
  const flush = () => { if (loose.length) { text("p", toMd(tidy(loose)).md); loose = []; } };
  const list = (el, depth, marks) => {
    [...el.childNodes].forEach((n) => {
      if (n.nodeType !== 1) return;
      if (n.tagName === "UL" || n.tagName === "OL") { list(n, depth + 1, marks); return; } // Google Docs: iç liste kardeş durur
      if (n.tagName !== "LI") { walk(n, marks); return; }
      const inner = marksOf(n, marks);
      const own = [];
      const later = [];
      n.childNodes.forEach((c) => {
        if (c.nodeType === 1 && (c.tagName === "UL" || c.tagName === "OL")) later.push(() => list(c, depth + 1, marks));
        else if (c.nodeType === 1 && ["TABLE", "PRE"].includes(c.tagName)) later.push(() => walk(c, marks));
        else if (c.nodeType === 1 && !DROP.has(c.tagName.toUpperCase())) {
          const nested = [...c.querySelectorAll("ul,ol")].filter((x) => !x.parentElement.closest("li,ul,ol") || x.parentElement.closest("li") === n);
          const copy = c.cloneNode(true);
          if (nested.length) copy.querySelectorAll("ul,ol").forEach((x) => x.remove());
          if (own.length && BLOCK.has(c.tagName)) own.push({ t: " ", m: {} });
          const holder = c.ownerDocument.createElement("div");
          holder.appendChild(copy);
          inlineRuns(holder, inner, own);
          nested.filter((x) => !nested.some((y) => y !== x && y.contains(x))).forEach((x) => later.push(() => list(x, depth + 1, marks)));
        } else if (c.nodeType === 3) { const holder = c.ownerDocument.createElement("div"); holder.appendChild(c.cloneNode()); inlineRuns(holder, inner, own); }
      });
      const checked = checkOf(n);
      const type = checked != null ? "todo" : el.tagName === "OL" ? "ol" : "ul";
      const level = Math.min(8, Number(n.getAttribute("aria-level") || 0) > depth + 1 ? Number(n.getAttribute("aria-level")) - 1 : depth);
      text(type, toMd(tidy(own)).md, { depth: level, ...(type === "todo" ? { checked } : {}) });
      later.forEach((f) => f());
    });
  };
  const walk = (el, marks) => {
    const tag = el.tagName?.toUpperCase();
    if (el.nodeType === 3) { inlineRuns({ childNodes: [el] }, marks, loose); return; }
    if (el.nodeType !== 1 || DROP.has(tag)) return;
    if (/display:\s*none/.test(styleOf(el))) return;
    const m = marksOf(el, marks);
    if (/^H[1-6]$/.test(tag)) { flush(); text("h", mdOf(el, { ...marks, b: undefined }).replace(/^\*\*([^*]+)\*\*$/, "$1"), { level: Math.min(3, Number(tag[1])) }); return; }
    if (tag === "HR") { flush(); out.push(make("hr")); return; }
    if (tag === "PRE") {
      flush();
      const lang = (el.querySelector("code")?.className || "").match(/language-([\w+-]+)/)?.[1] || "";
      out.push(make("code", { text: inlineRuns(el, {}, [], true).map((r) => (r.atom ? "" : r.t)).join("").replace(/\n$/, ""), lang }));
      return;
    }
    if (tag === "UL" || tag === "OL") { flush(); list(el, 0, marks); return; }
    if (tag === "LI") { flush(); const box = el.ownerDocument.createElement("ul"); box.appendChild(el.cloneNode(true)); list(box, 0, marks); return; }
    if (tag === "TABLE") {
      flush();
      const rows = [...el.querySelectorAll("tr")].filter((r) => r.closest("table") === el).map((r) => [...r.children].filter((c) => /^T[DH]$/.test(c.tagName)).map((c) => mdOf(c, {}).replace(/\s*\n\s*/g, " ")));
      const width = Math.max(0, ...rows.map((r) => r.length));
      // Tek hücreli tablo düzen içindir (e-posta, Word): içeriği düz akar.
      if (width <= 1) { el.querySelectorAll("td,th").forEach((c) => { if (c.closest("table") === el) { c.childNodes.forEach((n) => walk(n, marks)); flush(); } }); return; }
      out.push(make("table", { cells: rows.map((r) => Array.from({ length: width }, (_, i) => r[i] || "")), aligns: Array(width).fill("") }));
      return;
    }
    if (tag === "BLOCKQUOTE") { flush(); text("quote", hasBlock(el) ? [...el.children].map((c) => mdOf(c, marks)).filter(Boolean).join("\n") : mdOf(el, marks)); return; }
    const mso = styleOf(el).match(/mso-list:\s*\w+\s+level(\d)/);
    if (mso || /MsoListParagraph/.test(el.className || "")) {
      flush();
      const bullet = [...el.querySelectorAll("span")].find((x) => /mso-list:\s*ignore/.test(styleOf(x)))?.textContent || "";
      const raw = mdOf(el, marks);
      const lead = bullet ? "" : raw.match(/^(?:[·•o§▪-]|\d{1,3}[.)])\s+/)?.[0] || "";
      text(/^\s*[\da-z]{1,3}[.)]/i.test(bullet || lead) ? "ol" : "ul", raw.slice(lead.length), { depth: Math.max(0, Number(mso?.[1] || 1) - 1) });
      return;
    }
    if (BLOCK.has(tag)) {
      flush();
      if (hasBlock(el)) { el.childNodes.forEach((n) => walk(n, m)); flush(); } else text("p", mdOf(el, m));
      return;
    }
    if (hasBlock(el)) { el.childNodes.forEach((n) => walk(n, m)); return; } // Google Docs: <b> içinde bloklar
    const holder = { childNodes: [el] };
    inlineRuns(holder, marks, loose);
  };
  root.childNodes.forEach((n) => walk(n, {}));
  flush();
  return normalize(out);
}

/** HTML metni -> bloklar (DOMParser: betik çalışmaz, dosya yüklenmez). */
export function htmlToBlocks(html) {
  const clean = String(html || "").replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, (m) => (/supportLists/i.test(m) ? m.replace(/<!--\[if[^>]*\]>|<!\[endif\]-->/gi, "") : ""));
  const doc = new DOMParser().parseFromString(clean, "text/html");
  return doc.body ? nodeToBlocks(doc.body) : [];
}

const OWN = "data-elitlig-md";
/** Pano içeriği -> bloklar. Kendi kopyamızsa düz metindeki Markdown kullanılır. */
export function clipboardToBlocks({ html = "", text = "" }) {
  const plain = String(text).replace(/\r\n?/g, "\n");
  if (html && !html.includes(OWN)) {
    const blocks = htmlToBlocks(html);
    if (blocks.length) return blocks;
  }
  if (!plain) return [];
  return parseDoc(plain.replace(/^\n+|\n+$/g, "")).blocks.map((b, i) => (i ? b : { ...b, gap: undefined }));
}
export const wrapHtml = (html) => `<div ${OWN}="1">${html}</div>`;
export { blocksToMd };
