// Ajanda görünüm parçaları (masaüstü): sürüklenebilir saat ızgarası (taşı, uzat, boş
// alanda aralık seç), yıl görünümü, mini takvim, hızlı ekleme, "yalnız bu / hepsi"
// sorusu, takvim dosyası alma, kişi seçici. Web karşılığı: tools/AgendaViews.js.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, Modal, Spinner } from "../../components/ui";
import { post } from "../../api";
import { formatDate, formatTime, isoDay } from "../../lib/helpers";
import { isProjectItem } from "../../lib/projectAgenda";
import {
  CATEGORIES, RECURRENCES, WEEKDAYS, atMinute, categoryOf, colorOf, isRecurring, itemsOnDay, layoutDay, monthGrid, parseIcs, parseQuick, sameDay, snap, startOfDay, timeBox,
} from "../../lib/agendaUtils";
import "./agenda.css";

const HOUR_PX = 46;
const PX = HOUR_PX / 60;
const clock = (minutes) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/* -------------------------------- saat ızgarası -------------------------------- */

/**
 * Etkinlik gövdesinden sürüklenince taşınır (hafta görünümünde günler arası), alt
 * kenarından çekilince uzar; boş alanda sürüklenince yeni aralık seçilir.
 * Dokunmatikte kaydırma korunur: sürükleme yalnız fare / kalemle başlar.
 */
