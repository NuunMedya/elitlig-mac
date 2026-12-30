// Takip → Benim işlerim: bütün projelerden bana atanan adımlar, vadeye göre.
import React, { useState } from "react";
import { Empty, Icon, Spinner } from "../../components/ui";
import { request, useResource } from "../../api";
import { groupByDue } from "../../lib/projectInsights";
import { dueLabel } from "../../lib/projectUtils";
import { BASE, StatusSelect, useRun } from "./common";
import "./work.css";

export default function MyWork({ statuses, onOpen, onChanged }) {
  const res = useResource(`${BASE}/my-work`);
  const run = useRun();
  const [gone, setGone] = useState(() => new Map()); // id → yeni durum (yanıt beklenirken)
  const items = (res.data?.items || []).map((s) => (gone.has(s.id) ? { ...s, status: gone.get(s.id) } : s)).filter((s) => s.status !== "done");
  const setStatus = async (s, status) => {
    setGone((m) => new Map(m).set(s.id, status));
    const r = await request({ method: "PATCH", path: `${BASE}/${s.project_id}/steps/${s.id}`, body: { status } });
    if (run(r, status === "done" ? `“${s.title}” tamamlandı.` : null)) { if (!r.queued) { await res.reload({ quiet: true }); onChanged?.(); } else return; }
    setGone((m) => { const n = new Map(m); n.delete(s.id); return n; });
  };
  return (
    <section className="card pw-mywork" aria-label="Benim işlerim">
      <header className="card__head"><h2 className="card__title"><Icon name="user" /> Benim işlerim</h2><span className="muted small">{items.length}</span></header>
      {!res.data && res.loading ? <Spinner /> : !items.length ? <Empty icon="checkSquare" title={res.error ? "İşler yüklenemedi" : "Üzerinizde açık iş yok"} text={res.error ? res.error.message : "Size atanan ya da rolünüzün sorumlu olduğu adımlar burada toplanır."} /> : groupByDue(items).map((g) => (
        <div key={g.key}>
          <h4 className={g.key === "overdue" ? "text-red" : ""}>{g.label} <small>{g.items.length}</small></h4>
          {g.items.map((s) => (
            <div key={s.id} className="pw-mywork__row" style={{ "--pc": s.project_color || "#7c3aed" }}>
              <button type="button" className="pw-mywork__check" disabled={!s.can_edit} onClick={() => setStatus(s, "done")} aria-label={`Tamamla: ${s.title}`} title="Tamamla"><Icon name="check" size={11} strokeWidth={3} /></button>
              <button type="button" className="pw-mywork__main" onClick={() => onOpen(s.project_id, { tab: "process", step: s.id })}><strong>{s.title}</strong><small>{s.project_name}{s.phase_name ? ` · ${s.phase_name}` : ""}{s.checklist_total ? ` · ${s.checklist_done}/${s.checklist_total} madde` : ""}</small></button>
              {["high", "urgent"].includes(s.priority) && <Icon name="flag" size={13} className={s.priority === "urgent" ? "text-red" : "text-amber"} />}
              {s.due_date && <span className={`small ${g.key === "overdue" ? "text-red" : "muted"}`}>{dueLabel(s.due_date)}</span>}
              <StatusSelect size="sm" value={s.status} statuses={(statuses || []).filter((x) => x.key !== "skipped")} disabled={!s.can_edit} onChange={(v) => setStatus(s, v)} />
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
