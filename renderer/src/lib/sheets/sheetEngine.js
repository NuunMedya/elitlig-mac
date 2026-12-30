// Tablolar formül motoru.
//
// Hücre değeri "=" ile başlıyorsa formüldür. Desteklenenler:
//   • Sayılar (12, 3.5, 12,5), metin ("…"), DOĞRU/YANLIŞ (TRUE/FALSE)
//   • Hücre (A1, $B$2), aralık (A1:C5), başka sayfa ('Ekim'!B2, Sayfa2!A1:A9)
//   • + − * / ^ & % ve karşılaştırma = <> < > <= >=
//   • İşlevler: İngilizce ve Türkçe adlarıyla (SUM / TOPLA …), bkz. FUNCTIONS
//     ve sheetFunctions.js
//   • Diziler: aralıkla işlem (A1:A9*2), dizi sabiti ({1;2;3}) ve birden çok
//     hücreye taşan sonuçlar (FİLTRE, SIRALA …); taşan alana A1# ile başvurulur
//   • Adlandırılmış aralıklar (book.names: [{ name, ref }])
// Bağımsız değişken ayracı ";" ya da ",". Hatalar Türkçe: #BÖL/0!, #DEĞER!,
// #AD?, #BAŞV!, #DÖNGÜ!, #YOK, #TAŞMA!. Döngüsel başvurular algılanır.

import { extraFunctions } from "./sheetFunctions";
import { formatWithCode } from "./numberFormat";

/* ------------------------------- adresler ------------------------------- */

const colNames = [];
export const colName = (index) => {
  if (index >= 0 && index < 702 && colNames[index]) return colNames[index];
  const out = makeColName(index);
  if (index >= 0 && index < 702) colNames[index] = out;
  return out;
};
const makeColName = (index) => {
  let n = index + 1;
  let out = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    out = String.fromCharCode(65 + m) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
};

export const colIndex = (name) => {
  let n = 0;
  for (const ch of name.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

export const addr = (col, row) => `${colName(col)}${row + 1}`;

export const parseAddr = (text) => {
  const m = /^\$?([A-Za-z]{1,2})\$?(\d{1,5})$/.exec(String(text).trim());
  if (!m) return null;
  return { col: colIndex(m[1]), row: Number(m[2]) - 1 };
};

/* -------------------------------- hatalar -------------------------------- */

export class CellError {
  constructor(code) { this.code = code; }
  toString() { return this.code; }
}
const ERR = {
  div0: () => new CellError("#BÖL/0!"),
  value: () => new CellError("#DEĞER!"),
  name: () => new CellError("#AD?"),
  ref: () => new CellError("#BAŞV!"),
  cycle: () => new CellError("#DÖNGÜ!"),
  na: () => new CellError("#YOK"),
  num: () => new CellError("#SAYI!"),
  spill: () => new CellError("#TAŞMA!"),
  calc: () => new CellError("#HESAPLA!"),
};
// Formülde yazılı hata değerleri (Excel'in İngilizce adları da tanınır).
const ERROR_WORDS = { "#DIV/0!": "#BÖL/0!", "#VALUE!": "#DEĞER!", "#NAME?": "#AD?", "#REF!": "#BAŞV!", "#N/A": "#YOK", "#NUM!": "#SAYI!", "#NULL!": "#BOŞ!", "#SPILL!": "#TAŞMA!", "#CALC!": "#HESAPLA!" };
const ERROR_RE = /^#(?:BÖL\/0!|DEĞER!|AD\?|BAŞV!|DÖNGÜ!|YOK|SAYI!|TAŞMA!|HESAPLA!|BOŞ!|DIV\/0!|VALUE!|NAME\?|REF!|N\/A|NUM!|NULL!|SPILL!|CALC!)/;

/** Hatanın kısa Türkçe açıklaması (hücre ipucu ve formül çubuğu). */
export const ERROR_HINTS = {
  "#BÖL/0!": "Sıfıra ya da boş hücreye bölme var. EĞERHATA ile boş gösterebilirsiniz.",
  "#DEĞER!": "Formülde sayı beklenen yerde metin var ya da aralıklar eşit değil.",
  "#AD?": "İşlev ya da ad tanınmadı. Yazımı ve metinlerin tırnak içinde olduğunu denetleyin.",
  "#BAŞV!": "Formülün başvurduğu hücre silinmiş ya da tablonun dışında.",
  "#DÖNGÜ!": "Formül dolaylı olarak kendi sonucuna başvuruyor.",
  "#YOK": "Aranan değer bulunamadı. EĞERYOKSA ile yerine metin gösterebilirsiniz.",
  "#SAYI!": "Sonuç hesaplanamadı; sayılar uygun aralıkta değil.",
  "#TAŞMA!": "Sonuç birden çok hücreye yazılacak ama yanındaki hücreler dolu. O hücreleri boşaltın.",
  "#HESAPLA!": "Koşula uyan kayıt yok. FİLTRE'nin son değişkenine boşken görünecek metni yazabilirsiniz.",
  "#BOŞ!": "Aralıklar kesişmiyor.",
};
export const isError = (v) => v instanceof CellError;

/* ---------------------------- sayı ayrıştırma ---------------------------- */

/** Hücreye yazılan metni değere çevirir: "1.250,50" → 1250.5, "%15" → 0.15. */
export function parseLiteral(raw) {
  const text = String(raw ?? "").trim();
  if (text === "") return null;
  const upper = text.toLocaleUpperCase("tr-TR");
  if (upper === "DOĞRU" || upper === "TRUE") return true;
  if (upper === "YANLIŞ" || upper === "FALSE") return false;
  let t = text.replace(/\s|₺|TL$/gi, "");
  let percent = false;
  if (/^%/.test(t) || /%$/.test(t)) { percent = true; t = t.replace(/%/g, ""); }
  let normalized = null;
  if (/^-?\d+$/.test(t)) normalized = t;
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)) normalized = t.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d+,\d+$/.test(t)) normalized = t.replace(",", ".");
  else if (/^-?\d*\.\d+$/.test(t)) normalized = t;
  else if (/^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(t)) normalized = t.replace(/,/g, "");
  if (normalized != null) {
    const n = Number(normalized);
    if (Number.isFinite(n)) return percent ? n / 100 : n;
  }
  // Tarih: 31.12.2026 ya da 2026-12-31 → seri gün (1899-12-30 tabanlı).
  const d1 = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(text);
  const d2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (d1 || d2) {
    const [y, mo, d] = d1 ? [d1[3], d1[2], d1[1]] : [d2[1], d2[2], d2[3]];
    const date = Date.UTC(Number(y), Number(mo) - 1, Number(d));
    if (!Number.isNaN(date)) return { date: Math.round((date - EPOCH) / 86400000) };
  }
  return text;
}
const EPOCH = Date.UTC(1899, 11, 30);
export const serialToDate = (serial) => new Date(EPOCH + serial * 86400000);
export const dateToSerial = (date) => Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - EPOCH) / 86400000);

/* ------------------------------ sözcükleyici ------------------------------ */

const REF_RE = /^(?:(?:'([^']+)'|([A-Za-zÇĞİÖŞÜçğıöşü_][\wÇĞİÖŞÜçğıöşü]*))!)?(\$?[A-Za-z]{1,2}\$?\d{1,5})(?::(\$?[A-Za-z]{1,2}\$?\d{1,5}))?/;
// Tam sütun (A:A, $B:$D) ve tam satır (1:1, $3:$9) aralıkları.
const FULL_RE = /^(?:(?:'([^']+)'|([A-Za-zÇĞİÖŞÜçğıöşü_][\wÇĞİÖŞÜçğıöşü]*))!)?(?:(\$?[A-Za-z]{1,2}):(\$?[A-Za-z]{1,2})|(\$?\d{1,5}):(\$?\d{1,5}))/;

export function tokenize(src, commaDecimal = src.includes(";") || !src.includes("(")) {
  // ";" ayraçlı (Türkçe) formüllerde ya da işlevsiz ifadelerde "1,18" ondalıktır.
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i += 1; continue; }
    if (ch === '"') {
      let j = i + 1;
      let str = "";
      while (j < src.length) {
        if (src[j] === '"' && src[j + 1] === '"') { str += '"'; j += 2; continue; }
        if (src[j] === '"') break;
        str += src[j];
        j += 1;
      }
      if (j >= src.length) throw ERR.value();
      tokens.push({ t: "str", v: str });
      i = j + 1;
      continue;
    }
    const rest = src.slice(i);
    if (ch === "#") {
      const err = ERROR_RE.exec(rest);
      if (err) { tokens.push({ t: "err", v: ERROR_WORDS[err[0]] || err[0] }); i += err[0].length; continue; }
      const prev = tokens[tokens.length - 1];
      if (prev?.t === "ref" && !prev.b && !prev.kind) { prev.spill = true; i += 1; continue; }
      throw ERR.value();
    }
    const full = FULL_RE.exec(rest);
    if (full && !/^[(\wÇĞİÖŞÜçğıöşü.!]/.test(rest.slice(full[0].length))) {
      const kind = full[3] ? "col" : "row";
      tokens.push({ t: "ref", sheet: full[1] || full[2] || null, a: full[3] || full[5], b: full[4] || full[6], kind });
      i += full[0].length;
      continue;
    }
    const num = (commaDecimal ? /^\d+(?:[.,]\d+)?(?:[eE][+-]?\d+)?/ : /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/).exec(rest);
    if (num && !/^[A-Za-z]/.test(rest)) {
      tokens.push({ t: "num", v: Number(num[0].replace(",", ".")) });
      i += num[0].length;
      continue;
    }
    const ref = REF_RE.exec(rest);
    if (ref && !/^[(\wÇĞİÖŞÜçğıöşü.]/.test(rest.slice(ref[0].length))) {
      tokens.push({ t: "ref", sheet: ref[1] || ref[2] || null, a: ref[3], b: ref[4] || null });
      i += ref[0].length;
      continue;
    }
    const word = /^[A-Za-zÇĞİÖŞÜçğıöşü_][\wÇĞİÖŞÜçğıöşü.]*/.exec(rest);
    if (word) {
      tokens.push({ t: "word", v: word[0] });
      i += word[0].length;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (["<>", "<=", ">="].includes(two)) { tokens.push({ t: "op", v: two }); i += 2; continue; }
    if ("{}\\@".includes(ch)) { tokens.push({ t: ch, v: ch }); i += 1; continue; }
    if ("+-*/^&=<>%(),;:".includes(ch)) { tokens.push({ t: ch === "(" || ch === ")" || ch === "," || ch === ";" ? ch : "op", v: ch }); i += 1; continue; }
    throw ERR.value();
  }
  return tokens;
}

/* ------------------------------- ayrıştırıcı ------------------------------- */

const BINARY = {
  "=": 1, "<>": 1, "<": 1, ">": 1, "<=": 1, ">=": 1,
  "&": 2,
  "+": 3, "-": 3,
  "*": 4, "/": 4,
  "^": 5,
};

function parse(tokens) {
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function primary() {
    const tok = next();
    if (!tok) throw ERR.value();
    if (tok.t === "num") return { k: "num", v: tok.v };
    if (tok.t === "str") return { k: "str", v: tok.v };
    if (tok.t === "ref") return { k: "ref", sheet: tok.sheet, a: tok.a, b: tok.b, kind: tok.kind, ...(tok.spill ? { spill: true } : {}) };
    if (tok.t === "err") return { k: "err", e: new CellError(tok.v) };
    if (tok.t === "@") return { k: "at", e: postfix() };
    if (tok.t === "{") {
      // Dizi sabiti: ";" yeni satır, "," ya da "\\" yeni sütun.
      const rows = [[]];
      for (;;) {
        const item = next();
        let sign = 1;
        let v = item;
        if (item?.t === "op" && (item.v === "-" || item.v === "+")) { sign = item.v === "-" ? -1 : 1; v = next(); }
        if (v?.t === "num") rows[rows.length - 1].push(sign * v.v);
        else if (v?.t === "str") rows[rows.length - 1].push(v.v);
        else if (v?.t === "word" && /^(TRUE|DOĞRU)$/.test(v.v.toLocaleUpperCase("tr-TR"))) rows[rows.length - 1].push(true);
        else if (v?.t === "word" && /^(FALSE|YANLIŞ)$/.test(v.v.toLocaleUpperCase("tr-TR"))) rows[rows.length - 1].push(false);
        else throw ERR.value();
        const sep = next();
        if (sep?.t === "}") break;
        if (sep?.t === ";") rows.push([]);
        else if (sep?.t !== "," && sep?.t !== "\\") throw ERR.value();
      }
      if (rows.some((r) => r.length !== rows[0].length)) throw ERR.value();
      return { k: "array", v: arr(rows) };
    }
    if (tok.t === "op" && (tok.v === "-" || tok.v === "+")) {
      const operand = postfix();
      return tok.v === "-" ? { k: "neg", e: operand } : operand;
    }
    if (tok.t === "(") {
      const inner = expr(0);
      if (next()?.t !== ")") throw ERR.value();
      return inner;
    }
    if (tok.t === "word") {
      const upper = tok.v.toLocaleUpperCase("tr-TR");
      if (peek()?.t === "(") {
        next();
        const args = [];
        if (peek()?.t !== ")") {
          for (;;) {
            if (peek()?.t === "," || peek()?.t === ";") args.push({ k: "empty" });
            else args.push(expr(0));
            const sep = next();
            if (sep?.t === ")") break;
            if (sep?.t !== "," && sep?.t !== ";") throw ERR.value();
          }
        } else next();
        return { k: "call", name: upper, args };
      }
      if (upper === "TRUE" || upper === "DOĞRU") return { k: "bool", v: true };
      if (upper === "FALSE" || upper === "YANLIŞ") return { k: "bool", v: false };
      return { k: "name", v: tok.v };
    }
    throw ERR.value();
  }

  function postfix() {
    let node = primary();
    while (peek()?.t === "op" && peek().v === "%") { next(); node = { k: "pct", e: node }; }
    return node;
  }

  function expr(minPrec) {
    let left = postfix();
    for (;;) {
      const tok = peek();
      if (!tok || tok.t !== "op" || !(tok.v in BINARY)) break;
      const prec = BINARY[tok.v];
      if (prec < minPrec) break;
      next();
      const right = expr(tok.v === "^" ? prec : prec + 1);
      left = { k: "bin", op: tok.v, l: left, r: right };
    }
    return left;
  }

  const tree = expr(0);
  if (pos !== tokens.length) throw ERR.value();
  return tree;
}

const astCache = new Map();
export function compile(formula) {
  const src = String(formula).replace(/^=/, "");
  if (astCache.has(src)) return astCache.get(src);
  let ast;
  try {
    ast = parse(tokenize(src));
  } catch (error) {
    ast = { k: "err", e: isError(error) ? error : ERR.value() };
  }
  if (astCache.size > 5000) astCache.clear();
  astCache.set(src, ast);
  return ast;
}

/* ------------------------------- dönüşümler ------------------------------- */

/** Satır listesinden dizi değeri. */
const arr = (rows) => ({ range: true, values: rows.flat(), rows: rows.length, cols: rows[0]?.length || 0 });
const isMany = (v) => Boolean(v && v.range && v.values.length > 1);
const isDateVal = (v) => Boolean(v && typeof v === "object" && "date" in v);

const toNumber = (v) => {
  if (isError(v)) throw v;
  if (v == null || v === "") return 0;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "object" && "date" in v) return v.date;
  const parsed = parseLiteral(v);
  if (typeof parsed === "number") return parsed;
  if (parsed && typeof parsed === "object" && "date" in parsed) return parsed.date;
  throw ERR.value();
};
const toText = (v) => {
  if (isError(v)) throw v;
  if (v == null) return "";
  if (typeof v === "boolean") return v ? "DOĞRU" : "YANLIŞ";
  if (typeof v === "number") return String(Math.round(v * 1e10) / 1e10).replace(".", ",");
  if (typeof v === "object" && "date" in v) return serialToDate(v.date).toLocaleDateString("tr-TR", { timeZone: "UTC" });
  return String(v);
};
const toBool = (v) => {
  if (isError(v)) throw v;
  if (typeof v === "boolean") return v;
  if (v == null || v === "") return false;
  if (typeof v === "string") {
    const u = v.toLocaleUpperCase("tr-TR");
    if (u === "DOĞRU" || u === "TRUE") return true;
    if (u === "YANLIŞ" || u === "FALSE") return false;
    throw ERR.value();
  }
  return toNumber(v) !== 0;
};
const flat = (args) => args.flatMap((a) => (a && a.range ? a.values : [a]));
const numbersOf = (args) => {
  // Aralıktaki metin ve boşlar atlanır; doğrudan yazılan değerler sayıya çevrilir.
  const out = [];
  for (const a of args) {
    if (a && a.range) {
      for (const v of a.values) {
        if (isError(v)) throw v;
        if (typeof v === "number") out.push(v);
        else if (v && typeof v === "object" && "date" in v) out.push(v.date);
      }
    } else if (a !== undefined) out.push(toNumber(a));
  }
  return out;
};

