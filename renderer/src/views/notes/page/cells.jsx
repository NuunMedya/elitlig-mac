// Veri tabanı hücreleri: değerin gösterimi ve türüne göre düzenleyicisi.
// Tabloda, kartlarda ve satır sayfasının özellik satırlarında aynı bileşen kullanılır.
import React, { useEffect, useRef, useState } from "react";
import { DATE_TYPES, OPTION_TYPES, READ_ONLY_TYPES, dayKey, formatDay, formatNumber, isEmpty, nextColor, optionOf, parseNumber, readCell, refName, textOf, valueOf } from "../../../lib/noteDb";
import { Ic, api } from "./kit";
import Pop from "./Pop";

const lower = (s) => String(s || "").toLocaleLowerCase("tr-TR");
const initials = (name) => String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toLocaleUpperCase("tr-TR");
export const Pill = ({ option, dot = false }) => <span className={`np-pill np-c-${option.color || "gray"}`}>{dot && <i className="np-dot" aria-hidden="true" />}{option.name}</span>;
const Ref = ({ property, id, refs }) => {
  const ref = (property.type === "team" ? refs.teams : refs.people)?.[id];
  const name = refName(property, id, refs);
  return <span className={`np-ref${ref?.name ? "" : " is-muted"}`} title={name}>{ref?.logo ? <img src={ref.logo} alt="" /> : <span className="np-ava" aria-hidden="true">{ref?.name ? initials(name) : "–"}</span>}<span>{name}</span></span>;
};

export function CellValue({ property, row, refs = {} }) {
  const value = valueOf(row, property);
  if (property.type === "checkbox") return <span className={`np-check${value ? " is-on" : ""}`} aria-hidden="true">{value && <Ic n="check" />}</span>;
  if (isEmpty(value)) return null;
  if (property.type === "number") return <span className="np-num">{formatNumber(value, property.format)}</span>;
  if (OPTION_TYPES.includes(property.type)) return [].concat(value).map((id) => optionOf(property, id)).filter(Boolean).map((o) => <Pill key={o.id} option={o} dot={property.type === "status"} />);
  if (property.type === "team" || property.type === "person") return value.map((id) => <Ref key={id} property={property} id={id} refs={refs} />);
  if (DATE_TYPES.includes(property.type)) return <span>{formatDay(value)}</span>;
  const href = property.type === "url" ? value : property.type === "phone" ? `tel:${String(value).replace(/[^\d+]/g, "")}` : property.type === "email" ? `mailto:${value}` : null;
  if (href) return <a className="np-link" href={href} target={property.type === "url" ? "_blank" : undefined} rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{property.type === "url" ? String(value).replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") : value}</a>;
  return <span className="np-text">{value}</span>;
}

/* ------------------------------ düzenleyiciler ------------------------------ */

const HINTS = { number: "Örn. 1.250,50", url: "elitlig.com", phone: "05…", email: "ad@ornek.com" };
const ERRORS = { number: "Geçerli bir sayı yazın.", url: "Geçerli bir bağlantı yazın.", phone: "Geçerli bir telefon yazın.", email: "Geçerli bir e-posta yazın." };

function TextEditor({ property, value, onSave, onClose, escaped }) {
  const [text, setText] = useState(() => (value == null ? "" : property.type === "number" ? String(value).replace(".", ",") : String(value)));
  const [error, setError] = useState("");
  const done = useRef(false);
  const commit = (close = true) => {
    if (done.current) return;
    const next = text.trim() ? (property.type === "number" ? parseNumber(text) : readCell(property, text)) : null;
    if (text.trim() && next == null) { setError(ERRORS[property.type] || "Değer okunamadı."); return; }
    if (next !== (value ?? null)) { done.current = true; onSave(next); }
    if (close) { done.current = true; onClose(); }
  };
  // Dışarı tıklanınca da yazılan kaydedilir (geçersizse eski değer kalır).
  const last = useRef(commit);
  last.current = commit;
  useEffect(() => () => { if (!escaped.current) last.current(false); }, [escaped]);
  const Tag = property.type === "text" ? "textarea" : "input";
  return (
    <div className="np-celledit">
      <Tag data-autofocus className="np-input" rows={property.type === "text" ? 2 : undefined} value={text} inputMode={property.type === "number" ? "decimal" : property.type === "phone" ? "tel" : undefined} placeholder={HINTS[property.type] || ""} aria-label={property.name} aria-invalid={Boolean(error)}
        onChange={(e) => { setText(e.target.value); setError(""); }}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); commit(); } }} />
      {error && <p className="np-err" role="alert">{error}</p>}
    </div>
  );
}

