// Not Defteri ana sayfası: hızlı ekleme, bugünün notu, son açılanlar, sık
// kullanılanlar, yaklaşan hatırlatmalar ve açık görevler.
import React, { useMemo, useState } from "react";
import { findDaily, previewOf, taskStats } from "../../../lib/noteCore";
import { coverStyle } from "../../../lib/pageTemplates";
import { Btn, Ic } from "./kit";
import { usePages } from "./store";

const ago = (at) => {
  const min = Math.round((Date.now() - new Date(at).getTime()) / 60000);
  if (!Number.isFinite(min) || min < 1) return "az önce";
  if (min < 60) return `${min} dk önce`;
  if (min < 1440) return `${Math.round(min / 60)} sa önce`;
  return new Date(at).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
};
const hello = () => { const h = new Date().getHours(); return h < 6 ? "İyi geceler" : h < 12 ? "Günaydın" : h < 18 ? "İyi günler" : "İyi akşamlar"; };

export default function HomeView({ recent = [], loading, onDaily, onTemplates, onFind, onSection, findKey }) {
  const pages = usePages();
  const { notes } = pages;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const live = useMemo(() => notes.filter((n) => !n.archived && !n.deleted_at), [notes]);
  const daily = useMemo(() => findDaily(live), [live]);
  const favorites = live.filter((n) => n.pinned);
  // Hiç açılan yoksa son düzenlenenler gösterilir.
  const last = recent.length ? recent.slice(0, 8) : [...live].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).slice(0, 8);
  const reminders = live.filter((n) => n.remind_at && new Date(n.remind_at) > new Date()).sort((a, b) => new Date(a.remind_at) - new Date(b.remind_at)).slice(0, 5);
  const open = live.map((n) => ({ n, t: taskStats(n) })).filter((x) => x.t.open > 0).sort((a, b) => new Date(b.n.updatedAt) - new Date(a.n.updatedAt)).slice(0, 6);
  const add = async (stay) => {
    const lines = text.trim().split("\n");
    if (!lines[0] || busy) return;
    setBusy(true);
    const made = await pages.create({ title: lines[0].slice(0, 200), body: lines.slice(1).join("\n").trim() }, { open: !stay });
    if (made) { setText(""); if (stay) pages.notify(`"${made.title}" eklendi.`); }
    setBusy(false);
  };
  const card = (n) => (
    <button key={n.id} type="button" className="np-hcard" onClick={() => pages.open(n.id)}>
      <span className="np-hcard__cover" style={coverStyle(n.cover) || (n.color ? { background: n.color } : undefined)} />
      <span className="np-hcard__icon">{n.emoji || <Ic n={n.page_type === "database" ? "database" : "page"} />}</span>
      <strong>{n.title || "Başlıksız"}</strong>
      <small>{ago(n.at || n.updatedAt)}</small>
    </button>
  );
  const line = (n, extra) => <button key={n.id} type="button" className="np-pagelink" onClick={() => pages.open(n.id)}><span className="np-emoji">{n.emoji || <Ic n={n.page_type === "database" ? "database" : "page"} />}</span><span><strong>{n.title || "Başlıksız"}</strong></span>{extra && <small>{extra}</small>}</button>;
  return (
    <div className="np np-home">
      <header><h2>{hello()}</h2><p>{new Date().toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" })}</p></header>
      <div className="np-quickadd">
        <Ic n="pencil" />
        <textarea rows={text.includes("\n") ? 4 : 1} value={text} onChange={(e) => setText(e.target.value)} placeholder="Aklınızdakini yazın…" aria-label="Hızlı not" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); add(true); } }} />
        <Btn small primary={Boolean(text.trim())} disabled={!text.trim() || busy} onClick={() => add(false)}>Ekle ve aç</Btn>
      </div>
      <div className="np-homeacts">
        <button type="button" onClick={onDaily}><Ic n="sun" /><span><strong>Bugünün notu</strong><small>{daily ? previewOf(daily, 60) || "Açık" : "Günlük notu başlat"}</small></span></button>
        <button type="button" onClick={() => pages.create({ page_type: "database" })}><Ic n="database" /><span><strong>Veri tabanı</strong><small>Tablo, pano, takvim</small></span></button>
        <button type="button" onClick={onTemplates}><Ic n="template" /><span><strong>Şablonlar</strong><small>Sponsor, saha, turnuva…</small></span></button>
        <button type="button" onClick={onFind}><Ic n="search" /><span><strong>Hızlı bul</strong><small>{findKey}</small></span></button>
      </div>
      {loading ? <div className="np-skel">{[1, 2, 3].map((i) => <span key={i} />)}</div> : (
        <>
          {last.length > 0 && <section><h3>{recent.length ? "Son açılanlar" : "Son düzenlenenler"}</h3><div className="np-hcards">{last.map(card)}</div></section>}
          <div className="np-homecols">
            {favorites.length > 0 && <section><h3>Sık kullanılanlar</h3>{favorites.slice(0, 8).map((n) => line(n))}</section>}
            {open.length > 0 && <section><h3>Açık görevi olanlar <button type="button" className="np-textbtn" onClick={() => onSection("tasks")}>Tümü</button></h3>{open.map(({ n, t }) => line(n, `${t.done}/${t.total}`))}</section>}
            {reminders.length > 0 && <section><h3>Yaklaşan hatırlatmalar</h3>{reminders.map((n) => line(n, new Date(n.remind_at).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })))}</section>}
          </div>
          {!live.length && <div className="np-empty"><Ic n="page" /><strong>İlk sayfanızı oluşturun</strong><p>Yukarıya yazıp Enter'a basın ya da bir şablonla başlayın.</p></div>}
        </>
      )}
    </div>
  );
}
