// Panorama · YAN PANELLER: her panelde o işin en sık kullanılanları; gerisi geniş panelde (openFull).
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../../components/ui";
import { normalizeEncoding } from "../../../../lib/studio/broadcast";
import { CARD_LOOKS } from "../../../../lib/studio/panorama/drawShow";
import { CARD_HEADS } from "../../../../lib/studio/panorama/themeSchema";
import { LIB_GROUPS, buildLibrary, cardMissing, searchLibrary } from "../../../../lib/studio/panorama/library";
import { airCard, makeCard, normalizeCard } from "../../../../lib/studio/panorama/model";
import { BUILTIN_BRANDS, THEMES } from "../../../../lib/studio/panorama/brands";
import { gfxId, toggleLower, toggleTitle } from "../../../../lib/studio/panorama/gfx";
import { mediaSceneId } from "../../../../lib/studio/panorama/mediaBin";
import { webSceneOf } from "../../../../lib/studio/panorama/webScenes";
import { samplesLevel, meterFraction } from "../../../../lib/studio/audio";
import { setOutMute, useOutMute } from "../../audio/outMute";
import { canvasLoop } from "../../perf/renderLoad";
import { LedSimple, SourcesSimple } from "../../shell/Panels";
import { Seg, Switch, Wide } from "../../shell/kit";
import { CardOptions } from "../CardEditor";
import { Thumb } from "../regi/ThemeStudio";
import { useRegi } from "../regi/RegiCtx";
import CardThumb from "./CardThumb";

const on = (o, id) => Boolean(o && !o.hideAt && (!id || o.id === id));

/* ───────── İçerik ───────── */
const Tiles = memo(function Tiles({ list, env, onPick }) {
  const pics = list.filter((x) => x.kind !== "web");
  const more = list.filter((x) => x.kind === "web");
  const cards = useMemo(() => new Map(pics.map((x) => [x.id, normalizeCard(makeCard(x.kind, { id: `ornek_${x.kind}`, sec: 600 }))])), [list]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {pics.length > 0 && <div className="sh-lib">{pics.map((x) => <button key={x.id} type="button" onClick={() => onPick(x)}><CardThumb card={cards.get(x.id)} {...env} /><span>{x.label}</span></button>)}</div>}
      {more.length > 0 && <>{pics.length > 0 && <h5>Siteden diğer istatistikler</h5>}<div className="sh-kinds">{more.map((x) => <button key={x.id} type="button" onClick={() => onPick(x)}>{x.label}</button>)}</div></>}
    </>
  );
});

