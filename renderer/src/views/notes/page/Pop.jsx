// Düğmenin yanında açılan küçük pencere (süzgeç, sütun, hücre düzenleme…).
// body'ye taşınır; ekran kenarında içeri çekilir, Escape ve dışarı tıklama kapatır.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LAYER } from "./kit";

const stack = [];

export default function Pop({ anchor, onClose, children, width = 280, label, className = "", cover = false }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || !anchor) return undefined;
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const [vw, vh] = [window.innerWidth, window.innerHeight];
      const w = Math.min(Math.max(width, cover ? r.width : 0), vw - 16);
      const h = Math.min(box.scrollHeight, vh - 16);
      const top = cover ? r.top - 1 : r.bottom + 6;
      setPos({ width: w, left: Math.max(8, Math.min(r.left, vw - w - 8)), top: Math.max(8, top + h > vh - 8 ? (cover || r.top - 6 - h < 8 ? vh - 8 - h : r.top - 6 - h) : top) });
    };
    place();
    const watch = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    watch?.observe(box);
    window.addEventListener("resize", place);
    return () => { watch?.disconnect(); window.removeEventListener("resize", place); };
  }, [anchor, width, cover]);
  useEffect(() => {
    const id = {};
    stack.push(id);
    const top = () => stack[stack.length - 1] === id;
    // İçeride açılan menü (ayrı katman) dışarısı sayılmaz.
    const onDown = (e) => { if (top() && !ref.current?.contains(e.target) && !e.target.closest?.(".tl-menu-layer, .menu__list, .modal-backdrop, .tl-modal-backdrop")) closeRef.current(); };
    const onKey = (e) => { if (e.key === "Escape" && top() && !document.querySelector(".tl-menu, .menu__list")) { e.preventDefault(); e.stopPropagation(); closeRef.current(true); } };
    document.addEventListener("mousedown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => { stack.splice(stack.indexOf(id), 1); document.removeEventListener("mousedown", onDown, true); window.removeEventListener("keydown", onKey, true); };
  }, []);
  // Yerleşmeden önce pencere gizlidir; gizli öğe odak almaz.
  const placed = Boolean(pos);
  useLayoutEffect(() => { if (placed) ref.current?.querySelector("[data-autofocus]")?.focus({ preventScroll: true }); }, [placed]);
  return createPortal(
    <div className={LAYER}>
      <div ref={ref} role="dialog" aria-label={label} className={`np-pop ${className}`} style={pos || { top: 0, left: 0, width, visibility: "hidden" }} onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body,
  );
}
/** Açık küçük pencere var mı (Escape sırası için). */
export const popOpen = () => stack.length > 0;
/** Düğme + küçük pencere: children(close). */
export function PopButton({ label, title, className = "np-tb", button, children, width, onOpen }) {
  const [anchor, setAnchor] = useState(null);
  const ref = useRef(null);
  return (
    <>
      <button ref={ref} type="button" className={`${className}${anchor ? " is-open" : ""}`} aria-label={label} title={title || label} aria-haspopup="dialog" aria-expanded={Boolean(anchor)} onClick={() => { setAnchor(anchor ? null : ref.current); onOpen?.(); }}>{button}</button>
      {anchor && <Pop anchor={anchor} label={label} width={width} onClose={(refocus) => { setAnchor(null); if (refocus) ref.current?.focus(); }}>{children(() => setAnchor(null))}</Pop>}
    </>
  );
}