/** "<10", ">=5", "<>x", "Ali" gibi koşul ölçütü. */
function criterion(raw) {
  if (typeof raw === "number" || typeof raw === "boolean") return (v) => v === raw || (typeof v === "number" && v === Number(raw));
  const text = toText(raw);
  const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(text);
  const op = m[1] || "=";
  const target = parseLiteral(m[2]);
  const isNum = typeof target === "number";
  return (v) => {
    if (isNum) {
      if (typeof v !== "number") return op === "<>";
      switch (op) {
        case "<": return v < target;
        case ">": return v > target;
        case "<=": return v <= target;
        case ">=": return v >= target;
        case "<>": return v !== target;
        default: return v === target;
      }
    }
    const a = toText(v ?? "").toLocaleLowerCase("tr-TR");
    const b = String(m[2]).toLocaleLowerCase("tr-TR");
    const pattern = new RegExp(`^${b.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`);
    return op === "<>" ? !pattern.test(a) : pattern.test(a);
  };
}

// Excel gibi yarımları sıfırdan uzağa yuvarlar; 1.005 → 1.01 (ikili kayan nokta
// yüzünden çarpma yöntemi 1.00 veriyordu), negatif basamak (YUVARLA(1234; -2)) da olur.
const round = (n, d = 0) => {
  if (!Number.isFinite(n)) return n;
  const digits = Math.trunc(d);
  const shifted = Math.round(Number(`${Math.abs(n)}e${digits}`));
  const out = Number(`${shifted}e${-digits}`) * Math.sign(n);
  return Number.isFinite(out) ? out || 0 : n;
};
/** AŞAĞIYUVARLA / YUKARIYUVARLA: ondalık kaydırma metinle yapılır (4,35·100 = 434,99… hatası olmaz). */
const roundDir = (n, d, up) => {
  const digits = Math.trunc(d);
  const x = Number(Number(`${Math.abs(n)}e${digits}`).toPrecision(15));
  const out = Number(`${up ? Math.ceil(x) : Math.floor(x)}e${-digits}`) * Math.sign(n);
  return Number.isFinite(out) ? out || 0 : n;
};

/** METNEÇEVİR/TEXT için sade biçimleyici: sayı (0, 0.00, #,##0), yüzde ve tarih. */
function textFormat(x, fmt) {
  const f = fmt.trim();
  if (!f) return toText(x);
  const isDate = /[dmy]/i.test(f.replace(/"[^"]*"/g, "")) && !/[#0]/.test(f.replace(/"[^"]*"/g, "").replace(/[dmy]/gi, ""));
  if (isDate) {
    const d = serialToDate(toNumber(x));
    const pad = (n) => String(n).padStart(2, "0");
    return f.replace(/yyyy|yy|dd|d|mm|m/gi, (t) => {
      const k = t.toLowerCase();
      if (k === "yyyy") return String(d.getUTCFullYear());
      if (k === "yy") return pad(d.getUTCFullYear() % 100);
      if (k === "dd") return pad(d.getUTCDate());
      if (k === "d") return String(d.getUTCDate());
      if (k === "mm") return pad(d.getUTCMonth() + 1);
      return String(d.getUTCMonth() + 1);
    });
  }
  let n = toNumber(x);
  const percent = f.includes("%");
  if (percent) n *= 100;
  // Hem "0.00" (Excel) hem "0,00" (Türkçe) yazımı: son ayraçtan sonraki sıfırlar ondalıktır.
  const m = /[.,](0+)[^0]*$/.exec(f.replace(/%/g, ""));
  const digits = m && !/^#?[.,]##0$/.test(f.replace(/%/g, "")) ? m[1].length : 0;
  const grouping = /#[.,]##0/.test(f);
  const body = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: grouping }).format(n);
  return percent ? `%${body}` : body;
}

/** En küçük / en büyük; bütün değerler tarihse sonuç da tarihtir. */
function extreme(args, better) {
  let best = null;
  let allDates = true;
  for (const a of args) {
    for (const v of a && a.range ? a.values : [a]) {
      if (isError(v)) throw v;
      let n;
      if (a && a.range) { if (typeof v === "number") n = v; else if (isDateVal(v)) n = v.date; else continue; } else n = toNumber(v);
      if (!isDateVal(v)) allDates = false;
      if (best == null || better(n, best)) best = n;
    }
  }
  if (best == null) return 0;
  return allDates ? { date: best } : best;
}
/** VE / YADA: aralıktaki metin ve boşlar atlanır; hiç mantıksal değer yoksa #DEĞER!. */
function logicals(args) {
  const out = [];
  for (const a of args) {
    if (a && a.range) {
      for (const v of a.values) {
        if (isError(v)) throw v;
        if (v == null || v === "" || typeof v === "string") continue;
        out.push(toBool(v));
      }
    } else out.push(toBool(a));
  }
  if (!out.length) throw ERR.value();
  return out;
}
const isEmptyArg = (node) => !node || node.k === "empty";
/** Diziyse öğe öğe, değilse tek kez uygular (EĞER, EĞERHATA …). */
const each = (v, fn) => (isMany(v) ? { range: true, rows: v.rows, cols: v.cols, values: v.values.map((x, i) => { try { return fn(x, i); } catch (e) { if (isError(e)) return e; throw e; } }) } : fn(v && v.range ? v.values[0] : v, null));
const pick = (v, i, like) => { if (i == null || !v || !v.range) return v && v.range && !isMany(v) ? v.values[0] : v; if (v.rows === like.rows && v.cols === like.cols) return v.values[i]; if (v.rows === like.rows && v.cols === 1) return v.values[Math.floor(i / like.cols)]; if (v.rows === 1 && v.cols === like.cols) return v.values[i % like.cols]; return v.values.length === 1 ? v.values[0] : ERR.na(); };
/** Bağımsız değişken bir kez hesaplanır; hata varsa ilk istendiğinde fırlatılır. */
const once = (node, raw) => { let done = false; let v; let err; return () => { if (!done) { done = true; try { v = raw(node); } catch (e) { if (!isError(e)) throw e; err = e; } } if (err) throw err; return v; }; };

/* --------------------------------- işlevler -------------------------------- */

