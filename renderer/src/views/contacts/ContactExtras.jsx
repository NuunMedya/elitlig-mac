// Rehber ekleri (masaüstü): liste satırında son görüşme, tablo görünümü ve toplu düzenleme.
import React, { useState } from "react";
import { Field, Icon, Modal, useResult } from "../../components/ui";
import { post, tempId } from "../../api";
import { Avatar } from "./Avatar";
import { LOG_ICONS } from "./ContactLogs";
import { digitsOf, lastContactLabel, nextContactInfo, prettyPhone } from "../../lib/contactCore";

/** Satır altı: sonraki arama ve son görüşme notu. */
export const LastTalk = ({ card }) => {
  const next = nextContactInfo(card);
  const log = card?.last_log;
  if (!next && !log?.body) return null;
  return (
    <span className="rb-talk">
      {next && <span className={`rb-next is-${next.state}`}>{next.label}</span>}
      {log?.body && <span className="rb-talk__body"><Icon name={LOG_ICONS[log.kind]} size={11} /> {log.body}</span>}
    </span>
  );
};

const HEADS = [
  { key: "name", label: "Ad", sort: "name" },
  { key: "phone", label: "Telefon" },
  { key: "org", label: "Takım / kurum" },
  { key: "city", label: "Şehir" },
  { key: "last", label: "Son görüşme", sort: "contact" },
  { key: "next", label: "Sonraki arama" },
  { key: "tags", label: "Etiketler" },
];

export const ContactTable = ({ groups, sort, onSort, picking, picked, onPick, selectedKey, onOpen, showGroups }) => {
  const sortBy = (h) => onSort(h.sort === "name" && sort === "name" ? "name_desc" : h.sort);
  const ariaSort = (h) => (h.sort === "name" ? (sort === "name" ? "ascending" : sort === "name_desc" ? "descending" : undefined) : h.sort && sort === h.sort ? "descending" : undefined);
  return (
    <table className="rb-table">
      <thead>
        <tr>
          {picking && <th aria-label="Seç" />}
          {HEADS.map((h) => (
            <th key={h.key} scope="col" aria-sort={ariaSort(h)}>
              {h.sort && onSort ? <button type="button" onClick={() => sortBy(h)}>{h.label}{ariaSort(h) && <span aria-hidden="true">{ariaSort(h) === "ascending" ? "↑" : "↓"}</span>}</button> : h.label}
            </th>
          ))}
        </tr>
      </thead>
      {groups.map((g) => (
        <tbody key={g.label}>
          {showGroups && <tr className="rb-table__group"><th colSpan={HEADS.length + (picking ? 1 : 0)} scope="rowgroup">{g.label} <small>{g.rows.length}</small></th></tr>}
          {g.rows.map((r) => {
            const next = nextContactInfo(r.card);
            return (
              <tr key={`${g.label}-${r.key}`} className={`${selectedKey === r.key ? "is-active" : ""}${picked.has(r.key) ? " is-picked" : ""}`} onClick={(e) => { if (e.target.closest("a, input, button")) return; if (picking) onPick(r); else onOpen(r.key); }}>
                {picking && <td><input type="checkbox" checked={picked.has(r.key)} onChange={() => onPick(r)} aria-label={`${r.name} seç`} /></td>}
                <td><button type="button" className="rb-table__name" onClick={() => (picking ? onPick(r) : onOpen(r.key))}><Avatar name={r.name} src={r.avatar} /><span>{r.name}</span>{r.favorite && <Icon name="star" size={11} />}</button></td>
                <td>{r.phone ? <button type="button" className="link-btn" onClick={() => window.elitlig.app.openExternal(`tel:${digitsOf(r.phone)}`)}>{prettyPhone(r.phone)}</button> : ""}</td>
                <td>{r.source === "member" ? r.team?.name || r.member?.player?.team || "" : r.card?.company || ""}</td>
                <td>{r.city || ""}</td>
                <td className="rb-table__last">{r.card?.last_contact_at || r.card?.last_log ? <><span>{lastContactLabel(r.card.last_contact_at)}</span>{r.card.last_log?.body && <small title={r.card.last_log.body}>{r.card.last_log.body}</small>}</> : ""}</td>
                <td>{next && <span className={`rb-next is-${next.state}`}>{next.label}</span>}</td>
                <td><span className="rb-tags">{(r.tags || []).slice(0, 3).map((t) => <span key={t} className="chip">{t}</span>)}{(r.tags || []).length > 3 && <span className="muted small">+{r.tags.length - 3}</span>}</span></td>
              </tr>
            );
          })}
        </tbody>
      ))}
    </table>
  );
};

const ACTIONS = [
  { key: "tag", label: "Etiket ekle", field: "Etiket", max: 40 },
  { key: "untag", label: "Etiket çıkar", field: "Etiket", max: 40 },
  { key: "company", label: "Kurumu değiştir", field: "Kurum / takım", max: 120, own: true },
  { key: "city", label: "Şehri değiştir", field: "Şehir", max: 60, own: true },
];

/** Seçili kişilerde toplu değişiklik. Üye kaydındaki il / takım değişmez; üyeye yalnız etiket eklenir. */
export function BulkEditDialog({ rows, tags = [], onClose, onDone }) {
  const result = useResult();
  const [action, setAction] = useState("tag");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const def = ACTIONS.find((a) => a.key === action);
  const targets = rows.filter((r) => (def.own ? r.source === "manual" : action === "untag" ? r.card : true));
  const needsValue = action === "tag" || action === "untag";
  const submit = async (e) => {
    e.preventDefault();
    if (busy || (needsValue && !value.trim())) return;
    setBusy(true);
    const ids = targets.filter((r) => r.card).map((r) => r.card.id);
    let ok = true;
    for (const r of targets.filter((x) => !x.card)) {
      const res = await post("/api/tools/contacts", { name: r.name, member_user_id: r.id }, { tempId: tempId() });
      if (!result(res)) { ok = false; break; }
      ids.push(res.data.item.id);
    }
    let count = 0;
    for (let i = 0; ok && i < ids.length; i += 500) {
      const res = await post("/api/tools/contacts/bulk", { ids: ids.slice(i, i + 500), action, value: value.trim() });
      ok = result(res);
      count += res.data?.items?.length || 0;
    }
    if (ok) onDone(count); else setBusy(false);
  };
  return (
    <Modal title={`${rows.length} kişiyi düzenle`} width={420} onClose={onClose} footer={<>
      <button type="button" className="btn" onClick={onClose}>Vazgeç</button>
      <button type="submit" form="rb-bulkedit" className="btn btn--primary" disabled={busy || !targets.length || (needsValue && !value.trim())}>{targets.length} kişiye uygula</button>
    </>}>
      <form id="rb-bulkedit" className="rb-bulkform" onSubmit={submit}>
        <Field label="İşlem"><select value={action} onChange={(e) => { setAction(e.target.value); setValue(""); }}>{ACTIONS.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}</select></Field>
        <Field label={def.field}>
          <input autoFocus value={value} maxLength={def.max} list={needsValue ? "rb-bulktags" : undefined} onChange={(e) => setValue(e.target.value)} placeholder={needsValue ? "" : "Boş bırakılırsa temizlenir"} />
        </Field>
        <datalist id="rb-bulktags">{tags.map((t) => <option key={t} value={t} />)}</datalist>
        {def.own && targets.length < rows.length && <p className="muted small">{rows.length - targets.length} Elitlig üyesi atlanır; bilgileri üye kaydından gelir.</p>}
      </form>
    </Modal>
  );
}
