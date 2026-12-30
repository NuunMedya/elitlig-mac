// Panorama · YENİ DÜZEN: Maç ekranıyla aynı kabuk (shell/shell.css) — üst çubuk · Sıradaki + "Yayına al" +
// Yayında · sahneler · içerik akışı · hızlı düğmeler · yan paneller. Durum ve eylemler PanoramaStudio'dan
// (RegiCtx + ui); eski bölmeli düzen aynen durur (Stüdyo menüsü › Eski düzen).
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon, MenuButton } from "../../../../components/ui";
import logo from "../../../../assets/elitlig-beyaz.png";
import { transitionKind } from "../../../../lib/studio/transitions";
import { BUTTON_TYPES, TAKE_KINDS, hotkeyLabel, hotkeyMap } from "../../../../lib/studio/panorama/regi";
import { isMediaScene } from "../../../../lib/studio/panorama/mediaBin";
import { cardLabel, gotoCard, pinCard, remainingSec, stepCard } from "../../../../lib/studio/panorama/model";
import Monitor from "../../scenes/Monitor";
import { useSecondNow } from "../../perf/clock";
import { durationText } from "../../shell/time";
import { Drawer, PanelEditButtons, Zone, dropPanel, useDrag } from "../../shell/Edit";
import { PANO_PANELS, panelDef, panoPanelForSection, putPanel, quickRows, removePanel, setFlag, sideOf, stageHeight } from "../../shell/shellModel";
import { REF_LISTS, buttonView } from "../regi/ButtonGrid";
import { SafeArea, sceneName } from "../regi/panels";
import { useRegi } from "../regi/RegiCtx";
import PanoPanelBody from "./PanoPanels";

const MAX_Q = 18;
const SHORT = { mic: "Mikrofon", mute: "Hoparlör", live: "Canlı rozeti", ticker: "Kayan bant" };
/** Kullanıcı düğmesi yoksa: en sık kullanılanlar. */
export function shellButtons({ regi, gfx }) {
  if (regi.buttons) return regi.buttons.slice(0, MAX_Q);
  const b = (type, ref = "") => ({ id: `v_${type}_${ref}`, type, ref, label: SHORT[type] || "", color: "" });
  return [b("mic"), b("mute"), b("live"), b("ticker"), ...gfx.lowers.slice(0, 2).map((l) => b("lower", l.id)), ...gfx.titles.slice(0, 3).map((t) => b("title", t.id))];
}

function Elapsed({ since }) { useSecondNow(true); return <span className="sh-num">{durationText(Date.now() - (since || Date.now()))}</span>; }

/* ───────── üst çubuklar ───────── */
function TopBar({ ui, sh, openFull }) {
  const R = useRegi();
  const s = R.pd.data.scope || {};
  const scope = [s.city?.label, s.league?.label, s.season?.label].filter(Boolean).join(", ");
  const reh = R.engine.mode === "rehearsal";
  return (
    <header className="sh-top">
      <div className="sh-brand"><img src={logo} alt="Elitlig" /><strong>Panorama</strong><MenuButton label="Stüdyo menüsü" icon="chevronDown" align="start" size={16} items={ui.menu} /></div>
      <button type="button" className="sh-b is-ghost sh-scope" onClick={() => openFull("veri")} title="İçeriklerin alındığı lig"><Icon name="trophy" size={16} /><span>{scope || (R.pd.loading ? "Lig yükleniyor" : "Lig seç")}</span></button>
      <div className="sh-health">{ui.health}</div>
      <span className="sh-sp" />
      <button type="button" className="sh-b is-ghost" onClick={() => sh.setEditing(true)} title="Ekranı düzenle"><Icon name="layout" size={17} /><span>Düzenle</span></button>
      <button type="button" className="sh-b is-ghost" onClick={() => openFull("ayarlar")} title="Ayarlar"><Icon name="sliders" size={17} /><span>Ayarlar</span></button>
      {R.onAir
        ? <button type="button" className={`sh-b ${reh ? "is-pri" : "is-live"} sh-go`} disabled={ui.busy} onClick={ui.stop} title={reh ? "Provayı bitir" : "Yayını kapat"}>{reh ? "Provadasın" : "Yayındasın"} <Elapsed since={R.engine.since} /></button>
        : <button type="button" className="sh-b is-live sh-go" disabled={ui.busy} onClick={ui.start}>Yayını başlat</button>}
    </header>
  );
}
function EditBar({ sh }) {
  const s = sh.shell;
  return (
    <header className="sh-top is-edit">
      <strong className="sh-brand">Ekranı düzenle</strong>
      <span className="sh-sp" />
      <button type="button" className="sh-b" aria-pressed={s.pv} onClick={() => sh.update((x) => setFlag(x, "pv", !x.pv))}>Sıradaki ekranı: {s.pv ? "açık" : "kapalı"}</button>
      <button type="button" className="sh-b" aria-pressed={s.band} onClick={() => sh.update((x) => setFlag(x, "band", !x.band))}>İçerik akışı: {s.band ? "açık" : "kapalı"}</button>
      <button type="button" className="sh-b" disabled={!sh.canUndo} onClick={sh.undo}><Icon name="undo" size={15} /> Geri al</button>
      <button type="button" className="sh-b is-done" onClick={() => sh.setEditing(false)}>Bitti</button>
    </header>
  );
}