// lazy: bağımsız değişkenleri kendisi hesaplar (EĞER, EĞERHATA …).
export const FUNCTIONS = {
  SUM: { tr: "TOPLA", hint: "TOPLA(A1:A10) — sayıları toplar", fn: (a) => numbersOf(a).reduce((s, n) => s + n, 0) },
  AVERAGE: { tr: "ORTALAMA", hint: "ORTALAMA(B2:B20) — ortalama", fn: (a) => { const n = numbersOf(a); if (!n.length) throw ERR.div0(); return n.reduce((s, x) => s + x, 0) / n.length; } },
  MIN: { tr: "MİN", hint: "MİN(A1:A9) — en küçük", fn: (a) => extreme(a, (x, y) => x < y) },
  MAX: { tr: "MAK", hint: "MAK(A1:A9) — en büyük", fn: (a) => extreme(a, (x, y) => x > y) },
  COUNT: { tr: "BAĞ_DEĞ_SAY", hint: "BAĞ_DEĞ_SAY(A:A) — sayı içeren hücre sayısı", fn: (a) => flat(a).filter((v) => typeof v === "number" || (v && typeof v === "object" && "date" in v)).length },
  COUNTA: { tr: "BAĞ_DEĞ_DOLU_SAY", hint: "BAĞ_DEĞ_DOLU_SAY(A1:A9) — dolu hücre sayısı", fn: (a) => flat(a).filter((v) => v != null && v !== "").length },
  COUNTBLANK: { tr: "BOŞLUKSAY", hint: "BOŞLUKSAY(A1:A9) — boş hücre sayısı", fn: (a) => flat(a).filter((v) => v == null || v === "").length },
  ROUND: { tr: "YUVARLA", hint: "YUVARLA(A1; 2) — basamağa yuvarlar", fn: ([x, d]) => round(toNumber(x), d === undefined ? 0 : toNumber(d)) },
  ROUNDUP: { tr: "YUKARIYUVARLA", hint: "YUKARIYUVARLA(A1; 0)", fn: ([x, d]) => roundDir(toNumber(x), d === undefined ? 0 : toNumber(d), true) },
  ROUNDDOWN: { tr: "AŞAĞIYUVARLA", hint: "AŞAĞIYUVARLA(A1; 0)", fn: ([x, d]) => roundDir(toNumber(x), d === undefined ? 0 : toNumber(d), false) },
  INT: { tr: "TAMSAYI", hint: "TAMSAYI(A1) — aşağı tam sayı", fn: ([x]) => Math.floor(toNumber(x)) },
  ABS: { tr: "MUTLAK", hint: "MUTLAK(A1)", fn: ([x]) => Math.abs(toNumber(x)) },
  SQRT: { tr: "KAREKÖK", hint: "KAREKÖK(A1)", fn: ([x]) => { const n = toNumber(x); if (n < 0) throw ERR.num(); return Math.sqrt(n); } },
  POWER: { tr: "KUVVET", hint: "KUVVET(2; 10)", fn: ([x, y]) => toNumber(x) ** toNumber(y) },
  MOD: { tr: "MOD", hint: "MOD(10; 3) — bölümden kalan", fn: ([x, y]) => { const d = toNumber(y); if (!d) throw ERR.div0(); const n = toNumber(x); return n - d * Math.floor(n / d); } },
  PRODUCT: { tr: "ÇARPIM", hint: "ÇARPIM(A1:A3)", fn: (a) => numbersOf(a).reduce((s, n) => s * n, 1) },
  IF: {
    tr: "EĞER", hint: "EĞER(A1>10; \"Yüksek\"; \"Düşük\")", lazy: true,
    // Boş bırakılan dal (EĞER(A1;;"x")) Excel gibi 0; hiç yazılmayan dal DOĞRU/YANLIŞ verir.
    fn: (args, ev, raw) => {
      const cond = raw(args[0]);
      const yes = args[1] ? once(args[1], raw) : null;
      const no = args[2] ? once(args[2], raw) : null;
      if (!isMany(cond)) {
        const ok = toBool(cond && cond.range ? cond.values[0] : cond);
        const branch = ok ? yes : no;
        if (!branch) return ok;
        const v = branch();
        return v === undefined ? 0 : v;
      }
      return each(cond, (c, i) => { const ok = toBool(c); const branch = ok ? yes : no; if (!branch) return ok; const v = pick(branch(), i, cond); if (isError(v)) throw v; return v === undefined ? 0 : v; });
    },
  },
  IFERROR: {
    tr: "EĞERHATA", hint: "EĞERHATA(A1/B1; 0)", lazy: true,
    fn: (args, ev, raw) => {
      const other = () => { const v = args[1] ? ev(args[1]) : ""; return v === undefined ? 0 : v; };
      let v;
      try { v = raw(args[0]); } catch (e) { if (isError(e)) return other(); throw e; }
      return each(v, (x) => (isError(x) ? other() : x));
    },
  },
  AND: { tr: "VE", hint: "VE(A1>0; B1>0)", fn: (a) => logicals(a).every(Boolean) },
  OR: { tr: "YADA", hint: "YADA(A1>0; B1>0)", fn: (a) => logicals(a).some(Boolean) },
  NOT: { tr: "DEĞİL", hint: "DEĞİL(A1)", fn: ([x]) => !toBool(x) },
  TRUE: { tr: "DOĞRU", hint: "DOĞRU() — mantıksal doğru", fn: () => true },
  FALSE: { tr: "YANLIŞ", hint: "YANLIŞ() — mantıksal yanlış", fn: () => false },
  SUMIF: {
    tr: "ETOPLA", hint: "ETOPLA(A2:A20; \"Ödendi\"; C2:C20) — koşula uyanları toplar",
    fn: ([range, crit, sumRange]) => {
      const test = criterion(crit);
      const values = range?.values || [];
      const sums = sumRange?.values || values;
      return values.reduce((s, v, i) => (test(v) && typeof sums[i] === "number" ? s + sums[i] : s), 0);
    },
  },
  COUNTIF: { tr: "EĞERSAY", hint: "EĞERSAY(B2:B30; \">=50\")", fn: ([range, crit]) => { const test = criterion(crit); return (range?.values || []).filter(test).length; } },
  AVERAGEIF: {
    tr: "EĞERORTALAMA", hint: "EĞERORTALAMA(A2:A9; \"Gol\"; B2:B9)",
    fn: ([range, crit, avgRange]) => {
      const test = criterion(crit);
      const values = range?.values || [];
      const nums = avgRange?.values || values;
      const picked = values.map((v, i) => (test(v) && typeof nums[i] === "number" ? nums[i] : null)).filter((n) => n != null);
      if (!picked.length) throw ERR.div0();
      return picked.reduce((s, n) => s + n, 0) / picked.length;
    },
  },
  VLOOKUP: {
    tr: "DÜŞEYARA", hint: "DÜŞEYARA(\"Ali\"; A2:C20; 3; YANLIŞ) — tabloda arar",
    fn: ([needle, table, col, approx]) => {
      if (!table?.range) throw ERR.value();
      const c = Math.floor(toNumber(col)) - 1;
      if (c < 0 || c >= table.cols) throw ERR.ref();
      const first = Array.from({ length: table.rows }, (_, r) => table.values[r * table.cols]);
      return table.values[tableIndex(needle, first, approx) * table.cols + c] ?? "";
    },
  },
  CONCAT: { tr: "ARALIKBİRLEŞTİR", hint: "ARALIKBİRLEŞTİR(A1:C1) — metinleri birleştirir", fn: (a) => flat(a).map(toText).join("") },
  TEXTJOIN: { tr: "METİNBİRLEŞTİR", hint: "METİNBİRLEŞTİR(\", \"; DOĞRU; A1:A5)", fn: ([sep, skip, ...rest]) => flat(rest).map(toText).filter((t) => !toBool(skip ?? false) || t !== "").join(toText(sep)) },
  TEXT: {
    tr: "METNEÇEVİR", hint: "METNEÇEVİR(A1; \"#.##0,00\") — sayıyı/tarihi biçimli metne çevirir",
    fn: ([x, fmt]) => textFormat(x, toText(fmt ?? "")),
  },
  LEN: { tr: "UZUNLUK", hint: "UZUNLUK(A1)", fn: ([x]) => toText(x).length },
  UPPER: { tr: "BÜYÜKHARF", hint: "BÜYÜKHARF(A1)", fn: ([x]) => toText(x).toLocaleUpperCase("tr-TR") },
  LOWER: { tr: "KÜÇÜKHARF", hint: "KÜÇÜKHARF(A1)", fn: ([x]) => toText(x).toLocaleLowerCase("tr-TR") },
  TRIM: { tr: "KIRP", hint: "KIRP(A1) — fazla boşlukları siler", fn: ([x]) => toText(x).trim().replace(/\s+/g, " ") },
  LEFT: { tr: "SOLDAN", hint: "SOLDAN(A1; 3)", fn: ([x, n]) => toText(x).slice(0, n === undefined ? 1 : toNumber(n)) },
  RIGHT: { tr: "SAĞDAN", hint: "SAĞDAN(A1; 3)", fn: ([x, n]) => { const t = toText(x); const k = n === undefined ? 1 : toNumber(n); return k ? t.slice(-k) : ""; } },
  TODAY: { tr: "BUGÜN", hint: "BUGÜN() — bugünün tarihi", fn: () => ({ date: dateToSerial(new Date()) }) },
  NOW: { tr: "ŞİMDİ", hint: "ŞİMDİ() — tarih ve saat", fn: () => { const d = new Date(); return { date: dateToSerial(d) + (d.getHours() * 60 + d.getMinutes()) / 1440 }; } },
  DATE: { tr: "TARİH", hint: "TARİH(2026; 12; 31)", fn: ([y, m, d]) => ({ date: Math.round((Date.UTC(toNumber(y), toNumber(m) - 1, toNumber(d)) - EPOCH) / 86400000) }) },
  YEAR: { tr: "YIL", hint: "YIL(A1)", fn: ([x]) => serialToDate(toNumber(x)).getUTCFullYear() },
  MONTH: { tr: "AY", hint: "AY(A1)", fn: ([x]) => serialToDate(toNumber(x)).getUTCMonth() + 1 },
  DAY: { tr: "GÜN", hint: "GÜN(A1)", fn: ([x]) => serialToDate(toNumber(x)).getUTCDate() },
  DAYS: { tr: "GÜNSAY", hint: "GÜNSAY(bitiş; başlangıç) — iki tarih arası gün", fn: ([end, start]) => toNumber(end) - toNumber(start) },
  RANK: {
    tr: "RANK", alias: ["RANK.EQ", "RANK.EŞİT"], args: ["sayı", "başv", "[sıralama]"], hint: "RANK(B2; B2:B20) — sıralamadaki yeri (büyükten küçüğe)",
    fn: ([x, range, order]) => { const n = toNumber(x); const list = numbersOf([range]); const asc = order !== undefined && toNumber(order) !== 0; return list.filter((v) => (asc ? v < n : v > n)).length + 1; },
  },
  MEDIAN: { tr: "ORTANCA", hint: "ORTANCA(A1:A9)", fn: (a) => { const n = numbersOf(a).sort((x, y) => x - y); if (!n.length) throw ERR.num(); const m = Math.floor(n.length / 2); return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2; } },
  // ----- çok koşullu toplama / sayma -----
  SUMIFS: {
    tr: "ÇOKETOPLA", hint: "ÇOKETOPLA(C2:C20; A2:A20; \"Ali\"; B2:B20; \">5\") — tüm koşullara uyanları toplar",
    args: ["toplam_aralığı", "ölçüt_aralığı1", "ölçüt1", "…"],
    fn: ([sumRange, ...pairs]) => { const sums = vals(sumRange); const ok = multiMatch(pairs, sums.length); return sums.reduce((s, v, i) => (ok(i) && typeof v === "number" ? s + v : s), 0); },
  },
  COUNTIFS: {
    tr: "ÇOKEĞERSAY", hint: "ÇOKEĞERSAY(A2:A20; \"Ali\"; B2:B20; \">5\") — tüm koşullara uyanları sayar",
    args: ["ölçüt_aralığı1", "ölçüt1", "…"],
    fn: (pairs) => { const n = vals(pairs[0]).length; const ok = multiMatch(pairs, n); let c = 0; for (let i = 0; i < n; i += 1) if (ok(i)) c += 1; return c; },
  },
  AVERAGEIFS: {
    tr: "ÇOKEĞERORTALAMA", hint: "ÇOKEĞERORTALAMA(C2:C20; A2:A20; \"Ali\")",
    args: ["ortalama_aralığı", "ölçüt_aralığı1", "ölçüt1", "…"],
    fn: ([avgRange, ...pairs]) => { const nums = vals(avgRange); const ok = multiMatch(pairs, nums.length); const picked = nums.filter((v, i) => ok(i) && typeof v === "number"); if (!picked.length) throw ERR.div0(); return picked.reduce((s, x) => s + x, 0) / picked.length; },
  },
  MAXIFS: { tr: "ÇOKEĞERMAK", hint: "ÇOKEĞERMAK(C2:C20; A2:A20; \"Ali\")", args: ["maks_aralığı", "ölçüt_aralığı1", "ölçüt1", "…"], fn: ([r, ...pairs]) => { const v = vals(r); const ok = multiMatch(pairs, v.length); const n = v.filter((x, i) => ok(i) && typeof x === "number"); return n.length ? Math.max(...n) : 0; } },
  MINIFS: { tr: "ÇOKEĞERMİN", hint: "ÇOKEĞERMİN(C2:C20; A2:A20; \"Ali\")", args: ["min_aralığı", "ölçüt_aralığı1", "ölçüt1", "…"], fn: ([r, ...pairs]) => { const v = vals(r); const ok = multiMatch(pairs, v.length); const n = v.filter((x, i) => ok(i) && typeof x === "number"); return n.length ? Math.min(...n) : 0; } },
  SUMPRODUCT: {
    tr: "TOPLA.ÇARPIM", hint: "TOPLA.ÇARPIM(A2:A9; B2:B9) — karşılıklı çarpımların toplamı", args: ["dizi1", "[dizi2]", "…"],
    fn: (arrays) => { const lists = arrays.map(vals); const n = lists[0]?.length || 0; if (lists.some((l) => l.length !== n)) throw ERR.value(); let s = 0; for (let i = 0; i < n; i += 1) s += lists.reduce((p, l) => p * (typeof l[i] === "number" ? l[i] : typeof l[i] === "boolean" ? Number(l[i]) : 0), 1); return s; },
  },
  // ----- arama -----
  HLOOKUP: {
    tr: "YATAYARA", hint: "YATAYARA(\"Ocak\"; A1:M3; 2; YANLIŞ) — ilk satırda arar", args: ["aranan_değer", "tablo_dizisi", "satır_indis_sayısı", "[aralık_bak]"],
    fn: ([needle, table, row, approx]) => {
      if (!table?.range) throw ERR.value();
      const r = Math.floor(toNumber(row)) - 1;
      if (r < 0 || r >= table.rows) throw ERR.ref();
      const first = table.values.slice(0, table.cols);
      const i = tableIndex(needle, first, approx);
      return table.values[r * table.cols + i] ?? "";
    },
  },
  MATCH: {
    tr: "KAÇINCI", hint: "KAÇINCI(\"Ali\"; A2:A20; 0) — değerin aralıktaki sırası", args: ["aranan_değer", "aranan_dizi", "[eşleştir_tür]"],
    fn: ([needle, range, type]) => lookupIndex(needle, vals(range), type === undefined ? 1 : toNumber(type)) + 1,
  },
  INDEX: {
    tr: "İNDİS", hint: "İNDİS(A2:C20; 3; 2) — aralıktaki satır/sütundaki değer", args: ["dizi", "satır_sayısı", "[sütun_sayısı]"],
    fn: ([range, row, col]) => {
      if (!range?.range) { if ((row === undefined || toNumber(row) <= 1) && (col === undefined || toNumber(col) <= 1)) return range; throw ERR.ref(); }
      let r = row === undefined || row === null ? 0 : Math.floor(toNumber(row));
      let c = col === undefined || col === null ? 0 : Math.floor(toNumber(col));
      // Tek satırlı aralıkta tek sayı sütun sırası sayılır.
      if (range.rows === 1 && (col === undefined || col === null)) { c = r; r = 1; }
      if (r < 0 || c < 0 || r > range.rows || c > range.cols) throw ERR.ref();
      if (range.rows === 1 && !r) r = 1;
      if (range.cols === 1 && !c) c = 1;
      // 0 ya da boş: bütün satır / sütun.
      if (!r && !c) return range;
      if (!c) return arr([range.values.slice((r - 1) * range.cols, r * range.cols)]);
      if (!r) return arr(Array.from({ length: range.rows }, (_, i) => [range.values[i * range.cols + c - 1]]));
      return range.values[(r - 1) * range.cols + (c - 1)] ?? "";
    },
  },
  XLOOKUP: {
    tr: "ÇAPRAZARA", hint: "ÇAPRAZARA(\"Ali\"; A2:A20; C2:C20; \"Yok\") — arar ve karşılığını verir", args: ["aranan_değer", "aranan_dizi", "döndürülen_dizi", "[bulunamıyorsa]", "[eşleştirme_modu]", "[arama_modu]"],
    lazy: true,
    fn: (args, ev, evRaw) => {
      const needles = evRaw(args[0]);
      const lookArr = evRaw(args[1]);
      const look = vals(lookArr);
      const ret = evRaw(args[2]);
      const rv = vals(ret);
      const mode = args[4] && args[4].k !== "empty" ? toNumber(ev(args[4])) : 0;
      const search = args[5] && args[5].k !== "empty" ? toNumber(ev(args[5])) : 1;
      const across = Boolean(lookArr?.range && lookArr.rows === 1 && lookArr.cols > 1);
      const many = isMany(needles);
      return each(needles, (needle) => {
        if (isError(needle)) throw needle;
        const i = xIndex(needle, look, mode, search);
        if (i < 0) { if (!isEmptyArg(args[3])) return ev(args[3]); throw ERR.na(); }
        if (ret?.range && !across && ret.rows === look.length && ret.cols > 1) return many ? rv[i * ret.cols] : arr([rv.slice(i * ret.cols, (i + 1) * ret.cols)]);
        if (ret?.range && across && ret.cols === look.length && ret.rows > 1) return many ? rv[i] : arr(Array.from({ length: ret.rows }, (_, r) => [rv[r * ret.cols + i]]));
        return rv[i] ?? "";
      });
    },
  },
  CHOOSE: { tr: "ELEMAN", hint: "ELEMAN(2; \"a\"; \"b\"; \"c\")", args: ["indis_sayısı", "değer1", "[değer2]", "…"], lazy: true, fn: (args, ev, raw) => { const i = Math.floor(toNumber(ev(args[0]))); if (i < 1 || i >= args.length) throw ERR.value(); return raw(args[i]); } },
  ROWS: { tr: "SATIRSAY", hint: "SATIRSAY(A1:B10)", args: ["dizi"], fn: ([r]) => (r?.range ? r.rows : 1) },
  COLUMNS: { tr: "SÜTUNSAY", hint: "SÜTUNSAY(A1:B10)", args: ["dizi"], fn: ([r]) => (r?.range ? r.cols : 1) },
  // ----- mantıksal -----
  IFS: {
    tr: "ÇOKEĞER", hint: "ÇOKEĞER(A1>=90; \"A\"; A1>=70; \"B\"; DOĞRU; \"C\")", args: ["mantıksal_sınama1", "doğruysa_değer1", "…"], lazy: true,
    fn: (args, ev) => { for (let i = 0; i + 1 < args.length; i += 2) if (toBool(ev(args[i]))) return ev(args[i + 1]); throw ERR.na(); },
  },
  SWITCH: {
    tr: "İLKEŞLEŞEN", hint: "İLKEŞLEŞEN(A1; 1; \"Bir\"; 2; \"İki\"; \"Diğer\")", args: ["ifade", "değer1", "sonuç1", "…", "[varsayılan]"], lazy: true,
    fn: (args, ev) => { const x = ev(args[0]); const norm = (v) => (typeof v === "string" ? v.toLocaleLowerCase("tr-TR") : v && typeof v === "object" && "date" in v ? v.date : v); for (let i = 1; i + 1 < args.length; i += 2) if (norm(ev(args[i])) === norm(x)) return ev(args[i + 1]); if (args.length % 2 === 0) return ev(args[args.length - 1]); throw ERR.na(); },
  },
  IFNA: { tr: "EĞERYOKSA", hint: "EĞERYOKSA(DÜŞEYARA(…); \"Yok\")", args: ["değer", "değer_eğer_yoksa"], lazy: true, fn: (args, ev, raw) => { let v; try { v = raw(args[0]); } catch (e) { if (isError(e) && e.code === "#YOK") return ev(args[1]); throw e; } return each(v, (x) => (isError(x) && x.code === "#YOK" ? ev(args[1]) : x)); } },
  XOR: { tr: "ÖZELVEYA", hint: "ÖZELVEYA(A1>0; B1>0)", fn: (a) => logicals(a).filter(Boolean).length % 2 === 1 },
  ISBLANK: { tr: "EBOŞSA", hint: "EBOŞSA(A1)", args: ["değer"], fn: ([x]) => x == null || x === "" },
  ISNUMBER: { tr: "ESAYIYSA", hint: "ESAYIYSA(A1)", args: ["değer"], fn: ([x]) => typeof x === "number" || isDateVal(x) },
  ISTEXT: { tr: "EMETİNSE", hint: "EMETİNSE(A1)", args: ["değer"], fn: ([x]) => typeof x === "string" && x !== "" },
  ISERROR: { tr: "EHATALIYSA", hint: "EHATALIYSA(A1)", args: ["değer"], lazy: true, fn: (args, ev, raw) => { let v; try { v = raw(args[0]); } catch (e) { if (isError(e)) return true; throw e; } return each(v, (x) => isError(x)); } },
  ISNA: { tr: "EYOKSA", hint: "EYOKSA(A1)", args: ["değer"], lazy: true, fn: (args, ev, raw) => { let v; try { v = raw(args[0]); } catch (e) { if (isError(e)) return e.code === "#YOK"; throw e; } return each(v, (x) => isError(x) && x.code === "#YOK"); } },
  NA: { tr: "YOKSAY", hint: "YOKSAY() — #YOK hatası", args: [], fn: () => { throw ERR.na(); } },
  // ----- metin -----
  CONCATENATE: { tr: "BİRLEŞTİR", hint: "BİRLEŞTİR(A1; \" \"; B1)", fn: (a) => flat(a).map(toText).join("") },
  MID: { tr: "PARÇAAL", hint: "PARÇAAL(A1; 2; 3) — metnin ortasından karakter alır", args: ["metin", "başlangıç_sayısı", "sayı_karakterler"], fn: ([x, s, n]) => { const st = Math.floor(toNumber(s)); const k = Math.floor(toNumber(n)); if (st < 1 || k < 0) throw ERR.value(); return toText(x).slice(st - 1, st - 1 + k); } },
  FIND: { tr: "BUL", hint: "BUL(\"a\"; A1) — büyük/küçük harf duyarlı konum", args: ["bul_metin", "içinde_metin", "[başlangıç_sayısı]"], fn: ([f, t, s]) => { const i = toText(t).indexOf(toText(f), (s === undefined ? 1 : toNumber(s)) - 1); if (i < 0) throw ERR.value(); return i + 1; } },
  SEARCH: { tr: "MBUL", hint: "MBUL(\"a\"; A1) — harf duyarsız konum", args: ["bul_metin", "içinde_metin", "[başlangıç_sayısı]"], fn: ([f, t, s]) => { const i = toText(t).toLocaleLowerCase("tr-TR").indexOf(toText(f).toLocaleLowerCase("tr-TR"), (s === undefined ? 1 : toNumber(s)) - 1); if (i < 0) throw ERR.value(); return i + 1; } },
  SUBSTITUTE: { tr: "YERİNEKOY", hint: "YERİNEKOY(A1; \"eski\"; \"yeni\")", args: ["metin", "eski_metin", "yeni_metin", "[yineleme_sayısı]"], fn: ([t, o, n, k]) => { const text = toText(t); const old = toText(o); if (!old) return text; if (k === undefined) return text.split(old).join(toText(n)); const nth = Math.floor(toNumber(k)); let idx = -1; for (let i = 0; i < nth; i += 1) { idx = text.indexOf(old, idx + 1); if (idx < 0) return text; } return text.slice(0, idx) + toText(n) + text.slice(idx + old.length); } },
  REPLACE: { tr: "DEĞİŞTİR", hint: "DEĞİŞTİR(A1; 1; 3; \"xyz\")", args: ["eski_metin", "başlangıç_sayısı", "sayı_karakterler", "yeni_metin"], fn: ([t, s, n, r]) => { const text = toText(t); const st = Math.floor(toNumber(s)) - 1; return text.slice(0, st) + toText(r) + text.slice(st + Math.floor(toNumber(n))); } },
  VALUE: { tr: "SAYIYAÇEVİR", hint: "SAYIYAÇEVİR(\"1.250,5\")", args: ["metin"], fn: ([x]) => toNumber(x) },
  PROPER: { tr: "YAZIM.DÜZENİ", hint: "YAZIM.DÜZENİ(A1) — her sözcüğün ilk harfi büyük", args: ["metin"], fn: ([x]) => toText(x).toLocaleLowerCase("tr-TR").replace(/(^|[^\p{L}])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase("tr-TR")) },
  REPT: { tr: "YİNELE", hint: "YİNELE(\"*\"; 5)", args: ["metin", "sayı_kere"], fn: ([x, n]) => toText(x).repeat(Math.max(0, Math.min(10000, Math.floor(toNumber(n))))) },
  EXACT: { tr: "ÖZDEŞ", hint: "ÖZDEŞ(A1; B1) — birebir aynı mı", args: ["metin1", "metin2"], fn: ([a, b]) => toText(a) === toText(b) },
  // ----- matematik / istatistik -----
  LARGE: { tr: "BÜYÜK", hint: "BÜYÜK(A1:A20; 2) — k. en büyük", args: ["dizi", "k"], fn: ([r, k]) => { const n = numbersOf([r]).sort((x, y) => y - x); const i = Math.floor(toNumber(k)) - 1; if (i < 0 || i >= n.length) throw ERR.num(); return n[i]; } },
  SMALL: { tr: "KÜÇÜK", hint: "KÜÇÜK(A1:A20; 2) — k. en küçük", args: ["dizi", "k"], fn: ([r, k]) => { const n = numbersOf([r]).sort((x, y) => x - y); const i = Math.floor(toNumber(k)) - 1; if (i < 0 || i >= n.length) throw ERR.num(); return n[i]; } },
  STDEV: { tr: "STDSAPMA", hint: "STDSAPMA(A1:A20) — örnek standart sapma", fn: (a) => { const n = numbersOf(a); if (n.length < 2) throw ERR.div0(); const m = n.reduce((s, x) => s + x, 0) / n.length; return Math.sqrt(n.reduce((s, x) => s + (x - m) ** 2, 0) / (n.length - 1)); } },
  VAR: { tr: "VAR", hint: "VAR(A1:A20) — örnek varyans", fn: (a) => { const n = numbersOf(a); if (n.length < 2) throw ERR.div0(); const m = n.reduce((s, x) => s + x, 0) / n.length; return n.reduce((s, x) => s + (x - m) ** 2, 0) / (n.length - 1); } },
  MODE: { tr: "ENÇOK_OLAN", hint: "ENÇOK_OLAN(A1:A20) — en sık değer", fn: (a) => { const counts = new Map(); let best = null; let top = 1; for (const x of numbersOf(a)) { const c = (counts.get(x) || 0) + 1; counts.set(x, c); if (c > top) { top = c; best = x; } } if (best == null) throw ERR.na(); return best; } },
  CEILING: { tr: "TAVANAYUVARLA", hint: "TAVANAYUVARLA(A1; 5)", args: ["sayı", "[anlam]"], fn: ([x, step]) => { const m = step === undefined ? 1 : toNumber(step); if (!m) return 0; return round(Math.ceil(round(toNumber(x) / m, 10)) * m, 10); } },
  FLOOR: { tr: "TABANAYUVARLA", hint: "TABANAYUVARLA(A1; 5)", args: ["sayı", "[anlam]"], fn: ([x, step]) => { const m = step === undefined ? 1 : toNumber(step); if (!m) throw ERR.div0(); return round(Math.floor(round(toNumber(x) / m, 10)) * m, 10); } },
  TRUNC: { tr: "NSAT", hint: "NSAT(A1; 2) — ondalığı keser", args: ["sayı", "[sayı_rakamlar]"], fn: ([x, d]) => roundDir(toNumber(x), d === undefined ? 0 : toNumber(d), false) },
  SIGN: { tr: "İŞARET", hint: "İŞARET(A1)", args: ["sayı"], fn: ([x]) => Math.sign(toNumber(x)) },
  PI: { tr: "Pİ", hint: "Pİ()", args: [], fn: () => Math.PI },
  RAND: { tr: "S_SAYI_ÜRET", hint: "S_SAYI_ÜRET() — 0-1 arası rastgele", args: [], fn: () => Math.random() },
  RANDBETWEEN: { tr: "RASTGELEARADA", hint: "RASTGELEARADA(1; 100)", args: ["alt", "üst"], fn: ([a, b]) => { const lo = Math.ceil(toNumber(a)); const hi = Math.floor(toNumber(b)); return lo + Math.floor(Math.random() * (hi - lo + 1)); } },
  // ----- tarih / saat -----
  TIME: { tr: "ZAMAN", hint: "ZAMAN(14; 30; 0)", args: ["saat", "dakika", "saniye"], fn: ([h, m, s]) => ({ date: ((toNumber(h) * 3600 + toNumber(m) * 60 + toNumber(s ?? 0)) / 86400) % 1 || 0, time: true }) },
  HOUR: { tr: "SAAT", hint: "SAAT(A1)", args: ["seri_no"], fn: ([x]) => Math.floor(frac(toNumber(x)) * 24 + 1e-9) },
  MINUTE: { tr: "DAKİKA", hint: "DAKİKA(A1)", args: ["seri_no"], fn: ([x]) => Math.floor((frac(toNumber(x)) * 1440 + 1e-7) % 60) },
  SECOND: { tr: "SANİYE", hint: "SANİYE(A1)", args: ["seri_no"], fn: ([x]) => Math.round(frac(toNumber(x)) * 86400) % 60 },
  WEEKDAY: { tr: "HAFTANINGÜNÜ", hint: "HAFTANINGÜNÜ(A1; 2) — 2: Pazartesi=1", args: ["seri_no", "[döndür_tür]"], fn: ([x, t]) => { const d = serialToDate(Math.floor(toNumber(x))).getUTCDay(); const type = t === undefined ? 1 : toNumber(t); if (type === 2) return d === 0 ? 7 : d; if (type === 3) return d === 0 ? 6 : d - 1; return d + 1; } },
  EDATE: { tr: "SERİTARİH", hint: "SERİTARİH(A1; 3) — 3 ay sonrası", args: ["başlangıç_tarihi", "ay_sayısı"], fn: ([x, n]) => ({ date: addMonths(toNumber(x), Math.trunc(toNumber(n)), false) }) },
  EOMONTH: { tr: "SERİAY", hint: "SERİAY(A1; 0) — ayın son günü", args: ["başlangıç_tarihi", "ay_sayısı"], fn: ([x, n]) => ({ date: addMonths(toNumber(x), Math.trunc(toNumber(n)), true) }) },
  NETWORKDAYS: { tr: "TAMİŞGÜNÜ", hint: "TAMİŞGÜNÜ(A1; B1) — iş günü sayısı", args: ["başlangıç_tarihi", "bitiş_tarihi", "[tatiller]"], fn: ([a, b, hol]) => { let s = Math.floor(toNumber(a)); let e = Math.floor(toNumber(b)); const sign = e < s ? -1 : 1; if (sign < 0) [s, e] = [e, s]; const off = new Set(numbersOf(hol === undefined ? [] : [hol]).map(Math.floor)); let n = 0; for (let d = s; d <= e; d += 1) { const w = serialToDate(d).getUTCDay(); if (w !== 0 && w !== 6 && !off.has(d)) n += 1; } return n * sign; } },
  WORKDAY: { tr: "İŞGÜNÜ", hint: "İŞGÜNÜ(A1; 10) — n iş günü sonrası", args: ["başlangıç_tarihi", "gün_sayısı", "[tatiller]"], fn: ([a, k, hol]) => { let d = Math.floor(toNumber(a)); let n = Math.trunc(toNumber(k)); const step = n < 0 ? -1 : 1; const off = new Set(numbersOf(hol === undefined ? [] : [hol]).map(Math.floor)); while (n !== 0) { d += step; const w = serialToDate(d).getUTCDay(); if (w !== 0 && w !== 6 && !off.has(d)) n -= step; } return { date: d }; } },
  DATEDIF: { tr: "ETARİHLİ", hint: "ETARİHLİ(A1; B1; \"Y\") — Y/M/D farkı", args: ["başlangıç_tarihi", "bitiş_tarihi", "birim"], fn: ([a, b, u]) => { const s = serialToDate(Math.floor(toNumber(a))); const e = serialToDate(Math.floor(toNumber(b))); if (e < s) throw ERR.num(); const unit = toText(u).toUpperCase(); const months = (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + e.getUTCMonth() - s.getUTCMonth() - (e.getUTCDate() < s.getUTCDate() ? 1 : 0); if (unit === "Y") return Math.floor(months / 12); if (unit === "M") return months; if (unit === "D") return Math.round((e - s) / 86400000); if (unit === "YM") return months % 12; if (unit === "MD") { const d = e.getUTCDate() - s.getUTCDate(); return d >= 0 ? d : new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), 0)).getUTCDate() + d; } throw ERR.num(); } },
};

