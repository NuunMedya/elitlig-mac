// Yayın grafikleri · TEMALI skorbord, altyazı ve röportaj bandı (themes.js).
import { clockText, lowerColor, periodLabel } from "../scorebug";
import { drawAvatar, drawContain, drawCover, drawText, fitText, imgReady, initialsOf, roundRect, shortenName } from "./canvas";
import { snapshotClockMs } from "./snapshot";
import { drawMark } from "./drawMark";
import { easeOut, inkOn, skinOf } from "./themes";
import { bugWide, rowNew, stackNew } from "./drawBugsNew";

/* ───────── ortak parçalar ───────── */

/** Kutu (eğik temada paralelkenar). */
export function shape(ctx, x, y, w, h, S, r = S.r) {
  if (S.cut) {
    const c = Math.min(S.cut, h * 0.3, w * 0.2);
    ctx.beginPath();
    ctx.moveTo(x + c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - c); ctx.lineTo(x + w - c, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + c); ctx.closePath();
    return;
  }
  if (!S.skew) { roundRect(ctx, x, y, w, h, r); return; }
  const d = h * S.skew;
  ctx.beginPath();
  ctx.moveTo(x + d, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - d, y + h); ctx.lineTo(x, y + h); ctx.closePath();
}
export function plate(ctx, x, y, w, h, S, { fill = S.body, r = S.r, shadow = true, border = S.border } = {}) {
  ctx.save();
  if (shadow) { ctx.shadowColor = S.shadow; ctx.shadowBlur = 26; ctx.shadowOffsetY = 8; }
  shape(ctx, x, y, w, h, S, r);
  ctx.fillStyle = fill; ctx.fill();
  ctx.restore();
  if (border) {
    ctx.save();
    shape(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, S, Array.isArray(r) ? r : Math.max(0, r - 0.75));
    ctx.strokeStyle = border; ctx.lineWidth = S.glow ? 2 : 1.5;
    if (S.glow && shadow) { ctx.shadowColor = S.glow; ctx.shadowBlur = 16; }
    ctx.stroke();
    if (S.inset && h > 60) { shape(ctx, x + 6, y + 6, w - 12, h - 12, S, 0); ctx.shadowBlur = 0; ctx.strokeStyle = S.inset; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.restore();
  }
}
/** Kutusuz tema: yazının arkasına yumuşak karartma. */
export function scrim(ctx, x, y, w, h, a = 0.62) {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, `rgba(6,6,10,${a})`); g.addColorStop(0.72, `rgba(6,6,10,${a * 0.78})`); g.addColorStop(1, "rgba(6,6,10,0)");
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}
export const sideCol = (S, side) => (side === "home" ? S.home : side === "away" ? S.away : S.accent);

/* ───────── skorbord ───────── */

/** Küçük olay satırı (kart, değişiklik; gol kartı kapalıysa gol). */
function eventRow(ctx, E, S, ev, x, y) {
  const k = ev.scale || 1;
  if (k !== 1) { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); eventRow(ctx, E, S, { ...ev, scale: 1 }, 0, 0); ctx.restore(); return; }
  const f = S.D(21, 800);
  const tw = E.M(ev.label, f, 0.4) + 28;
  const nf = S.F(17, 700);
  const nw = ev.player ? E.M(ev.player, nf) + 32 : 0;
  const col = lowerColor(ev.kind);
  if (S.key === "cizgi") scrim(ctx, x, y, tw + nw + 60, 34);
  else plate(ctx, x, y, tw + nw, 34, S, { r: S.key === "cam" ? 17 : S.r });
  ctx.save(); shape(ctx, x, y, tw + nw, 34, S, S.key === "cam" ? 17 : S.r); ctx.clip();
  ctx.fillStyle = col; ctx.fillRect(x, y, S.key === "cizgi" ? 4 : tw, 34);
  ctx.restore();
  drawText(ctx, ev.label, x + 14, y + 18, { font: f, color: S.key === "cizgi" ? "#fff" : inkOn(col), spacing: 0.4 });
  if (ev.player) drawText(ctx, ev.player, x + tw + 14, y + 18, { font: nf, color: S.text });
}

