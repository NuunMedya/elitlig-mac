// Not Defteri sayfa başı. NoteEditor ve veri tabanı sayfası yerleştirir:
//   slot="top"   : yol (kırıntı), sayfa görünümü menüsü ve kapak
//   slot="props" : satır sayfasında özellik satırları
// Kendi değişikliklerini kendi kaydeder (kapak, genişlik, özellik); düzenleyicinin taslağına dokunmaz.
import React, { useEffect, useRef, useState } from "react";
import { COVERS, coverStyle } from "../../../lib/pageTemplates";
import { newId, typeOf } from "../../../lib/noteDb";
import { Ic, Menu, api } from "./kit";
import { PopButton } from "./Pop";
import { Cell } from "./cells";
import { emitRow, mergeRefs, onRow, setPageInfo, usePageInfo, usePages } from "./store";

function CoverPicker({ value, onPick, onError, close }) {
  const [busy, setBusy] = useState(false);
  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    try { onPick(await api.uploadImage(file)); close(); } catch (e) { onError(e); } finally { setBusy(false); }
  };
  return (
    <div className="np-panel">
      <h4>Kapak</h4>
      <div className="np-covers">{COVERS.map((c) => <button key={c.key} type="button" style={{ background: c.css }} className={value === `grad:${c.key}` ? "is-on" : ""} aria-label={`${c.label} kapak`} title={c.label} onClick={() => { onPick(`grad:${c.key}`); close(); }} />)}</div>
      <label className="np-addline np-upload"><Ic n={busy ? "spin" : "image"} /> {busy ? "Yükleniyor…" : "Görsel yükle"}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></label>
      {value && <button type="button" className="np-addline" onClick={() => { onPick(null); close(); }}><Ic n="x" /> Kapağı kaldır</button>}
    </div>
  );
}

