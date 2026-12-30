// @vitest-environment jsdom
// Sponsor yayını: yüklenirken kaldırılan video, geç gelen "playing" olayıyla yayına çıkamaz.
import React from "react";
import { act } from "react-dom/test-utils";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useSponsorAir } from "../src/views/studio/graphics/useSponsorAir";
import { drawSplitFrame } from "../src/views/studio/modes/splitSync";

const sponsors = [{ id: 1, name: "A", broadcastMedia: [{ id: "v", format: "card", type: "video", url: "https://cdn.example.com/a.mp4", durationSec: 20 }] }];
let S, root;
function Probe() { S = useSponsorAir({ matchId: 7, live: null, sponsors, toast: () => {} }); return null; }
beforeEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(React.createElement(Probe)));
});
afterEach(async () => { await act(async () => root.unmount()); vi.useRealTimers(); vi.restoreAllMocks(); });
const playing = () => act(async () => { S.videoRef.current.dispatchEvent(new Event("playing")); });

it("oynayınca yayına çıkar, süresi dolunca iner", async () => {
  await act(async () => S.show(S.items[0]));
  expect(S.loading).toBe(true);
  await playing();
  expect(S.media?.format).toBe("card");
  await act(async () => { vi.advanceTimersByTime(21_000); });
  expect(S.cur).toBe(null);
});
it("yüklenirken kaldırılınca geç gelen oynatma yayına çıkarmaz", async () => {
  await act(async () => S.show(S.items[0]));
  await act(async () => S.hide());
  await playing();
  expect(S.media).toBe(null);
  await act(async () => { vi.advanceTimersByTime(600); });
  expect(S.cur).toBe(null);
});
it("bölmeli tekrar: öğesi olmayan (boş) pencereye görüntü çizilmez", () => {
  const ctx = new Proxy({ drawImage: vi.fn() }, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? () => ({ width: 10 }) : () => ({ addColorStop() {} })), set: () => true });
  const el = { videoWidth: 1920, videoHeight: 1080, readyState: 4, currentTime: 0 };
  drawSplitFrame(ctx, 1280, 720, { layout: "yan", fit: "cover" }, [{ el, label: "A" }, { el: null, label: "" }]);
  expect(ctx.drawImage).toHaveBeenCalledTimes(1);
});
