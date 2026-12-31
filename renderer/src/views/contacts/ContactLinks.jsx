// Rehber (masaüstü): kişi kartının "Bağlı kayıtlar" bölümü. Aynı kişinin takım,
// proje, cari, sponsor ve personel kayıtları; eşleşenler önerilir, kullanıcı
// "Bağla" ya da "Bu o değil" der. Farklı telefon / e-posta sakin bir uyarıyla
// gösterilir, seçilenler tek adımda güncellenir. Bağlantı gerektirir.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Icon, MenuButton, Modal, Spinner, useToast } from "../../components/ui";
import { get, request, useDebounced } from "../../api";
import { prettyPhone } from "../../lib/contactCore";
import { conflictText, conflicts, defaultPicks, differenceRows, matchText, replacePrimary, syncItems, syncSummary } from "../../lib/contactLinkCore";

export const SOURCE_ICONS = { team: "team", lead: "layers", party: "wallet", sponsor: "handshake", staff: "user" };
const show = (field, value) => (field === "phone" ? prettyPhone(value) : value);
const isTemp = (id) => String(id).startsWith("tmp_");

/** Kaydın kendi ekranına götürür. */
export function openRecord(go, r) {
  if (r.source === "team") go("contacts", { tab: "teams", teamId: r.source_id });
  else if (r.source === "lead") go("projects", { id: r.project_id, tab: "leads", lead: r.source_id });
  else if (r.source === "party") go("ledger", "cariler");
  else go("admin", { path: r.source === "sponsor" ? "/yonetim/sponsorlar" : `/yonetim/admin/personel?sekme=personel&kisi=${r.source_id}` });
}

const RecordText = ({ record, note }) => (
  <>
    <span className="rl-icon"><Icon name={SOURCE_ICONS[record.source]} size={14} /></span>
    <span className="rl-main"><strong>{record.name}</strong><small>{[record.source_label, record.detail, note].filter(Boolean).join(" · ")}</small></span>
  </>
);

