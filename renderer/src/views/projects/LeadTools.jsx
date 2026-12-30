// Kişiler yardımcıları: toplu düzenleme, yinelenenleri birleştirme, kayıtlı
// süzgeçler ve arka arkaya arama kipi.
import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Empty, Field, Icon, MenuButton, Modal, useConfirm } from "../../components/ui";
import { prettyPhone } from "../../lib/helpers";
import { bestToKeep, callQueue, conversationsByLead, findDuplicates } from "../../lib/projectInsights";
import { formatWhen, kindSettings, leadKind, mailLink, stageOf, telLink, waLink } from "../../lib/projectUtils";
import { Avatar, Progress, PromptDialog, StagePill, fromLocalInput } from "./common";
import { readPref, writePref } from "./Grid";
import { ConversationEntry, QuickLog, leadTitle, peopleOptions } from "./LeadNotes";

export const closedStages = (settings) => new Set(settings.lead_stages.filter((s) => s.won || s.lost).map((s) => s.key));
const KEEP = "__";

export function LeadBatch({ ctx, selected, onDone }) {
  const confirm = useConfirm();
  const blank = { stage: KEEP, owner_id: KEEP, next: "", clear: false, next_action: "", tags_add: "", tags_remove: "", lost_reason: "" };
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const ids = [...selected];
  const stages = ctx.settings.lead_stages;
  const lost = stages.find((s) => s.key === f.stage)?.lost;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const changes = {
    ...(f.stage !== KEEP ? { stage: f.stage } : {}), ...(f.owner_id !== KEEP ? { owner_id: f.owner_id ? Number(f.owner_id) : null } : {}),
    ...(f.clear ? { next_action_at: null, next_action: null } : f.next ? { next_action_at: fromLocalInput(f.next) } : {}), ...(!f.clear && f.next_action.trim() ? { next_action: f.next_action.trim() } : {}),
    ...(f.tags_add.trim() ? { tags_add: f.tags_add } : {}), ...(f.tags_remove.trim() ? { tags_remove: f.tags_remove } : {}), ...(lost && f.lost_reason.trim() ? { lost_reason: f.lost_reason.trim() } : {}),
  };
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const r = await ctx.actions.batchLeads({ ids, changes }, (d) => `${d.updated} kişi güncellendi.`);
    setBusy(false);
    if (r) { setOpen(false); setF(blank); onDone(); }
  };
  const remove = async () => {
    if (!(await confirm({ title: `${ids.length} kişiyi sil`, message: "Kişiler görüşme geçmişleriyle birlikte silinir. Bu işlem geri alınamaz.", confirmLabel: "Sil", danger: true }))) return;
    if (await ctx.actions.batchLeads({ ids, remove: true }, (d) => `${d.removed} kişi silindi.`)) onDone();
  };
  return (
    <>
      <button type="button" className="btn btn--sm" disabled={!ids.length} onClick={() => setOpen(true)}><Icon name="pencil" size={12} /> Toplu düzenle</button>
      <button type="button" className="btn btn--sm" disabled={!ids.length} onClick={remove} aria-label="Seçilenleri sil" title="Seçilenleri sil"><Icon name="trash" size={12} /></button>
      {open && createPortal(
        <Modal title={`${ids.length} kişiyi düzenle`} onClose={() => setOpen(false)} width={560} footer={<><button type="button" className="btn" onClick={() => setOpen(false)}>Vazgeç</button><button type="submit" form="pw-batch-leads" className="btn btn--primary" disabled={busy || !Object.keys(changes).length}>{busy ? "Kaydediliyor…" : "Uygula"}</button></>}>
          <form id="pw-batch-leads" className="form-grid" onSubmit={submit}>
            <Field label="Aşama"><select value={f.stage} onChange={set("stage")}><option value={KEEP}>Değiştirme</option>{stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></Field>
            <Field label="Sorumlu"><select value={f.owner_id} onChange={set("owner_id")}><option value={KEEP}>Değiştirme</option><option value="">Atanmadı</option>{peopleOptions(ctx).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            {lost && <Field label="Kayıp nedeni" className="span2"><input value={f.lost_reason} onChange={set("lost_reason")} /></Field>}
            <Field label="Sonraki arama"><input type="datetime-local" value={f.next} onChange={set("next")} disabled={f.clear} /></Field>
            <Field label="Ne yapılacak?"><input value={f.next_action} onChange={set("next_action")} disabled={f.clear} placeholder="örn. Tekrar ara" /></Field>
            <Field label="Etiket ekle"><input value={f.tags_add} onChange={set("tags_add")} placeholder="virgülle ayırın" /></Field>
            <Field label="Etiket çıkar"><input value={f.tags_remove} onChange={set("tags_remove")} /></Field>
            <label className="toggle span2"><input type="checkbox" checked={f.clear} onChange={(e) => setF({ ...f, clear: e.target.checked })} /> Planlı aramaları kaldır</label>
          </form>
        </Modal>, document.body)}
    </>
  );
}

function DuplicateGroup({ ctx, group, leads }) {
  const [keep, setKeep] = useState(() => bestToKeep(leads)?.id);
  const [picked, setPicked] = useState(() => new Set(group.ids));
  const [busy, setBusy] = useState(false);
  const others = [...picked].filter((id) => id !== keep);
  return (
    <section className="pw-dup">
      <header>{group.reasons.map((r) => <span key={r} className="pill pill--tool">{r}</span>)}<span className="spacer" /><button type="button" className="btn btn--sm btn--primary" disabled={busy || !others.length} onClick={async () => { setBusy(true); await ctx.actions.mergeLeads(keep, others); setBusy(false); }}>{busy ? "Birleştiriliyor…" : "Birleştir"}</button></header>
      {leads.map((l) => (
        <div key={l.id} className={keep === l.id ? "is-keep" : ""}>
          <input type="checkbox" checked={picked.has(l.id)} disabled={keep === l.id} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(l.id)) n.delete(l.id); else n.add(l.id); return n; })} aria-label={`Birleştirmeye kat: ${l.name}`} />
          <span><strong>{l.name}</strong><small>{[l.company, l.item, l.phone && prettyPhone(l.phone), l.email].filter(Boolean).join(" · ") || "Bilgi yok"} · {l.contact_count || 0} görüşme</small></span>
          <label><input type="radio" name={`keep-${group.ids[0]}`} checked={keep === l.id} onChange={() => { setKeep(l.id); setPicked((s) => new Set(s).add(l.id)); }} /> Bu kalsın</label>
        </div>
      ))}
    </section>
  );
}

