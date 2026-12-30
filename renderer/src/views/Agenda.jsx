// Ajanda: ay / hafta / gün / yıl / liste görünümü. Etkinlikler sürüklenerek taşınır ve
// uzatılır; tek satırla ya da boş yere tıklayarak eklenir, tekrarlananda kapsam sorulur; son tarihli görevler de takvimde görünür. Mac Takvim'ine .ics
// olarak aktarılabilir. Hatırlatmalar uygulama kapalıyken de bildirim olur.
// Projelerdeki tarihler (adımlar, son tarihler, proje başlangıç/bitiş, soru
// son tarihleri, görüşme takipleri) proje rengiyle, şerit ve simgeyle görünür;
// tıklayınca projeye gider. "Projeler" düğmesiyle açılıp kapanır.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Empty, ErrorNote, Field, Icon, Modal, OfflineNote, Segmented, ViewHeader, useConfirm, useResult, useToast } from "../components/ui";
import { del, get, patch, post, tempId, useCommand, useDebounced, useResource } from "../api";
import ExportButton from "../components/ExportButton";
import { agendaReport } from "../lib/export/reports";
import {
  CATEGORIES, RECURRENCES, REMINDERS, WEEKDAYS, addDays, buildIcs, categoryOf, colorOf, eventPayload, findConflicts, isRecurring, itemsOnDay,
  monthGrid, movedToDay, rangeFor, sameDay, seriesTimes, shiftCursor, startOfDay, titleFor, weekDays,
} from "../lib/agendaUtils";
import { ContactPicker, IcsImport, MiniMonth, QuickLine, QuickPop, ScopeDialog, TimeGrid, YearView } from "./agenda/parts";
import { formatTime, isoDay, localInput, formatDate } from "../lib/helpers";
import { bandsOnDay, isProjectItem, periodBands, projectKindOf, projectLegend, projectRoute, projectSubtitle, spanPart, visibleProjectItems } from "../lib/projectAgenda";
import "./projects/timeline/timeline.css";
import "./agendaProjects.css";

const readJson = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const writeJson = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* yoksay */ } };


