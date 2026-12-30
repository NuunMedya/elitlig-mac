// Yayın grafikleri · İNTERAKTİF İÇERİK: köşede küçük istatistik kartı. Kartın gövdesi, başlığı,
// fotoğrafı, sıra numarası ve sayıları grafik paketinin biçimine göre değişir (FORM).
//
//   snapshot.info = { card, corner, since, until }      card: infoCards.js çıktısı
import { drawAvatar, drawContain, drawCover, drawText, fitText, initialsOf, roundRect } from "./canvas";
import { tile } from "./drawBugsNew";
import { drawMark, markOn } from "./drawMark";
import { plate, shape } from "./drawThemes";
import { airing, easeOut, inkOn, skinOf } from "./themes";

const W0 = 520;
const HEAD = 68;
const ROW = 48;
const LEAD = 92; // sıralamada birinci satır
const HERO = 148; // oyuncu / takım tanıtımı
const RES = { W: ["G", "#1f9d57"], D: ["B", "#6b7280"], L: ["M", "#d13438"] };
const CARDS = { yellow: "#f6c915", red: "#d81f1f" };

/** head: başlık biçimi · photo: rect (kenara dayalı) | round · num: sıra numarası · val: sayı · lead: birinci satır dolgusu */
const FORM = {
  klasik: { head: "line", photo: "round", num: "plain", val: "plain", lead: "soft" },
  cam: { head: "pill", photo: "round", num: "ring", val: "plain", lead: "soft" },
  blok: { head: "fill", photo: "rect", num: "box", val: "plain", lead: "fill" },
  cizgi: { head: "rule", photo: "square", num: "plain", val: "plain", lead: "none" },
  arena: { head: "slant", photo: "rect", num: "slant", val: "plain", lead: "fill" },
  kesik: { head: "center", photo: "rect", num: "plain", val: "accent", lead: "frame" },
  neon: { head: "glow", photo: "round", num: "ring", val: "accent", lead: "glow" },
  tabela: { head: "board", photo: "rect", num: "plain", val: "tile", lead: "soft" },
  katman: { head: "tab", photo: "rect", num: "box", val: "chip", lead: "fill" },
};
const formOf = (S) => FORM[S.key] || FORM.klasik;
const thin = (S) => S.key === "cam" || S.key === "neon" || S.key === "klasik";
/** Biçime göre başlık / sayı yazısı (geniş yazı tipinde küçülür). */
const D = (S, px, w = 800) => S.D(thin(S) ? px * 0.78 : px, w);
const tint = (S) => (S.key === "blok" && !S.dark ? "rgba(16,18,24,0.06)" : "rgba(255,255,255,0.09)");

/** Kart gövdesinin yüksekliği (başlık hariç; saf). */
export function infoBodyH(card) {
  const n = (card?.rows || []).length;
  switch (card?.kind) {
    case "player": return HERO + (card.stats?.length ? 96 : 0);
    case "team": return HERO + (card.stats?.length ? 96 : 0) + (card.last5 ? 58 : 0);
    case "bars": return HERO + n * 46 + 16;
    case "table": return 34 + n * 44 + 12;
    case "form": return n * 48 + 14;
    case "matches": return (card.summary ? 112 : 0) + n * ROW + 14;
    case "leaders": return card.even ? n * 58 + 12 : LEAD + Math.max(0, n - 1) * 56 + 12;
    case "compare": return 96 + n * 54 + 10;
    default: return 60;
  }
}
/** Kartın sahnedeki kutusu (saf). */
export function infoBox(card, W, H, corner = "tr", lift = 0) {
  const h = HEAD + infoBodyH(card);
  const left = corner === "tl" || corner === "bl";
  const top = corner === "tr" || corner === "tl";
  return { x: left ? 60 : W - 60 - W0, y: top ? (left ? 212 : 76) : H - 56 - lift - h, w: W0, h };
}
export const infoVisible = (info, now) => Boolean(info?.card && now >= (info.since || 0) && (!info.until || now < info.until));

