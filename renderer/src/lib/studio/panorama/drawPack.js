// Panorama · GRAFİK PAKETİ GÖRÜNÜMÜ: maç yayınındaki dokuz paketin biçimi, yazı tipi ve logo
// madalyası Panorama'da da kullanılır (zemin, künye, kart başlığı, alt yazı, bant, saat, rozet,
// tam ekran yazı). Tema belirtecinde T.skin varsa çizimler buraya yönlenir.
import { drawContain, drawText, fillRound, fitText, roundRect, wrapLines } from "../graphics/canvas";
import { resolveBranding } from "../graphics/branding";
import { BUILTIN_PACKAGES, applyPackageToSnapshot } from "../graphics/packages";
import { backdrop, quad } from "../graphics/drawLed";
import { drawMark, markOn } from "../graphics/drawMark";
import { plate, scrim } from "../graphics/drawThemes";
import { drawThemedTicker, tickerGeo } from "../graphics/drawTickerPack";
import { inkOn, skinOf } from "../graphics/themes";
import { img } from "./drawKit";

const cache = new Map();
/** T.skin → { S, B, L } (paketin çizim değerleri; profilde değiştirilen ana / zemin rengi işlenir). */
export function packOf(T) {
  if (!T?.skin) return null;
  const key = `${T.skin}|${T.packColors || ""}`;
  let v = cache.get(key);
  if (!v) {
    const pkg = BUILTIN_PACKAGES.find((p) => p.skin === T.skin) || BUILTIN_PACKAGES[0];
    const [base, accent] = String(T.packColors || "|").split("|");
    const colors = { ...pkg.colors, ...(base ? { base } : {}), ...(accent ? { accent } : {}) };
    const B0 = applyPackageToSnapshot({ branding: resolveBranding({}), subtitle: {} }, { ...pkg, builtin: false, auto: null, colors }).branding;
    const B = { ...B0, logoUrl: "logo", logoScale: 1 };
    const S = skinOf(T.skin, B);
    v = { S, B, L: { S, B, bg: B.light ? "#e4e7ec" : B.palette.p900 } };
    cache.set(key, v);
    if (cache.size > 40) cache.delete(cache.keys().next().value);
  }
  return v;
}
/** Panorama'nın E'sinden paket çizimlerinin beklediği ortam. */
const envOf = (E, pk, url) => ({ k: E.k || 1, W: 1920, H: E.H, now: E.now, B: pk.B, M: E.M, img: () => img(url || E.logoUrl) });

export const packBackground = (ctx, T, W, H) => { const { S, L } = packOf(T); backdrop(ctx, W, H, L, 4200, S.home, S.away, { plain: false }); };

/** Üstteki künye: logo madalyası + yayının adı + kapsam. */
export function packHeader(ctx, P, E) {
  const pk = packOf(E.T); const { S } = pk; const X = envOf(E, pk, P.logoUrl); const M = E.M;
  const mark = markOn(X); const x = 46; const y = 26; const h = 60; const x0 = mark ? x + 58 : x;
  const tf = S.D(38); const sf = S.F(18, 600);
  const title = fitText(P.title || "Elitlig", 460, tf, M); const sub = fitText([E.T.header?.tagline, P.subtitle].filter(Boolean).join(", ").replace(/ · /g, ", "), 460, sf, M);
  const tw = M(title, tf) + 44 + (mark ? 44 : 0); const sw = sub ? M(sub, sf) + 40 : 0;
  if (S.key === "cizgi") {
    scrim(ctx, 0, 8, x0 + tw + sw + 140, 100, 0.7);
    drawText(ctx, title, x0 + 62, y + 24, { font: tf, color: "#fff" }); drawText(ctx, sub, x0 + 62, y + 58, { font: sf, color: S.accent });
  } else {
    if (sub) plate(ctx, x0 + tw - 14, y + 9, sw + 14, h - 18, S, { fill: S.key === "blok" ? "#fff" : S.deep, r: S.key === "cam" ? 21 : S.r ? 4 : 0, border: S.key === "cam" || S.key === "neon" ? S.border : null });
    plate(ctx, x0, y, tw, h, S, { fill: S.key === "blok" ? "#101218" : S.key === "neon" || S.key === "tabela" ? S.deep : S.key === "kesik" ? S.accent : S.strong, r: S.key === "cam" ? 30 : S.r ? 8 : 0 });
    const ink = S.key === "kesik" ? "#1a1407" : S.key === "tabela" ? S.digit : S.key === "blok" || S.key === "neon" ? "#fff" : inkOn(S.strong);
    drawText(ctx, title, x0 + tw - 22, y + h / 2 + 1, { font: tf, color: ink, align: "right" });
    drawText(ctx, sub, x0 + tw + 16, y + h / 2 + 1, { font: sf, color: S.key === "blok" ? "#101218" : "#fff" });
  }
  if (mark) drawMark(ctx, X, S, x + 50, y + h / 2 + 2, 50);
}

