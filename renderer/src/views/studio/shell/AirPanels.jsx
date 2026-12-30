// Yeni düzen · YAYIN İÇERİĞİ PANELLERİ: Grafik (temalar), İçerik (köşe kartları), Sponsor, Röportaj.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/ui";
import { request } from "../../../api";
import { THEME_ELEMENTS, preloadImages } from "../../../lib/studio/graphics";
import { infoBox, infoImages } from "../../../lib/studio/graphics/drawInfo";
import { INFO_TYPES, buildInfoCard, infoSceneQuery, infoType } from "../../../lib/studio/infoCards";
import { INTERVIEW_TITLES, MAX_INTERVIEW_PEOPLE, interviewPerson, removeAt } from "../../../lib/studio/manageBroadcast";
import { fetchWebScene, lookupWeb } from "../../../lib/studio/panorama/webScenes";
import { EVERY_STEPS, SPONSOR_FORMATS, airSeconds, hasRule, normalizeRule, parseMinutes, ruleText } from "../../../lib/studio/sponsorAir";
import AirThumb from "../graphics/AirThumb";
import { useSecondNow } from "../perf/clock";
import { interviewClock } from "../scenes/useInterview";
import { scorebugState, sponsorState } from "./quick";
import { Seg, Switch, Wide } from "./kit";
import ThemePick from "./ThemePick";

const lower = (s) => String(s || "").toLocaleLowerCase("tr-TR");
const NoMatch = () => <p className="sh-empty">Önce maç seç. Bu içerikler maçın bilgileriyle hazırlanır.</p>;
const matchG = (ctx) => (ctx.g?.matchId ? ctx.g : null);

/* ───────── Grafik ───────── */
export function GraphicsPanel({ ctx, openFull }) {
  const [el, setEl] = useState("scorebug");
  const g = matchG(ctx);
  if (!g) return <NoMatch />;
  const sb = scorebugState(g);
  const n = g.subtitle?.blocks?.filter((b) => b.type !== "cat").length || 0;
  return (
    <>
      <Switch label="Skorbord" note={sb.on ? undefined : "Yayında görünmüyor"} on={sb.on} onChange={sb.toggle} />
      <Switch label="Altyazı" note={g.subtitle?.onAir ? `${n} haber ve istatistik dönüyor` : "Lig haberleri ve istatistikler"} on={g.subtitle?.onAir} onChange={(v) => g.setSubtitleOnAir(v)} />
      <Switch label="Gol kartı" note="Gol girilince oyuncunun fotoğrafıyla çıkar" on={g.look.goalCard} onChange={(v) => g.setLook({ goalCard: v })} />
      <h5>Tema</h5>
      <Seg label="Temanın uygulanacağı yer" value={el} onChange={setEl} options={THEME_ELEMENTS.map((e) => [e.key, e.key === "interview" ? "Röportaj" : e.label])} />
      <ThemePick g={g} element={el} />
      {new Set(Object.values(g.look.themes)).size > 1 && <Wide onClick={() => g.setTheme("all", g.look.themes[el])}>Bu temayı hepsine uygula</Wide>}
      <label className="sh-sel is-wide">Skorbord biçimi<select value={g.scorebugVariant || "off"} onChange={(e) => g.setScorebugVariant(e.target.value)}>{(g.variants || []).map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}</select></label>
      <Switch label="Altyazıda istatistik" note="Takım, oyuncu ve lig istatistikleri" on={g.look.tickerStats} onChange={(v) => g.setLook({ tickerStats: v })} />
      <div className="sh-row"><button type="button" className="sh-b" onClick={() => openFull("ayar:altyazi")}>Altyazı metinleri</button><button type="button" className="sh-b" onClick={() => openFull("ayar:paketler")}>Renkler</button></div>
    </>
  );
}