/* ───────── parçalar ───────── */
const rule = (ctx, S, x, y, w) => { ctx.fillStyle = S.line; ctx.fillRect(x, y, w, 1.5); };
/** Sayı: düz, vurgulu, kutuda ya da tabela rakamı. Ortası cx. */
function value(ctx, E, S, v, cx, cy, px, color = S.text) {
  const text = String(v);
  const how = formOf(S).val;
  const f = D(S, px);
  if (how === "tile") {
    const chars = /^\d{1,3}$/.test(text) ? [...text] : [text];
    const cw = chars.length > 1 || text.length === 1 ? px * 0.62 : E.M(text, f) + 18;
    const total = chars.length * (cw + 4) - 4;
    chars.forEach((c, i) => tile(ctx, S, cx - total / 2 + i * (cw + 4), cy - px * 0.62, cw, px * 1.24, c, f));
    return;
  }
  if (how === "chip") {
    const w = Math.max(px * 1.25, E.M(text, f) + 22);
    roundRect(ctx, cx - w / 2, cy - px * 0.66, w, px * 1.32, 6); ctx.fillStyle = "#fff"; ctx.fill();
    drawText(ctx, text, cx, cy + 1, { font: f, color: "#101218", align: "center" });
    return;
  }
  drawText(ctx, text, cx, cy + 1, { font: f, color: how === "accent" && color === S.text ? S.accent : color, align: "center" });
}
/** Sıra numarası. */
function rank(ctx, S, n, cx, cy, first, color = S.sub) {
  if (n == null) return;
  const how = formOf(S).num;
  const f = D(S, 25);
  if (how === "box" || how === "slant") {
    const k = how === "slant" ? 5 : 0;
    ctx.beginPath(); ctx.moveTo(cx - 15 + k, cy - 16); ctx.lineTo(cx + 15 + k, cy - 16); ctx.lineTo(cx + 15 - k, cy + 16); ctx.lineTo(cx - 15 - k, cy + 16); ctx.closePath();
    ctx.fillStyle = first ? "#ffffff" : S.key === "blok" ? "#101218" : S.strong; ctx.fill();
    drawText(ctx, String(n), cx, cy + 1, { font: f, color: first ? "#101218" : "#fff", align: "center" });
    return;
  }
  if (how === "ring") { ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = first ? S.accent : S.line; ctx.stroke(); }
  drawText(ctx, String(n), cx, cy + 1, { font: how === "ring" ? S.F(16, 700) : f, color: first && how !== "ring" ? S.accent : how === "ring" ? S.text : color, align: "center" });
}
/** Küçük resim: oyuncu yuvarlak ya da köşeli, takım arması çerçevesiz. */
function thumb(ctx, E, S, r, x, y, d) {
  if (r.logo !== undefined) { if (!drawContain(ctx, E.img(r.logo), x, y, d, d)) drawText(ctx, initialsOf(r.name), x + d / 2, y + d / 2, { font: D(S, d * 0.45), color: S.text, align: "center" }); return; }
  if (formOf(S).photo === "round") { drawAvatar(ctx, { x, y, d, photo: E.img(r.image), crest: null, initials: initialsOf(r.name), bg: S.strong, ring: null, family: "Inter, sans-serif" }); return; }
  ctx.save();
  ctx.beginPath(); const k = S.key === "arena" ? d * 0.12 : 0; ctx.moveTo(x + k, y); ctx.lineTo(x + d + k, y); ctx.lineTo(x + d - k, y + d); ctx.lineTo(x - k, y + d); ctx.closePath(); ctx.clip();
  ctx.fillStyle = S.strong; ctx.fillRect(x - k, y, d + k * 2, d);
  if (!drawCover(ctx, E.img(r.image), x - k, y, d + k * 2, d)) drawText(ctx, initialsOf(r.name), x + d / 2, y + d / 2 + 1, { font: D(S, d * 0.48), color: inkOn(S.strong), align: "center" });
  ctx.restore();
}
function stats(ctx, E, S, list, x, y, w) {
  const cw = w / list.length;
  rule(ctx, S, x, y, w);
  list.forEach((s, i) => {
    const cx = x + cw * (i + 0.5);
    if (i && S.key !== "tabela") { ctx.fillStyle = S.line; ctx.fillRect(x + cw * i, y + 20, 1.5, 58); }
    value(ctx, E, S, s.value, cx, y + 40, 40);
    drawText(ctx, fitText(s.label, cw - 8, S.F(15.5, 600), E.M), cx, y + 78, { font: S.F(15.5, 600), color: S.sub, align: "center" });
  });
}
function dots(ctx, S, last5, rx, cy) {
  const list = String(last5 || "").split("").filter((c) => RES[c]);
  const square = ["rect", "square"].includes(formOf(S).photo);
  list.forEach((c, i) => {
    const cx = rx - (list.length - 1 - i) * 33 - 14;
    ctx.beginPath(); if (square) ctx.rect(cx - 14, cy - 14, 28, 28); else ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fillStyle = RES[c][1]; ctx.fill();
    drawText(ctx, RES[c][0], cx, cy + 1, { font: S.F(15, 700), color: "#fff", align: "center" });
  });
}
/** Tanıtım: solda büyük fotoğraf ya da arma, yanında ad. */
function hero(ctx, E, S, { image, logo, name, team, teamLogo, line, right }, x, y, w) {
  const how = formOf(S).photo;
  const img = E.img(image);
  let tx = x + 150;
  if (logo !== undefined) {
    if (how === "rect") { const g = ctx.createLinearGradient(x, 0, x + 190, 0); g.addColorStop(0, S.strong); g.addColorStop(1, "rgba(0,0,0,0)"); if (S.key !== "blok" || S.dark) { ctx.fillStyle = g; ctx.fillRect(x, y, 190, HERO); } }
    if (!drawContain(ctx, E.img(logo), x + 24, y + 22, 104, 104)) drawText(ctx, initialsOf(name), x + 76, y + 74, { font: D(S, 62), color: S.text, align: "center" });
  } else if (how === "rect" || how === "square") {
    const px = how === "square" ? x + 20 : x;
    const py = how === "square" ? y + 14 : y;
    const pw = how === "square" ? 112 : 142;
    const ph = how === "square" ? 120 : HERO;
    const k = S.key === "arena" ? 18 : 0;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + pw + k, py); ctx.lineTo(px + pw - k, py + ph); ctx.lineTo(px, py + ph); ctx.closePath(); ctx.clip();
    const g = ctx.createLinearGradient(0, py, 0, py + ph); g.addColorStop(0, S.accent); g.addColorStop(1, S.strong);
    ctx.fillStyle = g; ctx.fillRect(px, py, pw + k, ph);
    if (!drawCover(ctx, img, px, py, pw + k, ph)) drawText(ctx, initialsOf(name), px + pw / 2, py + ph / 2 + 2, { font: D(S, 66), color: inkOn(S.strong), align: "center" });
    ctx.restore();
    tx = px + pw + 24;
  } else drawAvatar(ctx, { x: x + 22, y: y + 18, d: 112, photo: img, crest: null, initials: initialsOf(name), bg: S.strong, ring: S.accent, ringW: 4, family: "Inter, sans-serif" });
  const room = x + w - 20 - tx - (right != null ? 92 : 0);
  let nf = null;
  for (const px of [42, 37, 32, 28]) { nf = D(S, px); if (E.M(name, nf) <= room) break; }
  drawText(ctx, fitText(name, room, nf, E.M), tx, y + 58, { font: nf, color: S.text });
  let lx = tx;
  if (teamLogo && drawContain(ctx, E.img(teamLogo), lx, y + 85, 28, 28)) lx += 37;
  drawText(ctx, fitText(line || team || "", x + w - 20 - lx - (right != null ? 92 : 0), S.F(18.5, 600), E.M), lx, y + 100, { font: S.F(18.5, 600), color: S.sub });
  if (right != null) { value(ctx, E, S, right, x + w - 58, y + 66, 58); drawText(ctx, "gol", x + w - 58, y + 116, { font: S.F(16, 600), color: S.sub, align: "center" }); }
}

