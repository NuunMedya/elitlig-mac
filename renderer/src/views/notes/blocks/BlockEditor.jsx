// Not Defteri blok düzenleyicisi: yazarken biçimli görünen tek yüzey. Gövde Markdown olarak girer ve
// çıkar (blockCore); her yazı bloğu kendi düzenlenebilir alanıdır (blockDom). Bütün değişiklikler
// commit() üzerinden geçer: geri al / yinele tek geçmişten çalışır.
//
// Klavye: "/" ekle · [[ sayfa · @ tarih, kişi, sayfa · Enter böl · Backspace birleştir · Tab girinti ·
// Esc bloğu seç · Shift+ok çoklu seçim · ⌘D çoğalt · ⌘⇧↑↓ taşı · ⌘B/I/E/K biçim · ⌘Z geri al.
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import Glyph from "./icons";
import { Row } from "./BlockViews";
import { DueBox, Item, Layer, PickMenu, SelectionBar, ToneRow, TurnGrid } from "./BlockMenus";
import { atEdge, besideCaret, caretRect, dressWiki, openMark, readRuns, readSel, renderMd, setSel, setSelAtX } from "./blockDom";
import { inlineHtml, markOf, mdLength, mdToVis, parseRuns, replaceMd, runsText, sameRuns, setMark, sliceRuns, toMd, visText } from "./blockInline";
import {
  COMMANDS, blocksToHtml, blocksToMd, convertIds, convertOne, dateSuggestions, displayNumbers, duplicateIds, edit, emptyTable, expandIds, fold, indentIds, indexOf, insertAfter, insertAt,
  isEmptyP, isHead, isList, isMultiline, isText, make, mergeBack, mergeForward, moveIds, normalize, parseDoc, removeIds, replaceBlock, searchCommands, serializeDoc, setText, shiftIds, shortcutFor,
  splitBlock, tableOp, tocOf, todoInfo, todoWithDue, toggleTodo, toneOf, typeKey,
} from "./blockCore";
import { clipboardToBlocks, wrapHtml } from "./pasteCore";
import { dueKey, findByTitle, lowerTr, slashContext, wikiContext } from "./noteBase";
import "./theme.css";
import "./blocks.css";

