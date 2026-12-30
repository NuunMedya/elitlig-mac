// Yeni düzen · YAYIN İÇERİĞİ PANELLERİ: Grafik (paket, bildirimler), İçerik (köşe kartları), Sponsor.
import React, { useEffect, useMemo, useState } from "react";
import { Icon } from "../../../components/ui";
import { request } from "../../../api";
import { preloadImages } from "../../../lib/studio/graphics";
import { infoBox, infoImages } from "../../../lib/studio/graphics/drawInfo";
import { INFO_GROUPS, INFO_TYPES, buildInfoCard, infoSceneQuery, infoType } from "../../../lib/studio/infoCards";
import { fetchWebScene, lookupWeb } from "../../../lib/studio/panorama/webScenes";
import { EVERY_STEPS, SPONSOR_FORMATS, airSeconds, hasRule, normalizeRule, parseMinutes, ruleText } from "../../../lib/studio/sponsorAir";
import { getImage } from "../../../lib/studio/graphics";
import { sponsorScaleRange } from "../../../lib/studio/graphics/drawSponsor";
import AirThumb from "../graphics/AirThumb";
import NoticeControls from "../graphics/NoticeControls";
import { previewOf } from "../graphics/previews";
import { teamColorsFor } from "../graphics/usePackageControl";
import { scorebugState, sponsorState } from "./quick";
import { Seg, Switch, Wide } from "./kit";

const lower = (s) => String(s || "").toLocaleLowerCase("tr-TR");
const NoMatch = () => <p className="sh-empty">Önce maç seç. Bu içerikler maçın bilgileriyle hazırlanır.</p>;
const matchG = (ctx) => (ctx.g?.matchId ? ctx.g : null);