// Öğe öğe uygulanan bağımsız değişkenler: aralık verilince sonuç diziye döner.
const LIFTS = {
  all: ["ROUND", "ROUNDUP", "ROUNDDOWN", "INT", "ABS", "SQRT", "POWER", "MOD", "NOT", "TEXT", "LEN", "UPPER", "LOWER", "TRIM", "LEFT", "RIGHT", "DATE", "YEAR", "MONTH", "DAY", "DAYS", "MID", "FIND", "SEARCH", "SUBSTITUTE", "REPLACE", "VALUE", "PROPER", "REPT", "EXACT", "CEILING", "FLOOR", "TRUNC", "SIGN", "TIME", "HOUR", "MINUTE", "SECOND", "WEEKDAY", "EDATE", "EOMONTH", "DATEDIF", "ISBLANK", "ISNUMBER", "ISTEXT"],
  0: ["VLOOKUP", "HLOOKUP", "MATCH", "RANK"],
  1: ["COUNTIF", "SUMIF", "AVERAGEIF", "LARGE", "SMALL"],
};
for (const [where, names] of Object.entries(LIFTS)) for (const n of names) FUNCTIONS[n].lift = where === "all" ? "all" : [Number(where)];
for (const n of ["SUMIFS", "AVERAGEIFS", "MAXIFS", "MINIFS"]) FUNCTIONS[n].lift = [2, 4, 6, 8, 10, 12, 14];
FUNCTIONS.COUNTIFS.lift = [1, 3, 5, 7, 9, 11, 13];

