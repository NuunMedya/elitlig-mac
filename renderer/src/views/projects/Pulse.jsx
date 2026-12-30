// Genel bakışın "Bugün" bölümü: proje sağlığı, bu haftanın işleri, harcanan süre
// özeti ve durum raporu (yazdır / PDF, kopyala, WhatsApp).
import React, { useMemo, useState } from "react";
import { Field, Icon, Modal, Segmented, useToast } from "../../components/ui";
import { useResource } from "../../api";
import { minutesLabel, projectHealth, reportHtml, reportText, statusReport, weekPlan } from "../../lib/projectInsights";
import { dueLabel } from "../../lib/projectUtils";
import { BASE } from "./common";
import { copyText } from "./proposals/salesCommon";
import { closedStages } from "./LeadTools";

const LEVEL_ICON = { good: "check", watch: "info", risk: "alert" };
const TYPE_ICON = { step: "list", lead: "phone", question: "help" };
const TAB = { surec: "process", butce: "budget", sorular: "questions", kisiler: "leads" };

function ReportDialog({ ctx, closed, finance, onClose }) {
  const { project, settings } = ctx;
  const toast = useToast();
  const [days, setDays] = useState("7");
  const [text, setText] = useState(null);
  const report = useMemo(() => statusReport({
    project, steps: ctx.steps, leads: ctx.leads, questions: ctx.questions, activities: ctx.activities, phases: ctx.phases, finance, closed, days: Number(days), personName: (id) => ctx.people[id]?.name || "",
    wonKeys: new Set([...settings.lead_stages, ...(settings.supplier_stages || [])].filter((s) => s.won).map((s) => s.key)),
  }), [ctx, project, settings, finance, closed, days]);
  const body = text ?? reportText(report);
  const title = `${project.name} - Durum raporu`.replace(/[\\/:*?"<>|]/g, "-");
  const html = () => reportHtml(report, project.color);
  return (
    <Modal title="Durum raporu" onClose={onClose} width={680} footer={<>
      <button type="button" className="btn" onClick={() => window.elitlig.app.openExternal(`https://wa.me/?text=${encodeURIComponent(body)}`)}><Icon name="message" size={13} /> WhatsApp</button>
      <button type="button" className="btn" onClick={async () => { const ok = await copyText(body); toast(ok ? "Rapor kopyalandı." : "Kopyalanamadı; metni seçip kopyalayın.", { tone: ok ? "success" : "error" }); }}><Icon name="copy" size={13} /> Kopyala</button>
      <span className="spacer" />
      <button type="button" className="btn" onClick={() => window.elitlig.print(html(), title)}><Icon name="printer" size={13} /> Yazdır</button>
      <button type="button" className="btn btn--primary" onClick={() => window.elitlig.pdf(html(), title)}><Icon name="download" size={13} /> PDF</button>
    </>}>
      <div className="composer">
        <Segmented size="sm" value={days} onChange={(d) => { setDays(d); setText(null); }} options={[{ value: "7", label: "Son 7 gün" }, { value: "14", label: "14 gün" }, { value: "30", label: "30 gün" }]} ariaLabel="Raporun dönemi" />
        <Field label="Metin (göndermeden önce düzeltebilirsiniz)"><textarea rows={16} value={body} onChange={(e) => setText(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

export default function Pulse({ ctx }) {
  const { project, settings, steps, leads, questions } = ctx;
  const financeRes = useResource(`${BASE}/${project.id}/finance`);
  const timesRes = useResource(`${BASE}/${project.id}/times`);
  const finance = financeRes.data?.totals || null;
  const times = timesRes.data;
  const [reporting, setReporting] = useState(false);
  const [all, setAll] = useState(false);
  const closed = useMemo(() => new Set([...closedStages(settings), ...closedStages({ lead_stages: settings.supplier_stages || [] })]), [settings]);
  const health = useMemo(() => projectHealth({ steps, questions, leads, closed, finance, project }), [steps, questions, leads, closed, finance, project]);
  const plan = useMemo(() => weekPlan({ steps, leads, questions, closed }), [steps, leads, questions, closed]);
  const rows = [...plan.overdue.map((x) => ({ ...x, late: true })), ...plan.days.flatMap((d) => d.items)];
  const open = (x) => (x.type === "step" ? ctx.openStep(x.id) : x.type === "lead" ? ctx.openLead(x.id) : ctx.setTab("questions", { question: x.id }));
  return (
    <div className="pw-pulse">
      <section className={`card pw-health is-${health.level}`} aria-label="Proje sağlığı">
        <header className="card__head"><h2 className="card__title"><Icon name={LEVEL_ICON[health.level]} strokeWidth={2.4} /> {health.label}</h2><button type="button" className="btn btn--sm" onClick={() => setReporting(true)}><Icon name="file" size={13} /> Durum raporu</button></header>
        <ul>{health.items.map((x) => <li key={x.key} className={`is-${x.level}`}><button type="button" onClick={() => ctx.setTab(TAB[x.tab] || x.tab)}><Icon name={LEVEL_ICON[x.level]} size={13} strokeWidth={2.4} /><b>{x.label}</b><span>{x.detail}</span></button></li>)}</ul>
        {times?.total > 0 && <p className="muted small"><Icon name="clock" size={12} /> Harcanan süre <b>{minutesLabel(times.total)}</b>{times.week > 0 && <> · son 7 gün {minutesLabel(times.week)}</>}{times.by_user.length > 1 && <> · {times.by_user.slice(0, 3).map((u) => `${u.name} ${minutesLabel(u.minutes)}`).join(", ")}</>}</p>}
      </section>
      <section className="card" aria-label="Bu hafta">
        <header className="card__head"><h2 className="card__title"><Icon name="calendar" /> Bu hafta</h2><span className="muted small">{plan.count} iş{plan.overdue.length ? <> · <b className="text-red">{plan.overdue.length} gecikmiş</b></> : ""}</span></header>
        {!rows.length ? <p className="muted small">Önümüzdeki 7 günde tarihli iş yok.</p> : (all ? rows : rows.slice(0, 6)).map((x) => (
          <button key={`${x.type}${x.id}`} type="button" className="fu-row" onClick={() => open(x)}><Icon name={TYPE_ICON[x.type]} size={13} /><span className="fu-row__main"><strong>{x.title}</strong>{x.detail && <small>{x.detail}</small>}</span><span className={`fu-row__when ${x.late ? "text-red" : ""}`}>{dueLabel(x.day)}</span></button>
        ))}
        {rows.length > 6 && <button type="button" className="link-btn small" onClick={() => setAll((v) => !v)}>{all ? "Daha az göster" : `Tümünü göster (${rows.length})`}</button>}
      </section>
      {reporting && <ReportDialog ctx={ctx} closed={closed} finance={finance} onClose={() => setReporting(false)} />}
    </div>
  );
}
