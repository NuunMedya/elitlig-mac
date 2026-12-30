// Yayın grafikleri · LOGO MADALYASI: her grafik paketinin imzası.
//
// Çıkış noktası Elitlig'in ana skorbordu: iki skorun arasında duran, satırdan taşan logo.
// Her paket logoyu kendi biçiminde taşır (kalkan, altıgen, küp, eğik plaka, ampullü tabela,
// mercek, yıldız); skorbord, altyazı, ekranlar, bildirimler, LED ve geçişler aynı madalyayı kullanır.
import { drawContain, imgReady } from "./canvas";

const TAU = Math.PI * 2;
export const MARKS = Object.freeze({ klasik: "disk", kesik: "kalkan", neon: "petek", blok: "kup", arena: "egik", tabela: "ampul", cam: "mercek", cizgi: "yalin", katman: "yildiz" });
export const markOf = (skin) => MARKS[skin] || "disk";

const poly = (ctx, pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };
/** Beş köşeli yıldız (logodaki gibi hafif sola yatık). */
export function starPath(ctx, cx, cy, r, inner = 0.5, rot = -0.1) {
  const pts = [];
  for (let i = 0; i < 10; i += 1) { const a = rot - Math.PI / 2 + (i * Math.PI) / 5; const q = i % 2 ? r * inner : r; pts.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); }
  poly(ctx, pts);
}
export function hexPath(ctx, cx, cy, r, rot = 0) {
  poly(ctx, Array.from({ length: 6 }, (_, i) => { const a = rot - Math.PI / 2 + (i * Math.PI) / 3; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }));
}
export function shieldPath(ctx, cx, cy, r) {
  const w = r * 0.94;
  ctx.beginPath();
  ctx.moveTo(cx - w, cy - r * 0.78);
  ctx.quadraticCurveTo(cx - w * 0.45, cy - r * 0.76, cx, cy - r);
  ctx.quadraticCurveTo(cx + w * 0.45, cy - r * 0.76, cx + w, cy - r * 0.78);
  ctx.lineTo(cx + w, cy + r * 0.12);
  ctx.quadraticCurveTo(cx + w * 0.94, cy + r * 0.74, cx, cy + r * 1.12);
  ctx.quadraticCurveTo(cx - w * 0.94, cy + r * 0.74, cx - w, cy + r * 0.12);
  ctx.closePath();
}
export function markPath(ctx, kind, cx, cy, r) {
  switch (kind) {
    case "kalkan": shieldPath(ctx, cx, cy, r); break;
    case "petek": hexPath(ctx, cx, cy, r * 1.08); break;
    case "kup": ctx.beginPath(); ctx.rect(cx - r, cy - r, r * 2, r * 2); break;
    case "egik": { const d = r * 0.22; poly(ctx, [[cx - r * 1.12 + d, cy - r], [cx + r * 1.12 + d, cy - r], [cx + r * 1.12 - d, cy + r], [cx - r * 1.12 - d, cy + r]]); break; }
    case "yildiz": starPath(ctx, cx, cy, r * 1.4, 0.68, 0); break;
    default: ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU);
  }
}
/** Madalyanın genişliği (yerleşim için), yarıçapın katı. */
export const markWidth = (kind) => ({ egik: 2.5, petek: 1.9, yildiz: 2.5, yalin: 2, kalkan: 1.9 }[kind] || 2);

const LOGO_K = { kalkan: 1.42, petek: 1.4, kup: 1.62, egik: 1.72, ampul: 1.34, mercek: 1.5, yildiz: 1.36, yalin: 2.1, disk: 1.6 };

/** Işık geçişi: birkaç saniyede bir logonun üstünden süzülür (0…1 ya da null). */
const glint = (now, every = 9000, ms = 1100) => { const t = (now % every) / ms; return t < 1 ? t : null; };

/**
 * Madalyayı çizer. Logo yoksa ya da kapalıysa çizmez (false).
 * still: durağan katmanda (önbellek) ışık geçişi çizilmez.
 */
