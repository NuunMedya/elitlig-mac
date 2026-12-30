// Yayın grafikleri · ALTYAZI (paketli): solda logonun madalyası şeritten taşar; şerit, başlık
// etiketleri, ayraçlar ve saat her pakette ayrı kurulur.
import { drawContain, drawText, fitText, roundRect } from "./canvas";
import { drawMark, markOn, markOf, markWidth } from "./drawMark";
import { rotationPhase, tickerOffset, tickerRowLayout, wallClock } from "./ticker";
import { inkOn, skinOf } from "./themes";

/** Şerit ölçüleri: kenardan pay, alttan pay, yükseklik, madalya yarıçapı. */
const GEO = {
  klasik: { side: 40, bottom: 34, h: 60, r: 44 },
  cam: { side: 60, bottom: 36, h: 58, r: 46 }, blok: { side: 0, bottom: 0, h: 66, r: 48 }, cizgi: { side: 0, bottom: 0, h: 64, r: 44 }, arena: { side: 40, bottom: 34, h: 62, r: 44 },
  kesik: { side: 60, bottom: 38, h: 60, r: 48 }, neon: { side: 60, bottom: 38, h: 58, r: 46 }, tabela: { side: 0, bottom: 0, h: 72, r: 50 }, katman: { side: 40, bottom: 36, h: 60, r: 42 },
};
export const tickerGeo = (theme) => GEO[theme] || GEO.cam;
export const themedTickerLift = (theme) => { const g = tickerGeo(theme); return g.bottom + g.h + 28; };

/** "GOL KRALLIĞI" → "Gol krallığı". */
const sentence = (s) => { const t = String(s || "").toLocaleLowerCase("tr-TR"); return t.charAt(0).toLocaleUpperCase("tr-TR") + t.slice(1); };
const quad = (ctx, pts, fill) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } };
const soft = (ctx, fn) => { ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.4)"; ctx.shadowBlur = 20; ctx.shadowOffsetY = 5; fn(); ctx.restore(); };
const fontsOf = (S) => {
  if (S.key === "tabela") return { cat: S.D(30), tag: S.D(30), text: S.D(33), message: S.D(33) };
  if (S.key === "arena" || S.key === "katman") return { cat: S.D(26), tag: S.D(24), text: S.F(21, 600), message: S.F(21, 800) };
  if (S.key === "neon") return { cat: S.D(20), tag: S.D(20), text: S.D(20.5), message: S.D(20.5) };
  if (S.key === "kesik") return { cat: S.D(25), tag: S.F(19, 700), text: S.F(20.5, 500), message: S.F(20.5, 700) };
  return { cat: S.F(17, 700), tag: S.F(19, 700), text: S.F(21, S.key === "blok" ? 600 : 500), message: S.F(21, 700) };
};

