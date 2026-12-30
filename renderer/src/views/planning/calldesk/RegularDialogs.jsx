// Sabit saat ve yedek kaydı pencereleri. Takım karnesinden, Program'daki
// saatten ve Düzenli takımlar ekranından açılır. Site ve masaüstünde aynıdır.
import React, { useEffect, useMemo, useState } from "react";
import { Dialog, Icon, cls, load, send } from "./kit";
import { WEEKDAYS, WEEKDAYS_SHORT, hhmm, lower } from "./callDeskUtils";
import "./callDesk.css";

/** Yazdıkça süzen takım seçimi. teams: [{ id, team_name }]. */
function TeamField({ teams, value, onChange }) {
  const [query, setQuery] = useState("");
  const found = useMemo(() => (query.trim() ? teams.filter((team) => lower(team.team_name).includes(lower(query))).slice(0, 8) : []), [teams, query]);
  if (value) return <div className="cd-picked"><b>{value.team_name}</b><button type="button" className="cd-link" onClick={() => { setQuery(""); onChange(null); }}>Değiştir</button></div>;
  return (
    <div className="cd-teamfield">
      <div className="cd-search"><Icon name="search" /><input autoFocus value={query} placeholder="Takım ara" aria-label="Takım ara" onChange={(event) => setQuery(event.target.value)} /></div>
      {found.length ? <ul>{found.map((team) => <li key={team.id}><button type="button" onClick={() => onChange({ team_id: Number(team.id), team_name: team.team_name })}>{team.team_name}</button></li>)}</ul> : query.trim() ? <p className="cd-muted">Bu adla takım yok.</p> : null}
    </div>
  );
}

/**
 * team: { team_id, team_name } ya da null (seçilir); choices: saatteki takımlar.
 * slot: { venue_public_id, venue_name, day, hour, minute, league_id, season_id, date }.
 */
export function StandingDialog({ team = null, choices = null, teams = [], slot = null, venues = null, onClose, onSaved, onNotice }) {
  const [picked, setPicked] = useState(team || (choices?.length === 1 ? choices[0] : null));
  const [places, setPlaces] = useState(venues || []);
  const [venueId, setVenueId] = useState(slot?.venue_public_id || "");
  const [day, setDay] = useState(slot?.day || 0);
  const [time, setTime] = useState(slot ? hhmm(slot.hour, slot.minute) : "");
  const [endsOn, setEndsOn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (slot || venues) return undefined;
    let off = false;
    load("/call-desk/regulars").then((data) => { if (!off) setPlaces(data.venues || []); }).catch((failure) => { if (!off) setError(failure.message); });
    return () => { off = true; };
  }, [slot, venues]);
  const venue = places.find((item) => item.venue_public_id === venueId) || (places.length === 1 ? places[0] : null);
  const ready = picked && (slot || venue) && day && time;
  const save = async () => {
    const [hour, minute] = time.split(":").map(Number);
    setBusy(true);
    setError("");
    try {
      const data = await send("post", "/call-desk/standing", { teamId: picked.team_id, venueId: slot?.venue_public_id || venue.venue_public_id, day, hour, minute, endsOn: endsOn || null, startsOn: slot?.date, leagueId: slot?.league_id || null, seasonId: slot?.season_id || null });
      onNotice?.(data.message);
      onSaved?.(data);
      onClose();
    } catch (failure) { setError(failure.message); setBusy(false); }
  };
  return (
    <Dialog title="Sabit saat ver" onClose={onClose} footer={<><span className="cd-grow" /><button type="button" className={cls.btn} onClick={onClose}>Vazgeç</button><button type="button" className={cls.primary} disabled={busy || !ready} onClick={save}>Her hafta ayır</button></>}>
      <div className="cd-stack">
        {choices?.length > 1 ? <div className="cd-chips" role="group" aria-label="Takım">{choices.map((item) => <button key={item.team_id} type="button" className={`cd-chip${picked?.team_id === item.team_id ? " is-on" : ""}`} aria-pressed={picked?.team_id === item.team_id} onClick={() => setPicked(item)}>{item.team_name}</button>)}</div>
          : team || choices ? <b className="cd-stack__title">{picked?.team_name}</b> : <TeamField teams={teams} value={picked} onChange={setPicked} />}
        {slot ? <p className="cd-confirm"><Icon name="calendar" /><span><b>Her {WEEKDAYS[day]} {time}</b> · {slot.venue_name}</span></p> : (
          <>
            {places.length > 1 ? <label className="cd-field">Saha<select className={cls.input} value={venueId} onChange={(event) => { setVenueId(event.target.value); setTime(""); }}><option value="">Saha seçin</option>{places.map((item) => <option key={item.venue_public_id} value={item.venue_public_id}>{item.venue_name}</option>)}</select></label> : null}
            {venue ? <><div className="cd-chips" role="group" aria-label="Gün">{venue.days.map((item) => <button key={item} type="button" className={`cd-chip${day === item ? " is-on" : ""}`} aria-pressed={day === item} onClick={() => setDay(item)}>{WEEKDAYS_SHORT[item]}</button>)}</div>
              <div className="cd-chips" role="group" aria-label="Saat">{venue.times.map((item) => { const label = hhmm(item.hour, item.minute); return <button key={label} type="button" className={`cd-slot${time === label ? " is-on" : ""}`} aria-pressed={time === label} onClick={() => setTime(label)}>{label}</button>; })}</div></> : null}
          </>
        )}
        <label className="cd-field">Son tarih (isteğe bağlı)<input type="date" className={`${cls.input} cd-date`} value={endsOn} onChange={(event) => setEndsOn(event.target.value)} /></label>
        <p className="cd-muted">Önümüzdeki dört hafta hemen ayrılır, sonrakiler kendiliğinden eklenir. Dolu haftalara dokunulmaz.</p>
        {error ? <p className="cd-error" role="alert">{error}</p> : null}
      </div>
    </Dialog>
  );
}

