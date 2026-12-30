// Takım karnesi: güvenilirlik, telefonu açtığı saatler, ödeme durumu, sabit saat
// ve yedek kaydı. Arama masasında ve takım kartında durur; site ve masaüstünde aynıdır.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { load } from "./kit";
import { CHANCES, LEVEL_TONES, WEEKDAYS, dayTitle, hhmm, money, ratingOf, reliabilityText, standbyText } from "./callDeskUtils";
import { StandbyDialog, StandingDialog } from "./RegularDialogs";
import "./callDesk.css";

const Row = ({ label, children }) => <div><dt>{label}</dt><dd>{children}</dd></div>;

export default function TeamScore({ teamId, onNotice, onChanged, title = "Takım karnesi" }) {
  const [card, setCard] = useState(null);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState("");
  const request = useRef(0);
  const fetchCard = useCallback(async () => {
    request.current += 1;
    const token = request.current;
    try { const data = await load(`/call-desk/teams/${teamId}/card`); if (!data?.reliability) throw new Error("Takım karnesi açılamadı."); if (token === request.current) { setCard(data); setError(""); } } catch (failure) { if (token === request.current) setError(failure.message); }
  }, [teamId]);
  useEffect(() => { setCard(null); fetchCard(); return () => { request.current += 1; }; }, [fetchCard]);
  const saved = () => { fetchCard(); onChanged?.(); };
  if (error && !card) return <section className="cd-scope cd-score"><h3>{title}</h3><p className="cd-muted">{error} <button type="button" className="cd-link" onClick={fetchCard}>Yeniden dene</button></p></section>;
  if (!card) return <section className="cd-scope cd-score"><h3>{title}</h3><p className="cd-muted">Yükleniyor…</p></section>;
  const { reliability, phone, payment, chance, standing, standby, feedback } = card;
  const chanceInfo = CHANCES[chance.level];
  return (
    <section className="cd-scope cd-score">
      <h3>{title}</h3>
      <dl>
        <Row label="Güvenilirlik"><span className="cd-status"><i className={`cd-dot is-${LEVEL_TONES[reliability.level]}`} />{reliability.label}</span><small>{reliabilityText(reliability)}{reliability.last_cancel ? `. Son iptal ${dayTitle(reliability.last_cancel.date)}: ${reliability.last_cancel.reason_label.toLocaleLowerCase("tr-TR")}` : ""}</small></Row>
        <Row label="Maça dönme ihtimali"><span className="cd-status"><i className={`cd-dot is-${chanceInfo.tone}`} />{chanceInfo.label}</span>{chance.reasons.length ? <small>{chance.reasons.join(" · ")}</small> : null}</Row>
        <Row label="Telefonu açtığı saat">{phone.best ? <>{phone.best.label}<small>{phone.best.calls} aramanın {phone.best.reached} tanesinde açtı</small></> : <span className="cd-muted">Henüz belli değil</span>}</Row>
        {payment ? <Row label="Ödeme">{payment.pending ? <><span className="cd-status"><i className="cd-dot is-red" />{money(payment.pending)} bekliyor</span><small>{payment.count} kayıt</small></> : payment.records ? <span className="cd-status"><i className="cd-dot is-green" />Bekleyen ödemesi yok</span> : <span className="cd-muted">Muhasebede kaydı yok</span>}</Row> : null}
        {feedback ? <Row label="Son maç sonrası"><span className="cd-status"><i className={`cd-dot is-${ratingOf(feedback.rating).tone}`} />{ratingOf(feedback.rating).label}</span><small>{[dayTitle(feedback.date), feedback.note].filter(Boolean).join(" · ")}</small></Row> : null}
        <Row label="Sabit saat">{standing.map((item) => <span key={item.standing_id}>{WEEKDAYS[item.day]} {hhmm(item.hour, item.minute)} · {item.venue_name}</span>)}<button type="button" className="cd-link" onClick={() => setDialog("standing")}>{standing.length ? "Bir saat daha ver" : "Sabit saat ver"}</button></Row>
        <Row label="Yedek listesi">{standby ? <span>{standbyText(standby)}</span> : null}<button type="button" className="cd-link" onClick={() => setDialog("standby")}>{standby ? "Düzenle" : "Yedeğe ekle"}</button></Row>
      </dl>
      {dialog === "standing" ? <StandingDialog team={card.team} onClose={() => setDialog("")} onSaved={saved} onNotice={onNotice} /> : null}
      {dialog === "standby" ? <StandbyDialog team={card.team} entry={standby} onClose={() => setDialog("")} onSaved={saved} onNotice={onNotice} /> : null}
    </section>
  );
}
