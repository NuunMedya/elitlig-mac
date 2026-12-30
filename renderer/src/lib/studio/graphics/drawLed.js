// Yayın grafikleri · LED EKRAN: her paketin kendi SAHNESİ (renk değil kuruluş farkı):
//
//   klasik  Yıldız sahnesi   dönen yıldız ışınları, ortada dev logo
//   kesik   Kupa salonu      takım flamaları ve altın kalkan
//   neon    Tünel            akan altıgen tünel, köşelerde takımlar
//   blok    Afiş             ekranı bölen dev rakamlar
//   arena   Projektör        çarpışan eğik takım plakaları
//   tabela  Ampul tabela     ampullerden yazılan rakamlar
//   cam     Kadran           dakikayı dolduran cam kadran
//   cizgi   Saha             kuş bakışı saha çizgileri
//   katman  Bayrak           dalgalanan takım bayrakları
//
// Gol, kart ve değişiklik ledMoments.js'te. Gölge kullanılmaz: LED penceresi her karede çizer.
import { drawContain, drawText, fitText, initialsOf, roundRect } from "./canvas";
import { bugClock } from "./drawBugsNew";
import { drawMark, hexPath, markOn, starPath } from "./drawMark";
import { shape } from "./drawThemes";
import { ledMoment } from "./ledMoments";
import { snapshotClockMs } from "./snapshot";
import { inkOn, normalizeThemes, skinOf } from "./themes";

/** Paketin LED renkleri ve yazı tipi; paket yoksa null (elle seçilen renkler geçerli). */
export function ledLook(snap) {
  if (!snap?.package || !snap.branding) return null;
  const B = snap.brandingFor?.led || snap.branding;
  const S = skinOf(normalizeThemes(snap.themes).scorebug, B);
  const light = Boolean(B.light);
  return { S, B, text: light ? "#101218" : S.ink, bg: light ? "#ffffff" : B.palette.p900, band: S.strong, bandText: inkOn(S.strong), font: (px) => S.D(px) };
}

export const HOLD_MS = 9000; // bildirim LED'i en çok bu kadar kaplar
const TAU = Math.PI * 2;
export const a2 = (hex, a) => { const m = /^#([0-9a-f]{6})$/i.exec(String(hex || "")); return m ? `rgba(${[0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).join(",")},${a})` : hex; };
export const quad = (ctx, pts, fill) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } };
export function glow(ctx, x, y, r, col, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, a2(col, a)); g.addColorStop(1, a2(col, 0));
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
export const lin = (ctx, x0, y0, x1, y1, stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
const wash = (ctx, x0, y0, x1, y1, stops, W, H) => { ctx.fillStyle = lin(ctx, x0, y0, x1, y1, stops); ctx.fillRect(0, 0, W, H); };
/** Işıklı çizgi (gölge yerine katmanlı çizgi). */
export function tube(ctx, path, col, w) { for (const [k, a] of [[7, 0.1], [4, 0.16], [2, 0.3], [1, 1]]) { path(); ctx.strokeStyle = a2(col, a); ctx.lineWidth = w * k; ctx.stroke(); } }

/** Saha çizgileri (kuş bakışı, yatay). */
function pitch(ctx, x, y, w, h, col, lw) {
  ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.strokeRect(x, y, w, h);
  ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
  const r = h * 0.2; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, r, 0, TAU); ctx.stroke();
  for (const s of [0, 1]) { const bw = w * 0.13; const bh = h * 0.58; const gx = s ? x + w - bw : x; ctx.strokeRect(gx, y + (h - bh) / 2, bw, bh); const sw = bw * 0.4; const sh = bh * 0.48; ctx.strokeRect(s ? x + w - sw : x, y + (h - sh) / 2, sw, sh); }
}

/* ───────── ampul (nokta matris) yazısı ───────── */
const DOTS = { G: "0E11101711110F", O: "0E11111111110E", L: "1010101010101F", 0: "0E11131519110E", 1: "040C040404040E", 2: "0E11010204081F", 3: "1F02040201110E", 4: "02060A121F0202", 5: "1F101E0101110E", 6: "0608101E11110E", 7: "1F010204080808", 8: "0E11110E11110E", 9: "0E11110F01020C", ":": "00040400040400", "-": "0000001F000000", "–": "0000001F000000" };
/** Metni 5×7 ampullerle yazar. Dönüş: genişlik. off: sönük ampul rengi. */
export function dotText(ctx, text, x, y, h, on, off, { align = "left" } = {}) {
  const p = h / 7; const cw = (ch) => (ch === ":" ? 3 : 6) * p;
  const w = [...text].reduce((a, ch) => a + cw(ch), 0) - p;
  let px = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  for (const ch of text) {
    const rows = DOTS[ch];
    const [c0, c1] = ch === ":" ? [1, 4] : [0, 5];
    if (rows) for (let r = 0; r < 7; r += 1) { const bits = parseInt(rows.slice(r * 2, r * 2 + 2), 16); for (let c = c0; c < c1; c += 1) { const lit = (bits >> (4 - c)) & 1; if (!lit && !off) continue; const cx = px + (c - c0 + 0.5) * p; const cy = y + (r + 0.5) * p; if (lit) { ctx.fillStyle = a2(on, 0.22); ctx.beginPath(); ctx.arc(cx, cy, p * 0.62, 0, TAU); ctx.fill(); } ctx.fillStyle = lit ? on : off; ctx.beginPath(); ctx.arc(cx, cy, p * 0.4, 0, TAU); ctx.fill(); if (lit) { ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.beginPath(); ctx.arc(cx - p * 0.1, cy - p * 0.1, p * 0.15, 0, TAU); ctx.fill(); } } }
    px += cw(ch);
  }
  return w;
}

