// Program → "Takım öner": seçilen boş saatlere uygun takımlar; tek tıkla arama
// sırasına ya da listeye eklenir, saat kartta hazır gelir. Site ve
// masaüstünde aynıdır.
import React, { useEffect, useState } from "react";
import { Dialog, Icon, cls, contact, openUrl, send } from "./kit";
import { ago, outcomeOf, slotShort } from "./callDeskUtils";
import { ListDialog } from "./CallLists";
import "./callDesk.css";

/** slots: [{ venue_public_id, venue_name, date, hour, minute }] */
export default function SlotSuggest({ slots, onClose, onNotice, onStart }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [asList, setAsList] = useState(false);
  useEffect(() => {
    let off = false;
    send("post", "/call-desk/suggest", { slots }).then((body) => { if (!off) { setData(body); setPicked(new Set(body.items.slice(0, 5).map((item) => item.team_id))); } }).catch((failure) => { if (!off) setError(failure.message); });
    return () => { off = true; };
  }, [slots]);
  const items = data?.items || [];
  const chosen = items.filter((item) => picked.has(item.team_id));
  const toggle = (id) => setPicked((all) => { const next = new Set(all); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const queue = async (start) => {
    setBusy(true);
    try { const body = await send("post", "/call-desk/queue", { teamIds: [...picked], slots }); onNotice?.(body.message); onClose(); if (start) onStart?.(body.list_id); } catch (failure) { setError(failure.message); setBusy(false); }
  };
  if (asList) return <ListDialog teams={chosen} slots={slots} suggestedName="Boş saatler" onClose={onClose} onNotice={onNotice} onDone={(list) => list && onStart?.(list.list_id)} />;
  return (
    <Dialog wide title={slots.length === 1 ? `${slotShort(slots[0])} · ${slots[0].venue_name}` : `${slots.length} boş saat için takımlar`} onClose={onClose}
      footer={<><button type="button" className={cls.btn} disabled={busy || !picked.size} onClick={() => setAsList(true)}>Listeye ekle</button><span className="cd-grow" /><button type="button" className={cls.btn} disabled={busy || !picked.size} onClick={() => queue(false)}>Sıraya ekle</button><button type="button" className={cls.primary} disabled={busy || !picked.size} onClick={() => queue(true)}><Icon name="phone" /> {picked.size} takımı ara</button></>}>
      {slots.length > 1 ? <p className="cd-muted">{slots.map((slot) => `${slotShort(slot)} ${slot.venue_name}`).join(" · ")}</p> : null}
      {error ? <p className="cd-error" role="alert">{error}</p> : null}
      {!data && !error ? <p className="cd-muted">Uygun takımlar aranıyor…</p> : null}
      {data && !items.length ? <div className="cd-empty"><b>Önerilecek takım bulunamadı</b><p>Takımlar sayfasından seçerek arama listesi oluşturabilirsiniz.</p></div> : null}
      <ul className="cd-suggest">{items.map((item) => { const person = contact(data.teams, item.team_id); return (
        <li key={item.team_id}><label className="cd-check"><input type="checkbox" checked={picked.has(item.team_id)} onChange={() => toggle(item.team_id)} /><span><b>{item.team_name}{item.standby ? <em className="cd-tag">Yedek</em> : null}{item.reliability?.level === "risky" ? <em className="cd-tag is-risk">Sık iptal ediyor</em> : null}</b><small>{item.reasons.join(" · ")}</small>{item.last_call ? <small>Son arama {ago(item.last_call.created_at)}: {outcomeOf(item.last_call.outcome).label}</small> : null}</span></label>
          {slots.length > 1 ? <small className="cd-muted">{item.slots.length}/{slots.length} saat</small> : null}
          {person.tel ? <button type="button" className={cls.icon} title={`Ara: ${person.phone}`} aria-label={`${item.team_name} ara`} onClick={() => openUrl(person.tel)}><Icon name="phone" /></button> : null}</li>); })}</ul>
    </Dialog>
  );
}
