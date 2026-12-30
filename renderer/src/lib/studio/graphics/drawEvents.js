// Yayın grafikleri · OLAY BİLDİRİMLERİ: gol, kart ve değişiklik (boyut, yer ve biçim ayarlanır).
//
//   snapshot.notices = { goal: "bant" | "kart" | "buyuk", card: "bant" | "kart" | "satir" | "yok", size, pos }
//   "bant"  ince bant (fotoğraf, ad, skor)   "kart" fotoğraflı kart   "buyuk" ekranı geçen GOL şeridi + kart
import { drawContain, drawCover, drawText, fitText, imgReady, initialsOf, roundRect } from "./canvas";
import { drawMark, markOn } from "./drawMark";
import { plate, shape } from "./drawThemes";
import { airing, easeOut, inkOn, skinOf } from "./themes";

export const GOAL_FORMS = Object.freeze([["bant", "Bant"], ["kart", "Kart"], ["buyuk", "Büyük"]]);
export const CARD_FORMS = Object.freeze([["bant", "Bant"], ["kart", "Kart"], ["satir", "Yazı"], ["yok", "Kapalı"]]);
export const NOTICE_POS = Object.freeze([["bc", "Alt orta"], ["bl", "Alt sol"], ["br", "Alt sağ"], ["tr", "Sağ üst"]]);
export const SIZE_MIN = 70;
export const SIZE_MAX = 150;
export const DEFAULT_NOTICES = Object.freeze({ goal: "bant", card: "bant", size: 100, pos: "bc" });
const pick = (v, list, d) => (list.some(([k]) => k === v) ? v : d);
export function normalizeNotices(raw) {
  const n = Number(raw?.size);
  return {
    goal: pick(raw?.goal, GOAL_FORMS, DEFAULT_NOTICES.goal), card: pick(raw?.card, CARD_FORMS, DEFAULT_NOTICES.card), pos: pick(raw?.pos, NOTICE_POS, DEFAULT_NOTICES.pos),
    size: Number.isFinite(n) && n > 0 ? Math.round(Math.min(SIZE_MAX, Math.max(SIZE_MIN, n))) : DEFAULT_NOTICES.size,
  };
}

const BAND = { w: 700, h: 112 };
const CARD = { w: 1120, h: 236, top: 66 };
const CARD_K = 0.72; // "Kart" biçimi büyük kartın %72'si
/** Bildirimin sahnedeki kutusu (saf). kind: "goal" | "card" */
export function noticeBox(notices, kind, W, H, lift = 0) {
  const n = normalizeNotices(notices);
  const form = n[kind] === "satir" || n[kind] === "yok" ? "bant" : n[kind];
  const S = form === "bant" ? BAND : CARD;
  const s = Math.min((n.size / 100) * (form === "kart" ? CARD_K : 1), (W - 120) / S.w);
  const w = S.w * s;
  const h = S.h * s;
  const top = (S.top || 0) * s; // fotoğraf kartın üstünden taşar
  const x = n.pos === "bc" ? (W - w) / 2 : n.pos === "bl" ? 60 : W - 60 - w;
  const y = n.pos === "tr" ? 50 + top : H - 60 - lift - h;
  return { x, y, w, h, s, form, top };
}
/** Bildirimin kapladığı alan, ekranın yüzdesi. */
export const noticeShare = (notices, kind) => { const b = noticeBox(notices, kind, 1920, 1080); return Math.max(1, Math.round((b.w * (b.h + b.top) * 100) / (1920 * 1080))); };

const CARD_COL = { yellow: "#f7c600", red: "#e02020" };
function icon(ctx, E, S, ev, snap, x, y, w, h) {
  const cx = x + w / 2;
  if (ev.kind === "goal") {
    const f = S.D(S.key === "cam" || S.glow ? 38 : 52, 800);
    const m = snap.match;
    [m.homeScore, m.awayScore].forEach((v, i) => {
      const px = cx + (i ? 36 : -36);
      const on = (i ? "away" : "home") === ev.side;
      drawText(ctx, String(v), px, y + h / 2 - 1, { font: f, color: S.text, align: "center", alpha: on ? 1 : 0.72 });
      if (on) { ctx.fillStyle = ev.side === "away" ? S.away : S.home; ctx.fillRect(px - 18, y + h - 24, 36, 5); }
    });
    ctx.fillStyle = S.sub; ctx.fillRect(cx - 7, y + h / 2 - 2, 14, 3);
  } else if (CARD_COL[ev.kind]) {
    ctx.save(); ctx.translate(cx, y + h / 2); ctx.rotate(0.12);
    roundRect(ctx, -21, -30, 42, 60, 5); ctx.fillStyle = CARD_COL[ev.kind]; ctx.fill(); ctx.restore();
  } else {
    // Değişiklik: giren yukarı (yeşil), çıkan aşağı (kırmızı) ok
    const arrow = (ax, up, col) => { const d = up ? -1 : 1; ctx.beginPath(); ctx.moveTo(ax, cyy + d * 26); ctx.lineTo(ax - 17, cyy + d * 4); ctx.lineTo(ax - 7, cyy + d * 4); ctx.lineTo(ax - 7, cyy - d * 22); ctx.lineTo(ax + 7, cyy - d * 22); ctx.lineTo(ax + 7, cyy + d * 4); ctx.lineTo(ax + 17, cyy + d * 4); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); };
    const cyy = y + h / 2;
    arrow(cx - 22, true, "#22a65a"); arrow(cx + 22, false, "#e02020");
  }
}

