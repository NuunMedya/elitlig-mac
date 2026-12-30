// Adım panelinin ek bölümleri: önce bitmesi gerekenler, dosyalar, harcanan süre
// ve yorumlar (sistemin yazdığı değişiklikler ayrı ve kapalı durur).
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Icon, useToast } from "../../components/ui";
import { del, get, request } from "../../api";
import { fold, minutesLabel, parseMinutes, waitingOn } from "../../lib/projectInsights";
import { BASE, label, openLink, useRun } from "./common";
import { Timeline } from "./LeadPanel";
import { STATUS_COLORS } from "./StepViews";

export function StepDepends({ ctx, step }) {
  const { steps, canEdit, actions, meta } = ctx;
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const deps = step.depends_on || [];
  const linked = steps.filter((s) => deps.includes(s.id));
  const next = waitingOn(step, steps);
  const save = (depends_on) => actions.updateStep(step, { depends_on });
  const found = useMemo(() => {
    const n = fold(q);
    return steps.filter((s) => s.id !== step.id && !deps.includes(s.id) && !s.depends_on?.includes(step.id) && (!n || fold(s.title).includes(n)))
      .sort((a, b) => (a.phase_id === step.phase_id ? 0 : 1) - (b.phase_id === step.phase_id ? 0 : 1)).slice(0, 7);
  }, [q, steps, step]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!canEdit && !linked.length && !next.length) return null;
  const row = (s, removable) => (
    <li key={s.id}><i style={{ background: STATUS_COLORS[s.status] }} title={label(meta.step_statuses, s.status)} /><button type="button" onClick={() => ctx.openStep(s.id)}>{s.title}</button>{removable && canEdit && <button type="button" className="icon-btn icon-btn--xs" onClick={() => save(deps.filter((id) => id !== s.id))} aria-label={`${s.title} bağını kaldır`}><Icon name="x" size={12} /></button>}</li>
  );
  const pick = (s) => { save([...deps, s.id]); setQ(""); };
  return (
    <section className="drawer__section">
      <h4 className="pw-sec"><span><Icon name="lock" size={12} /> Önce bitmesi gerekenler</span>{canEdit && <button type="button" className="link-btn small" aria-expanded={adding} onClick={() => { setAdding((v) => !v); setQ(""); }}>{adding ? "Kapat" : "Adım seç"}</button>}</h4>
      {linked.length > 0 && <ul className="pw-deps">{linked.map((s) => row(s, true))}</ul>}
      {!linked.length && !adding && <span className="muted small">Bu adım başka bir adımı beklemiyor.</span>}
      {adding && <div className="pw-deps__pick"><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Adım ara…" aria-label="Önce bitmesi gereken adımı ara" onKeyDown={(e) => { if (e.key === "Enter" && found[0]) { e.preventDefault(); pick(found[0]); } if (e.key === "Escape") { e.stopPropagation(); setAdding(false); } }} /><ul className="pw-deps">{found.map((s) => <li key={s.id}><button type="button" onClick={() => pick(s)}><Icon name="plus" size={11} /> {s.title}</button></li>)}{!found.length && <li className="muted small">Eşleşen adım yok.</li>}</ul></div>}
      {next.length > 0 && <><span className="muted small">Bu adımı bekleyenler</span><ul className="pw-deps">{next.map((s) => row(s, false))}</ul></>}
    </section>
  );
}

const sizeLabel = (n) => (!n ? "" : n > 1048576 ? `${(n / 1048576).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function StepFiles({ ctx, step }) {
  const { canEdit, actions } = ctx;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const files = step.files || [];
  const attach = async () => {
    const list = await window.elitlig.chat.pick({});
    if (!list?.length) return;
    setBusy(true);
    const added = [];
    for (const f of list) {
      if (f.tooLarge) { toast(`${f.name} 25 MB'tan büyük.`, { tone: "error" }); continue; } // eslint-disable-line no-continue
      const r = await window.elitlig.chat.upload("file", f); // eslint-disable-line no-await-in-loop
      if (r?.ok && r.data?.url) added.push({ url: r.data.url, name: r.data.name || f.name, mime: r.data.mime, size: r.data.size, is_image: Boolean(r.data.is_image) });
      else toast(r?.offline ? "Dosya yüklemek için bağlantı gerekir." : r?.error?.message || `${f.name} yüklenemedi.`, { tone: "error" });
    }
    if (added.length) await actions.updateStep(step, { files: [...files, ...added] });
    setBusy(false);
  };
  if (!canEdit && !files.length) return null;
  const open = (f) => (window.elitlig.chat.openFile ? window.elitlig.chat.openFile(f.url, f.name) : openLink(f.url));
  return (
    <section className="drawer__section">
      <h4 className="pw-sec"><span><Icon name="paperclip" size={12} /> Dosyalar</span>{canEdit && <button type="button" className="link-btn small" disabled={busy} onClick={attach}>{busy ? "Yükleniyor…" : "Dosya ekle"}</button>}</h4>
      {files.length > 0 ? <ul className="pw-files">{files.map((f) => <li key={f.url}>{f.is_image ? <img src={f.url} alt="" loading="lazy" /> : <Icon name="file" size={15} />}<button type="button" onClick={() => open(f)}>{f.name}</button><small>{sizeLabel(f.size)}</small>{canEdit && <button type="button" className="icon-btn icon-btn--xs" aria-label={`${f.name} dosyasını kaldır`} onClick={() => actions.updateStep(step, { files: files.filter((x) => x.url !== f.url) })}><Icon name="x" size={12} /></button>}</li>)}</ul> : <span className="muted small">Dosya yok.</span>}
    </section>
  );
}

