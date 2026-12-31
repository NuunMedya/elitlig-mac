// Not Defteri (masaüstü): web'deki Not Defteri'yle aynı özellikler.
// Solda sayfa ağacı (defterler, iç içe sayfalar, sık kullanılanlar, son açılanlar,
// paylaşılanlar, çöp), sağda içerik: ana sayfa, not listesi, sayfa ya da veri tabanı.
// Ağaçtan açılan sayfa tam genişliktedir; listeden açılan not listenin yanında durur;
// veri tabanı satırı yan panelde açılır. page/ klasörü siteyle ortaktır (kit.jsx hariç).
// ⌘N yeni not, ⌘P hızlı bul, ⌘F ara, ⌘. odak modu. Bağlantı yokken notlar önbellekten
// açılır; yazılanlar kuyruğa alınır ve bağlantı gelince eşitlenir. Veri tabanı ayarı,
// taşıma ve yorum bağlantı ister.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Empty, ErrorNote, Icon, MenuButton, OfflineNote, Segmented, Spinner, keyLabel, useConfirm, useResult, useToast } from "../../components/ui";
import { del, get, patch, post, tempId, useCommand, useResource } from "../../api";
import { formatDate, relativeTime } from "../../lib/helpers";
import {
  SMART_LISTS, SORTS, dueDate, fileSafe, filterNotes, findByTitle, findDaily, moveNotebook, parseSearch, fromTemplate, highlight, noteText, noteToMarkdown, notebookPath,
  notebookTree, notesToMarkdown, previewOf, searchNotes, sortNotes, taskStats,
} from "../../lib/noteCore";
import NoteEditor from "./NoteEditor";
import MarkdownView from "./MarkdownView";
import PageSidebar from "./page/PageSidebar";
import HomeView from "./page/HomeView";
import DatabasePage from "./page/DatabasePage";
import { MoveDialog, QuickFind, SaveTemplateDialog, TemplateGallery } from "./page/pageDialogs";
import { PagesContext, emitRow } from "./page/store";
import { api as pageApi } from "./page/kit";
import { useRelink } from "./page/relink";
import { descendantIdsOf, isStale, keepNewer, mergeNote, pushRecent, readRecent, sharedAncestor } from "../../lib/pageTree";
import { BulkBar, NoteBoard, SearchFilters } from "./extras";
import { EventDialog, LinksDialog, NotebookDialog, ShareDialog, TaskDialog, VersionsDialog } from "./dialogs";
import "./notes.css";
import "./page/kit.css";
import "./page/pages.css";
import "./page/shell.css";
import ExportButton, { useExportDone } from "../../components/ExportButton";
import ExportDialog from "../../lib/export/ExportDialog";
import { markPrintHandled } from "../../lib/export/exportRegistry";
import { noteReport, notesReport } from "../../lib/export/reports";

const LIST_ICONS = { notes: "note", pin: "pin", clock: "clock", check: "checkSquare", share: "users", archive: "archive", trash: "trash" };
const readLocal = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } };
const writeLocal = (key, value) => { try { localStorage.setItem(key, value); } catch { /* yoksay */ } };
const RECENT_KEY = "notes:recent";
const readRecents = () => { try { return JSON.parse(readLocal(RECENT_KEY, "[]")) || []; } catch { return []; } };
const Highlighted = ({ text, query }) => highlight(text, query).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : <React.Fragment key={i}>{p.text}</React.Fragment>));

const PRINT_CSS = "body{font:12pt/1.6 -apple-system,'Segoe UI',sans-serif;color:#111;margin:18mm}h1{font-size:22pt;margin:0 0 4pt}.meta{color:#666;font-size:9pt;margin:0 0 14pt}blockquote{border-left:3px solid #999;margin:0 0 10pt;padding:2pt 10pt;color:#444}pre{background:#f4f4f4;padding:8pt;border-radius:6pt}table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:4pt 8pt}.nt-md__list.is-tasks{list-style:none;padding-left:0}.nt-md__task{display:flex;gap:6pt}.nt-md__wiki{border:0;background:none;padding:0;font:inherit;text-decoration:underline}code{background:#f1f1f1;padding:0 3pt;border-radius:3pt}";

