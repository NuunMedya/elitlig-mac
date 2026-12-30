// Yayın Stüdyosu · "Tekrar & Özet" sekmesi — ÖZET ÇIKAR bölümü.
//
//   Sol    özetin sırası (sürükle-bırak ya da ↑ ↓), her öğede açılar; varsayılan
//          bu maçın tüm golleri + "özete ekle" işaretli önemli anlar + [gol-klip] yayına
//          verilen / seçilen konumlar, AYNI açı ve giriş–çıkış bölümleriyle, kronolojik;
//          her öğe düzenlenebilir (açı, kırpma, bölüm sil, sıra, çıkar / ekle).
//   Orta   plan (giriş kartı · klipler · kapanış kartı, toplam süre), "Özeti
//          oluştur", gerçek zamanlı ilerleme, vazgeç.
//   Sağ    sonucun önizlemesi, "Maç sayfasına yükle"; sunucuda özet varsa
//          "Özeti sil" / "Yeniden oluştur" (onaylı — yanlışlık geri alınabilsin).
import React, { memo, useMemo, useRef } from "react";
import { Icon, MenuButton } from "../../components/ui";
import { mmss, moveItem } from "../../lib/studio/highlights";
import { PROGRAM_ANGLE, angleLabel, defaultAngles, metaFor, replayTitle } from "../../lib/studio/replays";
import HighlightPublish from "./HighlightPublish";
import UploadLog from "./modes/UploadLog";
import { CARD_LENGTHS } from "./settings/opsDefaults";
import { buildHighlight, highlightPlan, mineOf, useHlCards, useHlMusic, useHlSelection } from "./shortcuts/hlStore";

const PHASE = { preparing: "Klipler hazırlanıyor…", rendering: "Özet oluşturuluyor (gerçek zamanlı)…", finishing: "Dosya yazılıyor…", uploading: "Maç sayfasına yükleniyor…" };

function HighlightsPanel(props) {
  const a = props.api;
  const p = a ? {
    replays: a.replays?.replays || [], meta: a.replays?.meta || {}, sources: a.sources?.list || [], matchId: a.matchId, live: a.live,
    recordAngles: a.replays?.recordAngles || [PROGRAM_ANGLE], hl: a.hm.hl, imagesRef: a.imagesRef, ask: a.ask, toast: a.toast,
    stingerKind: a.cfg.between.kind === "cut" ? "stinger" : a.cfg.between.kind, onAir: a.airMode === "ozet", inModes: true,
    view: props.view || null, onControl: a.openControl ? () => a.openControl("ozetKontrol") : null,
  } : props;
  return <HighlightsInner {...p} />;
}

const sec1 = (v) => (v == null || v === "" ? "" : String(Math.round(Number(v) * 10) / 10));
const numOrNull = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Math.max(0, Number(v)));

