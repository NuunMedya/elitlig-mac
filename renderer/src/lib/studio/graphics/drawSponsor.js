// Yayın grafikleri · SPONSOR YAYINI: webden yüklenen görsel / video, seçilen biçimde.
//
//   snapshot.sponsorMedia = { id, format, type, url, src, since, until, sound, scale }
//   format: lower_third (1920×216, altta) | fullscreen (tüm ekran) | card (sağ altta)
//   scale: boyut (1 = önerilen; rejide yayından önce ya da yayındayken değişir)
//   src: çizilecek görselin anahtarı (video ise kareler bu anahtarla gelir; sponsorPlayer.js)
import { drawCover, imgReady, roundRect } from "./canvas";
import { airing, easeOut } from "./themes";

export const SPONSOR_LOWER_H = 216;
export const sponsorVisible = (m, now) => Boolean(m?.src && now >= (m.since || 0) && (!m.until || now < m.until));

const dims = (img) => [img.naturalWidth || img.videoWidth || img.width || 1, img.naturalHeight || img.videoHeight || img.height || 1];
/** Bu biçimde izin verilen en küçük / en büyük boyut (yüzde). */
export function sponsorScaleRange(format, iw = 0, ih = 0, W = 1920) {
  if (format === "fullscreen") return [40, 150];
  if (format === "card") return [50, 180];
  // Alt bant ekran genişliğini aşamaz: geniş görselde büyütme payı yoktur.
  return [40, iw && ih ? Math.min(200, Math.max(100, Math.floor(((W / iw) * ih * 100) / SPONSOR_LOWER_H))) : 200];
}
const scaleOf = (m) => { const v = Number(m?.scale) || 1; const [lo, hi] = sponsorScaleRange(m?.format); return Math.min(hi / 100, Math.max(lo / 100, v)); };

/** İçeriğin kutusu: oran korunur (saf). band: alt bandın kapladığı yükseklik. */
export function sponsorBox(m, iw, ih, W, H, lift = 0) {
  const s = scaleOf(m);
  if (m.format === "fullscreen") {
    const k = Math.min(W / iw, H / ih) * s;
    return { x: (W - iw * k) / 2, y: (H - ih * k) / 2, w: iw * k, h: ih * k, s };
  }
  if (m.format === "card") {
    const k = Math.min(420 / iw, 400 / ih) * s;
    const w = Math.round(iw * k), h = Math.round(ih * k);
    return { x: W - 60 - w, y: H - 60 - lift - h, w, h, s };
  }
  const k = Math.min((W * Math.min(1, s)) / iw, (SPONSOR_LOWER_H * s) / ih);
  const h = ih * k;
  const band = s <= 1 ? SPONSOR_LOWER_H * s : Math.max(SPONSOR_LOWER_H, h);
  return { x: (W - iw * k) / 2, y: H - band + (band - h) / 2, w: iw * k, h, band, s };
}
/** Alt bandın yüksekliği: diğer alt grafikler bu kadar yukarı çıkar. */
export const sponsorBand = (m, img) => { const [iw, ih] = dims(img); return Math.round(sponsorBox({ ...m, format: "lower_third" }, iw, ih, 1920, 1080).band); };
/** Küçültülmüş tam ekran içerik üst ve alt grafiklere değiyor mu (değiyorsa onlar gizlenir). */
export const sponsorHides = (m) => m?.format === "fullscreen" && scaleOf(m) > 0.75;

/** Çizer; dönüş: içerik hazır mı. */
export function drawSponsorMedia(ctx, E, m, { lift = 0 } = {}) {
  const img = E.img(m.src);
  if (!imgReady(img)) return false;
  const a = easeOut(airing(E.now, m.since, m.until, 500));
  if (a <= 0) return true;
  const { W, H } = E;
  const [iw, ih] = dims(img);
  const b = sponsorBox(m, iw, ih, W, H, lift);
  ctx.save();
  if (m.format === "fullscreen") {
    ctx.globalAlpha *= a;
    // Küçültülünce arkada yayın görünür; tam boyda boşluklar siyahtır.
    if (b.s >= 1) { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); }
    ctx.drawImage(img, b.x, b.y, b.w, b.h);
  } else if (m.format === "card") {
    ctx.globalAlpha *= a;
    ctx.translate((1 - a) * 80, 0);
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 28; ctx.shadowOffsetY = 10;
    roundRect(ctx, b.x, b.y, b.w, b.h, 14); ctx.fillStyle = "#fff"; ctx.fill(); ctx.restore();
    ctx.save(); roundRect(ctx, b.x, b.y, b.w, b.h, 14); ctx.clip(); drawCover(ctx, img, b.x, b.y, b.w, b.h, { top: false }); ctx.restore();
  } else {
    ctx.translate(0, (1 - a) * b.band);
    ctx.drawImage(img, b.x, b.y, b.w, b.h);
  }
  ctx.restore();
  return true;
}