const TIME_HINT = "Süreyi 45 dk, 1:30 ya da 2 sa gibi yazın.";
export function StepTimes({ ctx, step }) {
  const { project, canEdit, isOwner, me, people, actions } = ctx;
  const toast = useToast();
  const run = useRun();
  const path = `${BASE}/${project.id}/times`;
  const [state, setState] = useState(null);
  const [f, setF] = useState({ time: "", note: "" });
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const r = await get(path, { step_id: step.id }); if (r.ok) setState(r.data); }, [path, step.id]);
  useEffect(() => { load(); }, [load]);
  const add = async (e) => {
    e.preventDefault();
    const minutes = parseMinutes(f.time);
    if (!minutes) { toast(TIME_HINT, { tone: "error" }); return; }
    setBusy(true);
    const r = await request({ method: "POST", path, body: { step_id: step.id, minutes, note: f.note.trim() || null }, queue: false });
    setBusy(false);
    if (run(r)) { setF({ time: "", note: "" }); load(); }
  };
  const savePlan = () => {
    const m = plan?.trim() ? parseMinutes(plan) : null;
    const bad = plan?.trim() && !m;
    setPlan(null);
    if (bad) toast(TIME_HINT, { tone: "error" }); else if (m !== (step.estimate_minutes || null)) actions.updateStep(step, { estimate_minutes: m });
  };
  if (!state || (!canEdit && !state.items.length)) return null;
  const est = step.estimate_minutes;
  return (
    <section className="drawer__section">
      <h4 className="pw-sec"><span><Icon name="clock" size={12} /> Harcanan süre {state.total > 0 && <b className={est && state.total > est ? "text-red" : ""}>{minutesLabel(state.total)}</b>}</span>
        {plan === null ? <button type="button" className="link-btn small" disabled={!canEdit} onClick={() => setPlan(est ? minutesLabel(est) : "")}>{est ? `Tahmin: ${minutesLabel(est)}` : "Tahmin gir"}</button>
          : <input className="pw-plan" autoFocus value={plan} onChange={(e) => setPlan(e.target.value)} onBlur={savePlan} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.stopPropagation(); setPlan(null); } }} placeholder="ör. 2 sa" aria-label="Tahmini süre" />}
      </h4>
      {canEdit && <form className="pw-timeadd" onSubmit={add}><input value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} placeholder="ör. 1:30" aria-label="Süre" /><input value={f.note} maxLength={200} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Ne yapıldı?" aria-label="Süre notu" /><button type="submit" className="btn btn--sm" disabled={busy || !f.time.trim()}>Ekle</button></form>}
      {state.items.length > 0 && <ul className="pw-times">{state.items.slice(0, 20).map((t) => <li key={t.id}><b>{minutesLabel(t.minutes)}</b><span>{t.note || "—"}</span><small>{people[t.user_id]?.name || ""} · {new Date(`${t.day}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" })}</small>{canEdit && (isOwner || t.user_id === me) && <button type="button" className="icon-btn icon-btn--xs" aria-label={`${minutesLabel(t.minutes)} kaydını sil`} onClick={async () => { if (run(await del(`${path}/${t.id}`))) load(); }}><Icon name="x" size={12} /></button>}</li>)}</ul>}
    </section>
  );
}

export function StepTalk({ ctx, step }) {
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  const all = ctx.activities.filter((a) => a.step_id === step.id);
  const system = all.filter((a) => a.type === "status" || a.type === "system");
  const talk = all.filter((a) => !system.includes(a));
  return (
    <section className="drawer__section">
      <h4><Icon name="message" size={12} /> Yorumlar {talk.length > 0 && <span className="muted">{talk.length}</span>}</h4>
      {ctx.canEdit && (
        <form className="note-add" onSubmit={async (e) => { e.preventDefault(); if (!note.trim()) return; if (await ctx.actions.logActivity({ type: "note", note: note.trim(), step_id: step.id })) setNote(""); }}>
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Yorum yazın: görüşme, karar, gelişme…" aria-label="Yorum" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }} />
          <button type="submit" className="btn btn--sm btn--primary" disabled={!note.trim()}>Gönder</button>
        </form>
      )}
      {talk.length > 0 ? <Timeline items={talk} ctx={ctx} /> : <span className="muted small">Henüz yorum yok.</span>}
      {system.length > 0 && <button type="button" className="link-btn small pw-hist" aria-expanded={open} onClick={() => setOpen((v) => !v)}><Icon name={open ? "chevronDown" : "chevronRight"} size={12} /> Değişiklik geçmişi ({system.length})</button>}
      {open && <Timeline items={system} ctx={ctx} />}
    </section>
  );
}
