// YouTube yayın kapağı · LOGO DİZİSİ: ElitLig logosunun kompozisyonun parçası olduğu yedi şablon.
//
//   skorbord  yayındaki skorbordun dev hâli, logo ortada satırdan taşar
//   yildiz    logodaki yıldızdan büyüyen iki renkli dalgalar
//   yirtik    yırtılmış iki afiş, noktalı baskı, dev armalar
//   saha      kuşbakışı halı saha, logo başlama noktasında
//   bilet     maç bileti: saat koparılan parçada
//   manset    iki dev manşet, sağ üstte logo
//   forma     iki takımın forması, armalar göğüste
//
// Ölçü 1280×720. Sağ alt köşe YouTube'un süre etiketi için boş bırakılır.
// Ortak çizim araçları draw.js'ten gelir (kit); böylece iki dosya birbirini içe aktarmaz.
import { starPath } from "../graphics/drawMark";
import { COND, SANS } from "../fonts";
import { COVER_H as H, COVER_W as W, competitionLine, shade, upperTr, whereLine } from "./model";

const TAU = Math.PI * 2;
const ANTON = `"Anton", ${COND}`;
const DEEP = "#1a0526"; // ElitLig koyu moru
const poly = (ctx, pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };

export function logoTemplates(kit) {
  const { F, rgba, text, measure, fit, nameBlock, roundRect, radial, vignette, rng, grain, crest, liveBadge, brandMark, base, teamsOf, kicker, dayLine, infoRow, imgSize, drawContain } = kit;

  const lin = (ctx, x0, y0, x1, y1, ...stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, c]) => g.addColorStop(p, c)); return g; };
  const shadowed = (ctx, blur, y, fn, a = 0.5) => { ctx.save(); ctx.shadowColor = `rgba(0,0,0,${a})`; ctx.shadowBlur = blur; ctx.shadowOffsetY = y; fn(); ctx.restore(); };
  const live = (ctx, S, x, y, o = {}) => { if (S.show.live) liveBadge(ctx, upperTr(S.liveLabel), x, y, { h: 42, ...o }); };
  /** Ortadaki logo (genişliği ne olursa olsun kutuya sığar). */
  const logo = (ctx, D, S, I, cx, cy, size, o = {}) => {
    if (!S.show.brand) return;
    if (I.brand && imgSize(I.brand).w && drawContain(ctx, I.brand, cx - size / 2, cy - size / 2, size, size)) return;
    const f = fit(ctx, upperTr(D.brand.name || "ELİT LİG"), size * 1.05, size * 0.36, 800, COND, { minPx: 12 });
    text(ctx, f.text, cx, cy, { font: f.font, color: o.color || "#fff", align: "center" });
  };
  const timeOf = (D, S) => (S.show.time ? D.time : "");
  const dots = (ctx, x0, y0, x1, y1, step, size, color) => {
    ctx.save(); ctx.fillStyle = color; ctx.beginPath();
    for (let r = 0, y = y0; y < y1; y += step, r += 1) for (let x = x0 + (r % 2 ? step / 2 : 0); x < x1; x += step) { const q = typeof size === "function" ? size(x, y) : size; if (q > 0.3) { ctx.moveTo(x + q, y); ctx.arc(x, y, q, 0, TAU); } }
    ctx.fill(); ctx.restore();
  };

  /* ───────── Dev skorbord ───────── */
  function skorbord(ctx, D, S, C, I) {
    const T = teamsOf(D, I); const time = timeOf(D, S); const M = 640; const Y = 188; const B = 440;
    base(ctx, I, S, () => {
      ctx.fillStyle = lin(ctx, 0, 0, 0, H, [0, "#240838"], [1, "#0b0212"]); ctx.fillRect(0, 0, W, H);
      radial(ctx, 180, 320, 620, C.home, 0.42); radial(ctx, 1100, 320, 620, C.away, 0.42);
    });
    dots(ctx, 0, 0, W, H, 14, 1.5, "rgba(255,255,255,0.05)");
    vignette(ctx, 0.5);
    // plaka: iki eğik yarı
    const half = (pts, color, gx0, gx1) => shadowed(ctx, 46, 18, () => { poly(ctx, pts); ctx.fillStyle = lin(ctx, gx0, Y, gx1, B, [0, shade(color, 0.04)], [1, shade(color, -0.2)]); ctx.fill(); }, 0.55);
    half([[70, Y], [M, Y], [M, B], [28, B]], C.home, 40, M);
    half([[M, Y], [1210, Y], [1252, B], [M, B]], C.away, 1240, M);
    for (const [pts] of [[[[70, Y], [M, Y], [M, B], [28, B]]], [[[M, Y], [1210, Y], [1252, B], [M, B]]]]) {
      ctx.save(); poly(ctx, pts); ctx.clip();
      ctx.fillStyle = "rgba(255,255,255,0.13)"; ctx.fillRect(0, Y, W, 74);
      ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillRect(0, Y, W, 4);
      ctx.restore();
    }
    crest(ctx, T.home, 268, (Y + B) / 2, 292, C.home, { style: "bare" });
    crest(ctx, T.away, 1012, (Y + B) / 2, 292, C.away, { style: "bare" });
    // madalya: satırdan taşan logo
    const cy = (Y + B) / 2; const R = 172;
    shadowed(ctx, 50, 14, () => { ctx.beginPath(); ctx.arc(M, cy, R, 0, TAU); ctx.fillStyle = lin(ctx, M - R, cy - R, M + R, cy + R, [0, "#5b1690"], [1, DEEP]); ctx.fill(); }, 0.7);
    ctx.lineWidth = 7; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(M, cy, R - 3, 0, TAU); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.beginPath(); ctx.arc(M, cy, R - 18, 0, TAU); ctx.stroke();
    logo(ctx, D, S, I, M, cy, 236);
    kicker(ctx, competitionLine(D, S.show), M, 74, { size: 21, maxW: 640 });
    live(ctx, S, 52, 53);
    const sh = { color: "rgba(0,0,0,0.6)", blur: 14, y: 3 };
    const nw = time ? 440 : 540;
    nameBlock(ctx, D.home.name, 268, 540, nw, { px: 76, valign: "middle", shadow: sh, lineGap: 0.9 });
    nameBlock(ctx, D.away.name, 1012, 540, nw, { px: 76, valign: "middle", shadow: sh, lineGap: 0.9 });
    if (time) text(ctx, time, M, 556, { font: F(104, 800, COND), align: "center", shadow: sh });
    infoRow(ctx, D, { ...S, show: { ...S.show, time: false } }, M, 666, { size: 24, maxW: 980 });
  }

  /* ───────── Yıldız ───────── */
  function yildiz(ctx, D, S, C, I) {
    const T = teamsOf(D, I); const M = 640; const cy = 300; const time = timeOf(D, S);
    base(ctx, I, S, () => { ctx.fillStyle = "#12031c"; ctx.fillRect(0, 0, W, H); });
    // logodan büyüyen yıldız halkaları: sol yarı ev sahibi, sağ yarı deplasman
    for (const [x0, color, d] of [[0, C.home, -1], [M, C.away, 1]]) {
      ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, M, H); ctx.clip();
      for (let i = 7; i >= 0; i -= 1) {
        starPath(ctx, M, cy + 18, 250 + i * 118, 0.52, -0.1);
        ctx.fillStyle = i % 2 ? shade(color, -0.26 - i * 0.008) : shade(color, -0.02 - i * 0.018);
        ctx.fill();
      }
      ctx.fillStyle = lin(ctx, M, 0, M + d * M, 0, [0, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,0.3)"]); ctx.fillRect(x0, 0, M, H);
      ctx.restore();
    }
    grain(ctx, 0.06);
    ctx.fillStyle = lin(ctx, 0, 380, 0, H, [0, "rgba(10,2,16,0)"], [0.55, "rgba(10,2,16,0.78)"], [1, "rgba(10,2,16,0.96)"]); ctx.fillRect(0, 380, W, H - 380);
    shadowed(ctx, 60, 16, () => { starPath(ctx, M, cy + 18, 262, 0.56, -0.1); ctx.lineJoin = "round"; ctx.lineWidth = 16; ctx.strokeStyle = "#fff"; ctx.stroke(); ctx.fillStyle = lin(ctx, M, cy - 240, M, cy + 260, [0, "#54148a"], [1, DEEP]); ctx.fill(); }, 0.65);
    logo(ctx, D, S, I, M, cy + 12, 226);
    crest(ctx, T.home, 218, 292, 270, C.home, { style: "bare" });
    crest(ctx, T.away, 1062, 292, 270, C.away, { style: "bare" });
    const sh = { color: "rgba(0,0,0,0.6)", blur: 14, y: 3 };
    nameBlock(ctx, D.home.name, 52, 562, 440, { px: 74, align: "left", valign: "middle", shadow: sh, lineGap: 0.9 });
    nameBlock(ctx, D.away.name, 1228, 562, 440, { px: 74, align: "right", valign: "middle", shadow: sh, lineGap: 0.9 });
    if (time) text(ctx, time, M, 606, { font: F(84, 800, COND), align: "center", shadow: sh });
    kicker(ctx, competitionLine(D, S.show), 1228, 56, { size: 19, align: "right", maxW: 420 });
    infoRow(ctx, D, { ...S, show: { ...S.show, time: false } }, M, 676, { size: 21, maxW: 900 });
    live(ctx, S, 52, 36);
  }

  /* ───────── Yırtık afiş ───────── */
  const tear = (seed, x0, y0, x1, y1, amp, n) => { const r = rng(seed); const nx = y1 - y0; const ny = x0 - x1; const L = Math.hypot(nx, ny) || 1; let o = 0; return Array.from({ length: n + 1 }, (_, i) => { o = o * 0.55 + (r() - 0.5) * amp; const t = i / n; return [x0 + (x1 - x0) * t + (nx / L) * o, y0 + (y1 - y0) * t + (ny / L) * o]; }); };
  function yirtik(ctx, D, S, C, I) {
    const T = teamsOf(D, I); const time = timeOf(D, S);
    const left = tear(5, 726, -10, 560, H + 10, 30, 46); const right = tear(9, 764, -10, 596, H + 10, 30, 46);
    base(ctx, I, S, () => { ctx.fillStyle = "#f4efe6"; ctx.fillRect(0, 0, W, H); });
    const side = (edge, far, color, team, cx, dir) => {
      const path = () => poly(ctx, [[far, -10], ...edge, [far, H + 10]]);
      shadowed(ctx, 26, 4, () => { path(); ctx.fillStyle = color; ctx.fill(); }, 0.45);
      ctx.save(); path(); ctx.clip();
      ctx.fillStyle = lin(ctx, far, 0, 640, H, [0, shade(color, 0.03)], [1, shade(color, -0.2)]); ctx.fillRect(0, 0, W, H);
      dots(ctx, 0, 0, W, H, 17, (x, y) => 7.4 * Math.max(0, (dir < 0 ? (420 - x) : (x - 860)) / 460 + (y - 330) / 900), rgba(shade(color, -0.32), 0.75));
      crest(ctx, team, cx, 286, 450, color, { style: "bare" });
      ctx.restore();
    };
    side(left, -10, C.home, T.home, 312, -1);
    side(right, W + 10, C.away, T.away, 978, 1);
    grain(ctx, 0.08, { dark: true });
    // alt afiş parçası
    const strip = tear(21, -10, 520, W + 10, 498, 20, 70);
    shadowed(ctx, 30, -4, () => { poly(ctx, [...strip, [W + 10, H + 10], [-10, H + 10]]); ctx.fillStyle = "#f4efe6"; ctx.fill(); }, 0.5);
    poly(ctx, [...strip.map(([x, y], i) => [x, y + 9 + (i % 3) * 2]), [W + 10, H + 10], [-10, H + 10]]); ctx.fillStyle = "#130a18"; ctx.fill();
    nameBlock(ctx, D.home.name, 48, 602, 460, { px: 56, family: ANTON, weight: 400, align: "left", valign: "middle", lineGap: 1.12 });
    nameBlock(ctx, D.away.name, 1232, 602, 460, { px: 56, family: ANTON, weight: 400, align: "right", valign: "middle", lineGap: 1.12 });
    if (time) text(ctx, time, 640, 600, { font: F(92, 400, ANTON), color: "#ffd84d", align: "center" });
    infoRow(ctx, D, { ...S, show: { ...S.show, time: false } }, 640, 684, { size: 19, maxW: 860 });
    // logo parçası
    const piece = [...tear(31, 520, -10, 536, 196, 14, 16), ...tear(33, 536, 196, 772, 186, 14, 16), ...tear(35, 772, 186, 788, -10, 14, 16)];
    shadowed(ctx, 24, 8, () => { poly(ctx, piece); ctx.fillStyle = "#4d0f7c"; ctx.fill(); }, 0.55);
    logo(ctx, D, S, I, 654, 92, 158);
    live(ctx, S, 44, 36);
    const comp = competitionLine(D, S.show);
    if (comp) { const f = fit(ctx, upperTr(comp), 380, 22, 800, SANS, { spacing: 1.5, minPx: 13 }); const w = measure(ctx, f.text, f.font, f.spacing) + 28; ctx.fillStyle = "#130a18"; ctx.fillRect(1236 - w, 36, w, 42); text(ctx, f.text, 1222, 58, { font: f.font, align: "right", spacing: f.spacing }); }
  }

  /* ───────── Halı saha ───────── */
  function saha(ctx, D, S, C, I) {
    const T = teamsOf(D, I); const time = timeOf(D, S); const M = 640; const cy = 292; const BOT = 578;
    base(ctx, I, S, () => {
      for (let i = 0; i < 10; i += 1) { ctx.fillStyle = i % 2 ? "#1c7a3d" : "#176a34"; ctx.fillRect(i * 128, 0, 128, H); }
      radial(ctx, 640, 260, 760, "#d9ffb0", 0.2);
    });
    grain(ctx, 0.13, { dark: true });
    for (const [x, color] of [[0, C.home], [W, C.away]]) { ctx.fillStyle = lin(ctx, x, 0, x ? W - 520 : 520, 0, [0, rgba(color, 0.92)], [0.5, rgba(color, 0.5)], [1, rgba(color, 0)]); ctx.fillRect(x ? W - 520 : 0, 0, 520, BOT); }
    vignette(ctx, 0.45);
    // çizgiler
    ctx.save(); ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.rect(26, 26, W - 52, BOT + 60); ctx.moveTo(M, 26); ctx.lineTo(M, BOT); ctx.stroke();
    ctx.beginPath(); ctx.arc(M, cy, 214, 0, TAU); ctx.stroke();
    for (const x of [26, W - 26]) { ctx.beginPath(); ctx.arc(x, cy, 236, x === 26 ? -Math.PI / 2 : Math.PI / 2, x === 26 ? Math.PI / 2 : -Math.PI / 2); ctx.stroke(); }
    ctx.restore();
    shadowed(ctx, 40, 12, () => { ctx.beginPath(); ctx.arc(M, cy, 158, 0, TAU); ctx.fillStyle = lin(ctx, M, cy - 158, M, cy + 158, [0, "#5b1690"], [1, DEEP]); ctx.fill(); }, 0.6);
    ctx.lineWidth = 6; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(M, cy, 155, 0, TAU); ctx.stroke();
    logo(ctx, D, S, I, M, cy, 218);
    crest(ctx, T.home, 246, cy, 280, C.home, { style: "bare" });
    crest(ctx, T.away, 1034, cy, 280, C.away, { style: "bare" });
    ctx.fillStyle = "#0d0613"; ctx.fillRect(0, 520, W, 200);
    ctx.fillStyle = C.home; ctx.fillRect(0, 520, M, 8); ctx.fillStyle = C.away; ctx.fillRect(M, 520, M, 8);
    nameBlock(ctx, D.home.name, 246, 592, time ? 440 : 560, { px: 60, valign: "middle", lineGap: 0.9 });
    nameBlock(ctx, D.away.name, 1034, 592, time ? 440 : 560, { px: 60, valign: "middle", lineGap: 0.9 });
    if (time) text(ctx, time, M, 594, { font: F(98, 800, COND), align: "center" });
    infoRow(ctx, D, { ...S, show: { ...S.show, time: false } }, M, 684, { size: 21, maxW: 900 });
    live(ctx, S, 52, 48);
    const comp = competitionLine(D, S.show);
    if (comp) { const f = fit(ctx, upperTr(comp), 340, 18, 700, SANS, { spacing: 3, minPx: 12 }); const w = measure(ctx, f.text, f.font, f.spacing) + 36; roundRect(ctx, 1228 - w, 48, w, 42, 7); ctx.fillStyle = "#0d0613"; ctx.fill(); text(ctx, f.text, 1210, 70, { font: f.font, align: "right", spacing: f.spacing }); }
  }

  /* ───────── Maç bileti ───────── */
  function bilet(ctx, D, S, C, I) {
    const T = teamsOf(D, I); const time = timeOf(D, S);
    base(ctx, I, S, () => {
      ctx.fillStyle = lin(ctx, 0, 0, W, H, [0, C.home], [0.49, shade(C.home, -0.2)], [0.51, shade(C.away, -0.2)], [1, C.away]); ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(10,2,16,0.42)"; ctx.fillRect(0, 0, W, H);
    });
    dots(ctx, 0, 0, W, H, 26, 2, "rgba(255,255,255,0.07)");
    vignette(ctx, 0.5);
    ctx.save(); ctx.translate(640, 366); ctx.rotate(-0.035); ctx.translate(-640, -366);
    const X = 66; const Y = 92; const BW = 1148; const BH = 548; const STUB = 918; const PAPER = "#fbf7ef"; const INK = "#1b0a26";
    // kenarları dişli, koparma çizgisinde çentikli kâğıt
    const paper = () => { ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(STUB - 24, Y); ctx.arc(STUB, Y, 24, Math.PI, 0, true); ctx.lineTo(X + BW, Y); const n = 14; const s = BH / n; for (let i = 0; i < n; i += 1) ctx.arc(X + BW, Y + s * (i + 0.5), s * 0.3, -Math.PI / 2, Math.PI / 2, true); ctx.lineTo(X + BW, Y + BH); ctx.lineTo(STUB + 24, Y + BH); ctx.arc(STUB, Y + BH, 24, 0, Math.PI, true); ctx.lineTo(X, Y + BH); ctx.closePath(); };
    shadowed(ctx, 60, 26, () => { paper(); ctx.fillStyle = PAPER; ctx.fill(); }, 0.6);
    ctx.save(); paper(); ctx.clip();
    ctx.fillStyle = lin(ctx, 0, Y, 0, Y + BH, [0, "#57158c"], [1, "#2a0842"]); ctx.fillRect(X, Y, 206, BH);
    ctx.save(); ctx.globalAlpha = 0.14; ctx.fillStyle = "#fff"; starPath(ctx, X + 103, Y + BH - 40, 190, 0.5, -0.1); ctx.fill(); ctx.restore();
    ctx.fillStyle = C.home; ctx.fillRect(X + 206, Y + BH - 14, (STUB - X - 206) / 2, 14); ctx.fillStyle = C.away; ctx.fillRect(X + 206 + (STUB - X - 206) / 2, Y + BH - 14, (STUB - X - 206) / 2, 14);
    ctx.restore();
    logo(ctx, D, S, I, X + 103, Y + 128, 176);
    if (S.show.live) liveBadge(ctx, upperTr(S.liveLabel), X + 103, Y + BH - 84, { h: 40, align: "center" });
    const L = X + 206; const mid = (L + STUB) / 2;
    const comp = competitionLine(D, S.show);
    if (comp) { const f = fit(ctx, upperTr(comp), 560, 24, 800, SANS, { spacing: 1.5, minPx: 14 }); text(ctx, f.text, mid, Y + 50, { font: f.font, color: INK, align: "center", spacing: f.spacing }); ctx.fillStyle = rgba(INK, 0.16); ctx.fillRect(L + 34, Y + 84, STUB - L - 68, 2); }
    crest(ctx, T.home, mid - 162, Y + 226, 226, C.home, { style: "bare" });
    crest(ctx, T.away, mid + 162, Y + 226, 226, C.away, { style: "bare" });
    nameBlock(ctx, D.home.name, mid - 162, Y + 410, 286, { px: 58, color: INK, valign: "middle", lineGap: 0.92 });
    nameBlock(ctx, D.away.name, mid + 162, Y + 410, 286, { px: 58, color: INK, valign: "middle", lineGap: 0.92 });
    const where = whereLine(D, S.show);
    if (where) { const f = fit(ctx, where, 580, 22, 600, SANS, { minPx: 14 }); text(ctx, f.text, mid, Y + 500, { font: f.font, color: rgba(INK, 0.75), align: "center" }); }
    // koparılan parça
    ctx.save(); ctx.setLineDash?.([10, 10]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.35); ctx.beginPath(); ctx.moveTo(STUB, Y + 34); ctx.lineTo(STUB, Y + BH - 34); ctx.stroke(); ctx.restore();
    const sx = (STUB + X + BW - 14) / 2;
    if (time) text(ctx, time, sx, Y + 170, { font: F(118, 800, COND), color: INK, align: "center", spacing: -1 });
    if (S.show.date) {
      if (D.day) text(ctx, D.day, sx, Y + 264, { font: F(38, 700, COND), color: "#6d1fae", align: "center" });
      const f = fit(ctx, D.date, 236, 34, 600, COND, { minPx: 16 }); text(ctx, f.text, sx, Y + 306, { font: f.font, color: INK, align: "center" });
    }
    const r = rng(77); ctx.fillStyle = INK; for (let x = sx - 104; x < sx + 100;) { const w = 2 + Math.floor(r() * 4) * 2; ctx.fillRect(x, Y + 388, w, 104); x += w + 3 + Math.floor(r() * 3) * 2; }
    ctx.restore();
    grain(ctx, 0.05, { dark: true });
  }

  /* ───────── Dev manşet ───────── */
  function manset(ctx, D, S, C, I) {
    const T = teamsOf(D, I); const time = timeOf(D, S); const TOP = 78; const MID = 338; const BOT = 598;
    ctx.fillStyle = "#0e0415"; ctx.fillRect(0, 0, W, H);
    base(ctx, I, S, () => {
      ctx.fillStyle = "#0e0415"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = lin(ctx, 0, TOP, W, MID, [0, shade(C.home, 0.02)], [1, shade(C.home, -0.18)]); ctx.fillRect(0, TOP, W, MID - TOP);
      ctx.fillStyle = lin(ctx, 0, MID, W, BOT, [0, shade(C.away, -0.18)], [1, shade(C.away, 0.02)]); ctx.fillRect(0, MID, W, BOT - MID);
    });
    // armanın büyük gölgesi
    for (const [team, y, x] of [[T.home, TOP, 1080], [T.away, MID, 200]]) { if (!team.img) continue; ctx.save(); ctx.beginPath(); ctx.rect(0, y, W, 260); ctx.clip(); ctx.globalAlpha = 0.12; drawContain(ctx, team.img, x - 270, y - 140, 540, 540); ctx.restore(); }
    grain(ctx, 0.06);
    ctx.fillStyle = "#fff"; ctx.fillRect(0, MID - 3, W, 6);
    crest(ctx, T.home, 172, (TOP + MID) / 2, 224, C.home, { style: "bare" });
    crest(ctx, T.away, 1108, (MID + BOT) / 2, 224, C.away, { style: "bare" });
    const sh = { color: "rgba(0,0,0,0.35)", blur: 0, x: 5, y: 5 };
    // Tek satıra büyük sığmayan ad iki satıra bölünür (bandın içinde kalır).
    const big = (name, x, y, align) => {
      const one = measure(ctx, upperTr(name), F(164, 400, ANTON), 0.5) <= 640 * (164 / 116);
      nameBlock(ctx, name, x, y, 640, { px: one ? 164 : 100, family: ANTON, weight: 400, align, valign: "middle", lineGap: 1.14, maxLines: one ? 1 : 2, minPx: 40, shadow: sh });
    };
    big(D.home.name, 312, (TOP + MID) / 2 + 4, "left");
    big(D.away.name, 966, (MID + BOT) / 2 + 4, "right");
    const mx = 1108; const my = 196;
    shadowed(ctx, 40, 10, () => { ctx.beginPath(); ctx.arc(mx, my, 118, 0, TAU); ctx.fillStyle = lin(ctx, mx, my - 118, mx, my + 118, [0, "#5b1690"], [1, DEEP]); ctx.fill(); }, 0.55);
    ctx.lineWidth = 5; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(mx, my, 115, 0, TAU); ctx.stroke();
    logo(ctx, D, S, I, mx, my, 164);
    if (time) { text(ctx, time, 172, (MID + BOT) / 2 + 6, { font: F(98, 400, ANTON), align: "center", shadow: sh }); }
    live(ctx, S, 48, 19, { h: 40 });
    const comp = competitionLine(D, S.show);
    if (comp) { const f = fit(ctx, upperTr(comp), 620, 24, 700, SANS, { spacing: 2, minPx: 14 }); text(ctx, f.text, S.show.live ? 640 : 48, 40, { font: f.font, align: S.show.live ? "center" : "left", spacing: f.spacing }); }
    const day = dayLine(D, S); const where = whereLine(D, S.show);
    if (day) text(ctx, upperTr(day), 48, 660, { font: F(50, 700, COND), color: "#fff" });
    if (where) { const f = fit(ctx, where, 560, 30, 600, COND, { minPx: 16 }); text(ctx, f.text, 1060, 660, { font: f.font, color: "rgba(255,255,255,0.8)", align: "right" }); }
  }

  /* ───────── Formalar ───────── */
  const shirt = (ctx, cx, y, k) => {
    const p = (x, v) => [cx + x * k, y + v * k];
    ctx.beginPath(); ctx.moveTo(...p(-52, 6));
    ctx.quadraticCurveTo(...p(0, 60), ...p(52, 6));
    ctx.lineTo(...p(96, 20)); ctx.quadraticCurveTo(...p(140, 34), ...p(158, 74)); ctx.lineTo(...p(204, 176)); ctx.lineTo(...p(138, 206)); ctx.lineTo(...p(116, 158));
    ctx.quadraticCurveTo(...p(112, 300), ...p(120, 430)); ctx.quadraticCurveTo(...p(0, 448), ...p(-120, 430)); ctx.quadraticCurveTo(...p(-112, 300), ...p(-116, 158));
    ctx.lineTo(...p(-138, 206)); ctx.lineTo(...p(-204, 176)); ctx.lineTo(...p(-158, 74)); ctx.quadraticCurveTo(...p(-140, 34), ...p(-96, 20)); ctx.closePath();
  };
  function forma(ctx, D, S, C, I) {
    const T = teamsOf(D, I); const time = timeOf(D, S); const M = 640;
    base(ctx, I, S, () => {
      ctx.fillStyle = lin(ctx, 0, 0, 0, H, [0, "#2b0b42"], [1, "#0c0213"]); ctx.fillRect(0, 0, W, H);
      radial(ctx, 290, 260, 520, "#ffffff", 0.2); radial(ctx, 990, 260, 520, "#ffffff", 0.2);
    });
    ctx.save(); ctx.globalAlpha = 0.07; ctx.fillStyle = "#fff"; starPath(ctx, M, 330, 520, 0.5, -0.1); ctx.fill(); ctx.restore();
    grain(ctx, 0.06);
    const one = (team, cx, color, kind) => {
      const k = 1.14; const y = 34;
      shadowed(ctx, 50, 22, () => { shirt(ctx, cx, y, k); ctx.fillStyle = color; ctx.fill(); }, 0.6);
      ctx.save(); shirt(ctx, cx, y, k); ctx.clip();
      ctx.fillStyle = color; ctx.fillRect(cx - 260, 0, 520, H);
      ctx.fillStyle = shade(color, -0.17);
      if (kind) for (let i = -3; i <= 3; i += 1) ctx.fillRect(cx + i * 78 - 19, 0, 38, H);
      else for (let i = 0; i < 6; i += 1) ctx.fillRect(cx - 260, y + 88 + i * 84, 520, 42);
      // kumaş ışığı ve kıvrımlar
      ctx.fillStyle = lin(ctx, cx - 240, 0, cx + 240, 0, [0, "rgba(0,0,0,0.42)"], [0.24, "rgba(0,0,0,0.05)"], [0.4, "rgba(255,255,255,0.14)"], [0.62, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,0.42)"]); ctx.fillRect(cx - 260, 0, 520, H);
      ctx.strokeStyle = "rgba(0,0,0,0.16)"; ctx.lineWidth = 9;
      for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + d * 128, y + 172); ctx.quadraticCurveTo(cx + d * 66, y + 250, cx + d * 92, y + 420); ctx.stroke(); }
      // yaka ve kol bandı
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(cx - 60 * k, y + 2); ctx.quadraticCurveTo(cx, y + 62 * k, cx + 60 * k, y + 2); ctx.stroke();
      ctx.lineWidth = 12; for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + d * 200 * k, y + 164 * k); ctx.lineTo(cx + d * 132 * k, y + 194 * k); ctx.stroke(); }
      ctx.restore();
      crest(ctx, team, cx, y + 232, 214, color, { style: "bare" });
    };
    one(T.home, 276, C.home, 1); one(T.away, 1004, C.away, 0);
    ctx.fillStyle = lin(ctx, 0, 440, 0, H, [0, "rgba(12,2,19,0)"], [0.4, "rgba(12,2,19,0.88)"], [1, "#0c0213"]); ctx.fillRect(0, 440, W, H - 440);
    logo(ctx, D, S, I, M, 214, 212);
    if (time) text(ctx, time, M, 400, { font: F(124, 800, COND), align: "center", shadow: { color: "rgba(0,0,0,0.5)", blur: 16, y: 4 } });
    const day = dayLine(D, S);
    if (day) text(ctx, day, M, time ? 476 : 400, { font: F(36, 600, COND), color: "rgba(255,255,255,0.86)", align: "center" });
    const sh = { color: "rgba(0,0,0,0.7)", blur: 16, y: 3 };
    nameBlock(ctx, D.home.name, 276, 590, 480, { px: 74, valign: "middle", shadow: sh, lineGap: 0.9 });
    nameBlock(ctx, D.away.name, 1004, 590, 480, { px: 74, valign: "middle", shadow: sh, lineGap: 0.9 });
    kicker(ctx, competitionLine(D, S.show), M, 56, { size: 18, maxW: 330 });
    const where = whereLine(D, S.show);
    if (where) { const f = fit(ctx, where, 700, 24, 600, SANS, { minPx: 14 }); text(ctx, f.text, M, 684, { font: f.font, color: "rgba(255,255,255,0.78)", align: "center" }); }
    live(ctx, S, 40, 30);
  }

  return { skorbord, yildiz, yirtik, saha, bilet, manset, forma };
}
