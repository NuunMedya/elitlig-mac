// Yayın grafikleri · BİÇİMLER: grafik paketinin (packages.js · skin) bütün ekranlardaki karakteri.
//
//   snapshot.themes = { scorebug, ticker, interview }   (paketten; paket yoksa hepsi "klasik")
//
// Biçim gövdeyi, köşeyi, yazı tipini ve dizilimi belirler; renkler paketten ve takımlardan gelir.
// Skorbordun üç hâli, altyazı, röportaj bandı, bildirimler, köşe kartları, maç öncesi / devre arası /
// maç sonu ekranları ve LED aynı biçimi giyer.
import { COND, SANS, loadStudioFonts } from "../fonts";

/** screen / screen2: tam ekranların dizilimi (drawScreens.js) — maç öncesinin ikinci hâli screen2 kullanır. */
export const THEMES = Object.freeze([
  { key: "klasik", label: "Klasik", hint: "Yuvarlak köşeli panel, ortada logo", screen: "panel", screen2: "band" },
  { key: "cam", label: "Cam", hint: "Saydam kapsüller, ince yazı", screen: "panel", screen2: "lower" },
  { key: "blok", label: "Blok", hint: "Düz zemin, dolu takım renkleri", screen: "band", screen2: "panel" },
  { key: "cizgi", label: "Çizgi", hint: "Kutusuz, görüntüyü en az kapatan", screen: "lower", screen2: "panel" },
  { key: "arena", label: "Arena", hint: "Eğik plakalar, güçlü renkler", screen: "band", screen2: "lower" },
  { key: "kesik", label: "Kupa", hint: "Kesik köşeler, çift çerçeve", screen: "panel", screen2: "band" },
  { key: "neon", label: "Neon", hint: "Işıklı kenar çizgileri", screen: "panel", screen2: "band" },
  { key: "tabela", label: "Tabela", hint: "Stadyum tabelası, ayrı rakam kutuları", screen: "board", screen2: "band" },
  { key: "katman", label: "Katman", hint: "İki katlı bant, altta saat", screen: "lower", screen2: "band" },
]);
export const THEME_ELEMENTS = Object.freeze([
  { key: "scorebug", label: "Skorbord" },
  { key: "ticker", label: "Altyazı" },
  { key: "interview", label: "Röportaj bandı" },
]);
export const themeOf = (k) => THEMES.find((t) => t.key === k) || THEMES[0];
export const normalizeTheme = (k) => themeOf(k).key;
export const normalizeThemes = (raw) => Object.fromEntries(THEME_ELEMENTS.map((e) => [e.key, normalizeTheme(raw?.[e.key])]));
/** Tek biçimi bütün öğelere yayar (paketin snapshot'a yazdığı). */
export const themesOf = (skin) => Object.fromEntries(THEME_ELEMENTS.map((e) => [e.key, normalizeTheme(skin)]));

loadStudioFonts();

const one = (name) => `"${name}", ${COND}`;
/** Paketin manşet yazı tipi (hepsi uygulamayla gelir). Boy katsayısı, dar yazıya göre aynı yeri kaplatır. */
const DISPLAY = Object.freeze({
  klasik: [one("Montserrat"), "800", 0.72], cam: [one("Poppins"), "600", 0.96], blok: [one("Archivo Black"), "400", 0.66], cizgi: [one("Exo 2"), "700", 0.84],
  arena: [COND, "italic 800", 1.04], kesik: [one("DM Serif Display"), "400", 0.86], neon: [one("Rajdhani"), "700", 1.34], tabela: [one("Bebas Neue"), "400", 1.06], katman: [one("Anton"), "400", 0.86],
});

