// Komuta: çağrı merkezinin açılış ekranı. "Şu an neye müdahale etmeliyim?"
// sorusunun yanıtı: haftanın doluluğu ve hedefi, teyit bekleyen maçlar, bozulan
// maçlar, rakip bekleyen ve boş saatler, geciken ve sahipsiz aramalar. Her satır
// yerinde çözülür. Site ve masaüstünde aynıdır.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, Icon, Menu, cls, contact, load, openUrl, send } from "./kit";
import { ago, dayTitle, dueText, fillText, hhmm, lapsedText, messageLink, percent, reliabilityText, slotKey, slotShort, slotsByDay, textVars, weekTitle, shiftDay } from "./callDeskUtils";
import MatchCancel, { RecoverDialog } from "./MatchCancel";
import { useTexts } from "./CallTexts";
import SlotSuggest from "./SlotSuggest";
import "./callDesk.css";

const STATUS = { confirmed: { label: "Geliyor", tone: "green" }, no_answer: { label: "Ulaşılamadı", tone: "orange" }, messaged: { label: "Mesaj atıldı", tone: "purple" } };
const WAITING = { label: "Teyit yok", tone: "red" };
const statusOf = (team) => STATUS[team.confirmation?.status] || WAITING;
const slotBody = (slot) => ({ venueId: slot.venue_public_id, date: slot.date, hour: slot.hour, minute: slot.minute || 0 });
const isReady = (match) => match.teams.every((team) => team.confirmation?.status === "confirmed");
const DAY_LETTERS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

/** Haftalık hedef ve teyit günü. */
function SettingsDialog({ settings, onClose, onSaved, onNotice }) {
  const [target, setTarget] = useState(settings.weekly_target || "");
  const [days, setDays] = useState(settings.confirm_days);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    try { const data = await send("put", "/call-desk/control/settings", { weeklyTarget: target === "" ? null : Number(target), confirmDays: days }); onNotice?.(data.message); onSaved(); onClose(); } catch (failure) { setError(failure.message); setBusy(false); }
  };
  return (
    <Dialog title="Hedef ve teyit" onClose={onClose} footer={<><button type="button" className={cls.btn} onClick={onClose}>Vazgeç</button><button type="submit" form="cd-control-settings" className={cls.primary} disabled={busy}>Kaydet</button></>}>
      <form id="cd-control-settings" className="cd-form" onSubmit={save}>
        <label>Haftalık maç hedefi<input type="number" min="1" max="2000" className={cls.input} value={target} placeholder="Hedef yok" onChange={(event) => setTarget(event.target.value)} /></label>
        <label>Teyit ne zaman istensin?<select className={cls.input} value={days} onChange={(event) => setDays(Number(event.target.value))}><option value={1}>Maçtan 1 gün önce</option><option value={2}>Maçtan 2 gün önce</option><option value={3}>Maçtan 3 gün önce</option></select></label>
      </form>
      {error ? <p className="cd-error" role="alert">{error}</p> : null}
    </Dialog>
  );
}

