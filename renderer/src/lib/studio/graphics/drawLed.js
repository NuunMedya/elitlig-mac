// Yayın grafikleri · LED EKRAN: her paketin kendi zemini ve skor tabelası; gol, kart ve değişiklikte
// ekranı kaplayan bildirim; metin, saat, geri sayım ve sponsor içeriği için aynı zemin.
// LED uzaktan okunur: az öğe, büyük yazı. Basık ekranlarda (şerit LED) öğeler küçülür, üst satır kalkar.
import { clockText, periodLabel } from "../scorebug";
import { drawContain, drawCover, drawText, fitText, imgReady, initialsOf } from "./canvas";
import { tile } from "./drawBugsNew";
import { plate, shape } from "./drawThemes";
import { snapshotClockMs } from "./snapshot";
import { airing, easeOut, inkOn, normalizeThemes, skinOf } from "./themes";

/** Paketin LED renkleri ve yazı tipi; paket yoksa null (elle seçilen renkler geçerli). */
export function ledLook(snap) {
  if (!snap?.package || !snap.branding) return null;
  const B = snap.brandingFor?.led || snap.branding;
  const S = skinOf(normalizeThemes(snap.themes).scorebug, B);
  const light = Boolean(B.light);
  return { S, B, text: light ? "#101218" : S.ink, bg: light ? "#ffffff" : B.palette.p900, band: S.strong, bandText: inkOn(S.strong), font: (px, weight = 800) => S.D(px, weight) };
}

