// Düzenli takımlar: her hafta aynı saatte oynayanlar (sabit saatler) ve son
// dakika çağrılabilecek yedekler. Dört haftanın durumu satırda görünür; hafta
// üstüne basınca o haftanın işlemleri açılır. Site ve masaüstünde aynıdır.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Icon, Menu, cls, contact, load, openUrl, send, useAsk } from "./kit";
import { WEEKDAYS, dayShort, hhmm, reliabilityText, standbyText } from "./callDeskUtils";
import { StandbyDialog, StandingDialog } from "./RegularDialogs";
import SlotSuggest from "./SlotSuggest";
import "./callDesk.css";

const WEEK = {
  booked: { label: "Maç hazır", tone: "green" }, half: { label: "Rakip bekliyor", tone: "amber" }, conflict: { label: "Ayrılamadı", tone: "red" },
  skipped: { label: "Bu hafta yok", tone: "gray" }, released: { label: "Boşaltıldı", tone: "gray" },
};

export default function Regulars({ teams = [], onNotice, onOpenTeam, onOpenSlot, onStart, onChanged, refreshKey = 0 }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(null); // { type: standing | standby | suggest, … }
  const ask = useAsk();
  const request = useRef(0);
  const fetchData = useCallback(async () => {
    request.current += 1;
    const token = request.current;
    try { const body = await load("/call-desk/regulars"); if (token === request.current) { setData(body); setError(""); } } catch (failure) { if (token === request.current) setError(failure.message); }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData, refreshKey]);
  const changed = () => { fetchData(); onChanged?.(); };
  const act = async (task) => {
    if (busy) return;
    setBusy(true);
    try { const body = await task(); onNotice?.(body.message); } catch (failure) { onNotice?.(failure.message, "error"); } finally { setBusy(false); changed(); }
  };
  const end = async (item) => {
    if (!(await ask({ title: "Sabit saati kaldır", message: `${item.team_name}: ${WEEKDAYS[item.day]} ${hhmm(item.hour, item.minute)} artık her hafta ayrılmaz. Rakip bekleyen haftalar boşalır, kurulmuş maçlar kalır.`, confirmLabel: "Kaldır", danger: true }))) return;
    act(() => send("delete", `/call-desk/standing/${item.standing_id}`));
  };

  if (error && !data) return <div className="cd-scope cd-empty" role="alert"><b>Düzenli takımlar açılamadı</b><p>{error}</p><button type="button" className={cls.btn} onClick={fetchData}>Yeniden dene</button></div>;
  if (!data) return <p className="cd-scope cd-muted cd-pad">Düzenli takımlar yükleniyor…</p>;

  const slotOf = (item, date) => ({ venue_public_id: item.venue_public_id, venue_name: item.venue_name, date, hour: item.hour, minute: item.minute });
  const teamName = (id, name) => (onOpenTeam ? <button type="button" className="cd-link cd-link--text" onClick={() => onOpenTeam(id)}>{name}</button> : <b>{name}</b>);
  const callButton = (id, name) => { const person = contact(data.teams, id); return person.tel ? <button type="button" className={cls.icon} title={`Ara: ${person.phone}`} aria-label={`${name} ara`} onClick={() => openUrl(person.tel)}><Icon name="phone" /></button> : null; };
  const weekItems = (item, week) => [
    week.state === "half" && { label: "Rakip bul", icon: "search", onClick: () => setDialog({ type: "suggest", slots: [slotOf(item, week.date)] }) },
    week.state === "half" && { label: "Bu hafta yok", icon: "skip", onClick: () => act(() => send("post", `/call-desk/standing/${item.standing_id}/skip`, { date: week.date })) },
    ["conflict", "skipped", "released"].includes(week.state) && { label: "Yeniden ayır", icon: "refresh", onClick: () => act(() => send("post", `/call-desk/standing/${item.standing_id}/retry`, { date: week.date })) },
    onOpenSlot && { label: "Programda aç", icon: "calendar", onClick: () => onOpenSlot(slotOf(item, week.date)) },
  ];
  const days = [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, items: data.standing.filter((item) => item.day === day) })).filter((group) => group.items.length);

  return (
    <div className="cd-scope cd-regulars">
      <section className="cd-box cd-sec" aria-label="Sabit saatler">
        <header><h3>Sabit saatler <b>{data.standing.length}</b></h3><span className="cd-grow" /><button type="button" className={cls.primary} onClick={() => setDialog({ type: "standing" })}><Icon name="plus" /> Sabit saat ver</button></header>
        {!days.length ? <div className="cd-empty"><b>Henüz sabit saat yok</b><p>Her hafta oynayan takıma saatini bir kez verin. Saat her hafta onlara ayrılır, yeniden aramanız gerekmez.</p></div> : null}
        {days.map((group) => (
          <div key={group.day} className="cd-dayblock"><h4>{WEEKDAYS[group.day]}</h4>
            <ul className="cd-lines">{group.items.map((item) => (
              <li key={item.standing_id} className="cd-standing">
                <b className="cd-standing__time">{hhmm(item.hour, item.minute)}</b>
                <div className="cd-lines__text"><span>{teamName(item.team_id, item.team_name)}</span><small>{item.venue_name}{item.venue_active ? "" : " (pasif)"}{item.ends_on ? ` · ${dayShort(item.ends_on)} tarihine kadar` : ""}</small></div>
                <div className="cd-weeks">{item.weeks.map((week) => { const state = WEEK[week.state] || WEEK.released; const detail = week.opponent_name || week.reason || state.label; return <span key={week.date} title={`${dayShort(week.date)}: ${state.label}${detail === state.label ? "" : `, ${detail}`}`}><Menu label={`${item.team_name} ${dayShort(week.date)}: ${state.label}`} text={<><i className={`cd-dot is-${state.tone}`} />{dayShort(week.date)}</>} items={weekItems(item, week)} /></span>; })}</div>
                <Menu label={`${item.team_name} sabit saati`} items={[{ label: "Sabit saati kaldır", icon: "trash", danger: true, onClick: () => end(item) }]} />
              </li>))}</ul>
          </div>))}
        {days.length ? <p className="cd-legend">{["booked", "half", "conflict", "skipped"].map((key) => <span key={key} className="cd-status"><i className={`cd-dot is-${WEEK[key].tone}`} />{WEEK[key].label}</span>)}</p> : null}
      </section>

      <div className="cd-command__side">
        {data.suggestions.length ? (
          <section className="cd-box cd-sec" aria-label="Sabitlenebilecek takımlar">
            <header><h3>Hep aynı saatte oynayanlar <b>{data.suggestions.length}</b></h3></header>
            <ul className="cd-lines">{data.suggestions.map((item) => <li key={`${item.team_id}-${item.venue_id}-${item.day}-${item.hour}-${item.minute}`}><div className="cd-lines__text"><span>{teamName(item.team_id, item.team_name)}</span><small>{WEEKDAYS[item.day]} {hhmm(item.hour, item.minute)} · {item.venue_name} · son {item.weeks} haftada {item.count} kez</small></div><button type="button" className={cls.btn} aria-label={`${item.team_name} için sabitle`} onClick={() => setDialog({ type: "standing", team: item, slot: item })}>Sabitle</button></li>)}</ul>
          </section>
        ) : null}
        <section className="cd-box cd-sec" aria-label="Yedek takımlar">
          <header><h3>Yedek takımlar <b>{data.standby.length}</b></h3><span className="cd-grow" /><button type="button" className={cls.btn} onClick={() => setDialog({ type: "standby" })}><Icon name="plus" /> Ekle</button></header>
          {data.standby.length ? <ul className="cd-lines">{data.standby.map((item) => (
            <li key={item.team_id}><div className="cd-lines__text"><span>{teamName(item.team_id, item.team_name)}{item.reliability.level === "risky" ? <em className="cd-tag is-risk" title={reliabilityText(item.reliability)}>Sık iptal ediyor</em> : null}</span><small>{[standbyText(item), item.note].filter(Boolean).join(" · ")}</small></div>{callButton(item.team_id, item.team_name)}<button type="button" className={cls.icon} title="Düzenle" aria-label={`${item.team_name} yedek kaydını düzenle`} onClick={() => setDialog({ type: "standby", team: item, entry: item })}><Icon name="edit" /></button></li>))}</ul>
            : <p className="cd-muted">“Son dakika çağırın, geliriz” diyen takımları ekleyin. Maç bozulunca ve boş saat doldururken en üstte çıkarlar.</p>}
        </section>
      </div>

      {dialog?.type === "standing" ? <StandingDialog team={dialog.team || null} slot={dialog.slot || null} teams={teams} venues={data.venues} onClose={() => setDialog(null)} onSaved={changed} onNotice={onNotice} /> : null}
      {dialog?.type === "standby" ? <StandbyDialog team={dialog.team || null} entry={dialog.entry || null} teams={teams} onClose={() => setDialog(null)} onSaved={changed} onNotice={onNotice} /> : null}
      {dialog?.type === "suggest" ? <SlotSuggest slots={dialog.slots} onClose={() => setDialog(null)} onNotice={onNotice} onStart={(listId) => onStart?.(listId)} /> : null}
    </div>
  );
}
