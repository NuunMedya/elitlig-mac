// Kişiler listesinde görüşme notları: satırın altında son not (tıklamadan görünür),
// satır açılınca bütün görüşmeler ve satırdan ayrılmadan yeni kayıt. "Görüşmeler"
// görünümü ve arka arkaya arama da aynı parçaları kullanır.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Icon, useConfirm, useToast } from "../../components/ui";
import { get } from "../../api";
import { parseAmount } from "../../lib/ledgerUtils";
import { highlight } from "../../lib/projectInsights";
import { formatWhen, isClosedStage, kindSettings, leadKind, outcomeOf, outcomePreview, stageOf } from "../../lib/projectUtils";
import { ACTIVITY_ICONS, BASE, fromLocalInput, label, money, toLocalInput } from "./common";
import "./work.css";

/** Kişi panelinde önceki / sonraki için listenin son sırası. */
export const leadOrder = { ids: [] };
const LOG_TYPES = [["call", "Arama"], ["whatsapp", "WhatsApp"], ["meeting", "Görüşme"], ["email", "E-posta"], ["note", "Not"]];
const isSystem = (a) => a.type === "status" || a.type === "system";
const fullDate = (v) => (v ? new Date(v).toLocaleString("tr-TR", { dateStyle: "long", timeStyle: "short" }) : "");
/** Sorumlu seçenekleri: proje ekibi ve projede adı geçenler. */
export const peopleOptions = (ctx) => [...new Map([[ctx.project.owner_id, ctx.project.owner_name], ...ctx.members.map((m) => [m.user_id, m.name]), ...Object.values(ctx.people).map((p) => [p.id, p.name])].filter(([id, name]) => id && name)).entries()].map(([id, name]) => [String(id), `${name}${id === ctx.me ? " (ben)" : ""}`]);
export const leadTitle = (l) => (l?.kind === "supplier" ? l.company || l.name : l?.name) || "";

export const Marked = ({ text, q }) => highlight(text, q).map((p, i) => (p.hit ? <mark key={i} className="pw-mark">{p.text}</mark> : <React.Fragment key={i}>{p.text}</React.Fragment>));

/** Listede satırın altındaki tek not: tür, sonuç, metin, kim, ne zaman. */
export function RowNoteText({ note, ctx, q = "", matched = false }) {
  const outcome = outcomeOf(ctx.settings, note.outcome)?.label;
  return (
    <>
      <Icon name={ACTIVITY_ICONS[note.type] || "note"} size={12} />
      <span className="pw-note__text"><b>{label(ctx.meta.activity_types, note.type)}{outcome ? ` · ${outcome}` : ""}</b>{note.note && <> <Marked text={note.note} q={matched ? q : ""} /></>}</span>
      <small title={fullDate(note.occurred_at)}>{note.pending ? "eşitlenecek" : <>{ctx.people[note.created_by]?.name ? `${ctx.people[note.created_by].name} · ` : ""}{formatWhen(note.occurred_at)}</>}</small>
    </>
  );
}

export function ActivityEditForm({ a, ctx, kind, onClose, onSaved }) {
  const settings = kindSettings(ctx.settings, kind);
  const [f, setF] = useState({ type: a.type, outcome: a.outcome || "", note: a.note || "", at: toLocalInput(a.occurred_at) });
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const item = await ctx.actions.updateActivity(a, { type: f.type, outcome: f.outcome || null, note: f.note.trim() || null, ...(f.at ? { occurred_at: fromLocalInput(f.at) } : {}) });
    setBusy(false);
    if (item) { onSaved?.({ ...a, ...item }); onClose(); }
  };
  return (
    <form className="pw-conv__form" onSubmit={save}>
      <div className="row-gap">
        <select className="select-sm" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} aria-label="Tür">{ctx.meta.activity_types.filter((t) => !t.system).map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
        <select className="select-sm" value={f.outcome} onChange={(e) => setF({ ...f, outcome: e.target.value })} aria-label="Sonuç"><option value="">Sonuç yok</option>{settings.outcomes.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select>
        <input type="datetime-local" value={f.at} onChange={(e) => setF({ ...f, at: e.target.value })} aria-label="Görüşme zamanı" />
      </div>
      <textarea rows={3} autoFocus value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form.requestSubmit(); }} aria-label="Görüşme notu" />
      <div className="row-gap"><span className="spacer" /><button type="button" className="btn btn--sm" onClick={onClose}>Vazgeç</button><button type="submit" className="btn btn--sm btn--primary" disabled={busy || (!f.note.trim() && !f.outcome)}>Kaydet</button></div>
    </form>
  );
}

