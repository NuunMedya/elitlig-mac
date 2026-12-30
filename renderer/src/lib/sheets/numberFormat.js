// Tablolar: özel sayı biçimi (Excel biçim kodu).
//
// Kod Excel'in dosyada sakladığı ortak yazımla tutulur ("#,##0.00", "dd.mm.yyyy");
// kullanıcıya Türkçe yazımı gösterilir ve o yazım da kabul edilir ("#.##0,00",
// "gg.aa.yyyy", "ss:dd"). Bölümler: artı;eksi;sıfır;metin — koşul ([>=100]) ve
// renk ([Kırmızı]) desteklenir.

const COLORS = {
  RED: "#dc2626", KIRMIZI: "#dc2626", BLUE: "#2563eb", MAVİ: "#2563eb", GREEN: "#16a34a", YEŞİL: "#16a34a",
  BLACK: "#111827", SİYAH: "#111827", YELLOW: "#ca8a04", SARI: "#ca8a04", MAGENTA: "#c026d3", EFLATUN: "#c026d3",
  CYAN: "#0891b2", CAMGÖBEĞİ: "#0891b2", WHITE: "#ffffff", BEYAZ: "#ffffff",
};
const EPOCH = Date.UTC(1899, 11, 30);
const pad = (n, w = 2) => String(n).padStart(w, "0");
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const MONTHS_SHORT = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const DAYS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const DAYS_SHORT = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

