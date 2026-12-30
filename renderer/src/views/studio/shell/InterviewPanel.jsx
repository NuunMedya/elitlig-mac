// Yeni düzen · RÖPORTAJ: konuğa dokun → "Röportajı başlat" (bant + kayıt + istenirse kamera sahnesi) →
// "Bitir" (hepsi kapanır, kayıt izlenip maç sayfasına yüklenir). Altta sorulacak bilgiler.
import React, { useEffect, useMemo, useState } from "react";
import { Icon } from "../../../components/ui";
import { request } from "../../../api";
import { INTERVIEW_TITLES, MAX_INTERVIEW_PEOPLE, interviewPerson, removeAt } from "../../../lib/studio/manageBroadcast";
import { buildInfoCard } from "../../../lib/studio/infoCards";
import { guestLists, guestNotes, titleForMoment } from "../../../lib/studio/interview";
import { fetchWebScene } from "../../../lib/studio/panorama/webScenes";
import AirThumb from "../graphics/AirThumb";
import { previewOf } from "../graphics/previews";
import { useSecondNow } from "../perf/clock";
import { interviewClock } from "../scenes/useInterview";
import { useLocal } from "../shortcuts/localStore";
import { Switch, Wide } from "./kit";

const lower = (s) => String(s || "").toLocaleLowerCase("tr-TR");
const nice = (t) => t.charAt(0) + lower(t.slice(1));
function Clock({ since }) { useSecondNow(true); return <span className="sh-num">{interviewClock(Date.now() - since)}</span>; }

function Guest({ p, onSave, onRemove }) {
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState(p);
  useEffect(() => { setF(p); }, [p]);
  const done = () => { setEdit(false); if (f.name.trim() && (f.name !== p.name || f.role !== p.role)) onSave({ ...p, name: f.name.trim(), role: (f.role || "").trim() }); };
  if (edit) {
    return (
      <form className="sh-guest is-edit" onSubmit={(e) => { e.preventDefault(); done(); }}>
        <input className="sh-find" value={f.name} maxLength={80} aria-label="Ad soyad" autoFocus onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="sh-find" value={f.role || ""} maxLength={60} placeholder="Unvan" aria-label="Unvan" onChange={(e) => setF({ ...f, role: e.target.value })} />
        <div className="sh-roles">{["Kaptan", "Maçın oyuncusu", "Teknik direktör", "Hakem"].map((r) => <button key={r} type="button" onClick={() => setF({ ...f, role: r })}>{r}</button>)}</div>
        <button type="submit" className="sh-b is-pri">Tamam</button>
      </form>
    );
  }
  return (
    <div className="sh-guest">
      <button type="button" className="sh-guest__n" title="Adı ve unvanı düzenle" onClick={() => setEdit(true)}><b>{p.name}</b><small>{[p.role, p.teamName].filter(Boolean).join(", ") || "Unvan ekle"}</small></button>
      <button type="button" className="sh-b is-sq is-ghost" aria-label={`${p.name}: çıkar`} title="Çıkar" onClick={onRemove}><Icon name="x" size={14} /></button>
    </div>
  );
}

