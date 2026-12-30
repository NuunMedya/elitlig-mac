// Rehber (masaüstü): kişi kartındaki görüşme geçmişi. Görüşme notu çevrimdışıyken
// de eklenir (kuyruğa alınır). Sonraki arama seçilince Yapılacaklar'da
// hatırlatma kartı oluşur. Kaydedilmemiş üyede ilk notla kişisel kart açılır.
import React, { useEffect, useRef, useState } from "react";
import { Icon, MenuButton, Spinner, useConfirm, useResult } from "../../components/ui";
import { del, get, onSyncDone, patch, post, tempId } from "../../api";
import { formatDate } from "../../lib/helpers";
import { LOG_KINDS, lastContactLabel, logKindLabel, nextContactInfo } from "../../lib/contactCore";
import { TimeMenu } from "../notes/extras";

export const LOG_ICONS = { call: "phone", meeting: "handshake", message: "message", email: "mail", note: "note" };
const SHORT = 4;
const pad = (n) => String(n).padStart(2, "0");
const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const when = (v) => formatDate(v, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
const isTemp = (id) => String(id).startsWith("tmp_");
const byDate = (list) => [...list].sort((a, b) => Date.parse(b.happened_at) - Date.parse(a.happened_at));

function Kinds({ value, onChange }) {
  return (
    <div className="rb-kinds" role="radiogroup" aria-label="Görüşme türü">
      {LOG_KINDS.map((k) => <button key={k.key} type="button" role="radio" aria-checked={value === k.key} className={value === k.key ? "is-on" : ""} onClick={() => onChange(k.key)}><Icon name={LOG_ICONS[k.key]} size={12} /> {k.label}</button>)}
    </div>
  );
}

export default function ContactLogs({ row, onChanged }) {
  const result = useResult();
  const confirm = useConfirm();
  const cardId = row.card?.id || null;
  const next = nextContactInfo(row.card);
  const [items, setItems] = useState(null);
  const [draft, setDraft] = useState({ kind: "call", body: "", at: "" });
  const [editing, setEditing] = useState(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!cardId || isTemp(cardId)) { setItems([]); return undefined; }
    let alive = true;
    get(`/api/tools/contacts/${cardId}/logs`).then((r) => { if (alive) setItems(r.ok ? r.data?.items || [] : []); });
    return () => { alive = false; };
  }, [cardId]);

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
        setItems((list) => byDate([item, ...(list || [])]));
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
    setItems((list) => byDate(list.map((l) => (l.id === editing.id ? res.data.item : l))));
    setEditing(null);
    onChanged?.();
  };
  const removeLog = async (log) => {
    if (!(await confirm({ title: "Görüşmeyi sil", message: "Bu görüşme kaydı silinsin mi?", danger: true, confirmLabel: "Sil" }))) return;
    if (!result(await del(`/api/tools/contacts/${cardId}/logs/${log.id}`), "Silindi.")) return;
    setItems((list) => list.filter((l) => l.id !== log.id));
    onChanged?.();
  };
  const shown = all ? items || [] : (items || []).slice(0, SHORT);

  return (
    <section className="rb-logs" aria-label="Görüşmeler">
      <header>
        <h3>Görüşmeler</h3>
        {row.card?.last_contact_at && <small className="muted">Son: {lastContactLabel(row.card.last_contact_at)}</small>}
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
      {items === null ? <Spinner /> : shown.length > 0 && (
        <ol className="rb-loglist">
          {shown.map((l) => (
            <li key={l.id}>
              <span className="rb-loglist__icon"><Icon name={LOG_ICONS[l.kind]} size={13} /></span>
              {editing?.id === l.id ? (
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
                  <div className="rb-loglist__main"><small>{logKindLabel(l.kind)} · {when(l.happened_at)}</small>{l.body && <p>{l.body}</p>}</div>
                  {!isTemp(l.id) && <MenuButton label="Kayıt işlemleri" items={[
                    { label: "Düzenle", icon: "pencil", onClick: () => setEditing({ id: l.id, kind: l.kind, body: l.body || "", at: local(new Date(l.happened_at)) }) },
                    { label: "Sil", icon: "trash", danger: true, onClick: () => removeLog(l) },
                  ]} />}
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      {items?.length > SHORT && <button type="button" className="rb-add" onClick={() => setAll((v) => !v)}>{all ? "Daha az göster" : `Tümünü göster (${items.length})`}</button>}
    </section>
  );
}
