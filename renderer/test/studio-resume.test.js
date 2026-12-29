// @vitest-environment jsdom
// 2.37.0: arayüz çöküp yeniden yüklenince süren yayın devralınır (useEngine, studio:session).
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEngine } from "../src/views/studio/useEngine";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root;
let hook;
const mount = async (studio, props = {}) => {
  window.elitlig = { studio };
  const canvas = {};
  const getCanvas = () => canvas;
  function Probe() {
    hook = useEngine({ getVideoTrack: () => null, getAudioTrack: () => null, getCanvas, getDrawStats: () => ({ fps: 30 }), onError: () => {}, resumeKey: 7, ...props });
    return null;
  }
  root = createRoot(document.createElement("div"));
  await act(async () => { root.render(React.createElement(Probe)); });
  await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
};
const studioOf = (session, restart = true) => ({
  session: vi.fn(async () => session), restartEncoder: vi.fn(async () => restart), ffmpeg: async () => ({}), stop: vi.fn(async () => true),
});
const SES = { id: "s1", startedAt: 1000, live: true, localPath: "/k.mkv", status: { state: "live" }, opts: { matchId: 7, width: 1280, height: 720, fps: 30, videoBitrateKbps: 4000 } };

describe("arayüz çökmesinden sonra yayını devralma", () => {
  beforeEach(() => { hook = null; });
  afterEach(async () => { await act(async () => root.unmount()); delete window.elitlig; });

  it("aynı maçın yayını: durum geri gelir ve kodlayıcıdan yeni başlık istenir", async () => {
    const s = studioOf(SES);
    const onResume = vi.fn();
    await mount(s, { onResume });
    expect(s.restartEncoder).toHaveBeenCalledWith("RENDERER_RELOAD", { videoCopy: false });
    expect(hook.mode).toBe("live");
    expect(hook.since).toBe(1000);
    expect(hook.active).toBe(true);
    expect(onResume).toHaveBeenCalledTimes(1);
  });
  it("oturum yoksa ya da başka maça aitse dokunulmaz", async () => {
    for (const ses of [null, { ...SES, opts: { ...SES.opts, matchId: 8 } }]) {
      const s = studioOf(ses);
      await mount(s);
      expect(s.restartEncoder).not.toHaveBeenCalled();
      expect(hook.mode).toBe(null);
      await act(async () => root.unmount());
      root = createRoot(document.createElement("div"));
    }
  });
});
