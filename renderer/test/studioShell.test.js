// Yeni stüdyo düzeni (2.38): yerleşim modeli, aşamalar, ölçü hesabı.
import { describe, expect, it } from "vitest";
import { PANELS, PRESETS, addQuick, applyPreset, isQuickKey, loadShell, moveQuick, normalizeShell, panelForSection, putPanel, quickRows, removePanel, saveShell, setFlag, stageFor, stageHeight, togglePanel } from "../src/views/studio/shell/shellModel";
import { normalizeSettings } from "../src/views/studio/settings/settings";

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };
const tek = applyPreset(normalizeShell(null), "tek");

describe("düzen kaydı", () => {
  it("kayıt yoksa ilk açılış sorulur, bozuk kayıt güvenli", () => {
    expect(loadShell(mem()).chosen).toBe(false);
    expect(loadShell({ getItem: () => "{bozuk" }).R).toEqual(["tekrar"]);
    const s = normalizeShell({ L: ["ses", "ses", "yok", "led", "yayin"], R: ["ses", "tekrar"], q: ["an", "uydurma", "an", "mk:1"], w: "xxl", pv: "evet" });
    expect(s).toMatchObject({ L: ["ses", "led"], R: ["tekrar"], q: ["an", "mk:1"], w: "m", pv: true });
  });
  it("yaz / oku aynı", () => { const m = mem(); saveShell(m, tek); expect(loadShell(m)).toEqual(tek); });
  it("hazır düzenler geçerli ve kendisini korur", () => {
    for (const p of PRESETS) {
      const s = applyPreset(tek, p.key);
      expect(s).toMatchObject({ L: p.L, R: p.R, q: p.q, pv: p.pv, band: p.band, preset: p.key, chosen: true });
      expect(p.q.every(isQuickKey)).toBe(true);
    }
  });
});

describe("panel yerleştirme", () => {
  it("bir panel tek yerde durur; yan başına en çok iki", () => {
    let s = putPanel(tek, "ses", "R");
    expect(s.R).toEqual(["tekrar", "ses"]);
    s = putPanel(s, "led", "R");
    expect(s.R).toEqual(["tekrar", "led"]);
    s = putPanel(s, "tekrar", "L");
    expect(s).toMatchObject({ L: ["tekrar"], R: ["led"], preset: null });
    expect(putPanel(s, "ses", "R", 0).R).toEqual(["ses", "led"]);
    expect(putPanel(s, "yok", "R")).toBe(s);
  });
  it("karta tık: boş yere koyar, ekrandaysa kaldırır", () => {
    let s = togglePanel(togglePanel(tek, "ses"), "led");
    expect(s).toMatchObject({ L: ["led"], R: ["tekrar", "ses"] });
    s = togglePanel(s, "led");
    expect(s.L).toEqual([]);
    expect(removePanel(s, "led")).toBe(s);
  });
  it("hızlı düğme ekle / taşı", () => {
    const s = moveQuick(addQuick(tek, "muz"), "muz", "songol");
    expect(s.q[0]).toBe("muz");
    expect(addQuick(s, "muz")).toBe(s);
    expect(setFlag(s, "band", false).band).toBe(false);
  });
});

it("her eski panel yeni düzende bir yan panele bağlı", () => {
  for (const [k, p] of [["yonetim", "maclar"], ["yonetimKadro", "maclar"], ["ozet", "maclar"], ["muzikCalar", "ses"], ["golMuzigi", "ses"], ["bolumler", "yayin"], ["yukleme", "tekrar"], ["sahne", "kaynak"], ["ayar:skorbord", "grafik"], ["led", "led"]]) expect(panelForSection(k), k).toBe(p);
  expect(panelForSection("ayar:gorunum")).toBe(null);
  expect(new Set(PANELS.flatMap((p) => p.full)).size).toBe(PANELS.flatMap((p) => p.full).length);
});

it("aşama maçın durumunu izler", () => {
  expect(stageFor({ phase: undefined, onAir: false })).toBe("haz");
  expect(stageFor({ phase: "notStarted", onAir: true })).toBe("mac");
  expect(["first", "paused", "second", "extra"].map((phase) => stageFor({ phase }))).toEqual(["mac", "mac", "mac", "mac"]);
  expect(stageFor({ phase: "halftime", onAir: true })).toBe("dev");
  expect(stageFor({ phase: "finished", onAir: true })).toBe("son");
});

it("ekran yüksekliği: genişliği aşmaz, alt sıralara yer bırakır", () => {
  expect(stageHeight({ w: 1124, h: 2000, pv: true, band: true })).toBe(Math.round(((1112 * 2) / 3 * 9) / 16 + 28));
  const h = stageHeight({ w: 1500, h: 700, pv: false, band: true });
  expect(h).toBeLessThanOrEqual(700 - 92 - 108 - 54 - 36);
  expect(stageHeight({ w: 1124, h: 2000, pv: true, focus: true, band: true })).toBe(Math.round((1112 * 0.62 * 9) / 16 + 128));
  expect(quickRows(8, 1124)).toBe(1);
  expect(quickRows(8, 800)).toBe(2);
  expect(quickRows(12, 2000)).toBe(2);
});

it("ayar: yeni düzen varsayılan, eski düzen seçimi saklanır", () => {
  expect(normalizeSettings({}).view.shell).toBe("yeni");
  expect(normalizeSettings({ view: { shell: "eski" } }).view.shell).toBe("eski");
  expect(normalizeSettings({ view: { shell: "x" } }).view.shell).toBe("yeni");
});