/* ───────── ekranlar ───────── */
function Screen({ kind }) {
  const R = useRegi();
  const pgm = kind === "pgm";
  const id = pgm ? R.config.programSceneId : R.config.previewSceneId;
  const live = R.engine.status?.state === "live";
  const angle = R.pano.angles.find((a) => a.id === id);
  return (
    <figure className={`st-monitor ${pgm ? "is-program" : "is-preview"} ${pgm && live ? "is-live" : ""}`} data-monitor={kind}>
      <figcaption>
        <span className={`st-tag ${pgm ? (R.onAir ? "is-live" : "is-pgm") : "is-pvw"}`}>{!pgm ? "Sıradaki" : live ? "Yayında" : R.onAir && R.engine.mode === "rehearsal" ? "Provada" : "Yayın ekranı"}</span>
        <span className="st-monitor__name">{sceneName(R, id)}</span>
        <span className="st-top__spacer" />
        {!pgm && angle && <button type="button" className="st-monitor__btn" onClick={() => R.setEditAngle(angle)} title="Bu sahnenin kameralarını ve düzenini değiştir"><Icon name="pencil" size={11} /> Düzenle</button>}
      </figcaption>
      <Monitor canvas={pgm ? R.comp.program : R.comp.preview} className="st-monitor__screen"><SafeArea safe={R.pano.regi.safe} /></Monitor>
    </figure>
  );
}
const TRANS = [["fade", "Yumuşak"], ["cut", "Kes"], ["paket", "Logo"]];
function Take() {
  const R = useRegi();
  const cur = transitionKind(R.prefs.transition);
  const known = TRANS.some(([k]) => k === cur.key);
  const can = R.config.previewSceneId && R.config.previewSceneId !== R.config.programSceneId;
  return (
    <>
      <button type="button" className="sh-take" disabled={!can} onClick={() => R.take()} data-act="take">Yayına al<kbd>{hotkeyLabel(hotkeyMap(R.pano.regi.hotkeys).take)}</kbd></button>
      <div className="sh-trans" role="group" aria-label="Geçiş">
        {TRANS.map(([k, l]) => <button key={k} type="button" className={cur.key === k ? "is-on" : ""} aria-pressed={cur.key === k} onClick={() => R.setPrefs({ transition: k })}>{l}</button>)}
        <MenuButton label={known ? "Diğer geçişler" : `Seçili geçiş: ${cur.label}`} icon="more" size={15} align="end" className={known ? "is-more" : "is-more is-on"} items={TAKE_KINDS.map((k) => ({ label: transitionKind(k).label, icon: cur.key === k ? "check" : "swap", onClick: () => R.setPrefs({ transition: k }) }))} />
      </div>
    </>
  );
}
function Scenes() {
  const R = useRegi();
  const { programSceneId: pg, previewSceneId: pv } = R.config;
  const media = [...new Set([pg, pv])].filter(isMediaScene);
  const del = (a) => R.deleteAngle(a);
  return (
    <section className="sh-scenes" aria-label="Sahneler">
      {R.pano.angles.map((a, i) => (
        <div key={a.id} className={`st-tile is-strip ${a.id === pg ? "is-program" : ""} ${a.id === pv ? "is-preview" : ""}`} data-angle={a.id}>
          <button type="button" className="st-tile__hit" onClick={() => R.toPreview(a.id)} onDoubleClick={() => R.cutTo(a.id, R.prefs.transition)} title={`${a.name}: bir tık sıraya alır, çift tık yayına verir`}>
            <canvas ref={R.registerTile(a.id)} width={320} height={180} />
            {i < 9 && <b className="st-tile__no">{i + 1}</b>}
          </button>
          <div className="st-tile__bar"><span className="st-tile__name" title={a.name}>{a.name}</span>
            <MenuButton label={`Sahne: ${a.name}`} size={13} items={[{ label: "Hemen yayına ver", icon: "play", onClick: () => R.cutTo(a.id, R.prefs.transition) }, { label: "Kameraları ve düzeni değiştir", icon: "pencil", onClick: () => R.setEditAngle(a) }, { label: "Sil", icon: "trash", danger: true, onClick: () => del(a) }]} />
          </div>
        </div>
      ))}
      {media.map((id) => (
        <div key={id} className={`st-tile is-strip ${id === pg ? "is-program" : "is-preview"}`}>
          <button type="button" className="st-tile__hit" onClick={() => R.toPreview(id)} title={sceneName(R, id)}><Icon name="image" size={24} /></button>
          <div className="st-tile__bar"><span className="st-tile__name">{sceneName(R, id).replace("Medya · ", "")}</span></div>
        </div>
      ))}
      <button type="button" className="sh-newscene" onClick={() => R.newAngle()}><span><Icon name="plus" size={20} /></span>Yeni sahne</button>
    </section>
  );
}