export default function Agenda({ arg, argSeq, go }) {
  const [view, setView] = useState(() => localStorage.getItem("agenda:view") || "month");
  const [cursor, setCursor] = useState(() => new Date());
  const [editing, setEditing] = useState(arg === "new" ? { draft: {} } : null);
  const [showTodos, setShowTodos] = useState(true);
  const [showProjects, setShowProjectsState] = useState(() => readJson("agenda:projects", true));
  const [hiddenProjects, setHiddenProjectsState] = useState(() => readJson("agenda:hiddenProjects", []));
  const setShowProjects = (v) => { setShowProjectsState(v); writeJson("agenda:projects", v); };
  const toggleProject = (id) => setHiddenProjectsState((cur) => { const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]; writeJson("agenda:hiddenProjects", next); return next; });
  const result = useResult();
  const toast = useToast();
  const [slot, setSlot] = useState(null); // hızlı ekleme kutusu
  const [scopeAsk, setScopeAsk] = useState(null); // { item, payload | null (sil) }
  const [icsFile, setIcsFile] = useState(null);
  const [query, setQuery] = useState("");
  const [hidden, setHiddenState] = useState(() => readJson("agenda:hidden", []));
  const toggleCategory = (key) => setHiddenState((cur) => { const next = cur.includes(key) ? cur.filter((x) => x !== key) : [...cur, key]; writeJson("agenda:hidden", next); return next; });
  const icsRef = useRef(null);
  const searchRef = useRef(null);
  const q = useDebounced(query.trim(), 250);
  const found = useResource("/api/tools/search", { q, type: "event", limit: 50 }, { enabled: q.length > 1 });
  // Ajanda açıkken paletten "Yeni etkinlik" seçilince.
  useEffect(() => {
    if (arg === "new") setEditing({ draft: {} });
    // Aramadan gelen etkinlik: o güne gidilir.
    else if (arg?.date && !Number.isNaN(Date.parse(arg.date))) { setCursor(new Date(arg.date)); setView("day"); }
  }, [arg, argSeq]);
  const range = useMemo(() => rangeFor(view, cursor), [view, cursor]);
  const data = useResource("/api/tools/events", { from: range.from.toISOString(), to: range.to.toISOString(), todos: showTodos ? undefined : "0" });

  const legend = useMemo(() => projectLegend(data.data?.projects || []), [data.data]);
  // Proje takvimi dönemleri ay görünümünde arka plan şeridi (Projeler düğmesi ve açıklama listesiyle gizlenir).
  const bands = useMemo(() => periodBands(data.data?.project_periods || [], { show: showProjects, hidden: hiddenProjects }), [data.data, showProjects, hiddenProjects]);
  const openBand = (period) => go("projects", { id: Number(period.project?.id ?? period.project_id), tab: "timeline" });
  const items = useMemo(() => [
    ...(data.data?.items || []).filter((x) => !hidden.includes(x.category)),
    ...(showTodos ? data.data?.todos || [] : []),
    ...visibleProjectItems(data.data?.projects || [], { show: showProjects, hidden: hiddenProjects }),
  ], [data.data, showTodos, showProjects, hiddenProjects, hidden]);
  const today = new Date();

  const changeView = (v) => { setView(v); try { localStorage.setItem("agenda:view", v); } catch { /* yoksay */ } };
  useCommand("find", () => searchRef.current?.focus());
  useCommand("new", () => setEditing({ draft: {} }));
  useCommand("export", () => exportIcs());

  const open = (item) => {
    if (item.source === "todo") { go(`todos:${item.id}`); return; }
    if (isProjectItem(item)) { go("projects", projectRoute(item.link)); return; }
    setEditing({ item });
  };

  // Sürükleme sonucu: tekrarlanmıyorsa hemen kaydedilir, tekrarlanıyorsa kapsam sorulur.
  const changeTimes = async (item, times) => {
    if (item.source !== "event" || (times.start_at === item.occurrence_start && times.end_at === (item.occurrence_end || null))) return;
    if (isRecurring(item)) { setScopeAsk({ item, payload: times }); return; }
    data.setData((d) => ({ ...d, items: d.items.map((x) => (x.id === item.id ? { ...x, ...times, occurrence_start: times.start_at, occurrence_end: times.end_at } : x)) }));
    if (!result(await patch(`/api/tools/events/${item.id}`, times), "Etkinlik taşındı.")) data.reload({ quiet: true });
  };
  const applyScope = async (scope) => {
    const { item, payload } = scopeAsk;
    setScopeAsk(null);
    const url = `/api/tools/events/${item.id}`;
    const res = scope === "all"
      ? payload ? await patch(url, { ...payload, ...seriesTimes(item, payload) }) : await del(url)
      : await post(`${url}/detach`, { occurrence_start: item.occurrence_start, scope, ...(payload ? { item: payload } : {}) });
    if (result(res, payload ? "Etkinlik güncellendi." : "Etkinlik silindi.")) setEditing(null);
    data.reload({ quiet: true });
  };
  const quickSave = async (body) => {
    const res = await post("/api/tools/events", body, { tempId: tempId() });
    if (!res.ok) return res.error?.message || "Etkinlik eklenemedi.";
    setSlot(null);
    const day = startOfDay(new Date(body.start_at));
    if (day < range.from || day > range.to) setCursor(day);
    toast(`Eklendi: ${body.title}, ${formatDate(body.start_at, { day: "numeric", month: "long" })}${body.all_day ? "" : ` ${formatTime(body.start_at)}`}`, { tone: "success" });
    data.reload({ quiet: true });
    return "";
  };
  const openQuick = (quick) => { setSlot(null); setEditing({ draft: { quick } }); };

  const exportIcs = async () => {
    const events = (data.data?.items || []).filter((x) => x.source === "event");
    if (!events.length) return;
    const res = await window.elitlig.files.save(`Elitlig-Ajanda-${isoDay(range.from)}.ics`, buildIcs(events), [{ name: "Takvim", extensions: ["ics"] }]);
    if (res.ok) window.elitlig.files.reveal(res.path);
  };

  return (
    <div className="view view--agenda">
      <ViewHeader icon="calendar" title={titleFor(view, cursor)}>
        <div className="btn-group">
          <button type="button" className="icon-btn" onClick={() => setCursor(shiftCursor(view, cursor, -1))} aria-label="Önceki"><Icon name="chevronLeft" /></button>
          <button type="button" className="btn btn--sm" onClick={() => setCursor(new Date())}>Bugün</button>
          <button type="button" className="icon-btn" onClick={() => setCursor(shiftCursor(view, cursor, 1))} aria-label="Sonraki"><Icon name="chevronRight" /></button>
        </div>
        <Segmented value={view} onChange={changeView} size="sm" options={[{ value: "month", label: "Ay" }, { value: "week", label: "Hafta" }, { value: "day", label: "Gün" }, { value: "year", label: "Yıl" }, { value: "list", label: "Liste" }]} />
        <label className="toggle"><input type="checkbox" checked={showTodos} onChange={(e) => setShowTodos(e.target.checked)} /> Görevler</label>
        <button type="button" className={`ag-projtoggle ${showProjects ? "is-on" : ""}`} aria-pressed={showProjects} onClick={() => setShowProjects(!showProjects)} title="Projelerdeki tarihleri göster / gizle">
          <Icon name="layers" size={13} /> Projeler{(data.data?.projects || []).length > 0 && <b>{data.data.projects.length}</b>}
        </button>
        <button type="button" className="btn btn--sm" title="Projeleri dönemleriyle zaman çizelgesinde planlayın" onClick={() => go("projects", { section: "timeline" })}><Icon name="calendar" size={13} /> Proje takvimi</button>
        <ExportButton id="agenda" title="Ajanda" text="" extraItems={[{ label: "Takvim dosyası (.ics)", icon: "calendar", onClick: exportIcs }, { label: "Takvim dosyası al…", icon: "upload", onClick: () => icsRef.current?.click() }]}
          report={() => agendaReport(items, { title: `Ajanda — ${titleFor(view, cursor)}`, filters: [{ month: "Ay", week: "Hafta", day: "Gün", list: "Liste", year: "Yıl" }[view] + " görünümü", showTodos ? "görevler dahil" : "", showProjects ? "proje tarihleri dahil" : ""].filter(Boolean), groupBy: view === "day" ? "" : "day" })} />
        <button type="button" className="icon-btn" title="Takvim dosyası al (.ics)" aria-label="Takvim dosyası al" onClick={() => icsRef.current?.click()}><Icon name="upload" /></button>
        <button type="button" className="btn btn--primary" onClick={() => setEditing({ draft: {} })}><Icon name="plus" /> Etkinlik</button>
      </ViewHeader>
      <OfflineNote offline={data.offline} savedAt={data.savedAt} />
      <ErrorNote error={data.error && !data.data ? data.error : null} onRetry={data.reload} />
      {showProjects && legend.length > 0 && (
        <div className="ag-legend" role="group" aria-label="Takvimde gösterilen projeler">
          {legend.map((p) => {
            const off = hiddenProjects.includes(p.id);
            return (
              <button key={p.id} type="button" className={`ag-legend__item ${off ? "is-off" : ""}`} style={{ "--c": p.color }} aria-pressed={!off} onClick={() => toggleProject(p.id)} title={off ? "Göster" : "Gizle"}>
                <span className="ag-legend__dot" />{p.name}<small>{p.count}</small>
              </button>
            );
          })}
        </div>
      )}

      <input ref={icsRef} type="file" accept=".ics,text/calendar" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setIcsFile(f); }} />
      <div className="ag-bar">
        <QuickLine onSave={quickSave} onMore={openQuick} />
        <div className="search-box"><Icon name="search" size={14} /><input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Etkinlik ara" aria-label="Etkinlik ara" onKeyDown={(e) => { if (e.key === "Escape") setQuery(""); }} /></div>
      </div>
      <div className="ag-body">
        <div className="ag-content">
          {q.length > 1 ? (
            <div className="agenda-list"><section>
              {(found.data?.groups?.[0]?.items || []).map((f) => (
                <button type="button" key={f.id} className="agenda-row" onClick={() => { setQuery(""); setCursor(startOfDay(new Date(f.at))); changeView("day"); }}>
                  <span className="agenda-row__bar" style={{ background: "var(--tool)" }} /><span className="agenda-row__title">{f.title}<small>{formatDate(f.at, { weekday: "short", day: "numeric", month: "long", year: "numeric" })}{f.sub ? ` · ${f.sub}` : ""}</small></span>
                </button>
              ))}
              {found.data && !found.data.groups?.[0]?.items?.length && <Empty icon="search" title="Eşleşen etkinlik yok" />}
            </section></div>
          ) : <>
            {view === "month" && <MonthView cursor={cursor} items={items} today={today} onOpen={open} onCreate={(day, e) => setSlot({ start: new Date(day.getFullYear(), day.getMonth(), day.getDate(), 10), end: new Date(day.getFullYear(), day.getMonth(), day.getDate(), 11), x: e.clientX, y: e.clientY })} onMove={(item, day) => { if (!sameDay(new Date(item.occurrence_start), day)) changeTimes(item, movedToDay(item, day)); }} onDay={(day) => { setCursor(day); changeView("day"); }} bands={bands} onOpenBand={openBand} />}
            {(view === "week" || view === "day") && <TimeGrid key={view} days={view === "week" ? weekDays(cursor) : [startOfDay(cursor)]} items={items} onOpen={open} onCreate={(_day, _hour, next) => setSlot(next)} onChange={changeTimes} renderAllDay={(day) => itemsOnDay(items, day).filter((i) => i.all_day || i.source === "todo").map((item) => <Chip key={item.occurrence_key} item={item} onOpen={open} day={day} draggable={false} />)} />}
            {view === "year" && <YearView year={cursor.getFullYear()} items={items} onPick={(day) => { setCursor(day); changeView("day"); }} onMonth={(m) => { setCursor(new Date(cursor.getFullYear(), m, 1)); changeView("month"); }} />}
            {view === "list" && <ListView items={items} onOpen={open} />}
          </>}
        </div>
        {view !== "year" && (
          <aside className="ag-aside">
            <MiniMonth year={cursor.getFullYear()} month={cursor.getMonth()} items={items} selected={cursor} onPick={setCursor} nav={(step) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + step, 1))} />
            <div className="ag-cats" role="group" aria-label="Türler">
              {CATEGORIES.map((c) => <button key={c.key} type="button" className={hidden.includes(c.key) ? "is-off" : ""} aria-pressed={!hidden.includes(c.key)} onClick={() => toggleCategory(c.key)}><span className="ag-dot" style={{ background: c.color }} />{c.label}</button>)}
            </div>
          </aside>
        )}
      </div>

      {slot && <QuickPop slot={slot} onSave={quickSave} onMore={openQuick} onClose={() => setSlot(null)} />}
      {scopeAsk && <ScopeDialog verb={scopeAsk.payload ? "Değiştir" : "Sil"} item={scopeAsk.item} onPick={applyScope} onClose={() => setScopeAsk(null)} />}
      {icsFile && <IcsImport file={icsFile} onClose={() => setIcsFile(null)} onDone={({ created, skipped }) => { setIcsFile(null); toast(`${created} etkinlik alındı${skipped ? `, ${skipped} kayıt atlandı` : ""}.`, { tone: "success" }); data.reload({ quiet: true }); }} />}
      {editing && !scopeAsk && (
        <EventEditor
          onAskScope={(item, payload) => setScopeAsk({ item, payload })}
          item={editing.item}
          draft={editing.draft}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); data.reload({ quiet: true }); }}
        />
      )}
    </div>
  );
}

