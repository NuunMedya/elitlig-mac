// Yayın grafikleri · LED ANLARI: gol, kart ve değişiklik. Ekranı paketin kendi biçimi örter
// (yıldız, kalkan, altıgen, blok, eğik plaka, ampul, daire, saha, bayrak), sonra söz ve oyuncu gelir.
//
//   0–0,7 sn   örtü açılır
//   –%32       söz: "GOL" (yuvarlak madalyalı paketlerde O harfi Elitlig logosudur) / kart / değişiklik
//   –son       oyuncu: fotoğraf, ad, dakika, yeni skor (eski sayıdan yuvarlanarak)
//   son 0,6 sn örtü geri çekilir
import { drawContain, drawCover, drawText, imgReady, initialsOf, roundRect } from "./canvas";
import { drawMark, hexPath, markOn, shieldPath, starPath } from "./drawMark";
import { HOLD_MS, a2, backdrop, crest, dotText, fitName, glow, lin, quad, say, tube } from "./drawLed";
import { inkOn } from "./themes";

const TAU = Math.PI * 2;
const c1 = (v) => Math.min(1, Math.max(0, v));
const out = (v) => 1 - (1 - c1(v)) ** 4;
const back = (v) => { const t = c1(v) - 1; return 1 + 2.4 * t ** 3 + 1.4 * t ** 2; };
const io = (v) => { const t = c1(v); return t < 0.5 ? 4 * t ** 3 : 1 - ((-2 * t + 2) ** 3) / 2; };
const rnd = (i, s = 1) => { const x = Math.sin(i * 127.1 * s + 311.7) * 43758.5453; return x - Math.floor(x); };
const CARD = { yellow: "#f7c600", red: "#e0182d" };

/** Örtünün kırpma yolu; q 0…1 (1 = ekran tam örtülü). */
export function coverPath(ctx, key, W, H, q) {
  const cx = W / 2; const cy = H / 2; const R = Math.hypot(W, H) / 2;
  const rects = (n, fn) => { ctx.beginPath(); for (let i = 0; i < n; i += 1) fn(i, out(c1(q * 1.7 - (i / n) * 0.7))); };
  switch (key) {
    case "kesik": shieldPath(ctx, cx, cy, q * R * 1.35); return;
    case "neon": hexPath(ctx, cx, cy, q * R * 1.2, q * 0.6); return;
    case "blok": rects(5, (i, e) => { const w = W / 5; const h = H * e; ctx.rect(i * w - 1, i % 2 ? H - h : 0, w + 2, h); }); return;
    case "arena": { const s = H * 0.3; const e = q * (cx + s); quad(ctx, [[cx - e, 0], [cx + e, 0], [cx + e - s * (1 - q), H], [cx - e + s * (1 - q), H]]); return; }
    case "tabela": { ctx.beginPath(); const n = 24; const h = (H / Math.ceil((n * H) / W)); const w = W / n; for (let y = 0; y < H / h; y += 1) for (let x = 0; x < n; x += 1) { const r = c1(q * 2.2 - rnd(x + y * 31) * 1.1) * w * 0.8; if (r > 0) { ctx.moveTo((x + 0.5) * w + r, (y + 0.5) * h); ctx.arc((x + 0.5) * w, (y + 0.5) * h, r, 0, TAU); } } return; }
    case "cizgi": { ctx.beginPath(); const w = W * q; ctx.rect(cx - w / 2, 0, w, H); return; }
    case "katman": { const s = H * 0.8; const e = q * (W + s * 2); quad(ctx, [[-s, 0], [-s + e, 0], [-s * 2 + e, H], [-s * 2, H]]); return; }
    case "cam": ctx.beginPath(); ctx.arc(cx, cy, q * R * 1.02, 0, TAU); return;
    default: starPath(ctx, cx, cy, q * R * 2.1, 0.55, -0.1 + (1 - q) * 1.2);
  }
}