/* ───────── İnteraktif içerik ───────── */
const norm = (p) => ({ id: Number(p.id ?? p.playerId), name: p.name, image: p.image || null, teamName: p.teamName || p.subtitle || p.sub || "" });
function PersonFind({ league, squads, names, value, onPick }) {
  const [q, setQ] = useState("");
  const [web, setWeb] = useState([]);
  useEffect(() => {
    if (q.trim().length < 2 || !league.scope) { setWeb([]); return undefined; }
    let dead = false;
    const t = setTimeout(() => lookupWeb(request, "players", { q: q.trim(), ...league.scope }).then((l) => { if (!dead) setWeb(l.map(norm)); }).catch(() => {}), 250);
    return () => { dead = true; clearTimeout(t); };
  }, [q, league.scope?.cityId, league.scope?.leagueId, league.scope?.seasonId]); // eslint-disable-line react-hooks/exhaustive-deps
  const own = ["home", "away"].flatMap((s) => (squads?.[s] || []).map((p) => ({ ...norm(p), teamName: names[s] })));
  const hit = q.trim() ? own.filter((p) => lower(p.name).includes(lower(q.trim()))) : own;
  const list = [...hit, ...web.filter((w) => !hit.some((h) => h.id === w.id))].slice(0, 40);
  if (value) return <div className="sh-guest"><span><b>{value.name}</b><small>{value.teamName}</small></span><button type="button" className="sh-b" onClick={() => onPick(null)}>Değiştir</button></div>;
  return (
    <>
      <input className="sh-find is-full" type="search" value={q} placeholder="Ligde oyuncu ara" aria-label="Oyuncu ara" onChange={(e) => setQ(e.target.value)} />
      <div className="sh-picks">{list.map((p) => <button key={p.id} type="button" onClick={() => onPick(p)}><b>{p.name}</b><small>{p.teamName}</small></button>)}</div>
      {!list.length && <p className="sh-empty">{q.trim().length > 1 ? "Bu adla oyuncu bulunamadı." : "Kadro girilmemiş. Oyuncunun adını yazarak ara."}</p>}
    </>
  );
}
export function InfoPanel({ ctx }) {
  const g = matchG(ctx);
  const live = ctx.match;
  const [type, setType] = useState("table");
  const [team, setTeam] = useState(null);
  const [player, setPlayer] = useState(null);
  const [corner, setCorner] = useState("tr");
  const [sec, setSec] = useState("15");
  const [res, setRes] = useState({ key: "", payload: null, error: "", loading: false });
  const league = g?.league;
  const def = infoType(type);
  const teams = useMemo(() => {
    const L = live ? [{ id: live.homeTeamId, name: live.homeName, logo: live.logos?.home }, { id: live.awayTeamId, name: live.awayName, logo: live.logos?.away }] : [];
    return [...L, ...(league?.data?.standings?.rows || []).filter((r) => r.teamId && !L.some((t) => Number(t.id) === r.teamId)).map((r) => ({ id: r.teamId, name: r.teamName, logo: r.teamLogo }))];
  }, [league?.data, live?.homeTeamId, live?.awayTeamId, live?.homeName, live?.awayName]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickedTeam = teams.find((t) => Number(t.id) === Number(team)) || teams[0] || null;
  const query = infoSceneQuery(type, { live, team: pickedTeam, player });
  const key = query && league?.scope ? JSON.stringify([query, league.scope]) : "";
  useEffect(() => {
    if (!key) return undefined;
    let dead = false;
    setRes({ key, payload: null, error: "", loading: true });
    const [Q, scope] = JSON.parse(key);
    fetchWebScene(request, Q.type, Q.opts, scope).then((r) => { if (!dead) setRes({ key, payload: r.payload, error: r.error || "", loading: false }); }).catch(() => { if (!dead) setRes({ key, payload: null, error: "Bilgi alınamadı.", loading: false }); });
    return () => { dead = true; };
  }, [key]);
  const card = useMemo(() => buildInfoCard(type, { data: league?.data, scene: key && res.key === key ? res.payload : null, live, team: pickedTeam, player }), [type, league?.data, key, res, live?.homeTeamId, live?.awayTeamId, pickedTeam, player]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { preloadImages(infoImages(card)); }, [card]);
  const snap = useMemo(() => (g && card ? { ...g.snapshot, variant: "off", visibility: null, fade: null, qr: null, goal: null, event: null, sponsorMedia: null, subtitle: { ...g.snapshot.subtitle, onAir: false }, interview: { ...g.snapshot.interview, onAir: false }, info: { card, corner: "tr", since: 1, until: 0 } } : null), [g?.snapshot, card]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!g || !live) return <NoMatch />;
  const waiting = def.need === "player" && !player;
  const box = card ? infoBox(card, 1920, 1080, "tr") : null;
  const onAir = g.info && (!g.info.until || g.info.until > Date.now());
  return (
    <>
      {onAir && <div className="sh-air"><span>Yayında<b>{g.info.card.title}</b></span><button type="button" className="sh-b" onClick={g.hideInfo}>Kaldır</button></div>}
      <div className="sh-kinds" role="radiogroup" aria-label="Kart türü">
        {INFO_TYPES.map((t) => <button key={t.key} type="button" role="radio" aria-checked={type === t.key} className={type === t.key ? "is-on" : ""} onClick={() => setType(t.key)}>{t.label}</button>)}
      </div>
      {def.need === "team" && <label className="sh-sel is-wide">Takım<select value={pickedTeam?.id || ""} onChange={(e) => setTeam(e.target.value)}>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
      {def.need === "player" && <PersonFind league={league} squads={live.squads} names={{ home: live.homeName, away: live.awayName }} value={player} onPick={setPlayer} />}
      {!waiting && (card
        ? <div className="sh-prev"><AirThumb snapshot={snap} area={[box.x - 16, box.y - 16, box.w + 32, box.h + 32]} width={300} /></div>
        : <p className="sh-empty">{league.loading || res.loading ? "Bilgiler yükleniyor…" : league.error || res.error || (league.scope ? "Bu kart için sitede henüz bilgi yok." : "Maçın ligi belli değil. Maçı düzenleyip ligini seç.")}</p>)}
      {card && (
        <>
          <Seg label="Köşe" value={corner} onChange={setCorner} options={[["tr", "Sağ üst"], ["br", "Sağ alt"], ["bl", "Sol alt"]]} />
          <Seg label="Yayında kalma süresi" value={sec} onChange={setSec} options={[["10", "10 sn"], ["15", "15 sn"], ["30", "30 sn"], ["0", "Kaldırana dek"]]} />
          <button type="button" className="sh-b is-live is-wide" onClick={() => g.showInfo(card, { id: type, corner, sec: Number(sec) })}>{onAir ? "Bununla değiştir" : "Yayına ver"}</button>
        </>
      )}
    </>
  );
}

/* ───────── Sponsor ───────── */
function RuleEdit({ rule, onChange }) {
  const r = normalizeRule(rule);
  const [text, setText] = useState(r.minutes.join(", "));
  const commit = () => { const m = parseMinutes(text); setText(m.join(", ")); onChange({ ...r, minutes: m }); };
  return (
    <div className="sh-rule">
      <label className="sh-sel is-wide">Şu dakikalarda<input value={text} inputMode="numeric" placeholder="10, 25, 40" onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></label>
      <label className="sh-sel is-wide">Düzenli<select value={r.every} onChange={(e) => onChange({ ...r, every: Number(e.target.value) })}>{EVERY_STEPS.map((n) => <option key={n} value={n}>{n ? `${n} dakikada bir` : "Yok"}</option>)}</select></label>
      <Switch label="Devre arasında" on={r.half} onChange={(v) => onChange({ ...r, half: v })} />
      <Switch label="Maç sonunda" on={r.end} onChange={(v) => onChange({ ...r, end: v })} />
    </div>
  );
}
function SponsorThumb({ item }) {
  const src = item.type === "image" ? item.url : item.posterUrl;
  return <span className={`sh-spon__t is-${item.format}`}>{src ? <img src={src} alt="" /> : <Icon name={item.type === "video" ? "video" : "image"} size={18} />}</span>;
}
export function SponsorPanel({ ctx, openFull }) {
  const g = matchG(ctx);
  const [open, setOpen] = useState(null);
  if (!g) return <NoMatch />;
  const S = g.sponsorAir;
  const old = sponsorState(g);
  const anyRule = S.items.some((i) => hasRule(S.rules[i.key]));
  return (
    <>
      {anyRule && <Switch label="Otomatik yayın" note={S.auto ? "Belirlediğin zamanlarda kendiliğinden çıkar" : "Şimdilik yalnız elle"} on={S.auto} onChange={S.setAuto} />}
      {S.items.map((i) => {
        const on = S.cur?.key === i.key;
        const ex = open === i.key;
        return (
          <div key={i.key} className={`sh-spon ${on ? "is-on" : ""}`}>
            <div className="sh-spon__h">
              <SponsorThumb item={i} />
              <span><b title={i.name || i.sponsor}>{i.sponsor}</b><small>{SPONSOR_FORMATS[i.format]}, {i.type === "video" && !i.durationSec ? "video süresince" : `${airSeconds(i)} sn`}</small></span>
              <button type="button" className={`sh-b ${on ? "is-live" : ""}`} onClick={() => (on ? S.hide() : S.show(i))}>{on ? (S.loading ? "Açılıyor" : "Kaldır") : "Yayına ver"}</button>
            </div>
            <button type="button" className="sh-spon__r" aria-expanded={ex} onClick={() => setOpen(ex ? null : i.key)}><Icon name="clock" size={14} />{ruleText(S.rules[i.key])}<Icon name={ex ? "chevronUp" : "chevronDown"} size={14} /></button>
            {ex && <RuleEdit rule={S.rules[i.key]} onChange={(r) => S.setRule(i.key, r)} />}
          </div>
        );
      })}
      {!S.items.length && <p className="sh-empty">Bu maçta sponsor görseli ya da videosu yok. Web sitesinde Yönetim, Sponsorlar bölümünden yükleyip biçimini seçince burada görünür.</p>}
      {S.items.some((i) => i.type === "video") && <Switch label="Videonun sesi" note="Yayına videonun sesi de gider" on={S.sound} onChange={S.setSound} />}
      {old.list.length > 0 && (
        <>
          <h5>Logolar</h5>
          {old.list.map((s) => <Switch key={s.id} label={s.name} disabled={old.busy} on={old.cur?.id === s.id} onChange={(v) => (v ? old.show(s) : old.off())} />)}
        </>
      )}
      <div className="sh-row"><button type="button" className="sh-b" onClick={() => g.desk.refresh()}>Listeyi yenile</button><button type="button" className="sh-b" onClick={() => openFull("ayar:sponsor")}>Diğer ayarlar</button></div>
    </>
  );
}

/* ───────── Röportaj ───────── */
function RecClock({ since }) { useSecondNow(true); return interviewClock(Date.now() - since); }
function Guest({ p, onSave, onRemove }) {
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState(p);
  useEffect(() => { setF(p); }, [p]);
  const done = () => { setEdit(false); if (f.name.trim() && (f.name !== p.name || f.role !== p.role)) onSave({ ...p, name: f.name.trim(), role: f.role.trim() }); };
  if (edit) {
    return (
      <form className="sh-guest is-edit" onSubmit={(e) => { e.preventDefault(); done(); }}>
        <input className="sh-find" value={f.name} maxLength={80} aria-label="Ad soyad" autoFocus onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="sh-find" value={f.role || ""} maxLength={60} placeholder="Unvan, ör. Kaptan" aria-label="Unvan" onChange={(e) => setF({ ...f, role: e.target.value })} />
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
export function InterviewSimple({ ctx, openFull }) {
  const i = ctx.interview;
  const g = matchG(ctx);
  const [q, setQ] = useState("");
  const box = useRef(null);
  const people = g?.interview?.people || [];
  const [draft, setDraft] = useState(null); // kayıt dönene dek anında görünsün
  useEffect(() => { setDraft(null); }, [g?.interview?.people]);
  const list = draft || people;
  const save = async (next) => { setDraft(next); if (!(await g.saveInterview({ people: next }, null))) setDraft(null); };
  const full = list.length >= MAX_INTERVIEW_PEOPLE;
  const names = { home: ctx.match?.homeName, away: ctx.match?.awayName };
  const hits = q.trim() ? ["home", "away"].flatMap((side) => (ctx.match?.squads?.[side] || []).filter((p) => lower(`${p.name} ${p.number}`).includes(lower(q.trim()))).map((p) => ({ ...p, side }))).slice(0, 6) : [];
  const add = (raw) => { const p = interviewPerson(raw); if (p && !full) { save([...list, p]); setQ(""); box.current?.focus(); } };
  const rec = i?.recording;
  return (
    <>
      {g ? (
        <>
          <Switch label="Bant yayında" note={list.length ? undefined : "Önce konuğu ekle"} disabled={!list.length && !g.interview?.onAir} on={g.interview?.onAir} onChange={(v) => g.setInterviewOnAir(v)} />
          {list.map((p, n) => <Guest key={`${p.playerId || p.name}-${n}`} p={p} onSave={(v) => save(list.map((x, k) => (k === n ? v : x)))} onRemove={() => save(removeAt(list, n))} />)}
          {!full && (
            <>
              <form onSubmit={(e) => { e.preventDefault(); if (hits[0]) add({ playerId: hits[0].id, name: hits[0].name, side: hits[0].side, teamName: names[hits[0].side], image: hits[0].image || "" }); else add({ name: q, side: "other" }); }}>
                <input ref={box} className="sh-find is-full" value={q} maxLength={80} placeholder={list.length ? "Bir kişi daha ekle" : "Konuğun adını yaz"} aria-label="Konuk ekle" onChange={(e) => setQ(e.target.value)} />
              </form>
              {q.trim() && (
                <div className="sh-picks">
                  {hits.map((p) => <button key={`${p.side}${p.id}`} type="button" onClick={() => add({ playerId: p.id, name: p.name, side: p.side, teamName: names[p.side], image: p.image || "" })}><b>{p.name}</b><small>{names[p.side]}</small></button>)}
                  {!hits.some((p) => lower(p.name) === lower(q.trim())) && <button type="button" onClick={() => add({ name: q, side: "other" })}><b>“{q.trim()}” ekle</b><small>Kadroda olmayan kişi</small></button>}
                </div>
              )}
            </>
          )}
          <label className="sh-sel is-wide">Başlık<select value={g.interview?.title || INTERVIEW_TITLES[0]} onChange={(e) => g.saveInterview({ title: e.target.value }, null)}>{[...new Set([g.interview?.title, ...INTERVIEW_TITLES].filter(Boolean))].map((t) => <option key={t} value={t}>{t.charAt(0) + lower(t.slice(1))}</option>)}</select></label>
          <h5>Tema</h5>
          <ThemePick g={g} element="interview" />
        </>
      ) : <NoMatch />}
      <hr />
      <Wide className={`sh-b is-wide ${rec ? "is-live" : ""}`} disabled={i?.busy || (!rec && (!i?.available || !ctx.live.onAir))} onClick={() => (rec ? i.stop() : i.start())}>{rec ? <>Kaydı bitir <RecClock since={i.startedAt} /></> : "Röportajı kaydet"}</Wide>
      <p className="sh-note">{ctx.live.onAir ? "Bitince izleyip maç sayfasına yükleyebilirsin." : "Kayıt için yayın ya da prova açık olmalı."}</p>
      <Wide onClick={() => openFull("roportaj")}>Fotoğraf, sponsor ve kamera</Wide>
    </>
  );
}