/** Tek görüşme kaydı; kendi kaydını (proje sahibi hepsini) düzenler / siler. */
export function ConversationEntry({ a, ctx, kind, q = "", showLead = false, onOpenLead, onChanged }) {
  const confirm = useConfirm();
  const [edit, setEdit] = useState(false);
  const allowed = ctx.canEdit && !a.pending && !isSystem(a) && (ctx.isOwner || a.created_by === ctx.me);
  const outcome = outcomeOf(ctx.settings, a.outcome);
  const lead = a.lead;
  if (edit) return <li className="pw-conv is-edit"><ActivityEditForm a={a} ctx={ctx} kind={kind} onClose={() => setEdit(false)} onSaved={onChanged} /></li>;
  const remove = async () => {
    if (!(await confirm({ title: "Kaydı sil", message: a.note || "Bu görüşme kaydı silinsin mi?", confirmLabel: "Sil", danger: true }))) return;
    if (await ctx.actions.deleteActivity(a)) onChanged?.(null, a.id);
  };
  return (
    <li className={`pw-conv ${a.pending ? "is-pending" : ""}`}>
      <span className={`tl-icon tl-icon--${a.type}`}><Icon name={ACTIVITY_ICONS[a.type] || "note"} size={12} /></span>
      <div className="pw-conv__body">
        <div className="pw-conv__head">
          {showLead && lead && <button type="button" className="pw-who" onClick={() => onOpenLead?.(lead.id)}>{leadTitle({ ...lead, kind })}{(kind === "supplier" ? lead.item : lead.company) && <small> · {kind === "supplier" ? lead.item : lead.company}</small>}</button>}
          <strong>{label(ctx.meta.activity_types, a.type)}</strong>
          {outcome && <span className="pill pill--xs pill--tool">{outcome.label}</span>}
          <small title={fullDate(a.occurred_at)}>{ctx.people[a.created_by]?.name ? `${ctx.people[a.created_by].name} · ` : ""}{a.pending ? "eşitlenecek" : formatWhen(a.occurred_at)}</small>
        </div>
        {a.note && <p className="selectable"><Marked text={a.note} q={q} /></p>}
      </div>
      {allowed && <span className="pw-conv__acts"><button type="button" className="icon-btn icon-btn--xs" title="Düzenle" aria-label="Kaydı düzenle" onClick={() => setEdit(true)}><Icon name="pencil" size={12} /></button><button type="button" className="icon-btn icon-btn--xs" title="Sil" aria-label="Kaydı sil" onClick={remove}><Icon name="trash" size={12} /></button></span>}
    </li>
  );
}

const NEXT = [["", "Sonraki: sonuca göre"], ["1", "Yarın"], ["3", "3 gün sonra"], ["7", "1 hafta sonra"], ["custom", "Tarih seç…"]];
const asksPrice = (o) => o?.key === "fiyat_alindi" || o?.stage === "fiyat_alindi";

/** Satırda hızlı kayıt: tür, not, sonuç, sonraki arama; ↩ kaydeder. */
export function QuickLog({ ctx, lead, step = null, autoFocus = false, onSaved }) {
  const toast = useToast();
  const kind = leadKind(lead);
  const settings = useMemo(() => kindSettings(ctx.settings, kind), [ctx.settings, kind]);
  const blank = { note: "", outcome: "", next: "", custom: "", price: "" };
  const [type, setType] = useState("call");
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useEffect(() => { if (autoFocus) ref.current?.focus({ preventScroll: true }); }, [autoFocus]);
  const picked = settings.outcomes.find((o) => o.key === f.outcome);
  const price = kind === "supplier" && asksPrice(picked);
  const amount = parseAmount(f.price);
  const ready = (f.note.trim() || f.outcome) && (!price || amount > 0) && (f.next !== "custom" || f.custom);
  const submit = async (e) => {
    e?.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    const body = { lead_id: lead.id, ...(step ? { step_id: step.id } : {}), type, outcome: f.outcome || undefined, note: f.note.trim() || undefined, ...(price ? { value: amount } : {}) };
    if (f.next) {
      const d = f.next === "custom" ? new Date(f.custom) : new Date();
      if (f.next !== "custom") { d.setDate(d.getDate() + Number(f.next)); d.setHours(10, 0, 0, 0); }
      body.next_action_at = d.toISOString();
      body.next_action = "Tekrar ara";
    }
    const preview = outcomePreview(lead, settings, { outcome: body.outcome, type, next_action_at: body.next_action_at, next_action: body.next_action });
    const r = await ctx.actions.logActivity(body, { ...lead, ...preview.patch, ...(price ? { value: amount } : {}) });
    setBusy(false);
    if (!r) return;
    setF(blank);
    const next = r.lead?.next_action_at;
    toast(next && new Date(next) > new Date() ? `Kaydedildi · sonraki: ${formatWhen(next)}` : "Görüşme kaydedildi.", { tone: "success" });
    onSaved?.(r);
  };
  return (
    <form className="pw-log" onSubmit={submit} aria-label={`${leadTitle(lead)} için görüşme kaydı`}>
      <div className="pw-log__row">
        <div className="pw-log__types" role="radiogroup" aria-label="Görüşme türü">{LOG_TYPES.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={type === k} aria-label={l} title={l} className={type === k ? "is-on" : ""} onClick={() => { setType(k); ref.current?.focus(); }}><Icon name={ACTIVITY_ICONS[k]} size={14} /></button>)}</div>
        <textarea ref={ref} rows={1} value={f.note} placeholder={type === "note" ? "Not yazın…" : "Ne konuşuldu?"} aria-label="Görüşme notu" maxLength={2000} onChange={(e) => { setF({ ...f, note: e.target.value }); e.target.style.height = "auto"; e.target.style.height = `${Math.min(160, e.target.scrollHeight + 2)}px`; }} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }} />
        <button type="submit" className="btn btn--primary btn--sm" disabled={busy || !ready}>{busy ? "…" : "Kaydet"}</button>
      </div>
      <div className="pw-log__row pw-log__more">
        {settings.outcomes.map((o) => <button key={o.key} type="button" className={`pw-log__out ${f.outcome === o.key ? "is-on" : ""}`} aria-pressed={f.outcome === o.key} style={{ "--sc": stageOf(settings, o.stage)?.color || "#64748b" }} title={o.stage ? `Aşama: ${stageOf(settings, o.stage)?.label}` : "Aşama değişmez"} onClick={() => setF({ ...f, outcome: f.outcome === o.key ? "" : o.key })}>{o.label}</button>)}
        {price && <input className="pw-log__price" inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder={lead.value != null ? `Teklif ${money(lead.value)}` : "Teklif ₺"} aria-label="Teklif tutarı" />}
        <select className="select-sm" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} aria-label="Sonraki arama">{NEXT.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        {f.next === "custom" && <input type="datetime-local" value={f.custom} onChange={(e) => setF({ ...f, custom: e.target.value })} aria-label="Sonraki arama zamanı" />}
      </div>
    </form>
  );
}

