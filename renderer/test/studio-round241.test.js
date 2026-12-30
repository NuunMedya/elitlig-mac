// 2.41: açılır düğmeler, yeni içerik kartları, paket geçişleri ve Panorama görünümleri.
import { describe, expect, it, vi } from "vitest";
import panoData from "../../app/test/fixtures/pano-data";
import { normalizePanoramaData } from "../src/lib/studio/panorama/data";
import { INFO_TYPES, buildInfoCard } from "../src/lib/studio/infoCards";
import { normalizePanoramaState } from "../src/lib/studio/panorama/model";
import { BUILTIN_BRANDS, DEFAULT_BRAND_ID } from "../src/lib/studio/panorama/brands";
import { BUILTIN_PACKAGES } from "../src/lib/studio/graphics/packages";
import { sponsorBox, sponsorHides, sponsorScaleRange } from "../src/lib/studio/graphics/drawSponsor";
import { quickView } from "../src/views/studio/shell/quick";
import { isQuickKey } from "../src/views/studio/shell/shellModel";

const data = normalizePanoramaData(panoData("2026-12-30"));
const live = { match: { id: 9 }, homeTeamId: 2, awayTeamId: 4, homeName: "A", awayName: "B", score: { home: 1, away: 0 }, squads: null, nameOf: () => "X", events: [
  { id: 1, olay_kodu: "SAVE", takim_id: 2 }, { id: 2, olay_kodu: "YELLOW_CARD", takim_id: 4 }, { id: 3, olay_kodu: "GOAL", takim_id: 2 }] };

describe("yeni içerik kartları", () => {
  it.each(["race", "rivals", "numbers", "bigWins", "mvp", "goalRate"])("%s lig verisiyle dolar", (key) => {
    const c = buildInfoCard(key, { data, live: { ...live, match: { id: 9, homeId: 2, awayId: 4, home_team_id: 2, away_team_id: 4 } } });
    expect(c?.title).toBeTruthy();
    expect(c.rows.length).toBeGreaterThan(0);
  });
  it("anahtarlar benzersiz; veri yokken null", () => {
    expect(new Set(INFO_TYPES.map((t) => t.key)).size).toBe(INFO_TYPES.length);
    for (const t of INFO_TYPES) expect(buildInfoCard(t.key, { data: null, live: null })).toBeFalsy();
  });
});