const EMPTY = [];
const URL_ONLY = /^https?:\/\/[^\s<>()]+$/i;
const imagesOf = (transfer) => [...(transfer?.files || [])].filter((f) => /^image\/(png|jpe?g|webp|gif|avif)$/.test(f.type));
const atContext = (value, caret) => { const m = value.slice(0, caret).match(/(^|[\s(])@([\p{L}\p{N}./ ]{0,30})$/u); return m && !/ {2}|^ /.test(m[2]) ? { from: caret - m[2].length - 1, query: m[2] } : null; };
const TURN_KEYS = { "alt+0": "p", "alt+1": "h1", "alt+2": "h2", "alt+3": "h3", "shift+8": "ul", "shift+*": "ul", "shift+(": "todo", "shift+7": "ol", "shift+/": "ol", "shift+9": "todo", "shift+.": "quote", "shift+:": "quote" };
const MARK_KEYS = { b: "b", i: "i", e: "c", "shift+x": "s", "shift+h": "h" };

const BlockEditor = forwardRef(({
  value = "", onChange, readOnly = false, notes = EMPTY, onOpenNote, onCreatePage, onImage, onTaskSend, commands = EMPTY,
  people = EMPTY, personHref, onOpenPerson, drawings = EMPTY, renderDrawing, onError,
}, outer) => {
  const root = useRef(null);
  const made = useRef(new WeakMap());
  const file = useRef(null);
  const doc = useRef(null);
  const sent = useRef(value ?? ""); // en son bilinen gövde (dışarı verilen ya da dışarıdan gelen)
  if (!doc.current) doc.current = parseDoc(value ?? "");
  const [, draw] = useState(0);
  const past = useRef([]);
  const future = useRef([]);
  const group = useRef({ key: "", at: 0, from: 0 });
  const lastSel = useRef(null);
  const wanted = useRef(null); // çizimden sonra konacak imleç
  const composing = useRef(false);
  const hot = useRef(null); // seçim yokken basılan biçim (yazılacak ilk harfe uygulanır)
  const still = useRef(false); // son basışta fare oynamadı mı
  const press = useRef(null); // fareyle başlayan seçim
  const [closed, setClosed] = useState(() => new Set(doc.current.blocks.filter((b) => b.type === "toggle").map((b) => b.id)));
  const [pick, setPickState] = useState(null); // { a, h, soft }
  const pickRef = useRef(null);
  const [menu, setMenu] = useState(null); // slash | page | at | block | due | table | callout | link
  const [bar, setBar] = useState(null);
  const [hover, setHover] = useState(null);
  const [drag, setDrag] = useState(false);
  const [active, setActive] = useState(null);
  const [sentTasks, setSentTasks] = useState(() => new Set());
  const coarse = useMemo(() => typeof window !== "undefined" && Boolean(window.matchMedia?.("(pointer: coarse)").matches), []);

  const setPick = (p) => { pickRef.current = p; setPickState(p); };
  const blocks = doc.current.blocks;
  const hiddenIn = (list) => list.filter((b) => !(b.wrap && !isHead(b) && b.wk === "toggle" && closed.has(b.wrap)));
  const visible = hiddenIn(blocks);
  const find = (id) => doc.current.blocks.find((b) => b.id === id);
  const pickedIds = () => {
    const p = pickRef.current;
    if (!p) return [];
    const list = hiddenIn(doc.current.blocks);
    const a = indexOf(list, p.a);
    const h = indexOf(list, p.h);
    return a < 0 || h < 0 ? [] : list.slice(Math.min(a, h), Math.max(a, h) + 1).map((b) => b.id);
  };

  /* ------------------------------- alanlar, imleç ------------------------------- */

  const fieldOf = (id, cell) => root.current?.querySelector(cell ? `[data-edit="${id}"][data-cell="${cell}"]` : `[data-edit="${id}"]:not([data-cell]),[data-code="${id}"],[data-edit="${id}"][data-cell="0,0"],[data-cap="${id}"]`);
  const rowOf = (id) => root.current?.querySelector(`[data-b="${id}"]`);
  const here = () => {
    const f = document.activeElement?.closest?.("[data-edit]");
    if (!f || !root.current.contains(f)) return null;
    const s = readSel(f);
    return { el: f, id: f.dataset.edit, cell: f.dataset.cell, v0: s?.v0 ?? 0, v1: s?.v1 ?? 0, back: s?.back };
  };
  const place = (w) => {
    const f = fieldOf(w.id, w.cell);
    if (!f) return false;
    f.focus({ preventScroll: true });
    if (f.dataset.edit) {
      if (w.x != null) setSelAtX(f, w.x, w.dir); else setSel(f, w.v ?? 0, w.v2 ?? w.v ?? 0, { out: w.out });
    } else if (f.setSelectionRange) { const v = Math.min(w.v === Infinity || w.dir < 0 ? f.value.length : w.v || 0, f.value.length); f.setSelectionRange(v, w.v2 != null ? w.v2 : v); }
    const r = f.dataset.edit ? caretRect(f) : f.getBoundingClientRect();
    const vh = window.visualViewport?.height || window.innerHeight;
    if (r.top < 70 || r.bottom > vh - (coarse ? 70 : 24)) (f.dataset.edit && f.offsetHeight > vh / 2 ? window.getSelection().focusNode?.parentElement || f : f).scrollIntoView?.({ block: "nearest" });
    lastSel.current = { id: w.id, cell: w.cell, v: w.v === Infinity ? mdLength(find(w.id)?.text || "") : w.v || 0, v2: w.v2 };
    return true;
  };
  useLayoutEffect(() => {
    const w = wanted.current;
    if (!w) return;
    wanted.current = null;
    if (w.root) root.current.focus({ preventScroll: true }); else place(w);
  });
  const redraw = () => draw((n) => n + 1);
  const goto = (w) => {
    const b = find(w.id);
    if (b?.wrap && b.wk === "toggle" && !isHead(b)) setClosed((c) => { if (!c.has(b.wrap)) return c; const n = new Set(c); n.delete(b.wrap); return n; });
    setPick(null);
    wanted.current = w;
    redraw();
  };
  const select = (a, h = a, soft = false) => {
    setPick({ a, h, soft });
    setBar(null); setMenu(null);
    window.getSelection()?.removeAllRanges();
    wanted.current = { root: true };
    redraw();
    window.requestAnimationFrame(() => rowOf(h)?.scrollIntoView?.({ block: "nearest" }));
  };

  /* --------------------------------- geçmiş, kayıt -------------------------------- */

  const publish = () => {
    const md = serializeDoc(doc.current);
    if (md === sent.current) return;
    sent.current = md;
    onChange?.(md);
  };
  /** Tek değişiklik kapısı. key: art arda gelen aynı işler tek geri alma adımıdır. */
  const commit = (next, { focus, key = "", ids } = {}) => {
    if (readOnly) return;
    const now = Date.now();
    const g = group.current;
    const joined = key && g.key === key && now - g.at < 1200 && now - g.from < 6000;
    if (!joined) {
      past.current.push({ doc: doc.current, sel: lastSel.current, pick: pickRef.current });
      if (past.current.length > 300) past.current.shift();
    }
    group.current = { key, at: now, from: joined ? g.from : now };
    future.current = [];
    doc.current = { ...doc.current, blocks: normalize(next) };
    if (focus) goto(focus);
    else if (ids) select(ids[0], ids[ids.length - 1]);
    redraw();
    publish();
  };
  const travel = (from, to) => {
    const step = from.current.pop();
    if (!step) return;
    to.current.push({ doc: doc.current, sel: lastSel.current, pick: pickRef.current });
    group.current = { key: "", at: 0, from: 0 };
    const before = doc.current.blocks;
    doc.current = step.doc;
    hot.current = null;
    setMenu(null); setBar(null);
    const now = step.doc.blocks;
    const sel = step.sel && indexOf(now, step.sel.id) >= 0 ? step.sel : null;
    if (step.pick && indexOf(now, step.pick.a) >= 0 && indexOf(now, step.pick.h) >= 0) select(step.pick.a, step.pick.h);
    else {
      const changed = now.find((b) => (isText(b) || b.type === "code") && !before.includes(b));
      const target = sel && (!changed || to === future) ? sel : changed ? { id: changed.id, v: Infinity } : sel;
      if (target) goto(target); else redraw();
    }
    publish();
  };
  const undo = () => travel(past, future);
  const redo = () => travel(future, past);
  /** Geçmişteki kopyalarda da uygulanır (yükleme sonucu geri alınamaz). */
  const patchAll = (fn) => {
    const run = (d) => ({ ...d, blocks: normalize(fn(d.blocks)) });
    past.current = past.current.map((s) => ({ ...s, doc: run(s.doc) }));
    future.current = future.current.map((s) => ({ ...s, doc: run(s.doc) }));
    doc.current = run(doc.current);
    redraw();
    publish();
  };

  // Dışarıdan gelen gövde (sürüm geri yükleme, başka düzenleyici).
  useEffect(() => {
    if ((value ?? "") === sent.current) return;
    past.current.push({ doc: doc.current, sel: lastSel.current });
    sent.current = value ?? "";
    doc.current = parseDoc(value ?? "");
    setClosed(new Set(doc.current.blocks.filter((b) => b.type === "toggle").map((b) => b.id)));
    setPick(null); setMenu(null); setBar(null);
    redraw();
  }, [value]);

  /* ---------------------------------- yazı ---------------------------------- */

  const mdAt = (id, cell) => { const b = find(id); if (!cell) return b?.text || ""; const [r, c] = cell.split(",").map(Number); return b?.cells?.[r]?.[c] || ""; };
  const withText = (id, cell, md) => {
    if (!cell) return setText(doc.current.blocks, id, md);
    const [r, c] = cell.split(",").map(Number);
    return replaceBlock(doc.current.blocks, id, tableOp(find(id), "cell", { r, c }, md));
  };
  const write = (id, cell, md, v, opts = {}) => commit(withText(id, cell, md), { focus: { id, cell, v, v2: opts.v2, out: opts.out }, key: opts.key });

  const notesRef = useRef(notes);
  notesRef.current = notes;
  const look = useCallback((title) => findByTitle(notesRef.current, title), []);
  useEffect(() => { root.current?.querySelectorAll("[data-atom=wiki]").forEach((n) => dressWiki(n, look)); }, [notes, look]);

  const openMenuFor = (f, id, cell, md, v) => {
    const text = visText(md);
    const page = wikiContext(text, v);
    const slash = !page && !cell && slashContext(text, v);
    const at = !page && !slash && atContext(text, v);
    const kind = page ? "page" : slash ? "slash" : at ? "at" : "";
    if (!kind) { setMenu((m) => (m && ["page", "slash", "at"].includes(m.kind) ? null : m)); return; }
    const ctx = page || slash || at;
    const from = page ? ctx.from - 2 : ctx.from;
    const rect = caretRect(f);
    setMenu((m) => (m?.dead === `${id}:${from}` ? m : { kind, id, cell, from, to: v, query: ctx.query, index: 0, rect: m?.kind === kind && m.from === from ? m.rect : { left: rect.left, top: rect.top, bottom: rect.bottom } }));
  };

  const onInput = (f) => {
    const { edit: id, cell } = f.dataset;
    const runs = readRuns(f);
    const sel = readSel(f) || { v0: 0 };
    const { md, at } = toMd(runs);
    if (composing.current) { f.bkMd = md; if (md !== mdAt(id, cell)) commit(withText(id, cell, md), { key: `t:${id}:${cell}` }); return; }
    const parsed = parseRuns(md);
    let v = sel.v0;
    if (!sameRuns(parsed, runs)) {
      const p = mdToVis(md, at(sel.v0), parsed);
      renderMd(f, md, look);
      setSel(f, p.v, p.v, { out: p.out });
      v = p.v;
      if (hot.current) openMark(f, hot.current);
    } else f.bkMd = md;
    if (md !== mdAt(id, cell)) commit(withText(id, cell, md), { key: `t:${id}:${cell}` });
    lastSel.current = { id, cell, v };
    const b = find(id);
    const sc = !cell && shortcutFor(b, md, v);
    if (sc) { applyShortcut(b, sc); return; }
    openMenuFor(f, id, cell, md, v);
  };
  const applyShortcut = (b, sc) => {
    let list = setText(doc.current.blocks, b.id, sc.text || "");
    if (sc.type === "hr") {
      const next = make("p", b.wrap ? { wrap: b.wrap, wk: b.wk } : {});
      list = replaceBlock(list, b.id, { ...make("hr"), id: b.id, gap: b.gap, ...(b.wrap ? { wrap: b.wrap, wk: b.wk } : {}) });
      commit(insertAfter(list, b.id, [next]), { focus: { id: next.id, v: 0 } });
      return;
    }
    const r = convertOne(list, b.id, sc.type);
    list = r.blocks.map((x) => (x.id !== b.id ? x : sc.checked ? edit(x, { checked: true }) : sc.num ? edit(x, { num: sc.num }) : x));
    commit(list, { focus: { id: b.id, v: 0 } });
  };

  const removeRange = (h) => replaceMd(mdAt(h.id, h.cell), h.v0, h.v1, "");
  const enter = () => {
    const h = here();
    if (!h) return;
    if (h.cell) { moveCell(h, 1, 0, true); return; }
    let b = find(h.id);
    let list = doc.current.blocks;
    if (h.v1 > h.v0) { list = setText(list, h.id, removeRange(h)); b = list.find((x) => x.id === h.id); }
    // Alıntı ve kutuda Enter alt satır; boş son satırda dışarı çıkar.
    if (b.type === "quote" || b.type === "callout") {
      const text = visText(b.text);
      if (h.v0 >= text.length && (!text || text.endsWith("\n"))) {
        const md = b.text.replace(/\n$/, "");
        const next = make("p");
        list = md || b.type === "callout" ? setText(list, b.id, md) : replaceBlock(list, b.id, { ...make("p"), id: b.id, gap: b.gap });
        if (!md && b.type === "quote") { commit(list, { focus: { id: b.id, v: 0 } }); return; }
        const box = b.wrap ? expandIds(list, [b.wrap]) : [b.id];
        commit(insertAfter(list, box[box.length - 1], [next]), { focus: { id: next.id, v: 0 } });
      } else commit(setText(list, b.id, replaceMd(b.text, h.v0, h.v0, [{ t: "\n", m: {} }])), { focus: { id: b.id, v: h.v0 + 1 } });
      return;
    }
    // Yalnız adres yazılmış satır karta dönüşür.
    if (b.type === "p" && URL_ONLY.test(b.text.trim()) && h.v0 >= b.text.length) {
      const next = make("p", b.wrap ? { wrap: b.wrap, wk: b.wk } : {});
      commit(insertAfter(replaceBlock(list, b.id, edit(b, { type: "bookmark", url: b.text.trim(), text: undefined })), b.id, [next]), { focus: { id: next.id, v: 0 } });
      return;
    }
    if (b.type === "toggle" && closed.has(b.id) && h.v0 > 0) {
      const box = expandIds(list, [b.id]);
      const next = make("p", { text: replaceMd(b.text, 0, h.v0, "") });
      commit(insertAfter(setText(list, b.id, replaceMd(b.text, h.v0, Infinity, "")), box[box.length - 1], [next]), { focus: { id: next.id, v: 0 } });
      return;
    }
    const r = splitBlock(list, h.id, h.v0);
    commit(r.blocks, { focus: r.focus });
  };
  const softBreak = () => {
    const h = here();
    if (!h || h.cell) return;
    if (!isMultiline(find(h.id))) { enter(); return; }
    write(h.id, undefined, replaceMd(mdAt(h.id), h.v0, h.v1, [{ t: "\n", m: {} }]), h.v0 + 1);
  };
  const apply = (r) => { if (!r) return; if (r.blocks) commit(r.blocks, { focus: r.focus }); if (r.select) select(r.select); };
  const backAtStart = (h) => {
    if (h.cell) return;
    const b = find(h.id);
    if (b.type === "toggle" || b.type === "callout") setClosed((c) => { const n = new Set(c); n.delete(b.id); return n; });
    apply(mergeBack(doc.current.blocks, h.id, closed));
  };

  const mark = (key, val) => {
    const h = here() || (bar && { ...bar, el: fieldOf(bar.id, bar.cell) });
    if (!h) return;
    if (h.v0 === h.v1) {
      const runs = readRuns(h.el);
      const cur = h.v0 > 0 ? sliceRuns(runs, h.v0 - 1, h.v0)[0]?.m || {} : {};
      const base = hot.current || { b: cur.b, i: cur.i, s: cur.s, h: cur.h, c: cur.c };
      hot.current = { ...base, [key]: base[key] ? undefined : val || (key === "h" ? "y" : true) };
      openMark(h.el, hot.current);
      return;
    }
    const runs = parseRuns(mdAt(h.id, h.cell));
    const on = val === undefined ? !markOf(runs, h.v0, h.v1, key) && (key === "h" ? "y" : true) : val;
    write(h.id, h.cell, toMd(setMark(runs, h.v0, h.v1, key, on)).md, h.v0, { v2: h.v1 });
  };
  const applyLink = (href) => {
    const b = bar;
    if (!b) return;
    setBar(null);
    const runs = parseRuns(mdAt(b.id, b.cell));
    write(b.id, b.cell, toMd(b.v0 === b.v1 && href ? [...sliceRuns(runs, 0, b.v0), { t: href, m: { a: href } }, ...sliceRuns(runs, b.v0)] : setMark(runs, b.v0, b.v1, "a", href)).md, b.v0 === b.v1 ? b.v0 + href.length : b.v1);
  };
  const openLink = () => {
    const h = here();
    if (!h) return;
    const r = window.getSelection().getRangeAt(0).getBoundingClientRect();
    const rect = r.width || r.height ? r : caretRect(h.el);
    setBar({ id: h.id, cell: h.cell, v0: h.v0, v1: h.v1, rect: { left: rect.left, top: rect.top, bottom: rect.bottom }, mode: "link" });
  };

  /* --------------------------------- menüler --------------------------------- */

  const menuItems = useMemo(() => {
    if (!menu) return [];
    if (menu.kind === "slash") {
      const b = blocks.find((x) => x.id === menu.id);
      const nested = b?.wrap && !isHead(b);
      const own = COMMANDS.filter((c) => !(nested && ["toggle", "callout"].includes(c.key)) && !(c.key === "draw" && !drawings.length) && !(c.key === "mention" && !people.length) && !(c.key === "newpage" && !onCreatePage) && !(c.key === "image" && !onImage));
      const extra = commands.map((c) => ({ group: "Araçlar", icon: "plus", ...c }));
      return searchCommands([...own, ...extra], menu.query);
    }
    const q = fold(menu.query).trim();
    const titles = [];
    const seen = new Set();
    notes.forEach((n) => { const k = lowerTr(n.title || "").trim(); if (k && !n.deleted_at && !seen.has(k)) { seen.add(k); titles.push(n); } });
    const rank = (n) => (fold(n.title).startsWith(q) ? 0 : 1);
    const pages = titles.filter((n) => !q || fold(n.title).includes(q)).sort((a, b) => (q ? rank(a) - rank(b) : 0)).slice(0, 8).map((n) => ({ key: `n${n.id}`, group: "Sayfalar", label: n.title, emoji: n.emoji, icon: "page", title: n.title }));
    if (menu.kind === "page") {
      const name = menu.query.trim();
      if (name && !seen.has(lowerTr(name))) pages.push({ key: "new", group: "Sayfalar", label: `"${name}" sayfasını oluştur`, icon: "plus", title: name, create: true });
      return pages;
    }
    const dates = dateSuggestions(menu.query).map((d) => ({ key: `d${d.label}`, group: "Tarih", label: d.label, hint: d.date.toLocaleDateString("tr-TR", { day: "numeric", month: "short" }), icon: "date", date: dueKey(d.date) }));
    const folk = people.filter((p) => !q || fold(p.name).includes(q)).slice(0, 6).map((p) => ({ key: `p${p.id}`, group: "Kişiler", label: p.name, hint: p.hint, icon: "person", person: p }));
    return [...dates, ...folk, ...pages.slice(0, 5)];
  }, [menu, notes, people, drawings, commands, blocks, onCreatePage, onImage]);

  const dismiss = () => setMenu((m) => (m && ["page", "slash", "at"].includes(m.kind) ? { kind: "", dead: `${m.id}:${m.from}` } : null));

  const insertBlock = (id, item) => {
    const b = find(id);
    const box = b.wrap && !isHead(b) ? { wrap: b.wrap, wk: b.wk } : {};
    const made = { ...item, ...box };
    let list = doc.current.blocks;
    if (isEmptyP(b)) list = replaceBlock(list, id, { ...made, gap: b.gap });
    else list = insertAfter(list, isHead(b) && !box.wrap ? expandIds(list, [id]).pop() : id, [made]);
    // Yazı olmayan bloktan sonra yazmaya devam edilecek satır bulunur.
    const i = indexOf(list, made.id);
    if (!isText(made) && !list[i + 1]) list = insertAfter(list, made.id, [make("p", box)]);
    return { list, id: made.id, next: list[i + 1]?.id };
  };

  const choose = async (it) => {
    const m = menu;
    if (!it || !m) return;
    setMenu(null);
    const md = mdAt(m.id, m.cell);
    if (m.kind !== "slash") {
      let ins;
      let v = m.from + 1;
      const space = visText(md)[m.to] === " " ? "" : " ";
      if (it.date) ins = `@${it.date}`;
      else if (it.person) { ins = personHref ? [{ t: `@${it.person.name.replace(/[[\]]/g, "")}`, m: { a: personHref(it.person) } }] : `@${it.person.name}`; v = m.from + it.person.name.length + 1; }
      else ins = `[[${it.title.replace(/[[\]|]/g, " ").trim()}]]`;
      const runs = parseRuns(md);
      const tail = visText(md).slice(m.to, m.to + 2) === "]]" ? 2 : 0;
      const next = toMd([...sliceRuns(runs, 0, m.from), ...(typeof ins === "string" ? parseRuns(ins) : ins), { t: space, m: {} }, ...sliceRuns(runs, m.to + tail)]).md;
      write(m.id, m.cell, next, v + 1);
      if (it.create && onCreatePage) { try { await onCreatePage(it.title); } catch { onError?.("Sayfa oluşturulamadı; bağlantıya tıklayınca yeniden denenir."); } }
      return;
    }
    const text = m.add ? md : replaceMd(md, m.from, m.to, "");
    const put = (list, focus) => commit(list, { focus });
    const base = m.add ? doc.current.blocks : setText(doc.current.blocks, m.id, text);
    const at = m.add ? mdLength(text) : m.from;
    // Aşağıdaki işlemler "/" yazısı silinmiş belge üzerinde çalışır.
    const hold = doc.current;
    doc.current = { ...hold, blocks: normalize(base) };
    const step = (fn) => { const r = fn(); const after = doc.current; doc.current = hold; if (r) put(r.list, r.focus); else if (after !== hold) put(after.blocks, { id: m.id, v: at }); };
    if (it.run) { step(() => null); it.run({ insertText: (t) => insertText(m.id, at, t), insertMarkdown: (t) => { const r = insertAt(doc.current.blocks, m.id, at, parseDoc(t).blocks); commit(r.blocks, { focus: r.focus }); } }); return; }
    if (["p", "h1", "h2", "h3", "todo", "ul", "ol", "toggle", "quote", "callout", "code"].includes(it.key)) {
      step(() => {
        const b = find(m.id);
        if (m.add && !isEmptyP(b)) {
          const fresh = make("p");
          const r = insertBlock(m.id, fresh);
          const c = convertOne(r.list, fresh.id, it.key);
          return { list: c.blocks, focus: c.focus };
        }
        const c = convertOne(doc.current.blocks, m.id, it.key);
        return { list: c.blocks, focus: { ...c.focus, v: it.key === "code" ? Infinity : at } };
      });
      return;
    }
    if (it.key === "image") { step(() => null); pickAt.current = m.id; file.current?.click(); return; }
    if (it.key === "hr") { step(() => { const r = insertBlock(m.id, make("hr")); return { list: r.list, focus: { id: r.next, v: 0 } }; }); return; }
    if (it.key === "toc") { step(() => { const r = insertBlock(m.id, make("toc")); return { list: r.list, focus: { id: r.next, v: 0 } }; }); return; }
    if (it.key === "draw") { step(() => { const r = insertBlock(m.id, make("draw", { did: Number(drawings[0].id) })); return { list: r.list, focus: { id: r.next, v: 0 } }; }); if (drawings.length > 1) setMenu({ kind: "draw", ...m, target: null }); return; }
    if (it.key === "table") { step(() => { const r = insertBlock(m.id, emptyTable()); return { list: r.list, focus: { id: r.id, cell: "0,0", v: 0 } }; }); return; }
    if (it.key === "bookmark") { step(() => { const r = insertBlock(m.id, make("bookmark", { url: "", pending: true })); return { list: r.list, focus: { id: r.id, v: 0 } }; }); return; }
    if (it.key === "newpage") {
      step(() => null);
      try { const note = await onCreatePage(""); if (note?.title) insertText(m.id, at, `[[${note.title}]] `); } catch { onError?.("Sayfa oluşturulamadı. Yeniden deneyin."); }
      return;
    }
    const now = new Date();
    const typed = { page: "[[", mention: "@", due: "@" }[it.key];
    if (typed) { step(() => null); insertText(m.id, at, typed, true); return; }
    step(() => null);
    insertText(m.id, at, it.key === "time" ? now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : now.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "long" }));
  };
  const pickAt = useRef(null);
  /** Yazıyı verilen konuma koyar; menu: ardından ilgili menü açılır. */
  const insertText = (id, v, text, menuAfter = false) => {
    const md = mdAt(id);
    const lead = menuAfter && v > 0 && !/\s$/.test(visText(md).slice(0, v)) ? " " : "";
    const next = replaceMd(md, v, v, lead + text);
    const to = v + mdLength(lead + text);
    commit(setText(doc.current.blocks, id, next), { focus: { id, v: to } });
    if (menuAfter) window.requestAnimationFrame(() => { const f = fieldOf(id); if (f) openMenuFor(f, id, undefined, next, to); });
  };

  /* ---------------------------------- görsel ---------------------------------- */

  const addImages = (files, id, slot = null) => {
    if (!onImage || !files.length) return;
    const made = files.map(() => make("image", { url: "", alt: "", pending: true }));
    const b = find(id) || doc.current.blocks[doc.current.blocks.length - 1];
    const box = b.wrap && !isHead(b) ? { wrap: b.wrap, wk: b.wk } : {};
    const items = made.map((x) => ({ ...x, ...box }));
    let list = doc.current.blocks;
    if (slot || isEmptyP(b)) list = insertAfter(list, b.id, items).filter((x) => x.id !== b.id);
    else list = insertAfter(list, isHead(b) ? expandIds(list, [b.id]).pop() : b.id, items);
    const end = items[items.length - 1].id;
    let next = list[indexOf(list, end) + 1];
    if (!next) { next = make("p", box); list = insertAfter(list, end, [next]); }
    commit(list, isText(next) ? { focus: { id: next.id, v: 0 } } : {});
    items.forEach(async (x, i) => {
      try {
        const url = await onImage(files[i]);
        if (!url) throw new Error("");
        patchAll((bs) => bs.map((y) => { if (y.id !== x.id) return y; const z = edit(y, { url }); delete z.pending; return z; }));
      } catch (err) {
        patchAll((bs) => (bs.some((y) => y.id === x.id) ? removeIds(bs, [x.id]) : bs));
        onError?.(err?.message || "Görsel yüklenemedi. Yeniden deneyin.");
      }
    });
  };

  /* ------------------------------------ pano ------------------------------------ */

  const copyBlocks = (ids) => { const all = expandIds(doc.current.blocks, ids); return doc.current.blocks.filter((b) => all.includes(b.id) && !b.pending); };
  const onCopy = (e, cut) => {
    const ids = pickedIds();
    if (ids.length) {
      const list = copyBlocks(ids);
      e.clipboardData.setData("text/plain", blocksToMd(list));
      e.clipboardData.setData("text/html", wrapHtml(blocksToHtml(list)));
      e.preventDefault();
      if (cut && !readOnly) dropPicked(ids);
      return;
    }
    const f = e.target.closest?.("[data-edit]") || document.activeElement?.closest?.("[data-edit]");
    const s = f && readSel(f);
    if (!s || s.v0 === s.v1) return;
    const { md } = toMd(sliceRuns(parseRuns(mdAt(f.dataset.edit, f.dataset.cell)), s.v0, s.v1));
    e.clipboardData.setData("text/plain", md);
    e.clipboardData.setData("text/html", wrapHtml(inlineHtml(md)));
    e.preventDefault();
    if (cut && !readOnly) write(f.dataset.edit, f.dataset.cell, replaceMd(mdAt(f.dataset.edit, f.dataset.cell), s.v0, s.v1, ""), s.v0);
  };
  const onPaste = (e) => {
    if (readOnly || (/^(TEXTAREA|INPUT)$/.test(e.target.tagName) && !e.target.dataset.edit)) return;
    const data = e.clipboardData;
    const text = data.getData("text/plain") || "";
    const html = data.getData("text/html") || "";
    const files = imagesOf(data);
    const ids = pickedIds();
    const h = here();
    if (!h && !ids.length) return;
    e.preventDefault();
    if (files.length && !text.trim()) { addImages(files, h?.id || ids[ids.length - 1]); return; }
    const items = clipboardToBlocks({ html, text });
    if (!items.length) return;
    if (ids.length) {
      const all = expandIds(doc.current.blocks, ids);
      const list = insertAfter(doc.current.blocks, all[all.length - 1], items.map((b) => ({ ...b, gap: undefined })));
      commit(removeIds(list, all), { ids: items.map((b) => b.id) });
      return;
    }
    const clean = h.v1 > h.v0 ? removeRange(h) : mdAt(h.id, h.cell);
    const link = text.trim();
    if (URL_ONLY.test(link)) {
      if (h.v1 > h.v0) { write(h.id, h.cell, toMd(setMark(parseRuns(mdAt(h.id, h.cell)), h.v0, h.v1, "a", link)).md, h.v1); return; }
      const b = find(h.id);
      if (!h.cell && isEmptyP(b)) { const r = insertBlock(h.id, make("bookmark", { url: link })); commit(r.list, { focus: { id: r.next, v: 0 } }); return; }
    }
    if (h.cell) {
      const [r, c] = h.cell.split(",").map(Number);
      if (items[0].type === "table") {
        let t = find(h.id);
        const src = items[0].cells;
        while (t.cells.length < r + src.length) t = tableOp(t, "addRow", t.cells.length);
        while (t.cells[0].length < c + src[0].length) t = tableOp(t, "addCol", t.cells[0].length);
        src.forEach((row, i) => row.forEach((x, j) => { t = tableOp(t, "cell", { r: r + i, c: c + j }, x); }));
        commit(replaceBlock(doc.current.blocks, h.id, t), { focus: { id: h.id, cell: h.cell, v: Infinity } });
        return;
      }
      const flat = items.filter(isText).map((b) => b.text.replace(/\n/g, " ")).join(" ") || text.replace(/\s+/g, " ");
      const add = parseRuns(flat);
      write(h.id, h.cell, replaceMd(clean, h.v0, h.v0, add), h.v0 + mdLength(flat));
      return;
    }
    if (items.length === 1 && items[0].type === "p") {
      const b = find(h.id);
      const md = isMultiline(b) ? items[0].text : items[0].text.replace(/\n/g, " ");
      if (isMultiline(b) || !items[0].text.includes("\n")) { const next = replaceMd(clean, h.v0, h.v0, md); write(h.id, undefined, next, h.v0 + mdLength(md)); return; }
    }
    // Liste satırına yapıştırılan çok satırlı düz yazı yeni maddeler olur.
    const b = find(h.id);
    const list = isList(b) && items.every((x) => x.type === "p") ? items.flatMap((x) => x.text.split("\n")).filter((t) => t.trim()).map((t) => make(b.type, { text: t.trim(), depth: b.depth })) : items;
    const start = setText(doc.current.blocks, h.id, clean);
    const base = isList(b) && !clean && isList(list[0]) ? replaceBlock(start, h.id, { ...make("p", b.wrap && !isHead(b) ? { wrap: b.wrap, wk: b.wk } : {}), id: h.id, gap: b.gap }) : start;
    const r = insertAt(base, h.id, h.v0, list);
    commit(r.blocks, { focus: r.focus });
  };

  /* ------------------------------- blok işlemleri ------------------------------- */

  const dropPicked = (ids) => {
    const list = hiddenIn(doc.current.blocks);
    const first = indexOf(list, ids[0]);
    const near = list.slice(0, first).reverse().find((b) => !ids.includes(b.id)) || list.slice(first).find((b) => !ids.includes(b.id));
    const next = removeIds(doc.current.blocks, ids);
    const at = near && indexOf(next, near.id) >= 0 ? near : next[0];
    if (isText(at) || at.type === "code") commit(next, { focus: { id: at.id, v: Infinity } }); else commit(next, { ids: [at.id] });
  };
  const copyIds = async (ids) => {
    const list = copyBlocks(ids);
    const md = blocksToMd(list);
    try {
      if (window.ClipboardItem) await navigator.clipboard.write([new window.ClipboardItem({ "text/plain": new Blob([md], { type: "text/plain" }), "text/html": new Blob([wrapHtml(blocksToHtml(list))], { type: "text/html" }) })]);
      else await navigator.clipboard.writeText(md);
    } catch { try { await navigator.clipboard.writeText(md); } catch { onError?.("Panoya kopyalanamadı. Bloğu seçip ⌘C / Ctrl+C ile kopyalayın."); } }
  };
  const act = (what, ids, arg) => {
    setMenu(null);
    const list = doc.current.blocks;
    const many = pickRef.current ? { ids } : {};
    if (what === "delete") dropPicked(ids);
    if (what === "duplicate") { const r = duplicateIds(list, ids); commit(r.blocks, { ids: r.ids }); }
    if (what === "up" || what === "down") commit(shiftIds(list, ids, what === "up" ? -1 : 1), pickRef.current ? many : lastSel.current?.id === ids[0] ? { focus: lastSel.current } : {});
    if (what === "turn") { const r = ids.length === 1 ? convertOne(list, ids[0], arg) : { blocks: convertIds(list, ids, arg) }; commit(r.blocks, pickRef.current ? { ids: ids.filter((id) => indexOf(r.blocks, id) >= 0) } : { focus: { id: ids[0], v: lastSel.current?.id === ids[0] ? lastSel.current.v : Infinity } }); }
    if (what === "copy") copyIds(ids);
    if (what === "in" || what === "out") commit(indentIds(list, ids, what === "in" ? 1 : -1), pickRef.current ? many : { focus: lastSel.current });
  };

  const moveCell = (h, dr, dc, grow) => {
    const t = find(h.id);
    let [r, c] = h.cell.split(",").map(Number);
    r += dr; c += dc;
    if (c >= t.cells[0].length) { c = 0; r += 1; }
    if (c < 0) { c = t.cells[0].length - 1; r -= 1; }
    if (r < 0) { leave(h.id, -1); return; }
    if (r >= t.cells.length) {
      if (!grow) { leave(h.id, 1); return; }
      commit(replaceBlock(doc.current.blocks, h.id, tableOp(t, "addRow", t.cells.length)), { focus: { id: h.id, cell: `${r},${dc ? 0 : c}`, v: 0 } });
      return;
    }
    goto({ id: h.id, cell: `${r},${c}`, v: 0, v2: dc ? mdLength(t.cells[r][c]) : 0 });
  };
  /** Bitişik bloğa geçer: yazıysa imleç, değilse blok seçimi. */
  const leave = (id, dir, x = null) => {
    const list = hiddenIn(doc.current.blocks);
    const next = list[indexOf(list, id) + dir];
    if (!next) {
      if (dir > 0 && !isEmptyP(find(id)) && !readOnly) { const p = make("p"); commit([...doc.current.blocks, p], { focus: { id: p.id, v: 0 } }); }
      return;
    }
    if (isText(next)) goto({ id: next.id, ...(x != null ? { x, dir } : { v: dir > 0 ? 0 : Infinity }) });
    else if (next.type === "code") goto({ id: next.id, v: dir > 0 ? 0 : Infinity });
    else if (next.type === "table") goto({ id: next.id, cell: dir > 0 ? "0,0" : `${next.cells.length - 1},0`, v: 0 });
    else select(next.id, next.id, true);
  };

  /* ---------------------------------- klavye ---------------------------------- */

  const onKeyDown = (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    // Windows'ta AltGr, Ctrl+Alt olarak gelir: Türkçe klavyede # { [ ] } @ yazılabilmeli.
    const altGr = e.getModifierState?.("AltGraph");
    const mod = (e.metaKey || e.ctrlKey) && !altGr;
    const key = e.code?.startsWith("Digit") && (e.altKey || e.shiftKey) ? e.code.slice(5) : e.key.toLocaleLowerCase("en-US");
    const combo = `${e.shiftKey ? "shift+" : ""}${e.altKey ? "alt+" : ""}${key}`;
    if (mod && !readOnly && (key === "z" || key === "y")) { stop(); if (key === "y" || e.shiftKey) redo(); else undo(); return; }
    const ids = pickedIds();
    const field = e.target.closest?.("[data-edit]");
    if (ids.length && !field && !/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName)) { pickKey(e, ids, mod, combo, stop); return; }
    if (e.target.tagName === "TEXTAREA" && e.target.dataset.code) { codeKey(e, stop); return; }
    if (e.target.dataset.cap) {
      if (e.key === "Enter" && find(e.target.dataset.cap)?.url) { stop(); leave(e.target.dataset.cap, 1); }
      if (e.key === "Escape") { stop(); select(e.target.dataset.cap); }
      return;
    }
    if (!field) return;
    if (["slash", "page", "at"].includes(menu?.kind)) {
      if (menuItems.length) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { stop(); setMenu((m) => ({ ...m, index: (m.index + (e.key === "ArrowDown" ? 1 : -1) + menuItems.length) % menuItems.length })); return; }
        if (e.key === "Enter" || e.key === "Tab") { stop(); choose(menuItems[menu.index] || menuItems[0]); return; }
      }
      if (e.key === "Escape") { stop(); dismiss(); return; }
    }
    const h = here();
    if (!h || readOnly) return;
    if (!e.key.startsWith("Shift") && !mod && /^(Arrow|Home|End|Enter)/.test(e.key)) hot.current = null;
    if (mod) {
      if (MARK_KEYS[combo]) { stop(); mark(MARK_KEYS[combo]); return; }
      if (combo === "u") { stop(); return; }
      if (combo === "k") { stop(); openLink(); return; }
      if (combo === "shift+k") { stop(); if (!h.cell) insertText(h.id, h.v1, "[[", true); return; }
      if (TURN_KEYS[combo] && !h.cell) { stop(); const r = convertOne(doc.current.blocks, h.id, typeKey(find(h.id)) === TURN_KEYS[combo] ? "p" : TURN_KEYS[combo]); commit(r.blocks, { focus: { id: h.id, v: h.v0, v2: h.v1 } }); return; }
      if (combo === "d") { stop(); const r = duplicateIds(doc.current.blocks, [h.id]); commit(r.blocks, { focus: { id: r.ids[0], v: h.v0 } }); return; }
      if (combo === "enter") { stop(); const b = find(h.id); if (b.type === "todo") commit(replaceBlock(doc.current.blocks, b.id, toggleTodo(b)), { focus: { id: b.id, v: h.v0 } }); else if (b.type === "toggle") foldToggle(b.id); return; }
      if ((combo === "shift+arrowup" || combo === "shift+arrowdown")) { stop(); lastSel.current = { id: h.id, cell: h.cell, v: h.v0 }; commit(shiftIds(doc.current.blocks, [h.id], combo.endsWith("up") ? -1 : 1), { focus: { id: h.id, cell: h.cell, v: h.v0 } }); return; }
      if (combo === "a") { const len = mdLength(mdAt(h.id, h.cell)); stop(); if (h.v0 === 0 && h.v1 >= len) select(visible[0].id, visible[visible.length - 1].id); else setSel(h.el, 0, len); return; }
      return;
    }
    if (e.key === "Escape") { stop(); select(h.id); return; }
    if (e.key === "Tab") {
      stop();
      if (h.cell) moveCell(h, 0, e.shiftKey ? -1 : 1, true);
      else { const next = indentIds(doc.current.blocks, [h.id], e.shiftKey ? -1 : 1); if (next !== doc.current.blocks) commit(next, { focus: { id: h.id, v: h.v0 } }); }
      return;
    }
    const flat = h.v0 === h.v1;
    if (e.key === "Backspace" && flat && !altGr) {
      if (h.v0 === 0) { stop(); backAtStart(h); return; }
      if (besideCaret(-1) && !e.altKey) { stop(); write(h.id, h.cell, replaceMd(mdAt(h.id, h.cell), h.v0 - 1, h.v0, ""), h.v0 - 1, { key: `t:${h.id}:${h.cell}` }); return; }
    }
    if (e.key === "Delete" && flat) {
      if (h.v0 >= mdLength(mdAt(h.id, h.cell))) { stop(); if (!h.cell) apply(mergeForward(doc.current.blocks, h.id, closed)); return; }
      if (besideCaret(1)) { stop(); write(h.id, h.cell, replaceMd(mdAt(h.id, h.cell), h.v0, h.v0 + 1, ""), h.v0); return; }
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const dir = e.key === "ArrowUp" ? -1 : 1;
      if (e.altKey || !atEdge(h.el, dir)) return;
      if (e.shiftKey) { stop(); const list = visible; const next = list[indexOf(list, h.id) + dir]; select(h.id, h.cell || !next ? h.id : next.id); return; }
      stop();
      if (h.cell) { moveCell(h, dir, 0, false); return; }
      leave(h.id, dir, caretRect(h.el).left);
      return;
    }
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && flat && !e.shiftKey && !e.altKey) {
      const dir = e.key === "ArrowLeft" ? -1 : 1;
      const len = mdLength(mdAt(h.id, h.cell));
      if (dir < 0 ? h.v0 === 0 : h.v0 >= len) { stop(); if (h.cell) moveCell(h, 0, dir, false); else leave(h.id, dir); return; }
      if (besideCaret(dir)) { stop(); setSel(h.el, h.v0 + dir); }
    }
  };

  const pickKey = (e, ids, mod, combo, stop) => {
    const p = pickRef.current;
    const list = visible;
    if (e.key === "Escape") { stop(); setPick(null); root.current.blur(); return; }
    if (e.key.startsWith("Arrow")) {
      if (["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      const dir = e.key === "ArrowUp" ? -1 : 1;
      stop();
      if (mod && e.shiftKey) { if (!readOnly) act(dir < 0 ? "up" : "down", ids); return; }
      const next = list[indexOf(list, p.h) + dir];
      if (e.shiftKey) { if (next) select(p.a, next.id); return; }
      if (p.soft && !readOnly) { leave(p.h, dir); return; }
      if (next) select(next.id, next.id, p.soft);
      return;
    }
    if (mod && combo === "a") { stop(); select(list[0].id, list[list.length - 1].id); return; }
    if (mod && combo === "c") return; // kopyala olayı halleder
    if (readOnly) return;
    if (mod && combo === "d") { stop(); act("duplicate", ids); return; }
    if (mod && TURN_KEYS[combo]) { stop(); act("turn", ids, TURN_KEYS[combo]); return; }
    if (mod) return;
    if (e.key === "Backspace" || e.key === "Delete") { stop(); dropPicked(ids); return; }
    if (e.key === "Tab") { stop(); act(e.shiftKey ? "out" : "in", ids); return; }
    if (e.key === "Enter") {
      stop();
      const b = find(ids[0]);
      if (isText(b) || b.type === "code" || b.type === "table") goto({ id: b.id, v: Infinity });
      else { const next = make("p", b.wrap && !isHead(b) ? { wrap: b.wrap, wk: b.wk } : {}); commit(insertAfter(doc.current.blocks, b.id, [next]), { focus: { id: next.id, v: 0 } }); }
    }
  };
  const codeKey = (e, stop) => {
    const t = e.target;
    const id = t.dataset.code;
    const flat = t.selectionStart === t.selectionEnd;
    if (e.key === "Escape") { stop(); select(id); return; }
    if (e.key === "Tab" && !e.metaKey && !e.ctrlKey) {
      stop();
      const s = t.selectionStart;
      if (e.shiftKey) return;
      const text = `${t.value.slice(0, s)}  ${t.value.slice(t.selectionEnd)}`;
      commit(replaceBlock(doc.current.blocks, id, edit(find(id), { text })), { focus: { id, v: s + 2 } });
      return;
    }
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { stop(); const p = make("p"); commit(insertAfter(doc.current.blocks, id, [p]), { focus: { id: p.id, v: 0 } }); return; }
    if (e.key === "Backspace" && !t.value) { stop(); const r = convertOne(doc.current.blocks, id, "p"); commit(r.blocks, { focus: r.focus }); return; }
    if (flat && !e.shiftKey && (e.key === "ArrowUp" || e.key === "ArrowLeft") && (e.key === "ArrowUp" ? !t.value.slice(0, t.selectionStart).includes("\n") : t.selectionStart === 0)) { stop(); leave(id, -1); return; }
    if (flat && !e.shiftKey && (e.key === "ArrowDown" || e.key === "ArrowRight") && (e.key === "ArrowDown" ? !t.value.slice(t.selectionStart).includes("\n") : t.selectionStart === t.value.length)) { stop(); leave(id, 1); }
  };

  const onBeforeInput = (e) => {
    const f = e.target.closest?.("[data-edit]");
    if (!f) return;
    const type = e.inputType;
    if (type === "historyUndo" || type === "historyRedo") { e.preventDefault(); if (type === "historyUndo") undo(); else redo(); return; }
    if (type === "insertParagraph" || type === "insertLineBreak") {
      if (composing.current) { composing.current = false; onInput(f); }
      e.preventDefault();
      if (["slash", "page", "at"].includes(menu?.kind) && menuItems.length) { choose(menuItems[menu.index] || menuItems[0]); return; }
      if (type === "insertParagraph") enter(); else softBreak();
      return;
    }
    if (type.startsWith("format")) { e.preventDefault(); const k = { formatBold: "b", formatItalic: "i", formatStrikeThrough: "s" }[type]; if (k) mark(k); return; }
    if (type === "insertFromDrop" || type === "deleteByDrag") { e.preventDefault(); return; }
    if (type === "deleteContentBackward" && !composing.current) {
      const h = here();
      if (h && h.v0 === h.v1 && h.v0 === 0) { e.preventDefault(); backAtStart(h); }
    }
    if (type.startsWith("insert") && e.data !== " ") hot.current = null;
  };

  /* ------------------------------- fare ve dokunma ------------------------------- */

  const rowAt = (y) => {
    const rows = [...root.current.querySelectorAll("[data-b]")];
    let lo = 0;
    let hi = rows.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (rows[mid].getBoundingClientRect().bottom < y) lo = mid + 1; else hi = mid; }
    return rows[lo] || null;
  };
  const onMouseDown = (e) => {
    if (e.button !== 0) return;
    const row = e.target.closest("[data-b]");
    const onField = e.target.closest("[data-edit],textarea,input,select,button,a");
    if (pickRef.current && e.shiftKey && row) { e.preventDefault(); select(pickRef.current.a, row.dataset.b); return; }
    if (pickRef.current) setPick(null);
    if (e.target.closest(".bk-gutter,.bk-mobile")) return;
    if (e.shiftKey && row && here() && here().id !== row.dataset.b) { e.preventDefault(); select(here().id, row.dataset.b); return; }
    const start = row || rowAt(e.clientY);
    press.current = start && !e.target.closest("textarea,input,select,button") ? { id: start.dataset.b, y: e.clientY, x: e.clientX, field: Boolean(onField), cell: e.target.closest("[data-cell]")?.dataset.cell } : null;
  };
  const onMouseMove = (e) => {
    const p = press.current;
    if (p && e.buttons & 1) {
      if (Math.abs(e.clientY - p.y) < 4 && !p.on) return;
      const over = rowAt(e.clientY)?.dataset.b;
      if (!over || (!p.on && over === p.id && p.field)) return;
      if (!p.on) { p.on = true; root.current.classList.add("is-picking"); }
      e.preventDefault();
      if (pickRef.current?.h !== over || pickRef.current?.a !== p.id) select(p.id, over);
      return;
    }
    if (drag || coarse || readOnly || e.target.closest?.(".bk-gutter")) return;
    const row = e.target.closest?.("[data-b]") || rowAt(e.clientY);
    const id = row?.dataset.b;
    if (id && id !== hoverRef.current) {
      const box = row.getBoundingClientRect();
      const top = row.querySelector("[data-edit],.bk-code,.bk-tablebox,figure,.bk-link,.bk-hr,.bk-toc,.bk-draw") || row;
      const line = top.dataset?.edit ? parseFloat(window.getComputedStyle(top).lineHeight) || 26 : 28;
      hoverRef.current = id;
      setHover({ id, top: top.getBoundingClientRect().top - root.current.getBoundingClientRect().top + (top.dataset?.edit ? parseFloat(window.getComputedStyle(top).paddingTop) || 0 : 2) + line / 2 - 13, left: box.left - root.current.getBoundingClientRect().left });
    }
  };
  const hoverRef = useRef(null);
  hoverRef.current = hover?.id || null;
  const onMouseUp = (e) => {
    const p = press.current;
    still.current = Boolean(p) && !p.on && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 4 && e.detail < 2;
    press.current = null;
    root.current?.classList.remove("is-picking");
    if (p && !p.on) window.setTimeout(showBar, 0);
  };
  const onClick = (e) => {
    const link = e.target.closest("a[href]");
    const atom = e.target.closest("[data-atom]");
    const f = e.target.closest("[data-edit]");
    if (atom?.dataset.atom === "wiki") { e.preventDefault(); onOpenNote?.(atom.dataset.title); return; }
    if (atom?.dataset.atom === "due" && !readOnly && f) { openDueAtom(atom, f); return; }
    if (link && f) {
      const person = onOpenPerson && link.classList.contains("bk-person") && link.getAttribute("href").match(/[?&]kisi=(\d+)/);
      if (person) { e.preventDefault(); onOpenPerson(Number(person[1])); return; }
      if (readOnly) return;
      e.preventDefault();
      const s = readSel(f);
      if (s && s.v0 !== s.v1 && !still.current) return;
      if (e.metaKey || e.ctrlKey) { window.open(link.href, "_blank", "noopener"); return; }
      const r = link.getBoundingClientRect();
      const runs = readRuns(f);
      let v = 0;
      const href = link.getAttribute("href");
      const at = s?.v0 ?? 0;
      let from = null;
      let to = null;
      runs.forEach((x) => { const n = v + x.t.length; if (x.m.a === href && at >= v && at <= n && from == null) { from = v; to = n; } else if (from != null && to === v && x.m.a === href) to = n; v = n; });
      setMenu({ kind: "link", id: f.dataset.edit, cell: f.dataset.cell, href, from: from ?? 0, to: to ?? 0, rect: { left: r.left, top: r.top, bottom: r.bottom } });
      return;
    }
    // Boşluğa tıklama: en yakın satırın sonuna / notun altına.
    if (readOnly || e.target.closest("button,input,textarea,select,a,[data-edit],figure,.bk-gutter,.bk-mobile") || pickRef.current) return;
    const row = e.target.closest("[data-b]");
    if (row) {
      const b = find(row.dataset.b);
      if (isText(b)) goto({ id: b.id, x: e.clientX, dir: e.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2 ? -1 : 1 });
      else if (["hr", "draw"].includes(b.type)) select(b.id, b.id, true);
      return;
    }
    const lastRow = root.current.querySelector(".bk-rows")?.lastElementChild;
    if (lastRow && e.clientY > lastRow.getBoundingClientRect().bottom) focusEnd();
  };
  const focusEnd = () => {
    const list = doc.current.blocks;
    const end = list[list.length - 1];
    if (isText(end) && !end.wrap && (isEmptyP(end) || end.type !== "h")) { goto({ id: end.id, v: Infinity }); return; }
    const p = make("p");
    commit([...list, p], { focus: { id: p.id, v: 0 } });
  };
  const openDueAtom = (atom, f) => {
    const r = atom.getBoundingClientRect();
    const all = [...f.querySelectorAll("[data-atom]")];
    let nth = all.indexOf(atom);
    let v = 0;
    let at = null;
    readRuns(f).forEach((x) => { if (x.atom) { if (nth === 0) at = v; nth -= 1; } v += x.t.length; });
    setMenu({ kind: "due", id: f.dataset.edit, cell: f.dataset.cell, at, value: atom.dataset.value, rect: { left: r.left, top: r.top, bottom: r.bottom } });
  };
  const setDueValue = (m, val) => {
    setMenu(null);
    if (m.at == null) { commit(replaceBlock(doc.current.blocks, m.id, todoWithDue(find(m.id), val)), { focus: { id: m.id, v: Infinity } }); return; }
    write(m.id, m.cell, replaceMd(mdAt(m.id, m.cell), m.at, m.at + 1, val ? `@${val}` : ""), m.at + (val ? 1 : 0));
  };

  const showBar = () => {
    if (readOnly || press.current || composing.current) return;
    const h = here();
    setActive(h ? h.id : null);
    if (!h || h.v0 === h.v1) { setBar((b) => (b?.mode === "link" ? b : null)); return; }
    const r = window.getSelection().getRangeAt(0).getBoundingClientRect();
    if (!r.width && !r.height) return;
    setBar((b) => (b?.mode === "link" ? b : { id: h.id, cell: h.cell, v0: h.v0, v1: h.v1, rect: { left: r.left, top: r.top, bottom: r.bottom } }));
  };
  const onSelection = () => {
    if (!root.current?.contains(document.activeElement)) return;
    const h = here();
    if (h) {
      lastSel.current = { id: h.id, cell: h.cell, v: h.v0, v2: h.v1 };
      if (menu && ["slash", "page", "at"].includes(menu.kind) && !menu.add && (h.id !== menu.id || h.v0 < menu.from + 1)) setMenu(null);
    }
    showBar();
  };

  /* ---------------------------- tutamaçla sürükleme ---------------------------- */

  const line = useRef(null);
  const onGrip = (e, id) => {
    if (e.button) return;
    e.preventDefault();
    const x0 = e.clientX;
    const y0 = e.clientY;
    let on = false;
    let target = null;
    let timer = null;
    let pointer = { x: x0, y: y0 };
    const ids = pickedIds().includes(id) ? pickedIds() : [id];
    const moving = expandIds(doc.current.blocks, ids);
    const aim = () => {
      const row = rowAt(pointer.y);
      if (!row) return;
      const box = row.getBoundingClientRect();
      const base = root.current.getBoundingClientRect();
      const after = pointer.y > box.top + box.height / 2;
      const all = doc.current.blocks;
      const b = find(row.dataset.b);
      let i = indexOf(all, b.id) + (after ? 1 : 0);
      if (after && isHead(b) && b.type === "toggle" && closed.has(b.id)) while (all[i]?.wrap === b.id) i += 1;
      const inside = after && Boolean(b.wrap) && !(b.type === "toggle" && closed.has(b.id)) && all[i]?.wrap !== b.wrap && pointer.x > box.left + 40;
      while (all[i] && moving.includes(all[i].id)) i += 1;
      target = { before: all[i]?.id || null, inside };
      const pad = b.wrap && (inside || (all[i]?.wrap === b.wrap && !isHead(all[i] || {}))) ? 26 : 0;
      Object.assign(line.current.style, { display: "block", top: `${(after ? box.bottom : box.top) - base.top - 1}px`, left: `${pad}px` });
    };
    const scroll = () => {
      const vh = window.innerHeight;
      const d = pointer.y < 90 ? -14 : pointer.y > vh - 60 ? 14 : 0;
      if (!d) return;
      let p = root.current.parentElement;
      while (p && !(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(window.getComputedStyle(p).overflowY))) p = p.parentElement;
      (p || document.scrollingElement).scrollTop += d;
      aim();
    };
    const move = (ev) => {
      pointer = { x: ev.clientX, y: ev.clientY };
      if (!on && Math.hypot(pointer.x - x0, pointer.y - y0) < 5) return;
      if (!on) { on = true; setDrag(true); setMenu(null); setBar(null); select(ids[0], ids[ids.length - 1]); timer = window.setInterval(scroll, 30); }
      aim();
    };
    const finish = (drop) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", esc, true);
      window.clearInterval(timer);
      line.current.style.display = "none";
      setDrag(false);
      if (!on) { if (drop) openBlockMenu(id, gripRef.current); return; }
      if (drop && target) commit(moveIds(doc.current.blocks, ids, target.before, target.inside), { ids });
    };
    const up = () => finish(true);
    const cancel = () => finish(false);
    const esc = (ev) => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); cancel(); } };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", esc, true);
  };
  const gripRef = useRef(null);
  const openBlockMenu = (id, node) => { const r = node.getBoundingClientRect(); if (!pickedIds().includes(id)) select(id); setMenu({ kind: "block", id, rect: { left: r.left, top: r.top, bottom: r.bottom } }); };
  const addBelow = (id, node) => {
    const b = find(id);
    const r = node.getBoundingClientRect();
    let target = id;
    if (!isEmptyP(b)) { const p = make("p", b.wrap && !isHead(b) ? { wrap: b.wrap, wk: b.wk } : {}); commit(insertAfter(doc.current.blocks, isHead(b) ? expandIds(doc.current.blocks, [id]).pop() : id, [p]), { focus: { id: p.id, v: 0 } }); target = p.id; } else goto({ id, v: 0 });
    setMenu({ kind: "slash", add: true, id: target, from: 0, to: 0, query: "", index: 0, rect: { left: r.left, top: r.top, bottom: r.bottom + 6 } });
  };
  const foldToggle = (id) => setClosed((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  /* ------------------------------ bileşenlere kapı ------------------------------ */

  const live = useRef({});
  live.current = {
    look,
    patch: (id, p, key) => commit(replaceBlock(doc.current.blocks, id, edit(find(id), p)), { key }),
    codeInput: (id, text) => commit(replaceBlock(doc.current.blocks, id, edit(find(id), { text })), { key: `t:${id}` }),
    pickImage: (id) => { pickAt.current = id; file.current?.click(); },
    select: (id) => select(id, id, true),
    remove: (ids) => dropPicked(ids),
    setBookmark: (id, v) => { const href = /^https?:\/\//i.test(v) ? v : `https://${v}`; if (!URL_ONLY.test(href) || !/\./.test(href)) { onError?.("Geçerli bir web adresi yazın (ör. elitlig.com)."); return; } const z = edit(find(id), { url: href }); delete z.pending; const list = replaceBlock(doc.current.blocks, id, z); const next = list[indexOf(list, id) + 1]; commit(list, isText(next) ? { focus: { id: next.id, v: 0 } } : { ids: [id] }); },
    bookmarkToText: (id) => { const b = find(id); commit(replaceBlock(doc.current.blocks, id, edit(b, { type: "p", text: `[${b.url.replace(/^https?:\/\/(www\.)?/, "").replace(/[[\]]/g, "")}](${b.url})`, url: undefined })), { focus: { id, v: Infinity } }); },
    table: (id, op, at, val) => commit(replaceBlock(doc.current.blocks, id, tableOp(find(id), op, at, val)), op.startsWith("add") ? { focus: { id, cell: op === "addRow" ? `${at},0` : `0,${at}`, v: 0 } } : {}),
    tableMenu: (id, node) => { const h = lastSel.current?.id === id && lastSel.current.cell; const r = node.getBoundingClientRect(); setMenu({ kind: "table", id, cell: h || "0,0", rect: { left: r.left, top: r.top, bottom: r.bottom } }); },
    goTo: (id) => rowOf(id)?.scrollIntoView({ behavior: "smooth", block: "start" }),
    dueMenu: (id, node) => { const r = node.getBoundingClientRect(); setMenu({ kind: "due", id, at: null, value: todoInfo(find(id))?.due || "", rect: { left: r.left, top: r.top, bottom: r.bottom } }); },
    calloutMenu: (id, node) => { const r = node.getBoundingClientRect(); setMenu({ kind: "callout", id, rect: { left: r.left, top: r.top, bottom: r.bottom } }); },
    canSend: () => Boolean(onTaskSend),
    sendTask: async (id) => { const t = todoInfo(find(id)); if (t?.text && await onTaskSend(t)) setSentTasks((s) => new Set(s).add(t.text)); },
    toggle: (id) => commit(replaceBlock(doc.current.blocks, id, toggleTodo(find(id)))),
    fold: foldToggle,
    drawing: (did) => renderDrawing?.(did) || <span className="bk-muted">Çizim bulunamadı.</span>,
  };
  const ed = useMemo(() => Object.fromEntries(Object.keys(live.current).map((k) => [k, (...a) => live.current[k](...a)])), []);

  const on = useRef({});
  on.current = { onKeyDown, onBeforeInput, onInput, onCopy, onPaste, onMouseDown, onMouseMove, onMouseUp, onClick, onSelection, addImages, rowAt };
  useEffect(() => {
    const el = root.current;
    const add = (type, fn, target = el, opt) => { target.addEventListener(type, fn, opt); return () => target.removeEventListener(type, fn, opt); };
    const off = [
      add("keydown", (e) => on.current.onKeyDown(e)),
      add("beforeinput", (e) => on.current.onBeforeInput(e)),
      add("input", (e) => { const f = e.target.closest?.("[data-edit]"); if (f) on.current.onInput(f); }),
      add("compositionstart", () => { composing.current = true; }),
      add("compositionend", (e) => { composing.current = false; const f = e.target.closest?.("[data-edit]"); if (f) on.current.onInput(f); }),
      add("copy", (e) => on.current.onCopy(e, false)),
      add("cut", (e) => on.current.onCopy(e, true)),
      add("paste", (e) => on.current.onPaste(e)),
      add("mousedown", (e) => on.current.onMouseDown(e)),
      add("mousemove", (e) => on.current.onMouseMove(e)),
      add("click", (e) => on.current.onClick(e)),
      add("mouseleave", () => { if (!press.current) setHover(null); }),
      add("dragstart", (e) => e.preventDefault()),
      add("dragover", (e) => { if (e.dataTransfer?.types?.includes("Files")) e.preventDefault(); }),
      add("drop", (e) => { const files = imagesOf(e.dataTransfer); if (e.dataTransfer?.files?.length) e.preventDefault(); if (files.length) on.current.addImages(files, on.current.rowAt(e.clientY)?.dataset.b); }),
      add("mousemove", (e) => { if (press.current && !el.contains(e.target)) on.current.onMouseMove(e); }, document),
      add("mouseup", (e) => on.current.onMouseUp(e), document),
      add("selectionchange", () => on.current.onSelection(), document),
      add("focusout", () => window.setTimeout(() => { if (!el.contains(document.activeElement) && !document.activeElement?.closest?.(".bk-layer")) { setActive(null); setBar((b) => (b?.mode === "link" ? b : null)); } }, 0)),
      // Başka yere tıklanınca blok seçimi biter.
      add("mousedown", (e) => { if (pickRef.current && !el.contains(e.target) && !e.target.closest?.(".bk-layer")) { pickRef.current = null; setPickState(null); } }, document),
      add("scroll", () => { setBar((b) => (b?.mode === "link" ? b : null)); }, window, true),
    ];
    return () => off.forEach((f) => f());
  }, []);

  useImperativeHandle(outer, () => ({
    focus: () => { const b = doc.current.blocks[0]; if (isText(b)) goto({ id: b.id, v: 0 }); else focusEnd(); },
    focusEnd,
    selection: () => { const h = here() || (lastSel.current && { ...lastSel.current, v0: lastSel.current.v, v1: lastSel.current.v2 ?? lastSel.current.v }); return h && h.v1 > h.v0 ? runsText(sliceRuns(parseRuns(mdAt(h.id, h.cell)), h.v0, h.v1)) : ""; },
    goToHeading: (n) => { const h = tocOf(doc.current.blocks)[n]; if (h) { const b = find(h.id); if (b.wrap && closed.has(b.wrap)) foldToggle(b.wrap); window.setTimeout(() => rowOf(h.id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 30); } },
  }));

  /* ---------------------------------- çizim ---------------------------------- */

  const numbers = displayNumbers(blocks);
  const chosen = new Set(pick ? expandIds(blocks, pickedIds()) : []);
  const toc = blocks.some((b) => b.type === "toc") ? JSON.stringify(tocOf(blocks)) : "";
  const only = blocks.length === 1 && isEmptyP(blocks[0]);
  const ids = pick ? pickedIds() : [];
  const menuBlock = menu?.id ? find(menu.id) : null;
  const barBlock = bar && find(bar.id);
  let tone = "";
  const rows = visible.map((b, i) => {
    if (!b.wrap) tone = ""; else if (isHead(b)) tone = b.type === "callout" ? toneOf(b.tone).key : "";
    const task = b.type === "todo" && sentTasks.size ? sentTasks.has(todoInfo(b)?.text) : false;
    // Değişmeyen satırın öğesi yeniden kullanılır: uzun notta her tuşta yalnız yazılan blok çizilir.
    const p = [numbers.get(b.id), chosen.has(b.id), visible[i + 1]?.wrap !== b.wrap, b.wk === "callout" ? tone : "", !closed.has(b.id), b.type === "toggle" && blocks[indexOfFast(blocks, b.id, i) + 1]?.wrap === b.id, readOnly, b.type === "toc" ? toc : "", task, only];
    const old = made.current.get(b);
    if (old && old.p.every((x, k) => x === p[k])) return old.el;
    const el = <Row key={b.id} b={b} n={p[0]} picked={p[1]} last={p[2]} tone={p[3]} open={p[4]} hasKids={p[5]} ro={readOnly} ed={ed} toc={p[7]} sent={task} only={only} />;
    made.current.set(b, { p, el });
    return el;
  });
  const blockIds = menu?.kind === "block" ? (ids.length ? ids : [menu.id]) : [];

  return (
    <div className={`bk-root${readOnly ? " is-ro" : ""}${drag ? " is-dragging" : ""}`} ref={root} tabIndex={-1} role="group" aria-label="Not içeriği">
      <div className="bk-rows">{rows}</div>
      <div ref={line} className="bk-dropline" aria-hidden="true" />
      {!readOnly && !coarse && hover && find(hover.id) && (
        <div className="bk-gutter" style={{ top: hover.top, left: hover.left }}>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={(e) => addBelow(hover.id, e.currentTarget)} aria-label="Altına blok ekle" title="Altına blok ekle"><Glyph name="plus" size={16} /></button>
          <button type="button" ref={gripRef} className="bk-grip" onPointerDown={(e) => onGrip(e, hover.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openBlockMenu(hover.id, e.currentTarget); } }} aria-label="Bloğu taşı ya da menüsünü aç" title="Sürükle: taşı · Tıkla: menü"><Glyph name="grip" size={16} /></button>
        </div>
      )}
      <div className="bk-tail" aria-hidden="true" />
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => { const files = imagesOf(e.target); e.target.value = ""; const id = pickAt.current; if (files.length) addImages(files, id, find(id)?.type === "image"); }} />

      {menu && ["slash", "page", "at"].includes(menu.kind) && (menuItems.length > 0 || menu.kind !== "at") && <PickMenu rect={menu.rect} items={menuItems} index={menu.index} onPick={choose} onHover={(i) => setMenu((m) => ({ ...m, index: i }))} title={menu.kind === "slash" ? "Blok ekle" : menu.kind === "page" ? "Sayfa bağla" : "Tarih, kişi ya da sayfa"} onClose={dismiss} />}
      {menu?.kind === "block" && menuBlock && (
        <Layer rect={menu.rect} className="bk-menu" role="menu" label="Blok işlemleri" focusFirst onClose={() => setMenu(null)}>
          {blockIds.every((id) => isText(find(id)) || find(id)?.type === "code") && <TurnGrid current={blockIds.length === 1 ? typeKey(menuBlock) : ""} nested={Boolean(menuBlock.wrap) && !isHead(menuBlock)} onPick={(k) => act("turn", blockIds, k)} />}
          {menuBlock.type === "callout" && blockIds.length === 1 && <ToneRow block={menuBlock} onTone={(t) => { ed.patch(menu.id, { tone: t, icon: "" }); setMenu(null); }} onIcon={(i) => { ed.patch(menu.id, { icon: i }); setMenu(null); }} />}
          {menuBlock.type === "todo" && blockIds.length === 1 && <Item icon="date" label="Son tarih…" onClick={() => setMenu({ kind: "due", id: menu.id, at: null, value: todoInfo(menuBlock)?.due || "", rect: menu.rect })} />}
          {menuBlock.type === "todo" && blockIds.length === 1 && onTaskSend && <Item icon="send" label="Yapılacaklar'a gönder" onClick={() => { ed.sendTask(menu.id); setMenu(null); }} />}
          <Item icon="dup" label="Çoğalt" onClick={() => act("duplicate", blockIds)} />
          <Item icon="copy" label="Kopyala" onClick={() => act("copy", blockIds)} />
          <Item icon="up" label="Yukarı taşı" onClick={() => act("up", blockIds)} />
          <Item icon="down" label="Aşağı taşı" onClick={() => act("down", blockIds)} />
          <Item icon="trash" label={blockIds.length > 1 ? `${blockIds.length} bloğu sil` : "Sil"} danger onClick={() => act("delete", blockIds)} />
        </Layer>
      )}
      {menu?.kind === "due" && menuBlock && <Layer rect={menu.rect} className="bk-menu" label="Son tarih" focusFirst onClose={() => setMenu(null)}><DueBox value={menu.value} onChange={(v) => setDueValue(menu, v)} /></Layer>}
      {menu?.kind === "callout" && menuBlock && <Layer rect={menu.rect} className="bk-menu" label="Kutu görünümü" focusFirst onClose={() => setMenu(null)}><ToneRow block={menuBlock} onTone={(t) => { ed.patch(menu.id, { tone: t, icon: "" }); setMenu(null); }} onIcon={(i) => { ed.patch(menu.id, { icon: i }); setMenu(null); }} /></Layer>}
      {menu?.kind === "draw" && <Layer rect={menu.rect} className="bk-menu" role="menu" label="Çizim seç" focusFirst onClose={() => setMenu(null)}>{drawings.map((d, i) => <Item key={d.id} icon="draw" label={`Çizim ${i + 1}`} onClick={() => { const b = [...doc.current.blocks].reverse().find((x) => x.type === "draw" && x.did === Number(drawings[0].id)); if (b) ed.patch(b.id, { did: Number(d.id) }); setMenu(null); }} />)}</Layer>}
      {menu?.kind === "link" && (
        <Layer rect={menu.rect} className="bk-linkpop" label="Bağlantı" onClose={() => setMenu(null)}>
          <a href={menu.href} target="_blank" rel="noopener noreferrer" onClick={() => setMenu(null)}><Glyph name="open" size={14} /> <span>{menu.href.replace(/^(https?:\/\/(www\.)?|mailto:|tel:)/, "")}</span></a>
          <button type="button" className="bk-btn" aria-label="Bağlantıyı düzenle" title="Düzenle" onClick={() => { setBar({ id: menu.id, cell: menu.cell, v0: menu.from, v1: menu.to, rect: menu.rect, mode: "link" }); setMenu(null); }}><Glyph name="edit" size={14} /></button>
          <button type="button" className="bk-btn" aria-label="Bağlantıyı kaldır" title="Bağlantıyı kaldır" onClick={() => { write(menu.id, menu.cell, toMd(setMark(parseRuns(mdAt(menu.id, menu.cell)), menu.from, menu.to, "a", null)).md, menu.to); setMenu(null); }}><Glyph name="unlink" size={14} /></button>
        </Layer>
      )}
      {menu?.kind === "table" && menuBlock?.type === "table" && (() => {
        const [r, c] = menu.cell.split(",").map(Number);
        const t = (op, at, val, cell) => { setMenu(null); commit(replaceBlock(doc.current.blocks, menu.id, tableOp(menuBlock, op, at, val)), { focus: { id: menu.id, cell: cell || menu.cell, v: 0 } }); };
        const rowsN = menuBlock.cells.length;
        const colsN = menuBlock.cells[0].length;
        return (
          <Layer rect={menu.rect} className="bk-menu" role="menu" label="Tablo işlemleri" focusFirst onClose={() => setMenu(null)}>
            <span className="bk-pick__head">{r + 1}. satır</span>
            <Item icon="up" label="Üstüne satır ekle" onClick={() => t("addRow", r)} />
            <Item icon="down" label="Altına satır ekle" onClick={() => t("addRow", r + 1, null, `${r + 1},${c}`)} />
            <Item icon="up" label="Satırı yukarı taşı" disabled={r === 0} onClick={() => t("moveRow", r, r - 1, `${r - 1},${c}`)} />
            <Item icon="down" label="Satırı aşağı taşı" disabled={r >= rowsN - 1} onClick={() => t("moveRow", r, r + 1, `${r + 1},${c}`)} />
            <Item icon="trash" label="Satırı sil" danger disabled={rowsN < 2} onClick={() => t("delRow", r, null, `${Math.max(0, r - 1)},${c}`)} />
            <span className="bk-pick__head">{c + 1}. sütun</span>
            <Item icon="left" label="Soluna sütun ekle" onClick={() => t("addCol", c)} />
            <Item icon="right" label="Sağına sütun ekle" onClick={() => t("addCol", c + 1, null, `${r},${c + 1}`)} />
            <Item icon="left" label="Sütunu sola taşı" disabled={c === 0} onClick={() => t("moveCol", c, c - 1, `${r},${c - 1}`)} />
            <Item icon="right" label="Sütunu sağa taşı" disabled={c >= colsN - 1} onClick={() => t("moveCol", c, c + 1, `${r},${c + 1}`)} />
            <Item icon="outdent" label={{ "": "Ortaya hizala", center: "Sağa hizala", right: "Sola hizala" }[menuBlock.aligns[c]]} onClick={() => t("align", c, { "": "center", center: "right", right: "" }[menuBlock.aligns[c]])} />
            <Item icon="trash" label="Sütunu sil" danger disabled={colsN < 2} onClick={() => t("delCol", c, null, `${r},${Math.max(0, c - 1)}`)} />
          </Layer>
        );
      })()}

      {bar && barBlock && !menu?.kind && <SelectionBar key={`${bar.id}:${bar.mode || ""}`} bar={bar} marks={Object.fromEntries(["b", "i", "s", "c", "h", "a"].map((k) => [k, markOf(parseRuns(mdAt(bar.id, bar.cell)), bar.v0, bar.v1, k)]))} type={bar.cell ? "" : typeKey(barBlock)} nested={Boolean(barBlock.wrap) && !isHead(barBlock)} onMark={(k, v) => mark(k, v)} onTurn={(k) => { const r = convertOne(doc.current.blocks, bar.id, k); commit(r.blocks, { focus: { id: bar.id, v: bar.v0, v2: bar.v1 } }); }} onLink={applyLink} onClose={() => { setBar(null); goto({ id: bar.id, cell: bar.cell, v: bar.v0, v2: bar.v1 }); }} />}

      {ids.length > 0 && !drag && !menu?.kind && !pick.soft && !readOnly && rowOf(ids[0]) && (
        <Layer rect={(() => { const r = rowOf(ids[0]).getBoundingClientRect(); return { left: r.left, top: Math.max(r.top, 60), bottom: Math.max(r.bottom, 90) }; })()} above className="bk-bar" role="toolbar" label="Seçili bloklar">
          <div onMouseDown={(e) => e.preventDefault()} role="presentation">
            <span className="bk-bar__count">{ids.length} blok</span>
            <button type="button" className="bk-btn bk-btn--text" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ kind: "block", id: ids[0], rect: { left: r.left, top: r.top, bottom: r.bottom } }); }}>Dönüştür <Glyph name="chevron" size={13} /></button>
            <button type="button" className="bk-btn" onClick={() => act("copy", ids)} aria-label="Kopyala" title="Kopyala"><Glyph name="copy" size={15} /></button>
            <button type="button" className="bk-btn" onClick={() => act("duplicate", ids)} aria-label="Çoğalt" title="Çoğalt"><Glyph name="dup" size={15} /></button>
            <button type="button" className="bk-btn" onClick={() => act("up", ids)} aria-label="Yukarı taşı" title="Yukarı taşı"><Glyph name="up" size={15} /></button>
            <button type="button" className="bk-btn" onClick={() => act("down", ids)} aria-label="Aşağı taşı" title="Aşağı taşı"><Glyph name="down" size={15} /></button>
            <button type="button" className="bk-btn is-danger" onClick={() => act("delete", ids)} aria-label="Sil" title="Sil"><Glyph name="trash" size={15} /></button>
          </div>
        </Layer>
      )}

      {coarse && !readOnly && active && find(active) && <MobileBar onAdd={(node) => addBelow(active, node)} onMenu={(node) => openBlockMenu(active, node)} onUndo={undo} onRedo={redo} onAct={(w, arg) => { const s = lastSel.current; if (w === "turn") { const cur = typeKey(find(active)); const r = convertOne(doc.current.blocks, active, cur === arg ? "p" : arg); commit(r.blocks, { focus: { id: active, v: s?.v || 0 } }); } else act(w, [active]); }} type={typeKey(find(active))} />}
    </div>
  );
});
BlockEditor.displayName = "BlockEditor";

