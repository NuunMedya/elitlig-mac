// Yayın grafikleri · BİÇİMLİ MAÇ EKRANLARI: maç öncesi, devre arası, maç sonu.
// Dört dizilim (themes.js · screen): panel (ortada kutu), band (boydan boya), lower (altta geniş bant), board (tabela).
import { drawContain, drawText, fitText, initialsOf } from "./canvas";
import { tile } from "./drawBugsNew";
import { drawMark, markOn } from "./drawMark";
import { plate, shape } from "./drawThemes";
import { inkOn, skinOf, themeOf } from "./themes";

const MAX_ROWS = 6;
const SIZE = { panel: { w: 1240, h: 640 }, band: { w: 1920, h: 560 }, lower: { w: 1720, h: 372 }, board: { w: 1320, h: 660 } };
/** En kalabalık yanın satır sayısı; ekran boyu buna göre kısalır. */
const rowsOf = (M) => (M.pre ? 0 : Math.max(M.home.rows.length + (M.home.more ? 1 : 0), M.away.rows.length + (M.away.more ? 1 : 0)));
function sizeOf(lay, M) {
  const b = SIZE[lay];
  const n = rowsOf(M);
  if (lay === "panel") return { w: b.w, h: 340 + (M.pre ? 128 : n ? 46 + n * 38 + 14 : 10) };
  if (lay === "board") return { w: b.w, h: 362 + (M.pre ? 128 : n ? 46 + n * 38 + 20 : 10) };
  if (lay === "lower") return { w: b.w, h: 194 + (M.pre ? 112 : n ? 30 + Math.min(4, n) * 38 + 8 : 6) };
  return b;
}
const KIND = { goal: null, yellow: "#f7c600", red: "#e02020" };
export const screenLayout = (theme, second = false) => { const t = themeOf(theme); return second ? t.screen2 : t.screen; };

/** Ekranın içeriği (saf): başlık, orta kutu, iki yanın olayları ya da maç bilgileri. */
export function screenModel(snap, kind) {
  const m = snap.match;
  const pre = kind === "pre";
  const title = pre ? "Maça doğru" : kind === "half" ? "Devre arası" : m.finished ? "Maç sonucu" : "Maç sonu";
  // Değişiklikler listeyi doldurmasın: gol ve kartlar öne alınır.
  const side = (s) => { const all = (snap.timeline || []).filter((r) => r.side === s && r.kind !== "sub"); return { rows: all.slice(-MAX_ROWS), more: Math.max(0, all.length - MAX_ROWS) }; };
  return {
    pre, title, league: pre ? "" : [m.league, m.season].filter(Boolean).join(", "),
    center: pre ? [m.time || "–"] : [String(m.homeScore), String(m.awayScore)],
    meta: pre ? [["Lig", m.league || "–"], ["Saha", m.field], ["Tarih", m.date || "–"]] : null,
    home: pre ? null : side("home"), away: pre ? null : side("away"),
  };
}

function crest(ctx, E, S, url, name, x, y, d, color) {
  if (!drawContain(ctx, E.img(url), x, y, d, d)) drawText(ctx, initialsOf(name), x + d / 2, y + d / 2 + d * 0.03, { font: S.D(d * 0.62, 800), color, align: "center" });
}
const thinOf = (S) => S.key === "cam" || S.key === "neon";
/** Sığana kadar küçülen takım adı. */
function teamName(ctx, E, S, name, x, y, room, sizes, color, align) {
  let f = null;
  for (const px of sizes) { f = S.D(thinOf(S) ? px * 0.76 : px, 800); if (E.M(name, f) <= room) break; }
  drawText(ctx, fitText(name, room, f, E.M), x, y, { font: f, color, align });
}
function eventList(ctx, E, S, list, x, y, w, align, { step = 38, color = S.text, sub = S.sub } = {}) {
  const right = align === "right";
  const f = S.F(21, 600);
  const mf = S.F(18, 700);
  list.rows.forEach((r, i) => {
    const cy = y + i * step;
    const ix = right ? x + w - 8 : x + 8;
    if (KIND[r.kind]) { ctx.fillStyle = KIND[r.kind]; ctx.fillRect(ix - 6, cy - 9, 12, 18); } else { ctx.beginPath(); ctx.arc(ix, cy, 7, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); }
    const min = `${r.minute}'`;
    drawText(ctx, min, right ? x + w - 28 : x + 28, cy + 1, { font: mf, color: sub, align });
    drawText(ctx, fitText(r.who, w - 90, f, E.M), right ? x + w - 80 : x + 80, cy + 1, { font: f, color, align });
  });
  if (list.more) drawText(ctx, `ve ${list.more} olay daha`, right ? x + w - 80 : x + 80, y + list.rows.length * step, { font: S.F(17, 600), color: sub, align });
}
function metaRow(ctx, E, S, meta, x, y, w, { color = S.text, sub = S.sub } = {}) {
  const cw = w / meta.length;
  meta.forEach(([l, v], i) => {
    const cx = x + cw * i + cw / 2;
    if (i) { ctx.fillStyle = S.line; ctx.fillRect(x + cw * i, y - 26, 1.5, 58); }
    drawText(ctx, l, cx, y - 14, { font: S.F(19, 600), color: sub, align: "center" });
    drawText(ctx, fitText(v || "–", cw - 30, S.F(28, 700), E.M), cx, y + 19, { font: S.F(28, 700), color, align: "center" });
  });
}
const scoreInk = (S) => (S.key === "neon" || S.key === "kesik" ? S.accent : S.text);