/** İçerik kartı başlığı (kartın içinde, kırpılmış). */
export function packCardHead(ctx, card, x, y, w, h, E, sub) {
  const pk = packOf(E.T); const { S } = pk; const M = E.M; const cy = y + h / 2;
  const roomR = markOn(envOf(E, pk)) ? 118 : 26;
  const tf = S.D(42); const sf = S.F(19, 600);
  const title = fitText(card.title || "", w * 0.56, tf, M); const tw = M(title, tf);
  let ink = "#fff"; let sc = "rgba(255,255,255,0.8)"; let tx = x + 30;
  switch (S.key) {
    case "kesik": ctx.fillStyle = S.accent; ctx.fillRect(x, y, w, h); ink = "#1a1407"; sc = "rgba(26,20,7,0.8)"; break;
    case "blok": ctx.fillStyle = S.strong; ctx.fillRect(x, y, w, h); ink = inkOn(S.strong); sc = ink; break;
    case "arena": ctx.fillStyle = S.deep; ctx.fillRect(x, y, w, h); quad(ctx, [[x, y], [x + tw + 84, y], [x + tw + 66, y + h], [x, y + h]], S.strong); quad(ctx, [[x + tw + 92, y], [x + tw + 104, y], [x + tw + 86, y + h], [x + tw + 74, y + h]], "#fff"); ink = inkOn(S.strong); break;
    case "tabela": ctx.fillStyle = "#0b0603"; ctx.fillRect(x, y, w, h); ctx.fillStyle = "rgba(255,190,110,0.1)"; for (let yy = y + 7; yy < y + h - 6; yy += 9) for (let xx = x + 5; xx < x + w; xx += 9) ctx.fillRect(xx, yy, 3.5, 3.5); for (let xx = x + 12; xx < x + w; xx += 24) { ctx.beginPath(); ctx.arc(xx, y + h - 4, 4, 0, 7); ctx.fillStyle = "#ffd07a"; ctx.fill(); } ink = S.digit; break;
    case "katman": quad(ctx, [[x, y], [x + tw + 70, y], [x + tw + 46, y + h], [x, y + h]], "#fff"); ctx.fillStyle = S.strong; ctx.fillRect(x, y + h - 5, w, 5); ink = "#101218"; break;
    case "neon": ctx.save(); ctx.shadowColor = S.accent; ctx.shadowBlur = 14; ctx.fillStyle = S.accent; ctx.fillRect(x + 30, y + h - 8, tw, 4); ctx.restore(); break;
    case "cizgi": ctx.fillStyle = S.line; ctx.fillRect(x + 30, y + h - 4, w - 60, 2); ctx.fillStyle = S.accent; ctx.fillRect(x + 30, y + h - 6, tw, 5); break;
    case "cam": roundRect(ctx, x + 16, y + 12, tw + 48, h - 20, (h - 20) / 2); ctx.fillStyle = "#fff"; ctx.fill(); tx = x + 40; ink = S.deep; break;
    default: { const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, S.strong); g.addColorStop(1, S.deep); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); const l = ctx.createLinearGradient(x, 0, x + w, 0); l.addColorStop(0, S.home); l.addColorStop(1, S.away); ctx.fillStyle = l; ctx.fillRect(x, y + h - 4, w, 4); }
  }
  drawText(ctx, title, tx, cy + 1, { font: tf, color: ink });
  if (sub) drawText(ctx, fitText(sub.replace(/ · /g, ", "), w - tw - 150 - roomR, sf, M), x + w - roomR, cy + 1, { font: sf, color: sc, align: "right" });
}
/** Kartın sağ üst köşesinden taşan madalya. */
export function packCardMark(ctx, x, y, w, E) { const pk = packOf(E.T); drawMark(ctx, envOf(E, pk), pk.S, x + w - 62, y + 32, 48, { still: true }); }

