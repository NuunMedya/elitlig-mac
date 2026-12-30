// Süreç → Pano ve Tablo görünümleri, adım işaretleri ve toplu düzenleme.
// Süzgeçler Process.jsx'ten gelir.
import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Field, Icon, Modal, Segmented, useConfirm } from "../../components/ui";
import { useResource } from "../../api";
import { REPEAT_LABELS, openBlockers, stepDueText, sortRows } from "../../lib/projectInsights";
import { checklistCount, dayKey, dueLabel, isStepOverdue } from "../../lib/projectUtils";
import { Avatar, BASE, StatusSelect, label } from "./common";
import { ColumnMenu, DataGrid, EditCell, nextSort, readPref, writePref } from "./Grid";

export const STATUS_COLORS = { todo: "#a7a3ba", doing: "#2563eb", waiting: "#d97706", blocked: "#e11d48", done: "#059669", skipped: "#94a3b8" };
const nameOf = (ctx, id) => ctx.people[id]?.name || `#${id}`;

/** Atanabilecek kişiler: [id, ad][] */
export function useTeam(ctx) {
  const res = useResource(`${BASE}/people`);
  return useMemo(() => {
    const map = new Map((res.data?.items || []).map((u) => [Number(u.id), u.name]));
    ctx.steps.forEach((s) => { if (s.assignee_id && !map.has(s.assignee_id)) map.set(s.assignee_id, nameOf(ctx, s.assignee_id)); });
    return [...map.entries()].map(([id, name]) => [String(id), `${name}${id === ctx.me ? " (ben)" : ""}`]);
  }, [res.data, ctx.steps, ctx.me]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Adımın küçük işaretleri: bekleyen öncül, tekrar, dosya. */
export function StepFlags({ step, steps }) {
  const blockers = openBlockers(step, steps);
  return (
    <>
      {blockers.length > 0 && step.status !== "done" && <span className="text-red" title={`Önce bitmeli: ${blockers.map((s) => s.title).join(", ")}`}><Icon name="lock" size={11} /> {blockers.length} adımı bekliyor</span>}
      {step.repeat_rule && <span title="Tekrar eder"><Icon name="repeat" size={11} /> {REPEAT_LABELS[step.repeat_rule]}</span>}
      {step.files?.length > 0 && <span title="Dosya"><Icon name="paperclip" size={11} /> {step.files.length}</span>}
    </>
  );
}

function QuickCard({ onAdd }) {
  const [title, setTitle] = useState("");
  return <form className="srow-add pw-boardadd" onSubmit={async (e) => { e.preventDefault(); const t = title.trim(); if (t && await onAdd(t.slice(0, 200))) setTitle(""); }}><Icon name="plus" size={14} /><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Adım ekle…" aria-label="Yeni adım" maxLength={200} /></form>;
}

export function StepBoard({ ctx, steps, activeId }) {
  const { project, phases, meta, canEdit, actions } = ctx;
  const store = `proj:${project.id}:stepboard`;
  const [by, setBy] = useState(() => readPref(store, "status"));
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const [more, setMore] = useState({});
  const today = dayKey();
  const people = useMemo(() => [...new Set(ctx.steps.map((s) => s.assignee_id).filter(Boolean))], [ctx.steps]);
  const field = { status: "status", phase: "phase_id", assignee: "assignee_id" }[by];
  const columns = by === "status" ? meta.step_statuses.map((s) => ({ key: s.key, value: s.key, label: s.label, color: STATUS_COLORS[s.key] }))
    : by === "phase" ? [...phases.map((p) => ({ key: String(p.id), value: p.id, label: p.name, color: p.color })), ...(steps.some((s) => s.phase_id == null) ? [{ key: "none", value: null, label: "Askıda", color: "#94a3b8" }] : [])]
      : [{ key: "none", value: null, label: "Atanmamış", color: "#94a3b8" }, ...people.map((id) => ({ key: String(id), value: id, label: nameOf(ctx, id), color: "#7c3aed", person: true }))];
  const order = new Map(phases.map((p, i) => [p.id, i]));
  return (
    <>
      <div className="pw-bar"><Segmented size="sm" value={by} onChange={(v) => { setBy(v); writePref(store, v); }} options={[{ value: "status", label: "Durum" }, { value: "phase", label: "Aşama" }, { value: "assignee", label: "Atanan" }]} ariaLabel="Pano gruplaması" /><span className="muted small">{steps.length} adım</span></div>
      <div className="pw-board">
        {columns.map((c) => {
          const col = steps.filter((s) => (s[field] ?? null) === c.value).sort((a, b) => (order.get(a.phase_id) ?? -1) - (order.get(b.phase_id) ?? -1) || a.position - b.position);
          const limit = more[c.key] || 25;
          return (
            <section key={c.key} aria-label={c.label} style={{ "--sc": c.color }} className={over === c.key ? "is-over" : ""}
              onDragOver={(e) => { if (!drag) return; e.preventDefault(); if (over !== c.key) setOver(c.key); }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }}
              onDrop={(e) => { e.preventDefault(); const s = drag; setDrag(null); setOver(null); if (s && (s[field] ?? null) !== c.value) actions.updateStep(s, { [field]: c.value }); }}>
              <header>{c.person ? <Avatar name={c.label} size={20} /> : <i />}<strong title={c.label}>{c.label}</strong><span className="muted small">{col.length}</span></header>
              <div className="pw-board__cards">
                {col.slice(0, limit).map((s) => {
                  const cl = checklistCount(s);
                  return (
                    <button key={s.id} type="button" className={`pw-card ${String(activeId) === String(s.id) ? "is-active" : ""} ${drag?.id === s.id ? "is-dragging" : ""}`} draggable={canEdit} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(s.id)); setDrag(s); }} onDragEnd={() => { setDrag(null); setOver(null); }} onClick={() => ctx.openStep(s.id)}>
                      <strong>{s.title}</strong>
                      <small className="muted">{by === "phase" ? label(meta.step_statuses, s.status) : phases.find((p) => p.id === s.phase_id)?.name || "Askıda"}</small>
                      <span className="srow__meta">
                        {s.due_date && <span className={isStepOverdue(s, today) ? "text-red" : ""}><Icon name="calendar" size={11} /> {stepDueText(s, dueLabel)}</span>}
                        {cl && <span><Icon name="checkSquare" size={11} /> {cl.done}/{cl.total}</span>}
                        {["high", "urgent"].includes(s.priority) && <span className={s.priority === "urgent" ? "text-red" : "text-amber"}><Icon name="flag" size={11} /> {label(meta.priorities, s.priority)}</span>}
                        <StepFlags step={s} steps={ctx.steps} />
                        </span>
                      {by !== "assignee" && s.assignee_id && <Avatar name={nameOf(ctx, s.assignee_id)} size={20} />}
                    </button>
                  );
                })}
                {!col.length && <p className="muted small">{canEdit ? "Buraya sürükleyin" : "Boş"}</p>}
                {col.length > limit && <button type="button" className="link-btn small" onClick={() => setMore((m) => ({ ...m, [c.key]: limit + 50 }))}>{col.length - limit} adım daha</button>}
              </div>
              {canEdit && <QuickCard onAdd={(title) => actions.createStep({ title, [field]: c.value })} />}
            </section>
          );
        })}
      </div>
    </>
  );
}

