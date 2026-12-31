// Veri tabanı görünümleri: tablo, pano, takvim, liste ve galeri.
// Ortak alınanlar: d = { view, rows, groups, columns, properties, refs, canEdit, databaseId, saveCell, saveTitle,
// addRow, openRow, trashRow, duplicateRow, createOption, setView, editProperty, addProperty, removeProperty }
import React, { useEffect, useMemo, useRef, useState } from "react";
import { aggregate, boardProperty, calcsFor, dateProperty, dayKey, formatDay, groupRows, isEmpty, monthDays, moveToDay, moveValue, typeOf, valueOf } from "../../../lib/noteDb";
import { coverStyle } from "../../../lib/pageTemplates";
import { Ic, Menu } from "./kit";
import { Cell, CellValue } from "./cells";
import { PopButton } from "./Pop";
import { TypeList } from "./dbPanels";

const PAGE = 200;
const titleOf = (row) => row.title || "Adsız";

/** Başlık yerinde düzenlenir; boş bırakılırsa "Adsız" görünür. */
function TitleInput({ row, onSave, onDone, className = "np-input", autoFocus = true }) {
  const [text, setText] = useState(row.title || "");
  const done = useRef(false);
  const commit = (next) => { if (done.current) return; done.current = true; if (text.trim() !== (row.title || "")) onSave(text.trim()); onDone(next); };
  return <input className={className} value={text} autoFocus={autoFocus} maxLength={200} aria-label="Ad" placeholder="Ad yazın" onChange={(e) => setText(e.target.value)} onClick={(e) => e.stopPropagation()} onBlur={() => commit()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") commit(true); if (e.key === "Escape") { done.current = true; onDone(); } }} />;
}

const rowMenu = (d, row, extra = []) => [
  { label: "Aç", icon: "external", onSelect: () => d.openRow(row) },
  ...extra,
  d.canEdit && { label: "Çoğalt", icon: "copy", onSelect: () => d.duplicateRow(row) },
  d.canEdit && "-",
  d.canEdit && { label: "Çöpe taşı", icon: "trash", danger: true, onSelect: () => d.trashRow([row]) },
];

/* ----------------------------------- tablo ----------------------------------- */

export function TableView({ d }) {
  const { view, rows, groups, columns, refs, canEdit } = d;
  const [shown, setShown] = useState(PAGE);
  const [editing, setEditing] = useState(null);
  const [picked, setPicked] = useState(() => new Set());
  const [closed, setClosed] = useState(() => new Set());
  const [widths, setWidths] = useState({}); // sürüklerken
  const [dragCol, setDragCol] = useState(null);
  const root = useRef(null);
  useEffect(() => { if (d.focusRow) { setEditing(d.focusRow); setShown((n) => Math.max(n, rows.length)); } }, [d.focusRow]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPicked((s) => { const live = new Set(rows.map((r) => r.id)); const next = new Set([...s].filter((id) => live.has(id))); return next.size === s.size ? s : next; }); }, [rows]);
  const phone = typeof window !== "undefined" && window.innerWidth < 640;
  const widthOf = (id) => { const w = widths[id] || view.widths?.[id] || (id === "title" ? 260 : 170); return phone && id === "title" ? Math.min(w, 170) : w; };
  const total = [{ id: "title" }, ...columns].reduce((n, c) => n + widthOf(c.id), 0) + 36 + (canEdit ? 44 : 0);

  const resize = (id) => (e) => {
    e.preventDefault(); e.stopPropagation();
    const from = e.clientX; const start = widthOf(id); let last = start;
    const move = (ev) => { last = Math.max(id === "title" ? 140 : 80, Math.min(600, Math.round(start + ev.clientX - from))); setWidths((w) => ({ ...w, [id]: last })); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); if (last !== start) d.setView({ widths: { ...(view.widths || {}), [id]: last } }); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const reorder = (id, before) => { const order = columns.map((c) => c.id).filter((x) => x !== id); order.splice(before == null ? order.length : order.indexOf(before), 0, id); d.setView({ order: [...order, ...(view.hidden || []).filter((x) => !order.includes(x))] }); };
  const shift = (id, step) => { const ids = columns.map((c) => c.id); const at = ids.indexOf(id); const to = at + step; if (to < 0 || to >= ids.length) return; ids.splice(at, 1); ids.splice(to, 0, id); d.setView({ order: [...ids, ...(view.hidden || []).filter((x) => !ids.includes(x))] }); };
  const headMenu = (p, i) => [
    canEdit && p.type !== "title" && { label: "Düzenle…", icon: "pencil", onSelect: () => d.editProperty(p.id) },
    { label: "Artan sırala", icon: "up", onSelect: () => d.setView({ sorts: [{ prop: p.id, dir: "asc" }] }) },
    { label: "Azalan sırala", icon: "downArrow", onSelect: () => d.setView({ sorts: [{ prop: p.id, dir: "desc" }] }) },
    p.type !== "title" && "-",
    p.type !== "title" && { label: "Sola taşı", icon: "leftArrow", disabled: i === 0, onSelect: () => shift(p.id, -1) },
    p.type !== "title" && { label: "Sağa taşı", icon: "rightArrow", disabled: i === columns.length - 1, onSelect: () => shift(p.id, 1) },
    p.type !== "title" && { label: "Gizle", icon: "eyeOff", onSelect: () => d.setView({ hidden: [...(view.hidden || []), p.id] }) },
    canEdit && p.type !== "title" && "-",
    canEdit && p.type !== "title" && { label: "Sütunu sil", icon: "trash", danger: true, onSelect: () => d.removeProperty(p) },
  ];
  // Ok tuşlarıyla hücreler arasında gezilir.
  const nav = (e) => {
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (!step || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const [r, c] = [Number(e.target.dataset?.r), Number(e.target.dataset?.c)];
    if (Number.isNaN(r)) return;
    e.preventDefault();
    root.current?.querySelector(`[data-r="${r + step[0]}"][data-c="${c + step[1]}"]`)?.focus();
  };
  const pick = (id) => setPicked((s) => { const next = new Set(s); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  let index = -1;
  let left = shown;
  const body = (list) => list.slice(0, Math.max(0, left)).map((row) => {
    left -= 1; index += 1;
    const r = index;
    return (
      <tr key={row.id} className={`${picked.has(row.id) ? "is-picked" : ""}${d.openId === row.id ? " is-open" : ""}`}>
        <td className="np-td--pick">{canEdit && <input type="checkbox" checked={picked.has(row.id)} onChange={() => pick(row.id)} aria-label={`${titleOf(row)} seç`} />}</td>
        <th scope="row" className="np-td--title">
          {editing === row.id && canEdit ? <TitleInput row={row} onSave={(t) => d.saveTitle(row, t)} onDone={(next) => { setEditing(null); if (next && d.focusRow === row.id) d.addRow({ focus: true }); }} /> : (
            <div className="np-cell np-cell--title" tabIndex={0} data-r={r} data-c={0} role="button" aria-label={`${titleOf(row)} adını düzenle`} onClick={() => (canEdit ? setEditing(row.id) : d.openRow(row))} onKeyDown={(e) => { if (e.target !== e.currentTarget) return; if (e.key === "Enter" || e.key === "F2") { e.preventDefault(); if (canEdit) setEditing(row.id); else d.openRow(row); } }}>
              <div className="np-cell__in">{row.emoji && <span className="np-emoji">{row.emoji}</span>}<span className={row.title ? "" : "np-muted"}>{titleOf(row)}</span></div>
            </div>
          )}
          {editing !== row.id && <button type="button" className="np-openbtn" onClick={() => d.openRow(row)} aria-label={`${titleOf(row)} sayfasını aç`}><Ic n="expand" /> <span>Aç</span></button>}
        </th>
        {columns.map((p, c) => <Cell key={p.id} as="td" data-r={r} data-c={c + 1} property={p} row={row} refs={refs} canEdit={canEdit} databaseId={d.databaseId} onSave={(v, item) => d.saveCell(row, p, v, item)} onCreateOption={d.createOption} />)}
        {canEdit && <td className="np-td--end"><Menu label={`${titleOf(row)} işlemleri`} items={rowMenu(d, row)} /></td>}
      </tr>
    );
  });
  const calcs = view.calc || {};
  const foot = (p) => (
    <Menu label={`${p.name || "Ad"} alt toplamı`} icon={null} align="start" className={`np-calc${calcs[p.id] && calcs[p.id] !== "none" ? " is-on" : ""}`} text={aggregate(rows, p, calcs[p.id], refs) || "Hesapla"}
      items={calcsFor(p.type).map((c) => ({ label: c.label, checked: (calcs[p.id] || "none") === c.key, onSelect: () => d.setView({ calc: { ...calcs, [p.id]: c.key } }) }))} />
  );
  return (
    <>
      {picked.size > 0 && <div className="np-bulk" role="toolbar" aria-label="Seçili satırlar"><strong>{picked.size} satır seçildi</strong><button type="button" onClick={() => setPicked(new Set(rows.map((r) => r.id)))}>Tümünü seç</button><button type="button" className="is-danger" onClick={() => { d.trashRow(rows.filter((r) => picked.has(r.id))); setPicked(new Set()); }}><Ic n="trash" /> Çöpe taşı</button><button type="button" onClick={() => setPicked(new Set())} aria-label="Seçimi bırak"><Ic n="x" /></button></div>}
      <div className="np-tablewrap" ref={root} onKeyDown={nav}>
        <table className="np-table" style={{ width: total }}>
          <colgroup><col style={{ width: 36 }} /><col style={{ width: widthOf("title") }} />{columns.map((c) => <col key={c.id} style={{ width: widthOf(c.id) }} />)}{canEdit && <col style={{ width: 44 }} />}</colgroup>
          <thead>
            <tr>
              <th className="np-td--pick" aria-label="Seçim" />
              {[{ id: "title", name: "Ad", type: "title" }, ...columns].map((p, i) => (
                <th key={p.id} scope="col" className={`${p.id === "title" ? "np-td--title" : ""}${dragCol && dragCol !== p.id ? " is-target" : ""}`} draggable={p.id !== "title"} onDragStart={(e) => { setDragCol(p.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.name); }} onDragEnd={() => setDragCol(null)} onDragOver={(e) => { if (dragCol && p.id !== "title") e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); if (dragCol && dragCol !== p.id) reorder(dragCol, p.id); setDragCol(null); }}>
                  <Menu label={`${p.name} sütunu`} align="start" icon={typeOf(p.type).key === p.type ? typeOf(p.type).icon : "title"} text={p.name} className="np-th" items={headMenu(p, i - 1)} />
                  <span className="np-resize" onPointerDown={resize(p.id)} role="separator" aria-orientation="vertical" aria-label={`${p.name} genişliği`} draggable onDragStart={(e) => { e.preventDefault(); e.stopPropagation(); }} />
                </th>
              ))}
              {canEdit && <th className="np-td--end"><PopButton label="Sütun ekle" className="np-ib" button={<Ic n="plus" />} width={240}>{(close) => <TypeList onPick={(t) => { close(); d.addProperty(t); }} />}</PopButton></th>}
            </tr>
          </thead>
          {groups ? groups.map((g) => {
            const isClosed = closed.has(g.key);
            return (
              <tbody key={g.key || "none"}>
                <tr className="np-grouprow"><td colSpan={columns.length + 3}><button type="button" onClick={() => setClosed((s) => { const n = new Set(s); if (n.has(g.key)) n.delete(g.key); else n.add(g.key); return n; })} aria-expanded={!isClosed}><Ic n={isClosed ? "right" : "down"} /><span className={`np-pill np-c-${g.color}`}>{g.label}</span><small>{g.rows.length}</small></button>{canEdit && <button type="button" className="np-ib" onClick={() => d.addRow({ group: g, focus: true })} aria-label={`${g.label} grubuna satır ekle`}><Ic n="plus" /></button>}</td></tr>
                {!isClosed && body(g.rows)}
              </tbody>
            );
          }) : <tbody>{body(rows)}</tbody>}
          <tfoot><tr><td />{[{ id: "title", type: "title", name: "Ad" }, ...columns].map((p) => <td key={p.id} className={p.id === "title" ? "np-td--title" : ""}>{foot(p)}</td>)}{canEdit && <td />}</tr></tfoot>
        </table>
      </div>
      {(groups ? groups.reduce((n, g) => n + (closed.has(g.key) ? 0 : g.rows.length), 0) : rows.length) > shown && <button type="button" className="np-addline" onClick={() => setShown((n) => n + PAGE)}><Ic n="down" /> {rows.length - shown} satır daha · göster</button>}
      {canEdit && <button type="button" className="np-addline" onClick={() => d.addRow({ focus: true })}><Ic n="plus" /> Yeni satır</button>}
    </>
  );
}

/* ----------------------------------- kart ----------------------------------- */

const Facts = ({ d, row, skip, max = 6 }) => {
  const shown = d.columns.filter((p) => p.id !== skip && (p.type === "checkbox" ? valueOf(row, p) : !isEmpty(valueOf(row, p)))).slice(0, max);
  return shown.length ? <div className="np-facts">{shown.map((p) => <span key={p.id} className="np-fact" title={p.name}>{p.type === "checkbox" && <small>{p.name}</small>}<CellValue property={p} row={row} refs={d.refs} /></span>)}</div> : null;
};

export function BoardView({ d }) {
  const property = boardProperty(d.view, d.properties);
  const groups = useMemo(() => (property ? groupRows(d.rows, property, d.refs) : []), [d.rows, property, d.refs]);
  const [drag, setDrag] = useState(null); // { row, from }
  const [over, setOver] = useState(null);
  const [adding, setAdding] = useState(null);
  const [limit, setLimit] = useState(50);
  if (!property) return <div className="np-empty"><Ic n="board" /><strong>Pano için bir durum sütunu gerekir</strong><p>Kartlar bu sütuna göre dizilir ve sürüklenerek taşınır.</p>{d.canEdit && <button type="button" className="np-addline" onClick={() => d.addProperty("status")}><Ic n="plus" /> Durum sütunu ekle</button>}</div>;
  const move = (row, from, g) => { if (String(from) !== String(g.key)) d.saveCell(row, property, moveValue(row, property, from, g)); };
  return (
    <div className="np-board">
      {groups.map((g) => (
        <section key={g.key || "none"} className={`np-col np-c-${g.color}${over === g.key ? " is-over" : ""}`} aria-label={`${g.label}, ${g.rows.length} kart`}
          onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(g.key); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }} onDrop={(e) => { e.preventDefault(); setOver(null); if (drag) move(drag.row, drag.from, g); setDrag(null); }}>
          <header><span className={`np-pill np-c-${g.color}`}>{property.type === "status" && <i className="np-dot" />}{g.label}</span><small>{g.rows.length}</small>{d.canEdit && <button type="button" className="np-ib" onClick={() => setAdding(g.key)} aria-label={`${g.label} sütununa kart ekle`}><Ic n="plus" /></button>}</header>
          {adding === g.key && <TitleInput row={{ title: "" }} className="np-input" onSave={(title) => d.addRow({ title, group: g, property })} onDone={() => setAdding(null)} />}
          {g.rows.slice(0, limit).map((row) => (
            <article key={row.id} className={`np-card${drag?.row.id === row.id ? " is-dragging" : ""}`} draggable={d.canEdit} tabIndex={0} aria-label={titleOf(row)} onDragStart={(e) => { setDrag({ row, from: g.key }); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", titleOf(row)); }} onDragEnd={() => { setDrag(null); setOver(null); }} onClick={() => d.openRow(row)} onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === "Enter") d.openRow(row); }}>
              <div className="np-card__head"><strong>{row.emoji ? `${row.emoji} ` : ""}{titleOf(row)}</strong><Menu label={`${titleOf(row)} işlemleri`} items={rowMenu(d, row, d.canEdit ? [{ heading: "Taşı" }, ...groups.filter((x) => x.key !== g.key).map((x) => ({ label: x.label, key: `m${x.key}`, icon: "rightArrow", onSelect: () => move(row, g.key, x) }))] : [])} /></div>
              <Facts d={d} row={row} skip={property.id} />
            </article>
          ))}
          {g.rows.length > limit && <button type="button" className="np-addline" onClick={() => setLimit((n) => n + 100)}>{g.rows.length - limit} kart daha</button>}
          {d.canEdit && adding !== g.key && <button type="button" className="np-addline" onClick={() => setAdding(g.key)}><Ic n="plus" /> Yeni</button>}
        </section>
      ))}
    </div>
  );
}

/* ---------------------------------- takvim ---------------------------------- */

const WEEK = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
export function CalendarView({ d }) {
  const property = dateProperty(d.view, d.properties);
  const [month, setMonth] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const [day, setDay] = useState(() => dayKey(new Date()));
  const [adding, setAdding] = useState(null);
  const [drag, setDrag] = useState(null);
  const byDay = useMemo(() => { const m = new Map(); if (property) d.rows.forEach((r) => { const v = valueOf(r, property); if (v) { const k = String(v).slice(0, 10); m.set(k, [...(m.get(k) || []), r]); } }); return m; }, [d.rows, property]);
  if (!property) return <div className="np-empty"><Ic n="calendar" /><strong>Takvim için bir tarih sütunu gerekir</strong>{d.canEdit && <button type="button" className="np-addline" onClick={() => d.addProperty("date")}><Ic n="plus" /> Tarih sütunu ekle</button>}</div>;
  const canMove = d.canEdit && property.type === "date";
  const days = monthDays(month.getFullYear(), month.getMonth());
  const go = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const undated = d.rows.filter((r) => isEmpty(valueOf(r, property)));
  const add = (key, title) => d.addRow({ title, props: { [property.id]: key } });
  const chip = (row) => <button key={row.id} type="button" className="np-calchip" draggable={canMove} onDragStart={(e) => { setDrag(row); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", titleOf(row)); }} onDragEnd={() => setDrag(null)} onClick={(e) => { e.stopPropagation(); d.openRow(row); }}>{String(valueOf(row, property)).length > 10 && <small>{String(valueOf(row, property)).slice(11, 16)}</small>}{row.emoji ? `${row.emoji} ` : ""}{titleOf(row)}</button>;
  return (
    <div className="np-cal">
      <header className="np-cal__head">
        <strong>{month.toLocaleDateString("tr-TR", { month: "long", year: "numeric" })}</strong><span className="np-grow" />
        <button type="button" className="np-ib" onClick={() => go(-1)} aria-label="Önceki ay"><Ic n="left" /></button>
        <button type="button" className="np-tb" onClick={() => { const n = new Date(); setMonth(new Date(n.getFullYear(), n.getMonth(), 1)); setDay(dayKey(n)); }}>Bugün</button>
        <button type="button" className="np-ib" onClick={() => go(1)} aria-label="Sonraki ay"><Ic n="right" /></button>
      </header>
      <div className="np-cal__grid">
        {WEEK.map((w) => <span key={w} className="np-cal__wd">{w}</span>)}
        {days.map((x) => {
          const list = byDay.get(x.key) || [];
          return (
            <div key={x.key} className={`np-day${x.inMonth ? "" : " is-out"}${x.today ? " is-today" : ""}${day === x.key ? " is-sel" : ""}`} onClick={() => setDay(x.key)} onDragOver={(e) => { if (drag) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); if (drag) d.saveCell(drag, property, moveToDay(valueOf(drag, property), x.key)); setDrag(null); }}>
              <div className="np-day__top"><button type="button" className="np-day__num" onClick={() => setDay(x.key)} aria-label={`${formatDay(x.key)}, ${list.length} kayıt`}>{x.day}</button>{canMove && <button type="button" className="np-ib np-day__add" onClick={(e) => { e.stopPropagation(); setDay(x.key); setAdding(x.key); }} aria-label={`${formatDay(x.key)} gününe ekle`}><Ic n="plus" /></button>}</div>
              {adding === x.key && <span className="np-hide-phone"><TitleInput row={{ title: "" }} onSave={(t) => add(x.key, t)} onDone={() => setAdding(null)} /></span>}
              <div className="np-day__list">{list.slice(0, 4).map(chip)}{list.length > 4 && <small className="np-muted">+{list.length - 4} kayıt</small>}</div>
            </div>
          );
        })}
      </div>
      <section className="np-daylist" aria-label="Seçili gün">
        <h4>{formatDay(day)}{canMove && <button type="button" className="np-ib" onClick={() => setAdding(`list:${day}`)} aria-label="Bu güne ekle"><Ic n="plus" /></button>}</h4>
        {adding === `list:${day}` && <TitleInput row={{ title: "" }} onSave={(t) => add(day, t)} onDone={() => setAdding(null)} />}
        {(byDay.get(day) || []).map(chip)}
        {!(byDay.get(day) || []).length && <p className="np-muted">Bu günde kayıt yok.</p>}
      </section>
      {undated.length > 0 && <details className="np-undated"><summary>Tarihsiz {undated.length} kayıt</summary><div>{undated.slice(0, 60).map(chip)}</div></details>}
    </div>
  );
}

/* ------------------------------- liste ve galeri ------------------------------- */

export function ListView({ d }) {
  const [shown, setShown] = useState(PAGE);
  const [adding, setAdding] = useState(false);
  const item = (row) => (
    <li key={row.id}><div className="np-li" tabIndex={0} role="button" aria-label={titleOf(row)} onClick={() => d.openRow(row)} onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === "Enter") d.openRow(row); }}>
      <span className="np-emoji">{row.emoji || <Ic n="page" />}</span><strong className={row.title ? "" : "np-muted"}>{titleOf(row)}</strong><Facts d={d} row={row} max={5} /><Menu label={`${titleOf(row)} işlemleri`} items={rowMenu(d, row)} />
    </div></li>
  );
  return (
    <>
      {(d.groups || [{ key: "all", rows: d.rows }]).map((g) => <section key={g.key || "none"}>{d.groups && <h4 className="np-listhead"><span className={`np-pill np-c-${g.color}`}>{g.label}</span><small>{g.rows.length}</small></h4>}<ul className="np-list">{g.rows.slice(0, shown).map(item)}</ul></section>)}
      {d.rows.length > shown && <button type="button" className="np-addline" onClick={() => setShown((n) => n + PAGE)}>{d.rows.length - shown} satır daha</button>}
      {adding && <TitleInput row={{ title: "" }} onSave={(title) => d.addRow({ title })} onDone={() => setAdding(false)} />}
      {d.canEdit && !adding && <button type="button" className="np-addline" onClick={() => setAdding(true)}><Ic n="plus" /> Yeni satır</button>}
    </>
  );
}

export function GalleryView({ d }) {
  const [shown, setShown] = useState(60);
  return (
    <>
      <div className="np-gallery">
        {d.rows.slice(0, shown).map((row) => (
          <article key={row.id} className="np-gcard" tabIndex={0} aria-label={titleOf(row)} onClick={() => d.openRow(row)} onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === "Enter") d.openRow(row); }}>
            <div className="np-gcard__cover" style={coverStyle(row.cover) || undefined}>{!row.cover && (row.excerpt ? <p>{row.excerpt}</p> : <span>{row.emoji || <Ic n="page" />}</span>)}</div>
            <div className="np-gcard__body"><div className="np-card__head"><strong>{row.emoji ? `${row.emoji} ` : ""}{titleOf(row)}</strong><Menu label={`${titleOf(row)} işlemleri`} items={rowMenu(d, row)} /></div><Facts d={d} row={row} /></div>
          </article>
        ))}
        {d.canEdit && <button type="button" className="np-gcard np-gcard--new" onClick={() => d.addRow({ open: true })}><Ic n="plus" /> Yeni</button>}
      </div>
      {d.rows.length > shown && <button type="button" className="np-addline" onClick={() => setShown((n) => n + 60)}>{d.rows.length - shown} kart daha</button>}
    </>
  );
}