function ProjectChip({ item, onOpen, day }) {
  const kind = projectKindOf(item);
  const part = spanPart(item, day);
  return (
    <button type="button" className={`ev-chip ev-chip--project ${item.done ? "is-done" : ""} ${item.overdue ? "is-late" : ""} ${part ? `is-span-${part}` : ""}`} style={{ "--c": item.color || item.project?.color }}
      onClick={(e) => { e.stopPropagation(); onOpen(item); }} title={`${kind.label}: ${item.title} · ${item.project?.name || ""}${item.done ? " (tamamlandı)" : ""}`}
      aria-label={`${kind.label}: ${item.title}, ${item.project?.name || "proje"}${item.done ? ", tamamlandı" : ""}`}>
      <Icon name={kind.icon} size={11} />
      {!item.all_day && <span className="ev-chip__time">{formatTime(item.occurrence_start)}</span>}
      <span className="ev-chip__title">{part === "middle" || part === "end" ? `↳ ${item.title}` : item.title}</span>
    </button>
  );
}

function Chip({ item, onOpen, draggable = true, day = null }) {
  if (isProjectItem(item)) return <ProjectChip item={item} onOpen={onOpen} day={day} />;
  return (
    <button type="button" className={`ev-chip ${item.source === "todo" ? "ev-chip--todo" : ""}`} style={{ "--c": colorOf(item) }}
      draggable={draggable && item.source === "event"}
      onDragStart={(e) => e.dataTransfer.setData("text/elitlig-event", item.occurrence_key)}
      onClick={(e) => { e.stopPropagation(); onOpen(item); }} title={item.title}>
      {!item.all_day && <span className="ev-chip__time">{formatTime(item.occurrence_start)}</span>}
      {item.source === "todo" && <Icon name="checkSquare" size={11} />}
      <span className="ev-chip__title">{item.title}</span>
    </button>
  );
}