/** Tırnak, ters bölü ve köşeli ayraç dışındaki parçaları fn ile dönüştürür. */
function mapOutside(code, fn) {
  return code.replace(/"[^"]*"|\\.|_.|\[[^\]]*\]|[^"\\_[]+|./g, (part) => (/^("|\\|_|\[)/.test(part) && part.length > 1 ? part : fn(part)));
}
const bare = (code) => { let out = ""; mapOutside(code, (p) => { out += p; return p; }); return out; };

/** Türkçe yazılan kodu ortak yazıma çevirir; zaten ortak yazımdaysa dokunmaz. */
export function codeFromTr(input) {
  const code = String(input || "").trim();
  if (!code) return "";
  const plain = bare(code);
  // Tarih / saat harfleri (g gün, a ay, s saat, d dakika, n saniye).
  if (/[gan]/i.test(plain) || /s+:d/i.test(plain) || /\[s+\]/i.test(code)) {
    const swap = (p) => p.replace(/g|a|s|d|n/gi, (ch) => ({ g: "d", a: "m", s: "h", d: "m", n: "s" }[ch.toLowerCase()]));
    return mapOutside(code, (p) => (/general|genel/i.test(p) ? p : swap(p))).replace(/\[s+\]/gi, (m) => m.replace(/s/gi, "h"));
  }
  if (!/[0#?]/.test(plain)) return code;
  // Sayı: "#.##0,00" → "#,##0.00". Ortak yazımda nokta ondalık, virgül binliktir.
  const trGroup = /[#0]\.[#0]{3}(?![#0])/.test(plain) && !/,[#0]{3}(?![#0])/.test(plain);
  const trDecimal = /[#0],[#0]+/.test(plain) && !/[#0],[#0]{3}(?![#0])/.test(plain);
  if (!trGroup && !trDecimal) return code;
  return mapOutside(code, (p) => p.replace(/[.,]/g, (ch) => (ch === "." ? "," : ".")));
}

/** Ortak kodu Türkçe yazımla gösterir. */
export function codeToTr(code) {
  const src = String(code || "");
  const plain = bare(src);
  if (isDateCode(src)) {
    return mapTokens(src).map((t) => (t.k === "lit" ? t.raw : t.raw.replace(/./g, (ch) => {
      if (t.k === "min") return "d";
      return { d: "g", m: "a", h: "s", s: "n", y: "y" }[ch.toLowerCase()] || ch;
    }))).join("");
  }
  if (!/[0#?]/.test(plain)) return src;
  return mapOutside(src, (p) => p.replace(/[.,]/g, (ch) => (ch === "." ? "," : ".")));
}

export const isDateCode = (code) => {
  const plain = bare(String(code || "").split(";")[0]).replace(/general/gi, "").replace(/AM\/PM/gi, "h");
  return (/[ymdhs]/i.test(plain) && !/[0#?]/.test(plain.replace(/s\.0+/gi, "s"))) || /\[(h+|m+|s+)\]/i.test(String(code || ""));
};

/** Tarih kodunu parçalarına ayırır; "m" saatten sonra ya da saniyeden önce dakikadır. */
function mapTokens(code) {
  const raw = String(code).match(/"[^"]*"|\\.|_.|\*.|\[(?:h+|m+|s+)\]|\[[^\]]*\]|AM\/PM|y+|m+|d+|h+|s+(?:\.0+)?|./gi) || [];
  const out = raw.map((r) => {
    if (/^"/.test(r)) return { k: "lit", raw: r, text: r.slice(1, -1) };
    if (/^\\/.test(r)) return { k: "lit", raw: r, text: r.slice(1) };
    if (/^[_*]./.test(r)) return { k: "lit", raw: r, text: r[0] === "_" ? " " : "" };
    if (/^\[(h+|m+|s+)\]$/i.test(r)) return { k: "elapsed", raw: r, unit: r[1].toLowerCase() };
    if (/^\[/.test(r)) return { k: "lit", raw: r, text: "" };
    if (/^am\/pm$/i.test(r)) return { k: "ampm", raw: r };
    const ch = r[0].toLowerCase();
    if ("ymdhs".includes(ch)) return { k: ch, raw: r, n: r.replace(/\..*$/, "").length };
    return { k: "lit", raw: r, text: r };
  });
  out.forEach((t, i) => {
    if (t.k !== "m") return;
    const prev = out.slice(0, i).reverse().find((x) => x.k !== "lit");
    const next = out.slice(i + 1).find((x) => x.k !== "lit");
    if (t.n <= 2 && (prev?.k === "h" || (prev?.k === "elapsed" && prev.unit === "h") || next?.k === "s")) t.k = "min";
  });
  return out;
}

function formatDateCode(serial, code) {
  const tokens = mapTokens(code);
  const showsSeconds = tokens.some((t) => t.k === "s");
  // Yuvarlama en küçük gösterilen birime göre: 13:59:59,9 → 14:00.
  const total = Math.round(serial * 86400);
  const day = Math.floor(total / 86400);
  const secs = total - day * 86400;
  const d = new Date(EPOCH + day * 86400000);
  const h = Math.floor(secs / 3600);
  const ampm = tokens.some((t) => t.k === "ampm");
  return tokens.map((t) => {
    switch (t.k) {
      case "lit": return t.text;
      case "y": return t.n > 2 ? String(d.getUTCFullYear()) : pad(d.getUTCFullYear() % 100);
      case "m": {
        const mo = d.getUTCMonth();
        if (t.n >= 5) return MONTHS[mo][0];
        return t.n === 4 ? MONTHS[mo] : t.n === 3 ? MONTHS_SHORT[mo] : t.n === 2 ? pad(mo + 1) : String(mo + 1);
      }
      case "d": {
        const wd = d.getUTCDay();
        return t.n >= 4 ? DAYS[wd] : t.n === 3 ? DAYS_SHORT[wd] : t.n === 2 ? pad(d.getUTCDate()) : String(d.getUTCDate());
      }
      case "h": { const hh = ampm ? (h % 12 || 12) : h; return t.n >= 2 ? pad(hh) : String(hh); }
      case "min": { const m = Math.floor((secs % 3600) / 60); return t.n >= 2 ? pad(m) : String(m); }
      case "s": return t.n >= 2 ? pad(secs % 60) : String(secs % 60);
      case "elapsed": {
        const u = t.unit === "h" ? Math.floor(total / 3600) : t.unit === "m" ? Math.floor(total / 60) : total;
        return pad(u, Math.max(1, t.raw.length - 2));
      }
      case "ampm": return h < 12 ? "ÖÖ" : "ÖS";
      default: return showsSeconds ? "" : "";
    }
  }).join("");
}

const roundTo = (n, d) => {
  const out = Number(`${Math.round(Number(`${n}e${d}`))}e${-d}`);
  return Number.isFinite(out) ? out : n;
};

/** Kesir: "# ?/?" → 1 1/2. */
function formatFraction(n, code) {
  const m = /([#0? ]*)\s*([?#0]+)\/([?#0]+|\d+)/.exec(bare(code));
  const whole = /[#0?]\s+[?#0]/.test(m[0]) ? Math.floor(n) : 0;
  const rest = n - whole;
  const fixed = /^[1-9]\d*$/.test(m[3]) ? Number(m[3]) : null;
  let best = [0, 1];
  if (fixed) best = [Math.round(rest * fixed), fixed];
  else {
    const max = 10 ** m[3].length - 1;
    let err = Infinity;
    for (let q = 1; q <= max; q += 1) {
      const p = Math.round(rest * q);
      const e = Math.abs(rest - p / q);
      if (e < err - 1e-12) { err = e; best = [p, q]; }
    }
  }
  let w = whole;
  if (best[0] === best[1] && whole + 1) { w += 1; best = [0, 1]; }
  if (!best[0]) return String(w);
  return `${w ? `${w} ` : ""}${best[0]}/${best[1]}`;
}

function formatNumberCode(value, code) {
  let n = Math.abs(value);
  // Parçala: rakam yer tutucuları ile düz metin.
  const parts = code.match(/"[^"]*"|\\.|_.|\*.|\[[^\]]*\]|E[+-]0+|general|[0#?.,/]+|./gi) || [];
  const isNumPart = (p) => /^[0#?.,]+$/.test(p) && /[0#?]/.test(p);
  const lit = (p) => {
    if (/^"/.test(p)) return p.slice(1, -1);
    if (/^\\/.test(p)) return p.slice(1);
    if (/^_./.test(p)) return " ";
    if (/^\*./.test(p)) return "";
    if (/^\[\$([^\]-]*)/.test(p)) return /^\[\$([^\]-]*)/.exec(p)[1];
    if (/^\[/.test(p)) return "";
    return p;
  };
  const percents = parts.filter((p) => p === "%").length;
  if (percents) n *= 100 ** percents;
  if (/[?#0]\/[?#\d]/.test(bare(code))) return formatFraction(n, code);
  const first = parts.findIndex(isNumPart);
  if (first < 0) return parts.map((p) => (/^general$/i.test(p) ? n.toLocaleString("tr-TR", { maximumFractionDigits: 10, useGrouping: false }) : lit(p))).join("");
  let last = first;
  for (let i = first + 1; i < parts.length; i += 1) if (isNumPart(parts[i])) last = i;
  const exp = parts.find((p, i) => i > first && /^E[+-]0+$/i.test(p));
  let pattern = parts.slice(first, last + 1).filter(isNumPart).join("");
  const scale = /,+$/.exec(pattern);
  if (scale) { n /= 1000 ** scale[0].length; pattern = pattern.slice(0, -scale[0].length); }
  // Türkçe girilen biçimde yüzdeden önceki boşluk vb. korunur; ondalık ayraç "."dır.
  const dot = pattern.indexOf(".");
  const intPat = (dot < 0 ? pattern : pattern.slice(0, dot));
  const decPat = dot < 0 ? "" : pattern.slice(dot + 1).replace(/[.,]/g, "");
  const group = intPat.includes(",");
  const minInt = (intPat.match(/0/g) || []).length;
  let expText = "";
  if (exp) {
    const e = n === 0 ? 0 : Math.floor(Math.log10(n));
    n = n === 0 ? 0 : n / 10 ** e;
    expText = `E${e < 0 ? "-" : exp[1] === "+" ? "+" : ""}${pad(Math.abs(e), exp.length - 2)}`;
  }
  const rounded = roundTo(n, decPat.length);
  let [i, f = ""] = rounded.toFixed(Math.min(20, decPat.length)).split(".");
  if (i === "0" && minInt === 0) i = "";
  i = i.padStart(minInt, "0");
  if (group) i = i.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  for (let k = decPat.length - 1; k >= 0 && f[k] === "0" && decPat[k] !== "0"; k -= 1) f = decPat[k] === "?" ? `${f.slice(0, k)} ` : f.slice(0, k);
  const body = `${i}${dot >= 0 && (f || /0/.test(decPat)) ? "," : ""}${f}${expText}`;
  // Tek rakam bloğu ortadaki düz metinle ayrılmışsa (telefon: 000 000) basamaklar sırayla dağıtılır.
  const blocks = parts.slice(first, last + 1).filter(isNumPart);
  if (blocks.length > 1 && dot < 0 && !group && !exp) {
    let digits = String(Math.round(n));
    digits = digits.padStart(minInt, "0");
    const sizes = blocks.map((b) => b.length);
    const pieces = [];
    for (let b = blocks.length - 1; b >= 0; b -= 1) {
      const take = b === 0 ? digits.length : Math.min(sizes[b], digits.length);
      pieces.unshift(digits.slice(digits.length - take));
      digits = digits.slice(0, digits.length - take);
    }
    let bi = 0;
    return parts.map((p) => (isNumPart(p) ? pieces[bi++] : lit(p))).join("");
  }
  return `${parts.slice(0, first).map(lit).join("")}${body}${parts.slice(last + 1).filter((p) => p !== exp).map(lit).join("")}`;
}

/** Kodu bölümlerine ayırır (tırnak içindeki ";" bölmez). */
export function splitSections(code) {
  const out = [""];
  for (const p of String(code).match(/"[^"]*"|\\.|\[[^\]]*\]|./g) || []) {
    if (p === ";") out.push(""); else out[out.length - 1] += p;
  }
  return out.slice(0, 4);
}

const COND_RE = /\[(<=|>=|<>|<|>|=)(-?\d+(?:[.,]\d+)?)\]/;
const colorOf = (section) => {
  for (const m of section.matchAll(/\[([^\]]+)\]/g)) {
    const c = COLORS[m[1].toLocaleUpperCase("tr-TR")] || COLORS[m[1].toUpperCase()];
    if (c) return c;
  }
  return null;
};
const holds = (op, a, b) => (op === "<" ? a < b : op === ">" ? a > b : op === "<=" ? a <= b : op === ">=" ? a >= b : op === "<>" ? a !== b : a === b);

/**
 * Değeri Excel biçim koduyla yazar. value: sayı ya da metin.
 * Döner: { text, color } — color yalnız kodda renk varsa.
 */
export function formatWithCode(value, code) {
  const sections = splitSections(code);
  if (typeof value === "string") {
    const sec = sections[3] ?? (sections.length === 1 && /@/.test(bare(sections[0])) ? sections[0] : null);
    if (sec == null) return { text: value, color: null };
    const text = (sec.match(/"[^"]*"|\\.|_.|\*.|\[[^\]]*\]|./g) || []).map((p) => (p === "@" ? value : /^"/.test(p) ? p.slice(1, -1) : /^\\/.test(p) ? p.slice(1) : /^_./.test(p) ? " " : /^(\*.|\[)/.test(p) ? "" : p)).join("");
    return { text, color: colorOf(sec) };
  }
  const n = Number(value);
  let index = 0;
  let auto = true; // eksi işareti kendiliğinden yazılsın mı
  const conds = sections.slice(0, 2).map((s) => COND_RE.exec(s));
  if (conds.some(Boolean)) {
    index = sections.length - 1;
    for (let i = 0; i < Math.min(2, sections.length); i += 1) {
      const c = conds[i];
      if (c ? holds(c[1], n, Number(c[2].replace(",", "."))) : i > 0 && i === sections.length - 1) { index = i; break; }
    }
    index = Math.min(index, sections.length - 1);
  } else if (n < 0 && sections.length > 1) { index = 1; auto = false; }
  else if (n === 0 && sections.length > 2) index = 2;
  const section = sections[index];
  const color = colorOf(section);
  if (section.trim() === "") return { text: "", color };
  if (isDateCode(section)) return { text: n < 0 ? "########" : formatDateCode(n, section), color };
  if (bare(section).trim() === "@") return { text: n.toLocaleString("tr-TR", { maximumFractionDigits: 10, useGrouping: false }), color };
  const text = formatNumberCode(n, section);
  const zero = !/[1-9]/.test(text);
  return { text: n < 0 && auto && !zero ? `-${text}` : text, color };
}

/** Kod geçerli mi (kaydetmeden önce denetim)? */
export function isValidCode(code) {
  const t = String(code || "");
  if (!t.trim() || t.length > 120) return false;
  if ((t.replace(/\\./g, "").match(/"/g) || []).length % 2) return false;
  const plain = bare(t);
  return /[0#?@ymdhs]/i.test(plain) || /general/i.test(plain) || /"[^"]*"/.test(t) || /\[[hms]+\]/i.test(t);
}

/** Pencerede sunulan hazır özel biçimler (ortak yazım). */
export const CODE_PRESETS = [
  { code: "0", label: "Tam sayı" },
  { code: "#,##0", label: "Binlik ayraçlı" },
  { code: "#,##0.00", label: "İki ondalık" },
  { code: "#,##0.00;[Red]-#,##0.00", label: "Eksiler kırmızı" },
  { code: "#,##0.00 \"₺\";[Red]-#,##0.00 \"₺\"", label: "Lira, eksiler kırmızı" },
  { code: "#,##0,\" bin\"", label: "Bin olarak" },
  { code: "0.0%", label: "Yüzde, bir ondalık" },
  { code: "# ?/?", label: "Kesir" },
  { code: "dd mmmm yyyy, dddd", label: "Gün adıyla tarih" },
  { code: "mmmm yyyy", label: "Ay ve yıl" },
  { code: "dd.mm.yyyy hh:mm", label: "Tarih ve saat" },
  { code: "[h]:mm", label: "Toplam süre" },
  { code: "0000 000 00 00", label: "Telefon" },
  { code: "0\" adet\"", label: "Adet" },
  { code: "000", label: "Başa sıfır" },
];