const BODY = {
  player(ctx, E, S, c, x, y, w) {
    hero(ctx, E, S, { ...c, line: [c.team, c.position].filter(Boolean).join(", ") }, x, y, w);
    if (c.stats?.length) stats(ctx, E, S, c.stats, x + 16, y + HERO, w - 32);
  },
  team(ctx, E, S, c, x, y, w) {
    hero(ctx, E, S, { logo: c.logo || null, name: c.name, line: c.headline }, x, y, w);
    if (c.stats?.length) stats(ctx, E, S, c.stats, x + 16, y + HERO, w - 32);
    if (c.last5) {
      const ly = y + HERO + (c.stats?.length ? 96 : 0);
      rule(ctx, S, x + 16, ly, w - 32);
      drawText(ctx, "Son maçları", x + 22, ly + 30, { font: S.F(17.5, 600), color: S.sub });
      dots(ctx, S, c.last5, x + w - 20, ly + 29);
    }
  },
  bars(ctx, E, S, c, x, y, w) {
    hero(ctx, E, S, { ...c, right: c.total }, x, y, w);
    const max = Math.max(1, ...c.rows.map((r) => r.value));
    c.rows.forEach((r, i) => {
      const cy = y + HERO + 8 + i * 46 + 23;
      drawText(ctx, fitText(r.label, 146, S.F(17.5, 600), E.M), x + 22, cy, { font: S.F(17.5, 600), color: S.text });
      const bx = x + 178;
      const full = w - 178 - 78;
      ctx.fillStyle = tint(S); ctx.fillRect(bx, cy - 9, full, 18);
      ctx.fillStyle = i ? S.strong : S.accent; ctx.fillRect(bx, cy - 9, Math.max(10, (full * r.value) / max), 18);
      drawText(ctx, String(r.value), x + w - 40, cy + 1, { font: D(S, 29), color: S.text, align: "center" });
    });
  },
  table(ctx, E, S, c, x, y, w) {
    const f = S.F(15.5, 600);
    const cols = [[x + w - 142, "O"], [x + w - 92, "Av"], [x + w - 36, "P"]];
    for (const [cx, l] of cols) drawText(ctx, l, cx, y + 19, { font: f, color: S.sub, align: "center" });
    c.rows.forEach((r, i) => {
      const ry = y + 34 + i * 44;
      markRow(ctx, S, r, x, ry + 2, w, 40);
      const cy = ry + 23;
      rank(ctx, S, r.rank, x + 34, cy, r.rank === 1, r.mark ? S.text : S.sub);
      drawContain(ctx, E.img(r.logo), x + 60, ry + 7, 31, 31);
      const nf = S.F(19.5, r.mark ? 700 : 600);
      drawText(ctx, fitText(r.name, w - 104 - 168, nf, E.M), x + 104, cy, { font: nf, color: S.text });
      drawText(ctx, String(r.played), cols[0][0], cy, { font: S.F(18, 500), color: S.sub, align: "center" });
      drawText(ctx, r.diff > 0 ? `+${r.diff}` : String(r.diff), cols[1][0], cy, { font: S.F(18, 500), color: S.sub, align: "center" });
      value(ctx, E, S, r.points, cols[2][0], cy, 26);
    });
  },
  form(ctx, E, S, c, x, y, w) {
    c.rows.forEach((r, i) => {
      const ry = y + 4 + i * 48;
      markRow(ctx, S, r, x, ry + 2, w, 44);
      const cy = ry + 25;
      rank(ctx, S, r.rank, x + 34, cy, i === 0, r.mark ? S.text : S.sub);
      drawContain(ctx, E.img(r.logo), x + 60, cy - 16, 32, 32);
      const nf = S.F(19.5, r.mark ? 700 : 600);
      drawText(ctx, fitText(r.name, w - 104 - 250, nf, E.M), x + 104, cy, { font: nf, color: S.text });
      dots(ctx, S, r.last5, x + w - 76, cy);
      value(ctx, E, S, r.points, x + w - 38, cy, 26);
    });
  },
  matches(ctx, E, S, c, x, y, w) {
    let y0 = y + 4;
    if (c.summary) {
      const s = c.summary;
      const parts = [[x + 88, s.leftWins, s.leftName, S.home], [x + w / 2, s.draws, "Beraberlik", S.sub], [x + w - 88, s.rightWins, s.rightName, S.away]];
      for (const [cx, v, l, col] of parts) {
        value(ctx, E, S, v, cx, y + 40, 50);
        ctx.fillStyle = col; ctx.fillRect(cx - 22, y + 76, 44, 4);
        drawText(ctx, fitText(l, 150, S.F(15.5, 600), E.M), cx, y + 96, { font: S.F(15.5, 600), color: S.sub, align: "center" });
      }
      y0 += 112;
    }
    c.rows.forEach((r, i) => {
      const ry = y0 + i * ROW;
      if (i || c.summary) rule(ctx, S, x + 16, ry, w - 32);
      const cy = ry + ROW / 2 + 1;
      const mid = x + w / 2 + (r.result ? -18 : 0);
      const done = r.hs != null && r.as != null;
      const score = done ? `${r.hs} – ${r.as}` : r.when || "–";
      const sf = done ? D(S, 28) : S.F(15.5, 700);
      const half = Math.max(40, E.M(score, sf) / 2 + 15);
      const box = formOf(S).num === "box" || formOf(S).num === "slant" || formOf(S).val === "tile";
      if (box) { const k = S.key === "arena" ? 6 : 0; const q = half - 7; ctx.beginPath(); ctx.moveTo(mid - q + k, cy - 17); ctx.lineTo(mid + q + k, cy - 17); ctx.lineTo(mid + q - k, cy + 17); ctx.lineTo(mid - q - k, cy + 17); ctx.closePath(); ctx.fillStyle = formOf(S).val === "tile" ? S.body2 : S.key === "blok" ? "#101218" : S.strong; ctx.fill(); }
      const nf = S.F(17, 600);
      const room = (w - (r.result ? 36 : 0)) / 2 - half - 58;
      drawText(ctx, score, mid, cy + 1, { font: sf, color: formOf(S).val === "tile" ? S.digit : box ? "#fff" : formOf(S).val === "accent" ? S.accent : S.text, align: "center" });
      drawContain(ctx, E.img(r.homeLogo), mid - half - 29, cy - 15, 29, 29);
      drawContain(ctx, E.img(r.awayLogo), mid + half, cy - 15, 29, 29);
      drawText(ctx, fitText(r.home, room, nf, E.M), mid - half - 37, cy, { font: nf, color: S.text, align: "right" });
      drawText(ctx, fitText(r.away, room, nf, E.M), mid + half + 37, cy, { font: nf, color: S.text });
      if (r.result) dots(ctx, S, r.result, x + w - 16, cy);
    });
  },
  leaders(ctx, E, S, c, x, y, w) {
    c.rows.forEach((r, i) => {
      const big = !c.even && i === 0;
      const h = big ? LEAD : c.even ? 58 : 56;
      const ry = y + 4 + (c.even ? i * 58 : i ? LEAD + (i - 1) * 56 : 0);
      const cy = ry + h / 2;
      let ink = S.text;
      let sub = S.sub;
      if (big) {
        const how = formOf(S).lead;
        if (how === "fill") { ctx.fillStyle = S.strong; ctx.fillRect(x, ry - 4, w, h); ink = inkOn(S.strong); sub = ink === "#ffffff" ? "rgba(255,255,255,0.85)" : "rgba(16,18,24,0.78)"; }
        if (how === "soft") { ctx.fillStyle = tint(S); ctx.fillRect(x, ry - 4, w, h); }
        if (how === "frame") { ctx.strokeStyle = S.accent; ctx.lineWidth = 1.5; ctx.strokeRect(x + 14, ry, w - 28, h - 8); }
        if (how === "glow") { const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, S.accent); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.save(); ctx.globalAlpha *= 0.28; ctx.fillStyle = g; ctx.fillRect(x, ry - 4, w, h); ctx.restore(); }
      } else if (i) rule(ctx, S, x + 16, ry, w - 32);
      if (r.side || r.mark) { ctx.fillStyle = (r.side || r.mark) === "home" ? S.home : S.away; ctx.fillRect(x, ry + 6, 6, h - 12); }
      const d = big ? 70 : 44;
      const ty = cy - d / 2 - (big ? 4 : 0);
      const num = r.rank != null;
      rank(ctx, S, r.rank, x + 36, cy - (big ? 4 : 0), big, sub);
      const px = x + (num ? 62 : 24);
      thumb(ctx, E, S, r, px, ty, d);
      const tx = px + d + 16;
      const room = x + w - 86 - tx;
      const nf = big ? D(S, 34) : S.F(19.5, 700);
      const my = cy - (big ? 4 : 0);
      drawText(ctx, fitText(r.name, room, nf, E.M), tx, my - (r.team ? (big ? 13 : 11) : 0), { font: nf, color: ink });
      if (r.team) drawText(ctx, fitText(r.team, room, S.F(big ? 17 : 15.5, 500), E.M), tx, my + (big ? 18 : 13), { font: S.F(big ? 17 : 15.5, 500), color: sub });
      if (r.card) { ctx.save(); ctx.translate(x + w - 100, cy); ctx.rotate(0.1); ctx.fillStyle = CARDS[r.card]; ctx.fillRect(-9, -14, 18, 27); ctx.restore(); }
      value(ctx, E, S, r.value, x + w - 46, my - (big && c.unit ? 8 : 0), big ? 48 : 32, ink);
      if (big && c.unit) drawText(ctx, fitText(c.unit, 104, S.F(14.5, 600), E.M), x + w - 56, my + 33, { font: S.F(14.5, 600), color: sub, align: "center" });
    });
  },
  compare(ctx, E, S, c, x, y, w) {
    const side = (o) => (c.people ? { image: o.image, name: o.name } : { logo: o.logo || null, name: o.name });
    thumb(ctx, E, S, side(c.left), x + 22, y + 14, 60);
    thumb(ctx, E, S, side(c.right), x + w - 82, y + 14, 60);
    const nf = D(S, 25, 700);
    drawText(ctx, fitText(c.left.name, w / 2 - 108, nf, E.M), x + 96, y + 45, { font: nf, color: S.text });
    drawText(ctx, fitText(c.right.name, w / 2 - 108, nf, E.M), x + w - 96, y + 45, { font: nf, color: S.text, align: "right" });
    const dec = (v) => Number(v).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
    c.rows.forEach((r, i) => {
      const ry = y + 92 + i * 54;
      const l = Math.max(0, Number(r.left) || 0);
      const q = Math.max(0, Number(r.right) || 0);
      const vf = D(S, 31);
      drawText(ctx, dec(l), x + 24, ry + 16, { font: vf, color: S.text });
      drawText(ctx, dec(q), x + w - 24, ry + 16, { font: vf, color: S.text, align: "right" });
      drawText(ctx, r.label, x + w / 2, ry + 16, { font: S.F(16.5, 600), color: S.sub, align: "center" });
      const full = w - 48;
      const lw = l + q ? (full - 6) * (l / (l + q)) : (full - 6) / 2;
      const bh = S.key === "cizgi" ? 4 : 8;
      ctx.fillStyle = S.home; ctx.fillRect(x + 24, ry + 36, lw, bh);
      ctx.fillStyle = S.away; ctx.fillRect(x + 24 + lw + 6, ry + 36, full - 6 - lw, bh);
    });
  },
};
/** Maçın takımının satırı öne çıkar. */
function markRow(ctx, S, r, x, y, w, h) {
  if (!r.mark) return;
  ctx.fillStyle = r.mark === "home" ? S.home : S.away; ctx.fillRect(x, y, 6, h);
  ctx.fillStyle = tint(S); ctx.fillRect(x + 6, y, w - 6, h);
}

