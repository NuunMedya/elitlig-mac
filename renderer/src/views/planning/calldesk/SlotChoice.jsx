// Saat seçimi: boş ve rakip bekleyen saatler gün gün, saha saha; birden çok
// saat seçilir. Önerilen saatler (listeye bağlı saatler, takımın alışkanlığı)
// en üstte durur. Site ve masaüstünde aynıdır.
import React, { useMemo, useState } from "react";
import { Icon, cls } from "./kit";
import { hhmm, slotKey, slotShort, slotsByDay } from "./callDeskUtils";

export default function SlotChoice({ slots = [], suggested = [], value = [], onChange, loading = false }) {
  const days = useMemo(() => slotsByDay(slots), [slots]);
  const [day, setDay] = useState("");
  const [venue, setVenue] = useState("");
  const venues = useMemo(() => [...new Map(slots.map((slot) => [slot.venue_public_id, slot.venue_name])).entries()], [slots]);
  const active = days.find((item) => item.date === day) || days[0];
  const chosen = new Set(value.map(slotKey));
  const toggle = (slot) => onChange(chosen.has(slotKey(slot)) ? value.filter((item) => slotKey(item) !== slotKey(slot)) : [...value, slot]);
  const byVenue = useMemo(() => {
    const map = new Map();
    (active?.slots || []).filter((slot) => !venue || slot.venue_public_id === venue).forEach((slot) => { if (!map.has(slot.venue_name)) map.set(slot.venue_name, []); map.get(slot.venue_name).push(slot); });
    return [...map.entries()];
  }, [active, venue]);
  const chip = (slot, text) => (
    <button key={slotKey(slot)} type="button" className={`cd-slot${chosen.has(slotKey(slot)) ? " is-on" : ""}${slot.status === "awaiting" || slot.candidates ? " is-hot" : ""}`} aria-pressed={chosen.has(slotKey(slot))} onClick={() => toggle(slot)}
      title={slot.opponent?.team_name ? `Rakip hazır: ${slot.opponent.team_name}` : slot.candidates ? `${slot.candidates} takım daha bekliyor` : undefined}>
      {text}{slot.status === "awaiting" ? <small>rakip hazır</small> : slot.candidates ? <small>{slot.candidates} aday</small> : null}
    </button>
  );
  if (loading) return <p className="cd-muted">Boş saatler yükleniyor…</p>;
  if (!slots.length && !suggested.length) return <p className="cd-muted">Önümüzdeki günlerde boş saat yok. Saat seçmeden kaydedebilirsiniz.</p>;
  return (
    <div className="cd-slots">
      {suggested.length ? <div className="cd-slots__row"><b>Önerilen</b><div className="cd-chips">{suggested.slice(0, 6).map((slot) => chip(slot, `${slotShort(slot)} · ${slot.venue_name}`))}</div></div> : null}
      <div className="cd-slots__nav">
        <div className="cd-days" role="group" aria-label="Gün seçin">
          {days.map((item) => {
            const count = value.filter((slot) => slot.date === item.date).length;
            const [number, month, name] = slotShort({ date: item.date, hour: 0 }).split(" ");
            return <button key={item.date} type="button" className={`cd-day${item === active ? " is-on" : ""}`} aria-pressed={item === active} onClick={() => setDay(item.date)}><small>{name}</small><b>{number}</b><small>{month}</small>{count ? <i>{count}</i> : null}</button>;
          })}
        </div>
        {venues.length > 1 ? <select className={`${cls.input} cd-select`} value={venue} onChange={(event) => setVenue(event.target.value)} aria-label="Saha"><option value="">Bütün sahalar</option>{venues.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select> : null}
      </div>
      <div className="cd-slots__list">{byVenue.map(([name, list]) => <div key={name} className="cd-slots__row"><b>{name}</b><div className="cd-chips">{list.map((slot) => chip(slot, hhmm(slot.hour, slot.minute)))}</div></div>)}</div>
      {value.length ? <p className="cd-slots__sum"><Icon name="calendar" /> {value.map((slot) => `${slotShort(slot)} ${slot.venue_name}`).join(" · ")}</p> : null}
    </div>
  );
}
