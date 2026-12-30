// Yayın grafiğinin küçük, kırpılmış örneği: gerçek çizim (drawGraphics), yalnız ilgili bölge.
//   <AirThumb snapshot={snap} area={[x, y, w, h]} width={260} />   area: 1920×1080 sahne pikseli
import React, { useEffect, useRef } from "react";
import { drawGraphics, drawLedScore } from "../../../lib/studio/graphics";

const TIMES = [0, 250, 900, 2500];
export default function AirThumb({ snapshot, area, width = 260, plain = false, led = false }) {
  const ref = useRef(null);
  const [x, y, w, h] = area;
  useEffect(() => {
    const c = ref.current;
    if (!c || !snapshot) return undefined;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const k = (width / w) * dpr;
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    const ctx = c.getContext("2d");
    const paint = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      if (!plain) {
        const g = ctx.createLinearGradient(0, 0, c.width, c.height); g.addColorStop(0, "#39714a"); g.addColorStop(1, "#1d4630");
        ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
      }
      ctx.setTransform(k, 0, 0, k, -x * k, -y * k);
      try { if (!(led && drawLedScore(ctx, { width: 1920, height: 1080, now: Date.now() }, snapshot))) drawGraphics(ctx, { width: 1920, height: 1080, now: Date.now() }, snapshot); } catch { /* örnek çizilemezse boş kalır */ }
    };
    // Fotoğraf / yazı tipi geç gelebilir: birkaç kez yenilenir, sonra durur.
    const ts = TIMES.map((ms) => setTimeout(paint, ms));
    return () => ts.forEach(clearTimeout);
  }, [snapshot, x, y, w, h, width, plain, led]);
  return <canvas ref={ref} className="air-thumb" style={{ aspectRatio: `${w} / ${h}` }} aria-hidden="true" />;
}