function DateEditor({ property, value, onSave, onClose }) {
  const [day, setDay] = useState(String(value || "").slice(0, 10));
  const [time, setTime] = useState(String(value || "").slice(11, 16));
  const save = (d, t) => onSave(d ? `${d}${t ? `T${t}` : ""}` : null);
  const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return dayKey(d); };
  const pick = (d) => { save(d, time); onClose(); };
  return (
    <div className="np-dateedit">
      <input data-autofocus type="date" className="np-input" value={day} aria-label={property.name} onChange={(e) => { setDay(e.target.value); if (!e.target.value || /^(19|20)\d\d-/.test(e.target.value)) save(e.target.value, time); }} onKeyDown={(e) => { if (e.key === "Enter") onClose(); }} />
      <input type="time" className="np-input" value={time} aria-label="Saat (isteğe bağlı)" disabled={!day} onChange={(e) => { setTime(e.target.value); save(day, e.target.value); }} />
      <div className="np-quick">
        <button type="button" onClick={() => pick(plus(0))}>Bugün</button><button type="button" onClick={() => pick(plus(1))}>Yarın</button><button type="button" onClick={() => pick(plus(7))}>Haftaya</button>
        {value && <button type="button" onClick={() => { onSave(null); onClose(); }}>Kaldır</button>}
      </div>
    </div>
  );
}

/** Aranan listeden seçim: seçenekler, kişiler ya da takımlar. */
function ChoiceEditor({ property, value, refs, onSave, onClose, onCreateOption, databaseId }) {
  const remote = property.type === "team" || property.type === "person";
  const many = remote || property.type === "multi";
  const [chosen, setChosen] = useState(() => [].concat(value ?? []));
  const [q, setQ] = useState("");
  const [items, setItems] = useState(remote ? null : []);
  const [error, setError] = useState("");
  const [at, setAt] = useState(0);
  const [extra, setExtra] = useState([]); // yeni eklenen seçenek, yapı kaydedilene dek
  useEffect(() => {
    if (!remote) return undefined;
    let alive = true;
    const t = window.setTimeout(() => api.candidates(databaseId, { type: property.type, q: q.trim() || undefined }).then((d) => { if (alive) { setItems(d.items || []); setError(""); } }).catch((e) => { if (alive) { setItems([]); setError(e.message); } }), q ? 250 : 0);
    return () => { alive = false; window.clearTimeout(t); };
  }, [remote, q, databaseId, property.type]);
  const known = [...(property.options || []), ...extra.filter((o) => !(property.options || []).some((x) => x.id === o.id))];
  const list = remote ? (items || []).map((i) => ({ id: i.id, item: i })) : known.filter((o) => !q.trim() || lower(o.name).includes(lower(q.trim()))).map((o) => ({ id: o.id, option: o }));
  const canCreate = !remote && onCreateOption && q.trim() && !known.some((o) => lower(o.name) === lower(q.trim()));
  const total = list.length + (canCreate ? 1 : 0);
  const labelOf = (id) => { const o = known.find((x) => x.id === id); if (o) return <Pill option={o} />; const item = (items || []).find((i) => i.id === id); return <Ref property={property} id={id} refs={item && !refs?.[property.type === "team" ? "teams" : "people"]?.[id] ? { teams: { [id]: item }, people: { [id]: item } } : refs || {}} />; };
  const toggle = (id, item) => {
    if (!many) { onSave(id === value ? null : id, item); onClose(); return; }
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
    setChosen(next);
    onSave(next.length ? next : null, item);
    setQ("");
  };
  const create = async () => {
    const option = await onCreateOption(property, { name: q.trim().slice(0, 80), color: nextColor(known) });
    if (!option) return;
    setExtra((x) => [...x, option]);
    toggle(option.id);
  };
  const enter = () => { if (at < list.length) toggle(list[at].id, list[at].item); else if (canCreate) create(); };
  return (
    <div className="np-choice">
      {many && chosen.length > 0 && <div className="np-choice__chosen">{chosen.map((id) => <button key={id} type="button" onClick={() => toggle(id)} aria-label="Seçimi kaldır">{labelOf(id)}<Ic n="x" /></button>)}</div>}
      <input data-autofocus className="np-input" value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} placeholder={remote ? "Ad yazın…" : onCreateOption ? "Ara ya da yeni seçenek yaz…" : "Ara…"} aria-label={`${property.name} ara`}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && total) { e.preventDefault(); setAt((i) => (i + 1) % total); }
          if (e.key === "ArrowUp" && total) { e.preventDefault(); setAt((i) => (i - 1 + total) % total); }
          if (e.key === "Enter") { e.preventDefault(); if (total) enter(); }
        }} />
      <div className="np-choice__list" role="listbox" aria-label={property.name} aria-multiselectable={many}>
        {remote && items == null && <p className="np-muted">Yükleniyor…</p>}
        {list.map((x, i) => (
          <button key={x.id} type="button" role="option" aria-selected={chosen.includes(x.id)} className={`np-opt${i === at ? " is-at" : ""}`} onMouseEnter={() => setAt(i)} onClick={() => toggle(x.id, x.item)}>
            {x.option ? <Pill option={x.option} dot={property.type === "status"} /> : <><Ref property={property} id={x.id} refs={{ teams: { [x.id]: x.item }, people: { [x.id]: x.item } }} />{x.item.sub && <small>{x.item.sub}</small>}</>}
            {chosen.includes(x.id) && <Ic n="check" />}
          </button>
        ))}
        {canCreate && <button type="button" role="option" aria-selected="false" className={`np-opt${at === list.length ? " is-at" : ""}`} onClick={create}><Ic n="plus" /> <span>"{q.trim()}" seçeneğini ekle</span></button>}
        {!total && !(remote && items == null) && <p className="np-muted">{error || (remote ? "Eşleşen kayıt yok." : "Seçenek yok; yazıp ekleyin.")}</p>}
      </div>
    </div>
  );
}

