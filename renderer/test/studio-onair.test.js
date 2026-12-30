// Yayın içeriği: temalar, sponsor kuralları, lig altyazısı, bölmeli tekrar hücreleri, panorama kartları.
import { describe, expect, it } from "vitest";
import panoData from "../../app/test/fixtures/pano-data";
import { THEMES, normalizeThemes, skinOf } from "../src/lib/studio/graphics/themes";
import { leagueTickerBlocks } from "../src/lib/studio/graphics/leagueTicker";
import { airSeconds, dueItems, hasRule, normalizeRule, parseMinutes, ruleText, sponsorItems } from "../src/lib/studio/sponsorAir";
import { cellOf, fillSplit, isEmptyAngle, setCell, splitFromAngles, withLayout } from "../src/lib/studio/replaySplit";
import { INFO_TYPES, buildInfoCard } from "../src/lib/studio/infoCards";
import { normalizePanoramaData } from "../src/lib/studio/panorama/data";
import { CARD_KINDS, airCard, currentCard, makeCard, normalizeCard, stepCard, tickPlaylist } from "../src/lib/studio/panorama/model";
import { attackRows, formRows, leagueNumbers } from "../src/lib/studio/panorama/drawShow";
import { LIB_GROUPS, buildLibrary, cardMissing, searchLibrary } from "../src/lib/studio/panorama/library";
import { PANO_PANELS, PANELS, addBand, loadShell, normalizeShell, putPanel, saveShell } from "../src/views/studio/shell/shellModel";

const data = normalizePanoramaData(panoData("2026-12-30"));

describe("temalar", () => {
  it("dokuz tema; bilinmeyen anahtar klasik olur", () => {
    expect(THEMES.map((t) => t.key)).toEqual(["klasik", "cam", "blok", "cizgi", "arena", "kesik", "neon", "tabela", "katman"]);
    expect(normalizeThemes({ scorebug: "arena", ticker: "yok" })).toMatchObject({ scorebug: "arena", ticker: "klasik", interview: "klasik" });
    for (const t of THEMES) expect(() => skinOf(t.key, {})).not.toThrow();
  });
});

describe("sponsor yayını", () => {
  const items = sponsorItems([{ id: 1, name: "A", broadcastMedia: [{ id: "x", format: "card", type: "image", url: "u" }, { id: "y", format: "fullscreen", type: "video", url: "v", durationSec: 0 }, { id: "z", format: "baska", type: "image", url: "u" }] }, { id: 2 }]);
  const at = (minute, phase = "live") => ({ minute, running: true, phase });
  it("geçersiz biçim atlanır, süre varsayılanları", () => {
    expect(items.map((i) => i.key)).toEqual(["1:x", "1:y"]);
    expect(airSeconds(items[0])).toBe(10);
    expect(airSeconds(items[1], 24)).toBe(24);
  });
  it("dakika, düzenli, devre arası ve maç sonu birer kez tetiklenir", () => {
    const rules = { "1:x": { minutes: parseMinutes("10, 25 40"), half: true }, "1:y": { every: 5, end: true } };
    expect(dueItems(items, rules, at(9), at(10)).map((i) => i.key)).toEqual(["1:x", "1:y"]);
    expect(dueItems(items, rules, at(10), at(10))).toEqual([]);
    expect(dueItems(items, rules, at(3), at(25))).toEqual([]); // saat elle ileri alındı
    expect(dueItems(items, rules, null, at(10))).toEqual([]); // uygulama yeni açıldı
    expect(dueItems(items, rules, at(30), { minute: 30, running: false, phase: "halftime" }).map((i) => i.key)).toEqual(["1:x"]);
    expect(dueItems(items, rules, at(60), { minute: 60, running: false, phase: "finished" }).map((i) => i.key)).toEqual(["1:y"]);
  });
  it("kural metni", () => {
    expect(ruleText({})).toBe("Yalnız elle");
    expect(ruleText({ minutes: [10], half: true })).toBe("10. dakikada, devre arasında");
    expect(hasRule(normalizeRule({ every: 7 }))).toBe(false);
  });
});

describe("lig verisi", () => {
  it("altyazı: puan, gol krallığı, takım istatistikleri; bölüm kapatılabilir", () => {
    const labels = (o) => leagueTickerBlocks(data, o).filter((b) => b.type === "cat").map((b) => b.label);
    expect(labels({ homeId: 2, awayId: 4 })).toEqual(expect.arrayContaining(["PUAN DURUMU", "GOL KRALLIĞI", "TAKIMLAR"]));
    expect(labels({ sections: { standings: false }, stats: false })).not.toEqual(expect.arrayContaining(["PUAN DURUMU"]));
    expect(leagueTickerBlocks(null)).toEqual([]);
  });
  it("interaktif içerik: veri yokken hata vermez, puan durumu dolar", () => {
    for (const t of INFO_TYPES) expect(() => buildInfoCard(t.key, {})).not.toThrow();
    expect(JSON.stringify(buildInfoCard("standings", { data }) || buildInfoCard(INFO_TYPES.find((t) => /puan/i.test(t.label)).key, { data }))).toContain("Yıldırımspor");
  });
});

