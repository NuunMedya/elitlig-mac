// Yeni düzen · YAN PANELLER: her panelde yalnız o işin en sık kullanılanları; gerisi "Tümünü aç"
// ile aynı panelin eski, tam hâlinde (Sheet). İş kuralı burada yoktur: hepsi Studio'nun railCtx'i.
import { trackName } from "../music/musicModel";
import React, { useEffect, useRef, useState } from "react";
import { Icon } from "../../../components/ui";
import { dbText, dbToFader, faderToDb, meterFraction, samplesLevel } from "../../../lib/studio/audio";
import { angleLabel, anglesOf, metaFor, replayTitle } from "../../../lib/studio/replays";
import { eventToForm, rejiEventRows } from "../../../lib/studio/manage";
import { TIMELINE_CODES } from "../../../lib/studio/match";
import { SECONDARY_FPS } from "../../../lib/studio/renderBudget";
import { sourceKindLabel } from "../../../lib/studio/scenes";
import { canvasLoop } from "../perf/renderLoad";
import { BAD, STATUS_TEXT, SourceThumb } from "../SourcesPanel";
import { teamName, useMatchFlow } from "./Band";
import { Seg, Switch, Wide } from "./kit";
import { GraphicsPanel, InfoPanel, SponsorPanel } from "./AirPanels";
import { InterviewSimple } from "./InterviewPanel";

/* ───────── Maç ───────── */
const EV_ICON = { goal: "ball", yellow: null, red: null, SUBSTITUTION: "swap" };
function EventEditRow({ ctx, row, onDone }) {
  const [f, setF] = useState(() => eventToForm(row.ev, ctx.match.homeTeamId, ctx.match.awayTeamId));
  const [busy, setBusy] = useState(false);
  const squad = ctx.event.squads?.[f.side] || [];
  const sel = (k, l) => <label className="sh-sel">{l}<select value={f[k] || ""} onChange={(e) => setF({ ...f, [k]: e.target.value })}><option value="">Seçilmedi</option>{squad.map((p) => <option key={p.id} value={p.id}>{p.number} {p.name}</option>)}</select></label>;
  const act = async (fn) => { setBusy(true); try { if ((await fn()) !== false) onDone(); } catch (e) { ctx.toast(e?.message || "Olay güncellenemedi.", { tone: "error" }); } finally { setBusy(false); } };
  return (
    <div className="sh-evedit">
      <label className="sh-sel">Dakika<input type="number" min="0" max="200" value={f.minute} onChange={(e) => setF({ ...f, minute: e.target.value })} /></label>
      {f.code === "SUBSTITUTION" ? <>{sel("outId", "Çıkan")}{sel("inId", "Giren")}</> : sel("playerId", "Oyuncu")}
      <div className="sh-row">
        <button type="button" className="sh-b" disabled={busy} onClick={() => act(async () => { if (!(await ctx.ask({ title: "Olayı sil", message: `${row.label}${row.who ? `, ${row.who}` : ""} silinsin mi? Skor yeniden hesaplanır.`, confirmLabel: "Sil", danger: true }))) return false; await ctx.flow.remove(Number(row.ev.id)); return true; })}>Sil</button>
        <button type="button" className="sh-b is-pri" disabled={busy} onClick={() => act(() => ctx.flow.update(Number(row.ev.id), f))}>Kaydet</button>
      </div>
    </div>
  );
}
function MatchPanel({ ctx, openFull }) {
  const [edit, setEdit] = useState(null);
  const L = ctx.match;
  const flow = useMatchFlow(ctx);
  if (!L) return <><p className="sh-empty">Bugünün maçlarından birini seçince skor, kadro ve olaylar burada görünür.</p><Wide onClick={() => openFull("yonetimMaclar")}>Maç seç</Wide></>;
  const rows = rejiEventRows(L.events, { homeTeamId: L.homeTeamId, awayTeamId: L.awayTeamId, nameOf: L.nameOf, timelineCodes: TIMELINE_CODES });
  const steps = flow.list.filter((b) => b.enabled && b.key !== "pause");
  return (
    <>
      <div className="sh-tabs">
        <button type="button" onClick={() => openFull("yonetimKadro")}>Kadro</button>
        <button type="button" onClick={() => openFull("yonetimReji")}>Tüm olay türleri</button>
        <button type="button" onClick={() => openFull("yonetimMacsonu")}>Maç sonu</button>
      </div>
      {rows.map((r) => (
        <React.Fragment key={r.ev.id}>
          <div className="sh-ev">
            <b>{r.minute}'</b>
            <span>{r.tone === "yellow" || r.tone === "red" || /CARD/.test(r.ev.olay_kodu) ? <i className={`sh-card is-${/RED/.test(r.ev.olay_kodu) ? "red" : "yellow"}`} /> : <Icon name={EV_ICON[r.tone] || EV_ICON[r.ev.olay_kodu] || "activity"} size={15} />}</span>
            <div><strong>{r.who || r.label}</strong><small>{r.who ? `${r.label}, ` : ""}{teamName(ctx, r.side)}</small></div>
            <button type="button" className="sh-b is-sq is-ghost" onClick={() => setEdit(edit === r.ev.id ? null : r.ev.id)} aria-label={`${r.label} olayını düzenle`} aria-expanded={edit === r.ev.id}><Icon name="pencil" size={14} /></button>
          </div>
          {edit === r.ev.id && <EventEditRow ctx={ctx} row={r} onDone={() => setEdit(null)} />}
        </React.Fragment>
      ))}
      {!rows.length && <p className="sh-empty">Henüz olay yok. Goller ve kartlar skor bandından girilir.</p>}
      <hr />
      <h5>Saati düzelt</h5>
      <div className="sh-row is-clock">{[[-60, "−1 dk"], [-10, "−10 sn"], [10, "+10 sn"], [60, "+1 dk"]].map(([s, l]) => <button key={s} type="button" className="sh-b" onClick={() => L.nudgeClock(s * 1000).catch((e) => ctx.toast(e?.message || "Saat düzeltilemedi.", { tone: "error" }))}>{l}</button>)}</div>
      {steps.length > 0 && <div className="sh-row is-wrap">{steps.map((b) => <button key={b.key} type="button" className="sh-b" disabled={flow.busy} onClick={() => flow.run(b)}>{b.label}</button>)}</div>}
      <Wide onClick={() => openFull("yonetimMaclar")}>Başka maç aç</Wide>
    </>
  );
}

