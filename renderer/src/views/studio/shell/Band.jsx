// Yeni düzen · SKOR BANDI: her takımın düğmeleri (düzenlemede seçilir; shell.b) kendi tarafında,
// ortada skor ve saat. Düğmeye basınca bandın üstünde tek adımlı küçük pencere açılır (FlowPop).
// Kayıt tek yoldan: ctx.flow.submit (Studio) → tekrar klibi, bölüm, gol müziği, "Geri al".
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/ui";
import { PHASE_LABEL } from "../../../lib/studio/match";
import { pitchState } from "../../../lib/studio/manage";
import { LiveClockText } from "../perf/clock";
import { flowButtons } from "../manage/rejiLogic";
import { addPending, needsPlayerError, pendingForm, resolvePending, usePendingGoals } from "../shortcuts/goalPending";
import { bandDef, moveBand, removeBand } from "./shellModel";
import { GOAL_KINDS, PENALTY_RESULTS, cardForm, filterPlayers, goalAsksAssist, goalEventSide, goalForms, penForm, penPlayerSide } from "../shortcuts/flowLogic";

export const teamName = (ctx, s) => (s === "home" ? ctx.event?.homeName || "Ev sahibi" : ctx.event?.awayName || "Deplasman");
const squad = (ctx, s) => ctx.event?.squads?.[s] || [];

/** Oyuncu ızgarası: forma numarası büyük, ilk 11 önce. Kalabalık kadroda arama çıkar. */
function Players({ list, value, onPick, busy, exclude, prefer }) {
  const [q, setQ] = useState("");
  const shown = filterPlayers(list, q, { exclude, prefer });
  if (!list.length) return <p className="sh-empty">Bu takımın kadrosu girilmemiş. Maç panelindeki “Kadro” bölümünden ekleyebilirsin.</p>;
  return (
    <>
      {list.length > 16 && <input className="sh-find" type="search" placeholder="Forma numarası ya da ad" value={q} onChange={(e) => setQ(e.target.value)} />}
      <div className="sh-players">
        {shown.map((p) => (
          <button key={p.id} type="button" disabled={busy} className={String(value) === String(p.id) ? "is-on" : ""} aria-pressed={String(value) === String(p.id)} onClick={() => onPick(String(p.id))}>
            <b>{p.number || "–"}</b><span>{p.name}</span>
          </button>
        ))}
        {!shown.length && <p className="sh-empty">Eşleşen oyuncu yok.</p>}
      </div>
    </>
  );
}

const PopSize = React.createContext(null);
function Pop({ side, title, onClose, children, footer }) {
  const maxHeight = React.useContext(PopSize);
  const ref = useRef(null);
  useEffect(() => {
    const key = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", key, true);
    ref.current?.focus({ preventScroll: true });
    return () => window.removeEventListener("keydown", key, true);
  }, [onClose]);
  return (
    <div ref={ref} tabIndex={-1} className={`sh-pop is-${side}`} role="dialog" aria-label={title} style={maxHeight ? { maxHeight } : undefined}>
      <header><h4>{title}</h4><button type="button" className="sh-b is-sq is-ghost" onClick={onClose} aria-label="Kapat"><Icon name="x" size={16} /></button></header>
      <div className="sh-pop__body">{children}</div>
      {footer && <footer>{footer}</footer>}
    </div>
  );
}

function useSave(ctx, onDone) {
  const [busy, setBusy] = useState(false);
  const save = async (forms, opts) => {
    setBusy(true);
    try { await ctx.flow.submit(forms, opts); onDone(); return true; } catch (e) { return e || false; } finally { setBusy(false); }
  };
  return [busy, save];
}

