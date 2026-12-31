// Blok düzenleyicinin açılan katmanları: ekleme menüsü, blok menüsü, seçim çubuğu, bağlantı ve tarih kutusu.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Glyph from "./icons";
import { HIGHLIGHTS } from "./blockInline";
import { TONES, TURN_TYPES } from "./blockCore";
import { dueKey } from "./noteBase";

/** Ekrana sığacak biçimde bir dikdörtgenin yanına yerleşen katman. */
export const Layer = ({ rect, children, className = "", onClose, above = false, label, role, focusFirst = false }) => {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  const { left, top, bottom } = rect;
  // Her çizimde ölçülür: içerik (arama sonucu, açılan bölüm) boyu değiştirir. Aynı konumda durum değişmez.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const box = ref.current.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    const x = Math.max(8, Math.min(left, vw - box.width - 8));
    const below = bottom + 6;
    const over = top - box.height - 8;
    const y = above ? (over > 8 ? over : below) : below + box.height < vh - 8 || over < 8 ? Math.min(below, Math.max(8, vh - box.height - 8)) : over;
    // Karşılaştırma setState'ten önce: hızlı yazarken aynı konum için güncelleme kuyruğa girmesin (sonsuz döngü sayılıyordu).
    if (!pos || Math.abs(pos.x - x) > 0.5 || Math.abs(pos.y - y) > 0.5) setPos({ x, y });
  });
  useEffect(() => {
    if (!onClose) return undefined;
    const down = (e) => { if (!ref.current?.contains(e.target)) onClose(); };
    const key = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(true); } };
    document.addEventListener("mousedown", down, true);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("mousedown", down, true); document.removeEventListener("keydown", key, true); };
  }, [onClose]);
  useEffect(() => { if (focusFirst) ref.current?.querySelector("button,input,select")?.focus(); }, [focusFirst]);
  const move = (e) => {
    if (!focusFirst || !["ArrowDown", "ArrowUp"].includes(e.key) || e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
    e.preventDefault();
    const list = [...ref.current.querySelectorAll("button:not(:disabled)")];
    const i = list.indexOf(document.activeElement);
    list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
  };
  return createPortal(
    <div ref={ref} className={`bk-layer tl-layer ${className}`} role={role} aria-label={label} style={pos ? { left: pos.x, top: pos.y } : { left: 0, top: 0, opacity: 0 }} onKeyDown={move}>{children}</div>,
    document.body,
  );
};

/** "/", "[[" ve "@" menüsü; klavyeyi düzenleyici yönetir. */
export const PickMenu = ({ rect, items, index, onPick, onHover, title, onClose }) => {
  const list = useRef(null);
  useLayoutEffect(() => { list.current?.querySelector(".is-active")?.scrollIntoView?.({ block: "nearest" }); }, [index]);
  let group = null;
  return (
    <Layer rect={rect} className="bk-pick" role="listbox" label={title} onClose={onClose}>
      <div ref={list} className="bk-pick__list">
        {!items.length && <p className="bk-muted bk-pick__none">Eşleşme yok</p>}
        {items.map((it, i) => {
          const head = it.group && it.group !== group ? it.group : null;
          group = it.group || group;
          return (
            <React.Fragment key={it.key}>
              {head && <span className="bk-pick__head">{head}</span>}
              <button type="button" role="option" aria-selected={i === index} className={`bk-item${i === index ? " is-active" : ""}`} onMouseMove={() => i !== index && onHover(i)} onMouseDown={(e) => { e.preventDefault(); onPick(it); }}>
                <span className="bk-item__ic">{it.emoji || <Glyph name={it.icon} size={16} />}</span>
                <span className="bk-item__label">{it.label}</span>
                {it.hint && <small>{it.hint}</small>}
              </button>
            </React.Fragment>
          );
        })}
      </div>
    </Layer>
  );
};

export const Item = ({ icon, label, hint, danger, active, onClick, disabled }) => (
  <button type="button" role="menuitem" className={`bk-item${danger ? " is-danger" : ""}${active ? " is-on" : ""}`} onClick={onClick} disabled={disabled}>
    <span className="bk-item__ic"><Glyph name={icon} size={15} /></span><span className="bk-item__label">{label}</span>{hint && <small>{hint}</small>}
  </button>
);

export const TurnGrid = ({ current, onPick, nested }) => (
  <div className="bk-turn" role="group" aria-label="Türünü değiştir">
    {TURN_TYPES.filter((t) => !nested || !["toggle", "callout"].includes(t.key)).map((t) => <button key={t.key} type="button" className={current === t.key ? "is-on" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(t.key)} title={t.label} aria-label={t.label}><Glyph name={t.icon} size={16} /></button>)}
  </div>
);

export const ToneRow = ({ block, onTone, onIcon }) => (
  <>
    <div className="bk-tones" role="group" aria-label="Kutu rengi">{TONES.map((t) => <button key={t.key} type="button" className={`tone-${t.key}`} onClick={() => onTone(t.key)} title={t.label} aria-label={t.label}>{t.icon}</button>)}</div>
    <div className="bk-emojis" role="group" aria-label="Kutu simgesi">{["💡", "📌", "⚽", "🏆", "📣", "🔥", "⭐", "❗", "❓", "📞", "💰", "🎯"].map((e) => <button key={e} type="button" className={block.icon === e ? "is-on" : ""} onClick={() => onIcon(e)}>{e}</button>)}</div>
  </>
);

