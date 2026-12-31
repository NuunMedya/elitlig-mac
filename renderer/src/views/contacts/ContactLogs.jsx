// Rehber (masaüstü): kişi kartındaki görüşme geçmişi. Görüşme notu çevrimdışıyken
// de eklenir (kuyruğa alınır). Sonraki arama seçilince Yapılacaklar'da
// hatırlatma kartı oluşur. Çağrı merkezi ve proje görüşmeleri aynı çizgide okunur. Kaydedilmemiş üyede ilk notla kişisel kart açılır.
import React, { useEffect, useRef, useState } from "react";
import { Icon, MenuButton, Spinner, useConfirm, useResult } from "../../components/ui";
import { del, get, onSyncDone, patch, post, tempId } from "../../api";
import { formatDate } from "../../lib/helpers";
import { LOG_KINDS, lastContactLabel, nextContactInfo } from "../../lib/contactCore";
import { lastTalk, sortTalks, talkFilters, talkOfLog, talkSourceLabel } from "../../lib/contactLinkCore";
import { TimeMenu } from "../notes/extras";

export const LOG_ICONS = { call: "phone", meeting: "handshake", message: "message", email: "mail", note: "note" };
export const TALK_ICONS = { contact: "users", call: "phone", project: "layers" };
const SHORT = 4;
const pad = (n) => String(n).padStart(2, "0");
const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const when = (v) => formatDate(v, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
const isTemp = (id) => String(id).startsWith("tmp_");

function Kinds({ value, onChange }) {
  return (
    <div className="rb-kinds" role="radiogroup" aria-label="Görüşme türü">
      {LOG_KINDS.map((k) => <button key={k.key} type="button" role="radio" aria-checked={value === k.key} className={value === k.key ? "is-on" : ""} onClick={() => onChange(k.key)}><Icon name={LOG_ICONS[k.key]} size={12} /> {k.label}</button>)}
    </div>
  );
}

/** Çizginin bir satırı: tür, zaman, kaynak ve kim. */
export const TalkText = ({ talk, showSource = false }) => (
  <div className="rb-loglist__main">
    <small>{[talk.label, when(talk.at), showSource || talk.source !== "contact" ? [talkSourceLabel(talk.source), talk.context].filter(Boolean).join(": ") : null, talk.by].filter(Boolean).join(" · ")}</small>
    {talk.body && <p>{talk.body}</p>}
  </div>
);
export const TalkFilters = ({ items, value, onChange }) => {
  const filters = talkFilters(items);
  return filters.length ? (
    <div className="rb-kinds" role="group" aria-label="Görüşme kaynağı">
      {filters.map((f) => <button key={f.key || "all"} type="button" aria-pressed={value === f.key} className={value === f.key ? "is-on" : ""} onClick={() => onChange(f.key)}>{f.label} {f.count}</button>)}
    </div>
  ) : null;
};

export default function ContactLogs({ row, onChanged, version = 0 }) {
  const result = useResult();
  const confirm = useConfirm();
  const cardId = row.card?.id || null;
  const next = nextContactInfo(row.card);
  const memberId = !cardId && row.source === "member" ? row.id : null;
  const [items, setItems] = useState(null);
  const [source, setSource] = useState("");
  const [draft, setDraft] = useState({ kind: "call", body: "", at: "" });
  const [editing, setEditing] = useState(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if ((!cardId && !memberId) || isTemp(cardId)) { setItems([]); return undefined; }
    let alive = true;
    get(cardId ? `/api/tools/contacts/${cardId}/timeline` : `/api/tools/contacts/directory/${memberId}/timeline`).then((r) => { if (alive) setItems(r.ok ? r.data?.items || [] : []); });
    return () => { alive = false; };
  }, [cardId, memberId, version]);

  // Çevrimdışı açılan kartın geçici kimliği: ardından eklenen görüşme de ona
  // bağlanır, kuyruk gönderilirken gerçek kimliğe çevrilir. Liste yenilenene
  // kadar saklanır ki ikinci not ikinci bir kart açmasın.
  const created = useRef(null);
  useEffect(() => onSyncDone(() => { created.current = null; }), []);
  const ensureCard = async () => {
    if (cardId) return cardId;
    if (created.current?.row === row.id) return created.current.id;
    const temp = tempId();
    const res = await post("/api/tools/contacts", { name: row.name, member_user_id: row.id }, { tempId: temp });
    if (!result(res)) return null;
    const id = res.queued ? temp : res.data?.item?.id || null;
    if (id) created.current = { row: row.id, id };
    return id;
  };
  const add = async (e) => {
    e.preventDefault();
    if (busy || (draft.kind === "note" && !draft.body.trim())) return;
    setBusy(true);
    const id = await ensureCard();
    if (id) {
      const done = draft.kind !== "note" && next && next.state !== "later";
      const body = { kind: draft.kind, body: draft.body.trim(), happened_at: (draft.at ? new Date(draft.at) : new Date()).toISOString(), ...(done ? { next_contact_at: null } : {}) };
      const res = await post(`/api/tools/contacts/${id}/logs`, body, { tempId: tempId() });
      if (result(res)) {
        const item = res.data?.item?.happened_at ? res.data.item : { id: tempId(), ...body };
        setItems((list) => sortTalks([talkOfLog(item), ...(list || [])]));
        setSource("");
        setDraft({ kind: draft.kind, body: "", at: "" });
        onChanged?.();
      }
    }
    setBusy(false);
  };
  const setNext = async (value) => {
    const id = await ensureCard();
    if (id && result(await patch(`/api/tools/contacts/${id}`, { next_contact_at: value }), value ? "Sonraki arama kaydedildi." : "Sonraki arama kaldırıldı.")) onChanged?.();
  };
  const saveEdit = async (e) => {
    e.preventDefault();
    const res = await patch(`/api/tools/contacts/${cardId}/logs/${editing.id}`, { kind: editing.kind, body: editing.body.trim(), happened_at: new Date(editing.at).toISOString() });
    if (!result(res, "Kaydedildi.")) return;
    setItems((list) => sortTalks(list.map((t) => (t.source === "contact" && t.log_id === editing.id ? { ...t, ...talkOfLog(res.data?.item || { ...editing, happened_at: new Date(editing.at).toISOString() }) } : t))));
    setEditing(null);
    onChanged?.();
  };
  const removeLog = async (talk) => {
    if (!(await confirm({ title: "Görüşmeyi sil", message: "Bu görüşme kaydı silinsin mi?", danger: true, confirmLabel: "Sil" }))) return;
    if (!result(await del(`/api/tools/contacts/${cardId}/logs/${talk.log_id}`), "Silindi.")) return;
    setItems((list) => list.filter((t) => t.key !== talk.key));
    onChanged?.();
  };
  const active = items?.some((t) => t.source === source) ? source : "";
  const listed = (items || []).filter((t) => !active || t.source === active);
  const shown = all ? listed : listed.slice(0, SHORT);
  const last = lastTalk(items);

  return (
    <section className="rb-logs" aria-label="Görüşmeler">
      <header>
        <h3>Görüşmeler</h3>
        {last && <small className="muted">Son görüşme: {lastContactLabel(last.at)}{last.source !== "contact" ? ` · ${talkSourceLabel(last.source)}` : ""}</small>}
        <span className="rb-spacer" />
        {next && <span className={`rb-next is-${next.state}`} title={when(row.card.next_contact_at)}>{next.label}</span>}
        <TimeMenu value={row.card?.next_contact_at || null} onChange={setNext} label="Sonraki arama" clearLabel="Sonraki aramayı kaldır" />
      </header>
      <form className="rb-logadd" onSubmit={add}>
        <Kinds value={draft.kind} onChange={(kind) => setDraft({ ...draft, kind })} />
        <textarea rows={2} value={draft.body} maxLength={4000} placeholder={LOG_KINDS.find((k) => k.key === draft.kind).placeholder} aria-label="Görüşme notu" onChange={(e) => setDraft({ ...draft, body: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) add(e); }} />
        <div className="rb-logadd__foot">
          <input type="datetime-local" value={draft.at || local(new Date())} max={local(new Date())} onChange={(e) => setDraft({ ...draft, at: e.target.value })} aria-label="Görüşme zamanı" />
          <button type="submit" className="btn btn--sm" disabled={busy || (draft.kind === "note" && !draft.body.trim())} title="⌘↵">Ekle</button>
        </div>
      </form>
      <TalkFilters items={items} value={active} onChange={setSource} />
      {items === null ? <Spinner /> : shown.length > 0 && (
        <ol className="rb-loglist">
          {shown.map((l) => (
            <li key={l.key}>
              <span className="rb-loglist__icon" title={talkSourceLabel(l.source)}><Icon name={TALK_ICONS[l.source]} size={13} /></span>
              {l.source === "contact" && editing?.id === l.log_id ? (
                <form className="rb-logadd" onSubmit={saveEdit}>
                  <Kinds value={editing.kind} onChange={(kind) => setEditing({ ...editing, kind })} />
                  <textarea rows={3} autoFocus value={editing.body} maxLength={4000} aria-label="Görüşme notunu düzenle" onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
                  <div className="rb-logadd__foot">
                    <input type="datetime-local" required value={editing.at} max={local(new Date())} onChange={(e) => setEditing({ ...editing, at: e.target.value })} aria-label="Görüşme zamanını düzenle" />
                    <button type="button" className="btn btn--sm" onClick={() => setEditing(null)}>Vazgeç</button>
                    <button type="submit" className="btn btn--sm">Kaydet</button>
                  </div>
                </form>
              ) : (
                <>
                  <TalkText talk={l} />
                  {l.source === "contact" && !isTemp(l.log_id) && <MenuButton label="Kayıt işlemleri" items={[
                    { label: "Düzenle", icon: "pencil", onClick: () => setEditing({ id: l.log_id, kind: l.kind, body: l.body || "", at: local(new Date(l.at)) }) },
                    { label: "Sil", icon: "trash", danger: true, onClick: () => removeLog(l) },
                  ]} />}
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      {listed.length > SHORT && <button type="button" className="rb-add" onClick={() => setAll((v) => !v)}>{all ? "Daha az göster" : `Tümünü göster (${listed.length})`}</button>}
    </section>
  );
}