function Top({ note, readOnly, owner }) {
  const pages = usePages();
  const info = usePageInfo(note.id, pages.tick);
  const live = pages.noteOf(note.id) || note;
  const [drag, setDrag] = useState(null);
  const box = useRef(null);
  const cover = drag || live.cover;
  const style = coverStyle(cover);
  const image = live.cover && !live.cover.startsWith("grad:");
  const save = (values) => pages.save(live, values);
  const notebook = owner && live.notebook_id != null ? pages.notebooks.find((n) => Number(n.id) === Number(live.notebook_id)) : null;
  const path = info?.path || [];
  // Görselin görünen bölümü sürükleyerek ayarlanır.
  const reposition = (e) => {
    if (readOnly || !image) return;
    const url = live.cover.split("#")[0]; const start = Number(live.cover.split("#y=")[1] ?? 50); const from = e.clientY; const h = box.current.clientHeight; let next = live.cover;
    const move = (ev) => { next = `${url}#y=${Math.max(0, Math.min(100, Math.round(start - ((ev.clientY - from) / h) * 60)))}`; setDrag(next); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); setDrag(null); if (next !== live.cover) save({ cover: next }); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const crumb = (p) => <button type="button" onClick={() => pages.open(p.id)} title={p.title || "Başlıksız"}>{p.emoji || <Ic n={p.page_type === "database" ? "database" : "page"} />} <span>{p.title || "Başlıksız"}</span></button>;
  return (
    <div className="np np-top">
      <div className="np-crumbs">
        <nav aria-label="Sayfa yolu">
          {notebook && <><button type="button" onClick={() => pages.openNotebook?.(notebook.id)}>{notebook.emoji || <Ic n="folder" />} <span>{notebook.name}</span></button><i aria-hidden="true">/</i></>}
          {path.map((p) => <React.Fragment key={p.id}>{crumb(p)}<i aria-hidden="true">/</i></React.Fragment>)}
          <span className="np-crumbs__here" aria-current="page">{live.title || note.title || "Başlıksız"}</span>
        </nav>
        {!note.deleted_at && !readOnly && !live.cover && <PopButton label="Kapak ekle" className="np-tb" button={<><Ic n="image" /> <span>Kapak</span></>} width={300}>{(close) => <CoverPicker value={live.cover} onPick={(c) => save({ cover: c })} onError={pages.fail} close={close} />}</PopButton>}
        {!note.deleted_at && !readOnly && <Menu label="Sayfa görünümü" icon="type" className="np-tb" items={[
          { label: "Tam genişlik", checked: Boolean(live.full_width), icon: "width", onSelect: () => save({ full_width: !live.full_width }) },
          note.page_type !== "database" && { label: "Küçük yazı", checked: Boolean(live.small_text), icon: "type", onSelect: () => save({ small_text: !live.small_text }) },
        ]} />}
        {info?.comment_count > 0 && <button type="button" className="np-tb" onClick={() => document.getElementById(`np-comments-${note.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })} aria-label={`${info.comment_count} açık yorum`}><Ic n="comment" /> {info.comment_count}</button>}
      </div>
      {style && (
        <div ref={box} className={`np-cover${image && !readOnly ? " is-image" : ""}`} style={style} onPointerDown={reposition} title={image && !readOnly ? "Görseli sürükleyerek konumlandırın" : undefined}>
          {!readOnly && <span className="np-cover__acts" onPointerDown={(e) => e.stopPropagation()}><PopButton label="Kapağı değiştir" className="np-tb" button={<><Ic n="image" /> <span>Değiştir</span></>} width={300}>{(close) => <CoverPicker value={live.cover} onPick={(c) => save({ cover: c })} onError={pages.fail} close={close} />}</PopButton></span>}
        </div>
      )}
    </div>
  );
}

function RowProps({ note, readOnly }) {
  const pages = usePages();
  const info = usePageInfo(note.id, pages.tick);
  const [all, setAll] = useState(false);
  const row = info?.row;
  // Tabloda değişen hücre açık sayfaya da yansır.
  useEffect(() => onRow((item) => { if (Number(item.id) === Number(note.id) && item.props) setPageInfo(note.id, (d) => (d.row ? { ...d, row: { ...d.row, props: item.props } } : d)); }), [note.id]);
  if (!row) return null;
  const record = { id: note.id, title: note.title, createdAt: note.createdAt, updatedAt: note.updatedAt, props: row.props };
  const put = (props, refs) => { setPageInfo(note.id, (d) => ({ ...d, row: { ...d.row, props, refs: mergeRefs(d.row.refs, refs) } })); emitRow({ id: note.id, props }, refs); };
  const save = async (p, value, picked) => {
    const before = row.props;
    const next = { ...before };
    if (value == null) delete next[p.id]; else next[p.id] = value;
    put(next, picked ? { [p.type === "team" ? "teams" : "people"]: { [picked.id]: { name: picked.name, logo: picked.logo } } } : undefined);
    try { const r = await api.updateProps(note.id, { [p.id]: value }); if (r.refs) setPageInfo(note.id, (d) => ({ ...d, row: { ...d.row, refs: mergeRefs(d.row.refs, r.refs) } })); } catch (e) { put(before); pages.fail(e); }
  };
  const createOption = row.id == null ? undefined : async (property, { name, color }) => {
    try {
      const d = await api.database(row.id);
      const current = d.properties.find((p) => p.id === property.id);
      const option = { id: newId("o", current.options.map((o) => o.id)), name, color };
      const properties = d.properties.map((p) => (p.id === property.id ? { ...p, options: [...p.options, option] } : p));
      await api.updateDatabase(row.id, { properties, views: d.views, base_rev: d.rev });
      setPageInfo(note.id, (x) => ({ ...x, row: { ...x.row, properties } }));
      pages.databaseChanged?.(row.id);
      return option;
    } catch (e) { pages.fail(e); return null; }
  };
  const list = all ? row.properties : row.properties.slice(0, 10);
  return (
    <dl className="np np-props" aria-label="Özellikler">
      {list.map((p) => <div key={p.id}><dt title={p.name}><Ic n={typeOf(p.type).icon} /> {p.name}</dt><Cell as="dd" property={p} row={record} refs={row.refs} canEdit={!readOnly && !note.deleted_at} databaseId={note.id} onSave={(v, picked) => save(p, v, picked)} onCreateOption={createOption} placeholder={readOnly ? "—" : "Boş"} /></div>)}
      {row.properties.length > 10 && <button type="button" className="np-addline" onClick={() => setAll(!all)}><Ic n={all ? "up" : "down"} /> {all ? "Daha az" : `${row.properties.length - 10} özellik daha`}</button>}
    </dl>
  );
}

const PageHeader = ({ slot = "top", ...props }) => {
  const pages = usePages();
  if (!pages || !props.note) return null;
  return slot === "props" ? <RowProps {...props} /> : <Top {...props} />;
};
export default PageHeader;