function ContentPanel({ openFull }) {
  const R = useRegi();
  const [group, setGroup] = useState("mac");
  const [q, setQ] = useState("");
  const [card, setCard] = useState(null); // seçili taslak
  const { brand, tokens, ex } = R;
  const data = R.pd.data, scope = R.pano.scope;
  const env = useMemo(() => ({ brand, tokens, data, scope, ex }), [brand, tokens, data, scope, ex.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const lib = useMemo(() => buildLibrary(ex.catalog.scenes), [ex.catalog.scenes]);
  const list = useMemo(() => (q.trim() ? searchLibrary(lib, q) : lib.filter((x) => x.group === group)), [lib, q, group]);
  const pick = useCallback((x) => setCard(normalizeCard(makeCard(x.kind, x.scene ? { opts: { scene: x.scene } } : {}))), []);
  const { ensure } = ex;
  useEffect(() => { if (card) ensure(card); }, [card, ensure]);
  if (!data.scope?.league && !R.pd.loading && !data.standings?.rows?.length) {
    return <><p className="sh-empty">{R.pd.error || "Hangi ligin bilgileri gösterilsin? Önce ili ve ligi seç."}</p><Wide className="sh-b is-wide is-pri" onClick={() => openFull("veri")}>Lig seç</Wide></>;
  }
  if (!card) {
    return (
      <>
        <input className="sh-find" type="search" value={q} placeholder="İçerik ara: puan, gol, kart…" aria-label="İçerik ara" onChange={(e) => setQ(e.target.value)} />
        {!q.trim() && <div className="sh-tabs is-3" role="group" aria-label="İçerik bölümü">{LIB_GROUPS.map(([k, l]) => <button key={k} type="button" className={group === k ? "is-on" : ""} aria-pressed={group === k} onClick={() => setGroup(k)}>{l}</button>)}</div>}
        <Tiles list={list} env={env} onPick={pick} />
        {!list.length && <p className="sh-empty">Bu adla içerik bulunamadı.</p>}
      </>
    );
  }
  const item = lib.find((x) => (x.kind === "web" ? x.scene === card.opts.scene : x.kind === card.kind)) || { label: "İçerik" };
  const looks = CARD_LOOKS[card.kind];
  const missing = cardMissing(card, card.kind === "web" ? webSceneOf(card.opts.scene, ex.catalog.scenes) : null, scope);
  const live = R.card?.id === card.id;
  const inFlow = R.pano.playlist.items.some((c) => c.id === card.id);
  const set = (c) => setCard(normalizeCard(c));
  const air = () => R.setPlaylist((pl) => airCard(pl, card, Date.now()));
  const add = () => { R.setPlaylist((pl) => ({ ...pl, items: [...pl.items, { ...card }] })); R.toast(`${item.label} akışa eklendi.`, { tone: "success", timeout: 1800 }); setCard(null); };
  return (
    <div className="sh-draft">
      <header><button type="button" className="sh-b is-sq is-ghost" aria-label="Tüm içerikler" title="Tüm içerikler" onClick={() => setCard(null)}><Icon name="chevronLeft" size={18} /></button><b>{item.label}</b></header>
      <CardThumb card={card} {...env} width={340} />
      {looks && <><h5>Tasarım</h5><Seg label="Tasarım" value={card.opts.look || ""} onChange={(k) => set({ ...card, opts: { ...card.opts, look: k } })} options={looks} /></>}
      <div className="sh-fields"><CardOptions card={card} data={data} onChange={set} catalog={ex.catalog} scope={scope} onRefresh={() => ex.refresh(card)} /></div>
      <label className="sh-sel is-wide">Başlık biçimi<select value={card.style?.head || ""} onChange={(e) => set({ ...card, style: { ...card.style, head: e.target.value } })}><option value="">Temanınki</option>{CARD_HEADS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="sh-sel is-wide">Ekranda kalma (saniye)<input type="number" min={4} max={600} value={card.sec} onChange={(e) => set({ ...card, sec: e.target.value })} /></label>
      {missing && <p className="sh-note">{missing}</p>}
      <div className="sh-draft__go">
        <button type="button" className="sh-b is-live is-big" disabled={Boolean(missing)} onClick={air}>{live ? "Yayındakini güncelle" : "Yayına ver"}</button>
        {!inFlow && <button type="button" className="sh-b is-big" disabled={Boolean(missing)} onClick={add} title="Sırası gelince kendiliğinden gösterilir">Akışa ekle</button>}
      </div>
    </div>
  );
}

/* ───────── Yazılar ───────── */
function TextRow({ item, live, note, onToggle, onChange, onDelete }) {
  const [edit, setEdit] = useState(false);
  if (edit) {
    return (
      <div className="sh-guest is-edit">
        <input className="sh-find" value={item.title} maxLength={80} placeholder="Ad ya da başlık" aria-label="Ad ya da başlık" autoFocus onChange={(e) => onChange({ title: e.target.value })} />
        <input className="sh-find" value={item.subtitle} maxLength={120} placeholder="Alt satır" aria-label="Alt satır" onChange={(e) => onChange({ subtitle: e.target.value })} />
        <div className="sh-row"><button type="button" className="sh-b" onClick={onDelete}>Sil</button><button type="button" className="sh-b is-pri" onClick={() => setEdit(false)}>Tamam</button></div>
      </div>
    );
  }
  return (
    <div className="sh-guest">
      <button type="button" className="sh-guest__n" onClick={() => setEdit(true)} title="Yazıyı düzenle"><b>{item.title || "Yazısız"}</b><small>{note || item.subtitle || "Alt satır yok"}</small></button>
      <button type="button" className={`sh-b ${live ? "is-live" : ""}`} aria-pressed={live} onClick={onToggle}>{live ? "Kaldır" : "Göster"}</button>
    </div>
  );
}
function TextPanel({ openFull }) {
  const R = useRegi();
  const g = R.pano.gfx;
  const patch = (k, id, p) => R.setGfx((x) => ({ ...x, [k]: x[k].map((l) => (l.id === id ? { ...l, ...p } : l)) }));
  const drop = (k, id) => R.setGfx((x) => ({ ...x, [k]: x[k].filter((l) => l.id !== id), ...(k === "lowers" && x.lowerOn?.id === id ? { lowerOn: null } : {}), ...(k === "titles" && x.titleOn?.id === id ? { titleOn: null } : {}) }));
  const add = () => R.setGfx((x) => ({ ...x, lowers: [...x.lowers, { ...(x.lowers[0] || {}), id: gfxId("lt"), kind: "name", title: "Yeni kişi", subtitle: "Görevi", kicker: "", number: "", style: "", color: "", logo: "", sec: 0, key: "" }] }));
  return (
    <>
      <Switch label="Kayan bant" note={g.tickerOn ? "Sonuçlar ve haberler akıyor" : "Yayında görünmüyor"} on={g.tickerOn} onChange={(v) => R.setGfx((x) => ({ ...x, tickerOn: v }))} />
      <Switch label="Canlı rozeti" on={g.live} onChange={(v) => R.setGfx((x) => ({ ...x, live: v }))} />
      <h5>İsim ve bilgi bantları</h5>
      {g.lowers.map((l) => <TextRow key={l.id} item={l} live={on(g.lowerOn, l.id)} onToggle={() => R.setGfx((x) => toggleLower(x, l.id, Date.now()))} onChange={(p) => patch("lowers", l.id, p)} onDelete={() => drop("lowers", l.id)} />)}
      <Wide onClick={add}>Yeni bant</Wide>
      <h5>Tam ekran yazılar</h5>
      {g.titles.map((l) => <TextRow key={l.id} item={l} live={on(g.titleOn, l.id)} onToggle={() => R.setGfx((x) => toggleTitle(x, l.id, Date.now()))} onChange={(p) => patch("titles", l.id, p)} onDelete={() => drop("titles", l.id)} />)}
      <Wide onClick={() => openFull("grafikler")}>Biçim, süre ve bant metinleri</Wide>
    </>
  );
}

/* ───────── Görünüm ───────── */
/** Görünüm: maç yayınındaki dokuz grafik paketi + kullanıcının kendi görünümleri; eski temalar kapalı başlıkta. */
const PACKS = BUILTIN_BRANDS.filter((b) => b.theme.startsWith("pk_"));
const OLD = BUILTIN_BRANDS.filter((b) => !b.theme.startsWith("pk_"));
const hintOf = (b) => THEMES.find((t) => t.key === b.theme)?.hint || "";
function LookPanel({ openFull, ui }) {
  const R = useRegi();
  const cur = R.pano.brandId;
  const presets = R.presetData.list;
  const [old, setOld] = useState(() => OLD.some((b) => b.id === cur));
  const Gallery = ({ list, label }) => (
    <div className="sh-lib is-looks" role="radiogroup" aria-label={label}>
      {list.map((b) => <button key={b.id} type="button" role="radio" aria-checked={b.id === cur} title={hintOf(b)} className={b.id === cur ? "is-on" : ""} onClick={() => R.selectBrand(b.id)}><Thumb brand={b} /><span>{b.name.replace(" (paket)", "")}</span></button>)}
    </div>
  );
  const custom = () => openFull("tema");
  return (
    <>
      <p className="sh-lead">Bir görünüm seç; zemin, yazılar, kartlar ve bant birlikte değişir.</p>
      {R.brands.length > 0 && <><h5>Benim görünümlerim</h5>{Gallery({ list: R.brands, label: "Benim görünümlerim" })}<h5>Grafik paketleri</h5></>}
      {Gallery({ list: PACKS, label: "Grafik paketleri" })}
      <Wide onClick={custom}>Renkleri ve logoyu değiştir</Wide>
      {presets.length > 0 && <><h5>Kayıtlı programlar</h5><div className="sh-kinds">{presets.slice(0, 8).map((p) => <button key={p.id} type="button" className={p.id === R.pano.presetId ? "is-on" : ""} onClick={() => ui.loadPreset(p)}>{p.name}</button>)}</div></>}
      <details className="sh-more" open={old} onToggle={(e) => setOld(e.currentTarget.open)}><summary>Önceki temalar ({OLD.length})</summary>{old && Gallery({ list: OLD, label: "Önceki temalar" })}</details>
      <Wide onClick={() => openFull("hazir")}>Programları kaydet ve yönet</Wide>
    </>
  );
}

/* ───────── Medya ───────── */
function MediaSimple({ openFull }) {
  const R = useRegi();
  const M = R.pano.media;
  return (
    <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files || [])]; if (f.length) R.mediaOps.addFiles(f); }}>
      {!M.items.length && <p className="sh-empty">Görsel ya da videoyu buraya sürükle. Tam ekran ya da köşede küçük pencere olarak yayına verebilirsin.</p>}
      {M.items.map((it) => {
        const full = R.config.programSceneId === mediaSceneId(it.id);
        const corner = on(M.overlay, it.id);
        return (
          <div key={it.id} className={`sh-spon ${full || corner ? "is-on" : ""}`}>
            <div className="sh-spon__h"><span className="sh-spon__t">{it.thumb ? <img src={it.thumb} alt="" /> : <Icon name={it.kind === "video" ? "video" : "image"} size={18} />}</span><span style={{ minWidth: 0 }}><b title={it.name}>{it.name}</b><small>{full ? "Tam ekran yayında" : corner ? "Köşede yayında" : it.kind === "video" ? "Video" : "Görsel"}</small></span></div>
            <div className="sh-row" style={{ margin: 0, padding: "4px 9px 9px" }}>
              <button type="button" className="sh-b is-live" disabled={full} onClick={() => R.mediaOps.air(it.id)}>Tam ekran</button>
              <button type="button" className="sh-b" aria-pressed={corner} onClick={() => (corner ? R.mediaOps.hideOverlay() : R.mediaOps.overlay(it.id, {}))}>{corner ? "Köşeden kaldır" : "Köşede"}</button>
            </div>
          </div>
        );
      })}
      <Wide className="sh-b is-wide is-pri" onClick={R.mediaOps.pick}>Görsel ya da video ekle</Wide>
      <Wide onClick={() => openFull("medya")}>Adresten ekle ve ayrıntılar</Wide>
    </div>
  );
}