/* ───────── içerik akışı ───────── */
function Flow({ openPanel, openFull }) {
  const R = useRegi();
  const pl = R.pano.playlist;
  const cur = R.card;
  const name = (c) => cardLabel(c, R.ex.catalog.scenes);
  const rem = remainingSec(pl, R.now);
  const at = cur ? pl.items.indexOf(cur) : -1;
  // Yayındakinden sonra gelenler, sırasıyla (döngü).
  const next = pl.items.length ? pl.items.map((_, k) => pl.items[(at + 1 + k) % pl.items.length]).filter((c) => c !== cur && !c.off) : [];
  const running = pl.auto && !pl.pinnedId;
  const program = R.pano.angles.find((a) => a.id === R.config.programSceneId);
  const withCard = R.pano.angles.find((a) => a.card);
  const step = (d) => R.setPlaylist((p) => stepCard(p, d, Date.now()));
  const toggle = () => R.setPlaylist((p) => (running && cur ? pinCard({ ...p, pinnedId: null }, cur.id, Date.now()) : { ...p, auto: true, pinnedId: null, startedAt: Date.now() }));
  if (!cur) {
    return <section className="sh-band is-msg" aria-label="İçerik akışı"><div><b>Ekranda içerik yok</b><span>Puan durumu, sonuçlar ya da oyuncu kartı seç; sırayla gösterilsin.</span></div><button type="button" className="sh-b is-pri" onClick={() => openPanel("p_icerik")}>İçerik seç</button></section>;
  }
  return (
    <section className="sh-band sh-flow" aria-label="İçerik akışı">
      <div className="sh-flow__now">
        <div><small>{program && !program.card ? "Bu sahnede içerik görünmüyor" : pl.pinnedId || !pl.auto ? "Ekranda duruyor" : `Ekranda, ${rem ?? cur.sec} saniye daha`}</small><b title={name(cur)}>{name(cur)}</b></div>
        {program && !program.card && withCard
          ? <button type="button" className="sh-b is-wide" onClick={() => R.cutTo(withCard.id, R.prefs.transition)}>“{withCard.name}” sahnesine geç</button>
          : <div className="sh-flow__acts">
            <button type="button" className="sh-b is-sq" onClick={() => step(-1)} aria-label="Önceki içerik" title="Önceki içerik"><Icon name="chevronLeft" size={18} /></button>
            <button type="button" className="sh-b" aria-pressed={!running} onClick={toggle} title={running ? "Bu içerik sen geçene kadar kalsın" : "Süresi dolunca sıradakine geçsin"}><Icon name={running ? "pause" : "play"} size={15} />{running ? "Durdur" : "Devam et"}</button>
            <button type="button" className="sh-b is-sq" onClick={() => step(1)} aria-label="Sonraki içerik" title="Sonraki içerik"><Icon name="chevronRight" size={18} /></button>
          </div>}
      </div>
      <div className="sh-flow__next">
        <header><span>Sıradaki içerikler</span><button type="button" onClick={() => openFull("kartlar")}>Akışı düzenle</button></header>
        <div>
          {next.map((c, i) => <button key={c.id} type="button" onClick={() => R.setPlaylist((p) => gotoCard(p, p.items.findIndex((x) => x.id === c.id), Date.now()))} title={`${name(c)}: hemen göster`}><b>{name(c)}</b><small>{i === 0 && running ? "Sırada" : `${c.sec} saniye`}</small></button>)}
          <button type="button" className="is-add" onClick={() => openPanel("p_icerik")}><Icon name="plus" size={16} />İçerik ekle</button>
        </div>
      </div>
    </section>
  );
}

