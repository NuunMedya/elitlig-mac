// Tablolar: grafiğin çizimi (arayüzden bağımsız, testli).
//
// chartShapes(data, chart, { w, h, theme }) → { shapes, hits, plot }
//   shapes: [{ k: "path" | "line" | "rect" | "circle" | "text", a: öznitelikler, text }]
//   hits  : üzerine gelinince bilgi gösterilecek bölgeler { x, y, w, h, i } ya da { d, i }
// Aynı şekiller ekranda (React) ve yazdırmada (metin) kullanılır.
import { formatValue } from "./sheetEngine";
import { niceScale, shortNumber, valueExtent } from "./sheetCharts";

export const LIGHT_THEME = { ink: "#1f1b2e", muted: "#6b6780", grid: "#e8e6f0", axis: "#b9b6c8", paper: "#ffffff" };
export const DARK_THEME = { ink: "#f1eefb", muted: "#aaa5bd", grid: "#2f2b3d", axis: "#5b566f", paper: "#1b1925" };
const F = 11;
const widthOf = (t, size = F) => String(t).length * size * 0.56;
const cut = (t, room, size = F) => {
  const s = String(t);
  if (widthOf(s, size) <= room) return s;
  const n = Math.floor(room / (size * 0.56)) - 1;
  return n >= 1 ? `${s.slice(0, n)}…` : "";
};
const r2 = (n) => Math.round(n * 100) / 100;

/** Tepesi 4 px yuvarlak, tabanı düz dikdörtgen (dir: up | down | right | left). */
export function barPath(x, y, w, h, dir, radius = 4) {
  const r = Math.min(radius, w / 2, h / 2, dir === "up" || dir === "down" ? h : w);
  const [X, Y, W, H, R] = [x, y, w, h, Math.max(0, r)].map(r2);
  if (dir === "up") return `M${X} ${r2(Y + H)}V${r2(Y + R)}Q${X} ${Y} ${r2(X + R)} ${Y}H${r2(X + W - R)}Q${r2(X + W)} ${Y} ${r2(X + W)} ${r2(Y + R)}V${r2(Y + H)}Z`;
  if (dir === "down") return `M${X} ${Y}V${r2(Y + H - R)}Q${X} ${r2(Y + H)} ${r2(X + R)} ${r2(Y + H)}H${r2(X + W - R)}Q${r2(X + W)} ${r2(Y + H)} ${r2(X + W)} ${r2(Y + H - R)}V${Y}Z`;
  if (dir === "right") return `M${X} ${Y}H${r2(X + W - R)}Q${r2(X + W)} ${Y} ${r2(X + W)} ${r2(Y + R)}V${r2(Y + H - R)}Q${r2(X + W)} ${r2(Y + H)} ${r2(X + W - R)} ${r2(Y + H)}H${X}Z`;
  return `M${r2(X + W)} ${Y}H${r2(X + R)}Q${X} ${Y} ${X} ${r2(Y + R)}V${r2(Y + H - R)}Q${X} ${r2(Y + H)} ${r2(X + R)} ${r2(Y + H)}H${r2(X + W)}Z`;
}

const text = (x, y, t, a = {}) => ({ k: "text", a: { x: r2(x), y: r2(y), "font-size": F, ...a }, text: t });

/** Açıklama satırları: sığdıkça yan yana, sonra alt satıra. */
function legendRows(items, room) {
  const rows = [[]];
  let x = 0;
  for (const it of items) {
    const label = cut(it.name, Math.min(160, room - 20));
    const w = 14 + widthOf(label) + 14;
    if (x + w > room && rows[rows.length - 1].length) { rows.push([]); x = 0; }
    rows[rows.length - 1].push({ ...it, label, x });
    x += w;
  }
  return rows.slice(0, 3);
}

