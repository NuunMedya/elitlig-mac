// Yayın Stüdyosu — OYUNCU TAKİBİ vurguları (tuval çizimi; yayın çıktısına gider).
//
//   ok       başın üstünde aşağı bakan ok + isim etiketi (kadrodan)
//   spot     spot ışığı: çevre karartılır, oyuncu yumuşak kenarlı daire içinde aydınlık
//   huzme    ışık sütunu: yukarıdan ayağa inen hüzme, zeminde ışık lekesi
//   radar    zemin halkası: ayak altında perspektifli, dönen parçalı halka (bacakların önünden geçmez)
//   cerceve  odak çerçevesi: köşe işaretleri oyuncuya kilitlenir, altında ince isim levhası
// p: { x, y } tuval pikseli (gövde merkezi) · h: oyuncu boyu (piksel) · clip: pencere
// dikdörtgeni (yan yana tekrarda çizim pencere dışına taşmaz) · intro: 0…1 (donmada beliriş).
import { DEFAULT_STYLE, TRACK_COLORS, trackStyleOf } from "./playerTrack";

const FONT = "\"Archivo\", -apple-system, \"Helvetica Neue\", sans-serif";

function rgba(hex, a) {
  const h = String(hex || "#ffffff").replace("#", "");
  const x = h.length === 3 ? [...h].map((c) => c + c).join("") : h.padEnd(6, "f");
  const n = parseInt(x.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Işık sütunu: üstten ayağa inen, kenarları yumuşak hüzme. */
function drawBeam(ctx, p, h, color, { ease, pulse, top }) {
  const fy = p.y + h * 0.5;
  const rx = h * 0.46;
  const ry = rx * 0.27;
  const y0 = Math.max(top, fy - h * 3.4);
  const topW = rx * 0.34;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  // İki katman: geniş renkli hüzme, içinde dar beyaz çekirdek.
  for (const [w, c, a] of [[1, color, 0.3], [0.5, "#ffffff", 0.16]]) { // sabit-renk
    const g = ctx.createLinearGradient(0, y0, 0, fy);
    g.addColorStop(0, rgba(c, 0));
    g.addColorStop(0.45, rgba(c, a * 0.45 * ease));
    g.addColorStop(1, rgba(c, a * ease * (0.88 + 0.12 * pulse)));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(p.x - topW * w, y0);
    ctx.lineTo(p.x - rx * w, fy);
    ctx.ellipse(p.x, fy, rx * w, ry * w, 0, Math.PI, 0, true);
    ctx.lineTo(p.x + topW * w, y0);
    ctx.closePath();
    ctx.fill();
  }
  // Zemindeki ışık lekesi.
  ctx.translate(p.x, fy);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * 1.35);
  g.addColorStop(0, rgba("#ffffff", 0.34 * ease)); // sabit-renk
  g.addColorStop(0.5, rgba(color, 0.4 * ease));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, rx * 1.35, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = rgba(color, 0.95 * ease);
  ctx.lineWidth = Math.max(1.5, h * 0.018);
  ctx.beginPath(); ctx.ellipse(p.x, fy, rx, ry, 0, 0.08 * Math.PI, 0.92 * Math.PI); ctx.stroke();
}

/** Zemin halkası: perspektifli iki halka. Arka yay bacakların önünden geçmesin diye ortada açık kalır. */
function drawRadar(ctx, p, h, color, { ease, now }) {
  const fy = p.y + h * 0.49;
  const R = h * 0.56 * (0.55 + 0.45 * ease);
  const sq = 0.3;
  const seg = (r, a0, a1, w, c) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.ellipse(p.x, fy, r, r * sq, 0, a0, a1); ctx.stroke();
  };
  // Açı arka ortaya (bacaklar) düşüyorsa çizme.
  const behind = (a) => { const s = Math.sin(a); return s < 0 && Math.abs(Math.cos(a)) < 0.36; };
  ctx.save();
  ctx.translate(p.x, fy); ctx.scale(1, sq);
  const g = ctx.createRadialGradient(0, 0, R * 0.35, 0, 0, R);
  g.addColorStop(0, rgba(color, 0));
  g.addColorStop(1, rgba(color, 0.34 * ease));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.lineCap = "butt";
  ctx.shadowColor = "rgba(0,0,0,0.55)"; // sabit-renk
  ctx.shadowBlur = h * 0.03;
  const w = Math.max(2, h * 0.034);
  // Dış halka: ön yarım kesintisiz, arka yarım iki kanat.
  seg(R, -0.12, Math.PI + 0.12, w, rgba(color, ease));
  seg(R, Math.PI + 0.12, Math.PI + 1.2, w * 0.7, rgba(color, 0.7 * ease));
  seg(R, -1.2, -0.12, w * 0.7, rgba(color, 0.7 * ease));
  ctx.shadowBlur = 0;
  // İç halka: yavaş dönen 24 çentik, beyaz tarama ışığı döner.
  const spin = now / 2600;
  const n = 24;
  const sweep = (now / 1500) % (Math.PI * 2);
  for (let i = 0; i < n; i += 1) {
    const a = spin + (i / n) * Math.PI * 2;
    if (behind(a)) continue;
    const d = ((sweep - a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const hot = Math.max(0, 1 - d / 1.6);
    seg(R * 0.82, a, a + (Math.PI * 2 / n) * 0.55, w * 0.62, hot > 0.02 ? rgba("#ffffff", (0.35 + 0.65 * hot) * ease) : rgba(color, 0.55 * ease)); // sabit-renk
  }
}

/** Odak çerçevesi: dıştan içeri kilitlenen köşeler, altında isim levhası. */
function drawLock(ctx, p, h, color, { ease, k, now, label, clip }) {
  const g = 1 + 0.55 * (1 - ease) + 0.012 * Math.sin(now / 420);
  const bw = h * 0.74 * g;
  const bh = h * 1.2 * g;
  const L = h * 0.2;
  const x0 = p.x - bw / 2;
  const x1 = p.x + bw / 2;
  const y0 = p.y - bh / 2;
  const y1 = p.y + bh / 2;
  ctx.shadowColor = "rgba(0,0,0,0.6)"; // sabit-renk
  ctx.shadowBlur = h * 0.04;
  ctx.lineCap = "square";
  ctx.lineJoin = "miter";
  ctx.strokeStyle = rgba(color, ease);
  ctx.lineWidth = Math.max(2, h * 0.03);
  ctx.beginPath();
  for (const [x, y, dx, dy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]]) {
    ctx.moveTo(x + dx * L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * L);
  }
  ctx.stroke();
  // Kilit anında bir kez parlayan ince çerçeve.
  if (k < 1) {
    ctx.strokeStyle = rgba("#ffffff", 0.7 * (1 - k)); // sabit-renk
    ctx.lineWidth = Math.max(1, h * 0.012);
    ctx.strokeRect(x0, y0, bw, bh);
  }
  const text = String(label || "").trim().toLocaleUpperCase("tr-TR");
  if (!text) return;
  const fs = Math.max(11, h * 0.16);
  ctx.font = `800 ${fs}px ${FONT}`;
  const w = ctx.measureText(text).width + fs * 1.4;
  const hh = fs * 1.6;
  const y = y1 + fs * 0.55;
  let x = p.x - w / 2;
  if (clip) x = Math.max(clip.x + 4, Math.min(clip.x + clip.w - w - 4, x));
  ctx.save();
  ctx.beginPath(); ctx.rect(p.x - (w / 2) * ease - w * 0.5, y, w * (0.5 + ease), hh); ctx.clip();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(10,10,14,0.86)"; // sabit-renk
  ctx.fillRect(x, y, w, hh);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(3, fs * 0.22), hh);
  ctx.fillStyle = "#ffffff"; // sabit-renk
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + w / 2 + fs * 0.1, y + hh * 0.54);
  ctx.restore();
}