/** Temanın çizim değerleri: gövde, yazı, çizgi, köşe, eğim, yazı tipi. */
export function skinOf(key, B) {
  const P = B?.palette || {};
  const accent = P.v400 || "#a855f7";
  const strong = P.v700 || "#54009c";
  // Açık (beyaz) pakette paletin koyusu yok: koyu biçimler paketin zemin rengini kullanır.
  const deep = B?.light ? B.darkBase || "#16181d" : P.p900 || "#1a001a";
  const ink = B?.light ? "#ffffff" : B?.text || "#ffffff";
  const fs = B?.fontScale || 1;
  // Her paketin kendi yazı tipi: [aile, ağırlık (tek ağırlıklı ailelerde sabit), boy katsayısı].
  const [DF, DW, DK] = DISPLAY[normalizeTheme(key)] || DISPLAY.arena;
  const show = (px) => `${DW} ${Math.max(1, px * fs * DK).toFixed(1)}px ${DF}`;
  const face = (family) => (px, weight = 700) => `${weight} ${Math.max(1, px * fs).toFixed(1)}px ${family}`;
  const dark = (h, k) => { const m = /^#([0-9a-f]{6})$/i.exec(h); return m ? `#${[0, 2, 4].map((i) => Math.round(parseInt(m[1].slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("")}` : h; };
  const markFill = { kesik: ["#2c2109", deep], neon: ["#1b0b3d", "#070312"], blok: ["#101218", "#101218"], tabela: [deep, "#120903"], cam: [strong, deep], katman: [dark(strong, 0.72), deep] }[normalizeTheme(key)] || [strong, deep];
  const base = { markFill, key: normalizeTheme(key), accent, strong, deep, ink, home: P.homeBright || "#8a6cf0", away: P.awayBright || "#f5c518", F: face(SANS), D: show, skew: 0, border: null, shadow: "rgba(0,0,0,0.42)" };
  switch (base.key) {
    case "cam": return { ...base, body: rgbaOf(deep, 0.8), body2: rgbaOf(P.p600 && !B?.light ? P.p600 : "#26262f", 0.8), text: "#fff", sub: "rgba(255,255,255,0.74)", line: "rgba(255,255,255,0.14)", border: "rgba(255,255,255,0.22)", r: 20, chip: "rgba(255,255,255,0.12)", chipText: "#fff" };
    case "blok": return B?.light === false
      ? { ...base, body: "#16181d", body2: "#22252c", text: "#fff", sub: "rgba(255,255,255,0.78)", line: "rgba(255,255,255,0.18)", r: 4, chip: "#101218", chipText: "#fff", bar: true, dark: true }
      : { ...base, body: "#ffffff", body2: "#eef0f4", text: "#101218", sub: "#4c5160", line: "#d9dce3", r: 4, chip: "#101218", chipText: "#fff", bar: true };
    case "cizgi": return { ...base, body: "rgba(8,8,12,0.58)", body2: "rgba(8,8,12,0.58)", text: "#fff", sub: "rgba(255,255,255,0.8)", line: "rgba(255,255,255,0.3)", r: 0, chip: "rgba(0,0,0,0)", chipText: "#fff", shadow: "rgba(0,0,0,0)" };
    case "arena": return { ...base, body: deep, body2: strong, text: "#fff", sub: "rgba(255,255,255,0.8)", line: "rgba(255,255,255,0.18)", r: 0, chip: strong, chipText: "#fff", skew: 0.22, bar: true };
    case "kesik": return { ...base, body: deep, body2: "rgba(0,0,0,0.35)", text: ink, sub: "rgba(255,255,255,0.8)", line: rgbaOf(accent, 0.42), border: accent, inset: rgbaOf(accent, 0.4), r: 0, cut: 14, chip: accent, chipText: inkOn(accent) };
    case "neon": return { ...base, body: "rgba(8,6,18,0.9)", body2: "rgba(255,255,255,0.06)", text: "#fff", sub: "rgba(255,255,255,0.8)", line: rgbaOf(accent, 0.34), border: accent, glow: accent, r: 10, chip: accent, chipText: inkOn(accent) };
    case "tabela": return { ...base, body: deep, body2: "rgba(255,246,226,0.13)", text: "#fff6e2", sub: "rgba(255,246,226,0.78)", line: "rgba(255,246,226,0.2)", border: "rgba(255,246,226,0.26)", r: 6, chip: "rgba(255,246,226,0.16)", chipText: "#fff6e2", tiles: true, digit: accent };
    case "katman": return { ...base, body: deep, body2: strong, text: ink, sub: "rgba(255,255,255,0.8)", line: "rgba(255,255,255,0.18)", r: 8, chip: strong, chipText: inkOn(strong), ledge: true, bar: true };
    default: return { ...base, F: face(B?.fontFamily || SANS), D: face(B?.fontFamily || SANS), body: P.p800 || deep, body2: deep, text: B?.text || "#fff", sub: P.p200 || "rgba(255,255,255,0.75)", line: P.hairSoft || "rgba(255,255,255,0.12)", r: 14 * (Number.isFinite(P.radiusK) ? P.radiusK : 1), chip: strong, chipText: "#fff" };
  }
}

const rgbaOf = (hex, a) => { const m = /^#([0-9a-f]{6})$/i.exec(String(hex || "")); return m ? `rgba(${[0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).join(",")},${a})` : hex; };
const lum = (hex) => {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return 0;
  const [r, g, b] = [0, 2, 4].map((i) => { const v = parseInt(m[1].slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Renk üstünde okunan yazı rengi (açık takım renginde koyu yazı). */
export const inkOn = (hex) => (lum(hex) > 0.36 ? "#101218" : "#ffffff");

export const easeOut = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
export const easeBack = (t) => { const x = Math.min(1, Math.max(0, t)) - 1; return 1 + 2.4 * x ** 3 + 1.4 * x ** 2; };
/** Giriş–çıkış oranı (0..1): since'ten sonra açılır, until'e doğru kapanır. */
export const airing = (now, since, until, ms = 450) => Math.min((now - (since || 0)) / ms, until ? (until - now) / ms : 1);