function Week({ week, onShift, onSettings, compact }) {
  const total = week.booked + week.half + week.open;
  const goal = week.target || total;
  const max = Math.max(1, ...week.days.map((day) => day.booked + day.half + day.open));
  return (
    <section className="cd-week" aria-label="Haftanın doluluğu">
      <div className="cd-week__sum">
        <div className="cd-row"><button type="button" className={cls.icon} aria-label="Önceki hafta" onClick={() => onShift(-7)}><Icon name="chevronLeft" /></button><small>{weekTitle(week.from, week.to)}</small><button type="button" className={cls.icon} aria-label="Sonraki hafta" onClick={() => onShift(7)}><Icon name="chevronRight" /></button></div>
        <p className="cd-week__big"><b>{week.booked}</b><span>/ {goal} {week.target ? "maç hedefi" : "saat dolu"}</span></p>
        <div className="cd-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, percent(week.booked, goal))}%` }} /></div>
        <small>{week.target ? (week.missing ? `Hedefe ${week.missing} maç kaldı` : "Hedef tamam") : null}{week.target ? " · " : ""}{week.half ? `${week.half} saat rakip bekliyor · ` : ""}{week.open} boş saat</small>
        <button type="button" className="cd-link" onClick={onSettings}>{week.target ? "Hedefi değiştir" : "Haftalık hedef koy"}</button>
      </div>
      {!compact ? (
        <ol className="cd-week__days">{week.days.map((day, index) => { const all = day.booked + day.half + day.open; return (
          <li key={day.date} className={`${day.is_today ? "is-today" : ""}${day.is_past ? " is-past" : ""}`} title={`${dayTitle(day.date)}: ${day.booked} maç, ${day.half} rakip bekliyor, ${day.open} boş`}>
            <div className="cd-week__bar" aria-hidden="true"><span style={{ height: `${(all / max) * 100}%` }}><i className="is-open" style={{ flexGrow: day.open }} /><i className="is-half" style={{ flexGrow: day.half }} /><i className="is-booked" style={{ flexGrow: day.booked }} /></span></div>
            <b>{all ? <>{day.booked}<small>/{all}</small></> : "–"}</b><small>{DAY_LETTERS[index]}</small>
          </li>); })}</ol>
      ) : null}
    </section>
  );
}

const Section = ({ id, title, count, hint, tone, children, action }) => (
  <section className="cd-box cd-sec" id={`cd-sec-${id}`} aria-label={title} tabIndex={-1}><header><h3><i className={`cd-dot is-${tone}`} />{title} <b>{count}</b></h3>{hint ? <small>{hint}</small> : null}<span className="cd-grow" />{action}</header>{children}</section>
);

/** Uzun listelerde ilk n satır, gerisi istenince. */
function More({ items, limit = 6, children }) {
  const [all, setAll] = useState(false);
  return <>{children(all ? items : items.slice(0, limit))}{items.length > limit ? <button type="button" className="cd-link cd-more" onClick={() => setAll(!all)}>{all ? "Daha az göster" : `${items.length - limit} tane daha göster`}</button> : null}</>;
}