/** Konuğun lig toplamı ve oyuncu kartı (kadrodan seçildiyse). */
function usePlayerInfo(league, guest, live) {
  const [scene, setScene] = useState(null);
  const id = Number(guest?.playerId) || 0;
  const s = league?.scope;
  const key = id && s ? JSON.stringify([id, s]) : "";
  useEffect(() => {
    setScene(null);
    if (!key) return undefined;
    let dead = false;
    const [playerId, scope] = JSON.parse(key);
    fetchWebScene(request, "player", { playerId }, scope).then((r) => { if (!dead) setScene(r.payload || null); }).catch(() => {});
    return () => { dead = true; };
  }, [key]);
  return useMemo(() => ({ totals: scene?.totals || null, card: scene ? buildInfoCard("player", { data: league?.data, scene, live, player: { id, image: guest?.image, teamName: guest?.teamName } }) : null }), [scene]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function InterviewSimple({ ctx, openFull }) {
  const i = ctx.interview;
  const g = ctx.g?.matchId ? ctx.g : null;
  const live = ctx.match;
  const [q, setQ] = useState("");
  const [tab, setTab] = useState(null);
  const [pref, setPref] = useLocal("interviewFlow", { rec: true, scene: "", title: "" });
  const [run, setRun] = useLocal("interviewRun", null, false);
  const [busy, setBusy] = useState(false);
  const people = g?.interview?.people || [];
  const [draft, setDraft] = useState(null); // kayıt dönene dek anında görünsün
  useEffect(() => { setDraft(null); }, [g?.interview?.people]);
  const list = draft || people;
  const lists = useMemo(() => guestLists(live), [live?.squads, live?.events, live?.homeName, live?.awayName]); // eslint-disable-line react-hooks/exhaustive-deps
  const info = usePlayerInfo(g?.league, list[0], live);
  const title = pref.title || titleForMoment(live);
  const prev = useMemo(() => (g && list.length ? previewOf({ ...g.snapshot, interview: { ...g.snapshot.interview, title, people: list } }, null, "interview") : null), [g?.snapshot, draft, people, title]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!g || !live) return <p className="sh-empty">Önce maç seç. Konuklar maçın kadrosundan gelir.</p>;

  const save = async (next) => { setDraft(next); const ok = await g.saveInterview({ people: next, title }, null); if (!ok) setDraft(null); return ok; };
  const full = list.length >= MAX_INTERVIEW_PEOPLE;
  const inBand = (p) => list.some((x) => (p.playerId ? String(x.playerId) === String(p.playerId) : x.name === p.name));
  const only = (raw) => { const p = interviewPerson(raw); if (p) { save([p]); setQ(""); } };
  const join = (raw) => { const p = interviewPerson(raw); if (p && !full && !inBand(p)) { save([...list, p]); setQ(""); } };
  const cur = tab && lists[tab]?.length ? tab : lists.star.length ? "star" : lists.home.length ? "home" : "away";
  const find = lower(q.trim());
  const rows = find ? lists.all.filter((p) => lower(`${p.name} ${p.number}`).includes(find)).slice(0, 8) : lists[cur];
  const typed = q.trim() && !rows.some((p) => lower(p.name) === find) ? { name: q.trim(), side: "other" } : null;
  const scenes = ctx.sceneOps?.list || [];
  const onAir = Boolean(ctx.live.onAir);
  const recording = Boolean(i?.recording);
  const active = Boolean(run) || recording;
  const canRec = Boolean(i?.available && onAir);

  const start = async () => {
    setBusy(true);
    try {
      if (g.interview?.title !== title) await g.saveInterview({ people: list, title }, null);
      const back = ctx.sceneTile?.programId || null;
      const move = pref.scene && scenes.some((s) => s.id === pref.scene) && pref.scene !== back;
      if (move) ctx.sceneTile.onProgram?.(pref.scene);
      await g.setInterviewOnAir(true);
      if (pref.rec && canRec) await i.start(`Röportaj: ${list.map((p) => p.name).join(", ")}`.slice(0, 80));
      setRun({ since: Date.now(), scene: move ? pref.scene : null, back: move ? back : null });
    } finally { setBusy(false); }
  };
  const stop = async () => {
    setBusy(true);
    try {
      if (recording) await i.stop();
      if (g.interview?.onAir) await g.setInterviewOnAir(false);
      // Reji arada başka sahneye geçtiyse dokunma.
      if (run?.back && ctx.sceneTile?.programId === run.scene && scenes.some((s) => s.id === run.back)) ctx.sceneTile.onProgram?.(run.back);
      setRun(null);
    } finally { setBusy(false); }
  };
  const notes = guestNotes(live, list[0], info.totals);

  return (
    <div className="sh-iv">
      {list.map((p, n) => <Guest key={`${p.playerId || p.name}-${n}`} p={p} onSave={(v) => save(list.map((x, k) => (k === n ? v : x)))} onRemove={() => save(removeAt(list, n))} />)}
      {prev && <div className="sh-prev"><AirThumb snapshot={prev.snapshot} area={prev.area} width={300} /></div>}
      {active
        ? <button type="button" className="sh-b is-wide is-big is-live" disabled={busy || i?.busy} onClick={stop}>Röportajı bitir <Clock since={recording ? i.startedAt : run.since} /></button>
        : <button type="button" className="sh-b is-wide is-big is-pri" disabled={!list.length || busy || i?.busy} onClick={start}>Röportajı başlat</button>}
      <p className="sh-note">{active
        ? [recording ? "Kaydediliyor" : "Kayıt yok", g.interview?.onAir ? "bant yayında" : "bant kapalı"].join(", ") + "."
        : !list.length ? "Aşağıdan konuğa dokun." : [pref.rec && canRec ? "Bant açılır ve kayıt başlar." : pref.rec ? "Bant açılır. Kayıt için yayın ya da prova açık olmalı." : "Bant açılır."].join("")}</p>
      {ctx.mic?.muted && active && <button type="button" className="sh-b is-wide" onClick={() => ctx.mic.toggle()}><Icon name="micOff" size={15} />Mikrofon kapalı, aç</button>}
      {active && <Switch label="Bant yayında" on={g.interview?.onAir} onChange={(v) => g.setInterviewOnAir(v)} />}

      {(notes.length > 0 || info.card) && list.length > 0 && (
        <>
          <h5>{list[0].name} için notlar</h5>
          {notes.length > 0 && <ul className="sh-notes">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          {info.card && <Wide onClick={() => g.showInfo(info.card, { id: "player", corner: "tr", sec: 15 })}>Oyuncu kartını 15 sn göster</Wide>}
        </>
      )}

      <h5>{list.length ? "Başka konuk" : "Konuk"}</h5>
      <form onSubmit={(e) => { e.preventDefault(); const x = find && rows[0] ? rows[0] : typed; if (x) only(x); }}>
        <input className="sh-find is-full" type="search" value={q} maxLength={80} placeholder="Ad ya da forma numarası" aria-label="Konuk ara" onChange={(e) => setQ(e.target.value)} />
      </form>
      {!find && (
        <div className="sh-tabs" role="tablist" aria-label="Konuk listesi">
          {[["star", "Öne çıkan"], ["home", live.homeName], ["away", live.awayName]].filter(([k]) => lists[k].length).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={cur === k} className={cur === k ? "is-on" : ""} title={l} onClick={() => setTab(k)}>{l}</button>)}
        </div>
      )}
      <div className="sh-picks is-duo">
        {rows.map((p) => {
          const on = inBand(p);
          return (
            <div key={`${p.side}${p.playerId}`} className={on ? "is-on" : ""}>
              <button type="button" aria-pressed={on} title={list.length ? "Bu konuğa geç" : "Konuk yap"} onClick={() => only(p)}><b>{p.number !== "" && <i>{p.number}</i>}{p.name}</b><small>{[p.note, cur === "star" || find ? p.teamName : ""].filter(Boolean).join(", ")}</small></button>
              {list.length > 0 && !on && !full && <button type="button" className="sh-b is-sq is-ghost" aria-label={`${p.name}: yanına ekle`} title="Aynı bantta yanına ekle" onClick={() => join(p)}><Icon name="plus" size={14} /></button>}
            </div>
          );
        })}
        {typed && <div><button type="button" onClick={() => only(typed)}><b>“{typed.name}” konuk olsun</b><small>Kadroda olmayan kişi</small></button></div>}
        {!rows.length && !typed && <p className="sh-empty">Kadro girilmemiş. Konuğun adını yukarıya yaz.</p>}
      </div>

      <h5>Başlatınca</h5>
      <Switch label="Kaydet" note="Bitince izleyip maç sayfasına yüklersin" on={pref.rec} disabled={active} onChange={(v) => setPref((x) => ({ ...x, rec: v }))} />
      <label className="sh-sel is-wide">Sahneye geç<select value={scenes.some((s) => s.id === pref.scene) ? pref.scene : ""} disabled={active} onChange={(e) => { const v = e.target.value; setPref((x) => ({ ...x, scene: v })); }}><option value="">Yayındaki kalsın</option>{scenes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label className="sh-sel is-wide">Bant başlığı<select value={pref.title} onChange={(e) => { const v = e.target.value; setPref((x) => ({ ...x, title: v })); if (list.length) g.saveInterview({ people: list, title: v || titleForMoment(live) }, null); }}><option value="">Maça göre ({nice(titleForMoment(live))})</option>{INTERVIEW_TITLES.map((t) => <option key={t} value={t}>{nice(t)}</option>)}</select></label>
      <Wide onClick={() => openFull("roportaj")}>Fotoğraf, sponsor ve kamera düzeni</Wide>
    </div>
  );
}