/** Alt yazı: madalya, başlık katı, açıklama katı. p: 0…1 giriş. */
export function packLower(ctx, it, box, E, p, textA) {
  const pk = packOf(E.T); const { S } = pk; const M = E.M; const { x, y, w } = box;
  const X = envOf(E, pk, it.logo || (it.kind === "sponsor" ? E.T.logo2 : null));
  const own = it.logo || (it.kind === "sponsor" && E.T.logo2);
  const mark = markOn(X); const r = 62; const x0 = mark ? x + 74 : x; const pad = mark ? 78 : 30;
  const tf = S.D(50); const sf = S.F(25, 600); const kf = S.F(20, 700);
  const room = w - pad - 110;
  const title = fitText(it.title || "", room, tf, M); const sub = fitText(it.subtitle || "", room, sf, M);
  const tw = M(title, tf) + pad + 40; const sw = M(sub, sf) + pad + 36;
  ctx.save(); ctx.beginPath(); ctx.rect(x - 80, y - 80, (Math.max(tw, sw) + 240) * p, 320); ctx.clip();
  const th = 74; const sh = sub ? 46 : 0;
  if (S.key === "cizgi") scrim(ctx, x - 40, y - 30, Math.max(tw, sw) + 260, th + sh + 60, 0.74);
  else {
    if (sub) plate(ctx, x0 + (S.skew ? 0 : 6), y + th - (S.key === "cam" ? -8 : 0), sw, sh, S, { fill: S.key === "blok" ? "#101218" : S.key === "arena" || S.key === "katman" ? "#fff" : S.key === "kesik" ? "#0b0802" : S.deep, r: S.key === "cam" ? sh / 2 : S.r ? 6 : 0, border: S.key === "cam" || S.key === "neon" ? S.border : null });
    plate(ctx, x0, y, tw, th, S, { fill: S.key === "blok" ? "#fff" : S.key === "neon" || S.key === "tabela" ? S.deep : S.key === "kesik" ? S.accent : S.key === "cam" ? S.body : S.strong, r: S.key === "cam" ? th / 2 : S.r ? 8 : 0 });
  }
  const ink = S.key === "blok" ? "#101218" : S.key === "kesik" ? "#1a1407" : S.key === "tabela" ? S.digit : S.key === "cam" || S.key === "neon" || S.key === "cizgi" ? "#fff" : inkOn(S.strong);
  drawText(ctx, title, x0 + pad, y + th / 2 + 1, { font: tf, color: ink, alpha: textA });
  if (sub) drawText(ctx, sub, x0 + pad, y + th + sh / 2 + (S.key === "cam" ? 9 : 1), { font: sf, color: S.key === "arena" || S.key === "katman" ? "#101218" : S.key === "cizgi" ? S.accent : "#fff", alpha: textA });
  if (it.kicker) { const kw = M(it.kicker, kf) + 28; plate(ctx, x0 + pad - 8, y - 38, kw, 32, S, { fill: S.key === "kesik" ? "#0b0802" : S.accent, r: S.key === "cam" ? 16 : S.r ? 4 : 0, border: null, shadow: false }); drawText(ctx, it.kicker, x0 + pad + 6, y - 21, { font: kf, color: S.key === "kesik" ? S.accent : inkOn(S.accent), alpha: textA }); }
  ctx.restore();
  if (mark && p > 0.02) {
    const cx = x + 66; const cy = y + (th + sh) / 2; const s = Math.min(1, p * 1.6);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
    // Sponsorun kendi logosu açık zeminde durur (renkli logo madalyanın koyu zemininde kaybolmasın).
    if (own) { fillRound(ctx, -r, -r, r * 2, r * 2, S.key === "cam" ? r : S.r ? 12 : 0, "#fff"); drawContain(ctx, img(own), -r + 12, -r + 12, r * 2 - 24, r * 2 - 24); } else drawMark(ctx, X, S, 0, 0, r);
    ctx.restore();
  }
}

/** Kayan bant: maç yayınındaki altyazının aynısı. */
export function packTicker(ctx, tk, E) {
  if (!tk?.items?.length) return;
  const pk = packOf(E.T); const g = tickerGeo(pk.S.key);
  const blocks = [...(tk.label ? [{ type: "cat", label: tk.label }] : []), ...tk.items.map((text) => ({ type: "item", text: String(text) }))];
  ctx.save();
  if (E.tickerTop) ctx.translate(0, -(E.H - g.h - g.bottom - 24));
  drawThemedTicker(ctx, envOf(E, pk), { subtitle: { blocks, speed: tk.speed || 120, epoch: 0, mode: "ticker" } }, pk.S.key);
  ctx.restore();
}
export const packTickerH = (T) => { const g = tickerGeo(T.skin); return g.h + g.bottom + 14; };