/** Dalgalanan bayrak dokusu. */
function flag(ctx, x0, x1, H, col, t, dir) {
  ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, x1 - x0, H); ctx.clip();
  ctx.fillStyle = col; ctx.fillRect(x0, 0, x1 - x0, H);
  const n = 48; const w = (x1 - x0) / n;
  for (let i = 0; i < n; i += 1) { const q = Math.sin(i * 0.36 * dir + t * 1.7) + 0.5 * Math.sin(i * 0.17 + t * 1.1); ctx.fillStyle = q > 0 ? `rgba(255,255,255,${q * 0.12})` : `rgba(0,0,0,${-q * 0.24})`; ctx.fillRect(x0 + i * w, 0, w + 1, H); }
  ctx.restore();
}

/** Paketin zemini. c1 / c2: iki yanın rengi (tabelada takımlar, öteki içerikte paketin renkleri). */
export function backdrop(ctx, W, H, L, now, c1, c2, { plain = false } = {}) {
  const { S } = L;
  const t = now / 1000;
  ctx.fillStyle = L.bg; ctx.fillRect(0, 0, W, H);
  switch (S.key) {
    case "kesik": {
      wash(ctx, 0, 0, 0, H, [[0, "#080602"], [0.55, "#241a07"], [1, "#0b0802"]], W, H);
      for (let i = 0; i < 11; i += 1) { const x = (W / 11) * i; ctx.fillStyle = lin(ctx, x, 0, x + W / 11, 0, [[0, "rgba(255,220,130,0.085)"], [0.5, "rgba(255,220,130,0)"], [1, "rgba(0,0,0,0.22)"]]); ctx.fillRect(x, 0, W / 11, H); }
      glow(ctx, W / 2, H * 0.3, W * 0.36, S.accent, 0.34);
      ctx.fillStyle = "#ffe9ac"; for (let i = 0; i < 46; i += 1) { const s = (i * 97.13) % 1; const y = H - ((t * (22 + (i % 7) * 9) + i * 131) % (H + 40)); ctx.globalAlpha = 0.15 + 0.5 * Math.abs(Math.sin(t * 1.3 + i)); const r = 1.5 + (i % 4); ctx.save(); ctx.translate((i * 379.7 + Math.sin(t + i) * 26 + s) % W, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-r, -r, r * 2, r * 2); ctx.restore(); }
      ctx.globalAlpha = 1; break;
    }
    case "neon": {
      ctx.fillStyle = "#05020f"; ctx.fillRect(0, 0, W, H);
      const cy = H / 2; const N = 11;
      for (let i = 0; i < N; i += 1) { const q = ((i + (t * 0.32) % 1) / N) ** 2.2; const r = 60 + q * W * 0.78; const col = i % 2 ? c1 : c2; ctx.globalAlpha = Math.min(1, q * 3) * (1 - q * 0.4); hexPath(ctx, W / 2, cy, r, Math.PI / 6 + 0.12 * Math.sin(t / 4)); ctx.strokeStyle = a2(col, 0.22); ctx.lineWidth = 6 + q * 26; ctx.stroke(); ctx.strokeStyle = a2(col, 0.95); ctx.lineWidth = 1.5 + q * 5; ctx.stroke(); }
      ctx.globalAlpha = 1; glow(ctx, W / 2, cy, 420, S.accent, 0.3); break;
    }
    case "blok": {
      if (plain) { ctx.fillStyle = c1; ctx.fillRect(0, 0, W * 0.16, H); ctx.fillStyle = "#101218"; ctx.fillRect(W * 0.16, 0, W * 0.02, H); }
      break;
    }
    case "arena": {
      wash(ctx, 0, 0, 0, H, [[0, "#050a16"], [1, "#10244a"]], W, H);
      for (let i = 0; i < 6; i += 1) { const x = (W / 5) * i; const a = Math.sin(t * 0.7 + i * 1.3) * 0.34; ctx.save(); ctx.translate(x, -20); ctx.rotate(a); quad(ctx, [[-14, 0], [14, 0], [190, H * 1.4], [-190, H * 1.4]], lin(ctx, 0, 0, 0, H * 1.1, [[0, "rgba(255,255,255,0.4)"], [1, "rgba(255,255,255,0)"]])); ctx.restore(); }
      break;
    }
    case "tabela": {
      ctx.fillStyle = "#0b0603"; ctx.fillRect(0, 0, W, H);
      glow(ctx, W / 2, H * 0.45, W * 0.5, S.digit, 0.14);
      ctx.fillStyle = "rgba(255,190,110,0.075)";
      for (let y = 12; y < H; y += 20) for (let x = 10; x < W; x += 20) { ctx.fillRect(x - 3, y - 3, 6, 6); }
      break;
    }
    case "cam": {
      wash(ctx, 0, 0, W, H, [[0, "#02132b"], [1, "#04306f"]], W, H);
      const orb = (x, y, r, col, a) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = lin(ctx, x - r, y - r, x + r, y + r, [[0, a2(col, a)], [1, a2(col, a * 0.15)]]); ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,0.14)"; ctx.lineWidth = 2; ctx.stroke(); };
      orb(W * 0.12 + 40 * Math.sin(t / 5), H * 0.24, 330, c1, 0.75); orb(W * 0.88 + 40 * Math.cos(t / 6), H * 0.8, 380, c2, 0.7);
      orb(W * 0.3, H * 0.98 + 26 * Math.sin(t / 4), 170, c1, 0.4); orb(W * 0.74, H * 0.05 + 22 * Math.cos(t / 5), 140, c2, 0.4); orb(W * 0.5, H * 0.5, 620, S.accent, 0.16);
      break;
    }
    case "cizgi": {
      wash(ctx, 0, 0, W, 0, [[0, a2(c1, 0.5)], [0.42, "rgba(12,30,25,1)"], [0.58, "rgba(12,30,25,1)"], [1, a2(c2, 0.5)]], W, H);
      for (let i = 0; i < 12; i += 2) { ctx.fillStyle = "rgba(255,255,255,0.025)"; ctx.fillRect((W / 12) * i, 0, W / 12, H); }
      pitch(ctx, 44, 40, W - 88, H - 80, "rgba(255,255,255,0.34)", 5);
      const q = (t * 0.12) % 1; const bx = W / 2 + Math.sin(q * TAU) * W * 0.4; const by = H / 2 + Math.sin(q * TAU * 2) * H * 0.32; for (let i = 0; i < 14; i += 1) { const u = q - i * 0.004; ctx.globalAlpha = (1 - i / 14) * 0.5; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(W / 2 + Math.sin(u * TAU) * W * 0.4, H / 2 + Math.sin(u * TAU * 2) * H * 0.32, 8 - i * 0.4, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(bx, by, 11, 0, TAU); ctx.fill();
      break;
    }
    case "katman": flag(ctx, 0, W / 2 + 1, H, c1, t, 1); flag(ctx, W / 2, W, H, c2, t, -1); break;
    default: {
      wash(ctx, 0, 0, 0, H, [[0, S.strong], [1, L.B.palette.p900]], W, H);
      const R = W * 0.75; ctx.save(); ctx.translate(W / 2, H * 0.44);
      for (let i = 0; i < 20; i += 1) { const a = (i / 20) * TAU + t * 0.05; ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.055)" : "rgba(0,0,0,0.1)"; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R); ctx.lineTo(Math.cos(a + TAU / 20) * R, Math.sin(a + TAU / 20) * R); ctx.closePath(); ctx.fill(); }
      for (let i = 0; i < 5; i += 1) { const q = ((i + (t * 0.16) % 1) / 5); starPath(ctx, 0, 0, 120 + q * 1200, 0.5, -0.1 + q * 0.3); ctx.strokeStyle = `rgba(255,255,255,${0.26 * (1 - q)})`; ctx.lineWidth = 3 + q * 7; ctx.stroke(); }
      ctx.restore();
    }
  }
}

/** Metin, saat, geri sayım ve sponsor içeriğinin arkasındaki paket zemini. Dönüş: çizildi mi. */
export function drawLedBackdrop(ctx, { width, height, now }, snap) {
  const L = ledLook(snap);
  if (!L) return false;
  const k = width / 1920;
  ctx.save(); ctx.scale(k, k);
  backdrop(ctx, 1920, height / k, L, now, L.S.strong, L.S.accent, { plain: true });
  if (L.S.key === "katman") { ctx.fillStyle = a2(L.S.deep, 0.6); ctx.fillRect(0, 0, 1920, height / k); }
  ctx.restore();
  return true;
}

/** Sığan ilk boyda ad: [metin, yazı tipi, boy]. */
export function fitName(E, S, name, max, sizes, v = 1) {
  let f = null; let px = 0;
  const d = S.key === "cam" || S.key === "neon" ? 0.78 : 1;
  for (px of sizes) { f = S.D(px * v * d); if (E.M(name, f) <= max) break; }
  return [fitText(name, max, f, E.M), f, px * v];
}
export function crest(ctx, E, S, snap, side, x, y, d, col, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha;
  if (!drawContain(ctx, E.img(snap.logos[side]), x - d / 2, y - d / 2, d, d) && alpha === 1) drawText(ctx, initialsOf(side === "home" ? snap.match.homeName : snap.match.awayName), x, y, { font: S.D(d * 0.7), color: col, align: "center" });
  ctx.restore();
}
/** Ad iki satıra bölünerek belirgin biçimde büyüyorsa böler. */
export const say = (ctx, E, S, text, x, y, max, sizes, color, align = "center", v = 1, { wrap = true } = {}) => {
  const words = String(text || "").trim().split(/\s+/);
  const one = fitName(E, S, text, max, sizes, v);
  if (wrap && words.length > 1 && (one[2] < sizes[0] * v * 0.8 || one[0] !== text)) {
    let best = null;
    for (let i = 1; i < words.length; i += 1) { const a = words.slice(0, i).join(" "); const b = words.slice(i).join(" "); const long = E.M(a, one[1]) > E.M(b, one[1]) ? a : b; const r = fitName(E, S, long, max, sizes, v); if (!best || r[2] > best[2] || E.M(long, r[1]) < best[3]) best = [a, b, r[2], E.M(long, r[1]), r[1]]; }
    if (best[2] > one[2] * 1.12 || one[0] !== text) { const lh = best[2] * 0.92; [best[0], best[1]].forEach((q, i) => drawText(ctx, fitText(q, max, best[4], E.M), x, y + (i ? 0.5 : -0.5) * lh, { font: best[4], color, align })); return; }
  } const [t, f] = fitName(E, S, text, max, sizes, v); drawText(ctx, t, x, y, { font: f, color, align }); };
const joined = (c) => [c.main, c.sub].filter(Boolean).join("  ");
const wideOf = (m) => Math.max(String(m.homeScore).length, String(m.awayScore).length) > 1;

/* ───────── tam ekran tabelalar (yükseklik ≥ 640) ───────── */
const BOARDS = {
  klasik(ctx, E, L, snap, c) {
    const { S } = L; const { W, H } = E; const m = snap.match; const v = H / 1080; const mid = H * 0.44;
    [["home", 0, S.home], ["away", W, S.away]].forEach(([side, x, col]) => { const s = side === "home" ? 1 : -1; quad(ctx, [[x, 0], [x + s * 520, 0], [x + s * 390, H], [x, H]], lin(ctx, x, 0, x + s * 520, 0, [[0, a2(col, 0.95)], [1, a2(col, 0.05)]])); crest(ctx, E, S, snap, side, x + s * 250, mid - 40 * v, 330 * v, "#fff"); say(ctx, E, S, side === "home" ? m.homeName : m.awayName, x + s * 262, mid + 215 * v, 470, [82, 70, 60, 50], "#fff", "center", v); });
    const f = S.D((wideOf(m) ? 330 : 530) * v);
    drawText(ctx, String(m.homeScore), W / 2 - 330, mid + 16 * v, { font: f, color: "#fff", align: "center" }); drawText(ctx, String(m.awayScore), W / 2 + 330, mid + 16 * v, { font: f, color: "#fff", align: "center" });
    if (!drawMark(ctx, E, S, W / 2, mid, 170 * v, { shadow: false })) { ctx.fillStyle = "#fff"; ctx.fillRect(W / 2 - 34, mid - 8, 68, 16); }
    const pw = E.M(joined(c), S.D(104 * v)) + 130; roundRect(ctx, W / 2 - pw / 2, H - 176 * v, pw, 124 * v, 62 * v); ctx.fillStyle = "#fff"; ctx.fill();
    drawText(ctx, joined(c), W / 2, H - 111 * v, { font: S.D(104 * v), color: S.strong, align: "center" });
  },
  kesik(ctx, E, L, snap, c) {
    const { S } = L; const { W, H } = E; const m = snap.match; const v = H / 1080; const t = E.now / 1000;
    // Flamalar tavandan sarkar
    [["home", 270, S.home], ["away", W - 270, S.away]].forEach(([side, cx, col], i) => {
      const w = 420; const sway = Math.sin(t * 1.1 + i) * 9; const b = H * 0.8;
      quad(ctx, [[cx - w / 2, 0], [cx + w / 2, 0], [cx + w / 2 + sway, b - 110 * v], [cx + sway, b], [cx - w / 2 + sway, b - 110 * v]], lin(ctx, cx - w / 2, 0, cx + w / 2, 0, [[0, a2(col, 0.72)], [0.3, col], [0.62, a2(col, 0.8)], [1, col]]));
      ctx.strokeStyle = S.accent; ctx.lineWidth = 7; ctx.stroke();
      crest(ctx, E, S, snap, side, cx + sway * 0.4, H * 0.3, 300 * v, inkOn(col));
      say(ctx, E, S, side === "home" ? m.homeName : m.awayName, cx + sway * 0.7, H * 0.57, w - 40, [86, 74, 62, 52, 44], inkOn(col), "center", v);
    });
    ctx.fillStyle = S.accent; ctx.fillRect(0, 0, W, 14);
    const g = lin(ctx, 0, H * 0.36, 0, H * 0.84, [[0, "#fff6d2"], [0.5, S.accent], [0.52, "#8a6410"], [1, "#ffe08a"]]);
    const f = S.D((wideOf(m) ? 420 : 590) * v);
    drawText(ctx, String(m.homeScore), W / 2 - 215, H * 0.6, { font: f, color: g, align: "center" }); drawText(ctx, String(m.awayScore), W / 2 + 215, H * 0.6, { font: f, color: g, align: "center" });
    ctx.save(); ctx.translate(W / 2, H * 0.6); ctx.rotate(Math.PI / 4); ctx.fillStyle = S.accent; ctx.fillRect(-15, -15, 30, 30); ctx.restore();
    drawMark(ctx, E, S, W / 2, H * 0.19, 158 * v, { shadow: false });
    const y = H - 104 * v; const tw = E.M(joined(c), S.D(88 * v)) / 2 + 60;
    quad(ctx, [[W / 2 - tw, y - 62 * v], [W / 2 + tw, y - 62 * v], [W / 2 + tw + 44, y], [W / 2 + tw, y + 62 * v], [W / 2 - tw, y + 62 * v], [W / 2 - tw - 44, y]], lin(ctx, 0, y - 60 * v, 0, y + 60 * v, [[0, "#fff1bf"], [1, S.accent]]));
    drawText(ctx, joined(c), W / 2, y + 4, { font: S.D(88 * v), color: "#1a1407", align: "center" });
  },
  neon(ctx, E, L, snap, c) {
    const { S } = L; const { W, H } = E; const m = snap.match; const v = H / 1080; const cy = H * 0.5;
    // Köşegen kuruluş: ev sahibi sol üstte, deplasman sağ altta
    const plateAt = (side, x, y, w, col) => { const s = side === "home" ? 1 : -1; const h = 210 * v; const p = () => (s > 0 ? quad(ctx, [[x, y], [x + w, y], [x + w - 70, y + h], [x, y + h]]) : quad(ctx, [[x + 70, y], [x + w, y], [x + w, y + h], [x, y + h]])); p(); ctx.fillStyle = "rgba(5,2,15,0.86)"; ctx.fill(); tube(ctx, p, col, 4); crest(ctx, E, S, snap, side, s > 0 ? x + 130 : x + w - 130, y + h / 2, 170 * v, "#fff"); say(ctx, E, S, side === "home" ? m.homeName : m.awayName, s > 0 ? x + 240 : x + w - 240, y + h / 2 + 4, w - 340, [108, 92, 78, 66, 54], "#fff", s > 0 ? "left" : "right", v); };
    plateAt("home", 50, 50, 960, S.home); plateAt("away", W - 1010, H - 260 * v, 960, S.away);
    const r = 330 * v; hexPath(ctx, W / 2, cy, r, Math.PI / 6); ctx.fillStyle = "rgba(5,2,15,0.93)"; ctx.fill();
    tube(ctx, () => hexPath(ctx, W / 2, cy, r, Math.PI / 6), S.accent, 6);
    const f = S.D((wideOf(m) ? 200 : 290) * v);
    drawText(ctx, String(m.homeScore), W / 2 - 145 * v, cy + 34 * v, { font: f, color: S.home, align: "center" }); drawText(ctx, String(m.awayScore), W / 2 + 145 * v, cy + 34 * v, { font: f, color: S.away, align: "center" });
    ctx.fillStyle = "#fff"; ctx.fillRect(W / 2 - 16, cy + 24 * v, 32, 9);
    drawMark(ctx, E, S, W / 2, cy - 262 * v, 112 * v, { shadow: false });
    drawText(ctx, c.main, W / 2, cy + 212 * v, { font: S.D(76 * v), color: "#fff", align: "center" });
    if (c.sub) { drawText(ctx, c.sub, W - 70, 150 * v, { font: S.D(100 * v), color: S.accent, align: "right" }); }
    if (m.league) say(ctx, E, S, m.league, 70, H - 150 * v, 760, [92, 76, 60], S.accent, "left", v);
  },
  blok(ctx, E, L, snap, c) {
    const { S } = L; const { W, H } = E; const m = snap.match; const v = H / 1080; const cw = 340; const half = (W - cw) / 2; const foot = 190 * v;
    [["home", 0, S.home, m.homeName, m.homeScore], ["away", W - half, S.away, m.awayName, m.awayScore]].forEach(([side, x, col, name, sc]) => {
      ctx.save(); ctx.beginPath(); ctx.rect(x, 0, half, H - foot); ctx.clip(); ctx.fillStyle = col; ctx.fillRect(x, 0, half, H);
      // Rakam bölmesini baştan başa doldurur, alt kenarda kesilir
      drawText(ctx, String(sc), x + half / 2, (H - foot) * 0.56, { font: S.D((String(sc).length > 1 ? 720 : 1230) * v), color: inkOn(col), align: "center" });
      ctx.restore();
      crest(ctx, E, S, snap, side, side === "home" ? x + 120 : x + half - 120, 120, 170, inkOn(col));
      ctx.fillStyle = L.bg; ctx.fillRect(x, H - foot, half, foot);
      say(ctx, E, S, name, side === "home" ? x + 50 : x + half - 50, H - foot / 2 + 4, half - 100, [120, 104, 90, 76, 64], L.text, side === "home" ? "left" : "right", v, { wrap: false });
    });
    ctx.fillStyle = "#101218"; ctx.fillRect(half, 0, cw, H);
    drawMark(ctx, E, S, W / 2, cw * 0.56, cw * 0.44, { shadow: false });
    drawText(ctx, c.main, W / 2, H - foot / 2 + 4, { font: S.D((m.finished ? 74 : 122) * v), color: "#fff", align: "center" });
    if (c.sub) drawText(ctx, c.sub, W / 2, H - foot - 40 * v, { font: S.D(72 * v), color: "#fff", align: "center" });
    const run = Math.min(1, snapshotClockMs(m.clock, E.now) / 60000 / Math.max(1, Number(m.period) > 1 ? 50 : 25)); const y0 = cw * 1.1; const y1 = H - foot - 110 * v; ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(W / 2 - 7, y0, 14, y1 - y0); ctx.fillStyle = S.accent; ctx.fillRect(W / 2 - 7, y0, 14, (y1 - y0) * run);
  },
  arena(ctx, E, L, snap, c) {
    const { S } = L; const { W, H } = E; const m = snap.match; const v = H / 1080; const d = 170 * v; const y0 = 170 * v; const y1 = H - 230 * v; const bob = Math.sin(E.now / 900) * 6;
    [["home", S.home, 1, m.homeName, m.homeScore], ["away", S.away, -1, m.awayName, m.awayScore]].forEach(([side, col, s, name, sc]) => {
      const X = (q) => (s > 0 ? q : W - q); const a = -200; const b = 850 + bob;
      const top = s > 0 ? b + d / 2 : b - d / 2; const bot = s > 0 ? b - d / 2 : b + d / 2;
      ctx.save(); quad(ctx, [[X(a), y0], [X(top), y0], [X(bot), y1], [X(a), y1]], lin(ctx, X(0), 0, X(b), 0, [[0, col], [1, a2(col, 0.72)]])); ctx.clip();
      crest(ctx, E, S, snap, side, X(170), (y0 + y1) / 2, 900 * v, "#fff", 0.2);
      ctx.fillStyle = "rgba(255,255,255,0.1)"; for (let i = 0; i < 4; i += 1) { const x = ((E.now * 0.16 + i * 420) % 1700) - 400; quad(ctx, [[X(x), y0], [X(x + 70), y0], [X(x + 70 - s * d), y1], [X(x - s * d), y1]]); ctx.fill(); }
      ctx.restore();
      crest(ctx, E, S, snap, side, X(300), (y0 + y1) / 2, 400 * v, "#fff");
      drawText(ctx, String(sc), X(652), (y0 + y1) / 2 + 16 * v, { font: S.D((String(sc).length > 1 ? 400 : 620) * v), color: "#fff", align: "center" });
      const ny = y1 + 14; const nh = 132 * v; quad(ctx, [[X(-60), ny], [X(780), ny], [X(780 - s * 40), ny + nh], [X(-60), ny + nh]], "#fff");
      say(ctx, E, S, name, X(44), ny + nh / 2 + 5, 560, [118, 104, 92, 80, 68], "#101218", s > 0 ? "left" : "right", v, { wrap: false });
    });
    drawMark(ctx, E, S, W / 2, H * 0.42, 168 * v, { shadow: false });
    if (m.league) say(ctx, E, S, m.league, W / 2, 88 * v, 1100, [92, 78, 64], "#fff", "center", v);
    const w = 270; const y = y1 + 10; quad(ctx, [[W / 2 - w + 34, y - 60 * v], [W / 2 + w + 34, y - 60 * v], [W / 2 + w - 34, y + 150 * v], [W / 2 - w - 34, y + 150 * v]], S.strong);
    drawText(ctx, c.main, W / 2, y + (c.sub ? 20 : 45) * v, { font: S.D(130 * v), color: inkOn(S.strong), align: "center" }); if (c.sub) drawText(ctx, c.sub, W / 2, y + 108 * v, { font: S.D(56 * v), color: inkOn(S.strong), align: "center" });
  },
  tabela(ctx, E, L, snap, c) {
    const { S } = L; const { W, H } = E; const m = snap.match; const v = H / 1080; const off = "rgba(255,170,80,0.09)"; const amber = "#ffb347";
    const n = 46; const step = Math.floor(E.now / 300) % 3;
    for (let i = 0; i < n; i += 1) { const x = 30 + (i * (W - 60)) / (n - 1); ctx.fillStyle = i % 3 === step ? "#fff0c9" : a2(S.digit, 0.5); for (const y of [26, H - 26]) { ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill(); } }
    [["home", m.homeName, 70, 1], ["away", m.awayName, W - 70, -1]].forEach(([side, name, x, s]) => { crest(ctx, E, S, snap, side, x + s * 75, 138 * v + 10, 150 * v, S.text); say(ctx, E, S, name, x + s * 178, 142 * v + 14, 520, [118, 102, 88, 74, 62], S.text, s > 0 ? "left" : "right", v); ctx.fillStyle = side === "home" ? S.home : S.away; ctx.fillRect(s > 0 ? x : x - 690, 240 * v, 690, 9); });
    const dh = 560 * v; const y = 300 * v; const two = wideOf(m);
    const h1 = two ? dh * 0.64 : dh; const yy = y + (dh - h1) / 2;
    dotText(ctx, String(m.homeScore), two ? 70 : 170, yy, h1, "#fff0c9", off); dotText(ctx, String(m.awayScore), W - (two ? 70 : 170), yy, h1, "#fff0c9", off, { align: "right" });
    drawMark(ctx, E, S, W / 2, 200 * v, 158 * v, { shadow: false });
    if (m.finished) drawText(ctx, "Maç sonu", W / 2, H * 0.6, { font: S.D(170 * v), color: amber, align: "center" }); else dotText(ctx, c.main, W / 2, H * 0.47, Math.min(180 * v, 180), amber, off, { align: "center" });
    if (c.sub) drawText(ctx, c.sub, W / 2, H * 0.745, { font: S.D(120 * v), color: S.text, align: "center" });
    if (m.league) say(ctx, E, S, m.league, W / 2, H - 96 * v, 1300, [84, 70, 58], S.text, "center", v);
  },
  cam(ctx, E, L, snap, c) {
    const { S } = L; const { W, H } = E; const m = snap.match; const v = H / 1080; const cy = H * 0.5; const R = 400 * v;
    [["home", m.homeName, 300, S.home], ["away", m.awayName, W - 300, S.away]].forEach(([side, name, x]) => { crest(ctx, E, S, snap, side, x, cy - 70 * v, 330 * v, "#fff"); say(ctx, E, S, name, x, cy + 190 * v, 520, [92, 80, 68, 58, 50], "#fff", "center", v); });
    ctx.beginPath(); ctx.arc(W / 2, cy, R, 0, TAU); ctx.fillStyle = "rgba(2,14,36,0.72)"; ctx.fill();
    // Kadran: devrenin dolan bölümü
    const p2 = Number(m.period) > 1; const mins = snapshotClockMs(m.clock, E.now) / 60000; const q = m.finished ? 1 : Math.min(1, Math.max(0, p2 && mins >= 25 ? (mins - 25) / 25 : mins / 25));
    ctx.lineCap = "round"; ctx.lineWidth = 26 * v; ctx.beginPath(); ctx.arc(W / 2, cy, R - 30 * v, 0, TAU); ctx.strokeStyle = "rgba(255,255,255,0.13)"; ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, cy, R - 30 * v, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.004, q)); ctx.strokeStyle = lin(ctx, W / 2 - R, 0, W / 2 + R, 0, [[0, S.home], [1, S.away]]); ctx.stroke(); ctx.lineCap = "butt";
    for (let i = 0; i < 60; i += 1) { const a = (i / 60) * TAU; const r0 = R - 62 * v; const r1 = r0 - (i % 5 ? 10 : 22) * v; ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(W / 2 + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 3; ctx.stroke(); }
    const f = S.D((wideOf(m) ? 220 : 300) * v); drawText(ctx, String(m.homeScore), W / 2 - 130 * v, cy + 30 * v, { font: f, color: "#fff", align: "center" }); drawText(ctx, String(m.awayScore), W / 2 + 130 * v, cy + 30 * v, { font: f, color: "#fff", align: "center" }); ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillRect(W / 2 - 18, cy + 18 * v, 36, 8);
    drawMark(ctx, E, S, W / 2, cy - 300 * v, 116 * v, { shadow: false });
    drawText(ctx, c.main, W / 2, cy + 190 * v, { font: S.D(76 * v), color: "#fff", align: "center" }); if (c.sub) drawText(ctx, c.sub, W / 2, cy + 256 * v, { font: S.D(42 * v), color: "#fff", align: "center", alpha: 0.85 });
  },
  cizgi(ctx, E, L, snap, c) {
    const { S } = L; const { W, H } = E; const m = snap.match; const v = H / 1080; const cy = H / 2;
    // Orta yuvarlak logonun, skorlar orta çizginin iki yanında
    ctx.beginPath(); ctx.arc(W / 2, cy, (H - 80) * 0.2 - 3, 0, TAU); ctx.fillStyle = "#0b1a16"; ctx.fill();
    drawMark(ctx, E, S, W / 2, cy, 128 * v);
    [["home", m.homeName, m.homeScore, 1, S.home], ["away", m.awayName, m.awayScore, -1, S.away]].forEach(([side, name, sc, s, col]) => {
      const X = (q) => (s > 0 ? q : W - q);
      crest(ctx, E, S, snap, side, X(240), cy - 40 * v, 270 * v, "#fff");
      drawText(ctx, String(sc), X(560), cy + 10 * v, { font: S.D((String(sc).length > 1 ? 330 : 560) * v), color: "#fff", align: "center" });
      const [t, f] = fitName(E, S, name, 760, [104, 90, 76, 64], v); drawText(ctx, t, X(90), H - 150 * v, { font: f, color: "#fff", align: s > 0 ? "left" : "right" }); ctx.fillStyle = col; ctx.fillRect(s > 0 ? 90 : W - 90 - 240, H - 88 * v, 240, 10);
    });
    const tf = S.D(112 * v); const tw = E.M(joined(c), tf) + 90; ctx.fillStyle = "#0b1a16"; ctx.fillRect(W / 2 - tw / 2, 74 * v, tw, 140 * v); drawText(ctx, joined(c), W / 2, 146 * v, { font: tf, color: S.accent, align: "center" });
  },
  katman(ctx, E, L, snap, c) {
    const { S } = L; const { W, H } = E; const m = snap.match; const v = H / 1080; const y = H * 0.56;
    crest(ctx, E, S, snap, "home", W * 0.22, H * 0.28, 440 * v, "#fff"); crest(ctx, E, S, snap, "away", W * 0.78, H * 0.28, 440 * v, "#fff");
    // Üst üste kartlar: önde beyaz skor kartı
    const h = 330 * v;
    ctx.save(); ctx.translate(W / 2, y + h / 2); ctx.rotate(-0.018); roundRect(ctx, -W / 2 + 60, -h / 2 + 14, W - 120, h, 26); ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.fill(); ctx.restore();
    roundRect(ctx, 70, y, W - 140, h, 26); ctx.fillStyle = "#fff"; ctx.fill();
    ctx.save(); roundRect(ctx, 70, y, W - 140, h, 26); ctx.clip(); ctx.fillStyle = S.home; ctx.fillRect(70, y, 26, h); ctx.fillStyle = S.away; ctx.fillRect(W - 96, y, 26, h); ctx.restore();
    say(ctx, E, S, m.homeName, 136, y + h / 2 + 6, 430, [130, 112, 96, 82, 70, 58], "#101218", "left", v); say(ctx, E, S, m.awayName, W - 136, y + h / 2 + 6, 430, [130, 112, 96, 82, 70, 58], "#101218", "right", v);
    const f = S.D((wideOf(m) ? 250 : 350) * v); drawText(ctx, String(m.homeScore), W / 2 - 270, y + h / 2 + 12 * v, { font: f, color: "#101218", align: "center" }); drawText(ctx, String(m.awayScore), W / 2 + 270, y + h / 2 + 12 * v, { font: f, color: "#101218", align: "center" });
    drawMark(ctx, E, S, W / 2, y + h * 0.42, 142 * v, { shadow: false });
    const tf = S.D(86 * v); const tw = E.M(joined(c), tf) + 110; roundRect(ctx, W / 2 - tw / 2, y + h - 22 * v, tw, 128 * v, 18); ctx.fillStyle = S.deep; ctx.fill(); drawText(ctx, joined(c), W / 2, y + h + 46 * v, { font: tf, color: "#fff", align: "center" });
  },
};

