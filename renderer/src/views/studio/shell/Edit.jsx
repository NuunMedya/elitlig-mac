// Yeni düzen · EKRANI DÜZENLE: iki yan bölge, hızlı düğmeler ve alttaki panel kartları.
// Sürükle-bırak tek kancadan (useDrag); her işin tık / klavye karşılığı da vardır.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../../components/ui";
import { BAND_BUTTONS, BAND_DEFAULT, MAX_BAND, MAX_PER_SIDE, PANELS, PRESETS, WIDTHS, addBand, addQuick, moveBand, moveQuick, panelDef, putPanel, removePanel, setFlag, setWidth, sideOf, togglePanel } from "./shellModel";
import { quickCatalog } from "./quick";

/** Tutup sürükleme. start(e, { kind, key, label, icon, onTap }); bırakınca onDrop(item, hedef, alttaYarı). */
export function useDrag(onDrop) {
  const [drag, setDrag] = useState(null); // { kind, key, label, icon, x, y, over }
  const stop = useRef(null);
  const drop = useRef(onDrop);
  drop.current = onDrop;
  useEffect(() => () => stop.current?.(), []);
  const start = useCallback((e, item) => {
    if (e.button !== 0 || e.target.closest("[data-nodrag]")) return;
    const x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    let over = null;
    const find = (ev) => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.("[data-drop]");
      if (!el || el.dataset.drop.split(":")[0] !== (item.kind === "panel" ? "zone" : item.kind)) return null;
      const r = el.getBoundingClientRect();
      return { target: el.dataset.drop.slice(el.dataset.drop.indexOf(":") + 1), low: ev.clientY > r.top + r.height / 2 };
    };
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      moved = true;
      ev.preventDefault();
      over = find(ev);
      setDrag({ ...item, x: ev.clientX, y: ev.clientY, over: over?.target ?? null });
    };
    const end = (ev) => {
      stop.current?.();
      if (ev.type === "pointerup") { if (!moved) item.onTap?.(); else if (over) drop.current(item, over.target, over.low); }
    };
    const key = (ev) => { if (ev.key === "Escape") { ev.stopPropagation(); stop.current?.(); } };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", key, true);
    stop.current = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end); window.removeEventListener("keydown", key, true);
      stop.current = null; setDrag(null);
    };
  }, []);
  const ghost = drag ? createPortal(<div className="sh-ghost" style={{ left: drag.x - 40, top: drag.y - 22 }}><Icon name={drag.icon} size={18} />{drag.label}</div>, document.body) : null;
  return { drag, start, ghost };
}

export const dropPanel = (sh) => (item, target, low) => {
  if (item.kind === "quick") { sh.update((s) => moveQuick(s, item.key, target)); return; }
  if (item.kind === "band") { sh.update((s) => moveBand(s, item.key, target)); return; }
  sh.update((s) => putPanel(s, item.key, target, low ? null : 0));
};

export function EditBar({ sh }) {
  const s = sh.shell;
  return (
    <header className="sh-top is-edit">
      <strong className="sh-brand">Ekranı düzenle</strong>
      <div className="sh-phases" role="group" aria-label="Hazır düzenler">
        {PRESETS.map((p) => <button key={p.key} type="button" className={s.preset === p.key ? "is-on" : ""} aria-pressed={s.preset === p.key} title={p.hint} onClick={() => sh.choose(p.key)}>{p.label}</button>)}
      </div>
      <span className="sh-sp" />
      <button type="button" className="sh-b" aria-pressed={s.pv} onClick={() => sh.update((x) => setFlag(x, "pv", !x.pv))}>Sıradaki ekranı: {s.pv ? "açık" : "kapalı"}</button>
      <button type="button" className="sh-b" aria-pressed={s.band} onClick={() => sh.update((x) => setFlag(x, "band", !x.band))}>Skor bandı: {s.band ? "açık" : "kapalı"}</button>
      <button type="button" className="sh-b" disabled={!sh.canUndo} onClick={sh.undo}><Icon name="undo" size={15} /> Geri al</button>
      <button type="button" className="sh-b is-done" onClick={() => sh.setEditing(false)}>Bitti</button>
    </header>
  );
}

