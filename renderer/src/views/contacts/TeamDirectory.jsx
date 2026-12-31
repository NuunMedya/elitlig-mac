// Rehber → Takımlar (masaüstü): takım kartında yönetim iletişimi, etiketler,
// iç notlar ve ortak görüşme çizgisi. Not ve iletişim penceresi Çağrı
// merkezindekiyle aynıdır.
import React, { useEffect, useState } from "react";
import { Icon, MenuButton, useToast } from "../../components/ui";
import { get, request } from "../../api";
import { formatDate, prettyPhone, waNumber } from "../../lib/helpers";
import { lastContactLabel } from "../../lib/contactCore";
import { lastTalk, matchText, talkSourceLabel } from "../../lib/contactLinkCore";
import { effectiveContact, hasContact, originLabel } from "../../lib/teamDirectoryCore";
import { TeamNotesPanel } from "../planning/shared";
import "../planning/planning.css";
import { TALK_ICONS, TalkFilters, TalkText } from "./ContactLogs";

const COLORS = { green: "#22c55e", yellow: "#eab308", red: "#ef4444", blue: "#3b82f6", purple: "#8b5cf6", orange: "#f97316", teal: "#14b8a6", pink: "#ec4899", gray: "#64748b" };
const openUrl = (url) => window.elitlig.app.openExternal(url);

export const TeamTags = ({ tags = [], catalog = [] }) => {
  const list = (catalog || []).filter((t) => (tags || []).includes(t.key));
  return list.length ? <span className="rtd-tags">{list.map((t) => <span key={t.key} className="rb-audtag" style={{ "--aud": COLORS[t.color] || COLORS.gray }}><span className="rb-dot" />{t.label}</span>)}</span> : null;
};

export function TeamManagement({ data, go, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!data.can_see_directory) return null;
  const t = data.team;
  const c = effectiveContact(data);
  const tags = data.tags || [];
  const toggle = async (key) => {
    if (busy) return;
    setBusy(true);
    const r = await request({ method: "PUT", path: `/api/admin/team-notes/${t.team_id}/tags`, body: { tags: tags.includes(key) ? tags.filter((x) => x !== key) : [...tags, key] }, queue: false });
    if (r.ok) await onChanged(); else toast(r.offline ? "Etiketler için internet bağlantısı gerekir." : r.error?.message || "Etiket kaydedilemedi.", { tone: "error" });
    setBusy(false);
  };
  return (
    <section className="team-sec" aria-label="İletişim ve notlar">
      <h4>İletişim ve notlar {data.contact && <span title="Bu bilgi yönetim tarafından düzenlendi">düzenlendi</span>}</h4>
      <div className="rtd-contact">
        {c.name && <strong>{c.name}</strong>}
        {[c.phone, c.phone2].filter(Boolean).map((p, i) => <button key={i} type="button" className="link-btn" onClick={() => openUrl(`tel:${p.replace(/\s/g, "")}`)}><Icon name="phone" size={12} /> {prettyPhone(p)}</button>)}
        {c.whatsapp && <button type="button" className="link-btn" onClick={() => openUrl(`https://wa.me/${waNumber(c.whatsapp)}`)}><Icon name="message" size={12} /> {prettyPhone(c.whatsapp)}</button>}
        {c.email && <button type="button" className="link-btn" onClick={() => openUrl(`mailto:${c.email}`)}><Icon name="mail" size={12} /> {c.email}</button>}
        {!hasContact(c) && <span className="muted small">Telefon ya da e-posta yok.</span>}
      </div>
      <small className="muted">{originLabel(data.origin)}{t.created_at ? ` · Kayıt: ${formatDate(t.created_at)}` : ""}</small>
      {data.can_manage_notes && (
        <>
          <div className="rtd-tagrow">
            <TeamTags tags={tags} catalog={data.tag_catalog} />
            <MenuButton text="Etiket" icon="tag" label={`${t.team_name} etiketleri`} align="start" items={[
              ...(data.tag_catalog || []).map((x) => ({ label: x.label, icon: tags.includes(x.key) ? "check" : "tag", onClick: () => toggle(x.key) })),
              "-",
              { label: "Etiketleri düzenle", icon: "pencil", onClick: () => go("admin", { path: `/yonetim/araclar/rehber?bolum=takimlar&takim=${t.team_id}` }) },
            ]} />
          </div>
          <TeamNotesPanel teamId={t.team_id} teamName={t.team_name} manager={data.manager} onChanged={onChanged} />
        </>
      )}
    </section>
  );
}

/** Takımla yapılan bütün görüşmeler: Çağrı merkezi + bağlı kişilerim + projeler. */
export function TeamTalks({ teamId, go }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [source, setSource] = useState("");
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const path = `/api/tools/contacts/teams/${teamId}/timeline`;
  useEffect(() => {
    let alive = true;
    get(path).then((r) => { if (alive) setData(r.ok ? r.data : null); });
    return () => { alive = false; };
  }, [path]);
  if (!data || (!data.items?.length && !data.contacts?.length && !data.suggestions?.length)) return null;
  // Aynı telefonlu kendi kişim: bağlanırsa görüşmeleri bu çizgide de görünür.
  const decide = async (person, status) => {
    setBusy(true);
    const r = await request({ method: "POST", path: `/api/tools/contacts/${person.contact_id}/links`, body: { source: "team", source_id: teamId, status }, queue: false });
    if (r.ok) { const next = await get(path); if (next.ok) setData(next.data); } else toast(r.offline ? "Bu işlem için internet bağlantısı gerekir." : r.error?.message || "Bağlanamadı.", { tone: "error" });
    setBusy(false);
  };
  const active = data.items.some((t) => t.source === source) ? source : "";
  const listed = data.items.filter((t) => !active || t.source === active);
  const last = lastTalk(data.items);
  return (
    <section className="team-sec" aria-label="Görüşmeler">
      <h4>Görüşmeler {last && <span>Son görüşme: {lastContactLabel(last.at)} · {talkSourceLabel(last.source)}</span>}</h4>
      {data.contacts?.length > 0 && <p className="small rtd-people">Rehberinizde: {data.contacts.map((c) => <button key={c.contact_id} type="button" className="link-btn" onClick={() => go("contacts", String(c.contact_id))}>{c.name}</button>)}</p>}
      {(data.suggestions || []).map((p) => (
        <div key={p.contact_id} className="rtd-suggest">
          <span>Rehberinizdeki <b>{p.name}</b> bu takımın yetkilisi olabilir ({matchText(p.match).toLocaleLowerCase("tr-TR")}).</span>
          <button type="button" className="btn btn--sm" disabled={busy} onClick={() => decide(p, "linked")}>Bağla</button>
          <button type="button" className="btn btn--sm btn--ghost" disabled={busy} onClick={() => decide(p, "rejected")}>Bu o değil</button>
        </div>
      ))}
      <TalkFilters items={data.items} value={active} onChange={setSource} />
      {listed.length ? <ol className="rb-loglist">{(all ? listed : listed.slice(0, 4)).map((t) => <li key={t.key}><span className="rb-loglist__icon" title={talkSourceLabel(t.source)}><Icon name={TALK_ICONS[t.source]} size={13} /></span><TalkText talk={t.source === "call" ? { ...t, context: null } : t} showSource /></li>)}</ol> : <p className="muted small">Henüz görüşme yok.</p>}
      {listed.length > 4 && <button type="button" className="rb-add" onClick={() => setAll((v) => !v)}>{all ? "Daha az göster" : `Tümünü göster (${listed.length})`}</button>}
    </section>
  );
}
