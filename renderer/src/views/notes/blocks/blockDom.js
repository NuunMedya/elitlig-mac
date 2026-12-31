// Düzenlenebilir alan <-> parçalar (blockInline). DOM elle kurulur (innerHTML yok), imleç görünen
// karakter konumuyla (v) tutulur. ZW: biçimin / bütünün dışına imleç koyabilmek için görünmez karakter;
// okurken atılır, metne yazılmaz.
import { ATOM, SAFE_HREF, parseRuns } from "./blockInline";
import { dueLabel, dueTone } from "./noteBase";

const ZW = "\u200b";
const clean = (s) => s.replace(/\u200b/g, "");
const el = (tag, cls, attrs = {}) => { const n = document.createElement(tag); if (cls) n.className = cls; Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); return n; };

function atomNode(r, look) {
  if (r.atom === "image") {
    const box = el("span", "bk-inimg", { "data-atom": "image", "data-src": r.src, contenteditable: "false" });
    const img = el("img", "", { src: r.url, alt: r.alt || "Görsel", loading: "lazy", draggable: "false" });
    box.appendChild(img);
    return box;
  }
  if (r.atom === "due") {
    const box = el("span", `bk-due is-${dueTone(r.value) || "later"}`, { "data-atom": "due", "data-src": r.src, "data-value": r.value, contenteditable: "false" });
    box.textContent = dueLabel(r.value);
    return box;
  }
  const box = el("span", "bk-wiki", { "data-atom": "wiki", "data-src": r.src, "data-title": r.title, contenteditable: "false", role: "link" });
  box.textContent = r.label;
  if (look) dressWiki(box, look);
  return box;
}
/** Sayfa bağlantısına simge ve "yok" görünümü verir. */
export function dressWiki(node, look) {
  const note = look(node.getAttribute("data-title"));
  node.classList.toggle("is-missing", !note);
  node.setAttribute("data-emoji", note?.emoji || (note ? "📄" : "＋"));
  node.title = note ? "Sayfayı aç" : "Bu adda sayfa yok; tıklayınca oluşturulur";
}

/** Markdown'ı alana çizer. */
export function renderMd(root, md, look) {
  const runs = parseRuns(md);
  const frag = document.createDocumentFragment();
  runs.forEach((r, i) => {
    let node;
    if (r.atom) node = atomNode(r, look);
    else {
      const parts = r.t.split("\n");
      node = parts.length === 1 ? document.createTextNode(r.t) : document.createDocumentFragment();
      if (parts.length > 1) parts.forEach((p, k) => { if (k) node.appendChild(document.createElement("br")); if (p) node.appendChild(document.createTextNode(p)); });
    }
    const m = r.m || {};
    const wrap = (tag, cls, attrs) => { const w = el(tag, cls, attrs); w.appendChild(node); node = w; };
    if (m.c) wrap("code", "bk-code-in");
    if (m.h) wrap("mark", `bk-hl is-${m.h}`, { "data-c": m.h });
    if (m.s) wrap("s");
    if (m.i) wrap("em");
    if (m.b) wrap("strong");
    if (m.a && SAFE_HREF.test(m.a)) wrap("a", /[?&]kisi=\d+/.test(m.a) && /^@/.test(r.t) ? "bk-person" : "", { href: m.a, target: "_blank", rel: "noopener noreferrer", ...(m.auto ? { "data-auto": "1" } : {}) });
    if (r.atom && (i === 0 || runs[i - 1].atom)) frag.appendChild(document.createTextNode(ZW));
    frag.appendChild(node);
    if (r.atom && i === runs.length - 1) frag.appendChild(document.createTextNode(ZW));
  });
  if (!runs.length || md.endsWith("\n")) frag.appendChild(document.createElement("br"));
  root.replaceChildren(frag);
  root.bkMd = md;
}

const isAtom = (n) => n.nodeType === 1 && n.hasAttribute("data-atom");
const isBlock = (n) => n.nodeType === 1 && (n.tagName === "DIV" || n.tagName === "P");

