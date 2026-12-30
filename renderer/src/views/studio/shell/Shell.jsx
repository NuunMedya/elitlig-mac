// Yayın Stüdyosu · YENİ DÜZEN (2.38): üst çubuk · ekranlar + "Yayına al" · sahneler · skor bandı ·
// hızlı düğmeler · sağ simgeler ve yan paneller. Durum ve eylemler Studio.jsx'ten gelir (ui.ctx =
// railCtx); bu dosya yalnız yerleşimdir. Eski düzen Studio.jsx'te aynen durur (Ayarlar › Ekran düzeni).
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon, MenuButton } from "../../../components/ui";
import logo from "../../../assets/elitlig-beyaz.png";
import { durationText } from "./time";
import { useSecondNow } from "../perf/clock";
import { useMacros } from "../shortcuts/macros";
import { Tile } from "../Multiview";
import Band, { FlowPop, StageBand, useMatchFlow } from "./Band";
import { Drawer, EditBar, PanelEditButtons, BandPicker, QuickPicker, Zone, dropPanel, useDrag } from "./Edit";
import PanelBody from "./Panels";
import Prep from "./Prep";
import Search from "./Search";
import { quickView } from "./quick";
import QuickMenu from "./QuickMenu";
import { MAX_BAND, PANELS, STAGES, moveQuick, panelDef, panelForSection, putPanel, quickRows, removePanel, removeQuick, sideOf, stageFor, stageHeight } from "./shellModel";

function Elapsed({ since }) { useSecondNow(true); return <span className="sh-num">{durationText(Date.now() - (since || Date.now()))}</span>; }

/* ───────── üst çubuk ───────── */
function TopBar({ ui, sh, stage, setStage, onSearch }) {
  const { ctx, health, onAir, busy } = ui;
  return (
    <header className="sh-top">
      <div className="sh-brand"><img src={logo} alt="Elitlig" /><strong>Stüdyo</strong><MenuButton label="Stüdyo menüsü" icon="chevronDown" align="start" size={16} items={ui.menu} /></div>
      <nav className="sh-phases" aria-label="Yayının aşaması">
        {STAGES.map(([k, l]) => <button key={k} type="button" className={stage === k ? "is-on" : ""} aria-current={stage === k ? "step" : undefined} onClick={() => setStage(k)}>{l}</button>)}
      </nav>
      <div className="sh-health">{health}</div>
      <span className="sh-sp" />
      <button type="button" className="sh-b is-ghost" onClick={onSearch} title="Ara (Ctrl / ⌘ + F)"><Icon name="search" size={17} /><span>Ara</span></button>
      <button type="button" className="sh-b is-ghost" onClick={() => sh.setEditing(true)} title="Ekranı düzenle"><Icon name="layout" size={17} /><span>Düzenle</span></button>
      <button type="button" className="sh-b is-ghost" onClick={() => ctx.openSettings()} title="Ayarlar"><Icon name="sliders" size={17} /><span>Ayarlar</span></button>
      {onAir
        ? <button type="button" className={`sh-b ${ctx.live.mode === "rehearsal" ? "is-pri" : "is-live"} sh-go`} disabled={busy} onClick={ui.onStart} title={ctx.live.mode === "rehearsal" ? "Provayı bitir" : "Yayını kapat"}>{ctx.live.mode === "rehearsal" ? "Provadasın" : "Yayındasın"} <Elapsed since={ctx.live.since} /></button>
        : <button type="button" className="sh-b is-live sh-go" disabled={busy} onClick={ui.onStart}>Yayını başlat</button>}
    </header>
  );
}

