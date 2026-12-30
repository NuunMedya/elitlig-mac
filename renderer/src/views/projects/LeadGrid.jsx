// Kişiler → Tablo: seçilebilir sütunlar, başlıktan sıralama ve hücrede düzenleme.
import React, { useState } from "react";
import { Icon } from "../../components/ui";
import { prettyPhone } from "../../lib/helpers";
import { sortRows } from "../../lib/projectInsights";
import { formatWhen, leadDueState, stageOf, telLink } from "../../lib/projectUtils";
import { ACTIVITY_ICONS, label, money } from "./common";
import { ColumnMenu, DataGrid, EditCell, nextSort, readPref, writePref } from "./Grid";
import { leadTitle, peopleOptions } from "./LeadNotes";

const DEFAULTS = { customer: ["phone", "stage", "last_note", "next_action_at", "owner", "value"], supplier: ["item", "value", "stage", "last_note", "next_action_at", "phone"] };

export default function LeadGrid({ ctx, leads, kind, activeId, onOpen, onStage, selected, setSelected, noteOf }) {
  const { settings, canEdit, actions, people, meta } = ctx;
  const supplier = kind === "supplier";
  const store = `proj:${ctx.project.id}:leadcols:${kind}`;
  const [shown, setShown] = useState(() => readPref(store, DEFAULTS[kind]));
  const [sort, setSort] = useState(() => readPref(`${store}:sort`, null));
  const stages = settings.lead_stages;
  const save = (l, body) => actions.updateLead(l, body);
  const text = (key, title, width) => ({ key, label: title, width, get: (l) => l[key], cell: (l) => <EditCell label={title} value={l[key]} disabled={!canEdit} onSave={(v) => save(l, { [key]: v })} /> });
  const columns = [
    supplier ? text("item", "Konu", 130) : text("company", "Firma", 140),
    { key: "stage", label: "Aşama", width: 140, get: (l) => stages.findIndex((s) => s.key === l.stage), cell: (l) => <span className="stage-select" style={{ "--sc": stageOf(settings, l.stage)?.color || "#64748b" }}><select value={l.stage} disabled={!canEdit} onChange={(e) => onStage(l, e.target.value)} aria-label={`Aşama: ${l.name}`}>{stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></span> },
    { key: "phone", label: "Telefon", width: 150, get: (l) => l.phone, cell: (l) => <span className="pw-cellrow"><EditCell label="Telefon" value={l.phone} display={prettyPhone(l.phone)} disabled={!canEdit} onSave={(v) => save(l, { phone: v })} />{telLink(l.phone) && <button type="button" className="icon-btn icon-btn--xs" title="Ara" aria-label={`Ara: ${l.name}`} onClick={() => window.elitlig.app.openExternal(telLink(l.phone))}><Icon name="phone" size={12} /></button>}</span> },
    { key: "last_note", label: "Son görüşme", width: 240, get: (l) => noteOf(l)?.occurred_at, cell: (l) => { const n = noteOf(l); return n ? <button type="button" className="pw-cell pw-cell--note" title={n.note} onClick={() => onOpen(l.id)}><Icon name={ACTIVITY_ICONS[n.type] || "note"} size={12} /><span>{n.note || label(meta.activity_types, n.type)}</span><small>{formatWhen(n.occurred_at)}</small></button> : <span className="muted">—</span>; } },
    { key: "next_action_at", label: "Sonraki arama", width: 150, get: (l) => l.next_action_at, cell: (l) => { const due = leadDueState(l); return <EditCell label="Sonraki arama" type="datetime" value={l.next_action_at} display={l.next_action_at ? formatWhen(l.next_action_at) : ""} disabled={!canEdit} className={due === "overdue" ? "text-red" : due === "today" ? "text-amber" : ""} onSave={(v) => save(l, { next_action_at: v })} />; } },
    text("next_action", "Yapılacak", 140),
    { key: "owner", label: "Sorumlu", width: 130, get: (l) => people[l.owner_id]?.name, cell: (l) => <EditCell label="Sorumlu" type="select" options={[["", "Atanmadı"], ...peopleOptions(ctx)]} value={l.owner_id ? String(l.owner_id) : ""} display={people[l.owner_id]?.name || ""} disabled={!canEdit} onSave={(v) => save(l, { owner_id: v ? Number(v) : null })} /> },
    { key: "value", label: supplier ? "Teklif" : "Değer", num: true, width: 110, get: (l) => (l.value == null ? null : Number(l.value)), cell: (l) => <EditCell label={supplier ? "Teklif" : "Değer"} type="money" value={l.value == null ? "" : String(l.value).replace(".", ",")} display={l.value == null ? "" : money(l.value)} disabled={!canEdit} onSave={(v) => save(l, { value: v })} /> },
    { key: "note", label: "Kişi notu", width: 220, get: (l) => l.note, cell: (l) => <EditCell label="Kişi notu" type="textarea" value={l.note} disabled={!canEdit} onSave={(v) => save(l, { note: v })} /> },
    text("tags", "Etiketler", 130), text("source", supplier ? "Kategori" : "Kaynak", 120), ...(supplier ? [text("company", "Firma", 140)] : []), text("email", "E-posta", 180), text("city", "Şehir", 100),
    { key: "contact_count", label: "Görüşme", num: true, get: (l) => l.contact_count || 0, cell: (l) => l.contact_count || 0 },
  ];
  const nameCol = { key: "name", label: supplier ? "Tedarikçi" : "Kişi", width: 170, get: leadTitle };
  const active = sort && [nameCol, ...columns].find((c) => c.key === sort.key);
  return (
    <>
      <div className="pw-bar"><span className="muted small">{leads.length} kayıt · hücreye tıklayıp düzenleyin</span><span className="spacer" /><ColumnMenu columns={columns} shown={shown} onChange={(v) => { setShown(v); writePref(store, v); }} /></div>
      <DataGrid rows={active ? sortRows(leads, active.get, sort.dir) : leads} columns={columns.filter((c) => shown.includes(c.key))} nameCol={nameCol} sort={sort} onSort={(k) => { const n = nextSort(sort, k); setSort(n); writePref(`${store}:sort`, n); }} selected={selected} setSelected={setSelected} onOpen={onOpen} activeId={activeId} canSelect={canEdit} />
    </>
  );
}
