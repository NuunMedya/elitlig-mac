// Yayın Stüdyosu · PAKETLİ LOGO GEÇİŞLERİ: ekranı grafik paketinin biçimi (yıldız, kalkan, altıgen,
// bayrak, blok, eğik plaka…) örter, sahnesi ve logonun madalyası görünür; yeni görüntü aynı biçimin
// içinden açılır. "paket" o anki paketin biçimini kullanır, ötekiler sabit biçimlidir.
import { darken, easeInOut, stingerPalette } from "./stinger";
import { coverPath } from "./graphics/ledMoments";
import { backdrop } from "./graphics/drawLed";
import { drawMark } from "./graphics/drawMark";
import { imgReady } from "./graphics/canvas";
import { inkOn } from "./graphics/themes";

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const SKIN_OF = { yildiz: "klasik", perde: "kesik", tunel: "neon", blok: "blok", projektor: "arena", ampul: "tabela", mercek: "cam", saha: "cizgi", bayrak: "katman" };
export const isPackStinger = (kind) => kind === "paket" || kind in SKIN_OF;

/** Zaman çizelgesi: örtü 0,42'ye kadar kapanır, 0,58'den sonra açılır. */
export function packState(p) {
  const t = clamp01(Number(p) || 0);
  const lead = easeInOut(seg(t, 0, 0.42));
  const trail = easeInOut(seg(t, 0.58, 1));
  const pop = seg(t, 0.2, 0.46);
  return { t, lead, trail, cover: t <= 0 || t >= 1 ? 0 : Math.max(0, lead - trail), logo: { scale: pop <= 0 ? 0 : 1 + 2.2 * (pop - 1) ** 3 + 1.2 * (pop - 1) ** 2, alpha: clamp01(pop * 3) * (1 - seg(t, 0.62, 0.8)), out: easeInOut(seg(t, 0.58, 0.85)) }, switched: t >= 0.5, done: t >= 1 };
}

export function drawPackStinger(ctx, W, H, kind, p, logo, branding) {
  const st = packState(p);
  if (st.t <= 0 || st.t >= 1) return st;
  const key = kind === "paket" ? (Object.values(SKIN_OF).includes(branding?.skin) ? branding.skin : "klasik") : SKIN_OF[kind];
  const pal = stingerPalette(branding);
  const [primary, secondary, accent] = [pal.stops[1][1], pal.stops[2][1], pal.stops[3][1]];
  const deep = darken(primary, 0.72);
  const S = { key, strong: primary, deep, accent, home: secondary, away: accent, digit: accent, inset: "rgba(255,255,255,0.3)", markFill: key === "blok" ? ["#101218", "#101218"] : [primary, deep] };
  const B = { palette: { p900: deep }, logoUrl: "logo", logoScale: Math.min(1.2, pal.logoScale), light: false };
  const k = W / 1920; const h = H / k; const now = 4000 + st.t * 1800;
  const E = { k, W: 1920, H: h, now, B, img: () => logo };
  ctx.save(); ctx.scale(k, k);
  // Kapanışta biçim ortadan büyür; açılışta aynı biçimde bir delik büyür (parçalı biçimlerde küçülerek çekilir).
  const parts = key === "blok" || key === "tabela";
  const clipTo = (lead, trail) => {
    if (st.t < 0.5 || parts) { coverPath(ctx, key, 1920, h, st.t < 0.5 ? lead : 1 - trail); ctx.clip(); return; }
    coverPath(ctx, key, 1920, h, trail); ctx.rect(-4, -4, 1928, h + 8); ctx.clip("evenodd");
  };
  // Öndeki ince renk katları
  if (st.lead < 1 || st.trail > 0) {
    [[0.14, "#ffffff"], [0.08, accent]].forEach(([d, col]) => { ctx.save(); clipTo(clamp01(st.lead + d * st.lead), clamp01(st.trail - d * (1 - st.trail) * (st.trail > 0 ? 1 : 0))); ctx.fillStyle = col; ctx.fillRect(0, 0, 1920, h); ctx.restore(); });
  }
  ctx.save(); clipTo(st.lead, st.trail);
  backdrop(ctx, 1920, h, { S, B, bg: key === "blok" ? primary : deep }, now, secondary, accent, { plain: true });
  if (key === "katman") { ctx.fillStyle = "rgba(0,0,0,0.12)"; ctx.fillRect(0, 0, 1920, h); }
  ctx.restore();
  // Logo: büyüyerek gelir, izleyiciye doğru geçip gider
  if (st.logo.alpha > 0.01) {
    const s = Math.max(0.01, st.logo.scale) * (1 + st.logo.out * 1.1);
    ctx.globalAlpha *= st.logo.alpha; ctx.translate(960, h / 2); ctx.scale(s, s);
    if (imgReady(logo)) drawMark(ctx, E, S, 0, 0, h * 0.27, { shadow: false });
    else { ctx.fillStyle = key === "blok" ? inkOn(primary) : pal.text; ctx.font = `800 ${h * 0.16}px "Montserrat", "Inter", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(pal.name, 0, 0, 1700); ctx.textAlign = "left"; }
  }
  ctx.restore();
  return st;
}
