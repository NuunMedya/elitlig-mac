// Veri tabanı sayfası: başlık, açıklama, görünüm sekmeleri ve satırlar.
// Satırlar alt sayfadır; açılınca kabuğun yan panelinde (open(id, { peek: true })) düzenlenir.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DATE_TYPES, GROUPABLE, VIEW_TYPES, applyView, boardProperty, convertProperty, dateProperty, filterReady, groupRows, moveValue, newId, presetFor, toCsv, viewColumns } from "../../../lib/noteDb";
import { isStale } from "../../../lib/pageTree";
import { Btn, Ic, Menu, api, read, saveText, useAsk, write } from "./kit";
import { emitRow, mergeRefs, onRow, onSchema, patchProps, usePages } from "./store";
import { PopButton } from "./Pop";
import { BoardView, CalendarView, GalleryView, ListView, TableView } from "./dbViews";
import { ColumnsPanel, FilterPanel, ImportDialog, PropertyDialog, SortPanel, freshProperty } from "./dbPanels";
import { EmojiButton } from "./emoji";
import PageHeader from "./PageHeader";
import PageFooter from "./PageFooter";

const VIEWS = { table: TableView, board: BoardView, calendar: CalendarView, list: ListView, gallery: GalleryView };
const CHUNK = 500;
const chunks = (list, size = CHUNK) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
const fileName = (title) => `${(title || "tablo").replace(/[\\/:*?"<>|]/g, " ").trim().slice(0, 80) || "tablo"}.csv`;

/**
 * Yazarken 0,8 sn sonra ve alandan çıkınca kaydedilen metin. onSave başarıda true döner;
 * kaydedilemeyen metin ekranda kalır ve sonraki değişiklikte, çıkışta ya da bağlantı gelince yeniden gönderilir.
 */
const sameText = (a, b) => String(a || "").trim() === String(b || "").trim();
function useDraft(value, onSave) {
  const [text, setText] = useState(value || "");
  const state = useRef({ text: value || "", saved: value || "", timer: null, busy: false });
  const save = useRef(onSave);
  save.current = onSave;
  const flush = useCallback(async () => {
    const s = state.current;
    window.clearTimeout(s.timer);
    if (s.busy || s.text === s.saved) return;
    const sent = s.text;
    s.busy = true;
    let ok = false;
    try { ok = sameText(sent, s.saved) || (await save.current(sent)) !== false; } catch { ok = false; }
    s.busy = false;
    if (!ok) return;
    s.saved = sent;
    if (s.text !== sent) flush(); // kayıt sürerken yazılanlar
  }, []);
  // Dışarıdan gelen değer yalnız bekleyen değişiklik yokken alınır; sondaki boşluk farkı yazıyı bozmaz.
  useEffect(() => { const s = state.current; if (!s.busy && s.text === s.saved && !sameText(value, s.text)) { s.text = value || ""; s.saved = s.text; setText(s.text); } }, [value]);
  useEffect(() => { window.addEventListener("online", flush); return () => { window.removeEventListener("online", flush); flush(); }; }, [flush]);
  return [text, (next) => { state.current.text = next; setText(next); window.clearTimeout(state.current.timer); state.current.timer = window.setTimeout(flush, 800); }, flush];
}