function useDropTarget(items, onMove) {
  const [over, setOver] = useState(null);
  const bind = (day) => ({
    onDragOver: (e) => { if (e.dataTransfer.types.includes("text/elitlig-event")) { e.preventDefault(); setOver(isoDay(day)); } },
    onDragLeave: () => setOver(null),
    onDrop: (e) => {
      e.preventDefault();
      setOver(null);
      const id = e.dataTransfer.getData("text/elitlig-event");
      const item = items.find((x) => x.occurrence_key === id && x.source === "event");
      if (item) onMove(item, day);
    },
  });
  return { over, bind };
}

/** Ay hücresinin üstünde proje dönemi şeritleri ve kilometre taşları. */
function DayBands({ bands, day, onOpenBand }) {
  if (!bands || (!bands.ranged.length && !bands.milestones.length)) return null;
  const { lanes, milestones } = bandsOnDay(bands, day);
  if (!lanes.length && !milestones.length) return null;
  const labelled = lanes.find((slot) => slot?.label);
  return (
    <div className="ag-bands">
      {lanes.map((slot, i) => (slot ? (
        <button key={slot.period.occurrence_key} type="button" className={`ag-band is-${slot.part === "single" ? "start is-end" : slot.part}`} style={{ "--bc": slot.period.color }}
          title={`${slot.period.title} · ${slot.period.start_date} – ${slot.period.end_date}`} aria-label={`Proje dönemi: ${slot.period.title}`}
          onClick={(e) => { e.stopPropagation(); onOpenBand(slot.period); }} />
      ) : <span key={`gap-${i}`} className="ag-band is-gap" aria-hidden="true" />))}
      {labelled && <span className="ag-band__label" style={{ "--bc": labelled.period.color }}>{labelled.period.title}</span>}
      {milestones.map((m) => (
        <button key={m.occurrence_key} type="button" className="ag-ms" style={{ "--bc": m.color }} title={m.title} aria-label={`Kilometre taşı: ${m.title}`} onClick={(e) => { e.stopPropagation(); onOpenBand(m); }}>{m.name}</button>
      ))}
    </div>
  );
}

