// Gün sonu: oynanan maçların ücreti (alındı / borçlu), maç sonrası aramalar,
// ekibin gün özeti ve yarının hazırlığı. Ücret maç muhasebesine yazılır.
// Site ve masaüstünde aynıdır.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, Icon, cls, copyText, load, openUrl, send } from "./kit";
import { FEE_METHODS, ago, dayReport, dayTitle, hhmm, money, outcomeOf, ratingOf, shiftDay, slotKey, slotShort } from "./callDeskUtils";
import "./callDesk.css";

const methodLabel = (key) => FEE_METHODS.find(([value]) => value === key)?.[1] || "";

/** Tutar, ödeme yöntemi, borç ya da silme. */
function FeeDialog({ match, team, initialStatus = "paid", onClose, onSaved, onNotice }) {
  const [amount, setAmount] = useState(String(team.fee?.amount ?? team.suggested ?? "").replace(".", ","));
  const [status, setStatus] = useState(team.fee?.status || initialStatus);
  const [method, setMethod] = useState(team.fee?.method || "nakit");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (value) => {
    setBusy(true);
    try { const data = await send("put", "/call-desk/fees", { matchId: match.match_id, teamId: team.team_id, amount: value, status, method: status === "paid" ? method : undefined }); onNotice?.(data.message); onSaved(); onClose(); } catch (failure) { setError(failure.message); setBusy(false); }
  };
  return (
    <Dialog title={`${team.team_name} maç ücreti`} onClose={onClose} footer={<>{team.fee ? <button type="button" className={cls.danger} disabled={busy} onClick={() => save("")}>Kaydı sil</button> : null}<span className="cd-grow" /><button type="button" className={cls.btn} onClick={onClose}>Vazgeç</button><button type="submit" form="cd-fee" className={cls.primary} disabled={busy || !amount.trim()}>Kaydet</button></>}>
      <form id="cd-fee" className="cd-form" onSubmit={(event) => { event.preventDefault(); save(amount.trim()); }}>
        <label>Tutar (TL)<input className={cls.input} inputMode="decimal" value={amount} autoFocus onChange={(event) => setAmount(event.target.value)} /></label>
        <div className="cd-field"><span>Durum</span><div className={cls.seg} role="group" aria-label="Ücret durumu">{[["paid", "Alındı"], ["pending", "Borçlu"]].map(([key, label]) => <button key={key} type="button" className={cls.segBtn(status === key)} aria-pressed={status === key} onClick={() => setStatus(key)}>{label}</button>)}</div></div>
        {status === "paid" ? <label>Nasıl ödendi?<select className={cls.input} value={method} onChange={(event) => setMethod(event.target.value)}>{FEE_METHODS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label> : null}
      </form>
      {error ? <p className="cd-error" role="alert">{error}</p> : null}
    </Dialog>
  );
}

const Tile = ({ label, value, note }) => <div className="cd-tile"><span>{label}</span><b>{value}</b><small>{note}</small></div>;

export default function DayClose({ onNotice, onOpenTeam, onOpenSlot, onStart, onChanged, refreshKey = 0 }) {
  const [date, setDate] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState([]);
  const [dialog, setDialog] = useState(null);
  const request = useRef(0);
  const fetchData = useCallback(async () => {
    request.current += 1;
    const token = request.current;
    try { const body = await load("/call-desk/day", { date }); if (token === request.current) { setData(body); setError(""); } } catch (failure) { if (token === request.current) setError(failure.message); }
  }, [date]);
  useEffect(() => { fetchData(); return () => { request.current += 1; }; }, [fetchData, refreshKey]);
  const saved = () => { fetchData(); onChanged?.(); };

  // Tek tık: bilinen tutarla alındı / borçlu. Tutar bilinmiyorsa pencere açılır.
  const mark = async (match, team, status) => {
    const amount = team.fee?.amount ?? team.suggested;
    if (amount == null) { setDialog({ match, team: { ...team, fee: null }, status }); return; }
    // Takımlar birbirini beklemez: art arda basılan her ücret kaydedilir.
    const key = `${slotKey(match.slot)}:${team.team_id}`;
    if (busy.includes(key)) return;
    setBusy((all) => [...all, key]);
    try { await send("put", "/call-desk/fees", { matchId: match.match_id, teamId: team.team_id, amount, status, method: status === "paid" ? "nakit" : undefined }); await fetchData(); onChanged?.(); } catch (failure) { onNotice?.(failure.message, "error"); } finally { setBusy((all) => all.filter((item) => item !== key)); }
  };

  if (error && !data) return <div className="cd-scope cd-empty" role="alert"><b>Gün sonu açılamadı</b><p>{error}</p><button type="button" className={cls.btn} onClick={fetchData}>Yeniden dene</button></div>;
  if (!data) return <p className="cd-scope cd-muted cd-pad">Gün hazırlanıyor…</p>;

  const { calls, fees, tomorrow, left } = data;
  const finished = data.matches.filter((match) => match.finished).length;
  const report = dayReport(data);
  const copy = async () => { try { await copyText(report); onNotice?.("Özet kopyalandı."); } catch { onNotice?.("Kopyalanamadı. Yeniden deneyin.", "error"); } };
  const waiting = left ? [[left.overdue + left.today, "geri arama"], [left.new, "yeni talep"], [left.after, "maç sonrası arama"], [left.lapsed, "kopan takım"]].filter(([count]) => count) : [];
  const name = (team) => (onOpenTeam ? <button type="button" className="cd-link cd-link--text" onClick={() => onOpenTeam(team.team_id)}>{team.team_name}</button> : <b>{team.team_name}</b>);
  const feeCell = (match, team) => {
    const working = busy.includes(`${slotKey(match.slot)}:${team.team_id}`);
    if (!fees || !match.fee_ready) return null;
    if (team.fee) return (
      <>
        {data.can_manage_fees && team.fee.status === "pending" ? <button type="button" className={`${cls.btn} cd-ok`} disabled={working} aria-label={`${team.team_name} ücreti alındı`} onClick={() => mark(match, team, "paid")}>Alındı</button> : null}
        {data.can_manage_fees ? <button type="button" className={`cd-fee is-${team.fee.status}`} title="Ücreti düzenle" aria-label={`${team.team_name} ücreti: ${money(team.fee.amount)} ${team.fee.status === "paid" ? "alındı" : "borçlu"}, düzenle`} onClick={() => setDialog({ match, team })}><b>{money(team.fee.amount)}</b><small>{team.fee.status === "paid" ? ["Alındı", methodLabel(team.fee.method)].filter(Boolean).join(" · ") : "Borçlu"}</small></button>
          : <span className={`cd-fee is-${team.fee.status}`}><b>{money(team.fee.amount)}</b><small>{team.fee.status === "paid" ? "Alındı" : "Borçlu"}</small></span>}
      </>);
    if (!data.can_manage_fees) return <small className="cd-muted">Ücret işlenmedi</small>;
    return (
      <>
        <button type="button" className={cls.btn} disabled={working} aria-label={`${team.team_name} borçlu`} onClick={() => mark(match, team, "pending")}>Borçlu</button>
        <button type="button" className={`${cls.btn} cd-ok`} disabled={working} aria-label={`${team.team_name} ücreti alındı`} onClick={() => mark(match, team, "paid")}>{team.suggested ? `${money(team.suggested)} alındı` : "Alındı"}</button>
      </>);
  };
  const followText = (match, team) => {
    if (!match.finished) return "Maç henüz bitmedi";
    const parts = [];
    if (team.after?.rating) parts.push(ratingOf(team.after.rating).label);
    if (team.after?.outcome) parts.push(`${outcomeOf(team.after.outcome).label} (${ago(team.after.at)})`);
    if (team.next) parts.push(`Sonraki maçı ${slotShort(team.next)}`);
    return parts.join(" · ") || "Maç sonrası aranmadı";
  };
  const canCall = (match, team) => Boolean(onStart && match.finished && !team.next && (!team.after?.outcome || team.after.outcome === "no_answer") && match.slot.date >= shiftDay(data.today, -3));

  return (
    <div className="cd-scope cd-close">
      <div className="cd-toolbar">
        <div className="cd-row cd-period"><button type="button" className={cls.icon} aria-label="Önceki gün" onClick={() => setDate(shiftDay(data.date, -1))}><Icon name="chevronLeft" /></button><b>{dayTitle(data.date)}{data.is_today ? " · bugün" : ""}</b><button type="button" className={cls.icon} aria-label="Sonraki gün" disabled={data.date >= data.today} onClick={() => setDate(shiftDay(data.date, 1))}><Icon name="chevronRight" /></button></div>
        <span className="cd-grow" />
        <button type="button" className={cls.btn} onClick={copy}><Icon name="copy" /> Özeti kopyala</button>
        <button type="button" className={cls.btn} onClick={() => openUrl(`https://wa.me/?text=${encodeURIComponent(report)}`)}><Icon name="message" /> WhatsApp'a gönder</button>
      </div>
      {error ? <p className="cd-error" role="alert">{error}</p> : null}
      <div className="cd-tiles">
        <Tile label="Oynanan maç" value={finished} note={data.matches.length > finished ? `${data.matches.length - finished} maç daha var` : calls.cancelled ? `${calls.cancelled} iptal, ${calls.recovered} tanesinin yeri doldu` : "İptal yok"} />
        {fees ? <Tile label="Alınan ücret" value={money(fees.paid)} note={`${fees.paid_count} takım ödedi`} /> : <Tile label="Bozulan maç" value={calls.cancelled} note={calls.cancelled ? `${calls.recovered} tanesinin yeri doldu` : "İptal yok"} />}
        {fees ? <Tile label="Borç" value={money(fees.pending)} note={[fees.pending_count ? `${fees.pending_count} takım` : "", fees.missing_count ? `${fees.missing_count} takım işlenmedi` : ""].filter(Boolean).join(" · ") || "Borçlu takım yok"} /> : <Tile label="Olumlu yanıt" value={calls.totals.positive} note="takım maç istedi" />}
        <Tile label="Arama" value={calls.totals.calls} note={`${calls.totals.reached} ulaşıldı · ${calls.totals.matches} maç ayarlandı`} />
      </div>
      <div className="cd-command__grid">
        <section className="cd-box cd-sec" aria-label="Maçlar"><header><h3>Maçlar ve ücretler <b>{data.matches.length}</b></h3></header>
          {data.matches.length ? <ul className="cd-matchlist">{data.matches.map((match) => (
            <li key={slotKey(match.slot)}>
              <header><b>{hhmm(match.slot.hour, match.slot.minute)}</b><span>{match.slot.venue_name}{match.score ? ` · ${match.score.home}–${match.score.away}` : ""}</span><span className="cd-grow" />{onOpenSlot ? <button type="button" className={cls.icon} title="Programda aç" aria-label={`${slotShort(match.slot)} maçını programda aç`} onClick={() => onOpenSlot(match.slot)}><Icon name="calendar" /></button> : null}</header>
              {match.teams.map((team) => (
                <div key={team.team_id} className="cd-side-row">
                  <span className="cd-side-row__name"><span>{name(team)}</span><small className="cd-status">{team.after?.rating ? <i className={`cd-dot is-${ratingOf(team.after.rating).tone}`} /> : null}{followText(match, team)}</small>{team.after?.note ? <small className="cd-muted">{team.after.note}</small> : null}</span>
                  <span className="cd-side-row__actions">{canCall(match, team) ? <button type="button" className={cls.btn} aria-label={`${team.team_name} takımını ara`} onClick={() => onStart("", team.team_id)}><Icon name="phone" /> Ara</button> : null}
                  {feeCell(match, team)}</span>
                </div>))}
              {match.fee_note ? <p className="cd-muted cd-feenote">{match.fee_note}</p> : null}
            </li>))}</ul> : <p className="cd-muted">Bu günde ayarlanmış maç yok.</p>}
        </section>
        <div className="cd-command__side">
          {waiting.length ? (
            <section className="cd-box cd-sec" aria-label="Bugünden kalan"><header><h3>Bugünden kalan</h3><span className="cd-grow" />{onStart ? <button type="button" className="cd-link" onClick={() => onStart("")}>Sırayla ara</button> : null}</header>
              <ul className="cd-sums">{waiting.map(([count, label]) => <li key={label}><b>{count}</b> {label}</li>)}</ul></section>
          ) : null}
          <section className="cd-box cd-sec" aria-label="Ertesi gün"><header><h3>{data.is_today ? "Yarın" : dayTitle(tomorrow.date)}</h3></header>
            <ul className="cd-sums"><li><b>{tomorrow.matches}</b> maç{tomorrow.matches ? `, ${tomorrow.confirmed} tanesinin teyidi tamam` : ""}</li>{tomorrow.half ? <li><b>{tomorrow.half}</b> saat rakip bekliyor</li> : null}{tomorrow.open ? <li><b>{tomorrow.open}</b> boş saat</li> : null}{tomorrow.callbacks ? <li><b>{tomorrow.callbacks}</b> geri arama</li> : null}</ul></section>
          <section className="cd-box cd-sec" aria-label="Ekip"><header><h3>Ekip</h3></header>
            {calls.people.length ? <div className="cd-tablewrap"><table className="cd-table"><thead><tr><th>Kişi</th><th className="is-num">Arama</th><th className="is-num">Ulaşılan</th><th className="is-num">Maç</th></tr></thead><tbody>{calls.people.map((row) => <tr key={row.user_id || "yok"}><td><b>{row.name}</b></td><td className="is-num">{row.calls}</td><td className="is-num">{row.reached}</td><td className="is-num">{row.matches}</td></tr>)}</tbody></table></div> : <p className="cd-muted">Bu günde arama yapılmadı.</p>}</section>
        </div>
      </div>
      {dialog ? <FeeDialog match={dialog.match} team={dialog.team} initialStatus={dialog.status} onClose={() => setDialog(null)} onSaved={saved} onNotice={onNotice} /> : null}
    </div>
  );
}
