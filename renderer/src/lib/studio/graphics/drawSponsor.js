// Yayın grafikleri · SPONSOR YAYINI: webden yüklenen görsel / video, seçilen biçimde.
//
//   snapshot.sponsorMedia = { id, format, type, url, src, since, until, sound }
//   format: lower_third (1920×216, altta) | fullscreen (tüm ekran) | card (sağ altta)
//   src: çizilecek görselin anahtarı (video ise kareler bu anahtarla gelir; sponsorPlayer.js)
import { drawContain, drawCover, imgReady, roundRect } from "./canvas";
import { airing, easeOut } from "./themes";

export const SPONSOR_LOWER_H = 216;
export const sponsorVisible = (m, now) => Boolean(m?.src && now >= (m.since || 0) && (!m.until || now < m.until));

/** Kart kutusu: içerik oranına göre en çok 400×400 (saf). */
export function sponsorCardBox(iw, ih, W, H, lift = 0) {
  const k = Math.min(420 / (iw || 1), 400 / (ih || 1));
  const w = Math.round((iw || 1) * k);
  const h = Math.round((ih || 1) * k);
  return { x: W - 60 - w, y: H - 60 - lift - h, w, h };
}

/** Çizer; dönüş: içerik hazır mı. */
export function drawSponsorMedia(ctx, E, m, { lift = 0 } = {}) {
  const img = E.img(m.src);
  if (!imgReady(img)) return false;
  const a = easeOut(airing(E.now, m.since, m.until, 500));
  if (a <= 0) return true;
  const { W, H } = E;
  ctx.save();
  if (m.format === "fullscreen") {
    ctx.globalAlpha *= a;
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    drawContain(ctx, img, 0, 0, W, H);
  } else if (m.format === "card") {
    const b = sponsorCardBox(img.naturalWidth || img.videoWidth || img.width, img.naturalHeight || img.videoHeight || img.height, W, H, lift);
    ctx.globalAlpha *= a;
    ctx.translate((1 - a) * 80, 0);
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 28; ctx.shadowOffsetY = 10;
    roundRect(ctx, b.x, b.y, b.w, b.h, 14); ctx.fillStyle = "#fff"; ctx.fill(); ctx.restore();
    ctx.save(); roundRect(ctx, b.x, b.y, b.w, b.h, 14); ctx.clip(); drawCover(ctx, img, b.x, b.y, b.w, b.h, { top: false }); ctx.restore();
  } else {
    ctx.translate(0, (1 - a) * SPONSOR_LOWER_H);
    drawContain(ctx, img, 0, H - SPONSOR_LOWER_H, W, SPONSOR_LOWER_H);
  }
  ctx.restore();
  return true;
}
