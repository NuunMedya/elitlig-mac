// Yeni düzen · YAN PANELLER: her panelde yalnız o işin en sık kullanılanları; gerisi "Tümünü aç"
// ile aynı panelin eski, tam hâlinde (Sheet). İş kuralı burada yoktur: hepsi Studio'nun railCtx'i.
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
import { scorebugState, sponsorState } from "./quick";
import { interviewClock } from "../scenes/useInterview";
import { useSecondNow } from "../perf/clock";

export function Switch({ label, note, on, onChange, disabled, title }) {
  return (
    <button type="button" role="switch" aria-checked={Boolean(on)} className={`sh-sw ${on ? "is-on" : ""}`} disabled={disabled} title={title} onClick={() => onChange(!on)}>
      <span>{label}{note && <small>{note}</small>}</span><i />
    </button>
  );
}
const Seg = ({ value, options, onChange, label }) => (
  <div className="sh-seg" role="group" aria-label={label}>{options.map(([k, l]) => <button key={k} type="button" className={value === k ? "is-on" : ""} aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}</div>
);
const Wide = ({ children, ...p }) => <button type="button" className="sh-b is-wide" {...p}>{children}</button>;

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
function AudioSimple({ ctx, openFull }) {
  const A = ctx.mixer;
  const M = ctx.music;
  if (!A?.settings) return <p className="sh-empty">Ses karıştırıcı hazır değil. Uygulamayı yeniden açmayı dene.</p>;
  return (
    <>
      {A.strips.map((s) => <Channel key={s.id} audio={A} strip={s} />)}
      <hr />
      {M?.playing && M.setDuck && <Switch label="Müziği kıs" note="Konuşurken müziğin sesi yarıya iner" on={M.ducked} onChange={() => M.setDuck()} />}
      <Switch label="Hoparlörü kapat" note="Yayının sesi değişmez" on={ctx.outMute.on} onChange={() => ctx.outMute.toggle()} />
      <Wide className={`sh-b is-wide ${A.killAll ? "is-live" : ""}`} onClick={() => A.setKillAll(!A.killAll)}>{A.killAll ? "Yayın sessiz: sesi aç" : "Yayındaki tüm sesleri kapat"}</Wide>
      <div className="sh-row"><button type="button" className="sh-b" onClick={() => openFull("muzikCalar")}>Müzik listesi</button><button type="button" className="sh-b" onClick={() => openFull("ses")}>Tüm ses ayarları</button></div>
    </>
  );
}

/* ───────── Grafik ───────── */
function GraphicsPanel({ ctx, openFull }) {
  const g = ctx.g?.matchId ? ctx.g : null;
  if (!g) return <p className="sh-empty">Yayın grafikleri maça bağlıdır. Önce maç seç.</p>;
  const sb = scorebugState(g);
  const sp = sponsorState(g);
  const cur = (g.variants || []).find((v) => v.key === g.scorebugVariant);
  return (
    <>
      <Switch label="Skorbord" note={sb.on ? cur?.label : "Yayında görünmüyor"} on={sb.on} onChange={sb.toggle} />
      <Switch label="Altyazı" note={`${g.subtitle?.lines?.length || 0} metin hazır`} on={g.subtitle?.onAir} onChange={(v) => g.setSubtitleOnAir(v)} />
      <Switch label="Röportaj bandı" on={g.interview?.onAir} onChange={(v) => g.setInterviewOnAir(v)} />
      <hr />
      <h5>Sponsor</h5>
      {sp.list.map((s) => <Switch key={s.id} label={s.name} disabled={sp.busy} on={sp.cur?.id === s.id} onChange={(v) => (v ? sp.show(s) : sp.off())} />)}
      {!sp.list.length && <p className="sh-empty">Bu maçta sponsor yok.</p>}
      <hr />
      <label className="sh-sel is-wide">Skorbord biçimi<select value={g.scorebugVariant || "off"} onChange={(e) => g.setScorebugVariant(e.target.value)}>{(g.variants || []).map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}</select></label>
      <div className="sh-row"><button type="button" className="sh-b" onClick={() => openFull("ayar:altyazi")}>Altyazıları düzenle</button><button type="button" className="sh-b" onClick={() => openFull("ayar:paketler")}>Renk ve görünüm</button></div>
    </>
  );
}

/* ───────── Kamera ───────── */
function SourcesSimple({ ctx, openFull }) {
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

/* ───────── Röportaj · LED · Yayın ───────── */
function RecClock({ since }) { useSecondNow(true); return interviewClock(Date.now() - since); }
function InterviewSimple({ ctx, openFull }) {
  const i = ctx.interview;
  const g = ctx.g?.matchId ? ctx.g : null;
  const people = (g?.interview?.people || []).map((p) => p?.name).filter(Boolean).join(", ");
  return (
    <>
      <Switch label="Konuk adı yayında" note={people || "Konuk seçilmedi"} disabled={!g} on={g?.interview?.onAir} onChange={(v) => g.setInterviewOnAir(v)} />
      <Wide onClick={() => openFull("roportaj")}>Konuğu seç</Wide>
      <hr />
      <Wide className={`sh-b is-wide ${i?.recording ? "is-live" : ""}`} disabled={i?.busy || (!i?.recording && (!i?.available || !ctx.live.onAir))} onClick={() => (i.recording ? i.stop() : i.start())}>{i?.recording ? <>Kaydı bitir <RecClock since={i.startedAt || Date.now()} /></> : "Röportajı kaydet"}</Wide>
      <p className="sh-note">{ctx.live.onAir ? "Bitince izleyip maç sayfasına yükleyebilirsin." : "Kayıt için yayın ya da prova açık olmalı."}</p>
    </>
  );
}
const LED_ROUTES = [["program", "Yayındaki"], ["preview", "Sıradaki"], ["off", "Siyah"]];
function LedSimple({ ctx, openFull }) {
  const L = ctx.led;
  const g = ctx.g?.matchId ? ctx.g : null;
  if (!L?.available) return <p className="sh-empty">LED ekranı bu bilgisayarda açılamıyor.</p>;
  const open = Boolean(L.status?.open);
  return (
    <>
      <Switch label="LED ekranı" note={open ? "Açık" : `${Math.max(0, (L.displays?.length || 1) - 1)} ek ekran bağlı`} on={open} onChange={() => (open ? L.close() : L.open())} />
      <Switch label="Yayını aynen göster" note="Tekrar ve VAR dahil" on={L.live} onChange={() => L.toggleLive()} />
      {open && !L.live && <><h5>Gösterilen ekran</h5><Seg label="LED'de gösterilen" value={L.prefs?.web ? "" : L.prefs?.route} onChange={(k) => { if (L.prefs?.web) L.setPref({ web: false }); L.setRoute({ route: k }); }} options={LED_ROUTES} /></>}
      {g?.setLedMode && <label className="sh-sel is-wide">Saha grafiği<select value={g.ledMode || ""} onChange={(e) => g.setLedMode(e.target.value)}>{(g.ledModes || []).map((m) => <option key={m.key} value={m.key}>{m.label.replace(/^LED\s+(.)/, (_, c) => c.toLocaleUpperCase("tr"))}</option>)}</select></label>}
      <Wide onClick={() => openFull("led")}>Ekran seçimi ve kayan yazı</Wide>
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

const BODIES = { maclar: MatchPanel, tekrar: ReplayPanel, ses: AudioSimple, grafik: GraphicsPanel, kaynak: SourcesSimple, roportaj: InterviewSimple, led: LedSimple, yayin: BroadcastSimple };
export default function PanelBody({ id, ctx, openFull }) {
  const B = BODIES[id];
  return B ? <B ctx={ctx} openFull={openFull} /> : null;
}