const HOLD_MS = 7000; // bildirim LED'i en çok bu kadar kaplar
const TAU = Math.PI * 2;
const thin = (S) => S.key === "cam" || Boolean(S.glow) || S.key === "klasik";
const a2 = (hex, a) => { const m = /^#([0-9a-f]{6})$/i.exec(String(hex || "")); return m ? `rgba(${[0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).join(",")},${a})` : hex; };
function glow(ctx, x, y, r, col, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, a2(col, a)); g.addColorStop(1, a2(col, 0));
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
const wash = (ctx, x0, y0, x1, y1, stops, W, H) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
/** Işıklı çizgi (gölge yerine katmanlı çizgi: LED penceresi her karede çizer). */
function tube(ctx, path, col, w) {
  for (const [k, a] of [[7, 0.1], [4, 0.16], [2, 0.3], [1, 1]]) { path(); ctx.strokeStyle = a2(col, a); ctx.lineWidth = w * k; ctx.stroke(); }
}

/** Paketin zemini. c1 / c2: iki yanın rengi (tabelada takımlar, öteki içerikte paketin renkleri). */
function backdrop(ctx, W, H, L, now, c1, c2) {
  const { S } = L;
  const t = now / 1000;
  ctx.fillStyle = L.bg; ctx.fillRect(0, 0, W, H);
  switch (S.key) {
    case "cam": {
      const r = Math.max(H * 0.85, 520);
      glow(ctx, W * (0.16 + 0.03 * Math.sin(t / 5)), H * 0.3, r, c1, 0.6);
      glow(ctx, W * (0.84 + 0.03 * Math.cos(t / 6)), H * 0.72, r, c2, 0.55);
      glow(ctx, W * 0.5, H * (1.05 + 0.05 * Math.sin(t / 4)), r * 0.8, S.accent, 0.3);
      break;
    }
    case "neon": {
      glow(ctx, W / 2, H * 0.46, W * 0.42, S.accent, 0.2);
      const hy = H * 0.72;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, hy, W, H - hy); ctx.clip();
      ctx.lineWidth = 2;
      for (let i = -14; i <= 14; i += 1) { ctx.beginPath(); ctx.moveTo(W / 2 + i * 46, hy); ctx.lineTo(W / 2 + i * 230, H); ctx.strokeStyle = a2(S.accent, 0.3); ctx.stroke(); }
      for (let i = 0; i < 7; i += 1) { const q = ((i + (t * 0.25) % 1) / 7) ** 2; ctx.strokeStyle = a2(S.accent, 0.1 + 0.4 * q); ctx.beginPath(); ctx.moveTo(0, hy + (H - hy) * q); ctx.lineTo(W, hy + (H - hy) * q); ctx.stroke(); }
      ctx.restore();
      tube(ctx, () => { ctx.beginPath(); ctx.moveTo(0, hy); ctx.lineTo(W, hy); }, S.accent, 2.5);
      break;
    }
    case "kesik": {
      glow(ctx, W / 2, H / 2, W * 0.5, S.accent, 0.17);
      ctx.strokeStyle = a2(S.accent, 0.09); ctx.lineWidth = 2;
      for (let x = -H; x < W + H; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H, H); ctx.moveTo(x, H); ctx.lineTo(x + H, 0); ctx.stroke(); }
      const m = 26;
      ctx.lineWidth = 4; ctx.strokeStyle = S.accent; shape(ctx, m, m, W - m * 2, H - m * 2, { ...S, cut: 44 }, 0); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.strokeStyle = a2(S.accent, 0.5); shape(ctx, m + 14, m + 14, W - m * 2 - 28, H - m * 2 - 28, { ...S, cut: 38 }, 0); ctx.stroke();
      break;
    }
    case "tabela": {
      glow(ctx, W / 2, H * 0.45, W * 0.55, S.digit, 0.11);
      ctx.fillStyle = "rgba(255,246,226,0.055)";
      for (let y = 14; y < H; y += 24) for (let x = 14; x < W; x += 24) ctx.fillRect(x, y, 7, 7);
      break;
    }
    case "arena": {
      wash(ctx, 0, 0, W, H, [[0, a2(c1, 0.5)], [0.5, a2(S.strong, 0.25)], [1, a2(c2, 0.5)]], W, H);
      ctx.save(); ctx.globalAlpha = 0.1; ctx.fillStyle = "#fff";
      const off = (t * 26) % 300;
      for (let x = -400 + off; x < W + 400; x += 300) { ctx.beginPath(); ctx.moveTo(x + H * 0.22, 0); ctx.lineTo(x + H * 0.22 + 46, 0); ctx.lineTo(x + 46, H); ctx.lineTo(x, H); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      break;
    }
    case "blok": {
      ctx.fillStyle = c1; ctx.fillRect(0, 0, 40, H);
      ctx.fillStyle = c2; ctx.fillRect(W - 40, 0, 40, H);
      break;
    }
    case "cizgi": {
      wash(ctx, 0, 0, W, 0, [[0, a2(c1, 0.42)], [0.55, a2(c1, 0)]], W, H);
      wash(ctx, 0, H, W, 0, [[0.5, a2(c2, 0)], [1, a2(c2, 0.3)]], W, H);
      break;
    }
    case "katman": {
      wash(ctx, 0, 0, W, H, [[0, a2(S.strong, 0.85)], [0.7, a2(S.strong, 0.1)]], W, H);
      ctx.fillStyle = "rgba(255,255,255,0.045)";
      for (let i = 0; i < 4; i += 1) { ctx.beginPath(); ctx.moveTo(W * (0.5 + i * 0.13), 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(W * (0.36 + i * 0.13), H); ctx.closePath(); ctx.fill(); }
      break;
    }
    default: {
      glow(ctx, W / 2, H * 0.5, W * 0.46, S.strong, 0.95);
      glow(ctx, 0, H / 2, W * 0.34, c1, 0.55);
      glow(ctx, W, H / 2, W * 0.34, c2, 0.55);
      ctx.lineWidth = 3;
      for (let i = 0; i < 5; i += 1) { ctx.beginPath(); ctx.arc(W / 2, H / 2, 300 + i * 150 + 14 * Math.sin(t / 2 + i), 0, TAU); ctx.strokeStyle = `rgba(255,255,255,${0.1 - i * 0.017})`; ctx.stroke(); }
    }
  }
}

/** Metin, saat, geri sayım ve sponsor içeriğinin arkasındaki paket zemini. Dönüş: çizildi mi. */
export function drawLedBackdrop(ctx, { width, height, now }, snap) {
  const L = ledLook(snap);
  if (!L) return false;
  const k = width / 1920;
  ctx.save(); ctx.scale(k, k);
  backdrop(ctx, 1920, height / k, L, now, L.S.strong, L.S.accent);
  ctx.restore();
  return true;
}

function fitName(E, S, name, max, sizes, v = 1) {
  let f = null;
  for (const px of sizes) { f = S.D(px * v * (thin(S) ? 0.8 : 1), 800); if (E.M(name, f) <= max) break; }
  return [fitText(name, max, f, E.M), f];
}
function crest(ctx, E, S, snap, side, x, y, d, col, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha;
  const name = side === "home" ? snap.match.homeName : snap.match.awayName;
  if (!drawContain(ctx, E.img(snap.logos[side]), x - d / 2, y - d / 2, d, d) && alpha === 1) drawText(ctx, initialsOf(name), x, y, { font: S.D(d * 0.7, 800), color: col, align: "center" });
  ctx.restore();
}
const clockOf = (snap, now) => { const m = snap.match; return m.finished ? { main: "Maç sonu", sub: "" } : { main: clockText(snapshotClockMs(m.clock, now)), sub: periodLabel(m.period).replace("YARI", "yarı").replace("UZATMA", "Uzatma") }; };

/** Saat plakası, ortası cx. */
function clockPlate(ctx, E, S, c, cx, y, h, v, { fill = S.strong, ink = inkOn(fill) } = {}) {
  const cf = S.D(h * (thin(S) ? 0.62 : 0.8), 800);
  const pf = S.D(h * (thin(S) ? 0.32 : 0.42), 700);
  const cw = E.M(c.sub ? "00:00" : c.main, cf);
  const pw = c.sub ? E.M(c.sub, pf) + 34 * v : 0;
  const w = cw + pw + 100 * v;
  plate(ctx, cx - w / 2, y, w, h, S, { fill, shadow: false, border: S.key === "cam" ? S.border : null, r: S.key === "cam" ? h / 2 : S.r });
  drawText(ctx, c.main, cx - pw / 2, y + h / 2 + 3 * v, { font: cf, color: ink, align: "center" });
  if (c.sub) drawText(ctx, c.sub, cx + w / 2 - 50 * v, y + h / 2 + 4 * v, { font: pf, color: ink, align: "right", alpha: 0.86 });
}

/** İki yanda takımlar, ortada skor. */
function sidesBoard(ctx, E, L, snap, flat) {
  const { S } = L;
  const { W, H } = E;
  const m = snap.match;
  const v = flat ? Math.min(1, H / 660) : Math.min(1, H / 1080);
  const c = clockOf(snap, E.now);
  const top = flat ? 30 * v : 150 * v;
  const foot = 170 * v;
  const mid = top + (H - top - foot) / 2;
  const full = S.key === "blok" || S.key === "arena";
  if (full) {
    const d = H * S.skew * 0.5;
    [["home", S.home, 0, 640, 0, d], ["away", S.away, W - 640, W, d, 0]].forEach(([side, col, x0, x1, a, b]) => {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(x0 + a, 0); ctx.lineTo(x1 + b, 0); ctx.lineTo(x1 - b, H); ctx.lineTo(x0 - a, H); ctx.closePath();
      ctx.fillStyle = col; ctx.fill(); ctx.clip();
      crest(ctx, E, S, snap, side, side === "home" ? 70 : W - 70, H * 0.52, Math.min(H * 1.25, 1250), "#fff", 0.13);
      const g = ctx.createLinearGradient(0, H * 0.45, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.3)"); ctx.fillStyle = g; ctx.fillRect(x0 - 200, 0, x1 - x0 + 400, H);
      ctx.restore();
      if (S.key === "arena") { const x = side === "home" ? x1 : x0; const s = side === "home" ? 1 : -1; ctx.beginPath(); ctx.moveTo(x + d + s * 16, 0); ctx.lineTo(x + d + s * 34, 0); ctx.lineTo(x - d + s * 34, H); ctx.lineTo(x - d + s * 16, H); ctx.closePath(); ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fill(); }
    });
  }
  const bodyH = H - top - foot;
  // Skorun zemini
  const bw = 640;
  const bh = Math.min(bodyH * 0.92, 520 * v);
  if (S.key === "cam") plate(ctx, W / 2 - bw / 2, mid - bh / 2, bw, bh, S, { fill: "rgba(255,255,255,0.1)", shadow: false, r: 56 * v });
  if (S.key === "kesik") plate(ctx, W / 2 - bw / 2, mid - bh / 2, bw, bh, { ...S, cut: 40 * v }, { fill: S.deep, shadow: false });
  if (S.key === "neon") {
    const rr = 44 * v;
    tube(ctx, () => { ctx.beginPath(); ctx.moveTo(W / 2 - 60, mid - bh / 2); ctx.lineTo(W / 2 - bw / 2 + rr, mid - bh / 2); ctx.arcTo(W / 2 - bw / 2, mid - bh / 2, W / 2 - bw / 2, mid, rr); ctx.arcTo(W / 2 - bw / 2, mid + bh / 2, W / 2, mid + bh / 2, rr); ctx.lineTo(W / 2 - 60, mid + bh / 2); }, S.home, 5);
    tube(ctx, () => { ctx.beginPath(); ctx.moveTo(W / 2 + 60, mid - bh / 2); ctx.lineTo(W / 2 + bw / 2 - rr, mid - bh / 2); ctx.arcTo(W / 2 + bw / 2, mid - bh / 2, W / 2 + bw / 2, mid, rr); ctx.arcTo(W / 2 + bw / 2, mid + bh / 2, W / 2, mid + bh / 2, rr); ctx.lineTo(W / 2 + 60, mid + bh / 2); }, S.away, 5);
  }
  // Skor
  const wide = Math.max(String(m.homeScore).length, String(m.awayScore).length) > 1;
  const f = S.D((thin(S) ? 340 : full ? 420 : 480) * v * (wide ? 0.68 : 1), 800);
  const ink = S.key === "kesik" ? S.accent : L.text;
  const gap = wide ? 168 : full ? 140 : 158;
  [m.homeScore, m.awayScore].forEach((s, i) => drawText(ctx, String(s), W / 2 + (i ? gap : -gap), mid + 14 * v, { font: f, color: ink, align: "center" }));
  ctx.fillStyle = S.key === "blok" || S.key === "klasik" ? S.accent : ink; ctx.globalAlpha = 0.8; ctx.fillRect(W / 2 - 20, mid - 5 * v, 40, 10 * v); ctx.globalAlpha = 1;
  // Takımlar
  [["home", m.homeName, 318, S.home], ["away", m.awayName, W - 318, S.away]].forEach(([side, name, cx, col]) => {
    const color = full ? inkOn(col) : L.text;
    const d = (flat ? 290 : 350) * v;
    if (S.key === "cam") plate(ctx, cx - 270, mid - bh / 2, 540, bh, S, { fill: "rgba(255,255,255,0.07)", shadow: false, r: 56 * v });
    if (!full && S.key !== "cam") glow(ctx, cx, mid - d * 0.22, d * 1.05, col, 0.5);
    crest(ctx, E, S, snap, side, cx, mid - d * 0.22, S.key === "cam" ? d * 0.86 : d, color);
    const [txt, nf] = fitName(E, S, name, S.key === "cam" ? 480 : 530, [92, 80, 68, 58, 48], v);
    drawText(ctx, txt, cx, mid + d * 0.52, { font: nf, color, align: "center" });
    if (!full && S.key !== "cam") { ctx.fillStyle = col; ctx.fillRect(cx - 60, mid + d * 0.52 + 58 * v, 120, 8 * v); }
  });
  if (!flat && m.league) {
    const lf = S.D((thin(S) ? 44 : 60) * v, 700);
    drawText(ctx, fitText(m.league, full ? 480 : W - 240, lf, E.M), W / 2, top / 2 + 16 * v, { font: lf, color: L.text, align: "center" });
  }
  const fill = S.cut || S.glow ? S.accent : S.key === "cam" ? "rgba(255,255,255,0.16)" : S.key === "blok" ? "#101218" : S.strong;
  clockPlate(ctx, E, S, c, W / 2, H - foot + (S.key === "kesik" ? -4 : 14) * v, 116 * v, v, { fill, ink: S.key === "cam" ? "#fff" : inkOn(fill) });
}

/** Alt alta iki satır: ad solda, skor sağda (Çizgi, Katman). */
function rowsBoard(ctx, E, L, snap, flat) {
  const { S } = L;
  const { W, H } = E;
  const m = snap.match;
  const v = flat ? Math.min(1, H / 560) : Math.min(1, H / 1080);
  const c = clockOf(snap, E.now);
  const layers = S.key === "katman";
  const top = flat ? 24 * v : 170 * v;
  const foot = flat ? 24 * v : 80 * v;
  const gap = 26 * v;
  const rh = (H - top - foot - gap) / 2;
  // Saat: basık ekranda sağ sütun, ötekinde üst satır
  const right = flat ? 400 : 0;
  const x = 90;
  const w = W - x * 2 - right;
  [["home", m.homeName, m.homeScore, S.home], ["away", m.awayName, m.awayScore, S.away]].forEach(([side, name, score, col], i) => {
    const y = top + i * (rh + gap);
    const sw = Math.min(rh * 1.25, 440);
    if (layers) {
      ctx.fillStyle = col; plate(ctx, x - 34, y + 16 * v, w + 34, rh, S, { fill: col, shadow: false, r: 18 * v });
      plate(ctx, x, y, w, rh, S, { fill: S.deep, shadow: false, r: 18 * v });
      plate(ctx, x + w - sw, y, sw, rh, S, { fill: "#ffffff", shadow: false, r: [0, 18 * v, 18 * v, 0] });
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(x, y + rh, w, 3 * v);
      ctx.fillStyle = col; ctx.fillRect(x, y + rh - 3 * v, w * 0.34, 9 * v);
    }
    const d = rh * 0.68;
    crest(ctx, E, S, snap, side, x + 60 * v + d / 2, y + rh / 2, d, L.text);
    const tx = x + 60 * v + d + 60 * v;
    const [txt, nf] = fitName(E, S, name, x + w - sw - tx - 40, [190, 165, 140, 118, 96, 80], Math.min(v, rh / 340));
    drawText(ctx, txt, tx, y + rh / 2 + 6 * v, { font: nf, color: L.text });
    drawText(ctx, String(score), x + w - sw / 2, y + rh / 2 + 12 * v, { font: S.D(rh * (String(score).length > 1 ? 0.8 : 1.02), 800), color: layers ? "#101218" : L.text, align: "center" });
  });
  if (flat) {
    const cx = W - x - right / 2 + 40;
    drawText(ctx, c.main, cx, H / 2 - (c.sub ? 26 * v : 0), { font: S.D((m.finished ? 84 : 150) * v, 800), color: L.text, align: "center" });
    if (c.sub) drawText(ctx, c.sub, cx, H / 2 + 74 * v, { font: S.D(60 * v, 700), color: L.text, align: "center", alpha: 0.8 });
    return;
  }
  const cf = S.D(118 * v, 800);
  drawText(ctx, c.main, W - x, top / 2 + 8 * v, { font: cf, color: L.text, align: "right" });
  if (c.sub) drawText(ctx, c.sub, W - x - E.M(m.finished ? c.main : "00:00", cf) - 34, top / 2 + 14 * v, { font: S.D(56 * v, 700), color: L.text, align: "right", alpha: 0.8 });
  if (m.league) drawText(ctx, fitText(m.league, W * 0.5, S.D(64 * v, 700), E.M), x, top / 2 + 12 * v, { font: S.D(64 * v, 700), color: L.text });
}

/** Stadyum tabelası: saat üstte, rakamlar ayrı kutularda, adlar tam genişlik başlıkta. */
function tilesBoard(ctx, E, L, snap, flat) {
  const { S } = L;
  const { W, H } = E;
  const m = snap.match;
  const v = flat ? Math.min(1, H / 620) : Math.min(1, H / 1080);
  const c = clockOf(snap, E.now);
  const pad = 60;
  const head = 150 * v;
  const top = 40 * v;
  // Adlar
  [["home", m.homeName, pad, S.home], ["away", m.awayName, W / 2 + 14, S.away]].forEach(([, name, x, col]) => {
    const w = W / 2 - pad - 14;
    plate(ctx, x, top, w, head, S, { fill: S.body2, shadow: false, r: 10 });
    ctx.fillStyle = col; ctx.fillRect(x, top + head - 12 * v, w, 12 * v);
    const [txt, nf] = fitName(E, S, name, w - 60, [112, 96, 82, 70], v);
    drawText(ctx, txt, x + w / 2, top + head / 2, { font: nf, color: S.text, align: "center" });
  });
  const y = top + head + 30 * v;
  const bh = H - y - 40 * v;
  const tw = Math.min(400, bh * 0.72);
  const f = S.D(bh * 0.86, 800);
  const sf = (s) => (String(s).length > 1 ? S.D(bh * 0.62, 800) : f);
  tile(ctx, S, pad, y, tw, bh, String(m.homeScore), sf(m.homeScore));
  tile(ctx, S, W - pad - tw, y, tw, bh, String(m.awayScore), sf(m.awayScore));
  // Orta: saat rakamları, devre ve armalar
  const cw = W - (pad + tw + 40) * 2;
  const cx = W / 2;
  if (m.finished) drawText(ctx, "Maç sonu", cx, y + bh * 0.26, { font: S.D(150 * v, 800), color: S.digit, align: "center" });
  else {
    const chars = [...c.main];
    const dw = Math.min(170, (cw - 70) / Math.max(5, chars.length));
    const dh = bh * 0.44;
    const total = chars.reduce((a, ch) => a + (ch === ":" ? dw * 0.42 : dw + 10), 0);
    let px = cx - total / 2;
    chars.forEach((ch) => {
      if (ch === ":") { drawText(ctx, ":", px + dw * 0.21 - 5, y + dh / 2, { font: S.D(dh * 0.8, 800), color: S.digit, align: "center" }); px += dw * 0.42; } else { tile(ctx, S, px, y, dw, dh, ch, S.D(dh * 0.86, 800)); px += dw + 10; }
    });
  }
  const by = y + bh * 0.74;
  const d = bh * 0.42;
  crest(ctx, E, S, snap, "home", cx - cw * 0.34, by, d, S.text);
  crest(ctx, E, S, snap, "away", cx + cw * 0.34, by, d, S.text);
  const mw = cw * 0.68 - d - 30;
  if (c.sub) drawText(ctx, c.sub, cx, by - (m.league ? 26 * v : 0), { font: S.D(84 * v, 800), color: S.text, align: "center" });
  if (m.league) { const lf = S.D(46 * v, 700); drawText(ctx, fitText(m.league, mw, lf, E.M), cx, by + 52 * v, { font: lf, color: S.text, align: "center", alpha: 0.8 }); }
}

const CARD = { yellow: ["Sarı kart", "#f6c915"], red: ["Kırmızı kart", "#d81f1f"] };
/** Gol, kart, değişiklik: LED'i kaplayan bildirim. */
function moment(ctx, E, L, snap, ev, kind, flat) {
  const { S } = L;
  const { W, H } = E;
  const a = Math.min(1, airing(E.now, ev.since, Math.min(ev.until, ev.since + HOLD_MS), 420));
  const e = easeOut(a);
  const t = E.now - ev.since;
  const v = flat ? Math.min(1, H / 600) : Math.min(1, H / 1080);
  const col = kind === "goal" || !CARD[kind] ? (ev.side === "away" ? S.away : S.home) : CARD[kind][1];
  const ink = inkOn(col);
  const d = H * S.skew;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(-d, 0); ctx.lineTo((W + d * 2) * e, 0); ctx.lineTo((W + d * 2) * e - d, H); ctx.lineTo(-d, H); ctx.closePath(); ctx.clip();
  ctx.fillStyle = col; ctx.fillRect(0, 0, W, H);
  // Arkada kayan dev söz
  const word = kind === "goal" ? "GOL" : ev.number || "";
  if (word) {
    const bf = S.D(H * 0.98, 800);
    const ww = E.M(word, bf) + 90;
    ctx.save(); ctx.globalAlpha *= 0.12;
    for (let x = -((t * 0.14) % ww); x < W; x += ww) drawText(ctx, word, x, H * 0.53, { font: bf, color: ink });
    ctx.restore();
  }
  const g = ctx.createLinearGradient(0, H * 0.35, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.32)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Oyuncu
  const pw = Math.min(H * 0.86, 720);
  const img = E.img(ev.image);
  const slide = (1 - easeOut((t - 160) / 520)) * 120;
  ctx.save(); ctx.translate(-slide, 0);
  if (imgReady(img)) {
    ctx.save(); ctx.beginPath(); ctx.moveTo(90 + d * 0.4, 50 * v); ctx.lineTo(90 + pw + d * 0.4, 50 * v); ctx.lineTo(90 + pw - d * 0.4, H); ctx.lineTo(90 - d * 0.4, H); ctx.closePath(); ctx.clip();
    drawCover(ctx, img, 90 - d * 0.4, 50 * v, pw + d * 0.8, H - 50 * v);
    ctx.restore();
  } else crest(ctx, E, S, snap, ev.side, 90 + pw / 2, H / 2, pw * 0.74, ink);
  ctx.restore();
  // Yazılar
  const x = 90 + pw + 90;
  const room = W - x - 90;
  const q = easeOut((t - 260) / 480);
  ctx.save(); ctx.globalAlpha *= q; ctx.translate((1 - q) * 90, 0);
  const head = kind === "goal" ? "GOL" : CARD[kind]?.[0] || ev.title || ev.label;
  const [ht, hf] = fitName(E, S, head, room * 0.94, kind === "goal" ? [330] : [190, 160, 130, 108], v);
  drawText(ctx, ht, x, H * 0.27, { font: hf, color: ink });
  const [nt, nf] = fitName(E, S, ev.name || ev.player || ev.team || "", room, [170, 146, 124, 104, 86, 72], v);
  drawText(ctx, nt, x, H * 0.55, { font: nf, color: ink });
  const mf = S.D(66 * v * (thin(S) ? 0.8 : 1), 700);
  const line = kind === "goal" ? [ev.minute != null ? `${ev.minute}. dakika` : "", `${snap.match.homeScore} – ${snap.match.awayScore}`] : [ev.team && (ev.name || ev.player) ? ev.team : "", ev.note];
  drawText(ctx, fitText(line.filter(Boolean).join(", "), room, mf, E.M), x, H * 0.55 + 128 * v, { font: mf, color: ink, alpha: 0.9 });
  ctx.restore();
  ctx.restore();
}

/** Tam ekran skor tabelası. E: makeEnv ortamı (1920 genişlik). */
export function drawLedBoard(ctx, E, snap) {
  const L = ledLook(snap);
  if (!L) return false;
  const { S } = L;
  const flat = E.H < 640;
  const on = (ev) => ev?.since && E.now >= ev.since && E.now < Math.min(ev.until, ev.since + HOLD_MS);
  const goal = on(snap.goal) ? snap.goal : null;
  const ev = !goal && on(snap.event) && snap.event.kind !== "goal" && snap.notices?.card !== "yok" ? snap.event : null;
  backdrop(ctx, E.W, E.H, L, E.now, S.home, S.away);
  (S.tiles ? tilesBoard : S.key === "cizgi" || S.key === "katman" ? rowsBoard : sidesBoard)(ctx, E, L, snap, flat);
  if (goal) moment(ctx, E, L, snap, goal, "goal", flat);
  else if (ev) moment(ctx, E, L, snap, ev, ev.kind, flat);
  return true;
}
