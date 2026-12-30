// Yayın grafikleri · İNTERAKTİF İÇERİK: köşede küçük istatistik kartı.
//
//   snapshot.info = { card, corner, since, until }      card: infoCards.js çıktısı
import { drawAvatar, drawContain, drawText, fitText, initialsOf } from "./canvas";
import { plate, shape } from "./drawThemes";
import { airing, easeOut, inkOn, skinOf } from "./themes";

const W0 = 500;
const HEAD = 62;
const ROW = 46;
const RES = { W: ["G", "#1f9d57"], D: ["B", "#6b7280"], L: ["M", "#d13438"] };

/** Kart gövdesinin yüksekliği (başlık hariç; saf). */
export function infoBodyH(card) {
  const n = (card?.rows || []).length;
  switch (card?.kind) {
    case "player": return 128 + (card.stats?.length ? 92 : 0);
    case "team": return 108 + (card.stats?.length ? 92 : 0) + (card.last5 ? 54 : 0);
    case "table": return 32 + n * 42 + 12;
    case "matches": return (card.summary ? 104 : 0) + n * ROW + 14;
    case "leaders": return n * 56 + 14;
    case "compare": return 84 + n * 52 + 10;
    default: return 60;
  }
}
/** Kartın sahnedeki kutusu (saf). */
export function infoBox(card, W, H, corner = "tr", lift = 0) {
  const h = HEAD + infoBodyH(card);
  const left = corner === "tl" || corner === "bl";
  const top = corner === "tr" || corner === "tl";
  return { x: left ? 60 : W - 60 - W0, y: top ? (left ? 172 : 50) : H - 56 - lift - h, w: W0, h };
}
export const infoVisible = (info, now) => Boolean(info?.card && now >= (info.since || 0) && (!info.until || now < info.until));

function stats(ctx, E, S, list, x, y, w) {
  const cw = w / list.length;
  ctx.fillStyle = S.line; ctx.fillRect(x, y, w, 1.5);
  list.forEach((s, i) => {
    const cx = x + cw * (i + 0.5);
    drawText(ctx, String(s.value), cx, y + 39, { font: S.D(S.key === "cam" ? 32 : 43, 800), color: S.text, align: "center" });
    drawText(ctx, fitText(s.label, cw - 8, S.F(15, 600), E.M), cx, y + 73, { font: S.F(15, 600), color: S.sub, align: "center" });
  });
}
function dots(ctx, S, last5, rx, cy) {
  const list = String(last5 || "").split("").filter((c) => RES[c]);
  list.forEach((c, i) => {
    const cx = rx - (list.length - 1 - i) * 33 - 14;
    ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.fillStyle = RES[c][1]; ctx.fill();
    drawText(ctx, RES[c][0], cx, cy + 1, { font: S.F(14, 700), color: "#fff", align: "center" });
  });
}

