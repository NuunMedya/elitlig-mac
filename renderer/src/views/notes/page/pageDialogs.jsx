// Hızlı bul, şablon galerisi, şablon olarak kaydet ve "Taşı…" pencereleri.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { searchNotes } from "../../../lib/noteCore";
import { GALLERY, coverStyle, templateTree } from "../../../lib/pageTemplates";
import { descendantIdsOf, dropPlan, pageTree } from "../../../lib/pageTree";
import { Btn, Dialog, Ic, LAYER, api, useAsk } from "./kit";
import { usePages } from "./store";

const label = (n) => n.title || "Başlıksız";
const icon = (n) => n.emoji || <Ic n={n.page_type === "database" ? "database" : "page"} />;

export function QuickFind({ recent = [], onClose }) {
  const pages = usePages();
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState({ q: "", items: [] });
  const [busy, setBusy] = useState(false);
  const [at, setAt] = useState(0);
  const listRef = useRef(null);
  const text = q.trim();
  // Eldeki notlar hemen, veri tabanı satırları sunucudan gelir (bağlantı yoksa yalnız eldekiler).
  const local = useMemo(() => (text ? searchNotes(pages.notes.filter((n) => !n.deleted_at), text, { notebooks: pages.notebooks }).slice(0, 12).map(({ note, snippet }) => ({ ...note, snippet })) : recent.slice(0, 8)), [text, pages.notes, pages.notebooks, recent]);
  useEffect(() => {
    if (text.length < 2) { setBusy(false); return undefined; }
    let alive = true;
    setBusy(true);
    const t = window.setTimeout(() => api.find(text).then((d) => { if (alive) setRemote({ q: text, items: d.items || [] }); }).catch(() => {}).finally(() => { if (alive) setBusy(false); }), 220);
    return () => { alive = false; window.clearTimeout(t); };
  }, [text]);
  const items = useMemo(() => { const ids = new Set(local.map((n) => Number(n.id))); return [...local, ...(remote.q === text ? remote.items.filter((n) => !ids.has(Number(n.id))) : [])]; }, [local, remote, text]);
  useEffect(() => { setAt(0); }, [text]);
  useEffect(() => { listRef.current?.querySelector(".is-at")?.scrollIntoView?.({ block: "nearest" }); }, [at]);
  const total = items.length + (text ? 1 : 0);
  const go = (i) => { onClose(); if (i < items.length) pages.open(items[i].id); else if (text) pages.create({ title: text }); };
  const where = (n) => n.parent ? label(n.parent) : n.notebook_id != null ? pages.notebooks.find((b) => Number(b.id) === Number(n.notebook_id))?.name : "";
  return createPortal(
    <div className={`${LAYER} np-findlayer`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="np-findbox" role="dialog" aria-modal="true" aria-label="Hızlı bul" onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onClose();
        if (e.key === "ArrowDown" && total) { e.preventDefault(); setAt((i) => (i + 1) % total); }
        if (e.key === "ArrowUp" && total) { e.preventDefault(); setAt((i) => (i - 1 + total) % total); }
        if (e.key === "Enter" && total) { e.preventDefault(); go(at); }
      }}>
        <label className="np-findbox__in"><Ic n={busy ? "spin" : "search"} /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sayfa ya da içerik ara…" aria-label="Sayfa ara" role="combobox" aria-expanded="true" aria-controls="np-find-list" aria-activedescendant={total ? `np-find-${at}` : undefined} /><button type="button" className="np-ib" onClick={onClose} aria-label="Kapat"><Ic n="x" /></button></label>
        <div id="np-find-list" ref={listRef} role="listbox" aria-label="Sonuçlar" className="np-findbox__list">
          {!text && items.length > 0 && <h4>Son açılanlar</h4>}
          {items.map((n, i) => <button key={n.id} id={`np-find-${i}`} type="button" role="option" aria-selected={i === at} className={`np-pagelink${i === at ? " is-at" : ""}`} onMouseMove={() => setAt(i)} onClick={() => go(i)}><span className="np-emoji">{icon(n)}</span><span><strong>{label(n)}</strong>{text && n.snippet && <small>{n.snippet}</small>}</span>{where(n) && <small>{where(n)}</small>}</button>)}
          {text && <button id={`np-find-${items.length}`} type="button" role="option" aria-selected={at === items.length} className={`np-pagelink${at === items.length ? " is-at" : ""}`} onMouseMove={() => setAt(items.length)} onClick={() => go(items.length)}><span className="np-emoji"><Ic n="plus" /></span><span><strong>"{text}" sayfasını oluştur</strong></span></button>}
          {text && !items.length && !busy && <p className="np-muted">Eşleşen sayfa yok.</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** onPick({ key }) metin şablonu · onPick({ tree }) hazır sayfa seti · onPick({ id }) kendi şablonum */
export function TemplateGallery({ onClose, onPick, where = "" }) {
  const ask = useAsk();
  const pages = usePages();
  const [mine, setMine] = useState([]);
  const [group, setGroup] = useState("Tümü");
  const [busy, setBusy] = useState(false);
  useEffect(() => { let alive = true; api.templates().then((d) => { if (alive) setMine(d.items || []); }).catch(() => {}); return () => { alive = false; }; }, []);
  const pick = async (value) => { if (busy) return; setBusy(true); await onPick(value); setBusy(false); };
  const groups = ["Tümü", ...(mine.length ? ["Şablonlarım"] : []), "Veri tabanı", "Sayfa seti", "Not"];
  const show = GALLERY.filter((t) => group === "Tümü" || t.group === group);
  return (
    <Dialog title="Şablonlar" onClose={onClose} wide>
      <div className="np np-tpl">
        <div className="np-seg np-seg--wrap" role="radiogroup" aria-label="Şablon türü">{groups.map((g) => <button key={g} type="button" role="radio" aria-checked={group === g} onClick={() => setGroup(g)}>{g}</button>)}</div>
        {where && <p className="np-muted">Yeni sayfa "{where}" içine eklenir.</p>}
        <div className="np-tplgrid" aria-busy={busy}>
          {(group === "Tümü" || group === "Şablonlarım") && mine.map((t) => <div key={`m${t.id}`} className="np-tplcard np-tplcard--mine"><button type="button" disabled={busy} onClick={() => pick({ id: t.id })}><span className="np-tplcard__cover"><i>{t.emoji || <Ic n={t.page_type === "database" ? "database" : "page"} />}</i></span><strong>{t.name}</strong><small>{t.description || "Kendi şablonunuz"}</small></button><button type="button" className="np-ib" aria-label={`${t.name} şablonunu sil`} onClick={async () => { if (!(await ask(`"${t.name}" şablonu silinsin mi? Bu şablonla açılan sayfalar kalır.`))) return; try { await api.removeTemplate(t.id); setMine((l) => l.filter((x) => x.id !== t.id)); } catch (e) { pages.fail(e); } }}><Ic n="trash" /></button></div>)}
          {group !== "Şablonlarım" && show.map((t) => <div key={t.key} className="np-tplcard"><button type="button" disabled={busy} onClick={() => pick(t.note ? { key: t.key } : { tree: templateTree(t.key) })}><span className="np-tplcard__cover" style={coverStyle(t.cover) || undefined}><i>{t.emoji || "📄"}</i></span><strong>{t.label}</strong><small>{t.description}</small></button></div>)}
        </div>
      </div>
    </Dialog>
  );
}

export function SaveTemplateDialog({ note, onClose }) {
  const pages = usePages();
  const [name, setName] = useState(note.title || "");
  const [description, setDescription] = useState("");
  const [children, setChildren] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => { setBusy(true); try { await api.saveTemplate({ note_id: note.id, name: name.trim(), description: description.trim(), children }); onClose(); pages.notify(`"${name.trim()}" şablonlarınıza eklendi.`); } catch (e) { setError(e.message); setBusy(false); } };
  return (
    <Dialog title="Şablon olarak kaydet" onClose={onClose} footer={<><span className="np-grow" /><Btn onClick={onClose}>Vazgeç</Btn><Btn primary disabled={busy || !name.trim()} onClick={save}>Kaydet</Btn></>}>
      <div className="np np-form">
        <label>Şablon adı<input className="np-input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
        <label>Açıklama (isteğe bağlı)<input className="np-input" value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} /></label>
        <label className="np-tick"><input type="checkbox" checked={children} onChange={(e) => setChildren(e.target.checked)} /> {note.page_type === "database" ? "Satırları da ekle" : "Alt sayfaları da ekle"}</label>
        <p className="np-muted">Şablonlarınızı yalnız siz görürsünüz. Rehber ve proje bağlantıları ile hatırlatma şablona girmez.</p>
        {error && <p className="np-err" role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}

/** Sürükleyemeyenler ve telefon için: sayfayı başka defterin ya da sayfanın altına taşır. */
export function MoveDialog({ note, onClose, onMove }) {
  const { notes, notebooks } = usePages();
  const [q, setQ] = useState("");
  const targets = useMemo(() => {
    const { areas, loose } = pageTree(notes, notebooks);
    const out = [{ key: "none", node: "Defter yok", depth: 0, icon: <Ic n="page" />, plan: { parent_id: null, notebook_id: null } }];
    const blocked = new Set([Number(note.id), ...descendantIdsOf(notes, note.id)]);
    const walk = (nodes, depth) => nodes.forEach(({ note: n, children }) => {
      if (blocked.has(Number(n.id))) return;
      const plan = dropPlan(notes, note.id, { note: n }, "inside");
      if (plan && n.page_type !== "database") out.push({ key: n.id, node: label(n), depth, icon: icon(n), plan });
      walk(children, depth + 1);
    });
    areas.forEach(({ notebook: nb, depth, pages: list }) => { out.push({ key: `nb${nb.id}`, node: nb.name, depth, icon: nb.emoji || <Ic n="folder" />, plan: { parent_id: null, notebook_id: nb.id }, area: true }); walk(list, depth + 1); });
    walk(loose, 0);
    const need = q.trim().toLocaleLowerCase("tr-TR");
    return need ? out.filter((t) => t.node.toLocaleLowerCase("tr-TR").includes(need)) : out;
  }, [notes, notebooks, note.id, q]);
  return (
    <Dialog title={`"${label(note)}" nereye taşınsın?`} onClose={onClose}>
      <div className="np np-form">
        <input className="np-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Defter ya da sayfa ara…" aria-label="Hedef ara" />
        <div className="np-movelist">{targets.map((t) => <button key={t.key} type="button" className={`np-pagelink${t.area ? " is-area" : ""}`} style={{ paddingLeft: 10 + t.depth * 18 }} onClick={() => { onClose(); onMove(note.id, t.plan); }}><span className="np-emoji">{t.icon}</span><span><strong>{t.node}</strong></span></button>)}{!targets.length && <p className="np-muted">Eşleşen yer yok.</p>}</div>
      </div>
    </Dialog>
  );
}