/** Saat ve CANLI rozeti: küçük plaka. at(w,h) → {x,y}. */
export function packChip(ctx, E, text, at, { live = false, blink = 1 } = {}) {
  const { S } = packOf(E.T); const f = live ? S.F(24, 800) : S.D(42);
  const h = live ? 46 : 60; const w = E.M(text, f) + (live ? 62 : 48); const { x, y } = at(w, h);
  if (S.key === "cizgi" && !live) scrim(ctx, x - 20, y - 6, w + 60, h + 12, 0.6);
  else plate(ctx, x, y, w, h, S, { fill: live ? E.T.live : S.key === "blok" ? "#101218" : S.key === "kesik" ? "#0b0802" : S.deep, r: S.key === "cam" ? h / 2 : S.r ? 8 : 0, border: live ? null : S.border });
  if (live) { ctx.save(); ctx.globalAlpha *= 0.35 + 0.65 * blink; ctx.beginPath(); ctx.arc(x + 25, y + h / 2, 7, 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); ctx.restore(); }
  drawText(ctx, text, live ? x + 42 : x + w / 2, y + h / 2 + 1, { font: f, color: live ? "#fff" : S.key === "tabela" || S.key === "kesik" ? S.accent : "#fff", align: live ? "left" : "center" });
}

/** Tam ekran yazı: paketin sahnesi, üstte büyük madalya, altında yazı. */
export function packTitle(ctx, { head, big, sub, low = false }, E) {
  const pk = packOf(E.T); const { S, L } = pk; const X = envOf(E, pk); const M = E.M; const W = 1920; const H = E.H; const cx = W / 2;
  if (S.key === "blok") { ctx.fillStyle = S.strong; ctx.fillRect(0, 0, W, H); ctx.fillStyle = "#fff"; ctx.fillRect(0, H * 0.27 - 128, W, 300); ctx.fillStyle = "#101218"; ctx.fillRect(0, H - 120, W, 120); } else backdrop(ctx, W, H, L, E.now, S.home, S.away, { plain: false });
  ctx.fillStyle = S.key === "blok" ? "rgba(0,0,0,0)" : "rgba(0,0,0,0.22)"; ctx.fillRect(0, 0, W, H);
  const mark = markOn(X); const up = low ? 60 : 0;
  if (mark) drawMark(ctx, X, S, cx, H * 0.27 - up, 128);
  let px = big.length > 26 ? 104 : 150;
  let lines = wrapLines(big, W - 360, S.D(px), M, 2);
  while (px > 60 && lines.some((l) => M(l, S.D(px)) > W - 320)) { px -= 8; lines = wrapLines(big, W - 360, S.D(px), M, 2); }
  const y0 = H * (mark ? 0.59 : 0.5) - up - ((lines.length - 1) * px * 1.05) / 2;
  const bandH = lines.length * px * 1.05 + 56; const bw = Math.min(W - 160, Math.max(...lines.map((l) => M(l, S.D(px)))) + 160);
  const plain = S.key === "cizgi" || S.key === "klasik";
  if (!plain) plate(ctx, cx - bw / 2, y0 - px * 0.52 - 28, bw, bandH, S, { fill: S.key === "blok" ? "#101218" : S.key === "kesik" ? "rgba(11,8,2,0.86)" : S.key === "arena" ? "#fff" : S.body, r: S.key === "cam" ? 60 : S.r });
  const ink = S.key === "arena" ? "#101218" : S.key === "kesik" || S.key === "tabela" ? S.accent : "#fff";
  lines.forEach((l, i) => drawText(ctx, l, cx, y0 + i * px * 1.05, { font: S.D(px), color: ink, align: "center" }));
  if (head) { const f = S.F(36, 700); const y = y0 - px * 0.52 - 28; const w = M(head, f) + 56; plate(ctx, cx - w / 2, y - 30, w, 56, S, { fill: S.accent, r: S.key === "cam" ? 28 : S.r ? 6 : 0, border: null }); drawText(ctx, head, cx, y - 1, { font: f, color: inkOn(S.accent), align: "center" }); }
  if (sub) { const f = S.F(40, 600); const t = fitText(sub, W - 300, f, M); const y = y0 - px * 0.52 + bandH + 24; const w = M(t, f) + 60; if (S.key === "blok") { ctx.fillStyle = "#fff"; ctx.fillRect(cx - w / 2, y - 32, w, 64); } drawText(ctx, t, cx, y, { font: f, color: S.key === "blok" ? "#101218" : "#fff", align: "center" }); }
}