/**
 * Vurguyu çiz. track: { style, color, label } · opts: { now, alpha, intro, clip, W, H }.
 */
export function drawTrackFx(ctx, track, p, h, { now = 0, alpha = 1, intro = 1, clip = null, W = 0, H = 0 } = {}) {
  if (!p || !(h > 0) || alpha <= 0.01) return;
  const color = track?.color || TRACK_COLORS[0];
  const style = trackStyleOf(track?.style || DEFAULT_STYLE);
  const pulse = 0.5 + 0.5 * Math.sin(now / 220);
  const k = Math.max(0, Math.min(1, intro));
  const ease = 1 - (1 - k) ** 3;
  ctx.save();
  if (clip) { ctx.beginPath(); ctx.rect(clip.x, clip.y, clip.w, clip.h); ctx.clip(); }
  ctx.globalAlpha *= alpha;
  const lw = Math.max(2, h * 0.035);
  if (style === "spot") {
    const r = h * (0.62 + 0.1 * (1 - ease));
    const box = clip || { x: 0, y: 0, w: W || ctx.canvas.width, h: H || ctx.canvas.height };
    const g = ctx.createRadialGradient(p.x, p.y, r * 0.75, p.x, p.y, r * 1.35);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${0.62 * ease})`);
    ctx.fillStyle = g;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    // ışık lekesi
    ctx.globalCompositeOperation = "lighter";
    const lg = ctx.createRadialGradient(p.x, p.y - h * 0.1, 0, p.x, p.y, r);
    lg.addColorStop(0, rgba(color, 0.16 * ease));
    lg.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = rgba(color, 0.55 * ease);
    ctx.lineWidth = lw * 0.6;
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.98, 0, Math.PI * 2); ctx.stroke();
  } else if (style === "ok") {
    const top = p.y - h * 0.62 - h * 0.08 * pulse;
    const aw = h * 0.22;
    const ah = h * 0.24;
    const y0 = top - ah * (0.3 + 0.7 * ease);
    ctx.shadowColor = "rgba(0,0,0,0.55)"; // sabit-renk
    ctx.shadowBlur = h * 0.06;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(p.x, top);
    ctx.lineTo(p.x - aw / 2, y0);
    ctx.lineTo(p.x - aw / 5, y0);
    ctx.lineTo(p.x - aw / 5, y0 - ah * 0.55);
    ctx.lineTo(p.x + aw / 5, y0 - ah * 0.55);
    ctx.lineTo(p.x + aw / 5, y0);
    ctx.lineTo(p.x + aw / 2, y0);
    ctx.closePath();
    ctx.fill();
    const label = String(track?.label || "").trim();
    if (label) {
      const fs = Math.max(11, h * 0.2);
      ctx.font = `800 ${fs}px ${FONT}`;
      const tw = ctx.measureText(label.toLocaleUpperCase("tr-TR")).width;
      const bw = tw + fs * 1.1;
      const bh = fs * 1.55;
      const by = y0 - ah * 0.55 - bh - fs * 0.25;
      let bx = p.x - bw / 2;
      if (clip) bx = Math.max(clip.x + 4, Math.min(clip.x + clip.w - bw - 4, bx));
      ctx.shadowBlur = h * 0.05;
      ctx.fillStyle = "rgba(10,10,14,0.82)"; // sabit-renk
      ctx.fillRect(bx, by, bw, bh);
      ctx.shadowBlur = 0;
      ctx.fillStyle = color;
      ctx.fillRect(bx, by + bh - Math.max(2, fs * 0.14), bw * ease, Math.max(2, fs * 0.14));
      ctx.fillStyle = "#ffffff"; // sabit-renk
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.fillText(label.toLocaleUpperCase("tr-TR"), bx + bw / 2, by + bh * 0.47);
    }
  } else if (style === "huzme") drawBeam(ctx, p, h, color, { ease, pulse, top: clip ? clip.y : 0 });
  else if (style === "cerceve") drawLock(ctx, p, h, color, { ease, k, now, label: track?.label, clip });
  else drawRadar(ctx, p, h, color, { ease, now });
  ctx.restore();
}

/** Düzenleme işaretleri (YALNIZ önizleme / operatör): anahtar kare noktaları. */
export function drawTrackKeys(ctx, pts, color) {
  ctx.save();
  for (const q of pts) {
    ctx.fillStyle = q.current ? (color || "#ffffff") : "rgba(255,255,255,0.55)"; // sabit-renk
    ctx.strokeStyle = "rgba(0,0,0,0.6)"; // sabit-renk
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(q.x, q.y, q.current ? 5 : 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