function SyncDialog({ card, linked, busy, error, onClose, onSync, onTake }) {
  const rows = differenceRows(linked);
  const [picks, setPicks] = useState(() => defaultPicks(rows));
  const chosen = rows.filter((d) => picks.includes(d.key) && d.can_edit).map((d) => d.key);
  const toggle = (key) => setPicks((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));
  return (
    <Modal title="Bilgileri eşitle" width={600} onClose={onClose} footer={<>
      <button type="button" className="btn" onClick={onClose}>Şimdi değil</button>
      <button type="button" className="btn btn--primary" disabled={busy || !chosen.length} onClick={() => onSync(syncItems(rows, chosen))}>{busy ? "Güncelleniyor…" : `Seçilenleri güncelle${chosen.length ? ` (${chosen.length})` : ""}`}</button>
    </>}>
      {error && <p className="notice notice--warn" role="alert">{error}</p>}
      <p className="muted">Karttaki bilgi: <strong>{[card.phone && prettyPhone(card.phone), card.email].filter(Boolean).join(" · ")}</strong></p>
      {!rows.length ? <p className="muted">Bağlı kayıtların hepsi kartla aynı.</p> : (
        <ul className="rl-diffs">
          {rows.map((d) => (
            <li key={d.key} className={d.can_edit ? "" : "is-locked"}>
              <label>
                <input type="checkbox" checked={d.can_edit && picks.includes(d.key)} disabled={!d.can_edit || busy} onChange={() => toggle(d.key)} />
                <span className="rl-main">
                  <strong>{d.name}</strong>
                  <small>{d.source_label} · {d.label}{d.state === "other" ? " · kartın diğer numarası" : ""}{d.can_edit ? "" : " · bu kaydı değiştirme yetkiniz yok"}</small>
                  <span className="rl-change"><s>{d.from ? show(d.field, d.from) : "boş"}</s> → <b>{show(d.field, d.to)}</b></span>
                </span>
              </label>
              {onTake && d.state === "different" && <button type="button" className="link-btn small" disabled={busy} onClick={() => onTake(d)}>Kartı buna göre düzelt</button>}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function LinkSearch({ contactId, initial, busy, onClose, onPick }) {
  const [q, setQ] = useState(initial || "");
  const [state, setState] = useState({ items: null, error: "" });
  const term = useDebounced(q.trim(), 300);
  useEffect(() => {
    if (term.length < 2) { setState({ items: null, error: "" }); return undefined; }
    let alive = true;
    get(`/api/tools/contacts/${contactId}/links/search`, { q: term }).then((r) => { if (alive) setState(r.ok ? { items: r.data.items, error: "" } : { items: null, error: r.error?.message || "Arama yapılamadı." }); });
    return () => { alive = false; };
  }, [term, contactId]);
  return (
    <Modal title="Kayıt bağla" width={600} onClose={onClose}>
      <div className="search-box rl-search"><Icon name="search" size={14} /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Takım, cari, proje kişisi, sponsor, personel…" aria-label="Bağlanacak kaydı ara" /></div>
      {state.error ? <p className="muted">{state.error}</p> : !state.items ? <p className="muted">Ad ya da telefon yazın.</p> : !state.items.length ? <p className="muted">Eşleşen kayıt yok.</p> : (
        <ul className="rl-list">{state.items.map((r) => <li key={`${r.source}:${r.source_id}`}><RecordText record={r} note={r.phone && prettyPhone(r.phone)} /><button type="button" className="btn btn--sm" disabled={busy} aria-label={`${r.name} kaydını bağla`} onClick={() => onPick(r)}>Bağla</button></li>)}</ul>
      )}
    </Modal>
  );
}

export default function ContactLinks({ row, go, onChanged, onLinksChanged }) {
  const toast = useToast();
  const contactId = row.card?.id && !isTemp(row.card.id) ? row.card.id : null;
  const phone = row.card?.phones?.[0]?.value || row.card?.phone || row.member?.phone || "";
  const email = row.card?.emails?.[0]?.value || row.card?.email || row.member?.email || "";
  const [links, setLinks] = useState(null);
  const [failed, setFailed] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const seen = useRef(null);
  const base = `/api/tools/contacts/${contactId}/links`;

  const load = useCallback(async () => {
    const r = await get(base);
    setFailed(!r.ok);
    if (r.ok) setLinks(r.data);
    return r.ok ? r.data : null;
  }, [base]);
  useEffect(() => {
    if (!contactId) return undefined;
    let alive = true;
    // Karttaki numara / e-posta değiştiyse farklı kalan bağlı kayıtlar hemen sorulur.
    const changed = seen.current && (seen.current.phone !== phone || seen.current.email !== email);
    seen.current = { phone, email };
    load().then((data) => { if (alive && changed && data && conflicts(data.linked).length) { setError(""); setDialog((d) => d || "sync"); } });
    return () => { alive = false; };
  }, [contactId, phone, email, load]);
  if (!contactId) return null;

  const call = async (method, path, body) => {
    setBusy(true);
    const r = await request({ method, path, body, queue: false });
    setBusy(false);
    return r.ok ? { data: r.data } : { error: r.offline ? "Bu işlem için internet bağlantısı gerekir." : r.error?.message || "İşlem yapılamadı." };
  };
  const apply = (r, message) => {
    if (r.error) { toast(r.error, { tone: "error" }); return; }
    setLinks(r.data);
    setDialog(null);
    toast(message, { tone: "success" });
    onLinksChanged?.();
  };
  const decide = async (r, status) => apply(await call("POST", base, { source: r.source, source_id: r.source_id, status }), status === "linked" ? `${r.name} bağlandı.` : "Bir daha önerilmeyecek.");
  const unlink = async (r) => apply(await call("DELETE", `${base}/${r.source}/${r.source_id}`), "Bağ kaldırıldı; kayıt yerinde duruyor.");
  const sync = async (items) => {
    setError("");
    const r = await call("POST", `${base}/sync`, { items });
    if (r.error) { setError(r.error); return; }
    setLinks(r.data.links);
    if (r.data.failed.length) setError(syncSummary(r.data)); else { setDialog(null); toast(syncSummary(r.data), { tone: "success" }); }
  };
  const take = async (d) => {
    const r = await call("PATCH", `/api/tools/contacts/${contactId}`, replacePrimary(row.card, d.field, d.from));
    if (r.error) { setError(r.error); return; }
    setDialog(null);
    toast("Kart güncellendi.", { tone: "success" });
    onChanged?.();
  };
  const linked = links?.linked || [];
  const suggestions = links?.suggestions || [];
  const warning = conflictText(linked);
  const openSync = () => { setError(""); setDialog("sync"); };
  return (
    <section className="rb-logs" aria-label="Bağlı kayıtlar">
      <header>
        <h3>Bağlı kayıtlar</h3>
        <span className="rb-spacer" />
        <MenuButton label="Bağlı kayıt işlemleri" items={[
          { label: "Kayıt ara ve bağla", icon: "link", onClick: () => setDialog("search") },
          differenceRows(linked).length > 0 && { label: "Bilgileri eşitle", icon: "refresh", onClick: openSync },
        ]} />
      </header>
      {warning && <button type="button" className="rl-warn" onClick={openSync}><Icon name="info" size={14} /><span>{warning}</span><b>İncele</b></button>}
      {!links ? (failed ? <p className="muted small">Bağlı kayıtlar yüklenemedi. <button type="button" className="link-btn" onClick={load}>Yeniden dene</button></p> : <Spinner />) : (
        <>
          {linked.length > 0 && <ul className="rl-list">{linked.map((r) => (
            <li key={`${r.source}:${r.source_id}`}>
              <button type="button" className="rl-open" onClick={() => openRecord(go, r)}><RecordText record={r} /></button>
              <MenuButton label={`${r.name} bağı`} items={[{ label: "Bağı kaldır", icon: "x", onClick: () => unlink(r) }]} />
            </li>
          ))}</ul>}
          {suggestions.length > 0 && (
            <div className="rl-suggest">
              <p>{suggestions.length === 1 ? "Bu kayıt aynı kişi olabilir" : `${suggestions.length} kayıt aynı kişi olabilir`}</p>
              <ul className="rl-list">{suggestions.map((r) => (
                <li key={`${r.source}:${r.source_id}`}>
                  <button type="button" className="rl-open" onClick={() => openRecord(go, r)}><RecordText record={r} note={matchText(r.match)} /></button>
                  <button type="button" className="btn btn--sm" disabled={busy} aria-label={`${r.name} kaydını bağla`} onClick={() => decide(r, "linked")}>Bağla</button>
                  <button type="button" className="btn btn--sm btn--ghost" disabled={busy} aria-label={`${r.name}: bu o değil`} onClick={() => decide(r, "rejected")}>Bu o değil</button>
                </li>
              ))}</ul>
            </div>
          )}
          {!linked.length && !suggestions.length && <p className="muted small">Başka bölümde bu kişinin kaydı bulunmadı.</p>}
        </>
      )}
      {dialog === "search" && <LinkSearch contactId={contactId} initial={row.name} busy={busy} onClose={() => setDialog(null)} onPick={(r) => decide(r, "linked")} />}
      {dialog === "sync" && links && <SyncDialog card={{ phone, email }} linked={linked} busy={busy} error={error} onClose={() => setDialog(null)} onSync={sync} onTake={row.source === "manual" ? take : null} />}
    </section>
  );
}
