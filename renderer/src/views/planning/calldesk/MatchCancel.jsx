// Maç bozuldu: kim vazgeçti, neden. Kaydedince aynı pencere o saate
// çağrılabilecek takımları gösterir; takım kabul edince maç tek tıkla yeniden
// kurulur. Site ve masaüstünde aynıdır.
import React, { useCallback, useEffect, useState } from "react";
import { Dialog, Icon, cls, contact, load, openUrl, send } from "./kit";
import { CANCEL_REASONS, ago, outcomeOf, slotShort } from "./callDeskUtils";
import "./callDesk.css";

const slotBody = (slot) => ({ venueId: slot.venue_public_id, date: slot.date, hour: slot.hour, minute: slot.minute || 0 });

/** match: { slot, teams: [{ team_id, team_name }] } · teamId: vazgeçen takım belliyse. */
function CancelForm({ match, teamId, onClose, onCancelled }) {
  const [who, setWho] = useState(teamId ? String(teamId) : "");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [keep, setKeep] = useState(true);
  const [closeSlot, setCloseSlot] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const venue = who === "venue";
  const other = match.teams.find((team) => String(team.team_id) !== who);
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const data = await send("post", "/call-desk/cancellations", { ...slotBody(match.slot), by: venue ? "venue" : "team", teamId: venue ? undefined : Number(who), reason, note: note.trim() || undefined, keepOpponent: venue ? undefined : keep, closeSlot: venue ? closeSlot : undefined });
      onCancelled(data, venue && closeSlot);
    } catch (failure) { setError(failure.message); setBusy(false); }
  };
  return (
    <Dialog title={`Maç bozuldu · ${slotShort(match.slot)}`} onClose={onClose}
      footer={<><button type="button" className={cls.btn} onClick={onClose}>Vazgeç</button><button type="button" className={cls.danger} disabled={busy || !who || !reason} onClick={save}>{venue && closeSlot ? "Maçı iptal et" : "İptal et, yerine takım bul"}</button></>}>
      <div className="cd-cancel">
        <div><h4>Kim vazgeçti?</h4><div className="cd-chips" role="group" aria-label="Kim vazgeçti">
          {match.teams.map((team) => <button key={team.team_id} type="button" className={`cd-chip${who === String(team.team_id) ? " is-on" : ""}`} aria-pressed={who === String(team.team_id)} onClick={() => setWho(String(team.team_id))}>{team.team_name}</button>)}
          <button type="button" className={`cd-chip${venue ? " is-on" : ""}`} aria-pressed={venue} onClick={() => setWho("venue")}>Saha / biz</button>
        </div></div>
        <div><h4>Neden?</h4><div className="cd-chips" role="group" aria-label="İptal nedeni">
          {CANCEL_REASONS.map(([key, label]) => <button key={key} type="button" className={`cd-chip${reason === key ? " is-on" : ""}`} aria-pressed={reason === key} onClick={() => setReason(key)}>{label}</button>)}
        </div></div>
        <label><span className="cd-sr">Not</span><textarea rows={2} maxLength={400} value={note} placeholder="Not (isteğe bağlı)" onChange={(event) => setNote(event.target.value)} /></label>
        {venue ? <label className="cd-check"><input type="checkbox" checked={closeSlot} onChange={(event) => setCloseSlot(event.target.checked)} /><span>Saati kapat, başka maç alınmasın</span></label>
          : who && other ? <label className="cd-check"><input type="checkbox" checked={keep} onChange={(event) => setKeep(event.target.checked)} /><span>{other.team_name} saatte kalsın, yeni rakip arayalım</span></label> : null}
        {error ? <p className="cd-error" role="alert">{error}</p> : null}
      </div>
    </Dialog>
  );
}