const BODY = {
  player(ctx, E, S, c, x, y, w) {
    drawAvatar(ctx, { x: x + 20, y: y + 14, d: 100, photo: E.img(c.image), crest: null, initials: initialsOf(c.name), bg: S.strong, ring: S.accent, ringW: 4, family: "Inter, sans-serif" });
    const nf = S.D(S.key === "cam" ? 26 : 35, 800);
    drawText(ctx, fitText(c.name, w - 162, nf, E.M), x + 140, y + 46, { font: nf, color: S.text });
    let tx = x + 140;
    if (drawContain(ctx, E.img(c.teamLogo), tx, y + 70, 28, 28)) tx += 36;
    drawText(ctx, fitText([c.team, c.position].filter(Boolean).join(", "), x + w - 20 - tx, S.F(18, 600), E.M), tx, y + 85, { font: S.F(18, 600), color: S.sub });
    if (c.stats?.length) stats(ctx, E, S, c.stats, x + 16, y + 128, w - 32);
  },
  team(ctx, E, S, c, x, y, w) {
    if (!drawContain(ctx, E.img(c.logo), x + 20, y + 12, 84, 84)) drawText(ctx, initialsOf(c.name), x + 62, y + 55, { font: S.D(48, 800), color: S.text, align: "center" });
    const nf = S.D(S.key === "cam" ? 25 : 34, 800);
    drawText(ctx, fitText(c.name, w - 142, nf, E.M), x + 124, y + 40, { font: nf, color: S.text });
    drawText(ctx, c.headline || "", x + 124, y + 75, { font: S.F(19, 600), color: S.sub });
    if (c.stats?.length) stats(ctx, E, S, c.stats, x + 16, y + 108, w - 32);
    if (c.last5) {
      const ly = y + 108 + (c.stats?.length ? 92 : 0);
      ctx.fillStyle = S.line; ctx.fillRect(x + 16, ly, w - 32, 1.5);
      drawText(ctx, "Son maçları", x + 20, ly + 28, { font: S.F(17, 600), color: S.sub });
      dots(ctx, S, c.last5, x + w - 18, ly + 27);
    }
  },
  table(ctx, E, S, c, x, y, w) {
    const f = S.F(15, 600);
    const cols = [[x + w - 122, "O"], [x + w - 76, "Av"], [x + w - 28, "P"]];
    for (const [cx, l] of cols) drawText(ctx, l, cx, y + 18, { font: f, color: S.sub, align: "center" });
    c.rows.forEach((r, i) => {
      const ry = y + 32 + i * 42;
      if (r.mark) { ctx.fillStyle = r.mark === "home" ? S.home : S.away; ctx.fillRect(x, ry + 3, 6, 36); ctx.fillStyle = S.key === "blok" ? "rgba(16,18,24,0.06)" : "rgba(255,255,255,0.1)"; ctx.fillRect(x + 6, ry + 3, w - 6, 36); }
      const cy = ry + 22;
      drawText(ctx, String(r.rank), x + 34, cy, { font: S.F(18, 700), color: r.mark ? S.text : S.sub, align: "center" });
      drawContain(ctx, E.img(r.logo), x + 54, ry + 6, 30, 30);
      const nf = S.F(19, r.mark ? 700 : 600);
      drawText(ctx, fitText(r.name, w - 100 - 146, nf, E.M), x + 96, cy, { font: nf, color: S.text });
      drawText(ctx, String(r.played), cols[0][0], cy, { font: S.F(18, 500), color: S.sub, align: "center" });
      drawText(ctx, r.diff > 0 ? `+${r.diff}` : String(r.diff), cols[1][0], cy, { font: S.F(18, 500), color: S.sub, align: "center" });
      drawText(ctx, String(r.points), cols[2][0], cy, { font: S.D(S.key === "cam" ? 21 : 27, 800), color: S.text, align: "center" });
    });
  },
  matches(ctx, E, S, c, x, y, w) {
    let y0 = y + 4;
    if (c.summary) {
      const s = c.summary;
      const parts = [[x + 78, s.leftWins, s.leftName, S.home], [x + w / 2, s.draws, "Beraberlik", S.sub], [x + w - 78, s.rightWins, s.rightName, S.away]];
      for (const [cx, v, l, col] of parts) {
        drawText(ctx, String(v), cx, y + 38, { font: S.D(S.key === "cam" ? 40 : 52, 800), color: S.text, align: "center" });
        ctx.fillStyle = col; ctx.fillRect(cx - 18, y + 62, 36, 4);
        drawText(ctx, fitText(l, 136, S.F(15, 600), E.M), cx, y + 83, { font: S.F(15, 600), color: S.sub, align: "center" });
      }
      y0 += 104;
    }
    c.rows.forEach((r, i) => {
      const ry = y0 + i * ROW;
      if (i || c.summary) { ctx.fillStyle = S.line; ctx.fillRect(x + 16, ry, w - 32, 1); }
      const cy = ry + ROW / 2 + 1;
      const mid = x + w / 2 + (r.result ? -18 : 0);
      const score = r.hs == null || r.as == null ? r.when || "–" : `${r.hs} – ${r.as}`;
      const sf = r.hs == null ? S.F(15, 700) : S.D(S.key === "cam" ? 20 : 27, 800);
      const half = Math.max(40, E.M(score, sf) / 2 + 14);
      const nf = S.F(17, 600);
      const room = (w - (r.result ? 36 : 0)) / 2 - half - 58;
      drawText(ctx, score, mid, cy, { font: sf, color: S.text, align: "center" });
      drawContain(ctx, E.img(r.homeLogo), mid - half - 28, cy - 14, 28, 28);
      drawContain(ctx, E.img(r.awayLogo), mid + half, cy - 14, 28, 28);
      drawText(ctx, fitText(r.home, room, nf, E.M), mid - half - 36, cy, { font: nf, color: S.text, align: "right" });
      drawText(ctx, fitText(r.away, room, nf, E.M), mid + half + 36, cy, { font: nf, color: S.text });
      if (r.result) dots(ctx, S, r.result, x + w - 14, cy - 1);
    });
  },
  leaders(ctx, E, S, c, x, y, w) {
    c.rows.forEach((r, i) => {
      const ry = y + 4 + i * 56;
      const cy = ry + 28;
      if (i) { ctx.fillStyle = S.line; ctx.fillRect(x + 16, ry, w - 32, 1); }
      drawText(ctx, String(r.rank), x + 32, cy, { font: S.D(27, 800), color: S.sub, align: "center" });
      drawAvatar(ctx, { x: x + 54, y: ry + 6, d: 44, photo: E.img(r.image), crest: null, initials: initialsOf(r.name), bg: S.strong, ring: i ? null : S.accent, ringW: 3, family: "Inter, sans-serif" });
      drawText(ctx, fitText(r.name, w - 190, S.F(19, 700), E.M), x + 112, cy - 10, { font: S.F(19, 700), color: S.text });
      drawText(ctx, fitText(r.team, w - 190, S.F(15, 500), E.M), x + 112, cy + 13, { font: S.F(15, 500), color: S.sub });
      drawText(ctx, String(r.value), x + w - 36, cy, { font: S.D(S.key === "cam" ? 29 : 39, 800), color: S.text, align: "center" });
    });
  },
  compare(ctx, E, S, c, x, y, w) {
    drawContain(ctx, E.img(c.left.logo), x + 20, y + 14, 50, 50);
    drawContain(ctx, E.img(c.right.logo), x + w - 70, y + 14, 50, 50);
    const nf = S.F(17, 700);
    drawText(ctx, fitText(c.left.name, w / 2 - 92, nf, E.M), x + 80, y + 40, { font: nf, color: S.text });
    drawText(ctx, fitText(c.right.name, w / 2 - 92, nf, E.M), x + w - 80, y + 40, { font: nf, color: S.text, align: "right" });
    c.rows.forEach((r, i) => {
      const ry = y + 84 + i * 52;
      const vf = S.D(S.key === "cam" ? 22 : 30, 800);
      drawText(ctx, String(r.left), x + 22, ry + 15, { font: vf, color: S.text });
      drawText(ctx, String(r.right), x + w - 22, ry + 15, { font: vf, color: S.text, align: "right" });
      drawText(ctx, r.label, x + w / 2, ry + 15, { font: S.F(16, 600), color: S.sub, align: "center" });
      const l = Math.max(0, Number(r.left) || 0);
      const q = Math.max(0, Number(r.right) || 0);
      const full = w - 44;
      const lw = l + q ? (full - 6) * (l / (l + q)) : (full - 6) / 2;
      ctx.fillStyle = S.home; ctx.fillRect(x + 22, ry + 34, lw, 6);
      ctx.fillStyle = S.away; ctx.fillRect(x + 22 + lw + 6, ry + 34, full - 6 - lw, 6);
    });
  },
};