export function clockParts(snap, now) {
  const m = snap.match;
  return m.finished ? { main: "Maç sonu", sub: "" } : { main: clockText(snapshotClockMs(m.clock, now)), sub: periodLabel(m.period).replace("YARI", "yarı").replace("UZATMA", "Uzatma") };
}

/** Temalı skorbord; dönüş kapladığı kutu. variant: scoreboard | scoreboardv2 | bottomboard. */
export function drawThemedBug(ctx, E, snap, theme, { lift = 0 } = {}) {
  const S = skinOf(theme, E.B);
  const v = snap.variant;
  ctx.save();
  const box = v === "bottomboard" ? bugWide(ctx, E, S, snap, { bottom: E.H - 50 - lift })
    : v === "scoreboardv2" ? stackNew(ctx, E, S, snap, { x: 56, y: 44 })
      : rowNew(ctx, E, S, snap, { x: 56, y: 40 });
  if (snap.event?.label) {
    if (v === "bottomboard") eventRow(ctx, E, S, snap.event, box.x, box.top - 44);
    else eventRow(ctx, E, S, snap.event, box.x, box.y + box.h + 10);
  }
  ctx.restore();
  return box;
}

/* ───────── altyazı ───────── */

export { drawThemedTicker, themedTickerLift, tickerGeo } from "./drawTickerPack";
/** "GOL KRALLIĞI" → "Gol krallığı". */
const sentence = (s) => { const t = String(s || "").toLocaleLowerCase("tr-TR"); return t.charAt(0).toLocaleUpperCase("tr-TR") + t.slice(1); };

/* ───────── röportaj bandı ───────── */

/** Temalı bant kutuları (saf): solda başlık, konuklar yan yana. */
export function themedInterviewLayout(iv, { W = 1920, H = 1080, lift = 0, theme = "cam", measure, S }) {
  const people = (iv.people || []).slice(0, 4);
  const n = Math.max(1, people.length);
  const size = n > 2 ? 30 : n === 2 ? 36 : 46;
  const nf = S.D(theme === "cam" ? size * 0.74 : size, 700);
  const mf = S.F(n > 2 ? 16 : 19, 600);
  const h = n > 2 ? 96 : 116;
  const photo = theme === "cam" || theme === "cizgi" ? h - 28 : h;
  const maxW = (W - 160) / n - 14;
  const cells = people.map((p) => {
    const sub = [p.role, p.team].filter(Boolean).join(", ");
    const w = Math.min(maxW, Math.max(260, photo + 44 + Math.max(measure(p.name, nf), measure(sub, mf)) + 40 + h * (S.skew || 0) * 2));
    return { p, sub, w };
  });
  let x = 80;
  const y = H - 74 - lift - h;
  for (const c of cells) { c.x = x; x += c.w + 14; }
  return { cells, y, h, photo, nf, mf, titleY: y - 46 };
}