describe("açılır düğmeler", () => {
  const g = { scorebugVariant: "scoreboard", setScorebugVariant: vi.fn(), league: { data }, info: null, showInfo: vi.fn(), hideInfo: vi.fn(), sponsors: [], sponsorAir: { items: [], cur: null }, matchId: 9 };
  const ctx = (o) => ({ g, match: live, openPanel: vi.fn(), openSettings: vi.fn(), ...o });
  it("skorbord: aç / kapa ve tür", () => {
    const v = quickView("sko", ctx()), m = v.menu();
    expect(m.sw.on).toBe(true);
    m.tiles.find((t) => t.key === "bottomboard").run();
    expect(g.setScorebugVariant).toHaveBeenLastCalledWith("bottomboard");
    m.sw.run();
    expect(g.setScorebugVariant).toHaveBeenLastCalledWith("off");
  });
  it("müzik: tek düğmede çal, değiştir, kıs, seç", () => {
    const music = { tracks: [{ id: "a", title: "Bir" }], playable: [{ track: { id: "a", title: "Bir" } }], now: { title: "Bir", status: "playing", entryId: "a" }, playing: true, toggle: vi.fn(), next: vi.fn(), prev: vi.fn(), random: vi.fn(), stop: vi.fn(), setDuck: vi.fn(), play: vi.fn() };
    const v = quickView("muzik", ctx({ music })), m = v.menu();
    expect(v.state).toBe("Bir");
    m.keys.forEach(([, , run]) => run()); m.sw.run(); m.list[0].run();
    for (const k of ["prev", "toggle", "next", "random", "stop", "setDuck"]) expect(music[k]).toHaveBeenCalledTimes(1);
    expect(music.play).toHaveBeenCalledWith("a");
  });
  it("kart: listeden doğrudan yayına", () => {
    const m = quickView("kart", ctx()).menu();
    m.list.find((x) => x.key === "race").run();
    expect(g.showInfo).toHaveBeenCalledWith(expect.objectContaining({ title: "Zirve yarışı" }), expect.objectContaining({ sec: 15 }));
  });
  it("paket, geçiş, sesler, LED", () => {
    const apply = vi.fn(), onKind = vi.fn(), setKillAll = vi.fn(), openOn = vi.fn();
    const c = ctx({ pkg: { list: [{ id: "x", name: "X" }], activeId: null, apply }, transition: { kind: { key: "fade", label: "Yumuşak" }, onKind }, mixer: { killAll: false, setKillAll }, mic: { muted: false, toggle: vi.fn() }, outMute: { on: false, toggle: vi.fn() },
      led: { available: true, live: false, status: { open: true, displayId: 1 }, displays: [{ id: 1 }, { id: 2 }], openOn, prefs: {} } });
    quickView("paket", c).menu().list[0].run(); expect(apply).toHaveBeenCalledWith("x");
    quickView("gecis", c).menu().list.find((t) => t.key === "paket").run(); expect(onKind).toHaveBeenCalledWith("paket");
    quickView("sesler", c).menu().switches[1].run(); expect(setKillAll).toHaveBeenCalledWith(true);
    quickView("led", c).menu().list[1].run(); expect(openOn).toHaveBeenCalledWith(2);
    for (const k of ["muzik", "kart", "paket", "gecis", "sesler"]) expect(isQuickKey(k)).toBe(true);
  });
});

describe("Panorama görünümü", () => {
  it("dokuz paket; varsayılan yeni klasik, seçilmiş tema korunur", () => {
    expect(BUILTIN_BRANDS.filter((b) => b.theme.startsWith("pk_"))).toHaveLength(BUILTIN_PACKAGES.length);
    expect(normalizePanoramaState({}).brandId).toBe(DEFAULT_BRAND_ID);
    expect(normalizePanoramaState({ brandId: "th_mor" }).brandId).toBe(DEFAULT_BRAND_ID);
    expect(normalizePanoramaState({ brandId: "th_mor", look: 2 }).brandId).toBe("th_mor");
    expect(normalizePanoramaState({ brandId: "br_benim" }).brandId).toBe("br_benim");
  });
});

describe("sponsor boyutu", () => {
  const at = (format, scale, iw, ih) => sponsorBox({ format, scale }, iw, ih, 1920, 1080);
  it("tam ekran ortada küçülür, alt bant altta kalır, oran korunur", () => {
    expect(at("fullscreen", 0.5, 1920, 1080)).toMatchObject({ x: 480, y: 270, w: 960, h: 540 });
    const b = at("lower_third", 0.5, 1920, 216);
    expect(b).toMatchObject({ x: 480, y: 972, w: 960, h: 108, band: 108 });
    const c = at("card", 1.5, 400, 400);
    expect(c.w).toBe(600);
    expect([c.x + c.w, c.y + c.h]).toEqual([1860, 1020]);
  });
  it("alt bant ekrandan taşmaz; geniş görselde büyütme payı yok", () => {
    expect(sponsorScaleRange("lower_third", 1920, 216)).toEqual([40, 100]);
    expect(sponsorScaleRange("lower_third", 1000, 216)[1]).toBe(192);
    expect(at("lower_third", 2, 1920, 216).w).toBe(1920);
  });
  it("skorbord yalnız içerik üstüne gelince gizlenir", () => {
    expect(sponsorHides({ format: "fullscreen" })).toBe(true);
    expect(sponsorHides({ format: "fullscreen", scale: 0.6 })).toBe(false);
    expect(sponsorHides({ format: "card" })).toBe(false);
  });
});