/** Başlık etiketi. */
function cat(ctx, S, text, x, w, h, font) {
  const cy = h / 2 + 1; const t = sentence(text); const mid = x + w / 2; const ink = inkOn(S.accent);
  switch (S.key) {
    case "kesik": quad(ctx, [[x, cy], [x + 13, cy - 18], [x + w - 13, cy - 18], [x + w, cy], [x + w - 13, cy + 18], [x + 13, cy + 18]], S.accent); drawText(ctx, t, mid, cy, { font, color: "#1a1407", align: "center" }); return;
    case "neon": quad(ctx, [[x + 9, cy - 17], [x + w, cy - 17], [x + w - 9, cy + 17], [x, cy + 17]]); ctx.fillStyle = "rgba(255,255,255,0.06)"; ctx.fill(); ctx.strokeStyle = S.accent; ctx.lineWidth = 2; ctx.stroke(); drawText(ctx, t, mid, cy + 1, { font, color: S.accent, align: "center" }); return;
    case "blok": ctx.fillStyle = "#101218"; ctx.fillRect(x, 0, w, h); drawText(ctx, t, mid, cy, { font, color: "#fff", align: "center" }); return;
    case "arena": quad(ctx, [[x + 12, 0], [x + w + 6, 0], [x + w - 6, h], [x, h]], S.strong); drawText(ctx, t, mid + 2, cy, { font, color: inkOn(S.strong), align: "center" }); return;
    case "tabela": drawText(ctx, t, x + 8, cy + 2, { font, color: S.digit }); return;
    case "cam": roundRect(ctx, x, cy - 18, w, 36, 18); ctx.fillStyle = "#fff"; ctx.fill(); drawText(ctx, t, mid, cy, { font, color: S.deep, align: "center" }); return;
    case "cizgi": drawText(ctx, t, x + 4, cy - 2, { font, color: S.accent }); ctx.fillStyle = S.accent; ctx.fillRect(x + 4, cy + 14, w - 16, 3); return;
    case "katman": quad(ctx, [[x, 8], [x + w, 8], [x + w - 12, h / 2], [x + w, h - 8], [x, h - 8]], "#fff"); drawText(ctx, t, mid - 4, cy, { font, color: "#101218", align: "center" }); return;
    default: roundRect(ctx, x, cy - 17, w, 34, 4); ctx.fillStyle = S.accent; ctx.fill(); drawText(ctx, t, mid, cy, { font, color: ink, align: "center" });
  }
}
/** Haberler arasındaki ayraç. */
function divider(ctx, S, x, cy, h) {
  if (S.key === "arena") { quad(ctx, [[x + 5, 12], [x + 9, 12], [x - 1, h - 12], [x - 5, h - 12]], S.line); return; }
  if (S.key === "kesik" || S.key === "neon") { ctx.save(); ctx.translate(x, cy); ctx.rotate(Math.PI / 4); ctx.fillStyle = S.accent; ctx.fillRect(-4, -4, 8, 8); ctx.restore(); return; }
  if (S.key === "tabela" || S.key === "cam") { ctx.beginPath(); ctx.arc(x, cy, 4, 0, Math.PI * 2); ctx.fillStyle = S.key === "cam" ? "rgba(255,255,255,0.5)" : S.digit; ctx.fill(); return; }
  ctx.fillStyle = S.key === "blok" ? S.strong : S.line; ctx.fillRect(x - (S.key === "blok" ? 4 : 1), cy - (S.key === "blok" ? 4 : 11), S.key === "blok" ? 8 : 2, S.key === "blok" ? 8 : 22);
}
function rowOf(ctx, S, row, h, fonts, from, to) {
  const cy = h / 2 + 1; const text = S.key === "tabela" ? "#ffd9a0" : S.text;
  for (const it of row.items) {
    if (it.x + it.w + 40 < from || it.x > to) continue;
    const b = it.block;
    if (b.type === "cat") { cat(ctx, S, b.label, it.x, it.w - 10, h, fonts.cat); continue; }
    let x = it.x;
    if (b.tag) { drawText(ctx, b.tag, x, cy + 1, { font: fonts.tag, color: S.key === "blok" && !S.dark ? S.strong : S.key === "tabela" ? S.digit : S.sub }); x += it.tagW - 4; }
    drawText(ctx, b.text.replaceAll(" · ", ", "), x, cy + (S.key === "tabela" ? 2 : 0), { font: b.type === "message" ? fonts.message : fonts.text, color: text });
    divider(ctx, S, it.x + it.w + 20, cy, h);
  }
}

