// Görüşmeler: her takım tek satırda. Son görüşme notu listede okunur; satır
// açılınca takımın bütün kayıtları ve notları görünür. Kayıtlı süzgeçler,
// toplu işlem (ata, ertele, durum, listeye ekle), Excel / CSV ve sıkı tablo.
// Site ve masaüstünde aynıdır.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Dialog, Icon, Menu, cls, contact, load, openUrl, saveTable, send, store } from "./kit";
import { EMPTY_FILTER, STATUSES, ago, buildTeamRows, callbackPresets, dueText, exportColumns, filterTeams, outcomeOf, slotShort, statusCounts, statusOf } from "./callDeskUtils";
import { ListDialog } from "./CallLists";
import "./callDesk.css";

const SORTS = [["urgent", "En acil"], ["recent", "Son hareket"], ["quiet", "En eski arama"], ["name", "Ada göre"]];
const tomorrow = () => { const date = new Date(); date.setDate(date.getDate() + 1); date.setHours(10, 0, 0, 0); return date.toISOString(); };
/** Liste durumu → talep kartı alanları. */
const taskValues = (status, dueAt) => ({
  new: { stage: "open", boardStatus: null, dueAt: null }, waiting: { stage: "waiting_them", dueAt: null }, callback: { stage: "waiting_us", dueAt: dueAt || tomorrow() },
  candidate: { stage: "open", boardStatus: "candidate", dueAt: null }, ready: { stage: "open", boardStatus: "ready", dueAt: null }, declined: { stage: "declined" },
}[status]);
const EDITABLE = STATUSES.filter((status) => status.key !== "scheduled");

