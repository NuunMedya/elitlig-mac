// Not Defteri kenar çubuğu: hızlı bul, ana sayfa, sık kullanılanlar, son açılanlar,
// defterler ve altlarındaki sayfa ağacı, paylaşılanlar, listeler ve çöp.
import React, { useEffect, useMemo, useState } from "react";
import { ancestorIds, dropPlan, pageTree } from "../../../lib/pageTree";
import { Ic, Menu, read, write } from "./kit";
import { usePages } from "./store";

const OPEN_KEY = "elitlig:notes-tree-open";
const label = (n) => n.title || "Başlıksız";
const icon = (n) => n.emoji || <Ic n={n.page_type === "database" ? "database" : "page"} />;

export default function PageSidebar({ section, activeId, notebookId, tag, tags = [], recent = [], counts = {}, lists = [], onSection, onNotebook, onTag, onFind, onMove, onNewNotebook, notebookMenu, onNew, onNewDatabase, onTemplates, onClose, findKey = "Ctrl+P" }) {
  const pages = usePages();
  const { notes, notebooks } = pages;
  const [open, setOpen] = useState(() => new Set(read(OPEN_KEY, []) || []));
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null); // { key, zone }
  const tree = useMemo(() => pageTree(notes, notebooks), [notes, notebooks]);
  const favorites = useMemo(() => notes.filter((n) => n.pinned && !n.archived && !n.deleted_at), [notes]);
  const save = (next) => { setOpen(next); write(OPEN_KEY, [...next].slice(-400)); };
  const toggle = (key) => { const next = new Set(open); if (next.has(key)) next.delete(key); else next.add(key); save(next); };
  // Açılan sayfanın dalı görünür olur.
  const activeLoaded = Boolean(activeId) && notes.some((n) => Number(n.id) === Number(activeId));
  useEffect(() => {
    if (activeId == null) return;
    const note = notes.find((n) => Number(n.id) === Number(activeId));
    if (!note) return;
    const need = [...ancestorIds(notes, activeId), ...(note.notebook_id != null ? [`nb${note.notebook_id}`] : [])].filter((k) => !open.has(k));
    if (need.length) save(new Set([...open, ...need]));
  }, [activeId, activeLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoneOf = (e) => { const r = e.currentTarget.getBoundingClientRect(); const y = (e.clientY - r.top) / r.height; return y < 0.28 ? "before" : y > 0.72 ? "after" : "inside"; };
  const drop = (target, zone) => { const plan = drag && dropPlan(notes, drag, target, zone); setDrag(null); setOver(null); if (plan) onMove(drag, plan); };
  const dropProps = (key, target, zoned) => ({
    onDragOver: (e) => { if (!drag) return; const zone = zoned ? zoneOf(e) : "inside"; if (!dropPlan(notes, drag, target, zone)) { setOver(null); return; } e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (over?.key !== key || over.zone !== zone) setOver({ key, zone }); },
    onDragLeave: () => setOver((o) => (o?.key === key ? null : o)),
    onDrop: (e) => { e.preventDefault(); drop(target, zoned ? zoneOf(e) : "inside"); },
  });

  // Klavyeyle taşıma: Alt+↑/↓ sırala, menüden "Taşı…".
  const step = (node, siblings, dir) => { const i = siblings.indexOf(node); const other = siblings[i + dir]; if (!other) return; const plan = dropPlan(notes, node.note.id, { note: other.note }, dir < 0 ? "before" : "after"); if (plan) onMove(node.note.id, plan); };

  const Row = (node, depth, siblings, shared = false) => {
    const n = node.note;
    const id = Number(n.id);
    const isOpen = open.has(id);
    const own = (n.access || "owner") === "owner";
    const canAdd = n.page_type !== "database" && (own || (n.access === "editor" && n.inherited));
    return (
      <li key={n.id} role="treeitem" aria-expanded={node.children.length ? isOpen : undefined} aria-selected={Number(activeId) === id}>
        <div className={`np-row${Number(activeId) === id ? " is-active" : ""}${over?.key === id ? ` is-${over.zone}` : ""}${Number(drag) === id ? " is-dragging" : ""}`} style={{ "--d": depth }} draggable={own && !shared} onDragStart={(e) => { e.stopPropagation(); setDrag(id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/nt-note", String(id)); }} onDragEnd={() => { setDrag(null); setOver(null); }} {...dropProps(id, { note: n }, true)}>
          <button type="button" className={`np-row__tog${node.children.length ? "" : " is-leaf"}`} onClick={() => toggle(id)} tabIndex={-1} aria-label={isOpen ? "Daralt" : "Genişlet"} disabled={!node.children.length}><Ic n={isOpen && node.children.length ? "down" : "right"} /></button>
          <button type="button" className="np-row__main" onClick={() => { pages.open(n.id); onClose?.(); }} title={label(n)} onKeyDown={(e) => {
            if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); e.stopPropagation(); step(node, siblings, e.key === "ArrowUp" ? -1 : 1); return; }
            if (e.key === "ArrowRight" && node.children.length && !isOpen) { e.preventDefault(); toggle(id); }
            if (e.key === "ArrowLeft" && isOpen) { e.preventDefault(); toggle(id); }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); const all = [...e.currentTarget.closest(".np-side").querySelectorAll(".np-row__main")]; all[all.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1)]?.focus(); }
          }}><span className="np-row__icon">{icon(n)}</span><span>{label(n)}</span></button>
          <span className="np-row__acts">
            <Menu label={`${label(n)} işlemleri`} items={[
              own && { label: n.pinned ? "Sık kullanılanlardan çıkar" : "Sık kullanılanlara ekle", icon: n.pinned ? "starOff" : "star", onSelect: () => pages.save(n, { pinned: !n.pinned }) },
              own && { label: "Taşı…", icon: "folder", onSelect: () => pages.act("move", n) },
              own && { label: "Çoğalt", icon: "copy", onSelect: () => pages.act("duplicate", n) },
              own && { label: "Paylaş…", icon: "share", onSelect: () => pages.act("share", n) },
              { label: "Şablon olarak kaydet…", icon: "template", onSelect: () => pages.act("saveTemplate", n) },
              own && "-",
              own && { label: "Çöp kutusuna taşı", icon: "trash", danger: true, onSelect: () => pages.act("trash", n) },
              !own && !n.inherited && { label: "Paylaşımdan ayrıl", icon: "leave", danger: true, onSelect: () => pages.act("leave", n) },
            ]} />
            {canAdd && <button type="button" className="np-ib" onClick={() => { if (!isOpen) toggle(id); pages.create({ parent_id: n.id }); }} aria-label={`${label(n)} altına sayfa ekle`} title="Alt sayfa ekle"><Ic n="plus" /></button>}
          </span>
        </div>
        {isOpen && node.children.length > 0 && <ul role="group">{node.children.map((c) => Row(c, depth + 1, node.children, shared))}</ul>}
      </li>
    );
  };
  const nav = (key, text, n, count) => <button key={key} type="button" className={`np-nav${section === key && activeId == null && notebookId == null && !tag ? " is-active" : ""}`} aria-current={section === key && activeId == null ? "page" : undefined} onClick={() => { onSection(key); onClose?.(); }}><Ic n={n} /><span>{text}</span>{count > 0 && <b>{count}</b>}</button>;
  const Group = (key, text, body, action) => {
    const closed = open.has(`x${key}`);
    return <section className="np-group" key={key}><header><button type="button" onClick={() => toggle(`x${key}`)} aria-expanded={!closed}>{text}<Ic n={closed ? "right" : "down"} /></button>{action}</header>{!closed && body}</section>;
  };
  const mini = (n) => <li key={n.id}><div className={`np-row${Number(activeId) === Number(n.id) ? " is-active" : ""}`} style={{ "--d": 0 }}><button type="button" className="np-row__main" onClick={() => { pages.open(n.id); onClose?.(); }} title={label(n)}><span className="np-row__icon">{icon(n)}</span><span>{label(n)}</span></button></div></li>;

  return (
    <aside className="np np-side" aria-label="Sayfalar">
      <div className="np-side__top">
        <button type="button" className="np-find" onClick={onFind}><Ic n="search" /><span>Hızlı bul</span><kbd>{findKey}</kbd></button>
        <Menu label="Yeni ekle" icon="plus" className="np-ib np-ib--tone" items={[{ label: "Boş sayfa", icon: "page", onSelect: onNew }, { label: "Veri tabanı", icon: "database", onSelect: onNewDatabase }, { label: "Şablondan…", icon: "template", onSelect: onTemplates }, "-", { label: "Yeni defter…", icon: "folderPlus", onSelect: onNewNotebook }]} />
        {onClose && <button type="button" className="np-ib" onClick={onClose} aria-label="Sayfaları kapat"><Ic n="x" /></button>}
      </div>
      <nav className="np-navs" aria-label="Bölümler">{nav("home", "Ana sayfa", "home")}{lists.filter((l) => ["all", "tasks"].includes(l.key)).map((l) => nav(l.key, l.label, l.key === "all" ? "list" : "task", counts[l.key]))}</nav>
      {favorites.length > 0 && Group("fav", "Sık kullanılanlar", <ul>{favorites.map(mini)}</ul>)}
      {recent.length > 0 && Group("rec", "Son açılanlar", <ul>{recent.slice(0, 5).map(mini)}</ul>)}
      {Group("pages", "Defterler", (
        <div role="tree" aria-label="Sayfa ağacı">
          {tree.areas.map(({ notebook: nb, depth, pages: list }) => {
            const key = `nb${nb.id}`;
            const isOpen = open.has(key);
            return (
              <div key={key} className="np-area" style={nb.color ? { "--nb": nb.color } : undefined}>
                <div className={`np-row np-row--area${notebookId === nb.id && activeId == null ? " is-active" : ""}${over?.key === key ? " is-inside" : ""}`} style={{ "--d": depth }} {...dropProps(key, { notebook: nb.id })}>
                  <button type="button" className="np-row__tog" onClick={() => toggle(key)} aria-label={isOpen ? `${nb.name} defterini daralt` : `${nb.name} defterini genişlet`} aria-expanded={isOpen}><Ic n={isOpen ? "down" : "right"} /></button>
                  <button type="button" className="np-row__main" onClick={() => { onNotebook(nb.id); onClose?.(); }} title={nb.name}><span className="np-row__icon">{nb.emoji || <Ic n="folder" />}</span><span>{nb.name}</span></button>
                  <span className="np-row__acts"><Menu label={`${nb.name} defteri işlemleri`} items={notebookMenu(nb)} /><button type="button" className="np-ib" onClick={() => { if (!isOpen) toggle(key); pages.create({ notebook_id: nb.id }); }} aria-label={`${nb.name} defterine sayfa ekle`} title="Sayfa ekle"><Ic n="plus" /></button></span>
                </div>
                {isOpen && (list.length ? <ul role="group">{list.map((node) => Row(node, depth + 1, list))}</ul> : <p className="np-row__none" style={{ "--d": depth + 1 }}>Boş defter</p>)}
              </div>
            );
          })}
          {tree.areas.length > 0 && (tree.loose.length > 0 || drag) && <div className={`np-row np-row--loose${over?.key === "loose" ? " is-inside" : ""}`} {...dropProps("loose", { notebook: null })}><span>Defterde olmayanlar</span></div>}
          <ul role="group">{tree.loose.map((node) => Row(node, 0, tree.loose))}</ul>
          {!tree.areas.length && !tree.loose.length && <p className="np-row__none">Henüz sayfa yok.</p>}
        </div>
      ), <button type="button" className="np-ib" onClick={onNewNotebook} aria-label="Yeni defter" title="Yeni defter"><Ic n="folderPlus" /></button>)}
      {tree.shared.length > 0 && Group("shared", "Paylaşılanlar", <ul role="tree" aria-label="Paylaşılan sayfalar">{tree.shared.map((node) => Row(node, 0, tree.shared, true))}</ul>)}
      {tags.length > 0 && Group("tags", "Etiketler", <div className="np-tags">{tags.slice(0, 30).map(([t, n]) => <button key={t} type="button" className={tag === t ? "is-on" : ""} aria-pressed={tag === t} onClick={() => { onTag(tag === t ? "" : t); onClose?.(); }}>#{t} <small>{n}</small></button>)}</div>)}
      <nav className="np-navs np-navs--foot" aria-label="Arşiv ve çöp">{nav("archived", "Arşiv", "archive", counts.archived)}{nav("trash", "Çöp kutusu", "trash", counts.trash)}</nav>
    </aside>
  );
}