/** Şerit gövdesi. */
function body(ctx, E, S, x, y, w, h) {
  const g = (y0, y1, a, b) => { const q = ctx.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
  switch (S.key) {
    case "kesik": { const p = () => quad(ctx, [[x, y], [x + w - 22, y], [x + w, y + h / 2], [x + w - 22, y + h], [x, y + h]]); soft(ctx, () => { p(); ctx.fillStyle = g(y, y + h, "#33270c", S.deep); ctx.fill(); }); ctx.fillStyle = S.accent; ctx.fillRect(x, y, w - 22, 2.5); ctx.fillRect(x, y + h - 2.5, w - 22, 2.5); return; }
    case "neon": { const p = () => quad(ctx, [[x, y], [x + w - 18, y], [x + w, y + 18], [x + w, y + h], [x, y + h]]); ctx.save(); ctx.shadowColor = S.accent; ctx.shadowBlur = 18; p(); ctx.fillStyle = "rgba(8,5,20,0.94)"; ctx.fill(); ctx.restore(); p(); const q = ctx.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, S.home); q.addColorStop(1, S.away); ctx.strokeStyle = q; ctx.lineWidth = 2.5; ctx.stroke(); return; }
    case "blok": ctx.fillStyle = S.body; ctx.fillRect(x, y, w, h); ctx.fillStyle = S.strong; ctx.fillRect(x, y - 5, w, 5); return;
    case "arena": soft(ctx, () => quad(ctx, [[x + 14, y], [x + w + 8, y], [x + w - 8, y + h], [x, y + h]], S.deep)); return;
    case "tabela": { ctx.fillStyle = "#0b0603"; ctx.fillRect(x, y, w, h); ctx.fillStyle = "rgba(255,190,110,0.09)"; for (let yy = y + 13; yy < y + h - 8; yy += 9) for (let xx = x + 4; xx < x + w; xx += 9) ctx.fillRect(xx, yy, 3.5, 3.5); const step = Math.floor(E.now / 380) % 2; for (let i = 0; i < 97; i += 1) { ctx.fillStyle = i % 2 === step ? "#ffe3a3" : "rgba(255,170,80,0.4)"; ctx.beginPath(); ctx.arc(x + i * 20, y, 4.5, 0, Math.PI * 2); ctx.fill(); } return; }
    case "cam": soft(ctx, () => { roundRect(ctx, x, y, w, h, h / 2); ctx.fillStyle = S.body; ctx.fill(); }); ctx.save(); roundRect(ctx, x, y, w, h, h / 2); ctx.clip(); ctx.fillStyle = "rgba(255,255,255,0.09)"; ctx.fillRect(x, y, w, h * 0.42); ctx.restore(); roundRect(ctx, x, y, w, h, h / 2); ctx.strokeStyle = S.border; ctx.lineWidth = 1.5; ctx.stroke(); return;
    case "cizgi": ctx.fillStyle = g(y - 40, y + h, "rgba(6,6,10,0)", "rgba(6,6,10,0.92)"); ctx.fillRect(x, y - 40, w, h + 40); ctx.fillStyle = g(y, y + h, "rgba(6,6,10,0.4)", "rgba(6,6,10,0.4)"); ctx.fillRect(x, y, w, h); return;
    case "klasik": { const q = ctx.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, S.strong); q.addColorStop(0.22, S.deep); q.addColorStop(0.8, S.deep); q.addColorStop(1, S.strong); soft(ctx, () => { roundRect(ctx, x, y, w, h, 14); ctx.fillStyle = q; ctx.fill(); }); const l = ctx.createLinearGradient(x, 0, x + w, 0); l.addColorStop(0, S.home); l.addColorStop(1, S.away); ctx.fillStyle = l; ctx.fillRect(x + 14, y + h - 3, w - 28, 3); return; }
    default: soft(ctx, () => { roundRect(ctx, x + 14, y + 10, w - 14, h, 12); ctx.fillStyle = S.home; ctx.fill(); }); roundRect(ctx, x, y, w - 14, h, 12); ctx.fillStyle = S.deep; ctx.fill();
  }
}