/* ───────── Ses ───────── */
function Meter({ mixer }) {
  const bar = useRef(null);
  const m = useRef(mixer);
  m.current = mixer;
  useEffect(() => {
    let buf = null;
    return canvasLoop("Panorama ses ölçeri", { fps: 12 }, () => {
      const node = m.current.masterAnalyser?.()?.L;
      let v = 0;
      if (node?.getFloatTimeDomainData) { if (!buf || buf.length !== node.fftSize) buf = new Float32Array(node.fftSize); node.getFloatTimeDomainData(buf); v = meterFraction(samplesLevel(buf).peakDb); }
      if (bar.current) bar.current.style.transform = `scaleX(${Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0})`;
    });
  }, []);
  return <div className="sh-ch__m"><i ref={bar} /></div>;
}
function AudioPanel({ openFull }) {
  const R = useRegi();
  const m = R.prefs.mic;
  const mute = useOutMute();
  const M = R.music;
  const setMic = (p) => R.setPrefs((x) => ({ mic: { ...x.mic, ...p } }));
  return (
    <>
      <div className="sh-ch is-master"><b>Yayının sesi</b><Meter mixer={R.mixer} /></div>
      <Switch label="Mikrofon" note={m.muted ? "Kapalı" : `Açık, seviye %${m.volume}`} on={!m.muted} onChange={(v) => setMic({ muted: !v })} />
      <label className="sh-sel is-wide">Mikrofon seviyesi<input type="range" min={0} max={150} value={m.volume} onChange={(e) => setMic({ volume: Number(e.target.value) })} /></label>
      <label className="sh-sel is-wide">Mikrofon<select value={m.deviceId || ""} onChange={(e) => setMic({ deviceId: e.target.value || null })}><option value="">Varsayılan</option>{(R.src.devices.audio || []).map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || "Mikrofon"}</option>)}</select></label>
      <hr />
      {M?.playing && M.setDuck && <Switch label="Müziği kıs" note="Konuşurken müziğin sesi yarıya iner" on={M.ducked} onChange={() => M.setDuck()} />}
      <Switch label="Hoparlörü kapat" note="Yayının sesi değişmez" on={mute.on} onChange={() => setOutMute("toggle")} />
      <div className="sh-row"><button type="button" className="sh-b" onClick={() => openFull("muzik")}>Müzik listesi</button><button type="button" className="sh-b" onClick={() => openFull("ses")}>Ses ayarları</button></div>
    </>
  );
}

