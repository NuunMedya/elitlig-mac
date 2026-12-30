// Proje içinde arama: kişi, adım, soru ve görüşme notları tek kutuda ("/" ile açılır).
import React, { useEffect, useMemo, useState } from "react";
import { Icon, Modal } from "../../components/ui";
import { searchProject } from "../../lib/projectInsights";
import { Marked } from "./LeadNotes";

const ICONS = { leads: "user", steps: "list", questions: "help", notes: "message" };

export default function ProjectSearch({ ctx }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, textarea, select, [contenteditable='true']") || document.querySelector(".modal")) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const close = () => { setOpen(false); setQ(""); setAt(0); };
  const groups = useMemo(() => (open ? searchProject(ctx, q) : []), [open, ctx, q]);
  const flat = groups.flatMap((g) => g.items.map((x) => ({ ...x, group: g.key })));
  const go = (x) => {
    close();
    const lead = x.group === "leads" ? x.id : x.group === "notes" ? x.lead_id : null;
    const step = x.group === "steps" ? x.id : x.group === "notes" ? x.step_id : null;
    if (lead) ctx.openLead(lead); else if (step) ctx.openStep(step); else if (x.group === "questions") ctx.setTab("questions", { question: x.id }); else ctx.setTab("activity");
  };
  const keys = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(flat.length - 1, i + 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    if (e.key === "Enter" && flat[at]) { e.preventDefault(); go(flat[at]); }
  };
  let i = -1;
  return (
    <>
      <button type="button" className="icon-btn" onClick={() => setOpen(true)} aria-label="Projede ara" title="Projede ara ( / )"><Icon name="search" size={16} /></button>
      {open && (
        <Modal title="Projede ara" onClose={close} width={560}>
          <input type="search" autoFocus value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={keys} placeholder="Kişi, telefon, adım, soru, görüşme notu…" aria-label="Projede ara" />
          <div className="pw-find" aria-live="polite">
            {groups.map((g) => (
              <section key={g.key}><h4>{g.label} <small>{g.total}</small></h4>
                {g.items.map((x) => { i += 1; const n = i; return <button key={x.id} type="button" className={n === at ? "is-on" : ""} onMouseMove={() => setAt(n)} onClick={() => go(flat[n])}><Icon name={ICONS[g.key]} size={13} /><span><strong><Marked text={x.title} q={q} /></strong>{x.detail && <small>{x.detail}</small>}</span></button>; })}
              </section>
            ))}
            {q.trim().length > 1 && !groups.length && <p className="muted small">Sonuç yok.</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
