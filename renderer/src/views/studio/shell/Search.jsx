// Yeni düzen · ARA: her iş ve ayar tek kutudan. Enter seçiliyi yapar.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/ui";
import { searchSections } from "../control/ControlCenter";
import { QUICK } from "./shellModel";
import { quickView } from "./quick";

const DEFAULTS = ["yonetimMaclar", "yonetimKadro", "ozet", "muzikCalar", "ayar:gorunum", "ayar:youtubeHesap"];
export default function Search({ ctx, sections, onOpen, onClose }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const list = useMemo(() => {
    const secs = searchSections(sections, q).map((r) => ({ id: r.s.key, label: r.s.label, note: r.s.key.startsWith("ayar:") ? "Ayar" : "Panel", icon: r.s.icon || "sliders", open: true }));
    if (!q.trim()) return DEFAULTS.map((k) => secs.find((s) => s.id === k)).filter(Boolean);
    const acts = searchSections(QUICK.map((x) => ({ ...x, kw: [] })), q).map((r) => ({ id: `do:${r.s.key}`, view: quickView(r.s.key, ctx) })).filter((x) => x.view && x.id !== "do:saat")
      .map((x) => ({ id: x.id, label: x.view.label, note: x.view.off || "Hemen yapar", icon: x.view.icon, off: Boolean(x.view.off), run: x.view.run }));
    return [...acts, ...secs].slice(0, 12);
  }, [q, sections, ctx]);
  const cur = Math.min(at, list.length - 1);
  const ref = useRef(null);
  useEffect(() => { ref.current?.querySelector(".is-on")?.scrollIntoView({ block: "nearest" }); }, [cur]);
  const go = (x) => { if (!x || x.off) return; onClose(); if (x.open) onOpen(x.id); else x.run(); };
  const key = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); } else if (e.key === "Enter") { e.preventDefault(); go(list[cur]); } else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(0, Math.min(list.length - 1, cur + (e.key === "ArrowDown" ? 1 : -1)))); }
  };
  return (
    <div className="sh-modal is-top" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Ara" className="is-search" onKeyDown={key}>
        <label><Icon name="search" size={19} /><input autoFocus type="text" value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} placeholder="Ne yapmak istiyorsun? Örnek: altyazı, kadro, mikrofon" aria-label="Ara" /></label>
        <div ref={ref}>
          {list.map((x, i) => <button key={x.id} type="button" disabled={x.off} className={i === cur ? "is-on" : ""} onMouseMove={() => i !== at && setAt(i)} onClick={() => go(x)}><Icon name={x.icon} size={17} /><span>{x.label}</span><small>{x.note}</small></button>)}
          {!list.length && <p className="sh-empty">“{q}” için sonuç yok. Daha kısa bir kelime dene.</p>}
        </div>
      </div>
    </div>
  );
}