export default function DatabasePage({ note, openId = null, autoFocus = false }) {
  const pages = usePages();
  const ask = useAsk();
  const readOnly = note.access === "viewer" || Boolean(note.deleted_at);
  const owner = (note.access || "owner") === "owner";
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [viewId, setViewIdState] = useState(() => read(`elitlig:notes-db-view:${note.id}`, null));
  const [local, setLocal] = useState({}); // görüntüleyicinin kendi görünüm değişiklikleri
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [fresh, setFresh] = useState(() => new Set());
  const [focusRow, setFocusRow] = useState(null);
  const [editing, setEditing] = useState(null);
  const [importing, setImporting] = useState(false);
  const [renaming, setRenaming] = useState(null);
  const [saving, setSaving] = useState(0);
  const cfg = useRef({ properties: [], views: [], rev: 1, dirty: false });
  const chain = useRef(Promise.resolve());
  const timer = useRef(null);
  const alive = useRef(true);
  const [title, setTitle, flushTitle] = useDraft(note.title, (t) => pages.save(note, { title: t.trim() }));
  const [body, setBody, flushBody] = useDraft(note.body, (b) => pages.save(note, { body: b }));
  const titleRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const d = await api.database(note.id);
      if (!alive.current) return;
      if (cfg.current.dirty) return; // kaydedilmemiş yapı varken üzerine yazılmaz
      cfg.current = { properties: d.properties, views: d.views, rev: d.rev, dirty: false };
      setData(d);
      setError(null);
    } catch (e) { if (alive.current) setError(e); }
  }, [note.id]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false; window.clearTimeout(timer.current); if (cfg.current.dirty) send().catch(() => {}); }; }, [load]);
  useEffect(() => { if (autoFocus) titleRef.current?.select(); }, [autoFocus]);
  // Pencereye dönülünce başkalarının değişiklikleri alınır.
  useEffect(() => {
    let last = Date.now();
    const onFocus = () => { if (Date.now() - last > 15000) { last = Date.now(); load(); } };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);
  // Yan panelde değişen satır.
  useEffect(() => onRow(({ patch, ...item }, refs) => setData((d) => (d && d.rows.some((r) => r.id === Number(item.id) && !isStale(r, item)) ? { ...d, refs: mergeRefs(d.refs, refs), rows: item.deleted ? d.rows.filter((r) => r.id !== Number(item.id)) : d.rows.map((r) => (r.id === Number(item.id) ? { ...r, ...item, ...(patch ? { props: patchProps(r.props, patch) } : {}) } : r)) } : d))), []);

  /* ------------------------------ yapı kaydı ------------------------------ */

  // Yapı istekleri sırayla gider; aradaki değişiklikler tek istekte birleşir.
  const send = () => {
    window.clearTimeout(timer.current);
    chain.current = chain.current.then(async () => {
      if (!cfg.current.dirty) return;
      cfg.current.dirty = false;
      const { properties, views, rev } = cfg.current;
      try {
        const r = await api.updateDatabase(note.id, { properties, views, base_rev: rev });
        cfg.current.rev = r.rev;
      } catch (e) { cfg.current.dirty = false; pages.fail(e); await load(); throw e; }
    });
    const result = chain.current;
    chain.current = chain.current.catch(() => {});
    return result;
  };
  const commit = (next, { now = false } = {}) => {
    Object.assign(cfg.current, next, { dirty: true });
    setData((d) => ({ ...d, ...next }));
    window.clearTimeout(timer.current);
    if (now) return send();
    timer.current = window.setTimeout(() => send().catch(() => {}), 500);
    return Promise.resolve();
  };
  const settled = () => (cfg.current.dirty ? send() : chain.current);
  // Satırlara dokunulmaz: o anda kaydedilen hücre eski değerine dönmesin.
  useEffect(() => onSchema((id) => {
    if (id !== Number(note.id)) return;
    chain.current = chain.current.then(async () => {
      const d = await api.database(note.id);
      if (!alive.current || cfg.current.dirty) return;
      cfg.current = { properties: d.properties, views: d.views, rev: d.rev, dirty: false };
      setData((old) => (old ? { ...old, properties: d.properties, views: d.views, rev: d.rev } : d));
    }).catch(() => {});
  }), [note.id]);

  const canEdit = !readOnly && data != null;
  const views = useMemo(() => (data?.views || []).map((v) => ({ ...v, ...(local[v.id] || {}) })), [data, local]);
  const view = views.find((v) => v.id === viewId) || views[0];
  const setViewId = (id) => { setViewIdState(id); write(`elitlig:notes-db-view:${note.id}`, id); setFresh(new Set()); setFocusRow(null); };
  const setView = (patch, id = view.id) => {
    if (!canEdit) { setLocal((l) => ({ ...l, [id]: { ...(l[id] || {}), ...patch } })); return; }
    commit({ views: cfg.current.views.map((v) => (v.id === id ? { ...v, ...patch } : v)) });
  };
  const { properties = [], refs = {} } = data || {};
  const allRows = useMemo(() => data?.rows || [], [data]);
  const rows = useMemo(() => {
    if (!view) return [];
    const list = applyView(allRows, view, properties, refs, { query });
    const have = new Set(list.map((r) => r.id));
    return [...list, ...allRows.filter((r) => fresh.has(r.id) && !have.has(r.id))];
  }, [allRows, view, properties, refs, query, fresh]);
  const columns = useMemo(() => viewColumns(view, properties).filter((p) => !p.hidden), [view, properties]);
  const groupBy = view?.type === "table" || view?.type === "list" ? properties.find((p) => p.id === view.group && GROUPABLE.includes(p.type)) : null;
  const groups = useMemo(() => (groupBy ? groupRows(rows, groupBy, refs, { showEmpty: false }) : null), [groupBy, rows, refs]);

  /* -------------------------------- satırlar -------------------------------- */

  const patchRow = (id, fn) => setData((d) => (d ? { ...d, rows: d.rows.map((r) => (r.id === id ? fn(r) : r)) } : d));
  const track = async (fn) => { setSaving((n) => n + 1); try { return await fn(); } finally { if (alive.current) setSaving((n) => n - 1); } };
  const saveCell = (row, property, value, picked) => track(async () => {
    const before = row.props?.[property.id] ?? null;
    // Tablo ve yanda açık duran sayfa aynı olayla güncellenir.
    const put = (v, refs) => emitRow({ id: row.id, patch: { [property.id]: v ?? null } }, refs);
    put(value, picked ? { [property.type === "team" ? "teams" : "people"]: { [picked.id]: { name: picked.name, logo: picked.logo } } } : undefined);
    try {
      await settled();
      const r = await api.updateProps(row.id, { [property.id]: value });
      emitRow({ id: row.id, updatedAt: r.item?.updatedAt || new Date().toISOString() }, r.refs);
    } catch (e) { put(before); pages.fail(e); }
  });
  const saveTitle = (row, text) => track(async () => {
    patchRow(row.id, (r) => ({ ...r, title: text }));
    try {
      const { item } = await api.updateNote(row.id, { title: text });
      if (item) { patchRow(row.id, (r) => (isStale(r, item) ? r : { ...r, title: item.title || "", version: item.version, updatedAt: item.updatedAt })); pages.saved?.(item, row.title); }
    } catch (e) { patchRow(row.id, (r) => ({ ...r, title: row.title })); pages.fail(e); }
  });
  const addRow = ({ title: name = "", props = {}, group, property, focus = false, open = false } = {}) => track(async () => {
    const by = property || groupBy;
    const extra = group && by ? { [by.id]: moveValue({ props: {} }, by, "", group) } : {};
    const preset = Object.fromEntries(Object.entries(presetFor(view, properties, { ...extra, ...props })).filter(([, v]) => v != null));
    try {
      await settled();
      const r = await api.addRows(note.id, { title: name, props: preset });
      setData((d) => ({ ...d, rows: [...d.rows, r.item], refs: mergeRefs(d.refs, r.refs) }));
      setFresh((s) => new Set(s).add(r.item.id));
      if (focus) setFocusRow(r.item.id);
      if (open) pages.open(r.item.id, { peek: true });
    } catch (e) { pages.fail(e); }
  });
  const trashRow = async (list) => {
    const ids = list.map((r) => r.id);
    try {
      for (const part of chunks(ids, 200)) await api.trashMany(part); // eslint-disable-line no-await-in-loop
      setData((d) => ({ ...d, rows: d.rows.filter((r) => !ids.includes(r.id)) }));
      ids.forEach((id) => pages.gone?.(id));
      pages.notify(ids.length === 1 ? "Satır çöp kutusuna taşındı." : `${ids.length} satır çöp kutusuna taşındı.`, owner ? async () => { for (const part of chunks(ids, 200)) await api.restoreMany(part); await load(); } : undefined); // eslint-disable-line no-await-in-loop
    } catch (e) { pages.fail(e); load(); }
  };
  const duplicateRow = async (row) => { try { await settled(); if (owner) await api.duplicate(row.id); else await api.addRows(note.id, { title: `${row.title || "Adsız"} (kopya)`.slice(0, 200), emoji: row.emoji, props: row.props }); await load(); } catch (e) { pages.fail(e); } };

  /* -------------------------------- sütunlar -------------------------------- */

  const createOption = async (property, { name, color }) => {
    const current = cfg.current.properties.find((p) => p.id === property.id);
    if (!current) return null;
    const option = { id: newId("o", current.options.map((o) => o.id)), name, color };
    try { await commit({ properties: cfg.current.properties.map((p) => (p.id === property.id ? { ...p, options: [...p.options, option] } : p)) }, { now: true }); return option; } catch { return null; }
  };
  const addProperty = (type) => { const p = freshProperty(type, cfg.current.properties); commit({ properties: [...cfg.current.properties, p] }, { now: true }).catch(() => {}); setEditing(p.id); };
  const saveProperty = async (next) => {
    const before = cfg.current.properties.find((p) => p.id === next.id);
    setEditing(null);
    if (!before) return;
    let final = next;
    let values = new Map();
    if (before.type !== next.type) {
      const seed = { ...before, ...(before.options ? { options: next.options || before.options } : {}) };
      const out = convertProperty(seed, next.type, allRows, refs);
      const options = out.property.options ? [...(next.options || []), ...out.property.options.filter((o) => !(next.options || []).some((x) => x.id === o.id))] : undefined;
      final = { ...next, ...(options ? { options } : {}) };
      values = new Map([...out.values].filter(([, v]) => v != null));
    }
    try {
      await commit({ properties: cfg.current.properties.map((p) => (p.id === final.id ? final : p)) }, { now: true });
      if (before.type !== next.type) {
        for (const part of chunks([...values])) await api.updateRows(note.id, part.map(([id, v]) => ({ id, props: { [final.id]: v } }))); // eslint-disable-line no-await-in-loop
        await load();
      }
    } catch { /* ileti gösterildi */ }
  };
  const removeProperty = async (p) => {
    const at = cfg.current.properties.findIndex((x) => x.id === p.id);
    const keep = { properties: cfg.current.properties, views: cfg.current.views };
    setEditing(null);
    try {
      await commit({ properties: keep.properties.filter((x) => x.id !== p.id) }, { now: true });
      await load();
      // Değerler satırlarda durur; sütun geri eklenince aynen görünür.
      pages.notify(`"${p.name}" sütunu silindi.`, async () => { const props = [...cfg.current.properties]; props.splice(at, 0, p); await commit({ properties: props, views: keep.views }, { now: true }); await load(); });
    } catch { /* ileti gösterildi */ }
  };

  /* ------------------------------- görünümler ------------------------------- */

  const addView = (type) => {
    const label = VIEW_TYPES.find((v) => v.key === type).label;
    const v = { id: newId("v", cfg.current.views.map((x) => x.id)), name: label, type, filters: [], sorts: [], match: "all", ...(type === "board" ? { group: boardProperty({}, properties)?.id || null } : {}), ...(type === "calendar" ? { date: dateProperty({}, properties)?.id || null } : {}) };
    commit({ views: [...cfg.current.views, v] }, { now: true }).catch(() => {});
    setViewId(v.id);
  };
  const viewMenu = (v, i) => [
    { label: "Yeniden adlandır", icon: "pencil", onSelect: () => setRenaming(v.id) },
    { label: "Çoğalt", icon: "copy", onSelect: () => { const copy = { ...v, id: newId("v"), name: `${v.name} kopyası`.slice(0, 60) }; commit({ views: [...cfg.current.views, copy] }); setViewId(copy.id); } },
    { label: "Sola taşı", icon: "leftArrow", disabled: i === 0, onSelect: () => { const list = [...cfg.current.views]; const [x] = list.splice(i, 1); list.splice(i - 1, 0, x); commit({ views: list }); } },
    { heading: "Görünüm türü" },
    ...VIEW_TYPES.map((t) => ({ label: t.label, icon: t.icon, checked: v.type === t.key, onSelect: () => setView({ type: t.key }, v.id) })),
    "-",
    { label: "Görünümü sil", icon: "trash", danger: true, disabled: views.length < 2, onSelect: async () => { if (await ask(`"${v.name}" görünümü silinsin mi? Satırlar silinmez.`)) { commit({ views: cfg.current.views.filter((x) => x.id !== v.id) }); setViewId(views.find((x) => x.id !== v.id).id); } } },
  ];
  const filters = (view?.filters || []).filter(filterReady).length;
  const sorts = (view?.sorts || []).length;
  const setBy = view?.type === "calendar" ? { key: "date", label: "Tarih sütunu", types: DATE_TYPES, value: dateProperty(view, properties)?.id } : { key: "group", label: view?.type === "board" ? "Pano sütunları" : "Grupla", types: GROUPABLE, value: view?.type === "board" ? boardProperty(view, properties)?.id : view?.group };
  const byItems = properties.filter((p) => setBy.types.includes(p.type)).map((p) => ({ label: p.name, key: p.id, checked: setBy.value === p.id, onSelect: () => setView({ [setBy.key]: p.id }) }));

  const importCsv = async (result, progress) => {
    await commit({ properties: result.properties }, { now: true });
    let done = 0;
    for (const part of chunks(result.rows)) { await api.addRows(note.id, { rows: part }); done += part.length; progress(done); } // eslint-disable-line no-await-in-loop
    setImporting(false);
    await load();
    pages.notify(`${done} satır eklendi.`);
  };
  const exportCsv = () => saveText(fileName(note.title), toCsv(rows, columns, refs), "text/csv;charset=utf-8");

  const d = { view, rows, groups, columns, properties, refs, canEdit, databaseId: note.id, openId, focusRow, saveCell, saveTitle, addRow, trashRow, duplicateRow, createOption, setView, addProperty, removeProperty, editProperty: setEditing, openRow: (row) => pages.open(row.id, { peek: true, row }) };
  const View = VIEWS[view?.type] || TableView;
  const menu = [
    canEdit && { label: "CSV içe aktar…", icon: "upload", onSelect: () => setImporting(true) },
    data && { label: "CSV olarak indir", icon: "download", hint: "Bu görünümdeki satır ve sütunlar", onSelect: exportCsv },
    "-",
    owner && !note.deleted_at && { label: note.share_count ? `Paylaşım (${note.share_count} kişi)` : "Paylaş…", icon: "share", onSelect: () => pages.act("share", note) },
    owner && !note.deleted_at && { label: note.pinned ? "Sık kullanılanlardan çıkar" : "Sık kullanılanlara ekle", icon: "star", onSelect: () => pages.save(note, { pinned: !note.pinned }) },
    { label: "Sürüm geçmişi", icon: "history", onSelect: () => pages.act("versions", note) },
    { label: "Şablon olarak kaydet…", icon: "template", onSelect: () => pages.act("saveTemplate", note) },
    owner && !note.deleted_at && { label: "Çoğalt", icon: "copy", onSelect: () => pages.act("duplicate", note) },
    owner && !note.deleted_at && "-",
    owner && !note.deleted_at && { label: note.archived ? "Arşivden çıkar" : "Arşivle", icon: "archive", onSelect: () => pages.act("archive", note) },
    owner && !note.deleted_at && { label: "Çöp kutusuna taşı", icon: "trash", danger: true, onSelect: () => pages.act("trash", note) },
    !owner && !note.inherited && { label: "Paylaşımdan ayrıl", icon: "leave", danger: true, onSelect: () => pages.act("leave", note) },
  ];

  return (
    <article className="np np-db" aria-label={`${note.title || "Adsız"} veri tabanı`}>
      {note.deleted_at && <div className="np-banner"><Ic n="trash" /> Bu veri tabanı çöp kutusunda.<Btn small primary onClick={() => pages.act("restore", note)}>Geri al</Btn></div>}
      {!owner && !note.deleted_at && <div className="np-banner np-banner--info"><Ic n="users" /> {note.owner?.name || "Sahibi"} paylaştı · {readOnly ? "yalnız görüntüleyebilirsiniz" : "düzenleyebilirsiniz"}.</div>}
      <PageHeader slot="top" note={note} readOnly={readOnly} owner={owner} />
      <header className="np-db__head">
        <EmojiButton value={note.emoji} disabled={readOnly} onChange={(emoji) => pages.save(note, { emoji })} />
        <input ref={titleRef} className="np-title" value={title} readOnly={readOnly} maxLength={200} placeholder="Adsız veri tabanı" aria-label="Başlık" onChange={(e) => setTitle(e.target.value)} onBlur={flushTitle} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
        <span className="np-saved" role="status">{saving > 0 ? "Kaydediliyor…" : ""}</span>
        <Menu label="Veri tabanı işlemleri" items={menu} />
      </header>
      {(!readOnly || body) && <textarea className="np-desc" rows={Math.min(8, Math.max(1, body.split("\n").length))} value={body} readOnly={readOnly} placeholder="Açıklama ekleyin…" aria-label="Açıklama" onChange={(e) => setBody(e.target.value)} onBlur={flushBody} />}
      {error && !data ? <div className="np-empty"><Ic n="database" /><strong>Tablo yüklenemedi</strong><p>{error.message}</p><Btn small onClick={load}>Yeniden dene</Btn></div> : !data ? <div className="np-skel" aria-label="Yükleniyor">{[1, 2, 3, 4, 5].map((i) => <span key={i} />)}</div> : (
        <>
          <div className="np-viewbar">
            <div className="np-tabs" role="tablist" aria-label="Görünümler">
              {views.map((v, i) => {
                const active = v.id === view.id;
                if (renaming === v.id) return <input key={v.id} className="np-input np-input--sm np-tabs__name" defaultValue={v.name} autoFocus maxLength={60} aria-label="Görünüm adı" onFocus={(e) => e.currentTarget.select()} onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== v.name) setView({ name }, v.id); setRenaming(null); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.stopPropagation(); setRenaming(null); } }} />;
                return <span key={v.id} className={`np-tab${active ? " is-active" : ""}`}><button type="button" role="tab" aria-selected={active} onClick={() => setViewId(v.id)} onDoubleClick={() => canEdit && setRenaming(v.id)}><Ic n={VIEW_TYPES.find((t) => t.key === v.type)?.icon} /> {v.name}</button>{active && canEdit && <Menu label={`${v.name} görünümü`} icon="down" align="start" items={viewMenu(v, i)} />}</span>;
              })}
              {canEdit && <Menu label="Görünüm ekle" icon="plus" align="start" items={[{ heading: "Yeni görünüm" }, ...VIEW_TYPES.map((t) => ({ label: t.label, icon: t.icon, onSelect: () => addView(t.key) }))]} />}
            </div>
            <div className="np-tools">
              {searching || query ? <label className="np-dbsearch"><Ic n="search" /><input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tabloda ara…" aria-label="Tabloda ara" onBlur={() => !query && setSearching(false)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setQuery(""); setSearching(false); } }} /></label> : <button type="button" className="np-tb" onClick={() => setSearching(true)} aria-label="Tabloda ara" title="Tabloda ara"><Ic n="search" /></button>}
              <PopButton label="Süzgeç" className={`np-tb${filters ? " is-on" : ""}`} button={<><Ic n="filter" /> <span>Süzgeç</span>{filters > 0 && <b>{filters}</b>}</>} width={380}>{() => <FilterPanel view={view} properties={properties} refs={refs} onChange={setView} />}</PopButton>
              <PopButton label="Sıralama" className={`np-tb${sorts ? " is-on" : ""}`} button={<><Ic n="sort" /> <span>Sırala</span>{sorts > 0 && <b>{sorts}</b>}</>} width={340}>{() => <SortPanel view={view} properties={properties} onChange={setView} />}</PopButton>
              {view.type !== "gallery" && <Menu label={setBy.label} icon={view.type === "calendar" ? "calendar" : "board"} text={setBy.label} className={`np-tb np-tb--menu${setBy.value ? " is-on" : ""}`} items={[...byItems, !byItems.length && { label: "Uygun sütun yok", disabled: true }, setBy.value && !["board", "calendar"].includes(view.type) && "-", setBy.value && !["board", "calendar"].includes(view.type) && { label: "Gruplamayı kaldır", icon: "x", onSelect: () => setView({ group: null }) }]} />}
              <PopButton label="Sütunlar" className="np-tb" button={<><Ic n="sliders" /> <span>Sütunlar</span></>} width={320}>{(close) => <ColumnsPanel view={view} properties={properties} canEdit={canEdit} onView={setView} onEdit={(id) => { close(); setEditing(id); }} onAdd={(t) => { close(); addProperty(t); }} />}</PopButton>
              {canEdit && <Btn primary small onClick={() => addRow(view.type === "table" ? { focus: true } : { open: true })}><Ic n="plus" /> Yeni</Btn>}
            </div>
          </div>
          {rows.length === 0 && allRows.length > 0 && <div className="np-empty np-empty--slim"><strong>Bu görünüme uyan satır yok</strong><p>{allRows.length} satır süzgeç ya da arama nedeniyle gizli.</p><Btn small onClick={() => { setQuery(""); setSearching(false); if (filters) setView({ filters: [] }); }}>Süzgeci temizle</Btn></div>}
          {(rows.length > 0 || allRows.length === 0) && <div className={`np-view np-view--${view.type}`}><View key={view.id + view.type} d={d} /></div>}
          <p className="np-count">{rows.length === allRows.length ? `${rows.length} satır` : `${allRows.length} satırdan ${rows.length} tanesi`}</p>
        </>
      )}
      <PageFooter note={note} readOnly={readOnly} owner={owner} />
      {editing && data && properties.some((p) => p.id === editing) && <PropertyDialog key={editing} property={properties.find((p) => p.id === editing)} onClose={() => setEditing(null)} onSave={saveProperty} onDelete={removeProperty} />}
      {importing && <ImportDialog properties={properties} onClose={() => setImporting(false)} onImport={importCsv} />}
    </article>
  );
}