/* ───────── hızlı düğmeler ───────── */
const move = (list, id, to) => { const from = list.findIndex((b) => b.id === id), t = list.findIndex((b) => b.id === to); if (from < 0 || t < 0 || from === t) return list; const l = list.filter((b) => b.id !== id); l.splice(t, 0, list[from]); return l; };
function Quick({ list, setList, sh, dnd, rows, onAdd }) {
  const R = useRegi();
  const { editing } = sh;
  const n = list.length + (editing ? 1 : 0);
  if (!n) return null;
  return (
    <section className="sh-quick" aria-label="Hızlı düğmeler" style={{ gridTemplateColumns: `repeat(${Math.ceil(n / rows)}, minmax(0, 1fr))`, minHeight: rows * 52 - 6 }}>
      {list.map((b, i) => {
        const v = buttonView(R, b);
        if (editing) {
          return (
            <div key={b.id} data-drop={`quick:${b.id}`} tabIndex={0} role="group" aria-label={`${v.label}: ok tuşlarıyla taşı, Delete ile kaldır`} className={`sh-q ${dnd.drag?.kind === "quick" && dnd.drag.over === b.id ? "is-over" : ""} ${dnd.drag?.key === b.id ? "is-drag" : ""}`}
              onPointerDown={(e) => dnd.start(e, { kind: "quick", key: b.id, label: v.label, icon: v.icon })}
              onKeyDown={(e) => { const to = e.key === "ArrowLeft" ? list[i - 1] : e.key === "ArrowRight" ? list[i + 1] : null; if (to) setList(move(list, b.id, to.id)); else if (e.key === "Delete" || e.key === "Backspace") setList(list.filter((x) => x.id !== b.id)); else return; e.preventDefault(); }}>
              <span className="sh-q__h"><Icon name={v.icon} size={18} /></span><span>{v.label}</span>
              <button type="button" data-nodrag="1" className="sh-x" tabIndex={-1} aria-label={`${v.label}: kaldır`} onClick={() => setList(list.filter((x) => x.id !== b.id))}><Icon name="x" size={12} strokeWidth={3} /></button>
            </div>
          );
        }
        return <button key={b.id} type="button" title={v.sub ? `${v.label} (${v.sub})` : v.label} aria-pressed={v.state ? true : undefined} className={`sh-q ${v.state === "live" ? "is-warn" : v.state ? "is-on" : ""}`} onClick={() => R.fireButton(b)}><span className="sh-q__h"><Icon name={v.icon} size={18} /></span><span>{v.label}</span></button>;
      })}
      {editing && list.length < MAX_Q && <button type="button" className="sh-q is-add" onClick={onAdd}><Icon name="plus" size={18} /><span>Düğme ekle</span></button>}
    </section>
  );
}
const SIMPLE = ["mic", "mute", "ticker", "live", "lowerHide", "cardNext", "mediaStop", "ftb"];
const NAMES = { ftb: "Ekranı karart", lowerHide: "Bandı kaldır", cardNext: "Sonraki içerik", mediaStop: "Köşedeki medyayı kaldır", ticker: "Kayan bant", live: "Canlı rozeti", mic: "Mikrofon", mute: "Hoparlörü kapat" };
const REFS = [["sceneAir", "Sahneyi yayına ver"], ["lower", "İsim ve bilgi bandı"], ["title", "Tam ekran yazı"], ["mediaAir", "Medyayı tam ekran ver"], ["overlay", "Medyayı köşede göster"], ["preset", "Hazır programı yükle"]];
function Picker({ list, onAdd, onReset, onClose }) {
  const R = useRegi();
  useEffect(() => { const k = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }; window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true); }, [onClose]);
  const has = (t, r = "") => list.some((b) => b.type === t && (b.ref || "") === r);
  const add = (type, ref = "") => onAdd({ id: `b_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, type, ref, label: NAMES[type] && type !== "mic" ? NAMES[type] : "", color: "" });
  const simple = SIMPLE.filter((t) => !has(t) && BUTTON_TYPES.some(([k]) => k === t));
  return (
    <div className="sh-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Hızlı düğme ekle" className="is-picker">
        <header><h2>Hızlı düğme ekle</h2><button type="button" className="sh-b" onClick={onClose}>Kapat</button></header>
        <div className="sh-picker">
          {simple.length > 0 && <section><h5>Genel</h5><div>{simple.map((t) => <button key={t} type="button" onClick={() => add(t)}>{NAMES[t]}</button>)}</div></section>}
          {REFS.map(([t, l]) => { const items = REF_LISTS[t](R).filter(([id]) => !has(t, id)); return items.length ? <section key={t}><h5>{l}</h5><div>{items.map(([id, n]) => <button key={id} type="button" onClick={() => add(t, id)}>{n}</button>)}</div></section> : null; })}
        </div>
        <footer><button type="button" className="sh-b" onClick={onReset}>İlk hâline döndür</button></footer>
      </div>
    </div>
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
          {peek && <button type="button" className="sh-b is-ghost" onClick={() => { sh.update((s) => putPanel(s, id, "R")); sh.setPeek(null); }} title="Panel hep açık kalsın"><Icon name="pin" size={15} />Sabitle</button>}
          <button type="button" className="sh-b is-sq is-ghost" title={peek ? "Kapat" : "Ekrandan kaldır"} aria-label={`${p.label}: ${peek ? "kapat" : "ekrandan kaldır"}`} onClick={() => (peek ? sh.setPeek(null) : sh.update((s) => removePanel(s, id)))}><Icon name="x" size={16} /></button>
        </>}
      </header>
      <div className="sh-panel__bd" inert={E ? "" : undefined}><PanoPanelBody id={id} ui={ui} openFull={openFull} /></div>
    </section>
  );
}
const TITLES = { kartlar: "Akış", icerik: "Siteden bant yap", veri: "Lig", grafikler: "Yazılar", tema: "Tema", hazir: "Hazır programlar", medya: "Medya", kaynaklar: "Kaynaklar", sahneler: "Sahneler", multiview: "Tüm sahneler", ses: "Ses", muzik: "Müzik", led: "LED", yayin: "Yayın", ayarlar: "Ayarlar", butonlar: "Düğmeler" };
function Sheet({ ui, section, onSection, onClose }) {
  const p = panoPanelForSection(section);
  const tabs = p ? panelDef(p).full : ["ayarlar", "butonlar"];
  return (
    <section className="sh-sheet" role="dialog" aria-label={TITLES[section]}>
      <header><Icon name={p ? panelDef(p).icon : "sliders"} size={18} /><h2>{p ? panelDef(p).label : "Ayarlar"}</h2><span className="sh-sp" /><button type="button" className="sh-b" onClick={onClose}>Kapat</button></header>
      {tabs.length > 1 && <nav>{tabs.map((k) => <button key={k} type="button" className={k === section ? "is-on" : ""} aria-pressed={k === section} onClick={() => onSection(k)}>{TITLES[k]}</button>)}</nav>}
      <div className="sh-sheet__bd" key={section}>{ui.body[section]?.()}</div>
    </section>
  );
}

const releaseFocus = (e) => { const b = e.detail > 0 ? e.target.closest?.("button") : null; if (b && !b.closest(".sh-sheet, .sh-modal, .menu")) b.blur(); };
export default function PanoShell({ ui, sh }) {
  const R = useRegi();
  const { shell, editing } = sh;
  const [section, setSection] = useState(null);
  const [picker, setPicker] = useState(false);
  const closePicker = useCallback(() => setPicker(false), []);
  const list = useMemo(() => shellButtons({ regi: R.pano.regi, gfx: R.pano.gfx }), [R.pano.regi, R.pano.gfx]);
  const setList = (l) => R.setRegi((r) => ({ ...r, buttons: l }));
  const drop = dropPanel(sh);
  const dnd = useDrag((item, target, low) => (item.kind === "quick" ? setList(move(list, item.key, target)) : drop(item, target, low)));
  sh.colsHidden.current = false;
  const openFull = useCallback((k) => { setSection(k); }, []);
  const openPanel = useCallback((k) => { setSection(null); sh.openPanel(k); }, [sh]);
  ui.openPanelRef.current = openPanel;
  useEffect(() => { if (editing) setSection(null); }, [editing]);
  useEffect(() => {
    if (!editing) return undefined;
    const k = (e) => { if (e.key === "Escape" && !document.querySelector(".sh-modal, .sh-ghost, .modal-backdrop")) sh.setEditing(false); else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); sh.undo(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [editing, sh]);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const ro = useRef(null);
  const centerRef = useCallback((el) => {
    ro.current?.disconnect(); ro.current = null;
    if (!el) return;
    const m = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    m(); ro.current = new ResizeObserver(m); ro.current.observe(el);
  }, []);
  useLayoutEffect(() => () => ro.current?.disconnect(), []);
  const qn = list.length + (editing ? 1 : 0);
  const fit = (rows) => stageHeight({ ...box, pv: shell.pv, band: shell.band, quickRows: qn ? rows : 0 });
  const rows = qn > 9 ? 2 : quickRows(qn, box.w) === 2 && fit(2) > fit(1) * 0.86 ? 2 : 1;
  const height = fit(rows);
  const panels = (side) => shell[side].map((id) => <Panel key={id} id={id} ui={ui} sh={sh} side={side} dnd={dnd} openFull={openFull} />);
  const sheet = !editing && section;
  const peek = !editing && !sheet && sh.peek && !sideOf(shell, sh.peek) ? sh.peek : null;
  const sheetPanel = sheet ? panoPanelForSection(sheet) : null;
  const onPanel = (k) => { setSection(null); if (sheetPanel === k) return; sh.openPanel(k, { toggle: !section }); };
  const lock = editing ? "" : undefined;
  return (
    <div className={`sh is-pano ${editing ? "is-editing" : ""}`} onClick={releaseFocus}>
      {editing ? <EditBar sh={sh} /> : <TopBar ui={ui} sh={sh} openFull={openFull} />}
      <div className="sh-main">
        {editing ? <Zone side="L" sh={sh} dnd={dnd}>{panels("L")}</Zone> : !sheet && shell.L.length > 0 && <div className="sh-col is-s">{panels("L")}</div>}
        <main ref={centerRef} className="sh-center">
          <div className={`sh-stage ${shell.pv ? "" : "is-one"}`} style={{ height }} inert={lock}>
            {shell.pv && <div className="sh-next"><div className="sh-mon"><Screen kind="pvw" /></div><Take /></div>}
            <div className="sh-mon"><Screen kind="pgm" /></div>
          </div>
          <div className="sh-lock" inert={lock}><Scenes /></div>
          {shell.band && <div className="sh-lock sh-bandwrap" inert={lock}><Flow openPanel={openPanel} openFull={openFull} /></div>}
          <Quick list={list} setList={setList} sh={sh} dnd={dnd} rows={rows} onAdd={() => setPicker(true)} />
        </main>
        {editing ? <Zone side="R" sh={sh} dnd={dnd}>{panels("R")}</Zone>
          : sheet ? <Sheet ui={ui} section={sheet} onSection={setSection} onClose={() => setSection(null)} />
            : peek ? <div className={`sh-col is-${shell.w}`}><Panel id={peek} ui={ui} sh={sh} dnd={dnd} peek openFull={openFull} /></div>
              : shell.R.length > 0 && <div className={`sh-col is-${shell.w}`}>{panels("R")}</div>}
        {!editing && <nav className="sh-rail" aria-label="Paneller">{PANO_PANELS.map((p) => { const act = sheet ? sheetPanel === p.key : shell.L.includes(p.key) || (peek ? peek === p.key : shell.R.includes(p.key)); return <button key={p.key} type="button" className={act ? "is-on" : ""} aria-pressed={act} title={p.hint} onClick={() => onPanel(p.key)}><Icon name={p.icon} size={21} />{p.label}</button>; })}</nav>}
      </div>
      {editing && <Drawer sh={sh} dnd={dnd} panels={PANO_PANELS} />}
      {dnd.ghost}
      {picker && <Picker list={list} onAdd={(b) => setList([...list, b].slice(0, MAX_Q))} onReset={() => { setList(null); setPicker(false); }} onClose={closePicker} />}
    </div>
  );
}
