// Çok bölümlü ekranların sekmeleri: önde birkaç sekme, gerisi gruplu "Diğer"
// menüsünde (sitedeki SectionNav ile aynı düzen; lib/sectionLayout.js ortaktır).
// Yalnız düğmeleri çizer; çevreleyen <nav> ve görünüm kullanan ekranındır.
// İğne: "Diğer"deki bölümü öne sabitler (pinKey ile bu bilgisayarda saklanır).
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./ui";
import { menuPosition } from "../lib/menuUtils";
import { MAX_PINS, cleanPins, layoutSections, togglePin } from "../lib/sectionLayout";
import "./sectionTabs.css";

const readPins = (key) => { try { return JSON.parse(localStorage.getItem(`tools:pins:${key}`) || "[]"); } catch { return []; } };
const savePins = (key, pins) => { try { localStorage.setItem(`tools:pins:${key}`, JSON.stringify(pins)); } catch { /* yoksay */ } };
const countOf = (s) => s.alert || s.badge || null;

export default function SectionTabs({ sections, active, onSelect, pinKey, disabled = false, tab = false }) {
  const [stored, setStored] = useState(() => readPins(pinKey));
  const pins = cleanPins(sections, stored);
  const { front, groups, current, count, alert } = layoutSections(sections, { pins, active });
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  const list = useRef(null);
  const close = useCallback((refocus) => { setOpen(false); setPos(null); if (refocus) btn.current?.focus(); }, []);
  const pin = (key) => { const next = togglePin(pins, key); setStored(next); savePins(pinKey, next); };

  useLayoutEffect(() => {
    if (!open || !btn.current || !list.current) return;
    const cs = getComputedStyle(btn.current);
    const at = menuPosition(btn.current.getBoundingClientRect(), { width: list.current.offsetWidth, height: list.current.scrollHeight }, { width: window.innerWidth, height: window.innerHeight }, { align: "start" });
    setPos({ top: at.top, left: at.left, maxHeight: at.maxHeight, "--tool": cs.getPropertyValue("--tool"), "--tool-2": cs.getPropertyValue("--tool-2") });
  }, [open, stored]);
  useEffect(() => {
    if (!open) return undefined;
    const buttons = () => [...(list.current?.querySelectorAll("button:not(:disabled)") || [])];
    window.requestAnimationFrame(() => (list.current?.querySelector("[aria-current]") || buttons()[0])?.focus({ preventScroll: true }));
    const onDown = (e) => { if (!list.current?.contains(e.target) && !btn.current?.contains(e.target)) close(); };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); return; }
      const step = { ArrowDown: 1, ArrowUp: -1, Tab: e.shiftKey ? -1 : 1 }[e.key];
      const all = buttons();
      if (!step || !all.length) return;
      e.preventDefault();
      e.stopPropagation();
      all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus();
    };
    const onResize = () => close();
    window.addEventListener("mousedown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("mousedown", onDown, true); window.removeEventListener("keydown", onKey, true); window.removeEventListener("resize", onResize); };
  }, [open, close]);

  const aria = (on) => (tab ? { role: "tab", "aria-selected": on } : { "aria-current": on ? "page" : undefined });
  const badge = (value, bad) => (value ? <span className={`stab-badge${bad ? " is-alert" : ""}`}>{value}</span> : null);
  const row = (s) => {
    const isPinned = pins.includes(s.key);
    const full = !isPinned && pins.length >= MAX_PINS;
    return (
      <div key={s.key} className={`stab-row${s.key === active ? " is-active" : ""}`}>
        <button type="button" className="stab-item" aria-current={s.key === active ? "page" : undefined} onClick={() => { close(true); onSelect(s.key); }}><Icon name={s.icon} size={15} /><span>{s.label}</span>{badge(countOf(s), s.alert)}</button>
        <button type="button" className={`stab-pin${isPinned ? " is-on" : ""}`} aria-pressed={isPinned} disabled={full} onClick={() => pin(s.key)} aria-label={`${s.label}: ${isPinned ? "sabitlemeyi kaldır" : "öne sabitle"}`} title={full ? `En çok ${MAX_PINS} bölüm sabitlenir` : isPinned ? "Sabitlemeyi kaldır" : "Öne sabitle"}><Icon name="pin" size={14} /></button>
      </div>
    );
  };
  const pinnedNow = front.filter((s) => s.more);
  return (
    <>
      {front.map((s) => (
        <button key={s.key} type="button" {...aria(s.key === active)} className={s.key === active ? "is-active" : ""} disabled={disabled} onClick={() => onSelect(s.key)}><Icon name={s.icon} size={15} /> {s.label}{badge(countOf(s), s.alert)}</button>
      ))}
      <button ref={btn} type="button" {...aria(Boolean(current))} className={`stab-more${current ? " is-active" : ""}`} disabled={disabled} aria-haspopup="dialog" aria-expanded={open} aria-label={`Diğer bölümler${current ? `: ${current.label}` : ""}${count ? ` (${count})` : ""}`} onClick={() => (open ? close() : setOpen(true))}>
        <Icon name={current?.icon || "more"} size={15} /> {current?.label || "Diğer"}{current && !countOf(current) && count ? <span className={`stab-dot${alert ? " is-alert" : ""}`} /> : badge(count, alert)}<Icon name="chevronDown" size={12} />
      </button>
      {open && createPortal(
        <div ref={list} className="stab-menu" role="dialog" aria-label="Diğer bölümler" style={pos || { visibility: "hidden", top: 0, left: 0 }}>
          {groups.map((g) => <React.Fragment key={g.label}><p>{g.label}</p>{g.items.map(row)}</React.Fragment>)}
          {pinnedNow.length > 0 && <><p>Sabitlenen</p>{pinnedNow.map(row)}</>}
        </div>,
        document.body,
      )}
    </>
  );
}