/** Açılan satır: hızlı kayıt + kişinin bütün görüşmeleri. */
export function LeadThread({ ctx, lead, items, step, q = "", onOpen }) {
  const [older, setOlder] = useState([]);
  const kind = leadKind(lead);
  // Projenin yüklenen son kayıtlarında olmayan eski görüşmeler (çok büyük projeler) ayrıca okunur.
  const missing = (lead.contact_count || 0) > items.filter((a) => a.type !== "note").length;
  useEffect(() => {
    if (!missing) return undefined;
    let alive = true;
    get(`${BASE}/${ctx.project.id}/leads/${lead.id}`).then((r) => { if (alive && r.ok) setOlder((r.data?.activities || []).filter((a) => !isSystem(a))); });
    return () => { alive = false; };
  }, [missing, ctx.project.id, lead.id]);
  const ids = new Set(items.map((a) => a.id));
  const all = [...items, ...older.filter((a) => !ids.has(a.id))];
  return (
    <div className="pw-thread">
      {lead.note && <p className="pw-thread__note"><Icon name="pin" size={12} /> <span className="selectable"><Marked text={lead.note} q={q} /></span></p>}
      {ctx.canEdit && <QuickLog ctx={ctx} lead={lead} step={step} autoFocus={!isClosedStage(kindSettings(ctx.settings, kind), lead.stage)} />}
      {all.length ? <ul className="pw-convs">{all.map((a) => <ConversationEntry key={a.id} a={a} ctx={ctx} kind={kind} q={q} onChanged={(item, gone) => setOlder((l) => (gone ? l.filter((x) => x.id !== gone) : l.map((x) => (x.id === item.id ? item : x))))} />)}</ul> : <p className="muted small">Henüz görüşme yok.</p>}
      <button type="button" className="link-btn small" onClick={() => onOpen(lead.id)}>Kişi kartını aç →</button>
    </div>
  );
}

/** Aranan metnin sunucuda da (yüklenmemiş eski kayıtlarda) aranması: Map(lead_id → kayıtlar). */
export function useOldNotes(ctx, q, kind) {
  const [items, setItems] = useState([]);
  const wide = ctx.activities.length >= 1000 && q.trim().length >= 2;
  useEffect(() => {
    if (!wide) { setItems([]); return undefined; }
    let alive = true;
    const t = setTimeout(() => get(`${BASE}/${ctx.project.id}/conversations`, { q: q.trim(), kind, limit: 500 }).then((r) => { if (alive && r.ok) setItems(r.data?.items || []); }), 350);
    return () => { alive = false; clearTimeout(t); };
  }, [wide, q, kind, ctx.project.id]);
  return useMemo(() => {
    const map = new Map();
    items.forEach((a) => map.set(a.lead_id, [...(map.get(a.lead_id) || []), a]));
    return map;
  }, [items]);
}
