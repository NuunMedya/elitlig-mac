// Takımın son görüşmeleri tek çizgide: çağrı merkezi aramaları (kartla gelir)
// ve takıma bağlı Rehber kişileriyle, projelerdeki görüşmeler. Diğer kaynaklar
// ayrı ve hafif bir istekle gelir; gelmezse yalnız aramalar görünür.
// Site ve masaüstünde aynıdır.
import React, { useEffect, useMemo, useState } from "react";
import { Icon, load } from "./kit";
import { ago, durationText, outcomeOf } from "./callDeskUtils";
import "./callDesk.css";

const SOURCES = { contact: { label: "Rehber", icon: "card" }, project: { label: "Projeler", icon: "list" } };

/** Aramalar ile diğer görüşmeler, yeniden eskiye. */
export const mergeTalks = (calls, others) => [
  ...(calls || []).map((call) => ({ key: `call:${call.call_id}`, at: call.created_at, call })),
  ...(others || []).filter((talk) => talk.source !== "call").map((talk) => ({ key: talk.key, at: talk.at, talk })),
].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

export function useOtherTalks(teamId) {
  const [data, setData] = useState({ id: null, items: [] });
  useEffect(() => {
    let alive = true;
    if (!teamId) return undefined;
    load(`/call-desk/teams/${teamId}/timeline`, { calls: 0 })
      .then((result) => { if (alive) setData({ id: teamId, items: result?.items || [] }); })
      .catch(() => { if (alive) setData({ id: teamId, items: [] }); });
    return () => { alive = false; };
  }, [teamId]);
  return data.id === teamId ? data.items : [];
}

const Row = ({ row }) => {
  if (row.call) {
    const { call } = row;
    return <li><i className={`cd-dot is-${outcomeOf(call.outcome).tone}`} /><div><b>{outcomeOf(call.outcome).label}</b><small>{[ago(call.created_at), call.created_by_name, durationText(call.duration_seconds)].filter(Boolean).join(" · ")}</small>{call.reason_label ? <p>Neden: {call.reason_label}</p> : null}{call.note ? <p>{call.note}</p> : null}</div></li>;
  }
  const { talk } = row;
  const source = SOURCES[talk.source] || SOURCES.contact;
  return (
    <li><span className="cd-talk__icon" title={source.label}><Icon name={source.icon} size={11} /></span><div>
      <b>{talk.label}</b><small>{[ago(talk.at), source.label, talk.context || talk.contact_name, talk.by].filter(Boolean).join(" · ")}</small>{talk.body ? <p>{talk.body}</p> : null}
    </div></li>
  );
};

/** Arama masası: aramalar ve diğer kaynaklar birlikte. */
export default function TeamTalks({ teamId, calls }) {
  const others = useOtherTalks(teamId);
  const [all, setAll] = useState(false);
  useEffect(() => { setAll(false); }, [teamId]);
  const rows = useMemo(() => mergeTalks(calls, others), [calls, others]);
  if (!rows.length) return <p className="cd-muted">Bu takımla henüz görüşülmedi.</p>;
  return (
    <>
      <ul className="cd-history">{(all ? rows : rows.slice(0, 5)).map((row) => <Row key={row.key} row={row} />)}</ul>
      {rows.length > 5 ? <button type="button" className="cd-link" onClick={() => setAll((value) => !value)}>{all ? "Daha az göster" : `Tümünü göster (${rows.length})`}</button> : null}
    </>
  );
}

/** Takım kartı: aramalar zaten listelendiği için yalnız diğer kaynaklar; yoksa hiç görünmez. */
export function OtherTalks({ teamId, className = "", titleClass = "" }) {
  const others = useOtherTalks(teamId);
  const rows = useMemo(() => mergeTalks([], others), [others]);
  if (!rows.length) return null;
  return (
    <section className={`cd-scope ${className}`}>
      <h3 className={titleClass}>Rehber ve projelerdeki görüşmeler</h3>
      <ul className="cd-history">{rows.slice(0, 6).map((row) => <Row key={row.key} row={row} />)}</ul>
    </section>
  );
}
