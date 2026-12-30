// Yeni düzen · AÇILIR DÜĞME: basınca üstünde küçük pencere açılır (aç / kapa, tür seçimi, liste,
// müzik tuşları). Pencere açıkken düğmenin durumu canlı kalır; dışarı basınca ya da Esc ile kapanır.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../../components/ui";

function Sw({ s }) {
  return <button type="button" role="switch" aria-checked={Boolean(s.on)} className="sh-qm__sw" onClick={s.run}><span>{s.label}</span><i className={s.on ? "is-on" : ""} /></button>;
}

function Pop({ anchor, view, onClose }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  const m = view.menu();
  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current?.getBoundingClientRect(), b = ref.current?.getBoundingClientRect();
      if (!a || !b) return;
      const x = Math.min(window.innerWidth - b.width - 8, Math.max(8, a.left + a.width / 2 - b.width / 2));
      const up = a.top - b.height - 10;
      setPos({ left: x, top: up > 8 ? up : Math.min(window.innerHeight - b.height - 8, a.bottom + 10), tip: a.left + a.width / 2 - x, below: up <= 8 });
    };
    place();
    window.addEventListener("resize", place);
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    ro?.observe(ref.current);
    return () => { window.removeEventListener("resize", place); ro?.disconnect(); };
  }, [anchor]);
  useEffect(() => {
    ref.current?.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
    const down = (e) => { if (!ref.current?.contains(e.target) && !anchor.current?.contains(e.target)) onClose(); };
    const key = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); anchor.current?.focus(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const list = [...(ref.current?.querySelectorAll("button:not(:disabled)") || [])];
      const i = list.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault(); e.stopPropagation();
      list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key, true); };
  }, [anchor, onClose]);
  return (
    <div ref={ref} className={`sh-qm ${pos?.below ? "is-below" : ""}`} role="dialog" aria-label={m.title} style={pos ? { left: pos.left, top: pos.top, "--tip": `${pos.tip}px` } : { left: 0, top: 0, visibility: "hidden" }}>
      <header><b title={m.title}>{m.title}</b>{m.sub && <small>{m.sub}</small>}</header>
      {m.keys && <div className="sh-qm__keys">{m.keys.map(([icon, label, run, on, off]) => <button key={label} type="button" title={label} aria-label={label} disabled={Boolean(off)} className={on ? "is-on" : ""} onClick={run}><Icon name={icon} size={18} /></button>)}</div>}
      {m.sw && <Sw s={m.sw} />}
      {m.switches?.map((s) => <Sw key={s.label} s={s} />)}
      {m.tiles && <div className="sh-qm__tiles" role="radiogroup" aria-label="Tür">{m.tiles.map((t) => <button key={t.key} type="button" role="radio" aria-checked={t.on} className={t.on ? "is-on" : ""} onClick={t.run}><i className={`is-${t.shape}`} /><span>{t.label}</span></button>)}</div>}
      {m.empty && <p>{m.empty}</p>}
      {m.list?.length > 0 && <div className="sh-qm__list">{m.list.map((t) => <button key={t.key} type="button" aria-pressed={Boolean(t.on)} className={t.on ? "is-on" : ""} onClick={t.run}>{t.icon && <Icon name={t.icon} size={15} />}<span>{t.label}</span>{t.on && <Icon name="check" size={15} />}</button>)}</div>}
      {m.more && <button type="button" className="sh-qm__more" onClick={() => { onClose(); m.more[1](); }}>{m.more[0]}</button>}
    </div>
  );
}

export default function QuickMenu({ view: v }) {
  const btn = useRef(null);
  const [open, setOpen] = useState(false);
  const close = React.useCallback(() => setOpen(false), []);
  const host = btn.current?.closest(".sh") || null;
  useEffect(() => { if (v.off) setOpen(false); }, [v.off]);
  return (
    <>
      <button ref={btn} type="button" disabled={Boolean(v.off)} title={v.off || undefined} aria-haspopup="dialog" aria-expanded={open} className={`sh-q is-menu ${v.warn ? "is-warn" : v.on ? "is-on" : ""} ${open ? "is-open" : ""}`} onClick={() => setOpen((o) => !o)}>
        <span className="sh-q__h"><Icon name={v.icon} size={18} /></span>
        <span className="sh-q__t"><b>{v.label}</b>{v.state && <small>{v.state}</small>}</span>
        <Icon name="chevronUp" size={13} />
      </button>
      {open && host && createPortal(<Pop anchor={btn} view={v} onClose={close} />, host)}
    </>
  );
}