/* ───────── ekranlar ───────── */
const TRANS = [["fade", "Yumuşak"], ["cut", "Kes"], ["paket", "Logo"]];
function Take({ ui }) {
  const T = ui.ctx.transition;
  const kbd = ui.ctx.hints && ui.takeKey;
  const known = TRANS.some(([k]) => k === T.kind.key);
  return (
    <>
      <button type="button" className="sh-take" disabled={!T.canTake} onClick={T.take}>Yayına al{kbd && <kbd>{kbd}</kbd>}</button>
      <div className="sh-trans" role="group" aria-label="Geçiş">
        {TRANS.map(([k, l]) => <button key={k} type="button" className={T.kind.key === k ? "is-on" : ""} aria-pressed={T.kind.key === k} onClick={() => T.onKind(k)}>{l}</button>)}
        <button type="button" className={known ? "is-more" : "is-on"} title={known ? "Diğer geçişler" : `Seçili geçiş: ${T.kind.label}`} aria-label={known ? "Diğer geçişler" : `Seçili geçiş: ${T.kind.label}`} onClick={() => ui.ctx.openSettings("gecis")}>{known ? <Icon name="more" size={15} /> : T.kind.label.split(" ")[0]}</button>
      </div>
    </>
  );
}

function Scenes({ ui }) {
  return (
    <section className="sh-scenes" aria-label="Sahneler">
      {ui.tiles.map((t) => <Tile key={t.id} {...ui.tileProps(t)} />)}
      <button type="button" className="sh-newscene" onClick={(e) => ui.onAddScene(e)}><span><Icon name="plus" size={20} /></span>Yeni sahne</button>
    </section>
  );
}

/* ───────── hızlı düğmeler ───────── */
function Quick({ ui, sh, dnd, onAdd, rows }) {
  useMacros();
  const { shell, editing, update } = sh;
  const matchFlow = useMatchFlow(ui.ctx);
  const qctx = { ...ui.ctx, matchFlow };
  const list = shell.q.map((k) => [k, quickView(k, qctx)]).filter(([, v]) => v || editing);
  const n = list.length + (editing ? 1 : 0);
  if (!n) return null;
  const key = (e, k) => {
    const i = shell.q.indexOf(k);
    if (e.key === "ArrowLeft" && i > 0) update((s) => moveQuick(s, k, s.q[i - 1]));
    else if (e.key === "ArrowRight" && i < shell.q.length - 1) update((s) => moveQuick(s, k, s.q[i + 1]));
    else if (e.key === "Delete" || e.key === "Backspace") update((s) => removeQuick(s, k));
    else return;
    e.preventDefault();
  };
  return (
    <section className="sh-quick" aria-label="Hızlı düğmeler" style={{ gridTemplateColumns: `repeat(${Math.ceil(n / rows)}, minmax(0, 1fr))`, minHeight: rows * 52 - 6 }}>
      {list.map(([k, view]) => {
        const v = view || { label: "Silinmiş", icon: "ban" };
        if (editing) {
          return (
            <div key={k} data-drop={`quick:${k}`} tabIndex={0} role="group" aria-label={`${v.label}: ok tuşlarıyla taşı, Delete ile kaldır`} className={`sh-q ${dnd.drag?.kind === "quick" && dnd.drag.over === k ? "is-over" : ""} ${dnd.drag?.key === k ? "is-drag" : ""}`}
              onPointerDown={(e) => dnd.start(e, { kind: "quick", key: k, label: v.label, icon: v.icon })} onKeyDown={(e) => key(e, k)}>
              <span className="sh-q__h"><Icon name={v.icon} size={18} /></span><span>{v.label}</span>
              <button type="button" data-nodrag="1" className="sh-x" tabIndex={-1} aria-label={`${v.label}: kaldır`} onClick={() => update((s) => removeQuick(s, k))}><Icon name="x" size={12} strokeWidth={3} /></button>
            </div>
          );
        }
        if (v.menu) return <QuickMenu key={k} view={v} hints={ui.ctx.hints} />;
        return (
          <button key={k} type="button" disabled={Boolean(v.off)} title={v.off || undefined} aria-pressed={v.on == null ? undefined : Boolean(v.on)} className={`sh-q ${v.warn ? "is-warn" : v.on ? "is-on" : ""}`} onClick={v.run}>
            <span className="sh-q__h"><Icon name={v.icon} size={18} />{v.kbd && ui.ctx.hints && <kbd>{v.kbd}</kbd>}</span><span>{v.label}</span>
          </button>
        );
      })}
      {editing && <button type="button" className="sh-q is-add" onClick={onAdd}><Icon name="plus" size={18} /><span>Düğme ekle</span></button>}
    </section>
  );
}