/** Yıldız ve şerit konfeti (takım renkleriyle). */
function confetti(ctx, W, H, t, cols, n = 90) {
  for (let i = 0; i < n; i += 1) {
    const x0 = rnd(i) * W; const sp = 260 + rnd(i, 2) * 420; const y = ((t * sp) / 1000 + rnd(i, 3) * H * 1.4) % (H * 1.4) - H * 0.2;
    if ((t * sp) / 1000 < y) continue;
    ctx.save(); ctx.translate(x0 + Math.sin(t / 420 + i) * 40, y); ctx.rotate(t / 380 + i); ctx.scale(1, Math.cos(t / 190 + i * 2)); ctx.fillStyle = cols[i % cols.length];
    if (i % 3) ctx.fillRect(-13, -6, 26, 12); else { starPath(ctx, 0, 0, 17); ctx.fill(); }
    ctx.restore();
  }
}
function rays(ctx, cx, cy, R, rot, n, col) { ctx.fillStyle = col; for (let i = 0; i < n; i += 1) { const a = (i / n) * TAU + rot; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.lineTo(cx + Math.cos(a + TAU / n / 2) * R, cy + Math.sin(a + TAU / n / 2) * R); ctx.closePath(); ctx.fill(); } }
function letter(ctx, ch, x, y, font, fill, k, stroke = null, lw = 6) { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.font = font; ctx.textAlign = "center"; ctx.textBaseline = "middle"; if (stroke) { ctx.lineJoin = "round"; ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.strokeText(ch, 0, 0); } if (fill) { ctx.fillStyle = fill; ctx.fillText(ch, 0, 0); } ctx.restore(); }

/** Harfler tek tek çarpar; round: O harfi logonun kendisi. */
function slam(ctx, E, S, t, word, px, y, fill, { round = false, stroke = null, lw = 6, fillFor = null } = {}) {
  const { W } = E; const chars = [...word]; const f = S.D(px); const gap = px * 0.02; const useMark = round && word === "GOL" && markOn(E);
  const ws = chars.map((c) => (useMark && c === "O" ? px * 0.78 : E.M(c, f) + gap)); let x = W / 2 - ws.reduce((a, b) => a + b, 0) / 2;
  chars.forEach((c, i) => {
    const p = (t - i * (900 / Math.max(3, chars.length * 1.6))) / 420; const cx = x + ws[i] / 2; x += ws[i];
    if (p <= 0) return;
    const k = 1 + 2.4 * (1 - out(p)); ctx.save(); ctx.globalAlpha *= c1(p * 3);
    if (useMark && c === "O") { ctx.translate(cx, y); ctx.rotate((1 - out(p)) * 4); ctx.scale(k, k); drawMark(ctx, E, S, 0, 0, px * 0.36, { shadow: false }); } else letter(ctx, c, cx, y + px * 0.03, f, fillFor ? fillFor(i) : fill, k, stroke, lw);
    ctx.restore();
  });
}