/** Bozulan maçın saatine takım bulma. */
export function RecoverDialog({ cancelId, onClose, onNotice, onChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fetchData = useCallback(() => load(`/call-desk/cancellations/${cancelId}`).then((body) => { setData(body); setError(""); }).catch((failure) => setError(failure.message)), [cancelId]);
  useEffect(() => { fetchData(); }, [fetchData]);
  const item = data?.item;
  const waiting = item?.waiting_team_id ? data.teams?.[item.waiting_team_id]?.team_name || "Rakip" : "";
  const act = async (task, after) => {
    setBusy(true);
    setError("");
    try { const body = await task(); onNotice?.(body.message); onChanged?.(); await after?.(body); } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  // Saat bütünüyle boşsa ilk takım yerleşir, ardından rakibi aranır.
  const place = (team) => act(() => send("post", `/call-desk/cancellations/${cancelId}/fill`, { teamId: team.team_id }), (body) => (body.state === "half" ? fetchData() : onClose()));
  const queue = () => act(() => send("post", "/call-desk/queue", { teamIds: data.items.slice(0, 5).map((team) => team.team_id), slots: [item.slot] }), onClose);
  return (
    <Dialog wide title={item ? `Yerine takım bul · ${slotShort(item.slot)} ${item.slot.venue_name}` : "Yerine takım bul"} onClose={onClose}
      footer={<><button type="button" className={cls.btn} disabled={busy || !item} onClick={() => act(() => send("delete", `/call-desk/cancellations/${cancelId}`), onClose)}>Yerini doldurma</button><span className="cd-grow" /><button type="button" className={cls.btn} disabled={busy || !data?.items.length} onClick={queue}>{data?.items.length ? `İlk ${Math.min(5, data.items.length)} takımı arama sırasına ekle` : "Arama sırasına ekle"}</button></>}>
      {item ? <p className="cd-muted">{item.cancelled_by === "team" ? `${item.team_name} vazgeçti` : "Saha iptal etti"} ({item.reason_label.toLocaleLowerCase("tr-TR")}). {waiting ? `${waiting} rakip bekliyor.` : "Saat boş, iki takım gerekiyor."}</p> : null}
      {error ? <p className="cd-error" role="alert">{error}</p> : null}
      {!data && !error ? <p className="cd-muted">Uygun takımlar aranıyor…</p> : null}
      {data && !data.items.length ? <div className="cd-empty"><b>Bu saate uygun takım bulunamadı</b><p>Takımlar bölümünden seçerek arama listesi oluşturabilirsiniz.</p></div> : null}
      <ul className="cd-suggest">{(data?.items || []).map((team) => { const person = contact(data.teams, team.team_id); return (
        <li key={team.team_id}>
          <span className="cd-suggest__team"><b>{team.team_name}{team.waiting ? <em className="cd-tag">Bekliyor</em> : team.standby ? <em className="cd-tag">Yedek</em> : null}{team.reliability?.level === "risky" ? <em className="cd-tag is-risk">Sık iptal ediyor</em> : null}</b><small>{(team.waiting ? team.reasons.slice(1) : team.reasons).join(" · ") || (team.waiting ? team.reasons[0] : "")}</small>{team.last_call ? <small>Son arama {ago(team.last_call.created_at)}: {outcomeOf(team.last_call.outcome).label}</small> : null}</span>
          {person.tel ? <button type="button" className={cls.btn} title={person.phone} aria-label={`${team.team_name} ara`} onClick={() => openUrl(person.tel)}><Icon name="phone" /> Ara</button> : <small>Telefon yok</small>}
          <button type="button" className={cls.primary} disabled={busy} aria-label={`${team.team_name} kabul etti`} onClick={() => place(team)}>Kabul etti</button>
        </li>); })}</ul>
    </Dialog>
  );
}

/** İptal → kurtarma zinciri. */
export default function MatchCancel({ match, teamId, onClose, onNotice, onChanged }) {
  const [cancelId, setCancelId] = useState("");
  if (cancelId) return <RecoverDialog cancelId={cancelId} onClose={onClose} onNotice={onNotice} onChanged={onChanged} />;
  return <CancelForm match={match} teamId={teamId} onClose={onClose} onCancelled={(data, done) => { onNotice?.(data.message); onChanged?.(); if (done) onClose(); else setCancelId(data.item.cancel_id); }} />;
}