/** Düzenleme kipinde bir yan (Sol / Sağ). */
export function Zone({ side, sh, dnd, children }) {
  const s = sh.shell;
  const list = s[side];
  const hot = dnd.drag?.kind === "panel";
  const label = side === "L" ? "Sol yan" : "Sağ yan";
  return (
    <section data-drop={`zone:${side}`} aria-label={label} className={`sh-zone is-${list.length ? (side === "R" ? s.w : "s") : "empty"} ${hot && dnd.drag.over === side ? "is-hot" : hot ? "is-ready" : ""}`}>
      <header>{label}
        {side === "R" && list.length > 0 && <div role="group" aria-label="Genişlik">{WIDTHS.map(([k, l]) => <button key={k} type="button" className={s.w === k ? "is-on" : ""} aria-pressed={s.w === k} onClick={() => sh.update((x) => setWidth(x, k))}>{l}</button>)}</div>}
      </header>
      {children}
      {list.length < MAX_PER_SIDE && <div className="sh-hole">{list.length ? "Bir panel daha sığar" : "Paneli buraya sürükle"}</div>}
    </section>
  );
}

export function PanelEditButtons({ id, side, sh }) {
  const other = side === "L" ? "R" : "L";
  const name = panelDef(id).label;
  return (
    <>
      <button type="button" data-nodrag="1" className="sh-b is-sq is-ghost" title={other === "R" ? "Sağa taşı" : "Sola taşı"} aria-label={`${name}: ${other === "R" ? "sağa" : "sola"} taşı`} onClick={() => sh.update((s) => putPanel(s, id, other))}><Icon name={other === "R" ? "chevronRight" : "chevronLeft"} size={16} /></button>
      <button type="button" data-nodrag="1" className="sh-b is-sq is-ghost" title="Ekrandan kaldır" aria-label={`${name}: ekrandan kaldır`} onClick={() => sh.update((s) => removePanel(s, id))}><Icon name="x" size={16} /></button>
    </>
  );
}

export function Drawer({ sh, dnd, panels = PANELS }) {
  return (
    <section className="sh-drawer" aria-label="Paneller">
      <h4>Paneller <span>Kartı yanlardan birine sürükle ya da üstüne tıkla. Her yana en çok iki panel sığar.</span></h4>
      <div>
        {panels.map((p) => {
          const side = sideOf(sh.shell, p.key);
          return (
            <button key={p.key} type="button" className={`sh-card2 ${side ? "is-used" : ""}`} aria-pressed={Boolean(side)}
              onPointerDown={(e) => dnd.start(e, { kind: "panel", key: p.key, label: p.label, icon: p.icon, onTap: () => sh.update((s) => togglePanel(s, p.key)) })}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sh.update((s) => togglePanel(s, p.key)); } }}>
              <Icon name={p.icon} size={18} /><b>{p.label}</b><small>{side ? (side === "L" ? "Solda açık" : "Sağda açık") : p.hint}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Skor bandına düğme ekle. */
export function BandPicker({ sh, onClose }) {
  const { b } = sh.shell;
  const left = BAND_BUTTONS.filter((x) => !b.includes(x.key));
  const full = b.length >= MAX_BAND;
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [onClose]);
  return (
    <div className="sh-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Skor bandına düğme ekle" className="is-picker">
        <header><h2>Skor bandına düğme ekle</h2><button type="button" className="sh-b" onClick={onClose}>Kapat</button></header>
        <p>{full ? `En çok ${MAX_BAND} düğme sığar. Yenisi için önce birini kaldır.` : "Eklediğin düğme iki takımda da görünür."}</p>
        <div className="sh-picker"><section><div>{left.map((x) => <button key={x.key} type="button" disabled={full} onClick={() => sh.update((s) => addBand(s, x.key))}>{x.card && <i className={`sh-card is-${x.card}`} />}{x.label}</button>)}</div></section></div>
        <footer><button type="button" className="sh-b" disabled={b.join() === BAND_DEFAULT.join()} onClick={() => sh.update((s) => ({ ...s, b: [...BAND_DEFAULT] }))}>İlk hâline döndür</button></footer>
      </div>
    </div>
  );
}

/** "Düğme ekle" penceresi. */
export function QuickPicker({ ctx, sh, onClose }) {
  const groups = quickCatalog(ctx, sh.shell.q);
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [onClose]);
  return (
    <div className="sh-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Hızlı düğme ekle" className="is-picker">
        <header><h2>Hızlı düğme ekle</h2><button type="button" className="sh-b" onClick={onClose}>Kapat</button></header>
        <div className="sh-picker">
          {groups.map((g) => (
            <section key={g.title}><h5>{g.title}</h5><div>{g.items.map((i) => <button key={i.key} type="button" onClick={() => sh.update((s) => addQuick(s, i.key))}><Icon name={i.icon} size={16} />{i.label}</button>)}</div></section>
          ))}
          {!groups.length && <p className="sh-empty">Tüm düğmeler ekranda.</p>}
        </div>
      </div>
    </div>
  );
}