const HOURS = [18, 19, 20, 21, 22, 23, 0, 1];

/** entry: var olan yedek kaydı (düzenleme) ya da null. */
export function StandbyDialog({ team = null, teams = [], entry = null, onClose, onSaved, onNotice }) {
  const [picked, setPicked] = useState(team);
  const [days, setDays] = useState(entry?.days || []);
  const [from, setFrom] = useState(entry?.hour_from ?? "");
  const [to, setTo] = useState(entry?.hour_to ?? "");
  const [until, setUntil] = useState(entry?.until || "");
  const [note, setNote] = useState(entry?.note || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (method) => {
    setBusy(true);
    setError("");
    try {
      const data = await send(method, `/call-desk/standby/${picked.team_id}`, method === "put" ? { days, hourFrom: from, hourTo: to, until: until || null, note } : undefined);
      onNotice?.(data.message);
      onSaved?.(data);
      onClose();
    } catch (failure) { setError(failure.message); setBusy(false); }
  };
  const hours = (value) => [...new Set([...HOURS, ...(value === "" ? [] : [Number(value)])])];
  const toggle = (day) => setDays((all) => (all.includes(day) ? all.filter((item) => item !== day) : [...all, day]));
  return (
    <Dialog title={entry ? "Yedek takım" : "Yedek listesine ekle"} onClose={onClose}
      footer={<>{entry ? <button type="button" className={cls.danger} disabled={busy} onClick={() => save("delete")}>Listeden çıkar</button> : null}<span className="cd-grow" /><button type="button" className={cls.btn} onClick={onClose}>Vazgeç</button><button type="button" className={cls.primary} disabled={busy || !picked} onClick={() => save("put")}>{entry ? "Kaydet" : "Yedeğe ekle"}</button></>}>
      <div className="cd-stack">
        {team ? <b className="cd-stack__title">{team.team_name}</b> : <TeamField teams={teams} value={picked} onChange={setPicked} />}
        <div className="cd-field"><span>Hangi günler? <small>Seçmezseniz her gün</small></span><div className="cd-chips" role="group" aria-label="Uygun günler">{[1, 2, 3, 4, 5, 6, 7].map((day) => <button key={day} type="button" className={`cd-chip${days.includes(day) ? " is-on" : ""}`} aria-pressed={days.includes(day)} onClick={() => toggle(day)}>{WEEKDAYS_SHORT[day]}</button>)}</div></div>
        <div className="cd-form">
          <label>En erken<select className={cls.input} value={from} onChange={(event) => setFrom(event.target.value)}><option value="">Fark etmez</option>{hours(from).map((hour) => <option key={hour} value={hour}>{hhmm(hour)}</option>)}</select></label>
          <label>En geç<select className={cls.input} value={to} onChange={(event) => setTo(event.target.value)}><option value="">Fark etmez</option>{hours(to).map((hour) => <option key={hour} value={hour}>{hhmm(hour)}</option>)}</select></label>
          <label>Not<input className={cls.input} maxLength={255} value={note} placeholder="Yarım saatte gelir" onChange={(event) => setNote(event.target.value)} /></label>
          <label>Son tarih<input type="date" className={cls.input} value={until} onChange={(event) => setUntil(event.target.value)} /></label>
        </div>
        {error ? <p className="cd-error" role="alert">{error}</p> : null}
      </div>
    </Dialog>
  );
}