export const DueBox = ({ value, onChange }) => {
  const [draft, setDraft] = useState(value ? value.replace(" ", "T") : "");
  const now = new Date();
  const day = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
  const quick = [["Bugün", day(0)], ["Yarın", day(1)], ["Pazartesi", day(((8 - now.getDay()) % 7) || 7)], ["Gelecek hafta", day(7)]];
  return (
    <div className="bk-due-box">
      {quick.map(([label, d]) => <Item key={label} icon="date" label={label} hint={d.toLocaleDateString("tr-TR", { day: "numeric", month: "short" })} onClick={() => onChange(dueKey(d))} />)}
      <form onSubmit={(e) => { e.preventDefault(); if (draft) onChange(draft.length > 10 ? draft.slice(0, 16).replace("T", " ") : draft); }}>
        <input type="datetime-local" value={draft.length === 10 ? `${draft}T12:00` : draft} onChange={(e) => setDraft(e.target.value)} aria-label="Tarih ve saat" />
        <button type="submit" className="bk-btn bk-btn--text" disabled={!draft}>Ayarla</button>
      </form>
      {value && <Item icon="trash" label="Tarihi kaldır" danger onClick={() => onChange("")} />}
    </div>
  );
};

const fixHref = (v) => {
  const t = v.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(t)) return t;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return `mailto:${t}`;
  return /^[a-z][\w+.-]*:/i.test(t) || !/\./.test(t) ? "" : `https://${t}`;
};
export { fixHref };

/** Seçili metnin üstünde yüzen çubuk. */
export const SelectionBar = ({ bar, marks, type, nested, onMark, onTurn, onLink, onClose }) => {
  const [mode, setMode] = useState(bar.mode || "");
  const [href, setHref] = useState(marks.a || "");
  const [bad, setBad] = useState(false);
  const keep = (e) => { if (e.target.tagName !== "INPUT") e.preventDefault(); };
  if (mode === "link") {
    return (
      <Layer rect={bar.rect} above className="bk-bar bk-bar--link" label="Bağlantı" onClose={onClose}>
        <form onSubmit={(e) => { e.preventDefault(); const h = fixHref(href); if (href.trim() && !h) { setBad(true); return; } onLink(h); }}>
          <input autoFocus value={href} onChange={(e) => { setHref(e.target.value); setBad(false); }} placeholder="Web adresi ya da e-posta" aria-label="Bağlantı adresi" aria-invalid={bad} />
          <button type="submit" className="bk-btn bk-btn--text">Uygula</button>
          {marks.a && <button type="button" className="bk-btn" onClick={() => onLink("")} aria-label="Bağlantıyı kaldır" title="Bağlantıyı kaldır"><Glyph name="unlink" size={15} /></button>}
        </form>
        {bad && <p className="bk-bar__err" role="alert">Geçerli bir adres yazın (ör. elitlig.com).</p>}
      </Layer>
    );
  }
  const B = ({ k, icon, label }) => <button type="button" className={`bk-btn${marks[k] ? " is-on" : ""}`} onClick={() => onMark(k, marks[k] ? null : true)} aria-pressed={Boolean(marks[k])} aria-label={label} title={label}><Glyph name={icon} size={15} /></button>;
  return (
    <Layer rect={bar.rect} above className="bk-bar" role="toolbar" label="Seçili metin">
      <div onMouseDown={keep} role="presentation">
        {type && <button type="button" className={`bk-btn bk-btn--text${mode === "turn" ? " is-on" : ""}`} onClick={() => setMode(mode === "turn" ? "" : "turn")} aria-expanded={mode === "turn"}>{TURN_TYPES.find((t) => t.key === type)?.label || "Tür"} <Glyph name="chevron" size={13} /></button>}
        <B k="b" icon="bold" label="Kalın" /><B k="i" icon="italic" label="İtalik" /><B k="s" icon="strike" label="Üstü çizili" /><B k="c" icon="code" label="Kod" />
        <button type="button" className={`bk-btn${marks.a ? " is-on" : ""}`} onClick={() => setMode("link")} aria-label="Bağlantı" title="Bağlantı"><Glyph name="link" size={15} /></button>
        <button type="button" className={`bk-btn${marks.h ? " is-on" : ""}`} onClick={() => setMode(mode === "color" ? "" : "color")} aria-expanded={mode === "color"} aria-label="Vurgu rengi" title="Vurgu rengi"><Glyph name="mark" size={15} /></button>
      </div>
      {mode === "color" && <div className="bk-colors" onMouseDown={keep} role="group" aria-label="Vurgu rengi">{HIGHLIGHTS.map((h) => <button key={h.key} type="button" className={`bk-hl is-${h.key}${marks.h === h.key ? " is-on" : ""}`} onClick={() => onMark("h", h.key)} aria-label={h.label} title={h.label}>A</button>)}<button type="button" onClick={() => onMark("h", null)} aria-label="Vurguyu kaldır" title="Vurguyu kaldır"><Glyph name="x" size={13} /></button></div>}
      {mode === "turn" && <TurnGrid current={type} nested={nested} onPick={onTurn} />}
    </Layer>
  );
};