const CATEGORIES = {
  "Matematik": ["SUM", "ROUND", "ROUNDUP", "ROUNDDOWN", "INT", "ABS", "SQRT", "POWER", "MOD", "PRODUCT", "SUMIF", "SUMIFS", "SUMPRODUCT", "CEILING", "FLOOR", "TRUNC", "SIGN", "PI", "RAND", "RANDBETWEEN"],
  "İstatistik": ["AVERAGE", "MIN", "MAX", "COUNT", "COUNTA", "COUNTBLANK", "COUNTIF", "COUNTIFS", "AVERAGEIF", "AVERAGEIFS", "MAXIFS", "MINIFS", "RANK", "MEDIAN", "LARGE", "SMALL", "STDEV", "VAR", "MODE"],
  "Mantıksal": ["IF", "IFERROR", "IFNA", "IFS", "SWITCH", "AND", "OR", "NOT", "XOR", "TRUE", "FALSE"],
  "Arama ve diziler": ["VLOOKUP", "HLOOKUP", "XLOOKUP", "MATCH", "INDEX", "CHOOSE", "ROWS", "COLUMNS"],
  "Metin": ["CONCAT", "CONCATENATE", "TEXTJOIN", "TEXT", "LEN", "UPPER", "LOWER", "TRIM", "LEFT", "RIGHT", "MID", "FIND", "SEARCH", "SUBSTITUTE", "REPLACE", "VALUE", "PROPER", "REPT", "EXACT"],
  "Tarih ve saat": ["TODAY", "NOW", "DATE", "YEAR", "MONTH", "DAY", "DAYS", "TIME", "HOUR", "MINUTE", "SECOND", "WEEKDAY", "EDATE", "EOMONTH", "NETWORKDAYS", "WORKDAY", "DATEDIF"],
  "Bilgi": ["ISBLANK", "ISNUMBER", "ISTEXT", "ISERROR", "ISNA", "NA"],
};
for (const [cat, names] of Object.entries(CATEGORIES)) for (const n of names) FUNCTIONS[n].cat = cat;
const ALIASES = { STDEV: ["STDEV.S", "STDSAPMA.S"], VAR: ["VAR.S"], MODE: ["MODE.SNGL", "ENÇOK_OLAN.TEK"], CEILING: ["CEILING.MATH", "TAVANAYUVARLA.MATEMATİK"], FLOOR: ["FLOOR.MATH", "TABANAYUVARLA.MATEMATİK"] };
for (const [n, list] of Object.entries(ALIASES)) FUNCTIONS[n].alias = list;
Object.assign(FUNCTIONS, extraFunctions({
  ERR, isError, toNumber, toText, toBool, numbersOf, flat, round, colName, serialToDate, EPOCH, arr, parseLiteral,
  vals: (a) => vals(a), lookupKey: (v) => lookupKey(v), cmpKeys: (a, b) => cmpKeys(a, b), xIndex: (...a) => xIndex(...a), lookupIndex: (...a) => lookupIndex(...a),
}));

/* ----------------------- çok koşul ve arama yardımcıları ----------------------- */

function vals(a) { return a && a.range ? a.values : [a]; }
function frac(n) { return n - Math.floor(n); }
function addMonths(serial, n, endOfMonth) {
  const d = serialToDate(Math.floor(serial));
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const day = endOfMonth ? last : Math.min(d.getUTCDate(), last);
  return Math.round((Date.UTC(y, m, day) - EPOCH) / 86400000);
}
/** ÇOKETOPLA/ÇOKEĞERSAY: (aralık; ölçüt) çiftlerinin hepsine uyan indeksler. */
function multiMatch(pairs, length) {
  const tests = [];
  for (let i = 0; i + 1 < pairs.length; i += 2) {
    const list = vals(pairs[i]);
    if (list.length !== length) throw ERR.value();
    tests.push([list, criterion(pairs[i + 1])]);
  }
  if (pairs.length % 2) throw ERR.value();
  return (idx) => tests.every(([list, test]) => test(list[idx]));
}
const lookupKey = (v) => (v == null ? "" : typeof v === "number" ? v : v && typeof v === "object" && "date" in v ? v.date : typeof v === "boolean" ? v : toText(v).toLocaleLowerCase("tr-TR"));
const cmpKeys = (a, b) => (typeof a === typeof b ? (a < b ? -1 : a > b ? 1 : 0) : typeof a === "number" ? -1 : 1);
const wildcard = (pattern) => new RegExp(`^${String(pattern).replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`, "i");
/** KAÇINCI kuralları: 0 tam (joker), 1 küçük ya da eşit (sıralı), −1 büyük ya da eşit (azalan). */
function lookupIndex(needle, list, type) {
  const key = lookupKey(needle);
  if (type === 0 || type === false) {
    const re = typeof key === "string" && /[*?]/.test(key) ? wildcard(key) : null;
    const i = list.findIndex((v) => (re ? re.test(toText(v ?? "")) : lookupKey(v) === key));
    if (i < 0) throw ERR.na();
    return i;
  }
  let best = -1;
  for (let i = 0; i < list.length; i += 1) {
    const k = lookupKey(list[i]);
    if (k === "" || typeof k !== typeof key) continue;
    const c = cmpKeys(k, key);
    if (c === 0) return i;
    if (type > 0 ? c < 0 : c > 0) best = i;
    else break;
  }
  if (best < 0) throw ERR.na();
  return best;
}
/** DÜŞEYARA / YATAYARA: önce tam eşleşme (jokerli), izin varsa sıralı listede yaklaşık. */
function tableIndex(needle, list, approx) {
  // Excel gibi: 4. değişken verilmezse yaklaşık (sıralı) arama.
  const exact = approx === undefined || approx === null ? false : !toBool(approx);
  try { return lookupIndex(needle, list, 0); } catch (e) { if (exact || !isError(e) || (typeof needle === "string" && /[*?]/.test(needle))) throw e; }
  return lookupIndex(needle, list, 1);
}
/** ÇAPRAZARA: eşleştirme 0 tam, −1 tam ya da küçük, 1 tam ya da büyük, 2 joker; arama 1 baştan, −1 sondan. */
function xIndex(needle, list, mode, search) {
  const key = lookupKey(needle);
  const order = search < 0 ? [...list.keys()].reverse() : [...list.keys()];
  if (mode === 2) { const re = wildcard(key); const i = order.find((j) => re.test(toText(list[j] ?? ""))); return i ?? -1; }
  const exact = order.find((j) => lookupKey(list[j]) === key);
  if (exact !== undefined) return exact;
  if (!mode) return -1;
  let best = -1;
  for (const j of order) {
    const k = lookupKey(list[j]);
    if (typeof k !== typeof key || k === "") continue;
    if (mode < 0 ? k < key && (best < 0 || k > lookupKey(list[best])) : k > key && (best < 0 || k < lookupKey(list[best]))) best = j;
  }
  return best;
}