export function chartShapes(data, chart, { w, h, theme = LIGHT_THEME } = {}) {
  const T = theme;
  const shapes = [];
  const hits = [];
  const pad = 14;
  let top = pad;
  if (chart.title) {
    shapes.push(text(pad, top + 11, cut(chart.title, w - pad * 2 - 24, 14), { "font-size": 14, "font-weight": 700, fill: T.ink }));
    top += 26;
  }
  if (data.error || data.empty) {
    shapes.push(text(w / 2, h / 2, data.error ? "Kaynak bulunamadı" : "Seçili aralıkta sayı yok", { fill: T.muted, "text-anchor": "middle" }));
    return { shapes, hits, plot: null };
  }
  if (chart.type === "pie" || chart.type === "doughnut") return pieShapes(data, chart, { w, h, T, top, pad, shapes, hits });

  const series = data.series;
  if (series.length > 1 && !chart.noLegend) {
    const rows = legendRows(series.map((s) => ({ name: s.name, color: s.color })), w - pad * 2);
    rows.forEach((row, i) => row.forEach((it) => {
      const y = top + 5 + i * 17;
      if (chart.type === "line") shapes.push({ k: "line", a: { x1: pad + it.x, x2: pad + it.x + 10, y1: y, y2: y, stroke: it.color, "stroke-width": 2, "stroke-linecap": "round" } });
      else shapes.push({ k: "rect", a: { x: r2(pad + it.x), y: y - 5, width: 10, height: 10, rx: 3, fill: it.color } });
      shapes.push(text(pad + it.x + 15, y + 4, it.label, { fill: T.muted }));
    }));
    top += rows.length * 17 + 5;
  }

  const stacked = Boolean(chart.stacked) && series.length > 1;
  const { lo, hi } = valueExtent(data, stacked);
  const horizontal = chart.type === "bar";
  const n = data.cats.length;
  const style = series[0].style || {};
  const label = (v) => shortNumber(v, style);
  const roomV = horizontal ? w - 120 : h - top - 40;
  const scale = niceScale(lo, hi, Math.max(2, Math.min(6, Math.round(roomV / (horizontal ? 80 : 44)))));
  const ticksW = Math.max(...scale.ticks.map((t) => widthOf(label(t))));
  const catMax = Math.max(...data.cats.map((c) => widthOf(c)), 0);
  const left = pad + (horizontal ? Math.min(catMax, w * 0.3) : ticksW) + 8;
  const right = pad + (horizontal ? 14 : 4);
  const plot = { x: left, y: top + 4, w: Math.max(20, w - left - right), h: 0 };
  const band = plot.w / Math.max(1, n);
  // Dar bantta etiketler seyreltilir; eğik yazı kullanılmaz.
  const every = horizontal ? 1 : Math.max(1, Math.ceil((Math.min(catMax, 90) + 8) / band));
  plot.h = Math.max(20, h - plot.y - pad - 16);
  const span = scale.max - scale.min;
  const pos = (v) => (horizontal ? plot.x + ((v - scale.min) / span) * plot.w : plot.y + plot.h - ((v - scale.min) / span) * plot.h);
  const zero = pos(0);

  // Kılavuz ve eksen
  for (const t of scale.ticks) {
    const p = Math.round(pos(t)) + 0.5;
    const base = Math.abs(t) < 1e-12;
    if (horizontal) {
      shapes.push({ k: "line", a: { x1: p, x2: p, y1: plot.y, y2: plot.y + plot.h, stroke: base ? T.axis : T.grid, "stroke-width": 1 } });
      shapes.push(text(p, plot.y + plot.h + 14, label(t), { fill: T.muted, "text-anchor": "middle" }));
    } else {
      shapes.push({ k: "line", a: { x1: plot.x, x2: plot.x + plot.w, y1: p, y2: p, stroke: base ? T.axis : T.grid, "stroke-width": 1 } });
      shapes.push(text(plot.x - 8, p + 3.5, label(t), { fill: T.muted, "text-anchor": "end" }));
    }
  }
  const bandH = horizontal ? plot.h / n : 0;
  const everyH = horizontal ? Math.max(1, Math.ceil(14 / bandH)) : 1;
  data.cats.forEach((c, i) => {
    if (horizontal) {
      if (i % everyH === 0) shapes.push(text(plot.x - 8, plot.y + bandH * (i + 0.5) + 3.5, cut(c, left - pad - 8), { fill: T.muted, "text-anchor": "end" }));
      hits.push({ x: plot.x, y: plot.y + bandH * i, w: plot.w, h: bandH, i });
    } else {
      if (i % every === 0) shapes.push(text(plot.x + band * (i + 0.5), plot.y + plot.h + 14, cut(c, Math.max(band * every - 6, 24)), { fill: T.muted, "text-anchor": "middle" }));
      hits.push({ x: plot.x + band * i, y: plot.y, w: band, h: plot.h, i });
    }
  });
  const valueText = (v) => formatValue(v, style);
  const labels = Boolean(chart.labels) && n * (stacked ? 1 : series.length) <= 40;

  if (chart.type === "column" || chart.type === "bar") {
    const size = horizontal ? bandH : band;
    const group = Math.min(size * 0.72, (stacked ? 1 : series.length) * 44);
    const gap = 2;
    const one = stacked ? group : Math.max(1, (group - gap * (series.length - 1)) / series.length);
    for (let i = 0; i < n; i += 1) {
      const start = (horizontal ? plot.y : plot.x) + size * (i + 0.5) - group / 2;
      let up = 0;
      let down = 0;
      const lastUp = stacked ? series.reduce((k, s, j) => (s.values[i] > 0 ? j : k), -1) : -1;
      const lastDown = stacked ? series.reduce((k, s, j) => (s.values[i] < 0 ? j : k), -1) : -1;
      series.forEach((s, j) => {
        const v = s.values[i];
        if (v == null || v === 0) return;
        const from = stacked ? (v >= 0 ? up : down) : 0;
        const to = from + v;
        if (stacked) { if (v >= 0) up = to; else down = to; }
        const a = pos(from);
        const b = pos(to);
        const cross = stacked ? start : start + j * (one + gap);
        const round = stacked ? (v >= 0 ? j === lastUp : j === lastDown) : true;
        const len = Math.max(1, Math.abs(b - a) - (stacked && from !== 0 ? gap : 0));
        const d = horizontal
          ? barPath(v >= 0 ? b - len : b, cross, len, one, v >= 0 ? "right" : "left", round ? 4 : 0)
          : barPath(cross, v >= 0 ? b : b - len, one, len, v >= 0 ? "up" : "down", round ? 4 : 0);
        shapes.push({ k: "path", a: { d, fill: s.color }, i, j });
        if (labels && !stacked) {
          if (horizontal) shapes.push(text(b + (v >= 0 ? 5 : -5), cross + one / 2 + 3.5, valueText(v), { fill: T.ink, "text-anchor": v >= 0 ? "start" : "end", "font-size": 10 }));
          else if (widthOf(valueText(v), 10) <= one + gap + 10) shapes.push(text(cross + one / 2, v >= 0 ? b - 5 : b + 12, valueText(v), { fill: T.ink, "text-anchor": "middle", "font-size": 10 }));
        }
      });
    }
  } else {
    const xAt = (i) => (n === 1 ? plot.x + plot.w / 2 : plot.x + band * (i + 0.5));
    const base = data.cats.map(() => 0);
    const draw = [];
    series.forEach((s) => {
      const pts = [];
      s.values.forEach((v, i) => {
        if (v == null) { pts.push(null); return; }
        const b0 = stacked ? base[i] : 0;
        if (stacked) base[i] += v;
        pts.push({ x: xAt(i), y: pos(b0 + v), y0: pos(b0), v, i });
      });
      draw.push({ s, pts });
    });
    const runs = (pts) => pts.reduce((out, p) => { if (!p) out.push([]); else out[out.length - 1].push(p); return out; }, [[]]).filter((r) => r.length);
    const lineD = (r) => r.map((p, k) => `${k ? "L" : "M"}${r2(p.x)} ${r2(p.y)}`).join("");
    if (chart.type === "area") {
      for (const { s, pts } of draw) for (const r of runs(pts)) {
        if (r.length > 1) shapes.push({ k: "path", a: { d: `${lineD(r)}${[...r].reverse().map((p) => `L${r2(p.x)} ${r2(stacked ? p.y0 : zero)}`).join("")}Z`, fill: s.color, "fill-opacity": stacked ? 0.55 : 0.16 } });
      }
    }
    for (const { s, pts } of draw) for (const r of runs(pts)) {
      if (r.length > 1) shapes.push({ k: "path", a: { d: lineD(r), fill: "none", stroke: s.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" } });
      if (r.length === 1 || (chart.type === "line" && n <= 24)) for (const p of r) shapes.push({ k: "circle", a: { cx: r2(p.x), cy: r2(p.y), r: 4, fill: s.color, stroke: T.paper, "stroke-width": 2 } });
      if (labels) for (const p of r) shapes.push(text(p.x, p.y - 9, valueText(p.v), { fill: T.ink, "text-anchor": "middle", "font-size": 10 }));
    }
    hits.forEach((hit) => { hit.dots = draw.map(({ s, pts }) => pts[hit.i] && { x: pts[hit.i].x, y: pts[hit.i].y, color: s.color }).filter(Boolean); hit.cx = xAt(hit.i); });
  }
  return { shapes, hits, plot };
}

function pieShapes(data, chart, { w, h, T, top, pad, shapes, hits }) {
  const slices = data.slices;
  const legend = !chart.noLegend;
  const side = w > 300;
  const lw = legend && side ? Math.min(w * 0.42, 40 + Math.max(...slices.map((s) => widthOf(s.name))) + 44) : 0;
  const lh = legend && !side ? Math.min(3, slices.length) * 17 + 6 : 0;
  const areaW = w - pad * 2 - lw;
  const areaH = h - top - pad - lh;
  const R = Math.max(10, Math.min(areaW, areaH) / 2 - 2);
  const cx = pad + areaW / 2;
  const cy = top + areaH / 2;
  const inner = chart.type === "doughnut" ? R * 0.6 : 0;
  let a0 = -Math.PI / 2;
  const pt = (rad, a) => `${r2(cx + rad * Math.cos(a))} ${r2(cy + rad * Math.sin(a))}`;
  slices.forEach((s, i) => {
    const a1 = a0 + s.ratio * Math.PI * 2;
    let d;
    if (s.ratio > 0.9999) {
      d = `M${pt(R, 0)}A${r2(R)} ${r2(R)} 0 1 1 ${pt(R, Math.PI)}A${r2(R)} ${r2(R)} 0 1 1 ${pt(R, 0)}Z${inner ? `M${pt(inner, 0)}A${r2(inner)} ${r2(inner)} 0 1 0 ${pt(inner, Math.PI)}A${r2(inner)} ${r2(inner)} 0 1 0 ${pt(inner, 0)}Z` : ""}`;
    } else {
      const big = s.ratio > 0.5 ? 1 : 0;
      d = inner
        ? `M${pt(R, a0)}A${r2(R)} ${r2(R)} 0 ${big} 1 ${pt(R, a1)}L${pt(inner, a1)}A${r2(inner)} ${r2(inner)} 0 ${big} 0 ${pt(inner, a0)}Z`
        : `M${r2(cx)} ${r2(cy)}L${pt(R, a0)}A${r2(R)} ${r2(R)} 0 ${big} 1 ${pt(R, a1)}Z`;
    }
    shapes.push({ k: "path", a: { d, fill: s.color, stroke: T.paper, "stroke-width": 2, "stroke-linejoin": "round" } });
    hits.push({ d, i });
    a0 = a1;
  });
  if (inner && R > 46) {
    shapes.push(text(cx, cy + 1, shortNumber(data.total, data.series[0].style), { fill: T.ink, "text-anchor": "middle", "font-size": 16, "font-weight": 700 }));
    shapes.push(text(cx, cy + 16, "Toplam", { fill: T.muted, "text-anchor": "middle", "font-size": 10 }));
  }
  if (legend) {
    const pct = (s) => `%${(s.ratio * 100).toLocaleString("tr-TR", { maximumFractionDigits: s.ratio < 0.1 ? 1 : 0 })}`;
    const x = side ? w - pad - lw + 14 : pad;
    const rows = Math.min(slices.length, side ? Math.max(1, Math.floor(areaH / 19)) : 3);
    const y0 = side ? cy - (rows * 19) / 2 + 13 : h - pad - lh + 16;
    slices.slice(0, rows).forEach((s, i) => {
      const y = y0 + i * (side ? 19 : 17);
      shapes.push({ k: "rect", a: { x: r2(x), y: r2(y - 9), width: 10, height: 10, rx: 3, fill: s.color } });
      shapes.push(text(x + 16, y, cut(s.name, (side ? lw - 14 : w - pad * 2) - 62), { fill: T.muted }));
      shapes.push(text(side ? w - pad : w - pad, y, pct(s), { fill: T.ink, "text-anchor": "end", "font-weight": 600 }));
    });
  }
  return { shapes, hits, plot: null };
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
/** Yazdırma için SVG metni. */
export function chartSvg(data, chart, { w, h, theme = LIGHT_THEME } = {}) {
  const { shapes } = chartShapes(data, chart, { w, h, theme });
  const body = shapes.map(({ k, a, text: t }) => `<${k} ${Object.entries(a).map(([n, v]) => `${n}="${esc(v)}"`).join(" ")}${t != null ? `>${esc(t)}</${k}>` : "/>"}`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Inter,-apple-system,Segoe UI,Arial,sans-serif">${body}</svg>`;
}

/** Üzerine gelinen kategori / dilimin bilgisi: { title, rows: [{ name, color, text }] }. */
export function chartTip(data, chart, i) {
  if (chart.type === "pie" || chart.type === "doughnut") {
    const s = data.slices[i];
    return { title: s.name, rows: [{ name: data.series[0].name, color: s.color, text: `${formatValue(s.value, data.series[0].style)} · %${(s.ratio * 100).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}` }] };
  }
  return { title: data.cats[i], rows: data.series.filter((s) => s.values[i] != null).map((s) => ({ name: s.name, color: s.color, text: formatValue(s.values[i], s.style) })) };
}