export function drawThemedTicker(ctx, E, snap, theme) {
  const S = skinOf(theme, E.B);
  const st = snap.subtitle;
  const G = tickerGeo(theme);
  const { h, side, r } = G;
  const x = side; const y = E.H - G.bottom - h; const w = E.W - side * 2; const cy = y + h / 2 + 1;
  const phase = rotationPhase({ mode: st.mode, rotate: st.rotate, hasSponsor: Boolean(st.sponsor), everyMin: st.everyMin, seconds: st.seconds, now: E.now, epoch: st.rotateEpoch || st.epoch });
  const sponsor = phase.onSponsor ? st.sponsor : null;
  if (sponsor?.lowerThird) { const img = E.img(sponsor.lowerThird); if (img && drawContain(ctx, img, 0, E.H - 184, E.W, 160)) return; }
  ctx.save();
  body(ctx, E, S, x, y, w, h);
  // Sol: logo; logo kapalıysa marka adı
  const mark = markOn(E); const bf = S.D(S.key === "cam" || S.key === "neon" ? 23 : 32);
  const mw = r * markWidth(markOf(S.key));
  const inset = side ? 6 : 36;
  const leftW = mark ? inset + mw + 18 : 34 + E.M(E.B.brandName, bf) + 26;
  if (!mark) { drawText(ctx, E.B.brandName, x + 34, cy, { font: bf, color: S.key === "tabela" ? S.digit : S.text }); ctx.fillStyle = S.accent; ctx.fillRect(x + leftW - 10, y + 14, 3, h - 28); }
  // Sağ: lig ve saat
  const wc = wallClock(E.now);
  const kf = S.D(S.key === "cam" || S.key === "neon" ? 26 : 36);
  const lf = S.F(16, 600);
  const time = st.showClock ? `${wc.hh}:${wc.mm}` : "";
  const league = st.showLeague && st.leagueText ? fitText(st.leagueText.replace(" · ", ", "), 260, lf, E.M) : "";
  const kw = E.M("00:00", kf);
  const end = side ? 30 : 40;
  const sideW = (time ? kw + 34 : 0) + (league ? E.M(league, lf) + 26 : 0) + (time || league ? end : 12);
  let rx = x + w - end - (S.key === "katman" ? 14 : 0);
  if (time) {
    const kx = rx - kw - 18;
    if (S.key === "blok") { ctx.fillStyle = S.strong; ctx.fillRect(kx - 6, y, x + w - kx + 6, h); }
    if (S.key === "arena") quad(ctx, [[kx + 6, y], [x + w + 8, y], [x + w - 8, y + h], [kx - 8, y + h]], "#fff");
    if (S.key === "kesik") quad(ctx, [[kx, y + 2], [x + w - 22, y + 2], [x + w - 2, y + h / 2], [x + w - 22, y + h - 2], [kx, y + h - 2], [kx + 14, y + h / 2]], S.accent);
    if (S.key === "katman") { roundRect(ctx, kx - 2, y + 7, kw + 30, h - 14, 8); ctx.fillStyle = "#fff"; ctx.fill(); }
    drawText(ctx, time, rx, cy + 1, { font: kf, color: S.key === "blok" ? inkOn(S.strong) : S.key === "arena" || S.key === "katman" ? "#101218" : S.key === "kesik" ? "#1a1407" : S.key === "tabela" ? S.digit : S.text, align: "right" }); rx = kx - 18;
  }
  if (league) drawText(ctx, league, rx, cy, { font: lf, color: S.sub, align: "right" });
  // Orta: kayan içerik
  const x0 = x + leftW - (mark && S.key === "arena" ? 12 : 0); const cw = x + w - sideW - x0 - (S.key === "katman" ? 14 : 0);
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y - 2, cw, h + 4); ctx.clip();
  if (sponsor) {
    const nf = S.D(30); const nw = E.M(sponsor.name, nf);
    let sx = x0 + Math.max(20, (cw - 170 - nw) / 2);
    roundRect(ctx, sx, y + 8, 150, h - 16, 4); ctx.fillStyle = "#fff"; ctx.fill();
    drawContain(ctx, E.img(sponsor.logo), sx + 12, y + 13, 126, h - 26); sx += 170;
    drawText(ctx, sponsor.name, sx, cy, { font: nf, color: S.text });
  } else if (st.blocks.length) {
    const fonts = fontsOf(S);
    const row = tickerRowLayout(st.blocks.map((b) => (b.type === "cat" ? { ...b, label: sentence(b.label) } : b)), E.M, fonts);
    const copyW = Math.max(row.width, cw);
    const off = tickerOffset({ copyWidth: copyW, speed: st.speed, now: E.now, epoch: st.epoch });
    for (let i = 0; i < 2; i += 1) {
      const dx = x0 - off + i * copyW;
      if (dx > x0 + cw || dx + copyW < x0) continue;
      ctx.save(); ctx.translate(dx, y); rowOf(ctx, S, row, h, fonts, x0 - dx, x0 - dx + cw); ctx.restore();
    }
  }
  ctx.restore();
  if (mark) drawMark(ctx, E, S, x + inset + mw / 2, S.key === "blok" ? y + h - r : y + h / 2 - (side ? 4 : 12), r);
  ctx.restore();
}