const NAME_INDEX = (() => {
  const map = new Map();
  for (const [en, def] of Object.entries(FUNCTIONS)) {
    map.set(en, def);
    map.set(def.tr.toLocaleUpperCase("tr-TR"), def);
    for (const a of def.alias || []) map.set(a.toLocaleUpperCase("tr-TR"), def);
    // "İ"siz yazımlar da tanınır (MIN, BIRLESTIR …).
    map.set(def.tr.toLocaleUpperCase("tr-TR").replace(/İ/g, "I").replace(/Ğ/g, "G").replace(/Ü/g, "U").replace(/Ş/g, "S").replace(/Ö/g, "O").replace(/Ç/g, "C"), def);
  }
  // Gerçek adlar, noktasız yazım kısaltmalarına karşı önceliklidir.
  for (const [en, def] of Object.entries(FUNCTIONS)) { map.set(en, def); map.set(def.tr.toLocaleUpperCase("tr-TR"), def); }
  return map;
})();

export const FUNCTION_LIST = Object.entries(FUNCTIONS).map(([en, def]) => ({ en, tr: def.tr, hint: def.hint, cat: def.cat || "Matematik", ...(def.args ? { args: def.args } : {}) }));
/** İşlev adı tanınıyor mu? Türkçe / İngilizce ya da eşanlamlı ad kabul edilir. */
export const findFunction = (name) => NAME_INDEX.get(String(name).toLocaleUpperCase("tr-TR")) || null;

/* -------------------------------- hesaplama -------------------------------- */

// Dizi sonucu verebilecek formüller: yalnız bunlar taşma için önceden denenir.
const MAY_SPILL = new Set(["FILTER", "SORT", "SORTBY", "UNIQUE", "SEQUENCE", "RANDARRAY", "TRANSPOSE", "TEXTSPLIT", "FREQUENCY", "ROW", "COLUMN", "OFFSET", "INDIRECT", "XLOOKUP", "INDEX", "CHOOSE", "LET"]);
const spillCache = new WeakMap();
/** Ağaç dizi döndürebilir mi (kaba ama hızlı denetim)? */
function maySpill(node) {
  if (!node || typeof node !== "object") return false;
  if (spillCache.has(node)) return spillCache.get(node);
  let out = false;
  switch (node.k) {
    case "ref": out = Boolean(node.b || node.spill); break;
    case "array": out = node.v.values.length > 1; break;
    case "name": out = true; break;
    case "neg": case "pct": out = maySpill(node.e); break;
    case "bin": out = maySpill(node.l) || maySpill(node.r); break;
    case "call": {
      const def = NAME_INDEX.get(node.name) || NAME_INDEX.get(node.name.replace(/\./g, "_"));
      if (!def) break;
      if (MAY_SPILL.has(def.en)) out = true;
      else if (def.lift === "all") out = node.args.some(maySpill);
      else if (Array.isArray(def.lift)) out = def.lift.some((i) => maySpill(node.args[i]));
      else if (["IF", "IFERROR", "IFNA", "ISERROR", "ISNA"].includes(def.en)) out = node.args.some(maySpill);
      break;
    }
    default:
  }
  spillCache.set(node, out);
  return out;
}
for (const [en, def] of Object.entries(FUNCTIONS)) def.en = en;

// Hücre nesneleri değişmez olduğundan ayrıştırılmış değerleri düzenlemeler
// arasında saklanır: her yazışta 100.000 hücre yeniden çözümlenmez.
const literalCache = new WeakMap();
function literalOf(cell) {
  if (literalCache.has(cell)) return literalCache.get(cell);
  const raw = cell.v;
  let out;
  if (raw == null || raw === "") out = null;
  else if (typeof raw === "string" && raw.charCodeAt(0) === 39) out = raw.slice(1);
  else out = parseLiteral(raw);
  literalCache.set(cell, out);
  return out;
}
const isFormulaText = (raw) => typeof raw === "string" && raw.length > 1 && raw.charCodeAt(0) === 61;
// Sayfanın formül hücreleri ve dolu bölgesi (hücre tablosu değişmediyse yeniden taranmaz).
const scanCache = new WeakMap();
function scanCells(cells) {
  if (scanCache.has(cells)) return scanCache.get(cells);
  const spills = [];
  let rows = 0;
  let cols = 0;
  for (const key in cells) { // eslint-disable-line guard-for-in
    let col = 0;
    let i = 0;
    for (; i < key.length; i += 1) { const c = key.charCodeAt(i); if (c < 65) break; col = col * 26 + c - 64; }
    const row = Number(key.slice(i)) || 0;
    if (row > rows) rows = row;
    if (col > cols) cols = col;
    const raw = cells[key]?.v;
    if (isFormulaText(raw) && maySpill(compile(raw))) spills.push({ key, r: row - 1, c: col - 1 });
  }
  const out = { rows, cols, spills };
  scanCache.set(cells, out);
  return out;
}

const SPILL_ROWS = 20000;
const SPILL_COLS = 200;
const EMPTY_SET = new Set();

/**
 * Çalışma kitabı için hesaplayıcı. value(sheetIndex, "A1") hücrenin sonucunu
 * döner (sayı, metin, mantıksal, { date } ya da CellError). Sonuçlar önbelleğe
 * alınır; veri değişince yeni hesaplayıcı kurulmalıdır.
 *
 * spillAt(si, "A1")  : hücreyi dolduran taşan formül { key, r, c, rows, cols }
 * evaluate(text, si) : hücreye yazmadan formül sonucu (dizi olabilir)
 * filteredRows       : ALTTOPLAM için süzülen satırlar — (si) => Set (dışarıdan verilir)
 */