/* ───────── söz ───────── */
function goalWord(ctx, E, L, t, col, word) {
  const { S } = L; const { W, H } = E; const ink = inkOn(col); const cy = H / 2; const own = word.length > 3;
  let px = Math.min(H * 0.98, 980); const total = E.M(word, S.D(px)); if (total > W * 0.86) px *= (W * 0.86) / total;
  const shake = t < 1500 ? Math.sin(t / 22) * 10 * (1 - t / 1500) : 0; ctx.save(); ctx.translate(shake, shake * 0.6);
  switch (S.key) {
    case "kesik": rays(ctx, W / 2, cy, W, t / 5200, 18, "rgba(255,220,130,0.13)"); glow(ctx, W / 2, cy, H * 0.8, S.accent, 0.4); slam(ctx, E, S, t, word, px * 0.92, cy, lin(ctx, 0, -px * 0.4, 0, px * 0.4, [[0, "#fff8dc"], [0.48, S.accent], [0.52, "#8d6712"], [1, "#ffe596"]])); confetti(ctx, W, H, t, [S.accent, "#fff1bf", col], 70); break;
    case "neon": { const on = t < 260 ? 0 : t < 760 ? (Math.floor(t / 70) % 2 ? 1 : 0.15) : 1; for (let i = 0; i < 4; i += 1) { const q = ((t / 900 + i / 4) % 1); hexPath(ctx, W / 2, cy, 120 + q * W * 0.7, Math.PI / 6); ctx.strokeStyle = a2(col, 0.7 * (1 - q)); ctx.lineWidth = 4 + q * 20; ctx.stroke(); } ctx.globalAlpha *= on; const f = S.D(px * 0.95); for (const [lw, a] of [[44, 0.12], [26, 0.2], [14, 0.95]]) letter(ctx, word, W / 2, cy + px * 0.04, f, null, 1, a2(col, a), lw); letter(ctx, word, W / 2, cy + px * 0.04, f, "#0a0418", 1, "#fff", 4); break; }
    case "blok": { const rows = H < 640 ? 2 : 3; const rh = H / rows; const f = S.D(rh * (own ? 0.9 : 1.3)); const ww = E.M(word, f) + rh * 0.3; for (let r = 0; r < rows; r += 1) { const dir = r % 2 ? 1 : -1; const e = out((t - r * 110) / 500); const off = ((t * 0.5) % ww) * dir; ctx.save(); ctx.beginPath(); ctx.rect(0, r * rh, W, rh); ctx.clip(); ctx.fillStyle = r % 2 ? "#101218" : col; ctx.fillRect(dir < 0 ? W * (1 - e) : 0, r * rh, W * e, rh); if (e > 0.3) for (let x = -ww * 2; x < W + ww * 2; x += ww) letter(ctx, word, x + off + ww / 2, r * rh + rh * 0.55, f, r % 2 ? "#fff" : ink, 1); ctx.restore(); } break; }
    case "arena": { const e = out(t / 480); const d = H * 0.16; for (let i = 0; i < 9; i += 1) { const x = ((t * (1.1 + rnd(i)) + rnd(i, 4) * W * 2) % (W * 1.6)) - W * 0.3; const h = 10 + rnd(i, 6) * 46; const y = rnd(i, 5) * H; quad(ctx, [[x + d * 0.2, y], [x + 520, y], [x + 520 - d * 0.2, y + h], [x, y + h]], "rgba(255,255,255,0.16)"); } quad(ctx, [[-W + e * W + d, cy - H * 0.34], [e * W + d, cy - H * 0.34], [e * W - d, cy + H * 0.34], [-W + e * W - d, cy + H * 0.34]], a2(S.deep, 0.6)); ctx.save(); ctx.translate((1 - out((t - 120) / 520)) * W, 0); letter(ctx, word, W / 2 + 26, cy + px * 0.06, S.D(px), a2(S.deep, 0.9), 1); letter(ctx, word, W / 2, cy + px * 0.03, S.D(px), "#fff", 1); ctx.restore(); break; }
    case "tabela": { const blink = t > 900 && Math.floor(t / 160) % 2 && t < 1700; if (own || H < 300) slam(ctx, E, S, t, word, px * 0.9, cy, "#ffe3a3"); else { const h = Math.min(H * 0.72, (W * 0.84 * 7) / 17); dotText(ctx, word.slice(0, Math.min(3, 1 + Math.floor(t / 260))), W / 2 - (h / 7) * 8.5, cy - h / 2, h, blink ? "#ff8a2b" : "#fff0c9", "rgba(255,170,80,0.1)"); } for (let i = 0; i < 48; i += 1) { ctx.fillStyle = (i + Math.floor(t / 90)) % 4 ? a2(col, 0.4) : "#fff"; for (const y of [30, H - 30]) { ctx.beginPath(); ctx.arc(30 + (i * (W - 60)) / 47, y, 12, 0, TAU); ctx.fill(); } } break; }
    case "cam": for (let i = 0; i < 5; i += 1) { const q = ((t / 1500 + i / 5) % 1); ctx.beginPath(); ctx.arc(W / 2, cy, q * W * 0.62, 0, TAU); ctx.fillStyle = `rgba(255,255,255,${0.1 * (1 - q)})`; ctx.fill(); ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - q)})`; ctx.lineWidth = 4; ctx.stroke(); } slam(ctx, E, S, t, word, px * 0.92, cy, "#fff", { round: true }); break;
    case "cizgi": { // Top ağa gider, sonra söz
      const q = io(t / 620); const gx = W - 40; ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 3; const bulge = t > 620 ? 110 * Math.exp(-(t - 620) / 420) * Math.cos((t - 620) / 90) : 0; for (let i = 0; i <= 14; i += 1) { const y = H * 0.1 + (i / 14) * H * 0.8; const b = bulge * Math.exp(-(((i - 7) / 3) ** 2)); ctx.beginPath(); ctx.moveTo(gx - 210, y); ctx.quadraticCurveTo(gx - 60 + b, y, gx + b, y); ctx.stroke(); } for (let i = 0; i < 6; i += 1) { ctx.beginPath(); ctx.moveTo(gx - 210 + i * 42, H * 0.1); ctx.quadraticCurveTo(gx - 210 + i * 42 + bulge, cy, gx - 210 + i * 42, H * 0.9); ctx.stroke(); }
      const bx = 120 + q * (gx - 230); for (let i = 1; i < 16; i += 1) { ctx.globalAlpha = 0.3 * (1 - i / 16) * (t < 800 ? 1 : 0); ctx.beginPath(); ctx.arc(bx - i * 34 * (1 - q * 0.5), cy, 38 - i * 2, 0, TAU); ctx.fillStyle = "#fff"; ctx.fill(); } ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(bx, cy, 40, 0, TAU); ctx.fill(); if (t > 560) slam(ctx, E, S, t - 560, word, px * 0.94, cy, "#fff"); break; }
    case "katman": slam(ctx, E, S, t, word, px, cy + H * 0.02, "#fff", { stroke: S.deep, lw: 34 }); confetti(ctx, W, H, t, ["#fff", S.deep, S.accent], 80); break;
    default: rays(ctx, W / 2, cy, W, t / 4000, 22, "rgba(255,255,255,0.12)"); slam(ctx, E, S, t, word, px * 0.92, cy, ink, { round: true }); confetti(ctx, W, H, t, ["#fff", S.strong, S.accent], 80);
  }
  ctx.restore();
}

/** Kart havada döner ve ekrana oturur. */
function flipCard(ctx, cx, cy, h, t, col) {
  const w = h * 0.7; const land = out(t / 900); const ang = (1 - land) * Math.PI * 3.5; const sx = Math.cos(ang) || 0.01;
  ctx.save(); ctx.translate(cx, cy + (1 - land) * h * 0.9); ctx.rotate(-0.1 + (1 - land) * 0.7); ctx.scale(Math.abs(sx), 1);
  roundRect(ctx, -w / 2 + 16, -h / 2 + 18, w, h, h * 0.07); ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fill();
  roundRect(ctx, -w / 2, -h / 2, w, h, h * 0.07); ctx.fillStyle = lin(ctx, -w / 2, -h / 2, w / 2, h / 2, sx > 0 ? [[0, "#ffffff"], [0.12, col], [1, col]] : [[0, "#d7d7de"], [1, "#b7b7c2"]]); ctx.fill();
  const g = c1((t - 900) / 700); if (g > 0 && g < 1) { ctx.save(); roundRect(ctx, -w / 2, -h / 2, w, h, h * 0.07); ctx.clip(); const x = -w + g * w * 2; quad(ctx, [[x, -h / 2], [x + w * 0.3, -h / 2], [x, h / 2], [x - w * 0.3, h / 2]], "rgba(255,255,255,0.55)"); ctx.restore(); }
  ctx.restore();
}

/* ───────── oyuncu ───────── */
const SHAPED = { kesik: (c, x, y, r) => shieldPath(c, x, y, r), neon: (c, x, y, r) => hexPath(c, x, y, r * 1.08), cam: (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); }, klasik: (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); }, tabela: (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); } };
/** Fotoğraf paketin çerçevesinde; yoksa arma, o da yoksa forma numarası. */
function portrait(ctx, E, S, snap, url, side, x, y, r, col, name, number) {
  const p = SHAPED[S.key] || ((c, cx, cy, q) => roundRect(c, cx - q, cy - q, q * 2, q * 2, S.key === "katman" ? 26 : 0));
  p(ctx, x, y, r * 1.06); ctx.fillStyle = S.key === "kesik" ? S.accent : S.key === "neon" ? col : "#fff"; ctx.fill();
  ctx.save(); p(ctx, x, y, r); ctx.clip(); ctx.fillStyle = lin(ctx, 0, y - r, 0, y + r, [[0, col], [1, S.deep]]); ctx.fillRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4);
  const im = E.img(url);
  if (imgReady(im)) drawCover(ctx, im, x - r, y - r, r * 2, r * 2.1);
  else if (!drawContain(ctx, E.img(snap.logos[side]), x - r * 0.62, y - r * 0.62, r * 1.24, r * 1.24)) drawText(ctx, number || initialsOf(name), x, y, { font: S.D(r), color: inkOn(col), align: "center" });
  ctx.restore();
}
function rollScore(ctx, E, S, snap, side, x, y, px, t, ink, goal) {
  const f = S.D(px); const gap = px * 0.42;
  ["home", "away"].forEach((s, i) => { const v = s === "home" ? snap.match.homeScore : snap.match.awayScore; const cx = x + (i ? gap : -gap); const mine = goal && s === side; const q = mine ? io((t - 350) / 620) : 1; ctx.save(); ctx.beginPath(); ctx.rect(cx - px * 0.5, y - px * 0.5, px, px); ctx.clip(); if (q < 1) drawText(ctx, String(Math.max(0, v - 1)), cx, y + q * px, { font: f, color: ink, align: "center" }); drawText(ctx, String(v), cx, y - (1 - q) * px, { font: f, color: ink, align: "center" }); ctx.restore(); });
  ctx.fillStyle = ink; ctx.globalAlpha *= 0.6; ctx.fillRect(x - px * 0.09, y - px * 0.03, px * 0.18, px * 0.055); ctx.globalAlpha /= 0.6;
}
/** Oyuncu sahnesi: kurulum pakete göre solda, ortada ya da sağda. */
const PLACE = { klasik: "mid", kesik: "mid", cam: "mid", blok: "left", katman: "left", arena: "left", neon: "right", tabela: "right", cizgi: "right" };
function player(ctx, E, L, snap, ev, t, col, { goal, card, label, ink }) {
  const { S } = L; const { W, H } = E; const name = ev.name || ev.player || ev.team || ""; const flat = H < 640; const place = flat ? "left" : PLACE[S.key] || "left"; const v = H / 1080;
  const a = back(t / 640); const b = out((t - 180) / 520); const c = out((t - 340) / 520);
  const info = [ev.team && ev.team !== name ? ev.team : null, ev.minute != null ? `${ev.minute}. dakika` : null].filter(Boolean).join("   "); const extra = goal && ev.nth > 1 ? `Bu maçtaki ${ev.nth}. golü` : "";
 
  if (flat) {
    const r = H * 0.4; portrait(ctx, E, S, snap, ev.image, ev.side, 70 + r - (1 - a) * 400, H / 2, r, col, name, ev.number);
    if (card) flipCard(ctx, 130 + r * 2 + H * 0.2, H / 2, H * 0.6, t + 500, card); const x = 120 + r * 2 + (card ? H * 0.5 : 0); const room = W - x - 470;
    const [ht, hf] = fitName(E, S, [label, info].filter(Boolean).join("   "), room, [70, 58, 48, 40], Math.min(1.2, H / 330)); ctx.save(); ctx.globalAlpha *= b; ctx.translate((1 - b) * 90, 0); drawText(ctx, ht, x, H * 0.28, { font: hf, color: ink }); const [nt, nf] = fitName(E, S, name, room, [190, 160, 136, 116, 96, 80], Math.min(1.2, H / 380)); drawText(ctx, nt, x, H * 0.63, { font: nf, color: ink }); ctx.restore();
    ctx.save(); ctx.globalAlpha *= c; rollScore(ctx, E, S, snap, ev.side, W - 235, H / 2, Math.min(H * 0.72, 270), t, ink, goal); ctx.restore(); return;
  }
  if (place === "mid") {
    const r = 300 * v; const y = H * 0.39; portrait(ctx, E, S, snap, ev.image, ev.side, W / 2, y + (1 - a) * 300, r * (0.6 + 0.4 * a), col, name, ev.number);
    if (card) flipCard(ctx, W / 2 + r * 1.02, y + r * 0.42, r * 0.95, t + 350, card);
    ctx.save(); ctx.globalAlpha *= b; ctx.translate((1 - b) * -160, 0); say(ctx, E, S, label, 300, y - 90 * v, 480, [150, 126, 104, 88], ink, "center", v); say(ctx, E, S, info, 300, y + 160 * v, 500, [68, 58, 50], ink, "center", v); ctx.restore();
    ctx.save(); ctx.globalAlpha *= c; ctx.translate((1 - c) * 160, 0); rollScore(ctx, E, S, snap, ev.side, W - 300, y, 330 * v, t, ink, goal); if (extra) drawText(ctx, extra, W - 300, y + 210 * v, { font: S.D(54 * v), color: ink, align: "center" }); ctx.restore();
    ctx.save(); ctx.globalAlpha *= b; const [nt, nf] = fitName(E, S, name, W - 200, [230, 200, 170, 140, 112], v); drawText(ctx, nt, W / 2, H * 0.84 + (1 - b) * 70, { font: nf, color: ink, align: "center" }); ctx.restore(); return;
  }
  // Yanda boydan boya fotoğraf, öbür yanda söz, ad ve skor
  const s = place === "left" ? 1 : -1; const X = (q) => (s > 0 ? q : W - q); const pw = 760; const al = s > 0 ? "left" : "right"; const im = E.img(ev.image); const dx = (1 - out(t / 620)) * -pw;
  ctx.save();
  const d = S.key === "arena" ? 120 : S.key === "katman" ? -70 : 0; quad(ctx, [[X(dx), 0], [X(dx + pw + d), 0], [X(dx + pw - d), H], [X(dx), H]]); ctx.clip(); ctx.fillStyle = lin(ctx, 0, 0, 0, H, [[0, S.key === "blok" ? "#101218" : S.deep], [1, col]]); ctx.fillRect(0, 0, W, H);
  if (S.key === "neon") for (let i = 1; i < 6; i += 1) { hexPath(ctx, X(dx + pw / 2), H / 2, i * 150 + ((t / 14) % 150), Math.PI / 6); ctx.strokeStyle = a2(col, 0.5); ctx.lineWidth = 4; ctx.stroke(); }
  if (S.key === "tabela") { ctx.fillStyle = "rgba(255,200,120,0.12)"; for (let y = 14; y < H; y += 26) for (let x = 0; x < pw; x += 26) ctx.fillRect(X(x) - 4, y, 8, 8); }
  if (ev.number) drawText(ctx, ev.number, X(dx + pw / 2), H * 0.4, { font: S.D(860 * v), color: "#fff", align: "center", alpha: 0.13 });
  if (imgReady(im)) { const k = 1.02 + 0.05 * c1(t / 5000); drawCover(ctx, im, X(dx + pw / 2) - (pw * k) / 2 - 30, H * 0.06, pw * k + 60, H * 0.96 * k); } else crest(ctx, E, S, snap, ev.side, X(dx + pw / 2), H / 2, 520 * v, "#fff");
  ctx.restore();
  if (S.key === "neon") tube(ctx, () => { ctx.beginPath(); ctx.moveTo(X(dx + pw), 0); ctx.lineTo(X(dx + pw), H); }, col, 5); else if (S.key !== "blok") quad(ctx, [[X(dx + pw + d), 0], [X(dx + pw + d + 18), 0], [X(dx + pw - d + 18), H], [X(dx + pw - d), H]], S.key === "tabela" ? S.digit : "#fff");
  const tx = pw + 100; const room = W - tx - 70;
  if (card) flipCard(ctx, X(tx + 120), H * 0.175, 250 * v, t + 350, card);
  ctx.save(); ctx.globalAlpha *= b; ctx.translate((1 - b) * 160 * s, 0); const lx = card ? tx + 270 : tx; const [lt, lf] = fitName(E, S, label, W - lx - 60, [220, 190, 160, 130, 104, 84], v); drawText(ctx, lt, X(lx), H * 0.2, { font: lf, color: ink, align: al });
  say(ctx, E, S, name, X(tx), H * 0.47, room, [230, 200, 172, 146, 124, 104], ink, al, v); say(ctx, E, S, [info, extra].filter(Boolean).join("   "), X(tx), H * 0.67, room, [64, 56, 48, 42], ink, al, v, { wrap: false }); ctx.restore();
  ctx.save(); ctx.globalAlpha *= c; const sx = X(tx + 250); rollScore(ctx, E, S, snap, ev.side, sx, H * 0.85, 250 * v, t, ink, goal); crest(ctx, E, S, snap, "home", sx - 250 * v, H * 0.85, 130 * v, ink); crest(ctx, E, S, snap, "away", sx + 250 * v, H * 0.85, 130 * v, ink); ctx.restore();
}

/** Değişiklik: ekran ikiye ayrılır, giren yükselir, çıkan alçalır. */
function substitution(ctx, E, L, snap, ev, t, col, outName) {
  const { S } = L; const { W, H } = E; const e = out(t / 620); const v = H / 1080; const flat = H < 640; const d = { arena: 90, katman: -60, neon: 60 }[S.key] || 0; const G = "#0f9d58"; const R = "#c81e32";
  [[ev.name || ev.player, ev.image, G, 1, "Giren"], [outName, ev.outImage, R, -1, "Çıkan"]].forEach(([name, url, c, s, tag]) => {
    const X = (q) => (s > 0 ? q : W - q); const hw = W / 2; const oy = (1 - e) * H * s;
    ctx.save(); ctx.translate(0, oy); quad(ctx, [[X(0), 0], [X(hw + d * s), 0], [X(hw - d * s), H], [X(0), H]], lin(ctx, 0, s > 0 ? H : 0, 0, s > 0 ? 0 : H, [[0, c], [1, S.key === "blok" ? c : S.deep]])); ctx.clip();
    // Yön okları akar
    for (let i = 0; i < 7; i += 1) { const y0 = ((i * 220 * v + (t * 0.16) % (220 * v)) % (H + 440 * v)) - 220 * v; const y = s > 0 ? H - y0 : y0; ctx.beginPath(); ctx.moveTo(X(0), y + 130 * v * s); ctx.lineTo(X(hw / 2), y); ctx.lineTo(X(hw), y + 130 * v * s); ctx.strokeStyle = "rgba(255,255,255,0.09)"; ctx.lineWidth = 44 * v; ctx.stroke(); }
    const r = flat ? H * 0.36 : 255 * v; const q = back((t - 260) / 620); const px = flat ? X(60 + r) : X(hw / 2); const py = flat ? H / 2 : H * 0.37; ctx.save(); ctx.globalAlpha *= c1((t - 200) / 300); portrait(ctx, E, S, snap, url, ev.side, px, py + (1 - q) * 160 * s, r, col, name, ""); ctx.restore();
    const b = out((t - 420) / 520); ctx.save(); ctx.globalAlpha *= b; const al = flat ? (s > 0 ? "left" : "right") : "center"; const nx = flat ? X(100 + r * 2) : X(hw / 2); const room = flat ? hw - 260 - r * 2 : hw - 120;
    drawText(ctx, tag, nx, flat ? H * 0.24 : H * 0.7, { font: S.D(flat ? H * 0.17 : 84 * v), color: "#fff", align: al, alpha: 0.85 }); say(ctx, E, S, name, nx, flat ? H * 0.6 : H * 0.85, room, [150, 128, 110, 94, 80, 66], "#fff", al, flat ? Math.min(1, H / 360) : v); ctx.restore(); ctx.restore();
  });
  const m = back((t - 520) / 520); if (m > 0) { ctx.save(); ctx.translate(W / 2, flat ? H / 2 : H * 0.37); ctx.scale(m, m); if (!drawMark(ctx, E, S, 0, 0, flat ? H * 0.24 : 130 * v, { shadow: false })) crest(ctx, E, S, snap, ev.side, 0, 0, 200 * v, "#fff"); ctx.restore(); if (ev.minute != null && !flat) { ctx.globalAlpha *= c1(m); drawText(ctx, `${ev.minute}'`, W / 2, H * 0.6, { font: S.D(110 * v), color: "#fff", align: "center" }); } }
}

