// Veri tabanı ayar pencereleri: süzgeç, sıralama, sütunlar, sütun düzenleme ve CSV içe aktarma.
import React, { useMemo, useState } from "react";
import { COLOR_LABELS, DEFAULT_STATUS, NUMBER_FORMATS, OPTION_COLORS, OPTION_TYPES, PROPERTY_TYPES, TITLE, csvToRows, filterKind, filterOps, needsValue, newId, nextColor, parseCsv, propertyById, refName, typeOf, viewColumns } from "../../../lib/noteDb";
import { Btn, Dialog, Ic, Menu } from "./kit";
import { Pill } from "./cells";

const PropSelect = ({ properties, value, onChange, label }) => (
  <select className="np-input np-input--sm" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
    {[TITLE, ...properties].map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
  </select>
);

/** Süzgeçteki kişi / takım seçenekleri tabloda geçenlerden gelir. */
const choicesOf = (property, refs) => (OPTION_TYPES.includes(property.type) ? property.options.map((o) => ({ id: o.id, node: <Pill option={o} /> })) : Object.keys((property.type === "team" ? refs.teams : refs.people) || {}).map((id) => ({ id: Number(id), node: refName(property, id, refs) })));

export function FilterPanel({ view, properties, refs, onChange }) {
  const filters = view.filters || [];
  const set = (i, patch) => onChange({ filters: filters.map((f, x) => (x === i ? { ...f, ...patch } : f)) });
  const add = () => { const p = properties.find((x) => x.type === "status" || x.type === "select") || properties[0] || TITLE; onChange({ filters: [...filters, { prop: p.id, op: filterOps(p.type)[0].key, value: null }] }); };
  return (
    <div className="np-panel">
      <h4>Süzgeç</h4>
      {filters.length > 1 && <div className="np-seg" role="radiogroup" aria-label="Eşleşme">{[["all", "Hepsi uysun"], ["any", "Biri yetsin"]].map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={(view.match || "all") === k} onClick={() => onChange({ match: k })}>{l}</button>)}</div>}
      {filters.map((f, i) => {
        const p = propertyById(properties, f.prop) || TITLE;
        const kind = filterKind(p.type);
        const chosen = [].concat(f.value ?? []);
        return (
          <div key={i} className="np-filter">
            <div className="np-filter__row">
              <PropSelect properties={properties} value={f.prop} label="Süzülecek sütun" onChange={(id) => set(i, { prop: id, op: filterOps(propertyById(properties, id)?.type)[0].key, value: null })} />
              <select className="np-input np-input--sm" value={f.op} onChange={(e) => set(i, { op: e.target.value, ...(needsValue(e.target.value) ? {} : { value: null }) })} aria-label="Koşul">{filterOps(p.type).map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select>
              <button type="button" className="np-ib" onClick={() => onChange({ filters: filters.filter((_, x) => x !== i) })} aria-label="Süzgeci kaldır"><Ic n="x" /></button>
            </div>
            {needsValue(f.op) && (kind === "choice" ? (
              <div className="np-filter__opts">{choicesOf(p, refs).map((c) => <button key={c.id} type="button" className={chosen.map(String).includes(String(c.id)) ? "is-on" : ""} aria-pressed={chosen.map(String).includes(String(c.id))} onClick={() => { const next = chosen.map(String).includes(String(c.id)) ? chosen.filter((x) => String(x) !== String(c.id)) : [...chosen, c.id]; set(i, { value: next.length ? next : null }); }}>{c.node}</button>)}{!choicesOf(p, refs).length && <span className="np-muted">Tabloda henüz değer yok.</span>}</div>
            ) : <input className="np-input np-input--sm" type={kind === "date" ? "date" : "text"} inputMode={kind === "number" ? "decimal" : undefined} value={f.value ?? ""} onChange={(e) => set(i, { value: e.target.value || null })} placeholder="Değer" aria-label="Değer" />)}
          </div>
        );
      })}
      {!filters.length && <p className="np-muted">Yalnız istediğiniz satırları gösterin; ör. "Durum: Sürüyor".</p>}
      <button type="button" className="np-addline" onClick={add}><Ic n="plus" /> Süzgeç ekle</button>
    </div>
  );
}

export function SortPanel({ view, properties, onChange }) {
  const sorts = view.sorts || [];
  const set = (i, patch) => onChange({ sorts: sorts.map((s, x) => (x === i ? { ...s, ...patch } : s)) });
  const free = [...properties, TITLE].find((p) => !sorts.some((s) => s.prop === p.id));
  return (
    <div className="np-panel">
      <h4>Sıralama</h4>
      {sorts.map((s, i) => (
        <div key={i} className="np-filter__row">
          <PropSelect properties={properties} value={s.prop} label="Sıralanacak sütun" onChange={(prop) => set(i, { prop })} />
          <select className="np-input np-input--sm" value={s.dir} onChange={(e) => set(i, { dir: e.target.value })} aria-label="Yön"><option value="asc">Artan</option><option value="desc">Azalan</option></select>
          <button type="button" className="np-ib" onClick={() => onChange({ sorts: sorts.filter((_, x) => x !== i) })} aria-label="Sıralamayı kaldır"><Ic n="x" /></button>
        </div>
      ))}
      {!sorts.length && <p className="np-muted">Sıralama yokken satırlar eklenme sırasıyla durur.</p>}
      {free && sorts.length < 5 && <button type="button" className="np-addline" onClick={() => onChange({ sorts: [...sorts, { prop: free.id, dir: "asc" }] })}><Ic n="plus" /> Sıralama ekle</button>}
    </div>
  );
}

export function TypeList({ onPick }) {
  return <div className="np-types">{PROPERTY_TYPES.map((t) => <button key={t.key} type="button" onClick={() => onPick(t.key)}><Ic n={t.icon} /> {t.label}</button>)}</div>;
}
/** Yeni sütunun başlangıç hâli. */
export const freshProperty = (type, properties) => {
  const names = properties.map((p) => p.name);
  let name = typeOf(type).label.replace(/ \(.*| \/.*/g, "");
  for (let i = 2; names.includes(name); i += 1) name = `${name.replace(/ \d+$/, "")} ${i}`;
  return { id: newId("p", properties.map((p) => p.id)), name, type, ...(OPTION_TYPES.includes(type) ? { options: type === "status" ? DEFAULT_STATUS : [] } : {}), ...(type === "number" ? { format: "plain" } : {}) };
};

export function ColumnsPanel({ view, properties, canEdit, onView, onEdit, onAdd }) {
  const [adding, setAdding] = useState(false);
  const cols = viewColumns(view, properties);
  const [drag, setDrag] = useState(null);
  const toggle = (id) => onView({ hidden: (view.hidden || []).includes(id) ? view.hidden.filter((x) => x !== id) : [...(view.hidden || []), id] });
  const place = (id, to) => { const order = cols.map((c) => c.id).filter((x) => x !== id); order.splice(to, 0, id); onView({ order }); };
  if (adding) return <div className="np-panel"><h4>Yeni sütun türü</h4><TypeList onPick={onAdd} /></div>;
  return (
    <div className="np-panel">
      <h4>Sütunlar</h4>
      {cols.map((p, i) => (
        <div key={p.id} className={`np-colrow${p.hidden ? " is-hidden" : ""}`} draggable onDragStart={(e) => { setDrag(p.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.name); }} onDragOver={(e) => { if (drag) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); if (drag && drag !== p.id) place(drag, i); setDrag(null); }}>
          <span className="np-grip" aria-hidden="true"><Ic n="grip" /></span>
          <button type="button" className="np-colrow__name" onClick={() => canEdit && onEdit(p.id)} disabled={!canEdit} title={canEdit ? "Sütunu düzenle" : undefined}><Ic n={typeOf(p.type).icon} /> {p.name}</button>
          <button type="button" className="np-ib" disabled={i === 0} onClick={() => place(p.id, i - 1)} aria-label={`${p.name} yukarı`}><Ic n="up" /></button>
          <button type="button" className="np-ib" onClick={() => toggle(p.id)} aria-pressed={!p.hidden} aria-label={p.hidden ? `${p.name} sütununu göster` : `${p.name} sütununu gizle`} title={p.hidden ? "Göster" : "Gizle"}><Ic n={p.hidden ? "eyeOff" : "eye"} /></button>
        </div>
      ))}
      {canEdit && <button type="button" className="np-addline" onClick={() => setAdding(true)}><Ic n="plus" /> Sütun ekle</button>}
    </div>
  );
}

/** Sütunun adı, türü ve seçenekleri. */
export function PropertyDialog({ property, onClose, onSave, onDelete }) {
  const [draft, setDraft] = useState(property);
  const setType = (type) => setDraft((d) => ({ ...d, type, ...(OPTION_TYPES.includes(type) ? { options: d.options?.length ? d.options : type === "status" && !OPTION_TYPES.includes(property.type) ? [] : d.options || [] } : {}), ...(type === "number" ? { format: d.format || "plain" } : {}) }));
  const setOption = (id, patch) => setDraft((d) => ({ ...d, options: d.options.map((o) => (o.id === id ? { ...o, ...patch } : o)) }));
  const move = (i, step) => setDraft((d) => { const options = [...d.options]; const [o] = options.splice(i, 1); options.splice(i + step, 0, o); return { ...d, options }; });
  const removed = (property.options || []).filter((o) => !(draft.options || []).some((x) => x.id === o.id)).length;
  const valid = draft.name.trim() && (draft.options || []).every((o) => o.name.trim());
  return (
    <Dialog title="Sütunu düzenle" onClose={onClose} footer={<><Btn danger onClick={() => onDelete(property)}>Sütunu sil</Btn><span className="np-grow" /><Btn onClick={onClose}>Vazgeç</Btn><Btn primary disabled={!valid} onClick={() => onSave({ ...draft, name: draft.name.trim(), options: draft.options?.map((o) => ({ ...o, name: o.name.trim() })) })}>Kaydet</Btn></>}>
      <div className="np np-form">
        <label>Ad<input className="np-input" value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
        <label>Tür<select className="np-input" value={draft.type} onChange={(e) => setType(e.target.value)}>{PROPERTY_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select></label>
        {draft.type !== property.type && <p className="np-note">Dolu hücreler yeni türe çevrilir; çevrilemeyen değerler boş görünür.</p>}
        {draft.type === "number" && <label>Gösterim<select className="np-input" value={draft.format || "plain"} onChange={(e) => setDraft({ ...draft, format: e.target.value })}>{NUMBER_FORMATS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</select></label>}
        {OPTION_TYPES.includes(draft.type) && (
          <div className="np-options">
            <span className="np-form__label">Seçenekler</span>
            {(draft.options || []).map((o, i) => (
              <div key={o.id} className="np-options__row">
                <Menu label={`${o.name || "Seçenek"} rengi`} icon={null} text={<span className={`np-swatch np-c-${o.color}`} />} className="np-ib" align="start" items={OPTION_COLORS.map((c) => ({ label: COLOR_LABELS[c], checked: o.color === c, onSelect: () => setOption(o.id, { color: c }) }))} />
                <input className="np-input np-input--sm" value={o.name} maxLength={80} onChange={(e) => setOption(o.id, { name: e.target.value })} aria-label={`${i + 1}. seçenek`} />
                <button type="button" className="np-ib" disabled={!i} onClick={() => move(i, -1)} aria-label="Yukarı taşı"><Ic n="up" /></button>
                <button type="button" className="np-ib" onClick={() => setDraft({ ...draft, options: draft.options.filter((x) => x.id !== o.id) })} aria-label="Seçeneği sil"><Ic n="x" /></button>
              </div>
            ))}
            <button type="button" className="np-addline" onClick={() => setDraft({ ...draft, options: [...(draft.options || []), { id: newId("o", (draft.options || []).map((o) => o.id)), name: "", color: nextColor(draft.options) }] })}><Ic n="plus" /> Seçenek ekle</button>
            {removed > 0 && <p className="np-note">{removed} seçenek silinecek; bu seçeneği taşıyan hücreler boş görünür.</p>}
          </div>
        )}
      </div>
    </Dialog>
  );
}

export function ImportDialog({ properties, onClose, onImport }) {
  const [state, setState] = useState(null); // { name, result }
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const read = async (file) => {
    setError("");
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { setError("Dosya çok büyük (en çok 8 MB)."); return; }
    const buf = await file.arrayBuffer();
    // Excel'in Türkçe CSV'si windows-1254 olabilir: UTF-8 bozuksa öyle okunur.
    let text = new TextDecoder("utf-8").decode(buf);
    if (text.includes("\ufffd")) { try { text = new TextDecoder("windows-1254").decode(buf); } catch { /* UTF-8 kalır */ } }
    const table = parseCsv(text);
    if (table.length < 2) { setError("Dosyada başlık satırı ve en az bir kayıt olmalı."); return; }
    setState({ name: file.name, result: csvToRows(table, properties) });
  };
  const result = state?.result;
  const existing = useMemo(() => new Set(properties.map((p) => p.id)), [properties]);
  const go = async () => { setProgress(0); try { await onImport(result, setProgress); } catch (e) { setError(e.message); setProgress(null); } };
  return (
    <Dialog title="CSV içe aktar" onClose={progress == null ? onClose : () => {}} footer={<><span className="np-muted">{progress != null ? `${progress} / ${result.rows.length} satır eklendi…` : ""}</span><span className="np-grow" /><Btn onClick={onClose} disabled={progress != null}>Vazgeç</Btn><Btn primary disabled={!result || progress != null} onClick={go}>{result ? `${result.rows.length} satırı ekle` : "Ekle"}</Btn></>}>
      <div className="np np-form">
        <label className="np-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); read(e.dataTransfer.files?.[0]); }}>
          <Ic n="upload" /><strong>{state?.name || "CSV dosyası seçin ya da bırakın"}</strong><span className="np-muted">Excel'de "Farklı kaydet → CSV" ile hazırlanır. İlk satır sütun adlarıdır.</span>
          <input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {error && <p className="np-err" role="alert">{error}</p>}
        {result && (
          <>
            <ul className="np-implist">{result.properties.filter((p) => result.used.includes(p.id)).map((p) => <li key={p.id}><Ic n={typeOf(p.type).icon} /> {p.name}<small>{existing.has(p.id) ? "mevcut sütun" : `yeni · ${typeOf(p.type).label}`}</small></li>)}</ul>
            {result.skipped > 0 && <p className="np-note">{result.skipped} hücre sütunun türüne uymadığı için boş kalacak (takım ve kişi sütunları CSV'den doldurulmaz).</p>}
            {result.truncated > 0 && <p className="np-note">Dosyanın son {result.truncated} satırı sınır nedeniyle alınmayacak.</p>}
          </>
        )}
      </div>
    </Dialog>
  );
}