/** Basık ekran (şerit LED): tek satır; zemin, logo ve rakamlar yine paketin. */
function stripBoard(ctx, E, L, snap, c) {
  const { S } = L; const { W, H } = E; const m = snap.match; const cy = H / 2; const dark = !L.B.light;
  const mk = markOn(E);
  const veil = S.key === "neon" || S.key === "katman" || S.key === "cizgi"; if (veil) { ctx.fillStyle = "rgba(4,4,10,0.55)"; ctx.fillRect(0, 0, W, H); }
  if (S.key === "blok") { ctx.fillStyle = S.home; ctx.fillRect(0, 0, W * 0.37, H); ctx.fillStyle = S.away; ctx.fillRect(W * 0.63, 0, W * 0.37, H); ctx.fillStyle = "#101218"; ctx.fillRect(W * 0.37, 0, W * 0.26, H); }
  if (S.key === "arena" || S.key === "klasik") { const d = H * 0.12; quad(ctx, [[0, 0], [W * 0.38 + d, 0], [W * 0.38 - d, H], [0, H]], lin(ctx, 0, 0, W * 0.38, 0, [[0, S.home], [1, a2(S.home, 0.25)]])); quad(ctx, [[W * 0.62 + d, 0], [W, 0], [W, H], [W * 0.62 - d, H]], lin(ctx, W, 0, W * 0.62, 0, [[0, S.away], [1, a2(S.away, 0.25)]])); }
  if (S.key === "kesik") { ctx.lineWidth = 5; ctx.strokeStyle = S.accent; shape(ctx, 12, 12, W - 24, H - 24, { ...S, cut: 36 }, 0); ctx.stroke(); }
  const ink = (side) => (S.key === "blok" ? inkOn(side === "home" ? S.home : S.away) : dark || veil ? "#fff" : L.text);
  [["home", m.homeName, m.homeScore, 1], ["away", m.awayName, m.awayScore, -1]].forEach(([side, name, sc, s]) => {
    const X = (q) => (s > 0 ? q : W - q); const d = Math.min(H * 0.6, 230);
    crest(ctx, E, S, snap, side, X(50 + d / 2), cy, d, ink(side));
    const sh = Math.min(H * 0.62, 260); const sx = 675;
    if (S.tiles) dotText(ctx, String(sc), X(sx), cy - sh / 2, String(sc).length > 1 ? sh * 0.7 : sh, "#fff0c9", "rgba(255,170,80,0.09)", { align: "center" });
    else drawText(ctx, String(sc), X(sx), cy + sh * 0.03, { font: S.D(sh * (String(sc).length > 1 ? 0.7 : 1.15)), color: S.key === "kesik" ? "#ffe08a" : ink(side), align: "center" });
    say(ctx, E, S, name, X(50 + d + 26), cy + 3, sx - 90 - (50 + d + 26), [96, 82, 70, 58, 48, 40], ink(side), s > 0 ? "left" : "right", Math.min(1, H / 360));
    if (S.key !== "blok" && S.key !== "arena" && S.key !== "klasik") { ctx.fillStyle = side === "home" ? S.home : S.away; ctx.fillRect(s > 0 ? 0 : W - 16, 0, 16, H); }
  });
  // Logo üstte, saat altında: skorların arasında tek sütun
  const cx = W / 2; const tk = S.key === "tabela" ? "#ffb347" : S.key === "blok" || dark || veil ? "#fff" : L.text;
  if (mk) drawMark(ctx, E, S, cx, H * 0.37, H * 0.26, { shadow: false });
  const line = joined(c); const px = Math.min(H * 0.2, 96) * (S.key === "cam" || S.key === "neon" ? 0.85 : 1); let f = S.D(px); const lw = E.M(line, f); if (lw > 440) f = S.D((px * 440) / lw);
  drawText(ctx, line, cx, mk ? H * 0.83 : cy, { font: f, color: tk, align: "center" });
}