/* ───────── Yayın ───────── */
const QUALITY = [["720p30", "720p, 30 kare"], ["1080p30", "1080p, 30 kare"], ["1080p60", "1080p, 60 kare"]];
function OnAirPanel({ ui }) {
  const R = useRegi();
  const p = R.prefs;
  const live = R.onAir;
  const quality = (v) => { const [r, f] = v === "720p30" ? ["720p", 30] : v === "1080p60" ? ["1080p", 60] : ["1080p", 30]; R.setPrefs({ encoding: normalizeEncoding({ resolution: r, fps: f, bitrateKbps: r === "720p" ? 3000 : f === 60 ? 6800 : 4500 }) }); };
  const field = (k, l, ph, secret) => <label className="sh-lbl">{l}<input className="sh-find" type={secret ? "password" : "text"} autoComplete="off" value={p[k]} disabled={live} placeholder={ph} onChange={(e) => R.setPrefs({ [k]: e.target.value })} /></label>;
  return (
    <>
      {live && <div className="sh-air"><span>{R.engine.mode === "rehearsal" ? "Prova sürüyor" : "Yayın sürüyor"}<b>{p.target === "youtube" ? "YouTube" : "Özel sunucu"}</b></span><button type="button" className="sh-b" onClick={ui.stop}>Bitir</button></div>}
      <Seg label="Nereye yayın yapılacak" value={p.target} onChange={(k) => !live && R.setPrefs({ target: k })} options={[["youtube", "YouTube"], ["rtmp", "Başka sunucu"]]} />
      {p.target === "youtube"
        ? <>{field("ytKey", "YouTube yayın anahtarı", "xxxx-xxxx-xxxx-xxxx", true)}<p className="sh-note">Anahtar YouTube Studio'da, Canlı yayın sayfasındadır.</p></>
        : <>{field("rtmpServer", "Sunucu adresi", "rtmp://sunucu/uygulama")}{field("rtmpKey", "Yayın anahtarı", "", true)}</>}
      <label className="sh-sel is-wide">Kalite<select value={`${p.encoding.resolution}${p.encoding.fps}`} disabled={live} onChange={(e) => quality(e.target.value)}>{QUALITY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <Switch label="Bilgisayara da kaydet" note={p.localRec.dir || "Videolar klasörüne"} on={p.localRec.enabled} disabled={live} onChange={(v) => R.setPrefs({ localRec: { ...p.localRec, enabled: v } })} />
      {p.localRec.enabled && !live && <Wide onClick={ui.chooseDir}>Kayıt klasörünü değiştir</Wide>}
      {!live && <Wide disabled={ui.busy} onClick={() => ui.startWith(null)}>Prova yap (yayınlanmaz, kaydedilir)</Wide>}
      {R.engine.status?.message && <p className="sh-note">{R.engine.status.message}</p>}
    </>
  );
}

function CameraPanel({ openFull }) {
  const R = useRegi();
  const ctx = { sourcesUi: { config: R.pano, runtimeRef: R.src.runtimeRef, lib: { onEditSource: (s) => R.setDialog({ initial: s }), onNewSource: () => R.setDialog({ initial: {} }) } } };
  return <SourcesSimple ctx={ctx} openFull={(k) => openFull(k === "sahne" ? "sahneler" : k)} />;
}
const LedPanel = ({ openFull }) => { const R = useRegi(); return <LedSimple ctx={{ led: R.led, g: null }} openFull={openFull} />; };

const BODIES = { p_icerik: ContentPanel, p_yazi: TextPanel, p_tema: LookPanel, p_medya: MediaSimple, p_kamera: CameraPanel, p_ses: AudioPanel, p_led: LedPanel, p_yayin: OnAirPanel };
export default function PanoPanelBody({ id, ui, openFull }) {
  const B = BODIES[id];
  return B ? <B ui={ui} openFull={openFull} /> : null;
}