// view: "order" (panel: yalnız özetin sırası, kompakt; başlıkta "Özeti oluştur" + Kontrol) ·
// "build" (Kontrol merkezi: plan, müzik, kartlar, oluştur, sonuç) · null (hepsi, eski düzen).
function HighlightsInner({ replays, meta, sources, matchId, live, recordAngles, hl, imagesRef, ask, toast, stingerKind = "stinger", onAir = false, inModes = false, view = null, onControl = null }) {
  const mine = useMemo(() => mineOf(replays, meta, matchId), [replays, meta, matchId]);
  // Seçim, kartlar ve müzik özet düğmeleriyle ortak (./shortcuts/hlStore).
  const { items, edited, edit, reset } = useHlSelection(matchId, mine, meta);
  const [cards, setCards] = useHlCards(null);
  const byId = useMemo(() => new Map(mine.map((r) => [r.id, r])), [mine]);
  const dragFrom = useRef(null);

  const finalScore = live.score;
  const plan = useMemo(() => highlightPlan({ items, mine, meta, live, cards }), [items, mine, meta, live.events, cards.intro, cards.outro]); // eslint-disable-line react-hooks/exhaustive-deps
  const notIn = mine.filter((r) => !items.some((i) => i.replayId === r.id));

  // Arka plan müziği (isteğe bağlı): kliplerde orijinal sesin altında kısılır.
  const [music, setMusic] = useHlMusic(null);
  const pickMusic = async () => {
    const r = await window.elitlig?.studio?.media?.pick?.({ kind: "audio" });
    const f = r?.files?.[0];
    if (f?.url) setMusic({ url: f.url, name: f.name || "Müzik" });
    else if (!window.elitlig?.studio?.media?.pick) toast("Müzik seçimi bu uygulama sürümünde yok.", { tone: "warn" });
  };
  const sameAudio = plan.segments.filter((x) => x.type === "clip" && x.audioUrl).length;

  const job = hl.job;
  const busy = ["preparing", "rendering", "finishing", "uploading"].includes(job.phase);
  const existing = hl.server.item;

  const build = async () => {
    if (!plan.clipCount) { toast("Özete klip ekle.", { tone: "warn" }); return; }
    if (job.file && job.phase !== "uploaded" && !(await ask({ title: "Yeniden oluştur", message: "Önizlemedeki özet atılıp yenisi oluşturulsun mu?", confirmLabel: "Yeniden oluştur" }))) return;
    await buildHighlight({ hl, plan, meta, live, imagesRef, stingerKind, music, ask, toast });
  };

  const upload = async () => {
    if (existing && !(await ask({ title: "Özeti değiştir", message: "Maç sayfasında zaten bir özet var. Yenisiyle değiştirilsin mi?", confirmLabel: "Değiştir", danger: true }))) return;
    const res = await hl.upload();
    if (res.ok) toast("Özet maç sayfasına yüklendi.", { tone: "success" });
    else if (res.error) toast(res.error, { tone: "error", timeout: 6000 });
  };
  const remove = async () => {
    if (!(await ask({ title: "Özeti sil", message: "Maç sayfasındaki özet silinsin mi? Bu bilgisayardaki tekrarlar kalır; istersen yeniden oluşturabilirsin.", confirmLabel: "Sil", danger: true }))) return;
    const res = await hl.remove();
    toast(res.ok ? "Özet silindi." : res.error || "Özet silinemedi.", { tone: res.ok ? "success" : "error" });
  };

  if (!matchId) return <p className="st-hint st-pad">Özet için üstten maç seç.</p>;

  const showOrder = view !== "build";
  const showBuild = view !== "order";
  const pct = Math.round((job.phase === "preparing" ? (job.total ? job.loaded / job.total : 0) : job.progress) * 100);
  return (
    <div className={`st-hl ${view ? `is-${view}` : ""}`}>
      {showOrder && (
      <section className="st-hl__order">
        <header className="st-dock-head">
          <h4>Özetin sırası <span className="muted">({items.length})</span></h4>
          <span className="st-top__spacer" />
          {edited && <button type="button" className="btn btn--xs" onClick={reset} title="Goller + özete eklenen anlar + yayına verilen konumlar">Varsayılana dön</button>}
          <MenuButton label="Tekrar ekle" icon="plus" text="Ekle" size={12} className="st-menu-sm"
            items={notIn.length ? notIn.map((r) => ({ label: replayTitle(r, metaFor(r, meta)), icon: r.kind === "goal" ? "ball" : "star", onClick: () => edit((l) => [...l, { replayId: r.id, angles: defaultAngles(r, recordAngles) }]) })) : [{ label: "Eklenecek tekrar yok", disabled: true, onClick: () => {} }]} />
          {view === "order" && onControl && <button type="button" className="btn btn--xs btn--soft" onClick={onControl} title="Özet kontrolü (Kontrol merkezi): plan, arka plan müziği, giriş / kapanış kartı, sonuç, yayına al, ses, katmanlar"><Icon name="sliders" size={11} /> Kontrol</button>}
          {view === "order" && (busy
            ? <button type="button" className="btn btn--xs st-hl__mini" onClick={job.phase !== "uploading" ? hl.cancel : undefined} title={`${PHASE[job.phase] || ""} · tık: vazgeç`}><span className="st-hl__minibar"><i style={{ width: `${pct}%` }} /></span>%{pct}</button>
            : <button type="button" className="btn btn--xs btn--primary" disabled={!plan.clipCount || !hl.available} onClick={build} title={`Özeti oluştur: ${plan.clipCount} klip · ≈ ${mmss(plan.durationMs)}`}><Icon name="sparkles" size={11} /> {job.file ? "Yeniden oluştur" : "Özeti oluştur"}</button>)}
        </header>
        {view !== "build" && <HighlightPublish hl={hl} matchId={matchId} ask={ask} toast={toast} busy={busy} />}
        {view === "order" && job.error && <p className="st-hint text-red">{job.error}</p>}
        <ol className="st-hl__list">
          {items.map((it, i) => {
            const r = byId.get(it.replayId);
            if (!r) return null;
            return (
              <li key={it.replayId} draggable onDragStart={() => { dragFrom.current = i; }} onDragOver={(e) => e.preventDefault()}
                onDrop={() => { if (dragFrom.current != null) edit((l) => moveItem(l, dragFrom.current, i)); dragFrom.current = null; }}>
                <span className="st-hl__grip"><Icon name="grip" size={13} /></span>
                <span className="st-hl__no">{i + 1}</span>
                <span className="st-hl__text"><strong>{replayTitle(r, metaFor(r, meta))}</strong>
                  <span className="st-row st-row--wrap">
                    {r.angles.filter((a) => a.url).map((a) => (
                      <button key={a.angle} type="button" className={`st-chip ${it.angles.includes(a.angle) ? "is-on" : ""}`}
                        onClick={() => edit((l) => l.map((x) => (x.replayId === r.id ? { replayId: x.replayId, trim: x.trim, angles: r.angles.map((y) => y.angle).filter((y) => (y === a.angle ? !x.angles.includes(y) : x.angles.includes(y))) } : x)))}>
                        {angleLabel(a, sources)}
                      </button>
                    ))}
                  </span>
                  {it.segments?.length ? (
                    <span className="st-row st-row--wrap st-hl__segs" title="Yayına verilen bölümler (açı · giriş–çıkış)">
                      {it.segments.map((sg, si) => (
                        <span key={`${sg.angle}-${si}`} className="st-chip is-on">
                          {angleLabel(sg.angle, sources)} {sec1(sg.inSec) || "0"}–{sg.outSec != null ? sec1(sg.outSec) : "son"} sn
                          <button type="button" className="icon-btn icon-btn--xs" title="Bölümü çıkar" onClick={() => edit((l) => l.map((x) => {
                            if (x.replayId !== r.id) return x;
                            const segs = x.segments.filter((_, k) => k !== si);
                            return segs.length ? { ...x, segments: segs, angles: [...new Set(segs.map((y) => y.angle))] } : { replayId: x.replayId, angles: x.angles };
                          }))}><Icon name="x" size={10} /></button>
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="st-row st-hl__trim" title="Klibi kırp (saniye; boş: tamamı)">
                      <small>Kırp</small>
                      <input type="number" min={0} step={0.5} className="input-xs" placeholder="baş" value={sec1(it.trim?.inSec)} aria-label="Başlangıç (sn)"
                        onChange={(e) => { const v = numOrNull(e.target.value); edit((l) => l.map((x) => (x.replayId === r.id ? { ...x, trim: { ...(x.trim || {}), inSec: v } } : x))); }} />
                      <input type="number" min={0} step={0.5} className="input-xs" placeholder="son" value={sec1(it.trim?.outSec)} aria-label="Bitiş (sn)"
                        onChange={(e) => { const v = numOrNull(e.target.value); edit((l) => l.map((x) => (x.replayId === r.id ? { ...x, trim: { ...(x.trim || {}), outSec: v } } : x))); }} />
                    </span>
                  )}
                </span>
                <button type="button" className="icon-btn icon-btn--xs" disabled={i === 0} onClick={() => edit((l) => moveItem(l, i, i - 1))} title="Yukarı"><Icon name="chevronUp" size={13} /></button>
                <button type="button" className="icon-btn icon-btn--xs" disabled={i === items.length - 1} onClick={() => edit((l) => moveItem(l, i, i + 1))} title="Aşağı"><Icon name="chevronDown" size={13} /></button>
                <button type="button" className="icon-btn icon-btn--xs" onClick={() => edit((l) => l.filter((x) => x.replayId !== r.id))} title="Özetten çıkar"><Icon name="x" size={13} /></button>
              </li>
            );
          })}
          {!items.length && <li className="st-hint">Özete girecek tekrar yok. Goller kendiliğinden girer; önemli anları ★ ile ekle.</li>}
        </ol>
      </section>
      )}

      {showBuild && (<>
      <section className="st-hl__build">
        {view === "build" && <HighlightPublish hl={hl} matchId={matchId} ask={ask} toast={toast} busy={busy} />}
        <h5 className="st-group">Plan</h5>
        <p className="st-hint">Sinematik giriş kartı (logo, armalar, son skor {finalScore.home}–{finalScore.away}, lig · saha · tarih) · {plan.clipCount} klip (kendi sesiyle) · kapanış kartı · aralarda logo geçişi. Klipte orta-alt büyük skorbord o anın skorunu gösterir.{inModes ? " Giriş kartı şu an önizlemede." : ""}</p>
        {sameAudio > 0 && <p className="st-hint">{sameAudio} kamera açısında ses, o anın program sesinden (yorum mikrofonu dahil) alınır.</p>}
        <div className="st-hl__music">
          <div className="st-row">
            <Icon name="music" size={13} /><strong>Arka plan müziği</strong>
            <span className="st-top__spacer" />
            {music.url
              ? <><small className="muted" title={music.name}>{music.name || "Müzik"}</small><button type="button" className="icon-btn icon-btn--xs" title="Müziği kaldır" disabled={busy} onClick={() => setMusic({ url: null, name: "" })}><Icon name="x" size={12} /></button></>
              : <button type="button" className="btn btn--xs" disabled={busy} onClick={pickMusic}><Icon name="folder" size={11} /> Müzik seç</button>}
          </div>
          {music.url && (
            <>
              <label className="st-row" title="Giriş / kapanış kartlarındaki müzik seviyesi"><small>Seviye</small><input type="range" min={-40} max={0} step={1} value={music.volumeDb} onChange={(e) => setMusic({ volumeDb: Number(e.target.value) })} /><small>{music.volumeDb} dB</small></label>
              <label className="st-row" title="Klip oynarken müzik bu kadar kısılır (orijinal ses öne çıkar)"><small>Kliplerde kıs</small><input type="range" min={-40} max={0} step={1} value={music.duckDb} onChange={(e) => setMusic({ duckDb: Number(e.target.value) })} /><small>{music.duckDb} dB</small></label>
            </>
          )}
          {!music.url && <small className="muted">İsteğe bağlı: kartlarda tam, kliplerde orijinal sesin altında kısık çalar.</small>}
        </div>
        <div className="st-hl__cards">
          {[["intro", "Giriş kartı"], ["outro", "Kapanış kartı"]].map(([k, l]) => (
            <label key={k} className="st-row"><small>{l}</small>
              <span className="st-seg">{CARD_LENGTHS.map((c) => <button key={c.key} type="button" disabled={busy} className={cards[k] === c.key ? "is-on" : ""} onClick={() => setCards({ [k]: c.key })}>{c.label}</button>)}</span>
            </label>
          ))}
        </div>
        <p className="st-hl__total">Toplam ≈ <strong>{mmss(plan.durationMs)}</strong> · 1920×1080 · 30 fps</p>
        {busy ? (
          <>
            <div className="st-progress"><i style={{ width: `${Math.round((job.phase === "preparing" ? (job.total ? job.loaded / job.total : 0) : job.progress) * 100)}%` }} /></div>
            <p className="st-hint">{PHASE[job.phase]} {job.phase === "rendering" ? `${mmss(job.elapsedMs)} / ${mmss(job.durationMs)}` : job.phase === "preparing" && job.total ? `${job.loaded}/${job.total}` : ""}</p>
            {job.phase !== "uploading" && <button type="button" className="btn btn--block" onClick={hl.cancel}><Icon name="x" size={13} /> Vazgeç</button>}
            {job.phase === "rendering" && <p className="st-hint">Özet gerçek zamanlı çizilir; bu sırada pencereyi kapatma.</p>}
          </>
        ) : (
          <button type="button" className="btn btn--primary btn--lg btn--block" disabled={!plan.clipCount || !hl.available} onClick={build}>
            <Icon name="sparkles" size={14} /> {job.file ? "Yeniden oluştur" : "Özeti oluştur"}
          </button>
        )}
        {!hl.available && <p className="st-hint">Özet oluşturma bu uygulama sürümünde yok.</p>}
        {job.error && <p className="st-hint text-red">{job.error}</p>}
      </section>

      <section className="st-hl__result">
        <h5 className="st-group">Sonuç</h5>
        {job.file ? (
          <>
            <video className="st-hl__video" src={job.file.url} controls preload="metadata" />
            <small className="muted">{mmss(job.file.durationMs)} · {job.file.sizeBytes ? `${(job.file.sizeBytes / 1048576).toFixed(1)} MB` : ""}</small>
            {inModes && <p className="st-hint">{onAir ? <><span className="md-chip is-live"><i /> YAYINDA</span> Özet programda kendi sesiyle oynuyor.</> : "Özet önizlemedeyse GEÇİŞ (Boşluk) ya da “Yayına al” onu yayına verir; değilse önce “Önizlemeye al”."}</p>}
            {job.phase === "uploaded"
              ? <p className="st-hint"><Icon name="check" size={12} /> Maç sayfasına yüklendi.</p>
              : <button type="button" className="btn btn--red btn--block" disabled={busy} onClick={upload}><Icon name="upload" size={13} /> Maç sayfasına yükle</button>}
          </>
        ) : <p className="st-hint">Oluşturulan özet burada önizlenir; beğenirsen maç sayfasına yükle.</p>}
        {existing && (
          <div className="st-hl__server">
            <span><Icon name="globe" size={12} /> Maç sayfasında özet var{existing.duration_ms ? ` · ${mmss(existing.duration_ms)}` : ""}{existing.created_at ? ` · ${new Date(existing.created_at).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : ""}</span>
            <span className="st-row">
              {existing.url && <button type="button" className="btn btn--xs" onClick={() => window.elitlig?.app?.openExternal?.(existing.url)}><Icon name="external" size={11} /> Aç</button>}
              <button type="button" className="btn btn--xs" disabled={busy} onClick={build}><Icon name="refresh" size={11} /> Yeniden oluştur</button>
              <button type="button" className="btn btn--xs btn--danger-ghost" disabled={busy} onClick={remove}><Icon name="trash" size={11} /> Özeti sil</button>
            </span>
          </div>
        )}
        <UploadLog />
      </section>
      </>)}
    </div>
  );
}

export default memo(HighlightsPanel);