export function drawInfoCard(ctx, E, snap, theme, { lift = 0 } = {}) {
  const { card, corner = "tr", since, until } = snap.info;
  const paint = BODY[card.kind];
  if (!paint) return null;
  const a = easeOut(airing(E.now, since, until, 520));
  if (a <= 0) return null;
  const S = { ...skinOf(theme, E.B), skew: 0 };
  const b = infoBox(card, E.W, E.H, corner, lift);
  const left = corner === "tl" || corner === "bl";
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.translate((left ? -1 : 1) * (1 - a) * 70, 0);
  if (S.key === "cizgi") S.body = "rgba(8,8,12,0.78)"; // tablo okunaklı kalsın
  if (S.key === "cam") S.body = "rgba(14,14,20,0.84)";
  plate(ctx, b.x, b.y, b.w, b.h, S);
  ctx.save();
  shape(ctx, b.x, b.y, b.w, b.h, S); ctx.clip();
  const bar = S.key === "blok" || S.key === "arena" ? S.strong : null;
  if (bar) { ctx.fillStyle = bar; ctx.fillRect(b.x, b.y, b.w, HEAD - 8); }
  const hc = bar ? inkOn(bar) : S.text;
  const tf = S.D(S.key === "cam" ? 21 : 28, 800);
  const cy = b.y + (HEAD - (bar ? 8 : 4)) / 2 + 1;
  if (!bar) { ctx.fillStyle = S.accent; ctx.fillRect(b.x + 20, cy - 12, 4, 24); }
  const tx = b.x + (bar ? 20 : 34);
  const subW = card.sub ? Math.min(190, E.M(card.sub, S.F(15, 600))) : 0;
  drawText(ctx, fitText(card.title, b.w - (tx - b.x) - 36 - subW, tf, E.M), tx, cy, { font: tf, color: hc });
  if (card.sub) drawText(ctx, fitText(card.sub, 190, S.F(15, 600), E.M), b.x + b.w - 20, cy, { font: S.F(15, 600), color: bar ? hc : S.sub, align: "right" });
  paint(ctx, E, S, card, b.x, b.y + HEAD, b.w);
  ctx.restore();
  ctx.restore();
  return b;
}
export const infoImages = (card) => (!card ? [] : [
  card.image, card.teamLogo, card.logo, card.left?.logo, card.right?.logo,
  ...(card.rows || []).flatMap((r) => [r.logo, r.image, r.homeLogo, r.awayLogo]),
].filter(Boolean));