/* ───────── Grafik ───────── */
const PLACES = [["scoreboard", "Üst çubuk"], ["scoreboardv2", "Üst liste"], ["bottomboard", "Alt orta"]];
function PackThumb({ g, p, kind }) {
  const t = useMemo(() => previewOf(g.baseSnapshot, p, kind, { teams: teamColorsFor(g, null) }), [g.baseSnapshot, p, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  return <AirThumb snapshot={t.snapshot} area={t.area} width={150} />;
}
export function GraphicsPanel({ ctx, openFull }) {
  const g = matchG(ctx);
  const pk = ctx.pkg;
  if (!g) return <NoMatch />;
  const sb = scorebugState(g);
  const n = g.subtitle?.blocks?.filter((b) => b.type !== "cat").length || 0;
  const place = PLACES.some(([k]) => k === g.scorebugVariant) ? g.scorebugVariant : "scoreboard";
  return (
    <>
      <Switch label="Skorbord" note={sb.on ? undefined : "Yayında görünmüyor"} on={sb.on} onChange={sb.toggle} />
      <Switch label="Altyazı" note={g.subtitle?.onAir ? `${n} haber ve istatistik dönüyor` : "Lig haberleri ve istatistikler"} on={g.subtitle?.onAir} onChange={(v) => g.setSubtitleOnAir(v)} />
      <h5>Skorbordun yeri</h5>
      <Seg label="Skorbordun yeri" value={g.scorebugVariant} onChange={(k) => g.setScorebugVariant(k)} options={PLACES} />
      <label className="sh-sel is-wide">Ekrandaki grafik<select value={g.scorebugVariant || "off"} onChange={(e) => g.setScorebugVariant(e.target.value)}>{(g.variants || []).map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}</select></label>
      {pk && (
        <>
          <h5>Grafik paketi</h5>
          <p className="sh-note">Skorbord, bildirimler, bantlar, maç ekranları ve LED birlikte değişir.</p>
          <div className="sh-packs" role="radiogroup" aria-label="Grafik paketi">
            {pk.list.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={pk.activeId === p.id} data-pkg={p.id} className={pk.activeId === p.id ? "is-on" : pk.pending?.id === p.id ? "is-wait" : ""} title={p.desc} onClick={() => pk.apply(p.id)}>
                <PackThumb g={g} p={p} kind={place} /><span>{p.name}</span>
              </button>
            ))}
          </div>
          <Wide onClick={() => openFull("ayar:paketler")}>Bütün ekranlarda gör ve düzenle</Wide>
        </>
      )}
      <h5>Gol ve kart bildirimleri</h5>
      <NoticeControls g={g} width={300} />
      <h5>Altyazı</h5>
      <Switch label="Altyazıda istatistik" note="Takım, oyuncu ve lig istatistikleri" on={g.look.tickerStats} onChange={(v) => g.setLook({ tickerStats: v })} />
      <Wide onClick={() => openFull("ayar:altyazi")}>Altyazı metinleri</Wide>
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
  const [player2, setPlayer2] = useState(null);
  const [group, setGroup] = useState("lig");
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
  const query = infoSceneQuery(type, { live, team: pickedTeam, player, player2 });
  const key = query && league?.scope ? JSON.stringify([query, league.scope]) : "";
  useEffect(() => {
    if (!key) return undefined;
    let dead = false;
    setRes({ key, payload: null, error: "", loading: true });
    const [Q, scope] = JSON.parse(key);
    fetchWebScene(request, Q.type, Q.opts, scope).then((r) => { if (!dead) setRes({ key, payload: r.payload, error: r.error || "", loading: false }); }).catch(() => { if (!dead) setRes({ key, payload: null, error: "Bilgi alınamadı.", loading: false }); });
    return () => { dead = true; };
  }, [key]);
  const card = useMemo(() => buildInfoCard(type, { data: league?.data, scene: key && res.key === key ? res.payload : null, live, team: pickedTeam, player }), [type, league?.data, key, res, live?.homeTeamId, live?.awayTeamId, live?.events, live?.score, live?.squads, pickedTeam, player]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { preloadImages(infoImages(card)); }, [card]);
  const snap = useMemo(() => (g && card ? { ...g.snapshot, variant: "off", visibility: null, fade: null, qr: null, goal: null, event: null, sponsorMedia: null, subtitle: { ...g.snapshot.subtitle, onAir: false }, interview: { ...g.snapshot.interview, onAir: false }, info: { card, corner: "tr", since: 1, until: 0 } } : null), [g?.snapshot, card]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!g || !live) return <NoMatch />;
  const waiting = def.need === "player" && (!player || (def.second && !player2));
  const box = card ? infoBox(card, 1920, 1080, "tr") : null;
  const onAir = g.info && (!g.info.until || g.info.until > Date.now());
  return (
    <>
      {onAir && <div className="sh-air"><span>Yayında<b>{g.info.card.title}</b></span><button type="button" className="sh-b" onClick={g.hideInfo}>Kaldır</button></div>}
      <div className="sh-tabs" role="tablist" aria-label="Kart grubu">
        {INFO_GROUPS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={group === k} className={group === k ? "is-on" : ""} onClick={() => { setGroup(k); setType(INFO_TYPES.find((t) => t.group === k).key); }}>{l}</button>)}
      </div>
      <div className="sh-kinds" role="radiogroup" aria-label="Kart türü">
        {INFO_TYPES.filter((t) => t.group === group).map((t) => <button key={t.key} type="button" role="radio" aria-checked={type === t.key} className={type === t.key ? "is-on" : ""} onClick={() => setType(t.key)}>{t.label}</button>)}
      </div>
      {def.need === "team" && <label className="sh-sel is-wide">Takım<select value={pickedTeam?.id || ""} onChange={(e) => setTeam(e.target.value)}>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
      {def.need === "player" && <PersonFind league={league} squads={live.squads} names={{ home: live.homeName, away: live.awayName }} value={player} onPick={setPlayer} />}
      {def.second && player && <><h5>İkinci oyuncu</h5><PersonFind league={league} squads={live.squads} names={{ home: live.homeName, away: live.awayName }} value={player2} onPick={setPlayer2} /></>}
      {!waiting && (card
        ? <div className="sh-prev"><AirThumb snapshot={snap} area={[box.x - 20, box.y - 16, box.w + 40, box.h + 36]} width={300} /></div>
        : <p className="sh-empty">{league.loading || res.loading ? "Bilgiler yükleniyor…" : league.error || res.error || (league.scope ? group === "mac" && !def.scene ? "Bu maçta gösterilecek bir şey henüz yok." : "Bu kart için sitede henüz bilgi yok." : "Maçın ligi belli değil. Maçı düzenleyip ligini seç.")}</p>)}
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
function SponsorThumb({ item, saved }) {
  const src = item.type === "image" ? saved?.[item.url]?.local || item.url : item.posterUrl;
  return <span className={`sh-spon__t is-${item.format}`}>{src ? <img src={src} alt="" /> : <Icon name={item.type === "video" ? "video" : "image"} size={18} />}</span>;
}
/** İçeriğin bu bilgisayardaki kopyası: tek satır durum. */
function SavedNote({ S, item }) {
  if (!S.canKeep || !S.keep) return null;
  const f = S.saved[item.url];
  if (f?.state === "ok") return <small className="sh-spon__s is-ok"><Icon name="check" size={13} />Bu bilgisayarda kayıtlı</small>;
  if (f?.state === "error") return <small className="sh-spon__s is-bad">Kaydedilemedi, sunucudan oynatılır.<button type="button" onClick={S.retry}>Yeniden dene</button></small>;
  return <small className="sh-spon__s">{f?.progress ? `Kaydediliyor, %${f.progress}` : "Kaydedilmeyi bekliyor"}</small>;
}
/** Boyut ve önizleme: yayına vermeden önce ekranda nasıl duracağı. */
function SizeEdit({ g, item }) {
  const S = g.sponsorAir;
  const src = item.type === "image" ? S.srcOf(item) : item.posterUrl;
  const size = S.sizeOf(item.key);
  const [dim, setDim] = useState(null);
  useEffect(() => {
    if (!src) return undefined;
    let t = null, n = 0;
    const look = () => { const im = getImage(src); if (im) setDim([im.naturalWidth || im.width, im.naturalHeight || im.height]); else if ((n += 1) < 60) t = setTimeout(look, 150); };
    look();
    return () => clearTimeout(t);
  }, [src]);
  const [lo, hi] = sponsorScaleRange(item.format, dim?.[0], dim?.[1]);
  const snap = useMemo(() => (dim ? { ...g.snapshot, fade: null, qr: null, info: null, goal: null, event: null, sponsorMedia: { id: "onizleme", format: item.format, type: "image", src, since: 1, until: 0, scale: size / 100 } } : null), [dim, g.baseSnapshot, item.format, src, size]); // eslint-disable-line react-hooks/exhaustive-deps
  const v = Math.min(hi, Math.max(lo, size));
  return (
    <div className="sh-size">
      {snap ? <div className="sh-prev"><AirThumb snapshot={snap} area={[0, 0, 1920, 1080]} width={320} /></div> : <p className="sh-note">{src ? "Önizleme hazırlanıyor…" : "Bu videonun önizlemesi yok. Boyutu yayındayken de değiştirebilirsin."}</p>}
      <div className="sh-size__r">
        <button type="button" className="sh-b is-sq" aria-label="Küçült" title="Küçült" disabled={v <= lo} onClick={() => S.setSize(item.key, Math.max(lo, v - 5))}>−</button>
        <input type="range" min={lo} max={hi} step={5} value={v} aria-label={`${item.sponsor}: boyut`} aria-valuetext={`yüzde ${v}`} onChange={(e) => S.setSize(item.key, Number(e.target.value))} />
        <button type="button" className="sh-b is-sq" aria-label="Büyüt" title="Büyüt" disabled={v >= hi} onClick={() => S.setSize(item.key, Math.min(hi, v + 5))}>+</button>
        <button type="button" className="sh-size__v" title="Önerilen boyuta dön" onClick={() => S.setSize(item.key, 100)}>%{v}</button>
      </div>
      {hi === 100 && <p className="sh-note">Bu görsel ekranın genişliğini zaten dolduruyor; yalnız küçültülebilir.</p>}
    </div>
  );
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
              <SponsorThumb item={i} saved={S.saved} />
              <span><b title={i.name || i.sponsor}>{i.sponsor}</b><small>{SPONSOR_FORMATS[i.format]}, {i.type === "video" && !i.durationSec ? "video süresince" : `${airSeconds(i)} sn`}</small></span>
              <button type="button" className={`sh-b ${on ? "is-live" : ""}`} onClick={() => (on ? S.hide() : S.show(i))}>{on ? (S.loading ? "Açılıyor" : "Kaldır") : "Yayına ver"}</button>
            </div>
            <SavedNote S={S} item={i} />
            <button type="button" className="sh-spon__r" aria-expanded={open === `b:${i.key}`} onClick={() => setOpen(open === `b:${i.key}` ? null : `b:${i.key}`)}><Icon name="sliders" size={14} />Boyut ve önizleme: %{S.sizeOf(i.key)}<Icon name={open === `b:${i.key}` ? "chevronUp" : "chevronDown"} size={14} /></button>
            {open === `b:${i.key}` && <SizeEdit g={g} item={i} />}
            <button type="button" className="sh-spon__r" aria-expanded={ex} onClick={() => setOpen(ex ? null : i.key)}><Icon name="clock" size={14} />{ruleText(S.rules[i.key])}<Icon name={ex ? "chevronUp" : "chevronDown"} size={14} /></button>
            {ex && <RuleEdit rule={S.rules[i.key]} onChange={(r) => S.setRule(i.key, r)} />}
          </div>
        );
      })}
      {!S.items.length && <p className="sh-empty">Bu maçta sponsor görseli ya da videosu yok. Web sitesinde Yönetim, Sponsorlar bölümünden yükleyip biçimini seçince burada görünür.</p>}
      {S.canKeep && S.items.length > 0 && <Switch label="Bu bilgisayara kaydet" note={S.keep ? "Bir kez iner, internet kesilse de oynar" : "Kapalı: her gösterimde sunucudan gelir"} on={S.keep} onChange={S.setKeep} />}
      {S.items.some((i) => i.type === "video") && <Switch label="Videonun sesi" note="Yayına videonun sesi de gider" on={S.sound} onChange={S.setSound} />}
      {old.list.length > 0 && (
        <>
          <h5>Logolar</h5>
          {old.list.map((s) => <Switch key={s.id} label={s.name} disabled={old.busy} on={old.cur?.id === s.id} onChange={(v) => (v ? old.show(s) : old.off())} />)}
        </>
      )}
      <div className="sh-row"><button type="button" className="sh-b" onClick={() => { g.desk.refresh(); if (S.keep) S.retry(); }}>Listeyi yenile</button><button type="button" className="sh-b" onClick={() => openFull("ayar:sponsor")}>Diğer ayarlar</button></div>
    </>
  );
}
