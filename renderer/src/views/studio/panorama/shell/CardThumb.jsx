// İçerik kartının küçük örneği: yayındaki çizimin aynısı (tema zemini + drawPanorama), yalnız kart bölgesi.
import React, { memo, useEffect, useMemo, useRef } from "react";
import { preloadImages } from "../../../../lib/studio/graphics";
import { buildPanoramaSnapshot, normalizeAngle, panoramaImageUrls } from "../../../../lib/studio/panorama/model";
import { drawPanorama } from "../../../../lib/studio/panorama/draw";
import { backgroundCanvas, demoLogo } from "../regi/themePreview";

const ANGLE = normalizeAngle({ id: "ornek", layout: "content", slots: [] });
const BOX = { x: 0.03, y: 0.05, w: 0.94, h: 0.9 };
const TIMES = [0, 300, 1000, 2600];

function CardThumb({ card, brand, tokens, data, ex, scope, width = 150 }) {
  const ref = useRef(null);
  const snap = useMemo(() => {
    const s = buildPanoramaSnapshot({ brand, angles: [ANGLE], sources: [], card, cardSince: 1, data, ticker: { on: false }, title: " ", logoUrl: demoLogo, scope, web: ex.web, weather: ex.weather, cities: ex.cities });
    const b = { ...s.panorama.boxes.ornek, card: BOX, header: false, ticker: false, slots: [], full: false };
    return { panorama: { ...s.panorama, boxes: { ornek: b } } };
  }, [card, brand, data, scope, ex.version, ex.web, ex.weather, ex.cities]);
  useEffect(() => {
    const c = ref.current;
    if (!c) return undefined;
    preloadImages(panoramaImageUrls(snap.panorama));
    const k = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(width * k); c.height = Math.round(((width * 9) / 16) * k);
    const ctx = c.getContext("2d");
    const paint = () => {
      try {
        ctx.drawImage(backgroundCanvas(tokens, 480, 270, `ornek|${brand.id}|${brand.savedAt || 0}`), 0, 0, c.width, c.height);
        drawPanorama(ctx, { width: c.width, height: c.height, now: Date.now(), sceneId: "ornek" }, snap);
      } catch { /* örnek çizilemezse zemin kalır */ }
    };
    // Logo ve yazı tipi geç gelebilir: birkaç kez yenilenir, sonra durur.
    const ts = TIMES.map((ms) => setTimeout(paint, ms));
    return () => ts.forEach(clearTimeout);
  }, [snap, width, tokens, brand.id, brand.savedAt]);
  return <canvas ref={ref} className="air-thumb" style={{ aspectRatio: "16 / 9" }} aria-hidden="true" />;
}
export default memo(CardThumb);