const triangle = (ctx, x, y, up, r) => {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = up ? "#1f9d55" : "#d81f1f"; ctx.fill();
  const d = (up ? -1 : 1) * r * 0.5;
  ctx.beginPath(); ctx.moveTo(x, y + d); ctx.lineTo(x - r * 0.52, y - d * 0.7); ctx.lineTo(x + r * 0.52, y - d * 0.7); ctx.closePath(); ctx.fillStyle = "#fff"; ctx.fill();
};
/** Bildirimin sağ ucu: skor, kart ya da oyundan çıkan oyuncu (fotoğrafı varsa). Alan x…x+w, y…y+h. */
export function drawNoticeEnd(ctx, E, S, ev, snap, x, y, w, h, k = 1) {
  const img = ev.kind === "other" ? E.img(ev.outImage) : null;
  if (imgReady(img)) {
    const pw = Math.min(w - 30 * k, h * 0.78);
    const ph = h - 24 * k;
    const px = x + (w - pw) / 2;
    ctx.save();
    roundRect(ctx, px, y + 12 * k, pw, ph, S.r > 10 ? 12 * k : 3); ctx.clip();
    ctx.globalAlpha *= 0.8;
    drawCover(ctx, img, px, y + 12 * k, pw, ph);
    ctx.restore();
    triangle(ctx, px + pw - 6 * k, y + h - 24 * k, false, 14 * k);
    return;
  }
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(k, k);
  icon(ctx, E, S, ev, snap, -78, -56, 156, 112);
  ctx.restore();
}
export const subBadge = (ctx, x, y, r) => triangle(ctx, x, y, true, r);

/** İnce bant: gol, kart ve değişiklik için ortak. ev: { kind, label, player, team, minute, image, side, number, note, since, until } */
export function drawNoticeBand(ctx, E, snap, ev, theme, box) {
  const S = skinOf(theme, E.B);
  const a = easeOut(airing(E.now, ev.since, ev.until, 420));
  if (a <= 0) return null;
  const { w, h } = BAND;
  const col = ev.side === "away" ? S.away : ev.side === "home" ? S.home : S.accent;
  const r = S.key === "cam" ? h / 2 : Math.min(S.r, 14);
  const d = h * S.skew;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, a * 1.5);
  ctx.translate(box.x, box.y + (1 - a) * (box.y < 300 ? -30 : 30));
  ctx.scale(box.s, box.s);
  // Bant soldan açılır
  ctx.beginPath(); ctx.rect(-60, -40, (w + 130) * a, h + 80); ctx.clip();
  if (S.key === "cizgi") { const g = ctx.createLinearGradient(-30, 0, w + 30, 0); g.addColorStop(0, "rgba(6,6,10,0.78)"); g.addColorStop(0.8, "rgba(6,6,10,0.66)"); g.addColorStop(1, "rgba(6,6,10,0)"); ctx.fillStyle = g; ctx.fillRect(-10, 0, w + 60, h); } else plate(ctx, 0, 0, w, h, S, { r });
  ctx.save();
  shape(ctx, 0, 0, w, h, S, r); ctx.clip();
  const pw = h + d + (S.key === "cam" ? 8 : 0);
  const img = E.img(ev.image);
  const crest = E.img(snap.logos[ev.side]);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(pw, 0); ctx.lineTo(pw - d, h); ctx.lineTo(0, h); ctx.closePath();
  ctx.save(); ctx.clip();
  if (S.key !== "cizgi") { ctx.fillStyle = col; ctx.fillRect(0, 0, pw, h); }
  if (!drawCover(ctx, img, d / 2, 0, h, h) && !drawContain(ctx, crest, d / 2 + 18, 18, h - 36, h - 36)) drawText(ctx, ev.number || initialsOf(ev.player || ev.team), pw / 2, h / 2 + 2, { font: S.D(54, 800), color: S.key === "cizgi" ? S.text : inkOn(col), align: "center" });
  ctx.restore();
  if (S.key === "cizgi" || imgReady(img)) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(pw, 0); ctx.lineTo(pw + 6, 0); ctx.lineTo(pw + 6 - d, h); ctx.lineTo(pw - d, h); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  const iw = markOn(E) ? 190 : 156;
  const tx = pw + 24;
  const room = w - tx - iw - d - 6;
  const thin = S.key === "cam" || S.glow;
  const lf = S.D(thin ? 20 : 27, 800);
  const lc = CARD_COL[ev.kind] && S.key !== "blok" ? S.text : S.key === "blok" && !S.dark ? S.strong : S.accent === col && S.key === "cizgi" ? S.text : S.accent;
  drawText(ctx, ev.label, tx, 27, { font: lf, color: S.key === "arena" || S.ledge || S.key === "klasik" ? S.text : lc });
  if (ev.minute != null) drawText(ctx, `${ev.minute}. dakika`, tx + E.M(ev.label, lf) + 12, 28, { font: S.F(16, 600), color: S.sub });
  const name = ev.player || ev.team || "";
  let nf = null;
  for (const px of [44, 38, 33]) { nf = S.D(thin ? px * 0.76 : px, 800); if (E.M(name, nf) <= room) break; }
  drawText(ctx, fitText(name, room, nf, E.M), tx, 59, { font: nf, color: S.text });
  drawText(ctx, fitText([ev.player ? ev.team : "", ev.note].filter(Boolean).join(", "), room, S.F(16, 600), E.M), tx, 90, { font: S.F(16, 600), color: S.sub });
  ctx.fillStyle = S.line; ctx.fillRect(w - iw - d / 2, 20, 1.5, h - 40);
  drawNoticeEnd(ctx, E, S, ev, snap, w - iw - d / 2, 0, 156, h);
  if (ev.kind === "other" && imgReady(img)) subBadge(ctx, pw - d - 16, h - 20, 14);
  drawMark(ctx, E, S, w, h / 2, 40);
  ctx.restore();
  return box;
}