export function createEvaluator(workbook) {
  const sheets = workbook.sheets;
  const memo = sheets.map(() => new Map());
  const visiting = new Map(); // "si!A1" → sırası
  const sheetIndexByName = new Map(sheets.map((s, i) => [s.name.toLocaleLowerCase("tr-TR"), i]));
  const names = new Map((Array.isArray(workbook.names) ? workbook.names : []).map((n) => [String(n.name).toLocaleUpperCase("tr-TR"), n]));
  const namesBusy = new Set();
  let scopes = [];
  let cur = { row: 0, col: 0 };

  // Uzun bağımlılık zincirleri (ör. 2000 satırlık yürüyen bakiye, en alttaki
  // hücre önce istenince) önceden yığını taşırıp sessizce #DEĞER! veriyordu.
  // Derinlik sınırı aşılınca hesap "ertelenir": istenen hücre en üst düzeyde
  // ayrıca hesaplanıp önbelleğe alınır, sonra bekleyen hesap yeniden denenir.
  const MAX_DEPTH = 180;
  let depth = 0;
  class Defer { constructor(si, key) { this.si = si; this.key = key; } }
  // Taşma denemesi sırasında dışarıdaki bir hesaba geri dönülürse deneme bırakılır.
  class Retreat {}
  let boundary = -1;

  const resolveSheet = (name, current) => {
    if (!name) return current;
    const idx = sheetIndexByName.get(name.toLocaleLowerCase("tr-TR"));
    if (idx === undefined) throw ERR.ref();
    return idx;
  };

  /* ---------------------------- taşan formüller ---------------------------- */

  const spillState = sheets.map(() => null);
  const spillsOf = (si) => {
    if (!spillState[si]) {
      const list = scanCells(sheets[si]?.cells || {}).spills;
      spillState[si] = { pending: new Map(list.map((p) => [p.key, p])), filled: new Map() };
    }
    return spillState[si];
  };
  /** Sonucu hücrelere yayar; engel varsa #TAŞMA!. */
  function placeSpill(si, key, result) {
    const at = parseAddr(key);
    const st = spillsOf(si);
    st.pending.delete(key);
    if (at.row + result.rows > SPILL_ROWS || at.col + result.cols > SPILL_COLS) return ERR.spill();
    const cells = sheets[si].cells;
    const keys = [];
    for (let r = 0; r < result.rows; r += 1) {
      for (let c = 0; c < result.cols; c += 1) {
        if (!r && !c) continue;
        const k = addr(at.col + c, at.row + r);
        const v = cells[k]?.v;
        if ((v != null && v !== "") || st.filled.has(k)) return ERR.spill();
        keys.push(k);
      }
    }
    const origin = { key, r: at.row, c: at.col, rows: result.rows, cols: result.cols };
    keys.forEach((k, i) => { const v = result.values[i + 1]; st.filled.set(k, { v: v === undefined || v === null ? "" : v, origin }); memo[si].delete(k); });
    st.filled.set(key, { v: null, origin });
    return result.values[0] ?? "";
  }
  /** Boş hücrenin değeri: üstündeki/solundaki taşan bir formül dolduruyor olabilir. */
  function emptyValue(si, r, c, key) {
    const st = spillsOf(si);
    if (st.pending.size) {
      for (const p of [...st.pending.values()]) {
        if (p.r > r || p.c > c || !st.pending.has(p.key) || visiting.has(`${si}!${p.key}`)) continue;
        const before = boundary;
        const mark = visiting.size;
        const savedScopes = scopes;
        const savedCur = cur;
        const savedDepth = depth;
        boundary = visiting.size;
        try {
          inner(si, p.key);
          st.pending.delete(p.key);
        } catch (error) {
          if (!(error instanceof Retreat)) throw error;
          [...visiting.keys()].slice(mark).forEach((k) => visiting.delete(k));
          depth = savedDepth;
        } finally { boundary = before; scopes = savedScopes; cur = savedCur; }
      }
    }
    return st.filled.get(key)?.v ?? null;
  }

  /* -------------------------------- hücre değeri -------------------------------- */

  function inner(si, key, pos) {
    const cache = memo[si];
    if (cache.has(key)) return cache.get(key);
    const cell = sheets[si]?.cells?.[key];
    const raw = cell?.v;
    if (raw == null || raw === "") {
      const p = pos || parseAddr(key);
      const v = p ? emptyValue(si, p.row, p.col, key) : null;
      if (!spillState[si]?.pending.size) cache.set(key, v);
      return v;
    }
    if (!isFormulaText(raw)) { const v = literalOf(cell); cache.set(key, v); return v; }
    const token = `${si}!${key}`;
    if (visiting.has(token)) {
      if (visiting.get(token) < boundary) throw new Retreat();
      return ERR.cycle();
    }
    if (depth >= MAX_DEPTH) throw new Defer(si, key);
    visiting.set(token, visiting.size);
    depth += 1;
    const savedCur = cur;
    const savedScopes = scopes;
    scopes = [];
    cur = pos || parseAddr(key) || { row: 0, col: 0 };
    let result;
    try {
      result = evalNode(compile(raw), si);
      if (result && result.range) result = result.values.length > 1 ? placeSpill(si, key, result) : result.values[0] ?? null;
      else if (spillState[si]) spillState[si].pending.delete(key);
      if (typeof result === "number" && !Number.isFinite(result)) result = ERR.num();
      if (result === undefined) result = 0;
    } catch (error) {
      if (error instanceof Defer || error instanceof Retreat) throw error;
      result = isError(error) ? error : ERR.value();
      if (spillState[si]) spillState[si].pending.delete(key);
    } finally {
      visiting.delete(token);
      depth -= 1;
      cur = savedCur;
      scopes = savedScopes;
    }
    cache.set(key, result);
    return result;
  }

  /** En üst düzey: ertelenen hücreleri sırayla (yığın) hesaplar. */
  function topLevel(run, token0) {
    const pending = [];
    const waiting = new Set(token0 ? [token0] : []);
    for (let guard = 0; guard < 200000; guard += 1) {
      const top = pending[pending.length - 1];
      try {
        if (!top) return run();
        inner(top[0], top[1]);
        pending.pop();
        waiting.delete(`${top[0]}!${top[1]}`);
      } catch (error) {
        depth = 0;
        visiting.clear();
        boundary = -1;
        scopes = [];
        if (!(error instanceof Defer)) throw error;
        const token = `${error.si}!${error.key}`;
        // Ertelenen hücre zaten bekliyorsa uzun bir döngüdür.
        if (waiting.has(token)) memo[error.si].set(error.key, ERR.cycle());
        else { pending.push([error.si, error.key]); waiting.add(token); }
      }
    }
    return ERR.cycle();
  }

  function value(si, key) {
    const hit = memo[si]?.get(key);
    if (hit !== undefined) return hit;
    if (!sheets[si]) return null;
    if (depth > 0) return inner(si, key);
    return topLevel(() => inner(si, key), `${si}!${key}`);
  }

  /* ----------------------------------- aralıklar ----------------------------------- */

  // Tam sütun/satır aralığı sayfanın (dolu bölge dahil) boyutuyla sınırlanır.
  const extent = (si) => {
    const sh = sheets[si] || {};
    const used = scanCells(sh.cells || {});
    return { rows: Math.max(Number(sh.rows) || 0, used.rows, 1), cols: Math.max(Number(sh.cols) || 0, used.cols, 1) };
  };

  function rangeFrom(ref) {
    const { si, r1, c1, r2, c2 } = ref;
    if ((c2 - c1 + 1) * (r2 - r1 + 1) > 4000000) throw ERR.ref();
    const values = new Array((r2 - r1 + 1) * (c2 - c1 + 1));
    const cells = sheets[si]?.cells || {};
    const cache = memo[si];
    // Dolu bölgenin dışı (taşan formül yoksa) tek tek sorulmadan boş sayılır.
    const used = scanCells(cells);
    const open = used.spills.length > 0;
    let i = 0;
    const cols = [];
    for (let c = c1; c <= c2; c += 1) cols.push(colName(c));
    for (let r = r1; r <= r2; r += 1) {
      const outside = !open && r >= used.rows;
      for (let c = c1; c <= c2; c += 1) {
        if (outside) { values[i++] = null; continue; }
        const key = cols[c - c1] + (r + 1);
        const cell = cells[key];
        if (cell === undefined && !open) { values[i++] = null; continue; }
        const hit = cache.get(key);
        if (hit !== undefined) values[i++] = hit;
        else if (cell !== undefined && cell.v != null && cell.v !== "" && !isFormulaText(cell.v)) values[i++] = literalOf(cell);
        else values[i++] = inner(si, key, { row: r, col: c });
      }
    }
    return { range: true, values, rows: r2 - r1 + 1, cols: c2 - c1 + 1, ref };
  }

  function refOfNode(node, si) {
    const target = resolveSheet(node.sheet, si);
    if (node.kind === "col") {
      const a = colIndex(node.a.replace(/\$/g, ""));
      const b = colIndex(node.b.replace(/\$/g, ""));
      return { si: target, r1: 0, c1: Math.min(a, b), r2: extent(target).rows - 1, c2: Math.max(a, b) };
    }
    if (node.kind === "row") {
      const a = Number(node.a.replace(/\$/g, "")) - 1;
      const b = Number(node.b.replace(/\$/g, "")) - 1;
      if (a < 0 || b < 0) throw ERR.ref();
      return { si: target, r1: Math.min(a, b), c1: 0, r2: Math.max(a, b), c2: extent(target).cols - 1 };
    }
    const p = parseAddr(node.a);
    if (!p || p.row < 0) throw ERR.ref();
    if (node.spill) {
      const key = addr(p.col, p.row);
      const v = inner(target, key, p);
      if (isError(v)) throw v;
      const o = spillsOf(target).filled.get(key)?.origin;
      if (!o || o.key !== key) throw ERR.ref();
      return { si: target, r1: o.r, c1: o.c, r2: o.r + o.rows - 1, c2: o.c + o.cols - 1 };
    }
    const q = node.b ? parseAddr(node.b) : p;
    if (!q || q.row < 0) throw ERR.ref();
    return { si: target, r1: Math.min(p.row, q.row), c1: Math.min(p.col, q.col), r2: Math.min(Math.max(p.row, q.row), 99998), c2: Math.max(p.col, q.col) };
  }

  const nameNode = (name) => {
    const def = names.get(name.toLocaleUpperCase("tr-TR"));
    if (!def) throw ERR.name();
    return { key: String(def.name).toLocaleUpperCase("tr-TR"), node: compile(def.ref) };
  };
  const withName = (name, fn) => {
    const { key, node } = nameNode(name);
    if (namesBusy.has(key)) throw ERR.cycle();
    namesBusy.add(key);
    try { return fn(node); } finally { namesBusy.delete(key); }
  };

  /** Düğümün gösterdiği hücre bölgesi (SATIR, KAYDIR, ALTTOPLAM …); değer verirse #DEĞER!. */
  function refOf(node, si) {
    if (node.k === "ref") return refOfNode(node, si);
    if (node.k === "at") return refOf(node.e, si);
    if (node.k === "name") return withName(node.v, (n) => refOf(n, 0));
    if (node.k === "call") {
      const def = NAME_INDEX.get(node.name) || NAME_INDEX.get(node.name.replace(/\./g, "_"));
      if (def?.isRef) return def.ref(node.args, (n) => single(evalNode(n, si)), (n) => evalNode(n, si), ctxFor(si));
      const v = evalNode(node, si);
      if (v?.ref) return v.ref;
    }
    throw ERR.value();
  }

  const ctxFor = (si) => ({
    si,
    get row() { return cur.row; },
    get col() { return cur.col; },
    refOf: (node) => refOf(node, si),
    refFromText: (text) => {
      const node = compile(String(text).trim());
      if (node.k !== "ref" && node.k !== "name") throw ERR.ref();
      try { return refOf(node, si); } catch (e) { if (isError(e)) throw ERR.ref(); throw e; }
    },
    rawAt: (s, r, c) => sheets[s]?.cells?.[addr(c, r)]?.v,
    filteredRows: (s) => api.filteredRows?.(s) || EMPTY_SET,
    hiddenRows: (s) => new Set(sheets[s]?.hiddenRows || []),
    eachCell: (ref, fn) => {
      const v = rangeFrom({ ...ref, r2: Math.min(ref.r2, Math.max(extent(ref.si).rows - 1, ref.r1)) });
      const w = v.cols;
      v.values.forEach((x, i) => { const r = ref.r1 + Math.floor(i / w); const c = ref.c1 + (i % w); fn(x, r, c, sheets[ref.si]?.cells?.[addr(c, r)]?.v); });
    },
    call: (name, args) => FUNCTIONS[name].fn(args),
    withScope: (scope, fn) => { scopes = [...scopes, scope]; try { return fn(); } finally { scopes = scopes.slice(0, -1); } },
  });

  /* ------------------------------------ düğümler ------------------------------------ */

  const liftable = (def, i) => def.lift === "all" || (Array.isArray(def.lift) && def.lift.includes(i));
  function callLifted(def, args, ctx) {
    let rows = 1;
    let cols = 1;
    let many = false;
    const plain = args.map((a, i) => {
      if (!a || !a.range || !liftable(def, i)) return a;
      if (a.values.length === 1) return a.values[0];
      many = true;
      rows = Math.max(rows, a.rows);
      cols = Math.max(cols, a.cols);
      return a;
    });
    const guard = (list) => { list.forEach((a, i) => { if (isError(a) && liftable(def, i)) throw a; }); return def.fn(list, ctx); };
    if (!many) return guard(plain);
    const values = new Array(rows * cols);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        try { values[r * cols + c] = guard(plain.map((a, i) => (a && a.range && liftable(def, i) ? cellOf(a, r, c) : a))); } catch (e) { if (!isError(e)) throw e; values[r * cols + c] = e; }
      }
    }
    return { range: true, values, rows, cols };
  }
  /** Dizi öğesi; tek satır/sütunluk dizi öbür boyutta yinelenir, dışarısı #YOK. */
  const cellOf = (a, r, c) => {
    const rr = a.rows === 1 ? 0 : r;
    const cc = a.cols === 1 ? 0 : c;
    return rr < a.rows && cc < a.cols ? a.values[rr * a.cols + cc] : ERR.na();
  };

  function binary(op, l, r) {
    if (isError(l)) throw l;
    if (isError(r)) throw r;
    switch (op) {
      case "+": {
        const n = toNumber(l) + toNumber(r);
        return isDateVal(l) !== isDateVal(r) ? { date: n } : n;
      }
      case "-": {
        const n = toNumber(l) - toNumber(r);
        return isDateVal(l) && !isDateVal(r) && n >= 0 ? { date: n } : n;
      }
      case "*": return toNumber(l) * toNumber(r);
      case "/": { const d = toNumber(r); if (d === 0) throw ERR.div0(); return toNumber(l) / d; }
      case "^": { const n = toNumber(l) ** toNumber(r); if (!Number.isFinite(n)) throw ERR.num(); return n; }
      case "&": return toText(l) + toText(r);
      default: return compare(op, l, r);
    }
  }
  /** İşlemi dizilerde karşılıklı öğelere uygular. */
  function spread(list, fn) {
    if (!list.some(isMany)) return fn(...list.map((v) => (v && v.range ? v.values[0] : v)));
    const rows = Math.max(...list.map((v) => (v?.range ? v.rows : 1)));
    const cols = Math.max(...list.map((v) => (v?.range ? v.cols : 1)));
    const values = new Array(rows * cols);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        try { values[r * cols + c] = fn(...list.map((v) => (v && v.range ? cellOf(v, r, c) : v))); } catch (e) { if (!isError(e)) throw e; values[r * cols + c] = e; }
      }
    }
    return { range: true, values, rows, cols };
  }

  function evalNode(node, si) {
    switch (node.k) {
      case "num": case "str": case "bool": case "array": return node.v;
      case "empty": return undefined;
      case "err": throw node.e;
      case "name": {
        const key = node.v.toLocaleUpperCase("tr-TR");
        for (let i = scopes.length - 1; i >= 0; i -= 1) if (key in scopes[i]) return scopes[i][key];
        return withName(node.v, (n) => evalNode(n, 0));
      }
      case "ref": {
        if (node.b || node.spill) return rangeFrom(refOfNode(node, si));
        const target = resolveSheet(node.sheet, si);
        const pos = parseAddr(node.a);
        if (!pos || pos.row < 0) throw ERR.ref();
        const v = inner(target, addr(pos.col, pos.row), pos);
        if (isError(v)) throw v;
        return v;
      }
      case "at": {
        const v = evalNode(node.e, si);
        if (!isMany(v)) return v;
        if (!v.ref) return v.values[0];
        if (v.cols === 1 && cur.row >= v.ref.r1 && cur.row <= v.ref.r2) return v.values[cur.row - v.ref.r1];
        if (v.rows === 1 && cur.col >= v.ref.c1 && cur.col <= v.ref.c2) return v.values[cur.col - v.ref.c1];
        throw ERR.value();
      }
      case "neg": return spread([evalNode(node.e, si)], (v) => -toNumber(v));
      case "pct": return spread([evalNode(node.e, si)], (v) => toNumber(v) / 100);
      case "bin": return spread([evalNode(node.l, si), evalNode(node.r, si)], (l, r) => binary(node.op, l, r));
      case "call": {
        const def = NAME_INDEX.get(node.name) || NAME_INDEX.get(node.name.replace(/\./g, "_"));
        if (!def) throw ERR.name();
        if (def.isRef) return rangeFrom(refOf(node, si));
        if (def.lazy) return def.fn(node.args, (n) => single(evalNode(n, si)), (n) => evalNode(n, si), ctxFor(si));
        const args = node.args.map((n) => evalNode(n, si));
        return def.lift ? callLifted(def, args, null) : def.fn(args);
      }
      default: throw ERR.value();
    }
  }

  const single = (v) => {
    if (v && v.range) {
      if (v.values.length === 1) { if (isError(v.values[0])) throw v.values[0]; return v.values[0]; }
      throw ERR.value();
    }
    if (isError(v)) throw v;
    return v;
  };

  function compare(op, l, r) {
    // Boş hücre karşısındakinin türüne uyar (0, "" ya da YANLIŞ); yazılı "" ise metindir.
    const blank = (other) => (typeof other === "number" || isDateVal(other) ? 0 : typeof other === "boolean" ? false : "");
    if (l == null) l = blank(r);
    if (r == null) r = blank(l);
    const norm = (v) => (v && typeof v === "object" && "date" in v ? v.date : v);
    let a = norm(l);
    let b = norm(r);
    if (typeof a === "string" && typeof b === "string") {
      a = a.toLocaleLowerCase("tr-TR");
      b = b.toLocaleLowerCase("tr-TR");
    } else if (typeof a !== typeof b) {
      // Excel sırası: sayı < metin < mantıksal; eşitlik yalnız aynı türde.
      if (op === "=" || op === "<>") return op === "<>";
      const rank = (v) => (typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2);
      a = rank(a);
      b = rank(b);
    }
    switch (op) {
      case "=": return a === b;
      case "<>": return a !== b;
      case "<": return a < b;
      case ">": return a > b;
      case "<=": return a <= b;
      default: return a >= b;
    }
  }

  const api = {
    value,
    filteredRows: null,
    spillAt(si, key) {
      value(si, key);
      return spillState[si]?.filled.get(key)?.origin || null;
    },
    evaluate(text, si = 0, pos = null) {
      return topLevel(() => {
        const saved = cur;
        cur = pos || { row: 0, col: 0 };
        depth += 1;
        try { return evalNode(compile(text), si); } catch (e) { if (isError(e)) return e; throw e; } finally { depth -= 1; cur = saved; }
      });
    },
    /** Kitaptaki taşan alan bu sayfada varsa dolu bölgeyi genişletir. */
    spillBounds(si) {
      const st = spillsOf(si);
      let rows = 0;
      let cols = 0;
      for (const p of [...st.pending.values()]) value(si, p.key);
      for (const { origin } of st.filled.values()) { rows = Math.max(rows, origin.r + origin.rows); cols = Math.max(cols, origin.c + origin.cols); }
      return { rows, cols };
    },
  };
  return api;
}

/* ---------------------------- referans kaydırma ---------------------------- */

// Gruplar: 1 dizge · 2 sayfa öneki · 3-6 tam sütun ($A:$B) · 7-10 tam satır ($1:$5) · 11-14 hücre ($A$1) · 15-18 aralığın sonu (:$B$9).
const REF_IN_FORMULA = /("(?:[^"]|"")*")|((?:'[^']+'|[A-Za-zÇĞİÖŞÜçğıöşü_][\wÇĞİÖŞÜçğıöşü]*)!)?(?:(\$?)([A-Za-z]{1,2}):(\$?)([A-Za-z]{1,2})(?![\w(!])|(\$?)(\d{1,5}):(\$?)(\d{1,5})(?![\w(.!])|(\$?)([A-Za-z]{1,2})(\$?)(\d{1,5})(?::(\$?)([A-Za-z]{1,2})(\$?)(\d{1,5}))?(?![\w(]))/g;

