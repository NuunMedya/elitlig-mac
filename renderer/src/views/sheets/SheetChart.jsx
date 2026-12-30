// Tablolar: ızgaranın üstündeki canlı grafik kartı. Aralık değişince grafik de
// değişir; kart sürüklenerek taşınır, köşesinden boyutlanır, üzerine gelince
// değerler görünür, çift tıklayınca ayarları açılır.
import React, { useMemo, useRef, useState } from "react";
import { DARK_THEME, LIGHT_THEME, MIN_H, MIN_W, chartData, chartShapes, chartTip } from "./lib";
import { SIcon } from "./sheetUi";

export function ChartView({ data, chart, w, h, dark, onHover = null, active = null }) {
  const theme = dark ? DARK_THEME : LIGHT_THEME;
  const { shapes, hits, plot } = useMemo(() => chartShapes(data, chart, { w, h, theme }), [data, chart, w, h, theme]);
  const hit = active != null ? hits.find((x) => x.i === active) : null;
  return (
    <svg className="sxc__svg" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={chart.title || "Grafik"}>
      {hit?.x != null && plot && !hit.dots && <rect x={hit.x} y={hit.y} width={hit.w} height={hit.h} fill={theme.ink} opacity="0.05" />}
      {hit?.dots && <line x1={hit.cx} x2={hit.cx} y1={plot.y} y2={plot.y + plot.h} stroke={theme.axis} strokeWidth="1" />}
      {shapes.map(({ k: Tag, a, text }, i) => (
        <Tag key={i} {...Object.fromEntries(Object.entries(a).map(([n, v]) => [n.replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v]))}>{text}</Tag>
      ))}
      {hit?.dots?.map((d, i) => <circle key={`d${i}`} cx={d.x} cy={d.y} r="5" fill={d.color} stroke={theme.paper} strokeWidth="2" />)}
      {onHover && hits.map((x) => (x.d
        ? <path key={x.i} d={x.d} fill="transparent" onPointerEnter={() => onHover(x.i)} onPointerLeave={() => onHover(null)} />
        : <rect key={x.i} x={x.x} y={x.y} width={x.w} height={x.h} fill="transparent" onPointerEnter={() => onHover(x.i)} onPointerLeave={() => onHover(null)} />))}
    </svg>
  );
}

export default function SheetChart({ book, evaluator, si, chart, dark, zoom, readOnly, selected, box = null, onBox: setBox, onSelect, onChange, onEdit, onMenu, onDelete }) {
  const data = useMemo(() => chartData(book, evaluator, chart, si), [book, evaluator, chart, si]);
  const [hover, setHover] = useState(null);
  const [tip, setTip] = useState(null);
  // box: sürüklerken geçici { dx, dy, w, h }. Dondurma çizgisini aşan grafik iki
  // bölmede birden çizildiği için üst bileşende tutulur.
  const drag = useRef(null);
  const boxRef = useRef(null);
  const w = box?.w ?? chart.w;
  const h = box?.h ?? chart.h;

  const start = (e, mode) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect();
    if (readOnly) return;
    drag.current = { mode, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const mx = (e.clientX - d.x) / zoom;
    const my = (e.clientY - d.y) / zoom;
    if (!d.on && Math.hypot(mx, my) < 3) return;
    d.on = true;
    setHover(null);
    const next = d.mode === "move" ? { dx: mx, dy: my, w: chart.w, h: chart.h } : { dx: 0, dy: 0, w: Math.max(MIN_W, Math.min(1600, Math.round(chart.w + mx))), h: Math.max(MIN_H, Math.min(1200, Math.round(chart.h + my))) };
    boxRef.current = next;
    setBox(next);
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    const b = boxRef.current;
    setBox(null);
    onChange(d.mode === "move" ? { move: { dx: b.dx, dy: b.dy } } : { w: b.w, h: b.h });
  };
  const onKey = (e) => {
    e.stopPropagation();
    const step = e.shiftKey ? 20 : 4;
    const arrows = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if ((e.key === "Delete" || e.key === "Backspace") && !readOnly) { e.preventDefault(); onDelete(); }
    else if (e.key === "Enter" && !readOnly) { e.preventDefault(); onEdit(); }
    else if (e.key === "Escape") onSelect(false);
    else if (arrows[e.key] && !readOnly) { e.preventDefault(); onChange({ move: { dx: arrows[e.key][0], dy: arrows[e.key][1] } }); }
  };
  const info = hover != null && !data.empty && !data.error ? chartTip(data, chart, hover) : null;
  return (
    <div className={`sxc ${selected ? "is-selected" : ""} ${readOnly ? "is-readonly" : ""}`} tabIndex={0} role="group" aria-label={`Grafik: ${chart.title || "adsız"}`}
      style={{ width: w, height: h, transform: box ? `translate(${box.dx}px, ${box.dy}px)` : undefined }}
      onPointerDown={(e) => start(e, "move")} onPointerMove={(e) => { move(e); if (!drag.current) { const r = e.currentTarget.getBoundingClientRect(); setTip({ x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom }); } }} onPointerUp={end} onPointerCancel={end} onPointerLeave={() => setTip(null)}
      onDoubleClick={() => !readOnly && onEdit()} onKeyDown={onKey}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onSelect(); if (!readOnly) onMenu({ left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY }); }}>
      <ChartView data={data} chart={chart} w={w} h={h} dark={dark} active={hover} onHover={setHover} />
      {data.error && <p className="sxc__error">{data.error}</p>}
      {data.hiddenSeries > 0 && <span className="sxc__hint">İlk 8 seri gösteriliyor</span>}
      {!readOnly && (
        <button type="button" className="sxc__menu" aria-label="Grafik seçenekleri" onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { onSelect(); const r = e.currentTarget.getBoundingClientRect(); onMenu({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }); }}><SIcon name="more" /></button>
      )}
      {!readOnly && <span className="sxc__resize" onPointerDown={(e) => start(e, "size")} onPointerMove={(e) => { e.stopPropagation(); move(e); }} onPointerUp={(e) => { e.stopPropagation(); end(); }} />}
      {info && tip && !box && (
        <div className="sxc__tip" style={{ left: tip.x > w * 0.6 ? undefined : tip.x + 14, right: tip.x > w * 0.6 ? w - tip.x + 14 : undefined, top: Math.max(6, Math.min(tip.y, h - 30 - info.rows.length * 18)) }}>
          <b>{info.title}</b>
          {info.rows.map((r) => <span key={r.name}><i style={{ background: r.color }} />{r.name}<em>{r.text}</em></span>)}
        </div>
      )}
    </div>
  );
}