describe("tekrar: hücreye dokunarak açı seçme", () => {
  const replay = { angles: ["a", "b", "c"].map((angle) => ({ angle, url: "u" })) };
  const at = (s, cell) => s.panes.find((_, i) => cellOf(s, i) === cell)?.angle;
  it("açı, canlı kamera ve yer değiştirme", () => {
    let s = splitFromAngles(replay, ["a", "b"], { layout: "yan" });
    s = setCell(s, 1, "c", replay);
    expect([at(s, 0), at(s, 1)]).toEqual(["a", "c"]);
    s = setCell(s, 1, "live:cam1", replay);
    expect(at(s, 1)).toBe("live:cam1");
    s = setCell(s, 0, "live:cam1", replay);
    expect([at(s, 0), at(s, 1)]).toEqual(["live:cam1", "a"]);
    expect(s.panes[0].angle).toBe("a"); // zamanı tekrar açısı sürer
  });
  it("yerleşim büyüyünce eksik hücreler dolar", () => {
    const s = fillSplit(withLayout(splitFromAngles(replay, ["a", "b"]), "grid", replay), replay, ["cam1"]);
    expect([0, 1, 2, 3].map((c) => at(s, c))).toEqual(["a", "b", "c", "live:cam1"]);
    const e = setCell(s, 3, null, replay);
    expect(isEmptyAngle(at(e, 3))).toBe(true);
  });
});

describe("panorama içeriği", () => {
  const flow = { items: [normalizeCard(makeCard("standings", { id: "s" })), normalizeCard(makeCard("results", { id: "r" }))], index: 0, auto: true, startedAt: 0, pinnedId: null };
  it("Yayına ver: kart hemen görünür, süresi dolunca akıştan düşer", () => {
    const now = 1_000_000;
    let pl = airCard(flow, makeCard("form", { id: "f", sec: 10 }), now);
    expect(currentCard(pl).id).toBe("f");
    expect(pl.items).toHaveLength(3);
    pl = tickPlaylist(pl, now + 11_000);
    expect(currentCard(pl).id).toBe("r");
    expect(pl.items.map((c) => c.id)).toEqual(["s", "r"]);
  });
  it("elle geçilince de düşer; art arda iki kart birikmez", () => {
    let pl = airCard(flow, makeCard("form", { id: "f" }), 5);
    pl = airCard(pl, makeCard("numbers", { id: "n" }), 6);
    expect(pl.items.map((c) => c.id)).toEqual(expect.arrayContaining(["s", "r", "n"]));
    pl = stepCard(pl, 1, 7);
    expect(pl.items.map((c) => c.id)).toEqual(["s", "r"]);
  });
  it("lig sayıları, form ve hücum sıralaması", () => {
    expect(leagueNumbers(data.standings.rows, data.scorers).length).toBeGreaterThan(2);
    expect(formRows(data.standings.rows, 10)[0].teamName).toBe("Yıldırımspor");
    expect(attackRows(data.standings.rows, 10).best.length).toBeGreaterThan(3);
  });
  it("kitaplık: her kart türü bir bölümde; eksik bilgi söylenir", () => {
    const lib = buildLibrary([{ key: "puan_tablosu", label: "Puan", group: "Lig" }, { key: "takim_formu", label: "Takım formu", group: "Sıralama" }]);
    const groups = LIB_GROUPS.map(([k]) => k);
    expect(lib.every((x) => groups.includes(x.group))).toBe(true);
    expect(lib).toHaveLength(CARD_KINDS.length - 1 + 1);
    expect(searchLibrary(lib, "FORM").length).toBeGreaterThan(0);
    expect(cardMissing(makeCard("poll"), null, {})).not.toBe("");
    expect(cardMissing(makeCard("standings"), null, {})).toBe("");
  });
});

describe("ekran düzeni", () => {
  it("panorama düzeni ayrı kaydedilir; iki ekranın panelleri karışmaz", () => {
    const mem = {}; const st = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
    const p = putPanel(loadShell(st, "pano"), "p_ses", "L");
    expect(p.L).toEqual(["p_ses"]);
    expect(putPanel(p, "tekrar", "R").R).not.toContain("tekrar");
    expect(putPanel(normalizeShell(null), "p_ses", "R").R).not.toContain("p_ses");
    saveShell(st, p);
    expect(loadShell(st, "pano").L).toEqual(["p_ses"]);
    expect(loadShell(st).L).not.toContain("p_ses");
    expect(new Set([...PANELS, ...PANO_PANELS].map((x) => x.key)).size).toBe(PANELS.length + PANO_PANELS.length);
  });
  it("skor bandı: en çok altı düğme, tekrar yok", () => {
    let s = normalizeShell({ b: ["goal", "card"] });
    for (const k of ["assist", "assist", "save", "foul", "sub", "pen"]) s = addBand(s, k);
    expect(s.b).toEqual(["goal", "card", "assist", "save", "foul", "sub"]);
  });
});