export function CellEditor({ anchor, property, row, refs, onSave, onClose, onCreateOption, databaseId, width }) {
  const value = valueOf(row, property);
  const escaped = useRef(false); // Escape yazılanı bırakır, dışarı tıklama kaydeder
  const props = { escaped, property, value, refs, onSave, onClose, onCreateOption, databaseId };
  const kind = property.type === "date" ? DateEditor : OPTION_TYPES.includes(property.type) || property.type === "team" || property.type === "person" ? ChoiceEditor : TextEditor;
  return <Pop anchor={anchor} onClose={(esc) => { escaped.current = Boolean(esc); onClose(); }} label={`${property.name} düzenle`} cover width={width || 260} className="np-pop--cell">{React.createElement(kind, props)}</Pop>;
}

/** Tıklanınca düzenlenen hücre. onSave(değer, seçilenKayıt). */
export function Cell({ property, row, refs, canEdit, onSave, onCreateOption, databaseId, className = "", placeholder = "", as: Tag = "div", ...rest }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const editable = canEdit && !READ_ONLY_TYPES.includes(property.type);
  const start = () => { if (!editable) return; if (property.type === "checkbox") onSave(valueOf(row, property) ? null : true); else setOpen(true); };
  const text = property.type === "checkbox" ? (valueOf(row, property) ? "işaretli" : "işaretsiz") : textOf(row, property, refs) || "boş";
  return (
    <Tag ref={ref} className={`np-cell np-cell--${property.type}${open ? " is-open" : ""} ${className}`} tabIndex={0} role={editable ? (property.type === "checkbox" ? "checkbox" : "button") : undefined} aria-checked={editable && property.type === "checkbox" ? Boolean(valueOf(row, property)) : undefined} aria-label={`${property.name}: ${text}`}
      onClick={(e) => { e.stopPropagation(); start(); }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === "F2" || e.key === " ") { e.preventDefault(); start(); return; }
        if (editable && (e.key === "Backspace" || e.key === "Delete") && !isEmpty(valueOf(row, property))) { e.preventDefault(); onSave(null); return; }
        rest.onKeyDown?.(e);
      }}
      {...Object.fromEntries(Object.entries(rest).filter(([k]) => k !== "onKeyDown"))}>
      <div className="np-cell__in"><CellValue property={property} row={row} refs={refs} />{placeholder && isEmpty(valueOf(row, property)) && property.type !== "checkbox" && <span className="np-cell__ph">{placeholder}</span>}</div>
      {open && <CellEditor anchor={ref.current} property={property} row={row} refs={refs} onSave={onSave} onClose={() => { setOpen(false); window.setTimeout(() => { if (document.activeElement === document.body) ref.current?.focus({ preventScroll: true }); }, 0); }} onCreateOption={onCreateOption} databaseId={databaseId} />}
    </Tag>
  );
}
