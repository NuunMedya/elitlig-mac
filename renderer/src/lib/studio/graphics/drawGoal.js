// Yayın grafikleri · GOL KARTI: takım renginde şerit ekranı boydan boya geçer ("GOL"), sonra
// golcünün fotoğrafı, adı, dakikası ve yeni skorla karta toplanır.
//
//   snapshot.goal = { label, player, number, image, side, team, minute, nth, since, until }
import { drawContain, drawCover, drawText, fitText, imgReady, initialsOf, roundRect } from "./canvas";
import { drawMark, markOn } from "./drawMark";
import { plate, shape } from "./drawThemes";
import { easeBack, easeOut, inkOn, skinOf } from "./themes";

import { drawNoticeBand, drawNoticeEnd, noticeBox, normalizeNotices, subBadge } from "./drawEvents";

const OPEN = 420;      // şerit açılır
const HOLD = 1250;     // "GOL" yazısı biter, karta toplanır
const MORPH = 520;
const clamp = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, t) => a + (b - a) * t;


export function goalVisible(goal, now) {
  return Boolean(goal && goal.since && now >= goal.since && now < goal.until);
}

/** Gol kartı; event verilirse aynı kart sarı / kırmızı kart ve değişiklik için çizilir. */
export function drawGoalCard(ctx, E, snap, theme, { lift = 0, event = null } = {}) {
  const g = event || snap.goal;
  const box = noticeBox(normalizeNotices(snap.notices), event ? "card" : "goal", E.W, E.H, lift);
  if (box.form === "bant") return drawNoticeBand(ctx, E, snap, event || { ...g, kind: "goal", note: g.nth > 1 ? `bu maçtaki ${g.nth}. golü` : "" }, theme, box);
  const big = box.form === "buyuk";
  const S = skinOf(theme, E.B);
  // "Kart" biçiminde şerit yok: zaman, şeridin bittiği andan başlar.
  const t = E.now - g.since + (big ? 0 : HOLD);
  const out = easeOut(clamp((g.until - E.now) / 420));
  const col = g.side === "away" ? S.away : S.home;
  const ink = inkOn(col);
  const m = easeOut(clamp((t - HOLD) / MORPH));
  // Kartın kendi ölçüsü 1120 × 236; sahneye box.s ile ölçeklenir.
  const x = big ? mix(-box.x / box.s, 0, m) : 0;
  const w = big ? mix(E.W / box.s, 1120, m) : 1120;
  const y = 0;
  const h = 236;
  const sy = box.y;
  const sh0 = box.h;
  const flat = { ...S, skew: 0, r: mix(0, S.key === "cam" || S.glow ? 28 : S.r, m) };
  ctx.save();
  ctx.globalAlpha *= clamp(out * 1.6);
  ctx.translate(0, (1 - out) * 46);

  // 1 · Boydan boya şerit ve dev yazı
  const open = easeOut(t / OPEN);
  if (big && m < 1) {
    const y = sy; const h = sh0; // eslint-disable-line no-shadow
    ctx.save();
    ctx.globalAlpha *= 1 - m;
    const slant = 90;
    const edge = mix(-slant * 3, E.W + slant, open);
    const strip = (dx, fill) => { ctx.beginPath(); ctx.moveTo(-slant, y); ctx.lineTo(edge + dx + slant, y); ctx.lineTo(edge + dx, y + h); ctx.lineTo(-slant, y + h); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
    strip(120, "#ffffff"); strip(60, S.deep); strip(0, col);
    ctx.beginPath(); ctx.rect(0, y, Math.max(0, edge), h); ctx.clip();
    const word = g.own ? "KENDİ KALESİNE" : "GOL";
    const f = S.D((g.own ? 190 : 290) * box.s, 800);
    const ww = E.M(word, f) + 70;
    const slide = (t * 0.22) % ww;
    ctx.font = f; ctx.textBaseline = "middle"; ctx.textAlign = "left";
    ctx.lineWidth = 3; ctx.strokeStyle = ink; ctx.fillStyle = ink;
    for (let i = -1, px = -slide - ww; px < E.W; i += 1, px += ww) {
      ctx.globalAlpha = (1 - m) * out * (i % 2 ? 0.32 : 1);
      if (i % 2) ctx.strokeText(word, px + ww, y + h / 2 + 14 * box.s); else ctx.fillText(word, px + ww, y + h / 2 + 14 * box.s);
    }
    ctx.restore();
  }

  // 2 · Kart
  if (m > 0) {
    ctx.save();
    ctx.globalAlpha *= m;
    ctx.translate(box.x, box.y);
    ctx.scale(box.s, box.s);
    plate(ctx, x, y, w, h, flat);
    const pw = 270;
    const top = 66; // fotoğraf kartın üstünden taşar
    ctx.save();
    shape(ctx, x, y, w, h, flat); ctx.clip();
    const pg = ctx.createLinearGradient(x, y, x + pw, y + h);
    pg.addColorStop(0, col); pg.addColorStop(1, S.key === "blok" ? col : S.deep);
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + pw + 54, y); ctx.lineTo(x + pw, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    if (g.number) drawText(ctx, g.number, x + w - 300, y + h / 2 + 22, { font: S.D(330, 800), color: S.text, align: "right", alpha: 0.06 });
    ctx.restore();
    // Fotoğraf (yoksa arma, o da yoksa baş harfler)
    const e = easeBack((t - HOLD - 160) / 560);
    const img = E.img(g.image);
    const crest = E.img(snap.logos[g.side]);
    ctx.save();
    ctx.translate(0, (1 - e) * 60);
    if (imgReady(img)) {
      ctx.save();
      ctx.beginPath(); roundRect(ctx, x + 22, y - top, pw - 22, h + top - (1 - e) * 60, [S.r > 10 ? 22 : 4, S.r > 10 ? 22 : 4, 0, 0]); ctx.clip();
      ctx.fillStyle = col; ctx.fillRect(x + 22, y - top, pw, h + top);
      drawCover(ctx, img, x + 22, y - top, pw - 22, h + top);
      const sh = ctx.createLinearGradient(0, y + h - 90, 0, y + h); sh.addColorStop(0, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,0.45)");
      ctx.fillStyle = sh; ctx.fillRect(x + 22, y + h - 90, pw, 90);
      ctx.restore();
      if (g.number) drawText(ctx, g.number, x + 40, y + h - 38, { font: S.D(56, 800), color: "#fff" });
    } else if (!drawContain(ctx, crest, x + 50, y + 28, pw - 80, h - 56)) {
      drawText(ctx, g.number || initialsOf(g.player), x + pw / 2 + 6, y + h / 2 + 8, { font: S.D(150, 800), color: ink, align: "center" });
    }
    ctx.restore();
    // Yazılar
    const a = easeOut((t - HOLD - 240) / 460);
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.translate((1 - a) * 44, 0);
    const tx = x + pw + 74;
    const room = w - pw - 74 - 268 - (markOn(E) ? 44 : 0);
    const head = [g.label, g.minute != null ? `${g.minute}. dakika` : null].filter(Boolean);
    const lf = S.D(S.key === "cam" || S.glow ? 27 : 36, 800);
    drawText(ctx, head[0], tx, y + 52, { font: lf, color: S.key === "blok" ? S.strong : S.accent === col ? S.text : S.accent });
    if (head[1]) drawText(ctx, head[1], tx + E.M(head[0], lf) + 18, y + 53, { font: S.F(23, 600), color: S.sub });
    let nf = null;
    const name = g.player || g.team;
    for (const s of [76, 64, 54, 46]) { nf = S.D(S.key === "cam" || S.glow ? s * 0.78 : s, 800); if (E.M(name, nf) <= room) break; }
    drawText(ctx, fitText(name, room, nf, E.M), tx, y + 122, { font: nf, color: S.text });
    const sub = [g.player ? g.team : null, g.nth > 1 ? `bu maçtaki ${g.nth}. golü` : g.note || null].filter(Boolean).join(", ");
    drawText(ctx, fitText(sub, room, S.F(23, 600), E.M), tx, y + 184, { font: S.F(23, 600), color: S.sub });
    ctx.restore();
    // Yeni skor: gol atan tarafın sayısı büyüyerek gelir
    const sx = x + w - 252 - (markOn(E) ? 44 : 0);
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.fillStyle = S.line; ctx.fillRect(sx - 8, y + 38, 2, h - 76);
    if (event) {
      drawNoticeEnd(ctx, E, S, g, snap, sx, y + 8, 244, h - 16, 2);
      if (g.kind === "other" && imgReady(img)) subBadge(ctx, x + pw - 34, y + h - 38, 24);
    } else ["home", "away"].forEach((side, i) => {
      const cx = sx + 66 + i * 112;
      drawContain(ctx, E.img(snap.logos[side]), cx - 26, y + 40, 52, 52);
      const pop = side === g.side ? 1 + 0.55 * (1 - easeOut((t - HOLD - 620) / 620)) : 1;
      ctx.save();
      ctx.translate(cx, y + 154); ctx.scale(pop, pop);
      drawText(ctx, String(side === "home" ? snap.match.homeScore : snap.match.awayScore), 0, 0, { font: S.D(94, 800), color: S.text, align: "center" });
      ctx.restore();
      if (side === g.side) { ctx.fillStyle = col; ctx.fillRect(cx - 30, y + h - 32, 60, 7); }
    });
    ctx.restore();
    if (m > 0.4) drawMark(ctx, E, S, x + w + 6, y + h / 2, 58 * easeBack((t - HOLD - 300) / 560));
    ctx.restore();
  }
  ctx.restore();
  return box;
}