/** Gövde ve başlık: paketin biçimi. */
function frame(ctx, E, S, card, b) {
  const how = formOf(S).head;
  const { x, y, w, h } = b;
  const top = how === "pill" || how === "slant" || how === "tab" ? HEAD - 8 : 0; // başlığı ayrı parçada olanlar
  if (how === "tab") plate(ctx, x - 12, y + HEAD + 4, w, h - HEAD + 8, S, { fill: S.strong, shadow: false, border: null });
  plate(ctx, x, y + top, w, h - top, S);
  ctx.save();
  if (how === "board") { shape(ctx, x, y, w, h, S); ctx.clip(); ctx.fillStyle = "rgba(255,246,226,0.045)"; for (let yy = y + 8; yy < y + h; yy += 14) for (let xx = x + 8; xx < x + w; xx += 14) ctx.fillRect(xx, yy, 4, 4); }
  if (how === "center") { const g = ctx.createRadialGradient(x + w / 2, y, 0, x + w / 2, y, w * 0.7); g.addColorStop(0, S.line); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.globalAlpha *= 0.5; shape(ctx, x + 6, y + 6, w - 12, h - 12, S, 0); ctx.clip(); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); }
  ctx.restore();
  const tf = D(S, 31);
  const sf = S.F(16, 600);
  const rw = markOn(E) && how !== "center" ? 72 : 0; // logonun yeri
  const cy = y + 32;
  const sub = card.sub ? fitText(card.sub, 220, sf, E.M) : "";
  const sw = sub ? E.M(sub, sf) : 0;
  const title = (tx, room, color, align = "left") => drawText(ctx, fitText(card.title, room, tf, E.M), tx, cy, { font: tf, color, align });
  const right = (color, rx = x + w - 22 - rw) => sub && drawText(ctx, sub, rx, cy + 1, { font: sf, color, align: "right" });
  switch (how) {
    case "fill":
      ctx.save(); shape(ctx, x, y, w, h, S); ctx.clip(); ctx.fillStyle = S.strong; ctx.fillRect(x, y, w, HEAD - 6); ctx.restore();
      title(x + 22, w - 60 - sw - rw, inkOn(S.strong)); right(inkOn(S.strong)); break;
    case "pill": {
      const pw = Math.min(w - rw - (sw ? sw + 50 : 0), E.M(card.title, tf) + 52);
      plate(ctx, x, y + 6, pw, 48, S, { r: 24 });
      drawText(ctx, fitText(card.title, pw - 44, tf, E.M), x + 26, y + 31, { font: tf, color: S.text });
      if (sub) { plate(ctx, x + w - rw - sw - 36, y + 10, sw + 36, 40, S, { r: 20, shadow: false }); drawText(ctx, sub, x + w - rw - 18, y + 31, { font: sf, color: S.text, align: "right" }); }
      break;
    }
    case "slant": {
      const tw = Math.min(w * (rw ? 0.66 : 0.72), E.M(card.title, tf) + 64);
      const cut = (x0, x1, col) => { ctx.beginPath(); ctx.moveTo(x0 + 12, y + 2); ctx.lineTo(x1 + 12, y + 2); ctx.lineTo(x1 - 6, y + HEAD - 6); ctx.lineTo(x0 - 6, y + HEAD - 6); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); };
      if (sub) { cut(x + tw - 14, x + w - 12, S.deep); }
      cut(x + 6, x + tw, S.strong); cut(x - 6, x + 6, S.accent);
      title(x + 34, tw - 54, inkOn(S.strong)); right("#fff"); break;
    }
    case "tab": {
      const tw = Math.min(w - 20 - rw, E.M(card.title, tf) + (sw ? sw + 28 : 0) + 48);
      plate(ctx, x - 12, y + 4, tw, HEAD + 10, S, { fill: S.strong, border: null, r: [S.r, S.r, 0, 0] });
      plate(ctx, x, y + top, w, h - top, S, { shadow: false });
      const t = fitText(card.title, tw - 48 - (sw ? sw + 28 : 0), tf, E.M);
      drawText(ctx, t, x + 12, y + 34, { font: tf, color: inkOn(S.strong) });
      if (sub) drawText(ctx, sub, x - 12 + tw - 22, y + 36, { font: sf, color: inkOn(S.strong), align: "right", alpha: 0.88 });
      break;
    }
    case "center":
      drawText(ctx, fitText(card.title, w - 60, tf, E.M), x + w / 2, cy - (sub ? 6 : 0), { font: tf, color: S.accent, align: "center" });
      if (sub) drawText(ctx, sub, x + w / 2, y + 56, { font: S.F(14, 600), color: S.sub, align: "center" });
      break;
    case "glow":
      title(x + 22, w - 60 - sw - rw, S.text); right(S.sub);
      ctx.save(); ctx.shadowColor = S.accent; ctx.shadowBlur = 12; ctx.fillStyle = S.accent; ctx.fillRect(x + 22, y + 57, 74, 3.5); ctx.restore(); break;
    case "rule":
      title(x + 20, w - 60 - sw - rw, S.text); right(S.sub);
      ctx.fillStyle = S.line; ctx.fillRect(x + 20, y + 59, w - 40, 2); ctx.fillStyle = S.accent; ctx.fillRect(x + 20, y + 57, 96, 5); break;
    case "board":
      ctx.save(); shape(ctx, x, y, w, h, S); ctx.clip(); ctx.fillStyle = S.body2; ctx.fillRect(x, y, w, HEAD - 8); ctx.fillStyle = S.accent; ctx.fillRect(x, y + HEAD - 8, w, 3); ctx.restore();
      drawText(ctx, fitText(card.title, w - 60 - sw - rw, tf, E.M), x + 22, y + 31, { font: tf, color: S.digit }); right(S.sub); break;
    default: {
      ctx.save(); shape(ctx, x, y, w, h, S); ctx.clip();
      const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, S.strong); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = g; ctx.fillRect(x, y, w, HEAD - 6); ctx.restore();
      title(x + 22, w - 60 - sw - rw, S.text); right(S.sub);
    }
  }
  if (how === "center") drawMark(ctx, E, S, x + w / 2, y - 36, 34); else drawMark(ctx, E, S, x + w - 38, y + 24, how === "fill" ? 36 : 35);
}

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
  if (S.key === "cam") S.body = S.body.replace(/[\d.]+\)$/, "0.9)");
  frame(ctx, E, S, card, b);
  ctx.save();
  const inner = ["pill", "slant", "tab"].includes(formOf(S).head) ? HEAD - 8 : 0;
  const m = S.inset ? 7 : 0;
  shape(ctx, b.x + m, b.y + inner + m, b.w - m * 2, b.h - inner - m * 2, S); ctx.clip();
  paint(ctx, E, S, card, b.x, b.y + HEAD, b.w);
  ctx.restore();
  ctx.restore();
  return b;
}
export const infoImages = (card) => (!card ? [] : [
  card.image, card.teamLogo, card.logo, card.left?.logo, card.right?.logo, card.left?.image, card.right?.image,
  ...(card.rows || []).flatMap((r) => [r.logo, r.image, r.homeLogo, r.awayLogo]),
].filter(Boolean));