export function DuplicatesDialog({ ctx, onClose }) {
  const groups = useMemo(() => findDuplicates(ctx.leads), [ctx.leads]);
  return (
    <Modal title="Yinelenen kişiler" onClose={onClose} width={640} footer={<><span className="muted small spacer">Görüşmeler, sorular, teklifler ve bütçe kayıtları kalan kişide toplanır.</span><button type="button" className="btn" onClick={onClose}>Kapat</button></>}>
      {!groups.length ? <Empty icon="check" title="Yinelenen kişi yok" /> : groups.map((g) => <DuplicateGroup key={g.ids.join("-")} ctx={ctx} group={g} leads={ctx.leads.filter((l) => g.ids.includes(l.id))} />)}
    </Modal>
  );
}

/** Yinelenen varsa ince uyarı; kapatılınca yeni bir yinelenen çıkana dek görünmez. */
export function DuplicateHint({ ctx, onOpen }) {
  const store = `proj:${ctx.project.id}:dups:${ctx.kind}`;
  const groups = useMemo(() => findDuplicates(ctx.leads), [ctx.leads]);
  const sign = groups.map((g) => g.ids.join("-")).join("|");
  const [hidden, setHidden] = useState(() => readPref(store, ""));
  if (!ctx.canEdit || !groups.length || hidden === sign) return null;
  return <div className="pw-hint"><Icon name="copy" size={13} /><span>{groups.length === 1 ? `${groups[0].ids.length} kayıt aynı kişi olabilir.` : `${groups.length} kişi birden çok kez kayıtlı olabilir.`}</span><button type="button" className="link-btn small" onClick={onOpen}>İncele</button><span className="spacer" /><button type="button" className="icon-btn icon-btn--xs" aria-label="Uyarıyı kapat" onClick={() => { setHidden(sign); writePref(store, sign); }}><Icon name="x" size={12} /></button></div>;
}

/** Kayıtlı süzgeçler projede saklanır (site ile ortak). */
export function SavedFilters({ ctx, rawSettings, kind, filter, onApply }) {
  const [naming, setNaming] = useState(false);
  const confirm = useConfirm();
  const all = rawSettings.lead_views || [];
  const views = all.filter((v) => v.kind === kind);
  const clean = Object.fromEntries(Object.entries(filter).filter(([, v]) => v));
  const active = Object.keys(clean).length > 0;
  const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
  const current = views.find((v) => same(v.filter, clean));
  if (!views.length && !active) return null;
  const store = (list) => ctx.actions.updateProject({ settings: { lead_views: list } });
  return (
    <>
      <MenuButton icon="filter" label="Süzgeçler" text={current?.name || "Süzgeçler"} align="start" items={[
        ...views.map((v) => ({ label: v.name, icon: current?.id === v.id ? "check" : "filter", onClick: () => onApply(v.filter) })),
        views.length > 0 && "-",
        active && !current && ctx.canEdit && { label: "Bu süzgeci kaydet…", icon: "plus", onClick: () => setNaming(true) },
        active && { label: "Süzgeci temizle", icon: "x", onClick: () => onApply({}) },
        current && ctx.canEdit && { label: `“${current.name}” süzgecini sil`, icon: "trash", danger: true, onClick: async () => { if (await confirm({ title: "Süzgeci sil", message: `“${current.name}” projedeki herkesten kaldırılır.`, confirmLabel: "Sil", danger: true })) store(all.filter((v) => v.id !== current.id)); } },
      ]} />
      {naming && <PromptDialog title="Süzgeci kaydet" label="Ad (projedeki herkes görür)" onClose={() => setNaming(false)} onSubmit={async (name) => { if (!name) return; const r = await store([...all.filter((v) => !(v.kind === kind && v.name === name)), { name, kind, filter: clean }]); if (r?.ok) setNaming(false); }} />}
    </>
  );
}