const outOf = (ev) => ev.outName || (/^Çıkan:\s*(.+)$/.exec(String(ev.note || "")) || [])[1] || "";

/** Bildirim anını çizer (E: LED ortamı, L: ledLook). */
export function ledMoment(ctx, E, L, snap, ev, kind) {
  const { S } = L; const { W, H } = E; const dur = Math.min(ev.until - ev.since, HOLD_MS); const t = E.now - ev.since; const left = dur - t;
  const goal = kind === "goal"; const card = CARD[kind] || null; const outName = goal || card ? "" : outOf(ev); const team = ev.side === "away" ? S.away : S.home; const col = card || team;
  const inQ = io(t / 700); const q = left < 600 ? io(left / 600) : inQ; const word = Math.min(2700, dur * 0.34);
  ctx.save();
  // Örtünün önünde takım renginde ince bir kat koşar
  if (q < 1) { ctx.save(); coverPath(ctx, S.key, W, H, c1(q * 1.12 + 0.03)); ctx.fillStyle = left < 600 ? S.accent : "#fff"; ctx.fill(); ctx.restore(); coverPath(ctx, S.key, W, H, q); ctx.clip(); }
  // Zemin: gol sözünde takım rengi, sonrasında paketin sahnesi takım rengiyle
  const solo = S.key === "kesik" || S.key === "neon" || S.key === "tabela";
  const scene = () => { backdrop(ctx, W, H, L, E.now, solo ? team : col, solo ? team : col); if (S.key === "blok") { ctx.fillStyle = col; ctx.fillRect(0, 0, W, H); } else if (card) { ctx.fillStyle = a2(S.deep, 0.82); ctx.fillRect(0, 0, W, H); glow(ctx, W / 2, H / 2, W * 0.6, card, 0.34); } else if (S.key === "katman" || S.key === "cizgi" || S.key === "cam" || S.key === "arena" || S.key === "klasik") { ctx.fillStyle = lin(ctx, 0, 0, W, H, [[0, a2(col, 0.72)], [1, a2(S.deep, 0.8)]]); ctx.fillRect(0, 0, W, H); } };
  const ink = S.key === "blok" ? inkOn(col) : "#fff";
  if (outName) { scene(); substitution(ctx, E, L, snap, ev, t - 250, team, outName); ctx.restore(); return; }
  const label = goal ? (ev.own ? "Kendi kalesine" : ev.label || "Gol") : ev.title || ev.label || "";
  if (t < word && (goal || card)) {
    if (goal) { if (solo) scene(); else { ctx.fillStyle = lin(ctx, 0, 0, W, H, [[0, col], [1, S.key === "blok" ? col : a2(col, 1)]]); ctx.fillRect(0, 0, W, H); if (S.key !== "blok") { ctx.fillStyle = lin(ctx, 0, 0, 0, H, [[0, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,0.42)"]]); ctx.fillRect(0, 0, W, H); } } goalWord(ctx, E, L, t - 380, col, ev.own ? "KENDİ KALESİNE" : "GOL"); }
    else { // Kart: dolu renk, dönen kart ve söz
      ctx.fillStyle = S.key === "blok" ? "#101218" : S.deep; ctx.fillRect(0, 0, W, H); rays(ctx, W * 0.27, H / 2, W * 1.2, t / 6000, 16, a2(card, 0.2)); glow(ctx, W * 0.27, H / 2, H, card, 0.5); flipCard(ctx, W * 0.27, H / 2, H * 0.72, t - 260, card); const b = out((t - 800) / 480); ctx.save(); ctx.globalAlpha *= b; ctx.translate((1 - b) * 240, 0); say(ctx, E, S, label, W * 0.45, H / 2 + 6, W * 0.51, [390, 340, 290, 240, 200, 160, 120], "#fff", "left", H / 1080); ctx.restore(); }
  } else { scene(); player(ctx, E, L, snap, ev, t - (goal || card ? word : 350), team, { goal, card, label, ink }); if (goal && (S.key === "klasik" || S.key === "kesik" || S.key === "katman")) confetti(ctx, W, H, t, S.key === "kesik" ? [S.accent, "#fff1bf"] : ["#fff", S.accent, S.deep], 36); }
  // Söz bitince kısa ışık patlaması
  const fl = t - word; if ((goal || card) && fl >= 0 && fl < 260) { ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - fl / 260)})`; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}