export function drawMark(ctx, E, S, cx, cy, r, { still = false, shadow = true, kind = markOf(S.key) } = {}) {
  const im = E.B.logoPosition === "off" ? null : E.img(E.B.logoUrl);
  if (!imgReady(im)) return false;
  ctx.save();
  if (kind !== "yalin") {
    ctx.save();
    if (shadow) { ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = r * 0.4 * E.k; ctx.shadowOffsetY = r * 0.1 * E.k; }
    markPath(ctx, kind, cx, cy, r);
    const g = kind === "kup" ? S.markFill?.[0] || "#101218" : ctx.createLinearGradient(cx - r * 0.6, cy - r, cx + r * 0.6, cy + r);
    if (typeof g !== "string") { const [a, b] = S.markFill || [S.strong, S.deep]; g.addColorStop(0, a); g.addColorStop(1, b); }
    ctx.fillStyle = g; ctx.fill();
    ctx.restore();
    const ring = (k, col, w) => { markPath(ctx, kind, cx, cy, r * k); ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, r * w); ctx.stroke(); };
    if (kind === "kalkan") { ring(1, S.accent, 0.075); ring(0.86, S.inset, 0.025); }
    else if (kind === "petek") { ctx.save(); ctx.globalAlpha *= 0.3; ring(1.04, S.accent, 0.2); ctx.restore(); ring(1, S.accent, 0.065); ring(0.86, S.away, 0.03); }
    else if (kind === "mercek") { ring(1, "rgba(255,255,255,0.85)", 0.05); ctx.save(); markPath(ctx, kind, cx, cy, r * 0.96); ctx.clip(); ctx.fillStyle = "rgba(255,255,255,0.13)"; ctx.beginPath(); ctx.ellipse(cx - r * 0.1, cy - r * 0.86, r * 1.05, r * 0.72, -0.12, 0, TAU); ctx.fill(); ctx.restore(); }
    else if (kind === "egik") { ctx.save(); markPath(ctx, kind, cx, cy, r); ctx.clip(); ctx.fillStyle = "rgba(255,255,255,0.12)"; poly(ctx, [[cx - r * 1.4, cy - r], [cx - r * 0.1, cy - r], [cx - r * 0.62, cy + r], [cx - r * 1.6, cy + r]]); ctx.fill(); ctx.restore(); }
    else if (kind === "yildiz") ring(1, "#ffffff", 0.07);
    else if (kind === "ampul") {
      ring(0.98, S.digit, 0.03); ring(0.76, "rgba(255,246,226,0.3)", 0.02);
      const n = 16; const step = Math.floor(E.now / 420) % 2;
      for (let i = 0; i < n; i += 1) { const a = (i / n) * TAU; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * 0.87, cy + Math.sin(a) * r * 0.87, r * 0.055, 0, TAU); ctx.fillStyle = still || i % 2 === step ? "#ffe3a3" : "rgba(255,190,90,0.45)"; ctx.fill(); }
    } else if (kind === "disk") ring(1, "rgba(255,255,255,0.22)", 0.03);
  }
  const d = r * LOGO_K[kind] * Math.min(1.3, E.B.logoScale || 1);
  const dy = kind === "kalkan" ? -r * 0.02 : 0;
  if (kind === "yalin") { ctx.shadowColor = "rgba(0,0,0,0.7)"; ctx.shadowBlur = r * 0.25 * E.k; }
  drawContain(ctx, im, cx - d / 2, cy - d / 2 + dy, d, d);
  ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
  const q = still || kind === "yalin" ? null : glint(E.now);
  if (q != null) {
    markPath(ctx, kind, cx, cy, r); ctx.clip();
    const x = cx - r * 2 + q * r * 4;
    const g = ctx.createLinearGradient(x - r * 0.5, 0, x + r * 0.5, 0);
    g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0.5)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.transform(1, 0, -0.3, 1, cy * 0.3, 0);
    ctx.fillStyle = g; ctx.fillRect(x - r * 0.5, cy - r * 1.6, r, r * 3.2);
  }
  ctx.restore();
  return true;
}
/** Logo gösterilecek mi (yer ayırmak için). */
export const markOn = (E) => E.B.logoPosition !== "off" && imgReady(E.img(E.B.logoUrl));