/* ───────── yan paneller ───────── */
function Panel({ id, ui, sh, side, dnd, peek, openFull }) {
  const p = panelDef(id);
  const E = sh.editing;
  return (
    <section className={`sh-panel ${dnd.drag?.key === id ? "is-drag" : ""}`} aria-label={p.label}>
      <header onPointerDown={E ? (e) => dnd.start(e, { kind: "panel", key: id, label: p.label, icon: p.icon }) : undefined}>
        <Icon name={p.icon} size={18} />{p.label}<span className="sh-sp" />
        {E ? <PanelEditButtons id={id} side={side} sh={sh} /> : <>
          {peek && !side && <button type="button" className="sh-b is-ghost" onClick={() => { sh.update((s) => putPanel(s, id, "R")); sh.setPeek(null); }} title="Panel hep açık kalsın"><Icon name="pin" size={15} />Sabitle</button>}
          <button type="button" className="sh-b is-sq is-ghost" title={peek ? "Kapat" : "Ekrandan kaldır"} aria-label={`${p.label}: ${peek ? "kapat" : "ekrandan kaldır"}`} onClick={() => (peek ? sh.setPeek(null) : sh.update((s) => removePanel(s, id)))}><Icon name="x" size={16} /></button>
        </>}
      </header>
      <div className="sh-panel__bd" inert={E ? "" : undefined}><PanelBody id={id} ctx={ui.ctx} openFull={openFull} /></div>
    </section>
  );
}

function Sheet({ ui, section, onSection, onClose }) {
  const cur = ui.sections.find((s) => s.key === section);
  const p = panelForSection(section);
  const tabs = p ? ui.sections.filter((s) => panelDef(p).full.includes(s.key)) : [];
  if (!cur) return null;
  return (
    <section className="sh-sheet" role="dialog" aria-label={cur.label}>
      <header><Icon name={cur.icon || "sliders"} size={18} /><h2>{p ? panelDef(p).label : cur.label}</h2><span className="sh-sp" /><button type="button" className="sh-b" onClick={onClose}>Kapat</button></header>
      {tabs.length > 1 && <nav>{tabs.map((s) => <button key={s.key} type="button" className={s.key === section ? "is-on" : ""} aria-pressed={s.key === section} onClick={() => onSection(s.key)}>{s.label}</button>)}</nav>}
      <div className="sh-sheet__bd" key={section}>{cur.render()}</div>
    </section>
  );
}

function Rail({ sh, peek, sheetPanel, onPanel, badges }) {
  return (
    <nav className="sh-rail" aria-label="Paneller">
      {PANELS.map((p) => {
        const on = sheetPanel ? sheetPanel === p.key : sh.shell.L.includes(p.key) || (peek ? peek === p.key : sh.shell.R.includes(p.key));
        return <button key={p.key} type="button" className={on ? "is-on" : ""} aria-pressed={on} title={p.hint} onClick={() => onPanel(p.key)}><Icon name={p.icon} size={21} />{p.label}{badges[p.key] && <i aria-label={badges[p.key]} title={badges[p.key]} />}</button>;
      })}
    </nav>
  );
}

