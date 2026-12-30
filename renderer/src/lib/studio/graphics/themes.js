// Yayın grafikleri · TEMALAR: skorbord, altyazı ve röportaj bandı için beş görünüm.
//
//   snapshot.themes = { scorebug, ticker, interview }   ("klasik" = bugüne kadarki çizim)
//
// Tema biçimi (gövde, köşe, yazı tipi, dizilim) belirler; renkler yine grafik paketinden ve
// takımlardan gelir. Gol kartı ve köşe kartları skorbordun temasını giyer.
import { COND, SANS, loadStudioFonts } from "../fonts";

export const THEMES = Object.freeze([
  { key: "klasik", label: "Klasik", hint: "ElitLig'in bugünkü görünümü" },
  { key: "cam", label: "Cam", hint: "Saydam koyu kapsüller, ince yazı" },
  { key: "blok", label: "Blok", hint: "Beyaz zemin, dolu takım renkleri" },
  { key: "cizgi", label: "Çizgi", hint: "Kutusuz, görüntüyü en az kapatan" },
  { key: "arena", label: "Arena", hint: "Eğik plakalar, güçlü renkler" },
]);
export const THEME_ELEMENTS = Object.freeze([
  { key: "scorebug", label: "Skorbord" },
  { key: "ticker", label: "Altyazı" },
  { key: "interview", label: "Röportaj bandı" },
]);
export const normalizeTheme = (k) => (THEMES.some((t) => t.key === k) ? k : "klasik");
export const normalizeThemes = (raw) => Object.fromEntries(THEME_ELEMENTS.map((e) => [e.key, normalizeTheme(raw?.[e.key])]));

loadStudioFonts();

/** Temanın çizim değerleri: gövde, yazı, çizgi, köşe, eğim, yazı tipi. */
export function skinOf(key, B) {
  const P = B?.palette || {};
  const accent = P.v400 || "#a855f7";
  const strong = P.v700 || "#54009c";
  const deep = P.p900 || "#1a001a";
  const fs = B?.fontScale || 1;
  const face = (family) => (px, weight = 700) => `${weight} ${Math.max(1, px * fs).toFixed(1)}px ${family}`;
  const base = { key: normalizeTheme(key), accent, strong, deep, home: P.homeBright || "#8a6cf0", away: P.awayBright || "#f5c518", F: face(SANS), D: face(COND), skew: 0, border: null, shadow: "rgba(0,0,0,0.42)" };
  switch (base.key) {
    case "cam": return { ...base, D: face(SANS), body: "rgba(14,14,20,0.74)", body2: "rgba(38,38,48,0.74)", text: "#fff", sub: "rgba(255,255,255,0.74)", line: "rgba(255,255,255,0.14)", border: "rgba(255,255,255,0.22)", r: 20, chip: "rgba(255,255,255,0.12)", chipText: "#fff" };
    case "blok": return { ...base, body: "#ffffff", body2: "#eef0f4", text: "#101218", sub: "#4c5160", line: "#d9dce3", r: 4, chip: "#101218", chipText: "#fff" };
    case "cizgi": return { ...base, body: "rgba(8,8,12,0.58)", body2: "rgba(8,8,12,0.58)", text: "#fff", sub: "rgba(255,255,255,0.8)", line: "rgba(255,255,255,0.3)", r: 0, chip: "rgba(0,0,0,0)", chipText: "#fff", shadow: "rgba(0,0,0,0)" };
    case "arena": return { ...base, body: deep, body2: strong, text: "#fff", sub: "rgba(255,255,255,0.8)", line: "rgba(255,255,255,0.18)", r: 0, chip: strong, chipText: "#fff", skew: 0.22 };
    default: return { ...base, F: face(B?.fontFamily || SANS), D: face(B?.fontFamily || SANS), body: P.p800 || deep, body2: deep, text: B?.text || "#fff", sub: P.p200 || "rgba(255,255,255,0.75)", line: P.hairSoft || "rgba(255,255,255,0.12)", r: 14 * (Number.isFinite(P.radiusK) ? P.radiusK : 1), chip: strong, chipText: "#fff" };
  }
}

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