export default function Command({ onNotice, onOpenTeam, onOpenSlot, onStart, onChanged, refreshKey = 0, compact = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [week, setWeek] = useState("");
  const [staff, setStaff] = useState({ items: [], me: null });
  const [busy, setBusy] = useState("");
  const [dialog, setDialog] = useState(null); // { type: cancel | recover | settings | suggest, … }
  const [picked, setPicked] = useState([]);
  const { texts } = useTexts();
  const request = useRef(0);

  const fetchData = useCallback(async () => {
    request.current += 1;
    const token = request.current;
    try { const body = await load("/call-desk/control", { week }); if (token === request.current) { setData(body); setError(""); } } catch (failure) { if (token === request.current) setError(failure.message); }
  }, [week]);
  useEffect(() => { fetchData(); }, [fetchData, refreshKey]);
  useEffect(() => { load("/call-desk/staff").then((body) => setStaff({ items: body.items || [], me: body.me ?? null })).catch(() => {}); }, []);
  // Ekran açık bırakılır: ekipten birinin yaptığı iş bir dakika içinde görünür.
  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden) fetchData(); }, 60000);
    return () => window.clearInterval(timer);
  }, [fetchData]);
  const changed = () => { fetchData(); onChanged?.(); };

  const act = async (key, task) => {
    if (busy) return;
    setBusy(key);
    try { await task(); await fetchData(); onChanged?.(); } catch (failure) { onNotice?.(failure.message, "error"); fetchData(); } finally { setBusy(""); }
  };
  const confirmTeam = (match, team, status) => act(`${slotKey(match.slot)}:${team.team_id}`, () => send("post", "/call-desk/confirmations", { ...slotBody(match.slot), teamId: team.team_id, status, ...(status === "clear" ? { call_id: team.confirmation?.call_id || undefined } : {}) }));
  const messageTeam = (match, team, person) => {
    const template = texts.messages.find((item) => item.id === "confirm-ask") || { text: "Merhaba {yetkili}, {tarih} saat {saat} {saha} maçınız var. Geliyor musunuz?" };
    openUrl(messageLink(person.wa, fillText(template.text, textVars({ teamName: team.team_name, contactName: person.name, slot: match.slot, me: staff.items.find((item) => item.id === staff.me)?.name }))));
    confirmTeam(match, team, "messaged");
  };
  const assign = (item, userId) => act(`own:${item.team_id}`, () => (item.task_id ? send("patch", `/tasks/${item.task_id}`, { assignedTo: userId }) : send("post", "/tasks", { kind: "contact", teamId: item.team_id, assignedTo: userId })));

  if (error && !data) return <div className="cd-scope cd-empty" role="alert"><b>Komuta ekranı açılamadı</b><p>{error}</p><button type="button" className={cls.btn} onClick={fetchData}>Yeniden dene</button></div>;
  if (!data) return <p className="cd-scope cd-muted cd-pad">Durum hazırlanıyor…</p>;

  const { counts, teams } = data;
  const unready = data.matches.filter((match) => !isReady(match));
  const ready = data.matches.filter(isReady);
  const tiles = [
    { key: "recover", label: "Yeri boş kalan iptal", count: counts.recoveries, icon: "alert", tone: "red" },
    { key: "confirm", label: "Teyitsiz maç", count: counts.unconfirmed, icon: "ball", tone: "red" },
    { key: "overdue", label: "Geciken arama", count: counts.overdue, icon: "phone", tone: "orange" },
    { key: "unowned", label: "Sahipsiz talep", count: counts.unowned, icon: "user", tone: "purple" },
    { key: "half", label: "Rakip bekleyen saat", count: counts.half, icon: "users", tone: "amber" },
    { key: "empty", label: "3 günde boş saat", count: counts.empty, icon: "calendar", tone: "blue" },
  ];
  const go = (key) => { const node = document.getElementById(`cd-sec-${key}`); node?.scrollIntoView({ behavior: "smooth", block: "start" }); node?.focus({ preventScroll: true }); };
  const teamName = (id, name) => (onOpenTeam ? <button type="button" className="cd-link cd-link--text" onClick={() => onOpenTeam(id)}>{name}</button> : <b>{name}</b>);
  const callButton = (id, name) => { const person = contact(teams, id); return person.tel ? <button type="button" className={cls.icon} title={`Ara: ${person.phone}`} aria-label={`${name} ara`} onClick={() => openUrl(person.tel)}><Icon name="phone" /></button> : null; };
  const slotLink = (slot) => (onOpenSlot ? <button type="button" className="cd-link cd-link--text" onClick={() => onOpenSlot(slot)}>{slotShort(slot)}</button> : <b>{slotShort(slot)}</b>);
  const matchMenu = (match) => <Menu label={`${slotShort(match.slot)} maçı`} items={[match.can_cancel && { label: "Maç bozuldu", icon: "x", danger: true, onClick: () => setDialog({ type: "cancel", match }) }, onOpenSlot && { label: "Programda aç", icon: "calendar", onClick: () => onOpenSlot(match.slot) }]} />;
  const pickedKeys = new Set(picked.map(slotKey));
  const toggle = (slot) => setPicked((all) => (all.some((item) => slotKey(item) === slotKey(slot)) ? all.filter((item) => slotKey(item) !== slotKey(slot)) : [...all, slot].slice(-20)));
  const conflicts = data.standing_conflicts || [];
  const after = data.after || [];
  const lapsed = data.lapsed || [];
  const followLine = (item, text) => <li key={item.team_id}><div className="cd-lines__text"><span>{teamName(item.team_id, item.team_name)}</span><small>{text}</small></div>{callButton(item.team_id, item.team_name)}{onStart ? <button type="button" className={cls.btn} aria-label={`${item.team_name} takımını arama masasında aç`} onClick={() => onStart("", item.team_id)}>Aç</button> : null}</li>;
  const clear = !conflicts.length && !data.recoveries.length && !unready.length && !data.overdue.length && !data.unowned.length && !data.half.length && !after.length && !lapsed.length;

  return (
    <div className={`cd-scope cd-command${compact ? " is-compact" : ""}`}>
      <Week week={data.week} compact={compact} onShift={(days) => setWeek(shiftDay(data.week.from, days))} onSettings={() => setDialog({ type: "settings" })} />
      <div className="cd-now" role="group" aria-label="Şu an bekleyen işler">
        {tiles.map((tile) => <button key={tile.key} type="button" className={`cd-now__tile is-${tile.tone}${tile.count ? "" : " is-zero"}`} disabled={!tile.count} onClick={() => go(tile.key)}><Icon name={tile.icon} /><b>{tile.count}</b><span>{tile.label}</span></button>)}
      </div>
      {error ? <p className="cd-error" role="alert">{error}</p> : null}
      {clear ? <div className="cd-allclear"><Icon name="check" /><span><b>Şu an acil iş yok.</b> {data.empty.length ? "Yaklaşan boş saatleri doldurmaya başlayabilirsiniz." : "Yaklaşan saatler dolu."}</span></div> : null}

      <div className="cd-command__grid">
        <div className="cd-command__main">
          {data.recoveries.length ? (
            <Section id="recover" title="Yeri boş kalan iptaller" count={data.recoveries.length} tone="red">
              <ul className="cd-lines">{data.recoveries.map((item) => <li key={item.cancel_id}>
                <div className="cd-lines__text"><span>{slotLink(item.slot)} <small>{item.slot.venue_name}</small></span><small>{item.cancelled_by === "team" ? `${item.team_name} vazgeçti` : "Saha iptal etti"}: {item.reason_label.toLocaleLowerCase("tr-TR")}{item.waiting_team_id ? ` · ${teams[item.waiting_team_id]?.team_name || "Rakip"} bekliyor` : " · iki takım gerekiyor"}</small></div>
                <button type="button" className={cls.primary} onClick={() => setDialog({ type: "recover", id: item.cancel_id })}>Takım bul</button></li>)}</ul>
            </Section>
          ) : null}
          {conflicts.length ? (
            <Section id="standing" title="Ayrılamayan sabit saatler" count={conflicts.length} tone="red">
              <More items={conflicts}>{(list) => <ul className="cd-lines">{list.map((item) => <li key={`${item.standing_id}${item.slot.date}`}><div className="cd-lines__text"><span>{slotLink(item.slot)} <small>{item.slot.venue_name}</small></span><small>{teamName(item.team_id, item.team_name)} · {item.reason}</small></div>
                {callButton(item.team_id, item.team_name)}<button type="button" className={cls.btn} disabled={Boolean(busy)} onClick={() => act(`st:${item.standing_id}`, () => send("post", `/call-desk/standing/${item.standing_id}/skip`, { date: item.slot.date }))}>Bu hafta geç</button></li>)}</ul>}</More>
            </Section>
          ) : null}
          {data.matches.length ? (
            <Section id="confirm" title="Maç teyitleri" count={unready.length} tone={unready.length ? "red" : "green"} hint={unready.length ? "" : "Bütün takımlar geliyor"}>
              <More items={unready} limit={8}>{(list) => <ul className="cd-matchlist">{list.map((match) => (
                <li key={slotKey(match.slot)}>
                  <header><b>{hhmm(match.slot.hour, match.slot.minute)}</b><span>{dayTitle(match.slot.date)} · {match.slot.venue_name}</span><span className="cd-grow" />{matchMenu(match)}</header>
                  {match.teams.map((team) => { const person = contact(teams, team.team_id); const state = statusOf(team); const working = busy === `${slotKey(match.slot)}:${team.team_id}`; const ok = team.confirmation?.status === "confirmed"; return (
                    <div key={team.team_id} className="cd-side-row">
                      <span className="cd-side-row__name"><span>{teamName(team.team_id, team.team_name)}{team.reliability?.level === "risky" ? <em className="cd-tag is-risk" title={reliabilityText(team.reliability)}>Sık iptal ediyor</em> : null}</span><small className="cd-status" title={team.confirmation?.by ? `${team.confirmation.by}, ${ago(team.confirmation.at)}` : undefined}><i className={`cd-dot is-${state.tone}`} />{state.label}{!ok && team.confirmation ? ` · ${team.confirmation.attempts > 1 ? `${team.confirmation.attempts}. deneme · ` : ""}${ago(team.confirmation.at)}` : ""}</small></span>
                      {ok && team.confirmation.by_id && staff.me && Number(team.confirmation.by_id) !== Number(staff.me) ? <button type="button" className="cd-link" title={`${team.confirmation.by || "Başka bir görevli"} yazdı. Takım yeniden teyit bekler.`} disabled={working} onClick={() => confirmTeam(match, team, "no_answer")}>Cevap yok</button>
                        : ok ? <button type="button" className="cd-link" disabled={working} onClick={() => confirmTeam(match, team, "clear")}>Geri al</button> : (
                        <span className="cd-side-row__actions">
                          {callButton(team.team_id, team.team_name)}
                          {person.wa ? <button type="button" className={cls.icon} title="WhatsApp ile teyit iste" aria-label={`${team.team_name} takımına WhatsApp ile yaz`} disabled={working} onClick={() => messageTeam(match, team, person)}><Icon name="message" /></button> : null}
                          <button type="button" className={cls.btn} disabled={working} onClick={() => confirmTeam(match, team, "no_answer")}>Cevap yok</button>
                          {match.can_cancel ? <button type="button" className={cls.btn} disabled={working} onClick={() => setDialog({ type: "cancel", match, teamId: team.team_id })}>Gelmiyor</button> : null}
                          <button type="button" className={`${cls.btn} cd-ok`} disabled={working} onClick={() => confirmTeam(match, team, "confirmed")}><Icon name="check" /> Geliyor</button>
                        </span>
                      )}
                    </div>); })}
                </li>))}</ul>}</More>
              {ready.length ? <details className="cd-ready"><summary>{ready.length} maçın teyidi tamam</summary><ul className="cd-lines">{ready.map((match) => <li key={slotKey(match.slot)}><div className="cd-lines__text"><span>{slotLink(match.slot)} <small>{match.slot.venue_name}</small></span><small>{match.teams.map((team) => team.team_name).join(" – ")}</small></div>{matchMenu(match)}</li>)}</ul></details> : null}
            </Section>
          ) : null}
          {data.half.length ? (
            <Section id="half" title="Rakip bekleyen saatler" count={counts.half} tone="amber">
              <More items={data.half}>{(list) => <ul className="cd-lines">{list.map((item) => <li key={slotKey(item.slot)}><div className="cd-lines__text"><span>{slotLink(item.slot)} <small>{item.slot.venue_name}</small></span><small>{item.team_name} hazır{item.standing ? <em className="cd-tag">Sabit</em> : null}</small></div>{callButton(item.team_id, item.team_name)}<button type="button" className={cls.btn} onClick={() => setDialog({ type: "suggest", slots: [item.slot] })}>Rakip bul</button></li>)}</ul>}</More>
            </Section>
          ) : null}
          {data.empty.length ? (
            <Section id="empty" title="Yaklaşan boş saatler" count={counts.empty} tone="blue" action={picked.length ? <button type="button" className={cls.primary} onClick={() => setDialog({ type: "suggest", slots: picked })}>{picked.length} saate takım bul</button> : <small>Saat seçin</small>}>
              <div className="cd-empties">{slotsByDay(data.empty).map((day) => <div key={day.date}><h4>{dayTitle(day.date)}</h4><div className="cd-chips">{day.slots.map((slot) => <button key={slotKey(slot)} type="button" className={`cd-slot${pickedKeys.has(slotKey(slot)) ? " is-on" : ""}`} aria-pressed={pickedKeys.has(slotKey(slot))} onClick={() => toggle(slot)}>{hhmm(slot.hour, slot.minute)} <small>{slot.venue_name}</small></button>)}</div></div>)}</div>
            </Section>
          ) : null}
        </div>
        <div className="cd-command__side">
          {data.overdue.length ? (
            <Section id="overdue" title="Geciken aramalar" count={counts.overdue} tone="orange" action={onStart ? <button type="button" className="cd-link" onClick={() => onStart("")}>Sırayla ara</button> : null}>
              <More items={data.overdue}>{(list) => <ul className="cd-lines">{list.map((item) => <li key={item.team_id}><div className="cd-lines__text"><span>{teamName(item.team_id, item.team_name)}</span><small>{[dueText(item.at).label, item.assigned_name || "Sorumlu yok", item.note].filter(Boolean).join(" · ")}</small></div>{callButton(item.team_id, item.team_name)}{onStart ? <button type="button" className={cls.btn} aria-label={`${item.team_name} takımını arama masasında aç`} onClick={() => onStart("", item.team_id)}>Aç</button> : null}</li>)}</ul>}</More>
            </Section>
          ) : null}
          {data.unowned.length ? (
            <Section id="unowned" title="Sahipsiz talepler" count={counts.unowned} tone="purple">
              <More items={data.unowned}>{(list) => <ul className="cd-lines">{list.map((item) => <li key={item.team_id}><div className="cd-lines__text"><span>{teamName(item.team_id, item.team_name)}</span><small>{[ago(item.at), item.note].filter(Boolean).join(" · ")}</small></div>
                <select className={`${cls.input} cd-select`} aria-label={`${item.team_name} sorumlusu`} value="" disabled={busy === `own:${item.team_id}`} onChange={(event) => event.target.value && assign(item, Number(event.target.value))}><option value="">Sorumlu seç</option>{staff.items.map((person) => <option key={person.id} value={person.id}>{person.name}{person.id === staff.me ? " (ben)" : ""}</option>)}</select></li>)}</ul>}</More>
            </Section>
          ) : null}
          {after.length ? (
            <Section id="after" title="Maç sonrası aranacaklar" count={counts.after} tone="teal">
              <More items={after}>{(list) => <ul className="cd-lines">{list.map((item) => followLine(item, `${slotShort(item.match.slot)}${item.match.opponent_name ? ` · rakip ${item.match.opponent_name}` : ""}`))}</ul>}</More>
            </Section>
          ) : null}
          {lapsed.length ? (
            <Section id="lapsed" title="Kopan takımlar" count={counts.lapsed} tone="amber">
              <More items={lapsed}>{(list) => <ul className="cd-lines">{list.map((item) => followLine(item, lapsedText(item)))}</ul>}</More>
            </Section>
          ) : null}
        </div>
      </div>

      {dialog?.type === "settings" ? <SettingsDialog settings={data.settings} onClose={() => setDialog(null)} onSaved={fetchData} onNotice={onNotice} /> : null}
      {dialog?.type === "cancel" ? <MatchCancel match={dialog.match} teamId={dialog.teamId} onClose={() => setDialog(null)} onNotice={onNotice} onChanged={changed} /> : null}
      {dialog?.type === "recover" ? <RecoverDialog cancelId={dialog.id} onClose={() => setDialog(null)} onNotice={onNotice} onChanged={changed} /> : null}
      {dialog?.type === "suggest" ? <SlotSuggest slots={dialog.slots} onClose={() => { setDialog(null); setPicked([]); }} onNotice={(text, kind) => { onNotice?.(text, kind); changed(); }} onStart={(listId) => onStart?.(listId)} /> : null}
    </div>
  );
}