/** Tam ekran skor tabelası. E: makeEnv ortamı (1920 genişlik). */
export function drawLedBoard(ctx, E0, snap) {
  const L = ledLook(snap);
  if (!L) return false;
  const E = { ...E0, B: L.B, P: L.B.palette };
  const { S } = L;
  const on = (ev) => ev?.since && E.now >= ev.since && E.now < Math.min(ev.until, ev.since + HOLD_MS);
  const goal = on(snap.goal) ? snap.goal : null;
  const ev = !goal && on(snap.event) && snap.event.kind !== "goal" && snap.notices?.card !== "yok" ? snap.event : null;
  const cur = goal || ev;
  // Bildirim ekranı bütünüyle örtünce tabela boşuna çizilmez.
  if (!cur || E.now - cur.since < 900 || Math.min(cur.until, cur.since + HOLD_MS) - E.now < 700) {
    backdrop(ctx, E.W, E.H, L, E.now, S.home, S.away);
    const c = bugClock(snap, E.now);
    if (E.H < 640) stripBoard(ctx, E, L, snap, c); else (BOARDS[S.key] || BOARDS.klasik)(ctx, E, L, snap, c);
  }
  if (cur) ledMoment(ctx, E, L, snap, cur, goal ? "goal" : cur.kind);
  return true;
}