export function drawThemedInterview(ctx, E, snap, theme, { lift = 0 } = {}) {
  const S = skinOf(theme, E.B);
  const iv = snap.interview;
  const L = themedInterviewLayout(iv, { W: E.W, H: E.H, lift, theme: S.key, measure: E.M, S });
  if (!L.cells.length) return;
  const t = (d) => easeOut((E.now - (iv.since || 0) - d) / 520);
  ctx.save();
  L.cells.forEach((c, i) => {
    const e = t(i * 110);
    if (e <= 0) return;
    const { x, w, p } = c;
    const { y, h, photo } = L;
    const col = sideCol(S, p.side);
    const img = E.img(p.image);
    const crest = p.side === "home" ? E.img(snap.logos.home) : p.side === "away" ? E.img(snap.logos.away) : null;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, e * 1.4);
    ctx.beginPath(); ctx.rect(x - 60, y - 40, (w + 120) * e, h + 90); ctx.clip();
    let tx;
    if (S.key === "cizgi") {
      scrim(ctx, x - 40, y - (i ? 0 : 48), w + 60, h + (i ? 0 : 48), i ? 0.4 : 0.68);
      ctx.fillStyle = col; ctx.fillRect(x, y + 8, 5, h - 16);
      tx = x + 24;
      if (imgReady(img)) { drawAvatar(ctx, { x: tx, y: y + 16, d: h - 32, photo: img, bg: S.deep, ring: "#fff", ringW: 2 }); tx += h - 10; }
    } else if (S.key === "cam") {
      plate(ctx, x, y, w, h, S, { r: h / 2 });
      drawAvatar(ctx, { x: x + 14, y: y + 14, d: photo, photo: img, crest, initials: initialsOf(p.name), bg: "rgba(255,255,255,0.12)", ring: col, ringW: 4, family: "Inter, sans-serif" });
      tx = x + 14 + photo + 22;
    } else {
      plate(ctx, x, y, w, h, S);
      ctx.save(); shape(ctx, x, y, w, h, S); ctx.clip();
      const pw = photo + (S.skew ? h * S.skew : 0);
      ctx.fillStyle = col; ctx.fillRect(x, y, pw, h);
      if (!drawCover(ctx, img, x, y, pw, h) && !drawContain(ctx, crest, x + 18, y + 18, pw - 36, h - 36)) drawText(ctx, initialsOf(p.name), x + pw / 2, y + h / 2, { font: S.D(48, 800), color: inkOn(col), align: "center" });
      ctx.fillStyle = col; ctx.fillRect(x + pw, y, 6, h);
      if (S.key === "blok") { ctx.fillStyle = S.body2; ctx.fillRect(x + pw + 6, y + h * 0.62, w, h); }
      ctx.restore();
      tx = x + pw + 28;
    }
    const room = x + w - tx - 24 - h * S.skew;
    const name = E.M(p.name, L.nf) > room ? shortenName(p.name) : p.name;
    drawText(ctx, fitText(name, room, L.nf, E.M), tx, y + h * (c.sub ? (S.key === "blok" ? 0.34 : 0.39) : 0.52), { font: L.nf, color: S.text });
    if (c.sub) drawText(ctx, fitText(c.sub, room, L.mf, E.M), tx, y + h * (S.key === "blok" ? 0.82 : 0.71), { font: L.mf, color: S.sub });
    ctx.restore();
  });
  // Başlık ve sponsor
  const titleFill = S.key === "blok" || S.ledge ? S.strong : S.key === "arena" || S.cut ? S.accent : S.body;
  const title = sentence(iv.title || "Röportaj");
  const tf = S.F(18, 700);
  const tw = E.M(title, tf) + 32;
  const mk = drawMark(ctx, E, S, 118, L.titleY + 6, 36);
  const x0 = mk ? 172 : 80;
  ctx.save();
  ctx.globalAlpha *= t(180);
  if (S.key !== "cizgi") plate(ctx, x0, L.titleY, tw, 36, S, { fill: titleFill, r: S.key === "cam" ? 18 : S.glow ? 8 : 0, shadow: false });
  drawText(ctx, title, x0 + (S.key === "cizgi" ? 22 : 16), L.titleY + 19, { font: tf, color: S.key === "cizgi" ? "#fff" : /^#/.test(titleFill) ? inkOn(titleFill) : "#fff" });
  if (iv.sponsor) {
    const sx = x0 + tw + 12;
    roundRect(ctx, sx, L.titleY, 126, 36, S.key === "cam" ? 12 : 2); ctx.fillStyle = "#fff"; ctx.fill();
    if (!drawContain(ctx, E.img(iv.sponsor.logo), sx + 10, L.titleY + 5, 106, 26)) drawText(ctx, fitText(iv.sponsor.name, 106, S.F(14, 700), E.M), sx + 63, L.titleY + 19, { font: S.F(14, 700), color: "#101218", align: "center" });
  }
  ctx.restore();
  ctx.restore();
}