// Görünür sıra gerçek sıradan küçük ya da eşittir; aramaya oradan başlanır.
function indexOfFast(blocks, id, from) { for (let i = from; i < blocks.length; i += 1) if (blocks[i].id === id) return i; return -1; }

/** Telefonda klavyenin üstünde duran çubuk: ekle, tür, girinti, geri al. */
const MobileBar = ({ onAdd, onMenu, onUndo, onRedo, onAct, type }) => {
  const [bottom, setBottom] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const fit = () => setBottom(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    fit();
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    return () => { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); };
  }, []);
  const B = ({ icon, label, onClick, on }) => <button type="button" className={`bk-btn${on ? " is-on" : ""}`} onClick={onClick} aria-label={label}><Glyph name={icon} size={19} /></button>;
  return (
    <div className="bk-mobile" style={{ bottom }} role="toolbar" aria-label="Yazım araçları" onMouseDown={(e) => e.preventDefault()} onPointerDown={(e) => e.preventDefault()}>
      <B icon="plus" label="Blok ekle" onClick={(e) => onAdd(e.currentTarget)} />
      <B icon="todo" label="Yapılacak" on={type === "todo"} onClick={() => onAct("turn", "todo")} />
      <B icon="ul" label="Madde listesi" on={type === "ul"} onClick={() => onAct("turn", "ul")} />
      <B icon="h2" label="Başlık" on={type === "h2"} onClick={() => onAct("turn", "h2")} />
      <B icon="outdent" label="Girintiyi azalt" onClick={() => onAct("out")} />
      <B icon="indent" label="Girintiyi artır" onClick={() => onAct("in")} />
      <B icon="undo" label="Geri al" onClick={onUndo} />
      <B icon="redo" label="Yinele" onClick={onRedo} />
      <B icon="more" label="Blok işlemleri" onClick={(e) => onMenu(e.currentTarget)} />
    </div>
  );
};

export default BlockEditor;