export function StepTable({ ctx, steps, activeId, selected, setSelected }) {
  const { project, phases, meta, canEdit, actions } = ctx;
  const team = useTeam(ctx);
  const store = `proj:${project.id}:stepcols`;
  const [shown, setShown] = useState(() => readPref(store, ["phase_id", "status", "assignee_id", "due_date", "priority"]));
  const [sort, setSort] = useState(() => readPref(`${store}:sort`, null));
  const today = dayKey();
  const order = new Map(phases.map((p, i) => [p.id, i]));
  const save = (s, body) => actions.updateStep(s, body);
  const date = (key, title) => ({ key, label: title, width: 110, get: (s) => s[key], cell: (s) => <EditCell label={title} type="date" value={s[key] || ""} display={s[key] ? (key === "due_date" ? stepDueText(s, dueLabel) : new Date(`${s[key]}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" })) : ""} disabled={!canEdit} className={key === "due_date" && isStepOverdue(s, today) ? "text-red" : ""} onSave={(v) => save(s, { [key]: v })} /> });
  const columns = [
    { key: "phase_id", label: "Aşama", width: 160, get: (s) => order.get(s.phase_id) ?? null, cell: (s) => <EditCell label="Aşama" type="select" options={[["", "Askıda"], ...phases.map((p) => [String(p.id), p.name])]} value={s.phase_id ? String(s.phase_id) : ""} display={phases.find((p) => p.id === s.phase_id)?.name || "Askıda"} disabled={!canEdit} onSave={(v) => save(s, { phase_id: v ? Number(v) : null })} /> },
    { key: "status", label: "Durum", width: 140, get: (s) => meta.step_statuses.findIndex((x) => x.key === s.status), cell: (s) => <StatusSelect size="sm" value={s.status} statuses={meta.step_statuses} disabled={!canEdit} onChange={(v) => save(s, { status: v })} /> },
    { key: "assignee_id", label: "Atanan", width: 130, get: (s) => (s.assignee_id ? nameOf(ctx, s.assignee_id) : ""), cell: (s) => <EditCell label="Atanan" type="select" options={[["", "Atanmadı"], ...team]} value={s.assignee_id ? String(s.assignee_id) : ""} display={s.assignee_id ? nameOf(ctx, s.assignee_id) : ""} disabled={!canEdit} onSave={(v) => save(s, { assignee_id: v ? Number(v) : null })} /> },
    { key: "responsible", label: "Sorumlu rol", width: 160, get: (s) => s.responsible.join(", "), cell: (s) => <EditCell label="Sorumlu rol" value={s.responsible.join(", ")} disabled={!canEdit} onSave={(v) => save(s, { responsible: (v || "").split(",").map((x) => x.trim().toLocaleUpperCase("tr-TR")).filter(Boolean) })} /> },
    date("start_date", "Başlangıç"), date("due_date", "Son tarih"),
    { key: "priority", label: "Öncelik", width: 90, get: (s) => meta.priorities.findIndex((x) => x.key === s.priority), cell: (s) => <EditCell label="Öncelik" type="select" options={meta.priorities.map((p) => [p.key, p.label])} value={s.priority} display={label(meta.priorities, s.priority)} className={s.priority === "urgent" ? "text-red" : s.priority === "high" ? "text-amber" : ""} disabled={!canEdit} onSave={(v) => save(s, { priority: v })} /> },
    { key: "checklist", label: "Kontrol", num: true, get: (s) => { const c = checklistCount(s); return c ? c.done / c.total : null; }, cell: (s) => { const c = checklistCount(s); return c ? `${c.done}/${c.total}` : ""; } },
    { key: "result", label: "Sonuç", width: 220, get: (s) => s.result, cell: (s) => <EditCell label="Sonuç" type="textarea" value={s.result} disabled={!canEdit} onSave={(v) => save(s, { result: v })} /> },
  ];
  const nameCol = { key: "title", label: "Adım", width: 260, get: (s) => s.title };
  const active = sort && [nameCol, ...columns].find((c) => c.key === sort.key);
  const base = [...steps].sort((a, b) => (order.get(a.phase_id) ?? 999) - (order.get(b.phase_id) ?? 999) || a.position - b.position || a.id - b.id);
  return (
    <>
      <div className="pw-bar"><span className="muted small">{steps.length} adım · hücreye tıklayıp düzenleyin</span><span className="spacer" /><ColumnMenu columns={columns} shown={shown} onChange={(v) => { setShown(v); writePref(store, v); }} /></div>
      <DataGrid rows={active ? sortRows(base, active.get, sort.dir) : base} columns={columns.filter((c) => shown.includes(c.key))} nameCol={nameCol} sort={sort} onSort={(k) => { const n = nextSort(sort, k); setSort(n); writePref(`${store}:sort`, n); }} selected={selected} setSelected={setSelected} onOpen={ctx.openStep} activeId={activeId} canSelect={canEdit} rowClass={(s) => (s.status === "done" ? "is-done" : "")} />
    </>
  );
}

const KEEP = "__";
export function StepBatchBar({ ctx, visible, selected, setSelected }) {
  const { meta, phases, actions } = ctx;
  const confirm = useConfirm();
  const team = useTeam(ctx);
  const blank = { status: KEEP, priority: KEEP, assignee_id: KEEP, phase_id: KEEP, date: "", due_date: "", shift: "7" };
  const [f, setF] = useState(blank);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ids = [...selected];
  const allOn = visible.length > 0 && visible.every((s) => selected.has(s.id));
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const changes = {
    ...(f.status !== KEEP ? { status: f.status } : {}), ...(f.priority !== KEEP ? { priority: f.priority } : {}), ...(f.assignee_id !== KEEP ? { assignee_id: f.assignee_id ? Number(f.assignee_id) : null } : {}),
    ...(f.phase_id !== KEEP ? { phase_id: f.phase_id ? Number(f.phase_id) : null } : {}),
    ...(f.date === "set" && f.due_date ? { due_date: f.due_date } : f.date === "clear" ? { due_date: null } : f.date === "shift" && Number(f.shift) ? { shift_days: Number(f.shift) } : {}),
  };
  const run = async (body, text) => {
    setBusy(true);
    const r = await actions.batchSteps({ ids, ...body }, text);
    setBusy(false);
    if (r) { setOpen(false); setF(blank); setSelected(null); }
  };
  return (
    <div className="sl-selectbar" role="region" aria-label="Seçili adımlar">
      <strong>{ids.length} adım seçildi</strong>
      <button type="button" className="btn btn--sm btn--glass" onClick={() => setSelected(new Set(allOn ? [] : visible.map((s) => s.id)))}>{allOn ? "Seçimi temizle" : `Görünenlerin tümü (${visible.length})`}</button>
      <span className="spacer" />
      <button type="button" className="btn btn--sm" disabled={busy || !ids.length} onClick={() => run({ changes: { status: "done" } }, (d) => `${d.updated} adım tamamlandı.`)}><Icon name="check" size={13} /> Tamamla</button>
      <button type="button" className="btn btn--sm" disabled={!ids.length} onClick={() => setOpen(true)}><Icon name="pencil" size={12} /> Toplu düzenle</button>
      <button type="button" className="btn btn--sm" disabled={busy || !ids.length} aria-label="Seçilen adımları sil" title="Seçilen adımları sil" onClick={async () => { if (await confirm({ title: `${ids.length} adımı sil`, message: "Adımlar kalıcı olarak silinir. Bağlı sorular ve notlar projede kalır.", confirmLabel: "Sil", danger: true })) run({ remove: true }, (d) => `${d.removed} adım silindi.`); }}><Icon name="trash" size={12} /></button>
      <button type="button" className="icon-btn sl-selectbar__x" onClick={() => setSelected(null)} aria-label="Seçimden çık"><Icon name="x" size={14} /></button>
      {open && createPortal(
        <Modal title={`${ids.length} adımı düzenle`} onClose={() => setOpen(false)} width={560} footer={<><button type="button" className="btn" onClick={() => setOpen(false)}>Vazgeç</button><button type="submit" form="pw-batch-steps" className="btn btn--primary" disabled={busy || !Object.keys(changes).length}>{busy ? "Kaydediliyor…" : "Uygula"}</button></>}>
          <form id="pw-batch-steps" className="form-grid" onSubmit={(e) => { e.preventDefault(); run({ changes }, (d) => `${d.updated} adım güncellendi.`); }}>
            <Field label="Durum"><select value={f.status} onChange={set("status")}><option value={KEEP}>Değiştirme</option>{meta.step_statuses.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></Field>
            <Field label="Atanan kişi"><select value={f.assignee_id} onChange={set("assignee_id")}><option value={KEEP}>Değiştirme</option><option value="">Atanmadı</option>{team.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <Field label="Aşama"><select value={f.phase_id} onChange={set("phase_id")}><option value={KEEP}>Değiştirme</option><option value="">Askıda</option>{phases.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Öncelik"><select value={f.priority} onChange={set("priority")}><option value={KEEP}>Değiştirme</option>{meta.priorities.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select></Field>
            <Field label="Son tarih"><select value={f.date} onChange={set("date")}><option value="">Değiştirme</option><option value="set">Şu tarih olsun</option><option value="shift">Tarihleri kaydır</option><option value="clear">Tarihi kaldır</option></select></Field>
            {f.date === "set" && <Field label="Yeni son tarih"><input type="date" value={f.due_date} onChange={set("due_date")} /></Field>}
            {f.date === "shift" && <Field label="Kaç gün? (öne almak için eksi)"><input type="number" value={f.shift} onChange={set("shift")} /></Field>}
          </form>
        </Modal>, document.body)}
    </div>
  );
}