/* -------------------------------- arama kipi -------------------------------- */

const MODES = [["due", "Bugün aranacaklar"], ["new", "Hiç görüşülmeyenler"], ["all", "Listedekilerin hepsi"]];

export function CallMode({ ctx, leads, step, onClose, onOpen }) {
  const [queues] = useState(() => { const closed = closedStages(ctx.allSettings); return Object.fromEntries(MODES.map(([k]) => [k, callQueue(leads, closed, k).map((l) => l.id)])); });
  const [mode, setMode] = useState(null);
  const [at, setAt] = useState(0);
  const [logged, setLogged] = useState([]);
  const talks = useMemo(() => conversationsByLead(ctx.activities), [ctx.activities]);
  const ids = mode ? queues[mode] : [];
  const lead = ctx.leads.find((l) => l.id === ids[at]);
  const move = (n) => setAt((i) => Math.max(0, Math.min(ids.length, i + n)));
  useEffect(() => {
    if (!mode) return undefined;
    const onKey = (e) => { if (e.altKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); move(e.key === "ArrowRight" ? 1 : -1); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  if (!mode) {
    return (
      <Modal title="Arka arkaya arama" onClose={onClose} width={420}>
        <div className="pw-callstart">{MODES.map(([k, l]) => <button key={k} type="button" disabled={!queues[k].length} onClick={() => { setMode(k); setAt(0); }}><span><strong>{l}</strong><small>{queues[k].length ? `${queues[k].length} kişi` : "Kimse yok"}</small></span><Icon name="chevronRight" size={14} /></button>)}</div>
        <p className="muted small">Yalnız telefonu olan ve görüşmesi süren kişiler sıraya girer.</p>
      </Modal>
    );
  }
  if (at >= ids.length) {
    const skipped = ids.length - new Set(logged).size;
    return <Modal title="Arama turu bitti" onClose={onClose} width={420} footer={<><button type="button" className="btn" onClick={() => move(-1)}>Geri</button><button type="button" className="btn btn--primary" onClick={onClose}>Bitir</button></>}><Empty icon="coffee" title={`${logged.length} görüşme kaydedildi`} text={skipped > 0 ? `${skipped} kişi atlandı.` : "Sıradaki herkesle görüştünüz."} /></Modal>;
  }
  const kind = leadKind(lead);
  const st = lead && stageOf(kindSettings(ctx.settings, kind), lead.stage);
  const tel = telLink(lead?.phone); const wa = waLink(lead?.phone); const mail = mailLink(lead?.email);
  const go = (url) => window.elitlig.app.openExternal(url);
  return (
    <Modal title={`${MODES.find(([k]) => k === mode)[1]} · ${at + 1} / ${ids.length}`} onClose={onClose} width={680} footer={<><button type="button" className="btn" disabled={!at} onClick={() => move(-1)} title="⌥ ←"><Icon name="chevronLeft" size={13} /> Önceki</button><span className="spacer" />{lead && <button type="button" className="btn" onClick={() => { onClose(); onOpen(lead.id); }}>Kişi kartı</button>}<button type="button" className="btn" onClick={() => move(1)} title="⌥ →">Atla <Icon name="chevronRight" size={13} /></button></>}>
      <Progress value={(at / ids.length) * 100} thin />
      {!lead ? <Empty icon="user" title="Bu kişi silinmiş" /> : (<>
        <div className="pw-callwho">
          <Avatar name={leadTitle(lead)} size={50} color={st?.color} />
          <div><strong>{leadTitle(lead)}</strong><small>{[kind === "supplier" ? lead.item : lead.company, lead.title, lead.city].filter(Boolean).join(" · ")}</small><span><StagePill stage={st} small />{lead.next_action_at && <small>{formatWhen(lead.next_action_at)}{lead.next_action ? ` · ${lead.next_action}` : ""}</small>}</span></div>
          <button type="button" className="btn btn--primary" disabled={!tel} onClick={() => go(tel)}><Icon name="phone" size={14} /> {prettyPhone(lead.phone)}</button>
          {wa && <button type="button" className="icon-btn icon-btn--wa" title="WhatsApp" aria-label="WhatsApp" onClick={() => go(wa)}><Icon name="message" size={15} /></button>}
          {mail && <button type="button" className="icon-btn" title={lead.email} aria-label="E-posta" onClick={() => go(mail)}><Icon name="mail" size={15} /></button>}
        </div>
        {lead.note && <p className="pw-thread__note"><Icon name="pin" size={12} /> <span>{lead.note}</span></p>}
        <QuickLog key={lead.id} ctx={ctx} lead={lead} step={step} autoFocus onSaved={() => { setLogged((l) => [...l, lead.id]); move(1); }} />
        {(talks.get(lead.id) || []).length > 0 && <ul className="pw-convs">{talks.get(lead.id).slice(0, 4).map((a) => <ConversationEntry key={a.id} a={a} ctx={ctx} kind={kind} />)}</ul>}
      </>)}
    </Modal>
  );
}
