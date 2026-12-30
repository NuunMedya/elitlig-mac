// Tablo parçaları: hücrede düzenleme, başlıktan sıralama, sütun seçimi.
// Hücreye tıklayınca düzenlenir; ↩ / Tab kaydeder, Esc vazgeçer.
import React, { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/ui";
import { parseAmount } from "../../lib/ledgerUtils";
import { fromLocalInput, toLocalInput } from "./common";
import "./work.css";

export const readPref = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
export const writePref = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* yoksay */ } };

/** type: text | money | datetime | date | select | textarea */
export function EditCell({ label, value, display, type = "text", options = [], disabled = false, onSave, className = "" }) {
  const [draft, setDraft] = useState(null);
  const done = useRef(false);
  const initial = type === "datetime" ? toLocalInput(value) : String(value ?? "");
  const text = display ?? value ?? "";
  const commit = (v = draft) => {
    if (done.current) return;
    done.current = true;
    setDraft(null);
    if (String(v) === initial) return;
    if (type === "money") { const n = v.trim() === "" ? null : parseAmount(v); if (n !== null && !(n >= 0)) return; onSave(n); } else if (type === "datetime") onSave(fromLocalInput(v)); else onSave(v.trim() || null);
  };
  if (disabled) return <span className={`pw-cell is-static ${className}`}>{text}</span>;
  if (draft === null) return <button type="button" className={`pw-cell ${className}`} onClick={() => { done.current = false; setDraft(initial); }} aria-label={`${label}: ${typeof text === "string" && text ? text : value || "boş"}. Düzenle`}>{text}{text === "" && <span className="pw-cell__empty" aria-hidden="true">+</span>}</button>;
  const keys = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); done.current = true; setDraft(null); }
    if (e.key === "Enter" && !(type === "textarea" && e.shiftKey)) { e.preventDefault(); commit(); }
  };
  if (type === "select") return <select className="pw-cell__input" autoFocus value={draft} aria-label={label} onChange={(e) => commit(e.target.value)} onBlur={() => commit()} onKeyDown={(e) => { if (e.key === "Escape") keys(e); }}>{options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>;
  if (type === "textarea") return <textarea className="pw-cell__input" autoFocus rows={3} value={draft} aria-label={label} onChange={(e) => setDraft(e.target.value)} onBlur={() => commit()} onKeyDown={keys} />;
  return <input className="pw-cell__input" autoFocus type={type === "datetime" ? "datetime-local" : type === "date" ? "date" : "text"} value={draft} aria-label={label} onChange={(e) => setDraft(e.target.value)} onBlur={() => commit()} onKeyDown={keys} />;
}

/** Açılır küçük kutu; dışına tıklayınca ya da Esc ile kapanır. */
export function Popover({ label, icon, text, children, className = "" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    window.addEventListener("mousedown", down, true);
    window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("mousedown", down, true); window.removeEventListener("keydown", key, true); };
  }, [open]);
  return <span className={`pw-pop ${className}`} ref={ref}><button type="button" className="btn btn--sm" aria-label={label} aria-expanded={open} onClick={() => setOpen((v) => !v)}><Icon name={icon} size={13} /> {text}</button>{open && <div className="pw-pop__box">{children}</div>}</span>;
}

export const ColumnMenu = ({ columns, shown, onChange }) => (
  <Popover label="Sütunları seç" icon="sliders" text="Sütunlar">
    {columns.map((c) => <label key={c.key}><input type="checkbox" checked={shown.includes(c.key)} onChange={() => onChange(columns.filter((x) => (x.key === c.key ? !shown.includes(c.key) : shown.includes(x.key))).map((x) => x.key))} /> {c.label}</label>)}
  </Popover>
);

export const SortTh = ({ col, sort, onSort }) => (
  <th className={col.num ? "num" : ""} style={col.width ? { minWidth: col.width } : undefined} aria-sort={sort?.key === col.key ? (sort.dir === "desc" ? "descending" : "ascending") : undefined}>
    <button type="button" className="pw-sort" onClick={() => onSort(col.key)}>{col.label}{sort?.key === col.key && <Icon name={sort.dir === "desc" ? "chevronDown" : "chevronUp"} size={11} strokeWidth={3} />}</button>
  </th>
);
/** artan → azalan → kapalı */
export const nextSort = (sort, key) => (sort?.key !== key ? { key, dir: "asc" } : sort.dir === "asc" ? { key, dir: "desc" } : null);

/** Tablonun gövdesi: seçim kutusu, ad sütunu ve seçilen sütunlar. */
export function DataGrid({ rows, columns, nameCol, sort, onSort, selected, setSelected, onOpen, activeId, canSelect = true, rowClass }) {
  const [limit, setLimit] = useState(200);
  const page = rows.slice(0, limit);
  const allOn = page.length > 0 && page.every((r) => selected?.has(r.id));
  const toggle = (id) => setSelected((cur) => { const n = new Set(cur || []); if (n.has(id)) n.delete(id); else n.add(id); return n.size ? n : null; });
  return (
    <>
      <div className="table-wrap pw-grid">
        <table className="table">
          <thead><tr>{canSelect && <th className="pw-grid__check"><input type="checkbox" checked={allOn} onChange={() => setSelected(allOn ? null : new Set(page.map((r) => r.id)))} aria-label="Tümünü seç" /></th>}<SortTh col={nameCol} sort={sort} onSort={onSort} />{columns.map((c) => <SortTh key={c.key} col={c} sort={sort} onSort={onSort} />)}</tr></thead>
          <tbody>
            {page.map((r) => (
              <tr key={r.id} className={`${String(activeId) === String(r.id) ? "is-selected" : ""} ${rowClass?.(r) || ""}`}>
                {canSelect && <td className="pw-grid__check"><input type="checkbox" checked={Boolean(selected?.has(r.id))} onChange={() => toggle(r.id)} aria-label={`Seç: ${nameCol.get(r)}`} /></td>}
                <td className="pw-grid__name"><button type="button" title={nameCol.get(r)} onClick={() => onOpen(r.id)}>{nameCol.get(r)}</button></td>
                {columns.map((c) => <td key={c.key} className={c.num ? "num" : ""}>{c.cell(r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && <button type="button" className="btn btn--sm pw-more" onClick={() => setLimit(limit + 200)}>Daha fazla göster ({rows.length - limit})</button>}
    </>
  );
}