const LAYOUT = {
  panel(ctx, E, S, snap, M, { w, h }) {
    const m = snap.match;
    const head = 84;
    plate(ctx, 0, 0, w, h, S, { r: S.r });
    ctx.save(); shape(ctx, 0, 0, w, h, S, S.r); ctx.clip();
    const solid = S.bar ? S.strong : S.key === "kesik" ? S.accent : null;
    if (solid) { ctx.fillStyle = solid; ctx.fillRect(0, 0, w, head); } else { ctx.fillStyle = S.line; ctx.fillRect(40, head, w - 80, 1.5); }
    ctx.fillStyle = S.home; ctx.fillRect(0, h - 10, w / 2, 10);
    ctx.fillStyle = S.away; ctx.fillRect(w / 2, h - 10, w / 2, 10);
    ctx.restore();
    const hc = solid ? inkOn(solid) : S.text;
    drawText(ctx, M.title, 48, head / 2 + 2, { font: S.D(thinOf(S) ? 32 : 46, 800), color: hc });
    if (M.league) drawText(ctx, fitText(M.league, 600, S.F(21, 600), E.M), w - 48, head / 2 + 2, { font: S.F(21, 600), color: hc, align: "right" });
    drawMark(ctx, E, S, w / 2, 26, 64, { still: true });
    const mid = head + 128;
    const col = 240;
    crest(ctx, E, S, snap.logos.home, m.homeName, col - 64, mid - 96, 128, S.text);
    crest(ctx, E, S, snap.logos.away, m.awayName, w - col - 64, mid - 96, 128, S.text);
    const f = S.D(thinOf(S) ? 116 : 150, 800);
    if (M.pre) drawText(ctx, M.center[0], w / 2, mid + 6, { font: S.key === "klasik" ? S.D(112, 800) : f, color: scoreInk(S), align: "center" });
    else {
      M.center.forEach((v, i) => drawText(ctx, v, w / 2 + (i ? 86 : -86), mid + 6, { font: f, color: scoreInk(S), align: "center" }));
      ctx.fillStyle = S.sub; ctx.fillRect(w / 2 - 14, mid, 28, 6);
    }
    teamName(ctx, E, S, m.homeName, col, mid + 70, 390, [50, 44, 38, 33], S.text, "center");
    teamName(ctx, E, S, m.awayName, w - col, mid + 70, 390, [50, 44, 38, 33], S.text, "center");
    const y = head + 256;
    ctx.fillStyle = S.line; ctx.fillRect(40, y, w - 80, 1.5);
    if (M.pre) { metaRow(ctx, E, S, M.meta, 40, y + 64, w - 80); return; }
    if (rowsOf(M)) ctx.fillRect(w / 2, y + 24, 1.5, h - y - 58);
    eventList(ctx, E, S, M.home, 56, y + 42, w / 2 - 90, "left");
    eventList(ctx, E, S, M.away, w / 2 + 34, y + 42, w / 2 - 90, "right");
  },

  band(ctx, E, S, snap, M, { w, h }) {
    const m = snap.match;
    const bh = 300;
    const sk = bh * S.skew;
    const mk = markOn(E);
    const cw = M.pre ? 440 : mk ? 640 : 480;
    const half = (x0, x1, col, right) => {
      const p = () => { ctx.beginPath(); ctx.moveTo(x0 + (right ? sk / 2 : 0), 60); ctx.lineTo(x1 + (right ? 0 : sk / 2), 60); ctx.lineTo(x1 - (right ? 0 : sk / 2), 60 + bh); ctx.lineTo(x0 - (right ? sk / 2 : 0), 60 + bh); ctx.closePath(); };
      p(); ctx.fillStyle = S.key === "blok" || S.key === "arena" ? col : S.body; ctx.fill();
      if (S.key === "arena") { const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(right ? 0 : 1, S.deep); g.addColorStop(right ? 0.75 : 0.25, "rgba(0,0,0,0)"); p(); ctx.fillStyle = g; ctx.fill(); }
      if (S.key !== "blok" && S.key !== "arena") { ctx.fillStyle = col; ctx.fillRect(x0, 60 + bh - 10, x1 - x0, 10); }
    };
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 40; ctx.fillStyle = S.body; ctx.fillRect(0, 60, w, bh); ctx.restore();
    half(0, w / 2 - cw / 2, S.home, false);
    half(w / 2 + cw / 2, w, S.away, true);
    // Orta kutu
    const x0 = w / 2 - cw / 2;
    ctx.beginPath(); ctx.moveTo(x0 + sk / 2, 60); ctx.lineTo(x0 + cw + sk / 2, 60); ctx.lineTo(x0 + cw - sk / 2, 60 + bh); ctx.lineTo(x0 - sk / 2, 60 + bh); ctx.closePath();
    const cfill = S.key === "arena" ? "#ffffff" : S.key === "kesik" ? S.accent : S.key === "neon" || S.key === "cam" ? S.deep : S.body;
    ctx.fillStyle = cfill; ctx.fill();
    if (S.border) { ctx.strokeStyle = S.border; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 60); ctx.lineTo(w, 60); ctx.moveTo(0, 60 + bh); ctx.lineTo(w, 60 + bh); ctx.stroke(); }
    const ci = /^#/.test(cfill) ? inkOn(cfill) : S.text;
    const f = S.D(thinOf(S) ? 130 : 178, 800);
    const cy = 60 + bh / 2 + 8;
    if (S.tiles && !M.pre) M.center.forEach((v, i) => tile(ctx, S, w / 2 + (i ? (mk ? 112 : 14) : mk ? -282 : -184), 60 + 52, 170, bh - 104, v, f));
    else if (M.pre) drawText(ctx, M.center[0], w / 2, cy, { font: S.D(thinOf(S) ? 108 : 146, 800), color: ci, align: "center" });
    else { M.center.forEach((v, i) => drawText(ctx, v, w / 2 + (i ? 1 : -1) * (mk ? 200 : 112), cy, { font: f, color: ci, align: "center" })); if (!mk) { ctx.fillStyle = ci; ctx.fillRect(w / 2 - 16, cy - 8, 32, 6); } }
    // Başlık sekmesi
    const tf = S.D(thinOf(S) ? 30 : 42, 800);
    const tw = E.M(M.title, tf) + 80;
    const tFill = S.key === "kesik" ? S.deep : S.strong;
    plate(ctx, w / 2 - tw / 2, 24, tw, 62, { ...S, cut: S.cut ? 10 : 0 }, { fill: tFill, r: Math.min(12, S.r), shadow: false, border: null });
    drawText(ctx, M.title, w / 2, 57, { font: tf, color: inkOn(tFill), align: "center" });
    if (M.pre) drawMark(ctx, E, S, w / 2, -34, 62, { still: true }); else drawMark(ctx, E, S, w / 2, cy, 88, { still: true });
    const tc = (col) => (S.key === "blok" ? inkOn(col) : S.text);
    [["home", S.home, 0], ["away", S.away, 1]].forEach(([side, col, r]) => {
      const name = r ? m.awayName : m.homeName;
      const d = 170;
      crest(ctx, E, S, snap.logos[side], name, r ? w - 70 - d : 70, 60 + (bh - d) / 2, d, tc(col));
      teamName(ctx, E, S, name, r ? w - 280 : 280, 60 + bh / 2 + 3, w / 2 - cw / 2 - 280 - 50 - sk / 2, [70, 60, 50, 42, 36, 31], tc(col), r ? "right" : "left");
    });
    // Alt şerit
    const y = 60 + bh + 14;
    const line = { ...S, skew: 0, cut: 0 };
    const rows = rowsOf(M);
    if (M.pre) { plate(ctx, 200, y, w - 400, 104, line, { r: Math.min(12, S.r), shadow: false, border: null }); metaRow(ctx, E, S, M.meta, 200, y + 50, w - 400); return; }
    if (!rows) return;
    const step = rows > 5 ? 25 : rows > 4 ? 28 : 34;
    plate(ctx, 60, y, w - 120, rows * step + 24, line, { r: Math.min(12, S.r), shadow: false, border: null });
    eventList(ctx, E, S, M.home, 84, y + 12 + step / 2, w / 2 - 130, "left", { step });
    eventList(ctx, E, S, M.away, w / 2 + 46, y + 12 + step / 2, w / 2 - 130, "right", { step });
  },

  lower(ctx, E, S, snap, M, { w, h }) {
    const m = snap.match;
    const top = 58;
    const row = 136;
    const mid = top + row / 2;
    if (S.key === "cizgi") { ctx.save(); ctx.fillStyle = "rgba(6,6,10,0.78)"; ctx.fillRect(0, 0, w, h); ctx.restore(); ctx.fillStyle = S.accent; ctx.fillRect(0, 0, 8, h); } else {
      plate(ctx, S.ledge ? 24 : 0, top + row - 8, w - (S.ledge ? 48 : 0), h - top - row + 8, { ...S, cut: 0, skew: 0 }, { fill: S.ledge ? S.deep : S.body, r: [0, 0, S.r, S.r], border: null });
      plate(ctx, 0, top, w, row, S, { r: S.r, fill: S.key === "arena" ? S.deep : S.body });
      const f0 = S.D(thinOf(S) ? 26 : 36, 800);
      plate(ctx, 40, 8, E.M(M.title, f0) + 56, 58, { ...S, cut: 0 }, { fill: S.strong, r: [Math.min(8, S.r), Math.min(8, S.r), 0, 0], shadow: false, border: null });
      ctx.save(); shape(ctx, 0, top, w, row, S, S.r); ctx.clip();
      ctx.fillStyle = S.home; ctx.fillRect(0, top + row - 8, w / 2, 8); ctx.fillStyle = S.away; ctx.fillRect(w / 2, top + row - 8, w / 2, 8);
      if (S.key === "katman" || S.key === "arena") { ctx.fillStyle = "#fff"; ctx.beginPath(); const d = row * S.skew; const q = markOn(E) && !M.pre ? 210 : 150; ctx.moveTo(w / 2 - q + d / 2, top); ctx.lineTo(w / 2 + q + d / 2, top); ctx.lineTo(w / 2 + q - d / 2, top + row); ctx.lineTo(w / 2 - q - d / 2, top + row); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    }
    const white = S.key === "katman" || S.key === "arena";
    drawText(ctx, M.title, S.key === "cizgi" ? 44 : 68, 38, { font: S.D(thinOf(S) ? 26 : 36, 800), color: S.key === "cizgi" ? "#fff" : inkOn(S.strong) });
    if (M.league && S.key === "cizgi") drawText(ctx, fitText(M.league, 700, S.F(19, 600), E.M), w - 44, 38, { font: S.F(19, 600), color: S.sub, align: "right" });
    const pad = 44 + row * S.skew;
    crest(ctx, E, S, snap.logos.home, m.homeName, pad, mid - 48, 92, S.text);
    crest(ctx, E, S, snap.logos.away, m.awayName, w - pad - 92, mid - 48, 92, S.text);
    const mk = markOn(E);
    const room = w / 2 - (mk ? 245 : 190) - pad - 116;
    teamName(ctx, E, S, m.homeName, pad + 116, mid - 2, room, [58, 50, 42, 36], S.text);
    teamName(ctx, E, S, m.awayName, w - pad - 116, mid - 2, room, [58, 50, 42, 36], S.text, "right");
    const f = S.D(thinOf(S) ? 78 : 106, 800);
    const col = white ? "#101218" : scoreInk(S);
    if (M.pre) drawText(ctx, M.center[0], w / 2, mid, { font: f, color: col, align: "center" });
    else { M.center.forEach((v, i) => drawText(ctx, v, w / 2 + (i ? 1 : -1) * (mk ? 138 : 74), mid, { font: f, color: col, align: "center" })); if (!mk) { ctx.fillStyle = white ? "#7a7f8a" : S.sub; ctx.fillRect(w / 2 - 11, mid - 4, 22, 5); } }
    if (M.pre) drawMark(ctx, E, S, w / 2, top - (S.key === "katman" ? 50 : 30), S.key === "katman" ? 42 : 48, { still: true }); else drawMark(ctx, E, S, w / 2, mid - 6, 70, { still: true });
    const y = top + row;
    const o = S.ledge ? { color: S.ink, sub: "rgba(255,255,255,0.8)" } : {};
    if (M.pre) { metaRow(ctx, E, S, M.meta, 40, y + 56, w - 80, o); return; }
    eventList(ctx, E, S, { rows: M.home.rows.slice(-4), more: 0 }, 60, y + 38, w / 2 - 110, "left", o);
    eventList(ctx, E, S, { rows: M.away.rows.slice(-4), more: 0 }, w / 2 + 50, y + 38, w / 2 - 110, "right", o);
  },

  board(ctx, E, S, snap, M, { w, h }) {
    const m = snap.match;
    plate(ctx, 0, 0, w, h, S, { r: S.r });
    ctx.strokeStyle = S.line; ctx.lineWidth = 2; ctx.strokeRect(14, 14, w - 28, h - 28);
    drawMark(ctx, E, S, w / 2, -34, 62, { still: true });
    drawText(ctx, M.title, w / 2, 58, { font: S.D(46, 800), color: S.digit, align: "center" });
    if (M.league) drawText(ctx, fitText(M.league, w - 200, S.F(19, 600), E.M), w / 2, 96, { font: S.F(19, 600), color: S.sub, align: "center" });
    const y = 128;
    const th = 200;
    const f = S.D(178, 800);
    if (M.pre) {
      const cs = M.center[0].split("");
      const tw = 104;
      const total = cs.reduce((a, c) => a + (/\d/.test(c) ? tw + 10 : 36), -10);
      let x = w / 2 - total / 2;
      for (const c of cs) { if (/\d/.test(c)) { tile(ctx, S, x, y, tw, th, c, S.D(156, 800)); x += tw + 10; } else { drawText(ctx, c, x + 13, y + th / 2, { font: S.D(120, 800), color: S.digit, align: "center" }); x += 36; } }
    } else M.center.forEach((v, i) => tile(ctx, S, w / 2 + (i ? 12 : -172), y, 160, th, v, f));
    const room = w / 2 - (M.pre ? 250 : 190) - 60;
    [["home", m.homeName, 56, "left", S.home], ["away", m.awayName, w - 56, "right", S.away]].forEach(([side, name, x, align, col]) => {
      crest(ctx, E, S, snap.logos[side], name, align === "left" ? x : x - 116, y, 116, S.text);
      teamName(ctx, E, S, name, x, y + 152, room, [48, 40, 34, 29], S.text, align);
      ctx.fillStyle = col; ctx.fillRect(align === "left" ? x : x - 120, y + 184, 120, 8);
    });
    const ey = y + th + 34;
    ctx.fillStyle = S.line; ctx.fillRect(40, ey, w - 80, 2);
    if (M.pre) { metaRow(ctx, E, S, M.meta, 40, ey + 66, w - 80); return; }
    eventList(ctx, E, S, M.home, 56, ey + 42, w / 2 - 90, "left");
    eventList(ctx, E, S, M.away, w / 2 + 34, ey + 42, w / 2 - 90, "right");
  },
};

/** { size, paint(ctx), y } — draw.js panel() ile önbelleğe alınır. */
export function themedScreen(E, snap, theme, kind, { second = false } = {}) {
  const S = skinOf(theme, E.B);
  const lay = screenLayout(theme, second);
  const M = screenModel(snap, kind);
  const size = sizeOf(lay, M);
  return { size, y: lay === "lower" ? E.H - 60 - size.h : null, paint: (ctx) => LAYOUT[lay](ctx, E, S, snap, M, size) };
}