/** Ad geçerli mi: harfle başlar, hücre adresi ya da işlev adı değildir. */
export function isValidName(name) {
  const t = String(name || "");
  return /^[A-Za-zÇĞİÖŞÜçğıöşü_][\wÇĞİÖŞÜçğıöşü.]{0,59}$/.test(t) && !/^[A-Za-z]{1,3}\d+$/.test(t) && !/^(R|C|RC|TRUE|FALSE|DOĞRU|YANLIŞ)$/i.test(t);
}

/** Formüldeki adı değiştirir (dizgeler ve sayfa adları dışında). */
export function renameNameInFormula(formula, from, to) {
  if (typeof formula !== "string" || !formula.startsWith("=")) return formula;
  const key = from.toLocaleLowerCase("tr-TR");
  return formula.replace(/"(?:[^"]|"")*"|'[^']+'!|[A-Za-zÇĞİÖŞÜçğıöşü_][\wÇĞİÖŞÜçğıöşü.]*(?:\s*[(!])?/g, (m) => (/^["']/.test(m) || /[(!]$/.test(m) || m.toLocaleLowerCase("tr-TR") !== key ? m : to));
}

/** Formüldeki her başvuruyu fn ile dönüştürür; dizgeler olduğu gibi kalır. */
function mapRefs(formula, fn) {
  return formula.replace(REF_IN_FORMULA, (match, str, sheet, ca1, c1, ca2, c2, ra1, r1, ra2, r2, colAbs, col, rowAbs, row, colAbs2, col2, rowAbs2, row2) => {
    if (str) return str;
    const prefix = sheet || "";
    if (c1) return fn({ kind: "col", match, prefix, sheet, ends: [{ abs: ca1, i: colIndex(c1) }, { abs: ca2, i: colIndex(c2) }] });
    if (r1) return fn({ kind: "row", match, prefix, sheet, ends: [{ abs: ra1, i: Number(r1) - 1 }, { abs: ra2, i: Number(r2) - 1 }] });
    if (col2) return fn({ kind: "range", match, prefix, sheet, ends: [{ colAbs, rowAbs, c: colIndex(col), r: Number(row) - 1 }, { colAbs: colAbs2, rowAbs: rowAbs2, c: colIndex(col2), r: Number(row2) - 1 }] });
    return fn({ kind: "cell", match, prefix, sheet, colAbs, rowAbs, c: colIndex(col), r: Number(row) - 1 });
  });
}
const fullText = (kind, prefix, ends) => `${prefix}${ends.map((e) => `${e.abs}${kind === "col" ? colName(e.i) : e.i + 1}`).join(":")}`;

const cellText = (e) => `${e.colAbs}${colName(e.c)}${e.rowAbs}${e.r + 1}`;

/** Formülü kopyalarken göreli başvuruları kaydırır ($ olanlar sabit kalır). */
export function shiftFormula(formula, dRow, dCol) {
  if (typeof formula !== "string" || !formula.startsWith("=")) return formula;
  return mapRefs(formula, (ref) => {
    if (ref.kind === "range") {
      const ends = ref.ends.map((e) => ({ ...e, c: e.colAbs ? e.c : e.c + dCol, r: e.rowAbs ? e.r : e.r + dRow }));
      return ends.some((e) => e.c < 0 || e.r < 0) ? "#BAŞV!" : `${ref.prefix}${ends.map(cellText).join(":")}`;
    }
    if (ref.kind !== "cell") {
      const d = ref.kind === "col" ? dCol : dRow;
      const ends = ref.ends.map((e) => ({ abs: e.abs, i: e.abs ? e.i : e.i + d }));
      if (ends.some((e) => e.i < 0)) return "#BAŞV!";
      return fullText(ref.kind, ref.prefix, ends);
    }
    const c = ref.colAbs ? ref.c : ref.c + dCol;
    const r = ref.rowAbs ? ref.r : ref.r + dRow;
    if (c < 0 || r < 0) return "#BAŞV!";
    return `${ref.prefix}${ref.colAbs}${colName(c)}${ref.rowAbs}${r + 1}`;
  });
}

/**
 * Satır/sütun eklenip silinince formüllerdeki başvuruları günceller.
 * axis: "row" | "col", at: ilk etkilenen indeks, count: + ekleme / − silme.
 * Yalnız aynı sayfaya (ya da adıyla bu sayfaya) giden başvurular değişir.
 */
export function adjustFormula(formula, axis, at, count, { sameSheet = true, sheetName = "" } = {}) {
  if (typeof formula !== "string" || !formula.startsWith("=")) return formula;
  const lower = sheetName.toLocaleLowerCase("tr-TR");
  return mapRefs(formula, (ref) => {
    const refSheet = ref.sheet ? ref.sheet.slice(0, -1).replace(/^'|'$/g, "").toLocaleLowerCase("tr-TR") : null;
    const affects = refSheet ? refSheet === lower : sameSheet;
    if (!affects) return ref.match;
    if (ref.kind === "range") {
      // Aralık: ucu silinen bölümdeyse kısalır, tamamı silindiyse #BAŞV!.
      const k = axis === "row" ? "r" : "c";
      const [s, e] = ref.ends[0][k] <= ref.ends[1][k] ? ref.ends : [ref.ends[1], ref.ends[0]];
      let a = s[k];
      let b = e[k];
      if (count > 0) { if (a >= at) a += count; if (b >= at) b += count; } else {
        const gone = -count;
        a = a < at ? a : a >= at + gone ? a - gone : at;
        b = b < at ? b : b >= at + gone ? b - gone : at - 1;
        if (b < a) return "#BAŞV!";
      }
      const next = new Map([[s, { ...s, [k]: a }], [e, { ...e, [k]: b }]]);
      return `${ref.prefix}${ref.ends.map((x) => cellText(next.get(x))).join(":")}`;
    }
    if (ref.kind !== "cell") {
      // Tam sütun/satır: yalnız kendi ekseni etkiler; silinen bölüm aralıktan düşülür.
      if ((ref.kind === "col") !== (axis === "col")) return ref.match;
      const [s, e] = ref.ends;
      let a = s.i;
      let b = e.i;
      if (count > 0) {
        if (a >= at) a += count;
        if (b >= at) b += count;
      } else {
        const gone = -count;
        const mapIdx = (idx, isEnd) => {
          if (idx < at) return idx;
          if (idx >= at + gone) return idx - gone;
          return isEnd ? at - 1 : at;
        };
        a = mapIdx(s.i, false);
        b = mapIdx(e.i, true);
        if (b < a) return "#BAŞV!";
      }
      return fullText(ref.kind, ref.prefix, [{ abs: s.abs, i: a }, { abs: e.abs, i: b }]);
    }
    let c = ref.c;
    let r = ref.r;
    const idx = axis === "row" ? r : c;
    let nextIdx = idx;
    if (count > 0 && idx >= at) nextIdx = idx + count;
    if (count < 0) {
      if (idx >= at && idx < at - count) return "#BAŞV!";
      if (idx >= at - count) nextIdx = idx + count;
    }
    if (axis === "row") r = nextIdx; else c = nextIdx;
    return `${ref.prefix}${ref.colAbs}${colName(c)}${ref.rowAbs}${r + 1}`;
  });
}

/* ------------------------------- biçimlendirme ------------------------------- */

const fmtCache = new Map();
const nf = (digits, opts = {}) => {
  const key = `${digits}|${JSON.stringify(opts)}`;
  if (!fmtCache.has(key)) fmtCache.set(key, new Intl.NumberFormat("tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits, ...opts }));
  return fmtCache.get(key);
};

const generalFmts = new Map();
const generalFormat = (grouping) => {
  if (!generalFmts.has(grouping)) generalFmts.set(grouping, new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 10, useGrouping: grouping }));
  return generalFmts.get(grouping);
};
const pad2 = (n) => String(n).padStart(2, "0");
const timeText = (serial, seconds = false) => {
  const total = Math.round(frac(serial) * 86400);
  const h = Math.floor(total / 3600) % 24;
  const m = Math.floor((total % 3600) / 60);
  return `${pad2(h)}:${pad2(m)}${seconds ? `:${pad2(total % 60)}` : ""}`;
};
const dateText = (serial, long = false) => {
  const d = serialToDate(Math.floor(serial + 1e-9));
  return long
    ? d.toLocaleDateString("tr-TR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })
    : d.toLocaleDateString("tr-TR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
};

/** Sayı biçimleri (araç çubuğu ve Hücreleri Biçimlendir). */
export const NUMBER_FORMATS = [
  ["general", "Genel"], ["number", "Sayı"], ["money", "Para birimi (₺)"], ["percent", "Yüzde"],
  ["date", "Kısa tarih"], ["dateLong", "Uzun tarih"], ["time", "Saat"], ["datetime", "Tarih ve saat"],
  ["sci", "Bilimsel"], ["text", "Metin"], ["custom", "Özel"],
];

/**
 * Hücrede gösterilecek metin. style.f: general | number | money | percent |
 * date | dateLong | time | datetime | sci | text; style.d ondalık basamak,
 * style.ng binlik ayracı kapalı; "custom" ise style.nf Excel biçim kodudur.
 */
export function formatValue(value, style = {}) {
  if (value == null) return "";
  if (isError(value)) return value.code;
  if (typeof value === "boolean") return value ? "DOĞRU" : "YANLIŞ";
  const f = style.f || "general";
  if (f === "custom" && style.nf) {
    if (typeof value === "string" || typeof value === "number") return formatWithCode(value, style.nf).text;
    if (value && typeof value === "object" && "date" in value) return formatWithCode(value.date, style.nf).text;
  }
  const isDate = value && typeof value === "object" && "date" in value;
  const dateFormats = f === "date" || f === "dateLong" || f === "time" || f === "datetime";
  if (isDate || (dateFormats && typeof value === "number")) {
    const serial = isDate ? value.date : value;
    if (f === "time" || (isDate && value.time && !dateFormats)) return timeText(serial, style.d > 0);
    if (f === "datetime") return `${dateText(serial)} ${timeText(serial)}`;
    if (f === "dateLong") return dateText(serial, true);
    if (isDate && !dateFormats && typeof value.date === "number" && f !== "general" && f !== "text") {
      // Tarih değerine sayı biçimi verilmişse seri gün sayısı gösterilir.
    } else return dateText(serial) + (f !== "date" && frac(serial) > 1e-9 ? ` ${timeText(serial)}` : "");
  }
  const num = isDate ? value.date : value;
  if (typeof num === "number") {
    const d = style.d;
    const group = !style.ng;
    if (f === "money") return `${nf(d ?? 2, { useGrouping: group }).format(num)} ₺`;
    if (f === "percent") return `%${nf(d ?? 0, { useGrouping: group }).format(num * 100)}`;
    if (f === "number") return nf(d ?? 2, { useGrouping: group }).format(num);
    if (f === "sci") return num.toExponential(d ?? 2).replace(".", ",").replace(/e([+-])(\d)$/, "E$10$2").replace("e", "E");
    if (d != null) return nf(d, { useGrouping: group && Math.abs(num) >= 10000 }).format(num);
    const abs = Math.abs(num);
    if (abs !== 0 && (abs >= 1e15 || abs < 1e-6)) return num.toExponential(4).replace(".", ",");
    return generalFormat(abs >= 10000).format(num);
  }
  return String(value);
}

export const isNumeric = (value) => typeof value === "number" || (value && typeof value === "object" && "date" in value);

/** Seçili aralığın durum çubuğu özeti. */
export function rangeStats(values) {
  const nums = values.filter((v) => typeof v === "number");
  // Yalnız tarih seçiliyse en küçük / en büyük tarih gösterilir.
  const dates = nums.length ? [] : values.filter((v) => v && typeof v === "object" && "date" in v).map((v) => v.date);
  const filled = values.filter((v) => v != null && v !== "").length;
  const sum = nums.reduce((s, n) => s + n, 0);
  let min = nums.length ? nums[0] : null;
  let max = min;
  for (const n of nums) { if (n < min) min = n; if (n > max) max = n; }
  return {
    count: filled, numbers: nums.length, sum, avg: nums.length ? sum / nums.length : null, min, max,
    ...(dates.length ? { minDate: { date: dates.reduce((a, b) => Math.min(a, b)) }, maxDate: { date: dates.reduce((a, b) => Math.max(a, b)) } } : {}),
  };
}

/* ----------------------------------- CSV ----------------------------------- */

export function parseCsv(text) {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] || "";
  // Excel'den kopyalanan metin sekmeyle ayrılır; önceden sekme hiç seçilemiyordu (";" ve "," sayısı 0 → ";").
  const count = (re) => (firstLine.match(re) || []).length;
  const tabs = count(/\t/g);
  const semis = count(/;/g);
  const commas = count(/,/g);
  const delimiter = tabs && tabs >= semis && tabs >= commas ? "\t" : semis >= commas ? ";" : ",";
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function toCsvText(rows) {
  return `﻿${rows.map((r) => r.map((v) => (/[";\n\r]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(";")).join("\r\n")}`;
}
