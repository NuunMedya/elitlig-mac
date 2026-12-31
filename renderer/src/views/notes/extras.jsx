// Not Defteri ekleri (masaüstü): hatırlatma ve tarih menüsü, çizim sayfaları,
// toplu işlem çubuğu, pano görünümü, arama süzgeçleri. Web: notes/NoteExtras.js.
import React, { useEffect, useRef, useState } from "react";
import { Icon, MenuButton, Modal, Spinner } from "../../components/ui";
import { get } from "../../api";
import { formatDate } from "../../lib/helpers";
import { paintDrawing, parseDrawing } from "../../lib/drawingCore";
import { boardColumns, notebookTree, previewOf, taskStats } from "../../lib/noteCore";

const pad = (n) => String(n).padStart(2, "0");
const toLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Hızlı zaman seçenekleri (geçmişte kalanlar düşer). */
export function quickTimes(now = new Date()) {
  const at = (days, h) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, h, 0);
  const monday = ((8 - now.getDay()) % 7) || 7;
  return [
    { label: "1 saat sonra", at: new Date(now.getTime() + 3600000) },
    { label: "Bu akşam 18:00", at: at(0, 18) },
    { label: "Yarın 09:00", at: at(1, 9) },
    { label: "Pazartesi 09:00", at: at(monday, 9) },
  ].filter((t) => t.at > now);
}

export function TimeMenu({ value, onChange, label = "Hatırlatma", icon = "bell", clearLabel = "Hatırlatmayı kaldır", className = "", size = 16 }) {
  const [custom, setCustom] = useState(null);
  const shown = value ? formatDate(value, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  return (
    <>
      <MenuButton icon={icon} size={size} label={value ? `${label}: ${shown}` : label} className={`${className}${value ? " is-set" : ""}`} items={[
        ...quickTimes().map((t) => ({ label: t.label, onClick: () => onChange(t.at.toISOString()) })),
        "-",
        { label: "Tarih ve saat seç…", icon: "calendar", onClick: () => setCustom(toLocal(value ? new Date(value) : quickTimes().slice(-1)[0].at)) },
        value && { label: clearLabel, icon: "x", danger: true, onClick: () => onChange(null) },
      ]} />
      {custom != null && (
        <Modal title={label} width={340} onClose={() => setCustom(null)} footer={<><button type="button" className="btn" onClick={() => setCustom(null)}>Vazgeç</button><button type="submit" form="nt-time-form" className="btn btn--primary" disabled={!custom}>Ayarla</button></>}>
          <form id="nt-time-form" onSubmit={(e) => { e.preventDefault(); onChange(new Date(custom).toISOString()); setCustom(null); }}>
            <input type="datetime-local" autoFocus value={custom} onChange={(e) => setCustom(e.target.value)} aria-label={`${label} zamanı`} />
          </form>
        </Modal>
      )}
    </>
  );
}

/** Tek satırlık metin soran küçük pencere (ör. toplu etiket). */
export function PromptModal({ title, label, confirmLabel = "Ekle", maxLength = 60, onClose, onSubmit }) {
  const [text, setText] = useState("");
  return (
    <Modal title={title} width={360} onClose={onClose} footer={<><button type="button" className="btn" onClick={onClose}>Vazgeç</button><button type="submit" form="nt-prompt" className="btn btn--primary" disabled={!text.trim()}>{confirmLabel}</button></>}>
      <form id="nt-prompt" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSubmit(text.trim()); }}>
        <input autoFocus value={text} maxLength={maxLength} onChange={(e) => setText(e.target.value)} aria-label={label} placeholder={label} />
      </form>
    </Modal>
  );
}