export default function NotesView({ arg, argSeq, go }) {
  const result = useResult();
  const confirm = useConfirm();
  const toast = useToast();
  const notesRes = useResource("/api/tools/notes", { view: "all", pages: 1 });
  const [trash, setTrash] = useState(null);
  const [scope, setScope] = useState(() => (arg && typeof arg === "object" && arg.notebook ? { list: "all", notebookId: Number(arg.notebook), tag: "" } : { list: "home", notebookId: null, tag: "" }));
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(() => readLocal("notes:sort", "updated"));
  const [layout, setLayout] = useState(() => readLocal("notes:layout", "list"));
  const [selected, setSelected] = useState(arg && typeof arg !== "object" && arg !== "new" && arg !== "template" ? Number(arg) || arg : null);
  const [justCreated, setJustCreated] = useState(null);
  const [focus, setFocus] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [noteExport, setNoteExport] = useState(null);
  const exportDone = useExportDone();
  const [projects, setProjects] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [picked, setPicked] = useState(null); // Set: seçim kipi açık
  const [extra, setExtra] = useState(() => new Map()); // listede olmayan açık sayfalar (veri tabanı satırları)
  const [recentRaw, setRecentRaw] = useState(readRecents);
  const [tick, setTick] = useState(0); // sayfa bağlamı (yol, alt sayfalar) yenilensin
  const [peek, setPeek] = useState(null); // yan paneldeki satır
  const [missing, setMissing] = useState(null);
  const [finding, setFinding] = useState(false);
  const drawingsRes = useResource("/api/tools/notes/drawings/previews");
  const drawings = useMemo(() => new Map((drawingsRes.data?.items || []).map((d) => [Number(d.note_id), d])), [drawingsRes.data]);
  const searchRef = useRef(null);

  // Yenileme sırasında kaydedilen not, geç gelen eski listeyle geri alınmaz.
  const held = useRef([]);
  const notes = useMemo(() => { held.current = keepNewer(held.current, notesRes.data?.items || []); return held.current; }, [notesRes.data]);
  const notebooks = useMemo(() => notesRes.data?.notebooks || [], [notesRes.data]);
  const trashCount = trash ? trash.length : notesRes.data?.trash_count || 0;
  const setNotes = useCallback((fn) => notesRes.setData((d) => ({ ...(d || {}), items: fn(keepNewer(held.current, d?.items || [])) })), [notesRes]);
  const setNotebooks = (fn) => notesRes.setData((d) => ({ ...(d || {}), notebooks: fn(d?.notebooks || []) }));
  const replace = useCallback((item) => {
    setNotes((list) => list.map((n) => (String(n.id) === String(item.id) ? mergeNote(n, item) : n)));
    setExtra((map) => (map.has(String(item.id)) ? new Map(map).set(String(item.id), mergeNote(map.get(String(item.id)), item)) : map));
    if (item.database_id != null) emitRow(Object.fromEntries(["id", "title", "emoji", "cover", "updatedAt", "version"].filter((k) => item[k] !== undefined).map((k) => [k, item[k]])));
  }, [setNotes]);
  useEffect(() => { if (notesRes.data) setTick((n) => n + 1); }, [notesRes.savedAt, notesRes.loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadTrash = useCallback(async () => { const r = await get("/api/tools/notes", { view: "trash", pages: 1 }); setTrash(r.ok ? r.data.items || [] : []); }, []);
  useEffect(() => { if (scope.list === "trash") loadTrash(); }, [scope.list, loadTrash]);
  useEffect(() => {
    get("/api/tools/projects", { archived: 0 }).then((r) => r.ok && setProjects((r.data.items || []).map((p) => ({ id: p.id, name: p.name }))));
    get("/api/tools/contacts").then((r) => r.ok && setContacts((r.data.items || []).map((c) => ({ id: c.id, name: c.name, company: c.company }))));
  }, []);

  const source = scope.list === "trash" ? trash || [] : notes;
  const scoped = useMemo(() => filterNotes(source, { ...scope, notebooks }), [source, scope, notebooks]);
  const results = useMemo(() => (query.trim() ? searchNotes(scoped, query, { notebooks, drawings }) : sortNotes(scoped, sort, { pinnedFirst: scope.list !== "trash" }).map((note) => ({ note, snippet: null }))), [scoped, query, sort, scope.list, notebooks, drawings]);
  const freeText = useMemo(() => parseSearch(query).text, [query]);
  const noteOf = (id) => (id == null ? null : notes.find((n) => String(n.id) === String(id)) || (trash || []).find((n) => String(n.id) === String(id)) || extra.get(String(id)) || null);
  const current = noteOf(selected);
  const peeked = noteOf(peek);
  const counts = useMemo(() => Object.fromEntries(SMART_LISTS.map((l) => [l.key, l.key === "trash" ? trashCount : filterNotes(notes, { list: l.key }).length])), [notes, trashCount]);
  const tree = useMemo(() => notebookTree(notebooks), [notebooks]);
  const tags = useMemo(() => { const m = new Map(); notes.forEach((n) => { if (!n.archived && !n.deleted_at) (n.tags || []).forEach((t) => m.set(t, (m.get(t) || 0) + 1)); }); return [...m.entries()].sort((a, b) => b[1] - a[1]); }, [notes]);

  /** Sayfayı tam genişlikte açar (ağaç, ana sayfa, yol, arama). */
  const openPage = useCallback((target, { peek: aside = false } = {}) => {
    const id = target && typeof target === "object" ? target.id : target;
    if (!id) return;
    if (aside) { setPeek(id); return; }
    setPeek(null); setFinding(false); setPicked(null); setMissing(null);
    setScope({ list: "home", notebookId: null, tag: "" });
    setSelected(id);
  }, []);
  // Listede olmayan sayfa (veri tabanı satırı ya da onun alt sayfası) tek başına yüklenir.
  const wanted = notesRes.data ? [peek, selected].filter((id) => id != null && !noteOf(id)) : [];
  useEffect(() => {
    wanted.forEach((id) => {
      pageApi.note(id).then(({ item }) => setExtra((map) => (isStale(map.get(String(id)), item) ? map : new Map(map).set(String(id), item)))).catch((err) => {
        if (id === peek) setPeek(null); else setMissing({ id, text: err.message });
        if (err.status === 404 || err.status === 403) setRecentRaw((list) => list.filter((x) => String(x.id) !== String(id)));
      });
    });
  }, [wanted.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  // Daha önce açılmış satır yeniden açılınca güncel hâli alınır (tabloda ya da başka yerde değişmiş olabilir).
  const refreshExtra = (id) => {
    if (id == null || !extra.has(String(id))) return;
    pageApi.note(id).then(({ item }) => replace(item)).catch((err) => { if (err.status === 404 || err.status === 403) setExtra((map) => { const next = new Map(map); next.delete(String(id)); return next; }); });
  };
  useEffect(() => { refreshExtra(peek); }, [peek]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { refreshExtra(selected); }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps
  // Son açılanlar bu bilgisayarda tutulur.
  useEffect(() => {
    if (!current || current.deleted_at || !Number(current.id)) return;
    setRecentRaw((list) => { const next = pushRecent(list, current).map((x) => (String(x.id) === String(current.id) && !notes.some((n) => n.id === current.id) ? { ...x, row: true } : x)); writeLocal(RECENT_KEY, JSON.stringify(next)); return next; });
  }, [current?.id, current?.title, current?.emoji]); // eslint-disable-line react-hooks/exhaustive-deps
  const recent = useMemo(() => readRecent(recentRaw, notes), [recentRaw, notes]);

  /* --------------------------------- işlemler --------------------------------- */

  /** Yeni sayfa ya da veri tabanı: { parent_id | notebook_id, page_type, title, body }. */
  const createPage = async (values = {}, { open = true } = {}) => {
    const draft = { kind: "text", title: values.page_type === "database" ? "Yeni veri tabanı" : "Yeni not", body: "", ...values };
    const id = tempId();
    const res = await post("/api/tools/notes", draft, { tempId: id });
    if (!result(res)) return null;
    const at = new Date().toISOString();
    const item = res.data?.item || { tags: [], ...draft, id, version: 1, access: "owner", pinned: false, archived: false, checklist: [], updatedAt: at, createdAt: at };
    setNotes((list) => [item, ...list]);
    setTick((n) => n + 1);
    if (open) { openPage(item.id); setJustCreated(item.id); }
    return item;
  };
  const pickTemplate = async (choice) => {
    const place = scope.notebookId != null ? { notebook_id: scope.notebookId } : {};
    setDialog(null);
    if (choice.key) { await create(choice.key); return; }
    const res = choice.id ? await post(`/api/tools/notes/templates/${choice.id}/use`, place) : await post("/api/tools/notes/tree", { tree: choice.tree, ...place });
    if (!result(res) || !res.data?.item) return;
    await notesRes.reload({ quiet: true });
    openPage(res.data.item.id);
  };
  const movePage = async (id, plan) => {
    const note = notes.find((n) => String(n.id) === String(id));
    const open = sharedAncestor(notes, plan.parent_id);
    if (open && sharedAncestor(notes, note?.parent_id)?.id !== open.id && !(await confirm({ title: "Sayfa paylaşıma girecek", message: `"${open.title || "Başlıksız"}" alt sayfalarıyla birlikte paylaşılıyor. Taşırsanız "${note?.title || "Başlıksız"}" sayfasını da o kişiler görebilir.`, confirmLabel: "Taşı" }))) return;
    if (result(await post(`/api/tools/notes/${id}/move`, plan))) await notesRes.reload({ quiet: true });
  };

  const create = useCallback(async (template = "blank", extra = {}) => {
    const draft = { ...fromTemplate(template), ...extra };
    if (scope.notebookId != null && !("notebook_id" in extra)) draft.notebook_id = scope.notebookId;
    if (scope.tag && !draft.tags.includes(scope.tag)) draft.tags = [...draft.tags, scope.tag];
    if (!draft.title && !(draft.body || "").trim()) draft.title = "Yeni not";
    const id = tempId();
    const res = await post("/api/tools/notes", draft, { tempId: id });
    if (!result(res)) return null;
    const item = res.data?.item || { ...draft, id, version: 1, access: "owner", pinned: false, archived: false, checklist: [], updatedAt: new Date().toISOString(), createdAt: new Date().toISOString() };
    setNotes((list) => [item, ...list]);
    if (["archived", "trash", "shared"].includes(scope.list)) setScope((s) => ({ ...s, list: "all" }));
    setQuery("");
    setSelected(item.id);
    setJustCreated(item.id);
    return item;
  }, [scope, result, setNotes]);

  useCommand("new", () => create());
  useCommand("find", () => searchRef.current?.focus());
  useCommand("export", () => exportAll());
  // ⌘P Not Defteri'nde hızlı buldur; menüden seçilen "Yazdır…" açık notu yazdırır.
  const quickAt = useRef(0);
  useCommand("quickfind", () => { quickAt.current = Date.now(); if (!dialog) setFinding((v) => !v); });
  useCommand("print", () => {
    if (Date.now() - quickAt.current < 800) { markPrintHandled(); return; }
    if (current && current.page_type !== "database") { markPrintHandled(); onAction("print", current); }
  });
  // Palet / bağlantıdan gelen hedef (görünüm açıkken de): not kimliği ya da defter.
  useEffect(() => {
    if (arg && typeof arg === "object" && arg.notebook) setScope({ list: "all", notebookId: Number(arg.notebook), tag: "" });
    else if (arg && typeof arg !== "object" && !["new", "template"].includes(arg)) openPage(Number(arg) || arg);
  }, [arg, argSeq, openPage]);
  // "Yeni not" / "Şablondan yeni not": Not Defteri zaten açıkken de çalışır (argSeq).
  useEffect(() => {
    if (arg === "new") create();
    if (arg === "template") setDialog({ kind: "templates" });
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [arg, argSeq]);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "." && current) { e.preventDefault(); setFocus((v) => !v); }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "p" && !dialog) { e.preventDefault(); setFinding((v) => !v); return; }
      if (e.key === "Escape" && !e.defaultPrevented && peek && !finding && !dialog && !document.querySelector(".menu__list")) { setPeek(null); return; }
      if (e.key === "Escape" && focus && !dialog) setFocus(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, focus, dialog, peek, finding]);

  // Ad kesinleşince [[eski ad]] bağlantıları sunucuda güncellenir; değişen notlar geri gelir.
  const renamed = useRelink(pageApi.relink, (items) => { items.forEach(replace); toast(`${items.length} nottaki bağlantı yeni ada güncellendi.`, { tone: "info" }); });
  /** Başarıda true. Yalnız gönderilen alanlar değişir; hata olursa eski değerlerine döner. */
  const savePatch = async (note, values, msg) => {
    const before = noteOf(note.id) || note;
    replace({ id: note.id, ...values });
    const res = await patch(`/api/tools/notes/${note.id}`, values);
    if (!result(res, msg)) { replace({ id: note.id, ...Object.fromEntries(Object.keys(values).map((k) => [k, before[k]])) }); notesRes.reload({ quiet: true }); return false; }
    if (res.data?.item) replace(res.data.item);
    if ("title" in values) renamed(note.id, before.title, res.data?.item?.title ?? values.title);
    return true;
  };

  /** Kaydedilen not (düzenleyici, tablodaki satır adı). before: kaydetmeden önceki ad. */
  const onSaved = (item, before = noteOf(item.id)?.title) => {
    replace(item);
    if ((before || "") !== (item.title || "")) renamed(item.id, before, item.title);
  };

  const openDaily = async () => { const today = findDaily(notes); if (today) { openPage(today.id); return; } await create("daily"); };
  const pickNote = (n) => setPicked((s) => { const next = new Set(s); if (next.has(n.id)) next.delete(n.id); else next.add(n.id); return next; });
  const bulk = async (kind, value) => {
    const ids = [...picked];
    if (!ids.length) return;
    let action = kind;
    if (kind === "archive" && scope.list === "archived") action = "unarchive";
    if (kind === "pin" && notes.filter((n) => picked.has(n.id)).every((n) => n.pinned)) action = "unpin";
    const res = await post("/api/tools/notes/bulk", { ids, action, value });
    if (!res.ok) { result(res); return; }
    const done = res.data?.items || [];
    if (action === "trash" || action === "restore") { setSelected(null); notesRes.reload({ quiet: true }); if (scope.list === "trash") loadTrash(); else setTrash(null); } else done.forEach(replace);
    setPicked(null);
    const text = { move: "taşındı", tag: "etiketlendi", archive: "arşivlendi", unarchive: "arşivden çıkarıldı", pin: "sabitlendi", unpin: "sabitlemesi kaldırıldı", trash: "çöp kutusuna taşındı", restore: "geri alındı" }[action];
    toast(`${done.length} not ${text}.${res.data?.failed ? ` ${res.data.failed} not sizin olmadığı için atlandı.` : ""}`, { tone: "success", ...(action === "trash" ? { action: { label: "Geri al", run: async () => { await post("/api/tools/notes/bulk", { ids: done.map((n) => n.id), action: "restore" }); notesRes.reload({ quiet: true }); } } } : {}) });
  };
  const moveTo = (noteId, notebookId) => {
    const note = notes.find((n) => String(n.id) === String(noteId));
    if (note && (note.notebook_id ?? null) !== notebookId) savePatch(note, { notebook_id: notebookId }, notebookId == null ? "Not defterden çıkarıldı." : `Not "${notebooks.find((nb) => nb.id === notebookId)?.name}" defterine taşındı.`);
  };
  const orderNotebook = async (nb, step) => {
    const changes = moveNotebook(notebooks, nb.id, step);
    setNotebooks((list) => list.map((x) => ({ ...x, ...(changes.find((c) => c.id === x.id) || {}) })));
    for (const c of changes) { const res = await patch(`/api/tools/notes/notebooks/${c.id}`, { sort_order: c.sort_order }); if (!res.ok) { result(res); break; } }
  };

  const openTitle = useCallback(async (title, id) => {
    const target = id ? { id } : findByTitle(notes, title);
    if (target) { openPage(target.id); return; }
    await create("blank", { title: title.trim(), body: "" });
  }, [notes, create, openPage]);

  const trashNote = async (note) => {
    const below = descendantIdsOf(notes, note.id).map(String);
    setNotes((list) => list.filter((n) => n.id !== note.id && !below.includes(String(n.id))));
    if (String(selected) === String(note.id) || below.includes(String(selected))) setSelected(null);
    if (String(peek) === String(note.id)) setPeek(null);
    setExtra((map) => { const next = new Map(map); next.delete(String(note.id)); return next; });
    emitRow({ id: note.id, deleted: true });
    setTick((n) => n + 1);
    setTrash(null);
    const res = await del(`/api/tools/notes/${note.id}`);
    if (!res.ok) { result(res); notesRes.reload({ quiet: true }); return; }
    toast(res.data?.count ? `Sayfa ve ${res.data.count} alt sayfası çöp kutusuna taşındı.` : "Not çöp kutusuna taşındı.", { tone: "success", timeout: 6000, action: { label: "Geri al", run: () => restore(note) } });
  };
  const restore = async (note) => {
    const res = await post(`/api/tools/notes/${note.id}/restore`);
    if (!result(res, "Not geri alındı.")) return;
    setTrash((list) => (list || []).filter((n) => n.id !== note.id));
    notesRes.reload({ quiet: true });
  };
  const destroy = async (note) => {
    if (!(await confirm({ title: "Kalıcı olarak sil", message: `"${note.title || "Başlıksız not"}" kalıcı olarak silinsin mi? Bu işlem geri alınamaz.`, danger: true, confirmLabel: "Kalıcı sil" }))) return;
    if (result(await window.elitlig.request({ method: "DELETE", path: `/api/tools/notes/${note.id}`, query: { permanent: 1 } }), "Not kalıcı olarak silindi.")) { setTrash((list) => (list || []).filter((n) => n.id !== note.id)); if (selected === note.id) setSelected(null); }
  };
  const emptyTrash = async () => {
    if (!trashCount || !(await confirm({ title: "Çöp kutusunu boşalt", message: `${trashCount} not kalıcı olarak silinsin mi?`, danger: true, confirmLabel: "Boşalt" }))) return;
    if (result(await del("/api/tools/notes/trash"), "Çöp kutusu boşaltıldı.")) { setTrash([]); setSelected(null); }
  };

  // Yazdırma görünümü yalnız gerektiğinde yüklenir (react-dom/server).
  const noteHtml = async (note) => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const body = renderToStaticMarkup(<MarkdownView text={[note.body || "", ...(note.checklist || []).map((c) => `- [${c.done ? "x" : " "}] ${c.text}`)].filter(Boolean).join("\n")} readOnly />);
    const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
    const meta = [note.notebook_id != null ? notebookPath(notebooks, note.notebook_id) : null, (note.tags || []).map((t) => `#${t}`).join(" "), formatDate(note.updatedAt, { day: "numeric", month: "long", year: "numeric" })].filter(Boolean).join(" · ");
    return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(note.title)}</title><style>${PRINT_CSS}</style></head><body><h1>${esc(`${note.emoji ? `${note.emoji} ` : ""}${note.title || "Başlıksız not"}`)}</h1><p class="meta">${esc(meta)}</p>${body}</body></html>`;
  };
  const saveText = async (name, text, ext, label) => {
    const res = await window.elitlig.files.save(name, text, [{ name: label, extensions: [ext] }]);
    if (res.ok) window.elitlig.files.reveal(res.path);
  };
  const exportAll = () => { const list = results.map((r) => r.note); if (list.length) saveText("Elitlig-Notlar.md", notesToMarkdown(list, { notebooks }), "md", "Markdown"); };

  const onAction = async (kind, note, extra) => {
    if (kind === "trash") return trashNote(note);
    if (kind === "restore") return restore(note);
    if (kind === "archive") return savePatch(note, { archived: !note.archived }, note.archived ? "Not arşivden çıkarıldı." : "Not arşivlendi.");
    if (kind === "duplicate") {
      const res = await post(`/api/tools/notes/${note.id}/duplicate`);
      if (!result(res, "Sayfa çoğaltıldı.") || !res.data?.item) return undefined;
      await notesRes.reload({ quiet: true });
      openPage(res.data.item.id);
      return undefined;
    }
    // Düzenleyicideki "sayfa oluştur" komutu: alt sayfa açılır, bağlantısı metne yazılır.
    if (kind === "createPage") return createPage({ parent_id: Number(note.id) || undefined, title: String(extra || "").trim() || "Yeni not" }, { open: false });
    if (kind === "createDatabase") return createPage({ parent_id: Number(note.id) || undefined, page_type: "database", title: String(extra || "").trim() || "Yeni veri tabanı" }, { open: false });
    if (kind === "sendTask") {
      const due = extra.due ? dueDate(extra.due) : null;
      const res = await post("/api/todos", { kind: due ? "reminder" : "task", title: extra.text.slice(0, 200), body: `Not Defteri: ${note.title || "Başlıksız not"}`, due_at: due ? due.toISOString() : null, project_id: note.project_id || undefined }, { tempId: tempId() });
      return result(res, "Yapılacaklar'a eklendi.");
    }
    if (kind === "copy") { await navigator.clipboard.writeText(noteText(note)); toast("Not panoya kopyalandı.", { tone: "success" }); return undefined; }
    if (kind === "markdown") return saveText(`${fileSafe(note.title)}.md`, noteToMarkdown(note, { notebooks }), "md", "Markdown");
    if (kind === "print") return window.elitlig.print(await noteHtml(note), note.title || "Not");
    if (kind === "pdf") return window.elitlig.pdf(await noteHtml(note), fileSafe(note.title));
    if (kind === "docx" || kind === "export") { setNoteExport({ note, format: kind === "docx" ? "docx" : "pdf" }); return undefined; }
    if (kind === "reload") { const r = await get(`/api/tools/notes/${note.id}`); if (r.ok) { replace(r.data.item); setSelected(null); setTimeout(() => setSelected(note.id), 0); } return undefined; }
    if (kind === "leave") {
      if (!(await confirm({ title: "Paylaşımdan ayrıl", message: "Bu not artık listenizde görünmeyecek.", confirmLabel: "Ayrıl" }))) return undefined;
      if (result(await del(`/api/tools/notes/${note.id}/shares/me`), "Paylaşımdan ayrıldınız.")) { setNotes((list) => list.filter((n) => n.id !== note.id)); setSelected(null); }
      return undefined;
    }
    setDialog({ kind, note, extra });
    return undefined;
  };

  const deleteNotebook = async (nb) => {
    if (!(await confirm({ title: "Defteri sil", message: `"${nb.name}" silinsin mi? İçindeki notlar silinmez, bir üst düzeye taşınır.`, danger: true, confirmLabel: "Sil" }))) return;
    if (result(await del(`/api/tools/notes/notebooks/${nb.id}`), "Defter silindi.")) { setDialog(null); if (scope.notebookId === nb.id) setScope({ list: "all", notebookId: null, tag: "" }); notesRes.reload({ quiet: true }); }
  };

  const scopeTitle = scope.notebookId != null ? notebookPath(notebooks, scope.notebookId) : scope.tag ? `#${scope.tag}` : SMART_LISTS.find((l) => l.key === scope.list)?.label;
  const pick = (next) => { setScope(next); setSelected(null); setPicked(null); setPeek(null); setMissing(null); };
  const home = scope.list === "home";
  const solo = selected != null && (home || current?.page_type === "database");
  const editorOf = (note, props = {}) => (note.page_type === "database" ? (
    <DatabasePage key={note.id} note={note} openId={peek} autoFocus={justCreated === note.id} />
  ) : (
    <div className={`np-page${note.full_width ? " is-full" : ""}${note.small_text ? " is-small" : ""}${note.database_id != null ? " is-row" : ""}`}>
      <NoteEditor key={note.id} note={note} notes={notes} notebooks={notebooks} projects={projects} contacts={contacts} tagSuggestions={tags.map(([t]) => t)}
        onSaved={onSaved} onOpenTitle={openTitle} onAction={onAction} go={go} focus={focus} onToggleFocus={() => setFocus((v) => !v)} autoFocus={justCreated === note.id} drawingCount={drawings.get(Number(note.id))?.count || 0} {...props} />
    </div>
  ));
  const pagesContext = {
    notes, notebooks, tick, noteOf, open: openPage, create: createPage, act: onAction,
    openNotebook: (id) => pick({ list: "all", notebookId: Number(id), tag: "" }),
    save: savePatch, saved: onSaved,
    reload: () => notesRes.reload({ quiet: true }),
    notify: (text, undo) => toast(text, { tone: "success", ...(undo ? { timeout: 6000, action: { label: "Geri al", run: undo } } : {}) }),
    fail: (err) => toast(err?.message || "İşlem yapılamadı.", { tone: "error" }),
    gone: (id) => { if (String(peek) === String(id)) setPeek(null); setExtra((map) => { const next = new Map(map); next.delete(String(id)); return next; }); setTrash(null); },
  };
  const notebookMenu = (nb) => [
    { label: "Düzenle…", icon: "pencil", onSelect: () => setDialog({ kind: "notebook", initial: nb }) },
    (tree.find((x) => x.id === nb.id)?.depth || 0) < 2 && { label: "Alt defter ekle…", icon: "folderPlus", onSelect: () => setDialog({ kind: "notebook", initial: { parent_id: nb.id } }) },
    { label: "Yukarı taşı", icon: "up", disabled: !moveNotebook(notebooks, nb.id, -1).length, onSelect: () => orderNotebook(nb, -1) },
    { label: "Aşağı taşı", icon: "downArrow", disabled: !moveNotebook(notebooks, nb.id, 1).length, onSelect: () => orderNotebook(nb, 1) },
  ];

  return (
    <PagesContext.Provider value={pagesContext}>
    <div className={`view view--nt${focus && current ? " is-focus" : ""}${home || solo ? " is-pages" : ""}`}>
      <div className="nt-side nt-side--tree">
        <PageSidebar
          section={scope.list} activeId={selected} notebookId={scope.notebookId} tag={scope.tag} tags={tags} recent={recent} counts={counts} lists={SMART_LISTS} findKey={keyLabel("⌘P")}
          onSection={(key) => pick({ list: key, notebookId: null, tag: "" })} onNotebook={(id) => pick({ list: "all", notebookId: Number(id), tag: "" })} onTag={(t) => pick({ list: "all", notebookId: null, tag: scope.tag === t ? "" : t })}
          onFind={() => setFinding(true)} onMove={movePage} onNewNotebook={() => setDialog({ kind: "notebook", initial: {} })} notebookMenu={notebookMenu}
          onNew={() => create()} onNewDatabase={() => createPage({ page_type: "database" })} onTemplates={() => setDialog({ kind: "templates" })} />
      </div>

      {home && selected == null && <section className="nt-homepane" aria-label="Ana sayfa"><OfflineNote offline={notesRes.offline} savedAt={notesRes.savedAt} /><ErrorNote error={notesRes.error && !notesRes.data ? notesRes.error : null} onRetry={notesRes.reload} /><HomeView recent={recent} loading={notesRes.loading && !notesRes.data} onDaily={openDaily} onTemplates={() => setDialog({ kind: "templates" })} onFind={() => setFinding(true)} onSection={(key) => pick({ list: key, notebookId: null, tag: "" })} findKey={keyLabel("⌘P")} /></section>}

      {!home && !solo && <section className={`nt-listpane${layout === "board" ? " is-board" : ""}`} aria-label="Notlar">
        <div className="nt-listpane__head">
          <div className="nt-listpane__title">{scope.notebookId != null || scope.tag ? <h2>{scopeTitle}</h2> : <MenuButton className="nt-listpick" label="Liste seç" icon={LIST_ICONS[SMART_LISTS.find((l) => l.key === scope.list)?.icon] || "note"} text={scopeTitle} align="start" items={SMART_LISTS.map((l) => ({ label: l.label, icon: LIST_ICONS[l.icon], onClick: () => pick({ list: l.key, notebookId: null, tag: "" }) }))} />}<span className="muted small">{results.length} not</span>{layout !== "board" && results.length > 0 && picked == null && <button type="button" className="nt-link" onClick={() => setPicked(new Set())}>Seç</button>}{scope.list === "trash" && trashCount > 0 && <button type="button" className="btn btn--sm" onClick={emptyTrash}>Boşalt</button>}</div>
          <div className="nt-searchrow"><div className="search-box search-box--full"><Icon name="search" size={14} /><input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={keyLabel("Notlarda ara (⌘F)")} aria-label="Notlarda ara" onKeyDown={(e) => { if (e.key === "Escape") setQuery(""); if (e.key === "Enter" && results[0]) setSelected(results[0].note.id); }} /></div><SearchFilters tags={tags.map(([t]) => t)} notebooks={tree} onAdd={(op) => { setQuery((q) => `${q.trim()} ${op} `.trimStart()); searchRef.current?.focus(); }} /></div>
          <div className="row-gap">
            <select className="select-sm" value={sort} onChange={(e) => { setSort(e.target.value); writeLocal("notes:sort", e.target.value); }} aria-label="Sıralama" disabled={Boolean(query.trim())}>{SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
            <Segmented value={layout} onChange={(v) => { setLayout(v); writeLocal("notes:layout", v); }} size="sm" ariaLabel="Görünüm" options={[{ value: "list", icon: "list", label: "", title: "Liste" }, { value: "grid", icon: "grid", label: "", title: "Izgara" }, { value: "board", icon: "board", label: "", title: "Pano" }]} />
            <ExportButton id="notes" title="Not Defteri" text="" print={false} formats={["pdf", "docx", "md", "xlsx", "csv"]}
              extraItems={[{ label: "Listedekileri Markdown olarak kaydet (eski)", icon: "download", onClick: exportAll }]}
              scopes={[{ value: "view", label: `Listedekiler (${results.length})` }, { value: "all", label: `Tüm notlar (${notes.filter((n) => !n.archived).length})` }]}
              report={({ scope: sc }) => notesReport(sc === "all" ? notes.filter((n) => !n.archived) : results.map((r) => r.note), { title: `Not Defteri — ${sc === "all" ? "Tüm notlar" : scopeTitle}`, filters: query.trim() && sc !== "all" ? [`"${query.trim()}"`] : [], notebookOf: (n) => (n.notebook_id != null ? notebookPath(notebooks, n.notebook_id) : "") })} />
          </div>
        </div>
        {picked != null && <BulkBar count={picked.size} total={results.length} notebooks={notebooks} trash={scope.list === "trash"} onAll={() => setPicked(picked.size === results.length ? new Set() : new Set(results.map((r) => r.note.id)))} onAction={bulk} onClose={() => setPicked(null)} />}
        <OfflineNote offline={notesRes.offline} savedAt={notesRes.savedAt} />
        <ErrorNote error={notesRes.error && !notesRes.data ? notesRes.error : null} onRetry={notesRes.reload} />
        {(notesRes.loading && !notesRes.data) || (scope.list === "trash" && trash == null) ? <Spinner /> : results.length === 0 ? (
          <Empty icon={scope.list === "trash" ? "trash" : "note"} title={query ? "Aramaya uyan not yok" : scope.list === "trash" ? "Çöp kutusu boş" : scope.list === "archived" ? "Arşiv boş" : "Burada not yok"} text={query ? "Tüm kelimeler notta geçmelidir." : scope.list === "trash" ? "Silinen notlar 30 gün burada kalır." : "⌘N ile yeni not oluşturun ya da bir şablon seçin."} />
        ) : layout === "board" && scope.list !== "trash" ? (
          <NoteBoard notes={results.map((r) => r.note)} notebooks={notebooks} activeId={selected} previews={drawings} onOpen={(n) => setSelected(n.id)} onMove={moveTo} onAdd={(id) => create("blank", { notebook_id: id })} />
        ) : (
          <ul className={`nt-items nt-items--${layout === "board" ? "grid" : layout}`}>
            {results.map(({ note: n, snippet }) => {
              const t = taskStats(n);
              return (
                <li key={n.id}>
                  <button type="button" className={`nt-item${String(selected) === String(n.id) ? " is-active" : ""}`} style={n.color ? { "--nt-cover": n.color } : undefined} onClick={() => (picked == null ? setSelected(n.id) : pickNote(n))} aria-pressed={picked == null ? undefined : picked.has(n.id)} draggable={picked == null && (n.access || "owner") === "owner" && !n.deleted_at} onDragStart={(e) => { e.dataTransfer.setData("text/nt-note", String(n.id)); e.dataTransfer.effectAllowed = "move"; }} aria-label={n.title || "Başlıksız not"}>
                    <strong>{picked != null && <span className={`nt-pickbox${picked.has(n.id) ? " is-on" : ""}`}>{picked.has(n.id) && <Icon name="check" size={11} />}</span>}{n.emoji && <span className="nt-item__emoji">{n.emoji}</span>}<Highlighted text={n.title || "Başlıksız not"} query={freeText} />{n.pinned && <Icon name="pin" size={11} />}</strong>
                    <span className="nt-item__body"><Highlighted text={snippet || previewOf(n, layout === "grid" ? 200 : 110)} query={freeText} /></span>
                    <small>
                      {relativeTime(n.updatedAt)}
                      {n.notebook_id != null && ` · ${notebookPath(notebooks, n.notebook_id).split(" › ").pop()}`}
                      {t.total > 0 && ` · ☑ ${t.done}/${t.total}`}
                      {n.remind_at && new Date(n.remind_at) > new Date() && ` · ⏰ ${formatDate(n.remind_at, { day: "numeric", month: "short" })}`}
                      {drawings.has(Number(n.id)) && ` · ✎ ${drawings.get(Number(n.id)).count}`}
                      {n.access && n.access !== "owner" && ` · ${n.owner?.name || "paylaşılan"}`}
                      {n.share_count > 0 && ` · ${n.share_count} kişiyle`}
                      {(n.tags || []).length > 0 && ` · ${n.tags.slice(0, 3).map((x) => `#${x}`).join(" ")}`}
                    </small>
                  </button>
                  {scope.list === "trash" && (
                    <div className="nt-trashacts"><span className="muted small">{formatDate(n.deleted_at, { day: "numeric", month: "short" })} silindi</span><button type="button" className="btn btn--sm" onClick={() => restore(n)}>Geri al</button><button type="button" className="btn btn--sm btn--danger" onClick={() => destroy(n)}>Kalıcı sil</button></div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>}

      {!(home && selected == null) && <section className="nt-editpane">
        {solo && current && !focus && <OfflineNote offline={notesRes.offline} savedAt={notesRes.savedAt} />}
        {current ? editorOf(current) : selected != null && String(missing?.id) === String(selected) ? (
          <Empty icon="note" title="Sayfa açılamadı" text={missing.text} action={<button type="button" className="btn" onClick={() => pick({ list: "home", notebookId: null, tag: "" })}>Ana sayfaya dön</button>} />
        ) : selected != null ? <Spinner /> : (
          <Empty icon="note" title="Bir not seçin" text="Ya da yeni bir not oluşturun." action={<div className="row-gap"><button type="button" className="btn btn--primary" onClick={() => create()}><Icon name="plus" /> Yeni not</button><button type="button" className="btn" onClick={() => setDialog({ kind: "templates" })}>Şablonlar</button></div>} />
        )}
      </section>}

      {peek != null && (
        <div className="np np-peek" role="dialog" aria-label={peeked?.title || "Satır"}>
          <header>
            <button type="button" className="np-tb" onClick={() => openPage(peek)}><Icon name="external" size={13} /> Tam sayfa aç</button>
            <span className="np-grow" />
            <button type="button" className="np-ib" onClick={() => setPeek(null)} aria-label="Paneli kapat" title="Kapat (Esc)"><Icon name="x" size={15} /></button>
          </header>
          <div className="np-peek__body">{peeked ? editorOf(peeked, { embedded: true, focus: false }) : <Spinner />}</div>
        </div>
      )}
      {finding && <QuickFind recent={recent} onClose={() => setFinding(false)} />}
      {dialog?.kind === "saveTemplate" && <SaveTemplateDialog note={dialog.note} onClose={() => setDialog(null)} />}
      {dialog?.kind === "move" && <MoveDialog note={dialog.note} onClose={() => setDialog(null)} onMove={movePage} />}
      {noteExport && <ExportDialog id="note" title={noteExport.note.title || "Not"} formats={["pdf", "docx", "md"]} initialFormat={noteExport.format}
        report={() => noteReport(noteExport.note, { notebook: noteExport.note.notebook_id != null ? notebookPath(notebooks, noteExport.note.notebook_id) : "" })}
        onClose={() => setNoteExport(null)} onDone={exportDone} />}
      {dialog?.kind === "templates" && <TemplateGallery onClose={() => setDialog(null)} onPick={pickTemplate} where={scope.notebookId != null ? scopeTitle : ""} />}
      {dialog?.kind === "notebook" && <NotebookDialog initial={dialog.initial} notebooks={notebooks} onClose={() => setDialog(null)} onDelete={deleteNotebook} onSaved={(item, edited) => { setDialog(null); setNotebooks((list) => (edited ? list.map((nb) => (nb.id === item.id ? { ...nb, ...item } : nb)) : [...list, item])); if (!edited) pick({ list: "all", notebookId: item.id, tag: "" }); }} />}
      {dialog?.kind === "share" && <ShareDialog note={dialog.note} hasChildren={notes.some((n) => String(n.parent_id) === String(dialog.note.id))} onClose={() => setDialog(null)} onSaved={(shares) => { replace({ id: dialog.note.id, share_count: shares.length, shares_children: shares.some((x) => x.include_children) }); setDialog(null); }} />}
      {dialog?.kind === "versions" && <VersionsDialog note={dialog.note} readOnly={dialog.note.access === "viewer"} onClose={() => setDialog(null)} onRestored={(item) => { replace(item); if (dialog.note.deleted_at) { notesRes.reload({ quiet: true }); loadTrash(); } setDialog(null); setSelected(null); setTimeout(() => setSelected(item.id), 0); }} />}
      {dialog?.kind === "task" && <TaskDialog note={dialog.note} selection={dialog.extra || ""} onClose={() => setDialog(null)} onDone={() => setDialog(null)} />}
      {dialog?.kind === "event" && <EventDialog note={dialog.note} onClose={() => setDialog(null)} onDone={() => setDialog(null)} />}
      {dialog?.kind === "links" && <LinksDialog note={dialog.note} projects={projects} contacts={contacts} onClose={() => setDialog(null)} onSave={async (values) => { const n = dialog.note; setDialog(null); await savePatch(n, values, "Bağlantılar kaydedildi."); setSelected(null); setTimeout(() => setSelected(n.id), 0); }} />}
    </div>
    </PagesContext.Provider>
  );
}