/* ───────── Tekrar ───────── */
function ReplayPanel({ ctx, openFull }) {
  const R = ctx.replay;
  const [kind, setKind] = useState("all");
  const [sel, setSel] = useState(null);
  const list = [...(R.list || [])].filter((r) => anglesOf(r).length && (kind === "all" || (kind === "goal") === (r.kind === "goal"))).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const cur = list.find((r) => r.id === sel) || list[0] || null;
  const picks = cur ? R.picks?.[cur.id] || [] : [];
  const angles = cur ? anglesOf(cur) : [];
  return (
    <>
      <Seg label="Tekrar türü" value={kind} onChange={setKind} options={[["all", "Hepsi"], ["goal", "Goller"], ["moment", "Anlar"]]} />
      {R.playing && <button type="button" className="sh-b is-live is-wide" onClick={() => R.stop()}>Tekrarı bitir, canlıya dön</button>}
      {!list.length && <p className="sh-empty">{ctx.live.onAir ? "Gol girince ya da “Önemli an”a basınca tekrar burada görünür." : "Tekrarlar yayın ya da prova açıkken kaydedilir."}</p>}
      {list.map((r) => {
        const on = r.id === cur?.id;
        const m = metaFor(r, R.meta);
        return (
          <div key={r.id} className={`sh-rp ${on ? "is-on" : ""}`}>
            <button type="button" className="sh-rp__h" aria-expanded={on} onClick={() => setSel(r.id)}>
              <Icon name={r.kind === "goal" ? "ball" : "star"} size={16} /><span><b>{replayTitle(r, { ...m, minute: null }).replace(/^\d+'\s*·?\s*/, "").replace(/^GOL( · )?/, (_, x) => (x ? "Gol, " : "Gol"))}</b><small>{m.minute != null ? `${m.minute}. dakika, ` : ""}{anglesOf(r).length} açı</small></span>
            </button>
            {on && (
              <>
                <div className="sh-angles" role="group" aria-label="Kamera açıları">
                  {angles.map((a) => <button key={a} type="button" disabled={!R.pick} className={picks.includes(a) ? "is-on" : ""} aria-pressed={picks.includes(a)} onClick={() => R.pick.toggle(r.id, a)}>{picks.length > 1 && picks.includes(a) && <em>{picks.indexOf(a) + 1}</em>}{angleLabel(a, R.sources)}</button>)}
                </div>
                <Seg label="Oynatma hızı" value={String(R.rate)} onChange={(v) => R.setRate(Number(v))} options={[["1", "Normal hız"], ["0.5", "Yarı hız"], ["0.25", "Çeyrek"]]} />
                <div className="sh-row"><button type="button" className="sh-b" onClick={() => R.send(r)}>Önizle</button><button type="button" className="sh-b is-live" onClick={() => R.send(r, { take: true })}>Yayına ver</button></div>
              </>
            )}
          </div>
        );
      })}
      <Wide onClick={() => openFull("tekrar")}>Kesme, yakınlaştırma ve yükleme</Wide>
    </>
  );
}

/* ───────── Ses ───────── */
function Channel({ audio, strip }) {
  const bar = useRef(null);
  const st = audio.settings.strips[strip.id] || {};
  const mic = strip.kind === "mic";
  const muted = mic ? audio.micMuted : Boolean(st.mute);
  const db = Number.isFinite(st.fader) ? st.fader : st.fader === null ? -Infinity : 0;
  const api = useRef(audio);
  api.current = audio;
  useEffect(() => {
    let buf = null;
    return canvasLoop("Yeni düzen ses ölçeri", { fps: SECONDARY_FPS.meter }, () => {
      const tap = api.current.analyser(strip.id)?.L;
      let v = 0;
      if (tap) { if (!buf || buf.length !== tap.fftSize) buf = new Float32Array(tap.fftSize); tap.getFloatTimeDomainData(buf); v = meterFraction(samplesLevel(buf).peakDb); }
      if (bar.current) bar.current.style.transform = `scaleX(${Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0})`;
    });
  }, [strip.id]);
  return (
    <div className={`sh-ch ${muted ? "is-off" : ""}`}>
      <button type="button" className="sh-ch__n" aria-pressed={!muted} onClick={() => (mic ? audio.toggleMic() : audio.toggleStripMute ? audio.toggleStripMute(strip.id) : audio.setStrip(strip.id, { mute: !st.mute }))} title={muted ? "Sesi aç" : "Sesi kapat"}><Icon name={muted ? (mic ? "micOff" : "volumeX") : mic ? "mic" : "volume"} size={16} /><span>{strip.label}</span></button>
      <div className="sh-ch__m"><i ref={bar} /><input type="range" min={0} max={1000} value={Math.round(dbToFader(db) * 1000)} aria-label={`${strip.label} seviyesi`} onChange={(e) => audio.setStrip(strip.id, { fader: Math.round(faderToDb(Number(e.target.value) / 1000) * 10) / 10 })} onDoubleClick={() => audio.setStrip(strip.id, { fader: 0 })} /></div>
      <small>{muted ? "Kapalı" : `${dbText(db, 0)} dB`.replace("dB dB", "dB")}</small>
    </div>
  );
}
/** Müzik çalar: önceki, çal / duraklat, sonraki, durdur ve şarkı seçimi. */
function Player({ M, openFull }) {
  const n = M.now;
  const on = M.playing && n.status !== "paused";
  if (!M.tracks.length) return <div className="sh-mus is-empty"><span>Müzik listesi boş.</span><button type="button" className="sh-b" onClick={() => openFull("muzikCalar")}>Şarkı ekle</button></div>;
  return (
    <div className="sh-mus" role="group" aria-label="Müzik çalar">
      <div className="sh-mus__ctl">
        <button type="button" className="sh-b is-sq" onClick={() => M.prev()} aria-label="Önceki şarkı" title="Önceki şarkı"><Icon name="skipBack" size={16} /></button>
        <button type="button" className={`sh-b is-sq is-play ${on ? "is-on" : ""}`} onClick={() => M.toggle()} aria-label={on ? "Müziği duraklat" : "Müziği çal"} title={on ? "Duraklat" : "Çal"}><Icon name={on ? "pause" : "play"} size={18} /></button>
        <button type="button" className="sh-b is-sq" onClick={() => M.next()} aria-label="Sonraki şarkı" title="Sonraki şarkı"><Icon name="skip" size={16} /></button>
        <span className="sh-mus__t"><b title={n.title}>{M.playing ? n.title : "Müzik çalmıyor"}</b><small>{M.playing ? (n.air ? "Yayına gidiyor" : "Yalnız hoparlörde") : `Listede ${M.playable.length} şarkı`}</small></span>
        {M.playing && <button type="button" className="sh-b is-sq is-ghost" onClick={() => M.stop()} aria-label="Müziği durdur" title="Durdur"><Icon name="stop" size={14} /></button>}
      </div>
      <label className="sh-sel is-wide">Şarkı<select value={n.entryId || ""} onChange={(e) => e.target.value && M.play(e.target.value)}><option value="">Şarkı seç</option>{M.playable.map((p) => <option key={p.track.id} value={p.track.id}>{trackName(p.track)}</option>)}</select></label>
    </div>
  );
}

function AudioSimple({ ctx, openFull }) {
  const A = ctx.mixer;
  const M = ctx.music;
  if (!A?.settings) return <p className="sh-empty">Ses karıştırıcı hazır değil. Uygulamayı yeniden açmayı dene.</p>;
  return (
    <>
      {A.strips.map((s) => <Channel key={s.id} audio={A} strip={s} />)}
      <hr />
      {M && <Player M={M} openFull={openFull} />}
      {M?.playing && M.setDuck && <Switch label="Müziği kıs" note="Konuşurken müziğin sesi yarıya iner" on={M.ducked} onChange={() => M.setDuck()} />}
      <Switch label="Hoparlörü kapat" note="Yayının sesi değişmez" on={ctx.outMute.on} onChange={() => ctx.outMute.toggle()} />
      <Wide className={`sh-b is-wide ${A.killAll ? "is-live" : ""}`} onClick={() => A.setKillAll(!A.killAll)}>{A.killAll ? "Yayın sessiz: sesi aç" : "Yayındaki tüm sesleri kapat"}</Wide>
      <div className="sh-row"><button type="button" className="sh-b" onClick={() => openFull("muzikCalar")}>Müzik listesi</button><button type="button" className="sh-b" onClick={() => openFull("ses")}>Tüm ses ayarları</button></div>
    </>
  );
}

/* ───────── Kamera ───────── */
export function SourcesSimple({ ctx, openFull }) {
  const { config, runtimeRef, lib } = ctx.sourcesUi;
  return (
    <>
      {config.sources.map((s) => {
        const rt = runtimeRef.current?.get(s.id);
        const bad = BAD.includes(rt?.status);
        return (
          <div key={s.id} className={`sh-src ${bad ? "is-bad" : ""}`}>
            <span className="sh-src__t"><SourceThumb source={s} runtimeRef={runtimeRef} width={160} /></span>
            <div><b title={s.name}>{s.name}</b><small>{bad ? rt?.message || STATUS_TEXT[rt.status] : rt?.label || sourceKindLabel(s.kind)}</small></div>
            {bad && lib.onReacquire && <button type="button" className="sh-b is-sq" onClick={() => lib.onReacquire(s.id)} title="Yeniden bağlan" aria-label={`${s.name}: yeniden bağlan`}><Icon name="refresh" size={15} /></button>}
            <button type="button" className="sh-b is-sq is-ghost" onClick={() => lib.onEditSource(s)} aria-label={`${s.name} ayarları`} title="Ayarlar"><Icon name="pencil" size={14} /></button>
          </div>
        );
      })}
      {!config.sources.length && <p className="sh-empty">Henüz görüntü kaynağı yok. Kameranı ekleyerek başla.</p>}
      <hr />
      <Wide className="sh-b is-wide is-pri" onClick={() => lib.onNewSource()}>Kamera ya da görsel ekle</Wide>
      <div className="sh-row"><button type="button" className="sh-b" onClick={() => openFull("sahne")}>Sahneleri düzenle</button><button type="button" className="sh-b" onClick={() => openFull("kaynaklar")}>Tüm kaynaklar</button></div>
    </>
  );
}

/* ───────── LED · Yayın ───────── */
const LED_ROUTES = [["program", "Yayındaki"], ["preview", "Sıradaki"], ["off", "Siyah"]];
export function LedSimple({ ctx, openFull }) {
  const L = ctx.led;
  const g = ctx.g?.matchId ? ctx.g : null;
  if (!L?.available) return <p className="sh-empty">LED ekranı bu bilgisayarda açılamıyor.</p>;
  const open = Boolean(L.status?.open);
  const cur = String((open ? L.status.displayId : L.prefs?.displayId) ?? "");
  // LED açıksa görüntü hemen o ekrana geçer; kapalıysa yalnız seçilir.
  const pickScreen = (d) => (open ? String(d.id) !== cur && L.openOn(d.id) : L.setPref({ displayId: d.id }));
  return (
    <>
      <h5>Hangi ekranda gösterilsin?</h5>
      <div className="sh-screens" role="radiogroup" aria-label="LED ekranı seçimi">
        {(L.displays || []).map((d) => {
          const on = String(d.id) === cur;
          const b = d.bounds || {};
          return (
            <button key={d.id} type="button" role="radio" aria-checked={on} className={on ? "is-on" : ""} onClick={() => pickScreen(d)}>
              <i style={{ aspectRatio: b.width && b.height ? `${b.width} / ${b.height}` : "16 / 9", maxHeight: 26 }} />
              <span><b>{d.label || `Ekran ${d.id}`}</b><small>{d.primary ? "Bu bilgisayarın ana ekranı" : b.width ? `${b.width} × ${b.height}` : "Ek ekran"}</small></span>
              {on && <em>{open ? "Gösteriliyor" : "Seçili"}</em>}
            </button>
          );
        })}
      </div>
      {(L.displays || []).length < 2 && <p className="sh-note">LED ekranını bilgisayara bağlayınca burada görünür.</p>}
      <Switch label="LED ekranı" note={open ? "Açık" : "Kapalı"} on={open} onChange={() => (open ? L.close() : L.open())} />
      <Switch label="Yayını aynen göster" note="Tekrar ve VAR dahil" on={L.live} onChange={() => L.toggleLive()} />
      {open && !L.live && <><h5>Gösterilen ekran</h5><Seg label="LED'de gösterilen" value={L.prefs?.web ? "" : L.prefs?.route} onChange={(k) => { if (L.prefs?.web) L.setPref({ web: false }); L.setRoute({ route: k }); }} options={LED_ROUTES} /></>}
      {g?.setLedMode && <label className="sh-sel is-wide">Saha grafiği<select value={g.ledMode || ""} onChange={(e) => g.setLedMode(e.target.value)}>{(g.ledModes || []).map((m) => <option key={m.key} value={m.key}>{m.label.replace(/^LED\s+(.)/, (_, c) => c.toLocaleUpperCase("tr"))}</option>)}</select></label>}
      <Wide onClick={() => openFull("led")}>Kayan yazı ve ayrıntılar</Wide>
    </>
  );
}
function BroadcastSimple({ ctx, openFull }) {
  const { yt, watchUrl, quality } = ctx.broadcastUi;
  const c = yt.config || {};
  const copy = async () => { try { await navigator.clipboard.writeText(watchUrl); ctx.toast("Yayın bağlantısı kopyalandı.", { tone: "success", timeout: 2000 }); } catch { ctx.toast("Bağlantı kopyalanamadı.", { tone: "error" }); } };
  return (
    <>
      <div className="sh-line"><span>YouTube<small>{c.channel?.title || (c.configured ? "Kanal bağlı" : "Giriş yapılmadı")}</small></span><button type="button" className="sh-b" onClick={() => ctx.openSettings("youtubeHesap")}>{c.configured ? "Hesap" : "Giriş yap"}</button></div>
      <div className="sh-line"><span>Kalite<small>{quality}</small></span><button type="button" className="sh-b" onClick={() => ctx.openSettings("yayin")}>Değiştir</button></div>
      <Switch label="Bilgisayara da kaydet" on={ctx.live.localRec.enabled} disabled={ctx.live.onAir} title={ctx.live.onAir ? "Yayın sürerken değiştirilemez" : undefined} onChange={(v) => ctx.live.localRec.set(v)} />
      <hr />
      {ctx.live.onAir && <Wide onClick={() => ctx.chapter.add()}>Bölüm ekle{ctx.chapter.count ? ` (${ctx.chapter.count} bölüm var)` : ""}</Wide>}
      <Wide disabled={!watchUrl} title={watchUrl ? undefined : "Yayın açılınca kullanılabilir"} onClick={copy}>Yayın bağlantısını kopyala</Wide>
      {!ctx.live.onAir && <Wide onClick={() => ctx.live.rehearsal()}>Prova yap</Wide>}
      <Wide onClick={() => openFull("yayin")}>Başka yere yayın ve tüm ayrıntılar</Wide>
    </>
  );
}

const BODIES = { maclar: MatchPanel, tekrar: ReplayPanel, ses: AudioSimple, grafik: GraphicsPanel, bilgi: InfoPanel, sponsor: SponsorPanel, kaynak: SourcesSimple, roportaj: InterviewSimple, led: LedSimple, yayin: BroadcastSimple };
export default function PanelBody({ id, ctx, openFull }) {
  const B = BODIES[id];
  return B ? <B ctx={ctx} openFull={openFull} /> : null;
}