/** Telefonda / tablette kalemle çizilen sayfalar. */
export function DrawingStrip({ noteId, count }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(null);
  useEffect(() => {
    let live = true;
    setItems([]);
    if (count) get(`/api/tools/notes/${noteId}/drawings`).then((r) => { if (live && r.ok) setItems(r.data.items || []); });
    return () => { live = false; };
  }, [noteId, count]);
  if (!items.length) return null;
  return (
    <section className="nt-draws" aria-label="Çizimler">
      <h4>Çizimler</h4>
      <div className="nt-draws__row">
        {items.map((d, i) => <button key={d.id} type="button" className="nt-draw" onClick={() => setOpen(i)} aria-label={`${i + 1}. çizimi aç`}>{d.preview ? <img src={d.preview} alt="" /> : <Icon name="pencil" />}</button>)}
      </div>
      {open != null && <DrawingViewer noteId={noteId} items={items} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </section>
  );
}

export function DrawingViewer({ noteId, items, index, onIndex, onClose }) {
  const canvas = useRef(null);
  const [state, setState] = useState({ loading: true, error: "" });
  const item = items[index];
  useEffect(() => {
    let live = true;
    setState({ loading: true, error: "" });
    get(`/api/tools/notes/${noteId}/drawings/${item.id}`).then((r) => {
      if (!live) return;
      const doc = r.ok ? parseDrawing(r.data?.item?.data) : null;
      if (!doc) { setState({ loading: false, error: r.ok ? "Çizim okunamadı." : r.error?.message || "Çizim yüklenemedi." }); return; }
      paintDrawing(canvas.current, doc);
      setState({ loading: false, error: "" });
    });
    return () => { live = false; };
  }, [noteId, item.id]);
  const save = () => canvas.current.toBlob(async (blob) => {
    const res = await window.elitlig.files.save(`cizim-${index + 1}.png`, new Uint8Array(await blob.arrayBuffer()), [{ name: "PNG", extensions: ["png"] }]);
    if (res?.ok) window.elitlig.files.reveal(res.path);
  });
  return (
    <Modal title={items.length > 1 ? `Çizim ${index + 1} / ${items.length}` : "Çizim"} width={760} onClose={onClose} footer={<>
      {items.length > 1 && <><button type="button" className="btn" onClick={() => onIndex(index - 1)} disabled={index === 0}>Önceki</button><button type="button" className="btn" onClick={() => onIndex(index + 1)} disabled={index === items.length - 1}>Sonraki</button></>}
      <span className="nt-spacer" />
      <button type="button" className="btn btn--primary" onClick={save} disabled={state.loading || Boolean(state.error)}><Icon name="download" /> PNG kaydet</button>
    </>}>
      {state.loading && <Spinner />}
      {state.error ? <p className="muted">{state.error}</p> : <canvas ref={canvas} className="nt-draw__canvas" role="img" aria-label={`Çizim ${index + 1}`} />}
    </Modal>
  );
}

export function BulkBar({ count, total, notebooks, trash, onAll, onAction, onClose }) {
  const [asking, setAsking] = useState(false);
  const off = !count;
  return (
    <div className="nt-bulk" role="toolbar" aria-label="Seçili notlar">
      <strong>{count} seçili</strong>
      <button type="button" className="nt-link" onClick={onAll}>{count === total ? "Kaldır" : "Tümü"}</button>
      <span className="nt-spacer" />
      {trash ? <button type="button" className="btn btn--sm" disabled={off} onClick={() => onAction("restore")}>Geri al</button> : <>
        <MenuButton icon="folder" label="Deftere taşı" size={14} items={[{ label: "Defter yok", disabled: off, onClick: () => onAction("move", null) }, ...notebookTree(notebooks).map((nb) => ({ label: `${"— ".repeat(nb.depth)}${nb.emoji ? `${nb.emoji} ` : ""}${nb.name}`, disabled: off, onClick: () => onAction("move", nb.id) }))]} />
        <button type="button" className="icon-btn" disabled={off} onClick={() => setAsking(true)} title="Etiketle" aria-label="Etiketle"><Icon name="tag" size={14} /></button>
        <button type="button" className="icon-btn" disabled={off} onClick={() => onAction("pin")} title="Sabitle" aria-label="Sabitle"><Icon name="pin" size={14} /></button>
        <button type="button" className="icon-btn" disabled={off} onClick={() => onAction("archive")} title="Arşivle / arşivden çıkar" aria-label="Arşivle"><Icon name="archive" size={14} /></button>
        <button type="button" className="icon-btn" disabled={off} onClick={() => onAction("trash")} title="Çöpe taşı" aria-label="Çöpe taşı"><Icon name="trash" size={14} /></button>
      </>}
      <button type="button" className="icon-btn" onClick={onClose} title="Seçimden çık" aria-label="Seçimden çık"><Icon name="x" size={14} /></button>
      {asking && <PromptModal title={`${count} notu etiketle`} label="Etiket" maxLength={30} onClose={() => setAsking(false)} onSubmit={(t) => { setAsking(false); onAction("tag", t); }} />}
    </div>
  );
}

/** Pano: her defter bir sütun; kart sürüklenince defteri değişir. */
export function NoteBoard({ notes, notebooks, activeId, previews, onOpen, onMove, onAdd }) {
  const [over, setOver] = useState(undefined);
  return (
    <div className="nt-board" role="list" aria-label="Not panosu">
      {boardColumns(notes, notebooks).map((col) => (
        <section key={col.id ?? "none"} role="listitem" className={`nt-col${over === col.id ? " is-over" : ""}`} style={col.color ? { "--nb": col.color } : undefined} aria-label={col.name}
          onDragOver={(e) => { if (e.dataTransfer.types.includes("text/nt-note")) { e.preventDefault(); setOver(col.id); } }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(undefined); }}
          onDrop={(e) => { e.preventDefault(); setOver(undefined); onMove(e.dataTransfer.getData("text/nt-note"), col.id); }}>
          <header><span>{col.emoji || <Icon name="folder" size={14} />}</span><h3>{col.name}</h3><small>{col.notes.length}</small>
            <button type="button" className="icon-btn icon-btn--xs" onClick={() => onAdd(col.id)} aria-label={`${col.name}: yeni not`}><Icon name="plus" size={13} /></button></header>
          <div className="nt-col__list">
            {col.notes.map((n) => {
              const t = taskStats(n);
              const draw = previews.get(Number(n.id))?.preview;
              return (
                <button key={n.id} type="button" className={`nt-card${n.color ? " has-color" : ""}${String(n.id) === String(activeId) ? " is-active" : ""}`} style={n.color ? { "--nt-cover": n.color } : undefined}
                  draggable={(n.access || "owner") === "owner"} onDragStart={(e) => { e.dataTransfer.setData("text/nt-note", String(n.id)); e.dataTransfer.effectAllowed = "move"; }} onClick={() => onOpen(n)}>
                  {draw && <img src={draw} alt="" />}
                  <strong>{n.emoji ? `${n.emoji} ` : ""}{n.title || "Başlıksız not"}</strong>
                  {previewOf(n, 90) && <span>{previewOf(n, 90)}</span>}
                  <small>{formatDate(n.updatedAt, { day: "numeric", month: "short" })}{t.total > 0 ? ` · ${t.done}/${t.total} madde` : ""}</small>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

const quote = (v) => (/\s/.test(v) ? `"${v}"` : v);
export const SearchFilters = ({ tags, notebooks, onAdd }) => (
  <MenuButton icon="filter" label="Aramayı daralt" size={14} items={[
    { label: "Bugün düzenlenen", icon: "calendar", onClick: () => onAdd("tarih:bugün") },
    { label: "Bu hafta", icon: "calendar", onClick: () => onAdd("tarih:bu-hafta") },
    { label: "Bu ay", icon: "calendar", onClick: () => onAdd("tarih:bu-ay") },
    "-",
    { label: "Açık görevi olan", icon: "checkSquare", onClick: () => onAdd("var:görev") },
    { label: "Hatırlatması olan", icon: "bell", onClick: () => onAdd("var:hatırlatma") },
    { label: "Çizimi olan", icon: "pencil", onClick: () => onAdd("var:çizim") },
    { label: "Görseli olan", icon: "eye", onClick: () => onAdd("var:görsel") },
    tags.length > 0 && "-",
    ...tags.slice(0, 6).map((t) => ({ label: `#${t}`, icon: "tag", onClick: () => onAdd(`etiket:${quote(t)}`) })),
    notebooks.length > 0 && "-",
    ...notebooks.slice(0, 6).map((nb) => ({ label: nb.name, icon: "folder", onClick: () => onAdd(`defter:${quote(nb.name)}`) })),
  ]} />
);

export const imagesOf = (transfer) => [...(transfer?.files || [])].filter((f) => /^image\/(png|jpe?g|webp|gif|avif)$/.test(f.type));