/** Alanın içeriğini parçalara okur. */
export function readRuns(root) {
  const out = [];
  const walk = (n, m) => {
    if (n.nodeType === 3) { const t = clean(n.nodeValue).replace(/\u00a0/g, " ").replace(/\r\n?/g, "\n"); if (t) out.push({ t, m }); return; }
    if (n.nodeType !== 1) return;
    if (isAtom(n)) {
      const src = n.getAttribute("data-src");
      const r = parseRuns(src)[0];
      if (r?.atom) out.push({ ...r, at: undefined, m });
      return;
    }
    if (n.tagName === "BR") { out.push({ t: "\n", m: {}, br: true }); return; }
    const next = { ...m };
    const st = n.style || {};
    if (n.tagName === "STRONG" || n.tagName === "B" || Number(st.fontWeight) >= 600 || st.fontWeight === "bold") next.b = true;
    if (n.tagName === "EM" || n.tagName === "I" || st.fontStyle === "italic") next.i = true;
    if (["S", "STRIKE", "DEL"].includes(n.tagName)) next.s = true;
    if (n.tagName === "CODE") next.c = true;
    if (n.tagName === "MARK") next.h = n.getAttribute("data-c") || "y";
    if (n.tagName === "A") { next.a = n.getAttribute("href"); if (n.hasAttribute("data-auto")) { next.auto = true; next.a = clean(n.textContent); } }
    if (isBlock(n) && n !== root && out.length) out.push({ t: "\n", m: {} });
    n.childNodes.forEach((c) => walk(c, next));
  };
  root.childNodes.forEach((c) => walk(c, {}));
  // Sondaki <br> yalnız dolgu.
  if (out.length && out[out.length - 1].br) out.pop();
  return out.map(({ br, ...r }) => r);
}

/** DOM konumu -> görünen konum. */
export function visOf(root, node, offset) {
  let v = 0;
  let done = false;
  const walk = (n) => {
    if (done) return;
    if (n === node && n.nodeType === 1 && !isAtom(n)) { for (let i = 0; i < offset && i < n.childNodes.length; i += 1) walk(n.childNodes[i]); done = true; return; }
    if (n.nodeType === 3) { v += clean(n === node ? n.nodeValue.slice(0, offset) : n.nodeValue).length; if (n === node) done = true; return; }
    if (n.nodeType !== 1) return;
    if (isAtom(n)) { if (n.contains(node)) { v += offset ? 1 : 0; done = true; return; } v += 1; return; }
    if (n.tagName === "BR") { v += 1; return; }
    n.childNodes.forEach(walk);
  };
  walk(root);
  return v;
}

/** Alandaki seçim: { v0, v1, back } ya da null. */
export function readSel(root) {
  const s = window.getSelection();
  if (!s || !s.rangeCount || !root.contains(s.anchorNode) || !root.contains(s.focusNode)) return null;
  const a = visOf(root, s.anchorNode, s.anchorOffset);
  const f = s.isCollapsed ? a : visOf(root, s.focusNode, s.focusOffset);
  return { v0: Math.min(a, f), v1: Math.max(a, f), back: f < a };
}

/** Görünen konum -> DOM konumu. out: biçimin dışına (görünmez karakterle) konur. */
function pointOf(root, v, out) {
  let left = v;
  let found = null;
  const walk = (n) => {
    if (found) return;
    if (n.nodeType === 3) {
      const len = clean(n.nodeValue).length;
      if (left <= len && (len || clean(n.nodeValue) !== n.nodeValue)) {
        let o = 0;
        let k = left;
        while (o < n.nodeValue.length && (k > 0 || n.nodeValue[o] === ZW)) { if (n.nodeValue[o] !== ZW) k -= 1; if (k < 0) break; o += 1; }
        found = { node: n, offset: o };
        return;
      }
      left -= len;
      return;
    }
    if (n.nodeType !== 1) return;
    if (isAtom(n) || n.tagName === "BR") {
      const idx = [...n.parentNode.childNodes].indexOf(n);
      if (left <= 0) { found = { node: n.parentNode, offset: idx }; return; }
      left -= 1;
      if (left === 0 && n.tagName === "BR" && !(n.nextSibling && n.nextSibling.nodeType === 3)) found = { node: n.parentNode, offset: idx + 1 };
      return;
    }
    n.childNodes.forEach(walk);
  };
  root.childNodes.forEach(walk);
  if (!found) found = { node: root, offset: root.lastChild?.tagName === "BR" ? root.childNodes.length - 1 : root.childNodes.length };
  if (out && found.node !== root && found.node.parentNode !== root) {
    let top = found.node;
    while (top.parentNode !== root) top = top.parentNode;
    if (v > 0) {
      let next = top.nextSibling;
      if (!next || next.nodeType !== 3) { next = document.createTextNode(ZW); root.insertBefore(next, top.nextSibling); } else if (next.nodeValue[0] !== ZW) next.nodeValue = ZW + next.nodeValue;
      return { node: next, offset: 1 };
    }
    const before = document.createTextNode(ZW);
    root.insertBefore(before, top);
    return { node: before, offset: 1 };
  }
  return found;
}

export function setSel(root, v0, v1 = v0, { out = false } = {}) {
  const s = window.getSelection();
  if (!s) return;
  const a = pointOf(root, v0, out && v0 === v1);
  const b = v1 === v0 ? a : pointOf(root, v1, false);
  const range = document.createRange();
  range.setStart(a.node, a.offset);
  range.setEnd(b.node, b.offset);
  s.removeAllRanges();
  s.addRange(range);
}