export default function TeamTable({ onOpenTeam, onOpenTask, onNotice, onChanged, onStartQueue, preset = null, refreshKey = 0 }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [staff, setStaff] = useState({ items: [], me: null });
  const [saved, setSaved] = useState([]);
  const [filter, setFilter] = useState(() => ({ ...EMPTY_FILTER, ...store.get("team-filter", {}), query: "" }));
  const [dense, setDense] = useState(() => store.get("team-dense", false));
  const [openKey, setOpenKey] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [dialog, setDialog] = useState(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(60);

  const reload = useCallback(async () => {
    try {
      const [tasks, plan, calls] = await Promise.all([load("/tasks", { status: "all" }), load("/plan-list").catch(() => ({ items: [] })), load("/calls", { limit: 200 }).catch(() => ({ items: [] }))]);
      setData({ tasks: tasks.items || [], teams: tasks.teams || {}, leads: plan.items || [], calls: calls.items || [] });
      setError("");
    } catch (failure) { setError(failure.message); }
  }, []);
  useEffect(() => { reload(); }, [reload, refreshKey]);
  useEffect(() => { load("/call-desk/staff").then((body) => setStaff({ items: body.items || [], me: body.me ?? null })).catch(() => {}); load("/call-desk/filters").then((body) => setSaved(body.items || [])).catch(() => {}); }, []);
  useEffect(() => { if (preset?.status !== undefined) setFilter({ ...EMPTY_FILTER, status: preset.status }); }, [preset]);
  const change = (values) => { const next = { ...filter, ...values }; setFilter(next); setSelected(new Set()); setLimit(60); store.set("team-filter", { status: next.status, assigned: next.assigned, sort: next.sort, quiet: next.quiet }); };

  // Liste satırındaki takımın iletişimi plan-list yanıtından gelir; talep kartlarınınki "teams"ten.
  const teams = useMemo(() => {
    const map = { ...(data?.teams || {}) };
    (data?.leads || []).forEach((lead) => { if (lead.team_id && !map[lead.team_id] && lead.contact) map[lead.team_id] = { team_id: lead.team_id, manager: { name: lead.contact.name, phone: lead.contact.phone }, whatsapp: lead.contact.whatsapp }; });
    return map;
  }, [data]);
  const rows = useMemo(() => (data ? buildTeamRows({ ...data, cityOf: (id) => teams[id]?.city || "" }) : []), [data, teams]);
  const shown = useMemo(() => filterTeams(rows, filter, { me: staff.me }), [rows, filter, staff.me]);
  const counts = useMemo(() => statusCounts(filterTeams(rows, { ...filter, status: "all" }, { me: staff.me })), [rows, filter, staff.me]);
  const picked = shown.filter((row) => selected.has(row.key));
  const toggle = (key) => setSelected((all) => { const next = new Set(all); if (next.has(key)) next.delete(key); else next.add(key); return next; });

  const run = async (work, message) => {
    setBusy(true);
    try { await work(); if (message) onNotice?.(message); setSelected(new Set()); await reload(); onChanged?.(); } catch (failure) { onNotice?.(failure.message, "error"); await reload(); } finally { setBusy(false); }
  };
  const setRecord = (record, status, dueAt) => (record.type === "lead" ? send("patch", `/plan-list/${record.id}`, { status }) : send("patch", `/tasks/${record.id}`, taskValues(status, dueAt)));
  // Toplu işlem takımın açık taleplerine uygulanır; talebi olmayan takıma görüşme kaydı açılır.
  const eachTeam = async (list, change_) => {
    for (const row of list) {
      const open = row.records.filter((record) => record.type === "task" && !record.closed);
      if (open.length) for (const record of open) await send("patch", `/tasks/${record.id}`, change_); // eslint-disable-line no-await-in-loop
      else if (row.team_id) await send("post", "/tasks", { kind: "contact", teamId: row.team_id, ...change_ }); // eslint-disable-line no-await-in-loop
    }
  };
  const bulkAssign = (id) => run(() => eachTeam(picked, { assignedTo: id === "none" ? null : Number(id) }), `${picked.length} takımın sorumlusu ${id === "none" ? "kaldırıldı" : "güncellendi"}.`);
  const bulkDefer = (at) => run(() => eachTeam(picked, { stage: "waiting_us", dueAt: at.toISOString() }), `${picked.length} takım geri aramaya alındı: ${dueText(at).label}`);
  const bulkStatus = (status) => run(async () => {
    for (const row of picked) { const open = row.records.filter((record) => !record.closed); for (const record of open) await setRecord(record, status); } // eslint-disable-line no-await-in-loop
  }, `${picked.length} takım “${statusOf(status).label}” yapıldı.`);
  const toQueue = (list) => run(async () => { const body = await send("post", "/call-desk/queue", { teamIds: list.map((row) => row.team_id).filter(Boolean) }); onNotice?.(body.message); });

  const saveFilters = async (items) => { try { const body = await send("put", "/call-desk/filters", { items }); setSaved(body.items || []); return true; } catch (failure) { onNotice?.(failure.message, "error"); return false; } };
  const active = saved.find((item) => ["status", "assigned", "sort", "quiet"].every((key) => String(item.values[key] ?? EMPTY_FILTER[key]) === String(filter[key])));
  const changed = ["status", "assigned", "quiet"].some((key) => filter[key]);
  const download = async (kind) => { try { await saveTable("Görüşmeler", exportColumns((id) => contact(teams, id)), picked.length ? picked : shown, kind); } catch { onNotice?.("Dosya kaydedilemedi. Yeniden deneyin.", "error"); } };
  const allOn = shown.length > 0 && shown.slice(0, limit).every((row) => selected.has(row.key));

  if (error && !data) return <div className="cd-scope cd-empty" role="alert"><b>Görüşmeler yüklenemedi</b><p>{error}</p><button type="button" className={cls.btn} onClick={reload}>Yeniden dene</button></div>;
  return (
    <div className={`cd-scope cd-teams${dense ? " is-dense" : ""}`}>
      <div className="cd-toolbar">
        <label className="cd-search cd-grow"><Icon name="search" /><input type="search" value={filter.query} placeholder="Takım ya da notlarda ara" aria-label="Takım ya da notlarda ara" onChange={(event) => { setFilter({ ...filter, query: event.target.value }); setLimit(60); }} /></label>
        <select className={`${cls.input} cd-select`} value={filter.assigned} aria-label="Sorumlu" onChange={(event) => change({ assigned: event.target.value })}><option value="">Herkes</option><option value="me">Bana atananlar</option><option value="none">Sorumlusuz</option>{staff.items.filter((item) => item.id !== staff.me).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        <select className={`${cls.input} cd-select`} value={filter.quiet} aria-label="Son aramaya göre" onChange={(event) => change({ quiet: event.target.value })}><option value="">Son arama: hepsi</option><option value="3">3 gündür aranmayan</option><option value="7">7 gündür aranmayan</option><option value="30">30 gündür aranmayan</option></select>
        <select className={`${cls.input} cd-select`} value={filter.sort} aria-label="Sırala" onChange={(event) => change({ sort: event.target.value })}>{SORTS.map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select>
        <Menu label="Görünüm ve dışa aktarma" items={[
          { label: dense ? "Rahat görünüm" : "Sıkı görünüm", icon: "list", onClick: () => { setDense(!dense); store.set("team-dense", !dense); } },
          { label: "Süzgeci kaydet", icon: "filter", disabled: !changed || Boolean(active), onClick: () => { setName(""); setDialog("filter"); } },
          { label: `Excel indir${picked.length ? ` (${picked.length})` : ""}`, icon: "download", disabled: !shown.length, onClick: () => download("xlsx") },
          { label: "CSV indir", icon: "download", disabled: !shown.length, onClick: () => download("csv") },
          { label: "Yenile", icon: "refresh", onClick: reload },
        ]} />
      </div>
      <div className="cd-chips" role="group" aria-label="Durum">
        {[{ key: "", label: "Açık" }, ...STATUSES, { key: "all", label: "Hepsi" }].filter((item) => !item.key || item.key === "all" || counts[item.key] || filter.status === item.key).map((item) => <button key={item.key} type="button" className={`cd-chip${filter.status === item.key ? " is-on" : ""}`} aria-pressed={filter.status === item.key} onClick={() => change({ status: item.key })}>{item.tone ? <i className={`cd-dot is-${item.tone}`} /> : null}{item.label} <b>{counts[item.key] || 0}</b></button>)}
        {saved.length ? <span className="cd-sep" aria-hidden="true" /> : null}
        {saved.map((item) => <span key={item.id} className={`cd-chip cd-chip--saved${active?.id === item.id ? " is-on" : ""}`}><button type="button" aria-pressed={active?.id === item.id} onClick={() => change({ ...EMPTY_FILTER, ...item.values })}><Icon name="filter" /> {item.name}</button><button type="button" aria-label={`${item.name} süzgecini sil`} onClick={() => saveFilters(saved.filter((other) => other.id !== item.id))}><Icon name="x" /></button></span>)}
      </div>
      {picked.length ? (
        <div className="cd-bulk" role="group" aria-label="Seçilenlere uygula"><b>{picked.length} takım</b>
          {staff.items.length ? <select className={`${cls.input} cd-select`} value="" disabled={busy} aria-label="Ata" onChange={(event) => bulkAssign(event.target.value)}><option value="" disabled>Ata…</option>{staff.items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}<option value="none">Sorumluyu kaldır</option></select> : null}
          <select className={`${cls.input} cd-select`} value="" disabled={busy} aria-label="Ertele" onChange={(event) => bulkDefer(callbackPresets().find((item) => item.key === event.target.value).at)}><option value="" disabled>Ertele…</option>{callbackPresets().map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select>
          <select className={`${cls.input} cd-select`} value="" disabled={busy} aria-label="Durum" onChange={(event) => bulkStatus(event.target.value)}><option value="" disabled>Durum…</option>{EDITABLE.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select>
          <button type="button" className={cls.btn} disabled={busy || !picked.some((row) => row.team_id)} onClick={() => setDialog("list")}><Icon name="list" /> Listeye ekle</button>
          <button type="button" className={cls.btn} disabled={busy || !picked.some((row) => row.team_id)} onClick={() => toQueue(picked)}><Icon name="phone" /> Sıraya ekle</button>
          <button type="button" className="cd-x" aria-label="Seçimi bırak" onClick={() => setSelected(new Set())}><Icon name="x" /></button>
        </div>
      ) : null}
      {!data ? <p className="cd-muted cd-pad">Görüşmeler yükleniyor…</p> : !shown.length ? (
        <div className="cd-empty"><b>{rows.length ? "Bu süzgeçte takım yok" : "Henüz görüşme yok"}</b><p>{rows.length ? "Süzgeci temizleyerek bütün takımları görebilirsiniz." : "Aradığınız takımlar ve gelen talepler burada toplanır."}</p>{rows.length ? <button type="button" className={cls.btn} onClick={() => change({ ...EMPTY_FILTER, status: "all" })}>Süzgeci temizle</button> : onStartQueue ? <button type="button" className={cls.primary} onClick={onStartQueue}>Aramaya başla</button> : null}</div>
      ) : (
        <div className="cd-rows" role="table" aria-label="Görüşmeler">
          <div className="cd-rows__head" role="row"><span role="columnheader"><input type="checkbox" aria-label="Görünenleri seç" checked={allOn} onChange={() => setSelected(allOn ? new Set() : new Set(shown.slice(0, limit).map((row) => row.key)))} /></span><span role="columnheader">Takım</span><span role="columnheader">Son not</span><span role="columnheader">Durum</span><span role="columnheader">Sorumlu</span><span role="columnheader">Son arama</span><span role="columnheader"><span className="cd-sr">İşlemler</span></span></div>
          {shown.slice(0, limit).map((row) => {
            const person = contact(teams, row.team_id);
            const due = row.due_at ? dueText(row.due_at) : null;
            const open = openKey === row.key;
            return (
              <div key={row.key} className={`cd-team${open ? " is-open" : ""}${selected.has(row.key) ? " is-picked" : ""}`} role="rowgroup">
                <div className="cd-team__row" role="row">
                  <span role="cell"><input type="checkbox" aria-label={`${row.team_name} seç`} checked={selected.has(row.key)} onChange={() => toggle(row.key)} /></span>
                  <span role="cell" className="cd-team__name"><button type="button" aria-expanded={open} onClick={() => setOpenKey(open ? null : row.key)}>{row.team_name}</button><small>{[row.city, row.records.length > 1 ? `${row.records.length} kayıt` : "", row.from_app ? "uygulamadan" : ""].filter(Boolean).join(" · ")}</small></span>
                  <span role="cell" className="cd-team__note">{row.last_note ? <><span>{row.last_note.text}</span><small>{[ago(row.last_note.at), row.last_note.by].filter(Boolean).join(" · ")}</small></> : <span className="cd-muted">Not yok</span>}{row.slots.length ? <small className="cd-team__slots">{row.slots.slice(0, 3).map(slotShort).join(", ")}{row.slots.length > 3 ? ` +${row.slots.length - 3}` : ""}</small> : null}</span>
                  <span role="cell"><span className="cd-status"><i className={`cd-dot is-${statusOf(row.status).tone}`} />{statusOf(row.status).label}</span>{due ? <small className={due.late ? "is-late" : ""}>{due.label}</small> : null}</span>
                  <span role="cell" className="cd-team__owner">{row.assigned_name || <span className="cd-muted">–</span>}</span>
                  <span role="cell" className="cd-team__last">{row.last_call ? <>{ago(row.last_call.created_at)}<small>{outcomeOf(row.last_call.outcome).label}</small></> : <span className="cd-muted">Aranmadı</span>}</span>
                  <span role="cell" className="cd-team__acts">
                    {person.tel ? <button type="button" className={cls.icon} title={`Ara: ${person.phone}`} aria-label={`${row.team_name} ara`} onClick={() => openUrl(person.tel)}><Icon name="phone" /></button> : null}
                    {person.wa ? <button type="button" className={cls.icon} title="WhatsApp" aria-label={`${row.team_name} WhatsApp`} onClick={() => openUrl(person.wa)}><Icon name="message" /></button> : null}
                    <Menu label={`${row.team_name} işlemleri`} items={[
                      row.team_id && { label: "Takım kartını aç", icon: "card", onClick: () => onOpenTeam?.(row.team_id) },
                      row.team_id && { label: "Arama sırasına ekle", icon: "phone", onClick: () => toQueue([row]) },
                      row.team_id && staff.me && { label: "Bana ata", icon: "user", onClick: () => run(() => eachTeam([row], { assignedTo: staff.me }), `${row.team_name} size atandı.`) },
                      ...row.records.filter((record) => record.type === "task" && !record.closed).slice(0, 3).map((record) => ({ label: row.records.length > 1 ? `Talebi aç: ${record.title.slice(0, 28)}` : "Talebi aç", icon: "calendar", onClick: () => onOpenTask?.(record.id) })),
                    ]} />
                  </span>
                </div>
                {open ? (
                  <div className="cd-team__detail">
                    <section><h4>Kayıtlar</h4>{row.records.length ? <ul className="cd-records">{row.records.map((record) => (
                      <li key={record.id} className={record.closed ? "is-done" : ""}>
                        <div>{record.type === "task" ? <button type="button" className="cd-link cd-link--text" onClick={() => onOpenTask?.(record.id)}>{record.title || row.team_name}</button> : <b>Liste kaydı</b>}{record.note ? <p>{record.note}</p> : null}<small>{[record.slots.slice(0, 4).map((slot) => `${slotShort(slot)}${slot.venue_name ? ` ${slot.venue_name}` : ""}`).join(", "), record.opponent ? `Rakip ${record.opponent}` : "", record.assigned_name, record.due_at ? dueText(record.due_at).label : ""].filter(Boolean).join(" · ")}</small></div>
                        {record.status === "scheduled" ? <span className="cd-status"><i className="cd-dot is-green" />Maç ayarlandı</span> : <select className={`${cls.input} cd-select`} value={record.status} disabled={busy} aria-label={`${record.title || row.team_name} durumu`} onChange={(event) => run(() => setRecord(record, event.target.value))}>{EDITABLE.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select>}
                      </li>))}</ul> : <p className="cd-muted">Açık talep yok; yalnız görüşme geçmişi var.</p>}</section>
                    <section><h4>Görüşmeler</h4>{row.calls.length ? <ul className="cd-history">{row.calls.slice(0, 8).map((call) => <li key={call.call_id}><i className={`cd-dot is-${outcomeOf(call.outcome).tone}`} /><div><b>{outcomeOf(call.outcome).label}</b><small>{[ago(call.created_at), call.created_by_name].filter(Boolean).join(" · ")}</small>{call.note ? <p>{call.note}</p> : null}</div></li>)}</ul> : <p className="cd-muted">Henüz aranmadı.</p>}</section>
                  </div>
                ) : null}
              </div>
            );
          })}
          {shown.length > limit ? <button type="button" className={`${cls.btn} cd-more`} onClick={() => setLimit(limit + 60)}>{shown.length - limit} takım daha göster</button> : null}
        </div>
      )}
      {dialog === "list" ? <ListDialog teams={picked.filter((row) => row.team_id).map((row) => ({ team_id: row.team_id, team_name: row.team_name, last_contact_at: row.last_call?.created_at }))} onClose={() => setDialog(null)} onNotice={onNotice} onDone={() => { setSelected(new Set()); onChanged?.(); }} /> : null}
      {dialog === "filter" ? <Dialog title="Süzgeci kaydet" onClose={() => setDialog(null)} footer={<><button type="button" className={cls.btn} onClick={() => setDialog(null)}>Vazgeç</button><button type="button" className={cls.primary} disabled={!name.trim()} onClick={async () => { if (await saveFilters([...saved, { name: name.trim(), values: { status: filter.status, assigned: filter.assigned, sort: filter.sort, quiet: filter.quiet } }])) setDialog(null); }}>Kaydet</button></>}><input className={cls.input} value={name} maxLength={40} placeholder="ör. Benim geri aramalarım" aria-label="Süzgeç adı" onChange={(event) => setName(event.target.value)} /></Dialog> : null}
    </div>
  );
}
