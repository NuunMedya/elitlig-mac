// Not Defteri çizimleri: tablette kalemle çizilen sayfaların salt okunur gösterimi.
//
// Veri biçimi mobil uygulamanınkiyle aynıdır: { w: 1000, h, bg, s: [vuruş] };
// vuruş { t, c, w, d }: t = p kalem · m fosforlu · l çizgi · a ok · r dikdörtgen · o elips,
// d = önceki noktaya göre fark dizisi (x*10, y*10, kalemde ayrıca basınç*100).
// Aynı dosya web panelinde (elitlig-client src/pages/management/tools/notes/drawingCore.js) de kullanılır.

const PAPER = "#ffffff";
const LINE = "#d9dcea";
const FIRST_H = 1400;
const TYPES = ["p", "m", "l", "a", "r", "o"];

export function unpackStroke(raw) {
  if (!raw || !TYPES.includes(raw.t) || !Array.isArray(raw.d)) return null;
  const step = raw.t === "p" ? 3 : 2;
  const acc = [0, 0, 0];
  const pts = [];
  for (let i = 0; i + step <= raw.d.length; i += step) {
    for (let k = 0; k < step; k += 1) acc[k] += Number(raw.d[i + k]) || 0;
    pts.push({ x: acc[0] / 10, y: acc[1] / 10, p: step === 3 ? acc[2] / 100 : 0.5 });
  }
  if (!pts.length) return null;
  return { t: raw.t, c: /^#[0-9a-f]{6}$/i.test(raw.c) ? raw.c : "#1b1b2f", w: Math.min(80, Math.max(0.5, Number(raw.w) || 4)), pts };
}

/** Sunucudan gelen metni okur; bozuksa null. */
export function parseDrawing(data) {
  try {
    const doc = typeof data === "string" ? JSON.parse(data) : data;
    if (!(Number(doc?.w) > 0) || !(Number(doc?.h) > 0) || !Array.isArray(doc.s)) return null;
    return { w: Number(doc.w), h: Math.min(20000, Number(doc.h)), bg: ["lines", "grid", "dots", "pitch"].includes(doc.bg) ? doc.bg : "plain", strokes: doc.s.map(unpackStroke).filter(Boolean) };
  } catch { return null; }
}

const radius = (s, p) => (s.w * (0.35 + 1.1 * p)) / 2;

function paintStroke(ctx, s) {
  const { pts } = s;
  const a = pts[0];
  const b = pts[pts.length - 1];
  ctx.strokeStyle = s.c;
  ctx.fillStyle = s.c;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (s.t === "p") {
    // Basınca göre değişen kalınlık: her parça kendi kalınlığıyla çizilir.
    ctx.beginPath();
    ctx.arc(a.x, a.y, radius(s, a.p), 0, Math.PI * 2);
    ctx.fill();
    for (let i = 1; i < pts.length; i += 1) {
      ctx.lineWidth = radius(s, pts[i - 1].p) + radius(s, pts[i].p);
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
    return;
  }
  ctx.lineWidth = s.w;
  ctx.globalAlpha = s.t === "m" ? 0.35 : 1;
  ctx.beginPath();
  if (s.t === "m") {
    ctx.moveTo(a.x, a.y);
    if (pts.length === 1) ctx.lineTo(a.x + 0.1, a.y);
    for (let i = 1; i < pts.length; i += 1) ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, (pts[i - 1].x + pts[i].x) / 2, (pts[i - 1].y + pts[i].y) / 2);
    ctx.lineTo(b.x, b.y);
  } else if (s.t === "l" || s.t === "a") {
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    if (s.t === "a") {
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const head = Math.max(16, s.w * 4);
      ctx.moveTo(b.x - head * Math.cos(angle - 0.5), b.y - head * Math.sin(angle - 0.5));
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x - head * Math.cos(angle + 0.5), b.y - head * Math.sin(angle + 0.5));
    }
  } else if (s.t === "r") ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  else ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function paintPitch(ctx, w, h) {
  const m = 40;
  const ph = Math.min(h, FIRST_H) - m * 2;
  const mid = m + ph / 2;
  ctx.fillStyle = "#e9f6ec";
  ctx.fillRect(0, 0, w, Math.min(h, FIRST_H));
  ctx.strokeStyle = "#7dbb8d";
  ctx.lineWidth = 4;
  ctx.strokeRect(m, m, w - m * 2, ph);
  ctx.beginPath();
  ctx.moveTo(m, mid);
  ctx.lineTo(w - m, mid);
  ctx.moveTo(w / 2 + 110, mid);
  ctx.arc(w / 2, mid, 110, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(w / 2 - 230, m, 460, 190);
  ctx.strokeRect(w / 2 - 230, m + ph - 190, 460, 190);
  ctx.strokeRect(w / 2 - 90, m - 22, 180, 22);
  ctx.strokeRect(w / 2 - 90, m + ph, 180, 22);
}

function paintPaper(ctx, doc) {
  const { w, h, bg } = doc;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  if (bg === "pitch") paintPitch(ctx, w, h);
  if (!["lines", "grid", "dots"].includes(bg)) return;
  const step = bg === "lines" ? 48 : 40;
  ctx.strokeStyle = LINE;
  ctx.fillStyle = "#c3c8dd";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let y = step; y < h; y += step) {
    if (bg === "dots") for (let x = step; x < w; x += step) ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    else { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  }
  if (bg === "grid") for (let x = step; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  ctx.stroke();
}

/** Çizimi tuvale basar; genişlik piksel cinsinden (tarayıcı tuval sınırı gözetilir). */
export function paintDrawing(canvas, doc, width = 1400) {
  const scale = Math.min(width / doc.w, 12000 / doc.h);
  canvas.width = Math.round(doc.w * scale);
  canvas.height = Math.round(doc.h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  paintPaper(ctx, doc);
  doc.strokes.forEach((s) => paintStroke(ctx, s));
}