/** İmleci yeni bir biçim öğesinin içine koyar (yazılacak ilk harf biçimli olsun). */
export function openMark(root, marks) {
  const s = window.getSelection();
  if (!s?.rangeCount) return;
  const range = s.getRangeAt(0);
  let node = document.createTextNode(ZW);
  const caret = node;
  const wrap = (tag, cls, attrs) => { const w = el(tag, cls, attrs); w.appendChild(node); node = w; };
  if (marks.c) wrap("code", "bk-code-in");
  if (marks.h) wrap("mark", `bk-hl is-${marks.h}`, { "data-c": marks.h });
  if (marks.s) wrap("s");
  if (marks.i) wrap("em");
  if (marks.b) wrap("strong");
  // İmleç bir biçimin içindeyse öğe bölünür; yeni parça üst düzeye konur.
  let top = range.startContainer;
  if (top !== root) {
    while (top.parentNode && top.parentNode !== root) top = top.parentNode;
    const tail = document.createRange();
    tail.setStart(range.startContainer, range.startOffset);
    tail.setEndAfter(top);
    const rest = tail.extractContents();
    root.insertBefore(node, top.nextSibling);
    if (rest.textContent) root.insertBefore(rest, node.nextSibling);
  } else root.insertBefore(node, root.childNodes[range.startOffset] || null);
  const r = document.createRange();
  r.setStart(caret, 1);
  r.collapse(true);
  s.removeAllRanges();
  s.addRange(r);
}

/** İmlecin hemen solundaki / sağındaki görünmez karakter ya da bütün. */
export function besideCaret(dir) {
  const s = window.getSelection();
  if (!s?.isCollapsed || !s.anchorNode) return null;
  let n = s.anchorNode;
  let o = s.anchorOffset;
  if (n.nodeType === 3) {
    const c = dir < 0 ? n.nodeValue[o - 1] : n.nodeValue[o];
    if (c === ZW) return "zw";
    if (c !== undefined) return null;
    const sib = dir < 0 ? n.previousSibling : n.nextSibling;
    return sib && isAtom(sib) ? "atom" : sib?.nodeType === 3 && clean(sib.nodeValue) !== sib.nodeValue ? "zw" : null;
  }
  n = n.childNodes[dir < 0 ? o - 1 : o];
  o = 0;
  return n && isAtom(n) ? "atom" : n?.nodeType === 3 && !clean(n.nodeValue) ? "zw" : null;
}

/** İmlecin ekrandaki dikdörtgeni. */
export function caretRect(root) {
  const s = window.getSelection();
  const box = root.getBoundingClientRect();
  const line = parseFloat(window.getComputedStyle(root).lineHeight) || 24;
  const fallback = { left: box.left, right: box.left, top: box.top, bottom: box.top + Math.min(box.height, line), height: line };
  if (!s?.rangeCount || !root.contains(s.focusNode)) return fallback;
  const r = document.createRange();
  r.setStart(s.focusNode, s.focusOffset);
  r.collapse(true);
  const rect = r.getClientRects ? [...r.getClientRects()].pop() : null;
  if (rect && rect.height) return rect;
  // Boş satır: yanındaki <br>.
  const near = s.focusNode.nodeType === 1 ? s.focusNode.childNodes[s.focusOffset] || s.focusNode.childNodes[s.focusOffset - 1] : null;
  const b = near?.nodeType === 1 ? near.getBoundingClientRect() : null;
  return b && b.height ? b : fallback;
}

export function atEdge(root, dir) {
  const c = caretRect(root);
  const b = root.getBoundingClientRect();
  const style = window.getComputedStyle(root);
  const room = Math.max(6, c.height * 0.6);
  return dir < 0 ? c.top - b.top - (parseFloat(style.paddingTop) || 0) < room : b.bottom - c.bottom - (parseFloat(style.paddingBottom) || 0) < room;
}

/** İmleci x hizasında ilk / son satıra koyar. */
export function setSelAtX(root, x, dir) {
  const b = root.getBoundingClientRect();
  const style = window.getComputedStyle(root);
  const line = parseFloat(style.lineHeight) || 24;
  const y = dir > 0 ? b.top + (parseFloat(style.paddingTop) || 0) + line / 2 : b.bottom - (parseFloat(style.paddingBottom) || 0) - line / 2;
  const px = Math.max(b.left + 1, Math.min(b.right - 2, x));
  let node = null;
  let offset = 0;
  if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(px, y); if (p) { node = p.offsetNode; offset = p.offset; } }
  else if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(px, y); if (r) { node = r.startContainer; offset = r.startOffset; } }
  if (node && root.contains(node)) setSel(root, visOf(root, node, offset));
  else setSel(root, dir > 0 ? 0 : Infinity);
}
export { ATOM };