/* ───────── kabuk ───────── */
// Fareyle basılan düğmede odak kalmasın: sonraki Boşluk o düğmeyi değil "Yayına al"ı çalıştırır.
// Klavyeyle (Tab) gezinen için odak yerinde kalır (detail 0).
const releaseFocus = (e) => {
  const b = e.detail > 0 ? e.target.closest?.("button") : null;
  if (b && !b.closest(".sh-sheet, .sh-pop, .sh-modal")) b.blur();
};
export default function Shell({ ui, sh }) {
  const { ctx, focus } = ui;
  const { shell, editing } = sh;
  const auto = stageFor({ phase: ctx.match?.phase, onAir: ui.onAir });
  const [stage, setStage] = useState(auto);
  // Maç ilerledikçe aşama kendiliğinden değişir; elle seçim bir sonraki değişime kadar kalır.
  useEffect(() => { setStage(auto); }, [auto]);
  const [flow, setFlow] = useState(null);
  const closeFlow = useCallback(() => setFlow(null), []);
  const [search, setSearch] = useState(false);
  const [picker, setPicker] = useState(null); // "quick" | "band"
  const closePicker = useCallback(() => setPicker(null), []);
  const dnd = useDrag(dropPanel(sh));

  const showMatch = editing || stage !== "haz";
  sh.colsHidden.current = !showMatch;
  // Klavye (G H / G A) ve eski düğmeler golü buradan açar.
  ui.goalRef.current = (side) => {
    if (ctx.event?.live !== true) { ctx.toast("Gol girmek için önce maçı başlat.", { tone: "warn" }); return; }
    setFlow({ kind: "goal", side, id: Date.now() });
  };
  useEffect(() => { if (editing) { setFlow(null); ui.onSection(null); } }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setFlow(null); }, [ctx.matchId]);
  useEffect(() => {
    const k = (e) => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") { e.preventDefault(); setSearch(true); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  useEffect(() => {
    if (!editing) return undefined;
    const k = (e) => { if (e.key === "Escape" && !document.querySelector(".sh-modal, .sh-ghost, .modal-backdrop")) sh.setEditing(false); else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); sh.undo(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [editing, sh]);

  // Orta sütun ölçüsü: ekranlar hiçbir şeyi ekrandan taşırmadan olabildiğince büyük.
  const [box, setBox] = useState({ w: 0, h: 0 });
  const ro = useRef(null);
  const centerRef = useCallback((el) => {
    ro.current?.disconnect();
    ro.current = null;
    if (!el) return;
    const m = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    m();
    ro.current = new ResizeObserver(m);
    ro.current.observe(el);
  }, []);
  useLayoutEffect(() => () => ro.current?.disconnect(), []);
  const pv = shell.pv || focus; // tekrar / VAR düzenlenirken "Sıradaki" hep açılır
  const showBand = shell.band || stage === "dev" || stage === "son";
  const qn = shell.q.length + (editing ? 1 : 0);
  const fit = (rows) => stageHeight({ ...box, pv, focus, band: showBand, quickRows: qn ? rows : 0, edit: editing });
  // İki sıra yalnız ekranları en çok az küçültüyorsa; 9'dan çok düğmede her zaman.
  const rows = qn > 9 ? 2 : quickRows(qn, box.w) === 2 && fit(2) > fit(1) * 0.86 ? 2 : 1;
  const height = fit(rows);

  const openFull = useCallback((k) => { if (k.startsWith("ayar:") && !panelForSection(k)) ctx.openSettings(k.slice(5)); else ui.onSection(k); }, [ctx, ui]);
  // Hazırlıkta yan paneller gizlidir: sabit panel de geçici açılır.
  const showPanel = (k, toggle = false) => (showMatch ? sh.openPanel(k, { toggle }) : sh.setPeek((p) => (toggle && p === k ? null : k)));
  const onPanel = (k) => { ui.onSection(null); if (ui.section && panelForSection(ui.section) === k) return; showPanel(k, !ui.section); };
  const panels = (side) => shell[side].map((id) => <Panel key={id} id={id} ui={ui} sh={sh} side={side} dnd={dnd} openFull={openFull} />);
  const sheet = !editing && ui.section ? ui.section : null;
  const peek = !editing && !sheet && sh.peek && (!showMatch || !sideOf(shell, sh.peek)) ? sh.peek : null;
  const badges = useMemo(() => ({ ses: ctx.mixer?.killAll ? "Yayın sessiz" : null, roportaj: ctx.interview?.recording ? "Kayıt sürüyor" : null, kaynak: ui.badSources ? `${ui.badSources} kaynakta görüntü yok` : null }), [ctx.mixer?.killAll, ctx.interview?.recording, ui.badSources]);

  const pop = flow && <FlowPop key={flow.id} ctx={ctx} flow={flow} onClose={closeFlow} maxHeight={height + 110} />;

  return (
    <div className={`sh ${editing ? "is-editing" : ""} ${focus ? "is-focus" : ""}`} onClick={releaseFocus}>
      {editing ? <EditBar sh={sh} /> : <TopBar ui={ui} sh={sh} stage={stage} setStage={setStage} onSearch={() => setSearch(true)} />}
      <div className="sh-main">
        {editing ? <Zone side="L" sh={sh} dnd={dnd}>{panels("L")}</Zone> : showMatch && !sheet && shell.L.length > 0 && <div className="sh-col is-s">{panels("L")}</div>}
        {showMatch ? (
          <main ref={centerRef} className="sh-center">
            <div className={`sh-stage ${pv ? "" : "is-one"}`} style={{ height }} inert={editing ? "" : undefined}>
              {pv && <div className="sh-next"><div className="sh-mon" >{ui.previewMonitor}</div><Take ui={ui} /></div>}
              <div className="sh-mon">{ui.programMonitor}</div>
            </div>
            <div className="sh-lock" inert={editing ? "" : undefined}><Scenes ui={ui} /></div>
            {showBand && <div className={`sh-lock sh-bandwrap ${editing ? "is-open" : ""}`}>
              {stage === "mac" || editing || !ctx.match ? <Band ctx={ctx} buttons={shell.b} edit={editing ? { sh, dnd, onAdd: shell.b.length < MAX_BAND ? () => setPicker("band") : null } : null} onFlow={(f) => setFlow({ ...f, id: Date.now() })} onPickMatch={() => openFull("yonetimMaclar")} /> : <StageBand ctx={ctx} stage={stage} openFull={openFull} />}
              {flow && pop}
            </div>}
            <Quick ui={ui} sh={sh} dnd={dnd} rows={rows} onAdd={() => setPicker("quick")} />
            {flow && !showBand && pop}
          </main>
        ) : (
          <main className="sh-center"><Prep ctx={ctx} monitor={ui.programMonitor} busy={ui.busy} onAir={ui.onAir} onStart={ui.onStart} onMatch={() => setStage("mac")} openPanel={(k) => { ui.onSection(null); showPanel(k); }} openFull={openFull} /></main>
        )}
        {editing ? <Zone side="R" sh={sh} dnd={dnd}>{panels("R")}</Zone>
          : sheet ? <Sheet ui={ui} section={sheet} onSection={ui.onSection} onClose={() => ui.onSection(null)} />
            : peek ? <div className={`sh-col is-${shell.w}`}><Panel id={peek} ui={ui} sh={sh} side={sideOf(shell, peek)} dnd={dnd} peek openFull={openFull} /></div>
              : showMatch && shell.R.length > 0 && <div className={`sh-col is-${shell.w}`}>{panels("R")}</div>}
        {!editing && <Rail sh={showMatch ? sh : { ...sh, shell: { ...shell, L: [], R: [] } }} peek={peek} sheetPanel={sheet ? panelForSection(sheet) : null} badges={badges}
onPanel={onPanel} />}
      </div>
      {editing && <Drawer sh={sh} dnd={dnd} />}
      {dnd.ghost}
      {ui.chooser}
      {picker === "band" && <BandPicker sh={sh} onClose={closePicker} />}
      {picker === "quick" && <QuickPicker ctx={ctx} sh={sh} onClose={closePicker} />}
      {search && <Search ctx={ctx} sections={ui.searchSections} onOpen={openFull} onClose={() => setSearch(false)} />}
    </div>
  );
}