function GoalPop({ ctx, side, onClose }) {
  const [code, setCode] = useState("GOAL_RIGHT_FOOT");
  const [scorer, setScorer] = useState(null);
  const [assist, setAssist] = useState("");
  const clip = useRef(null);
  const done = useRef(false);
  // Tekrar, düğmeye basıldığı anda kaydedilir; vazgeçilirse gole bağlanmaz.
  useEffect(() => {
    clip.current = ctx.flow.begin(side) ?? null;
    return () => { if (!done.current) ctx.flow.cancel(clip.current, side); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [busy, save] = useSave(ctx, () => { done.current = true; onClose(); });
  const evSide = goalEventSide(side, code);
  const later = () => {
    addPending({ matchId: ctx.match?.match?.id ?? null, side, code, minute: ctx.match?.minute ?? null, period: ctx.match?.period ?? null, clipKey: clip.current });
    done.current = true;
    ctx.toast(`${teamName(ctx, side)} golü bekliyor. Golcüyü skor bandından seçince skor yazılır.`, { tone: "info", timeout: 6000 });
    onClose();
  };
  const submit = async () => {
    const r = await save(goalForms({ side, code, scorerId: scorer, assistId: assist || null, askAssist: true }), { clipKey: clip.current });
    if (r !== true && needsPlayerError(r)) later();
  };
  const own = code === "GOAL_OWN";
  return (
    <Pop side={side} title={own ? "Kendi kalesine kim attı?" : "Golü kim attı?"} onClose={onClose} footer={<>
      <label className="sh-sel">Nasıl <select value={code} onChange={(e) => { setCode(e.target.value); if (goalEventSide(side, e.target.value) !== evSide) { setScorer(null); setAssist(""); } }}>{GOAL_KINDS.map((k) => <option key={k.code} value={k.code}>{k.label}</option>)}</select></label>
      {goalAsksAssist(code) && <label className="sh-sel">Asist <select value={assist} onChange={(e) => setAssist(e.target.value)}><option value="">Yok</option>{squad(ctx, side).filter((p) => String(p.id) !== scorer).map((p) => <option key={p.id} value={p.id}>{p.number} {p.name}</option>)}</select></label>}
      <span className="sh-sp" />
      <button type="button" className="sh-b" disabled={busy} onClick={later}>Golcüyü sonra seç</button>
      <button type="button" className="sh-b is-pri" disabled={busy || !scorer} onClick={submit}>Golü kaydet</button>
    </>}>
      <Players list={squad(ctx, evSide)} value={scorer} busy={busy} onPick={(id) => { setScorer(id); if (assist === id) setAssist(""); }} />
    </Pop>
  );
}

function PendingPop({ ctx, pending, onClose }) {
  const [busy, save] = useSave(ctx, () => { resolvePending(pending.id); onClose(); });
  const evSide = goalEventSide(pending.side, pending.code);
  return (
    <Pop side={pending.side} title={`${pending.minute != null ? `${pending.minute}. dakikadaki ` : ""}golü kim attı?`} onClose={onClose}
      footer={<><span className="sh-sp" /><button type="button" className="sh-b" disabled={busy} onClick={() => { ctx.flow.cancel(pending.clipKey, pending.side); resolvePending(pending.id); onClose(); }}>Bu golü sil</button></>}>
      <Players list={squad(ctx, evSide)} busy={busy} onPick={(id) => save([pendingForm(pending, id, evSide)], { clipKey: pending.clipKey })} />
    </Pop>
  );
}

function CardPop({ ctx, side, onClose }) {
  const [color, setColor] = useState("yellow");
  const [busy, save] = useSave(ctx, onClose);
  const go = (playerId) => save([cardForm({ color, side, playerId, reason: "" })], {});
  return (
    <Pop side={side} title="Kart kime?" onClose={onClose} footer={<><span className="sh-note">Oyuncuya dokununca kaydedilir.</span><span className="sh-sp" /><button type="button" className="sh-b" disabled={busy} onClick={() => go("")}>Teknik ekibe</button></>}>
      <div className="sh-seg is-card" role="group" aria-label="Kart rengi">
        {[["yellow", "Sarı kart"], ["red", "Kırmızı kart"]].map(([k, l]) => <button key={k} type="button" className={color === k ? "is-on" : ""} aria-pressed={color === k} onClick={() => setColor(k)}><i className={`sh-card is-${k}`} />{l}</button>)}
      </div>
      <Players list={squad(ctx, side)} busy={busy} onPick={go} />
    </Pop>
  );
}

function SubPop({ ctx, side, onClose }) {
  const [out, setOut] = useState(null);
  const [busy, save] = useSave(ctx, onClose);
  const M = ctx.match;
  const list = squad(ctx, side);
  const pitch = useMemo(() => pitchState(list, M?.events || [], side === "away" ? M?.awayTeamId : M?.homeTeamId), [list, M?.events, M?.awayTeamId, M?.homeTeamId, side]);
  const outP = list.find((p) => String(p.id) === out);
  return (
    <Pop side={side} title={out ? `${outP?.name || "Oyuncu"} yerine kim giriyor?` : "Kim çıkıyor?"} onClose={onClose}
      footer={out ? <button type="button" className="sh-b" disabled={busy} onClick={() => setOut(null)}><Icon name="chevronLeft" size={14} /> Çıkanı değiştir</button> : null}>
      <Players key={out ? "in" : "out"} list={list} busy={busy} exclude={out ? [out] : []} prefer={out ? pitch.available : pitch.onPitch}
        onPick={(id) => (out ? save([{ side, code: "SUBSTITUTION", outId: out, inId: id, playerId: "" }], {}) : setOut(id))} />
    </Pop>
  );
}

function PenPop({ ctx, side, onClose }) {
  const [result, setResult] = useState("goal");
  const [busy, save] = useSave(ctx, onClose);
  const st = { side, result };
  const pick = (id) => {
    // Yalnız golde: tekrar klibi + gol müziği (kaçan penaltıda müzik çalmasın).
    const clipKey = result === "goal" ? ctx.flow.begin(side) ?? null : null;
    save([penForm({ ...st, playerId: id })], { clipKey });
  };
  const L = { goal: "Gol oldu", miss: "Kaçtı", saved: "Kaleci kurtardı" };
  return (
    <Pop side={side} title={result === "saved" ? "Penaltıyı kim kurtardı?" : "Penaltıyı kim kullandı?"} onClose={onClose} footer={<span className="sh-note">Oyuncuya dokununca kaydedilir.</span>}>
      <div className="sh-seg" role="group" aria-label="Penaltının sonucu">
        {PENALTY_RESULTS.map((r) => <button key={r.key} type="button" className={result === r.key ? "is-on" : ""} aria-pressed={result === r.key} onClick={() => setResult(r.key)}>{L[r.key] || r.label}</button>)}
      </div>
      <Players key={result} list={squad(ctx, penPlayerSide(st))} busy={busy} onPick={pick} />
    </Pop>
  );
}

/** Tek oyunculu olay (asist, kurtarış, faul…): oyuncuya dokununca kaydedilir. */
function EventPop({ ctx, side, def, onClose }) {
  const [busy, save] = useSave(ctx, onClose);
  const go = async (playerId) => {
    const r = await save([def.card ? cardForm({ color: def.card, side, playerId, reason: "" }) : { side, code: def.code, playerId, note: "" }], {});
    if (r !== true) ctx.toast(r?.message || `${def.label} kaydedilemedi.`, { tone: "error" });
  };
  return (
    <Pop side={side} title={def.ask} onClose={onClose} footer={<><span className="sh-note">Oyuncuya dokununca kaydedilir.</span>{def.card && <><span className="sh-sp" /><button type="button" className="sh-b" disabled={busy} onClick={() => go("")}>Teknik ekibe</button></>}</>}>
      <Players list={squad(ctx, side)} busy={busy} onPick={go} />
    </Pop>
  );
}

/** Maçın saati ve akışı (başlat, durdur, devre, bitir). Bitirme onay sorar. */
export function useMatchFlow(ctx) {
  const [busy, setBusy] = useState(false);
  const L = ctx.match;
  const list = L ? flowButtons(L.phase, { period: L.period, running: L.running }) : [];
  const run = async (b) => {
    if (!L || busy) return;
    if (b.finish && !(await ctx.ask({ title: "Maçı bitir", message: `Maç ${L.score?.home ?? 0} – ${L.score?.away ?? 0} bitsin mi? Skor tescil edilir.`, confirmLabel: "Maçı bitir", danger: true }))) return;
    setBusy(true);
    try { const m = await L.control(b.action); if (m) ctx.toast(m, { tone: "success", timeout: 2200 }); } catch (e) { ctx.toast(e?.message || "İşlem yapılamadı.", { tone: "error" }); } finally { setBusy(false); }
  };
  return { list, run, busy, next: list.find((b) => b.next && b.enabled) || null, pause: list.find((b) => b.key === "pause" && b.enabled) || null };
}

export function Middle({ ctx }) {
  const L = ctx.match;
  const f = useMatchFlow(ctx);
  // Saat işlerken tek düğme "Durdur"; dururken sıradaki doğal adım (sürdür, 2. yarı…).
  const b = f.pause || f.next;
  return (
    <div className="sh-mid">
      <div className="sh-score" aria-label={`Skor ${L.score?.home ?? 0} ${L.score?.away ?? 0}`}>{L.score?.home ?? 0}<i>–</i>{L.score?.away ?? 0}</div>
      <div className="sh-clock">
        <span><LiveClockText timer={L.timer} fallbackMs={L.clockMs || 0} /></span>
        <small>{PHASE_LABEL[L.phase]}</small>
        {b && <button type="button" disabled={f.busy} onClick={() => f.run(b)}>{b.label}</button>}
      </div>
    </div>
  );
}

const BandLabel = ({ d }) => <>{(d.key === "card" || d.card) && <i className={`sh-card ${d.card ? `is-${d.card}` : ""}`} />}<span>{d.label}</span></>;

/** Düzenleme kipi: düğmeler sürüklenir, çarpıyla kalkar. İki takımda aynıdır. */
function TeamEdit({ ctx, side, edit }) {
  const { sh, dnd, onAdd } = edit;
  const b = sh.shell.b;
  const key = (e, k) => {
    const i = b.indexOf(k);
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    const to = b[i + (side === "away" ? -step : step)];
    if (step && to) sh.update((s) => moveBand(s, k, to));
    else if (e.key === "Delete" || e.key === "Backspace") sh.update((s) => removeBand(s, k));
    else return;
    e.preventDefault();
  };
  return (
    <div className={`sh-team is-${side}`}>
      <h3><i />{teamName(ctx, side)}</h3>
      <div className="sh-acts">
        {b.map((k) => {
          const d = bandDef(k);
          return (
            <div key={k} data-drop={`band:${k}`} tabIndex={0} role="group" aria-label={`${d.label}: ok tuşlarıyla taşı, Delete ile kaldır`}
              className={`sh-act ${k === "goal" ? "is-goal" : ""} ${dnd.drag?.kind === "band" && dnd.drag.over === k ? "is-over" : ""} ${dnd.drag?.kind === "band" && dnd.drag.key === k ? "is-drag" : ""}`}
              onPointerDown={(e) => dnd.start(e, { kind: "band", key: k, label: d.label, icon: "grid" })} onKeyDown={(e) => key(e, k)}>
              <BandLabel d={d} />
              <button type="button" data-nodrag="1" className="sh-x" tabIndex={-1} aria-label={`${d.label}: skor bandından kaldır`} onClick={() => sh.update((s) => removeBand(s, k))}><Icon name="x" size={12} strokeWidth={3} /></button>
            </div>
          );
        })}
        {onAdd && <button type="button" className="sh-act is-add" onClick={onAdd} aria-label="Skor bandına düğme ekle"><Icon name="plus" size={16} /><span>Ekle</span></button>}
      </div>
    </div>
  );
}

function Team({ ctx, side, onFlow, pending, buttons }) {
  const live = Boolean(ctx.event?.live);
  const why = live ? undefined : "Önce maçı başlat";
  const mine = pending.filter((p) => p.side === side);
  return (
    <div className={`sh-team is-${side}`}>
      <h3><i />{teamName(ctx, side)}{mine.length > 0 && <button type="button" className="sh-wait" onClick={() => onFlow({ kind: "pending", pending: mine[0], side })}>{mine.length > 1 ? `${mine.length} golün golcüsünü seç` : "Golcüyü seç"}</button>}</h3>
      <div className="sh-acts">
        {buttons.map((k) => <button key={k} type="button" className={`sh-act ${k === "goal" ? "is-goal" : ""}`} disabled={!live} title={why} onClick={() => onFlow({ kind: k, side })}><BandLabel d={bandDef(k)} /></button>)}
      </div>
    </div>
  );
}

const POPS = { goal: GoalPop, card: CardPop, sub: SubPop, pen: PenPop };
export function FlowPop({ ctx, flow, onClose, maxHeight }) {
  const P = POPS[flow.kind];
  const def = P ? null : bandDef(flow.kind);
  return (
    <PopSize.Provider value={maxHeight}>
      {flow.kind === "pending" ? <PendingPop ctx={ctx} pending={flow.pending} onClose={onClose} /> : P ? <P ctx={ctx} side={flow.side} onClose={onClose} /> : def?.code ? <EventPop key={def.key} ctx={ctx} side={flow.side} def={def} onClose={onClose} /> : null}
    </PopSize.Provider>
  );
}

export default function Band({ ctx, onFlow, onPickMatch, buttons, edit = null }) {
  const all = usePendingGoals();
  const pending = all.filter((p) => p.matchId == null || Number(p.matchId) === Number(ctx.matchId));
  if (edit) {
    return (
      <div className="sh-band">
        <TeamEdit ctx={ctx} side="home" edit={edit} />
        <div className="sh-mid" inert=""><small>İki takımda<br />aynı düğmeler</small></div>
        <TeamEdit ctx={ctx} side="away" edit={edit} />
      </div>
    );
  }
  if (!ctx.match) {
    return (
      <div className="sh-band is-msg">
        <div><b>Maç seçilmedi</b><span>Skor, kadro ve olaylar için bugünün maçlarından birini seç.</span></div>
        <button type="button" className="sh-b is-pri" onClick={onPickMatch}>Maç seç</button>
      </div>
    );
  }
  return (
    <div className="sh-band">
      <Team ctx={ctx} side="home" onFlow={onFlow} pending={pending} buttons={buttons} />
      <Middle ctx={ctx} />
      <Team ctx={ctx} side="away" onFlow={onFlow} pending={pending} buttons={buttons} />
    </div>
  );
}

/** Devre arası / maç sonu: skor bandının yerinde o ana özgü işler. */
export function StageBand({ ctx, stage, openFull }) {
  const f = useMatchFlow(ctx);
  const goals = (ctx.replay?.list || []).filter((r) => r.kind === "goal" && r.angles?.length);
  const ready = (k) => ctx.ready.go(k);
  const half = stage === "dev";
  const mins = half ? ctx.ready.minutesOf("break") : null;
  const primary = half ? f.list.find((b) => b.key === "second" && b.enabled) : f.list.find((b) => b.finish && b.enabled);
  return (
    <div className="sh-band is-stage">
      {ctx.match && <Middle ctx={ctx} />}
      <div className="sh-stageacts">
        <button type="button" onClick={() => ready(half ? "break" : "end")}><Icon name={half ? "coffee" : "flag"} size={20} /><b>{half ? "Devre arası ekranı" : "Maç bitti ekranı"}</b><small>{ctx.studioMode ? "Sıradaki ekrana gelir" : "Yayına verilir"}</small></button>
        <button type="button" disabled={!goals.length} onClick={() => ctx.replay.playQueue([...goals].reverse())}><Icon name="ball" size={20} /><b>Golleri sırayla göster</b><small>{goals.length ? `${goals.length} gol` : "Henüz gol tekrarı yok"}</small></button>
        {half
          ? <div className="sh-count"><Icon name="clock" size={20} /><b>Geri sayım</b><span>{[5, 10, 15].map((m) => <button key={m} type="button" className={mins === m ? "is-on" : ""} aria-pressed={mins === m} onClick={() => ctx.ready.setMinutes("break", m)}>{m} dk</button>)}</span></div>
          : <button type="button" onClick={() => openFull("ozet")}><Icon name="sparkles" size={20} /><b>Özet hazırla</b><small>Goller ve önemli anlar</small></button>}
        {!half && <button type="button" onClick={() => openFull("yonetimMacsonu")}><Icon name="award" size={20} /><b>Maçın oyuncusu</b><small>Puanlar ve yayınlama</small></button>}
        {primary && <button type="button" className="is-next" disabled={f.busy} onClick={() => f.run(primary)}><Icon name={primary.icon} size={20} /><b>{half ? "2. yarıyı başlat" : "Maçı bitir"}</b><small>{half ? "Saat işlemeye başlar" : "Skor tescil edilir"}</small></button>}
      </div>
    </div>
  );
}