function MonthView({ cursor, items, today, onOpen, onCreate, onMove, onDay, bands, onOpenBand }) {
  const days = monthGrid(cursor.getFullYear(), cursor.getMonth());
  const { over, bind } = useDropTarget(items, onMove);
  return (
    <div className="month">
      {WEEKDAYS.map((d) => <div key={d} className="month__wd">{d}</div>)}
      {days.map((day) => {
        const list = itemsOnDay(items, day);
        const outside = day.getMonth() !== cursor.getMonth();
        return (
          <div key={day.toISOString()} className={`month__day ${outside ? "is-outside" : ""} ${sameDay(day, today) ? "is-today" : ""} ${over === isoDay(day) ? "is-over" : ""}`} onDoubleClick={(e) => onCreate(day, e)} {...bind(day)}>
            <button type="button" className="month__num" onClick={() => onDay(day)}>{day.getDate()}</button>
            <DayBands bands={bands} day={day} onOpenBand={onOpenBand} />
            <div className="month__items">
              {list.slice(0, 4).map((item) => <Chip key={item.occurrence_key} item={item} onOpen={onOpen} day={day} />)}
              {list.length > 4 && <button type="button" className="month__more" onClick={() => onDay(day)}>+{list.length - 4} daha</button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ListView({ items, onOpen }) {
  const byDay = useMemo(() => {
    const map = new Map();
    [...items].sort((a, b) => a.occurrence_start.localeCompare(b.occurrence_start)).forEach((item) => {
      const key = isoDay(item.occurrence_start);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    });
    return [...map.entries()];
  }, [items]);
  if (!byDay.length) return <Empty icon="calendar" title="Önümüzdeki 60 gün boş" text="⌘N ile etkinlik ekleyin." />;
  return (
    <div className="agenda-list">
      {byDay.map(([day, list]) => (
        <section key={day}>
          <h3>{formatDate(day, { weekday: "long", day: "numeric", month: "long" })}</h3>
          {list.map((item) => (
            <button type="button" key={item.occurrence_key} className={`agenda-row ${isProjectItem(item) ? "agenda-row--project" : ""} ${item.done ? "is-done" : ""}`} onClick={() => onOpen(item)}>
              <span className="agenda-row__bar" style={{ background: colorOf(item) }} />
              <span className="agenda-row__time">{item.all_day ? (item.multi_day ? "Plan" : "Tüm gün") : formatTime(item.occurrence_start)}</span>
              <span className="agenda-row__title">
                {isProjectItem(item) && <Icon name={projectKindOf(item).icon} size={12} className="agenda-row__picon" />}
                {item.title}
                {item.location && <small><Icon name="map" size={11} /> {item.location}</small>}
                {isProjectItem(item) && <small>{projectSubtitle(item)}{item.multi_day ? ` · ${formatDate(item.end_date, { day: "numeric", month: "short" })} tarihine kadar` : ""}</small>}
              </span>
              {item.overdue && !item.done && <span className="pill pill--red">Gecikti</span>}
              <span className="pill">{item.source === "todo" ? "Görev" : isProjectItem(item) ? "Proje" : categoryOf(item.category).label}</span>
              {item.recurrence && item.recurrence !== "none" && <Icon name="rotate" size={13} className="muted" />}
              {item.remind_minutes != null && <Icon name="clock" size={13} className="muted" />}
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}

function initialForm(item, draft = {}) {
  if (item) {
    return {
      title: item.title || "",
      description: item.description || "",
      location: item.location || "",
      category: item.category || "general",
      color: item.color || "",
      all_day: Boolean(item.all_day),
      // Tekrarlananda açılan günün saatleri gösterilir.
      start_at: localInput(item.occurrence_start || item.start_at),
      end_at: localInput(item.occurrence_start ? item.occurrence_end : item.end_at),
      start_date: isoDay(item.occurrence_start || item.start_at),
      end_date: isoDay((item.occurrence_start ? item.occurrence_end : item.end_at) || item.occurrence_start || item.start_at),
      project_id: item.project_id || "",
      contact_ids: item.contact_ids || [],
      recurrence: item.recurrence || "none",
      repeat_until: item.repeat_until || "",
      remind_minutes: item.remind_minutes == null ? "" : String(item.remind_minutes),
    };
  }
  if (draft.quick) {
    const k = draft.quick;
    return {
      title: k.title, description: "", location: k.location || "", category: k.category, color: "", all_day: k.all_day,
      start_at: localInput(k.start), end_at: localInput(k.end || new Date(k.start.getTime() + 3600000)), start_date: isoDay(k.start), end_date: isoDay(k.start),
      recurrence: k.recurrence, repeat_until: "", remind_minutes: String(k.remind_minutes ?? 30), project_id: "", contact_ids: [],
    };
  }
  const base = draft.day ? new Date(draft.day) : new Date();
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), draft.hour ?? (draft.day ? 19 : new Date().getHours() + 1), 0);
  return {
    title: "", description: "", location: "", category: "general", color: "", all_day: false,
    start_at: localInput(start), end_at: localInput(new Date(start.getTime() + 3600000)),
    start_date: isoDay(start), end_date: isoDay(start), recurrence: "none", repeat_until: "", remind_minutes: "30", project_id: "", contact_ids: [],
  };
}

function EventEditor({ item, draft, onClose, onSaved, onAskScope }) {
  const result = useResult();
  const confirm = useConfirm();
  const [form, setForm] = useState(() => initialForm(item, draft));
  const [busy, setBusy] = useState(false);
  const projects = useResource("/api/tools/projects", { archived: 0 });
  const contacts = useResource("/api/tools/contacts");
  const [clashes, setClashes] = useState([]);
  // Seçilen saatte başka etkinlik varsa uyarılır (kaydetmeyi engellemez).
  useEffect(() => {
    if (form.all_day || !form.start_at) { setClashes([]); return undefined; }
    const start = new Date(form.start_at);
    const end = form.end_at ? new Date(form.end_at) : null;
    let live = true;
    const timer = setTimeout(async () => {
      const res = await get("/api/tools/events", { from: startOfDay(start).toISOString(), to: new Date(addDays(startOfDay(end || start), 1).getTime() - 1).toISOString(), todos: "0" });
      if (live && res?.ok) setClashes(findConflicts(res.data?.items || [], { start, end, id: item?.id || null }));
    }, 350);
    return () => { live = false; clearTimeout(timer); };
  }, [form.start_at, form.end_at, form.all_day, item?.id]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const save = async (e) => {
    e?.preventDefault();
    if (!form.title.trim()) return;
    const body = eventPayload(form);
    if (isRecurring(item)) { onAskScope(item, body); return; }
    setBusy(true);
    const res = item ? await patch(`/api/tools/events/${item.id}`, body) : await post("/api/tools/events", body, { tempId: tempId() });
    setBusy(false);
    if (result(res, item ? "Etkinlik güncellendi." : "Etkinlik eklendi.")) onSaved();
  };
  const remove = async () => {
    if (isRecurring(item)) { onAskScope(item, null); return; }
    if (!(await confirm({ title: "Etkinliği sil", message: `“${item.title}” silinsin mi?`, confirmLabel: "Sil", danger: true }))) return;
    if (result(await del(`/api/tools/events/${item.id}`), "Etkinlik silindi.")) onSaved();
  };

  return (
    <Modal title={item ? "Etkinliği düzenle" : "Yeni etkinlik"} onClose={onClose} width={600} footer={<>
      {item && <button type="button" className="btn btn--danger-ghost" onClick={remove}><Icon name="trash" /> Sil</button>}
      <span className="spacer" />
      <button type="button" className="btn" onClick={onClose}>Vazgeç</button>
      <button type="submit" form="event-form" className="btn btn--primary" disabled={busy || !form.title.trim()}>{busy ? "Kaydediliyor…" : "Kaydet"}</button>
    </>}>
      <form id="event-form" className="form-grid" onSubmit={save}>
        <Field label="Başlık" className="span2"><input autoFocus value={form.title} onChange={set("title")} placeholder="Maç, toplantı, ödeme…" /></Field>
        <Field label="Tür">
          <select value={form.category} onChange={set("category")}>{CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select>
        </Field>
        <Field label="Yer"><input value={form.location} onChange={set("location")} placeholder="Saha, adres…" /></Field>
        <label className="toggle span2"><input type="checkbox" checked={form.all_day} onChange={set("all_day")} /> Tüm gün</label>
        {form.all_day ? (<>
          <Field label="Başlangıç günü"><input type="date" value={form.start_date} onChange={set("start_date")} /></Field>
          <Field label="Bitiş günü"><input type="date" value={form.end_date} min={form.start_date} onChange={set("end_date")} /></Field>
        </>) : (<>
          <Field label="Başlangıç"><input type="datetime-local" value={form.start_at} onChange={(e) => {
            const next = e.target.value;
            const dur = form.end_at && form.start_at ? new Date(form.end_at) - new Date(form.start_at) : 3600000;
            setForm({ ...form, start_at: next, end_at: next ? localInput(new Date(new Date(next).getTime() + Math.max(0, dur))) : form.end_at });
          }} /></Field>
          <Field label="Bitiş"><input type="datetime-local" value={form.end_at} min={form.start_at} onChange={set("end_at")} /></Field>
        </>)}
        <Field label="Tekrar"><select value={form.recurrence} onChange={set("recurrence")}>{RECURRENCES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select></Field>
        {form.recurrence !== "none" ? <Field label="Tekrar bitişi"><input type="date" value={form.repeat_until} onChange={set("repeat_until")} /></Field> : <span />}
        <Field label="Hatırlatma (masaüstü bildirimi)"><select value={form.remind_minutes} onChange={set("remind_minutes")}>{REMINDERS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select></Field>
        <Field label="Renk">
          <div className="color-dots color-dots--lg">
            <button type="button" className={!form.color ? "is-on" : ""} style={{ background: categoryOf(form.category).color }} onClick={() => setForm({ ...form, color: "" })} title="Türün rengi" aria-label="Türün rengi" aria-pressed={!form.color} />
            {["#6366f1", "#7c3aed", "#0284c7", "#059669", "#dc2626", "#d97706", "#db2777", "#475569"].map((c) => <button key={c} type="button" className={form.color === c ? "is-on" : ""} style={{ background: c }} onClick={() => setForm({ ...form, color: c })} aria-label={`Renk ${c}`} aria-pressed={form.color === c} />)}
          </div>
        </Field>
        <Field label="Proje" className="span2"><select value={form.project_id || ""} onChange={set("project_id")}><option value="">Proje yok</option>{(projects.data?.items || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <div className="field span2"><span className="field__label">Kişiler</span><ContactPicker contacts={contacts.data?.items || []} value={form.contact_ids.map(Number)} onChange={(contact_ids) => setForm((f) => ({ ...f, contact_ids }))} /></div>
        {clashes.length > 0 && <p className="ag-conflict span2" role="status">Aynı saatte: {clashes.slice(0, 2).map((c) => `${c.title} (${formatTime(c.occurrence_start)})`).join(", ")}{clashes.length > 2 ? ` ve ${clashes.length - 2} etkinlik daha` : ""}</p>}
        <Field label="Açıklama" className="span2"><textarea rows={3} value={form.description} onChange={set("description")} /></Field>
      </form>
    </Modal>
  );
}