export const TimeGrid = ({ days, items, onCreate, onOpen, onChange, renderAllDay }) => {
  const scrollRef = useRef(null);
  const colsRef = useRef(null);
  const [now, setNow] = useState(() => new Date());
  const [drag, setDrag] = useState(null); // { kind, item, day, top, height }
  const dragRef = useRef(null);
  const suppressClick = useRef(false);
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = HOUR_PX * 7.5;
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const pointAt = (event) => {
    const rect = colsRef.current.getBoundingClientRect();
    const col = Math.max(0, Math.min(days.length - 1, Math.floor(((event.clientX - rect.left) / rect.width) * days.length)));
    return { col, minute: Math.max(0, Math.min(1440, (event.clientY - rect.top) / PX)) };
  };
  const begin = (event, kind, day, item) => {
    if (event.button !== 0 || event.pointerType === "touch") return;
    event.stopPropagation();
    const p = pointAt(event);
    const box = item ? timeBox(item, day) : { top: Math.floor(p.minute / 30) * 30, height: 30 };
    const start = { kind, item, x: event.clientX, y: event.clientY, from: p, box, day, moved: false };
    dragRef.current = start;
    const move = (e) => {
      const d = dragRef.current;
      if (!d) return;
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
      d.moved = true;
      e.preventDefault();
      const q = pointAt(e);
      let next;
      if (kind === "move") next = { day: days[q.col], top: Math.max(0, Math.min(1440 - 15, snap(d.box.top + q.minute - d.from.minute))), height: d.box.height };
      else if (kind === "resize") next = { day: d.day, top: d.box.top, height: Math.max(15, snap(q.minute) - d.box.top) };
      else {
        const a = Math.floor(d.from.minute / 15) * 15;
        const b = snap(q.minute);
        next = { day: d.day, top: Math.min(a, b), height: Math.max(15, Math.abs(b - a)) };
      }
      d.next = next;
      setDrag({ kind, item, ...next });
    };
    const finish = (cancel) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("keydown", key, true);
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!d?.moved) return;
      suppressClick.current = true;
      window.setTimeout(() => { suppressClick.current = false; }, 0);
      if (cancel || !d.next) return;
      const from = atMinute(d.next.day, d.next.top);
      const to = atMinute(d.next.day, d.next.top + d.next.height);
      if (kind === "create") onCreate(d.next.day, null, { start: from, end: to, x: cancel ? 0 : d.lastX, y: d.lastY });
      else if (kind === "move") {
        const length = item.occurrence_end ? new Date(item.occurrence_end) - new Date(item.occurrence_start) : null;
        onChange(item, { start_at: from.toISOString(), end_at: length == null ? null : new Date(from.getTime() + length).toISOString() });
      } else onChange(item, { start_at: item.occurrence_start, end_at: to.toISOString() });
    };
    const up = (e) => { if (dragRef.current) { dragRef.current.lastX = e.clientX; dragRef.current.lastY = e.clientY; } finish(false); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); finish(true); } };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("keydown", key, true);
  };

  const hours = Array.from({ length: 24 }, (_, h) => h);
  const editable = (item) => item.source === "event";
  return (
    <div className={`ag-time ag-time--${days.length}${drag ? " is-dragging" : ""}`}>
      <div className="ag-time__head">
        <span />
        {days.map((day) => (
          <div key={day.toISOString()} className={`ag-time__day${sameDay(day, now) ? " is-today" : ""}`}>
            <span>{WEEKDAYS[(day.getDay() + 6) % 7]}</span>
            <strong>{day.getDate()}</strong>
            <div className="ag-time__allday">{renderAllDay(day)}</div>
          </div>
        ))}
      </div>
      <div className="ag-time__scroll" ref={scrollRef}>
        <div className="ag-time__grid" style={{ height: HOUR_PX * 24 }}>
          <div className="ag-time__hours">{hours.map((h) => <span key={h} style={{ top: h * HOUR_PX }}>{clock(h * 60)}</span>)}</div>
          <div className="ag-time__cols" ref={colsRef}>
            {days.map((day) => {
              const timed = itemsOnDay(items, day).filter((item) => !item.all_day && item.source !== "todo");
              const layout = layoutDay(timed, day);
              return (
                <div
                  key={day.toISOString()}
                  className="ag-time__col"
                  onPointerDown={(event) => begin(event, "create", day, null)}
                  onClick={(event) => {
                    if (suppressClick.current) return;
                    const minute = Math.floor(pointAt(event).minute / 30) * 30;
                    onCreate(day, null, { start: atMinute(day, minute), end: atMinute(day, minute + 60), x: event.clientX, y: event.clientY });
                  }}
                >
                  {hours.map((h) => <span key={h} className="ag-time__line" style={{ top: h * HOUR_PX }} />)}
                  {sameDay(day, now) && <span className="ag-time__now" style={{ top: (now.getHours() * 60 + now.getMinutes()) * PX }} aria-hidden="true" />}
                  {timed.map((item) => {
                    const box = timeBox(item, day);
                    const { col, cols } = layout.get(item.occurrence_key) || { col: 0, cols: 1 };
                    const endsHere = !item.occurrence_end || sameDay(new Date(item.occurrence_end), day);
                    return (
                      <div
                        key={item.occurrence_key}
                        className={`ag-block${isProjectItem(item) ? " ag-block--project" : ""}${drag?.item?.occurrence_key === item.occurrence_key ? " is-ghost" : ""}${editable(item) ? " is-movable" : ""}`}
                        style={{ top: box.top * PX, height: Math.max(22, box.height * PX - 2), "--chip": colorOf(item), left: `calc(${(col / cols) * 100}% + 3px)`, width: `calc(${100 / cols}% - 6px)`, right: "auto" }}
                        onPointerDown={(event) => (editable(item) ? begin(event, "move", day, item) : event.stopPropagation())}
                        onClick={(event) => event.stopPropagation()}
                      >
                        <button type="button" className="ag-block__btn" onClick={(event) => { event.stopPropagation(); if (!suppressClick.current) onOpen(item); }} aria-label={`${item.title}, ${formatTime(item.occurrence_start)}`}>
                          <strong>{item.title}</strong>
                          <span>{formatTime(item.occurrence_start)}{item.occurrence_end ? ` – ${formatTime(item.occurrence_end)}` : ""}</span>
                          {item.location && box.height >= 60 && <span><Icon name="map" size={14} /> {item.location}</span>}
                        </button>
                        {editable(item) && endsHere && <span className="ag-block__grip" onPointerDown={(event) => begin(event, "resize", day, item)} aria-hidden="true" title="Süreyi uzat" />}
                      </div>
                    );
                  })}
                  {drag && sameDay(drag.day, day) && (
                    <div className="ag-block ag-block--drag" style={{ top: drag.top * PX, height: Math.max(18, drag.height * PX - 2), "--chip": drag.item ? colorOf(drag.item) : "var(--tool)" }}>
                      <strong>{drag.item?.title || "Yeni etkinlik"}</strong><span>{clock(drag.top)} – {clock(drag.top + drag.height)}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------- yıl ve mini takvim -------------------------------- */

/** Tek ayın küçük takvimi; dolu günlerin altında nokta. */
export const MiniMonth = ({ year, month, items, selected, onPick, onTitle, nav }) => {
  const today = new Date();
  const days = useMemo(() => monthGrid(year, month), [year, month]);
  const counts = useMemo(() => {
    const map = new Map();
    for (const item of items || []) {
      const key = isoDay(new Date(item.occurrence_start));
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [items]);
  const name = new Date(year, month, 1).toLocaleDateString("tr-TR", nav ? { month: "long", year: "numeric" } : { month: "long" });
  return (
    <section className="ag-minimonth" aria-label={name}>
      <header>
        {onTitle ? <button type="button" onClick={onTitle}>{name}</button> : <strong>{name}</strong>}
        {nav && <span><button type="button" className="icon-btn icon-btn--xs" onClick={() => nav(-1)} aria-label="Önceki ay"><Icon name="chevronLeft" size={14} /></button><button type="button" className="icon-btn icon-btn--xs" onClick={() => nav(1)} aria-label="Sonraki ay"><Icon name="chevronRight" size={14} /></button></span>}
      </header>
      <div className="ag-minimonth__grid">
        {WEEKDAYS.map((d) => <small key={d} aria-hidden="true">{d.slice(0, 2)}</small>)}
        {days.map((day) => {
          const outside = day.getMonth() !== month;
          const n = outside ? 0 : counts.get(isoDay(day)) || 0;
          return outside ? <span key={day.toISOString()} /> : (
            <button key={day.toISOString()} type="button" className={`${sameDay(day, today) ? "is-today " : ""}${selected && sameDay(day, selected) ? "is-selected " : ""}${n ? `has-${Math.min(3, n)}` : ""}`} onClick={() => onPick(day)} aria-label={`${formatDate(day, { day: "numeric", month: "long" })}${n ? `, ${n} etkinlik` : ""}`}>{day.getDate()}</button>
          );
        })}
      </div>
    </section>
  );
};

export const YearView = ({ year, items, onPick, onMonth }) => (
  <div className="ag-year">
    {Array.from({ length: 12 }, (_, m) => <MiniMonth key={m} year={year} month={m} items={items} onPick={onPick} onTitle={() => onMonth(m)} />)}
  </div>
);

/* --------------------------------- hızlı ekleme --------------------------------- */

const quickLabel = (q) => {
  const day = formatDate(q.start, { weekday: "short", day: "numeric", month: "short" });
  const when = q.all_day ? "tüm gün" : `${formatTime(q.start)}${q.end ? ` – ${formatTime(q.end)}` : ""}`;
  return `${day} · ${when}${q.recurrence !== "none" ? ` · ${RECURRENCES.find((r) => r.key === q.recurrence)?.label.toLocaleLowerCase("tr-TR")}` : ""}${q.location ? ` · ${q.location}` : ""}`;
};
export const quickPayload = (q) => ({
  title: q.title, category: q.category, location: q.location, all_day: q.all_day, start_at: q.start.toISOString(),
  end_at: q.all_day ? new Date(q.start.getFullYear(), q.start.getMonth(), q.start.getDate(), 23, 59).toISOString() : q.end?.toISOString() || null,
  recurrence: q.recurrence, remind_minutes: q.remind_minutes,
});

/** Boş alana tıklayınca açılan küçük kutu: başlık yaz, Enter. */
export const QuickPop = ({ slot, onSave, onMore, onClose }) => {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ref = useRef(null);
  const parsed = useMemo(() => {
    const q = parseQuick(text, { base: slot.start });
    // Seçilen aralık korunur: yalnız başlık yazıldıysa bitiş de tıklanan yerden gelir.
    return q.found ? q : { ...q, start: slot.start, end: slot.end, all_day: Boolean(slot.all_day) };
  }, [text, slot]);
  useEffect(() => {
    const onDown = (e) => { if (!ref.current?.contains(e.target)) onClose(); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [onClose]);
  const width = 320;
  const style = { left: Math.max(12, Math.min(window.innerWidth - width - 12, slot.x + 10)), top: Math.max(12, Math.min(window.innerHeight - 200, slot.y - 40)), width };
  const save = async (e) => {
    e.preventDefault();
    if (!parsed.title) return;
    setBusy(true);
    const err = await onSave(quickPayload(parsed));
    if (err) { setError(err); setBusy(false); }
  };
  return createPortal(
    <div className="ag-poplayer" style={{ "--tool": "#6366f1" }}>
    <form ref={ref} className="ag-quickpop" style={style} onSubmit={save} role="dialog" aria-label="Hızlı etkinlik" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Etkinlik adı" aria-label="Etkinlik adı" maxLength={200} />
      <p><span className="ag-dot" style={{ background: categoryOf(parsed.category).color }} /> {quickLabel(parsed)}</p>
      {error && <p className="ag-quickpop__error" role="alert">{error}</p>}
      <footer>
        <button type="button" className="btn btn--sm" onClick={() => onMore(parsed)}>Ayrıntılar</button>
        <button type="submit" className="btn btn--sm btn--primary" disabled={busy || !parsed.title}>Ekle</button>
      </footer>
    </form>
    </div>,
    document.body,
  );
};

/** Tek satırla ekleme: "yarın 14:00 saha toplantısı @Eryaman". */
export const QuickLine = ({ onSave, onMore }) => {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const parsed = useMemo(() => (text.trim() ? parseQuick(text) : null), [text]);
  const save = async (e) => {
    e.preventDefault();
    if (!parsed?.title) return;
    if (!parsed.found) { onMore(parsed); setText(""); return; }
    setBusy(true);
    setError("");
    const err = await onSave(quickPayload(parsed));
    if (err) setError(err); else setText("");
    setBusy(false);
  };
  return (
    <form className="ag-quick" onSubmit={save}>
      <Icon name="zap" size={14} />
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Hızlı ekle: yarın 14:00 saha toplantısı" aria-label="Tek satırla etkinlik ekle" maxLength={240} />
      {parsed?.title && <span className="ag-quick__hint" aria-live="polite">{error || (parsed.found ? quickLabel(parsed) : "Gün ve saat seçilecek")}</span>}
      {parsed?.title && <button type="submit" className="btn btn--sm" disabled={busy}>Ekle</button>}
    </form>
  );
};

/* -------------------------------- tekrar kapsamı -------------------------------- */

/** Tekrarlanan etkinlikte değişiklik / silme kapsamı. */
export const ScopeDialog = ({ verb = "Değiştir", item, onPick, onClose }) => (
  <Modal title={`Tekrarlanan etkinlik: ${verb.toLocaleLowerCase("tr-TR")}`} width={400} onClose={onClose}>
    <p className="muted ag-scope__text"><strong>{item.title}</strong> · {formatDate(item.occurrence_start, { weekday: "long", day: "numeric", month: "long" })}</p>
    <div className="ag-scope">
      <button type="button" autoFocus onClick={() => onPick("one")}><Icon name="calendar" size={14} /><span>Yalnız bu</span></button>
      <button type="button" onClick={() => onPick("following")}><Icon name="skip" size={14} /><span>Bu ve sonrakiler</span></button>
      <button type="button" onClick={() => onPick("all")}><Icon name="rotate" size={14} /><span>Hepsi</span></button>
    </div>
  </Modal>
);

/* ------------------------------ takvim dosyası alma ------------------------------ */

export const IcsImport = ({ file, onClose, onDone }) => {
  const [items, setItems] = useState(null);
  const [off, setOff] = useState(() => new Set());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (file.size > 5 * 1024 * 1024) { setError("Dosya 5 MB'tan büyük."); setItems([]); return; }
    file.text().then((t) => { const list = parseIcs(t).sort((a, b) => a.start_at.localeCompare(b.start_at)); setItems(list); if (!list.length) setError("Bu dosyada etkinlik bulunamadı."); }).catch(() => { setItems([]); setError("Dosya okunamadı."); });
  }, [file]);
  const chosen = (items || []).filter((_, i) => !off.has(i));
  const upcoming = (items || []).some((x) => new Date(x.start_at) < startOfDay(new Date()) && x.recurrence === "none");
  const run = async () => {
    setBusy(true);
    setError("");
    let created = 0; let skipped = 0;
    for (let i = 0; i < chosen.length; i += 500) {
      const res = await post("/api/tools/events/import", { items: chosen.slice(i, i + 500) }); // eslint-disable-line no-await-in-loop
      if (!res.ok) { setError(res.error?.message || "Etkinlikler aktarılamadı."); setBusy(false); return; }
      created += res.data.created; skipped += res.data.skipped + (res.data.errors || 0);
    }
    onDone({ created, skipped });
  };
  return (
    <Modal title="Takvim dosyasından al" onClose={onClose} width={640} footer={(
      <>
        {upcoming && <button type="button" className="btn" onClick={() => setOff(new Set(items.map((x, i) => (new Date(x.start_at) < startOfDay(new Date()) && x.recurrence === "none" ? i : -1)).filter((i) => i >= 0)))}>Geçmişi çıkar</button>}
        <span className="spacer" />
        <button type="button" className="btn" onClick={onClose}>Vazgeç</button>
        <button type="button" className="btn btn--primary" onClick={run} disabled={busy || !chosen.length}>{busy ? "Aktarılıyor…" : `${chosen.length} etkinliği al`}</button>
      </>
    )}>
      {error && <p className="ag-quickpop__error" role="alert">{error}</p>}
      {items == null ? <Spinner /> : (
        <ul className="ag-import">
          {items.slice(0, 300).map((x, i) => (
            <li key={`${x.start_at}${x.title}${i}`}>
              <label>
                <input type="checkbox" checked={!off.has(i)} onChange={() => setOff((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; })} />
                <span><strong>{x.title}</strong><small>{formatDate(x.start_at)}{x.all_day ? "" : ` ${formatTime(x.start_at)}`}{isRecurring(x) ? ` · ${RECURRENCES.find((r) => r.key === x.recurrence)?.label}` : ""}{x.location ? ` · ${x.location}` : ""}</small></span>
              </label>
            </li>
          ))}
          {items.length > 300 && <li className="muted">ve {items.length - 300} etkinlik daha</li>}
        </ul>
      )}
    </Modal>
  );
};

/* ---------------------------------- kişi seçici ---------------------------------- */

/** Rehberden kişi ekleme: yaz, listeden seç; seçilenler çip olur. */
export const ContactPicker = ({ contacts, value = [], onChange, max = 20 }) => {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const lower = (s) => String(s || "").toLocaleLowerCase("tr-TR");
  const matches = contacts.filter((c) => !value.includes(Number(c.id)) && (!q.trim() || lower(`${c.name} ${c.company || ""}`).includes(lower(q.trim())))).slice(0, 6);
  const add = (c) => { onChange([...value, Number(c.id)].slice(0, max)); setQ(""); };
  return (
    <div className="ag-people">
      {value.map((id) => {
        const c = contacts.find((x) => Number(x.id) === Number(id));
        return c ? <span key={id} className="ag-person">{c.name}<button type="button" onClick={() => onChange(value.filter((x) => x !== id))} aria-label={`${c.name} kişisini çıkar`}>×</button></span> : null;
      })}
      <input
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && q.trim()) { e.preventDefault(); if (matches[0]) add(matches[0]); }
          if (e.key === "Backspace" && !q && value.length) onChange(value.slice(0, -1));
        }}
        placeholder={value.length ? "" : "Rehberden kişi ekle"}
        aria-label="Rehberden kişi ekle"
      />
      {open && matches.length > 0 && <ul>{matches.map((c) => <li key={c.id}><button type="button" onMouseDown={(e) => { e.preventDefault(); add(c); }}>{c.name}{c.company && <small>{c.company}</small>}</button></li>)}</ul>}
    </div>
  );
};

/** Etkinlik rengi: boşsa türün rengi. */
export const ColorPick = ({ value, category, onChange }) => (
  <div className="ag-colors" role="radiogroup" aria-label="Renk">
    {[{ c: "", name: "Türün rengi" }, ...[...CATEGORIES.map((x) => x.color), "#475569"].map((c) => ({ c, name: c }))].map(({ c, name }) => (
      <button key={name} type="button" role="radio" aria-checked={(value || "") === c} aria-label={name} title={name} style={{ background: c || categoryOf(category).color }} className={`${(value || "") === c ? "is-on" : ""}${c ? "" : " is-auto"}`} onClick={() => onChange(c)} />
    ))}
  </div>
);
